import XCTest

@testable import Dood

final class EdgeLayoutTests: XCTestCase {
  func testFixedStackAndNoticePositions() {
    for n in 1...8 {
      for h in [560.0, 930, 1440] {
        let area = CGRect(x: -1200, y: -80, width: 1200, height: h)
        let layout = EdgeLayout(visible: area, count: n)
        XCTAssertFalse(layout.triggers(at: area.maxY - 20))
        XCTAssertFalse(layout.triggers(at: area.minY + 20))
        XCTAssertTrue(layout.triggers(at: area.midY))
        for i in 0..<n {
          XCTAssertEqual(
            layout.center(of: i),
            area.midY + layout.stackHeight / 2 - (CGFloat(i) + 0.5) * layout.rowHeight,
            accuracy: 0.01)
          XCTAssertTrue(area.contains(CGPoint(x: -12, y: layout.center(of: i))))
        }
      }
    }
  }

  func testMenuBarPopoverPlacementAndEdgeClamping() {
    let display = CGRect(x: 0, y: 0, width: 1512, height: 944)
    let centerAnchor = CGRect(x: 740, y: 944, width: 32, height: 24)
    let centered = MenuBarLayout(visible: display, anchor: centerAnchor).panelFrame()
    XCTAssertEqual(centered.midX, centerAnchor.midX, accuracy: 1)
    XCTAssertEqual(centered.maxY, display.maxY - 6, accuracy: 1)

    let rightAnchor = CGRect(x: 1470, y: 944, width: 32, height: 24)
    let clampedRight = MenuBarLayout(visible: display, anchor: rightAnchor).panelFrame()
    XCTAssertLessThanOrEqual(clampedRight.maxX, display.maxX - 8)
    XCTAssertGreaterThanOrEqual(clampedRight.minX, display.minX + 8)

    let secondary = CGRect(x: -1440, y: 0, width: 1440, height: 875)
    let leftAnchor = CGRect(x: -1430, y: 875, width: 28, height: 24)
    let clampedLeft = MenuBarLayout(visible: secondary, anchor: leftAnchor).panelFrame()
    XCTAssertGreaterThanOrEqual(clampedLeft.minX, secondary.minX + 8)
    XCTAssertGreaterThanOrEqual(clampedLeft.minY, secondary.minY + 8)
  }

  func testLLMURLBuilderNormalizesEndpoints() {
    XCTAssertEqual(
      LLMURLBuilder.completionsURL(baseURL: "https://api.deepseek.com")?.absoluteString,
      "https://api.deepseek.com/v1/chat/completions")
    XCTAssertEqual(
      LLMURLBuilder.completionsURL(baseURL: "https://api.openai.com/v1/")?.absoluteString,
      "https://api.openai.com/v1/chat/completions")
    XCTAssertEqual(
      LLMURLBuilder.completionsURL(baseURL: "http://127.0.0.1:8001/v1/chat/completions")?
        .absoluteString,
      "http://127.0.0.1:8001/v1/chat/completions")
    XCTAssertTrue(LLMURLBuilder.isLocalEndpoint("http://127.0.0.1:11434/v1"))
    XCTAssertFalse(LLMURLBuilder.isLocalEndpoint("https://api.deepseek.com"))
  }

  func testToolRunnerParsesSearchAndReadableHTML() {
    let ddg = """
      <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fswift.org%2F&amp;rut=1">Swift.org &amp; Docs</a>
      <a class="result__snippet">The <b>Swift</b> programming language.</a>
      """
    let parsed = ToolRunner.parseDuckDuckGoHTML(ddg, limit: 5)
    XCTAssertEqual(parsed.count, 1)
    XCTAssertEqual(parsed[0]["url"], "https://swift.org/")
    XCTAssertEqual(parsed[0]["title"], "Swift.org & Docs")
    XCTAssertEqual(parsed[0]["snippet"], "The Swift programming language.")

    let text = ToolRunner.htmlToReadableText(
      "<html><head><style>body{}</style></head><body><h1>Hello</h1><script>bad()</script><p>World &amp; Dood</p></body></html>"
    )
    XCTAssertEqual(text, "Hello\nWorld & Dood")
  }

  func testWorkspaceResolutionTruncationEditAndUndo() async throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("dood-test-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }

    XCTAssertEqual(
      ToolRunner.resolvePath("src/app.js", workspace: dir.path),
      dir.appendingPathComponent("src/app.js").path)
    XCTAssertEqual(ToolRunner.resolvePath("", workspace: dir.path), dir.path)

    let longText = String(repeating: "A", count: 300) + String(repeating: "B", count: 300)
    let truncated = ToolRunner.truncateHeadTail(longText, maxChars: 200)
    XCTAssertTrue(truncated.contains("omitted"))
    XCTAssertTrue(truncated.hasPrefix("AAA"))
    XCTAssertTrue(truncated.hasSuffix("BBB"))

    let fileURL = dir.appendingPathComponent("hello.txt")
    try "line one\nalpha beta\nline three\n".write(to: fileURL, atomically: true, encoding: .utf8)

    let editRes = await ToolRunner.run(
      name: "edit_file",
      args: [
        "path": "hello.txt",
        "old_text": "alpha beta",
        "new_text": "gamma delta",
      ],
      workspace: dir.path)
    XCTAssertEqual(editRes["ok"] as? Bool, true)
    let checkpointId = try XCTUnwrap(editRes["checkpointId"] as? String)
    XCTAssertEqual(
      try String(contentsOf: fileURL, encoding: .utf8),
      "line one\ngamma delta\nline three\n")

    let undoRes = CheckpointStore.shared.undo(id: checkpointId)
    XCTAssertEqual(undoRes["ok"] as? Bool, true)
    XCTAssertEqual(
      try String(contentsOf: fileURL, encoding: .utf8),
      "line one\nalpha beta\nline three\n")
  }

  func testSkillFrontmatterParser() {
    let md = """
      ---
      name: Swift Lint
      description: Verify Swift builds and tests cleanly
      ---

      # Steps
      Run swift test.
      """
    let parsed = SkillStore.parseFrontmatter(md, fallbackSlug: "swift-lint")
    XCTAssertEqual(parsed.name, "Swift Lint")
    XCTAssertEqual(parsed.description, "Verify Swift builds and tests cleanly")
  }

  func testMultiProviderURLsAndOAuthJWTClaims() {
    XCTAssertEqual(
      LLMURLBuilder.completionsURL(baseURL: "https://generativelanguage.googleapis.com/v1beta/openai")?
        .absoluteString,
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
    XCTAssertEqual(
      LLMURLBuilder.anthropicMessagesURL(baseURL: "https://api.anthropic.com")?.absoluteString,
      "https://api.anthropic.com/v1/messages")
    XCTAssertEqual(
      LLMURLBuilder.codexResponsesURL(baseURL: "https://chatgpt.com/backend-api/codex")?.absoluteString,
      "https://chatgpt.com/backend-api/codex/responses")
    XCTAssertTrue(LLMURLBuilder.isLocalEndpoint("http://192.168.1.27:11434/v1"))

    let claimsJSON = #"{"https://api.openai.com/auth":{"chatgpt_account_id":"acct_dood"},"exp":9999999999}"#
    let payload = Data(claimsJSON.utf8).base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
    let jwt = "eyJhbGciOiJub25lIn0.\(payload).sig"
    XCTAssertEqual(ProviderAuthManager.codexAccountID(from: jwt), "acct_dood")
    XCTAssertFalse(ProviderAuthManager.isTokenExpiring(jwt, skewSeconds: 120))
    let headers = ProviderAuthManager.codexHeaders(accessToken: jwt)
    XCTAssertEqual(headers["originator"], "codex_cli_rs")
    XCTAssertEqual(headers["ChatGPT-Account-ID"], "acct_dood")

    let parsedModels = ProviderAuthManager.parseModelList([
      "data": [
        ["id": "grok-4-fast"],
        ["id": "grok-2-imagine"],
        ["id": "claude-sonnet-4-6"],
      ]
    ])
    XCTAssertEqual(parsedModels, ["grok-4-fast", "claude-sonnet-4-6"])
  }

  func testMemoryStoreFTS5HebbianAndSupersede() throws {
    let tmp = FileManager.default.temporaryDirectory
      .appendingPathComponent("dood-mem-\(UUID().uuidString).sqlite")
    defer { try? FileManager.default.removeItem(at: tmp) }
    let store = MemoryStore(path: tmp)

    let r1 = store.remember(scope: "ooze", category: "preference", content: "User prefers SwiftPM without Xcode project files")
    XCTAssertEqual(r1["ok"] as? Bool, true)
    let id1 = try XCTUnwrap(r1["id"] as? String)

    let r2 = store.remember(scope: "shared", category: "project", content: "Doodarium uses strict EN and FR locale parity")
    XCTAssertEqual(r2["ok"] as? Bool, true)

    let r3 = store.remember(scope: "brainy", category: "fact", content: "Brainy private architecture note")
    XCTAssertEqual(r3["ok"] as? Bool, true)

    // Ooze recalls its private + shared facts, never Brainy's private facts
    let recalled = store.recall(botId: "ooze", query: "SwiftPM locale", limit: 5, reinforce: true)
    let contents = recalled.compactMap { $0["content"] as? String }
    XCTAssertTrue(contents.contains("User prefers SwiftPM without Xcode project files"))
    XCTAssertTrue(contents.contains("Doodarium uses strict EN and FR locale parity"))
    XCTAssertFalse(contents.contains("Brainy private architecture note"))

    // Supersede replaces old fact in search results
    let r4 = store.remember(
      scope: "ooze", category: "preference",
      content: "User prefers SwiftPM with zero warnings", supersedeId: id1)
    XCTAssertEqual(r4["ok"] as? Bool, true)
    let afterSupersede = store.list(botId: "ooze")
    let afterContents = afterSupersede.compactMap { $0["content"] as? String }
    XCTAssertFalse(afterContents.contains("User prefers SwiftPM without Xcode project files"))
    XCTAssertTrue(afterContents.contains("User prefers SwiftPM with zero warnings"))

    // Forget removes the fact
    let id4 = try XCTUnwrap(r4["id"] as? String)
    XCTAssertTrue(store.forget(id: id4, scope: "ooze"))
    XCTAssertFalse(store.list(botId: "ooze").compactMap { $0["id"] as? String }.contains(id4))
  }
}
