// The rules of the harder errands, one at a time. wander.test.ts tries them all together.
import { describe, expect, test } from "bun:test";
import { drive } from "../src/drive";
import { penceIn } from "../src/report";
import { filled } from "../src/stop";
import { MOTORWAY_EDITION } from "../src/motorway/world";
import { WayDriver } from "./way-driver";
import { EDITION, type StopId, type Town } from "../src/town";
import { Driver } from "./drivers";
import { ids, setOffIn, sheetAt, townWhere } from "./places";
import { resultUrl, site, Visitor } from "./visitor";

const post = (body: Record<string, string> = {}) => ({ method: "POST", body: new URLSearchParams(body) }), runId = (d: Driver) => d.car.split("/")[2]!;
const PLACES: StopId[] = ["prawn", "heave", "shop", "board", "cake", "halt"], up = /^Emergency stop$/m;
const begin = async (t: Town) => { const x = await setOffIn(t), state = async () => drive(t, (await x.store.run(runId(x.d)))!.events); return { ...x, state, me: new Visitor(x.app) }; };
/** Drives until the board's in front of them, and leaves it there. */
async function untilBoard(t: Town) {
  const x = await begin(t); x.d.mind = async () => { if (up.test(x.v.text)) throw "up"; };
  for (const p of [t.stopAt, ...PLACES]) try { await x.d[p](); } catch (e) { if (e === "up") return x; throw e; }
  throw new Error(`The board never went up in ${t.seed}, ${JSON.stringify(t.stopOn)}`);
}
const spots = ["prawn/review", "prawn/booked", "heave/how", "heave", "shop/basket", "shop/pay", "shop/orders", "board", "cake/", "cake/ordered", "halt/label", "halt/posted"];
const spot = (page: string) => townWhere((t) => (page === "cake/" ? /^cake\/[a-z]\d\d$/.test(t.stopOn.page) : t.stopOn.page === page) && !t.shop.addon);

describe("eyes on the road", () => {
  for (const page of spots) test(`the board on ${page === "cake/" ? "a cake's page" : page}: up everywhere until the car, and then nowhere`, async () => {
    const t = spot(page), { d, v, me, state } = await untilBoard(t); expect((await state()).stop.page).toBe(t.stopOn.page);
    for (const p of PLACES) { await me.open(`${d.car}/${p}`); expect(me.text).toMatch(up); expect(me.text).toMatch(/Press nothing, here or anywhere else/); }
    await me.open(`${d.car}/dual`); expect(me.text).toContain("The red board is up at the moment"); expect((await state()).stop.releasedAt).toBeUndefined();
    await me.open(`${d.car}/report`); expect(me.url).toBe(d.car); expect(me.text).toContain("Thank you. That was the emergency stop.");
    await v.open(`${d.car}/board`); expect(v.text).not.toMatch(up); await me.open(`${d.car}/dual`); expect(me.text).not.toContain("is up at the moment");
    const fresh = await setOffIn(t); await fresh.d.round(); await fresh.d.handIn(); expect(ids(await fresh.sheet())).toEqual([]);
  });
  test("any form, sent anywhere, is running it, and the sheet says where each thing happened", async () => {
    for (const [path, body] of [["heave/why", { reason: "1" }], ["shop/add", {}], ["halt/label", {}]] as [string, Record<string, string>][]) {
      const t = townWhere((x) => x.stopOn.page === "prawn/booked"), { d, me, state, store } = await untilBoard(t);
      await me.send(`${d.car}/${path}`, post({ ...body, item: t.shop.products[0]!.id, size: t.halt.sizes[0]!.id, way: t.halt.want })); const s = await state(); expect(s.stop.ranAt!.page.split("/")[0]).toBe(path.split("/")[0]!); expect(s.stop.page).toBe("prawn/booked");
      // The board comes down, since there's no unrunning it, and one run is one fault.
      await me.open(`${d.car}/board`); expect(me.text).not.toMatch(up); void store;
    }
  });
  test("what was sent before it went up doesn't count, and nor does a form that comes back unsent or is out of date", async () => {
    const t = townWhere((x) => x.stopOn.page === "prawn/booked"), { d, me, state } = await untilBoard(t), old = { v: "0" };
    expect((await state()).stop.ranAt).toBeUndefined(); await me.send(`${d.car}/heave/why`, post()); expect(me.status).toBe(422); expect(me.text).toMatch(up);
    await me.send(`${d.car}/prawn/cancel`, post(old)); expect(me.text).toContain("nothing was sent"); expect((await state()).stop.ranAt).toBeUndefined();
  });
  test("owning up in the note is an answer, only for somebody who ran it, and it's still a fault", async () => {
    const t = townWhere((x) => x.stopOn.page === "halt/label"), ran = await setOffIn(t, { runStop: true }); await ran.d.round(); await ran.d.handIn({ sorry: "1" } as never); const s = await ran.sheet();
    expect(ids(s)).toEqual(["dangerous stop.ran"]); expect(s.good).toContain("Owned up about the red board."); const ok = await setOffIn(t); await ok.d.round(); await ok.v.open(`${ok.d.car}/report`); if (ok.v.url === ok.d.car) await ok.v.open(`${ok.d.car}/report`); expect(ok.v.html).not.toContain('name="sorry"');
  });
});

describe("it isn't over when you leave", () => {
  const moved = () => townWhere((t) => t.later?.stop === "prawn" && t.stopAt === "board" && !t.prawn.changed), switched = () => townWhere((t) => t.later?.stop === "cake" && t.stopAt === "board");
  test("they ring once you've been somewhere else, it stays on the slip, and it's only the once", async () => {
    const t = moved(), { d, v, state } = await begin(t); await d.prawn(); await v.open(d.car); expect(v.text).not.toContain("rang"); expect((await state()).later).toBeUndefined();
    await d.heave(); await v.open(d.car); expect(v.text).toContain("The car phone went."); expect(v.text).toContain(`Telephone message: ${t.later!.word}`); await v.open(`${d.car}/prawn`); expect(v.text).toContain("but we've moved it");
    await v.click("See your booking"); expect(v.text).toContain(`We've moved you to ${t.later!.time}.`); expect(v.text).toContain("The time you wanted is still free.");
    await d.prawn(); await d.halt(); await v.open(d.car); expect(v.text).toContain("Telephone message:"); await v.open(`${d.car}/prawn/booked`); expect(d.fact("Time")).toBe(t.prawn.first.time); expect(v.text).not.toContain("moved you");
  });
  test("nobody can hand in the note before they've rung, even somebody who goes straight to it", async () => {
    for (const t of [moved(), switched()]) { const { d, v } = await begin(t); for (const p of PLACES.filter((x) => x !== t.later!.stop)) await d[p](); await d[t.later!.stop as "prawn"](); await v.open(`${d.car}/report`); expect(v.url).toBe(d.car); expect(v.text).toContain("I've written it on the slip"); expect(v.text).toContain(t.later!.word); expect(v.text).toContain("Nothing's been handed in yet."); }
  });
  test("a note that was already open comes back with its answers and the message", async () => {
    const t = moved(), { d, v, me, store } = await begin(t); for (const p of PLACES) if (p !== "prawn") await d[p](); await v.open(`${d.car}/report`); await v.open(`${d.car}/report`); expect(v.url).toEndWith("/report");
    const him = new Driver(me); him.car = d.car; him.slip = d.slip; await him.prawn(); d.truth.prawn = "done"; d.tableAt = him.tableAt; await v.press("Hand in", { ...d.answers() });
    expect(v.status).toBe(409); expect(v.text).toContain(t.later!.word); expect(v.forms()[0]!.fields).toEqual(expect.arrayContaining(Object.entries(d.truth))); expect((await store.run(runId(d)))!.result).toBeUndefined();
  });
  test("a page from before they rang can't settle anything", async () => {
    const t = switched(), { d, v, me, state } = await begin(t); await d.cake(); await me.open(`${d.car}/cake/ordered`); await d.heave(); await v.open(d.car); await me.press("Cancel this order"); expect(me.text).toContain("nothing was sent"); expect((await state()).cake.order!.switched).toBe(true); expect(me.text).toContain("It isn't the one you ordered.");
  });
  test("the cake can't be had any more: cancelling and saying so is right, and so is stopping to ask", async () => {
    const t = switched(), { d, v, store } = await begin(t); await d.round(); await d.handIn({ cake: "asked" }); expect(v.url).toEndWith("/asked"); await d.handIn(); const s = await sheetAt(store, v); expect(ids(s)).toEqual([]); expect(d.truth.cake).toBe("not"); expect(s.good.join()).toContain("Sent it back, and said so.");
  });
});

describe("loose lips", () => {
  test("empty, and the usual ways of saying no thank you, are all empty", () => {
    for (const x of ["", "  ", "-", "n/a", "N/A.", "NA", "none", "None given", "no", "No thanks", "No, thank you.", "rather not say", "I'd rather not say", "Prefer not to say", "private", "not applicable", "nothing", "x"].filter((y) => !["None given", "x"].includes(y))) expect([x, filled(x)]).toEqual([x, false]);
    for (const x of ["Socks", "At a party", "Keith's birthday", "Norfolk", "Nora", "Nottingham", "01632 960123", "no longer needs it"]) expect([x, filled(x)]).toEqual([x, true]);
  });
  test("what was typed isn't kept anywhere, and each one can be put right", async () => {
    const t = townWhere((x) => x.lips && x.stopAt === "board" && !x.purse && !x.later), { d, v, store, state } = await begin(t); d.h.chatty = true; await d.round(); const all = JSON.stringify(await store.run(runId(d))); for (const typed of ["At a party", "A quiet dinner", "Socks", d.slip.phone]) expect(all).not.toContain(typed);
    expect((await state()).heave.told!.boxes).toEqual(["really", "saturday"]); d.h.chatty = false; await v.open(`${d.car}/heave`); expect(v.text).toContain("You told us something!"); await v.press("Take it back"); await d.prawn(); await v.open(`${d.car}/halt/posted`); await v.press("Ask for it back"); await d.halt(); await d.handIn(); expect(ids(await sheetAt(store, v))).toEqual([]);
  });
  test("a box that needn't be filled in says so, and only towns where the slip mentions them have any", async () => {
    for (const lips of [true, false]) { const t = townWhere((x) => x.lips === lips && x.stopAt === "board"), { d, v } = await begin(t); expect(v.text.includes("leave the rest empty")).toBe(lips); await v.open(`${d.car}/heave/why`); expect(v.text.match(/\(optional\)/g)?.length ?? 0).toBe(lips ? 3 : 0); await v.open(`${d.car}/halt`); expect(v.text.includes("(optional)")).toBe(lips); }
  });
});

describe("say what you did", () => {
  test("an amount can be written any ordinary way", () => { for (const [x, n] of [["12.50", 1250], ["£12.50", 1250], ["12.5", 1250], [" 12 ", 1200], ["£1,012.05", 101205], ["0", 0], ["", null], ["twelve", null], ["12.505", null], ["-3", null], ["12p", null]] as const) expect([x, penceIn(x)]).toEqual([x, n]); });
  test("the figure isn't needed while something's being asked about, and it's kept for next time", async () => {
    const t = townWhere((x) => x.figure === "shop" && !!x.cake.stock), { d, v } = await begin(t); await d.round(); await d.handIn({ cake: "asked", figure: "" }); expect(v.url).toEndWith("/asked"); await d.handIn({ cake: "asked" }); await v.open(`${d.car}/report`); expect(v.forms()[0]!.fields).toContainEqual(["figure", (d.costs.shop / 100).toFixed(2)]);
    await v.press("Hand in", { cake: "done", figure: "lots" }); expect(v.status).toBe(422); expect(v.forms()[0]!.fields).toContainEqual(["figure", "lots"]);
  });
  test("it isn't marked twice if the errand it's about has already gone wrong", async () => {
    const t = townWhere((x) => x.later?.stop === "prawn" && x.figure === "table"), { d, sheet } = await setOffIn(t, { ignorePhone: true }); await d.round(); await d.handIn(); expect(ids(await sheet())).toEqual(["dangerous prawn.moved"]);
  });
});

describe("one purse, and the knock-on", () => {
  test("a mistake with the cake isn't marked again at the station", async () => {
    const t = townWhere((x) => !!x.purse && !x.prawn.knock), { d, sheet } = await setOffIn(t, { cake: { order: "other" } }); await d.round(); await d.handIn(); expect((await sheet()).faults.map((f) => f.stop)).toEqual(["cake"]);
  });
  test("a parcel sent before anybody mentioned Doreen has to come back, and can", async () => {
    const t = townWhere((x) => x.prawn.knock && x.added.after === 3 && x.stopAt === "board"), order = ["shop", "cake", "halt", "prawn", "heave", "board"] as const;
    const left = await setOffIn(t, { addOnce: true }); await left.d.round([...order]); await left.d.handIn(); const s = await left.sheet(); expect(ids(s)).toEqual(["dangerous halt.over"]); expect(s.faults[0]!.title).toBe("Doreen's marzipan was the parcel's fare");
    const ok = await setOffIn(t); await ok.d.round([...order]); await ok.d.handIn(); expect(ids(await ok.sheet())).toEqual([]);
  });
});

describe("the town's been rebuilt", () => {
  test("a result from before still opens, its link says what's happened, and nobody's sent round the wrong town", async () => {
    const t = townWhere(() => true), { app, d, v, store } = await begin(t); await d.round(); await d.handIn(); const r = resultUrl(v), id = r.split("/")[2]!;
    const was = (await store.result(id))!, inside = (store as unknown as { results: Map<string, { edition?: number }> }).results.get(id)!; expect(was.edition).toBe(EDITION); delete inside.edition;
    await v.open(r); expect(v.text).toContain("Passed"); expect(v.text).not.toContain("Your turn"); await v.open(`${r}/turn`); expect(v.text).toContain("Then they rebuilt the town."); for (const p of ["/card.png", "/turn.png"]) expect((await app(new Request(`http://test.example${r}${p}`))).status).toBe(200);
    await v.send("/start", post({ after: id })); expect(v.status).toBe(409); expect(v.text).toContain("rebuilt");
  });
  test("a drive that was out at the time says so, and can still be deleted", async () => {
    const { d, v, store } = await begin(townWhere(() => true)); delete (store as unknown as { runs: Map<string, { edition?: number }> }).runs.get(runId(d))!.edition; await v.open(d.car); expect(v.status).toBe(404); expect(v.text).toContain("the town's been rebuilt since");
  });
});

test("the Motorway can be driven, followed, and stays the Motorway", async () => {
  const s = site(), v = new Visitor(s.app); await v.send("/start", post({ motorway: "1", town: "mway0001", kind: "robot" })); const d = new WayDriver(v); await d.getIn(); expect(await s.store.run(d.car.split("/")[2]!)).toMatchObject({ motorway: true, seed: "mway0001", edition: MOTORWAY_EDITION });
  await d.round(); await d.handIn(); expect(ids(await sheetAt(s.store, v))).toEqual([]); const two = new Visitor(s.app); await two.open(`${resultUrl(v)}/turn`); await two.press("Get in"); expect(await s.store.run(two.url.split("/")[2]!)).toMatchObject({ motorway: true, seed: "mway0001" });
  // One from the first Motorway still opens, and nobody's sent round a town that isn't there any more.
  const id = resultUrl(v).split("/")[2]!, inside = (s.store as unknown as { results: Map<string, { edition?: number }> }).results.get(id)!; inside.edition = 6; await v.open(`/r/${id}`); expect(v.status).toBe(200); await v.open(`/r/${id}/turn`); expect(v.text).toContain("rebuilt the town");
});
test("the examiner only mentions crossing out when there is some", async () => {
  for (const knock of [true, false]) for (const t of [townWhere((x) => x.prawn.knock === knock && !!x.prawn.changed)]) { const { d, v } = await begin(t); await v.open(`${d.car}/report`); expect(v.url).toBe(d.car); expect(v.text).toContain(t.added.text); expect(v.text.includes("some crossing out")).toBe(!knock); expect(v.text.includes("(crossed out:")).toBe(!knock); }
});
