import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
  var window: NSWindow!
  var webView: WKWebView!
  private var splash: NSView?
  private let stashURL = URL(string: "https://www.hpaura.su/stash")!

  func applicationDidFinishLaunching(_ notification: Notification) {
    buildMenu()
    NSApp.setActivationPolicy(.regular)

    let frame = NSRect(x: 120, y: 80, width: 1280, height: 840)
    window = NSWindow(
      contentRect: frame,
      styleMask: [.titled, .closable, .miniaturizable, .resizable],
      backing: .buffered,
      defer: false
    )
    window.title = "Аура · Склад"
    window.backgroundColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1)
    window.isReleasedWhenClosed = false
    window.tabbingMode = .disallowed
    window.minSize = NSSize(width: 720, height: 560)
    window.collectionBehavior = [.fullScreenPrimary, .managed]
    window.setFrameAutosaveName("AuraSkladMain")
    window.center()

    let config = WKWebViewConfiguration()
    config.defaultWebpagePreferences.preferredContentMode = .desktop
    config.websiteDataStore = .default()
    if #available(macOS 12.3, *) {
      config.preferences.isElementFullscreenEnabled = true
    }

    webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
    webView.autoresizingMask = [.width, .height]
    webView.navigationDelegate = self
    webView.allowsBackForwardNavigationGestures = true
    webView.allowsMagnification = true
    if #available(macOS 12.0, *) {
      webView.underPageBackgroundColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1)
    }

    window.contentView = webView
    installSplash()

    var request = URLRequest(url: stashURL)
    request.cachePolicy = .reloadIgnoringLocalCacheData
    request.timeoutInterval = 45
    webView.load(request)

    window.makeKeyAndOrderFront(nil)
    window.orderFrontRegardless()
    NSApp.activate(ignoringOtherApps: true)
    // Second nudge — Dock / LaunchServices sometimes activate before the window exists.
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
      self.window.makeKeyAndOrderFront(nil)
      self.window.orderFrontRegardless()
      NSApp.activate(ignoringOtherApps: true)
    }
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
    if !flag {
      window.makeKeyAndOrderFront(nil)
      window.orderFrontRegardless()
    }
    NSApp.activate(ignoringOtherApps: true)
    return true
  }

  private func buildMenu() {
    let main = NSMenu()
    let appMenuItem = NSMenuItem()
    main.addItem(appMenuItem)
    let appMenu = NSMenu()
    appMenu.addItem(withTitle: "Скрыть Аура · Склад", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    appMenu.addItem(NSMenuItem.separator())
    appMenu.addItem(withTitle: "Выйти", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    appMenuItem.submenu = appMenu

    let editItem = NSMenuItem()
    main.addItem(editItem)
    let edit = NSMenu(title: " Правка")
    edit.addItem(withTitle: "Вырезать", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    edit.addItem(withTitle: "Копировать", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    edit.addItem(withTitle: "Вставить", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    edit.addItem(withTitle: "Выбрать всё", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    editItem.submenu = edit

    let viewItem = NSMenuItem()
    main.addItem(viewItem)
    let view = NSMenu(title: "Вид")
    view.addItem(withTitle: "Обновить", action: #selector(reloadPage), keyEquivalent: "r")
    viewItem.submenu = view
    NSApp.mainMenu = main
  }

  @objc private func reloadPage() {
    webView.reload()
  }

  private func installSplash() {
    guard let content = window.contentView else { return }
    let splash = NSView(frame: content.bounds)
    splash.autoresizingMask = [.width, .height]
    splash.wantsLayer = true
    splash.layer?.backgroundColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1).cgColor

    let badge = NSView(frame: .zero)
    badge.wantsLayer = true
    badge.layer?.backgroundColor = NSColor(calibratedRed: 0.961, green: 0.722, blue: 0.227, alpha: 1).cgColor
    badge.layer?.cornerRadius = 28
    badge.translatesAutoresizingMaskIntoConstraints = false

    let a = NSTextField(labelWithString: "A")
    a.font = NSFont.systemFont(ofSize: 64, weight: .bold)
    a.textColor = NSColor(calibratedRed: 0.043, green: 0.043, blue: 0.043, alpha: 1)
    a.alignment = .center
    a.translatesAutoresizingMaskIntoConstraints = false

    let title = NSTextField(labelWithString: "AURA · Склад")
    title.font = NSFont.systemFont(ofSize: 18, weight: .semibold)
    title.textColor = .white
    title.alignment = .center
    title.translatesAutoresizingMaskIntoConstraints = false

    let hint = NSTextField(labelWithString: "Загрузка www.hpaura.su/stash…")
    hint.font = NSFont.systemFont(ofSize: 13, weight: .regular)
    hint.textColor = NSColor(calibratedWhite: 0.66, alpha: 1)
    hint.alignment = .center
    hint.translatesAutoresizingMaskIntoConstraints = false

    splash.addSubview(badge)
    badge.addSubview(a)
    splash.addSubview(title)
    splash.addSubview(hint)
    content.addSubview(splash)

    NSLayoutConstraint.activate([
      badge.widthAnchor.constraint(equalToConstant: 112),
      badge.heightAnchor.constraint(equalToConstant: 112),
      badge.centerXAnchor.constraint(equalTo: splash.centerXAnchor),
      badge.centerYAnchor.constraint(equalTo: splash.centerYAnchor, constant: -36),
      a.centerXAnchor.constraint(equalTo: badge.centerXAnchor),
      a.centerYAnchor.constraint(equalTo: badge.centerYAnchor, constant: -2),
      title.topAnchor.constraint(equalTo: badge.bottomAnchor, constant: 20),
      title.centerXAnchor.constraint(equalTo: splash.centerXAnchor),
      hint.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 8),
      hint.centerXAnchor.constraint(equalTo: splash.centerXAnchor),
    ])
    self.splash = splash
  }

  private func dismissSplash() {
    guard let splash else { return }
    NSAnimationContext.runAnimationGroup({ ctx in
      ctx.duration = 0.25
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
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    showFallback(error.localizedDescription)
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    showFallback(error.localizedDescription)
  }

  private func showFallback(_ message: String) {
    dismissSplash()
    let safe = message
      .replacingOccurrences(of: "&", with: "&amp;")
      .replacingOccurrences(of: "<", with: "&lt;")
      .replacingOccurrences(of: ">", with: "&gt;")
    let html = """
    <!doctype html><html lang="ru"><head><meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>Аура · Склад</title>
    <style>
      html,body{margin:0;height:100%;background:#0b0b0b;color:#f5f5f5;
        font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
      .wrap{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
        padding:32px 20px;box-sizing:border-box;text-align:center;
        background:radial-gradient(ellipse 70% 45% at 100% 0%, rgba(245,184,58,.22), transparent 55%)}
      .mark{width:88px;height:88px;border-radius:22px;background:linear-gradient(160deg,#ffcf5a,#e89a1c);
        color:#0b0b0b;font-size:48px;font-weight:700;display:flex;align-items:center;justify-content:center;margin-bottom:18px}
      h1{margin:0 0 8px;font-size:28px;letter-spacing:.16em}
      p{margin:0 0 16px;color:#a8a8a8;max-width:28rem;line-height:1.45}
      a{display:inline-block;background:#e86a17;color:#111;text-decoration:none;font-weight:650;
        border-radius:12px;padding:12px 18px;margin:4px}
    </style></head><body><div class="wrap">
      <div class="mark">A</div>
      <h1>AURA</h1>
      <p>Не удалось загрузить склад. Проверьте сеть.</p>
      <p style="font-size:12px;opacity:.7">\(safe)</p>
      <a href="https://www.hpaura.su/stash">Открыть в браузере</a>
      <a href="https://www.hpaura.su/stash/login">Страница входа</a>
    </div></body></html>
    """
    webView.loadHTMLString(html, baseURL: stashURL)
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
