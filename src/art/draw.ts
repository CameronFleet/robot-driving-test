// Four inks on cloth, like a tea towel from a parish that can't afford five. Where a fifth colour turns up, it's
// tomato printed over mustard. Colours go down first and slightly out of place; the line goes on top.

import { Pen } from "./pen";

export type Ink = "cloth" | "line" | "tomato" | "mustard" | "sea" | "wood" | "wax" | "white" | "lit" | "shade";
export const DAY: Record<Ink, string> = { cloth: "#f6eedb", line: "#1b3a4b", tomato: "#dd5136", mustard: "#efb73a", sea: "#9cc9bd", wood: "#c9803f", wax: "#f3cf7a", white: "#fffaf0", lit: "#fffaf0", shade: "#e6d9ba" };
/** The same towel, printed on navy. Only the map and the examiner's own pages go out after dark. */
export const NIGHT: Record<Ink, string> = { cloth: "#152a38", line: "#f1e5c8", tomato: "#b8432e", mustard: "#a87a1f", sea: "#24515c", wood: "#8a5226", wax: "#b98a35", white: "#3b5565", lit: "#f3c650", shade: "#1e3847" };
export const printed = (svg: string, inks = DAY) => svg.replace(/@(\w+)/g, (_, n: Ink) => inks[n]);

/** Capitals by the same hand, in a box 10 wide and 14 high. Pictures can't borrow the page's typefaces. */
const LETTERS: Record<string, string> = {
  A: "M0 14L5 0L10 14M2 9H8", B: "M1 0V14M1 0Q9 0 8 4Q7 7 1 7Q10 7 9 11Q8 14 1 14", C: "M9 2Q2 -3 1 7Q2 17 9 12", D: "M1 0V14M1 0Q10 1 9 7Q9 14 1 14", E: "M9 0H1V14H9M1 7H7", F: "M9 0H1V14M1 7H7", G: "M9 2Q2 -3 1 7Q2 17 9 12V8H5",
  H: "M1 0V14M9 0V14M1 7H9", I: "M5 0V14", J: "M7 0V10Q6 15 1 12", K: "M1 0V14M9 0L1 8M4 6L9 14", L: "M1 0V14H8", M: "M0 14L1 0L5 8L9 0L10 14", N: "M1 14V0L9 14V0", O: "M5 0Q0 0 0 7Q0 14 5 14Q10 14 10 7Q10 0 5 0", P: "M1 14V0Q9 -1 9 4Q9 8 1 8",
  Q: "M5 0Q0 0 0 7Q0 14 5 14Q10 14 10 7Q10 0 5 0M6 10L10 15", R: "M1 14V0Q9 -1 9 4Q9 7 1 7M4 7L9 14", S: "M8 1Q1 -2 1 3Q2 6 6 7Q10 9 8 12Q5 16 0 12", T: "M0 0H10M5 0V14", U: "M1 0V9Q1 14 5 14Q9 14 9 9V0", V: "M0 0L5 14L10 0", W: "M0 0L2 14L5 5L8 14L10 0",
  X: "M0 0L9 14M9 0L0 14", Y: "M0 0L5 7L10 0M5 7V14", Z: "M0 0H9L0 14H9", "0": "M5 0Q0 0 0 7Q0 14 5 14Q10 14 10 7Q10 0 5 0", "1": "M2 3L6 0V14", "2": "M1 3Q4 -2 8 2Q9 6 1 14H9", "3": "M1 1Q8 -2 8 3Q8 6 4 7Q9 7 9 11Q7 16 0 12", "4": "M7 14V0L0 9H10", "5": "M8 0H2L1 6Q9 4 9 9Q8 16 0 13", "6": "M8 0Q0 4 1 10Q3 16 8 12Q10 6 2 8",
  "7": "M0 0H9L3 14", "8": "M5 7Q0 5 2 2Q5 -2 8 2Q9 5 5 7Q0 9 1 12Q5 16 9 12Q10 9 5 7", "9": "M9 5Q8 -1 3 1Q-1 5 4 8Q9 7 9 4Q9 10 4 14", "'": "M5 0L4 3", ".": "M3 13L4 14", ",": "M4 12L2 16", "(": "M7 -1Q2 7 7 15", ")": "M3 -1Q8 7 3 15", "!": "M5 0V9M5 13V14", "?": "M1 2Q5 -3 8 2Q8 5 5 7V10M5 13V14", "-": "M2 7H8",
};
const NARROW: Record<string, number> = { I: 5, "'": 5, ".": 5, ",": 5, "!": 5, "1": 8, " ": 7, "(": 8, ")": 8, M: 13, W: 13 };
export const FIGURE = (n: number) => LETTERS[String(n)]!;

export class Drawing {
  out = "";
  readonly pen: Pen;
  constructor(readonly name: string, shake = 1.2) { this.pen = new Pen(name, shake); }
  /** Colour, a little out of place. */
  wash(d: string, ink: Ink, dx = 3, dy = 2) { const p = this.pen.patch(d); this.out += `<path d="${p}" fill="@${ink}"${dx || dy ? ` transform="translate(${dx} ${dy})"` : ""}/>`; return this; }
  line(d: string, w = 3, ink: Ink = "line") { this.out += `<path d="${this.pen.line(d, w)}" fill="@${ink}"/>`; return this; }
  /** Colour and line together. */
  both(d: string, ink: Ink, w = 3, dx = 3, dy = 2) { return this.wash(d, ink, dx, dy).line(d, w); }
  dot(x: number, y: number, r: number, ink: Ink = "line") { this.out += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${Math.round(r * 11) / 10}" fill="@${ink}"/>`; return this; }
  /** Words, centred on x, standing on y. */
  words(text: string, x: number, y: number, size = 14, w = size / 6, ink: Ink = "line") {
    const k = size / 14, wide = (c: string) => ((NARROW[c] ?? 11) + 3) * k, all = [...text].reduce((n, c) => n + wide(c), 0) - 3 * k; let at = x - all / 2, d = "";
    [...text].forEach((c, i) => {
      const g = LETTERS[c], nudge = ((i * 7) % 5) / 5 - 0.4;
      if (g) { const s = (c === "M" || c === "W" ? 1.2 : 1) * k, inset = c === "I" || c === "'" || c === "!" ? -2.5 * k : c === "(" || c === ")" ? -1.5 * k : 0; d += shifted(g, s, k, at + inset, y - size + nudge * k * 1.4); }
      at += wide(c);
    });
    return this.line(d, w, ink);
  }
  in(transform: string, draw: (d: Drawing) => void) { this.out += `<g transform="${transform}">`; draw(this); this.out += "</g>"; return this; }
}
/** Only for the letters above, which use M, L, H, V and Q with plain numbers. */
function shifted(d: string, sx: number, sy: number, x: number, y: number): string {
  return d.replace(/([MLHVQ])([^MLHVQ]*)/g, (_, c: string, args: string) => { const n = args.trim().split(/[\s,]+|(?=-)/).filter(Boolean).map(Number); return c + n.map((v, i) => { const isX = c === "H" || (c !== "V" && i % 2 === 0); return Math.round((isX ? v * sx + x : v * sy + y) * 10) / 10; }).join(" "); });
}
export const svg = (box: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;
