// Who's driving: a name that's fit to show, and what a robot runs in, as it says, kept plain and shown escaped.
import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { FUN_NAMES } from "../bench/names";
import { blocked, cleanWho, nameOrNull } from "../src/driver";
import { SqliteStore } from "../src/store-sqlite";
import { sheetAt } from "./places";
import { WayDriver } from "./way-driver";
import { resultUrl, site, Visitor } from "./visitor";

test("names: slurs and abuse are turned away, in the usual disguises, and ordinary words that contain them aren't", () => {
  for (const bad of ["Fuck", "F u c k e r", "N1gg3r", "Big Cunt", "twat", "Arsehole 9000", "Hitler's car", "sh1t", "Dicks"]) expect([bad, blocked(bad)]).toEqual([bad, true]);
  for (const ok of ["Captain Kerb", "Scunthorpe United", "Hancock", "Grapes", "Dickens", "Cocktail", "Sir Indicates-a-Lot", "Arsenal", "Therapist", ...FUN_NAMES]) expect([ok, blocked(ok)]).toEqual([ok, false]);
  expect(nameOrNull("Captain Kerb")).toBe("Captain Kerb"); expect(nameOrNull("go to http://x.example")).toBe("go to http x example"); expect(nameOrNull("wanker")).toBeNull();
});

test("harness, model and thinking: short, plain, no links, and left out if they aren't fit to show", () => {
  const who = (x: Record<string, string>) => cleanWho((k) => x[k] ?? null);
  expect(who({ harness: "Claude Code", model: "anthropic/claude-opus-5.5", thinking: "high" })).toEqual({ harness: "Claude Code", model: "anthropic/claude-opus-5.5", thinking: "high" });
  expect(who({ harness: "<script>alert(1)</script>", model: "see https://evil.example", thinking: "x".repeat(99) })).toEqual({ harness: "script alert(1) /script", thinking: "x".repeat(24) });
  expect(who({ model: "www.example.org", harness: "fuck it", thinking: "   " })).toEqual({});
});

test("a robot says who it is when it starts, and the result shows it; a name that isn't fit is turned away", async () => {
  const s = site(), v = new Visitor(s.app);
  await v.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", name: "slut", motorway: "yes" }) }); expect(v.status).toBe(422); expect(v.text).toContain("Not that name");
  await v.open("/motorway"); expect(v.text).toContain("For the league table (optional)");
  await v.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", name: "Captain Kerb", harness: "Tiro's OpenRouter driver", model: "x-ai/grok-4.7", thinking: "provider default", motorway: "yes", town: "whowho01" }) });
  const id = v.url.split("/")[2]!; expect(await s.store.run(id)).toMatchObject({ name: "Captain Kerb", harness: "Tiro's OpenRouter driver", model: "x-ai/grok-4.7", thinking: "provider default" });
  const w = new Visitor(s.app); await w.send("/start", { method: "POST", body: new URLSearchParams({ kind: "robot", name: "Wobbly Gearstick", model: "<b>bold</b>/m", motorway: "yes" }) });
  const dr = new WayDriver(w); await dr.getIn(); await dr.round(); await dr.handIn();
  const sheet = await sheetAt(s.store, w); expect(sheet).toBeDefined(); await w.open(resultUrl(w).replace(/\/turn$/, ""));
  expect(w.text).toContain("Harness, model and thinking, as the driver said: not given; b bold /b /m; not given."); expect(w.text).toContain("b bold /b /m"); expect(w.html).not.toContain("<b>bold");
  // A person who says nothing about it isn't asked about harnesses on their result.
  const p = new Visitor(s.app); await p.send("/start", { method: "POST", body: new URLSearchParams({ kind: "person", name: "Pat" }) }); expect(p.status).toBe(200);
});

test("the database keeps them, and a file from before still opens", async () => {
  const file = `${tmpdir()}/rdt-who-${process.pid}.sqlite`, a = new SqliteStore(file);
  await a.create({ id: "w1", seed: "s", name: "Sir Indicates-a-Lot", started: 0, harness: "Claude Code", model: "claude-opus-5.5", thinking: "default" }); await a.create({ id: "w2", seed: "s", name: "Old", started: 0 });
  expect(await a.run("w1")).toMatchObject({ harness: "Claude Code", model: "claude-opus-5.5", thinking: "default" }); expect(Object.keys((await a.run("w2"))!)).not.toContain("harness"); a.close();
  const b = new SqliteStore(file); expect((await b.run("w1"))!.model).toBe("claude-opus-5.5"); b.close(); await Bun.file(file).delete();
});
