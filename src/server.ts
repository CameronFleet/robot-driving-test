// Runs the site on this computer only. DB=file keeps tests between restarts; without it they live in memory.

import { createApp } from "./app";
import { importOurs } from "./league";
import { clientFrom, gate } from "./gate";
import { missing, operatorFrom, originFrom } from "./operator";
import { MemoryStore } from "./store";
import { SqliteStore } from "./store-sqlite";

const { DB, SEED, PORT, CLIENT_HEADER } = process.env, ORIGIN = originFrom(process.env);
// In public, links mustn't be built from whatever address a visitor sends, and somebody has to be answerable for it.
const gaps = missing(process.env);
if (gaps.length) { console.error(`Not ready to be public. Please set:\n${gaps.map((g) => `  ${g}`).join("\n")}`); process.exit(1); }

const root = new URL("..", import.meta.url).pathname;
const read = async (path: string) => { const f = Bun.file(path); return (await f.exists()) ? new Uint8Array(await f.arrayBuffer()) : null; };
let fonts: Promise<{ sign: Uint8Array; hand: Uint8Array }> | undefined;
const store = DB ? new SqliteStore(DB) : new MemoryStore();
const sweep = () => store.sweep(Date.now()).catch(() => console.error("Couldn't tidy up"));
await sweep(); setInterval(sweep, 10 * 60_000);
// Our own drives go on the league table, once. They're in assets/league-ours.json (bun bench/league.ts --ours).
const asset = async (name: string) => ((await Bun.file(`${root}assets/${name}`).exists()) ? await Bun.file(`${root}assets/${name}`).text() : null);
const ours = await importOurs(store, await asset("league-ours.json"), await asset("replays-ours.json"));
console.log(`League: ${ours.ours} of ours, ${ours.dashcams} with dashcams${ours.added ? ` (${ours.added} new)` : ""}.`);

const app = createApp({
  store, operator: operatorFrom(process.env), gate: gate(), client: (req) => clientFrom(req.headers, server.requestIP(req)?.address ?? "unknown", CLIENT_HEADER),
  asset: (name) => read(`${root}public/${name}`),
  fonts: () => (fonts ??= (async () => ({ sign: (await read(`${root}assets/HammersmithOne.ttf`))!, hand: (await read(`${root}assets/PatrickHand.ttf`))! }))()),
  ...(SEED ? { seed: () => SEED } : {}), ...(ORIGIN ? { origin: ORIGIN } : {}),
  // Search engines may list the league table only once the site is public: LISTED=yes.
  listed: process.env["LISTED"] === "yes",
});
const server = Bun.serve({ hostname: "127.0.0.1", port: Number(PORT ?? 4477), fetch: app });
console.log(`Little Stalling is open at ${server.url}`);
