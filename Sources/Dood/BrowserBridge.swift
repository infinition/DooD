import CryptoKit
import Foundation
import Network

final class BrowserBridge: @unchecked Sendable {
  static let shared = BrowserBridge()
  static let defaultPort: UInt16 = 18419
  static let defaultExtensionId = "afccihcbmdkcfgijcghofmmllmglnhgi"
  private static let wsGUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

  private let queue = DispatchQueue(label: "com.infinition.dood.browserbridge")
  private var listener: NWListener?
  private var activeSession: ClientSession?
  private var listeningPort: UInt16 = defaultPort
  private var connectedExtensionVersion = ""
  private var nextCommandId = 1
  private var pending: [Int: (CheckedContinuation<[String: Any], Never>, DispatchWorkItem)] = [:]

  var onStatusChanged: (([String: Any]) -> Void)?

  init() {}

  private final class ClientSession {
    let conn: NWConnection
    var buffer = Data()
    var upgraded = false
    var fragmentedOpcode: UInt8 = 0
    var fragmentedPayload = Data()
    init(_ conn: NWConnection) { self.conn = conn }
  }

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
    queue.async { [self] in
      if self.listener != nil && self.listeningPort == port { return }
      self.stopLocked()
      self.listeningPort = port
      self.startLocked(port: port)
    }
  }

  func stop() {
    queue.async { [self] in
      self.stopLocked()
      self.notifyStatusLocked()
    }
  }

  var isConnected: Bool {
    queue.sync { activeSession != nil }
  }

  func status() -> [String: Any] {
    queue.sync { statusLocked() }
  }

  private func statusLocked() -> [String: Any] {
    [
      "running": listener != nil,
      "connected": activeSession != nil,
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
    closeActiveSessionLocked(reason: "Browser bridge stopped")
  }

  private func acceptLocked(_ conn: NWConnection) {
    let session = ClientSession(conn)
    conn.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.readMoreLocked(session)
      case .failed, .cancelled:
        if self.activeSession === session {
          self.closeActiveSessionLocked(reason: "Chrome extension disconnected")
          self.notifyStatusLocked()
        } else {
          conn.stateUpdateHandler = nil
          conn.cancel()
        }
      default:
        break
      }
    }
    conn.start(queue: queue)
  }

  private func closeActiveSessionLocked(reason: String) {
    if let session = activeSession {
      activeSession = nil
      session.conn.stateUpdateHandler = nil
      session.conn.cancel()
    }
    connectedExtensionVersion = ""
    let waiting = pending
    pending.removeAll()
    for (_, (cont, timer)) in waiting {
      timer.cancel()
      cont.resume(returning: ["ok": false, "error": reason])
    }
  }

  private func readMoreLocked(_ session: ClientSession) {
    session.conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) {
      [weak self] data, _, isComplete, error in
      guard let self else { return }
      if let data, !data.isEmpty {
        session.buffer.append(data)
        if !session.upgraded {
          if !self.processHandshakeLocked(session) { return }
        }
        if session.upgraded {
          if !self.drainFramesLocked(session) { return }
        }
      }
      if isComplete || error != nil {
        if self.activeSession === session {
          self.closeActiveSessionLocked(reason: "Chrome extension closed connection")
          self.notifyStatusLocked()
        } else {
          session.conn.cancel()
        }
        return
      }
      self.readMoreLocked(session)
    }
  }

  private func rejectHandshakeLocked(_ session: ClientSession, status: String) {
    let resp = "HTTP/1.1 \(status)\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"
    session.conn.send(
      content: Data(resp.utf8),
      completion: .contentProcessed { _ in session.conn.cancel() })
  }

  private func processHandshakeLocked(_ session: ClientSession) -> Bool {
    let sep = Data([13, 10, 13, 10])
    guard let range = session.buffer.range(of: sep) else {
      if session.buffer.count > 16384 {
        rejectHandshakeLocked(session, status: "431 Request Header Fields Too Large")
        return false
      }
      return true
    }
    let headerData = session.buffer.subdata(in: 0..<range.lowerBound)
    session.buffer.removeSubrange(0..<range.upperBound)
    guard let raw = String(data: headerData, encoding: .utf8) else {
      rejectHandshakeLocked(session, status: "400 Bad Request")
      return false
    }
    let lines = raw.components(separatedBy: "\r\n")
    guard let reqLine = lines.first else {
      rejectHandshakeLocked(session, status: "400 Bad Request")
      return false
    }
    let parts = reqLine.split(separator: " ")
    let path = parts.count >= 2 ? String(parts[1]) : ""
    guard path == "/ws/browser" || path.hasPrefix("/ws/browser?") else {
      rejectHandshakeLocked(session, status: "404 Not Found")
      return false
    }

    var headers: [String: String] = [:]
    for line in lines.dropFirst() {
      guard let colon = line.firstIndex(of: ":") else { continue }
      let k = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
      let v = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
      headers[k] = v
    }

    guard Self.isAllowedOrigin(headers["origin"]) else {
      rejectHandshakeLocked(session, status: "403 Forbidden")
      return false
    }
    guard let wsKey = headers["sec-websocket-key"], !wsKey.isEmpty,
      (headers["upgrade"]?.lowercased().contains("websocket") ?? false)
    else {
      rejectHandshakeLocked(session, status: "400 Bad Request")
      return false
    }

    let acceptDigest = Insecure.SHA1.hash(data: Data((wsKey + Self.wsGUID).utf8))
    let accept = Data(acceptDigest).base64EncodedString()
    let resp =
      "HTTP/1.1 101 Switching Protocols\r\n"
      + "Upgrade: websocket\r\n"
      + "Connection: Upgrade\r\n"
      + "Sec-WebSocket-Accept: \(accept)\r\n\r\n"
    session.conn.send(content: Data(resp.utf8), completion: .idempotent)

    session.upgraded = true
    closeActiveSessionLocked(reason: "Replaced by new extension connection")
    activeSession = session
    connectedExtensionVersion = ""
    notifyStatusLocked()
    return true
  }

  private func drainFramesLocked(_ session: ClientSession) -> Bool {
    while true {
      let buf = session.buffer
      guard buf.count >= 2 else { return true }
      let b0 = buf[buf.startIndex]
      let b1 = buf[buf.startIndex + 1]
      let fin = (b0 & 0x80) != 0
      let opcode = b0 & 0x0F
      let masked = (b1 & 0x80) != 0
      var payloadLen = UInt64(b1 & 0x7F)
      var offset = 2

      if payloadLen == 126 {
        guard buf.count >= offset + 2 else { return true }
        payloadLen = (UInt64(buf[buf.startIndex + offset]) << 8) | UInt64(buf[buf.startIndex + offset + 1])
        offset += 2
      } else if payloadLen == 127 {
        guard buf.count >= offset + 8 else { return true }
        payloadLen = 0
        for i in 0..<8 {
          payloadLen = (payloadLen << 8) | UInt64(buf[buf.startIndex + offset + i])
        }
        offset += 8
      }

      if payloadLen > 32 * 1024 * 1024 {
        closeActiveSessionLocked(reason: "WebSocket frame too large")
        notifyStatusLocked()
        return false
      }

      let maskOffset = offset
      if masked { offset += 4 }
      let totalLen = offset + Int(payloadLen)
      guard buf.count >= totalLen else { return true }

      var payload = buf.subdata(in: (buf.startIndex + offset)..<(buf.startIndex + totalLen))
      if masked {
        let m0 = buf[buf.startIndex + maskOffset]
        let m1 = buf[buf.startIndex + maskOffset + 1]
        let m2 = buf[buf.startIndex + maskOffset + 2]
        let m3 = buf[buf.startIndex + maskOffset + 3]
        let mask = [m0, m1, m2, m3]
        payload.withUnsafeMutableBytes { raw in
          guard let ptr = raw.baseAddress?.assumingMemoryBound(to: UInt8.self) else { return }
          for i in 0..<raw.count {
            ptr[i] ^= mask[i & 3]
          }
        }
      }
      session.buffer.removeSubrange(buf.startIndex..<(buf.startIndex + totalLen))

      switch opcode {
      case 0x8:  // Close
        sendFrameLocked(opcode: 0x8, payload: Data(), conn: session.conn)
        if activeSession === session {
          closeActiveSessionLocked(reason: "Chrome extension closed socket")
          notifyStatusLocked()
        }
        return false
      case 0x9:  // Ping
        sendFrameLocked(opcode: 0xA, payload: payload, conn: session.conn)
      case 0xA:  // Pong
        break
      case 0x1, 0x2:  // Text or Binary
        if fin {
          handlePayloadLocked(payload, conn: session.conn)
        } else {
          session.fragmentedOpcode = opcode
          session.fragmentedPayload = payload
        }
      case 0x0:  // Continuation
        session.fragmentedPayload.append(payload)
        if fin {
          let combined = session.fragmentedPayload
          session.fragmentedPayload.removeAll(keepingCapacity: false)
          session.fragmentedOpcode = 0
          handlePayloadLocked(combined, conn: session.conn)
        }
      default:
        break
      }
    }
  }

  private func sendFrameLocked(opcode: UInt8, payload: Data, conn: NWConnection) {
    var frame = Data()
    frame.append(0x80 | (opcode & 0x0F))
    let len = payload.count
    if len < 126 {
      frame.append(UInt8(len))
    } else if len <= 0xFFFF {
      frame.append(126)
      frame.append(UInt8((len >> 8) & 0xFF))
      frame.append(UInt8(len & 0xFF))
    } else {
      frame.append(127)
      let len64 = UInt64(len)
      for shift in stride(from: 56, through: 0, by: -8) {
        frame.append(UInt8((len64 >> shift) & 0xFF))
      }
    }
    frame.append(payload)
    conn.send(content: frame, completion: .idempotent)
  }

  private func sendRawLocked(_ payload: [String: Any], conn: NWConnection) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload) else { return }
    sendFrameLocked(opcode: 0x1, payload: data, conn: conn)
  }

  private func handlePayloadLocked(_ data: Data, conn: NWConnection) {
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

  func send(action: String, params: [String: Any] = [:], timeout: Double = 25) async -> [String: Any]
  {
    await withCheckedContinuation { cont in
      queue.async { [self] in
        guard let session = self.activeSession else {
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
        self.sendRawLocked(["id": id, "action": action, "params": params], conn: session.conn)
      }
    }
  }
}
