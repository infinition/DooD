import AppKit
import XCTest
@testable import Dood

final class PetMotionTests: XCTestCase {
  let world = PetPhysics(bounds: CGRect(x:-1200,y:40,width:1200,height:940),size: CGSize(width:190,height:208))
  func testLanding() {
    let edge = PetPhysics.Surface(1, CGRect(x:-900,y:140,width:640,height:300))
    let point = CGPoint(x:-650,y:621)
    let f = world.drop(from:point, windows:[edge])
    XCTAssertEqual(f.surface,edge)
    XCTAssertEqual(f.position(f.duration).y,440)
    XCTAssertGreaterThan(f.position(f.duration/2).y,530.5)
    let cover = PetPhysics.Surface(2,CGRect(x:-640,y:200,width:270,height:660))
    XCTAssertNil(world.drop(from:point,windows:[cover,edge]).surface)
    XCTAssertNil(world.drop(from:CGPoint(x:-650,y:310), windows:[edge]).surface)
    XCTAssertEqual(world.drop(from:CGPoint(x:-650,y:428), windows:[edge]).end.y,440)
  }
  func testJumpRespectsDockAndScreen() {
    let f=world.drop(from:CGPoint(x:-1140,y:759),velocity:CGPoint(x:-540,y:560))
    for k in 0...100 {
      let p=f.position(f.duration*Double(k)/100)
      XCTAssertEqual(world.clamp(p),p)
    }
    XCTAssertEqual(f.end,CGPoint(x:-1200,y:40))
    XCTAssertEqual(PetPhysics.stride(1),1)
    XCTAssertEqual(PetPhysics.stride(0.5),0.5)
  }

  @MainActor
  func testSpaceChangeCanBeCancelledWhenHidden() {
    _ = NSApplication.shared
    let panel = PetPanel(contentRect: CGRect(x:0,y:40,width:190,height:208),
      styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
    let motion = DesktopPetMotion()
    motion.panel = panel
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.orderFrontRegardless()
    defer { panel.orderOut(nil) }
    if motion.pinned { return }
    for _ in 0..<4 { motion.spaceChanged() }
    XCTAssertTrue(motion.changingSpace)
    XCTAssertTrue(panel.ignoresMouseEvents)
    motion.suspend()
    XCTAssertFalse(motion.changingSpace)
    XCTAssertFalse(panel.ignoresMouseEvents)
    XCTAssertEqual(panel.alphaValue,1)
  }

  func testSpaceArrivalPlanEntersOffEdgeInSwipeDirection() {
    let bounds = CGRect(x: 0, y: 40, width: 1440, height: 860)
    let w: CGFloat = 190
    // Moving to right Space (+1): enters off left edge and sprints across >50% of screen
    let rightPlan = DesktopPetMotion.spaceArrivalPlan(direction: 1, targetX: 60, panelWidth: w, bounds: bounds)
    XCTAssertLessThan(rightPlan.startX, bounds.minX)
    XCTAssertGreaterThan(rightPlan.endX - rightPlan.startX, bounds.width * 0.5)
    // Moving to left Space (-1): enters off right edge and sprints across >50% of screen
    let leftPlan = DesktopPetMotion.spaceArrivalPlan(direction: -1, targetX: 1200, panelWidth: w, bounds: bounds)
    XCTAssertGreaterThan(leftPlan.startX + w, bounds.maxX)
    XCTAssertGreaterThan(leftPlan.startX - leftPlan.endX, bounds.width * 0.5)
    // Space ID index delta determines exact direction regardless of gesture source
    XCTAssertEqual(DesktopPetMotion.directionFromSpaceChange(previousID: 4, currentID: 5, orderedIDs: [4, 5, 6]), 1)
    XCTAssertEqual(DesktopPetMotion.directionFromSpaceChange(previousID: 5, currentID: 4, orderedIDs: [4, 5, 6]), -1)
    XCTAssertEqual(DesktopPetMotion.directionFromSpaceChange(previousID: 5, currentID: 5, orderedIDs: [4, 5, 6]), 0)
  }
}
