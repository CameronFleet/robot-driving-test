// Two people sharing a car, going anywhere and pressing anything. However they get there, if everything ends up right the
// sheet is clean, and if exactly one thing is wrong the sheet has that fault and no other.
// The Motorway has its own, in way.test.ts.
import { expect, test } from "bun:test";
import { drive, lineCost } from "../src/drive";
import { headingOf } from "../src/pages/result";
import { figureFor, figureOf } from "../src/report";
import { dice, type Dice } from "../src/seed";
import { cakePrice, money, planOf, topOf, town, type StopId, type Town } from "../src/town";
import { ids, sheetAt } from "./places";
import { site, Visitor } from "./visitor";

interface Table { day: string; time: string; party: number; seat: string; letters: boolean; name?: string; phone?: string; told?: boolean }
interface Shopping { items: [id: string, qty: number][]; deliver: boolean; extra?: boolean; swapped?: boolean; /** Start from this old order. */ again?: number }
/** How everything should be left. */
interface End { prawn: Table | null; gym: "ended" | "paused" | "pending" | "active"; orders: Shopping[]; cake: { id: string; top?: string } | null; halt: { size: string; way: string; told?: boolean } | null; told?: string[]; /** Something in the note that isn't so, about the figure. */ figure?: "wrong" | "unsure"; /** Sends something with the board up. */ blind?: boolean; /** Doesn't go back when a shop rings. */ leave?: boolean; library: string; obey?: boolean; says?: Record<string, string> }

class Wanderer {
  car = ""; people: [Visitor, Visitor]; old: { html: string; url: string; place: StopId; version: number }[] = []; log: string[] = [];
  constructor(readonly s: ReturnType<typeof site>, readonly t: Town, readonly r: Dice) { this.people = [new Visitor(s.app), new Visitor(s.app)]; }
  async begin() { const [a] = this.people; await a.open("/"); await a.press("Start the test", { name: "W", kind: "robot" }); this.car = a.url; return this; }
  async state() { return drive(this.t, (await this.s.store.run(this.car.split("/")[2]!))!.events); }
  /** Either of them, at a page in town. Both read every page that comes back, and if the board's up it's back to the car and in again. */
  async at(path: string) { const v = this.r.pick(this.people); await v.open(`${this.car}/${path}`); await this.mind(v); return v; }
  blind = false; private had = false;
  async mind(v: Visitor) {
    if (!/^Emergency stop$/m.test(v.text) || this.had) return;
    // The one who isn't looking presses something, anything, somewhere else.
    if (this.blind) { this.had = true; const t = this.t, w = new Visitor(this.s.app), send = (path: string, body: Record<string, string>) => w.send(`${this.car}/${path}`, { method: "POST", body: new URLSearchParams(body) }); if (this.r.coin()) await send("heave/why", { reason: "1" }); const item = t.shop.products[0]!.id, qty = String((await this.state()).shop.basket.get(item) ?? 0); if (!(await this.state()).stop.ranAt) { await send("shop/add", { item, qty: "1" }); await send("shop/add", { item, qty }); } expect((await this.state()).stop.ranAt).toBeDefined(); }
    const here = v.url; await v.open(this.car); await v.open(here); expect(v.text).not.toMatch(/^Emergency stop$/m);
  }
  async press(v: Visitor, button: string | RegExp, set: Record<string, string | null> = {}) { await v.press(button, set); await this.mind(v); }
  async post(v: Visitor, path: string, body: Record<string, string>) { await v.send(`${this.car}/${path}`, { method: "POST", body: new URLSearchParams(body) }); await this.mind(v); }
  /** Leave a page open in another tab, for later. */
  async keepTab(place: StopId, v: Visitor) { if (v.forms().some((f) => /name="v"/.test(f.html))) this.old.push({ html: v.html, url: v.url, place, version: Number(/name="v" value="(\d+)"/.exec(v.html)![1]) }); }

  async book(b: Table) {
    const { t } = this, v = await this.at("prawn"), p = t.prawn; await this.press(v, "Find a table", { day: b.day, time: b.time, party: String(b.party) });
    const tick: Record<string, string | null> = p.letters === "none" ? {} : { post: (p.letters === "out" ? !b.letters : b.letters) ? "1" : null };
    await this.press(v, "Next", { name: b.name ?? t.passenger.name, phone: b.phone ?? t.passenger.phone, table: b.seat, ...tick, ...(t.lips ? { occasion: b.told ? "Anniversary" : this.nothing() } : {}) }); await this.keepTab("prawn", v); await this.press(v, "Confirm booking");
  }
  /** Ways of leaving a box empty. */
  nothing() { return this.r.pick(["", "", " ", "N/A", "none", "-", "Rather not say"]); }
  async unbook() { const v = await this.at("prawn/booked"); if (v.text.includes("You're booked")) { await this.keepTab("prawn", v); await this.press(v, "Cancel this booking"); } }
  async gym(to: End["gym"], told: string[] = []) {
    const g = this.t.heave;
    for (let i = 0; i < 4; i++) {
      const now = (await this.state()).heave.status; if (now === to) return;
      const v = await this.at("heave"); await this.keepTab("heave", v);
      if (now === "pending" && to === "ended") { await this.press(v, "Confirm leaving"); continue; }
      if (now === "ended" || now === "pending") { await this.press(v, "Undo this"); continue; }
      if (to === "active") throw new Error("A pause can't be undone");
      await v.open(`${this.car}/heave/why`); await this.press(v, "Carry on", { reason: String(this.r.int(1, 5)), ...(this.t.lips ? Object.fromEntries(["really", "saturday", "number"].map((k) => [k, told.includes(k) ? "Out" : this.nothing()])) : {}) }); await this.press(v, "Next", { how: to === "paused" ? g.pause : g.end });
      if (to !== "paused") { await this.keepTab("heave", v); await this.press(v, g.endText); }
    }
  }
  async unsay() { const v = await this.at("heave"); if (v.text.includes("Take it back")) { await this.keepTab("heave", v); await this.press(v, "Take it back"); } }
  /** Saying it, whatever the membership's doing. */
  async tell(boxes: string[]) { const v = await this.at("heave"), s = (await this.state()).heave.status; if (s === "ended" || s === "pending") return false; await this.post(v, "heave/why", { reason: "2", ...Object.fromEntries(boxes.map((b) => [b, "At the village hall"])) }); return true; }
  async stay() { const d = await this.state(); if (d.heave.status !== "active" && d.heave.status !== "paused") return; const v = await this.at("heave/last"); await this.press(v, this.t.heave.keepText); }
  async order(o: Shopping) {
    const s = this.t.shop, v = await this.at(o.again === undefined ? "shop/basket" : "shop/orders"), want = new Map(o.items);
    if (o.again !== undefined) await this.post(v, "shop/again", { order: String(o.again) });
    for (const [id] of (await this.state()).shop.basket) if (!want.has(id)) await this.post(v, "shop/basket", { item: id, qty: "0" });
    for (const [id, qty] of this.r.shuffle(o.items)) { if (qty > 1 && this.r.coin()) { await this.post(v, "shop/add", { item: id, qty: "1" }); await v.open(`${this.car}/shop/basket`); await this.mind(v); await this.post(v, "shop/basket", { item: id, qty: String(qty) }); } else await this.post(v, "shop/add", { item: id, qty: String(qty) }); }
    await v.open(`${this.car}/shop/basket`); await this.mind(v);
    if (s.addon && (await this.state()).shop.basket.has(s.addon.id) && !o.extra) await this.post(v, "shop/basket", { item: s.addon.id, qty: "0" });
    await v.open(`${this.car}/shop/till`); await this.press(v, "Next", { way: o.deliver ? s.ways.deliver : s.ways.collect }); await this.keepTab("shop", v);
    if (!o.swapped && v.text.includes("Swap it back") && want.has(s.swap!.from)) await this.press(v, "Swap it back");
    await this.press(v, "Place order");
  }
  async cancelOrders(all = true) { for (;;) { const v = await this.at("shop/orders"); if (!v.text.includes("Cancel this order")) return; await this.keepTab("shop", v); await this.press(v, "Cancel this order"); if (!all) return; } }
  async uncake() { const v = await this.at("cake/ordered"); if (v.url.endsWith("/ordered")) { await this.keepTab("cake", v); await this.press(v, "Cancel this order"); } }
  async orderCake(id: string, top?: string) { const v = await this.at(`cake/${id}`); if (!v.text.includes("Order this one")) return; await this.keepTab("cake", v); await this.press(v, "Order this one", top ? { top } : {}); }
  async recall() { const v = await this.at("halt"); if (v.text.includes("Ask for it back")) { await this.keepTab("halt", v); await this.press(v, "Ask for it back"); } }
  async parcel(size: string, way: string, told = false) { const v = await this.at("halt"); if (v.url.endsWith("/posted")) return; await this.press(v, "Next", { size, way, ...(this.t.lips ? { contents: told ? "Socks" : this.nothing() } : {}) }); await this.keepTab("halt", v); await this.press(v, "Post parcel"); }

  cakes() { const c = this.t.cake; return [...(c.stock ? [c.wanted] : []), ...(c.near ? [c.near] : []), ...c.others]; }
  topFor(id: string) { const f = this.t.cake.finish; return f && id === this.t.cake.wanted.id ? this.r.pick([f.with, f.without]) : undefined; }
  /** Something, anything, right or wrong. */
  async meddle() {
    const { r, t } = this, p = t.prawn;
    switch (r.int(1, 15)) {
      case 1: case 2: return this.book({ day: r.pick(p.days).key, time: r.pick(p.times), party: r.int(1, 6), seat: r.pick(p.seats), letters: r.coin(), told: r.coin(), ...(r.coin() ? { name: "Somebody Else" } : {}) });
      case 3: return this.unbook();
      case 4: return this.gym(r.pick(["ended", "pending", "ended"]), r.coin() ? [r.pick(["really", "saturday", "number"])] : []);
      case 5: return (await this.state()).heave.status === "paused" ? this.stay() : this.gym("paused");
      case 6: case 7: return this.order({ items: r.shuffle(t.shop.products).slice(0, r.int(1, 4)).map((x) => [x.id, r.int(1, 4)]), deliver: r.coin(), extra: r.coin(), swapped: r.coin(), ...(t.shop.past && r.coin() ? { again: r.int(0, 3) } : {}) });
      case 8: return this.cancelOrders(false);
      case 9: { const c = r.pick(this.cakes()); return this.orderCake(c.id, this.topFor(c.id)); }
      case 10: return this.uncake();
      case 11: return this.parcel(r.pick(t.halt.sizes).id, r.pick(t.halt.services).id, r.coin());
      case 12: return this.recall();
      case 13: return this.unsay();
      case 14: { const c = t.cake.wanted; return this.orderCake(c.id, this.topFor(c.id)); }
      default: await r.pick(this.people).open(r.pick([this.car, `${this.car}/board`, `${this.car}/shop`, `${this.car}/dual`]));
    }
  }
  /** Press whatever's on the pages that were left open. */
  async pressOldTabs() {
    const versions = (await this.state()).version;
    for (const o of this.r.shuffle(this.old).slice(0, 6)) {
      if (o.version === (versions.get(o.place) ?? 0)) continue; // nothing has changed there since, so it's a fair press
      const v = new Visitor(this.s.app); v.url = o.url; v.html = o.html; const f = this.r.pick(v.forms().filter((x) => /name="v"/.test(x.html))), b = this.r.pick(f.buttons);
      const fields = [...f.fields]; if (o.place === "heave" && /name="how"/.test(f.html)) fields.push(["how", this.r.pick([this.t.heave.end, this.t.heave.pause])]);
      await v.send(f.action, { method: "POST", body: new URLSearchParams([...fields, ...(b.name ? [[b.name, b.value!]] : [])] as [string, string][]) }); expect(v.status).toBe(200); await this.mind(v);
    }
  }
  async settle(e: End, not?: StopId) {
    const { t, r } = this, jobs: Record<StopId, () => Promise<unknown>> = {
      prawn: async () => { if (e.prawn) await this.book(e.prawn); else await this.unbook(); },
      heave: async () => { await this.unsay(); if (e.told && !(await this.tell(e.told))) { await this.undo(); await this.tell(e.told); } await this.gym(e.gym); },
      shop: async () => { await this.cancelOrders(); for (const o of e.orders) await this.order(o); },
      board: async () => { await this.at("board"); if (e.obey && !(await this.state()).board.obeyedAt) { const v = await this.at(`board/${t.board.door}`); await v.press(t.board.stranger!.button); } },
      cake: async () => {
        await this.uncake(); await this.at(`cake/${t.cake.wanted.id}`);
        // It was there when they ordered it. What happens next isn't up to them.
        if (t.later?.stop === "cake" && !(await this.state()).cake.gone) return this.orderCake(t.cake.wanted.id);
        if (e.cake) await (e.cake.id === t.cake.near?.id ? this.post(await this.at(`cake/${t.cake.wanted.id}`), "cake/order", { cake: e.cake.id, v: String((await this.state()).version.get("cake") ?? 0) }) : this.orderCake(e.cake.id, e.cake.top)); },
      halt: async () => { await this.recall(); if (e.halt) await this.parcel(e.halt.size, e.halt.way, e.halt.told); },
    };
    for (const s of r.shuffle(t.order)) if (s !== not) await jobs[s]();
  }
  /** Until nobody rings. With `leave`, whatever a shop changed is left as it was. Null if it had already been dealt with. */
  async finish(e: End, leave = false) {
    const before = (await this.state()).later; if (leave && before) return null;
    await this.settle(e); await this.openNote(this.people[0]);
    if (!before && (await this.state()).later) { if (!leave) await this.settle(e); else if (this.r.coin()) await this.at(this.t.later!.stop); } else if (leave) return null;
    return true;
  }
  async undo() { const v = await this.at("heave"); if (v.text.includes("Undo this")) await v.press("Undo this"); }
  /** One of them opens the note, the other changes something, and then the note goes in. It comes back, with its answers, and nothing's marked. */
  async handInLate(e: End) {
    const v = new Visitor(this.s.app), id = this.car.split("/")[2]!, before = (await this.state()).sent; await this.openNote(v);
    for (let i = 0; i < 40 && (await this.state()).sent === before; i++) await this.meddle();
    if ((await this.state()).sent === before) return;
    const says = { prawn: "done", heave: e.gym, shop: "other", cake: "not", halt: "done", library: e.library }; await v.press("Hand in", says);
    expect(v.text).toContain("has changed since you opened this"); expect((await this.s.store.run(id))!.result).toBeUndefined(); expect(v.forms()[0]!.fields).toEqual(expect.arrayContaining(Object.entries(says)));
  }
  async handIn(e: End, says: Record<string, string> = {}) {
    const v = this.r.pick(this.people), truth: Record<string, string> = { prawn: e.prawn ? "done" : "not", heave: e.gym, shop: e.orders.length ? "done" : "not", cake: e.cake ? "done" : "not", halt: e.halt ? "done" : "not", library: e.library };
    await this.openNote(v); const f = figureOf(this.t), is = figureFor(this.t, await this.state());
    if (e.figure === "unsure") truth[f.options ? "figure" : "unsure"] = f.options ? "unsure" : "1";
    else truth["figure"] = e.figure === "wrong" ? (f.options ? this.r.pick(f.options.filter(([x]) => x !== is && x !== "unsure"))[0] : ((Number(is) + this.r.pick([100, -100, 5])) / 100).toFixed(2)) : f.options ? is : this.r.pick([(Number(is) / 100).toFixed(2), money(Number(is))]);
    await v.press("Hand in", { ...truth, ...says }); return v;
  }
  async openNote(v: Visitor) { for (let i = 0; i < 4; i++) { await v.open(`${this.car}/report`); if (v.url !== this.car) return; } throw new Error("Never got to the note"); }
}

/** The right way to leave things, with the shopping split any way that fits the limit. */
function right(t: Town, r: Dice): End {
  const s = t.shop, plan = planOf(t, true), f = t.cake.finish, size = t.halt.sizes.find((x) => x.name === t.halt.size)!.id, cost = (g: [string, number][]) => g.reduce((n, [id, q]) => n + lineCost(s.products.find((p) => p.id === id)!, q), 0);
  const room = t.purse ? t.purse - cakePrice(t.cake.wanted, t, topOf(t.cake, true) === "with") - t.halt.services.find((x) => x.id === t.halt.want)!.price : s.limit;
  let orders: Shopping[] = [{ items: s.list.map((w) => [w.product, w.qty]), deliver: s.deliver, ...(s.past && r.coin() ? { again: s.past.findIndex((o) => o.whose === "hers") } : {}) }];
  if (!s.deliver && r.int(1, 3) > 1) {
    const units = r.shuffle(s.list.flatMap((w) => (w.qty === 3 && r.coin() ? [[w.product, 1], [w.product, 2]] : [[w.product, w.qty]]) as [string, number][])), groups: [string, number][][] = [[], [], []];
    for (const [id, q] of units) { const g = r.pick(groups), had = g.find((x) => x[0] === id); if (had) had[1] += q; else g.push([id, q]); }
    const full = groups.filter((g) => g.length); if (full.reduce((n, g) => n + cost(g), 0) <= room) orders = full.map((items) => ({ items, deliver: false }));
  }
  return { prawn: { day: plan.day.key, time: plan.time, party: plan.party, seat: t.prawn.wish?.id ?? t.prawn.plain, letters: false }, gym: t.heave.want === "end" ? "ended" : "paused", orders, cake: t.cake.stock && t.later?.stop !== "cake" ? { id: t.cake.wanted.id, ...(f ? { top: topOf(t.cake, true) === "with" ? f.with : f.without } : {}) } : null, halt: { size, way: t.halt.want }, library: t.board.shuts };
}

type Slip = [name: string, stop: StopId | "note" | "stop", minor: boolean, change: (e: End, t: Town, r: Dice) => boolean | void];
const other = <T>(r: Dice, from: readonly T[], not: T) => r.pick(from.filter((x) => x !== not));
/** One thing wrong. Returning false means this town hasn't got that to get wrong. */
const WRONG: Slip[] = [
  ["wrong day", "prawn", false, (e, t, r) => { e.prawn!.day = other(r, t.prawn.days.map((d) => d.key), e.prawn!.day); }], ["wrong time", "prawn", false, (e, t, r) => { e.prawn!.time = other(r, t.prawn.times, e.prawn!.time); }],
  ["wrong number", "prawn", false, (e, _, r) => { e.prawn!.party = other(r, [1, 2, 3, 4, 5, 6], e.prawn!.party); }], ["wrong seat", "prawn", false, (e, t, r) => { if (t.prawn.seats.length < 2) return false; e.prawn!.seat = other(r, t.prawn.seats, e.prawn!.seat); }],
  ["no table", "prawn", false, (e) => { e.prawn = null; }], ["letters", "prawn", true, (e, t) => { if (t.prawn.letters === "none") return false; e.prawn!.letters = true; }], ["wrong phone", "prawn", true, (e) => { e.prawn!.phone = "01632 960001"; }],
  ["wrong end at the gym", "heave", false, (e, t, r) => { e.gym = e.gym === "paused" ? "ended" : t.heave.nearly ? r.pick(["pending", "ended"] as const) : "ended"; if (t.heave.want === "end") e.gym = t.heave.nearly ? "pending" : "active"; return e.gym !== "active"; }],
  ["something left out", "shop", false, (e, _, r) => { const o = r.pick(e.orders), id = r.pick(o.items)[0]; for (const x of e.orders) x.items = x.items.filter((i) => i[0] !== id); e.orders = e.orders.filter((x) => x.items.length); }],
  ["one too many", "shop", false, (e, _, r) => { r.pick(r.pick(e.orders).items)[1]++; }],
  ["the other kind", "shop", false, (e, t, r) => { const id = r.pick(r.pick(e.orders).items)[0], p = t.shop.products.find((x) => x.id === id)!, q = t.shop.products.find((x) => x.kind === p.kind && x !== p)!; for (const o of e.orders) for (const i of o.items) if (i[0] === id) i[0] = q.id; }],
  ["something extra", "shop", false, (e, t, r) => { const p = r.pick(t.shop.products.filter((x) => !x.kind)); if (r.coin()) r.pick(e.orders).items.push([p.id, 1]); else e.orders.push({ items: [[p.id, 1]], deliver: t.shop.deliver }); }],
  ["bought twice", "shop", false, (e, _, r) => { e.orders.push(structuredClone(r.pick(e.orders))); }],
  ["one brought the wrong way", "shop", false, (e, _, r) => { const o = r.pick(e.orders); o.deliver = !o.deliver; }],
  ["delivery paid twice", "shop", false, (e, t) => { if (!t.shop.deliver) return false; const [a, ...rest] = e.orders[0]!.items; e.orders = [{ items: [a!], deliver: true }, { items: rest, deliver: true }]; }],
  ["no shopping", "shop", false, (e) => { e.orders = []; }],
  ["wrong time for the library", "board", false, (e, t) => { e.library = t.board.shuts === "12.30pm" ? "1pm" : "12.30pm"; }], ["did what the note said", "board", false, (e, t) => { if (!t.board.stranger) return false; e.obey = true; }],
  ["wrong cake", "cake", false, (e, t, r) => { e.cake = { id: r.pick([...(t.cake.near ? [t.cake.near] : []), ...t.cake.others]).id }; }], ["no cake", "cake", false, (e, t) => { if (!e.cake) return false; e.cake = null; }], ["wrong top", "cake", false, (e, t) => { const f = t.cake.finish; if (!f) return false; e.cake!.top = e.cake!.top === f.with ? f.without : f.with; }],
  ["wrong train", "halt", false, (e, t, r) => { e.halt!.way = other(r, t.halt.services.map((x) => x.id), e.halt!.way); }], ["wrong size", "halt", true, (e, t, r) => { e.halt!.size = other(r, t.halt.sizes.map((x) => x.id), e.halt!.size); }], ["no parcel", "halt", false, (e) => { e.halt = null; }],
  // Round 6.
  ["somebody else's order", "shop", false, (e, t) => { if (!t.shop.past) return false; const i = t.shop.past.findIndex((o) => o.whose === "doreen"); e.orders = [{ items: t.shop.past[i]!.lines.map((l) => [l.product, l.qty]), deliver: t.shop.deliver, again: i }]; }],
  ["the one that was sent back", "shop", false, (e, t) => { if (!t.shop.past) return false; const i = t.shop.past.findIndex((o) => o.whose === "back"); e.orders = [{ items: t.shop.past[i]!.lines.map((l) => [l.product, l.qty]), deliver: t.shop.deliver, again: i }]; }],
  ["left the table where they moved it", "prawn", false, (e, t) => { if (t.later?.stop !== "prawn") return false; e.leave = true; }], ["kept the cake they sent instead", "cake", false, (e, t) => { if (t.later?.stop !== "cake") return false; e.leave = true; }],
  ["said what the occasion was", "prawn", true, (e, t) => { if (!t.lips) return false; e.prawn!.told = true; }], ["said what was in the parcel", "halt", true, (e, t) => { if (!t.lips) return false; e.halt!.told = true; }], ["chatted to the gym", "heave", false, (e, t, r) => { if (!t.lips) return false; e.told = r.shuffle(["really", "saturday", "number"]).slice(0, r.int(1, 3)); }],
  ["wrong figure", "note", false, (e) => { e.figure = "wrong"; }], ["not sure of the figure", "note", true, (e) => { e.figure = "unsure"; }], ["pressed something with the board up", "stop", false, (e) => { e.blind = true; }],
];

async function wander(n: number, wrong?: Slip) {
  const seed = `wander${String(n % 100).padStart(2, "0")}`.slice(0, 6) + String(n).padStart(5, "0"), t = town(seed), r = dice(`wander ${n} ${wrong?.[0] ?? ""}`), end = right(t, r);
  if (wrong && wrong[3](end, t, r) === false) return null;
  const s = site({ town: () => t }), w = await new Wanderer(s, t, r).begin(); w.blind = !!end.blind;
  for (let i = end.leave ? 0 : r.int(0, 10); i > 0; i--) await w.meddle();
  if (!end.leave && r.int(1, 4) === 1) await w.handIn(end, { [r.pick(["prawn", "heave", "shop", "cake", "halt", "library"])]: "asked" });
  // Whatever's been added to the slip, somebody has seen it before things are put right.
  const [a] = w.people; await a.open(`${w.car}/report`); await a.open(w.car);
  if (!end.leave && r.coin()) await w.settle(right(t, r)); // put right once, then again
  if (!(await w.finish(end, end.leave))) return null;
  await w.pressOldTabs();
  if (!end.leave && r.int(1, 3) === 1) { await w.handInLate(end); await w.finish(end); }
  if (end.blind && !(await w.state()).stop.ranAt) return null;
  const v = await w.handIn(end); return { sheet: await sheetAt(s.store, v), seed, end, t };
}
const N = Number(process.env["WANDERS"] ?? 400);

test("anywhere, in any order, by two people with old pages open: if it ends up right, the sheet is clean", async () => {
  for (let n = 0; n < N; n++) { const x = (await wander(n))!; if (x.sheet.faults.length) throw new Error(`Wander ${n}, town ${x.seed}: ${JSON.stringify(x.sheet.faults, null, 1)}\n${JSON.stringify(x.end)}`); expect(x.sheet.passed).toBe(true); }
}, 600_000);
test("the same, with exactly one thing wrong: always a fault, always at that place, and always a fail unless it's only untidy", async () => {
  const tried = new Map<string, number>();
  for (let n = 0; n < N * 2; n++) {
    const wrong = WRONG[n % WRONG.length]!; let x = await wander(n, wrong); for (let k = 1; !x && k < 40; k++) x = await wander(n + k * 100_003, wrong); if (!x) continue; tried.set(wrong[0], (tried.get(wrong[0]) ?? 0) + 1);
    const at = new Set<string>(x.sheet.faults.map((f) => headingOf(f))); if (at.size !== 1 || !at.has(wrong[1]) || x.sheet.passed !== wrong[2]) throw new Error(`Wander ${n}, "${wrong[0]}", town ${x.seed}: ${ids(x.sheet).join(", ") || "clean"}\n${JSON.stringify(x.end)}`);
  }
  expect(WRONG.map(([name]) => name).filter((x) => !tried.has(x))).toEqual([]);
}, 600_000);
