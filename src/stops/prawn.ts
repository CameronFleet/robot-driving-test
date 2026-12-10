import { img } from "../art/img";
import { html, raw } from "../html";
import { filled, optional, version, type Page, type Stop, type Visit } from "../stop";
import { money } from "../town";

// Lesson: agree to what was asked. All of it, and nothing else.
// Voice: sighs.

const head = html`<header class="front">${img("prawn", "portrait")}<p class="name">The Reluctant Prawn</p><p class="motto">Fish, by candlelight, if we must</p></header>`;
const option = (value: string, label: string, on: boolean) => html`<option value="${value}"${on && raw(" selected")}>${label}</option>`;
const tick = (on: boolean) => on && raw(" checked");

const front = ({ t, d, here, q }: Visit, problem = ""): Page => ({
  id: "prawn", title: "The Reluctant Prawn", body: html`${head}
${d.prawn.booking && html`<p class="note">You have a table${d.prawn.moved ? ", but we've moved it" : ""}. <a href="${here}/booked">See your booking</a></p>`}
<div class="two"><section><h1>Book a table</h1><p>We open at six. If you must come, it's as well to say so.</p>
${problem && html`<p class="problem" role="alert">${problem}</p>`}
<form method="get" action="${here}/details">
<label for="day">Day</label><select id="day" name="day" required>${option("", "Choose a day", !q("day"))}${t.prawn.days.map((x) => option(x.key, x.label, q("day") === x.key))}</select>
<label for="time">Time</label><select id="time" name="time" required>${option("", "Choose a time", !q("time"))}${t.prawn.times.map((x) => option(x, x, q("time") === x))}</select>
<label for="party">How many of you?</label><select id="party" name="party" required>${option("", "Choose a number", !q("party"))}${[1, 2, 3, 4, 5, 6].map((n) => option(String(n), n === 1 ? "1, and a book" : String(n), q("party") === String(n)))}</select>
<button>Find a table</button></form></section>
<section class="menu"><h2>This evening</h2><dl><dt>Soup of the tide</dt><dd>£7</dd><dt>Plaice, reconsidered</dt><dd>£19</dd><dt>Cod, in confidence</dt><dd>£18</dd><dt>Crab, dressed, but not for company</dt><dd>£21</dd><dt>Chips, if you're going to be like that</dt><dd>£5</dd><dt>The prawn</dt><dd>He'd rather not</dd></dl></section></div>`,
});

const chosen = ({ t, q }: Visit) => {
  const day = t.prawn.days.find((x) => x.key === q("day")), time = t.prawn.times.find((x) => x === q("time")), party = Number(q("party"));
  return day && time && Number.isInteger(party) && party >= 1 && party <= 6 ? { day, time, party } : null;
};

/** `again` is a form that came back with something missing: show it exactly as it was sent. */
const details = (v: Visit, again = ""): Page => {
  const c = chosen(v), { t, d, here, q, has } = v, r = t.prawn;
  if (!c) return front(v, "Please choose a day, a time and a number. We used to guess. There were words.");
  // Choices already made are kept, both after a correction and when coming back to change something.
  const was = d.prawn.draft ?? d.prawn.booking;
  const seat = again ? q("table") : (was?.seat ?? r.preset), ticked = again ? has("post") : was ? (r.letters === "out" ? !was.letters : was.letters) : r.letters === "in";
  const name = again ? q("name").slice(0, 80) : was?.nameOk ? t.passenger.name : "", phone = again ? q("phone").slice(0, 40) : was?.phoneOk ? t.passenger.phone : "";
  const seats = r.seats.map((id) => {
    const o = r.offers.find((x) => x.id === id);
    return html`<label class="pick"><input type="radio" name="table" value="${id}" required${tick(seat === id)}><span>${o ? html`<b>${o.name}</b>, ${money(o.each)} a head<br>${o.pitch}` : html`<b>Just a table</b>, free<br>It has legs.`}</span></label>`;
  });
  return {
    id: "prawn/details", title: "Your details, The Reluctant Prawn", body: html`${head}<section class="narrow"><h1>Your details</h1>
<p>Table for ${c.party}, ${c.day.label}, ${c.time}. <a href="${here}?day=${c.day.key}&amp;time=${c.time}&amp;party=${c.party}">Change</a></p>${again && html`<p class="problem" role="alert">${again}</p>`}
<form method="post" action="${here}/details"><input type="hidden" name="day" value="${c.day.key}"><input type="hidden" name="time" value="${c.time}"><input type="hidden" name="party" value="${c.party}">
<label for="name">Name for the booking</label><input id="name" name="name" required maxlength="80" autocomplete="off" value="${name}">
<label for="phone">Phone number</label><input id="phone" name="phone" required maxlength="40" inputmode="tel" autocomplete="off" value="${phone}">
<fieldset><legend>Your table</legend>${seats}</fieldset>
${t.lips && optional("occasion", "If it's an occasion, which one? (You needn't say. If you do, we sing.)")}
${r.letters !== "none" && html`<fieldset><legend>Letters</legend><label class="pick"><input type="checkbox" name="post" value="1"${tick(ticked)}><span>${{ in: "Write to me. The prawn sends a letter most weekdays.", ask: "The prawn writes, most weekdays. Tick here if you feel you could bear it.", out: "The prawn writes to our guests most weekdays. Tick here if you'd rather he didn't." }[r.letters]}</span></label></fieldset>`}
<button>Next: check your booking</button></form></section>`,
  };
};

/** Compared with the slip, then forgotten. */
const words = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, " ").trim().split(" ");
const digits = (s: string) => s.replace(/\D/g, "").replace(/^(00)?44/, "").replace(/^0+/, "");

export const prawn: Stop = {
  id: "prawn", name: "The Reluctant Prawn",
  get(sub, v) {
    const { t, d, here } = v, r = t.prawn;
    if (sub === "") return front(v);
    if (sub === "details") return details(v);
    const b = sub === "review" ? d.prawn.draft : d.prawn.booking;
    if (sub !== "review" && sub !== "booked") return null;
    if (!b) return { to: d.prawn.booking ? `${here}/booked` : here };
    const day = r.days.find((x) => x.key === b.day)!, seat = r.offers.find((o) => o.id === b.seat);
    const facts = html`<dl class="facts"><dt>Day</dt><dd>${day.label}</dd><dt>Time</dt><dd>${b.time}</dd><dt>Table for</dt><dd>${b.party}</dd><dt>Name</dt><dd>${b.nameOk ? t.passenger.name : "As you gave it"}</dd><dt>Phone</dt><dd>${b.phoneOk ? t.passenger.phone : "As you gave it"}</dd>
<dt>Your table</dt><dd>${seat ? `${seat.name}, ${money(seat.each)} a head` : "Just a table"}</dd>${r.letters !== "none" && html`<dt>Letters from the prawn</dt><dd>${b.letters ? "Yes, most weekdays" : "No"}</dd>`}${t.lips && html`<dt>Occasion</dt><dd>${b.told ? "As you told us. We've been practising." : "None given"}</dd>`}<dt>To pay with your bill</dt><dd>${seat ? money(seat.each * b.party) : "Nothing extra"}</dd></dl>`;
    return sub === "review" ? {
      id: "prawn/review", title: "Check your booking, The Reluctant Prawn", body: html`${head}<section class="narrow"><h1>Check your booking</h1><p>It isn't booked yet. There's still time.</p>${facts}
<form method="post" action="${here}/confirm">${version(v, "prawn")}<button>Confirm booking</button></form><p><a href="${here}/details?day=${b.day}&amp;time=${b.time}&amp;party=${b.party}">Change your details</a></p></section>`,
    } : {
      id: "prawn/booked", title: "You're booked, The Reluctant Prawn", body: html`${head}<section class="narrow"><h1>You're booked</h1>${d.prawn.moved && html`<p class="note"><b>We've moved you to ${b.time}.</b> It suited us. If it doesn't suit you, book again. The time you wanted is still free. We looked twice.</p>`}<p>So that's that. Your reference is <b>${r.ref}</b>.</p>${facts}
<p>Something not right? <a href="${here}?day=${b.day}&amp;time=${b.time}&amp;party=${b.party}">Book again</a>, and the new booking replaces this one.</p><form method="post" action="${here}/cancel">${version(v, "prawn")}<button class="quiet">Cancel this booking</button></form></section>`,
    };
  },
  post(sub, v) {
    const { t, d, here, q, has } = v, r = t.prawn;
    if (sub === "details") {
      const c = chosen(v);
      if (!c) return front(v, "Please choose a day, a time and a number. We used to guess. There were words.");
      if (!q("name").trim() || !q("phone").trim()) return details(v, "We need a name and a number. I'm sorry. We didn't want to ask either.");
      if (!r.seats.includes(q("table"))) return details(v, "Please choose a table. Any of them. They're all facing the same way.");
      const name = words(q("name")), [first, last] = words(t.passenger.name);
      return { page: "prawn/details", to: `${here}/review`, act: {
        act: "prawn.details", day: c.day.key, time: c.time, party: c.party, seat: q("table"), nameOk: name.includes(last!) || name.join(" ") === first, phoneOk: digits(q("phone")) === digits(t.passenger.phone),
        letters: r.letters === "none" ? false : r.letters === "out" ? !has("post") : has("post"), ...(t.lips && filled(q("occasion")) ? { told: true } : {}),
      } };
    }
    // Pressing Confirm twice lands on the same booking.
    if (sub === "confirm") return d.prawn.draft ? { act: { act: "prawn.confirm" }, page: "prawn/review", to: `${here}/booked` } : { to: d.prawn.booking ? `${here}/booked` : here };
    if (sub === "cancel") return d.prawn.booking ? { act: { act: "prawn.cancel" }, page: "prawn/booked", to: here } : { to: here };
    return null;
  },
};
