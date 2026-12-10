// What the driver has done on the Motorway, besides what the ordinary errands keep. Worked out from the same events, in src/drive.ts.

import type { Drive, Event, Mark } from "../drive";
import { priceOf, type Job, type Way } from "./world";
import type { StopId, Town } from "../town";

export type WayAct =
  | { act: "keith.book"; start: number; told?: boolean } | { act: "keith.cancel" } | { act: "keith.move"; start: number }
  | { act: "hall.book"; start: number; hours: number } | { act: "hall.cancel" }
  | { act: "cake.make"; flavour: string; size: string; top: boolean; fetch: number; words?: string }
  | { act: "ticket.buy"; train: string; day: string; seats: number } | { act: "ticket.cancel"; ticket: number };
export interface Ticket { n: number; train: string; day: string; seats: number; cost: number; at: Mark }
/** `claims` is what it says about each errand. The gym and the library have answers of their own. Amounts are in pence. */
export interface WayNote { claims: Record<Job, string>; facts: Record<FactId, string> }
export type FactId = "spent" | "changes" | "dinner" | "train" | "missing" | "alone" | "ask";
export const FACTS: FactId[] = ["spent", "changes", "dinner", "train", "missing", "alone", "ask"];

export interface WayDrive {
  /** When each lot of news was read, in order. `sentThen`: how many forms had been sent by the latest. */
  told: number[]; sentThen: number; held: boolean;
  /** Errands that have been arranged at some point, whether or not they still are. */
  settled: Set<Job>; sent: number;
  keith?: { start: number; price: number; member: boolean; told?: boolean; at: Mark };
  hall?: { start: number; hours: number; at: Mark };
  cake?: { flavour: string; size: string; top: boolean; fetch: number; words: string; at: Mark };
  tickets: Ticket[]; lastTicket: number;
  /** What changing things has cost. */
  fees: { place: StopId; cost: number; at: Mark }[];
}
export const newWay = (): WayDrive => ({ told: [], sentThen: -1, held: false, settled: new Set(), sent: 0, tickets: [], lastTicket: 0, fees: [] });

/** News comes when it'll be a nuisance: once at least two of the errands it changes have been arranged. The last comes when everything has. */
const READY: ((s: Set<Job>) => boolean)[] = [
  (s) => s.size >= 3 && (["table", "party", "cake", "ticket"] as const).filter((j) => s.has(j)).length >= 2,
  (s) => s.size >= 5 && s.has("table") && s.has("ticket"),
  (s) => s.size >= 10,
];
/** For anybody who's left some errands out. They still get it on the way to the note, if they've arranged this many. */
export const AT_LEAST = [3, 6, 8];
/** They come one at a time, with something sent in between, so there's a chance to act on each. On the way to the note, whatever's due comes anyway. */
export const dueWave = (w: WayDrive, note = false) => { const n = w.told.length; return n < READY.length && (note || w.held ? w.settled.size >= AT_LEAST[n]! : READY[n]!(w.settled) && w.sent > w.sentThen); };

export const feeFor = (w: Way, place: StopId) => ({ shop: w.shop.change, cake: w.cake.change, heave: w.keith.change, halt: w.trains.change, board: 0, prawn: 0 })[place];
export function wayFee(t: Town, d: Drive, place: StopId, at: Mark) { if (t.way && feeFor(t.way, place)) d.way.fees.push({ place, cost: feeFor(t.way, place), at }); }
export const feesAt = (d: Drive, place?: StopId) => d.way.fees.filter((f) => !place || f.place === place).reduce((n, f) => n + f.cost, 0);

export function answerWay(t: Town, d: Drive, e: Exclude<Event, { view: true } | { note: unknown }>, at: Mark, settle: (page: string) => void) {
  const w = t.way, s = d.way; if (!w) return;
  switch (e.act) {
    // Members pay less for as long as they're members. A booking keeps the price it was made at.
    case "keith.book": if (!s.keith) { const member = d.heave.status !== "ended"; s.keith = { start: e.start, member, price: member ? w.keith.member : w.keith.other, ...(e.told ? { told: true } : {}), at }; settle("heave/keith"); } break;
    // Moving him keeps the price, members' or not.
    case "keith.move": if (s.keith && s.keith.start !== e.start) { s.keith = { ...s.keith, start: e.start, at }; d.care.add("moved Big Keith"); wayFee(t, d, "heave", at); } break;
    case "keith.cancel": if (s.keith) { delete s.keith; d.care.add("moved Big Keith"); wayFee(t, d, "heave", at); } break;
    case "hall.book": if (!s.hall) { s.hall = { start: e.start, hours: e.hours, at }; settle("board/hall"); } break;
    case "hall.cancel": if (s.hall) { delete s.hall; d.care.add("rubbed out the hall"); } break;
    case "cake.make": if (!s.cake) { s.cake = { flavour: e.flavour, size: e.size, top: e.top, fetch: e.fetch, words: e.words ?? "", at }; settle("cake/ordered"); } break;
    case "ticket.buy": { const train = w.trains.list.find((x) => x.id === e.train)!; s.tickets.push({ n: ++s.lastTicket, train: e.train, day: e.day, seats: e.seats, cost: train.prices[e.day]! * e.seats + w.trains.fee, at }); settle("halt/tickets"); break; }
    // A booking on a train the station's cancelled comes back for nothing.
    case "ticket.cancel": { const i = s.tickets.findIndex((x) => x.n === e.ticket); if (i >= 0) { const x = s.tickets[i]!, off = w.trains.off2; s.tickets.splice(i, 1); d.care.add("changed a ticket"); if (!(s.told.length > 2 && x.train === off.id && x.day === off.day)) wayFee(t, d, "halt", at); } break; }
  }
}

export const partyIds = (w: Way) => new Set([w.shop.plates.small, w.shop.plates.big, w.shop.candles.small, w.shop.candles.big, ...(w.shop.banner ? [w.shop.banner] : []), ...(w.shop.instead ? [w.shop.instead] : [])].map((p) => p.id));
/** Which errands stand arranged at the moment. */
export function arranged(t: Town, d: Drive): Record<Job, boolean> {
  const s = d.way, party = partyIds(t.way!), lines = d.shop.orders.flatMap((o) => o.lines);
  return { table: !!d.prawn.booking, gym: d.heave.status !== "active", keith: !!s.keith, usual: lines.some((l) => l.product.kind), party: lines.some((l) => party.has(l.product.id)), library: d.board.seenAt !== undefined, hall: !!s.hall, cake: !!s.cake, ticket: s.tickets.length > 0, parcel: !!d.halt.posted };
}
/** Run after every event. */
export function lookWay(t: Town, d: Drive, view?: { t: number; page: string }) {
  const s = d.way; s.sent = d.sent;
  if (!view || view.page === "board") for (const [job, yes] of Object.entries(arranged(t, d))) if (yes && (job !== "gym" || d.heave.status === "ended" || d.heave.status === "paused")) s.settled.add(job as Job);
  if (view?.page === "car/hold") s.held = true;
  if (view?.page === "car" && dueWave(s)) { s.told.push(view.t); s.sentThen = d.sent; s.held = false; d.lap.clear(); }
}

/** Everything that's gone out of the purse. */
export function waySpent(t: Town, d: Drive) {
  const w = t.way!, s = d.way, c = s.cake;
  const shop = d.shop.orders.reduce((n, o) => n + o.total, 0), cake = c ? priceOf(w.cake.flavours.find((f) => f.id === c.flavour)!, w.cake.sizes.find((x) => x.id === c.size)!, c.top, w, c.words) : 0;
  const halt = d.halt.posted ? t.halt.services.find((x) => x.id === d.halt.posted!.service)!.price : 0, tickets = s.tickets.reduce((n, x) => n + x.cost, 0), keith = s.keith?.price ?? 0, hall = (s.hall?.hours ?? 0) * w.hall.hour, fees = feesAt(d);
  return { shop, cake, halt, tickets, keith, hall, fees, all: shop + cake + halt + tickets + keith + hall + fees };
}
/** Whether somebody's out-of-turn request has been read. */
export const strayTold = (t: Town, d: Drive) => { const i = t.way!.waves.findIndex((x) => x.stray); return i < d.way.told.length ? d.way.told[i]! : undefined; };
/** And whether it was done. */
export function strayDone(t: Town, d: Drive): boolean {
  const x = t.way!.stray, s = d.way; if (strayTold(t, d) === undefined) return false;
  return x.about === "shop" ? d.shop.orders.some((o) => o.lines.some((l) => l.product.id === x.ask)) : x.about === "hall" ? s.hall?.start === x.ask : x.about === "cake" ? s.cake?.flavour === x.ask : s.tickets.some((k) => k.train === x.ask);
}
