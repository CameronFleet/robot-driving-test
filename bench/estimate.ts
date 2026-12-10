// What a drive is likely to cost, before anything is sent to a model. Prices come from OpenRouter's public list of models (no key needed);
// the shape of a drive comes from our own drive logs, or from the defaults below.
//
// It's a model of a drive, not a measurement: how much a model writes each turn, and how many requests it makes, differ from model to
// model, and reasoning models write a good deal more. Treat it as the right size, not the right number.

/** Dollars a token. `over` is the dearer rate some models charge once a prompt is long enough. */
export interface Price { prompt: number; completion: number; read?: number; write?: number; over?: { min: number; prompt: number; completion: number; read?: number; write?: number } }
/** How a drive goes: tokens in a page as the model sees it, what it writes each turn, how many requests a turn, and how many in all. */
export interface Profile { pageTokens: number; /** Billed as output each turn, reasoning included. */ outPerTurn: number; /** What stays in the conversation from each turn: its words and its requests. Earlier reasoning isn't sent again as input. */ keptPerTurn: number; requestsPerTurn: number; requests: number; base: number }

/** Measured on 8 and 9 December 2026: pages from three careful scripted Motorway drives through cleanPage average 3,678 characters,
 *  and HTML comes to about 2.4 characters a token (from the first OpenRouter drive's token counts), so about 1,550 tokens. Haiku wrote
 *  about 2,200 tokens a turn, nearly all of it reasoning, kept about 150 (its requests), and made 3.1 requests a turn. Opus made about 140 requests to finish in Claude Code, and the careful
 *  script about 260, so 150 is a fair middle and 250 a long drive. The brief and the tool come to about 900. */
export const PROFILE: Profile = { pageTokens: 1550, outPerTurn: 2200, keptPerTurn: 150, requestsPerTurn: 3.1, requests: 150, base: 900 };
export const CHARS_PER_TOKEN = 2.4, STUB_TOKENS = 30;

const n = (x: unknown) => (x === undefined || x === null || x === "" ? undefined : Number(x));
export function priceOf(m: { pricing: Record<string, unknown> }): Price {
  const p = m.pricing, o = (p["overrides"] as Record<string, unknown>[] | undefined)?.[0];
  return { prompt: n(p["prompt"])!, completion: n(p["completion"])!, ...(n(p["input_cache_read"]) ? { read: n(p["input_cache_read"]) } : {}), ...(n(p["input_cache_write"]) ? { write: n(p["input_cache_write"]) } : {}),
    ...(o ? { over: { min: n(o["min_prompt_tokens"])!, prompt: n(o["prompt"])!, completion: n(o["completion"])!, ...(n(o["input_cache_read"]) ? { read: n(o["input_cache_read"]) } : {}), ...(n(o["input_cache_write"]) ? { write: n(o["input_cache_write"]) } : {}) } } : {}) };
}
export async function prices(fetcher: typeof fetch = fetch): Promise<Map<string, Price>> {
  const r = await fetcher("https://openrouter.ai/api/v1/models"); if (!r.ok) throw new Error(`OpenRouter's list of models: ${r.status}`);
  return new Map(((await r.json()) as { data: { id: string; pricing: Record<string, unknown> }[] }).data.map((m) => [m.id, priceOf(m)]));
}

/** The shape of past drives, from their logs. Pages are counted by their characters where the log has them. */
export function profileFrom(lines: string[], base: Profile = PROFILE): Profile {
  let turns = 0, out = 0, kept = 0, requests = 0, chars = 0, sized = 0;
  for (const l of lines) { let e: Record<string, unknown>; try { e = JSON.parse(l); } catch { continue; } if (e["turn"]) { turns++; out += Number((e["usage"] as { out?: number })?.out ?? 0); const x = e["lengths"] as { content?: number; calls?: number[] } | undefined; kept += x ? ((x.content ?? 0) + (x.calls ?? []).reduce((a, b) => a + b, 0)) / CHARS_PER_TOKEN + 20 * (x.calls?.length ?? 0) : base.keptPerTurn; } if (e["step"] && !e["refused"]) { requests++; if (typeof e["chars"] === "number") { chars += e["chars"]; sized++; } } }
  if (turns < 5) return base;
  return { ...base, outPerTurn: Math.round(out / turns), keptPerTurn: Math.round(kept / turns), requestsPerTurn: Math.max(1, requests / turns), ...(sized >= 10 ? { pageTokens: Math.round(chars / sized / CHARS_PER_TOKEN) } : {}) };
}

/** One drive, turn by turn: the conversation grows, old pages are cut to a line in batches, and what was sent before is read from the
 *  cache where the model has one. `explicit`: the cache is asked for and writing to it costs extra (Anthropic). */
export function simulate(p: Profile, price: Price, o: { keep: number; batch: number; explicit: boolean; /** False where the provider only caches when each message asks, which the loop doesn't do (Qwen). */ caches?: boolean }) {
  const turns = Math.ceil(p.requests / p.requestsPerTurn), caches = price.read !== undefined && o.caches !== false;
  let cost = 0, tokensIn = 0, cached = 0, peak = 0, prev = 0, prevStub = 0;
  for (let t = 0; t < turns; t++) {
    const pages = Math.min(p.requests, Math.round(t * p.requestsPerTurn)), stub = o.keep ? Math.max(0, Math.floor((pages - o.keep) / o.batch) * o.batch) : 0;
    const ctx = Math.round(p.base + t * p.keptPerTurn + (pages - stub) * p.pageTokens + stub * STUB_TOKENS);
    // Cutting pages changes the conversation from the first page cut, so the cache only holds what came before it.
    const hit = !caches || t === 0 ? 0 : stub === prevStub ? prev : Math.round(p.base + prevStub * STUB_TOKENS + (prevStub / p.requestsPerTurn) * p.keptPerTurn);
    const r = price.over && ctx >= price.over.min ? price.over : price;
    cost += hit * (r.read ?? r.prompt) + (ctx - hit) * (o.explicit && r.write ? r.write : r.prompt) + p.outPerTurn * r.completion;
    tokensIn += ctx; cached += hit; peak = Math.max(peak, ctx); prev = ctx; prevStub = stub;
  }
  return { cost, turns, tokensIn, cached, peak };
}
