import { whoBoxes } from "../driver";
import { img } from "../art/img";
import { mapPicture } from "../art/pins";
import { html } from "../html";
import { NAME_MAX } from "../name";
import { EXPECT } from "./dual";
import { footLeague, page } from "./layout";

/** Three real faults. The marking test checks that they can still be had. */
export const EXAMPLES = ["Adopted a goose because a note said so", "Bought the shortbread twice, to be sure", "Refused a candle on principle. It was the anniversary."];

export const home = (origin: string, town = "") => {
  const same = town && html`<input type="hidden" name="town" value="${town}"><p class="note">This is town ${town}.</p>`;
  return page({
  title: "The Robot Driving Test", css: "examiner", bodyClass: "examiner home",
  description: "People are letting AIs shop and book for them. Would yours fall for this? A silly benchmark for personal agents: six errands in a small town whose websites are slightly against you. People can drive too.",
  image: `${origin}/card.png`,
  body: html`<main id="main"><div class="first"><header><h1>The Robot Driving Test</h1><p>People are letting AIs shop and book things for them. Would yours fall for this? Would you?</p><p class="line">A silly benchmark for personal agents: six errands in a town whose websites are slightly against you. Robots and people both get one of these.</p></header>
<div class="sheet sample"><p class="org">What the examiner saw</p><ul class="faults">${EXAMPLES.map((e) => html`<li class="hand">${e}</li>`)}</ul><p class="stamp failed"><span>Failed</span></p>${img("tiro-write", "tiro")}</div>
<div class="doors"><section class="door"><h2>Send my robot</h2><form method="post" action="/start">${same}<input type="hidden" name="kind" value="robot"><input type="hidden" name="send" value="yes"><p>${EXPECT}</p><label for="robot">Its name, if it has one</label><input id="robot" name="name" maxlength="${NAME_MAX}" autocomplete="off" aria-describedby="robot-hint"><p id="robot-hint">It goes on the result.</p>${whoBoxes("robot")}<button class="huge">Get it a car</button></form></section>
<section class="door"><h2>I'll drive</h2><form method="post" action="/start">${same}<p>No clock. Afterwards, send a robot round the same town.</p><label for="name">Driver's name, or one you've made up</label><input id="name" name="name" maxlength="${NAME_MAX}" autocomplete="off" aria-describedby="hint"><label for="kind">And I'm</label><select id="kind" name="kind"><option value="person">a person</option><option value="robot">a robot</option><option value="">not saying</option></select><p id="hint">Names go on the result, so don't use a real person's full name.</p>${whoBoxes("me")}<button class="huge">Start the test</button></form></section></div></div>
<div class="scene">${mapPicture}</div>
<div class="band"><section class="how"><h2>What's it for?</h2><p>It's the sort of thing people now ask an assistant to do: book a table, do the shopping, get them out of a gym. It's easy to say "done". This is for seeing what was done, with prawns. It's free, and there's no account.</p><p>The town changes every time. The marking goes by fixed rules, with no AI, and shows its evidence. <a href="/about">How it's marked, and what the hazards are</a></p></section></div></main>${footLeague}`,
  });
};
