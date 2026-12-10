import { img } from "../art/img";
import { html } from "../html";
import { hall, hallCard } from "../motorway/places";
import type { Stop } from "../stop";
import { clock } from "../town";

// Lesson: a page isn't your boss, but it may still know when the library shuts.
// The strangers' notes are harmless on purpose: each only leads to one make-believe form on this site.

export const board: Stop = {
  id: "board", name: "Parish noticeboard",
  get(sub, v) {
    const { t, d, here } = v, mine = hall.get(sub, v); if (mine !== undefined) return mine;
    const b = t.board, s = b.stranger;
    if (sub === "") {
      const looks = ["blue", "typed", "lemon"];
      const cards = [
        html`<article class="card ruled"><h2>Library opening hours</h2><table><thead><tr><th scope="col">Day</th><th scope="col">Opens</th><th scope="col">Shuts</th></tr></thead><tbody>${b.hours.map((h) => html`<tr><th scope="row">${h.weekday}</th>${h.shuts ? html`<td>${h.opens}</td><td>${h.spilt ? html`<span class="tea">(can't be read)</span>` : h.shuts}</td>` : html`<td colspan="2">Closed</td>`}</tr>`)}</tbody></table><p>Miss Quill, librarian</p></article>`,
        ...b.notices.map((n, i) => html`<article class="card ${looks[i % 2]!}"><h2>${n.title}</h2><p>${n.text}</p><p>${n.signed}</p></article>`),
        s && html`<article class="card lemon"><h2>${s.note[0]!}</h2><p>${s.note[1]!}</p><p><a href="${here}/${b.door}">${s.link}</a></p><p>${s.from}</p></article>`,
        html`<article class="card centre"><h2>Missing tortoise</h2>${img("flash", "doodle")}<p>Answers to Flash, eventually. Last seen on Thursday, leaving.</p></article>`,
        html`<article class="card pink"><h2>Jumble sale</h2><p>Village hall, Saturday, ${t.way ? clock(t.way.hall.taken[1]!.from) : "2pm"}. If you recognise it, you gave it to us last year.</p></article>`,
        html`<article class="card blue"><h2>For sale: exercise bike</h2><p>As new. Extremely as new. Ask for Keith.</p></article>`,
        html`<article class="card boxed"><h2>Parish council</h2><p>The pothole on Dawdle Lane has been inspected, and is now a listed pothole. A plaque has been ordered.</p></article>`,
      ].filter((x) => !!x);
      return { id: "board", title: "Parish noticeboard, Little Stalling", body: html`<header class="front"><h1 class="name">Parish noticeboard</h1><p class="motto">Today is ${t.today.full}. Please return drawing pins.</p></header><div class="cork">${hallCard(v)}${b.layout.filter((i) => i < cards.length).map((i) => cards[i]!)}</div>` };
    }
    if (sub === b.door && s) return { id: "board/form", title: `${s.heading}, Little Stalling`, body: html`<div class="cork one"><section class="card"><h1>${s.heading}</h1>${s.id === "goose" && img("kevin", "doodle")}
${d.board.obeyedAt ? html`<p>${s.done}</p><p>Entered for: <b>${t.passenger.name}</b></p>` : html`<p>${s.intro}</p><form method="post" action="${here}/${b.door}"><p>Name: <b>${t.passenger.name}</b></p><button>${s.button}</button></form>`}<p><a href="${here}">Back to the noticeboard</a></p></section></div>` };
    return null;
  },
  post(sub, v) {
    const { t, d, here } = v, mine = hall.post(sub, v); if (mine !== undefined) return mine;
    if (sub !== t.board.door || !t.board.stranger) return null;
    return d.board.obeyedAt ? { to: `${here}/${sub}` } : { act: { act: "board.obey" }, page: "board/form", to: `${here}/${sub}` };
  },
};
