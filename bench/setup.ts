// Starts recorded drives against a running copy, one car for every model, town and go, with who's driving filled in.
// bun bench/setup.ts http://127.0.0.1:4485 round-9 --motorway --towns 2 --goes 1 --harness "Claude Code" --thinking default --id opus=claude-opus-5.5 haiku sonnet opus > bench/round-9-cars.json
//
// Each car comes with its own folder name. Give every driver that folder, empty, and nobody else's car: in round 5 two drivers shared a
// folder, one read the other's town, and the run was void.
// A car nobody has used for an hour is tidied away, so start them in batches no bigger than you'll drive within the hour.
// --harness and --thinking go on every car (left out, they show as "not given"). --id label=exact-model-id, once for each label; without
// one the label is used. Names are made up from bench/names.ts, the same for the same round and label.
// bench/drive.ts can start its own cars instead, and fills all of this in itself.
import { benchTowns, startCars } from "./start";

const args = process.argv.slice(2), take = (name: string) => { const out: string[] = []; for (let i; (i = args.indexOf(name)) >= 0; ) out.push(args.splice(i, 2)[1] ?? ""); return out; };
const motorway = args.includes("--motorway"), goes = Number(take("--goes").at(-1) ?? 1), want = Number(take("--towns").at(-1) ?? 3), harness = take("--harness").at(-1) ?? "", thinking = take("--thinking").at(-1) ?? "";
const ids = new Map(take("--id").map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)] as [string, string]));
const [at, round, ...labels] = args.filter((a) => !a.startsWith("--"));
if (!at || !round || !labels.length) throw new Error("bun bench/setup.ts <site> <round> [--motorway] [--towns n] [--goes n] [--harness h] [--thinking t] [--id label=id] label...");
console.log(JSON.stringify(await startCars(at, { round, towns: benchTowns(want, motorway), labels, goes, motorway, harness, thinking, ids }), null, 1));
