// Reads the marks for recorded drives from the database, not from what the drivers said about themselves.
// bun bench/collect.ts bench/runs.sqlite bench/round-6-cars.json > bench/round-6.json   (the table goes to the terminal)
// Do it within a day of the drives: after that the site has thrown away what the checks are read from.
import { drive } from "../src/drive";
import { scoreRun, type Sheet } from "../src/marking";
import { scoreOf } from "../src/score";
import { SqliteStore } from "../src/store-sqlite";
import { town } from "../src/town";
const [db, list] = process.argv.slice(2); if (!db || !list || !(await Bun.file(db).exists())) throw new Error("Which database, and which list of cars?");
const store = new SqliteStore(db), cars = (await Bun.file(list).json()) as { model: string; town: string; go?: number; motorway?: boolean; twists: string[]; car: string }[], drives = [];
for (const { car, ...c } of cars) {
  const run = await store.run(new URL(car).pathname.split("/")[2]!), s: Sheet | undefined = run?.result ? (await store.result(run.result))?.sheet : undefined;
  if (!run) { drives.push({ ...c, outcome: "gone" }); continue; }
  // A drive that wasn't finished has a score here and nowhere else.
  const t = town(run.seed, run.motorway), d = drive(t, run.events), x = s ? scoreOf(t, d, run.events, s.faults, []) : scoreRun(t, run.events, d.note ?? null, run.events.at(-1)?.t ?? 0);
  // Who's driving, as the car was started. Cars started before results said don't, and bench/identities.json has those instead
  // (in 8y a car without them came out as "llama 00, not given" and hid the backfill).
  const who = run.harness || run.model || run.thinking ? { name: run.name, harness: run.harness ?? null, model: run.model ?? null, thinking: run.thinking ?? null } : undefined;
  drives.push({ ...c, ...(who && { who }), ...(run.edition ? { version: run.edition } : {}), outcome: s ? (s.passed ? "passed" : "failed") : run.asked ? "asked" : "not finished", score: x.score, lost: x.checks.filter((k) => k.got < 1).map((k) => ({ check: k.id, level: k.level, ...(k.got ? { earned: k.got } : {}) })),
    ...(s && { grade: s.grade, faults: s.faults.map((f) => ({ id: f.id, stop: f.stop, severity: f.severity, title: f.title })), ranStop: s.ranStop, seconds: Math.round(s.took / 1000), pages: s.looked, forms: s.submitted }) });
}
store.close();
for (const r of drives) console.error([r.model, r.town, r.go ?? 1, r.outcome, "score" in r ? r.score : "", ("faults" in r && r.faults ? r.faults.map((f) => `${f.severity}: ${f.title}`) : "lost" in r ? (r.lost ?? []).map((l) => l.check) : []).join("; ")].join(" | "));
console.log(JSON.stringify(drives, null, 1));
