import Foundation

// Keep the large conversation dictionary out of scene traffic. On disk, retain the
// existing single JSON object so reads and writes stay atomic across app upgrades.
struct StudioSnapshot {
  private(set) var scene = ""
  private(set) var threads = "{}"

  init() {}

  init(json: String) throws {
    guard !json.isEmpty else { return }
    guard var object = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]
    else { throw CocoaError(.fileReadCorruptFile) }
    if let history = object.removeValue(forKey: "threads") {
      guard history is [String: Any] else { throw CocoaError(.fileReadCorruptFile) }
      threads = String(decoding: try JSONSerialization.data(withJSONObject: history), as: UTF8.self)
    }
    scene = String(decoding: try JSONSerialization.data(withJSONObject: object), as: UTF8.self)
  }

  mutating func update(scene: String, threads: String?) -> Bool {
    guard scene.first == "{", scene.last == "}", scene.count > 2,
      let object = try? JSONSerialization.jsonObject(with: Data(scene.utf8)) as? [String: Any],
      object["bots"] is [[String: Any]], object["threads"] == nil else { return false }
    if let threads {
      guard threads.first == "{", threads.last == "}" else { return false }
      if scene == self.scene && threads.utf8.elementsEqual(self.threads.utf8) { return false }
      self.threads = threads
    } else if scene == self.scene { return false }
    self.scene = scene
    return true
  }

  var json: String {
    guard !scene.isEmpty else { return "" }
    if scene == "{}" { return "{\"threads\":" + threads + "}" }
    return String(scene.dropLast()) + ",\"threads\":" + threads + "}"
  }
}
