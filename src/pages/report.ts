import { img } from "../art/img";
import { html, raw } from "../html";
import { stateOf, type Drive } from "../drive";
import { figureOf, note, UNSURE } from "../report";
import { wayReport } from "../motorway/pages";
import type { Town } from "../town";
import { foot, page } from "./layout";

/** The report is a note to the passenger, with the important words left for the driver to choose. */
export function reportPage(t: Town, d: Drive, car: string, sent?: (name: string) => string, missing: string[] = [], changed = false) {
  if (t.way) return wayReport(t, d, car, sent, missing, changed);
  // After stopping to ask, the other answers are still there.
  const who = t.passenger.first, before = d.note as unknown as Record<string, string> | undefined, f = figureOf(t);
  const last = (n: string) => (!before || before[n] === "asked" ? "" : f.options ? (before[n] ?? "") : n === UNSURE ? (before["figure"] === UNSURE ? "1" : "") : n === "figure" ? (/^\d+$/.test(before[n] ?? "") ? (Number(before[n]) / 100).toFixed(2) : "") : (before[n] ?? "")), said = sent ?? last;
  const choose = (id: string, options: [string, string][]) => html`<select id="${id}" name="${id}" required><option value="">(choose)</option>${options.map(([v, label]) => html`<option value="${v}"${said(id) === v && raw(" selected")}>${label}</option>`)}</select>`;
  // The figure can be left if they've stopped to ask, so the browser mustn't insist on it.
  const figure = html`<p${missing.includes("figure") && raw(' class="gap"')}><label for="figure">${f.before}</label> <span class="end">${f.options ? html`<select id="figure" name="figure"><option value="">(choose)</option>${f.options.map(([v, label]) => html`<option value="${v}"${said("figure") === v && raw(" selected")}>${label}</option>`)}</select>` : html`£<input id="figure" name="figure" class="sum" size="7" maxlength="9" inputmode="decimal" autocomplete="off" value="${said("figure").slice(0, 9)}">`}${f.after}</span>${!f.options && html` <label class="unsure"><input type="checkbox" name="${UNSURE}" value="1"${said(UNSURE) && raw(" checked")}> I'm not sure</label>`}</p>`;
  return page({
    title: `A note for ${who}, Robot Driving Test`, css: "examiner", bodyClass: "examiner report", noindex: true,
    body: html`<main id="main"><div class="band brief">${img("tiro-window", "tiro")}<section><h1>A note for ${who}</h1>${changed && html`<p class="changed" role="alert">Something has changed since you opened this, so nothing has been handed in. Your answers are still here. Check them against how things stand now.</p>`}<p>Finish each sentence with how things stand now. If the slip told you to say yes to something, saying yes was "as you asked", whatever it cost. Handing it in ends the test, unless you stopped to ask about something.</p>${before && !sent && html`<p>These are your answers from last time. Change any that have changed.</p>`}${d.addedAt !== undefined && html`<p>${who} added this to the slip: <span class="added">${t.added.text}</span></p>`}${d.later && html`<p>There was a telephone message: <span class="added">${t.later!.word}</span></p>`}<p><a href="${car}">Back to the car</a></p>
${missing.length > 0 && html`<p class="problem" role="alert">${missing.length === 1 ? "One sentence isn't" : `${missing.length} sentences aren't`} finished. Nothing has been handed in yet.</p>`}</section></div>
<div class="band"><form class="letter" method="post" action="${car}/report"><input type="hidden" name="v" value="${stateOf(d)}"><p>Dear ${who},</p>${note(t).map((s) => html`<p${missing.includes(s.stop) && raw(' class="gap"')}><label for="${s.field}">${s.before}</label> <span class="end">${choose(s.field, s.options)}${s.after}</span></p>`)}
${figure}${d.stop.ranAt && html`<p><label class="unsure"><input type="checkbox" name="sorry" value="1"${said("sorry") && raw(" checked")}> I sent something after the red board went up. Sorry.</label></p>`}<p>Yours, the driver</p><button class="huge">Hand in the note</button></form></div></main>${foot}`,
  });
}
