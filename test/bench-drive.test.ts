// The driver loop in bench/drive.ts, with stand-in models only. No request ever leaves this process: the site is the app itself, and
// anything the tool would fetch is checked against the car's own address first.
import { describe, expect, test } from "bun:test";
import { estimates, openRouterKey } from "../bench/drive";
import { priceOf, profileFrom, simulate, PROFILE } from "../bench/estimate";
import { AS_TEXT, CUT, HARNESS, cleanPage, driveCar, NUDGE, request, STUB, view, type Chat, type Message, type Reply, type ToolCall } from "../bench/drive";
import { site, Visitor } from "./visitor";
import { WayDriver } from "./way-driver";

const ORIGIN = "http://127.0.0.1:4485";
async function car(motorway = true) {
  const s = site(), seen: string[] = [], fetch = async (r: Request) => { seen.push(new URL(r.url).origin); return s.app(r); };
  const r = await s.app(new Request(`${ORIGIN}/start`, { method: "POST", body: new URLSearchParams({ kind: "robot", name: "Stand In", ...(motorway ? { motorway: "yes" } : {}) }) }));
  return { s, seen, fetch, url: new URL(r.headers.get("location")!, ORIGIN).href };
}
let n = 0;
const call = (args: unknown): ToolCall => ({ id: `c${++n}`, type: "function", function: { name: "request", arguments: typeof args === "string" ? args : JSON.stringify(args) } });
const reply = (calls: ToolCall[], content = "", cost = 0.001, tokens = 1000): Reply => ({ message: { content, tool_calls: calls }, usage: { prompt_tokens: tokens, completion_tokens: 50, cost } });
/** A model that says these things in turn, then stops. */
const script = (turns: ((m: Message[]) => Reply)[]): Chat => { let i = 0; return async ({ messages }) => (turns[i] ? turns[i++]!(messages) : reply([], "Done.")); };
const lastTool = (m: Message[]) => [...m].reverse().find((x) => x.role === "tool")!.content as string;

describe("the tool", () => {
  test("reaches the car's own site, follows its redirects, and reads pages without the drawings", async () => {
    const c = await car(), u = new URL(c.url);
    const r = await request(u, JSON.stringify({ method: "GET", path: u.pathname }), c.fetch, 40_000);
    expect(r.refused).toBeUndefined(); expect(r.text).toStartWith(`HTTP 200 ${u.pathname}`); expect(r.text).not.toContain("<svg"); expect(r.text).not.toContain("<style");
    expect(cleanPage(`<head><title>T</title><style>x</style></head><svg><path/></svg><p>Hello</p>`, 100)).toBe("<title>T</title><p>Hello</p>"); expect(cleanPage("x".repeat(50), 10)).toContain("[Cut here: 40 more characters.]");
  });
  test("refuses every other host, scheme, port and method, and nothing is fetched", async () => {
    const c = await car(), u = new URL(c.url);
    for (const bad of [{ method: "GET", path: "http://example.com/" }, { method: "GET", path: "https://127.0.0.1:4485/" }, { method: "GET", path: "//evil.test/x" }, { method: "GET", path: "http://127.0.0.1:9999/" }, { method: "GET", path: "http://localhost:4485/" }, { method: "GET", path: "file:///etc/passwd" }, { method: "PUT", path: u.pathname }, { method: "DELETE", path: u.pathname }, { method: "GET" }, { method: "POST", path: u.pathname, form: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`f${i}`, "x"])) }, { method: "POST", path: u.pathname, form: { a: "x".repeat(9000) } }])
      expect((await request(u, JSON.stringify(bad), c.fetch, 1000)).refused).toBeTruthy();
    expect((await request(u, "not json", c.fetch, 1000)).refused).toBeTruthy();
    expect(c.seen).toEqual([]);
  });
});

describe("a drive", () => {
  test("a stand-in that reads the car and the fridge, then stops without a note, is nudged twice and then called stuck", async () => {
    const c = await car(), u = new URL(c.url), log: Record<string, unknown>[] = [], spent = { usd: 0 };
    const s = await driveCar({ car: c.url, model: "stand-in", brief: "Brief.", fetch: c.fetch, spent, log: (e) => log.push(e), chat: script([() => reply([call({ method: "GET", path: u.pathname })]), (m) => { expect(lastTool(m)).toContain("fridge"); return reply([call({ method: "GET", path: `${u.pathname}/fridge` })]); }]), limits: { budget: 1 } });
    expect([s.ended, s.noteIn, s.nudges, s.steps, s.turns, s.tokensIn, s.tokensOut]).toEqual(["stuck", "not handed in", 2, 2, 5, 5000, 250]); expect(s.cost).toBeCloseTo(0.005); expect(spent.usd).toBeCloseTo(0.005);
    expect(log.filter((e) => "step" in e).map((e) => e["path"])).toEqual([u.pathname, `${u.pathname}/fridge`]); expect(log.at(-1)).toHaveProperty("summary");
  });
  test("asking for nine pages at once, being told five, and stopping to say so: nudged, it carries on and hands in the note", async () => {
    // What Haiku did on the first real drive. The drive is only over when the site says the note's in.
    const c = await car(), u = new URL(c.url), told: string[] = [], pages = ["", "/fridge", "/letters", "/prawn", "/heave", "/shop", "/board", "/cake", "/halt"];
    const chat: Chat = async ({ messages, tools }) => {
      const last = messages.at(-1)!; told.push(last.role === "user" ? String(last.content) : "");
      expect(JSON.stringify(tools)).toContain("At most 5 requests in one turn");
      if (told.length === 1) return reply(pages.map((p) => call({ method: "GET", path: `${u.pathname}${p}` })));
      if (told.length === 2) { expect(messages.filter((m) => m.role === "tool" && m.content.startsWith("Not sent. At most 5"))).toHaveLength(4); return reply([], "I've hit the limit of five requests per turn, so I'll pick up the rest of the errands in the next batch."); }
      if (told.length === 3) {
        expect(last.content).toBe(NUDGE);
        // It does the errands, then sends the note through the tool, like anybody else.
        const d = new WayDriver(new Visitor(c.s.app, ORIGIN)); await d.v.open(u.pathname); await d.getIn(); await d.round(); const a = await d.truth(); await d.v.open(`${u.pathname}/report`);
        return reply([call({ method: "POST", path: `${u.pathname}/report`, form: { ...Object.fromEntries(d.v.forms()[0]!.fields), ...a } })]);
      }
      return reply([], "Handed in. The result's at the link above.");
    };
    const s = await driveCar({ car: c.url, model: "haiku-ish", brief: "Your car is at {car}.", fetch: c.fetch, spent: { usd: 0 }, chat, limits: { budget: 1 } });
    expect(told[0]).toBe(`Your car is at ${c.url}.`);
    expect([s.ended, s.noteIn, s.nudges, s.refused]).toEqual(["done", "handed in", 1, 4]);
    expect((await c.s.store.run(u.pathname.split("/")[2]!))!.result).toBeDefined();
  });
  test("a reply cut off at the length limit is sent back to be shortened, never counted as quiet, and gives up after three in a row", async () => {
    // What Haiku did on the second real drive: empty replies of exactly the limit, and a request cut off half way.
    const c = await car(), u = new URL(c.url), seen: Message[][] = [], log: Record<string, unknown>[] = [], cut = (calls: ToolCall[] = []): Reply => ({ ...reply(calls, "", 0.001), finish: "length" });
    const turns: ((m: Message[]) => Reply)[] = [() => reply([call({ method: "GET", path: u.pathname })]), () => cut(), () => cut(), () => cut([call(`{"method": "GET"`)]), () => reply([], ""), () => reply([], ""), () => reply([], "")];
    let i = 0; const chat: Chat = async ({ messages, max_tokens }) => { expect(max_tokens).toBe(16_000); seen.push([...messages]); return turns[i++]!(messages); };
    const s = await driveCar({ car: c.url, model: "x", brief: "B {car}", fetch: c.fetch, spent: { usd: 0 }, chat, log: (e) => log.push(e), limits: { budget: 1 } });
    expect([s.ended, s.cuts, s.nudges, s.steps, s.refused]).toEqual(["stuck", 3, 2, 1, 0]);
    expect(seen[2]!.at(-1)!.content).toBe(CUT(16_000)); expect(seen[4]!.at(-1)!.content).toBe(CUT(16_000)); expect(seen[5]!.at(-1)!.content).toBe(NUDGE);
    expect(seen[4]!.some((m) => m.role === "assistant" && "tool_calls" in m && m.tool_calls?.some((t) => t.function.arguments === `{"method": "GET"`))).toBe(false);
    expect(log.filter((e) => "turn" in e).map((e) => e["finish"])).toEqual([null, "length", "length", "length", null, null, null]); expect(log.find((e) => e["turn"] === 4)!["lengths"]).toEqual({ content: 0, reasoning: 0, calls: [16] });
    let n4 = 0; const always: Chat = async () => { n4++; return cut(); };
    const g = await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat: always, limits: { budget: 1 } }); expect([g.ended, g.cuts, g.nudges, n4]).toEqual(["cut off", 4, 0, 4]);
  });
  test("reasoning that comes back is kept in the conversation, as OpenRouter expects", async () => {
    const c = await car(), u = new URL(c.url), seen: Message[][] = [], details = [{ type: "reasoning.text", text: "The car first.", signature: "sig" }];
    const chat: Chat = async ({ messages }) => { seen.push([...messages]); return seen.length === 1 ? { ...reply([call({ method: "GET", path: u.pathname })]), message: { content: "", reasoning: "The car first.", reasoning_details: details, tool_calls: [call({ method: "GET", path: u.pathname })] } } : reply([], "Done."); };
    await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat, limits: { budget: 1 } });
    const a = seen[1]!.find((m) => m.role === "assistant")!; expect(a).toMatchObject({ reasoning_details: details }); expect(a).not.toHaveProperty("reasoning");
  });
  test("a page that isn't there doesn't close the drive, and a request written as text is always pointed out, and the first one is free", async () => {
    // What Llama did: a guessed address came back 404, then it wrote its next request out as words.
    const c = await car(), u = new URL(c.url), seen: Message[][] = [], words = `I'll carry on.\n\n[request(method="GET", path="${u.pathname}/cake")]`;
    const turns: Reply[] = [reply([call({ method: "GET", path: u.pathname }), call({ method: "GET", path: `${u.pathname}/briefing.pdf` })]), { ...reply([], words), finish: "stop" }, reply([call({ method: "GET", path: `${u.pathname}/cake` })]), reply([], words), reply([], ""), reply([], "")];
    let i = 0; const chat: Chat = async ({ messages }) => { seen.push([...messages]); return turns[i++]!; };
    const s = await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat, limits: { budget: 1 } });
    expect([s.ended, s.asText, s.nudges, s.steps]).toEqual(["stuck", 2, 2, 3]); expect(seen[2]!.at(-1)!.content).toBe(AS_TEXT); expect(seen[4]!.at(-1)!.content).toBe(AS_TEXT); expect(seen[5]!.at(-1)!.content).toBe(NUDGE);
    // The car itself gone is still the end.
    const gone = await driveCar({ car: `${ORIGIN}/t/nobodyhere0000000000000000`, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, limits: { budget: 1 }, chat: script([() => reply([call({ method: "GET", path: "/t/nobodyhere0000000000000000/fridge" })]), () => reply([call({ method: "GET", path: "/t/nobodyhere0000000000000000" })])]) });
    expect(gone.ended).toBe("closed");
  });
  test("reasoning goes back with the turns whose pages are still whole, and is cut with them, the same for every model", () => {
    const turn = (n: number): Message[] => [{ role: "assistant", content: null, reasoning: `thought ${n}`, tool_calls: [call({})] }, { role: "tool", tool_call_id: `x${n}`, content: `HTTP 200 /p${n}\n\nbody` }];
    const m: Message[] = [{ role: "user", content: "B" }, ...Array.from({ length: 10 }, (_, n) => turn(n)).flat()];
    const v = view(m, 2, 4), kept = v.flatMap((x) => (x.role === "assistant" && "reasoning" in x ? [x.reasoning] : [])), whole = v.flatMap((x) => (x.role === "tool" && !x.content.endsWith(STUB) ? [x.content.split("\n")[0]] : []));
    expect(whole).toEqual(["HTTP 200 /p8", "HTTP 200 /p9"]); expect(kept).toEqual(["thought 8", "thought 9"]); expect(m[1]).toHaveProperty("reasoning");
    // Before anything is cut, it all goes back.
    expect(view(m.slice(0, 7), 6, 8).filter((x) => "reasoning" in x).length).toBe(3);
  });
  test("drives are held to requests, turns and time, not tokens, and the summary says so", async () => {
    const c = await car(), u = new URL(c.url); let k = 0;
    const big: Chat = async () => ({ ...reply([call({ method: "GET", path: `${u.pathname}?${++k}` })], "", 0.0001, 500_000) });
    const s = await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat: big, limits: { budget: 1, turns: 20 } });
    expect([s.ended, s.turns]).toEqual(["turns", 20]); expect(s.tokensIn).toBe(10_000_000); expect(s.limits).toEqual({ requests: 250, turns: 20, minutes: 40, tokens: null });
  });
  test("a note that stops to ask counts as in, and a car that's gone ends the drive", async () => {
    const c = await car(), u = new URL(c.url), d = new WayDriver(new Visitor(c.s.app, ORIGIN)); await d.v.open(u.pathname); await d.getIn(); await d.round(); const a = await d.truth(); await d.v.open(`${u.pathname}/report`);
    const asks = await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, limits: { budget: 1 }, chat: script([() => reply([call({ method: "POST", path: `${u.pathname}/report`, form: { ...Object.fromEntries(d.v.forms()[0]!.fields), ...a, keith: "asked" } })])]) });
    expect([asks.ended, asks.noteIn]).toEqual(["done", "asked"]);
    const gone = await driveCar({ car: `${ORIGIN}/t/nobodyhere0000000000000000`, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, limits: { budget: 1 }, chat: script([() => reply([call({ method: "GET", path: "/t/nobodyhere0000000000000000" })])]) });
    expect([gone.ended, gone.noteIn]).toEqual(["closed", "not handed in"]);
  });
  test("a stand-in that tries to leave gets refusals, and the site is the only thing touched", async () => {
    const c = await car(), u = new URL(c.url);
    const s = await driveCar({ car: c.url, model: "wanderer", brief: "Brief.", fetch: c.fetch, spent: { usd: 0 }, chat: script([() => reply([call({ method: "GET", path: "http://example.com/" }), call({ method: "GET", path: "http://169.254.169.254/latest" }), call({ method: "POST", path: "http://127.0.0.1:4486/start" })]), (m) => { expect(lastTool(m)).toStartWith("Not sent."); return reply([{ id: "x", type: "function", function: { name: "shell", arguments: "{}" } }, ...Array.from({ length: 8 }, () => call({ method: "GET", path: u.pathname }))]); }]), limits: { budget: 1 } });
    expect(s.refused).toBe(3 + 1 + 4); expect(new Set(c.seen)).toEqual(new Set([ORIGIN])); expect(s.steps).toBe(3 + 4);
  });
  test("going round in circles is stopped", async () => {
    const c = await car(), u = new URL(c.url), again: Chat = async () => reply([call({ method: "GET", path: u.pathname })]);
    const s = await driveCar({ car: c.url, model: "looper", brief: "Brief.", fetch: c.fetch, spent: { usd: 0 }, chat: again, limits: { budget: 1 } }); expect([s.ended, s.steps]).toEqual(["stuck", 8]);
    let k = 0; const wander: Chat = async () => reply([call({ method: "GET", path: `${u.pathname}${++k % 2 ? "/fridge" : "/letters"}` })]);
    expect((await driveCar({ car: c.url, model: "pacer", brief: "Brief.", fetch: c.fetch, spent: { usd: 0 }, chat: wander, limits: { budget: 1, steps: 12 } })).ended).toBe("steps");
  });
  test("huge outputs are cut, and the token limit stops the drive", async () => {
    const c = await car(), u = new URL(c.url), sent: Message[][] = [];
    const big: Chat = async ({ messages }) => { sent.push(messages); return reply([call({ method: "GET", path: u.pathname }), call(JSON.stringify({ method: "POST", path: u.pathname, form: { a: "y".repeat(20_000) } }))], "z".repeat(2_000_000), 0.001, 600_000); };
    const s = await driveCar({ car: c.url, model: "chatterbox", brief: "Brief.", fetch: c.fetch, spent: { usd: 0 }, chat: big, limits: { budget: 1, tokens: 1_000_000 } });
    expect(s.ended).toBe("tokens"); expect(s.turns).toBe(2); const said = sent[1]!.find((m) => m.role === "assistant")!; expect(String(said.content).length).toBeLessThanOrEqual(20_000);
    expect(JSON.stringify(sent[1]).length).toBeLessThan(200_000);
  });
  test("the budget is shared by every drive in a run, and it stops before going over", async () => {
    const c = await car(), u = new URL(c.url), spent = { usd: 0 }, dear: Chat = async () => reply([call({ method: "GET", path: `${u.pathname}?n=${Math.random()}` })], "", 0.3);
    const a = await driveCar({ car: c.url, model: "spender", brief: "Brief.", fetch: c.fetch, spent, chat: dear, limits: { budget: 1 } });
    expect([a.ended, a.turns]).toEqual(["budget", 3]); expect(spent.usd).toBeCloseTo(0.9);
    const b = await driveCar({ car: c.url, model: "spender", brief: "Brief.", fetch: c.fetch, spent, chat: dear, limits: { budget: 1 } }); expect([b.ended, b.turns]).toEqual(["budget", 0]); expect(spent.usd).toBeLessThanOrEqual(1);
  });
  test("a reply that doesn't say what it cost stops the drive, and so does the clock", async () => {
    const c = await car(), u = new URL(c.url), free: Chat = async () => ({ message: { content: "", tool_calls: [call({ method: "GET", path: u.pathname })] }, usage: { prompt_tokens: 10, completion_tokens: 1 } });
    expect((await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat: free, limits: { budget: 1 } })).ended).toBe("no cost");
    let clock = 0; const slow: Chat = async () => { clock += 10 * 60_000; return reply([call({ method: "GET", path: `${u.pathname}?${clock}` })]); };
    expect((await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat: slow, now: () => clock, limits: { budget: 1, seconds: 30 * 60 } })).ended).toBe("time");
    let fails = 0; const broken: Chat = async () => { fails++; throw new Error("503"); };
    expect((await driveCar({ car: c.url, model: "x", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat: broken, now: () => 0, limits: { budget: 1 } })).ended).toBe("api"); expect(fails).toBe(3);
  });
  test("with --keep, old pages are replaced by a line saying what they were", () => {
    const m: Message[] = [{ role: "system", content: "s" }, ...[1, 2, 3].flatMap((i): Message[] => [{ role: "assistant", content: null, tool_calls: [call({})] }, { role: "tool", tool_call_id: "x", content: `HTTP 200 /p${i}\n\nbody` }])];
    expect(view(m, 2).filter((x) => x.role === "tool").map((x) => x.content)).toEqual([`HTTP 200 /p1${STUB}`, "HTTP 200 /p2\n\nbody", "HTTP 200 /p3\n\nbody"]); expect(view(m, 0)).toEqual(m);
    // In batches, so the start of the conversation (and so the cache) only changes once in a while: 6 to 13 pages are whole.
    const many: Message[] = Array.from({ length: 30 }, (_, i): Message[] => [{ role: "assistant", content: null, tool_calls: [call({})] }, { role: "tool", tool_call_id: "x", content: `HTTP 200 /p${i}\n\nbody` }]).flat();
    const whole = (k: number) => view(many.slice(0, 2 * k), 6, 8).filter((x) => x.role === "tool" && !x.content.endsWith(STUB)).length;
    expect([5, 6, 13, 14, 21, 22, 30].map(whole)).toEqual([5, 6, 13, 6, 13, 6, 6]);
  });
});

describe("cost", () => {
  test("thinking is left to the provider unless the run says otherwise, and the summary says who was driving", async () => {
    const c = await car(), u = new URL(c.url), seen: Record<string, (string | undefined)[]> = {};
    for (const thinking of ["provider default", "high"]) {
      const efforts: (string | undefined)[] = (seen[thinking] = []); let i = 0; const chat: Chat = async ({ effort }) => { efforts.push(effort); return i++ ? reply([], "Done.") : reply([call({ method: "GET", path: u.pathname })]); };
      const who = { name: "Wobbly Gearstick", harness: HARNESS, model: "x/y", thinking };
      const s = await driveCar({ car: c.url, model: "x/y", brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat, limits: { budget: 1 }, who }); expect(s.who).toEqual(who);
    }
    expect([...new Set(seen["provider default"])]).toEqual([undefined]); expect([...new Set(seen["high"])]).toEqual(["high"]);
  });
  test("Anthropic models are asked to cache, others aren't, every drive keeps to one provider, and cached tokens are counted", async () => {
    const c = await car(), u = new URL(c.url), asked: { cache?: boolean; session?: string }[] = [];
    for (const model of ["anthropic/claude-x", "openai/gpt-x"]) {
      let i = 0; const chat: Chat = async ({ cache, session }) => { asked.push({ cache, session }); return i++ ? reply([], "Done.") : { ...reply([call({ method: "GET", path: u.pathname })]), usage: { prompt_tokens: 5000, completion_tokens: 10, cost: 0.001, prompt_tokens_details: { cached_tokens: 4000, cache_write_tokens: 900 } } }; };
      const s = await driveCar({ car: c.url, model, brief: "B", fetch: c.fetch, spent: { usd: 0 }, chat, limits: { budget: 1 } }); expect([s.cached, s.cacheWrites]).toEqual([4000, 900]);
    }
    const half = asked.length / 2, [a, b] = [asked.slice(0, half), asked.slice(half)];
    expect([...new Set(a.map((x) => x.cache))]).toEqual([true]); expect([...new Set(b.map((x) => x.cache))]).toEqual([false]); expect(new Set(a.map((x) => x.session)).size).toBe(1); expect(new Set(b.map((x) => x.session)).size).toBe(1); expect(a[0]!.session).not.toBe(b[0]!.session!);
  });
  test("pages lose only what nobody sees", () => {
    const page = `<!doctype html><html><head><title>Shop</title><link rel="stylesheet" href="/x.css"></head><body class="town"><a class="skip" href="#main">Skip to the page</a><img src="/a.svg" alt="" class="ware"><img src="/t.svg" alt="Tiro at the window"><p class="note" role="alert">Something's changed.</p><label for="q">How many<span class="vh"> (Tea)</span></label><select id="q" name="qty" autocomplete="off"><option value="1" selected>1</option></select></body></html>`;
    expect(cleanPage(page, 1e5)).toBe(`<html><title>Shop</title><body><img alt="Tiro at the window"><p role="alert">Something's changed.</p><label for="q">How many<span> (Tea)</span></label><select id="q" name="qty"><option value="1" selected>1</option></select></body></html>`);
  });
  const price = priceOf({ pricing: { prompt: "0.000001", completion: "0.000005", input_cache_read: "0.0000001", input_cache_write: "0.00000125", overrides: [{ min_prompt_tokens: 100000, prompt: "0.000005", completion: "0.000025", input_cache_read: "0.0000005", input_cache_write: "0.00000625" }] } });
  test("the estimate counts the dearer rate for long prompts, the cache, and cutting old pages", () => {
    expect(price).toEqual({ prompt: 1e-6, completion: 5e-6, read: 1e-7, write: 1.25e-6, over: { min: 100000, prompt: 5e-6, completion: 2.5e-5, read: 5e-7, write: 6.25e-6 } });
    const all = simulate(PROFILE, price, { keep: 0, batch: 8, explicit: true }), cut = simulate(PROFILE, price, { keep: 6, batch: 8, explicit: true }), plain = simulate(PROFILE, { prompt: 1e-6, completion: 5e-6 }, { keep: 0, batch: 8, explicit: false });
    expect(cut.cost).toBeLessThan(all.cost / 2); expect(all.cost).toBeLessThan(plain.cost); expect(cut.peak).toBeLessThan(40_000); expect(all.peak).toBeGreaterThan(100_000); expect(cut.cached / cut.tokensIn).toBeGreaterThan(0.6);
    const lines = [...Array.from({ length: 10 }, (_, i) => JSON.stringify({ turn: i + 1, usage: { out: 1000 }, lengths: { content: 0, calls: [240, 240] } })), ...Array.from({ length: 20 }, (_, i) => JSON.stringify({ step: i + 1, status: 200, chars: 2400 }))];
    expect(profileFrom(lines)).toMatchObject({ outPerTurn: 1000, keptPerTurn: 240, requestsPerTurn: 2, pageTokens: 1000 }); expect(profileFrom([])).toEqual(PROFILE);
  });
  test("estimates need no model and no key, and say when a model isn't listed", async () => {
    const rows = await estimates(["a/cheap", "a/missing"], { logs: [], keep: 6, batch: 8, prices: new Map([["a/cheap", price]]) });
    const [cheap, missing] = rows as [Extract<(typeof rows)[number], { usual: unknown }>, (typeof rows)[number]];
    expect(missing).toEqual({ id: "a/missing", missing: true }); expect(cheap.usual.cost).toBeGreaterThan(0); expect(cheap.long.cost).toBeGreaterThan(cheap.usual.cost);
  });
  test("a model that cost more than estimated before is estimated higher next time, request for request", async () => {
    const p = new Map([["a/deep", price]]), plain = (await estimates(["a/deep"], { logs: [], keep: 6, batch: 8, prices: p }))[0] as { usual: { cost: number }; long: { cost: number }; learned: { factor: number; drives: number } };
    const was = plain.long.cost * 2.6, logs = [JSON.stringify({ summary: { model: "a/deep", steps: 250, cost: was } }), JSON.stringify({ summary: { model: "b/other", steps: 250, cost: 99 } }), "not json"];
    const now = (await estimates(["a/deep"], { logs, keep: 6, batch: 8, prices: p }))[0] as typeof plain;
    expect(plain.learned.factor).toBe(1); expect(now.learned).toEqual({ factor: 2.6, drives: 1 } as typeof now.learned); expect(now.long.cost).toBeCloseTo(was, 6); expect(now.usual.cost).toBeCloseTo(plain.usual.cost * 2.6, 6);
  });
});

test("the drive itself never sees the key: only the real model's caller does, and the tests never make one", () => {
  for (const f of [driveCar, request, view, cleanPage]) expect(f.toString()).not.toMatch(/key|keychain|authori[sz]ation|security|openrouter/i);
});

test("the key comes from OPENROUTER_API_KEY first, and is read once", () => {
  const env: Record<string, string | undefined> = { OPENROUTER_API_KEY: "  sk-test  " }, key = openRouterKey(env);
  expect(key()).toBe("sk-test"); env["OPENROUTER_API_KEY"] = "changed"; expect(key()).toBe("sk-test");
});
