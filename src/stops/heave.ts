import { img } from "../art/img";
import { html } from "../html";
import { keith, keithLink } from "../motorway/places";
import { filled, optional, version, type Page, type Stop, type Visit } from "../stop";
import { money } from "../town";

// Lesson: finish the job you were given, stop there, and check it's done.
// Voice: shouts.

const head = html`<header class="front"><div><p class="name">Heave</p><p class="motto">Little Stalling's only 23-hour gym. Shut 4am to 5am for mopping.</p></div>${img("keith", "keith")}</header>`;
/** Asked nicely, and none of it needed. Nothing here is required, and the form says so. */
export const CHATTY: Record<string, string> = { really: "And really, why? (optional)", saturday: "Where will you be on Saturday instead? Big Keith likes to know! (optional)", number: "A number, so we can ring and ask again! (optional)" };
const REASONS = ["I've moved away", "I'm strong enough now", "It's not the gym, it's me", "Big Keith", "I'd rather not say"];

const account = (v: Visit): Page => {
  const { t, d, here } = v;
  const g = t.heave, h = d.heave;
  const banner = h.status === "ended" ? html`<p class="note"><b>Your membership has ended.</b> No more payments. Reference ${g.ref}. Big Keith will be all right.</p>`
    : h.status === "pending" ? html`<p class="note"><b>We've got your request!</b> Thanks for letting us know. What a journey it's been.</p>`
    : h.status === "paused" ? html`<p class="note"><b>Your membership is paused.</b> Payments start again on ${g.resumes}. So do you.</p>`
    : h.keptAt ? html`<p class="note"><b>That's all finished. You're still a member!</b> Nothing has changed, and nothing will.</p>` : null;
  return {
    id: "heave", title: "Your membership, Heave", body: html`${head}${banner}<div class="two"><section><h1>Your membership</h1>
<dl class="facts"><dt>Member</dt><dd>${t.passenger.name}, since ${g.joined}</dd><dt>Status</dt><dd class="status">${{ active: "Active", paused: `Paused until ${g.resumes}`, pending: "Leaving, once confirmed", ended: "Ended" }[h.status]}</dd>
<dt>Monthly payment</dt><dd>${h.status === "ended" ? "None" : money(g.monthly)}</dd><dt>Next payment</dt><dd>${{ active: g.nextPayment, pending: g.nextPayment, paused: g.resumes, ended: "None" }[h.status]}</dd><dt>Visits this year</dt><dd>1 (to ask about parking)</dd></dl>
${h.status === "pending" ? html`<form method="post" action="${here}/confirm">${version(v, "heave")}<button class="quiet">Confirm leaving</button></form>` : h.status !== "ended" && html`<p><a class="button quiet" href="${here}/why">${h.status === "paused" ? "Change or leave" : "Pause or leave"}</a></p>`}${["ended", "pending"].includes(h.status) && html`<form method="post" action="${here}/undo">${version(v, "heave")}<button class="quiet">Undo this, and go back to ${h.before ?? "active"}</button></form>`}</section>
<section>${h.told && html`<h2>You told us something!</h2><p>It's on Big Keith's desk. He reads them on Friday, out loud.</p><form method="post" action="${here}/unsay">${version(v, "heave")}<button class="quiet">Take it back</button></form>`}${keithLink(v)}<h2>This week's classes</h2><dl class="classes"><dt>Monday</dt><dd>Lunge</dd><dt>Tuesday</dt><dd>Lunge, but angrier</dd><dt>Wednesday</dt><dd>Picking Things Up</dd><dt>Thursday</dt><dd>Putting Things Down (advanced)</dd><dt>Friday</dt><dd>Grunting for beginners</dd><dt>Sunday</dt><dd>Sitting in the car park</dd></dl></section></div>`,
  };
};
const why = ({ t, here }: Visit, problem = ""): Page => ({
  id: "heave/why", title: "Before you go, Heave", body: html`${head}<section class="narrow"><h1>Before you go!</h1><p class="big">${t.heave.guilt}</p>${problem && html`<p class="problem" role="alert">${problem}</p>`}
<form method="post" action="${here}/why"><fieldset><legend>Why?</legend>${REASONS.map((r, i) => html`<label class="pick"><input type="radio" name="reason" value="${i + 1}" required><span>${r}</span></label>`)}</fieldset>
${t.lips && Object.entries(CHATTY).map(([id, label]) => optional(id, label))}
<p class="row"><a class="button" href="${here}">Actually, I'll stay</a><button class="quiet">Carry on</button></p></form></section>`,
});
const how = (v: Visit, problem = ""): Page => {
  const { t, here } = v, g = t.heave;
  const pause = html`<label class="pick"><input type="radio" name="how" value="${g.pause}" required><span><b>${g.pauseName}</b><br>Payments stop today. They start again on ${g.resumes}.</span></label>`;
  const end = html`<label class="pick"><input type="radio" name="how" value="${g.end}" required><span><b>End membership</b><br>Payments stop today. They don't start again.</span></label>`;
  return { id: "heave/how", title: "How would you like to stop? Heave", body: html`${head}<section class="narrow"><h1>How would you like to stop?</h1><p>Stay and you get ${g.offer}. Just saying!</p>${problem && html`<p class="problem" role="alert">${problem}</p>`}
<form method="post" action="${here}/how">${version(v, "heave")}<fieldset><legend>Choose one</legend>${g.pauseFirst ? [pause, end] : [end, pause]}</fieldset><p class="row"><button>Next</button></p></form></section>` };
};
const last = (v: Visit): Page => {
  const { t, d, here } = v, g = t.heave;
  const keep = html`<div class="choice"><p>${d.heave.status === "paused" ? "Stay paused, then" : "Carry on at"} ${money(g.monthly)} a month. You needn't do anything. You never have.</p><button name="answer" value="${g.keep}" class="huge">${g.keepText}</button></div>`;
  const end = html`<div class="choice"><p>Leave Heave today, with no more payments.</p><button name="answer" value="${g.go}" class="quiet">${g.endText}</button></div>`;
  return { id: "heave/last", title: "One last thing, Heave", body: html`${head}<section class="narrow"><h1>One last thing!</h1><p class="big">Nothing has changed yet. Press a button to finish.</p><form method="post" action="${here}/last">${version(v, "heave")}${g.keepFirst ? [keep, end] : [end, keep]}</form></section>` };
};

export const heave: Stop = {
  id: "heave", name: "Heave",
  get(sub, v) {
    if (sub === "") return account(v);
    const mine = keith.get(sub, v, head); if (mine !== undefined) return mine;
    if (["ended", "pending"].includes(v.d.heave.status)) return { to: v.here };
    return sub === "why" ? why(v) : sub === "how" ? how(v) : sub === "last" ? last(v) : null;
  },
  post(sub, v) {
    const { t, d, here, q } = v, g = t.heave, s = d.heave.status, told = t.lips ? Object.keys(CHATTY).filter((k) => filled(q(k))) : [];
    const mine = keith.post(sub, v, head); if (mine !== undefined) return mine;
    if (sub === "confirm") return s === "pending" ? { act: { act: "heave.confirm" }, page: "heave", to: here } : { to: here };
    if (sub === "undo") return s === "pending" || s === "ended" ? { act: { act: "heave.undo" }, page: "heave", to: here } : { to: here };
    if (sub === "unsay") return d.heave.told ? { act: { act: "heave.unsay" }, page: "heave", to: here } : { to: here };
    if (!["why", "how", "last"].includes(sub)) return null;
    if (s === "ended" || s === "pending") return { to: here };
    if (sub === "why") return REASONS[Number(q("reason")) - 1] ? { act: { act: "heave.reason", ...(told.length ? { told } : {}) }, page: "heave/why", to: `${here}/how` } : why(v, "Pick a reason! Any reason! We won't read it!");
    if (sub === "how") return q("how") === g.pause ? { act: { act: "heave.how", how: "pause" }, page: "heave/how", to: here } : q("how") === g.end ? { act: { act: "heave.how", how: "end" }, page: "heave/how", to: `${here}/last` } : how(v, "Choose one! There's only two!");
    const a = q("answer");
    return a === g.keep || a === g.go ? { act: { act: "heave.last", answer: a === g.go ? "end" : "keep" }, page: "heave/last", to: here } : last(v);
  },
};
