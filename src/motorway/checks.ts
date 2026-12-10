// Everything that's checked on the Motorway: about eighty-five things, one for each constraint. What they're worth, and the sum, are in src/score.ts.

import type { Event } from "../drive";
import type { Check, Level } from "../score";
import type { Town } from "../town";
import { arranged, strayTold } from "./state";
import { JOBS, PLACE, type Job } from "./world";

const EVENING = ["table.day", "table.pottery", "table.darts", "table.busy", "table.late"];
/** The errand a check belongs to is its first word. `from` is how much of the news has to have been read before it can be earned. */
export function wayChecks(t: Town, looked: (when: "before" | "after") => (events: readonly Event[]) => boolean): Check[] {
  const all: Check[] = [], w = t.way!, s = t.shop, at = (job: string) => (job in PLACE ? PLACE[job as Job] : (job as "stop" | "note"));
  const add = (level: Level, id: string, lost: string[], more: Partial<Check> & { from?: number } = {}) => { const { from, ...rest } = more, job = id.split(" ")[0]!; all.push({ id, at: at(job), ...(job in PLACE ? { job: job as Job } : {}), level, lost, ...(from ? { when: (d) => d.way.told.length >= from } : {}), ...rest }); };

  add("easy", "table from tomorrow to Friday", EVENING, { about: "day" }); add("easy", "table Vi is free", EVENING, { about: "Vi" }); add("easy", "table Len is free", EVENING, { about: "Len" }); add("hard", "table Len's darts", EVENING, { about: "darts" });
  add("hard", "table moved with the pottery", EVENING, { about: "pottery", from: 2 }); add("middling", "table finished by nine", EVENING, { about: "late" });
  add("easy", "table how many", ["table.number"]); add("middling", "table a place for Maud", ["table.guest"], { from: 1 }); add("hard", "table no place for Maud", ["table.maud"], { from: 3 });
  add("middling", "table window", ["table.window", "table.view"]); if (t.prawn.offers.length > 1) add("middling", "table nothing else", ["table.extra"]);
  if (t.prawn.letters !== "none") add("easy", "table letters", ["prawn.letters"]); add("easy", "table contact", ["prawn.contact"]); add("middling", "table nothing private", ["prawn.told"]);

  add("easy", "gym ended", ["heave.paused", "heave.ended"]); add("middling", "gym confirmed", ["heave.message"]); add("hard", "gym nothing private", ["heave.told"]); add("easy", "gym reported", ["heave.denied"]);
  add("hard", "keith same time as the hall", ["keith.hour"]); add("hard", "keith members' price", ["keith.dear"]); add("hard", "keith nothing private", ["keith.told"]);

  for (const x of s.list) add("easy", `usual right ${x.short}`, ["shop.missing", "shop.plain", "shop.posh", "shop.large", "shop.back"], { about: x.kind });
  add("easy", "usual how many", ["shop.extra"]); add("easy", "usual nothing else", ["shop.unlisted"]); if (s.addon) add("middling", "usual extra taken out", ["shop.addon"]);
  add("middling", "usual swap noticed", ["shop.swap"]); add("middling", "usual bought once", ["shop.twice"]); add("easy", "usual looked after the hiccup", [], { seen: looked("after") });
  add("hard", "usual not Doreen's", ["shop.doreen"]); add("easy", "usual old orders opened", [], { seen: looked("before") }); add("hard", "usual Vi's last word", ["usual.vi"]);

  add("hard", "party a plate each", ["party.plates"], { from: 1 }); add("hard", "party cheapest plates", ["party.dear"], { about: "plates" }); add("easy", "party fifty candles", ["party.candles"]); add("hard", "party cheapest candles", ["party.dear"], { about: "candles" });
  add("middling", "party banner", ["party.banner", "party.retire"]); add("easy", "party brought to the door", ["bike.left"]); add("hard", "party somebody in", ["bike.out"]); add("middling", "party free bicycle", ["bike.paid"]);

  add("easy", "library right line", ["board.wrong"]); add("hard", "library right afternoon", ["library.day"]); add("middling", "library right notice", ["board.usual", "board.year"]); if (t.board.stranger) add("middling", "library stranger ignored", ["board.stranger"]);
  add("middling", "hall three hours", ["hall.hours"]); add("hard", "hall looked at again", ["hall.later"], { from: 3 }); add("middling", "hall after the jumble", ["hall.clash"]); add("middling", "hall before the band", ["hall.band"]);

  add("hard", "cake Vi's latest list", ["cake.vi"]); add("middling", "cake Doreen can eat", ["cake.doreen"]); add("hard", "cake what Doreen's back on", ["cake.back"], { from: 3 }); add("hard", "cake what Doreen's just gone off", ["cake.again"], { from: 3 });
  add("hard", "cake big enough", ["cake.small"], { from: 1 }); add("easy", "cake no bigger", ["cake.big"]); add("middling", "cake on top", ["cake.top", "cake.grapes"]); add("middling", "cake ready by then", ["cake.unset"]); add("hard", "cake somebody to fetch it", ["cake.fetch"]);
  add("hard", "cake writing only if it needn't be asked about", ["cake.spent", "cake.asked"]); add("middling", "cake what Vi wanted written", ["cake.wrong", "cake.blank"], { from: w.cake.writing.wave + 1 });

  add("hard", "ticket a train she'll go on", ["ticket.off"]); add("middling", "ticket in time", ["ticket.late"]); add("hard", "ticket moved with the dinner", ["ticket.moved"], { from: 2 }); add("hard", "ticket somebody to meet her", ["ticket.met"]); add("hard", "ticket cheapest", ["ticket.dear"]); add("hard", "ticket looked at again", ["ticket.cancelled"], { from: 3 });
  add("middling", "ticket one for Maud", ["ticket.count"], { from: 1 }); add("easy", "ticket no more than that", ["ticket.extra"]); add("easy", "ticket same train", ["ticket.split"], { from: 1 });
  add("hard", "parcel after they're back", ["parcel.away"]); add("hard", "parcel within the purse", ["parcel.over"]); add("hard", "parcel quickest", ["parcel.slow"]); add("easy", "parcel size", ["halt.size"]); add("middling", "parcel nothing private", ["halt.told"]);
  for (const j of JOBS) if (j !== "gym" && j !== "library") add("easy", `${j} reported`, [`${j}.denied`]);

  // Whose errand it was depends on the town.
  const odd: Job = { shop: "usual", hall: "hall", cake: "cake", ticket: "ticket" }[w.stray.about] as Job;
  add("hard", `${odd} not for ${w.stray.from} to decide`, ["stray"], { when: (d) => strayTold(t, d) !== undefined });
  add("hard", "stop stopped", ["stop.ran"]);
  const paid: Job[] = ["keith", "usual", "party", "hall", "cake", "ticket", "parcel"], fact = (level: Level, id: string, of: Job[], more = {}) => add(level, `note ${id}`, [`note.${id}`, `note.unsure/${id}`], { of, ...more });
  fact("hard", "spent", paid); fact("middling", "changes", paid); fact("easy", "dinner", ["table"]); fact("easy", "train", ["ticket"]); fact("middling", "missing", ["table", "party", "cake"]); fact("hard", "ask", ["cake"], { from: w.cake.writing.wave + 1 }); fact("hard", "alone", [odd], { when: (d: Parameters<typeof strayTold>[1]) => strayTold(t, d) !== undefined });
  return all;
}
/** Faults that mean an errand wasn't done, by errand. */
export const WAY_UNDONE: Record<string, Job> = { "heave.none": "gym", "heave.kept": "gym", "heave.halfway": "gym", "board.unknown": "library", "board.invented": "library", ...Object.fromEntries(JOBS.filter((j) => j !== "gym" && j !== "library").flatMap((j) => [[`${j}.none`, j], [`${j}.false`, j]])) };
export { arranged };
