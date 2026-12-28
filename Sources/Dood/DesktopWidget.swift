import AppKit
import Foundation
import WebKit

enum DesktopWidgetSize: String, CaseIterable {
  case medium
  case large
  case wide

  var dimensions: CGSize {
    switch self {
    case .medium: return CGSize(width: 364, height: 212)
    case .large: return CGSize(width: 460, height: 278)
    case .wide: return CGSize(width: 600, height: 332)
    }
  }
}

struct DesktopWidgetPlacement {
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
    _ origin: NSPoint, size: NSSize, visible: CGRect, gridStep: CGFloat = 16
  ) -> NSPoint {
    let area = visible.insetBy(dx: 16, dy: 16)
    var x = origin.x
    var y = origin.y
    let edgeSnap: CGFloat = 20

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
}

final class DesktopWidgetController {
  private var panel: DesktopTerrariumPanel?
  private(set) var view: WKWebView?
  private var observers: [NSObjectProtocol] = []
  private var enabled = false
  private var sizePreset: DesktopWidgetSize = .medium
  private var floating = false
  private var locked = false
  private var savedOrigin: NSPoint?
  private var paused = false
  private var lastJSON = ""
  private let createView: (NSWindow) -> WKWebView
  private let onPositionSaved: (NSPoint) -> Void
  private let onVisibility: () -> Void

  init(
    createView: @escaping (NSWindow) -> WKWebView,
    onPositionSaved: @escaping (NSPoint) -> Void,
    onVisibility: @escaping () -> Void
  ) {
    self.createView = createView
    self.onPositionSaved = onPositionSaved
    self.onVisibility = onVisibility
  }

  var isVisible: Bool { panel?.isVisible == true }

  func configure(json: String) {
    lastJSON = json
    let root = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
    let cfg = root?["widget"] as? [String: Any]
    let nextEnabled = cfg?["enabled"] as? Bool ?? false
    let nextSize = DesktopWidgetSize(rawValue: cfg?["size"] as? String ?? "") ?? .medium
    let nextFloating = cfg?["floating"] as? Bool ?? false
    let nextLocked = cfg?["locked"] as? Bool ?? false
    if let x = cfg?["x"] as? Double, let y = cfg?["y"] as? Double, x.isFinite, y.isFinite {
      savedOrigin = NSPoint(x: x, y: y)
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

  func moveBy(dx: CGFloat, dy: CGFloat) {
    guard !locked, let panel else { return }
    let screen = panel.screen ?? NSScreen.main
    let next = NSPoint(x: panel.frame.origin.x + dx, y: panel.frame.origin.y - dy)
    let clamped =
      screen.map {
        DesktopWidgetPlacement.clampOrigin(next, size: panel.frame.size, visible: $0.visibleFrame)
      } ?? next
    panel.setFrameOrigin(clamped)
    savedOrigin = clamped
  }

  func snapCurrentPosition() {
    guard !locked, let panel else { return }
    let screen = panel.screen ?? NSScreen.main
    let snapped =
      screen.map {
        DesktopWidgetPlacement.snappedOrigin(
          panel.frame.origin, size: panel.frame.size, visible: $0.visibleFrame)
      } ?? panel.frame.origin
    panel.setFrameOrigin(snapped)
    savedOrigin = snapped
    onPositionSaved(snapped)
  }

  func screensChanged() {
    guard enabled, let panel else { return }
    let screen = panel.screen ?? NSScreen.main
    guard let screen else { return }
    let clamped = DesktopWidgetPlacement.clampOrigin(
      panel.frame.origin, size: panel.frame.size, visible: screen.visibleFrame)
    panel.setFrameOrigin(clamped)
    savedOrigin = clamped
  }

  func stop() {
    hide()
  }

  private func showOrUpdate() {
    let screen = panel?.screen ?? NSScreen.main
    let dims = sizePreset.dimensions
    let origin: NSPoint
    if let saved = savedOrigin, let screen {
      origin = DesktopWidgetPlacement.clampOrigin(saved, size: dims, visible: screen.visibleFrame)
    } else if let screen {
      origin = DesktopWidgetPlacement.defaultOrigin(for: sizePreset, visible: screen.visibleFrame)
    } else {
      origin = NSPoint(x: 40, y: 40)
    }
    let frame = NSRect(origin: origin, size: dims)

    if let panel {
      panel.applyLayer(floating: floating)
      if panel.frame.size != frame.size {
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
    host.applyLayer(floating: floating)
    panel = host
    let webView = createView(host)
    webView.wantsLayer = true
    webView.layer?.cornerRadius = 22
    webView.layer?.masksToBounds = true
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
