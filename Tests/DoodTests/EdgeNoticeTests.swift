import XCTest

@testable import Dood

final class EdgeNoticeTests: XCTestCase {
  func testSyncDoesNotReplaceSenderWithSelection() {
    var alerts = EdgeNotices()
    alerts.update(["a", "b", "c"])
    alerts.add(sender: "b", thread: "b")
    alerts.update(["a", "b", "c"])
    XCTAssertEqual(alerts.index, 1)
    alerts.update(["b", "a", "c"])
    XCTAssertEqual(alerts.index, 0)
    alerts.read("c")
    XCTAssertEqual(alerts.index, 0)
    alerts.read("b")
    XCTAssertNil(alerts.current)
  }

  func testRecentThreadFirstAndEarlierThreadRestored() {
    var alerts = EdgeNotices()
    alerts.update(["a", "b", "c"])
    alerts.add(sender: "a", thread: "a")
    alerts.add(sender: "b", thread: "b_c")
    alerts.add(sender: "c", thread: "b_c")
    XCTAssertEqual(alerts.pending.count, 2)
    XCTAssertEqual(alerts.thread(for: 2), "b_c")
    XCTAssertNil(alerts.thread(for: 1))
    alerts.read("b_c")
    XCTAssertEqual(alerts.index, 0)
    alerts.update(["b", "c"])
    XCTAssertNil(alerts.index)
  }

  func testTimerCancellationLeavesWatcherIntact() {
    var alerts = EdgeNotices()
    alerts.update(["a", "b"])
    alerts.add(sender: "a", thread: "a", timedJob: true)
    alerts.add(sender: "b", thread: "b")
    alerts.cancelTimer()
    XCTAssertEqual(alerts.pending.count, 1)
    XCTAssertEqual(alerts.index, 1)
    alerts.update([])
    XCTAssertNil(alerts.current)
  }
}
