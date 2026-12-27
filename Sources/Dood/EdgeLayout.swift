import Foundation

struct EdgeLayout {
  let visible: CGRect
  let count: Int

  var visibleCount: Int { max(1, min(count, 8)) }
  var stackHeight: CGFloat { min(visible.height - 20, CGFloat(visibleCount) * 102 + 58) }
  var rowHeight: CGFloat { (stackHeight - 58) / CGFloat(visibleCount) }
  var top: CGFloat { visible.midY + stackHeight / 2 }
  func center(of index: Int) -> CGFloat {
    let slot = max(0, min(index, visibleCount - 1))
    return top - (CGFloat(slot) + 0.5) * rowHeight
  }
  func noticeFrame(display: CGRect, index: Int, left: Bool, eyesOnly: Bool) -> CGRect {
    let width: CGFloat = eyesOnly ? 36 : 72
    let height = min(rowHeight, eyesOnly ? 78 : 100)
    return CGRect(
      x: left ? display.minX : display.maxX - width,
      y: center(of: index) - height / 2, width: width, height: height)
  }

  func triggers(at y: CGFloat) -> Bool {
    // Limit activation to the middle of the display, including the pull handle.
    abs(y - visible.midY) <= min(stackHeight / 2, visible.height * 0.36)
  }
}

struct MenuBarLayout {
  let visible: CGRect
  let anchor: CGRect

  func panelFrame() -> CGRect {
    let margin: CGFloat = 8
    let width = min(492, max(320, visible.width - margin * 2))
    let height = min(640, max(380, visible.height - margin * 2))
    let minX = visible.minX + margin
    let maxX = max(minX, visible.maxX - width - margin)
    let x = min(max(anchor.midX - width / 2, minX), maxX)
    let top = min(anchor.minY, visible.maxY) - 6
    let y = max(visible.minY + margin, top - height)
    return CGRect(
      x: x.rounded(), y: y.rounded(), width: width.rounded(), height: height.rounded())
  }
}
