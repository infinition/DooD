import Foundation
import XCTest

@testable import Dood

final class AccessTests: XCTestCase {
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
}
