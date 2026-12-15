/* =====================================================================
   THE SHOULDER ON THE ENDLESS HIGHWAY, IN PATCHES (map/shoulder.js, game/endless.js). Jay, 14 December: "the road needs a wider shoulder, to allow the player an option to pass when the lanes are all
   occupied. This isn't a penalty for now"; then, having driven a 3.6 m shoulder the whole way round: "This ends up just feeling like a completely free lane to drive in, needs to be narrower and maybe
   less constant, or alternate which shoulder has space. The idea is that it will sometimes be there to bail out the player but they shouldn't rely on it".
     1. THE MAP: the Endless loop's shoulder is patches taking turns right and left round the loop, covering 20-45% of it, each narrower than the first (3.6 m) and at least the widest body; the drawn
        edge on each side is the patch's width beyond where the lanes end (`edgeL`, `edgeR`) at full width, nothing outside a patch, and between on a taper (shoulderAt). A two-way road's shoulder and a
        malformed patch are dropped with a warning.
     2. A LAP, TAKING EVERY PATCH: on an empty loop the default car holds the middle lane, holds the lane beside the next patch, moves onto it while it is full width for the next 60 m and back before it narrows, a whole lap: the
        run does not end, the speed never drops (no grass drag), it is on the shoulder both sides, and whenever it is the traffic is told it is in no lane (the actor is `offLane`).
     3. ROOM: the rig centred on a right patch and on a left one is wholly on it (sim/drive.js onShoulder); with its centre on the lane line it is not.
     4. THE OUTER EDGE: on a patch, 0.3 m inside its outer edge is on the road and 1 m past it ends the run "road"; where there is no patch, 1 m past the lanes' edge ends it.
     5. THE ASSIST: hands off the wheel wholly on a patch, either side, the lane assist pulls the car toward the patch's middle, not back into the lane.
     6. NOT A LANE TO LIVE IN: a car held where the patch was, past its end, runs off the road and the run ends "road" after the patch narrows.
     7. TRAFFIC KEEPS OUT: 180 s of traffic with the player in a lane (if its run ends, the traffic goes on round it): no traffic car is ever wholly on the shoulder outside an intersection's box.
     8. THE PAINT (Classic, iso/draw.js): the white and yellow edge lines are drawn where the lanes end, not at the asphalt's edge, on a right patch and a left one; batched and one at a time.
        The 3D road (three/world.js) reads `edgeL` and `edgeR` the same way and is seen in the screens check, which needs `three`.
   Sabotage (14 December): the yellow edge drawn at the outer edge in draw.js's batched paint fails 8 ("left patch, batched"); the assist's left-side aim removed (player.js) fails 5 ("left: hands off"). Usage: node tools/verify-shoulder.mjs
   ===================================================================== */
import { loadMap, groundFor } from "../src/map/load.js";
import { emptyMap, road, LANE } from "../src/map/format.js";
import { newEndless, enTick, endlessMap, SHOULDER, SHOULDER_TAPER } from "../src/game/endless.js";
import { yawRateFor, sliderFor, HALF_W } from "../src/sim/player.js";
import { poseOnGraph, approachAlong, exitAlong } from "../src/sim/graph.js";
import { DT } from "../src/sim/crossing.js";
import { roadEdges, onShoulder, shoulderOn } from "../src/sim/drive.js";
import { shoulderAt } from "../src/map/shoulder.js";
import { RIG } from "../src/sim/rig.js";
import { VEHICLES } from "../src/sim/traffic.js";
import { CARS, inputsOf } from "../src/game/cars.js";
import { sidewalksOf } from "../src/map/sidewalks.js";
import { terrain } from "../src/iso/road.js";
import { drawFrame } from "../src/iso/draw.js";

let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const alongOf = (r) => r.pts.reduce((out, p, i) => (out.push(i ? out[i - 1] + dist(r.pts[i - 1], p) : 0), out), []);

console.log("1. THE MAP");
const M = endlessMap(), L = loadMap(M);
const loop = L.roads.filter((r) => /^loop-\d+$/.test(r.id)).sort((a, b) => +a.id.slice(5) - +b.id.slice(5)), others = L.roads.filter((r) => !loop.includes(r));
const patches = loop.flatMap((r) => (r.shoulder ?? []).map((p) => ({ ...p, road: r.id })));
const sides = patches.map((p) => p.side), lapLen = loop.reduce((t, r) => t + alongOf(r).at(-1), 0), cover = patches.reduce((t, p) => t + p.to - p.from, 0);
check(patches.length >= 4 && sides.every((sd, i) => sd !== sides[(i + 1) % sides.length]), `${patches.length} patches round the loop, taking turns: ${sides.map((x) => x[0].toUpperCase()).join(" ")} (and back to the first)`);
check(cover / lapLen >= 0.2 && cover / lapLen <= 0.45 && loop.some((r) => !r.shoulder), `they cover ${(100 * cover / lapLen).toFixed(0)}% of the ${(lapLen / 1000).toFixed(1)} km loop (20-45%), and ${loop.filter((r) => !r.shoulder).length} pieces have none`);
check(others.every((r) => !r.shoulder && !r.edgeR && !r.edgeL), `the ${others.length} ramp pieces have none`);
const widest = Math.max(...Object.values(VEHICLES).map((v) => v.width), RIG.tractor.width, RIG.trailer.width, 2 * HALF_W);
check(patches.every((p) => p.width === SHOULDER) && SHOULDER < 3.6 && SHOULDER >= widest, `each is ${SHOULDER} m wide: narrower than the first shoulder (3.6 m), and at least the widest body (${widest} m)`);
{
  let worst = 0, fullR = 0, fullL = 0, none = 0;
  for (const r of loop) {
    const al = alongOf(r);
    al.forEach((a, i) => {
      const want = shoulderAt(r.shoulder, a), gotR = r.edgeR ? dist(r.right[i], r.edgeR[i]) : 0, gotL = r.edgeL ? dist(r.left[i], r.edgeL[i]) : 0;
      worst = Math.max(worst, Math.abs(gotR - want.right), Math.abs(gotL - want.left));
      if (want.right === SHOULDER) fullR++; if (want.left === SHOULDER) fullL++; if (!want.right && !want.left) none++;
    });
  }
  check(worst < 1e-6 && fullR > 0 && fullL > 0 && none > 0, `the drawn edge is the patch's width beyond where the lanes end at every point, taper included (worst error ${worst.toExponential(1)} m; ${fullR} points full right, ${fullL} full left, ${none} with none)`);
}
{
  const p = { side: "right", from: 100, to: 400, width: 2, taper: 50 };
  const w = [90, 125, 150, 300, 375, 410].map((a) => shoulderAt([p], a).right);
  check(w.join() === "0,1,2,2,1,0" && shoulderAt([p], 200).left === 0, `a patch opens over its taper, holds its width and closes: ${w.join(", ")} m at 90, 125, 150, 300, 375 and 410 m`);
}
{
  const two = emptyMap("t"); two.roads.push({ ...road({ id: "a", kind: "collector", points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], lanes: 1 }), shoulder: [{ side: "right", from: 0, to: 200, width: 3 }] });
  const T = loadMap(two);
  check(T.warnings.some((w) => w.code === "shoulder-two-way") && T.roads.every((r) => !r.shoulder && !r.edgeR), `a shoulder on a two-way road is dropped with a warning`);
  const bad = emptyMap("t"); bad.roads.push({ ...road({ id: "b", kind: "collector", oneWay: true, points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], lanes: 1 }), shoulder: [{ side: "up", from: 0, to: 200, width: 3 }, { side: "left", from: 0, to: 200, width: 3 }] });
  const B = loadMap(bad);
  check(B.warnings.some((w) => w.code === "shoulder-bad") && B.roads[0].shoulder?.length === 1 && B.roads[0].edgeL && !B.roads[0].edgeR, `a malformed patch is dropped with a warning; the good one beside it kept`);
}

/* A steering controller toward a lateral target (the probe's: feed-forward on the road's curvature, PI on the offset, D on the heading). */
const ZETA = 0.9;
const steerTo = (es, target, ei, WN = 0.7) => {
  const { me, world } = es, v = Math.max(me.v, 5), wmax = Math.max(0.02, yawRateFor(1, v)), kd = (2 * ZETA * WN) / wmax, kp = (WN * WN) / (wmax * v);
  const h0 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0, h1 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s + 15).rot ?? h0;
  const kappa = (((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI) / 180 / 15, err = Math.max(-2, Math.min(2, (me.off ?? 0) - target));
  /* integrating only near the target: across a lane change the offset is rebased and a far target would wind it up */
  ei.v = Math.abs(err) < 0.5 ? Math.max(-40, Math.min(40, ei.v + err * DT)) : ei.v * 0.98;
  return Math.max(-1, Math.min(1, (kappa * v) / wmax - err * kp - ei.v * kp * WN * 0.3 - (me.psi ?? 0) * kd));
};
const lay = (es) => es.world.course.at[es.me.k].layout;
const edgesHere = (es, ahead = 0) => { const l = lay(es), P = l.paths[es.me.route]; return roadEdges(l.legs[es.me.s > P.clearAt ? P.to : P.from], LANE, shoulderOn(l, P, Math.min(P.length, es.me.s + ahead))); };
/* The shoulder's width each side, the narrowest over the next `ahead` m. */
const widthAhead = (es, ahead) => { const l = lay(es), P = l.paths[es.me.route]; let left = Infinity, right = Infinity; for (let d = 0; d <= ahead; d += 10) { const w = shoulderOn(l, P, Math.min(P.length, es.me.s + d)); left = Math.min(left, w.left); right = Math.min(right, w.right); } return { left, right }; };
const slider = (es, aim) => sliderFor(Math.max(-1.5, Math.min(1.2, (aim - es.me.v) * 0.6)), es.me.v, es.me.grade ?? 0, inputsOf(CARS[es.car], es.me.v).power, CARS[es.car].drag);
const empty = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => a.player) } });
/* A snapshot's car moved across to `off`, pointing along the road with the wheel straight: the snapshot may have caught it still moving across. */
const at = (es, off) => ({ ...es, me: { ...es.me, off, psi: 0, steer: 0 } });
const own = (es) => roadEdges(lay(es).legs[lay(es).paths[es.me.route].from]);

const snaps = {};
console.log("\n2. A LAP, TAKING EVERY PATCH");
{
  let es = empty(newEndless(1)), ei = { v: 0 }, n = 0, onR = 0, onL = 0, flagged = 0, on = 0, minV = Infinity, run = 0;
  const lap = lapLen / 30 + 20;
  /* Where the car is round the loop (road, metres along it), and the next patch from there: the lane on that side is held between patches, so a patch is a lane and a half away. */
  const where = (es) => { const l = lay(es), P = l.paths[es.me.route], out = es.me.s > P.clearAt, leg = l.legs[out ? P.to : P.from], along = (out ? exitAlong : approachAlong)(es.world.course, es.me.k ?? 0, es.me.route, es.me.s); return along == null ? null : { road: +leg.road.slice(5), along }; };
  const nextPatch = (w) => patches.find((p) => +p.road.slice(5) > w.road || (+p.road.slice(5) === w.road && p.to > w.along)) ?? patches[0];
  /* A straight stretch: the road turns less than a degree over the next 150 m (the lane assist alone does not hold a bend; that is the same with no shoulder). */
  const straight = (es) => { const P = lay(es).paths[es.me.route], h = (s) => poseOnGraph(es.world.course, es.me.k ?? 0, es.me.route, Math.min(P.length, s)).rot ?? 0, d = Math.abs(((h(es.me.s + 150) - h(es.me.s) + 540) % 360) - 180); return d < 1; };
  let np = patches[0];
  const visited = new Set();
  for (; n < lap / DT && !es.end; n++) {
    const A = widthAhead(es, 60), E = own(es), here = edgesHere(es), w = where(es);
    if (w) np = nextPatch(w);
    /* onto a patch that is full width for the next 60 m, its middle; otherwise the lane beside the next patch */
    const target = A.right >= SHOULDER - 1e-9 ? E.laneRight + SHOULDER / 2 : A.left >= SHOULDER - 1e-9 ? E.laneLeft - SHOULDER / 2 : np.side === "right" ? E.laneRight - LANE / 2 : E.laneLeft + LANE / 2;
    if (A.right >= SHOULDER - 1e-9 && widthAhead(es, 120).right >= SHOULDER - 1e-9 && !snaps.right && onShoulder(es.world.course, es.me) && straight(es)) snaps.right = es;
    if (A.left >= SHOULDER - 1e-9 && widthAhead(es, 120).left >= SHOULDER - 1e-9 && !snaps.left && onShoulder(es.world.course, es.me) && straight(es)) snaps.left = es;
    if (!snaps.none && n * DT > 5 && here.right === here.laneRight && here.left === here.laneLeft && widthAhead(es, 100).right === 0 && widthAhead(es, 100).left === 0) snaps.none = es;
    const steer = steerTo(es, target, ei, 1.5);
    es = enTick(empty(es), { steer, slider: slider(es, 30), signal: null });
    if (n * DT > 5) minV = Math.min(minV, es.me.v);
    if (onShoulder(es.world.course, es.me)) { on++; (es.me.off > 0 ? onR++ : onL++); const w2 = where(es); if (w2) visited.add(`${w2.road}|${es.me.off > 0 ? "right" : "left"}|${patches.find((p) => +p.road.slice(5) === w2.road && p.from <= w2.along && p.to >= w2.along && p.side === (es.me.off > 0 ? "right" : "left"))?.from}`); if (es.world.actors.find((a) => a.player && !a.shadow)?.offLane) flagged++; }
  }
  check(!es.end && n * DT >= lap - 1, `a whole lap (${lap.toFixed(0)} s), onto each patch and back off before it closes: ${es.end ? `ended "${es.end.why}" at ${(n * DT).toFixed(1)} s` : "no end"}`);
  check(minV * 3.6 >= 105, `no drag: the speed never fell below ${(minV * 3.6).toFixed(0)} km/h (aimed at 108, at least 105)`);
  check(onR * DT >= 15 && onL * DT >= 15 && visited.size === patches.length && !es.end, `wholly on ${visited.size} of the ${patches.length} patches, ${(onR * DT).toFixed(0)} s on the right and ${(onL * DT).toFixed(0)} s on the left (every patch, and at least 15 s each side)`);
  check(on > 0 && flagged === on, `whenever wholly on it the traffic sees the car in no lane: offLane on ${flagged} of ${on} ticks`);
}
console.log("\n3. ROOM");
{
  for (const side of ["right", "left"]) {
    const es = snaps[side];
    if (!es) { check(false, `the lap found a full-width ${side} patch to stand the rig on`); continue; }
    const rig = newEndless(1, { car: "rig" }).me, E = own(es), mid = side === "right" ? E.laneRight + SHOULDER / 2 : E.laneLeft - SHOULDER / 2, line = side === "right" ? E.laneRight : E.laneLeft;
    const me = { ...es.me, body: rig.body, off: mid };
    check(!!me.body && onShoulder(es.world.course, me) && !onShoulder(es.world.course, { ...me, off: line }), `the rig centred on a ${side} patch is wholly on it; with its centre on the lane line it is not`);
  }
}

console.log("\n4. THE OUTER EDGE");
for (const side of ["right", "left"]) {
  const es = snaps[side];
  if (!es) { check(false, `a ${side} patch to test`); continue; }
  const E = edgesHere(empty(es)), sg = side === "right" ? 1 : -1, outer = side === "right" ? E.right : E.left;
  const inside = enTick(empty(at(es, outer - sg * 0.3)), { steer: 0, slider: 0, signal: null });
  const past = enTick(empty(at(es, outer + sg * 1)), { steer: 0, slider: 0, signal: null });
  check(!inside.end && past.end?.why === "road", `${side} patch: 0.3 m inside its outer edge ${inside.end?.why ?? "on the road"}; 1 m past it ${past.end?.why ?? "no end"}`);
}
{
  const es = snaps.none;
  if (!es) check(false, "a stretch with no shoulder to test");
  else {
    const E = own(es), right = enTick(empty(at(es, E.laneRight + 1)), { steer: 0, slider: 0, signal: null }), left = enTick(empty(at(es, E.laneLeft - 1)), { steer: 0, slider: 0, signal: null });
    check(right.end?.why === "road" && left.end?.why === "road", `with no patch: 1 m past the lanes' right edge ${right.end?.why ?? "no end"}, past their left edge ${left.end?.why ?? "no end"}`);
  }
}

console.log("\n5. THE ASSIST");
for (const side of ["right", "left"]) {
  let es = snaps[side];
  if (!es) { check(false, `a ${side} patch to test`); continue; }
  const E = own(es), sg = side === "right" ? 1 : -1, line = side === "right" ? E.laneRight : E.laneLeft, start = line + sg * (HALF_W + 0.2), mid = line + sg * SHOULDER / 2;
  es = empty(at(es, start));
  let always = true;
  for (let n = 0; n < 3 / DT && !es.end; n++) { es = enTick(empty(es), { steer: 0, slider: slider(es, 30), signal: null }); always &&= onShoulder(es.world.course, es.me); }
  check(!es.end && always && sg * (es.me.off - start) > 0.05 && Math.abs(es.me.off - mid) < Math.abs(start - mid), `${side}: hands off from ${start.toFixed(1)} m (the patch's middle ${mid.toFixed(1)} m): after 3 s at ${es.me.off.toFixed(2)} m, on the shoulder throughout`);
}

console.log("\n6. NOT A LANE TO LIVE IN");
for (const side of ["right", "left"]) {
  let es = snaps[side];
  if (!es) { check(false, `a ${side} patch to test`); continue; }
  const E = own(es), hold = side === "right" ? E.laneRight + SHOULDER / 2 : E.laneLeft - SHOULDER / 2;
  es = empty(at(es, hold));
  let ei = { v: 0 }, n = 0, lastW = SHOULDER;
  for (; n < 30 / DT && !es.end; n++) { lastW = edgesHere(es)[side === "right" ? "right" : "left"]; lastW = Math.abs(lastW - (side === "right" ? E.laneRight : E.laneLeft)); es = enTick(empty(es), { steer: steerTo(es, hold, ei), slider: slider(es, 30), signal: null }); }
  check(es.end?.why === "road" && lastW < SHOULDER, `${side}: held where the patch was, the car ran off the road ("${es.end?.why ?? "no end"}" after ${(n * DT).toFixed(1)} s, with ${lastW.toFixed(2)} m of shoulder left there)`);
}

console.log("\n7. TRAFFIC KEEPS OUT");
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

console.log("\n8. THE PAINT");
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
  const site = (side) => { const p = patches.find((q) => q.side === side), r = loop.find((q) => q.id === p.road), al = alongOf(r), i = al.findIndex((a) => a >= (p.from + p.to) / 2); return { r, i }; };
  const statics = (roads) => ({ roads: roads.map((road) => ({ road, cars: [] })), terrain: terrain({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h, cell: 20, ground }), sidewalks: sidewalksOf(L), stops: [], props: [] });
  for (const side of ["right", "left"]) {
    const { r, i } = site(side), mid = r.pts[i], dir = (Math.atan2(r.pts[i + 1].y - mid.y, r.pts[i + 1].x - mid.x) * 180) / Math.PI, cam = { x: mid.x, y: mid.y, z: 0, heading: dir, lead: 20 };
    const key = side === "right" ? "edgeR" : "edgeL";
    const draw = (roads, batch) => { const rr = rec(); drawFrame(rr.ctx, { w: 395, h: 527 }, { ...statics(roads), junctions: [], cam, rot: 0, k: 6, tilt: false, actors: [], t: 0, lights: {} }, { batchMarkings: batch }); return rr.log.join("\n"); };
    for (const batch of [true, false]) {
      const real = draw(L.roads, batch), atOuter = draw(L.roads.map((q) => (q[key] ? { ...q, [key]: q[side] } : q)), batch), none = draw(L.roads.map((q) => (q[key] ? { ...q, [key]: undefined } : q)), batch);
      check(real.length > 0 && atOuter === none && real !== none, `${side} patch, ${batch ? "batched" : "one at a time"}: the ${side === "right" ? "white" : "yellow"} edge line follows ${key} (painted at the outer edge it matches the old paint; at ${key} it differs)`);
    }
  }
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
