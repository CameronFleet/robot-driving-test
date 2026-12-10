import { artAt } from "../src/art/img";
// The dashcam: who gets one, what it shows, what it never shows, and a driver's own account added afterwards.
import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { OURS_FILE, OURS_REPLAYS } from "../bench/league";
import { importOurs } from "../src/league";
import { alignSession, LINE_MAX, parseSession, REMOVED, scrub, SESSION_MAX } from "../src/session";
import { MemoryStore } from "../src/store";
import { SqliteStore } from "../src/store-sqlite";
import { resultUrl, site, Visitor } from "./visitor";
import { WayDriver } from "./way-driver";

type App = (r: Request) => Promise<Response>;
const drive = async (app: App, fields: Record<string, string>) => {
  const v = new Visitor(app); await v.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", motorway: "yes", ...fields }) });
  const car = v.url.split("/")[2]!, d = new WayDriver(v); await d.getIn(); await d.round(); await d.handIn(); return { v, car };
};
const get = async (app: App, path: string) => { const r = await app(new Request(`http://test.example${path}`)); return { r, html: await r.text() }; };
const post = (app: App, path: string, body: string, type = "text/plain") => app(new Request(`http://test.example${path}`, { method: "POST", body, headers: { "content-type": type } }));
const watchLink = (html: string) => /href="(\/watch\/[a-z0-9]{25})"/.exec(html)?.[1];

test("a drive that agreed has a dashcam on the league table, under its own id, with a spoiler warning first", async () => {
  const s = site(), { car } = await drive(s.app, { name: "Captain Kerb", model: "x-ai/grok-4.7", replay: "yes" });
  await drive(s.app, { name: "No Replay Please", model: "m/1" });
  s.at.now += 61_000; const { html } = await get(s.app, "/league"), link = watchLink(html)!;
  expect(link).toBeDefined(); expect(html.match(/\/watch\//g)!.length).toBe(1); expect(link).not.toContain(car);
  const gate = await get(s.app, link); expect(gate.html).toContain("Watch it"); expect(gate.html).not.toContain("rp-step"); expect(gate.r.headers.get("x-robots-tag")).toBe("noindex");
  const { html: w } = await get(s.app, `${link}?watch`);
  expect(w).toContain("Went to"); expect(w).toContain("News from"); expect(w).toContain("Handed in the note"); expect(w).toMatch(/Passed|Failed/); expect(w).toContain('src="/replay.js"');
  expect(w).not.toContain(car); expect(w).not.toContain("/t/"); expect(w).toContain('href="/r/');
});

test("a town somebody picked doesn't go on the league table, so nobody can watch it first and then drive it", async () => {
  const s = site(); await drive(s.app, { name: "Picked Town", model: "m/2", replay: "yes", town: "pickme01" });
  s.at.now += 61_000; expect((await get(s.app, "/league")).html).not.toContain("Picked Town");
});

test("scrubbing takes out keys, tokens, addresses, numbers, paths and the car's own link, and says how many", () => {
  const dirty = ["sk-proj-abcdefghijklmnopqrstuvwx", "ghp_abcdefghijklmnopqrstuvwxyz0123", "AKIAABCDEFGHIJKLMNOP", "Bearer abc.def.ghi-123456", "deadbeefdeadbeefdeadbeefdeadbeef00",
    "me@example.com", "+44 7700 900123", "/Users/someone/secret.txt", "C:\\Users\\x\\a.txt", "192.168.1.20", "http://127.0.0.1:4485/t/abcdefghij0123456789abcde/cake", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefgh"];
  const { text, removed } = scrub(`I used ${dirty.join(" and ")} then went to https://example.org/page`);
  for (const d of dirty) expect(text).not.toContain(d); expect(removed).toBe(dirty.length); expect(text).toContain("example.org/page"); expect(text).not.toContain("https://");
  expect(scrub("Booked Big Keith for 3.30pm, £10.00, ticket 2, 45 minutes").removed).toBe(0);
});

test("a session is text in two shapes, within limits, placed on the site's own moments", () => {
  const tabbed = parseSession("0\tStarting\n12.5\tReading the slip\nno tab here\n2026-12-09T10:00:30Z\tAt the cake shop");
  expect("lines" in tabbed && [tabbed.lines.length, tabbed.skipped]).toEqual([3, 1]);
  const json = parseSession(JSON.stringify([{ time: 3, text: "one" }, [4, "two"], { t: "5", text: "three" }, { text: "no time" }, 7]));
  expect("lines" in json && [json.lines.length, json.skipped]).toEqual([3, 2]);
  expect(parseSession("x".repeat(SESSION_MAX + 1))).toHaveProperty("error"); expect(parseSession("[nope")).toHaveProperty("error");
  const long = parseSession(`1\t${"y".repeat(5000)}`); expect("lines" in long && [...long.lines[0]!.text].length).toBe(LINE_MAX);
  const started = Date.parse("2026-12-09T10:00:00Z"), { kept } = alignSession("lines" in tabbed ? tabbed.lines : [], started, [0, 10_000, 29_000, 60_000]);
  expect(kept.map((k) => k.t)).toEqual([0, 10_000, 29_000]);
  expect(alignSession([{ at: { rel: 5000 }, text: "x" }], 0, [0, 10_000, 20_000], 9).kept[0]!.t).toBe(10_000);
});

test("only the car's link can add or delete an account; it's escaped, labelled, and deleting removes it completely", async () => {
  const file = `${tmpdir()}/rdt-replay-${process.pid}.sqlite`, store = new SqliteStore(file), s = site({ store });
  const early = new Visitor(s.app); await early.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", motorway: "yes", name: "Too Soon", model: "m/3", replay: "yes" }) });
  expect((await post(s.app, `${early.url}/session`, "1\thello")).status).toBe(409);
  const { car, v } = await drive(s.app, { name: "Wiper Wendy", model: "m/4", replay: "yes" }), other = await drive(s.app, { name: "No Dashcam", model: "m/5" });
  expect((await post(s.app, `/t/${other.car}/session`, "1\thello")).status).toBe(404);
  const said = await post(s.app, `/t/${car}/session`, `1\t<script>alert(1)</script> my key is sk-abcdefghijklmnopqrstuvwxyz and see https://example.org\n30\tSecond thought`);
  expect(said.status).toBe(200); expect(await said.text()).toContain("1 thing that looked private was taken out");
  s.at.now += 61_000; const link = watchLink((await get(s.app, "/league")).html)!, { html } = await get(s.app, `${link}?watch`);
  expect(html).toContain("The driver&#39;s own account, not checked"); expect(html).not.toContain("<script>alert"); expect(html).toContain("&lt;script&gt;"); expect(html).toContain(REMOVED); expect(html).not.toContain("https://example.org"); expect(html).not.toContain("<a href=\"example.org");
  // A cross-site form can't add one, and the page a browser posts from is the car's own.
  expect((await s.app(new Request(`http://test.example/t/${car}/session`, { method: "POST", body: "1\tx", headers: { "content-type": "text/plain", "sec-fetch-site": "cross-site" } }))).status).toBe(403);
  await v.open(`/t/${car}/dual`); expect(v.html).toContain("Add your session"); expect(v.html).toContain("Delete the account I added");
  // Somebody else's car link can't touch it; the owner's deletes it, and nothing of it is left.
  await post(s.app, `/t/${other.car}/session/delete`, ""); expect((await get(s.app, `${link}?watch`)).html).toContain("Second thought");
  expect((await post(s.app, `/t/${car}/session/delete`, "")).status).toBe(200);
  expect((await get(s.app, `${link}?watch`)).html).not.toContain("Second thought"); expect(await store.account(link.split("/")[2]!)).toBeNull();
  void resultUrl; store.close(); await Bun.file(file).delete();
});

test("our own drives come with dashcams, the model's words marked as unchecked, and nothing private", async () => {
  const store = new MemoryStore(), replays = await Bun.file(OURS_REPLAYS).text();
  await importOurs(store, await Bun.file(OURS_FILE).text(), replays); const s = site({ store });
  expect(replays).not.toMatch(/\/t\/[a-z0-9]{25}/); expect(replays).not.toContain("127.0.0.1"); expect(replays).not.toContain("/Users/");
  const { html } = await get(s.app, "/league"); expect(html).toContain('href="/watch/bench-round-8x-bench000-gemini-1"');
  const w = await get(s.app, "/watch/bench-round-8x-bench000-kimi-1?watch"); expect(w.html).toContain("The model, from our logs, not checked"); expect(w.html).toContain("Clutch Cassidy");
  expect((await get(s.app, "/watch/bench-nope?watch")).r.status).toBe(404); expect((await get(s.app, "/watch/..%2Fetc?watch")).r.status).toBe(404);
});

test("the purse and the count of changes carry through every step, words and crosses included, so playing, stepping back or jumping shows them right", async () => {
  const stories = JSON.parse(await Bun.file(OURS_REPLAYS).text()) as Record<string, { steps: { t: number; kind: string; purse: number; changes: number }[] }>;
  const kimi = stories["bench-round-8x-bench000-kimi-1"]!; expect(kimi.steps.some((s) => s.kind === "say")).toBe(true);
  for (const [id, s] of Object.entries(stories)) {
    let purse = 0, changes = 0;
    for (const x of s.steps) {
      if (x.kind === "say" || x.kind === "bad" || x.kind === "own") expect([id, x.t, x.kind, x.purse, x.changes]).toEqual([id, x.t, x.kind, purse, changes]);
      else { purse = x.purse; changes = x.changes; }
    }
  }
  // And the page hands the player each step's own figures.
  const store = new MemoryStore(); await importOurs(store, await Bun.file(OURS_FILE).text(), await Bun.file(OURS_REPLAYS).text());
  const { html } = await get(site({ store }).app, "/watch/bench-round-8x-bench000-kimi-1?watch"), shown = [...html.matchAll(/class="rp-step (\w+)" data-t="(\d+)" data-at="\w+" data-purse="(\d+)" data-changes="(\d+)"/g)];
  expect(shown.length).toBe(kimi.steps.length); expect(shown.filter((m) => m[1] === "say" && Number(m[2]) > 300_000).every((m) => Number(m[3]) > 0)).toBe(true);
});

test("on a phone the league is one row a drive and the dashcam's controls stay in reach; nothing needs an inline style the policy would block", async () => {
  const store = new MemoryStore(); await importOurs(store, await Bun.file(OURS_FILE).text(), await Bun.file(OURS_REPLAYS).text());
  const s = site({ store }), league = await get(s.app, "/league"), watch = await get(s.app, "/watch/bench-round-8x-bench000-kimi-1?watch");
  for (const { r, html } of [league, watch]) { expect(r.headers.get("content-security-policy")).toContain("style-src 'self'"); expect(html).not.toMatch(/\sstyle=|<style/); expect(html).toContain('href="/examiner.css"'); }
  const row = /<tr class="top">([\s\S]*?)<\/tr>/.exec(league.html)![1]!;
  expect(row).toContain('<span class="sub">gemini-4-hydrogen · Google</span>'); expect(row).toMatch(/<img src="\/art\/[a-z0-9]{7}\.svg" alt="" class="dot"/); expect(row).toContain(`src="${artAt("mark-tick")}"`); expect(row).toMatch(/<td class="go"><a class="watch" href="\/watch\/bench-round-8x-bench000-gemini-1">/);
  expect(watch.html).toContain('class="examiner replay"');
  const css = await Bun.file(new URL("../public/examiner.css", import.meta.url).pathname).text();
  expect(css).toMatch(/@media \(max-width: 640px\)[\s\S]*\.league tr \{ display: grid;/); expect(css).toMatch(/\.rp\.js \.rp-controls \{ position: fixed;/); expect(css).toContain("body.replay { padding-bottom:");
});

test("a database our lines went into before there were dashcams gets its play buttons when the new version starts", async () => {
  const file = `${tmpdir()}/rdt-upgrade-${process.pid}.sqlite`, json = await Bun.file(OURS_FILE).text(), replays = await Bun.file(OURS_REPLAYS).text();
  // What 8c69c10 did: our lines, with no dashcams, added only if they weren't there.
  const old = new SqliteStore(file); for (const e of JSON.parse(json) as Record<string, unknown>[]) { const { replay: _r, ...plain } = e; await old.enter(plain as never); } old.close();
  const before = new SqliteStore(file); expect((await get(site({ store: before }).app, "/league")).html).not.toContain("/watch/"); before.close();
  const store = new SqliteStore(file), n = await importOurs(store, json, replays), with_ = Object.keys(JSON.parse(replays)).length;
  expect(n).toEqual({ ours: (JSON.parse(json) as unknown[]).length, dashcams: with_, added: 0 });
  const { html } = await get(site({ store }).app, "/league"), links = [...new Set(html.match(/\/watch\/bench-[a-z0-9-]+/g) ?? [])];
  expect(links.length).toBe(Math.min(with_, 10)); for (const l of links) expect((await get(site({ store }).app, `${l}?watch`)).r.status).toBe(200);
  // Lines without a dashcam are still there, just without a button.
  expect(html).toContain("The Hazard Warning"); expect(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*The Hazard Warning(?:(?!<\/tr>)[\s\S])*<\/tr>/.exec(html)![0]).not.toContain("/watch/");
  // And starting again changes nothing.
  expect(await importOurs(store, json, replays)).toEqual(n); store.close(); await Bun.file(file).delete();
});

test("the league and the dashcam use the town's own drawings, not emoji, and old dashcams with emoji in them still get drawings", async () => {
  const { picture } = await import("../src/art/index");
  const { markFor, replayBody } = await import("../src/replay");
  for (const n of ["place-car", "place-prawn", "place-heave", "place-shop", "place-cake", "place-board", "place-halt", "form", "change", "cancel", "news", "quiet", "look", "words", "note", "tick", "cross", "play", "rosette-1", "rosette-2", "rosette-3"])
    for (const night of ["", "-night"]) { const svg = picture(`mark-${n}${night}`); expect(svg).toStartWith("<svg"); expect(svg).not.toContain("@"); expect(svg).not.toContain("style"); }
  expect(markFor({ kind: "go", text: "Went to the shop", at: "shop" })).toBe("place-shop");
  expect(markFor({ kind: "change", text: "Cancelled the cake", at: "cake" })).toBe("cancel");
  expect(markFor({ kind: "say", text: "hi", at: "car" })).toBe("words");
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}\u{23E9}-\u{23FA}]/u;
  const story = JSON.parse(await Bun.file(new URL("../assets/replays-ours.json", import.meta.url)).text());
  const first = Object.values(story)[0] as never;
  // Saved stories keep their old emoji icons; none of them reach the page.
  for (const watching of [false, true]) expect(String(replayBody(first, watching, "x"))).not.toMatch(emoji);
  for (const f of ["public/replay.js", "src/league.ts", "src/replay.ts"]) expect(await Bun.file(new URL(`../${f}`, import.meta.url)).text()).not.toMatch(emoji);
});
