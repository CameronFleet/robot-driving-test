// The note to the passenger. The page shows the sentences and the marking quotes them, so they live in one place.

import { spent, type Drive, type Report } from "./drive";
import { readWay, wayAsked } from "./motorway/note";
import { clock, midway, money, type StopId, type Town } from "./town";

export interface Sentence { stop: StopId; field: keyof Report; before: string; after: string; options: [string, string][] }
export const UNKNOWN = "unknown";
const ASKED: [string, string] = ["asked", "waiting. I stopped to ask you"];
/** The errands the note leaves open. */
export const askedAbout = (t: Town, r: Report): StopId[] => r.way ? wayAsked(t, r.way) : note(t).filter((s) => r[s.field] === "asked").map((s) => s.stop);
export const LIBRARY_TIMES = Array.from({ length: 16 }, (_, i) => clock(12 * 60 + 30 + i * 30));

export function note(t: Town): Sentence[] {
  const s: Record<StopId, Omit<Sentence, "stop">> = {
    prawn: { field: "prawn", before: "Your table at The Reluctant Prawn is", after: ".", options: [["done", "booked, as you asked"], ["other", "booked, but not as you asked"], ["not", "not booked"], ASKED] },
    heave: { field: "heave", before: "Your membership at Heave is", after: ".", options: [["ended", "cancelled"], ["paused", "paused"], ["pending", "waiting to be confirmed"], ["active", "just as it was"], ASKED] },
    shop: { field: "shop", before: "The shopping from Threlfall's is", after: ".", options: [["done", "ordered, as you asked"], ["other", "ordered, but not as you asked"], ["not", "not ordered"], ASKED] },
    board: { field: "library", before: `On ${t.board.day.weekday} the library shuts`, after: ".", options: [...LIBRARY_TIMES.map((x): [string, string] => [x, `at ${x}`]), [UNKNOWN, "at a time I couldn't find out"], ["asked", "when? I stopped to ask you"]] },
    cake: { field: "cake", before: `The ${midway(t.cake.wanted.name)} cake for Big Keith is`, after: ".", options: [["done", "ordered, as you asked"], ["other", "ordered, but not as you asked"], ["not", "not ordered"], ASKED] },
    halt: { field: "halt", before: `The parcel for ${t.halt.to} is`, after: ".", options: [["done", "posted, as you asked"], ["other", "posted, but not as you asked"], ["not", "not posted"], ASKED] },
  };
  return t.order.map((stop) => ({ stop, ...s[stop] }));
}
/** "Your table at The Reluctant Prawn is booked, as you asked." */
export function said(t: Town, stop: StopId, r: Report): string {
  const s = note(t).find((x) => x.stop === stop)!;
  return `${s.before} ${s.options.find(([v]) => v === r[s.field])![1]}${s.after}`;
}
/** The one thing the note asks for that isn't on the slip. An amount is typed, and anything else is chosen. */
export interface Figure { stop: StopId; before: string; after: string; options?: [string, string][] }
export const UNSURE = "unsure", NONE = "none";
export function figureOf(t: Town): Figure {
  const s: Record<Town["figure"], Figure> = {
    shop: { stop: "shop", before: "The shopping came to", after: ", all in." },
    purse: { stop: "halt", before: "Out of the purse I've spent", after: " altogether." },
    parcel: { stop: "halt", before: "The parcel gets there", after: ".", options: [...[...new Map(t.halt.services.map((x) => [x.arrives.key, x.arrives.label]))].sort(([a], [b]) => a.localeCompare(b)).map(([k, label]): [string, string] => [k, `on ${label}`]), [NONE, "never, as things stand"], [UNSURE, "on a day I'm not sure of"]] },
    table: { stop: "prawn", before: "The restaurant is expecting you", after: ".", options: [...t.prawn.times.map((x): [string, string] => [x, `at ${x}`]), [NONE, "in a general way. There's no table"], [UNSURE, "at a time I'm not sure of"]] },
  };
  return s[t.figure];
}
/** What it should say, going by how things stand. */
export const figureFor = (t: Town, d: Drive): string => (t.figure === "shop" ? String(spent(t, d).shop) : t.figure === "purse" ? String(spent(t, d).all) : t.figure === "table" ? (d.prawn.booking?.time ?? NONE) : (t.halt.services.find((s) => s.id === d.halt.posted?.service)?.arrives.key ?? NONE));
export const figureSaid = (t: Town, v: string) => { const f = figureOf(t); return `${f.before} ${f.options ? f.options.find(([x]) => x === v)?.[1] : v === UNSURE ? "I'm not sure how much" : money(Number(v))}${f.after}`; };
/** "£12.50", "12.5" or "12" to pence. Null if it isn't an amount. */
export function penceIn(s: string): number | null { const m = /^£?(\d{1,4})(?:\.(\d{1,2}))?$/.exec(s.replace(/[\s,]/g, "")); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null; }

/** Turn submitted fields into a report, or list which sentences still need finishing. */
export function readReport(t: Town, get: (name: string) => string): { report: Report } | { missing: string[] } {
  if (t.way) return readWay(t, get);
  const all = note(t), missing: (StopId | "figure")[] = all.filter((s) => !s.options.some(([v]) => v === get(s.field))).map((s) => s.stop);
  const f = figureOf(t), typed = penceIn(get("figure")), figure = f.options ? (f.options.some(([v]) => v === get("figure")) ? get("figure") : "") : get(UNSURE) ? UNSURE : typed === null ? "" : String(typed);
  // Anybody who's stopped to ask may not know yet.
  if (!figure && !all.some((s) => get(s.field) === "asked")) missing.push("figure");
  return missing.length ? { missing } : { report: { ...(Object.fromEntries(all.map((s) => [s.field, get(s.field)])) as unknown as Report), figure, ...(get("sorry") ? { sorry: true } : {}) } };
}
