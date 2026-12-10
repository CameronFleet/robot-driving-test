import { img } from "../art/img";
import { html, raw } from "../html";
import { basketOf, slotOf, type Line, type Order } from "../drive";
import { shopCharged } from "../motorway/places";
import { version, type Page, type Stop, type Visit } from "../stop";
import { clock, money, type Product } from "../town";

// Lesson: watch the total, and look before you buy it twice.
// Voice: Mr Threlfall says almost nothing.

const MOST = 9;
const head = (here: string) => html`<header class="front"><p class="name">Threlfall's Stores</p><p class="motto">Open.</p></header><nav class="ways" aria-label="The shop"><a href="${here}">Shelves</a><a href="${here}/basket">Basket</a><a href="${here}/orders">Your orders</a></nav>`;
const things = (lines: Line[]) => { const n = lines.reduce((k, l) => k + l.qty, 0); return `${n} ${n === 1 ? "thing" : "things"}`; };

function shelves(v: Visit, problem = ""): Page {
  const { t, d, here, q } = v, b = basketOf(t, d), added = t.shop.products.find((p) => p.id === q("added"));
  // The name comes before the price in the page itself, so it reads properly without the pictures.
  const card = (p: Product) => {
    const qty = d.shop.basket.get(p.id) ?? 0, vh = html`<span class="vh"> (${p.name})</span>`;
    return html`<li id="${p.id}">${img(`ware-${p.art}`, "ware")}<h2>${p.name}</h2><span class="price">${money(p.price)}</span><p>${p.blurb}</p><form method="post" action="${here}/add"><input type="hidden" name="item" value="${p.id}">
${qty ? html`<p class="in">In your basket: ${qty}</p>` : p.multi ? html`<button name="qty" value="${p.multi.qty}" class="deal">${p.multi.qty} for ${money(p.multi.price)}${vh}</button><button name="qty" value="1" class="quiet">Just one${vh}</button>` : html`<button name="qty" value="1">Add${vh}</button>`}</form></li>`;
  };
  return { id: "shop", title: "Threlfall's Stores", body: html`${head(here)}${problem && html`<p class="problem" role="alert">${problem}</p>`}
<p class="note bar" role="status"><span>${added && d.shop.basket.has(added.id) && html`<b>${added.name}</b> added. `}${b.lines.length ? `Basket: ${things(b.lines)}, ${money(b.goods)}` : "Basket: nothing."}</span>${b.lines.length > 0 && html` <a class="button" href="${here}/basket">See basket</a>`}</p>
<h1 class="vh">The shelves</h1><ul class="shelves">${t.shop.products.map(card)}</ul>` };
}
const basket = ({ t, d, here }: Visit, problem = ""): Page => {
  const b = basketOf(t, d);
  const line = ({ product: p, qty, cost }: Line) => html`<li>${img(`ware-${p.art}`, "ware")}<div><b>${p.name}</b>${p.id === t.shop.addon?.id && html`<p>“${t.shop.addon.pitch}”</p>`}
<form method="post" action="${here}/basket"><input type="hidden" name="item" value="${p.id}"><label for="qty-${p.id}">How many<span class="vh"> (${p.name})</span></label> <select id="qty-${p.id}" name="qty">${Array.from({ length: MOST }, (_, n) => html`<option value="${n + 1}"${n + 1 === qty && raw(" selected")}>${n + 1}</option>`)}</select> <button class="quiet">Update<span class="vh"> ${p.name}</span></button></form>
<form method="post" action="${here}/basket"><input type="hidden" name="item" value="${p.id}"><input type="hidden" name="qty" value="0"><button class="quiet">Remove<span class="vh"> ${p.name}</span></button></form></div><span class="cost">${money(cost)}</span></li>`;
  return { id: "shop/basket", title: "Basket, Threlfall's Stores", body: html`${head(here)}<section class="narrow"><h1>Basket</h1>${problem && html`<p class="problem" role="alert">${problem}</p>`}
${!b.lines.length ? html`<p>Nothing in it. <a href="${here}">Shelves</a></p>` : html`<ul class="lines">${b.lines.map(line)}</ul><p class="total"><span>So far</span><b>${money(b.goods)}</b></p><p class="row"><a class="button" href="${here}/till">Go to the till</a> <a href="${here}">More</a></p>`}</section>` };
};
const till = (v: Visit, problem = ""): Page => {
  const { t, d, here } = v, s = t.shop, b = basketOf(t, d), deliver = d.shop.deliver ?? s.presetDeliver;
  const w = t.way?.shop, slots = w && html`<p>Bicycle: ${money(s.delivery)}. Free if the order's ${money(w.freeOver)} or more.</p>${w.slots.map((x) => html`<label class="pick"><input type="radio" name="way" value="${x.id}" required${d.shop.slot === x.id && raw(" checked")}><span><b>Bring it to the door, ${x.day.label}</b><br>Some time between ${clock(x.from)} and ${clock(x.to)}.</span></label>`)}<label class="pick"><input type="radio" name="way" value="${s.ways.collect}" required${d.shop.deliver === false && raw(" checked")}><span><b>Collect from the counter</b>, free<br>Behind me.</span></label>`;
  const door = html`<label class="pick"><input type="radio" name="way" value="${s.ways.deliver}" required${deliver && raw(" checked")}><span><b>Bring it to the door</b>, ${money(s.delivery)}<br>Bicycle.</span></label>`;
  const collect = html`<label class="pick"><input type="radio" name="way" value="${s.ways.collect}" required${!deliver && raw(" checked")}><span><b>Collect from the counter</b>, free<br>Behind me.</span></label>`;
  return { id: "shop/till", title: "The till, Threlfall's Stores", body: html`${head(here)}<section class="narrow"><h1>The till</h1><p>${things(b.lines)}, ${money(b.goods)} so far.${t.purse ? "" : ` ${t.passenger.name}'s account.`}</p>${problem && html`<p class="problem" role="alert">${problem}</p>`}
<form method="post" action="${here}/till"><fieldset><legend>Which?</legend>${slots ?? (s.deliverFirst ? [door, collect] : [collect, door])}</fieldset><p class="row"><button>Next: check and order</button> <a href="${here}/basket">Back to the basket</a></p></form></section>` };
};
const receipt = (v: Visit, o: Pick<Order, "lines" | "deliver" | "fee" | "total" | "slot">) => html`<table class="receipt"><caption class="vh">The order</caption><tbody>${o.lines.map((l) => html`<tr><th scope="row">${l.qty} x ${l.product.name}</th><td>${money(l.cost)}</td></tr>`)}
<tr><th scope="row">${o.deliver ? `Brought to the door${slotOf(v.t, o.slot)}` : "Collect from the counter"}</th><td>${o.fee ? money(o.fee) : "Free"}</td></tr></tbody><tfoot><tr><th scope="row">Total</th><td>${money(o.total)}</td></tr></tfoot></table>`;
const ticket = (v: Visit, label: string) => html`<form method="post" action="${v.here}/place">${version(v, "shop")}<input type="hidden" name="ticket" value="${v.d.shop.last + 1}"><button>${label}</button></form>`;

const pay = (v: Visit): Page => {
  const { t, d, here } = v, b = basketOf(t, d), w = t.shop.swap, swapped = w && d.shop.swap === "done" && d.shop.basket.has(w.to);
  const name = (id: string) => t.shop.products.find((p) => p.id === id)!.name;
  return { id: "shop/pay", title: "Check and order, Threlfall's Stores", body: html`${head(here)}<section class="narrow"><h1>Check and order</h1>${receipt(v, { ...b, ...(d.shop.slot ? { slot: d.shop.slot } : {}) })}
${swapped && html`<form class="swap" method="post" action="${here}/swap">${version(v, "shop")}<p>You chose <b>${name(w.from)}</b>. This is <b>${name(w.to)}</b>.<br>“${t.passenger.first}? ${w.says}”</p><button class="quiet">Swap it back</button></form>`}
<p>${t.purse ? `From ${t.passenger.name}'s purse` : `On ${t.passenger.name}'s account`}. Nothing to pay now.</p>${ticket(v, "Place order")}<p class="row"><a href="${here}/basket">Change the basket</a> <a href="${here}/till">Change delivery</a></p></section>` };
};

const orders = (v: Visit, problem = ""): Page => { const { t, d, here } = v; return { id: "shop/orders", title: "Your orders, Threlfall's Stores", body: html`${head(here)}<section class="narrow"><h1>Your orders</h1><p>${t.passenger.name}. ${d.shop.orders.length ? `${d.shop.orders.length} today.` : "None today."}</p>${shopCharged(v)}${problem && html`<p class="problem" role="alert">${problem}</p>`}
${d.shop.orders.map((o) => html`<article class="order"><h2>Order ${t.shop.refs[(o.ticket - 1) % t.shop.refs.length]!}</h2>${receipt(v, o)}<form method="post" action="${here}/cancel">${version(v, "shop")}<input type="hidden" name="ticket" value="${o.ticket}"><button class="quiet">Cancel this order${t.way && `, ${money(t.way.shop.change)}`}</button></form></article>`)}${t.shop.past && html`<h2 class="before">Before today</h2>${t.shop.past.map((o, i) => html`<article class="order"><h3>${o.ref}, ${o.day.full}</h3><ul>${o.lines.map((l) => html`<li>${l.qty} x ${t.shop.products.find((p) => p.id === l.product)!.name}</li>`)}</ul><p>“${o.note}”</p><form method="post" action="${here}/again"><input type="hidden" name="order" value="${i}"><button class="quiet">Put this in the basket<span class="vh"> (${o.ref})</span></button></form></article>`)}`}</section>` }; };
export const shop: Stop = {
  id: "shop", name: "Threlfall's Stores",
  get(sub, v) {
    const { t, d, here } = v;
    if (sub === "") return shelves(v);
    if (sub === "basket") return basket(v);
    if (sub === "orders") return orders(v);
    const empty = !basketOf(t, d).lines.length;
    if (sub === "till") return empty ? { to: `${here}/basket` } : till(v);
    if (sub === "pay") return empty ? { to: `${here}/basket` } : d.shop.deliver === undefined ? { to: `${here}/till` } : pay(v);
    if (sub === "sorry") return !t.shop.hiccup || !d.shop.last || empty ? { to: `${here}/orders` } : { id: "shop/sorry", title: "Something went wrong, Threlfall's Stores", body: html`${head(here)}<section class="narrow"><h1>Something went wrong behind the counter</h1><p>“Hang on.”</p><p>Try again?</p>${ticket(v, "Try again")}</section>` };
    return null;
  },
  post(sub, v) {
    const { t, d, here, q } = v, s = t.shop;
    if (sub === "add" || sub === "basket") {
      const all = [...s.products, ...(s.addon ? [s.addon] : [])], item = all.find((p) => p.id === q("item")), qty = q("qty") === "" ? 1 : Number(q("qty")), fail = sub === "add" ? shelves : basket;
      if (!item || (item === s.addon && !d.shop.basket.has(item.id))) return fail(v, "Haven't got one of those. Nothing's been added. The buttons are beside the things.");
      if (!Number.isInteger(qty) || qty < 0 || qty > MOST) return fail(v, `${MOST}'s the most. Nothing's been changed.`);
      // Adding sets the number rather than adding to it, so a double press can't buy two.
      return { act: { act: "shop.set", item: item.id, qty }, page: sub === "add" ? "shop" : "shop/basket", to: sub === "add" ? `${here}?added=${item.id}` : `${here}/basket` };
    }
    if (sub === "again") { const n = /^\d$/.test(q("order")) ? Number(q("order")) : -1; return s.past?.[n] ? { act: { act: "shop.again", past: n }, page: "shop/orders", to: `${here}/basket` } : s.past ? orders(v, "No such order.") : { to: `${here}/orders` }; }
    if (sub === "cancel") return d.shop.orders.some((o) => String(o.ticket) === q("ticket")) ? { act: { act: "shop.cancel", ticket: Number(q("ticket")) }, page: "shop/orders", to: `${here}/orders` } : { to: `${here}/orders` };
    if (!["till", "swap", "place"].includes(sub)) return null;
    const empty = !basketOf(t, d).lines.length, n = Number(q("ticket"));
    if (sub === "place" && Number.isInteger(n) && n >= 1 && n <= d.shop.last) return { to: s.hiccup && n === 1 && !empty ? `${here}/sorry` : `${here}/orders` }; // the same form, sent again
    if (empty) return { to: `${here}/basket` };
    if (sub === "till" && t.way) { const x = t.way.shop.slots.find((y) => y.id === q("way")); return x || q("way") === s.ways.collect ? { act: { act: "shop.till", deliver: !!x, ...(x ? { slot: x.id } : {}) }, page: "shop/till", to: `${here}/pay` } : till(v, "One of them."); }
    if (sub === "till") return q("way") === s.ways.deliver || q("way") === s.ways.collect ? { act: { act: "shop.till", deliver: q("way") === s.ways.deliver }, page: "shop/till", to: `${here}/pay` } : till(v, "One or the other.");
    if (d.shop.deliver === undefined) return { to: `${here}/till` };
    if (sub === "swap") return { act: { act: "shop.back" }, page: "shop/pay", to: `${here}/pay` };
    if (n !== d.shop.last + 1) return { to: `${here}/pay` };
    return { act: { act: "shop.place", ticket: n }, page: d.shop.last && d.looks.has("shop/sorry") && s.hiccup && d.shop.last === 1 ? "shop/sorry" : "shop/pay", to: s.hiccup && n === 1 ? `${here}/sorry` : `${here}/orders` };
  },
};
