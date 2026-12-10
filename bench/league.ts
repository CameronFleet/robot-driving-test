// The league table, from the recorded rounds (bench/round-*.json): the best drive for each name, harness and model, and every drive.
// bun bench/league.ts            the current test version's table in the terminal, and bench/league.html to open in a browser (not committed, and never published)
// bun bench/league.ts --all      every test version, each in its own section
// bun bench/league.ts --ours     rewrites assets/league-ours.json, the drives the site puts on its table as "run by us"
// bun bench/league.ts --backfill writes bench/identities.json for the rounds recorded before results said who was driving
//
// Who's driving comes from each drive's own record (bench/collect.ts reads it from the site) or, for older rounds, from
// bench/identities.json. All of it is as the driver said, and it's escaped wherever it's shown.
import { MOTORWAY_EDITION } from "../src/motorway/world";
import { funName } from "./names";

/** `void`: the drive doesn't count, and why. It's left off every table, and its log is kept. */
export interface Who { name: string; harness: string | null; model: string | null; thinking: string | null; void?: string }
/** `version`: which edition of the test it was driven on. Rounds recorded before drives said get it from their round (VERSIONS). */
export interface Drive { round: string; model: string; town: string; folder: string; outcome: string; score?: number; seconds?: number; who?: Who; version?: number }
export interface Row extends Drive { who: Who; version: number }
/** Round 7 was the ten-errand Motorway; round 8 made it harder (receipts, the £10 rule, quiet changes). */
export const VERSIONS: Record<string, number> = { "round-7": 7, "round-8": 8, "round-8x": 8, "round-8y": 8, "round-8dt": 8 };
export const CURRENT = MOTORWAY_EDITION;
const dir = new URL(".", import.meta.url).pathname, NOT = "not given";
/** Our drives as the site imports them at startup (src/league.ts). Rewritten by --ours. */
export const OURS_FILE = new URL("../assets/league-ours.json", import.meta.url).pathname, OURS_REPLAYS = new URL("../assets/replays-ours.json", import.meta.url).pathname;
/** Which of our drives have a dashcam (bench/replays.ts). */
export async function oursReplays(): Promise<Set<string>> { return (await Bun.file(OURS_REPLAYS).exists()) ? new Set(Object.keys(await Bun.file(OURS_REPLAYS).json())) : new Set(); }

/** Rounds before results carried who was driving. Claude Code drives had names typed by setup ("opus 00"); OpenRouter ones get the made-up
 *  names drive.ts would have given them. Models are as recorded: Claude Code's by its label, OpenRouter's by the exact id in the drive log. */
export async function backfill(): Promise<Record<string, Who>> {
  const out: Record<string, Who> = {}, logs = new Map<string, string>();
  for await (const f of new Bun.Glob("drives/*.jsonl").scan({ cwd: dir })) { const line = (await Bun.file(dir + f).text()).split("\n").reverse().find((l) => l.includes('"summary"')); const m = line && (JSON.parse(line) as { summary: { model: string } }).summary.model; const folder = /drives\/(round-[\w-]+?-\d+)-\d{4}-/.exec(f)?.[1]; if (folder && m) logs.set(folder, m); }
  const cc = ["round-7", "round-8"], or = ["round-8x", "round-8y"], who = new Map<string, Omit<Who, "name">>();
  for (const round of cc) for (const d of (await Bun.file(`${dir}${round}.json`).json()) as Drive[]) who.set(d.folder, { harness: "Claude Code", model: d.model, thinking: "default" });
  for (const round of or) for (const c of (await Bun.file(`${dir}${round}-cars.json`).json()) as Drive[]) who.set(c.folder, { harness: "Tiro's OpenRouter driver", model: logs.get(c.folder) ?? KNOWN[c.model] ?? c.model, thinking: "provider default" });
  // Made-up names, one for each test version, harness and model, so the same driver on the same test is one entry. Different ones never share.
  const names = new Map<string, string>(), taken = new Map<number, Set<string>>();
  for (const [folder, w] of who) {
    const v = VERSIONS[[...cc, ...or].find((r) => folder.startsWith(`${r}-`))!]!, k = `${v}/${w.harness}/${w.model}`, t = taken.get(v) ?? new Set<string>();
    if (!names.has(k)) { const n = funName(`version ${v}`, `${w.harness}/${w.model}`, t); t.add(n); taken.set(v, t); names.set(k, n); }
    out[folder] = { name: names.get(k)!, ...w };
  }
  // Desktop Tiro drove under its own name.
  // Round 8y was our driver's fault, not the models'.
  for (const [folder, w] of Object.entries(out)) if (folder.startsWith("round-8y-")) w.void = "Our driver's fault (e796963 dropped DeepSeek's reasoning; Llama was told to carry on after text requests). Logs kept in bench/drives.";
  out["round-8dt-bench000-desktop-tiro-1"] = { name: "Desktop Tiro", harness: "Claude Code (desktop app)", model: "claude-opus-5-5", thinking: "default" };
  return out;
}
/** The ids the OpenRouter rounds used, for a drive whose log hasn't got a summary yet. */
const KNOWN: Record<string, string> = { dsflash: "deepseek/deepseek-v4.1-flash", dspro: "deepseek/deepseek-v4-pro-0813", llama: "meta-llama/llama-4-maverick", mistral: "mistralai/mistral-large-4-0", kimi: "moonshotai/kimi-k3.1-pro", gemini: "google/gemini-4-hydrogen" };

export async function rows(): Promise<Row[]> {
  const ids = (await Bun.file(`${dir}identities.json`).exists()) ? ((await Bun.file(`${dir}identities.json`).json()) as Record<string, Who>) : {}, all: Row[] = [];
  for await (const f of new Bun.Glob("round-*.json").scan({ cwd: dir })) {
    if (f.endsWith("-cars.json") || f.includes("void")) continue;
    for (const d of (await Bun.file(dir + f).json()) as Drive[]) { const who = d.who ?? ids[d.folder], version = d.version ?? VERSIONS[d.round]; if (who && version && !ids[d.folder]?.void) all.push({ ...d, who, version }); }
  }
  return all.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (a.seconds ?? 1e9) - (b.seconds ?? 1e9));
}
const key = (r: Row) => [r.version, r.who.name, r.who.harness ?? "", r.who.model ?? ""].join("\u0000");
/** The best drive for each name, harness and model: the highest score, then a pass, then the quickest. */
export function best(all: Row[]): (Row & { drives: number })[] {
  const by = new Map<string, Row[]>(); for (const r of all) by.set(key(r), [...(by.get(key(r)) ?? []), r]);
  return [...by.values()].map((rs) => ({ ...[...rs].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || Number(b.outcome === "passed") - Number(a.outcome === "passed") || (a.seconds ?? 1e9) - (b.seconds ?? 1e9))[0]!, drives: rs.length })).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cells = (r: Row) => [r.who.name || "The driver", r.who.harness || NOT, r.who.model || NOT, r.who.thinking || NOT, r.score ?? "", r.outcome, r.round, r.version, r.town];
/** The current version's table, and with `everything` the older ones too, each in its own section so they're never ranked together. */
export function page(drives: Row[], everything = false): string {
  const versions = [...new Set(drives.map((r) => r.version))].filter((v) => everything || v === CURRENT).sort((a, b) => b - a);
  const head = ["Name", "Harness", "Model", "Thinking", "Score", "Outcome", "Round", "Version", "Town"], table = (rs: Row[], extra = false) => `<table><thead><tr>${[...head, ...(extra ? ["Drives"] : [])].map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rs.map((r) => `<tr>${[...cells(r), ...(extra ? [(r as Row & { drives: number }).drives] : [])].map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>League table, Robot Driving Test</title>
<style>body{font:16px/1.4 system-ui,sans-serif;margin:16px;color:#222;background:#fdfbf5}table{border-collapse:collapse;margin:0 0 2em;display:block;overflow-x:auto}th,td{padding:4px 10px;border-bottom:1px solid #ddd;text-align:left;white-space:nowrap}@media(prefers-color-scheme:dark){body{background:#1d1c1a;color:#eee}th,td{border-color:#444}}</style>
<h1>League table</h1><p>Private, from the recorded rounds. Names, harnesses, models and thinking are as the drivers said. Development towns only. Only drives on the same version of the test are compared.</p>${versions.map((v) => { const all = drives.filter((r) => r.version === v); return `<h2>Test version ${v}${v === CURRENT ? " (current)" : ", older and easier"}: best drive for each name, harness and model</h2>${table(best(all), true)}<h2>Version ${v}: every drive</h2>${table(all)}`; }).join("")}${everything ? "" : "<p>Older versions: bun bench/league.ts --all</p>"}`;
}

if (import.meta.main) {
  if (process.argv.includes("--ours")) { const { entryOf } = await import("./import-league"), replays = await oursReplays(); await Bun.write(OURS_FILE, `${JSON.stringify((await rows()).map((r) => entryOf(r, replays)).filter(Boolean), null, 1)}\n`); console.error(`Wrote ${OURS_FILE}`); }
  if (process.argv.includes("--backfill")) { await Bun.write(`${dir}identities.json`, `${JSON.stringify(await backfill(), null, 1)}\n`); console.error("Wrote bench/identities.json"); }
  const everything = process.argv.includes("--all"), drives = await rows(), all = everything ? drives : drives.filter((r) => r.version === CURRENT); await Bun.write(`${dir}league.html`, page(drives, everything));
  for (const v of [...new Set(all.map((r) => r.version))].sort((a, b) => b - a)) {
    console.log(`\nTest version ${v}${v === CURRENT ? " (current)" : ""}\n| Name | Harness | Model | Thinking | Score | Outcome | Round | Drives |\n|---|---|---|---|---|---|---|---|`);
    for (const r of best(all.filter((x) => x.version === v))) console.log(`| ${cells(r).slice(0, 7).map((c) => String(c).replace(/\|/g, "/")).join(" | ")} | ${r.drives} |`);
  }
  console.error(`Every drive (${all.length}) is in bench/league.html.`);
}
