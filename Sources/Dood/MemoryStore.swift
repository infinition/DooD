import CryptoKit
import Foundation
import SQLite3

private let sqliteTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

final class MemoryStore: @unchecked Sendable {
  static let shared = MemoryStore()

  static func projectScope(botId: String, workspace: String?) -> String? {
    guard let workspace, workspace.hasPrefix("/") else { return nil }
    let path = URL(fileURLWithPath: workspace).resolvingSymlinksInPath().standardizedFileURL.path
    return "project:"
      + Data(SHA256.hash(data: Data((botId + "\0" + path).utf8))).base64EncodedString()
  }

  static func relationScope(_ a: String, _ b: String) -> String {
    let pair = [a, b].map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.sorted()
    return "relation:\(pair[0]):\(pair[1])"
  }

  private let lock = NSLock()
  private var db: OpaquePointer?
  private let dbURL: URL

  init(path: URL? = nil) {
    if let path {
      self.dbURL = path
    } else {
      let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Doodarium", isDirectory: true)
      self.dbURL = base.appendingPathComponent("memory.sqlite")
    }
    openAndMigrate()
  }

  deinit {
    if let db { sqlite3_close(db) }
  }

  private func openAndMigrate() {
    lock.withLock {
      try? FileManager.default.createDirectory(
        at: dbURL.deletingLastPathComponent(), withIntermediateDirectories: true)
      var handle: OpaquePointer?
      guard sqlite3_open(dbURL.path, &handle) == SQLITE_OK, let handle else { return }
      db = handle
      exec(
        """
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS memories (
          id TEXT PRIMARY KEY,
          scope TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'fact',
          content TEXT NOT NULL,
          strength REAL NOT NULL DEFAULT 1.0,
          recall_count INTEGER NOT NULL DEFAULT 0,
          created_at REAL NOT NULL,
          updated_at REAL NOT NULL,
          superseded_by TEXT,
          source TEXT NOT NULL DEFAULT 'agent',
          last_recalled_at REAL NOT NULL DEFAULT 0,
          embedding BLOB,
          tier TEXT NOT NULL DEFAULT 'hot'
        );
        CREATE INDEX IF NOT EXISTS idx_memories_scope ON memories(scope, superseded_by, strength DESC);
        CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
          id UNINDEXED,
          scope UNINDEXED,
          category,
          content
        );
        """)
      ensureColumnLocked("source", definition: "TEXT NOT NULL DEFAULT 'agent'")
      ensureColumnLocked("last_recalled_at", definition: "REAL NOT NULL DEFAULT 0")
      ensureColumnLocked("embedding", definition: "BLOB")
      ensureColumnLocked("tier", definition: "TEXT NOT NULL DEFAULT 'hot'")
    }
  }

  static func normalizeTier(_ raw: String?) -> String {
    switch (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
    case "core": return "core"
    case "archive": return "archive"
    default: return "hot"
    }
  }

  private static func tierRank(_ tier: String) -> Int {
    switch tier {
    case "core": return 2
    case "hot": return 1
    default: return 0
    }
  }

  private func ensureColumnLocked(_ name: String, definition: String) {
    guard let db else { return }
    var stmt: OpaquePointer?
    var exists = false
    if sqlite3_prepare_v2(db, "PRAGMA table_info(memories)", -1, &stmt, nil) == SQLITE_OK {
      while sqlite3_step(stmt) == SQLITE_ROW {
        if let c = sqlite3_column_text(stmt, 1), String(cString: c) == name {
          exists = true
          break
        }
      }
    }
    sqlite3_finalize(stmt)
    if !exists {
      exec("ALTER TABLE memories ADD COLUMN \(name) \(definition)")
    }
  }

  @discardableResult
  private func exec(_ sql: String) -> Bool {
    guard let db else { return false }
    return sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK
  }

  func remember(
    scope: String,
    category: String = "fact",
    content: String,
    supersedeId: String? = nil,
    source: String = "agent",
    tier: String = "hot"
  ) -> [String: Any] {
    let cleanScope = scope.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanCat =
      category.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      ? "fact" : category.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanContent = content.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanSource = source.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "agent" : source
    let cleanTier = Self.normalizeTier(tier)
    guard !cleanScope.isEmpty, !cleanContent.isEmpty else {
      return ["ok": false, "error": "scope and content are required"]
    }

    return lock.withLock {
      guard let db else { return ["ok": false, "error": "Memory database unavailable"] }
      let now = Date().timeIntervalSince1970

      // Reinforce instead of duplicating identical active memory in same scope.
      if let existing = findExactActiveLocked(scope: cleanScope, content: cleanContent) {
        let nextTier = Self.tierRank(cleanTier) > Self.tierRank(existing.tier) ? cleanTier : existing.tier
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(
          db,
          "UPDATE memories SET strength = MIN(5.0, strength + 0.3), tier = ?, updated_at = ? WHERE id = ?",
          -1, &stmt, nil) == SQLITE_OK
        {
          sqlite3_bind_text(stmt, 1, nextTier, -1, sqliteTransient)
          sqlite3_bind_double(stmt, 2, now)
          sqlite3_bind_text(stmt, 3, existing.id, -1, sqliteTransient)
          sqlite3_step(stmt)
        }
        sqlite3_finalize(stmt)
        return [
          "ok": true,
          "id": existing.id,
          "scope": cleanScope,
          "category": cleanCat,
          "content": cleanContent,
          "tier": nextTier,
          "reinforced": true,
        ]
      }

      let vec = Self.semanticVector(cleanContent)
      let blob = Self.encodeVector(vec)
      let explicitOld = supersedeId?.trimmingCharacters(in: .whitespacesAndNewlines)
      let autoConflict =
        (explicitOld == nil || explicitOld!.isEmpty)
        ? findContradictionLocked(scope: cleanScope, content: cleanContent, vector: vec)
        : nil

      let id = UUID().uuidString
      let initialStrength: Double = cleanTier == "core" ? 2.0 : 1.0
      var stmt: OpaquePointer?
      let insertSQL =
        "INSERT INTO memories (id, scope, category, content, strength, recall_count, created_at, updated_at, source, last_recalled_at, embedding, tier) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)"
      guard sqlite3_prepare_v2(db, insertSQL, -1, &stmt, nil) == SQLITE_OK else {
        return ["ok": false, "error": "Failed to prepare insert"]
      }
      sqlite3_bind_text(stmt, 1, id, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 2, cleanScope, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 3, cleanCat, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 4, cleanContent, -1, sqliteTransient)
      sqlite3_bind_double(stmt, 5, initialStrength)
      sqlite3_bind_double(stmt, 6, now)
      sqlite3_bind_double(stmt, 7, now)
      sqlite3_bind_text(stmt, 8, cleanSource, -1, sqliteTransient)
      sqlite3_bind_double(stmt, 9, now)
      _ = blob.withUnsafeBytes { raw in
        sqlite3_bind_blob(stmt, 10, raw.baseAddress, Int32(raw.count), sqliteTransient)
      }
      sqlite3_bind_text(stmt, 11, cleanTier, -1, sqliteTransient)
      let ok = sqlite3_step(stmt) == SQLITE_DONE
      sqlite3_finalize(stmt)
      guard ok else { return ["ok": false, "error": "Failed to store memory"] }

      var fts: OpaquePointer?
      if sqlite3_prepare_v2(
        db, "INSERT INTO memories_fts (id, scope, category, content) VALUES (?, ?, ?, ?)",
        -1, &fts, nil) == SQLITE_OK
      {
        sqlite3_bind_text(fts, 1, id, -1, sqliteTransient)
        sqlite3_bind_text(fts, 2, cleanScope, -1, sqliteTransient)
        sqlite3_bind_text(fts, 3, cleanCat, -1, sqliteTransient)
        sqlite3_bind_text(fts, 4, cleanContent, -1, sqliteTransient)
        sqlite3_step(fts)
      }
      sqlite3_finalize(fts)

      var resolvedOld: String?
      if let oldId = explicitOld, !oldId.isEmpty {
        supersedeLocked(oldId: oldId, newId: id, now: now)
        resolvedOld = oldId
      } else if let conflictId = autoConflict {
        supersedeLocked(oldId: conflictId, newId: id, now: now)
        resolvedOld = conflictId
      }

      var result: [String: Any] = [
        "ok": true,
        "id": id,
        "scope": cleanScope,
        "category": cleanCat,
        "content": cleanContent,
        "source": cleanSource,
        "tier": cleanTier,
      ]
      if let resolvedOld {
        result["superseded"] = resolvedOld
        if autoConflict != nil { result["contradictionResolved"] = true }
      }
      return result
    }
  }

  func update(
    id: String,
    content: String,
    scope: String,
    project: String? = nil,
    includeShared: Bool = false
  ) -> Bool {
    let cleanId = id.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanContent = content.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanId.isEmpty, !cleanContent.isEmpty else { return false }
    return lock.withLock {
      guard let db else { return false }
      let now = Date().timeIntervalSince1970
      let blob = Self.encodeVector(Self.semanticVector(cleanContent))
      var stmt: OpaquePointer?
      let sql =
        "UPDATE memories SET content = ?, updated_at = ?, embedding = ? WHERE id = ? AND superseded_by IS NULL AND (scope = ? OR scope = ? OR (scope = 'shared' AND ? = 1))"
      guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return false }
      sqlite3_bind_text(stmt, 1, cleanContent, -1, sqliteTransient)
      sqlite3_bind_double(stmt, 2, now)
      _ = blob.withUnsafeBytes { raw in
        sqlite3_bind_blob(stmt, 3, raw.baseAddress, Int32(raw.count), sqliteTransient)
      }
      sqlite3_bind_text(stmt, 4, cleanId, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 5, scope, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 6, project ?? scope, -1, sqliteTransient)
      sqlite3_bind_int(stmt, 7, includeShared ? 1 : 0)
      let changed = sqlite3_step(stmt) == SQLITE_DONE && sqlite3_changes(db) == 1
      sqlite3_finalize(stmt)
      guard changed else { return false }

      var updFts: OpaquePointer?
      if sqlite3_prepare_v2(
        db, "UPDATE memories_fts SET content = ? WHERE id = ?", -1, &updFts, nil) == SQLITE_OK
      {
        sqlite3_bind_text(updFts, 1, cleanContent, -1, sqliteTransient)
        sqlite3_bind_text(updFts, 2, cleanId, -1, sqliteTransient)
        sqlite3_step(updFts)
      }
      sqlite3_finalize(updFts)
      return true
    }
  }

  func setTier(
    id: String,
    tier: String,
    scope: String,
    project: String? = nil,
    includeShared: Bool = false
  ) -> Bool {
    let cleanId = id.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanTier = Self.normalizeTier(tier)
    guard !cleanId.isEmpty else { return false }
    return lock.withLock {
      guard let db else { return false }
      let now = Date().timeIntervalSince1970
      let minStrength: Double = cleanTier == "core" ? 2.0 : (cleanTier == "hot" ? 1.0 : 0.0)
      var stmt: OpaquePointer?
      let sql =
        "UPDATE memories SET tier = ?, strength = MAX(strength, ?), updated_at = ? WHERE id = ? AND superseded_by IS NULL AND (scope = ? OR scope = ? OR (scope = 'shared' AND ? = 1))"
      guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return false }
      sqlite3_bind_text(stmt, 1, cleanTier, -1, sqliteTransient)
      sqlite3_bind_double(stmt, 2, minStrength)
      sqlite3_bind_double(stmt, 3, now)
      sqlite3_bind_text(stmt, 4, cleanId, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 5, scope, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 6, project ?? scope, -1, sqliteTransient)
      sqlite3_bind_int(stmt, 7, includeShared ? 1 : 0)
      let changed = sqlite3_step(stmt) == SQLITE_DONE && sqlite3_changes(db) == 1
      sqlite3_finalize(stmt)
      return changed
    }
  }

  @discardableResult
  func rebalanceAll(maxHot: Int) -> Int {
    let cap = max(5, min(100, maxHot))
    return lock.withLock {
      archiveExcessHotLocked(maxHotPerScope: cap)
    }
  }

  private func archiveExcessHotLocked(maxHotPerScope: Int) -> Int {
    guard let db, maxHotPerScope > 0 else { return 0 }
    var scopes = [String]()
    var sStmt: OpaquePointer?
    if sqlite3_prepare_v2(
      db,
      "SELECT DISTINCT scope FROM memories WHERE superseded_by IS NULL AND tier = 'hot'",
      -1, &sStmt, nil) == SQLITE_OK
    {
      while sqlite3_step(sStmt) == SQLITE_ROW {
        if let c = sqlite3_column_text(sStmt, 0) { scopes.append(String(cString: c)) }
      }
    }
    sqlite3_finalize(sStmt)

    var archived = 0
    for scope in scopes {
      let sql = """
        UPDATE memories
        SET tier = 'archive'
        WHERE id IN (
          SELECT id FROM memories
          WHERE superseded_by IS NULL AND scope = ? AND tier = 'hot'
          ORDER BY strength DESC, updated_at DESC, id
          LIMIT -1 OFFSET ?
        )
        """
      var stmt: OpaquePointer?
      if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
        sqlite3_bind_text(stmt, 1, scope, -1, sqliteTransient)
        sqlite3_bind_int(stmt, 2, Int32(maxHotPerScope))
        if sqlite3_step(stmt) == SQLITE_DONE {
          archived += Int(sqlite3_changes(db))
        }
      }
      sqlite3_finalize(stmt)
    }
    return archived
  }

  func contextPack(botId: String, project: String? = nil, limit: Int = 50) -> [String: Any] {
    let hotCap = max(5, min(100, limit))
    return lock.withLock {
      guard let db else { return ["ok": true, "core": [], "hot": [], "archiveCount": 0] }
      var coreRows = [[String: Any]]()
      let coreSQL = """
        SELECT id, scope, category, content, strength, recall_count, updated_at, source, created_at, tier
        FROM memories
        WHERE superseded_by IS NULL AND tier = 'core' AND scope IN (?, 'shared', ?)
        ORDER BY CASE WHEN scope = 'shared' THEN 0 ELSE 1 END, strength DESC, updated_at DESC, id
        LIMIT 80
        """
      var cStmt: OpaquePointer?
      if sqlite3_prepare_v2(db, coreSQL, -1, &cStmt, nil) == SQLITE_OK {
        sqlite3_bind_text(cStmt, 1, botId, -1, sqliteTransient)
        sqlite3_bind_text(cStmt, 2, project ?? botId, -1, sqliteTransient)
        while sqlite3_step(cStmt) == SQLITE_ROW {
          coreRows.append(readMemoryRow(cStmt))
        }
      }
      sqlite3_finalize(cStmt)

      var hotRows = [[String: Any]]()
      let hotSQL = """
        SELECT id, scope, category, content, strength, recall_count, updated_at, source, created_at, tier
        FROM memories
        WHERE superseded_by IS NULL AND tier = 'hot' AND scope IN (?, 'shared', ?)
        ORDER BY CASE WHEN scope = ? THEN 0 ELSE 1 END, strength DESC, updated_at DESC, id
        LIMIT ?
        """
      var hStmt: OpaquePointer?
      if sqlite3_prepare_v2(db, hotSQL, -1, &hStmt, nil) == SQLITE_OK {
        sqlite3_bind_text(hStmt, 1, botId, -1, sqliteTransient)
        sqlite3_bind_text(hStmt, 2, project ?? botId, -1, sqliteTransient)
        sqlite3_bind_text(hStmt, 3, botId, -1, sqliteTransient)
        sqlite3_bind_int(hStmt, 4, Int32(hotCap))
        while sqlite3_step(hStmt) == SQLITE_ROW {
          hotRows.append(readMemoryRow(hStmt))
        }
      }
      sqlite3_finalize(hStmt)

      var archiveCount = 0
      var aStmt: OpaquePointer?
      let aSQL =
        "SELECT COUNT(*) FROM memories WHERE superseded_by IS NULL AND tier = 'archive' AND scope IN (?, 'shared', ?)"
      if sqlite3_prepare_v2(db, aSQL, -1, &aStmt, nil) == SQLITE_OK {
        sqlite3_bind_text(aStmt, 1, botId, -1, sqliteTransient)
        sqlite3_bind_text(aStmt, 2, project ?? botId, -1, sqliteTransient)
        if sqlite3_step(aStmt) == SQLITE_ROW {
          archiveCount = Int(sqlite3_column_int(aStmt, 0))
        }
      }
      sqlite3_finalize(aStmt)
      return [
        "ok": true,
        "core": coreRows,
        "hot": hotRows,
        "archiveCount": archiveCount,
      ]
    }
  }

  @discardableResult
  func consolidate(now: Double = Date().timeIntervalSince1970, maxHotPerScope: Int = 50) -> [String: Int] {
    return lock.withLock {
      guard let db else { return ["decayed": 0, "merged": 0, "archived": 0] }
      let staleCutoff = now - 14 * 86400
      var decayed = 0
      var stmt: OpaquePointer?
      let decaySQL = """
        UPDATE memories
        SET strength = MAX(CASE WHEN source = 'user' THEN 0.25 ELSE 0.15 END, strength * 0.92)
        WHERE superseded_by IS NULL AND tier != 'core' AND MAX(updated_at, last_recalled_at) < ? AND strength > 0.25
        """
      if sqlite3_prepare_v2(db, decaySQL, -1, &stmt, nil) == SQLITE_OK {
        sqlite3_bind_double(stmt, 1, staleCutoff)
        if sqlite3_step(stmt) == SQLITE_DONE {
          decayed = Int(sqlite3_changes(db))
        }
      }
      sqlite3_finalize(stmt)

      // Auto-archive stale low-strength hot facts (never core) into SQL archive.
      var archived = 0
      let archiveCutoff = now - 21 * 86400
      var archStmt: OpaquePointer?
      let archiveSQL = """
        UPDATE memories
        SET tier = 'archive'
        WHERE superseded_by IS NULL AND tier = 'hot' AND MAX(updated_at, last_recalled_at) < ? AND strength <= 0.35
        """
      if sqlite3_prepare_v2(db, archiveSQL, -1, &archStmt, nil) == SQLITE_OK {
        sqlite3_bind_double(archStmt, 1, archiveCutoff)
        if sqlite3_step(archStmt) == SQLITE_DONE {
          archived += Int(sqlite3_changes(db))
        }
      }
      sqlite3_finalize(archStmt)

      // Merge near-duplicate active facts inside each scope.
      var merged = 0
      var activeByScope = [String: [(id: String, content: String, vec: [Float], strength: Double, tier: String)]]()
      var scan: OpaquePointer?
      let scanSQL =
        "SELECT id, scope, content, strength, embedding, tier FROM memories WHERE superseded_by IS NULL ORDER BY CASE tier WHEN 'core' THEN 0 WHEN 'hot' THEN 1 ELSE 2 END, updated_at DESC"
      if sqlite3_prepare_v2(db, scanSQL, -1, &scan, nil) == SQLITE_OK {
        while sqlite3_step(scan) == SQLITE_ROW {
          guard let idC = sqlite3_column_text(scan, 0),
            let scopeC = sqlite3_column_text(scan, 1),
            let contentC = sqlite3_column_text(scan, 2)
          else { continue }
          let id = String(cString: idC)
          let scope = String(cString: scopeC)
          let content = String(cString: contentC)
          let strength = sqlite3_column_double(scan, 3)
          let vec = readVectorColumn(scan, index: 4, fallbackText: content)
          let tier = sqlite3_column_text(scan, 5).map { String(cString: $0) } ?? "hot"
          activeByScope[scope, default: []].append((id, content, vec, strength, tier))
        }
      }
      sqlite3_finalize(scan)

      for (_, items) in activeByScope where items.count > 1 {
        var kept = [(id: String, content: String, vec: [Float], strength: Double, tier: String)]()
        for item in items {
          if let hit = kept.first(where: { Self.cosine($0.vec, item.vec) >= 0.88 }) {
            supersedeLocked(oldId: item.id, newId: hit.id, now: now)
            let bestTier = Self.tierRank(item.tier) > Self.tierRank(hit.tier) ? item.tier : hit.tier
            var boost: OpaquePointer?
            if sqlite3_prepare_v2(
              db, "UPDATE memories SET strength = MIN(5.0, strength + 0.2), tier = ? WHERE id = ?",
              -1, &boost, nil) == SQLITE_OK
            {
              sqlite3_bind_text(boost, 1, bestTier, -1, sqliteTransient)
              sqlite3_bind_text(boost, 2, hit.id, -1, sqliteTransient)
              sqlite3_step(boost)
            }
            sqlite3_finalize(boost)
            merged += 1
          } else {
            kept.append(item)
          }
        }
      }
      if maxHotPerScope > 0 {
        archived += archiveExcessHotLocked(maxHotPerScope: maxHotPerScope)
      }
      return ["decayed": decayed, "merged": merged, "archived": archived]
    }
  }

  func recall(
    botId: String, query: String, project: String? = nil, limit: Int = 6, reinforce: Bool = true, relevantOnly: Bool = false
  ) -> [[String: Any]] {
    let cap = max(1, min(20, limit))
    let trimmedQuery = query.trimmingCharacters(in: .whitespacesAndNewlines)
    let ftsQuery = buildFTSQuery(trimmedQuery)
    let queryVec = trimmedQuery.isEmpty ? nil : Self.semanticVector(trimmedQuery)

    return lock.withLock {
      guard let db else { return [] }
      var scored = [String: (row: [String: Any], score: Double)]()

      if !ftsQuery.isEmpty {
        let sql = """
          SELECT m.id, m.scope, m.category, m.content, m.strength, m.recall_count, m.updated_at, m.source, m.created_at, m.tier
          FROM memories_fts f
          JOIN memories m ON m.id = f.id
          WHERE memories_fts MATCH ? AND m.superseded_by IS NULL AND m.scope IN (?, 'shared', ?)
          ORDER BY (bm25(memories_fts) - m.strength * 0.4) ASC
          LIMIT ?
          """
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
          sqlite3_bind_text(stmt, 1, ftsQuery, -1, sqliteTransient)
          sqlite3_bind_text(stmt, 2, botId, -1, sqliteTransient)
          sqlite3_bind_text(stmt, 3, project ?? botId, -1, sqliteTransient)
          sqlite3_bind_int(stmt, 4, Int32(cap * 2))
          var rank = 0
          while sqlite3_step(stmt) == SQLITE_ROW {
            let row = readMemoryRow(stmt)
            if let id = row["id"] as? String {
              let strength = row["strength"] as? Double ?? 1.0
              let ftsScore = max(0.3, 1.5 - Double(rank) * 0.12) + strength * 0.25
              scored[id] = (row, ftsScore)
              rank += 1
            }
          }
        }
        sqlite3_finalize(stmt)
      }

      // Local semantic similarity pass across allowed scopes (catches synonyms, inflections & typos).
      if let qv = queryVec {
        let sql = """
          SELECT id, scope, category, content, strength, recall_count, updated_at, source, created_at, tier, embedding
          FROM memories
          WHERE superseded_by IS NULL AND scope IN (?, 'shared', ?)
          ORDER BY strength DESC, updated_at DESC
          LIMIT 400
          """
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
          sqlite3_bind_text(stmt, 1, botId, -1, sqliteTransient)
          sqlite3_bind_text(stmt, 2, project ?? botId, -1, sqliteTransient)
          while sqlite3_step(stmt) == SQLITE_ROW {
            let row = readMemoryRow(stmt)
            guard let id = row["id"] as? String, let text = row["content"] as? String else { continue }
            let vec = readVectorColumn(stmt, index: 10, fallbackText: text)
            let sim = Double(Self.cosine(qv, vec))
            if sim >= 0.24 || scored[id] != nil {
              let strength = row["strength"] as? Double ?? 1.0
              let base = scored[id]?.score ?? (strength * 0.2)
              scored[id] = (row, base + sim * 1.6)
            }
          }
        }
        sqlite3_finalize(stmt)
      }

      var rows = scored.values
        .sorted { $0.score > $1.score }
        .prefix(cap)
        .map { $0.row }
      var seen = Set(rows.compactMap { $0["id"] as? String })

      // Fill with top Hebbian memories if query was empty or had few matches
      if !relevantOnly && rows.count < min(3, cap) {
        let sql = """
          SELECT id, scope, category, content, strength, recall_count, updated_at, source, created_at, tier
          FROM memories
          WHERE superseded_by IS NULL AND scope IN (?, 'shared', ?)
          ORDER BY CASE tier WHEN 'core' THEN 0 WHEN 'hot' THEN 1 ELSE 2 END, strength DESC, updated_at DESC
          LIMIT ?
          """
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
          sqlite3_bind_text(stmt, 1, botId, -1, sqliteTransient)
          sqlite3_bind_text(stmt, 2, project ?? botId, -1, sqliteTransient)
          sqlite3_bind_int(stmt, 3, Int32(cap))
          while sqlite3_step(stmt) == SQLITE_ROW && rows.count < cap {
            let row = readMemoryRow(stmt)
            if let id = row["id"] as? String, !seen.contains(id) {
              seen.insert(id)
              rows.append(row)
            }
          }
        }
        sqlite3_finalize(stmt)
      }

      if reinforce && !rows.isEmpty {
        let now = Date().timeIntervalSince1970
        for row in rows {
          if let id = row["id"] as? String {
            var upd: OpaquePointer?
            if sqlite3_prepare_v2(
              db,
              "UPDATE memories SET recall_count = recall_count + 1, strength = MIN(5.0, strength + 0.15), tier = CASE WHEN tier = 'archive' AND recall_count + 1 >= 2 THEN 'hot' ELSE tier END, last_recalled_at = ?, updated_at = ? WHERE id = ?",
              -1, &upd, nil) == SQLITE_OK
            {
              sqlite3_bind_double(upd, 1, now)
              sqlite3_bind_double(upd, 2, now)
              sqlite3_bind_text(upd, 3, id, -1, sqliteTransient)
              sqlite3_step(upd)
            }
            sqlite3_finalize(upd)
          }
        }
      }
      return rows
    }
  }

  func list(botId: String, project: String? = nil, limit: Int = 50, offset: Int = 0, shared: Bool? = nil) -> [[String: Any]] {
    let cap = max(1, min(200, limit))
    return lock.withLock {
      guard let db else { return [] }
      let sql = """
        SELECT id, scope, category, content, strength, recall_count, updated_at, source, created_at, tier
        FROM memories
        WHERE superseded_by IS NULL AND scope IN (?, 'shared', ?)
          AND (?6 IS NULL OR (scope = 'shared') = ?6)
        ORDER BY CASE tier WHEN 'core' THEN 0 WHEN 'hot' THEN 1 ELSE 2 END, CASE WHEN scope = ?3 THEN 0 ELSE 1 END, strength DESC, updated_at DESC, id
        LIMIT ?4 OFFSET ?5
        """
      var rows = [[String: Any]]()
      var stmt: OpaquePointer?
      if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
        sqlite3_bind_text(stmt, 1, botId, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 2, project ?? botId, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 3, botId, -1, sqliteTransient)
        sqlite3_bind_int(stmt, 4, Int32(cap))
        sqlite3_bind_int64(stmt, 5, Int64(max(0,offset)))
        if let shared { sqlite3_bind_int(stmt, 6, shared ? 1 : 0) }
        while sqlite3_step(stmt) == SQLITE_ROW {
          rows.append(readMemoryRow(stmt))
        }
      }
      sqlite3_finalize(stmt)
      return rows
    }
  }

  func forget(id: String, scope: String, project: String? = nil, includeShared: Bool = false)
    -> Bool
  {
    let clean = id.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !clean.isEmpty else { return false }
    return lock.withLock {
      guard let db else { return false }
      var s1: OpaquePointer?
      let sql =
        "DELETE FROM memories WHERE id = ? AND (scope = ? OR scope = ? OR (scope = 'shared' AND ? = 1))"
      if sqlite3_prepare_v2(db, sql, -1, &s1, nil) == SQLITE_OK {
        sqlite3_bind_text(s1, 1, clean, -1, sqliteTransient)
        sqlite3_bind_text(s1, 2, scope, -1, sqliteTransient)
        sqlite3_bind_text(s1, 3, project ?? scope, -1, sqliteTransient)
        sqlite3_bind_int(s1, 4, includeShared ? 1 : 0)
        let removed = sqlite3_step(s1) == SQLITE_DONE && sqlite3_changes(db) == 1
        sqlite3_finalize(s1)
        if !removed { return false }
      } else {
        return false
      }
      var s2: OpaquePointer?
      if sqlite3_prepare_v2(db, "DELETE FROM memories_fts WHERE id = ?", -1, &s2, nil) == SQLITE_OK
      {
        sqlite3_bind_text(s2, 1, clean, -1, sqliteTransient)
        sqlite3_step(s2)
      }
      sqlite3_finalize(s2)
      return sqlite3_changes(db) >= 0
    }
  }

  private func findExactActiveLocked(scope: String, content: String) -> (id: String, tier: String)? {
    guard let db else { return nil }
    var stmt: OpaquePointer?
    var found: (id: String, tier: String)?
    if sqlite3_prepare_v2(
      db,
      "SELECT id, tier FROM memories WHERE scope = ? AND lower(content) = lower(?) AND superseded_by IS NULL LIMIT 1",
      -1, &stmt, nil) == SQLITE_OK
    {
      sqlite3_bind_text(stmt, 1, scope, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 2, content, -1, sqliteTransient)
      if sqlite3_step(stmt) == SQLITE_ROW, let c = sqlite3_column_text(stmt, 0) {
        let tier = sqlite3_column_text(stmt, 1).map { String(cString: $0) } ?? "hot"
        found = (String(cString: c), tier)
      }
    }
    sqlite3_finalize(stmt)
    return found
  }

  private func supersedeLocked(oldId: String, newId: String, now: Double) {
    guard let db else { return }
    var s1: OpaquePointer?
    if sqlite3_prepare_v2(
      db,
      "UPDATE memories SET superseded_by = ?, updated_at = ? WHERE id = ? AND scope = (SELECT scope FROM memories WHERE id = ?)",
      -1, &s1, nil)
      == SQLITE_OK
    {
      sqlite3_bind_text(s1, 1, newId, -1, sqliteTransient)
      sqlite3_bind_double(s1, 2, now)
      sqlite3_bind_text(s1, 3, oldId, -1, sqliteTransient)
      sqlite3_bind_text(s1, 4, newId, -1, sqliteTransient)
      let changed = sqlite3_step(s1) == SQLITE_DONE && sqlite3_changes(db) == 1
      sqlite3_finalize(s1)
      if !changed { return }
    } else {
      return
    }
    var s2: OpaquePointer?
    if sqlite3_prepare_v2(db, "DELETE FROM memories_fts WHERE id = ?", -1, &s2, nil) == SQLITE_OK {
      sqlite3_bind_text(s2, 1, oldId, -1, sqliteTransient)
      sqlite3_step(s2)
    }
    sqlite3_finalize(s2)
  }

  private func readMemoryRow(_ stmt: OpaquePointer?) -> [String: Any] {
    func colStr(_ i: Int32) -> String {
      guard let c = sqlite3_column_text(stmt, i) else { return "" }
      return String(cString: c)
    }
    let cols = sqlite3_column_count(stmt)
    let source = cols > 7 ? colStr(7) : "agent"
    let createdAt = cols > 8 ? Int64(sqlite3_column_double(stmt, 8) * 1000) : Int64(sqlite3_column_double(stmt, 6) * 1000)
    let tier = cols > 9 && sqlite3_column_type(stmt, 9) == SQLITE_TEXT ? Self.normalizeTier(colStr(9)) : "hot"
    return [
      "id": colStr(0),
      "scope": colStr(1),
      "category": colStr(2),
      "content": colStr(3),
      "strength": (sqlite3_column_double(stmt, 4) * 100).rounded() / 100,
      "recallCount": Int(sqlite3_column_int(stmt, 5)),
      "updatedAt": Int64(sqlite3_column_double(stmt, 6) * 1000),
      "source": source.isEmpty ? "agent" : source,
      "createdAt": createdAt,
      "tier": tier,
    ]
  }

  private func findContradictionLocked(scope: String, content: String, vector: [Float]) -> String? {
    guard let db else { return nil }
    let newKey = Self.subjectPrefix(content)
    let newNeg = Self.hasNegation(content)
    var stmt: OpaquePointer?
    var best: (id: String, score: Float)?
    let sql =
      "SELECT id, content, embedding FROM memories WHERE scope = ? AND superseded_by IS NULL ORDER BY updated_at DESC LIMIT 120"
    if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
      sqlite3_bind_text(stmt, 1, scope, -1, sqliteTransient)
      while sqlite3_step(stmt) == SQLITE_ROW {
        guard let idC = sqlite3_column_text(stmt, 0), let txtC = sqlite3_column_text(stmt, 1) else {
          continue
        }
        let oldId = String(cString: idC)
        let oldText = String(cString: txtC)
        if oldText.lowercased() == content.lowercased() { continue }
        let oldVec = readVectorColumn(stmt, index: 2, fallbackText: oldText)
        let sim = Self.cosine(vector, oldVec)
        let sameKey = newKey != nil && newKey == Self.subjectPrefix(oldText)
        let polarityFlip = newNeg != Self.hasNegation(oldText)
        if (sameKey && sim >= 0.32) || (polarityFlip && sim >= 0.48) {
          if best == nil || sim > best!.score {
            best = (oldId, sim)
          }
        }
      }
    }
    sqlite3_finalize(stmt)
    return best?.id
  }

  private func readVectorColumn(_ stmt: OpaquePointer?, index: Int32, fallbackText: String) -> [Float] {
    if let ptr = sqlite3_column_blob(stmt, index) {
      let bytes = Int(sqlite3_column_bytes(stmt, index))
      if bytes == Self.vectorDims * MemoryLayout<Float>.size {
        return Self.decodeVector(Data(bytes: ptr, count: bytes))
      }
    }
    return Self.semanticVector(fallbackText)
  }

  static let vectorDims = 128

  static func semanticVector(_ text: String) -> [Float] {
    let folded = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
    let words = folded.components(separatedBy: CharacterSet.alphanumerics.inverted).filter { $0.count >= 2 }
    var vec = [Float](repeating: 0, count: vectorDims)
    func addFeature(_ feat: String, weight: Float) {
      var hash: UInt64 = 14695981039346656037
      for b in feat.utf8 {
        hash ^= UInt64(b)
        hash = hash &* 1099511628211
      }
      let idx = Int(hash % UInt64(vectorDims))
      let sign: Float = ((hash >> 32) & 1) == 0 ? 1.0 : -1.0
      vec[idx] += sign * weight
    }
    for w in words {
      addFeature("w:" + w, weight: 1.4)
      let chars = Array(w)
      if chars.count >= 3 {
        for i in 0...(chars.count - 3) {
          addFeature("g:" + String(chars[i..<(i + 3)]), weight: 0.65)
        }
      }
    }
    let norm = sqrt(vec.reduce(0) { $0 + $1 * $1 })
    guard norm > 0 else { return vec }
    return vec.map { $0 / norm }
  }

  static func cosine(_ a: [Float], _ b: [Float]) -> Float {
    guard a.count == b.count else { return 0 }
    var dot: Float = 0
    for i in 0..<a.count { dot += a[i] * b[i] }
    return dot
  }

  private static func encodeVector(_ vec: [Float]) -> Data {
    vec.withUnsafeBufferPointer { Data(buffer: $0) }
  }

  private static func decodeVector(_ data: Data) -> [Float] {
    data.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
  }

  private static func subjectPrefix(_ text: String) -> String? {
    let folded = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
    for sep in [":", "="] {
      if let range = folded.range(of: sep) {
        let prefix = folded[..<range.lowerBound].trimmingCharacters(in: .whitespacesAndNewlines)
        if prefix.count >= 3 && prefix.count <= 48 { return prefix }
      }
    }
    return nil
  }

  private static func hasNegation(_ text: String) -> Bool {
    let folded = " " + text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current) + " "
    let markers = [
      " never ", " don't ", " do not ", " not ", " avoid ", " stop ", " no longer ",
      " jamais ", " ne pas ", " pas ", " eviter ", " aucun ", " plus ",
    ]
    return markers.contains { folded.contains($0) }
  }

  private func buildFTSQuery(_ raw: String) -> String {
    let tokens =
      raw
      .lowercased()
      .components(separatedBy: CharacterSet.alphanumerics.inverted)
      .filter { $0.count >= 3 }
      .prefix(8)
    guard !tokens.isEmpty else { return "" }
    return tokens.map { "\"\($0)\"*" }.joined(separator: " OR ")
  }
}
