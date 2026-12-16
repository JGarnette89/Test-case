/* =====================================================================
   THE HEADLIGHTS GO PAST THE SEAMS, AND THEY ARE SOFT (Jay, 16 December: "Headlights need work too, they need to be softer they are very segmented looking. Also, occasionally they hit an invisible barrier in the road and
   don't project past it until the car passes that spot. My thinking is it's where different road types meet"). What is held:
     1. PAST THE SEAM (beam.js beamsOf, legsAhead), on Endless runs at night: a beam on its route covers its whole reach wherever the road goes on; it stops short only where the road does (its last leg ends at a piece's end
        with no join). Where it crosses a seam, the next leg starts at the start of the piece joined there, and the beam's points run on without a gap. The player's next leg is the one the sim then drives it onto.
     2. SOFT (three/beams.js), read off the mesh the stage would draw: on an unshadowed beam the light is nothing at the lamps, at the tip and at both sides; it rises to its brightest within IN_M of the lamps and never rises
        again; across, it falls from the centre to the sides without a rise; no two neighbouring vertices differ by more than a small share of the peak (no step a row or a column wide); and in another car's shadow
        no vertex outside the lit polygon carries light, while the cells on the shadow's edge are still drawn (the edge is a ramp, not a step).
   Expectations restated here: the stop rule, the joins (course.joins), and the shape; the sim's own next route is read by running the sim on.
   Sabotaged when written (16 December): beamsOf stopped at the piece's end again (MAX_LEGS 1: section 1 caught it, 3 lines), and the old profile (full light at the nose, a third of it at the edges) put back (section 2: 2 lines).
   Usage: node tools/verify-beamseam.mjs
   ===================================================================== */
import * as THREE from "three";
import { beamsOf, footprints, litPolygon, legsAhead } from "../src/game/beam.js";
import { newBeams, updateBeams, COLS, PEAK, IN_M } from "../src/game/three/beams.js";
import { inPolygon } from "../src/game/highway.js";
import { newEndless, withLowCam, enTick } from "../src/game/endless.js";
import { timeOf } from "../src/game/daynight.js";
import { carriedPose, DT } from "../src/sim/crossing.js";
import { driverPose, carriedPlayer } from "../src/sim/drive.js";
import { poseOnGraph } from "../src/sim/graph.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const STEP = 2;   // beam.js STEP_M, restated [instrument]

function posesOf(world) {
  const out = [];
  for (const a of world.actors) {
    if (a.shadow) continue;
    if (a.player) { out.push({ id: a.id, ...driverPose(carriedPlayer(a, 0), world.course), player: true }); continue; }
    const p = carriedPose(world, a, 0);
    out.push({ id: a.id, x: p.x, y: p.y, z: p.z ?? 0, heading: p.rot, length: p.length, width: p.width, height: p.height, trailer: a.trailer });
  }
  return out;
}

const nightSeeds = []; for (let s = 1; nightSeeds.length < 3 && s < 200; s++) if (timeOf(s) === "night") nightSeeds.push(s);

console.log("1. PAST THE SEAM");
{
  let beams = 0, onRoute = 0, crossed = 0, full = 0, edge = 0, short = [], badJoin = [], gaps = [], playerCross = [], playerAgree = 0, playerChecked = 0, oldWouldStop = 0, snap = null;
  for (const seed of nightSeeds) {
    let es = withLowCam(newEndless(seed, { car: "roadster" }));
    const drive = swimmer(), pending = [];
    for (let i = 0; i < 90 / DT && !es.end; i++) {
      es = enTick(es, drive(es));
      const w = es.world, me = w.actors.find((a) => a.player);
      /* the player's predicted next leg against where the sim took it */
      for (let j = pending.length - 1; j >= 0; j--) { const p = pending[j]; if ((me.leg ?? 0) > p.leg) { playerChecked++; if (me.k === p.k && me.route === p.route) playerAgree++; else playerCross.push(`seed ${seed} t ${w.t.toFixed(1)}: drove onto ${me.k} ${me.route}, the beam said ${p.k} ${p.route}`); pending.splice(j, 1); } }
      if (i % 5) continue;
      const poses = posesOf(w);
      for (const b of beamsOf(w, poses)) {
        beams++;
        if (b.mode !== "route") continue;
        onRoute++;
        const legs = b.legs, last = legs[legs.length - 1], lastPath = w.course.at[last.k].layout.paths[last.route], run = legs.reduce((t, L) => t + L.s1 - L.s0, 0);
        const firstPath = w.course.at[b.k].layout.paths[b.route];
        if (b.from + b.reach > firstPath.length + 1e-9) oldWouldStop++;
        if (Math.abs(run - b.reach) <= 1e-6) full++;
        else if (Math.abs(last.s1 - lastPath.length) <= 1e-6 && !w.course.joins[`${last.k}|${lastPath.to}`]) edge++;
        else short.push(`seed ${seed} t ${w.t.toFixed(1)} ${b.id}: ${run.toFixed(1)} of ${b.reach.toFixed(1)} m`);
        if (legs.length > 1) {
          crossed++;
          snap ??= { world: w, poses, id: b.id };
          for (let n = 1; n < legs.length; n++) {
            const prev = legs[n - 1], pp = w.course.at[prev.k].layout.paths[prev.route], j = w.course.joins[`${prev.k}|${pp.to}`], L = legs[n];
            const ok = Math.abs(prev.s1 - pp.length) <= 1e-9 && j && j.k === L.k && w.course.at[L.k].layout.paths[L.route]?.from === j.side && L.s0 === 0;
            if (!ok) badJoin.push(`seed ${seed} t ${w.t.toFixed(1)} ${b.id} leg ${n}`);
          }
          for (let n = 1; n < b.pts.length; n++) { const d = Math.hypot(b.pts[n].x - b.pts[n - 1].x, b.pts[n].y - b.pts[n - 1].y); if (d > STEP * 1.5) gaps.push(`seed ${seed} t ${w.t.toFixed(1)} ${b.id}: ${d.toFixed(2)} m`); }
          const end = poseOnGraph(w.course, last.k, last.route, last.s1), tip = b.pts[b.pts.length - 1];
          if (Math.hypot(end.x - tip.x, end.y - tip.y) > 1e-6) gaps.push(`seed ${seed} ${b.id} tip off its last leg`);
          if (b.id === me.id && !pending.some((p) => p.leg === (me.leg ?? 0))) pending.push({ leg: me.leg ?? 0, k: legs[1].k, route: legs[1].route });
        }
      }
    }
  }
  console.log(`     night seeds ${nightSeeds.join(", ")}, 90 s each: ${beams} beams sampled, ${onRoute} on their route; ${oldWouldStop} would have stopped at a seam before (the beam's reach past its piece's end); ${crossed} cross one; ${full} cover their whole reach, ${edge} stop at the edge of the world [M, this run]`);
  check(crossed >= 50 && oldWouldStop >= 50 && onRoute >= 1000, `the case arose: ${crossed} beams crossed a seam and ${oldWouldStop} reached past their own piece (at least 50 each, of ${onRoute} on their route)`);
  check(short.length === 0, `EVERY BEAM ON ITS ROUTE COVERS ITS WHOLE REACH unless the road ends (${short.length} cut short${short.length ? `: ${short.slice(0, 3).join("; ")}` : ""})`);
  check(badJoin.length === 0, `each leg past a seam starts at the start of the piece joined there, on a route that comes in from the joined side (${badJoin.length} wrong${badJoin.length ? `: ${badJoin.slice(0, 3).join("; ")}` : ""})`);
  check(gaps.length === 0, `the beam's points run on across the seam with no gap over ${STEP * 1.5} m and end on the last leg's own point (${gaps.length} not${gaps.length ? `: ${gaps.slice(0, 3).join("; ")}` : ""})`);
  check(playerChecked >= 3, `the case arose: the player's beam crossed a seam ahead of the car and the car then crossed it, ${playerChecked} times`);
  check(playerCross.length === 0 && playerAgree === playerChecked, `THE PLAYER'S BEAM LIES ON THE ROAD IT THEN DRIVES: ${playerAgree} of ${playerChecked}${playerCross.length ? ` -- not ${playerCross.slice(0, 2).join("; ")}` : ""}`);
  globalThis.__snap = snap;
}

console.log("2. SOFT");
{
  const sn = globalThis.__snap;
  const B = newBeams(new THREE.Group());
  const me = sn.poses.find((p) => p.player), lone = [me];
  updateBeams(B, sn.world, lone, 1, { x: me.x, y: me.y }, 400);
  const m = B.meshes[0], rows = m.userData.rows, C = m.geometry.attributes.color.array, at = (r, c) => C[(r * COLS + c) * 3];
  const mid = (COLS - 1) / 2, centre = Array.from({ length: rows }, (_, r) => at(r, mid)), peak = Math.max(...centre), top = centre.indexOf(peak);
  console.log(`     the player's beam: ${rows} rows, ${COLS} across; centre line ${centre.slice(0, 5).map((v) => v.toFixed(3)).join(", ")} ... ${centre.slice(-3).map((v) => v.toFixed(3)).join(", ")}; brightest ${peak.toFixed(3)} at row ${top} [M, this run]`);
  check(rows >= 15 && peak > 0, `the case arose: an unshadowed beam of ${rows} rows with light in it`);
  let edges = 0; for (let r = 0; r < rows; r++) edges = Math.max(edges, at(r, 0), at(r, COLS - 1));
  check(centre[0] === 0 && centre[rows - 1] === 0 && edges === 0, `NO HARD BORDER: nothing at the lamps (${centre[0]}), at the tip (${centre[rows - 1]}) or at either side (brightest edge vertex ${edges})`);
  const riseRows = Math.ceil(Math.min(IN_M, (rows - 1) * STEP / 3) / STEP) + 1;
  check(top >= 1 && top <= riseRows && centre.every((v, i) => i <= top || v <= centre[i - 1] + 1e-9), `it rises to its brightest within ${IN_M} m of the lamps (row ${top}, the bar row ${riseRows}) and never rises again after`);
  let across = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < mid; c++) if (at(r, c) > at(r, c + 1) + 1e-9 || at(r, COLS - 1 - c) > at(r, COLS - 2 - c) + 1e-9) across++;
  check(across === 0, `across, it falls from the centre to each side without a rise (${across} rises)`);
  let jump = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) { if (c + 1 < COLS) jump = Math.max(jump, Math.abs(at(r, c) - at(r, c + 1))); if (r + 1 < rows) jump = Math.max(jump, Math.abs(at(r, c) - at(r + 1, c))); }
  check(jump <= 0.35 * PEAK, `NO STEP: no two neighbouring vertices differ by more than 0.35 of the peak (the most ${(jump / PEAK).toFixed(3)}) [invented, for Jay: the old seven-column profile stepped 0.39 of its peak between neighbours]`);
  /* the shadow */
  const pts = B.meshes[0].userData.beam.pts, q = pts[7];
  const other = { id: "in-the-beam", x: q.x, y: q.y, z: q.z, heading: (q.h * 180) / Math.PI, length: 4.5, width: 1.8, height: 1.5 };
  const S = newBeams(new THREE.Group());
  updateBeams(S, sn.world, [me, other], 1, { x: me.x, y: me.y }, 400);
  const ms = S.meshes[0], poly = litPolygon(ms.userData.beam, footprints([me, other])), P = ms.geometry.attributes.position.array, Cs = ms.geometry.attributes.color.array, ix = ms.geometry.index.array;
  let dark = 0, litOut = 0, mixed = 0;
  for (let v = 0; v < ms.userData.rows * COLS; v++) { const out = !inPolygon(poly, { x: P[v * 3], y: P[v * 3 + 2] }); if (out) { dark++; if (Cs[v * 3] > 0) litOut++; } }
  for (let i = 0; i < ms.geometry.drawRange.count; i += 3) { const o = [ix[i], ix[i + 1], ix[i + 2]].map((v) => Cs[v * 3] > 0); if (o.some(Boolean) && !o.every(Boolean)) mixed++; }
  check(!!poly && dark >= 10, `the case arose: a car stood ${Math.hypot(other.x - me.x, other.y - me.y).toFixed(0)} m ahead in the beam, and ${dark} of its vertices are in that car's shadow`);
  check(litOut === 0, `IN THE SHADOW NOTHING IS LIT: no vertex outside the lit polygon carries light (${litOut})`);
  check(mixed >= 4, `and the shadow's edge is a ramp: ${mixed} drawn triangles run from a lit vertex to a dark one (at least 4)`);
}

console.log(failed ? `\nFAILED: ${failed}` : "\nALL OK");
process.exit(failed ? 1 : 0);
