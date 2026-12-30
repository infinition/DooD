import NaturalLanguage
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
  func testMediaCheckpoint() throws {
    let dir = try sample()
    let db = try DocumentIndex(url:dir.appendingPathComponent("index.sqlite"))
    let root = try db.grant(dir,bot:"bot")
    try db.checkpoint(root,"film.mp4","v1",0,[Passage(locator:"00:06:01,120",text:"film")])
    let chunk = try db.resume(root,"film.mp4","v1")
    XCTAssertEqual(DocumentReader.seconds(chunk[0][0].locator),361.12)
    XCTAssertTrue(try db.resume(root,"film.mp4","v2").isEmpty)
    try db.checkpoint(root,"film.mp4","v2",0,[])
    try db.revoke(root,bot:"bot")
    XCTAssertTrue(try db.partialFiles(root).isEmpty)
  }

  func testWorkbookIncludesLaterSheets() throws {
    let dir=try sample()
    let sheets=dir.appendingPathComponent("xl/worksheets")
    try FileManager.default.createDirectory(at:sheets,withIntermediateDirectories:true)
    try "<sst><si><t>Jupiter</t></si></sst>".write(to:dir.appendingPathComponent("xl/sharedStrings.xml"),atomically:true,encoding:.utf8)
    for n in 1...3 {
      try "<worksheet><row><c t=\"s\"><v>0</v></c><c><v>\(n)</v></c></row></worksheet>".write(
        to:sheets.appendingPathComponent("sheet\(n).xml"),atomically:true,encoding:.utf8)
    }
    let zip=Process()
    zip.currentDirectoryURL=dir
    zip.executableURL=URL(fileURLWithPath:"/usr/bin/zip")
    zip.arguments=["-qr","test.xlsx","xl"]
    try zip.run()
    zip.waitUntilExit()
    let rows=try OfficeReader.extract(dir.appendingPathComponent("test.xlsx"))
    XCTAssertEqual(rows.count,3)
    XCTAssertTrue(rows.last!.text.contains("Jupiter"))
    XCTAssertTrue(rows.last!.text.contains("3"))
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
    XCTAssertTrue(try db.search(bot: "A", text: "AZ8724", members: ["A", "B"]).isEmpty)
    _ = try db.grant(root, bot: "B")
    XCTAssertEqual(try db.search(bot: "A", text: "AZ8724", members: ["A", "B"]).count, 1)
    try db.revoke(id, bot: "A")
    XCTAssertTrue(try db.search(bot: "A", text: "AZ8724").isEmpty)
    XCTAssertEqual(try db.search(bot: "B", text: "AZ8724").count, 1)
    try "remplacé".write(to: file, atomically: true, encoding: .utf8)
    XCTAssertTrue(try db.search(bot: "B", text: "AZ8724").isEmpty)
    try db.revoke(id, bot: "B")
    XCTAssertEqual(try db.counts(id)["parts"], 0)
  }
  func testSingleGrantNeverExpands() async throws {
    let root = try sample()
    let db = DocumentLibrary(location: root.appendingPathComponent("test.sqlite"))
    let file = root.appendingPathComponent("notes.txt")
    try "onlythis 1234".write(to: file, atomically: true, encoding: .utf8)
    try "private 5678".write(to: root.appendingPathComponent("neighbor.txt"), atomically: true, encoding: .utf8)
    func count() async throws -> Int? {
      for _ in 0..<300 {
        let report = await db.request(bot: "a", action: "status")
        if let item = (report["folders"] as? [[String: Any]])?.first, item["running"] as? Bool == false {
          return (item["counts"] as? [String: Int])?["files"]
        }
        try await Task.sleep(nanoseconds: 20_000_000)
      }
      return nil
    }
    _ = await db.request(bot: "a", action: "add", url: file)
    let before = try await count()
    XCTAssertEqual(before, 1)
    try FileManager.default.removeItem(at: file)
    try FileManager.default.createDirectory(at: file, withIntermediateDirectories: false)
    try "private 5678".write(to: file.appendingPathComponent("secret.txt"), atomically: true, encoding: .utf8)
    _ = await db.request(bot: "a", action: "refresh", root: 1)
    let after = try await count()
    XCTAssertEqual(after, 0)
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
  func testSharedInventoryAndSkippedFiles() async throws {
    let base = try sample()
    let folder = base.appendingPathComponent("books", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let dbURL = base.appendingPathComponent("index.sqlite")
    let db = try DocumentIndex(url: dbURL, semantic: false)
    let root = try db.grant(folder, bot: "a")
    XCTAssertEqual(try db.grant(folder, bot: "b"), root)
    for i in 0..<27 {
      try db.replace(
        root, path: "sub/Volume-\(i).txt", stamp: "1", parts: Passage.split("test", at: ""))
    }
    try db.replace(root, path: "empty.pdf", stamp: "2", parts: [])
    let library = DocumentLibrary(location: dbURL)
    let denied = await library.request(bot: "c", action: "inventory", root: root, text: "{}")
    XCTAssertEqual(denied["ok"] as? Bool, false)
    let list = await library.request(
      bot: "b", action: "inventory", root: root, text: #"{"filter":"volume","offset":25}"#)
    XCTAssertEqual(list["total"] as? Int, 27)
    XCTAssertEqual((list["items"] as? [[String: Any]])?.count, 2)
    let skipped = await library.request(
      bot: "a", action: "inventory", root: root, text: #"{"skipped":true}"#)
    XCTAssertEqual((skipped["items"] as? [[String: Any]])?.first?["path"] as? String, "empty.pdf")
    XCTAssertEqual(try db.counts(root)["skipped"], 1)
    try db.replace(root, path: "empty.pdf", stamp: "2", parts: Passage.split("text", at: ""))
    XCTAssertEqual(try db.counts(root)["skipped"], 0)
    XCTAssertEqual(try db.counts(root)["files"], 28)
    let invalid = await library.request(bot: "c", action: "share", root: root, recipients: ["c"])
    XCTAssertEqual(invalid["ok"] as? Bool, false)
    let empty = await library.request(bot: "a", action: "share", root: root, recipients: [])
    XCTAssertEqual(empty["ok"] as? Bool, false)
    XCTAssertEqual(try db.members(root), ["a", "b"])
    let shared = await library.request(
      bot: "a", action: "share", root: root, recipients: ["b", "c", "c"])
    XCTAssertEqual(shared["ok"] as? Bool, true)
    XCTAssertEqual(try db.members(root), ["b", "c"])
    let revoked = await library.request(bot: "a", action: "inventory", root: root, text: "{}")
    XCTAssertEqual(revoked["ok"] as? Bool, false)
    XCTAssertEqual(try db.counts(root)["files"], 28)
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
  func testFolderEventsAndRestart() async throws {
    let dir = try sample()
    let root = dir.appendingPathComponent("books", isDirectory: true)
    let sub = root.appendingPathComponent("box", isDirectory: true)
    try FileManager.default.createDirectory(at: sub, withIntermediateDirectories: true)
    let index = dir.appendingPathComponent("library.sqlite")
    var library = DocumentLibrary(location: index)
    func folder(_ action: String) async throws -> [String: Any] {
      let reply = await library.request(bot: "a", action: action, root: 1, url: root)
      return try XCTUnwrap((reply["folders"] as? [[String: Any]])?.first)
    }
    func expectFiles(_ n: Int) async throws {
      for _ in 0..<90 {
        let report = try await folder("status")
        if report["running"] as? Bool == false, (report["counts"] as? [String: Int])?["files"] == n
        {
          return
        }
        try await Task.sleep(nanoseconds: 100_000_000)
      }
      XCTFail("files \(n)")
    }
    let initial = try await folder("add")
    XCTAssertEqual(initial["automatic"] as? Bool, false)
    try await expectFiles(0)
    let denied = await library.request(bot: "b", action: "enable", root: 1)
    XCTAssertEqual(denied["ok"] as? Bool, false)
    let enabled = try await folder("enable")
    XCTAssertEqual(enabled["automatic"] as? Bool, true)
    try await expectFiles(0)
    let file = sub.appendingPathComponent("nested.txt")
    try "La facture QX496 couvre les repas du mois de juillet.".write(
      to: file, atomically: true, encoding: .utf8)
    try await expectFiles(1)
    let grants = await library.grantedBots()
    XCTAssertEqual(grants, ["a"])
    let hit = await library.request(bot: "a", action: "search", text: "QX496")
    XCTAssertEqual((hit["hits"] as? [[String: Any]])?.first?["name"] as? String, "nested.txt")
    if NLEmbedding.sentenceEmbedding(for: .french) != nil {
      let status = try await folder("status")
      XCTAssertEqual((status["counts"] as? [String: Int])?["vectors"], 1)
    }
    try FileManager.default.removeItem(at: file)
    try await expectFiles(0)
    library = DocumentLibrary(location: index)
    try "offline change".write(to: file, atomically: true, encoding: .utf8)
    await library.restore()
    try await expectFiles(1)
    let stopped = try await folder("disable")
    XCTAssertEqual(stopped["automatic"] as? Bool, false)
    let db = try DocumentIndex(url: index)
    XCTAssertTrue(try db.automaticFolders().isEmpty)
  }
  func testTenThousandDocuments() throws {
    let root = try sample()
    let measure = ProcessInfo.processInfo.environment["DOOD_BENCH_DOCUMENTS"] == "1"
    let db = try DocumentIndex(url: root.appendingPathComponent("test.sqlite"), semantic: measure)
    let id = try db.grant(root, bot: "scale")
    let started = Date()
    for n in 0..<10000 {
      let file = root.appendingPathComponent("\(n).txt")
      let text =
        "Facture pour la location d’une voiture en septembre. Référence REF\(n). Montant \(n+18) euros."
      try text.write(to: file, atomically: false, encoding: .utf8)
      let stamp = try XCTUnwrap(DocumentIndex.stamp(file))
      try db.replace(
        id, path: file.lastPathComponent, stamp: stamp,
        parts: [Passage(locator: "p. 1", text: text)])
    }
    let counts = try db.counts(id)
    XCTAssertEqual(counts["files"], 10000)
    let indexed = Date()
    let lookups = measure ? 10 : 1
    for i in 0..<lookups {
      let ref = 9999 - i * 701
      XCTAssertEqual(
        try db.search(bot: "scale", text: "REF\(ref)").first?["name"] as? String, "\(ref).txt")
    }
    if measure {
      print(
        "documents=\(counts) index_s=\(indexed.timeIntervalSince(started)) query_ms=\(Date().timeIntervalSince(indexed)*1000/Double(lookups))"
      )
    }
  }
  func testTopicsAndFileFilterSearch() throws {
    let root = try sample()
    let subA = root.appendingPathComponent("survie", isDirectory: true)
    let subB = root.appendingPathComponent("capgemini", isDirectory: true)
    try FileManager.default.createDirectory(at: subA, withIntermediateDirectories: true)
    try FileManager.default.createDirectory(at: subB, withIntermediateDirectories: true)
    let fA = subA.appendingPathComponent("seymour.txt")
    let fB = subB.appendingPathComponent("Dossier_PRPA.md")
    try "Pomme de terre et choux d'hiver pour le potager".write(to: fA, atomically: true, encoding: .utf8)
    try "Accord GEPPMM et dispositif PRPA individuel".write(to: fB, atomically: true, encoding: .utf8)
    let db = try DocumentIndex(url: root.appendingPathComponent("topics.sqlite"), semantic: false)
    let id = try db.grant(root, bot: "ooze")
    try db.replace(id, path: "survie/seymour.txt", stamp: try XCTUnwrap(DocumentIndex.stamp(fA)), parts: Passage.split("Pomme de terre et choux d'hiver pour le potager", at: "p. 1"))
    try db.replace(id, path: "capgemini/Dossier_PRPA.md", stamp: try XCTUnwrap(DocumentIndex.stamp(fB)), parts: Passage.split("Accord GEPPMM et dispositif PRPA individuel", at: "§29"))
    let topics = try db.topics(bot: "ooze")
    XCTAssertEqual(topics.count, 1)
    XCTAssertTrue(topics[0].contains("capgemini"))
    XCTAssertTrue(topics[0].contains("survie"))
    let filtered = try db.search(bot: "ooze", text: "PRPA potager", limit: 5, fileFilter: "Dossier_PRPA")
    XCTAssertEqual(filtered.count, 1)
    XCTAssertEqual(filtered[0]["name"] as? String, "Dossier_PRPA.md")
  }
}
