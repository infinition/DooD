import ServiceManagement

protocol LoginService {
  var status: SMAppService.Status { get }
  func register() throws
  func unregister() throws
}

extension SMAppService: LoginService {}

enum LoginItem {
  enum State: String { case off, enabled, approval, unavailable }

  static func state(_ service: LoginService) -> State {
    switch service.status {
    case .notRegistered: return .off
    case .enabled: return .enabled
    case .requiresApproval: return .approval
    default: return .unavailable
    }
  }

  static func set(_ enabled: Bool, on service: LoginService) throws {
    switch (enabled, state(service)) {
    // A missing entry can precede the first registration or follow a bundle replacement.
    case (true, .off), (true, .unavailable): try service.register()
    case (false, .enabled), (false, .approval): try service.unregister()
    default: break
    }
  }
}
