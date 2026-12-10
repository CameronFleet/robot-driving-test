// Everybody who lives here.
import { Drawing } from "./draw";

/** The prawn. About 200 x 160, facing left, wishing he weren't. */
export const prawn = (d: Drawing) => d
  .wash("M60 96Q40 60 86 52Q160 44 182 96Q196 146 150 168Q176 128 150 112Q122 96 96 112Q70 124 60 96Z", "tomato", 4, 3).wash("M150 168q-26 2 -34 -14q16 4 24 -2q-8 -8 -4 -18q20 8 14 34z", "tomato", 4, 3)
  .line("M60 96Q40 60 86 52Q160 44 182 96Q196 146 150 168Q176 128 150 112Q122 96 96 112Q70 124 60 96Z", 3.6).line("M150 168q-26 2 -34 -14q16 4 24 -2q-8 -8 -4 -18", 3)
  .line("M104 52q-6 22 4 50M128 50q-4 24 6 50M152 60q-8 18 0 50M172 80q-14 10 -14 38", 2.6).line("M64 72Q40 26 6 34M70 66Q60 18 26 4", 2.4).line("M84 114l-12 26M104 110l-8 28M126 106l-4 26", 2.6)
  .wash("M72 76a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "white", 0, 0).line("M70 72h22", 3.4).dot(79, 79, 3.4).line("M66 102q8 -5 16 0", 2.6);

/** Kevin. About 150 x 190, feet at 190, and in no hurry to move. */
export const kevin = (d: Drawing) => d
  .wash("M14 146Q6 108 34 100Q46 66 40 30Q38 6 58 4Q78 4 78 26Q78 56 74 78Q112 78 142 60Q142 116 98 138Q52 160 14 146Z", "white", 2, 2).wash("M40 24L4 36L40 42Z", "mustard").wash("M44 152l-6 34h22zM90 144v38h22z", "mustard", 4, 2)
  .line("M40 30Q38 6 58 4Q78 4 78 26Q78 56 74 78Q112 78 142 60Q142 116 98 138Q52 160 14 146Q6 108 34 100Q46 66 40 30", 3.8).line("M40 24L4 36L40 42M8 36l28 -2", 3).dot(54, 22, 4).line("M44 12l20 5", 3.4)
  .line("M62 116q30 8 54 -14M72 128q26 4 46 -18M56 104q20 8 40 0", 2.6).line("M46 152v34h-16M46 186l10 -2M92 142v40h-16M92 182l10 -2", 3.2);

/** Flash, at speed. About 100 x 66. */
export const flash = (d: Drawing) => d
  .wash("M16 50Q16 10 50 8Q82 10 82 50Z", "sea").wash("M78 46q2 -18 14 -16q10 4 4 16q-6 8 -18 6z", "mustard", 2, 1).line("M12 50Q14 10 50 8Q84 10 84 50Q48 56 12 50Z", 3.6).line("M34 16l-6 34M62 14l8 36M30 30h40M48 10v20", 2.4)
  .line("M80 40q2 -14 13 -10q9 6 2 16q-8 6 -16 4", 3).dot(90, 37, 2.2).line("M24 52v10h-6M68 53v9h8M12 48l-8 4", 3.4);

/** Big Keith, holding up the gym. About 260 x 250, feet at 250. */
export const keith = (d: Drawing, name = "KEITH") => d
  .line("M8 34H252", 6).both("M14 4h18v60h-18zM36 12h12v44h-12zM228 4h18v60h-18zM212 12h12v44h-12z", "tomato", 3)
  .wash("M62 106Q44 70 62 34L84 36Q78 70 94 96L166 96Q182 70 176 36L198 34Q216 70 198 106Q186 136 176 150L172 196H88L84 150Q74 136 62 106Z", "wax").wash("M86 112Q96 140 130 142T174 112L180 120L172 196H88L80 120Z", "mustard")
  .line("M62 34Q44 70 62 106Q74 136 84 150L88 196M198 34Q216 70 198 106Q186 136 176 150L172 196M84 36Q78 70 94 98M176 36Q182 70 166 98", 3.6).line("M86 112Q96 140 130 142T174 112M88 196H172", 3).line("M56 26h30v16h-30zM174 26h30v16h-30z", 3)
  .wash("M108 62q0 -20 22 -20t22 20v22q0 18 -22 18t-22 -18z", "wax").line("M108 62q0 -20 22 -20t22 20v22q0 18 -22 18t-22 -18z", 3.4).dot(121, 68, 2.6).dot(139, 68, 2.6).line("M115 60l11 2M145 60l-11 2", 3).line("M130 80q-8 -7 -18 2q10 6 18 -2q8 8 18 2q-10 -9 -18 -2", 5).line("M124 92q6 -3 12 0", 2.4)
  .both("M90 196h34l-2 38h-24zM136 196h34l-8 38h-24z", "line", 3, 0, 0).line("M98 234v12h-16M162 234v12h16", 5).words(name, 130, 180, 15, 2.6);

/** Enid, who does the baking, and has been told about the website. About 170 x 200. */
export const enid = (d: Drawing) => d
  .wash("M30 200Q26 120 84 112Q142 120 140 200Z", "sea").wash("M56 124h56v76h-56z", "white", 2, 2).wash("M52 66q0 -36 33 -36t33 36q0 40 -33 40t-33 -40z", "wax").wash("M46 56Q34 10 84 8Q136 10 124 56Q116 36 84 36T46 56Z", "shade")
  .line("M30 200Q26 124 72 114M140 200Q144 124 98 114", 3.6).line("M58 126V200M112 126V200M58 150H112M66 116l-8 12M104 116l8 12", 2.8).line("M52 62q0 44 33 44t33 -44", 3.4).line("M46 56Q34 10 84 8Q136 10 124 56Q116 36 84 36T46 56M70 10Q84 -8 100 10", 3.4)
  .line("M60 66h18v12h-18zM92 66h18v12h-18zM78 70h14", 2.4).dot(70, 73, 2.2).dot(100, 73, 2.2).line("M74 92q12 -3 22 1", 2.8)
  .line("M36 150Q10 150 12 118", 6).line("M4 116h18M8 60q-8 30 4 56q14 -26 6 -56M13 62v46", 3);

/** Mrs Dunt, who was the rota. About 60 x 90, feet at 90, not looking back. */
export const dunt = (d: Drawing) => d.both("M16 44Q18 30 28 30T42 44L46 72H12Z", "tomato", 2.8).wash("M20 18a9 10 0 1 0 18 0a9 10 0 1 0 -18 0", "wax", 1, 1).line("M20 18a9 10 0 1 0 18 0a9 10 0 1 0 -18 0", 2.6).line("M12 10h34M20 10q8 -12 18 0", 3.4).line("M22 72l-8 16h-7M36 72l6 16h8", 3).line("M42 42l14 14", 3).both("M46 58h22v18h-22z", "mustard", 2.6).line("M52 58v-5h10v5", 2.2).line("M33 18l1 0", 3);

/** One sheep. */
export const sheep = (d: Drawing) => d.wash("M6 24q-4 -10 8 -12q4 -10 14 -6q12 -6 16 6q12 2 8 12q0 12 -14 10q-10 8 -18 0q-14 2 -14 -10z", "white", 1, 1).line("M6 24q-4 -10 8 -12q4 -10 14 -6q12 -6 16 6q12 2 8 12q0 12 -14 10q-10 8 -18 0q-14 2 -14 -10z", 2.6).wash("M46 8q10 -4 14 4l4 12q-8 8 -14 0z", "line", 0, 0).line("M48 10l-6 -4", 3).line("M16 36v10M36 36v10", 3);
