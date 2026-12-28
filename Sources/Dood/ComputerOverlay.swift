import AppKit
import Carbon.HIToolbox
import CoreGraphics
import Foundation
import QuartzCore

/// Native macOS visual overlay for Dood Computer Control:
/// - Breathing neon frame on the target display (click-through)
/// - Live cursor halo + Dood name tag + expanding click ripple (click-through)
/// - Compact frosted-glass floating HUD with Stop button (draggable)
/// - Global kill-switch hotkey: Ctrl+Option+Shift+H
final class ComputerOverlay: @unchecked Sendable {
  static let shared = ComputerOverlay()

  private let stateLock = NSLock()
  private var abortedFlag = false
  private var hotkeyInstalled = false
  private var globalMonitor: Any?
  private var localMonitor: Any?

  // Main-thread AppKit windows
  private var framePanel: NSPanel?
  private var frameLayer: CALayer?
  private var flashLayer: CALayer?
  private var cursorPanel: NSPanel?
  private var cursorRingLayer: CAShapeLayer?
  private var cursorDoodBodyLayer: CAShapeLayer?
  private var cursorBadgeLabel: NSTextField?
  private var hudPanel: NSPanel?
  private var hudTitleLabel: NSTextField?
  private var hudActionLabel: NSTextField?
  private var hudDotView: NSView?
  private var hideWorkItem: DispatchWorkItem?
  private var currentAccent: NSColor = NSColor(srgbRed: 0.631, green: 0.976, blue: 0.267, alpha: 1)

  private init() {}

  // MARK: - Abort State & Global Hotkey

  func isAborted() -> Bool {
    stateLock.withLock { abortedFlag }
  }

  func resetAbort() {
    stateLock.withLock { abortedFlag = false }
  }

  func triggerAbort() {
    stateLock.withLock { abortedFlag = true }
    DispatchQueue.main.async { [weak self] in
      self?.hideImmediatelyOnMain()
    }
  }

  func ensureHotkeyRegistered() {
    let shouldInstall = stateLock.withLock { () -> Bool in
      if hotkeyInstalled { return false }
      hotkeyInstalled = true
      return true
    }
    guard shouldInstall else { return }
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      let handler: (NSEvent) -> Void = { [weak self] ev in
        let flags = ev.modifierFlags.intersection([.control, .option, .shift])
        if flags == [.control, .option, .shift],
          ev.keyCode == UInt16(kVK_ANSI_H)
        {
          self?.triggerAbort()
        }
      }
      self.globalMonitor = NSEvent.addGlobalMonitorForEvents(matching: .keyDown, handler: handler)
      self.localMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { ev in
        handler(ev)
        return ev
      }
    }
  }

  // MARK: - Visual Controls

  func showActive(
    doodName: String,
    accentHex: String,
    actionText: String,
    screenFrame: CGRect? = nil,
    glow: Bool = true
  ) {
    ensureHotkeyRegistered()
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      self.currentAccent = Self.color(fromHex: accentHex)
      if glow {
        let targetScreen =
          screenFrame.flatMap { rect in
            NSScreen.screens.first(where: { $0.frame.intersects(rect) })
          } ?? NSScreen.main ?? NSScreen.screens.first
        if let scr = targetScreen {
          self.ensureFramePanel(on: scr)
          self.ensureHudPanel(on: scr, doodName: doodName, actionText: actionText)
        }
      }
      self.scheduleAutoHide()
    }
  }

  func moveCursorHalo(toGlobalCGPoint pt: CGPoint, doodName: String, accentHex: String, glow: Bool) {
    guard glow else { return }
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      self.currentAccent = Self.color(fromHex: accentHex)
      let nsPt = Self.cgToNSPoint(pt)
      self.ensureCursorPanel(doodName: doodName)
      guard let panel = self.cursorPanel else { return }
      let origin = NSPoint(
        x: nsPt.x - 24,
        y: nsPt.y - (panel.frame.height - 24))
      panel.setFrameOrigin(origin)
      if !panel.isVisible { panel.orderFrontRegardless() }
      self.scheduleAutoHide()
    }
  }

  func pulseClick(atGlobalCGPoint pt: CGPoint, accentHex: String, glow: Bool) {
    guard glow else { return }
    DispatchQueue.main.async {
      let accent = Self.color(fromHex: accentHex)
      let nsPt = Self.cgToNSPoint(pt)
      let size: CGFloat = 76
      let panel = NSPanel(
        contentRect: NSRect(x: nsPt.x - size / 2, y: nsPt.y - size / 2, width: size, height: size),
        styleMask: [.borderless, .nonactivatingPanel],
        backing: .buffered, defer: false)
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = false
      panel.ignoresMouseEvents = true
      panel.level = .screenSaver
      panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]

      let view = NSView(frame: NSRect(origin: .zero, size: NSSize(width: size, height: size)))
      view.wantsLayer = true
      let ring = CAShapeLayer()
      let insetRect = CGRect(x: 8, y: 8, width: size - 16, height: size - 16)
      ring.path = CGPath(ellipseIn: insetRect, transform: nil)
      ring.fillColor = accent.withAlphaComponent(0.18).cgColor
      ring.strokeColor = accent.cgColor
      ring.lineWidth = 3
      ring.frame = view.bounds
      view.layer?.addSublayer(ring)
      panel.contentView = view
      panel.orderFrontRegardless()

      let scale = CABasicAnimation(keyPath: "transform.scale")
      scale.fromValue = 0.35
      scale.toValue = 1.25
      let fade = CABasicAnimation(keyPath: "opacity")
      fade.fromValue = 0.95
      fade.toValue = 0.0
      let group = CAAnimationGroup()
      group.animations = [scale, fade]
      group.duration = 0.42
      group.timingFunction = CAMediaTimingFunction(name: .easeOut)
      group.fillMode = .forwards
      group.isRemovedOnCompletion = false
      ring.add(group, forKey: "doodRipple")

      DispatchQueue.main.asyncAfter(deadline: .now() + 0.46) {
        panel.orderOut(nil)
      }
    }
  }

  func flashCapture(on screenFrame: CGRect?) {
    DispatchQueue.main.async { [weak self] in
      guard let self, let flash = self.flashLayer else { return }
      let anim = CAKeyframeAnimation(keyPath: "opacity")
      anim.values = [0.0, 0.38, 0.0]
      anim.keyTimes = [0.0, 0.2, 1.0]
      anim.duration = 0.32
      flash.add(anim, forKey: "doodFlash")
    }
  }

  func setHiddenForCapture(_ hidden: Bool) {
    if Thread.isMainThread {
      applyHiddenForCapture(hidden)
    } else {
      DispatchQueue.main.sync {
        self.applyHiddenForCapture(hidden)
      }
    }
  }

  private func applyHiddenForCapture(_ hidden: Bool) {
    let alpha: CGFloat = hidden ? 0.0 : 1.0
    framePanel?.alphaValue = alpha
    cursorPanel?.alphaValue = alpha
    hudPanel?.alphaValue = alpha
  }

  func hideImmediately() {
    DispatchQueue.main.async { [weak self] in
      self?.hideImmediatelyOnMain()
    }
  }

  private func hideImmediatelyOnMain() {
    hideWorkItem?.cancel()
    hideWorkItem = nil
    framePanel?.orderOut(nil)
    cursorPanel?.orderOut(nil)
    hudPanel?.orderOut(nil)
  }

  private func scheduleAutoHide() {
    hideWorkItem?.cancel()
    let work = DispatchWorkItem { [weak self] in
      self?.hideImmediatelyOnMain()
    }
    hideWorkItem = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 26, execute: work)
  }

  // MARK: - Panel Builders

  private func ensureFramePanel(on screen: NSScreen) {
    if framePanel == nil {
      let panel = NSPanel(
        contentRect: screen.frame,
        styleMask: [.borderless, .nonactivatingPanel],
        backing: .buffered, defer: false)
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = false
      panel.ignoresMouseEvents = true
      panel.level = .screenSaver
      panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]

      let host = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
      host.wantsLayer = true
      let border = CALayer()
      border.frame = host.bounds
      border.borderWidth = 4
      border.cornerRadius = 10
      border.shadowRadius = 16
      border.shadowOpacity = 0.75
      border.shadowOffset = .zero
      host.layer?.addSublayer(border)

      let flash = CALayer()
      flash.frame = host.bounds
      flash.backgroundColor = NSColor.white.cgColor
      flash.opacity = 0
      host.layer?.addSublayer(flash)

      panel.contentView = host
      framePanel = panel
      frameLayer = border
      flashLayer = flash
    }

    guard let panel = framePanel, let border = frameLayer else { return }
    panel.setFrame(screen.frame, display: true)
    panel.contentView?.frame = NSRect(origin: .zero, size: screen.frame.size)
    border.frame = NSRect(origin: .zero, size: screen.frame.size)
    flashLayer?.frame = border.frame
    border.borderColor = currentAccent.withAlphaComponent(0.9).cgColor
    border.shadowColor = currentAccent.cgColor
    if border.animation(forKey: "doodBreathe") == nil {
      let pulse = CABasicAnimation(keyPath: "opacity")
      pulse.fromValue = 0.55
      pulse.toValue = 1.0
      pulse.duration = 1.4
      pulse.autoreverses = true
      pulse.repeatCount = .infinity
      border.add(pulse, forKey: "doodBreathe")
    }
    panel.alphaValue = 1
    if !panel.isVisible { panel.orderFrontRegardless() }
  }

  private func ensureCursorPanel(doodName: String) {
    if cursorPanel == nil {
      let panel = NSPanel(
        contentRect: NSRect(x: 0, y: 0, width: 176, height: 58),
        styleMask: [.borderless, .nonactivatingPanel],
        backing: .buffered, defer: false)
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = false
      panel.ignoresMouseEvents = true
      panel.level = .screenSaver
      panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]

      let host = NSView(frame: NSRect(x: 0, y: 0, width: 176, height: 58))
      host.wantsLayer = true

      // Click target ring centered at (24, 34) in AppKit coords
      let ring = CAShapeLayer()
      ring.path = CGPath(ellipseIn: CGRect(x: 8, y: 18, width: 32, height: 32), transform: nil)
      ring.fillColor = NSColor.clear.cgColor
      ring.lineWidth = 2.4
      host.layer?.addSublayer(ring)

      // Mini Dood silhouette floating beside cursor
      let doodPath = CGMutablePath()
      doodPath.addRoundedRect(in: CGRect(x: 42, y: 16, width: 24, height: 21), cornerWidth: 9, cornerHeight: 9)
      // Left ear
      doodPath.move(to: CGPoint(x: 46, y: 35))
      doodPath.addLine(to: CGPoint(x: 43, y: 43))
      doodPath.addLine(to: CGPoint(x: 51, y: 37))
      doodPath.closeSubpath()
      // Right ear
      doodPath.move(to: CGPoint(x: 62, y: 35))
      doodPath.addLine(to: CGPoint(x: 65, y: 43))
      doodPath.addLine(to: CGPoint(x: 57, y: 37))
      doodPath.closeSubpath()

      let body = CAShapeLayer()
      body.path = doodPath
      body.strokeColor = NSColor(srgbRed: 0.055, green: 0.067, blue: 0.086, alpha: 1).cgColor
      body.lineWidth = 1.8
      body.shadowColor = NSColor.black.cgColor
      body.shadowOpacity = 0.55
      body.shadowRadius = 4
      body.shadowOffset = CGSize(width: 0, height: -2)
      host.layer?.addSublayer(body)

      let eyesPath = CGMutablePath()
      eyesPath.addEllipse(in: CGRect(x: 46.5, y: 24, width: 6, height: 6.5))
      eyesPath.addEllipse(in: CGRect(x: 55.5, y: 24, width: 6, height: 6.5))
      let eyes = CAShapeLayer()
      eyes.path = eyesPath
      eyes.fillColor = NSColor.white.cgColor
      body.addSublayer(eyes)

      let pupilsPath = CGMutablePath()
      pupilsPath.addEllipse(in: CGRect(x: 48.5, y: 25.8, width: 2.8, height: 2.8))
      pupilsPath.addEllipse(in: CGRect(x: 57.5, y: 25.8, width: 2.8, height: 2.8))
      let pupils = CAShapeLayer()
      pupils.path = pupilsPath
      pupils.fillColor = NSColor(srgbRed: 0.055, green: 0.067, blue: 0.086, alpha: 1).cgColor
      body.addSublayer(pupils)

      let bob = CABasicAnimation(keyPath: "transform.translation.y")
      bob.fromValue = 0
      bob.toValue = 3
      bob.duration = 0.65
      bob.autoreverses = true
      bob.repeatCount = .infinity
      body.add(bob, forKey: "doodBob")

      let pill = NSTextField(labelWithString: doodName)
      pill.frame = NSRect(x: 70, y: 18, width: 98, height: 22)
      pill.font = NSFont.systemFont(ofSize: 11, weight: .semibold)
      pill.textColor = .white
      pill.alignment = .center
      pill.wantsLayer = true
      pill.layer?.backgroundColor = NSColor(srgbRed: 0.07, green: 0.08, blue: 0.10, alpha: 0.92).cgColor
      pill.layer?.cornerRadius = 11
      pill.layer?.borderWidth = 1.2
      host.addSubview(pill)

      panel.contentView = host
      cursorPanel = panel
      cursorRingLayer = ring
      cursorDoodBodyLayer = body
      cursorBadgeLabel = pill
    }
    cursorRingLayer?.strokeColor = currentAccent.cgColor
    cursorDoodBodyLayer?.fillColor = currentAccent.cgColor
    cursorBadgeLabel?.stringValue = doodName
    cursorBadgeLabel?.layer?.borderColor = currentAccent.withAlphaComponent(0.75).cgColor
    cursorPanel?.alphaValue = 1
  }

  private func ensureHudPanel(on screen: NSScreen, doodName: String, actionText: String) {
    if hudPanel == nil {
      let width: CGFloat = 356
      let height: CGFloat = 60
      let origin = NSPoint(x: screen.visibleFrame.minX + 18, y: screen.visibleFrame.minY + 18)
      let panel = NSPanel(
        contentRect: NSRect(origin: origin, size: NSSize(width: width, height: height)),
        styleMask: [.borderless, .nonactivatingPanel],
        backing: .buffered, defer: false)
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = true
      panel.isMovableByWindowBackground = true
      panel.level = .screenSaver
      panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]

      let blur = NSVisualEffectView(frame: NSRect(x: 0, y: 0, width: width, height: height))
      blur.material = .hudWindow
      blur.blendingMode = .behindWindow
      blur.state = .active
      blur.wantsLayer = true
      blur.layer?.cornerRadius = 14
      blur.layer?.borderWidth = 1.2
      blur.layer?.masksToBounds = true

      let dot = NSView(frame: NSRect(x: 14, y: 25, width: 10, height: 10))
      dot.wantsLayer = true
      dot.layer?.cornerRadius = 5
      blur.addSubview(dot)

      let title = NSTextField(labelWithString: "\(doodName) · Dood")
      title.frame = NSRect(x: 32, y: 32, width: 225, height: 18)
      title.font = NSFont.systemFont(ofSize: 12, weight: .semibold)
      title.textColor = .white
      title.lineBreakMode = .byTruncatingTail
      blur.addSubview(title)

      let action = NSTextField(labelWithString: actionText)
      action.frame = NSRect(x: 32, y: 11, width: 225, height: 16)
      action.font = NSFont.monospacedSystemFont(ofSize: 10.5, weight: .regular)
      action.textColor = NSColor(white: 0.78, alpha: 1)
      action.lineBreakMode = .byTruncatingTail
      blur.addSubview(action)

      let stop = NSButton(title: "Stop", target: self, action: #selector(stopButtonPressed))
      stop.frame = NSRect(x: width - 86, y: 15, width: 74, height: 30)
      stop.bezelStyle = .rounded
      stop.isBordered = false
      stop.wantsLayer = true
      stop.layer?.backgroundColor = NSColor(srgbRed: 0.898, green: 0.282, blue: 0.302, alpha: 1).cgColor
      stop.layer?.cornerRadius = 9
      stop.attributedTitle = NSAttributedString(
        string: "Stop ⌃⌥⇧H",
        attributes: [
          .foregroundColor: NSColor.white,
          .font: NSFont.systemFont(ofSize: 10.5, weight: .semibold),
        ])
      stop.toolTip = "Ctrl+Option+Shift+H"
      blur.addSubview(stop)

      panel.contentView = blur
      hudPanel = panel
      hudTitleLabel = title
      hudActionLabel = action
      hudDotView = dot
    }

    hudTitleLabel?.stringValue = "\(doodName) · Dood"
    hudActionLabel?.stringValue = actionText
    hudDotView?.layer?.backgroundColor = currentAccent.cgColor
    hudPanel?.contentView?.layer?.borderColor = currentAccent.withAlphaComponent(0.55).cgColor
    hudPanel?.alphaValue = 1
    if hudPanel?.isVisible != true {
      hudPanel?.orderFrontRegardless()
    }
  }

  @objc private func stopButtonPressed() {
    triggerAbort()
  }

  // MARK: - Coordinate & Color Helpers

  static func cgToNSPoint(_ pt: CGPoint) -> NSPoint {
    let primaryHeight = NSScreen.screens.first?.frame.height ?? 900
    return NSPoint(x: pt.x, y: primaryHeight - pt.y)
  }

  static func color(fromHex hex: String) -> NSColor {
    var clean = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if clean.hasPrefix("#") { clean.removeFirst() }
    guard clean.count == 6, let val = UInt32(clean, radix: 16) else {
      return NSColor(srgbRed: 0.631, green: 0.976, blue: 0.267, alpha: 1)
    }
    let r = CGFloat((val >> 16) & 0xFF) / 255.0
    let g = CGFloat((val >> 8) & 0xFF) / 255.0
    let b = CGFloat(val & 0xFF) / 255.0
    return NSColor(srgbRed: r, green: g, blue: b, alpha: 1)
  }
}
