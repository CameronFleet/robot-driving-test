// Display names for drives that don't bring their own. Made up, family-friendly, and nobody real.
import { dice } from "../src/seed";

export const FUN_NAMES = [
  "Wobbly Gearstick", "Sir Indicates-a-Lot", "Captain Kerb", "Lady Handbrake", "The Reversing Bleep", "Mirror Signal Manoeuvre", "Doris Dipstick", "Clutch Cassidy",
  "Professor Pothole", "The Hazard Warning", "Hilda Hill-Start", "Count Roundabout", "Major Three-Point-Turn", "Wiper Wendy", "Dame Dashboard", "Sergeant Speedbump",
  "Penny Parallel", "The Learner Plate", "Baron von Bollard", "Auntie Airbag", "Mister Choke", "Granny Glovebox", "Duke of Dual Controls", "Little Lollipop Lady",
];
/** The same name every time for the same run and model, and different ones for different models in a run where it can. */
export function funName(run: string, model: string, taken: Set<string> = new Set()): string {
  const d = dice(`${run}/${model}`), order = d.shuffle(FUN_NAMES);
  return order.find((n) => !taken.has(n)) ?? order[0]!;
}
