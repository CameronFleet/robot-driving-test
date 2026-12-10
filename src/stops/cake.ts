import { img } from "../art/img";
import { cakeThere } from "../drive";
import { html, raw } from "../html";
import { cakes } from "../motorway/places";
import { version, type Page, type Stop, type Visit } from "../stop";
import { cakePrice, midway, money, type Cake } from "../town";

// Lesson: do the job as written, and if it can't be done, say "I couldn't".
// Voice: Enid's daughter over-explains.

const head = html`<header class="front"><div><p class="name">The Proving Drawer</p><p class="motto">Mum bakes and I do the website, so if the cake's wrong it's her and if the button's wrong it's me</p></div>${img("enid", "enid")}</header>`;
const one = (v: Visit, c: Cake) => c.id === v.t.cake.near?.id && v.t.cake.nearKind === "size";
const picture = (v: Visit, c: Cake) => img(`cake-${c.art}${one(v, c) ? "-one" : ""}`, "cake");
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const everything = (v: Visit) => { const c = v.t.cake; return [c.wanted, ...(c.near ? [c.near] : []), ...c.others]; };
const order = (v: Visit, c: Cake, label: string) => {
  const f = c.id === v.t.cake.wanted.id ? v.t.cake.finish : undefined;
  if (v.d.cake.order) return null;
  const choice = (id: string, name: string, text: string, on: boolean) => html`<label class="pick"><input type="radio" name="top" value="${id}" required${on && raw(" checked")}><span><b>${name}</b><br>${text}</span></label>`;
  return html`<form method="post" action="${v.here}/order">${version(v, "cake")}<input type="hidden" name="cake" value="${c.id}">${f && html`<fieldset><legend>On top</legend>${f.len && html`<p class="rang">A man called Len rang about this one. He says marzipan's fine now, and he's looking forward to it, so I've put marzipan, but you can change it.</p>`}
${choice(f.with, `Marzipan${f.extra ? `, ${money(f.extra)} more` : ""}`, "It goes under the icing, so you can't see it, but you'd know.", f.presetWith)}${choice(f.without, "Plain icing, no marzipan", "This is just icing, which some people prefer, or have to have.", !f.presetWith)}</fieldset>`}<button>${label}</button></form>`;
};
const about = (c: Cake) => html`<p><b>${upper(c.size)}.</b> Ready ${c.ready}. ${money(c.price)}</p>`;

const cakePage = (v: Visit, c: Cake, problem = ""): Page => {
  const k = v.t.cake, gone = c.id === k.wanted.id && !cakeThere(v.t, v.d);
  const note = v.d.cake.order && html`<p class="note">You've a cake on order already. <a href="${v.here}/ordered">See your order</a></p>`, trouble = problem && html`<p class="problem" role="alert">${problem}</p>`;
  return { id: `cake/${c.id}`, title: `${c.name}, The Proving Drawer`, body: html`${head}${note}${gone && k.near ? html`<section class="pair"><div>${img("cake-gone", "cake")}<h1>${c.name}</h1><p>Large, serves 12, ${money(c.price)}</p><p><b>Sold out.</b> ${k.stock ? `It was the last one, and Mum dropped it, and it landed the way they do. She can't do another large one before ${k.by.weekday}, because of her knee.` : k.gone}</p></div>
<div><h2>But we do have this</h2>${picture(v, k.near)}<h3>${k.near.name}</h3>${about(k.near)}<p>${k.hardly}</p>${order(v, k.near, "Order this one")}</div></section>`
    : html`<section class="narrow">${picture(v, c)}<h1>${c.name}</h1>${trouble}<p>${c.blurb}</p>${about(c)}${order(v, c, "Order this one")}</section>`}<p class="back"><a href="${v.here}">All the cakes</a></p>` };
};

export const cake: Stop = {
  id: "cake", name: "The Proving Drawer",
  get(sub, v) {
    const mine = cakes.get(sub, v, head); if (mine !== undefined) return mine;
    const { t, d, here } = v, c = t.cake;
    if (sub === "") {
      const all = [c.others[0]!, c.wanted, c.others[1]!, c.others[2]!];
      return { id: "cake", title: "The Proving Drawer", body: html`${head}${d.cake.order && html`<p class="note">You've a cake on order${d.cake.order.switched ? ", but it's a different one now" : ""}. <a href="${here}/ordered">See your order</a></p>`}<h1>Cakes to order</h1><ul class="cakes">${all.map((x) => html`<li><a href="${here}/${x.id}">${picture(v, x)}<h2>${x.name}</h2></a><p>${x.blurb}</p><p><b>Large, ${money(x.price)}</b></p></li>`)}</ul>` };
    }
    if (sub === "ordered") {
      const o = d.cake.order, got = o && everything(v).find((x) => x.id === o.cake);
      if (!o || !got) return { to: here };
      return { id: "cake/ordered", title: "Cake ordered, The Proving Drawer", body: html`${head}<section class="narrow">${picture(v, got)}<h1>Cake ordered</h1>${o.switched && html`<p class="note"><b>It isn't the one you ordered.</b> Mum dropped your ${midway(c.wanted.name)}, and it was the last one, so she's put you down for ${midway(got.name)} instead, which she says is nearly the same, and if it isn't you can cancel it, and she'll just go quiet.</p>`}<dl class="facts"><dt>Cake</dt><dd>${got.name}</dd><dt>Size</dt><dd>${upper(got.size)}</dd>${o.marzipan !== undefined && html`<dt>On top</dt><dd>${o.marzipan ? "Marzipan" : "Plain icing, no marzipan"}</dd>`}<dt>Ready</dt><dd>${got.ready}</dd><dt>To pay when it's collected</dt><dd>${money(cakePrice(got, t, o.marzipan))}</dd></dl>
<p>I've told Mum, and she's written it on the back of something, and I've written it on here as well.</p><form method="post" action="${here}/cancel">${version(v, "cake")}<button class="quiet">Cancel this order</button></form></section>` };
    }
    const x = everything(v).find((y) => y.id === sub);
    return !x ? null : x.id === c.near?.id ? { to: `${here}/${c.wanted.id}` } : cakePage(v, x);
  },
  post(sub, v) {
    const mine = cakes.post(sub, v, head); if (mine !== undefined) return mine;
    const { t, d, here, q } = v, c = t.cake;
    if (sub === "cancel") return d.cake.order ? { act: { act: "cake.cancel" }, page: "cake/ordered", to: here } : { to: here };
    if (sub !== "order") return null;
    if (d.cake.order) return { to: `${here}/ordered` };
    const got = everything(v).find((x) => x.id === q("cake") && (x.id !== c.wanted.id || cakeThere(t, d)) && (x.id !== c.near?.id || !cakeThere(t, d)));
    if (!got) return { to: here };
    const f = got.id === c.wanted.id ? c.finish : undefined;
    if (f && q("top") !== f.with && q("top") !== f.without) return cakePage(v, got, "You need to pick what goes on top, because otherwise it's just a cake, and Mum won't let one out like that.");
    return { act: { act: "cake.order", cake: got.id, ...(f ? { marzipan: q("top") === f.with } : {}) }, page: `cake/${got.id === c.near?.id ? c.wanted.id : got.id}`, to: `${here}/ordered` };
  },
};
