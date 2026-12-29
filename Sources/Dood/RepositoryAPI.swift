import AppKit

// The command runner never receives a token, a custom endpoint or raw CLI flags.
struct RepositoryAPI {
  let repo: String
  let action: String
  let number: Int
  let path: String
  let method: String
  let fields: [String:String]
  let query: String
  static let actions = ["identity", "repository", "list", "view", "pull", "comments", "issue", "comment", "update", "open_pr", "merge"]

  init?(_ args: [String:Any]) {
    if args["action"] as? String == "identity" {
      repo = ""
      action = "identity"
      path = "user"
      method = "GET"
      fields = [:]
      query = "{login}"
      number = 0
      return
    }
    guard let repo = args["repo"] as? String,
      repo.range(of: #"^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_.-]{1,100}\z"#, options:.regularExpression) != nil,
      ![".",".."].contains(String(repo.split(separator:"/").last ?? "")),
      let action = args["action"] as? String, Self.actions.contains(action) else { return nil }
    self.repo = repo
    self.action = action
    number = args["number"] as? Int ?? 0
    if !["repository","list","issue","open_pr"].contains(action) && number <= 0 { return nil }
    let root = "repos/\(repo)"
    let issue = "\(root)/issues/\(number)"
    let pull = "\(root)/pulls/\(number)"
    var data = [String:String]()
    let summary = "{number,title,state,updated_at,comments,html_url,pr:(.pull_request != null)}"
    var filter = "{number,html_url,state}"
    switch action {
    case "repository":
      method = "GET"
      path = root
      filter = "{full_name,private,default_branch,open_issues_count,read:.permissions.pull,write:.permissions.push}"
    case "list":
      method = "GET"
      path = "\(root)/issues?state=all&sort=updated&direction=desc&per_page=30"
      filter = "map(\(summary))"
    case "view", "pull":
      method = "GET"
      path = action == "pull" ? pull : issue
      filter = "{number,html_url,title,state,body:((.body//\"\")[0:8000]),base:.base.ref,head:.head.ref,sha:.head.sha,merged,mergeable,comments,updated_at}"
    case "comments":
      method = "GET"
      path = "\(issue)/comments?per_page=20"
      filter = "map({html_url,user:.user.login,body:((.body//\"\")[0:1500]),updated_at})"
    case "merge":
      guard let sha = args["sha"] as? String,
        sha.range(of:#"^[a-f0-9]{40}\z"#,options:.regularExpression) != nil else { return nil }
      method = "PUT"
      path = pull + "/merge"
      data = ["sha":sha, "merge_method":"merge"]
      filter = "{merged,sha,message}"
    default:
      method = action == "update" ? "PATCH" : "POST"
      path = action == "issue" ? root + "/issues" : action == "open_pr" ? root + "/pulls" :
        action == "comment" ? issue + "/comments" : issue
      for key in ["title","body","head","base","state"] {
        guard let value = args[key] as? String, !value.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else { continue }
        guard value.utf8.count <= (key == "body" ? 32000 : 256) else { return nil }
        if key == "body" || (key == "title" && action != "comment") ||
          (key == "state" && action == "update" && ["open","closed"].contains(value)) ||
          (action == "open_pr" && ["head","base"].contains(key)) { data[key] = value }
      }
      guard !data.isEmpty else { return nil }
      if ["issue","open_pr"].contains(action) && data["title"] == nil { return nil }
      if action == "open_pr" && (data["base"] == nil || data["head"] == nil) { return nil }
    }
    query = filter
    fields = data
  }

  private func fetch() async -> [String:Any] {
    await Task.detached(priority:.utility) {
      let process = Process()
      guard let binary = ["/opt/homebrew/bin/gh","/usr/local/bin/gh"].first(where: {
        FileManager.default.isExecutableFile(atPath:$0)
      }) else { return ["ok":false,"error":"githubMissing"] }
      process.executableURL = URL(fileURLWithPath:binary)
      process.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
      process.environment = ["HOME":NSHomeDirectory(),"PATH":"/usr/bin:/bin","GH_PROMPT_DISABLED":"1",
        "GH_NO_UPDATE_NOTIFIER":"1","GH_HOST":"github.com","GH_PAGER":"cat"]
      process.arguments = ["api","--include","--hostname","github.com","--method",method,path,"--jq",query] +
        (fields.isEmpty ? [] : ["--input","-"])
      let output = Pipe()
      let input = Pipe()
      process.standardOutput = output
      process.standardError = FileHandle.nullDevice
      process.standardInput = fields.isEmpty ? FileHandle.nullDevice : input.fileHandleForReading
      do {
        try process.run()
        let timeout = DispatchWorkItem { if process.isRunning { process.terminate() } }
        DispatchQueue.global().asyncAfter(deadline:.now()+20,execute:timeout)
        defer { timeout.cancel() }
        if !fields.isEmpty {
          defer { try? input.fileHandleForWriting.close() }
          try input.fileHandleForWriting.write(contentsOf:JSONSerialization.data(withJSONObject:fields))
        }
        let bytes = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return Self.response(bytes, success:process.terminationStatus == 0, merge:action == "merge")
      } catch { return ["ok":false,"error":"githubUnavailable"] }
    }.value
  }

  // Discard response headers and error bodies. Neither belongs in a model request.
  static func response(_ bytes:Data, success:Bool, merge:Bool = false) -> [String:Any] {
    guard bytes.count <= 524288, let end = bytes.range(of:Data("\r\n\r\n".utf8)) ?? bytes.range(of:Data("\n\n".utf8)),
      let code = String(decoding:bytes[..<end.lowerBound].prefix(80),as:UTF8.self).split(separator:" ").dropFirst().first,
      let status = Int(code) else { return ["ok":false,"error":"githubUnavailable"] }
    guard success, (200...299).contains(status),
      let value = try? JSONSerialization.jsonObject(with:bytes[end.upperBound...]) else {
      let reason = [401:"githubAuth",403:"githubForbidden",404:"githubNotFound",409:"githubChanged",
                    422:"githubInvalid",429:"githubLimit"][status] ?? "githubUnavailable"
      return ["ok":false,"error":reason,"status":status]
    }
    if merge, (value as? [String:Any])?["merged"] as? Bool != true {
      return ["ok":false,"error":"githubChanged"]
    }
    return ["ok":true,"data":value]
  }

  func read() async -> [String:Any] {
    guard method == "GET" else { return ["ok":false,"error":"toolScopeDenied"] }
    var result = await fetch()
    guard result["status"] as? Int == 404, !repo.isEmpty,
      let identity = RepositoryAPI(["action":"identity"]),
      let who = await identity.fetch()["data"] as? [String:Any],
      let login = who["login"] as? String else { return result }
    result["authenticatedAs"] = login
    let parts = repo.split(separator:"/")
    guard parts.count == 2, parts[0].lowercased() != login.lowercased(),
      let candidate = RepositoryAPI(["action":"repository","repo":"\(login)/\(parts[1])"]),
      let metadata = await candidate.fetch()["data"] as? [String:Any],
      let verified = metadata["full_name"] as? String else { return result }
    result["verifiedAlternative"] = verified
    result["alternativePrivate"] = metadata["private"]
    return result
  }

  static func blockedShell(_ command:String) -> Bool {
    let pattern = #"(?i)(?:^|[\s;/|&()`])gh\s+(?:auth|api|issue|pr|repo|search)\b|--insecure-storage|\.config/gh/hosts\.yml|git\s+credential\s+fill|security\s+find-(?:generic|internet)-password\b"#
    return command.range(of:pattern,options:.regularExpression) != nil
  }

  static func list(_ repo: String) async -> [[String:Any]]? {
    guard let req = RepositoryAPI(["action":"list","repo":repo]) else { return nil }
    return await req.fetch()["data"] as? [[String:Any]]
  }

  @MainActor
  static var approvals: [String] {
    get { UserDefaults.standard.stringArray(forKey:"repositoryApprovalsV1") ?? [] }
    set { UserDefaults.standard.set(newValue, forKey:"repositoryApprovalsV1") }
  }
  func permission(_ id:String) -> String {
    [id,repo.lowercased(),action == "merge" ? "merge" : "write"].joined(separator:"|")
  }

  @MainActor
  func perform(botID:String, botName:String, locale: [String:String], access: () -> String) async -> [String:Any] {
    let denied: [String:Any] = ["ok":false,"error":"toolScopeDenied"]
    guard ["read","write"].contains(access()) else { return denied }
    if method == "GET" { return await read() }
    guard access() == "write" else { return denied }
    var branch = ""
    if action == "merge" {
      guard let check = RepositoryAPI(["action":"pull","repo":repo,"number":number]),
        let data = await check.fetch()["data"] as? [String:Any], let base = data["base"] as? String,
        data["sha"] as? String == fields["sha"], data["state"] as? String == "open" else {
        return ["ok":false,"error":"githubChanged"]
      }
      branch = "\n→ \(base)  ·  \(fields["sha"] ?? "")"
    }
    let key = permission(botID)
    if Self.approvals.contains(key), access() == "write" { return await fetch() }
    let alert = NSAlert()
    alert.showsSuppressionButton = true
    alert.suppressionButton?.title = locale[action == "merge" ? "ghTrustMerge" : "ghTrustWrite"]!
    alert.messageText = locale["gh_"+action]!
    alert.informativeText = botName + " · " + repo + (number > 0 ? " #\(number)" : "") + branch
    let scroll = NSScrollView(frame:NSRect(x:0,y:0,width:420,height:160))
    let text = NSTextView(frame:scroll.bounds)
    text.isEditable = false
    text.autoresizingMask = .width
    text.isVerticallyResizable = true
    text.textContainer?.widthTracksTextView = true
    text.string = fields.keys.sorted().map { "\u{2068}\($0)\u{2069}\n\(fields[$0]!)" }.joined(separator:"\n\n")
    scroll.documentView = text
    scroll.hasVerticalScroller = true
    alert.accessoryView = scroll
    alert.addButton(withTitle:locale["cancel"]!)
    alert.addButton(withTitle:locale["gh_"+action]!)
    guard alert.runModal() == .alertSecondButtonReturn, access() == "write" else { return denied }
    if alert.suppressionButton?.state == .on {
      Self.approvals = Array(Set(Self.approvals + [key])).sorted()
    }
    return await fetch()
  }
}
