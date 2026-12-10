// What a host needs: two versions sharing one file for a moment, and robots let in without search engines listing anybody's drive.
import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteStore } from "../src/store-sqlite";
import { sit } from "./drivers";
import { resultUrl, site, Visitor } from "./visitor";

const inFolder = async (use: (file: string) => Promise<void>) => { const dir = mkdtempSync(join(tmpdir(), "rdt-")); try { await use(join(dir, "db.sqlite")); } finally { rmSync(dir, { recursive: true }); } };
/** How round 5 laid the file out, and what it says to it. */
const ROUND_5 = `PRAGMA journal_mode = WAL;
  CREATE TABLE runs (id TEXT PRIMARY KEY, seed TEXT NOT NULL, name TEXT NOT NULL, started INTEGER NOT NULL, result TEXT, "kind" TEXT, "after" TEXT, "asked" TEXT);
  CREATE TABLE events (n INTEGER PRIMARY KEY AUTOINCREMENT, run TEXT NOT NULL, body TEXT NOT NULL); CREATE INDEX events_run ON events (run, n);
  CREATE TABLE results (id TEXT PRIMARY KEY, made INTEGER NOT NULL, body TEXT NOT NULL, owner TEXT);`;
const layout = (db: Database) => (db.query("SELECT m.type, m.name, c.name AS col, c.type AS kind, c.\"notnull\" AS needed FROM sqlite_master m LEFT JOIN pragma_table_info(m.name) c WHERE m.name NOT LIKE 'sqlite_%'").all() as { needed: number | null }[]);

test("opening an old file only adds to it, and the old version can carry on using it", () => inFolder(async (file) => {
  const old = new Database(file, { create: true, strict: true }); old.exec(ROUND_5);
  old.query('INSERT INTO runs (id, seed, name, started, kind, "after") VALUES (?, ?, ?, ?, ?, ?)').run("a", "s", "n", 1, null, null);
  const before = layout(old), store = new SqliteStore(file), after = layout(old), text = after.map((x) => JSON.stringify(x));
  for (const x of before) expect(text).toContain(JSON.stringify(x));
  for (const x of after.filter((y) => !before.some((z) => JSON.stringify(z) === JSON.stringify(y)))) expect(x.needed ?? 0).toBe(0);
  old.query('INSERT INTO runs (id, seed, name, started, kind, "after") VALUES (?, ?, ?, ?, ?, ?)').run("b", "s", "n", 2, null, null);
  old.query("INSERT INTO events (run, body) SELECT id, ? FROM runs WHERE id = ? AND result IS NULL").run('{"t":1,"page":"car","view":true}', "b");
  expect((await store.run("b"))!.events).toHaveLength(1); expect((await store.run("a"))!.edition).toBeUndefined();
  const again = new SqliteStore(file); expect(layout(old)).toEqual(after); again.close(); store.close(); old.close();
}));

test("if the other copy is writing, it waits", () => inFolder(async (file) => {
  const store = new SqliteStore(file); await store.create({ id: "a", seed: "s", name: "n", started: 0 });
  const other = Bun.spawn([process.execPath, "-e", `import { Database } from "bun:sqlite"; const d = new Database(process.argv[1]); d.exec("BEGIN IMMEDIATE"); console.log("busy"); await Bun.sleep(500); d.exec("COMMIT"); d.close();`, file], { stdout: "pipe" });
  await other.stdout.getReader().read();
  const from = performance.now(); await store.append("a", { t: 1, page: "car", view: true });
  expect(performance.now() - from).toBeGreaterThan(100); expect((await store.run("a"))!.events).toHaveLength(1);
  await other.exited; store.close();
}));

test("robots may fetch everything, and no drive or result is to be listed", async () => {
  const s = site(), v = new Visitor(s.app), tag = async (p: string, init?: RequestInit) => (await s.app(new Request(`http://test.example${p}`, init))).headers.get("x-robots-tag");
  const d = await sit(v), r = resultUrl(v);
  expect((await v.open("/robots.txt")).text).not.toMatch(/Disallow: *\S/);
  for (const p of [d.car, `${d.car}/shop`, `${d.car}/parked`, r, `${r}/turn`, `${r}/card.png`, "/t/nothing"]) expect(await tag(p)).toBe("noindex");
  expect(await tag("/start", { method: "POST", body: new URLSearchParams() })).toBe("noindex");
  for (const p of ["/", "/about"]) expect(await tag(p)).toBeNull();
});
