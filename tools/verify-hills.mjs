/* =====================================================================
   HILLS ON ENDLESS (src/game/sections.js HILLS; three/world.js landOf; three/view.js applyLowView; three/actors.js; Jay, 18 December 2026: "Look into if the road can rise and dip,
   I was driving today and that was a huge part of the experience").
   Expectations are restated here in the check, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. THE MAP: the lane sections' loop loads with no slope flattened, it climbs and descends at real highway grades by tens of metres (Jay, 18 December, on the first test build:
        "Didn't see a single rise or dip in a few minutes of play"), a run meets several of them in its first three minutes, and the loaded road follows the hills.
     2. LEVEL JUNCTIONS: every join, lane drop, exit and entrance, and the road LEVEL m either side of it, is level (map/highway.js: every junction on level ground): no grade there,
        though a junction may stand on a plateau above or below the start's level; the interchange, its ramps and the bends stay at the start's level.
     3. NEVER A BLIND CREST: from the low camera, a stopped car's roof shows over every crest at least as far ahead as the haze starts for the slowest-stopping car in the worst weather
        (lowcam.js hazeFor), so the haze's promise holds on the hills. The case arises: the crests do hide the road beyond that.
     4. YOUR CAR FEELS IT: the player's grade (sim/player.js stepPlayer's gradeAt) on the steepest climb is that ramp's own grade and is zero on the level, and holding the pedal it slows up a climb.
     5. THE LAND: the 3D ground follows the land, stays far enough under every lane of the road that it never shows through it, and a flat map keeps its one flat plane.
     6. THE CAMERA: the low camera looks up a climb and down over a crest, and never stands lower than LOW_UP over the land under it.
     7. THE CARS: a car pitches with the road under it; a wreck rides the land; on a flat map nothing pitches.
     8. THE ROADSIDE (Jay, 18 December, on the second test build: "buildings along the road are underground", and "dots moving across the terrain"): no building stands lower than the drawn land
        anywhere under its footprint, and a lot's yard lies on the land, drawn in front of it by the depth test's offset rather than lifted into a step the post pass outlines in crawling dots.
     9. THE HEADLIGHTS (Jay, 18 December: "The headlights seem to be cutting out when between lanes"): a beam that leaves its route's line, as the player's does changing lanes, lies on the road surface up a climb,
        not on a level line at the nose's height that runs under the road.
   Usage: node tools/verify-hills.mjs [sections, e.g. 3 5]
   ===================================================================== */
import * as THREE from "three";
import { sectionsLoop, junctions, heightAt, hillsOf, gradeOf as rampGrade, LAP } from "../src/game/sections.js";
import { newEndless } from "../src/game/endless.js";
import { endlessMap } from "../src/game/endless.js";
import { hazeFor } from "../src/game/lowcam.js";
import { CARS } from "../src/game/cars.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { stepPlayer, newPlayer } from "../src/sim/player.js";
import { DT } from "../src/sim/crossing.js";
import { buildWorld } from "../src/game/three/world.js";
import { applyLowView } from "../src/game/three/view.js";
import { newActors, updateActors } from "../src/game/three/actors.js";
import { testLoop } from "../src/map/samples.js";
import { beamsOf } from "../src/game/beam.js";
import { withLowCam, enTick } from "../src/game/endless.js";
import { driverPose, carriedPlayer } from "../src/sim/drive.js";
import { swimmer } from "./lib/endless-drive.mjs";

/* A loaded road's centreline at s m: x, y, z and heading in degrees (the loaded road's own points, linearly, as the sim's paths take them). */
function poseAt(r, s) {
  const { pts, at } = r, t = Math.max(0, Math.min(r.length, s));
  let i = 1; while (i < at.length - 1 && at[i] < t) i++;
  const a = pts[i - 1], b = pts[i], f = Math.min(1, (t - at[i - 1]) / (at[i] - at[i - 1] || 1));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * f, heading: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);

const LEVEL = 150;              // m kept level either side of a junction [restated: sections.js LEVEL]
const LEVEL_TOL = 0.01;         // m [instrument]
const MIN_RISE = 30;            // m: a climb or a descent worth the name [invented, for Jay: the first test build's 4 to 9 m went unseen]
const MIN_GRADE = 0.06;         // the steepest climb at least this [invented, for Jay: a real highway's steep grade is 5 to 7%; the first build's 3% went unseen]
const MAX_GRADE = 0.09;         // and no ramp steeper [invented: past 8 to 9% a freeway grade is a mountain road's]
const EARLY_M = 5000;           // m: what a run covers in its first three minutes at 100 km/h [D: 3 x 60 x 27.8]
const EARLY_N = 3;              // hills a run meets in that stretch, at least [invented, for Jay: "a few minutes of play"]
const LOW_UP = 3, LOW_BACK = 9; // the low camera [restated: lowcam.js LOW_CAM]
const OBJECT = 1.0;             // m: the height of a stopped car that must show [restated: sections.js SIGHT_OBJECT]
const WEATHERS = [null, "rain", "snow", "fog", "heavy"];   // [restated: conditions.js]
const LAND_UNDER = 0.3;         // m the land must stay under the road surface, at least [instrument: rendered, at 8 cm the grass showed through the road in a dip 100 to 200 m ahead]
const YARD_STEP = 0.08;         // m a yard may stand off the drawn land [instrument: at 15 cm its edge was outlined in dots; the land's triangles and the yard's 5 m squares part by a few cm]
const PITCH_TOL = 0.004;
const TURN_OFF = 12;            // degrees: a lane change's nose off its lane, past beam.js OFF_ROUTE_DEG 8 [restated]
const BEAM_TOL = 0.1;           // m [instrument: the road's points are 4 m apart]        // rad [instrument: the land's grid is 20 m, the road's points 4 m]

const map = sectionsLoop();
const L = loadMap(map);
const wrap = (u) => ((u % LAP) + LAP) % LAP;
const loopRoads = L.roads.filter((r) => /^lanes-/.test(r.id));
const RAMPS = hillsOf();
/* The loaded road a place on the loop is on (the raw map's roads run in the junctions' order), and how far along it. */
const roadAt = (u0) => { const J = junctions(), u = wrap(u0 - J[0].u) + J[0].u; const i = J.findIndex((j, n) => j.u <= u && u < (n + 1 < J.length ? J[n + 1].u : J[0].u + LAP)); return { road: L.roads.find((r) => r.id === map.roads[i].id), s: u - J[i].u }; };
/* The steepest climb and the steepest descent, and the roads their middles are on. */
const signed = (h) => Math.sign(h.rise) * rampGrade(h);   // sections.js gradeOf gives the grade's size
const TOP = RAMPS.reduce((a, b) => (signed(b) > signed(a) ? b : a));
const DOWN = RAMPS.reduce((a, b) => (signed(b) < signed(a) ? b : a));
const crestRoad = roadAt(TOP.at + TOP.length / 2), downRoad = roadAt(DOWN.at + DOWN.length / 2);

/* ---------------------------------------------------------------- 1. THE MAP */
if (on(1)) {
  console.log("1. THE MAP");
  check(L.ok !== false && !L.error, `the sections map loads (${map.roads.length} roads)`);
  const warns = JSON.stringify(L.warnings ?? []);
  const crests = RAMPS.filter((h) => h.rise >= MIN_RISE).length, dips = RAMPS.filter((h) => h.rise <= -MIN_RISE).length;
  const zs = loopRoads.flatMap((r) => r.pts.map((p) => p.z));
  console.log(`     case arose: ${crests} climbs and ${dips} descents of ${MIN_RISE} m or more; the loaded loop runs from ${Math.min(...zs).toFixed(1)} m to ${Math.max(...zs).toFixed(1)} m`);
  check(crests >= 3 && dips >= 3, `the loop has at least three climbs and three descents of ${MIN_RISE} m or more`);
  const grades = RAMPS.map(signed), steep = Math.max(...grades.map(Math.abs));
  console.log(`     the ramps' grades: ${grades.map((g) => (g * 100).toFixed(1) + "%").join(", ")}`);
  check(grades.every((g) => Number.isFinite(g)) && steep >= MIN_GRADE, `the steepest ramp is a real highway's steep grade (${(steep * 100).toFixed(1)}%, at least ${MIN_GRADE * 100}%)`);
  check(steep <= MAX_GRADE, `no ramp is steeper than ${MAX_GRADE * 100}%`);
  /* where a run starts (every seed starts at the same place on the loop), and the hills it meets in its first EARLY_M m */
  const hs = newEndless(2, { car: "gt", sections: true }), startRoad = String(hs.me.route).split("|")[0];
  const u0 = junctions()[map.roads.findIndex((r) => r.id === startRoad)].u + hs.me.s;
  const early = RAMPS.filter((h) => { const d = wrap(h.at - u0); return d < EARLY_M && Math.abs(h.rise) >= MIN_RISE; });
  console.log(`     case arose: a run starts at u ${u0.toFixed(0)} (road ${startRoad}); in its first ${EARLY_M} m it meets ${early.length} hills of ${MIN_RISE} m or more (${early.map((h) => (h.rise > 0 ? "+" : "") + h.rise).join(", ")} m)`);
  check(early.length >= EARLY_N, `a run meets at least ${EARLY_N} hills in its first three minutes`);
  check(!/grade-clamped/.test(warns), "no slope was flattened by the loader (every grade under its cap)");
  check(Math.min(...zs) <= -MIN_RISE && Math.max(...zs) >= MIN_RISE, "the loaded road goes below and above the level by a hill's height");
  /* the loaded points sit at heightAt of their own u: find u from the first point of each road by its junction */
  const J = junctions();
  let worst = 0, n = 0;
  J.forEach((j, i) => {
    const b = i + 1 < J.length ? J[i + 1].u : J[0].u + LAP, raw = map.roads[i];
    raw.points.forEach((p, k) => { const u = Math.min(j.u + 4 * k, b); worst = Math.max(worst, Math.abs(p.z - heightAt(u))); n++; });
  });
  check(n > 1000 && worst < 0.01, `every raw road point is at the loop's height for its place (${n} points, worst ${worst.toFixed(4)} m)`);
}

/* ---------------------------------------------------------------- 2. LEVEL JUNCTIONS */
if (on(2)) {
  console.log("\n2. LEVEL JUNCTIONS");
  const J = junctions();
  let worst = 0, n = 0;
  for (const j of J) for (let d = -LEVEL; d <= LEVEL; d += 5) { const u = j.u + d; n++; worst = Math.max(worst, Math.abs(heightAt(u) - heightAt(j.u)) * (onStraight(u) ? 1 : 0)); }
  const heights = [...new Set(J.map((j) => heightAt(j.u).toFixed(1)))];
  console.log(`     case arose: ${J.length} junctions, ${n} points within ${LEVEL} m of them; the junctions stand at ${heights.join(", ")} m`);
  check(heights.length >= 3, "the junctions stand at several heights (the level ground between hills is not all one level)");
  check(worst <= LEVEL_TOL, `every junction and ${LEVEL} m either side of it is level (worst ${worst.toFixed(4)} m off the junction's own height)`);
  /* every explicit join node at the height of the loaded road under it */
  const nodeOff = (map.nodes ?? []).map((q) => { let best = Infinity, z = 0; for (const r of L.roads) for (const p of r.pts) { const d = Math.hypot(p.x - q.at.x, p.y - q.at.y); if (d < best) { best = d; z = p.z ?? 0; } } return Math.abs(q.at.z - z); });
  check(nodeOff.length > 0 && Math.max(...nodeOff) <= LEVEL_TOL, `every explicit join node is at its road's height (${nodeOff.length} nodes)`);
  const ramps = map.roads.filter((r) => /^(off|on)-/.test(r.id)).flatMap((r) => r.points.map((p) => Math.abs(p.z)));
  const ends = [3300, 4000, 0, 7000, 7000 + Math.PI * 600, 14000 + Math.PI * 600].map((u) => Math.abs(heightAt(u)));   // [restated: sections.js the exit, the entrance, and the bends' ends]
  check(ramps.length > 0 && Math.max(...ramps, ...ends) <= LEVEL_TOL, `the interchange, its ramps (${ramps.length} points) and the bends' ends are at the start's level`);
}
function onStraight(u) { u = wrap(u); return u < 7000 || (u >= 7000 + Math.PI * 600 && u < 14000 + Math.PI * 600); }   // [restated: sections.js STRAIGHT 7000, BEND_R 600]

/* ---------------------------------------------------------------- 3. NEVER A BLIND CREST */
if (on(3)) {
  console.log("\n3. NEVER A BLIND CREST");
  let need = 0, who = "";
  for (const id of Object.keys(CARS)) for (const w of WEATHERS) { const h = hazeFor(id, w); if (h.start > need) { need = h.start; who = `${id} in ${w ?? "clear"}`; } }
  console.log(`     the haze starts at most ${need} m ahead (${who}): a stopped car must show that far over any crest`);
  /* the first distance ahead at which a stopped car's roof is hidden by the road between, from the camera LOW_BACK behind and LOW_UP over the car at u0 */
  const hiddenAt = (u0, upTo) => {
    const ex = u0 - LOW_BACK, ez = heightAt(u0) + LOW_UP;
    for (let d = 5; d <= upTo; d += 5) {
      const ox = u0 + d, oz = heightAt(ox) + OBJECT;
      for (let s = ex + 2; s < ox; s += 2) if (heightAt(s) > ez + ((oz - ez) * (s - ex)) / (ox - ex)) return d;
    }
    return Infinity;
  };
  let worst = Infinity, at = 0, blinds = 0;
  for (let u0 = 0; u0 < LAP; u0 += 5) { const d = hiddenAt(u0, 600); if (d < Infinity) blinds++; if (d < worst) { worst = d; at = u0; } }
  console.log(`     case arose: from ${blinds} places round the lap a crest hides the road within 600 m; the nearest hidden car is ${worst} m ahead (at u ${at})`);
  check(blinds > 50, "the crests do hide the road beyond them");
  check(worst >= need, `no crest hides a stopped car nearer than the haze starts (nearest hidden ${worst} m, need ${need} m)`);
}

/* ---------------------------------------------------------------- 4. YOUR CAR FEELS IT */
if (on(4)) {
  console.log("\n4. YOUR CAR FEELS IT");
  /* the loaded road with the tallest crest on it, and a level one */
  const top = TOP, hilly = crestRoad.road;   // the steepest climb's road
  const zMax = (r) => Math.max(...r.pts.map((p) => p.z));
  const gradeOf = (r, s) => { const zAt = (q) => poseAt(r, Math.max(0, Math.min(r.length, q))).z ?? 0; return (zAt(s + 2) - zAt(s - 2)) / 4; };
  let gmax = 0; for (let s = 0; s < hilly.length; s += 5) gmax = Math.max(gmax, Math.abs(gradeOf(hilly, s)));
  const expect = rampGrade(top);
  console.log(`     case arose: road ${hilly.id} climbs to ${zMax(hilly).toFixed(1)} m; its steepest grade ${(gmax * 100).toFixed(2)}%, the crest's own ${(expect * 100).toFixed(2)}%`);
  check(Math.abs(gmax - expect) < 0.003, "the player's grade on the steepest climb is the ramp's own");
  const flat = loopRoads.find((r) => Math.max(...r.pts.map((p) => Math.abs(p.z))) < 0.01);
  let fmax = 0; for (let s = 0; s < (flat?.length ?? 0); s += 5) fmax = Math.max(fmax, Math.abs(gradeOf(flat, s)));
  check(flat && fmax < 1e-6, `on a level road the grade is zero (${flat?.id})`);
  /* hold the same pedal up the climb and on the level, from the same speed: the climb ends slower */
  const climbS = (() => { let best = 0, at = 0; for (let s = 0; s < hilly.length; s += 5) { const g = gradeOf(hilly, s); if (g > best) { best = g; at = s; } } return at; })();
  const run = (road, s0) => { let me = { ...newPlayer(0, 0, 0), s: s0, v: 27.8 }; for (let i = 0; i < Math.round(5 / DT); i++) me = stepPlayer(me, { steer: 0, slider: 0.3 }, road, poseAt, DT); return me.v; };
  const vUp = run(hilly, Math.max(0, climbS - 70)), vFlat = run(flat, 50);
  console.log(`     after 5 s at a steady pedal from 100 km/h: ${(vUp * 3.6).toFixed(1)} km/h up the climb, ${(vFlat * 3.6).toFixed(1)} on the level`);
  check(vUp < vFlat - 0.5, "the climb slows your car");
}

/* ---------------------------------------------------------------- 5. THE LAND */
const sceneOf = (raw) => { const ld = loadMap(raw); return { loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }; };
const hillWorld = on(5) || on(6) || on(7) || on(8) ? buildWorld(sceneOf(endlessMap(0.12, { sections: true }))) : null;
if (on(5)) {
  console.log("\n5. THE LAND");
  const W = hillWorld, ground = W.group.children.find((o) => o.userData?.kind === "ground");
  const verts = ground?.geometry.attributes.position.count ?? 0;
  check(W.land && verts > 1000, `the ground is a mesh that follows the land (${verts} vertices)`);
  /* every lane, every 2 m along every loop road, and the road's edges: the land under the surface */
  let worst = Infinity, n = 0, offAt = null;
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  ground.updateMatrixWorld(true);
  for (const r of L.roads.filter((q) => /^lanes-/.test(q.id))) {
    for (let s = 0; s < r.length; s += 2) {
      const p = poseAt(r, s), h = (p.heading * Math.PI) / 180, half = r.width / 2;
      for (const o of [-half, -half / 2, 0, half / 2, half]) {
        const x = p.x - Math.sin(h) * o, y = p.y + Math.cos(h) * o;
        if (n % 7 === 0) { from.set(x, (p.z ?? 0) + 50, y); ray.set(from, down); const hit = ray.intersectObject(ground, false)[0]; if (hit) { const gap = (p.z ?? 0) - hit.point.y; if (gap < worst) { worst = gap; offAt = { road: r.id, s, o }; } } }
        n++;
      }
    }
  }
  const zs = L.roads.flatMap((r) => r.pts.map((q) => q.z));
  console.log(`     case arose: ${n} points across the lanes, a road from ${Math.min(...zs).toFixed(1)} to ${Math.max(...zs).toFixed(1)} m; the mesh read under every 7th`);
  check(worst >= LAND_UNDER, `the land never shows through the road (closest ${worst.toFixed(3)} m under it${offAt ? `, road ${offAt.road} at ${offAt.s} m, ${offAt.o.toFixed(1)} m across` : ""})`);
  /* the land rises and falls with the road: 10 m past the edge, halfway along the hilltop the tallest climb ends on, it is near the road's height, not the start's level */
  const i = RAMPS.reduce((a, b, n) => (b.to > RAMPS[a].to ? n : a), 0), TALL = RAMPS[i], next = RAMPS[(i + 1) % RAMPS.length];
  const uTop = (TALL.at + TALL.length + next.at) / 2, top = roadAt(uTop), cr = top.road, peak = poseAt(cr, top.s);
  const hd = (peak.heading * Math.PI) / 180, side = cr.width / 2 + 10;
  const beside = W.groundAt(peak.x - Math.sin(hd) * side, peak.y + Math.cos(hd) * side);
  console.log(`     the top of the tallest climb at u ${uTop.toFixed(0)}: road ${peak.z.toFixed(2)} m, the land 10 m past its edge ${beside.toFixed(2)} m`);
  check(peak.z > MIN_RISE && Math.abs(beside - peak.z) < 0.5, "the land beside a hilltop stands at the road's height (an embankment, not a road in the air)");
  /* a level map keeps the old plane */
  const flatRaw = { ...testLoop(), roads: testLoop().roads.map((r) => ({ ...r, points: r.points.map((p) => ({ ...p, z: 0 })) })), nodes: (testLoop().nodes ?? []).map((nd) => ({ ...nd, at: { ...nd.at, z: 0 } })) };
  const F = buildWorld(sceneOf(flatRaw)), fg = F.group.children.find((o) => o.userData?.kind === "ground");
  check(!F.land && fg && fg.geometry.attributes.position.count === 4, "a level map keeps its one flat ground plane");
}

/* ---------------------------------------------------------------- 6. THE CAMERA */
if (on(6)) {
  console.log("\n6. THE CAMERA");
  const W = hillWorld, cam = new THREE.PerspectiveCamera(72, 1, 0.5, 1000), size = { w: 412, h: 915 };
  /* the camera's forward y (up is +) halfway up the steepest climb and halfway down the steepest descent, with the land and without it */
  const look = (at, s, ground) => { const p = poseAt(at, s); applyLowView(cam, { car: p, heading: p.heading, size, ...(ground ? { ground: W.groundAt } : {}) }); const f = new THREE.Vector3(); cam.getWorldDirection(f); return { f: f.y, camY: cam.position.y, under: W.groundAt(cam.position.x, cam.position.z) }; };
  const up = look(crestRoad.road, crestRoad.s, true), down = look(downRoad.road, downRoad.s, true), flatLook = look(crestRoad.road, crestRoad.s, false);
  console.log(`     the camera's forward (up +): climbing ${up.f.toFixed(4)}, descending ${down.f.toFixed(4)}; without the land ${flatLook.f.toFixed(4)}`);
  check(up.f > flatLook.f + 0.01, "on a climb the camera looks up the road");
  check(down.f < flatLook.f - 0.01, "going down the camera looks down the road");
  let low = Infinity; for (const { road } of [crestRoad, downRoad]) for (let s = 0; s < road.length; s += 5) { const c = look(road, s, true); low = Math.min(low, c.camY - c.under); }
  check(low >= LOW_UP - 0.1, `the camera never stands lower than ${LOW_UP} m over the land under it (lowest ${low.toFixed(2)} m)`);
}

/* ---------------------------------------------------------------- 7. THE CARS */
if (on(7)) {
  console.log("\n7. THE CARS");
  const W = hillWorld, road = crestRoad.road;
  let steep = 0, sAt = 0; for (let s = 5; s < road.length - 5; s += 5) { const g = (poseAt(road, s + 2).z - poseAt(road, s - 2).z) / 4; if (g > steep) { steep = g; sAt = s; } }
  const p = poseAt(road, sAt), A = newActors(new THREE.Group()); A.groundAt = W.standAt;   // as three/stage.js sets it (REVISED 23 December 2026: the road's own height, world.standAt, and the land past its edge; verify-climbs 10)
  updateActors(A, [{ id: "c", kind: "car", x: p.x, y: p.y, z: p.z, heading: p.heading, length: 4.5, width: 1.8 }], 0);
  const pitch = A.byId.get("c").root.rotation.z;
  console.log(`     case arose: a car on a ${(steep * 100).toFixed(2)}% climb; its pitch ${pitch.toFixed(4)} rad, the road's ${Math.atan(steep).toFixed(4)}`);
  check(Math.abs(pitch - Math.atan(steep)) < PITCH_TOL, "the car pitches with the road");
  /* a wreck slid 12 m off the road's line keeps the height it crashed at in the sim; drawn, it rides the road it is on */
  const on12 = poseAt(road, sAt + 12), off = { x: p.x + 12 * Math.cos((p.heading * Math.PI) / 180), y: p.y + 12 * Math.sin((p.heading * Math.PI) / 180) };
  updateActors(A, [{ id: "w", kind: "car", x: off.x, y: off.y, z: p.z, heading: p.heading, length: 4.5, width: 1.8, wrecked: true }], 0.1);
  const wy = A.byId.get("w").root.position.y, land = on12.z;
  console.log(`     a wreck 12 m on from where it crashed: crash height ${p.z.toFixed(2)} m, the road there ${land.toFixed(2)} m, drawn at ${wy.toFixed(2)} m`);
  check(Math.abs(land - p.z) > 0.2 && Math.abs(wy - land) < 0.02, "a wreck is drawn on the road where it lies, not at the height it crashed at");
  const B = newActors(new THREE.Group());
  updateActors(B, [{ id: "c", kind: "car", x: 0, y: 0, z: 0, heading: 30, length: 4.5, width: 1.8 }], 0);
  check(B.byId.get("c").root.rotation.z === 0, "where the land is flat, nothing pitches");
}

/* ---------------------------------------------------------------- 8. THE ROADSIDE */
if (on(8)) {
  console.log("\n8. THE ROADSIDE");
  const W = hillWorld ?? buildWorld(sceneOf(endlessMap(0.12, { sections: true })));
  const ground = W.group.children.find((o) => o.userData?.kind === "ground"); ground.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  const drawn = (x, y) => { from.set(x, 500, y); ray.set(from, down); const hit = ray.intersectObject(ground, false)[0]; return hit ? hit.point.y : null; };
  const built = W.surroundings.lots.filter((l) => l.foot);
  let worst = Infinity, at = null, sloped = 0;
  for (const l of built) {
    const hs = l.foot.map((p) => drawn(p.x, p.y)).filter((h) => h != null);
    if (hs.length < 4) continue;
    if (Math.max(...hs) - Math.min(...hs) > 0.5) sloped++;
    const gap = l.base - Math.max(...hs); if (gap < worst) { worst = gap; at = l; }
  }
  console.log(`     case arose: ${built.length} buildings, ${sloped} of them on land that rises or falls more than 0.5 m under their footprint`);
  check(sloped >= 10, "buildings stand on sloping land");
  check(worst >= 0, `no building's base is under the drawn land at any corner of its footprint (lowest ${worst.toFixed(3)} m over it${at ? `, at ${at.F.x.toFixed(0)}, ${at.F.y.toFixed(0)}` : ""})`);
  const yards = W.surroundings.meshes.filter((m) => m.material?.polygonOffset);
  let far = 0, n = 0;
  for (const m of yards) { const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i += 9) { const h = drawn(q.getX(i), q.getZ(i)); if (h == null) continue; n++; if (q.getY(i) < h + 0.3) far = Math.max(far, Math.abs(q.getY(i) - h)); } }
  console.log(`     case arose: ${yards.length} yard meshes drawn by the depth test's offset; ${n} of their points read against the land`);
  check(yards.length > 0 && yards.every((m) => m.material.polygonOffsetFactor < 0 && m.material.polygonOffsetUnits < 0), "the yards are drawn in front of the land by the depth test's offset");
  check(n > 1000 && far <= YARD_STEP, `a yard's ground-level points lie within ${YARD_STEP} m of the drawn land (furthest ${far.toFixed(3)} m)`);
}

/* ---------------------------------------------------------------- 9. THE HEADLIGHTS */
if (on(9)) {
  console.log("\n9. THE HEADLIGHTS");
  /* the road surface's height under (x, y): the nearest loaded centreline, between its points */
  const segs = loopRoads.flatMap((r) => r.pts.slice(1).map((b, i) => [r.pts[i], b]));
  const roadZ = (x, y) => { let best = Infinity, z = 0; for (const [a, b] of segs) { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)), d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t); if (d < best) { best = d; z = (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * t; } } return z; };
  /* the player 9 s into a run, on the first climb, its nose turned off its lane as in a lane change */
  let es = withLowCam(newEndless(2, { car: "gt", sections: true })); const drive = swimmer();
  for (let i = 0; i < 9 / DT; i++) es = enTick(es, drive(es));
  const w = es.world, me = w.actors.find((a) => a.player), pose = { id: me.id, ...driverPose(carriedPlayer(me, 0), w.course), player: true };
  const b = beamsOf(w, [{ ...pose, heading: (pose.heading ?? 0) + TURN_OFF }])[0];
  let worst = 0, level = 0;
  for (const q of b.pts) { const z = roadZ(q.x, q.y); worst = Math.max(worst, Math.abs(q.z - z)); level = Math.max(level, Math.abs(b.pts[0].z - z)); }
  console.log(`     case arose: the beam of a car turned ${TURN_OFF} degrees off its lane is drawn ${b.mode === "heading" ? "off its route" : "on its route"}, ${b.pts.length} points; along it the road rises ${level.toFixed(2)} m over the nose`);
  check(b.mode === "heading" && level > 1, "the beam leaves its route on a climb");
  check(worst <= BEAM_TOL, `every point of it lies on the road surface (furthest ${worst.toFixed(3)} m off it)`);
}

console.log(`\n${failed ? `FAILED: ${failed}` : "ALL PASSED"}`);
process.exit(failed ? 1 : 0);
