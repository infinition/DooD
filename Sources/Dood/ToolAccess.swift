import Foundation

struct ToolAccess {
  let args: [String: Any]
  let workspace: String?
  init?(name: String, args: [String: Any], bot: [String: Any]) {
    guard let id = bot["id"] as? String, !id.isEmpty, id != "shared" else { return nil }
    let packs = bot["packs"] as? [String] ?? ["dev", "web"]
    var checked = args
    var folder: String?
    switch name {
    case "remember_fact", "forget_memory", "recall_memory", "context_memories", "set_memory_tier":
      checked["bot_id"] = id
      checked["project_scope"] = MemoryStore.projectScope(
        botId: id, workspace: bot["workspace"] as? String)
    case "system_info":
      folder = bot["workspace"] as? String
    case "math_eval":
      break
    case "web_search", "web_fetch", "web_discover", "web_deep", "image_search":
      guard packs.contains("web") else { return nil }
    case "browser":
      guard packs.contains("web") else { return nil }
      if let botName = bot["name"] as? String { checked["_bot_name"] = botName }
      if let botColor = bot["color"] as? Int { checked["_bot_color"] = botColor }
    case "imessage_recent", "imessage_notify":
      let read = name == "imessage_recent"
      guard packs.contains("mac"), bot[read ? "imRead" : "imNotify"] as? Bool == true,
        let contact = AppleMessages.address(bot["imContact"] as? String) else { return nil }
      checked = ["contact": contact]
      if read { checked["limit"] = args["limit"] as? Int ?? 6 }
      else {
        checked["author"] = bot["name"] as? String ?? id
        checked["body"] = args["body"] as? String ?? ""
      }
    case "open_mac", "clipboard_read", "clipboard_write", "list_windows", "mac_notify",
      "calendar_list", "calendar_add",
      "list_installed_apps",
      "reminders_list", "reminders_add", "reminders_complete",
      "notes_search", "notes_create",
      "mail_search", "mail_draft", "mail_send", "mail_organize",
      "shortcuts_list", "shortcuts_run", "shortcuts_create",
      "home_control":
      guard packs.contains("mac") else { return nil }
    case "computer":
      guard packs.contains("mac") else { return nil }
      if let botName = bot["name"] as? String { checked["_bot_name"] = botName }
      if let botColor = bot["color"] as? Int { checked["_bot_color"] = botColor }
    case "load_skill":
      let disabled = bot["disabledSkills"] as? [String] ?? []
      let needle = (args["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        .lowercased()
      guard
        let match = SkillStore.list().first(where: {
          $0.slug.lowercased() == needle || $0.name.lowercased() == needle
        }), !disabled.contains(match.slug)
      else { return nil }
      if match.slug.hasPrefix("personal-"),
        !(bot["procedures"] as? [String] ?? []).contains(match.slug)
      {
        return nil
      }
      checked["name"] = match.slug
    case "mcp_list", "mcp_call", "mcp_resources":
      let allowedServers = bot["mcpServers"] as? [String] ?? []
      guard !allowedServers.isEmpty else { return nil }
      if let server = args["server"] as? String, !server.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        let clean = server.trimmingCharacters(in: .whitespacesAndNewlines)
        guard allowedServers.contains(clean) else { return nil }
        checked["server"] = clean
      } else if name != "mcp_list" {
        return nil
      }
      checked["allowed_servers"] = allowedServers
    case "read_file", "read_extract", "list_files", "search_files", "write_file", "edit_file",
      "run_shell", "git_status", "git_diff", "git_log", "git_worktree":
      guard packs.contains("dev"), let path = bot["workspace"] as? String, path.hasPrefix("/")
      else { return nil }
      let root = URL(fileURLWithPath: path).resolvingSymlinksInPath().standardizedFileURL
      guard root.path != "/",
        (try? root.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true
      else { return nil }
      folder = root.path
      for key in ["path", "file", "target", "cwd"] {
        if key == "target" && name != "git_worktree" { continue }
        guard let raw = args[key] as? String else { continue }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.contains("\0"), !trimmed.hasPrefix("~"), !trimmed.hasPrefix(":"),
          !trimmed.split(separator: "/").contains("..")
        else { return nil }
        let candidate = URL(fileURLWithPath: ToolRunner.resolvePath(trimmed, workspace: root.path))
        guard Self.inside(candidate, root: root) else { return nil }
        checked[key] = trimmed
      }
      if let branch = args["branch"] as? String, branch.hasPrefix("-") { return nil }
    default: return nil
    }
    self.args = checked
    workspace = folder
  }

  static func inside(_ candidate: URL, root: URL) -> Bool {
    // Resolve the nearest existing parent even when creating nested files.
    var cursor = candidate
    let fm = FileManager.default
    while !fm.fileExists(atPath: cursor.path) {
      if cursor.path == "/" || (try? fm.destinationOfSymbolicLink(atPath: cursor.path)) != nil {
        return false
      }
      cursor.deleteLastPathComponent()
    }
    let path = cursor.resolvingSymlinksInPath().standardizedFileURL.path
    return path == root.path || path.hasPrefix(root.path + "/")
  }
}
