import AppKit
import SQLite3

enum AppleMessages {
  static func address(_ raw: String?) -> String? {
    guard let value = raw?.trimmingCharacters(in: .whitespacesAndNewlines),
      value.utf8.count <= 254,
      value.range(of: #"^(?:\+[1-9][0-9]{6,14}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})$"#,
                  options: .regularExpression) != nil
    else { return nil }
    return value
  }

  // The model supplies only the body. The recipient and signature come from the saved profile.
  static func payload(_ body: String, from name: String) -> String? {
    let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
    let author = name.components(separatedBy: .newlines).joined(separator: " ")
    guard !author.isEmpty, !text.isEmpty, text.count <= 2000, !text.contains("\0") else { return nil }
    return "[\(author.prefix(64))] \(text)"
  }

  static let sendScript = """
    on run argv
      set destination to item 1 of argv
      set noteText to item 2 of argv
      with timeout of 15 seconds
        tell application id "com.apple.MobileSMS"
          set sourceAccount to first account whose service type is iMessage and enabled is true
          set contactHandle to participant destination of sourceAccount
          send noteText to contactHandle
        end tell
      end timeout
    end run
    """

  // Pass data as descriptors. No interpolation into executable script or process arguments.
  @MainActor static func send(to target: String, body: String, name: String) -> [String: Any] {
    guard let recipient = address(target), let text = payload(body, from: name),
      let script = NSAppleScript(source: sendScript) else { return ["ok": false, "error": "imInvalid"] }
    let event = NSAppleEventDescriptor(
      eventClass: AEEventClass(kCoreEventClass), eventID: AEEventID(kAEOpenApplication),
      targetDescriptor: nil, returnID: AEReturnID(kAutoGenerateReturnID), transactionID: AETransactionID(kAnyTransactionID))
    let arguments = NSAppleEventDescriptor.list()
    arguments.insert(NSAppleEventDescriptor(string: recipient), at: 1)
    arguments.insert(NSAppleEventDescriptor(string: text), at: 2)
    event.setParam(arguments, forKeyword: AEKeyword(keyDirectObject))
    var failure: NSDictionary?
    script.executeAppleEvent(event, error: &failure)
    if failure != nil { return ["ok": false, "error": "imSendFailed"] }
    return ["ok": true, "submitted": true]
  }

  // Only decode the first length-prefixed UTF-8 string. Never unarchive objects from chat.db.
  static func attributedText(_ data: Data) -> String? {
    guard data.count <= 262144, let marker = data.range(of: Data("NSString".utf8)) else { return nil }
    let end = min(data.endIndex, marker.upperBound + 24)
    guard let tag = data[marker.upperBound..<end].firstIndex(of: 0x2b) else { return nil }
    var cursor = tag + 1
    guard cursor < data.endIndex else { return nil }
    var length = Int(data[cursor])
    cursor += 1
    if length == 0x81 {
      guard cursor + 2 <= data.endIndex else { return nil }
      length = Int(data[cursor]) | (Int(data[cursor + 1]) << 8)
      cursor += 2
    } else if length >= 0x80 { return nil }
    guard length > 0, cursor + length <= data.endIndex else { return nil }
    return String(data: data[cursor..<(cursor + length)], encoding: .utf8)
  }

  static func recent(at url: URL, contact: String, limit: Int) -> [String: Any] {
    let failure: [String: Any] = ["ok": false, "error": "imReadFailed"]
    guard let target = address(contact) else { return ["ok": false, "error": "imInvalid"] }
    var db: OpaquePointer?
    defer { sqlite3_close(db) }
    guard sqlite3_open_v2(url.path, &db, SQLITE_OPEN_READONLY, nil) == SQLITE_OK else { return failure }
    sqlite3_busy_timeout(db, 250)
    let hasRetractions = sqlite3_table_column_metadata(db, nil, "message", "date_retracted", nil, nil, nil, nil, nil) == SQLITE_OK
    let query = """
      SELECT m.is_from_me, m.date, substr(m.text, 1, 1500),
        CASE WHEN length(m.attributedBody) <= 262144 THEN m.attributedBody END
      FROM chat c JOIN chat_message_join j ON c.ROWID = j.chat_id
      JOIN message m ON m.ROWID = j.message_id
      WHERE c.chat_identifier = ? COLLATE NOCASE AND c.style = 45
        AND c.service_name = 'iMessage' AND m.service = 'iMessage'
        AND m.associated_message_type = 0 \(hasRetractions ? "AND coalesce(m.date_retracted,0) = 0" : "")
      ORDER BY m.date DESC LIMIT ?
      """
    var statement: OpaquePointer?
    defer { sqlite3_finalize(statement) }
    guard sqlite3_prepare_v2(db, query, -1, &statement, nil) == SQLITE_OK,
      sqlite3_bind_text(statement, 1, target, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self)) == SQLITE_OK,
      sqlite3_bind_int(statement, 2, Int32(max(1, min(20, limit)))) == SQLITE_OK else { return failure }
    var items = [[String: Any]]()
    var skipped = 0
    while true {
      let status = sqlite3_step(statement)
      if status == SQLITE_DONE { break }
      guard status == SQLITE_ROW else { return failure }
      var body = sqlite3_column_text(statement, 2).map { String(cString: $0) } ?? ""
      if body.isEmpty, let bytes = sqlite3_column_blob(statement, 3) {
        body = attributedText(Data(bytes: bytes, count: Int(sqlite3_column_bytes(statement, 3)))) ?? ""
      }
      body = body.replacingOccurrences(of: "\u{fffc}", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
      if body.isEmpty { skipped += 1; continue }
      let stamp = sqlite3_column_double(statement, 1)
      let date = Date(timeIntervalSinceReferenceDate: stamp > 1e12 ? stamp / 1e9 : stamp)
      items.append(["from_me": sqlite3_column_int(statement, 0) != 0,
                    "date": date.ISO8601Format(), "text": String(body.prefix(1500))])
    }
    return ["ok": true, "messages": Array(items.reversed()), "skipped": skipped]
  }
}
