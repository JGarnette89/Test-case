/* =====================================================================
   WORK ZONES ON ENDLESS (src/game/sections.js ZONES and zonesOf; endless.js inWorkZone and the "cones" end; three/world.js zonesDrawn; potholes.js keeps out of them. Jay, 18 December 2026: "some road
   hazards like potholes and construction zones would add some flavor to the driving experience"; 20 December: "Build construction zones").
   Expectations are restated here in the check, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. WHERE THEY ARE: the lane sections' loop has a zone; it takes one lane away and gives it back where the road next adds lanes; a run meets it in its first few minutes.
     2. A LOWER LIMIT: the zone's roads, and only they on the loop, carry the zone's limit, and the sim reads it there; the traffic through it drives near it, slower than the limit around it.
     3. DRAWN: the closed lane's pavement beside the open road, barrels along the open road's edge from where the lane narrows to where it opens, and the signs before it, its limit among them.
     4. INTO THE BARRELS: a run that leaves the road in the zone ends "cones", with its own words; one that leaves it elsewhere still ends "road".
     5. NO POTHOLES IN IT: the zone is its own hazard.
     6. OUT THE OTHER END: runs that drive into a zone drive on out of it, past where the lane opens again.
   Usage: node tools/verify-zones.mjs [sections, e.g. 2 4]
   ===================================================================== */
import { zonesOf, sectionsLoop, junctions, LAP } from "../src/game/sections.js";
import { newEndless, enTick, endlessMap, inWorkZone, END_WORDS } from "../src/game/endless.js";
import { potholes } from "../src/game/potholes.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { limitAt } from "../src/sim/graph.js";
import { driverPose } from "../src/sim/drive.js";
import { buildWorld } from "../src/game/three/world.js";
import { DT } from "../src/sim/crossing.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);

const ZONE_KMH = 80;           // km/h through a zone [restated: sections.js ZONE_KMH]
const LANE_W = 3.6;            // m [restated: map/format.js LANE]
const OPEN = 800;              // m the closed lane stays open before it narrows [restated: sections.js ZONE_OPEN]
const BARREL_OUT = 0.45;       // m from the open road's edge to a barrel's centre [restated: three/world.js BARREL_OUT]
const BARREL_GAP = 16;         // m between barrels at most, after the taper [instrument: BARREL_EVERY 12 m, laid on the road's 5 m points]
const EARLY_S = 240;           // s: a run meets the first zone inside its first four minutes [invented, for Jay]
const WARN_M = 250;            // m: the ROAD WORK AHEAD sign stands at least this far before the lane narrows, and before the zone's limit starts [invented, for Jay: about 10 s at the limit]
const TRAFFIC_OVER = 1.06;     // the traffic's median speed in the zone, of its limit, at most [invented: measured 73 to 81 km/h on seeds 1 to 3, 20 December, with the zone after the start; the rest of the loop's traffic 98 to 101]
const SIGNS = 4;               // a zone's signs: ROAD WORK AHEAD, its limit, RIGHT LANE CLOSED, END ROAD WORK [restated: three/world.js zonesDrawn]

const Z = zonesOf(), map = sectionsLoop(), L = loadMap(map), J = junctions();
const wrap = (u) => ((u % LAP) + LAP) % LAP;
const loopRoads = L.roads.filter((r) => /^lanes-/.test(r.id));
const zoneRoads = new Set(Z.flatMap((z) => z.roads));
/* where (x, y) is along the loop: the nearest point of a loop road, as { u, at (m along that road), road, d (m off its centreline) } */
const segs = loopRoads.flatMap((r) => r.pts.slice(1).map((b, i) => ({ r, i, a: r.pts[i], b })));
const startU = new Map(J.map((j, n) => [map.roads[n].id, j.u]));
function uOf(x, y) {
  let o = null;
  for (const g of segs) {
    const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - g.a.x) * dx + (y - g.a.y) * dy) / l2)), d = Math.hypot(x - g.a.x - dx * t, y - g.a.y - dy * t);
    if (!o || d < o.d) { const at = g.r.at[g.i] + t * (g.r.at[g.i + 1] - g.r.at[g.i]), id = g.r.id.split("#")[0]; o = { d, at, road: id, u: (startU.get(id) ?? NaN) + at }; }
  }
  return o;
}
/* drive a run with the swimmer until it is a zone's road, OPEN + 200 m in (past its taper), or `maxS` s; answers the run */
function toZone(seed, maxS = 300) {
  let es = newEndless(seed, { car: "gt", sections: true }); const d = swimmer();
  for (let i = 0; i < maxS / DT && !es.end; i++) {
    es = enTick(es, d(es));
    if (i % 10 === 0 && inWorkZone(es, es.me)) { const p = driverPose(es.me, es.world.course), q = uOf(p.x, p.y); if (q.at > OPEN + 200) break; }
  }
  return es;
}

/* ---------------------------------------------------------------- 1. WHERE THEY ARE */
if (on(1)) {
  console.log("1. WHERE THEY ARE");
  console.log(`     case arose: ${Z.length} zone(s): ${Z.map((z) => `u ${z.u0.toFixed(0)} to ${z.u1.toFixed(0)}, ${z.lanes} lanes open, roads ${z.roads.join(" ")}`).join("; ")}`);
  check(Z.length >= 1, "the loop has a work zone");
  for (const z of Z) {
    const i = J.findIndex((j) => j.kind === "close" && Math.abs(j.u - z.u0) < 1e-6), before = J[(i - 1 + J.length) % J.length], after = J.find((j) => j.kind === "add" && Math.abs(wrap(j.u) - wrap(z.u1)) < 1e-6);
    console.log(`     case arose: before it ${before.lanes} lanes, in it ${z.lanes}, after it ${after?.lanes}`);
    check(z.lanes === before.lanes - 1, `the zone at u ${z.u0.toFixed(0)} takes one lane away (${before.lanes} to ${z.lanes})`);
    check(!!after && after.lanes > z.lanes, "and the road adds lanes again where it ends");
    const first = loadMap(map).roads.find((r) => r.id === z.roads[0]), w = (k) => Math.hypot(first.right[k].x - first.left[k].x, first.right[k].y - first.left[k].y);
    const k1 = first.at.findIndex((s) => s > OPEN + 150);
    console.log(`     case arose: its first road is ${w(0).toFixed(1)} m wide where it starts and ${w(k1).toFixed(1)} m at ${first.at[k1]} m`);
    check(Math.abs(w(0) - (z.lanes + 1) * LANE_W) < 0.05 && Math.abs(w(k1) - z.lanes * LANE_W) < 0.05, "the closed lane is open where the zone starts and gone after its taper");
  }
  /* a run's start, and how long until it is at the zone's taper at the traffic's pace */
  let es = newEndless(2, { car: "gt", sections: true }); const d = swimmer(); let met = null;
  for (let i = 0; i < EARLY_S / DT && !es.end && met == null; i++) { es = enTick(es, d(es)); if (inWorkZone(es, es.me)) met = es.world.t - es.t0; }
  console.log(`     case arose: a run (seed 2) is on a zone's road ${met == null ? `not in its first ${EARLY_S} s (end ${es.end?.why ?? "none"})` : `${met.toFixed(1)} s in`}`);
  check(met != null && met < EARLY_S, `a run meets a zone in its first ${EARLY_S} s`);
}

/* ---------------------------------------------------------------- 2. A LOWER LIMIT */
if (on(2)) {
  console.log("\n2. A LOWER LIMIT");
  const kmh = (r) => r.speed ?? 0;   // a loaded road's speed is in km/h
  const inZone = loopRoads.filter((r) => zoneRoads.has(r.id.split("#")[0])), outZone = loopRoads.filter((r) => !zoneRoads.has(r.id.split("#")[0]));
  console.log(`     case arose: the zone's roads post ${[...new Set(inZone.map((r) => kmh(r).toFixed(0)))].join(", ")} km/h; the rest of the loop ${[...new Set(outZone.map((r) => kmh(r).toFixed(0)))].join(", ")}`);
  check(inZone.length > 0 && inZone.every((r) => Math.abs(kmh(r) - ZONE_KMH) < 0.5), `every road in a zone posts ${ZONE_KMH} km/h`);
  check(outZone.every((r) => kmh(r) > ZONE_KMH + 0.5), "no road outside one does");
  /* the sim's own reading, for the player at the start (on the road into the zone) and in it */
  let es = toZone(1); const d = swimmer(), seen = new Set();
  for (let i = 0; i < 20 / DT && !es.end; i++) { es = enTick(es, d(es)); if (inWorkZone(es, es.me)) seen.add(Math.round((limitAt(es.world.course, es.me) ?? 0) * 3.6)); }
  console.log(`     case arose: the sim's limit for the player in the zone read ${[...seen].join(", ")} km/h`);
  check(seen.size === 1 && seen.has(ZONE_KMH), `the sim reads ${ZONE_KMH} km/h for a car in the zone`);
  /* the traffic in the zone's stretch, after the taper */
  for (const seed of [1, 2, 3]) {
    let r = toZone(seed, 200); const dr = swimmer(), vs = [];   // from about 200 m past the taper, while the player drives on through the zone
    for (let i = 0; i < 30 / DT && !r.end; i++) {
      r = enTick(r, dr(r)); if (i % 20) continue;
      for (const c of r.world.actors) { if (c.player || c.crash) continue; const p = driverPose(c, r.world.course), q = uOf(p.x, p.y); if (q.d < 14 && zoneRoads.has(q.road) && q.at > OPEN + 150) vs.push(c.v * 3.6); }
    }
    vs.sort((x, y) => x - y); const med = vs[vs.length >> 1];
    console.log(`     case arose: seed ${seed}: ${vs.length} looks at cars in the zone after its taper, median ${med?.toFixed(0)} km/h (the run ${r.end ? `ended ${r.end.why}` : "went on"})`);
    check(vs.length > 50 && med <= ZONE_KMH * TRAFFIC_OVER, `seed ${seed}: the traffic drives near the zone's limit (median at most ${(ZONE_KMH * TRAFFIC_OVER).toFixed(0)} km/h)`);
  }
}

/* ---------------------------------------------------------------- 3. DRAWN */
if (on(3)) {
  console.log("\n3. DRAWN");
  const ld = loadMap(endlessMap(0.12, { sections: true })), sc = { loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] };
  const W = buildWorld({ ...sc, workZones: Z }), kids = W.group.children;
  const barrels = kids.find((o) => o.userData?.kind === "barrels"), strip = kids.find((o) => o.userData?.kind === "work-lane"), signs = kids.filter((o) => o.userData?.kind === "work-sign");
  console.log(`     case arose: drawn ${W.workZones.barrels} barrels, ${W.workZones.signs} signs (${signs.map((s) => s.userData.text).join(" / ")}), closed lane ${strip ? "yes" : "no"}`);
  check(!!strip, "the closed lane's pavement is drawn");
  /* the strip's triangles reach out to a whole lane past the open road at the zone's end */
  const z = Z[0], roads = z.roads.map((id) => ld.roads.find((r) => r.id === id));
  const last = roads.at(-1), k = last.pts.length - 2, lL = last.edgeL?.[k] ?? last.left[k], ax = last.right[k].x - lL.x, ay = last.right[k].y - lL.y, w = Math.hypot(ax, ay);
  const q = strip?.geometry.attributes.position; let reach = 0;
  if (q) for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getZ(i); if (Math.hypot(x - last.right[k].x, y - last.right[k].y) < 12) reach = Math.max(reach, ((x - lL.x) * ax + (y - lL.y) * ay) / w - w); }
  console.log(`     case arose: near the zone's end the pavement reaches ${reach.toFixed(2)} m past the open road's edge`);
  check(Math.abs(reach - LANE_W) < 0.1, `it is a whole lane (${LANE_W} m) beside the open road`);
  /* the barrels: every one just past the open road's edge, from the taper to the zone's end, none far apart after the taper */
  const at = barrels?.userData.at ?? [];
  let off = 0, inside = 0; const along = [];
  for (const p of at) {
    let best = null;
    for (const r of roads) for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.right[i], b = r.right[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
      const d = Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
      if (!best || d < best.d) { const nx = r.right[i].x - (r.edgeL?.[i] ?? r.left[i]).x, ny = r.right[i].y - (r.edgeL?.[i] ?? r.left[i]).y, nl = Math.hypot(nx, ny); best = { d, side: ((p.x - a.x) * nx + (p.y - a.y) * ny) / nl, u: z.u0 + roads.slice(0, roads.indexOf(r)).reduce((s, q) => s + q.length, 0) + r.at[i] + t * (r.at[i + 1] - r.at[i]) }; }
    }
    if (Math.abs(best.d - BARREL_OUT) > 0.05) off++;
    if (best.side < 0) inside++;
    along.push(best.u);
  }
  along.sort((a, b) => a - b);
  const gaps = along.slice(1).map((u, i) => u - along[i]).filter((g, i) => along[i] > z.u0 + OPEN + 100), maxGap = Math.max(...gaps);
  console.log(`     case arose: barrels from u ${along[0]?.toFixed(0)} to ${along.at(-1)?.toFixed(0)}; ${off} not ${BARREL_OUT} m out from the edge, ${inside} on the road; widest gap after the taper ${maxGap.toFixed(1)} m`);
  check(at.length > 0 && W.workZones.barrels === at.length && barrels.userData.n === at.length, `the barrels are drawn (${at.length})`);
  check(off === 0, `every barrel stands ${BARREL_OUT} m past the open road's edge`);
  check(inside === 0, "none stands on the road");
  check(along[0] >= z.u0 + OPEN - 1 && along[0] < z.u0 + OPEN + 30 && along.at(-1) > z.u1 - 30, "they run from where the lane starts to narrow to where it opens again");
  check(maxGap <= BARREL_GAP, `never more than ${BARREL_GAP} m apart after the taper`);
  check(signs.length === SIGNS && W.workZones.signs === SIGNS && signs.some((s) => s.userData.text === String(ZONE_KMH)), `its ${SIGNS} signs are drawn, its limit among them`);
  const ahead = signs.find((s) => /AHEAD/.test(s.userData.text)), au = ahead ? uOf(ahead.position.x, ahead.position.z).u : NaN;
  console.log(`     case arose: the ROAD WORK AHEAD sign is at u ${au.toFixed(0)}, ${(z.u0 + OPEN - au).toFixed(0)} m before the lane narrows`);
  check(z.u0 + OPEN - au >= WARN_M && au < z.u0, `the warning sign stands before the zone, at least ${WARN_M} m before the lane narrows`);
  const lim = signs.find((s) => s.userData.text === String(ZONE_KMH)), lu = lim ? uOf(lim.position.x, lim.position.z).u : NaN;
  console.log(`     case arose: the ${ZONE_KMH} sign is at u ${lu.toFixed(0)}, the zone's limit starts at u ${z.u0.toFixed(0)}`);
  check(Math.abs(lu - z.u0) <= 50, `the ${ZONE_KMH} sign stands where the limit starts (within 50 m)`);
  const N = buildWorld(sc);
  check(N.workZones.barrels === 0 && !N.group.children.some((o) => /barrels|work-/.test(o.userData?.kind ?? "")), "a scene with no zones draws none");
}

/* ---------------------------------------------------------------- 4. INTO THE BARRELS */
if (on(4)) {
  console.log("\n4. INTO THE BARRELS");
  check(typeof END_WORDS.cones === "string" && /barrel/i.test(END_WORDS.cones), `the end has its own words ("${END_WORDS.cones}")`);
  /* a push to the right after BIAS_AT s, from a run in a zone: the car leaves the road into the barrels */
  let es = toZone(1); const d = swimmer({ bias: 0.6 });
  for (let i = 0; i < 40 / DT && !es.end; i++) es = enTick(es, d(es));
  const p = driverPose(es.me, es.world.course);
  console.log(`     case arose: pushed right, the run ended "${es.end?.why}" at x ${p.x.toFixed(0)}, ${inWorkZone(es, es.me) ? "in" : "not in"} a zone`);
  check(es.end?.why === "cones", "leaving the road in a zone ends the run in the barrels");
  /* the same push, from where a run starts, before any zone */
  let far = newEndless(3, { car: "gt", sections: true });
  console.log(`     case arose: a run at its start is ${inWorkZone(far, far.me) ? "in" : "not in"} a zone`);
  check(!inWorkZone(far, far.me), "a run's start is not in a zone");
  const d1 = swimmer({ bias: 0.6 });
  for (let i = 0; i < 40 / DT && !far.end; i++) far = enTick(far, d1(far));
  console.log(`     case arose: pushed right there, it ended "${far.end?.why}"`);
  check(far.end?.why === "road" || far.end?.why === "edge", "leaving the road elsewhere ends it as before, not in the barrels");
}

/* ---------------------------------------------------------------- 5. NO POTHOLES IN IT */
if (on(5)) {
  console.log("\n5. NO POTHOLES IN IT");
  const P = potholes(), inside = P.filter((p) => Z.some((z) => wrap(p.u - z.u0) < z.u1 - z.u0));
  console.log(`     case arose: ${P.length} potholes round the lap; ${inside.length} between a zone's ends`);
  check(inside.length === 0, "none in a work zone");
}

/* ---------------------------------------------------------------- 6. OUT THE OTHER END */
if (on(6)) {
  console.log("\n6. OUT THE OTHER END");
  const z = Z[0], past = 200;   // m past where the lane opens again [instrument]
  let through = 0;
  for (const seed of [1, 2, 3]) {
    let es = toZone(seed); const d = swimmer(); let u = null;
    for (let i = 0; i < 120 / DT && !es.end; i++) { es = enTick(es, d(es)); if (i % 10) continue; const p = driverPose(es.me, es.world.course), q = uOf(p.x, p.y); u = q.u; if (q.road && !zoneRoads.has(q.road) && u > z.u1 + past && u < z.u1 + 2000) break; }
    const ok = !es.end && u > z.u1 + past;
    console.log(`     case arose: seed ${seed}: ${es.end ? `ended ${es.end.why}` : "on"} at u ${u?.toFixed(0)}`);
    if (ok) through++;
  }
  check(through === 3, `3 of 3 runs drive out of the zone, ${past} m past where the lane opens again (${through})`);
}

console.log(`\n${failed ? `FAILED: ${failed}` : "ALL PASSED"}`);
process.exit(failed ? 1 : 0);
