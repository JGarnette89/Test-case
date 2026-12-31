/* =====================================================================
   THE GAS STATION (game/station.js, game/yard.js, three/gas.js; Jay, 30 December 2026: "Build the gas station"). A test build, on the night climb's page only. What it holds:
     1. NONE UNASKED: a run that doesn't ask has the lap, the signs and the state it always had.
     2. WHERE: over 60 seeds every lap has two, on roads that were there already, 4.5 km apart or more both ways round, and the steep road only when the lap leaves nothing better.
     3. THE SIGNS: its exit is called Gas Station, says no multiple, and the card at the exit says what would be banked; the panel counts down to it.
     4. PULLING IN, on enTick itself, in three cars: the score is banked on its road, the car stops off the road at the pumps by itself, nothing is made on the way and the hands do nothing; at the pumps the run waits.
     5. LOST: a crash keeps what is banked and loses the rest, on the road and while pulling in.
     6. DRIVING ON: back in the lane, nobody within CLEAR m, no chain, and still driving five seconds later.
     7. DRAWN: the forecourt is paved and nothing of the lap's stands on it; the station is there once for each; its page writes nothing.
   Sabotaged once each (30 December): the station's ground not kept clear of the road's own things failed 7 (fences, poles and pines where the shop is); a crash that lost nothing failed 5 twice; the hands left on the wheel while it pulls in
   failed 4; drivers left close by failed 6; stations placed without asking how far apart failed 2 (2.3 km).
   Usage: node tools/verify-station.mjs [sections, e.g. 1 4]
   ===================================================================== */
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { loadMap, groundFor } from "../src/map/load.js";
import { graphOf, junctionsOf } from "../src/sim/graph.js";
import { buildWorld } from "../src/game/three/world.js";
import { endlessMap, newEndless, enTick, sideCard, toGas } from "../src/game/endless.js";
import { layoutOf, sideSigns, LAP } from "../src/game/sections.js";
import { STATION, withStations, settled, driveOff, stationRoads } from "../src/game/station.js";
import { YARD } from "../src/game/yard.js";
import { isSide, saysOf, roadLooks } from "../src/game/sideroads.js";
import { laneState } from "../src/game/highway.js";
import { relOf } from "../src/game/hothead.js";
import { conditionsFor } from "../src/game/conditions.js";
import { CARS } from "../src/game/cars.js";
import { PICKS } from "../src/game/climb.js";
import { DT } from "../src/sim/crossing.js";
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
  let bad = 0, near = Infinity, ridge = 0, moved = 0, inner = 0; const N = 60;
  for (let seed = 1; seed <= N; seed++) {
    const lay = layoutOf(seed, { sides: true }), got = withStations(lay, LAP), st = got.sides.filter((s) => s.station); if (st.length !== 2) { bad++; continue; }
    const d = (((st[1].fork - st[0].fork) % LAP) + LAP) % LAP; near = Math.min(near, d, LAP - d);
    if (st.some((s) => s.kind === "ridge")) { ridge++; if (lay.sides.filter((s) => s.exits && s.kind !== "ridge").length > 3) bad++; }
    if (st.some((s) => !s.exits)) inner++;
    if (got.sides.some((s, i) => s.fork !== lay.sides[i].fork || s.kind !== lay.sides[i].kind || (s.station && (s.extra || s.plow)))) moved++;
  }
  check(bad === 0 && inner === 0 && ridge <= 14, `two on every one of ${N} laps, on the steep road on ${ridge}`);
  check(near >= 4500, `the nearest two are ${(near / 1000).toFixed(1)} km apart`);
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
    check(Math.abs(es.me.v) < 0.5 && l.pos + 1 === l.lanes && Math.abs(es.me.off - YARD.IN - 1.83) < 0.6 && took < 25, `stopped ${es.me.off.toFixed(1)} m right of its lane after ${took.toFixed(1)} s`);
    const still = enTick(es, { steer: 1, slider: 1 }); check(still === es, "and waits there, whatever is pressed");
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
    W.group.updateMatrixWorld(true); const v = new THREE.Vector3(), M = new THREE.Matrix4(); let on = 0, bad = [], gas = 0, floor = 0;
    for (const id of ids) {
      const r = ld.roads.find((q) => String(q.id) === id); let d = 0; const along = r.pts.map((p, i) => (d += i ? Math.hypot(p.x - r.pts[i - 1].x, p.y - r.pts[i - 1].y) : 0)), S = r.pts.map((p, i) => ({ d: along[i], e: r.edgeR?.[i] ?? r.right[i], s: r.right[i], z: p.z ?? 0, h: Math.atan2(r.pts[Math.min(i + 1, r.pts.length - 1)].y - r.pts[Math.max(i - 1, 0)].y, r.pts[Math.min(i + 1, r.pts.length - 1)].x - r.pts[Math.max(i - 1, 0)].x) })).filter((q) => q.d > YARD.FROM - 30 && q.d < YARD.TO + 30);
      const mid = S.reduce((a, q) => (Math.abs(q.d - YARD.STOP) < Math.abs(a.d - YARD.STOP) ? q : a)); floor = Math.max(floor, Math.hypot(mid.s.x - mid.e.x, mid.s.y - mid.e.y));
      const look = (kind) => { if (Math.abs(v.x - mid.e.x) > 160 || Math.abs(v.z - mid.e.y) > 160) return; let q = S[0]; for (const c of S) if ((c.e.x - v.x) ** 2 + (c.e.y - v.z) ** 2 < (q.e.x - v.x) ** 2 + (q.e.y - v.z) ** 2) q = c;
        const dx = v.x - q.e.x, dy = v.z - q.e.y, x = q.d + dx * Math.cos(q.h) + dy * Math.sin(q.h) - YARD.STOP, z = -dx * Math.sin(q.h) + dy * Math.cos(q.h), up = v.y - q.z; if (x < -70 || x > 60 || z < 1 || z > (/place-chunk/.test(kind) ? YARD.WIDE - 1 : 31) || up < 0.25 || up > (z > YARD.WIDE ? 12 : 4.6)) return;
        if (Math.abs(x) < 12 && z > 8.4 && z < 10.4) gas++; else { on++; if (bad.length < 4) bad.push(`${kind} ${x.toFixed(0)},${z.toFixed(1)},${up.toFixed(1)}`); } };
      W.group.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; if (!p) return; if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); v.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); const h = v.y; for (const y of [h, h + 1]) { v.y = y; look(o.userData.kind); } } return; } for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); look(o.userData.kind); } });
    }
    check(ids.length === 2 && W.places.gas.length === 2 && W.places.stats.gas === 2, `seed ${seed}: a station on each of ${ids.join(" and ")}`);
    check(floor > YARD.WIDE - 0.5, `its forecourt is ${floor.toFixed(1)} m wide at the pumps`);
    check(gas > 100 && on === 0, `and only the pumps and posts stand on it, and nothing of the road's own where its shop is${on ? `: ${on} more, ${bad.join("; ")}` : ""}`);
  }
  const page = readFileSync("src/game/ClimbTest.jsx", "utf8");
  check(!/writeJSON|setItem|save[A-Z]\w*\(/.test(page), "its page writes nothing");
}
console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
