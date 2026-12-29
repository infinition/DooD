import XCTest
@testable import Dood

final class StudioSnapshotTests: XCTestCase {
  func testSceneWritesPreserveMessagesAndUnicode() throws {
    let source = #"{"bots":[{}],"threads":{"x":{"lines":[{"text":"Lune \"bleue\" },\n { 雪"}]}}}"#
    var state = try StudioSnapshot(json: source)
    XCTAssertFalse(state.scene.contains("Lune"))
    let before = state.threads
    let change = #"{"bots":[{"room":2}]}"#
    XCTAssertTrue(state.update(scene: change, threads: nil))
    XCTAssertEqual(state.threads, before)
    let obj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(state.json.utf8)) as? [String:Any])
    let original = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(source.utf8)) as? [String:Any])
    XCTAssertEqual(original["threads"] as? NSDictionary, obj["threads"] as? NSDictionary)
    XCTAssertFalse(state.update(scene: source, threads: nil))
    XCTAssertFalse(state.update(scene: "{}", threads: nil))
    XCTAssertTrue(state.update(scene: change, threads: "{}"))
    let restored = try StudioSnapshot(json: state.json)
    XCTAssertEqual(restored.threads, "{}")
    XCTAssertThrowsError(try StudioSnapshot(json: "invalid"))
  }
}
