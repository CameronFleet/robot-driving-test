// Starting recorded cars: which towns, and a car for each model with who's driving filled in. Used by setup.ts and drive.ts.
import { HARD, town as townFor } from "../src/town";
import { funName } from "./names";

export interface Who { name: string; harness: string; model: string; thinking: string }
export interface Car { round: string; model: string; town: string; go: number; motorway: boolean; twists: string[]; folder: string; car: string; who?: Who }

/** Found by counting, not chosen by hand, so nobody picks flattering towns. Ordinary ones are kept only if they bring a hard errand
 *  that hasn't come up yet, until all of them have. Every Motorway has the lot. These are for development: the league's are separate. */
export function benchTowns(want: number, motorway: boolean): string[] {
  const towns: string[] = [], met = new Set<string>(), all = Object.keys(HARD).length;
  for (let i = 0; towns.length < want && i < 1000; i++) { const s = `bench${String(i).padStart(3, "0")}`, hard = townFor(s, motorway).twists.filter((x) => x in HARD); if (motorway || met.size === all || hard.some((x) => !met.has(x))) { towns.push(s); hard.forEach((x) => met.add(x)); } }
  return towns;
}

/** One car each, for every town, label and go. `ids` turns a label into the exact model id; the name is made up, and the same for the same round and label. */
export async function startCars(at: string, o: { round: string; towns: string[]; labels: string[]; goes: number; motorway: boolean; harness: string; thinking: string; ids: Map<string, string> }, fetcher: typeof fetch = fetch): Promise<Car[]> {
  const cars: Car[] = [], taken = new Set<string>(), names = new Map<string, string>();
  for (const label of o.labels) { const n = funName(o.round, label, taken); taken.add(n); names.set(label, n); }
  for (const town of o.towns) for (const label of o.labels) for (let go = 1; go <= o.goes; go++) {
    const who: Who = { name: names.get(label)!, harness: o.harness, model: o.ids.get(label) ?? label, thinking: o.thinking };
    const ask = () => fetcher(`${at}/start`, { method: "POST", redirect: "manual", body: new URLSearchParams({ town, kind: "robot", replay: "yes", ...who, ...(o.motorway ? { motorway: "yes" } : {}) }) });
    // The site only lets so many be started in a minute.
    let r = await ask(); if (r.status === 429) { console.error("Waiting a minute for more cars"); await Bun.sleep(61_000); r = await ask(); }
    const to = r.headers.get("location"); if (!to) throw new Error(`No car for ${label} in ${town}: ${r.status}`);
    cars.push({ round: o.round, model: label, town, go, motorway: o.motorway, twists: townFor(town, o.motorway).twists, folder: `${o.round}-${town}-${label}-${go}`, car: new URL(to, at).href, who });
  }
  return cars;
}
