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
}
