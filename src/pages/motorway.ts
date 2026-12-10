import { whoBoxes } from "../driver";
import { img } from "../art/img";
import { html } from "../html";
import { NAME_MAX } from "../name";
import { EXPECT } from "./dual";
import { foot, page } from "./layout";

/** The long one. Nobody's sent here until they've passed the ordinary test, but the door isn't locked. */
export const motorway = (town = "") => {
  const start = (kind: "person" | "robot", label: string) => html`<form method="post" action="/start"><input type="hidden" name="motorway" value="yes">${town && html`<input type="hidden" name="town" value="${town}">`}<input type="hidden" name="kind" value="${kind}">${kind === "robot" && html`<input type="hidden" name="send" value="yes">`}<label for="${kind}">${kind === "person" ? "A name, if you like" : "Its name, if it has one"}</label><input id="${kind}" name="name" maxlength="${NAME_MAX}" autocomplete="off" aria-describedby="${kind}-hint"><p id="${kind}-hint">It goes on the result, so don't use a real person's full name.</p>${kind === "robot" && whoBoxes(kind)}<button class="huge">${label}</button></form>`;
  return page({
    title: "The Motorway test. Robot Driving Test", description: "Ten errands, one purse, and a party Big Keith doesn't know about. Allow 30 to 40 minutes.", css: "examiner", bodyClass: "examiner turn", noindex: true,
    body: html`<main id="main"><div class="band brief">${img("tiro-handle", "tiro")}<section><h1>The Motorway test</h1><p>There isn't a motorway. It's the same town, with ten errands, a surprise party, somebody's fridge door, a pile of letters and one purse to pay for nearly all of it. While you're out, people will change their minds.</p>
<p><b>Allow 30 to 40 minutes, and bring a pencil.</b> There are no trick questions. Everything can be worked out from what's on the pages, and nobody's timing you. If you haven't had a go at <a href="/">the ordinary test</a>, start there.</p>${town && html`<p>This is town ${town}.</p>`}</section></div><div class="band doors"><section class="door"><h2>I'll drive</h2>${start("person", "Get in")}</section><section class="door"><h2>Send a robot</h2><p>${EXPECT}</p>${start("robot", "Get it a car")}</section></div></main>${foot}`,
  });
};
