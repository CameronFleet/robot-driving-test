// What moves on the map: numbered places, the car, and Flash, who has made a little progress since last time.
import { artAt } from "./img";
import type { Drive } from "../drive";
import { html, raw, type Html } from "../html";
import type { StopId } from "../town";
import { CAR_AT, FLASH, PIN_AT, MAP_SIZE, FIGURES } from "./map";

export interface Pin { stop: StopId; n: number; href: string; name: string; been: boolean }
export const mapPicture = html`<picture><source srcset="${artAt("map-small-night")}" media="(max-width: 699px) and (prefers-color-scheme: dark)"><source srcset="${artAt("map-small")}" media="(max-width: 699px)"><source srcset="${artAt("map-night")}" media="(prefers-color-scheme: dark)"><img src="${artAt("map")}" alt="" class="town"></picture>`;
export function mapWith(pins: Pin[], d: Drive): Html {
  const [w, h] = MAP_SIZE, [cx, cy, flip] = CAR_AT[d.last ?? "start"], [fx, fy] = FLASH(d.inCar);
  return html`<div class="map">${mapPicture}<svg viewBox="0 0 ${w} ${h}" role="group" aria-label="Map of Little Stalling"><image href="${artAt("flash")}" x="${fx}" y="${fy}" width="50" height="33"/><image href="${artAt(flip ? "car-left" : "car")}" x="${cx - 58}" y="${cy - 66}" width="116" height="76"/>
${pins.map((p) => { const [x, y] = PIN_AT[p.stop]; return html`<a href="${p.href}" aria-label="${p.name}" class="pin${p.been ? " been" : ""}"><circle cx="${x}" cy="${y}" r="27"/>${raw(`<path transform="translate(${x - 8} ${y - 11}) scale(1.6)" d="${FIGURES[p.n]}"/>`)}</a>`; })}</svg></div>`;
}
