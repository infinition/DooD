import Foundation
import XCTest

@testable import Dood

final class EngineTests: XCTestCase {
  func testNativePipeAndJournal() throws {
    let binary = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
      .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent(
        "engine/target/debug/dood-engine")
    guard FileManager.default.isExecutableFile(atPath: binary.path) else {
      throw XCTSkip("cargo build --manifest-path engine/Cargo.toml")
    }
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let journal = dir.appendingPathComponent("events.sqlite")
    let engine = Engine(binary: binary, journal: journal)
    defer {
      engine.stop()
      try? FileManager.default.removeItem(at: dir)
    }
    for (op, action) in [("begin", "model"), ("respond", "done")] {
      let ack = expectation(description: op)
      engine.request([
        "turn": "test", "op": op,
        "messages": [["role": "user", "content": String(repeating: "Q", count: 80000)]],
      ]) { response in
        XCTAssertEqual(response["action"] as? String, action)
        ack.fulfill()
      }
      wait(for: [ack], timeout: 4)
    }
    XCTAssertNil(try Data(contentsOf: journal).range(of: Data(repeating: 81, count: 256)))
  }
}
