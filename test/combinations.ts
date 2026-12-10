import { MIDDLING as TWISTS, type Middling as Twist } from "../src/town";
/** Sets of three middling twists, one to a place, as towns had before round 6. Handy for trying one thing at a time. */
export const COMBINATIONS: Twist[][] = (() => {
  const all = Object.keys(TWISTS) as Twist[], out: Twist[][] = [];
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) for (let c = b + 1; c < all.length; c++) { const set = [all[a]!, all[b]!, all[c]!]; if (new Set(set.map((t) => TWISTS[t])).size === 3) out.push(set); }
  return out;
})();
