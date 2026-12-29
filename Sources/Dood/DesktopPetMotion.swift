import AppKit
import WebKit

/// Frame updates exist only during a walk or jump. Window bounds are sampled
/// once on release and occasionally while resting on a window.
final class DesktopPetMotion {
  weak var panel: PetPanel?
  weak var view: WKWebView?
  var chatting: () -> Bool = { false }
  private var tick: Timer?
  private var rest: Timer?
  private var perch: Timer?
  private var arrival: Timer?
  private var local: Any?
  private var global: Any?
  private var swipeMonitor: Any?
  private var keyMonitor: Any?
  private var lastSpaceDirection: Int = 0
  private var lastSpaceDirectionAt: Double = 0
  private var looking = false
  private var active = false
  private var held = false
  private var ready = false
  private var auto = true
  private var asleep = false
  private var reduced = false
  private var lastLook = 0.0
  private var lastDrag = 0.0
  private var velocity = CGPoint.zero
  private var lastOrigin = CGPoint.zero
  private var perchID: UInt32?
  private var offset: CGFloat = 0
  private let pinKey = "desktopDoodPinned"
  var pinned: Bool { UserDefaults.standard.bool(forKey: pinKey) }
  var perched: Bool { perchID != nil }
  private var quiet: Bool { reduced || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }
  private var wander: Bool { active && auto && !held && !quiet && !asleep && !pinned }
  private var now: Double { ProcessInfo.processInfo.systemUptime }

  private func send(_ method: String, _ args: [Any] = []) {
    view?.callAsyncJavaScript("window.desktopPet?.[method](...args)",
      arguments: ["method": method, "args": args], in: nil, in: .page)
  }

  func configure(_ data: [String: String]) {
    ready = true
    reduced = data["reduce"] == "1"
    asleep = data["sleep"] == "1"
    auto = data["auto"] != "0"
    if !held && arrival == nil {
      if !wander { stopMotion() }
      if tick == nil { settle() }
      gaze(force: true)
    }
  }

  private func stopMotion() {
    tick?.invalidate()
    tick = nil
    rest?.invalidate()
    rest = nil
    perch?.invalidate()
    perch = nil
    send("pose", ["idle"])
  }

  private func installSwipeMonitors() {
    guard swipeMonitor == nil else { return }
    swipeMonitor = NSEvent.addGlobalMonitorForEvents(matching: .scrollWheel) { [weak self] event in
      guard let self, self.panel?.isVisible == true else { return }
      let dx = event.scrollingDeltaX
      guard abs(dx) >= 8, abs(dx) > abs(event.scrollingDeltaY) * 1.25 else { return }
      let dir = event.isDirectionInvertedFromDevice ? (dx < 0 ? 1 : -1) : (dx > 0 ? 1 : -1)
      self.recordSpaceDirection(dir)
    }
    keyMonitor = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] event in
      guard let self, self.panel?.isVisible == true, event.modifierFlags.contains(.control) else { return }
      if event.keyCode == 124 { self.recordSpaceDirection(1) }
      else if event.keyCode == 123 { self.recordSpaceDirection(-1) }
    }
  }

  private func removeSwipeMonitors() {
    if let swipeMonitor { NSEvent.removeMonitor(swipeMonitor) }
    if let keyMonitor { NSEvent.removeMonitor(keyMonitor) }
    swipeMonitor = nil
    keyMonitor = nil
  }

  func recordSpaceDirection(_ dir: Int) {
    guard dir == 1 || dir == -1 else { return }
    lastSpaceDirection = dir
    lastSpaceDirectionAt = now
  }

  static func spaceArrivalPlan(
    direction: Int, targetX: CGFloat, panelWidth: CGFloat, bounds: CGRect
  ) -> (startX: CGFloat, endX: CGFloat) {
    let minX = bounds.minX
    let maxX = max(minX, bounds.maxX - panelWidth)
    if direction > 0 {
      let endX = min(maxX, max(targetX, minX + min(180, (maxX - minX) * 0.32)))
      return (minX, endX)
    }
    if direction < 0 {
      let endX = max(minX, min(targetX, maxX - min(180, (maxX - minX) * 0.32)))
      return (maxX, endX)
    }
    let startX = targetX + panelWidth / 2 < bounds.midX ? maxX : minX
    return (startX, min(maxX, max(minX, targetX)))
  }

  func visible(_ value: Bool) {
    guard active != value else { return }
    active = value
    if !active {
      stopMotion()
      for m in [local, global].compactMap({ $0 }) { NSEvent.removeMonitor(m) }
      local = nil
      global = nil
      if arrival == nil {
        removeSwipeMonitors()
        held = false
      }
      return
    }
    guard arrival == nil else { return }
    installSwipeMonitors()
    local = NSEvent.addLocalMonitorForEvents(matching: .mouseMoved) { [weak self] e in
      self?.gaze()
      return e
    }
    global = NSEvent.addGlobalMonitorForEvents(matching: .mouseMoved) { [weak self] _ in self?.gaze() }
    gaze(force: true)
    if !held { settle() }
  }

  func suspend() {
    arrival?.invalidate()
    arrival = nil
    removeSwipeMonitors()
    visible(false)
    panel?.alphaValue = 1
    panel?.ignoresMouseEvents = false
  }

  private func gaze(force: Bool = false) {
    guard active, ready, let frame = panel?.frame, !held else { return }
    let p = NSEvent.mouseLocation
    let near = !asleep && !quiet && frame.insetBy(dx: -185, dy: -185).contains(p)
    guard near || looking else { return }
    let time = now
    if near && !force && time - lastLook < 0.032 { return }
    lastLook = time
    looking = near
    if near { send("look", [p.x - frame.minX, frame.maxY - p.y]) }
    else { send("look") }
  }

  private func space() -> PetPhysics? {
    guard let panel, let screen = panel.screen ?? NSScreen.main else { return nil }
    return PetPhysics(bounds: screen.visibleFrame, size: panel.frame.size)
  }

  private func windows() -> [PetPhysics.Surface] {
    guard let primary = NSScreen.screens.first,
      let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
        kCGNullWindowID) as? [[String: Any]] else { return [] }
    return list.compactMap { row in
      guard let id = row[kCGWindowNumber as String] as? UInt32,
        Int(id) != panel?.windowNumber, row[kCGWindowLayer as String] as? Int == 0,
        (row[kCGWindowAlpha as String] as? Double ?? 1) > 0,
        let dict = row[kCGWindowBounds as String] as? [String: Any],
        var frame = CGRect(dictionaryRepresentation: dict as CFDictionary),
        frame.width >= 85, frame.height >= 48 else { return nil }
      frame.origin.y = primary.frame.maxY - frame.maxY
      return PetPhysics.Surface(id, frame)
    }
  }

  func press() {
    held = true
    stopMotion()
    velocity = .zero
    lastOrigin = panel?.frame.origin ?? .zero
    lastDrag = now
  }

  func drag(_ point: CGPoint) {
    guard held else { return }
    perchID = nil
    let time = now
    let dt = max(0.008, time - lastDrag)
    velocity.x = 0.56 * velocity.x + 0.44 * (point.x - lastOrigin.x) / dt
    velocity.y = 0.56 * velocity.y + 0.44 * (point.y - lastOrigin.y) / dt
    lastOrigin = point
    lastDrag = time
    if !quiet && time - lastLook > 0.025 {
      lastLook = time
      send("swing", [max(-1, min(1, velocity.x / 1100))])
    }
  }

  func release(moved: Bool) {
    held = false
    guard moved else { settle(); return }
    if now - lastDrag > 0.09 { velocity = .zero }
    drop(velocity: CGPoint(x: velocity.x * 0.36, y: velocity.y * 0.24), catchWindow: true)
  }

  func togglePin() {
    UserDefaults.standard.set(!pinned, forKey: pinKey)
    settle()
  }

  func settle() {
    guard ready, active, arrival == nil, !held, let panel, let space = space() else { return }
    stopMotion()
    panel.setFrameOrigin(space.clamp(panel.frame.origin))
    if pinned { perchID = nil; return }
    if perched { track(); return }
    if panel.frame.minY > space.bounds.minY + 1 { drop() }
    else { idle() }
  }

  private func track() {
    guard let id = perchID, let panel, let space = space() else { return }
    let list = windows()
    if let window = list.first(where: { $0.id == id }) {
      let p = space.clamp(CGPoint(x: window.frame.minX + offset, y: window.frame.maxY))
      if space.supports(window, at: p.x, among: list) {
        if panel.frame.origin != p { panel.setFrameOrigin(p); gaze(force: true) }
        if perch == nil {
          perch = Timer.scheduledTimer(withTimeInterval: 0.8, repeats: true) { [weak self] _ in self?.track() }
          perch?.tolerance = 0.16
          idle()
        }
        return
      }
    }
    drop()
  }

  func jumpDown() {
    drop(velocity: CGPoint(x: [-180, 180].randomElement()!, y: 240))
  }

  private func drop(velocity: CGPoint = .zero, catchWindow: Bool = false) {
    guard active, let panel, let space = space() else { return }
    stopMotion()
    perchID = nil
    if pinned { panel.setFrameOrigin(space.clamp(panel.frame.origin)); return }
    let f = space.drop(from: panel.frame.origin, velocity: velocity, windows: catchWindow ? windows() : [])
    if !quiet { send("pose", ["fall", velocity.x]) }
    animate(seconds: quiet ? 0 : f.duration, position: { f.position($0 * f.duration) }) { [weak self] in
      guard let self else { return }
      self.send("pose", [self.quiet ? "idle" : "land"])
      if let surface = f.surface {
        self.perchID = surface.id
        self.offset = f.end.x - surface.frame.minX
        self.track()
      } else { self.idle() }
    }
  }

  private func animate(seconds: Double, position: @escaping (Double) -> CGPoint, done: @escaping () -> Void) {
    let start = now
    guard seconds > 0.04 else { panel?.setFrameOrigin(position(1)); done(); return }
    let delay = 1.0 / (ProcessInfo.processInfo.isLowPowerModeEnabled ? 30 : 60)
    tick = Timer.scheduledTimer(withTimeInterval: delay, repeats: true) { [weak self] timer in
      guard let self, let panel = self.panel else { timer.invalidate(); return }
      let t = min(1, (self.now - start) / seconds)
      panel.setFrameOrigin(position(t))
      self.gaze()
      if t >= 1 {
        timer.invalidate()
        self.tick = nil
        done()
      }
    }
  }

  private func idle() {
    rest?.invalidate()
    guard wander else { return }
    rest = Timer.scheduledTimer(withTimeInterval: Double.random(in: 7...17), repeats: false) { [weak self] _ in
      guard let self, self.wander, let panel = self.panel, let space = self.space() else { return }
      if self.chatting() || panel.frame.insetBy(dx: -20, dy: -20).contains(NSEvent.mouseLocation) {
        self.idle()
      } else if self.perched && Bool.random() {
        self.jumpDown()
      } else if self.perched || Bool.random() {
        self.send("pose", [["wave", "stretch", "peek"].randomElement()!])
        self.idle()
      } else if Int.random(in: 0..<4) == 0 {
        self.jumpDown()
      } else {
        let start = panel.frame.origin
        let dx = CGFloat.random(in: 100...340) * (Bool.random() ? 1 : -1)
        var goal = space.clamp(CGPoint(x: start.x + dx, y: start.y))
        if abs(goal.x - start.x) < 70 { goal = space.clamp(CGPoint(x: start.x - dx, y: start.y)) }
        self.walk(to: goal, rush: false)
      }
    }
    rest?.tolerance = 1
  }

  private func walk(to end: CGPoint, rush: Bool) {
    guard let panel else { return }
    let start = panel.frame.origin
    let dx = end.x - start.x
    let duration = rush ? 1.65 : abs(dx) / (panel.frame.width * 0.66)
    let height = min(36, panel.frame.height * 0.16)
    send("pose", [rush ? "rush" : "walk", dx])
    animate(seconds: duration, position: { t in
      let x = start.x + dx * PetPhysics.stride(t)
      let hop = rush && t > 0.56 ? height * abs(sin((t - 0.56) / 0.44 * .pi * 2)) * (1 - t) * 2.8 : 0
      return CGPoint(x: x, y: start.y + hop)
    }) { [weak self] in
      self?.send("pose", [rush ? "brake" : "idle", dx])
      self?.idle()
    }
  }

  func spaceChanged() {
    guard let panel, panel.isVisible, !held, !pinned, !chatting() else { return }
    let dir = (now - lastSpaceDirectionAt <= 1.8) ? lastSpaceDirection : 0
    perchID = nil
    arrival?.invalidate()
    visible(false)
    panel.ignoresMouseEvents = true
    panel.alphaValue = 0
    arrival = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in
      guard let self, let panel = self.panel else { return }
      self.arrival = nil
      panel.ignoresMouseEvents = false
      guard panel.isVisible, let space = self.space() else { panel.alphaValue = 1; return }
      let baseTarget = space.clamp(CGPoint(x: panel.frame.minX, y: space.bounds.minY))
      let rush = self.auto && !self.quiet && !self.asleep && self.ready
      let plan = Self.spaceArrivalPlan(
        direction: dir, targetX: baseTarget.x, panelWidth: panel.frame.width, bounds: space.bounds)
      let endTarget = CGPoint(x: plan.endX, y: baseTarget.y)
      panel.setFrameOrigin(rush ? CGPoint(x: plan.startX, y: baseTarget.y) : baseTarget)
      panel.alphaValue = 1
      self.visible(true)
      if rush { self.stopMotion(); self.walk(to: endTarget, rush: true) }
    }
  }

  var changingSpace: Bool { arrival != nil }
}
