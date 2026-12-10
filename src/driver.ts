// Who's driving, as the driver says: a name, and for a robot, what it runs in (the harness), which model, and how hard it was told to
// think. All of it is self-reported, short and plain, and shown as typed, escaped like everything else.
import { html } from "./html";
import { cleanName, NAME_MAX } from "./name";

export interface Who { harness?: string; model?: string; thinking?: string }
export const WHO_FIELDS: [keyof Who, string, string, number][] = [
  ["harness", "What it runs in", "Claude Code, Codex CLI, Cursor, our own loop…", 40],
  ["model", "Which model, exactly", "claude-opus-5.5, openai/gpt-6.2-sol…", 60],
  ["thinking", "How hard it was told to think", "none, low, medium, high, provider default…", 24],
];
const UNSEEN = /\p{Default_Ignorable_Code_Point}|\p{Cf}|\p{Cc}/gu;
/** Model ids have slashes, dots and colons, so those are allowed. Anything that looks like a link isn't kept. */
function cleanField(s: string, max: number): string | undefined {
  const flat = s.replace(UNSEEN, "").normalize("NFKC").replace(UNSEEN, "").replace(/[^\p{L}\p{M}\p{Nd} ._:/@+()'-]/gu, " ").replace(/\s+/g, " ").trim();
  const cut = [...flat].slice(0, max).join("").trim();
  if (!cut || /:\/\/|\bwww\.|\.(com|net|org|info|xyz|ru|cn|io|ly|gg|me|link|click|top)\b/i.test(cut) || blocked(cut)) return undefined;
  return cut;
}
export function cleanWho(get: (name: string) => string | null): Who {
  const who: Who = {};
  for (const [k, , , max] of WHO_FIELDS) { const v = cleanField(get(k) ?? "", max); if (v) who[k] = v; }
  return who;
}
export const NOT_GIVEN = "not given";

// A short list of slurs and abuse, so the result page and the league table stay fit for a family. It can't catch everything, and isn't
// meant to: it's the obvious ones, in plain spelling or with the usual swaps. Short words only count as whole words, so Scunthorpe,
// Hancock and grapes are fine.
const ANYWHERE = ["fuck", "nigger", "nigga", "faggot", "wanker", "motherf", "whore", "hitler", "kike", "retard", "bollock", "shitt", "dickhead"];
const WHOLE = ["shit", "cunt", "twat", "prick", "dick", "cock", "pussy", "slut", "bitch", "bastard", "fag", "fags", "spaz", "spastic", "paki", "chink", "gook", "coon", "wog", "dyke", "tranny", "rape", "rapist", "nazi", "kys", "piss", "arse", "arsehole", "asshole", "tosser", "bellend", "nonce"];
const SWAPS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };
export function blocked(s: string): boolean {
  const plain = s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[013457@$!]/g, (c) => SWAPS[c]!);
  const words = plain.split(/[^a-z]+/).filter(Boolean), joined = words.join("");
  return ANYWHERE.some((w) => joined.includes(w)) || words.some((w) => WHOLE.includes(w) || WHOLE.includes(w.replace(/(e?s)$/, "")));
}
/** The same list, a word at a time, for longer text such as a driver's own account, where joining every word together would find
 *  words that aren't there ("fish it takes"). */
export function rude(s: string): boolean {
  const words = s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[013457@$!]/g, (c) => SWAPS[c]!).split(/[^a-z]+/).filter(Boolean);
  return words.some((w) => ANYWHERE.some((a) => w.includes(a)) || WHOLE.includes(w) || WHOLE.includes(w.replace(/(e?s)$/, "")));
}
/** A name that's fit to show, or null if it isn't. */
export function nameOrNull(typed: string): string | null { const n = cleanName(typed); return blocked(n) ? null : n; }

/** The three extra boxes on a robot's start form. */
export const whoBoxes = (id: string) => html`<details class="who"><summary>For the league table (optional)</summary><p>All of it's as you say, and goes on the result. Leave any of it empty.</p>${WHO_FIELDS.map(([k, label, eg, max]) => html`<label for="${id}-${k}">${label}</label><input id="${id}-${k}" name="${k}" maxlength="${max}" autocomplete="off" placeholder="${eg}">`)}<label class="tick" for="${id}-replay"><input type="checkbox" id="${id}-replay" name="replay" value="yes" checked> Let people watch a replay of the drive</label><p class="small">It's on the league table if you give a name and a model, and the town is a new one.</p></details>`;
export { NAME_MAX };
