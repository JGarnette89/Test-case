/* =====================================================================
   SIDE ROADS (src/game/sideroads.js, src/game/sections.js draftSides, src/game/endless.js `sides`; Jay, 9 December 2026: "This will allow the driver to choose their path and take a more difficult stretch of road for
   greater rewards"; 23 December: "Choose your road"). Expectations are restated here, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. THE LAPS: every seed draws a lap of its own with four points where roads leave (REVISED 23 December, Jay: "Bring them closer"; it was two): first a pair of different kinds, then pairs and single ones, never far apart; it loads with nothing dropped, capped or crossing; the first is reached early; the same seed is the same road.
     2. BY LANE: at a fork the exit lane goes on to the side road and nowhere else, every other lane goes straight on, and no two paths there conflict.
     3. AT SPEED: a car in the exit lane drives on to the side road, along it and back on to the loop at 120 and 160 km/h (REVISED 23 December: 140 on snow, where the car now slides), where the old exit ramp throws the same car off the road.
     4. THE RUN GOES ON: the wave goes up by one on to the side road and by one off it; a metre there scores its pay; the traffic is that road's own; the chain and the distance carry on.
     5. THE TRAFFIC: through busy forks and joins no traffic car crashes near one, and the side road has traffic on it.
     6. THE CARD: it comes at least 15 s before the fork at 130 km/h, says the road, the pay and the lane, never covers a button, the throttle, the score or the lines under it, held either way.
     7. THE RACE is called off, neither won nor lost, when the player leaves; a ghost from another road is not drawn off this one.
     8. WITHOUT `sides` nothing is different; the game asks for them on every Endless run; the big signs are built.
     9. THE CLIMBS: a side road is hardly ever level, the ridge is hillier than the truck route and never a blind crest; it leaves and meets the loop with no step; every path on it is at the road's height; the land never
        shows through it, not even where it runs beside the loop at another height.
    10. BACK ON TO THE HIGHWAY (Jay, 23 December, of the first build: "if I enter the emerging lanes too soon, I am stopped" and "the merge lane to go back into the highway can get backed up"): a car that moves over
        early keeps its speed and is on the highway to everybody else; every lane of a side road is a lane of the highway after it; and busy traffic flows through the join at the pace of the road.
    11. THE EXTRAS: snow falls on a snow road and nowhere else, a street racer comes on a road that says so; and a kind of road taken before pays more the next time (Jay, 23 December: "pushing the user to specialize").
     12. HOW EACH ROAD LOOKS: the ridge's forest, the truck route's depots, the express's barriers and the snow are there, none of it on a road, none tall enough to hide one.
     13. THE NAMES: each road's says what is on it, and the exit signs, the card and the list for any sign on the way all give the same one.
     14. LANES UNDER SNOW (sim/bare.js): on a snow road the lines are gone, each driver keeps a line of their own by their skill, who is in front is a matter of bodies, and nobody crashes for it.
     15. EXITS ALL THE WAY: 20 km and more, over the lap's seam, taking every road or none, and never over about 4 km without one.
     16. TRACKS IN THE SNOW: every wheel packs it and it fills again, packed snow holds better for you and the traffic, the tracks drawn are where the wheels went, and nobody runs into a car that stops hard.
     17. STEERING ON SNOW: the same thumb moves across a clear road, worn tracks and loose snow: the tracks hold like a road, and loose snow slides and tugs.
         And the drivetrains on it (joined 23 December): front-wheel drive still runs wide, the big V8's tail still steps out, all-wheel drive stays planted, and each can still be steered across with the throttle on.
     18. DEEP SNOW: the tracks hardly help there, the car slides farther still, it says so on the signs and pays more, and the traffic gets through.
     20. WIDE PAST THE EXITS (Jay, 26 December: "we should try to keep the main highway wide when possible"): at least four lanes go on past every exit and none of them closes; a road code keeps its exits; an old ghost is not drawn on a
         side road that has moved.
   Usage: node tools/verify-sideroads.mjs [sections, e.g. 2 3]
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/Game.jsx
import { readFileSync } from "node:fs";
import { layoutOf, CLASSIC, sectionsLoop, sideSigns, offLoop, uOf, LAP } from "../src/game/sections.js";
import { cardOf, cardRect, payOf, roadLooks, exitsAhead, buryLines, saysOf, EXTRAS } from "../src/game/sideroads.js";
import { newEndless, enTick, endlessMap, sideCard, bareOf, trackUnder } from "../src/game/endless.js";
import { packTape, unpackGhost } from "../src/game/runghost.js";
import { raceOff, newRaceState } from "../src/game/race.js";
import { loadMap } from "../src/map/load.js";
import { groundFor } from "../src/map/load.js";
import { graphOf, junctionsOf, poseOnGraph } from "../src/sim/graph.js";
import { DT, poseOf, strayOf } from "../src/sim/crossing.js";
import { placeOn, middleOf, bareHold } from "../src/sim/bare.js";
import { TRACKS, packedAt, packedUnder, oldLine, holdOf, darkOf, gaugeOf } from "../src/sim/tracks.js";
import { lateralOf } from "../src/sim/lanechange.js";
import { weatherOf } from "../src/game/conditions.js";
import { newSnowTracks, PIECES, DEEP_T } from "../src/game/three/snowtracks.js";
import { LANE } from "../src/map/format.js";
import { speedSlider } from "./lib/highway-drive.mjs";
import { CARS, DEFAULT_CAR, inputsOf } from "../src/game/cars.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";
import { lookRects, lookToggleRect, warnRect } from "../src/game/glance.js";
import { pauseRect } from "../src/game/pause.js";
import { yawRateFor, sliderFor } from "../src/sim/player.js";
import { driverPose } from "../src/sim/drive.js";
import { swimmer } from "./lib/endless-drive.mjs";
import { thumbOn } from "./lib/snow-thumb.mjs";
import { buildWorld } from "../src/game/three/world.js";
import * as THREE from "three";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);   // [instrument]
const PAY = { ridge: 2, trucks: 1.5, express: 1.5, wide: 1.5 }, EXTRA = { snow: 0.5, racers: 0.5, deep: 1, rain: 0.25, heavy: 0.5, fast: 0.5 }, AGAIN = 0.25, DRIVERS = { good: { pay: -0.25, skill: 0.8 }, bad: { pay: 0.5, skill: -0.8 } }, payFor = (s) => PAY[s.kind] + DRIVERS[s.drivers].pay + (EXTRA[s.extra] ?? 0) - (s.plow ? 0.25 : 0) + (s.trap ? 0.5 : 0), LANES = { ridge: 2, trucks: 3, express: 2, wide: 4 };   // [restated: sideroads.js KINDS, DRIVERS]
const EARLY = 1000, APART = [1900, 4000];   // m: how soon a run meets its first fork, and how far apart the points where roads leave are, all the way round [Jay, 23 December: "They should be recurring throughout the run, whether the user takes the ramp or not"; the coordinator's target, every 2 to 3 km and none over about 4]
const isSideRoad = (id) => /^lanes-1\d\d-/.test(String(id));
const roadUnder = (w, a) => { const L = w.course.at[a.k ?? 0]?.layout, p = L?.paths?.[a.route]; return p ? String(L.legs[a.s > p.clearAt ? p.to : p.from]?.road) : ""; };
const forkOf = (C, road) => { for (let k = 0; k < C.at.length; k++) for (const [route, p] of Object.entries(C.at[k].layout?.paths ?? {})) if (String(C.at[k].layout.legs[p.to]?.road) === road) return { k, route, p, L: C.at[k].layout }; return null; };
const tame = (es) => (es.hold != null ? 1 : (es.wx?.grip ?? 1) ** 1.6);   // the checks' own drivers steer more for less grip; on a road under snow the nose turns as on a dry one (endless.js snowSteer), and they go by the way the car goes
const alone = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => a.player) } });

if (on(1)) {
  console.log("1. THE LAPS");
  const lays = SEEDS.map((s) => layoutOf(s, { sides: true }));
  console.log(`     case arose: ${lays.length} seeds drawn`);
  check(lays.every((l) => l !== CLASSIC && l.sides?.length >= 7 && l.sides.length <= 9 && l.sides.filter((s) => s.exits).length === 6), "every seed draws a lap of its own, with six points where roads leave, seven to nine roads in all");
  const gaps = lays.map((l) => l.sides.filter((s) => s.exits).map((s) => s.fork)).map((f) => f.map((u, i) => (f[(i + 1) % f.length] - u + LAP) % LAP)), sorted = gaps.flat().sort((a, b) => a - b);
  check(gaps.every((g) => Math.abs(g.reduce((a, b) => a + b, 0) - LAP) < 1e-6) && sorted[0] >= APART[0] && sorted[sorted.length - 1] <= APART[1], `from each point to the next, round the whole lap and over its seam, is ${sorted[0]} to ${sorted[sorted.length - 1].toFixed(0)} m, ${sorted[sorted.length >> 1].toFixed(0)} as a rule`);
  const pairs = lays.flatMap((l) => l.sides.flatMap((s, i) => (s.exits === 2 ? [[s, l.sides[i + 1]]] : [])));
  console.log(`     case arose: ${pairs.length} pairs of exits, ${lays.filter((l) => l.sides.length > 8).length} laps with three`);
  check(lays.every((l) => l.sides[0].exits === 2) && pairs.every(([a, b]) => a.kind !== b.kind && b.fork - a.fork === 160 && a.join > b.join && !(a.extra && a.extra === b.extra)), "the first exits are a pair at one point, and the two of a pair differ in kind and in what else is there");
  const mixes = new Set(lays.flatMap((l) => l.sides.map((s) => `${s.kind} ${s.drivers} ${s.extra}`))), firsts = new Set(lays.map((l) => [l.sides[0].kind, l.sides[1].kind].sort().join()));
  check(mixes.size >= 12 && firsts.size === 3 && new Set(lays.map((l) => l.sides.length)).size > 1, `the roads vary: ${mixes.size} mixes, any two kinds at the first exits`);
  const first = lays.map((l) => l.sides[0].fork - l.startAt);
  check(Math.max(...first) <= EARLY, `the first fork is ${Math.min(...first)} to ${Math.max(...first)} m from the start`);
  check(new Set(lays.map((l) => JSON.stringify(l.sides.map((s) => s.ys)))).size >= 35, "and they swing differently from seed to seed");
  let bad = [], steep = 0, n = 0;
  for (const s of SEEDS.slice(0, 10)) {
    const L = loadMap(endlessMap(0.1, { sections: true, lay: layoutOf(s, { sides: true }) }));
    for (const w of L.warnings) if (!/snapped-join/.test(w.code)) bad.push(`${s}: ${w.message ?? w.code}`);
    for (const r of L.roads.filter((q) => isSideRoad(q.id))) for (let i = 1; i < r.pts.length; i++) { n++; if (Math.abs(r.pts[i].z - r.pts[i - 1].z) / Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y) > 0.09) steep++; }
  }
  console.log(`     case arose: ${n} steps of side road on 10 laps`);
  check(bad.length === 0, `each lap loads with nothing capped, dropped, slowed or crossing${bad.length ? `: ${bad.slice(0, 3).join("; ")}` : ""}`);
  check(steep === 0, `no side road is steeper than 9% (${steep} steps)`);
  check(JSON.stringify(layoutOf(7, { sides: true })) === JSON.stringify(layoutOf(7, { sides: true })) && layoutOf(7, { sides: true }).seed !== layoutOf(7).seed, "a lap with side roads is another road from the same seed, by name too (a ghost from before is not taken for one on it)");
}

if (on(2)) {
  console.log("2. BY LANE");
  let forks = 0, wrong = 0, conflicts = 0, straight = 0;
  for (const s of SEEDS.slice(0, 8)) {
    const g = graphOf(loadMap(endlessMap(0.1, { sections: true, lay: layoutOf(s, { sides: true }) })));
    for (let i = 0; i < layoutOf(s, { sides: true }).sides.length; i++) {
      const f = forkOf(g, `lanes-10${i}-0`);
      if (!f) { wrong++; continue; }
      forks++;
      conflicts += Object.keys(f.L.conflicts).length;
      for (const p of Object.values(f.L.paths)) { const from = f.L.legs[p.from], side = isSideRoad(f.L.legs[p.to].road), last = from.lane >= from.lanes - LANES[layoutOf(s, { sides: true }).sides[i].kind]; if (side !== last) wrong++; if (!side) straight++; }
    }
  }
  console.log(`     case arose: ${forks} forks, ${straight} paths straight on`);
  check(forks >= 24 && wrong === 0, "at every fork the right lanes, as many as the side road has, go to it and nowhere else, and every other lane goes on");
  check(conflicts === 0, `no two paths at a fork conflict (${conflicts})`);
}

/* a drive from the exit lane, alone on the road, at a steady speed */
function drive(seed, i, kmh) {
  const es0 = alone(newEndless(seed, { sections: true, vary: true, sides: true, pace: true, car: DEFAULT_CAR })), f = forkOf(es0.world.course, `lanes-10${i}-0`);
  let es = { ...es0, me: { ...es0.me, k: f.k, route: f.route, s: f.p.stopAt - 100, off: 0, v: kmh / 3.6, psi: 0 } };
  const pol = swimmer({ car: { ...CARS[DEFAULT_CAR], top: kmh / 3.6 }, aimOfTop: 1, follow: false }), log = { kind: es0.lay.sides[i].kind, drivers: es0.lay.sides[i].drivers, extra: es0.lay.sides[i].extra, trap: es0.lay.sides[i].trap, skill: [], jump: 0, on: null, off: null, pays: [], world: null };
  es = enTick(es, { steer: 0, slider: 0 });
  let wave = es.wave, side = false;
  for (let t = 0; t < 230 && !es.end && !log.off; t += DT) {
    const was = es;
    es = alone(enTick(es, pol(es)));
    const now = es.sec >= 100;
    if (now) log.skill.push(es.world.skill);
    log.jump = Math.max(log.jump, Math.abs(es.world.skill - was.world.skill));
    if (now && !side) { log.on = { wave: es.wave - wave, dist: es.dist }; wave = es.wave; log.world = null; }
    if (!now && side) log.off = { wave: es.wave - wave, dist: es.dist };
    if (es.paceNow?.factor > 0) (now ? log.pays : (log.plain ??= [])).push((es.score - was.score) / ((es.dist - was.dist) * es.paceNow.factor * es.chain.mult));
    side = now;
  }
  return { ...log, end: es.end?.why ?? null, es };
}
if (on(3) || on(4)) {
  console.log("3. AT SPEED, and 4. THE RUN GOES ON");
  const runs = [];
  const pickOf = (kind, drivers) => { for (const s of SEEDS) { const i = layoutOf(s, { sides: true }).sides.findIndex((q) => q.kind === kind && q.drivers === drivers); if (i >= 0) return [s, i]; } };   // found, not named, so a change to the draw cannot leave one out
  for (const [seed, i] of [pickOf("trucks", "bad"), pickOf("express", "good"), pickOf("ridge", "bad")]) for (const kmh of [120, layoutOf(seed, { sides: true }).sides[i].extra === "deep" ? 100 : layoutOf(seed, { sides: true }).sides[i].extra === "snow" ? 140 : 160]) runs.push({ seed, i, kmh, ...drive(seed, i, kmh) });
  for (const r of runs) console.log(`     seed ${r.seed}, ${r.kind} at ${r.kmh} km/h: on at ${r.on?.dist.toFixed(0)} m, off at ${r.off?.dist.toFixed(0)} m${r.end ? `, ended: ${r.end}` : ""}`);
  check(new Set(runs.map((r) => r.kind)).size === 3 && runs.every((r) => r.on && r.off && !r.end), "every car in the exit lane drives the side road and comes back on to the loop");
  /* the old exit, on the classic lap */
  const e0 = alone(newEndless(1, { sections: true, car: DEFAULT_CAR })), f = forkOf(e0.world.course, "off-0");
  let e = { ...e0, me: { ...e0.me, k: f.k, route: f.route, s: f.p.stopAt - 60, off: 0, v: 120 / 3.6, psi: 0, signal: "right" } };
  for (let t = 0; t < 15 && !e.end; t += DT) e = enTick(e, { steer: 0, slider: 0.3, signal: "right" });
  check(e.end?.why === "road", `the old exit at 120 km/h ends the run (${e.end?.why ?? "it does not"})`);
  check(runs.every((r) => r.on.wave === 1 && r.off.wave === 1), "the wave goes up by one on to the side road and by one off it");
  console.log(`     case arose: drivers ${[...new Set(runs.map((r) => r.drivers))].join(" and ")}`);
  check(new Set(runs.map((r) => r.drivers)).size === 2 && runs.every((r) => r.skill[r.skill.length - 1] === DRIVERS[r.drivers].skill) && runs.every((r) => r.jump <= 0.05 + 1e-9), "each road has its drivers' skill, and the dial gets there in steps of 0.05 or less, so no car in view twitches");
  const bad = runs.filter((r) => !r.pays.length || r.pays.some((p) => Math.abs(p - payFor(r)) > 1e-6) || !r.plain?.length || r.plain.some((p) => Math.abs(p - 1) > 1e-6));
  check(bad.length === 0, `a metre scores its road's and its drivers' pay there (${runs.filter((r) => r.kmh === 120).map((r) => `${r.kind}, ${r.drivers} drivers${r.extra ? `, ${r.extra}` : ""} ×${r.pays[0]?.toFixed(2)}`).join(", ")}) and 1 on the loop`);
}

if (on(5)) {
  console.log("5. THE TRAFFIC");
  let near = [], seenOn = {}, trucks = {}, ticks = 0, leaving = 0;
  const drawn = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))).filter((q) => !q.extra), four = [...drawn.filter((q) => q.kind === "ridge").slice(0, 4), ...drawn.filter((q) => q.kind === "trucks").slice(0, 4)].map((q) => [q.sd, q.i]);
  for (const [seed, i] of four) {
    let es = newEndless(seed, { sections: true, vary: true, sides: true, wave: 6, car: DEFAULT_CAR });
    const kind = es.lay.sides[i].kind, f = forkOf(es.world.course, `lanes-10${i}-0`), seen = new Set();
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: Math.max(20, f.p.stopAt - 400), off: 0, v: 28, psi: 0 } };
    const pol = swimmer();
    for (let t = 0; t < 45 && !es.end; t += DT) {
      es = enTick(es, pol(es)); ticks++;
      for (const c of es.world.crashes ?? []) { const id = `${c.a}|${c.b}`; if (seen.has(id) || /player/.test(id)) continue; seen.add(id); const a = es.world.actors.find((x) => x.id === c.a); near.push(`seed ${seed} ${t.toFixed(0)} s on ${a ? roadUnder(es.world, a) : "?"}`); }
      if (es.sec >= 100 && Math.round(t * 20) % 20 === 0) { const xs = es.world.actors.filter((a) => !a.player && String(roadUnder(es.world, a)).startsWith(`lanes-10${i}-`)); /* on this road, not on the other of a pair beside it */ (seenOn[kind] ??= []).push(xs.length); (trucks[kind] ??= []).push(xs.filter((a) => a.kind === "truck").length / Math.max(1, xs.length)); }
      if (t < 10) leaving = Math.max(leaving, es.world.actors.filter((a) => !a.player && isSideRoad(roadUnder(es.world, a))).length);
    }
  }
  const mean = (v) => (v?.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  console.log(`     case arose: ${ticks} ticks through ${four.length} forks at wave 6`);
  check(near.length === 0, `no traffic car crashes${near.length ? `: ${near.join("; ")}` : ""}`);
  check(mean(seenOn.ridge) >= 12 && mean(seenOn.trucks) >= 15, `both roads are busy (${mean(seenOn.ridge).toFixed(0)} cars on the ridge, ${mean(seenOn.trucks).toFixed(0)} on the truck route)`);
  /* REVISED 23 December (the highway's own right lanes lead off): trucks keep right, so any side road now gets the trucks that were in those lanes, and it was twice the ridge's share; the truck route still has half again as many, and more than a quarter (four forks of each since, for with two the share swung from 25% to 46% [M]; 0.4 until the roads came closer: more of what is on a short one came with it from the highway) */
  check(mean(trucks.trucks) > 1.5 * mean(trucks.ridge) && mean(trucks.trucks) > 0.3, `the truck route has the trucks (${(100 * mean(trucks.trucks)).toFixed(0)}% against ${(100 * mean(trucks.ridge)).toFixed(0)}%)`);
}

if (on(6)) {
  console.log("6. THE CARD");
  const lay = layoutOf(1, { sides: true }), at = (d, o = {}) => cardOf({ lay, sec: 0, u: lay.sides[0].fork - d, lap: LAP, ...o });
  check(at(15 * 130 / 3.6) && !at(1500) && !at(-200), "it shows 15 s before the fork at 130 km/h, and neither far before it nor after");
  const c = at(500), one = cardOf({ lay, sec: 0, u: lay.sides[2].fork - 500, lap: LAP });
  console.log(`     case arose: ${c.head} / ${c.rows.map((r) => `${r.name} ×${r.pay} (${r.say})`).join(" / ")}`);
  check(c.rows.length === 2 && c.head === `RIGHT ${LANES[lay.sides[0].kind] + LANES[lay.sides[1].kind]} LANES EXIT IN 500 m` && c.rows[0].name === `L: ${lay.sides[1].name.toUpperCase()}` && c.rows[1].name === `R: ${lay.sides[0].name.toUpperCase()}` && c.rows[0].pay === payFor(lay.sides[1]) && c.rows[1].pay === payFor(lay.sides[0]) && c.rows[1].say.includes(`${lay.sides[0].drivers} drivers`), "at a pair it gives both roads, the left lane's first, each with its pay and its drivers");
  check(at(500, { lane: 0 }).rows[1].lit && !at(500, { lane: 0 }).rows[0].lit && one.rows.length === 1 && one.head === `RIGHT ${LANES[lay.sides[2].kind]} LANES EXIT IN 500 m`, "the road whose lane you are in lights, and a single exit has one line");
  check(at(-60).head === `RIGHT ${LANES[lay.sides[1].kind]} LANES EXIT IN 100 m` && at(-60).rows[0].name === lay.sides[1].name.toUpperCase() && at(500, { taken: { [lay.sides[0].kind]: 2 } }).rows[1].pay === payFor(lay.sides[0]) + 2 * AGAIN, "past the first of a pair the other is still offered, and the pay counts the times its kind was taken before");
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let over = [], n = 0;
  for (const [a, b] of [[360, 640], [360, 780], [412, 915], [430, 932], [768, 1024], [850, 295], [667, 320]]) for (const size of a > b ? [{ w: a, h: b }] : [{ w: a, h: b }, { w: b, h: a }]) {
    const r = cardRect(size, 2), mid = size.w / 2;
    const things = { signals: signalRects(size), horn: hornRect(size), looks: lookRects(size), toggle: lookToggleRect(), pause: pauseRect(size), warn: warnRect(size, 0), slider: { x: size.w - 64, y: 84, w: 64, h: size.h - 84 }, score: { x: mid - 75, y: 74, w: 150, h: 44 }, lines: { x: mid - 115, y: 118, w: 230, h: 90 } };   // the score's panel and the pace's and rival's lines under it, to 206 px
    /* REVISED 23 December 2026 (joined with the sideways layout and the mirror): sideways the score's block is at the left, 12 to 260 px across and down to 158 (its wave sign and the chain's word), the speed over it, the other lines at the
       right, and the road's middle, 180 px, is kept clear under the mirror [restated: layout.js hudSides, SCORE_REACH; verify-mirror section 1] */
    if (size.w > size.h) { delete things.lines; things.score = { x: 12, y: 53, w: 248, h: 105 }; things.lines = { x: size.w - 76 - 230, y: 58, w: 230, h: 76 }; things.road = { x: mid - 90, y: 0, w: 180, h: size.h }; }
    for (const [name, q] of Object.entries(things).flatMap(([k2, v]) => (Array.isArray(v) ? v.map((x) => [k2, x]) : [[k2, v]]))) { n++; if (hit(r, q)) over.push(`${name} at ${size.w} by ${size.h}`); }
    if (cardRect(size).h > r.h || cardRect(size).x !== r.x) over.push("one line's card is not inside two lines'");
    if (r.x < 0 || r.x + r.w > size.w || r.y + r.h > size.h) over.push(`the screen's edge at ${size.w} by ${size.h}`);
  }
  console.log(`     case arose: ${n} places compared`);
  check(over.length === 0, `it covers no button or readout${over.length ? `: ${over.join("; ")}` : ""}`);
  const es = newEndless(1, { sections: true, vary: true, sides: true, car: DEFAULT_CAR }), f = forkOf(es.world.course, "lanes-100-0");
  const here = { ...es, me: { ...es.me, k: f.k, route: f.route, s: f.p.stopAt - 200, off: 0 } }, left = Object.entries(f.L.paths).find(([, p]) => f.L.legs[p.from].lane === 0)[0];
  check(sideCard(here)?.rows[1].lit === true && sideCard({ ...here, me: { ...here.me, route: left } })?.lit === false, "in a run, it knows the exit lane from the others");
}

if (on(7)) {
  console.log("7. THE RACE AND THE GHOST");
  const world = { actors: [{ id: 5, race: { name: "Victor" } }, { id: 6 }] }, rs = { ...newRaceState(), now: { id: 5, name: "Victor", phase: "on" }, show: { kind: "appear", name: "Victor", t: 0 } }, off = raceOff(rs, world, 4);
  check(off.rs.now === null && off.rs.next === 5 && off.rs.log.length === 0 && off.rs.show === null && off.world.actors[0].race.done, "a race on is called off with no result, and the next is a wave later");
  const es = newEndless(1, { sections: true, vary: true, sides: true, race: true, car: DEFAULT_CAR }), f = forkOf(es.world.course, "lanes-100-0");
  let e = { ...alone(es), me: { ...es.me, k: f.k, route: f.route, s: f.p.stopAt - 20, off: 0, v: 33, psi: 0 } }, was = null;
  const ahead = Object.entries(f.L.paths).find(([, p]) => f.L.legs[p.from].lane === 0);   // the challenger, in the far lane 60 m behind, going straight on
  const rival = { ...es.world.actors.find((a) => !a.player && a.kind !== "truck"), k: f.k, route: ahead[0], s: f.p.stopAt - 80, v: 30, race: { name: "Victor", top: 40 }, hot: { v: 30, made: 0 } };
  e = { ...e, race: { ...e.race, now: { id: rival.id, name: "Victor", phase: "on", at: 0, me0: 0, them: 0 } }, world: { ...e.world, actors: [...e.world.actors, rival] } };
  for (let t = 0; t < 4 && e.sec < 100 && !e.end; t += DT) { was = e; e = enTick(e, { steer: 0, slider: 0.3 }); }
  console.log(`     case arose: the player drove on to section ${e.sec} with a race ${was?.race?.now ? "on" : "off"}`);
  check(e.sec === 100 && was?.race?.now && e.race.now === null && e.race.log.length === 0 && (e.score - was.score) < 100, "in a run too: no win is paid for leaving");
  /* REVISED 26 December 2026: 12 m, was 10: the middle of a nine-lane road is (9 - 3) / 2 lanes, 10.8 m, right of the loop's line (section 20) */
  const m = sectionsLoop(layoutOf(1, { sides: true })), mid = (id) => { const p = m.roads.find((r) => r.id === id).points; return p[Math.floor(p.length / 2)]; };
  check(offLoop(mid("lanes-100-0").x, mid("lanes-100-0").y) > 100 && offLoop(mid("lanes-0-1").x, mid("lanes-0-1").y) < 12, "a place on a side road is far off the loop, a place on the loop is not");
  check(/offLoop\(gRaw\.x, gRaw\.y, bestLay\) > GHOST_OFF \? null/.test(readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8")), "and a ghost from another road is not drawn there");
}

if (on(8)) {
  console.log("8. WITHOUT `sides`, THE GAME, THE SIGNS");
  const plain = newEndless(3, { car: DEFAULT_CAR, sections: true, vary: true });
  check(plain.lay === layoutOf(3) && !plain.lay.sides && plain.lay.interchanges.length === 1 && sideCard(plain) === null && sideSigns(plain.lay).length === 0, "a run that does not ask for them is on the lap it was");
  const game = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), calls = game.match(/newEndless\(endSeed, \{[^}]*\}\)/g) ?? [];
  console.log(`     case arose: ${calls.length} Endless starts in the game`);
  check(calls.length === 3 && calls.every((c) => /sides: true/.test(c)), "every Endless start in the game asks for side roads");
  const lay = layoutOf(2, { sides: true }), signs = sideSigns(lay), L = loadMap(sectionsLoop(lay)), near = L.roads.filter((r) => /^lanes-0-/.test(r.id));
  const w = buildWorld({ roads: near.map((road) => ({ road })), junctions: [], sideSigns: signs });
  let boards = 0, clear = Infinity; w.group.traverse((o) => { if (o.userData?.kind === "big-sign") { boards++; clear = Math.min(clear, o.position.y - 2.25); } });
  /* 1000 m before, 450 m before and at the fork; the first of them only where that is past the last road's join, for before it the right lanes are not the exit's yet */
  const room = (s, k) => { const f = lay.sides[s.exits ? k : k - 1].fork; return Math.min(...lay.sides.map((q) => (f - q.join + LAP) % LAP)) > 1060; }, due = lay.sides.reduce((n, s, k) => n + (room(s, k) ? 3 : 2), 0);
  check(signs.length === due && due > 2 * lay.sides.length && due < 3 * lay.sides.length && boards === signs.length && w.bigSigns === boards, `two or three big signs for each side road (${boards} built), none beside the road before`);
}

if (on(9)) {
  console.log("9. THE CLIMBS");
  /* REVISED 23 December 2026 (two exits at one point): a pair's roads are shorter and keep the loop's height until they are clear of it (sideroads.js followOf), so level and steep are counted over the climbs of their own;
     and a road that swings away while it still follows the loop bends down a little tighter than the loop does (4165 m against 4800), so the bound is no longer a share of the loop's own but what a driver can feel: 4000 m, a twentieth of g at 160 km/h; was 4300. */
  const steepOf = { ridge: [], trucks: [], express: [] }, levels = [], tight = []; let plain = 0, worstEnd = 0;
  let off = 0, offAt = "", step = 0, stepAt = "", n = 0, sag = 0;
  for (const s of SEEDS.slice(0, 12)) {
    const lay = layoutOf(s, { sides: true }), raw = endlessMap(0.1, { sections: true, lay }), L = loadMap(raw);   // raw: the roads as drawn, before the loader cuts their ends back at a join, each carried on 8 m past its end, where the next begins a lane to one side
    lay.sides.forEach((side, i) => {
      const g = [];
      for (const r of L.roads.filter((q) => String(q.id).startsWith(`lanes-10${i}-`))) {
        const P = r.pts, own = [];
        for (let k = 3; k < P.length; k++) own.push({ g: (P[k].z - P[k - 3].z) / (r.at[k] - r.at[k - 3]), at: r.at[k] });
        for (let k = 6; k < own.length; k++) { const c = (own[k - 6].g - own[k].g) / (own[k].at - own[k - 6].at); if (c > 0) tight.push(1 / c); }   // a brow's radius, over about 24 m
        g.push(...own.filter((q) => q.at > side.follow[0] && q.at < side.length - side.follow[1]));
        for (let k = 3; k < P.length; k++) worstEnd = Math.max(worstEnd, Math.abs(own[k - 3].g));
      }
      if (!side.climbs) { plain++; return; }   // a short one keeps the highway's height, level where that is
      steepOf[side.kind].push(g.filter((q) => Math.abs(q.g) > 0.05).length / g.length); levels.push(g.filter((q) => Math.abs(q.g) < 0.005).length / g.length);
    });
    const g = graphOf(L), near = (x, y, ids) => { let best = Infinity, z = 0; for (const r of raw.roads) if (ids.includes(String(r.id))) for (let k = 1; k < r.points.length; k++) { const a = r.points[k - 1], b = r.points[k]; if (Math.abs(a.x - x) > 40 || Math.abs(a.y - y) > 40) continue; const dx = b.x - a.x, dy = b.y - a.y, q = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), first = k === 1, last = k === r.points.length - 1; if ((first && q < -2) || (last && q > 3)) continue; const f = Math.max(first ? -2 : 0, Math.min(last ? 3 : 1, q)), d = Math.hypot(a.x + dx * f - x, a.y + dy * f - y); if (d < best) { best = d; z = a.z + (b.z - a.z) * f; } } return z; };
    if (s <= 4) for (const spot of g.at) for (const [id, p] of Object.entries(spot.layout?.paths ?? {})) {
      if (!isSideRoad(String(spot.layout.legs[p.to].road)) && !isSideRoad(String(spot.layout.legs[p.from].road))) continue;
      const ids = [p.from, p.to].map((q) => String(spot.layout.legs[q].road));   // its own two roads: at a pair's second fork the other side road is nearer than the highway's middle
      for (let k = 1; k < p.pts.length; k++) {
        const a = p.pts[k - 1], b = p.pts[k], d = p.at[k] - p.at[k - 1], q = Math.abs(b.z - a.z) - 0.09 * d; n++;
        if (q > step) { step = q; stepAt = `seed ${s}, ${id}`; }
        const e = Math.abs((a.z + b.z) / 2 - near((a.x + b.x) / 2, (a.y + b.y) / 2, ids)); if (e > off) { off = e; offAt = `seed ${s}, ${id} at ${p.at[k].toFixed(0)} m`; }
      }
    }
  }
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  check(Math.max(...levels) <= 0.22, `those with hills of their own are hardly ever level (REVISED 23 December, shorter roads: a brow is level for about 50 m, which was 12% of a long one's and is more of a short one's; at most ${(100 * Math.max(...levels)).toFixed(0)}% of a side road is)`);
  console.log(`     case arose: ${levels.length} side roads with hills of their own, ${plain} too short for them, which keep the highway's`);
  check(levels.length > 3 && plain > 3 && worstEnd <= 0.09, `and none is steeper than the highway may be (${(100 * worstEnd).toFixed(1)}%)`);   // REVISED 23 December (shorter side roads): the ridge was held to be steeper than the truck route, but a road of 1.5 km has no room for hills of its own under the sight rule's crests
  console.log(`     case arose: ${tight.length} places the road bends down`);
  /* REVISED 23 December (4000 before): the shorter roads leave the loop at more of an angle, so more of the slope across them is along them; still four fifths of the loop's own */
  check(Math.min(...tight) >= 3900, `no brow is tighter than the loop's own, but for a little where a side road follows the loop's at an angle (${Math.min(...tight).toFixed(0)} m radius against 4800)`);
  console.log(`     case arose: ${n} pieces of path on and off side roads`);
  check(n > 1000 && step <= 0.06, `no path steps (at most ${(100 * step).toFixed(1)} cm past an even grade${stepAt ? `, ${stepAt}` : ""})`);
  check(off <= 0.05, `every path is at its road's height (furthest ${(100 * off).toFixed(1)} cm, ${offAt})`);
  for (const s of [1, 2, 6, 7]) {
    const L = loadMap(endlessMap(0.1, { sections: true, lay: layoutOf(s, { sides: true }) })), W = buildWorld({ loaded: L, ground: groundFor(L, { cell: 20 }), roads: L.roads.map((road) => ({ road, cars: [] })), junctions: junctionsOf(graphOf(L)), sidewalks: [], stops: [], props: [] });
    const ground = W.group.children.find((o) => o.userData?.kind === "ground"), pos = ground.geometry.attributes.position, G = ground.geometry.parameters, nx = G.widthSegments + 1, cw = G.width / G.widthSegments, cd = G.height / G.heightSegments, ox = ground.position.x - G.width / 2, oy = ground.position.z - G.height / 2;
    const drawn = (x, y) => { const u = (x - ox) / cw, v = (y - oy) / cd, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, q = (a, b) => pos.getY(b * nx + a), a = q(i, j), b = q(i + 1, j), c = q(i, j + 1), d = q(i + 1, j + 1); return fx + fy <= 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy); };
    let worst = Infinity, at = "", m = 0;
    for (const r of L.roads) for (let i = 0; i + 1 < r.pts.length; i++) for (const e of [r.left, r.pts, r.right]) { const gap = r.pts[i].z - drawn(e[i].x, e[i].y); m++; if (gap < worst) { worst = gap; at = `${r.id} at ${r.at[i].toFixed(0)} m`; } }
    console.log(`     case arose: seed ${s}, ${m} points on the roads and their edges`);
    check(worst >= 0.3, `seed ${s}: the land never shows through a road (closest ${worst.toFixed(2)} m under, ${at})`);
  }
}

/* a drive along side road i's left lane that moves one lane left, on to the highway, `d` m from the line at the join: the slowest it gets, as a share of its speed when it began to move, and the road it is on 6 s later */
function moveOver(seed, i, d, beside = true) {
  let es = alone(newEndless(seed, { sections: true, vary: true, sides: true, car: DEFAULT_CAR }));
  const C = es.world.course; let f = null;
  C.at.forEach((x, k) => { for (const [r, p] of Object.entries(x.layout?.paths ?? {})) { const a = x.layout.legs[p.from], b = x.layout.legs[p.to]; if (String(a?.road).startsWith(`lanes-10${i}-`) && !isSideRoad(String(b?.road)) && a.lane === 0) f = { k, r, p }; } });
  es = { ...es, me: { ...es.me, k: f.k, route: f.r, s: f.p.stopAt + Math.min(d, 0) - 60, off: 0, v: 32, psi: 0 }, world: { ...es.world, beside } };
  const from = 60 + Math.max(0, d), d0 = es.dist, edge = (es.world.course.at[f.k].layout.legs[f.p.to].lane - 1.5) * 3.6 - 0.3; let o = null, slow = 1, unseen = 0, over = 0;   // edge: the highway's right lane's right edge, m right of the loop's line, 0.3 m in
  for (let t = 0; t < 14 && !es.end && !(o && t - o.t > 6); t += DT) {
    const q = driverPose(es.me, C), h = (q.heading * Math.PI) / 180, v = Math.max(5, es.me.v), wm = Math.max(0.02, yawRateFor(1, v)); let steer;
    if (!o && es.dist - d0 >= from) o = { t, x: q.x, y: q.y, h: Math.round(h / Math.PI) * Math.PI, v: es.me.v };
    if (!o) { const h0 = poseOnGraph(C, es.me.k, es.me.route, es.me.s).rot ?? 0, h1 = poseOnGraph(C, es.me.k, es.me.route, es.me.s + 15).rot ?? h0; steer = ((((h1 - h0 + 540) % 360) - 180) * Math.PI / 180 / 15 * v) / wm - ((es.me.off ?? 0) * 0.49) / (wm * v) - ((es.me.psi ?? 0) * 1.26) / wm; }
    else { const u = Math.min(1, (t - o.t) / 2.2), lat = -(q.x - o.x) * Math.sin(o.h) + (q.y - o.y) * Math.cos(o.h), dh = Math.atan2(Math.sin(h - o.h), Math.cos(h - o.h)); steer = (-(lat + 3.8 * u * u * (3 - 2 * u)) * 0.49) / (wm * v) - (dh * 1.26) / wm; }
    es = enTick({ ...es, world: { ...es.world, beside } }, { steer: Math.max(-1, Math.min(1, steer)), slider: 0.55 });
    es = alone(es);
    if (o) { slow = Math.min(slow, es.me.v / o.v); const at = driverPose(es.me, C); if (offLoop(at.x, at.y) < edge) { over++; if (isSideRoad(roadUnder(es.world, es.me))) unseen += DT; } }
  }
  return { slow, end: es.end?.why ?? null, on: roadUnder(es.world, es.me), unseen, over };
}
if (on(10)) {
  console.log("10. BACK ON TO THE HIGHWAY");
  const AT = [-100, -80, -60, -30, 0, 30, 80, 150], runs = [];
  for (const [seed, i] of [[1, 0], [1, 1], [1, 2], [4, 0], [7, 3]]) for (const d of AT) runs.push({ seed, i, d, ...moveOver(seed, i, d) });
  const early = runs.filter((r) => r.d <= -60), was = early.map((r) => moveOver(r.seed, r.i, r.d, false));
  console.log(`     case arose: ${runs.length} drives that move over, ${early.length} of them 60 m or more before the join; held to the road they left, as in the first build, ${was.filter((r) => r.slow < 0.6).length} of those ${early.length} are stopped short`);
  check(was.some((r) => r.slow < 0.6), "moving over early did stop a car");
  const bad = runs.filter((r) => r.end || r.slow < 0.97 || isSideRoad(r.on));
  check(bad.length === 0, `now none slows or ends, and each is on the highway (slowest keeps ${(100 * Math.min(...runs.map((r) => r.slow))).toFixed(0)}% of its speed)${bad.length ? `: ${bad.slice(0, 3).map((r) => `seed ${r.seed} side ${r.i} at ${r.d} m ${r.end ?? r.slow.toFixed(2)}`).join("; ")}` : ""}`);
  console.log(`     case arose: ${early.reduce((n, r) => n + r.over, 0)} ticks over the line before or in the join`);
  check(early.reduce((n, r) => n + r.over, 0) > 500 && early.every((r) => r.unseen <= 0.3), `and over the line it is on the highway to the other drivers, not only from the join on (at most ${Math.max(...early.map((r) => r.unseen)).toFixed(1)} s late)`);
  let joins = 0, wrong = 0, hits = 0;
  for (const s of SEEDS.slice(0, 8)) {
    const g = graphOf(loadMap(endlessMap(0.1, { sections: true, lay: layoutOf(s, { sides: true }) })));
    for (const x of g.at) { const P = Object.values(x.layout?.paths ?? {}), L = x.layout?.legs ?? {}, mine = P.filter((p) => isSideRoad(String(L[p.from]?.road)) && !isSideRoad(String(L[p.to]?.road))); if (!mine.length) continue; joins++; hits += Object.keys(x.layout.conflicts).length; const lands = P.map((p) => p.to), n = L[mine[0].to].lanes; if (mine.length !== L[mine[0].from].lanes || new Set(lands).size !== lands.length || lands.length !== n) wrong++; }
  }
  console.log(`     case arose: ${joins} joins`);
  check(joins >= 24 && wrong === 0 && hits === 0, "at each, every lane of both roads goes on into a lane of its own, all the highway's lanes are fed, and no two paths conflict");
  /* two ridges, an express and a truck route with their lanes in sight, and one under snow, whose drivers go slower all along it (sim/bare.js paceOf): there the traffic is held to its own pace earlier on the road */
  let snowSeen = false; const flow = [], every = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))), pick = (n, t) => every.filter(t).slice(0, n).map((q) => [q.sd, q.i, q.extra === "snow"]);
  for (const [seed, i, snow] of [...pick(2, (q) => q.kind === "ridge" && !q.extra), ...pick(1, (q) => q.kind === "express" && !q.extra), ...pick(1, (q) => q.kind === "trucks" && !q.extra), ...pick(5, (q) => q.kind === "ridge" && q.extra === "snow" && q.i > 0)]) {
    if (snow && snowSeen) continue;
    const pace = [[], []];
    let es = newEndless(seed, { sections: true, vary: true, sides: true, wave: 6, car: DEFAULT_CAR }); const kind = es.lay.sides[i].kind, f = forkOf(es.world.course, `lanes-10${i}-0`), pol = swimmer(), post = { ridge: 80, trucks: 100, express: 120 }[kind], len = es.lay.sides[i].length;
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: 20, off: 0, v: 28, psi: 0 } };
    /* REVISED 26 December 2026: once it is back on the highway, by the highway's limit. It was the express road's 120 all the way, so an ordinary 88 km/h among the highway's traffic counted as slow: up to 100% of the time after the join on the narrower
       highway too [M, tools/verify-sideroads.mjs's own drive over 8 express roads, both ways], and never before it on either */
    const HIGHWAY_KMH = 100;
    let slow = 0, n = 0, at0 = null, off = null;
    for (let t = 0; t < 190 && !es.end && !(off != null && t - off > 15); t += DT) { es = enTick(es, pol(es)); if (es.sec >= 100 && at0 == null) at0 = es.dist; if (es.sec < 100 && at0 != null && off == null) off = t; if (at0 != null && es.dist - at0 > len - 1000) { n++; if (es.me.v * 3.6 < 0.75 * (off == null ? post : HIGHWAY_KMH)) slow++; }
      if (snow && es.sec >= 100 && at0 != null && es.dist - at0 > 300 && Math.round(t * 20) % 20 === 0) for (const a of es.world.actors) if (!a.player && !a.crash && String(roadUnder(es.world, a)).startsWith(`lanes-10${i}-`) && Math.abs(a.s - es.me.s) < 200) pace[es.dist - at0 > len - 1000 ? 1 : 0].push(a.v); }
    if (snow && off == null) continue;   // it swam past its exit, or crashed before the join: the next one
    if (snow) { snowSeen = true; const m = (v) => v.reduce((x, y) => x + y, 0) / (v.length || 1); console.log(`     case arose: on the snow, ${pace[0].length} and ${pace[1].length} looks at the traffic, ${(m(pace[0]) * 3.6).toFixed(0)} km/h and then ${(m(pace[1]) * 3.6).toFixed(0)} in the last kilometre`); check(pace[0].length > 50 && pace[1].length > 50 && m(pace[1]) > 0.85 * m(pace[0]), "on a snow road the traffic keeps its pace to the join"); continue; }
    flow.push({ seed, kind, n, slow: slow / (n || 1), end: es.end?.why ?? null });
  }
  check(snowSeen, "a snow road was driven");
  console.log(`     case arose: ${flow.map((r) => `${r.kind} ${(r.n * DT).toFixed(0)} s, ${(100 * r.slow).toFixed(0)}% of it slow${r.end ? ` (${r.end})` : ""}`).join("; ")}`);
  check(flow.filter((r) => r.n * DT > 25).length >= 2 && flow.every((r) => r.slow <= 0.15), "through the last kilometre and the join at wave 6, a driver is hardly ever under three quarters of the limit");
}

if (on(11)) {
  console.log("11. THE EXTRAS, AND TAKING A KIND AGAIN");
  const lays = SEEDS.map((s) => [s, layoutOf(s, { sides: true })]), find = (t) => { for (const [s, l] of lays) { const i = l.sides.findIndex(t); if (i >= 0) return [s, i]; } return null; };
  const enter = (seed, i, o = {}) => { const es = newEndless(seed, { sections: true, vary: true, sides: true, car: DEFAULT_CAR, race: true, cond: { time: "day", season: "summer", weather: "clear" }, ...o }), f = forkOf(es.world.course, `lanes-10${i}-0`); return { ...es, me: { ...es.me, k: f.k, route: f.route, s: f.p.stopAt - 60, off: 0, v: 28, psi: 0 } }; };
  /* snow: the driver of these checks steers by how far off its line it is and knows no snow, so here it steers as much more as the grip is less, as a person does; without that it runs wide in the bends of the split */
  { const [seed, i] = find((s) => s.extra === "snow" && s.kind !== "ridge"); let es = enter(seed, i), pol = swimmer(), inAt = null, outAt = null, back = false, wx = [], after = [], before = null, first = null;
    for (let t = 0; t < 240 && !es.end; t += DT) { const q = pol(es); es = enTick(alone(es), { ...q, steer: Math.max(-1, Math.min(1, q.steer / tame(es))) }); const side = es.sec >= 100; if (!side && inAt == null) before = es.wx?.grip ?? 1; if (side && inAt == null) { inAt = t; first = es.wx?.grip ?? 1; } if (side && outAt != null) { outAt = null; back = true; }   /* over the line by the join and back again, as it may */ if (inAt != null && side && t - inAt > 6  && !back) wx.push(es.wx.grip); if (inAt != null && !side) { outAt ??= t; if (t - outAt > 7) { after.push(es.wx.grip); if (after.length > 20) break; } } }
    console.log(`     case arose: seed ${seed}, ${wx.length} ticks on a snow road, ${after.length} after it`);
    check(wx.length > 400 && before === 1 && first > 0.95 && wx.every((g) => Math.abs(g - 0.6) < 1e-9) && after.length > 0 && after.every((g) => g === 1), "it snows on a snow road only: the grip goes from 1 to 0.6 over a few seconds, and is back after it"); }
  /* a street racer */
  { const [seed, i] = find((s) => s.extra === "racers"), [seed0, i0] = find((s) => !s.extra && s.kind !== "ridge"), run = (sd, k) => { let es = enter(sd, k, { wave: 2 }), pol = swimmer(), came = null; for (let t = 0; t < 45 && !es.end; t += DT) { es = enTick(es, pol(es)); if (es.sec >= 100 && es.race?.now) { came = t; break; } } return came; };
    const a = run(seed, i), b = run(seed0, i0);
    console.log(`     case arose: with a racer on the sign ${a == null ? "none came" : `one came ${a.toFixed(0)} s in`}; without, at wave 2, ${b == null ? "none" : "one"}`);
    check(a != null && b == null, "a street racer comes for you where the sign says so, even before the waves that bring them"); }
  /* a driver who changes nothing stays on the highway */
  { const ends = SEEDS.slice(0, 6).map((sd) => { let es = newEndless(sd, { sections: true, vary: true, sides: true, car: DEFAULT_CAR }), pol = swimmer({ follow: false }), side = false, past = false; for (let t = 0; t < 90 && !es.end && !past; t += DT) { es = enTick(alone(es), pol(es)); side ||= es.sec >= 100; past = es.sec === es.lay.sections.findIndex((q) => q.fork === 1); } return { side, past }; });
    console.log(`     case arose: ${ends.filter((e) => e.past).length} of ${ends.length} drives got past the first exits`);
    check(ends.every((e) => e.past && !e.side), "a run starts in a lane that stays on the highway, so whoever changes nothing is still on it past the first exits"); }
  /* how far on the first exits are from where the run's first frame stands, not from the road it is set down on: that road was 890 m long once, and the first exits came 230 m into a run (23 December) */
  { const far = SEEDS.map((sd) => { const es = newEndless(sd, { sections: true, vary: true, sides: true, pace: true, car: DEFAULT_CAR }), p = driverPose(es.me, es.world.course), u = uOf(p.x, p.y); return Math.min(...es.lay.sides.map((s) => s.fork - u).filter((d) => d > 0)); });
    check(Math.min(...far) > 450 && Math.max(...far) < 1000, `the first exits come ${Math.min(...far).toFixed(0)} to ${Math.max(...far).toFixed(0)} m into a run`); }
  /* again */
  { const [sd, si] = find((s, i) => i === 1 && s.kind === "express"); let es = { ...alone(enter(sd, 1)), taken: null }; const l = es.lay, kind = l.sides[1].kind, seen = [];
    const pol = swimmer({ follow: false }); let on1 = false;
    for (let t = 0; t < 180 && !es.end && !(on1 && es.sec < 100); t += DT) { es = enTick(alone(es), pol(es)); if (es.sec >= 100 && !on1) { on1 = true; seen.push(es.taken?.[kind] ?? 0); } }
    seen.push(es.taken?.[kind] ?? 0);
    console.log(`     case arose: one drive of ${kind} from end to end${es.end ? ` (${es.end.why})` : ""}`);
    check(seen[0] === 0 && seen[1] === 1 && payOf(101, l, es.taken) === payFor(l.sides[1]) + AGAIN && payOf(100, l, es.taken) === payFor(l.sides[0]) && payOf(101, l, { [kind]: 9 }) === payFor(l.sides[1]) + 1, "a kind taken once pays 0.25 more the next time, another kind does not, and it stops at 1 more"); }
}

if (on(12)) {
  console.log("12. HOW EACH ROAD LOOKS");
  const kinds = new Set(); let on2 = 0, high = 0, n = 0, worst = "", w2 = "";
  for (const s of [2, 6]) {
    const lay = layoutOf(s, { sides: true }), L = loadMap(endlessMap(0.1, { sections: true, lay })), W = buildWorld({ loaded: L, ground: groundFor(L, { cell: 20 }), roads: L.roads.map((road) => ({ road, cars: [] })), junctions: junctionsOf(graphOf(L)), sidewalks: [], stops: [], props: [], roadLooks: roadLooks(lay) });
    const st = W.surroundings.stats; for (const [k, v] of Object.entries({ ridge: st.pines > 500 && st.rocks > 50 && st.rails > 200, trucks: st.depots > 10, express: st.barriers > 100, snow: st.snow > 500 })) if (v) kinds.add(k);
    /* the roads' pavement in 10 m squares: every one of the scenery's corners that stands over a road's surface, and every one too tall for how far it is from the road (surroundings.js THE RULE; its cap's limit, 1 / COT_EL = 0.816 m up for each m out [restated], and 2.3 m more for a level building on an 8% slope, 28 m long) */
    const bins = new Map(); for (const r of L.roads) for (let i = 0; i + 1 < r.pts.length; i++) for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) { const k = `${Math.floor(r.pts[i].x / 10) + a},${Math.floor(r.pts[i].y / 10) + b}`; let c = bins.get(k); if (!c) bins.set(k, c = new Set()); c.add(r); r.i ??= 0; }
    const near = (x, y) => { let c = Infinity, d = Infinity, z = 0, id = ""; for (const r of bins.get(`${Math.floor(x / 10)},${Math.floor(y / 10)}`) ?? []) { const P = r.pts; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; if (Math.abs(a.x - x) > 60 || Math.abs(a.y - y) > 60) continue; const dx = b.x - a.x, dy = b.y - a.y, t0 = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), t = Math.max(0, Math.min(1, t0)); if ((!i && t0 < -0.05) || (i + 2 === P.length && t0 > 1.05)) continue; /* past the road's end is not on it */ const half = Math.hypot(r.left[i].x - a.x, r.left[i].y - a.y), q = Math.hypot(x - a.x - dx * t, y - a.y - dy * t); if (q < c) { c = q; d = q - half; z = a.z + (b.z - a.z) * t; id = `${r.id} at ${r.at[i].toFixed(0)} m`; } } } return { d, z, id }; };
    for (const m of W.surroundings.meshes) { const p = m.geometry.attributes.position, step = 3 * Math.max(1, Math.round(p.count / 900)); for (let i = 0; i < p.count; i += step) { const x = p.getX(i), h = p.getY(i), y = p.getZ(i), q = near(x, y); n++; if (q.d < -0.25 && h - q.z > 0.1) { on2++; worst = `${on2} corners; seed ${s}, ${q.id}, ${(h - q.z).toFixed(2)} m over, ${(-q.d).toFixed(2)} m in`; } if (q.d < 60 && q.d > 0 && h - W.groundAt(x, y) > 1.2 + 2.3 + (q.d + 1.5) / 1.2247) { high++; w2 = `${(h - W.groundAt(x, y)).toFixed(1)} m tall ${q.d.toFixed(1)} m from the road`; } } }
  }
  console.log(`     case arose: ${n} corners of what stands beside the roads`);
  check(kinds.size === 4, `each kind of road has its own (${[...kinds].join(", ")})`);
  check(on2 === 0, `nothing stands on a road${worst ? ` (${worst})` : ""}`);
  check(high === 0, `and nothing is tall enough to hide a road from the overhead camera${w2 ? ` (${high}: ${w2})` : ""}`);
}

if (on(13)) {
  console.log("13. THE NAMES");
  /* what each word promises [restated: sideroads.js WORDS], held against the road as drawn */
  const steepest = (s) => s.up, HAS = [[/^(Radar|Patrolled|Speed Trap) /, (s) => !!s.trap], [/^(Blizzard|Whiteout|Frozen|Icy|Plowed|Cleared|Snowplow) /, (s) => s.extra === "snow" && !!s.plow === /^(Plowed|Cleared|Snowplow) /.test(s.name)], [/^(Racer|Rival|Outlaw|Showdown) /, (s) => s.extra === "racers"], [/^(Deep Snow|Snowdrift|Buried|Snowed In|Dug Out|Carved Out) /, (s) => s.extra === "deep" && !!s.plow === /^(Dug|Carved) Out /.test(s.name)], [/^(Rainy|Wet|Drizzle) /, (s) => s.extra === "rain"], [/^(Downpour|Stormy|Flooded) /, (s) => s.extra === "heavy"], [/^(Rushing|Flying|Hurried) /, (s) => s.extra === "fast"], [/^(Steep|Sheer|Towering) /, (s) => s.kind === "ridge" && steepest(s) >= 0.073], [/^(Winding|Twisty|Crooked) /, (s) => s.kind === "ridge" && steepest(s) < 0.077], [/^(Rolling|Hilly) /, (s) => s.kind !== "ridge" && steepest(s) >= 0.053], [/^(Heavy|Loaded|Big Rig) /, (s) => s.kind === "trucks"], [/^(Fast|Open|Full Speed) /, (s) => s.kind === "express" || s.kind === "wide"],
    [/ (Ridge|Summit|Peak) /, (s) => s.kind === "ridge"], [/ (Truck|Freight|Cargo) /, (s) => s.kind === "trucks"], [/ (Express|Freeway) /, (s) => s.kind === "express"], [/ (Speedway|Strip) /, (s) => s.kind === "wide"], [/ (Chaos|Gamble|Mayhem|Scramble)$/, (s) => s.drivers === "bad"], [/ (Drive|Cruise|Stroll)$/, (s) => s.drivers === "good"]];
  const lays = SEEDS.map((s) => layoutOf(s, { sides: true })), all = lays.flatMap((l) => { const m = sectionsLoop(l); return l.sides.map((s, i) => { const P = m.roads.find((r) => r.id === `lanes-10${i}-0`).points, at = [0]; for (let k = 1; k < P.length; k++) at.push(at[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].y - P[k - 1].y)); return { ...s, up: Math.max(...P.slice(6).map((p, k) => Math.abs(p.z - P[k].z) / (at[k + 6] - at[k]))) }; }); }), seen = HAS.map(() => 0);
  let wrong = "";
  for (const s of all) { let n = 0; HAS.forEach(([re, is], i) => { if (re.test(s.name)) { n++; seen[i]++; if (!is(s)) wrong = `${s.name}: ${s.kind}, ${s.drivers}, ${s.extra}`; } }); if (n !== 3 || !!s.trap !== HAS[0][0].test(s.name) || (!s.trap && ["snow", "racers", "deep", "rain", "heavy", "fast"].some((x, i) => (s.extra === x) !== HAS[i + 1][0].test(s.name)))) wrong = `${s.name}: ${s.kind}, ${s.drivers}, ${s.extra}`; }
  console.log(`     case arose: ${all.length} roads, ${new Set(all.map((s) => s.name)).size} names, like ${lays[0].sides.map((s) => s.name).join(", ")}; the least used kind of word ${Math.min(...seen)} times`);
  check(!wrong && Math.min(...seen) > 0, `every name says what is on its road: what stands out, the kind, who drives there${wrong ? ` (${wrong})` : ""}`);
  check(all.every((s) => s.name.length <= 21) && lays.every((l) => new Set(l.sides.map((s) => s.name)).size === l.sides.length), "short enough to read (21 letters at most), and no two of a lap the same");
  check(lays.every((l) => { const signs = sideSigns(l).map((q) => q.lines[1]), ex = exitsAhead(l, 100, LAP); return l.sides.every((s) => signs.filter((q) => q === s.name.toUpperCase()).length >= 2) && ex.flatMap((e) => e.roads).length === l.sides.length && ex.every((e, i) => !i || e.d > ex[i - 1].d) && ex.every((e) => e.roads.every((r) => signs.includes(r.name))); }), "each road's two or three signs carry its name, and so does the list of exits ahead");
}

if (on(14)) {
  console.log("14. LANES UNDER SNOW");
  /* what is drawn and what the traffic is told: the snow roads, and no others */
  let told = 0, plain = 0, buried = 0, ends = 0, kept = 0, wrong = 0;
  for (const s of SEEDS.slice(0, 8)) {
    const lay = layoutOf(s, { sides: true }), snowy = lay.sides.flatMap((x, i) => (x.extra === "snow" || x.extra === "deep" ? [`lanes-10${i}-0`] : [])), bare = bareOf(lay).bare ?? [];
    if (JSON.stringify(bare) !== JSON.stringify(snowy)) wrong++;
    told += bare.length; plain += lay.sides.length - bare.length;
    const rows = loadMap(endlessMap(0.1, { sections: true, lay })).roads.map((road) => ({ road })), out = buryLines(rows, lay);
    out.forEach(({ road }, n) => { const was = rows[n].road; if (!snowy.includes(String(road.id))) { kept++; if (road !== was) wrong++; return; } let d = 0; const at = road.pts.map((p, i) => (d += i ? Math.hypot(p.x - road.pts[i - 1].x, p.y - road.pts[i - 1].y) : 0)); for (const line of road.laneLines) line.forEach((q, i) => { const mid = at[i] > 80 && d - at[i] > 80; if (mid) { if (q) wrong++; else buried++; } else if (at[i] < 60 || d - at[i] < 60) { if (q) ends++; } }); });
  }
  console.log(`     case arose: ${told} snow roads and ${plain} others on 8 laps`);
  check(told >= 8 && wrong === 0 && buried > 500 && ends > 100 && kept > 50, "the lane lines are gone from the snow roads, but for their ends, and from no other road; and the traffic is told of the same roads");
  /* the drivers: how far off their lane's line, by how good they are, over roads of good and of bad drivers, to past the join */
  const by = { sound: [], poor: [] }, astride = { sound: 0, poor: 0 }, lane = [];
  let near = [], most = 0, pairs = 0, ticks = 0, tail = 0;
  const steady = (es, mem) => {   // holds its lane at 85 km/h or behind the car in front, steering more for less grip: the traffic is what is looked at
    const me = es.me, C = es.world.course, v = Math.max(me.v, 5), top = Math.max(0.02, yawRateFor(1, v)), h0 = poseOnGraph(C, me.k, me.route, me.s).rot ?? 0, h1 = poseOnGraph(C, me.k, me.route, me.s + 15).rot ?? h0, bend = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 15;
    mem.e = Math.max(-2, Math.min(2, (mem.e ?? 0) + me.off * DT));
    return { steer: Math.max(-1, Math.min(1, ((bend * v) / top - (me.off * 0.49 + mem.e * 0.1) / (top * v) - (((me.psi ?? 0) - (es.slip ?? 0)) * 1.26) / top) / tame(es))), slider: speedSlider(me, es.world, 0.85, 85 / 3.6, CARS[DEFAULT_CAR]), signal: null };
  };
  const snowy = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))).filter((q) => q.extra === "snow" && q.i > 0), of = (n, d) => snowy.filter((q) => q.drivers === d).slice(0, n).map((q) => [q.sd, q.i]), tried = [...of(2, "bad"), ...of(1, "good")];
  for (const [seed, i, told] of [...tried.map((q) => [...q, true]), [...tried[0], false]]) {
    let es = newEndless(seed, { sections: true, vary: true, sides: true, wave: 6, car: DEFAULT_CAR }); const f = forkOf(es.world.course, `lanes-10${i}-0`), roads = es.world.bare, mem = {}, last = new Map(), seen = new Set();
    if (!told) es = { ...es, world: { ...es.world, bare: undefined } };
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: Math.max(20, f.p.stopAt - 300), off: 0, v: 25, psi: 0 } };
    let on = false, past = 0;
    for (let t = 0; t < 110 && !es.end && past < 12; t += DT) {
      es = enTick(es, steady(es, mem)); ticks++;
      if (isSideRoad(roadUnder(es.world, es.world.actors.find((a) => a.player)))) on = true; else if (on) past += DT;
      if (told) for (const c of es.world.crashes ?? []) { const id = `${c.a}|${c.b}`; if (!seen.has(id) && !/player/.test(id)) near.push(`seed ${seed} ${t.toFixed(0)} s ${id}`); seen.add(id); }
      const w = { ...es.world, bare: roads }, xs = w.actors.filter((a) => !a.player && !a.crash && !a.lc).map((a) => ({ a, at: placeOn(w, a) })).filter((e) => e.at);
      for (const { a, at } of xs) {
        const p = poseOf(es.world, a), h = p.rot * Math.PI / 180, q = last.get(a.id);
        if (told && at.u > 130 && at.end - at.u > 130 && q && q.t > t - 1.5 * DT) most = Math.max(most, Math.abs(-(p.x - q.x) * Math.sin(h) + (p.y - q.y) * Math.cos(h)));
        last.set(a.id, { x: p.x, y: p.y, t });
        if (Math.round(t * 20) % 10 || at.u < 130 || at.end - at.u < 130) continue;
        const off = Math.abs((a.bare?.y ?? 0) + strayOf(es.world, a)), kind = a.ratings.observation > 0.8 && a.ratings.steering > 0.8 ? "sound" : a.ratings.observation < 0.35 ? "poor" : null;
        if (!told) { lane.push(off); continue; }
        if (kind) { by[kind].push(off); if (off > LANE / 2 - 0.9) astride[kind]++; }
        for (const o of xs) if (o.a.id > a.id && Math.abs(o.at.u - at.u) < 4) { const apart = Math.abs((o.at.pos - at.pos) * LANE + (o.a.bare?.y ?? 0) - (a.bare?.y ?? 0)); if (apart < 3) pairs++; if (o.at.pos === at.pos && at.end - at.u < 60) tail++; }
      }
    }
  }
  const mean = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  console.log(`     case arose: ${by.sound.length} looks at sound drivers and ${by.poor.length} at poor ones, over ${ticks} ticks; the same road with its lanes in sight, ${lane.length}`);
  check(lane.length > 100 && Math.max(...lane) <= 0.46, `with the lanes in sight nobody is more than ${Math.max(...lane).toFixed(2)} m off their lane's line`);
  check(by.sound.length > 100 && by.poor.length > 200 && mean(by.poor) > 3 * mean(by.sound) && astride.poor / by.poor.length > 0.1 && astride.sound / by.sound.length < 0.06, `under snow a poor driver is ${mean(by.poor).toFixed(2)} m off it and astride two lanes ${(100 * astride.poor / by.poor.length).toFixed(0)}% of the time, a sound one ${mean(by.sound).toFixed(2)} m and ${(100 * astride.sound / by.sound.length).toFixed(0)}%, going past somebody`);
  check(pairs > 5, `and cars go side by side closer than two lanes would put them (${pairs} times)`);
  check(near.length === 0 && tail === 0, `no traffic car crashes, there or past the join, and none ends the road beside another in one lane${near.length ? `: ${near.slice(0, 3).join("; ")}` : ""}`);
  check(most <= 0.16, `nobody jumps sideways (${(100 * most).toFixed(0)} cm in a tick at most)`);
}

if (on(15)) {
  console.log("15. EXITS ALL THE WAY (Jay, 23 December: \"They should be recurring throughout the run, whether the user takes the ramp or not\")");
  /* the car alone, 21 km at 108 km/h, over the lap's seam: when the card first tells of each point; taking every road it can, or none */
  const drive = (seed, take) => {
    let es = newEndless(seed, { sections: true, vary: true, sides: true, car: DEFAULT_CAR }), told = false, e = 0, sideS = 0; const met = [], car = CARS[DEFAULT_CAR];
    for (let t = 0; t < 900 && es.dist < 21000 && !es.end; t += DT) {
      const me = es.me, C = es.world.course, L = C.at[me.k].layout, p = L.paths[me.route], leg = L.legs[me.s > p.clearAt ? p.to : p.from], v = Math.max(me.v, 5), top = Math.max(0.02, yawRateFor(1, v));
      const h0 = poseOnGraph(C, me.k, me.route, me.s).rot ?? 0, h1 = poseOnGraph(C, me.k, me.route, me.s + 15).rot ?? h0, bend = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 15;
      const c = sideCard(es), exit = !!c && /EXIT/.test(c.head); if (exit && !told) met.push(es.dist); told = exit;
      const d = es.sec >= 100 || !exit ? 0 : take ? (c.lit ? 0 : 1) : c.lit && leg.lane > 0 ? -1 : 0, lat = d * 2.2; e = d ? 0 : Math.max(-2, Math.min(2, e + me.off * DT));
      es = enTick(alone(es), { steer: Math.max(-1, Math.min(1, ((bend * v) / top - ((me.off - lat) * 0.49 + e * 0.1) / (top * v) - (((me.psi ?? 0) - (es.slip ?? 0)) * 1.26) / top) / tame(es))), slider: sliderFor(Math.max(-1.5, Math.min(1.2, (30 - me.v) * 0.6)), me.v, me.grade ?? 0, inputsOf(car, me.v).power, car.drag), signal: null });
      if (es.sec >= 100) sideS += DT;
    }
    return { km: es.dist / 1000, end: es.end?.why ?? null, met, sideS, far: Math.max(...met.map((m, i) => m - (met[i - 1] ?? 0)), es.dist - met[met.length - 1]) };
  };
  const runs = [[1, false], [1, true], [4, false], [4, true]].map(([s, take]) => ({ take, ...drive(s, take) }));
  console.log(`     case arose: ${runs.map((r) => `${r.km.toFixed(0)} km ${r.take ? `taking them (${r.sideS.toFixed(0)} s on side roads)` : "taking none"}, told of ${r.met.length} points`).join("; ")}`);
  check(runs.every((r) => !r.end && r.km > 20.9 && (r.take ? r.sideS > 150 : r.sideS === 0)), "each run drives over 20 km, on side roads or never");
  check(runs.every((r) => r.met.length >= 7 && r.far <= 4200), `exits come all the way, taken or not: never more than ${(Math.max(...runs.map((r) => r.far)) / 1000).toFixed(1)} km from one card to the next`);
}

if (on(16)) {
  console.log("16. TRACKS IN THE SNOW (Jay, 23 December: \"id like to see the cars make fresh tracks if possible, including the user car\"; \"better grip in the tracks\")");
  const mid = (w, a, at) => middleOf(a, at, a.player ? 0 : lateralOf(a.lc, w.t)), snows = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))).filter((q) => q.extra === "snow"), some = (n, t = () => true) => snows.filter(t).slice(0, n).map((q) => [q.sd, q.i]);
  const onto = (seed, i, back = -150, wave = 6) => { let es = newEndless(seed, { sections: true, vary: true, sides: true, wave, car: DEFAULT_CAR, cond: { time: "day", season: "winter", weather: "clear" } }); const f = forkOf(es.world.course, `lanes-10${i}-0`); return { ...es, me: { ...es.me, k: f.k, route: f.route, s: back < 0 ? Math.max(20, f.p.stopAt + back) : f.p.clearAt + back, off: 0, v: 25, psi: 0 } }; };
  const keep = (es, mem, slider = null) => {
    const me = es.me, C = es.world.course, v = Math.max(me.v, 5), top = Math.max(0.02, yawRateFor(1, v)), h0 = poseOnGraph(C, me.k, me.route, me.s).rot ?? 0, h1 = poseOnGraph(C, me.k, me.route, me.s + 15).rot ?? h0, bend = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 15;
    mem.e = Math.max(-2, Math.min(2, (mem.e ?? 0) + me.off * DT));
    return { steer: Math.max(-1, Math.min(1, ((bend * v) / top - (me.off * 0.49 + mem.e * 0.1) / (top * v) - (((me.psi ?? 0) - (es.slip ?? 0)) * 1.26) / top) / tame(es))), slider: slider ?? speedSlider(me, es.world, 0.85, 85 / 3.6, CARS[DEFAULT_CAR]), signal: null };
  };
  /* THE SNOW ITSELF: the player alone on a snow road, then its wheel paths and the snow between them, now and later */
  {
    const [seed, i] = some(1)[0]; let es = alone(onto(seed, i, 100)); const mem = {}, ran = [];
    for (let t = 0; t < 12 && !es.end; t += DT) { es = alone(enTick(es, keep(es, mem))); const a = es.world.actors[0], at = placeOn(es.world, a); if (at) ran.push({ at, x: mid(es.world, a, at) }); }
    const w = es.world, bareW = { ...w, tracks: undefined }, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, pick = ran.filter((q, n) => n > 60 && n < ran.length - 10 && n % 7 === 0), read = (W, dx, t) => mean(pick.map((q) => packedAt(W, q.at, q.at.u, q.x + dx, t)));
    const wheel = read(w, 0.7), was = read(bareW, 0.7), between = read(w, 0) - read(bareW, 0), later = read(w, 0.7, w.t + 2 * TRACKS.FILL);
    console.log(`     case arose: ${pick.length} places along ${(ran[ran.length - 1].at.u - ran[0].at.u).toFixed(0)} m driven alone`);
    check(pick.length > 15 && wheel > was + 0.2 && Math.abs(between) < 0.05, `your own wheels pack the snow they run over (${was.toFixed(2)} to ${wheel.toFixed(2)}), and leave it between them`);
    check(later < wheel - 0.1 && later >= was - 1e-9, `and it fills again: ${later.toFixed(2)} after ${2 * TRACKS.FILL} s`);
    /* pass after pass over one place, and never as good as a cleared road */
    const again = [0]; for (let n = 0; n < 6; n++) again.push(again[n] + (1 - again[n]) * TRACKS.STEP);
    check(again.every((p, n) => !n || holdOf(p) > holdOf(again[n - 1])) && holdOf(1) < 0.9 && holdOf(0) < weatherOf("snow").grip && holdOf(1) > weatherOf("snow").grip, `each car that passes packs it more, from ${holdOf(0)} of a dry road's grip to ${holdOf(1)} at most, either side of plain snow weather's ${weatherOf("snow").grip}`);
  }
  /* YOUR BRAKES: from 90 km/h flat on the brake, in fresh snow, with one side in packed tracks, and with both */
  {
    const [seed, i] = some(1)[0], rows = (f) => Array.from({ length: 40 }, () => Array.from({ length: 32 }, () => { const r = new Float32Array(2 * 80); for (let c = 0; c < 80; c++) { r[2 * c] = f((c + 0.5) * TRACKS.CELL); r[2 * c + 1] = 1e9; } return r; }));
    const stop = (f) => { let es = alone(onto(seed, i, 200)); const mem = {}, road = `lanes-10${i}-0`; for (let t = 0; t < 12; t += DT) es = alone(enTick({ ...es, world: { ...es.world, tracks: { [road]: f } } }, keep(es, mem))); es = { ...es, me: { ...es.me, v: 25 } }; const d0 = es.dist; for (let t = 0; t < 15 && es.me.v > 0.05 && !es.end; t += DT) { es = alone(enTick({ ...es, world: { ...es.world, tracks: { [road]: f } } }, keep(es, mem, -1))); } return { d: es.dist - d0, end: es.end }; };
    const packed = stop(rows(() => 1)), loose = stop(rows(() => 0));
    console.log(`     case arose: two stops from 90 km/h`);
    check(!packed.end && !loose.end && loose.d > packed.d * 1.2, `your brakes hold better in packed tracks: from 90 km/h, ${packed.d.toFixed(0)} m against ${loose.d.toFixed(0)} m`);
  }
  /* THE TRAFFIC, AND THE PICTURE OF IT: a drive down each road, with the pieces laid as the game lays them */
  let made = 0, stray = 0, mineN = 0, sound = [], road = [], poorOut = [], holds = [], most = { pieces: 0, bytes: 0, tick: 0 }, crash = [], order = 0, life = Infinity, drawn = 0;
  for (const [seed, i] of [...some(2, (q) => q.drivers === "bad"), ...some(1, (q) => q.drivers === "good")]) {
    let es = onto(seed, i); const mem = {}, st = newSnowTracks(new THREE.Scene()), pos = st.mesh.geometry.attributes.position, cent = [], born = st.mesh.geometry.attributes.born, half = st.mesh.geometry.drawRange;
    let n0 = 0;
    for (let t = 0; t < 70 && !es.end; t += DT) {
      es = enTick(es, keep(es, mem)); const w = es.world, by = new Map(w.actors.map((a) => [a.id, a]));
      const poses = w.actors.map((a) => { const q = poseOf(w, a); return { id: a.id, player: a.player, x: q.x, y: q.y, z: q.z ?? 0, heading: q.rot }; }), before = new Map([...st.last].map(([id, q]) => [id, q]));
      st.update(poses, w.t, (q) => trackUnder(w, by.get(q.id)));
      /* each piece laid now, against where its vehicle's wheels are: the end of one of them is there */
      for (const q of poses) { const l = st.last.get(q.id); if (!l || l === before.get(q.id) || !before.has(q.id)) continue; if (q.player) mineN++; made++; const h = (q.heading * Math.PI) / 180, g = gaugeOf(by.get(q.id)); let near = Infinity;
        for (let k = 0; k < st.spent.pieces; k++) { const o = ((n0 + k) % PIECES) * 8, x = (pos.getX(o + 2) + pos.getX(o + 3)) / 2, y = (pos.getZ(o + 2) + pos.getZ(o + 3)) / 2; near = Math.min(near, Math.hypot(x - (q.x + Math.sin(h) * g), y - (q.y - Math.cos(h) * g))); }
        stray = Math.max(stray, near); }
      n0 = (n0 + st.spent.pieces) % PIECES; most = { pieces: Math.max(most.pieces, st.spent.pieces), bytes: Math.max(most.bytes, st.spent.bytes) };
      if (st.laid === PIECES && st.spent.pieces) { const ix = st.mesh.geometry.index, first = born.getX(ix.getX(half.start)) % DEEP_T, end = born.getX(ix.getX(half.start + half.count - 1)) % DEEP_T; order += first <= end + 0.01 && Math.abs(end - w.t) < 0.01 ? 1 : -1e9; life = Math.min(life, end - first); }
      for (const c of w.crashes ?? []) if (!/player/.test(`${c.a}${c.b}`)) crash.push(`seed ${seed} ${c.a}|${c.b}`);
      if (Math.round(t * 20) % 10) continue;
      for (const a of w.actors) { if (a.player || a.crash) continue; const at = placeOn(w, a); if (!at || at.u < 130 || at.end - at.u < 130) continue;
        const x = mid(w, a, at), p = packedUnder({ ...w, tracks: w.tracks }, a, at, at.u + 4, x); if (a.bare) holds.push(bareHold(a)); if (a.ratings.observation > 0.8) { sound.push(p); for (const d of [-1.5, -1, 1, 1.5]) if (x + d > 1 && x + d < at.across * LANE - 1) road.push(packedUnder(w, a, at, at.u + 4, x + d)); } else if (a.ratings.observation < 0.35) poorOut.push(p); }
    }
    drawn += st.laid; st.dispose();
  }
  const mean = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  console.log(`     case arose: ${made} pieces of track laid on three roads, ${mineN} of them yours; ${sound.length} looks at sound drivers, ${poorOut.length} at poor ones`);
  check(made > 5000 && mineN > 500 && stray < 0.03, `every vehicle leaves a pair of tracks where its own wheels went (within ${(100 * stray).toFixed(0)} cm), yours too`);
  { const st = newSnowTracks(new THREE.Scene()), sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; st.mesh.material.onBeforeCompile(sh); const v = sh.vertexShader;
    check(/attribute float born;/.test(v) && /#include <color_vertex>[\s\S]*vColor\.rgb = mix\(mix\(snowC, deepC, inDeep\), vColor\.rgb/.test(v) && sh.uniforms.tNow && sh.uniforms.snowC && sh.uniforms.deepC && st.mesh.material.blendDstAlpha === THREE.OneFactor && st.mesh.material.blendSrcAlpha === THREE.ZeroFactor && st.mesh.material.depthWrite === false && st.mesh.renderOrder < 0, "and they fade back to snow as they fill, in every look"); st.dispose(); }
  check(order > 100, "drawn oldest to newest, so a later track lies over an earlier one and none flickers");
  check(most.pieces <= 40 && most.bytes <= 9000 && life > 10, `the picture costs one draw, at most ${most.pieces} new pieces a frame (${(most.bytes / 1024).toFixed(1)} KB sent), whatever the run; the busiest road's last ${life.toFixed(0)} s are kept`);
  check(sound.length > 200 && mean(sound) > mean(road) + 0.1, `drivers who read the road well keep to the tracks: packed ${mean(sound).toFixed(2)} under them, ${mean(road).toFixed(2)} to either side`);
  check(Math.min(...holds) < 0.65 && Math.max(...holds) > 0.72 && Math.max(...holds) <= TRACKS.PLOWED + 0.01, `and what the traffic has to brake on is ${Math.min(...holds).toFixed(2)} to ${Math.max(...holds).toFixed(2)} of a dry road`);
  check(crash.length === 0, `no traffic car crashes over it${crash.length ? `: ${crash.slice(0, 3).join("; ")}` : ""}`);
  /* THE OLD TRACKS drawn are the ones that hold: the world's own dark strips lie where the sim says */
  {
    const [seed, i] = some(1)[0], lay = layoutOf(seed, { sides: true }), L = loadMap(endlessMap(0.1, { sections: true, lay })), W = buildWorld({ loaded: L, ground: groundFor(L, { cell: 20 }), roads: L.roads.map((r) => ({ road: r, cars: [] })), junctions: junctionsOf(graphOf(L)), sidewalks: [], stops: [], props: [], roadLooks: roadLooks(lay) });
    const dark = new THREE.Color(darkOf(TRACKS.OLD)), pts = []; W.group.updateMatrixWorld(true);
    W.group.traverse((o) => { const c = o.geometry?.attributes?.color, p = o.geometry?.attributes?.position; if (!c) return; for (let k = 0; k < c.count; k++) if (Math.abs(c.getX(k) - dark.r) < 1e-4 && Math.abs(c.getY(k) - dark.g) < 1e-4) pts.push([p.getX(k), p.getZ(k)]); });
    const es = onto(seed, i, 100), w = es.world, f = forkOf(w.course, `lanes-10${i}-0`); let worst = 0, n = 0;
    for (let s = f.p.clearAt + 200; s < f.p.clearAt + 700; s += 9) { const a = { id: "x", k: f.k, route: f.route, s, off: 0, v: 20, player: true }, at = placeOn(w, a); if (!at) continue; { const e = poseOnGraph(w.course, f.k, f.route, s + 5), b = poseOnGraph(w.course, f.k, f.route, s); if (Math.hypot(e.x - b.x, e.y - b.y) < 4) break; }   // its way through this fork ends halfway along the road, and past that a place on it is not told
      const u = Math.round(at.u / 8) * 8, q = poseOnGraph(w.course, f.k, f.route, s + u - at.u), h = (q.rot * Math.PI) / 180, d = oldLine(at.pos, u, at.end, at.across * LANE) - (at.pos + 0.5) * LANE;
      for (const k of [-0.7 - 0.17, 0.7 + 0.17]) { const x = q.x - Math.sin(h) * (d + k), y = q.y + Math.cos(h) * (d + k); let near = Infinity; for (const [px, py] of pts) near = Math.min(near, Math.hypot(px - x, py - y)); worst = Math.max(worst, near); n++; } }
    console.log(`     case arose: ${pts.length} corners of old tracks in the world, looked for at ${n} places`);
    check(n > 60 && worst < 0.35, `the old tracks drawn on the road are the ones that hold (within ${(100 * worst).toFixed(0)} cm)`);
  }
  /* A CAR IN FRONT BRAKES HARD in the thick of the traffic (4 m/s^2, 7 s, a car at random, one after another): one in ten or so is run into, by somebody not looking or moving across [M: 9 in 104, and 4 in 107 with a dry road's braking]; not many more, though the snow holds less */
  let stops = 0, hits = [];
  for (const [seed, i] of some(8)) {
    let es = onto(seed, i); const mem = {}, seen = new Set(); let lead = null, until = 0;
    for (let t = 0; t < 60 && !es.end; t += DT) {
      if (t > 14 && !lead) { const xs = es.world.actors.filter((a) => !a.player && !a.crash && !a.lc).map((a) => ({ a, at: placeOn(es.world, a) })).filter((e) => e.at && e.at.u > 200 && e.at.end - e.at.u > 450 && e.a.v > 15), tail = xs.filter((e) => xs.some((q) => q.at.pos === e.at.pos && q.at.u < e.at.u && e.at.u - q.at.u < 60)); if (tail.length) { lead = tail[tail.length >> 1].a.id; until = t + 7; stops++; } }
      if (lead) es = { ...es, world: { ...es.world, actors: es.world.actors.map((a) => (a.id === lead ? { ...a, dual: t < until ? 4 : undefined } : a)) } };
      if (lead && t >= until) lead = null;
      es = enTick(es, keep(es, mem));
      for (const c of es.world.crashes ?? []) { const id = `${c.a}|${c.b}`; if (!seen.has(id) && !/player/.test(id)) hits.push(`seed ${seed} road ${i} ${t.toFixed(0)} s ${id}`); seen.add(id); }
    }
  }
  console.log(`     case arose: ${stops} cars made to brake hard in front of others`);
  check(stops >= 30 && hits.length <= 0.2 * stops, `and ${hits.length} of them ${hits.length === 1 ? "is" : "are"} run into, one in five at most`);
}

if (on(17)) {
  console.log("17. STEERING ON SNOW (Jay, 23 December, of the tracks: \"didn't notice much difference driving on the tracks or not though. Maybe a major increase to how much snow affects your steering is needed\")");
  const lays = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))), { sd, i } = lays.find((q) => q.extra === "snow" && q.kind === "express");
  const drive = thumbOn({ sd, i });
  for (const kmh of [85, 110]) {
    const [clear, worn, loose] = ["clear", "worn", "loose"].map((k) => drive(k, kmh, true)), say = (r) => `past the mark by ${r.past.toFixed(1)} m and then within ${r.rms.toFixed(2)}`;
    console.log(`     case arose: at ${kmh} km/h, one move across by the same thumb: on a clear road ${say(clear)}; in worn tracks ${say(worn)}; in loose snow ${say(loose)}, sliding up to ${loose.slip.toFixed(1)} degrees`);
    check([clear, worn, loose].every((r) => !r.end) && worn.rms < 0.25 && worn.past < clear.past + 0.4, `the tracks hold like a road (${kmh} km/h)`);
    check(loose.past > worn.past + 0.4 && loose.rms > 3 * worn.rms && loose.rms > 0.3, `and loose snow plainly doesn't: the car slides on past, and the thumb has to keep working (${kmh} km/h)`);
  }
  /* REVISED 26 December 2026: on the first such road that is straight where the thumb comes off, that is where the same car holds its line on a clear road. It was the first of them all, whose bend began under the last of the five seconds and
     carried the car off its line by itself, 0.08 m of it, and 0.12 with the fork's box some metres longer (section 20): the bend was being measured, not the snow. The bars are as they were */
  const flat = lays.filter((q) => q.extra === "snow" && q.kind === "express").map((q) => thumbOn(q)).find((d) => d("clear", 110, false).drift < 0.03);
  const [w, l, c] = ["worn", "loose", "clear"].map((k) => flat(k, 110, false));
  check(w.drift < 0.15 && c.drift < 0.15 && l.drift > 0.3, `thumb off for 5 s, the car stays where it is in the tracks (${w.drift.toFixed(2)} m) and is pulled about in loose snow (${l.drift.toFixed(2)} m)`);
  /* THE DRIVETRAINS ON SNOW (drivetrain.js; Jay, 22 December: "A big rwd V8 should handle different to a inline 4 fwd"): the same half a thumb and full throttle for a second, and then the late thumb's move across with the throttle held at half */
  const KINDS = [["fwd", "wagon"], ["rwd", "hellcat"], ["awd", "roadster"]];
  for (const kind of ["worn", "loose"]) {
    const x = Object.fromEntries(KINDS.map(([d, id]) => [d, { ...drive(kind, 85, true, null, { id, slider: 1, hands: (t) => (t < 1 ? 0.6 : 0) }), move: drive(kind, 85, true, null, { id, slider: 0.5 }) }]));
    for (const [d] of KINDS) console.log(`     case arose: ${d}, ${kind} snow: the nose comes round ${x[d].nose.toFixed(1)} degrees in a second, the tail out ${x[d].tail.toFixed(1)}, gaining ${x[d].pace.toFixed(1)} m/s2; the move across goes ${x[d].move.past.toFixed(1)} m past and then holds within ${x[d].move.rms.toFixed(2)}`);
    check(x.fwd.nose < 0.9 * x.awd.nose && x.rwd.tail > 3 && x.rwd.tail > 2 * x.awd.tail && Math.abs(x.fwd.tail) < 0.5 && x.awd.pace > x.fwd.pace, `in ${kind} snow the three still differ: front-wheel drive runs wide, the big V8's tail steps out, all-wheel drive stays planted`);
    check(KINDS.every(([d]) => !x[d].move.end && x[d].move.rms < 1.2) , `and each can still be steered across with the throttle on`);
  }
}

if (on(18)) {
  console.log("18. DEEP SNOW (Jay, 23 December: \"I think an extra deep snow road type is needed, where the tracks don't help much at all and the car slides even more if you push it without the right tire on\")");
  const all = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))), deeps = all.filter((q) => q.extra === "deep"), snows = all.filter((q) => q.extra === "snow"), told = SEEDS.map((sd) => { const lay = layoutOf(sd, { sides: true }), w = bareOf(lay); return JSON.stringify(w.deep ?? []) === JSON.stringify(lay.sides.flatMap((x, i) => (x.extra === "deep" ? [`lanes-10${i}-0`] : []))); });
  console.log(`     case arose: ${deeps.length} deep snow roads, ${snows.length} snow roads and ${all.length - deeps.length - snows.length} others on ${SEEDS.length} laps`);
  check(deeps.length >= 6 && snows.length >= 6 && told.every(Boolean) && deeps.every((q) => /deep snow/.test(saysOf(q)) && EXTRAS.deep.pay > EXTRAS.snow.pay), "it comes up as often as snow, the sim is told of the same roads, the signs say \"deep snow\", and it pays more");
  const help = holdOf(1) - holdOf(0), deepHelp = holdOf(1, true) - holdOf(0, true);
  check(deepHelp > 0 && deepHelp < 0.3 * help && holdOf(1, true) < holdOf(0), `a packed track there gives ${deepHelp.toFixed(2)} of a dry road's grip, against ${help.toFixed(2)} in ordinary snow, and still holds less than ordinary loose snow`);
  const at = all.find((q) => q.extra === "snow" && q.kind === "express"), drive = thumbOn(at), [worn, loose, ruts, deep] = ["worn", "loose", "deep-worn", "deep"].map((k) => drive(k, 110)), say = (r) => `${r.past.toFixed(1)} m past, then within ${r.rms.toFixed(2)}`;
  console.log(`     case arose: one move across at 110 km/h by the same thumb: worn tracks ${say(worn)}; loose snow ${say(loose)}; tracks in deep snow ${say(ruts)}; deep snow ${say(deep)}`);
  check(deep.past > loose.past + 0.2 && deep.slip > loose.slip && ruts.past > loose.past - 0.1 && ruts.rms > 3 * worn.rms, "the car slides farther than in ordinary snow, in the tracks too");
  /* the traffic, for 80 s from the exit on: it gets through, and nobody is run into */
  let v = [], crash = [], still = 0, out = 0;
  for (const { sd, i, drivers } of [...deeps.filter((q) => q.drivers === "bad").slice(0, 2), ...deeps.filter((q) => q.drivers === "good").slice(0, 1)]) {
    let es = newEndless(sd, { sections: true, vary: true, sides: true, wave: 6, car: DEFAULT_CAR, cond: { time: "day", season: "winter", weather: "clear" } }); const f = forkOf(es.world.course, `lanes-10${i}-0`), pol = swimmer({ car: { ...CARS[DEFAULT_CAR], top: 75 / 3.6 }, aimOfTop: 1 }), seen = new Set(), on = new Set();
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: Math.max(20, f.p.stopAt - 150), off: 0, v: 22, psi: 0 } };
    for (let t = 0; t < 80 && !es.end; t += DT) {
      es = enTick(es, pol(es)); const w = es.world;
      for (const c of w.crashes ?? []) { const id = `${c.a}|${c.b}`; if (!seen.has(id) && !/player/.test(id)) crash.push(`seed ${sd} ${t.toFixed(0)} s ${id}`); seen.add(id); }
      for (const a of w.actors) { if (a.player || a.crash) continue; const p = placeOn(w, a); if (p?.deep) on.add(a.id); else if (on.has(a.id)) { on.delete(a.id); out++; } if (Math.round(t * 20) % 20 || t < 15 || !p?.deep || p.u < 130) continue; v.push(a.v * 3.6); if (a.v < 2) still++; }
    }
  }
  const mean = v.reduce((a, b) => a + b, 0) / (v.length || 1);
  console.log(`     case arose: ${v.length} looks at the traffic on three deep snow roads, ${out} cars seen to leave one`);
  check(v.length > 200 && mean > 38 && still < 0.03 * v.length && crash.length === 0, `the traffic gets through at ${mean.toFixed(0)} km/h on average, standing still ${(100 * still / (v.length || 1)).toFixed(1)}% of the time, and nobody crashes${crash.length ? `: ${crash.slice(0, 3).join("; ")}` : ""}`);
}

if (on(19)) {
  console.log("19. THE WIDE ROAD (Jay, 23 December: \"Can the off ramp ever lead to a 4+ lane option? We could have a high speed drivers modifier added here\")");
  const lays = SEEDS.map((sd) => layoutOf(sd, { sides: true })), all = lays.flatMap((l, n) => l.sides.map((q, i) => ({ sd: SEEDS[n], i, ...q }))), wide = all.filter((q) => q.kind === "wide");
  console.log(`     case arose: ${wide.length} wide roads on ${lays.length} laps, ${["fast", "racers", "snow", "deep", "rain", "heavy"].map((x) => `${wide.filter((q) => q.extra === x).length} ${x}`).join(", ")}`);
  check(lays.every((l) => l.sides.some((q) => q.kind === "wide")) && wide.every((q) => q.exits === 1) && all.every((q) => q.extra !== "fast" || q.kind === "wide") && wide.some((q) => q.extra === "fast") && wide.some((q) => q.extra === "racers"), "every lap has one, always an exit of its own, and fast drivers are only there");
  const m = sectionsLoop(lays[0]), k = lays[0].sides.findIndex((q) => q.kind === "wide"), R = m.roads.find((r) => r.id === `lanes-10${k}-0`);
  check(R.lanes === 4 && R.speed === 130, "it has four lanes and a limit of 130 km/h");
  const drive = ({ sd, i }) => {
    let es = newEndless(sd, { sections: true, vary: true, sides: true, wave: 6, car: DEFAULT_CAR, cond: { time: "day", season: "summer", weather: "clear" } }); const f = forkOf(es.world.course, `lanes-10${i}-0`), pol = swimmer({ car: { ...CARS[DEFAULT_CAR], top: 125 / 3.6 }, aimOfTop: 1 }), seen = new Set(), v = [], lanes = new Set(), crash = []; let back = null, off = 0;
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: Math.max(20, f.p.stopAt - 150), off: 0, v: 30, psi: 0 } };
    for (let t = 0; t < 90 && !es.end && back == null; t += DT) {
      es = enTick(es, pol(es)); const w = es.world; if (es.sec >= 100) off = t; if (es.sec < 100 && v.length > 50 && t - off > 1) back = es.world.weather?.pace ?? 1;
      for (const c of w.crashes ?? []) { const id = `${c.a}|${c.b}`; if (!seen.has(id) && !/player/.test(id)) crash.push(`seed ${sd} ${t.toFixed(0)} s ${id}`); seen.add(id); }
      if (Math.round(t * 20) % 20 || es.sec < 100 || t < 12) continue;
      for (const a of w.actors) if (!a.player && !a.crash && roadUnder(w, a) === `lanes-10${i}-0`) { v.push(a.v * 3.6); const L = w.course.at[a.k].layout, p = L.paths[a.route]; lanes.add(L.legs[a.s > p.clearAt ? p.to : p.from].lane); }
    }
    return { v: v.reduce((a, b) => a + b, 0) / (v.length || 1), n: v.length, lanes: lanes.size, crash, end: es.end?.why ?? null, back };
  };
  const calm = wide.filter((q) => !q.extra).slice(0, 2).map(drive), fast = wide.filter((q) => q.extra === "fast").slice(0, 2).map(drive), mean = (xs) => xs.reduce((a, r) => a + r.v * r.n, 0) / xs.reduce((a, r) => a + r.n, 0);
  console.log(`     case arose: ${[...calm, ...fast].reduce((a, r) => a + r.n, 0)} looks at the traffic on four of them: ${mean(calm).toFixed(0)} km/h, and ${mean(fast).toFixed(0)} with fast drivers`);
  check([...calm, ...fast].every((r) => r.n > 60 && r.lanes === 4 && !r.crash.length), `traffic drives in all four lanes and nobody crashes${[...calm, ...fast].flatMap((r) => r.crash).slice(0, 2).join("; ")}`);
  check(mean(calm) > 85 && mean(fast) > mean(calm) + 10, "it is a fast road, and faster still with fast drivers");
  check(fast.some((r) => r.back != null) && [...calm, ...fast].every((r) => r.back == null || r.back === 1), "and the highway's traffic is its own again after it");
}

if (on(20)) {
  console.log("20. WIDE PAST THE EXITS");
  /* restated from the lap's own roads, as built and loaded: how many lanes go on past every point where roads leave, all the way to where the first comes back */
  const past = [], before = [], closed = [];
  for (const s of SEEDS.slice(0, 12)) {
    const lay = layoutOf(s, { sides: true }), roads = sectionsLoop(lay).roads.filter((r) => /^lanes-\d\d?-/.test(r.id)), W = (u) => ((u % LAP) + LAP) % LAP;
    const at = roads.map((r) => ({ u: W(uOf(r.points[0].x, r.points[0].y)), lanes: r.lanes })).sort((a, b) => a.u - b.u), L = (u) => (at.filter((q) => q.u <= W(u) + 1).pop() ?? at[at.length - 1]).lanes;
    for (const r of roads) if (r.accel) closed.push(`${s}: ${r.id}`);
    lay.sides.forEach((q, i) => {
      if (!q.exits) return;
      const last = q.exits === 2 ? lay.sides[i + 1] : q, takes = LANES[q.kind] + (q.exits === 2 ? LANES[last.kind] : 0), n = [];
      for (let d = 10; d < W(last.join - last.fork) - 5; d += 25) n.push(L(last.fork + d));
      before.push(L(q.fork - 5)); past.push({ least: Math.min(...n), most: Math.max(...n), takes });
    });
  }
  console.log(`     case arose: ${past.length} points, exits taking ${[...new Set(past.map((p) => p.takes))].sort().join(", ")} lanes; past them ${[4, 5, 6, 7].map((k) => `${k} lanes at ${past.filter((p) => p.least === k).length}`).join(", ")}`);
  check(new Set(past.map((p) => p.takes)).size === 4 && past.every((p) => p.least >= 4), `whoever stays on the highway has at least four lanes, all the way past every exit (least ${Math.min(...past.map((p) => p.least))}; it was two at a third of them)`);
  check(past.every((p) => p.least === p.most) && closed.length === 0, `and no lane closes on them there (${closed.length} closing)`);
  check(before.every((n) => n === 9) && past.every((p) => p.least === 9 - p.takes), "the highway is nine lanes up to every exit, and only the exit's own leave it");
  /* a road code keeps its road: these are the exits and names seeds 1, 7 and 22 had before the highway was widened, read from commit eb7f25a */
  const WAS = { 1: "2726-4580 Drizzle Peak Scramble,2886-4280 Stormy Truck Drive,5309-6662 Flooded Express Drive,9236-11063 Whiteout Ridge Stroll,9396-10763 Buried Freeway Cruise,11701-13509 Downpour Summit Chaos,11861-13209 Hilly Freeway Mayhem,14190-15546 Plowed Strip Cruise,342-1697 Rolling Freeway Chaos",
    7: "2695-4501 Plowed Peak Chaos,2855-4201 Hilly Freight Cruise,5297-6650 Stormy Strip Gamble,9217-11017 Towering Ridge Drive,9377-10717 Rolling Freeway Chaos,11673-13038 Racer Express Stroll,14203-15547 Flooded Strip Mayhem,340-1681 Rival Speedway Cruise",
    22: "2723-4543 Snowdrift Peak Drive,2883-4243 Hilly Cargo Chaos,5299-6642 Rolling Strip Stroll,9242-11042 Sheer Ridge Cruise,9402-10742 Cleared Truck Drive,11685-13488 Stormy Summit Gamble,11845-13188 Hilly Freight Mayhem,14183-15536 Wet Express Scramble,382-1716 Snowed In Ridge Chaos" };
  const now = Object.entries(WAS).flatMap(([s, w]) => { const was = w.split(","); return layoutOf(+s, { sides: true }).sides.map((q, i) => ({ q, was: was[i], n: was.length, is: `${q.fork}-${q.join} ${q.name}` })); }), place = (x) => x?.split(" ")[0];
  check(now.length === Object.values(WAS).join().split(",").length && now.every(({ q, was, is }) => (q.trap ? place(was) === place(is) : was === is)) && now.some(({ q }) => q.trap) && now.some(({ q }) => !q.trap), `a road code still has the exits it had, by place and by name, but for the names of the ${now.filter(({ q }) => q.trap).length} of ${now.length} that have a speed trap now`);
  /* a ghost from before has its side roads where they were, so it is drawn on the highway only */
  const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), tape = { x: [0, 1], y: [0, 1], z: [0, 0], h: [0, 0], m: [0, 1] };
  check(unpackGhost(packTape(tape, "a", 1, 5, true, true), "a").wide === true && unpackGhost(packTape(tape, "a", 1, 5, true), "a").wide === false && /\|\| !best\.wide\) && offLoop/.test(src), "a ghost says whether its road was a wide one, and one from before is not drawn beside a side road that has moved out");
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
