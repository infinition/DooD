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

  func testTimerWatcherCatchUpWithin12Hours() {
    let now: TimeInterval = 1_800_000_000
    let sixHours: TimeInterval = 6 * 3600
    // Created 8h ago, interval 6h -> lastDue was 2h ago (within 12h window), never checked yet
    let missed = WatcherSpec(
      id: "w1", botId: "ooze", name: "Check", kind: "timer", target: "Ping",
      keyword: nil, intervalMinutes: 360, active: true,
      created: (now - 8 * 3600) * 1000, lastCheck: nil, rule: nil, root: nil)
    XCTAssertTrue(WatcherMonitor.shouldCatchUpTimer(missed, now: now, allowCatchUp: true))
    XCTAssertFalse(WatcherMonitor.shouldCatchUpTimer(missed, now: now, allowCatchUp: false))

    // Already checked after lastDue -> no duplicate catch-up
    var alreadyChecked = missed
    alreadyChecked.lastCheck = (now - 3600) * 1000
    XCTAssertFalse(WatcherMonitor.shouldCatchUpTimer(alreadyChecked, now: now, allowCatchUp: true))
    // Equatable ignores lastCheck so normal ticks do not reset active timers
    XCTAssertEqual(missed, alreadyChecked)

    // 6h reminder missed 5h ago -> next occurrence is only 1h away (<= 25% of 6h), skip catch-up
    let nearNext = WatcherSpec(
      id: "w-near", botId: "ooze", name: "Near", kind: "timer", target: "Ping",
      keyword: nil, intervalMinutes: 360, active: true,
      created: (now - 11 * 3600) * 1000, lastCheck: nil, rule: nil, root: nil)
    XCTAssertFalse(WatcherMonitor.shouldCatchUpTimer(nearNext, now: now, allowCatchUp: true))

    // Daily reminder whose lastDue was 14h ago (outside 12h window) -> skip catch-up
    let tooOld = WatcherSpec(
      id: "w2", botId: "ooze", name: "Daily", kind: "timer", target: "Daily",
      keyword: nil, intervalMinutes: 1440, active: true,
      created: (now - (24 + 14) * 3600) * 1000, lastCheck: (now - 40 * 3600) * 1000, rule: nil, root: nil)
    XCTAssertFalse(WatcherMonitor.shouldCatchUpTimer(tooOld, now: now, allowCatchUp: true))

    // Non-timer watchers are handled by baseline diff, not timer catch-up
    let urlSpec = WatcherSpec(
      id: "w3", botId: "ooze", name: "URL", kind: "url", target: "https://example.com",
      keyword: nil, intervalMinutes: sixHours / 60, active: true,
      created: (now - 8 * 3600) * 1000, lastCheck: nil, rule: nil, root: nil)
    XCTAssertFalse(WatcherMonitor.shouldCatchUpTimer(urlSpec, now: now, allowCatchUp: true))
  }
}
