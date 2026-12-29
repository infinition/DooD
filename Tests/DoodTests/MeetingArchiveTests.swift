import XCTest
@testable import Dood

final class MeetingArchiveTests: XCTestCase {
  func testSeparateRoomsAndPagination() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    func query(_ op: String, _ id: String, _ n: Int = 0) throws -> [[String: Any]] {
      let result = MeetingArchive(directory: dir).perform([
        "op": op, "room": id, "offset": n, "info": ["room": id], "line": ["text": "\(n)"]
      ])
      return try XCTUnwrap(result["rows"] as? [[String: Any]])
    }
    let first = UUID().uuidString, second = UUID().uuidString
    for i in 0...61 { _ = try query("append",first,i) }
    _ = try query("append",second)
    XCTAssertEqual(try query("list","").count,2)
    XCTAssertEqual(try query("read",first).count,40)
    XCTAssertEqual(try query("read",first,40).last?["text"] as? String,"61")
    _ = try query("delete",first)
    XCTAssertEqual(try query("list","").first?["room"] as? String,second)
    XCTAssertTrue(try query("read",first).isEmpty)
  }
}
