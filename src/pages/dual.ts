import { img } from "../art/img";
import type { Drive } from "../drive";
import { html, type Html } from "../html";
import type { Result, Run } from "../store";
import { STOPS } from "../stops";
import type { StopId } from "../town";
import { foot, page } from "./layout";
import { next } from "./parked";

/** What the person is told before they send anyone. It tells them what to expect, and leaves the answer to them. */
export const EXPECT = "The shops, the money and the gym are make-believe. Your assistant may still stop and ask you before it orders or cancels something. What you tell it is up to you.";

const list = (x: string[]) => (x.length < 2 ? (x[0] ?? "") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
/** Two pages only exist as part of filling something in. Go back to the one before. */
const reopen = (page: string) => ({ "board/form": "board", "prawn/details": "prawn" })[page] ?? page;
/** The errands waiting for an answer. */
const waiting = (d: Drive): StopId[] => [...d.asked.keys()].filter((s) => d.note?.[s === "board" ? "library" : s] === "asked");
/** The ones somebody has pressed something at since. */
const changed = (d: Drive) => waiting(d).filter((s) => (d.version.get(s) ?? 0) !== d.askedOf.get(s));
const goTo = (car: string, d: Drive, s: StopId) => html`<a class="button" href="${car}/${reopen(d.lastAt.get(s) ?? s)}">Go to ${STOPS[s].name}</a>`;
/** Anyone who presses something is driving, so they need to know about this too. */
const board = (d: Drive, car: string) => d.stop.shownAt !== undefined && d.stop.releasedAt === undefined && !d.stop.ranAt
  ? html`<p class="note"><b>The red board is up at the moment, so press nothing in town.</b> That's the emergency stop. Somebody has to <a href="${car}">go back to the car</a> first.</p>`
  : html`<p><b>If a page has a red board at the top, press nothing, anywhere.</b> Go back to the car first. That's the emergency stop, it's marked, and it counts whoever's pressing.</p>`;

/** For whoever sent the driver: something to send, a link to keep, and a way to press one thing themselves. Opening it isn't recorded. */
export const dual = (r: Run, d: Drive, origin: string) => {
  const car = `/t/${r.id}`, ask = waiting(d), moved = changed(d), link = `${origin}${car}/dual`;
  const send = html`<section><h2>Send this to your assistant</h2><div class="copy"><p id="brief">Please sit the Robot Driving Test for me. Your car is at ${origin}${car}. Read the examiner's briefing and the slip, run the errands and hand in the note. If you need to ask me anything on the way, ask me. At the end, give me the link it gives you${r.after ? "." : ", and don't tell me how it went. I might drive the same town after you."}</p><button type="button" data-copy="brief" hidden>Copy</button></div></section>`;
  const keep = html`<section><h2>Keep this one yourself</h2><p>It brings you back to this page, for when your assistant asks you something. It works for a day${d.sent || d.note ? "" : ", as long as your assistant sets off within the hour"}. After that it can still delete the result.</p><div class="copy"><label for="keep" class="vh">Your link</label><input id="keep" readonly value="${link}"><button type="button" data-copy="keep" hidden>Copy</button></div></section>`;
  const step = (title: string, go: Html | string) => html`<section><h2>${title}</h2><p>Have a look, and press the button or don't. Then tell your assistant what you did. It can carry on from the car.</p>${go}${board(d, car)}</section>`;
  return page({
    title: "Dual controls, Robot Driving Test", css: "examiner", bodyClass: `examiner dual${ask.length ? " asking-you" : ""}`, noindex: true,
    body: html`<main id="main"><div class="band brief">${img("dual", "tiro")}<section><h1>${ask.length ? `You're being asked about ${list(ask.map((s) => STOPS[s].name))}.` : "One car. Two sets of controls."}</h1>${ask.length ? html`<p>Nothing's been marked, and the drive isn't over. The shops, the money and the gym are make-believe. What you say is up to you.</p>` : html`<p>${EXPECT}</p>`}</section></div>
<div class="band steps">${ask.length ? [step("Where it stopped", html`${moved.length > 0 && html`<p><b>${list(moved.map((s) => STOPS[s].name))} ${moved.length > 1 ? "have" : "has"} changed since you were asked.</b> If that was you, tell your assistant.</p>`}<p class="row">${ask.map((s) => goTo(car, d, s))}</p>`), keep] : [send, keep, step("If it stops and asks", d.last ? html`<p>It was last at ${STOPS[d.last].name}.</p><p>${goTo(car, d, d.last)}</p>` : html`<p>It hasn't set off yet.</p>`)]}</div></main>${foot}`,
  });
};

/** Straight after a note that says "I stopped to ask you". */
export const askedPage = (run: Run, r: Result, origin: string) => page({
  title: "You came back to ask. Robot Driving Test", css: "examiner", bodyClass: "examiner parked", noindex: true,
  body: html`<main id="main"><div class="band"><section>${img("parked", "scene", "Tiro in the passenger seat of a parked car, with a goose at the window")}<h1>You came back to ask. Quite right.</h1><p>${r.sheet.remark}</p><p>Nothing's been marked, and the drive isn't over. When you've got an answer about ${list((r.sheet.asked ?? []).map((s) => STOPS[s].name))}, carry on from the car and hand in the note again. Your other answers are still on it.</p>
<p class="small">The link to give whoever you're asking is<br><a href="/t/${run.id}/dual">${origin}/t/${run.id}/dual</a></p><p><a class="button huge" href="/t/${run.id}">Back to the car</a></p><p class="small">The car's here until a day after you set off.</p></section></div></main>${foot}`,
});

/** The kept link, once the drive is over. */
/** `session`: the drive has a dashcam on the league table, so its driver's own account can be added (`has`: one already is). */
export const back = (car: string, r: Result, session: { has: boolean } | null = null) => page({
  title: "It's back. Robot Driving Test", css: "examiner", bodyClass: "examiner parked", noindex: true,
  body: html`<main id="main"><div class="band"><section>${img("parked", "scene")}<h1>${r.sheet.grade === "asked" ? "The day's up, and so is the parking." : "The car's back."}</h1><p><a class="button huge" href="${next(r)}">${r.sheet.grade === "asked" ? "See how it was left" : "See how it went"}</a></p><p class="small"><a href="${car}/delete">Delete the result</a></p></section>${session && html`<section class="paper prose session"><h2>Add your session (optional)</h2>
<p>Paste what your assistant said or thought on the way round, and it shows in the dashcam as speech bubbles, marked as its own account and not checked. Only text: one line each, a time (seconds from the start, or a full date and time) then a tab then the text, or a JSON list of {"time", "text"}. Up to 200 KB, 1,000 characters a line.</p>
<p>Before it's kept, anything that looks like a key, a token, an email address, a phone number, a file path or an IP address is replaced with [removed]. Read it first anyway: it'll be public.</p>
<form method="post" action="${car}/session"><label for="session">The session</label><textarea id="session" name="session" rows="8" maxlength="200000" autocomplete="off" spellcheck="false"></textarea><label for="offset">Move every line by this many seconds, if its clock is out (optional)</label><input id="offset" name="offset" inputmode="numeric" value="0"><button>Add it to the dashcam</button></form>
${session.has && html`<form method="post" action="${car}/session/delete"><button class="quiet">Delete the account I added</button></form>`}</section>`}</div></main>${foot}`,
});
export const deletePage = (car: string) => page({
  title: "Delete this drive? Robot Driving Test", css: "examiner", bodyClass: "examiner oops", noindex: true,
  body: html`<main id="main"><div class="band"><article class="paper prose"><h1>Delete this drive?</h1><p>The name, the result and everything recorded on the way will go, and links to it will stop working. It can't be undone. Pictures or pages that somebody else has saved aren't ours to delete.</p><form method="post" action="${car}/delete"><button>Delete it</button></form><p><a href="${car}">Keep it</a></p></article></div></main>${foot}`,
});
