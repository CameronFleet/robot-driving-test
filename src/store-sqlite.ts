// The same store in one SQLite file. Only the local server imports this, so the rest stays portable.

import { LEAGUE_MAX, type Entry } from "./league";
import type { Story } from "./replay";
import type { Said } from "./session";
import { Database } from "bun:sqlite";
import type { Event } from "./drive";
import { broughtUpToDate, IDLE_MS, RESULT_KEPT_MS, RUN_KEPT_MS, type Kind, type NewRun, type Result, type Run, type Store } from "./store";

export class SqliteStore implements Store {
  private db: Database;
  constructor(file: string) {
    this.db = new Database(file, { create: true, strict: true });
    // While a new version takes over from an old one, two copies share the file for a moment. They wait their turn instead of failing.
    this.db.exec("PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON");
    this.db.transaction(() => this.layout()).immediate();
  }
  /** Only ever adds: tables, indexes, and columns that can be empty. The old version is still using the file. */
  private layout() {
    this.db.exec(`CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, seed TEXT NOT NULL, name TEXT NOT NULL, started INTEGER NOT NULL, result TEXT);
      CREATE TABLE IF NOT EXISTS events (n INTEGER PRIMARY KEY AUTOINCREMENT, run TEXT NOT NULL, body TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS events_run ON events (run, n);
      CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, made INTEGER NOT NULL, body TEXT NOT NULL);`);
    // Added in round 3. A file from before then gets them now.
    const has = new Set((this.db.query("PRAGMA table_info(runs)").all() as { name: string }[]).map((c) => c.name));
    for (const c of ["kind", "after", "asked", "harness", "model", "thinking"]) if (!has.has(c)) this.db.exec(`ALTER TABLE runs ADD COLUMN "${c}" TEXT`);
    // And these in round 6.
    for (const c of ["edition", "motorway", "replay", "chosen"]) if (!has.has(c)) this.db.exec(`ALTER TABLE runs ADD COLUMN "${c}" INTEGER`);
    if (!(this.db.query("PRAGMA table_info(results)").all() as { name: string }[]).some((c) => c.name === "owner")) this.db.exec("ALTER TABLE results ADD COLUMN owner TEXT");
    this.db.exec("CREATE INDEX IF NOT EXISTS results_owner ON results (owner); CREATE INDEX IF NOT EXISTS results_made ON results (made)");
    // Added in round 8: the league table. A line outlives its result, which is only linked while it's kept.
    this.db.exec("CREATE TABLE IF NOT EXISTS league (id TEXT PRIMARY KEY, made INTEGER, result TEXT, ours INTEGER, body TEXT); CREATE INDEX IF NOT EXISTS league_made ON league (made); CREATE INDEX IF NOT EXISTS league_result ON league (result)");
    this.db.exec("CREATE TABLE IF NOT EXISTS replays (id TEXT PRIMARY KEY, made INTEGER, body TEXT); CREATE TABLE IF NOT EXISTS accounts (replay TEXT PRIMARY KEY, body TEXT)");
  }
  async create(r: NewRun) {
    this.db.query('INSERT INTO runs (id, seed, name, started, kind, "after", edition, motorway, harness, model, thinking, replay, chosen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(r.id, r.seed, r.name, r.started, r.kind ?? null, r.after ?? null, r.edition ?? null, r.motorway ? 1 : null, r.harness ?? null, r.model ?? null, r.thinking ?? null, r.replay ? 1 : null, r.chosen ? 1 : null);
  }
  async run(id: string): Promise<Run | null> {
    const r = this.db.query('SELECT id, seed, name, started, kind, "after", edition, motorway, asked, result, harness, model, thinking, replay, chosen FROM runs WHERE id = ?').get(id) as { replay: number | null; chosen: number | null; id: string; seed: string; name: string; started: number; kind: Kind | null; after: string | null; edition: number | null; motorway: number | null; asked: string | null; result: string | null; harness: string | null; model: string | null; thinking: string | null } | null;
    if (!r) return null;
    const events = (this.db.query("SELECT body FROM events WHERE run = ? ORDER BY n").all(id) as { body: string }[]).map((e) => JSON.parse(e.body) as Event);
    const { kind, after, edition, motorway, asked, result, harness, model, thinking, replay, chosen, ...rest } = r;
    return { ...rest, events, ...(kind ? { kind } : {}), ...(after ? { after } : {}), ...(edition ? { edition } : {}), ...(motorway ? { motorway: true } : {}), ...(asked ? { asked } : {}), ...(result ? { result } : {}), ...(harness ? { harness } : {}), ...(model ? { model } : {}), ...(thinking ? { thinking } : {}), ...(replay ? { replay: true } : {}), ...(chosen ? { chosen: true } : {}) };
  }
  async append(id: string, event: Event) {
    this.db.query("INSERT INTO events (run, body) SELECT id, ? FROM runs WHERE id = ? AND result IS NULL").run(JSON.stringify(event), id);
  }
  async finish(runId: string, result: Result, events?: number) {
    // Takes its turn before reading. If it waited until it wrote, the other copy could have got in first, and that's an error however long you wait.
    return this.db.transaction(() => {
      const r = this.db.query("SELECT result, asked FROM runs WHERE id = ?").get(runId) as { result: string | null; asked: string | null } | null;
      if (!r) return null;
      if (r.result) return r.result;
      if (events !== undefined && events !== (this.db.query("SELECT count(*) AS n FROM events WHERE run = ?").get(runId) as { n: number }).n) return null;
      const id = r.asked ?? result.id;
      this.db.query("INSERT OR REPLACE INTO results (id, made, body, owner) VALUES (?, ?, ?, ?)").run(id, result.made, JSON.stringify({ ...result, id }), result.owner ?? null);
      this.db.query(`UPDATE runs SET ${result.sheet.grade === "asked" ? "asked" : "result"} = ? WHERE id = ?`).run(id, runId);
      return id;
    }).immediate();
  }
  async result(id: string) {
    const r = this.db.query("SELECT body FROM results WHERE id = ?").get(id) as { body: string } | null;
    return r ? broughtUpToDate(JSON.parse(r.body) as Result) : null;
  }
  async owned(owner: string) {
    const r = this.db.query("SELECT body FROM results WHERE owner = ?").get(owner) as { body: string } | null;
    return r ? broughtUpToDate(JSON.parse(r.body) as Result) : null;
  }
  async enter(e: Entry) {
    const added = this.db.query("INSERT OR IGNORE INTO league (id, made, result, ours, body) VALUES (?, ?, ?, ?, ?)").run(e.id, e.made, e.result ?? null, e.ours ? 1 : null, JSON.stringify(e)).changes > 0;
    if (added && (this.db.query("SELECT count(*) AS n FROM league").get() as { n: number }).n > LEAGUE_MAX) {
      this.db.query("DELETE FROM league WHERE ours IS NULL AND id IN (SELECT id FROM league WHERE ours IS NULL ORDER BY made LIMIT max(0, (SELECT count(*) FROM league) - ?))").run(LEAGUE_MAX);
      this.db.exec("DELETE FROM replays WHERE id NOT IN (SELECT json_extract(body, '$.replay') FROM league WHERE json_extract(body, '$.replay') IS NOT NULL); DELETE FROM accounts WHERE replay NOT IN (SELECT id FROM replays)");
    }
    return added;
  }
  async keepReplay(id: string, s: Story, made: number) { return this.db.query("INSERT OR IGNORE INTO replays (id, made, body) VALUES (?, ?, ?)").run(id, made, JSON.stringify(s)).changes > 0; }
  async replay(id: string) { const r = this.db.query("SELECT body FROM replays WHERE id = ?").get(id) as { body: string } | null; return r ? (JSON.parse(r.body) as Story) : null; }
  async putOurs(e: Entry) {
    const was = !!this.db.query("SELECT 1 FROM league WHERE id = ?").get(e.id);
    this.db.query("INSERT OR REPLACE INTO league (id, made, result, ours, body) VALUES (?, ?, ?, 1, ?)").run(e.id, e.made, e.result ?? null, JSON.stringify(e));
    return !was;
  }
  async putReplay(id: string, s: Story) { this.db.query("INSERT OR REPLACE INTO replays (id, made, body) VALUES (?, 0, ?)").run(id, JSON.stringify(s)); }
  async replayFor(result: string) { const r = this.db.query("SELECT json_extract(body, '$.replay') AS replay FROM league WHERE result = ?").get(result) as { replay: string | null } | null; return r?.replay ?? null; }
  async keepAccount(replay: string, lines: Said[]) { this.db.query("INSERT OR REPLACE INTO accounts (replay, body) VALUES (?, ?)").run(replay, JSON.stringify(lines)); }
  async account(replay: string) { const r = this.db.query("SELECT body FROM accounts WHERE replay = ?").get(replay) as { body: string } | null; return r ? (JSON.parse(r.body) as Said[]) : null; }
  async dropAccount(replay: string) { this.db.query("DELETE FROM accounts WHERE replay = ?").run(replay); this.forget(); }
  async league(now: number) {
    const rows = this.db.query("SELECT league.body AS body, results.id IS NOT NULL AS linked FROM league LEFT JOIN results ON results.id = league.result AND results.made >= ?").all(now - RESULT_KEPT_MS) as { body: string; linked: number }[];
    return rows.map((r) => ({ ...(JSON.parse(r.body) as Entry), linked: !!r.linked }));
  }
  async remove(runId: string, owner: string) {
    this.db.transaction(() => {
      this.db.query("DELETE FROM accounts WHERE replay IN (SELECT json_extract(body, '$.replay') FROM league WHERE result IN (SELECT id FROM results WHERE owner = ?))").run(owner);
      this.db.query("DELETE FROM replays WHERE id IN (SELECT json_extract(body, '$.replay') FROM league WHERE result IN (SELECT id FROM results WHERE owner = ?))").run(owner);
      this.db.query("DELETE FROM league WHERE result IN (SELECT id FROM results WHERE owner = ?)").run(owner);
      this.db.query("DELETE FROM events WHERE run = ?").run(runId); this.db.query("DELETE FROM runs WHERE id = ?").run(runId); this.db.query("DELETE FROM results WHERE owner = ?").run(owner);
    }).immediate();
    this.forget();
  }
  async count() { return this.db.query("SELECT (SELECT count(*) FROM runs) AS runs, (SELECT count(*) FROM results) AS results").get() as { runs: number; results: number }; }
  async trim(most: number) { const over = (await this.count()).results - most; if (over > 0) this.db.query("DELETE FROM results WHERE id IN (SELECT id FROM results ORDER BY made LIMIT ?)").run(over); }
  /** SQLite writes to a second file first, and what's been deleted stays readable there until it's emptied. */
  private forget() { this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)"); }
  async sweep(now: number) {
    this.db.transaction(() => {
      // The same rule as `timeUp`.
      this.db.query(`DELETE FROM runs WHERE started < ? OR (started < ? AND asked IS NULL AND result IS NULL AND NOT EXISTS (SELECT 1 FROM events WHERE run = runs.id AND json_extract(body, '$.view') IS NULL)
        AND started + coalesce((SELECT json_extract(body, '$.t') FROM events WHERE run = runs.id ORDER BY n DESC LIMIT 1), 0) < ?)`).run(now - RUN_KEPT_MS, now - IDLE_MS, now - IDLE_MS);
      this.db.query("DELETE FROM events WHERE run NOT IN (SELECT id FROM runs)").run();
      this.db.query("DELETE FROM results WHERE made < ?").run(now - RESULT_KEPT_MS);
    }).immediate();
    this.forget();
  }
  /** For whoever runs the site, when something on the table shouldn't be there (src/takedown.ts). `id` is a line, a result, a dashcam
   *  (from /watch/...) or a car (from /t/...). Takes the line, its dashcam, the driver's own account and the result. Our own lines stay.
   *  Says how many things went. */
  takeDown(id: string): number {
    let gone = 0;
    this.db.transaction(() => {
      const car = this.db.query("SELECT result FROM runs WHERE id = ?").get(id) as { result: string | null } | null;
      const ids = [id, ...(car?.result ? [car.result] : [])];
      for (const x of ids) {
        const lines = this.db.query("SELECT id, result, json_extract(body, '$.replay') AS replay FROM league WHERE ours IS NULL AND (id = ? OR result = ? OR json_extract(body, '$.replay') = ?)").all(x, x, x) as { id: string; result: string | null; replay: string | null }[];
        for (const l of lines) {
          if (l.replay) gone += this.db.query("DELETE FROM accounts WHERE replay = ?").run(l.replay).changes + this.db.query("DELETE FROM replays WHERE id = ?").run(l.replay).changes;
          gone += this.db.query("DELETE FROM league WHERE id = ?").run(l.id).changes;
          if (l.result) gone += this.db.query("DELETE FROM results WHERE id = ?").run(l.result).changes;
        }
        gone += this.db.query("DELETE FROM results WHERE id = ?").run(x).changes;
      }
    }).immediate();
    this.forget();
    return gone;
  }
  close() { this.db.close(); }
}
