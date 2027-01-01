/* =====================================================================
   POLICE AND SPEED TRAPS (game/police.js, game/traps.js; Jay, 29 December 2026: police "who would chase both the player and NPC cars"; "traffic NOT to effectively move over for the police ... the police car driver is also swimming
   through the traffic, but very intolerant of causing an accident (aside from the chased car which gets a PIT maneuver). This could be a modifier on an exit or along the main highway"). What is held:
     1. NONE UNASKED: with `police` off nobody is ever at a trap and the run's state carries no `police`.
     2. THE TRAPS: on seeds 1-12 every lap has some on the highway, GAP m apart or more, and at least one exit that says so in its name and its line and pays for it; each has a wide shoulder and a place in the right lane to stand by.
     3. THE RADAR: the one who comes under the line is left alone and the one who comes over it is locked on to and gone after, the player and the traffic alike, the police car pulling out before they are level, sooner the faster they come;
        slowing down before the lock clears it; the player is shown it, and not a lock on somebody else; the line is Ontario's.
     4. SWIMMING, AND CAREFUL: over chases driven from traps on several seeds, no police car is in a crash with anybody but the one it was after; none starts a lane change that asks the car behind for more than CARE; those who come up on one it has spun slow down and do not run into it; it comes out of sight of
        the player; the player is told of every one that is after them and of nobody else's; it is rolling as they pass and near them 5 s later; and the traffic makes way for the siren [Jay, 30 December, in place of the line above]:
        those in its lane are asked and nobody else, most are out of it in 8 s, nobody comes into it from beside, and nobody loses their head or is run into over it; before the road parts it is over in a lane that goes where the one it is after does. It drives as the player does (game/flow.js; Jay, 30 December: "Less lane hunting and
        more free to move and flow between traffic"): anywhere across the road, round one car, between four, on the shoulder where the lanes are full, and behind them where that is too, and never cutting in on somebody quicker.
     5. THE PIT: beside a car with nobody else near, it is spun, by a push away from the police car; with somebody close behind it, or the player just behind, it is not, however long they stay there.
     6. CAUGHT ends the run, the car sliding; LOST pays once and is said.
     7. DRAWN: MapRoad.jsx's actorsOf hands it on, three/actors.js paints it and makes a speeder look like anybody else, three/patrol.js keeps the lights off until they are on.
   Sabotaged once each (29 December), and failed as it should: an exit's pay left out (2); the line 20 km/h low (3); the care taken over the car behind left out, which cut in with no room at all (4: the least room left was added for it,
   as the braking asked did not show it); the player never told (4); anybody near a spin ignored (4, 5); getting away not paid (6); the bar always lit (7). The two crashes this found later, a police car coming in from the shoulder on to one still leaving the lane (seed 601) and a car driven into the one it had spun (seed 614), are among its drives (4).
   And on 30 December: setting off only once passed (3); a read that slowing down does not clear (3); no looking far ahead (4). That evening: nobody asked to make way (4); everybody asked, three lanes over (4); the siren frightening people (4); coming into its lane allowed (4); held to the exit its lane goes to (4); never calling it off (6).
   And on 30 December at night, for flow.js: only ever aiming for the middle of a lane (4); no care for whoever comes up behind (4); looking 60 m ahead (4); touching allowed (4); no thought for where the road parts (4); stopping beside its wreck (4); never calling it off, and counting the time while the player crawls (6).
   Usage: node tools/verify-police.mjs
   ===================================================================== */
// check-input: ../src/apps/MapRoad.jsx
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { POLICE, POLICE_PAINT, tripAt, policeTick, policeView, radarView, newPolice, spotOf, patrolAt, inHurry } from "../src/game/police.js";
import { flatOut } from "./lib/flat-out.mjs";
import { CLIMB } from "../src/game/sections.js";
import { HURRY, flowStep, placeOn } from "../src/game/flow.js";
import { TRAPS } from "../src/game/traps.js";
import { TRAPPED, WORDS, sidePay, isSide } from "../src/game/sideroads.js";
import { anyPlace } from "../src/sim/bare.js";
import { panicOf } from "../src/sim/makeway.js";
import { newEndless, enTick, END_WORDS } from "../src/game/endless.js";
import { layoutOf, sectionOfRoad } from "../src/game/sections.js";
import { relOf } from "../src/game/hothead.js";
import { DT, carFor } from "../src/sim/crossing.js";
import { CARS } from "../src/game/cars.js";
import { watched } from "../src/game/watch.js";
import { sirenOf, SIREN, radarBeep } from "../src/game/sound.js";
import { paintOf, TRAFFIC_PALETTE } from "../src/game/three/actors.js";
import { patrolOf, flashAt } from "../src/game/three/patrol.js";
import { threader } from "./lib/threader.mjs";
import { OPTS, atTrap } from "./lib/side-start.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const CAR = "wingedhatch", hand = (aim = 0.7) => threader(CARS[CAR], { aim });
const me = (w) => w.actors.find((a) => a.player);

console.log("1. NONE UNASKED");
{
  let n = 0, es = newEndless(1, { ...OPTS, police: false }); const pol = hand();
  for (let t = 0; t < 40 && !es.end; t += DT) { es = enTick(es, pol(es)); n += es.world.actors.filter((a) => a.police || a.flees).length + ("police" in es ? 1 : 0); }
  check(n === 0, `police off, 40 s: ${n} sightings`);
}

console.log("2. THE TRAPS");
{
  let least = Infinity, most = 0, close = Infinity, exits = Infinity, said = 0, all = 0, paid = 0, stood = 0, spots = 0, wide = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const lay = layoutOf(seed, { sides: true }), us = lay.traps.map((q) => q.u).sort((a, b) => a - b), sides = lay.sides.filter((s) => s.trap);
    least = Math.min(least, us.length); most = Math.max(most, us.length); for (let i = 1; i < us.length; i++) close = Math.min(close, us[i] - us[i - 1]);
    exits = Math.min(exits, sides.length); for (const s of sides) { all++; said += WORDS.trap.some((w) => (s.name ?? "").toUpperCase().includes(w.toUpperCase())) || /speed trap/i.test(JSON.stringify(s)); paid += Math.abs(sidePay(s) - sidePay({ ...s, trap: false }) - TRAPPED.pay) < 1e-9; }
    if (seed <= 3) { const es = newEndless(seed, OPTS), C = es.world.course; for (const trap of es.police.traps) { spots++; const at = spotOf(C, trap); if (!at) continue; stood++; const L = C.at[at.k].layout, p = L.paths[at.route], leg = L.legs[at.s > p.clearAt ? p.to : p.from]; wide += (leg.pos ?? leg.lane) === (leg.across ?? leg.lanes) - 1 && at.end - at.s > 100; } }
  }
  check(least >= 1 && most <= TRAPS.MOST, `on the highway: ${least} to ${most} a lap, of ${TRAPS.MOST} at most`);
  check(close >= TRAPS.GAP, `the nearest two ${Math.round(close)} m apart, ${TRAPS.GAP} or more`);
  check(exits >= 1 && paid === all, `exits patrolled: ${exits} or more a lap; ${paid} of ${all} pay ${TRAPPED.pay} more for it`);
  check(stood === spots && wide === spots, `${stood} of ${spots} have a place to stand, ${wide} beside the right lane with a shoulder to run up`);
}

console.log("3. THE RADAR");
/* A world with a police car standing at the player's next trap, and one other car, driven by hand past it. */
const staged = (i) => {
  const es = atTrap(1, i, { car: CAR }, 420), trap = es.police.traps[i], at = spotOf(es.world.course, trap);
  return (actors, over = {}) => ({ ...es.world, actors: actors(es, at, trap), ...over });
};
const stage = staged(0), long = staged(2);   // `long`: with 600 m of one path before the trap, to come at it from

const lap = (w0, st0, secs, move) => { let w = w0, st = st0, out = null; for (let t = 0; t < secs; t += DT) { w = move({ ...w, t: w.t + DT, tick: (w.tick ?? 0) + 1 }); const r = policeTick(st, w, { sec: 0 }); w = r.world; st = r.st; if (r.result) { out = r.result; break; } } return { w, st, out }; };
{
  check(tripAt(100) === 150 && tripAt(80) === 130 && tripAt(60) === 100, `100 km/h: ${tripAt(100)}; 80: ${tripAt(80)}; 60: ${tripAt(60)}`);
  check(tripAt(100) > CARS.wagon.top * 3.6 && tripAt(100) < CARS.hatch.top * 3.6, `a car the player starts with is left out of it: the Grimsel does ${(CARS.wagon.top * 3.6).toFixed(0)} as it comes, under the ${tripAt(100)} that sets it off`);
  /* `kmh(d)`: how fast they come, by the m still to go to the trap */
  const by = (who, kmh, secs = 40) => {
    const from = Math.min(430, long((es, at) => [at.s]).actors[0] - 80), v0 = kmh(from) / 3.6;
    const w = long((es, at) => { const cop = { ...patrolAt(es.world, es.police.traps[2], 2), id: "cop" }, pl = { ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - from, v: who === "player" ? v0 : 5 }; const o = { ...carFor(es.world, 9001, at.k, at.route, null, "car"), id: "other", s: at.s - from, v: v0, v0 }; return who === "player" ? [pl, cop] : [{ ...pl, s: at.s - from + 30 }, o, cop]; });
    const st = { ...newPolice(trapsOf()), units: { cop: { trap: 0, state: "wait", t: w.t, trip: 150 } }, near: { 0: true } }, saw = { most: 0, locked: null, go: null, line: 0 }, S = w.actors.find((a) => a.id === "cop").s;
    let x = w, q = st; for (let t = 0; t < secs && q.units.cop.state !== "chase"; t += DT) {
      x = { ...x, t: x.t + DT, tick: (x.tick ?? 0) + 1, actors: x.actors.map((a) => (a.id === "cop" ? a : a.id === "other" || who === "player" ? { ...a, v: kmh(S - a.s) / 3.6, s: a.s + a.v * DT } : a)) }; const it = x.actors.find((a) => (who === "player" ? a.player : a.id === "other")); if (it.s > S + 5) break;
      ({ world: x, st: q } = policeTick(q, x, { sec: 0 })); const view = radarView(q, x); if (view) { saw.line++; saw.most = Math.max(saw.most, view.read); if (view.locked) saw.locked ??= S - it.s; } if (q.units.cop.state === "chase") saw.go = S - it.s;
    }
    return { ...saw, unit: q.units.cop, left: q.units.cop.read ?? {} };
  };
  function trapsOf() { return [{ road: "none", at: 0, side: null }]; }
  const flat = (v) => () => v, id = me(long((es) => es.world.actors)).id;
  const a = by("player", flat(145)), b = by("player", flat(156)), c = by("other", flat(145)), d = by("other", flat(156)), e = by("player", flat(220)), f = by("player", (d) => (d > 390 ? 170 : 120));
  check(a.unit.state === "wait" && b.unit.state === "chase" && b.unit.after === id, `the player at 145: ${a.unit.state}; at 156: ${b.unit.state}`);
  check(c.unit.state === "wait" && d.unit.state === "chase" && d.unit.after === "other", `another car at 145: ${c.unit.state}; at 156: ${d.unit.state}`);
  check(b.locked > 250 && b.go > 60 && e.locked > 250 && e.go > b.go + 60, `locked on from ${b.locked?.toFixed(0)} m off at 156 and ${e.locked?.toFixed(0)} at 220, and pulling out with them still ${b.go?.toFixed(0)} and ${e.go?.toFixed(0)} m back`);
  check(f.unit.state === "wait" && f.most > 0.1 && f.most < 1 && !f.locked && !f.left[id], `slowing down before the lock: read ${(f.most * 100).toFixed(0)}%, then ${f.unit.state}`);
  check(a.line > 0 && a.most === 0 && d.locked === null, "the player is shown what it reads, and nothing of a lock on somebody else");
  check(radarBeep({ read: 0.9 }).every < radarBeep({ read: 0.1 }).every && radarBeep({ read: 1, locked: true }).every < radarBeep({ read: 1 }).every && radarBeep({ read: 0 }) === null && radarBeep(null) === null, "it beeps quicker the nearer a lock, and not at all under the line");
}

console.log("4. SWIMMING, AND CAREFUL");
let pit = null, lost = null; const told = { late: 0, yours: 0, other: 0 }, roll = [];   // what policeView says of each chase

{
  const gaps = []; let own = 0, chases = 0, secs = 0, astride = 0, moves = 0, hard = 0, seen = 0, asked = 0, cleared = 0, panics = 0, cutIn = 0, overIt = 0, both = 0, tight = Infinity, spunHit = 0, spins = 0, eased = 0; const spunSeen = new Set(); const bad = [];
  for (const [seed, i, back = 420, aim = 0.7] of [[14, 1], [14, 3, 700], [1007, 3, 700], [47, 0, 700], [47, 2, 700], [1015, 2, 700], [64, 1, 700, 0.8], [1009, 1, 700], [601, 2, 700], [614, 1, 700], [955, 0, 700, 0.8], [1301, 2, 700, 0.5], [1302, 1, 700, 0.5], [1221, 0, 700, 0.8], [2204, 0, 700, "flat"], [3212, 1, 700, "bold"], [3201, 2, 700, "bold"], [3211, 0, 700, "bold"]]) {
    let es = atTrap(seed, i, { car: CAR }, back); const pol = typeof aim === "string" ? flatOut(CARS[CAR], { dodge: 1, bold: aim === "bold" }) : hand(aim), lc = new Map(), heard = new Map(), ids = new Set(), t0 = es.world.t, n0 = es.police.n;
    while (!es.end && es.world.t - t0 < 105 && !(es.world.t - t0 > 28 && !Object.values(es.police.units).some((u) => /seen|chase|scene/.test(u.state)) && !es.police.show)) {
      const was = es; es = enTick(es, pol(es)); const w = es.world, st = es.police;
      if (es.police.show && !was.police.show) lost ??= { was, es };
      const mine = Object.entries(st.units).find(([, u]) => u.state === "chase" && u.after === me(w).id), say = policeView(st, w);
      if (mine) { const key = `${seed}/${i}/${mine[0]}`; if (!told[key]) { told[key] = 1; told.yours++; } if (!say) told.late++; }
      else if (say) told.other++;
      if (mine) { const key = `${seed}/${i}/${mine[0]}`, cop = w.actors.find((a) => a.id === mine[0]), y = relOf(w, me(w), cop).along; let q = roll.find((x) => x.key === key); if (!q) roll.push((q = { key, ahead: y })); if (q.at == null && y < 0) Object.assign(q, { at: w.t, share: cop.v / me(w).v }); if (q.at != null && q.gap == null && w.t > q.at + 5) q.gap = -y; }
      for (const a of w.actors) {
        if (a.siren != null && a.siren === w.t) { asked++; heard.set(a.id, { t: w.t, lane: anyPlace(w, a)?.pos, road: anyPlace(w, a)?.road, moved: false }); if (panicOf(w, a)) panics++; }
        const h = heard.get(a.id); if (h && !h.moved && w.t - h.t < 8) { const p = anyPlace(w, a); if (p && p.road === h.road && p.pos !== h.lane) { h.moved = true; cleared++; } }
        if (a.lc && !a.police && !a.player) { const b = was.world.actors.find((x) => x.id === a.id); if (b && !b.lc && b.sirenOn && b.sirenOn === -Math.sign(a.lc.L0)) cutIn++; }
        if (!a.police) continue;
        if (!ids.has(a.id)) { ids.add(a.id); const r = relOf(w, me(w), a); if (Math.hypot(r.along, r.across) < (w.shapeSight ?? 200)) seen++; }
        const u = st.units[a.id]; if (u?.state !== "chase") continue;
        if (aim === "bold" && u.after === me(w).id && w.t - u.t > 20) { const q = placeOn(w, a, me(w)); gaps.push(q ? q.along : 400); }
        secs += DT; both |= u.after === me(w).id ? 1 : 2;
        /* it has come in front of somebody: what that asks of them */
        const pos = anyPlace(w, a)?.pos, prev = lc.get(a.id) ?? { pos, front: null, near: new Set() }, near = new Set(); if (pos != null && prev.pos != null && pos !== prev.pos) moves++; if (Math.abs(a.off ?? 0) > 0.6) astride += DT;
        const front = new Set(); for (const o of w.actors) { if (o.id === a.id || o.shadow || o.crash) continue; const q = placeOn(w, a, o); if (!q || q.turn > 30 || q.along > 0 || q.along < -80) continue; near.add(o.id); if (Math.abs(q.across) > 1.9) continue; front.add(o.id); if (!prev.front || prev.front.has(o.id) || !prev.near.has(o.id) || o.lc || o.player) continue;
          const dv = (o.v ?? 0) - a.v, room = -q.along - 4.6, ask = dv > 0 ? (dv * dv) / (2 * Math.max(0.1, room)) : 0; tight = Math.min(tight, room); if (ask > POLICE.CARE * 1.3) { hard++; bad.push(`seed ${seed}: ${ask.toFixed(1)} m/s^2 of ${o.id}, ${room.toFixed(1)} m`); } }
        lc.set(a.id, { pos: pos ?? prev.pos, front, near });   // `near`: somebody only now come up to within the 80 m has not been cut in on
      }
      for (const a of w.actors) { if (a.crash?.by === "police" && !spunSeen.has(`${seed}/${i}/${a.id}`)) { spunSeen.add(`${seed}/${i}/${a.id}`); spins++; } if (a.passby != null) eased++; }
      for (const q of w.crashes ?? []) if (q.t === w.t && [q.a, q.b].some((id) => w.actors.find((x) => x.id === id)?.crash?.by === "police")) { spunHit++; bad.push(`seed ${seed}: ${q.a} and ${q.b}, after a spin`); }
      for (const q of w.crashes ?? []) if (q.t === w.t && [q.a, q.b].every((id) => { const x = w.actors.find((y) => y.id === id); return x && !x.player && !x.police && x.crash?.by !== "police"; }) && [q.a, q.b].some((id) => w.t - (heard.get(id)?.t ?? -99) < 8)) { overIt++; bad.push(`seed ${seed}: ${q.a} and ${q.b}, making way`); }
      for (const q of w.crashes ?? []) { if (q.t !== w.t) continue; const cop = [q.a, q.b].map((id) => w.actors.find((x) => x.id === id)).find((x) => x?.police); if (cop && ![q.a, q.b].includes(st.units[cop.id]?.after)) { own++; bad.push(`seed ${seed}: ${q.a} and ${q.b}`); } }
      if (es.end?.why === "pit") pit ??= { es, was };
    }
    chases += es.police.n.onYou + es.police.n.onThem - n0.onYou - n0.onThem;
  }
  check(chases >= 6 && both === 3, `${chases} chases, ${(secs / 60).toFixed(1)} min of them, of the player and of others`);
  const back = gaps.sort((x, y) => x - y)[gaps.length >> 1];
  check(gaps.length * DT > 30 && back < 25, `behind a driver as bold as Jay (tools/lib/flat-out.mjs), from 20 s into the chase on: ${back?.toFixed(0)} m back half the time, over ${(gaps.length * DT).toFixed(0)} s`);
  check(own === 0, `crashes a police car was in, not with the one it was after: ${own} ${bad.join("; ")}`);
  check(moves >= 20 && hard === 0, `${moves} times into another lane, ${hard} that asked the car behind for more than ${POLICE.CARE} m/s^2 ${bad.join("; ")}`);
  check(tight > 0.8, `the least room left in front of the car behind: ${tight.toFixed(1)} m, over 0.8`);
  check(astride / secs > 0.4, `anywhere across the road, as the player: ${((100 * astride) / secs).toFixed(0)}% of the time more than 0.6 m off the middle of a lane`);
  check(spins >= 3 && eased > 0 && spunHit === 0, `${spins} of the traffic spun, and run into where they lay by nobody: ${spunHit}, for those who come up on it ease off`);
  check(seen === 0, `${seen} put in the player's sight`);
  check(told.yours >= 3 && told.late === 0 && told.other === 0, `of ${told.yours} chases of the player every one is said, from the start (${told.late} looks missed), and ${told.other} looks said so of somebody else's`);
  const met = roll.filter((q) => q.gap != null), mid = (l) => l.sort((p, q) => p - q)[l.length >> 1]; check(met.length >= 3 && roll.every((q) => q.ahead > 20) && mid(met.map((q) => q.share)) > 0.45 && mid(met.map((q) => q.gap)) < 90, `off before the player is level in every one; as they pass it is doing ${met.map((q) => (q.share * 100).toFixed(0) + "%").join(", ")} of their speed, and 5 s later is ${met.map((q) => q.gap.toFixed(0)).join(", ")} m back`);
  check(asked >= 20 && cleared / asked > 0.5, `${asked} asked by the siren to make way, and ${cleared} of them out of its lane within 8 s`);
  check(panics === 0 && overIt === 0, `${panics} lost their heads over it and ${overIt} were run into making way`);
  check(cutIn === 0, `${cutIn} came into its lane from beside`);
}

{   // who the siren asks: its own lane, up to a little past the one it is after
  const w0 = long((es, at) => {
    const L = es.world.course.at[at.k].layout, p = L.paths[at.route], pos = (id) => L.legs[id].pos ?? L.legs[id].lane, over = (n) => Object.keys(L.paths).find((r) => { const q = L.legs[L.paths[r].from]; return q.base === L.legs[p.from].base && pos(L.paths[r].from) === pos(p.from) - n && L.paths[r].intent === p.intent; });
    const car = (id, n, lane, d) => ({ ...carFor(es.world, n, at.k, over(lane), null, "car"), id, s: at.s - 500 + d, v: 28 });
    return [{ ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - 700, v: 20 }, { ...patrolAt(es.world, es.police.traps[2], 2), id: "cop", skirt: undefined, dual: undefined, steered: true, off: 0, psi: 0, s: at.s - 500, v: 30, follows: true }, { ...inHurry(es.world, car("T", 9001, 0, 200), 30), id: "T" },
      car("own", 9010, 0, 40), car("far", 9011, 0, 150), car("past", 9012, 0, 330), car("back", 9013, 0, -40), car("left", 9014, 1, 60), car("left2", 9015, 2, 60), car("left3", 9016, 3, 60)];
  });
  w0.actors = w0.actors.map((a) => (a.id === "cop" ? { ...a, hot: { ...a.hot, v: 40, base: 40 }, police: { trap: 2, on: true, after: "T" } } : a));
  const { world: w } = policeTick({ ...newPolice([]), units: { cop: { trap: 2, state: "chase", after: "T", t: w0.t, best: 9, off: 0, hold: 0, rest: 0 } } }, w0, { sec: 0 }), get = (id) => w.actors.find((a) => a.id === id), at = anyPlace(w, get("cop"));
  const all = ["own", "far", "past", "back", "left", "left2", "left3"], said = all.filter((id) => get(id).siren === w.t), should = all.filter((id) => !["past", "back"].includes(id) && anyPlace(w, get(id)).pos === at.pos);
  check(said.join() === should.join() && said.includes("own") && said.includes("far") && !said.includes("left3"), `one tick of it: asked ${said.join(", ")}, and not ${all.filter((x) => !said.includes(x)).join(", ")}`);
  check(all.filter((id) => get(id).sirenOn).length > 0, "and whoever is in the lane beside is told not to come over");
}
{   // out of a lane that leaves for the exit: seed 921's third trap, where one that had caught up was carried off by it
  let es = atTrap(921, 2, { car: CAR }, 700, 45), wrong = 0, chased = 0; const pol = threader(CARS[CAR], { aim: 1, T: 1, nerve: 1.4, brake: 0.8 }), t0 = es.world.t;
  while (!es.end && es.world.t - t0 < 80) { es = enTick(es, pol(es)); const w = es.world; for (const a of w.actors) { if (es.police.units[a.id]?.state !== "chase") continue; chased += DT; const p = anyPlace(w, a), q = anyPlace(w, me(w)); if (p && q && isSide(sectionOfRoad(p.road)) && !isSide(sectionOfRoad(q.road))) wrong += DT; } }
  check(chased > 10 && wrong === 0, `${chased.toFixed(0)} s after a player who crosses the road, and carried off down an exit by none (${wrong.toFixed(1)} s)`);
}

{   // before the road parts: far behind a player who stays on, in a lane that leaves, with that lane empty and the ones across taken by slower traffic
  let part = null; const w0 = long((es, at) => {
    const C = es.world.course.at, side = (L, r) => isSide(sectionOfRoad(L.legs[L.paths[r].to].road)) && !isSide(sectionOfRoad(L.legs[L.paths[r].from].road)), k = C.findIndex(({ layout: L }) => Object.keys(L.paths).some((r) => side(L, r) && L.paths[r].stopAt > 600)), L = C[k].layout, pos = (r) => L.legs[L.paths[r].from].pos;
    const off = Object.keys(L.paths).find((r) => side(L, r)), on = Object.keys(L.paths).filter((r) => L.legs[L.paths[r].from].base === L.legs[L.paths[off].from].base).sort((a, b) => pos(b) - pos(a)), out = on.filter((r) => side(L, r)), stay = on.filter((r) => !side(L, r)), s = L.paths[out[0]].stopAt - 440;   // from the right
    part = { k, s: s + 440, road: L.legs[L.paths[stay[0]].to].road };
    return [{ ...me(es.world), k, route: stay[2], off: 0, psi: 0, s: s + 230, v: 45 }, { ...patrolAt(es.world, es.police.traps[2], 2), id: "cop", k, route: out[0], skirt: undefined, dual: undefined, steered: true, off: 0, psi: 0, s, v: 45, police: { trap: 0, on: true, after: me(es.world).id } },
      ...[...out.slice(1), ...stay].flatMap((r, i) => [40, 75, 110, 145].map((d, j) => ({ ...carFor(es.world, 9200 + 10 * i + j, k, r, null, "car"), id: `r${i}-${j}`, s: s + d + 12 * (i % 2), v: 30 })))]; });
  const cop = (w) => w.actors.find((a) => a.id === "cop"), st = { ...newPolice([]), units: { cop: { trap: 0, state: "chase", after: me(w0).id, t: w0.t, best: 230, off: 0, hold: 0, rest: 0 } } };
  let where = null; const end = lap(w0, st, 12, (w) => { const c = cop(w); if (c.k === part.k && c.s < part.s) { const L = w.course.at[c.k].layout; where = L.legs[L.paths[c.route].to].road; } return { ...w, actors: w.actors.map((a) => (a.steered ? a : { ...a, s: a.s + a.v * DT })) }; });
  check(where === part.road, `far behind a player who stays on, in an empty lane that leaves, with slower traffic across the rest: it is ${where === part.road ? "over in time" : "carried off"}`);
}

{   // what the drives above can not be sure to meet: flow.js by itself, among cars that keep on as they are
  const among = (kmh, off, cars, secs, want = 250, eyes = HURRY) => {
    let w = long((es, at) => { const L = es.world.course.at[at.k].layout, p = L.paths[at.route], pos = (id) => L.legs[id].pos ?? L.legs[id].lane, over = (n) => Object.keys(L.paths).find((r) => { const q = L.legs[L.paths[r].from]; return q.base === L.legs[p.from].base && pos(L.paths[r].from) === pos(p.from) - n && L.paths[r].intent === p.intent; });
      return [{ ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - 900, v: 20 }, { ...patrolAt(es.world, es.police.traps[2], 2), id: "cop", skirt: undefined, dual: undefined, steered: true, off, psi: 0, s: at.s - (off ? 0 : 500), v: kmh / 3.6 }, ...cars.map(([lane, d, v, y], i) => ({ ...carFor(es.world, 9100 + i, at.k, over(lane), null, "car"), ...(y ? { bare: { y } } : {}), id: `c${i}`, s: at.s - (off ? 0 : 500) + d, v: v / 3.6 }))]; });
    const cop = () => w.actors.find((a) => a.id === "cop"); let near = Infinity, least = Infinity, ask = 0, front = null, first = null; const v0 = cop().v;
    for (let t = 0; t < secs; t += DT) {
      w = { ...w, t: w.t + DT, actors: w.actors.map((a) => (a.steered || a.player ? a : { ...a, s: a.s + a.v * DT })) }; const m = flowStep(w, cop(), { want: want / 3.6, care: POLICE.CARE }, eyes); w = { ...w, actors: w.actors.map((a) => (a.id === "cop" ? m : a)) };
      const now = new Set(); for (const o of w.actors) { if (o.id === "cop" || o.player) continue; const q = placeOn(w, cop(), o); if (!q) continue; const x = Math.abs(q.across) - 1.8, y = Math.abs(q.along) - 4.5; near = Math.min(near, Math.max(x, y)); if (x < 0.1 && q.along < 0) { now.add(o.id); if (front && !front.has(o.id) && o.v > cop().v) ask = Math.max(ask, (o.v - cop().v) ** 2 / (2 * Math.max(0.1, y))); } }
      if (front && now.size && first == null) first = t; front = now; least = Math.min(least, cop().v / v0);
    }
    return { near, least, ask, v: cop().v * 3.6, off: cop().off };
  };
  const one = among(200, 0, [[0, 150, 100]], 8, 200), rank = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((l) => [l, 380, 100]), edge = among(250, 0, rank, 13), wall = among(250, 0, [...rank, [0, 380, 100, 3.8]], 17), slot = among(180, 0, [[0, 100, 100], [1, 60, 100], [1, 128, 100], [2, 100, 100]], 9, 180), side = among(30, 4, [[0, -30, 95], [0, -8, 95], [0, 12, 95], [0, 60, 95], [1, -20, 95], [1, 10, 95]], 9, 130);
  const hill = (grade, v) => { const w = long((es, at) => [{ ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - 200, v: 83 }, { ...patrolAt(es.world, es.police.traps[2], 2), id: "cop", skirt: undefined, dual: undefined, steered: true, off: 0, psi: 0, s: at.s - 450, v, grade, hot: { v, base: v }, police: { trap: 2, on: true, after: me(es.world).id } }]);
    return policeTick({ ...newPolice([]), units: { cop: { trap: 2, state: "chase", after: me(w).id, t: w.t, best: 250, off: 0, hold: 0, rest: 0 } } }, w, { sec: 0, fastest: CARS[CAR].top, downhill: CARS[CAR].down }).world.actors.find((a) => a.id === "cop").hot.v * 3.6; };
  const level = hill(0, 75), down = hill(-CLIMB.most, 75), up = hill(CLIMB.most, 75);
  check(Math.abs(level - POLICE.OVER_TOP * CARS[CAR].top * 3.6) < 1 && up === level && down > CARS[CAR].down * 3.6 * 1.05, `250 m behind, after ${CAR} at 300: it goes for ${level.toFixed(0)} on the level and ${down.toFixed(0)} down the steepest hill, where they can do ${(CARS[CAR].down * 3.6).toFixed(0)}`);
  const wait = among(100, 0, [[0, 40, 60], [0, 40, 60, 3.8], [1, -98, 200]], 9, 130);
  check(wait.near > 0.3 && wait.ask < POLICE.CARE * 1.3, `somebody slow in front and somebody doing 200 coming up beside: out to pass with at most ${wait.ask.toFixed(1)} m/s^2 asked of them, ${wait.near.toFixed(1)} m clear`);
  check(one.near > 0.3 && one.least > 0.8, `one car doing 100 in its way at 200: round it, ${one.near.toFixed(1)} m clear, and never under ${(one.least * 100).toFixed(0)}% of its speed`);
  check(edge.near > 0.3 && edge.least < 0.85, `every lane taken by somebody doing 100, at 250: off its speed to ${(edge.least * 250).toFixed(0)} and by on the shoulder, ${edge.near.toFixed(1)} m clear`);
  check(wall.near > 0.3 && wall.v < 125, `and the shoulder too: it slows to ${wall.v.toFixed(0)} behind them, never nearer than ${wall.near.toFixed(1)} m`);
  check(slot.near > 0.3, `in and out between four cars: ${slot.near.toFixed(1)} m clear of the nearest`);
  check(side.near > 0.3 && side.ask < POLICE.CARE * 1.3 && Math.abs(side.off) < 2.2, `in off the shoulder beside a line of cars: ${side.near.toFixed(1)} m clear, at most ${side.ask.toFixed(1)} m/s^2 asked of anybody, and on the road by the end`);
}

console.log("5. THE PIT");
{
  const beside = (extra) => {
    const w = stage((es, at) => {
      const C = es.world.course, L = C.at[at.k].layout, p = L.paths[at.route], left = Object.keys(L.paths).find((r) => { const q = L.legs[L.paths[r].from], m = L.legs[p.from]; return q.base === m.base && (q.pos ?? q.lane) === (m.pos ?? m.lane) - 1 && L.paths[r].intent === p.intent; });
      const T = { ...inHurry(es.world, { ...carFor(es.world, 9001, at.k, at.route, null, "car"), id: "T" }, 30), s: at.s - 100, v: 30 }, cop = { ...patrolAt(es.world, es.police.traps[0], 0), id: "cop", skirt: undefined, dual: undefined, steered: true, off: 0, psi: 0, route: left, s: at.s - 100 - POLICE.SLOT, v: 30, follows: true };
      return [{ ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - 400, v: 20, ...(extra.me ?? {}) }, T, cop, ...(extra.back ? [{ ...carFor(es.world, 9002, at.k, at.route, null, "car"), id: "back", s: at.s - 100 - extra.back, v: 30 }] : [])];
    });
    if (extra.near) w.actors[0] = { ...w.actors[0], s: w.actors[1].s - extra.near, v: 30 };
    const st = { ...newPolice([]), units: { cop: { trap: 0, state: "chase", after: "T", t: w.t, best: 9, off: 0, hold: 0, rest: 0, go: 0 } } };
    w.actors = w.actors.map((a) => (a.id === "cop" ? { ...a, hot: { ...a.hot, v: 30, base: 30 }, police: { trap: 0, on: true, after: "T" } } : a));
    const r = lap(w, st, 5, (x) => ({ ...x, actors: x.actors.map((a) => ({ ...a, s: a.crash || a.steered ? a.s : a.s + a.v * DT })) })), T = r.w.actors.find((a) => a.id === "T"), cop = r.w.actors.find((a) => a.id === "cop");
    return { crash: T.crash, r: relOf(w, w.actors[2], w.actors[1]), n: r.st.n.pits, state: r.st.units.cop?.state, cop };
  };
  const a = beside({}), b = beside({ back: 14 }), c = beside({ near: 30 });
  check(a.n === 1 && a.crash?.with === "road" && Math.sign(a.crash.spun) === Math.sign(a.r.across) && a.state === "scene", `alone: ${a.n ? "spun" : "not spun"}, pushed ${Math.sign(a.crash?.spun ?? 0) === Math.sign(a.r.across) ? "away from" : "toward"} the police car, which then ${a.state === "scene" ? "stops there" : a.state}`);
  check(b.n === 0 && !b.crash, `somebody 14 m behind it: ${b.n ? "spun" : "left alone"}`);
  check(c.n === 0 && !c.crash, `the player 30 m behind it: ${c.n ? "spun" : "left alone"}`);
}

console.log("6. CAUGHT, AND LOST");
{
  check(!!pit && watched(pit.es.end) && !!pit.es.me.slide, `caught: ${pit ? `the run ended "${END_WORDS[pit.es.end.why]}", the car ${pit.es.me.slide ? "sliding" : "not sliding"}` : "nobody was, in these drives"}`);
  if (lost) { const { was, es } = lost, got = es.score - was.score; check(es.police.show.kind === "away" && es.police.show.bonus >= POLICE.BONUS && got >= es.police.show.bonus * 0.99, `lost them: ${Math.round(got)} points, ${es.police.show.bonus} of them for that`); }
  else check(false, "nobody lost them, in these drives");
  const off = (s, v = 30) => { const w = stage((es, at) => [{ ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - 100, v }, { ...patrolAt(es.world, es.police.traps[0], 0), id: "cop", skirt: undefined, dual: undefined, steered: true, off: 0, psi: 0, s: at.s - 180, v: 30, follows: true, hot: { v: 30, base: 30 }, police: { trap: 0, on: true, after: me(es.world).id } }]);
    return policeTick({ ...newPolice([]), units: { cop: { trap: 0, state: "chase", after: me(w).id, t: w.t - s, run: s, best: 9, off: 0, hold: 0, rest: 0 } } }, w, { sec: 0 }); }, on = off(POLICE.GIVE_UP - 5), up = off(POLICE.GIVE_UP + 1);
  const ran = (v) => off(10, v).st.units.cop.run;
  check(ran(15) === 10 && ran(30) > 10, `the time counts while the player runs: not at 54 km/h, and at 108 it does`);
  check(!on.result && on.st.units.cop.state === "chase" && up.result?.kind === "away" && up.st.units.cop.why === "called off", `80 m behind the player after ${POLICE.GIVE_UP - 5} s it is still after them, and after ${POLICE.GIVE_UP + 1} s it has called it off, which pays`);
}

console.log("7. DRAWN AND HEARD");
{
  const src = readFileSync(new URL("../src/apps/MapRoad.jsx", import.meta.url), "utf8");
  check(/a\.police \? \{ police: a\.police\.on \? 2 : 1 \}/.test(src) && /a\.flees \? \{ plain: true \}/.test(src), "actorsOf hands on the police car's lights and who is only one of the traffic");
  check(paintOf({ id: "a", hot: true, colour: POLICE_PAINT, police: 1 }) === POLICE_PAINT && TRAFFIC_PALETTE.includes(paintOf({ id: "b", hot: true, plain: true })), "the police car's own paint; a speeder in the traffic's");
  const tpl = new THREE.Group(); tpl.userData = { size: [4.5, 1.45, 1.8], cabin: [-1.3, 0.9, 0.9, 1.4] }; tpl.add(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.8, 6, 3, 2).translate(0, 0.6, 0), Object.assign(new THREE.MeshStandardMaterial(), { name: "Paint" })));
  const [off, on] = patrolOf(tpl), glow = (g) => { let m = 0; g.traverse((o) => { if (o.isMesh) m = Math.max(m, o.material.emissiveIntensity * o.material.emissive.getHex() ? o.material.emissiveIntensity : 0); }); return m; }, area = (g) => { let s = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); g.traverse((o) => { if (!o.isMesh || o.scale.x !== 1) return; const p = o.geometry.attributes.position, ix = o.geometry.index; for (let i = 0; i < (ix ?? p).count; i += 3) { [A, B, C].forEach((v, j) => v.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j)); s += B.sub(A).cross(C.sub(A)).length() / 2; } }); return s; };
  check(glow(off) === 0 && glow(on) > 0 && Math.abs(area(off) - area(tpl)) < 0.01, `its bar is dull until the lights are on, and the markings cover what the paint did (${area(off).toFixed(2)} of ${area(tpl).toFixed(2)} m^2)`);
  const f = Array.from({ length: 200 }, (_, i) => flashAt(i / 60)); check(f.includes(0) && f.includes(1) && f.includes(null), "red and blue flash in turn");
  const near = sirenOf(20), far = sirenOf(300); check(near.gain > far.gain && near.lp > far.lp && sirenOf(SIREN.FAR + 1) === null && sirenOf(undefined) === null, "the siren is louder and brighter the nearer it is, and none is heard with none about");
}
console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
