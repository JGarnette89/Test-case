/* =====================================================================
   THE GAS STATION (game/station.js, game/yard.js, three/gas.js; Jay, 30 December 2026: "Build the gas station"). A test build, on the night climb's page only. What it holds:
     1. NONE UNASKED: a run that doesn't ask has the lap, the signs and the state it always had.
     2. WHERE: over 60 seeds every lap has two, on roads that were there already, 4.5 km apart or more both ways round, and the steep road on no more than 14 of them; the first about 3 km from where the run starts, every time.
     3. THE SIGNS: its exit is called Gas Station, says no multiple, and the card at the exit says what would be banked; the panel counts down to it.
     4. PULLING IN, on enTick itself, in three cars: the score is banked on its road, the car stops off the road at the pumps by itself, nothing is made on the way and the hands do nothing; at the pumps the run waits.
     5. LOST: a crash keeps what is banked and loses the rest, on the road and while pulling in.
     6. DRIVING ON: back in the lane, nobody within CLEAR m, no chain, and still driving five seconds later.
     7. DRAWN: the lot is level, the land stays under it, nothing of the lap's stands on it and nothing at all in the car's way; there is one for each; its page writes nothing but the look.
     8. THE LOT'S LIFE: as many cars and people as it says, none through another, and none where the car drives in.
     9. ARRIVING: the camera's way in never jumps, goes low or goes through the canopy; a tap goes straight to the pumps, with the same points.
     10. SOMETHING TO DO at each sight (game/stopplay.js): each once a stop and only at the pumps; what it gives holds for the next stretch and ends at the next stop; one called out comes, and the race is on; and a run without a stop is as it was.
     12. TONIGHT'S THREE (tonight.js): the board, one at a time, what each does to the stretch and how it pays at the next center; a rival stays until beaten; nothing makes the car faster; a run without a night has no board.
     Sabotaged once each (1 January): a board whose rivals move on unbeaten, a lost race that pays, supercar night with nobody in one, weather that stays after the center, a gearbox that always pays whole, and a long word on the screen, each failed 12.
   Sabotaged once each (30 December): the station's ground not kept clear of the road's own things failed 7 (fences, poles and pines where the shop is); a crash that lost nothing failed 5 twice; the hands left on the wheel while it pulls in
   failed 4; drivers left close by failed 6; stations placed without asking how far apart failed 2 (2.3 km).
   And on the travel center: the donuts let out to 15 m failed 8 (3.4 m from the crowd); a lot that keeps the road's own height failed 7 (18 m out of level, 48 things in the way); a camera let under the ground, and a tap that stops the car where it is, each
   failed 9.
   And on the things to do (31 December): a race that never starts on meeting the one called out failed 10 three times; the store giving credit failed 10; a call left standing at the next stop failed 10 (which found it so).
   And on the second go at them (1 January): the needle as quick as it was, a needle drawn as wide as the first one was on a page (84 px; another screen's style had reached it), tires that added 5% to the top speed, stock that came back at once, and a mark
   counted once round the lap, each failed 10.
   Usage: node tools/verify-station.mjs [sections, e.g. 1 4]
   ===================================================================== */
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { loadMap, groundFor } from "../src/map/load.js";
import { graphOf, junctionsOf, exitAlong, approachAlong } from "../src/sim/graph.js";
import { buildWorld } from "../src/game/three/world.js";
import { endlessMap, newEndless, enTick, sideCard, toGas } from "../src/game/endless.js";
import { layoutOf, sectionsLoop, sideSigns, LAP, FIRST_FRAME } from "../src/game/sections.js";
import { STATION, withStations, settled, driveOff, atOnce, stationRoads } from "../src/game/station.js";
import { lotOf, lotPlace, carsAt, lotCars, CROWD, personAt, PUMPS, PUMP_COUNT, SHOW, STORE, SIGHTS } from "../src/game/lot.js";
import { ARRIVE, shotAt, sightShot, eyeOf } from "../src/game/arrive.js";
import { YARD } from "../src/game/yard.js";
import { isSide, saysOf, roadLooks, nameOf, sidePay } from "../src/game/sideroads.js";
import { laneState } from "../src/game/highway.js";
import { relOf } from "../src/game/hothead.js";
import { conditionsFor } from "../src/game/conditions.js";
import { CARS, carIn } from "../src/game/cars.js";
import { PICKS, climbView } from "../src/game/climb.js";
import { DT } from "../src/sim/crossing.js";
import { PLAY, GOODS, SLOTS, SHOWN, PAINTS, GLOWS, BAY_CAR, fillAt, fillOf, newTurn, turnStep, bandAt, wideAt, inBand, pitPays, newPitClock, clockStep, clockAt, blipAt, showAt, turnShot, filled, turned, bought, called, rolled, rollCosts, dressed, lookCosts, shod, marked, roadAhead, toMark, stockOf, shelfOf, carsOf, metresOf, winsOf, chainOf, perkWords } from "../src/game/stopplay.js";
import { CHAIN, quietLeft, chainStep } from "../src/game/chain.js";
import { bankIt } from "../src/game/station.js";
import { donutAt, donutsOf, ROW, BAY, DESK } from "../src/game/lot.js";
import { ROADS, JOBS, boardOf, took, tonightTick, tonightTag, nightOf } from "../src/game/tonight.js";
import { NIGHTLY } from "../src/game/nightly.js";
import { trapsOn } from "../src/game/traps.js";
import { threader } from "./lib/threader.mjs";
import { atFork, toSide } from "./lib/side-start.mjs";

const only = process.argv.slice(2).map(Number), on = (n) => !only.length || only.includes(n);
let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); };
const NIGHT = (seed) => conditionsFor(seed, { time: "night", season: "summer", weather: "clear" });
const O = (seed, car, more = {}) => ({ car, cond: NIGHT(seed), race: false, reckless: true, keep: true, climb: true, stations: true, police: false, ...more });
const firstOf = (seed) => withStations(layoutOf(seed, { sides: true }), LAP).sides.findIndex((s) => s.station);
/* Driven to station road `i` from 520 m back with `score` at risk, until `stop(es)`. */
function drive(seed, car, { score = 1234, until, tick = null, secs = 60 }) {
  const i = firstOf(seed); let es = { ...atFork(seed, i, O(seed, car)), score }; const to = toSide(i), bot = threader(CARS[car], { goal: (e, l) => { return isSide(e.sec) ? null : to(e); } }), t0 = es.world.t;
  while (es.world.t - t0 < secs && !es.end && !until(es)) { es = enTick(es, bot(es)); tick?.(es); }
  return es;
}

if (on(1)) {
  console.log("1. NONE UNASKED");
  const es = newEndless(3, { sections: true, vary: true, sides: true, race: true }), lay = layoutOf(3, { sides: true });
  check(es.stop === undefined && es.lay === lay && !lay.sides.some((s) => s.station) && toGas(es) === null && settled(es) === null, "no stop in its state, no station on its lap, nothing counted down");
  const on2 = newEndless(3, { sections: true, vary: true, sides: true, stations: true });
  check(on2.stop?.phase === null && on2.lay.sides.filter((s) => s.station).length === 2 && !layoutOf(3, { sides: true }).sides.some((s) => s.station), "asked, two; and the lap everyone else is given is untouched");
  const src = readFileSync("src/game/Game.jsx", "utf8"), page = readFileSync("src/game/ClimbTest.jsx", "utf8");
  check(!/stations/.test(src) && /stations: true/.test(page), "only the night climb's page asks");
}
if (on(2)) {
  console.log("2. WHERE");
  let bad = 0, near = Infinity, ridge = 0, moved = 0, inner = 0; const N = 60, first = [Infinity, 0];
  for (let seed = 1; seed <= N; seed++) {
    const lay = layoutOf(seed, { sides: true }), got = withStations(lay, LAP), st = got.sides.filter((s) => s.station); if (st.length !== 2) { bad++; continue; }
    const d = (((st[1].fork - st[0].fork) % LAP) + LAP) % LAP; near = Math.min(near, d, LAP - d);
    const f = Math.min(...st.map((s) => (((s.fork - lay.startAt) % LAP) + LAP) % LAP)) - FIRST_FRAME; first[0] = Math.min(first[0], f); first[1] = Math.max(first[1], f);
    if (st.some((s) => s.kind === "ridge")) { ridge++; }
    if (st.some((s) => !s.exits)) inner++;
    if (got.sides.some((s, i) => s.fork !== lay.sides[i].fork || s.kind !== lay.sides[i].kind || (s.station && (s.extra || s.plow)))) moved++;
  }
  check(bad === 0 && inner === 0 && ridge <= 14, `two on every one of ${N} laps, on the steep road on ${ridge}`);
  check(near >= 4500, `the nearest two are ${(near / 1000).toFixed(1)} km apart`);
  check(first[0] >= 3000 && first[1] <= 3400, `the first is ${(first[0] / 1000).toFixed(2)} to ${(first[1] / 1000).toFixed(2)} km in on every one of them, as Jay picked`);
  const seen = [3, 2654435761].map((seed) => toGas(newEndless(seed, { car: PICKS[0][0], sections: true, vary: true, sides: true, climb: true, reckless: true, stations: true }))); check(seen.every((m) => m > 3000 && m < 3500), `and the panel says so as a run starts: ${seen.map((m) => (m / 1000).toFixed(1)).join(" and ")} km`);
  check(moved === 0, "on roads that were there already, their snow, plow and patrols gone");
}
if (on(3)) {
  console.log("3. THE SIGNS");
  const i = firstOf(1); let es = { ...atFork(1, i, O(1, PICKS[1][0])), score: 2345.6 }; const S = es.lay.sides[i], ahead = toGas(es); let card = null; const bot = threader(CARS[PICKS[1][0]]);
  for (let t = 0; t < 8 && !card; t += DT) { es = enTick(es, bot(es)); card = sideCard(es); }
  const row = card?.rows?.find((r) => /Monte/i.test(r.name));
  check(S.name === STATION.NAME && /bank/i.test(saysOf(S)), `it is called ${S.name}: ${saysOf(S)}`);
  check(!!row && row.pay == null && /^Bank 2,3\d\d points$/.test(row.say), `the card says ${JSON.stringify(row)}`);
  check(ahead > 300 && ahead < 900, `the panel counts down: ${Math.round(ahead)} m`);
  check(/GAS \$\{/.test(readFileSync("src/game/nightraster/hud.js", "utf8")) && /gas \$\{/.test(readFileSync("src/game/HighwayRun.js", "utf8")), "in both kinds of picture");
}
if (on(4)) {
  console.log("4. PULLING IN");
  for (const [n, [car]] of PICKS.entries()) {
    const seed = n + 1; let made = 0, at = null, wide = 0, hits = 0, bank = null;
    let es = drive(seed, car, { until: (e) => e.stop.phase === "at", tick: (e) => { if (e.stop.phase === "in") { if (bank === null) { bank = e.stop.banked; at = e.world.t; } if (e.score > 0 || (e.chain?.links ?? 0) > 0) made++; const l = laneState(e.me, e.world); if (l.pos < 0) wide++; } } });
    const l = laneState(es.me, es.world), took = es.world.t - at;
    check(es.stop.phase === "at" && bank >= 1234 && es.score === 0 && made === 0 && wide === 0, `${CARS[car].name}: ${bank} banked${es.end ? `, ended: ${es.end.why}` : ""}`);
    check(Math.abs(es.me.v) < 0.5 && l.pos + 1 === l.lanes && Math.abs(es.me.off - YARD.IN - 1.83) < 0.6 && took < 32, `stopped ${es.me.off.toFixed(1)} m right of its lane after ${took.toFixed(1)} s`);
    let still = es; for (let k = 0; k < 300; k++) still = enTick(still, { steer: 1, slider: 1 }); const c0 = es.world.actors.find((a) => !a.player && (a.v ?? 0) > 5), c1 = c0 && still.world.actors.find((a) => a.id === c0.id);
    check(still.me === es.me && still.stop === es.stop && still.score === 0 && !still.end && still.world.t > es.world.t + 9 && (!c1 || c1.s !== c0.s || c1.k !== c0.k), "and waits there whatever is pressed, with the road going by");
  }
  /* the hands: two runs of the same moment, one with the wheel held over */
  let es = drive(2, PICKS[1][0], { until: (e) => e.stop.phase === "in" }), a = es, b = es; for (let k = 0; k < 60; k++) { a = enTick(a, { steer: 0, slider: 0 }); b = enTick(b, { steer: -1, slider: -1 }); }
  check(a.me.s === b.me.s && a.me.off === b.me.off, "while it pulls in the hands do nothing");
}
if (on(5)) {
  console.log("5. LOST");
  const into = (es) => { const p = es.world.actors.find((a) => a.player), near = es.world.actors.filter((a) => !a.player && !a.shadow).map((a) => ({ a, r: relOf(es.world, p, a) })).filter((x) => x.r.along > 8 && x.r.along < 400 && x.r.turn < 20).sort((x, y) => x.r.along - y.r.along)[0]?.a; if (!near) return null;
    let e = { ...es, me: { ...es.me, route: near.route, k: near.k ?? es.me.k, s: near.s - 12, off: near.off ?? 0, v: 40 } }; for (let k = 0; k < 240 && !e.end; k++) e = enTick(e, { steer: 0, slider: 1 }); return e; };
  let es = drive(1, PICKS[1][0], { until: (e) => e.stop.phase === "at" }); const kept = es.stop.banked; es = driveOff(es);
  const bot = threader(CARS[PICKS[1][0]]); for (let t = 0; t < 12 && !es.end; t += DT) es = enTick(es, bot(es));
  const hit = into({ ...es, score: 777 }), s = hit && settled(hit);
  check(hit?.end?.why === "contact" && s.banked === kept && s.lost >= 777 && s.stops === 1, `hit something after it (${hit?.end?.why}): ${JSON.stringify(s)}`);
  const none = into({ ...atFork(1, firstOf(1), O(1, PICKS[1][0])), score: 500 }), z = none && settled(none);
  check(none?.end?.why === "contact" && z.banked === 0 && z.lost >= 500 && z.stops === 0, `and before any stop: ${JSON.stringify(z)}`);
  const inn = drive(1, PICKS[1][0], { until: (e) => e.stop.phase === "in" }), y = settled({ ...inn, end: { why: "contact" } });
  check(y.lost === 0 && y.banked >= 1234, "while pulling in there is nothing left to lose");
}
if (on(6)) {
  console.log("6. DRIVING ON");
  for (const [n, [car]] of PICKS.entries()) {
    const seed = n + 1; let es = driveOff(drive(seed, car, { until: (e) => e.stop.phase === "at" })); const l = laneState(es.me, es.world), p = es.world.actors.find((a) => a.player);
    const close = es.world.actors.filter((a) => !a.player && ((r) => Math.hypot(r.along, r.across) < STATION.CLEAR)(relOf(es.world, p, a))).length, v0 = es.me.v;
    check(l.lanes - 1 === l.pos && es.me.off === 0 && close === 0 && es.stop.phase === null && es.score === 0 && !es.world.actors.some((a) => a.climb), `${CARS[car].name}: in its right lane at ${Math.round(v0 * 3.6)} km/h, nobody within ${STATION.CLEAR} m`);
    const bot = threader(CARS[car]); let gas = null; for (let t = 0; t < 5; t += DT) es = enTick(es, bot(es)); gas = toGas(es);
    check(!es.end && es.me.v > 15 && isSide(es.sec) && gas > 2000, `five seconds on: ${Math.round(es.me.v * 3.6)} km/h, the next station ${(gas / 1000).toFixed(1)} km off`);
  }
}
if (on(7)) {
  console.log("7. DRAWN");
  for (const seed of [2, 14]) {
    const lay = withStations(layoutOf(seed, { sides: true }), LAP), ids = stationRoads(lay), ld = loadMap(endlessMap(0.12, { sections: true, lay }));
    const W = buildWorld({ lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: junctionsOf(graphOf(ld)), sidewalks: [], stops: [], props: [], sideSigns: sideSigns(lay), roadLooks: roadLooks(lay) });
    W.group.updateMatrixWorld(true); const v = new THREE.Vector3(), M = new THREE.Matrix4(); let own = 0, bad = [], level = 0, low = 0, path = 0, tris = 0;
    for (const id of ids) {
      const lot = lotOf(ld.roads.find((q) => String(q.id) === id)), c = lot.spot(570, 60), z0 = lot.spot(YARD.STOP, 0).z; for (let d = YARD.FROM; d <= YARD.TO; d += 10) level = Math.max(level, Math.abs(lot.spot(d, 0).z - z0));
      for (let d = YARD.FROM + 10; d < YARD.TO - 10; d += 15) for (let e = 3; e < YARD.DEEP - 4; e += 8) { const p = lot.spot(d, e); if (W.landAt(p.x, p.y) > z0 - 0.1) low++; }
      const look = (kind, mine) => { if (Math.hypot(v.x - c.x, v.z - c.y) > 230) return; const q = lotPlace(lot, { x: v.x, y: v.z }), up = v.y - z0; if (up < 0.3 || up > 30) return;
        if (!mine && q.d > YARD.FROM + 2 && q.d < YARD.TO - 2 && q.e > 1 && q.e < YARD.DEEP - 1) { own++; if (bad.length < 4) bad.push(`${kind} ${q.d.toFixed(0)},${q.e.toFixed(0)},${up.toFixed(1)}`); }
        if (mine && up < 2.4 && q.d > YARD.ROLLS && q.d < YARD.STOP + 4 && Math.abs(q.e - YARD.IN) < 1.5) path++; };
      W.group.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; if (!p || /ground|paint|road/.test(o.userData.kind ?? "")) return; const mine = /^lot-/.test(o.userData.k ?? "");
        if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); v.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); v.y += 1; look(o.userData.kind, false); } return; }
        if (mine) tris += p.count / 3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); look(o.userData.kind, mine); } });
    }
    check(ids.length === 2 && W.places.lots.length === 2 && W.places.stats.gas === 2, `seed ${seed}: one beside each of ${ids.join(" and ")}, ${Math.round(tris / 4)} triangles each`);
    check(level < 0.02 && low === 0, `its lot is level to ${(level * 100).toFixed(1)} cm, and the land stays under it`);
  check(own === 0 && path === 0, `nothing of the lap's stands on it, and nothing at all in the car's way in${own ? `: ${own}, ${bad.join("; ")}` : ""}${path ? `: ${path} in the way` : ""}`);
  }
  const page = readFileSync("src/game/ClimbTest.jsx", "utf8");
  check(!/setItem|save[A-Z]\w*\(/.test(page) && page.split("writeJSON(").length === 2 && page.includes("writeJSON(LOOK_KEYS[q], n[q])"), "its page writes the look and nothing else");
}
if (on(8)) {
  console.log("8. THE LOT'S LIFE");
  const flat = { id: "flat", spot: (d, e) => ({ x: d, y: e, z: 0, h: 0 }) }; let close = 9, hits = [], way = 9, ppl = 9;
  const boxAt = (a) => { const h = (a.heading * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h); return [-1.4, 0, 1.4].map((k) => [a.x + c * k, a.y + s * k]); }, gap = (a, b) => { let m = 99; for (const p of boxAt(a)) for (const q of boxAt(b)) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])); return m; };
  for (let t = 0; t < 90; t += 0.7) { const all = carsAt(flat, t); for (let i = 0; i < all.length; i++) { const a = all[i]; for (const [x, y] of boxAt(a)) if (x > YARD.ROLLS && x < YARD.STOP + 6) way = Math.min(way, Math.abs(y - YARD.IN)); if (t && i < lotCars.length) continue; for (let j = 0; j < all.length; j++) if (j !== i && (t === 0 ? j > i : true)) { const g = gap(a, all[j]); if (g < close) close = g; if (g < 1.9) hits.push(`${a.id} ${all[j].id}`); } }
    for (const p0 of CROWD) { const p = personAt(p0, t); if (p.d > YARD.ROLLS && p.d < YARD.STOP + 6) way = Math.min(way, Math.abs(p.e - YARD.IN)); const D = all.find((a) => a.id === "lot-donut"); ppl = Math.min(ppl, Math.hypot(p.d - D.x, p.e - D.y)); } }
  const kinds = (k) => lotCars.filter((c) => c.kind === k).length;
  check(kinds("fuel") >= 12 && kinds("show") === SHOW.N && kinds("park") >= 12 && CROWD.length >= 70, `${kinds("fuel")} cars fueling, ${kinds("show")} in the show row, ${kinds("park")} parked, ${CROWD.length} people`);
  check(!hits.length, `no two of its cars touch (${close.toFixed(1)} m middle to middle at the least)${hits.length ? `: ${[...new Set(hits)].slice(0, 5).join(", ")}` : ""}`);
  check(way > 2, `nobody in the car's way in (${way.toFixed(1)} m)`);
  check(ppl > 5.5, `the donuts stay ${ppl.toFixed(1)} m from the crowd`);
  check(new Set(carsAt(flat, 3).map((a) => a.id)).size === carsAt(flat, 3).length && PUMP_COUNT === 72, "72 pumps, as the sign says");
}
if (on(9)) {
  console.log("9. ARRIVING");
  let low = 9, roof = 0, jump = 0, was = null; const lat = (d) => { const x = Math.max(0, Math.min(1, (d - YARD.FROM) / (YARD.TAPER + 25))); return -1.83 + x * x * (3 - 2 * x) * (YARD.IN + 1.83); }, C = PUMPS.CANOPY;
  const inRoof = (q) => q[0] > PUMPS.FROM - 1 && q[0] < PUMPS.FROM + PUMPS.STEP * PUMPS.COLS + 1 && q[1] > C[0] && q[1] < C[1] && q[2] > PUMPS.UNDER - 0.5 && q[2] < PUMPS.UNDER + 2;
  for (const first of [true, false]) { was = null; for (let d = ARRIVE.FROM - 20; d <= YARD.STOP; d += 0.25) { const q = shotAt(d, lat(d), first); low = Math.min(low, q[2]); if (inRoof(q)) roof++; if (was) jump = Math.max(jump, Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2])); was = q; } }
  check(low > 1.5 && roof === 0, `the camera stays ${low.toFixed(1)} m up or more and out of the canopy's roof`); check(jump < 1.2, `and never jumps (${jump.toFixed(2)} m for each 0.25 m of the car's)`);
  const s0 = shotAt(ARRIVE.FROM, 0, true), high = shotAt(390, lat(390), true), later = shotAt(390, lat(390), false);
  check(Math.hypot(s0[0] - (ARRIVE.FROM - 9), s0[2] - 3) < 0.01 && high[2] > 20 && later[2] < 4, `it starts from behind the car, climbs to ${high[2].toFixed(0)} m the first time, and stays behind the car after that`);
  let under = 0; SIGHTS.forEach((_, i) => { for (let a = 0; a < 6.3; a += 0.1) for (const up of [-12, 0, 30]) { const q = sightShot(i, a, up); if (!(q[2] >= 0.6)) under++; } }); let slab = 0, shop = 0; SIGHTS.forEach((_, i) => { for (let y = -6; y < 6; y += 0.1) for (const up of [-12, -3, 0, 3, 8, 30]) { const q = sightShot(i, y, up); if (inRoof(q) || (i === 0 && q[2] > PUMPS.UNDER)) slab++; if (q[0] > STORE.FROM && q[0] < STORE.TO && q[1] > STORE.FRONT - 5 && q[2] < STORE.TOWER) shop++; } });
  check(under === 0 && slab === 0 && shop === 0 && SIGHTS.length === 7, "turned any way by a finger, it never goes under the ground, on to the canopy or into the store");
  const flat = { spot: (d, e) => ({ x: d, y: e, z: 0, h: 0 }) }, aside = (up) => { const q = sightShot(0), y = eyeOf(flat, q, up, true), to = Math.atan2(y.ty - y.y, y.tx - y.x), at = Math.atan2(q[4] - q[1], q[3] - q[0]); return ((((to - at) % 6.2832) + 9.4248) % 6.2832) - 3.1416; };
  check(Math.abs(aside(true)) < 0.001 && aside(false) > 0.3, "held sideways, the car stands to the left of the page's words");
  /* a tap goes straight to the pumps */
  const along = (e) => { const p = e.world.course.at[e.me.k].layout.paths[e.me.route]; return (e.me.s > p.clearAt ? exitAlong : approachAlong)(e.world.course, e.me.k, e.me.route, e.me.s); };
  const es = drive(2, PICKS[2][0], { until: (e) => e.stop.phase === "in" && e.stop.lat > -0.2 && laneState(e.me, e.world).pos + 1 === laneState(e.me, e.world).lanes }), now = atOnce(es), l = laneState(now.me, now.world); let on = driveOff(now); for (let k = 0; k < 60; k++) on = enTick(on, { steer: 0, slider: 0.4 });
  check(now.stop.phase === "at" && now.stop.banked === es.stop.banked && now.me.v === 0 && Math.abs(along(now) - YARD.STOP) < 2 && Math.abs(now.me.off - YARD.IN - 1.83) < 0.6 && l.pos + 1 === l.lanes && !on.end && on.me.v > 10, "a tap stands it at the pumps with the same points, and it drives on from there");
  check(atOnce(now) === now, "and does nothing once it is there");
}
if (on(10)) {
  console.log("10. SOMETHING TO DO");
  const car = PICKS[1][0], at = drive(1, car, { score: 5000, until: (e) => e.stop.phase === "at" }), B = at.stop.banked, play = (T, f) => { while (!T.done) T = turnStep(T, f(T), 1 / 60); return T; };
  /* the pump */
  const f = filled(at, 0.97), g = filled(at, 0.8), go = driveOff(f);
  check(f.perks.links === PLAY.FULL_LINKS && g.perks.links === PLAY.GOOD_LINKS && [0.3, 1.01].every((v) => filled(at, v).perks.links === 0) && filled(g, 0.97) === g && filled(go, 0.97) === go, "the pump: full, near and neither, once a stop, and only there");
  check(go.chain.mult === 1.5 && driveOff(g).chain.mult === 1.2 && driveOff(at).chain.mult === 1 && fillAt(PLAY.FILL_S) === 1 && fillOf(1).kind === "full", `a full tank drives off at x${go.chain.mult}`);
  const later = (e, secs) => { for (let k = 0; k < secs / DT && !e.end; k++) e = enTick(e, { steer: 0, slider: 0 }); return e; };
  /* the pit: a thumb that sees the needle `lag` s late and presses a little late too, wanting it within `slack` of the middle */
  const thumb = (lag, late, slack, k) => { let T = newTurn(), hist = [], hold = false, next = null, inn = 0, seed = k * 7919 + 1; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    while (!T.done) { hist.push(T); const S = hist[Math.max(0, hist.length - 1 - Math.round(lag * 60))], off = S.rev - bandAt(S.t), want = off < -slack ? true : off > slack ? false : null; if (want !== null && want !== hold && !next) next = { at: T.t + rnd() * late, want }; if (next && T.t >= next.at) { hold = next.want; next = null; } T = turnStep(T, hold, 1 / 60); if (inBand(T)) inn++; } return { T, share: inn / (T.t * 60) }; };
  const many = (lag, late, slack) => { const q = [...Array(60)].map((_, k) => thumb(lag, late, slack, k)); return { won: q.filter((x) => x.T.done === "won").length / 60, clean: q.filter((x) => x.T.clean).length / 60, share: Math.min(...q.map((x) => x.share)), spun: q.filter((x) => x.T.done === "spun").length }; };
  const ord = many(0.3, 0.16, 0.05), slow = many(0.45, 0.24, 0.07), idle = play(newTurn(), () => false), flat = play(newTurn(), () => true), good = play(newTurn(), (T) => T.rev < bandAt(T.t));
  check(ord.won === 1 && ord.clean > 0.9 && ord.share > 0.9, `the pit: an ordinary thumb, 0.3 s behind, keeps it in the band ${Math.round(ord.share * 100)}% of the time at the least, and wins`);
  check(slow.won > 0.9 && slow.spun === 0, `a slow one, 0.45 s behind, still wins ${Math.round(slow.won * 100)} turns in 100`);
  check(idle.done === "time" && pitPays(idle) < 250 && flat.done === "spun" && flat.t > 2 && good.done === "won" && pitPays(good) === PLAY.PAYS + PLAY.CLEAN, `nobody at the wheel earns ${pitPays(idle)}, held flat out it spins after ${flat.t.toFixed(1)} s, and never leaving the band pays ${pitPays(good)}`);
  { const css = readFileSync("src/game/menu/menu.css", "utf8"), W = 320, pin = +css.match(/\.needle \.pin \{[^}]*width: (\d+)px/)[1], jsx = readFileSync("src/game/ClimbTest.jsx", "utf8"), classes = [...new Set([...jsx.slice(jsx.indexOf("function Pump("), jsx.indexOf("export default")).matchAll(/className="([^"{]+)"/g)].flatMap((m) => m[1].split(" ")))].filter((c) => !["mn", "climb", "pumps", "ui", "low", "slab", "home", "sub"].includes(c)), others = css.split("\n").filter((l) => !/\.pumps|lookrow|^\/\*/.test(l)).join("\n");
    check(pin <= 0.1 * 2 * wideAt(1) * W, `the needle is ${pin} px wide in a band of ${Math.round(2 * wideAt(1) * W)} px at its narrowest`);
    const clash = classes.filter((c) => new RegExp(`\\.mn(?:\\.climb)? \\.${c}\\b`).test(others)); check(!clash.length, `no style of another screen's reaches these${clash.length ? `: ${clash.join(", ")}` : ""}`); }
  const w = turned(at, good); check(w.stop.banked === B + pitPays(good) && turned(w, good) === w && turned(at, newTurn()) === at && settled(w).banked === B + pitPays(good), "it is banked, and there is one turn a stop");
  const C = newPitClock(); let p = 0, leap = 0; for (let k = 0; k < 900; k++) { const T = 100 + k / 60, q = clockStep(C, T, 1 / 60, 0.55 + 0.75 * ((k % 60) / 60)); leap = Math.max(leap, q - p); p = q; } const D = { at: (q) => clockAt(C, q) + 1.5, off: null }, a = donutsOf(D, 113), b = donutsOf(D, 113 + 1 / 60);
  check(leap < 0.03 && Math.hypot(a.d - b.d, a.e - b.e) < 0.6 && Math.abs(clockAt(C, 113) - C.seen.find((q) => q.T >= 113 - 1e-9).p) < 0.02 && donutsOf(null, 5).d === donutAt(5).d && [...Array(200)].every((_, k) => donutsOf(D, 109 + k * 0.03).go > 0.9), "the car goes round smoothly at the needle's own rate, all the way through");
  const flatLot = { id: "flat", spot: (d, e) => ({ x: d, y: e, z: 0, h: 0 }) }, ids = (o) => carsAt(flatLot, 3, o).map((x) => x.id);
  check(ids({}).includes("lot-donut") && !ids({ pit: D }).includes("lot-donut") && carsAt(flatLot, 0.4, { rev: { i: 5, k: 1 } }).filter((x) => x.body && x.show != null).map((x) => x.show).join() === "5", "the car that is always there makes room, and only the car asked for is revved");
  /* the row */
  const race = SHOWN.filter((x) => x.race), named = race.filter((x) => x.race.g === "named");
  check(SHOWN.length === SHOW.N && race.length >= 10 && ["Victor", "Mason", "Hannah"].every((n) => named.some((x) => x.who === n)) && race.every((x) => x.kmh > 100 && x.race.drives) && SHOWN.every((x, i) => x.id === ROW[i][0] && showAt(i).at[0] === SHOW.FROM + i * SHOW.STEP) && blipAt(0.3) > 0.8 && blipAt(9) === 0, `the show row: ${race.length} of ${SHOWN.length} can be called out`);
  check(called(at, 2) === at && called(at, 8).perks.call.name === "Mason" && called(called(at, 8), null).perks.call === null && called(go, 8) === go, "those who don't race can't be, and anyone can be let off again");
  for (const [i, who, want] of [[0, "green", 1], [11, "pink", 1], [8, "Mason", 3]]) {
    let n = 0, races = 0, wait = [], first = 0, drives = 0; for (let seed = 1; seed <= 3; seed++) { const home = drive(seed, car, { until: (e) => e.stop.phase === "at" }); let es = driveOff(called(home, i)); const bot = threader(CARS[car], { nerve: 1.3 }), t0 = es.world.t; n++; let shown = false, met = null, says = null;
      while (es.world.t - t0 < 60 && !es.end && !met) { es = enTick(es, bot(es)); if (es.climb.show?.kind === "called") shown = true; if (es.climb.call?.id) says ??= climbView(es.climb, es.world, es.dist); if (es.climb.now) met = es.climb.now; }
      if (met && shown && (!says || says.catch > 30)) { races++; wait.push(es.world.t - t0); if (met.g === SHOWN[i].race.g && (!SHOWN[i].race.name || met.name === SHOWN[i].race.name) && !es.climb.call) first++; if (es.world.actors.find((x) => x.id === met.id)?.drives === SHOWN[i].race.drives) drives++; } }
    check(races >= n - 1 && first === races && drives === races, `${who} called out: racing in ${races} of ${n}, ${wait.map((x) => x.toFixed(0)).join(", ")} s after driving off, in the car from the row`);
  }
  /* the store: `has` puts a thing on the shelf to buy it */
  const has = (e, id) => { for (let n = 1; n < 40; n++) { const q = { ...e, deal: n }; if (shelfOf(q).some((x) => x.id === id)) return q; } return null; }, buy = (e, id) => bought(has(e, id), id), X = Object.fromEntries(GOODS.map((x) => [x.id, x]));
  const poor = { ...at, stop: { ...at.stop, banked: 100 } }, deals = [...Array(12)].map((_, k) => stockOf(7, k + 1).map((x) => x.id));
  check(GOODS.length === 10 && deals.every((q, k) => q.length === SLOTS && new Set(q).size === SLOTS && !(k && q.some((x) => deals[k - 1].includes(x)))) && new Set(deals.flat()).size === 10 && JSON.stringify(stockOf(7, 3)) === JSON.stringify(stockOf(7, 3)) && [1, 2, 3, 4, 5, 6].some((q) => stockOf(q, 1)[0].id !== stockOf(7, 1)[0].id), "the store: ten things, three at a time, none of them twice running, all of them in time");
  const r1 = rolled(at), r2 = rolled(r1); check(at.deal === 1 && r1.stop.banked === B - 150 && r2.stop.banked === B - 450 && rollCosts(r2) === 600 && !shelfOf(r1).some((x) => shelfOf(at).includes(x)) && rolled(poor) === poor && rolled(go) === go, "a fresh three costs 150, then 300, then 600");
  const c1 = buy(at, "coffee"); check(c1.stop.banked === B - X.coffee.costs && bought(c1, "coffee") === c1 && bought({ ...poor, deal: c1.deal }, "coffee").stop.banked === 100 && bought(at, GOODS.find((x) => !shelfOf(at).includes(x)).id) === at && bought({ ...go, deal: c1.deal }, "coffee").stop.banked === go.stop.banked && bought(at, "petrol") === at && rolled(c1).perks.coffee, "each once, only what is on the shelf, nothing on credit, and kept when the shelf changes");
  const crash = (e) => ({ ...e, score: 1000, end: { why: "contact" } }), covered = settled(crash(driveOff(buy(at, "cover")))), bare = settled(crash(driveOff(at)));
  check(covered.kept === 500 && covered.lost === 500 && covered.banked === B - X.cover.costs + 500 && bare.lost === 1000 && bare.kept === undefined && settled({ ...driveOff(buy(at, "cover")), score: 1000 }).lost === 1000, "crash cover keeps half of a crash, and only a crash");
  const strong = driveOff(buy(f, "coffee")), T = CHAIN.QUIET, q = chainOf(strong).QUIET; check(q === T * 1.5 && chainOf(go) === CHAIN && quietLeft(strong.chain, strong.world.t + T + 1, chainOf(strong)) > 0 && quietLeft(go.chain, go.world.t + T + 1) === 0, `coffee: the chain waits ${q} s, not ${T}`);
  { const k = (id) => chainOf(buy(at, id)), th = driveOff(buy(at, "thermos")); let ch = th.chain; for (let t = 0; t < 60; t += 1) ch = chainStep(ch, 0, th.world.t + t, chainOf(th)); let plainCh = go.chain; for (let t = 0; t < 60; t += 1) plainCh = chainStep(plainCh, 0, go.world.t + t);
    check(k("energy").LINK_NEAR === 2 && k("bulbs").LINK_GOOD === 4 && k("bulbs").LINK_OK === 2 && th.chain.mult === 1.5 && ch.mult === 1.5 && plainCh.mult === 1, "the energy drink and the bulbs double their links, and the thermos holds x1.5 through a quiet minute");
    const ru = driveOff(buy(at, "rush")), ea = driveOff(buy(at, "easy")), D0 = driveOff(at).world.target, W2 = (e) => { let x = { ...e, wave: -1 }; x = enTick(x, { steer: 0, slider: 0.3 }); return x.world.target; }, back = bankIt({ ...ru, score: 1 });
    check(Math.abs(ru.world.target / D0 - 1.35) < 0.05 && Math.abs(ea.world.target / D0 - 0.75) < 0.05 && Math.abs(W2(ru) / W2(driveOff(at)) - 1.35) < 0.05 && Math.abs(back.world.target - D0) <= 1 && metresOf(ru, 1, false) === 1.25 && metresOf(ea, 1, false) === 1, `rush hour: ${ru.world.target} cars and not ${D0}, points x1.25, into the next waves too, and over at the next stop; a night off: ${ea.world.target}`);
    check(metresOf(buy(at, "toll"), 2, true) === 2.5 && metresOf(buy(at, "toll"), 1, false) === 1 && metresOf(at, 2, true) === 2 && winsOf(buy(at, "bounty")) === 2 && winsOf(at) === 1 && roadAhead(buy(at, "toll"))[0].pay === roadAhead(at)[0].pay + 0.5, "the toll pass adds to exit roads alone, and the bounty sheet doubles a race won"); }
  const honk = (e) => { let n = 0; for (let k = 0; k < 4; k++) { const me = e.world.actors.find((x) => x.player), was = e.horn.n; e = enTick(e, { steer: 0, slider: 0.3, horn: true }); n = Math.max(n, was - e.horn.n); e = later(e, 0.5); } return { n, left: e.horn.n }; }, hn = honk(driveOff(buy(at, "horn"))); check(hn.n === 0 && hn.left === 3, "and the air horn never runs out");
  /* on, and over */
  const next = bankIt({ ...driveOff(called(buy(f, "coffee"), 0)), score: 10 }); check(next.perks === null && next.stop.did === null && !next.climb.call && perkWords(called(buy(f, "coffee"), 8).perks) === "x1.5, coffee, racing Mason" && perkWords({ horn: true }) === "Air horn" && perkWords(null) === "", "all of it is over at the next stop, and the button says what is had");
  check(next.deal === at.deal + 1 || next.deal > 1, "and the store has others");
  const plain = newEndless(3, { sections: true, vary: true, sides: true, race: true }); check(!("perks" in plain) && !("perks" in enTick(plain, { steer: 0, slider: 0.5 })) && chainOf(plain) === CHAIN, "a run without a stop has none of it");
  /* the bay */
  const pa = dressed(at, "paint", "cherry"), gl = dressed(pa, "glow", "ice"), off = dressed(gl, "paint", null);
  check(pa.stop.banked === B - 300 && gl.stop.banked === B - 800 && gl.looks.glow === "ice" && off.looks.paint === null && off.stop.banked === B - 800 && dressed(off, "paint", "cherry").stop.banked === B - 800 && lookCosts(at, "paint", "cherry") === 300 && dressed(poor, "glow", "ice") === poor && dressed(go, "glow", "ice") === go && dressed(at, "paint", "plaid") === at, "the bay: a paint is 300 and a light 500, each paid once a night, the car's own free");
  const ne2 = bankIt({ ...driveOff(gl), score: 10 }); check(ne2.looks.glow === "ice" && ne2.looks.paint === "cherry" && PAINTS.length === 6 && GLOWS.length === 6, "and a look lasts past the next stop");
  const car0 = CARS[car], sm = shod(at, "summer"), wi = shod(sm, "winter"), al = shod(wi, "all"), same = ["top", "accel", "brake", "grip", "drag", "mass", "t100"].filter((k) => k in car0);
  check(sm.spec.tires === "summer" && wi.spec.tires === "winter" && !al.spec.tires && al.stop.banked === B && shod(go, "summer") === go && [sm, wi, al, gl, buy(at, "energy")].every((e) => same.every((k) => (e.spec ?? car0)[k] === car0[k])), `tires go on and off for nothing, and nothing at the bay or the store changes the car's own ${same.join(", ")}`);
  const hold = (e, wx) => carIn(e.spec ?? car0, wx).grip; check(hold(sm, "clear") > hold(at, "clear") && hold(sm, "snow") < hold(at, "snow") && hold(wi, "snow") > hold(at, "snow") && hold(wi, "clear") < hold(at, "clear"), "each set is a trade: summers hold on dry roads and not on snow, winters the other way round");
  let es2 = driveOff(sm); for (let k = 0; k < 40; k++) es2 = enTick(es2, { steer: 0.2, slider: 0.5 }); check(!es2.end && es2.spec.tires === "summer", "and they go on driving on them");
  /* the info desk */
  for (const seed of [1, 2, 14]) { const e = drive(seed, car, { until: (x) => x.stop.phase === "at" }), rows = roadAhead(e), last = rows[rows.length - 1], gap = toGas(driveOff(e)), S = e.lay.sides;
    check(rows.length >= 3 && last.station && rows.slice(0, -1).every((x) => !x.station && x.name === nameOf(S[x.i]) && x.pay === sidePay(S[x.i], e.taken)) && rows.every((x, k) => !k || x.d > rows[k - 1].d) && Math.abs(last.d - gap) < 400 && rows[0].d > 200, `road code ${seed}: ${rows.length - 1} exits in the ${(last.d / 1000).toFixed(1)} km to the next one, in order`);
    if (seed === 2) { const sn = rows.find((x) => x.wx === "snow"), w2 = sn && roadAhead(shod(e, "winter")).find((x) => x.i === sn.i), s2 = sn && roadAhead(shod(e, "summer")).find((x) => x.i === sn.i); check(!sn || (w2.fits === 1 && s2.fits === -1), sn ? "and says which tires a snow road wants" : "no snow road on this one");
      const m = marked(e, rows[1].i), bot = threader(CARS[car], { nerve: 1.3 }); let x = driveOff(m), first = toMark(x), seen = [], end = null; for (let k = 0; k < 90 / DT && !x.end; k++) { x = enTick(x, bot(x)); const d = toMark(x); if (d == null) { end = x; break; } seen.push(d); }
      check(toMark(m) === null && Math.abs(first - rows[1].d) < 500 && seen.length > 100 && seen[seen.length - 1] < 150 && end && marked(e, last.i) === e && marked(m, null).mark === null && bankIt({ ...x, score: 1 }).mark === null, `an exit marked is counted down to, ${Math.round(first)} m to ${Math.round(seen[seen.length - 1])} m, and then it is over`); } }
  /* the two new places */
  check(!lotCars.some((x) => Math.hypot(x.d - BAY_CAR.d, x.e - BAY_CAR.e) < 6) && !CROWD.some((x) => Math.hypot(x.d - BAY_CAR.d, x.e - BAY_CAR.e) < 3) && BAY.FRONT - BAY_CAR.e > 3 && BAY.d + BAY.WIDE / 2 < YARD.TO - 8 && BAY.d - BAY.WIDE / 2 > STORE.TO + 8 && BAY.FRONT + BAY.DEEP < YARD.DEEP && !lotCars.some((x) => Math.abs(x.d - DESK.d) < DESK.WIDE / 2 + 2 && Math.abs(x.e - DESK.e) < 3), "the bay and the desk stand clear of the cars, the store and the lot's edge");
}
if (on(12)) {
  console.log("12. TONIGHT'S THREE");
  const car = PICKS[1][0], NIGHT0 = 20819, base = drive(1, car, { until: (e) => e.stop.phase === "at" }), at = { ...base, tonight: { night: NIGHT0, beaten: [], still: "clear" } }, far = roadAhead(at).at(-1).d, B = at.stop.banked, board = (e) => boardOf(e, far), go = (k, e = at) => driveOff(took(e, k, board(e))), withOf = (x, e = at) => driveOff(took(e, x.kind, [x]));
  const into = (e, st = null) => bankIt({ ...e, ...(st ? { perks: { ...e.perks, take: { ...e.perks.take, st: { ...e.perks.take.st, ...st } } } } : {}), score: 100 }), paid = (e, st) => into(e, st).stop.paid, now = (id) => [...ROADS, ...JOBS].find((x) => x.id === id);
  /* the board */
  const ids = (n, e = at) => boardOf({ ...e, tonight: { ...e.tonight, night: n } }, far).map((x) => x.id), nights = [...Array(40)].map((_, k) => ids(NIGHT0 + k));
  check(board(at).map((x) => x.kind).join() === "rival,road,job" && JSON.stringify(ids(NIGHT0)) === JSON.stringify(ids(NIGHT0)) && nights.every((q, k) => !k || q.every((x, i) => x !== nights[k - 1][i])) && [0, 1, 2].every((i) => new Set(nights.map((q) => q[i])).size === [4, ROADS.length, JOBS.length][i]), "a rival, a road and a job; each another one than last night's, and all of them in time");
  const later = [...Array(6)].map((_, k) => boardOf({ ...at, stop: { ...at.stop, n: k + 1 } }, far).map((x) => x.id)); check(later.every((q, k) => !k || (q[1] !== later[k - 1][1] && q[2] !== later[k - 1][2] && q[0] === later[0][0])), "at the next center the road and the job have moved on, and the rival is still there");
  check(PICKS.every(([c]) => { const v = boardOf({ ...at, car: c, spec: undefined }, far)[0]; return v.call.kmh < CARS[c].topKmh * 0.9 && v.call.kmh > CARS[c].topKmh * 0.45; }) && NIGHTLY.every((x) => CARS[x.car] && !["Victor", "Mason", "Hannah"].includes(x.name)) && new Set(NIGHTLY.map((x) => x.paint)).size === NIGHTLY.length, "the rival is of the car's own size, slower than it is flat out, in a paint nobody shares");
  check(boardOf(base, far).length === 0 && took(base, "road", []) === base && newEndless(1, { car, sections: true, vary: true, sides: true }).tonight === undefined, "without a night there is no board");
  /* one at a time */
  const r1 = took(at, "rival", board(at)), r2 = took(r1, "road", board(r1)), r3 = took(r2, null, board(r2)), c1 = called(r1, 0); check(r1.perks.call.name === board(at)[0].say && r2.perks.take.kind === "road" && !r2.perks.call && !r3.perks.take && c1.perks.call.g === "green" && !c1.perks.take && took(c1, "rival", board(c1)).perks.call.g === "rival" && took(go(null), "road", board(at)).perks?.take === undefined, "one at a time, put back again, never with somebody from the show row as well, and only at the pumps");
  check(/^Racing /.test(perkWords(r1.perks)) && perkWords(r2.perks).toLowerCase().includes(board(at)[1].perk.toLowerCase()), "the button says what is taken");
  /* the roads */
  const D = go(null), dbl = withOf(now("double")), run = (e, s, slider = 0.4) => { for (let t = 0; t < s && !e.end; t += DT) e = enTick(e, { steer: 0, slider }); return e; };
  check(Math.abs(dbl.world.target / D.world.target - 2) < 0.1 && Math.abs(into(dbl).world.target - D.world.target) <= 1 && withOf(now("trucks")).world.trucks === 0.6, `twice the cars, ${dbl.world.target} and not ${D.world.target}, and as they were after it; truck night has its trucks`);
  const fog = run(withOf(now("fog")), 7, 0), rain = run(withOf(now("rain")), 7, 0), out1 = into(fog); let after = { ...out1 }; for (let t = 0; t < 7; t += DT) after = enTick(after, { steer: 0, slider: 0 });
  check(fog.cond.weather === "fog" && fog.world.shapeSight < D.world.shapeSight && rain.cond.weather === "heavy" && carIn(CARS[car], rain.cond.weather).grip < CARS[car].grip && at.cond.weather === "clear" && after.cond.weather === "clear", "the fog and the rain come in once on the road, and are gone at the next center");
  check(roadAhead(took(shod(at, "summer"), "road", [now("rain")])).filter((x) => !x.wx && !x.station).every((x) => x.fits === -1), "and the info desk reads the tires against them");
  const sup = run(withOf(now("super")), 4, 0), plain = sup.world.actors.filter((a) => !a.player && (a.kind ?? "car") === "car" && !a.shadow && !a.crash); check(plain.length > 3 && plain.every((a) => a.drives) && sup.world.weather.pace === 1.2 && !run(D, 4, 0).world.weather, `supercar night: all ${plain.length} are in one, in a hurry, and on other nights none is`);
  const law = withOf(now("police")), gone = into(law); check(!at.police && law.police.traps.length >= 1 && gone.police.traps.length === 0 && driveOff(gone).police.traps.length === 0 && trapsOn(sectionsLoop(at.lay), at.lay).length === law.police.traps.length, `police night: ${law.police.traps.length} traps, and none after it`);
  /* the jobs */
  const g0 = withOf(now("gearbox")), calm = run(g0, 6, 0.1), hard = run({ ...g0, me: { ...g0.me, v: 45 } }, 3, -1); check(calm.end || (calm.perks.take.st.load > 0.93 && hard.perks.take.st.load < calm.perks.take.st.load - 0.05), `the gearbox: gently ${Math.round(calm.perks.take.st.load * 100)}% after 6 s, braking flat out ${Math.round(hard.perks.take.st.load * 100)}% after 3`);
  check(paid(g0, { load: 0.5 }).points === 750 && paid(withOf(now("nervous")), { n: 3 }).points === 1050 && paid(withOf(now("nervous")), { n: 20 }).points === 0 && paid(withOf(now("show")), { n: 4 }).points === 600 && paid(withOf(now("show")), { n: 40 }).points === 1500, "what is left of the gearbox pays; Walt takes 150 off a pass and Bo adds it");
  const lt = (driveOff({ ...at, perks: { take: { ...now("late"), secs: 100, st: {} } } })), on5 = run(lt, 5, 0.2); check(Math.abs(lt.perks.take.st.left - on5.perks.take.st.left - (on5.world.t - lt.world.t)) < 0.11 && paid(lt).points === 1800 && paid(lt, { left: -1 }).points === 300, "the clock runs as the run does; in time pays 1,800, late 300");
  const near = { kind: "pass", near: true }, wt = withOf(now("show")), w2 = tonightTick({ ...wt, chainLog: [near, { kind: "pass" }, near] }, { ...wt, chainLog: [] }); check(w2.perks.take.st.n === 2 && tonightTag(w2) === "BO ×2" && tonightTag(D) === null && ROADS.every((x) => tonightTag(withOf(x)) === x.tag && x.tag.length <= 8) && NIGHTLY.every((x) => tonightTag({ ...D, perks: { take: { kind: "rival", say: x.name } } }).length <= 8), "close passes are counted as the chain counts them, and the screen says so");
  /* what it pays, and when */
  const w = into(go("road")); check(w.stop.banked === B + 100 + w.stop.paid.points && w.stop.paid.points === board(at)[1].pays && !w.perks && settled({ ...go("road"), score: 100, end: { why: "contact" } }).banked === B, "a road pays once the next center is reached, and a crash on the way pays nothing");
  /* the rival */
  let won = 0, met = 0, said = []; for (const seed of [1, 2, 5]) { let e = { ...drive(seed, car, { until: (x) => x.stop.phase === "at" }), tonight: { night: seed, beaten: [], still: "clear" } }; const v = boardOf(e, 8000)[0]; e = driveOff(took(e, "rival", [v])); const bot = threader(CARS[car], { nerve: 1.3 }), t0 = e.world.t; let len = null; while (e.world.t - t0 < 110 && !e.end && !e.perks.take.st.how) { e = enTick(e, bot(e)); if (e.climb.now?.g === "rival") len = e.climb.now.m; } const a = e.world.actors.find((x) => x.climb?.g === "rival"); if (len === v.call.m) met++; if (e.perks.take.st.how === "won") won++; said.push(`${v.say} ${e.perks.take.st.how ?? e.end?.why}`); if (a && (a.colour !== v.paint || a.drives !== v.call.drives)) met = -9; }
  check(met === 3, `taken on, they are out there in their own car, and the race is their own length: ${said.join(", ")}`);
  const beat = into(go("rival"), { how: "won" }), lost = into(go("rival"), { how: "lost" }), no = into(go("rival")); check(beat.stop.paid.points === 2000 && beat.tonight.beaten.length === 1 && board(beat)[0].id !== board(at)[0].id && lost.stop.paid.points === 0 && board(lost)[0].id === board(at)[0].id && /never raced/.test(no.stop.paid.say), "beaten, they pay 2,000 and somebody else is there next; not beaten, they are still there");
  check([...ROADS, ...JOBS].every((x) => { const e = withOf(x); return (e.spec ?? CARS[car]) === (at.spec ?? CARS[car]); }), "and nothing on the board changes the car");
  check(nightOf(new Date(2027, 0, 2, 5, 59)) === nightOf(new Date(2027, 0, 1, 20)) && nightOf(new Date(2027, 0, 2, 6)) === nightOf(new Date(2027, 0, 1, 20)) + 1, "a night lasts until six in the morning");
}
console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
