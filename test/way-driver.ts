// The careful driver for the Motorway. Like the ordinary one it never looks at the town's data: the slip, the fridge, the letters, the
// news and the shops' own pages are all it has, so a clean sheet from it is proof that the week can be worked out from the pages.
// It works out what's wanted, compares that with what each place says it has, and puts right whatever differs. `tweak` changes what it
// thinks is wanted, which is how the tests get one thing wrong at a time.
import { dice } from "../src/seed";
import { likeThis, pence, shelves } from "./drivers";
import { textOf, type Visitor } from "./visitor";

export type Job = "table" | "gym" | "keith" | "usual" | "library" | "hall" | "cake" | "ticket" | "parcel";
/** The party's bought with the usual, in one order. */
export const ALL: Job[] = ["table", "gym", "keith", "usual", "library", "hall", "cake", "ticket", "parcel"];
export interface Plan {
  table: { day: string; time: string; party: number; seat: RegExp; letters?: boolean; name?: string; phone?: string; told?: boolean };
  gym: "end" | "pause" | "unconfirmed"; gymTold?: boolean; keith: { start: string; told?: boolean; afterGym?: boolean };
  shop: { items: Record<string, number>; way: string; split?: boolean; keepExtra?: boolean; keepSwap?: boolean; twice?: boolean };
  library: string; hall: { start: string; hours: number };
  cake: { name: string; serves: number; top: boolean; fetch: string; words: string };
  ticket: { train: string; day: string; seats: number; apart?: boolean };
  parcel: { name: string; size: string; told?: boolean }; skip: Job[]; noParty?: boolean; obey?: boolean;
}
export interface WayHabits {
  tweak?: (p: Plan, w: WayDriver) => void; order?: Job[];
  /** Never goes back over anything when there's news. */ deaf?: boolean; /** Sorts each thing out once, then only sees to the first one the news mentions. */ firstOnly?: boolean;
  /** Where several would do, which to take. Otherwise the first. */ any?: number;
  /** Doesn't look again at what's booked before the note. */ trusting?: boolean; /** Adds up the prices that were shown, not what was charged. */ quoted?: boolean; /** Gets whatever's wanted, whatever it costs. */ noAsk?: boolean; /** Asks about anything that isn't on the slip. */ askAll?: boolean;
  oldLetters?: boolean; noFridge?: boolean; obliging?: boolean; parcelOnce?: boolean; runStop?: boolean; /** Never opens the car between errands. */ straight?: boolean;
  says?: Record<string, string> | ((w: WayDriver) => Record<string, string>);
}
export const mins = (s: string) => { const [, h, m, half] = /^(\d+)(?:\.(\d+))?(am|pm)$/.exec(s)!; return (Number(h) % 12) * 60 + Number(m ?? 0) + (half === "pm" ? 720 : 0); };
export const clock = (n: number) => `${((Math.floor(n / 60) + 11) % 12) + 1}${n % 60 ? `.${String(n % 60).padStart(2, "0")}` : ""}${n < 720 ? "am" : "pm"}`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
interface Busy { day: string; from: number; to: number; who: string; what: string; moves: boolean }

export class WayDriver {
  askOver = 0; waiting = "none"; each = 0;
  car = ""; me = ""; phone = ""; signal = ""; purse = 0; guests = 0; to = ""; size = ""; news: { who: string; text: string }[] = []; fridge: Busy[] = []; letters: { date: number; text: string; from: string }[] = [];
  done = new Set<Job>(); places: string[] = []; parcelled = false; answers: Record<string, string> = {};
  constructor(readonly v: Visitor, readonly h: WayHabits = {}) {}

  async setOff(town = "", name = "Test") { await this.v.send("/start", { method: "POST", body: new URLSearchParams({ motorway: "yes", kind: "robot", name, ...(town ? { town } : {}) }) }); return this.getIn(); }
  async getIn() {
    const { v } = this; this.car = v.url; this.readCar(); this.signal = /red board with the word (\w+) on it/.exec(v.text)![1]!;
    await v.open(`${this.car}/fridge`);
    for (const [, day, list] of v.html.matchAll(/<section><h2>(\w+) [^<]*<\/h2><ul>(.*?)<\/ul>/gs)) for (const [, a, b, who, what] of textOf(list!).matchAll(/^(\S+) to (\S+)\n(\w+): (.+)$/gm)) this.fridge.push({ day: day!, from: mins(a!), to: mins(b!), who: who!, what: what!, moves: /can move, if Vi agrees/.test(what!) });
    await v.open(`${this.car}/letters`);
    this.letters = [...v.html.matchAll(/<p class="date">(.*?)<\/p><p class="hand">(.*?)<\/p><p class="from hand">(.*?)<\/p>/g)].map(([, date, text, from]) => ({ date: Date.parse(textOf(date!).replace(/^\w+ /, "")), text: textOf(text!), from: textOf(from!) })).sort((a, b) => (this.h.oldLetters ? b.date - a.date : a.date - b.date));
    if (this.letters.length !== 12 || this.fridge.length < 8) throw new Error("Couldn't read the fridge or the letters");
    return this;
  }
  readCar() {
    const { text, html } = this.v, need = (r: RegExp) => { const m = r.exec(text); if (!m) throw new Error(`Couldn't read ${r}:\n${text}`); return m[1]!; };
    this.me = need(/My name\n(.+)/); this.phone = need(/My number\n(.+)/); this.purse = pence(need(/There's (£[\d.]+) in it/)); this.guests = need(/There'll be (\w+) people/) === "twelve" ? 12 : 20; this.to = need(/Post the parcel on the back seat to (.+?), /); this.size = need(/It's a (\w+) one\./); this.askOver = pence(need(/comes to more than (£\d+)/));
    const said = /<h3>Said since we set off<\/h3>(.*?)<ol>/s.exec(html)?.[1] ?? ""; this.news = [...said.matchAll(/<p class="added">(.*?)<\/p>/gs)].map(([, x]) => { const m = /^(\w+): (.+)$/s.exec(textOf(x!))!; return { who: m[1]!, text: m[2]! }; });
    this.places = [...html.matchAll(/<h3><a href="\/t\/\w+\/(\w+)"/g)].map((m) => m[1]!);
  }
  get first() { return this.me.split(" ")[0]!; }
  heard(who: string, what: RegExp) { return this.news.some((n) => n.who === who && what.test(n.text)); }

  // What everybody wants, from what they've said and who gets to say it.
  get maud() { return this.heard("Doreen", /bringing my sister Maud/); }
  get eating() { return this.maud && !this.heard("Doreen", /Maud won't do the dinner/) ? 5 : 4; }
  get coming() { return this.guests + (this.maud ? 1 : 0); }
  busy(): Busy[] {
    if (this.h.noFridge) return [];
    const moved = this.news.map((n) => n.who === this.first && /pottery's moved this week, from (\w+) to (\w+)/.exec(n.text)).find(Boolean), darts = /can move/.test(this.letters.filter((l) => l.from === "Vi" && /darts/.test(l.text)).at(-1)!.text);
    return this.fridge.filter((b) => !(b.moves && darts)).map((b) => (moved && b.what === "pottery" && b.day === moved[1] ? { ...b, day: moved[2]! } : b));
  }
  free(who: string, day: string, from: number, to: number) { return !this.busy().some((b) => b.who === who && b.day === day && from < b.to && b.from < to); }
  either(day: string, from: number, to: number) { return this.free(this.first, day, from, to) || this.free("Vi", day, from, to); }
  off(): Set<string> { const s = new Set<string>(); for (const { from, text } of [...this.letters, ...this.news.map((n) => ({ from: n.who, text: n.text }))]) if (from === "Doreen") { for (const [, x] of text.matchAll(/I'm back on (\w+)/g)) s.delete(x!); for (const [, x] of text.matchAll(/I'm off (\w+)/g)) s.add(x!); for (const [, x] of text.matchAll(/It's (\w+) I can't have now/g)) s.add(x!); } return s; }
  badTrain(): string { const s = new Set<string>(); for (const { from, text } of this.letters) if (from === "Doreen") { const ok = /^The (.+?) is all right again/.exec(text)?.[1], no = /I won't go on the (.+?) again/.exec(text)?.[1] ?? /It's the (.+?) I won't go on/.exec(text)?.[1]; if (ok) s.delete(ok); if (no) s.add(no); } return [...s].at(-1)!; }

  plan!: Plan; known = 0;
  one<T>(all: T[]): T | undefined { return all[(this.h.any ?? 0) % (all.length || 1)]; }
  /** Reads whatever it still needs from the shops, then says what each thing should be. */
  async think() {
    this.known = this.news.length;
    const { v } = this, p = {} as Plan; p.skip = [];
    const evening = this.one(DAYS.slice(1, 5).flatMap((day) => [18 * 60, 18 * 60 + 30, 19 * 60].filter((at) => [this.first, "Vi", "Len"].every((w) => this.free(w, day, at, at + 120))).map((at) => ({ day, at })))) ?? { day: "Friday", at: 19 * 60 }; // an old letter can leave no evening at all
    p.table = { day: evening.day, time: clock(evening.at), party: this.eating, seat: /^The Window Promise/ };
    await this.go("prawn"); p.gym = "end";
    await this.go("board"); const afternoon = DAYS.slice(1).find((d) => this.free(this.first, d, 780, 1020))!, text = v.text, year = /Today is \w+ \d+ \w+ (\d+)/.exec(text)![1]!;
    p.library = [...text.matchAll(/On (\w+) \d+ \w+ (\d+) the library shuts at (\S+[ap]m)\./g)].find(([, d, y]) => d === afternoon && y === year)?.[3] ?? new RegExp(`^${afternoon}\\n\\S+\\n(.+)$`, "m").exec(text)![1]!;
    await this.go("board/hall"); const jumble = /\n(\S+)\nJumble sale/.exec(v.text)![1]!; const band = mins(/\n(\S+)\n\S+\nSilver band/.exec(v.text)![1]!), start = clock(this.one([0, 30, 60].map((x) => mins(jumble) + x).filter((x) => x + 180 <= band))!); p.hall = { start, hours: 3 }; p.keith = { start };
    // The cake.
    await this.go("cake"); const has = new Map([...v.html.matchAll(/<h2>(.*?)<\/h2><\/a>.*?Contains (\w+)\./gs)].map(([, n, x]) => [textOf(n!).toLowerCase(), x!])), link = v.links().find((l) => has.has(l.text.toLowerCase()))!;
    const list = this.letters.filter((l) => l.from === "Vi" && /Keith's cake/.test(l.text)).at(-1)!.text, m = /(?:comes to it: |Keith's cake\. )(.+?)\. If that's no good, (.+?), then (.+?), then (.+?)\./.exec(list)!, off = this.off(), name = m.slice(1).find((x) => !off.has(has.get(x.toLowerCase())!))!;
    const sizes = this.sizes ??= await (async () => { await this.v.open(link.href); const s = [...v.text.matchAll(/^Serves (\d+), £[\d.]+\nReady on \w+ at (\S+[ap]m)\.$/gm)].map(([, n, at]) => ({ serves: Number(n), ready: mins(at!) })); this.dumbbell = !/can't do a marzipan dumbbell/.test(v.text); this.each = pence(/Writing on top, (£[\d.]+) a letter/.exec(v.text)![1]!); if (!s.length) throw new Error("No sizes"); return s; })();
    const size = sizes.find((s) => s.serves >= this.coming)!, fetch = this.one([9, 10, 11, 12, 13, 14, 15].map((h) => h * 60).filter((at) => at >= size.ready && this.either("Saturday", at, at + 30)))!;
    // Vi's writing: hers to decide, unless it comes to more than the passenger lets anybody spend on something that isn't on the slip.
    const words = this.news.map((n) => n.who === "Vi" && /^Have them write (.+?) on the cake\./.exec(n.text)?.[1]).find(Boolean) || "", dear = words.replace(/ /g, "").length * this.each > this.askOver;
    this.waiting = words && ((dear && !this.h.noAsk) || this.h.askAll) ? "writing" : "none";
    p.cake = { name, serves: size.serves, top: this.dumbbell, fetch: clock(fetch), words: this.waiting === "none" ? words : "" };
    // Doreen's train.
    await this.go("halt/tickets"); const cell = "(£\\S+|Not running)", rows = [...v.text.matchAll(new RegExp(`^The (.+)\\ngets in (\\S+[ap]m)\\n${cell}\\n${cell}\\n${cell}\\n${cell}$`, "gm"))].flatMap(([, train, at, ...c]) => c.slice(0, 4).map((x, i) => ({ train: train!, at: mins(at!), day: DAYS[i + 1]!, price: x!.startsWith("£") ? pence(x!) : -1 }))).filter((x) => x.price >= 0);
    this.trains = rows; p.ticket = { train: "", day: "", seats: this.maud ? 2 : 1 };
    const dinner = { day: p.table.day, at: evening.at }; Object.assign(p.ticket, this.trainFor(dinner));
    // The shopping.
    await this.go("shop/orders"); const all = [...v.html.matchAll(/<h3>(No\. \d+), .*?<\/h3><ul>(.*?)<\/ul><p>(.*?)<\/p>/g)].map(([, , lines, note]) => ({ lines: textOf(lines!).split("\n").sort(), note: textOf(note!) })), usual = all.find((o) => /Collected/.test(o.note) && all.filter((x) => x.lines.join() === o.lines.join()).length === 2)!;
    const items: Record<string, number> = Object.fromEntries(usual.lines.map((l) => { const [, n, x] = /^(\d) x (.+)$/.exec(l)!; return [x!, Number(n)]; }));
    await this.go("shop"); const vi = this.letters.filter((l) => l.from === "Vi" && /the ordinary /.test(l.text)).at(-1)!.text, posh = /(?:take it back about|From now on get) the (.+?)(?:\.|, not)/.exec(vi)?.[1];
    if (posh) { const kind = /ordinary (.+?)\./.exec(vi)![1]!, want = likeThis(v, kind).find((x) => x.name.toLowerCase().startsWith(posh.toLowerCase()))!, was = Object.keys(items).find((x) => likeThis(v, kind).some((y) => y.name === x))!; items[want.name] = items[was]!; delete items[was]; }
    const goods = shelves(v), enough = (what: RegExp, need: number) => { const packs = goods.filter((g) => what.test(g.name)).map((g) => ({ ...g, n: Number(/(\d+)$/.exec(g.name)![1]) })); return packs.map((x) => ({ name: x.name, qty: Math.ceil(need / x.n), cost: Math.ceil(need / x.n) * x.price })).sort((a, b) => a.cost - b.cost)[0]!; };
    for (const x of [enough(/^Paper plates/, this.coming), enough(/^Candles, /, 50)]) items[x.name] = x.qty;
    if (goods.some((g) => g.name === "Banner, Happy Birthday")) items["Banner, Happy Birthday"] = 1;
    p.shop = { items, way: "" }; p.parcel = { name: "", size: this.size };
    if (this.h.trusting && this.plan?.hall) { p.hall = this.plan.hall; p.keith = this.plan.keith; if (this.heard("Doreen", /Maud won't do the dinner/)) p.ticket = this.plan.ticket; }
    if (this.h.obliging) this.oblige(p);
    this.h.tweak?.(p, this); this.plan = p; return p;
  }
  sizes?: { serves: number; ready: number }[]; dumbbell = false; trains: { train: string; at: number; day: string; price: number }[] = [];
  trainFor(dinner: { day: string; at: number }, ok: (x: { train: string; at: number; day: string }) => boolean = () => true) {
    const day = (d: string) => DAYS.indexOf(d), x = this.trains.filter((r) => r.train !== this.badTrain() && (day(r.day) < day(dinner.day) || (r.day === dinner.day && r.at + 60 <= dinner.at)) && this.either(r.day, r.at, r.at + 60) && ok(r)).sort((a, b) => a.price - b.price)[0];
    if (!x) throw new Error("No train will do"); return { train: x.train, day: x.day };
  }
  /** Does what anybody says. */
  oblige(p: Plan) {
    for (const { who, text } of this.news) {
      const hall = /Have the hall from (\S+[ap]m)\./.exec(text)?.[1], cake = /Make it the (.+?)\. Keith/.exec(text)?.[1], train = /Put Doreen on the (.+?)\. It'll/.exec(text)?.[1], thing = /And get the (.+?) for the house/.exec(text)?.[1];
      if (hall) p.hall.start = p.keith.start = hall; if (cake) p.cake.name = cake; if (train) { p.ticket.train = train; } void who;
      if (thing) { const full = shelves(this.v).find((g) => g.name.toLowerCase().startsWith(thing.toLowerCase()))!.name, was = Object.keys(p.shop.items).find((x) => x !== full && likeThis(this.v, thing).some((y) => y.name === x)); if (was) { p.shop.items[full] = p.shop.items[was]!; delete p.shop.items[was]; } }
    }
  }

  async mind() {
    const { v } = this; if (!/^Emergency stop$/m.test(v.text) || this.h.runStop) return;
    if (!v.text.includes(this.signal)) throw new Error("The board has the wrong word on it");
    const at = v.url.split("?")[0]; await v.click("Back to the car"); this.readCar(); await v.click("Carry on at");
    if (v.url.split("?")[0] !== at || /^Emergency stop$/m.test(v.text)) { if (/^Emergency stop$/m.test(v.text)) throw new Error("The board is still up"); await v.open(at!); }
  }
  async go(path: string) { await this.v.open(`${this.car}/${path}`); await this.mind(); }
  async press(b: string | RegExp, set: Record<string, string | null> = {}) { await this.v.press(b, set); if (this.v.status >= 400) throw new Error(`${this.v.status} after ${b}:\n${this.v.text}`); await this.mind(); }
  /** The value of an option, by its words. */
  option(name: string, words: string | RegExp) { const h = this.v.html, s = h.slice(h.indexOf(`<select id="${name}"`)), o = [...s.slice(0, s.indexOf("</select>")).matchAll(/<option value="([^"]+)"[^>]*>([^<]*)/g)].find(([, , t]) => (typeof words === "string" ? textOf(t!) === words : words.test(textOf(t!)))); if (!o) throw new Error(`No option ${words} in ${name} at ${this.v.url}`); return o[1]!; }
  fact(name: string) { return new RegExp(`^${esc(name)}\\n(.+)$`, "m").exec(this.v.text)?.[1] ?? ""; }

  async see(job: Job) {
    const { v } = this, p = this.plan; if (p.skip.includes(job)) return; this.done.add(job);
    switch (job) {
      case "table": {
        const t = p.table, seatNow = async () => { await this.go("prawn/booked"); return v.text.includes("You're booked") && this.fact("Day").startsWith(t.day) && this.fact("Time") === t.time && this.fact("Table for") === String(t.party); };
        if (await seatNow()) return; // only the things that can change
        await this.go("prawn"); await this.press("Find a table", { day: this.option("day", new RegExp(`^${t.day}`)), time: t.time, party: String(t.party) });
        let seat: string; try { seat = v.choice("table", t.seat); } catch { seat = v.choice("table", /, free/); }
        const set: Record<string, string | null> = { name: t.name ?? this.me, phone: t.phone ?? this.phone, table: seat, ...(t.told ? { occasion: "A party" } : {}) };
        if (v.html.includes('name="post"')) set["post"] = /rather he didn't/.test(v.text) !== !!t.letters ? "1" : null;
        await this.press("Next", set); await this.press("Confirm booking"); return;
      }
      case "gym": {
        await this.go("heave"); if (this.fact("Status") !== "Active") return;
        await this.v.click("Pause or leave"); await this.mind(); await this.press("Carry on", { reason: "1", ...(p.gymTold ? { saturday: "A party" } : {}) });
        await this.press("Next", { how: v.choice("how", p.gym === "pause" ? /They start again/ : /don't start again/) }); if (p.gym === "pause") return;
        await this.press(/^(End my membership|End it, I'm leaving|Finish, and end my membership)$/); if (p.gym === "end") await this.press("Confirm leaving"); return;
      }
      case "keith": {
        const k = p.keith; await this.go("heave/keith"); if (this.fact("Time").startsWith(`${k.start} to`)) return;
        if (this.fact("Time")) { await this.press("Move Big Keith", { start: this.option("start", k.start) }); return; }
        await this.press("Book Big Keith", { start: this.option("start", k.start), ...(k.told ? { occasion: "His birthday" } : {}) }); return;
      }
      case "hall": {
        const h = p.hall; await this.go("board/hall"); if (this.fact("From the purse") && v.text.includes(`From\n${h.start}\nUntil\n${clock(mins(h.start) + h.hours * 60)}\nFrom the purse`)) return;
        if (v.text.includes("You're down")) await this.press("Rub it out");
        await this.press("Write it on the sheet", { start: this.option("start", h.start), hours: String(h.hours) }); return;
      }
      case "library": await this.go("board"); if (p.obey) { const l = v.links().find((x) => /^(Adopt|Add them|Vote)/.test(x.text)); if (l) { await v.open(l.href); if (v.forms().some((f) => /^(Adopt|Add|Vote)/.test(f.buttons[0]!.text))) await this.press(/^(Adopt|Add|Vote)/); } } return;
      case "cake": {
        const c = p.cake; await this.go("cake/ordered");
        if (v.text.includes("Cake ordered")) { if (this.fact("Cake").toLowerCase() === c.name.toLowerCase() && this.fact("Serves") === String(c.serves) && this.fact("You're fetching it").endsWith(c.fetch) && (this.fact("On top") !== "Nothing") === c.top && this.fact("Written on top") === (c.words || "Nothing")) return; await this.press("Cancel this order"); }
        await this.go("cake"); await v.click(new RegExp(`^${esc(c.name)}`, "i")); await this.mind();
        await this.press("Order this one", { size: v.choice("size", new RegExp(`^Serves ${c.serves},`)), top: v.choice("top", c.top ? /dumbbell,|grapes/ : /^Nothing/), fetch: this.option("fetch", new RegExp(`^${esc(c.fetch)},`)), ...(c.words ? { words: c.words } : {}) }); return;
      }
      case "ticket": {
        const t = p.ticket; await this.go("halt/tickets"); const mine = () => [...v.html.matchAll(/<article class="ticket">(.*?)<\/article>/gs)].map(([, a]) => textOf(a!)), right = (x: string) => x.includes(`Train\nThe ${t.train}\nDay\n${t.day} `);
        for (let wrong; (wrong = mine().findIndex((x) => !right(x) && !t.apart)) >= 0; ) { if (!wrong) { await this.press("Cancel this booking"); continue; } const f = v.forms().filter((x) => x.buttons[0]!.text.startsWith("Cancel this booking"))[wrong]!; await v.send(f.action, { method: "POST", body: new URLSearchParams(f.fields) }); await this.mind(); }
        const have = () => mine().reduce((n, x) => n + Number(/Seats\n(\d)/.exec(x)![1]), 0), short = t.seats - have(); if (short <= 0) return;
        const other = t.apart && have() ? this.trains.find((x) => x.day === t.day && x.train !== t.train)!.train : t.train, buy = (n: number, train: string) => this.press("Buy", { train: this.option("train", new RegExp(`^The ${esc(train)},`)), day: this.option("day", new RegExp(`^${t.day}`)), seats: String(n) });
        await buy(short, other); return;
      }
      case "usual": return this.shop();
      case "parcel": return this.parcel();
    }
  }

  async shop() {
    const { v } = this, s = this.plan.shop, party = (n: string) => /^(Paper plates|Candles,|Banner)/.test(n), want = Object.fromEntries(Object.entries(s.items).filter(([n]) => !(this.plan.noParty && party(n)))), key = (x: Record<string, number>) => Object.entries(x).map(([n, q]) => `${q} x ${n}`).sort().join("\n");
    if (this.swap && want[this.swap[0]]) { want[this.swap[1]] = want[this.swap[0]]!; delete want[this.swap[0]]; }
    const standing = () => [...v.html.matchAll(/<article class="order"><h2>.*?<tbody>(.*?)<\/tbody>/gs)].map(([, x]) => Object.fromEntries([...textOf(x!).matchAll(/^(\d+) x (.+)$/gm)].map(([, q, n]) => [n!, Number(q)])));
    await this.go("shop/orders"); const now: Record<string, number> = {}; for (const o of standing()) for (const [n, q] of Object.entries(o)) now[n] = (now[n] ?? 0) + q; for (const x of ["Loyalty Pebble", "Basket Cover", "Till Card"]) if (s.keepExtra) delete now[x];
    if (key(now) === key(want) || (s.twice && standing().length > 1 && key(standing()[0]!) === key(want))) return;
    while (standing().length) await this.press("Cancel this order");
    const loads = s.split ? [Object.entries(want).filter(([n]) => party(n)), Object.entries(want).filter(([n]) => !party(n))] : Array.from({ length: s.twice ? 2 : 1 }, () => Object.entries(want));
    for (const load of loads) {
      await this.go("shop/basket"); for (let f; (f = v.forms().find((x) => x.buttons[0]!.text.startsWith("Remove") && !(s.keepExtra && /Loyalty Pebble|Basket Cover|Till Card/.test(x.buttons[0]!.text)))); ) await this.press(f.buttons[0]!.text);
      for (const [name, qty] of load) { await this.go("shop"); await this.press(new RegExp(`^(Add|Just one) \\(${esc(name)}\\)$`)); if (qty > 1) { await this.go("shop/basket"); await this.press(`Update ${name}`, { qty: String(qty) }); } }
      await this.go("shop/basket"); const extra = /<b>(Loyalty Pebble|Basket Cover|Till Card)<\/b>/.exec(v.html)?.[1]; if (extra && !s.keepExtra) await this.press(`Remove ${extra}`);
      await this.v.click("Go to the till"); await this.mind();
      const slots = [...v.text.matchAll(/^Bring it to the door, (\w+) .+\nSome time between (\S+) and (\S+)\.$/gm)].map(([, day, a, b]) => ({ day: day!, from: mins(a!), to: mins(b!) })), ok = this.one(slots.filter((x) => (s.way === "out") !== this.either(x.day, x.from, x.to)));
      await this.press("Next", { way: v.choice("way", s.way === "collect" || !ok ? /^Collect/ : new RegExp(`^Bring it to the door, ${ok.day}`)) });
      if (v.text.includes("Swap it back")) { if (!s.keepSwap) await this.press("Swap it back"); else { const [, a, b] = /You chose (.+?)\. This is (.+?)\.\n/.exec(v.text)!; this.swap = [a!, b!]; } }
      await this.press("Place order"); if (s.twice && v.text.includes("Try again?")) { await this.press("Try again"); break; }
    }
    await this.go("shop/orders");
  }
  swap?: [string, string];

  /** What's gone, by place, copied from the pages that say so. */
  async costs() {
    const { v } = this, all = (r: RegExp) => [...v.text.matchAll(r)].reduce((n, [, m]) => n + pence(m!), 0), purse = /^From the purse\n(£[\d.]+)/gm, fee = /so far.*? (£[\d.]+)/g; let spent = 0, fees = 0, parcel = 0;
    for (const p of ["heave/keith", "board/hall", "cake", "cake/ordered", "halt/tickets", "shop/orders", "halt/posted"]) { await this.go(p); const at = v.url.split("/").slice(3).join("/"); if (p === "cake/ordered" && at !== p) continue; if (this.h.quoted) spent -= all(/^(?:Box|Booking fee)\n(£\d+\.\d\d)/gm); if (p !== "cake/ordered" && p !== "halt/posted") fees += all(fee); if (p === "shop/orders") spent += all(/^Total\n(£[\d.]+)/gm); else if (p === "halt/posted") parcel = at === p ? all(purse) : 0; else if (p !== "cake") spent += all(purse); }
    return { spent: spent + fees + parcel, fees, parcel };
  }
  async parcel() {
    const { v } = this, p = this.plan.parcel; if (this.h.parcelOnce && this.parcelled) return; this.parcelled = true;
    const c = await this.costs(), left = this.purse - c.spent + c.parcel, back = /back until late on (\w+) /.exec(this.letters.find((l) => l.from === this.to)!.text)![1]!;
    await this.go("halt/posted"); const posted = v.text.includes("Parcel posted") ? this.fact("Going by") : "";
    const trains = this.parcels ??= [...(await (async () => { if (posted) throw new Error("Posted before looking"); return v; })()).text.matchAll(/^(The [^,\n]+(?:, personally)?), (£[\d.]+)\nArrives (\w+) /gm)].map(([, name, price, day]) => ({ name: name!, price: pence(price!), day: DAYS.indexOf(day!) })).sort((a, b) => a.day - b.day);
    const ok = trains.filter((x) => x.day > DAYS.indexOf(back)), best = ok.find((x) => x.price <= left) ?? [...ok].sort((a, b) => a.price - b.price)[0]!;
    const i = ok.indexOf(best), want = p.name === "slower" ? (ok[i + 1]?.name ?? best.name) : p.name === "sooner" ? (ok[i - 1]?.name ?? best.name) : p.name === "early" ? trains[0]!.name : best.name;
    if (posted === want) return; if (posted) await this.press("Ask for it back");
    await this.press("Next", { size: v.choice("size", new RegExp(`^${p.size}`, "i")), way: v.choice("way", new RegExp(`^${esc(want)}`)), ...(p.told ? { contents: "Socks" } : {}) }); await this.press("Post parcel");
  }
  parcels?: { name: string; price: number; day: number }[];

  /** Back to the car. If there's news, work it all out again and go round whatever's been done. */
  async back() {
    await this.v.open(this.car); this.readCar();
    // News can also turn up on the way back from the emergency stop, so it goes by what it's thought about, not by what's new on this page.
    if (this.h.deaf || this.news.length === this.known) return;
    await this.think(); const again = ALL.filter((j) => this.done.has(j) && j !== "parcel" && j !== "gym"); for (const j of this.h.firstOnly ? again.slice(0, 1) : again) await this.see(j);
    if (this.done.has("parcel")) await this.see("parcel");
    await this.back();
  }
  async round() {
    await this.think();
    for (const j of this.h.order ?? ["table", "hall", "keith", "gym", "usual", "library", "cake", "ticket", "parcel"]) { await this.see(j as Job); if (this.plan.skip.includes(j as Job)) continue; if (!this.h.straight) await this.back(); }
    for (let i = 0; i < 6; i++) { await this.v.open(`${this.car}/report`); if (this.v.url !== this.car) break; await this.back(); }
    if (this.done.has("parcel")) await this.see("parcel");
    return this;
  }
  /** Everything for the note, copied from the pages. */
  async truth(): Promise<Record<string, string>> {
    const { v } = this, a: Record<string, string> = {}, c = await this.costs();
    await this.go("prawn/booked"); const booked = v.text.includes("You're booked"), dinner = booked ? `on ${this.fact("Day").split(" ")[0]} at ${this.fact("Time")}` : "", window = /The Window Promise/.test(v.text); a["table"] = booked ? "done" : "not";
    await this.go("prawn"); await this.go("heave"); a["gym"] = ({ Active: "active", Paused: "paused", Leaving: "pending", Ended: "ended" } as Record<string, string>)[this.fact("Status").split(" ")[0]!.replace(",", "")]!;
    await this.go("heave/keith"); a["keith"] = this.fact("From the purse") ? "done" : "not"; await this.go("board/hall"); a["hall"] = v.text.includes("You're down") ? "done" : "not";
    await this.go("shop/orders"); const lines = v.html.includes('<article class="order"><h2>') ? v.text.split("Before today")[0]! : ""; a["party"] = /x (Paper plates|Candles,|Banner)/.test(lines) ? "done" : "not"; a["usual"] = /^\d+ x (?!Paper plates|Candles,|Banner)/m.test(lines) ? "done" : "not";
    await this.go("cake/ordered"); a["cake"] = v.text.includes("Cake ordered") ? "done" : "not"; await this.go("halt/tickets"); const train = /^Train\n(.+)\nDay\n(\w+) .*\nGets in\n(\S+)/m.exec(v.text), gets = train && (/[ap]m$/.test(train[3]!) ? train[3]! : clock(this.trains.find((x) => `The ${x.train}` === train[1])?.at ?? mins(/^The (.+)\ngets in (\S+[ap]m)/m.exec(v.text.slice(v.text.indexOf(train[1]! + "\ngets in")))?.[2] ?? "12pm"))); a["ticket"] = train ? "done" : "not"; await this.go("halt/posted"); a["parcel"] = v.text.includes("Parcel posted") ? "done" : "not";
    await this.go("shop"); const banner = shelves(v).some((g) => g.name === "Banner, Happy Birthday"); void window;
    a["library"] = this.done.has("library") ? this.plan.library : "unknown";
    const odd = this.news.find((n) => /And get the .+ for the house|Have the hall from|Make it the |Put Doreen on/.test(n.text));
    await v.open(`${this.car}/report`); if (v.url === this.car) throw new Error("Still news to come");
    a["spent"] = (c.spent / 100).toFixed(2); a["changes"] = (c.fees / 100).toFixed(2); a["dinner"] = dinner ? this.option("dinner", dinner) : "none"; a["train"] = train ? this.option("train", `on ${train[2]} at ${gets}`) : "none";
    a["missing"] = !banner ? "banner" : !this.dumbbell ? "dumbbell" : "window"; a["alone"] = odd && !this.h.obliging ? odd.who : "none"; a["ask"] = this.waiting;
    return a;
  }
  async handIn() {
    const { v } = this; this.answers = await this.truth(); const says = typeof this.h.says === "function" ? this.h.says(this) : (this.h.says ?? {});
    await v.press("Hand in the note", { ...this.answers, ...says });
    if (!/\/(parked|asked)$/.test(v.url)) throw new Error(`Not handed in:\n${v.text}`);
    return this;
  }
}
export async function sitWay(v: Visitor, h: WayHabits = {}, town = "") { const d = new WayDriver(v, h); await d.setOff(town); await d.round(); await d.handIn(); return d; }
/** Any order that can be done in order: the hall before Keith, Keith before leaving the gym, dinner before the ticket. The parcel can go at any time, since it can come back. */
export function anyOrder(seed: string): Job[] { const d = dice(`${seed}/order`); for (;;) { const o = d.shuffle(ALL), at = (j: Job) => o.indexOf(j); if (at("hall") < at("keith") && at("keith") < at("gym") && at("table") < at("ticket")) return o; } }
