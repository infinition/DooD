import CryptoKit
import Foundation

private struct FileCheckpoint: Codable {
  let path: String
  let before: Data?
  let checksum: Data
  let mode: Int?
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
        mode: mode)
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
      return id
    }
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
