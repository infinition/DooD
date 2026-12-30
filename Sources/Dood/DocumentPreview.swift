import AVKit
import PDFKit

@MainActor
final class DocumentPreview: NSObject, NSWindowDelegate {
  static let shared = DocumentPreview()
  private var active: NSWindow?

  func show(_ file: URL, locator:String) {
    let ext=file.pathExtension.lowercased()
    let content:NSView
    if ext=="pdf", locator.hasPrefix("p. "), let index=Int(locator.dropFirst(3)), index>0,
       let pdf=PDFDocument(url:file), let page=pdf.page(at:index-1) {
      let view=PDFView(frame:NSRect(x:0,y:0,width:820,height:620))
      view.document=pdf
      view.autoScales=true
      view.go(to:page)
      content=view
    } else if DocumentReader.media.contains(ext), let seconds=DocumentReader.seconds(locator),
              ["m4a","mov","mp4","wav","mp3","flac"].contains(ext) {
      let view=AVPlayerView(frame:NSRect(x:0,y:0,width:820,height:480))
      view.player=AVPlayer(url:file)
      view.player?.seek(to:CMTime(seconds:seconds,preferredTimescale:1000),toleranceBefore:.zero,toleranceAfter:.zero)
      content=view
    } else {
      NSWorkspace.shared.activateFileViewerSelecting([file])
      return
    }
    active?.close()
    let window=NSWindow(contentRect:content.frame,styleMask:[.closable,.titled,.resizable,.miniaturizable],backing:.buffered,defer:false)
    window.isReleasedWhenClosed=false
    window.delegate=self
    window.title=file.lastPathComponent+" · "+locator
    window.contentView=content
    window.center()
    window.makeKeyAndOrderFront(nil)
    active=window
  }
  func windowWillClose(_ notification: Notification) {
    (active?.contentView as? AVPlayerView)?.player=nil
    active=nil
  }
}
