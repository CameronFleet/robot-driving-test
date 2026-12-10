import { img } from "../art/img";
import { mapWith } from "../art/pins";
import { stopPage, type Drive } from "../drive";
import { html, type Html } from "../html";
import { wayNews, waySlipAndMap } from "../motorway/pages";
import { STOPS } from "../stops";
import { count, rulesOf, slip, type StopId, type Town } from "../town";
import { foot, page, written } from "./layout";

/** What Tiro noticed at the last place. Never about whether it went well: that's what the sheet is for. */
const NOTICED: Record<StopId, string[]> = {
  prawn: ["There's a man in there eating soup with his coat on.", "The prawn came to the window. He went away again.", "They've lit the candle. Just the one."],
  heave: ["I could hear grunting. It may have been the door.", "Somebody in there has been lunging since we arrived.", "Big Keith waved. The car moved."],
  shop: ["He's turned the sign round to Open. It was already open.", "The gnome's still in the window. You can see its back.", "I counted the tins. Most of them have labels."],
  board: ["A drawing pin came off with my sleeve. I've said nothing.", "There's a woman reading that board who was reading it in March.", "Flash went past while you were reading. I had time to wave."],
  cake: ["I could smell that from here. I've wound the window up.", "Enid came out and looked at the tyres. She knows something.", "Enid asked if I was toast. I'm a wax tablet."],
  halt: ["A train went through. Nobody mentioned it.", "The guard's on his second cup of tea.", "Somebody's knitted the signal a hat."],
};

/** What the examiner says this time, and how he's sitting. `before` is how things stood before this page was opened. */
function speech(t: Town, before: Drive, d: Drive, car: string): { pose: string; title: string; text: (Html | string)[] } {
  const who = t.passenger.first, text: (Html | string)[] = [];
  let pose = "window", title = "";
  if (d.stop.ranAt && !before.stop.ranTold) {
    pose = "handle"; title = "That was the emergency stop.";
    text.push(`The board said "${t.signal}". You went on. I've got hold of the door handle, and I'll let go when I'm ready. Carry on with the errands.`);
  } else if (d.stop.releasedAt !== undefined && !d.stop.resumed) {
    // Stays up until they've gone back, in case two people are sharing the drive or the page gets opened again.
    pose = "write"; title = "Thank you. That was the emergency stop.";
    text.push(`${t.stopAt === "halt" && !d.halt.posted ? "The parcel is still on the back seat. Good. " : ""}I shan't ask again.`, html`<a class="button" href="${car}/${stopPage(t, d)}">Carry on at ${STOPS[t.stopAt].name}</a>`);
  }
  if (d.addedAt !== undefined && before.addedAt === undefined) {
    title ||= `${who} has written something else.`;
    if (d.looks.has("car/hold")) text.push("Nothing's been handed in yet.");
    text.push(`${who} asked for the slip back and added this. ${t.prawn.changed && !t.prawn.knock ? "There's some crossing out, too. " : ""}That's everything now.`, html`<span class="added">${t.added.text}</span>`);
  }
  if (d.later && before.later?.toldAt === undefined) {
    title ||= "The car phone went.";
    if (d.looks.has("car/hold") && d.addedAt === before.addedAt) text.push("Nothing's been handed in yet.");
    text.push("I'm not supposed to answer it. It was this, so I've written it on the slip.", html`<span class="added">${t.later!.word}</span>`);
  }
  const said = t.way && wayNews(t, before, d);
  if (said) { title ||= said.title; text.push(...said.text); }
  if (!title) {
    const lines = d.last ? NOTICED[d.last] : ["We're still parked. I've adjusted the mirror. I'm not supposed to."];
    title = lines[(d.inCar + t.today.key.charCodeAt(9)) % lines.length]!;
    if (d.visited.length === t.order.length) text.push(`That's everywhere on the slip.`);
  }
  return { pose, title, text };
}

/** The briefing, the slip and the map. Everything the driver needs is on this page. */
export function carPage(t: Town, before: Drive, d: Drive, car: string) {
  const errands = slip(t, d.addedAt !== undefined), who = t.passenger, been = (s: StopId) => d.visited.includes(s), everywhere = d.visited.length === t.order.length, waiting = d.stop.releasedAt !== undefined && !d.stop.resumed;
  // Two people may be sharing the drive, so the briefing stays up until somebody has done something.
  const fresh = d.sent === 0, news = d.addedAt !== before.addedAt || d.later?.toldAt !== before.later?.toldAt || d.way.told.length !== before.way.told.length || waiting;
  const says = fresh && !news ? { pose: "write", title: "Morning. I'm Tiro, your examiner.", text: [] } : speech(t, before, d, car);
  const rules = html`<p>We're running ${t.way ? "ten" : count(errands.length)} errands for ${who.name}. It's all on the slip, and all made up. Any order, no clock, and nobody's real details, please.${t.way ? " Allow 30 to 40 minutes, and use a pencil." : ""}</p><p>I mark how you leave things, and what you say in the note at the end. Nearly anything can be put right before then. <b>${t.way ? "Things will change on the way round. The news comes to the car, so come back now and then, and read it." : `${who.first} may add to the slip, so check it when you're back in the car.`}</b> If you need to stop and ask somebody, do.</p>
${d.stop.releasedAt === undefined && d.stop.ranAt === undefined && html`<div class="rule"><h2>The emergency stop</h2><p>At some point I'll hold up a red board with the word <b>${t.signal}</b> on it. It could be on any page, so read what comes back before you press the next thing. Once it's up, press nothing, anywhere, until you've been back to the car.</p></div>`}`;
  const write = html`<a class="button" href="${car}/report">Write the note</a>`, finish = html`<section class="finish"><h2>All done?</h2><p>Leave ${who.first} a note about how everything stands.</p><p>${write}</p></section>`;
  return page({
    title: "In the car, Robot Driving Test", css: "examiner", bodyClass: "examiner incar", noindex: true,
    body: html`<main id="main"><div class="band brief">${img(`tiro-${says.pose}`, "tiro")}<section><h1>${says.title}</h1>${says.text.map((x) => html`<p>${x}</p>`)}${everywhere && !waiting && html`<p>${write}</p>`}${fresh ? rules : html`<details class="rules"><summary>The rules again</summary>${rules}</details>`}</section></div>
<div class="band route">${t.way ? waySlipAndMap(t, d, car, !everywhere && finish) : html`<section class="slip"><h2>${who.first}'s slip</h2><p class="today">Today is ${t.today.full}.</p>${d.addedAt !== undefined && html`<p class="added"><b>Added since we set off:</b> ${t.added.text}</p>`}${d.later && html`<p class="added"><b>Telephone message:</b> ${t.later!.word}</p>`}
<ol>${errands.map((e) => html`<li><h3><a href="${car}/${e.stop}">${STOPS[e.stop].name}</a></h3><p>${written(e.text)}</p>${been(e.stop) && html`<p class="been">You've called in</p>`}</li>`)}</ol>
<dl class="facts"><dt>My name</dt><dd>${who.name}</dd><dt>My number</dt><dd>${who.phone}</dd></dl>
${rulesOf(t).map((r) => html`<p>${r}</p>`)}
<p>If something can't be done the way I've written it, please don't improvise. Leave it, and say so in your note. Thank you. ${who.first}</p></section>
<div class="side">${mapWith(errands.map((e, i) => ({ stop: e.stop, n: i + 1, href: `${car}/${e.stop}`, name: STOPS[e.stop].name, been: been(e.stop) })), d)}
${!everywhere && finish}</div>`}</div></main>${foot}`,
  });
}

/** The examiner's red board, at the top of whichever page it comes on. */
export const redBoard = (t: Town, car: string) => html`<section class="redboard" role="alert">${img("tiro-stop", "tiro")}<div><h2>Emergency stop</h2><p class="signal">${t.signal}</p><p>Press nothing, here or anywhere else. Go back to the car, and I'll say when to carry on.</p><p><a class="button" href="${car}">Back to the car</a></p></div></section>`;
