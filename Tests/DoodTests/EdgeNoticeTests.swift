import XCTest

@testable import Dood

final class EdgeNoticeTests: XCTestCase {
  func testNoticeSizesFitTheirRow() {
    for height in [550.0, 900] {
      let display = CGRect(x: -1280, y: -40, width: 1280, height: height)
      let layout = EdgeLayout(visible: display.insetBy(dx: 20, dy: 16), count: 8)
      for left in [true, false] {
        for index in 0..<layout.count {
          let compact = layout.noticeFrame(
            display: display, index: index, left: left, eyesOnly: true)
          let normal = layout.noticeFrame(
            display: display, index: index, left: left, eyesOnly: false)
          XCTAssertEqual(compact.width * 2, normal.width)
          XCTAssertEqual(compact.height, min(layout.rowHeight, 78))
          XCTAssertEqual(normal.height, min(layout.rowHeight, 100))
          XCTAssertEqual(compact.midY, normal.midY, accuracy: 0.001)
          XCTAssertEqual(compact.midY, layout.center(of: index), accuracy: 0.001)
          XCTAssertTrue(left ? compact.minX == display.minX : compact.maxX == display.maxX)
        }
      }
    }
  }

  func testSyncDoesNotReplaceSenderWithSelection() {
    var alerts = EdgeNotices()
    alerts.update(["a", "b", "c"])
    alerts.add(sender: "b", thread: "b")
    alerts.update(["a", "b", "c"])
    XCTAssertEqual(alerts.index, 1)
    alerts.update(["b", "a", "c"])
    XCTAssertEqual(alerts.index, 0)
    alerts.read("c")
    XCTAssertEqual(alerts.index, 0)
    alerts.read("b")
    XCTAssertNil(alerts.current)
  }

  func testRecentThreadFirstAndEarlierThreadRestored() {
    var alerts = EdgeNotices()
    alerts.update(["a", "b", "c"])
    alerts.add(sender: "a", thread: "a")
    alerts.add(sender: "b", thread: "b_c")
    alerts.add(sender: "c", thread: "b_c")
    XCTAssertEqual(alerts.pending.count, 2)
    XCTAssertEqual(alerts.thread(for: 2), "b_c")
    XCTAssertNil(alerts.thread(for: 1))
    alerts.read("b_c")
    XCTAssertEqual(alerts.index, 0)
    alerts.update(["b", "c"])
    XCTAssertNil(alerts.index)
  }

  func testTimerCancellationLeavesWatcherIntact() {
    var alerts = EdgeNotices()
    alerts.update(["a", "b"])
    alerts.add(sender: "a", thread: "a", timedJob: true)
    alerts.add(sender: "b", thread: "b")
    alerts.cancelTimer()
    XCTAssertEqual(alerts.pending.count, 1)
    XCTAssertEqual(alerts.index, 1)
    alerts.update([])
    XCTAssertNil(alerts.current)
  }

  func testFilteredEdgeRosterAndLargeCountLayout() {
    var alerts = EdgeNotices()
    alerts.update(["a", "c"], all: ["a", "b", "c"])
    // Group thread with hidden bot "b" still alerts visible sender "c"
    alerts.add(sender: "c", thread: "b_c")
    XCTAssertEqual(alerts.index, 1)
    XCTAssertEqual(alerts.thread(forBotId: "c"), "b_c")
    // Hidden bot "b" appears ephemerally when notified, then disappears once read
    alerts.add(sender: "b", thread: "b")
    XCTAssertEqual(alerts.pending.count, 2)
    XCTAssertEqual(alerts.effectiveRoster, ["a", "c", "b"])
    XCTAssertEqual(alerts.index, 2)
    XCTAssertEqual(alerts.thread(forBotId: "b"), "b")
    alerts.read("b")
    XCTAssertEqual(alerts.effectiveRoster, ["a", "c"])
    XCTAssertEqual(alerts.index, 1)
    // Unknown bot still cannot trigger a notice
    alerts.add(sender: "unknown", thread: "unknown")
    XCTAssertEqual(alerts.pending.count, 1)

    let display = CGRect(x: 0, y: 0, width: 1440, height: 900)
    let layout = EdgeLayout(visible: display.insetBy(dx: 20, dy: 20), count: 12)
    XCTAssertEqual(layout.visibleCount, 8)
    let frame = layout.noticeFrame(display: display, index: 11, left: false, eyesOnly: false)
    XCTAssertTrue(display.contains(frame))

    let visible = CGRect(x: 0, y: 40, width: 1440, height: 840)
    let topLayout = EdgeLayout(visible: visible, count: 3, align: .top)
    let midLayout = EdgeLayout(visible: visible, count: 3, align: .center)
    let botLayout = EdgeLayout(visible: visible, count: 3, align: .bottom)
    XCTAssertGreaterThan(topLayout.stackMinY, midLayout.stackMinY)
    XCTAssertGreaterThan(midLayout.stackMinY, botLayout.stackMinY)
    XCTAssertTrue(topLayout.triggers(at: visible.maxY - 40))
    XCTAssertFalse(topLayout.triggers(at: visible.minY + 40))
    XCTAssertTrue(botLayout.triggers(at: visible.minY + 40))
    XCTAssertFalse(botLayout.triggers(at: visible.maxY - 40))
  }

  func testRestoreUnreadRecoversChronologicalEdgeNoticesFromSavedState() {
    var alerts = EdgeNotices()
    alerts.update(["ooze", "elistos"], all: ["ooze", "brainy", "elistos"])
    let json = """
    {
      "threads": {
        "ooze": { "unread": false, "lines": [{ "from": "ooze", "at": 300 }] },
        "elistos": { "unread": true, "lines": [{ "from": "elistos", "at": 100 }] },
        "brainy_ooze": { "unread": true, "lines": [{ "from": "ooze", "at": 150 }, { "from": "brainy", "at": 250 }] },
        "brainy": { "unread": true, "archived": true, "lines": [{ "from": "brainy", "at": 400 }] },
        "ghost": { "unread": true, "lines": [{ "from": "ghost", "at": 500 }] }
      }
    }
    """
    alerts.restoreUnread(from: json)
    XCTAssertEqual(alerts.pending.count, 2)
    XCTAssertEqual(alerts.pending[0], EdgeNotices.Notice(sender: "elistos", thread: "elistos", timedJob: false))
    XCTAssertEqual(alerts.pending[1], EdgeNotices.Notice(sender: "brainy", thread: "brainy_ooze", timedJob: false))
    // Most recent unread (hidden bot "brainy" in group thread) leads ephemerally, then falls back to "elistos" once read
    XCTAssertEqual(alerts.effectiveRoster, ["ooze", "elistos", "brainy"])
    XCTAssertEqual(alerts.current?.sender, "brainy")
    XCTAssertEqual(alerts.thread(forBotId: "brainy"), "brainy_ooze")
    alerts.read("brainy_ooze")
    XCTAssertEqual(alerts.current?.sender, "elistos")
    XCTAssertEqual(alerts.effectiveRoster, ["ooze", "elistos"])
  }

  func testDesktopWidgetPlacementClampingAndMagneticSnap() {
    let visible = CGRect(x: 0, y: 24, width: 1440, height: 850)
    for size in DesktopWidgetSize.allCases {
      let def = DesktopWidgetPlacement.defaultOrigin(for: size, visible: visible)
      let rect = CGRect(origin: def, size: size.dimensions)
      XCTAssertTrue(visible.contains(rect))
    }
    let dims = DesktopWidgetSize.medium.dimensions
    // Out-of-bounds origin clamps inside visible frame with 12pt inset
    let clamped = DesktopWidgetPlacement.clampOrigin(NSPoint(x: -500, y: 9999), size: dims, visible: visible)
    XCTAssertEqual(clamped.x, visible.minX + 12)
    XCTAssertEqual(clamped.y, visible.maxY - 12 - dims.height)
    // Near left edge snaps magnetically to visible.minX + 12
    let snapped = DesktopWidgetPlacement.snappedOrigin(NSPoint(x: 20, y: 200), size: dims, visible: visible)
    XCTAssertEqual(snapped.x, visible.minX + 12)
  }

  func testParallelTwoDoodWorktreesReviewMergeAndCleanup() async throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("dood-wt-parallel-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }

    func git(_ args: [String], in folder: String = dir.path) throws {
      let proc = Process()
      proc.executableURL = URL(fileURLWithPath: "/usr/bin/git")
      proc.arguments = args
      proc.currentDirectoryURL = URL(fileURLWithPath: folder)
      try proc.run()
      proc.waitUntilExit()
      XCTAssertEqual(proc.terminationStatus, 0, "git \(args.joined(separator: " ")) failed")
    }

    try git(["init", "-b", "main"])
    try git(["config", "user.email", "test@dood.local"])
    try git(["config", "user.name", "Dood Test"])
    try "base\n".write(to: dir.appendingPathComponent("README.md"), atomically: true, encoding: .utf8)
    try git(["add", "README.md"])
    try git(["commit", "-m", "init"])

    // Create two isolated worktrees for two Doods
    let resA = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "create", "branch": "dood/glitch", "target": "wt-glitch"],
      workspace: dir.path)
    let resB = await ToolRunner.run(
      name: "git_worktree",
      args: ["action": "create", "branch": "dood/brainy", "target": "wt-brainy"],
      workspace: dir.path)
    XCTAssertEqual(resA["ok"] as? Bool, true)
    XCTAssertEqual(resB["ok"] as? Bool, true)
    let pathA = dir.appendingPathComponent("wt-glitch").path
    let pathB = dir.appendingPathComponent("wt-brainy").path
    XCTAssertNotEqual(pathA, pathB)

    // Each Dood edits and commits in its own worktree concurrently
    try "module A\n".write(to: URL(fileURLWithPath: pathA).appendingPathComponent("a.txt"), atomically: true, encoding: .utf8)
    try git(["add", "a.txt"], in: pathA)
    try git(["commit", "-m", "feat: add a"], in: pathA)

    try "module B\n".write(to: URL(fileURLWithPath: pathB).appendingPathComponent("b.txt"), atomically: true, encoding: .utf8)
    try git(["add", "b.txt"], in: pathB)
    try git(["commit", "-m", "feat: add b"], in: pathB)

    // Review both worktrees against the same main state
    let revA = await ToolRunner.run(name: "git_worktree", args: ["action": "review", "target": "wt-glitch"], workspace: dir.path)
    let revB = await ToolRunner.run(name: "git_worktree", args: ["action": "review", "target": "wt-brainy"], workspace: dir.path)
    XCTAssertEqual(revA["ok"] as? Bool, true)
    XCTAssertEqual(revB["ok"] as? Bool, true)

    // Controlled sequential --no-ff merges onto main
    let mergeA = await ToolRunner.run(name: "git_worktree", args: ["action": "merge", "branch": "dood/glitch"], workspace: dir.path)
    let mergeB = await ToolRunner.run(name: "git_worktree", args: ["action": "merge", "branch": "dood/brainy"], workspace: dir.path)
    XCTAssertEqual(mergeA["ok"] as? Bool, true)
    XCTAssertEqual(mergeB["ok"] as? Bool, true)
    XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent("a.txt").path))
    XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent("b.txt").path))

    // Clean removal of both worktrees
    let rmA = await ToolRunner.run(name: "git_worktree", args: ["action": "remove", "target": "wt-glitch"], workspace: dir.path)
    let rmB = await ToolRunner.run(name: "git_worktree", args: ["action": "remove", "target": "wt-brainy"], workspace: dir.path)
    XCTAssertEqual(rmA["ok"] as? Bool, true)
    XCTAssertEqual(rmB["ok"] as? Bool, true)
  }

  func testDesktopWidgetClampSizeBounds() {
    let tiny = DesktopWidgetPlacement.clampSize(CGSize(width: 80, height: 40))
    XCTAssertEqual(tiny, DesktopWidgetPlacement.minSize)

    let huge = DesktopWidgetPlacement.clampSize(
      CGSize(width: 2400, height: 1800),
      visible: CGRect(x: 0, y: 0, width: 1600, height: 1000))
    XCTAssertEqual(huge, DesktopWidgetPlacement.maxSize)

    let smallScreen = DesktopWidgetPlacement.clampSize(
      CGSize(width: 900, height: 600),
      visible: CGRect(x: 0, y: 0, width: 640, height: 480))
    XCTAssertEqual(smallScreen, CGSize(width: 616, height: 456))
  }

  func testMacAppToolsInstalledAppsAndShortcutPlistAndGating() {
    let listed = MacAppTools.listInstalledApps(query: "Safari")
    XCTAssertEqual(listed["ok"] as? Bool, true)
    let apps = listed["apps"] as? [[String: Any]] ?? []
    XCTAssertTrue(apps.contains { ($0["name"] as? String)?.localizedCaseInsensitiveContains("Safari") == true })

    let plist = MacAppTools.buildShortcutPlist(actionType: "open_url", value: "https://example.com", title: "Demo")
    XCTAssertNotNil(plist)
    let actions = plist?["WFWorkflowActions"] as? [[String: Any]] ?? []
    XCTAssertEqual(actions.first?["WFWorkflowActionIdentifier"] as? String, "is.workflow.actions.openurl")
    XCTAssertNil(MacAppTools.buildShortcutPlist(actionType: "invalid_kind", value: "x"))

    let botNoMac: [String: Any] = ["id": "ooze", "packs": ["dev", "web"]]
    let botWithMac: [String: Any] = ["id": "ooze", "packs": ["dev", "web", "mac"]]
    for tool in ["mail_send", "mail_organize", "reminders_list", "notes_search", "shortcuts_create", "home_control", "list_installed_apps"] {
      XCTAssertNil(ToolAccess(name: tool, args: [:], bot: botNoMac), "\(tool) must require mac pack")
      XCTAssertNotNil(ToolAccess(name: tool, args: [:], bot: botWithMac), "\(tool) must be allowed with mac pack")
    }
  }

  func testBrowserBridgeOriginCheckAndGlowAndGating() {
    XCTAssertTrue(BrowserBridge.isAllowedOrigin("chrome-extension://\(BrowserBridge.defaultExtensionId)"))
    XCTAssertFalse(BrowserBridge.isAllowedOrigin("chrome-extension://wrongextensionid0000000000000000"))
    XCTAssertFalse(BrowserBridge.isAllowedOrigin("https://evil.example"))
    XCTAssertFalse(BrowserBridge.isAllowedOrigin(nil))

    let glow = BrowserTools.glowScript(doodName: "Ooze", accent: "#a1f944", speed: 1.0)
    XCTAssertTrue(glow.contains("__dood_glow__"))
    XCTAssertTrue(glow.contains("__doodHudRestore"))
    XCTAssertTrue(glow.contains("Ooze"))
    XCTAssertTrue(glow.contains("dood-hud-stop"))

    let botNoWeb: [String: Any] = ["id": "ooze", "name": "Ooze", "color": 2, "packs": ["dev"]]
    let botWithWeb: [String: Any] = ["id": "ooze", "name": "Ooze", "color": 2, "packs": ["web"]]
    XCTAssertNil(ToolAccess(name: "browser", args: ["action": "read"], bot: botNoWeb))
    let granted = ToolAccess(name: "browser", args: ["action": "read"], bot: botWithWeb)
    XCTAssertNotNil(granted)
    XCTAssertEqual(granted?.args["_bot_name"] as? String, "Ooze")
    XCTAssertEqual(granted?.args["_bot_color"] as? Int, 2)
  }

  func testBrowserBridgeLiveWebSocketHandshakeAndRPC() async throws {
    let port: UInt16 = 18519
    let bridge = BrowserBridge()
    bridge.start(port: port)
    defer { bridge.stop() }

    // Wait for listener ready
    for _ in 0..<25 {
      if bridge.status()["running"] as? Bool == true { break }
      try await Task.sleep(nanoseconds: 40_000_000)
    }
    XCTAssertEqual(bridge.status()["running"] as? Bool, true)

    // 1. Wrong Origin must be rejected promptly and must NOT mark bridge connected
    let cfg = URLSessionConfiguration.ephemeral
    cfg.timeoutIntervalForRequest = 3
    let session = URLSession(configuration: cfg)
    defer { session.invalidateAndCancel() }

    var badReq = URLRequest(url: URL(string: "ws://127.0.0.1:\(port)/ws/browser")!)
    badReq.setValue("https://evil.example", forHTTPHeaderField: "Origin")
    let badTask = session.webSocketTask(with: badReq)
    badTask.resume()
    do {
      _ = try await badTask.receive()
      XCTFail("Expected unauthorized origin to be rejected")
    } catch {
      // Expected handshake rejection
    }
    badTask.cancel()
    XCTAssertEqual(bridge.status()["connected"] as? Bool, false)

    // 2. Valid Chrome extension Origin connects, sends hello, and answers a live RPC command
    var goodReq = URLRequest(url: URL(string: "ws://127.0.0.1:\(port)/ws/browser")!)
    goodReq.setValue("chrome-extension://\(BrowserBridge.defaultExtensionId)", forHTTPHeaderField: "Origin")
    let goodTask = session.webSocketTask(with: goodReq)
    goodTask.resume()
    defer { goodTask.cancel(with: .normalClosure, reason: nil) }

    try await goodTask.send(.string(#"{"type":"hello","version":"0.1.0"}"#))
    for _ in 0..<25 {
      if bridge.status()["connected"] as? Bool == true { break }
      try await Task.sleep(nanoseconds: 40_000_000)
    }
    XCTAssertEqual(bridge.status()["connected"] as? Bool, true)
    XCTAssertEqual(bridge.status()["extensionVersion"] as? String, "0.1.0")

    // Responder simulating Chrome extension background.js
    let responder = Task {
      let incoming = try await goodTask.receive()
      if case .string(let txt) = incoming,
        let data = txt.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let id = obj["id"] as? Int
      {
        let reply = #"{"id":\#(id),"ok":true,"result":{"tabs":[{"tabId":42,"title":"Example"}]}}"#
        try await goodTask.send(.string(reply))
      }
    }

    let rpc = await bridge.send(action: "tabs", params: ["doodName": "Ooze"], timeout: 5)
    _ = try await responder.value
    XCTAssertEqual(rpc["ok"] as? Bool, true)
    let result = rpc["result"] as? [String: Any]
    let tabs = result?["tabs"] as? [[String: Any]]
    XCTAssertEqual(tabs?.first?["tabId"] as? Int, 42)
  }

  func testComputerControlCoordsKeycodesVisionAndGating() {
    // 1. Multi-monitor Retina coordinate conversion
    let frame = ComputerTools.CaptureFrame(
      displayID: 1, screenRank: 2,
      logicalRect: CGRect(x: -1920, y: 0, width: 1920, height: 1080),
      imageWidth: 1280, imageHeight: 720)
    let globalPt = frame.toGlobalCGPoint(imageX: 640, imageY: 360)
    XCTAssertEqual(globalPt.x, -960, accuracy: 0.5)
    XCTAssertEqual(globalPt.y, 540, accuracy: 0.5)
    let back = frame.toImagePoint(globalPt: globalPt)
    XCTAssertEqual(back.x, 640)
    XCTAssertEqual(back.y, 360)

    // 2. macOS keycode mapping (active keyboard layout aware: AZERTY/QWERTY) and screen listing
    XCTAssertNotNil(ComputerTools.macKeyCode(for: "Return"))
    XCTAssertNotNil(ComputerTools.macKeyCode(for: "Escape"))
    XCTAssertNotNil(ComputerTools.macKeyCode(for: "Command"))
    let codeA = ComputerTools.macKeyCode(for: "a")
    let codeQ = ComputerTools.macKeyCode(for: "q")
    let codeZ = ComputerTools.macKeyCode(for: "z")
    let codeW = ComputerTools.macKeyCode(for: "w")
    XCTAssertNotNil(codeA)
    XCTAssertNotNil(codeQ)
    XCTAssertNotEqual(codeA, codeQ)
    XCTAssertNotEqual(codeZ, codeW)
    XCTAssertNil(ComputerTools.macKeyCode(for: "NonExistentKey99"))
    // Non-breaking space and diacritic folding (e.g. macOS "Réglages\u{00A0}Système")
    XCTAssertEqual(
      ComputerTools.normalizeMatch("Réglages\u{00A0}Système"),
      ComputerTools.normalizeMatch("Reglages Systeme"))
    let strokeLower = ComputerTools.activeLayoutKeyStroke(forExactCharacter: "i")
    let strokeUpper = ComputerTools.activeLayoutKeyStroke(forExactCharacter: "I")
    XCTAssertNotNil(strokeLower)
    XCTAssertNotNil(strokeUpper)
    XCTAssertEqual(strokeLower?.flags.contains(.maskShift), false)
    XCTAssertEqual(strokeUpper?.flags.contains(.maskShift), true)
    // Browser eval auto-return for bare expressions vs statement blocks
    XCTAssertTrue(BrowserTools.wrapEvalScript("document.title").contains("=> ("))
    XCTAssertTrue(BrowserTools.wrapEvalScript("const a = 1; return a + 1;").contains("=> {"))
    let screens = ComputerTools.listScreens()
    XCTAssertEqual(screens["ok"] as? Bool, true)

    // 3. Multimodal vision expansion: attaches image for DeepSeek v4/Claude/OpenAI/Gemma4, strips safely for text-only DeepSeek
    XCTAssertTrue(LLMClient.supportsVision(providerId: "deepseek", baseURL: "https://api.deepseek.com", model: "deepseek-v4-flash"))
    XCTAssertFalse(LLMClient.supportsVision(providerId: "deepseek", baseURL: "https://api.deepseek.com", model: "deepseek-chat"))
    XCTAssertTrue(LLMClient.supportsVision(providerId: "anthropic", baseURL: "https://api.anthropic.com", model: "claude-sonnet-4-6"))
    XCTAssertTrue(LLMClient.supportsVision(providerId: "ollama", baseURL: "http://127.0.0.1:11434/v1", model: "gemma4:e4b"))

    // Space swipe arrival direction: moving right enters from left edge, moving left enters from right edge
    let bounds = CGRect(x: 0, y: 0, width: 1440, height: 900)
    let rightSwipe = DesktopPetMotion.spaceArrivalPlan(direction: 1, targetX: 600, panelWidth: 160, bounds: bounds)
    XCTAssertLessThan(rightSwipe.startX, bounds.minX)
    XCTAssertGreaterThan(rightSwipe.endX, rightSwipe.startX)
    let leftSwipe = DesktopPetMotion.spaceArrivalPlan(direction: -1, targetX: 600, panelWidth: 160, bounds: bounds)
    XCTAssertGreaterThan(leftSwipe.startX + 160, bounds.maxX)
    XCTAssertLessThan(leftSwipe.endX, leftSwipe.startX)

    let imgId = ComputerTools.storeVisionImage(jpegBase64: "AAAA", width: 1280, height: 720)
    let msgs: [[String: Any]] = [
      ["role": "user", "content": "Look at my screen"],
      ["role": "tool", "tool_call_id": "t1", "content": #"{"ok":true,"vision_marker":"[[DOOD_IMAGE:\#(imgId)]]"}"#],
    ]
    let forDeepSeek = LLMClient.expandOpenAIVisionMessages(msgs, supportsVision: false)
    XCTAssertEqual(forDeepSeek.count, 2)
    XCTAssertFalse((forDeepSeek[1]["content"] as? String ?? "").contains("[[DOOD_IMAGE:"))

    let forVision = LLMClient.expandOpenAIVisionMessages(msgs, supportsVision: true)
    XCTAssertEqual(forVision.count, 3)
    XCTAssertEqual(forVision[2]["role"] as? String, "user")
    let parts = forVision[2]["content"] as? [[String: Any]]
    XCTAssertEqual(parts?.count, 2)
    XCTAssertEqual(parts?[1]["type"] as? String, "image_url")

    // 4. ToolAccess requires mac pack and attaches Dood identity
    let botNoMac: [String: Any] = ["id": "ooze", "name": "Ooze", "color": 1, "packs": ["web"]]
    let botWithMac: [String: Any] = ["id": "ooze", "name": "Ooze", "color": 1, "packs": ["mac"]]
    XCTAssertNil(ToolAccess(name: "computer", args: ["action": "screens"], bot: botNoMac))
    let ok = ToolAccess(name: "computer", args: ["action": "screens"], bot: botWithMac)
    XCTAssertNotNil(ok)
    XCTAssertEqual(ok?.args["_bot_name"] as? String, "Ooze")
    XCTAssertEqual(ok?.args["_bot_color"] as? Int, 1)
  }
}
