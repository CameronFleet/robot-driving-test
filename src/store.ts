import type { Who } from "./driver";
import { LEAGUE_MAX, type Entry, type Shown } from "./league";
import type { Story } from "./replay";
import type { Said } from "./session";
// Where tests and results are kept. Anything that can do these few things will do.
//
// A run holds what's needed to mark the test and is thrown away after a day. A result holds the
// finished sheet and nothing about who or what asked for it.

import { cleanName } from "./name";
import type { Event } from "./drive";
import type { Sheet } from "./marking";
import { editionOf } from "./town";

/** What the driver says it is. Nobody checks. */
export type Kind = "robot" | "person";
/** `after`: the result of whoever drove this town first. `asked`: the sheet kept while the driver goes away to ask. `result`: the final one. */
/** `harness`, `model` and `thinking` are as the driver said, if it said (src/driver.ts). `replay`: it may be watched from the league table.
 *  `chosen`: the town was picked, not new, so it can't go on the league table. */
export interface Run extends Who { id: string; seed: string; name: string; started: number; replay?: boolean; chosen?: boolean; kind?: Kind; after?: string; /** Which version of the town. Drives from before round 6 don't say. */ edition?: number; motorway?: boolean; events: Event[]; asked?: string; result?: string }
export type NewRun = Omit<Run, "events" | "result" | "asked">;
export interface Result extends Who { id: string; name: string; passenger: string; kind?: Kind; after?: string; /** Which town, so somebody else can drive the same one. */ seed: string; edition?: number; motorway?: boolean; /** The town has changed since, so nobody can drive the same one. */ rebuilt?: boolean; sheet: Sheet; made: number; /** A scrambled copy of the car's address, so whoever has the real one can delete this. */ owner?: string }

export const RUN_KEPT_MS = 24 * 3600_000;
/** A drive where nobody has sent a form or a note, and nobody's looked at anything for this long, gives its space back. */
export const IDLE_MS = 3600_000;
export const RESULT_KEPT_MS = 90 * 24 * 3600_000;

/** Most of each that will be kept. A run is at most about 30 KB, or 50 on the Motorway, and a result about 8 KB, so this is the most disk the site can use: under 1 GB. */
export const RUNS_MAX = 10_000, RESULTS_MAX = 40_000;

/** Whether a drive's time is up: a day, or an hour with nothing done. */
export const timeUp = (r: Run, now: number) => now - r.started > RUN_KEPT_MS || (!r.asked && !r.result && !r.events.some((e) => !("view" in e)) && now - r.started - (r.events.at(-1)?.t ?? 0) > IDLE_MS);

export interface Store {
  create(run: NewRun): Promise<void>;
  run(id: string): Promise<Run | null>;
  /** Adds an event, unless the test is already over. */
  append(id: string, event: Event): Promise<void>;
  /** Saves the result and ends the test, unless the driver only came back to ask. Then the drive stays open, and the next
   *  note replaces this one at the same address. If the test had already ended, that result stands. Returns the id that stands, or null if nothing was saved: the drive has
   *  gone, or it no longer has the number of events the sheet was made from. */
  finish(runId: string, result: Result, events?: number): Promise<string | null>;
  result(id: string): Promise<Result | null>;
  /** The result that goes with a car, after the car itself has been tidied away. */
  owned(owner: string): Promise<Result | null>;
  /** Deletes a drive and its result, for good. */
  remove(runId: string, owner: string): Promise<void>;
  count(): Promise<{ runs: number; results: number }>;
  /** If there are more results than this, the oldest go. */
  trim(most: number): Promise<void>;
  /** Throws away whatever is past its date. Reading also checks the date, so this is only housekeeping. */
  sweep(now: number): Promise<void>;
  /** Puts a line on the league table, unless one with the same id is there already. True if it was added. */
  enter(e: Entry): Promise<boolean>;
  /** The whole table. `linked` is whether the drive's result is still kept, so the line can link to it. */
  league(now: number): Promise<Shown[]>;
  /** A drive's dashcam, under its own id. Kept as long as its line on the table. */
  keepReplay(id: string, s: Story, made: number): Promise<boolean>;
  replay(id: string): Promise<Story | null>;
  /** One of our own lines, added or brought up to date. True if it wasn't there before. */
  putOurs(e: Entry): Promise<boolean>;
  /** One of our own dashcams, added or replaced. */
  putReplay(id: string, s: Story): Promise<void>;
  /** The replay that goes with a result, if it has one. */
  replayFor(result: string): Promise<string | null>;
  /** The driver's own account of a drive, kept beside its replay. Saving replaces it; dropping removes it completely. */
  keepAccount(replay: string, lines: Said[]): Promise<void>;
  account(replay: string): Promise<Said[] | null>;
  dropAccount(replay: string): Promise<void>;
}

export class MemoryStore implements Store {
  private runs = new Map<string, Run>();
  private results = new Map<string, Result>();
  private table = new Map<string, Entry>();
  private replays = new Map<string, Story>();
  async keepReplay(id: string, s: Story) { if (this.replays.has(id)) return false; this.replays.set(id, structuredClone(s)); return true; }
  async replay(id: string) { const s = this.replays.get(id); return s ? structuredClone(s) : null; }
  async putOurs(e: Entry) { const was = this.table.has(e.id); this.table.set(e.id, structuredClone(e)); return !was; }
  async putReplay(id: string, s: Story) { this.replays.set(id, structuredClone(s)); }
  private accounts = new Map<string, Said[]>();
  async replayFor(result: string) { for (const e of this.table.values()) if (e.result === result && e.replay) return e.replay; return null; }
  async keepAccount(replay: string, lines: Said[]) { this.accounts.set(replay, structuredClone(lines)); }
  async account(replay: string) { const a = this.accounts.get(replay); return a ? structuredClone(a) : null; }
  async dropAccount(replay: string) { this.accounts.delete(replay); }
  async enter(e: Entry) { if (this.table.has(e.id)) return false; this.table.set(e.id, structuredClone(e)); this.trimLeague(); return true; }
  async league(now: number) { return [...this.table.values()].map((e) => { const r = e.result ? this.results.get(e.result) : undefined; return { ...structuredClone(e), linked: !!r && r.made >= now - RESULT_KEPT_MS }; }); }
  private trimLeague() { const over = this.table.size - LEAGUE_MAX; if (over > 0) for (const e of [...this.table.values()].filter((x) => !x.ours).sort((a, b) => a.made - b.made).slice(0, over)) { this.table.delete(e.id); if (e.replay) this.replays.delete(e.replay); } }
  async create(run: NewRun) { this.runs.set(run.id, { ...run, events: [] }); }
  async run(id: string) { const r = this.runs.get(id); return r ? structuredClone(r) : null; }
  async append(id: string, event: Event) { const r = this.runs.get(id); if (r && !r.result) r.events.push(event); }
  async finish(runId: string, result: Result, events?: number) {
    const r = this.runs.get(runId);
    if (!r) return null;
    if (r.result) return r.result;
    if (events !== undefined && events !== r.events.length) return null;
    const id = r.asked ?? result.id;
    this.results.set(id, structuredClone({ ...result, id }));
    if (result.sheet.grade === "asked") r.asked = id; else r.result = id;
    return id;
  }
  async result(id: string) { const r = this.results.get(id); return r ? broughtUpToDate(r) : null; }
  async owned(owner: string) { for (const r of this.results.values()) if (r.owner === owner) return broughtUpToDate(r); return null; }
  async remove(runId: string, owner: string) { this.runs.delete(runId); for (const [id, r] of this.results) if (r.owner === owner) { this.results.delete(id); for (const [k, e] of this.table) if (e.result === id) { if (e.replay) { this.replays.delete(e.replay); this.accounts.delete(e.replay); } this.table.delete(k); } } }
  async count() { return { runs: this.runs.size, results: this.results.size }; }
  async trim(most: number) { const over = this.results.size - most; if (over > 0) for (const r of [...this.results.values()].sort((a, b) => a.made - b.made).slice(0, over)) this.results.delete(r.id); }
  async sweep(now: number) {
    for (const [id, r] of this.runs) if (timeUp(r, now)) this.runs.delete(id);
    for (const [id, r] of this.results) if (r.made < now - RESULT_KEPT_MS) this.results.delete(id);
  }
}

/** Sheets from earlier versions, brought up to date as they're read. Nothing about them is marked again. */
export function broughtUpToDate(r: Result): Result {
  const s = r.sheet as Sheet & { clean?: { line: string }[] }, name = cleanName(r.name), place = r.seed && r.edition !== editionOf(r.motorway) ? { seed: "", rebuilt: true } : { seed: r.seed ?? "" };
  if (s.grade && s.good) return { ...r, name, ...place };
  return { ...r, name, ...place, sheet: { ...s, good: s.good ?? (s.clean ?? []).map((c) => c.line), grade: s.grade ?? (!s.passed ? "failed" : s.faults.length ? "remarks" : "passed"), ranStop: s.ranStop ?? false } };
}
