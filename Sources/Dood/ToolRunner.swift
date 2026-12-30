import AppKit
import Foundation
import PDFKit

enum ToolRunner {
  static func run(name: String, args: [String: Any], workspace: String? = nil) async -> [String: Any]
  {
    switch name {
    case "web_search":
      let query = (args["query"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let limit = max(1, min(10, args["max_results"] as? Int ?? 5))
      let allowed = args["allowed_domains"] as? [String] ?? []
      let blocked = args["blocked_domains"] as? [String] ?? []
      guard !query.isEmpty else { return ["ok": false, "error": "Query is required"] }
      if !allowed.isEmpty && !blocked.isEmpty {
        return ["ok": false, "error": "Cannot specify both allowed_domains and blocked_domains"]
      }
      return await webSearch(query: query, limit: limit, allowedDomains: allowed, blockedDomains: blocked)

    case "web_fetch":
      let rawURL = (args["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let maxChars = max(500, min(24000, args["max_chars"] as? Int ?? 6500))
      let offset = max(0, args["offset"] as? Int ?? 0)
      let includeLinks = args["include_links"] as? Bool ?? false
      let focus = (args["focus"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let probe = args["probe"] as? Bool ?? false
      guard let url = URL(string: rawURL), ["http", "https"].contains(url.scheme?.lowercased())
      else {
        return ["ok": false, "error": "Valid http/https URL is required"]
      }
      return await webFetch(
        url: url, maxChars: maxChars, offset: offset, includeLinks: includeLinks, focus: focus,
        probe: probe)

    case "list_files":
      let path = (args["path"] as? String ?? ".").trimmingCharacters(in: .whitespacesAndNewlines)
      return listFiles(path: resolvePath(path.isEmpty ? "." : path, workspace: workspace))

    case "read_file":
      let path = (args["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let start = max(1, args["start_line"] as? Int ?? 1)
      let end = args["end_line"] as? Int
      guard !path.isEmpty else { return ["ok": false, "error": "Path is required"] }
      return readFile(
        path: resolvePath(path, workspace: workspace), startLine: start, endLine: end)

    case "search_files":
      let path = (args["path"] as? String ?? ".").trimmingCharacters(in: .whitespacesAndNewlines)
      let query = (args["query"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !query.isEmpty else { return ["ok": false, "error": "Query is required"] }
      return searchFiles(
        root: resolvePath(path.isEmpty ? "." : path, workspace: workspace), query: query)

    case "edit_file":
      let path = (args["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let target = (args["old_text"] as? String) ?? (args["target"] as? String) ?? ""
      let replacement = (args["new_text"] as? String) ?? (args["replacement"] as? String) ?? ""
      let replaceAll = args["replace_all"] as? Bool ?? false
      guard !path.isEmpty, !target.isEmpty else {
        return ["ok": false, "error": "path and non-empty old_text are required"]
      }
      return editFile(
        path: resolvePath(path, workspace: workspace), target: target, replacement: replacement,
        replaceAll: replaceAll)

    case "write_file":
      let path = (args["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let content = args["content"] as? String ?? ""
      guard !path.isEmpty else { return ["ok": false, "error": "Path is required"] }
      return writeFile(path: resolvePath(path, workspace: workspace), content: content)

    case "run_shell":
      let command = (args["command"] as? String ?? "").trimmingCharacters(
        in: .whitespacesAndNewlines)
      if RepositoryAPI.blockedShell(command) { return ["ok":false,"error":"githubNativeOnly"] }
      let rawCwd = args["cwd"] as? String
      let cwd =
        (rawCwd?.isEmpty == false)
        ? resolvePath(rawCwd!, workspace: workspace)
        : (workspace?.isEmpty == false ? expand(workspace!) : nil)
      let timeout = max(1, min(120, args["timeout"] as? Int ?? 30))
      let allowNetwork = args["allow_network"] as? Bool ?? true
      guard !command.isEmpty else { return ["ok": false, "error": "Command is required"] }
      return await runShell(
        command: command, cwd: cwd, workspace: workspace, timeoutSeconds: timeout,
        allowNetwork: allowNetwork)

    case "git_status":
      let cwd = resolveGitCwd((args["cwd"] as? String) ?? (args["path"] as? String), workspace: workspace)
      return await runGit(["status", "--short", "--branch"], cwd: cwd)

    case "git_diff":
      let cwd = resolveGitCwd((args["cwd"] as? String) ?? (args["path"] as? String), workspace: workspace)
      var gitArgs = ["diff"]
      if args["staged"] as? Bool == true { gitArgs.append("--staged") }
      let diffFile = (args["file"] as? String) ?? (args["cwd"] != nil ? args["path"] as? String : nil)
      if let file = diffFile, !file.isEmpty {
        gitArgs.append("--")
        gitArgs.append(file)
      }
      return await runGit(gitArgs, cwd: cwd)

    case "git_log":
      let cwd = resolveGitCwd((args["cwd"] as? String) ?? (args["path"] as? String), workspace: workspace)
      let count = max(1, min(30, (args["limit"] as? Int) ?? (args["count"] as? Int) ?? 10))
      return await runGit(["log", "--oneline", "-n", String(count)], cwd: cwd)

    case "git_worktree":
      let cwd = resolveGitCwd((args["cwd"] as? String) ?? (args["path"] as? String), workspace: workspace)
      let action = (args["action"] as? String ?? "list").lowercased()
      if action == "create" {
        let branch = (args["branch"] as? String ?? "").trimmingCharacters(
          in: .whitespacesAndNewlines)
        let wtPath = ((args["target"] as? String) ?? (args["path"] as? String) ?? "").trimmingCharacters(
          in: .whitespacesAndNewlines)
        guard !branch.isEmpty, !wtPath.isEmpty else {
          return ["ok": false, "error": "branch and target path are required to create a worktree"]
        }
        return await runGit(
          ["worktree", "add", "-b", branch, resolvePath(wtPath, workspace: workspace)], cwd: cwd)
      }
      if action == "review" {
        let wtPath = ((args["target"] as? String) ?? (args["path"] as? String) ?? "").trimmingCharacters(
          in: .whitespacesAndNewlines)
        let reviewCwd = wtPath.isEmpty ? cwd : resolvePath(wtPath, workspace: workspace)
        let mainDirty = await isWorkspaceDirty(cwd: cwd)
        let wtStatus = await runGit(["status", "--short", "--branch"], cwd: reviewCwd)
        let diffStat = await runGit(["diff", "--stat"], cwd: reviewCwd)
        let diffBody = await runGit(["diff"], cwd: reviewCwd)
        let commits = await runGit(["log", "--oneline", "-n", "10"], cwd: reviewCwd)
        return [
          "ok": (wtStatus["ok"] as? Bool ?? false),
          "mainDirty": mainDirty,
          "status": wtStatus["stdout"] as? String ?? "",
          "diffStat": diffStat["stdout"] as? String ?? "",
          "diff": truncateHeadTail(diffBody["stdout"] as? String ?? "", maxChars: 8000),
          "commits": commits["stdout"] as? String ?? "",
        ]
      }
      if action == "merge" {
        let branch = (args["branch"] as? String ?? "").trimmingCharacters(
          in: .whitespacesAndNewlines)
        guard !branch.isEmpty, !branch.hasPrefix("-") else {
          return ["ok": false, "error": "Valid branch name is required to merge"]
        }
        if await isWorkspaceDirty(cwd: cwd) {
          return [
            "ok": false,
            "error": "Main workspace has uncommitted changes. Commit or stash them before merging.",
          ]
        }
        let merged = await runGit(
          ["merge", "--no-ff", branch, "-m", "Merge branch '\(branch)'"], cwd: cwd)
        if merged["ok"] as? Bool != true {
          _ = await runGit(["merge", "--abort"], cwd: cwd)
          var out = merged
          out["aborted"] = true
          return out
        }
        return merged
      }
      if action == "remove" {
        let wtPath = ((args["target"] as? String) ?? (args["path"] as? String) ?? "").trimmingCharacters(
          in: .whitespacesAndNewlines)
        guard !wtPath.isEmpty else { return ["ok": false, "error": "target path is required"] }
        let removed = await runGit(
          ["worktree", "remove", resolvePath(wtPath, workspace: workspace)], cwd: cwd)
        if removed["ok"] as? Bool == true,
          args["delete_branch"] as? Bool == true,
          let branch = args["branch"] as? String, !branch.isEmpty, !branch.hasPrefix("-")
        {
          _ = await runGit(["branch", "-d", branch], cwd: cwd)
        }
        return removed
      }
      return await runGit(["worktree", "list"], cwd: cwd)

    case "mcp_list":
      let serverId = (args["server"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      if serverId.isEmpty {
        let allowed = args["allowed_servers"] as? [String] ?? []
        let servers = MCPClient.shared.configuredServers().filter { allowed.contains($0.id) }.map {
          ["id": $0.id, "name": $0.name]
        }
        return ["ok": true, "servers": servers]
      }
      return await MCPClient.shared.listTools(serverId: serverId)

    case "mcp_resources":
      return await MCPClient.shared.resources(
        serverId: args["server"] as? String ?? "", uri: args["uri"] as? String ?? "",
        cursor: args["cursor"] as? String ?? "")

    case "mcp_call":
      let serverId = (args["server"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let toolName = (args["tool"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let toolArgs = args["arguments"] as? [String: Any] ?? [:]
      return await MCPClient.shared.callTool(serverId: serverId, toolName: toolName, arguments: toolArgs)

    case "load_skill":
      let skillName = (args["name"] as? String ?? "").trimmingCharacters(
        in: .whitespacesAndNewlines)
      guard !skillName.isEmpty else { return ["ok": false, "error": "Skill name is required"] }
      return SkillStore.load(slugOrName: skillName)

    case "remember_fact":
      let content = (args["content"] as? String ?? "").trimmingCharacters(
        in: .whitespacesAndNewlines)
      let category = (args["category"] as? String ?? "fact")
      let shared = args["shared"] as? Bool ?? false
      let botId = (args["bot_id"] as? String ?? "shared")
      let supersede = args["supersede_id"] as? String
      let tier = (args["tier"] as? String ?? "hot")
      let source = (args["source"] as? String ?? "agent")
      return MemoryStore.shared.remember(
        scope: shared ? "shared" : (args["project"] as? Bool == true ? args["project_scope"] as? String ?? "" : botId), category: category, content: content,
        supersedeId: supersede, source: source, tier: tier)

    case "context_memories":
      let botId = (args["bot_id"] as? String ?? "shared")
      let limit = max(5, min(100, args["limit"] as? Int ?? 50))
      return MemoryStore.shared.contextPack(
        botId: botId, project: args["project_scope"] as? String, limit: limit)

    case "set_memory_tier":
      let id = (args["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let tier = (args["tier"] as? String ?? "hot")
      guard !id.isEmpty else { return ["ok": false, "error": "Memory id is required"] }
      let ok = MemoryStore.shared.setTier(
        id: id, tier: tier, scope: args["bot_id"] as? String ?? "",
        project: args["project_scope"] as? String, includeShared: true)
      return ["ok": ok, "id": id, "tier": MemoryStore.normalizeTier(tier)]

    case "recall_memory":
      let query = (args["query"] as? String ?? "")
      let botId = (args["bot_id"] as? String ?? "shared")
      let limit = max(1, min(15, args["limit"] as? Int ?? 6))
      let reinforce = args["reinforce"] as? Bool ?? true
      let project = args["project_scope"] as? String
      let rows = MemoryStore.shared.recall(
        botId: botId, query: query, project: project, limit: limit, reinforce: reinforce, relevantOnly: args["relevant_only"] as? Bool ?? false)
      var out: [String: Any] = ["ok": true, "memories": rows]
      if args["include_context"] as? Bool == true {
        let ctxLimit = max(5, min(100, args["context_limit"] as? Int ?? 50))
        let pack = MemoryStore.shared.contextPack(botId: botId, project: project, limit: ctxLimit)
        out["core"] = pack["core"] ?? []
        out["hot"] = pack["hot"] ?? []
        out["archiveCount"] = pack["archiveCount"] ?? 0
      }
      return out

    case "forget_memory":
      let id = (args["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !id.isEmpty else { return ["ok": false, "error": "Memory id is required"] }
      return ["ok": MemoryStore.shared.forget(id: id, scope:args["bot_id"] as? String ?? "",project:args["project_scope"] as? String), "id": id]

    case "open_mac":
      let target = (args["target"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !target.isEmpty else { return ["ok": false, "error": "Target is required"] }
      return await openMac(target: target)

    case "system_info":
      return ExtendedTools.systemInfo(workspace: workspace)

    case "math_eval":
      return ExtendedTools.mathEval(expression: args["expression"] as? String ?? "")

    case "read_extract":
      let path = resolvePath(args["path"] as? String ?? "", workspace: workspace)
      let maxChars = args["max_chars"] as? Int ?? 12000
      return await ExtendedTools.readExtract(path: path, maxChars: maxChars)

    case "web_discover":
      guard let raw = args["url"] as? String, let url = URL(string: raw),
        ["http", "https"].contains(url.scheme?.lowercased())
      else { return ["ok": false, "error": "Valid http/https URL is required"] }
      let mode = (args["mode"] as? String ?? "auto").lowercased()
      let ext = args["ext"] as? String ?? ""
      return await ExtendedTools.webDiscover(url: url, mode: mode, extFilter: ext)

    case "web_deep":
      let query = (args["query"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !query.isEmpty else { return ["ok": false, "error": "Query is required"] }
      let maxPages = args["max_pages"] as? Int ?? 3
      let allowed = args["allowed_domains"] as? [String] ?? []
      let blocked = args["blocked_domains"] as? [String] ?? []
      return await ExtendedTools.webDeep(
        query: query, maxPages: maxPages, allowedDomains: allowed, blockedDomains: blocked)

    case "image_search":
      let query = (args["query"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !query.isEmpty else { return ["ok": false, "error": "Query is required"] }
      let limit = args["limit"] as? Int ?? 5
      return await ExtendedTools.imageSearch(query: query, limit: limit)

    case "clipboard_read":
      return await ExtendedTools.clipboardRead()

    case "clipboard_write":
      let text = args["text"] as? String ?? ""
      return await ExtendedTools.clipboardWrite(text: text)

    case "list_windows":
      return ExtendedTools.listWindows()

    case "mac_notify":
      let title = (args["title"] as? String ?? "Dood").trimmingCharacters(in: .whitespacesAndNewlines)
      let body = (args["body"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !body.isEmpty else { return ["ok": false, "error": "Notification body is required"] }
      return await ExtendedTools.macNotify(title: title, body: body)

    case "calendar_list":
      return await ExtendedTools.calendarList(days: args["days"] as? Int ?? 7)

    case "calendar_add":
      return await ExtendedTools.calendarAdd(
        title: args["title"] as? String ?? "",
        date: args["date"] as? String ?? "",
        time: args["time"] as? String ?? "09:00",
        durationMinutes: args["duration_minutes"] as? Int ?? 60,
        calendar: args["calendar"] as? String ?? "")

    case "list_installed_apps":
      return MacAppTools.listInstalledApps(query: args["query"] as? String ?? "")

    case "reminders_list":
      return await MacAppTools.remindersList(
        includeCompleted: args["include_completed"] as? Bool ?? false,
        listName: args["list_name"] as? String ?? "")

    case "reminders_add":
      return await MacAppTools.remindersAdd(
        title: args["title"] as? String ?? "",
        listName: args["list_name"] as? String ?? "",
        dueISO: args["due_iso"] as? String ?? "",
        notes: args["notes"] as? String ?? "",
        priority: args["priority"] as? Int ?? 0)

    case "reminders_complete":
      return await MacAppTools.remindersComplete(
        target: (args["target"] as? String) ?? (args["id"] as? String) ?? (args["title"] as? String) ?? "",
        completed: args["completed"] as? Bool ?? true)

    case "notes_search":
      return await MacAppTools.notesSearch(
        query: args["query"] as? String ?? "",
        folder: args["folder"] as? String ?? "",
        limit: args["limit"] as? Int ?? 10)

    case "notes_create":
      return await MacAppTools.notesCreate(
        title: args["title"] as? String ?? "",
        body: args["body"] as? String ?? "",
        folder: args["folder"] as? String ?? "")

    case "imessage_recent":
      let url = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Messages/chat.db")
      return AppleMessages.recent(at: url, contact: args["contact"] as? String ?? "", limit: args["limit"] as? Int ?? 6)
    case "imessage_notify":
      return await AppleMessages.send(to: args["contact"] as? String ?? "", body: args["body"] as? String ?? "",
                                     name: args["author"] as? String ?? "")

    case "mail_search":
      return await MacAppTools.mailSearch(
        query: args["query"] as? String ?? "",
        mailbox: args["mailbox"] as? String ?? "inbox",
        unreadOnly: args["unread_only"] as? Bool ?? false,
        limit: args["limit"] as? Int ?? 12)

    case "mail_draft":
      let toList = (args["to"] as? [String]) ?? ((args["to"] as? String).map { [$0] } ?? [])
      let ccList = (args["cc"] as? [String]) ?? ((args["cc"] as? String).map { [$0] } ?? [])
      return await MacAppTools.mailCompose(
        to: toList,
        cc: ccList,
        subject: args["subject"] as? String ?? "",
        body: args["body"] as? String ?? "",
        sendImmediately: false)

    case "mail_send":
      let toList = (args["to"] as? [String]) ?? ((args["to"] as? String).map { [$0] } ?? [])
      let ccList = (args["cc"] as? [String]) ?? ((args["cc"] as? String).map { [$0] } ?? [])
      return await MacAppTools.mailCompose(
        to: toList,
        cc: ccList,
        subject: args["subject"] as? String ?? "",
        body: args["body"] as? String ?? "",
        sendImmediately: true)

    case "mail_organize":
      let rawIds: [String]
      if let strs = args["message_ids"] as? [String] {
        rawIds = strs
      } else if let nums = args["message_ids"] as? [Int] {
        rawIds = nums.map(String.init)
      } else {
        rawIds = []
      }
      return await MacAppTools.mailOrganize(
        action: args["action"] as? String ?? "",
        messageIds: rawIds,
        query: args["query"] as? String ?? "",
        mailbox: args["mailbox"] as? String ?? "inbox",
        targetMailbox: args["target_mailbox"] as? String ?? "")

    case "shortcuts_list":
      return await MacAppTools.shortcutsList(query: args["query"] as? String ?? "")

    case "shortcuts_run":
      return await MacAppTools.shortcutsRun(
        name: args["name"] as? String ?? "",
        input: args["input"] as? String ?? "")

    case "shortcuts_create":
      return await MacAppTools.shortcutsCreate(
        name: args["name"] as? String ?? "",
        actionType: args["action_type"] as? String ?? "",
        value: args["value"] as? String ?? "")

    case "home_control":
      return await MacAppTools.homeControl(
        action: args["action"] as? String ?? "list",
        target: args["target"] as? String ?? "",
        query: args["query"] as? String ?? "")

    case "browser":
      var botInfo: [String: Any] = [:]
      if let n = args["_bot_name"] as? String { botInfo["name"] = n }
      if let c = args["_bot_color"] as? Int { botInfo["color"] = c }
      return await BrowserTools.run(args: args, bot: botInfo)

    case "computer":
      var botInfo: [String: Any] = [:]
      if let n = args["_bot_name"] as? String { botInfo["name"] = n }
      if let c = args["_bot_color"] as? Int { botInfo["color"] = c }
      return await ComputerTools.run(args: args, bot: botInfo)

    default:
      return ["ok": false, "error": "Unknown native tool: \(name)"]
    }
  }

  static func truncateHeadTail(_ text: String, maxChars: Int) -> String {
    guard text.count > maxChars, maxChars > 80 else { return text }
    let headLen = Int(Double(maxChars) * 0.65)
    let tailLen = maxChars - headLen - 40
    let omitted = text.count - headLen - max(0, tailLen)
    let head = String(text.prefix(headLen))
    let tail = tailLen > 0 ? String(text.suffix(tailLen)) : ""
    return "\(head)\n\n... [\(omitted) chars omitted] ...\n\n\(tail)"
  }

  static func resolvePath(_ path: String, workspace: String?) -> String {
    if path.hasPrefix("/") || path.hasPrefix("~") {
      return expand(path)
    }
    if let workspace, !workspace.isEmpty {
      let base = expand(workspace)
      if path.isEmpty || path == "." { return base }
      return (base as NSString).appendingPathComponent(path)
    }
    return (path.isEmpty || path == ".") ? NSHomeDirectory() : expand(path)
  }

  private static func resolveGitCwd(_ raw: String?, workspace: String?) -> String {
    if let raw, !raw.isEmpty { return resolvePath(raw, workspace: workspace) }
    if let workspace, !workspace.isEmpty { return expand(workspace) }
    return NSHomeDirectory()
  }

  // MARK: - Web Search (DuckDuckGo HTML)

  static func normalizeDomain(_ raw: String) -> String {
    var s = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if let range = s.range(of: "://") { s = String(s[range.upperBound...]) }
    if let slash = s.firstIndex(of: "/") { s = String(s[..<slash]) }
    if s.hasPrefix("www.") { s = String(s.dropFirst(4)) }
    return s
  }

  static func filterSearchResults(
    _ results: [[String: String]],
    allowedDomains: [String],
    blockedDomains: [String],
    limit: Int
  ) -> [[String: String]] {
    let allow = allowedDomains.map(normalizeDomain).filter { !$0.isEmpty }
    let block = blockedDomains.map(normalizeDomain).filter { !$0.isEmpty }
    guard !allow.isEmpty || !block.isEmpty else { return Array(results.prefix(limit)) }
    return Array(
      results.filter { item in
        guard let host = URL(string: item["url"] ?? "")?.host.map(normalizeDomain), !host.isEmpty
        else { return false }
        if !allow.isEmpty {
          return allow.contains { host == $0 || host.hasSuffix("." + $0) }
        }
        return !block.contains { host == $0 || host.hasSuffix("." + $0) }
      }.prefix(limit))
  }

  static func webSearch(
    query: String,
    limit: Int,
    allowedDomains: [String] = [],
    blockedDomains: [String] = []
  ) async -> [String: Any] {
    let cleanAllow = allowedDomains.map(normalizeDomain).filter { !$0.isEmpty }
    var effectiveQuery = query
    if !cleanAllow.isEmpty && !query.lowercased().contains("site:") {
      let clauses = cleanAllow.prefix(3).map { "site:\($0)" }.joined(separator: " OR ")
      effectiveQuery = cleanAllow.count == 1 ? "\(query) \(clauses)" : "\(query) (\(clauses))"
    }
    var comps = URLComponents(string: "https://html.duckduckgo.com/html/")!
    comps.queryItems = [URLQueryItem(name: "q", value: effectiveQuery)]
    guard let url = comps.url else { return ["ok": false, "error": "Invalid search URL"] }
    var req = URLRequest(url: url)
    req.timeoutInterval = 15
    req.setValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
      forHTTPHeaderField: "User-Agent")
    req.setValue("fr-FR,fr;q=0.9,en;q=0.8", forHTTPHeaderField: "Accept-Language")
    do {
      let (data, response) = try await URLSession.shared.data(for: req)
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      let html = String(data: data, encoding: .utf8) ?? ""
      let rawResults = parseDuckDuckGoHTML(html, limit: max(limit * 3, 15))
      let results = filterSearchResults(
        rawResults, allowedDomains: allowedDomains, blockedDomains: blockedDomains, limit: limit)
      if results.isEmpty && cleanAllow.isEmpty {
        return await webSearchFallback(query: query, limit: limit, primaryStatus: status)
      }
      return ["ok": true, "query": query, "results": results]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func webSearchFallback(query: String, limit: Int, primaryStatus: Int) async
    -> [String: Any]
  {
    var comps = URLComponents(string: "https://api.duckduckgo.com/")!
    comps.queryItems = [
      URLQueryItem(name: "q", value: query),
      URLQueryItem(name: "format", value: "json"),
      URLQueryItem(name: "no_html", value: "1"),
    ]
    guard let url = comps.url else {
      return ["ok": false, "error": "No results (HTTP \(primaryStatus))"]
    }
    var req = URLRequest(url: url)
    req.timeoutInterval = 12
    req.setValue("Dood/0.2", forHTTPHeaderField: "User-Agent")
    do {
      let (data, _) = try await URLSession.shared.data(for: req)
      guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
        return ["ok": true, "query": query, "results": []]
      }
      var results = [[String: String]]()
      if let abstract = obj["AbstractText"] as? String, !abstract.isEmpty {
        results.append([
          "title": (obj["Heading"] as? String) ?? query,
          "url": (obj["AbstractURL"] as? String) ?? "",
          "snippet": abstract,
        ])
      }
      if let topics = obj["RelatedTopics"] as? [[String: Any]] {
        for item in topics where results.count < limit {
          if let text = item["Text"] as? String, let firstURL = item["FirstURL"] as? String {
            results.append([
              "title": String(text.prefix(80)),
              "url": firstURL,
              "snippet": text,
            ])
          }
        }
      }
      return ["ok": true, "query": query, "results": results]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  static func parseDuckDuckGoHTML(_ html: String, limit: Int) -> [[String: String]] {
    var results = [[String: String]]()
    let linkPattern = #"<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>"#
    let snipPattern = #"<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)</a>|<div[^>]+class="result__snippet"[^>]*>([\s\S]*?)</div>"#
    guard let linkRegex = try? NSRegularExpression(pattern: linkPattern, options: [.caseInsensitive]),
      let snipRegex = try? NSRegularExpression(pattern: snipPattern, options: [.caseInsensitive])
    else { return [] }

    let ns = html as NSString
    let fullRange = NSRange(location: 0, length: ns.length)
    let linkMatches = linkRegex.matches(in: html, range: fullRange)
    let snipMatches = snipRegex.matches(in: html, range: fullRange)

    for (idx, match) in linkMatches.prefix(limit).enumerated() {
      let rawHref = decodeHTML(ns.substring(with: match.range(at: 1)))
      let url = unwrapDuckDuckGoURL(rawHref)
      let title = cleanWhitespace(stripTags(decodeHTML(ns.substring(with: match.range(at: 2)))))
      var snippet = ""
      if idx < snipMatches.count {
        let sm = snipMatches[idx]
        let r1 = sm.range(at: 1)
        let r2 = sm.range(at: 2)
        let chosen = r1.location != NSNotFound ? r1 : r2
        if chosen.location != NSNotFound {
          snippet = cleanWhitespace(stripTags(decodeHTML(ns.substring(with: chosen))))
        }
      }
      if !title.isEmpty && !url.isEmpty {
        results.append(["title": title, "url": url, "snippet": snippet])
      }
    }
    return results
  }

  static func unwrapDuckDuckGoURL(_ raw: String) -> String {
    let normalized = raw.hasPrefix("//") ? "https:" + raw : raw
    guard let comps = URLComponents(string: normalized),
      let uddg = comps.queryItems?.first(where: { $0.name == "uddg" })?.value,
      !uddg.isEmpty
    else { return normalized }
    return uddg
  }

  // MARK: - Web Fetch

  static func looksLikeJSShell(_ text: String, html: String) -> Bool {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.count >= 240 { return false }
    let low = (trimmed + " " + html.prefix(4000)).lowercased()
    return low.contains("enable javascript")
      || low.contains("cloudflare")
      || low.contains("just a moment")
      || low.contains("__next_data__")
      || (trimmed.count < 80 && low.contains("<script"))
  }

  private static func fetchViaJina(url: URL) async -> String? {
    guard let jinaURL = URL(string: "https://r.jina.ai/" + url.absoluteString) else { return nil }
    var req = URLRequest(url: jinaURL, timeoutInterval: 16)
    req.setValue("Dood/0.2.0", forHTTPHeaderField: "User-Agent")
    req.setValue("text/plain", forHTTPHeaderField: "Accept")
    guard let (data, response) = try? await URLSession.shared.data(for: req),
      let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
      let text = String(data: data.prefix(200_000), encoding: .utf8),
      !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    else { return nil }
    return text
  }

  static func presentFetchedText(
    _ text: String,
    url: String,
    title: String,
    status: Int,
    maxChars: Int,
    offset: Int,
    focus: String,
    probe: Bool,
    via: String? = nil
  ) -> [String: Any] {
    let total = text.count
    if probe && !focus.isEmpty {
      let lowText = text.lowercased()
      let terms = focus.lowercased().split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init).filter { $0.count >= 2 }
      var matchRange: Range<String.Index>? = lowText.range(of: focus.lowercased())
      if matchRange == nil, let firstTerm = terms.first {
        matchRange = lowText.range(of: firstTerm)
      }
      if let r = matchRange {
        let idx = text.distance(from: text.startIndex, to: r.lowerBound)
        let start = text.index(text.startIndex, offsetBy: max(0, idx - 120))
        let end = text.index(text.startIndex, offsetBy: min(total, idx + 220))
        let quote = String(text[start..<end]).replacingOccurrences(of: "\n", with: " ")
        var res: [String: Any] = [
          "ok": true, "status": status, "url": url, "title": title,
          "probe": true, "found": true, "quote": quote, "totalChars": total,
        ]
        if let via { res["via"] = via }
        return res
      }
      var res: [String: Any] = [
        "ok": true, "status": status, "url": url, "title": title,
        "probe": true, "found": false, "totalChars": total,
      ]
      if let via { res["via"] = via }
      return res
    }

    var effectiveOffset = min(max(0, offset), total)
    if effectiveOffset == 0 && !focus.isEmpty && total > maxChars {
      if let r = text.lowercased().range(of: focus.lowercased()) {
        let pos = text.distance(from: text.startIndex, to: r.lowerBound)
        effectiveOffset = max(0, pos - 400)
      }
    }
    let startIdx = text.index(text.startIndex, offsetBy: effectiveOffset)
    let endOffset = min(total, effectiveOffset + maxChars)
    let endIdx = text.index(text.startIndex, offsetBy: endOffset)
    let body = String(text[startIdx..<endIdx])
    let hasMore = endOffset < total
    var out: [String: Any] = [
      "ok": status >= 200 && status < 400,
      "status": status,
      "url": url,
      "title": title,
      "totalChars": total,
      "offset": effectiveOffset,
      "hasMore": hasMore,
      "truncated": hasMore,
      "content": body,
    ]
    if hasMore { out["nextOffset"] = endOffset }
    if let via { out["via"] = via }
    return out
  }

  static func webFetch(
    url: URL,
    maxChars: Int,
    offset: Int = 0,
    includeLinks: Bool = false,
    focus: String = "",
    probe: Bool = false
  ) async -> [String: Any] {
    var req = URLRequest(url: url)
    req.timeoutInterval = 18
    req.setValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
      forHTTPHeaderField: "User-Agent")
    do {
      let (data, response) = try await URLSession.shared.data(for: req)
      let http = response as? HTTPURLResponse
      let status = http?.statusCode ?? 0
      let mime = (http?.mimeType ?? "text/plain").lowercased()
      let finalURL = http?.url ?? url

      // Direct PDF support via native PDFKit
      if mime.contains("pdf") || finalURL.pathExtension.lowercased() == "pdf",
        let pdf = PDFDocument(data: data)
      {
        var pages = [String]()
        for i in 0..<min(pdf.pageCount, 40) {
          if let t = pdf.page(at: i)?.string?.trimmingCharacters(in: .whitespacesAndNewlines),
            !t.isEmpty
          {
            pages.append("--- Page \(i + 1) ---\n\(t)")
          }
        }
        var out = presentFetchedText(
          pages.joined(separator: "\n\n"), url: finalURL.absoluteString,
          title: finalURL.lastPathComponent, status: status, maxChars: maxChars, offset: offset,
          focus: focus, probe: probe)
        out["format"] = "pdf"
        out["pages"] = pdf.pageCount
        return out
      }

      let prefix = data.prefix(400_000)
      let raw = String(data: prefix, encoding: .utf8)
        ?? String(data: prefix, encoding: .windowsCP1252)
        ?? String(data: prefix, encoding: .isoLatin1)
        ?? ""
      let isHTML =
        mime.contains("html")
        || raw.localizedCaseInsensitiveContains("<html")
        || raw.localizedCaseInsensitiveContains("<frameset")
      let title = isHTML ? extractTitle(raw) : ""
      var text = isHTML ? htmlToReadableText(raw) : raw
      var via: String? = nil

      // Automatic fallback via r.jina.ai on 403/429 or JS-only empty shell (unless it's a frameset with real frames)
      let disc = isHTML ? ExtendedTools.parseDiscoveryHTML(raw, baseURL: finalURL) : nil
      let hasFrames = !((disc?["frames"] as? [String]) ?? []).isEmpty
      if (status == 403 || status == 429 || (isHTML && !hasFrames && looksLikeJSShell(text, html: raw))),
        let jinaText = await fetchViaJina(url: finalURL)
      {
        text = jinaText
        via = "r.jina.ai"
      }

      var out = presentFetchedText(
        text, url: finalURL.absoluteString, title: title,
        status: via != nil ? 200 : status, maxChars: maxChars, offset: offset,
        focus: focus, probe: probe, via: via)
      if let disc {
        if let frames = disc["frames"] as? [String], !frames.isEmpty { out["frames"] = frames }
        if let downloads = disc["downloads"] as? [[String: String]], !downloads.isEmpty {
          out["downloads"] = Array(downloads.prefix(25))
        }
        if includeLinks, let links = disc["links"] as? [[String: String]], !links.isEmpty {
          out["links"] = Array(links.prefix(40))
        }
      }
      return out
    } catch {
      if let jinaText = await fetchViaJina(url: url) {
        return presentFetchedText(
          jinaText, url: url.absoluteString, title: "", status: 200, maxChars: maxChars,
          offset: offset, focus: focus, probe: probe, via: "r.jina.ai")
      }
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  static func htmlToReadableText(_ html: String) -> String {
    var text = html
    for tag in ["script", "style", "noscript", "svg", "nav", "footer"] {
      if let re = try? NSRegularExpression(
        pattern: "<\(tag)\\b[^>]*>[\\s\\S]*?</\(tag)>", options: [.caseInsensitive])
      {
        text = re.stringByReplacingMatches(
          in: text, range: NSRange(location: 0, length: (text as NSString).length),
          withTemplate: " ")
      }
    }
    if let br = try? NSRegularExpression(
      pattern: "</?(?:p|div|br|li|tr|h[1-6]|section|article|blockquote)[^>]*>",
      options: [.caseInsensitive])
    {
      text = br.stringByReplacingMatches(
        in: text, range: NSRange(location: 0, length: (text as NSString).length),
        withTemplate: "\n")
    }
    text = decodeHTML(stripTags(text))
    let lines = text.components(separatedBy: .newlines)
      .map { cleanWhitespace($0) }
      .filter { !$0.isEmpty }
    return lines.joined(separator: "\n")
  }

  static func extractTitle(_ html: String) -> String {
    guard let re = try? NSRegularExpression(
      pattern: "<title[^>]*>([\\s\\S]*?)</title>", options: [.caseInsensitive]),
      let match = re.firstMatch(in: html, range: NSRange(location: 0, length: (html as NSString).length))
    else { return "" }
    return cleanWhitespace(decodeHTML((html as NSString).substring(with: match.range(at: 1))))
  }

  private static func stripTags(_ s: String) -> String {
    guard let re = try? NSRegularExpression(pattern: "<[^>]+>") else { return s }
    return re.stringByReplacingMatches(
      in: s, range: NSRange(location: 0, length: (s as NSString).length), withTemplate: "")
  }

  private static func decodeHTML(_ s: String) -> String {
    var out = s
      .replacingOccurrences(of: "&amp;", with: "&")
      .replacingOccurrences(of: "&lt;", with: "<")
      .replacingOccurrences(of: "&gt;", with: ">")
      .replacingOccurrences(of: "&quot;", with: "\"")
      .replacingOccurrences(of: "&#39;", with: "'")
      .replacingOccurrences(of: "&apos;", with: "'")
      .replacingOccurrences(of: "&nbsp;", with: " ")
    if let re = try? NSRegularExpression(pattern: "&#(\\d+);") {
      let matches = re.matches(in: out, range: NSRange(location: 0, length: (out as NSString).length))
      for m in matches.reversed() {
        let numStr = (out as NSString).substring(with: m.range(at: 1))
        if let code = UInt32(numStr), let scalar = UnicodeScalar(code) {
          out = (out as NSString).replacingCharacters(in: m.range, with: String(scalar))
        }
      }
    }
    return out
  }

  private static func cleanWhitespace(_ s: String) -> String {
    s.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
  }

  // MARK: - Local Files & Computer Actions

  private static func expand(_ path: String) -> String {
    (path as NSString).expandingTildeInPath
  }

  private static func listFiles(path: String) -> [String: Any] {
    let full = expand(path)
    let fm = FileManager.default
    var isDir: ObjCBool = false
    guard fm.fileExists(atPath: full, isDirectory: &isDir) else {
      return ["ok": false, "error": "Path not found: \(full)"]
    }
    guard isDir.boolValue else {
      let attrs = try? fm.attributesOfItem(atPath: full)
      let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
      return ["ok": true, "path": full, "entries": [["name": (full as NSString).lastPathComponent, "type": "file", "size": size]]]
    }
    do {
      let names = try fm.contentsOfDirectory(atPath: full).sorted().prefix(120)
      let entries: [[String: Any]] = names.map { name in
        let child = (full as NSString).appendingPathComponent(name)
        var d: ObjCBool = false
        fm.fileExists(atPath: child, isDirectory: &d)
        let attrs = try? fm.attributesOfItem(atPath: child)
        let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
        return ["name": name, "type": d.boolValue ? "dir" : "file", "size": size]
      }
      return ["ok": true, "path": full, "entries": entries]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func readFile(path: String, startLine: Int, endLine: Int?) -> [String: Any] {
    let full = expand(path)
    guard FileManager.default.fileExists(atPath: full) else {
      return ["ok": false, "error": "File not found: \(full)"]
    }
    do {
      let data = try Data(contentsOf: URL(fileURLWithPath: full))
      guard let text = String(data: data.prefix(200_000), encoding: .utf8) else {
        return ["ok": false, "error": "File is binary or non-UTF8 (\(data.count) bytes)"]
      }
      let lines = text.components(separatedBy: .newlines)
      let from = max(1, min(startLine, max(1, lines.count)))
      let to = min(lines.count, endLine ?? min(lines.count, from + 199))
      let slice = lines[(from - 1)..<to].enumerated().map { "\(from + $0.offset): \($0.element)" }
        .joined(separator: "\n")
      return [
        "ok": true,
        "path": full,
        "totalLines": lines.count,
        "startLine": from,
        "endLine": to,
        "content": String(slice.prefix(14_000)),
      ]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func searchFiles(root: String, query: String) -> [String: Any] {
    let full = expand(root)
    let fm = FileManager.default
    guard let enumerator = fm.enumerator(
      at: URL(fileURLWithPath: full),
      includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey],
      options: [.skipsHiddenFiles, .skipsPackageDescendants])
    else {
      return ["ok": false, "error": "Cannot access path: \(full)"]
    }
    let skipDirs: Set<String> = ["node_modules", ".build", ".git", "target", "dist", ".venv"]
    var hits = [[String: Any]]()
    var scanned = 0
    while let url = enumerator.nextObject() as? URL {
      if (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) != false || skipDirs.contains(url.lastPathComponent) {
        enumerator.skipDescendants()
        continue
      }
      scanned += 1
      if scanned > 2500 || hits.count >= 25 { break }
      let pathStr = url.path
      if url.lastPathComponent.localizedCaseInsensitiveContains(query) {
        hits.append(["path": pathStr, "match": "filename"])
        continue
      }
      let vals = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
      guard vals?.isRegularFile == true, (vals?.fileSize ?? 0) < 120_000 else { continue }
      if let content = try? String(contentsOf: url, encoding: .utf8),
        let range = content.range(of: query, options: .caseInsensitive)
      {
        let lineNum = content[..<range.lowerBound].filter { $0 == "\n" }.count + 1
        let lineStart = content[..<range.lowerBound].lastIndex(of: "\n").map { content.index(after: $0) }
          ?? content.startIndex
        let lineEnd = content[range.upperBound...].firstIndex(of: "\n") ?? content.endIndex
        let excerpt = String(content[lineStart..<lineEnd].prefix(160))
        hits.append(["path": pathStr, "line": lineNum, "excerpt": excerpt])
      }
    }
    return ["ok": true, "root": full, "query": query, "hits": hits]
  }

  private static func editFile(
    path: String, target: String, replacement: String, replaceAll: Bool
  ) -> [String: Any] {
    let full = expand(path)
    guard FileManager.default.fileExists(atPath: full) else {
      return ["ok": false, "error": "File not found: \(full)"]
    }
    do {
      let current = try String(contentsOfFile: full, encoding: .utf8)
      guard current.contains(target) else {
        return [
          "ok": false,
          "error": "Target snippet not found in \(full). Read the file first and copy exact text.",
        ]
      }
      let occurrences = current.components(separatedBy: target).count - 1
      if occurrences > 1 && !replaceAll {
        return [
          "ok": false,
          "error":
            "Target matched \(occurrences) times in \(full). Provide more surrounding context or set replace_all: true.",
        ]
      }
      let updated: String
      if replaceAll {
        updated = current.replacingOccurrences(of: target, with: replacement)
      } else if let range = current.range(of: target) {
        updated = current.replacingCharacters(in: range, with: replacement)
      } else {
        updated = current
      }
      let checkpointId = try CheckpointStore.shared.commit(url: URL(fileURLWithPath: full), expected: Data(current.utf8), replacement: Data(updated.utf8))
      var result: [String:Any] = ["ok":true,"path":full,"replacements":replaceAll ? occurrences : 1,"checkpointId":checkpointId]
      if let delta = LineDelta.count(Data(current.utf8),Data(updated.utf8)) {
        result["addedLines"] = delta.added
        result["removedLines"] = delta.removed
      }
      return result
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func writeFile(path: String, content: String) -> [String: Any] {
    let full = expand(path)
    let url = URL(fileURLWithPath: full)
    do {
      let data = Data(content.utf8)
      let change = try CheckpointStore.shared.write(url:url,replacement:data)
      var result: [String:Any] = ["ok":true,"path":full,"bytes":data.count,"checkpointId":change.id]
      if let delta = LineDelta.count(change.before,data) {
        result["addedLines"] = delta.added
        result["removedLines"] = delta.removed
      }
      return result
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func isWorkspaceDirty(cwd: String) async -> Bool {
    let status = await runGit(["status", "--porcelain"], cwd: cwd)
    let raw = status["stdout"] as? String ?? ""
    let lines = raw.split(separator: "\n").map(String.init).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
    if lines.isEmpty { return false }
    let wtList = await runGit(["worktree", "list", "--porcelain"], cwd: cwd)
    let root = URL(fileURLWithPath: cwd).resolvingSymlinksInPath().standardizedFileURL.path
    let wtRelPaths: [String] = (wtList["stdout"] as? String ?? "")
      .split(separator: "\n")
      .compactMap { line -> String? in
        guard line.hasPrefix("worktree ") else { return nil }
        let full = URL(fileURLWithPath: String(line.dropFirst(9))).resolvingSymlinksInPath().standardizedFileURL.path
        guard full != root, full.hasPrefix(root + "/") else { return nil }
        return String(full.dropFirst(root.count + 1))
      }
    return lines.contains { line in
      guard line.hasPrefix("?? ") else { return true }
      let entry = String(line.dropFirst(3)).trimmingCharacters(in: CharacterSet(charactersIn: "/\""))
      return !wtRelPaths.contains { $0 == entry || $0.hasPrefix(entry + "/") }
    }
  }

  private static func runGit(_ arguments: [String], cwd: String) async -> [String: Any] {
    await withCheckedContinuation { continuation in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/git")
        proc.arguments = arguments
        if FileManager.default.fileExists(atPath: cwd) {
          proc.currentDirectoryURL = URL(fileURLWithPath: cwd)
        }
        let outPipe = Pipe()
        let errPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = errPipe
        do {
          try proc.run()
          let outData = outPipe.fileHandleForReading.readDataToEndOfFile()
          let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
          proc.waitUntilExit()
          let stdout = truncateHeadTail(String(data: outData, encoding: .utf8) ?? "", maxChars: 7500)
          let stderr = truncateHeadTail(String(data: errData, encoding: .utf8) ?? "", maxChars: 2500)
          continuation.resume(returning: [
            "ok": proc.terminationStatus == 0,
            "cwd": cwd,
            "exitCode": Int(proc.terminationStatus),
            "stdout": stdout,
            "stderr": stderr,
          ])
        } catch {
          continuation.resume(returning: ["ok": false, "error": error.localizedDescription])
        }
      }
    }
  }

  private static func escapeSeatbelt(_ path: String) -> String {
    path.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
  }

  static func buildSandboxProfile(workspace: String, allowNetwork: Bool) -> String {
    let resolvedWS = URL(fileURLWithPath: workspace).resolvingSymlinksInPath().standardizedFileURL.path
    let home = URL(fileURLWithPath: NSHomeDirectory()).resolvingSymlinksInPath().standardizedFileURL.path
    let tmp = URL(fileURLWithPath: NSTemporaryDirectory()).resolvingSymlinksInPath().standardizedFileURL.path
    let h = escapeSeatbelt(home)
    let w = escapeSeatbelt(resolvedWS)
    var rules = [
      "(version 1)",
      "(allow default)",
      "(deny file-write*)",
      "(allow file-write* (subpath \"\(w)\") (subpath \"\(escapeSeatbelt(tmp))\") (subpath \"/tmp\") (subpath \"/private/tmp\") (subpath \"/var/folders\") (subpath \"/private/var/folders\") (literal \"/dev/null\") (literal \"/dev/tty\"))",
      "(deny file-read-data (subpath \"\(h)/Desktop\") (subpath \"\(h)/Documents\") (subpath \"\(h)/Downloads\") (subpath \"\(h)/Pictures\") (subpath \"\(h)/Movies\") (subpath \"\(h)/Music\") (subpath \"\(h)/Library/Application Support/Doodarium\"))",
      "(deny file-read* (subpath \"\(h)/.ssh\") (subpath \"\(h)/.aws\") (subpath \"\(h)/Library/Keychains\"))",
      "(allow file-read-data (subpath \"\(w)\"))",
    ]
    if !allowNetwork {
      rules.append("(deny network*)")
    }
    return rules.joined(separator: "\n")
  }

  static func terminateTree(pid: Int32) {
    guard pid > 0 else { return }
    let killer = Process()
    killer.executableURL = URL(fileURLWithPath: "/usr/bin/pkill")
    killer.arguments = ["-TERM", "-P", String(pid)]
    killer.standardOutput = FileHandle.nullDevice
    killer.standardError = FileHandle.nullDevice
    try? killer.run()
    killer.waitUntilExit()
    _ = Darwin.kill(pid, SIGTERM)
    usleep(80_000)
    let hard = Process()
    hard.executableURL = URL(fileURLWithPath: "/usr/bin/pkill")
    hard.arguments = ["-KILL", "-P", String(pid)]
    hard.standardOutput = FileHandle.nullDevice
    hard.standardError = FileHandle.nullDevice
    try? hard.run()
    hard.waitUntilExit()
    _ = Darwin.kill(pid, SIGKILL)
  }

  private static func readBounded(_ handle: FileHandle, maxBytes: Int) -> Data {
    var collected = Data()
    while true {
      let chunk = handle.availableData
      if chunk.isEmpty { break }
      if collected.count < maxBytes {
        let remain = maxBytes - collected.count
        collected.append(chunk.prefix(remain))
      }
    }
    return collected
  }

  private static func runShell(
    command: String,
    cwd: String?,
    workspace: String? = nil,
    timeoutSeconds: Int = 30,
    allowNetwork: Bool = true
  ) async -> [String: Any] {
    await withCheckedContinuation { continuation in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        let sandboxPath = "/usr/bin/sandbox-exec"
        let useSandbox =
          workspace != nil && FileManager.default.isExecutableFile(atPath: sandboxPath)
        if useSandbox, let ws = workspace {
          proc.executableURL = URL(fileURLWithPath: sandboxPath)
          proc.arguments = [
            "-p", buildSandboxProfile(workspace: ws, allowNetwork: allowNetwork),
            "/bin/zsh", "-f", "-c", command,
          ]
        } else {
          proc.executableURL = URL(fileURLWithPath: "/bin/zsh")
          proc.arguments = ["-f", "-c", command]
        }
        proc.environment = [
          "PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
          "HOME": NSHomeDirectory(),
          "LANG": "en_US.UTF-8",
          "TMPDIR": NSTemporaryDirectory(),
        ]
        if let cwd, !cwd.isEmpty {
          let dir = expand(cwd)
          if FileManager.default.fileExists(atPath: dir) {
            proc.currentDirectoryURL = URL(fileURLWithPath: dir)
          }
        }
        let outPipe = Pipe()
        let errPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = errPipe

        var timedOut = false
        let timer = DispatchSource.makeTimerSource(queue: DispatchQueue.global(qos: .utility))
        timer.schedule(deadline: .now() + .seconds(timeoutSeconds))
        timer.setEventHandler {
          if proc.isRunning {
            timedOut = true
            terminateTree(pid: proc.processIdentifier)
          }
        }
        timer.resume()

        do {
          try proc.run()
          let group = DispatchGroup()
          var outData = Data()
          var errData = Data()
          group.enter()
          DispatchQueue.global(qos: .userInitiated).async {
            outData = readBounded(outPipe.fileHandleForReading, maxBytes: 262_144)
            group.leave()
          }
          group.enter()
          DispatchQueue.global(qos: .userInitiated).async {
            errData = readBounded(errPipe.fileHandleForReading, maxBytes: 65_536)
            group.leave()
          }
          proc.waitUntilExit()
          timer.cancel()
          group.wait()
          let stdout = truncateHeadTail(
            String(data: outData.prefix(48_000), encoding: .utf8) ?? "", maxChars: 8000)
          let stderr = truncateHeadTail(
            String(data: errData.prefix(16_000), encoding: .utf8) ?? "", maxChars: 3000)
          continuation.resume(returning: [
            "ok": !timedOut && proc.terminationStatus == 0,
            "exitCode": Int(proc.terminationStatus),
            "timedOut": timedOut,
            "sandboxed": useSandbox,
            "stdout": stdout,
            "stderr": stderr,
          ])
        } catch {
          timer.cancel()
          continuation.resume(returning: ["ok": false, "error": error.localizedDescription])
        }
      }
    }
  }

  private static func openMac(target: String) async -> [String: Any] {
    await MainActor.run {
      if let url = URL(string: target), ["http", "https", "mailto"].contains(url.scheme?.lowercased())
      {
        let ok = NSWorkspace.shared.open(url)
        return ["ok": ok, "target": url.absoluteString]
      }
      let expanded = expand(target)
      if FileManager.default.fileExists(atPath: expanded) {
        let ok = NSWorkspace.shared.open(URL(fileURLWithPath: expanded))
        return ["ok": ok, "target": expanded]
      }
      if let appURL = NSWorkspace.shared.urlForApplication(withBundleIdentifier: target)
        ?? URL(fileURLWithPath: "/Applications/\(target).app") as URL?,
        FileManager.default.fileExists(atPath: appURL.path)
      {
        let ok = NSWorkspace.shared.open(appURL)
        return ["ok": ok, "target": appURL.path]
      }
      return ["ok": false, "error": "Could not open target: \(target)"]
    }
  }
}
