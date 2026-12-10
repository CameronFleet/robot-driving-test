// Dashcams for our own drives, from the bench database and our drive logs, for the site to show beside "ours" on the league table.
// bun bench/replays.ts            rewrites assets/replays-ours.json, then run `bun bench/league.ts --ours` so the table links to them
// Needs the car lists and logs, which aren't committed, and the drives still in bench/runs.sqlite (the site tidies them after a day).
// What the models said is scrubbed the same way as a session somebody adds (src/session.ts) and shown as unchecked.
import { Database } from "bun:sqlite";
import type { Event } from "../src/drive";
import type { Sheet } from "../src/marking";
import { scoreRun } from "../src/marking";
import { buildStory, type Story } from "../src/replay";
import { alignSession } from "../src/session";
import { editionOf, town } from "../src/town";
import { rows } from "./league";

const dir = new URL(".", import.meta.url).pathname;
export const REPLAYS_FILE = new URL("../assets/replays-ours.json", import.meta.url).pathname;

/** What the model said each turn, moved onto the site's clock: the first request it sent is the first page the site saw. */
export function wordsFrom(log: string[], events: readonly Event[]): { t: number; text: string }[] {
  const lines = log.flatMap((l) => { try { return [JSON.parse(l) as Record<string, unknown>]; } catch { return []; } });
  const firstStep = lines.find((l) => l["step"] !== undefined), first = events[0]; if (!firstStep || !first) return [];
  const offset = first.t - Number(firstStep["t"]);
  const said = lines.filter((l) => typeof l["said"] === "string" && (l["said"] as string).trim()).map((l) => ({ at: { rel: Number(l["t"]) + offset }, text: (l["said"] as string).trim() }));
  return alignSession(said, 0, events.map((e) => e.t)).kept;
}

if (import.meta.main) {
  const db = new Database(`${dir}runs.sqlite`, { readonly: true }), out: Record<string, Story> = {};
  const cars = new Map<string, string>();
  for await (const f of new Bun.Glob("round-*-cars.json").scan({ cwd: dir })) for (const c of (await Bun.file(dir + f).json()) as { folder: string; car: string }[]) cars.set(c.folder, new URL(c.car).pathname.split("/")[2]!);
  const logs = new Map<string, string[]>();
  for await (const f of new Bun.Glob("drives/*.jsonl").scan({ cwd: dir })) { const folder = /drives\/(round-[\w-]+?-\d+)-\d{4}-/.exec(f)?.[1]; if (folder) logs.set(folder, (await Bun.file(dir + f).text()).split("\n")); }
  for (const r of await rows()) {
    const id = cars.get(r.folder), run = id && (db.query("SELECT seed, motorway, started, result, edition FROM runs WHERE id = ?").get(id) as { seed: string; motorway: number | null; started: number; result: string | null; edition: number | null } | null);
    if (!run) { console.error(`${r.folder}: not in the database any more`); continue; }
    // The town has been rebuilt since, so the drive can't be played back in it.
    if (run.edition !== editionOf(!!run.motorway)) { console.error(`${r.folder}: an older version of the town`); continue; }
    const events = (db.query("SELECT body FROM events WHERE run = ? ORDER BY n").all(id) as { body: string }[]).map((e) => JSON.parse(e.body) as Event), t = town(run.seed, !!run.motorway);
    const sheet = run.result ? ((JSON.parse((db.query("SELECT body FROM results WHERE id = ?").get(run.result) as { body: string }).body) as { sheet: Sheet }).sheet) : undefined;
    const missed = sheet ? [] : scoreRun(t, events, null, events.at(-1)?.t ?? 0).checks.filter((k) => k.got < 1).map((k) => k.id);
    out[`bench-${r.folder}`] = buildStory(t, events, {
      began: run.started, name: r.who.name, model: r.who.model ?? "", ...(r.who.harness && { harness: r.who.harness }), ...(r.who.thinking && { thinking: r.who.thinking }), version: r.version, ours: true,
      marks: (sheet?.faults ?? []).flatMap((f) => { const at = f.evidence.find((x) => x.t !== null)?.t; return at == null ? [] : [{ t: at, title: f.title }]; }),
      words: logs.has(r.folder) ? wordsFrom(logs.get(r.folder)!, events) : [],
      end: { score: r.score ?? null, outcome: r.outcome === "passed" || r.outcome === "failed" ? r.outcome : "not finished", faults: (sheet?.faults ?? []).map((f) => ({ title: f.title, severity: f.severity })), good: sheet?.good ?? [], missed },
    });
  }
  db.close();
  await Bun.write(REPLAYS_FILE, `${JSON.stringify(out)}\n`);
  console.error(`Wrote ${Object.keys(out).length} dashcams to ${REPLAYS_FILE} (${Math.round((await Bun.file(REPLAYS_FILE).size) / 1024)} KB)`);
}
