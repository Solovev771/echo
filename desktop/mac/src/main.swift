import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
  var window: NSWindow!
  var webView: WKWebView!
  private var splash: NSView?

  func applicationDidFinishLaunching(_ notification: Notification) {
    NSApp.setActivationPolicy(.regular)

    let frame = NSRect(x: 0, y: 0, width: 1280, height: 840)
    window = NSWindow(
      contentRect: frame,
      styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
      backing: .buffered,
      defer: false
    )
    window.title = "Аура · Склад"
    window.titlebarAppearsTransparent = true
    window.titleVisibility = .visible
    window.backgroundColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1)
    window.isReleasedWhenClosed = false
    window.tabbingMode = .disallowed
    window.minSize = NSSize(width: 720, height: 560)
    window.center()

    let config = WKWebViewConfiguration()
    config.preferences.isElementFullscreenEnabled = true
    config.defaultWebpagePreferences.preferredContentMode = .desktop
    config.websiteDataStore = .default()

    webView = WKWebView(frame: frame, configuration: config)
    webView.navigationDelegate = self
    webView.allowsBackForwardNavigationGestures = true
    webView.setValue(false, forKey: "drawsBackground")
    webView.underPageBackgroundColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1)

    window.contentView = webView
    installSplash()

    if let url = URL(string: "https://www.hpaura.su/stash") {
      webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 45))
    }

    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

  private func installSplash() {
    guard let content = window.contentView else { return }
    let splash = NSView(frame: content.bounds)
    splash.autoresizingMask = [.width, .height]
    splash.wantsLayer = true
    splash.layer?.backgroundColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1).cgColor

    let aura = NSTextField(labelWithString: "AURA")
    aura.font = NSFont.systemFont(ofSize: 34, weight: .semibold)
    aura.textColor = .white
    aura.alignment = .center
    aura.isBezeled = false
    aura.drawsBackground = false
    aura.sizeToFit()

    let sub = NSTextField(labelWithString: "Склад")
    sub.font = NSFont.systemFont(ofSize: 14, weight: .medium)
    sub.textColor = NSColor(calibratedRed: 0.831, green: 0.471, blue: 0.165, alpha: 1)
    sub.alignment = .center
    sub.isBezeled = false
    sub.drawsBackground = false
    sub.sizeToFit()

    let stackW = max(aura.frame.width, sub.frame.width)
    let totalH = aura.frame.height + 8 + sub.frame.height
    let originX = (content.bounds.width - stackW) / 2
    let originY = (content.bounds.height - totalH) / 2
    aura.frame.origin = NSPoint(x: originX + (stackW - aura.frame.width) / 2, y: originY + sub.frame.height + 8)
    sub.frame.origin = NSPoint(x: originX + (stackW - sub.frame.width) / 2, y: originY)
    aura.autoresizingMask = [.minXMargin, .maxXMargin, .minYMargin, .maxYMargin]
    sub.autoresizingMask = [.minXMargin, .maxXMargin, .minYMargin, .maxYMargin]

    splash.addSubview(aura)
    splash.addSubview(sub)
    content.addSubview(splash)
    self.splash = splash
  }

  private func dismissSplash() {
    guard let splash else { return }
    NSAnimationContext.runAnimationGroup({ ctx in
      ctx.duration = 0.28
      splash.animator().alphaValue = 0
    }, completionHandler: {
      splash.removeFromSuperview()
      self.splash = nil
    })
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    dismissSplash()
    if let title = webView.title, !title.isEmpty {
      window.title = title.components(separatedBy: "|").first?.trimmingCharacters(in: .whitespaces) ?? "Аура · Склад"
    }
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    showFallback(error.localizedDescription)
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    showFallback(error.localizedDescription)
  }

  private func showFallback(_ message: String) {
    dismissSplash()
    let html = """
    <!doctype html><html lang="ru"><head><meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>Аура · Склад</title>
    <style>
      html,body{margin:0;height:100%;background:#0b0b0b;color:#f5f5f5;
        font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
      .wrap{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
        padding:32px 20px;box-sizing:border-box;text-align:center;
        background:radial-gradient(ellipse 70% 45% at 100% 0%, rgba(232,106,23,.16), transparent 55%),
                   radial-gradient(ellipse 55% 40% at 0% 100%, rgba(212,120,42,.09), transparent 50%)}
      .eyebrow{letter-spacing:.28em;text-transform:uppercase;color:#d4782a;font-size:11px;margin:0 0 8px}
      h1{margin:0 0 8px;font-size:30px;font-weight:650;letter-spacing:.2em}
      p{margin:0 0 20px;color:#a8a8a8;max-width:28rem;line-height:1.45}
      a{display:inline-block;background:#e86a17;color:#111;text-decoration:none;font-weight:650;
        border-radius:12px;padding:12px 18px}
    </style></head><body><div class="wrap">
      <p class="eyebrow">HookahPlace</p>
      <h1>AURA</h1>
      <p>Не удалось загрузить склад. Проверьте сеть или откройте в браузере.</p>
      <p style="font-size:12px;opacity:.7">\(message.replacingOccurrences(of: "<", with: "&lt;"))</p>
      <a href="https://www.hpaura.su/stash">Открыть www.hpaura.su/stash</a>
    </div></body></html>
    """
    webView.loadHTMLString(html, baseURL: URL(string: "https://www.hpaura.su"))
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
