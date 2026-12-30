import AppKit
import WebKit
import ServiceManagement
import UniformTypeIdentifiers

final class PetPanel: NSPanel {
  weak var motion: DesktopPetMotion?
  var reopen: (() -> Void)?
  var react: (() -> Void)?
  var context: (() -> NSMenu?)?
  private var start: NSPoint?
  private var origin = NSPoint.zero
  private var moved = false

  override func sendEvent(_ event: NSEvent) {
    switch event.type {
    case .leftMouseDown:
      motion?.press()
      start = NSEvent.mouseLocation
      origin = frame.origin
      moved = false
    case .leftMouseDragged:
      guard let start else { return }
      let p = NSEvent.mouseLocation
      if hypot(p.x - start.x, p.y - start.y) > 3 { moved = true }
      if moved {
        setFrameOrigin(NSPoint(x: origin.x + p.x - start.x, y: origin.y + p.y - start.y))
        motion?.drag(frame.origin)
      }
    case .leftMouseUp:
      motion?.release(moved: moved)
      if !moved {
        if event.clickCount > 1 { reopen?() } else { react?() }
      }
      start = nil
    case .rightMouseDown:
      context?()?.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
    default: super.sendEvent(event)
    }
  }
}

private final class MainStudioWindow: NSWindow {
  override func sendEvent(_ event: NSEvent) {
    if event.type == .leftMouseDown,
      event.locationInWindow.y >= frame.height - 20,
      event.locationInWindow.x >= 78
    {
      if event.clickCount == 2 {
        zoom(nil)
      } else {
        performDrag(with: event)
      }
      return
    }
    super.sendEvent(event)
  }
}

final class Studio: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler,
  NSWindowDelegate
{
  private var window: NSWindow!
  private var main: WKWebView!
  private var pet: PetPanel?
  private var mini: WKWebView?
  private let voice = VoiceDraft()
  private let terminal = ChatTerminal()
  private let htmlPreview = HTMLPreview()
  private let companion = DesktopPetMotion()
  private var screensAsleep = false
  private var statusItem: NSStatusItem?
  private let engine = Engine()
  private var scheduleWake: DispatchWorkItem?
  private let llm = LLMClient()
  private lazy var monitor = WatcherMonitor { [weak self] payload in
    self?.dispatchWatcherEvent(payload)
  }
  private lazy var edge = EdgeController(
    create: { [unowned self] in self.makeWeb($0) },
    onVisibility: { [weak self] in self?.visibility() })
  private lazy var desktopWidget = DesktopWidgetController(
    createView: { [unowned self] in self.makeWeb($0) },
    onBoundsSaved: { [weak self] rect, isCustom in
      self?.main?.callAsyncJavaScript(
        "window.onWidgetBounds?.(x, y, w, h, isCustom)",
        arguments: [
          "x": Double(rect.origin.x), "y": Double(rect.origin.y),
          "w": Double(rect.size.width), "h": Double(rect.size.height),
          "isCustom": isCustom,
        ], in: nil, in: .page)
    },
    onVisibility: { [weak self] in self?.visibility() })
  private var locale = "en"
  private var locales = [String: [String: String]]()
  private var studioSnapshot = StudioSnapshot()
  private var unreadableStudio: String?
  private var state: String { unreadableStudio ?? studioSnapshot.json }
  private let webDataStore = WKWebsiteDataStore.nonPersistent()
  private let studioWrites = DispatchQueue(label: "com.infinition.Dood.studio-writes", qos: .utility)
  private let web = Bundle.main.resourceURL!.appendingPathComponent("Web")
  private let file = FileManager.default.urls(
    for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("Doodarium/studio.json")
  private var capture: URL?
  private var shot = 0

  func applicationDidFinishLaunching(_ note: Notification) {
    if let i = CommandLine.arguments.firstIndex(of: "--capture"),
      CommandLine.arguments.indices.contains(i + 1)
    {
      capture = URL(fileURLWithPath: CommandLine.arguments[i + 1])
    } else {
      if FileManager.default.fileExists(atPath: file.path) {
        let saved = try? String(contentsOf: file, encoding: .utf8)
        if let saved, let parsed = try? StudioSnapshot(json: saved) {
          studioSnapshot = parsed
        } else {
          unreadableStudio = saved ?? ""
        }
      }
    }
    for lang in ["fr", "en"] {
      let data = try! Data(contentsOf: web.appendingPathComponent("locales/\(lang).json"))
      locales[lang] = try! JSONDecoder().decode([String: String].self, from: data)
    }
    locale = Locale.preferredLanguages.first?.hasPrefix("fr") == true ? "fr" : "en"
    menu()
    let visible = NSScreen.main?.visibleFrame.size ?? CGSize(width: 1280, height: 800)
    let size =
      capture == nil
      ? CGSize(width: min(1230, visible.width * 0.92), height: min(810, visible.height * 0.91))
      : CGSize(width: 1200, height: 800)
    window = MainStudioWindow(
      contentRect: NSRect(origin: .zero, size: size),
      styleMask: [.titled, .resizable, .closable, .miniaturizable, .fullSizeContentView],
      backing: .buffered, defer: false)
    window.title = "Dood"
    window.titleVisibility = .hidden
    window.titlebarAppearsTransparent = true
    window.isMovableByWindowBackground = false
    window.minSize = NSSize(width: 375, height: 540)
    window.backgroundColor = NSColor(white: 0.065, alpha: 1)
    window.isReleasedWhenClosed = false
    window.delegate = self
    main = makeWeb(window)
    window.center()
    if capture == nil {
      window.setFrameAutosaveName("studio")
      setupStatusItem()
      Task { [weak self] in
        await DocumentLibrary.shared.restore { [weak self] in
          self?.main.evaluateJavaScript("window.dispatchEvent(new Event('documentsChanged'))")
        }
      }
      let configuredHotLimit: Int = {
        guard let data = studioSnapshot.scene.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let n = obj["memoryContextLimit"] as? Int
        else { return 50 }
        return max(10, min(100, n))
      }()
      DispatchQueue.global(qos: .utility).async {
        _ = MemoryStore.shared.consolidate(maxHotPerScope: configuredHotLimit)
        _ = CheckpointStore.shared.prune()
      }
    }
    present()
    if capture == nil {
      edge.configure(json: studioSnapshot.scene)
      edge.restoreUnread(from: studioSnapshot.json)
      if edge.chatOnly { menu() }
      desktopWidget.configure(json: studioSnapshot.scene)
      if !edge.chatOnly && UserDefaults.standard.bool(forKey: petVisibleKey) {
        togglePet()
      }
      let savedPort = configuredBrowserPort()
      BrowserBridge.shared.onStatusChanged = { [weak self] st in
        self?.pushBrowserStatus(st)
      }
      BrowserBridge.shared.start(port: savedPort)
      let nc = NotificationCenter.default
      nc.addObserver(
        forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main
      ) { [weak self] _ in
        self?.visibility()
      }
      let ws = NSWorkspace.shared.notificationCenter
      for notification in [NSWorkspace.willSleepNotification, NSWorkspace.didWakeNotification,
                           NSWorkspace.screensDidWakeNotification] {
        ws.addObserver(forName: notification, object: nil, queue: .main) { [weak self] note in
          guard let self else { return }
          let asleep = note.name == NSWorkspace.willSleepNotification
          for view in [self.main, self.edge.view].compactMap({ $0 }) {
            view.callAsyncJavaScript("window.modelSleep?.(asleep)", arguments: ["asleep": asleep],
              in: nil, in: .page)
          }
        }
      }
      ws.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) {
        [weak self] _ in
        if self?.screensAsleep == false { self?.companion.spaceChanged() }
      }
      ws.addObserver(
        forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main
      ) { [weak self] _ in
        self?.screensAsleep = true
        self?.companion.suspend()
        self?.setAllViewsPausedForSleep(true)
      }
      ws.addObserver(
        forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main
      ) { [weak self] _ in
        self?.screensAsleep = false
        self?.visibility()
      }
    }
  }

  func applicationWillTerminate(_ note: Notification) {
    voice.stop()
    scheduleWake?.cancel()
    BrowserBridge.shared.stop()
    engine.stop()
    llm.cancelAll()
    terminal.stop()
    companion.suspend()
    monitor.stop()
    edge.stop()
    desktopWidget.stop()
    studioWrites.sync {}
  }
  func applicationDidChangeScreenParameters(_ note: Notification) {
    companion.settle()
    edge.screensChanged()
    desktopWidget.screensChanged()
  }

  private func makeWeb(_ host: NSWindow) -> WKWebView {
    host.delegate = self
    let config = WKWebViewConfiguration()
    config.websiteDataStore = webDataStore
    if host === window { config.mediaTypesRequiringUserActionForPlayback = [] }
    config.userContentController.add(self, name: "studio")
    let view = HabitatWebView(frame: host.contentView!.bounds, configuration: config)
    view.setValue(false, forKey: "drawsBackground")
    view.navigationDelegate = self
    host.contentView = view
    view.loadFileURL(web.appendingPathComponent("index.html"), allowingReadAccessTo: web)
    return view
  }

  func webView(
    _ view: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    decisionHandler(
      action.request.url?.standardizedFileURL.path
        == web.appendingPathComponent("index.html").standardizedFileURL.path
        && action.request.url?.isFileURL == true ? .allow : .cancel)
  }

  func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
    if view === main { voice.stop() }
    view.reload()
  }

  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
    Task { @MainActor in
      let granted = capture == nil ? await DocumentLibrary.shared.grantedBots() : nil
      let topics = capture == nil ? await DocumentLibrary.shared.botTopics() : [:]
      boot(view, granted: granted, topics: topics)
    }
  }

  private func boot(_ view: WKWebView, granted: [String]?, topics: [String: [String]] = [:]) {
    let skillsList: [[String: String]] =
      capture == nil
      ? SkillStore.list().map { ["slug": $0.slug, "name": $0.name, "description": $0.description] }
      : []
    let authSnapshot: [String: Any] =
      capture == nil
      ? ProviderAuthManager.authStatusSnapshot(providerIds: [])
      : [:]
    view.callAsyncJavaScript(
      "window.boot(args)",
      arguments: [
        "args": [
          "edgeView": view === edge.view, "pet": view === mini,
          "petBotId": UserDefaults.standard.string(forKey: petBotIdKey) ?? "",
          "loginItem": capture == nil && view === main ? LoginItem.state(SMAppService.mainApp).rawValue : "",
          "widgetView": view === desktopWidget.view,
          "platformCapabilities": [
            "os": "macos",
            "desktopWidget": true,
            "edgeOverlay": true,
            "nativeMenuBar": true,
          ] as [String: Any],
          "capture": capture != nil,
          "state": (view === mini || view === desktopWidget.view) ? studioSnapshot.scene : state, "locales": locales,
          "lang": capture == nil ? locale : "fr",
          "reduced": NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
          "hasKey": capture == nil && KeychainStore.hasKey(),
          "authStatus": authSnapshot,
          "skills": skillsList,
          "libraryBots": granted as Any? ?? NSNull(),
          "libraryTopics": topics,
          "browserStatus": BrowserBridge.shared.status(),
        ] as [String: Any]
      ], in: nil, in: .page
    ) { [weak self] result in
      if case .failure(let error) = result {
        NSLog("%@", String(describing: error))
        if self?.capture != nil { NSApp.terminate(nil) }
        return
      }
      if view === self?.edge.view { self?.edge.ready() }
      if view === self?.desktopWidget.view { self?.desktopWidget.ready() }
      self?.visibility()
      if self?.capture != nil { self?.snapshot() }
    }
  }

  private func snapshot() {
    let pages = ["home", "pods", "forge", "chat", "meet", "timeline", "profile", "nimbo"]
    guard let capture, shot < pages.count else {
      NSApp.terminate(nil)
      return
    }
    let name = pages[shot]
    switch name {
    case "profile":
      main.evaluateJavaScript("""
        state.owner={mode:'dood',design:4,tint:7,name:'Lio'}
        window.pageTo('chat')
        openOwnerProfile()
        """)
    case "nimbo":
      main.evaluateJavaScript("""
        document.querySelector('.ownerSheet')?.close()
        nimbo.open(current())
        """)
    default:
      main.evaluateJavaScript("window.pageTo('\(name)')")
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.85) { [self] in
      main.takeSnapshot(with: nil) { [self] image, _ in
        if let data = image?.tiffRepresentation, let rep = NSBitmapImageRep(data: data) {
          try? rep.representation(using: .png, properties: [:])?.write(
            to: capture.appendingPathComponent(name + ".png"))
        }
        shot += 1
        snapshot()
      }
    }
  }

  private func configuredBrowserPort() -> UInt16 {
    if let data = studioSnapshot.scene.data(using: .utf8),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let p = obj["browserPort"] as? Int, p >= 1024, p <= 65535
    {
      return UInt16(p)
    }
    return BrowserBridge.defaultPort
  }

  private func pushBrowserStatus(_ status: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: status),
      let json = String(data: data, encoding: .utf8)
    else { return }
    main?.callAsyncJavaScript(
      "window.onBrowserStatus?.(val)", arguments: ["val": json], in: nil, in: .page)
  }

  private func storedBot(_ id:String) -> [String:Any]? {
    let studio = try? JSONSerialization.jsonObject(with: Data(studioSnapshot.scene.utf8)) as? [String:Any]
    return (studio?["bots"] as? [[String:Any]])?.first { $0["id"] as? String == id }
  }
  private func projectScope(_ id:String)->String? {
    MemoryStore.projectScope(botId:id,workspace:storedBot(id)?["workspace"] as? String)
  }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    if let mini, message.webView === mini, message.frameInfo.isMainFrame,
      let data = message.body as? [String: String], data["action"] == "petMotionReady" {
      companion.configure(data)
      return
    }
    guard message.frameInfo.isMainFrame, message.webView === main || message.webView === edge.view,
      let data = message.body as? [String: String], let action = data["action"]
    else { return }
    let value = data["value"] ?? ""
    switch action {
    case "loginItem":
      guard capture == nil, message.webView === main else { return }
      if value == "settings" {
        SMAppService.openSystemSettingsLoginItems()
        return
      }
      do {
        if value == "enable" || value == "disable" {
          try LoginItem.set(value == "enable", on: SMAppService.mainApp)
        }
        let status = LoginItem.state(SMAppService.mainApp)
        pushLoginItem(failed: value == "enable" && status != .enabled && status != .approval)
      } catch {
        let status = LoginItem.state(SMAppService.mainApp)
        pushLoginItem(failed: status != .approval && (value == "enable" ? status != .enabled : status == .enabled))
      }
    case "save", "saveScene":
      guard capture == nil else { return }
      guard unreadableStudio == nil else {
        main.evaluateJavaScript("window.saveError()")
        return
      }
      let history = action == "save" ? data["threads"] : nil
      guard (action != "save" || history != nil), studioSnapshot.update(scene: value, threads: history) else { return }
      let saved = studioSnapshot
      // Keep snapshots ordered, including when a full save follows an object interaction.
      studioWrites.async { [weak self, file] in
        do {
          try FileManager.default.createDirectory(
            at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
          try saved.json.write(to: file, atomically: true, encoding: .utf8)
        } catch {
          DispatchQueue.main.async { [weak self] in
            self?.main.evaluateJavaScript("window.saveError()")
          }
        }
      }
      if action == "saveScene" {
        desktopWidget.syncScene(json: value)
      } else {
        let wasChatOnly = edge.chatOnly
        edge.configure(json: value)
        if edge.chatOnly != wasChatOnly {
          if edge.chatOnly {
            petEnabled = false
            companion.enabled = false
            pet?.orderOut(nil)
          }
          menu()
          visibility()
        }
        desktopWidget.configure(json: value)
      }
      for view in [main, edge.view].compactMap({ $0 }) where view !== message.webView {
        view.callAsyncJavaScript(
          "window.syncStudio?.(value, history)", arguments: ["value": value, "history": history ?? ""],
          in: nil, in: .page)
      }
      mini?.callAsyncJavaScript(
        "window.syncPet(value)", arguments: ["value": value], in: nil, in: .page)
    case "dragMainWindow":
      guard let win = message.webView?.window, win === window,
        (NSEvent.pressedMouseButtons & 1) != 0
      else { return }
      let startMouse = NSEvent.mouseLocation
      let startOrigin = win.frame.origin
      while let ev = NSApp.nextEvent(
        matching: [.leftMouseDragged, .leftMouseUp],
        until: Date().addingTimeInterval(30),
        inMode: .eventTracking,
        dequeue: true
      ) {
        if ev.type == .leftMouseUp { break }
        let cur = NSEvent.mouseLocation
        win.setFrameOrigin(
          NSPoint(x: startOrigin.x + (cur.x - startMouse.x), y: startOrigin.y + (cur.y - startMouse.y)))
      }
    case "zoomMainWindow":
      if let win = message.webView?.window, win === window {
        win.zoom(nil)
      }
    case "widgetStartDrag":
      desktopWidget.beginNativeDrag()
    case "widgetStartResize":
      desktopWidget.beginNativeResize(edge: value.isEmpty ? "br" : value)
    case "widgetMove":
      if let d = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
        let dx = obj["dx"] as? Double, let dy = obj["dy"] as? Double, dx.isFinite, dy.isFinite
      {
        desktopWidget.moveBy(dx: CGFloat(dx), dy: CGFloat(dy))
      }
    case "widgetSnap":
      desktopWidget.snapCurrentPosition()
    case "widgetResize":
      if let d = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
        let dw = obj["dw"] as? Double, let dh = obj["dh"] as? Double, dw.isFinite, dh.isFinite
      {
        desktopWidget.resizeBy(dw: CGFloat(dw), dh: CGFloat(dh), edge: (obj["edge"] as? String) ?? "br")
      }
    case "widgetResizeEnd":
      desktopWidget.finishResize()
    case "openFromWidget":
      present()
      main.callAsyncJavaScript(
        "window.openFromWidget?.(val)", arguments: ["val": value], in: nil, in: .page)
    case "terminal":
      guard let view = message.webView, let args = try? JSONDecoder().decode([String:String].self,from:Data(value.utf8)) else { return }
      terminal.handle(args, in:view, bot:storedBot(args["bot"] ?? ""))
    case "previewHTML":
      guard let host = message.webView?.window, let title = locales[locale]?["previewTitle"], value.utf8.count <= 2097152 else { return }
      htmlPreview.show(value,on:host,title:title)
    case "revealFile", "previewFile":
      guard capture == nil,
        let d = value.data(using: .utf8),
        let req = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
        let botId = req["botId"] as? String,
        let rawPath = req["path"] as? String,
        let bot = storedBot(botId),
        let ws = bot["workspace"] as? String, ws.hasPrefix("/")
      else { return }
      let root = URL(fileURLWithPath: ws).resolvingSymlinksInPath().standardizedFileURL
      let target = URL(fileURLWithPath: ToolRunner.resolvePath(rawPath, workspace: root.path))
        .resolvingSymlinksInPath().standardizedFileURL
      if ToolAccess.inside(target, root: root), FileManager.default.fileExists(atPath: target.path) {
        if action == "previewFile" {
          guard let host = message.webView?.window, let title = locales[locale]?["previewTitle"],
            ["htm","html"].contains(target.pathExtension.lowercased()),
            let info = try? target.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey]),
            info.isRegularFile == true, (info.fileSize ?? Int.max) <= 2097152,
            let source = try? String(contentsOf:target,encoding:.utf8)
          else { message.webView?.evaluateJavaScript("toast(t('previewError'))"); return }
          htmlPreview.show(source,on:host,title:title)
        } else { NSWorkspace.shared.activateFileViewerSelecting([target]) }
      }
    case "openChromeExtension":
      let path = BrowserBridge.extensionFolderPath()
      let url = URL(fileURLWithPath: path)
      if FileManager.default.fileExists(atPath: path) {
        NSWorkspace.shared.activateFileViewerSelecting([url])
      }
    case "browserSetPort":
      if let p = Int(value.trimmingCharacters(in: .whitespacesAndNewlines)),
        p >= 1024, p <= 65535
      {
        BrowserBridge.shared.start(port: UInt16(p))
      }
    case "browserStatus":
      pushBrowserStatus(BrowserBridge.shared.status())
    case "lang":
      if locale != value, locales[value] != nil {
        locale = value
        menu()
      }
    case "expand":
      if let selection = Int(value) { edge.expand(selection: selection) }
    case "hideEdge": edge.dismiss()
    case "openThread":
      guard message.webView === edge.view else { return }
      edge.dismiss()
      present()
      main.callAsyncJavaScript(
        "window.openThread(value)", arguments: ["value": value], in: nil, in: .page)
    case "studio":
      edge.dismiss()
      present()
      if ["home", "pods", "forge", "add", "chat", "timeline"].contains(value) {
        main.evaluateJavaScript(
          value == "add" ? "window.pageTo('forge',true)" : "window.pageTo('\(value)')")
      }
    case "detach": togglePet()
    case "petAvatars":
      if let d = value.data(using: .utf8),
        let map = try? JSONSerialization.jsonObject(with: d) as? [String: String]
      {
        var images: [String: NSImage] = [:]
        for (id, b64) in map {
          let raw = b64.components(separatedBy: ",").last ?? b64
          if let imgData = Data(base64Encoded: raw), let img = NSImage(data: imgData) {
            img.size = NSSize(width: 20, height: 20)
            images[id] = img
          }
        }
        petAvatarImages = images
      }
    case "saveKey":
      var providerId = "deepseek"
      var secret = value
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let key = obj["apiKey"] as? String
      {
        providerId = (obj["providerId"] as? String) ?? "deepseek"
        secret = key
      }
      _ = ProviderAuthManager.saveAPIKey(secret, providerId: providerId)
      broadcastAuthStatus([providerId])
    case "clearKey":
      var providerId = value.trimmingCharacters(in: .whitespacesAndNewlines)
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let pid = obj["providerId"] as? String
      {
        providerId = pid
      }
      if providerId.isEmpty { providerId = "deepseek" }
      ProviderAuthManager.deleteAPIKey(providerId: providerId)
      broadcastAuthStatus([providerId])
    case "refreshAuth":
      let ids = value.split(separator: ",").map(String.init)
      broadcastAuthStatus(ids)
    case "oauthStart":
      let provider = value.trimmingCharacters(in: .whitespacesAndNewlines)
      ProviderAuthManager.shared.startOAuth(provider: provider) { [weak self] ev in
        if let json = try? JSONSerialization.data(withJSONObject: ev),
          let str = String(data: json, encoding: .utf8)
        {
          DispatchQueue.main.async {
            self?.broadcastJS("window.onOAuthEvent?.(val)", arg: str)
            if (ev["status"] as? String) == "connected" {
              self?.broadcastAuthStatus([])
            }
          }
        }
      }
    case "oauthCancel":
      ProviderAuthManager.shared.cancelOAuth(provider: value.trimmingCharacters(in: .whitespacesAndNewlines))
    case "oauthSignOut":
      ProviderAuthManager.signOutOAuth(provider: value.trimmingCharacters(in: .whitespacesAndNewlines))
      broadcastAuthStatus([])
    case "discoverModels":
      if let data = value.data(using: .utf8),
        let req = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      {
        let providerId = (req["providerId"] as? String) ?? "deepseek"
        let kind = (req["kind"] as? String) ?? "openai"
        let authMode = (req["authMode"] as? String) ?? "apiKey"
        let baseURL = (req["baseURL"] as? String) ?? ""
        let inlineKey = req["apiKey"] as? String
        Task { [weak self] in
          var res = await ProviderAuthManager.discoverModels(
            providerId: providerId, kind: kind, authMode: authMode, baseURL: baseURL,
            inlineKey: inlineKey)
          res["providerId"] = providerId
          if let json = try? JSONSerialization.data(withJSONObject: res),
            let str = String(data: json, encoding: .utf8)
          {
            await MainActor.run {
              self?.broadcastJS("window.onModelsDiscovered?.(val)", arg: str)
            }
          }
        }
      }
    case "testAI":
      if let data = value.data(using: .utf8),
        let req = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      {
        let providerId = (req["providerId"] as? String) ?? "deepseek"
        let kind = (req["kind"] as? String) ?? "openai"
        let authMode = (req["authMode"] as? String) ?? "apiKey"
        let baseURL = req["baseURL"] as? String ?? "https://api.deepseek.com"
        let model = req["model"] as? String ?? "deepseek-v4-flash"
        let inlineKey = req["apiKey"] as? String
        llm.testConnection(
          providerId: providerId, kind: kind, authMode: authMode, baseURL: baseURL, model: model,
          apiKey: inlineKey
        ) { [weak self] ok, detail in
          let out: [String: Any] = ["ok": ok, "detail": detail, "providerId": providerId]
          if let json = try? JSONSerialization.data(withJSONObject: out),
            let str = String(data: json, encoding: .utf8)
          {
            DispatchQueue.main.async {
              self?.broadcastJS("window.onAITestResult?.(val)", arg: str)
            }
          }
        }
      }
    case "scheduleWake":
      guard capture == nil, message.webView === main else { return }
      scheduleWake?.cancel()
      scheduleWake = nil
      guard let deadline = Double(value), deadline.isFinite else { return }
      let delay = min(2147483, max(0.01, deadline / 1000 - Date().timeIntervalSince1970))
      let alarm = DispatchWorkItem { [weak self] in
        self?.main.callAsyncJavaScript(
          "window.onScheduleWake?.(val)", arguments: ["val": value], in: nil, in: .page)
      }
      scheduleWake = alarm
      DispatchQueue.main.asyncAfter(wallDeadline: .now() + delay, execute: alarm)
    case "engine":
      guard let req = try? JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String:Any],
        let id = req["id"] as? String else { return }
      let target = message.webView
      engine.request(req) { response in
        let payload:[String:Any] = ["id":id, "result":response]
        guard let data=try? JSONSerialization.data(withJSONObject:payload), let str=String(data:data,encoding:.utf8) else {return}
        DispatchQueue.main.async {
          target?.callAsyncJavaScript("window.onToolResult?.(val)", arguments:["val":str], in:nil,in:.page)
        }
      }
    case "voiceDraft":
      guard capture == nil, let view = message.webView, view === main else { return }
      guard !value.isEmpty else { return voice.stop() }
      guard window.isVisible, let request = try? JSONDecoder().decode([String:String].self, from:Data(value.utf8)),
        let key = request["id"] else { return }
      voice.start(locale: request["lang"] == "fr" ? "fr-FR" : "en-US") { [weak view] status, text in
        view?.callAsyncJavaScript("window.voiceResult(id,status,text)",
          arguments:["id":key,"status":status,"text":text],in:nil,in:.page)
      }
    case "pickChatFiles":
      guard let view = message.webView, let host = view.window else { return }
      let picker = NSOpenPanel()
      picker.canChooseDirectories = false
      picker.allowsMultipleSelection = true
      picker.beginSheetModal(for:host) { [weak view] response in
        let urls = response == .OK ? picker.urls : []
        Task { @MainActor in
          var files = [[String:Any]]()
          for url in urls.prefix(3) {
            if let file = await ChatAttachment.read(url) { files.append(file) }
          }
          view?.callAsyncJavaScript("window.pickedFiles(key,files,count)", arguments:[
            "key":value, "files":files, "count":urls.count
          ],in:nil,in:.page)
        }
      }
    case "llmRequest":
      let targetView = message.webView
      if let data = value.data(using: .utf8),
        let req = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let reqId = req["id"] as? String
      {
        llm.stream(requestId: reqId, payload: req, apiKey: nil) { event in
          guard let json = try? JSONSerialization.data(withJSONObject: event),
            let str = String(data: json, encoding: .utf8)
          else { return }
          DispatchQueue.main.async {
            targetView?.callAsyncJavaScript(
              "window.onLLMEvent?.(val)", arguments: ["val": str], in: nil, in: .page)
          }
        }
      }
    case "llmEndTurn":
      llm.endTurn(value)
    case "llmCancel":
      llm.cancel(requestId: value)
    case "syncWatchers":
      if capture == nil { monitor.sync(json: value, studio:studioSnapshot.scene) }
    case "checkWatcher":
      monitor.checkNow(id: value)
    case "notifyEdge":
      guard let notice = try? JSONDecoder().decode([String: String].self, from: Data(value.utf8)),
        let sender = notice["sender"], let thread = notice["thread"] else { return }
      if notice["reading"] == "yes", message.webView?.window?.isKeyWindow == true { return }
      edge.notify(sender: sender, thread: thread)
    case "previewEdge":
      edge.previewNotice()
    case "readEdge":
      if message.webView?.window?.isKeyWindow == true || (message.webView === edge.view && edge.drawer) {
        edge.read(value)
      }
    case "openURL":
      if let url = URL(string: value), ["http", "https", "mailto"].contains(url.scheme?.lowercased())
      {
        NSWorkspace.shared.open(url)
      }
    case "copyText":
      guard capture == nil else { return }
      let pb = NSPasteboard.general
      pb.clearContents()
      pb.setString(value, forType: .string)
    case "hudThought":
      guard capture == nil,
        let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { return }
      let botName = (obj["bot"] as? String ?? "Dood").trimmingCharacters(in: .whitespacesAndNewlines)
      let text = (obj["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let accent = BrowserTools.accentHex(for: obj["color"] as? Int)
      ComputerOverlay.shared.updateThought(doodName: botName, accentHex: accent, text: text)
      BrowserTools.updateThought(doodName: botName, text: text)
    case "ownerPhoto":
      guard capture == nil, message.webView === main else { return }
      let picker = NSOpenPanel()
      picker.allowedContentTypes = [.png, .jpeg, .heic, .webP, .tiff]
      picker.allowsMultipleSelection = false
      picker.canChooseDirectories = false
      picker.beginSheetModal(for: window) { [weak self] answer in
        let url = answer == .OK ? picker.url : nil
        Task { @MainActor in
          let preview = await Task.detached(priority: .userInitiated) {
            url.flatMap(OwnerPhoto.preview)
          }.value
          let result: [String: Any] = ["photo": preview ?? "", "cancelled": url == nil]
          let payload: [String: Any] = ["id": value, "result": result]
          if let data = try? JSONSerialization.data(withJSONObject: payload),
            let str = String(data: data, encoding: .utf8) {
            self?.main.callAsyncJavaScript(
              "window.onToolResult?.(val)", arguments: ["val": str], in: nil, in: .page)
          }
        }
      }
    case "meetingArchive":
      guard capture == nil, message.webView === main else { return }
      studioWrites.async { [weak self, file] in
        guard let request = try? JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any],
          let id = request["id"] as? String else { return }
        let result = MeetingArchive(directory: file.deletingLastPathComponent()).perform(request)
        guard let data = try? JSONSerialization.data(withJSONObject: ["id": id, "result": result]) else { return }
        let payload = String(decoding: data, as: UTF8.self)
        DispatchQueue.main.async { [weak self] in
          self?.main.callAsyncJavaScript(
            "window.onToolResult?.(val)", arguments: ["val": payload], in: nil, in: .page)
        }
      }
    case "retireDocuments":
      guard capture == nil, message.webView === main, !value.isEmpty else { return }
      studioWrites.async { [weak self,file] in
        guard let data=try? Data(contentsOf:file),
          let scene=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
          let bots=scene["bots"] as? [[String:Any]], !bots.isEmpty,
          !bots.contains(where: { $0["id"] as? String == value }) else { return }
        DispatchQueue.main.async {
          guard let self, self.storedBot(value)==nil else { return }
          Task { await DocumentLibrary.shared.retire(value) }
        }
      }
    case "documents":
      guard capture == nil, let target = message.webView,
        let request = try? JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any],
        let id = request["id"] as? String, let bot = request["bot"] as? String,
        let operation = request["operation"] as? String else { return }
      func reply(_ result: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: ["id": id, "result": result]),
          let payload = String(data: data, encoding: .utf8) else { return }
        target.callAsyncJavaScript(
          "window.onToolResult?.(val)", arguments: ["val": payload], in: nil, in: .page)
      }
      let recipients = request["recipients"] as? [String] ?? []
      guard storedBot(bot) != nil, target === main || ["search", "reveal"].contains(operation),
        recipients.allSatisfy({ storedBot($0) != nil }) else {
        reply(["ok": false])
        return
      }
      if operation == "knowledge" {
        let offset = request["root"] as? Int ?? 0
        let rows = MemoryStore.shared.list(botId: bot, project: projectScope(bot), limit: 41, offset: offset)
        reply(["ok": true, "rows": Array(rows.prefix(40)), "more": rows.count > 40])
        return
      }
      func perform(_ url: URL? = nil) {
        Task { @MainActor in
          let output = await DocumentLibrary.shared.request(
            bot: bot, action: operation, root: request["root"] as? Int ?? 0,
            url: url, text: request["text"] as? String ?? "", recipients: recipients)
          reply(output)
        }
      }
      if operation == "add" || operation == "model" {
        let picker = NSOpenPanel()
        picker.canChooseFiles = true
        picker.canChooseDirectories = operation == "add"
        picker.allowsMultipleSelection = false
        picker.beginSheetModal(for: window) { answer in
          if answer == .OK, let url = picker.url { perform(url) }
          else { reply(["cancelled": true]) }
        }
      } else {
        perform()
      }
    case "repositoryApprovals":
      guard message.webView === main else { return }
      if value.hasPrefix("+") {
        let candidate = String(value.dropFirst())
        if RepositoryAPI.validApprovalKey(candidate) {
          RepositoryAPI.approvals = Array(Set(RepositoryAPI.approvals + [candidate])).sorted()
        }
      } else if !value.isEmpty {
        RepositoryAPI.approvals.removeAll { $0 == value }
      }
      main.callAsyncJavaScript("window.showApprovals(items)", arguments:["items":RepositoryAPI.approvals],in:nil,in:.page)
    case "runTool":
      let targetView = message.webView
      if let data = value.data(using: .utf8),
        let req = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let callId = req["id"] as? String,
        let name = req["name"] as? String
      {
        let args = req["args"] as? [String: Any] ?? [:]
        let bot = storedBot(req["botId"] as? String ?? "")
        let access = bot.flatMap { ToolAccess(name:name,args:args,bot:$0) }
        Task {
          let result: [String:Any]
          if name == "github", let bot, let id = bot["id"] as? String, let api = RepositoryAPI(args), let dict = locales[locale] {
            result = await api.perform(botID:id, botName:bot["name"] as? String ?? id, locale:dict, workspace:bot["workspace"] as? String) {
              guard let scene = try? JSONSerialization.jsonObject(with: Data(self.studioSnapshot.scene.utf8)) as? [String:Any] else { return "off" }
              return scene["githubAccess"] as? String ?? "write"
            }
          } else if let access {
            result = await ToolRunner.run(name: name, args: access.args, workspace: access.workspace)
          } else {
            result = ["ok":false,"error":"toolScopeDenied"]
          }
          let payload: [String: Any] = ["id": callId, "result": result]
          if let json = try? JSONSerialization.data(withJSONObject: payload),
            let str = String(data: json, encoding: .utf8)
          {
            await MainActor.run {
              targetView?.callAsyncJavaScript(
                "window.onToolResult?.(val)", arguments: ["val": str], in: nil, in: .page)
            }
          }
        }
      }
    case "pickWorkspace":
      let targetView = message.webView
      let initial = value
      Task { @MainActor in
        let chosen = WorkspacePicker.chooseDirectory(initial: initial)
        if let chosen {
          targetView?.callAsyncJavaScript(
            "window.onWorkspacePicked?.(val)", arguments: ["val": chosen], in: nil, in: .page)
        }
      }
    case "undoCheckpoint":
      let targetView = message.webView
      let result = CheckpointStore.shared.undo(id: value)
      if let json = try? JSONSerialization.data(withJSONObject: result),
        let str = String(data: json, encoding: .utf8)
      {
        targetView?.callAsyncJavaScript(
          "window.onCheckpointUndone?.(val)", arguments: ["val": str], in: nil, in: .page)
      }
    case "exportDood", "importDood":
      guard message.webView === main, capture == nil else { return }
      let fileType = UTType(filenameExtension:"dood",conformingTo:.data) ?? .data
      let limit = 2 * 1024 * 1024
      do {
        if action == "exportDood" {
          let panel = NSSavePanel()
          panel.allowedContentTypes = [fileType]
          panel.nameFieldStringValue = "Dood.dood"
          guard panel.runModal() == .OK, let url = panel.url else { return }
          guard value.utf8.count <= limit else { throw CocoaError(.fileWriteUnknown) }
          try Data(value.utf8).write(to:url,options:.atomic)
          main.evaluateJavaScript("toast(t('doodSaved'))")
        } else {
          let panel = NSOpenPanel()
          panel.allowedContentTypes = [fileType]
          panel.allowsMultipleSelection = false
          guard panel.runModal() == .OK, let url = panel.url else { return }
          let meta = try url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey])
          guard meta.isRegularFile == true, let size=meta.fileSize, size<=limit else {throw CocoaError(.fileReadTooLarge)}
          let content = try String(contentsOf:url,encoding:.utf8)
          main.callAsyncJavaScript("window.onDoodFile(val)",arguments:["val":content],in:nil,in:.page)
        }
      } catch {
        main.evaluateJavaScript("toast(t('doodInvalid'))")
      }
    case "saveProcedure":
      guard let req = try? JSONDecoder().decode([String:String].self, from:Data(value.utf8)),
            let name=req["name"],let steps=req["steps"],let id=req["id"] else { return }
      let slug=(try? SkillStore.create(name:name,steps:steps)) ?? ""
      if let json=try? JSONEncoder().encode(["id":id,"slug":slug]),let str=String(data:json,encoding:.utf8){
        message.webView?.callAsyncJavaScript("window.onProcedureSaved?.(val)",arguments:["val":str],in:nil,in:.page)
      }
    case "exportSkill", "importSkill":
      guard message.webView === main, capture == nil else { return }
      let mdType = UTType(filenameExtension: "md", conformingTo: .plainText) ?? .plainText
      let limit = 256 * 1024
      do {
        if action == "exportSkill" {
          let slug = value.trimmingCharacters(in: .whitespacesAndNewlines)
          let loaded = SkillStore.load(slugOrName: slug)
          guard loaded["ok"] as? Bool == true,
            let outSlug = loaded["slug"] as? String,
            let outContent = loaded["content"] as? String
          else {
            main.evaluateJavaScript("toast(t('skillImportInvalid'))")
            return
          }
          let panel = NSSavePanel()
          panel.allowedContentTypes = [mdType]
          panel.nameFieldStringValue = "\(outSlug).doodskill.md"
          guard panel.runModal() == .OK, let url = panel.url else { return }
          try Data(outContent.utf8).write(to: url, options: .atomic)
          main.evaluateJavaScript("toast(t('skillExported'))")
        } else {
          let panel = NSOpenPanel()
          panel.allowedContentTypes = [mdType]
          panel.allowsMultipleSelection = false
          guard panel.runModal() == .OK, let url = panel.url else { return }
          let meta = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
          guard meta.isRegularFile == true, let size = meta.fileSize, size <= limit else {
            throw CocoaError(.fileReadTooLarge)
          }
          let raw = try String(contentsOf: url, encoding: .utf8)
          let fallbackName = url.deletingPathExtension().deletingPathExtension().lastPathComponent
          let payload: [String: String] = ["name": fallbackName, "content": raw]
          if let data = try? JSONSerialization.data(withJSONObject: payload),
            let str = String(data: data, encoding: .utf8)
          {
            main.callAsyncJavaScript("window.onSkillFile?.(val)", arguments: ["val": str], in: nil, in: .page)
          }
        }
      } catch {
        main.evaluateJavaScript("toast(t('skillImportInvalid'))")
      }
    case "refreshSkills":
      let list = SkillStore.list().map {
        ["slug": $0.slug, "name": $0.name, "description": $0.description]
      }
      if let json = try? JSONSerialization.data(withJSONObject: list),
        let str = String(data: json, encoding: .utf8)
      {
        broadcastJS("window.onSkillsLoaded?.(val)", arg: str)
      }
    case "openSkillsFolder":
      SkillStore.openFolder()
    case "listMemories":
      guard let query = try? JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any],
        let botId = query["botId"] as? String, storedBot(botId) != nil else { return }
      let offset = max(0, query["offset"] as? Int ?? 0)
      let project = projectScope(botId)
      let rows = [true, false].map {
        MemoryStore.shared.list(botId: botId, project: project, limit: 60, offset: offset, shared: $0)
      }
      let payload: [String: Any] = [
        "botId": botId, "memories": rows.flatMap { $0.prefix(59) },
        "offset": offset, "more": rows.contains { $0.count > 59 }
      ]
      if let json = try? JSONSerialization.data(withJSONObject: payload),
        let str = String(data: json, encoding: .utf8)
      {
        message.webView?.callAsyncJavaScript(
          "window.onMemoriesLoaded?.(val)", arguments: ["val": str], in: nil, in: .page)
      }
    case "addMemory":
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let botId = obj["botId"] as? String,
        let content = obj["content"] as? String
      {
        let shared = obj["shared"] as? Bool ?? false
        let category = (obj["category"] as? String) ?? "fact"
        let tier = (obj["tier"] as? String) ?? "hot"
        _ = MemoryStore.shared.remember(
          scope: shared ? "shared" : (obj["project"] as? Bool == true ? projectScope(botId) ?? "" : botId), category: category, content: content, source: "user", tier: tier)
        broadcastJS("window.invalidateMemories?.()")
      }
    case "setMemoryTier":
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let id = obj["id"] as? String,
        let botId = obj["botId"] as? String,
        let tier = obj["tier"] as? String
      {
        _ = MemoryStore.shared.setTier(
          id: id, tier: tier, scope: botId, project: projectScope(botId), includeShared: true)
        broadcastJS("window.invalidateMemories?.()")
      }
    case "rebalanceMemories":
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let limit = obj["limit"] as? Int
      {
        _ = MemoryStore.shared.rebalanceAll(maxHot: max(10, min(100, limit)))
        broadcastJS("window.invalidateMemories?.()")
      }
    case "deleteMemory":
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let id = obj["id"] as? String,
        let botId = obj["botId"] as? String
      {
        _ = MemoryStore.shared.forget(id: id,scope:botId,project:projectScope(botId),includeShared:true)
        broadcastJS("window.invalidateMemories?.()")
      }
    case "updateMemory":
      if let data = value.data(using: .utf8),
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let id = obj["id"] as? String,
        let botId = obj["botId"] as? String,
        let content = obj["content"] as? String
      {
        _ = MemoryStore.shared.update(
          id: id, content: content, scope: botId, project: projectScope(botId), includeShared: true)
        broadcastJS("window.invalidateMemories?.()")
      }
    case "listMCP":
      let servers = MCPClient.shared.allServers()
      if let data = try? JSONEncoder().encode(servers), let str = String(data: data, encoding: .utf8) {
        message.webView?.callAsyncJavaScript(
          "window.onMCPLoaded?.(val)", arguments: ["val": str], in: nil, in: .page)
      }
    case "saveMCP":
      if let data = value.data(using: .utf8),
        let servers = try? JSONDecoder().decode([MCPServerConfig].self, from: data)
      {
        try? MCPClient.shared.saveServers(servers)
        if let out = try? JSONEncoder().encode(MCPClient.shared.allServers()),
          let str = String(data: out, encoding: .utf8)
        {
          broadcastJS("window.onMCPLoaded?.(val)", arg: str)
        }
      }
    case "testMCP":
      let targetView = message.webView
      let serverId = value.trimmingCharacters(in: .whitespacesAndNewlines)
      Task {
        let res = await MCPClient.shared.listTools(serverId: serverId)
        if let data = try? JSONSerialization.data(withJSONObject: res),
          let str = String(data: data, encoding: .utf8)
        {
          await MainActor.run {
            targetView?.callAsyncJavaScript(
              "window.onMCPTested?.(val)", arguments: ["val": str], in: nil, in: .page)
          }
        }
      }
    case "worktreeOp":
      let targetView = message.webView
      if let data = value.data(using: .utf8),
        let req = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let botId = req["botId"] as? String,
        let bot = storedBot(botId)
      {
        let opArgs = req["args"] as? [String: Any] ?? ["action": "list"]
        let access = ToolAccess(name: "git_worktree", args: opArgs, bot: bot)
        Task {
          let res: [String: Any]
          if let access {
            res = await ToolRunner.run(name: "git_worktree", args: access.args, workspace: access.workspace)
          } else {
            res = ["ok": false, "error": "toolScopeDenied"]
          }
          let payload: [String: Any] = ["botId": botId, "action": opArgs["action"] ?? "list", "result": res]
          if let out = try? JSONSerialization.data(withJSONObject: payload),
            let str = String(data: out, encoding: .utf8)
          {
            await MainActor.run {
              targetView?.callAsyncJavaScript(
                "window.onWorktreeResult?.(val)", arguments: ["val": str], in: nil, in: .page)
            }
          }
        }
      }
    case "listInterrupted":
      let targetView = message.webView
      engine.request(["op": "interrupted"]) { res in
        if let out = try? JSONSerialization.data(withJSONObject: res),
          let str = String(data: out, encoding: .utf8)
        {
          DispatchQueue.main.async {
            targetView?.callAsyncJavaScript(
              "window.onInterruptedLoaded?.(val)", arguments: ["val": str], in: nil, in: .page)
          }
        }
      }
    default: break
    }
  }

  private func broadcastJS(_ script: String, arg: String? = nil) {
    for view in [main, edge.view].compactMap({ $0 }) {
      if let arg {
        view.callAsyncJavaScript(script, arguments: ["val": arg], in: nil, in: .page)
      } else {
        view.evaluateJavaScript(script)
      }
    }
  }

  private func broadcastAuthStatus(_ providerIds: [String]) {
    let snap = ProviderAuthManager.authStatusSnapshot(providerIds: providerIds)
    if let json = try? JSONSerialization.data(withJSONObject: snap),
      let str = String(data: json, encoding: .utf8)
    {
      broadcastJS("window.onAuthStatus?.(val)", arg: str)
    }
    broadcastJS("window.onKeyStatus?.(\(KeychainStore.hasKey()))")
  }

  private func dispatchWatcherEvent(_ payload: [String: Any]) {
    guard let json = try? JSONSerialization.data(withJSONObject: payload),
      let str = String(data: json, encoding: .utf8)
    else { return }
    main?.callAsyncJavaScript(
      "window.onWatcherFired?.(val)", arguments: ["val": str], in: nil, in: .page)
  }

  @objc private func talkToPet() {
    edge.dismissMenuBar()
    pet?.react?()
  }

  private let petSizeKey = "desktopDoodPercent"
  private let petVisibleKey = "desktopDoodVisible"
  private let petBotIdKey = "desktopDoodBotId"
  private var petEnabled = false
  private var petAvatarImages: [String: NSImage] = [:]

  private var activePetBotId: String? {
    let saved = UserDefaults.standard.string(forKey: petBotIdKey)
    let sceneObj = (try? JSONSerialization.jsonObject(with: Data(studioSnapshot.scene.utf8))) as? [String: Any]
    let bots = (sceneObj?["bots"] as? [[String: Any]]) ?? []
    let ids = bots.compactMap { $0["id"] as? String }
    if let saved, !saved.isEmpty, ids.contains(saved) { return saved }
    if let fromScene = sceneObj?["petBotId"] as? String, !fromScene.isEmpty, ids.contains(fromScene) {
      return fromScene
    }
    let idx = sceneObj?["selected"] as? Int ?? 0
    return ids.indices.contains(idx) ? ids[idx] : ids.first
  }

  private func desktopBotsList() -> [(id: String, name: String)] {
    let sceneObj = (try? JSONSerialization.jsonObject(with: Data(studioSnapshot.scene.utf8))) as? [String: Any]
    let bots = (sceneObj?["bots"] as? [[String: Any]]) ?? []
    return bots.compactMap { bot in
      guard let id = bot["id"] as? String, let name = bot["name"] as? String else { return nil }
      return (id: id, name: name)
    }
  }

  @objc private func selectPetBot(_ sender: NSMenuItem) {
    guard let id = sender.representedObject as? String, !id.isEmpty else { return }
    UserDefaults.standard.set(id, forKey: petBotIdKey)
    edge.dismissMenuBar()
    main?.callAsyncJavaScript("window.setPetBot?.(id)", arguments: ["id": id], in: nil, in: .page)
    mini?.callAsyncJavaScript("window.setPetBot?.(id)", arguments: ["id": id], in: nil, in: .page)
  }

  private var petPercent: Int {
    PetSize.validated(UserDefaults.standard.integer(forKey: petSizeKey))
  }

  @objc private func resizePet(_ sender: NSMenuItem) {
    guard let pet, let screen = pet.screen ?? NSScreen.main else { return }
    let percent = PetSize.validated(sender.tag)
    UserDefaults.standard.set(percent, forKey: petSizeKey)
    edge.dismissMenuBar()
    let frame = PetSize.frame(percent, in: screen.visibleFrame, previous: pet.frame)
    pet.setFrame(frame, display: true)
    companion.settle()
  }

  @objc private func pinPet() { companion.togglePin() }
  @objc private func jumpPet() { companion.jumpDown() }

  private func petMenu() -> NSMenu? {
    guard let dict = locales[locale] else { return nil }
    let menu = NSMenu()
    for (key, selector) in [("petTalk", #selector(talkToPet)), ("open", #selector(present)),
      ("petHide", #selector(togglePet))] {
      if key == "petHide" {
        let bots = desktopBotsList()
        if !bots.isEmpty {
          let chosen = activePetBotId
          let chooseTitle = dict["petChoose"] ?? "Choose Dood"
          let picker = NSMenu(title: chooseTitle)
          for bot in bots {
            let item = picker.addItem(withTitle: bot.name, action: #selector(selectPetBot(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = bot.id
            item.state = bot.id == chosen ? .on : .off
            if let icon = petAvatarImages[bot.id] {
              item.image = icon
            }
          }
          menu.addItem(withTitle: chooseTitle, action: nil, keyEquivalent: "").submenu = picker
        }
        let pin = menu.addItem(withTitle: dict["petPin"]!, action: #selector(pinPet), keyEquivalent: "")
        pin.state = companion.pinned ? .on : .off
        pin.target = self
        if companion.perched {
          menu.addItem(withTitle: dict["petJump"]!, action: #selector(jumpPet), keyEquivalent: "").target = self
        }
        let title = dict["petSize"]!
        let sizes = NSMenu(title: title)
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: locale)
        formatter.numberStyle = .percent
        let current = petPercent
        for percent in PetSize.options {
          guard let label = formatter.string(from: NSNumber(value: Double(percent) / 100)) else { continue }
          let item = sizes.addItem(withTitle: label, action: #selector(resizePet(_:)), keyEquivalent: "")
          item.target = self
          item.tag = percent
          item.state = percent == current ? .on : .off
        }
        menu.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = sizes
        menu.addItem(.separator())
      }
      menu.addItem(withTitle: dict[key]!, action: selector, keyEquivalent: "").target = self
    }
    return menu
  }

  @objc func togglePet() {
    guard !edge.chatOnly else { return }
    if let pet {
      if petEnabled {
        petEnabled = false
        companion.enabled = false
        pet.orderOut(nil)
        companion.suspend()
      } else {
        petEnabled = true
        companion.enabled = true
        pet.alphaValue = 1
        pet.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
        pet.orderFrontRegardless()
        companion.syncSpaceBehavior()
        companion.installSwipeMonitors()
      }
    } else {
      let f = window.screen?.visibleFrame ?? NSScreen.main!.visibleFrame
      let panel = PetPanel(
        contentRect: PetSize.frame(petPercent, in: f),
        styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = false
      panel.level = .floating
      panel.hidesOnDeactivate = false
      panel.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
      panel.context = { [weak self] in self?.petMenu() }
      panel.reopen = { [weak self] in
        self?.edge.dismissMenuBar()
        self?.present()
      }
      panel.react = { [weak self, weak panel] in
        guard let self, let panel, let screen = panel.screen ?? NSScreen.main else { return }
        self.mini?.evaluateJavaScript("window.reactPet()")
        self.edge.toggleMenuBar(anchor: panel.frame, on: screen, besidePet: true, botId: self.activePetBotId)
      }
      panel.delegate = self
      pet = panel
      mini = makeWeb(panel)
      panel.motion = companion
      companion.panel = panel
      companion.view = mini
      companion.chatting = { [weak self] in self?.edge.menuBarOpen == true }
      petEnabled = true
      companion.enabled = true
      panel.orderFrontRegardless()
      companion.syncSpaceBehavior()
      companion.installSwipeMonitors()
    }
    UserDefaults.standard.set(petEnabled, forKey: petVisibleKey)
    visibility()
  }

  func windowDidChangeOcclusionState(_ notification: Notification) { visibility() }
  func windowDidMiniaturize(_ notification: Notification) { visibility() }
  func windowDidDeminiaturize(_ notification: Notification) { visibility() }
  func applicationDidHide(_ notification: Notification) {
    edge.dismiss()
    visibility()
  }
  private func pushLoginItem(failed: Bool = false) {
    guard capture == nil else { return }
    main?.callAsyncJavaScript(
      "window.onLoginItem?.(status, failed)",
      arguments: ["status": LoginItem.state(SMAppService.mainApp).rawValue, "failed": failed],
      in: nil, in: .page)
  }

  func applicationDidBecomeActive(_ notification: Notification) {
    pushLoginItem()
    visibility()
  }
  func applicationDidResignActive(_ notification: Notification) {
    edge.dismissMenuBar()
    visibility()
  }
  func applicationDidUnhide(_ notification: Notification) {
    edge.restoreNotice()
    visibility()
  }
  private func setAllViewsPausedForSleep(_ asleep: Bool) {
    for view in [main, mini, edge.view, desktopWidget.view].compactMap({ $0 }) {
      view.evaluateJavaScript("window.setVisible?.(\(!asleep))")
    }
  }
  private func visibility() {
    guard !screensAsleep else { return }
    if !petEnabled { companion.suspend() }
    let active = NSApp.isActive
    let lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
    for view in [main, mini, edge.view, desktopWidget.view].compactMap({ $0 }) {
      let visible =
        view.window?.isVisible == true && view.window?.isMiniaturized == false
        && view.window?.occlusionState.contains(.visible) == true
      if view === mini { companion.visible(visible && !companion.changingSpace) }
      view.evaluateJavaScript("window.setVisible?.(\(visible));window.setAppActive?.(\(active));window.setLowPower?.(\(lowPower))")
    }
    main?.evaluateJavaScript("window.setDetached?.(\(petEnabled))")
    main?.evaluateJavaScript("window.setWidgetActive?.(\(desktopWidget.isVisible))")
  }

  func windowShouldClose(_ sender: NSWindow) -> Bool {
    guard sender === window, capture == nil, statusItem?.button != nil else { return true }
    voice.stop()
    sender.orderOut(nil)
    visibility()
    NSApp.setActivationPolicy(.accessory)
    return false
  }

  @objc func present() {
    if NSApp.activationPolicy() != .regular { NSApp.setActivationPolicy(.regular) }
    if window.isMiniaturized { window.deminiaturize(nil) }
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    present()
    return true
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
    false
  }

  private func setupStatusItem() {
    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    if let button = item.button {
      if let url1 = Bundle.main.resourceURL?.appendingPathComponent("menubar-icon.png"),
        let img = NSImage(contentsOf: url1)
      {
        if let url2 = Bundle.main.resourceURL?.appendingPathComponent("menubar-icon@2x.png"),
          let rep2 = NSBitmapImageRep(data: (try? Data(contentsOf: url2)) ?? Data())
        {
          img.addRepresentation(rep2)
        }
        img.isTemplate = false
        let ratio = img.size.height > 0 ? img.size.width / img.size.height : 1.35
        img.size = NSSize(width: (18 * ratio).rounded(), height: 18)
        button.image = img
        button.imagePosition = .imageOnly
      } else {
        button.title = "Dood"
      }
      button.toolTip = "Dood"
      button.setAccessibilityLabel("Dood")
      button.target = self
      button.action = #selector(statusItemClicked(_:))
      button.sendAction(on: [.leftMouseUp, .rightMouseUp])
    }
    statusItem = item
  }

  @objc private func statusItemClicked(_ sender: NSStatusBarButton) {
    let event = NSApp.currentEvent
    let isContext =
      event?.type == .rightMouseUp
      || event?.modifierFlags.contains(.control) == true
    if isContext {
      edge.dismissMenuBar()
      if let menu = buildStatusMenu() {
        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: sender.bounds.height + 4), in: sender)
      }
      return
    }
    let anchor = sender.window?.frame ?? NSRect(
      x: NSEvent.mouseLocation.x - 14, y: (NSScreen.main?.visibleFrame.maxY ?? 800), width: 28,
      height: 24)
    let display =
      sender.window?.screen
      ?? NSScreen.screens.first(where: { $0.frame.contains(NSPoint(x: anchor.midX, y: anchor.midY)) })
      ?? NSScreen.main!
    edge.toggleMenuBar(anchor: anchor, on: display)
  }

  @objc private func toggleWidgetFromMenu() {
    main?.evaluateJavaScript("action('toggleWidget')")
  }

  private func buildStatusMenu() -> NSMenu? {
    guard let dict = locales[locale] else { return nil }
    let menu = NSMenu()
    let open = menu.addItem(withTitle: dict["open"]!, action: #selector(present), keyEquivalent: "")
    open.target = self
    if !edge.chatOnly, let widgetTitle = dict["toggleWidget"] {
      let wItem = menu.addItem(
        withTitle: widgetTitle, action: #selector(toggleWidgetFromMenu), keyEquivalent: "")
      wItem.target = self
      wItem.state = desktopWidget.isVisible ? .on : .off
    }
    if !edge.chatOnly {
      let float = menu.addItem(
        withTitle: dict["float"]!, action: #selector(togglePet), keyEquivalent: "")
      float.target = self
    }
    menu.addItem(.separator())
    menu.addItem(
      withTitle: dict["quit"]!, action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    return menu
  }

  private func menu() {
    let dict = locales[locale]!
    let bar = NSMenu()
    func group(_ name: String) -> NSMenu {
      let item = NSMenuItem()
      bar.addItem(item)
      let menu = NSMenu(title: name)
      item.submenu = menu
      return menu
    }
    let app = group("Dood")
    app.addItem(withTitle: dict["open"]!, action: #selector(present), keyEquivalent: "0").target =
      self
    if !edge.chatOnly {
      app.addItem(withTitle: dict["float"]!, action: #selector(togglePet), keyEquivalent: "d")
        .target = self
    }
    app.addItem(.separator())
    app.addItem(
      withTitle: dict["hide"]!, action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    app.addItem(
      withTitle: dict["quit"]!, action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    let edit = group(dict["edit"]!)
    for (key, selector, shortcut) in [
      ("undo", "undo:", "z"), ("cut", "cut:", "x"), ("copy", "copy:", "c"),
      ("paste", "paste:", "v"), ("all", "selectAll:", "a"),
    ] {
      edit.addItem(withTitle: dict[key]!, action: Selector(selector), keyEquivalent: shortcut)
    }
    let win = group(dict["window"]!)
    win.addItem(
      withTitle: dict["mini"]!, action: #selector(NSWindow.performMiniaturize(_:)),
      keyEquivalent: "m")
    win.addItem(
      withTitle: dict["close"]!, action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    NSApp.mainMenu = bar
  }
}

let app = NSApplication.shared
let studio = Studio()
app.delegate = studio
app.setActivationPolicy(.regular)
app.run()
