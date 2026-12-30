import Accelerate
import Foundation
import NaturalLanguage
import SQLite3

struct Passage: Sendable, Codable {
  let locator: String
  let text: String
  static func split(_ input: String, at locator: String) -> [Passage] {
    var result = [Passage]()
    var remaining = input[...]
    while !remaining.isEmpty {
      var slice = remaining.prefix(850)
      if slice.endIndex != remaining.endIndex, slice.count == 850,
        let end = slice.dropFirst(540).lastIndex(where: { $0.isWhitespace })
      {
        slice = slice[..<end]
      }
      let text = slice.trimmingCharacters(in: .whitespacesAndNewlines)
      if !text.isEmpty { result.append(Passage(locator: locator, text: text)) }
      if slice.endIndex == remaining.endIndex { break }
      remaining = remaining[slice.dropLast(110).endIndex...]
    }
    return result
  }
}

private let indexTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
enum IndexError: Error { case database, invalid }
final class DocumentIndex {
  private let db: OpaquePointer
  private let models: [String: NLEmbedding]
  init(url: URL, semantic: Bool = true) throws {
    try FileManager.default.createDirectory(
      at: url.deletingLastPathComponent(), withIntermediateDirectories: true,
      attributes: [.posixPermissions: 0o700])
    var handle: OpaquePointer?
    guard sqlite3_open(url.path, &handle) == SQLITE_OK, let handle else {
      sqlite3_close(handle)
      throw IndexError.database
    }
    db = handle
    models =
      semantic
      ? [
        "fr": NLEmbedding.sentenceEmbedding(for: .french),
        "en": NLEmbedding.sentenceEmbedding(for: .english),
      ].compactMapValues { $0 } : [:]
    sqlite3_busy_timeout(db, 3000)
    try sql(
      """
        PRAGMA journal_mode=WAL;
        PRAGMA foreign_keys=ON;
        PRAGMA secure_delete=ON;
        CREATE TABLE IF NOT EXISTS roots(id INTEGER PRIMARY KEY AUTOINCREMENT,path TEXT UNIQUE NOT NULL);
        CREATE TABLE IF NOT EXISTS singles(root INTEGER PRIMARY KEY REFERENCES roots ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS automatic(root INTEGER PRIMARY KEY REFERENCES roots ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS access(bot TEXT,root INTEGER REFERENCES roots ON DELETE CASCADE,PRIMARY KEY(bot,root));
        CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY AUTOINCREMENT,root INTEGER REFERENCES roots ON DELETE CASCADE,path TEXT,stamp TEXT,UNIQUE(root,path));
        CREATE TABLE IF NOT EXISTS parts(id INTEGER PRIMARY KEY,doc INTEGER REFERENCES docs ON DELETE CASCADE,ord INTEGER,loc TEXT,body TEXT,UNIQUE(doc,ord));
        CREATE TABLE IF NOT EXISTS vectors(part INTEGER PRIMARY KEY REFERENCES parts ON DELETE CASCADE,root INTEGER,model TEXT,vec BLOB);
        CREATE TABLE IF NOT EXISTS slices(root INTEGER REFERENCES roots ON DELETE CASCADE,path TEXT,stamp TEXT,n INTEGER,data TEXT,PRIMARY KEY(root,path,n));
        CREATE TABLE IF NOT EXISTS bands(part INTEGER PRIMARY KEY REFERENCES vectors ON DELETE CASCADE,root INTEGER,a INTEGER,b INTEGER,c INTEGER);
        CREATE INDEX IF NOT EXISTS band_a ON bands(root,a);
        CREATE INDEX IF NOT EXISTS band_b ON bands(root,b);
        CREATE INDEX IF NOT EXISTS band_c ON bands(root,c);
        CREATE INDEX IF NOT EXISTS vectors_root ON vectors(root);
        CREATE VIRTUAL TABLE IF NOT EXISTS terms USING fts5(name,body,tokenize='unicode61 remove_diacritics 2');
        CREATE TRIGGER IF NOT EXISTS forget AFTER DELETE ON parts BEGIN DELETE FROM terms WHERE rowid=old.id; END;
      """)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
  }
  deinit { sqlite3_close(db) }
  private func sql(_ s: String) throws {
    guard sqlite3_exec(db, s, nil, nil, nil) == SQLITE_OK else { throw IndexError.database }
  }
  private func query(_ s: String, _ values: [Any] = [], row: (OpaquePointer) -> Void = { _ in })
    throws
  {
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, s, -1, &stmt, nil) == SQLITE_OK, let stmt else {
      throw IndexError.database
    }
    defer { sqlite3_finalize(stmt) }
    for (offset, v) in values.enumerated() {
      let i = Int32(offset + 1)
      switch v {
      case let text as String: sqlite3_bind_text(stmt, i, text, -1, indexTransient)
      case let n as Int: sqlite3_bind_int64(stmt, i, Int64(n))
      case let data as Data:
        _ = data.withUnsafeBytes {
          sqlite3_bind_blob(stmt, i, $0.baseAddress, Int32($0.count), indexTransient)
        }
      default: throw IndexError.invalid
      }
    }
    while true {
      switch sqlite3_step(stmt) {
      case SQLITE_ROW: row(stmt)
      case SQLITE_DONE: return
      default: throw IndexError.database
      }
    }
  }
  private func transaction(_ work: () throws -> Void) throws {
    try sql("BEGIN IMMEDIATE")
    do {
      try work()
      try sql("COMMIT")
    } catch {
      try? sql("ROLLBACK")
      throw error
    }
  }
  private func number(_ r: OpaquePointer, _ i: Int32 = 0) -> Int { Int(sqlite3_column_int64(r, i)) }
  private func str(_ r: OpaquePointer, _ i: Int32) -> String {
    String(cString: sqlite3_column_text(r, i))
  }
  func grant(_ root: URL, bot: String, additional: [String] = [], single: Bool = false) throws -> Int {
    var id = 0
    try transaction {
      try query("INSERT OR IGNORE INTO roots(path) VALUES(?)", [root.path])
      let inserted = sqlite3_changes(db) == 1
      try query("SELECT id FROM roots WHERE path=?", [root.path]) { id = number($0) }
      if inserted && single { try query("INSERT INTO singles VALUES(?)", [id]) }
      var fileOnly = false
      try query("SELECT 1 FROM singles WHERE root=?", [id]) { _ in fileOnly = true }
      guard fileOnly == single else { throw IndexError.invalid }
      for target in Set([bot] + additional) {
        try query("INSERT OR IGNORE INTO access VALUES(?,?)", [target, id])
      }
    }
    return id
  }
  func members(_ root: Int) throws -> [String] {
    var ids = [String]()
    try query("SELECT bot FROM access WHERE root=? ORDER BY bot", [root]) { ids.append(str($0, 0)) }
    return ids
  }
  func share(_ root: Int, from bot: String, with recipients: [String]) throws {
    guard !recipients.isEmpty else { throw IndexError.invalid }
    try transaction {
      guard try members(root).contains(bot) else { throw IndexError.invalid }
      try query("DELETE FROM access WHERE root=?", [root])
      for target in Set(recipients) {
        try query("INSERT INTO access VALUES(?,?)", [target, root])
      }
    }
  }
  func grantedBots() throws -> [String] {
    var ids = [String]()
    try query("SELECT DISTINCT bot FROM access ORDER BY bot") { ids.append(str($0, 0)) }
    return ids
  }
  func automaticFolders() throws -> [Int: URL] {
    var roots = [Int: URL]()
    try query("SELECT id,path,id IN (SELECT root FROM singles) FROM roots JOIN automatic ON root=id") {
      roots[number($0)] = URL(fileURLWithPath: str($0, 1), isDirectory: number($0, 2) == 0)
    }
    return roots
  }
  func setAutomatic(_ id: Int, enabled: Bool) throws {
    try query(
      enabled ? "INSERT OR IGNORE INTO automatic VALUES(?)" : "DELETE FROM automatic WHERE root=?",
      [id])
  }
  func version(_ id: Int, path: String) throws -> String? {
    var stamp: String?
    try query("SELECT stamp FROM docs WHERE root=? AND path=?", [id, path]) { stamp = str($0, 0) }
    return stamp
  }
  func revoke(_ root: Int, bot: String) throws {
    try transaction {
      try query("DELETE FROM access WHERE bot=? AND root=?", [bot, root])
      try query(
        "DELETE FROM roots WHERE id=? AND NOT EXISTS(SELECT 1 FROM access WHERE root=?)",
        [root, root])
    }
    try sql("PRAGMA wal_checkpoint(PASSIVE)")
  }
  func exists(_ id: Int) throws -> Bool {
    var exists = false
    try query("SELECT 1 FROM roots WHERE id=?", [id]) { _ in exists = true }
    return exists
  }
  func folders(bot: String) throws -> [Int: URL] {
    var roots = [Int: URL]()
    try query("SELECT id,path,id IN (SELECT root FROM singles) FROM roots JOIN access ON root=id WHERE bot=?", [bot]) {
      roots[number($0)] = URL(fileURLWithPath: str($0, 1), isDirectory: number($0, 2) == 0)
    }
    return roots
  }
  func stamps(_ root: Int) throws -> [String: String] {
    var found = [String: String]()
    try query("SELECT path,stamp FROM docs WHERE root=?", [root]) { found[str($0, 0)] = str($0, 1) }
    return found
  }
  func counts(_ root: Int) throws -> [String: Int] {
    var result = [String: Int]()
    try query(
      "SELECT COUNT(DISTINCT docs.id),COUNT(parts.id),COUNT(vectors.part) FROM docs JOIN parts ON parts.doc=docs.id LEFT JOIN vectors ON part=parts.id WHERE docs.root=?",
      [root]
    ) { result = ["files": number($0), "parts": number($0, 1), "vectors": number($0, 2)] }
    try query("SELECT COUNT(*) FROM docs WHERE root=? AND stamp=''", [root]) {
      result["skipped"] = number($0)
    }
    return result
  }

  func inventory(_ root: Int, filter: String, offset: Int, skippedOnly: Bool) throws -> [String:
    Any]
  {
    let clause = "root=? AND instr(lower(path),lower(?))>0" + (skippedOnly ? " AND stamp=''" : "")
    let values: [Any] = [root, String(filter.prefix(180))]
    var count = 0
    try query("SELECT COUNT(*) FROM docs WHERE " + clause, values) { count = number($0) }
    let size = 25
    let start = min(max(offset, 0) / size, max(count - 1, 0) / size) * size
    var items = [[String: Any]]()
    try query(
      """
      SELECT d.id,d.path,d.stamp,
        (SELECT count(*) FROM parts WHERE doc=d.id),
        (SELECT count(*) FROM parts p JOIN vectors v ON v.part=p.id WHERE p.doc=d.id)
      FROM docs d WHERE \(clause) ORDER BY d.path COLLATE NOCASE,d.id LIMIT ? OFFSET ?
      """, values + [size, start]
    ) { r in
      items.append([
        "id": number(r), "path": str(r, 1), "skipped": str(r, 2).isEmpty,
        "parts": number(r, 3), "vectors": number(r, 4),
      ])
    }
    return ["ok": true, "items": items, "total": count, "offset": start, "size": size]
  }
  private func unit(_ model: NLEmbedding, _ text: String) -> [Float]? {
    guard let v = model.vector(for: text), v.count == model.dimension else { return nil }
    let length = sqrt(v.reduce(0) { $0 + $1 * $1 })
    guard length > 0 else { return nil }
    return v.map { Float($0 / length) }
  }
  struct Vector {
    let model: String
    let bytes: Data
  }
  func encode(_ item: Passage) -> Vector? {
    guard !models.isEmpty else { return nil }
    let language = NLLanguageRecognizer.dominantLanguage(for: item.text) == .english ? "en" : "fr"
    guard let model = models[language], let vec = unit(model, item.text) else { return nil }
    return Vector(model: language + String(model.revision), bytes: vec.withUnsafeBytes { Data($0) })
  }
  func resume(_ root:Int, _ path:String, _ stamp:String) throws -> [[Passage]] {
    try query("DELETE FROM slices WHERE root=? AND path=? AND stamp<>?",[root,path,stamp])
    var list = [[Passage]]()
    try query("SELECT n,data FROM slices WHERE root=? AND path=? AND stamp=? ORDER BY n",[root,path,stamp]) { row in
      if number(row) == list.count, let items = try? JSONDecoder().decode([Passage].self, from:Data(str(row,1).utf8)) {
        list.append(items)
      }
    }
    return list
  }
  func checkpoint(_ root:Int, _ path:String, _ stamp:String, _ n:Int, _ passages:[Passage]) throws {
    let json = String(decoding: try JSONEncoder().encode(passages),as:UTF8.self)
    try query("INSERT OR REPLACE INTO slices VALUES(?,?,?,?,?)",[root,path,stamp,n,json])
  }
  func partialFiles(_ root:Int) throws -> [String] {
    var files = [String]()
    try query("SELECT DISTINCT path FROM slices WHERE root=?",[root]) { files.append(str($0,0)) }
    return files
  }

  // Three independent cosine sign sketches. Probe adjacent buckets, then score full vectors.
  static func sketch(_ v: UnsafeBufferPointer<Float>) -> [Int] {
    guard !v.isEmpty else { return [0,0,0] }
    return (0..<3).map { band in
      var mask = 0
      for bit in 0..<6 {
        let start = (band*6+bit)*13
        var sum:Float = 0
        for j in 0..<8 {
          sum += v[((start+j)*97)%v.count] * (j.isMultiple(of:2) ? 1 : -1)
        }
        if sum > 0 { mask |= 1 << bit }
      }
      return mask
    }
  }

  func replace(
    _ root: Int, path: String, stamp: String, parts: [Passage], encoded: [Vector?]? = nil
  ) throws {
    let vectors = encoded ?? parts.map(encode)
    guard vectors.count == parts.count else { throw IndexError.invalid }
    try transaction {
      try query("DELETE FROM slices WHERE root=? AND path=?", [root, path])
      try query("DELETE FROM docs WHERE root=? AND path=?", [root, path])
      guard !stamp.isEmpty else { return }
      // An empty stored stamp marks an extraction with no text. Retry it on the next scan.
      try query(
        "INSERT INTO docs(root,path,stamp) VALUES(?,?,?)", [root, path, parts.isEmpty ? "" : stamp])
      if parts.isEmpty { return }
      let doc = Int(sqlite3_last_insert_rowid(db))
      for (ord, item) in parts.enumerated() {
        try Task.checkCancellation()
        try query(
          "INSERT INTO parts(doc,ord,loc,body) VALUES(?,?,?,?)",
          [doc, ord, item.locator, item.text])
        let part = Int(sqlite3_last_insert_rowid(db))
        try query(
          "INSERT INTO terms(rowid,name,body) VALUES(?,?,?)",
          [part, (path as NSString).lastPathComponent, item.text])
        if let vector = vectors[ord] {
          try query(
            "INSERT INTO vectors VALUES(?,?,?,?)", [part, root, vector.model, vector.bytes])
          let keys = vector.bytes.withUnsafeBytes { Self.sketch($0.bindMemory(to: Float.self)) }
          try query("INSERT INTO bands VALUES(?,?,?,?,?)",[part,root,keys[0],keys[1],keys[2]])
        }
      }
    }
  }
  static func stamp(_ file: URL) -> String? {
    guard
      let a = try? URL(fileURLWithPath: file.path).resourceValues(forKeys: [
        .contentModificationDateKey, .fileSizeKey, .isRegularFileKey, .isSymbolicLinkKey,
      ]), a.isRegularFile == true, a.isSymbolicLink != true
    else { return nil }
    return "\(a.contentModificationDate?.timeIntervalSince1970 ?? 0):\(a.fileSize ?? 0)"
  }
  func source(bot: String, id: Int) throws -> URL? {
    var url: URL?
    try query(
      "SELECT roots.path,d.path,d.stamp,roots.id IN (SELECT root FROM singles) FROM roots JOIN access ON access.root=roots.id JOIN docs d ON d.root=roots.id WHERE bot=? AND d.id=?",
      [bot, id]
    ) { r in
      let root = URL(fileURLWithPath: str(r, 0), isDirectory: number(r, 3) == 0)
      let file = root.hasDirectoryPath ? root.appendingPathComponent(str(r, 1)) : root
      if ToolAccess.inside(file, root: root), Self.stamp(file) == str(r, 2) { url = file }
    }
    return url
  }
  func playableSource(bot:String,id:Int,file:URL,locator:String) throws -> URL {
    guard ["srt","vtt"].contains(file.pathExtension.lowercased()),
          DocumentReader.seconds(locator) != nil else { return file }
    var root:URL?
    try query("SELECT roots.path FROM docs JOIN roots ON roots.id=docs.root JOIN access ON access.root=docs.root WHERE docs.id=? AND access.bot=? AND roots.id NOT IN (SELECT root FROM singles)",[id,bot]) {
      root=URL(fileURLWithPath:str($0,0),isDirectory:true)
    }
    guard let root else { return file }
    for ext in DocumentReader.media.sorted() {
      let candidate=file.deletingPathExtension().appendingPathExtension(ext)
      if DocumentIndex.stamp(candidate) != nil, ToolAccess.inside(candidate,root:root) { return candidate }
    }
    return file
  }
  func topics(bot: String) throws -> [String] {
    let roots = try folders(bot: bot).sorted(by: { $0.key < $1.key })
    var out = [String]()
    for (id, folder) in roots {
      var subs = [String]()
      var seen = Set<String>()
      try query("SELECT DISTINCT path FROM docs WHERE root=? ORDER BY path COLLATE NOCASE", [id]) { r in
        let rel = str(r, 0)
        if let slash = rel.firstIndex(of: "/") {
          let sub = String(rel[..<slash])
          if !sub.isEmpty && seen.insert(sub).inserted && subs.count < 24 { subs.append(sub) }
        }
      }
      let label = folder.lastPathComponent
      out.append(subs.isEmpty ? label : "\(label) (\(subs.joined(separator: ", ")))")
    }
    return out
  }
  func search(
    bot: String, text: String, limit: Int = 5, fileFilter: String = "", members: [String] = []
  ) throws -> [[String: Any]] {
    let q = String(text.prefix(600)).trimmingCharacters(in: .whitespacesAndNewlines)
    let fileNeedle = String(fileFilter.prefix(180)).trimmingCharacters(in: .whitespacesAndNewlines)
    var scope = Set(try folders(bot: bot).keys)
    for member in Set(members) where member != bot {
      scope.formIntersection(try folders(bot: member).keys)
    }
    guard !q.isEmpty, !scope.isEmpty else { return [] }
    // Only numeric keys from SQLite, never user input.
    let ids = scope.map(String.init).joined(separator: ",")
    let stop = Set(
      "the for with where when how and that was you are is our an too can my to at in of from on by your do did have me what about it dans avec mon des les une est que qui sur quel quelle pour mes peux trouve donne cherche ce cet ces de du un en la le ma au aux et ou se sa tu je moi par ont son ses me il ton ta as plus elle pas ai puis pourvoir fait search find look my passage passages pdf pdfs doc docs extrait extraits cite citation page pages fichier fichiers file files please about"
        .split(separator: " "))
    let tokens = q.lowercased().split { !$0.isNumber && !$0.isLetter }.filter {
      $0.count >= 2 && !stop.contains($0)
    }.prefix(12)
    var ranks = [Int: Double]()
    if !tokens.isEmpty {
      let expr = tokens.map { "\"\($0)\"" }.joined(separator: " OR ")
      if fileNeedle.isEmpty {
        try query(
          """
          SELECT terms.rowid FROM terms JOIN parts p ON p.id=terms.rowid JOIN docs d ON p.doc=d.id
          JOIN access a ON a.root=d.root WHERE a.bot=? AND d.root IN (\(ids)) AND terms MATCH ? ORDER BY bm25(terms,2,1) LIMIT 60
          """, [bot, expr]
        ) { r in ranks[number(r)] = 1.25 / (12 + Double(ranks.count)) }
      } else {
        try query(
          """
          SELECT terms.rowid FROM terms JOIN parts p ON p.id=terms.rowid JOIN docs d ON p.doc=d.id
          JOIN access a ON a.root=d.root WHERE a.bot=? AND d.root IN (\(ids)) AND instr(lower(d.path),lower(?))>0 AND terms MATCH ? ORDER BY bm25(terms,2,1) LIMIT 60
          """, [bot, fileNeedle, expr]
        ) { r in ranks[number(r)] = 1.25 / (12 + Double(ranks.count)) }
      }
    }
    var probes = [String: [Float]]()
    for (lang, m) in models { probes[lang + String(m.revision)] = unit(m, q) }
    if !probes.isEmpty {
      var near = [(id: Int, score: Float)]()
      var vecSQL =
        fileNeedle.isEmpty
        ? "SELECT part,model,vec FROM vectors JOIN access USING(root) WHERE bot=? AND root IN (\(ids))"
        : "SELECT v.part,v.model,v.vec FROM vectors v JOIN parts p ON p.id=v.part JOIN docs d ON d.id=p.doc JOIN access a ON a.root=v.root WHERE a.bot=? AND v.root IN (\(ids)) AND instr(lower(d.path),lower(?))>0"
      let vecArgs: [Any] = fileNeedle.isEmpty ? [bot] : [bot, fileNeedle]
      if fileNeedle.isEmpty {
        var large = false
        try query("SELECT 1 FROM bands WHERE root IN (\(ids)) LIMIT 1 OFFSET 20000") { _ in large = true }
        if large {
          let keys = probes.values.map { $0.withUnsafeBufferPointer(Self.sketch) }
          var selects = [String]()
          for (i,column) in ["a","b","c"].enumerated() {
            let masks = keys.flatMap { key in [key[i]] + (0..<6).map { key[i] ^ (1 << $0) } }
            let candidates = Set(masks).map(String.init).joined(separator:",")
            selects.append("SELECT part FROM bands WHERE root IN (\(ids)) AND \(column) IN (\(candidates))")
          }
          // Older indexes can contain unbucketed rows until the next document update.
          selects.append("SELECT part FROM vectors WHERE root IN (\(ids)) AND part NOT IN (SELECT part FROM bands)")
          vecSQL += " AND part IN (" + selects.joined(separator:" UNION ") + ")"
        }
      }
      try query(vecSQL, vecArgs) {
        r in
        guard let v = probes[str(r, 1)], sqlite3_column_bytes(r, 2) == v.count * 4,
          let blob = sqlite3_column_blob(r, 2)
        else { return }
        var similarity: Float = 0
        vDSP_dotpr(
          v, 1, blob.assumingMemoryBound(to: Float.self), 1, &similarity, vDSP_Length(v.count))
        guard similarity > 0.31 && (near.count < 32 || similarity > near.last!.score) else {
          return
        }
        near.append((number(r), similarity))
        near.sort { $0.score > $1.score }
        if near.count > 32 { near.removeLast() }
      }
      for (i, pair) in near.enumerated() {
        ranks[pair.id, default: 0] += Double(pair.score) / (12 + Double(i))
      }
    }
    var output = [[String: Any]]()
    var seen = [Int: Int]()
    let sorted = ranks.sorted(by: { $0.value > $1.value })
    let topScore = sorted.first?.value ?? 0
    let maxPerDoc = fileNeedle.isEmpty ? 2 : max(2, limit)
    for (id, score) in sorted {
      if output.count >= limit { break }
      if fileNeedle.isEmpty && !output.isEmpty && topScore > 0 && score < topScore * 0.42 {
        break
      }
      var doc = 0
      var ord = 0
      var loc = ""
      var body = ""
      var name = ""
      try query(
        "SELECT doc,ord,loc,body,path FROM parts JOIN docs ON docs.id=doc WHERE parts.id=?", [id]
      ) { r in
        doc = number(r)
        ord = number(r, 1)
        loc = str(r, 2)
        body = str(r, 3)
        name = (str(r, 4) as NSString).lastPathComponent
      }
      guard seen[doc, default: 0] < maxPerDoc, try source(bot: bot, id: doc) != nil else { continue }
      seen[doc, default: 0] += 1
      var before = ""
      var after = ""
      try query(
        "SELECT ord,body FROM parts WHERE doc=? AND ord IN (?,?) AND loc=?",
        [doc, ord - 1, ord + 1, loc]
      ) { r in
        if number(r, 0) < ord {
          before = String(str(r, 1).suffix(230))
        } else {
          after = String(str(r, 1).prefix(230))
        }
      }
      output.append([
        "doc": doc, "name": name, "locator": loc, "text": body, "before": before, "after": after,
        "score": score,
      ])
    }
    return output
  }
}
