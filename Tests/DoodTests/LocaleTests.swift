import Foundation
import XCTest

final class LocaleTests: XCTestCase {
  let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Web")
  func testLocales() throws {
    func read(_ lang: String) throws -> [String: String] {
      let url = root.appendingPathComponent("locales/\(lang).json")
      return try JSONDecoder().decode([String: String].self, from: Data(contentsOf: url))
    }
    let en = try read("en")
    let fr = try read("fr")
    XCTAssertEqual(Set(en.keys), Set(fr.keys))
    for dict in [en, fr] {
      XCTAssertTrue(dict.values.allSatisfy { !$0.isEmpty })
      for plural in ["One", "Other"] {
        XCTAssertTrue(dict["count" + plural]?.contains("{n}") == true)
      }
      for (place,count) in ["lab":5,"station":5,"port":5,"garden":5,"shared":9,"room":6] {
        for i in 0..<count { XCTAssertNotNil(dict["nimboStory_"+place+String(i)]) }
      }
      for key in ["pet","kitchen","sport","stars"] { XCTAssertNotNil(dict["nimboStory_"+key]) }
      for i in 0..<27 { XCTAssertNotNil(dict["use\(i)"]) }
    }
    for file in [
      "app.js", "life.js", "activity.js", "pods.js", "commons.js", "rig.js", "habits.js", "decor.js",
      "exchange.js", "sessions.js", "inbox.js", "timeline.js", "schedule.js", "runtime.js", "continuity.js", "documents.js", "identity.js", "tales.js", "markdown.js", "agent.js", "portraits.js", "incubator.js", "vector.js", "catalog.js", "social.js", "edge.js",
    ] {
      let code = try String(contentsOf: root.appendingPathComponent(file), encoding: .utf8)
      for match in code.matches(of: try Regex("[^a-zA-Z]t\\('([a-zA-Z]+)'\\)")) {
        let key = String(code[match.range].dropFirst(4).dropLast(2))
        XCTAssertNotNil(fr[key], key)
      }
    }
  }
}
