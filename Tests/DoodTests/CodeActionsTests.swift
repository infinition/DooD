import WebKit
import XCTest
@testable import Dood

final class CodeActionsTests: XCTestCase {
  func testActualLines() {
    func delta(_ from:String, _ to:String) -> LineDelta? {
      LineDelta.count(Data(from.utf8),Data(to.utf8))
    }
    XCTAssertEqual(delta("", "one\ntwo\n"),LineDelta(added:2,removed:0))
    XCTAssertEqual(delta("a\nb\nc\n","a\nc\n"),LineDelta(added:0,removed:1))
    XCTAssertEqual(delta("a x x","a y y"),LineDelta(added:1,removed:1))
    XCTAssertEqual(delta("a\n","a\n"),LineDelta(added:0,removed:0))
    let body = (0...2300).map(String.init).joined(separator:"\n")
    XCTAssertEqual(delta("x\n"+body+"\ny","z\n"+body+"\ns"),LineDelta(added:2,removed:2))
  }

  func testImageRouting() async throws {
    let source = URL(fileURLWithPath:#filePath).deletingLastPathComponent().deletingLastPathComponent()
      .deletingLastPathComponent().appendingPathComponent("Web/icon.png")
    let file = await ChatAttachment.read(source)
    let jpeg = try XCTUnwrap(file?["jpeg"] as? String)
    let msg: [[String:Any]] = [["role":"user","content":"test","doodImages":[jpeg]]]
    let visual = LLMClient.expandOpenAIVisionMessages(msg,supportsVision:true)
    XCTAssertEqual((visual.first?["content"] as? [[String:Any]])?.last?["type"] as? String,"image_url")
    let plain = LLMClient.expandOpenAIVisionMessages(msg,supportsVision:false)
    XCTAssertNil(plain.first?["doodImages"])
    XCTAssertTrue(plain.first?["content"] is String)
  }

  @MainActor
  func testTerminalInTemporaryProject() async throws {
    _ = NSApplication.shared
    let view = WKWebView(frame:CGRect(x:0,y:0,width:400,height:300))
    let host = NSWindow(contentRect:view.frame,styleMask:.borderless,backing:.buffered,defer:false)
    host.contentView = view
    view.loadHTMLString("<script>window.terminalOutput=(id,text,status)=>{window.result=[text,status]}</script>",baseURL:nil)
    for _ in 0..<50 where view.isLoading { try await Task.sleep(nanoseconds:20_000_000) }
    let terminal = ChatTerminal()
    let root = FileManager.default.temporaryDirectory.path
    terminal.handle(["id":"test","op":"run","text":"printf dood_ok","workspace":root],
      in:view,bot:["id":"test","packs":["dev"],"workspace":root])
    defer { terminal.stop() }
    for _ in 0..<60 {
      try await Task.sleep(nanoseconds:50_000_000)
      if let row = try await view.evaluateJavaScript("window.result || []") as? [Any],
         let status = row.last as? Int, status != -1 {
        XCTAssertEqual(status,0)
        XCTAssertEqual(row.first as? String,"dood_ok")
        return
      }
    }
    XCTFail("No terminal output")
  }

  @MainActor
  func testPreviewIsolated() async throws {
    _ = NSApplication.shared
    let preview = HTMLPreview()
    let host = NSWindow(contentRect:CGRect(x:0,y:0,width:800,height:580),styleMask:.titled,backing:.buffered,defer:false)
    host.alphaValue = 0
    host.orderBack(nil)
    defer { host.orderOut(nil) }
    preview.show("<p>fixture</p><script>document.body.innerText='bad'</script>",on:host,title:"test")
    let sheet = try XCTUnwrap(host.attachedSheet)
    defer {host.endSheet(sheet)}
    let view = try XCTUnwrap(sheet.contentView as? WKWebView)
    var body = ""
    for _ in 0..<200 {
      body = (try? await view.evaluateJavaScript("document.readyState === 'complete' ? document.body?.innerText : ''")) as? String ?? ""
      if !body.isEmpty { break }
      try await Task.sleep(nanoseconds:50_000_000)
    }
    XCTAssertEqual(body,"fixture")
    XCTAssertFalse(view.configuration.defaultWebpagePreferences.allowsContentJavaScript)
  }
}
