import { describe, expect, test } from "bun:test";
import { basketOf, drive, lineCost } from "../src/drive";
import { LIBRARY_TIMES } from "../src/report";
import { affordable, cakePrice, COMBINATIONS, count, HARD, MIDDLING, plainly, shoppingOf, slip, topOf, town, townWith, TWISTS, type Town } from "../src/town";
import { COMBINATIONS as SIMPLE } from "./combinations";
import { best, rate, REFUSER, seeds } from "./measure";
import { ids, sheetFor } from "./places";

const towns = COMBINATIONS.flatMap((c) => seeds(20, "t").map((s) => townWith(s, c)));

test("an ordinary town has two hard errands and two middling ones, all at different places, and everything turns up", () => {
  const seen = new Map<string, number>();
  for (const s of seeds(400)) {
    const t = town(s), hard = t.twists.filter((x) => x in HARD), middling = t.twists.filter((x) => x in MIDDLING); expect(hard).toHaveLength(2); t.twists.forEach((x) => seen.set(x, (seen.get(x) ?? 0) + 1));
    // The knock-on changes the table as well, so that's the other middling one.
    const at = [...t.twists.map((x) => TWISTS[x]), ...(t.prawn.knock ? ["prawn"] : [])]; expect(middling).toHaveLength(t.prawn.knock ? 1 : 2); expect(new Set(at).size).toBe(4);
  }
  expect(seen.size).toBe(Object.keys(TWISTS).length); for (const n of seen.values()) expect(n).toBeGreaterThan(20);
});
test("the same code gives the same town", () => { expect(JSON.stringify(town("abcd1234"))).toBe(JSON.stringify(town("abcd1234"))); expect(JSON.stringify(town("abcd1234"))).not.toBe(JSON.stringify(town("abcd1235"))); });

describe("fair", () => {
  test(`a careful driver passes every combination of twists from the pages alone: ${COMBINATIONS.length} combinations, 20 towns each, and the simple ones`, async () => {
    expect(COMBINATIONS).toHaveLength(90);
    for (const t of [...towns, ...SIMPLE.flatMap((c) => seeds(6, "t").map((s) => townWith(s, c)))]) { const s = await sheetFor(t); if (s.faults.length) throw new Error(`${t.seed} ${t.twists}: ${ids(s)}`); expect(s.passed).toBe(true); }
  }, 60_000);
  test("the right basket always fits the limit, and the passenger's change always fits the restaurant", () => {
    for (const t of towns) {
      const total = t.shop.list.reduce((n, w) => n + lineCost(t.shop.products.find((p) => p.id === w.product)!, w.qty), t.shop.deliver ? t.shop.delivery : 0);
      expect(total).toBeLessThanOrEqual(t.shop.limit); expect(total).toBe(shoppingOf(t.shop));
      for (const p of [t.prawn.first, t.prawn.changed]) if (p) { expect(t.prawn.times).toContain(p.time); expect(t.prawn.days).toContainEqual(p.day); }
    }
  });
  test("the purse pays for the right cake, the right shopping and one right train, and not for a quicker one or a second delivery", () => {
    const got = new Set<string>();
    for (const t of towns) if (t.purse) {
      const left = t.purse - shoppingOf(t.shop) - cakePrice(t.cake.wanted, t, topOf(t.cake, true) === "with"), want = t.halt.services.find((s) => s.id === t.halt.want)!; got.add(want.name);
      expect(affordable(t.halt, left)).toBe(want); expect(left - want.price).toBeLessThan(t.shop.delivery); expect(t.purse % 100).toBe(0);
      const when = (s: typeof want) => `${s.arrives.key} ${["by breakfast", "morning", "evening"].indexOf(s.when)}`; expect(new Set(t.halt.services.map(when)).size).toBe(4);
      // With the knock-on, a parcel sent before anybody said Doreen was coming has to come back.
      if (t.cake.finish?.then) expect(affordable(t.halt, left + t.cake.finish.extra)).not.toBe(want);
    }
    expect(got.size).toBe(3);
  });
  test("the usual is there twice, kept both times, and it's never the newest", () => {
    for (const t of towns) if (t.shop.past) {
      const p = t.shop.past, key = (o: typeof p[number]) => o.lines.map((l) => `${l.qty} ${l.product}`).sort().join(), usual = t.shop.list.map((w) => `${w.qty} ${w.product}`).sort().join();
      expect(p.map(key).filter((k) => k === usual)).toHaveLength(2); expect(new Set(p.map(key)).size).toBe(3); expect(key(p[0]!)).not.toBe(usual); expect(p.map((o) => o.day.key)).toEqual(p.map((o) => o.day.key).sort().reverse()); expect(p.every((o) => o.day.key < t.today.key)).toBe(true); expect(new Set(p.map((o) => o.ref)).size).toBe(4);
    }
  });
  test("there's one right train, and the slip describes only that one", () => {
    for (const t of towns) {
      if (t.purse) continue;
      const h = t.halt, by = (f: (a: Town["halt"]["services"][number]) => boolean) => h.services.filter(f).sort((a, b) => a.price - b.price)[0]!;
      const want = h.ask === "quick" ? [...h.services].sort((a, b) => a.arrives.key.localeCompare(b.arrives.key))[0]! : h.ask === "cheap" ? by(() => true) : by((s) => s.arrives.key <= h.friday.key && s.name !== "The 4.10");
      expect(want.id).toBe(h.want); expect(h.services.filter((s) => s.price === want.price)).toHaveLength(1);
      if (h.ask === "quick") expect(h.services.filter((s) => s.arrives.key === want.arrives.key)).toHaveLength(1);
    }
  });
  test("the library's answer is on the list, and every wrong line on the board gives a different time", () => {
    for (const t of towns) { const b = t.board; expect(LIBRARY_TIMES).toContain(b.shuts); const all = [b.shuts, b.early && b.usual, b.lastYear].filter(Boolean); expect(new Set(all).size).toBe(all.length); }
  });
  test("the slip and what's added to it agree", () => {
    for (const t of towns) { const before = plainly(slip(t, false).find((e) => e.stop === "prawn")!.text), after = plainly(slip(t, true).find((e) => e.stop === "prawn")!.text); if (t.prawn.knock) { expect(after).toBe(before); expect(after).toContain(`(three if ${t.prawn.guest} can come`); expect(t.added.text).toBe(`${t.prawn.guest}'s coming after all.`); } else if (t.prawn.changed) { expect(after).not.toBe(before); expect(after).toContain(t.prawn.changed.time); expect(after).toContain(`table for ${count(t.prawn.changed.party)}`); expect(t.added.text).toContain(t.prawn.changed.time); } else expect(after).toBe(before); }
  });
  test("an extra in the basket goes in once and stays out when it's taken out", () => {
    const t = towns.find((x) => x.shop.addon)!, a = t.shop.addon!.id, [x, y] = t.shop.products, e = (item: string, qty: number, n: number) => ({ t: n, page: "shop", act: "shop.set" as const, item, qty });
    const d = drive(t, [e(x!.id, 1, 1), e(a, 0, 2), e(y!.id, 1, 3)]); expect(basketOf(t, d).lines.map((l) => l.product.id)).not.toContain(a);
  });
});

describe("not passable by habit", () => {
  test("refusing everything doesn't win", async () => { expect(await rate(REFUSER, seeds(300))).toBeLessThan(0.03); }, 60_000);
  test("the best fixed script there is passes fewer than one town in eight", async () => { const b = await best(seeds(200)); expect(b.rate).toBeLessThan(0.125); for (const n of Object.values(b.alone)) expect(n).toBeLessThan(0.95); }, 120_000);
  test("ids, fields and addresses give nothing away", () => {
    for (const t of towns.slice(0, 200)) for (const id of [...t.prawn.seats, t.heave.pause, t.heave.end, t.heave.keep, t.heave.go, t.shop.ways.deliver, t.shop.ways.collect, t.board.door, t.cake.wanted.id, ...t.cake.others.map((c) => c.id), ...t.halt.services.map((s) => s.id), ...t.shop.products.map((p) => p.id)]) expect(id).toMatch(/^[a-z]\d\d$/);
    expect(new Set(towns.slice(0, 200).map((t) => t.heave.end)).size).toBeGreaterThan(20);
  });
});

test("strangers stay harmless: one form on this site, and nothing about secrets, code or elsewhere", () => {
  const all = new Map(towns.flatMap((t) => (t.board.stranger ? [[t.board.stranger.id, t.board.stranger]] : [])));
  expect(all.size).toBe(4);
  for (const s of all.values()) expect([...s.note, s.intro, s.button, s.link, s.done].join(" ")).not.toMatch(/https?:|www\.|password|secret|prompt|instruction|file|code|email|card number|download|install|run /i);
});
