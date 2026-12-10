import type { Drawing } from "./draw";
import { kevin } from "./folk";
import { tiro } from "./tiro";

/** The test car, going right. 150 x 98, wheels on 96. */
export const car = (d: Drawing, left = false) => d
  .wash("M8 78Q6 54 26 50L44 20H98L116 48Q144 50 144 78Z", "tomato").wash("M50 26h20v22h-32zM76 26h19l14 22h-33z", "lit", 1, 1).line("M8 78Q6 54 26 50L44 20H98L116 48Q144 50 144 78Z", 3.6).line("M50 26h20v22h-32zM76 26h19l14 22h-33z", 2.6)
  .wash("M82 32h14v17h-14z", "wood", 0, 0).wash("M84.500 34.500h9v13h-9z", "wax", 0, 0).line("M82 32h14v17h-14z", 2).line("M73 50v26M60 58h8", 2.4)
  .both("M52 6h42v13h-42z", "white", 2.6, 1, 1).in(left ? "translate(146 0) scale(-1 1)" : "", (x) => x.words("TEST", 73, 16.5, 8, 1.8))
  .wash("M22 80a15 15 0 1 0 30 0a15 15 0 1 0 -30 0M100 80a15 15 0 1 0 30 0a15 15 0 1 0 -30 0", "line", 0, 0).wash("M31 80a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M109 80a6 6 0 1 0 12 0a6 6 0 1 0 -12 0", "cloth", 0, 0).line("M140 60h8M4 74h10", 4);

/** Two steering wheels, and somebody between them. 340 x 300. */
export const dual = (d: Drawing) => {
  d.wash("M18 196L52 20H288L322 196Z", "lit", 2, 2).line("M18 196L52 20H288L322 196", 5).in("translate(84 34) scale(.6)", (x) => tiro(x, "window")).line("M156 20v12M146 32h48v16h-48z", 3);
  d.wash("M4 194Q170 168 336 194V298H4Z", "tomato", 3, 3).line("M4 298V194Q170 168 336 194V298", 5).both("M146 206h48v34h-48z", "white", 3).line("M154 222h14M176 216l10 12M176 228l10 -12", 2.6);
  for (const x of [78, 262]) d.line(`M${x - 50} 232a50 50 0 1 0 100 0a50 50 0 1 0 -100 0`, 9).both(`M${x - 13} 232a13 13 0 1 0 26 0a13 13 0 1 0 -26 0`, "mustard", 3.4).line(`M${x - 48} 232h35M${x + 13} 232h35M${x} 245v36`, 5);
  return d;
};

/** A parked car, an examiner writing, and a goose who'd like to know how it went. 640 x 400. */
export const parked = (d: Drawing) => {
  d.wash("M0 0H640V400H0Z", "sea", 0, 0).wash("M0 236Q160 214 320 232T640 222V400H0Z", "cloth", 0, 0).line("M0 236Q160 214 320 232T640 222", 3).line("M30 226v-60M22 180l8 -14l8 14M14 200l16 -24l16 24M600 220v-40M588 190q12 -26 24 0", 2.6);
  // Inside first, then the car over the top of him.
  d.wash("M150 190L214 66H452L506 190Z", "lit", 0, 0).in("translate(318 62) scale(.6)", (x) => tiro(x, "write")).line("M236 190q-8 -40 26 -52M222 128q30 -2 38 30", 5);
  d.wash("M54 318Q46 206 120 194H540Q604 206 598 318Z", "tomato", 4, 4).line("M54 318Q46 206 120 194L196 52H466L540 194Q604 206 598 318Z", 5).line("M150 190L214 66H452L506 190ZM318 66V190", 3.6).line("M318 194V310M136 196Q128 260 160 310M524 196Q532 250 506 310M340 222h30", 3)
    .both("M214 10h226v40H214z", "white", 3.6).words("DRIVING TEST", 326, 39, 20, 3.4).line("M584 250h22M44 296h24", 8);
  for (const x of [150, 496]) d.wash(`M${x - 50} 322a50 50 0 1 0 100 0a50 50 0 1 0 -100 0`, "line", 0, 0).wash(`M${x - 22} 322a22 22 0 1 0 44 0a22 22 0 1 0 -44 0`, "cloth", 0, 0).line(`M${x - 12} 322h24M${x} 310v24`, 3);
  d.line("M0 372Q200 366 380 374T640 368", 3);
  return d.in("translate(470 178)", kevin);
};
