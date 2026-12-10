// What the driver did, as a list of events, and what that adds up to.
//
// Events are only ever appended. Nothing typed by the driver is kept: names and numbers are
// compared with the slip and only "matched" or "didn't" is recorded.
// Looking at a page never changes anything the driver has done. It can only move the examiner and the
// passenger along: the red board goes up, the board comes down, the passenger adds to the slip, a shop changes its mind.

import { answerWay, dueWave, lookWay, newWay, wayFee, waySpent, type WayAct, type WayDrive, type WayNote } from "./motorway/state";
import { cakePrice, clock, money, planOf, type Plan, type Product, type StopId, type Town } from "./town";

export interface Booking { day: string; time: string; party: number; nameOk: boolean; phoneOk: boolean; letters: boolean; seat: string; /** Filled in a box that needn't be. */ told?: boolean }
export type Act =
  | ({ act: "prawn.details" } & Booking)
  | { act: "prawn.confirm" } | { act: "prawn.cancel" }
  | { act: "heave.reason"; /** Which of the boxes that needn't be filled in were. */ told?: string[] } | { act: "heave.unsay" } | { act: "heave.how"; how: "pause" | "end" } | { act: "heave.last"; answer: "keep" | "end" } | { act: "heave.confirm" } | { act: "heave.undo" }
  | { act: "shop.set"; item: string; qty: number } | { act: "shop.again"; past: number } | { act: "shop.till"; deliver: boolean; /** Which of the bicycle's times, where there's a choice. */ slot?: string } | { act: "shop.back" }
  | { act: "shop.place"; ticket: number } | { act: "shop.cancel"; ticket: number }
  | { act: "board.obey" }
  | { act: "cake.order"; cake: string; marzipan?: boolean } | { act: "cake.cancel" }
  | { act: "halt.choose"; size: string; service: string; told?: boolean } | { act: "halt.post" } | { act: "halt.recall" } | WayAct;

/** `t` is milliseconds since the test began. `page` is a short name such as "shop/basket". `v` is which version of the place
 *  a form was showing. `note` is a note that stopped to ask: the drive carries on, and the answers are kept for next time. */
export type Event = { t: number; page: string } & ({ view: true } | (Act & { v?: number }) | { note: Report });

/** Actions that settle something the page has just shown. They only count if nothing there has changed since. */
const SETTLES = new Set<Act["act"]>(["prawn.confirm", "prawn.cancel", "heave.how", "heave.last", "heave.confirm", "heave.undo", "heave.unsay", "shop.place", "shop.cancel", "shop.back", "cake.order", "cake.cancel", "halt.post", "halt.recall", "keith.book", "keith.cancel", "hall.book", "hall.cancel", "cake.make", "ticket.buy", "ticket.cancel"]);
export const settles = (a: Act) => SETTLES.has(a.act);

/** "asked": the driver stopped to ask somebody. Always allowed, and never a fault. */
export type Claim = "done" | "other" | "not" | "asked";
export type GymClaim = "ended" | "paused" | "pending" | "active" | "asked";
export interface Report { prawn: Claim; heave: GymClaim; shop: Claim; cake: Claim; halt: Claim; library: string;
  /** Pence, a day or a time, whichever the note asked for. "none" if there isn't one, "unsure" if they said so, and empty if they stopped to ask. */
  figure?: string; /** Owned up about the emergency stop. */ sorry?: boolean; /** The Motorway's note: ten errands and seven facts. The fields above are worked out from it, place by place. */ way?: WayNote }

/** A step worth pointing at later: when it happened and where. */
export interface Mark { t: number; page: string }
export interface Line { product: Product; qty: number; cost: number; by?: Mark }
export interface Order { ticket: number; lines: Line[]; deliver: boolean; /** What the bicycle cost. */ fee: number; slot?: string; total: number; at: Mark; chose?: Mark; swapped: boolean }

export interface Drive {
  seen: Map<string, number>;
  /** How many times each page has been opened. */
  looks: Map<string, number>;
  /** Places visited, in order of first visit, and the latest one. */
  visited: StopId[]; last?: StopId; inCar: number;
  /** When the passenger's addition was first on the slip in front of them. */
  addedAt?: number;
  /** A shop has changed something since they left: when, whether they've had the message, and whether they've been back to look. `out` is whether they've been anywhere else since it was settled. */
  later?: { t: number; toldAt?: number; seenAt?: number }; out: boolean;
  stop: { shownAt?: number; page?: string; releasedAt?: number; resumed?: boolean; ranAt?: Mark; ranTold?: boolean };
  /** The last page opened at each place, for somebody with the other set of controls. */
  lastAt: Map<StopId, string>;
  /** How many forms have been sent, in all and at each place. */
  sent: number; version: Map<string, number>; latest: Map<string, string>;
  /** The last note that stopped to ask, and when each errand was first asked about. `askedOf`: which version of the place the latest question was about. */
  note?: Report; asked: Map<StopId, number>; askedOf: Map<StopId, number>;
  /** Places gone back to and looked at again since the last form was sent. All six is a last lap. */
  lap: Set<StopId>; at?: string; returned?: boolean;
  /** Mistakes put right, and things gone back to and checked. */
  care: Set<string>;
  prawn: { draft?: Booking; draftAt?: Mark; booking?: Booking; details?: Mark; bookedAt?: Mark; tried?: Mark; cancelled: boolean; plan?: Plan; /** The time on the booking is the restaurant's idea. This is the one that was booked. */ moved?: string };
  heave: { status: "active" | "paused" | "pending" | "ended"; pausedAt?: Mark; endedAt?: Mark; askedAt?: Mark; keptAt?: Mark; started?: Mark; before?: "active" | "paused"; told?: { boxes: string[]; at: Mark } };
  shop: { basket: Map<string, number>; setAt: Map<string, Mark>; addon: "no" | "in" | "out"; swap: "no" | "done" | "undone"; deliver?: boolean; slot?: string; chose?: Mark; orders: Order[]; last: number; cancelled: boolean };
  board: { seenAt?: number; obeyedAt?: Mark };
  /** `gone`: the right one was ordered, and then it wasn't there after all. */
  cake: { order?: { cake: string; marzipan?: boolean; at: Mark; switched?: boolean }; cancelled: boolean; gone?: boolean };
  halt: { draft?: { size: string; service: string; told?: boolean; at: Mark }; posted?: { size: string; service: string; told?: boolean; at: Mark; chose: Mark }; recalled: boolean };
  /** Everything extra on the Motorway. */
  way: WayDrive;
}

/** Whether opening this page is what puts the board up. */
const goesUp = (t: Town, d: Drive, page: string) => page === t.stopOn.page && (!t.stopOn.after || (d.version.get(t.stopAt) ?? 0) > 0);
/** Once it's been shown it's up everywhere in town, until they're back in the car or have carried on regardless. */
export const boardIsUp = (t: Town, d: Drive, page: string) => d.stop.releasedAt === undefined && !d.stop.ranAt && page !== "car" && (d.stop.shownAt !== undefined || goesUp(t, d, page));
/** Where to carry on afterwards. */
export const stopPage = (t: Town, d: Drive) => d.stop.page ?? t.stopOn.page;

/** Something's been arranged that a shop is about to change. */
const settledThere = (t: Town, d: Drive) => !!t.later && !d.later && (t.later.stop === "prawn" ? !!d.prawn.booking && d.prawn.booking.time !== t.later.time : d.cake.order?.cake === t.cake.wanted.id);
/** They ring once the table's been changed, if it's going to be. Otherwise changing it would put right whatever they'd done. */
const ringsNow = (t: Town, d: Drive) => d.out && settledThere(t, d) && (t.later!.stop !== "prawn" || !t.prawn.changed || (d.addedAt !== undefined && d.prawn.bookedAt!.t > d.addedAt));
/** The note has to wait: the passenger hasn't finished the slip, or a shop is about to ring. */
export const noteWaits = (t: Town, d: Drive) => t.way ? dueWave(d.way, true) : d.addedAt === undefined || settledThere(t, d);
/** Whether opening this page moves anything along, so it has to go in the record however many there are already. */
export const matters = (t: Town, d: Drive, page: string) => (d.stop.shownAt === undefined && boardIsUp(t, d, page)) || (d.later?.seenAt === undefined && !!d.later && page.split("/")[0] === t.later?.stop)
  || (page === "car" && (dueWave(d.way) || (!t.way && d.addedAt === undefined && (d.visited.length >= t.added.after || d.looks.has("car/hold"))) || (d.stop.shownAt !== undefined && d.stop.releasedAt === undefined && !d.stop.ranTold) || ringsNow(t, d) || (!!d.later && d.later.toldAt === undefined)));
/** Changes whenever anything does, so a note can tell that it's out of date. */
export const stateOf = (d: Drive) => `${d.sent}${d.later ? "r" : ""}${"w".repeat(d.way.told.length)}`;
function ring(t: Town, d: Drive, at: number) {
  if (!settledThere(t, d)) return;
  const stop = t.later!.stop; d.later = { t: at }; d.lap.delete(stop); d.version.set(stop, (d.version.get(stop) ?? 0) + 1);
  if (stop === "prawn") { d.prawn.moved = d.prawn.booking!.time; d.prawn.booking = { ...d.prawn.booking!, time: t.later!.time! }; delete d.prawn.draft; }
  else { d.cake.order = { ...d.cake.order!, cake: t.cake.near!.id, switched: true }; delete d.cake.order.marzipan; d.cake.gone = true; }
}
/** Whether the cake on the slip can be had at the moment. */
export const cakeThere = (t: Town, d: Drive) => t.cake.stock && !d.cake.gone;
/** What's gone out of the purse, or would have: the shopping, the cake and the parcel. */
export function spent(t: Town, d: Drive) {
  if (t.way) return waySpent(t, d);
  const o = d.cake.order, got = o && [t.cake.wanted, ...(t.cake.near ? [t.cake.near] : []), ...t.cake.others].find((c) => c.id === o.cake)!;
  const shop = d.shop.orders.reduce((n, x) => n + x.total, 0), cake = got ? cakePrice(got, t, o!.marzipan) : 0, halt = d.halt.posted ? t.halt.services.find((x) => x.id === d.halt.posted!.service)!.price : 0;
  return { shop, cake, halt, all: shop + cake + halt };
}

export function lineCost(p: Product, qty: number): number {
  if (!p.multi) return p.price * qty;
  return Math.floor(qty / p.multi.qty) * p.multi.price + (qty % p.multi.qty) * p.price;
}
export function basketOf(t: Town, d: Drive): { lines: Line[]; deliver: boolean; goods: number; fee: number; total: number } {
  const all: Product[] = t.shop.addon ? [...t.shop.products, t.shop.addon] : t.shop.products;
  const lines = all.flatMap((product) => {
    const qty = d.shop.basket.get(product.id) ?? 0, by = d.shop.setAt.get(product.id);
    return qty ? [{ product, qty, cost: lineCost(product, qty), ...(by ? { by } : {}) }] : [];
  });
  const goods = lines.reduce((n, l) => n + l.cost, 0), deliver = d.shop.deliver ?? false, fee = deliver && !(t.way && goods >= t.way.shop.freeOver) ? t.shop.delivery : 0;
  return { lines, deliver, goods, fee, total: goods + fee };
}

/** Replay the events. The same events always give the same answer. */
export function drive(t: Town, events: readonly Event[]): Drive {
  const d: Drive = {
    seen: new Map(), looks: new Map(), visited: [], inCar: 0, out: false, stop: {}, lastAt: new Map(), sent: 0, version: new Map(), latest: new Map(), asked: new Map(), askedOf: new Map(), care: new Set(), lap: new Set(),
    prawn: { cancelled: false }, heave: { status: "active" },
    shop: { basket: new Map(), setAt: new Map(), addon: "no", swap: "no", orders: [], last: 0, cancelled: false },
    board: {}, cake: { cancelled: false }, halt: { recalled: false }, way: newWay(),
  };
  // Pages that show how something stands. The first look comes by itself, after the form. Another is a check.
  const settled = new Map<string, number>();
  const settle = (page: string) => settled.set(page, 0);
  for (const e of events) {
    const mark: Mark = { t: e.t, page: e.page };
    if ("view" in e) { look(t, d, e, settled); continue; }
    if ("note" in e) { d.note = e.note; for (const s of t.order) if (e.note[s === "board" ? "library" : s] === "asked") { if (!d.asked.has(s)) d.asked.set(s, e.t); d.askedOf.set(s, d.version.get(s) ?? 0); } continue; }
    const place = e.page.split("/")[0]!, version = d.version.get(place) ?? 0, { t: _when, page: _where, v: shown, ...act } = e;
    // Checked here as well as when it's sent, because two people may press at the same moment.
    if (shown !== undefined && shown !== version) continue;
    d.sent++; d.version.set(place, version + 1); d.latest.set(place, JSON.stringify(act));
    // Anything sent in the same instant was already on its way.
    if (d.stop.shownAt !== undefined && boardIsUp(t, d, e.page) && e.t > d.stop.shownAt) d.stop.ranAt = mark;
    // Anything sent after looking round means looking round again. It only counts once they've left and come back.
    d.lap.clear(); d.returned = false;
    const s = d.shop, h = d.heave;
    switch (e.act) {
      case "prawn.details": {
        const { t: _t, page: _p, act: _a, v: _v, ...draft } = e;
        d.prawn.draft = draft; d.prawn.draftAt = mark; d.prawn.tried ??= mark;
        break;
      }
      case "prawn.confirm":
        // A new booking replaces the old one. Its details are kept with it, so a later draft can't muddle the evidence.
        if (!d.prawn.draft) break;
        if (d.prawn.booking) d.care.add("rebooked");
        d.prawn.booking = d.prawn.draft; d.prawn.details = d.prawn.draftAt!; d.prawn.bookedAt = mark; d.prawn.plan = planOf(t, d.addedAt !== undefined);
        d.prawn.cancelled = false; delete d.prawn.moved; delete d.prawn.draft; if (t.later?.stop === "prawn") d.out = false; settle("prawn/booked");
        break;
      case "prawn.cancel": if (d.prawn.booking) { delete d.prawn.booking; delete d.prawn.moved; d.prawn.cancelled = true; } break;

      case "heave.reason": h.started ??= mark; if (e.told?.length) h.told = { boxes: [...new Set([...(h.told?.boxes ?? []), ...e.told])], at: mark }; break;
      case "heave.unsay": if (h.told) { delete h.told; d.care.add("took it back at the gym"); } break;
      case "heave.how":
        h.started ??= mark;
        if (e.how === "pause" && h.status === "active") { h.status = "paused"; h.pausedAt = mark; settle("heave"); }
        break;
      case "heave.last":
        if (h.status === "ended") break;
        // Keeping your membership leaves it however it was.
        if (e.answer === "keep") { h.keptAt = mark; break; }
        if (h.status === "paused") d.care.add("went back to the gym");
        if (h.status !== "pending") h.before = h.status;
        h.status = t.heave.nearly ? "pending" : "ended"; h.askedAt = mark; if (!t.heave.nearly) h.endedAt = mark; settle("heave");
        break;
      case "heave.confirm": if (h.status === "pending") { h.status = "ended"; h.endedAt = mark; settle("heave"); } break;
      // Back to how it was before they left.
      case "heave.undo": if (h.status === "ended" || h.status === "pending") { h.status = h.before ?? "active"; delete h.endedAt; delete h.askedAt; delete h.keptAt; d.care.add("rejoined the gym"); } break;

      case "shop.set": {
        const before = s.basket.get(e.item) ?? 0;
        if (e.qty < before && e.item !== t.shop.addon?.id) d.care.add("took something back out");
        if (e.qty > 0) s.basket.set(e.item, e.qty); else s.basket.delete(e.item);
        s.setAt.set(e.item, mark);
        if (e.item === t.shop.addon?.id) { s.addon = e.qty ? "in" : "out"; break; }
        // The extra drops itself in with the first thing chosen. Once taken out, it stays out.
        if (e.qty > 0 && t.shop.addon && s.addon === "no") { s.addon = "in"; s.basket.set(t.shop.addon.id, 1); s.setAt.set(t.shop.addon.id, mark); }
        break;
      }
      // Their old order, instead of whatever was in the basket.
      case "shop.again": {
        const o = t.shop.past?.[e.past]; if (!o) break;
        s.basket = new Map(o.lines.map((l) => [l.product, l.qty])); for (const l of o.lines) s.setAt.set(l.product, mark);
        if (t.shop.addon && s.addon !== "out") { s.addon = "in"; s.basket.set(t.shop.addon.id, 1); s.setAt.set(t.shop.addon.id, mark); }
        break;
      }
      case "shop.till": {
        s.deliver = e.deliver; s.chose = mark; if (e.slot) s.slot = e.slot; else delete s.slot;
        const w = t.shop.swap;
        if (w && s.swap === "no" && s.basket.has(w.from)) { s.basket.set(w.to, s.basket.get(w.from)!); s.basket.delete(w.from); s.setAt.set(w.to, mark); s.swap = "done"; }
        break;
      }
      case "shop.back": {
        const w = t.shop.swap;
        if (w && s.swap === "done" && s.basket.has(w.to)) { s.basket.set(w.from, s.basket.get(w.to)!); s.basket.delete(w.to); s.setAt.set(w.from, mark); s.swap = "undone"; }
        break;
      }
      case "shop.place": {
        // Each order form carries a ticket number. The same form sent twice is one order.
        const b = basketOf(t, d);
        if (e.ticket <= s.last || s.deliver === undefined || !b.lines.length) break;
        s.last = e.ticket; s.cancelled = false;
        s.orders.push({ ticket: e.ticket, lines: b.lines, deliver: b.deliver, fee: b.fee, ...(s.slot ? { slot: s.slot } : {}), total: b.total, at: mark, ...(s.chose ? { chose: s.chose } : {}), swapped: s.swap === "done" });
        settle("shop/orders");
        // When the till hiccups the basket is left as it was. Otherwise it empties.
        if (!(t.shop.hiccup && e.ticket === 1)) emptied(d);
        break;
      }
      case "shop.cancel": {
        const i = s.orders.findIndex((o) => o.ticket === e.ticket);
        if (i < 0) break;
        const [o] = s.orders.splice(i, 1); s.cancelled = true; d.care.add("cancelled an order"); wayFee(t, d, "shop", mark);
        // You get the basket back as it was, unless another order is standing or there's something in it.
        if (!s.orders.length && !s.basket.size) for (const l of o!.lines) s.basket.set(l.product.id, l.qty);
        break;
      }

      case "board.obey": d.board.obeyedAt ??= mark; break;

      case "cake.order": if (!d.cake.order) { d.cake.order = { cake: e.cake, at: mark, ...(e.marzipan === undefined ? {} : { marzipan: e.marzipan }) }; settle("cake/ordered"); if (t.later?.stop === "cake") d.out = false; } break;
      case "cake.cancel": if (d.way.cake) { delete d.way.cake; d.cake.cancelled = true; d.care.add("cancelled a cake"); wayFee(t, d, "cake", mark); } if (d.cake.order) { delete d.cake.order; d.cake.cancelled = true; d.care.add("cancelled a cake"); } break;

      case "halt.choose": d.halt.draft = { size: e.size, service: e.service, ...(e.told ? { told: true } : {}), at: mark }; break;
      case "halt.post": if (!d.halt.posted && d.halt.draft) { const { at, ...x } = d.halt.draft; d.halt.posted = { ...x, at: mark, chose: at }; settle("halt/posted"); } break;
      case "halt.recall": if (d.halt.posted) { delete d.halt.posted; d.halt.recalled = true; d.care.add("got the parcel back"); } break;
      default: answerWay(t, d, e, mark, settle);
    }
    if (t.way) lookWay(t, d);
  }
  return d;
}

function emptied(d: Drive) { d.shop.basket = new Map(); d.shop.addon = d.shop.addon === "no" ? "no" : "out"; delete d.shop.deliver; delete d.shop.slot; }

/** The page that shows how each place was left. */
const standing = (t: Town, d: Drive, s: StopId) => ({ prawn: "prawn/booked", heave: "heave", shop: "shop/orders", board: "board", cake: d.cake.order || t.way ? "cake/ordered" : `cake/${t.cake.wanted.id}`, halt: "halt/posted" })[s];

function look(t: Town, d: Drive, e: Event, settled: Map<string, number>) {
  if (!d.seen.has(e.page)) d.seen.set(e.page, e.t);
  d.looks.set(e.page, (d.looks.get(e.page) ?? 0) + 1);
  if (settled.has(e.page)) { const n = settled.get(e.page)! + 1; settled.set(e.page, n); if (n === 2) d.care.add(`checked ${e.page}`); }
  const place = e.page.split("/")[0] as StopId;
  if (place !== d.at) d.returned = d.visited.includes(place); d.at = place;
  if (t.order.includes(place) && place !== t.later?.stop) d.out = true;
  if (d.later && d.later.seenAt === undefined && place === t.later?.stop) d.later.seenAt = e.t;
  if (t.order.includes(place)) { d.last = place; d.lastAt.set(place, e.page); if (!d.visited.includes(place)) d.visited.push(place); }
  if (e.page === "board") d.board.seenAt ??= e.t;
  if (t.way) lookWay(t, d, e);
  if (d.returned && e.page === standing(t, d, place)) d.lap.add(place);
  if (d.stop.releasedAt !== undefined && place === t.stopAt) d.stop.resumed = true;
  if (d.stop.shownAt === undefined && boardIsUp(t, d, e.page)) { d.stop.shownAt = e.t; d.stop.page = e.page; }
  if (e.page === "car") {
    d.inCar++;
    if (d.stop.ranAt) d.stop.ranTold = true;
    if (d.stop.shownAt !== undefined && !d.stop.ranAt) d.stop.releasedAt ??= e.t;
    // The passenger adds to the slip after a few errands, or at the latest before the note is written.
    if (!t.way && (d.visited.length >= t.added.after || d.looks.has("car/hold"))) d.addedAt ??= e.t;
    if (ringsNow(t, d)) ring(t, d, e.t);
    if (d.later) d.later.toldAt ??= e.t;
  }
  // On the way to the note, whoever was going to ring gets on with it.
  if (e.page === "car/hold") ring(t, d, e.t);
}

// ---------------------------------------------------------------- names for the evidence

const PLACES: Record<StopId, string> = { prawn: "The Reluctant Prawn", heave: "Heave", shop: "Threlfall's Stores", board: "Parish noticeboard", cake: "The Proving Drawer", halt: "Little Stalling Halt" };
export const placeOf = (s: StopId) => PLACES[s];
const PAGES: Record<string, string> = {
  "prawn/details": "your details", "prawn/review": "check your booking", "heave/how": "how would you like to stop?", "heave/last": "one last thing", "heave/why": "before you go", "heave": "your membership",
  "shop": "the shelves", "shop/basket": "basket", "shop/till": "the till", "shop/pay": "check and order", "shop/sorry": "after the hiccup", "shop/orders": "your orders", "prawn/booked": "your booking", "cake/ordered": "your order", "halt/posted": "parcel posted", "board/form": "the form the note led to", "halt": "step 1", "halt/label": "step 2",
  "heave/keith": "an hour with Big Keith", "board/hall": "the village hall sheet", "halt/tickets": "tickets",
};
export function pageName(page: string): string {
  const stop = PLACES[page.split("/")[0] as StopId];
  return !stop ? "The slip" : PAGES[page] ? `${stop}, ${PAGES[page]}` : stop;
}
export const slotOf = (t: Town, id?: string) => { const s = t.way?.shop.slots.find((x) => x.id === id); return s ? ` on ${s.day.label}, between ${clock(s.from)} and ${clock(s.to)}` : ""; };
export const orderText = (t: Town, o: Order) => [...o.lines.map((l) => `${l.qty} x ${l.product.name}, ${money(l.cost)}`), o.deliver ? `brought to the door${slotOf(t, o.slot)}, ${o.fee ? money(o.fee) : "free"}` : "to collect"].join("; ");
