import Foundation

enum PetSize {
  static let options = [25, 50, 75, 100, 125, 150, 200]

  static func validated(_ percent: Int) -> Int {
    options.contains(percent) ? percent : 100
  }

  // Keep the feet in place, including on screens to the left of the primary display.
  static func frame(_ percent: Int, in bounds: CGRect, previous: CGRect? = nil) -> CGRect {
    let factor = min(CGFloat(validated(percent)) / 100, bounds.width / 190, bounds.height / 208)
    let w = floor(190 * factor)
    let h = floor(208 * factor)
    let x = previous.map { $0.midX - w / 2 } ?? (bounds.maxX - 18 - w)
    let y = previous?.minY ?? (bounds.minY + 30)
    return CGRect(
      x: max(bounds.minX, min(bounds.maxX - w, x)),
      y: max(bounds.minY, min(bounds.maxY - h, y)), width: w, height: h)
  }
}
