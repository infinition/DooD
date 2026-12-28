import PDFKit
import XCTest

@testable import Dood

final class DocumentTests: XCTestCase {
  func sample() throws -> URL {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(
      UUID().uuidString, isDirectory: true
    ).resolvingSymlinksInPath()
    try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    addTeardownBlock { try? FileManager.default.removeItem(at: url) }
    return url
  }
  func testIsolationDeletionAndStaleness() throws {
    let root = try sample()
    let db = try DocumentIndex(url: root.appendingPathComponent("test.sqlite"))
    let file = root.appendingPathComponent("invoice.txt")
    let content =
      "La facture du mois de septembre pour la location de la voiture porte le numéro AZ8724."
    try content.write(to: file, atomically: true, encoding: .utf8)
    let id = try db.grant(root, bot: "A")
    let stamp = try XCTUnwrap(DocumentIndex.stamp(file))
    try db.replace(id, path: "invoice.txt", stamp: stamp, parts: Passage.split(content, at: "p. 7"))
    XCTAssertEqual(try db.search(bot: "A", text: "AZ8724").first?["locator"] as? String, "p. 7")
    XCTAssertTrue(try db.search(bot: "B", text: "AZ8724").isEmpty)
    if try db.counts(id)["vectors"] == 1 {
      XCTAssertFalse(
        try db.search(bot: "A", text: "Le prix de la voiture en location au mois de septembre")
          .isEmpty)
    }
    _ = try db.grant(root, bot: "B")
    try db.revoke(id, bot: "A")
    XCTAssertTrue(try db.search(bot: "A", text: "AZ8724").isEmpty)
    XCTAssertEqual(try db.search(bot: "B", text: "AZ8724").count, 1)
    try "remplacé".write(to: file, atomically: true, encoding: .utf8)
    XCTAssertTrue(try db.search(bot: "B", text: "AZ8724").isEmpty)
    try db.revoke(id, bot: "B")
    XCTAssertEqual(try db.counts(id)["parts"], 0)
  }
  func testScanAndRefresh() async throws {
    let root = try sample()
    let db = DocumentLibrary(location: root.appendingPathComponent("test.sqlite"))
    let file = root.appendingPathComponent("tutorial.srt")
    try "1\n00:04:23,000 --> 00:04:25,000\nUn exemple unique XY526\n".write(
      to: file, atomically: true, encoding: .utf8)
    try "jamais".write(
      to: root.appendingPathComponent(".env.txt"), atomically: true, encoding: .utf8)
    let result = await db.request(bot: "a", action: "add", url: root)
    XCTAssertEqual(result["ok"] as? Bool, true)
    func waitForIndex() async throws {
      for _ in 0..<300 {
        let report = await db.request(bot: "a", action: "status")
        if (report["folders"] as? [[String: Any]])?.first?["running"] as? Bool == false { return }
        try await Task.sleep(nanoseconds: 20_000_000)
      }
      XCTFail()
    }
    try await waitForIndex()
    let answer = await db.request(bot: "a", action: "search", text: "XY526")
    let first = (answer["hits"] as? [[String: Any]])?.first
    XCTAssertEqual(first?["locator"] as? String, "00:04:23,000")
    try FileManager.default.removeItem(at: file)
    _ = await db.request(bot: "a", action: "refresh", root: 1)
    try await waitForIndex()
    let report = await db.request(bot: "a", action: "status")
    let counts = (report["folders"] as? [[String: Any]])?.first?["counts"] as? [String: Int]
    XCTAssertEqual(counts?["files"], 0)
  }
  func testSemanticWithoutSharedTerms() throws {
    let root = try sample()
    let db = try DocumentIndex(url: root.appendingPathComponent("index.sqlite"))
    let id = try db.grant(root, bot: "bot")
    let file = root.appendingPathComponent("A.txt")
    try "fixture".write(to: file, atomically: true, encoding: .utf8)
    let stamp = try XCTUnwrap(DocumentIndex.stamp(file))
    try db.replace(
      id, path: "A.txt", stamp: stamp,
      parts: [Passage(locator: "", text: "A small dog is playing with a ball in the park.")])
    guard try db.counts(id)["vectors"] == 1 else { throw XCTSkip("NLEmbedding") }
    let hits = try db.search(bot: "bot", text: "puppy running outdoors")
    XCTAssertEqual(hits.first?["name"] as? String, "A.txt")
    XCTAssertTrue(try db.search(bot: "bot", text: "our mortgage is too expensive").isEmpty)
  }
  func testPDFPage() async throws {
    let root = try sample()
    let url = root.appendingPathComponent("document.pdf")
    var rect = CGRect(x: 0, y: 0, width: 440, height: 540)
    let context = try XCTUnwrap(CGContext(url as CFURL, mediaBox: &rect, nil))
    for line in ["Sommaire", "Facture ZQ9027"] {
      context.beginPDFPage(nil)
      let text = NSAttributedString(
        string: line, attributes: [.font: NSFont.systemFont(ofSize: 16)])
      context.textPosition = CGPoint(x: 40, y: 430)
      CTLineDraw(CTLineCreateWithAttributedString(text), context)
      context.endPDFPage()
    }
    context.closePDF()
    let parts = await DocumentReader.extract(url, model: nil)
    XCTAssertEqual(parts.first(where: { $0.text.contains("ZQ9027") })?.locator, "p. 2")
  }
  func testTenThousandDocuments() throws {
    let root = try sample()
    let db = try DocumentIndex(url: root.appendingPathComponent("test.sqlite"), semantic: false)
    let id = try db.grant(root, bot: "scale")
    let file = root.appendingPathComponent("9999.txt")
    try "test".write(to: file, atomically: true, encoding: .utf8)
    let stamp = try XCTUnwrap(DocumentIndex.stamp(file))
    for n in 0..<10000 {
      try db.replace(
        id, path: "\(n).txt", stamp: stamp,
        parts: [Passage(locator: "p. 1", text: "Référence facture REF\(n)")])
    }
    XCTAssertEqual(try db.counts(id)["files"], 10000)
    XCTAssertEqual(
      try db.search(bot: "scale", text: "REF9999").first?["name"] as? String, "9999.txt")
  }
}
