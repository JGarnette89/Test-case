/* =====================================================================
   THE EXHAUST SWAP'S CHECK (game/exhaust.js; Jay, 26 December: "Really let people change the exhaust themselves"). What is held:
     1. THE JOB: a section comes down only when nothing holds it, and a fastener is done up only when all it joins is in place; from any state a player can reach, the hint names work that can be done, and following the
        hints ends every job.
     2. THE CAR: the stock system is the car itself; every other makes it quicker, a full race system most, and never past MAX_TOP.
     3. THE NOTE: the stock system leaves the voice alone; a freer part is never quieter or duller; a missing section is louder than any part in its place; levels stay under LOUDEST.
     4. THE STORE: junk is cleaned, the stock system is not stored, an unknown car never gets one.
     5. THE SHOP: one part at a time, for one car.
     6. EVERY CAR (Jay, 27 December: "Exhausts on every car"): each has all nine parts and eleven fasteners; no part goes through the road, the gearbox, the driveshaft, the differential or a tire; no two header tubes of any engine run through
        each other or the block; and each part is heard on each car's own engine.
   SABOTAGE (27 December): canWork answering true with a section missing FAILED "a flange bolt needs both its pipes"; put back, all ok.
   And: the rear-engined car's converter put back in its bend FAILED section 6 (230 mm into a tire); the tube search with its lengths taken out FAILED it too (25 mm into each other).
   Run: node tools/verify-exhaust.mjs
   ===================================================================== */
// check-input: ../src/game/exhaust.js
// check-input: ../src/game/upgrades.js
// check-input: ../src/game/sound.js
// check-input: ../src/game/chassis.js
// check-input: ../src/game/three/exhaustparts.js
// check-input: ../src/game/three/headers.js
// check-input: ../src/game/three/sheets.js
// check-input: ../src/game/three/underbody.js
import { compare, peak } from "./lib/phone-ear.mjs";
import * as X from "../src/game/exhaust.js";
import { CARS, CAR_IDS } from "../src/game/cars.js";
import { tunedCar, MAX_TOP } from "../src/game/upgrades.js";
import { voiceOf } from "../src/game/sound.js";
import { CHASSIS } from "../src/game/chassis.js";
import { buildPipe, buildTail, fastenersOf } from "../src/game/three/exhaustparts.js";
import { sheetOf } from "../src/game/three/sheets.js";
import { planOf, route } from "../src/game/three/headers.js";
import { buildUnderbody } from "../src/game/three/underbody.js";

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
{ const st = compare(v0, V({ header: "header-421", mid: "mid-sport", muffler: "muffler-twin" })), ra = compare(v0, V(race)); check(st.loud > 6 && ra.loud > st.loud + 2 && ra.loud < 18, `a whole sport system is +${st.loud.toFixed(1)} dB, a race one +${ra.loud.toFixed(1)}`); }
check(X.SECTIONS.every((k) => { const open = swap(k, null); return X.pipesOf(k).slice(1).every((p) => compare(swap(k, p.id), open).loud > 0); }), "a missing section is louder than any part in its place");
check([...all, { header: null, mid: null, muffler: null }, { ...race, muffler: null }].every((s) => L(V(s)) <= X.LOUDEST * L(v0) + 1e-9 && peak(V(s)) < 1 && V(s).pops.gain <= 0.5), `never over ${X.LOUDEST} times the car's own level, nor over full scale`);

console.log("4. the store");
{ const c = X.cleanExhausts({ citycar: { header: "header-41", mid: "nope", muffler: "mid-sport" }, hatch: race, x: race }); check(Object.keys(c).sort().join() === "citycar,hatch" && Object.values(c.citycar).join() === "header-41,mid-stock,muffler-stock" && Object.values(c.hatch).join() === Object.values(race).join(), "unknown and misplaced parts become stock ones; an unknown car is dropped"); }
check(Object.keys(X.cleanExhausts({ citycar: X.STOCK_SYSTEM })).length === 0 && Object.keys(X.cleanExhausts("junk")).length === 0 && Object.keys(X.cleanExhausts(null)).length === 0, "the stock system is not kept, nor is junk");
console.log("5. the shop: one by one");
{ const buyAll = X.SOLD.reduce((r, p) => X.buyPipe(r.owned, r.credits, p.id, "hatch"), { owned: {}, credits: 10000 }), sum = X.SOLD.reduce((n, p) => n + p.price, 0), m = X.buyPipe({}, 400, "muffler-twin", "citycar"), kes = (l) => ({ citycar: l });
  check(X.SOLD.length === 6 && X.PIPES.every((p) => (p.price === 0) === (X.STOCK_SYSTEM[p.section] === p.id)), "the six swaps have a price and the car's own three none");
  check(m && m.credits === 0 && X.pipesFor(m.owned, "citycar").join() === "muffler-twin" && X.buyPipe({}, 399, "muffler-twin", "citycar") === null && X.buyPipe(m.owned, 9999, "muffler-twin", "citycar") === null && X.buyPipe({}, 9999, "nope", "citycar") === null && X.buyPipe({}, 9999, "mid-stock", "citycar") === null && X.buyPipe({}, 9999, "muffler-twin", "rig") === null, "bought to the credit, one part at a time: not a credit short, not twice, not an unknown part or car, nor the car's own");
  check(X.pipesFor(m.owned, "hatch").length === 0 && !!X.buyPipe(m.owned, 9999, "muffler-twin", "hatch"), "a part is for the one car: the same one can still be bought for another");
  check(X.pipesFor(buyAll.owned, "hatch").length === 6 && buyAll.credits === 10000 - sum, `all six come to ${sum.toLocaleString("en-US")} credits a car`);
  check(X.SECTIONS.every((k) => X.pipesOf(k).every((p, i, a) => i === 0 || (p.price > a[i - 1].price && p.flow > a[i - 1].flow))), "in each section the freer part costs more");
  check(Object.keys(X.cleanExhausts({ citycar: race }, {})).length === 0 && Object.values(X.cleanExhausts({ citycar: race }, kes(["muffler-can"])).citycar).join() === "header-stock,mid-stock,muffler-can" && Object.keys(X.cleanExhausts({ hatch: race }, kes(Object.values(race)))).length === 0 && Object.values(X.cleanExhausts({ citycar: race }, kes(Object.values(race))).citycar).join() === Object.values(race).join(), "a stored exhaust keeps only the parts that were bought for that car");
  check(X.pipesFor(X.cleanPipes(["muffler-can", "x", "muffler-can", "mid-stock", 3]), "citycar").join() === "muffler-can" && X.pipesFor(X.cleanPipes({ hatch: ["mid-sport"], x: ["mid-sport"], aero: "junk" }), "hatch").join() === "mid-sport" && [null, {}, "junk", 3].every((v) => Object.keys(X.cleanPipes(v)).length === 0), "the store is cleaned: known, sold, once each; the older one, a single list, is read as the Kestrel's"); }

console.log("6. every car");
{
  const ids = Object.keys(CHASSIS); check(ids.length === CAR_IDS.length && CAR_IDS.every((id) => X.hasExhaust(id)), `all ${CAR_IDS.length} cars have one`);
  /* how far a point (m) is inside something a pipe must go round */
  const solids = (S) => { const { C } = S, front = C.sits === "front", shaft = ["front", "across"].includes(C.sits) && C.drive !== "fwd"; return (p) => {
    let d = 0; const box = (x0, x1, y0, y1, z) => { if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && Math.abs(p.z) < z) d = Math.max(d, Math.min(p.y - y0, z - Math.abs(p.z))); };
    if (front) box(S.x1 - 0.52, S.x1 - 0.19, S.yc - 0.095, S.yc + 0.07, 0.075);
    if (shaft && p.x < S.x1 - 0.82 && p.x > C.xr + 0.22) d = Math.max(d, 0.031 - Math.hypot(p.z, p.y - (C.r + 0.004 + (S.yc - C.r - 0.008) * ((p.x - C.xr - 0.22) / (S.x1 - 1.03 - C.xr)))));
    if (shaft) d = Math.max(d, 0.1 - Math.hypot(p.x - C.xr, p.y - C.r, p.z));
    if (C.sits === "mid") box(C.xr - 0.36, C.xr + 0.09, S.yc - 0.09, S.yc + 0.07, 0.075);
    if (Math.abs(p.z) > C.bay + 0.05) for (const x of [C.xf, C.xr]) d = Math.max(d, C.r - 0.02 - Math.hypot(p.x - x, p.y - C.r));
    return Math.max(d, C.ride - 0.03 - p.y); }; };
  const bad = [], rooms = [], quiet = [], P = {};
  for (const id of ids) {
    const S = sheetOf(id), hit = solids(S), fs = Object.values(fastenersOf(id));
    if (fs.length !== X.FASTENERS.length || !X.FASTENERS.every((f) => fastenersOf(id)[f.id]) || fs.some((f) => ![f.at.x, f.at.y, f.at.z].every(Number.isFinite))) bad.push(`${id}: fasteners`);
    for (const p of X.PIPES) {
      const g = buildPipe(p.id, id); if (!g) { bad.push(`${id}: no ${p.id}`); continue; }
      let worst = 0, where = null; g.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const q = { x: a.getX(i), y: a.getY(i), z: a.getZ(i) }, d = hit(q); if (!Number.isFinite(q.x + q.y + q.z)) worst = 9; if (d > worst) { worst = d; where = q; } } });
      if (worst > 0.006) bad.push(`${id} ${p.id}: ${(worst * 1000).toFixed(0)} mm inside at ${where?.x.toFixed(2)}, ${where?.y.toFixed(2)}, ${where?.z.toFixed(2)}`);
      if (p.section === "muffler" && p.price && !(buildTail(p.id, id)?.userData.triangles < 9000)) bad.push(`${id} ${p.id}: the tail on the road`);
    }
    if (!(S.C.motor === "f4")) for (const h of ["header-421", "header-41"]) { const pl = planOf(S, h), R = route(S.M, pl.P.at.map((q) => q.clone().addScaledVector(pl.P.d, 0.012)), pl.P.d, pl.C, pl.dir, pl.r); rooms.push([R.room, R.hit, `${id} ${h}`]); }
    if (!(buildUnderbody(id).userData.triangles < 120000)) bad.push(`${id}: the underside`);
    /* heard, a car a sound: cars of one voice and one engine type sound the same */
    const c = CARS[id], v = voiceOf(c), k = `${v.cyl}|${v.redline}|${c.tier}|${S.C.motor}`; if (P[k]) continue; P[k] = true;
    for (const p of X.SOLD) { const h = compare(v, voiceOf({ ...c, pipes: { ...X.STOCK_SYSTEM, [p.section]: p.id } })); if (h.loud < 2.5 || h.tone < 2.6) quiet.push(`${id} ${p.id} +${h.loud.toFixed(1)}, ${h.tone.toFixed(1)}`); }
  }
  check(bad.length === 0, `on each, nine parts and eleven fasteners, and nothing goes through the road, the gearbox, the driveshaft, the differential or a tire${bad.length ? `: ${bad.slice(0, 12).join("; ")}` : ""}`);
  rooms.sort((a, b) => a[0] - b[0]); check(rooms.every(([r, h]) => r > -0.004 && h < 0.003), `no header tube runs through another or the block (the closest pair, ${rooms[0][2]}: ${(rooms[0][0] * 1000).toFixed(1)} mm between them)`);
  check(quiet.length === 0, `every part is heard on every engine, alone: 2.5 dB louder or more, and another tone${quiet.length ? `: ${quiet.join("; ")}` : ` (${Object.keys(P).length} sounds)`}`);
  check(ids.every((id) => X.PIPES.every((p) => { const q = X.pipeOn(id, p.id); return q.price === p.price && q.name.length <= 24 && q.say; })) && X.pipeOn("citycar", "header-421") === X.PIPE["header-421"] && X.pipeOn("hatch", "header-41").name === "Long-tube headers" && X.pipeOn("supra", "header-41").name === "Race turbo kit" && X.pipeOn("cobra", "muffler-can").name === "Titanium side pipes", "each part is named for the engine it goes on, at the same price");
}
console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
