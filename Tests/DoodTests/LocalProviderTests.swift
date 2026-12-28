import Foundation
import XCTest

@testable import Dood

final class LocalProviderTests: XCTestCase {
  func testOllamaToolAndCancellation() async throws {
    let env = ProcessInfo.processInfo.environment
    guard let model = env["DOOD_OLLAMA_MODEL"], !model.isEmpty else {
      throw XCTSkip("DOOD_OLLAMA_MODEL")
    }
    let port = UInt16(env["DOOD_OLLAMA_PORT"] ?? "") ?? 11434
    let client = LLMClient()
    let tools: [[String: Any]] = [
      [
        "type": "function",
        "function": [
          "name": "math_eval", "description": "Evaluate arithmetic.",
          "parameters": [
            "type": "object", "properties": ["expression": ["type": "string"]],
            "required": ["expression"],
          ],
        ],
      ]
    ]
    func call(_ messages: [[String: Any]], withTools: Bool = false, stop: Bool = false) async
      -> [String: Any]
    {
      let identifier = UUID().uuidString
      return await withCheckedContinuation { continuation in
        client.stream(
          requestId: identifier,
          payload: [
            "providerId": "ollama", "authMode": "local", "baseURL": "http://127.0.0.1:\(port)/v1",
            "model": model,
            "messages": messages, "tools": withTools ? tools : [], "temperature": 0.0,
            "maxTokens": 256,
          ], apiKey: nil
        ) { event in
          let type = event["type"] as? String ?? ""
          if type == "token" && stop { client.cancel(requestId: identifier) }
          if ["error", "stopped", "done"].contains(type) { continuation.resume(returning: event) }
        }
      }
    }
    var messages: [[String: Any]] = [
      [
        "role": "user",
        "content":
          "Call math_eval with expression 17*23 now. Use the tool result to answer with the number alone.",
      ]
    ]
    let first = await call(messages, withTools: true)
    XCTAssertEqual(first["type"] as? String, "done")
    let tool = try XCTUnwrap((first["toolCalls"] as? [[String: String]])?.first)
    XCTAssertEqual(tool["name"], "math_eval")
    let args = try JSONDecoder().decode(
      [String: String].self, from: Data((tool["arguments"] ?? "").utf8))
    let result = ExtendedTools.mathEval(expression: try XCTUnwrap(args["expression"]))
    let answer = try XCTUnwrap(result["formatted"] as? String)
    XCTAssertEqual(answer, "391")
    let id = try XCTUnwrap(tool["id"])
    messages.append([
      "role": "assistant", "content": "",
      "tool_calls": [
        [
          "id": id, "type": "function",
          "function": ["name": "math_eval", "arguments": tool["arguments"] ?? "{}"],
        ]
      ],
    ])
    messages.append(["role": "tool", "tool_call_id": id, "content": answer])
    let reply = await call(messages)
    XCTAssertTrue((reply["text"] as? String ?? "").contains("391"))
    let interrupted = await call(
      [["role": "user", "content": "Count from one to one hundred in words."]], stop: true)
    XCTAssertEqual(interrupted["type"] as? String, "stopped")
  }
}
