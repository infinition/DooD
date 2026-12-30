import ServiceManagement
import XCTest

@testable import Dood

final class LoginItemTests: XCTestCase {
  private final class Service: LoginService {
    var status = SMAppService.Status.notRegistered
    var calls = [Bool]()
    var fail = false

    func register() throws {
      if fail { throw CocoaError(.fileWriteNoPermission) }
      calls.append(true)
      status = .enabled
    }

    func unregister() throws {
      calls.append(false)
      status = .notRegistered
    }
  }

  func testSwitchReflectsSystemStateAndAvoidsDuplicateRegistration() throws {
    let service = Service()
    XCTAssertEqual(LoginItem.state(service), .off)
    try LoginItem.set(true, on: service)
    try LoginItem.set(true, on: service)
    XCTAssertEqual(LoginItem.state(service), .enabled)
    try LoginItem.set(false, on: service)
    try LoginItem.set(false, on: service)
    XCTAssertEqual(service.calls, [true, false])
    XCTAssertEqual(LoginItem.state(service), .off)
  }

  func testMissingEntryCanBeRegisteredFromSettings() throws {
    let service = Service()
    service.status = .notFound
    try LoginItem.set(false, on: service)
    XCTAssertTrue(service.calls.isEmpty)
    try LoginItem.set(true, on: service)
    XCTAssertEqual(LoginItem.state(service), .enabled)
    XCTAssertEqual(service.calls, [true])
  }

  func testApprovalRevocationAndFailureNeverShowEnabled() throws {
    let service = Service()
    service.status = .requiresApproval
    try LoginItem.set(true, on: service)
    XCTAssertEqual(LoginItem.state(service), .approval)
    try LoginItem.set(false, on: service)
    XCTAssertEqual(service.calls, [false])
    service.fail = true
    XCTAssertThrowsError(try LoginItem.set(true, on: service))
    XCTAssertEqual(LoginItem.state(service), .off)
    service.status = .notFound
    XCTAssertEqual(LoginItem.state(service), .unavailable)
  }
}
