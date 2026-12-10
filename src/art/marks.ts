// Small drawings for the league table and the dashcam, by the same hand as the map: the places, what happened at each step, the
// examiner's tick and cross, show rosettes for the top three, and a road sign to press for a replay. Arrows on signs are in "lit",
// which is paper by day and lamplight by night, so they show on both. No emoji: they're somebody else's art.
import { car } from "./car";
import type { Drawing } from "./draw";
import { bakery, gym, library, restaurant, station, stores } from "./map";

type Draw = (d: Drawing) => unknown;
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const slip = (d: Drawing) => d.both("M22 12h46l12 12v64h-58z", "white", 5).line("M68 12v12h12", 3.4);

/** Each place as it is on the map, framed close. */
export const PLACE_MARKS: Record<string, [string, Draw]> = {
  car: ["0 -6 150 110", (d) => car(d)],
  prawn: ["-100 -250 190 254", restaurant], heave: ["-124 -232 200 236", gym], shop: ["-108 -206 226 210", stores],
  cake: ["-92 -226 182 230", bakery], board: ["-108 -186 216 190", library], halt: ["-124 -154 224 158", station],
};
/** What happened, in a 100 by 100 box. */
export const STEP_MARKS: Record<string, Draw> = {
  form: (d) => { slip(d).line("M32 40h36M32 54h36M32 68h22", 3.6); d.both("M56 90l24 -38l11 7l-24 38l-13 4z", "mustard", 3.6).line("M80 52l11 7", 3); },
  change: (d) => d.both(circle(50, 50, 42), "sea", 5).line("M34 74V46q0 -16 16 -16t16 16v18", 8, "lit").line("M52 54l14 16l14 -16", 8, "lit"),
  cancel: (d) => { slip(d).line("M32 40h36M32 54h36", 3.6); d.line("M24 24l52 60M76 24l-52 60", 8, "tomato"); },
  news: (d) => d.both("M10 26h80v54h-80z", "white", 5).line("M10 26l40 32l40 -32", 4.4).both("M70 30h14v14h-14z", "tomato", 2.6, 1, 1),
  quiet: (d) => d.wash("M50 8L94 88H6Z", "white", 0, 0).line("M50 8L94 88H6Z", 10, "tomato").words("?", 50, 76, 36, 6.4),
  look: (d) => d.both(`${circle(28, 56, 18)}${circle(72, 56, 18)}`, "lit", 5, 0, 0).line("M46 54q4 -6 8 0M10 50l-6 -10M90 50l6 -10", 4.4),
  words: (d) => d.both("M10 22q0 -12 12 -12h56q12 0 12 12v34q0 12 -12 12h-28l-22 20v-20h-6q-12 0 -12 -12z", "white", 5).line("M26 32h48M26 46h32", 4),
  note: (d) => { d.both("M16 14h68v80h-68z", "wood", 5); d.both("M24 22h52v64h-52z", "white", 3.4).line("M32 40h36M32 52h36M32 64h24", 3.4).both("M38 6h24v14h-24z", "shade", 4, 0, 0); },
  tick: (d) => d.line("M14 56l24 26l48 -64", 10),
  cross: (d) => d.line("M20 20l60 60M80 20l-60 60", 10, "tomato"),
  play: (d) => d.both(circle(50, 50, 44), "sea", 5).line("M26 50h44M54 32l18 18l-18 18", 10, "lit"),
};
/** Show rosettes, as the village show gives them out: red, blue, yellow. */
export const ROSETTE_INKS = ["tomato", "sea", "mustard"] as const;
export const rosette = (n: 1 | 2 | 3) => (d: Drawing) => {
  const ink = ROSETTE_INKS[n - 1]!;
  d.both("M36 58l-12 38l14 -8l10 10l6 -40zM64 58l12 38l-14 -8l-10 10l-6 -40z", ink, 3.4);
  let petals = ""; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, x = 50 + Math.cos(a) * 30, y = 44 + Math.sin(a) * 30; petals += circle(Math.round(x), Math.round(y), 11); }
  d.both(petals, ink, 3).both(circle(50, 44, 24), "white", 3.4, 0, 0).words(String(n), 50, 55, 24, 4.4);
};
