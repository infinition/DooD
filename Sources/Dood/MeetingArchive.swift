import Foundation
import SQLite3

// Accessed on the serial studio queue. Transcripts stay out of the studio snapshot and agent memory.
struct MeetingArchive {
  let directory: URL
  func perform(_ request: [String: Any]) -> [String: Any] {
    let failure = ["ok": false]
    try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    var handle: OpaquePointer?
    defer { sqlite3_close(handle) }
    guard sqlite3_open(directory.appendingPathComponent("meetings.sqlite").path, &handle) == SQLITE_OK,
      let db = handle,
      sqlite3_exec(db, """
        CREATE TABLE IF NOT EXISTS turns (seq INTEGER PRIMARY KEY, room TEXT NOT NULL, info TEXT NOT NULL, line TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS turn_room ON turns(room,seq);
        """, nil, nil, nil) == SQLITE_OK
    else { return failure }
    let room = request["room"] as? String ?? ""
    let offset = max(0, request["offset"] as? Int ?? 0)
    var values = [room]
    let sql: String
    switch request["op"] as? String {
    case "list":
      sql = "SELECT info FROM turns WHERE seq IN (SELECT MAX(seq) FROM turns GROUP BY room) ORDER BY seq DESC LIMIT 41 OFFSET \(offset)"
      values = []
    case "read":
      sql = "SELECT line FROM turns WHERE room=? ORDER BY seq LIMIT 41 OFFSET \(offset)"
    case "delete":
      sql = "DELETE FROM turns WHERE room=?"
    case "append":
      guard let info = request["info"] as? [String: Any], info["room"] as? String == room,
        let line = request["line"] as? [String: Any], line["text"] is String,
        let data = try? JSONSerialization.data(withJSONObject: info),
        let row = try? JSONSerialization.data(withJSONObject: line) else { return failure }
      values += [String(decoding: data, as: UTF8.self), String(decoding: row, as: UTF8.self)]
      sql = "INSERT INTO turns(room,info,line) VALUES(?,?,?)"
    default: return failure
    }
    var statement: OpaquePointer?
    defer { sqlite3_finalize(statement) }
    guard (values.isEmpty || UUID(uuidString: room) != nil),
      sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK else { return failure }
    for (i, value) in values.enumerated() {
      sqlite3_bind_text(statement, Int32(i+1), value, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self))
    }
    var rows = [[String: Any]]()
    var code = sqlite3_step(statement)
    while code == SQLITE_ROW {
      guard let raw = sqlite3_column_text(statement, 0),
        let row = try? JSONSerialization.jsonObject(with: Data(String(cString: raw).utf8)) as? [String: Any]
      else { return failure }
      rows.append(row)
      code = sqlite3_step(statement)
    }
    guard code == SQLITE_DONE else { return failure }
    return ["ok": true, "rows": Array(rows.prefix(40)), "more": rows.count > 40]
  }
}
