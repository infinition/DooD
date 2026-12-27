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
          superseded_by TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_memories_scope ON memories(scope, superseded_by, strength DESC);
        CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
          id UNINDEXED,
          scope UNINDEXED,
          category,
          content
        );
        """)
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
    supersedeId: String? = nil
  ) -> [String: Any] {
    let cleanScope = scope.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanCat =
      category.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      ? "fact" : category.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanContent = content.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanScope.isEmpty, !cleanContent.isEmpty else {
      return ["ok": false, "error": "scope and content are required"]
    }

    return lock.withLock {
      guard let db else { return ["ok": false, "error": "Memory database unavailable"] }
      let now = Date().timeIntervalSince1970

      // Reinforce instead of duplicating identical active memory in same scope.
      if let existingId = findExactActiveLocked(scope: cleanScope, content: cleanContent) {
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(
          db,
          "UPDATE memories SET strength = MIN(5.0, strength + 0.3), updated_at = ? WHERE id = ?",
          -1, &stmt, nil) == SQLITE_OK
        {
          sqlite3_bind_double(stmt, 1, now)
          sqlite3_bind_text(stmt, 2, existingId, -1, sqliteTransient)
          sqlite3_step(stmt)
        }
        sqlite3_finalize(stmt)
        return [
          "ok": true,
          "id": existingId,
          "scope": cleanScope,
          "category": cleanCat,
          "content": cleanContent,
          "reinforced": true,
        ]
      }

      let id = UUID().uuidString
      var stmt: OpaquePointer?
      let insertSQL =
        "INSERT INTO memories (id, scope, category, content, strength, recall_count, created_at, updated_at) VALUES (?, ?, ?, ?, 1.0, 0, ?, ?)"
      guard sqlite3_prepare_v2(db, insertSQL, -1, &stmt, nil) == SQLITE_OK else {
        return ["ok": false, "error": "Failed to prepare insert"]
      }
      sqlite3_bind_text(stmt, 1, id, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 2, cleanScope, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 3, cleanCat, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 4, cleanContent, -1, sqliteTransient)
      sqlite3_bind_double(stmt, 5, now)
      sqlite3_bind_double(stmt, 6, now)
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

      if let oldId = supersedeId?.trimmingCharacters(in: .whitespacesAndNewlines), !oldId.isEmpty {
        supersedeLocked(oldId: oldId, newId: id, now: now)
      }

      return [
        "ok": true,
        "id": id,
        "scope": cleanScope,
        "category": cleanCat,
        "content": cleanContent,
      ]
    }
  }

  func recall(
    botId: String, query: String, project: String? = nil, limit: Int = 6, reinforce: Bool = true
  ) -> [[String: Any]] {
    let cap = max(1, min(20, limit))
    let ftsQuery = buildFTSQuery(query)

    return lock.withLock {
      guard let db else { return [] }
      var rows = [[String: Any]]()
      var seen = Set<String>()

      if !ftsQuery.isEmpty {
        let sql = """
          SELECT m.id, m.scope, m.category, m.content, m.strength, m.recall_count, m.updated_at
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
          sqlite3_bind_int(stmt, 4, Int32(cap))
          while sqlite3_step(stmt) == SQLITE_ROW {
            let row = readMemoryRow(stmt)
            if let id = row["id"] as? String, !seen.contains(id) {
              seen.insert(id)
              rows.append(row)
            }
          }
        }
        sqlite3_finalize(stmt)
      }

      // Fill with top Hebbian memories if query was empty or had few matches
      if rows.count < min(3, cap) {
        let sql = """
          SELECT id, scope, category, content, strength, recall_count, updated_at
          FROM memories
          WHERE superseded_by IS NULL AND scope IN (?, 'shared', ?)
          ORDER BY strength DESC, updated_at DESC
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
              "UPDATE memories SET recall_count = recall_count + 1, strength = MIN(5.0, strength + 0.15), updated_at = ? WHERE id = ?",
              -1, &upd, nil) == SQLITE_OK
            {
              sqlite3_bind_double(upd, 1, now)
              sqlite3_bind_text(upd, 2, id, -1, sqliteTransient)
              sqlite3_step(upd)
            }
            sqlite3_finalize(upd)
          }
        }
      }
      return rows
    }
  }

  func list(botId: String, project: String? = nil, limit: Int = 50) -> [[String: Any]] {
    let cap = max(1, min(100, limit))
    return lock.withLock {
      guard let db else { return [] }
      let sql = """
        SELECT id, scope, category, content, strength, recall_count, updated_at
        FROM memories
        WHERE superseded_by IS NULL AND scope IN (?, 'shared', ?)
        ORDER BY CASE WHEN scope = ? THEN 0 ELSE 1 END, strength DESC, updated_at DESC
        LIMIT ?
        """
      var rows = [[String: Any]]()
      var stmt: OpaquePointer?
      if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
        sqlite3_bind_text(stmt, 1, botId, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 2, project ?? botId, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 3, botId, -1, sqliteTransient)
        sqlite3_bind_int(stmt, 4, Int32(cap))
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

  private func findExactActiveLocked(scope: String, content: String) -> String? {
    guard let db else { return nil }
    var stmt: OpaquePointer?
    var found: String?
    if sqlite3_prepare_v2(
      db,
      "SELECT id FROM memories WHERE scope = ? AND lower(content) = lower(?) AND superseded_by IS NULL LIMIT 1",
      -1, &stmt, nil) == SQLITE_OK
    {
      sqlite3_bind_text(stmt, 1, scope, -1, sqliteTransient)
      sqlite3_bind_text(stmt, 2, content, -1, sqliteTransient)
      if sqlite3_step(stmt) == SQLITE_ROW, let c = sqlite3_column_text(stmt, 0) {
        found = String(cString: c)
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
    return [
      "id": colStr(0),
      "scope": colStr(1),
      "category": colStr(2),
      "content": colStr(3),
      "strength": (sqlite3_column_double(stmt, 4) * 100).rounded() / 100,
      "recallCount": Int(sqlite3_column_int(stmt, 5)),
      "updatedAt": Int64(sqlite3_column_double(stmt, 6) * 1000),
    ]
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
