import AppKit
import Foundation

actor DocumentLibrary {
  static let shared = DocumentLibrary()
  private var index: DocumentIndex?
  private let location: URL
  private var jobs = [Int: Task<Void, Never>]()
  private var streams = [Int: DocumentEvents]()
  private var debounce = [Int: Task<Void, Never>]()
  private var pending = [Int: Set<String>]()
  private var fullScan = Set<Int>()
  private var reports = [Int: Report]()
  private struct Report {
    var transcribing = false, read = 0, failed = false, processed = 0, total = 0, current = ""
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
  func retire(_ bot:String) {
    guard FileManager.default.fileExists(atPath:location.path), let db=try? database(),
      let roots=try? db.folders(bot:bot) else { return }
    for id in roots.keys {
      do {
        try db.revoke(id,bot:bot)
        if try !db.exists(id) {
          detach(id)
          jobs[id]?.cancel()
          reports[id]=nil
        }
      } catch { reports[id]=Report(failed:true) }
    }
  }
  func grantedBots() -> [String]? {
    guard FileManager.default.fileExists(atPath: location.path) else { return [] }
    return try? database().grantedBots()
  }
  func botTopics() -> [String: [String]] {
    guard FileManager.default.fileExists(atPath: location.path),
      let db = try? database(),
      let bots = try? db.grantedBots()
    else { return [:] }
    var out = [String: [String]]()
    for b in bots {
      if let list = try? db.topics(bot: b), !list.isEmpty { out[b] = list }
    }
    return out
  }
  private var onFolderChange: (@MainActor @Sendable () -> Void)?
  func restore(onFolderChange: (@MainActor @Sendable () -> Void)? = nil) {
    self.onFolderChange = onFolderChange
    guard FileManager.default.fileExists(atPath: location.path),
      let folders = try? database().automaticFolders()
    else { return }
    for (id, folder) in folders where streams[id] == nil {
      do {
        try listen(id, folder)
        start(id, folder)
      } catch { reports[id] = Report(failed: true) }
    }
  }
  private func listen(_ id: Int, _ folder: URL) throws {
    guard streams[id] == nil else { return }
    guard !ToolAccess.inside(location, root: folder),
      let stream = DocumentEvents(
        folder: folder.hasDirectoryPath ? folder : folder.deletingLastPathComponent(),
        notify: { [weak self] changes in
          if !folder.hasDirectoryPath {
            guard changes?.contains(folder.path) != false else { return }
            Task { await self?.changed(id, folder, nil) }
            return
          }
          Task { await self?.changed(id, folder, changes) }
        })
    else { throw IndexError.invalid }
    streams[id] = stream
  }
  private func detach(_ id: Int) {
    streams[id] = nil
    debounce.removeValue(forKey: id)?.cancel()
    pending[id] = nil
    fullScan.remove(id)
  }
  private func changed(_ id: Int, _ folder: URL, _ paths: [String]?) {
    guard streams[id] != nil else { return }
    if let paths, !fullScan.contains(id), (pending[id]?.count ?? 0) + paths.count <= 512 {
      pending[id, default: []].formUnion(paths)
    } else {
      pending[id] = nil
      fullScan.insert(id)
    }
    debounce[id]?.cancel()
    debounce[id] = Task { [weak self] in
      do { try await Task.sleep(nanoseconds: 1_200_000_000) } catch { return }
      guard !Task.isCancelled else { return }
      await self?.flush(id, folder)
    }
  }
  private func flush(_ id: Int, _ folder: URL) {
    debounce[id] = nil
    guard streams[id] != nil, jobs[id] == nil else { return }
    let paths = pending.removeValue(forKey: id)
    let full = fullScan.remove(id) != nil
    if full || paths != nil {
      start(id, folder, paths: full ? nil : paths)
      if let onFolderChange { Task { @MainActor in onFolderChange() } }
    }
  }
  func request(
    bot: String, action: String, root: Int = 0, url: URL? = nil, text: String = "",
    recipients: [String] = []
  ) async
    -> [String: Any]
  {
    guard !bot.isEmpty else { return ["ok": false] }
    do {
      let db = try database()
      let roots = try db.folders(bot: bot)
      switch action {
      case "inventory":
        guard roots[root] != nil,
          let options = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
        else { return ["ok": false] }
        return try db.inventory(
          root, filter: options["filter"] as? String ?? "",
          offset: options["offset"] as? Int ?? 0,
          skippedOnly: options["skipped"] as? Bool ?? false)
      case "share":
        try db.share(root, from: bot, with: recipients)
        return ["ok": true, "granted": try db.grantedBots()]
      case "search":
        var searchQuery = text
        var fileFilter = ""
        var limit = 5
        if text.hasPrefix("{"),
          let data = text.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let q = obj["query"] as? String
        {
          searchQuery = q
          fileFilter = (obj["file"] as? String) ?? ""
          if let n = obj["limit"] as? Int { limit = max(1, min(n, 8)) }
        }
        return [
          "ok": true,
          "hits": try db.search(
            bot: bot, text: searchQuery, limit: limit, fileFilter: fileFilter, members: recipients),
        ]
      case "reveal":
        guard let file = try db.source(bot: bot, id: root) else { return ["ok": false] }
        let target = try db.playableSource(bot:bot,id:root,file:file,locator:text)
        await MainActor.run { DocumentPreview.shared.show(target,locator:text) }
        return ["ok": true]
      case "add":
        guard let folder = url?.resolvingSymlinksInPath().standardizedFileURL, folder.path != "/",
          folder.path != FileManager.default.homeDirectoryForCurrentUser.path,
          let directory = try folder.resourceValues(forKeys: [.isDirectoryKey]).isDirectory,
          directory || (DocumentReader.supported(folder) && DocumentIndex.stamp(folder) != nil)
        else { return ["ok": false] }
        let id = try db.grant(folder, bot: bot, additional: recipients, single: !directory)
        start(id, folder)
      case "remove":
        guard roots[root] != nil else { return ["ok": false] }
        try db.revoke(root, bot: bot)
        if try !db.exists(root) {
          detach(root)
          jobs[root]?.cancel()
        }
      case "enable", "disable":
        guard let folder = roots[root] else { return ["ok": false] }
        let enabled = action == "enable"
        if enabled { try listen(root, folder) }
        do { try db.setAutomatic(root, enabled: enabled) } catch {
          detach(root)
          throw error
        }
        if enabled { start(root, folder) } else { detach(root) }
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
          "members": try db.members(id), "automatic": streams[id] != nil, "id": id,
          "name": folder.lastPathComponent,
          "running": jobs[id] != nil, "read": info.read,
          "transcribing": info.transcribing, "processed": info.processed, "total": info.total,
          "current": info.current, "skipped": info.counts["skipped"] ?? 0, "failed": info.failed,
          "counts": info.counts,
        ])
      }
      return [
        "ok": true, "folders": list, "topics": try db.topics(bot: bot),
        "model": (UserDefaults.standard.string(forKey: "localTranscriptionModel") as NSString?)?
          .lastPathComponent ?? "",
      ]
    } catch { return ["ok": false] }
  }
  private func start(_ id: Int, _ folder: URL, paths: Set<String>? = nil) {
    guard jobs[id] == nil else { return }
    reports[id] = Report()
    let model = UserDefaults.standard.string(forKey: "localTranscriptionModel").map {
      URL(fileURLWithPath: $0)
    }
    jobs[id] = Task.detached(priority: .utility) { [weak self] in
      guard let self else { return }
      do {
        if let paths {
          try await self.incremental(id, folder, model, paths)
        } else {
          try await self.scan(id, folder, model)
        }
        await self.finish(id, folder, false)
      } catch { await self.finish(id, folder, true) }
    }
  }
  private func finish(_ id: Int, _ folder: URL, _ failed: Bool) {
    jobs[id] = nil
    reports[id]?.failed = failed
    reports[id]?.counts = [:]
    if debounce[id] == nil { flush(id, folder) }
  }
  private func incremental(_ id: Int, _ folder: URL, _ model: URL?, _ paths: Set<String>)
    async throws
  {
    let db = try database()
    let prefix = folder.path + "/"
    for path in paths {
      try Task.checkCancellation()
      // macOS may report /private/var for a root granted as /var.
      let url = URL(fileURLWithPath: path).standardizedFileURL
      let file = url.deletingLastPathComponent().resolvingSymlinksInPath().appendingPathComponent(
        url.lastPathComponent)
      guard file.path.hasPrefix(prefix), ToolAccess.inside(file, root: folder) else { continue }
      let relative = String(file.path.dropFirst(prefix.count))
      let parts = relative.split(separator: "/")
      guard
        !parts.contains(where: {
          $0.hasPrefix(".") || DocumentReader.ignored.contains($0.lowercased())
        })
      else { continue }
      var parent = folder
      var skip = false
      for dir in parts.dropLast() {
        parent.appendPathComponent(String(dir), isDirectory: true)
        if let a = try? parent.resourceValues(forKeys: [
          .isPackageKey, .isHiddenKey, .isSymbolicLinkKey,
        ]),
          a.isPackage == true || a.isHidden == true || a.isSymbolicLink == true
        {
          skip = true
          break
        }
      }
      if skip { continue }
      reports[id]?.read += 1
      guard let stamp = DocumentIndex.stamp(file) else {
        try db.replace(id, path: relative, stamp: "", parts: [])
        reports[id]?.counts = [:]
        continue
      }
      if try db.version(id, path: relative) == stamp { continue }
      try await indexFile(id, file, relative, stamp, folder, model)
    }
  }
  private func indexFile(
    _ id: Int, _ file: URL, _ relative: String, _ stamp: String, _ folder: URL, _ model: URL?
  ) async throws {
    reports[id]?.current = relative
    defer {
      reports[id]?.current = ""
      reports[id]?.processed = 0
      reports[id]?.total = 0
      reports[id]?.transcribing = false
    }
    let parts:[Passage]
    let base=file.deletingPathExtension()
    if let model, DocumentReader.media.contains(file.pathExtension.lowercased()),
       !["srt","vtt"].contains(where:{ DocumentIndex.stamp(base.appendingPathExtension($0)) != nil }) {
      let db = try database()
      let version = [stamp,model.path,DocumentIndex.stamp(model) ?? ""].joined(separator:"|")
      var chunks = try db.resume(id,relative,version)
      let total = try await DocumentReader.duration(file)
      reports[id]?.transcribing = true
      reports[id]?.total=total
      reports[id]?.processed=chunks.count
      while chunks.count < total {
        try Task.checkCancellation()
        guard ToolAccess.inside(file,root:folder), stamp == DocumentIndex.stamp(file) else { return }
        let passages = try await DocumentReader.transcribe(file,model:model,start:chunks.count*300)
        try Task.checkCancellation()
        try db.checkpoint(id,relative,version,chunks.count,passages)
        chunks.append(passages)
        reports[id]?.processed=chunks.count
      }
      reports[id]?.transcribing = false
      parts=chunks.flatMap { $0 }
    } else {
      parts=await DocumentReader.extract(file,model:model)
    }
    try Task.checkCancellation()
    guard stamp == DocumentIndex.stamp(file), ToolAccess.inside(file, root: folder) else { return }
    let db = try database()
    // Keep searches and revocations responsive while embedding a long document.
    var vectors = [DocumentIndex.Vector?]()
    vectors.reserveCapacity(parts.count)
    reports[id]?.processed = 0
    reports[id]?.total = parts.count
    for part in parts {
      try Task.checkCancellation()
      vectors.append(autoreleasepool { db.encode(part) })
      if vectors.count.isMultiple(of: 3) {
        reports[id]?.processed = vectors.count
        await Task.yield()
      }
    }
    try Task.checkCancellation()
    guard stamp == DocumentIndex.stamp(file), ToolAccess.inside(file, root: folder) else { return }
    try db.replace(id, path: relative, stamp: stamp, parts: parts, encoded: vectors)
    reports[id]?.counts = [:]
    await Task.yield()
  }
  private func scan(_ id: Int, _ folder: URL, _ model: URL?) async throws {
    let db = try database()
    // A grant for one file must never become recursive if the path is replaced.
    if !folder.hasDirectoryPath {
      let name = folder.lastPathComponent
      reports[id]?.read = 1
      guard let stamp = DocumentIndex.stamp(folder), ToolAccess.inside(folder, root: folder) else {
        try db.replace(id, path: name, stamp: "", parts: [])
        return
      }
      if try db.version(id, path: name) != stamp {
        try await indexFile(id, folder, name, stamp, folder, model)
      }
      return
    }
    var old = try db.stamps(id)
    for path in try db.partialFiles(id) { old[path] = "" }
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
      try await indexFile(id, file, relative, stamp, folder, model)
    }
    guard !incomplete else { throw IndexError.invalid }
    for path in old.keys {
      try Task.checkCancellation()
      try db.replace(id, path: path, stamp: "", parts: [])
    }
  }
}
