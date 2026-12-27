import Foundation

struct LLMToolCallDelta {
  var id: String = ""
  var name: String = ""
  var arguments: String = ""
}

enum LLMURLBuilder {
  static func completionsURL(baseURL: String) -> URL? {
    let trimmed = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
      .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    guard !trimmed.isEmpty else { return nil }
    let full: String
    if trimmed.hasSuffix("/chat/completions") {
      full = trimmed
    } else if trimmed.hasSuffix("/v1") {
      full = trimmed + "/chat/completions"
    } else {
      full = trimmed + "/v1/chat/completions"
    }
    return URL(string: full)
  }

  static func isLocalEndpoint(_ baseURL: String) -> Bool {
    guard let host = URL(string: baseURL)?.host?.lowercased() else { return false }
    return host == "localhost" || host == "127.0.0.1" || host == "::1"
  }
}

final class LLMClient {
  private var tasks = [String: Task<Void, Never>]()
  private let lock = NSLock()

  func cancel(requestId: String) {
    lock.lock()
    let task = tasks.removeValue(forKey: requestId)
    lock.unlock()
    task?.cancel()
  }

  func cancelAll() {
    lock.lock()
    let all = Array(tasks.values)
    tasks.removeAll()
    lock.unlock()
    for t in all { t.cancel() }
  }

  private func removeTask(requestId: String) {
    lock.withLock {
      _ = tasks.removeValue(forKey: requestId)
    }
  }

  func stream(
    requestId: String,
    payload: [String: Any],
    apiKey: String?,
    onEvent: @escaping ([String: Any]) -> Void
  ) {
    cancel(requestId: requestId)
    let task = Task { [weak self] in
      defer { self?.removeTask(requestId: requestId) }
      await self?.executeStream(
        requestId: requestId, payload: payload, apiKey: apiKey, onEvent: onEvent)
    }
    lock.withLock { tasks[requestId] = task }
  }

  private func executeStream(
    requestId: String,
    payload: [String: Any],
    apiKey: String?,
    onEvent: @escaping ([String: Any]) -> Void
  ) async {
    let baseURL = (payload["baseURL"] as? String) ?? "https://api.deepseek.com"
    let model = (payload["model"] as? String) ?? "deepseek-v4-flash"
    guard let url = LLMURLBuilder.completionsURL(baseURL: baseURL) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid API URL"])
      return
    }
    let trimmedKey = apiKey?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    if trimmedKey.isEmpty && !LLMURLBuilder.isLocalEndpoint(baseURL) {
      onEvent(["id": requestId, "type": "error", "error": "Missing API key"])
      return
    }

    var body: [String: Any] = [
      "model": model,
      "messages": payload["messages"] ?? [],
      "stream": true,
      "stream_options": ["include_usage": true],
    ]
    if let tools = payload["tools"] as? [[String: Any]], !tools.isEmpty {
      body["tools"] = tools
      body["tool_choice"] = "auto"
    }
    if let temp = payload["temperature"] as? Double {
      body["temperature"] = temp
    }
    if let maxTokens = payload["maxTokens"] as? Int {
      body["max_tokens"] = maxTokens
    }

    guard let jsonData = try? JSONSerialization.data(withJSONObject: body) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid request body"])
      return
    }

    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.timeoutInterval = 120
    request.httpBody = jsonData
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Dood/0.2", forHTTPHeaderField: "User-Agent")
    if !trimmedKey.isEmpty {
      request.setValue("Bearer \(trimmedKey)", forHTTPHeaderField: "Authorization")
    }

    do {
      let (bytes, response) = try await URLSession.shared.bytes(for: request)
      guard let http = response as? HTTPURLResponse else {
        onEvent(["id": requestId, "type": "error", "error": "No HTTP response"])
        return
      }
      if http.statusCode < 200 || http.statusCode >= 300 {
        var errorBytes = Data()
        for try await byte in bytes {
          errorBytes.append(byte)
          if errorBytes.count >= 1200 { break }
        }
        let message = parseErrorBody(errorBytes) ?? "HTTP \(http.statusCode)"
        onEvent(["id": requestId, "type": "error", "error": message])
        return
      }

      var fullText = ""
      var toolCalls = [Int: LLMToolCallDelta]()
      var usage: [String: Any]?
      let startedAt = Date()

      for try await line in bytes.lines {
        if Task.isCancelled {
          onEvent(["id": requestId, "type": "stopped"])
          return
        }
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasPrefix("data:") else { continue }
        let dataPart = String(trimmed.dropFirst(5)).trimmingCharacters(in: .whitespaces)
        if dataPart == "[DONE]" { break }
        guard let data = dataPart.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { continue }

        if let u = obj["usage"] as? [String: Any], !u.isEmpty {
          usage = u
        }

        guard let choices = obj["choices"] as? [[String: Any]],
          let first = choices.first
        else { continue }

        if let delta = first["delta"] as? [String: Any] {
          if let content = delta["content"] as? String, !content.isEmpty {
            fullText += content
            onEvent(["id": requestId, "type": "token", "text": content])
          }
          if let deltas = delta["tool_calls"] as? [[String: Any]] {
            for item in deltas {
              let idx = item["index"] as? Int ?? 0
              var acc = toolCalls[idx] ?? LLMToolCallDelta()
              if let id = item["id"] as? String, !id.isEmpty { acc.id = id }
              if let fn = item["function"] as? [String: Any] {
                if let name = fn["name"] as? String { acc.name += name }
                if let args = fn["arguments"] as? String { acc.arguments += args }
              }
              toolCalls[idx] = acc
            }
          }
        }
      }

      if Task.isCancelled {
        onEvent(["id": requestId, "type": "stopped"])
        return
      }

      let sortedTools: [[String: Any]] = toolCalls.keys.sorted().compactMap { idx in
        guard let call = toolCalls[idx], !call.name.isEmpty else { return nil }
        return [
          "id": call.id.isEmpty ? "call_\(idx)" : call.id,
          "name": call.name,
          "arguments": call.arguments.isEmpty ? "{}" : call.arguments,
        ]
      }

      var donePayload: [String: Any] = [
        "id": requestId,
        "type": "done",
        "text": fullText,
        "toolCalls": sortedTools,
        "model": model,
        "durationMs": Int(Date().timeIntervalSince(startedAt) * 1000),
      ]
      if let usage { donePayload["usage"] = usage }
      onEvent(donePayload)
    } catch is CancellationError {
      onEvent(["id": requestId, "type": "stopped"])
    } catch let urlError as URLError where urlError.code == .cancelled {
      onEvent(["id": requestId, "type": "stopped"])
    } catch {
      onEvent(["id": requestId, "type": "error", "error": error.localizedDescription])
    }
  }

  func testConnection(
    baseURL: String,
    model: String,
    apiKey: String?,
    completion: @escaping (Bool, String) -> Void
  ) {
    Task {
      guard let url = LLMURLBuilder.completionsURL(baseURL: baseURL) else {
        completion(false, "Invalid API URL")
        return
      }
      let trimmedKey = apiKey?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      if trimmedKey.isEmpty && !LLMURLBuilder.isLocalEndpoint(baseURL) {
        completion(false, "Missing API key")
        return
      }
      var request = URLRequest(url: url)
      request.httpMethod = "POST"
      request.timeoutInterval = 20
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.setValue("Dood/0.2", forHTTPHeaderField: "User-Agent")
      if !trimmedKey.isEmpty {
        request.setValue("Bearer \(trimmedKey)", forHTTPHeaderField: "Authorization")
      }
      let body: [String: Any] = [
        "model": model,
        "messages": [["role": "user", "content": "Reply OK"]],
        "max_tokens": 8,
      ]
      request.httpBody = try? JSONSerialization.data(withJSONObject: body)
      do {
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else {
          completion(false, "No HTTP response")
          return
        }
        if http.statusCode >= 200 && http.statusCode < 300 {
          completion(true, model)
        } else {
          completion(false, parseErrorBody(data) ?? "HTTP \(http.statusCode)")
        }
      } catch {
        completion(false, error.localizedDescription)
      }
    }
  }

  private func parseErrorBody(_ data: Data) -> String? {
    if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
      if let err = obj["error"] as? [String: Any], let msg = err["message"] as? String {
        return msg
      }
      if let msg = obj["message"] as? String { return msg }
    }
    let text = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
    return text?.isEmpty == false ? String(text!.prefix(180)) : nil
  }
}
