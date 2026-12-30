/* =====================================================================
   POLICE AND SPEED TRAPS (game/police.js, game/traps.js; Jay, 29 December 2026: police "who would chase both the player and NPC cars"; "traffic NOT to effectively move over for the police ... the police car driver is also swimming
   through the traffic, but very intolerant of causing an accident (aside from the chased car which gets a PIT maneuver). This could be a modifier on an exit or along the main highway"). What is held:
     1. NONE UNASKED: with `police` off nobody is ever at a trap and the run's state carries no `police`.
     2. THE TRAPS: on seeds 1-12 every lap has some on the highway, GAP m apart or more, and at least one exit that says so in its name and its line and pays for it; each has a wide shoulder and a place in the right lane to stand by.
     3. THE RADAR: the one who passes under the line is left alone and the one who passes over it is gone after, the player and the traffic alike; the line is Ontario's.
     4. SWIMMING, AND CAREFUL: over chases driven from traps on several seeds, no police car is in a crash with anybody but the one it was after; none starts a lane change that asks the car behind for more than CARE; those who come up on one it has spun slow down and do not run into it; it comes out of sight of
        the player; the player is told of every one that is after them, not as it pulls out, and of nobody else's; and nobody is honked at or makes way because of one.
     5. THE PIT: beside a car with nobody else near, it is spun, by a push away from the police car; with somebody close behind it, or the player just behind, it is not, however long they stay there.
     6. CAUGHT ends the run, the car sliding; LOST pays once and is said.
     7. DRAWN: MapRoad.jsx's actorsOf hands it on, three/actors.js paints it and makes a speeder look like anybody else, three/patrol.js keeps the lights off until they are on.
   Sabotaged once each (29 December), and failed as it should: an exit's pay left out (2); the line 20 km/h low (3); the care taken over the car behind left out, which cut in with no room at all (4: the least room left was added for it,
   as the braking asked did not show it); the player never told (4); anybody near a spin ignored (4, 5); getting away not paid (6); the bar always lit (7). The two crashes this found later, a police car coming in from the shoulder on to one still leaving the lane (seed 601) and a car driven into the one it had spun (seed 614), are among its drives (4).
   Usage: node tools/verify-police.mjs
   ===================================================================== */
// check-input: ../src/apps/MapRoad.jsx
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { POLICE, KNOWN, POLICE_PAINT, tripAt, policeTick, policeView, newPolice, clearRound, spotOf, patrolAt, inHurry, sirens } from "../src/game/police.js";
import { TRAPS, trapsOn } from "../src/game/traps.js";
import { TRAPPED, WORDS, sidePay } from "../src/game/sideroads.js";
import { newEndless, enTick, END_WORDS } from "../src/game/endless.js";
import { layoutOf } from "../src/game/sections.js";
import { relOf } from "../src/game/hothead.js";
import { DT, carFor } from "../src/sim/crossing.js";
import { CARS } from "../src/game/cars.js";
import { watched } from "../src/game/watch.js";
import { sirenOf, SIREN } from "../src/game/sound.js";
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
const stage = (() => {
  const es = atTrap(1, 0, { car: CAR }, 420), trap = es.police.traps[0], at = spotOf(es.world.course, trap);
  return (actors, over = {}) => ({ ...es.world, actors: actors(es, at, trap), ...over });
})();
const lap = (w0, st0, secs, move) => { let w = w0, st = st0, out = null; for (let t = 0; t < secs; t += DT) { w = move({ ...w, t: w.t + DT, tick: (w.tick ?? 0) + 1 }); const r = policeTick(st, w, { sec: 0 }); w = r.world; st = r.st; if (r.result) { out = r.result; break; } } return { w, st, out }; };
{
  check(tripAt(100) === 150 && tripAt(80) === 130 && tripAt(60) === 100, `100 km/h: ${tripAt(100)}; 80: ${tripAt(80)}; 60: ${tripAt(60)}`);
  const by = (who, kmh) => {
    const w = stage((es, at) => { const cop = { ...patrolAt(es.world, es.police.traps[0], 0), id: "cop" }, pl = { ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - (who === "player" ? 60 : 260), v: who === "player" ? kmh / 3.6 : 5 }; const o = { ...carFor(es.world, 9001, at.k, at.route, null, "car"), id: "other", s: at.s - 60, v: kmh / 3.6, v0: kmh / 3.6 }; return who === "player" ? [pl, cop] : [pl, cop, o]; });
    const st = { ...newPolice(trapsOf()), units: { cop: { trap: 0, state: "wait", t: w.t, react: 0.7, trip: 150 } }, near: { 0: true } };
    const r = lap(w, st, 4, (x) => ({ ...x, actors: x.actors.map((a) => (a.id === "cop" ? a : { ...a, s: a.s + a.v * DT })) }));
    return r.st.units.cop;
  };
  function trapsOf() { return [{ road: "none", at: 0, side: null }]; }
  const a = by("player", 145), b = by("player", 156), c = by("other", 145), d = by("other", 156);
  check(a.state === "wait" && b.state === "chase" && b.after === me(stage((es) => es.world.actors)).id, `the player at 145: ${a.state}; at 156: ${b.state}`);
  check(c.state === "wait" && d.state === "chase" && d.after === "other", `another car at 145: ${c.state}; at 156: ${d.state}`);
}

console.log("4. SWIMMING, AND CAREFUL");
let pit = null, lost = null; const told = { early: 0, yours: 0, ever: 0, other: 0 };   // what policeView says of each chase

{
  let own = 0, chases = 0, secs = 0, moves = 0, hard = 0, seen = 0, honked = 0, both = 0, tight = Infinity, spunHit = 0, spins = 0, eased = 0; const spunSeen = new Set(); const bad = [];
  for (const [seed, i, back = 420, aim = 0.7] of [[14, 1], [14, 3, 700], [42, 0, 700], [47, 0, 700], [47, 2, 700], [50, 0, 700], [64, 1, 700, 0.8], [513, 2, 700], [601, 2, 700], [614, 1, 700]]) {
    let es = atTrap(seed, i, { car: CAR }, back); const pol = hand(aim), lc = new Map(), ids = new Set(), t0 = es.world.t, n0 = es.police.n;
    while (!es.end && es.world.t - t0 < 80) {
      const was = es; es = enTick(es, pol(es)); const w = es.world, st = es.police;
      if (es.police.show && !was.police.show) lost ??= { was, es };
      const mine = Object.entries(st.units).find(([, u]) => u.state === "chase" && u.after === me(w).id), say = policeView(st, w);
      if (mine) { const key = `${seed}/${i}/${mine[0]}`, on = w.t - mine[1].t; if (!told[key]) { told[key] = 1; told.yours++; } if (say && on < 1) told.early++; if (say && told[key] === 1) { told[key] = 2; told.ever++; } else if (!say && on > KNOWN.S + DT) told.early = NaN; }
      else if (say) told.other++;
      for (const a of w.actors) {
        if (a.hornAt != null && !a.player) honked++;
        if (!a.police) continue;
        if (!ids.has(a.id)) { ids.add(a.id); const r = relOf(w, me(w), a); if (Math.hypot(r.along, r.across) < (w.shapeSight ?? 200)) seen++; }
        const u = st.units[a.id]; if (u?.state !== "chase") continue;
        secs += DT; both |= u.after === me(w).id ? 1 : 2;
        if (a.lc && !lc.get(a.id)) {   // a change just begun: what it asks of the car behind in the lane it goes into
          moves++; const back = w.actors.filter((o) => o.id !== a.id && !o.shadow && !o.crash).map((o) => ({ o, r: relOf(w, a, o) })).filter(({ r }) => r.turn < 30 && r.along < 0 && r.along > -80 && Math.abs(r.across + Math.sign(a.lc.L0) * 3.65) < 1.3).sort((p, q) => q.r.along - p.r.along)[0];
          if (back) { const dv = (back.o.v ?? 0) - a.v, room = -back.r.along - 4.6, ask = dv > 0 ? (dv * dv) / (2 * Math.max(0.1, room)) : 0; tight = Math.min(tight, room); if (ask > POLICE.CARE * 1.15) { hard++; bad.push(`seed ${seed}: ${ask.toFixed(1)} m/s^2 of ${back.o.id}`); } }
        }
        lc.set(a.id, !!a.lc);
      }
      for (const a of w.actors) { if (a.crash?.by === "police" && !spunSeen.has(`${seed}/${i}/${a.id}`)) { spunSeen.add(`${seed}/${i}/${a.id}`); spins++; } if (a.passby != null) eased++; }
      for (const q of w.crashes ?? []) if (q.t === w.t && [q.a, q.b].some((id) => w.actors.find((x) => x.id === id)?.crash?.by === "police")) { spunHit++; bad.push(`seed ${seed}: ${q.a} and ${q.b}, after a spin`); }
      for (const q of w.crashes ?? []) { if (q.t !== w.t) continue; const cop = [q.a, q.b].map((id) => w.actors.find((x) => x.id === id)).find((x) => x?.police); if (cop && ![q.a, q.b].includes(st.units[cop.id]?.after)) { own++; bad.push(`seed ${seed}: ${q.a} and ${q.b}`); } }
      if (es.end?.why === "pit") pit ??= { es, was };
    }
    chases += es.police.n.onYou + es.police.n.onThem - n0.onYou - n0.onThem;
  }
  check(chases >= 6 && both === 3, `${chases} chases, ${(secs / 60).toFixed(1)} min of them, of the player and of others`);
  check(own === 0, `crashes a police car was in, not with the one it was after: ${own} ${bad.join("; ")}`);
  check(moves >= 20 && hard === 0, `${moves} lane changes, ${hard} that asked the car behind for more than ${POLICE.CARE} m/s^2`);
  check(tight > 3, `the least room left in front of the car behind: ${tight.toFixed(1)} m, over 3`);
  check(spins >= 3 && eased > 0 && spunHit === 0, `${spins} of the traffic spun, and run into where they lay by nobody: ${spunHit}, for those who come up on it ease off`);
  check(seen === 0, `${seen} put in the player's sight`);
  check(told.yours >= 3 && told.ever === told.yours && told.early === 0 && told.other === 0, `of ${told.yours} chases of the player, ${told.ever} said so, none in its first second and all by ${KNOWN.S} s (${told.early} out of turn), and ${told.other} looks said so of somebody else's`);
  check(honked === 0, `nobody was honked at or moved over for one: ${honked}`);
}

console.log("5. THE PIT");
{
  const beside = (extra) => {
    const w = stage((es, at) => {
      const C = es.world.course, L = C.at[at.k].layout, p = L.paths[at.route], left = Object.keys(L.paths).find((r) => { const q = L.legs[L.paths[r].from], m = L.legs[p.from]; return q.base === m.base && (q.pos ?? q.lane) === (m.pos ?? m.lane) - 1 && L.paths[r].intent === p.intent; });
      const T = { ...inHurry(es.world, { ...carFor(es.world, 9001, at.k, at.route, null, "car"), id: "T" }, 30), s: at.s - 100, v: 30 }, cop = { ...patrolAt(es.world, es.police.traps[0], 0), id: "cop", skirt: undefined, dual: undefined, route: left, s: at.s - 100 - POLICE.SLOT, v: 30, follows: true };
      return [{ ...me(es.world), k: at.k, route: at.route, off: 0, psi: 0, s: at.s - 400, v: 20, ...(extra.me ?? {}) }, T, cop, ...(extra.back ? [{ ...carFor(es.world, 9002, at.k, at.route, null, "car"), id: "back", s: at.s - 100 - extra.back, v: 30 }] : [])];
    });
    if (extra.near) w.actors[0] = { ...w.actors[0], s: w.actors[1].s - extra.near, v: 30 };
    const st = { ...newPolice([]), units: { cop: { trap: 0, state: "chase", after: "T", t: w.t, best: 9, off: 0, hold: 0, rest: 0 } } };
    w.actors = w.actors.map((a) => (a.id === "cop" ? { ...a, hot: { ...a.hot, v: 30, base: 30 }, police: { trap: 0, on: true, after: "T" } } : a));
    const r = lap(w, st, 3, (x) => ({ ...x, actors: x.actors.map((a) => ({ ...a, s: a.crash ? a.s : a.s + a.v * DT })) })), T = r.w.actors.find((a) => a.id === "T"), cop = r.w.actors.find((a) => a.id === "cop");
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
