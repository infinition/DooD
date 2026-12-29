import WebKit

/// One user-initiated zsh job at a time, independent of the model's tool loop.
@MainActor
final class ChatTerminal {
  private var running: Process?
  private var input: Pipe?
  private var session = ""
  private weak var client: WKWebView?
  private var timeout: Timer?

  func stop() {
    timeout?.invalidate()
    timeout = nil
    try? input?.fileHandleForWriting.close()
    input = nil
    guard let running, running.isRunning else { return }
    DispatchQueue.global(qos:.utility).async {
      if running.isRunning { ToolRunner.terminateTree(pid:running.processIdentifier) }
    }
  }

  func handle(_ command:[String:String], in view:WKWebView, bot:[String:Any]?) {
    guard let id = command["id"] else { return }
    let text = command["text"] ?? ""
    if command["op"] != "run" {
      guard id == session, client === view else { return }
      if command["op"] == "stop" { stop() }
      if command["op"] == "input", let pipe = input, text.utf8.count <= 4096 {
        DispatchQueue.global().async {
          try? pipe.fileHandleForWriting.write(contentsOf:Data((text+"\n").utf8))
        }
      }
      return
    }
    func emit(_ data:Data, _ status:Int, _ clipped:Bool = false) {
      view.callAsyncJavaScript("window.terminalOutput(id,output,status,clipped)",arguments:[
        "id":id,"output":String(decoding:data,as:UTF8.self),"status":status,"clipped":clipped
      ],in:nil,in:.page)
    }
    guard !text.contains("--insecure-storage"), running == nil, !text.isEmpty, text.utf8.count <= 32768, !text.contains("\0"),
      let bot, let cwd = bot["workspace"] as? String, cwd == command["workspace"],
      let access = ToolAccess(name:"run_shell",args:["command":text],bot:bot),
      let root = access.workspace,
      FileManager.default.isExecutableFile(atPath:"/usr/bin/sandbox-exec") else {
      emit(Data(),-2)
      return
    }
    let process = Process(), out = Pipe(), stdin = Pipe()
    process.executableURL = URL(fileURLWithPath:"/usr/bin/sandbox-exec")
    process.arguments = ["-p",ToolRunner.buildSandboxProfile(workspace:root,allowNetwork:true),
                         "/bin/zsh","-f","-c",text]
    process.currentDirectoryURL = URL(fileURLWithPath:root)
    process.environment = ["PATH":"/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
      "LANG":"en_US.UTF-8","HOME":NSHomeDirectory(),"TMPDIR":NSTemporaryDirectory(),"TERM":"dumb","NO_COLOR":"1"]
    process.standardOutput = out
    process.standardError = out
    process.standardInput = stdin
    do { try process.run() } catch { emit(Data(),-2); return }
    running = process
    input = stdin
    session = id
    client = view
    timeout = Timer.scheduledTimer(withTimeInterval:120,repeats:false) { [weak self] _ in
      Task { @MainActor in self?.stop() }
    }
    DispatchQueue.global(qos:.userInitiated).async { [weak self] in
      var data = Data(), clipped = false, last = 0.0
      while true {
        let block = out.fileHandleForReading.availableData
        if block.isEmpty { break }
        let left = 131072 - data.count
        if left <= 0 { clipped = true; continue }
        data.append(block.prefix(left))
        if block.count > left { clipped = true }
        let time = ProcessInfo.processInfo.systemUptime
        if time-last > 0.08 {
          let current = data
          DispatchQueue.main.async { emit(current,-1) }
          last = time
        }
      }
      process.waitUntilExit()
      let finalData = data, limit = clipped
      DispatchQueue.main.async { [weak self] in
        self?.timeout?.invalidate()
        self?.running = nil
        self?.input = nil
        emit(finalData,Int(process.terminationStatus),limit)
      }
    }
  }
}
