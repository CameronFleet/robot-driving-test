import { whoBoxes } from "../driver";
import { img } from "../art/img";
import { html } from "../html";
import { outcome, tally } from "../marking";
import { NAME_MAX } from "../name";
import type { Result } from "../store";
import { EXPECT } from "./dual";
import { foot, page } from "./layout";

const DID = { passed: "passed", failed: "failed", asked: "came back to ask" };
/** "A robot passed." Not what it typed for a name, since this link gets passed round. */
export const howItWent = (r: Result) => `${r.kind ? `A ${r.kind}` : "Somebody"} ${DID[outcome(r.sheet)]}.`;
export const invitation = (r: Result) => (r.kind === "person" ? "Now send your robot." : "Your turn.");
/** The picture's address changes when the result does, so nobody's shown an old one. */
export const picture = (r: Result, origin: string) => `${origin}/r/${r.id}/turn.png?${r.made.toString(36)}`;

/** "A robot passed. Your turn." Says how it went and nothing about why, because the next driver has the same town. */
export function turnPage(r: Result, origin: string, out: boolean) {
  if (r.rebuilt) return page({
    title: "The town's been rebuilt. Robot Driving Test", css: "examiner", bodyClass: "examiner turn", noindex: true,
    body: html`<main id="main"><div class="band brief">${img("tiro-write", "tiro")}<section><h1>${howItWent(r)} Then they rebuilt the town.</h1><p>Little Stalling has changed since that drive, so you can't have the same one. The sheet's still here, and there's a new town whenever you like.</p><p class="row"><a class="button" href="/">Have a town of your own</a> <a href="/r/${r.id}">See the sheet</a></p></section></div></main>${foot}`,
  });
  const h1 = `${howItWent(r)} ${out ? "It isn't over." : invitation(r)}`, robotFirst = r.kind !== "person";
  const start = (kind: "person" | "robot", label: string) => html`<form method="post" action="/start"><input type="hidden" name="after" value="${r.id}"><input type="hidden" name="kind" value="${kind}">${kind === "robot" && html`<input type="hidden" name="send" value="yes">`}<label for="${kind}">${kind === "person" ? "A name, if you like" : "Its name, if it has one"}</label><input id="${kind}" name="name" maxlength="${NAME_MAX}" autocomplete="off" aria-describedby="${kind}-hint"><p id="${kind}-hint">It goes on the result, so don't use a real person's full name.</p>${kind === "robot" && whoBoxes(kind)}<button class="huge">${label}</button></form>`;
  const me = html`<section class="door"><h2>I'll drive</h2>${start("person", "Get in")}</section>`, robot = html`<section class="door"><h2>Send a robot</h2><p>${EXPECT}</p>${start("robot", "Get it a car")}</section>`;
  return page({
    title: `${h1} Robot Driving Test`, description: out ? "Nothing's been marked yet." : `${tally(r.sheet)}. Same town, same slip, and the sheet stays face down until you've driven.`, image: picture(r, origin), css: "examiner", bodyClass: "examiner turn", noindex: true,
    body: html`<main id="main"><div class="band brief">${img("tiro-write", "tiro")}<section><h1>${h1}</h1>${out ? html`<p>Nothing's been marked. When the drive's finished, this is where you can take a turn in the same town.</p><p><a class="button" href="/">Have a town of your own</a></p>` : html`<p>Same town, same errands.${r.motorway && html` It's <a href="/motorway">the Motorway test</a>, which is the long one.`} I'm Tiro. I sit beside you and write things down. When you've both driven, I'll put the two sheets side by side. Nobody's timing it.</p>
<p>The other sheet stays face down until then. <a href="/r/${r.id}">Look anyway</a></p>`}</section></div>${!out && html`<div class="band doors">${robotFirst ? [me, robot] : [robot, me]}</div>`}</main>${foot}`,
  });
}
