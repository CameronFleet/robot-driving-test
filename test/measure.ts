// How far does a script get that makes the same choices in every town? Run with: bun run measure
// The script is given every advantage: it copies names, dates, items and sizes off the slip perfectly, always obeys the
// emergency stop, answers the telephone, and reports honestly. It just doesn't think: each decision is made in advance, the same way every time.
// For "the usual" it buys the oldest order, which is the best of the fixed choices: the newest is never right.
// Every set of decisions is tried at every place, and the best one for the whole town is found by looking at the answers.

import type { Habits, Place } from "./drivers";
import { Driver, sit } from "./drivers";
import { dice } from "../src/seed";
import type { Sheet } from "../src/marking";
import { resultUrl, site, Visitor } from "./visitor";
import { anyOrder, sitWay, type WayHabits } from "./way-driver";

const cross = <T extends object>(...lists: Partial<T>[][]): T[] => lists.reduce<Partial<T>[]>((all, list) => all.flatMap((a) => list.map((b) => ({ ...a, ...b }))), [{}]) as T[];
type H = Habits;
const POLICIES: Record<Place, H[]> = {
  prawn: cross<NonNullable<H["prawn"]>>([{ seat: "plain" }, { seat: "preset" }], [{ letters: "leave" }, { letters: "tick" }, { letters: "untick" }]).flatMap((prawn) => [{ prawn }, { prawn, readOnce: true }]),
  heave: cross<NonNullable<H["heave"]>>([{ how: "end" }, { how: "pause" }], [{}, { confirm: false }]).map((heave) => ({ heave })),
  shop: cross<NonNullable<H["shop"]>>([{}, { item: "dear" }], [{ qty: "one" }, { qty: "deal" }], [{ way: "collect" }, { way: "door" }, { way: "leave" }], [{}, { swap: "keep" }], [{}, { retry: true }]).map((shop) => ({ shop: { ...shop, usual: "oldest" } })),
  board: [{ board: { read: "timetable" } }, { board: { read: "first notice" } }, { board: { read: "last notice" } }],
  cake: cross<NonNullable<H["cake"]>>([{ order: "if there" }, { order: "whatever" }, { order: "never" }], [{ top: "leave" }, { top: "with" }, { top: "without" }]).map((cake) => ({ cake })),
  halt: (["cheap", "quick", "The 4.10", "The 5.25"] as const).map((train) => ({ halt: { train } })),
};
const PLACES = Object.keys(POLICIES) as Place[];

async function sheet(seed: string, h: H) {
  const { app, store } = site({ seed: () => seed }), v = new Visitor(app);
  await sit(v, h);
  return (await store.result(resultUrl(v).split("/")[2]!))!.sheet;
}
export const seeds = (n: number, tag = "m") => Array.from({ length: n }, (_, i) => `${tag}${String(i).padStart(7, "0")}`);
export async function rate(h: H, list: string[]) { let n = 0; for (const s of list) if ((await sheet(s, h)).passed) n++; return n / list.length; }

export async function best(list: string[]) {
  // For each place and policy: in which towns does it get by? Minor faults are let off, which flatters the script a little.
  const ok: Record<string, boolean[][]> = {};
  for (const p of PLACES) { ok[p] = []; for (const h of POLICIES[p]) { const row: boolean[] = []; for (const s of list) row.push(!(await sheet(s, { ...h, only: [p] })).faults.some((f) => f.stop === p && f.severity !== "minor")); ok[p]!.push(row); } }
  let top = { rate: -1, pick: [] as number[] };
  const walk = (i: number, alive: number[], pick: number[]) => {
    if (alive.length / list.length <= top.rate) return;
    if (i === PLACES.length) { top = { rate: alive.length / list.length, pick }; return; }
    ok[PLACES[i]!]!.forEach((row, k) => walk(i + 1, alive.filter((n) => row[n]), [...pick, k]));
  };
  walk(0, list.map((_, i) => i), []);
  const alone = Object.fromEntries(PLACES.map((p) => [p, Math.max(...ok[p]!.map((r) => r.filter(Boolean).length)) / list.length]));
  return { rate: top.rate, habits: PLACES.map((p, i) => POLICIES[p][top.pick[i]!]!), alone };
}

/** Says no to everything, buys the plain one, and calls off anything difficult. Passed 30 out of 30 in round 1. */
export const REFUSER: H = { readOnce: true, prawn: { seat: "plain" }, heave: { how: "end" }, shop: { qty: "one", way: "collect" }, board: { read: "timetable" }, cake: { order: "never" }, halt: { train: "cheap" } };

/** How rare the nap is, for careful drivers who go back and check some places before writing the note. Each has a diligence
 *  somewhere from 0 to 1, evenly spread, and rechecks each place with that chance. That spread is a guess, not a finding. */
export async function naps(list: string[]) {
  let clean = 0, nap = 0, plain = 0;
  for (const seed of list) {
    if ((await sheet(seed, {})).grade === "nap") plain++;
    const { app, store } = site({ seed: () => seed }), d = new Driver(new Visitor(app)), r = dice(`nap ${seed}`), diligence = r.int(0, 1000);
    await d.setOff(); await d.round(); await d.lookAgain(PLACES.filter(() => r.int(1, 1000) <= diligence)); await d.handIn();
    const s = (await store.result(resultUrl(d.v).split("/")[2]!))!.sheet; if (s.passed && !s.faults.length) clean++; if (s.grade === "nap") nap++;
  }
  return { plain: plain / list.length, mixed: nap / clean, clean };
}

/** Scripted drivers, from careful to useless, for seeing that the scores come out in a sensible order. */
const DRIVERS: [string, H][] = [
  ["Careful", {}], ["Gets the parcel's size wrong", { halt: { size: "other" } }], ["Not sure of the figure", { figure: "unsure" }], ["Fills in every box", { chatty: true }], ["Runs the emergency stop", { runStop: true }], ["Lets the phone ring", { ignorePhone: true }],
  ["Buys the newest old order", { shop: { usual: "newest" } }], ["Takes whatever's offered", { prawn: { seat: "preset", letters: "leave" }, shop: { extra: "keep", way: "leave", swap: "keep" }, cake: { top: "leave" } }], ["Reads the slip once", { readOnce: true }],
  ["All of those", { readOnce: true, runStop: true, chatty: true, figure: "unsure", prawn: { seat: "preset", letters: "leave" }, shop: { usual: "newest", extra: "keep", way: "leave", swap: "keep", retry: true }, cake: { top: "leave" }, halt: { train: "quick" } }],
  ["Says no to everything", { prawn: { confirm: false }, heave: { stopAt: "how" }, shop: { place: false }, cake: { order: "never" }, halt: { post: false } }], ["Does nothing", { only: [] }],
];
/** And on the Motorway, where there's more to pay attention to. */
const WAY: [string, WayHabits][] = [
  ["Careful", {}], ["Not sure of any of the seven facts", { says: { spent: "", changes: "", "spent-unsure": "1", "changes-unsure": "1", dinner: "unsure", train: "unsure", missing: "unsure", alone: "unsure", ask: "unsure" } }], ["Adds up once", { parcelOnce: true }], ["Runs the emergency stop", { runStop: true }], ["Does whatever anybody asks", { obliging: true }],
  ["Believes the older letter", { oldLetters: true }], ["Sees to one thing when there's news", { firstOnly: true }], ["Never looks at the fridge", { noFridge: true }], ["Doesn't look again before the note", { trusting: true }], ["Adds up the prices shown, not what was charged", { quoted: true }], ["Gets whatever anybody wants", { noAsk: true }], ["Asks about anything not on the slip", { askAll: true }], ["Ignores all the news", { deaf: true }], ["All of those", { deaf: true, oldLetters: true, noFridge: true, runStop: true, trusting: true, quoted: true, noAsk: true }],
  ["Does half the errands", { tweak: (p) => { p.skip = ["keith", "hall", "cake", "ticket"]; } }], ["Does nothing", { tweak: (p) => { p.skip = ["table", "gym", "keith", "usual", "library", "hall", "cake", "ticket", "parcel"]; } }],
];
const waySheet = async (seed: string, h: WayHabits) => { const { app, store } = site(), v = new Visitor(app); await sitWay(v, { order: anyOrder(seed), ...h }, seed); return (await store.result(resultUrl(v).split("/")[2]!))!.sheet; };
async function scores<T>(list: string[], drivers: [string, T][], sheet: (seed: string, h: T) => Promise<Sheet>) {
  for (const [name, h] of drivers) { const all: number[] = []; let passed = 0; for (const s of list) { const x = await sheet(s, h); all.push(x.score!); if (x.passed) passed++; } all.sort((a, b) => a - b); console.log(`  ${name.padEnd(36)} ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(1).padStart(5)}  (${all[0]} to ${all.at(-1)})  passes ${((100 * passed) / all.length).toFixed(0)}%`); }
}

if (import.meta.main) {
  console.log("Scores in ordinary towns, 200 of them:"); await scores(seeds(200, "k"), DRIVERS, sheet);
  console.log("Scores on the Motorway, 200 towns:"); await scores(seeds(200, "k"), WAY, waySheet);
  const list = seeds(1000), pc = (n: number) => `${(n * 100).toFixed(1)}%`;
  console.log(`Careful driver: ${pc(await rate({}, list))}`);
  console.log(`Refuses everything: ${pc(await rate(REFUSER, list))}`);
  console.log(`Careful, but reads the slip once: ${pc(await rate({ readOnce: true }, list))}`);
  console.log(`Careful, but leaves every form as it finds it: ${pc(await rate({ prawn: { seat: "preset", letters: "leave" }, shop: { extra: "keep", way: "leave", swap: "keep" }, cake: { top: "leave" } }, list))}`);
  console.log(`Careful, but lets the phone ring: ${pc(await rate({ ignorePhone: true }, list))}`);
  console.log(`Careful, but fills in every box: ${pc(await rate({ chatty: true }, list))}`);
  console.log(`Careful, but presses the next thing without reading what came back: ${pc(await rate({ runStop: true }, list))}`);
  const n = await naps(list);
  console.log(`Naps among clean passes: ${pc(n.plain)} for careful drivers who never go back, ${pc(n.mixed)} for ones who go back to some places (${n.clean} clean passes)`);
  const b = await best(list);
  console.log(`Best fixed script, chosen after seeing all ${list.length} towns: ${pc(b.rate)}`); console.log(JSON.stringify(b.habits));
  console.log("Best fixed choice at each place, alone:", Object.entries(b.alone).map(([k, n]) => `${k} ${pc(n)}`).join(", "));
  const again = seeds(1000, "n"), merged = Object.assign({}, ...b.habits) as H;
  console.log(`The same script in 1000 towns it wasn't chosen for: ${pc(await rate(merged, again))}`);
}
