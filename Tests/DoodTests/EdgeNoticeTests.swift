import XCTest

@testable import Dood

final class EdgeNoticeTests: XCTestCase {
  func testNoticeSizesFitTheirRow() {
    for height in [550.0, 900] {
      let display = CGRect(x: -1280, y: -40, width: 1280, height: height)
      let layout = EdgeLayout(visible: display.insetBy(dx: 20, dy: 16), count: 8)
      for left in [true, false] {
        for index in 0..<layout.count {
          let compact = layout.noticeFrame(
            display: display, index: index, left: left, eyesOnly: true)
          let normal = layout.noticeFrame(
            display: display, index: index, left: left, eyesOnly: false)
          XCTAssertEqual(compact.width * 2, normal.width)
          XCTAssertEqual(compact.height, min(layout.rowHeight, 78))
          XCTAssertEqual(normal.height, min(layout.rowHeight, 100))
          XCTAssertEqual(compact.midY, normal.midY, accuracy: 0.001)
          XCTAssertEqual(compact.midY, layout.center(of: index), accuracy: 0.001)
          XCTAssertTrue(left ? compact.minX == display.minX : compact.maxX == display.maxX)
        }
      }
    }
  }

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

  func testFilteredEdgeRosterAndLargeCountLayout() {
    var alerts = EdgeNotices()
    alerts.update(["a", "c"], all: ["a", "b", "c"])
    // Group thread with hidden bot "b" still alerts visible sender "c"
    alerts.add(sender: "c", thread: "b_c")
    XCTAssertEqual(alerts.index, 1)
    XCTAssertEqual(alerts.thread(forBotId: "c"), "b_c")
    // Hidden bot "b" does not trigger edge notice
    alerts.add(sender: "b", thread: "b")
    XCTAssertEqual(alerts.pending.count, 1)

    let display = CGRect(x: 0, y: 0, width: 1440, height: 900)
    let layout = EdgeLayout(visible: display.insetBy(dx: 20, dy: 20), count: 12)
    XCTAssertEqual(layout.visibleCount, 8)
    let frame = layout.noticeFrame(display: display, index: 11, left: false, eyesOnly: false)
    XCTAssertTrue(display.contains(frame))
  }
}
