import AppKit
import ApplicationServices
import Carbon.HIToolbox
import CoreGraphics
import Foundation
import Vision

enum ComputerTools {
  struct CaptureFrame: Sendable {
    let displayID: CGDirectDisplayID
    let screenRank: Int
    let logicalRect: CGRect
    let imageWidth: Int
    let imageHeight: Int

    func toGlobalCGPoint(imageX: Double, imageY: Double) -> CGPoint {
      let sx = logicalRect.width / Double(max(1, imageWidth))
      let sy = logicalRect.height / Double(max(1, imageHeight))
      return CGPoint(
        x: logicalRect.minX + imageX * sx,
        y: logicalRect.minY + imageY * sy
      )
    }

    func toImagePoint(globalPt: CGPoint) -> (x: Int, y: Int) {
      let sx = Double(max(1, imageWidth)) / max(1, logicalRect.width)
      let sy = Double(max(1, imageHeight)) / max(1, logicalRect.height)
      return (
        Int(((globalPt.x - logicalRect.minX) * sx).rounded()),
        Int(((globalPt.y - logicalRect.minY) * sy).rounded())
      )
    }
  }

  private struct AXRefEntry {
    let element: AXUIElement
    let role: String
    let label: String
    let frame: CGRect?
    let pid: pid_t
  }

  private static let lock = NSLock()
  private static var lastCapture: CaptureFrame?
  private static var lastDrivenPoint: CGPoint?
  private static var lastDrivenAt: Date?
  private static var axRefs: [Int: AXRefEntry] = [:]
  private static var heldKeys: Set<CGKeyCode> = []
  private static var heldMouseButtons: Set<String> = []
  private static var releaseTimer: DispatchWorkItem?
  private static var visionImages: [(id: String, jpegBase64: String, width: Int, height: Int)] = []

  // MARK: - Multimodal Image Cache (for LLMClient)

  static func storeVisionImage(jpegBase64: String, width: Int, height: Int) -> String {
    let id = String(UUID().uuidString.prefix(12)).lowercased()
    lock.withLock {
      visionImages.append((id: id, jpegBase64: jpegBase64, width: width, height: height))
      if visionImages.count > 2 {
        visionImages.removeFirst(visionImages.count - 2)
      }
    }
    return id
  }

  static func visionImage(forId id: String) -> (jpegBase64: String, width: Int, height: Int)? {
    lock.withLock {
      guard let hit = visionImages.first(where: { $0.id == id }) else { return nil }
      return (hit.jpegBase64, hit.width, hit.height)
    }
  }

  // MARK: - Main Entry Point

  static func run(args: [String: Any], bot: [String: Any] = [:]) async -> [String: Any] {
    if ProcessInfo.processInfo.environment["DOOD_COMPUTER"] == "0" {
      return ["ok": false, "error": "GUI computer control is disabled by operator (DOOD_COMPUTER=0)."]
    }

    let action = (args["action"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased()
    guard !action.isEmpty else {
      return [
        "ok": false,
        "error":
          "action is required (screens, windows, screenshot, read, find, cursor_position, mouse_move, left_click, right_click, double_click, triple_click, middle_click, left_click_drag, mouse_down, mouse_up, scroll, type, key, key_down, key_up, fill, focus, focus_window, move_window, minimize_window, maximize_window, restore_window, close_window, wait, release_all)",
      ]
    }

    let doodName = ((bot["name"] as? String) ?? "Dood").trimmingCharacters(in: .whitespacesAndNewlines)
    let accent = BrowserTools.accentHex(for: bot["color"] as? Int)
    let glow = args["glow"] as? Bool ?? true
    let animate = args["animate"] as? Bool ?? true
    let speed = max(0.25, min(3.0, (args["speed"] as? Double) ?? 1.0))

    if ComputerOverlay.shared.isAborted() {
      ComputerOverlay.shared.resetAbort()
      await releaseAllInputs()
      return [
        "ok": false,
        "aborted": true,
        "error": "User stopped computer control (Ctrl+Option+Shift+H or Stop button). Do not retry.",
      ]
    }

    switch action {
    case "screens":
      return listScreens()

    case "windows":
      return listWindowsDetailed()

    case "cursor_position":
      return cursorPosition()

    case "wait":
      let ms = max(50, min(10000, intArg(args["ms"]) ?? intArg(args["amount"]) ?? 1000))
      try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000)
      return ["ok": true, "action": "wait", "waited_ms": ms]

    case "release_all":
      await releaseAllInputs()
      ComputerOverlay.shared.hideImmediately()
      return ["ok": true, "action": "release_all", "released": true]

    case "read_clipboard":
      return await ExtendedTools.clipboardRead()

    case "write_clipboard":
      return await ExtendedTools.clipboardWrite(text: args["text"] as? String ?? "")

    case "screenshot":
      return await captureScreenshot(
        screenQuery: args["screen"] as? String ?? "",
        windowQuery: args["window"] as? String ?? "",
        maxWidth: max(480, min(2048, intArg(args["max_width"]) ?? 1280)),
        runOCR: args["ocr"] as? Bool ?? true,
        doodName: doodName, accent: accent, glow: glow)

    case "read":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      return readAccessibilityTree(
        windowQuery: args["window"] as? String ?? "",
        filter: nil,
        doodName: doodName, accent: accent, glow: glow)

    case "find":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      let needle = (args["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !needle.isEmpty else { return ["ok": false, "error": "text is required for find"] }
      return readAccessibilityTree(
        windowQuery: args["window"] as? String ?? "",
        filter: needle,
        doodName: doodName, accent: accent, glow: glow)

    case "focus":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      guard let ref = intArg(args["ref"]), let entry = lookupRef(ref) else {
        return ["ok": false, "error": "Invalid or stale ref. Run read or find first."]
      }
      if isOwnPID(entry.pid) { return ownWindowRefusal() }
      AXUIElementSetAttributeValue(entry.element, kAXFocusedAttribute as CFString, kCFBooleanTrue)
      return ["ok": true, "action": "focus", "ref": ref, "label": entry.label]

    case "fill":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      guard let ref = intArg(args["ref"]), let entry = lookupRef(ref) else {
        return ["ok": false, "error": "Invalid or stale ref. Run read or find first."]
      }
      if isOwnPID(entry.pid) { return ownWindowRefusal() }
      let text = args["text"] as? String ?? ""
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent, actionText: "fill ref_\(ref)", glow: glow)
      return await fillAXRef(entry: entry, ref: ref, text: text, animate: animate, speed: speed)

    case "focus_window", "move_window", "minimize_window", "maximize_window", "restore_window",
      "close_window":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      let query = (args["window"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !query.isEmpty else { return ["ok": false, "error": "window title or app name is required"] }
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent, actionText: "\(action) \(query)", glow: glow)
      return manageWindow(action: action, query: query, args: args)

    case "mouse_move":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      if let err = checkHumanTakeover() { return err }
      guard let pt = resolveTargetPoint(args: args) else { return missingCoordinateError() }
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent,
        actionText: "move (\(Int(pt.x)), \(Int(pt.y)))", glow: glow)
      await glideMouse(
        to: pt, animate: animate, speed: speed, doodName: doodName, accent: accent, glow: glow)
      recordDrivenPoint(pt)
      return ["ok": true, "action": "mouse_move", "x": Int(pt.x), "y": Int(pt.y)]

    case "left_click", "right_click", "double_click", "triple_click", "middle_click":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      if let err = checkHumanTakeover() { return err }
      if action == "left_click", let ref = intArg(args["ref"]), let entry = lookupRef(ref) {
        if isOwnPID(entry.pid) { return ownWindowRefusal() }
        if entry.role == "AXSlider" {
          let info = sliderBounds(entry.element)
          return [
            "ok": false,
            "error":
              "Cannot click slider ref_\(ref) (\(entry.label)). Use action='fill' with a number. Current=\(info.current), min=\(info.min), max=\(info.max).",
          ]
        }
        ComputerOverlay.shared.showActive(
          doodName: doodName, accentHex: accent, actionText: "press ref_\(ref) \(entry.label)",
          glow: glow)
        let axErr = AXUIElementPerformAction(entry.element, kAXPressAction as CFString)
        if axErr == .success {
          if let rect = entry.frame {
            ComputerOverlay.shared.pulseClick(
              atGlobalCGPoint: CGPoint(x: rect.midX, y: rect.midY), accentHex: accent, glow: glow)
          }
          return [
            "ok": true, "action": "left_click", "ref": ref, "pattern": "AXPress",
            "label": entry.label,
          ]
        }
      }
      guard let pt = resolveTargetPoint(args: args) else { return missingCoordinateError() }
      if isOwnWindowAt(globalPoint: pt) { return ownWindowRefusal() }
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent,
        actionText: "\(action) (\(Int(pt.x)), \(Int(pt.y)))", glow: glow)
      await glideMouse(
        to: pt, animate: animate, speed: speed, doodName: doodName, accent: accent, glow: glow)
      if ComputerOverlay.shared.isAborted() { return abortedError() }
      ComputerOverlay.shared.pulseClick(atGlobalCGPoint: pt, accentHex: accent, glow: glow)
      performClick(action: action, at: pt)
      recordDrivenPoint(pt)
      return [
        "ok": true, "action": action, "x": Int(pt.x), "y": Int(pt.y),
        "frontmost": frontmostWindowLabel(),
      ]

    case "left_click_drag":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      if let err = checkHumanTakeover() { return err }
      guard let startPt = resolveTargetPoint(args: args) else { return missingCoordinateError() }
      let toArgs: [String: Any] = [
        "x": args["to_x"] ?? NSNull(),
        "y": args["to_y"] ?? NSNull(),
        "ref": args["to_ref"] ?? NSNull(),
      ]
      guard let endPt = resolveTargetPoint(args: toArgs) else {
        return ["ok": false, "error": "to_x/to_y (or to_ref) required for left_click_drag"]
      }
      if isOwnWindowAt(globalPoint: startPt) || isOwnWindowAt(globalPoint: endPt) {
        return ownWindowRefusal()
      }
      let btn = (args["button"] as? String ?? "left").lowercased()
      let holdMs = max(60, min(1500, intArg(args["hold_ms"]) ?? 140))
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent, actionText: "drag (\(Int(startPt.x)),\(Int(startPt.y))) -> (\(Int(endPt.x)),\(Int(endPt.y)))", glow: glow)
      await glideMouse(
        to: startPt, animate: animate, speed: speed, doodName: doodName, accent: accent, glow: glow)
      postMouseButton(button: btn, down: true, at: startPt)
      try? await Task.sleep(nanoseconds: UInt64(holdMs) * 1_000_000)
      let steps = animate ? 16 : 6
      for i in 1...steps {
        if ComputerOverlay.shared.isAborted() {
          postMouseButton(button: btn, down: false, at: endPt)
          return abortedError()
        }
        let t = Double(i) / Double(steps)
        let cur = CGPoint(
          x: startPt.x + (endPt.x - startPt.x) * t,
          y: startPt.y + (endPt.y - startPt.y) * t)
        postMouseDrag(button: btn, at: cur)
        ComputerOverlay.shared.moveCursorHalo(
          toGlobalCGPoint: cur, doodName: doodName, accentHex: accent, glow: glow)
        try? await Task.sleep(nanoseconds: UInt64(Double(22_000_000) * speed))
      }
      try? await Task.sleep(nanoseconds: UInt64(holdMs) * 1_000_000)
      postMouseButton(button: btn, down: false, at: endPt)
      recordDrivenPoint(endPt)
      return [
        "ok": true, "action": "left_click_drag",
        "from": [Int(startPt.x), Int(startPt.y)], "to": [Int(endPt.x), Int(endPt.y)],
      ]

    case "mouse_down", "mouse_up":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      let btn = (args["button"] as? String ?? "left").lowercased()
      let pt = resolveTargetPoint(args: args) ?? currentCGMousePoint()
      if isOwnWindowAt(globalPoint: pt) { return ownWindowRefusal() }
      let isDown = action == "mouse_down"
      postMouseButton(button: btn, down: isDown, at: pt)
      lock.withLock {
        if isDown { heldMouseButtons.insert(btn) } else { heldMouseButtons.remove(btn) }
      }
      if isDown { armReleaseSafetyTimer() }
      recordDrivenPoint(pt)
      return ["ok": true, "action": action, "button": btn, "x": Int(pt.x), "y": Int(pt.y)]

    case "scroll":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      let dir = (args["direction"] as? String ?? "down").lowercased()
      let amount = max(1, min(30, intArg(args["amount"]) ?? 5))
      if let ref = intArg(args["ref"]), let entry = lookupRef(ref) {
        if isOwnPID(entry.pid) { return ownWindowRefusal() }
        if AXUIElementPerformAction(entry.element, "AXScrollToVisible" as CFString) == .success {
          return ["ok": true, "action": "scroll", "ref": ref, "pattern": "AXScrollToVisible"]
        }
      }
      if let pt = resolveTargetPoint(args: args) {
        if isOwnWindowAt(globalPoint: pt) { return ownWindowRefusal() }
        await glideMouse(
          to: pt, animate: animate, speed: speed, doodName: doodName, accent: accent, glow: glow)
        recordDrivenPoint(pt)
      }
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent, actionText: "scroll \(dir) x\(amount)", glow: glow)
      let dy: Int32 = dir == "up" ? Int32(amount) : (dir == "down" ? -Int32(amount) : 0)
      let dx: Int32 = dir == "left" ? Int32(amount) : (dir == "right" ? -Int32(amount) : 0)
      if let ev = CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 2, wheel1: dy, wheel2: dx, wheel3: 0) {
        ev.post(tap: .cghidEventTap)
      }
      return ["ok": true, "action": "scroll", "direction": dir, "amount": amount]

    case "type":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      if let err = checkHumanTakeover() { return err }
      if let ref = intArg(args["ref"]), let entry = lookupRef(ref) {
        if isOwnPID(entry.pid) { return ownWindowRefusal() }
        AXUIElementSetAttributeValue(entry.element, kAXFocusedAttribute as CFString, kCFBooleanTrue)
        try? await Task.sleep(nanoseconds: 60_000_000)
      }
      if isFrontmostOwnApp() { return ownWindowRefusal() }
      let text = String((args["text"] as? String ?? "").prefix(5000))
      guard !text.isEmpty else { return ["ok": false, "error": "text is required for type"] }
      let targetLabel = frontmostWindowLabel()
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent, actionText: "type \"\(text.prefix(28))\"", glow: glow)
      let typed = await typeUnicodeText(text, animate: animate, speed: speed)
      if ComputerOverlay.shared.isAborted() {
        return [
          "ok": false, "aborted": true, "typed_chars": typed,
          "error": "User stopped computer control after \(typed) characters.",
        ]
      }
      return ["ok": true, "action": "type", "chars": typed, "target_window": targetLabel]

    case "key":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      if isFrontmostOwnApp() { return ownWindowRefusal() }
      let chord = (args["key"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !chord.isEmpty else { return ["ok": false, "error": "key is required (e.g. Return, Command+c, Escape)"] }
      let repeatCount = max(1, min(20, intArg(args["repeat"]) ?? 1))
      let holdMs = max(0, min(2000, intArg(args["hold_ms"]) ?? 0))
      let targetLabel = frontmostWindowLabel()
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent, actionText: "key \(chord)", glow: glow)
      for _ in 0..<repeatCount {
        if ComputerOverlay.shared.isAborted() { return abortedError() }
        guard let ok = await sendKeyChord(chord, holdMs: holdMs), ok else {
          return ["ok": false, "error": "Unknown key in chord '\(chord)'"]
        }
      }
      return ["ok": true, "action": "key", "key": chord, "target_window": targetLabel]

    case "key_down", "key_up":
      guard ensureAccessibility() else { return accessibilityDeniedError() }
      if isFrontmostOwnApp() { return ownWindowRefusal() }
      let name = (args["key"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard let code = macKeyCode(for: name) else {
        return ["ok": false, "error": "Unknown key '\(name)'"]
      }
      let isDown = action == "key_down"
      if let ev = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: isDown) {
        ev.post(tap: .cghidEventTap)
      }
      lock.withLock {
        if isDown { heldKeys.insert(code) } else { heldKeys.remove(code) }
      }
      if isDown { armReleaseSafetyTimer() }
      return ["ok": true, "action": action, "key": name]

    default:
      return ["ok": false, "error": "Unsupported computer action: \(action)"]
    }
  }

  // MARK: - Screens & Screenshots + Vision OCR

  static func listScreens() -> [String: Any] {
    let capturedDisplay = lock.withLock { lastCapture?.displayID }
    let primaryHeight = NSScreen.screens.first?.frame.height ?? 900
    var rows = [[String: Any]]()
    for (idx, scr) in NSScreen.screens.enumerated() {
      let id = (scr.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?
        .uint32Value ?? 0
      let cgRect = CGRect(
        x: scr.frame.minX,
        y: primaryHeight - scr.frame.maxY,
        width: scr.frame.width,
        height: scr.frame.height)
      rows.append([
        "rank": idx + 1,
        "id": Int(id),
        "name": scr.localizedName,
        "width": Int(cgRect.width),
        "height": Int(cgRect.height),
        "x": Int(cgRect.minX),
        "y": Int(cgRect.minY),
        "scale": scr.backingScaleFactor,
        "primary": idx == 0,
        "captured": capturedDisplay == id,
      ])
    }
    return ["ok": true, "count": rows.count, "screens": rows]
  }

  private static func captureScreenshot(
    screenQuery: String,
    windowQuery: String,
    maxWidth: Int,
    runOCR: Bool,
    doodName: String,
    accent: String,
    glow: Bool
  ) async -> [String: Any] {
    guard CGPreflightScreenCaptureAccess() else {
      CGRequestScreenCaptureAccess()
      return [
        "ok": false,
        "error":
          "Screen Recording permission required. Grant access to Dood in System Settings > Privacy & Security > Screen & System Audio Recording, then retry.",
      ]
    }

    let screens = NSScreen.screens
    guard !screens.isEmpty else { return ["ok": false, "error": "No display available"] }
    let primaryHeight = screens[0].frame.height

    var targetIndex = 0
    let cleanScreen = screenQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if !cleanScreen.isEmpty {
      if let rank = Int(cleanScreen), rank >= 1, rank <= screens.count {
        targetIndex = rank - 1
      } else if let idx = screens.firstIndex(where: { scr in
        let id = (scr.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?
          .uint32Value ?? 0
        return String(id) == cleanScreen || scr.localizedName.lowercased().contains(cleanScreen)
      }) {
        targetIndex = idx
      }
    }

    let chosenScreen = screens[targetIndex]
    let displayID =
      (chosenScreen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?
      .uint32Value ?? CGMainDisplayID()
    let logicalRect = CGRect(
      x: chosenScreen.frame.minX,
      y: primaryHeight - chosenScreen.frame.maxY,
      width: chosenScreen.frame.width,
      height: chosenScreen.frame.height)

    // Hide our own overlay cleanly during capture so the screenshot is pure
    ComputerOverlay.shared.setHiddenForCapture(true)
    try? await Task.sleep(nanoseconds: 50_000_000)

    var capturedCG: CGImage?
    var captureRect = logicalRect
    let cleanWin = windowQuery.trimmingCharacters(in: .whitespacesAndNewlines)
    if !cleanWin.isEmpty, let winInfo = findCGWindow(matching: cleanWin) {
      captureRect = winInfo.bounds
      capturedCG = await runScreencapturePNG(args: ["-x", "-o", "-l", String(winInfo.windowID)])
    }
    if capturedCG == nil {
      capturedCG = await runScreencapturePNG(args: ["-x", "-D", String(targetIndex + 1)])
    }
    if capturedCG == nil {
      capturedCG = CGDisplayCreateImage(displayID)
    }

    ComputerOverlay.shared.setHiddenForCapture(false)
    if glow {
      ComputerOverlay.shared.showActive(
        doodName: doodName, accentHex: accent,
        actionText: "screenshot screen \(targetIndex + 1)",
        screenFrame: chosenScreen.frame, glow: true)
      ComputerOverlay.shared.flashCapture(on: chosenScreen.frame)
    }

    guard let rawCG = capturedCG else {
      return ["ok": false, "error": "Failed to capture display \(targetIndex + 1)"]
    }

    let srcW = CGFloat(rawCG.width)
    let srcH = CGFloat(rawCG.height)
    let scale = min(1.0, CGFloat(maxWidth) / max(1, srcW))
    let dstW = max(1, Int((srcW * scale).rounded()))
    let dstH = max(1, Int((srcH * scale).rounded()))

    let nsImg = NSImage(cgImage: rawCG, size: NSSize(width: srcW, height: srcH))
    guard
      let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: dstW, pixelsHigh: dstH, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0)
    else { return ["ok": false, "error": "Failed to resize screenshot"] }

    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current?.imageInterpolation = .high
    nsImg.draw(in: NSRect(x: 0, y: 0, width: dstW, height: dstH))
    NSGraphicsContext.restoreGraphicsState()

    guard let pngData = rep.representation(using: .png, properties: [:]),
      let jpegData = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.72])
    else { return ["ok": false, "error": "Failed to encode screenshot"] }

    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
      .appendingPathComponent("Doodarium/screenshots", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let file = dir.appendingPathComponent("dood-desktop-\(Int(Date().timeIntervalSince1970)).png")
    try? pngData.write(to: file)

    let frame = CaptureFrame(
      displayID: displayID,
      screenRank: targetIndex + 1,
      logicalRect: captureRect,
      imageWidth: dstW,
      imageHeight: dstH)
    lock.withLock { lastCapture = frame }

    let jpegB64 = jpegData.base64EncodedString()
    let imgId = storeVisionImage(jpegBase64: jpegB64, width: dstW, height: dstH)
    let ocrHits = runOCR ? recognizeTextWithCoords(in: rep.cgImage ?? rawCG, width: dstW, height: dstH) : []

    return [
      "ok": true,
      "action": "screenshot",
      "screen": targetIndex + 1,
      "width": dstW,
      "height": dstH,
      "path": file.path,
      "bytes": pngData.count,
      "frontmost": frontmostWindowLabel(),
      "vision_marker": "[[DOOD_IMAGE:\(imgId)]]",
      "preview": "data:image/jpeg;base64,\(jpegB64)",
      "ocr_elements": ocrHits,
      "note":
        "All subsequent x,y pixel coordinates map to this \(dstW)x\(dstH) screenshot on screen \(targetIndex + 1).",
    ]
  }

  private static func runScreencapturePNG(args: [String]) async -> CGImage? {
    let tmp = FileManager.default.temporaryDirectory
      .appendingPathComponent("dood-cap-\(UUID().uuidString).png")
    defer { try? FileManager.default.removeItem(at: tmp) }
    let ok: Bool = await withCheckedContinuation { cont in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        proc.arguments = args + ["-t", "png", tmp.path]
        do {
          try proc.run()
          proc.waitUntilExit()
          cont.resume(returning: proc.terminationStatus == 0)
        } catch {
          cont.resume(returning: false)
        }
      }
    }
    guard ok, let data = try? Data(contentsOf: tmp),
      let img = NSImage(data: data),
      let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)
    else { return nil }
    return cg
  }

  private static func recognizeTextWithCoords(in cgImage: CGImage, width: Int, height: Int)
    -> [[String: Any]]
  {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .fast
    req.usesLanguageCorrection = false
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try? handler.perform([req])
    guard let obs = req.results else { return [] }
    var out = [[String: Any]]()
    for item in obs.prefix(65) {
      guard let top = item.topCandidates(1).first else { continue }
      let text = top.string.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !text.isEmpty else { continue }
      let box = item.boundingBox
      let cx = Int((box.midX * Double(width)).rounded())
      let cy = Int(((1.0 - box.midY) * Double(height)).rounded())
      out.append(["text": String(text.prefix(80)), "x": cx, "y": cy])
    }
    return out
  }

  // MARK: - Windows & Accessibility Tree (AXUIElement)

  private static func listWindowsDetailed() -> [String: Any] {
    let raw =
      CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    let frontPID = NSWorkspace.shared.frontmostApplication?.processIdentifier ?? -1
    let ownPID = ProcessInfo.processInfo.processIdentifier
    let screens = NSScreen.screens
    let primaryHeight = screens.first?.frame.height ?? 900
    let screenRects: [(rank: Int, rect: CGRect)] = screens.enumerated().map { idx, s in
      (
        idx + 1,
        CGRect(
          x: s.frame.minX, y: primaryHeight - s.frame.maxY, width: s.frame.width,
          height: s.frame.height)
      )
    }
    let capturedRank = lock.withLock { lastCapture?.screenRank }

    var windows = [[String: Any]]()
    for info in raw {
      guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0,
        let owner = info[kCGWindowOwnerName as String] as? String, !owner.isEmpty,
        let pid = info[kCGWindowOwnerPID as String] as? pid_t, pid != ownPID
      else { continue }
      let title = (info[kCGWindowName as String] as? String) ?? ""
      let boundsDict = info[kCGWindowBounds as String] as? [String: Any]
      let rect = CGRect(
        x: (boundsDict?["X"] as? Double) ?? 0,
        y: (boundsDict?["Y"] as? Double) ?? 0,
        width: (boundsDict?["Width"] as? Double) ?? 0,
        height: (boundsDict?["Height"] as? Double) ?? 0)
      guard rect.width >= 40, rect.height >= 30 else { continue }
      let bestScreen =
        screenRects.max(by: { a, b in
          let ia = a.rect.intersection(rect)
          let ib = b.rect.intersection(rect)
          let aa = ia.isNull ? 0 : ia.width * ia.height
          let ab = ib.isNull ? 0 : ib.width * ib.height
          return aa < ab
        })?.rank ?? 1
      windows.append([
        "app": owner,
        "title": title,
        "pid": Int(pid),
        "x": Int(rect.minX),
        "y": Int(rect.minY),
        "width": Int(rect.width),
        "height": Int(rect.height),
        "screen": bestScreen,
        "focused": pid == frontPID && windows.first(where: { ($0["pid"] as? Int) == Int(frontPID) }) == nil,
        "on_captured_screen": capturedRank == bestScreen,
      ])
      if windows.count >= 40 { break }
    }
    return ["ok": true, "count": windows.count, "windows": windows]
  }

  private static func readAccessibilityTree(
    windowQuery: String,
    filter: String?,
    doodName: String,
    accent: String,
    glow: Bool
  ) -> [String: Any] {
    let targetApp: NSRunningApplication?
    let cleanQuery = normalizeMatch(windowQuery)
    let ownPID = ProcessInfo.processInfo.processIdentifier
    if !cleanQuery.isEmpty {
      if cleanQuery == "dood" || cleanQuery == "doodarium" {
        return ownWindowRefusal()
      }
      var matchedApp: NSRunningApplication?
      var matchedWindow: AXUIElement?
      for app in NSWorkspace.shared.runningApplications
      where app.processIdentifier != ownPID && app.activationPolicy == .regular {
        let appNorm = normalizeMatch(app.localizedName ?? "")
        if appNorm == cleanQuery || appNorm.contains(cleanQuery) {
          matchedApp = app
          break
        }
        let axApp = AXUIElementCreateApplication(app.processIdentifier)
        var listVal: CFTypeRef?
        if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &listVal)
          == .success, let wins = listVal as? [AXUIElement]
        {
          if let w = wins.first(where: { normalizeMatch(axString($0, kAXTitleAttribute) ?? "").contains(cleanQuery) }) {
            matchedApp = app
            matchedWindow = w
            break
          }
        }
      }
      targetApp = matchedApp
      if let app = targetApp {
        return walkAppWindow(
          app: app, explicitWindow: matchedWindow, filter: filter,
          doodName: doodName, accent: accent, glow: glow)
      }
    } else {
      let front = NSWorkspace.shared.frontmostApplication
      targetApp = (front?.processIdentifier == ownPID) ? nil : front
    }
    guard let app = targetApp else {
      return [
        "ok": false,
        "error":
          cleanQuery.isEmpty
          ? "Frontmost app is Dood itself (cannot inspect Dood's own windows). Focus another app with focus_window first."
          : "No running app or window matched '\(windowQuery)'. Call action='windows' to see open windows.",
      ]
    }
    return walkAppWindow(
      app: app, explicitWindow: nil, filter: filter,
      doodName: doodName, accent: accent, glow: glow)
  }

  private static func walkAppWindow(
    app: NSRunningApplication,
    explicitWindow: AXUIElement?,
    filter: String?,
    doodName: String,
    accent: String,
    glow: Bool
  ) -> [String: Any] {
    let appName = app.localizedName ?? "App"
    ComputerOverlay.shared.showActive(
      doodName: doodName, accentHex: accent, actionText: (filter == nil ? "read " : "find ") + appName,
      glow: glow)

    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    var winVal: CFTypeRef?
    let rootEl: AXUIElement
    if let explicitWindow {
      rootEl = explicitWindow
    } else if AXUIElementCopyAttributeValue(axApp, kAXFocusedWindowAttribute as CFString, &winVal) == .success,
      let w = winVal
    {
      rootEl = w as! AXUIElement
    } else if AXUIElementCopyAttributeValue(axApp, kAXMainWindowAttribute as CFString, &winVal) == .success,
      let w = winVal
    {
      rootEl = w as! AXUIElement
    } else {
      rootEl = axApp
    }

    let interactiveRoles: Set<String> = [
      "AXButton", "AXTextField", "AXTextArea", "AXCheckBox", "AXRadioButton",
      "AXPopUpButton", "AXComboBox", "AXMenuItem", "AXMenuButton", "AXTab",
      "AXLink", "AXSlider", "AXIncrementor", "AXDisclosureTriangle", "AXRow", "AXCell",
    ]
    let needle = filter?.lowercased()
    let existingRefs: [Int: AXRefEntry] = needle == nil ? [:] : lock.withLock { axRefs }
    var mergedRefs: [Int: AXRefEntry] = existingRefs
    var nextId = needle == nil ? 0 : (existingRefs.keys.max() ?? 0)
    var controlLines = [String]()
    var staticTexts = [String]()
    var hitCount = 0
    var truncated = false

    func walk(_ el: AXUIElement, depth: Int) {
      if depth > 10 || hitCount >= 220 {
        if hitCount >= 220 { truncated = true }
        return
      }
      let role = axString(el, kAXRoleAttribute) ?? ""
      let title = axString(el, kAXTitleAttribute) ?? ""
      let desc = axString(el, kAXDescriptionAttribute) ?? ""
      let val = axString(el, kAXValueAttribute) ?? ""
      let label = [title, desc].first(where: { !$0.isEmpty }) ?? ""
      let combined = "\(label) \(val)".trimmingCharacters(in: .whitespacesAndNewlines)

      if interactiveRoles.contains(role) && (!combined.isEmpty || role == "AXTextField" || role == "AXTextArea" || role == "AXSlider") {
        let matches = needle == nil || combined.lowercased().contains(needle!) || role.lowercased().contains(needle!)
        if matches {
          hitCount += 1
          let refId: Int
          if needle != nil,
            let reused = mergedRefs.first(where: { $0.value.pid == app.processIdentifier && CFEqual($0.value.element, el) })?.key
          {
            refId = reused
          } else {
            nextId += 1
            refId = nextId
            let frame = axFrame(el)
            mergedRefs[refId] = AXRefEntry(
              element: el, role: role, label: String((label.isEmpty ? val : label).prefix(80)),
              frame: frame, pid: app.processIdentifier)
          }
          let shortRole = role.replacingOccurrences(of: "AX", with: "").lowercased()
          let valPart = (!val.isEmpty && val != label) ? " = \(val.prefix(60))" : ""
          controlLines.append("ref_\(refId) <\(shortRole)> \(label.prefix(80))\(valPart)")
        }
      } else if needle == nil, role == "AXStaticText", !combined.isEmpty, staticTexts.count < 80 {
        staticTexts.append(String(combined.prefix(120)))
      }

      var childrenVal: CFTypeRef?
      if AXUIElementCopyAttributeValue(el, kAXChildrenAttribute as CFString, &childrenVal) == .success,
        let children = childrenVal as? [AXUIElement]
      {
        for child in children.prefix(80) {
          walk(child, depth: depth + 1)
          if hitCount >= 220 { break }
        }
      }
    }

    walk(rootEl, depth: 0)
    lock.withLock { axRefs = mergedRefs }

    return [
      "ok": true,
      "action": filter == nil ? "read" : "find",
      "app": appName,
      "window_title": axString(rootEl, kAXTitleAttribute) ?? "",
      "ref_count": hitCount,
      "truncated": truncated,
      "refs": controlLines.joined(separator: "\n"),
      "static_text": staticTexts.joined(separator: "\n"),
    ]
  }

  private static func fillAXRef(
    entry: AXRefEntry, ref: Int, text: String, animate: Bool, speed: Double
  ) async -> [String: Any] {
    if entry.role == "AXSlider" {
      guard let num = Double(text.trimmingCharacters(in: .whitespacesAndNewlines)) else {
        return ["ok": false, "error": "Slider ref_\(ref) requires a numeric value"]
      }
      let err = AXUIElementSetAttributeValue(
        entry.element, kAXValueAttribute as CFString, NSNumber(value: num))
      return [
        "ok": err == .success, "action": "fill", "ref": ref, "pattern": "AXValue(slider)",
        "value": num,
      ]
    }
    AXUIElementSetAttributeValue(entry.element, kAXFocusedAttribute as CFString, kCFBooleanTrue)
    let err = AXUIElementSetAttributeValue(
      entry.element, kAXValueAttribute as CFString, text as CFTypeRef)
    if err == .success {
      return ["ok": true, "action": "fill", "ref": ref, "pattern": "AXValue", "chars": text.count]
    }
    // Fallback: click center and type
    if let rect = entry.frame {
      let pt = CGPoint(x: rect.midX, y: rect.midY)
      performClick(action: "left_click", at: pt)
      try? await Task.sleep(nanoseconds: 120_000_000)
      let typed = await typeUnicodeText(text, animate: animate, speed: speed)
      return ["ok": true, "action": "fill", "ref": ref, "pattern": "click+type", "chars": typed]
    }
    return ["ok": false, "error": "Could not set value on ref_\(ref)"]
  }

  private static func manageWindow(action: String, query: String, args: [String: Any])
    -> [String: Any]
  {
    let ownPID = ProcessInfo.processInfo.processIdentifier
    let low = normalizeMatch(query)
    if low == "dood" || low == "doodarium" {
      return ownWindowRefusal()
    }
    var candidates: [(app: NSRunningApplication, win: AXUIElement, title: String, exact: Bool)] = []

    for app in NSWorkspace.shared.runningApplications
    where app.processIdentifier != ownPID && app.activationPolicy == .regular {
      let axApp = AXUIElementCreateApplication(app.processIdentifier)
      var listVal: CFTypeRef?
      guard
        AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &listVal) == .success,
        let wins = listVal as? [AXUIElement]
      else { continue }
      let appName = app.localizedName ?? ""
      let appNorm = normalizeMatch(appName)
      for w in wins {
        let title = axString(w, kAXTitleAttribute) ?? ""
        let titleNorm = normalizeMatch(title)
        let exact = titleNorm == low || appNorm == low
        if exact || titleNorm.contains(low) || appNorm.contains(low) {
          candidates.append((app, w, title.isEmpty ? appName : title, exact))
        }
      }
    }

    let exactMatches = candidates.filter(\.exact)
    let chosenList = exactMatches.isEmpty ? candidates : exactMatches
    if chosenList.isEmpty {
      return ["ok": false, "error": "No window matched '\(query)'. Call action='windows' first."]
    }
    if chosenList.count > 1 && action == "close_window" {
      return [
        "ok": false,
        "error": "Ambiguous window match for close_window. Specify an exact title.",
        "candidates": chosenList.map { "\($0.app.localizedName ?? ""): \($0.title)" },
      ]
    }

    let target = chosenList[0]
    switch action {
    case "focus_window":
      target.app.activate(options: [.activateIgnoringOtherApps])
      AXUIElementSetAttributeValue(target.win, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
      AXUIElementPerformAction(target.win, kAXRaiseAction as CFString)
      return [
        "ok": true, "action": action, "app": target.app.localizedName ?? "", "title": target.title,
      ]

    case "minimize_window":
      AXUIElementSetAttributeValue(target.win, kAXMinimizedAttribute as CFString, kCFBooleanTrue)
      return ["ok": true, "action": action, "title": target.title]

    case "restore_window":
      AXUIElementSetAttributeValue(target.win, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
      target.app.activate(options: [.activateIgnoringOtherApps])
      AXUIElementPerformAction(target.win, kAXRaiseAction as CFString)
      return ["ok": true, "action": action, "title": target.title]

    case "maximize_window":
      if let scr = NSScreen.main ?? NSScreen.screens.first {
        let primaryHeight = NSScreen.screens.first?.frame.height ?? scr.frame.height
        let vis = scr.visibleFrame
        var pos = CGPoint(x: vis.minX, y: primaryHeight - vis.maxY)
        var size = CGSize(width: vis.width, height: vis.height)
        if let pv = AXValueCreate(.cgPoint, &pos) {
          AXUIElementSetAttributeValue(target.win, kAXPositionAttribute as CFString, pv)
        }
        if let sv = AXValueCreate(.cgSize, &size) {
          AXUIElementSetAttributeValue(target.win, kAXSizeAttribute as CFString, sv)
        }
      }
      return ["ok": true, "action": action, "title": target.title]

    case "move_window":
      AXUIElementSetAttributeValue(target.win, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
      let cur = axFrame(target.win) ?? CGRect(x: 100, y: 100, width: 800, height: 600)
      var pos = CGPoint(
        x: (args["x"] as? Double) ?? Double(intArg(args["x"]) ?? Int(cur.minX)),
        y: (args["y"] as? Double) ?? Double(intArg(args["y"]) ?? Int(cur.minY)))
      var size = CGSize(
        width: max(200, (args["width"] as? Double) ?? Double(intArg(args["width"]) ?? Int(cur.width))),
        height: max(150, (args["height"] as? Double) ?? Double(intArg(args["height"]) ?? Int(cur.height))))
      if let pv = AXValueCreate(.cgPoint, &pos) {
        AXUIElementSetAttributeValue(target.win, kAXPositionAttribute as CFString, pv)
      }
      if let sv = AXValueCreate(.cgSize, &size) {
        AXUIElementSetAttributeValue(target.win, kAXSizeAttribute as CFString, sv)
      }
      return [
        "ok": true, "action": action, "title": target.title,
        "bounds": ["x": Int(pos.x), "y": Int(pos.y), "width": Int(size.width), "height": Int(size.height)],
      ]

    case "close_window":
      var btnVal: CFTypeRef?
      if AXUIElementCopyAttributeValue(target.win, kAXCloseButtonAttribute as CFString, &btnVal)
        == .success, let btn = btnVal
      {
        AXUIElementPerformAction(btn as! AXUIElement, kAXPressAction as CFString)
        return ["ok": true, "action": action, "title": target.title]
      }
      return ["ok": false, "error": "Close button not exposed on '\(target.title)'"]

    default:
      return ["ok": false, "error": "Unknown window action"]
    }
  }

  // MARK: - Smooth Mouse & Keyboard Primitives (CGEvent)

  private static func glideMouse(
    to target: CGPoint,
    animate: Bool,
    speed: Double,
    doodName: String,
    accent: String,
    glow: Bool
  ) async {
    let start = currentCGMousePoint()
    let dist = hypot(target.x - start.x, target.y - start.y)
    if !animate || dist < 4 {
      CGWarpMouseCursorPosition(target)
      if let mv = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: target, mouseButton: .left) {
        mv.post(tap: .cghidEventTap)
      }
      ComputerOverlay.shared.moveCursorHalo(
        toGlobalCGPoint: target, doodName: doodName, accentHex: accent, glow: glow)
      return
    }
    let steps = max(10, min(26, Int(dist / 32)))
    let totalMs = min(460.0, max(160.0, dist * 0.45)) * speed
    let stepNs = UInt64((totalMs / Double(steps)) * 1_000_000)
    for i in 1...steps {
      if ComputerOverlay.shared.isAborted() { return }
      let t = Double(i) / Double(steps)
      let ease = 1.0 - pow(1.0 - t, 3.0)
      let pt = CGPoint(x: start.x + (target.x - start.x) * ease, y: start.y + (target.y - start.y) * ease)
      if let mv = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: pt, mouseButton: .left) {
        mv.post(tap: .cghidEventTap)
      }
      ComputerOverlay.shared.moveCursorHalo(
        toGlobalCGPoint: pt, doodName: doodName, accentHex: accent, glow: glow)
      try? await Task.sleep(nanoseconds: stepNs)
    }
  }

  private static func performClick(action: String, at pt: CGPoint) {
    let btn: String
    let count: Int
    switch action {
    case "right_click": (btn, count) = ("right", 1)
    case "middle_click": (btn, count) = ("middle", 1)
    case "double_click": (btn, count) = ("left", 2)
    case "triple_click": (btn, count) = ("left", 3)
    default: (btn, count) = ("left", 1)
    }
    for n in 1...count {
      postMouseButton(button: btn, down: true, at: pt, clickState: Int64(n))
      usleep(28_000)
      postMouseButton(button: btn, down: false, at: pt, clickState: Int64(n))
      if n < count { usleep(40_000) }
    }
  }

  private static func postMouseButton(
    button: String, down: Bool, at pt: CGPoint, clickState: Int64 = 1
  ) {
    let type: CGEventType
    let cgBtn: CGMouseButton
    switch button {
    case "right":
      type = down ? .rightMouseDown : .rightMouseUp
      cgBtn = .right
    case "middle":
      type = down ? .otherMouseDown : .otherMouseUp
      cgBtn = .center
    default:
      type = down ? .leftMouseDown : .leftMouseUp
      cgBtn = .left
    }
    if let ev = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: pt, mouseButton: cgBtn) {
      ev.setIntegerValueField(.mouseEventClickState, value: clickState)
      ev.post(tap: .cghidEventTap)
    }
  }

  private static func postMouseDrag(button: String, at pt: CGPoint) {
    let type: CGEventType
    let cgBtn: CGMouseButton
    switch button {
    case "right": (type, cgBtn) = (.rightMouseDragged, .right)
    case "middle": (type, cgBtn) = (.otherMouseDragged, .center)
    default: (type, cgBtn) = (.leftMouseDragged, .left)
    }
    if let ev = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: pt, mouseButton: cgBtn) {
      ev.post(tap: .cghidEventTap)
    }
  }

  private static func typeUnicodeText(_ text: String, animate: Bool, speed: Double) async -> Int {
    var count = 0
    let perNs = UInt64(Double(animate ? (text.count > 80 ? 14_000_000 : 28_000_000) : 8_000_000) * speed)
    let source = CGEventSource(stateID: .hidSystemState)
    for ch in text {
      if ComputerOverlay.shared.isAborted() { break }
      let s = String(ch)
      if ch == "\n" {
        if let d = CGEvent(keyboardEventSource: source, virtualKey: CGKeyCode(kVK_Return), keyDown: true),
          let u = CGEvent(keyboardEventSource: source, virtualKey: CGKeyCode(kVK_Return), keyDown: false)
        {
          d.flags = []
          u.flags = []
          d.post(tap: .cghidEventTap)
          try? await Task.sleep(nanoseconds: 8_000_000)
          u.post(tap: .cghidEventTap)
        }
      } else if ch == "\t" {
        if let d = CGEvent(keyboardEventSource: source, virtualKey: CGKeyCode(kVK_Tab), keyDown: true),
          let u = CGEvent(keyboardEventSource: source, virtualKey: CGKeyCode(kVK_Tab), keyDown: false)
        {
          d.flags = []
          u.flags = []
          d.post(tap: .cghidEventTap)
          try? await Task.sleep(nanoseconds: 8_000_000)
          u.post(tap: .cghidEventTap)
        }
      } else if let mapped = activeLayoutKeyStroke(forExactCharacter: s) {
        // Real hardware virtualKey + exact shift/option flags works reliably in Safari/WebKit, Chrome, Electron and AppKit.
        if let d = CGEvent(keyboardEventSource: source, virtualKey: mapped.code, keyDown: true),
          let u = CGEvent(keyboardEventSource: source, virtualKey: mapped.code, keyDown: false)
        {
          d.flags = mapped.flags
          u.flags = mapped.flags
          var utf16 = Array(s.utf16)
          d.keyboardSetUnicodeString(stringLength: utf16.count, unicodeString: &utf16)
          u.keyboardSetUnicodeString(stringLength: utf16.count, unicodeString: &utf16)
          d.post(tap: .cghidEventTap)
          try? await Task.sleep(nanoseconds: 8_000_000)
          u.post(tap: .cghidEventTap)
        }
      } else {
        // Non-layout Unicode fallback (emoji, rare symbols) with explicit HID source and down/up separation.
        var utf16 = Array(s.utf16)
        if let d = CGEvent(keyboardEventSource: source, virtualKey: 0x31, keyDown: true),
          let u = CGEvent(keyboardEventSource: source, virtualKey: 0x31, keyDown: false)
        {
          d.flags = []
          u.flags = []
          d.keyboardSetUnicodeString(stringLength: utf16.count, unicodeString: &utf16)
          u.keyboardSetUnicodeString(stringLength: utf16.count, unicodeString: &utf16)
          d.post(tap: .cghidEventTap)
          try? await Task.sleep(nanoseconds: 8_000_000)
          u.post(tap: .cghidEventTap)
        }
      }
      count += 1
      try? await Task.sleep(nanoseconds: perNs)
    }
    return count
  }

  private static func sendKeyChord(_ chord: String, holdMs: Int) async -> Bool? {
    let parts = chord.split(separator: "+").map { String($0).trimmingCharacters(in: .whitespaces) }
    guard let mainName = parts.last, let code = macKeyCode(for: mainName) else { return false }
    var flags: CGEventFlags = []
    for mod in parts.dropLast() {
      switch mod.lowercased() {
      case "cmd", "command", "meta", "super": flags.insert(.maskCommand)
      case "ctrl", "control": flags.insert(.maskControl)
      case "alt", "opt", "option": flags.insert(.maskAlternate)
      case "shift": flags.insert(.maskShift)
      default: break
      }
    }
    guard let down = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: true),
      let up = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: false)
    else { return false }
    down.flags = flags
    up.flags = flags
    down.post(tap: .cghidEventTap)
    if holdMs > 0 {
      try? await Task.sleep(nanoseconds: UInt64(holdMs) * 1_000_000)
    } else {
      try? await Task.sleep(nanoseconds: 25_000_000)
    }
    up.post(tap: .cghidEventTap)
    return true
  }

  static func macKeyCode(for raw: String) -> CGKeyCode? {
    let k = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let named: [String: Int] = [
      "enter": kVK_Return, "return": kVK_Return, "tab": kVK_Tab, "space": kVK_Space,
      "backspace": kVK_Delete, "delete": kVK_ForwardDelete, "escape": kVK_Escape, "esc": kVK_Escape,
      "up": kVK_UpArrow, "arrowup": kVK_UpArrow, "down": kVK_DownArrow, "arrowdown": kVK_DownArrow,
      "left": kVK_LeftArrow, "arrowleft": kVK_LeftArrow, "right": kVK_RightArrow, "arrowright": kVK_RightArrow,
      "home": kVK_Home, "end": kVK_End, "pageup": kVK_PageUp, "pagedown": kVK_PageDown,
      "f1": kVK_F1, "f2": kVK_F2, "f3": kVK_F3, "f4": kVK_F4, "f5": kVK_F5, "f6": kVK_F6,
      "f7": kVK_F7, "f8": kVK_F8, "f9": kVK_F9, "f10": kVK_F10, "f11": kVK_F11, "f12": kVK_F12,
      "shift": kVK_Shift, "command": kVK_Command, "cmd": kVK_Command, "meta": kVK_Command,
      "control": kVK_Control, "ctrl": kVK_Control, "option": kVK_Option, "alt": kVK_Option,
    ]
    if let hit = named[k] { return CGKeyCode(hit) }

    // Dynamically map single characters using the active macOS keyboard layout (AZERTY, QWERTY, QWERTZ, etc.)
    // so Command+a selects all instead of hitting Command+q on French AZERTY keyboards.
    if k.count == 1, let dynamicCode = activeLayoutKeyCode(forCharacter: k) {
      return dynamicCode
    }

    let ansiFallback: [String: Int] = [
      "a": kVK_ANSI_A, "b": kVK_ANSI_B, "c": kVK_ANSI_C, "d": kVK_ANSI_D, "e": kVK_ANSI_E,
      "f": kVK_ANSI_F, "g": kVK_ANSI_G, "h": kVK_ANSI_H, "i": kVK_ANSI_I, "j": kVK_ANSI_J,
      "k": kVK_ANSI_K, "l": kVK_ANSI_L, "m": kVK_ANSI_M, "n": kVK_ANSI_N, "o": kVK_ANSI_O,
      "p": kVK_ANSI_P, "q": kVK_ANSI_Q, "r": kVK_ANSI_R, "s": kVK_ANSI_S, "t": kVK_ANSI_T,
      "u": kVK_ANSI_U, "v": kVK_ANSI_V, "w": kVK_ANSI_W, "x": kVK_ANSI_X, "y": kVK_ANSI_Y,
      "z": kVK_ANSI_Z,
      "0": kVK_ANSI_0, "1": kVK_ANSI_1, "2": kVK_ANSI_2, "3": kVK_ANSI_3, "4": kVK_ANSI_4,
      "5": kVK_ANSI_5, "6": kVK_ANSI_6, "7": kVK_ANSI_7, "8": kVK_ANSI_8, "9": kVK_ANSI_9,
      "-": kVK_ANSI_Minus, "=": kVK_ANSI_Equal, "[": kVK_ANSI_LeftBracket, "]": kVK_ANSI_RightBracket,
      ";": kVK_ANSI_Semicolon, "'": kVK_ANSI_Quote, ",": kVK_ANSI_Comma, ".": kVK_ANSI_Period,
      "/": kVK_ANSI_Slash, "\\": kVK_ANSI_Backslash, "`": kVK_ANSI_Grave,
    ]
    return ansiFallback[k].map(CGKeyCode.init)
  }

  static func normalizeMatch(_ raw: String) -> String {
    let folded = raw
      .replacingOccurrences(of: "\u{00A0}", with: " ")
      .replacingOccurrences(of: "\u{202F}", with: " ")
      .replacingOccurrences(of: "\u{2009}", with: " ")
      .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: .current)
    return folded.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
  }

  static func activeLayoutKeyStroke(forExactCharacter target: String)
    -> (code: CGKeyCode, flags: CGEventFlags)?
  {
    if target == " " { return (CGKeyCode(kVK_Space), []) }
    let lookup: () -> (CGKeyCode, CGEventFlags)? = {
      guard let source = TISCopyCurrentKeyboardLayoutInputSource()?.takeRetainedValue(),
        let rawPtr = TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData)
      else { return nil }
      let cfData = Unmanaged<CFData>.fromOpaque(rawPtr).takeUnretainedValue()
      guard let bytes = CFDataGetBytePtr(cfData) else { return nil }
      let layoutPtr = bytes.withMemoryRebound(to: UCKeyboardLayout.self, capacity: 1) { $0 }
      let kbType = UInt32(LMGetKbdType())

      let modifierCombos: [(UInt32, CGEventFlags)] = [
        (0, []),
        (UInt32(shiftKey >> 8), .maskShift),
        (UInt32(optionKey >> 8), .maskAlternate),
        (UInt32((shiftKey | optionKey) >> 8), [.maskShift, .maskAlternate]),
      ]
      for (carbonMod, cgFlags) in modifierCombos {
        for code in UInt16(0)..<UInt16(128) {
          var deadKeyState: UInt32 = 0
          var chars = [UniChar](repeating: 0, count: 4)
          var actualLen = 0
          let status = UCKeyTranslate(
            layoutPtr, code, UInt16(kUCKeyActionDisplay), carbonMod, kbType,
            OptionBits(kUCKeyTranslateNoDeadKeysBit), &deadKeyState, 4, &actualLen, &chars)
          if status == noErr && actualLen == 1 {
            let s = String(utf16CodeUnits: chars, count: actualLen)
            if s == target { return (CGKeyCode(code), cgFlags) }
          }
        }
      }
      return nil
    }
    return Thread.isMainThread ? lookup() : DispatchQueue.main.sync(execute: lookup)
  }

  private static func activeLayoutKeyCode(forCharacter target: String) -> CGKeyCode? {
    if let hit = activeLayoutKeyStroke(forExactCharacter: target.lowercased()) {
      return hit.code
    }
    if let hit = activeLayoutKeyStroke(forExactCharacter: target.uppercased()) {
      return hit.code
    }
    return nil
  }

  private static func releaseAllInputs() async {
    let (keys, buttons) = lock.withLock { () -> (Set<CGKeyCode>, Set<String>) in
      releaseTimer?.cancel()
      releaseTimer = nil
      let k = heldKeys
      let b = heldMouseButtons
      heldKeys.removeAll()
      heldMouseButtons.removeAll()
      return (k, b)
    }
    let pt = currentCGMousePoint()
    for btn in buttons { postMouseButton(button: btn, down: false, at: pt) }
    for code in keys {
      if let up = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: false) {
        up.post(tap: .cghidEventTap)
      }
    }
  }

  private static func armReleaseSafetyTimer() {
    lock.withLock {
      releaseTimer?.cancel()
      let item = DispatchWorkItem {
        Task { await releaseAllInputs() }
      }
      releaseTimer = item
      DispatchQueue.global().asyncAfter(deadline: .now() + 60, execute: item)
    }
  }

  // MARK: - Safety, Permissions & Helpers

  private static func ensureAccessibility() -> Bool {
    AXIsProcessTrusted()
  }

  private static func accessibilityDeniedError() -> [String: Any] {
    [
      "ok": false,
      "error":
        "macOS Accessibility permission is required for computer control. Grant access to Dood in System Settings > Privacy & Security > Accessibility (or run 'tccutil reset Accessibility com.infinition.Dood' after reinstalling).",
    ]
  }

  private static func ownWindowRefusal() -> [String: Any] {
    [
      "ok": false,
      "error":
        "Refused: Dood cannot click, type into, or manipulate its own windows (security boundary).",
    ]
  }

  private static func abortedError() -> [String: Any] {
    [
      "ok": false,
      "aborted": true,
      "error": "User stopped computer control (Ctrl+Option+Shift+H or Stop button).",
    ]
  }

  private static func missingCoordinateError() -> [String: Any] {
    [
      "ok": false,
      "error":
        "Provide a ref (from read/find) or take a screenshot first so x,y coordinates map accurately.",
    ]
  }

  private static func isOwnPID(_ pid: pid_t) -> Bool {
    pid == ProcessInfo.processInfo.processIdentifier
  }

  private static func isFrontmostOwnApp() -> Bool {
    guard let front = NSWorkspace.shared.frontmostApplication else { return false }
    return isOwnPID(front.processIdentifier)
  }

  private static func isOwnWindowAt(globalPoint pt: CGPoint) -> Bool {
    let raw =
      CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    for info in raw {
      guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0,
        let pid = info[kCGWindowOwnerPID as String] as? pid_t,
        let b = info[kCGWindowBounds as String] as? [String: Any]
      else { continue }
      let rect = CGRect(
        x: (b["X"] as? Double) ?? 0, y: (b["Y"] as? Double) ?? 0,
        width: (b["Width"] as? Double) ?? 0, height: (b["Height"] as? Double) ?? 0)
      if rect.contains(pt) {
        return isOwnPID(pid)
      }
    }
    return false
  }

  private static func checkHumanTakeover() -> [String: Any]? {
    let (prevPt, prevAt) = lock.withLock { (lastDrivenPoint, lastDrivenAt) }
    guard let prevPt, let prevAt, Date().timeIntervalSince(prevAt) < 40 else { return nil }
    let now = currentCGMousePoint()
    if hypot(now.x - prevPt.x, now.y - prevPt.y) > 35 {
      lock.withLock {
        lastDrivenPoint = nil
        lastDrivenAt = nil
      }
      return [
        "ok": false,
        "human_takeover": true,
        "error":
          "The user moved the mouse manually. Pausing control so you do not fight them; ask or wait before retrying.",
      ]
    }
    return nil
  }

  private static func recordDrivenPoint(_ pt: CGPoint) {
    lock.withLock {
      lastDrivenPoint = pt
      lastDrivenAt = Date()
    }
  }

  private static func currentCGMousePoint() -> CGPoint {
    CGEvent(source: nil)?.location ?? .zero
  }

  private static func cursorPosition() -> [String: Any] {
    let pt = currentCGMousePoint()
    var out: [String: Any] = ["ok": true, "desktop_x": Int(pt.x), "desktop_y": Int(pt.y)]
    if let cap = lock.withLock({ lastCapture }) {
      let imgPt = cap.toImagePoint(globalPt: pt)
      out["screenshot_x"] = imgPt.x
      out["screenshot_y"] = imgPt.y
      out["screen"] = cap.screenRank
    }
    return out
  }

  private static func resolveTargetPoint(args: [String: Any]) -> CGPoint? {
    if let ref = intArg(args["ref"]), let entry = lookupRef(ref), let rect = entry.frame {
      return CGPoint(x: rect.midX, y: rect.midY)
    }
    guard let cap = lock.withLock({ lastCapture }),
      let ix = doubleArg(args["x"]), let iy = doubleArg(args["y"])
    else { return nil }
    return cap.toGlobalCGPoint(imageX: ix, imageY: iy)
  }

  private static func lookupRef(_ ref: Int) -> AXRefEntry? {
    lock.withLock { axRefs[ref] }
  }

  private static func frontmostWindowLabel() -> String {
    guard let app = NSWorkspace.shared.frontmostApplication else { return "" }
    let name = app.localizedName ?? ""
    if ensureAccessibility() {
      let axApp = AXUIElementCreateApplication(app.processIdentifier)
      var winVal: CFTypeRef?
      if AXUIElementCopyAttributeValue(axApp, kAXFocusedWindowAttribute as CFString, &winVal)
        == .success, let w = winVal
      {
        let t = axString(w as! AXUIElement, kAXTitleAttribute) ?? ""
        if !t.isEmpty { return "\(name): \(t)" }
      }
    }
    return name
  }

  private static func findCGWindow(matching query: String) -> (windowID: CGWindowID, bounds: CGRect)?
  {
    let low = query.lowercased()
    let ownPID = ProcessInfo.processInfo.processIdentifier
    let raw =
      CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    for info in raw {
      guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0,
        let pid = info[kCGWindowOwnerPID as String] as? pid_t, pid != ownPID,
        let wid = info[kCGWindowNumber as String] as? CGWindowID,
        let b = info[kCGWindowBounds as String] as? [String: Any]
      else { continue }
      let owner = (info[kCGWindowOwnerName as String] as? String) ?? ""
      let title = (info[kCGWindowName as String] as? String) ?? ""
      if owner.lowercased().contains(low) || title.lowercased().contains(low) {
        let rect = CGRect(
          x: (b["X"] as? Double) ?? 0, y: (b["Y"] as? Double) ?? 0,
          width: (b["Width"] as? Double) ?? 0, height: (b["Height"] as? Double) ?? 0)
        return (wid, rect)
      }
    }
    return nil
  }

  private static func axString(_ el: AXUIElement, _ attr: String) -> String? {
    var val: CFTypeRef?
    guard AXUIElementCopyAttributeValue(el, attr as CFString, &val) == .success, let v = val else {
      return nil
    }
    if let s = v as? String { return s }
    if let n = v as? NSNumber { return n.stringValue }
    return nil
  }

  private static func axFrame(_ el: AXUIElement) -> CGRect? {
    var posVal: CFTypeRef?
    var sizeVal: CFTypeRef?
    guard
      AXUIElementCopyAttributeValue(el, kAXPositionAttribute as CFString, &posVal) == .success,
      AXUIElementCopyAttributeValue(el, kAXSizeAttribute as CFString, &sizeVal) == .success,
      let pv = posVal, let sv = sizeVal
    else { return nil }
    var pt = CGPoint.zero
    var sz = CGSize.zero
    guard AXValueGetValue(pv as! AXValue, .cgPoint, &pt),
      AXValueGetValue(sv as! AXValue, .cgSize, &sz)
    else { return nil }
    return CGRect(origin: pt, size: sz)
  }

  private static func sliderBounds(_ el: AXUIElement) -> (current: String, min: String, max: String) {
    (
      axString(el, kAXValueAttribute) ?? "?",
      axString(el, kAXMinValueAttribute) ?? "?",
      axString(el, kAXMaxValueAttribute) ?? "?"
    )
  }

  private static func intArg(_ value: Any?) -> Int? {
    if let i = value as? Int { return i }
    if let d = value as? Double { return Int(d) }
    if let s = value as? String { return Int(s) }
    return nil
  }

  private static func doubleArg(_ value: Any?) -> Double? {
    if let d = value as? Double { return d }
    if let i = value as? Int { return Double(i) }
    if let s = value as? String { return Double(s) }
    return nil
  }
}
