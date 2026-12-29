import AppKit
import WebKit

final class HabitatWebView: WKWebView {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

private final class HabitatPanel: NSPanel {
  override var canBecomeKey: Bool { frame.width > 278 }
}

final class EdgeController {
  private var notificationTask: DispatchWorkItem?
  private var lastLook: TimeInterval = 0
  private var lastProbe: TimeInterval = 0
  private var lastJob: Double?
  private var passive = false
  private var notices = EdgeNotices()
  private var preview: String?
  private var previewTask: DispatchWorkItem?
  private var lead: Int? {
    if let preview { return notices.effectiveRoster.firstIndex(of: preview) }
    return notices.index
  }
  private var leadBotIndex: Int? {
    let list = notices.effectiveRoster
    guard let lead, list.indices.contains(lead) else { return nil }
    return allIds.firstIndex(of: list[lead])
  }
  private var allIds: [String] = []
  private var selected = 0
  private var displays = NSScreen.screens
  private var global: Any?
  private var local: Any?
  private var popoverMonitors = [Any]()
  private var hideTask: DispatchWorkItem?
  private var hoverTask: DispatchWorkItem?
  private var panel: NSPanel?
  private var screen: NSScreen?
  private(set) var chatOnly = false
  private var enabled = false
  private var left = false
  private var align: EdgeVerticalAlign = .center
  private var eyesOnly = false
  private var slots = 6
  private var count = 3
  private var cursor: NSPoint?
  private var suppressed = false
  private var viewReady = false
  private var pendingDrawer: (selection: Int, fromMenuBar: Bool)?
  private var directChat = false
  private(set) var menuBarOpen = false
  private var menuBarAnchor: NSRect?
  private(set) var drawer = false
  private(set) var view: WKWebView?
  private let create: (NSWindow) -> WKWebView
  private let onVisibility: () -> Void
  static let triggerMargin: CGFloat = 3
  static let triggerDwellSeconds: TimeInterval = 0.30
  private let margin: CGFloat = EdgeController.triggerMargin
  private let dwellDelay: TimeInterval = EdgeController.triggerDwellSeconds

  init(create: @escaping (NSWindow) -> WKWebView, onVisibility: @escaping () -> Void) {
    self.create = create
    self.onVisibility = onVisibility
  }

  func configure(json: String) {
    let settings = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
    chatOnly = settings?["chatOnly"] as? Bool ?? false
    let nextEnabled = !chatOnly && (settings?["edge"] as? Bool ?? true)
    let nextLeft = settings?["leftEdge"] as? Bool ?? false
    let nextAlign = EdgeVerticalAlign(rawValue: settings?["edgeAlign"] as? String ?? "") ?? .center
    let previousStyle = eyesOnly
    eyesOnly = settings?["eyesOnly"] as? Bool ?? false
    let oldCount = count
    let oldLead = lead
    let rawBots = (settings?["bots"] as? [[String: Any]]) ?? []
    allIds = rawBots.compactMap { $0["id"] as? String }
    let enabledSet = Set(
      rawBots.filter { ($0["onEdge"] as? Bool) != false }.compactMap { $0["id"] as? String })
    let orderedEdge = (settings?["edgeOrder"] as? [String])?.filter { enabledSet.contains($0) }
    let edgeIds: [String]
    if let orderedEdge, !orderedEdge.isEmpty {
      let seen = Set(orderedEdge)
      edgeIds = orderedEdge + allIds.filter { enabledSet.contains($0) && !seen.contains($0) }
    } else {
      edgeIds = allIds.filter { enabledSet.contains($0) }
    }
    notices.update(edgeIds, all: allIds)
    slots = max(1, min(8, settings?["edgeSlots"] as? Int ?? 6))
    count = min(slots, notices.effectiveRoster.count)
    if let preview, !notices.effectiveRoster.contains(preview) { self.preview = nil }
    let rawSelected = settings?["selected"] as? Int ?? 0
    selected = max(0, min(rawSelected, max(0, allIds.count - 1)))
    if nextLeft != left || nextAlign != align {
      left = nextLeft
      align = nextAlign
      if !menuBarOpen { dismiss(restore: false) }
    }
    let job = settings?["job"] as? [String: Any]
    // Live operations signal their actual completion, never the estimated end time.
    let finish = job?["live"] as? Bool == true ? nil : job?["finish"] as? Double
    if finish != lastJob || nextEnabled != enabled {
      lastJob = finish
      notificationTask?.cancel()
      notices.cancelTimer()
      if let finish, nextEnabled, let index = job?["lead"] as? Int, allIds.indices.contains(index) {
        let delay = max(0, finish / 1000 - Date().timeIntervalSince1970)
        let sender = allIds[index]
        let task = DispatchWorkItem { [weak self] in
          guard let self, self.enabled, self.lastJob == finish else { return }
          self.notices.add(sender: sender, thread: sender, timedJob: true)
          self.refreshNotice()
        }
        notificationTask = task
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: task)
      }
    }
    if enabled == nextEnabled {
      if previousStyle != eyesOnly, passive, let screen, let lead, oldLead == lead,
        oldCount == count
      {
        // Keep the sender and hover anchor in place while changing the crop.
        let layout = EdgeLayout(visible: screen.visibleFrame, count: count, align: align)
        let frame = layout.noticeFrame(
          display: screen.frame, index: lead, left: left, eyesOnly: eyesOnly)
        panel?.setFrame(frame, display: true)
      }
      if oldCount != count, let screen, panel?.isVisible == true, !drawer, !passive {
        show(on: screen, expanded: false)
      }
      if oldLead != lead || oldCount != count || panel?.isVisible != true { refreshNotice() }
      return
    }
    enabled = nextEnabled
    if enabled {
      let mask: NSEvent.EventTypeMask = [.mouseMoved, .leftMouseDown, .rightMouseDown]
      global = NSEvent.addGlobalMonitorForEvents(matching: mask) { [weak self] event in
        self?.handle(event)
      }
      local = NSEvent.addLocalMonitorForEvents(matching: mask) { [weak self] event in
        self?.handle(event)
        return event
      }
      if lead != nil { refreshNotice() }
    } else {
      stopEdgeMonitors()
    }
  }

  private func cancelHover() {
    hoverTask?.cancel()
    hoverTask = nil
  }

  private func stopEdgeMonitors() {
    cancelHover()
    notificationTask?.cancel()
    previewTask?.cancel()
    preview = nil
    notices.update([])

    if !menuBarOpen { dismiss(restore: false) }
    if let global { NSEvent.removeMonitor(global) }
    if let local { NSEvent.removeMonitor(local) }
    global = nil
    local = nil
    enabled = false
  }

  private func clearPopoverMonitors() {
    for monitor in popoverMonitors { NSEvent.removeMonitor(monitor) }
    popoverMonitors.removeAll()
  }

  private func installPopoverMonitors() {
    clearPopoverMonitors()
    guard global == nil else { return }
    let mask: NSEvent.EventTypeMask = [.leftMouseDown, .rightMouseDown]
    if let g = NSEvent.addGlobalMonitorForEvents(
      matching: mask,
      handler: { [weak self] event in
        self?.handleOutsideClick(event)
      })
    {
      popoverMonitors.append(g)
    }
    if let l = NSEvent.addLocalMonitorForEvents(
      matching: mask,
      handler: { [weak self] event in
        self?.handleOutsideClick(event)
        return event
      })
    {
      popoverMonitors.append(l)
    }
  }

  private func handleOutsideClick(_ event: NSEvent) {
    guard menuBarOpen, let panel, panel.isVisible else { return }
    let p = NSEvent.mouseLocation
    if let anchor = menuBarAnchor, anchor.contains(p) { return }
    if !panel.frame.contains(p) { dismiss() }
  }

  func stop() {
    clearPopoverMonitors()
    notificationTask?.cancel()
    previewTask?.cancel()
    preview = nil
    notices.update([])

    dismiss(restore: false)
    if let global { NSEvent.removeMonitor(global) }
    if let local { NSEvent.removeMonitor(local) }
    global = nil
    local = nil
    enabled = false
  }

  private func handle(_ event: NSEvent) {
    guard !NSApp.isHidden else { return }
    if event.type != .mouseMoved {
      if let panel, panel.isVisible, !passive {
        let p = NSEvent.mouseLocation
        if let anchor = menuBarAnchor, anchor.contains(p) { return }
        if !panel.frame.contains(p) || (!drawer && event.type == .rightMouseDown) {
          dismiss()
        }
      }
      return
    }
    guard enabled else { return }
    if (panel?.isVisible != true || passive) && hoverTask == nil {
      let now = ProcessInfo.processInfo.systemUptime
      if now - lastProbe < 0.04 { return }
      lastProbe = now
    }
    move(to: NSEvent.mouseLocation)
  }

  func move(to p: NSPoint) {
    guard enabled, count > 0, !drawer else { return }
    cursor = p
    if let panel, panel.isVisible, !passive {
      let distance = left ? p.x - panel.frame.minX : panel.frame.maxX - p.x
      if panel.frame.insetBy(dx: -10, dy: -12).contains(p), distance >= 0, distance < 136 {
        hideTask?.cancel()
        hideTask = nil
        let hit = distance <= 111 && p.y >= panel.frame.minY && p.y <= panel.frame.maxY
        let now = ProcessInfo.processInfo.systemUptime
        if now - lastLook >= 1.0 / 30 {
          lastLook = now
          view?.evaluateJavaScript(
            "window.edgeLook?.(\(p.x - panel.frame.minX),\(panel.frame.maxY - p.y))")
        }
        if panel.ignoresMouseEvents == hit { panel.ignoresMouseEvents = !hit }
      } else {
        panel.ignoresMouseEvents = true
        if hideTask == nil {
          let work = DispatchWorkItem { [weak self] in self?.dismiss() }
          hideTask = work
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.22, execute: work)
        }
      }
      return
    }
    guard let display = displays.first(where: { $0.frame.contains(p) }) else {
      cancelHover()
      return
    }
    let onNotice = passive && panel?.frame.contains(p) == true
    let distance = abs(p.x - (left ? display.frame.minX : display.frame.maxX))
    let layout = EdgeLayout(visible: display.visibleFrame, count: count, align: align)
    guard onNotice || (distance <= margin && layout.triggers(at: p.y)) else {
      cancelHover()
      suppressed = false
      return
    }
    guard onNotice || !suppressed else {
      cancelHover()
      return
    }
    if onNotice {
      cancelHover()
      screen = display
      show(on: display, expanded: false)
      return
    }
    guard hoverTask == nil else { return }
    let work = DispatchWorkItem { [weak self] in
      guard let self else { return }
      self.hoverTask = nil
      guard self.enabled, !self.drawer, !self.suppressed,
        self.panel?.isVisible != true || self.passive
      else { return }
      let live = NSEvent.mouseLocation
      guard let currentDisplay = self.displays.first(where: { $0.frame.contains(live) }) else { return }
      let liveDist = abs(live.x - (self.left ? currentDisplay.frame.minX : currentDisplay.frame.maxX))
      let liveLayout = EdgeLayout(visible: currentDisplay.visibleFrame, count: self.count, align: self.align)
      guard liveDist <= self.margin, liveLayout.triggers(at: live.y) else { return }
      self.cursor = live
      self.screen = currentDisplay
      self.show(on: currentDisplay, expanded: false)
    }
    hoverTask = work
    DispatchQueue.main.asyncAfter(deadline: .now() + dwellDelay, execute: work)
  }

  func screensChanged() {
    displays = NSScreen.screens
    screen = nil
    dismiss(restore: false)
    restoreNotice()
  }

  func restoreNotice() {
    guard enabled, lead != nil, !NSApp.isHidden, panel?.isVisible != true,
      let target = screen ?? NSScreen.main ?? NSScreen.screens.first
    else { return }
    screen = target
    show(on: target, expanded: false, notice: true)
  }

  func restoreUnread(from stateJSON: String) {
    let previous = notices.pending
    notices.restoreUnread(from: stateJSON)
    if notices.pending != previous || (enabled && lead != nil && panel?.isVisible != true) {
      refreshNotice()
    }
  }

  private func refreshNotice() {
    let oldCount = count
    count = min(slots, notices.effectiveRoster.count)
    if passive { dismiss(restore: false) }
    if panel?.isVisible == true, !drawer, viewReady {
      if count == 0 {
        dismiss(restore: false)
      } else if oldCount != count, let screen {
        show(on: screen, expanded: false)
      } else {
        showRoster()
      }
    }
    restoreNotice()
  }

  func notify(sender: String, thread: String) {
    guard enabled else { return }
    previewTask?.cancel()
    preview = nil
    notices.add(sender: sender, thread: thread)
    refreshNotice()
  }

  func read(_ key: String) {
    let previous = notices.pending
    notices.read(key)
    if previous != notices.pending, !passive || previous.last != notices.current { refreshNotice() }
  }

  func previewNotice() {
    let list = notices.effectiveRoster
    let preferred =
      allIds.indices.contains(selected) && list.contains(allIds[selected])
      ? allIds[selected] : list.first
    guard enabled, let targetId = preferred else { return }
    previewTask?.cancel()
    preview = targetId
    refreshNotice()
    let task = DispatchWorkItem { [weak self] in
      self?.preview = nil
      self?.refreshNotice()
    }
    previewTask = task
    DispatchQueue.main.asyncAfter(deadline: .now() + 6, execute: task)
  }

  private func showDrawer(_ selection: Int, menu: Bool) {
    let key = directChat ? "" : (allIds.indices.contains(selection) ? notices.thread(forBotId: allIds[selection]) : nil) ?? ""
    if selection >= 0 {
      preview = nil
      previewTask?.cancel()
    }
    view?.callAsyncJavaScript(
      "window.showDrawer(index, fromMenu, key)",
      arguments: ["index": selection, "fromMenu": menu, "key": key], in: nil, in: .page)
  }

  func ready() {
    viewReady = true
    if panel?.isVisible != true {
      view?.evaluateJavaScript("window.hideEdge()")
    } else if passive, let lead {
      view?.evaluateJavaScript("window.showEyes?.(\(leadBotIndex ?? lead))")
    } else if drawer, let pending = pendingDrawer {
      pendingDrawer = nil
      showDrawer(pending.selection, menu: pending.fromMenuBar)
      if pending.selection >= 0 { panel?.makeKey() }
    } else if !drawer {
      showRoster()
    }
  }

  private func ensurePanel(frame: NSRect) -> NSPanel {
    if let panel { return panel }
    let host = HabitatPanel(
      contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered,
      defer: false)
    host.isOpaque = false
    host.backgroundColor = .clear
    host.hasShadow = false
    host.level = .floating
    host.hidesOnDeactivate = false
    host.acceptsMouseMovedEvents = true
    host.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    panel = host
    viewReady = false
    view = create(host)
    return host
  }

  private func showRoster() {
    guard let frame = panel?.frame else { return }
    let point = cursor ?? NSEvent.mouseLocation
    view?.callAsyncJavaScript(
      "window.showPeek(x, y, senders)",
      arguments: [
        "x": point.x - frame.minX, "y": frame.maxY - point.y,
        "senders": notices.pending.map(\.sender),
      ], in: nil, in: .page)
  }

  private func show(on display: NSScreen, expanded: Bool, notice: Bool = false) {
    cancelHover()
    hideTask?.cancel()
    hideTask = nil
    directChat = false
    menuBarOpen = false
    menuBarAnchor = nil
    clearPopoverMonitors()
    let visible = display.visibleFrame
    let layout = EdgeLayout(visible: visible, count: count, align: align)
    let lead = self.lead ?? 0
    let frame: NSRect
    if notice {
      frame = layout.noticeFrame(
        display: display.frame, index: lead, left: left, eyesOnly: eyesOnly)
    } else {
      let outer = expanded ? visible : display.frame
      let width: CGFloat = expanded ? min(492, visible.width - 12) : 278
      let height = expanded ? min(visible.height - 20, 664) : layout.stackHeight
      let y = expanded ? layout.drawerMinY(height: height) : layout.stackMinY
      frame = NSRect(
        x: left ? outer.minX : outer.maxX - width, y: y,
        width: width, height: height)
    }
    let panel = ensurePanel(frame: frame)
    drawer = expanded
    passive = notice
    panel.hasShadow = expanded
    panel.ignoresMouseEvents = notice
    panel.setFrame(frame, display: true)
    panel.orderFrontRegardless()
    if !expanded && viewReady {
      if notice { view?.evaluateJavaScript("window.showEyes?.(\(leadBotIndex ?? lead))") } else { showRoster() }
    }
    onVisibility()
  }

  func toggleMenuBar(anchor: NSRect, on display: NSScreen, besidePet: Bool = false, botId: String? = nil) {
    if menuBarOpen && panel?.isVisible == true {
      dismiss()
      return
    }
    cancelHover()
    hideTask?.cancel()
    hideTask = nil
    screen = display
    let bounds = display.visibleFrame
    var frame = MenuBarLayout(visible: bounds, anchor: anchor).panelFrame()
    directChat = besidePet
    if besidePet {
      let x = anchor.midX > bounds.midX ? anchor.minX - frame.width : anchor.maxX
      frame.origin.x = max(bounds.minX, min(bounds.maxX - frame.width, x))
      frame.origin.y = max(bounds.minY, min(bounds.maxY - frame.height, anchor.midY - frame.height/2))
    }
    let panel = ensurePanel(frame: frame)
    drawer = true
    passive = false
    menuBarOpen = true
    menuBarAnchor = anchor
    panel.hasShadow = true
    panel.ignoresMouseEvents = false
    panel.setFrame(frame, display: true)
    panel.makeKeyAndOrderFront(nil)
    installPopoverMonitors()
    let preferredIdx = botId.flatMap { allIds.firstIndex(of: $0) }
    let target = preferredIdx ?? max(0, min(selected, max(0, allIds.count - 1)))
    if viewReady {
      pendingDrawer = nil
      showDrawer(target, menu: true)
    } else {
      pendingDrawer = (target, true)
    }
    onVisibility()
  }

  func dismissMenuBar() {
    if menuBarOpen { dismiss() }
  }

  func expand(selection: Int) {
    guard let screen, panel?.isVisible == true, selection >= -1, selection < allIds.count else { return }
    show(on: screen, expanded: true)
    if selection >= 0 { panel?.makeKey() }
    if viewReady {
      pendingDrawer = nil
      showDrawer(selection, menu: false)
    } else {
      pendingDrawer = (selection, false)
    }
  }

  func dismiss(restore: Bool = true) {
    cancelHover()
    hideTask?.cancel()
    hideTask = nil
    clearPopoverMonitors()
    let wasMenuBar = menuBarOpen
    directChat = false
    menuBarOpen = false
    menuBarAnchor = nil
    pendingDrawer = nil
    guard let panel, panel.isVisible else { return }
    passive = false
    suppressed = drawer && !wasMenuBar
    drawer = false
    panel.hasShadow = false
    panel.ignoresMouseEvents = true
    panel.orderOut(nil)
    view?.evaluateJavaScript("window.hideEdge?.()")
    onVisibility()
    if restore { restoreNotice() }
  }
}
