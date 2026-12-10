// Reads the contrast of every piece of text from the page as drawn, so pictures and gradients behind words count.
// One command a line: look light|dark WIDTH URL. Each answers with one line of JSON: what can't be read easily.
import AppKit
import WebKit

final class Look: NSObject, WKNavigationDelegate {
    let view: WKWebView
    var busy = false
    override init() {
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
        view = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 900), configuration: c); super.init(); view.navigationDelegate = self
    }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { busy = false }
    func wait(_ s: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: s)) }
    func js(_ s: String) -> String { var out: String?; view.evaluateJavaScript(s) { v, e in out = (v as? String) ?? "error \(String(describing: e))" }; while out == nil { wait(0.002) }; return out! }
    // Open everything, stop everything moving, list the words, then take the words away.
    let gather = """
    (() => { const s = document.styleSheets[0], clean = (t) => t.replace(/\\s+/g, ' ').trim();
    s.insertRule('*, *::before, *::after { animation: none !important; transition: none !important }', s.cssRules.length);
    document.querySelectorAll('details').forEach((d) => d.open = true);
    const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), add = (e, rects, text) => {
      const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.clipPath === 'inset(50%)') return; let o = 1; for (let p = e; p; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity);
      const on = e.closest('a, button, summary, select, input, label'), size = parseFloat(c.fontSize);
      out.push({ text: text.slice(0, 60), tag: (on ? on.tagName.toLowerCase() : 'text') + (on?.className && typeof on.className === 'string' ? '.' + on.className : ''), colour: e.closest('svg') ? c.fill : c.color, opacity: o, large: size >= 24 || (size >= 18.66 && +c.fontWeight >= 700), rects });
    };
    while (walk.nextNode()) { const n = walk.currentNode, e = n.parentElement, t = clean(n.data); if (!t || e.closest('script, option, title, desc, .skip, .vh')) continue;
      const r = document.createRange(); r.selectNodeContents(n); const rects = [...r.getClientRects()].filter((b) => b.width > 3 && b.height > 3).map((b) => [b.x + scrollX, b.y + scrollY, b.width, b.height]); if (rects.length) add(e, rects, t); }
    document.querySelectorAll('select, input:not([type=radio], [type=checkbox], [type=hidden])').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width) add(e, [[b.x + 8, b.y + 6, b.width - 40, b.height - 12]], e.name); });
    s.insertRule('*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important }', s.cssRules.length);
    s.insertRule('svg text, svg tspan { fill: transparent !important; stroke: transparent !important }', s.cssRules.length);
    return JSON.stringify({ height: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth, out }); })()
    """
    func light(_ c: [Double]) -> Double { let l = c.map { v -> Double in v <= 0.03928 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
    func look(_ mode: String, _ width: Double, _ url: String) {
        view.appearance = NSAppearance(named: mode == "dark" ? .darkAqua : .aqua); view.setFrameSize(NSSize(width: width, height: 900))
        busy = true; view.load(URLRequest(url: URL(string: url)!)); let end = Date(timeIntervalSinceNow: 10); while busy && Date() < end { wait(0.005) }; wait(0.05)
        // The right height first, so nothing moves between listing the words and taking the picture.
        _ = js("document.querySelectorAll('details').forEach((d) => d.open = true); ''"); let tall = Double(js("String(document.documentElement.scrollHeight)")) ?? 900; view.setFrameSize(NSSize(width: width, height: tall)); wait(0.12)
        guard let page = try? JSONSerialization.jsonObject(with: js(gather).data(using: .utf8)!) as? [String: Any], let words = page["out"] as? [[String: Any]] else { print("{\"error\":\"couldn't read \(url)\"}"); fflush(stdout); return }
        wait(0.12)
        let c = WKSnapshotConfiguration(); c.rect = CGRect(x: 0, y: 0, width: width, height: tall); c.snapshotWidth = NSNumber(value: width); var image: NSImage?, done = false
        view.takeSnapshot(with: c) { i, _ in image = i; done = true }; while !done { wait(0.002) }
        guard let cg = image?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("{\"error\":\"no picture of \(url)\"}"); fflush(stdout); return }
        let w = cg.width, h = cg.height, scale = Double(w) / width; var px = [UInt8](repeating: 0, count: w * h * 4)
        CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        var bad: [[String: Any]] = [], least = 99.0
        for t in words {
            let n = (t["colour"] as! String).split { !"0123456789.".contains($0) }.compactMap { Double($0) }; guard n.count >= 3 else { continue }
            let a = (n.count > 3 ? n[3] : 1) * (t["opacity"] as! Double), need = (t["large"] as! Bool) ? 3.0 : 4.5; var ratios: [Double] = []
            for r in t["rects"] as! [[Double]] { for y in stride(from: r[1] + 2, to: r[1] + r[3] - 2, by: 2) { for x in stride(from: r[0] + 1, to: r[0] + r[2] - 1, by: 2) {
                let i = (Int(y * scale) * w + Int(x * scale)) * 4; guard x >= 0, y >= 0, Int(x * scale) < w, i + 2 < px.count else { continue }
                let b = [0, 1, 2].map { Double(px[i + $0]) / 255 }, f = [0, 1, 2].map { n[$0] / 255 * a + b[$0] * (1 - a) }, p = light(b), q = light(f); ratios.append((max(p, q) + 0.05) / (min(p, q) + 0.05)) } } }
            guard !ratios.isEmpty else { continue }
            // A stray line in the paper is fine. A tenth of the space behind the words isn't.
            ratios.sort(); let low = ratios[ratios.count / 10]; least = min(least, low)
            if low < need { bad.append(["text": t["text"]!, "tag": t["tag"]!, "colour": t["colour"]!, "ratio": (low * 10).rounded() / 10, "need": need]) }
        }
        let d = try! JSONSerialization.data(withJSONObject: ["checked": words.count, "least": least, "bad": bad, "wide": (page["wide"] as! Double) > width + 1]); print(String(data: d, encoding: .utf8)!); fflush(stdout)
    }
    func run() { while let line = readLine() { let p = line.split(separator: " ", maxSplits: 3).map(String.init); look(p[1], Double(p[2])!, p[3]) } }
}
NSApplication.shared.setActivationPolicy(.prohibited)
Look().run()
