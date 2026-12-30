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
    } else if trimmed.hasSuffix("/v1") || trimmed.hasSuffix("/openai") {
      full = trimmed + "/chat/completions"
    } else {
      full = trimmed + "/v1/chat/completions"
    }
    return URL(string: full)
  }

  static func anthropicMessagesURL(baseURL: String) -> URL? {
    let trimmed = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
      .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    let base = trimmed.isEmpty ? "https://api.anthropic.com" : trimmed
    let full: String
    if base.hasSuffix("/messages") {
      full = base
    } else if base.hasSuffix("/v1") {
      full = base + "/messages"
    } else {
      full = base + "/v1/messages"
    }
    return URL(string: full)
  }

  static func codexResponsesURL(baseURL: String) -> URL? {
    let trimmed = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
      .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    let base = trimmed.contains("backend-api/codex") ? trimmed : ProviderAuthManager.codexBaseURL
    let full = base.hasSuffix("/responses") ? base : base + "/responses"
    return URL(string: full)
  }

  static func isLocalEndpoint(_ baseURL: String) -> Bool {
    guard let host = URL(string: baseURL)?.host?.lowercased() else { return false }
    return host == "localhost" || host == "127.0.0.1" || host == "::1" || host.hasPrefix("192.168.")
      || host.hasPrefix("10.")
  }
}

final class LLMClient: @unchecked Sendable {
  private var tasks = [String: Task<Void, Never>]()
  private let lock = NSLock()
  private let session: URLSession
  init(session: URLSession = .shared) { self.session = session }

  // Provider-owned continuation fields never cross the WebKit bridge or enter the journal.
  private struct Batch: Hashable {
    let endpoint: URL
    let provider: String
    let model: String
    let ids: [String]
  }
  private var continuations = [String: [Batch: String]]()

  func endTurn(_ id: String) {
    lock.withLock { _ = continuations.removeValue(forKey: id) }
  }

  func cancel(requestId: String) {
    let task = lock.withLock { tasks.removeValue(forKey: requestId) }
    task?.cancel()
  }

  func cancelAll() {
    let all = lock.withLock {
      let values = Array(tasks.values)
      tasks.removeAll()
      continuations.removeAll()
      return values
    }
    for t in all { t.cancel() }
  }

  private func removeTask(requestId: String) {
    lock.withLock { _ = tasks.removeValue(forKey: requestId) }
  }

  static func failure(_ requestId: String, _ error: Error) -> [String: Any] {
    var event: [String: Any] = ["id": requestId, "type": "error", "error": error.localizedDescription]
    if let urlError = error as? URLError {
      switch urlError.code {
      case .timedOut, .networkConnectionLost, .notConnectedToInternet:
        event["code"] = "transportInterrupted"
      default: break
      }
    }
    return event
  }

  static func supportsVision(providerId: String, baseURL: String, model: String) -> Bool {
    let pid = providerId.lowercased()
    let url = baseURL.lowercased()
    let m = model.lowercased()
    if pid == "deepseek" || url.contains("api.deepseek.com") || m.hasPrefix("deepseek") {
      if m.contains("v4") || m.contains("vl") || m.contains("vision") || m.contains("janus") {
        return true
      }
      return false
    }
    if pid == "anthropic" || pid == "openai" || pid == "gemini" || pid == "xai"
      || pid == "xai-oauth" || pid == "codex" || pid == "openrouter"
    {
      return true
    }
    return m.contains("vision") || m.contains("vl") || m.contains("gemma4") || m.contains("gemma3")
      || m.contains("llava") || m.contains("pixtral") || m.contains("minicpm")
      || m.contains("gpt-4") || m.contains("gpt-5") || m.contains("claude")
      || m.contains("gemini") || m.contains("grok")
  }

  static func extractVisionMarkers(_ text: String) -> (cleaned: String, ids: [String]) {
    guard text.contains("[[DOOD_IMAGE:"),
      let regex = try? NSRegularExpression(pattern: #"\[\[DOOD_IMAGE:([a-z0-9-]+)\]\]"#)
    else { return (text, []) }
    let ns = text as NSString
    let matches = regex.matches(in: text, range: NSRange(location: 0, length: ns.length))
    guard !matches.isEmpty else { return (text, []) }
    var ids = [String]()
    for m in matches where m.numberOfRanges > 1 {
      ids.append(ns.substring(with: m.range(at: 1)))
    }
    let cleaned = regex.stringByReplacingMatches(
      in: text, range: NSRange(location: 0, length: ns.length), withTemplate: "[screenshot attached]")
    return (cleaned, ids)
  }

  static func expandOpenAIVisionMessages(
    _ messages: [[String: Any]], supportsVision: Bool
  ) -> [[String: Any]] {
    var out = [[String: Any]]()
    var pendingIds = [String]()

    func flushImages() {
      guard supportsVision, !pendingIds.isEmpty else {
        pendingIds.removeAll()
        return
      }
      var content: [[String: Any]] = [
        ["type": "text", "text": "[Attached screenshot from the previous tool call]"]
      ]
      for id in pendingIds {
        if let img = ComputerTools.visionImage(forId: id) {
          content.append([
            "type": "image_url",
            "image_url": [
              "url": "data:image/jpeg;base64,\(img.jpegBase64)",
              "detail": "high",
            ],
          ])
        }
      }
      pendingIds.removeAll()
      if content.count > 1 {
        out.append(["role": "user", "content": content])
      }
    }

    for msg in messages {
      let role = (msg["role"] as? String) ?? ""
      if role != "tool" { flushImages() }
      if role == "user", let images = msg["doodImages"] as? [String] {
        let text = msg["content"] as? String ?? ""
        if supportsVision {
          var blocks: [[String:Any]] = [["type":"text","text":text]]
          for jpeg in images {
            blocks.append(["type":"image_url","image_url":["url":"data:image/jpeg;base64," + jpeg]])
          }
          out.append(["role":"user","content":blocks])
        } else {
          out.append(["role":"user","content":text + "\n[Images unavailable for this model. Use extracted text only.]"])
        }
        continue
      }
      if role == "tool", let raw = msg["content"] as? String, raw.contains("[[DOOD_IMAGE:") {
        let (clean, ids) = extractVisionMarkers(raw)
        var copy = msg
        copy["content"] = clean
        out.append(copy)
        pendingIds.append(contentsOf: ids)
      } else {
        out.append(msg)
      }
    }
    flushImages()
    return out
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
        requestId: requestId, payload: payload, explicitKey: apiKey, onEvent: onEvent)
    }
    lock.withLock { tasks[requestId] = task }
  }

  private func resolveCredential(
    providerId: String,
    authMode: String,
    baseURL: String,
    explicitKey: String?
  ) async throws -> String {
    if authMode == "oauth-codex" {
      return try await ProviderAuthManager.resolveCodexAccessToken()
    }
    if authMode == "oauth-xai" {
      return try await ProviderAuthManager.resolveXaiAccessToken()
    }
    if authMode == "local" || LLMURLBuilder.isLocalEndpoint(baseURL) {
      return explicitKey?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    }
    let key = (explicitKey?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
      $0.isEmpty ? nil : $0
    } ?? ProviderAuthManager.loadAPIKey(providerId: providerId) ?? ""
    if key.isEmpty {
      throw NSError(
        domain: "DoodLLM", code: 401,
        userInfo: [NSLocalizedDescriptionKey: "Missing API key for provider \"\(providerId)\""])
    }
    return key
  }

  private func executeStream(
    requestId: String,
    payload: [String: Any],
    explicitKey: String?,
    onEvent: @escaping ([String: Any]) -> Void
  ) async {
    let providerId = (payload["providerId"] as? String) ?? "deepseek"
    let kind = (payload["kind"] as? String) ?? "openai"
    let authMode = (payload["authMode"] as? String) ?? "apiKey"
    let baseURL = (payload["baseURL"] as? String) ?? "https://api.deepseek.com"
    let model = (payload["model"] as? String) ?? "deepseek-v4-flash"

    let credential: String
    do {
      credential = try await resolveCredential(
        providerId: providerId, authMode: authMode, baseURL: baseURL, explicitKey: explicitKey)
    } catch {
      onEvent(Self.failure(requestId, error))
      return
    }

    if kind == "anthropic" {
      await executeAnthropicStream(
        requestId: requestId, baseURL: baseURL, model: model, apiKey: credential, payload: payload,
        onEvent: onEvent)
    } else if kind == "codex" || authMode == "oauth-codex" {
      await executeCodexStream(
        requestId: requestId, baseURL: baseURL, model: model, accessToken: credential,
        payload: payload, onEvent: onEvent)
    } else {
      await executeOpenAIStream(
        requestId: requestId, baseURL: baseURL, model: model, apiKey: credential, payload: payload,
        onEvent: onEvent)
    }
  }

  // MARK: - OpenAI-Compatible Stream (DeepSeek, OpenAI, xAI/SuperGrok, Gemini, OpenRouter, Groq, Ollama, Local)

  private func executeOpenAIStream(
    requestId: String,
    baseURL: String,
    model: String,
    apiKey: String,
    payload: [String: Any],
    onEvent: @escaping ([String: Any]) -> Void
  ) async {
    guard let url = LLMURLBuilder.completionsURL(baseURL: baseURL) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid API URL"])
      return
    }

    let turn = payload["turn"] as? String ?? ""
    let provider = payload["providerId"] as? String ?? ""
    func batch(_ calls: [[String: Any]]) -> Batch {
      Batch(endpoint: url, provider: provider, model: model,
            ids: calls.compactMap { $0["id"] as? String })
    }
    var messages = payload["messages"] as? [[String:Any]] ?? []
    let isDeepSeek =
      provider.lowercased() == "deepseek" || baseURL.lowercased().contains("deepseek")
      || model.lowercased().contains("deepseek") || model.lowercased().contains("reasoner")
    let lastUserIdx = messages.lastIndex(where: { $0["role"] as? String == "user" }) ?? -1
    if !turn.isEmpty {
      let fields = lock.withLock { continuations[turn] ?? [:] }
      for i in messages.indices where messages[i]["role"] as? String == "assistant" {
        guard let calls = messages[i]["tool_calls"] as? [[String:Any]], !calls.isEmpty else { continue }
        if let value = fields[batch(calls)] {
          messages[i]["reasoning_content"] = value
        } else if isDeepSeek && i > lastUserIdx {
          messages[i]["reasoning_content"] = ""
        }
      }
    }
    messages = Self.expandOpenAIVisionMessages(
      messages, supportsVision: Self.supportsVision(providerId: provider, baseURL: baseURL, model: model))
    var body: [String: Any] = [
      "model": model,
      "messages": messages,
      "stream": true,
    ]
    if !baseURL.contains("generativelanguage.googleapis.com") {
      body["stream_options"] = ["include_usage": true]
    }
    if let tools = payload["tools"] as? [[String: Any]], !tools.isEmpty {
      body["tools"] = tools
      body["tool_choice"] = "auto"
    }
    if let temp = payload["temperature"] as? Double {
      body["temperature"] = temp
    }
    if let maxTokens = payload["maxTokens"] as? Int {
      let capped = model.lowercased() == "deepseek-chat" ? min(maxTokens, 8192) : maxTokens
      body["max_tokens"] = capped
    }
    if let reasoning = payload["reasoning"] as? String,
      ["low", "medium", "high"].contains(reasoning.lowercased()),
      baseURL.contains("api.openai.com") || baseURL.contains("api.x.ai") || baseURL.contains("openrouter.ai")
    {
      body["reasoning_effort"] = reasoning.lowercased()
    }

    guard let jsonData = try? JSONSerialization.data(withJSONObject: body) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid request body"])
      return
    }

    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.timeoutInterval = 180
    request.httpBody = jsonData
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Dood/0.3", forHTTPHeaderField: "User-Agent")
    if !apiKey.isEmpty {
      request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
    }

    do {
      let (bytes, response) = try await session.bytes(for: request)
      guard let http = response as? HTTPURLResponse else {
        onEvent(["id": requestId, "type": "error", "error": "No HTTP response"])
        return
      }
      if http.statusCode < 200 || http.statusCode >= 300 {
        let message = await readErrorStream(bytes, status: http.statusCode)
        onEvent(["id": requestId, "type": "error", "error": message])
        return
      }

      var fullText = ""
      var toolCalls = [Int: LLMToolCallDelta]()
      var continuation: String?
      var usage: [String: Any]?
      var finishReason: String?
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

        if let fr = first["finish_reason"] as? String, !fr.isEmpty {
          finishReason = fr
        }

        if let delta = first["delta"] as? [String: Any] {
          if let chunk = (delta["reasoning_content"] as? String) ?? (delta["reasoning"] as? String), !turn.isEmpty {
            if continuation == nil { continuation = "" }
            continuation?.append(chunk)
          }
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

      if let continuation, !sortedTools.isEmpty, !turn.isEmpty {
        let key = batch(sortedTools)
        lock.withLock {
          guard !Task.isCancelled else { return }
          continuations[turn, default: [:]][key] = continuation
        }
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
      if let finishReason { donePayload["finishReason"] = finishReason }
      onEvent(donePayload)
    } catch is CancellationError {
      onEvent(["id": requestId, "type": "stopped"])
    } catch let urlError as URLError where urlError.code == .cancelled {
      onEvent(["id": requestId, "type": "stopped"])
    } catch {
      onEvent(Self.failure(requestId, error))
    }
  }

  // MARK: - Anthropic Messages Stream (/v1/messages)

  private func executeAnthropicStream(
    requestId: String,
    baseURL: String,
    model: String,
    apiKey: String,
    payload: [String: Any],
    onEvent: @escaping ([String: Any]) -> Void
  ) async {
    guard let url = LLMURLBuilder.anthropicMessagesURL(baseURL: baseURL) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid Anthropic URL"])
      return
    }
    let rawMessages = (payload["messages"] as? [[String: Any]]) ?? []
    var systemBlocks = [[String: Any]]()
    var convo = [[String: Any]]()
    var pendingUserBlocks = [[String: Any]]()

    func flushUser() {
      guard !pendingUserBlocks.isEmpty else { return }
      convo.append(["role": "user", "content": pendingUserBlocks])
      pendingUserBlocks.removeAll()
    }

    for msg in rawMessages {
      let role = (msg["role"] as? String) ?? "user"
      if role == "system" {
        if let text = msg["content"] as? String, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
          systemBlocks.append(["type": "text", "text": text])
        }
      } else if role == "tool" {
        let rawContent = (msg["content"] as? String) ?? ""
        let (cleanText, imageIds) = Self.extractVisionMarkers(rawContent)
        if !imageIds.isEmpty {
          var contentBlocks: [[String: Any]] = [["type": "text", "text": cleanText]]
          for id in imageIds {
            if let img = ComputerTools.visionImage(forId: id) {
              contentBlocks.append([
                "type": "image",
                "source": [
                  "type": "base64",
                  "media_type": "image/jpeg",
                  "data": img.jpegBase64,
                ],
              ])
            }
          }
          pendingUserBlocks.append([
            "type": "tool_result",
            "tool_use_id": (msg["tool_call_id"] as? String) ?? "",
            "content": contentBlocks,
          ])
        } else {
          pendingUserBlocks.append([
            "type": "tool_result",
            "tool_use_id": (msg["tool_call_id"] as? String) ?? "",
            "content": cleanText,
          ])
        }
      } else if role == "assistant" {
        flushUser()
        var blocks = [[String: Any]]()
        if let text = msg["content"] as? String, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
          blocks.append(["type": "text", "text": text])
        }
        if let tcs = msg["tool_calls"] as? [[String: Any]] {
          for tc in tcs {
            let fn = (tc["function"] as? [String: Any]) ?? [:]
            let name = (fn["name"] as? String) ?? ""
            let rawArgs = (fn["arguments"] as? String) ?? "{}"
            let inputObj = (rawArgs.data(using: .utf8).flatMap {
              try? JSONSerialization.jsonObject(with: $0) as? [String: Any]
            }) ?? [:]
            blocks.append([
              "type": "tool_use",
              "id": (tc["id"] as? String) ?? UUID().uuidString,
              "name": name,
              "input": inputObj,
            ])
          }
        }
        if !blocks.isEmpty {
          convo.append(["role": "assistant", "content": blocks])
        }
      } else {
        if let text = msg["content"] as? String, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
          pendingUserBlocks.append(["type": "text", "text": text])
          for jpeg in msg["doodImages"] as? [String] ?? [] {
            pendingUserBlocks.append(["type":"image","source":["type":"base64","media_type":"image/jpeg","data":jpeg]])
          }
        }
      }
    }
    flushUser()

    if !systemBlocks.isEmpty {
      systemBlocks[0]["cache_control"] = ["type": "ephemeral"]
    }

    let maxTokens = max(1024, (payload["maxTokens"] as? Int) ?? 2048)
    var body: [String: Any] = [
      "model": model,
      "messages": convo,
      "stream": true,
      "max_tokens": maxTokens,
    ]
    if !systemBlocks.isEmpty {
      body["system"] = systemBlocks
    }
    if let reasoning = payload["reasoning"] as? String,
      let budget = anthropicThinkingBudget(reasoning, maxTokens: maxTokens)
    {
      body["thinking"] = ["type": "enabled", "budget_tokens": budget]
      body["temperature"] = 1
    } else if let temp = payload["temperature"] as? Double {
      body["temperature"] = min(1.0, max(0.0, temp))
    }

    if let openAITools = payload["tools"] as? [[String: Any]], !openAITools.isEmpty {
      let converted: [[String: Any]] = openAITools.compactMap { item in
        guard let fn = item["function"] as? [String: Any],
          let name = fn["name"] as? String, !name.isEmpty
        else { return nil }
        return [
          "name": name,
          "description": (fn["description"] as? String) ?? "",
          "input_schema": fn["parameters"] ?? ["type": "object", "properties": [:]],
        ]
      }
      if !converted.isEmpty { body["tools"] = converted }
    }

    guard let jsonData = try? JSONSerialization.data(withJSONObject: body) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid Anthropic request body"])
      return
    }

    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.timeoutInterval = 180
    request.httpBody = jsonData
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue(apiKey, forHTTPHeaderField: "x-api-key")
    request.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
    request.setValue("Dood/0.3", forHTTPHeaderField: "User-Agent")

    do {
      let (bytes, response) = try await session.bytes(for: request)
      guard let http = response as? HTTPURLResponse else {
        onEvent(["id": requestId, "type": "error", "error": "No HTTP response"])
        return
      }
      if http.statusCode < 200 || http.statusCode >= 300 {
        let message = await readErrorStream(bytes, status: http.statusCode)
        onEvent(["id": requestId, "type": "error", "error": message])
        return
      }

      var fullText = ""
      var toolBlocks = [Int: LLMToolCallDelta]()
      var promptTokens = 0
      var completionTokens = 0
      var finishReason: String?
      let startedAt = Date()

      for try await line in bytes.lines {
        if Task.isCancelled {
          onEvent(["id": requestId, "type": "stopped"])
          return
        }
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasPrefix("data:") else { continue }
        let dataPart = String(trimmed.dropFirst(5)).trimmingCharacters(in: .whitespaces)
        guard let data = dataPart.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { continue }

        let evType = (obj["type"] as? String) ?? ""
        if evType == "message_start",
          let msg = obj["message"] as? [String: Any],
          let u = msg["usage"] as? [String: Any],
          let inp = u["input_tokens"] as? Int
        {
          promptTokens = inp
        } else if evType == "content_block_start",
          let idx = obj["index"] as? Int,
          let block = obj["content_block"] as? [String: Any],
          (block["type"] as? String) == "tool_use"
        {
          toolBlocks[idx] = LLMToolCallDelta(
            id: (block["id"] as? String) ?? "tool_\(idx)",
            name: (block["name"] as? String) ?? "",
            arguments: "")
        } else if evType == "content_block_delta",
          let idx = obj["index"] as? Int,
          let delta = obj["delta"] as? [String: Any]
        {
          let dtype = (delta["type"] as? String) ?? ""
          if dtype == "text_delta", let text = delta["text"] as? String, !text.isEmpty {
            fullText += text
            onEvent(["id": requestId, "type": "token", "text": text])
          } else if dtype == "input_json_delta", let partial = delta["partial_json"] as? String {
            var acc = toolBlocks[idx] ?? LLMToolCallDelta()
            acc.arguments += partial
            toolBlocks[idx] = acc
          }
        } else if evType == "message_delta" {
          if let delta = obj["delta"] as? [String: Any],
            let sr = delta["stop_reason"] as? String, !sr.isEmpty
          {
            finishReason = sr
          }
          if let u = obj["usage"] as? [String: Any],
            let out = u["output_tokens"] as? Int
          {
            completionTokens = out
          }
        } else if evType == "message_stop" {
          break
        }
      }

      if Task.isCancelled {
        onEvent(["id": requestId, "type": "stopped"])
        return
      }

      let sortedTools: [[String: Any]] = toolBlocks.keys.sorted().compactMap { idx in
        guard let call = toolBlocks[idx], !call.name.isEmpty else { return nil }
        return [
          "id": call.id,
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
      if promptTokens > 0 || completionTokens > 0 {
        donePayload["usage"] = [
          "prompt_tokens": promptTokens,
          "completion_tokens": completionTokens,
          "total_tokens": promptTokens + completionTokens,
        ]
      }
      if let finishReason { donePayload["finishReason"] = finishReason }
      onEvent(donePayload)
    } catch is CancellationError {
      onEvent(["id": requestId, "type": "stopped"])
    } catch let urlError as URLError where urlError.code == .cancelled {
      onEvent(["id": requestId, "type": "stopped"])
    } catch {
      onEvent(Self.failure(requestId, error))
    }
  }

  // MARK: - Codex OAuth Responses API Stream (ChatGPT Plus/Pro)

  private func executeCodexStream(
    requestId: String,
    baseURL: String,
    model: String,
    accessToken: String,
    payload: [String: Any],
    onEvent: @escaping ([String: Any]) -> Void
  ) async {
    guard let url = LLMURLBuilder.codexResponsesURL(baseURL: baseURL) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid Codex URL"])
      return
    }
    let rawMessages = (payload["messages"] as? [[String: Any]]) ?? []
    var instructions = [String]()
    var inputItems = [[String: Any]]()

    for msg in rawMessages {
      let role = (msg["role"] as? String) ?? "user"
      if role == "system" {
        if let text = msg["content"] as? String, !text.isEmpty { instructions.append(text) }
      } else if role == "tool" {
        let rawContent = (msg["content"] as? String) ?? ""
        let (cleanText, imageIds) = Self.extractVisionMarkers(rawContent)
        inputItems.append([
          "type": "function_call_output",
          "call_id": (msg["tool_call_id"] as? String) ?? "",
          "output": cleanText,
        ])
        for id in imageIds {
          if let img = ComputerTools.visionImage(forId: id) {
            inputItems.append([
              "role": "user",
              "content": [
                ["type": "input_text", "text": "[Attached screenshot (\(img.width)x\(img.height))]"],
                ["type": "input_image", "image_url": "data:image/jpeg;base64,\(img.jpegBase64)"],
              ],
            ])
          }
        }
      } else if role == "assistant" {
        if let text = msg["content"] as? String, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
          inputItems.append(["role": "assistant", "content": text])
        }
        if let tcs = msg["tool_calls"] as? [[String: Any]] {
          for tc in tcs {
            let fn = (tc["function"] as? [String: Any]) ?? [:]
            inputItems.append([
              "type": "function_call",
              "call_id": (tc["id"] as? String) ?? UUID().uuidString,
              "name": (fn["name"] as? String) ?? "",
              "arguments": (fn["arguments"] as? String) ?? "{}",
            ])
          }
        }
      } else {
        if let text = msg["content"] as? String {
          if let images = msg["doodImages"] as? [String] {
            var blocks: [[String:Any]] = [["type":"input_text","text":text]]
            for jpeg in images { blocks.append(["type":"input_image","image_url":"data:image/jpeg;base64,"+jpeg]) }
            inputItems.append(["role":"user","content":blocks])
          } else {
            inputItems.append(["role": "user", "content": text])
          }
        }
      }
    }

    var body: [String: Any] = [
      "model": model,
      "input": inputItems,
      "stream": true,
      "store": false,
    ]
    if !instructions.isEmpty {
      body["instructions"] = instructions.joined(separator: "\n\n")
    }
    if let reasoning = payload["reasoning"] as? String,
      ["low", "medium", "high"].contains(reasoning.lowercased())
    {
      body["reasoning"] = ["effort": reasoning.lowercased()]
    }
    if let openAITools = payload["tools"] as? [[String: Any]], !openAITools.isEmpty {
      let converted: [[String: Any]] = openAITools.compactMap { item in
        guard let fn = item["function"] as? [String: Any],
          let name = fn["name"] as? String, !name.isEmpty
        else { return nil }
        return [
          "type": "function",
          "name": name,
          "description": (fn["description"] as? String) ?? "",
          "parameters": fn["parameters"] ?? ["type": "object", "properties": [:]],
        ]
      }
      if !converted.isEmpty { body["tools"] = converted }
    }

    guard let jsonData = try? JSONSerialization.data(withJSONObject: body) else {
      onEvent(["id": requestId, "type": "error", "error": "Invalid Codex request body"])
      return
    }

    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.timeoutInterval = 180
    request.httpBody = jsonData
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("text/event-stream", forHTTPHeaderField: "Accept")
    request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
    for (k, v) in ProviderAuthManager.codexHeaders(accessToken: accessToken) {
      request.setValue(v, forHTTPHeaderField: k)
    }

    do {
      let (bytes, response) = try await session.bytes(for: request)
      guard let http = response as? HTTPURLResponse else {
        onEvent(["id": requestId, "type": "error", "error": "No HTTP response"])
        return
      }
      if http.statusCode < 200 || http.statusCode >= 300 {
        let message = await readErrorStream(bytes, status: http.statusCode)
        onEvent(["id": requestId, "type": "error", "error": message])
        return
      }

      var fullText = ""
      var callOrder = [String]()
      var callsByItem = [String: LLMToolCallDelta]()
      var usage: [String: Any]?
      var finishReason: String?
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

        let evType = (obj["type"] as? String) ?? ""
        if evType == "response.output_text.delta", let delta = obj["delta"] as? String, !delta.isEmpty {
          fullText += delta
          onEvent(["id": requestId, "type": "token", "text": delta])
        } else if evType == "response.output_item.added",
          let item = obj["item"] as? [String: Any],
          (item["type"] as? String) == "function_call"
        {
          let itemId = (item["id"] as? String) ?? (item["call_id"] as? String) ?? UUID().uuidString
          let callId = (item["call_id"] as? String) ?? itemId
          let name = (item["name"] as? String) ?? ""
          let args = (item["arguments"] as? String) ?? ""
          if !callOrder.contains(itemId) { callOrder.append(itemId) }
          callsByItem[itemId] = LLMToolCallDelta(id: callId, name: name, arguments: args)
        } else if evType == "response.function_call_arguments.delta",
          let itemId = obj["item_id"] as? String,
          let delta = obj["delta"] as? String
        {
          var acc = callsByItem[itemId] ?? LLMToolCallDelta(id: itemId)
          acc.arguments += delta
          callsByItem[itemId] = acc
          if !callOrder.contains(itemId) { callOrder.append(itemId) }
        } else if evType == "response.function_call_arguments.done",
          let itemId = obj["item_id"] as? String,
          let args = obj["arguments"] as? String
        {
          var acc = callsByItem[itemId] ?? LLMToolCallDelta(id: itemId)
          acc.arguments = args
          callsByItem[itemId] = acc
        } else if evType == "response.completed" || evType == "response.incomplete" {
          finishReason = evType == "response.incomplete" ? "length" : "stop"
          if let resp = obj["response"] as? [String: Any], let u = resp["usage"] as? [String: Any] {
            let inp = (u["input_tokens"] as? Int) ?? 0
            let out = (u["output_tokens"] as? Int) ?? 0
            usage = [
              "prompt_tokens": inp,
              "completion_tokens": out,
              "total_tokens": (u["total_tokens"] as? Int) ?? (inp + out),
            ]
          }
          break
        }
      }

      if Task.isCancelled {
        onEvent(["id": requestId, "type": "stopped"])
        return
      }

      let tools: [[String: Any]] = callOrder.compactMap { itemId in
        guard let call = callsByItem[itemId], !call.name.isEmpty else { return nil }
        return [
          "id": call.id,
          "name": call.name,
          "arguments": call.arguments.isEmpty ? "{}" : call.arguments,
        ]
      }

      var donePayload: [String: Any] = [
        "id": requestId,
        "type": "done",
        "text": fullText,
        "toolCalls": tools,
        "model": model,
        "durationMs": Int(Date().timeIntervalSince(startedAt) * 1000),
      ]
      if let usage { donePayload["usage"] = usage }
      if let finishReason { donePayload["finishReason"] = finishReason }
      onEvent(donePayload)
    } catch is CancellationError {
      onEvent(["id": requestId, "type": "stopped"])
    } catch let urlError as URLError where urlError.code == .cancelled {
      onEvent(["id": requestId, "type": "stopped"])
    } catch {
      onEvent(Self.failure(requestId, error))
    }
  }

  // MARK: - Connection Test

  func testConnection(
    providerId: String,
    kind: String,
    authMode: String,
    baseURL: String,
    model: String,
    apiKey: String?,
    completion: @escaping (Bool, String) -> Void
  ) {
    Task {
      let credential: String
      do {
        credential = try await resolveCredential(
          providerId: providerId, authMode: authMode, baseURL: baseURL, explicitKey: apiKey)
      } catch {
        completion(false, error.localizedDescription)
        return
      }

      if kind == "codex" || authMode == "oauth-codex" {
        let disc = await ProviderAuthManager.discoverModels(
          providerId: providerId, kind: kind, authMode: authMode, baseURL: baseURL,
          inlineKey: credential)
        if disc["ok"] as? Bool == true {
          let count = (disc["models"] as? [String])?.count ?? 0
          completion(true, "\(model) (\(count) models)")
        } else {
          completion(false, (disc["error"] as? String) ?? "Codex check failed")
        }
        return
      }

      if kind == "anthropic" {
        guard let url = LLMURLBuilder.anthropicMessagesURL(baseURL: baseURL) else {
          completion(false, "Invalid Anthropic URL")
          return
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(credential, forHTTPHeaderField: "x-api-key")
        request.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        let body: [String: Any] = [
          "model": model,
          "messages": [["role": "user", "content": "Reply OK"]],
          "max_tokens": 12,
        ]
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        await finishSimpleTest(request: request, model: model, completion: completion)
        return
      }

      guard let url = LLMURLBuilder.completionsURL(baseURL: baseURL) else {
        completion(false, "Invalid API URL")
        return
      }
      var request = URLRequest(url: url)
      request.httpMethod = "POST"
      request.timeoutInterval = 20
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.setValue("Dood/0.3", forHTTPHeaderField: "User-Agent")
      if !credential.isEmpty {
        request.setValue("Bearer \(credential)", forHTTPHeaderField: "Authorization")
      }
      let body: [String: Any] = [
        "model": model,
        "messages": [["role": "user", "content": "Reply OK"]],
        "max_tokens": 8,
      ]
      request.httpBody = try? JSONSerialization.data(withJSONObject: body)
      await finishSimpleTest(request: request, model: model, completion: completion)
    }
  }

  private func finishSimpleTest(
    request: URLRequest,
    model: String,
    completion: @escaping (Bool, String) -> Void
  ) async {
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

  private func anthropicThinkingBudget(_ level: String, maxTokens: Int) -> Int? {
    let target: Int
    switch level.lowercased() {
    case "low": target = 1024
    case "medium": target = 2048
    case "high": target = 4096
    default: return nil
    }
    let cap = max(1024, maxTokens - 512)
    return min(target, cap)
  }

  private func readErrorStream(_ bytes: URLSession.AsyncBytes, status: Int) async -> String {
    var errorBytes = Data()
    do {
      for try await byte in bytes {
        errorBytes.append(byte)
        if errorBytes.count >= 1400 { break }
      }
    } catch {}
    return parseErrorBody(errorBytes) ?? "HTTP \(status)"
  }

  private func parseErrorBody(_ data: Data) -> String? {
    if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
      if let err = obj["error"] as? [String: Any], let msg = err["message"] as? String {
        return msg
      }
      if let msg = obj["message"] as? String { return msg }
      if let detail = obj["detail"] as? String { return detail }
    }
    let text = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
    return text?.isEmpty == false ? String(text!.prefix(200)) : nil
  }
}
