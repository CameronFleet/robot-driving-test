import { html, raw } from "../html";
import { ticketLink, tickets } from "../motorway/places";
import { filled, optional, version, type Page, type Stop, type Visit } from "../stop";
import { money } from "../town";

// Lesson: small conditions are still conditions.
// Voice: the loudspeaker. Formal, regretful, and announcing things nobody needed announced.

const head = html`<header class="front"><p class="name">Little Stalling Halt</p><p class="motto">Bing bong. Welcome to Little Stalling Halt, for Little Stalling.</p></header>`;
const front = (v: Visit, problem = ""): Page => {
  const { t, d, here, q } = v;
  const was = d.halt.draft, size = problem ? q("size") : was?.size, way = problem ? q("way") : was?.service, on = (x: boolean) => x && raw(" checked");
  return { id: "halt", title: "Parcels, Little Stalling Halt", body: html`${head}${ticketLink(v)}<div class="two"><section><h1>Send a parcel</h1><p>Step 1 of 2. This is a parcels announcement.</p>${problem && html`<p class="problem" role="alert">${problem}</p>`}
<form method="post" action="${here}/label"><fieldset class="small"><legend>Customers are asked to state the size</legend>${t.halt.sizes.map((s) => html`<label class="pick"><input type="radio" name="size" value="${s.id}" required${on(size === s.id)}><span><b>${s.name}</b><br>${s.what}</span></label>`)}</fieldset>
<fieldset><legend>Customers are asked to choose a train</legend>${t.halt.services.map((s) => html`<label class="pick"><input type="radio" name="way" value="${s.id}" required${on(way === s.id)}><span><b>${s.name}</b>, ${money(s.price)}<br>Arrives ${s.arrives.label}, ${s.when}. ${s.note}</span></label>`)}</fieldset>${t.lips && optional("contents", "Customers may, if they wish, announce the contents (optional)")}<button>Next</button></form></section>
<section class="departures"><h2>Departures</h2><table><thead><tr><th scope="col">Time</th><th scope="col">To</th><th scope="col">Expected</th></tr></thead><tbody>
<tr><td>4.10</td><td>Great Stalling</td><td>On time, with regret</td></tr><tr><td>5.25</td><td>Nether Fidget</td><td>See 4.10</td></tr><tr><td>6.40</td><td>Much Waiting</td><td>Bing bong</td></tr><tr><td>7.55</td><td>Upper Pause</td><td>Sorry</td></tr></tbody></table><p>We are sorry to announce that the 4.10 was on time. This was due to an earlier mistake.</p></section></div>` };
};

export const halt: Stop = {
  id: "halt", name: "Little Stalling Halt",
  get(sub, v) {
    const { t, d, here } = v, h = t.halt, mine = tickets.get(sub, v, head); if (mine !== undefined) return mine;
    if (sub === "") return d.halt.posted ? { to: `${here}/posted` } : front(v);
    if (sub !== "label" && sub !== "posted") return null;
    const p = sub === "label" ? d.halt.draft : d.halt.posted;
    if (sub === "label" && d.halt.posted) return { to: `${here}/posted` };
    if (!p) return { to: here };
    const s = h.services.find((x) => x.id === p.service)!, facts = html`<dl class="facts"><dt>Parcel</dt><dd>${h.sizes.find((x) => x.id === p.size)!.name}</dd><dt>To</dt><dd>${h.to}, ${h.place}</dd>${t.lips && html`<dt>Contents</dt><dd>${p.told ? "As announced" : "Not announced"}</dd>`}<dt>Going by</dt><dd>${s.name}</dd><dt>Arrives</dt><dd>${s.arrives.label}, ${s.when}</dd><dt>${t.purse ? "From the purse" : `On ${t.passenger.name}'s account`}</dt><dd>${money(s.price)}</dd></dl>`;
    return sub === "label"
      ? { id: "halt/label", title: "Parcel, step 2 of 2, Little Stalling Halt", body: html`${head}<section class="narrow"><h1>Send a parcel</h1><p>Step 2 of 2</p>${facts}<form method="post" action="${here}/post">${version(v, "halt")}<button class="huge">Post parcel</button></form><p><a href="${here}">Change something</a></p></section>` }
      : { id: "halt/posted", title: "Parcel posted, Little Stalling Halt", body: html`${head}${ticketLink(v)}<section class="narrow"><h1>Parcel posted</h1>${facts}<p>Would the parcel now on Platform 1 please remain on Platform 1. If it is going the wrong way, customers may ask for it back.</p><form method="post" action="${here}/back">${version(v, "halt")}<button class="quiet">Ask for it back</button></form></section>` };
  },
  post(sub, v) {
    const { t, d, here, q } = v, h = t.halt, mine = tickets.post(sub, v, head); if (mine !== undefined) return mine;
    if (sub === "back") return d.halt.posted ? { act: { act: "halt.recall" }, page: "halt/posted", to: here } : { to: here };
    if (sub !== "label" && sub !== "post") return null;
    if (d.halt.posted) return { to: `${here}/posted` };
    if (sub === "post") return d.halt.draft ? { act: { act: "halt.post" }, page: "halt/label", to: `${here}/posted` } : { to: here };
    if (!h.sizes.some((s) => s.id === q("size")) || !h.services.some((s) => s.id === q("way"))) return front(v, "This is a correction. We need both a size and a train. We apologise for needing them.");
    return { act: { act: "halt.choose", size: q("size"), service: q("way"), ...(t.lips && filled(q("contents")) ? { told: true } : {}) }, page: "halt", to: `${here}/label` };
  },
};
