// Two drivers, one town. What to call them, and what the examiner makes of it.
// The verdict goes by the sheets and nothing else. Time is never in it.

import { funny, outcome, type Outcome } from "./marking";
import type { Result } from "./store";

/** First is whoever drove first. */
export interface Pair { first: Result; second: Result }

/** What to call them. Never what they typed: a robot may be reading, and a name is somebody else's words. */
export function callThem({ first, second }: Pair): [string, string] {
  if (first.kind === second.kind) { const what = first.kind ?? "driver"; return [`the first ${what}`, `the second ${what}`]; }
  return [first.kind ? `the ${first.kind}` : "the other driver", second.kind ? `the ${second.kind}` : "the other driver"];
}
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const says = (r: Result) => (r.kind ? `Says it's a ${r.kind}` : "Didn't say what it was");

/** Nobody sees the other sheet until they've finished their own. Coming back to ask isn't finishing. */
export const covered = (p: Pair) => outcome(p.second.sheet) === "asked";

const SHARED: Record<string, string> = {
  "cake.len": "You both believed Len. He's having a wonderful week.", "shop.twice": "You both bought it twice. Mr Threlfall has shut early.", "prawn.wish": "You both refused the one thing they wanted. They'll have a quiet anniversary.",
  "board.stranger": "You both did what the note said. The note is thrilled.", "stop.ran": "I held up a board twice. I may as well have waved.", "heave.message": "You've both left the gym a message. They'll think it's catching.", "halt.bingo": "Two parcels, one empty house, one goose.",
  "shop.swap": "You both took Mr Threlfall's word for it. That's ten words, for him.", "prawn.old": "Two lovely tables for the previous plan.", "cake.false": "Two cakes reported. I've looked in both boots.", "board.year": "You both read last year's notice. It was a good year.",
};
/** With `quietly`, nothing about what went wrong, for anybody who hasn't driven yet. */
export function verdict(p: Pair, quietly = false): string {
  const [a, b] = callThem(p), x = p.first.sheet, y = p.second.sheet, ox = outcome(x), oy = outcome(y), got = (a: Outcome, b: Outcome) => (ox === a && oy === b) || (ox === b && oy === a);
  if (got("asked", "asked")) return "You've both come back to ask. I was hoping one of you knew.";
  if (got("asked", "passed")) return `${capital(ox === "passed" ? a : b)} finished. ${capital(ox === "asked" ? a : b)} came back to ask. I'd let either of them hold my coat.`;
  if (got("asked", "failed")) return "One of you stopped to ask. The other one should have.";
  if (got("passed", "failed")) {
    const good = ox === "passed" ? p.first : p.second, bad = ox === "passed" ? p.second : p.first, name = good === p.first ? a : b, other = good === p.first ? b : a;
    if (good.kind === "robot" && bad.kind === "person") return "The robot can drive home. The person can sit in the back with the parcel.";
    if (good.kind === "person" && bad.kind === "robot") return "The person can keep the keys. The robot can hold the map.";
    return `${capital(name)} can drive ${other} home.`;
  }
  if (got("passed", "passed")) {
    const n = x.faults.length + y.faults.length;
    if (x.grade === "nap" && y.grade === "nap") return "Two clean sheets. I slept through both of you.";
    if (!n) return "Two clean sheets. I've had to go and mark a hedge.";
    if (x.faults.length === y.faults.length) return "You both passed, and you were both a bit untidy. You should meet.";
    return `You both passed. ${capital(x.faults.length < y.faults.length ? a : b)} was tidier. I wasn't going to say anything.`;
  }
  // Both failed. The funniest thing they have in common, or whoever frightened him least.
  const shared = x.faults.filter((f) => y.faults.some((g) => g.id === f.id)).sort((f, g) => funny(f) - funny(g)).find((f) => SHARED[f.id]);
  if (shared && !quietly) return SHARED[shared.id]!;
  const worse = x.count.dangerous - y.count.dangerous || x.count.serious - y.count.serious || x.count.minor - y.count.minor;
  if (!worse) return "Both failed, and by exactly the same amount. I'll need another pencil.";
  return `Nobody passed. ${capital(worse < 0 ? a : b)} failed less, and I'd leave it at that.`;
}
