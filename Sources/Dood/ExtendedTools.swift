import AppKit
import CoreGraphics
import Foundation
import PDFKit
import UserNotifications
import Vision

enum ExtendedTools {
  static func systemInfo(workspace: String?) -> [String: Any] {
    let fmt = ISO8601DateFormatter()
    fmt.timeZone = TimeZone.current
    fmt.formatOptions = [.withInternetDateTime, .withTimeZone]
    #if arch(arm64)
      let arch = "arm64"
    #else
      let arch = "x86_64"
    #endif
    return [
      "ok": true,
      "os": "macOS " + ProcessInfo.processInfo.operatingSystemVersionString,
      "arch": arch,
      "hostname": ProcessInfo.processInfo.hostName,
      "now": fmt.string(from: Date()),
      "timezone": TimeZone.current.identifier,
      "locale": Locale.current.identifier,
      "workspace": workspace ?? "",
    ]
  }

  // MARK: - Safe arithmetic evaluator (no NSExpression crashes or code execution)

  static func mathEval(expression: String) -> [String: Any] {
    let raw = expression.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !raw.isEmpty, raw.count <= 512 else {
      return ["ok": false, "error": "Expression must be between 1 and 512 characters"]
    }
    var parser = MathParser(raw)
    do {
      let val = try parser.parseFull()
      guard val.isFinite else { return ["ok": false, "error": "Result is not finite"] }
      let formatted =
        val.rounded() == val && abs(val) < 1e15
        ? String(Int64(val))
        : String(format: "%.10g", val)
      return ["ok": true, "expression": raw, "result": val, "formatted": formatted]
    } catch let err as MathParser.ParseError {
      return ["ok": false, "error": err.message]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private struct MathParser {
    struct ParseError: Error { let message: String }
    let chars: [Character]
    var idx = 0

    init(_ input: String) {
      self.chars = Array(input)
    }

    mutating func skipWS() {
      while idx < chars.count && chars[idx].isWhitespace { idx += 1 }
    }

    mutating func parseFull() throws -> Double {
      let v = try parseAddSub()
      skipWS()
      if idx < chars.count { throw ParseError(message: "Unexpected token near '\(chars[idx])'") }
      return v
    }

    mutating func parseAddSub() throws -> Double {
      var lhs = try parseMulDiv()
      while true {
        skipWS()
        guard idx < chars.count else { break }
        let c = chars[idx]
        if c == "+" {
          idx += 1
          lhs += try parseMulDiv()
        } else if c == "-" {
          idx += 1
          lhs -= try parseMulDiv()
        } else {
          break
        }
      }
      return lhs
    }

    mutating func parseMulDiv() throws -> Double {
      var lhs = try parsePower()
      while true {
        skipWS()
        guard idx < chars.count else { break }
        let c = chars[idx]
        if c == "*" {
          idx += 1
          lhs *= try parsePower()
        } else if c == "/" {
          idx += 1
          let rhs = try parsePower()
          guard rhs != 0 else { throw ParseError(message: "Division by zero") }
          lhs /= rhs
        } else if c == "%" {
          idx += 1
          let rhs = try parsePower()
          guard rhs != 0 else { throw ParseError(message: "Modulo by zero") }
          lhs = lhs.truncatingRemainder(dividingBy: rhs)
        } else {
          break
        }
      }
      return lhs
    }

    mutating func parsePower() throws -> Double {
      let base = try parseUnary()
      skipWS()
      if idx < chars.count && chars[idx] == "^" {
        idx += 1
        let exp = try parsePower()
        return pow(base, exp)
      }
      return base
    }

    mutating func parseUnary() throws -> Double {
      skipWS()
      if idx < chars.count && chars[idx] == "+" {
        idx += 1
        return try parseUnary()
      }
      if idx < chars.count && chars[idx] == "-" {
        idx += 1
        return -(try parseUnary())
      }
      return try parsePrimary()
    }

    mutating func parsePrimary() throws -> Double {
      skipWS()
      guard idx < chars.count else { throw ParseError(message: "Unexpected end of expression") }
      if chars[idx] == "(" {
        idx += 1
        let v = try parseAddSub()
        skipWS()
        guard idx < chars.count && chars[idx] == ")" else {
          throw ParseError(message: "Missing closing parenthesis")
        }
        idx += 1
        return v
      }
      if chars[idx].isLetter || chars[idx] == "_" {
        let start = idx
        while idx < chars.count && (chars[idx].isLetter || chars[idx].isNumber || chars[idx] == "_")
        {
          idx += 1
        }
        let ident = String(chars[start..<idx]).lowercased()
        skipWS()
        if idx < chars.count && chars[idx] == "(" {
          idx += 1
          var args = [Double]()
          skipWS()
          if idx < chars.count && chars[idx] != ")" {
            while true {
              args.append(try parseAddSub())
              skipWS()
              if idx < chars.count && chars[idx] == "," {
                idx += 1
              } else {
                break
              }
            }
          }
          guard idx < chars.count && chars[idx] == ")" else {
            throw ParseError(message: "Missing ')' after \(ident)(")
          }
          idx += 1
          return try applyFunc(ident, args)
        }
        switch ident {
        case "pi": return Double.pi
        case "e": return M_E
        default: throw ParseError(message: "Unknown identifier '\(ident)'")
        }
      }
      let start = idx
      var sawDot = false
      while idx < chars.count {
        let c = chars[idx]
        if c.isNumber {
          idx += 1
        } else if c == "." && !sawDot {
          sawDot = true
          idx += 1
        } else if (c == "e" || c == "E") && idx > start {
          idx += 1
          if idx < chars.count && (chars[idx] == "+" || chars[idx] == "-") { idx += 1 }
        } else {
          break
        }
      }
      guard idx > start, let num = Double(String(chars[start..<idx])) else {
        throw ParseError(message: "Invalid number near '\(chars[idx])'")
      }
      return num
    }

    private func applyFunc(_ name: String, _ args: [Double]) throws -> Double {
      guard !args.isEmpty else { throw ParseError(message: "\(name) requires arguments") }
      switch name {
      case "sqrt": return sqrt(args[0])
      case "abs": return abs(args[0])
      case "round": return args[0].rounded()
      case "floor": return floor(args[0])
      case "ceil": return ceil(args[0])
      case "sin": return sin(args[0])
      case "cos": return cos(args[0])
      case "tan": return tan(args[0])
      case "log", "log10": return log10(args[0])
      case "ln": return log(args[0])
      case "exp": return exp(args[0])
      case "min": return args.min() ?? 0
      case "max": return args.max() ?? 0
      case "pow":
        guard args.count >= 2 else { throw ParseError(message: "pow requires 2 arguments") }
        return pow(args[0], args[1])
      default:
        throw ParseError(message: "Unknown function '\(name)'")
      }
    }
  }

  // MARK: - Documents & OCR (PDFKit, Vision, Office XML, RTF)

  static func readExtract(path: String, maxChars: Int = 12000) async -> [String: Any] {
    let url = URL(fileURLWithPath: path)
    let fm = FileManager.default
    guard fm.fileExists(atPath: url.path) else {
      return ["ok": false, "error": "File not found: \(path)"]
    }
    let ext = url.pathExtension.lowercased()
    let cap = max(1000, min(24000, maxChars))

    if ext == "pdf" {
      guard let doc = PDFDocument(url: url) else {
        return ["ok": false, "error": "Could not open PDF document"]
      }
      var chunks = [String]()
      for i in 0..<doc.pageCount {
        if let text = doc.page(at: i)?.string?.trimmingCharacters(in: .whitespacesAndNewlines),
          !text.isEmpty
        {
          chunks.append("--- Page \(i + 1) ---\n\(text)")
        }
      }
      let joined = chunks.joined(separator: "\n\n")
      return [
        "ok": true,
        "path": url.path,
        "format": "pdf",
        "pages": doc.pageCount,
        "content": ToolRunner.truncateHeadTail(joined, maxChars: cap),
      ]
    }

    if ["png", "jpg", "jpeg", "webp", "heic", "tif", "tiff", "bmp"].contains(ext) {
      return await ocrImage(url: url, maxChars: cap)
    }

    if ["docx", "xlsx", "pptx", "odt"].contains(ext) {
      let xmlText = extractOfficeXML(url: url, ext: ext)
      return [
        "ok": !xmlText.isEmpty,
        "path": url.path,
        "format": ext,
        "content": ToolRunner.truncateHeadTail(xmlText, maxChars: cap),
      ]
    }

    if ["rtf", "rtfd", "doc", "html", "htm"].contains(ext) {
      if let data = try? Data(contentsOf: url),
        let attr = try? NSAttributedString(data: data, options: [:], documentAttributes: nil)
      {
        return [
          "ok": true,
          "path": url.path,
          "format": ext,
          "content": ToolRunner.truncateHeadTail(attr.string, maxChars: cap),
        ]
      }
    }

    if let raw = try? String(contentsOf: url, encoding: .utf8) {
      return [
        "ok": true,
        "path": url.path,
        "format": ext.isEmpty ? "text" : ext,
        "content": ToolRunner.truncateHeadTail(raw, maxChars: cap),
      ]
    }
    return ["ok": false, "error": "Unsupported or unreadable file format: .\(ext)"]
  }

  private static func ocrImage(url: URL, maxChars: Int) async -> [String: Any] {
    await withCheckedContinuation { cont in
      DispatchQueue.global(qos: .userInitiated).async {
        guard let nsImage = NSImage(contentsOf: url),
          let cgImage = nsImage.cgImage(forProposedRect: nil, context: nil, hints: nil)
        else {
          cont.resume(returning: ["ok": false, "error": "Could not decode image for OCR"])
          return
        }
        let req = VNRecognizeTextRequest()
        req.recognitionLevel = .accurate
        req.usesLanguageCorrection = true
        req.recognitionLanguages = ["fr-FR", "en-US"]
        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        do {
          try handler.perform([req])
          let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }
          cont.resume(returning: [
            "ok": true,
            "path": url.path,
            "format": "image-ocr",
            "lines": lines.count,
            "content": ToolRunner.truncateHeadTail(lines.joined(separator: "\n"), maxChars: maxChars),
          ])
        } catch {
          cont.resume(returning: ["ok": false, "error": "OCR failed: \(error.localizedDescription)"])
        }
      }
    }
  }

  private static func extractOfficeXML(url: URL, ext: String) -> String {
    let entries: [String]
    switch ext {
    case "docx": entries = ["word/document.xml"]
    case "xlsx": entries = ["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]
    case "pptx": entries = ["ppt/slides/slide1.xml", "ppt/slides/slide2.xml", "ppt/slides/slide3.xml"]
    case "odt": entries = ["content.xml"]
    default: entries = []
    }
    var parts = [String]()
    for entry in entries {
      let proc = Process()
      proc.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
      proc.arguments = ["-p", url.path, entry]
      let pipe = Pipe()
      proc.standardOutput = pipe
      proc.standardError = FileHandle.nullDevice
      if (try? proc.run()) != nil {
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        proc.waitUntilExit()
        if proc.terminationStatus == 0, let xml = String(data: data, encoding: .utf8), !xml.isEmpty
        {
          let spaced = xml.replacingOccurrences(
            of: "</(w:p|w:tr|text:p|a:p|si|row)>", with: "\n", options: .regularExpression)
          let stripped = spaced.replacingOccurrences(
            of: "<[^>]+>", with: " ", options: .regularExpression)
          let clean = stripped
            .replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "[ \\t]{2,}", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
          if !clean.isEmpty { parts.append(clean) }
        }
      }
    }
    return parts.joined(separator: "\n\n")
  }

  // MARK: - Web Discover, Deep Research & Image Search

  static func webDiscover(url: URL, mode: String = "auto", extFilter: String = "") async -> [String: Any] {
    let cleanMode = ["auto", "links", "sitemap", "archive", "subdomains"].contains(mode) ? mode : "auto"
    let exts = Set(
      extFilter
        .lowercased()
        .split(separator: ",")
        .map { $0.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: ".")) }
        .filter { !$0.isEmpty })

    func matchesExt(_ rawUrl: String) -> Bool {
      if exts.isEmpty { return true }
      guard let u = URL(string: rawUrl) else { return false }
      return exts.contains(u.pathExtension.lowercased())
    }

    var baseRes: [String: Any] = ["ok": true, "url": url.absoluteString, "mode": cleanMode]
    if !exts.isEmpty { baseRes["ext"] = Array(exts).sorted() }

    if cleanMode == "links" || cleanMode == "auto" {
      let pageRes = await discoverSinglePage(url: url)
      for (k, v) in pageRes { baseRes[k] = v }
      if !exts.isEmpty {
        if let links = baseRes["links"] as? [[String: String]] {
          baseRes["links"] = links.filter { matchesExt($0["url"] ?? "") }
        }
        if let dls = baseRes["downloads"] as? [[String: String]] {
          baseRes["downloads"] = dls.filter { matchesExt($0["url"] ?? "") }
        }
      }
      if cleanMode == "links" || baseRes["binary"] as? Bool == true { return baseRes }
    }

    let host = url.host ?? ""
    if host.isEmpty { return baseRes }

    await withTaskGroup(of: (String, Any).self) { group in
      if cleanMode == "sitemap" || cleanMode == "auto" {
        group.addTask { ("sitemapUrls", await discoverSitemap(baseURL: url, exts: exts)) }
      }
      if cleanMode == "archive" || cleanMode == "auto" {
        group.addTask { ("archiveUrls", await discoverWayback(host: host, exts: exts)) }
      }
      if cleanMode == "subdomains" {
        group.addTask { ("subdomains", await discoverSubdomains(host: host)) }
      }
      for await (k, v) in group {
        baseRes[k] = v
      }
    }
    return baseRes
  }

  private static func discoverSinglePage(url: URL) async -> [String: Any] {
    var req = URLRequest(url: url, timeoutInterval: 14)
    req.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15", forHTTPHeaderField: "User-Agent")
    do {
      let (data, response) = try await URLSession.shared.data(for: req)
      let http = response as? HTTPURLResponse
      let status = http?.statusCode ?? 0
      let mime = (http?.mimeType ?? "application/octet-stream").lowercased()
      let finalURL = http?.url ?? url
      let bytes = (http?.expectedContentLength ?? -1) > 0 ? Int(http!.expectedContentLength) : data.count
      guard (200..<400).contains(status) else {
        return ["ok": false, "status": status, "url": finalURL.absoluteString, "error": "HTTP \(status)"]
      }
      let isHTML =
        mime.contains("html")
        || mime.contains("xml")
        || (mime.hasPrefix("text/") && data.prefix(2048).contains(UInt8(ascii: "<")))
      if !isHTML {
        return [
          "ok": true,
          "status": status,
          "url": finalURL.absoluteString,
          "mime": mime,
          "bytes": bytes,
          "binary": true,
        ]
      }
      let prefix = data.prefix(400_000)
      let html =
        String(data: prefix, encoding: .utf8)
        ?? String(data: prefix, encoding: .windowsCP1252)
        ?? String(data: prefix, encoding: .isoLatin1)
        ?? ""
      var res = parseDiscoveryHTML(html, baseURL: finalURL)
      res["status"] = status
      res["mime"] = mime
      res["bytes"] = bytes
      return res
    } catch {
      return ["ok": false, "url": url.absoluteString, "error": error.localizedDescription]
    }
  }

  private static func discoverSitemap(baseURL: URL, exts: Set<String>) async -> [String] {
    guard let scheme = baseURL.scheme, let host = baseURL.host else { return [] }
    let origin = "\(scheme)://\(host)"
    var sitemapTargets = ["\(origin)/sitemap.xml"]
    var found = [String]()
    var seen = Set<String>()

    if let robotsURL = URL(string: "\(origin)/robots.txt") {
      var req = URLRequest(url: robotsURL, timeoutInterval: 8)
      req.setValue("Dood/0.2.0", forHTTPHeaderField: "User-Agent")
      if let (data, resp) = try? await URLSession.shared.data(for: req),
        let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
        let text = String(data: data.prefix(64_000), encoding: .utf8)
      {
        for line in text.components(separatedBy: .newlines) {
          let trimmed = line.trimmingCharacters(in: .whitespaces)
          if trimmed.lowercased().hasPrefix("sitemap:") {
            let sm = String(trimmed.dropFirst(8)).trimmingCharacters(in: .whitespaces)
            if sm.hasPrefix("http") && !sitemapTargets.contains(sm) { sitemapTargets.insert(sm, at: 0) }
          } else if trimmed.lowercased().hasPrefix("disallow:") || trimmed.lowercased().hasPrefix("allow:") {
            let path = trimmed.split(separator: ":", maxSplits: 1).last.map { String($0).trimmingCharacters(in: .whitespaces) } ?? ""
            if path.hasPrefix("/") && path.count > 1 && !path.contains("*") {
              let full = origin + path
              if (exts.isEmpty || exts.contains(URL(string: full)?.pathExtension.lowercased() ?? "")),
                seen.insert(full).inserted
              {
                found.append(full)
              }
            }
          }
        }
      }
    }

    for smStr in sitemapTargets.prefix(2) {
      guard let smURL = URL(string: smStr) else { continue }
      var req = URLRequest(url: smURL, timeoutInterval: 8)
      req.setValue("Dood/0.2.0", forHTTPHeaderField: "User-Agent")
      guard let (data, resp) = try? await URLSession.shared.data(for: req),
        let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
        let xml = String(data: data.prefix(250_000), encoding: .utf8),
        let rx = try? NSRegularExpression(pattern: "<loc>\\s*([^<\\s]+)\\s*</loc>", options: [.caseInsensitive])
      else { continue }
      let ns = xml as NSString
      for m in rx.matches(in: xml, range: NSRange(location: 0, length: ns.length)) {
        if found.count >= 60 { break }
        let u = ns.substring(with: m.range(at: 1))
        if (exts.isEmpty || exts.contains(URL(string: u)?.pathExtension.lowercased() ?? "")),
          seen.insert(u).inserted
        {
          found.append(u)
        }
      }
    }
    return Array(found.prefix(60))
  }

  private static func discoverWayback(host: String, exts: Set<String>) async -> [String] {
    var comps = URLComponents(string: "https://web.archive.org/cdx/search/cdx")!
    comps.queryItems = [
      URLQueryItem(name: "url", value: "\(host)/*"),
      URLQueryItem(name: "output", value: "json"),
      URLQueryItem(name: "fl", value: "original,statuscode"),
      URLQueryItem(name: "filter", value: "statuscode:200"),
      URLQueryItem(name: "collapse", value: "urlkey"),
      URLQueryItem(name: "limit", value: "80"),
    ]
    guard let cdxURL = comps.url else { return [] }
    var req = URLRequest(url: cdxURL, timeoutInterval: 10)
    req.setValue("Dood/0.2.0", forHTTPHeaderField: "User-Agent")
    guard let (data, resp) = try? await URLSession.shared.data(for: req),
      let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
      let rows = try? JSONSerialization.jsonObject(with: data) as? [[String]]
    else { return [] }
    var out = [String]()
    var seen = Set<String>()
    for row in rows.dropFirst() {
      guard let orig = row.first, orig.hasPrefix("http") else { continue }
      if !exts.isEmpty {
        let ext = URL(string: orig)?.pathExtension.lowercased() ?? ""
        if !exts.contains(ext) { continue }
      }
      if seen.insert(orig).inserted {
        out.append(orig)
        if out.count >= 50 { break }
      }
    }
    return out
  }

  private static func discoverSubdomains(host: String) async -> [String] {
    let parts = host.lowercased().split(separator: ".").map(String.init)
    let apex = parts.count >= 2 ? parts.suffix(2).joined(separator: ".") : host.lowercased()
    var comps = URLComponents(string: "https://crt.sh/")!
    comps.queryItems = [
      URLQueryItem(name: "q", value: "%.\(apex)"),
      URLQueryItem(name: "output", value: "json"),
    ]
    guard let url = comps.url else { return [] }
    var req = URLRequest(url: url, timeoutInterval: 10)
    req.setValue("Dood/0.2.0", forHTTPHeaderField: "User-Agent")
    guard let (data, resp) = try? await URLSession.shared.data(for: req),
      let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
      let rows = try? JSONSerialization.jsonObject(with: data.prefix(500_000)) as? [[String: Any]]
    else { return [] }
    var seen = Set<String>()
    for row in rows {
      guard let names = row["name_value"] as? String else { continue }
      for raw in names.components(separatedBy: .newlines) {
        let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if !clean.isEmpty && !clean.contains("*") && clean.hasSuffix(apex) {
          seen.insert(clean)
          if seen.count >= 40 { break }
        }
      }
      if seen.count >= 40 { break }
    }
    return seen.sorted()
  }

  private static let downloadExts: Set<String> = [
    "zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "pdf", "dmg", "pkg", "exe", "msi",
    "dsparty", "dssave", "dsasave", "dsres", "dsmap", "gas", "mod", "pak", "sav", "csv", "json",
    "docx", "xlsx", "pptx",
  ]

  static func parseDiscoveryHTML(_ html: String, baseURL: URL) -> [String: Any] {
    let title = ToolRunner.extractTitle(html)
    let ns = html as NSString
    let full = NSRange(location: 0, length: ns.length)

    var headings = [String]()
    if let hRx = try? NSRegularExpression(
      pattern: "<h[1-3][^>]*>([\\s\\S]*?)</h[1-3]>", options: [.caseInsensitive])
    {
      for m in hRx.matches(in: html, range: full).prefix(25) {
        let txt = ToolRunner.htmlToReadableText(ns.substring(with: m.range(at: 1)))
        if !txt.isEmpty { headings.append(String(txt.prefix(140))) }
      }
    }

    var frames = [String]()
    var seenFrames = Set<String>()
    if let frRx = try? NSRegularExpression(
      pattern: "<i?frame\\b[^>]*\\bsrc\\s*=\\s*(?:\"([^\"]+)\"|'([^']+)'|([^\\s>\"']+))",
      options: [.caseInsensitive])
    {
      for m in frRx.matches(in: html, range: full).prefix(12) {
        let rawSrc = (1...3).compactMap { idx -> String? in
          let r = m.range(at: idx)
          return r.location != NSNotFound ? ns.substring(with: r) : nil
        }.first?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if let resolved = URL(string: rawSrc, relativeTo: baseURL)?.absoluteURL,
          ["http", "https"].contains(resolved.scheme?.lowercased()),
          seenFrames.insert(resolved.absoluteString).inserted
        {
          frames.append(resolved.absoluteString)
        }
      }
    }

    var links = [[String: String]]()
    var downloads = [[String: String]]()
    var seen = Set<String>()
    if let aRx = try? NSRegularExpression(
      pattern:
        "<a\\b[^>]*\\bhref\\s*=\\s*(?:\"([^\"#]+)\"|'([^'#]+)'|([^\\s>\"'#]+))[^>]*>([\\s\\S]*?)</a>",
      options: [.caseInsensitive])
    {
      for m in aRx.matches(in: html, range: full) {
        let href = (1...3).compactMap { idx -> String? in
          let r = m.range(at: idx)
          return r.location != NSNotFound ? ns.substring(with: r) : nil
        }.first?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard !href.isEmpty,
          let resolved = URL(string: href, relativeTo: baseURL)?.absoluteURL,
          ["http", "https"].contains(resolved.scheme?.lowercased()),
          seen.insert(resolved.absoluteString).inserted
        else { continue }
        let inner = ns.substring(with: m.range(at: 4))
        var label = ToolRunner.htmlToReadableText(inner)
        if label.isEmpty,
          let altRx = try? NSRegularExpression(
            pattern: "\\balt\\s*=\\s*(?:\"([^\"]+)\"|'([^']+)'|([^\\s>\"']+))",
            options: [.caseInsensitive]),
          let am = altRx.firstMatch(in: inner, range: NSRange(location: 0, length: (inner as NSString).length))
        {
          label = (1...3).compactMap { idx -> String? in
            let r = am.range(at: idx)
            return r.location != NSNotFound ? (inner as NSString).substring(with: r) : nil
          }.first ?? ""
        }
        let item = ["text": String(label.prefix(90)), "url": resolved.absoluteString]
        if downloadExts.contains(resolved.pathExtension.lowercased())
          || label.localizedCaseInsensitiveContains("download")
          || label.localizedCaseInsensitiveContains("telecharg")
          || label.localizedCaseInsensitiveContains("télécharg")
        {
          if downloads.count < 40 { downloads.append(item) }
        }
        if links.count < 80 { links.append(item) }
      }
    }

    var feeds = [String]()
    if let fRx = try? NSRegularExpression(
      pattern: "<link[^>]*type=[\"']application/(rss|atom)\\+xml[\"'][^>]*href=[\"']([^\"']+)[\"']",
      options: [.caseInsensitive])
    {
      for m in fRx.matches(in: html, range: full).prefix(5) {
        let href = ns.substring(with: m.range(at: 2))
        if let u = URL(string: href, relativeTo: baseURL)?.absoluteURL.absoluteString {
          feeds.append(u)
        }
      }
    }

    return [
      "ok": true,
      "url": baseURL.absoluteString,
      "title": title,
      "headings": headings,
      "frames": frames,
      "downloads": downloads,
      "links": links,
      "feeds": feeds,
    ]
  }

  static func webDeep(
    query: String,
    maxPages: Int = 3,
    allowedDomains: [String] = [],
    blockedDomains: [String] = []
  ) async -> [String: Any] {
    let cap = max(1, min(4, maxPages))
    let search = await ToolRunner.webSearch(
      query: query, limit: cap + 2, allowedDomains: allowedDomains, blockedDomains: blockedDomains)
    guard search["ok"] as? Bool == true,
      let results = search["results"] as? [[String: String]],
      !results.isEmpty
    else { return search }

    let targets = Array(results.prefix(cap))
    let sources = await withTaskGroup(of: [String: Any]?.self) { group -> [[String: Any]] in
      for item in targets {
        guard let urlStr = item["url"], let url = URL(string: urlStr) else { continue }
        group.addTask {
          let fetched = await ToolRunner.webFetch(url: url, maxChars: 4500)
          var entry: [String: Any] = [
            "title": (fetched["title"] as? String).flatMap { $0.isEmpty ? nil : $0 }
              ?? (item["title"] ?? urlStr),
            "url": urlStr,
            "snippet": item["snippet"] ?? "",
            "content": (fetched["content"] as? String) ?? "",
            "ok": fetched["ok"] as? Bool ?? false,
          ]
          if let via = fetched["via"] as? String { entry["via"] = via }
          if let dls = fetched["downloads"] as? [[String: String]], !dls.isEmpty {
            entry["downloads"] = Array(dls.prefix(10))
          }
          return entry
        }
      }
      var out = [[String: Any]]()
      for await entry in group {
        if let entry { out.append(entry) }
      }
      return out
    }
    return ["ok": true, "query": query, "sources": sources]
  }

  static func imageSearch(query: String, limit: Int = 5) async -> [String: Any] {
    let cap = max(1, min(8, limit))
    var comps = URLComponents(string: "https://commons.wikimedia.org/w/api.php")!
    comps.queryItems = [
      URLQueryItem(name: "action", value: "query"),
      URLQueryItem(name: "generator", value: "search"),
      URLQueryItem(name: "gsrsearch", value: query),
      URLQueryItem(name: "gsrnamespace", value: "6"),
      URLQueryItem(name: "gsrlimit", value: String(cap)),
      URLQueryItem(name: "prop", value: "imageinfo"),
      URLQueryItem(name: "iiprop", value: "url|extmetadata"),
      URLQueryItem(name: "iiurlwidth", value: "800"),
      URLQueryItem(name: "format", value: "json"),
    ]
    guard let url = comps.url else { return ["ok": false, "error": "Invalid query"] }
    var req = URLRequest(url: url, timeoutInterval: 12)
    req.setValue("Doodarium/0.2.0 (macOS desktop app)", forHTTPHeaderField: "User-Agent")
    do {
      let (data, _) = try await URLSession.shared.data(for: req)
      guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
        let q = json["query"] as? [String: Any],
        let pages = q["pages"] as? [String: [String: Any]]
      else {
        return ["ok": true, "query": query, "images": []]
      }
      var images = [[String: String]]()
      for (_, page) in pages {
        guard let infos = page["imageinfo"] as? [[String: Any]], let info = infos.first else {
          continue
        }
        let imgUrl = (info["thumburl"] as? String) ?? (info["url"] as? String) ?? ""
        guard imgUrl.hasPrefix("https://") else { continue }
        let title = ((page["title"] as? String) ?? "").replacingOccurrences(of: "File:", with: "")
        let meta = info["extmetadata"] as? [String: [String: Any]]
        let license = (meta?["LicenseShortName"]?["value"] as? String) ?? ""
        images.append(["title": title, "url": imgUrl, "license": license])
      }
      return ["ok": true, "query": query, "images": Array(images.prefix(cap))]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  // MARK: - Mac & Desktop Tools

  static func clipboardRead() async -> [String: Any] {
    await MainActor.run {
      let text = NSPasteboard.general.string(forType: .string) ?? ""
      return [
        "ok": true,
        "text": ToolRunner.truncateHeadTail(text, maxChars: 8000),
        "empty": text.isEmpty,
      ]
    }
  }

  static func clipboardWrite(text: String) async -> [String: Any] {
    await MainActor.run {
      let pb = NSPasteboard.general
      pb.clearContents()
      let ok = pb.setString(text, forType: .string)
      return ["ok": ok, "chars": text.count]
    }
  }

  static func listWindows() -> [String: Any] {
    let raw =
      CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    var seen = Set<String>()
    var windows = [[String: Any]]()
    for info in raw {
      guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0,
        let owner = info[kCGWindowOwnerName as String] as? String, !owner.isEmpty
      else { continue }
      let title = (info[kCGWindowName as String] as? String) ?? ""
      let key = "\(owner)|\(title)"
      if seen.insert(key).inserted {
        windows.append(["app": owner, "title": title])
        if windows.count >= 40 { break }
      }
    }
    return ["ok": true, "windows": windows]
  }

  static func macNotify(title: String, body: String) async -> [String: Any] {
    let cleanTitle = String(title.prefix(80))
    let cleanBody = String(body.prefix(240))
    if Bundle.main.bundleURL.pathExtension == "app" {
      let center = UNUserNotificationCenter.current()
      let granted = (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
      if granted {
        let content = UNMutableNotificationContent()
        content.title = cleanTitle
        content.body = cleanBody
        content.sound = .default
        let req = UNNotificationRequest(
          identifier: "dood-\(UUID().uuidString)", content: content, trigger: nil)
        do {
          try await center.add(req)
          return ["ok": true, "native": true, "title": cleanTitle, "body": cleanBody]
        } catch {}
      }
    }
    let script = """
      on run argv
        display notification (item 2 of argv) with title (item 1 of argv)
      end run
      """
    return await runAppleScript(script, args: [cleanTitle, cleanBody])
  }

  static func calendarList(days: Int = 7) async -> [String: Any] {
    let span = max(1, min(30, days))
    let script = """
      on run argv
        set spanDays to (item 1 of argv) as integer
        set startD to current date
        set endD to startD + (spanDays * days)
        set outLines to {}
        tell application "Calendar"
          repeat with cal in calendars
            set calName to name of cal
            repeat with ev in (every event of cal whose start date >= startD and start date <= endD)
              set end of outLines to calName & " | " & (summary of ev) & " | " & ((start date of ev) as string)
              if (count of outLines) >= 30 then exit repeat
            end repeat
            if (count of outLines) >= 30 then exit repeat
          end repeat
        end tell
        set AppleScript's text item delimiters to linefeed
        return outLines as string
      end run
      """
    let res = await runAppleScript(script, args: [String(span)])
    if res["ok"] as? Bool == true {
      let lines = (res["stdout"] as? String ?? "")
        .split(separator: "\n")
        .map(String.init)
        .filter { !$0.isEmpty }
      return ["ok": true, "days": span, "events": lines]
    }
    return res
  }

  static func calendarAdd(
    title: String,
    date: String,
    time: String = "09:00",
    durationMinutes: Int = 60,
    calendar: String = ""
  ) async -> [String: Any] {
    let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
    let cleanDate = date.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !cleanTitle.isEmpty, cleanDate.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil
    else {
      return ["ok": false, "error": "title and date (YYYY-MM-DD) are required"]
    }
    let cleanTime =
      time.range(of: #"^\d{2}:\d{2}$"#, options: .regularExpression) != nil ? time : "09:00"
    let dur = max(5, min(720, durationMinutes))
    let parts = cleanDate.split(separator: "-").map(String.init)
    let tParts = cleanTime.split(separator: ":").map(String.init)
    let script = """
      on run argv
        set evTitle to item 1 of argv
        set y to (item 2 of argv) as integer
        set m to (item 3 of argv) as integer
        set d to (item 4 of argv) as integer
        set hh to (item 5 of argv) as integer
        set mm to (item 6 of argv) as integer
        set durMin to (item 7 of argv) as integer
        set calWanted to item 8 of argv
        set startD to current date
        set year of startD to y
        set month of startD to m
        set day of startD to d
        set hours of startD to hh
        set minutes of startD to mm
        set seconds of startD to 0
        set endD to startD + (durMin * minutes)
        tell application "Calendar"
          if calWanted is not "" and (exists calendar calWanted) then
            set targetCal to calendar calWanted
          else
            set targetCal to first calendar
          end if
          make new event at end of events of targetCal with properties {summary:evTitle, start date:startD, end date:endD}
          return name of targetCal
        end tell
      end run
      """
    return await runAppleScript(
      script,
      args: [cleanTitle, parts[0], parts[1], parts[2], tParts[0], tParts[1], String(dur), calendar])
  }

  private static func runAppleScript(_ source: String, args: [String]) async -> [String: Any] {
    await withCheckedContinuation { cont in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        proc.arguments = ["-"] + args
        let tx = Pipe()
        let out = Pipe()
        let err = Pipe()
        proc.standardInput = tx
        proc.standardOutput = out
        proc.standardError = err

        let killer = DispatchWorkItem { if proc.isRunning { proc.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 10, execute: killer)
        defer { killer.cancel() }

        do {
          try proc.run()
          if let data = source.data(using: .utf8) {
            try tx.fileHandleForWriting.write(contentsOf: data)
          }
          try? tx.fileHandleForWriting.close()
          let outData = out.fileHandleForReading.readDataToEndOfFile()
          let errData = err.fileHandleForReading.readDataToEndOfFile()
          proc.waitUntilExit()
          let errStr = String(data: errData, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
          var outDict: [String: Any] = [
            "ok": proc.terminationStatus == 0,
            "stdout": String(data: outData, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "",
            "stderr": errStr,
          ]
          if proc.terminationStatus != 0 && (errStr.contains("-10004") || errStr.contains("-1743")) {
            outDict["error"] =
              "macOS Automation permission blocked (\(errStr)). Allow Dood in System Settings > Privacy & Security > Automation, or run 'tccutil reset AppleEvents com.infinition.Dood'."
          }
          cont.resume(returning: outDict)
        } catch {
          cont.resume(returning: ["ok": false, "error": error.localizedDescription])
        }
      }
    }
  }
}
