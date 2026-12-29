import AppKit
import WebKit

/// Frame updates exist only during a walk or jump. Window bounds are sampled
/// once on release and occasionally while resting on a window.
final class DesktopPetMotion {
  weak var panel: PetPanel?
  weak var view: WKWebView?
  var enabled = false
  var chatting: () -> Bool = { false }
  private var tick: Timer?
  private var rest: Timer?
  private var perch: Timer?
  private var arrival: Timer?
  private var arriving = false
  private var local: Any?
  private var global: Any?
  private var swipeMonitor: Any?
  private var localSwipeMonitor: Any?
  private var keyMonitor: Any?
  private var localKeyMonitor: Any?
  private var gestureStartX: CGFloat?
  private var lastSpaceID: Int?
  private var lastSpaceChangedAt: Double = 0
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

  init() {
    if let snapshot = currentDisplaySpaces() {
      lastSpaceID = snapshot.current
    }
  }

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

  private var naturalScroll: Bool {
    (UserDefaults.standard.object(forKey: "com.apple.swipescrolldirection") as? Bool) ?? true
  }

  private func handleNavigationEvent(_ event: NSEvent) {
    guard enabled || panel?.isVisible == true else { return }
    switch event.type {
    case .beginGesture:
      gestureStartX = nil
    case .endGesture:
      gestureStartX = nil
    case .gesture:
      let touches = event.allTouches().filter {
        $0.phase == .began || $0.phase == .moved || $0.phase == .stationary
      }
      guard touches.count >= 3 else {
        if touches.isEmpty { gestureStartX = nil }
        return
      }
      let avgX = touches.reduce(CGFloat(0)) { $0 + $1.normalizedPosition.x } / CGFloat(touches.count)
      if let startX = gestureStartX {
        let dx = avgX - startX
        if abs(dx) >= 0.035 {
          let dir = naturalScroll ? (dx < 0 ? 1 : -1) : (dx > 0 ? 1 : -1)
          recordSpaceDirection(dir)
        }
      } else {
        gestureStartX = avgX
      }
    case .swipe:
      let dx = event.deltaX
      guard abs(dx) > 0.1 else { return }
      // In AppKit swipe events, deltaX > 0 is swipe left, deltaX < 0 is swipe right.
      let dir = naturalScroll ? (dx > 0 ? 1 : -1) : (dx < 0 ? 1 : -1)
      recordSpaceDirection(dir)
    case .keyDown:
      guard event.modifierFlags.contains(.control) else { return }
      if event.keyCode == 124 { recordSpaceDirection(1) }
      else if event.keyCode == 123 { recordSpaceDirection(-1) }
    default:
      break
    }
  }

  private static let managedSpacesQuery: (() -> [[String: Any]]?) = {
    typealias MainConnFn = @convention(c) () -> UInt32
    typealias CopySpacesFn = @convention(c) (UInt32) -> Unmanaged<CFArray>?
    guard let handle = dlopen("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics", RTLD_LAZY),
      let mainSym = dlsym(handle, "CGSMainConnectionID"),
      let copySym = dlsym(handle, "CGSCopyManagedDisplaySpaces")
    else { return { nil } }
    let mainConn = unsafeBitCast(mainSym, to: MainConnFn.self)
    let copySpaces = unsafeBitCast(copySym, to: CopySpacesFn.self)
    return {
      copySpaces(mainConn())?.takeRetainedValue() as? [[String: Any]]
    }
  }()

  private static func displayUUID(for screen: NSScreen?) -> String? {
    guard let num = screen?.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else {
      return nil
    }
    guard let uuid = CGDisplayCreateUUIDFromDisplayID(CGDirectDisplayID(num.uint32Value))?.takeRetainedValue() else {
      return nil
    }
    return CFUUIDCreateString(nil, uuid) as String
  }

  private func currentDisplaySpaces() -> (current: Int, ordered: [Int])? {
    guard let list = Self.managedSpacesQuery() else { return nil }
    let uuid = Self.displayUUID(for: panel?.screen ?? NSScreen.main)
    let entry =
      list.first(where: { ($0["Display Identifier"] as? String) == uuid })
      ?? list.first(where: { ($0["Display Identifier"] as? String) == "Main" })
      ?? list.first
    guard let entry,
      let cur = (entry["Current Space"] as? [String: Any])?["ManagedSpaceID"] as? Int,
      let spaces = entry["Spaces"] as? [[String: Any]]
    else { return nil }
    let ids = spaces.compactMap { $0["ManagedSpaceID"] as? Int }
    return ids.isEmpty ? nil : (cur, ids)
  }

  static func directionFromSpaceChange(previousID: Int?, currentID: Int, orderedIDs: [Int]) -> Int {
    guard let previousID, previousID != currentID,
      let oldIdx = orderedIDs.firstIndex(of: previousID),
      let newIdx = orderedIDs.firstIndex(of: currentID)
    else { return 0 }
    return newIdx > oldIdx ? 1 : -1
  }

  func syncSpaceBehavior() {
    guard let panel else { return }
    if lastSpaceID == nil, let snapshot = currentDisplaySpaces() {
      lastSpaceID = snapshot.current
    }
    panel.collectionBehavior = pinned
      ? [.canJoinAllSpaces, .fullScreenAuxiliary]
      : [.fullScreenAuxiliary]
  }

  func installSwipeMonitors() {
    guard swipeMonitor == nil else { return }
    let navMask: NSEvent.EventTypeMask = [.beginGesture, .gesture, .endGesture, .swipe]
    swipeMonitor = NSEvent.addGlobalMonitorForEvents(matching: navMask) { [weak self] event in
      self?.handleNavigationEvent(event)
    }
    localSwipeMonitor = NSEvent.addLocalMonitorForEvents(matching: navMask) { [weak self] event in
      self?.handleNavigationEvent(event)
      return event
    }
    keyMonitor = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] event in
      self?.handleNavigationEvent(event)
    }
    localKeyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
      self?.handleNavigationEvent(event)
      return event
    }
  }

  private func removeSwipeMonitors() {
    for monitor in [swipeMonitor, localSwipeMonitor, keyMonitor, localKeyMonitor].compactMap({ $0 }) {
      NSEvent.removeMonitor(monitor)
    }
    swipeMonitor = nil
    localSwipeMonitor = nil
    keyMonitor = nil
    localKeyMonitor = nil
    gestureStartX = nil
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
    let span = max(0, maxX - minX)
    let clampedTarget = min(maxX, max(minX, targetX))
    if direction > 0 {
      // Moving to the right Space: enter from the left edge and sprint left -> right.
      let startX = bounds.minX - panelWidth * 0.5
      let endX = min(maxX, max(clampedTarget, minX + span * 0.58))
      return (startX, endX)
    }
    if direction < 0 {
      // Moving to the left Space: enter from the right edge and sprint right -> left.
      let startX = bounds.maxX - panelWidth * 0.5
      let endX = max(minX, min(clampedTarget, maxX - span * 0.58))
      return (startX, endX)
    }
    let fromRight = clampedTarget + panelWidth / 2 < bounds.midX
    let startX = fromRight ? bounds.maxX - panelWidth * 0.5 : bounds.minX - panelWidth * 0.5
    return (startX, clampedTarget)
  }

  func visible(_ value: Bool, settle shouldSettle: Bool = true) {
    guard active != value else { return }
    active = value
    if !active {
      stopMotion()
      for m in [local, global].compactMap({ $0 }) { NSEvent.removeMonitor(m) }
      local = nil
      global = nil
      if arrival == nil { held = false }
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
    if shouldSettle && !held { settle() }
  }

  func suspend() {
    arrival?.invalidate()
    arrival = nil
    arriving = false
    removeSwipeMonitors()
    visible(false)
    panel?.alphaValue = 1
    panel?.ignoresMouseEvents = false
  }

  private func gaze(force: Bool = false) {
    guard active, ready, !held else { return }
    let time = now
    if !force && time - lastLook < (looking ? 0.033 : 0.05) { return }
    guard let frame = panel?.frame else { return }
    let p = NSEvent.mouseLocation
    let near = !asleep && !quiet && frame.insetBy(dx: -185, dy: -185).contains(p)
    if !near && !looking {
      lastLook = time
      return
    }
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
    syncSpaceBehavior()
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
    guard active, let id = perchID, let panel, let space = space() else { return }
    let list = windows()
    if let window = list.first(where: { $0.id == id }) {
      let p = space.clamp(CGPoint(x: window.frame.minX + offset, y: window.frame.maxY))
      if space.supports(window, at: p.x, among: list) {
        if panel.frame.origin != p { panel.setFrameOrigin(p); gaze(force: true) }
        if perch == nil {
          perch = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in self?.track() }
          perch?.tolerance = 0.35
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
    let sprintSpeed = max(840.0, panel.frame.width * 4.5)
    let duration = rush
      ? max(0.68, min(1.35, Double(abs(dx)) / sprintSpeed))
      : Double(abs(dx)) / Double(panel.frame.width * 0.66)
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
    var spaceDir = 0
    if let snapshot = currentDisplaySpaces() {
      if let prev = lastSpaceID, prev == snapshot.current,
        arrival != nil || arriving || (lastSpaceChangedAt > 0 && now - lastSpaceChangedAt < 2.5)
      {
        // Ignore duplicate activeSpaceDidChange notifications for the same Space.
        return
      }
      spaceDir = Self.directionFromSpaceChange(
        previousID: lastSpaceID, currentID: snapshot.current, orderedIDs: snapshot.ordered)
      lastSpaceID = snapshot.current
      lastSpaceChangedAt = now
    }
    guard let panel, enabled || panel.isVisible, !held, !pinned, !chatting() else { return }
    let fallbackDir = (now - lastSpaceDirectionAt <= 2.5) ? lastSpaceDirection : 0
    let dir = spaceDir != 0 ? spaceDir : fallbackDir
    perchID = nil
    arrival?.invalidate()
    visible(false)
    panel.ignoresMouseEvents = true
    panel.alphaValue = 0
    arrival = Timer.scheduledTimer(withTimeInterval: 1.1, repeats: false) { [weak self] _ in
      guard let self, let panel = self.panel else { return }
      self.arrival = nil
      self.arriving = true
      panel.ignoresMouseEvents = false
      guard self.enabled || panel.isVisible, let space = self.space() else {
        self.arriving = false
        panel.alphaValue = 1
        return
      }
      let baseTarget = space.clamp(CGPoint(x: panel.frame.minX, y: space.bounds.minY))
      let rush = self.auto && !self.quiet && !self.asleep && self.ready
      let plan = Self.spaceArrivalPlan(
        direction: dir, targetX: baseTarget.x, panelWidth: panel.frame.width, bounds: space.bounds)
      let endTarget = CGPoint(x: plan.endX, y: baseTarget.y)
      panel.orderOut(nil)
      panel.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
      panel.setFrameOrigin(rush ? CGPoint(x: plan.startX, y: baseTarget.y) : baseTarget)
      panel.orderFrontRegardless()
      self.syncSpaceBehavior()
      panel.setFrameOrigin(rush ? CGPoint(x: plan.startX, y: baseTarget.y) : baseTarget)
      self.view?.evaluateJavaScript("window.setVisible?.(true)")
      panel.alphaValue = 1
      self.arriving = false
      self.visible(true, settle: !rush)
      if rush { self.stopMotion(); self.walk(to: endTarget, rush: true) }
    }
  }

  var changingSpace: Bool { arrival != nil || arriving }
}
