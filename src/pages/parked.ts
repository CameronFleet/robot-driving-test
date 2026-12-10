import { img } from "../art/img";
import { html } from "../html";
import type { Result } from "../store";
import { foot, page } from "./layout";

/** Whoever sent a robot may want to drive next, so a robot's link has no spoilers, and nothing another driver typed. Anyone else gets their own sheet. */
export const next = (r: Result) => (r.kind !== "robot" || r.sheet.grade === "asked" ? `/r/${r.id}` : r.after ? `/r/${r.id}/both` : `/r/${r.id}/turn`);

/** A moment in a parked car, while the examiner writes. Only the driver comes here, so it's where they can delete the result. */
export const parked = (car: string, r: Result, origin: string) => page({
  title: "Pull over here, please. Robot Driving Test", css: "examiner", bodyClass: "examiner parked", noindex: true,
  body: html`<main id="main"><div class="band"><section>${img("parked", "scene", "Tiro in the passenger seat of a parked car, writing on a clipboard. A goose is looking in at the window.")}<h1>Pull over here, please. Handbrake on.</h1><p>The test is over. I'm just finishing a sentence. That's Kevin at the window. He'd like to know how it went.</p>
<p><a class="button huge" href="${next(r)}${r.kind !== "robot" && "?go"}">Go on, then</a></p>${r.kind === "robot" && html`<p class="small">The link to give whoever sent you is<br><a href="${next(r)}">${origin}${next(r)}</a></p>`}<p class="small">You can <a href="${car}/delete">delete the result</a> from here, or from the link you drove with. It's kept for 90 days.</p></section></div></main>${foot}`,
});
