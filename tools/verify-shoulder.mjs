/* =====================================================================
   THE SHOULDER ON THE ENDLESS HIGHWAY (14 December 2026). Jay: "the road needs a wider shoulder, to allow the player an option to pass when the lanes are all occupied. This isn't a penalty for now".
   A one-way road may carry `shoulder` (map/load.js): paved road right of the lanes, which no lane uses. Endless puts SHOULDER m of it on the loop's carriageway (game/endless.js endlessMap).
     1. THE MAP: every highway road of the Endless map has the shoulder, the ramps none; the drawn right edge is SHOULDER beyond where the lanes end (`edgeR`) at every point; a two-way road's
        shoulder is dropped with a warning.
     2. ROOM: the widest body in the game, the rig's included, fits on it, and the rig centred on it is wholly on it (sim/drive.js onShoulder).
     3. DRIVABLE, NO PENALTY: on an empty loop the default car is steered to the shoulder's middle and held there for 120 s: the run does not end, the speed never drops (no grass drag), the car is
        on the shoulder most of the time, and whenever it is the traffic is told it is in no lane (the actor is `offLane`).
     4. THE OUTER EDGE: a car 0.3 m inside the shoulder's outer edge is on the road; 1 m past it the run ends "road".
     5. THE ASSIST: hands off the wheel with the car wholly on the shoulder, the lane assist pulls it toward the shoulder's middle, not back into the lane.
     6. TRAFFIC KEEPS OUT: 180 s of traffic with the player in a lane (if its run ends, the traffic goes on round it): no traffic car is ever wholly on the shoulder outside an intersection's box.
     7. THE PAINT (Classic, iso/draw.js): the white edge line is drawn where the lanes end, not at the asphalt's edge; both the batched and the one-at-a-time paint.
        The 3D road (three/world.js) reads `edgeR` the same way and is seen in the screens check, which needs `three`.
   Sabotage (14 December): the shoulder's `edgeR` paint fallback forced to the outer edge in draw.js fails 7; `offLane` not set on the shoulder fails 3. Usage: node tools/verify-shoulder.mjs
   ===================================================================== */
import { loadMap, groundFor } from "../src/map/load.js";
import { emptyMap, road, LANE } from "../src/map/format.js";
import { newEndless, enTick, endlessMap, SHOULDER } from "../src/game/endless.js";
import { laneState } from "../src/game/highway.js";
import { yawRateFor, sliderFor, HALF_W } from "../src/sim/player.js";
import { poseOnGraph } from "../src/sim/graph.js";
import { DT } from "../src/sim/crossing.js";
import { roadEdges, onShoulder } from "../src/sim/drive.js";
import { RIG } from "../src/sim/rig.js";
import { VEHICLES } from "../src/sim/traffic.js";
import { CARS, inputsOf } from "../src/game/cars.js";
import { sidewalksOf } from "../src/map/sidewalks.js";
import { terrain } from "../src/iso/road.js";
import { drawFrame } from "../src/iso/draw.js";

let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };

console.log("1. THE MAP");
const M = endlessMap(), L = loadMap(M);
const hw = L.roads.filter((r) => r.kind === "highway"), ramps = L.roads.filter((r) => r.kind !== "highway");
check(hw.length > 0 && hw.every((r) => r.shoulder === SHOULDER && r.edgeR) && ramps.every((r) => !r.shoulder && !r.edgeR), `${hw.length} highway pieces carry a ${SHOULDER} m shoulder and edgeR; ${ramps.length} ramp pieces none`);
let worst = 0;
for (const r of hw) r.right.forEach((q, i) => { worst = Math.max(worst, Math.abs(Math.hypot(q.x - r.edgeR[i].x, q.y - r.edgeR[i].y) - SHOULDER)); });
check(worst < 1e-6, `the drawn right edge is ${SHOULDER} m beyond where the lanes end at every point (worst error ${worst.toExponential(1)} m)`);
const two = emptyMap("t"); two.roads.push({ ...road({ id: "a", kind: "collector", points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], lanes: 1 }), shoulder: 3 });
const T = loadMap(two);
check(T.warnings.some((w) => w.code === "shoulder-two-way") && T.roads.every((r) => !r.shoulder && !r.edgeR), `a shoulder on a two-way road is dropped with a warning`);

console.log("2. ROOM");
const widest = Math.max(...Object.values(VEHICLES).map((v) => v.width), RIG.tractor.width, RIG.trailer.width, 2 * HALF_W);
check(SHOULDER >= widest, `the shoulder (${SHOULDER} m) is at least the widest body (${widest} m)`);
{
  const es = newEndless(1, { car: "rig" }), P = es.world.course.at[es.me.k].layout.paths[es.me.route], E = roadEdges(es.world.course.at[es.me.k].layout.legs[P.from]);
  const me = { ...es.me, off: (E.laneRight + E.right) / 2 };
  check(!!me.body && onShoulder(es.world.course, me) && !onShoulder(es.world.course, { ...me, off: E.laneRight }), `the rig centred on the shoulder is wholly on it; with its centre on the lane line it is not`);
}

/* A steering controller toward a lateral target (the probe's: feed-forward on the road's curvature, PI on the offset, D on the heading). */
const WN = 0.7, ZETA = 0.9;
const steerTo = (es, target, ei) => {
  const { me, world } = es, v = Math.max(me.v, 5), wmax = Math.max(0.02, yawRateFor(1, v)), kd = (2 * ZETA * WN) / wmax, kp = (WN * WN) / (wmax * v);
  const h0 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0, h1 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s + 15).rot ?? h0;
  const kappa = (((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI) / 180 / 15, err = Math.max(-2, Math.min(2, (me.off ?? 0) - target));
  ei.v = Math.max(-40, Math.min(40, ei.v + err * DT));
  return Math.max(-1, Math.min(1, (kappa * v) / wmax - err * kp - ei.v * kp * WN * 0.3 - (me.psi ?? 0) * kd));
};
const edgesHere = (es) => { const lay = es.world.course.at[es.me.k].layout, P = lay.paths[es.me.route]; return roadEdges(lay.legs[P.from], LANE, lay.legs[es.me.s > P.clearAt ? P.to : P.from]?.shoulder ?? 0); };
const slider = (es, aim) => sliderFor(Math.max(-1.5, Math.min(1.2, (aim - es.me.v) * 0.6)), es.me.v, es.me.grade ?? 0, inputsOf(CARS[es.car], es.me.v).power, CARS[es.car].drag);
const empty = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => a.player) } });

console.log("3. DRIVABLE, NO PENALTY");
{
  let es = empty(newEndless(1)), ei = { v: 0 }, n = 0, on = 0, flagged = 0, minV = Infinity;
  const l0 = laneState(es.me, es.world); es = { ...es, me: { ...es.me, off: (l0.lanes - 1 - l0.pos) * LANE + SHOULDER } };
  for (; n < 120 / DT && !es.end; n++) {
    const E = edgesHere(es), steer = steerTo(es, (E.laneRight + E.right) / 2, ei);
    es = enTick(empty(es), { steer, slider: slider(es, 30), signal: null });
    if (n * DT > 5) minV = Math.min(minV, es.me.v);
    if (onShoulder(es.world.course, es.me)) { on++; if (es.world.actors.find((a) => a.player && !a.shadow)?.offLane) flagged++; }
  }
  check(!es.end && n * DT >= 120, `120 s steered along the shoulder's middle, round bends and past entrances and exits: ${es.end ? `ended "${es.end.why}" at ${(n * DT).toFixed(1)} s` : "no end"}`);
  check(minV * 3.6 >= 105, `no drag: the speed never fell below ${(minV * 3.6).toFixed(0)} km/h (aimed at 108, at least 105)`);
  check(on * DT >= 0.75 * n * DT, `wholly on the shoulder ${(on * DT).toFixed(0)} s of ${(n * DT).toFixed(0)} (at least 75%; the rest is intersection boxes and acceleration lanes)`);
  check(on > 0 && flagged === on, `whenever wholly on it the traffic sees the car in no lane: offLane on ${flagged} of ${on} ticks`);
}

console.log("4. THE OUTER EDGE");
{
  const es = empty(newEndless(1)), E = edgesHere(es);
  const inside = enTick({ ...es, me: { ...es.me, off: E.right - 0.3 } }, { steer: 0, slider: 0, signal: null });
  const past = enTick({ ...es, me: { ...es.me, off: E.right + 1 } }, { steer: 0, slider: 0, signal: null });
  check(!inside.end && past.end?.why === "road", `0.3 m inside the outer edge: ${inside.end?.why ?? "on the road"}; 1 m past it: ${past.end?.why ?? "no end"}`);
}

console.log("5. THE ASSIST");
{
  let es = empty(newEndless(1)); const E = edgesHere(es), start = E.laneRight + HALF_W + 0.2, mid = (E.laneRight + E.right) / 2;
  es = { ...es, me: { ...es.me, off: start } };
  let always = true;
  for (let n = 0; n < 6 / DT && !es.end; n++) { es = enTick(empty(es), { steer: 0, slider: slider(es, 30), signal: null }); always &&= onShoulder(es.world.course, es.me); }
  check(!es.end && always && es.me.off > start + 0.1 && Math.abs(es.me.off - mid) < Math.abs(start - mid), `hands off from ${start.toFixed(1)} m (the shoulder's middle ${mid.toFixed(1)} m): after 6 s at ${es.me.off.toFixed(2)} m, on the shoulder throughout`);
}

console.log("6. TRAFFIC KEEPS OUT");
{
  let es = newEndless(2), ei = { v: 0 }, worstN = 0, ticks = 0, seen = new Set();
  for (let n = 0; n < 180 / DT; n++) {
    es = enTick(es, { steer: es.end ? 0 : steerTo(es, 0, ei), slider: es.end ? -1 : slider(es, 27), signal: null });
    const on = es.world.actors.filter((a) => !a.player && a.route && onShoulder(es.world.course, a));
    for (const a of on) seen.add(a.id);
    worstN = Math.max(worstN, on.length); ticks++;
  }
  check(ticks * DT >= 180 && worstN === 0, `over ${(ticks * DT).toFixed(0)} s of traffic${es.end ? ` (the player's run ended "${es.end.why}"; the traffic went on)` : ""} no car was wholly on the shoulder outside a box (${seen.size} cars ever)`);
}

console.log("7. THE PAINT");
{
  const b = L.bounds, ground = groundFor(L, { cell: 20 });
  const rec = () => {
    const log = []; let cur = [], last = null; const st = { strokeStyle: "", lineWidth: 1 }, f = (x) => Math.round(x * 1e3) / 1e3;
    const ctx = new Proxy(st, { get: (t, p) => (p in t ? t[p] : (...a) => {
      if (p === "beginPath") { cur = []; last = null; } else if (p === "moveTo") last = [f(a[0]), f(a[1])];
      else if (p === "lineTo") { const q = [f(a[0]), f(a[1])]; if (last) cur.push(`${t.strokeStyle}|${last}|${q}`); last = q; }
      else if (p === "stroke") log.push(...cur);
    }), set: (t, p, v) => { t[p] = v; return true; } });
    return { ctx, log };
  };
  const r0 = hw[0], mid = r0.pts[Math.floor(r0.pts.length / 2)], i1 = Math.floor(r0.pts.length / 2) + 1, dir = Math.atan2(r0.pts[i1].y - mid.y, r0.pts[i1].x - mid.x) * 180 / Math.PI;
  const cam = { x: mid.x, y: mid.y, z: 0, heading: dir, lead: 20 };
  const statics = (roads) => ({ roads: roads.map((road) => ({ road, cars: [] })), terrain: terrain({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h, cell: 20, ground }), sidewalks: sidewalksOf(L), stops: [], props: [] });
  const draw = (roads, batch) => { const r = rec(); drawFrame(r.ctx, { w: 395, h: 527 }, { ...statics(roads), junctions: [], cam, rot: 0, k: 6, tilt: false, actors: [], t: 0, lights: {} }, { batchMarkings: batch }); return r.log.join("\n"); };
  for (const batch of [true, false]) {
    const real = draw(L.roads, batch), atOuter = draw(L.roads.map((r) => (r.edgeR ? { ...r, edgeR: r.right } : r)), batch), none = draw(L.roads.map((r) => (r.edgeR ? { ...r, edgeR: undefined } : r)), batch);
    check(real.length > 0 && atOuter === none && real !== none, `${batch ? "batched" : "one at a time"}: the edge line follows edgeR (painted at the outer edge it matches the old paint; at edgeR it differs)`);
  }
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
