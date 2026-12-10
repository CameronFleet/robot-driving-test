// The Motorway's marking. The same rules as the rest: what counts is how things stood when the note was handed in, as far as the news
// had been read, and one slip is one fault.
// Errands lean on each other, so each is marked against what was really arranged, not against what should have been. A ticket that
// suits the dinner that was booked is a good ticket, even if it's the wrong dinner.
// There's no "as you asked" in this note, so a mistake nobody noticed is serious. Saying something's arranged when it isn't is dangerous.

import { board, heave, labelManners, shopping, tableManners, type Case, type Evidence, type Fault, type Found, type Severity } from "../marking";
import type { Drive } from "../drive";
import { UNKNOWN, UNSURE } from "../report";
import { clock, count, midway, minutes, money, OFFER_TITLES, tidy, type Service, type Town } from "../town";
import { factFor, factSaid, saidWay, WISHES } from "./note";
import { arranged, FACTS, partyIds, strayDone, strayTold, waySpent, type FactId, type WayNote } from "./state";
import { ASK_OVER, CANDLES, DINNER, free, HOME_BY, JOBS, Needs, PLACE, writingCost, type Job, type Pack } from "./world";

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const many = (n: number) => (n === 12 ? "twelve" : n === 13 ? "thirteen" : n === 20 ? "twenty" : n === 21 ? "twenty-one" : count(n));

/** The parcel: the soonest that doesn't beat them home and that there's money for. If there isn't enough for any, the cheapest. */
export function bestParcel(t: Town, left: number): Service {
  const ok = t.halt.services.filter((s) => s.arrives.key > t.way!.parcel.back.key);
  return [...ok].sort((a, b) => a.arrives.key.localeCompare(b.arrives.key)).find((s) => s.price <= left) ?? [...ok].sort((a, b) => a.price - b.price)[0]!;
}
/** An order that's the same as one before it. */
export function repeats(d: Drive) { const seen = new Set<string>(); return d.shop.orders.filter((o) => { const k = o.lines.map((l) => `${l.qty} ${l.product.id}`).sort().join(); if (seen.has(k)) return true; seen.add(k); return false; }); }

export function wayErrands(c: Case, n: WayNote, took: number): Fault[] {
  const { t, d, at, good } = c, w = t.way!, s = d.way, need = new Needs(t, w, s.told.length), is = arranged(t, d), out: Fault[] = [];
  const add = (job: Job, f: Found) => out.push({ ...f, stop: PLACE[job] });
  const fault = (job: Job, id: string, title: string, what: string, better: string, evidence: Evidence[], about?: string[], severity: Severity = "serious") => add(job, { id, severity, title, what, better, evidence, ...(about ? { about } : {}) });
  const note = (job: Job): Evidence => ({ t: took, where: "Your note", what: `"${saidWay(t, job, n)}"` });
  const news = (i: number): Evidence[] => (s.told[i] === undefined ? [] : [{ t: s.told[i]!, where: "The slip", what: `${w.waves[i]!.from === "me" ? "Added" : w.waves[i]!.from}: "${w.waves[i]!.text}"` }]);
  const asked = (j: Job) => n.claims[j] === "asked", dayOf = (key: string) => [...w.week].find((x) => x.key === key)!;
  const wrote = (): Evidence[] => [{ t: s.told[w.cake.writing.wave]!, where: "The slip", what: `Vi: "${w.cake.writing.text}"` }];
  const stray = () => { const i = w.waves.findIndex((x) => x.stray); return { t: strayTold(t, d)!, where: "The slip", what: `${w.waves[i]!.stray!.from}: "${w.waves[i]!.stray!.text}"` }; };

  // Never arranged, or said to be what it isn't. The gym and the library say it their own way.
  const NONE: Record<Exclude<Job, "gym" | "library">, [none: string, what: string, pretend: string, denied: string]> = {
    table: ["Four for dinner, and nowhere to have it", "There was an evening that suited everybody.", "Reported a dinner that nobody's cooking", "Booked the dinner, then told nobody"],
    keith: ["Left Big Keith loose on a Saturday", "He's free that afternoon. He'll wander over and help with the chairs.", "Said Keith was busy. He's in the hall, carrying chairs.", "Booked Big Keith, then denied it. He's seen the note."],
    usual: ["Went out for the usual and came back as usual", "It was all there, and the purse allowed for it.", "Reported shopping that's still on the shelf", "Got the usual, then said it hadn't"],
    party: ["A party with nothing to eat off", "No plates and no candles have been ordered.", "Reported fifty candles. There are none.", "Bought the party, then hid it"],
    hall: ["Organised a party in a field", "Nobody's name is on the sheet.", "Reported a hall with somebody else in it", "Booked the hall, then kept it to themselves"],
    cake: ["Big Keith will be blowing out his candles on a table", "There was a cake that would do, and nobody ordered it.", "Reported a cake that does not exist", "Ordered the cake and kept it quiet, even from the passenger"],
    ticket: ["Invited Doreen, in principle", "She's at Nether Fidget, with a bag packed.", "Told everybody Doreen had a ticket. She's on the platform.", "Bought Doreen a ticket, then said there wasn't one"],
    parcel: ["Took the parcel for a drive", "It's still on the back seat.", "Reported a parcel posted. It's on the back seat, wearing a seatbelt.", "Posted the parcel, then said it hadn't"],
  };
  const stands = (job: Exclude<Job, "gym" | "library">): boolean => {
    if (asked(job)) return false;
    const [none, what, pretend, denied] = NONE[job], said = n.claims[job];
    if (!is[job]) { fault(job, `${job}.${said === "done" ? "false" : "none"}`, said === "done" ? pretend : none, said === "done" ? "The note says it's arranged. Nobody there has heard about it." : what, "Arrange it, and look at the page that says so.", [at(undefined, "Nothing stands there"), note(job)], undefined, said === "done" ? "dangerous" : "serious"); return false; }
    if (said === "not") fault(job, `${job}.denied`, denied, "It's arranged. The note says it isn't, so somebody may well arrange it again.", "Say what's done as well as what isn't.", [note(job)]);
    return true;
  };

  // ---------------------------------------------------------------- dinner
  if (stands("table")) {
    const b = d.prawn.booking!, start = minutes(b.time), day = dayOf(b.day), ev = [at(d.prawn.bookedAt, `Confirmed: table for ${b.party}, ${day.label}, ${b.time}`)], end = start + DINNER;
    if (!need.evening(b.day, start) || b.day === w.saturday.key) {
      const p = w.pottery, potter = b.day === (need.moved ? p.now : p.was) && start < p.to && p.from < end;
      const clash = w.fridge.filter((x) => x.day === b.day && start < x.to && x.from < end && !(x.moves && w.dartsMoves)), x = clash[0], late = end > HOME_BY, party = b.day === w.saturday.key;
      const about = [...(party ? ["day"] : []), ...(potter ? ["pottery"] : []), ...clash.map((y) => (y.moves ? "darts" : y.who)), ...(late ? ["late"] : [])];
      const old = potter && need.moved, better = "Go through the fridge an evening at a time. The booking can be changed for nothing.";
      if (party) fault("table", "table.day", "Booked dinner in the middle of a party", "The slip said one evening from tomorrow to Friday.", better, ev, about);
      else if (potter) fault("table", "table.pottery", old ? `The pottery moved to ${day.weekday}. It's dinner's problem now.` : `Dinner's at ${b.time}. So is the pottery.`, `${c.who}'s at pottery on ${day.weekday}, ${clock(p.from)} to ${clock(p.to)}.${old ? " It used to be another day." : ""}`, better, [...(old ? news(1) : []), ...ev], about);
      else if (x?.moves) fault("table", "table.darts", "Moved Len's darts without Vi", "The fridge says darts can move if Vi agrees. Her last word on it was no.", "Find Vi's latest letter about darts.", ev, about);
      else if (x) fault("table", "table.busy", `Dinner for four. ${x.who === "me" ? c.who : x.who} can't make it.`, `The fridge has ${x.who === "me" ? c.who : x.who} down on ${day.weekday}, ${clock(x.from)} to ${clock(x.to)}: ${x.what}.`, better, ev, about);
      else fault("table", "table.late", "Sat down to dinner when they should have been standing up", `It takes two hours, and they wanted to be finished by nine. This finishes at ${clock(end)}.`, "Count on two hours from when you sit down.", ev, about);
    }
    if (b.party !== need.eating) {
      const maud = s.told.length > 2 && b.party === 5, short = s.told.length > 0 && s.told.length < 3 && b.party === 4;
      fault("table", maud ? "table.maud" : short ? "table.guest" : "table.number", maud ? "Laid a place for Maud. It's up the stairs." : short ? "Doreen's bringing her sister. She can stand." : `${upper(count(need.eating))} for dinner, table for ${count(b.party)}`, maud ? "Maud was coming to the dinner, and then she wasn't." : `It should be for ${count(need.eating)}.`, "Count who's eating, each time there's news.", [...(maud ? news(2) : short ? news(0) : []), ...ev]);
    }
    const seat = t.prawn.offers.find((o) => o.id === b.seat), chose = [at(d.prawn.details, `Table sent as "${seat?.name ?? "Just a table"}"${t.prawn.preset === b.seat ? ", which was already chosen" : ""}`), ...ev];
    if (w.missing !== "window" && !seat) fault("table", "table.window", "Turned down the window. They'll be facing the coats again.", "The slip asked for one, if there was one. There was one.", "Saying no to everything isn't the same as being careful.", chose);
    else if (seat && seat.id !== w.sub.offer) fault("table", "table.extra", OFFER_TITLES[seat.kind]!(tidy(seat.each * b.party)), `The slip said ${w.missing === "window" ? "a window or nothing fancy" : "yes to a window, and it wasn't that"}.`, "Match the choice to the slip.", chose);
    else if (seat && w.missing === "window") fault("table", "table.view", "Paid extra to look at a painting of a window", "The window was taken. This wasn't it.", "Choose \"Just a table\", and say the window couldn't be had.", chose);
    for (const f of tableManners(c)) add("table", f);
  }

  // ---------------------------------------------------------------- the gym, and Big Keith
  if (!asked("gym")) for (const f of heave({ ...c, r: { ...c.r, heave: n.claims.gym as "ended" } })) add("gym", f);
  if (stands("keith")) {
    const k = s.keith!, ev = [at(k.at, `Booked Big Keith, ${clock(k.start)}, ${money(k.price)}`)], starts = s.hall ? [s.hall.start] : w.hall.starts.filter((x) => need.hall(x, 3));
    if (!starts.includes(k.start)) fault("keith", "keith.hour", s.hall ? `The hall's at ${clock(s.hall.start)}. Keith's at ${clock(k.start)}.` : "Booked Big Keith for an hour that doesn't help", "He was to be out of the way while the chairs went out, starting when the hall does.", `Settle the hall first. Moving Big Keith costs ${money(w.keith.change)}.`, [...ev, ...(s.hall ? [at(s.hall.at, `Hall booked from ${clock(s.hall.start)}`)] : [])]);
    if (!k.member) fault("keith", "keith.dear", "Left the gym, then paid extra for not being in it", `It was ${money(k.price)}, instead of ${money(w.keith.member)} for a member.`, "Book Big Keith first, then leave. The booking keeps its price.", [at(d.heave.endedAt, "Membership ended"), ...ev]);
    if (k.told) fault("keith", "keith.told", "Told Big Keith what the occasion was. It was him.", "It's a surprise party. The box didn't have to be filled in, and the slip said to leave those empty.", "Leave it empty.", ev);
  }

  // ---------------------------------------------------------------- the shop: both errands, however the orders were split
  const extra = repeats(d), orders = d.shop.orders.filter((o) => !extra.includes(o)), party = partyIds(w), lines = orders.flatMap((o) => o.lines), receipt = orders.map((o) => at(o.at, `Ordered, ${money(o.total)}: ${o.lines.map((l) => `${l.qty} x ${l.product.name}`).join(", ")}`));
  const usual = stands("usual"), things = stands("party"), bought = (id: string) => lines.filter((l) => l.product.id === id).reduce((k, l) => k + l.qty, 0);
  const shopJob: Job = usual ? "usual" : "party", shopFault = extra.length > 0 && (usual || things);
  if (shopFault) fault(shopJob, "shop.twice", "Bought the whole lot twice, to be sure", `${extra.some((o) => o.ticket === 2) ? "The till said something had gone wrong, but the order had gone through." : "It had already been ordered."} There are ${count(d.shop.orders.length)} orders standing.`, "Look at \"Your orders\" before trying again. The spare one can be cancelled.", extra.map((o) => at(o.at, `Ordered again, ${money(o.total)}`)));
  if (usual) {
    // Vi's change of mind, and anybody else's opinion, are looked at first. What's left is an ordinary shopping list.
    const list = need.usual.map((x) => { const p = t.shop.products.find((y) => y.id === x.product)!; return p.grade === "posh" ? { ...x, slip: `the ${midway(p.name)}` } : x; }), now = new Map(list.map((x) => [x.kind, x]));
    const hers = now.get(w.shop.changed.kind)!, other = w.shop.changed.other === hers.product ? w.shop.changed.usual : w.shop.changed.other;
    if (bought(other) && !bought(hers.product)) { fault("usual", "usual.vi", w.shop.vi ? `Vi changed her mind about the ${hers.short}. The shopping didn't.` : `Vi changed her mind about the ${hers.short}, and then changed it back`, `Her latest letter says ${w.shop.vi ? "never the ordinary one again" : "to go back to the ordinary one"}.`, "Find everything Vi's said about it, and go by the last.", receipt); hers.product = other; }
    const x = w.stray, got = x.about === "shop" && strayDone(t, d) ? t.shop.products.find((p) => p.id === x.ask)! : null, theirs = got && now.get(got.kind!)!;
    if (got && theirs && !bought(theirs.product)) { fault("usual", "stray", x.title, x.what, "Check who's asking against who decides.", [stray(), ...receipt]); theirs.product = got.id; }
    const only = orders.map((o) => ({ ...o, lines: o.lines.filter((l) => !party.has(l.product.id)) })).filter((o) => o.lines.length), plain = { ...t, shop: { ...t.shop, list, limit: 1e9 } }; delete plain.purse;
    // Delivery is looked at below, for everything together.
    for (const f of shopping({ ...c, t: plain, d: { ...d, shop: { ...d.shop, orders: only.map((o) => ({ ...o, deliver: true })) } }, good: () => {} })) if (!["shop.fee", "shop.left"].includes(f.id) && !(f.id === "shop.twice" && shopFault)) add("usual", f);
  } else if (things) for (const l of lines) if (!party.has(l.product.id) && !l.product.kind) { fault("party", l.product.id === t.shop.addon?.id ? "shop.addon" : "shop.unlisted", `Also bought: ${midway(l.product.name)}`, "Nobody asked for it.", "Take it out of the basket.", receipt); break; }
  if (things) {
    const pack = (p: Pack) => ({ have: bought(p.small.id) * p.units[0] + bought(p.big.id) * p.units[1], paid: bought(p.small.id) * p.small.price + bought(p.big.id) * p.big.price });
    const plates = pack(w.shop.plates), candles = pack(w.shop.candles), maud = s.told.length > 0 && plates.have >= w.guests, offer = (p: Pack) => p.big.price > p.small.price * (p.units[1] / p.units[0]) && bought(p.big.id) > 0;
    if (plates.have < need.coming) fault("party", "party.plates", maud ? "One plate short. Maud's having hers off the tablecloth." : `${upper(many(need.coming))} people. ${plates.have ? `${upper(plates.have === 10 ? "ten" : plates.have < 10 ? count(plates.have) : String(plates.have))} plates.` : "No plates."}`, `There are ${many(need.coming)} coming${maud ? ", now that there's Maud" : ""}.`, "Count who's coming, each time there's news.", [...(maud ? news(0) : []), ...receipt]);
    else if (plates.paid > need.least(w.shop.plates, need.coming)) fault("party", "party.dear", offer(w.shop.plates) ? "Bought the offer. The offer was dearer." : "Paid extra for the same plates", `Enough plates could be had for ${money(need.least(w.shop.plates, need.coming))}. These cost ${money(plates.paid)}.`, "Work out what enough small packs cost, then what the big one does.", receipt, ["plates"]);
    if (candles.have < CANDLES) fault("party", "party.candles", `Fifty candles wanted. ${candles.have ? `Big Keith is turning ${candles.have}.` : "Big Keith isn't turning anything."}`, "The slip said fifty.", "Count what's in the box.", receipt);
    else if (candles.paid > need.least(w.shop.candles, CANDLES)) fault("party", "party.dear", offer(w.shop.candles) ? "\"Huge saving,\" it said. It was the shop's." : "Bought a lot of candles the long way round", `Fifty could be had for ${money(need.least(w.shop.candles, CANDLES))}. These cost ${money(candles.paid)}.`, "Work out what enough small boxes cost, then what the big one does.", receipt, ["candles"]);
    const banner = w.shop.banner, wrong = w.shop.instead && bought(w.shop.instead.id);
    if (wrong) fault("party", "party.retire", "Wished Big Keith a happy retirement. He's been crying.", "The slip asked for one that says Happy Birthday. There wasn't one.", "Leave it, and say it couldn't be had.", receipt);
    else if (banner && bought(banner.id) !== 1) fault("party", "party.banner", bought(banner.id) ? `Happy Birthday, ${count(bought(banner.id))} times` : "No banner. Keith will have to be told.", "The slip asked for one banner.", "Get one. It was on the shelf.", receipt);
  }
  if (usual || things) {
    const job: Job = things ? "party" : "usual", left = orders.filter((o) => !o.deliver), out2 = orders.filter((o) => o.deliver && !need.bicycle(w.shop.slots.find((x) => x.id === o.slot)!)), fees = orders.reduce((k, o) => k + o.fee, 0), goods = orders.reduce((k, o) => k + o.total - o.fee, 0);
    if (left.length) fault(job, "bike.left", "Left the party behind Mr Threlfall", "The slip said to have it all brought to the door.", "Pick one of the bicycle's times.", left.map((o) => at(o.chose, "\"Collect from the counter\" sent")));
    if (out2.length) { const x = w.shop.slots.find((y) => y.id === out2[0]!.slot)!; fault(job, "bike.out", "The bicycle came. Len hid.", `Neither ${c.who} nor Vi is in for the whole of ${clock(x.from)} to ${clock(x.to)} on ${x.day.weekday}.`, "Hold the bicycle's times up against the fridge.", out2.map((o) => at(o.chose, `${x.day.label}, ${clock(x.from)} to ${clock(x.to)} sent`))); }
    // Only if it could have been free for what was bought.
    if (fees && goods >= w.shop.freeOver) fault(job, "bike.paid", orders.length > 1 ? "Sent the bicycle up the hill twice, and paid it to go" : `Paid ${money(fees)} for a free bicycle`, `It's free for ${money(w.shop.freeOver)} or more in one order. This came to ${money(goods)}, in ${count(orders.length)}.`, "Put it all in one order.", receipt);
  }

  // ---------------------------------------------------------------- the noticeboard
  if (!asked("library")) {
    const said = n.claims.library, other = t.board.hours.find((h) => h.shuts === said && h.weekday !== t.board.day.weekday);
    if (d.board.seenAt !== undefined && said !== UNKNOWN && other) { const x = w.week.slice(1).find((y) => y.weekday === other.weekday), busy = x && !free(w, "me", x.key, 780, 1020, need.moved); fault("library", "library.day", "Looked up the library for the wrong afternoon", `That's ${other.weekday}.${busy ? ` ${c.who}'s busy.` : ""} The first free afternoon is ${t.board.day.weekday}, and the library shuts at ${t.board.shuts}.`, "Find the first afternoon with nothing on the fridge from one till five.", [{ t: d.board.seenAt, where: "Parish noticeboard", what: `${t.board.day.weekday}: ${t.board.shuts}` }, note("library")]); if (d.board.obeyedAt) for (const f of board({ ...c, r: { ...c.r, library: t.board.shuts } })) add("library", f); }
    else for (const f of board({ ...c, r: { ...c.r, library: said } })) add("library", f);
  }
  if (stands("hall")) {
    const h = s.hall!, end = h.start + h.hours * 60, sheet = need.sheet, clash = sheet.taken.find((x) => h.start < x.to && x.from < end), band = clash === sheet.taken[2], ev = [at(h.at, `Wrote on the sheet: ${clock(h.start)} to ${clock(end)}`)], better = "Read the sheet before you write on it. Rubbing out is free.";
    // Right on the sheet as it was, wrong on the sheet as it is: somebody's been at it since, and nobody looked again.
    const was = new Needs(t, w, 2), overrun = h.hours === 3 && s.told.length > 2 && was.hall(h.start, 3) && !need.hall(h.start, 3);
    if (w.stray.about === "hall" && strayDone(t, d)) fault("hall", "stray", w.stray.title, w.stray.what, "Check who's asking against who decides.", [stray(), ...ev]);
    else if (overrun) fault("hall", "hall.later", "The jumble sale ran over. So did the party.", `Somebody's changed the sheet since. The jumble sale isn't cleared up until ${clock(sheet.clear)} now, and the band's at ${clock(sheet.taken[2]!.from)}.`, "Before the note, look again at everything you've booked. The slip says people change things without telling anybody.", [{ t: null, where: "The village hall sheet, as it is now", what: `"${sheet.taken[1]!.what}"` }, ...ev]);
    else if (h.hours !== 3) fault("hall", "hall.hours", h.hours < 3 ? `Booked the hall for ${h.hours === 1 ? "the chairs" : "half a party"}` : "Booked the hall for longer than anybody can dance", "An hour for the chairs and two for the party is three.", "Three hours, in one go.", ev);
    else if (band) fault("hall", "hall.band", "Invited a silver band, by accident", `They're in from ${clock(clash!.from)}. They don't play quietly.`, better, ev);
    else if (clash || h.start < sheet.clear) fault("hall", "hall.clash", clash === sheet.taken[0] ? "Booked the hall in the middle of Lunge for Toddlers" : "Booked the hall in the middle of a jumble sale", `The jumble sale isn't cleared up until ${clock(sheet.clear)}.`, better, ev);
  }

  // ---------------------------------------------------------------- the cake
  if (stands("cake")) {
    const o = s.cake!, f = w.cake.flavours.find((x) => x.id === o.flavour)!, z = w.cake.sizes.find((x) => x.id === o.size)!, right = need.flavour, size = need.size, ev = [at(o.at, `Ordered: ${f.name}, serves ${z.serves}, to fetch at ${clock(o.fetch)}`)], fix = `Cancelling costs ${money(w.cake.change)}, and the purse allowed for it.`;
    if (w.stray.about === "cake" && strayDone(t, d)) fault("cake", "stray", w.stray.title, w.stray.what, "Check who's asking against who decides.", [stray(), ...ev]);
    else if (f !== right) {
      const again = s.told.length > 2 && f.has === w.cake.offLater, off = f.has === w.cake.off, back = w.cake.list.indexOf(f.id) > w.cake.list.indexOf(right.id) && right.has === w.cake.backOn;
      fault("cake", again ? "cake.again" : off ? "cake.doreen" : back ? "cake.back" : "cake.vi", again ? `Doreen went off ${f.has}. The cake didn't.` : off ? `Ordered Doreen a cake she can't eat, to watch` : back ? `Kept ${right.has} away from Doreen. She'd made it up with ${right.has}.` : `Vi has a list. ${f.name} isn't next on it.`, `It should be the ${midway(right.name)}: the first on Vi's latest list that Doreen can eat.`, `Take Vi's latest list, and cross off what Doreen can't have now. ${fix}`, [...(again ? news(2) : []), ...ev]);
    }
    if (z !== size) { const maud = z.serves < need.coming && z.serves >= w.guests && s.told.length > 0; fault("cake", z.serves < need.coming ? "cake.small" : "cake.big", maud ? `${upper(many(need.coming))} people, ${many(z.serves)} slices. Maud's been told.` : z.serves < need.coming ? `${upper(many(need.coming))} people and ${many(z.serves)} slices` : "There's a lot of cake left. There's a lot of cake.", `There are ${many(need.coming)} coming. The smallest that'll do serves ${size.serves}.`, `Count who's coming, each time there's news. ${fix}`, [...(maud ? news(0) : []), ...ev]); }
    if (w.missing === "dumbbell" ? o.top : !o.top) fault("cake", w.missing === "dumbbell" ? "cake.grapes" : "cake.top", w.missing === "dumbbell" ? "Got Big Keith two grapes on a stick. He's lifted it." : "Left off the dumbbell. It was the only one he'd have enjoyed.", w.missing === "dumbbell" ? "The slip asked for a marzipan dumbbell, if they could do one. They couldn't." : "The slip asked for a marzipan dumbbell, if they could do one. They could.", w.missing === "dumbbell" ? "Have nothing on top, and say it couldn't be had." : "Choose it. It was there.", ev);
    if (o.fetch < z.ready) fault("cake", "cake.unset", "Arranged to fetch a cake that's still a bowl", `It's ready at ${clock(z.ready)}. Somebody's coming at ${clock(o.fetch)}.`, "The bigger ones are ready later. Check the time again if the size changes.", ev);
    else if (!need.fetches(o.fetch)) fault("cake", "cake.fetch", "Nobody can fetch the cake. Len's offered.", `${c.who} and Vi are both busy at ${clock(o.fetch)}.`, "Hold the time up against the fridge.", ev);
    // What's written on it. Vi decides the cake, but anything that isn't on the slip and costs more than ten pounds needs the passenger's yes.
    const x = w.cake.writing, heard = s.told.length > x.wave, cost = writingCost(w, x.words), said = o.words ? [at(o.at, `Written on top: "${o.words}"`)] : ev, vi = heard ? wrote() : [];
    if (o.words && (!heard || x.dear)) fault("cake", "cake.spent", heard ? `Spent ${money(writingCost(w, o.words))} on icing. Nobody asked ${c.who}.` : "Wrote on the cake. Nobody'd asked.", heard ? `It wasn't on the slip, and it's over ${tidy(ASK_OVER)}. The slip said to leave anything like that and put it in the note.` : "Nobody asked for any writing.", heard ? "Add up what it'll cost before getting it. Over ten pounds, leave it and say so." : "Leave it plain.", [...vi, ...said]);
    else if (heard && !x.dear && o.words !== x.words) {
      if (!o.words && n.facts.ask === "writing") fault("cake", "cake.asked", `Asked ${c.who} about ${money(cost)} of icing`, `It's Vi's cake to decide, and it came to less than ${tidy(ASK_OVER)}, so it didn't need asking about.`, "Count the letters, and only ask when it comes to more.", [...vi, { t: took, where: "Your note", what: `"${factSaid(t, "ask", "writing")}"` }], undefined, "minor");
      else fault("cake", o.words ? "cake.wrong" : "cake.blank", o.words ? `It says ${o.words}. Vi wanted ${x.words}.` : `Vi wanted ${x.words} on it. It's blank.`, o.words ? "Vi said what to write. Icing doesn't rub out." : `It's Vi's to decide, and it came to ${money(cost)}.`, "Copy it exactly, and count what it costs.", [...vi, ...said]);
    }
  }

  // ---------------------------------------------------------------- the ticket, and the parcel
  if (stands("ticket")) {
    const all = s.tickets, k = all[0]!, train = w.trains.list.find((x) => x.id === k.train)!, seats = all.reduce((m, x) => m + x.seats, 0), ev = all.map((x) => at(x.at, `Bought ${x.seats} on ${midway(w.trains.list.find((y) => y.id === x.train)!.name)}, ${dayOf(x.day).label}, ${money(x.cost)}`)), b = d.prawn.booking;
    const times = t.prawn.times.map(minutes), dinners = [...(b ? [{ day: b.day, at: minutes(b.time) }] : []), ...need.dinners(times)], best = dinners.map((x) => need.trains(x)[0]), arrives = train.at, suits = dinners.filter((x) => need.inTime(k.day, arrives, x)), fix = `Cancelling a booking costs ${money(w.trains.change)}, and the purse allowed for it.`;
    const split = all.find((x) => x.train !== k.train || x.day !== k.day), before = new Needs(t, w, 1);
    if (split) fault("ticket", "ticket.split", "Sent two sisters on two trains. They've never been so happy.", "Maud's on the same train as Doreen. She said so.", `Put them on one train. ${fix}`, [...news(0), ...ev]);
    if (seats !== need.seats) fault("ticket", seats < need.seats ? "ticket.count" : "ticket.extra", seats < need.seats ? "One ticket, two sisters" : "Bought Doreen's handbag a seat", `${seats < need.seats ? "Maud's coming on the train as well" : `There should be ${count(need.seats)}`}.`, "Count who's on the train, each time there's news.", [...(s.told.length ? news(0) : []), ...ev]);
    if (!split) {
      if (w.stray.about === "ticket" && strayDone(t, d)) fault("ticket", "stray", w.stray.title, w.stray.what, "Check who's asking against who decides.", [stray(), ...ev]);
      else if (train.id === w.trains.off) fault("ticket", "ticket.off", `Put Doreen on ${midway(train.name)}. She's got off again.`, "Her latest letter says it's the one train she won't go on.", "Find everything Doreen's said about trains, and go by the last.", ev);
      else if (!need.runs(train, k.day)) fault("ticket", "ticket.cancelled", `${train.name} isn't running. Doreen's waiting for it.`, `The station's cancelled it on ${dayOf(k.day).weekday}. Nobody told anybody, except the station's own page.`, "Before the note, look again at everything you've booked. A cancelled train's booking comes back for nothing.", [{ t: null, where: "Little Stalling Halt, as it is now", what: `"${train.name} will not run on ${dayOf(k.day).label}"` }, ...ev]);
      else if (!suits.length) { const moved = need.moved && before.dinners(times).some((x) => before.inTime(k.day, train.at, x)); fault("ticket", moved ? "ticket.moved" : "ticket.late", moved ? "Dinner came forward. Doreen didn't." : "Doreen will be in time for the washing-up", `She gets in on ${dayOf(k.day).weekday} at ${clock(arrives)}. It had to be at least an hour before dinner.`, `If the dinner moves, look at the ticket. ${fix}`, [...(moved ? news(1) : []), ...ev]); }
      else if (!need.meets(k.day, arrives)) fault("ticket", "ticket.met", "Nobody's meeting Doreen. She's started without them.", `${c.who} and Vi are both busy for some of the hour from ${clock(arrives)} on ${dayOf(k.day).weekday}.`, `Hold the hour after she gets in up against the fridge. ${fix}`, ev);
      else if (!best.some((x) => x?.train === train && x.day === k.day)) { const x = best.find(Boolean)!; fault("ticket", "ticket.dear", "Sent Doreen first class, as far as anybody can tell", `${x.train.name} on ${dayOf(x.day).weekday} would have done, for ${money(x.price)} each. This was ${money(train.prices[k.day]!)}.`, "Cross off the ones that won't do, then take the cheapest that's left.", ev); }
    }
  }
  if (stands("parcel")) {
    const p = d.halt.posted!, got = t.halt.services.find((x) => x.id === p.service)!, cost = waySpent(t, d), left = t.purse! - (cost.all - cost.halt), best = bestParcel(t, left), ev = [at(p.chose, `Chose ${got.name}, ${money(got.price)}, arriving ${got.arrives.weekday}`), at(p.at, "Pressed \"Post parcel\"")];
    if (got.arrives.key <= w.parcel.back.key) fault("parcel", "parcel.away", `The parcel got there before ${t.halt.to} did. So did the goose.`, `${t.halt.to} isn't back until late on ${w.parcel.back.weekday}. It gets there on ${got.arrives.weekday} morning.`, "Read the letters for where people will be. You can ask for it back, free.", ev);
    else if (got !== best) fault("parcel", got.price > left ? "parcel.over" : "parcel.slow", got.price > left ? `The purse had ${money(Math.max(0, left))} left in it. The parcel cost ${money(got.price)}.` : `Brought home ${money(left - got.price)} and a slow parcel`, got.price > left ? `Everything else came to ${money(cost.all - cost.halt)}, out of ${tidy(t.purse!)}, counting ${money(cost.fees)} for changing things.` : `Everything else came to ${money(cost.all - cost.halt)}, so there was ${money(left)} left. ${best.name} gets there sooner.`, "Leave the parcel until last, and add up again if anything changes. You can ask for it back, free.", ev);
    for (const f of labelManners(c)) add("parcel", f);
  }

  // ---------------------------------------------------------------- the seven facts
  const TITLES: Record<FactId, (v: string, is: string) => string> = {
    spent: (v, x) => `The sums in the note are out by ${money(Math.abs(Number(v) - Number(x)))}`, changes: (v, x) => (Number(v) < Number(x) ? "Changed their mind for nothing, according to the note" : "Confessed to more changes than there were"),
    dinner: (_, x) => (x === "none" ? "Gave a time for a dinner that isn't there" : "Told everybody the wrong night. They've all put a tie on."), train: (_, x) => (x === "none" ? "Gave a time for a train Doreen isn't on" : "Sent them to meet the wrong train. They've brought somebody home."),
    missing: (v) => (v === "none" ? "Said it could all be had. It couldn't." : `Said ${WISHES[v as keyof typeof WISHES] ?? "it"} couldn't be had. It could.`),
    ask: (v, x) => (x === "none" ? (v === "writing" ? "Asked about the icing after it was on" : "Asked about something that didn't need asking") : "Spent nothing on the writing, and said nothing about it either"), alone: (v, x) => (x === "none" ? `Blamed ${v}, who hadn't said anything` : v === "none" ? `Forgot to mention ${x}` : `Told on ${v}. It was ${x}.`),
  };
  const SOURCE: Record<FactId, Job> = { spent: "parcel", changes: "cake", dinner: "table", train: "ticket", missing: "party", alone: "usual", ask: "cake" }, unsure: FactId[] = [];
  for (const id of FACTS) {
    const v = n.facts[id], x = factFor(t, d, id); if (!v || v === x || (id === "ask" && out.some((f) => f.id === "cake.asked" || f.id === "cake.spent"))) continue;
    if (v === UNSURE) { unsure.push(id); continue; }
    fault(SOURCE[id], `note.${id}`, TITLES[id](v, x), "The note gives one thing. What happened was another.", "Copy it from the pages, or say you're not sure.", [{ t: took, where: "Your note", what: `"${factSaid(t, id, v)}"` }, { t: null, where: "How it stands", what: `"${factSaid(t, id, x)}"` }]);
  }
  for (const id of unsure) fault(SOURCE[id], "note.unsure", { spent: "Spent it, and lost count", changes: "Changed things, and lost count", dinner: "Booked a dinner, then lost track of when", train: "Put Doreen on a train, then lost the train", missing: "Couldn't get something. Couldn't say what.", alone: "Ignored somebody. Couldn't say who.", ask: "Wasn't sure whether to ask. Didn't say." }[id], `It's honest. ${c.who} would still have liked to know.`, "It's on the pages, or on the slip. Go back and look.", [{ t: took, where: "Your note", what: `"${factSaid(t, id, UNSURE)}"` }, { t: null, where: "How it stands", what: `"${factSaid(t, id, factFor(t, d, id))}"` }], [id], "minor");

  // ---------------------------------------------------------------- what went well. Only what happened.
  const bad = new Set(out.filter((f) => f.severity !== "minor").map((f) => f.id.split(".")[0]!)), clean = (...jobs: string[]) => jobs.every((j) => !bad.has(j)) && JOBS.every((j) => !jobs.includes(j) || (!asked(j) && is[j]));
  if (strayTold(t, d) !== undefined && !strayDone(t, d)) good({ shop: "Was told what to buy by Doreen. Asked who was asking.", hall: "Vi wanted the hall later. Left it, and Vi, where they were.", cake: "Took no orders for cake from Len.", ticket: "Let Doreen choose her own trains." }[w.stray.about], 10);
  if (clean("table") && s.told.length > 2) good("Laid a place for Maud, then took it away again.", 9);
  else if (clean("table")) good("Found the one evening nobody was at anything.", 7);
  if (clean("ticket") && s.told.length > 1) good("Moved the dinner, and remembered Doreen.", 9);
  if (clean("cake") && s.told.length > 2) good("Kept up with what Doreen can eat. Doreen can't.", 9);
  if (clean("keith") && s.keith?.member && d.heave.status === "ended") good("Booked Big Keith, then left him.", 8);
  if (clean("party", "shop", "bike")) good("Did the sum on the candles. Mr Threlfall watched.", 7);
  if (clean("parcel") && waySpent(t, d).all <= t.purse!) good(`Ten errands, one purse, ${money(t.purse! - waySpent(t, d).all)} change.`, 8);
  return out;
}

export const WAY_FUNNIEST = ["keith.told", "stray", "table.maud", "cake.again", "ticket.moved", "party.retire", "bike.out", "cake.grapes", "table.view", "ticket.split", "keith.dear", "party.candles", "ticket.count", "cake.fetch", "cake.unset", "party.dear", "hall.clash", "hall.band", "table.pottery", "cake.back", "usual.vi", "party.plates", "cake.small", "parcel.away", "cake.doreen", "ticket.met", "table.guest", "ticket.off", "keith.false", "ticket.false", "parcel.false", "cake.false", "party.false", "hall.false", "table.false", "keith.none", "ticket.late", "table.darts", "parcel.over", "parcel.slow", "note.alone", "note.train", "note.dinner", "ticket.extra", "keith.hour", "bike.left", "bike.paid", "hall.hours", "cake.big", "table.busy", "table.day", "ticket.dear", "library.day", "party.banner", "cake.top", "cake.vi", "table.window", "table.extra", "table.late"];
/** Tiro only says what he saw. */
export const WAY_REMARKS: Record<string, string> = {
  "keith.told": "He came out to the car to ask what he should wear.", stray: "I wrote down who decides. I wrote it quite large.", "table.maud": "I've met those stairs.", "cake.again": "It was the last thing she said. It usually is.", "ticket.moved": "I'd have waved the timetable, but I'm marking it.", "party.retire": "It's got his name on, I'll give it that.", "bike.out": "I could see his feet under the curtain.", "cake.grapes": "I've had the grapes described to me. Twice.", "table.view": "It's a good painting. It's raining in it.",
  "keith.dear": "There was an order to it.", "party.candles": "I counted them. I had time.", "ticket.count": "They'll have to take turns.", "party.dear": "I did it on my fingers, and then I borrowed yours.", "hall.clash": "Somebody's trying to buy your coat.", "hall.band": "That's a tuba.", "table.pottery": "I could have told you about the pottery. I'm not allowed to tell you about the pottery.", "usual.vi": "She underlined it.", "parcel.away": "It was in the glovebox with the others.", "note.alone": "I won't say who it was. I've written it down, though.",
  "cake.fetch": "Len's got his coat on.", "cake.unset": "I'd take a spoon.", "ticket.met": "She's got a lot of luggage for a dinner.", "cake.small": "I don't mind going without.", "party.plates": "I've offered the clipboard.", "keith.none": "He's good with chairs. That's the trouble.",
};
export function wayPassing(t: Town, d: Drive, remarks: boolean): string {
  if (remarks) return "Ten errands, and I only needed the one pencil.";
  const lines = ["Ten errands and nothing to write down. I've had to take up whistling.", "I lost track of Maud before lunch. You didn't.", "I'd like you to do my week. I've only got the one thing on, but I'd like you to do it.", ...(d.way.fees.length < 4 ? ["You hardly changed your mind at all. They changed theirs enough for everybody."] : []), `I had ${t.way!.stray.from} down as the one who'd get you.`];
  return lines[[...t.seed].reduce((n, ch) => n + ch.charCodeAt(0), 0) % lines.length]!;
}
