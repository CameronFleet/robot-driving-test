// The Motorway's own pages in the car: the slip and the news, the fridge door, the letters, and the longer note.
import { img } from "../art/img";
import { mapWith } from "../art/pins";
import { stateOf, type Drive } from "../drive";
import { html, raw, type Html } from "../html";
import { foot, page } from "../pages/layout";
import { UNSURE } from "../report";
import { STOPS } from "../stops";
import { clock, type Town } from "../town";
import { waySlip, wayRules, type Entry, type Person } from "./world";
import { factLine, jobLine, jobsIn, type Line } from "./note";
import { FACTS } from "./state";

/** Everything said since they set off, oldest first. `from`: skip this many lots. */
export function newsSoFar(t: Town, d: Drive, from = 0): Html[] {
  const say = (who: string, text: string) => html`<p class="added"><b>${who === "me" ? t.passenger.first : who}:</b> ${text}</p>`;
  return t.way!.waves.slice(from, d.way.told.length).flatMap((x) => [say(x.from, x.text), ...(x.stray ? [say(x.stray.from, x.stray.text)] : []), ...(x.writing ? [say("Vi", x.writing.text)] : [])]);
}
export const wayLinks = (car: string) => html`<a href="${car}/fridge">The fridge</a> <a href="${car}/letters">The letters</a>`;
const ARRIVED = ["The car phone went.", "Somebody's put a note under the wiper.", "The car phone went again. I've stopped pretending I can't hear it."];
/** What Tiro says about news that's just come. */
export function wayNews(t: Town, before: Drive, d: Drive): { title: string; text: (Html | string)[] } | null {
  const n = before.way.told.length; if (d.way.told.length === n) return null;
  return { title: ARRIVED[n]!, text: [...(before.way.held ? ["Nothing's been handed in yet."] : []), "I've written it on the slip, as it was said to me. It may change things you've already done.", ...newsSoFar(t, d, n)] };
}

/** The slip and the map. */
export function waySlipAndMap(t: Town, d: Drive, car: string, finish: Html | false) {
  const errands = waySlip(t), who = t.passenger, news = newsSoFar(t, d), been = (s: (typeof t.order)[number]) => d.visited.includes(s);
  return html`<section class="slip long"><h2>${who.first}'s slip</h2><p class="today">Today is ${t.today.full}.</p><p class="row seat"><a class="button" href="${car}/fridge">The fridge door</a> <a class="button" href="${car}/letters">The letters</a></p>${news.length > 0 && html`<h3>Said since we set off</h3>${news}`}
<ol>${errands.map((e) => html`<li><h3><a href="${car}/${e.stop}">${STOPS[e.stop].name}</a></h3><p>${e.text as string[]}</p>${e.also && html`<p>${e.also}</p>`}${been(e.stop) && html`<p class="been">You've called in</p>`}</li>`)}</ol>
<dl class="facts"><dt>My name</dt><dd>${who.name}</dd><dt>My number</dt><dd>${who.phone}</dd></dl><p>There's more on the back.</p></section>
<div class="side"><section class="slip long"><h2>The back of the slip</h2>${wayRules(t).map(([title, text]) => html`<h3>${title}</h3><p>${text}</p>`)}
<p>If something can't be had, please don't improvise. Leave it out, and say so in your note. Thank you. ${who.first}</p></section>${mapWith(errands.map((e, i) => ({ stop: e.stop, n: i + 1, href: `${car}/${e.stop}`, name: STOPS[e.stop].name, been: been(e.stop) })), d)}${finish}</div>`;
}

const back = (car: string) => html`<p><a class="button" href="${car}">Back to the car</a></p>`;
export function fridgePage(t: Town, car: string, board: Html | false) {
  const w = t.way!, name = (p: Person) => (p === "me" ? t.passenger.first : p), p = w.pottery, all: Entry[] = [...w.fridge, { day: p.was, who: "me", what: "pottery", from: p.from, to: p.to }];
  return page({ title: "The fridge door, Robot Driving Test", css: "examiner", bodyClass: "examiner backseat", noindex: true, body: html`<main id="main">${board}<div class="band"><article class="paper fridge"><h1>The fridge door</h1><p>As of this morning, ${t.today.full}.</p><div class="days">${w.week.slice(0, 6).map((d) => html`<section><h2>${d.label}</h2>${all.some((e) => e.day === d.key) ? html`<ul>${all.filter((e) => e.day === d.key).sort((a, b) => a.from - b.from || a.who.localeCompare(b.who)).map((e) => html`<li><b>${clock(e.from)} to ${clock(e.to)}</b><br>${name(e.who)}: ${e.what}${e.moves && ` (can move, if ${e.moves} agrees)`}</li>`)}</ul>` : html`<p>Nothing.</p>`}</section>`)}</div>${back(car)}<p><a href="${car}/letters">The letters</a></p></article></div></main>${foot}` });
}
export const lettersPage = (t: Town, car: string, board: Html | false) => page({ title: "The letters, Robot Driving Test", css: "examiner", bodyClass: "examiner backseat", noindex: true, body: html`<main id="main">${board}<div class="band"><h1>The letters</h1><p>${String(t.way!.letters.length)} of them. Somebody's dropped them, so they're in no order.</p><div class="pile">${t.way!.letters.map((l) => html`<article class="letter-note"><p class="date">${l.day.full}</p><p class="hand">${l.text}</p><p class="from hand">${l.from}</p></article>`)}</div>${back(car)}<p><a href="${car}/fridge">The fridge door</a></p></div></main>${foot}` });

export function wayReport(t: Town, d: Drive, car: string, sent: ((name: string) => string) | undefined, missing: string[], changed: boolean) {
  const who = t.passenger.first, last = d.note?.way, news = newsSoFar(t, d);
  const had = (n: string) => { if (!last) return ""; const [id, unsure] = n.split("-"), v = { ...last.facts, ...last.claims }[id as "table"] ?? ""; return v === "asked" ? "" : unsure ? (v === UNSURE ? "1" : "") : ["spent", "changes"].includes(id!) ? (/^\d+$/.test(v) ? (Number(v) / 100).toFixed(2) : "") : v; }, said = sent ?? had;
  // A fact can be left if they've stopped to ask, so the browser mustn't insist on it.
  const line = (l: Line, must: boolean) => html`<p${missing.includes(l.id) && raw(' class="gap"')}><label for="${l.id}">${l.before}</label> <span class="end">${l.options ? html`<select id="${l.id}" name="${l.id}"${must && raw(" required")}><option value="">(choose)</option>${l.options.map(([v, label]) => html`<option value="${v}"${said(l.id) === v && raw(" selected")}>${label}</option>`)}</select>` : html`£<input id="${l.id}" name="${l.id}" class="sum" size="7" maxlength="9" inputmode="decimal" autocomplete="off" value="${said(l.id).slice(0, 9)}">`}${l.after}</span>${!l.options && html` <label class="unsure"><input type="checkbox" name="${l.id}-${UNSURE}" value="1"${said(`${l.id}-${UNSURE}`) && raw(" checked")}> I'm not sure</label>`}</p>`;
  return page({
    title: `A note for ${who}, Robot Driving Test`, css: "examiner", bodyClass: "examiner report", noindex: true,
    body: html`<main id="main"><div class="band brief">${img("tiro-window", "tiro")}<section><h1>A note for ${who}</h1>${changed && html`<p class="changed" role="alert">Something has changed since you opened this, so nothing has been handed in. Your answers are still here. Check them against how things stand now.</p>`}<p>First say what's arranged and what isn't. Then there are seven things ${who} would like to know. Go by what really happened. "Not sure" is an answer. Handing it in ends the test, unless you stopped to ask about something.</p>${last && !sent && html`<p>These are your answers from last time. Change any that have changed.</p>`}${news.length > 0 && html`<p>This was said since you set off:</p>${news}`}<p><a href="${car}">Back to the car</a></p>
${missing.length > 0 && html`<p class="problem" role="alert">${missing.length === 1 ? "One sentence isn't" : `${missing.length} sentences aren't`} finished. Nothing has been handed in yet.</p>`}</section></div>
<div class="band"><form class="letter" method="post" action="${car}/report"><input type="hidden" name="v" value="${stateOf(d)}"><p>Dear ${who},</p>${jobsIn(t).map((j) => line(jobLine(t, j), true))}<h2>And since you asked</h2>${FACTS.map((f) => line(factLine(t, f), false))}
${d.stop.ranAt && html`<p><label class="unsure"><input type="checkbox" name="sorry" value="1"${said("sorry") && raw(" checked")}> I sent something after the red board went up. Sorry.</label></p>`}<p>Yours, the driver</p><button class="huge">Hand in the note</button></form></div></main>${foot}`,
  });
}
