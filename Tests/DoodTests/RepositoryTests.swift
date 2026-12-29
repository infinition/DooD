import XCTest
@testable import Dood

final class RepositoryTests: XCTestCase {
  func testDiagnosisAndShellRouting() {
    for command in ["gh auth status", "/opt/homebrew/bin/gh api repos/team/name", "cat ~/.config/gh/hosts.yml"] {
      XCTAssertTrue(RepositoryAPI.blockedShell(command))
    }
    XCTAssertFalse(RepositoryAPI.blockedShell("git log --oneline"))
    XCTAssertEqual(RepositoryAPI(["action":"identity"])?.path,"user")
    let body = Data("HTTP/2.0 404 Not Found\r\nX-Private: fixture\r\n\r\n{}".utf8)
    let reply = RepositoryAPI.response(body, success:false)
    XCTAssertEqual(reply["error"] as? String,"githubNotFound")
    XCTAssertFalse(String(describing:reply).contains("fixture"))
    XCTAssertEqual(RepositoryAPI.response(Data("HTTP/2.0 401 Unauthorized\n\n{}".utf8),success:false)["error"] as? String,"githubAuth")
  }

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
