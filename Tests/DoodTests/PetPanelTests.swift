import AppKit
import XCTest

@testable import Dood

final class PetPanelTests: XCTestCase {
  private final class MenuSpy: NSMenu {
    var presentations = 0

    override func popUp(positioning item: NSMenuItem?, at location: NSPoint, in view: NSView?) -> Bool {
      presentations += 1
      return true
    }
  }

  @MainActor
  func testDesktopClicksAreIndependent() async throws {
    _ = NSApplication.shared
    let panel = PetPanel(
      contentRect: NSRect(x: 0, y: 0, width: 190, height: 208),
      styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    let menu = MenuSpy()
    var chats = 0
    var openings = 0
    panel.context = { menu }
    panel.react = { chats += 1 }
    panel.reopen = { openings += 1 }

    func send(_ type: NSEvent.EventType, clicks: Int = 1) throws {
      let event = try XCTUnwrap(
        NSEvent.mouseEvent(
          with: type, location: .zero, modifierFlags: [], timestamp: 0,
          windowNumber: panel.windowNumber, context: nil, eventNumber: 1,
          clickCount: clicks, pressure: 1))
      panel.sendEvent(event)
    }

    try send(.rightMouseDown)
    XCTAssertEqual([menu.presentations, chats, openings], [1, 0, 0])
    try send(.leftMouseDown)
    try send(.leftMouseUp)
    XCTAssertEqual([menu.presentations, chats, openings], [1, 1, 0])
    try send(.leftMouseDown, clicks: 2)
    try send(.leftMouseUp, clicks: 2)
    XCTAssertEqual([menu.presentations, chats, openings], [1, 1, 1])
  }
}
