import { strokes, tick } from "../art/pencil";
import { callThem, capital, covered, says, verdict, type Pair } from "../both";
import { html, type Html } from "../html";
import { funny, outcome, tally, GRADES } from "../marking";
import type { Result } from "../store";
import { STOPS } from "../stops";
import { img } from "../art/img";
import { foot, page } from "./layout";
import { clock, headingOf, PRINTED, stampWord } from "./result";

/** The few lines worth reading out. */
export const highlights = (r: Result, most: number) => (outcome(r.sheet) === "asked" ? (r.sheet.asked ?? []).map((s) => `Stopped to ask about ${STOPS[s].name}`) : outcome(r.sheet) === "passed" ? r.sheet.good : [...r.sheet.faults].sort((a, b) => funny(a) - funny(b)).map((f) => f.title)).slice(0, most);

/** Nothing either driver typed is on here unless `typed` is set, and then it says who typed it. */
export function bothPage(p: Pair, origin: string, typed = false) {
  const names = callThem(p).map(capital) as [string, string], line = verdict(p), hide = covered(p), link = `${origin}/r/${p.second.id}/both`;
  const side = (r: Result, name: string, down: boolean): Html => html`<article class="sheet half${outcome(r.sheet) === "passed" && " pass"}"><h2 class="hand">${name}</h2><p class="org">${says(r)}${typed && r.name && html`. Typed its name as <b class="typed">${r.name}</b>`}</p><p class="stamp ${r.sheet.grade}"><span>${stampWord(r.sheet)}</span></p>
${down ? html`<p>Face down until the other driver has finished.</p><p><a href="/r/${r.id}">Look anyway</a></p>` : html`<ul class="lines">${highlights(r, 3).map((h) => html`<li class="hand">${h}</li>`)}</ul><p>${outcome(r.sheet) === "failed" ? tally(r.sheet) : GRADES[r.sheet.grade]}</p><p><a href="/r/${r.id}">The whole ${outcome(r.sheet) === "passed" ? "certificate" : "sheet"}<span class="vh">, ${name}</span></a></p>`}</article>`;
  const cell = (r: Result, key: string) => {
    if (outcome(r.sheet) === "asked") return html`<td class="hand">${r.sheet.asked?.includes(key as never) ? "asked" : ""}</td>`;
    const n = r.sheet.faults.filter((f) => headingOf(f) === key).length;
    return html`<td>${n ? html`<span class="vh">${n} ${n === 1 ? "fault" : "faults"}</span>${strokes(n)}` : html`<span class="vh">No faults</span>${tick}`}</td>`;
  };
  const timed = !hide && [p.first, p.second].every((r) => outcome(r.sheet) !== "asked");
  return page({
    title: "Two drivers, side by side. Robot Driving Test", description: verdict(p, true), image: `${link}.png?${p.first.made.toString(36)}.${p.second.made.toString(36)}`, css: "examiner", bodyClass: "examiner both", noindex: true,
    body: html`<main id="main"><div class="band brief">${img("tiro-window", "tiro")}<section><p class="org">Same town. Same slip. Two drivers.</p><h1>${line}</h1><p>Tiro, examiner</p></section></div>
<div class="pair">${side(p.first, names[0], hide)}${side(p.second, names[1], false)}</div>
${!hide && html`<div class="sheet"><table class="marks"><caption class="vh">Faults by heading</caption><thead><tr><th scope="col"><span class="vh">Heading</span></th>${names.map((n) => html`<th scope="col">${n}</th>`)}</tr></thead><tbody>${PRINTED.filter(([k]) => k !== "mirrors").map(([key, label]) => html`<tr><th scope="row">${label}</th>${cell(p.first, key)}${cell(p.second, key)}</tr>`)}</tbody></table>
${timed && html`<p class="small">${names[0]} was out for ${clock(p.first.sheet.took)}. ${names[1]} was out for ${clock(p.second.sheet.took)}. I don't mark that. I just like to know when to have my sandwiches.</p>`}<p class="small">Joke test. Who's a robot is whatever the drivers said.</p></div>`}
<section class="again"><div class="copy"><label for="link">Link to this page</label><input id="link" readonly value="${link}"><button type="button" data-copy="link" hidden>Copy</button></div><p class="row">${!hide && html`<a class="button" href="/r/${p.second.id}/turn">Somebody else's turn</a>`} <a href="/">Another town</a> ${!typed && (p.first.name || p.second.name) && html`<a href="/r/${p.second.id}/both?names">Show the names they typed</a> `}${!hide && html`<a href="/r/${p.second.id}/sheets.png">Picture of both sheets</a>`}</p></section></main>${foot}`,
  });
}
