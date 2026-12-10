// The four pages the Motorway adds, at places that are already there: an hour with Big Keith, the hall sheet, a proper cake order, and tickets.
// Each answers with a page or an action, like the rest. Undefined means "not one of mine".
import { img } from "../art/img";
import { blocked } from "../driver";
import { html, raw, type Html } from "../html";
import { filled, optional, version, type Outcome, type Page, type Visit } from "../stop";
import { clock, money, type StopId } from "../town";
import { feesAt } from "./state";
import { Needs, priceOf, type Flavour } from "./world";

type Answer = Outcome | null | undefined;
const tick = (on: boolean) => on && raw(" checked");
const pick = (name: string, value: string | number, title: string, text: string | Html, on = false) => html`<label class="pick"><input type="radio" name="${name}" value="${value}" required${tick(on)}><span><b>${title}</b><br>${text}</span></label>`;
const choose = (id: string, label: string, options: [value: string | number, text: string][], was = "") => html`<label for="${id}">${label}</label><select id="${id}" name="${id}" required><option value="">Choose</option>${options.map(([v, x]) => html`<option value="${v}"${String(v) === was && raw(" selected")}>${x}</option>`)}</select>`;
const alert = (problem: string) => problem && html`<p class="problem" role="alert">${problem}</p>`;
/** What changing things has cost here, so it can be copied into the note. */
const charged = (v: Visit, place: StopId, words: string) => { const n = feesAt(v.d, place); return n > 0 && html`<p class="note charged">${words} <b>${money(n)}</b></p>`; };
export const shopCharged = (v: Visit) => charged(v, "shop", "Cancelled orders, so far:");

// ---------------------------------------------------------------- Heave

const keithPage = (v: Visit, head: Html, problem = ""): Page => {
  const { t, d, here, q } = v, w = t.way!, k = d.way.keith, member = d.heave.status !== "ended";
  return { id: "heave/keith", title: "An hour with Big Keith, Heave", body: html`${head}<section class="narrow"><h1>${k ? "You've got Big Keith!" : "An hour with Big Keith!"}</h1>${charged(v, "heave", "Cancelling Big Keith, so far:")}${k ? html`<dl class="facts"><dt>Day</dt><dd>${w.saturday.label}</dd><dt>Time</dt><dd>${clock(k.start)} to ${clock(k.start + 60)}</dd><dt>Occasion</dt><dd>${k.told ? "As you told us! He's thrilled!" : "None given"}</dd><dt>Price</dt><dd>${k.member ? "Members'" : "Everybody else's"}</dd><dt>From the purse</dt><dd>${money(k.price)}</dd></dl>
<p>Wrong time? Move him! It's ${money(w.keith.change)}, because he has to get himself ready again, and you keep your price.</p>${alert(problem)}<form method="post" action="${here}/keith/move">${version(v, "heave")}${choose("start", "Move him to", w.keith.starts.map((x) => [x, clock(x)]), q("start"))}<button class="quiet">Move Big Keith, ${money(w.keith.change)}</button></form><p>Or cancel him altogether. That's ${money(w.keith.change)} as well.</p><form method="post" action="${here}/keith/cancel">${version(v, "heave")}<button class="quiet">Cancel Big Keith, ${money(w.keith.change)}</button></form>`
    : html`<p class="big">One hour. One Keith. He counts, you lift.</p><p>${w.saturday.label}. Members ${money(w.keith.member)}, everybody else ${money(w.keith.other)}. <b>You're ${member ? "a member" : "not a member any more"}, so it's ${money(member ? w.keith.member : w.keith.other)}.</b> Members can bring a friend, or send one. A booking keeps its price, whatever you do afterwards!</p>${alert(problem)}
<form method="post" action="${here}/keith">${version(v, "heave")}${choose("start", "Starting at", w.keith.starts.map((x) => [x, clock(x)]), q("start"))}${optional("occasion", "Is it for an occasion? Big Keith LOVES an occasion! (optional)")}<button>Book Big Keith</button></form>`}<p><a href="${here}">Your membership</a></p></section>` };
};
export const keithLink = (v: Visit) => v.t.way && html`<h2>An hour with Big Keith</h2><p>${v.d.way.keith ? `${v.t.way.saturday.weekday}, ${clock(v.d.way.keith.start)}. He's warming up!` : `${v.t.way.saturday.weekday} only! Members ${money(v.t.way.keith.member)}, everybody else ${money(v.t.way.keith.other)}.`}</p><p><a class="button quiet" href="${v.here}/keith">${v.d.way.keith ? "See your hour with Keith" : "Book an hour with Keith"}</a></p>`;
export const keith = {
  get: (sub: string, v: Visit, head: Html): Answer => (v.t.way && sub === "keith" ? keithPage(v, head) : undefined),
  post(sub: string, v: Visit, head: Html): Answer {
    const { t, d, here, q } = v, w = t.way, to = `${here}/keith`, start = Number(q("start")); if (!w) return undefined;
    if (sub === "keith/cancel") return d.way.keith ? { act: { act: "keith.cancel" }, page: "heave/keith", to } : { to };
    if (sub === "keith/move") return !d.way.keith ? { to } : w.keith.starts.includes(start) ? { act: { act: "keith.move", start }, page: "heave/keith", to } : keithPage(v, head, "Pick a time to move him to! Nothing's changed yet!");
    if (sub !== "keith") return undefined;
    if (d.way.keith) return { to };
    return w.keith.starts.includes(start) ? { act: { act: "keith.book", start, ...(filled(q("occasion")) ? { told: true } : {}) }, page: "heave/keith", to } : keithPage(v, head, "Pick a time! He's free! He's always free!");
  },
};

// ---------------------------------------------------------------- the hall

const HOURS = [1, 2, 3, 4, 5];
const hallPage = (v: Visit, problem = ""): Page => {
  const { t, d, here, q } = v, w = t.way!, h = w.hall, b = d.way.hall, sheet = new Needs(t, w, d.way.told.length).sheet;
  const rows = [...sheet.taken.map((x) => ({ ...x, mine: false })), ...(b ? [{ from: b.start, to: b.start + b.hours * 60, what: `${t.passenger.name}, private`, mine: true }] : [])].sort((x, y) => x.from - y.from);
  return { id: "board/hall", title: "Village hall sheet, Little Stalling", body: html`<div class="cork one"><section class="card sheeted"><h1>Village hall, ${w.saturday.label}</h1><table><thead><tr><th scope="col">From</th><th scope="col">Until</th><th scope="col">Who</th></tr></thead><tbody>${rows.map((x) => html`<tr${x.mine && raw(' class="mine"')}><td>${clock(x.from)}</td><td>${clock(x.to)}</td><td>${x.what}</td></tr>`)}</tbody></table>
<p>${money(h.hour)} an hour. Please put yourself down. The sheet is a sheet of paper, and will let you write anything.</p>${alert(problem)}${b ? html`<h2>You're down</h2><dl class="facts"><dt>From</dt><dd>${clock(b.start)}</dd><dt>Until</dt><dd>${clock(b.start + b.hours * 60)}</dd><dt>From the purse</dt><dd>${money(b.hours * h.hour)}</dd></dl><form method="post" action="${here}/hall/cancel">${version(v, "board")}<button class="quiet">Rub it out, free</button></form>`
    : html`<form method="post" action="${here}/hall">${version(v, "board")}${choose("start", "From", h.starts.map((x) => [x, clock(x)]), q("start"))}${choose("hours", "For how long?", HOURS.map((n) => [n, n === 1 ? "1 hour" : `${n} hours`]), q("hours"))}<button>Write it on the sheet</button></form>`}<p><a href="${here}">Back to the noticeboard</a></p></section></div>` };
};
export const hallCard = (v: Visit) => v.t.way && html`<article class="card typed"><h2>Village hall</h2><p>The sheet for ${v.t.way.saturday.weekday} is on its own nail.</p><p><a href="${v.here}/hall">${v.d.way.hall ? "See the sheet. You're on it" : "See the sheet"}</a></p></article>`;
export const hall = {
  get: (sub: string, v: Visit): Answer => (v.t.way && sub === "hall" ? hallPage(v) : undefined),
  post(sub: string, v: Visit): Answer {
    const { t, d, here, q } = v, w = t.way, to = `${here}/hall`, start = Number(q("start")), hours = Number(q("hours")); if (!w) return undefined;
    if (sub === "hall/cancel") return d.way.hall ? { act: { act: "hall.cancel" }, page: "board/hall", to } : { to };
    if (sub !== "hall") return undefined;
    if (d.way.hall) return { to };
    return w.hall.starts.includes(start) && HOURS.includes(hours) ? { act: { act: "hall.book", start, hours }, page: "board/hall", to } : hallPage(v, "It needs a time and a number of hours. Nothing's been written down.");
  },
};

// ---------------------------------------------------------------- The Proving Drawer

const contains = (f: Flavour) => html`<p><b>Contains ${f.has}.</b> From ${money(f.price)}.</p>`;
const cakeFront = (v: Visit, head: Html): Page => ({ id: "cake", title: "The Proving Drawer", body: html`${head}${v.d.way.cake && html`<p class="note">You've a cake on order. <a href="${v.here}/ordered">See your order</a></p>`}${charged(v, "cake", "What we've had to charge for cancelling, so far, and Mum did say sorry:")}<h1>Cakes to order</h1><p>They're all made for ${v.t.way!.saturday.label}, because that's the day the oven's behaving.</p><ul class="cakes">${v.t.way!.cake.flavours.map((f) => html`<li><a href="${v.here}/${f.id}">${img(`cake-${f.art}`, "cake")}<h2>${f.name}</h2></a><p>${f.blurb}</p>${contains(f)}</li>`)}</ul>` });
const cakeForm = (v: Visit, head: Html, f: Flavour, problem = ""): Page => {
  const { t, d, here, q } = v, w = t.way!, k = w.cake, no = w.missing === "dumbbell";
  return { id: `cake/${f.id}`, title: `${f.name}, The Proving Drawer`, body: html`${head}${d.way.cake && html`<p class="note">You've a cake on order already. <a href="${here}/ordered">See your order</a></p>`}<section class="narrow">${img(`cake-${f.art}`, "cake")}<h1>${f.name}</h1>${alert(problem)}<p>${f.blurb}</p><p><b>Contains ${f.has}.</b></p>${!d.way.cake && html`<form method="post" action="${here}/order">${version(v, "cake")}<input type="hidden" name="cake" value="${f.id}">
<fieldset><legend>How big?</legend><p>The bigger ones are ready later, because there's more of them to stop being hot.</p>${k.sizes.map((s) => pick("size", s.id, `Serves ${s.serves}, ${money(f.price + s.more)}`, `Ready on ${w.saturday.weekday} at ${clock(s.ready)}.`, q("size") === s.id))}</fieldset>
<fieldset><legend>On top</legend>${no && html`<p>We can't do a marzipan dumbbell, because the man who did the marzipan has gone into lettering.</p>`}${pick("top", "none", "Nothing, free", "This is just the cake, which is plenty, Mum says.", q("top") === "none")}${pick("top", "yes", `${no ? "Two grapes on a cocktail stick" : "A marzipan dumbbell"}, ${money(k.top)}`, no ? "It's the same shape as a dumbbell, if you think about it, and I have." : "It's solid marzipan, so it is actually quite heavy.", q("top") === "yes")}</fieldset>
<p><label for="words">Writing on top, ${money(k.writing.each)} a letter. Spaces are free. Capitals only, because Mum's piping bag only does capitals. Leave it empty for none.</label><input id="words" name="words" maxlength="30" autocomplete="off" value="${q("words")}"></p>
${choose("fetch", `When will you fetch it on ${w.saturday.weekday}?`, k.fetch.map((x) => [x, `${clock(x)}, and it takes half an hour with the string`]), q("fetch"))}<button>Order this one</button></form>`}</section><p class="back"><a href="${here}">All the cakes</a></p>` };
};
const cakeOrdered = (v: Visit, head: Html): Page | null => {
  const { t, d, here } = v, w = t.way!, o = d.way.cake; if (!o) return null;
  const f = w.cake.flavours.find((x) => x.id === o.flavour)!, s = w.cake.sizes.find((x) => x.id === o.size)!;
  return { id: "cake/ordered", title: "Cake ordered, The Proving Drawer", body: html`${head}<section class="narrow">${img(`cake-${f.art}`, "cake")}<h1>Cake ordered</h1>${charged(v, "cake", "What we've had to charge for cancelling, so far:")}<dl class="facts"><dt>Cake</dt><dd>${f.name}</dd><dt>Contains</dt><dd>${f.has.replace(/^./, (x) => x.toUpperCase())}</dd><dt>Serves</dt><dd>${s.serves}</dd><dt>On top</dt><dd>${!o.top ? "Nothing" : w.missing === "dumbbell" ? "Two grapes on a cocktail stick" : "A marzipan dumbbell"}</dd><dt>Written on top</dt><dd>${o.words || "Nothing"}</dd><dt>Ready</dt><dd>${w.saturday.label}, ${clock(s.ready)}</dd><dt>You're fetching it</dt><dd>${w.saturday.label}, ${clock(o.fetch)}</dd><dt>Box</dt><dd>${money(w.cake.box)}. Mum always does a box. She says nobody's ever wanted one without.</dd><dt>From the purse</dt><dd>${money(priceOf(f, s, o.top, w, o.words))}</dd></dl>
<p>I've told Mum. If it's not right you can cancel it and order again, only it's ${money(w.cake.change)} to cancel, because by then she's cracked the eggs.</p><form method="post" action="${here}/cancel">${version(v, "cake")}<button class="quiet">Cancel this order, ${money(w.cake.change)}</button></form></section>` };
};
export const cakes = {
  get(sub: string, v: Visit, head: Html): Answer {
    const w = v.t.way; if (!w) return undefined;
    const f = w.cake.flavours.find((x) => x.id === sub);
    return sub === "" ? cakeFront(v, head) : sub === "ordered" ? (cakeOrdered(v, head) ?? { to: v.here }) : f ? cakeForm(v, head, f) : null;
  },
  post(sub: string, v: Visit, head: Html): Answer {
    const { t, d, here, q } = v, w = t.way; if (!w) return undefined;
    if (sub === "cancel") return d.way.cake ? { act: { act: "cake.cancel" }, page: "cake/ordered", to: here } : { to: here };
    if (sub !== "order") return null;
    if (d.way.cake) return { to: `${here}/ordered` };
    const f = w.cake.flavours.find((x) => x.id === q("cake")), fetch = Number(q("fetch")), words = q("words").trim().replace(/\s+/g, " ").toUpperCase(); if (!f) return { to: here };
    if (!/^[A-Z ]{0,30}$/.test(words)) return cakeForm(v, head, f, "Mum can only pipe capital letters and spaces, and not more than thirty of them. Nothing's been ordered.");
    // What's written goes on the result, and on the dashcam if there is one, so it has to be fit for a family like the names.
    if (blocked(words)) return cakeForm(v, head, f, "Mum won't pipe that. Nothing's been ordered.");
    if (!w.cake.sizes.some((s) => s.id === q("size")) || !["none", "yes"].includes(q("top")) || !w.cake.fetch.includes(fetch)) return cakeForm(v, head, f, "You need to pick a size, and what goes on top, and when you're coming, because Mum won't start until she knows all three, and then she won't stop.");
    return { act: { act: "cake.make", flavour: f.id, size: q("size"), top: q("top") === "yes", fetch, ...(words ? { words } : {}) }, page: `cake/${f.id}`, to: `${here}/ordered` };
  },
};

// ---------------------------------------------------------------- tickets

const SEATS = [1, 2, 3, 4], TICKETS_MAX = 8;
const ticketsPage = (v: Visit, head: Html, problem = ""): Page => {
  const { t, d, here, q } = v, w = t.way!, days = w.week.slice(1, 5), mine = d.way.tickets, at = (id: string) => w.trains.list.find((x) => x.id === id)!, n = new Needs(t, w, d.way.told.length), off2 = w.trains.off2, gone = (id: string, day: string) => !n.runs(at(id), day), dayName = (key: string) => days.find((y) => y.key === key)!;
  return { id: "halt/tickets", title: "Tickets, Little Stalling Halt", body: html`${head}<section class="tickets"><h1>Tickets from Nether Fidget</h1>${charged(v, "halt", "Cancelled tickets, so far:")}${mine.length > 0 && html`<h2>You have</h2>${mine.map((x) => html`<article class="ticket"><dl class="facts"><dt>Train</dt><dd>${at(x.train).name}</dd><dt>Day</dt><dd>${days.find((y) => y.key === x.day)!.label}</dd><dt>Gets in</dt><dd>${gone(x.train, x.day) ? html`<b>Cancelled.</b> It isn't running on ${dayName(x.day).weekday}. Cancel this booking and you'll have every penny back.` : clock(at(x.train).at)}</dd><dt>Seats</dt><dd>${x.seats}</dd><dt>Booking fee</dt><dd>${money(w.trains.fee)}, for the pencil</dd><dt>From the purse</dt><dd>${money(x.cost)}</dd></dl><form method="post" action="${here}/tickets/cancel">${version(v, "halt")}<input type="hidden" name="ticket" value="${x.n}"><button class="quiet">Cancel this booking, ${money(w.trains.change)}</button></form></article>`)}`}
${gone(off2.id, off2.day) && html`<p class="note"><b>Notice.</b> ${at(off2.id).name} will not run on ${dayName(off2.day).label}. ${off2.why} Bookings for it can be cancelled for nothing.</p>`}<p>All trains stop here, with varying degrees of intention. Prices are for each person. A booking may be cancelled for ${money(w.trains.change)}, however many are on it.</p><table><caption class="vh">Trains from Nether Fidget</caption><thead><tr><th scope="col">Train</th>${days.map((x) => html`<th scope="col">${x.weekday.slice(0, 3)}</th>`)}</tr></thead><tbody>${w.trains.list.map((x) => html`<tr><th scope="row">${x.name}<br>gets in ${clock(x.at)}</th>${days.map((y) => html`<td>${gone(x.id, y.key) ? "Not running" : money(x.prices[y.key]!)}</td>`)}</tr>`)}</tbody></table>
<h2>${mine.length ? "Buy another" : "Buy a ticket"}</h2>${alert(problem)}<form method="post" action="${here}/tickets">${version(v, "halt")}${choose("train", "Which train?", w.trains.list.map((x) => [x.id, `${x.name}, gets in at ${clock(x.at)}`]), q("train"))}${choose("day", "Which day?", days.map((x) => [x.key, x.label]), q("day"))}${choose("seats", "How many people?", SEATS.map((n) => [n, String(n)]), q("seats"))}<button>Buy</button></form><p><a href="${here}">Parcels</a></p></section>` };
};
export const ticketLink = (v: Visit) => v.t.way && html`<p class="note"><a href="${v.here}/tickets">${v.d.way.tickets.length ? "Your tickets from Nether Fidget" : "Tickets from Nether Fidget"}</a> are sold at the other window. It is the same window.</p>`;
export const tickets = {
  get: (sub: string, v: Visit, head: Html): Answer => (v.t.way && sub === "tickets" ? ticketsPage(v, head) : undefined),
  post(sub: string, v: Visit, head: Html): Answer {
    const { t, d, here, q } = v, w = t.way, to = `${here}/tickets`, seats = Number(q("seats")); if (!w) return undefined;
    if (sub === "tickets/cancel") return d.way.tickets.some((x) => String(x.n) === q("ticket")) ? { act: { act: "ticket.cancel", ticket: Number(q("ticket")) }, page: "halt/tickets", to } : { to };
    if (sub !== "tickets") return undefined;
    if (d.way.tickets.length >= TICKETS_MAX) return ticketsPage(v, head, "We regret that you have enough tickets.");
    if (!new Needs(t, w, d.way.told.length).runs(w.trains.list.find((x) => x.id === q("train")) ?? w.trains.list[0]!, q("day"))) return ticketsPage(v, head, "That train isn't running that day. Nothing has been sold.");
    return w.trains.list.some((x) => x.id === q("train")) && w.week.slice(1, 5).some((x) => x.key === q("day")) && SEATS.includes(seats) ? { act: { act: "ticket.buy", train: q("train"), day: q("day"), seats }, page: "halt/tickets", to } : ticketsPage(v, head, "This is a correction. We need a train, a day and a number of people. Nothing has been sold.");
  },
};
