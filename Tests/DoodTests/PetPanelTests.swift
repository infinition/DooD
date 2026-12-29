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

  func testSizePreservesFeetAndStaysInsideCurrentScreen() {
    let display = CGRect(x: -1440, y: -350, width: 1440, height: 876)
    let original = CGRect(x: -800, y: -260, width: 190, height: 208)
    XCTAssertEqual(PetSize.frame(0, in: display, previous: original), original)
    for percent in PetSize.options {
      let size = PetSize.frame(percent, in: display, previous: original)
      XCTAssertEqual(size.midX, original.midX)
      XCTAssertEqual(size.minY, original.minY)
      XCTAssertEqual(size.width, floor(190 * CGFloat(percent) / 100))
      let corner = CGRect(x: -54, y: 493, width: 90, height: 120)
      XCTAssertTrue(display.contains(PetSize.frame(percent, in: display, previous: corner)))
    }
    let small = CGRect(x: 0, y: 0, width: 300, height: 200)
    XCTAssertTrue(small.contains(PetSize.frame(200, in: small)))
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
