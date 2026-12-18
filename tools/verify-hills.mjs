/* =====================================================================
   HILLS ON ENDLESS (src/game/sections.js HILLS; three/world.js landOf; three/view.js applyLowView; three/actors.js; Jay, 18 December 2026: "Look into if the road can rise and dip,
   I was driving today and that was a huge part of the experience").
   Expectations are restated here in the check, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. THE MAP: the lane sections' loop loads with no slope flattened, its straights carry crests and dips of several metres, and the loaded road follows the hills.
     2. LEVEL JUNCTIONS: every join, lane drop, exit and entrance, and the road LEVEL m either side of it, is level (map/highway.js: every junction on level ground).
     3. NEVER A BLIND CREST: from the low camera, a stopped car's roof shows over every crest at least as far ahead as the haze starts for the slowest-stopping car in the worst weather
        (lowcam.js hazeFor), so the haze's promise holds on the hills. The case arises: the crests do hide the road beyond that.
     4. YOUR CAR FEELS IT: the player's grade (sim/player.js stepPlayer's gradeAt) climbs to about pi rise / length on a hill and is zero on the level, and holding the pedal it slows up a climb.
     5. THE LAND: the 3D ground follows the land, never shows through any lane of the road, and a flat map keeps its one flat plane.
     6. THE CAMERA: the low camera looks up a climb and down over a crest, and never stands lower than LOW_UP over the land under it.
     7. THE CARS: a car pitches with the road under it; a wreck rides the land; on a flat map nothing pitches.
   Usage: node tools/verify-hills.mjs [sections, e.g. 3 5]
   ===================================================================== */
import * as THREE from "three";
import { sectionsLoop, junctions, heightAt, HILLS, LAP } from "../src/game/sections.js";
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
const MIN_RISE = 4;             // m: a hill worth the name, crest or dip [invented, for Jay: "rise and dip"]
const LOW_UP = 3, LOW_BACK = 9; // the low camera [restated: lowcam.js LOW_CAM]
const OBJECT = 1.0;             // m: the height of a stopped car that must show [restated: sections.js SIGHT_OBJECT]
const WEATHERS = [null, "rain", "snow", "fog"];   // [restated: conditions.js]
const LAND_UNDER = 0.02;        // m the land must stay under the road surface, at least [instrument: z-fighting]
const PITCH_TOL = 0.004;        // rad [instrument: the land's grid is 20 m, the road's points 4 m]

const map = sectionsLoop();
const L = loadMap(map);
const wrap = (u) => ((u % LAP) + LAP) % LAP;
const loopRoads = L.roads.filter((r) => /^lanes-/.test(r.id));
/* The loaded road the tallest crest is on (the raw map's roads run in the junctions' order), and where on it the crest's top is. */
const TOP = HILLS.reduce((a, b) => (b.rise > a.rise ? b : a));
const crestRoad = (() => { const J = junctions(), u = TOP.at + TOP.length / 2; const i = J.findIndex((j, n) => j.u <= u && u < (n + 1 < J.length ? J[n + 1].u : J[0].u + LAP)); return { road: L.roads.find((r) => r.id === map.roads[i].id), s: u - J[i].u }; })();

/* ---------------------------------------------------------------- 1. THE MAP */
if (on(1)) {
  console.log("1. THE MAP");
  check(L.ok !== false && !L.error, `the sections map loads (${map.roads.length} roads)`);
  const warns = JSON.stringify(L.warnings ?? []);
  const crests = HILLS.filter((h) => h.rise >= MIN_RISE).length, dips = HILLS.filter((h) => h.rise <= -MIN_RISE).length;
  const zs = loopRoads.flatMap((r) => r.pts.map((p) => p.z));
  console.log(`     case arose: ${crests} crests and ${dips} dips of ${MIN_RISE} m or more; the loaded loop runs from ${Math.min(...zs).toFixed(1)} m to ${Math.max(...zs).toFixed(1)} m`);
  check(crests >= 3 && dips >= 3, "the loop has at least three crests and three dips");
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
  for (const j of J) for (let d = -LEVEL; d <= LEVEL; d += 5) { const u = j.u + d; n++; worst = Math.max(worst, Math.abs(heightAt(u)) * (onStraight(u) ? 1 : 0)); }
  console.log(`     case arose: ${J.length} junctions, ${n} points within ${LEVEL} m of them; the hills reach ${Math.max(...HILLS.map((h) => Math.abs(h.rise)))} m elsewhere`);
  check(worst <= LEVEL_TOL, `every junction and ${LEVEL} m either side of it is level (worst ${worst.toFixed(4)} m)`);
  const nodes = (map.nodes ?? []).map((q) => Math.abs(q.at.z));
  check(nodes.length > 0 && Math.max(...nodes) <= LEVEL_TOL, `every explicit join node is level (${nodes.length} nodes)`);
  const ramps = map.roads.filter((r) => /^(off|on)-/.test(r.id)).flatMap((r) => r.points.map((p) => Math.abs(p.z)));
  check(ramps.length > 0 && Math.max(...ramps) <= LEVEL_TOL, `the ramps are level (${ramps.length} points)`);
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
  const top = TOP, hilly = crestRoad.road;
  const zMax = (r) => Math.max(...r.pts.map((p) => p.z));
  const gradeOf = (r, s) => { const zAt = (q) => poseAt(r, Math.max(0, Math.min(r.length, q))).z ?? 0; return (zAt(s + 2) - zAt(s - 2)) / 4; };
  let gmax = 0; for (let s = 0; s < hilly.length; s += 5) gmax = Math.max(gmax, Math.abs(gradeOf(hilly, s)));
  const expect = (Math.PI * top.rise) / top.length;
  console.log(`     case arose: road ${hilly.id} climbs to ${zMax(hilly).toFixed(1)} m; its steepest grade ${(gmax * 100).toFixed(2)}%, the crest's own ${(expect * 100).toFixed(2)}%`);
  check(Math.abs(gmax - expect) < 0.003, "the player's grade on the tallest crest is the hill's own");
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
const hillWorld = on(5) || on(6) || on(7) ? buildWorld(sceneOf(endlessMap(0.12, { sections: true }))) : null;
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
  /* the land rises and falls with the road: 30 m off the curb on the tallest crest it is near the crest's height, not the flat's */
  const uTop = TOP.at + TOP.length / 2, cr = crestRoad.road, peak = poseAt(cr, crestRoad.s);
  const hd = (peak.heading * Math.PI) / 180, side = cr.width / 2 + 10;
  const beside = W.groundAt(peak.x - Math.sin(hd) * side, peak.y + Math.cos(hd) * side);
  console.log(`     the crest at u ${uTop}: road ${peak.z.toFixed(2)} m, the land 10 m past its edge ${beside.toFixed(2)} m`);
  check(Math.abs(beside - peak.z) < 0.5, "the land beside a crest stands at the crest's height (an embankment, not a road in the air)");
  /* a level map keeps the old plane */
  const flatRaw = { ...testLoop(), roads: testLoop().roads.map((r) => ({ ...r, points: r.points.map((p) => ({ ...p, z: 0 })) })), nodes: (testLoop().nodes ?? []).map((nd) => ({ ...nd, at: { ...nd.at, z: 0 } })) };
  const F = buildWorld(sceneOf(flatRaw)), fg = F.group.children.find((o) => o.userData?.kind === "ground");
  check(!F.land && fg && fg.geometry.attributes.position.count === 4, "a level map keeps its one flat ground plane");
}

/* ---------------------------------------------------------------- 6. THE CAMERA */
if (on(6)) {
  console.log("\n6. THE CAMERA");
  const W = hillWorld, cam = new THREE.PerspectiveCamera(72, 1, 0.5, 1000), size = { w: 412, h: 915 };
  /* along the tallest crest's road: the camera's forward y (up is +) on the climb, at the top, on the way down, and on the level */
  const top = TOP, road = crestRoad.road, peakS = crestRoad.s;
  const look = (s, ground) => { const p = poseAt(road, s); applyLowView(cam, { car: p, heading: p.heading, size, ...(ground ? { ground: W.groundAt } : {}) }); const f = new THREE.Vector3(); cam.getWorldDirection(f); return { f: f.y, camY: cam.position.y, under: W.groundAt(cam.position.x, cam.position.z) }; };
  const up = look(peakS - top.length / 4, true), down = look(peakS + top.length / 4, true), flatLook = look(peakS - top.length / 4, false);
  console.log(`     the camera's forward (up +): climbing ${up.f.toFixed(4)}, descending ${down.f.toFixed(4)}; without the land ${flatLook.f.toFixed(4)}`);
  check(up.f > flatLook.f + 0.01, "on a climb the camera looks up the road");
  check(down.f < flatLook.f - 0.01, "over the crest the camera looks down the road");
  let low = Infinity; for (let s = 0; s < road.length; s += 5) { const c = look(s, true); low = Math.min(low, c.camY - c.under); }
  check(low >= LOW_UP - 0.1, `the camera never stands lower than ${LOW_UP} m over the land under it (lowest ${low.toFixed(2)} m)`);
}

/* ---------------------------------------------------------------- 7. THE CARS */
if (on(7)) {
  console.log("\n7. THE CARS");
  const W = hillWorld, road = crestRoad.road;
  let steep = 0, sAt = 0; for (let s = 5; s < road.length - 5; s += 5) { const g = (poseAt(road, s + 2).z - poseAt(road, s - 2).z) / 4; if (g > steep) { steep = g; sAt = s; } }
  const p = poseAt(road, sAt), A = newActors(new THREE.Group()); A.groundAt = W.groundAt;
  updateActors(A, [{ id: "c", kind: "car", x: p.x, y: p.y, z: p.z, heading: p.heading, length: 4.5, width: 1.8 }], 0);
  const pitch = A.byId.get("c").root.rotation.z;
  console.log(`     case arose: a car on a ${(steep * 100).toFixed(2)}% climb; its pitch ${pitch.toFixed(4)} rad, the road's ${Math.atan(steep).toFixed(4)}`);
  check(Math.abs(pitch - Math.atan(steep)) < PITCH_TOL, "the car pitches with the road");
  /* a wreck slid 12 m off the road's line keeps the height it crashed at in the sim; drawn, it rides the land */
  const off = { x: p.x + 12 * Math.cos((p.heading * Math.PI) / 180), y: p.y + 12 * Math.sin((p.heading * Math.PI) / 180) };
  updateActors(A, [{ id: "w", kind: "car", x: off.x, y: off.y, z: p.z, heading: p.heading, length: 4.5, width: 1.8, wrecked: true }], 0.1);
  const wy = A.byId.get("w").root.position.y, land = W.groundAt(off.x, off.y);
  console.log(`     a wreck 12 m on from where it crashed: crash height ${p.z.toFixed(2)} m, the land ${land.toFixed(2)} m, drawn at ${wy.toFixed(2)} m`);
  check(Math.abs(land - p.z) > 0.2 && Math.abs(wy - land) < 1e-9, "a wreck is drawn on the land, not at the height it crashed at");
  const B = newActors(new THREE.Group());
  updateActors(B, [{ id: "c", kind: "car", x: 0, y: 0, z: 0, heading: 30, length: 4.5, width: 1.8 }], 0);
  check(B.byId.get("c").root.rotation.z === 0, "where the land is flat, nothing pitches");
}

console.log(`\n${failed ? `FAILED: ${failed}` : "ALL PASSED"}`);
process.exit(failed ? 1 : 0);
