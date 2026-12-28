import AppKit
import EventKit
import Foundation

enum MacAppTools {
  // MARK: - Installed Applications

  static func listInstalledApps(query: String = "") -> [String: Any] {
    let fm = FileManager.default
    let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let roots = [
      URL(fileURLWithPath: "/Applications"),
      URL(fileURLWithPath: "/System/Applications"),
      URL(fileURLWithPath: "/System/Applications/Utilities"),
      URL(fileURLWithPath: "/System/Cryptexes/App/System/Applications"),
      URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Applications"),
    ]
    var seen = Set<String>()
    var apps = [[String: Any]]()

    func inspectDirectory(_ dir: URL, depth: Int) {
      guard
        let entries = try? fm.contentsOfDirectory(
          at: dir, includingPropertiesForKeys: [.isDirectoryKey, .isSymbolicLinkKey],
          options: [.skipsHiddenFiles])
      else { return }
      for url in entries {
        if url.pathExtension.lowercased() == "app" {
          let resolved = url.resolvingSymlinksInPath().standardizedFileURL
          guard seen.insert(resolved.path).inserted else { continue }
          let bundle = Bundle(url: resolved) ?? Bundle(url: url)
          let displayName =
            (bundle?.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String)
            ?? (bundle?.object(forInfoDictionaryKey: "CFBundleName") as? String)
            ?? url.deletingPathExtension().lastPathComponent
          let bundleId = bundle?.bundleIdentifier ?? ""
          let version =
            (bundle?.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? ""
          if !needle.isEmpty {
            let hay = "\(displayName) \(bundleId) \(url.lastPathComponent)".lowercased()
            if !hay.contains(needle) { continue }
          }
          apps.append([
            "name": displayName,
            "bundle_id": bundleId,
            "version": version,
            "path": url.standardizedFileURL.path,
          ])
        } else if depth == 0,
          (try? url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true
        {
          inspectDirectory(url, depth: 1)
        }
      }
    }

    for root in roots {
      inspectDirectory(root, depth: 0)
    }

    apps.sort {
      (($0["name"] as? String) ?? "").localizedCaseInsensitiveCompare(($1["name"] as? String) ?? "")
        == .orderedAscending
    }
    let truncated = apps.count > 80
    return [
      "ok": true,
      "count": apps.count,
      "truncated": truncated,
      "apps": Array(apps.prefix(80)),
    ]
  }

  // MARK: - Apple Reminders (EventKit)

  private static func authorizedReminderStore() async -> (EKEventStore?, String?) {
    let store = EKEventStore()
    let status = EKEventStore.authorizationStatus(for: .reminder)
    if #available(macOS 14.0, *) {
      if status == .fullAccess { return (store, nil) }
      if status == .denied || status == .restricted {
        return (
          nil,
          "Reminders access denied. Grant access in System Settings > Privacy & Security > Reminders."
        )
      }
      do {
        let granted = try await store.requestFullAccessToReminders()
        return granted
          ? (store, nil)
          : (nil, "Reminders permission was not granted.")
      } catch {
        return (nil, error.localizedDescription)
      }
    } else {
      if status == .authorized { return (store, nil) }
      if status == .denied || status == .restricted {
        return (
          nil,
          "Reminders access denied. Grant access in System Settings > Privacy & Security > Reminders."
        )
      }
      let granted: Bool = await withCheckedContinuation { cont in
        store.requestAccess(to: .reminder) { ok, _ in cont.resume(returning: ok) }
      }
      return granted ? (store, nil) : (nil, "Reminders permission was not granted.")
    }
  }

  static func remindersList(includeCompleted: Bool = false, listName: String = "") async
    -> [String: Any]
  {
    let (maybeStore, err) = await authorizedReminderStore()
    guard let store = maybeStore else {
      return ["ok": false, "error": err ?? "Reminders unavailable"]
    }
    let wantedList = listName.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    var calendars = store.calendars(for: .reminder)
    if !wantedList.isEmpty {
      calendars = calendars.filter { $0.title.lowercased().contains(wantedList) }
    }
    let predicate =
      includeCompleted
      ? store.predicateForReminders(in: calendars.isEmpty ? nil : calendars)
      : store.predicateForIncompleteReminders(
        withDueDateStarting: nil, ending: nil, calendars: calendars.isEmpty ? nil : calendars)
    let fetched: [EKReminder] = await withCheckedContinuation { cont in
      store.fetchReminders(matching: predicate) { items in
        cont.resume(returning: items ?? [])
      }
    }
    let iso = ISO8601DateFormatter()
    iso.timeZone = TimeZone.current
    let cal = Calendar.current
    let rows: [[String: Any]] = fetched.prefix(50).map { r in
      var dueStr = ""
      if let comps = r.dueDateComponents, let date = cal.date(from: comps) {
        dueStr = iso.string(from: date)
      }
      return [
        "id": r.calendarItemIdentifier,
        "title": r.title ?? "",
        "list": r.calendar.title,
        "completed": r.isCompleted,
        "priority": r.priority,
        "due": dueStr,
        "notes": String((r.notes ?? "").prefix(300)),
      ]
    }
    return [
      "ok": true,
      "count": rows.count,
      "lists": store.calendars(for: .reminder).map(\.title),
      "reminders": rows,
    ]
  }

  static func remindersAdd(
    title: String,
    listName: String = "",
    dueISO: String = "",
    notes: String = "",
    priority: Int = 0
  ) async -> [String: Any] {
    let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanTitle.isEmpty else { return ["ok": false, "error": "title is required"] }
    let (maybeStore, err) = await authorizedReminderStore()
    guard let store = maybeStore else {
      return ["ok": false, "error": err ?? "Reminders unavailable"]
    }
    let reminder = EKReminder(eventStore: store)
    reminder.title = cleanTitle
    let wantedList = listName.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if !wantedList.isEmpty,
      let match = store.calendars(for: .reminder).first(where: {
        $0.title.lowercased() == wantedList || $0.title.lowercased().contains(wantedList)
      })
    {
      reminder.calendar = match
    } else if let def = store.defaultCalendarForNewReminders() {
      reminder.calendar = def
    } else if let first = store.calendars(for: .reminder).first {
      reminder.calendar = first
    } else {
      return ["ok": false, "error": "No reminder list found"]
    }
    if !notes.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      reminder.notes = notes
    }
    if priority >= 0 && priority <= 9 {
      reminder.priority = priority
    }
    let cleanDue = dueISO.trimmingCharacters(in: .whitespacesAndNewlines)
    if !cleanDue.isEmpty, let date = parseFlexibleDate(cleanDue) {
      let comps = Calendar.current.dateComponents(
        [.year, .month, .day, .hour, .minute], from: date)
      reminder.dueDateComponents = comps
    }
    do {
      try store.save(reminder, commit: true)
      return [
        "ok": true,
        "id": reminder.calendarItemIdentifier,
        "title": cleanTitle,
        "list": reminder.calendar.title,
        "due": cleanDue,
      ]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  static func remindersComplete(target: String, completed: Bool = true) async -> [String: Any] {
    let needle = target.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !needle.isEmpty else { return ["ok": false, "error": "target id or title is required"] }
    let (maybeStore, err) = await authorizedReminderStore()
    guard let store = maybeStore else {
      return ["ok": false, "error": err ?? "Reminders unavailable"]
    }
    let predicate = store.predicateForReminders(in: nil)
    let all: [EKReminder] = await withCheckedContinuation { cont in
      store.fetchReminders(matching: predicate) { items in
        cont.resume(returning: items ?? [])
      }
    }
    let lower = needle.lowercased()
    let match =
      all.first(where: { $0.calendarItemIdentifier == needle })
      ?? all.first(where: {
        $0.isCompleted != completed && ($0.title ?? "").lowercased() == lower
      })
      ?? all.first(where: {
        $0.isCompleted != completed && ($0.title ?? "").lowercased().contains(lower)
      })
      ?? all.first(where: { ($0.title ?? "").lowercased().contains(lower) })

    guard let found = match else {
      return ["ok": false, "error": "No matching reminder found for '\(needle)'"]
    }
    found.isCompleted = completed
    found.completionDate = completed ? Date() : nil
    do {
      try store.save(found, commit: true)
      return [
        "ok": true,
        "id": found.calendarItemIdentifier,
        "title": found.title ?? "",
        "completed": found.isCompleted,
        "list": found.calendar.title,
      ]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func parseFlexibleDate(_ raw: String) -> Date? {
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let d = iso.date(from: raw) { return d }
    iso.formatOptions = [.withInternetDateTime]
    if let d = iso.date(from: raw) { return d }
    let df = DateFormatter()
    df.locale = Locale(identifier: "en_US_POSIX")
    for fmt in ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd HH:mm", "yyyy-MM-dd"] {
      df.dateFormat = fmt
      if let d = df.date(from: raw) { return d }
    }
    return nil
  }

  // MARK: - Apple Notes

  static func notesSearch(query: String = "", folder: String = "", limit: Int = 10) async
    -> [String: Any]
  {
    let cap = max(1, min(25, limit))
    let script = """
      on run argv
        set q to item 1 of argv
        set folderWanted to item 2 of argv
        set maxItems to (item 3 of argv) as integer
        set sep to character id 31
        set recSep to character id 30
        set outRows to {}
        set scanned to 0
        tell application "Notes"
          repeat with f in folders
            set fname to name of f
            if folderWanted is "" or fname contains folderWanted then
              repeat with n in notes of f
                set scanned to scanned + 1
                if scanned > 180 then exit repeat
                set ntitle to name of n
                set nbody to plaintext of n
                set hit to (q is "")
                if not hit then
                  ignoring case
                    if (ntitle contains q) or (nbody contains q) then set hit to true
                  end ignoring
                end if
                if hit then
                  set nid to id of n
                  set mdate to (modification date of n) as string
                  if (length of nbody) > 400 then
                    set snip to text 1 thru 400 of nbody
                  else
                    set snip to nbody
                  end if
                  set end of outRows to nid & sep & fname & sep & ntitle & sep & mdate & sep & snip
                  if (count of outRows) >= maxItems then exit repeat
                end if
              end repeat
            end if
            if (count of outRows) >= maxItems or scanned > 180 then exit repeat
          end repeat
        end tell
        set AppleScript's text item delimiters to recSep
        return outRows as string
      end run
      """
    let res = await runAppleScript(
      script, args: [query.trimmingCharacters(in: .whitespacesAndNewlines), folder, String(cap)],
      timeout: 15)
    guard res["ok"] as? Bool == true else { return res }
    let raw = res["stdout"] as? String ?? ""
    var notes = [[String: Any]]()
    for row in raw.split(separator: "\u{1E}", omittingEmptySubsequences: true) {
      let cols = row.split(separator: "\u{1F}", maxSplits: 4, omittingEmptySubsequences: false).map(
        String.init)
      guard cols.count >= 4 else { continue }
      notes.append([
        "id": cols[0],
        "folder": cols[1],
        "title": cols[2],
        "modified": cols[3],
        "snippet": cols.count > 4 ? cols[4].trimmingCharacters(in: .whitespacesAndNewlines) : "",
      ])
    }
    return ["ok": true, "count": notes.count, "notes": notes]
  }

  static func notesCreate(title: String, body: String = "", folder: String = "") async
    -> [String: Any]
  {
    let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanTitle.isEmpty else { return ["ok": false, "error": "title is required"] }
    let htmlTitle = escapeHTML(cleanTitle)
    let htmlBody = escapeHTML(body).replacingOccurrences(of: "\n", with: "<br>")
    let fullHTML = "<h1>\(htmlTitle)</h1><div>\(htmlBody)</div>"
    let script = """
      on run argv
        set folderWanted to item 1 of argv
        set htmlContent to item 2 of argv
        tell application "Notes"
          if folderWanted is not "" and (exists folder folderWanted) then
            set targetFolder to folder folderWanted
          else
            set targetFolder to default account's default folder
          end if
          set createdNote to make new note at targetFolder with properties {body:htmlContent}
          return (id of createdNote) & "|" & (name of targetFolder)
        end tell
      end run
      """
    let res = await runAppleScript(script, args: [folder, fullHTML], timeout: 12)
    guard res["ok"] as? Bool == true else { return res }
    let out = (res["stdout"] as? String ?? "").split(separator: "|", maxSplits: 1).map(String.init)
    return [
      "ok": true,
      "id": out.first ?? "",
      "title": cleanTitle,
      "folder": out.count > 1 ? out[1] : folder,
    ]
  }

  // MARK: - Apple Mail

  static func mailSearch(
    query: String = "",
    mailbox: String = "inbox",
    unreadOnly: Bool = false,
    limit: Int = 12
  ) async -> [String: Any] {
    let cap = max(1, min(25, limit))
    let cleanBox = mailbox.trimmingCharacters(in: .whitespacesAndNewlines)
    let boxName = cleanBox.isEmpty ? "inbox" : cleanBox
    let script = """
      on run argv
        set q to item 1 of argv
        set boxWanted to item 2 of argv
        set onlyUnread to ((item 3 of argv) is "1")
        set maxItems to (item 4 of argv) as integer
        set sep to character id 31
        set recSep to character id 30
        set outRows to {}
        tell application "Mail"
          set boxList to {}
          ignoring case
            if boxWanted is "inbox" then
              set boxList to {inbox}
            else if boxWanted is "sent" then
              set boxList to {sent mailbox}
            else if boxWanted is "junk" or boxWanted is "spam" then
              set boxList to {junk mailbox}
            else if boxWanted is "trash" then
              set boxList to {trash mailbox}
            else
              repeat with acc in accounts
                repeat with mb in mailboxes of acc
                  if (name of mb) contains boxWanted then
                    set end of boxList to mb
                  end if
                end repeat
              end repeat
            end if
          end ignoring
          repeat with mb in boxList
            set mbName to name of mb
            set totalCount to count of messages of mb
            set maxScan to totalCount
            if maxScan > 120 then set maxScan to 120
            repeat with idx from 1 to maxScan
              set msg to message idx of mb
              set isRead to read status of msg
              if (not onlyUnread) or (not isRead) then
                set subj to ""
                try
                  set subj to subject of msg
                end try
                set sndr to ""
                try
                  set sndr to sender of msg
                end try
                set hit to (q is "")
                if not hit then
                  ignoring case
                    if (subj contains q) or (sndr contains q) then set hit to true
                  end ignoring
                end if
                if hit then
                  set mid to (id of msg) as string
                  set rdate to ""
                  try
                    set rdate to (date received of msg) as string
                  end try
                  set isFlagged to "0"
                  try
                    if flagged status of msg then set isFlagged to "1"
                  end try
                  set readFlag to "0"
                  if isRead then set readFlag to "1"
                  set snip to ""
                  try
                    set rawBody to content of msg
                    if (length of rawBody) > 260 then
                      set snip to text 1 thru 260 of rawBody
                    else
                      set snip to rawBody
                    end if
                  end try
                  set end of outRows to mid & sep & mbName & sep & sndr & sep & subj & sep & rdate & sep & readFlag & sep & isFlagged & sep & snip
                  if (count of outRows) >= maxItems then exit repeat
                end if
              end if
            end repeat
            if (count of outRows) >= maxItems then exit repeat
          end repeat
        end tell
        set AppleScript's text item delimiters to recSep
        return outRows as string
      end run
      """
    let res = await runAppleScript(
      script,
      args: [
        query.trimmingCharacters(in: .whitespacesAndNewlines),
        boxName,
        unreadOnly ? "1" : "0",
        String(cap),
      ],
      timeout: 20)
    guard res["ok"] as? Bool == true else { return res }
    let raw = res["stdout"] as? String ?? ""
    var messages = [[String: Any]]()
    for row in raw.split(separator: "\u{1E}", omittingEmptySubsequences: true) {
      let cols = row.split(separator: "\u{1F}", maxSplits: 7, omittingEmptySubsequences: false).map(
        String.init)
      guard cols.count >= 7 else { continue }
      messages.append([
        "id": cols[0],
        "mailbox": cols[1],
        "sender": cols[2],
        "subject": cols[3],
        "date": cols[4],
        "read": cols[5] == "1",
        "flagged": cols[6] == "1",
        "snippet": cols.count > 7
          ? cols[7].replacingOccurrences(of: "\r\n", with: " ")
            .replacingOccurrences(of: "\n", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
          : "",
      ])
    }
    return ["ok": true, "mailbox": boxName, "count": messages.count, "messages": messages]
  }

  static func mailCompose(
    to: [String],
    cc: [String] = [],
    subject: String,
    body: String,
    sendImmediately: Bool
  ) async -> [String: Any] {
    let cleanTo = to.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter {
      !$0.isEmpty
    }
    let cleanCc = cc.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter {
      !$0.isEmpty
    }
    guard !cleanTo.isEmpty else { return ["ok": false, "error": "At least one recipient is required"] }
    let cleanSubject = subject.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanSubject.isEmpty else { return ["ok": false, "error": "subject is required"] }
    let script = """
      on run argv
        set toRaw to item 1 of argv
        set ccRaw to item 2 of argv
        set subj to item 3 of argv
        set bodyText to item 4 of argv
        set doSend to ((item 5 of argv) is "1")
        set AppleScript's text item delimiters to ","
        set toList to text items of toRaw
        set ccList to {}
        if ccRaw is not "" then set ccList to text items of ccRaw
        tell application "Mail"
          set newMsg to make new outgoing message with properties {subject:subj, content:bodyText & return & return, visible:(not doSend)}
          tell newMsg
            repeat with addr in toList
              if (addr as string) is not "" then
                make new to recipient at end of to recipients with properties {address:(addr as string)}
              end if
            end repeat
            repeat with addr in ccList
              if (addr as string) is not "" then
                make new cc recipient at end of cc recipients with properties {address:(addr as string)}
              end if
            end repeat
            if doSend then
              send
            end if
          end tell
          if not doSend then activate
        end tell
        return "ok"
      end run
      """
    let res = await runAppleScript(
      script,
      args: [
        cleanTo.joined(separator: ","),
        cleanCc.joined(separator: ","),
        cleanSubject,
        body,
        sendImmediately ? "1" : "0",
      ],
      timeout: 15)
    guard res["ok"] as? Bool == true else { return res }
    return [
      "ok": true,
      "sent": sendImmediately,
      "draft": !sendImmediately,
      "to": cleanTo,
      "cc": cleanCc,
      "subject": cleanSubject,
    ]
  }

  static func mailOrganize(
    action: String,
    messageIds: [String] = [],
    query: String = "",
    mailbox: String = "inbox",
    targetMailbox: String = ""
  ) async -> [String: Any] {
    let act = action.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let validActions = ["mark_read", "mark_unread", "flag", "unflag", "move_junk", "trash", "move"]
    guard validActions.contains(act) else {
      return ["ok": false, "error": "Unsupported action. Use: \(validActions.joined(separator: ", "))"]
    }
    let cleanIds = messageIds.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter {
      !$0.isEmpty && Int($0) != nil
    }
    let cleanQuery = query.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanIds.isEmpty || !cleanQuery.isEmpty else {
      return ["ok": false, "error": "Provide message_ids (from mail_search) or a query filter"]
    }
    if act == "move" && targetMailbox.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      return ["ok": false, "error": "target_mailbox is required for action=move"]
    }
    let boxName = mailbox.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "inbox" : mailbox
    let script = """
      on run argv
        set act to item 1 of argv
        set idsRaw to item 2 of argv
        set q to item 3 of argv
        set boxWanted to item 4 of argv
        set targetName to item 5 of argv
        set idList to {}
        if idsRaw is not "" then
          set AppleScript's text item delimiters to ","
          set idList to text items of idsRaw
        end if
        set affected to 0
        tell application "Mail"
          set srcBox to inbox
          ignoring case
            if boxWanted is "sent" then
              set srcBox to sent mailbox
            else if boxWanted is "junk" or boxWanted is "spam" then
              set srcBox to junk mailbox
            else if boxWanted is "trash" then
              set srcBox to trash mailbox
            else if boxWanted is not "inbox" then
              repeat with acc in accounts
                repeat with mb in mailboxes of acc
                  if (name of mb) contains boxWanted then
                    set srcBox to mb
                    exit repeat
                  end if
                end repeat
              end repeat
            end if
          end ignoring

          set destBox to missing value
          if act is "move_junk" then
            set destBox to junk mailbox
          else if act is "trash" then
            set destBox to trash mailbox
          else if act is "move" then
            repeat with acc in accounts
              repeat with mb in mailboxes of acc
                ignoring case
                  if (name of mb) is targetName or (name of mb) contains targetName then
                    set destBox to mb
                    exit repeat
                  end if
                end ignoring
              end repeat
              if destBox is not missing value then exit repeat
            end repeat
            if destBox is missing value then error "Target mailbox not found: " & targetName
          end if

          set totalCount to count of messages of srcBox
          set maxScan to totalCount
          if maxScan > 150 then set maxScan to 150
          set matchedMsgs to {}
          repeat with idx from 1 to maxScan
            set msg to message idx of srcBox
            set mid to (id of msg) as string
            set hit to false
            if (count of idList) > 0 then
              if idList contains mid then set hit to true
            else if q is not "" then
              set subj to ""
              set sndr to ""
              try
                set subj to subject of msg
              end try
              try
                set sndr to sender of msg
              end try
              ignoring case
                if (subj contains q) or (sndr contains q) then set hit to true
              end ignoring
            end if
            if hit then
              set end of matchedMsgs to msg
              if (count of matchedMsgs) >= 25 then exit repeat
            end if
          end repeat

          repeat with msg in matchedMsgs
            if act is "mark_read" then
              set read status of msg to true
            else if act is "mark_unread" then
              set read status of msg to false
            else if act is "flag" then
              set flagged status of msg to true
            else if act is "unflag" then
              set flagged status of msg to false
            else if act is "move_junk" then
              set junk mail status of msg to true
              move msg to destBox
            else if act is "trash" or act is "move" then
              move msg to destBox
            end if
            set affected to affected + 1
          end repeat
        end tell
        return affected as string
      end run
      """
    let res = await runAppleScript(
      script,
      args: [act, cleanIds.joined(separator: ","), cleanQuery, boxName, targetMailbox],
      timeout: 20)
    guard res["ok"] as? Bool == true else { return res }
    let count = Int(res["stdout"] as? String ?? "") ?? 0
    return [
      "ok": true,
      "action": act,
      "affected": count,
      "mailbox": boxName,
      "target_mailbox": targetMailbox,
    ]
  }

  // MARK: - Apple Shortcuts & Home / Maison

  static func shortcutsList(query: String = "") async -> [String: Any] {
    let res = await runProcess("/usr/bin/shortcuts", args: ["list"], timeout: 12)
    guard res["ok"] as? Bool == true else { return res }
    let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    var names = (res["stdout"] as? String ?? "")
      .components(separatedBy: .newlines)
      .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
      .filter { !$0.isEmpty }
    if !needle.isEmpty {
      names = names.filter { $0.lowercased().contains(needle) }
    }
    return ["ok": true, "count": names.count, "shortcuts": Array(names.prefix(100))]
  }

  static func shortcutsRun(name: String, input: String = "") async -> [String: Any] {
    let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanName.isEmpty else { return ["ok": false, "error": "Shortcut name is required"] }
    let tmpDir = FileManager.default.temporaryDirectory
    let id = UUID().uuidString
    let inURL = tmpDir.appendingPathComponent("dood-sc-in-\(id).txt")
    let outURL = tmpDir.appendingPathComponent("dood-sc-out-\(id).txt")
    defer {
      try? FileManager.default.removeItem(at: inURL)
      try? FileManager.default.removeItem(at: outURL)
    }
    var args = ["run", cleanName]
    if !input.isEmpty {
      try? input.write(to: inURL, atomically: true, encoding: .utf8)
      args += ["--input-path", inURL.path]
    }
    args += ["--output-path", outURL.path]
    let res = await runProcess("/usr/bin/shortcuts", args: args, timeout: 30)
    var outputText = (res["stdout"] as? String ?? "")
    if let fileOut = try? String(contentsOf: outURL, encoding: .utf8),
      !fileOut.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    {
      outputText = fileOut.trimmingCharacters(in: .whitespacesAndNewlines)
    }
    return [
      "ok": res["ok"] as? Bool ?? false,
      "name": cleanName,
      "output": String(outputText.prefix(4000)),
      "stderr": res["stderr"] as? String ?? "",
    ]
  }

  static func buildShortcutPlist(
    actionType: String,
    value: String,
    title: String = ""
  ) -> [String: Any]? {
    let kind = actionType.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let val = value.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !val.isEmpty else { return nil }

    let actions: [[String: Any]]
    switch kind {
    case "open_url", "url":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.openurl",
          "WFWorkflowActionParameters": [
            "WFInput": val
          ],
        ]
      ]
    case "notification", "notify":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.notification",
          "WFWorkflowActionParameters": [
            "WFNotificationActionTitle": title.isEmpty ? "Dood" : title,
            "WFNotificationActionBody": val,
          ],
        ]
      ]
    case "open_app", "app":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.openapp",
          "WFWorkflowActionParameters": [
            "WFAppName": val
          ],
        ]
      ]
    case "shell", "script":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.runshellscript",
          "WFWorkflowActionParameters": [
            "WFShell": "/bin/zsh",
            "WFScript": val,
          ],
        ]
      ]
    case "speak":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.speaktext",
          "WFWorkflowActionParameters": [
            "WFText": val
          ],
        ]
      ]
    case "clipboard":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.setclipboard",
          "WFWorkflowActionParameters": [
            "WFInput": val
          ],
        ]
      ]
    case "text", "show":
      actions = [
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
          "WFWorkflowActionParameters": [
            "WFTextActionText": val
          ],
        ],
        [
          "WFWorkflowActionIdentifier": "is.workflow.actions.showresult",
          "WFWorkflowActionParameters": [:],
        ],
      ]
    default:
      return nil
    }

    return [
      "WFWorkflowMinimumClientVersion": 900,
      "WFWorkflowMinimumClientVersionString": "900",
      "WFWorkflowClientVersion": "2605.0.5",
      "WFWorkflowIcon": [
        "WFWorkflowIconStartColor": 4282601983,
        "WFWorkflowIconGlyphNumber": 59511,
      ],
      "WFWorkflowInputContentItemClasses": [
        "WFStringContentItem"
      ],
      "WFWorkflowActions": actions,
      "WFWorkflowTypes": ["NCWidget", "WatchKit", "MenuBar"],
    ]
  }

  static func shortcutsCreate(name: String, actionType: String, value: String) async
    -> [String: Any]
  {
    let rawName = name.trimmingCharacters(in: .whitespacesAndNewlines)
    let safeName = rawName
      .replacingOccurrences(of: "/", with: "-")
      .replacingOccurrences(of: ":", with: "-")
    guard !safeName.isEmpty else { return ["ok": false, "error": "Shortcut name is required"] }
    guard let plist = buildShortcutPlist(actionType: actionType, value: value, title: safeName)
    else {
      return [
        "ok": false,
        "error":
          "Invalid action_type or empty value. Supported action_type: open_url, notification, open_app, shell, speak, clipboard, text.",
      ]
    }
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("DoodShortcuts", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let unsignedURL = dir.appendingPathComponent("\(safeName)-unsigned.shortcut")
    let signedURL = dir.appendingPathComponent("\(safeName).shortcut")
    try? FileManager.default.removeItem(at: unsignedURL)
    try? FileManager.default.removeItem(at: signedURL)

    do {
      let data = try PropertyListSerialization.data(
        fromPropertyList: plist, format: .binary, options: 0)
      try data.write(to: unsignedURL)
    } catch {
      return ["ok": false, "error": "Failed to encode shortcut plist: \(error.localizedDescription)"]
    }

    let signRes = await runProcess(
      "/usr/bin/shortcuts",
      args: ["sign", "--mode", "anyone", "--input", unsignedURL.path, "--output", signedURL.path],
      timeout: 20)
    try? FileManager.default.removeItem(at: unsignedURL)
    guard signRes["ok"] as? Bool == true, FileManager.default.fileExists(atPath: signedURL.path)
    else {
      return [
        "ok": false,
        "error": "shortcuts sign failed: \(signRes["stderr"] as? String ?? "unknown error")",
      ]
    }

    let opened = await MainActor.run {
      NSWorkspace.shared.open(signedURL)
    }
    return [
      "ok": opened,
      "name": safeName,
      "action_type": actionType,
      "signed_path": signedURL.path,
      "opened": opened,
      "note":
        "Signed .shortcut opened in Apple Shortcuts. Confirm 'Add Shortcut' in the macOS dialog to install it.",
    ]
  }

  static func homeControl(action: String = "list", target: String = "", query: String = "") async
    -> [String: Any]
  {
    let act = action.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if act == "open" {
      let ok = await MainActor.run {
        if let appURL = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.apple.Home") {
          NSWorkspace.shared.openApplication(
            at: appURL, configuration: NSWorkspace.OpenConfiguration())
          return true
        }
        return false
      }
      return ["ok": ok, "action": "open", "app": "Home"]
    }

    if act == "run" {
      let wanted = target.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !wanted.isEmpty else {
        return ["ok": false, "error": "target shortcut or scene name is required for action=run"]
      }
      let listed = await shortcutsList()
      let all = listed["shortcuts"] as? [String] ?? []
      let lower = wanted.lowercased()
      let resolved =
        all.first(where: { $0.lowercased() == lower })
        ?? all.first(where: { $0.lowercased().contains(lower) })
      guard let match = resolved else {
        return [
          "ok": false,
          "error":
            "No Apple Shortcut matching '\(wanted)' found. Create a Shortcut in Apple Shortcuts using the 'Control Home' action (lights, plugs, scenes), then run it from Dood.",
          "available_count": all.count,
        ]
      }
      var res = await shortcutsRun(name: match)
      res["action"] = "run"
      res["bridge"] = "apple_shortcuts"
      return res
    }

    // Default: list matching Home / Maison shortcuts
    let listed = await shortcutsList()
    guard listed["ok"] as? Bool == true else { return listed }
    let all = listed["shortcuts"] as? [String] ?? []
    let customNeedle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let homeKeywords = [
      "home", "maison", "lumi", "light", "lamp", "lampe", "prise", "plug", "outlet",
      "scène", "scene", "salon", "chambre", "bureau", "cuisine", "allum", "étein", "etein",
      "turn on", "turn off", "chauffage", "thermostat", "volet", "store", "hue", "homekit",
    ]
    let filtered = all.filter { name in
      let low = name.lowercased()
      if !customNeedle.isEmpty { return low.contains(customNeedle) }
      return homeKeywords.contains(where: { low.contains($0) })
    }
    return [
      "ok": true,
      "action": "list",
      "bridge": "apple_shortcuts",
      "home_shortcuts": filtered,
      "total_shortcuts": all.count,
      "note":
        filtered.isEmpty
        ? "No Home/Maison shortcuts detected yet. In Apple Shortcuts, add a shortcut with the 'Control Home' action (lights, smart plugs, scenes) and Dood can trigger it immediately."
        : "Run any listed shortcut with home_control(action='run', target='<name>').",
    ]
  }

  // MARK: - Helpers

  private static func escapeHTML(_ text: String) -> String {
    text
      .replacingOccurrences(of: "&", with: "&amp;")
      .replacingOccurrences(of: "<", with: "&lt;")
      .replacingOccurrences(of: ">", with: "&gt;")
      .replacingOccurrences(of: "\"", with: "&quot;")
  }

  private static func runProcess(_ executable: String, args: [String], timeout: Double) async
    -> [String: Any]
  {
    await withCheckedContinuation { cont in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: executable)
        proc.arguments = args
        let out = Pipe()
        let err = Pipe()
        proc.standardOutput = out
        proc.standardError = err

        let killer = DispatchWorkItem { if proc.isRunning { proc.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + timeout, execute: killer)
        defer { killer.cancel() }

        do {
          try proc.run()
          let outData = out.fileHandleForReading.readDataToEndOfFile()
          let errData = err.fileHandleForReading.readDataToEndOfFile()
          proc.waitUntilExit()
          let errStr = String(data: errData, encoding: .utf8)?.trimmingCharacters(
            in: .whitespacesAndNewlines) ?? ""
          var outDict: [String: Any] = [
            "ok": proc.terminationStatus == 0,
            "stdout": String(data: outData, encoding: .utf8)?.trimmingCharacters(
              in: .whitespacesAndNewlines) ?? "",
            "stderr": errStr,
          ]
          if proc.terminationStatus != 0 && (errStr.contains("-10004") || errStr.contains("-1743")) {
            outDict["error"] =
              "macOS Automation permission blocked (\(errStr)). Allow Dood in System Settings > Privacy & Security > Automation, or run 'tccutil reset AppleEvents com.infinition.Dood'."
          }
          cont.resume(returning: outDict)
        } catch {
          cont.resume(returning: ["ok": false, "error": error.localizedDescription])
        }
      }
    }
  }

  private static func runAppleScript(_ source: String, args: [String], timeout: Double = 15) async
    -> [String: Any]
  {
    await withCheckedContinuation { cont in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        proc.arguments = ["-"] + args
        let tx = Pipe()
        let out = Pipe()
        let err = Pipe()
        proc.standardInput = tx
        proc.standardOutput = out
        proc.standardError = err

        let killer = DispatchWorkItem { if proc.isRunning { proc.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + timeout, execute: killer)
        defer { killer.cancel() }

        do {
          try proc.run()
          if let data = source.data(using: .utf8) {
            try tx.fileHandleForWriting.write(contentsOf: data)
          }
          try? tx.fileHandleForWriting.close()
          let outData = out.fileHandleForReading.readDataToEndOfFile()
          let errData = err.fileHandleForReading.readDataToEndOfFile()
          proc.waitUntilExit()
          let errStr = String(data: errData, encoding: .utf8)?.trimmingCharacters(
            in: .whitespacesAndNewlines) ?? ""
          var outDict: [String: Any] = [
            "ok": proc.terminationStatus == 0,
            "stdout": String(data: outData, encoding: .utf8)?.trimmingCharacters(
              in: .whitespacesAndNewlines) ?? "",
            "stderr": errStr,
          ]
          if proc.terminationStatus != 0 && (errStr.contains("-10004") || errStr.contains("-1743")) {
            outDict["error"] =
              "macOS Automation permission blocked (\(errStr)). Allow Dood in System Settings > Privacy & Security > Automation, or run 'tccutil reset AppleEvents com.infinition.Dood'."
          }
          cont.resume(returning: outDict)
        } catch {
          cont.resume(returning: ["ok": false, "error": error.localizedDescription])
        }
      }
    }
  }
}
