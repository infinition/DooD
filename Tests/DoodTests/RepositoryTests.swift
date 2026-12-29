import XCTest
@testable import Dood

final class RepositoryTests: XCTestCase {
  func testFixedPathsAndWriteScopes() throws {
    for name in ["a/b?secret", "../test", "a/..", "a/b/c", "-a/b", "a/b\n", "a/b#frag"] {
      XCTAssertNil(RepositoryAPI(["repo":name,"action":"list"]))
    }
    let base: [String:Any] = ["repo":"org/name","action":"comment","number":14,"body":"@test","base":"no"]
    let comment = try XCTUnwrap(RepositoryAPI(base))
    XCTAssertEqual(comment.path,"repos/org/name/issues/14/comments")
    XCTAssertEqual(comment.fields,["body":"@test"])
    var args = base
    args["action"] = "merge"
    XCTAssertNil(RepositoryAPI(args))
    args["sha"] = String(repeating:"0",count:40)
    let merge = try XCTUnwrap(RepositoryAPI(args))
    XCTAssertEqual(merge.method,"PUT")
    XCTAssertNotEqual(comment.permission("one"),merge.permission("one"))
    XCTAssertNotEqual(comment.permission("one"),comment.permission("two"))
    args["repo"] = "org/another"
    XCTAssertNotEqual(RepositoryAPI(args)?.permission("one"),merge.permission("one"))
  }
}
