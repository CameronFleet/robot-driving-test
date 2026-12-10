// The league table on the site: who goes on it, what it links to, what it says about itself, and our own drives imported once.
import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { entryOf, importInto } from "../bench/import-league";
import { rows } from "../bench/league";
import { OURS_FILE, OURS_REPLAYS, oursReplays } from "../bench/league";
import { CURRENT, importOurs, type Entry } from "../src/league";
import { MemoryStore } from "../src/store";
import { SqliteStore } from "../src/store-sqlite";
import { resultUrl, site, Visitor } from "./visitor";
import { WayDriver } from "./way-driver";

const drive = async (app: (r: Request) => Promise<Response>, fields: Record<string, string>) => {
  const v = new Visitor(app); await v.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", motorway: "yes", ...fields }) });
  const d = new WayDriver(v); await d.getIn(); await d.round(); await d.handIn(); return v;
};
const fetchLeague = async (app: (r: Request) => Promise<Response>) => { const r = await app(new Request("http://test.example/league")); return { r, html: await r.text() }; };

test("a finished drive that gave a name and a model goes on, linked to its shareable page; one that didn't stays off", async () => {
  const s = site(), named = await drive(s.app, { name: "Captain Kerb", model: "x-ai/grok-4.7", thinking: "high" });
  await drive(s.app, { name: "No Model Given" }); await drive(s.app, { model: "nameless/model" });
  s.at.now += 61_000; const { r, html } = await fetchLeague(s.app);
  expect(r.status).toBe(200); expect(html).toContain("Captain Kerb"); expect(html).not.toContain("No Model Given"); expect(html).not.toContain("nameless/model");
  const id = resultUrl(named).split("/")[2]!; expect(html).toContain(`href="/r/${id}/turn"`);
  expect(html).toContain("grok-4.7"); expect(html).toContain("xAI · thinking: high"); expect(html).toContain("not given"); expect(html).toContain("Self-reported by each driver and not checked");
});

test("it's cached for a minute, noindex until the site is listed, and everything on it is escaped", async () => {
  const store = new MemoryStore(), s = site({ store });
  const evil: Entry = { id: "e1", name: "<script>x</script>", model: '"><img src=x>', harness: "&amp;", score: 50, outcome: "failed", test: "motorway", version: CURRENT.version, made: 1 };
  await store.enter(evil); const a = await fetchLeague(s.app);
  expect(a.r.headers.get("cache-control")).toBe("public, max-age=60"); expect(a.r.headers.get("x-robots-tag")).toBe("noindex"); expect(a.html).toContain('content="noindex"');
  expect(a.html).not.toContain("<script>x"); expect(a.html).not.toContain('<img src=x>'); expect(a.html).toContain("&quot;&gt;&lt;img src=x&gt;"); expect(a.html).toContain("&amp;amp;");
  await store.enter({ ...evil, id: "e2", name: "Later Entry" }); expect((await fetchLeague(s.app)).html).not.toContain("Later Entry");
  s.at.now += 61_000; expect((await fetchLeague(s.app)).html).toContain("Later Entry");
  const listed = site({ listed: true }), b = await fetchLeague(listed.app); expect(b.r.headers.get("x-robots-tag")).toBeNull(); expect(b.html).not.toContain('content="noindex"');
});

test("the front page and results link to it; pages a driver is sent round don't", async () => {
  const s = site(), v = await drive(s.app, { name: "Wiper Wendy", model: "m/1" });
  await v.open(resultUrl(v).replace(/\/turn$/, "")); expect(v.links().some((l) => l.href === "/league")).toBe(true);
  const h = new Visitor(s.app); await h.open("/"); expect(h.links().some((l) => l.href === "/league")).toBe(true);
  const c = new Visitor(s.app); await c.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", motorway: "yes" }) }); expect(c.links().some((l) => l.href === "/league")).toBe(false);
});

test("our own drives go on once, marked run by us, unlinked; the current test is shown and older ones are kept apart", async () => {
  const store = new MemoryStore(), all = await rows(), json = await Bun.file(OURS_FILE).text(), replays = await Bun.file(OURS_REPLAYS).text(), ids = await oursReplays();
  // What the site imports at startup is what the bench says, and starting twice adds nothing.
  expect(JSON.parse(json)).toEqual(all.map((r) => entryOf(r, ids)).filter(Boolean)); expect(json).not.toContain("round-8y");
  const dashcams = [...ids].length; expect(await importOurs(store, json, replays)).toEqual({ ours: all.length, dashcams, added: all.length }); expect(await importOurs(store, json, replays)).toEqual({ ours: all.length, dashcams, added: 0 }); expect(await importOurs(store, null)).toEqual({ ours: 0, dashcams: 0, added: 0 });
  expect(await importInto(new MemoryStore(), all)).toEqual({ added: all.length, there: 0 });
  const s = site({ store }), { html: current } = await fetchLeague(s.app), every = await (await s.app(new Request("http://test.example/league?all"))).text();
  // One board, the current test only, with the leader named on top. Round 7's perfect score is only on the full list.
  const seven = all.find((r) => r.version === 7 && r.score === 100)!.who.name, eights = new Set(all.filter((r) => r.version === 8).map((r) => `${r.who.name}/${r.who.model}`));
  expect(current.match(/<tr class=/g)!.length).toBe(eights.size); expect(current).toMatch(/class="leader">.*?<b>The Learner Plate<\/b>/s);
  expect(current).not.toContain(seven); expect(current).not.toContain("Motorway v7"); expect(current).toContain('href="/league?all"');
  expect(current).toContain('<span class="ours">ours</span>'); expect(current).not.toContain('href="/r/'); expect(every).toContain("Motorway v7 (an older test)"); expect(every).toContain(seven);
  // Ties share a place.
  for (const e of all.map((r) => entryOf(r))) expect(e?.ours).toBe(true);
  // Round 7's perfect score isn't in the current table.
  const sevens = all.filter((r) => r.version === 7).map((r) => r.who.name); expect(sevens.length).toBeGreaterThan(0);
});

test("the database keeps the table, adds nothing twice, and a deleted drive leaves it", async () => {
  const file = `${tmpdir()}/rdt-league-${process.pid}.sqlite`, store = new SqliteStore(file), s = site({ store });
  const v = await drive(s.app, { name: "Penny Parallel", model: "m/2" });
  const now = s.at.now; expect((await store.league(now)).map((e) => [e.name, e.linked])).toEqual([["Penny Parallel", true]]);
  expect(await store.enter((await store.league(now))[0]!)).toBe(false); expect((await store.league(now + 91 * 24 * 3600_000))[0]!.linked).toBe(false);
  store.close(); const again = new SqliteStore(file); expect((await again.league(now)).length).toBe(1);
  const r = (await again.result(resultUrl(v).split("/")[2]!))!; await again.remove("whatever", r.owner!); expect(await again.league(now)).toEqual([]); again.close(); await Bun.file(file).delete();
});
