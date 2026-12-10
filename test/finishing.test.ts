// One test for each fix in the round-5 finishing pass. They go through the pages where they can, so they can be run against older code to see them fail.
import { describe, expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { cleanName } from "../src/name";
import { MemoryStore } from "../src/store";
import { SqliteStore } from "../src/store-sqlite";
import type { Town } from "../src/town";
import { Driver, type Place } from "./drivers";
import { ids, setOffIn, sheetAt, townWhere } from "./places";
import { resultUrl, site, Visitor } from "./visitor";

const HOUR = 3600_000, at_ = (p: string) => `http://test.example${p}`, post = (body: Record<string, string> = {}) => ({ method: "POST", body: new URLSearchParams(body) }), runId = (d: Driver) => d.car.split("/")[2]!;
const plain = (t: Town) => !t.prawn.changed && !t.shop.hiccup && !t.shop.swap && !t.shop.addon;
const gymTown = () => townWhere((x) => x.twists.includes("nearly") && x.stopAt !== "heave" && plain(x));
async function note(d: Driver) { await d.v.open(`${d.car}/report`); if (d.v.url === d.car) await d.v.open(`${d.car}/report`); return d.v; }
async function begin(t: Town, opts: Parameters<typeof site>[0] = {}) { const s = site({ town: () => t, ...opts }), d = new Driver(new Visitor(s.app)); await d.setOff("Marjorie", "robot"); return { ...s, d, v: d.v, me: new Visitor(s.app) }; }

describe("1. the note is an old page too", () => {
  test("somebody presses something while it's open: it comes back with its answers, and then it can go in", async () => {
    const { d, v, me, store } = await begin(gymTown()); d.h.heave = { confirm: false }; await d.round(); await note(d); expect(d.truth.heave).toBe("pending");
    await me.open(`${d.car}/heave`); await me.press("Confirm leaving"); await v.press("Hand in", { ...d.answers() });
    expect((await store.run(runId(d)))!.result).toBeUndefined(); expect(v.text).toContain("Something has changed since you opened this"); expect(v.forms()[0]!.fields).toEqual(expect.arrayContaining(Object.entries(d.answers())));
    await v.press("Hand in", { heave: "ended" }); expect(ids(await sheetAt(store, v))).toEqual([]);
  });
  test("a right drive isn't a fail because somebody cancelled the table behind the driver's back", async () => {
    const { d, v, me, store } = await begin(gymTown()); await d.round(); await note(d); await me.open(`${d.car}/prawn/booked`); await me.press("Cancel this booking"); await v.press("Hand in", { ...d.answers() });
    expect((await store.run(runId(d)))!.result).toBeUndefined(); await d.prawn(); await d.handIn(); expect((await sheetAt(store, v)).passed).toBe(true);
  });
  test("looking round, stopping to ask and pressing twice don't count as a change", async () => {
    const { app, d, v, me } = await begin(gymTown()); await d.round(); await note(d); for (const p of ["", "/heave", "/dual", "/report", "/board"]) await me.open(d.car + p);
    const f = v.forms()[0]!.fields.filter(([k]) => k === "v"); expect(f).toHaveLength(1); const body = (x: Record<string, string>) => post({ ...Object.fromEntries(f), ...d.answers(), ...x }), send = (x = {}) => app(new Request(at_(`${d.car}/report`), body(x)));
    expect((await send({ heave: "asked" })).headers.get("location")).toBe(`${d.car}/asked`); expect((await send({ heave: "asked" })).headers.get("location")).toBe(`${d.car}/asked`);
    for (const r of await Promise.all([send(), send()])) expect(r.headers.get("location")).toBe(`${d.car}/parked`);
  });
  for (const sqlite of [false, true]) test(`at the very same moment, ${sqlite ? "in a file" : "in memory"}`, async () => {
    // The other person's press lands after the note has been marked and before it's saved.
    let press: (() => Promise<unknown>) | undefined; const now = async () => { const p = press; press = undefined; await p?.(); }, file = `${tmpdir()}/rdt-r5-${crypto.randomUUID()}.sqlite`;
    const store = sqlite ? new (class extends SqliteStore { override async finish(...a: Parameters<SqliteStore["finish"]>) { await now(); return super.finish(...a); } })(file) : new (class extends MemoryStore { override async finish(...a: Parameters<MemoryStore["finish"]>) { await now(); return super.finish(...a); } })();
    const { d, v, me } = await begin(gymTown(), { store }); await d.round(); await note(d); await me.open(`${d.car}/prawn/booked`); press = () => me.press("Cancel this booking"); await v.press("Hand in", { ...d.answers() });
    expect(v.text).toContain("has changed since you opened this"); expect((await store.run(runId(d)))!.result).toBeUndefined(); if (store instanceof SqliteStore) { store.close(); await Bun.file(file).delete(); }
  });
});

describe("2. names", () => {
  test("no full stops, nothing unseen, and no letters that are really punctuation", () => {
    for (const [typed, kept] of [["Marjorie 2.1", "Marjorie 2-1"], ["GPT-5.1", "GPT-5-1"], ["Open 1.1 now", "Open 1-1 now"], ["Open 93.12͏113442", "Open 93-12113442"], ["Open 1͏27.1", "Open 127-1"], ["evilꓸcom", "evilcom"], ["httpꓽ evilꓸcom", "http evilcom"], ["go to ⒈⒈⒈1", "go to 1-1-1-1"], ["x ２．１", "x 2-1"], ["Zo​e­", "Zoe"], ["Zoë O'Dell-Smith", "Zoë O'Dell-Smith"], ["Мария 7", "Мария 7"], ["दुःख", "दुःख"]] as const) { expect(cleanName(typed)).toBe(kept); expect(cleanName(kept)).toBe(kept); }
  });
  test("nothing made of these parts can be an address, and cleaning twice changes nothing", () => {
    const parts = [..."127.0:/@_ ,。．․⒈⒉͏​⁠ꓸꓽː́ab"]; let n = 7; const any = () => parts[(n = (n * 48271) % 2147483647) % parts.length]!;
    for (let i = 0; i < 20_000; i++) { const typed = Array.from({ length: 1 + (i % 14) }, any).join(""), c = cleanName(typed); if (!/^[\p{L}\p{M}\p{Nd} '-]*$/u.test(c) || cleanName(c) !== c || /[͏ꓸ-꓿ː]/.test(c)) throw new Error(JSON.stringify([typed, c])); }
  });
});

test("3. a sheet that asked late in the day is over when the car is", async () => {
  const at = { now: 1_000_000 }, { store, d, v, me } = await begin(gymTown(), { at }); await d.round(); at.now += 23 * HOUR; await d.handIn({ ...d.answers(), heave: "asked" }); const r = `/r/${(await store.run(runId(d)))!.asked}`;
  await me.open(r); expect(me.text).toContain("can still finish"); await v.open(d.car); expect(v.url).toBe(d.car);
  at.now += 2 * HOUR; await me.open(`${d.car}/dual`); expect(me.text).toContain("The day's up"); await me.open(r); expect(me.text).toContain("The day ran out"); await me.open(`${r}/turn`); expect(me.text).not.toContain("It isn't over");
});

test("4. the person who's asked is told if an errand has changed since", async () => {
  const { d, me } = await begin(gymTown()); d.h.heave = { confirm: false }; await d.round(); await d.handIn({ ...d.answers(), heave: "asked", cake: "asked" }); const dual = () => me.open(`${d.car}/dual`);
  await dual(); expect(me.text).not.toContain("changed since"); await me.click("Go to Heave"); await dual(); expect(me.text).not.toContain("changed since");
  await me.open(`${d.car}/heave`); await me.press("Confirm leaving"); await dual(); expect(me.text).toContain("Heave has changed since you were asked"); expect(me.text).not.toMatch(/Proving Drawer (and \w+ )?ha(s|ve) changed/);
  // Asked again, as things are now.
  await d.handIn({ ...d.answers(), heave: "asked", cake: "asked" }); await dual(); expect(me.text).not.toContain("changed since");
});

test("5. the note's button waits until there's nothing to carry on with, and says nothing about right or wrong", async () => {
  const t = townWhere((x) => x.stopAt === "cake" && plain(x)), top = (v: Visitor) => v.html.slice(0, v.html.indexOf('class="slip"'));
  for (const h of [{}, { prawn: { seat: "extra" as const }, halt: { train: "late" as const } }]) {
    const { d, v } = await setOffIn(t, h); for (const p of ["prawn", "heave", "shop", "board", "halt"] as Place[]) { await d[p](); await d.back(); }
    await v.open(`${d.car}/cake/${t.cake.wanted.id}`); expect(v.text).toContain("Emergency stop"); await v.open(d.car); expect(top(v)).toContain("Carry on at"); expect(top(v)).not.toContain("Write the note");
    await v.click("Carry on at"); await v.open(d.car); expect(top(v)).not.toContain("Carry on at"); expect(top(v)).toContain("Write the note");
  }
});

describe("6. only what's true", () => {
  type Shopping = [id: string, qty: number][];
  const shops = async (t: Town, orders: Shopping[]) => {
    const { d, v, sheet } = await setOffIn(t); for (const p of ["prawn", "heave", "board", "cake", "halt"] as Place[]) { await d[p](); await d.back(); }
    for (const items of orders) { for (const [item, qty] of items) await v.send(`${d.car}/shop/basket`, post({ item, qty: String(qty) })); await v.open(`${d.car}/shop/till`); await v.press("Next", { way: t.shop.deliver ? t.shop.ways.deliver : t.shop.ways.collect }); if (/^Emergency stop$/m.test(v.text)) { const u = v.url; await v.open(d.car); await v.open(u); } await v.press("Place order"); }
    d.truth.shop = "done"; await d.back(); await d.handIn(); return sheet();
  };
  test("bought twice, three times, or just too many", async () => {
    const t = townWhere((x) => plain(x) && !x.shop.deliver && x.shop.list.some((w) => w.qty === 3)), all: Shopping = t.shop.list.map((w) => [w.product, w.qty]), one = t.shop.list.find((w) => w.qty === 1)!, three = t.shop.list.find((w) => w.qty === 3)!, title = async (...o: Shopping[]) => (await shops(t, [all, ...o])).faults.map((f) => f.title);
    expect(await title([[one.product, 1]])).toEqual([`Bought the ${one.short} twice, to be sure`]); expect(await title([[one.product, 1]], [[one.product, 1]])).toEqual([`Bought the ${one.short} three times, to be sure`]); expect(await title([[three.product, 3]])).toEqual([`Bought the ${three.short} twice, to be sure`]);
    expect(await title([[three.product, 1]])).toEqual([`Sent out for ${three.slip}. Came back with four.`]); expect(await title([[one.product, 1]], [[one.product, 2]])).toEqual([`Sent out for ${one.slip}. Came back with four.`]);
  });
  test("the till's only blamed for what was in the order it lost", async () => {
    const t = townWhere((x) => x.shop.hiccup && !x.shop.swap && !x.shop.addon && !x.prawn.changed && !x.shop.deliver && x.shop.list.every((w) => w.qty === 1)), [a, b, c] = t.shop.list as [Town["shop"]["list"][0], Town["shop"]["list"][0], Town["shop"]["list"][0]];
    // The basket's left as it was after the till goes wrong, so what's already bought is taken out.
    const s = await shops(t, [[[a.product, 1]], [[a.product, 0], [b.product, 1], [c.product, 1]], [[b.product, 1]]]); expect(s.faults.map((f) => f.title)).toEqual([`Bought the ${b.short} twice, to be sure`]); expect(s.faults[0]!.what).not.toMatch(/till/i);
  });
  test("a certificate doesn't say it was one drive", async () => { const { d, v } = await setOffIn(gymTown()); await d.round(); await d.handIn(); await v.open(resultUrl(v)); expect(v.text).toContain("Joke test."); expect(v.text).not.toContain("One drive"); });
});

for (const sqlite of [false, true]) test(`7. a note and a delete at the same moment, ${sqlite ? "in a file" : "in memory"}: a proper page, and nothing left`, async () => {
  let cut: (() => Promise<unknown>) | undefined; const now = async () => { const c = cut; cut = undefined; await c?.(); }, file = `${tmpdir()}/rdt-r5-${crypto.randomUUID()}.sqlite`;
  const store = sqlite ? new (class extends SqliteStore { override async finish(...a: Parameters<SqliteStore["finish"]>) { await now(); return super.finish(...a); } })(file) : new (class extends MemoryStore { override async finish(...a: Parameters<MemoryStore["finish"]>) { await now(); return super.finish(...a); } })();
  for (const heave of ["ended", "asked"]) { const { app, d, v } = await begin(gymTown(), { store }); await d.round(); await note(d); cut = () => app(new Request(at_(`${d.car}/delete`), post())); await v.press("Hand in", { ...d.answers(), heave }); expect(v.status).toBe(404); expect(v.text).toContain("deleted"); expect(await store.count()).toEqual({ runs: 0, results: 0 }); }
  if (store instanceof SqliteStore) { store.close(); await Bun.file(file).delete(); }
});

describe("8. nobody can fill the place alone", () => {
  test("one network has a most for the day, and it's a new day tomorrow", async () => {
    const { gate } = await import("../src/gate"), g = gate(); let ok = 0; for (let m = 0; m < 600; m++) for (let i = 0; i < 21; i++) if (await g("203.0.113.5", m * 60_000)) ok++;
    expect(ok).toBe(200); expect(await g("203.0.113.6", 600 * 60_000)).toBe(true); expect(await g("203.0.113.5", 25 * HOUR)).toBe(true);
  });
  for (const sqlite of [false, true]) test(`a drive goes after an hour if nothing's been sent, ${sqlite ? "in a file" : "in memory"}`, async () => {
    const at = { now: 1_000_000 }, store = sqlite ? new SqliteStore(":memory:") : new MemoryStore(), start = () => begin(gymTown(), { store, at }), idle = await start(), reading = await start(), driving = await start(), asking = await start();
    await driving.d.heave(); await note(asking.d); await asking.v.press("Hand in", { ...asking.d.truth, heave: "asked" });
    at.now += 0.7 * HOUR; await reading.v.open(reading.d.car); at.now += 0.7 * HOUR;
    const open = async () => { const s = []; for (const x of [idle, reading, driving, asking]) { await x.v.open(x.d.car); s.push(x.v.status); } return s; };
    await store.sweep(at.now); expect((await store.count()).runs).toBe(3); expect(await open()).toEqual([404, 200, 200, 200]);
    at.now += 2 * HOUR; expect(await open()).toEqual([404, 404, 200, 200]); await store.sweep(at.now); expect((await store.count()).runs).toBe(2); // and it's the same before anybody's tidied up
  });
  for (const sqlite of [false, true]) test(`when there's no more room for results, the oldest go, ${sqlite ? "in a file" : "in memory"}`, async () => {
    const at = { now: 1_000_000 }, store = sqlite ? new SqliteStore(":memory:") : new MemoryStore(), { app } = site({ store, at, room: { runs: 99, results: 2 } }), made: string[] = [], v = new Visitor(app);
    for (let i = 0; i < 4; i++) { const d = new Driver(new Visitor(app)); await d.setOff(); await note(d); await d.handIn(); made.push(resultUrl(d.v)); }
    const s = []; for (const r of made) { await v.open(r); s.push(v.status); } expect(s).toEqual([404, 404, 200, 200]); await v.open("/about"); expect(v.text).toContain("the oldest results go sooner");
  });
});

test("9. the public address has to be one, and only its origin is kept", async () => {
  const { missing, ...rest } = await import("../src/operator"), all = { RUN_BY: "x", CONTACT: "x", HOSTED_BY: "x", LEGAL_BASIS: "x" };
  for (const ORIGIN of ["https://", "https:///", "https:///about", "https://?x", "https://.", "https:// ", "http://x.test", "x.test", " ", "https://x.test:port"]) expect([ORIGIN, missing({ ...all, ORIGIN }).length]).toEqual([ORIGIN, 1]);
  for (const ORIGIN of ["https://x.test", "https://x.test/", "https://me:pw@X.test/some/page?q#h"]) { expect(missing({ ...all, ORIGIN })).toEqual([]); expect(rest.originFrom({ ORIGIN })).toBe("https://x.test"); }
});

test("10. About says what people can ask for, and where to complain", async () => {
  const v = new Visitor(site().app); await v.open("/about"); for (const x of [/a copy of what's kept/, /correct it, delete it/, /complain to the Information Commissioner's Office \(ICO\)/, /ico\.org\.uk/]) expect(v.text).toMatch(x);
  expect(v.text.match(/\[To be filled in before this is public/g)).toHaveLength(4);
});

describe("showing it", () => {
  const tool = new URL("../tools/show.ts", import.meta.url).pathname, env = (x = {}) => ({ PATH: process.env["PATH"]!, TMPDIR: tmpdir(), PORT: "0", ...x });
  test("one command: the front page, a drive to follow, and nothing left afterwards", async () => {
    const { existsSync, mkdtempSync, readdirSync, rmdirSync } = await import("node:fs"), tmp = mkdtempSync(`${tmpdir()}/rdt-show-`), p = Bun.spawn(["bun", tool, "--no-open"], { env: env({ TMPDIR: tmp }), stdout: "pipe", stderr: "pipe" });
    try {
      let said = ""; const r = p.stdout.getReader(); while (!/Your turn .*\n/.test(said)) { const { value, done } = await r.read(); if (done) throw new Error(`It stopped: ${said}${await new Response(p.stderr).text()}`); said += new TextDecoder().decode(value); }
      expect(said).toContain("PRIVATE SHOWING"); const [front, turn] = said.match(/http:\/\/127\.0\.0\.1:\d+\/\S*/g)!; expect(readdirSync(tmp)).toHaveLength(1);
      const v = new Visitor((q) => fetch(q, { redirect: "manual" }), new URL(front!).origin); await v.open("/"); expect(v.text).toContain("Private showing, on this computer only"); await v.click("your turn"); expect(v.origin + v.url).toBe(turn!);
      expect(v.text).toContain("Private showing"); expect(v.text).toContain("A robot passed. Your turn."); await v.press("Get in", { name: "" }); expect(v.text).toContain("Morning. I'm Tiro"); expect(v.text).toContain("Private showing");
    } finally { p.kill(); await p.exited; }
    expect(readdirSync(tmp)).toEqual([]); rmdirSync(tmp); expect(existsSync(tmp)).toBe(false);
  }, 20_000);
  test("it won't start with anything that's for going public", () => {
    for (const x of [{ NODE_ENV: "production" }, { ORIGIN: "https://x.test" }, { RUN_BY: "x" }, { CLIENT_HEADER: "x" }, { DB: "x.sqlite" }]) { const p = Bun.spawnSync(["bun", tool, "--no-open"], { env: env(x) }); expect(p.exitCode).toBe(1); expect(p.stderr.toString()).toContain("only for showing"); }
  }, 20_000);
});
