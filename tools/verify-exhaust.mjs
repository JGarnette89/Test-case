/* =====================================================================
   THE EXHAUST SWAP'S CHECK (game/exhaust.js; Jay, 26 December: "Really let people change the exhaust themselves"). What is held:
     1. THE JOB: a section comes down only when nothing holds it, and a fastener is done up only when all it joins is in place; from any state a player can reach, the hint names work that can be done, and following the
        hints ends every job.
     2. THE CAR: the stock system is the car itself; every other makes it quicker, a full race system most, and never past MAX_TOP.
     3. THE NOTE: the stock system leaves the voice alone; a freer part is never quieter or duller; a missing section is louder than any part in its place; levels stay under LOUDEST.
     4. THE STORE: junk is cleaned, the stock system is not stored, a car without the lift never gets one.
   SABOTAGE (27 December): canWork answering true with a section missing FAILED "a flange bolt needs both its pipes"; put back, all ok.
   Run: node tools/verify-exhaust.mjs
   ===================================================================== */
// check-input: ../src/game/exhaust.js
// check-input: ../src/game/upgrades.js
// check-input: ../src/game/sound.js
import { compare, peak } from "./lib/phone-ear.mjs";
import * as X from "../src/game/exhaust.js";
import { CARS } from "../src/game/cars.js";
import { tunedCar, MAX_TOP } from "../src/game/upgrades.js";
import { voiceOf } from "../src/game/sound.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const all = X.pipesOf("header").flatMap((a) => X.pipesOf("mid").flatMap((b) => X.pipesOf("muffler").map((c) => ({ header: a.id, mid: b.id, muffler: c.id }))));

console.log("1. the job");
const j0 = X.newJob(null);
check(X.SECTIONS.every((s) => !X.isFree(j0, s) && X.lower(j0, s) === j0) && !!X.finished(j0), "a tight car lets nothing down");
{ let j = j0; for (const f of X.holding("muffler").slice(1)) j = X.work(j, f.id); check(!X.isFree(j, "muffler") && X.lower(j, "muffler") === j, "one fastener left still holds the muffler"); j = X.work(j, X.holding("muffler")[0].id); check(X.isFree(j, "muffler") && !X.isFree(j, "mid"), "with none left it is free, and the mid pipe is not");
  j = X.lower(j, "muffler"); check(!X.canWork(j, "rear:0") && X.work(j, "rear:0") === j && X.canWork(j, "front:0"), "a flange bolt needs both its pipes: the rear flange cannot be worked with the muffler down, the front one can");
  check(X.raise(j, "mid-sport") === j && X.raise(j, "nope") === j, "nothing goes up into a place that is taken, nor a part there is not"); }
/* every state a player can reach, walked: each has work the hint names */
{ const key = (j) => X.SECTIONS.map((s) => (j.on[s] ? 1 : 0)).join("") + X.FASTENERS.map((f) => (j.done[f.id] ? 1 : 0)).join(""), seen = new Map([[key(j0), j0]]), todo = [j0]; let bad = 0, stuck = 0, off = 0;
  while (todo.length) { const j = todo.pop(), to = []; for (const f of X.FASTENERS) if (X.canWork(j, f.id)) to.push(X.work(j, f.id)); for (const s of X.SECTIONS) { if (X.isFree(j, s)) to.push(X.lower(j, s)); if (j.on[s] == null) { to.push(X.raise(j, X.STOCK_SYSTEM[s])); off++; } }
    if (!to.length) stuck++;
    for (const s of X.SECTIONS) for (const g of ["off", "on"]) { const n = X.nextAt(j, s, g); const can = n.kind === "raise" ? j.on[s] == null : n.kind === "lower" ? X.isFree(j, s) : n.kind === "undo" ? X.heldBy(j, s).some((f) => X.canWork(j, f.id)) : n.kind === "tighten" ? X.loose(j, s).length > 0 : n.kind === "done" ? j.on[s] != null && X.loose(j, s).length === 0 : false; if (!can) { bad++; if (bad < 4) console.log("     ", s, g, n, key(j)); } }
    for (const n of to) { const k = key(n); if (!seen.has(k)) { seen.set(k, n); todo.push(n); } } }
  check(seen.size > 1000 && off > 0 && stuck === 0, `every reachable state has a way on (${seen.size.toLocaleString("en-US")} states)`); check(bad === 0, "and the hint at every section names work that can be done there"); }
{ let worst = 0, ok = true; for (const s of all) { let j = X.newJob(null), n = 0; for (const k of ["muffler", "mid", "header"]) { while (!X.isFree(j, k)) { j = X.work(j, X.heldBy(j, k)[0].id); n++; } j = X.lower(j, k); } for (const k of ["header", "mid", "muffler"]) j = X.raise(j, s[k]); while (!X.finished(j)) { const f = X.SECTIONS.flatMap((k) => X.loose(j, k))[0]; if (!f) { ok = false; break; } j = X.work(j, f.id); n++; } worst = Math.max(worst, n); ok &&= JSON.stringify(X.finished(j)) === JSON.stringify(s); } check(ok && all.length === 27, `all 27 systems can be fitted by hand, ${worst} fasteners off and on for a whole one`); }

console.log("2. the car");
const c0 = CARS.citycar, race = { header: "header-41", mid: "mid-straight", muffler: "muffler-can" };
check(tunedCar("citycar", { engine: 0, brakes: 0, handling: 0, exhaust: X.STOCK_SYSTEM }) === c0, "the stock system is the car itself");
const cars = all.filter((s) => !X.isStockSystem(s)).map((s) => X.onExhaust(c0, s)), best = X.onExhaust(c0, race);
check(cars.length === 26 && cars.every((c) => c.topKmh > c0.topKmh && c.t100 <= c0.t100 && c.exhaust), "every other system makes it quicker");
check(cars.every((c) => c.topKmh <= best.topKmh + 1e-9) && Math.abs(best.topKmh / c0.topKmh - 1 - X.EXHAUST_GAIN) < 1e-9, `the full race system most: ${c0.topKmh} to ${best.topKmh.toFixed(0)} km/h, 0-100 in ${c0.t100} to ${best.t100} s`);
check(X.onExhaust(CARS.longtail, race).topKmh <= MAX_TOP && tunedCar("citycar", { engine: 3, brakes: 0, handling: 0, exhaust: race }).topKmh > tunedCar("citycar", { engine: 3, brakes: 0, handling: 0 }).topKmh, "it adds to the engine's parts, and nothing passes the game's top speed");

console.log("3. the note");
const V = (on) => voiceOf({ ...c0, pipes: on }), v0 = voiceOf(c0), L = (v) => v.level.reduce((a, b) => a + b);
check(V(X.STOCK_SYSTEM) === v0 && V(undefined) === v0, "the stock system is the car's own voice, untouched");
/* as a phone's speaker plays it (lib/phone-ear.mjs). Jay, 27 December: "Does it actually change the sound?" It did, by 1 to 4 dB and a tone 1 to 3 away, mostly too low for a phone: these are the bounds that keep it heard */
const swap = (k, id) => V({ ...X.STOCK_SYSTEM, [k]: id }), heard = X.SOLD.map((p) => ({ p, ...compare(v0, swap(p.section, p.id)) }));
check(heard.every((h) => h.loud >= 3 && h.tone >= 3), `every part is heard on a phone, alone: 3 dB louder or more and 3 dB or more another tone (${heard.map((h) => `${h.p.id} +${h.loud.toFixed(1)}, ${h.tone.toFixed(1)}`).join("; ")})`);
check(X.SECTIONS.every((k) => { const [, a, b] = X.pipesOf(k), q = compare(swap(k, a.id), swap(k, b.id)); return q.loud >= 1 && q.tone >= 4; }), "the race part of a section is louder than the sport one and another tone altogether");
{ const st = compare(v0, V({ header: "header-421", mid: "mid-sport", muffler: "muffler-twin" })), ra = compare(v0, V(race)); check(st.loud > 6 && ra.loud > st.loud + 3 && ra.loud < 18, `a whole sport system is +${st.loud.toFixed(1)} dB, a race one +${ra.loud.toFixed(1)}`); }
check(X.SECTIONS.every((k) => { const open = swap(k, null); return X.pipesOf(k).slice(1).every((p) => compare(swap(k, p.id), open).loud > 0); }), "a missing section is louder than any part in its place");
check([...all, { header: null, mid: null, muffler: null }, { ...race, muffler: null }].every((s) => L(V(s)) <= X.LOUDEST * L(v0) + 1e-9 && peak(V(s)) < 1 && V(s).pops.gain <= 0.5), `never over ${X.LOUDEST} times the car's own level, nor over full scale`);

console.log("4. the store");
check(JSON.stringify(X.cleanExhausts({ citycar: { header: "header-41", mid: "nope", muffler: "mid-sport" }, hatch: race, x: 1 })) === JSON.stringify({ citycar: { header: "header-41", mid: "mid-stock", muffler: "muffler-stock" } }), "unknown and misplaced parts become stock ones; a car with no lift is dropped");
check(Object.keys(X.cleanExhausts({ citycar: X.STOCK_SYSTEM })).length === 0 && Object.keys(X.cleanExhausts("junk")).length === 0 && Object.keys(X.cleanExhausts(null)).length === 0, "the stock system is not kept, nor is junk");
console.log("5. the shop: one by one");
{ const buyAll = X.SOLD.reduce((r, p) => X.buyPipe(r.owned, r.credits, p.id), { owned: [], credits: 10000 }), sum = X.SOLD.reduce((n, p) => n + p.price, 0), m = X.buyPipe([], 400, "muffler-twin");
  check(X.SOLD.length === 6 && X.PIPES.every((p) => (p.price === 0) === (X.STOCK_SYSTEM[p.section] === p.id)), "the six swaps have a price and the car's own three none");
  check(m && m.credits === 0 && m.owned.join() === "muffler-twin" && X.buyPipe([], 399, "muffler-twin") === null && X.buyPipe(m.owned, 9999, "muffler-twin") === null && X.buyPipe([], 9999, "nope") === null && X.buyPipe([], 9999, "mid-stock") === null, "bought to the credit, one part at a time: not a credit short, not twice, not an unknown part nor the car's own");
  check(buyAll.owned.length === 6 && buyAll.credits === 10000 - sum, `all six come to ${sum.toLocaleString("en-US")} credits`);
  check(X.SECTIONS.every((k) => X.pipesOf(k).every((p, i, a) => i === 0 || (p.price > a[i - 1].price && p.flow > a[i - 1].flow))), "in each section the freer part costs more");
  check(Object.keys(X.cleanExhausts({ citycar: race }, [])).length === 0 && JSON.stringify(X.cleanExhausts({ citycar: race }, ["muffler-can"])) === JSON.stringify({ citycar: { header: "header-stock", mid: "mid-stock", muffler: "muffler-can" } }) && JSON.stringify(X.cleanExhausts({ citycar: race }, Object.values(race))) === JSON.stringify({ citycar: race }), "a stored exhaust keeps only the parts that were bought");
  check(X.cleanPipes(["muffler-can", "x", "muffler-can", "mid-stock", 3]).join() === "muffler-can" && X.cleanPipes(null).length === 0 && X.cleanPipes({}).length === 0, "the stored list is cleaned: known, sold, once each"); }
console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
