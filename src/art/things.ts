// What the shop sells, and what Enid bakes. Wares stand in a box 100 x 100; cakes in 160 x 130.
import type { Drawing, Ink } from "./draw";

type Draw = (d: Drawing, posh?: boolean) => Drawing;
export const WARES: Record<string, Draw> = {
  pickle: (d) => d.wash("M24 32h50q6 4 6 14v36q0 10 -10 10H28q-10 0 -10 -10V46q0 -10 6 -14z", "wood").wash("M18 50h62v26H18z", "white", 1, 1).both("M20 14h58v16H20z", "mustard").line("M24 32h50q6 4 6 14v36q0 10 -10 10H28q-10 0 -10 -10V46q0 -10 6 -14z").line("M18 50h62M18 76h62", 2).words("BROWN", 49, 69, 11, 2),
  tea: (d, posh) => d.both("M14 30L26 14H92L80 30z", "shade").both("M80 30L92 14V74L80 92z", "shade").both("M14 30H80V92H14z", "sea").words("TEA", 47, 58, 18, 3.2).words(posh ? "(12)" : "(80)", 47, 80, 12, 2),
  candles: (d) => { [18, 37, 56, 75].forEach((x, i) => d.both(`M${x} ${34 + (i % 2) * 5}h11v${56 - (i % 2) * 5}h-11z`, (["tomato", "mustard", "sea", "white"] as Ink[])[i]!, 2.6).line(`M${x + 1} 58l9 -6M${x + 1} 72l9 -6M${x + 5} ${33 + (i % 2) * 5}v-7`, 2).both(`M${x + 5} ${8 + (i % 2) * 5}q8 10 0 17q-8 -7 0 -17z`, "mustard", 2)); return d; },
  bowl: (d) => d.wash("M8 36H92L80 82q-2 8 -12 8H32q-10 0 -12 -8z", "tomato").line("M4 34q46 8 92 0M8 40L20 82q2 8 12 8H68q10 0 12 -8L92 40").line("M4 34q46 -12 92 0", 2.6).line("M22 54q28 6 56 0", 2),
  bulb: (d) => d.wash("M50 8a29 29 0 0 1 18 51q-5 6 -5 12H37q0 -6 -5 -12A29 29 0 0 1 50 8z", "mustard").line("M50 8a29 29 0 0 1 18 51q-5 6 -5 12H37q0 -6 -5 -12A29 29 0 0 1 50 8z").line("M43 70L38 44l7 6l5 -7l5 7l7 -6l-5 26", 2).both("M37 72h26v14H37z", "shade", 2.6).line("M37 79h26M46 91h8", 2.6),
  string: (d) => d.wash("M16 54a34 33 0 1 0 68 0a34 33 0 1 0 -68 0", "wax").line("M16 54a34 33 0 1 0 68 0a34 33 0 1 0 -68 0").line("M20 42q26 -22 56 -8M16 56q32 -26 68 -6M20 70q28 -22 62 0M34 26q-12 28 8 58M52 22q-10 32 8 64M70 30q4 28 -2 50", 2).line("M78 76q20 2 14 14q-10 8 -22 2", 2.6),
  biscuits: (d) => d.both("M12 34H88V90H12z", "tomato").both("M8 18H92V34H8z", "tomato").line("M32 34V90M68 34V90M12 50H88M12 74H88M36 18v16M64 18v16", 2, "mustard").both("M26 48H74V78H26z", "white", 2.6, 1, 1).words("SHORT", 50, 61, 10, 1.9).words("ISH", 50, 74, 10, 1.9),
  umbrella: (d) => d.wash("M50 12Q90 16 94 54q-11 -10 -22 0q-11 -10 -22 0q-11 -10 -22 0q-11 -10 -22 0Q10 16 50 12z", "sea").line("M50 12Q90 16 94 54q-11 -10 -22 0q-11 -10 -22 0q-11 -10 -22 0q-11 -10 -22 0Q10 16 50 12zM50 12Q28 28 28 54M50 12Q72 28 72 54").line("M50 4v76q0 12 10 12t10 -10", 4),
  // Facing the wrong way, as advertised.
  gnome: (d) => d.wash("M50 2L74 44H26z", "tomato").both("M24 52Q50 34 76 52L82 92H18z", "sea").wash("M30 42h40q2 16 -20 16t-20 -16z", "white", 1, 1).line("M50 2Q60 24 74 44Q50 36 26 44Q40 24 50 2zM30 44q2 14 20 14t20 -14").line("M20 78Q50 86 80 78M44 78h12v10H44zM50 8l-3 14M50 60v14", 2.4).line("M24 56q-12 12 -6 26M76 56q12 12 6 26", 3),
  postcard: (d) => d.in("rotate(-6 50 50)", (x) => x.both("M6 22H94V82H6z", "white").wash("M12 28H88V54H12z", "sea", 0, 0).wash("M42 76L48 50h5L64 76z", "shade", 0, 0).line("M12 28H88V76H12zM12 54q36 -10 76 0M42 76L48 50M64 76L53 50M51 56v4M52 66v5", 2).words("BYPASS", 50, 47, 11, 2)),
  peas: (d) => d.both("M22 22q28 -10 56 0V86q-28 10 -56 0z", "shade").line("M22 22q28 10 56 0M22 34q28 9 56 0M22 76q28 9 56 0", 2.2).words("?", 50, 68, 26, 4),
  mop: (d) => d.both("M36 6h28v16H36z", "mustard").wash("M38 24Q12 60 12 88Q50 98 88 88Q88 60 62 24z", "white", 1, 1).line("M40 24q-24 30 -26 64M46 24q-14 34 -10 66M50 24v68M54 24q14 34 10 66M60 24q24 30 26 64M43 24q-18 34 -18 64M57 24q18 34 18 64", 3),
  pebble: (d) => d.both("M12 66Q6 40 38 32T88 46T80 84T28 86T12 66Z", "shade").line("M28 52q14 -10 30 -8M66 74q10 -4 12 -14", 2.2).words("POINTS", 48, 72, 10, 1.9),
  cover: (d) => d.both("M50 6L86 18V50Q84 78 50 94Q16 78 14 50V18z", "sea").line("M28 46H72L66 70H34zM37 46q0 -16 13 -16t13 16M42 52v12M50 52v12M58 52v12", 2.8),
  plates: (d) => { [78, 68, 58].forEach((y) => d.both(`M8 ${y}q42 -14 84 0q-42 18 -84 0z`, "white", 2.6)); return d.both("M8 46q42 -24 84 0q-42 24 -84 0z", "white").line("M26 46q24 -11 48 0q-24 11 -48 0z", 2).line("M17 44l5 1M50 33v4M83 44l-5 1M50 60v-4", 2, "tomato"); },
  banner: (d) => { d.line("M2 22Q50 44 98 22", 2.6); (["tomato", "mustard", "sea", "white"] as Ink[]).forEach((ink, i) => { const x = 8 + i * 22, y = [28, 34, 34, 28][i]!; d.both(`M${x} ${y}h19l-2 40l-8 -8l-8 8z`, ink, 2.6).words("HEY!"[i]!, x + 9, y + 24, 13, 2.4); }); return d; },
  card: (d) => d.in("rotate(-5 50 50)", (x) => x.both("M12 16H88V88H12z", "white").words("SORRY", 50, 38, 13, 2.4).both("M32 54h36v24H32zM38 44h24v10H38z", "shade", 2.4).line("M40 62h3M49 62h3M58 62h3M40 70h3M49 70h3M58 70h3", 3)),
};
export const ODD = ["gnome", "postcard", "peas", "mop", "pebble", "cover", "card", "plates", "banner"];
export const ware = (d: Drawing, name: string, posh = false) => WARES[name]!(d, posh);
/** A rosette, awarded by the thing to itself. */
export const posh = (d: Drawing) => d.in("translate(2 50)", (x) => x.both("M74 22l-4 24l8 -5l8 6l0 -24z", "tomato", 2, 1, 1).both("M66 16q0 -13 13 -13t13 13t-13 13t-13 -13z", "mustard", 2.6, 1, 1).words("1", 80, 22, 11, 2));

/** sponge, icing, what's on top */
export const CAKES: Record<string, [Ink, Ink, Ink]> = { coffee: ["wood", "wax", "wood"], pecan: ["wood", "wax", "tomato"], lemon: ["wax", "white", "mustard"], lime: ["wax", "white", "sea"], cherry: ["wax", "white", "tomato"], plain: ["wax", "white", "shade"], ginger: ["wood", "mustard", "wood"], victoria: ["wax", "shade", "tomato"], chocolate: ["wood", "wood", "cloth"], carrot: ["wood", "white", "tomato"] };
const stand = (d: Drawing) => d.both("M66 106h28l10 18H56z", "sea").both("M6 100q74 -14 148 0q-74 16 -148 0z", "sea");
export function cake(d: Drawing, name: string, one = false): Drawing {
  const [sponge, icing, top] = CAKES[name]!;
  stand(d);
  if (one) { d.both("M66 78h28l-5 22H71z", "tomato", 2.6).line("M74 80l2 18M80 80v18M86 80l-2 18", 1.8).both("M62 78q-2 -20 18 -20t18 20q-5 8 -9 0q-5 8 -9 0q-5 8 -9 0q-5 6 -9 0z", icing, 2.8, 1, 1).wash("M75 54a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", top, 0, 0).line("M75 54a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", 2); return d; }
  // It leans. Enid's oven leans.
  d.wash("M24 46L136 40L138 92q-56 14 -114 4z", sponge).line("M24 46L24 96q58 12 114 -4L136 40").line("M24 72q56 12 113 -4", name === "victoria" ? 6 : 3, name === "victoria" ? "tomato" : "line");
  d.wash("M22 46Q24 28 80 26T138 40v8q-6 14 -13 2q-7 18 -15 2q-7 10 -14 2q-7 18 -15 1q-7 10 -14 1q-7 16 -15 0q-7 10 -15 -2q-8 8 -15 -6z", icing, 2, 2).line("M22 46Q24 28 80 26T138 40v8q-6 14 -13 2q-7 18 -15 2q-7 10 -14 2q-7 18 -15 1q-7 10 -14 1q-7 16 -15 0q-7 10 -15 -2q-8 8 -15 -6z");
  if (name !== "plain") [[46, 36], [64, 32], [84, 36], [102, 31], [118, 37]].forEach(([x, y]) => d.wash(`M${x! - 6} ${y}a6 5 0 1 0 12 0a6 5 0 1 0 -12 0`, top, 1, 1).line(`M${x! - 6} ${y}a6 5 0 1 0 12 0a6 5 0 1 0 -12 0`, 2));
  return d;
}
export const crumbs: Draw = (d) => stand(d).line("M46 96l4 2M60 100l3 -2M96 97l5 2M108 94l2 2M118 98l3 0", 4, "wood").in("rotate(-5 80 60)", (x) => x.line("M80 78V98", 4).both("M28 40H132V80H28z", "white").words("GONE", 80, 71, 22, 4, "tomato"));

/** Everything Mr Threlfall has hung up and can't get down. 900 x 150, and it repeats. */
export const clutter: Draw = (d) => {
  d.line("M0 10H900", 5);
  ["mop", "umbrella", "bowl", "string", "mop", "bulb", "peas", "umbrella", "gnome", "bowl", "string", "mop", "candles"].forEach((w, i) => { const x = 8 + i * 69, drop = [34, 22, 44, 58, 24, 66, 40, 30, 52, 26, 40, 34, 62][i]!; d.line(`M${x + 34} 10v${drop}`, 2.4).in(`translate(${x} ${drop + 4}) scale(.68)`, (g) => ware(g, w)); });
  return d;
};
