// From the front page to a certificate with nothing but a keyboard: Tab, Return, Space, the arrows and typing.
// Run with: bun run keyboard. It needs a Mac with the Swift compiler, and it's only a check, so nothing else depends on it.
// The careful driver from the other tests does the thinking. This gives it a real web view instead of the pretend browser.

import { tmpdir } from "node:os";
import { town, type Town } from "../../src/town";
import { Driver } from "../drivers";
import { WayDriver } from "../way-driver";
import { site, textOf, Visitor } from "../visitor";

interface Focus { url: string; loads: number; tag: string; href: string | null; name: string | null; type: string | null; value: string | null; checked: boolean; form: number | null; text: string; ring: boolean; visible: boolean; html?: string; error?: string }
const squash = (s: string) => s.replace(/\s+/g, "");

class Keyboard extends Visitor {
  presses = 0; stops = 0; unseen = new Set<string>(); private lines: AsyncGenerator<string>;
  constructor(readonly tool: { stdin: { write(s: string): unknown; flush(): unknown }; stdout: ReadableStream<Uint8Array> }, origin: string) { super(async () => { throw new Error("Only the keyboard, please"); }, origin); this.lines = split(tool.stdout); }
  async tell(line: string): Promise<Focus> {
    this.tool.stdin.write(`${line}\n`); this.tool.stdin.flush(); this.presses += line.startsWith("type ") ? line.length - 5 : /^(tab|key)/.test(line) ? 1 : 0;
    const late = setTimeout(() => { console.error(`No answer to "${line}" at ${this.url}`); process.exit(1); }, 20_000), f = JSON.parse((await this.lines.next()).value!) as Focus; clearTimeout(late); if (f.error) throw new Error(f.error); return f;
  }
  async read() { const f = await this.tell("page"); this.url = f.url; this.html = f.html!; this.text = textOf(this.html); return this; }
  async begin() { await this.tell("load " + this.origin + "/"); return this.read(); }
  /** Tab along until `want` says that's the one. Every stop on the way has to be visible and show where it is. */
  async tabTo(want: (f: Focus) => boolean | Promise<boolean>, what: string) {
    for (let i = 0; i < 400; i++) { const f = await this.tell("tab"); if (f.tag === "BODY" || f.tag === "HTML") continue; this.stops++; if (!f.ring || !f.visible) this.unseen.add(`${f.tag} "${f.text}" at ${f.url}`); if (await want(f)) return f; }
    throw new Error(`Couldn't reach ${what} at ${this.url}`);
  }
  async follow(href: string) { await this.tabTo((f) => f.tag === "A" && f.href === href, href); await this.tell("key return"); return this.read(); }
  override async click(text: string | RegExp) { const l = this.links().find((x) => (typeof text === "string" ? x.text.includes(text) : text.test(x.text))); if (!l) throw new Error(`No link "${text}" at ${this.url}`); return this.follow(l.href); }
  /** There's no address bar either, so find the way there by links. */
  override async open(path: string): Promise<this> {
    if (!this.html) return this.begin();
    if (path === this.url) return this;
    const there = () => this.links().some((l) => l.href === path), [, t, id, place] = path.split("/"), car = `/${t}/${id}`;
    if (!there() && this.url !== car) await this.click("Back to the car");
    if (path === this.url) return this;
    if (!there()) await this.follow(`${car}/${place}`);
    // Where there's nothing booked there's no link to it, and an address typed in would only come back here.
    return path === this.url || (!there() && /\/(booked|ordered|posted)$/.test(path)) ? this : this.follow(path);
  }
  override async send(): Promise<this> { throw new Error("That isn't something you can do with a keyboard"); }
  override async press(button: string | RegExp, set: Record<string, string | null> = {}) {
    const forms = this.forms(), form = forms.find((f) => f.buttons.some((b) => (typeof button === "string" ? b.text.includes(button) : button.test(b.text)))); if (!form) throw new Error(`No button "${button}" at ${this.url}`);
    const b = form.buttons.find((x) => (typeof button === "string" ? x.text.includes(button) : button.test(x.text)))!, left = new Map(Object.entries(set));
    await this.tabTo(async (f) => {
      // By its place on the page: every row in the basket has a form with the same address.
      if (f.form !== forms.indexOf(form)) return false;
      if (f.name && left.has(f.name) && f.tag !== "BUTTON") { const v = left.get(f.name)!; left.delete(f.name); await this.fill(f, v, form.html); return false; }
      return !left.size && f.tag === "BUTTON" && squash(f.text) === squash(b.text);
    }, b.text);
    await this.tell("key return"); return this.read();
  }
  async fill(f: Focus, v: string | null, html: string) {
    let now = f;
    if (f.type === "checkbox") { if (f.checked !== (v !== null)) now = await this.tell("key space"); if (now.checked !== (v !== null)) throw new Error(`Couldn't tick ${f.name}`); return; }
    if (f.type === "radio") { if (f.value === v && !f.checked) now = await this.tell("key space"); for (const way of ["down", "up"]) for (let i = 0; i < 6 && now.value !== v; i++) now = await this.tell(`key ${way}`); if (now.value !== v || !now.checked) throw new Error(`Couldn't choose ${f.name}: wanted ${v}, started at ${f.value} (${f.checked}), got ${now.value} (${now.checked})`); return; }
    if (f.value === v) return;
    if (f.tag === "SELECT") {
      // Its first letter, again and again, goes through the choices that start with it. (Space or an arrow opens the Mac's own menu, which needs a window somebody can see.)
      const label = textOf([...html.slice(html.indexOf(`name="${f.name}"`)).matchAll(/<option value="([^"]*)"[^>]*>([^<]*)/g)].find((o) => o[1] === v)![2]!);
      for (let i = 0; i < 40 && now.value !== v; i++) now = await this.tell(`type ${label[0]}`);
    } else now = await this.tell(`type ${v}`);
    if (now.value !== v) throw new Error(`Wanted "${v}" in ${f.name} and got "${now.value}"`);
  }
}
async function* split(s: ReadableStream<Uint8Array>): AsyncGenerator<string> { let rest = ""; const d = new TextDecoder(); for await (const c of s as unknown as AsyncIterable<Uint8Array>) { rest += d.decode(c, { stream: true }); let i; while ((i = rest.indexOf("\n")) >= 0) { yield rest.slice(0, i); rest = rest.slice(i + 1); } } }

const built = `${tmpdir()}/rdt-keys-${process.pid}`, made = Bun.spawnSync(["swiftc", "-O", "-suppress-warnings", "-o", built, new URL("keys.swift", import.meta.url).pathname]);
if (made.exitCode) throw new Error(made.stderr.toString());
// The pretend driver types a quantity straight into an address, so these towns only want one of everything.
const wanted: ((t: Town) => boolean)[] = [(t) => t.twists.includes("nearly") && t.twists.includes("plan"), (t) => t.twists.includes("hiccup") && t.twists.includes("len"), (t) => t.twists.includes("swap") && t.twists.includes("conditions"), (t) => t.motorway];
for (const [n, ok] of wanted.entries()) {
  const motorway = n === 3;
  let seed = ""; for (let i = 0; ; i++) { seed = `keys${String(i).padStart(4, "0")}`; const t = town(seed, motorway); if (ok(t) && t.shop.list.every((w) => w.qty === 1)) break; }
  const { app } = site({ seed: () => seed, town: (s) => town(s, motorway) }), server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: app }), tool = Bun.spawn([built], { stdin: "pipe", stdout: "pipe", stderr: "ignore" }); process.on("exit", () => tool.kill());
  try {
    const v = new Keyboard(tool, `http://127.0.0.1:${server.port}`), d = motorway ? new WayDriver(v) : new Driver(v); if (d instanceof WayDriver) { await v.begin(); await v.press("Start the test", { name: "Keys Only", kind: "person" }); await d.getIn(); } else await d.setOff("Keys Only", "person"); await d.round(); await d.handIn(); await v.click("Go on, then");
    if (!v.text.includes("Certificate of Perfectly Adequate Driving")) throw new Error(`No certificate:\n${v.text}`);
    await v.click("Send your robot"); if (v.unseen.size) throw new Error(`Focus can't be seen on:\n${[...v.unseen].join("\n")}`);
    console.log(`Town ${seed} (${motorway ? "the Motorway" : town(seed).twists.join(", ")}): a certificate, with ${v.presses} key presses and no mouse. ${v.stops} stops on the way, all visible and all with a focus ring.`);
  } finally { tool.kill(); server.stop(true); }
}
await Bun.file(built).delete();
