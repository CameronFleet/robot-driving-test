// The bench side of who's driving: made-up names, cars started with all four things, the driver's thinking setting, and the league table.
import { expect, test } from "bun:test";
import { best, CURRENT, page, rows, type Row, type Who } from "../bench/league";
import { FUN_NAMES, funName } from "../bench/names";
import { startCars } from "../bench/start";
import { cleanName } from "../src/name";
import { blocked } from "../src/driver";

test("made-up names fit the site's rules, and the same run and model always get the same one", () => {
  for (const n of FUN_NAMES) { expect(cleanName(n)).toBe(n); expect(blocked(n)).toBe(false); }
  expect(funName("round-9", "deepseek/x")).toBe(funName("round-9", "deepseek/x"));
  const taken = new Set<string>(), got = ["a", "b", "c", "d", "e"].map((m) => { const n = funName("r", m, taken); taken.add(n); return n; });
  expect(new Set(got).size).toBe(5);
});

test("starting cars sends the name, harness, exact model and thinking with each one", async () => {
  const sent: URLSearchParams[] = [];
  const fake = (async (_u: string, init: RequestInit) => { sent.push(init.body as URLSearchParams); return new Response(null, { status: 303, headers: { location: `/t/car${sent.length}` } }); }) as unknown as typeof fetch;
  const cars = await startCars("http://127.0.0.1:1", { round: "round-9", towns: ["bench000"], labels: ["ds", "ll"], goes: 1, motorway: true, harness: "Tiro's OpenRouter driver", thinking: "provider default", ids: new Map([["ds", "deepseek/deepseek-v4.1-flash"]]) }, fake);
  expect(Object.fromEntries(sent[0]!)).toMatchObject({ kind: "robot", harness: "Tiro's OpenRouter driver", model: "deepseek/deepseek-v4.1-flash", thinking: "provider default", motorway: "yes", town: "bench000" });
  expect(sent[1]!.get("model")).toBe("ll"); expect(cars[0]!.who!.name).not.toBe(cars[1]!.who!.name); expect(cars[1]!.car).toBe("http://127.0.0.1:1/t/car2");
});

test("the league keeps the best drive for each name, harness and model, lists every drive, and escapes what drivers typed", () => {
  const who = (name: string, model: string) => ({ name, harness: "Claude Code", model, thinking: null });
  const all: Row[] = [
    { round: "r1", model: "o", town: "bench000", folder: "a", outcome: "failed", score: 70, version: CURRENT, who: who("Kerb", "opus") },
    { round: "r2", model: "o", town: "bench000", folder: "b", outcome: "passed", score: 100, version: CURRENT, who: who("Kerb", "opus") },
    { round: "r2", model: "s", town: "bench000", folder: "c", outcome: "failed", score: 80, version: CURRENT, who: who("<i>Kerb</i>", "opus") },
  ];
  const b = best(all); expect(b.map((r) => [r.who.name, r.score, r.drives])).toEqual([["Kerb", 100, 2], ["<i>Kerb</i>", 80, 1]]);
  const html = page(all); expect(html).toContain('content="noindex"'); expect(html).not.toContain("<i>Kerb"); expect(html).toContain("not given"); expect(html.match(/<tr>/g)!.length).toBe(2 + 3 + 2);
});

test("each test version has its own table: older, easier versions only with everything asked for, and never ranked with the current one", async () => {
  const old: Row = { round: "round-7", model: "o", town: "bench000", folder: "x", outcome: "passed", score: 100, version: 7, who: { name: "Kerb", harness: "Claude Code", model: "opus", thinking: "default" } };
  const now: Row = { ...old, round: "round-8", folder: "y", score: 83, outcome: "failed", version: CURRENT };
  expect(best([old, now]).length).toBe(2); expect(page([old, now])).not.toContain(">100<"); expect(page([old, now], true)).toContain("Test version 7, older and easier");
  // From what's committed only: the drive logs and car lists aren't, so a clean copy has to do without them.
  const ids = (await Bun.file(new URL("../bench/identities.json", import.meta.url).pathname).json()) as Record<string, Who>, all = await rows();
  expect(ids["round-8dt-bench000-desktop-tiro-1"]).toEqual({ name: "Desktop Tiro", harness: "Claude Code (desktop app)", model: "claude-opus-5-5", thinking: "default" });
  expect(all.find((r) => r.folder === "round-7-bench000-opus-1")!.version).toBe(7); expect(all.find((r) => r.folder === "round-8-bench000-opus-1")!.version).toBe(8);
  for (const w of Object.values(ids)) expect(w.name).not.toMatch(/^(haiku|sonnet|opus) \d\d$/);
  // Round 8y was our driver's fault: void, and on no table.
  expect(Object.entries(ids).filter(([k]) => k.startsWith("round-8y-")).every(([, w]) => !!w.void)).toBe(true); expect(all.some((r) => r.round === "round-8y")).toBe(false);
});

test("ties share a place, and the next one skips", async () => {
  const { ranked } = await import("../src/league");
  expect(ranked([{ score: 100 }, { score: 90 }, { score: 90 }, { score: 50 }, { score: null }]).map((e) => e.rank)).toEqual([1, 2, 2, 4, 5]);
});
