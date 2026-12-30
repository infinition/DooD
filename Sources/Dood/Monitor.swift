import CryptoKit
import Foundation

private func fingerprint(_ bytes: Data) -> String {
  SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
}
struct WatcherSpec: Codable, Equatable {
  let id, botId, name, kind, target: String
  let keyword: String?
  let intervalMinutes: Double
  let active: Bool
  var created: Double?
  var lastCheck: Double?
  var rule: String?
  var root: String?
  var reviews: Bool?
  var key: String {
    fingerprint(
      Data(
        ([id, botId, kind, root ?? "", target, keyword ?? "", rule ?? ""] + (reviews == true ? ["reviews"] : [])).joined(separator: "\0")
          .utf8))
  }
  static func == (lhs: WatcherSpec, rhs: WatcherSpec) -> Bool {
    lhs.id == rhs.id && lhs.botId == rhs.botId && lhs.name == rhs.name && lhs.kind == rhs.kind
      && lhs.target == rhs.target && lhs.keyword == rhs.keyword
      && lhs.intervalMinutes == rhs.intervalMinutes && lhs.active == rhs.active
      && lhs.created == rhs.created && lhs.rule == rhs.rule && lhs.root == rhs.root && lhs.reviews == rhs.reviews
  }
}

struct WatchSample: Codable, Equatable {
  let ok: Bool
  let hash: String
  var hit = false
  var status = 0
  var summary: String?
  var activityID: String?
  var reviewState: String?
  func event(after previous: Self?, rule: String) -> String? {
    guard let previous else { return nil }
    if !ok { return previous.ok && rule != "up" ? "watchDown" : nil }
    if rule == "down" { return nil }
    if !previous.ok { return "watchUp" }
    switch rule {
    case "up", "health": return nil
    case "appears": return hit && !previous.hit ? "watchAppeared" : nil
    case "vanishes": return !hit && previous.hit ? "watchVanished" : nil
    default: return hash != previous.hash ? "watchChange" : nil
    }
  }
}

final class WatcherMonitor: @unchecked Sendable {
  private var specs = [String: WatcherSpec]()
  private var timers = [String: DispatchSourceTimer]()
  private var pending = [String: UUID]()
  private var baselines = [String: WatchSample]()
  private let queue = DispatchQueue(label: "com.infinition.Dood.watchers", qos: .utility)
  private let onTrigger: ([String: Any]) -> Void
  private let store: URL
  init(
    store: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("Doodarium/watch.json"), onTrigger: @escaping ([String: Any]) -> Void
  ) {
    self.store = store
    self.onTrigger = onTrigger
    baselines =
      (try? JSONDecoder().decode([String: WatchSample].self, from: Data(contentsOf: store))) ?? [:]
  }
  private func persist() {
    try? FileManager.default.createDirectory(
      at: store.deletingLastPathComponent(), withIntermediateDirectories: true)
    try? JSONEncoder().encode(baselines).write(to: store, options: .atomic)
  }
  static let catchUpWindowSeconds: TimeInterval = 12 * 3600

  static func shouldCatchUpTimer(_ spec: WatcherSpec, now: TimeInterval, allowCatchUp: Bool) -> Bool {
    guard allowCatchUp, spec.kind == "timer" else { return false }
    let interval = min(86400, max(30, spec.intervalMinutes * 60))
    let origin = (spec.created ?? 0) / 1000
    guard origin > 0, now - origin >= interval else { return false }
    let elapsed = now - origin
    let lastDue = origin + floor(elapsed / interval) * interval
    let lastChecked = (spec.lastCheck ?? 0) / 1000
    guard lastDue > lastChecked + 1 && (now - lastDue) <= catchUpWindowSeconds else { return false }
    let nextDue = lastDue + interval
    let nearThreshold = min(2 * 3600, max(120, interval * 0.25))
    return (nextDue - now) > nearThreshold
  }

  func sync(json: String, studio: String) {
    queue.async { [weak self] in
      guard let self,
        let list = try? JSONDecoder().decode([WatcherSpec].self, from: Data(json.utf8))
      else { return }
      let saved = try? JSONSerialization.jsonObject(with: Data(studio.utf8)) as? [String: Any]
      let allowCatchUp = saved?["catchUpMissed"] as? Bool ?? true
      var active = [String: WatcherSpec]()
      if !list.isEmpty {
        let bots = saved?["bots"] as? [[String: Any]] ?? []
        for var spec in list where spec.active {
          if spec.kind == "github", saved?["githubAccess"] as? String == "off" { continue }
          guard let bot = bots.first(where: { $0["id"] as? String == spec.botId }) else { continue }
          spec.root = bot["workspace"] as? String
          active[spec.id] = spec
        }
      }
      for id in Array(timers.keys) where active[id] != specs[id] {
        timers.removeValue(forKey: id)?.cancel()
        pending[id] = nil
      }
      let keys = Set(active.values.map(\.key))
      if !Set(baselines.keys).isSubset(of: keys) {
        baselines = baselines.filter { keys.contains($0.key) }
        persist()
      }
      specs = active
      let now = Date().timeIntervalSince1970
      for (id, spec) in active where timers[id] == nil {
        let interval = min(86400, max(30, spec.intervalMinutes * 60))
        let timer = DispatchSource.makeTimerSource(queue: queue)
        let age = now - (spec.created ?? 0) / 1000
        let first =
          spec.created == nil
          ? interval : interval - max(0, age).truncatingRemainder(dividingBy: interval)
        timer.schedule(deadline: .now() + first, repeating: interval, leeway: .seconds(2))
        timer.setEventHandler { [weak self] in self?.evaluate(spec, manual: false) }
        timers[id] = timer
        timer.resume()
        if spec.kind != "timer" {
          if allowCatchUp { evaluate(spec, manual: false) }
        } else if Self.shouldCatchUpTimer(spec, now: now, allowCatchUp: allowCatchUp) {
          evaluate(spec, manual: false)
        }
      }
    }
  }
  func checkNow(id: String) {
    queue.async { [weak self] in
      guard let self, let spec = self.specs[id] else { return }
      self.evaluate(spec, manual: true)
    }
  }
  func stop() {
    queue.async { [weak self] in
      self?.timers.values.forEach { $0.cancel() }
      self?.timers.removeAll()
      self?.pending.removeAll()
      self?.specs.removeAll()
    }
  }
  private func evaluate(_ spec: WatcherSpec, manual: Bool) {
    guard specs[spec.id] == spec, pending[spec.id] == nil else { return }
    let ticket = UUID()
    pending[spec.id] = ticket
    Task {
      let result = await Self.check(spec)
      self.queue.async { [self] in
        guard pending[spec.id] == ticket, specs[spec.id] == spec else { return }
        pending[spec.id] = nil
        var event: String?
        let activityChanged = result.activityID != nil && result.activityID != baselines[spec.key]?.activityID
        if spec.kind == "timer" {
          event = "watchTick"
        } else {
          let previous = baselines[spec.key]
          let rule = spec.rule ?? ((spec.keyword ?? "").isEmpty ? "change" : "appears")
          event = result.event(after: previous, rule: rule)
          if spec.kind == "github", previous == nil, !result.ok { event = "watchDown" }
          if previous != result && (!manual || previous == nil) {
            baselines[spec.key] = result
            persist()
          }
        }
        guard manual || event != nil else { return }
        let reason =
          manual && spec.kind != "timer"
          ? (result.ok ? "watchOK" : "watchDown") : event ?? "watchOK"
        let payload: [String: Any] = [
          "id": spec.id, "reason": reason, "ok": result.ok, "manual": manual,
          "status": result.status, "hit": result.hit,
          "github": result.summary ?? "",
          "review": activityChanged ? (result.reviewState ?? "comment") : "",
          "at": Int64(Date().timeIntervalSince1970 * 1000),
        ]
        DispatchQueue.main.async { [weak self] in self?.onTrigger(payload) }
      }
    }
  }
  static func check(_ spec: WatcherSpec) async -> WatchSample {
    let bad = WatchSample(ok: false, hash: "invalid")
    let keyword = spec.keyword?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let cap = 2 * 1024 * 1024
    func sample(_ data: Data, _ status: Int = 0, _ suffix: String = "") -> WatchSample {
      let hit =
        !keyword.isEmpty
        && String(decoding: data, as: UTF8.self).localizedCaseInsensitiveContains(keyword)
      return WatchSample(
        ok: status == 0 || (200..<400).contains(status),
        hash: fingerprint(data) + suffix + String(status), hit: hit, status: status)
    }
    do {
      switch spec.kind {
      case "github":
        guard let rows = await RepositoryAPI.watch(spec.target, detailed: spec.reviews == true),
          let data = try? JSONSerialization.data(withJSONObject: rows, options:.sortedKeys) else { return bad }
        var result = sample(data, 200)
        if let latest = rows.first, let id = latest["number"] as? Int {
          result.summary = "#\(id) " + String((latest["title"] as? String ?? "").prefix(140))
        }
        if spec.reviews == true {
          func date(_ row: [String:Any]) -> String {
            row["submitted_at"] as? String ?? row["updated_at"] as? String ?? ""
          }
          if let row = rows.filter({ $0["id"] != nil }).max(by: { date($0) < date($1) }),
             let link = row["html_url"] as? String {
            result.activityID = link + date(row)
            result.reviewState = row["state"] as? String
            if date(row) >= (rows.first?["updated_at"] as? String ?? "") {
              result.summary = [row["login"] as? String, result.reviewState, link].compactMap { $0 }.joined(separator:" · ")
            }
          }
        }
        return result
      case "url":
        guard let url = URL(string: spec.target),
          ["http", "https"].contains(url.scheme?.lowercased()), url.user == nil, url.password == nil
        else { return bad }
        var request = URLRequest(
          url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
        request.httpShouldHandleCookies = false
        let (bytes, response) = try await URLSession.shared.bytes(for: request)
        var data = Data()
        for try await b in bytes {
          data.append(b)
          if data.count >= cap { break }
        }
        return sample(data, (response as? HTTPURLResponse)?.statusCode ?? 500)
      case "file":
        guard let path = spec.root, path.hasPrefix("/"), path != "/" else { return bad }
        let root = URL(fileURLWithPath: path, isDirectory: true).resolvingSymlinksInPath()
          .standardizedFileURL
        let url = URL(fileURLWithPath: spec.target, relativeTo: root).standardizedFileURL
        guard root.path != "/", ToolAccess.inside(url, root: root) else { return bad }
        let attrs = try url.resourceValues(forKeys: [
          .isDirectoryKey, .isRegularFileKey, .contentModificationDateKey, .fileSizeKey,
        ])
        if attrs.isDirectory == true {
          let entries = try FileManager.default.contentsOfDirectory(atPath: url.path).sorted()
          return sample(Data(entries.joined(separator: "\n").utf8))
        }
        guard attrs.isRegularFile == true else { return bad }
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        if (attrs.fileSize ?? 0) > cap {
          try file.seek(toOffset: UInt64((attrs.fileSize ?? cap) - cap))
        }
        return sample(
          try file.read(upToCount: cap) ?? Data(), 0,
          String(attrs.contentModificationDate?.timeIntervalSince1970 ?? 0))
      case "timer": return WatchSample(ok: true, hash: "timer")
      default: return bad
      }
    } catch { return bad }
  }
}
