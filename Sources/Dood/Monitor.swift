import CryptoKit
import Foundation

struct WatcherSpec: Codable, Equatable {
  let id: String
  let botId: String
  let name: String
  let kind: String
  let target: String
  let keyword: String?
  let intervalMinutes: Double
  let active: Bool
  var created: Double?
}

final class WatcherMonitor: @unchecked Sendable {
  private var specs = [String: WatcherSpec]()
  private var timers = [String: DispatchSourceTimer]()
  private var baselines = [String: String]()
  private let queue = DispatchQueue(label: "com.infinition.Dood.watchers", qos: .utility)
  private let onTrigger: ([String: Any]) -> Void

  init(onTrigger: @escaping ([String: Any]) -> Void) {
    self.onTrigger = onTrigger
  }

  func sync(json: String) {
    guard let data = json.data(using: .utf8),
      let list = try? JSONDecoder().decode([WatcherSpec].self, from: data)
    else { return }

    queue.async { [weak self] in
      guard let self else { return }
      let nextActive = Dictionary(
        uniqueKeysWithValues: list.filter { $0.active }.map { ($0.id, $0) })

      for id in Array(self.timers.keys) {
        if nextActive[id] != self.specs[id] {
          self.timers[id]?.cancel()
          self.timers.removeValue(forKey: id)
        }
      }
      for id in Array(self.baselines.keys) where nextActive[id] == nil {
        self.baselines.removeValue(forKey: id)
      }

      self.specs = nextActive

      for (id, spec) in nextActive where self.timers[id] == nil {
        let interval = max(15.0, spec.intervalMinutes * 60.0)
        let timer = DispatchSource.makeTimerSource(queue: self.queue)
        let age = Date().timeIntervalSince1970 - (spec.created ?? 0) / 1000
        let first = spec.created == nil ? interval : interval - max(0, age).truncatingRemainder(dividingBy: interval)
        timer.schedule(deadline: .now() + first, repeating: interval, leeway: .seconds(2))
        timer.setEventHandler { [weak self] in
          self?.evaluate(spec: spec, manual: false)
        }
        self.timers[id] = timer
        timer.resume()
        if spec.kind != "timer", self.baselines[id] == nil {
          self.captureBaseline(spec: spec)
        }
      }
    }
  }

  func checkNow(id: String) {
    queue.async { [weak self] in
      guard let self, let spec = self.specs[id] else { return }
      self.evaluate(spec: spec, manual: true)
    }
  }

  func stop() {
    queue.async { [weak self] in
      guard let self else { return }
      for timer in self.timers.values { timer.cancel() }
      self.timers.removeAll()
      self.specs.removeAll()
      self.baselines.removeAll()
    }
  }

  private func captureBaseline(spec: WatcherSpec) {
    Task { [weak self] in
      guard let self else { return }
      let result = await self.runCheck(spec: spec)
      self.queue.async { [weak self] in
        self?.baselines[spec.id] = result.fingerprint
      }
    }
  }

  private func evaluate(spec: WatcherSpec, manual: Bool) {
    Task { [weak self] in
      guard let self else { return }
      let result = await self.runCheck(spec: spec)
      let changed: Bool = self.queue.sync {
        let previous = self.baselines[spec.id]
        self.baselines[spec.id] = result.fingerprint
        if manual { return true }
        if spec.kind == "timer" { return true }
        if result.matchedKeyword { return true }
        guard let previous else { return false }
        return previous != result.fingerprint
      }
      guard changed || manual else { return }
      let payload: [String: Any] = [
        "id": spec.id,
        "botId": spec.botId,
        "name": spec.name,
        "kind": spec.kind,
        "target": spec.target,
        "manual": manual,
        "changed": changed,
        "ok": result.ok,
        "summary": result.summary,
        "at": Int64(Date().timeIntervalSince1970 * 1000),
      ]
      DispatchQueue.main.async { [weak self] in
        self?.onTrigger(payload)
      }
    }
  }

  private func runCheck(spec: WatcherSpec) async -> (
    ok: Bool, fingerprint: String, summary: String, matchedKeyword: Bool
  ) {
    switch spec.kind {
    case "url":
      guard let url = URL(string: spec.target), ["http", "https"].contains(url.scheme?.lowercased())
      else {
        return (false, "invalid-url", "Invalid URL: \(spec.target)", false)
      }
      var req = URLRequest(url: url)
      req.timeoutInterval = 12
      req.setValue("Dood-Watcher/0.2", forHTTPHeaderField: "User-Agent")
      do {
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        let text = String(data: data.prefix(40000), encoding: .utf8) ?? ""
        let kw = spec.keyword?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let hit = !kw.isEmpty && text.localizedCaseInsensitiveContains(kw)
        let summary =
          "HTTP \(status), \(data.count) bytes"
          + (kw.isEmpty ? "" : hit ? ", keyword '\(kw)' matched" : ", keyword '\(kw)' not found")
        return (status >= 200 && status < 400, "\(status):\(digest)", summary, hit)
      } catch {
        return (false, "err:\(error.localizedDescription)", "Fetch error: \(error.localizedDescription)", false)
      }

    case "file":
      let expanded = (spec.target as NSString).expandingTildeInPath
      let fm = FileManager.default
      var isDir: ObjCBool = false
      guard fm.fileExists(atPath: expanded, isDirectory: &isDir) else {
        return (false, "missing", "Path not found: \(expanded)", false)
      }
      if isDir.boolValue {
        let items = (try? fm.contentsOfDirectory(atPath: expanded))?.sorted() ?? []
        let fingerprint = "dir:\(items.count):\(items.prefix(40).joined(separator: ","))"
        return (true, fingerprint, "Directory (\(items.count) items)", false)
      }
      let attrs = try? fm.attributesOfItem(atPath: expanded)
      let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
      let mod = (attrs?[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
      let kw = spec.keyword?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      var hit = false
      if !kw.isEmpty, let content = try? String(contentsOfFile: expanded, encoding: .utf8) {
        hit = content.localizedCaseInsensitiveContains(kw)
      }
      let summary =
        "File exists (\(size) bytes, updated \(Int(mod)))"
        + (kw.isEmpty ? "" : hit ? ", keyword '\(kw)' matched" : ", keyword '\(kw)' not found")
      return (true, "file:\(size):\(Int(mod))", summary, hit)

    default:
      let note = spec.target.isEmpty ? spec.name : spec.target
      return (true, "tick:\(Int(Date().timeIntervalSince1970))", "Check-in reminder: \(note)", false)
    }
  }
}
