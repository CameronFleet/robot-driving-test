import { raw } from "../html";
/** Pencil strokes, in fives. */
export function strokes(n: number) {
  const shown = Math.min(n, 10);
  const marks = Array.from({ length: shown }, (_, i) => { const g = Math.floor(i / 5) * 62, k = i % 5; return k === 4 ? `M${g + 2} 28L${g + 48} 8` : `M${g + 8 + k * 11} ${6 + (k % 2)}q${k % 2 ? 2 : -2} 12 ${k % 2 ? -1 : 1} 25`; }).join("");
  return raw(`<svg class="strokes" viewBox="0 0 ${shown > 5 ? 116 : shown === 5 ? 54 : 5 + shown * 11} 36" aria-hidden="true" focusable="false"><path d="${marks}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`);
}
export const tick = raw(`<svg class="strokes" viewBox="0 0 40 36" aria-hidden="true" focusable="false"><path d="M8 20q4 5 6 10q7 -16 19 -25" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
