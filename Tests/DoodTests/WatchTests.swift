import XCTest

@testable import Dood

final class WatchTests: XCTestCase {
  func testTransitionOnly() {
    let old = WatchSample(ok: true, hash: "a")
    let hit = WatchSample(ok: true, hash: "b", hit: true)
    let off = WatchSample(ok: false, hash: "off")
    XCTAssertNil(hit.event(after: nil, rule: "appears"))
    XCTAssertNil(hit.event(after: hit, rule: "appears"))
    XCTAssertEqual(hit.event(after: old, rule: "appears"), "watchAppeared")
    XCTAssertEqual(old.event(after: hit, rule: "vanishes"), "watchVanished")
    XCTAssertEqual(off.event(after: hit, rule: "down"), "watchDown")
    XCTAssertNil(off.event(after: off, rule: "health"))
    XCTAssertEqual(old.event(after: off, rule: "up"), "watchUp")
    XCTAssertNil(old.event(after: hit, rule: "health"))
  }
}
