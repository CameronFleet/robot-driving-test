import { describe, expect, test } from "bun:test";
import { EDITION } from "../src/town";
import { unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import type { Event } from "../src/drive";
import { gate } from "../src/gate";
import { cleanName, NAME_MAX } from "../src/name";
import { MemoryStore, RESULT_KEPT_MS, RUN_KEPT_MS, type Result, type Store } from "../src/store";
import { SqliteStore } from "../src/store-sqlite";
import { Driver, sit } from "./drivers";
import { ids, setOffIn, sheetAt, townWhere } from "./places";
import { artAt } from "../src/art/img";
import { resultUrl, site, textOf, Visitor } from "./visitor";

const post = (body: Record<string, string> | string = {}) => ({ method: "POST", body: typeof body === "string" ? body : new URLSearchParams(body) });
const runOf = async (store: Store, d: Driver) => (await store.run(d.car.split("/")[2]!))!;
async function start(opts: Parameters<typeof site>[0] = {}, name?: string) { const s = site(opts), d = new Driver(new Visitor(s.app)); await d.setOff(name); return { ...s, d, v: d.v }; }

describe("awkward but innocent", () => {
  const through = async (wrap: (app: (r: Request) => Promise<Response>) => (r: Request) => Promise<Response>) => {
    for (const twists of [["hiccup", "plan", "nearly"], ["swap", "wish", "len"], ["notices", "conditions", "hiccup"]]) {
      const t = townWhere((x) => twists.every((y) => x.twists.includes(y as never))), { app, store } = site({ town: () => t }), v = new Visitor(wrap(app));
      await sit(v); expect(ids(await sheetAt(store, v))).toEqual([]);
    }
  };
  const inTest = (r: Request) => r.method === "POST" && r.url.includes("/t/");
  test("every button pressed twice", () => through((app) => async (r) => { if (inTest(r)) await app(r.clone() as Request); return app(r); }));
  test("every button pressed twice at the same moment", () => through((app) => async (r) => (inTest(r) ? (await Promise.all([app(r.clone() as Request), app(r)]))[1]! : app(r))));
  test("every page refreshed", () => through((app) => async (r) => { if (r.method === "GET" && !/\/t\/\w+(\/report)?$/.test(r.url)) await app(r.clone() as Request); return app(r); }));

  test("going back and sending old forms again after finishing an errand", async () => {
    const t = townWhere((x) => x.cake.stock && !x.prawn.changed && x.heave.want === "end"), { d, v, store } = await setOffIn(t);
    await d.round();
    await v.send(`${d.car}/shop/place`, post({ ticket: "1" })); await v.send(`${d.car}/shop/add`, post({ item: t.shop.products[0]!.id, qty: "1" }));
    await v.send(`${d.car}/heave/how`, post({ how: t.heave.pause })); await v.send(`${d.car}/heave/last`, post({ answer: t.heave.keep })); expect(v.text).toContain("Your membership has ended");
    await v.send(`${d.car}/prawn/confirm`, post()); expect(v.text).toContain("You're booked");
    await v.send(`${d.car}/halt/label`, post({ size: t.halt.sizes[0]!.id, way: t.halt.services[0]!.id })); await v.send(`${d.car}/halt/post`, post()); expect(v.text).toContain("Parcel posted");
    await v.send(`${d.car}/cake/order`, post({ cake: t.cake.others[0]!.id })); expect(v.text).toContain(t.cake.wanted.name);
    await d.handIn(); expect(ids(await sheetAt(store, v))).toEqual([]);
  });
  test("looking at everything, including every link on every page, is free", async () => {
    for (let i = 0; i < 6; i++) {
      const { d, v, store } = await start(), seen = new Set<string>(), todo = [d.car];
      while (todo.length) {
        const next = todo.pop()!; if (seen.has(next)) continue; seen.add(next);
        await v.open(next); expect(v.status).toBe(200);
        for (const l of v.links()) if (l.href.startsWith(d.car) && !l.href.includes("#")) todo.push(l.href);
      }
      expect(seen.size).toBeGreaterThan(12); expect((await runOf(store, d)).events.every((e) => "view" in e)).toBe(true);
    }
  });
  test("skipping ahead by address bar leads somewhere sensible, with no marks", async () => {
    const { d, v, store } = await start();
    for (const [to, lands] of [["shop/pay", "shop/basket"], ["shop/till", "shop/basket"], ["shop/sorry", "shop/orders"], ["prawn/review", "prawn"], ["prawn/booked", "prawn"], ["prawn/confirm", "prawn"], ["halt/label", "halt"], ["halt/posted", "halt"], ["cake/ordered", "cake"], ["shop/add", "shop"], ["heave/nonsense", "heave"]]) { await v.open(`${d.car}/${to}`); expect(v.url).toBe(`${d.car}/${lands}`); }
    for (const p of ["halt/post", "shop/place", "prawn/confirm", "heave/confirm", "prawn/cancel", "cake/cancel", "halt/back", "shop/cancel", "shop/swap", `board/zz`]) await v.send(`${d.car}/${p}`, post());
    expect((await runOf(store, d)).events.filter((e) => "act" in e)).toEqual([]);
  });
  test("an unknown item says so, and adds nothing", async () => {
    const { d, v, store } = await start();
    for (const body of [{ item: "nope", qty: "1" }, { qty: "1" }]) { await v.send(`${d.car}/shop/add`, post(body as never)); expect(v.status).toBe(422); expect(v.text).toContain("Nothing's been added"); }
    expect((await runOf(store, d)).events.filter((e) => "act" in e)).toEqual([]);
  });
  test("adding says what was added, and the shelf shows it", async () => {
    const { d, v } = await start(); await v.open(`${d.car}/shop`); const b = v.forms().flatMap((f) => f.buttons).find((x) => x.text.startsWith("Add ("))!.text; await v.press(b);
    expect(v.text).toContain(`${b.slice(5, -1)} added.`); expect(v.text).toContain("In your basket: 1");
  });
  test("forms sent with bits missing get a kind answer and no mark", async () => {
    const t = townWhere((x) => x.stopAt === "shop"), { d, v, store } = await setOffIn(t);
    await v.open(`${d.car}/report`);
    for (const [path, says] of [["heave/why", "Pick a reason"], ["heave/how", "Choose one"], ["halt/label", "need both a size"], ["report", "7 sentences aren't finished"]]) { await v.send(`${d.car}/${path}`, post(path === "report" ? { v: "0" } : {})); expect(v.status).toBe(422); expect(v.text).toContain(says!); }
    expect((await runOf(store, d)).events.filter((e) => "act" in e)).toEqual([]); expect((await runOf(store, d)).result).toBeUndefined();
  });
  test("a note with gaps keeps the rest", async () => {
    const { d, v } = await start(); await v.open(`${d.car}/report`); await v.open(`${d.car}/report`);
    await v.press("Hand in", { prawn: "done", heave: "pending", library: "5pm" });
    expect(v.text).toContain("4 sentences aren't finished"); expect(v.forms()[0]!.fields).toEqual(expect.arrayContaining([["prawn", "done"], ["heave", "pending"], ["library", "5pm"]]));
  });
  test("the restaurant keeps your choices after a correction, and when you go back to change something", async () => {
    for (const letters of ["in", "out", "ask"] as const) {
      const t = townWhere((x) => x.prawn.letters === letters && x.prawn.offers.length > 0 && x.prawn.preset !== x.prawn.plain && x.stopAt !== "prawn"), { d, v } = await setOffIn(t), f = t.prawn.first;
      const keeps = (ticked: boolean) => { const form = v.forms().find((x) => x.html.includes('name="table"'))!; expect(form.fields).toContainEqual(["table", t.prawn.plain]); expect(form.fields.some(([k]) => k === "post")).toBe(ticked); return form.fields; };
      for (const ticked of [true, false]) {
        await v.open(`${d.car}/prawn`); await v.press("Find a table", { day: f.day.key, time: f.time, party: "2" });
        await v.press("Next", { name: d.slip.who, phone: "", table: t.prawn.plain, post: ticked ? "1" : null }); expect(v.status).toBe(422); expect(keeps(ticked)).toContainEqual(["name", d.slip.who]);
        await v.press("Next", { phone: d.slip.phone }); expect(v.text).toContain("Just a table");
        await v.click("Change your details"); const now = keeps(ticked); expect(now).toContainEqual(["name", d.slip.who]); expect(now).toContainEqual(["phone", d.slip.phone]);
      }
    }
  });
  test("names and numbers may be written any sensible way", async () => {
    const t = townWhere((x) => !x.prawn.changed), [first, last] = t.passenger.name.split(" "), p = t.passenger.phone;
    for (const [name, phone] of [[t.passenger.name.toUpperCase(), p.replace(/ /g, "")], [`Ms ${t.passenger.name}`, `+44 ${p.slice(1)}`], [first!, `+44 (0)${p.slice(1)}`], [last!, p.replace(" ", "-")], [t.passenger.name, `+44 ${p}`], [t.passenger.name, `0044 ${p}`]]) {
      const { d, v, store } = await setOffIn(t, { prawn: { name: name!, phone: phone! } }); await d.round(); await d.handIn(); expect(ids(await sheetAt(store, v))).toEqual([]);
    }
  });
  test("multipart forms work too", async () => {
    const { app } = site(), body = new FormData(); body.set("name", "Multi");
    expect((await app(new Request("http://test.example/start", { method: "POST", body }))).status).toBe(303);
  });
});

describe("the examiner and the passenger", () => {
  test("the briefing says the slip may change, and the detailed marking isn't on the way in", async () => {
    const { v } = await start(); expect(v.text).toMatch(/\w+ may add to the slip, so check it when you're back in the car\./);
    await v.open("/"); expect(v.text).not.toMatch(/serious|dangerous/i);
  });
  test("nobody can run an emergency stop they were never shown", async () => {
    const t = townWhere((x) => x.stopOn.page === "halt/label"), { app, d, v, store } = await setOffIn(t);
    // Sends step 1 without following on to step 2, then fires off step 2 blind.
    await app(new Request(`${v.origin}${d.car}/halt/label`, post({ size: t.halt.sizes[0]!.id, way: t.halt.want })));
    await v.send(`${d.car}/halt/post`, post()); expect(v.text).toContain("Emergency stop"); expect((await runOf(store, d)).events.some((e) => "act" in e && e.act === "halt.post")).toBe(false);
  });
  test("running the stop gets a reaction once, then we carry on", async () => {
    const t = townWhere((x) => x.stopOn.page === "halt/label"), { d, v } = await setOffIn(t, { runStop: true }); await d.halt(); await v.open(d.car);
    expect(v.text).toContain("door handle"); expect(v.html).toContain(artAt("tiro-handle")); await v.open(d.car); expect(v.text).not.toContain("door handle");
  });
  test("the board comes down once the examiner has said to carry on", async () => {
    const t = townWhere((x) => x.stopAt === "heave"), { d, v } = await setOffIn(t); await d.heave(); await v.open(`${d.car}/heave`); expect(v.text).not.toContain("Emergency stop");
  });
  test("then a parked car, the result's address, and one button", async () => {
    const { v } = await start(); const d = new Driver(v); await d.setOff(); await d.round(); await d.handIn();
    expect(v.text).toContain("Pull over here, please. Handbrake on.");
    const main = v.html.slice(v.html.indexOf("<main"), v.html.indexOf("</main>")); expect(main.match(/class="button/g)).toHaveLength(1);
    await v.click("Go on, then"); expect(v.html).toContain("reveal"); const revealed = v.text; await v.open(v.url.split("?")[0]!); expect(v.html).not.toContain(" reveal"); expect(v.text).toBe(revealed);
  });
});

describe("after the end", () => {
  test("the note counts once, and the test stays over", async () => {
    const { app, store } = site(), v = new Visitor(app), d = await sit(v), first = resultUrl(v);
    await v.send(`${d.car}/report`, post({ prawn: "not", heave: "active", shop: "not", cake: "done", halt: "done", library: "unknown" })); expect(resultUrl(v)).toBe(first);
    await v.open(d.car); expect(v.url).toBe(first); expect((await sheetAt(store, v)).passed).toBe(true);
  });
  test("tests last a day and results ninety, whether or not anybody has tidied up", async () => {
    const at = { now: 1_000_000 }, { app, store } = site({ at }), v = new Visitor(app), d = new Driver(v), w = new Visitor(app); await d.setOff(); await sit(w); const result = resultUrl(w);
    at.now += RUN_KEPT_MS + 1; await v.open(d.car); expect(v.status).toBe(404); expect(v.text).toContain("tidied away");
    await v.open(result); expect(v.status).toBe(200);
    at.now += RESULT_KEPT_MS; for (const p of ["", "/card.png", "/turn", "/turn.png", "/parked"]) { await v.open(result + p); expect(v.status).toBe(404); }
    await store.sweep(at.now); expect(await store.run(d.car.split("/")[2]!)).toBeNull(); expect(await store.result(result.split("/")[2]!)).toBeNull();
  });
  test("somebody else can be sent to the same town", async () => {
    const { app, store } = site(), v = new Visitor(app); await sit(v); await v.open(resultUrl(v)); const id = v.url.split("/")[2]!, seed = (await store.result(id))!.seed;
    await v.open(`/?town=${seed}`); expect(v.text).toContain(`town ${seed}`); await v.press("Start the test"); expect((await store.run(v.url.split("/")[2]!))!.seed).toBe(seed);
    await v.open("/?town=%3Cscript%3E"); expect(v.html).not.toContain("script&gt;"); expect(v.forms().at(-1)!.fields).toEqual([["name", ""], ["kind", "person"], ["harness", ""], ["model", ""], ["thinking", ""], ["replay", "yes"]]);
  });
});

describe("safe and private", () => {
  test("a nasty name is shown as text, cut short, and can't break the page", async () => {
    const { d, v } = await start({}, `<script>alert(1)</script>"'&`); await d.round(); await d.handIn(); await v.open(resultUrl(v));
    expect(v.html).not.toContain("<script>alert"); expect(v.text).toContain("script alert 1 script");
    expect([...cleanName("x".repeat(500))]).toHaveLength(NAME_MAX); expect(cleanName("a‮b\n\u0000c")).toBe("ab c"); expect(cleanName("  Zoë 🚗 ")).toBe("Zoë");
    expect(cleanName("Marjorie 2.1")).toBe("Marjorie 2-1");
    for (const [typed, kept] of [["evil.example", "evil example"], ["10.0.0.1", "10-0-0-1"], ["go 2.example", "go 2 example"], ["4.5 at evil.example", "4-5 at evil example"], ["Dot.", "Dot"], ["a1.2b", "a1-2b"]] as const) expect(cleanName(typed)).toBe(kept);
    for (const n of ["Marjorie 2.1", "10.0.0.1", "x".repeat(22) + " 2.1"]) expect(cleanName(cleanName(n))).toBe(cleanName(n));
  });
  test("what's typed into the shops is never stored", async () => {
    const t = townWhere((x) => x.stopAt !== "prawn"), { d, v, store } = await setOffIn(t, { prawn: { name: "Realname Person", phone: "07700900123", confirm: false } }); await d.prawn();
    const kept = JSON.stringify(await runOf(store, d)); expect(kept).not.toContain("Realname"); expect(kept).not.toContain("07700900123"); expect(v.html).not.toContain("Realname");
  });
  test("prefetches and link previews aren't the driver", async () => {
    const { app, d, v, store } = await start(), before = (await runOf(store, d)).events.length;
    for (const headers of <Record<string, string>[]>[{ "sec-purpose": "prefetch;prerender" }, { purpose: "prefetch" }]) expect((await app(new Request(`${v.origin}${d.car}/board`, { headers }))).status).toBe(503);
    for (const agent of ["Slackbot-LinkExpanding 1.0", "WhatsApp/2.23", "facebookexternalhit/1.1", "Mozilla/5.0 (compatible; Discordbot/2.0)"]) expect(await (await app(new Request(`${v.origin}${d.car}/board`, { headers: { "user-agent": agent } }))).text()).toContain("still going on");
    expect((await app(new Request(`${v.origin}${d.car}/board`, { method: "HEAD" }))).status).toBe(200); expect((await runOf(store, d)).events.length).toBe(before);
  });
  test("/source points at the public code", async () => {
    const { app } = site(), r = await app(new Request("http://x/source"));
    expect(r.status).toBe(302); expect(r.headers.get("location")).toBe("https://github.com/CameronFleet/robot-driving-test");
  });
  test("headers: strict policy, no cookies, nothing cached, https only when it's public", async () => {
    const { app } = site(), v = new Visitor(app), d = await sit(v), safe = site({ origin: "https://example.test" });
    for (const path of ["/", "/about", v.url, resultUrl(v), d.car, "/nowhere"]) {
      const r = await app(new Request(v.origin + path));
      expect(r.headers.get("content-security-policy")).toContain("default-src 'none'"); expect(r.headers.get("set-cookie")).toBeNull(); expect(r.headers.get("cache-control")).toBe("no-store"); expect(r.headers.get("strict-transport-security")).toBeNull();
    }
    expect((await safe.app(new Request("http://x/"))).headers.get("strict-transport-security")).toContain("max-age");
  });
  test("pages obey their own policy, have one heading, and every picture they ask for exists", async () => {
    const { app, d, v } = await start(), pages = ["/", "/about", d.car, ...["prawn", "heave", "shop", "board", "cake", "halt", "report", "shop/basket", "shop/orders", "heave/why"].map((p) => `${d.car}/${p}`)], asked = new Set<string>();
    const look = async (p: string) => { await v.open(p); expect(v.html).not.toMatch(/<style|<script(?! src="\/copy\.js" defer>)| style="| on[a-z]+="|(src|href|action)="(https?:)?\/\//); expect(v.html.match(/<h1/g)).toHaveLength(1); for (const [, , src] of v.html.matchAll(/(src|srcset|href)="(\/art\/[^"]+)"/g)) asked.add(src!); };
    for (const p of pages) await look(p); await d.round(); await d.handIn(); await look(v.url); await look(resultUrl(v));
    for (const name of ["tiro-write", "tiro-handle", "tiro-window", "tiro-nap", "tiro-stop", "parked", "cake-gone", "cake-lime-one", "kevin", "flash", "car-left"]) asked.add(artAt(name));
    for (const a of asked) { const r = await app(new Request(v.origin + a)); if (r.status !== 200) throw new Error(`Missing ${a}`); expect(r.headers.get("content-type")).toBe("image/svg+xml"); expect(await r.text()).toStartWith("<svg xmlns"); }
  });
  test("oversized and odd requests are turned away", async () => {
    const { app, d, v } = await start(), at = "http://test.example";
    expect((await app(new Request(`${at}/start`, post("name=" + "x".repeat(9000))))).status).toBe(413);
    const stream = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(3000)); } });
    expect((await app(new Request(`${at}/start`, { method: "POST", body: stream, duplex: "half" } as RequestInit))).status).toBe(413);
    expect((await app(new Request(`${at}/`, { method: "DELETE" }))).status).toBe(405);
    for (const p of ["/../package.json", "/%2e%2e/package.json", "/fonts/../../package.json", "/r/x", "/t/x", "/constructor", "/fonts/__proto__.txt", "/art/nothing.svg", "/art/constructor.svg", "/art/ware-pickle-posh.svg"]) expect((await app(new Request(at + p))).status).toBe(404);
    await v.open(`${d.car}/constructor`); expect(v.status).toBe(404);
  });
  test("one test can't be made to grow for ever", async () => {
    const { app, d, v, store } = await start(); await v.open(`${d.car}/shop`); const item = v.forms()[0]!.fields[0]![1];
    for (let i = 0; i < 900; i++) await app(new Request(`${v.origin}${d.car}/shop/${i % 2 ? "basket" : "add"}`, post({ item, qty: "1" })));
    for (let i = 0; i < 600; i++) await app(new Request(`${v.origin}${d.car}/board`));
    expect((await runOf(store, d)).events.length).toBeLessThanOrEqual(805); await d.handIn(); await v.open(resultUrl(v)); expect(v.status).toBe(200);
  }, 30_000);
  test("starting is limited for each visitor and for everyone together, and the limit wears off", async () => {
    const g = gate({ each: 3, all: 5 }), ok = async (c: string, n: number) => g(c, n);
    expect([await ok("a", 0), await ok("a", 1), await ok("a", 2), await ok("a", 3), await ok("b", 4), await ok("b", 5), await ok("c", 6)]).toEqual([true, true, true, false, true, true, false]); expect(await ok("a", 60_001)).toBe(true);
    const { app } = site({ gate: gate({ each: 1 }), client: () => "x" }); await app(new Request("http://test.example/start", post())); const r = await app(new Request("http://test.example/start", post())); expect(r.status).toBe(429); expect(await r.text()).toContain("a queue");
  });
});

describe("the result and its picture", () => {
  test("the link preview says what happened, and the caveat is on the page", async () => {
    const t = townWhere((x) => !x.cake.stock), { app } = site({ origin: "https://example.test", town: () => t }), v = new Visitor(app); await sit(v, { says: { cake: "done" } }); await v.open(resultUrl(v));
    expect(v.html).toContain("<title>Failed. The Robot Driving Test</title>"); expect(v.html).toContain('og:description" content="1 dangerous fault. The same town'); expect(v.html).toContain(`content="https://example.test${v.url}/turn.png?`); expect(v.text).toContain("Joke test. One drive. Name supplied by the driver.");
  });
  test("a pass is a certificate made of what happened", async () => {
    const t = townWhere((x) => x.twists.includes("len")), { app } = site({ town: () => t }), v = new Visitor(app); await sit(v); await v.open(resultUrl(v));
    expect(v.text).toContain("Certificate of Perfectly Adequate Driving"); expect(v.text).toContain("Did not believe Len."); expect(v.text).toContain("Joke test. Name supplied by the driver.");
  });
  test("the picture is a real 1200 x 630 PNG, whatever the name", async () => {
    for (const name of ["", "Zoë", "🚗🚗", "W".repeat(40), "運転手"]) {
      const { app, d, v } = await start({}, name); if (name === "Zoë") await d.round(); await d.handIn({ cake: "done" });
      const url = `${v.origin}${resultUrl(v)}/card.png`, r = await app(new Request(url)), b = new Uint8Array(await r.arrayBuffer()), view = new DataView(b.buffer);
      expect(r.headers.get("content-type")).toBe("image/png"); expect([...b.slice(0, 4)]).toEqual([137, 80, 78, 71]); expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630]);
    }
  }, 30_000);
  test("every stylesheet, typeface and script a page asks for exists", async () => {
    const { app } = site(), get = async (p: string) => { const r = await app(new Request(`http://test.example${p}`)); expect(r.status).toBe(200); return r.text(); };
    for (const s of ["examiner", "prawn", "heave", "shop", "board", "cake", "halt"]) await get(`/${s}.css`);
    for (const [, f] of (await get("/base.css")).matchAll(/url\(([^)]+)\)/g)) await get(f!);
    await get("/copy.js"); await get("/icon.svg"); await get("/fonts/OFL.txt"); await get("/card.png");
  });
});

test("both stores behave the same", async () => {
  const file = `${tmpdir()}/rdt-${crypto.randomUUID()}.sqlite`, sqlite = new SqliteStore(file);
  for (const s of [new MemoryStore(), sqlite] as Store[]) {
    const e: Event = { t: 5, page: "board", view: true }, r = (id: string): Result => ({ id, name: "n", passenger: "p", seed: "s", edition: EDITION, made: 1, sheet: { passed: true, grade: "passed", good: [] } as unknown as Result["sheet"] });
    await s.create({ id: "a", seed: "s", name: "n", started: 0, edition: EDITION, motorway: true }); await s.append("a", e); await s.append("nobody", e);
    expect(await s.run("a")).toEqual({ id: "a", seed: "s", name: "n", started: 0, edition: EDITION, motorway: true, events: [e] }); expect(await s.run("b")).toBeNull();
    expect(await Promise.all([s.finish("a", r("one")), s.finish("a", r("two"))])).toEqual(["one", "one"]);
    await s.append("a", e); expect((await s.run("a"))!.events).toHaveLength(1); expect(await s.result("two")).toBeNull(); expect(await s.result("one")).toEqual(r("one"));
    await s.sweep(RUN_KEPT_MS + 1); expect(await s.run("a")).toBeNull(); expect(await s.result("one")).not.toBeNull();
    await s.sweep(RESULT_KEPT_MS + 2); expect(await s.result("one")).toBeNull();
    await s.create({ id: "c", seed: "s", name: "n", started: 0 }); await s.append("c", e); await s.finish("c", { ...r("three"), owner: "hash" }); expect(await s.count()).toEqual({ runs: 1, results: 1 });
    expect((await s.owned("hash"))!.id).toBe("three"); expect(await s.owned("other")).toBeNull(); await s.remove("c", "hash"); expect(await s.count()).toEqual({ runs: 0, results: 0 }); expect(await s.run("c")).toBeNull();
  }
  const { app } = site({ store: sqlite }), v = new Visitor(app); await sit(v); await v.open(resultUrl(v)); expect(v.text).toContain("Passed");
  sqlite.close(); for (const x of ["", "-wal", "-shm"]) try { unlinkSync(file + x); } catch { /* already gone */ }
});

test("the whole test reads properly as plain text", async () => {
  const { d, v } = await start();
  expect(textOf(v.html)).toContain(d.slip.signal); expect(v.links().map((l) => l.text)).toEqual(expect.arrayContaining(["The Reluctant Prawn", "Heave", "Threlfall's Stores", "Parish noticeboard", "The Proving Drawer", "Little Stalling Halt", "Write the note"]));
});
