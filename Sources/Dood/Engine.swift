import Foundation

// A single serial channel for all WebKit views. The child never sees credentials.
final class Engine {
  private let queue = DispatchQueue(label: "com.infinition.Dood.engine")
  private var child: Process?
  private var input: FileHandle?
  private var output: FileHandle?
  private let binary: URL
  private let journal: URL

  init(
    binary: URL = Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent(
      "dood-engine"),
    journal: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[
      0
    ].appendingPathComponent("Doodarium/events.sqlite")
  ) {
    self.binary = binary
    self.journal = journal
  }

  private func launch() throws {
    if child?.isRunning == true { return }
    try FileManager.default.createDirectory(
      at: journal.deletingLastPathComponent(), withIntermediateDirectories: true)
    let proc = Process()
    let tx = Pipe()
    let rx = Pipe()
    proc.executableURL = binary
    proc.arguments = [journal.path]
    proc.environment = [:]
    proc.standardInput = tx
    proc.standardOutput = rx
    proc.standardError = FileHandle.nullDevice
    try proc.run()
    child = proc
    input = tx.fileHandleForWriting
    output = rx.fileHandleForReading
    _ = fcntl(tx.fileHandleForWriting.fileDescriptor, F_SETNOSIGPIPE, 1)
  }

  private func close() {
    try? input?.close()
    try? output?.close()
    if child?.isRunning == true { child?.terminate() }
    child = nil
    input = nil
    output = nil
  }
  func stop() { queue.sync { close() } }
  func request(_ body: [String: Any], reply: @escaping ([String: Any]) -> Void) {
    queue.async { [self] in
      do {
        var data = try JSONSerialization.data(withJSONObject: body)
        guard data.count < 24 * 1024 * 1024 else {
          reply(["error": "size"])
          return
        }
        try launch()
        guard let input, let output, let process = child else { throw CocoaError(.fileReadUnknown) }
        let timeout = DispatchWorkItem { if process.isRunning { process.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 20, execute: timeout)
        defer { timeout.cancel() }
        data.append(10)
        try input.write(contentsOf: data)
        var response = Data()
        while response.last != 10 {
          let chunk = output.availableData
          guard !chunk.isEmpty,
            response.count < 32 * 1024 * 1024
          else { throw CocoaError(.fileReadUnknown) }
          response.append(chunk)
        }
        guard let result = try JSONSerialization.jsonObject(with: response) as? [String: Any] else {
          throw CocoaError(.fileReadCorruptFile)
        }
        reply(result)
      } catch {
        close()
        reply(["error": "engine"])
      }
    }
  }
}
