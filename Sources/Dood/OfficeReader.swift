import Foundation

// Stream selected ZIP members. Never materialize archive paths on the file system.
enum OfficeReader {
  static func output(_ executable: String, _ arguments: [String], limit: Int) throws -> Data {
    let process = Process(), pipe = Pipe()
    process.executableURL = URL(fileURLWithPath:executable)
    process.arguments = arguments
    process.standardOutput = pipe
    process.standardError = FileHandle.nullDevice
    process.standardInput = FileHandle.nullDevice
    try process.run()
    defer {
      try? pipe.fileHandleForReading.close()
      if process.isRunning { process.terminate() }
      process.waitUntilExit()
    }
    var data = Data()
    while let chunk = try pipe.fileHandleForReading.read(upToCount:65536), !chunk.isEmpty {
      try Task.checkCancellation()
      guard data.count+chunk.count <= limit else { throw IndexError.invalid }
      data.append(chunk)
    }
    process.waitUntilExit()
    guard process.terminationStatus==0 else { throw IndexError.invalid }
    return data
  }

  static func extract(_ url: URL) throws -> [Passage] {
    let ext = url.pathExtension.lowercased()
    let names = try output("/usr/bin/unzip",["-Z1",url.path],limit:1<<20)
    let entries = String(decoding:names,as:UTF8.self).split(separator:"\n").map(String.init)
    var budget = 64<<20
    func member(_ name:String) throws -> Data {
      try Task.checkCancellation()
      let data = try output("/usr/bin/unzip",["-p",url.path,name],limit:min(budget,32<<20))
      budget -= data.count
      return data
    }
    let xml = OfficeXML()
    if ext=="xlsx", entries.contains("xl/sharedStrings.xml") {
      try xml.read(member("xl/sharedStrings.xml"),strings:true)
    }
    let files = entries.filter { name in
      switch ext {
      case "xlsx": return name.range(of:#"^xl/worksheets/sheet[0-9]+\.xml$"#,options:.regularExpression) != nil
      case "pptx": return name.range(of:#"^ppt/slides/slide[0-9]+\.xml$"#,options:.regularExpression) != nil
      case "docx": return ["word/document.xml","word/footnotes.xml","word/endnotes.xml"].contains(name)
      case "zip":
        let item = URL(fileURLWithPath:name)
        return !name.hasPrefix("-") && !name.hasPrefix("/") && !name.contains("\\")
          && !name.contains(where: { "*?[]".contains($0) || $0.isNewline })
          && !name.split(separator:"/").contains(where:{ $0.first=="." || DocumentReader.ignored.contains($0.lowercased()) })
          && DocumentReader.plain.contains(item.pathExtension.lowercased()) && DocumentReader.supported(item)
      case "epub": return ["xhtml","html","htm"].contains((name as NSString).pathExtension.lowercased())
          && !name.hasPrefix("-") && !name.contains(where:{ "*?[]\\".contains($0) })
      default: return name=="content.xml"
      }
    }.sorted { $0.localizedStandardCompare($1) == .orderedAscending }
    guard files.count <= 1000 else { throw IndexError.invalid }
    var result = [Passage]()
    for name in files {
      let bytes = try member(name)
      if ext=="zip" || ext=="epub" {
        guard var raw = String(data:bytes,encoding:.utf8), !raw.contains("\0") else { continue }
        if ext=="epub" { raw = raw.replacingOccurrences(of:"<[^>]*>",with:" ",options:.regularExpression) }
        result += Passage.split(raw,at:name)
      } else {
        try xml.read(bytes)
        result += Passage.split(xml.text,at:(name as NSString).lastPathComponent)
      }
    }
    return result
  }
}

private final class OfficeXML: NSObject, XMLParserDelegate {
  var text = ""
  private var shared = [String]()
  private var buffer = ""
  private var value = ""
  private var lookup = false
  private var strings = false

  func read(_ bytes:Data, strings:Bool = false) throws {
    self.strings = strings
    text = ""
    guard !bytes.contains(0), bytes.range(of:Data("<!DOCTYPE".utf8)) == nil else {
      throw IndexError.invalid
    }
    let parser = XMLParser(data:bytes)
    parser.shouldResolveExternalEntities = false
    parser.delegate = self
    guard parser.parse() else { throw IndexError.invalid }
  }

  func parser(_ parser:XMLParser,didStartElement name:String,namespaceURI:String?,qualifiedName:String?,
              attributes attrs:[String:String]) {
    if name=="c" { lookup = attrs["t"]=="s" }
    if name=="v" { value="" }
    if name=="si" { buffer="" }
    if let title = attrs["table:name"] ?? attrs["draw:name"] { text += "\n"+title+"\n" }
  }
  func parser(_ parser:XMLParser,foundCharacters string:String) {
    if strings { buffer += string }
    else if lookup { value += string }
    else { text += string }
    if text.utf8.count > 32<<20 { parser.abortParsing() }
  }
  func parser(_ parser:XMLParser,didEndElement name:String,namespaceURI:String?,qualifiedName:String?) {
    switch name {
    case "si": shared.append(buffer)
    case "v":
      if lookup, let i = Int(value), shared.indices.contains(i) {
        guard shared[i].utf8.count + text.utf8.count <= 32<<20 else { return parser.abortParsing() }
        text += shared[i]
      }
    case "c": lookup=false; text += "\t"
    case "w:p","a:p","text:p","row","table:table-row": text += "\n"
    default: break
    }
  }
}
