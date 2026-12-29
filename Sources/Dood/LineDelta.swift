import Foundation

struct LineDelta: Equatable {
  let added: Int
  let removed: Int

  static func count(_ before: Data?, _ after: Data) -> Self? {
    let old = before ?? Data()
    if old.contains(0) || after.contains(0) { return nil }
    func lines(_ data: Data) -> [Data.SubSequence] {
      var index = data.startIndex
      var result: [Data.SubSequence] = []
      while index < data.endIndex {
        let next = data[index...].firstIndex(of:10).map { $0+1 } ?? data.endIndex
        result.append(data[index..<next])
        index = next
      }
      return result
    }
    if old == after { return Self(added:0, removed:0) }
    if old.isEmpty || after.isEmpty {
      func total(_ data:Data) -> Int {
        data.reduce(0) { $0 + ($1 == 10 ? 1 : 0) } + (!data.isEmpty && data.last != 10 ? 1 : 0)
      }
      return Self(added:total(after),removed:total(old))
    }
    if max(old.count,after.count) > 2_000_000 { return large(old,after) }
    var a = lines(old)[...], b = lines(after)[...]
    while let first = a.first, first == b.first { a.removeFirst(); b.removeFirst() }
    while let last = a.last, last == b.last { a.removeLast(); b.removeLast() }
    if a.isEmpty || b.isEmpty { return Self(added:b.count,removed:a.count) }
    if a.count + b.count > 1800 { return large(old,after) }
    let changes = b.difference(from:a)
    return Self(added:changes.insertions.count,removed:changes.removals.count)
  }

  private static func large(_ old:Data,_ after:Data) -> Self? {
    // Bound Swift's diff work on large rewrites. No workspace or repository is read.
    let fm = FileManager.default
    let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    do {
      try fm.createDirectory(at:dir,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
      defer { try? fm.removeItem(at:dir) }
      try old.write(to:dir.appendingPathComponent("a"))
      try after.write(to:dir.appendingPathComponent("b"))
      let p = Process(), pipe = Pipe()
      p.currentDirectoryURL = dir
      p.executableURL = URL(fileURLWithPath:"/usr/bin/git")
      p.environment = ["GIT_CONFIG_GLOBAL":"/dev/null","GIT_CONFIG_NOSYSTEM":"1"]
      p.arguments = ["diff","--no-index","--numstat","--no-ext-diff","--no-textconv","a","b"]
      p.standardOutput = pipe
      p.standardError = FileHandle.nullDevice
      try p.run()
      let row = String(decoding:pipe.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self).split(separator:"\t")
      p.waitUntilExit()
      guard row.count >= 2,let plus = Int(row[0]),let minus = Int(row[1]) else { return nil }
      return Self(added:plus,removed:minus)
    } catch { return nil }
  }
}
