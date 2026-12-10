// Tiro, the examiner: two leaves of a wax tablet on a hinge, with legs, and a yellow pencil.
// He stands in a box 300 wide and 340 high.

import type { Drawing } from "./draw";

export type Pose = "write" | "handle" | "window" | "nap" | "stop";

const pencil = (d: Drawing, at: string) => d.in(at, (p) => p.wash("M-8 -64h16v84l-8 20l-8 -20z", "mustard", 2, 1).wash("M-8 -76h16v14h-16z", "tomato", 1, 1).line("M-8 -76h16v96l-8 20l-8 -20zM-8 20h16M-8 -62h16M0 -60v76", 2.8).wash("M-3 33h6l-3 8z", "line", 0, 0));

/** The other leaf hangs open behind him, like a coat. */
const back = (d: Drawing) => d.wash("M74 42L30 62V252L74 240Z", "wood").wash("M66 66L40 78V234L66 226Z", "wax", 2, 2).line("M74 42L30 62V252L74 240", 3.6).line("M66 66L40 78V234L66 226", 2.6).line("M46 98l14 -5M46 110l12 -4M46 122l15 -5M47 136l7 -2", 2);
const front = (d: Drawing) => d
  .wash("M74 36L240 30L244 246L76 248Z", "wood", 4, 3).wash("M94 56L220 52L223 224L96 227Z", "wax", 2, 2)
  .line("M74 36L240 30L244 246L76 248Z", 4.2).line("M94 56L220 52L223 224L96 227Z", 3).line("M74 36l20 20M240 30l-20 22M244 246l-21 -22M76 248l20 -21", 2.2).line("M64 78h20v14h-20zM64 190h20v14h-20z", 3)
  // Scratches: most of a shopping list, and something that was rubbed out.
  .line("M106 70l20 -1M130 70l9 -1M144 69l24 -1M106 80l13 0M124 80l26 -2", 2.2).line("M176 74l34 -6M178 80l30 -8M180 70l26 12", 1.8).line("M106 206l34 -2M146 204l18 0M106 215l22 -1M200 196l6 20M204 194l5 18", 2).line("M212 96l-5 30", 1.6);

function face(d: Drawing, p: Pose) {
  if (p === "nap") return d.line("M112 138q12 7 24 0M176 136q12 7 24 0", 4).line("M150 176q7 -6 14 0q-1 9 -8 9t-6 -9", 3).words("Z", 262, 50, 24, 3.4).words("Z", 288, 26, 16, 2.6);
  const look = { write: [-3, 4], handle: [0, 0], window: [5, -1], stop: [0, 0], nap: [0, 0] }[p] as [number, number], wide = p === "handle";
  for (const x of [124, 188]) { if (wide) d.wash(`M${x - 12} 137a12 13 0 1 0 24 0a12 13 0 1 0 -24 0`, "white", 0, 0).line(`M${x - 12} 137a12 13 0 1 0 24 0a12 13 0 1 0 -24 0`, 2.8); d.dot(x + look[0], 138 + look[1], wide ? 4 : 6); if (!wide) d.line(`M${x - 13} ${128 + look[1] / 2}l26 ${p === "stop" ? (x < 150 ? 4 : -4) : -1}`, 4.6); }
  return d.line(p === "handle" ? "M132 182l9 -6l9 6l9 -6l9 6l9 -6" : p === "window" ? "M138 178l38 -2" : "M134 178h44", 4.4);
}
const legs = (d: Drawing, knock = 0) => d.line(`M118 250L${118 + knock} 290L118 326`, 7).line(`M200 250L${200 - knock} 290L200 326`, 7).both("M122 320v12h-36q0 -12 18 -12zM196 320v12h36q0 -12 -18 -12z", "line", 3, 0, 0);

export function tiro(d: Drawing, p: Pose): Drawing {
  if (p === "nap") d.in("rotate(-9 150 330)", (x) => { back(x); legs(x); front(x); face(x, p); pencil(x, "translate(214 300) rotate(84)"); x.line("M76 160q-34 40 -10 84M243 160q26 40 4 84", 7); });
  else {
    back(d); legs(d, p === "handle" ? 12 : 0);
    // An open car door, for something to hold on to.
    if (p === "handle") d.wash("M276 168H352V326H290Q276 326 276 306Z", "tomato", 3, 3).wash("M284 160L304 44H352V160Z", "lit", 2, 2).line("M352 22H300Q290 22 287 36L270 160V306Q272 326 292 326H352M284 162L304 42H352M276 164H352", 4.4).line("M300 284H352M300 298H352", 2.4);
    if (p === "stop") d.line("M243 170Q280 150 268 112", 7);
    front(d); face(d, p);
    if (p === "write") {
      d.in("translate(102 208) scale(.9) rotate(-7)", (x) => x.both("M0 0H108V96H0Z", "shade", 3.4).wash("M9 12H99V88H9Z", "white", 0, 0).line("M9 12H99V88H9Z", 2.2).both("M36 -8h34v16h-34z", "line", 2, 0, 0).line("M18 28h46M18 42h62M18 56h30", 2.4));
      d.line("M75 178Q40 190 62 232L98 250", 7).line("M243 170Q288 190 254 226L226 236", 7); pencil(d, "translate(214 206) rotate(38)");
    } else if (p === "handle") {
      // Both hands on it.
      d.line("M300 190H342M300 190V246M300 246H342", 8).line("M243 150Q276 160 300 204M76 172Q30 262 150 250Q240 246 300 232", 7).dot(300, 204, 7).dot(300, 232, 7); pencil(d, "translate(44 318) rotate(96)");
    } else if (p === "stop") {
      d.line("M268 120V28", 6).wash("M222 -14a46 46 0 1 0 92 0a46 46 0 1 0 -92 0", "tomato", 2, 2).line("M222 -14a46 46 0 1 0 92 0a46 46 0 1 0 -92 0", 4).words("STOP", 268, -5, 20, 4.2, "white").line("M75 170Q36 196 78 224", 7);
    } else { d.line("M75 176Q30 206 62 246M243 172Q286 190 262 228", 7); pencil(d, "translate(256 206) rotate(18)"); }
  }
  return d;
}
export const TIRO_BOX: Record<Pose, string> = { write: "18 16 280 324", window: "18 16 280 324", handle: "14 10 338 334", nap: "-40 -24 360 368", stop: "18 -70 304 408" };
