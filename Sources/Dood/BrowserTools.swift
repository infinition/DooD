import AppKit
import Foundation

enum BrowserTools {
  private static let hudLock = NSLock()
  private static var hudHistory: [[String: String]] = []
  private static var latestThought: String = ""

  static func updateThought(doodName: String, text: String) {
    let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
    hudLock.lock()
    latestThought = clean
    hudLock.unlock()
    guard !clean.isEmpty, BrowserBridge.shared.isConnected else { return }
    let expr = "window.__doodThought && window.__doodThought(\(jsString(clean)))"
    Task {
      _ = await BrowserBridge.shared.send(
        action: "eval", params: ["script": expr, "doodName": doodName], timeout: 5)
    }
  }

  static func syncChromeOverlaySuppression(hudHidden: Bool, cursorHidden: Bool) {
    guard BrowserBridge.shared.isConnected else { return }
    let expr = "window.__doodSetSuppressed && window.__doodSetSuppressed(\(hudHidden ? "true" : "false"), \(cursorHidden ? "true" : "false"))"
    Task {
      _ = await BrowserBridge.shared.send(action: "eval", params: ["script": expr], timeout: 4)
    }
  }

  private static func currentThought() -> String {
    hudLock.lock()
    defer { hudLock.unlock() }
    return latestThought
  }

  private static func appendHudEntry(_ msg: String) -> [[String: String]] {
    let df = DateFormatter()
    df.dateFormat = "HH:mm:ss"
    let entry = ["t": df.string(from: Date()), "m": String(msg.prefix(90))]
    hudLock.lock()
    defer { hudLock.unlock() }
    hudHistory.insert(entry, at: 0)
    if hudHistory.count > 30 { hudHistory = Array(hudHistory.prefix(30)) }
    return hudHistory
  }

  private static func currentHudEntries() -> [[String: String]] {
    hudLock.lock()
    defer { hudLock.unlock() }
    return hudHistory
  }

  private static func clearHudEntries() {
    hudLock.lock()
    defer { hudLock.unlock() }
    hudHistory.removeAll()
  }
  static func run(args: [String: Any], bot: [String: Any] = [:]) async -> [String: Any] {
    let action = (args["action"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased()
    guard !action.isEmpty else {
      return [
        "ok": false,
        "error":
          "action is required (navigate, read, find, overlays, click, double_click, right_click, hover, fill, key, scroll, wait, back, forward, tabs, select, eval, screenshot, console, network, cookies, close)",
      ]
    }

    let doodName = ((bot["name"] as? String) ?? "Dood").trimmingCharacters(in: .whitespacesAndNewlines)
    let accent = accentHex(for: bot["color"] as? Int)
    let useGlow = args["glow"] as? Bool ?? true
    let animate = args["animate"] as? Bool ?? true
    let speed = max(0.25, min(3.0, (args["speed"] as? Double) ?? 1.0))

    switch action {
    case "tabs":
      let res = await BrowserBridge.shared.send(action: "tabs", params: ["doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      return ["ok": true, "action": "tabs", "data": res["result"] ?? [:]]

    case "close":
      let closeTab = args["close_tab"] as? Bool ?? false
      clearHudEntries()
      let res = await BrowserBridge.shared.send(
        action: "close", params: ["closeTab": closeTab, "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      return ["ok": true, "action": "close", "closed": true]

    case "open_tab":
      let rawURL = (args["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      if !rawURL.isEmpty {
        guard let parsed = URL(string: rawURL), ["http", "https"].contains(parsed.scheme?.lowercased())
        else { return ["ok": false, "error": "Valid http:// or https:// url is required"] }
      }
      let res = await BrowserBridge.shared.send(
        action: "open_tab", params: ["url": rawURL, "doodName": doodName], timeout: 30)
      guard res["ok"] as? Bool == true else { return res }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("open_tab \(rawURL.isEmpty ? "blank" : rawURL)")
      }
      await ensureTapRecorder()
      return await attachSteering(["ok": true, "action": "open_tab", "tab": res["result"] ?? [:]])

    case "select":
      guard let tabId = intArg(args["tab_id"]) else {
        return ["ok": false, "error": "tab_id (integer from action=tabs) is required"]
      }
      let res = await BrowserBridge.shared.send(
        action: "select", params: ["tabId": tabId, "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("select tab #\(tabId)")
      }
      await ensureTapRecorder()
      return ["ok": true, "action": "select", "tab": res["result"] ?? [:]]

    case "navigate":
      let rawURL = (args["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard let parsed = URL(string: rawURL), ["http", "https"].contains(parsed.scheme?.lowercased())
      else {
        return ["ok": false, "error": "Valid http:// or https:// url is required"]
      }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
      }
      await ensureTapRecorder()
      let nav = await BrowserBridge.shared.send(
        action: "navigate", params: ["url": rawURL, "doodName": doodName], timeout: 30)
      guard nav["ok"] as? Bool == true else { return nav }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("navigate \(parsed.host ?? rawURL)")
      }
      await ensureTapRecorder()
      let meta = await evalJSON("({ url: location.href, title: document.title })")
      var out: [String: Any] = ["ok": true, "action": "navigate"]
      if let dict = meta as? [String: Any] {
        out["url"] = dict["url"] ?? rawURL
        out["title"] = dict["title"] ?? ""
      } else {
        out["url"] = rawURL
      }
      return await attachSteering(out)

    case "read":
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("read page")
      }
      let maxChars = max(800, min(16000, intArg(args["max_chars"]) ?? 6500))
      let res = await BrowserBridge.shared.send(
        action: "eval", params: ["script": readPageScript(maxChars: maxChars), "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      let val = (res["result"] as? [String: Any])?["value"] as? [String: Any] ?? [:]
      return await attachSteering(["ok": true, "action": "read", "page": val])

    case "find":
      let needle = (args["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !needle.isEmpty else { return ["ok": false, "error": "text is required for find"] }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("find \"\(needle.prefix(36))\"")
      }
      let res = await BrowserBridge.shared.send(
        action: "eval",
        params: ["script": findElementsScript(needle: needle), "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      let val = (res["result"] as? [String: Any])?["value"] as? [String: Any] ?? [:]
      return await attachSteering(["ok": true, "action": "find", "matches": val])

    case "overlays":
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("check overlays")
      }
      let res = await BrowserBridge.shared.send(
        action: "eval", params: ["script": overlaysScript(), "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      let val = (res["result"] as? [String: Any])?["value"] as? [String: Any] ?? [:]
      return await attachSteering(["ok": true, "action": "overlays", "result": val])

    case "click", "double_click", "right_click", "middle_click", "hover":
      guard let refNum = intArg(args["ref"]), refNum > 0 else {
        return ["ok": false, "error": "Positive integer ref (from read/find) is required"]
      }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("\(action) ref_\(refNum)")
      }
      let prep = await BrowserBridge.shared.send(
        action: "eval",
        params: [
          "script": prepareTargetScript(ref: refNum, action: action, animate: animate),
          "doodName": doodName,
        ],
        timeout: 20)
      guard prep["ok"] as? Bool == true else { return prep }
      let info = (prep["result"] as? [String: Any])?["value"] as? [String: Any] ?? [:]
      if info["ok"] as? Bool != true {
        return ["ok": false, "error": info["error"] as? String ?? "Element ref_\(refNum) not found. Run read again."]
      }
      let x = (info["x"] as? Double) ?? 0
      let y = (info["y"] as? Double) ?? 0
      if action == "double_click" {
        _ = await dispatchMouse(type: "mouseMoved", x: x, y: y, button: "none", clickCount: 0)
        _ = await dispatchMouse(type: "mousePressed", x: x, y: y, button: "left", clickCount: 1)
        _ = await dispatchMouse(type: "mouseReleased", x: x, y: y, button: "left", clickCount: 1)
        try? await Task.sleep(nanoseconds: 35_000_000)
        _ = await dispatchMouse(type: "mousePressed", x: x, y: y, button: "left", clickCount: 2)
        _ = await dispatchMouse(type: "mouseReleased", x: x, y: y, button: "left", clickCount: 2)
      } else if action == "right_click" {
        _ = await dispatchMouse(type: "mouseMoved", x: x, y: y, button: "none", clickCount: 0)
        _ = await dispatchMouse(type: "mousePressed", x: x, y: y, button: "right", clickCount: 1)
        _ = await dispatchMouse(type: "mouseReleased", x: x, y: y, button: "right", clickCount: 1)
      } else if action == "middle_click" {
        _ = await dispatchMouse(type: "mouseMoved", x: x, y: y, button: "none", clickCount: 0)
        _ = await dispatchMouse(type: "mousePressed", x: x, y: y, button: "middle", clickCount: 1)
        _ = await dispatchMouse(type: "mouseReleased", x: x, y: y, button: "middle", clickCount: 1)
      } else if action == "hover" {
        _ = await dispatchMouse(type: "mouseMoved", x: x, y: y, button: "none", clickCount: 0)
      }
      try? await Task.sleep(nanoseconds: 250_000_000)
      let after = await evalJSON("({ url: location.href, title: document.title })") as? [String: Any]
      return await attachSteering([
        "ok": true,
        "action": action,
        "ref": refNum,
        "label": info["label"] as? String ?? "",
        "url": after?["url"] ?? "",
        "title": after?["title"] ?? "",
      ])

    case "drag":
      guard let fromRef = intArg(args["ref"]), fromRef > 0,
        let toRef = intArg(args["to_ref"]), toRef > 0
      else {
        return ["ok": false, "error": "drag requires positive integer ref and to_ref from read"]
      }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("drag ref_\(fromRef) -> ref_\(toRef)")
      }
      let p1 = await BrowserBridge.shared.send(
        action: "eval",
        params: ["script": prepareTargetScript(ref: fromRef, action: "hover", animate: animate), "doodName": doodName])
      guard p1["ok"] as? Bool == true,
        let i1 = (p1["result"] as? [String: Any])?["value"] as? [String: Any],
        i1["ok"] as? Bool == true
      else { return ["ok": false, "error": "No element ref_\(fromRef) on this page. Run read again."] }
      let p2 = await BrowserBridge.shared.send(
        action: "eval",
        params: ["script": prepareTargetScript(ref: toRef, action: "hover", animate: false), "doodName": doodName])
      guard p2["ok"] as? Bool == true,
        let i2 = (p2["result"] as? [String: Any])?["value"] as? [String: Any],
        i2["ok"] as? Bool == true
      else { return ["ok": false, "error": "No element ref_\(toRef) on this page. Run read again."] }
      let x1 = (i1["x"] as? Double) ?? 0
      let y1 = (i1["y"] as? Double) ?? 0
      let x2 = (i2["x"] as? Double) ?? 0
      let y2 = (i2["y"] as? Double) ?? 0
      _ = await dispatchMouse(type: "mouseMoved", x: x1, y: y1, button: "none", clickCount: 0)
      _ = await dispatchMouse(type: "mousePressed", x: x1, y: y1, button: "left", clickCount: 1)
      let steps = 8
      for s in 1...steps {
        let t = Double(s) / Double(steps)
        let cx = x1 + (x2 - x1) * t
        let cy = y1 + (y2 - y1) * t
        _ = await dispatchMouse(type: "mouseMoved", x: cx, y: cy, button: "left", clickCount: 0)
        if animate {
          _ = await BrowserBridge.shared.send(
            action: "eval", params: ["script": "window.__doodMoveTo && window.__doodMoveTo(\(cx), \(cy), 45)"])
        }
        try? await Task.sleep(nanoseconds: 35_000_000)
      }
      _ = await dispatchMouse(type: "mouseReleased", x: x2, y: y2, button: "left", clickCount: 1)
      return await attachSteering(["ok": true, "action": "drag", "ref": fromRef, "to_ref": toRef])

    case "upload":
      guard let refNum = intArg(args["ref"]), refNum > 0 else {
        return ["ok": false, "error": "Positive integer ref is required for upload"]
      }
      let rawPath = (args["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let filePath = (rawPath as NSString).expandingTildeInPath
      guard filePath.hasPrefix("/"), FileManager.default.fileExists(atPath: filePath) else {
        return ["ok": false, "error": "Existing absolute file path is required for upload"]
      }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("upload to ref_\(refNum)")
      }
      let handleRes = await BrowserBridge.shared.send(
        action: "cdp",
        params: [
          "method": "Runtime.evaluate",
          "params": ["expression": "window.__doodRefs && window.__doodRefs[\(refNum)]", "returnByValue": false],
          "doodName": doodName,
        ])
      guard handleRes["ok"] as? Bool == true,
        let evalObj = (handleRes["result"] as? [String: Any])?["result"] as? [String: Any],
        let objectId = evalObj["objectId"] as? String, !objectId.isEmpty
      else {
        return ["ok": false, "error": "No element ref_\(refNum) on this page. Run read again."]
      }
      let setRes = await BrowserBridge.shared.send(
        action: "cdp",
        params: [
          "method": "DOM.setFileInputFiles",
          "params": ["files": [filePath], "objectId": objectId],
          "doodName": doodName,
        ])
      guard setRes["ok"] as? Bool == true else { return setRes }
      return await attachSteering(["ok": true, "action": "upload", "ref": refNum, "path": filePath])

    case "resize":
      let preset = (args["preset"] as? String ?? "").lowercased()
      if preset == "desktop" {
        _ = await BrowserBridge.shared.send(
          action: "cdp",
          params: ["method": "Emulation.clearDeviceMetricsOverride", "params": [:], "doodName": doodName])
        _ = await BrowserBridge.shared.send(
          action: "cdp",
          params: [
            "method": "Emulation.setTouchEmulationEnabled",
            "params": ["enabled": false, "maxTouchPoints": 0],
            "doodName": doodName,
          ])
        if useGlow {
          await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
          await pushHudLog("resize desktop")
        }
        return await attachSteering([
          "ok": true, "action": "resize", "preset": "desktop", "mobile": false, "cleared_override": true,
        ])
      }
      let dims: (w: Int, h: Int, mobile: Bool, dpr: Double)
      switch preset {
      case "mobile": dims = (390, 844, true, 2.0)
      case "tablet": dims = (820, 1180, true, 2.0)
      case "":
        let isMob = args["mobile"] as? Bool ?? false
        dims = (intArg(args["width"]) ?? 0, intArg(args["height"]) ?? 0, isMob, isMob ? 2.0 : 1.0)
      default:
        return ["ok": false, "error": "Unknown preset '\(preset)'. Use mobile, tablet, desktop or width/height."]
      }
      guard dims.w >= 200, dims.h >= 200 else {
        return ["ok": false, "error": "resize requires preset (mobile/tablet/desktop) or width/height >= 200"]
      }
      let res = await BrowserBridge.shared.send(
        action: "cdp",
        params: [
          "method": "Emulation.setDeviceMetricsOverride",
          "params": [
            "width": dims.w,
            "height": dims.h,
            "screenWidth": dims.w,
            "screenHeight": dims.h,
            "deviceScaleFactor": dims.dpr,
            "mobile": dims.mobile,
          ],
          "doodName": doodName,
        ])
      guard res["ok"] as? Bool == true else { return res }
      _ = await BrowserBridge.shared.send(
        action: "cdp",
        params: [
          "method": "Emulation.setTouchEmulationEnabled",
          "params": ["enabled": dims.mobile, "maxTouchPoints": dims.mobile ? 5 : 0],
          "doodName": doodName,
        ])
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("resize \(dims.w)x\(dims.h)")
      }
      return await attachSteering([
        "ok": true, "action": "resize", "width": dims.w, "height": dims.h, "mobile": dims.mobile,
      ])

    case "fill":
      guard let refNum = intArg(args["ref"]), refNum > 0 else {
        return ["ok": false, "error": "Positive integer ref is required for fill"]
      }
      let text = args["text"] as? String ?? ""
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("fill ref_\(refNum)")
      }
      let res = await BrowserBridge.shared.send(
        action: "eval",
        params: [
          "script": fillTargetScript(ref: refNum, text: text, animate: animate),
          "doodName": doodName,
        ],
        timeout: 25)
      guard res["ok"] as? Bool == true else { return res }
      let info = (res["result"] as? [String: Any])?["value"] as? [String: Any] ?? [:]
      if info["ok"] as? Bool != true {
        return ["ok": false, "error": info["error"] as? String ?? "Failed to fill ref_\(refNum)"]
      }
      return await attachSteering(["ok": true, "action": "fill", "ref": refNum, "result": info])

    case "key":
      let keySpec = (args["key"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !keySpec.isEmpty else { return ["ok": false, "error": "key is required (e.g. Enter, Escape, Tab, Control+a)"] }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("key \(keySpec)")
      }
      if let refNum = intArg(args["ref"]), refNum > 0 {
        _ = await BrowserBridge.shared.send(
          action: "eval",
          params: ["script": "(() => { const el = window.__doodRefs?.[\(refNum)]; if (el && el.focus) el.focus(); })()"])
      }
      let repeatCount = max(1, min(12, intArg(args["repeat"]) ?? 1))
      for _ in 0..<repeatCount {
        let sent = await dispatchKeyChord(keySpec)
        if sent["ok"] as? Bool != true { return sent }
      }
      try? await Task.sleep(nanoseconds: 220_000_000)
      let after = await evalJSON("({ url: location.href, title: document.title })") as? [String: Any]
      return await attachSteering([
        "ok": true,
        "action": "key",
        "key": keySpec,
        "url": after?["url"] ?? "",
        "title": after?["title"] ?? "",
      ])

    case "scroll":
      let dir = (args["direction"] as? String ?? "down").lowercased()
      let amount = max(120, min(3000, intArg(args["amount"]) ?? 620))
      let refNum = intArg(args["ref"])
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog(refNum != nil ? "scroll to ref_\(refNum!)" : "scroll \(dir)")
      }
      let res = await BrowserBridge.shared.send(
        action: "eval",
        params: [
          "script": scrollScript(direction: dir, amount: amount, ref: refNum, animate: animate),
          "doodName": doodName,
        ])
      guard res["ok"] as? Bool == true else { return res }
      let val = (res["result"] as? [String: Any])?["value"] as? [String: Any] ?? [:]
      return await attachSteering(["ok": true, "action": "scroll", "position": val])

    case "wait":
      let waitText = (args["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let waitSel = (args["selector"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let timeoutSec = max(1, min(20, intArg(args["timeout"]) ?? 10))
      if waitText.isEmpty && waitSel.isEmpty {
        let ms = max(100, min(8000, intArg(args["amount"]) ?? 800))
        try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000)
        return await attachSteering(["ok": true, "action": "wait", "waited_ms": ms])
      }
      let deadline = Date().addingTimeInterval(TimeInterval(timeoutSec))
      while Date() < deadline {
        let found = await evalJSON(waitConditionScript(text: waitText, selector: waitSel)) as? Bool
        if found == true {
          return await attachSteering(["ok": true, "action": "wait", "matched": true])
        }
        try? await Task.sleep(nanoseconds: 250_000_000)
      }
      return await attachSteering(["ok": false, "error": "Timed out waiting for condition after \(timeoutSec)s"])

    case "back", "forward":
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog(action)
      }
      _ = await BrowserBridge.shared.send(
        action: "eval", params: ["script": action == "back" ? "history.back()" : "history.forward()"])
      try? await Task.sleep(nanoseconds: 550_000_000)
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
      }
      let after = await evalJSON("({ url: location.href, title: document.title })") as? [String: Any]
      return await attachSteering([
        "ok": true, "action": action, "url": after?["url"] ?? "", "title": after?["title"] ?? "",
      ])

    case "eval":
      let script = (args["script"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !script.isEmpty else { return ["ok": false, "error": "script is required for eval"] }
      if useGlow {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        await pushHudLog("eval script")
      }
      let wrapped = Self.wrapEvalScript(script)
      let res = await BrowserBridge.shared.send(
        action: "eval", params: ["script": wrapped, "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      return await attachSteering([
        "ok": true, "action": "eval", "value": (res["result"] as? [String: Any])?["value"] ?? NSNull(),
      ])

    case "screenshot":
      if !useGlow {
        _ = await BrowserBridge.shared.send(
          action: "eval",
          params: ["script": "(() => { const h = document.getElementById('__dood_glow__'); if (h) h.style.visibility = 'hidden'; })()"])
      }
      let shot = await BrowserBridge.shared.send(action: "screenshot", params: ["doodName": doodName])
      if !useGlow {
        _ = await BrowserBridge.shared.send(
          action: "eval",
          params: ["script": "(() => { const h = document.getElementById('__dood_glow__'); if (h) h.style.visibility = 'visible'; })()"])
      } else {
        await ensureVisualOverlay(doodName: doodName, accent: accent, speed: speed)
        _ = await BrowserBridge.shared.send(
          action: "eval", params: ["script": "window.__doodFlash && window.__doodFlash()"])
        await pushHudLog("screenshot")
      }
      guard shot["ok"] as? Bool == true,
        let b64 = (shot["result"] as? [String: Any])?["data"] as? String,
        let png = Data(base64Encoded: b64)
      else {
        return shot["ok"] as? Bool == false ? shot : ["ok": false, "error": "Screenshot capture failed"]
      }
      let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        .appendingPathComponent("Doodarium/screenshots", isDirectory: true)
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      let file = dir.appendingPathComponent("dood-shot-\(Int(Date().timeIntervalSince1970)).png")
      try? png.write(to: file)
      let after = await evalJSON("({ url: location.href, title: document.title })") as? [String: Any]
      var out: [String: Any] = [
        "ok": true,
        "action": "screenshot",
        "path": file.path,
        "bytes": png.count,
        "url": after?["url"] ?? "",
        "title": after?["title"] ?? "",
      ]
      if let preview = makeJPEGPreviewDataURL(pngData: png, maxWidth: 1080) {
        out["preview"] = preview
        let prefix = "data:image/jpeg;base64,"
        if preview.hasPrefix(prefix) {
          let imgId = ComputerTools.storeVisionImage(
            jpegBase64: String(preview.dropFirst(prefix.count)), width: 1080, height: 720)
          out["vision_marker"] = "[[DOOD_IMAGE:\(imgId)]]"
        }
      }
      return await attachSteering(out)

    case "console":
      let level = (args["level"] as? String ?? "").lowercased()
      let script = """
        (() => {
          const all = Array.isArray(window.__doodConsole) ? window.__doodConsole : [];
          const lvl = \(jsString(level));
          return lvl ? all.filter(x => x.level === lvl).slice(-40) : all.slice(-40);
        })()
        """
      let res = await BrowserBridge.shared.send(action: "eval", params: ["script": script])
      guard res["ok"] as? Bool == true else { return res }
      return await attachSteering([
        "ok": true, "action": "console", "entries": (res["result"] as? [String: Any])?["value"] ?? [],
      ])

    case "network":
      let filter = (args["text"] as? String ?? "").lowercased()
      let script = """
        (() => {
          const all = Array.isArray(window.__doodNet) ? window.__doodNet : [];
          const q = \(jsString(filter));
          return q ? all.filter(x => String(x.url || '').toLowerCase().includes(q)).slice(-40) : all.slice(-40);
        })()
        """
      let res = await BrowserBridge.shared.send(action: "eval", params: ["script": script])
      guard res["ok"] as? Bool == true else { return res }
      return await attachSteering([
        "ok": true, "action": "network", "requests": (res["result"] as? [String: Any])?["value"] ?? [],
      ])

    case "cookies":
      let res = await BrowserBridge.shared.send(
        action: "cdp", params: ["method": "Network.getCookies", "params": [:], "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      return await attachSteering([
        "ok": true,
        "action": "cookies",
        "cookies": (res["result"] as? [String: Any])?["cookies"] ?? [],
      ])

    case "dialog":
      let accept = args["accept"] as? Bool ?? false
      let text = args["text"] as? String ?? ""
      let res = await BrowserBridge.shared.send(
        action: "dialog", params: ["accept": accept, "text": text, "doodName": doodName])
      guard res["ok"] as? Bool == true else { return res }
      return [
        "ok": true,
        "action": "dialog",
        "accept": accept,
        "note": "One-shot policy armed for the next alert/confirm/prompt dialog.",
      ]

    default:
      return ["ok": false, "error": "Unsupported browser action: \(action)"]
    }
  }

  // MARK: - Helpers & CDP Dispatch

  private static func intArg(_ value: Any?) -> Int? {
    if let i = value as? Int { return i }
    if let d = value as? Double { return Int(d) }
    if let s = value as? String { return Int(s) }
    return nil
  }

  static func wrapEvalScript(_ raw: String) -> String {
    let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    let isStatement =
      s.contains("\n") || s.contains(";")
      || s.range(
        of: #"\b(return|const|let|var|if|for|while|switch|try|throw|function|class)\b"#,
        options: .regularExpression) != nil
    if !isStatement {
      return "(async () => (\n\(s)\n))()"
    }
    return "(async () => {\n\(s)\n})()"
  }

  static func accentHex(for colorIndex: Int?) -> String {
    let palette = [
      "#a1f944", "#5ce1e6", "#ff6b6b", "#c084fc", "#fbbf24",
      "#34d399", "#fb7185", "#60a5fa", "#f97316", "#a78bfa",
    ]
    guard let idx = colorIndex, idx >= 0 else { return "#a1f944" }
    return palette[idx % palette.count]
  }

  private static func jsString(_ s: String) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: [s]),
      let raw = String(data: data, encoding: .utf8),
      raw.count >= 2
    else { return "\"\"" }
    return String(raw.dropFirst().dropLast())
  }

  private static func evalJSON(_ expression: String) async -> Any? {
    let res = await BrowserBridge.shared.send(action: "eval", params: ["script": expression])
    return (res["result"] as? [String: Any])?["value"]
  }

  private static func ensureVisualOverlay(doodName: String, accent: String, speed: Double) async {
    ComputerOverlay.shared.hideCursorOnly()
    let script = glowScript(doodName: doodName, accent: accent, speed: speed)
    _ = await BrowserBridge.shared.send(
      action: "glow", params: ["on": true, "script": script, "doodName": doodName])
    let history = currentHudEntries()
    if !history.isEmpty,
      let data = try? JSONSerialization.data(withJSONObject: history),
      let json = String(data: data, encoding: .utf8)
    {
      _ = await BrowserBridge.shared.send(
        action: "eval", params: ["script": "window.__doodHudRestore && window.__doodHudRestore(\(json))"])
    }
    let thought = currentThought()
    if !thought.isEmpty {
      _ = await BrowserBridge.shared.send(
        action: "eval", params: ["script": "window.__doodThought && window.__doodThought(\(jsString(thought)))"])
    }
    let suppressHud = ComputerOverlay.shared.isVisible()
    _ = await BrowserBridge.shared.send(
      action: "eval",
      params: ["script": "window.__doodSetSuppressed && window.__doodSetSuppressed(\(suppressHud ? "true" : "false"), false)"])
  }

  private static func ensureTapRecorder() async {
    _ = await BrowserBridge.shared.send(action: "tap", params: ["script": tapRecorderScript()])
  }

  private static func pushHudLog(_ text: String) async {
    _ = appendHudEntry(text)
    if ComputerOverlay.shared.isVisible() {
      ComputerOverlay.shared.updateActionOnly(text)
    }
    let expr = "window.__doodHud && window.__doodHud(\(jsString(text)))"
    _ = await BrowserBridge.shared.send(action: "eval", params: ["script": expr])
  }

  private static func makeJPEGPreviewDataURL(pngData: Data, maxWidth: CGFloat) -> String? {
    guard let img = NSImage(data: pngData),
      let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)
    else { return nil }
    let srcW = CGFloat(cg.width)
    let srcH = CGFloat(cg.height)
    guard srcW > 0, srcH > 0 else { return nil }
    let scale = min(1.0, maxWidth / srcW)
    let dstW = max(1, Int((srcW * scale).rounded()))
    let dstH = max(1, Int((srcH * scale).rounded()))
    guard
      let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: dstW, pixelsHigh: dstH, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0)
    else { return nil }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current?.imageInterpolation = .high
    img.draw(in: NSRect(x: 0, y: 0, width: dstW, height: dstH))
    NSGraphicsContext.restoreGraphicsState()
    guard let jpeg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.72]) else {
      return nil
    }
    return "data:image/jpeg;base64,\(jpeg.base64EncodedString())"
  }

  private static func attachSteering(_ payload: [String: Any]) async -> [String: Any] {
    let drainExpr = """
      (() => {
        const msgs = Array.isArray(window.__doodSteering) ? window.__doodSteering.splice(0) : [];
        const stopped = !!window.__doodUserStop;
        if (stopped) window.__doodUserStop = false;
        return { msgs, stopped };
      })()
      """
    guard let info = await evalJSON(drainExpr) as? [String: Any] else { return payload }
    var out = payload
    if let msgs = info["msgs"] as? [String], !msgs.isEmpty {
      out["user_steering"] = msgs
    }
    if info["stopped"] as? Bool == true {
      out["user_stopped"] = true
      _ = await BrowserBridge.shared.send(action: "close", params: ["closeTab": false])
    }
    let dlgRes = await BrowserBridge.shared.send(action: "drain_dialog")
    if let dlg = (dlgRes["result"] as? [String: Any])?["dialog"] as? [String: Any] {
      out["dialog_handled"] = dlg
    }
    return out
  }

  private static func dispatchMouse(
    type: String, x: Double, y: Double, button: String, clickCount: Int
  ) async -> [String: Any] {
    await BrowserBridge.shared.send(
      action: "cdp",
      params: [
        "method": "Input.dispatchMouseEvent",
        "params": [
          "type": type,
          "x": x,
          "y": y,
          "button": button,
          "clickCount": clickCount,
        ],
      ])
  }

  private static func dispatchKeyChord(_ chord: String) async -> [String: Any] {
    let parts = chord.split(separator: "+").map { String($0).trimmingCharacters(in: .whitespaces) }
    var modifiers = 0
    let mainKey = parts.last ?? chord
    for part in parts.dropLast() {
      switch part.lowercased() {
      case "alt", "option": modifiers |= 1
      case "ctrl", "control": modifiers |= 2
      case "meta", "cmd", "command": modifiers |= 4
      case "shift": modifiers |= 8
      default: break
      }
    }
    let keyMap: [String: (key: String, code: String, vk: Int, text: String)] = [
      "enter": ("Enter", "Enter", 13, "\r"),
      "return": ("Enter", "Enter", 13, "\r"),
      "tab": ("Tab", "Tab", 9, ""),
      "escape": ("Escape", "Escape", 27, ""),
      "esc": ("Escape", "Escape", 27, ""),
      "backspace": ("Backspace", "Backspace", 8, ""),
      "delete": ("Delete", "Delete", 46, ""),
      "space": (" ", "Space", 32, " "),
      "arrowup": ("ArrowUp", "ArrowUp", 38, ""),
      "arrowdown": ("ArrowDown", "ArrowDown", 40, ""),
      "arrowleft": ("ArrowLeft", "ArrowLeft", 37, ""),
      "arrowright": ("ArrowRight", "ArrowRight", 39, ""),
      "home": ("Home", "Home", 36, ""),
      "end": ("End", "End", 35, ""),
      "pageup": ("PageUp", "PageUp", 33, ""),
      "pagedown": ("PageDown", "PageDown", 34, ""),
    ]
    let mapped = keyMap[mainKey.lowercased()]
    let keyName = mapped?.key ?? mainKey
    let codeName = mapped?.code ?? (mainKey.count == 1 ? "Key\(mainKey.uppercased())" : mainKey)
    let vk = mapped?.vk ?? Int(mainKey.uppercased().unicodeScalars.first?.value ?? 0)
    let text = mapped?.text ?? (modifiers == 0 && mainKey.count == 1 ? mainKey : "")

    var downParams: [String: Any] = [
      "type": text.isEmpty ? "rawKeyDown" : "keyDown",
      "key": keyName,
      "code": codeName,
      "windowsVirtualKeyCode": vk,
      "modifiers": modifiers,
    ]
    if !text.isEmpty { downParams["text"] = text }
    let down = await BrowserBridge.shared.send(
      action: "cdp", params: ["method": "Input.dispatchKeyEvent", "params": downParams])
    guard down["ok"] as? Bool == true else { return down }
    let upParams: [String: Any] = [
      "type": "keyUp",
      "key": keyName,
      "code": codeName,
      "windowsVirtualKeyCode": vk,
      "modifiers": modifiers,
    ]
    return await BrowserBridge.shared.send(
      action: "cdp", params: ["method": "Input.dispatchKeyEvent", "params": upParams])
  }

  // MARK: - In-Page Scripts (Dood Visual Overlay, Map, Actions)

  static func glowScript(doodName: String, accent: String, speed: Double) -> String {
    """
    (() => {
      const ID = '__dood_glow__';
      const DOOD_NAME = \(jsString(doodName));
      const ACCENT = \(jsString(accent));
      const IDLE_MS = 32000;
      window.__doodSpeed = \(speed);
      const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
      const sp = () => (window.__doodSpeed || 1);

      let cursorX = window.__doodCX ?? Math.round(window.innerWidth * 0.5);
      let cursorY = window.__doodCY ?? Math.round(window.innerHeight * 0.45);

      const mascotMarkup = (accent) => `
        <span class="ring"></span>
        <span class="tip"></span>
        <span class="mascotWrap">
          <svg class="doodSvg" width="40" height="40" viewBox="0 0 44 44" fill="none">
            <ellipse cx="22" cy="39" rx="11" ry="3" fill="rgba(0,0,0,0.35)"/>
            <path d="M13 13 L9 5 L17 10 Z" fill="${accent}" stroke="#0e1116" stroke-width="2" stroke-linejoin="round"/>
            <path d="M31 13 L35 5 L27 10 Z" fill="${accent}" stroke="#0e1116" stroke-width="2" stroke-linejoin="round"/>
            <rect x="8" y="10" width="28" height="25" rx="12" fill="${accent}" stroke="#0e1116" stroke-width="2.2"/>
            <ellipse cx="17" cy="21" rx="4.2" ry="4.5" fill="#fff"/>
            <ellipse cx="27" cy="21" rx="4.2" ry="4.5" fill="#fff"/>
            <circle class="pupilL" cx="17.8" cy="21" r="2.1" fill="#0e1116"/>
            <circle class="pupilR" cx="27.8" cy="21" r="2.1" fill="#0e1116"/>
            <path d="M18.5 28 Q22 31 25.5 28" stroke="#0e1116" stroke-width="2" stroke-linecap="round" fill="none"/>
          </svg>
        </span>
        <span class="nameTag">${DOOD_NAME}</span>
      `;

      const arrowMarkup = (accent) => `
        <span class="ring"></span>
        <svg class="arrowSvg" width="30" height="30" viewBox="0 0 22 22">
          <path d="M2 2 L2 17 L6.5 12.7 L9.4 19 L12 17.8 L9.1 11.7 L15 11.5 Z"
            fill="${accent}" stroke="#0e1116" stroke-width="1.2" stroke-linejoin="round"/>
        </svg>
        <span class="nameTag">${DOOD_NAME}</span>
      `;

      const shadow = () => {
        const h = document.getElementById(ID);
        return h && h.shadowRoot;
      };

      const renderCursorStyle = () => {
        const s = shadow();
        const cur = s && s.getElementById('dood-cur');
        if (!cur) return;
        const useMascot = window.__doodUseMascotCursor !== false;
        cur.classList.toggle('mascot', useMascot);
        cur.innerHTML = useMascot ? mascotMarkup(ACCENT) : arrowMarkup(ACCENT);
      };

      const touch = () => {
        clearTimeout(window.__doodIdleTimer);
        window.__doodIdleTimer = setTimeout(() => {
          if (window.__doodHudHover) { touch(); return; }
          if (window.__doodGlowOff) window.__doodGlowOff();
        }, IDLE_MS);
      };

      const install = () => {
        let host = document.getElementById(ID);
        if (host && host.shadowRoot) {
          host.style.setProperty('--dood-accent', ACCENT);
          const lbl = host.shadowRoot.getElementById('dood-hud-title');
          if (lbl) lbl.textContent = DOOD_NAME + ' · Dood';
          const badge = host.shadowRoot.getElementById('dood-badge-name');
          if (badge) badge.textContent = DOOD_NAME;
          renderCursorStyle();
          touch();
          return;
        }
        host = document.createElement('div');
        host.id = ID;
        host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;--dood-accent:' + ACCENT + ';';
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML = `<style>
          :host { --accent: var(--dood-accent, #a1f944); }
          .frame {
            position:fixed; inset:0; pointer-events:none;
            box-shadow: inset 0 0 0 2.5px var(--accent), inset 0 0 26px 4px color-mix(in srgb, var(--accent) 32%, transparent);
            animation: d-breathe 2.4s ease-in-out infinite;
          }
          .badge {
            position:fixed; right:14px; bottom:14px; display:flex; align-items:center; gap:7px;
            padding:6px 12px; border-radius:999px;
            background:rgba(15,17,22,0.88); backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px);
            color:#eef2f7; font:600 12px/1 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;
            box-shadow:0 4px 18px rgba(0,0,0,0.45), 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent);
          }
          .dot {
            width:8px; height:8px; border-radius:50%; background:var(--accent);
            box-shadow:0 0 10px var(--accent); animation:d-blink 1.2s ease-in-out infinite;
          }
          .pulse {
            position:fixed; border-radius:8px; pointer-events:none;
            box-shadow:0 0 0 2.5px var(--accent), 0 0 20px 5px color-mix(in srgb, var(--accent) 55%, transparent);
            animation:d-pop .65s ease-out forwards;
          }
          .flash { position:fixed; inset:0; background:#fff; opacity:0; pointer-events:none; }
          .flash.go { animation:d-flash .42s ease-out; }
          .cursor {
            position:fixed; left:0; top:0; width:1px; height:1px; overflow:visible; pointer-events:none;
            transform:translate(-200px,-200px); transition:transform 0s linear; will-change:transform;
          }
          .cursor .tip {
            position:absolute; left:-4px; top:-4px; width:8px; height:8px; border-radius:50%;
            background:var(--accent); box-shadow:0 0 10px var(--accent), 0 0 0 2px #0e1116;
          }
          .cursor .mascotWrap {
            position:absolute; left:6px; top:4px; width:40px; height:40px;
            filter:drop-shadow(0 4px 10px rgba(0,0,0,0.55));
            animation:d-float 1.1s ease-in-out infinite;
            transform-origin:center;
          }
          .cursor.left .mascotWrap { transform:scaleX(-1); }
          .cursor.down .mascotWrap { animation:d-squish .38s ease-out, d-float 1.1s ease-in-out .38s infinite; }
          .cursor .arrowSvg {
            position:absolute; left:0; top:0; filter:drop-shadow(0 2px 5px rgba(0,0,0,0.6));
          }
          .cursor .nameTag {
            position:absolute; left:46px; top:14px; white-space:nowrap;
            padding:2px 8px; border-radius:999px;
            background:rgba(15,17,22,0.9); color:#eef2f7;
            border:1px solid color-mix(in srgb, var(--accent) 55%, transparent);
            font:600 11px/1.3 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;
            box-shadow:0 3px 10px rgba(0,0,0,0.4);
          }
          .cursor:not(.mascot) .nameTag { left:24px; top:20px; }
          .cursor .ring {
            position:absolute; left:-24px; top:-24px; width:48px; height:48px; border-radius:50%;
            border:3px solid var(--accent); opacity:0; transform:scale(0.35);
          }
          .cursor.down .ring { animation:d-press .48s ease-out; }
          .hud {
            position:fixed; left:14px; bottom:14px; width:332px; max-height:360px;
            display:flex; flex-direction:column; pointer-events:auto;
            background:rgba(17,19,24,0.9); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px);
            border:1px solid color-mix(in srgb, var(--accent) 38%, rgba(255,255,255,0.12));
            border-radius:14px; box-shadow:0 12px 34px rgba(0,0,0,0.52);
            color:#eef2f7; overflow:hidden;
            font:12px/1.4 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;
          }
          .hud.suppressed { display:none !important; }
          .cursor.suppressed { opacity:0 !important; }
          .hud.min .thought, .hud.min .log, .hud.min .io { display:none; }
          .hud .thought {
            display:none; padding:7px 10px;
            border-bottom:1px solid rgba(255,255,255,0.08);
            border-left:2.5px solid var(--accent);
            background:color-mix(in srgb, var(--accent) 10%, rgba(255,255,255,0.03));
            color:#f3f6fb; font:12px/1.42 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;
            max-height:84px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere;
          }
          .hud .thought.show { display:block; }
          .hud .hd {
            display:flex; align-items:center; gap:7px; padding:8px 10px; cursor:grab; user-select:none;
            background:rgba(255,255,255,0.04); border-bottom:1px solid rgba(255,255,255,0.08);
            font-weight:600;
          }
          .hud .hd:active { cursor:grabbing; }
          .hud .hd .sp { flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .hud .hd button {
            border:0; border-radius:7px; padding:3px 8px; cursor:pointer; font:600 11px/1.2 inherit;
          }
          .hud .hd .mn { background:rgba(255,255,255,0.08); color:#d8dfeb; }
          .hud .hd .stp { background:#e5484d; color:#fff; }
          .hud .log {
            max-height:130px; overflow:auto; padding:6px 10px;
            font:11.5px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;
          }
          .hud .ln { padding:2px 0; color:#cfd6e4; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .hud .ln:first-child { color:var(--accent); }
          .hud .ln .t { color:#7a8496; margin-right:6px; }
          .hud .io {
            display:flex; gap:6px; padding:7px 8px; border-top:1px solid rgba(255,255,255,0.08);
            background:rgba(0,0,0,0.22);
          }
          .hud .io input {
            flex:1; min-width:0; border-radius:8px; padding:6px 8px;
            border:1px solid rgba(255,255,255,0.14); background:rgba(255,255,255,0.06);
            color:#eef2f7; font:12px/1.2 inherit; outline:none;
          }
          .hud .io input:focus { border-color:var(--accent); }
          .hud .io button {
            border:0; border-radius:8px; padding:0 10px; cursor:pointer;
            background:var(--accent); color:#10140a; font:600 11.5px/1 inherit;
          }
          @keyframes d-breathe { 0%,100%{opacity:.55} 50%{opacity:1} }
          @keyframes d-blink { 0%,100%{opacity:1} 50%{opacity:.3} }
          @keyframes d-pop { 0%{opacity:1;transform:scale(.97)} 100%{opacity:0;transform:scale(1.05)} }
          @keyframes d-press { 0%{opacity:.95;transform:scale(.35)} 100%{opacity:0;transform:scale(1.3)} }
          @keyframes d-flash { 0%{opacity:0} 20%{opacity:.65} 100%{opacity:0} }
          @keyframes d-float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-3px)} }
          @keyframes d-squish { 0%{transform:scale(1)} 35%{transform:scale(1.16,0.8)} 100%{transform:scale(1)} }
          @media (prefers-reduced-motion: reduce) {
            .frame,.dot,.pulse,.cursor .ring,.cursor .mascotWrap { animation:none !important; }
          }
        </style>
        <div class="frame"></div>
        <div class="flash" id="dood-flash"></div>
        <div class="badge"><span class="dot"></span><span id="dood-badge-name">${DOOD_NAME}</span></div>
        <div class="hud" id="dood-hud">
          <div class="hd" id="dood-hud-hd">
            <span class="dot"></span>
            <span class="sp" id="dood-hud-title">${DOOD_NAME} · Dood</span>
            <button type="button" class="mn" id="dood-hud-mn">-</button>
            <button type="button" class="stp" id="dood-hud-stop">Stop</button>
          </div>
          <div class="thought" id="dood-hud-thought"></div>
          <div class="log" id="dood-hud-log"></div>
          <div class="io">
            <input type="text" id="dood-hud-in" placeholder="Message ${DOOD_NAME}..." />
            <button type="button" id="dood-hud-go">OK</button>
          </div>
        </div>
        <div class="cursor" id="dood-cur"></div>`;
        (document.body || document.documentElement).appendChild(host);
        renderCursorStyle();
        const cur = root.getElementById('dood-cur');
        if (cur) cur.style.transform = `translate(${cursorX}px, ${cursorY}px)`;

        const hud = root.getElementById('dood-hud');
        if (window.__doodHudPos) {
          hud.style.left = window.__doodHudPos.x + 'px';
          hud.style.top = window.__doodHudPos.y + 'px';
          hud.style.bottom = 'auto';
        }
        if (window.__doodHudMin) hud.classList.add('min');
        hud.addEventListener('pointerenter', () => { window.__doodHudHover = true; touch(); });
        hud.addEventListener('pointerleave', () => { window.__doodHudHover = false; touch(); });

        const mn = root.getElementById('dood-hud-mn');
        mn.addEventListener('click', (e) => {
          e.stopPropagation();
          window.__doodHudMin = !window.__doodHudMin;
          hud.classList.toggle('min', !!window.__doodHudMin);
          mn.textContent = window.__doodHudMin ? '+' : '-';
        });
        root.getElementById('dood-hud-stop').addEventListener('click', (e) => {
          e.stopPropagation();
          window.__doodUserStop = true;
          if (window.__doodGlowOff) window.__doodGlowOff();
        });
        const hd = root.getElementById('dood-hud-hd');
        hd.addEventListener('pointerdown', (e) => {
          if (e.target.closest('button')) return;
          const r = hud.getBoundingClientRect();
          const dx = e.clientX - r.left, dy = e.clientY - r.top;
          const move = (ev) => {
            const x = Math.max(0, Math.min(window.innerWidth - r.width, ev.clientX - dx));
            const y = Math.max(0, Math.min(window.innerHeight - r.height, ev.clientY - dy));
            hud.style.left = x + 'px'; hud.style.top = y + 'px'; hud.style.bottom = 'auto';
            window.__doodHudPos = { x, y };
          };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          e.preventDefault();
        });

        const inp = root.getElementById('dood-hud-in');
        const submitSteer = () => {
          const txt = inp.value.trim();
          if (!txt) return;
          inp.value = '';
          window.__doodSteering = [...(window.__doodSteering || []), txt];
          window.__doodHud('You: ' + txt);
        };
        root.getElementById('dood-hud-go').addEventListener('click', submitSteer);
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submitSteer(); }
          e.stopPropagation();
        });
        for (const evName of ['keypress', 'keyup', 'input']) {
          inp.addEventListener(evName, (e) => e.stopPropagation());
        }
        renderLog();
        touch();
      };

      const renderLog = () => {
        const s = shadow();
        const box = s && s.getElementById('dood-hud-log');
        if (!box) return;
        box.textContent = '';
        for (const row of (window.__doodHudLog || [])) {
          const d = document.createElement('div');
          d.className = 'ln';
          const tm = document.createElement('span');
          tm.className = 't';
          tm.textContent = row.t;
          d.appendChild(tm);
          d.appendChild(document.createTextNode(row.m));
          box.appendChild(d);
        }
      };

      window.__doodSetCursorMode = (useMascot) => {
        window.__doodUseMascotCursor = !!useMascot;
        renderCursorStyle();
      };

      window.__doodHud = (msg) => {
        const now = new Date();
        const t = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');
        window.__doodHudLog = [{ t, m: String(msg) }, ...(window.__doodHudLog || [])].slice(0, 30);
        touch();
        renderLog();
      };

      window.__doodHudRestore = (rows) => {
        if (!Array.isArray(rows) || !rows.length) return;
        window.__doodHudLog = rows.slice(0, 30);
        touch();
        renderLog();
      };

      window.__doodThought = (msg) => {
        const s = shadow();
        const box = s && s.getElementById('dood-hud-thought');
        const clean = String(msg || '').trim();
        window.__doodLastThought = clean;
        if (!box) return;
        box.textContent = clean;
        box.classList.toggle('show', !!clean);
        if (clean) box.scrollTop = box.scrollHeight;
        touch();
      };

      window.__doodSetSuppressed = (hudHidden, cursorHidden) => {
        const s = shadow();
        if (!s) return;
        const hud = s.getElementById('dood-hud');
        if (hud) hud.classList.toggle('suppressed', !!hudHidden);
        const cur = s.getElementById('dood-cur');
        if (cur) cur.classList.toggle('suppressed', !!cursorHidden);
      };

      window.__doodMoveTo = async (x, y, ms = 520) => {
        const s = shadow();
        const cur = s && s.getElementById('dood-cur');
        const dx = x - cursorX;
        cursorX = x; cursorY = y;
        window.__doodCX = x; window.__doodCY = y;
        if (!cur) return;
        if (Math.abs(dx) > 4) cur.classList.toggle('left', dx < 0);
        const dur = Math.round(ms * sp());
        cur.style.transitionDuration = dur + 'ms';
        cur.style.transitionTimingFunction = 'cubic-bezier(.22,.61,.36,1)';
        cur.style.transform = `translate(${x}px, ${y}px)`;
        touch();
        await sleep(dur);
      };

      window.__doodPulse = (el) => {
        const s = shadow();
        if (!s || !el || !el.getBoundingClientRect) return;
        const r = el.getBoundingClientRect();
        const d = document.createElement('div');
        d.className = 'pulse';
        d.style.cssText = `left:${r.left - 3}px;top:${r.top - 3}px;width:${r.width + 6}px;height:${r.height + 6}px;`;
        s.appendChild(d);
        setTimeout(() => d.remove(), 680);
      };

      window.__doodClickAnim = async (el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        await window.__doodMoveTo(r.left + r.width / 2, r.top + r.height / 2, 540);
        const s = shadow();
        const cur = s && s.getElementById('dood-cur');
        if (cur) {
          cur.classList.add('down');
          setTimeout(() => cur.classList.remove('down'), Math.round(500 * sp()));
        }
        window.__doodPulse(el);
        await sleep(220 * sp());
      };

      window.__doodHoverAnim = async (el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        await window.__doodMoveTo(r.left + r.width / 2, r.top + r.height / 2, 480);
        window.__doodPulse(el);
      };

      window.__doodTypeAnim = async (el, text, animate) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (animate) await window.__doodMoveTo(r.left + Math.min(28, r.width / 2), r.top + r.height / 2, 440);
        window.__doodPulse(el);
        el.focus();
        if (el.isContentEditable) {
          el.textContent = '';
          if (!animate) {
            el.textContent = text;
            el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
            return;
          }
          const per = Math.max(12, (text.length > 60 ? 22 : 42) * sp());
          for (const ch of text) {
            el.textContent += ch;
            el.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' }));
            await sleep(per);
          }
          return;
        }
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        const setVal = (v) => { if (setter) setter.call(el, v); else el.value = v; };
        if (!animate) {
          setVal(text);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        const per = Math.max(12, (text.length > 60 ? 22 : 42) * sp());
        let acc = '';
        for (const ch of text) {
          acc += ch;
          setVal(acc);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          await sleep(per);
        }
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };

      window.__doodFlash = () => {
        const s = shadow();
        const f = s && s.getElementById('dood-flash');
        if (!f) return;
        f.classList.remove('go');
        void f.offsetWidth;
        f.classList.add('go');
      };

      window.__doodGlowOff = () => {
        clearTimeout(window.__doodIdleTimer);
        const h = document.getElementById(ID);
        if (h) h.remove();
      };

      install();
    })();
    """
  }

  private static func tapRecorderScript() -> String {
    """
    (() => {
      if (window.__doodTapInstalled) return;
      window.__doodTapInstalled = true;
      window.__doodConsole = [];
      window.__doodNet = [];
      for (const lvl of ['log', 'warn', 'error']) {
        const orig = console[lvl].bind(console);
        console[lvl] = (...args) => {
          try {
            window.__doodConsole.push({
              level: lvl,
              text: args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ').slice(0, 400),
              at: Date.now()
            });
            if (window.__doodConsole.length > 80) window.__doodConsole.shift();
          } catch {}
          return orig(...args);
        };
      }
      const origFetch = window.fetch;
      if (typeof origFetch === 'function') {
        window.fetch = async (...args) => {
          const started = Date.now();
          const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
          try {
            const resp = await origFetch(...args);
            window.__doodNet.push({ kind: 'fetch', url: String(url).slice(0, 300), status: resp.status, ms: Date.now() - started });
            if (window.__doodNet.length > 80) window.__doodNet.shift();
            return resp;
          } catch (err) {
            window.__doodNet.push({ kind: 'fetch', url: String(url).slice(0, 300), status: 0, error: String(err), ms: Date.now() - started });
            throw err;
          }
        };
      }
    })();
    """
  }

  private static func readPageScript(maxChars: Int) -> String {
    """
    (() => {
      const refs = {};
      const elToRef = new WeakMap();
      let idx = 0;
      const items = [];
      const selector = 'a[href],button,input,textarea,select,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[contenteditable="true"],summary';
      const isVisible = (el) => {
        if (!el || !el.getBoundingClientRect) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const labelOf = (el) => {
        const aria = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '';
        const txt = (el.innerText || el.value || '').replace(/\\s+/g, ' ').trim();
        return (aria || txt || el.getAttribute('name') || '').slice(0, 90);
      };
      const walk = (root, inFrame) => {
        if (!root || idx >= 160) return;
        const nodes = root.querySelectorAll ? root.querySelectorAll(selector) : [];
        for (const el of nodes) {
          if (idx >= 160) break;
          if (el.id === '__dood_glow__' || el.closest?.('#__dood_glow__')) continue;
          if (!isVisible(el)) continue;
          idx++;
          refs[idx] = el;
          elToRef.set(el, idx);
          const tag = el.tagName.toLowerCase();
          const type = el.getAttribute('type') ? ':' + el.getAttribute('type') : '';
          let extra = '';
          if (tag === 'select') {
            const opts = Array.from(el.options).slice(0, 12).map(o => (o.selected ? '*' : '') + o.text.trim());
            extra = ' [' + opts.join(' | ') + ']';
          } else if (tag === 'a' && el.href) {
            extra = ' -> ' + el.href.slice(0, 90);
          }
          items.push('ref_' + idx + ' <' + tag + type + '>' + (inFrame ? ' [in frame]' : '') + ' ' + labelOf(el) + extra);
        }
        const all = root.querySelectorAll ? root.querySelectorAll('*') : [];
        for (const el of all) {
          if (el.id === '__dood_glow__') continue;
          if (el.shadowRoot) walk(el.shadowRoot, inFrame);
          if (el.tagName === 'IFRAME') {
            try { if (el.contentDocument) walk(el.contentDocument, true); } catch {}
          }
        }
      };
      walk(document, false);
      window.__doodRefs = refs;
      window.__doodElToRef = elToRef;
      window.__doodRefSeq = idx;
      const bodyText = (document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, \(maxChars));
      return {
        url: location.href,
        title: document.title,
        refCount: idx,
        refs: items.join('\\n'),
        text: bodyText,
      };
    })()
    """
  }

  private static func findElementsScript(needle: String) -> String {
    """
    (() => {
      const q = \(jsString(needle.lowercased()));
      const refs = window.__doodRefs || (window.__doodRefs = {});
      const elToRef = window.__doodElToRef || (window.__doodElToRef = new WeakMap());
      let seq = Math.max(window.__doodRefSeq || 0, ...Object.keys(refs).map(Number).filter(Number.isFinite));
      const hits = [];
      const selector = 'a[href],button,input,textarea,select,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[contenteditable="true"],summary';
      for (const el of document.querySelectorAll(selector)) {
        if (el.closest?.('#__dood_glow__')) continue;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) continue;
        const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('placeholder') || '') + ' ' + (el.innerText || el.value || '')).replace(/\\s+/g, ' ').trim();
        if (!label.toLowerCase().includes(q)) continue;
        let id = elToRef.get(el);
        if (!id || refs[id] !== el) {
          seq++;
          id = seq;
          refs[id] = el;
          elToRef.set(el, id);
        }
        hits.push('ref_' + id + ' <' + el.tagName.toLowerCase() + '> ' + label.slice(0, 100));
        if (hits.length >= 40) break;
      }
      window.__doodRefSeq = seq;
      return { query: q, count: hits.length, refs: hits.join('\\n') };
    })()
    """
  }

  private static func overlaysScript() -> String {
    """
    (() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const found = [];
      const refs = window.__doodRefs || (window.__doodRefs = {});
      const elToRef = window.__doodElToRef || (window.__doodElToRef = new WeakMap());
      let nextIdx = Math.max(window.__doodRefSeq || 0, ...Object.keys(refs).map(Number).filter(Number.isFinite));
      for (const el of document.querySelectorAll('*')) {
        if (el.id === '__dood_glow__' || el.closest?.('#__dood_glow__')) continue;
        const st = getComputedStyle(el);
        if (!['fixed', 'sticky'].includes(st.position)) continue;
        const z = parseInt(st.zIndex, 10) || 0;
        if (z < 10) continue;
        const r = el.getBoundingClientRect();
        const cover = (r.width * r.height) / Math.max(1, vw * vh);
        if (cover < 0.08) continue;
        const btns = [];
        for (const b of el.querySelectorAll('button,a,[role="button"]')) {
          const txt = (b.innerText || b.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
          if (!txt) continue;
          let id = elToRef.get(b);
          if (!id || refs[id] !== b) {
            nextIdx++;
            id = nextIdx;
            refs[id] = b;
            elToRef.set(b, id);
          }
          btns.push('ref_' + id + ' ' + txt);
          if (btns.length >= 8) break;
        }
        found.push({
          tag: el.tagName.toLowerCase(),
          zIndex: z,
          coveragePct: Math.round(cover * 100),
          excerpt: (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 180),
          buttons: btns
        });
        if (found.length >= 6) break;
      }
      window.__doodRefSeq = nextIdx;
      const bodyLocked = getComputedStyle(document.body).overflow === 'hidden' || getComputedStyle(document.documentElement).overflow === 'hidden';
      return { bodyScrollLocked: bodyLocked, overlays: found };
    })()
    """
  }

  private static func prepareTargetScript(ref: Int, action: String, animate: Bool) -> String {
    """
    (async () => {
      const el = window.__doodRefs && window.__doodRefs[\(ref)];
      if (!el || !el.isConnected) return { ok: false, error: 'No element ref_\(ref) on this page. Run read again.' };
      el.scrollIntoView({ behavior: \(animate ? "'smooth'" : "'instant'"), block: 'center', inline: 'center' });
      await new Promise(r => setTimeout(r, \(animate ? 260 : 40)));
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (\(animate ? "true" : "false")) {
        if (\(jsString(action)) === 'hover' && window.__doodHoverAnim) await window.__doodHoverAnim(el);
        else if (window.__doodClickAnim) await window.__doodClickAnim(el);
      }
      if (\(jsString(action)) === 'click') {
        el.focus?.();
        el.click();
      }
      const label = (el.getAttribute('aria-label') || el.innerText || el.value || el.tagName).replace(/\\s+/g, ' ').trim().slice(0, 80);
      return { ok: true, x, y, label };
    })()
    """
  }

  private static func fillTargetScript(ref: Int, text: String, animate: Bool) -> String {
    """
    (async () => {
      const el = window.__doodRefs && window.__doodRefs[\(ref)];
      if (!el || !el.isConnected) return { ok: false, error: 'No element ref_\(ref) on this page. Run read again.' };
      el.scrollIntoView({ behavior: \(animate ? "'smooth'" : "'instant'"), block: 'center' });
      await new Promise(r => setTimeout(r, \(animate ? 240 : 40)));
      const text = \(jsString(text));
      if (el.tagName === 'SELECT') {
        const opts = Array.from(el.options);
        const low = text.toLowerCase();
        const match = opts.find(o => o.text.trim().toLowerCase() === low)
          || opts.find(o => o.value.toLowerCase() === low)
          || opts.find(o => o.text.trim().toLowerCase().includes(low));
        if (!match) return { ok: false, error: 'No option matching "' + text + '". Options: ' + opts.map(o => o.text.trim()).join(', ') };
        if (\(animate ? "true" : "false") && window.__doodClickAnim) await window.__doodClickAnim(el);
        el.value = match.value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, selected: match.text.trim() };
      }
      const isTextControl = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
      if (!isTextControl) {
        const lbl = (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
        return { ok: false, error: 'Element ref_\(ref) (<' + el.tagName.toLowerCase() + '> ' + lbl + ') is not an editable field. Use click or pick an input/textarea/select ref.' };
      }
      if (window.__doodTypeAnim) {
        await window.__doodTypeAnim(el, text, \(animate ? "true" : "false"));
      } else {
        el.focus();
        el.value = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return { ok: true, chars: text.length };
    })()
    """
  }

  private static func scrollScript(direction: String, amount: Int, ref: Int?, animate: Bool)
    -> String
  {
    let refClause = ref.map { "const el = window.__doodRefs && window.__doodRefs[\($0)]; if (el) el.scrollIntoView({ behavior: \(animate ? "'smooth'" : "'instant'"), block: 'center' });" } ?? ""
    return """
      (async () => {
        \(refClause)
        if (!\(ref != nil ? "true" : "false")) {
          const dir = \(jsString(direction));
          const amt = \(amount);
          const beh = \(animate ? "'smooth'" : "'instant'");
          if (dir === 'top') window.scrollTo({ top: 0, behavior: beh });
          else if (dir === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: beh });
          else if (dir === 'up') window.scrollBy({ top: -amt, behavior: beh });
          else window.scrollBy({ top: amt, behavior: beh });
        }
        await new Promise(r => setTimeout(r, \(animate ? 360 : 60)));
        return { scrollY: Math.round(window.scrollY), maxScroll: Math.max(0, document.documentElement.scrollHeight - window.innerHeight) };
      })()
      """
  }

  private static func waitConditionScript(text: String, selector: String) -> String {
    """
    (() => {
      const sel = \(jsString(selector));
      if (sel && document.querySelector(sel)) return true;
      const txt = \(jsString(text.lowercased()));
      if (txt && (document.body?.innerText || '').toLowerCase().includes(txt)) return true;
      return false;
    })()
    """
  }
}
