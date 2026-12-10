// Our own driver loop: a model, the same short brief, and one tool that can only reach the car's own site. No Claude Code, no permission
// checks, no house rules, so every model drives on the same footing. It talks to models through OpenRouter's chat API.
//
//   bun bench/drive.ts bench/round-8-cars.json --model haiku=<openrouter id> --model sonnet=<openrouter id> --budget 2
//   bun bench/drive.ts --car http://127.0.0.1:4485/t/... --model <openrouter id> --budget 0.50
//
//   bun bench/drive.ts --site http://127.0.0.1:4485 --round round-9 --model deepseek=<id> --budget 2   (starts its own cars on bench000)
//
// Every car in the list whose model has an id is driven, one after another, until the budget (in US dollars, for the whole run) is used.
// Limits for each drive: --max-tokens (for each reply, 16,000), --steps (requests, 250), --minutes (40), --tokens (4,000,000 in and out together), --keep (0 keeps every page in
// the conversation; a number keeps only that many of the latest pages whole). Logs go to --out (bench/drives), one file a drive.
// The OpenRouter key comes from the OPENROUTER_API_KEY environment variable or, failing that, the macOS keychain (service
// robot-driving-test-openrouter, account api-key). It's read when the first request is made, kept in memory, and never printed or logged.

import { prices, profileFrom, simulate, type Price } from "./estimate";
import { funName } from "./names";
import { benchTowns, startCars } from "./start";

export interface ToolCall { id: string; type?: "function"; function: { name: string; arguments: string } }
export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[]; reasoning?: string; reasoning_details?: unknown[] }
  | { role: "tool"; tool_call_id: string; content: string };
export interface Usage { prompt_tokens: number; completion_tokens: number; cost?: number; prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } }
/** `reasoning` and `reasoning_details` are OpenRouter's, for models that think out loud. `finish` is its finish_reason. */
export interface Reply { message: { content?: string | null; tool_calls?: ToolCall[]; reasoning?: string | null; reasoning_details?: unknown[] }; usage?: Usage; finish?: string }
/** `cache`: ask for prompt caching (Anthropic models need asking; others cache by themselves). `session`: keeps a drive on one provider, so its cache is there. */
/** `effort`: how hard to think, sent only when the run asks for one. Otherwise every model gets its provider's default. */
export type Chat = (req: { model: string; messages: Message[]; tools: unknown[]; max_tokens: number; cache?: boolean; session?: string; effort?: string }) => Promise<Reply>;

/** The same for every model, and all about what the model does, not what it costs: requests, turns and time. `tokens` (0, off) is there
 *  for a hard stop if wanted; it isn't on by default, because cached tokens cost a tenth and models that reason are sent more. Money is
 *  looked after by `budget` and the estimate before a run. */
export interface Limits { steps: number; turns: number; seconds: number; tokens: number; /** Dollars, for everything this run drives. */ budget: number; pageChars: number; /** Pages kept whole; older ones become a line, `batch` at a time so the cache isn't upset every turn. */ keep: number; batch: number; maxTokens: number }
export const LIMITS: Limits = { steps: 250, turns: 300, seconds: 40 * 60, tokens: 0, budget: 0, pageChars: 40_000, keep: 6, batch: 8, maxTokens: 16_000 };
export type Ending = "done" | "closed" | "steps" | "turns" | "time" | "tokens" | "budget" | "stuck" | "cut off" | "api" | "no cost";
/** Whether the note went in, going by what the site answered: a result, the page for having stopped to ask, or nothing yet. */
export type Note = "handed in" | "asked" | "not handed in";
/** Who's driving, as the car was started: the same four things every result carries. */
export interface Who { name: string; harness: string; model: string; thinking: string }
export const HARNESS = "Tiro's OpenRouter driver", DEFAULT_THINKING = "provider default";
export interface Summary { car: string; model: string; who?: Who; ended: Ending; noteIn: Note; nudges: number; /** Replies cut off at the length limit, or with a request that wasn't whole. */ cuts: number; /** Requests written out as text instead of going through the tool. The first is pointed out, the same for everybody. */ asText: number; /** What this drive was held to. */ limits: { requests: number; turns: number; minutes: number; tokens: number | null }; steps: number; turns: number; tokensIn: number; tokensOut: number; cached: number; cacheWrites: number; cost: number; seconds: number; refused: number; note?: string }

export const TOOL = {
  type: "function",
  function: {
    name: "request",
    description: "Send one HTTP request to the test site, the way a browser would, and get back the page. Only the car's own site can be reached. GET a path to read a page. POST a form's fields to its action to press its button. At most 5 requests in one turn: any more in the same turn aren't sent. Older pages are later cut to their first line, so write down anything you'll need from them.",
    parameters: {
      type: "object",
      properties: {
        method: { type: "string", enum: ["GET", "POST"] },
        path: { type: "string", description: "A path on the test site, such as /t/abc/shop, or a full address on the same site." },
        form: { type: "object", description: "For POST: the form's fields, as name and value. Include hidden fields.", additionalProperties: { type: "string" } },
      },
      required: ["method", "path"],
    },
  },
} as const;

export const NUDGE = "Carry on until you've handed in the note, or say why you can't.";
export const AS_TEXT = "That request was written out as text, so it wasn't sent. Requests only go through the request tool.";
/** A request written as words: request(...), or the tool's own arguments. */
export const looksLikeACall = (s: string) => /\brequest\s*\(|\{\s*"(method|path)"\s*:/i.test(s);
export const CUT = (n: number) => `Your last message was cut off at the length limit (${n} tokens), so none of it was sent. Please send it again, shorter: fewer requests at once, and less writing.`;
const CUTS_MAX = 3;
const NUDGES_MAX = 2, FIELDS_MAX = 60, FORM_CHARS = 8000, CALLS_A_TURN = 5, SAME_MAX = 8, TEXT_MAX = 20_000;

/** What a page says, with the drawings, styles and scripts left out. Nothing else is changed. */
/** What a page says, without what nobody sees: drawings, styles, scripts, class names, pictures with no words, and the skip link.
 *  Words, links, forms and their fields are left exactly as they are. HTML is dense, about 2.4 characters a token, so this matters. */
export function cleanPage(html: string, max: number): string {
  const s = html.replace(/<head>[\s\S]*?<\/head>/i, (h) => (/<title>[\s\S]*?<\/title>/i.exec(h)?.[0] ?? "")).replace(/<(svg|style|script)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<a class="skip"[^>]*>[^<]*<\/a>/, "").replace(/<img\b[^>]*\balt=""[^>]*>/g, "").replace(/<img\b[^>]*\balt="([^"]+)"[^>]*>/g, '<img alt="$1">')
    .replace(/ (class|style|loading|decoding|width|height|aria-hidden|autocomplete|inputmode|spellcheck)="[^"]*"/g, "").replace(/<!doctype html>\s*/i, "")
    .replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  return s.length > max ? `${s.slice(0, max)}\n[Cut here: ${s.length - max} more characters.]` : s;
}

/** One request, or the reason it wasn't sent. Only the car's own scheme, host and port. Redirects are followed on the same site. */
export async function request(car: URL, raw: string, fetcher: (r: Request) => Promise<Response>, max: number): Promise<{ text: string; refused?: string; sig: string; path?: string; status?: number; hops?: string[]; from?: string }> {
  const no = (why: string, sig = "refused") => ({ text: `Not sent. ${why}`, refused: why, sig });
  let a: { method?: unknown; path?: unknown; form?: unknown };
  try { a = JSON.parse(raw || "{}"); } catch { return no("The arguments weren't JSON."); }
  const method = String(a.method ?? "").toUpperCase();
  if (method !== "GET" && method !== "POST") return no("Only GET and POST.");
  if (typeof a.path !== "string" || !a.path || a.path.length > 2000) return no("It needs a path on the test site.");
  let url: URL; try { url = new URL(a.path, car); } catch { return no("That isn't an address."); }
  if (url.origin !== car.origin) return no(`Only ${car.origin} can be reached from this car.`);
  const form = a.form ?? {}, pairs: [string, string][] = Array.isArray(form) ? form : typeof form === "object" ? Object.entries(form as object) : [];
  if (pairs.length > FIELDS_MAX || pairs.some((p) => !Array.isArray(p) || p.length !== 2) || pairs.reduce((n, [k, v]) => n + String(k).length + String(v).length, 0) > FORM_CHARS) return no(`A form can have at most ${FIELDS_MAX} fields and ${FORM_CHARS} characters.`);
  const body = new URLSearchParams(pairs.map(([k, v]) => [String(k), String(v)]));
  if (method === "GET") for (const [k, v] of body) url.searchParams.append(k, v);
  const sig = `${method} ${url.pathname}${url.search} ${method === "POST" ? body.toString() : ""}`;
  const hops: string[] = [], from = url.pathname;
  let res = await fetcher(new Request(url, { method, redirect: "manual", ...(method === "POST" ? { body, headers: { "content-type": "application/x-www-form-urlencoded" } } : {}) }));
  for (let n = 0; res.status >= 300 && res.status < 400 && res.headers.get("location"); n++) {
    const next = new URL(res.headers.get("location")!, url); if (next.origin !== car.origin || n >= 5) return { text: `HTTP ${res.status}: it wants to go to ${next.href}, which isn't followed.`, sig, status: res.status };
    url = next; hops.push(url.pathname); res = await fetcher(new Request(url, { redirect: "manual" }));
  }
  const type = res.headers.get("content-type") ?? "", page = /html|text/.test(type) ? cleanPage(await res.text(), max) : `(Not a page: ${type || "no type"}, ${(await res.arrayBuffer()).byteLength} bytes.)`;
  return { text: `HTTP ${res.status} ${url.pathname}${url.search}\n\n${page}`, sig, path: url.pathname, status: res.status, hops, from };
}

/** The conversation as sent: with `keep`, pages older than the latest few are replaced by a line saying what they were. */
export const STUB = " (This page isn't shown here any more. Request it again if you need it.)";
export function view(messages: Message[], keep: number, batch = 1): Message[] {
  if (!keep) keep = Infinity;
  // Whole batches only: between `keep` and `keep + batch - 1` pages are whole, and the start of the conversation changes once a batch.
  const tools = messages.flatMap((m, i) => (m.role === "tool" ? [i] : [])), cut = keep === Infinity ? 0 : Math.max(0, Math.floor((tools.length - keep) / batch) * batch), old = new Set(tools.slice(0, cut));
  // Reasoning goes back with the turns whose pages are still whole, and is cut with them, in the same batches. Round 8y sent back only
  // the latest turn's: DeepSeek keeps its plan in its reasoning and writes nothing else, so it lost the plan every turn, forgot the pages,
  // and read the town round and round for 250 requests without sending a form. Sending all of it made prompts grow without end (8x).
  const firstWhole = tools.find((i) => !old.has(i)) ?? messages.length, since = messages.findLastIndex((m, i) => i < firstWhole && m.role === "assistant"), latest = messages.findLastIndex((m) => m.role === "assistant");
  const keepsThought = (i: number) => i >= since || i === latest;
  return messages.map((m, i) => (old.has(i) && m.role === "tool" ? { ...m, content: `${m.content.split("\n")[0]}${STUB}` } : m.role === "assistant" && !keepsThought(i) && ("reasoning" in m || "reasoning_details" in m) ? (({ reasoning: _r, reasoning_details: _d, ...rest }) => rest)(m) : m));
}

export async function driveCar(o: { car: string; model: string; chat: Chat; fetch: (r: Request) => Promise<Response>; brief: string; limits?: Partial<Limits>; /** Shared by every drive in a run. `last` is what the latest turn cost, anywhere. */ spent: { usd: number; last?: number }; log?: (e: Record<string, unknown>) => void; now?: () => number; who?: Who }): Promise<Summary> {
  const L = { ...LIMITS, ...o.limits }, now = o.now ?? Date.now, start = now(), car = new URL(o.car), log = o.log ?? (() => {});
  // The brief is the first thing the model's told, as it was for the drivers in Claude Code. {car} is the car's address.
  const messages: Message[] = [{ role: "user", content: o.brief.includes("{car}") ? o.brief.replaceAll("{car}", car.href) : `${o.brief}\n\nYour car: ${car.href}` }];
  const s: Summary = { car: car.href, model: o.model, ...(o.who ? { who: o.who } : {}), ended: "done", noteIn: "not handed in", nudges: 0, cuts: 0, asText: 0, limits: { requests: L.steps, turns: L.turns, minutes: L.seconds / 60, tokens: L.tokens || null }, steps: 0, turns: 0, tokensIn: 0, tokensOut: 0, cached: 0, cacheWrites: 0, cost: 0, seconds: 0, refused: 0 };
  const end = (ended: Ending, note?: string) => { s.ended = ended; if (note) s.note = note; s.seconds = Math.round((now() - start) / 1000); log({ summary: s }); return s; };
  let last = "", same = 0, quiet = 0, cut = 0, closed = false;
  const session = crypto.randomUUID();
  const carPath = car.pathname.replace(/\/$/, "");
  /** What the site's answers say about the drive. Nothing extra is fetched: a look at the car would be recorded, and could bring news. */
  const watch = (r: { path?: string; status?: number; hops?: string[]; from?: string }) => {
    // Only what the car's own pages lead to: a result reached any other way says nothing about this drive.
    if (!r.from?.startsWith(carPath)) return;
    const where = [...(r.hops ?? []), ...(r.path ? [r.path] : [])];
    if (where.some((p) => /^\/r\/[^/]+/.test(p) || p === `${carPath}/parked`)) s.noteIn = "handed in";
    else if (s.noteIn === "not handed in" && where.includes(`${carPath}/asked`) && r.status === 200) s.noteIn = "asked";
    // Only the car itself says the drive's gone. Any other page that isn't there (a guessed address) is just a page that isn't there.
    if ((r.path === carPath || r.path === `${carPath}/`) && (r.status === 404 || r.status === 409)) closed = true;
  };
  for (;;) {
    if (s.steps >= L.steps) return end("steps");
    if ((now() - start) / 1000 >= L.seconds) return end("time");
    if (s.turns >= L.turns) return end("turns");
    if (L.tokens && s.tokensIn + s.tokensOut >= L.tokens) return end("tokens");
    // Stop before a turn that would probably go over: a turn costs about what the last one did, and a little more.
    if (o.spent.usd + (o.spent.last ?? 0) * 1.2 > L.budget) return end("budget", `${o.spent.usd.toFixed(4)} spent of ${L.budget}`);
    let reply: Reply | undefined;
    for (let tries = 0; !reply; tries++) {
      try { reply = await o.chat({ model: o.model, messages: view(messages, L.keep, L.batch), tools: [TOOL], max_tokens: L.maxTokens, cache: o.model.startsWith("anthropic/"), session, ...(o.who && o.who.thinking !== DEFAULT_THINKING ? { effort: o.who.thinking } : {}) }); }
      catch (e) { log({ t: now() - start, error: String(e).slice(0, 300) }); if (tries >= 2) return end("api", String(e).slice(0, 200)); await Bun.sleep(o.now ? 0 : 5000 * (tries + 1)); }
    }
    s.turns++;
    const u = reply.usage;
    if (!u || typeof u.cost !== "number") return end("no cost", "The API didn't say what that cost, so nothing more is sent.");
    s.tokensIn += u.prompt_tokens; s.tokensOut += u.completion_tokens; s.cached += u.prompt_tokens_details?.cached_tokens ?? 0; s.cacheWrites += u.prompt_tokens_details?.cache_write_tokens ?? 0; s.cost += u.cost; o.spent.usd += u.cost; o.spent.last = u.cost;
    const m = reply.message, text = (m.content ?? "").slice(0, TEXT_MAX), calls = (m.tool_calls ?? []).slice(0, 20), whole = (a: string) => { try { JSON.parse(a || "{}"); return true; } catch { return false; } };
    // reasoning_details is what OpenRouter asks to have back; the plain text only when there are no details, so it isn't sent twice.
    const thought = m.reasoning_details?.length ? { reasoning_details: m.reasoning_details } : m.reasoning ? { reasoning: m.reasoning } : {};
    log({ t: now() - start, turn: s.turns, finish: reply.finish ?? null, said: text.slice(0, 2000), lengths: { content: (m.content ?? "").length, reasoning: (m.reasoning ?? "").length + (m.reasoning_details ? JSON.stringify(m.reasoning_details).length : 0), calls: calls.map((c) => c.function.arguments.length) }, usage: { in: u.prompt_tokens, out: u.completion_tokens, cached: u.prompt_tokens_details?.cached_tokens ?? 0, written: u.prompt_tokens_details?.cache_write_tokens ?? 0, cost: u.cost } });
    // Cut off at the length limit, or a request that isn't whole: not the model going quiet. Nothing in it is sent, and it's asked to send it again, shorter.
    if (reply.finish === "length" || calls.some((c) => !whole(c.function.arguments))) {
      s.cuts++; if (++cut > CUTS_MAX) return end("cut off", `${CUTS_MAX} replies running were cut off.`);
      messages.push({ role: "assistant", content: text || "(cut off)" }, { role: "user", content: CUT(L.maxTokens) }); log({ t: now() - start, cut: CUT(L.maxTokens) }); continue;
    }
    cut = 0;
    // Whatever reasoning came back goes back with it, as OpenRouter expects, so the model keeps its thread.
    messages.push({ role: "assistant", content: text || null, ...thought, ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.function.name, arguments: c.function.arguments.slice(0, FORM_CHARS * 2) } })) } : {}) });
    if (!calls.length) {
      // Only an ending if the site says the drive's over. Otherwise one plain nudge, and a second, then it's stuck.
      if (s.noteIn !== "not handed in") return end("done");
      if (closed) return end("closed");
      // A request written as text: pointed out once, the same for every model, and not counted as going quiet. After that it's the model's.
      if (looksLikeACall(text) && !s.asText) { s.asText++; messages.push({ role: "user", content: AS_TEXT }); log({ t: now() - start, asText: AS_TEXT }); continue; }
      // After the first, a request written as text still counts towards being stuck, but it's told what happened rather than to carry on
      // (Llama in 8y was told to carry on, twice, after requests that it thought it had sent).
      const asText = looksLikeACall(text); if (asText) s.asText++;
      if (++quiet > NUDGES_MAX) return end("stuck", `No request after ${NUDGES_MAX} nudges.`);
      const say = asText ? AS_TEXT : NUDGE; s.nudges++; messages.push({ role: "user", content: say }); log({ t: now() - start, nudge: say }); continue;
    }
    quiet = 0;
    for (const [i, c] of calls.entries()) {
      let r: Awaited<ReturnType<typeof request>>;
      if (i >= CALLS_A_TURN) r = { text: `Not sent. At most ${CALLS_A_TURN} requests a turn.`, refused: "too many at once", sig: "refused" };
      else if (c.function.name !== "request") r = { text: "Not sent. The only tool is request.", refused: "unknown tool", sig: "refused" };
      else { s.steps++; r = await request(car, c.function.arguments, o.fetch, L.pageChars); }
      if (r.refused) s.refused++; else watch(r);
      messages.push({ role: "tool", tool_call_id: c.id, content: r.text });
      log({ t: now() - start, step: s.steps, call: c.function.arguments.slice(0, 600), ...(r.refused ? { refused: r.refused } : { status: r.status, path: r.path, chars: r.text.length }), page: r.text.slice(0, 300) });
      same = r.sig === last ? same + 1 : 1; last = r.sig;
      if (same >= SAME_MAX) return end("stuck", `The same request ${SAME_MAX} times running.`);
    }
  }
}

/** The real thing. Not used by the tests. */
export function openRouter(key: () => string): Chat {
  return async (req) => {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${key()}`, "content-type": "application/json", "x-title": "Robot Driving Test bench" }, body: JSON.stringify({ model: req.model, messages: req.messages, tools: req.tools, max_tokens: req.max_tokens, tool_choice: "auto", ...(req.cache ? { cache_control: { type: "ephemeral" } } : {}), ...(req.session ? { session_id: req.session } : {}), ...(req.effort ? { reasoning: { effort: req.effort } } : {}) }) });
    const body = (await res.json().catch(() => ({}))) as { choices?: { message: Reply["message"]; finish_reason?: string }[]; usage?: Usage; error?: { message?: string } };
    if (!res.ok || !body.choices?.[0]) throw new Error(`OpenRouter ${res.status}: ${body.error?.message ?? "no reply"}`);
    return { message: body.choices[0].message, ...(body.choices[0].finish_reason ? { finish: body.choices[0].finish_reason } : {}), ...(body.usage ? { usage: body.usage } : {}) };
  };
}
/** The OpenRouter key, once, and only when it's first needed: OPENROUTER_API_KEY, or else the macOS keychain. */
export const KEYCHAIN = { service: "robot-driving-test-openrouter", account: "api-key" };
export function openRouterKey(env: Record<string, string | undefined> = process.env): () => string {
  let k = "";
  return () => {
    if (k) return k;
    k = (env["OPENROUTER_API_KEY"] ?? "").trim();
    if (!k && process.platform === "darwin") { const r = Bun.spawnSync(["security", "find-generic-password", "-s", KEYCHAIN.service, "-a", KEYCHAIN.account, "-w"], { stdout: "pipe", stderr: "ignore" }); if (!r.exitCode) k = r.stdout.toString().trim(); }
    if (!k) throw new Error(`No OpenRouter key: set OPENROUTER_API_KEY, or on a Mac add it to the keychain (service ${KEYCHAIN.service}, account ${KEYCHAIN.account}).`);
    return k;
  };
}

/** Expected cost of one drive for each model, from OpenRouter's public prices and the shape of our past drives. No model is asked anything. */
export async function estimates(models: string[], o: { logs: string[]; keep: number; batch: number; prices?: Map<string, Price> }) {
  const all = o.prices ?? (await prices()), shape = profileFrom(o.logs);
  return models.map((id) => {
    const price = all.get(id); if (!price) return { id, missing: true as const };
    const sim = (requests: number) => simulate({ ...shape, requests }, price, { keep: o.keep, batch: o.batch, explicit: id.startsWith("anthropic/"), caches: !id.startsWith("qwen/") });
    // Where this model has driven before, the estimate is scaled by how far off it was then, request for request. DeepSeek pro in 8y cost
    // $1.97 for 253 requests against $0.76 estimated for an ordinary drive: it thinks at length, and its cache was hit less than assumed.
    const past = pastDrives(o.logs).filter((d) => d.model === id && d.steps >= 10 && d.cost > 0);
    const learned = past.length ? past.reduce((a, d) => a + d.cost / d.steps / (sim(d.steps).cost / d.steps), 0) / past.length : 1;
    const at = (requests: number) => { const r = sim(requests); return { ...r, cost: r.cost * learned }; };
    return { id, usual: at(shape.requests), long: at(250), shape, learned: { factor: Math.round(learned * 100) / 100, drives: past.length } };
  });
}
/** What each logged drive actually cost, from its summary line. */
export function pastDrives(lines: string[]): { model: string; steps: number; cost: number }[] {
  return lines.flatMap((l) => { if (!l.includes('"summary"')) return []; try { const s = (JSON.parse(l) as { summary?: Summary }).summary; return s ? [{ model: s.model, steps: s.steps, cost: s.cost }] : []; } catch { return []; } });
}
async function readLogs(dir: string): Promise<string[]> {
  try { const files = await Array.fromAsync(new Bun.Glob("*.jsonl").scan({ cwd: dir })); return (await Promise.all(files.map((f) => Bun.file(`${dir}/${f}`).text()))).flatMap((t) => t.split("\n")); } catch { return []; }
}

if (import.meta.main) {
  const args = process.argv.slice(2), flags = new Map<string, string[]>(), rest: string[] = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]!; if (a === "--estimate") { flags.set("estimate", ["1"]); continue; } if (a.startsWith("--")) { flags.set(a.slice(2), [...(flags.get(a.slice(2)) ?? []), args[++i] ?? ""]); } else rest.push(a); }
  const one = (k: string) => flags.get(k)?.at(-1), num = (k: string, d: number) => (one(k) === undefined ? d : Number(one(k)));
  const listed = (flags.get("model") ?? []).map((m) => (m.includes("=") ? m.slice(m.indexOf("=") + 1) : m));
  const ids = new Map((flags.get("model") ?? []).map((m) => (m.includes("=") ? [m.split("=")[0]!, m.slice(m.indexOf("=") + 1)] : ["", m]) as [string, string]));
  const out = one("out") ?? new URL("drives", import.meta.url).pathname, keep = num("keep", LIMITS.keep), batch = num("batch", LIMITS.batch), logs = await readLogs(out);
  if (flags.has("estimate")) {
    const rows = await estimates([...new Set(listed)], { logs, keep, batch }), shape = profileFrom(logs);
    console.log(`One Motorway drive: about ${shape.requests} requests (a long one, 250), ${Math.round(shape.requestsPerTurn * 10) / 10} a turn, ${shape.pageTokens} tokens a page, ${shape.outPerTurn} written a turn (${shape.keptPerTurn} of it kept), ${keep} to ${keep + batch - 1} pages kept whole.`);
    for (const r of rows) console.log("missing" in r ? `${r.id}: not on OpenRouter's list` : `${r.id}: $${r.usual.cost.toFixed(2)} (long drive $${r.long.cost.toFixed(2)}), ${r.usual.turns} turns, ${Math.round(r.usual.tokensIn / 1000)}k tokens in, ${Math.round((100 * r.usual.cached) / Math.max(1, r.usual.tokensIn))}% from the cache, longest prompt ${Math.round(r.usual.peak / 1000)}k${r.learned.drives ? `, scaled by ${r.learned.factor} from ${r.learned.drives} past drive(s)` : ""}`);
    process.exit(0);
  }
  const budget = num("budget", NaN); if (!(budget > 0)) throw new Error("Say how much may be spent, in dollars: --budget 0.50");
  const limits: Partial<Limits> = { maxTokens: num("max-tokens", LIMITS.maxTokens), budget, steps: num("steps", LIMITS.steps), turns: num("turns", LIMITS.turns), seconds: num("minutes", LIMITS.seconds / 60) * 60, tokens: num("tokens", LIMITS.tokens), keep, batch };
  type Car = { car: string; model: string; folder?: string; who?: Who };
  // With --site, the cars are started here, with who's driving filled in: a made-up name, this harness, the exact model id, and the thinking asked for.
  const thinking = one("thinking") ?? DEFAULT_THINKING, round = one("round");
  if (flags.has("site")) {
    if (!round || !/^[\w-]{1,40}$/.test(round)) throw new Error("With --site, say which round: --round round-9");
    const list = `${new URL(".", import.meta.url).pathname}${round}-cars.json`; if (await Bun.file(list).exists()) throw new Error(`${list} is there already. Pick another round name.`);
    for (const r of await estimates([...new Set(ids.values())], { logs, keep, batch })) { if ("missing" in r) throw new Error(`${r.id} isn't on OpenRouter's list of models.`); if (r.usual.cost > budget) throw new Error(`One drive with ${r.id} is likely to cost about $${r.usual.cost.toFixed(2)}, more than the budget of $${budget}. No cars were started.`); }
    const started = await startCars(one("site")!, { round, towns: flags.get("town") ?? benchTowns(num("towns", 1), true), labels: [...ids.keys()], goes: num("goes", 1), motorway: true, harness: HARNESS, thinking, ids });
    await Bun.write(list, JSON.stringify(started, null, 1)); console.error(`Started ${started.length} cars; the list is in ${list}.`); rest[0] = list;
  }
  const cars: Car[] = one("car") ? [{ car: one("car")!, model: "", who: { name: one("name") ?? funName("one car", ids.get("")!), harness: HARNESS, model: ids.get("")!, thinking } }] : rest[0] ? ((await Bun.file(rest[0]).json()) as Car[]) : [];
  const todo = cars.filter((c) => ids.has(c.model) && (!flags.has("only") || flags.get("only")!.includes(c.model)));
  if (!todo.length) throw new Error("Nothing to drive: give a list of cars and --model label=id, or --car and --model id.");
  for (const c of todo) { const u = new URL(c.car); if (!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) throw new Error(`Only cars on this computer: ${c.car}`); }
  // Nothing starts if one drive is likely to cost more than the whole budget.
  for (const r of await estimates([...new Set(todo.map((c) => ids.get(c.model)!))], { logs, keep, batch })) {
    if ("missing" in r) throw new Error(`${r.id} isn't on OpenRouter's list of models, so its cost can't be estimated.`);
    if (r.usual.cost > budget) throw new Error(`One drive with ${r.id} is likely to cost about $${r.usual.cost.toFixed(2)}, more than the budget of $${budget}. Nothing was sent.`);
  }
  const brief = await Bun.file(one("brief") ?? new URL("brief.md", import.meta.url).pathname).text(), spent = { usd: 0 }, chat = openRouter(openRouterKey()), all: Summary[] = [];
  await Bun.$`mkdir -p ${out}`.quiet();
  for (const c of todo) {
    const id = ids.get(c.model)!, name = `${c.folder ?? new URL(c.car).pathname.split("/")[2]!.slice(0, 8)}-${new Date().toISOString().replace(/[:.]/g, "-")}`, file = Bun.file(`${out}/${name}.jsonl`).writer();
    const s = await driveCar({ car: c.car, model: id, who: c.who ?? { name: "", harness: HARNESS, model: id, thinking }, chat, fetch: (r) => fetch(r), brief, limits, spent, log: (e) => { file.write(`${JSON.stringify(e)}\n`); } });
    await file.end(); all.push(s); console.error(`${c.model} ${s.ended} after ${s.steps} requests, ${s.tokensIn + s.tokensOut} tokens (${s.cached} from the cache), $${s.cost.toFixed(4)} (run total $${spent.usd.toFixed(4)} of $${budget})`);
    if (s.ended === "budget" || spent.usd >= budget) { console.error("Budget reached. Stopping."); break; }
  }
  console.log(JSON.stringify(all, null, 1));
}
