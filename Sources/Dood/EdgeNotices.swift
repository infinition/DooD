import Foundation

// Keep the sender independent of selection, ordering and the current job.
struct EdgeNotices {
  struct Notice: Equatable {
    let sender: String
    let thread: String
    let timedJob: Bool
  }
  private(set) var roster: [String] = []
  private(set) var allIds: [String] = []
  private(set) var pending: [Notice] = []
  var effectiveRoster: [String] {
    var extra: [String] = []
    for notice in pending where !roster.contains(notice.sender) && allIds.contains(notice.sender) {
      if !extra.contains(notice.sender) { extra.append(notice.sender) }
    }
    return roster + extra
  }
  var current: Notice? { pending.last }
  var index: Int? { current.flatMap { effectiveRoster.firstIndex(of: $0.sender) } }

  mutating func update(_ ids: [String], all validIds: [String]? = nil) {
    roster = ids
    allIds = validIds ?? ids
    pending.removeAll { item in
      !allIds.contains(item.sender)
        || !item.thread.components(separatedBy: "_").allSatisfy(allIds.contains)
    }
  }

  mutating func add(sender: String, thread: String, timedJob: Bool = false) {
    guard allIds.contains(sender), thread.components(separatedBy: "_").contains(sender) else {
      return
    }
    read(thread)
    pending.append(Notice(sender: sender, thread: thread, timedJob: timedJob))
  }

  mutating func read(_ thread: String) {
    pending.removeAll { $0.thread == thread }
  }

  mutating func cancelTimer() {
    pending.removeAll { $0.timedJob }
  }

  func thread(for index: Int) -> String? {
    let list = effectiveRoster
    guard list.indices.contains(index) else { return nil }
    return pending.last { $0.sender == list[index] }?.thread
  }

  func thread(forBotId id: String) -> String? {
    pending.last { $0.sender == id }?.thread
  }
}
