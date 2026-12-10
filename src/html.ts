// A tiny template tag that escapes everything unless it's already marked as safe HTML.

export class Html { constructor(readonly text: string) {} toString() { return this.text; } }

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

type Part = Html | string | number | false | null | undefined | Part[];
const show = (p: Part): string =>
  p instanceof Html ? p.text : Array.isArray(p) ? p.map(show).join("") : p === false || p == null ? "" : escape(String(p));

export const html = (strings: TemplateStringsArray, ...parts: Part[]) =>
  new Html(strings.reduce((out, s, i) => out + show(parts[i - 1]) + s));
/** Only for markup written in this project (drawings). Never for anything from outside. */
export const raw = (text: string) => new Html(text);
