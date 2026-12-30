import Foundation
import PDFKit
import Vision

enum DocumentReader {
  static let media: Set<String> = ["mp3", "mp4", "m4a", "mov", "wav", "flac", "mkv", "webm"]
  static let plain: Set<String> = [
    "txt", "md", "mdx", "csv", "tsv", "log", "json", "xml", "html", "htm", "rst", "tex", "swift",
    "py", "js", "ts", "rs", "vtt", "srt",
  ]
  static let office: Set<String> = ["docx", "xlsx", "pptx", "odt", "rtf", "ods", "odp", "epub", "zip"]
  static let images: Set<String> = ["jpeg", "jpg", "png", "webp", "heic", "tiff", "bmp"]
  static let formats = plain.union(office).union(images).union(media).union(["pdf"])
  static let ignored: Set<String> = [
    "node_modules", "vendor", "__pycache__", "deriveddata", "target", "build", "dist", ".git",
    "library", "keychains", "doodarium-index",
  ]
  static func supported(_ url: URL) -> Bool {
    let name = url.lastPathComponent.lowercased()
    return !name.hasPrefix(".")
      && !["credentials", "secret", "password", "id_rsa", "token.json", "private_key"].contains(
        where: { name.contains($0) })
      && formats.contains(url.pathExtension.lowercased())
  }
  static func extract(_ url: URL, model: URL?) async -> [Passage] {
    guard supported(url), let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize
    else { return [] }
    let ext = url.pathExtension.lowercased()
    if media.contains(ext) {
      let side = url.deletingPathExtension()
      for type in ["srt", "vtt"] where DocumentIndex.stamp(side.appendingPathExtension(type)) != nil
      { return [] }
      guard let model else { return [] }
      return (try? await transcribe(url, model: model, start: 0, split:false)) ?? []
    }
    if ext == "pdf" {
      guard let pdf = PDFDocument(url: url), !pdf.isLocked else { return [] }
      var out = [Passage]()
      for i in 0..<pdf.pageCount {
        if Task.isCancelled { return [] }
        autoreleasepool {
          guard let page = pdf.page(at: i) else { return }
          var text = page.string?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
          if text.isEmpty {
            let thumb = page.thumbnail(of: NSSize(width: 1400, height: 1800), for: .mediaBox)
            if let image = thumb.cgImage(forProposedRect: nil, context: nil, hints: nil) {
              let request = VNRecognizeTextRequest()
              request.recognitionLanguages = ["fr-FR", "en-US"]
              try? VNImageRequestHandler(cgImage: image).perform([request])
              text =
                request.results?.compactMap { $0.topCandidates(1).first?.string }.joined(
                  separator: "\n") ?? ""
            }
          }
          out += Passage.split(text, at: "p. \(i+1)")
        }
      }
      return out
    }
    guard size <= 32 * 1024 * 1024 else { return [] }
    if office.contains(ext) && ext != "rtf" { return (try? OfficeReader.extract(url)) ?? [] }
    if images.contains(ext) || ext=="rtf" {
      let result = await ExtendedTools.readExtract(path: url.path, maxChars: 24000)
      return Passage.split(result["content"] as? String ?? "", at: "")
    }
    guard var text = try? String(contentsOf: url, encoding: .utf8), !text.contains("\0") else {
      return []
    }
    if ["srt", "vtt"].contains(ext) { return captions(text) }
    if ["htm", "html"].contains(ext) {
      text = text.replacingOccurrences(of: "<[^>]*>", with: " ", options: .regularExpression)
    }
    return Passage.split(text, at: "").enumerated().map {
      Passage(locator: "\u{00A7}\($0.offset+1)", text: $0.element.text)
    }
  }
  static func captions(_ raw: String) -> [Passage] {
    let lines = raw.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
    var stamp = ""
    var words = [String]()
    var result = [Passage]()
    func flush() {
      if !stamp.isEmpty { result += Passage.split(words.joined(separator: " "), at: stamp) }
      words = []
    }
    for line in lines {
      if let range = line.range(of: "-->") {
        if words.joined().count >= 360 || stamp.isEmpty {
          flush()
          stamp = String(line[..<range.lowerBound].trimmingCharacters(in: .whitespaces).prefix(16))
        }
      } else if !line.isEmpty && Int(line) == nil && !stamp.isEmpty {
        words.append(line)
      }
    }
    flush()
    return result
  }
  static func seconds(_ locator:String) -> Double? {
    let fields = locator.replacingOccurrences(of:",",with:".").split(separator:":")
    guard (2...3).contains(fields.count) else { return nil }
    var value = 0.0
    for field in fields {
      guard let number=Double(field), number>=0, number<100000 else { return nil }
      value=value*60+number
    }
    return value
  }
  static func duration(_ file:URL) async throws -> Int {
    guard let probe=["/opt/homebrew/bin/ffprobe","/usr/local/bin/ffprobe"].first(where:FileManager.default.isExecutableFile)
    else { throw IndexError.invalid }
    let raw = try OfficeReader.output(probe,["-v","error","-protocol_whitelist","file,pipe","-show_entries","format=duration",
      "-of","default=nw=1:nk=1",file.path],limit:200)
    guard let n=Double(String(decoding:raw,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)),
      n>0, n<86400*30 else { throw IndexError.invalid }
    return Int(ceil(n/300))
  }
  static func transcribe(_ file: URL, model: URL, start:Int, split:Bool=true) async throws -> [Passage] {
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    do {
      try fm.createDirectory(
        at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
      defer { try? fm.removeItem(at: dir) }
      let out = dir.appendingPathComponent("audio").path
      for (tool, args) in [
        (
          "ffmpeg",
          [
            "-nostdin", "-protocol_whitelist", "file,pipe", "-ss", String(start), "-i", file.path,
            "-t", split ? "300" : "2592000", "-vn", "-ac", "1",
            "-ar", "16000", out + ".wav",
          ]
        ),
        ("whisper-cli", ["-m", model.path, "-f", out + ".wav", "-l", "auto", "-osrt", "-of", out]),
      ] {
        guard !Task.isCancelled,
          let exe = ["/opt/homebrew/bin/", "/usr/local/bin/"].map({ $0 + tool }).first(where: {
            fm.isExecutableFile(atPath: $0)
          })
        else { throw IndexError.invalid }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: exe)
        p.arguments = args
        p.standardError = FileHandle.nullDevice
        p.standardOutput = FileHandle.nullDevice
        try p.run()
        await withTaskCancellationHandler(operation: { p.waitUntilExit() },
          onCancel: { if p.isRunning { p.terminate() } })
        guard p.terminationStatus == 0 else { throw IndexError.invalid }
      }
      return captions(try String(contentsOfFile: out + ".srt", encoding: .utf8)).map { p in
        let ms = start*1000 + Int(((seconds(p.locator) ?? 0)*1000).rounded())
        let stamp = String(format:"%02d:%02d:%02d,%03d",ms/3600000,ms/60000%60,ms/1000%60,ms%1000)
        return Passage(locator:stamp,text:p.text)
      }
    } catch { throw error }
  }
}
