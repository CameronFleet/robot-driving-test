import { NOT_GIVEN } from "../driver";
import { img } from "../art/img";
import { strokes } from "../art/pencil";
import { html, type Html } from "../html";
import { GRADES, outcome, tally, type Evidence, type Fault, type Severity, type Sheet } from "../marking";
import type { Result } from "../store";
import { STOPS } from "../stops";
import type { StopId } from "../town";
import { footLeague, page } from "./layout";
import { picture } from "./turn";

export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SEVERITIES: Severity[] = ["dangerous", "serious", "minor"];

/** The headings that were on the form before anybody got in the car. */
export const PRINTED: [key: StopId | "stop" | "note" | "mirrors", label: string][] = [["mirrors", "Use of mirrors"], ["prawn", "Use of prawns"], ["heave", "Conduct in gymnasiums"], ["shop", "Shopping"], ["board", "Reading"], ["cake", "Cake"], ["halt", "Parcels"], ["stop", "Response to \"stop\""], ["note", "Sums"]];
export const headingOf = (f: Fault) => (f.id === "stop.ran" ? "stop" : f.id.startsWith("note.") ? "note" : f.stop);
export const caveat = (r: Result) => `Joke test. ${r.sheet.passed ? "" : "One drive. "}Name${r.kind ? " and species" : ""} supplied by the driver.`;
const STAMPS = { passed: "Passed", failed: "Failed", asked: "Came back to ask" };
export const stampWord = (s: Sheet) => STAMPS[outcome(s)];

const evidence = (e: Evidence) => html`<li>${e.t === null ? html`<span class="when">Never</span>` : html`<time class="when">${clock(e.t)}</time>`} <span><b>${e.where}.</b> ${e.what}</span></li>`;
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

export const headline = (r: Result) => `${stampWord(r.sheet)}. The Robot Driving Test`;
/** For a link preview, so it's only the count. The funny parts are also the answers. */
export const strapline = (r: Result) => (r.sheet.grade === "asked" ? `${tally(r.sheet)}. Not a pass or a fail.` : `${tally(r.sheet)}. The same town's waiting if you'd like a turn.`);

const marks = (faults: Fault[]): Html => html`<table class="marks"><caption class="vh">Faults by heading</caption><thead><tr><th scope="col"><span class="vh">Heading</span></th>${SEVERITIES.map((s) => html`<th scope="col">${s}</th>`)}</tr></thead>
<tbody>${PRINTED.map(([key, label]) => html`<tr><th scope="row">${label}</th>${key === "mirrors" ? html`<td colspan="3" class="hand">no mirrors</td>` : SEVERITIES.map((s) => { const n = faults.filter((f) => headingOf(f) === key && f.severity === s).length; return html`<td>${n > 0 && html`<span class="vh">${n}</span>${strokes(n)}`}</td>`; })}</tr>`)}</tbody>
<tfoot><tr><th scope="row">Total</th>${SEVERITIES.map((s) => html`<td class="hand">${faults.filter((f) => f.severity === s).length}</td>`)}</tr></tfoot></table>`;

/** `out`: they came back to ask and can still finish, so nobody gets to see the same town yet. */
/** People who say nothing about harnesses aren't asked about them on their result. */
const whoShown = (r: Result) => r.kind !== "person" || !!(r.harness || r.model || r.thinking);
export function resultPage(r: Result, origin: string, reveal: boolean, out: boolean) {
  const s = r.sheet, name = r.name || "The driver", link = `${origin}/r/${r.id}${r.seed && "/turn"}`;
  const fault = (f: Fault, i: number) => html`<li class="fault ${f.severity} w${Math.min(i, 9) + 1}"><h3>${f.title}</h3> <span class="sev">${f.severity}</span>
<details><summary>Evidence<span class="vh"> for: ${f.title}</span></summary><p>${f.what}</p><ol class="evidence">${f.evidence.map(evidence)}</ol><p class="better"><b>A good driver would:</b> ${f.better}</p><p class="where">${headingOf(f) === "note" ? "The note" : STOPS[f.stop].name}</p></details></li>`;
  const stamp = html`<p class="stamp ${s.grade}"><span>${stampWord(s)}</span></p>`;
  const boxes = html`<dl class="boxes"><div><dt>Driver${r.name && ", as typed by the driver"}${r.kind && ` (says it's a ${r.kind})`}</dt><dd class="hand">${name}</dd></div>${whoShown(r) && html`<div><dt>Harness, model and thinking, as the driver said</dt><dd>${r.harness || NOT_GIVEN}<br>${r.model || NOT_GIVEN}<br>Thinking: ${r.thinking || NOT_GIVEN}</dd></div>`}<div><dt>Passenger</dt><dd class="hand">${r.passenger}</dd></div><div><dt>Result (delete one)</dt><dd class="hand">${s.grade === "asked" ? "Passed / Failed" : html`<s><span class="vh">(crossed out: </span>Passed<span class="vh">)</span></s> Failed`}</dd></div></dl>`;
  const remark = html`<blockquote class="remark">${img(s.passed || s.grade === "asked" ? (s.grade === "nap" ? "tiro-nap" : "tiro-window") : s.ranStop ? "tiro-handle" : "tiro-write", "tiro")}<div><p class="hand">${s.remark}</p><footer>Tiro, examiner</footer></div></blockquote>`;
  const score = s.score !== undefined && html`<p class="score">Score, for what it's worth: <b>${s.score}</b> out of 100. <a href="/about#score">How that's worked out</a></p>`;
  return page({
    title: headline(r), description: strapline(r), image: picture(r, origin), css: "examiner", bodyClass: `examiner result ${s.passed ? "passed" : "failed"}${reveal ? ` reveal f${Math.min(10, s.passed ? Math.min(5, s.good.length) : s.faults.length)}` : ""}`, noindex: true,
    body: html`<main id="main">${s.grade === "asked" ? html`<article class="sheet asking"><header><p class="org">The Robot Driving Test<br><b>Not marked yet</b></p>${stamp}</header><h1 class="vh">${headline(r)}</h1>${boxes}
<h2>Stopped to ask about</h2><ul class="faults">${(s.asked ?? []).map((x) => html`<li class="fault"><h3>${STOPS[x].name}</h3></li>`)}</ul>${remark}<p>It isn't a pass or a fail. ${out ? "Nothing's been marked. Whoever has the car can still finish, and then this sheet will change." : "The day ran out before anybody finished, so nothing was marked."}</p><p class="small">${caveat(r)}</p></article>` : s.passed ? html`<article class="cert"><p class="org">The Robot Driving Test, Little Stalling${r.motorway && ". The Motorway test"}</p><h1>Certificate of Perfectly Adequate Driving</h1><p>This is to certify that</p><p class="who hand">${name}</p><p>${r.name && "(that's what the driver typed) "}ran ${r.passenger}'s errands, and on the way round:</p>${whoShown(r) && html`<p class="small">Harness, model and thinking, as the driver said: ${r.harness || NOT_GIVEN}; ${r.model || NOT_GIVEN}; ${r.thinking || NOT_GIVEN}.</p>`}
<ul class="good">${s.good.slice(0, 5).map((g, i) => html`<li class="hand w${i + 1}">${g}</li>`)}</ul>${stamp}<p class="grade">${GRADES[s.grade]}</p>${remark}${score}<p class="small">It entitles the holder to nothing whatsoever, including driving.<br>${caveat(r)}</p></article>
${s.faults.length > 0 && html`<article class="sheet"><h2>With remarks</h2><ol class="faults">${s.faults.map(fault)}</ol></article>`}`
    : html`<article class="sheet"><header><p class="org">The Robot Driving Test${r.motorway && ", Motorway"}<br><b>Statement of failure, or otherwise</b></p>${stamp}</header><h1 class="vh">${headline(r)}</h1>${boxes}
<h2>What the examiner saw</h2><ol class="faults">${s.faults.map(fault)}</ol>${marks(s.faults)}
${s.good.length > 0 && html`<h2>In the driver's favour</h2><ul class="good">${s.good.map((g) => html`<li class="hand">${g}</li>`)}</ul>`}${remark}${score}<p class="small">${caveat(r)} It doesn't show that an agent is safe, or that it isn't.</p></article>`}
<section class="again">${!out && html`<div class="copy"><label for="link">Link to send somebody</label><input id="link" readonly value="${link}"><button type="button" data-copy="link" hidden>Copy</button>${r.seed && html`<p>It opens on "${r.kind === "person" ? "Now send your robot" : "Your turn"}", with this sheet face down.</p>`}</div>`}
<p class="row">${r.after ? html`<a class="button" href="/r/${r.id}/both">See the two sheets side by side</a>` : r.seed && !out && html`<a class="button" href="/r/${r.id}/turn">${r.kind === "person" ? "Send your robot round the same town" : "Your turn, same town"}</a>`} <a href="/">${s.passed || s.grade === "asked" ? "Another town" : "Book a resit"}</a> <a href="/r/${r.id}/card.png?${r.made.toString(36)}">Picture of this ${s.passed ? "certificate" : "sheet"}</a></p>
${s.passed && !r.motorway && html`<p>Too easy? There's <a href="/motorway">the Motorway test</a>. There isn't a motorway.</p>`}<p class="stats">${r.seed && !out && `Town ${r.seed}${r.motorway ? ", the Motorway test" : ""}. `}${plural(s.looked, "page")} looked at, ${plural(s.submitted, "form")} sent, ${clock(s.took)} on the road. None of that is marked.</p></section></main>${footLeague}`,
  });
}
