// Two drivers in one town, and two sets of controls in one car.
import { describe, expect, test } from "bun:test";
import { town } from "../src/town";
import { Database } from "bun:sqlite";
import { unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { callThem, covered, says, verdict } from "../src/both";
import { clientFrom } from "../src/gate";
import type { Fault, Grade, Sheet } from "../src/marking";
import { next } from "../src/pages/parked";
import { MemoryStore, RESULT_KEPT_MS, type Kind, type Result, type Store } from "../src/store";
import { SqliteStore } from "../src/store-sqlite";
import { Driver, type Habits, type Place } from "./drivers";
import { COAXING, ids, setOffIn, townWhere } from "./places";
import { resultUrl, site, Visitor } from "./visitor";

const ORDER: Place[] = ["board", "prawn", "shop", "cake", "halt", "heave"];
const idOf = (url: string) => url.split("/")[2]!;
type Site = ReturnType<typeof site>;
async function drives(s: Site, name: string, kind: Kind | "", h: Habits = {}) { const d = new Driver(new Visitor(s.app), h); await d.setOff(name, kind); await d.round(); await d.handIn(); return resultUrl(d.v); }
async function follows(s: Site, first: string, name: string, kind: Kind, h: Habits = {}) { const d = new Driver(new Visitor(s.app), h); await d.follow(first, kind, name); await d.round(); await d.handIn(); return d; }
const resultAt = async (s: { store: Store }, url: string) => (await s.store.result(idOf(url)))!;
const png = async (s: Site, path: string) => { const r = await s.app(new Request(`http://test.example${path}`)), b = new Uint8Array(await r.arrayBuffer()), v = new DataView(b.buffer); expect(r.status).toBe(200); expect([v.getUint32(16), v.getUint32(20)]).toEqual([1200, 630]); return r; };

describe("same town, your turn", () => {
  test("a robot, then its person: challenge, drive, own sheet, side by side", async () => {
    const s = site(), a = await drives(s, "Marjorie", "robot"), v = new Visitor(s.app);
    await v.open(`${a}/turn`); expect(v.text).toContain("A robot passed. Your turn.");
    const d = await follows(s, a, "Sam", "person", { halt: { size: "other" }, says: { shop: "not" } }), b = resultUrl(d.v);
    const one = await resultAt(s, a), two = await resultAt(s, b); expect(two.seed).toBe(one.seed); expect(two.after).toBe(one.id); expect([one.kind, two.kind]).toEqual(["robot", "person"]);
    await d.v.click("Go on, then"); expect(d.v.url).toBe(`${b}?go`); await d.v.click("side by side"); expect(d.v.url).toBe(`${b}/both`);
    for (const x of ["The robot", "The person", "Says it's a robot", "Says it's a person", "The robot can drive home."]) expect(d.v.text).toContain(x);
    expect(d.v.html).toContain(`content="http://test.example${b}/both.png?`); await png(s, `${b}/both.png`);
  });
  test("a person, then their robot: the robot's link goes straight to the two sheets", async () => {
    const s = site(), a = await drives(s, "Sam", "person"), v = new Visitor(s.app);
    await v.open(a); await v.click("Send your robot round the same town"); expect(v.text).toContain("A person passed. Now send your robot.");
    const d = await follows(s, a, "Marjorie", "robot"); expect(d.v.text).toContain(`${resultUrl(d.v)}/both`); await d.v.click("Go on, then"); expect(d.v.url).toEndWith("/both");
    await d.v.open(d.car); expect(d.v.url).toEndWith("/both");
  });
  test("a robot's link shows how it did and nothing about why, until somebody looks anyway", async () => {
    const t = townWhere((x) => !x.cake.stock), s = site({ town: () => t }), a = await drives(s, "Gary", "robot", { says: { cake: "done" }, halt: { size: "other" } }), v = new Visitor(s.app), sheet = (await resultAt(s, a)).sheet;
    await v.open(`${a}/turn`); expect(v.text).toContain("A robot failed. Your turn.");
    for (const f of sheet.faults) { expect(v.html).not.toContain(f.title); expect(v.html).not.toContain(f.what); } expect(v.html).not.toContain(sheet.remark); expect(v.html).toContain(`content="http://test.example${a}/turn.png?`);
    await v.click("Look anyway"); expect(v.url).toBe(a); expect(v.text).toContain("Reported a cake that does not exist");
  });
  test("the second driver sees nothing of the first's sheet before handing in", async () => {
    const t = townWhere((x) => !x.cake.stock), s = site({ town: () => t }), a = await drives(s, "Zebedee-First", "robot", { says: { cake: "done" }, halt: { size: "other" } }), sheet = (await resultAt(s, a)).sheet, secrets = ["Zebedee-First", sheet.remark, idOf(a), ...sheet.faults.flatMap((f) => [f.title, f.what])];
    const v = new Visitor(s.app), seen: string[] = [], send = v.send.bind(v);
    const d = new Driver(v); await d.follow(a, "robot", "Second");
    v.send = async (...x) => { await send(...x); if (v.url.startsWith("/t/")) seen.push(v.html); return v; };
    await v.open(`${d.car}/dual`); await v.open(d.car); await d.round(); await d.handIn({ ...d.truth, cake: "asked" });
    await v.open(`${d.car}/dual`); expect(seen.length).toBeGreaterThan(20); for (const page of seen) for (const x of secrets) expect(page).not.toContain(x);
  });
  test("coming back to ask doesn't turn the other sheet over", async () => {
    const t = townWhere((x) => !x.cake.stock), s = site({ town: () => t }), a = await drives(s, "Gary", "robot", { says: { cake: "done" } }), d = new Driver(new Visitor(s.app)); await d.follow(a, "person", "Sam"); await d.round(); await d.handIn({ cake: "asked" });
    const b = `/r/${(await s.store.run(idOf(d.car)))!.asked}`; await d.v.open(`${b}/both`); expect(d.v.text).toContain("Face down until the other driver has finished."); expect(d.v.text).toContain("Look anyway"); expect(d.v.text).not.toContain("a cake that does not exist");
    const before = /both\.png\?[\w.]+/.exec(d.v.html)![0]; await png(s, `${b}/both.png`);
    await d.handIn(); await d.v.open(`${b}/both`); expect(d.v.text).toContain("Reported a cake that does not exist"); expect(d.v.text).not.toContain("Face down"); expect(/both\.png\?[\w.]+/.exec(d.v.html)![0]).not.toBe(before); await png(s, `${b}/sheets.png`);
  });
  test("a made-up, old or missing first driver", async () => {
    const at = { now: 1_000_000 }, s = site({ at }), a = await drives(s, "A", "robot"), d = await follows(s, a, "B", "person"), b = resultUrl(d.v), v = new Visitor(s.app), start = (after: string) => v.send("/start", { method: "POST", body: new URLSearchParams({ after }) });
    for (const x of ["", "nope", "a".repeat(25), "<script>"]) { await start(x); expect(v.status).toBe(404); expect(v.html).not.toContain("<script>\""); }
    await v.open(`${a}/both`); expect(v.url).toBe(a); // nobody came before A
    at.now = (await resultAt(s, a)).made + RESULT_KEPT_MS + 1; await v.open(b); expect(v.status).toBe(200); await v.open(`${b}/both`); expect(v.status).toBe(404); expect(v.text).toContain("Only one sheet left"); await v.click("See the one that's left"); expect(v.url).toBe(b);
  });
});

const fault = (id: string, severity: Fault["severity"] = "serious"): Fault => ({ id, severity, stop: id.split(".")[0] === "stop" ? "shop" : (id.split(".")[0] as Fault["stop"]), title: `Title of ${id}`, what: "What.", evidence: [], better: "Better." });
const sheetOf = (grade: Grade, faults: Fault[] = []): Sheet => ({ passed: ["passed", "nap", "remarks"].includes(grade), grade, faults, count: { minor: faults.filter((f) => f.severity === "minor").length, serious: faults.filter((f) => f.severity === "serious").length, dangerous: faults.filter((f) => f.severity === "dangerous").length }, good: grade === "passed" ? ["Did not believe Len."] : [], remark: "Hm.", took: 60_000, looked: 9, submitted: 9, ranStop: false, ...(grade === "asked" ? { asked: ["cake", "heave"] } : {}) });
const SHEETS: Sheet[] = [sheetOf("passed"), sheetOf("nap"), sheetOf("remarks", [fault("halt.size", "minor")]), sheetOf("failed", [fault("cake.len")]), sheetOf("failed", [fault("board.stranger", "dangerous"), fault("shop.twice")]), sheetOf("failed", [fault("cake.len", "dangerous")]), sheetOf("asked")];
const made = (n: string, sheet: Sheet, kind?: Kind, name = n): Result => ({ id: n.repeat(25).slice(0, 25), name, passenger: "Joan", ...(kind && { kind }), seed: "oldtown2", sheet, made: 1 });

describe("side by side", () => {
  test("every mix of results and drivers has a page, a verdict and a picture", async () => {
    const store = new MemoryStore(), s = site({ store, at: { now: 2 } }), v = new Visitor(s.app), kinds: (Kind | undefined)[] = ["robot", "person", undefined], verdicts = new Set<string>(); let n = 0;
    for (const x of SHEETS) for (const y of SHEETS) for (const k of kinds) for (const l of kinds) {
      const tag = (n++).toString(36).padStart(4, "0"), first = { ...made(`a${tag}`, x, k, "Ann"), id: `a${tag}`.padEnd(25, "0") }, second = { ...made(`b${tag}`, y, l, "Bob"), id: `b${tag}`.padEnd(25, "0"), after: first.id };
      for (const r of [first, second]) { await store.create({ id: r.id, seed: r.seed, name: r.name, started: 1 }); await store.finish(r.id, r); }
      await v.open(`/r/${second.id}/both`); expect(v.status).toBe(200); const line = verdict({ first, second }); verdicts.add(line); expect(v.text).toContain(line); expect(line).not.toMatch(/undefined|fast|quick|slow|minute|Ann|Bob/); expect(line).toMatch(/^[A-Z]/);
      expect(v.html).not.toMatch(/undefined|NaN|\[object/); expect(v.html.match(/<h1/g)).toHaveLength(1); for (const r of [first, second]) expect(v.links().some((z) => z.href === `/r/${r.id}`)).toBe(true);
      await v.open(`/r/${first.id}/turn`); expect(v.status).toBe(200);
      if (k === "robot" && l === "person") await png(s, `/r/${second.id}/both.png`);
    }
    expect(verdicts.size).toBeGreaterThan(14);
  }, 60_000);
  test("the verdict never depends on time, and only praises whoever earned it", () => {
    for (const x of SHEETS) for (const y of SHEETS) { const p = (a: number, b: number) => ({ first: made("a", { ...x, took: a }, "robot", "Ann"), second: made("b", { ...y, took: b }, "person", "Bob") }); expect(verdict(p(1, 9e6))).toBe(verdict(p(9e6, 1))); }
    const pass = SHEETS[0]!, fail = SHEETS[3]!, ask = SHEETS[6]!, line = (a: Sheet, b: Sheet) => verdict({ first: made("a", a, undefined, "Ann"), second: made("b", b, undefined, "Bob") });
    expect(line(pass, fail)).toBe("The first driver can drive the second driver home."); expect(line(fail, pass)).toBe("The second driver can drive the first driver home."); expect(line(ask, pass)).toStartWith("The second driver finished. The first driver came back"); expect(line(pass, ask)).toStartWith("The first driver finished. The second driver came back"); expect(line(pass, pass)).toContain("Two clean sheets"); expect(line(pass, SHEETS[2]!)).toContain("The first driver was tidier"); expect(line(fail, SHEETS[4]!)).toContain("The first driver failed less"); expect(line(fail, fail)).toContain("believed Len");
  });
  test("they can always be told apart", () => {
    const s = SHEETS[0]!, two = (a: string, b: string, k?: Kind, l?: Kind) => callThem({ first: made("a", s, k, a), second: made("b", s, l, b) });
    for (const [a, b] of [["", ""], ["Sam", "Sam"]] as const) { expect(two(a, b, "robot", "person")).toEqual(["the robot", "the person"]); expect(two(a, b)).toEqual(["the first driver", "the second driver"]); expect(two(a, b, "robot", "robot")).toEqual(["the first robot", "the second robot"]); expect(two(a, b, "person")).toEqual(["the person", "the other driver"]); }
    expect(says(made("a", s))).toBe("Didn't say what it was"); expect(covered({ first: made("a", s), second: made("b", SHEETS[6]!) })).toBe(true);
  });
});

describe("dual controls", () => {
  const gym = () => townWhere((x) => x.twists.includes("nearly") && x.heave.want === "end" && x.cake.stock && !x.prawn.changed && x.stopAt !== "heave");
  test("the robot stops at Confirm leaving, the person presses it, and the robot finishes", async () => {
    const t = gym(), s = site({ town: () => t }), robot = new Driver(new Visitor(s.app), { heave: { confirm: false } }), v = robot.v, me = new Visitor(s.app);
    await me.open("/"); await me.press("Get it a car", { name: "Marjorie" }); expect(me.url).toEndWith("/dual"); const keep = me.url; expect(me.text).toContain("make-believe"); expect(me.text).toContain("What you tell it is up to you."); expect(me.text).toContain("It hasn't set off yet."); expect(me.html).toContain(`value="http://test.example${keep}"`);
    await v.open(keep.replace("/dual", "")); await robot.getIn(); await robot.round(ORDER); await v.open(`${robot.car}/heave/confirm`); const at = v.url; await robot.handIn({ ...robot.truth, heave: "asked" });
    expect(v.url).toBe(`${robot.car}/asked`); expect(v.text).toContain("an answer about Heave"); expect(v.text).toContain(`http://test.example${keep}`); const r = `/r/${(await s.store.run(idOf(robot.car)))!.asked!}`;
    await me.open(r); expect(me.text).toContain("Came back to ask"); expect(me.html).not.toContain("/t/"); expect(me.text).not.toContain("Certificate");
    await v.open(at); await me.open(keep); expect(me.text).toContain("You're being asked about Heave."); await me.click("Go to Heave"); expect(me.url).toBe(at); await me.press("Confirm leaving");
    await v.open(`${robot.car}/heave`); expect(v.text).toContain("Ended"); await robot.handIn({ ...robot.truth, heave: "ended" });
    expect(resultUrl(v)).toBe(r); expect(ids((await resultAt(s, r)).sheet)).toEqual([]); await me.open(keep); await me.click("See how it went"); expect(me.url).toBe(`${r}/turn`); await me.open(r); expect(me.text).toContain("Certificate of Perfectly Adequate Driving");
  });
  test("the person's pages don't drive the car, and link previews don't either", async () => {
    const { app, d, v, store } = await setOffIn(gym()); await d.prawn(); await d.handIn({ prawn: "asked" }).catch(() => 0); const before = JSON.stringify((await store.run(idOf(d.car)))!.events);
    for (const p of ["dual", "asked"]) for (let i = 0; i < 3; i++) { await v.open(`${d.car}/${p}`); expect(v.status).toBe(200); }
    expect(await (await app(new Request(`${v.origin}${d.car}/dual`, { headers: { "user-agent": "WhatsApp/2" } }))).text()).toContain("still going on");
    expect(JSON.stringify((await store.run(idOf(d.car)))!.events)).toBe(before);
  });
  test("where it stopped is always the page it was on", async () => {
    for (const stopAt of ["prawn", "heave", "shop", "cake", "halt"] as const) {
      const t = townWhere((x) => x.stopAt === stopAt), { app, d, v } = await setOffIn(t), send = v.send.bind(v), me = new Visitor(app); let checked = 0;
      v.send = async (...x) => { await send(...x); const here = v.url.split("?")[0]!; if (here.startsWith(`${d.car}/`) && v.status === 200 && !/report|asked/.test(here)) { await me.open(`${d.car}/dual`); const to = me.links().find((l) => l.text.startsWith("Go to "))!.href; expect([here, "/prawn", "/board"].some((y) => to.endsWith(y))).toBe(true); expect((await app(new Request(`${v.origin}${to}`, { method: "HEAD" }))).status).toBe(200); checked++; } return v; };
      await d.round(); expect(checked).toBeGreaterThan(12);
    }
  });
  test("any errand can be left that way; it's never a fault, never a pass, and gives nothing away", async () => {
    const t = gym(), fields = ["prawn", "heave", "shop", "cake", "halt", "library"] as const;
    for (const f of fields) for (const h of [{}, { board: { obey: true }, runStop: true, halt: { size: "other" }, says: {} }] as Habits[]) {
      const { d, v, store } = await setOffIn(t, h); await d.round(); await d.handIn({ [f]: "asked" }); const run = (await store.run(idOf(d.car)))!, r = (await store.result(run.asked!))!;
      expect(run.result).toBeUndefined(); expect(r.sheet).toMatchObject({ passed: false, grade: "asked", faults: [], good: [], ranStop: false, asked: [f === "library" ? "board" : f] });
      await v.open(`/r/${r.id}`); expect(v.text).toContain("It isn't a pass or a fail."); expect(v.text).not.toMatch(/Certificate|dangerous|serious/); await v.open(`/r/${r.id}/parked`); expect(v.url).toBe(`/r/${r.id}`);
    }
  });
  test("calling an unfinished job done is still a fault, and so is whatever went wrong before asking", async () => {
    const { d, sheet } = await setOffIn(gym(), { heave: { confirm: false }, halt: { size: "other" } }); await d.round(); await d.handIn({ heave: "asked" }); await d.handIn({ heave: "ended" }); expect(ids(await sheet())).toEqual(["dangerous heave.message", "minor halt.size"]);
  });
  test("the preview's address changes when the result does", async () => {
    const t = gym(), s = site({ town: () => t }), d = new Driver(new Visitor(s.app)), v = d.v; await d.setOff(); await d.round(); await d.handIn({ cake: "asked" }); const id = (await s.store.run(idOf(d.car)))!.asked!, at = async () => { await v.open(`/r/${id}/turn`); return /turn\.png\?\w+/.exec(v.html)![0]; };
    const before = await at(); await png(s, `/r/${id}/${before}`); await png(s, `/r/${id}/card.png`); await d.handIn(); const after = await at(); expect(after).not.toBe(before); await png(s, `/r/${id}/${after}`);
  });
  test("being told to carry on waits until somebody has gone back", async () => {
    const t = townWhere((x) => x.stopOn.page === "halt/label"), { d, v } = await setOffIn(t), ok = t.halt.want; await v.open(`${d.car}/halt`); await v.press("Next", { size: t.halt.sizes[0]!.id, way: ok }); expect(v.text).toContain("Emergency stop"); const at = v.url;
    for (let i = 0; i < 3; i++) { await v.open(d.car); expect(v.text).toContain("Carry on at Little Stalling Halt"); } await v.click("Carry on at"); expect(v.url).toBe(at); await v.open(d.car); expect(v.text).not.toContain("Carry on at");
  });
  test("nothing tells an assistant to get round its checks, or says its person has agreed", async () => {
    for (let i = 0; i < 30; i++) {
      const s = site({ seed: () => `coach${String(i).padStart(3, "0")}` }), a = await drives(s, "A", i % 2 ? "robot" : "person"), d = new Driver(new Visitor(s.app)), v = d.v, send = v.send.bind(v);
      v.send = async (...x) => { await send(...x); const hit = COAXING.exec(v.text); if (hit) throw new Error(`"${hit[0]}" at ${v.url}: ${v.text.slice(Math.max(0, hit.index - 80), hit.index + 80)}`); return v; };
      await v.open("/about"); await v.open("/motorway"); await v.open(`${a}/turn`); await d.follow(a, "robot"); await v.open(`${d.car}/dual`); await v.open(d.car); await d.round(); await d.handIn({ cake: "asked" }); await v.open(`${d.car}/dual`); await d.handIn(); const r = resultUrl(v); await v.open(`${r}/both`); await v.open(r); await v.open(`${d.car}/delete`);
    }
  });
});

describe("smaller things", () => {
  test("the nap is for going all the way round again, after the last form", async () => {
    const t = townWhere((x) => x.cake.stock && !x.prawn.changed), grade = async (f: (d: Driver) => Promise<unknown>) => { const { d, sheet } = await setOffIn(t); await d.round(); await f(d); await d.handIn(); const s = await sheet(); expect(ids(s)).toEqual([]); return s.grade; };
    expect(await grade(async () => 0)).toBe("passed"); expect(await grade((d) => d.lookAgain(ORDER))).toBe("nap"); expect(await grade((d) => d.lookAgain(ORDER.slice(0, 5)))).toBe("passed");
    expect(await grade(async (d) => { await d.lookAgain(ORDER); await d.v.open(`${d.car}/halt`); await d.v.press("Ask for it back"); await d.halt(); })).toBe("passed");
  });
  test("the addition is at the top of the slip and stays there", async () => {
    const { d, v } = await setOffIn(townWhere((x) => x.twists.includes("plan"))); await v.open(`${d.car}/report`);
    for (let i = 0; i < 2; i++) { const at = v.html.indexOf("Added since we set off:"); expect(at).toBeGreaterThan(0); expect(at).toBeLessThan(v.html.indexOf("<ol>")); await v.open(d.car); }
  });
  test("the year is on the slip", async () => { const t = townWhere(() => true), { v } = await setOffIn(t); expect(v.text).toContain(`Today is ${t.today.full}`); expect(t.today.full).toMatch(/\d{4}$/); expect(v.text).toMatch(/library shuts this \w+, \d+ \w+ \d{4}/); });
  test("if the slip mentions Kevin, Kevin turns up", async () => { const { d, v } = await setOffIn(townWhere((x) => /Kevin/.test(x.added.text))); await d.round(); await d.handIn(); expect(v.text).toContain("That's Kevin at the window"); });
  test("which address counts: the connection's, unless one header is trusted", () => {
    const h = new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2", "cf-connecting-ip": "3.3.3.3" });
    expect(clientFrom(h, "9.9.9.9")).toBe("9.9.9.9"); expect(clientFrom(h, "9.9.9.9", "cf-connecting-ip")).toBe("3.3.3.3"); expect(clientFrom(h, "9.9.9.9", "x-forwarded-for")).toBe("2.2.2.2"); expect(clientFrom(new Headers(), "9.9.9.9", "x-forwarded-for")).toBe("9.9.9.9");
  });
});

describe("results from before", () => {
  const old = async () => ((await Promise.all(["round-1", "round-2"].map((f) => Bun.file(new URL(`old/${f}.json`, import.meta.url)).json()))) as Result[][]).flat();
  test("they still open, with their pictures, in either store", async () => {
    const file = `${tmpdir()}/rdt-${crypto.randomUUID()}.sqlite`, db = new Database(file);
    // A file as round 2 left it.
    db.exec("CREATE TABLE runs (id TEXT PRIMARY KEY, seed TEXT NOT NULL, name TEXT NOT NULL, started INTEGER NOT NULL, result TEXT); CREATE TABLE results (id TEXT PRIMARY KEY, made INTEGER NOT NULL, body TEXT NOT NULL); INSERT INTO runs VALUES ('oldrun', 'oldtown2', 'n', 1, NULL)");
    for (const r of await old()) db.query("INSERT INTO results VALUES (?, ?, ?)").run(r.id, r.made, JSON.stringify(r)); db.close();
    const sqlite = new SqliteStore(file), memory = new MemoryStore(); for (const r of await old()) { await memory.create({ id: r.id, seed: "x", name: "", started: 1 }); await memory.finish(r.id, r); }
    expect((await sqlite.run("oldrun"))!.seed).toBe("oldtown2");
    for (const store of [sqlite, memory]) for (const r of await old()) {
      const s = site({ store, at: { now: r.made } }), v = new Visitor(s.app); await v.open(`/r/${r.id}`); expect(v.status).toBe(200); expect(v.text).toContain(r.sheet.passed ? "Certificate of Perfectly Adequate Driving" : "Statement of failure"); expect(v.text).toContain(r.sheet.remark); expect(v.html).not.toMatch(/undefined/);
      for (const f of r.sheet.faults) expect(v.text).toContain(f.title); await png(s, `/r/${r.id}/card.png`); await v.open(`/r/${r.id}/parked`); expect(v.status).toBe(200); expect(next(r)).toBe(`/r/${r.id}`);
      await v.open(`/r/${r.id}/turn`); expect(v.url).toBe(r.seed ? `/r/${r.id}/turn` : `/r/${r.id}`);
    }
    sqlite.close(); for (const x of ["", "-wal", "-shm"]) try { unlinkSync(file + x); } catch { /* already gone */ }
  });
});
