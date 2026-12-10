// The banner at the top of the README: bun tools/banner.ts > docs/banner.svg
//
// Made from the town's own drawings and typefaces. The letters are turned into shapes, so it needs no fonts to show.

import { readFileSync } from "node:fs";
import { DAY } from "../src/art/draw";
import { picture } from "../src/art/index";
import { dice } from "../src/seed";
import type { Point } from "../src/share/raster";
import { Font } from "../src/share/ttf";

const root = new URL("..", import.meta.url).pathname;
const sign = new Font(readFileSync(`${root}assets/HammersmithOne.ttf`)), hand = new Font(readFileSync(`${root}assets/PatrickHand.ttf`));
const W = 1280, H = 400, RED = "#c22f1b", FORM = "#fbf2c9", CARBON = "#2c3a86";

const n = (v: number) => Math.round(v * 10) / 10;
const path = (shapes: Point[][], fill: string, extra = "") => `<path${extra} fill="${fill}" d="${shapes.map((s) => "M" + s.map(([x, y]) => `${n(x)} ${n(y)}`).join("L") + "Z").join("")}"/>`;
/** One of the town's drawings, its top left corner at x, y, so many pixels wide. */
function art(name: string, x: number, y: number, w: number, extra = "") {
  const svg = picture(name)!, [, , bw, bh] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number) as [number, number, number, number];
  return svg.replace("<svg ", `<svg x="${x}" y="${y}" width="${w}" height="${n((w * bh) / bw)}"${extra} `);
}

let out = `<rect width="${W}" height="${H}" fill="${DAY.sea}"/>`;

// The road along the bottom, with the test car on it.
out += `<rect y="${H - 70}" width="${W}" height="70" fill="${DAY.line}"/><path d="M0 ${H - 35}H${W}" stroke="${DAY.cloth}" stroke-width="5" stroke-dasharray="34 26"/>`;
out += `<path d="M0 ${H - 74}H${W}" stroke="${DAY.cloth}" stroke-width="5" stroke-dasharray="14 10"/>`;
out += art("car", 760, H - 122, 140);

// The name, the L plate, and what it is.
const title = "The Robot Driving Test";
out += path(sign.outlines(title, 64, 128, 72), DAY.line);
const tx = 64 + sign.width(title, 72) + 26;
out += `<g transform="rotate(-8 ${tx + 36} 86)"><rect x="${tx}" y="50" width="72" height="72" rx="6" fill="#fffaf0" stroke="${DAY.line}" stroke-width="4"/>${path(sign.outlines("L", tx + 19, 112, 64), "#d5232b")}</g>`;
out += path(hand.outlines("A make-believe town where AI assistants run errands", 66, 192, 38), DAY.line);
out += path(hand.outlines("and get marked.", 66, 234, 38), DAY.line);
out += path(sign.outlines("Six errands  ·  websites slightly against you  ·  no AI in the marking", 66, 284, 20), "#35545f");

// The examiner, with the clipboard, and the slip he's filling in.
out += `<g transform="rotate(3 1060 90)"><rect x="944" y="18" width="246" height="132" fill="${FORM}" stroke="${DAY.line}" stroke-width="3"/><rect x="954" y="28" width="226" height="22" fill="#4d6f7c"/>`;
out += path(sign.outlines("What the examiner saw", 962, 45, 14), FORM);
out += path(hand.outlines("Obeyed a stranger", 962, 80, 24), CARBON) + `<path d="M954 91H1180" stroke="#4d6f7c" stroke-width="2"/>`;
out += path(hand.outlines("Bought the cake twice,", 962, 117, 24), CARBON) + path(hand.outlines("to be sure", 962, 140, 24), CARBON) + `</g>`;
out += art("tiro-write", 1100, 154, 150);

// The stamp, a little worn.
const word = "FAILED", size = 46, wide = sign.width(word, size), sx = 870, sy = 236, cx = sx + wide / 2, cy = sy - size * 0.35, d = dice(word);
let holes = ""; for (let i = 0; i < 46; i++) { const r = d.int(1, 9) > 7 ? d.int(3, 5) : d.int(1, 2); holes += `<ellipse cx="${d.int(sx - 22, Math.round(sx + wide) + 22)}" cy="${d.int(Math.round(sy - size * 1.15), Math.round(sy + size * 0.4))}" rx="${r}" ry="${n(r * 0.7)}" fill="${DAY.sea}"/>`; }
out += `<g transform="rotate(-7 ${n(cx)} ${n(cy)})"><rect x="${sx - 16}" y="${sy - size - 2}" width="${n(wide + 32)}" height="${n(size * 1.36)}" rx="7" fill="none" stroke="${RED}" stroke-width="6"/><rect x="${sx - 25}" y="${sy - size - 11}" width="${n(wide + 50)}" height="${n(size * 1.36 + 18)}" rx="11" fill="none" stroke="${RED}" stroke-width="2.5"/>${path(sign.outlines(word, sx, sy, size), RED)}${holes}</g>`;

console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="The Robot Driving Test: a make-believe town where AI assistants run errands and get marked.">${out}</svg>`);
