// A very small browser with no JavaScript. It sees only what the server sends: it follows real links
// and submits real forms with whatever defaults they came with, like a person pressing buttons.

import { createApp, type Options } from "../src/app";
import { MemoryStore, type Store } from "../src/store";

const root = new URL("..", import.meta.url).pathname;
const read = async (p: string) => { const f = Bun.file(root + p); return (await f.exists()) ? new Uint8Array(await f.arrayBuffer()) : null; };
export const fonts = async () => ({ sign: (await read("assets/HammersmithOne.ttf"))!, hand: (await read("assets/PatrickHand.ttf"))! });

export function site(opts: Partial<Options> & { at?: { now: number } } = {}) {
  const store: Store = opts.store ?? new MemoryStore(), at = opts.at ?? { now: 1_000_000 };
  const app = createApp({ store, asset: (n) => read(`public/${n}`), fonts, now: () => (at.now += 1000), ...opts });
  return { app, store, at };
}

const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const plain = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (e) => entities[e]!);
/** Text as it reads, with a line for each block. */
export const textOf = (h: string) => plain(h.replace(/<(svg|head|script|style)[\s\S]*?<\/\1>/g, " ").replace(/<\/(p|li|h\d|dt|dd|tr|legend|label|button|option|td|th|summary)>|<br>/g, "\n").replace(/<[^>]+>/g, "")).replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
const attrs = (tag: string) => { const a: Record<string, string> = {}; for (const [, k, , v] of tag.matchAll(/([a-z-]+)(="([^"]*)")?/g)) a[k!] = plain(v ?? ""); return a; };

export interface Form { action: string; method: string; fields: [string, string][]; buttons: { text: string; name?: string; value?: string }[]; html: string }

export class Visitor {
  url = "/"; status = 0; html = ""; text = ""; hops: string[] = [];
  constructor(readonly app: (r: Request) => Promise<Response>, readonly origin = "http://test.example") {}

  async send(path: string, init: RequestInit = {}): Promise<this> {
    let next = new URL(path, this.origin + this.url);
    let res = await this.app(new Request(next, init));
    this.hops = [];
    for (let n = 0; res.status === 303; n++) {
      if (n > 5) throw new Error(`Going round in circles at ${next}`);
      next = new URL(res.headers.get("location")!, next); this.hops.push(next.pathname);
      res = await this.app(new Request(next));
    }
    this.url = next.pathname + next.search; this.status = res.status; this.html = await res.text(); this.text = textOf(this.html);
    return this;
  }
  open(path: string) { return this.send(path); }

  links() { return [...this.html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map(([, a, inner]) => ({ href: attrs(a!)["href"]!, text: textOf(inner!) || (attrs(a!)["aria-label"] ?? "") })); }
  click(text: string | RegExp) {
    const l = this.links().find((x) => (typeof text === "string" ? x.text.includes(text) : text.test(x.text)));
    if (!l) throw new Error(`No link "${text}" at ${this.url}:\n${this.text}`);
    return this.open(l.href);
  }

  forms(): Form[] {
    return [...this.html.matchAll(/<form ([^>]*)>([\s\S]*?)<\/form>/g)].map(([, f, inner]) => {
      const a = attrs(f!), fields: [string, string][] = [];
      for (const [, tag, rest] of inner!.matchAll(/<(input|select) ([^>]*)>/g)) {
        const i = attrs(rest!);
        if (tag === "input") { if (i["name"] && (!["radio", "checkbox"].includes(i["type"]!) || "checked" in i)) fields.push([i["name"], i["value"] ?? ""]); continue; }
        const body = inner!.slice(inner!.indexOf(`<select ${rest}>`)), options = [...body.slice(0, body.indexOf("</select>")).matchAll(/<option([^>]*)>([^<]*)/g)].map(([, o, t]) => ({ ...attrs(o!), text: plain(t!) }) as Record<string, string>);
        const on = options.find((o) => "selected" in o) ?? options[0]!;
        fields.push([i["name"]!, on["value"] ?? on["text"]!]);
      }
      const buttons = [...inner!.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map(([, b, t]) => { const x = attrs(b!); return { text: textOf(t!).replace(/\n/g, " "), ...(x["name"] ? { name: x["name"], value: x["value"]! } : {}) }; });
      return { action: a["action"]!, method: a["method"] ?? "get", fields, buttons, html: inner! };
    });
  }

  /** Press a button. `set` changes fields first; null unticks a box or clears a choice. */
  press(button: string | RegExp, set: Record<string, string | null> = {}) {
    for (const f of this.forms()) {
      const b = f.buttons.find((x) => (typeof button === "string" ? x.text.includes(button) : button.test(x.text)));
      if (!b) continue;
      for (const k of Object.keys(set)) if (!f.html.includes(`name="${k}"`)) throw new Error(`No field "${k}" in the form with "${b.text}"`);
      const body = new URLSearchParams([...f.fields.filter(([k]) => !(k in set)), ...Object.entries(set).flatMap(([k, v]): [string, string][] => (v === null ? [] : [[k, v]])), ...(b.name ? [[b.name, b.value!] as [string, string]] : [])]);
      return f.method === "post" ? this.send(f.action, { method: "POST", body }) : this.open(`${f.action}?${body}`);
    }
    throw new Error(`No button "${button}" at ${this.url}:\n${this.text}`);
  }
  /** The value of the choice whose words match. */
  choice(name: string, words: RegExp): string {
    for (const [, i, label] of this.html.matchAll(/<label class="pick"><input ([^>]*)><span>([\s\S]*?)<\/span><\/label>/g)) if (attrs(i!)["name"] === name && words.test(textOf(label!))) return attrs(i!)["value"]!;
    throw new Error(`No choice like ${words} for "${name}" at ${this.url}`);
  }
}
/** The sheet's address, from the parked car or from any page about it. */
export const resultUrl = (v: Visitor) => { const to = v.links().find((l) => l.text === "Go on, then")?.href ?? v.url; const id = /^\/r\/(\w{25})/.exec(to)?.[1]; if (!id) throw new Error(`No result at ${v.url}:\n${v.text}`); return `/r/${id}`; };
