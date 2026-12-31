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
   Sabotaged once each (30 December): the station's ground not kept clear of the road's own things failed 7 (fences, poles and pines where the shop is); a crash that lost nothing failed 5 twice; the hands left on the wheel while it pulls in
   failed 4; drivers left close by failed 6; stations placed without asking how far apart failed 2 (2.3 km).
   And on the travel center: the donuts let out to 15 m failed 8 (3.4 m from the crowd); a lot that keeps the road's own height failed 7 (18 m out of level, 48 things in the way); a camera let under the ground, and a tap that stops the car where it is, each
   failed 9.
   And on the things to do (31 December): a race that never starts on meeting the one called out failed 10 three times; the store giving credit failed 10; a call left standing at the next stop failed 10 (which found it so).
   Usage: node tools/verify-station.mjs [sections, e.g. 1 4]
   ===================================================================== */
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { loadMap, groundFor } from "../src/map/load.js";
import { graphOf, junctionsOf, exitAlong, approachAlong } from "../src/sim/graph.js";
import { buildWorld } from "../src/game/three/world.js";
import { endlessMap, newEndless, enTick, sideCard, toGas } from "../src/game/endless.js";
import { layoutOf, sideSigns, LAP, FIRST_FRAME } from "../src/game/sections.js";
import { STATION, withStations, settled, driveOff, atOnce, stationRoads } from "../src/game/station.js";
import { lotOf, lotPlace, carsAt, lotCars, CROWD, personAt, PUMPS, PUMP_COUNT, SHOW, STORE, SIGHTS } from "../src/game/lot.js";
import { ARRIVE, shotAt, sightShot, eyeOf } from "../src/game/arrive.js";
import { YARD } from "../src/game/yard.js";
import { isSide, saysOf, roadLooks } from "../src/game/sideroads.js";
import { laneState } from "../src/game/highway.js";
import { relOf } from "../src/game/hothead.js";
import { conditionsFor } from "../src/game/conditions.js";
import { CARS } from "../src/game/cars.js";
import { PICKS, climbView } from "../src/game/climb.js";
import { DT } from "../src/sim/crossing.js";
import { PLAY, SHELF, SHOWN, PHOTO, fillAt, fillOf, newTurn, turnStep, bandAt, pitPays, newPitClock, clockStep, clockAt, blipAt, showAt, filled, turned, bought, called, chainOf, perkWords, cropOf } from "../src/game/stopplay.js";
import { CHAIN, quietLeft } from "../src/game/chain.js";
import { bankIt } from "../src/game/station.js";
import { donutAt, donutsOf, ROW } from "../src/game/lot.js";
import { threader } from "./lib/threader.mjs";
import { atFork, toSide } from "./lib/side-start.mjs";

const only = process.argv.slice(2).map(Number), on = (n) => !only.length || only.includes(n);
let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); };
const NIGHT = (seed) => conditionsFor(seed, { time: "night", season: "summer", weather: "clear" });
const O = (seed, car, more = {}) => ({ car, cond: NIGHT(seed), race: false, reckless: true, keep: true, climb: true, stations: true, ...more });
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
    const dark = W.places.lamps.filter((l) => l.unseen).length; check(dark === 4 && [...Array(2)].every((_, k) => { const lot = lotOf(ld.roads.find((q) => String(q.id) === ids[k])), c = lot.spot(PHOTO.car.d, PHOTO.car.e); return W.places.lamps.some((l) => l.unseen && Math.hypot(l.x - c.x, l.y - c.y) < 4); }), "where a car stands for its photo there is light, and no lamp hanging in the air");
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
  check(under === 0 && slab === 0 && shop === 0 && SIGHTS.length === 5, "turned any way by a finger, it never goes under the ground, on to the canopy or into the store");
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
  /* the pit */
  const good = play(newTurn(), (T) => T.rev < bandAt(T.t)), idle = play(newTurn(), () => false), flat = play(newTurn(), () => true), slow = (() => { let T = newTurn(), q = []; while (!T.done) { q.push(T.rev < bandAt(T.t)); T = turnStep(T, q.length > 15 ? q[q.length - 16] : false, 1 / 60); } return T; })();
  check(good.done === "won" && pitPays(good) === PLAY.PAYS && idle.done === "time" && pitPays(idle) < 100 && flat.done === "spun" && flat.t < 1.5, `the pit: won by a good hand in ${good.t.toFixed(1)} s, nothing for nobody at the wheel, and held flat out it spins in ${flat.t.toFixed(1)} s`);
  check(slow.done !== "spun" && pitPays(slow) >= 300, `a hand a quarter of a second behind still earns ${pitPays(slow)}`);
  const w = turned(at, good); check(w.stop.banked === B + PLAY.PAYS && turned(w, good) === w && turned(at, newTurn()) === at && settled(w).banked === B + PLAY.PAYS, "it is banked, and there is one turn a stop");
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
  /* the store */
  const poor = { ...at, stop: { ...at.stop, banked: 100 } }, all = SHELF.reduce((e, x) => bought(e, x.id), at), cost = SHELF.reduce((q, x) => q + x.costs, 0);
  check(all.stop.banked === B - cost && SHELF.every((x) => all.perks[x.id] && bought(all, x.id) === all && bought(poor, x.id) === poor) && bought(go, "horn") === go && bought(at, "petrol") === at, `the store: all three for ${cost}, each once, and nothing on credit`);
  const crash = (e) => ({ ...e, score: 1000, end: { why: "contact" } }), covered = settled(crash(driveOff(bought(at, "cover")))), bare = settled(crash(driveOff(at)));
  check(covered.kept === 500 && covered.lost === 500 && covered.banked === B - SHELF[1].costs + 500 && bare.lost === 1000 && bare.kept === undefined && settled({ ...driveOff(bought(at, "cover")), score: 1000 }).lost === 1000, "crash cover keeps half of a crash, and only a crash");
  const strong = driveOff(bought(f, "coffee")), T = CHAIN.QUIET, q = chainOf(strong).QUIET; check(q === T * 1.5 && chainOf(go) === CHAIN && quietLeft(strong.chain, strong.world.t + T + 1, chainOf(strong)) > 0 && quietLeft(go.chain, go.world.t + T + 1) === 0, `coffee: the chain waits ${q} s, not ${T}`);
  const honk = (e) => { let n = 0; for (let k = 0; k < 4; k++) { const me = e.world.actors.find((x) => x.player), was = e.horn.n; e = enTick(e, { steer: 0, slider: 0.3, horn: true }); n = Math.max(n, was - e.horn.n); e = later(e, 0.5); } return { n, left: e.horn.n }; }, hn = honk(driveOff(bought(at, "horn"))); check(hn.n === 0 && hn.left === 3, "and the air horn never runs out");
  /* on, and over */
  const next = bankIt({ ...driveOff(called(bought(f, "coffee"), 0)), score: 10 }); check(next.perks === null && next.stop.did === null && !next.climb.call && perkWords(called(bought(f, "coffee"), 8).perks) === "x1.5, coffee, racing Mason" && perkWords({ horn: true }) === "Air horn" && perkWords(null) === "", "all of it is over at the next stop, and the button says what is had");
  const plain = newEndless(3, { sections: true, vary: true, sides: true, race: true }); check(!("perks" in plain) && !("perks" in enTick(plain, { steer: 0, slider: 0.5 })) && chainOf(plain) === CHAIN, "a run without a stop has none of it");
  /* the photo */
  const shot = sightShot(PHOTO.shot), signUp = (Math.atan2(44 - shot[2], Math.hypot(shot[0] - (YARD.FROM - 8), shot[1] - 11)) * 180) / Math.PI, carGap = Math.hypot(shot[0] - PHOTO.car.d, shot[1] - PHOTO.car.e), c1 = cropOf(390, 844), c2 = cropOf(844, 390);
  check(signUp > 20 && signUp < 42 && carGap > 7 && carGap < 12 && c1.h < 844 * 0.75 && c1.w === 390 && c2.w <= 844 - 340 && c2.h === 390 && !lotCars.some((x) => Math.hypot(x.d - PHOTO.car.d, x.e - PHOTO.car.e) < 6) && !CROWD.some((x) => Math.hypot(x.d - PHOTO.car.d, x.e - PHOTO.car.e) < 3), `the photo: the car ${carGap.toFixed(0)} m off, the sign ${signUp.toFixed(0)} degrees up over it, and the page's panel cut away`);
}
console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
