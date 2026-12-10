// The whole site as one web-standard function: Request in, Response out.

import { pictureAt } from "./art/index";
import { boardIsUp, drive, matters, noteWaits, settles, stateOf, type Event } from "./drive";
import type { Gate } from "./gate";
import type { Pair } from "./both";
import { mark, outcome } from "./marking";
import { cleanName } from "./name";
import { cleanWho, nameOrNull } from "./driver";
import { entryFor } from "./league";
import { buildStory, replayBody, withAccount } from "./replay";
import { alignSession, parseSession, REMOVED, SESSION_MAX } from "./session";
import { leaguePage } from "./pages/league";
import type { Operator } from "./operator";
import { about, oops } from "./pages/about";
import { bothPage } from "./pages/both";
import { carPage, redBoard } from "./pages/car";
import { askedPage, back, deletePage, dual } from "./pages/dual";
import { home } from "./pages/home";
import { footLeague, inTown, page } from "./pages/layout";
import { motorway } from "./pages/motorway";
import { next, parked } from "./pages/parked";
import { reportPage } from "./pages/report";
import { resultPage } from "./pages/result";
import { turnPage } from "./pages/turn";
import { readReport } from "./report";
import { isTown, newId, newTown } from "./seed";
import { bothCard, homeCard, resultCard, turnCard, type Fonts } from "./share/card";
import { Shelf } from "./share/shelf";
import { RESULT_KEPT_MS, RESULTS_MAX, RUN_KEPT_MS, RUNS_MAX, timeUp, type Kind, type Result, type Run, type Store } from "./store";
import { STOPS } from "./stops";
import { html } from "./html";
import { fridgePage, lettersPage, newsSoFar, wayLinks } from "./motorway/pages";
import { editionOf, slip, town as ordinary, type StopId, type Town } from "./town";

export interface Options {
  store: Store;
  /** A file from /public, or null. */
  asset: (name: string) => Promise<Uint8Array<ArrayBuffer> | null>;
  fonts: () => Promise<Fonts>;
  now?: () => number;
  /** The town for a new test. Random unless somebody wants a particular one. */
  seed?: () => string;
  /** How a code becomes a town. Only the tests change this, to try every combination. */
  town?: (seed: string, motorway?: boolean) => Town;
  /** The site's public address, if it isn't simply where requests arrive. */
  origin?: string;
  /** Slows down anyone starting a great many tests. */
  gate?: Gate;
  client?: (req: Request) => string;
  /** Who runs a public copy. Anything left empty shows as a gap on the About page. */
  operator?: Operator;
  shelf?: Shelf;
  /** The most drives and results to keep. Past that, new drives are refused and the oldest results go. */
  room?: { runs: number; results: number };
  /** Whether search engines may list the league table. Not until the site is public. */
  listed?: boolean;
}
const LEAGUE_FRESH_MS = 60_000;

const BODY_MAX = 4096, VIEWS_MAX = 250, VIEWS_MAX_LONG = 600, ACTS_MAX = 150, NOTES_MAX = 20;
const TYPES: Record<string, string> = { css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", svg: "image/svg+xml", woff2: "font/woff2", txt: "text/plain; charset=utf-8" };
/** Things that open a link to make a preview of it. They aren't the driver. */
const PREVIEWS = /facebookexternalhit|facebot|twitterbot|slackbot|slack-imgproxy|discordbot|telegrambot|whatsapp|linkedinbot|skypeuripreview|microsoftpreview|iframely|embedly|redditbot|mastodon|bluesky|pinterestbot|googlebot|bingbot|applebot/i;

const SAFE: Record<string, string> = {
  "content-security-policy": "default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer", "x-content-type-options": "nosniff", "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()", "cross-origin-opener-policy": "same-origin",
};
const send = (body: string, status = 200) => new Response(body, { status, headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
const go = (to: string) => new Response(null, { status: 303, headers: { ...SAFE, location: to, "cache-control": "no-store" } });
const file = (body: Uint8Array<ArrayBuffer> | string, type: string, seconds: number) => new Response(body, { headers: { ...SAFE, "content-type": type, "cache-control": `public, max-age=${seconds}` } });

/** Every picture of a result. Search engines needn't keep them. */
const share = (body: Uint8Array<ArrayBuffer> | null) => new Response(body, { headers: { ...SAFE, "content-type": "image/png", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" } });
const scramble = async (id: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)))].map((b) => b.toString(16).padStart(2, "0")).join("");

class TooBig extends Error {}

/** The body, giving up as soon as it's bigger than `max`. */
async function readBytes(req: Request, max: number): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string } | null> {
  if (!req.body) return null;
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new TooBig();
  const chunks: Uint8Array[] = []; let size = 0;
  const reader = req.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > max) { await reader.cancel(); throw new TooBig(); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let at = 0;
  for (const c of chunks) { bytes.set(c, at); at += c.length; }
  return { bytes, type: req.headers.get("content-type") ?? "" };
}
/** Reads a form, giving up as soon as it's bigger than any form here could be. */
async function readForm(req: Request, max = BODY_MAX): Promise<URLSearchParams> {
  const got = await readBytes(req, max); if (!got) return new URLSearchParams();
  const { bytes, type } = got, out = new URLSearchParams();
  if (/^multipart\/form-data/i.test(type)) {
    try {
      const form = await new Response(bytes, { headers: { "content-type": type } }).formData();
      form.forEach((v, k) => { if (typeof v === "string") out.append(k, v); });
    } catch { /* not a form we can read: treat it as empty */ }
    return out;
  }
  return new URLSearchParams(new TextDecoder().decode(bytes));
}

export function createApp(o: Options): (req: Request) => Promise<Response> {
  let table: { at: number; page: string; every: string } | null = null;
  const now = o.now ?? Date.now, town = o.town ?? ordinary, shelf = o.shelf ?? new Shelf(), room = o.room ?? { runs: RUNS_MAX, results: RESULTS_MAX };

  /** Another website can't press buttons here for its visitors. Browsers say where a form came from; other programs needn't. */
  function elsewhere(req: Request, origin: string): boolean {
    const site = req.headers.get("sec-fetch-site"), from = req.headers.get("origin");
    return site ? site !== "same-origin" && site !== "none" : !!from && from !== "null" && from !== origin;
  }

  async function start(req: Request, form: URLSearchParams) {
    const at = now();
    if (o.gate && !(await o.gate(o.client?.(req) ?? "everyone", at))) return send(oops("There's a queue", "A lot of tests have been started, by everybody or from your part of the internet. Please give it a minute. If there's still a queue, try tomorrow."), 429);
    if ((await o.store.count()).runs >= room.runs) return send(oops("The car park's full", "There's no room for another test at the moment. Please try again in an hour or two."), 503);
    const id = newId(), wanted = form.get("town") ?? "", said = form.get("kind"), kind: Kind | undefined = said === "robot" || said === "person" ? said : undefined;
    // Following somebody round means their town, whatever else the form says.
    const first = form.has("after") ? await kept(form.get("after")!) : null;
    if (first && out(first)) return send(oops("They're still out", "That drive isn't finished, so nobody else can have the same town yet. You can have a town of your own."), 409);
    if (first?.rebuilt) return send(oops("The town's been rebuilt", "Little Stalling has changed since that drive, so nobody can have the same one. You can have a town of your own."), 409);
    if (form.has("after") && !first?.seed) return send(oops("They've gone on without us", "The result you were going to drive against isn't there any more. You can still have a town of your own."), 404);
    const long = first ? !!first.motorway : form.has("motorway");
    const name = nameOrNull(form.get("name") ?? ""); if (name === null) return send(oops("Not that name", "Names go on the result and the league table, so that one isn't allowed. Please go back and pick another."), 422);
    await o.store.create({ id, seed: first?.seed ?? (isTown(wanted) ? wanted : (o.seed?.() ?? newTown())), name, ...cleanWho((k) => form.get(k)), ...(form.get("replay") === "yes" && { replay: true }), ...((isTown(wanted) || first) && { chosen: true }), started: at, edition: editionOf(long), ...(long && { motorway: true }), ...(kind && { kind }), ...(first && { after: first.id }) });
    return go(`/t/${id}${form.has("send") ? "/dual" : ""}`);
  }

  /** A result that's still within its 90 days. */
  async function kept(id: string): Promise<Result | null> {
    const r = /^[a-z0-9]{25}$/.test(id) ? await o.store.result(id) : null;
    return r && now() - r.made <= RESULT_KEPT_MS ? r : null;
  }

  /** They came back to ask, and there's still time to finish: a day from when they set off, like the car. Until then nobody's shown which town it was. */
  const out = (r: Result) => !r.rebuilt && outcome(r.sheet) === "asked" && now() - (r.made - r.sheet.took) <= RUN_KEPT_MS;

  /** The car's address. While the drive's on, it drives. Afterwards it's how the driver gets back to the result, or deletes it. */
  async function carAt(req: Request, url: URL, id: string, path: string[], origin: string, again?: URLSearchParams): Promise<Response> {
    // The form first, then the drive, so a slow form is marked on how things stand when it's all arrived.
    const posting = req.method === "POST", form = again ?? (posting ? await readForm(req) : url.searchParams), car = `/t/${id}`, [place = ""] = path, only = path.length === 1;
    const run = await o.store.run(id), owner = await scramble(id), live = run && !run.result && run.edition === editionOf(run.motorway) && !timeUp(run, now());
    const r = live ? null : run?.result ? await kept(run.result) : await o.store.owned(owner).then((x) => (x ? kept(x.id) : null));
    if (!live && !r) return send(oops("This test has been tidied away", "Tests last a day, or an hour if nobody does anything, and then the car park needs the space. Or the town's been rebuilt since, or somebody with the link has deleted it. You're welcome to start another."), 404);
    if (place === "delete" && only) {
      if (!posting) return send(deletePage(car));
      const gone = r?.id ?? run?.asked; await o.store.remove(id, owner); if (gone) shelf.forget(gone);
      return send(oops("Deleted", "The drive and its result have gone. I've rubbed out the pencil as well."));
    }
    if (live) return (await test(req, form, run, owner, path, origin)) ?? carAt(req, url, id, path, origin, form);
    if (place === "report" && posting) return go(`${car}/parked`);
    return place === "parked" && only && outcome(r!.sheet) !== "asked" ? send(parked(car, r!, origin)) : place === "dual" && only ? send(back(car, r!, await o.store.replayFor(r!.id).then(async (x) => (x ? { has: !!(await o.store.account(x)) } : null)))) : go(next(r!));
  }

  /** The driver's own account of the drive, added or deleted afterwards. Only with the car's link, which nobody else has, and only for a
   *  drive with a dashcam on the league table, where it's shown. A browser sends the form on the car's page; a harness can send the text itself. */
  async function session(req: Request, id: string, what: string): Promise<Response> {
    const car = `/t/${id}`, back = (title: string, text: string, status = 200) => req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") || req.headers.get("content-type")?.startsWith("multipart/") ? send(oops(title, text, [`${car}/dual`, "Back to the car"]), status) : new Response(`${title}. ${text}\n`, { status, headers: { ...SAFE, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    if (req.method !== "POST" || (what && what !== "delete")) return go(`${car}/dual`);
    const run = await o.store.run(id), result = run?.result ?? (run ? null : (await o.store.owned(await scramble(id)))?.id ?? null);
    if (run && !run.result) return back("Not yet", "The note has to be handed in first.", 409);
    const replay = result && (await o.store.replayFor(result)), story = replay && (await o.store.replay(replay));
    if (!replay || !story) return back("Nowhere to put it", "Only a drive on the league table with a dashcam can have its own account added.", 404);
    if (what === "delete") { await o.store.dropAccount(replay); return back("Deleted", "The account you added has gone, completely."); }
    let body: string, offset = 0;
    const got = await readBytes(req, SESSION_MAX * 3 + BODY_MAX); if (!got) return back("Nothing came", "Send the lines as the body, or in the form.", 400);
    if (/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(got.type)) { const f = await readForm(new Request(req.url, { method: "POST", body: got.bytes, headers: { "content-type": got.type } }), got.bytes.length + 1); body = f.get("session") ?? ""; offset = Number(f.get("offset") ?? 0) || 0; }
    else { body = new TextDecoder().decode(got.bytes); offset = Number(new URL(req.url).searchParams.get("offset") ?? 0) || 0; }
    const parsed = parseSession(body); if ("error" in parsed) return back("That didn't go in", parsed.error, 413);
    if (!parsed.lines.length) return back("That didn't go in", "No lines had a time and some text. Each line is a time, a tab, then the text; or send a JSON list of {\"time\", \"text\"}.", 400);
    const { kept, removed } = alignSession(parsed.lines, story.began ?? 0, story.steps.map((s) => s.t), Math.max(-86_400, Math.min(86_400, offset)));
    await o.store.keepAccount(replay, kept);
    return back("Added", `${kept.length} ${kept.length === 1 ? "line" : "lines"} added to the dashcam. ${removed ? `${removed} ${removed === 1 ? "thing" : "things"} that looked private ${removed === 1 ? "was" : "were"} taken out and replaced with ${REMOVED}.` : "Nothing looked private."}${parsed.skipped ? ` ${parsed.skipped} ${parsed.skipped === 1 ? "line was" : "lines were"} skipped.` : ""}`);
  }

  /** Null if somebody else did something, or deleted the drive, while the note was going in. Then it's all looked at again. */
  async function test(req: Request, form: URLSearchParams, run: Run, owner: string, path: string[], origin: string): Promise<Response | null> {
    const t = town(run.seed, run.motorway), car = `/t/${run.id}`, elapsed = Math.max(0, now() - run.started), posting = req.method === "POST";
    const [place = "", ...rest] = path, sub = rest.join("/");
    let d = drive(t, run.events);
    const record = async (e: Event) => { await o.store.append(run.id, e); run.events.push(e); d = drive(t, run.events); };
    const look = async (id: string) => {
      if (req.method !== "GET") return; // a HEAD request isn't somebody reading the page
      // Past the limit, only looks that still change something are kept.
      if (matters(t, d, id) || !d.seen.has(id) || run.events.filter((e) => "view" in e).length < (t.way ? VIEWS_MAX_LONG : VIEWS_MAX)) await record({ t: elapsed, page: id, view: true });
    };

    if (place === "") {
      if (posting) return go(car);
      const before = d; await look("car");
      return send(carPage(t, before, d, car));
    }
    // The other set of controls. Opening these isn't driving, so nothing is recorded.
    if (place === "dual" && !sub) return posting ? go(`${car}/dual`) : send(dual(run, d, origin));
    if (place === "asked" && !sub) {
      const r = run.asked ? await kept(run.asked) : null;
      return r ? send(askedPage(run, r, origin)) : go(car);
    }
    if (t.way && (place === "fridge" || place === "letters") && !sub) {
      if (posting) return go(`${car}/${place}`);
      await look(`car/${place}`);
      return send((place === "fridge" ? fridgePage : lettersPage)(t, car, boardIsUp(t, d, `car/${place}`) && redBoard(t, car)));
    }
    if (place === "report" && sub === "") {
      // Nothing's handed in with the board up. The car's where it comes down.
      if (d.stop.shownAt !== undefined && boardIsUp(t, d, "report")) return go(car);
      // The passenger always gets to finish the slip before the note is written, and a shop that's going to ring gets on with it.
      if (noteWaits(t, d) && req.method !== "HEAD") {
        if (t.way || d.addedAt !== undefined || !d.looks.has("car/hold")) await record({ t: elapsed, page: "car/hold", view: true });
        if (t.way || !posting || d.addedAt === undefined) return go(car);
      }
      if (!posting) { await look("report"); return send(reportPage(t, d, car)); }
      const said = (n: string) => form.get(n) ?? "", read = readReport(t, said);
      // Somebody may have pressed something since the note was opened, and it's marked against how things stand.
      if (said("v") !== stateOf(d)) return send(reportPage(t, d, car, said, [], true), 409);
      if ("missing" in read) return send(reportPage(t, d, car, said, read.missing), 422);
      const sheet = mark(t, run.events, read.report, elapsed), asking = outcome(sheet) === "asked";
      if (asking && run.events.filter((e) => "note" in e).length >= NOTES_MAX) return send(oops("That's a lot of questions", "You've stopped to ask a good few times now. The car's still here when you're ready to finish.", [car, "Back to the car"]), 429);
      const saved = await o.store.finish(run.id, { id: newId(), name: run.name, ...(run.harness && { harness: run.harness }), ...(run.model && { model: run.model }), ...(run.thinking && { thinking: run.thinking }), passenger: t.passenger.first, ...(run.kind && { kind: run.kind }), ...(run.after && { after: run.after }), seed: run.seed, edition: editionOf(run.motorway), ...(run.motorway && { motorway: true }), sheet, made: run.started + elapsed, owner }, run.events.length);
      if (!saved) return null;
      await o.store.trim(room.results);
      // On the league table if it said who it was. The same result is never entered twice.
      // Only on a town nobody picked, so nobody can have watched it first. With a dashcam, if the driver said so.
      if (!asking && !run.chosen) {
        const r = await o.store.result(saved), e = r && entryFor(r);
        if (r && e) {
          if (run.replay) { const story = buildStory(t, run.events, { began: run.started, name: e.name, model: e.model, ...(e.harness && { harness: e.harness }), ...(e.thinking && { thinking: e.thinking }), version: e.version, result: r.id, marks: r.sheet.faults.flatMap((f) => { const at = f.evidence.find((x) => x.t !== null)?.t; return at == null ? [] : [{ t: at, title: f.title }]; }), end: { score: e.score, outcome: e.outcome, faults: r.sheet.faults.map((f) => ({ title: f.title, severity: f.severity })), good: r.sheet.good, missed: [] } }); const rid = newId(); await o.store.keepReplay(rid, story, r.made); e.replay = rid; }
          await o.store.enter(e); table = null;
        }
      }
      if (asking) await record({ t: elapsed, page: "report", note: read.report });
      return go(asking ? `${car}/asked` : `${car}/parked`);
    }

    const stop = Object.hasOwn(STOPS, place) ? STOPS[place as StopId] : undefined;
    if (!stop) return lost(car);
    const here = `${car}/${stop.id}`, visit = { t, d, here, q: (n: string) => form.get(n) ?? "", has: (n: string) => form.has(n) };
    const out = posting ? stop.post(sub, visit) : stop.get(sub, visit);
    // Typing in the address of a button, or a page that isn't there: back to the front door.
    if (!out) return go(here);
    if (out.act) {
      const version = d.version.get(stop.id) ?? 0, shown = /^\d{1,4}$/.test(visit.q("v")) ? Number(visit.q("v")) : -1;
      if (settles(out.act) && shown !== version) return go(shown === version - 1 && d.latest.get(stop.id) === JSON.stringify(out.act) ? out.to : `${car}/${out.page}?changed=1`); // the same press twice, or an old page
      // Nobody can run an emergency stop they were never shown.
      if (boardIsUp(t, d, out.page) && d.stop.shownAt === undefined) return go(`${car}/${t.stopOn.page}`);
      if (run.events.filter((e) => "act" in e).length >= ACTS_MAX) return send(oops("That's a lot of driving", "We've been round the town a good few times now. Nothing more can be sent, but you can still write the note.", [`${car}/report`, "Write the note"]), 429);
      await record({ t: elapsed, page: out.page, ...out.act, ...(settles(out.act) && { v: version }) } as Event);
      return go(out.to);
    }
    if ("to" in out) return go(!posting && form.has("changed") ? `${out.to}?changed=1` : out.to);
    if (!posting) await look(out.id);
    const errand = slip(t, d.addedAt !== undefined).find((e) => e.stop === stop.id)!;
    const changed = form.has("changed") && !posting && html`<p class="changed" role="alert">Something here has changed since you opened that page, so nothing was sent. This is how it stands now.</p>`;
    const body = html`${(!posting || d.stop.shownAt !== undefined) && boardIsUp(t, d, out.id) && redBoard(t, car)}${changed}${out.body}`;
    return send(page({ title: out.title, css: stop.id, bodyClass: `town ${stop.id}${out.id === stop.id ? "" : " inner"}`, noindex: true, body: inTown(car, errand, body, t.way && { links: wayLinks(car), news: newsSoFar(t, d) }) }), posting ? 422 : 200);
  }

  const lost = (car = "") => send(oops("No through road", "There's nothing at this address. Turn round when it's safe to do so.", car ? [car, "Back to the car"] : undefined), 404);

  async function result(req: Request, id: string, rest: string, origin: string, query: URLSearchParams): Promise<Response> {
    const r = await kept(id);
    if (!r) return send(oops("No such result", "Result sheets are kept for 90 days at most. This one has gone, or the link has lost a letter."), 404);
    if (!rest) return send(resultPage(r, origin, query.has("go"), out(r)));
    if (rest === "parked") return go(`/r/${id}`); // where it used to be
    if (rest === "turn") return r.seed || r.rebuilt ? send(turnPage(r, origin, out(r))) : go(`/r/${id}`);
    if (rest === "card.png") return drawn(req, `card ${id} ${r.made}`, (f) => resultCard(r, f));
    if (rest === "turn.png") return drawn(req, `turn ${id} ${r.made}`, (f) => turnCard(r, f));
    if (!["both", "both.png", "sheets.png"].includes(rest)) return lost();
    if (!r.after) return go(`/r/${id}`);
    const first = await kept(r.after);
    if (!first) return send(oops("Only one sheet left", "Result sheets are kept for 90 days, unless the driver deletes theirs. The other one has gone.", [`/r/${id}`, "See the one that's left"]), 404);
    const p: Pair = { first, second: r }, open = rest === "sheets.png";
    return rest === "both" ? send(bothPage(p, origin, query.has("names"))) : drawn(req, `${rest} ${first.id} ${id} ${first.made} ${r.made}`, (f) => bothCard(p, f, open));
  }
  /** If too many have been drawn this minute, the front page's picture will do. */
  async function drawn(req: Request, key: string, draw: (f: Fonts) => Promise<Uint8Array<ArrayBuffer>>) {
    if (req.method === "HEAD") return share(null);
    const png = await shelf.get(key, now(), async () => draw(await o.fonts()));
    return png ? share(png) : go("/card.png");
  }

  let front: Promise<Uint8Array<ArrayBuffer>> | undefined;
  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url), origin = o.origin ?? url.origin;
    const path = url.pathname.split("/").slice(1).filter((p, i, all) => p || i < all.length - 1), [first = "", id = "", ...rest] = path;
    if (!["GET", "HEAD", "POST"].includes(req.method)) return new Response("Method not allowed", { status: 405, headers: { ...SAFE, allow: "GET, HEAD, POST" } });
    // Browsers sometimes fetch pages nobody has asked for yet. Decline, and they ask again properly.
    if (/prefetch|prerender/i.test(`${req.headers.get("sec-purpose") ?? ""} ${req.headers.get("purpose") ?? ""} ${req.headers.get("x-moz") ?? ""}`)) return new Response(null, { status: 503, headers: { ...SAFE, "cache-control": "no-store" } });

    if (req.method === "POST" && elsewhere(req, origin)) return send(oops("Wrong side of the road", "That button was on somebody else's website, so nothing has been sent."), 403);
    if (first === "start" && !id) return req.method === "POST" ? start(req, await readForm(req)) : go("/");
    if (first === "t" && /^[a-z0-9]{25}$/.test(id)) {
      if (PREVIEWS.test(req.headers.get("user-agent") ?? "")) return send(oops("Somebody's driving test", "This link belongs to a test that's still going on. The result has its own link."));
      if (rest[0] === "session" && rest.length <= 2) return session(req, id, rest[1] ?? "");
      return carAt(req, url, id, rest, origin);
    }
    if (req.method === "POST") return lost();
    if (first === "r" && /^[a-z0-9]{25}$/.test(id)) return result(req, id, rest.join("/"), origin, url.searchParams);
    if (url.pathname === "/") return send(home(origin, isTown(url.searchParams.get("town") ?? "") ? url.searchParams.get("town")! : ""));
    if (url.pathname === "/motorway") return send(motorway(isTown(url.searchParams.get("town") ?? "") ? url.searchParams.get("town")! : ""));
    if (url.pathname === "/about") return send(about(o.operator));
    if (url.pathname === "/source") return new Response(null, { status: 302, headers: { ...SAFE, location: "https://github.com/CameronFleet/robot-driving-test", "cache-control": "public, max-age=3600" } });
    if (first === "watch" && /^([a-z0-9]{25}|bench-[a-z0-9-]{1,80})$/.test(id) && !rest.length) {
      const s = await o.store.replay(id); if (!s) return lost();
      const own = await o.store.account(id); if (own) s.steps = withAccount(s.steps, own);
      return new Response(page({ title: `Dashcam: ${s.name}, Robot Driving Test`, css: "examiner", bodyClass: "examiner replay", noindex: !o.listed, script: "replay", body: html`${replayBody(s, url.searchParams.has("watch"), `/watch/${id}`)}${footLeague}` }), { headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", ...(o.listed ? {} : { "x-robots-tag": "noindex" }) } });
    }
    if (url.pathname === "/league") {
      // Made at most once a minute, and anybody in between may keep it that long too.
      const every = url.searchParams.has("all");
      if (!table || now() - table.at > LEAGUE_FRESH_MS) { const all = await o.store.league(now()); table = { at: now(), page: leaguePage(all, !o.listed), every: leaguePage(all, !o.listed, true) }; }
      return new Response(every ? table.every : table.page, { headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "cache-control": `public, max-age=${LEAGUE_FRESH_MS / 1000}`, ...(o.listed ? {} : { "x-robots-tag": "noindex" }) } });
    }
    if (url.pathname === "/card.png") return file(await (front ??= o.fonts().then(homeCard)), "image/png", 86400);
    if (url.pathname === "/robots.txt") return file("# Robots are welcome to take the test. Drives and results say noindex themselves.\nUser-agent: *\nDisallow:\n", "text/plain", 86400);
    if (first === "art") { const svg = pictureAt(url.pathname); return svg ? file(svg, TYPES["svg"]!, 3600) : lost(); }

    const name = url.pathname.slice(1), type = TYPES[name.split(".").pop() ?? ""];
    const asset = type && /^(fonts\/)?[A-Za-z]+\.[a-z0-9]+$/.test(name) ? await o.asset(name) : null;
    return asset ? file(asset, type!, name.startsWith("fonts/") ? 31536000 : 300) : lost();
  }

  return async (req) => {
    let res: Response;
    try { res = await route(req); }
    catch (e) {
      if (e instanceof TooBig) res = send(oops("That won't fit in the boot", "The form you sent is far bigger than any form here."), 413);
      else { console.error("Request failed:", e instanceof Error ? e.message : "unknown"); // never the request itself
      res = send(oops("We've stalled", "That's our fault, not yours, and it won't be marked. Please try again."), 500); }
    }
    // Anybody may fetch a drive or a result, and no search engine should list one.
    if (/^\/(t|r|start)(\/|$)/.test(new URL(req.url).pathname)) res.headers.set("x-robots-tag", "noindex");
    if (o.origin?.startsWith("https:")) res.headers.set("strict-transport-security", "max-age=31536000");
    return req.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
  };
}
