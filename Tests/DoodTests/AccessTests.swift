import Foundation
import XCTest

@testable import Dood

final class AccessTests: XCTestCase {
  func testSharedListHasIndependentPages() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = MemoryStore(path: dir.appendingPathComponent("mem.sqlite"))
    _ = store.remember(scope: "a", content: "private apple")
    _ = store.remember(scope: "b", content: "private banana")
    _ = store.remember(scope: "shared", content: "everyone")
    for bot in ["a", "b"] {
      let common = store.list(botId: bot, limit: 1, shared: true)
      XCTAssertEqual(common.first?["content"] as? String, "everyone")
      XCTAssertEqual(store.list(botId: bot, shared: false).map { $0["scope"] as? String }, [bot])
      XCTAssertTrue(store.list(botId: bot, offset: 1, shared: true).isEmpty)
      XCTAssertEqual(store.list(botId: bot).count, 2)
    }
  }

  func testScopedRecall() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = MemoryStore(path: dir.appendingPathComponent("mem.sqlite"))
    let scope = try XCTUnwrap(MemoryStore.projectScope(botId: "a", workspace: dir.path))
    let other = MemoryStore.projectScope(botId: "b", workspace: dir.path)
    let id = try XCTUnwrap(
      store.remember(scope: scope, content: "project example")["id"] as? String)
    XCTAssertTrue(store.list(botId: "a").isEmpty)
    XCTAssertTrue(store.recall(botId: "b", query: "example", project: other).isEmpty)
    XCTAssertEqual(store.recall(botId: "a", query: "example", project: scope).count, 1)
    XCTAssertEqual(store.list(botId: "a", project: scope).count, 1)
    XCTAssertFalse(store.forget(id: id, scope: "a", project: other))
    XCTAssertTrue(store.forget(id: id, scope: "a", project: scope))
  }

  func testPersonalProcedure() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let slug = try SkillStore.create(name: "Review", steps: "Inspect the patch", root: dir)
    let content = try String(
      contentsOf: dir.appendingPathComponent(slug).appendingPathComponent("SKILL.md"),
      encoding: .utf8)
    XCTAssertTrue(content.contains("name: Review"))
    XCTAssertTrue(content.contains("Inspect the patch"))
    XCTAssertThrowsError(try SkillStore.create(name: "Title\n---", steps: "x", root: dir))
  }
  func testPersistentUndoAndConflict() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let file = dir.appendingPathComponent("script")
    let store = CheckpointStore(root: dir)
    let original = Data("first".utf8)
    let second = Data("second".utf8)
    let id = try store.commit(url: file, replacement: original)
    try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: file.path)
    let next = try store.commit(url: file, expected: original, replacement: second)
    XCTAssertThrowsError(try store.commit(url: file, expected: original, replacement: original))
    try Data("human".utf8).write(to: file)
    let fresh = CheckpointStore(root: dir)
    XCTAssertEqual(fresh.undo(id: next)["error"] as? String, "undoConflict")
    XCTAssertEqual(try Data(contentsOf: file), Data("human".utf8))
    try second.write(to: file)
    XCTAssertEqual(fresh.undo(id: next)["ok"] as? Bool, true)
    XCTAssertEqual(try Data(contentsOf: file), original)
    XCTAssertEqual(
      try FileManager.default.attributesOfItem(atPath: file.path)[.posixPermissions] as? Int, 0o755)
    XCTAssertEqual(fresh.undo(id: id)["ok"] as? Bool, true)
    XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
    XCTAssertEqual(fresh.undo(id: id)["ok"] as? Bool, false)
  }
  func testBoundaries() throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: dir) }
    let bot = ["id": "a", "workspace": dir.path]
    try fm.createSymbolicLink(
      at: dir.appendingPathComponent("alias"), withDestinationURL: dir.deletingLastPathComponent())
    for path in ["../other", "alias/new/a", "~/private", "/"] {
      XCTAssertNil(ToolAccess(name: "write_file", args: ["path": path], bot: bot))
    }
    XCTAssertNotNil(ToolAccess(name: "write_file", args: ["path": "nested/new"], bot: bot))
    XCTAssertNil(ToolAccess(name: "open_mac", args: [:], bot: bot))
    XCTAssertNil(ToolAccess(name: "run_shell", args: [:], bot: ["id": "a"]))
    XCTAssertEqual(
      ToolAccess(name: "remember_fact", args: ["bot_id": "b"], bot: bot)?.args["bot_id"] as? String,
      "a")
    let store = MemoryStore(path: dir.appendingPathComponent("memory.db"))
    let id = try XCTUnwrap(store.remember(scope: "a", content: "fixture")["id"] as? String)
    XCTAssertFalse(store.forget(id: id, scope: "b"))
    _ = store.remember(scope: "b", content: "replacement", supersedeId: id)
    XCTAssertEqual(store.recall(botId: "a", query: "fixture").first?["id"] as? String, id)
  }

  func testSemanticRecallContradictionAndConsolidation() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = MemoryStore(path: dir.appendingPathComponent("semantic.sqlite"))

    // 1. Local semantic recall catches inflections & accent-insensitive queries
    let deploy = store.remember(
      scope: "a", category: "rule", content: "Déploiement production: utiliser le script build_app", source: "user")
    XCTAssertEqual(deploy["ok"] as? Bool, true)
    let hits = store.recall(botId: "a", query: "deploier script build", reinforce: false)
    XCTAssertEqual(hits.first?["id"] as? String, deploy["id"] as? String)
    XCTAssertEqual(hits.first?["source"] as? String, "user")

    // 2. Automatic contradiction resolution on same subject prefix
    let oldPref = store.remember(scope: "a", content: "Preferred editor: Vim")
    let newPref = store.remember(scope: "a", content: "Preferred editor: Zed")
    XCTAssertEqual(newPref["contradictionResolved"] as? Bool, true)
    XCTAssertEqual(newPref["superseded"] as? String, oldPref["id"] as? String)
    let active = store.list(botId: "a").compactMap { $0["content"] as? String }
    XCTAssertTrue(active.contains("Preferred editor: Zed"))
    XCTAssertFalse(active.contains("Preferred editor: Vim"))

    // 3. In-place edit updates searchable text
    let newId = try XCTUnwrap(newPref["id"] as? String)
    XCTAssertTrue(store.update(id: newId, content: "Preferred editor: Helix", scope: "a"))
    XCTAssertEqual(store.recall(botId: "a", query: "Helix", reinforce: false).first?["id"] as? String, newId)

    // 4. Consolidation merges near-duplicate active facts
    _ = store.remember(scope: "a", content: "Always run swift test before tagging a release")
    _ = store.remember(scope: "a", content: "Always run swift test before tagging a release!")
    let summary = store.consolidate()
    XCTAssertGreaterThanOrEqual(summary["merged"] ?? 0, 1)
  }

  func testControlledGitWorktreeReviewAndMerge() async throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: dir) }

    func git(_ args: [String], cwd: URL = dir) throws {
      let p = Process()
      p.executableURL = URL(fileURLWithPath: "/usr/bin/git")
      p.arguments = args
      p.currentDirectoryURL = cwd
      p.standardOutput = FileHandle.nullDevice
      p.standardError = FileHandle.nullDevice
      try p.run()
      p.waitUntilExit()
      XCTAssertEqual(p.terminationStatus, 0, "git \(args.joined(separator: " ")) failed")
    }

    try git(["init", "-b", "main"])
    try git(["config", "user.email", "test@dood.local"])
    try git(["config", "user.name", "Dood Test"])
    try "base\n".write(to: dir.appendingPathComponent("app.txt"), atomically: true, encoding: .utf8)
    try git(["add", "app.txt"])
    try git(["commit", "-m", "init"])

    let wt = dir.appendingPathComponent("wt-feature")
    let created = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "create", "branch": "dood/feat", "target": "wt-feature"],
      workspace: dir.path)
    XCTAssertEqual(created["ok"] as? Bool, true)

    try "feature\n".write(to: wt.appendingPathComponent("feat.txt"), atomically: true, encoding: .utf8)
    try git(["add", "feat.txt"], cwd: wt)
    try git(["commit", "-m", "feat"], cwd: wt)

    // Dirty human edit in main protects against merge
    try "human edit\n".write(to: dir.appendingPathComponent("app.txt"), atomically: true, encoding: .utf8)
    let rev = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "review", "target": "wt-feature"],
      workspace: dir.path)
    XCTAssertEqual(rev["ok"] as? Bool, true)
    XCTAssertEqual(rev["mainDirty"] as? Bool, true)

    let refused = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "merge", "branch": "dood/feat"],
      workspace: dir.path)
    XCTAssertEqual(refused["ok"] as? Bool, false)

    // Restore clean main, merge cleanly, remove worktree & merged branch
    try "base\n".write(to: dir.appendingPathComponent("app.txt"), atomically: true, encoding: .utf8)
    let merged = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "merge", "branch": "dood/feat"],
      workspace: dir.path)
    XCTAssertEqual(merged["ok"] as? Bool, true)
    XCTAssertTrue(fm.fileExists(atPath: dir.appendingPathComponent("feat.txt").path))

    let removed = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "remove", "target": "wt-feature", "branch": "dood/feat", "delete_branch": true],
      workspace: dir.path)
    XCTAssertEqual(removed["ok"] as? Bool, true)
  }

  func testLocalMCPPermissionsAndStdioSession() async throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: dir) }

    // Per-Dood ToolAccess rejects unauthorized servers
    let botNoMCP: [String: Any] = ["id": "a"]
    XCTAssertNil(ToolAccess(name: "mcp_call", args: ["server": "demo", "tool": "ping"], bot: botNoMCP))
    let botWithMCP: [String: Any] = ["id": "a", "mcpServers": ["demo"]]
    XCTAssertNil(ToolAccess(name: "mcp_call", args: ["server": "other", "tool": "ping"], bot: botWithMCP))
    XCTAssertNotNil(ToolAccess(name: "mcp_call", args: ["server": "demo", "tool": "ping"], bot: botWithMCP))

    XCTAssertNil(ToolAccess(name: "mcp_resources", args: ["server": "unknown"], bot: botWithMCP))
    XCTAssertNil(ToolAccess(name: "mcp_resources", args: [:], bot: botWithMCP))
    XCTAssertNotNil(ToolAccess(name: "mcp_resources", args: ["server": "demo"], bot: botWithMCP))

    // Spin up a tiny mock stdio MCP server in Python to test real JSON-RPC handshake + list + call
    let script = dir.appendingPathComponent("mock_mcp.py")
    let py = """
    import json, sys
    for line in sys.stdin:
      msg = json.loads(line)
      m = msg.get("method")
      if m == "initialize":
        print(json.dumps({"jsonrpc":"2.0","id":msg["id"],"result":{"protocolVersion":"2024-11-05","capabilities":{}}}), flush=True)
      elif m == "tools/list":
        print(json.dumps({"jsonrpc":"2.0","id":msg["id"],"result":{"tools":[{"name":"echo","description":"Echo text","inputSchema":{"type":"object"}}]}}), flush=True)
      elif m == "resources/list":
        print(json.dumps({"id":msg["id"],"result":{"resources":[{"uri":"demo:manual","name":"Manual"}]}}),flush=True)
      elif m == "resources/read":
        print(json.dumps({"id":msg["id"],"result":{"contents":[{"uri":"demo:manual","text":"Hello"},{"uri":"demo:other","text":"Private"}]}}),flush=True)
      elif m == "tools/call":
        txt = msg.get("params",{}).get("arguments",{}).get("text","")
        print(json.dumps({"jsonrpc":"2.0","id":msg["id"],"result":{"content":[{"type":"text","text":"pong:" + txt}]}}), flush=True)
    """
    try py.write(to: script, atomically: true, encoding: .utf8)

    let client = MCPClient(configURL: dir.appendingPathComponent("mcp.json"))
    try client.saveServers([
      MCPServerConfig(
        id: "demo", name: "Demo", command: "/usr/bin/python3", args: [script.path], env: nil, enabled: true)
    ])
    let listed = await client.listTools(serverId: "demo")
    XCTAssertEqual(listed["ok"] as? Bool, true)
    let tools = listed["tools"] as? [[String: Any]] ?? []
    XCTAssertEqual(tools.first?["name"] as? String, "echo")

    let index = await client.resources(serverId: "demo")
    XCTAssertEqual((index["resources"] as? [[String: String]])?.first?["uri"], "demo:manual")
    let manual = await client.resources(serverId: "demo", uri: "demo:manual")
    XCTAssertEqual(manual["output"] as? String, "Hello")
    let missing = await client.resources(serverId: "demo", uri: "file:///missing")
    XCTAssertEqual(missing["error"] as? String, "resource_not_listed")
    let called = await client.callTool(serverId: "demo", toolName: "echo", arguments: ["text": "hello"])
    XCTAssertEqual(called["ok"] as? Bool, true)
    XCTAssertEqual(called["output"] as? String, "pong:hello")
  }

  func testSandboxedShellBlocksOutsideWriteAndKillsTimeout() async throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: dir) }

    // Write inside workspace succeeds
    let inside = await ToolRunner.run(
      name: "run_shell",
      args: ["command": "echo ok > inside.txt && cat inside.txt"],
      workspace: dir.path)
    XCTAssertEqual(inside["ok"] as? Bool, true)
    XCTAssertEqual(inside["sandboxed"] as? Bool, true)
    XCTAssertTrue((inside["stdout"] as? String ?? "").contains("ok"))

    // Write outside workspace (in home dir) is blocked by Seatbelt sandbox
    let probe = URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent(".dood_sandbox_probe_\(UUID().uuidString)")
    defer { try? fm.removeItem(at: probe) }
    let outside = await ToolRunner.run(
      name: "run_shell",
      args: ["command": "touch '\(probe.path)'"],
      workspace: dir.path)
    XCTAssertEqual(outside["ok"] as? Bool, false)
    XCTAssertFalse(fm.fileExists(atPath: probe.path))

    // Reading user Desktop or Doodarium app data outside workspace is blocked by Seatbelt sandbox
    let desktopPeek = await ToolRunner.run(
      name: "run_shell",
      args: ["command": "ls '\(NSHomeDirectory())/Desktop'"],
      workspace: dir.path)
    XCTAssertEqual(desktopPeek["ok"] as? Bool, false)
    let appDataPeek = await ToolRunner.run(
      name: "run_shell",
      args: ["command": "ls '\(NSHomeDirectory())/Library/Application Support/Doodarium'"],
      workspace: dir.path)
    XCTAssertEqual(appDataPeek["ok"] as? Bool, false)

    // Timeout terminates process and children promptly
    let slow = await ToolRunner.run(
      name: "run_shell",
      args: ["command": "sleep 10", "timeout": 1],
      workspace: dir.path)
    XCTAssertEqual(slow["ok"] as? Bool, false)
    XCTAssertEqual(slow["timedOut"] as? Bool, true)
  }

  func testCheckpointPruningAndRelationScope() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = CheckpointStore(root: dir)
    let f = dir.appendingPathComponent("a.txt")
    for i in 0..<5 {
      _ = try store.commit(url: f, replacement: Data("v\(i)".utf8))
    }
    let removed = store.prune(maxAgeDays: 14, maxCount: 2)
    XCTAssertEqual(removed, 3)

    // Relation scope is deterministic and order-independent
    XCTAssertEqual(MemoryStore.relationScope("ooze", "brainy"), MemoryStore.relationScope("brainy", "ooze"))
    XCTAssertTrue(MemoryStore.relationScope("ooze", "brainy").hasPrefix("relation:"))
  }

  func testExtendedMathSystemExtractDiscoveryAndSkills() async throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: dir) }

    // 1. Safe math evaluator
    let mathOk = ExtendedTools.mathEval(expression: "(2 + 3) * sqrt(16) + 2^3")
    XCTAssertEqual(mathOk["ok"] as? Bool, true)
    XCTAssertEqual(mathOk["formatted"] as? String, "28")
    XCTAssertEqual(ExtendedTools.mathEval(expression: "1 / 0")["ok"] as? Bool, false)

    // 2. System info
    let sys = ExtendedTools.systemInfo(workspace: dir.path)
    XCTAssertEqual(sys["ok"] as? Bool, true)
    XCTAssertEqual(sys["workspace"] as? String, dir.path)

    // 3. Document extraction (RTF + plain text) and ToolAccess workspace boundary
    let doc = dir.appendingPathComponent("note.rtf")
    try #"{\rtf1\ansi Hello Dood PDF/RTF}"#.write(to: doc, atomically: true, encoding: .utf8)
    let extracted = await ExtendedTools.readExtract(path: doc.path)
    XCTAssertEqual(extracted["ok"] as? Bool, true)
    XCTAssertTrue((extracted["content"] as? String ?? "").contains("Hello Dood"))

    let bot: [String: Any] = ["id": "a", "workspace": dir.path, "packs": ["dev", "web", "mac"]]
    XCTAssertNotNil(ToolAccess(name: "read_extract", args: ["path": "note.rtf"], bot: bot))
    XCTAssertNil(ToolAccess(name: "read_extract", args: ["path": "../secret.pdf"], bot: bot))
    XCTAssertNotNil(ToolAccess(name: "web_deep", args: ["query": "swift"], bot: bot))
    XCTAssertNotNil(ToolAccess(name: "clipboard_read", args: [:], bot: bot))
    XCTAssertNil(ToolAccess(name: "clipboard_read", args: [:], bot: ["id": "a", "packs": ["dev"]]))

    // 4. Web discovery parser (headings, links, RSS, legacy HTML4 framesets & unquoted download links)
    let sampleHTML = """
      <html><head><title>Orbital News</title>
      <link rel="alternate" type="application/rss+xml" href="/feed.xml"></head>
      <frameset cols="20%,*"><frame src=menu.htm><frame src="file/index.htm"></frameset>
      <body><h1>Station Update</h1><h2>Launch Pad</h2>
      <a href="/docs">Docs</a><A HREF=perso_rings.zip><IMG SRC=dl.gif ALT="TELECHARGER"></A></body></html>
      """
    let disc = ExtendedTools.parseDiscoveryHTML(sampleHTML, baseURL: URL(string: "https://example.com/")!)
    XCTAssertEqual(disc["title"] as? String, "Orbital News")
    XCTAssertEqual((disc["headings"] as? [String])?.count, 2)
    XCTAssertEqual((disc["feeds"] as? [String])?.first, "https://example.com/feed.xml")
    XCTAssertEqual((disc["frames"] as? [String])?.count, 2)
    XCTAssertEqual((disc["downloads"] as? [[String: String]])?.first?["url"], "https://example.com/perso_rings.zip")
    XCTAssertEqual((disc["downloads"] as? [[String: String]])?.first?["text"], "TELECHARGER")
    XCTAssertEqual((disc["links"] as? [[String: String]])?.count, 2)

    // 5. Domain filtering, web_fetch pagination/probe and JS-shell detection
    let sampleResults = [
      ["title": "A", "url": "https://www.jeuxvideo.com/a", "snippet": ""],
      ["title": "B", "url": "https://games-manuals.com/b", "snippet": ""],
      ["title": "C", "url": "https://ds.lordtry.com/file/", "snippet": ""],
    ]
    let onlyJvc = ToolRunner.filterSearchResults(
      sampleResults, allowedDomains: ["jeuxvideo.com"], blockedDomains: [], limit: 5)
    XCTAssertEqual(onlyJvc.count, 1)
    let noSpam = ToolRunner.filterSearchResults(
      sampleResults, allowedDomains: [], blockedDomains: ["games-manuals.com"], limit: 5)
    XCTAssertEqual(noSpam.count, 2)

    let longText = String(repeating: "alpha ", count: 300) + "TargetMarker: build 2002.03 " + String(repeating: "omega ", count: 300)
    let page1 = ToolRunner.presentFetchedText(
      longText, url: "https://example.com", title: "Doc", status: 200, maxChars: 600, offset: 0,
      focus: "", probe: false)
    XCTAssertEqual(page1["hasMore"] as? Bool, true)
    XCTAssertEqual(page1["nextOffset"] as? Int, 600)
    let probeHit = ToolRunner.presentFetchedText(
      longText, url: "https://example.com", title: "Doc", status: 200, maxChars: 600, offset: 0,
      focus: "TargetMarker", probe: true)
    XCTAssertEqual(probeHit["found"] as? Bool, true)
    XCTAssertTrue((probeHit["quote"] as? String ?? "").contains("2002.03"))
    XCTAssertTrue(ToolRunner.looksLikeJSShell("Just a moment...", html: "<script>cloudflare</script>"))

    // 6. All Dood-native starter skills are written cleanly with zero em dashes or LaRuche refs
    let skillDir = dir.appendingPathComponent("skills")
    SkillStore.ensureDefaults(root: skillDir)
    let folders = try fm.contentsOfDirectory(atPath: skillDir.path).sorted()
    XCTAssertEqual(folders.count, 16)
    XCTAssertTrue(Set(["project-map", "test-first", "patch-review", "paper-review", "browser-control", "computer-control"]).isSubset(of: folders))
    for slug in folders {
      let body = try String(contentsOf: skillDir.appendingPathComponent(slug).appendingPathComponent("SKILL.md"), encoding: .utf8)
      XCTAssertFalse(body.contains("\u{2014}"), "Em dash found in \(slug)")
      XCTAssertFalse(body.lowercased().contains("laruche"), "External ref found in \(slug)")
    }
  }

  func testMemoryThreeTiersSliderRebalanceAndCoreProtection() throws {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent("dood-memtier-\(UUID().uuidString)")
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: dir) }

    let store = MemoryStore(path: dir.appendingPathComponent("mem.sqlite"))
    let core = store.remember(
      scope: "shared", category: "preference",
      content: "User lives in Cannes and writes SwiftPM + Rust open-source apps.",
      source: "user", tier: "core")
    let coreId = core["id"] as? String ?? ""
    XCTAssertEqual(core["tier"] as? String, "core")

    // Add 8 hot facts for ooze
    var hotIds = [String]()
    for i in 1...8 {
      let r = store.remember(
        scope: "ooze", category: "project",
        content: "Active project milestone alpha-\(i) for Doodarium testing.",
        source: "curator", tier: "hot")
      if let id = r["id"] as? String { hotIds.append(id) }
    }

    // Lower slider to 5 -> excess 3 hot facts move cleanly into SQL archive with zero deletion
    let archived = store.rebalanceAll(maxHot: 5)
    XCTAssertEqual(archived, 3)

    let pack = store.contextPack(botId: "ooze", limit: 5)
    let coreRows = pack["core"] as? [[String: Any]] ?? []
    let hotRows = pack["hot"] as? [[String: Any]] ?? []
    XCTAssertEqual(coreRows.count, 1)
    XCTAssertEqual(coreRows.first?["id"] as? String, coreId)
    XCTAssertEqual(hotRows.count, 5)
    XCTAssertEqual(pack["archiveCount"] as? Int, 3)

    // Archived facts are STILL recallable on demand via SQL search, and repeated recall promotes back to hot
    let archivedId = hotIds.first { id in !hotRows.contains { ($0["id"] as? String) == id } }!
    let targetNum = hotIds.firstIndex(of: archivedId)! + 1
    let firstRecall = store.recall(botId: "ooze", query: "alpha-\(targetNum)", limit: 5, reinforce: true)
    XCTAssertTrue(firstRecall.contains { ($0["id"] as? String) == archivedId })
    _ = store.recall(botId: "ooze", query: "alpha-\(targetNum)", limit: 5, reinforce: true)
    let afterPromote = store.list(botId: "ooze", limit: 20)
    let promoted = afterPromote.first { ($0["id"] as? String) == archivedId }
    XCTAssertEqual(promoted?["tier"] as? String, "hot")

    // Core memory never decays or auto-archives even 60 days later
    _ = store.consolidate(now: Date().timeIntervalSince1970 + 60 * 86400, maxHotPerScope: 50)
    let afterDecay = store.list(botId: "ooze", limit: 20)
    let coreAfter = afterDecay.first { ($0["id"] as? String) == coreId }
    XCTAssertEqual(coreAfter?["tier"] as? String, "core")
    XCTAssertGreaterThanOrEqual(coreAfter?["strength"] as? Double ?? 0, 2.0)

    // User can manually pin and archive via setTier
    XCTAssertTrue(store.setTier(id: hotIds[0], tier: "core", scope: "ooze", includeShared: true))
    let pinned = store.list(botId: "ooze", limit: 20).first { ($0["id"] as? String) == hotIds[0] }
    XCTAssertEqual(pinned?["tier"] as? String, "core")
  }

  func testCodexAndGenericModelDiscoveryParsing() {
    let codexPayload: [String: Any] = [
      "models": [
        ["slug": "hidden-beta", "visibility": "hidden", "priority": 0, "supported_in_api": true],
        ["slug": "gpt-5.3-codex", "visibility": "list", "priority": 2, "supported_in_api": true],
        ["slug": "gpt-5.4", "visibility": "list", "priority": 1, "supported_in_api": true],
        ["slug": "unsupported-old", "visibility": "list", "priority": 0, "supported_in_api": false],
        ["slug": "gpt-5.4", "visibility": "list", "priority": 5, "supported_in_api": true],
      ]
    ]
    XCTAssertEqual(ProviderAuthManager.parseCodexModelList(codexPayload), ["gpt-5.4", "gpt-5.3-codex"])

    let allHidden: [String: Any] = [
      "models": [
        ["slug": "gpt-5.4-mini", "visibility": "hidden", "priority": 2],
        ["slug": "gpt-5.4", "visibility": "hidden", "priority": 1],
      ]
    ]
    XCTAssertEqual(ProviderAuthManager.parseCodexModelList(allHidden), ["gpt-5.4", "gpt-5.4-mini"])

    let xaiPayload: [String: Any] = [
      "data": [
        ["id": "grok-4-fast"],
        ["id": "grok-2-image-1212"],
        ["id": "grok-video-1"],
        ["id": "grok-4"],
      ]
    ]
    XCTAssertEqual(ProviderAuthManager.parseModelList(xaiPayload), ["grok-4-fast", "grok-4"])
  }
}
