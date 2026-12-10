// Little Stalling, as sold at the village hall for £4.50.
import type { StopId } from "../town";
import { Drawing, FIGURE } from "./draw";
import { dunt, keith, kevin, prawn, sheep } from "./folk";

export const MAP_SIZE = [900, 960] as const;
export const PIN_AT: Record<StopId, [number, number]> = { prawn: [80, 400], heave: [842, 612], shop: [352, 400], board: [56, 716], cake: [466, 768], halt: [858, 292] };
/** Where the car waits outside each place, and whether it's facing left. */
export const CAR_AT: Record<StopId | "start", [number, number, boolean]> = { start: [330, 884, false], prawn: [200, 470, true], heave: [700, 694, false], shop: [470, 486, false], board: [246, 690, false], cake: [620, 862, true], halt: [780, 352, false] };
/** Flash does a little more of Dawdle Lane each time anybody's back in the car. */
export const FLASH = (n: number): [number, number] => { const s = Math.min(n, 24); return [262 + s * 11, 586 + Math.round(Math.sin(s / 5) * 5)]; };
/** Numbers for the pins, centred. */
export const FIGURES = ["", ...[1, 2, 3, 4, 5, 6].map((n) => FIGURE(n))];

const ROADS = ["M318 960Q320 880 330 820Q336 760 284 728Q226 690 232 610Q230 530 172 496Q160 452 260 462Q380 500 500 470Q620 430 680 360Q760 336 900 352", "M512 466Q590 490 572 600Q590 690 700 690Q800 684 796 762Q770 850 590 852Q440 860 330 822"];
const LANE = "M238 596Q320 634 420 612Q500 592 572 606";

const at = (x: number, y: number, k = 1, r = 0) => `translate(${x} ${y})${k === 1 ? "" : ` scale(${k})`}${r ? ` rotate(${r})` : ""}`;
const poplar = (d: Drawing, x: number, y: number, h: number) => d.wash(`M${x} ${y - h}q16 ${h * 0.5} 4 ${h * 0.86}h-10q-12 ${-h * 0.4} 6 ${-h * 0.86}z`, "sea").line(`M${x} ${y}V${y - h}M${x} ${y - h * 0.3}l9 -12M${x} ${y - h * 0.45}l-9 -12M${x} ${y - h * 0.6}l8 -11M${x} ${y - h * 0.75}l-6 -9M${x} ${y - h}q18 ${h * 0.5} 4 ${h * 0.86}M${x} ${y - h}q-14 ${h * 0.4} -6 ${h * 0.86}`, 2.2);
const hedge = (d: Drawing, x: number, y: number, n: number) => { let p = `M${x} ${y}`; for (let i = 0; i < n; i++) p += "q2 -18 13 -14q10 -2 9 14"; return d.wash(`${p}h${-22 * n}z`, "sea", 2, 2).line(p, 2.6); };
const sign = (d: Drawing, text: string, x: number, y: number, size = 11) => { const w = text.length * size * 0.96 + 12; return d.line(`M${x} ${y}V${y - size - 22}`, 3).both(`M${x - w / 2} ${y - size * 2 - 24}h${w}v${size + 12}h${-w}z`, "white", 2.4, 1, 1).words(text, x, y - size - 18, size, size / 5.5); };
const field = (d: Drawing, shape: string, rows: string) => d.wash(shape, "mustard").line(rows, 2);

export function restaurant(d: Drawing) {
  d.both("M-62 0L-70 -124L60 -134L56 0Z", "white", 3.4).wash("M-66 -52L58 -56L56 0H-62Z", "sea").both("M-84 -120L-50 -168L48 -176L76 -130Z", "tomato", 3.4).line("M-50 -120v-46M-14 -126v-46M22 -128v-46", 2)
    .both("M-48 -106h28v30h-28zM12 -110h28v32h-28z", "lit", 2.6, 0, 0).line("M-34 -106v30M26 -110v32", 2).both("M-12 0v-44q14 -14 28 0v44z", "wood", 3).dot(10, -20, 2).line("M-52 -40h30v28h-30z", 2.4).words("IF YOU MUST", -2, -60, 10, 1.9);
  return d.in("translate(-96 -262) scale(.78)", prawn);
}
export function gym(d: Drawing) {
  // Keith is behind it. He isn't standing on anything.
  d.in("translate(-112 -232) scale(.7)", keith);
  // The walls are tensed.
  d.both("M-104 0Q-128 -40 -100 -84Q-40 -112 30 -98Q52 -92 56 -84Q76 -40 60 0Z", "sea", 3.6).line("M-100 -84Q-20 -70 56 -84", 2.4).both("M-92 -74h138v30h-138z", "white", 3).words("HEAVE", -22, -50, 21, 4.6, "tomato").both("M-70 0v-34h92v34z", "lit", 2.8, 0, 0).line("M-40 -34V0M-8 -34V0", 2.4);
  return d;
}
export function stores(d: Drawing) {
  d.both("M-70 0L-74 -108H70L72 0Z", "tomato", 3.4).both("M-86 -104L-60 -144H58L84 -104Z", "shade", 3.2).line("M-66 -84h10M-40 -92h12M30 -88h10M48 -94h10M-64 -60h8", 2).both("M-76 -84H76V-62H-76Z", "white", 3).words("THRELFALL", 0, -67, 13, 2.5);
  d.both("M-62 -54H14V-12H-62Z", "lit", 3, 0, 0).line("M-58 -14v-16h12v16M-42 -14v-26h10v26M-28 -14q0 -12 8 -12t8 12M-8 -14v-20h14v20M-62 -38h20M-20 -42h30", 2.2).both("M28 0v-54h32v54z", "sea", 3).line("M34 -48h20v12h-20z", 2).words("OPEN.", 44, -38, 6, 1.3);
  // Stock.
  d.both("M-40 -144v-24h26v24zM-12 -144v-16h30v16zM-30 -168v-18h22v18z", "mustard", 2.6).line("M30 -144l22 -56M46 -202l16 6M44 -198l14 6M36 -144q2 -14 16 -12t10 12", 3).both("M-104 0v-20h26v20zM-100 -20v-16h20v16zM78 0v-28h18v28zM98 0v-16h16v16z", "wood", 2.6).line("M86 -28l4 -34M80 -64q10 -8 18 2", 3);
  return d;
}
export function library(d: Drawing) {
  // The board is bigger than the library. It gets more use.
  d.both("M38 0V-64L70 -90L104 -64V0Z", "shade", 3).both("M58 0v-30h20v30z", "sea", 2.4).words("LIBRARY", 71, -46, 7, 1.5);
  d.line("M-84 0V-150M26 0V-150", 6).both("M-98 -158H40V-34H-98Z", "wood", 4).line("M-104 -158L-28 -182L46 -158", 4);
  for (const [x, y, w, h, c, r] of [[-88, -146, 40, 50, "white", -3], [-42, -148, 34, 30, "mustard", 4], [-2, -144, 32, 42, "white", 2], [-86, -88, 34, 40, "sea", 5], [-46, -108, 40, 60, "white", -2], [0, -92, 30, 44, "tomato", -4]] as const) d.in(`rotate(${r} ${x} ${y})`, (p) => p.both(`M${x} ${y}h${w}v${h}h${-w}z`, c, 2.4, 0, 0).line(`M${x + 6} ${y + 12}h${w - 14}M${x + 6} ${y + 20}h${w - 18}${h > 40 ? `M${x + 6} ${y + 29}h${w - 13}` : ""}`, 1.8).dot(x + w / 2, y + 4, 2.6));
  return d;
}
export function bakery(d: Drawing) {
  d.both("M-76 0V-104H74V0Z", "wax", 3.4).both("M-76 -104Q0 -128 74 -104L84 -96H-86Z", "wood", 3.2);
  d.both("M-62 -84H10V-40H-62Z", "lit", 3, 0, 0).line("M-54 -42q8 -16 18 0M-28 -42v-14h16v14M-8 -42q6 -12 12 0", 2.4).both("M30 0v-72h30v72z", "tomato", 3).dot(54, -34, 2.4).both("M-70 -32H18V0H-70Z", "shade", 3).line("M-34 -18h16", 4).words("CAKE", 45, -82, 12, 2.4);
  // The cake on the roof was meant to be a small one.
  return d.both("M-56 -120L-52 -164Q0 -178 50 -164L56 -120Q0 -106 -56 -120Z", "white", 3.4).both("M-52 -164Q0 -178 50 -164Q52 -150 40 -152Q34 -138 24 -152Q14 -140 4 -153Q-8 -138 -18 -152Q-30 -142 -36 -152Q-52 -148 -52 -164Z", "tomato", 3).both("M-5 -174v-26h9v26z", "mustard", 2.6).both("M0 -220q9 11 0 19q-9 -8 0 -19z", "mustard", 2.4).line("M16 -112v-14M-84 -112l30 -14", 2);
}
export function station(d: Drawing) {
  d.both("M-120 0V-16H96V0Z", "shade", 3).both("M-84 -16V-70H20V-16Z", "tomato", 3.2).both("M-104 -66L-84 -92H24L44 -66Z", "sea", 3.2).line("M-104 -66q8 12 16 0q8 12 16 0q8 12 16 0q8 12 16 0q8 12 16 0q8 12 16 0q8 12 16 0q8 12 16 0q10 12 20 0", 2.4).both("M-70 -16v-34h18v34zM-36 -48h22v18h-22z", "lit", 2.4, 0, 0).words("HALT", -30, -74, 11, 2.2).line("M50 -16v-20h36v20M50 -28h36", 3);
  // The signal, in its hat.
  return d.line("M78 -16V-124M78 -104h-34", 4).both("M44 -110h30v11h-30z", "tomato", 2.4).both("M64 -122q0 -22 14 -22t14 22z", "mustard", 2.8).line("M62 -122h32M70 -134l4 10M80 -140l2 16", 2.4).dot(78, -147, 5, "tomato");
}
function clock(d: Drawing) {
  d.both("M-24 0L-20 -196H22L26 0Z", "shade", 3.4).both("M-30 -194L0 -246L32 -194Z", "tomato", 3.4).wash("M-17 -164a18 18 0 1 0 36 0a18 18 0 1 0 -36 0", "lit", 0, 0).line("M-17 -164a18 18 0 1 0 36 0a18 18 0 1 0 -36 0", 3).line("M1 -164v13M1 -164l-11 4", 2.8).line("M-10 0v-26q11 -12 22 0v26", 2.8).line("M-4 -110h10v14h-10zM-5 -70h10v14h-10z", 2.4);
  return d.both("M-18 -30h38v17h-38z", "white", 2, 0, 0).words("ROTA", 1, -17, 8, 1.6);
}
function train(d: Drawing) {
  return d.both("M0 0V-40H92V0Z", "mustard", 3.2).both("M98 0V-30H140V-52H168V0Z", "line", 3, 0, 0).line("M146 -46h14v12h-14z", 2.4, "cloth").line("M112 -30v-18h10v18", 4).both("M10 -32h18v14H10zM36 -32h18v14H36zM62 -32h18v14H62z", "lit", 2.2, 0, 0).line("M8 4h14M34 4h14M62 4h14M106 4h14M134 4h22", 6).line("M117 -54q-14 -10 -2 -18q12 -8 -6 -18", 2.6);
}

/** `small` is for a phone: the same town with fewer words on it, and bigger. */
export function map(d: Drawing, small = false) {
  d.wash("M0 0H900V960H0Z", "cloth", 0, 0);
  // Land and sea.
  d.wash("M16 130H300Q330 176 250 214Q130 224 104 300Q60 330 70 420Q60 470 16 470Z", "sea").line("M300 130Q330 176 250 214Q130 224 104 300Q60 330 70 420Q60 470 18 470", 3.4).line("M40 170q12 -10 24 0t24 0M110 160q12 -10 24 0t24 0M190 178q12 -10 24 0t24 0M36 250q12 -10 24 0M40 440q8 -8 16 0", 2.4); if (small) d.words("THE SEA", 150, 164, 26, 4.2); else d.words("THE SEA", 160, 156, 17, 2.8).words("(ROUGHLY)", 152, 200, 10, 1.8);
  field(d, "M30 800Q110 770 200 806L210 890Q110 912 34 884Z", "M36 884");
  field(d, "M352 650L498 642L508 712L366 728Z", "M356 668l142 -8M360 688l146 -10M364 708l142 -11");
  // The road: an ink line with a cloth line down the middle of it.
  d.line(LANE, 34); for (const r of ROADS) d.line(r, 47);
  for (const r of ROADS) d.line(r, 40, "white"); d.line(LANE, 27, "white");
  d.line("M322 940L324 914M328 886L330 860M318 766L302 746M242 690L234 666M232 636L232 610M222 566L208 540M230 462L256 464M290 474L316 480M346 484L372 486M410 486L436 484M566 448L588 438M618 418L638 402M730 346L756 344M790 344L816 346M566 520L574 546M576 576L574 602M588 648L606 668M640 686L666 690M744 692L768 704M796 740L796 766M776 806L758 824M700 846L674 850M520 858L494 858M452 852L428 848", 3.2);
  // The railway goes along the top, and off.
  d.line("M560 216Q700 204 884 218M560 228Q700 216 884 230", 2.6).line("M576 208v26M600 206v26M624 204v26M648 204v26M672 203v26M696 203v26M720 203v26M744 204v26M768 204v26M792 205v26M816 206v26M840 208v26M864 210v26", 3);
  d.in(at(566, 210, 0.86, -2), train);

  // On a phone, a shop sign is bigger or it isn't there.
  const words = d.words; if (small) d.words = (text, x, y, size = 14, w = size / 6, ink = "line") => (size < 11 || text === "CAKE" ? d : text === "THRELFALL" ? words.call(d, "SHOP", x, y + 1, 18, 3.4, ink) : words.call(d, text, x, y, size * 1.25, w * 1.3, ink));
  d.in(at(172, 424), restaurant); d.in(at(338, 344, 0.74), clock); d.in(at(744, 316), station); d.in(at(466, 448), stores); d.in(at(744, 648), gym); d.in(at(116, 694, 0.88), library); d.in(at(572, 830), bakery); d.words = words;

  // Listed, with a plaque.
  d.both("M462 604q22 -13 46 -1q-20 15 -46 1z", "line", 2, 0, 0); if (!small) d.line("M486 594V556", 3).both("M446 520h80v36h-80z", "sea", 2.8).words("LISTED", 486, 535, 9, 1.8).words("POTHOLE", 486, 550, 9, 1.8);
  // The whole of the winding rota, leaving.
  d.in(at(262, 500, 0.8), dunt); if (small) sign(d, "SPAIN", 388, 582, 24); else sign(d, "SPAIN 1,104", 372, 576, 9);
  // Kevin, and what he allows of the pond.
  d.wash("M46 846Q60 812 130 818Q214 824 206 860Q190 894 110 890Q44 884 46 846Z", "sea").line("M46 846Q60 812 130 818Q214 824 206 860Q190 894 110 890Q44 884 46 846Z", 3).line("M164 852q8 -6 16 0t16 0M66 862q8 -6 16 0", 2.2); d.in(at(82, 704, 0.86), kevin); if (small) sign(d, "HIS", 126, 936, 24); else sign(d, "HIS POND", 142, 930, 10);
  d.in(at(796, 858, 0.9), (x) => x.both("M-66 0V-58H62V0Z", "white", 3.2).both("M-74 -54L-40 -84H38L72 -54Z", "mustard", 3).words("BINGO", -2, -34, 17, 3.4, "tomato").both("M-12 0v-26h22v26z", "wood", 2.6).line("M-54 -22h24v12h-24zM26 -22h24v12h-24z", 2.2));
  d.in(at(424, 648, 1.1), sheep); if (!small) { sign(d, "SHEEP", 384, 704, 9); sign(d, "SLOW", 284, 448, 10); } sign(d, "SLOWER", small ? 520 : 470, small ? 934 : 924, small ? 22 : 10);
  poplar(d, 846, 470, 84); poplar(d, 866, 480, 66); poplar(d, 694, 822, 70); poplar(d, 672, 828, 50); poplar(d, 268, 350, 62); poplar(d, 290, 356, 44); poplar(d, 624, 330, 60); hedge(d, 356, 806, 4); hedge(d, 836, 720, 2); hedge(d, 608, 560, 1);
  // A bench, facing the hedge.
  d.line("M372 778h58M376 764h50M380 778v12M422 778v12", 3.4); if (!small) d.words("VIEW", 402, 756, 10, 1.9);

  // Hem and title.
  d.line("M16 14H884V944H16Z", 4).line("M24 22H876V936H24Z", 2); let hem = ""; for (let x = 40; x < 866; x += 24) hem += `M${x} 116l8 -9l8 9`; d.line(hem, 2.4, "tomato");
  if (small) d.words("LITTLE STALLING", 450, 88, 52, 9); else d.words("LITTLE STALLING", 450, 72, 42, 7).words("AND DISTRICT, WHERE KNOWN", 450, 98, 13, 2.2, "tomato");
}
