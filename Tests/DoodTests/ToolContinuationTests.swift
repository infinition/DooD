import Foundation
import XCTest

@testable import Dood

private final class StreamFixture: URLProtocol {
  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}
  override func startLoading() {
    var data = request.httpBody ?? Data()
    if data.isEmpty, let stream = request.httpBodyStream {
      stream.open()
      defer { stream.close() }
      var buf = [UInt8](repeating: 0, count: 4096)
      while true {
        let n = stream.read(&buf, maxLength: buf.count)
        if n <= 0 { break }
        data.append(contentsOf: buf.prefix(n))
      }
    }
    let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    let messages = body?["messages"] as? [[String: Any]] ?? []
    let fields = messages.compactMap { $0["reasoning_content"] as? String }
    if body?["model"] as? String == "timeout-fixture" {
      client?.urlProtocol(self, didFailWithError: URLError(.timedOut))
      return
    }
    let response = HTTPURLResponse(
      url: request.url!, statusCode: 200, httpVersion: nil,
      headerFields: ["Content-Type": "text/event-stream"])!
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    func send(_ delta: [String: Any]) {
      let json = try! JSONSerialization.data(withJSONObject: ["choices": [["delta": delta]]])
      client?.urlProtocol(self, didLoad: Data("data: ".utf8) + json + Data("\n\n".utf8))
    }
    if messages.count == 1 {
      send(["reasoning_content": "fixture-"])
      send(["reasoning_content": "abc"])
      send([
        "tool_calls": [0, 1].map {
          ["index": $0, "id": "t\($0)", "function": ["name": "math_eval", "arguments": "{}"]]
            as [String: Any]
        }
      ])
    } else {
      send([
        "content": fields.isEmpty ? "absent" : fields == ["fixture-abc"] ? "matched" : "incorrect"
      ])
    }
    client?.urlProtocol(self, didLoad: Data("data: [DONE]\n\n".utf8))
    client?.urlProtocolDidFinishLoading(self)
  }
}

final class ToolContinuationTests: XCTestCase {
  func testTransportFailureIsIndependentOfLocalizedMessage() async {
    for code: URLError.Code in [.timedOut, .networkConnectionLost, .notConnectedToInternet] {
      XCTAssertEqual(LLMClient.failure("id", URLError(code))["code"] as? String, "transportInterrupted")
    }
    for code: URLError.Code in [.cancelled, .badURL, .userAuthenticationRequired, .secureConnectionFailed] {
      XCTAssertNil(LLMClient.failure("id", URLError(code))["code"])
    }
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [StreamFixture.self]
    let session = URLSession(configuration: configuration)
    defer { session.invalidateAndCancel() }
    let client = LLMClient(session: session)
    let code: String? = await withCheckedContinuation { result in
      client.stream(requestId: "timeout", payload: [
        "providerId": "fixture", "model": "timeout-fixture", "baseURL": "https://example.invalid",
        "messages": [["role": "user", "content": "fixture"]],
      ], apiKey: "test") { event in
        if event["type"] as? String != "token" {
          XCTAssertEqual(event["type"] as? String, "error")
          result.resume(returning: event["code"] as? String)
        }
      }
    }
    XCTAssertEqual(code, "transportInterrupted")
  }

  func testRoundTripAndIsolation() async throws {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [StreamFixture.self]
    let session = URLSession(configuration: configuration)
    defer { session.invalidateAndCancel() }
    let client = LLMClient(session: session)
    var messages: [[String: Any]] = [["role": "user", "content": "fixture"]]
    func call(
      turn: String = "a", model: String = "sample", endpoint: String = "https://example.invalid"
    ) async -> String {
      await withCheckedContinuation { result in
        client.stream(
          requestId: UUID().uuidString,
          payload: [
            "providerId": "fixture", "turn": turn, "model": model, "baseURL": endpoint,
            "messages": messages,
          ], apiKey: "test"
        ) { event in
          XCTAssertFalse(String(describing: event).contains("fixture-"))
          if event["type"] as? String != "token" {
            result.resume(returning: event["text"] as? String ?? "failure")
          }
        }
      }
    }
    let first = await call()
    XCTAssertEqual(first, "")
    messages.append(["role": "assistant", "tool_calls": [["id": "t0"], ["id": "t1"]]])
    messages.append(["role": "tool", "tool_call_id": "t0", "content": "a"])
    messages.append(["role": "tool", "tool_call_id": "t1", "content": "b"])
    let next = await call()
    let separate = await call(turn: "b")
    let switched = await call(model: "other")
    let remote = await call(endpoint: "https://other.invalid")
    let retry = await call()
    XCTAssertEqual(
      [next, separate, switched, remote, retry],
      ["matched", "absent", "absent", "absent", "matched"])
    client.endTurn("a")
    let after = await call()
    XCTAssertEqual(after, "absent")
  }
}
