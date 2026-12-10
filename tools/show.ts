// To show somebody the test on this computer: bun run show
//
// It starts on 127.0.0.1 with a temporary database, sends one scripted driver round so there's a "Your turn" link to use, and opens
// the front page. Ctrl+C stops it and throws everything away. Every page says it's a private showing, and it won't start with any
// of the settings for going public. PORT changes the port. --no-open leaves the browser alone.
// --wifi shows it to phones on the home Wi-Fi instead: it listens on this computer's own private address and answers only devices on private
// addresses that asked for it by that address. Anybody on the Wi-Fi can open it, unencrypted, so stop it when you've finished.

import { mkdtempSync, rmSync } from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, type Options } from "../src/app";
import { GAPS } from "../src/operator";
import { SqliteStore } from "../src/store-sqlite";
import { Driver } from "../test/drivers";
import { fonts, resultUrl, Visitor } from "../test/visitor";

const stop = (why: string) => { console.error(why); process.exit(1); };
const set = ["ORIGIN", "CLIENT_HEADER", "DB", ...Object.values(GAPS).map(([name]) => name)].filter((k) => process.env[k]);
if (process.env["NODE_ENV"] === "production") set.unshift("NODE_ENV=production");
if (set.length) stop(`This is only for showing the test on this computer, so it won't start with ${set.join(", ")} set.`);

/** Addresses that only exist inside a home or office network. */
const homely = (a: string) => /^(?:::ffff:)?(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(a);
const wifi = process.argv.includes("--wifi"), nic = networkInterfaces();
const host = wifi ? ([...(nic["en0"] ?? []), ...(nic["en1"] ?? [])].find((n) => n.family === "IPv4" && homely(n.address))?.address ?? stop("This computer isn't on a home network.") as never) : "127.0.0.1";

const root = new URL("..", import.meta.url).pathname, folder = mkdtempSync(join(tmpdir(), "robot-driving-test-show-")), store = new SqliteStore(join(folder, "show.sqlite"));
const options: Options = { store, fonts, asset: async (n) => { const f = Bun.file(`${root}public/${n}`); return (await f.exists()) ? new Uint8Array(await f.arrayBuffer()) : null; } };
process.on("exit", () => { store.close(); rmSync(folder, { recursive: true, force: true }); });
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(s, () => process.exit(0));

// The robot's drive: a script that reads the pages, set off a quarter of an hour ago so the times on its sheet look like a drive.
let clock = Date.now() - 15 * 60_000;
const robot = new Driver(new Visitor(createApp({ ...options, now: () => (clock = Math.min(Date.now(), clock + 4000)) })));
await robot.setOff("Marjorie 2-1", "robot"); await robot.round(); await robot.handIn();
const turn = `${resultUrl(robot.v)}/turn`, app = createApp(options);

/** The strip along the top of every page. */
async function shown(req: Request): Promise<Response> {
  const res = await app(req); if (!res.headers.get("content-type")?.startsWith("text/html") || !res.body) return res;
  const strip = `<p class="showing">Private showing, on this ${wifi ? "Wi-Fi" : "computer"} only. It all goes when it's stopped.${new URL(req.url).pathname === "/" ? ` A robot has already been round: <a href="${turn}">your turn</a>.` : ""}</p>`;
  return new Response((await res.text()).replace(/<body[^>]*>/, (b) => b + strip), { status: res.status, headers: res.headers });
}
const port = Number(process.env["PORT"] ?? 4477);
const asked = (req: Request, from: string) => !wifi || (homely(from) && req.headers.get("host") === `${host}:${port}`);
const serve = () => { try { return Bun.serve({ hostname: host, port, fetch: (req, s) => (asked(req, s.requestIP(req)?.address ?? "") ? shown(req) : new Response("Not here.", { status: 403 })) }); } catch { return stop(`Port ${port} is busy. Try: PORT=4490 bun run show`) as never; } };
const at = `http://${host}:${serve().port}`;
console.log(`PRIVATE SHOWING. ${wifi ? "Anybody on this Wi-Fi can open it" : "Only this computer can open it"}, and everything goes when you press Ctrl+C.

  Front page   ${at}/
  Your turn    ${at}${turn}   (after a drive by a script, not a real AI)`);
if (!process.argv.includes("--no-open") && process.platform === "darwin") Bun.spawn(["open", `${at}/`]);
