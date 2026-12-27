import AppKit
import Foundation

enum ToolRunner {
  static func run(name: String, args: [String: Any]) async -> [String: Any] {
    switch name {
    case "web_search":
      let query = (args["query"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let limit = max(1, min(10, args["max_results"] as? Int ?? 5))
      guard !query.isEmpty else { return ["ok": false, "error": "Query is required"] }
      return await webSearch(query: query, limit: limit)

    case "web_fetch":
      let rawURL = (args["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let maxChars = max(500, min(12000, args["max_chars"] as? Int ?? 4500))
      guard let url = URL(string: rawURL), ["http", "https"].contains(url.scheme?.lowercased())
      else {
        return ["ok": false, "error": "Valid http/https URL is required"]
      }
      return await webFetch(url: url, maxChars: maxChars)

    case "list_files":
      let path = (args["path"] as? String ?? "~").trimmingCharacters(in: .whitespacesAndNewlines)
      return listFiles(path: path.isEmpty ? "~" : path)

    case "read_file":
      let path = (args["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let start = max(1, args["start_line"] as? Int ?? 1)
      let end = args["end_line"] as? Int
      guard !path.isEmpty else { return ["ok": false, "error": "Path is required"] }
      return readFile(path: path, startLine: start, endLine: end)

    case "search_files":
      let path = (args["path"] as? String ?? "~").trimmingCharacters(in: .whitespacesAndNewlines)
      let query = (args["query"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !query.isEmpty else { return ["ok": false, "error": "Query is required"] }
      return searchFiles(root: path.isEmpty ? "~" : path, query: query)

    case "write_file":
      let path = (args["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let content = args["content"] as? String ?? ""
      guard !path.isEmpty else { return ["ok": false, "error": "Path is required"] }
      return writeFile(path: path, content: content)

    case "run_shell":
      let command = (args["command"] as? String ?? "").trimmingCharacters(
        in: .whitespacesAndNewlines)
      let cwd = args["cwd"] as? String
      guard !command.isEmpty else { return ["ok": false, "error": "Command is required"] }
      return await runShell(command: command, cwd: cwd)

    case "open_mac":
      let target = (args["target"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !target.isEmpty else { return ["ok": false, "error": "Target is required"] }
      return await openMac(target: target)

    default:
      return ["ok": false, "error": "Unknown native tool: \(name)"]
    }
  }

  // MARK: - Web Search (DuckDuckGo HTML)

  private static func webSearch(query: String, limit: Int) async -> [String: Any] {
    var comps = URLComponents(string: "https://html.duckduckgo.com/html/")!
    comps.queryItems = [URLQueryItem(name: "q", value: query)]
    guard let url = comps.url else { return ["ok": false, "error": "Invalid search URL"] }
    var req = URLRequest(url: url)
    req.timeoutInterval = 15
    req.setValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
      forHTTPHeaderField: "User-Agent")
    req.setValue("fr-FR,fr;q=0.9,en;q=0.8", forHTTPHeaderField: "Accept-Language")
    do {
      let (data, response) = try await URLSession.shared.data(for: req)
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      let html = String(data: data, encoding: .utf8) ?? ""
      let results = parseDuckDuckGoHTML(html, limit: limit)
      if results.isEmpty {
        return await webSearchFallback(query: query, limit: limit, primaryStatus: status)
      }
      return ["ok": true, "query": query, "results": results]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func webSearchFallback(query: String, limit: Int, primaryStatus: Int) async
    -> [String: Any]
  {
    var comps = URLComponents(string: "https://api.duckduckgo.com/")!
    comps.queryItems = [
      URLQueryItem(name: "q", value: query),
      URLQueryItem(name: "format", value: "json"),
      URLQueryItem(name: "no_html", value: "1"),
    ]
    guard let url = comps.url else {
      return ["ok": false, "error": "No results (HTTP \(primaryStatus))"]
    }
    var req = URLRequest(url: url)
    req.timeoutInterval = 12
    req.setValue("Dood/0.2", forHTTPHeaderField: "User-Agent")
    do {
      let (data, _) = try await URLSession.shared.data(for: req)
      guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
        return ["ok": true, "query": query, "results": []]
      }
      var results = [[String: String]]()
      if let abstract = obj["AbstractText"] as? String, !abstract.isEmpty {
        results.append([
          "title": (obj["Heading"] as? String) ?? query,
          "url": (obj["AbstractURL"] as? String) ?? "",
          "snippet": abstract,
        ])
      }
      if let topics = obj["RelatedTopics"] as? [[String: Any]] {
        for item in topics where results.count < limit {
          if let text = item["Text"] as? String, let firstURL = item["FirstURL"] as? String {
            results.append([
              "title": String(text.prefix(80)),
              "url": firstURL,
              "snippet": text,
            ])
          }
        }
      }
      return ["ok": true, "query": query, "results": results]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  static func parseDuckDuckGoHTML(_ html: String, limit: Int) -> [[String: String]] {
    var results = [[String: String]]()
    let linkPattern = #"<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>"#
    let snipPattern = #"<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)</a>|<div[^>]+class="result__snippet"[^>]*>([\s\S]*?)</div>"#
    guard let linkRegex = try? NSRegularExpression(pattern: linkPattern, options: [.caseInsensitive]),
      let snipRegex = try? NSRegularExpression(pattern: snipPattern, options: [.caseInsensitive])
    else { return [] }

    let ns = html as NSString
    let fullRange = NSRange(location: 0, length: ns.length)
    let linkMatches = linkRegex.matches(in: html, range: fullRange)
    let snipMatches = snipRegex.matches(in: html, range: fullRange)

    for (idx, match) in linkMatches.prefix(limit).enumerated() {
      let rawHref = decodeHTML(ns.substring(with: match.range(at: 1)))
      let url = unwrapDuckDuckGoURL(rawHref)
      let title = cleanWhitespace(stripTags(decodeHTML(ns.substring(with: match.range(at: 2)))))
      var snippet = ""
      if idx < snipMatches.count {
        let sm = snipMatches[idx]
        let r1 = sm.range(at: 1)
        let r2 = sm.range(at: 2)
        let chosen = r1.location != NSNotFound ? r1 : r2
        if chosen.location != NSNotFound {
          snippet = cleanWhitespace(stripTags(decodeHTML(ns.substring(with: chosen))))
        }
      }
      if !title.isEmpty && !url.isEmpty {
        results.append(["title": title, "url": url, "snippet": snippet])
      }
    }
    return results
  }

  static func unwrapDuckDuckGoURL(_ raw: String) -> String {
    let normalized = raw.hasPrefix("//") ? "https:" + raw : raw
    guard let comps = URLComponents(string: normalized),
      let uddg = comps.queryItems?.first(where: { $0.name == "uddg" })?.value,
      !uddg.isEmpty
    else { return normalized }
    return uddg
  }

  // MARK: - Web Fetch

  private static func webFetch(url: URL, maxChars: Int) async -> [String: Any] {
    var req = URLRequest(url: url)
    req.timeoutInterval = 18
    req.setValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
      forHTTPHeaderField: "User-Agent")
    do {
      let (data, response) = try await URLSession.shared.data(for: req)
      let http = response as? HTTPURLResponse
      let status = http?.statusCode ?? 0
      let mime = (http?.mimeType ?? "text/plain").lowercased()
      let raw = String(data: data.prefix(400_000), encoding: .utf8)
        ?? String(data: data.prefix(400_000), encoding: .isoLatin1)
        ?? ""
      let isHTML = mime.contains("html") || raw.localizedCaseInsensitiveContains("<html")
      let title = isHTML ? extractTitle(raw) : ""
      let text = isHTML ? htmlToReadableText(raw) : raw
      let truncated = text.count > maxChars
      let body = truncated ? String(text.prefix(maxChars)) + "\n...[truncated]" : text
      return [
        "ok": status >= 200 && status < 400,
        "status": status,
        "url": http?.url?.absoluteString ?? url.absoluteString,
        "title": title,
        "truncated": truncated,
        "content": body,
      ]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  static func htmlToReadableText(_ html: String) -> String {
    var text = html
    for tag in ["script", "style", "noscript", "svg", "nav", "footer"] {
      if let re = try? NSRegularExpression(
        pattern: "<\(tag)\\b[^>]*>[\\s\\S]*?</\(tag)>", options: [.caseInsensitive])
      {
        text = re.stringByReplacingMatches(
          in: text, range: NSRange(location: 0, length: (text as NSString).length),
          withTemplate: " ")
      }
    }
    if let br = try? NSRegularExpression(
      pattern: "</?(?:p|div|br|li|tr|h[1-6]|section|article|blockquote)[^>]*>",
      options: [.caseInsensitive])
    {
      text = br.stringByReplacingMatches(
        in: text, range: NSRange(location: 0, length: (text as NSString).length),
        withTemplate: "\n")
    }
    text = decodeHTML(stripTags(text))
    let lines = text.components(separatedBy: .newlines)
      .map { cleanWhitespace($0) }
      .filter { !$0.isEmpty }
    return lines.joined(separator: "\n")
  }

  private static func extractTitle(_ html: String) -> String {
    guard let re = try? NSRegularExpression(
      pattern: "<title[^>]*>([\\s\\S]*?)</title>", options: [.caseInsensitive]),
      let match = re.firstMatch(in: html, range: NSRange(location: 0, length: (html as NSString).length))
    else { return "" }
    return cleanWhitespace(decodeHTML((html as NSString).substring(with: match.range(at: 1))))
  }

  private static func stripTags(_ s: String) -> String {
    guard let re = try? NSRegularExpression(pattern: "<[^>]+>") else { return s }
    return re.stringByReplacingMatches(
      in: s, range: NSRange(location: 0, length: (s as NSString).length), withTemplate: "")
  }

  private static func decodeHTML(_ s: String) -> String {
    var out = s
      .replacingOccurrences(of: "&amp;", with: "&")
      .replacingOccurrences(of: "&lt;", with: "<")
      .replacingOccurrences(of: "&gt;", with: ">")
      .replacingOccurrences(of: "&quot;", with: "\"")
      .replacingOccurrences(of: "&#39;", with: "'")
      .replacingOccurrences(of: "&apos;", with: "'")
      .replacingOccurrences(of: "&nbsp;", with: " ")
    if let re = try? NSRegularExpression(pattern: "&#(\\d+);") {
      let matches = re.matches(in: out, range: NSRange(location: 0, length: (out as NSString).length))
      for m in matches.reversed() {
        let numStr = (out as NSString).substring(with: m.range(at: 1))
        if let code = UInt32(numStr), let scalar = UnicodeScalar(code) {
          out = (out as NSString).replacingCharacters(in: m.range, with: String(scalar))
        }
      }
    }
    return out
  }

  private static func cleanWhitespace(_ s: String) -> String {
    s.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
  }

  // MARK: - Local Files & Computer Actions

  private static func expand(_ path: String) -> String {
    (path as NSString).expandingTildeInPath
  }

  private static func listFiles(path: String) -> [String: Any] {
    let full = expand(path)
    let fm = FileManager.default
    var isDir: ObjCBool = false
    guard fm.fileExists(atPath: full, isDirectory: &isDir) else {
      return ["ok": false, "error": "Path not found: \(full)"]
    }
    guard isDir.boolValue else {
      let attrs = try? fm.attributesOfItem(atPath: full)
      let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
      return ["ok": true, "path": full, "entries": [["name": (full as NSString).lastPathComponent, "type": "file", "size": size]]]
    }
    do {
      let names = try fm.contentsOfDirectory(atPath: full).sorted().prefix(120)
      let entries: [[String: Any]] = names.map { name in
        let child = (full as NSString).appendingPathComponent(name)
        var d: ObjCBool = false
        fm.fileExists(atPath: child, isDirectory: &d)
        let attrs = try? fm.attributesOfItem(atPath: child)
        let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
        return ["name": name, "type": d.boolValue ? "dir" : "file", "size": size]
      }
      return ["ok": true, "path": full, "entries": entries]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func readFile(path: String, startLine: Int, endLine: Int?) -> [String: Any] {
    let full = expand(path)
    guard FileManager.default.fileExists(atPath: full) else {
      return ["ok": false, "error": "File not found: \(full)"]
    }
    do {
      let data = try Data(contentsOf: URL(fileURLWithPath: full))
      guard let text = String(data: data.prefix(200_000), encoding: .utf8) else {
        return ["ok": false, "error": "File is binary or non-UTF8 (\(data.count) bytes)"]
      }
      let lines = text.components(separatedBy: .newlines)
      let from = max(1, min(startLine, max(1, lines.count)))
      let to = min(lines.count, endLine ?? min(lines.count, from + 199))
      let slice = lines[(from - 1)..<to].enumerated().map { "\(from + $0.offset): \($0.element)" }
        .joined(separator: "\n")
      return [
        "ok": true,
        "path": full,
        "totalLines": lines.count,
        "startLine": from,
        "endLine": to,
        "content": String(slice.prefix(14_000)),
      ]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func searchFiles(root: String, query: String) -> [String: Any] {
    let full = expand(root)
    let fm = FileManager.default
    guard let enumerator = fm.enumerator(
      at: URL(fileURLWithPath: full),
      includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey],
      options: [.skipsHiddenFiles, .skipsPackageDescendants])
    else {
      return ["ok": false, "error": "Cannot access path: \(full)"]
    }
    let skipDirs: Set<String> = ["node_modules", ".build", ".git", "target", "dist", ".venv"]
    var hits = [[String: Any]]()
    var scanned = 0
    while let url = enumerator.nextObject() as? URL {
      if skipDirs.contains(url.lastPathComponent) {
        enumerator.skipDescendants()
        continue
      }
      scanned += 1
      if scanned > 2500 || hits.count >= 25 { break }
      let pathStr = url.path
      if url.lastPathComponent.localizedCaseInsensitiveContains(query) {
        hits.append(["path": pathStr, "match": "filename"])
        continue
      }
      let vals = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
      guard vals?.isRegularFile == true, (vals?.fileSize ?? 0) < 120_000 else { continue }
      if let content = try? String(contentsOf: url, encoding: .utf8),
        let range = content.range(of: query, options: .caseInsensitive)
      {
        let lineNum = content[..<range.lowerBound].filter { $0 == "\n" }.count + 1
        let lineStart = content[..<range.lowerBound].lastIndex(of: "\n").map { content.index(after: $0) }
          ?? content.startIndex
        let lineEnd = content[range.upperBound...].firstIndex(of: "\n") ?? content.endIndex
        let excerpt = String(content[lineStart..<lineEnd].prefix(160))
        hits.append(["path": pathStr, "line": lineNum, "excerpt": excerpt])
      }
    }
    return ["ok": true, "root": full, "query": query, "hits": hits]
  }

  private static func writeFile(path: String, content: String) -> [String: Any] {
    let full = expand(path)
    let url = URL(fileURLWithPath: full)
    do {
      try FileManager.default.createDirectory(
        at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      try content.write(to: url, atomically: true, encoding: .utf8)
      return ["ok": true, "path": full, "bytes": content.utf8.count]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  private static func runShell(command: String, cwd: String?) async -> [String: Any] {
    await withCheckedContinuation { continuation in
      DispatchQueue.global(qos: .userInitiated).async {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/bin/zsh")
        proc.arguments = ["-lc", command]
        if let cwd, !cwd.isEmpty {
          let dir = expand(cwd)
          if FileManager.default.fileExists(atPath: dir) {
            proc.currentDirectoryURL = URL(fileURLWithPath: dir)
          }
        }
        let outPipe = Pipe()
        let errPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = errPipe

        var timedOut = false
        let timer = DispatchSource.makeTimerSource(queue: DispatchQueue.global(qos: .utility))
        timer.schedule(deadline: .now() + 30)
        timer.setEventHandler {
          if proc.isRunning {
            timedOut = true
            proc.terminate()
          }
        }
        timer.resume()

        do {
          try proc.run()
          let outData = outPipe.fileHandleForReading.readDataToEndOfFile()
          let errData = errPipe.fileHandleForReading.readDataToEndOfFile()
          proc.waitUntilExit()
          timer.cancel()
          let stdout = String(data: outData.prefix(24_000), encoding: .utf8) ?? ""
          let stderr = String(data: errData.prefix(8_000), encoding: .utf8) ?? ""
          continuation.resume(returning: [
            "ok": !timedOut && proc.terminationStatus == 0,
            "exitCode": Int(proc.terminationStatus),
            "timedOut": timedOut,
            "stdout": String(stdout.prefix(10_000)),
            "stderr": String(stderr.prefix(4_000)),
          ])
        } catch {
          timer.cancel()
          continuation.resume(returning: ["ok": false, "error": error.localizedDescription])
        }
      }
    }
  }

  private static func openMac(target: String) async -> [String: Any] {
    await MainActor.run {
      if let url = URL(string: target), ["http", "https", "mailto"].contains(url.scheme?.lowercased())
      {
        let ok = NSWorkspace.shared.open(url)
        return ["ok": ok, "target": url.absoluteString]
      }
      let expanded = expand(target)
      if FileManager.default.fileExists(atPath: expanded) {
        let ok = NSWorkspace.shared.open(URL(fileURLWithPath: expanded))
        return ["ok": ok, "target": expanded]
      }
      if let appURL = NSWorkspace.shared.urlForApplication(withBundleIdentifier: target)
        ?? URL(fileURLWithPath: "/Applications/\(target).app") as URL?,
        FileManager.default.fileExists(atPath: appURL.path)
      {
        let ok = NSWorkspace.shared.open(appURL)
        return ["ok": ok, "target": appURL.path]
      }
      return ["ok": false, "error": "Could not open target: \(target)"]
    }
  }
}
