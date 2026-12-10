// Every drawing that has its own address, by name. Each is drawn once and kept.
import { artAt } from "./img";
import { car, dual, parked } from "./car";
import { CAKES, cake, clutter, crumbs, posh, WARES, ware, ODD } from "./things";
import { dice } from "../seed";
import { Pen } from "./pen";
import { DAY, Drawing, NIGHT, printed, svg } from "./draw";
import { enid, flash, keith, kevin, prawn } from "./folk";
import { map, MAP_SIZE } from "./map";
import { tiro, TIRO_BOX, type Pose } from "./tiro";
import { PLACE_MARKS, rosette, STEP_MARKS } from "./marks";

const made = new Map<string, () => string>();
const add = (name: string, box: string, draw: (d: Drawing) => unknown, shake?: number, inks = DAY) => made.set(name, () => { const d = new Drawing(name.replace("-night", ""), shake); draw(d); return printed(svg(box, d.out), inks); });

for (const p of Object.keys(TIRO_BOX) as Pose[]) add(`tiro-${p}`, TIRO_BOX[p], (d) => tiro(d, p));
add("prawn", "0 -2 200 178", prawn); add("kevin", "0 -2 150 196", kevin); add("flash", "0 0 104 68", flash); add("keith", "0 0 262 252", keith); add("enid", "-2 -4 152 200", enid);
add("car", "0 0 150 98", (d) => car(d)); add("car-left", "0 0 150 98", (d) => d.in("translate(150 0) scale(-1 1)", (x) => car(x, true))); add("dual", "0 10 340 290", dual); add("parked", "0 0 640 400", parked);
for (const small of [false, true]) for (const night of [false, true]) add(`map${small ? "-small" : ""}${night ? "-night" : ""}`, `0 0 ${MAP_SIZE[0]} ${MAP_SIZE[1]}`, (d) => map(d, small), undefined, night ? NIGHT : DAY);
for (const w of Object.keys(WARES)) { add(`ware-${w}`, "0 0 100 100", (d) => ware(d, w), 0.9); if (!ODD.includes(w)) add(`ware-${w}-posh`, "0 0 100 100", (d) => posh(ware(d, w, true)), 0.9); }
for (const c of Object.keys(CAKES)) { add(`cake-${c}`, "0 0 160 130", (d) => cake(d, c), 1); add(`cake-${c}-one`, "0 0 160 130", (d) => cake(d, c, true), 1); }
add("clutter", "0 0 900 150", clutter); made.set("worn", worn);
add("cake-gone", "0 0 160 130", crumbs, 1);
// The league and the dashcam's marks, each in the towel's day inks and its night ones.
for (const night of [false, true]) {
  const n = night ? "-night" : "", inks = night ? NIGHT : DAY;
  for (const [name, [box, draw]] of Object.entries(PLACE_MARKS)) add(`mark-place-${name}${n}`, box, draw, undefined, inks);
  for (const [name, draw] of Object.entries(STEP_MARKS)) add(`mark-${name}${n}`, "-4 -4 108 108", draw, 0.8, inks);
  for (const r of [1, 2, 3] as const) add(`mark-rosette-${r}${n}`, "0 0 100 104", rosette(r), 0.8, inks);
}

/** What's left of a rubber stamp. Used as a mask, so only the holes matter. */
function worn() {
  const d = dice("stamp"), pen = new Pen("stamp", 2); let holes = "";
  for (let i = 0; i < 90; i++) { const x = d.int(0, 300), y = d.int(0, 120), r = d.int(2, d.int(1, 9) > 7 ? 13 : 6) / 2; holes += pen.patch(`M${x - r} ${y}a${r} ${r * 0.7} 0 1 0 ${2 * r} 0a${r} ${r * 0.7} 0 1 0 ${-2 * r} 0`); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120" preserveAspectRatio="none"><path fill-rule="evenodd" d="M-5 -5H305V125H-5Z${holes}"/></svg>`;
}

const kept = new Map<string, string>();
export function picture(name: string): string | null {
  const draw = made.get(name);
  if (!draw) return null;
  if (!kept.has(name)) kept.set(name, draw());
  return kept.get(name)!;
}
export const PICTURES = [...made.keys()];
/** From an address. The two that only the stylesheets use keep their names. */
const at = new Map([...PICTURES.map((n): [string, string] => [artAt(n), n]), ["/art/worn.svg", "worn"], ["/art/clutter.svg", "clutter"]]);
export const pictureAt = (path: string) => { const name = at.get(path); return name ? picture(name) : null; };
