import Foundation
import Network

final class BrowserBridge {
  static let shared = BrowserBridge()
  static let defaultPort: UInt16 = 18419
  static let defaultExtensionId = "afccihcbmdkcfgijcghofmmllmglnhgi"

  private let queue = DispatchQueue(label: "com.infinition.dood.browserbridge")
  private var listener: NWListener?
  private var activeConnection: NWConnection?
  private var listeningPort: UInt16 = defaultPort
  private var connectedExtensionVersion = ""
  private var nextCommandId = 1
  private var pending: [Int: (CheckedContinuation<[String: Any], Never>, DispatchWorkItem)] = [:]

  var onStatusChanged: (([String: Any]) -> Void)?

  static var allowedExtensionId: String {
    let env = ProcessInfo.processInfo.environment["DOOD_EXTENSION_ID"]?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    return (env?.isEmpty == false) ? env! : defaultExtensionId
  }

  static func isAllowedOrigin(_ origin: String?) -> Bool {
    guard let raw = origin?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
      !raw.isEmpty
    else { return false }
    let expected = "chrome-extension://\(allowedExtensionId.lowercased())"
    return raw == expected
  }

  static func extensionFolderPath() -> String {
    let fm = FileManager.default
    if let res = Bundle.main.resourceURL {
      let bundled = res.appendingPathComponent("extension-chrome").path
      if fm.fileExists(atPath: bundled) { return bundled }
    }
    let cwd = URL(fileURLWithPath: fm.currentDirectoryPath)
      .appendingPathComponent("extension-chrome").path
    if fm.fileExists(atPath: cwd) { return cwd }
    let execDir = Bundle.main.bundleURL.deletingLastPathComponent()
      .appendingPathComponent("extension-chrome").path
    if fm.fileExists(atPath: execDir) { return execDir }
    return cwd
  }

  func start(port: UInt16 = defaultPort) {
    queue.async {
      if self.listener != nil && self.listeningPort == port { return }
      self.stopLocked()
      self.listeningPort = port
      self.startLocked(port: port)
    }
  }

  func stop() {
    queue.async {
      self.stopLocked()
      self.notifyStatusLocked()
    }
  }

  func status() -> [String: Any] {
    queue.sync { statusLocked() }
  }

  private func statusLocked() -> [String: Any] {
    [
      "running": listener != nil,
      "connected": activeConnection != nil,
      "port": Int(listeningPort),
      "extensionId": Self.allowedExtensionId,
      "extensionVersion": connectedExtensionVersion,
      "extensionPath": Self.extensionFolderPath(),
    ]
  }

  private func notifyStatusLocked() {
    let snap = statusLocked()
    let cb = onStatusChanged
    DispatchQueue.main.async { cb?(snap) }
  }

  private func startLocked(port: UInt16) {
    let tcp = NWProtocolTCP.Options()
    tcp.enableKeepalive = true
    let params = NWParameters(tls: nil, tcp: tcp)
    params.allowLocalEndpointReuse = true
    params.requiredLocalEndpoint = NWEndpoint.hostPort(
      host: NWEndpoint.Host("127.0.0.1"),
      port: NWEndpoint.Port(rawValue: port) ?? 18419)

    let ws = NWProtocolWebSocket.Options()
    ws.autoReplyPing = true
    ws.maximumMessageSize = 16 * 1024 * 1024
    ws.setClientRequestHandler(queue) { _, headers in
      let origin = headers.first(where: { $0.0.lowercased() == "origin" })?.1
      if Self.isAllowedOrigin(origin) {
        return NWProtocolWebSocket.Response(status: .accept, subprotocol: nil, additionalHeaders: nil)
      }
      return NWProtocolWebSocket.Response(status: .reject, subprotocol: nil, additionalHeaders: nil)
    }
    params.defaultProtocolStack.applicationProtocols.insert(ws, at: 0)

    do {
      let nwListener = try NWListener(using: params)
      nwListener.stateUpdateHandler = { [weak self] state in
        guard let self else { return }
        switch state {
        case .ready:
          self.notifyStatusLocked()
        case .failed, .cancelled:
          if self.listener === nwListener {
            self.listener = nil
            self.notifyStatusLocked()
          }
        default:
          break
        }
      }
      nwListener.newConnectionHandler = { [weak self] conn in
        self?.acceptLocked(conn)
      }
      listener = nwListener
      nwListener.start(queue: queue)
    } catch {
      listener = nil
      notifyStatusLocked()
    }
  }

  private func stopLocked() {
    listener?.cancel()
    listener = nil
    closeActiveConnectionLocked(reason: "Browser bridge stopped")
  }

  private func acceptLocked(_ conn: NWConnection) {
    closeActiveConnectionLocked(reason: "Replaced by new extension connection")
    activeConnection = conn
    connectedExtensionVersion = ""

    conn.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.notifyStatusLocked()
        self.receiveLoopLocked(conn)
      case .failed, .cancelled:
        if self.activeConnection === conn {
          self.closeActiveConnectionLocked(reason: "Chrome extension disconnected")
          self.notifyStatusLocked()
        }
      default:
        break
      }
    }
    conn.start(queue: queue)
  }

  private func closeActiveConnectionLocked(reason: String) {
    if let conn = activeConnection {
      activeConnection = nil
      conn.stateUpdateHandler = nil
      conn.cancel()
    }
    connectedExtensionVersion = ""
    let waiting = pending
    pending.removeAll()
    for (_, (cont, timer)) in waiting {
      timer.cancel()
      cont.resume(returning: ["ok": false, "error": reason])
    }
  }

  private func receiveLoopLocked(_ conn: NWConnection) {
    conn.receiveMessage { [weak self] data, context, _, error in
      guard let self else { return }
      if error != nil {
        if self.activeConnection === conn {
          self.closeActiveConnectionLocked(reason: "Chrome extension connection closed")
          self.notifyStatusLocked()
        }
        return
      }
      if let data, !data.isEmpty {
        self.handleFrameLocked(data, conn: conn)
      }
      if self.activeConnection === conn {
        let isClose =
          (context?.protocolMetadata(definition: NWProtocolWebSocket.definition)
            as? NWProtocolWebSocket.Metadata)?.opcode == .close
        if isClose {
          self.closeActiveConnectionLocked(reason: "Chrome extension closed socket")
          self.notifyStatusLocked()
        } else {
          self.receiveLoopLocked(conn)
        }
      }
    }
  }

  private func handleFrameLocked(_ data: Data, conn: NWConnection) {
    guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
    if let type = obj["type"] as? String {
      switch type {
      case "hello":
        connectedExtensionVersion = (obj["version"] as? String) ?? ""
        notifyStatusLocked()
      case "ping":
        sendRawLocked(["type": "pong"], conn: conn)
      case "save_memory":
        let reqId = obj["req"] as? Int ?? 0
        let entry = obj["entry"] as? [String: Any] ?? [:]
        let title = (entry["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let url = (entry["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let note = (entry["note"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !url.isEmpty else {
          sendRawLocked(["req": reqId, "ok": false, "error": "URL is required"], conn: conn)
          return
        }
        var summary = title.isEmpty ? url : "\(title) (\(url))"
        if !note.isEmpty { summary += " : \(note)" }
        let saved = MemoryStore.shared.remember(
          scope: "shared", category: "bookmark", content: summary, supersedeId: nil)
        sendRawLocked(["req": reqId, "ok": saved["ok"] as? Bool ?? false], conn: conn)
      default:
        break
      }
      return
    }

    if let id = obj["id"] as? Int, let (cont, timer) = pending.removeValue(forKey: id) {
      timer.cancel()
      let ok = obj["ok"] as? Bool ?? false
      if ok {
        cont.resume(returning: ["ok": true, "result": obj["result"] ?? [:]])
      } else {
        cont.resume(returning: ["ok": false, "error": obj["error"] as? String ?? "Extension error"])
      }
    }
  }

  private func sendRawLocked(_ payload: [String: Any], conn: NWConnection) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload) else { return }
    let meta = NWProtocolWebSocket.Metadata(opcode: .text)
    let ctx = NWConnection.ContentContext(identifier: "dood-ws", metadata: [meta])
    conn.send(content: data, contentContext: ctx, isComplete: true, completion: .idempotent)
  }

  func send(action: String, params: [String: Any] = [:], timeout: Double = 25) async -> [String: Any]
  {
    await withCheckedContinuation { cont in
      queue.async {
        guard let conn = self.activeConnection else {
          cont.resume(returning: [
            "ok": false,
            "error":
              "Dood Chrome extension is not connected. Open Chrome, enable the Dood Browser extension (port \(self.listeningPort)), and retry.",
            "extension_offline": true,
            "port": Int(self.listeningPort),
          ])
          return
        }
        let id = self.nextCommandId
        self.nextCommandId += 1
        let timer = DispatchWorkItem { [weak self] in
          guard let self, let (pendingCont, _) = self.pending.removeValue(forKey: id) else { return }
          pendingCont.resume(returning: [
            "ok": false,
            "error": "Browser command '\(action)' timed out after \(Int(timeout))s",
          ])
        }
        self.pending[id] = (cont, timer)
        self.queue.asyncAfter(deadline: .now() + timeout, execute: timer)
        self.sendRawLocked(["id": id, "action": action, "params": params], conn: conn)
      }
    }
  }
}
