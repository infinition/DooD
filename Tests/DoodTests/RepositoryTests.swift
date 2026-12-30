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

  func testBranchPushFileWriteAndTeamWildcardApprovals() throws {
    // Remote git push is redirected to native connector, local bare push still allowed
    XCTAssertTrue(RepositoryAPI.blockedShell("git push origin main"))
    XCTAssertTrue(RepositoryAPI.blockedShell("git -C /tmp/repo push -u origin feat/x"))
    XCTAssertFalse(RepositoryAPI.blockedShell("git push /tmp/bare.git main"))
    XCTAssertFalse(RepositoryAPI.blockedShell("git push ../bare.git main"))

    // Branch and file path validation
    XCTAssertTrue(RepositoryAPI.isValidBranchName("axiome/note-exp0010"))
    XCTAssertTrue(RepositoryAPI.isValidBranchName("main"))
    XCTAssertFalse(RepositoryAPI.isValidBranchName("--force"))
    XCTAssertFalse(RepositoryAPI.isValidBranchName("a..b"))
    XCTAssertFalse(RepositoryAPI.isValidBranchName("foo/bar.lock"))
    XCTAssertTrue(RepositoryAPI.isValidRepoPath("inbox/axiome/2026-12-30-note.md"))
    XCTAssertFalse(RepositoryAPI.isValidRepoPath("/etc/passwd"))
    XCTAssertFalse(RepositoryAPI.isValidRepoPath("inbox/../secret.md"))
    XCTAssertFalse(RepositoryAPI.isValidRepoPath("a/b?ref=x"))

    // create_branch
    let cb = try XCTUnwrap(RepositoryAPI(["repo": "infinition/rhizome", "action": "create_branch", "branch": "axiome/exp1", "from_branch": "main"]))
    XCTAssertEqual(cb.method, "POST")
    XCTAssertEqual(cb.defaultScope, "write")
    XCTAssertNil(RepositoryAPI(["repo": "infinition/rhizome", "action": "create_branch", "branch": "-bad"]))

    // put_file on feature branch vs main
    let pfFeat = try XCTUnwrap(RepositoryAPI([
      "repo": "infinition/rhizome", "action": "put_file",
      "path": "inbox/axiome/note.md", "content": "# Note", "message": "Add note", "branch": "axiome/exp1",
    ]))
    XCTAssertEqual(pfFeat.defaultScope, "write")
    let pfMain = try XCTUnwrap(RepositoryAPI([
      "repo": "infinition/rhizome", "action": "put_file",
      "path": "inbox/axiome/note.md", "content": "# Note", "message": "Add note", "branch": "main",
    ]))
    XCTAssertEqual(pfMain.defaultScope, "push_main")

    // push_branch on feature branch vs main/master
    let pbFeat = try XCTUnwrap(RepositoryAPI([
      "repo": "infinition/rhizome", "action": "push_branch", "branch": "axiome/exp1",
    ]))
    XCTAssertEqual(pbFeat.defaultScope, "write")
    let pbMain = try XCTUnwrap(RepositoryAPI([
      "repo": "infinition/rhizome", "action": "push_branch", "branch": "main",
    ]))
    XCTAssertEqual(pbMain.defaultScope, "push_main")
    let pbMaster = try XCTUnwrap(RepositoryAPI([
      "repo": "infinition/rhizome", "action": "push_branch", "branch": "axiome/exp1", "remote_branch": "master",
    ]))
    XCTAssertEqual(pbMaster.defaultScope, "push_main")

    // get_file & list_branches are GET read actions
    let gf = try XCTUnwrap(RepositoryAPI(["repo": "infinition/rhizome", "action": "get_file", "path": "AGENTS.md", "branch": "main"]))
    XCTAssertEqual(gf.method, "GET")
    XCTAssertEqual(gf.path, "repos/infinition/rhizome/contents/AGENTS.md?ref=main")
    let lb = try XCTUnwrap(RepositoryAPI(["repo": "infinition/rhizome", "action": "list_branches"]))
    XCTAssertEqual(lb.method, "GET")

    // Wildcard approval key validation
    XCTAssertTrue(RepositoryAPI.validApprovalKey("*|infinition/rhizome|write"))
    XCTAssertTrue(RepositoryAPI.validApprovalKey("*|infinition/rhizome|push_main"))
    XCTAssertTrue(RepositoryAPI.validApprovalKey("*|infinition/rhizome|merge"))
    XCTAssertFalse(RepositoryAPI.validApprovalKey("*|bad repo|write"))
    XCTAssertFalse(RepositoryAPI.validApprovalKey("*|infinition/rhizome|admin"))
  }

  @MainActor
  func testWildcardTeamApprovalAppliesToFutureDoods() {
    let saved = RepositoryAPI.approvals
    defer { RepositoryAPI.approvals = saved }
    RepositoryAPI.approvals = ["*|infinition/rhizome|write"]
    XCTAssertTrue(RepositoryAPI.isApproved(botID: "axiome", repo: "infinition/rhizome", scope: "write"))
    XCTAssertTrue(RepositoryAPI.isApproved(botID: "future-dood-99", repo: "Infinition/Rhizome", scope: "write"))
    XCTAssertFalse(RepositoryAPI.isApproved(botID: "axiome", repo: "infinition/rhizome", scope: "push_main"))
    XCTAssertFalse(RepositoryAPI.isApproved(botID: "axiome", repo: "infinition/other", scope: "write"))
  }
}
