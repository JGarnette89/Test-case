/* =====================================================================
   POTHOLES ON ENDLESS (src/game/potholes.js; endless.js enTick and withLowCam; three/world.js potholesOf; HighwayRun's jolt; audio.js's thump. Jay, 18 December 2026: "some road hazards like potholes and
   construction zones would add some flavor to the driving experience"; he picked potholes after the hills).
   Expectations are restated here in the check, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. WHERE THEY ARE: the lane sections' loop has a pothole about every EVERY m, the same every time; none near a junction; each in a whole lane where there are two or more, in one wheel's track,
        inside the road's edges; and a run meets several in its first three minutes.
     2. A WHEEL IN, A JOLT: a wheel that drops into one costs the car JOLT_DV, counted once however long it stays in; the same tick with no potholes costs nothing; a run that drives over them is slower for it.
     3. THE BOUNCE: the drawn jolt drops the car first, stays within its size, and is over.
     4. DRAWN ON THE ROAD: the 3D world draws every pothole, lying just over the road surface at its grade, inside the road's edges.
     5. ONLY WITH THE LOW CAMERA: a run without it has none.
   Usage: node tools/verify-potholes.mjs [sections, e.g. 2 4]
   ===================================================================== */
import { potholes, holeHits, joltOf } from "../src/game/potholes.js";
import { sectionsLoop, junctions, LAP } from "../src/game/sections.js";
import { newEndless, withLowCam, enTick, endlessMap } from "../src/game/endless.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { buildWorld } from "../src/game/three/world.js";
import { DT } from "../src/sim/crossing.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);

const EVERY = 450;            // m [restated: potholes.js EVERY]
const CLEAR = 150;            // m from a junction [restated: potholes.js CLEAR]
const LANE_W = 3.6;           // m [restated: map/format.js LANE]
const WHEEL = 0.75;           // m from the lane's centre [restated: potholes.js WHEEL]
const HALF_WID = 0.7;         // m [restated: potholes.js HALF_WID]
const JOLT_DV = 1.4;          // m/s a wheel [restated: potholes.js JOLT_DV]
const JOLT_M = 0.09;          // m [restated: potholes.js JOLT_M]
const LIFT = [0.03, 0.06];    // m the drawn pothole lies over the road surface: over the road's own lines (three/world.js lays them 0.012 and 0.024 over it) with room, and not standing off it [restated: POT_LIFT 0.045; instrument: the road's points are 4 m apart]
const EARLY_M = 5000, EARLY_N = 3;   // m a run covers in its first three minutes at 100 km/h [D], and potholes it meets in them at least [invented, for Jay]
const TOL = 1e-6;

const map = sectionsLoop(), L = loadMap(map), J = junctions(), P = potholes();
const loopRoads = L.roads.filter((r) => /^lanes-/.test(r.id));
const wrap = (u) => ((u % LAP) + LAP) % LAP;
/* the road's centreline and edges at (x, y): the nearest loaded segment, between its points */
const segs = loopRoads.flatMap((r) => r.pts.slice(1).map((b, i) => ({ r, i, a: r.pts[i], b })));
function roadAt(x, y) {
  let best = Infinity, o = null;
  for (const g of segs) {
    const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - g.a.x) * dx + (y - g.a.y) * dy) / l2)), d = Math.hypot(x - g.a.x - dx * t, y - g.a.y - dy * t);
    if (d < best) { best = d; const lerp = (p, q) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); o = { z: (g.a.z ?? 0) + ((g.b.z ?? 0) - (g.a.z ?? 0)) * t, left: lerp(g.r.left[g.i], g.r.left[g.i + 1]), right: lerp(g.r.right[g.i], g.r.right[g.i + 1]) }; }
  }
  return o;
}

/* ---------------------------------------------------------------- 1. WHERE THEY ARE */
if (on(1)) {
  console.log("1. WHERE THEY ARE");
  console.log(`     case arose: ${P.length} potholes round a lap of ${(LAP / 1000).toFixed(1)} km`);
  check(P.length >= (LAP / EVERY) * 0.6 && P.length <= LAP / EVERY + 1, `about one every ${EVERY} m (${P.length}, between ${Math.ceil((LAP / EVERY) * 0.6)} and ${Math.floor(LAP / EVERY + 1)})`);
  const again = JSON.stringify(potholes());
  check(again === JSON.stringify(P), "the same potholes every time");
  const near = P.filter((p) => J.some((j) => Math.abs(wrap(p.u - j.u + LAP / 2) - LAP / 2) < CLEAR));
  console.log(`     case arose: ${J.length} junctions; the nearest pothole to one is ${Math.min(...P.map((p) => Math.min(...J.map((j) => Math.abs(wrap(p.u - j.u + LAP / 2) - LAP / 2))))).toFixed(0)} m from it`);
  check(near.length === 0, `no pothole within ${CLEAR} m of a junction`);
  let badTrack = 0, outside = 0, fewLanes = 0;
  for (const p of P) {
    const r = roadAt(p.x, p.y), w = Math.hypot(r.right.x - r.left.x, r.right.y - r.left.y), lanes = Math.floor(w / LANE_W + 0.05);
    const across = ((p.x - r.left.x) * (r.right.x - r.left.x) + (p.y - r.left.y) * (r.right.y - r.left.y)) / w;   // from the left edge
    const fromCentre = across - (Math.floor(across / LANE_W) + 0.5) * LANE_W;
    if (Math.abs(Math.abs(fromCentre) - WHEEL) > 0.02) badTrack++;
    if (across - HALF_WID < -1e-6 || across + HALF_WID > lanes * LANE_W + 1e-6) outside++;
    if (lanes < 2) fewLanes++;
  }
  console.log(`     case arose: the potholes' lanes: ${[...new Set(P.map((p) => `${p.lane + 1} of ${p.lanes}`))].sort().join(", ")}`);
  check(badTrack === 0, `every pothole is in a wheel's track, ${WHEEL} m from its lane's centre (${badTrack} not)`);
  check(outside === 0, `every pothole lies inside the road's whole lanes (${outside} not)`);
  check(fewLanes === 0, `none where the road has fewer than two lanes (${fewLanes})`);
  const es = newEndless(2, { car: "gt", sections: true }), startRoad = String(es.me.route).split("|")[0], u0 = J[map.roads.findIndex((r) => r.id === startRoad)].u + es.me.s;
  const early = P.filter((p) => wrap(p.u - u0) < EARLY_M);
  console.log(`     case arose: a run starts at u ${u0.toFixed(0)}; in its first ${EARLY_M} m it passes ${early.length} potholes`);
  check(early.length >= EARLY_N, `a run passes at least ${EARLY_N} potholes in its first three minutes`);
}

/* ---------------------------------------------------------------- 2. A WHEEL IN, A JOLT */
if (on(2)) {
  console.log("\n2. A WHEEL IN, A JOLT");
  /* pure: a pose whose front left wheel sits in a pothole, then the same pose a tick later still in it */
  const p = P[0], h = p.h, wid = 1.8 / 2 - 0.15, fx = 4.5 * 0.35;
  const pose = { x: p.x - Math.cos(h) * fx + Math.sin(h) * -wid * -1, y: p.y - Math.sin(h) * fx - Math.cos(h) * -wid * -1, heading: (h * 180) / Math.PI };
  const first = holeHits(P, pose, []), second = holeHits(P, pose, first.now);
  console.log(`     case arose: a car placed with a wheel over ${p.id}: ${first.now.length} wheel(s) in it`);
  check(first.dropped >= 1 && first.now.length === first.dropped, "a wheel that drops in is counted");
  check(second.dropped === 0 && second.now.length === first.now.length, "a wheel that stays in is not counted again");
  /* in a run: every tick a wheel drops in, the same tick with the potholes taken away is faster by JOLT_DV a wheel */
  let ticks = 0, wheels = 0, worst = 0, passes = 0, overCount = 0, lostTotal = 0;
  for (const seed of [1, 3, 5]) {
    let es = withLowCam(newEndless(seed, { car: "gt", sections: true })); const d = swimmer(), dNo = swimmer();
    let byHole = new Map();
    for (let i = 0; i < 180 / DT && !es.end; i++) {
      const inp = d(es), next = enTick(es, inp);
      const dropped = (next.holes?.n ?? 0) - (es.holes?.n ?? 0);
      if (dropped > 0) {
        const alt = enTick({ ...es, potholes: [] }, inp);
        const lost = alt.me.v - next.me.v; worst = Math.max(worst, Math.abs(lost - JOLT_DV * dropped)); ticks++; wheels += dropped; lostTotal += lost;
        for (const k of next.holes.in.filter((k) => !(es.holes?.in ?? []).includes(k))) { const id = k.split(":")[0]; byHole.set(id, (byHole.get(id) ?? 0) + 1); }
      }
      es = next;
    }
    for (const [, n] of byHole) { passes++; if (n > 4) overCount++; }
  }
  console.log(`     case arose: 3 runs of 3 minutes: ${wheels} wheels dropped into ${passes} potholes on ${ticks} ticks, ${(lostTotal * 3.6).toFixed(1)} km/h lost in all`);
  check(ticks >= 3, "the runs drive into potholes");
  check(worst <= TOL, `each such tick costs JOLT_DV a wheel against the same tick with no potholes (worst ${worst.toExponential(1)} off)`);
  check(overCount === 0, "no pothole costs more than four wheels' worth on one pass");
  /* a tick with no wheel in one costs nothing */
  let es = withLowCam(newEndless(2, { car: "gt", sections: true })); const d = swimmer(); let quiet = 0, diff = 0;
  for (let i = 0; i < 20 / DT; i++) { const inp = d(es), next = enTick(es, inp); if ((next.holes?.n ?? 0) === (es.holes?.n ?? 0)) { const alt = enTick({ ...es, potholes: [] }, inp); diff = Math.max(diff, Math.abs(alt.me.v - next.me.v)); quiet++; } es = next; }
  check(quiet > 100 && diff <= TOL, `a tick with no wheel dropping in costs nothing (${quiet} ticks, ${diff.toExponential(1)} off)`);
}

/* ---------------------------------------------------------------- 3. THE BOUNCE */
if (on(3)) {
  console.log("\n3. THE BOUNCE");
  let lo = 0, hi = 0; for (let t = 0; t <= 0.6; t += 0.005) { const j = joltOf(t, 2); lo = Math.min(lo, j); hi = Math.max(hi, j); }
  console.log(`     the bounce of two wheels: from ${lo.toFixed(3)} m to ${hi.toFixed(3)} m over 0.6 s`);
  check(joltOf(0, 1) < 0, "a wheel dropping in kicks the car down first");
  check(lo >= -2 * JOLT_M - TOL && hi <= 2 * JOLT_M + TOL, `the bounce stays within ${2 * JOLT_M} m`);
  check(joltOf(0.7, 1) === 0 && joltOf(null, 1) === 0 && joltOf(-0.1, 1) === 0, "it is over after 0.6 s, and nothing before a pothole or with none");
}

/* ---------------------------------------------------------------- 4. DRAWN ON THE ROAD */
if (on(4)) {
  console.log("\n4. DRAWN ON THE ROAD");
  const ld = loadMap(endlessMap(0.12, { sections: true })), sc = { loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] };
  const W = buildWorld({ ...sc, potholes: P }), mesh = W.group.children.find((o) => o.userData?.kind === "pothole");
  const q = mesh?.geometry.attributes.position;
  check(W.potholes === P.length && mesh?.userData.n === P.length, `the world draws every pothole (${W.potholes} of ${P.length})`);
  let lo = Infinity, hi = -Infinity, out = 0;
  for (let i = 0; i < (q?.count ?? 0); i += 3) {
    const x = q.getX(i), y = q.getZ(i), r = roadAt(x, y), gap = q.getY(i) - r.z;
    lo = Math.min(lo, gap); hi = Math.max(hi, gap);
    const w = Math.hypot(r.right.x - r.left.x, r.right.y - r.left.y), across = ((x - r.left.x) * (r.right.x - r.left.x) + (y - r.left.y) * (r.right.y - r.left.y)) / w;
    if (across < -1e-6 || across > w + 1e-6) out++;
  }
  console.log(`     case arose: ${q?.count ?? 0} vertices on roads from ${Math.min(...P.map((p) => p.z)).toFixed(0)} to ${Math.max(...P.map((p) => p.z)).toFixed(0)} m; over the road by ${lo.toFixed(3)} to ${hi.toFixed(3)} m`);
  check(lo >= LIFT[0] && hi <= LIFT[1], `every pothole lies ${LIFT[0]} to ${LIFT[1]} m over the road surface, at its grade`);
  check(out === 0, `every pothole lies inside the road's edges (${out} vertices outside)`);
  check(mesh?.material.polygonOffset && mesh.material.polygonOffsetFactor < 0, "drawn in front of the road by the depth test's offset");
  const N = buildWorld(sc);
  check(N.potholes === 0 && !N.group.children.some((o) => o.userData?.kind === "pothole"), "a scene with no potholes draws none");
}

/* ---------------------------------------------------------------- 5. ONLY WITH THE LOW CAMERA */
if (on(5)) {
  console.log("\n5. ONLY WITH THE LOW CAMERA");
  let es = newEndless(1, { car: "gt", sections: true }); const d = swimmer();
  for (let i = 0; i < 60 / DT && !es.end; i++) es = enTick(es, d(es));
  console.log(`     case arose: a run of ${(es.dist / 1000).toFixed(1)} km without the low camera, over the loop the potholes lie on`);
  check(!es.potholes && !es.holes, "a run without the low camera has no potholes and no jolts");
  check(withLowCam(newEndless(1, { car: "gt", sections: true })).potholes?.length === P.length, "with it, the run has them all");
}

console.log(`\n${failed ? `FAILED: ${failed}` : "ALL PASSED"}`);
process.exit(failed ? 1 : 0);
