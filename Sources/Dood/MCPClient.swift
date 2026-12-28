import Foundation

struct MCPServerConfig: Codable, Equatable {
  let id: String
  let name: String
  let command: String
  let args: [String]
  let env: [String: String]?
  let enabled: Bool
}

final class MCPClient: @unchecked Sendable {
  static let shared = MCPClient()
  private let configURL: URL

  init(configURL: URL? = nil) {
    if let configURL {
      self.configURL = configURL
    } else {
      let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Doodarium", isDirectory: true)
      self.configURL = base.appendingPathComponent("mcp.json")
    }
  }

  func allServers() -> [MCPServerConfig] {
    guard let data = try? Data(contentsOf: configURL),
      let servers = try? JSONDecoder().decode([MCPServerConfig].self, from: data)
    else { return [] }
    return servers.filter { !$0.id.isEmpty && !$0.command.isEmpty }
  }

  func configuredServers() -> [MCPServerConfig] {
    allServers().filter { $0.enabled }
  }

  func server(id: String) -> MCPServerConfig? {
    configuredServers().first { $0.id == id }
  }

  func saveServers(_ servers: [MCPServerConfig]) throws {
    try FileManager.default.createDirectory(
      at: configURL.deletingLastPathComponent(), withIntermediateDirectories: true)
    let enc = JSONEncoder()
    enc.outputFormatting = [.prettyPrinted, .sortedKeys]
    try enc.encode(servers).write(to: configURL, options: .atomic)
  }

  func listTools(serverId: String, timeoutSeconds: Double = 15) async -> [String: Any] {
    guard let cfg = server(id: serverId) else {
      return ["ok": false, "error": "MCP server not configured or disabled: \(serverId)"]
    }
    return await runSession(
      config: cfg,
      request: ["jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": [:]],
      timeoutSeconds: timeoutSeconds)
  }

  func resources(serverId: String, uri: String = "", cursor: String = "") async -> [String: Any] {
    guard let config = server(id: serverId), uri.utf8.count <= 4096, cursor.utf8.count <= 4096 else {
      return ["ok": false, "error": "invalid_resource_request"]
    }
    let params = cursor.isEmpty ? [:] : ["cursor": cursor]
    return await runSession(
      config: config,
      request: ["jsonrpc": "2.0", "id": 2, "method": "resources/list", "params": params],
      timeoutSeconds: 15, requestedURI: uri)
  }

  func callTool(
    serverId: String,
    toolName: String,
    arguments: [String: Any],
    timeoutSeconds: Double = 15
  ) async -> [String: Any] {
    guard let cfg = server(id: serverId) else {
      return ["ok": false, "error": "MCP server not configured or disabled: \(serverId)"]
    }
    let cleanTool = toolName.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanTool.isEmpty else { return ["ok": false, "error": "MCP tool name is required"] }
    return await runSession(
      config: cfg,
      request: [
        "jsonrpc": "2.0",
        "id": 2,
        "method": "tools/call",
        "params": ["name": cleanTool, "arguments": arguments],
      ],
      timeoutSeconds: timeoutSeconds)
  }

  private func runSession(
    config: MCPServerConfig,
    request: [String: Any],
    timeoutSeconds: Double,
    requestedURI: String = ""
  ) async -> [String: Any] {
    await withCheckedContinuation { cont in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        let tx = Pipe()
        let rx = Pipe()
        let resolvedCmd = Self.resolveExecutable(config.command)
        proc.executableURL = URL(fileURLWithPath: resolvedCmd)
        proc.arguments = config.args
        var env = ProcessInfo.processInfo.environment
        if let extra = config.env {
          for (k, v) in extra { env[k] = v }
        }
        proc.environment = env
        proc.standardInput = tx
        proc.standardOutput = rx
        proc.standardError = FileHandle.nullDevice

        let killer = DispatchWorkItem { if proc.isRunning { proc.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + timeoutSeconds, execute: killer)
        defer {
          killer.cancel()
          try? tx.fileHandleForWriting.close()
          try? rx.fileHandleForReading.close()
          if proc.isRunning { proc.terminate() }
        }

        do {
          try proc.run()
          let writer = tx.fileHandleForWriting
          let reader = rx.fileHandleForReading
          _ = fcntl(writer.fileDescriptor, F_SETNOSIGPIPE, 1)

          func send(_ obj: [String: Any]) throws {
            var data = try JSONSerialization.data(withJSONObject: obj)
            data.append(10)
            try writer.write(contentsOf: data)
          }

          var buffer = Data()
          func readResponse(forId targetId: Int) throws -> [String: Any] {
            while true {
              if let nl = buffer.firstIndex(of: 10) {
                let line = buffer.prefix(upTo: nl)
                buffer.removeSubrange(...nl)
                if line.isEmpty { continue }
                if let msg = try? JSONSerialization.jsonObject(with: line) as? [String: Any],
                  (msg["id"] as? Int) == targetId
                {
                  return msg
                }
                continue
              }
              let chunk = reader.availableData
              if chunk.isEmpty { throw CocoaError(.fileReadUnknown) }
              buffer.append(chunk)
              if buffer.count > 4 * 1024 * 1024 { throw CocoaError(.fileReadTooLarge) }
            }
          }

          try send([
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": [
              "protocolVersion": "2024-11-05",
              "capabilities": [:],
              "clientInfo": ["name": "Dood", "version": "0.2.0"],
            ],
          ])
          _ = try readResponse(forId: 1)
          try send(["jsonrpc": "2.0", "method": "notifications/initialized", "params": [:]])
          try send(request)
          let reply = try readResponse(forId: 2)
          if let err = reply["error"] as? [String: Any] {
            let msg = (err["message"] as? String) ?? "MCP error"
            cont.resume(returning: ["ok": false, "server": config.id, "error": msg])
            return
          }
          let result = reply["result"] as? [String: Any] ?? [:]
          if request["method"] as? String == "resources/list" {
            let entries = (result["resources"] as? [[String: Any]] ?? []).compactMap { item -> [String: String]? in
              guard let uri = item["uri"] as? String, !uri.isEmpty, uri.utf8.count <= 4096 else { return nil }
              return [
                "uri": uri, "name": String((item["name"] as? String ?? "").prefix(128)),
                "mimeType": String((item["mimeType"] as? String ?? "").prefix(96)),
              ]
            }
            if requestedURI.isEmpty {
              var page: [String: Any] = [
                "ok": true, "server": config.id, "resources": Array(entries.prefix(64)),
                "truncated": entries.count > 64,
              ]
              if let cursor = result["nextCursor"] as? String { page["nextCursor"] = cursor }
              cont.resume(returning: page)
              return
            }
            // Revalidate the server's own listing in this session. Never resolve a URI on the Mac.
            guard entries.contains(where: { $0["uri"] == requestedURI }) else {
              cont.resume(returning: ["ok": false, "error": "resource_not_listed"])
              return
            }
            try send([
              "jsonrpc": "2.0", "id": 3, "method": "resources/read", "params": ["uri": requestedURI],
            ])
            let response = try readResponse(forId: 3)
            guard response["error"] == nil, let payload = response["result"] as? [String: Any],
              let contents = payload["contents"] as? [[String: Any]]
            else {
              cont.resume(returning: ["ok": false, "error": "resource_read_failed"])
              return
            }
            let text = contents.filter { $0["uri"] as? String == requestedURI }
              .compactMap { $0["text"] as? String }.joined(separator: "\n")
            guard !text.isEmpty else {
              cont.resume(returning: ["ok": false, "error": "resource_no_text"])
              return
            }
            cont.resume(returning: [
              "ok": true, "server": config.id, "uri": requestedURI,
              "output": ToolRunner.truncateHeadTail(text, maxChars: 12000),
            ])
            return
          }
          if let tools = result["tools"] as? [[String: Any]] {
            let clean = tools.prefix(64).map { t -> [String: Any] in
              [
                "name": t["name"] as? String ?? "",
                "description": ToolRunner.truncateHeadTail(t["description"] as? String ?? "", maxChars: 240),
                "inputSchema": t["inputSchema"] ?? [:],
              ]
            }
            cont.resume(returning: ["ok": true, "server": config.id, "tools": clean])
            return
          }
          if let content = result["content"] as? [[String: Any]] {
            let text = content.compactMap { $0["text"] as? String }.joined(separator: "\n")
            cont.resume(returning: [
              "ok": !(result["isError"] as? Bool ?? false),
              "server": config.id,
              "output": ToolRunner.truncateHeadTail(text, maxChars: 12000),
            ])
            return
          }
          cont.resume(returning: ["ok": true, "server": config.id, "result": result])
        } catch {
          cont.resume(returning: [
            "ok": false,
            "server": config.id,
            "error": "MCP session failed: \(error.localizedDescription)",
          ])
        }
      }
    }
  }

  private static func resolveExecutable(_ cmd: String) -> String {
    if cmd.hasPrefix("/") { return cmd }
    let searchPaths = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"]
    for dir in searchPaths {
      let candidate = "\(dir)/\(cmd)"
      if FileManager.default.isExecutableFile(atPath: candidate) { return candidate }
    }
    return "/usr/bin/env"
  }
}
