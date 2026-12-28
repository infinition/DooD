import AppKit
import Foundation

actor DocumentLibrary {
  static let shared = DocumentLibrary()
  private var index: DocumentIndex?
  private let location: URL
  private var jobs = [Int: Task<Void, Never>]()
  private var reports = [Int: Report]()
  private struct Report {
    var read = 0, skipped = 0, failed = false
    var counts = [String: Int]()
  }
  init(
    location: URL = FileManager.default.urls(
      for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent(
        "Doodarium/Doodarium-index/library.sqlite")
  ) {
    self.location = location
  }
  private func database() throws -> DocumentIndex {
    if let index { return index }
    let db = try DocumentIndex(url: location)
    index = db
    return db
  }
  func request(bot: String, action: String, root: Int = 0, url: URL? = nil, text: String = "") async
    -> [String: Any]
  {
    guard !bot.isEmpty else { return ["ok": false] }
    do {
      let db = try database()
      let roots = try db.folders(bot: bot)
      switch action {
      case "search":
        return ["ok": true, "hits": try db.search(bot: bot, text: text)]
      case "reveal":
        guard let file = try db.source(bot: bot, id: root) else { return ["ok": false] }
        await MainActor.run { NSWorkspace.shared.activateFileViewerSelecting([file]) }
        return ["ok": true]
      case "add":
        guard let folder = url?.resolvingSymlinksInPath().standardizedFileURL, folder.path != "/",
          folder.path != FileManager.default.homeDirectoryForCurrentUser.path,
          (try? folder.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true
        else { return ["ok": false] }
        let id = try db.grant(folder, bot: bot)
        start(id, folder)
      case "remove":
        guard roots[root] != nil else { return ["ok": false] }
        try db.revoke(root, bot: bot)
        if try !db.exists(root) { jobs[root]?.cancel() }
      case "refresh":
        guard let folder = roots[root] else { return ["ok": false] }
        start(root, folder)
      case "model":
        guard let url, url.pathExtension.lowercased() == "bin" else { return ["ok": false] }
        UserDefaults.standard.set(url.path, forKey: "localTranscriptionModel")
      case "status": break
      default: return ["ok": false]
      }
      var list = [[String: Any]]()
      for (id, folder) in try db.folders(bot: bot).sorted(by: { $0.key < $1.key }) {
        var info = reports[id] ?? Report()
        if info.counts.isEmpty {
          info.counts = try db.counts(id)
          reports[id] = info
        }
        list.append([
          "id": id, "name": folder.lastPathComponent, "running": jobs[id] != nil, "read": info.read,
          "skipped": info.skipped, "failed": info.failed, "counts": info.counts,
        ])
      }
      return [
        "ok": true, "folders": list,
        "model": (UserDefaults.standard.string(forKey: "localTranscriptionModel") as NSString?)?
          .lastPathComponent ?? "",
      ]
    } catch { return ["ok": false] }
  }
  private func start(_ id: Int, _ folder: URL) {
    guard jobs[id] == nil else { return }
    reports[id] = Report()
    let model = UserDefaults.standard.string(forKey: "localTranscriptionModel").map {
      URL(fileURLWithPath: $0)
    }
    jobs[id] = Task.detached(priority: .utility) { [weak self] in
      guard let self else { return }
      do {
        try await self.scan(id, folder, model)
        await self.finish(id, false)
      } catch { await self.finish(id, true) }
    }
  }
  private func finish(_ id: Int, _ failed: Bool) {
    jobs[id] = nil
    reports[id]?.failed = failed
    reports[id]?.counts = [:]
  }
  private func scan(_ id: Int, _ folder: URL, _ model: URL?) async throws {
    let db = try database()
    var old = try db.stamps(id)
    var incomplete = false
    let keys: [URLResourceKey] = [
      .isDirectoryKey, .isSymbolicLinkKey, .isRegularFileKey, .contentModificationDateKey,
      .fileSizeKey,
    ]
    guard
      let files = FileManager.default.enumerator(
        at: folder, includingPropertiesForKeys: keys,
        options: [.skipsHiddenFiles, .skipsPackageDescendants],
        errorHandler: { _, _ in
          incomplete = true
          return true
        })
    else { throw IndexError.invalid }
    var iterations = 0
    while let file = files.nextObject() as? URL {
      try Task.checkCancellation()
      iterations += 1
      if iterations % 100 == 0 { await Task.yield() }
      guard let attrs = try? file.resourceValues(forKeys: Set(keys)), attrs.isSymbolicLink != true
      else {
        files.skipDescendants()
        continue
      }
      if attrs.isDirectory == true {
        if DocumentReader.ignored.contains(file.lastPathComponent.lowercased()) {
          files.skipDescendants()
        }
        continue
      }
      guard DocumentReader.supported(file), let stamp = DocumentIndex.stamp(file),
        ToolAccess.inside(file, root: folder)
      else { continue }
      let relative = file.pathComponents.suffix(files.level).joined(separator: "/")
      reports[id]?.read += 1
      guard old.removeValue(forKey: relative) != stamp else { continue }
      let parts = await DocumentReader.extract(file, model: model)
      try Task.checkCancellation()
      guard stamp == DocumentIndex.stamp(file), ToolAccess.inside(file, root: folder) else {
        continue
      }
      if parts.isEmpty { reports[id]?.skipped += 1 }
      try db.replace(id, path: relative, stamp: stamp, parts: parts)
      await Task.yield()
    }
    guard !incomplete else { throw IndexError.invalid }
    for path in old.keys {
      try Task.checkCancellation()
      try db.replace(id, path: path, stamp: "", parts: [])
    }
  }
}
