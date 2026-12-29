import Foundation

/// All positions are in AppKit screen points, relative to the primary display.
struct PetPhysics {
  struct Surface: Equatable {
    let id: UInt32
    let frame: CGRect
    init(_ id: UInt32, _ frame: CGRect) {
      self.id = id
      self.frame = frame
    }
  }

  struct Flight {
    let start: CGPoint
    let end: CGPoint
    let duration: CGFloat
    let surface: Surface?

    func position(_ seconds: CGFloat) -> CGPoint {
      guard duration > 0, seconds < duration else { return end }
      let t = max(0, seconds / duration)
      return CGPoint(
        x: start.x + (end.x - start.x) * t * (2 - t),
        y: start.y + (end.y - start.y) * t + gravity * seconds * (duration - seconds) / 2)
    }
  }

  static let gravity: CGFloat = 1750
  let bounds: CGRect
  let size: CGSize

  func clamp(_ point: CGPoint) -> CGPoint {
    CGPoint(x: max(bounds.minX, min(bounds.maxX - size.width, point.x)),
            y: max(bounds.minY, min(bounds.maxY - size.height, point.y)))
  }

  func supports(_ surface: Surface, at x: CGFloat, among windows: [Surface]) -> Bool {
    let rect = surface.frame
    let feet = CGRect(x: x + size.width * 0.36, y: rect.maxY - 2, width: size.width * 0.28, height: 6)
    guard rect.maxY > bounds.minY, rect.maxY + size.height <= bounds.maxY,
      rect.minX <= feet.minX, rect.maxX >= feet.maxX else { return false }
    // Quartz lists windows front to back. Never land on an obscured edge.
    return !windows.prefix(while: { $0.id != surface.id }).contains { $0.frame.intersects(feet) }
  }

  func drop(from point: CGPoint, velocity: CGPoint = .zero, windows: [Surface] = []) -> Flight {
    let start = clamp(point)
    let up = min(max(velocity.y, 0), 400, sqrt(2 * Self.gravity * max(0, bounds.maxY - size.height - start.y)))
    func flight(to y: CGFloat, on surface: Surface?) -> Flight {
      let seconds = (up + sqrt(up * up + 2 * Self.gravity * max(0, start.y - y))) / Self.gravity
      let x = start.x + min(420, max(-420, velocity.x)) * seconds / 2
      let end = clamp(CGPoint(x: x, y: y))
      return Flight(start: start, end: end, duration: seconds, surface: surface)
    }
    var best = flight(to: bounds.minY, on: nil)
    for window in windows {
      let y = window.frame.maxY
      guard y > best.end.y, y <= start.y + min(26, size.height * 0.12) else { continue }
      let candidate = flight(to: y, on: window)
      if supports(window, at: candidate.end.x, among: windows) { best = candidate }
    }
    return best
  }

  // A short acceleration and braking phase keeps stride speed nearly constant.
  static func stride(_ t: CGFloat) -> CGFloat {
    let v = min(1, max(0, t))
    if v < 0.12 { return v * v / 0.2112 }
    if v > 0.88 { return 1 - stride(1 - v) }
    return (v - 0.06) / 0.88
  }
}
