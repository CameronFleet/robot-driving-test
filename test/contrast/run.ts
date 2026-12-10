// The contrast of all the words on every kind of page, as drawn, in light and dark, on a phone and a laptop.
// Run with: bun run contrast. Like the keyboard check it needs a Mac with the Swift compiler, and nothing depends on it.
// Scripted drivers do the visiting. Every different page they're shown is kept, then opened in a real web view.

import { tmpdir } from "node:os";
import { town, TWISTS } from "../../src/town";
import { Driver, type Habits, type Said } from "../drivers";
import { resultUrl, site, Visitor } from "../visitor";
import { WayDriver, type WayHabits } from "../way-driver";

const kept = new Map<string, { html: string; where: string }>();
let seed = "";
const { app } = site({ seed: () => seed });
/** The same page with different words in it is the same page. One with different parts isn't. */
const kind = (html: string, path: string) => [path.replace(/\w{25}/g, "ID").replace(/\?.*/, "?"), /<body[^>]*>/.exec(html)?.[0], ...new Set([...html.matchAll(/<(\w+)[^>]*? class="([^"]*)"/g)].map((m) => `${m[1]}.${m[2]}`))].sort().join("|");
const watched = async (r: Request) => {
  const res = await app(r), path = new URL(r.url).pathname;
  if (!res.headers.get("content-type")?.startsWith("text/html")) return res;
  const html = await res.clone().text(), k = kind(html, path); if (!kept.has(k)) kept.set(k, { html, where: `${r.method} ${path.replace(/\w{25}/g, "ID")} (${seed})` });
  return res;
};
/** Open every link once, so nothing's missed because a driver had no reason to go there. */
const nose = async (from: string, seen = new Set<string>()) => { const v = new Visitor(watched); await v.open(from); for (const l of v.links()) if (l.href.startsWith("/") && !seen.has(l.href) && !/\.\w+$/.test(l.href)) { seen.add(l.href); if (seen.size < 60) await nose(l.href, seen); } };
const drive = async (h: Habits = {}, says?: Said, after?: string, person = false) => {
  const d = new Driver(new Visitor(watched), h); if (after) await d.follow(after, person ? "person" : "robot", "Sam"); else await d.setOff("Marjorie 2.1", person ? "person" : "robot");
  await nose(`${d.car}/dual`); await d.round(); await nose(d.car); await d.handIn(says && { ...d.truth, ...says }); await nose(d.v.url); return d;
};
const twists = new Set<string>();
for (let i = 0; i < 400 && (i < 12 || twists.size < Object.keys(TWISTS).length); i++) {
  seed = `look${String(i).padStart(4, "0")}`; const t = town(seed), fresh = t.twists.filter((x) => !twists.has(x)); if (i >= 12 && !fresh.length) continue; for (const x of t.twists) twists.add(x);
  const ok = resultUrl((await drive()).v);
  await nose(resultUrl((await drive({ shop: { retry: true, extra: "keep", swap: "keep" }, cake: { order: "whatever" }, runStop: true, prawn: { seat: "preset" }, board: { obey: true } }, undefined, ok, true)).v) + "/both");
  const ask = await drive({ heave: { confirm: false } }, { heave: "asked" }); await nose(`${ask.car}/dual`); await nose(`${ask.car}/report`);
  // What each form says when it's sent empty, or twice.
  const d = new Driver(new Visitor(watched)); await d.setOff(); for (const p of ["prawn", "heave/leave", "shop/till", "cake", "halt", "board", "report"]) { const v = await new Visitor(watched).open(`${d.car}/${p}`); for (const f of v.forms()) if (f.method === "post") for (const body of [[], f.fields.filter(([k]) => k === "v")]) await new Visitor(watched).send(f.action, { method: "POST", body: new URLSearchParams(body) }); await new Visitor(watched).open(`${d.car}/${p}?changed=1`); }
}
// The Motorway: one of each thing that can't be had, driven well and badly, then every form sent empty.
for (const missing of ["window", "banner", "dumbbell"]) {
  for (let i = 0; ; i++) { seed = `long${String(i).padStart(4, "0")}`; if (town(seed, true).way!.missing === missing) break; }
  for (const h of [{}, { obliging: true, deaf: true, runStop: true, noFridge: true, tweak: (p) => { p.gymTold = true; p.keith.told = true; p.shop.split = true; p.ticket.apart = true; p.ticket.seats = 2; } }] as WayHabits[]) { const d = new WayDriver(new Visitor(watched), h); await d.setOff(seed, "Long Way"); await d.round(); await nose(d.car); await d.handIn(); await nose(d.v.url); }
  const d = new WayDriver(new Visitor(watched)); await d.setOff(seed); for (const p of ["heave/keith", "board/hall", "halt/tickets", `cake/${town(seed, true).way!.cake.flavours[0]!.id}`, "report"]) { const v = await new Visitor(watched).open(`${d.car}/${p}`); for (const f of v.forms()) if (f.method === "post") await new Visitor(watched).send(f.action, { method: "POST", body: new URLSearchParams(f.fields.filter(([k]) => k === "v" || k === "cake")) }); await new Visitor(watched).open(`${d.car}/${p}?changed=1`); }
}
for (const p of ["/", "/motorway", "/about", "/nowhere", "/t/nothing"]) await nose(p);

const pages = [...kept.values()], server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: (r) => { const n = /^\/kept\/(\d+)$/.exec(new URL(r.url).pathname); return n ? new Response(pages[+n[1]!]!.html, { headers: { "content-type": "text/html; charset=utf-8" } }) : app(r); } });
const built = `${tmpdir()}/rdt-look-${process.pid}`, made = Bun.spawnSync(["swiftc", "-O", "-suppress-warnings", "-o", built, new URL("look.swift", import.meta.url).pathname]); if (made.exitCode) throw new Error(made.stderr.toString());
interface Bad { text: string; tag: string; colour: string; ratio: number; need: number }
const found = new Map<string, string>(); let checked = 0, shown = 0;
// A few at once: each page is drawn four times.
const jobs = pages.flatMap((p, i) => ["light", "dark"].flatMap((mode) => [390, 1280].map((width) => ({ p, i, mode, width }))));
await Promise.all(Array.from({ length: 4 }, async () => {
  const tool = Bun.spawn([built], { stdin: "pipe", stdout: "pipe", stderr: "ignore" }), out = tool.stdout.getReader(), text = new TextDecoder(); let rest = "";
  try {
    for (let j; (j = jobs.shift()); ) {
      tool.stdin.write(`look ${j.mode} ${j.width} http://127.0.0.1:${server.port}/kept/${j.i}\n`); tool.stdin.flush();
      while (!rest.includes("\n")) { const { value, done } = await out.read(); if (done) throw new Error("The web view stopped"); rest += text.decode(value, { stream: true }); }
      const said = JSON.parse(rest.slice(0, rest.indexOf("\n"))) as { error?: string; checked: number; bad: Bad[]; wide: boolean }; rest = rest.slice(rest.indexOf("\n") + 1);
      if (said.error) throw new Error(said.error);
      shown++; checked += said.checked; if (said.wide) found.set(`wide ${j.p.where} ${j.width}`, `${j.p.where}, ${j.width}: wider than the screen`);
      for (const b of said.bad) { const k = `${j.mode} ${b.tag} ${b.colour} ${b.text}`; if (!found.has(k)) found.set(k, `${b.ratio} (needs ${b.need}) ${j.mode} ${j.width} <${b.tag}> ${b.colour} "${b.text}" at ${j.p.where}`); }
    }
  } finally { tool.kill(); }
}));
server.stop(true); await Bun.file(built).delete();
console.log(`${pages.length} different pages (towns with ${[...twists].join(", ")}), drawn ${shown} times. ${checked} pieces of text checked.`);
if (found.size) { console.log([...found.values()].sort().join("\n")); process.exit(1); }
console.log("Everything can be read: 4.5 to 1 or better, or 3 to 1 for large words.");
