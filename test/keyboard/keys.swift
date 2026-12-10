// A real web view, in a window nobody sees, driven by real key presses. No mouse. One command a line:
//   load URL    tab    key return|space|down|up    type TEXT    page
// Each answers with one line of JSON: where we are, what has the focus, and (for "page") the HTML.
import AppKit
import WebKit

final class Hidden: NSWindow { override var isKeyWindow: Bool { true }; override var isMainWindow: Bool { true }; override var canBecomeKey: Bool { true } }

final class Keys: NSObject, WKNavigationDelegate {
    let window = Hidden(contentRect: NSRect(x: -4000, y: -4000, width: 900, height: 1000), styleMask: [.borderless], backing: .buffered, defer: false)
    let view: WKWebView
    var loads = 0, busy = false
    override init() {
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.preferences.tabFocusesLinks = true
        view = WKWebView(frame: NSRect(x: 0, y: 0, width: 900, height: 1000), configuration: c)
        super.init(); view.navigationDelegate = self; window.contentView = view; window.orderBack(nil); window.makeFirstResponder(view)
    }
    func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { busy = true }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { busy = false; loads += 1 }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { busy = false }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { busy = false }
    func wait(_ s: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: s)) }
    func settle() { let end = Date(timeIntervalSinceNow: 10); wait(0.12); while busy && Date() < end { wait(0.01) }; wait(0.03) }
    func press(_ chars: String, _ code: UInt16) {
        for kind in [NSEvent.EventType.keyDown, .keyUp] {
            let e = NSEvent.keyEvent(with: kind, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil, characters: chars, charactersIgnoringModifiers: chars, isARepeat: false, keyCode: code)!
            window.sendEvent(e)
        }
    }
    func look(_ html: Bool) {
        let js = """
        (() => { const e = document.activeElement, r = e.getBoundingClientRect(), s = getComputedStyle(e);
        return JSON.stringify({ url: location.pathname + location.search, loads: \(loads), tag: e.tagName, href: e.getAttribute('href'), name: e.getAttribute('name'), type: e.getAttribute('type'), value: e.value ?? null, checked: !!e.checked, form: e.form ? [...document.forms].indexOf(e.form) : null,
          text: (e.tagName === 'SELECT' ? e.selectedOptions[0]?.text : e.textContent).replace(/\\s+/g, ' ').trim().slice(0, 200), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, visible: r.width > 0 && r.height > 0\(html ? ", html: document.documentElement.outerHTML" : "") }); })()
        """
        var done = false
        view.evaluateJavaScript(js) { v, e in print((v as? String) ?? "{\"error\":\"\(e.map { "\($0.localizedDescription)" } ?? "nothing")\"}"); fflush(stdout); done = true }
        while !done { wait(0.002) }
    }
    func run() {
        while let line = readLine() {
            let p = line.split(separator: " ", maxSplits: 1).map(String.init), rest = p.count > 1 ? p[1] : ""
            switch p.first ?? "" {
            case "load": view.load(URLRequest(url: URL(string: rest)!)); busy = true; settle(); look(false)
            case "tab": press("\t", 48); wait(0.012); look(false)
            case "key": switch rest { case "return": press("\r", 36); settle(); case "space": press(" ", 49); settle(); case "up": press("\u{F700}", 126); wait(0.03); default: press("\u{F701}", 125); wait(0.03) }; look(false)
            case "type": for ch in rest { press(String(ch), 0); wait(0.004) }; wait(0.03); look(false)
            case "page": look(true)
            default: print("{\"error\":\"what?\"}"); fflush(stdout)
            }
        }
    }
}
NSApplication.shared.setActivationPolicy(.prohibited)
NSApplication.shared.finishLaunching()
Keys().run()
