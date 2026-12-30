import AppKit
import Foundation

// The command runner never receives a token, a custom endpoint or raw CLI flags.
struct RepositoryAPI {
  let repo: String
  let action: String
  let number: Int
  let path: String
  let method: String
  let fields: [String: String]
  let query: String
  let branch: String
  let remoteBranch: String
  let fromBranch: String
  let filePath: String
  let fileContent: String
  let commitMessage: String
  let fileSha: String
  let cwd: String

  static let readActions: Set<String> = [
    "identity", "repository", "list", "view", "pull", "comments", "list_branches", "get_file",
  ]
  static let actions = [
    "identity", "repository", "list", "view", "pull", "comments",
    "list_branches", "get_file",
    "issue", "comment", "update", "open_pr", "merge",
    "create_branch", "put_file", "push_branch",
  ]

  static func isValidRepo(_ repo: String) -> Bool {
    guard
      repo.range(
        of: #"^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_.-]{1,100}\z"#,
        options: .regularExpression) != nil
    else { return false }
    let tail = String(repo.split(separator: "/").last ?? "")
    return ![".", ".."].contains(tail)
  }

  static func isValidBranchName(_ name: String) -> Bool {
    guard !name.isEmpty, name.count <= 120 else { return false }
    guard
      name.range(of: #"^[A-Za-z0-9._/-]+\z"#, options: .regularExpression) != nil
    else { return false }
    if name.hasPrefix("-") || name.hasPrefix("/") || name.hasPrefix(".")
      || name.hasSuffix("/") || name.hasSuffix(".") || name.hasSuffix(".lock")
      || name.contains("..") || name.contains("//") || name.contains("@{")
    {
      return false
    }
    return true
  }

  static func isValidRepoPath(_ filePath: String) -> Bool {
    guard !filePath.isEmpty, filePath.utf8.count <= 300 else { return false }
    if filePath.hasPrefix("/") || filePath.hasSuffix("/") || filePath.contains("\0")
      || filePath.contains("?") || filePath.contains("#") || filePath.contains("%")
      || filePath.contains("\\")
    {
      return false
    }
    let parts = filePath.split(separator: "/", omittingEmptySubsequences: false)
    if parts.isEmpty { return false }
    for part in parts {
      if part.isEmpty || part == "." || part == ".." { return false }
    }
    return true
  }

  static func encodeRepoPath(_ filePath: String) -> String {
    var allowed = CharacterSet.urlPathAllowed
    allowed.remove(charactersIn: "/?#%")
    return filePath.split(separator: "/").map { seg in
      String(seg).addingPercentEncoding(withAllowedCharacters: allowed) ?? String(seg)
    }.joined(separator: "/")
  }

  static func encodeQueryValue(_ value: String) -> String {
    var allowed = CharacterSet.urlQueryAllowed
    allowed.remove(charactersIn: "&=?#+")
    return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
  }

  static func isProtectedBranch(_ branch: String, defaultBranch: String? = nil) -> Bool {
    let lower = branch.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if lower.isEmpty { return true }
    if lower == "main" || lower == "master" { return true }
    if let def = defaultBranch?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
      !def.isEmpty, lower == def
    {
      return true
    }
    return false
  }

  static func validApprovalKey(_ key: String) -> Bool {
    let parts = key.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
    guard parts.count == 3 else { return false }
    let botId = parts[0]
    let repoName = parts[1]
    let level = parts[2]
    guard !botId.isEmpty, !botId.contains(where: { $0.isWhitespace }) else { return false }
    guard isValidRepo(repoName) else { return false }
    return ["write", "push_main", "merge"].contains(level)
  }

  init?(_ args: [String: Any]) {
    if args["action"] as? String == "identity" {
      repo = ""
      action = "identity"
      path = "user"
      method = "GET"
      fields = [:]
      query = "{login}"
      number = 0
      branch = ""
      remoteBranch = ""
      fromBranch = ""
      filePath = ""
      fileContent = ""
      commitMessage = ""
      fileSha = ""
      cwd = ""
      return
    }
    guard let repo = args["repo"] as? String,
      Self.isValidRepo(repo),
      let action = args["action"] as? String, Self.actions.contains(action)
    else { return nil }
    self.repo = repo
    self.action = action
    number = args["number"] as? Int ?? 0
    let noNumberActions: Set<String> = [
      "repository", "list", "list_branches", "get_file",
      "issue", "open_pr", "create_branch", "put_file", "push_branch",
    ]
    if !noNumberActions.contains(action) && number <= 0 { return nil }

    let root = "repos/\(repo)"
    let issue = "\(root)/issues/\(number)"
    let pull = "\(root)/pulls/\(number)"
    var data = [String: String]()
    let summary = "{number,title,state,updated_at,comments,html_url,pr:(.pull_request != null)}"
    var filter = "{number,html_url,state}"
    var localBranch = ""
    var targetRemote = ""
    var baseBranch = ""
    var repoFilePath = ""
    var content = ""
    var message = ""
    var shaValue = ""
    var workingDir = ""

    switch action {
    case "repository":
      method = "GET"
      path = root
      filter = "{full_name,private,default_branch,open_issues_count,read:.permissions.pull,write:.permissions.push}"
    case "list":
      method = "GET"
      path = "\(root)/issues?state=all&sort=updated&direction=desc&per_page=30"
      filter = "map(\(summary))"
    case "list_branches":
      method = "GET"
      path = "\(root)/branches?per_page=50"
      filter = "map({name,sha:.commit.sha,protected})"
    case "get_file":
      guard let rawPath = args["path"] as? String else { return nil }
      let cleanPath = rawPath.trimmingCharacters(in: .whitespacesAndNewlines)
      guard Self.isValidRepoPath(cleanPath) else { return nil }
      repoFilePath = cleanPath
      if let rawBranch = args["branch"] as? String,
        !rawBranch.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      {
        let cleanBranch = rawBranch.trimmingCharacters(in: .whitespacesAndNewlines)
        guard Self.isValidBranchName(cleanBranch) else { return nil }
        localBranch = cleanBranch
      }
      method = "GET"
      let encoded = Self.encodeRepoPath(cleanPath)
      path =
        "\(root)/contents/\(encoded)"
        + (localBranch.isEmpty ? "" : "?ref=\(Self.encodeQueryValue(localBranch))")
      filter = "{path,sha,size,encoding,content:((.content//\"\")[0:65000]),html_url}"
    case "view", "pull":
      method = "GET"
      path = action == "pull" ? pull : issue
      filter =
        "{number,html_url,title,state,body:((.body//\"\")[0:8000]),base:.base.ref,head:.head.ref,sha:.head.sha,merged,mergeable,comments,updated_at}"
    case "comments":
      method = "GET"
      path = "\(issue)/comments?per_page=20"
      filter = "map({html_url,user:.user.login,body:((.body//\"\")[0:1500]),updated_at})"
    case "merge":
      guard let sha = args["sha"] as? String,
        sha.range(of: #"^[a-f0-9]{40}\z"#, options: .regularExpression) != nil
      else { return nil }
      method = "PUT"
      path = pull + "/merge"
      data = ["sha": sha, "merge_method": "merge"]
      filter = "{merged,sha,message}"
    case "create_branch":
      guard let rawBranch = args["branch"] as? String else { return nil }
      let cleanBranch = rawBranch.trimmingCharacters(in: .whitespacesAndNewlines)
      guard Self.isValidBranchName(cleanBranch) else { return nil }
      localBranch = cleanBranch
      if let rawFrom = (args["from_branch"] as? String) ?? (args["base"] as? String) {
        let cleanFrom = rawFrom.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanFrom.isEmpty {
          guard Self.isValidBranchName(cleanFrom) else { return nil }
          baseBranch = cleanFrom
        }
      }
      method = "POST"
      path = "\(root)/git/refs"
      data = ["branch": cleanBranch]
      if !baseBranch.isEmpty { data["from_branch"] = baseBranch }
      filter = "{ref,sha:.object.sha}"
    case "put_file":
      guard let rawPath = args["path"] as? String else { return nil }
      let cleanPath = rawPath.trimmingCharacters(in: .whitespacesAndNewlines)
      guard Self.isValidRepoPath(cleanPath) else { return nil }
      guard let rawContent = args["content"] as? String, rawContent.utf8.count <= 262_144 else {
        return nil
      }
      let rawMsg = ((args["message"] as? String) ?? (args["title"] as? String) ?? "")
        .trimmingCharacters(in: .whitespacesAndNewlines)
      guard !rawMsg.isEmpty, rawMsg.utf8.count <= 256 else { return nil }
      if let rawBranch = args["branch"] as? String {
        let cleanBranch = rawBranch.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanBranch.isEmpty {
          guard Self.isValidBranchName(cleanBranch) else { return nil }
          localBranch = cleanBranch
        }
      }
      if let rawSha = args["sha"] as? String {
        let cleanSha = rawSha.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanSha.isEmpty {
          guard cleanSha.range(of: #"^[a-f0-9]{40}\z"#, options: .regularExpression) != nil else {
            return nil
          }
          shaValue = cleanSha
        }
      }
      repoFilePath = cleanPath
      content = rawContent
      message = rawMsg
      method = "PUT"
      path = "\(root)/contents/\(Self.encodeRepoPath(cleanPath))"
      data = ["path": cleanPath, "message": rawMsg]
      if !localBranch.isEmpty { data["branch"] = localBranch }
      if !shaValue.isEmpty { data["sha"] = shaValue }
      filter = "{path:.content.path,sha:.content.sha,html_url:.content.html_url,commit:.commit.sha}"
    case "push_branch":
      if let rawBranch = args["branch"] as? String {
        let cleanBranch = rawBranch.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanBranch.isEmpty {
          guard Self.isValidBranchName(cleanBranch) else { return nil }
          localBranch = cleanBranch
        }
      }
      if let rawRemote = (args["remote_branch"] as? String) ?? (args["remote"] as? String) {
        let cleanRemote = rawRemote.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanRemote.isEmpty {
          guard Self.isValidBranchName(cleanRemote) else { return nil }
          targetRemote = cleanRemote
        }
      }
      if let rawCwd = args["cwd"] as? String {
        let cleanCwd = rawCwd.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanCwd.isEmpty {
          guard !cleanCwd.contains("\0"), !cleanCwd.hasPrefix("~"),
            !cleanCwd.split(separator: "/").contains("..")
          else { return nil }
          workingDir = cleanCwd
        }
      }
      method = "POST"
      path = "\(root)/git/push"
      if !localBranch.isEmpty { data["branch"] = localBranch }
      if !targetRemote.isEmpty { data["remote_branch"] = targetRemote }
      if !workingDir.isEmpty { data["cwd"] = workingDir }
      filter = "{}"
    default:
      method = action == "update" ? "PATCH" : "POST"
      path =
        action == "issue"
        ? root + "/issues"
        : action == "open_pr"
          ? root + "/pulls"
          : action == "comment" ? issue + "/comments" : issue
      for key in ["title", "body", "head", "base", "state"] {
        guard let value = args[key] as? String,
          !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        else { continue }
        guard value.utf8.count <= (key == "body" ? 32000 : 256) else { return nil }
        if key == "body" || (key == "title" && action != "comment")
          || (key == "state" && action == "update" && ["open", "closed"].contains(value))
          || (action == "open_pr" && ["head", "base"].contains(key))
        {
          data[key] = value
        }
      }
      guard !data.isEmpty else { return nil }
      if ["issue", "open_pr"].contains(action) && data["title"] == nil { return nil }
      if action == "open_pr" && (data["base"] == nil || data["head"] == nil) { return nil }
    }
    query = filter
    fields = data
    branch = localBranch
    remoteBranch = targetRemote
    fromBranch = baseBranch
    filePath = repoFilePath
    fileContent = content
    commitMessage = message
    fileSha = shaValue
    cwd = workingDir
  }

  private static func ghBinary() -> String? {
    ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"].first(where: {
      FileManager.default.isExecutableFile(atPath: $0)
    })
  }

  private static func gitBinary() -> String? {
    ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].first(where: {
      FileManager.default.isExecutableFile(atPath: $0)
    })
  }

  private static func fetchAPI(
    method: String, path: String, query: String, body: [String: Any]? = nil, merge: Bool = false
  ) async -> [String: Any] {
    await Task.detached(priority: .utility) {
      let process = Process()
      guard let binary = ghBinary() else { return ["ok": false, "error": "githubMissing"] }
      process.executableURL = URL(fileURLWithPath: binary)
      process.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
      process.environment = [
        "HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin", "GH_PROMPT_DISABLED": "1",
        "GH_NO_UPDATE_NOTIFIER": "1", "GH_HOST": "github.com", "GH_PAGER": "cat",
      ]
      let hasBody = body != nil && !(body?.isEmpty ?? true)
      process.arguments =
        ["api", "--include", "--hostname", "github.com", "--method", method, path, "--jq", query]
        + (hasBody ? ["--input", "-"] : [])
      let output = Pipe()
      let input = Pipe()
      process.standardOutput = output
      process.standardError = FileHandle.nullDevice
      process.standardInput = hasBody ? input.fileHandleForReading : FileHandle.nullDevice
      do {
        try process.run()
        let timeout = DispatchWorkItem { if process.isRunning { process.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 25, execute: timeout)
        defer { timeout.cancel() }
        if hasBody, let body {
          defer { try? input.fileHandleForWriting.close() }
          try input.fileHandleForWriting.write(
            contentsOf: JSONSerialization.data(withJSONObject: body))
        }
        let bytes = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return Self.response(bytes, success: process.terminationStatus == 0, merge: merge)
      } catch { return ["ok": false, "error": "githubUnavailable"] }
    }.value
  }

  private func fetch() async -> [String: Any] {
    let body: [String: Any]? = fields.isEmpty ? nil : fields
    return await Self.fetchAPI(
      method: method, path: path, query: query, body: body, merge: action == "merge")
  }

  private static func runLocalGit(
    _ args: [String], cwd: String, withGhCredential: Bool = false, timeoutSeconds: Double = 30
  ) async -> (ok: Bool, stdout: String, stderr: String, code: Int32) {
    await Task.detached(priority: .utility) {
      guard let git = gitBinary() else {
        return (false, "", "git binary not found", -1)
      }
      var fullArgs = [String]()
      if withGhCredential {
        guard let gh = ghBinary() else {
          return (false, "", "githubMissing", -1)
        }
        fullArgs += ["-c", "credential.helper=", "-c", "credential.helper=!\(gh) auth git-credential"]
      }
      fullArgs += args
      let process = Process()
      process.executableURL = URL(fileURLWithPath: git)
      process.currentDirectoryURL = URL(fileURLWithPath: cwd)
      process.environment = [
        "HOME": NSHomeDirectory(),
        "PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin",
        "GIT_TERMINAL_PROMPT": "0",
        "GH_PROMPT_DISABLED": "1",
        "GH_NO_UPDATE_NOTIFIER": "1",
        "GH_HOST": "github.com",
        "LC_ALL": "C",
      ]
      process.arguments = fullArgs
      let outPipe = Pipe()
      let errPipe = Pipe()
      process.standardOutput = outPipe
      process.standardError = errPipe
      process.standardInput = FileHandle.nullDevice
      do {
        try process.run()
        let timeout = DispatchWorkItem { if process.isRunning { process.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + timeoutSeconds, execute: timeout)
        defer { timeout.cancel() }
        let outData = outPipe.fileHandleForReading.readDataToEndOfFile()
        let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        let outStr = String(decoding: outData, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
        let errStr = String(decoding: errData, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
        return (process.terminationStatus == 0, outStr, errStr, process.terminationStatus)
      } catch {
        return (false, "", error.localizedDescription, -1)
      }
    }.value
  }

  private static func sanitizeGitOutput(_ raw: String) -> String {
    let stripped = raw.replacingOccurrences(
      of: #"https?://[^@\s]+@github\.com"#, with: "https://github.com", options: .regularExpression)
    return String(stripped.prefix(600))
  }

  // Discard response headers and error bodies. Neither belongs in a model request.
  static func response(_ bytes: Data, success: Bool, merge: Bool = false) -> [String: Any] {
    guard bytes.count <= 524288,
      let end = bytes.range(of: Data("\r\n\r\n".utf8)) ?? bytes.range(of: Data("\n\n".utf8)),
      let code = String(decoding: bytes[..<end.lowerBound].prefix(80), as: UTF8.self).split(
        separator: " "
      ).dropFirst().first,
      let status = Int(code)
    else { return ["ok": false, "error": "githubUnavailable"] }
    guard success, (200...299).contains(status),
      let value = try? JSONSerialization.jsonObject(with: bytes[end.upperBound...])
    else {
      let reason =
        [
          401: "githubAuth", 403: "githubForbidden", 404: "githubNotFound", 409: "githubChanged",
          422: "githubInvalid", 429: "githubLimit",
        ][status] ?? "githubUnavailable"
      return ["ok": false, "error": reason, "status": status]
    }
    if merge, (value as? [String: Any])?["merged"] as? Bool != true {
      return ["ok": false, "error": "githubChanged"]
    }
    return ["ok": true, "data": value]
  }

  func read() async -> [String: Any] {
    guard method == "GET" else { return ["ok": false, "error": "toolScopeDenied"] }
    var result = await fetch()
    if action == "get_file", result["ok"] as? Bool == true,
      var data = result["data"] as? [String: Any],
      let enc = data["encoding"] as? String, enc == "base64",
      let b64 = data["content"] as? String
    {
      let cleanB64 = b64.replacingOccurrences(of: "\n", with: "")
      if let raw = Data(base64Encoded: cleanB64),
        let decoded = String(data: raw, encoding: .utf8)
      {
        data["text"] = String(decoded.prefix(32_000))
        data.removeValue(forKey: "content")
        result["data"] = data
      }
    }
    guard result["status"] as? Int == 404, !repo.isEmpty,
      let identity = RepositoryAPI(["action": "identity"]),
      let who = await identity.fetch()["data"] as? [String: Any],
      let login = who["login"] as? String
    else { return result }
    result["authenticatedAs"] = login
    let parts = repo.split(separator: "/")
    guard parts.count == 2, parts[0].lowercased() != login.lowercased(),
      let candidate = RepositoryAPI(["action": "repository", "repo": "\(login)/\(parts[1])"]),
      let metadata = await candidate.fetch()["data"] as? [String: Any],
      let verified = metadata["full_name"] as? String
    else { return result }
    result["verifiedAlternative"] = verified
    result["alternativePrivate"] = metadata["private"]
    return result
  }

  static func blockedShell(_ command: String) -> Bool {
    let credPattern =
      #"(?i)(?:^|[\s;/|&()`])gh\s+(?:auth|api|issue|pr|repo|search)\b|--insecure-storage|\.config/gh/hosts\.yml|git\s+credential\s+fill|security\s+find-(?:generic|internet)-password\b"#
    if command.range(of: credPattern, options: .regularExpression) != nil { return true }
    // Redirect remote `git push` calls to native github(action="push_branch") while allowing local bare-repo pushes.
    let pushPattern = #"(?i)(?:^|[\s;/|&()`])git(?:\s+(?:-C\s+\S+|-c\s+\S+|--git-dir=\S+|--work-tree=\S+))*\s+push\b(.*)$"#
    if let range = command.range(of: pushPattern, options: .regularExpression) {
      let segment = String(command[range])
      if let pushWord = segment.range(of: #"(?i)\bpush\b"#, options: .regularExpression) {
        let rest = String(segment[pushWord.upperBound...])
        let tokens = rest.split(whereSeparator: { $0.isWhitespace || ";|&)".contains($0) }).map(String.init)
        let firstTarget = tokens.first(where: { !$0.hasPrefix("-") }) ?? ""
        if firstTarget.hasPrefix("/") || firstTarget.hasPrefix("./") || firstTarget.hasPrefix("../") || firstTarget.hasPrefix("file://") {
          return false
        }
        return true
      }
    }
    return false
  }

  // Detailed mode deliberately limits fan-out on busy repositories.
  static func watch(_ repo: String, detailed: Bool) async -> [[String: Any]]? {
    guard isValidRepo(repo) else { return nil }
    if !detailed { return await list(repo) }
    func rows(_ suffix: String, _ fields: String) async -> [[String: Any]]? {
      let response = await fetchAPI(method:"GET", path:"repos/\(repo)/\(suffix)", query:"map(\(fields))")
      return response["data"] as? [[String: Any]]
    }
    let ordered = "sort=updated&direction=desc&per_page=100"
    guard var issues = await rows("issues?state=all&" + ordered,
      "{number,title,state,updated_at,comments,pr:(.pull_request != null)}") else { return nil }
    let active = issues.filter { $0["pr"] as? Bool == true && $0["state"] as? String == "open" }
    for endpoint in ["issues/comments", "pulls/comments"] {
      guard let comments = await rows(endpoint + "?" + ordered,
        "{id,updated_at,html_url,login:.user.login,body:(.body[0:180])}") else { return nil }
      issues += comments
    }
    for pr in active.prefix(3) {
      guard let id = pr["number"] as? Int,
        let reviews = await rows("pulls/\(id)/reviews?per_page=100",
          "{id,submitted_at,state,html_url,login:.user.login,body:(.body[0:180])}") else { return nil }
      issues += reviews
    }
    return issues
  }

  static func list(_ repo: String) async -> [[String: Any]]? {
    guard let req = RepositoryAPI(["action": "list", "repo": repo]) else { return nil }
    return await req.fetch()["data"] as? [[String: Any]]
  }

  @MainActor
  static var approvals: [String] {
    get { UserDefaults.standard.stringArray(forKey: "repositoryApprovalsV1") ?? [] }
    set { UserDefaults.standard.set(newValue, forKey: "repositoryApprovalsV1") }
  }

  var defaultScope: String {
    if action == "merge" { return "merge" }
    if action == "push_branch" {
      let target = remoteBranch.isEmpty ? branch : remoteBranch
      if !target.isEmpty && Self.isProtectedBranch(target) { return "push_main" }
    }
    if action == "put_file" && Self.isProtectedBranch(branch) {
      return "push_main"
    }
    return "write"
  }

  func permission(_ id: String, scope overrideScope: String? = nil) -> String {
    [id, repo.lowercased(), overrideScope ?? defaultScope].joined(separator: "|")
  }

  @MainActor
  static func isApproved(botID: String, repo: String, scope: String) -> Bool {
    let lower = repo.lowercased()
    let list = approvals
    return list.contains("\(botID)|\(lower)|\(scope)") || list.contains("*|\(lower)|\(scope)")
  }

  private func fetchDefaultBranch() async -> String {
    let res = await Self.fetchAPI(
      method: "GET", path: "repos/\(repo)", query: "{default_branch}")
    if let data = res["data"] as? [String: Any],
      let def = data["default_branch"] as? String, !def.isEmpty
    {
      return def
    }
    return "main"
  }

  private func executeCreateBranch(defaultBranch: String) async -> [String: Any] {
    let source = fromBranch.isEmpty ? defaultBranch : fromBranch
    let refRes = await Self.fetchAPI(
      method: "GET",
      path: "repos/\(repo)/git/ref/heads/\(Self.encodeRepoPath(source))",
      query: "{sha:.object.sha}")
    guard refRes["ok"] as? Bool == true,
      let refData = refRes["data"] as? [String: Any],
      let sha = refData["sha"] as? String, !sha.isEmpty
    else {
      return refRes
    }
    let created = await Self.fetchAPI(
      method: "POST",
      path: "repos/\(repo)/git/refs",
      query: "{ref,sha:.object.sha}",
      body: ["ref": "refs/heads/\(branch)", "sha": sha])
    if created["ok"] as? Bool == true, var data = created["data"] as? [String: Any] {
      data["branch"] = branch
      data["from_branch"] = source
      return ["ok": true, "data": data]
    }
    return created
  }

  private func executePutFile(targetBranch: String) async -> [String: Any] {
    var effectiveSha = fileSha
    if effectiveSha.isEmpty {
      let existing = await Self.fetchAPI(
        method: "GET",
        path: "repos/\(repo)/contents/\(Self.encodeRepoPath(filePath))?ref=\(Self.encodeQueryValue(targetBranch))",
        query: "{sha}")
      if existing["ok"] as? Bool == true,
        let data = existing["data"] as? [String: Any],
        let foundSha = data["sha"] as? String, !foundSha.isEmpty
      {
        effectiveSha = foundSha
      }
    }
    var payload: [String: Any] = [
      "message": commitMessage,
      "content": Data(fileContent.utf8).base64EncodedString(),
      "branch": targetBranch,
    ]
    if !effectiveSha.isEmpty { payload["sha"] = effectiveSha }
    let res = await Self.fetchAPI(
      method: "PUT",
      path: "repos/\(repo)/contents/\(Self.encodeRepoPath(filePath))",
      query: "{path:.content.path,sha:.content.sha,html_url:.content.html_url,commit:.commit.sha}",
      body: payload)
    if res["ok"] as? Bool == true, var data = res["data"] as? [String: Any] {
      data["branch"] = targetBranch
      return ["ok": true, "data": data]
    }
    return res
  }

  private func executePushBranch(
    effectiveCwd: String, localBranch: String, targetRemoteBranch: String, localSha: String
  ) async -> [String: Any] {
    let remoteURL = "https://github.com/\(repo).git"
    let refspec = "refs/heads/\(localBranch):refs/heads/\(targetRemoteBranch)"
    let pushed = await Self.runLocalGit(
      ["push", "--porcelain", remoteURL, refspec],
      cwd: effectiveCwd,
      withGhCredential: true,
      timeoutSeconds: 45)
    guard pushed.ok else {
      if pushed.stderr == "githubMissing" {
        return ["ok": false, "error": "githubMissing"]
      }
      let msg = Self.sanitizeGitOutput(pushed.stderr.isEmpty ? pushed.stdout : pushed.stderr)
      return ["ok": false, "error": msg.isEmpty ? "githubUnavailable" : msg]
    }
    return [
      "ok": true,
      "data": [
        "repo": repo,
        "branch": localBranch,
        "remote_branch": targetRemoteBranch,
        "sha": localSha,
        "summary": Self.sanitizeGitOutput(pushed.stdout),
      ],
    ]
  }

  private static func resolvePushCwd(requestedCwd: String, workspace: String?) -> String? {
    guard let ws = workspace, ws.hasPrefix("/") else { return nil }
    let root = URL(fileURLWithPath: ws).resolvingSymlinksInPath().standardizedFileURL
    guard root.path != "/",
      (try? root.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true
    else { return nil }
    if requestedCwd.isEmpty { return root.path }
    let candidate = URL(fileURLWithPath: ToolRunner.resolvePath(requestedCwd, workspace: root.path))
    guard ToolAccess.inside(candidate, root: root),
      (try? candidate.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true
    else { return nil }
    return candidate.resolvingSymlinksInPath().standardizedFileURL.path
  }

  @MainActor
  func perform(
    botID: String, botName: String, locale: [String: String], workspace: String? = nil,
    access: () -> String
  ) async -> [String: Any] {
    let denied: [String: Any] = ["ok": false, "error": "toolScopeDenied"]
    guard ["read", "write"].contains(access()) else { return denied }
    if method == "GET" { return await read() }
    guard access() == "write" else { return denied }

    var detailHeader = ""
    var previewText = fields.keys.sorted().map { "\u{2068}\($0)\u{2069}\n\(fields[$0]!)" }
      .joined(separator: "\n\n")
    var resolvedScope = defaultScope
    var resolvedDefaultBranch = "main"
    var resolvedLocalBranch = branch
    var resolvedRemoteBranch = remoteBranch
    var resolvedCwd = ""
    var resolvedLocalSha = ""

    if action == "merge" {
      guard let check = RepositoryAPI(["action": "pull", "repo": repo, "number": number]),
        let data = await check.fetch()["data"] as? [String: Any], let base = data["base"] as? String,
        data["sha"] as? String == fields["sha"], data["state"] as? String == "open"
      else {
        return ["ok": false, "error": "githubChanged"]
      }
      detailHeader = "\n→ \(base)  ·  \(fields["sha"] ?? "")"
    } else if action == "create_branch" {
      resolvedDefaultBranch = await fetchDefaultBranch()
      let src = fromBranch.isEmpty ? resolvedDefaultBranch : fromBranch
      detailHeader = "\n\(src) → \(branch)"
      previewText = "from_branch\n\(src)\n\nbranch\n\(branch)"
      resolvedScope = "write"
    } else if action == "put_file" {
      resolvedDefaultBranch = await fetchDefaultBranch()
      let targetBranch = branch.isEmpty ? resolvedDefaultBranch : branch
      resolvedLocalBranch = targetBranch
      resolvedScope = Self.isProtectedBranch(targetBranch, defaultBranch: resolvedDefaultBranch)
        ? "push_main" : "write"
      detailHeader = "\n\(targetBranch)  ·  \(filePath)"
      let excerpt = String(fileContent.prefix(1200))
      previewText =
        "branch\n\(targetBranch)\n\npath\n\(filePath)\n\nmessage\n\(commitMessage)\n\ncontent\n\(excerpt)"
    } else if action == "push_branch" {
      guard let effCwd = Self.resolvePushCwd(requestedCwd: cwd, workspace: workspace) else {
        return [
          "ok": false,
          "error": "A valid workspace git folder is required for push_branch (or use create_branch + put_file).",
        ]
      }
      resolvedCwd = effCwd
      let topCheck = await Self.runLocalGit(["rev-parse", "--show-toplevel"], cwd: effCwd)
      guard topCheck.ok else {
        return ["ok": false, "error": "Not a git repository: \(effCwd)"]
      }
      if resolvedLocalBranch.isEmpty {
        let headRes = await Self.runLocalGit(["rev-parse", "--abbrev-ref", "HEAD"], cwd: effCwd)
        guard headRes.ok, headRes.stdout != "HEAD", Self.isValidBranchName(headRes.stdout) else {
          return [
            "ok": false,
            "error": "Detached HEAD: checkout or specify a local branch name to push.",
          ]
        }
        resolvedLocalBranch = headRes.stdout
      }
      let verifyRef = await Self.runLocalGit(
        ["rev-parse", "--verify", "refs/heads/\(resolvedLocalBranch)"], cwd: effCwd)
      guard verifyRef.ok else {
        return ["ok": false, "error": "Local branch not found: \(resolvedLocalBranch)"]
      }
      resolvedLocalSha = verifyRef.stdout
      let lastLog = await Self.runLocalGit(
        ["log", "-1", "--format=%h %s", "refs/heads/\(resolvedLocalBranch)"], cwd: effCwd)
      if resolvedRemoteBranch.isEmpty { resolvedRemoteBranch = resolvedLocalBranch }
      resolvedDefaultBranch = await fetchDefaultBranch()
      resolvedScope = Self.isProtectedBranch(
        resolvedRemoteBranch, defaultBranch: resolvedDefaultBranch) ? "push_main" : "write"
      detailHeader = "\n\(resolvedLocalBranch) → \(resolvedRemoteBranch)"
      previewText =
        "branch\n\(resolvedLocalBranch) → \(resolvedRemoteBranch)\n\ncommit\n\(lastLog.stdout.isEmpty ? resolvedLocalSha : lastLog.stdout)\n\nfolder\n\(effCwd)"
    }

    if !Self.isApproved(botID: botID, repo: repo, scope: resolvedScope) {
      let alert = NSAlert()
      alert.showsSuppressionButton = true
      let trustKey =
        resolvedScope == "merge"
        ? "ghTrustMerge"
        : resolvedScope == "push_main" ? "ghTrustPushMain" : "ghTrustWrite"
      alert.suppressionButton?.title = locale[trustKey] ?? locale["ghTrustWrite"]!
      let actionTitleKey =
        (resolvedScope == "push_main" && (action == "push_branch" || action == "put_file"))
        ? "gh_push_main" : "gh_\(action)"
      alert.messageText = locale[actionTitleKey] ?? locale["gh_\(action)"] ?? action
      alert.informativeText =
        botName + " · " + repo + (number > 0 ? " #\(number)" : "") + detailHeader

      let container = NSView(frame: NSRect(x: 0, y: 0, width: 420, height: 192))
      let allDoodsCheck = NSButton(
        checkboxWithTitle: locale["ghTrustAllDoods"] ?? "Apply to all Doods on this repository",
        target: nil, action: nil)
      allDoodsCheck.frame = NSRect(x: 0, y: 168, width: 420, height: 20)
      allDoodsCheck.toolTip = locale["ghTrustHelp"] ?? allDoodsCheck.title
      allDoodsCheck.state = .off

      let scroll = NSScrollView(frame: NSRect(x: 0, y: 0, width: 420, height: 160))
      let text = NSTextView(frame: scroll.bounds)
      text.isEditable = false
      text.autoresizingMask = .width
      text.isVerticallyResizable = true
      text.textContainer?.widthTracksTextView = true
      text.string = previewText
      scroll.documentView = text
      scroll.hasVerticalScroller = true

      container.addSubview(allDoodsCheck)
      container.addSubview(scroll)
      alert.accessoryView = container

      alert.addButton(withTitle: locale["cancel"] ?? "Cancel")
      alert.addButton(withTitle: locale[actionTitleKey] ?? locale["gh_\(action)"] ?? action)
      guard alert.runModal() == .alertSecondButtonReturn, access() == "write" else { return denied }
      if allDoodsCheck.state == .on {
        let allKey = permission("*", scope: resolvedScope)
        Self.approvals = Array(Set(Self.approvals + [allKey])).sorted()
      } else if alert.suppressionButton?.state == .on {
        let key = permission(botID, scope: resolvedScope)
        Self.approvals = Array(Set(Self.approvals + [key])).sorted()
      }
    }

    guard access() == "write" else { return denied }
    switch action {
    case "create_branch":
      return await executeCreateBranch(defaultBranch: resolvedDefaultBranch)
    case "put_file":
      return await executePutFile(targetBranch: resolvedLocalBranch)
    case "push_branch":
      return await executePushBranch(
        effectiveCwd: resolvedCwd,
        localBranch: resolvedLocalBranch,
        targetRemoteBranch: resolvedRemoteBranch,
        localSha: resolvedLocalSha)
    default:
      return await fetch()
    }
  }
}
