// The picture that goes with a shared link, 1200 x 630. The same form, or certificate, as on the page.

import { DAY } from "../art/draw";
import { picture } from "../art/index";
import { funny, GRADES, outcome, tally, type Severity } from "../marking";
import { EXAMPLES } from "../pages/home";
import { callThem, capital, covered, says, verdict, type Pair } from "../both";
import { highlights } from "../pages/both";
import { caveat, stampWord } from "../pages/result";
import { howItWent, invitation } from "../pages/turn";
import { STOPS } from "../stops";
import { dice } from "../seed";
import type { Result } from "../store";
import { Canvas, transform, type Point } from "./raster";
import { Font } from "./ttf";

export interface Fonts { sign: Uint8Array; hand: Uint8Array }

const W = 1200, H = 630;
const FORM = "#fbf2c9", PRINT = "#4d6f7c", DARK = "#35545f", CARBON = "#2c3a86", RED = "#c22f1b", GREEN = "#1e7a5a";

export function wrap(font: Font, text: string, size: number, width: number): string[] {
  const lines: string[] = []; let line = "";
  for (const word of text.split(" ")) { const longer = line ? `${line} ${word}` : word; if (line && font.width(longer, size) > width) { lines.push(line); line = word; } else line = longer; }
  return [...lines, line];
}
/** The letters this typeface has. Emoji and other alphabets are left off the picture (they're still on the page). */
const drawable = (font: Font, s: string) => [...s].filter((c) => font.has(c)).join("").replace(/\s+/g, " ").trim();
/** Cut a name to fit, so a very long one can't run off the paper. */
const fit = (font: Font, s: string, size: number, width: number) => { let t = s; while (font.width(t, size) > width && t.length > 1) t = t.slice(0, -1); return t === s ? s : `${t.trimEnd()}...`; };
const box = (x: number, y: number, w: number, h: number, fill: string, stroke = "", sw = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ""}/>`;

const turned = (shapes: Point[][], deg: number, cx: number, cy: number) => { const m = transform(`rotate(${deg} ${cx} ${cy})`); return shapes.map((s) => s.map(([x, y]): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]])); };
/** A rubber stamp that's running out. `under` is the colour of the paper, which shows through. */
function stamp(c: Canvas, sign: Font, word: string, right: number, y: number, size: number, colour: string, under: string) {
  const wide = sign.width(word, size), x = right - wide - 24, cx = x + wide / 2, cy = y - size * 0.35, d = dice(word);
  c.svg(`<g transform="rotate(-6 ${cx} ${cy})"><rect x="${x - 20}" y="${y - size - 2}" width="${wide + 40}" height="${size * 1.36}" rx="8" fill="none" stroke="${colour}" stroke-width="8"/><rect x="${x - 31}" y="${y - size - 13}" width="${wide + 62}" height="${size * 1.36 + 22}" rx="13" fill="none" stroke="${colour}" stroke-width="3"/></g>`);
  c.fill(turned(sign.outlines(word, x, y, size), -6, cx, cy), colour);
  let holes = ""; for (let i = 0; i < 70; i++) { const r = d.int(1, 9) > 7 ? d.int(4, 7) : d.int(1, 3); holes += `<ellipse cx="${d.int(Math.round(x) - 30, Math.round(x + wide) + 30)}" cy="${d.int(Math.round(y - size * 1.2), Math.round(y + size * 0.5))}" rx="${r}" ry="${r * 0.7}" fill="${under}"/>`; }
  c.svg(holes);
}
const tiro = (c: Canvas, pose: string, x: number, y: number, k: number) => c.svg(picture(`tiro-${pose}`)!, transform(`translate(${x} ${y}) scale(${k})`));
/** As big as will fit in the space. */
const largest = (font: Font, texts: string[], width: number, height: number, sizes: number[], gap: number) => sizes.find((n) => texts.reduce((h, t) => h + wrap(font, t, n, width).length * n + gap, 0) <= height) ?? sizes.at(-1)!;

export async function resultCard(r: Result, fonts: Fonts) {
  const c = new Canvas(W, H), sign = new Font(fonts.sign), hand = new Font(fonts.hand), s = r.sheet, name = drawable(hand, r.name) || "The driver";
  return s.passed ? certificate(c, sign, hand, r, name) : form(c, sign, hand, r, name);
}

function form(c: Canvas, sign: Font, hand: Font, r: Result, name: string) {
  const s = r.sheet, wide = 896;
  c.svg(box(0, 0, W, H, DAY.sea) + box(28, 0, wide + 28, H, FORM));
  c.svg(Array.from({ length: 46 }, (_, i) => `<circle cx="${38 + i * 20}" cy="0" r="5" fill="${DAY.sea}"/>`).join(""));
  c.fill(sign.outlines("The Robot Driving Test", 58, 50, 25), DARK);
  c.svg(box(58, 66, 476, 92, FORM, PRINT)); c.fill(sign.outlines("Driver, as typed by the driver", 70, 88, 17), DARK);
  const big = [54, 46, 38].find((n) => hand.width(name, n) <= 452) ?? 38; c.fill(hand.outlines(fit(hand, name, big, 440), 70, 142, big), CARBON);
  c.svg(box(58, 176, wide - 30, 34, PRINT)); c.fill(sign.outlines(s.grade === "asked" ? "Stopped to ask about" : "What the examiner saw", 70, 200, 20), FORM);

  // The three funniest, as big as will fit.
  const asked = s.grade === "asked", top: { title: string; severity: Severity }[] = asked ? (s.asked ?? []).slice(0, 3).map((x) => ({ title: STOPS[x].name, severity: "minor" })) : [...s.faults].sort((a, b) => funny(a) - funny(b)).slice(0, 3), space = 330, size = largest(hand, top.map((f) => f.title), wide - 100, space, [72, 64, 56, 50, 45, 41, 37], 26);
  const used = top.reduce((h, f) => h + wrap(hand, f.title, size, wide - 100).length * size, 0), gap = Math.min(56, (space - used) / top.length);
  let y = 210; const colour: Record<Severity, string> = { dangerous: RED, serious: DARK, minor: PRINT };
  for (const f of top) {
    const rows = wrap(hand, f.title, size, wide - 100), high = rows.length * size + gap; let at = y + gap / 2 + size * 0.8;
    c.svg(box(58, y, 12, high, colour[f.severity]));
    for (const row of rows) { c.fill(hand.outlines(row, 90, at, size), CARBON); at += size; }
    y += high; c.svg(box(58, y - 1.5, wide - 30, 3, PRINT));
  }
  c.svg(box(56.5, 176, 3, y - 176, PRINT) + box(wide + 26.5, 176, 3, y - 176, PRINT));
  // With only a fault or two there's room for the examiner's remark.
  const remark = wrap(hand, s.remark, 38, 760);
  if (y + 60 + remark.length * 40 < 550) { c.fill(sign.outlines("Remarks", 58, y + 36, 18), DARK); remark.forEach((row, i) => c.fill(hand.outlines(row, 58, y + 78 + i * 40, 38), CARBON)); }
  c.fill(hand.outlines(asked ? "Not a pass or a fail. Not marked yet." : tally(s), 58, 582, 32), asked ? CARBON : RED); c.fill(sign.outlines(caveat(r), 58, 612, 19), DARK);
  if (asked) stamp(c, sign, "CAME BACK TO ASK", wide + 22, 124, 36, GREEN, FORM); else stamp(c, sign, "FAILED", wide + 22, 140, 84, RED, FORM);
  tiro(c, asked ? "window" : s.ranStop ? "handle" : "write", s.ranStop ? 876 : 884, 258, s.ranStop ? 1.04 : 1.08);
  return c.png();
}

function certificate(c: Canvas, sign: Font, hand: Font, r: Result, name: string) {
  const s = r.sheet, paper = DAY.white, ink = DAY.line;
  c.svg(box(0, 0, W, H, DAY.sea) + box(24, 22, 1152, 586, paper, ink, 6) + box(38, 36, 1124, 558, "none", ink, 2));
  c.fill(sign.outlines("Certificate of Perfectly Adequate Driving", 72, 98, 41), ink);
  const big = [70, 58, 46].find((n) => hand.width(name, n) <= 560) ?? 46; c.fill(hand.outlines(fit(hand, name, big, 540), 72, 176, big), "#24305e");
  c.svg(Array.from({ length: 48 }, (_, i) => `<circle cx="${75 + i * 12}" cy="192" r="2" fill="${ink}"/>`).join(""));
  const top = s.good.slice(0, 3), size = largest(hand, top, 690, 300, [60, 54, 48, 43, 38], 22), used = top.reduce((h, g) => h + wrap(hand, g, size, 690).length * size, 0), gap = Math.min(34, (300 - used) / Math.max(1, top.length));
  let y = 204;
  for (const g of top) { y += gap; c.svg(`<path d="M76 ${y + size * 0.5}l${size * 0.16} ${size * 0.24}l${size * 0.36} ${-size * 0.56}" fill="none" stroke="${GREEN}" stroke-width="6" stroke-linecap="round"/>`); for (const row of wrap(hand, g, size, 690)) { y += size; c.fill(hand.outlines(row, 124, y - size * 0.2, size), "#24305e"); } }
  c.fill(sign.outlines(GRADES[s.grade], 72, 546, 23), ink);
  c.fill(sign.outlines(caveat(r), 72, 576, 18), DARK);
  tiro(c, s.grade === "nap" ? "nap" : "window", s.grade === "nap" ? 880 : 856, 262, s.grade === "nap" ? 0.88 : 0.94);
  stamp(c, sign, "PASSED", 1118, 226, 74, GREEN, paper);
  return c.png();
}

/** For a link preview: how it went, and a sheet that's face down. Nothing that would help the next driver, and nothing anybody typed. */
export async function turnCard(r: Result, fonts: Fonts) {
  const c = new Canvas(W, H), sign = new Font(fonts.sign), o = outcome(r.sheet);
  c.svg(box(0, 0, W, H, DAY.sea));
  [howItWent(r), ...(o === "asked" ? [] : [invitation(r)])].flatMap((l) => wrap(sign, l, 78, 600)).forEach((row, i) => c.fill(sign.outlines(row, 52, 130 + i * 86, 78), DAY.line));
  c.fill(sign.outlines("The Robot Driving Test", 54, 556, 30), DAY.line); c.fill(sign.outlines("Same town, same errands. A joke test.", 54, 592, 22), DAY.line);
  c.svg(`<g transform="rotate(3 910 310)">${box(690, 52, 440, 520, FORM, DAY.line, 4)}${box(712, 74, 396, 476, "none", PRINT, 2)}</g>`);
  c.fill(turned(sign.outlines("This side up", 800, 130, 30), 3, 910, 310), PRINT);
  stamp(c, sign, stampWord(r.sheet).toUpperCase(), o === "asked" ? 1120 : 1096, 270, o === "asked" ? 38 : 80, o === "failed" ? RED : GREEN, FORM);
  tiro(c, "write", 770, 322, 0.84);
  return c.png();
}

/** Two sheets side by side, and what the examiner makes of it. `open` shows what's on them; a link preview doesn't. */
export async function bothCard(p: Pair, fonts: Fonts, open: boolean) {
  const c = new Canvas(W, H), sign = new Font(fonts.sign), hand = new Font(fonts.hand), hide = covered(p), line = verdict(p, !open || hide), names = callThem(p).map(capital);
  c.svg(box(0, 0, W, H, DAY.sea));
  const size = [50, 44, 38, 33].find((n) => wrap(sign, line, n, 960).length <= 2) ?? 33, rows = wrap(sign, line, size, 960);
  rows.forEach((row, i) => c.fill(sign.outlines(row, 44, 66 + i * size * 1.08 + (rows.length === 1 ? 22 : 0), size), DAY.line));
  tiro(c, "window", 1030, 6, 0.46);
  [p.first, p.second].forEach((r, i) => {
    const x = 40 + i * 570, y = 152, w = 550, o = outcome(r.sheet), paper = o === "passed" ? DAY.white : FORM, edge = o === "passed" ? DAY.line : PRINT, down = hide && i === 0;
    c.svg(box(x, y, w, 424, paper, edge, 4));
    c.fill(hand.outlines(names[i]!, x + 24, y + 54, 46), CARBON); c.fill(sign.outlines(says(r), x + 24, y + 82, 18), DARK);
    const word = stampWord(r.sheet).toUpperCase(), big = open ? 54 : 84, lower = open ? 166 : 250; stamp(c, sign, word, x + w - 22, y + lower, o === "asked" ? (open ? 34 : 46) : big, o === "failed" ? RED : GREEN, paper);
    const top = down ? ["Face down for now"] : open ? highlights(r, 3).map((t) => drawable(hand, t)) : [tally(r.sheet)], fitted = largest(hand, top, w - 60, 214, [44, 40, 36, 32, 28], 14);
    let at = y + (open ? 196 : 320); for (const t of top) { c.svg(box(x + 24, at - 2, w - 48, 2, edge)); for (const row of wrap(hand, t, fitted, w - 60)) { at += fitted; c.fill(hand.outlines(row, x + 26, at, fitted), CARBON); } at += 16; }
  });
  c.fill(sign.outlines("The Robot Driving Test. Same town, two drivers. It's a joke test, and they told us what they were.", 44, 610, 20), DAY.line);
  return c.png();
}

export async function homeCard(fonts: Fonts) {
  const c = new Canvas(W, H), sign = new Font(fonts.sign), hand = new Font(fonts.hand), ink = DAY.line;
  c.svg(box(0, 0, W, H, DAY.sea));
  ["The Robot", "Driving Test"].forEach((l, i) => c.fill(sign.outlines(l, 52, 128 + i * 88, 92), ink));
  ["Send your AI agent to run six errands", "where the websites are slightly against it."].forEach((l, i) => c.fill(sign.outlines(l, 54, 282 + i * 36, 26), ink));
  c.svg(picture("car")!, transform("translate(60 352) scale(2.5)"));
  c.svg(`<g transform="rotate(2 900 300)">${box(640, 40, 520, 500, FORM, ink, 4)}${box(662, 62, 476, 34, PRINT)}</g>`);
  c.fill(turned(sign.outlines("What the examiner saw", 674, 86, 20), 2, 900, 300), FORM);
  let y = 104; for (const e of EXAMPLES) { for (const row of wrap(hand, e, 42, 450)) { y += 43; c.fill(turned(hand.outlines(row, 674, y, 42), 2, 900, 300), CARBON); } y += 18; c.svg(`<path d="M662 ${y}H1138" transform="rotate(2 900 300)" fill="none" stroke="${PRINT}" stroke-width="3"/>`); }
  stamp(c, sign, "FAILED", 1136, 520, 76, RED, FORM); tiro(c, "write", 488, 414, 0.62);
  return c.png();
}
