import { rude } from "./driver";
// A driver's own account of a drive: what it said or thought, line by line, added afterwards by whoever holds the car's link.
// Only text, only so much, scrubbed of anything that looks private before it's kept, and placed against the site's own timestamps.
export const SESSION_MAX = 200_000, LINE_MAX = 1000, LINES_MAX = 2000;
export const REMOVED = "[removed]";
export interface Said { t: number; text: string }

/** Things that mustn't be kept, whatever they're doing in a transcript. The car's own link first, as it's what the transcript will have most. */
const PRIVATE: RegExp[] = [
  /(?:https?:\/\/)?[\w.:[\]-]*\/t\/[a-z0-9]{25}[^\s"'`<>)]*/gi,
  /\bBearer\s+[A-Za-z0-9._~+/-]{8,}=*/gi,
  /\b(?:sk|pk|rk)-(?:[A-Za-z0-9]+-)*[A-Za-z0-9_-]{16,}/g, /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_[A-Za-z0-9_]{20,}/g, /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bxox[abpors]-[A-Za-z0-9-]{10,}/g, /\bAIza[0-9A-Za-z_-]{30,}/g, /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g,
  /\b[a-f0-9]{32,}\b/gi, /(?<![A-Za-z0-9+/])(?=[A-Za-z0-9+/]*\d)(?=[A-Za-z0-9+/]*[A-Z])(?=[A-Za-z0-9+/]*[a-z])[A-Za-z0-9+/]{40,}={0,2}/g,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /(?:\/Users|\/home|\/root|\/private|\/var|\/tmp|\/etc|\/opt|\/Volumes|~)\/[^\s"'`<>]*/g, /\b[A-Za-z]:\\[^\s"'`<>]*/g,
  /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, /\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi, /\blocalhost(?::\d+)?\b/gi,
  /(?<![\w-])\+\d[\d\s().-]{7,}\d\b/g, /\b0\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g, /\(\d{3}\)\s?\d{3}[\s-]\d{4}\b/g, /\b\d{3}-\d{3}-\d{4}\b/g,
];
/** Takes out anything that looks private, and turns links into bare text. Says how many it took out. */
export function scrub(s: string): { text: string; removed: number } {
  let removed = 0, text = s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ");
  for (const re of PRIVATE) text = text.replace(re, () => { removed++; return REMOVED; });
  text = text.replace(/\b(?:https?|ftp|file):\/\/+/gi, "").replace(/\bwww\./gi, "");
  return { text, removed };
}

type When = { abs: number } | { rel: number };
function when(x: unknown): When | null {
  if (typeof x === "number" && Number.isFinite(x) && x >= 0) return { rel: x * 1000 };
  if (typeof x !== "string") return null;
  const s = x.trim(); if (/^\d+(\.\d+)?$/.test(s)) return { rel: Number(s) * 1000 };
  const ms = /^\d{4}-\d\d-\d\dT/.test(s) ? Date.parse(s) : NaN; return Number.isNaN(ms) ? null : { abs: ms };
}
/** A JSON array of {time, text} (or {t, text}, or [time, text]), or lines of "time<TAB>text". Anything else is skipped. */
export function parseSession(body: string): { lines: { at: When; text: string }[]; skipped: number } | { error: string } {
  if (body.length > SESSION_MAX) return { error: `That's more than ${SESSION_MAX / 1000} KB. Please send a shorter one.` };
  const out: { at: When; text: string }[] = []; let skipped = 0;
  const take = (time: unknown, text: unknown) => { const at = when(time); if (!at || typeof text !== "string" || !text.trim()) { skipped++; return; } out.push({ at, text: [...text.trim()].slice(0, LINE_MAX).join("") }); };
  if (body.trimStart().startsWith("[")) {
    let list: unknown; try { list = JSON.parse(body); } catch { return { error: "That looks like JSON, but it doesn't read as JSON." }; }
    if (!Array.isArray(list)) return { error: "The JSON should be a list." };
    for (const x of list) if (Array.isArray(x)) take(x[0], x[1]); else if (x && typeof x === "object") { const o = x as Record<string, unknown>; take(o["time"] ?? o["t"], o["text"]); } else skipped++;
  } else for (const line of body.split(/\r?\n/)) { if (!line.trim()) continue; const i = line.indexOf("\t"); if (i < 0) { skipped++; continue; } take(line.slice(0, i), line.slice(i + 1)); }
  if (out.length > LINES_MAX) { skipped += out.length - LINES_MAX; out.length = LINES_MAX; }
  return { lines: out, skipped };
}
/** Each line goes on the nearest moment the site itself recorded, so the site's timestamps stay the record. `offset` (seconds)
 *  moves them all, for a clock that's out. */
export function alignSession(lines: { at: When; text: string }[], started: number, moments: number[], offset = 0): { kept: Said[]; removed: number } {
  let removed = 0; const sorted = [...moments].sort((a, b) => a - b), last = sorted.at(-1) ?? 0;
  const kept = lines.map((l) => {
    const raw = ("abs" in l.at ? l.at.abs - started : l.at.rel) + offset * 1000, t = Math.max(0, Math.min(last, raw));
    const near = sorted.reduce((b, m) => (Math.abs(m - t) < Math.abs(b - t) ? m : b), sorted[0] ?? 0), s = scrub(l.text); removed += s.removed;
    // It's shown to anyone on the dashcam, so a line with a slur in it goes, like a name would.
    if (rude(s.text)) { removed++; return { t: near, text: REMOVED }; }
    return { t: near, text: s.text };
  }).sort((a, b) => a.t - b.t);
  return { kept, removed };
}
