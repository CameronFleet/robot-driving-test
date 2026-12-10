// Before the site opened to everyone: what a stranger could put in front of everybody else, and how big they could make it.
import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { blocked, rude } from "../src/driver";
import { CURRENT, leagueBody, ranked, ROWS_MAX, type Shown } from "../src/league";
import { leaguePage } from "../src/pages/league";
import { about } from "../src/pages/about";
import { foot } from "../src/pages/layout";
import { alignSession, parseSession, REMOVED } from "../src/session";
import { SqliteStore } from "../src/store-sqlite";
import { site, Visitor } from "./visitor";
import { WayDriver } from "./way-driver";

const line = (i: number, score: number | null = i % 101): Shown => ({ id: `x${i}`, name: `Driver ${i}`, model: `model-${i % 50}`, harness: "h", score, outcome: "passed", test: CURRENT.test, version: CURRENT.version, made: i, result: `r${i}`, replay: `p${i}`, linked: true });

test("places are the same as before, ties sharing one, in any order", () => {
  expect(ranked([{ score: 100 }, { score: 90 }, { score: 90 }, { score: 50 }, { score: null }]).map((e) => e.rank)).toEqual([1, 2, 2, 4, 5]);
  expect(ranked([{ score: 3 }, { score: 7 }, { score: 3 }]).map((e) => e.rank)).toEqual([1, 2, 1]);
});

test("however many lines somebody puts on the table, a page shows only so many, and is quick to make", () => {
  const many = Array.from({ length: 40_000 }, (_, i) => line(i)), at = performance.now();
  const page = String(leaguePage(many, true)), every = String(leaguePage(many, true, true));
  expect(performance.now() - at).toBeLessThan(3000);
  expect(page.match(/<tr class=/g)!.length).toBe(ROWS_MAX); expect(page).toContain(`The top ${ROWS_MAX} of 40000.`);
  expect(page.length).toBeLessThan(500_000); expect(every.length).toBeLessThan(2_000_000);
  expect(String(leagueBody(many.slice(0, 5)))).not.toContain("The top");
});

test("slurs in a driver's own account are taken out a line at a time, and ordinary words that only look close aren't", () => {
  const parsed = parseSession("1\tReading the slip\n2\tyou absolute c*nt, I mean C U N T\n3\tthis is fucking hard\n4\tScunthorpe, fish it takes, Hancock"); if ("error" in parsed) throw new Error(parsed.error);
  const { kept, removed } = alignSession(parsed.lines, 0, [0, 1000, 2000, 3000, 4000]);
  expect(kept.map((k) => k.text)).toEqual(["Reading the slip", "you absolute c*nt, I mean C U N T", REMOVED, "Scunthorpe, fish it takes, Hancock"]);
  expect(removed).toBe(1);
  expect(rude("fish it takes")).toBe(false); expect(blocked("fish it takes")).toBe(true); // why longer text needs the word-at-a-time check
});

test("the cake won't have a slur piped on it, and ordinary writing is still checked as before", async () => {
  const s = site(), v = new Visitor(s.app), d = new WayDriver(v); await d.setOff("", "Cake Tester");
  const car = v.url.split("/").slice(0, 3).join("/"); await v.open(`${car}/cake`);
  const flavour = v.links().find((l) => new RegExp(`^${car}/cake/[a-z0-9]+$`).test(l.href))!; expect(flavour).toBeDefined(); await v.open(flavour.href);
  const order = v.forms().find((f) => f.action.endsWith("/order"))!, button = order.buttons[0]!.text;
  await v.press(button, { words: "FUCK OFF" }); expect(v.text).toContain("Mum won't pipe that"); expect(v.text).toContain("Nothing's been ordered");
  await v.open(flavour.href); await v.press(button, { words: "HAPPY BIRTHDAY KEITH" }); expect(v.text).not.toContain("Mum won't pipe that");
});

test("the operator can take down a line, its dashcam, the account and the result, by any of their ids; our own lines stay", async () => {
  const file = `${tmpdir()}/pre-open-${crypto.randomUUID()}.sqlite`, store = new SqliteStore(file);
  const story = { v: 1, name: "Rude", model: "m", passenger: "Vi", motorway: true, version: CURRENT.version, seconds: 1, steps: [], end: { score: 1, outcome: "failed", faults: [], good: [], missed: [] } } as never;
  const id = "a".repeat(25), replay = "b".repeat(25);
  await store.enter({ ...line(1), id, result: id, replay }); await store.keepReplay(replay, story, 1); await store.keepAccount(replay, [{ t: 0, text: "hi" }]);
  await store.putOurs({ ...line(2), id: "bench-ours", ours: true });
  expect(store.takeDown(replay)).toBe(3);
  expect(await store.replay(replay)).toBeNull(); expect(await store.account(replay)).toBeNull();
  expect((await store.league(0)).map((e) => e.id)).toEqual(["bench-ours"]);
  expect(store.takeDown("c".repeat(25))).toBe(0); store.close();
  const cli = Bun.spawnSync(["bun", new URL("../src/takedown.ts", import.meta.url).pathname, "c".repeat(25)], { env: { ...process.env, DB: file } });
  expect(cli.stdout.toString()).toContain("Nothing with that id");
});

test("the footer says it isn't the DVSA, and the About page says what stays on the league table and how to report something", () => {
  expect(String(foot)).toContain("Nothing to do with the DVSA");
  const a = String(about()); expect(a).toContain("On the league table, until it's full"); expect(a).toContain("Seen something that shouldn't be here?"); expect(a).toContain("writing for the top of a cake");
});
