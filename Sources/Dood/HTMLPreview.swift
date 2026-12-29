import WebKit

/// An isolated sheet with no studio bridge, network access or file access.
@MainActor
final class HTMLPreview: NSObject, WKNavigationDelegate, NSWindowDelegate {
  private var panel: NSPanel?
  private var initial: WKNavigation?

  func show(_ html:String, on host:NSWindow, title:String) {
    guard panel == nil, host.attachedSheet == nil else { return }
    let rect = NSRect(x:0,y:0,width:min(1080,host.frame.width * 0.92),height:min(820,host.frame.height * 0.85))
    let sheet = NSPanel(contentRect:rect,styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
    sheet.title = title
    sheet.delegate = self
    sheet.isReleasedWhenClosed = false
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    config.defaultWebpagePreferences.allowsContentJavaScript = false
    let preview = WKWebView(frame:rect,configuration:config)
    preview.navigationDelegate = self
    sheet.contentView = preview
    panel = sheet
    host.beginSheet(sheet) { [weak self] _ in
      self?.panel = nil
      self?.initial = nil
    }
    let policy = """
    <!doctype html><meta charset="UTF-8"><meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src 'none'; form-action 'none'; base-uri 'none'">
    """
    initial = preview.loadHTMLString(policy + html,baseURL:nil)
  }
  func windowShouldClose(_ sender:NSWindow) -> Bool {
    sender.sheetParent?.endSheet(sender)
    return false
  }
  func webView(_ view:WKWebView,decidePolicyFor action:WKNavigationAction,
    decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
    let allow = initial != nil && action.targetFrame?.isMainFrame == true &&
      action.request.url?.absoluteString == "about:blank"
    initial = nil
    decisionHandler(allow ? .allow : .cancel)
  }
}
