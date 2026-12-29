import AppKit
import Foundation
import WebKit

enum DesktopWidgetSize: String, CaseIterable {
  case medium
  case large
  case wide
  case custom

  var dimensions: CGSize {
    switch self {
    case .medium: return CGSize(width: 364, height: 212)
    case .large: return CGSize(width: 460, height: 278)
    case .wide: return CGSize(width: 600, height: 332)
    case .custom: return CGSize(width: 420, height: 256)
    }
  }
}

struct DesktopWidgetPlacement {
  static let minSize = CGSize(width: 200, height: 130)
  static let maxSize = CGSize(width: 1400, height: 900)

  static func clampSize(_ size: CGSize, visible: CGRect? = nil) -> CGSize {
    let capW = visible.map { min(maxSize.width, max(minSize.width, $0.width - 24)) } ?? maxSize.width
    let capH = visible.map { min(maxSize.height, max(minSize.height, $0.height - 24)) } ?? maxSize.height
    return CGSize(
      width: min(max(size.width, minSize.width), capW).rounded(),
      height: min(max(size.height, minSize.height), capH).rounded()
    )
  }

  static func clampOrigin(_ origin: NSPoint, size: NSSize, visible: CGRect) -> NSPoint {
    let area = visible.insetBy(dx: 12, dy: 12)
    let minX = area.minX
    let maxX = max(minX, area.maxX - size.width)
    let minY = area.minY
    let maxY = max(minY, area.maxY - size.height)
    return NSPoint(
      x: min(max(origin.x, minX), maxX),
      y: min(max(origin.y, minY), maxY)
    )
  }

  static func snappedOrigin(
    _ origin: NSPoint, size: NSSize, visible: CGRect, gridStep: CGFloat = 0
  ) -> NSPoint {
    let area = visible.insetBy(dx: 12, dy: 12)
    var x = origin.x
    var y = origin.y
    let edgeSnap: CGFloat = 14

    if abs(x - area.minX) < edgeSnap {
      x = area.minX
    } else if abs((x + size.width) - area.maxX) < edgeSnap {
      x = area.maxX - size.width
    } else if gridStep > 0 {
      x = area.minX + ((x - area.minX) / gridStep).rounded() * gridStep
    }

    if abs(y - area.minY) < edgeSnap {
      y = area.minY
    } else if abs((y + size.height) - area.maxY) < edgeSnap {
      y = area.maxY - size.height
    } else if gridStep > 0 {
      y = area.maxY - size.height - (((area.maxY - size.height) - y) / gridStep).rounded() * gridStep
    }

    return clampOrigin(NSPoint(x: x, y: y), size: size, visible: visible)
  }

  static func defaultOrigin(for size: DesktopWidgetSize, visible: CGRect) -> NSPoint {
    let dims = size.dimensions
    let x = visible.maxX - dims.width - 24
    let y = visible.minY + 24
    return clampOrigin(NSPoint(x: x, y: y), size: dims, visible: visible)
  }
}

private final class DesktopTerrariumPanel: NSPanel {
  var isWidgetLocked = false
  var onNativeDrag: (() -> Void)?
  var onNativeResize: ((String) -> Void)?
  var onHoverChanged: ((Bool) -> Void)?
  private var trackingArea: NSTrackingArea?
  private var lastHudPing: TimeInterval = 0

  init(contentRect: NSRect) {
    super.init(
      contentRect: contentRect,
      styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered,
      defer: false
    )
    isFloatingPanel = false
    applyLayer(floating: false)
    hidesOnDeactivate = false
    isOpaque = false
    backgroundColor = .clear
    hasShadow = true
    isMovable = false
    acceptsMouseMovedEvents = true
    ignoresMouseEvents = false
    isReleasedWhenClosed = false
    animationBehavior = .none
    collectionBehavior = [
      .canJoinAllSpaces,
      .stationary,
      .ignoresCycle,
      .fullScreenNone,
    ]
  }

  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }

  func applyLayer(floating: Bool) {
    if floating {
      level = .floating
    } else {
      let desktopIconLevel = Int(CGWindowLevelForKey(.desktopIconWindow))
      level = NSWindow.Level(rawValue: desktopIconLevel + 1)
    }
  }

  private func resizeEdge(at pt: NSPoint) -> String {
    let w = frame.width
    let h = frame.height
    let corner: CGFloat = 20
    let border: CGFloat = 10
    if pt.x <= corner && pt.y <= corner { return "bl" }
    if pt.x >= w - corner && pt.y <= corner { return "br" }
    if pt.x <= corner && pt.y >= h - corner { return "tl" }
    if pt.x >= w - corner && pt.y >= h - corner { return "tr" }
    if pt.x <= border { return "l" }
    if pt.x >= w - border { return "r" }
    if pt.y <= border { return "b" }
    if pt.y >= h - border { return "t" }
    return ""
  }

  private func isInHudButtons(_ pt: NSPoint) -> Bool {
    pt.y >= frame.height - 44 && pt.y <= frame.height - 8 && pt.x >= 10 && pt.x <= frame.width - 10
  }

  private func updateCursor(for pt: NSPoint) {
    guard !isWidgetLocked else {
      NSCursor.arrow.set()
      return
    }
    let edge = resizeEdge(at: pt)
    switch edge {
    case "l", "r":
      NSCursor.resizeLeftRight.set()
    case "t", "b":
      NSCursor.resizeUpDown.set()
    case "tl", "br", "tr", "bl":
      NSCursor.crosshair.set()
    default:
      if isInHudButtons(pt) {
        NSCursor.arrow.set()
      } else {
        NSCursor.openHand.set()
      }
    }
  }

  func installHoverTracking(on target: NSView) {
    if let existing = trackingArea {
      target.removeTrackingArea(existing)
    }
    let area = NSTrackingArea(
      rect: target.bounds,
      options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect],
      owner: self,
      userInfo: nil
    )
    target.addTrackingArea(area)
    trackingArea = area
  }

  override func mouseEntered(with event: NSEvent) {
    lastHudPing = ProcessInfo.processInfo.systemUptime
    onHoverChanged?(true)
  }

  override func mouseExited(with event: NSEvent) {
    NSCursor.arrow.set()
    lastHudPing = 0
    onHoverChanged?(false)
  }

  override func sendEvent(_ event: NSEvent) {
    if event.type == .mouseMoved {
      updateCursor(for: event.locationInWindow)
      let now = ProcessInfo.processInfo.systemUptime
      if now - lastHudPing >= 0.45 {
        lastHudPing = now
        onHoverChanged?(true)
      }
      super.sendEvent(event)
      return
    }
    if event.type == .leftMouseDown, !isWidgetLocked {
      let pt = event.locationInWindow
      let edge = resizeEdge(at: pt)
      if !edge.isEmpty {
        onNativeResize?(edge)
        return
      }
      if !isInHudButtons(pt) {
        NSCursor.closedHand.set()
        onNativeDrag?()
        updateCursor(for: mouseLocationOutsideOfEventStream)
        return
      }
    }
    super.sendEvent(event)
  }
}

final class DesktopWidgetController {
  private var panel: DesktopTerrariumPanel?
  private(set) var view: WKWebView?
  private var observers: [NSObjectProtocol] = []
  private var enabled = false
  private var sizePreset: DesktopWidgetSize = .medium
  private var customSize: CGSize?
  private var floating = false
  private var locked = false
  private var savedOrigin: NSPoint?
  private var paused = false
  private var lastJSON = ""
  private let createView: (NSWindow) -> WKWebView
  private let onBoundsSaved: (CGRect, Bool) -> Void
  private let onVisibility: () -> Void

  init(
    createView: @escaping (NSWindow) -> WKWebView,
    onBoundsSaved: @escaping (CGRect, Bool) -> Void,
    onVisibility: @escaping () -> Void
  ) {
    self.createView = createView
    self.onBoundsSaved = onBoundsSaved
    self.onVisibility = onVisibility
  }

  var isVisible: Bool { panel?.isVisible == true }

  func syncScene(json: String) {
    lastJSON = json
    guard enabled else { return }
    view?.callAsyncJavaScript(
      "window.syncWidget?.(value)", arguments: ["value": json], in: nil, in: .page)
  }

  func configure(json: String) {
    lastJSON = json
    let root = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
    let cfg = root?["widget"] as? [String: Any]
    let nextEnabled = root?["chatOnly"] as? Bool != true && (cfg?["enabled"] as? Bool ?? false)
    let nextSize = DesktopWidgetSize(rawValue: cfg?["size"] as? String ?? "") ?? .medium
    let nextFloating = cfg?["floating"] as? Bool ?? false
    let nextLocked = cfg?["locked"] as? Bool ?? false
    if let x = cfg?["x"] as? Double, let y = cfg?["y"] as? Double, x.isFinite, y.isFinite {
      savedOrigin = NSPoint(x: x, y: y)
    }
    if nextSize == .custom,
      let w = cfg?["width"] as? Double, let h = cfg?["height"] as? Double, w.isFinite, h.isFinite
    {
      customSize = DesktopWidgetPlacement.clampSize(CGSize(width: w, height: h))
    } else if nextSize != .custom {
      customSize = nil
    }

    sizePreset = nextSize
    floating = nextFloating
    locked = nextLocked

    if !nextEnabled {
      hide()
      return
    }

    enabled = true
    showOrUpdate()
    view?.callAsyncJavaScript(
      "window.syncWidget?.(value)", arguments: ["value": json], in: nil, in: .page)
  }

  func ready() {
    if !lastJSON.isEmpty {
      view?.callAsyncJavaScript(
        "window.syncWidget?.(value)", arguments: ["value": lastJSON], in: nil, in: .page)
    }
    updatePauseState()
  }

  private func screenContaining(_ rect: CGRect) -> NSScreen? {
    let mid = NSPoint(x: rect.midX, y: rect.midY)
    return NSScreen.screens.first(where: { $0.frame.contains(mid) })
      ?? panel?.screen
      ?? NSScreen.main
  }

  func moveBy(dx: CGFloat, dy: CGFloat) {
    guard !locked, let panel else { return }
    let next = NSPoint(x: panel.frame.origin.x + dx, y: panel.frame.origin.y - dy)
    let probe = CGRect(origin: next, size: panel.frame.size)
    let screens = NSScreen.screens
    let finalOrigin: NSPoint
    if screens.count > 1 {
      // Allow dragging freely across monitors while keeping at least 60px visible on some display.
      let touchesAny = screens.contains { scr in
        let inter = scr.visibleFrame.intersection(probe)
        return !inter.isNull && inter.width >= 60 && inter.height >= 60
      }
      if touchesAny {
        finalOrigin = next
      } else if let fallback = screenContaining(probe) {
        finalOrigin = DesktopWidgetPlacement.clampOrigin(
          next, size: panel.frame.size, visible: fallback.visibleFrame)
      } else {
        finalOrigin = next
      }
    } else if let single = screens.first ?? panel.screen ?? NSScreen.main {
      finalOrigin = DesktopWidgetPlacement.clampOrigin(
        next, size: panel.frame.size, visible: single.visibleFrame)
    } else {
      finalOrigin = next
    }
    panel.setFrameOrigin(finalOrigin)
    savedOrigin = finalOrigin
  }

  func snapCurrentPosition() {
    guard !locked, let panel else { return }
    let targetScreen = screenContaining(panel.frame)
    let snapped =
      targetScreen.map {
        DesktopWidgetPlacement.snappedOrigin(
          panel.frame.origin, size: panel.frame.size, visible: $0.visibleFrame)
      } ?? panel.frame.origin
    panel.setFrameOrigin(snapped)
    savedOrigin = snapped
    onBoundsSaved(panel.frame, sizePreset == .custom)
  }

  func beginNativeDrag() {
    guard !locked, let panel, (NSEvent.pressedMouseButtons & 1) != 0 else { return }
    let startMouse = NSEvent.mouseLocation
    let startOrigin = panel.frame.origin
    let screens = NSScreen.screens
    var moved = false

    while let event = NSApp.nextEvent(
      matching: [.leftMouseDragged, .leftMouseUp],
      until: Date().addingTimeInterval(30),
      inMode: .eventTracking,
      dequeue: true
    ) {
      if event.type == .leftMouseUp { break }
      let cur = NSEvent.mouseLocation
      let dx = cur.x - startMouse.x
      let dy = cur.y - startMouse.y
      if !moved && hypot(dx, dy) < 2 { continue }
      moved = true
      let next = NSPoint(x: startOrigin.x + dx, y: startOrigin.y + dy)
      let probe = CGRect(origin: next, size: panel.frame.size)
      let finalOrigin: NSPoint
      if screens.count > 1 {
        let touchesAny = screens.contains { scr in
          let inter = scr.visibleFrame.intersection(probe)
          return !inter.isNull && inter.width >= 60 && inter.height >= 60
        }
        if touchesAny {
          finalOrigin = next
        } else if let fallback = self.screenContaining(probe) {
          finalOrigin = DesktopWidgetPlacement.clampOrigin(
            next, size: panel.frame.size, visible: fallback.visibleFrame)
        } else {
          finalOrigin = next
        }
      } else if let single = screens.first ?? panel.screen ?? NSScreen.main {
        finalOrigin = DesktopWidgetPlacement.clampOrigin(
          next, size: panel.frame.size, visible: single.visibleFrame)
      } else {
        finalOrigin = next
      }
      panel.setFrameOrigin(finalOrigin)
      self.savedOrigin = finalOrigin
    }

    if moved {
      snapCurrentPosition()
    }
  }

  func beginNativeResize(edge: String) {
    guard !locked, let panel, (NSEvent.pressedMouseButtons & 1) != 0 else { return }
    let startMouse = NSEvent.mouseLocation
    let startFrame = panel.frame
    let targetScreen = screenContaining(startFrame)

    while let event = NSApp.nextEvent(
      matching: [.leftMouseDragged, .leftMouseUp],
      until: Date().addingTimeInterval(30),
      inMode: .eventTracking,
      dequeue: true
    ) {
      if event.type == .leftMouseUp { break }
      let cur = NSEvent.mouseLocation
      let dx = cur.x - startMouse.x
      let dy = cur.y - startMouse.y

      let wantW = edge.contains("l")
        ? startFrame.width - dx
        : (edge.contains("r") ? startFrame.width + dx : startFrame.width)
      let wantH = edge.contains("t")
        ? startFrame.height + dy
        : (edge.contains("b") ? startFrame.height - dy : startFrame.height)

      let clamped = DesktopWidgetPlacement.clampSize(
        CGSize(width: wantW, height: wantH), visible: targetScreen?.visibleFrame)

      let newX = edge.contains("l") ? startFrame.maxX - clamped.width : startFrame.minX
      let newY = edge.contains("b") ? startFrame.maxY - clamped.height : startFrame.minY
      let origin =
        targetScreen.map {
          DesktopWidgetPlacement.clampOrigin(
            NSPoint(x: newX, y: newY), size: clamped, visible: $0.visibleFrame)
        } ?? NSPoint(x: newX, y: newY)

      let nextFrame = NSRect(origin: origin, size: clamped)
      panel.setFrame(nextFrame, display: true, animate: false)
      self.sizePreset = .custom
      self.customSize = clamped
      self.savedOrigin = origin
    }

    finishResize()
  }

  func resizeBy(dw: CGFloat, dh: CGFloat, edge: String) {
    guard !locked, let panel else { return }
    let old = panel.frame
    let targetScreen = screenContaining(old)
    let wantW = edge.contains("l") ? old.width - dw : (edge.contains("r") ? old.width + dw : old.width)
    let wantH = edge.contains("t") ? old.height - dh : (edge.contains("b") ? old.height + dh : old.height)
    let clamped = DesktopWidgetPlacement.clampSize(
      CGSize(width: wantW, height: wantH), visible: targetScreen?.visibleFrame)
    let newX = edge.contains("l") ? old.maxX - clamped.width : old.minX
    let newY = edge.contains("b") ? old.maxY - clamped.height : old.minY
    let origin =
      targetScreen.map {
        DesktopWidgetPlacement.clampOrigin(
          NSPoint(x: newX, y: newY), size: clamped, visible: $0.visibleFrame)
      } ?? NSPoint(x: newX, y: newY)
    let nextFrame = NSRect(origin: origin, size: clamped)
    panel.setFrame(nextFrame, display: true, animate: false)
    panel.invalidateShadow()
    sizePreset = .custom
    customSize = clamped
    savedOrigin = origin
  }

  func finishResize() {
    guard !locked, let panel else { return }
    panel.invalidateShadow()
    onBoundsSaved(panel.frame, true)
  }

  func screensChanged() {
    guard enabled, let panel else { return }
    guard let screen = screenContaining(panel.frame) else { return }
    let clamped = DesktopWidgetPlacement.clampOrigin(
      panel.frame.origin, size: panel.frame.size, visible: screen.visibleFrame)
    panel.setFrameOrigin(clamped)
    savedOrigin = clamped
  }

  func stop() {
    hide()
  }

  private func showOrUpdate() {
    let rawDims = sizePreset == .custom ? (customSize ?? sizePreset.dimensions) : sizePreset.dimensions
    let probeScreen =
      savedOrigin.flatMap { origin in
        screenContaining(CGRect(origin: origin, size: rawDims))
      } ?? panel?.screen ?? NSScreen.main
    let dims = DesktopWidgetPlacement.clampSize(rawDims, visible: probeScreen?.visibleFrame)
    let origin: NSPoint
    if let saved = savedOrigin, let screen = probeScreen {
      origin = DesktopWidgetPlacement.clampOrigin(saved, size: dims, visible: screen.visibleFrame)
    } else if let screen = probeScreen {
      origin = DesktopWidgetPlacement.defaultOrigin(for: sizePreset, visible: screen.visibleFrame)
    } else {
      origin = NSPoint(x: 40, y: 40)
    }
    let frame = NSRect(origin: origin, size: dims)

    if let panel {
      panel.isWidgetLocked = locked
      panel.applyLayer(floating: floating)
      if abs(panel.frame.width - frame.width) > 0.5 || abs(panel.frame.height - frame.height) > 0.5 {
        panel.setFrame(frame, display: true, animate: false)
        panel.invalidateShadow()
      }
      if !panel.isVisible {
        panel.orderFrontRegardless()
        onVisibility()
      }
      updatePauseState()
      return
    }

    let host = DesktopTerrariumPanel(contentRect: frame)
    host.isWidgetLocked = locked
    host.onNativeDrag = { [weak self] in self?.beginNativeDrag() }
    host.onNativeResize = { [weak self] edge in self?.beginNativeResize(edge: edge) }
    host.onHoverChanged = { [weak self] hovered in
      self?.view?.evaluateJavaScript("window.setWidgetHud?.(\(hovered ? "true" : "false"))")
    }
    host.applyLayer(floating: floating)
    panel = host
    let webView = createView(host)
    webView.wantsLayer = true
    webView.layer?.cornerRadius = 22
    webView.layer?.masksToBounds = true
    host.installHoverTracking(on: webView)
    view = webView
    installEfficiencyObservers(for: host)
    host.orderFrontRegardless()
    onVisibility()
  }

  private func hide() {
    enabled = false
    removeEfficiencyObservers()
    if let panel {
      panel.orderOut(nil)
      panel.contentView = nil
    }
    view = nil
    panel = nil
    paused = false
    onVisibility()
  }

  private func installEfficiencyObservers(for host: NSWindow) {
    removeEfficiencyObservers()
    let nc = NotificationCenter.default
    let ws = NSWorkspace.shared.notificationCenter
    observers.append(
      nc.addObserver(
        forName: NSWindow.didChangeOcclusionStateNotification, object: host, queue: .main
      ) { [weak self] _ in
        self?.updatePauseState()
      })
    for name in [
      NSWorkspace.screensDidSleepNotification,
      NSWorkspace.sessionDidResignActiveNotification,
    ] {
      observers.append(
        ws.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
          self?.setPaused(true)
        })
    }
    for name in [
      NSWorkspace.screensDidWakeNotification,
      NSWorkspace.sessionDidBecomeActiveNotification,
    ] {
      observers.append(
        ws.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
          self?.updatePauseState()
        })
    }
  }

  private func removeEfficiencyObservers() {
    let nc = NotificationCenter.default
    let ws = NSWorkspace.shared.notificationCenter
    for obs in observers {
      nc.removeObserver(obs)
      ws.removeObserver(obs)
    }
    observers.removeAll()
  }

  private func updatePauseState() {
    guard let panel, panel.isVisible else {
      setPaused(true)
      return
    }
    let visibleOnScreen = panel.occlusionState.contains(.visible)
    setPaused(!visibleOnScreen)
  }

  private func setPaused(_ next: Bool) {
    guard paused != next else { return }
    paused = next
    view?.evaluateJavaScript("window.setWidgetPaused?.(\(next ? "true" : "false"))")
  }
}
