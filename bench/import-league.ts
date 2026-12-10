// Puts our own recorded drives on a site's league table, marked "run by us", so it isn't empty on day one.
// bun bench/import-league.ts <the site's database file>
// Running it again adds nothing: each drive has a fixed id. They aren't linked: their results were on our bench, not on the site.
import type { Entry } from "../src/league";
import { SqliteStore } from "../src/store-sqlite";
import { rows, type Row } from "./league";

/** When each round was driven (bench/README.md). */
const DAYS: Record<string, string> = { "round-7": "2026-12-08", "round-8": "2026-12-09", "round-8x": "2026-12-09", "round-8y": "2026-12-09", "round-8dt": "2026-12-09" };
/** `replays`: the ids of the dashcams there are (assets/replays-ours.json). */
export function entryOf(r: Row, replays: Set<string> = new Set()): Entry | null {
  const day = DAYS[r.round]; if (!day || !r.who.name || !r.who.model) return null;
  return { id: `bench-${r.folder}`, name: r.who.name, ...(r.who.harness && { harness: r.who.harness }), model: r.who.model, ...(r.who.thinking && { thinking: r.who.thinking }), score: r.score ?? null, outcome: r.outcome === "passed" || r.outcome === "failed" ? r.outcome : "not finished", test: "motorway", version: r.version, made: Date.parse(`${day}T12:00:00Z`), ours: true, ...(replays.has(`bench-${r.folder}`) && { replay: `bench-${r.folder}` }) };
}
export async function importInto(store: { enter(e: Entry): Promise<boolean> }, from: Row[]): Promise<{ added: number; there: number }> {
  let added = 0, there = 0; for (const r of from) { const e = entryOf(r); if (e) (await store.enter(e)) ? added++ : there++; }
  return { added, there };
}
if (import.meta.main) {
  const file = process.argv[2]; if (!file || !(await Bun.file(file).exists())) throw new Error("Which database? bun bench/import-league.ts <file>");
  const store = new SqliteStore(file), n = await importInto(store, await rows()); store.close();
  console.error(`Added ${n.added}; ${n.there} were there already.`);
}
