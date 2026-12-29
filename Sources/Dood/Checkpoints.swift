import CryptoKit
import Foundation

private struct FileCheckpoint: Codable {
  let path: String
  let before: Data?
  let checksum: Data
  let mode: Int?
  let createdAt: Double?
}

final class CheckpointStore: @unchecked Sendable {
  static let shared = CheckpointStore()
  private let lock = NSLock()
  private let root: URL
  init(
    root: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("Doodarium/checkpoints")
  ) { self.root = root }

  private func read(_ url: URL) throws -> Data? {
    let fm = FileManager.default
    if (try? fm.destinationOfSymbolicLink(atPath: url.path)) != nil {
      throw CocoaError(.fileWriteNoPermission)
    }
    guard fm.fileExists(atPath: url.path) else { return nil }
    let attr = try fm.attributesOfItem(atPath: url.path)
    guard attr[.type] as? FileAttributeType == .typeRegular else {
      throw CocoaError(.fileWriteNoPermission)
    }
    return try Data(contentsOf: url)
  }

  func commit(url: URL, expected: Data? = nil, replacement: Data) throws -> String {
    try write(url:url,expected:expected,replacement:replacement).id
  }

  func write(url: URL, expected: Data? = nil, replacement: Data) throws -> (id:String, before:Data?) {
    try lock.withLock {
      let fm = FileManager.default
      let previous = try read(url)
      if let expected, previous != expected { throw CocoaError(.fileWriteFileExists) }
      let id = UUID().uuidString
      let record = root.appendingPathComponent(id + ".json")
      let mode = (try? fm.attributesOfItem(atPath: url.path)[.posixPermissions]) as? Int
      let target = url.resolvingSymlinksInPath().standardizedFileURL
      let entry = FileCheckpoint(
        path: target.path, before: previous, checksum: Data(SHA256.hash(data: replacement)),
        mode: mode, createdAt: Date().timeIntervalSince1970)
      try fm.createDirectory(
        at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
      try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: root.path)
      try JSONEncoder().encode(entry).write(to: record, options: .atomic)
      do {
        try fm.createDirectory(
          at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        guard try read(target) == previous else { throw CocoaError(.fileWriteFileExists) }
        try replacement.write(to: target, options: previous == nil ? .withoutOverwriting : .atomic)
      } catch {
        try? fm.removeItem(at: record)
        throw error
      }
      if let mode {
        try fm.setAttributes([.posixPermissions: mode & 0o777], ofItemAtPath: target.path)
      }
      _ = pruneLocked(maxAgeDays: 14, maxCount: 100, now: Date().timeIntervalSince1970)
      return (id,previous)
    }
  }

  @discardableResult
  func prune(
    maxAgeDays: Double = 14,
    maxCount: Int = 100,
    now: Double = Date().timeIntervalSince1970
  ) -> Int {
    lock.withLock {
      pruneLocked(maxAgeDays: maxAgeDays, maxCount: maxCount, now: now)
    }
  }

  private func pruneLocked(maxAgeDays: Double, maxCount: Int, now: Double) -> Int {
    let fm = FileManager.default
    guard
      let urls = try? fm.contentsOfDirectory(
        at: root, includingPropertiesForKeys: [.contentModificationDateKey],
        options: .skipsHiddenFiles)
    else { return 0 }
    let jsonFiles = urls.filter { $0.pathExtension == "json" }
    let cutoff = now - maxAgeDays * 86400
    var kept = [(url: URL, at: Double)]()
    var removed = 0
    for url in jsonFiles {
      let mtime =
        (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate?
          .timeIntervalSince1970) ?? 0
      let stamp =
        (try? JSONDecoder().decode(FileCheckpoint.self, from: Data(contentsOf: url)).createdAt)
        ?? mtime
      if stamp < cutoff {
        try? fm.removeItem(at: url)
        removed += 1
      } else {
        kept.append((url, stamp))
      }
    }
    if kept.count > maxCount {
      kept.sort { $0.at > $1.at }
      for drop in kept.dropFirst(maxCount) {
        try? fm.removeItem(at: drop.url)
        removed += 1
      }
    }
    return removed
  }

  func undo(id: String) -> [String: Any] {
    lock.withLock {
      let failed: [String: Any] = ["ok": false, "id": id, "error": "undoMissing"]
      guard UUID(uuidString: id) != nil else { return failed }
      let record = root.appendingPathComponent(id + ".json")
      do {
        let cp = try JSONDecoder().decode(FileCheckpoint.self, from: Data(contentsOf: record))
        let target = URL(fileURLWithPath: cp.path)
        guard target.resolvingSymlinksInPath().path == cp.path, let now = try read(target),
          Data(SHA256.hash(data: now)) == cp.checksum
        else {
          return ["ok": false, "id": id, "error": "undoConflict"]
        }
        let fm = FileManager.default
        if let before = cp.before {
          try before.write(to: target, options: .atomic)
          if let mode = cp.mode {
            try fm.setAttributes([.posixPermissions: mode & 0o777], ofItemAtPath: target.path)
          }
        } else {
          try fm.removeItem(at: target)
        }
        try fm.removeItem(at: record)
        return [
          "ok": true, "id": id, "path": cp.path,
          "action": cp.before == nil ? "removed" : "restored",
        ]
      } catch { return failed }
    }
  }
}
