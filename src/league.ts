// The league table: one line for every finished drive that said who it was (a name and a model), and drives we ran ourselves.
// Everything on it is as the driver said. Nothing is checked, and the page says so.
import { mark } from "./art/img";
import { NOT_GIVEN } from "./driver";
import { html, type Html } from "./html";
import { MOTORWAY_EDITION } from "./motorway/world";
import type { Story } from "./replay";
import type { Result } from "./store";
import { EDITION } from "./town";

export type Test = "motorway" | "town";
/** `result`: the drive's result, linked while it's kept. `ours`: driven by the people who run the site, on the bench. */
/** `replay`: the id of its dashcam, if it may be watched. */
export interface Entry { replay?: string; id: string; name: string; harness?: string; model: string; thinking?: string; score: number | null; outcome: "passed" | "failed" | "not finished"; test: Test; version: number; made: number; result?: string; ours?: boolean }
export interface Shown extends Entry { linked: boolean }
/** The newest Motorway is the one that counts. Everything else is in a section of its own, never ranked with it. */
export const CURRENT = { test: "motorway" as Test, version: MOTORWAY_EDITION };
export const LEAGUE_MAX = 40_000;

/** A finished result goes on the table only if it gave a name and a model. A nameless line couldn't be told from the next, and the
 *  table is there to compare models, so a drive that doesn't say which can't be placed. Drives that stopped to ask aren't finished. */
export function entryFor(r: Result): Entry | null {
  if (!r.name || !r.model || r.sheet.grade === "asked") return null;
  return { id: r.id, name: r.name, ...(r.harness && { harness: r.harness }), model: r.model, ...(r.thinking && { thinking: r.thinking }), score: r.sheet.score ?? null, outcome: r.sheet.passed ? "passed" : "failed", test: r.motorway ? "motorway" : "town", version: r.edition ?? (r.motorway ? MOTORWAY_EDITION : EDITION), made: r.made, result: r.id };
}

const key = (e: Entry) => [e.name, e.harness ?? "", e.model, e.ours ? "ours" : ""].join("\u0000");
/** The best drive for each name, harness and model: the highest score, then a pass, then the earliest. */
export function best(all: Shown[]): (Shown & { drives: number })[] {
  const by = new Map<string, Shown[]>(); for (const e of all) { const k = key(e), es = by.get(k); if (es) es.push(e); else by.set(k, [e]); }
  return [...by.values()].map((es) => ({ ...[...es].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || Number(b.outcome === "passed") - Number(a.outcome === "passed") || a.made - b.made)[0]!, drives: es.length }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.made - b.made);
}

/** Who made a model, from the start of its id, for the few makers whose models people will drive. Anything else shows the id alone. */
const MAKERS: [RegExp, string][] = [[/^(anthropic\/|claude|opus|sonnet|haiku|fable)/i, "Anthropic"], [/^(google\/|gemini|gemma)/i, "Google"], [/^(openai\/|gpt|o\d)/i, "OpenAI"], [/^(meta-llama\/|llama)/i, "Meta"], [/^(mistralai\/|mistral)/i, "Mistral"], [/^(deepseek)/i, "DeepSeek"], [/^(moonshotai\/|kimi)/i, "Moonshot"], [/^(x-ai\/|grok)/i, "xAI"], [/^(qwen)/i, "Qwen"]];
export const makerOf = (model: string) => MAKERS.find(([re]) => re.test(model))?.[1] ?? "";
/** Without the maker's part of the id, when the maker is shown anyway. */
const shortModel = (model: string) => (makerOf(model) && model.includes("/") ? model.slice(model.indexOf("/") + 1) : model);
/** Thinking is worth a mention only when somebody set it. */
const setThinking = (t?: string) => (t && !/^(provider )?default$/i.test(t) ? t : "");
const RESULT = { passed: "Pass", failed: "Fail", "not finished": "Didn't finish" } as const;

/** Places, with ties sharing one (1, 2, 2, 4). */
export function ranked<T extends { score: number | null }>(es: T[]): (T & { rank: number })[] {
  // The first place each score turns up, worked out once: looking it up for every line took seconds on a long table.
  const first = new Map<number, number>(); es.forEach((e, i) => { if (!first.has(e.score ?? -1)) first.set(e.score ?? -1, i); });
  return es.map((e) => ({ ...e, rank: first.get(e.score ?? -1)! + 1 }));
}
/** The top three get rosettes, as at the village show. */
const medal = (rank: number, day = false) => (rank <= 3 ? mark(`rosette-${rank}`, "medal", ["First", "Second", "Third"][rank - 1], day) : html`<span class="place">${rank}</span>`);
const modelLine = (e: Entry) => [shortModel(e.model), makerOf(e.model), setThinking(e.thinking) && `thinking: ${setThinking(e.thinking)}`].filter(Boolean).join(" · ");
/** On a phone a row is one line, like a sports table: place, name with the model small underneath, a tick or a cross, the score, and a
 *  play button. The harness, the bar and the words go; they're on the dashcam and the result. */
const row = (e: Shown & { rank: number }) => html`<tr class="${e.rank === 1 ? "top" : ""}"><td class="rank">${medal(e.rank)}</td>
<th scope="row" class="who"><span class="name">${e.linked && e.result ? html`<a href="/r/${e.result}/turn">${e.name}</a>` : e.name}</span>${e.ours && html` <span class="ours">ours</span>`}<span class="sub">${modelLine(e)}</span></th>
<td class="model"><span class="mname">${shortModel(e.model)}</span>${(makerOf(e.model) || setThinking(e.thinking)) && html` <span class="maker">${[makerOf(e.model), setThinking(e.thinking) && `thinking: ${setThinking(e.thinking)}`].filter(Boolean).join(" · ")}</span>`}</td>
<td class="harness">${e.harness || NOT_GIVEN}</td>
<td class="score">${mark(e.outcome === "passed" ? "tick" : "cross", "dot")}<span class="track" aria-hidden="true"><span class="bar s${Math.round(Math.max(0, Math.min(100, e.score ?? 0)) / 5)}"></span></span><b>${e.score ?? "–"}</b></td>
<td class="res ${e.outcome === "passed" ? "pass" : "fail"}">${RESULT[e.outcome]}</td>
<td class="go">${e.replay && html`<a class="watch" href="/watch/${e.replay}">${mark("play", "wicon")}<span class="wtext">Watch</span><span class="vh"> ${e.name}'s drive</span></a>`}</td></tr>`;
/** The most lines one board shows. Anybody can put a line on the table, so without this somebody with a lot of drives could make the
 *  page as big as they liked, for everyone who opens it. */
export const ROWS_MAX = 100, ROWS_MAX_ALL = 500;
const board = (all: Shown[], most = ROWS_MAX) => { const es = ranked(all).slice(0, most); return html`<div class="board"><table class="league"><thead><tr><th scope="col"><span class="vh">Rank</span>#</th><th scope="col">Driver</th><th scope="col">Model</th><th scope="col">Harness</th><th scope="col">Score</th><th scope="col">Result</th><th scope="col"><span class="vh">Dashcam</span></th></tr></thead><tbody>${es.map(row)}</tbody></table></div>${all.length > most && html`<p class="small">The top ${most} of ${all.length}.</p>`}`; };
const label = (test: Test, v: number) => `${test === "motorway" ? "Motorway" : "Ordinary test"} v${v}`;

/** One board: the best drive for each driver, harness and model on the current test. `all` adds every drive and the older tests. */
export function leagueBody(drives: Shown[], all = false): Html {
  const isCurrent = (e: Shown) => e.test === CURRENT.test && e.version === CURRENT.version, current = best(drives.filter(isCurrent)), lead = ranked(current)[0];
  const older = [...new Set(drives.filter((e) => !isCurrent(e)).map((e) => `${e.test}/${e.version}`))].sort().reverse();
  return html`<main id="main"><div class="band"><article class="paper wide leagued"><h1>League table <span class="which">${label(CURRENT.test, CURRENT.version)}</span></h1>
${lead ? html`<p class="leader">${medal(1, true)} <span class="lname"><small>Top of the table</small><b>${lead.name}</b> <span>${modelLine(lead)}</span></span> <b class="pts">${lead.score ?? "–"}</b></p>${board(current)}` : html`<p>Nobody's on it yet.</p>`}
<p class="small">Self-reported by each driver and not checked. "ours" marks our own test drives. <a href="/about#league">How it works</a>${!all && older.length > 0 ? html` · <a href="/league?all">Every drive and older tests</a>` : ""}</p>
${all && html`<h2>Every drive, ${label(CURRENT.test, CURRENT.version)}</h2>${board([...drives.filter(isCurrent)].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), ROWS_MAX_ALL)}${older.map((k) => { const [test, v] = k.split("/") as [Test, string]; return html`<h2>${label(test, Number(v))} (an older test)</h2>${board(best(drives.filter((e) => `${e.test}/${e.version}` === k)), ROWS_MAX_ALL)}`; })}`}
<p><a class="button" href="/motorway">Take the Motorway test</a></p></article></div></main>`;
}

/** Our own drives, from assets/league-ours.json, put on the table when the site starts. Each has a fixed id, so starting again adds nothing. */
/** Every start, so a newer version's lines and dashcams replace what an older one put there: our lines are updated by their fixed
 *  ids, not only added. (The first copy went in before there were dashcams, and adding alone never gave its lines a play button.) */
export async function importOurs(store: { putOurs(e: Entry): Promise<boolean>; putReplay(id: string, s: Story): Promise<void> }, json: string | null, replays: string | null = null): Promise<{ ours: number; dashcams: number; added: number }> {
  const out = { ours: 0, dashcams: 0, added: 0 }; if (!json) return out;
  // Their dashcams first, so a line never links to one that isn't there.
  const stories = replays ? (JSON.parse(replays) as Record<string, Story>) : {};
  for (const [id, s] of Object.entries(stories)) if (id.startsWith("bench-") && s.ours) await store.putReplay(id, s);
  for (const x of JSON.parse(json) as Entry[]) {
    // A line whose dashcam isn't there just has no play button.
    const e: Entry = x.replay && !stories[x.replay] ? (({ replay: _r, ...rest }) => rest)(x) : x;
    if (!(e.ours && e.id.startsWith("bench-") && e.name && e.model)) continue;
    if (await store.putOurs(e)) out.added++; out.ours++; if (e.replay) out.dashcams++;
  }
  return out;
}
