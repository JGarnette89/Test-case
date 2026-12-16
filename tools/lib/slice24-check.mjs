/* =====================================================================
   SLICE 24 (WORK-game-slice24; Jay, 4 December): verify-rounds section 29. DAY OR NIGHT, THE HEADLIGHT ON EVERY VEHICLE, THE LIGHT CUT BY OTHER VEHICLES, and the 3D shadow that stays on the road.
   It REPLACES slice 17's 28.3 (the beam on relevant cars only), whose lines are named in the report. Every negative line carries its own case-arose line (CLAUDE.md item 3).
   Runnable alone: `node tools/lib/slice24-run.mjs`.
   ===================================================================== */
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { TYPES, SIGNAL_TYPES } from "../../src/game/rounds.js";
import { toDecision, press, roundTick } from "../../src/game/round.js";
import { relevantIds } from "../../src/game/stage.js";
import { beamsOf, footprints, litPolygon, drawBeams, reachOf, BEAM_MIN, BEAM_S, LAYER } from "../../src/game/beam.js";
import { inPolygon, newHighway, highwayType } from "../../src/game/highway.js";
import { newEndless, enTick } from "../../src/game/endless.js";
import { timeOf, NIGHT_BELOW, DUSK_BELOW, BEAM_STRENGTH, HAZE } from "../../src/game/daynight.js";
import { C } from "../../src/theme.js";
import { carriedPose } from "../../src/sim/crossing.js";
import { parkedPoses } from "../../src/sim/parking.js";
import { driverPose, carriedPlayer } from "../../src/sim/drive.js";
import { poseOnGraph } from "../../src/sim/graph.js";
import { newActors, updateActors } from "../../src/game/three/actors.js";
import { LOOKS } from "../../src/game/three/stage.js";

/* The drawn poses of a world, as MapRoad's actorsOf makes them (that file is JSX, which Node cannot load): the parked cars, the player's, every other car at its carried pose. */
export function posesOf(world) {
  const out = world.parked ? parkedPoses(world.course, world.parked).slice() : [];
  for (const a of world.actors) {
    if (a.shadow) continue;
    if (a.player) { const p = driverPose(carriedPlayer(a, 0), world.course); out.push({ id: a.id, ...p, player: true }); continue; }
    const p = carriedPose(world, a, 0);
    out.push({ id: a.id, x: p.x, y: p.y, z: p.z ?? 0, heading: p.rot, kind: a.kind, length: p.length, width: p.width, height: p.height });
  }
  return out;
}

/* A context that records: every fill's style, and the clips. The view is the plane itself. */
function recorder() {
  const c = { fills: [], clips: 0, globalCompositeOperation: "source-over", fillStyle: "" };
  for (const f of ["save", "restore", "beginPath", "moveTo", "lineTo", "closePath", "stroke"]) c[f] = () => {};
  c.clip = () => { c.clips++; }; c.fill = () => { c.fills.push(c.fillStyle); };
  return c;
}
const PLANE = { size: { w: 4000, h: 4000 }, P: (x, y) => [x, y] };

/* Sample frames: the freeze, and every 10th tick of the wait, of the wait seeds of every type (plain and signalled), through press and roundTick as the screen does. */
let FRAMES = null;
function frames() {
  if (FRAMES) return FRAMES;
  FRAMES = [];
  const SAMPLE = [...TYPES, ...SIGNAL_TYPES].filter((t) => !t.accel).flatMap((t) => t.pools.wait.slice(0, 3).map((seed) => ({ type: t, seed })));
  for (const { type, seed } of SAMPLE) {
    let rs = toDecision(type, seed, type.cars);
    if (!rs) continue;
    for (let i = 0; i < 120 && !rs.end; i++) {
      if (i % 10 === 0) FRAMES.push({ tg: `${type.id}#${seed}@${i}`, world: rs.world, me: rs.me, poses: posesOf(rs.world), rel: new Set(relevantIds(rs.world, rs.me)) });
      if (rs.phase === "frozen") rs = press(rs);
      rs = roundTick(rs);
    }
  }
  return FRAMES;
}

/* THE INDEPENDENT STATEMENT of the light's shadow: a point is lit by a lamp iff the straight segment from the lamp to it crosses no other vehicle's footprint (an edge crossed, or the point inside one). */
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const insideConvex = (poly, p) => { let pos = false, neg = false; for (let i = 0; i < poly.length; i++) { const d = cross(poly[i], poly[(i + 1) % poly.length], p); if (d > 1e-9) pos = true; else if (d < -1e-9) neg = true; } return !(pos && neg); };
function segCross(p, q, r, s) {
  const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
  if (Math.abs(d) < 1e-12) return false;
  const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d, u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
  return t > 0 && t < 1 && u >= 0 && u <= 1;
}
const blocked = (from, P, polys) => polys.some((poly) => insideConvex(poly, P) || poly.some((c, i) => segCross(from, P, c, poly[(i + 1) % poly.length])));
const lit = (poly, P) => poly == null || inPolygon(poly, P);

export async function slice24Checks(check) {
  /* ---------------------------------------------------------------- 1. day and night */
  console.log("  29.1 DAY OR NIGHT, from the seed (Jay, 4 December)");
  {
    /* REVISED in slice 27 (Jay, 8 December: "Add a Dusk light level, so users get one of 3 each time"): the three lines below, which were "both times occur", "the night share is within 0.30 to 0.40 (P_NIGHT)" and "by day no beam is drawn: every drawBeams call is guarded by `if (night)`". */
    let same = true; const shares = { day: 0, dusk: 0, night: 0 };
    for (let s = 1; s <= 1000; s++) { if (timeOf(s) !== timeOf(s)) same = false; shares[timeOf(s)]++; }
    check(same, "timeOf is deterministic: the same seed gives the same time, over seeds 1 to 1000");
    check(Object.values(shares).every((n) => n >= 1) && Object.values(shares).reduce((a, b) => a + b, 0) === 1000, `CASE AROSE: all three times occur over seeds 1 to 1000 (${shares.day} day, ${shares.dusk} dusk, ${shares.night} night, and nothing else) [M, this run]`);
    check(Object.values(shares).every((n) => n / 1000 >= 0.30 && n / 1000 <= 0.37) && Math.abs(NIGHT_BELOW - 1 / 3) < 1e-12 && Math.abs(DUSK_BELOW - 2 / 3) < 1e-12, `over 1000 seeds each of day, dusk and night is within 0.30 to 0.37 (${shares.day / 10}%, ${shares.dusk / 10}%, ${shares.night / 10}%; the thresholds 1/3 and 2/3) [M, this run]`);
    /* by day no beam is drawn: every drawBeams call in the screens is under `if (strength)`, strength is BEAM_STRENGTH of the time, and day's is 0 (source text) */
    const gsrc = readFileSync(new URL("../../src/game/Game.jsx", import.meta.url), "utf8"), hsrc = readFileSync(new URL("../../src/game/HighwayRun.js", import.meta.url), "utf8");
    const calls = (gsrc.match(/drawBeams\(ctx/g) ?? []).length + (hsrc.match(/drawBeams\(ctx/g) ?? []).length, guarded = (gsrc.match(/if \(strength(?: && !stage)?\) drawBeams\(ctx/g) ?? []).length + (hsrc.match(/if \(strength(?: && !stage)?\) drawBeams\(ctx/g) ?? []).length;
    const reads = (gsrc.match(/strength = BEAM_STRENGTH\[time\]/g) ?? []).length + (hsrc.match(/strength = BEAM_STRENGTH\[time\]/g) ?? []).length;
    check(calls >= 3, `CASE AROSE: the screens call drawBeams (${calls} calls: the round, its replay and the highway drive) [M, this run]`);
    check(guarded === calls && reads === 3 && BEAM_STRENGTH.day === 0 && BEAM_STRENGTH.dusk === 0.5 * BEAM_STRENGTH.night && BEAM_STRENGTH.night === 1, `by day no beam is drawn: every one of the ${calls} drawBeams calls is guarded by \`if (strength)\` (the 3D look, slice 35, draws its own mesh instead: \`if (strength && !stage)\`), each screen's strength is BEAM_STRENGTH[time] (${reads} reads), and the table is day 0, dusk 0.5, night 1 (source text and the table)`);
    check((gsrc.match(/timeOf\(def\.seed\)/g) ?? []).length === 2 && (hsrc.match(/timeOf\(def\.seed\)/g) ?? []).length === 1, "each screen reads the time from its own def's seed through the one timeOf: the round, its replay, and the highway drive (which is also the merge round and Endless) (source text)");
    /* by night every vehicle has a beam */
    let veh = 0, miss = [], total = 0;
    for (const f of frames()) { const b = beamsOf(f.world, f.poses), vs = f.poses.filter((p) => !p.ped); veh += vs.length; total++; for (const p of vs) if (b.filter((x) => x.id === p.id).length !== 1) miss.push(`${f.tg} ${p.id}`); if (b.length !== vs.length) miss.push(`${f.tg} count ${b.length}/${vs.length}`); }
    check(veh >= 500, `CASE AROSE: ${veh} vehicles over ${total} sampled frames (at least 500) [M, this run]`);
    check(miss.length === 0, `by night every vehicle has exactly one beam: cars, trucks, buses, parked cars and the player's${miss.length ? ` -- not ${miss.slice(0, 4).join("; ")}` : ""}`);
    /* SLICE 27, LINE 9 (new; the line above is slice 24's, and stands as it was): every vehicle's beam is DRAWN at dusk and at night, at the strength of its time, and by day none is. Each vehicle of the sampled frames is drawn alone at night's strength and at dusk's. */
    let drawnN = 0, drawnD = 0, notDrawn = [], ratioBad = [], pairs9 = 0, k9 = 0;
    for (const f of frames()) {
      if (k9++ % 4) continue;
      for (const p of f.poses.filter((q) => !q.ped)) {
        const one = (s) => { const c = recorder(); drawBeams(c, PLANE, f.world, f.poses.filter((q) => q.id === p.id), null, s); return c.fills; };
        const n = one(BEAM_STRENGTH.night), d = one(BEAM_STRENGTH.dusk);
        if (n.length > 0) drawnN++; if (d.length > 0) drawnD++;
        if (n.length === 0 || d.length !== n.length) notDrawn.push(`${f.tg} ${p.id} night ${n.length} dusk ${d.length}`);
        else { pairs9++; const al = (s) => Number(/,([0-9.]+)\)$/.exec(s)[1]); if (Math.abs(al(d[0]) * 2 - al(n[0])) > 0.0025) ratioBad.push(`${f.tg} ${p.id} ${al(d[0])} vs ${al(n[0])}`); }
      }
    }
    check(drawnN >= 100, `CASE AROSE: ${drawnN} vehicles drawn alone at night's strength over every fourth sampled frame, ${drawnD} of them at dusk's (at least 100) [M, this run]`);
    check(notDrawn.length === 0, `every vehicle's beam is drawn at dusk as at night: the same strips on each of the ${pairs9} vehicles${notDrawn.length ? ` -- not ${notDrawn.slice(0, 4).join("; ")}` : ""}`);
    check(pairs9 >= 100 && ratioBad.length === 0, `dusk's strength is half of night's: the first strip's alpha at dusk is half of night's on each of the ${pairs9} vehicles (to the 3 decimals the fill carries)${ratioBad.length ? ` -- not ${ratioBad.slice(0, 4).join("; ")}` : ""}`);
    /* the sim is identical by day, dusk and by night: drawing a night or dusk frame between ticks reads the world and writes nothing (by day the screens draw nothing: the guard line above); 20 sampled ticks, the world's own state hashed with and without the drawing. REVISED in slice 27: the frame is drawn at both strengths. */
    const type = TYPES[0], seed = type.pools.wait[0], hash = (w) => JSON.stringify(w.actors.map((a) => [a.id, +a.s.toFixed(6), +a.v.toFixed(6), a.k ?? 0]));
    let A = toDecision(type, seed, type.cars), B = toDecision(type, seed, type.cars), diff = 0, drew = 0, drewD = 0;
    for (let i = 0; i < 200 && !A.end && !B.end; i++) {
      if (A.phase === "frozen") { A = press(A); B = press(B); }
      A = roundTick(A); B = roundTick(B);
      if (i % 10 === 0) {
        const ctx = recorder(); drawBeams(ctx, PLANE, B.world, posesOf(B.world), null, BEAM_STRENGTH.night); drew += ctx.fills.length > 0 ? 1 : 0;
        const cd = recorder(); drawBeams(cd, PLANE, B.world, posesOf(B.world), null, BEAM_STRENGTH.dusk); drewD += cd.fills.length > 0 ? 1 : 0;
        if (hash(A.world) !== hash(B.world)) diff++;
      }
    }
    check(drew >= 18 && drewD >= 18, `CASE AROSE: a night frame was drawn at ${drew} and a dusk frame at ${drewD} of 20 sampled ticks (at least 18 each) [M, this run]`);
    check(diff === 0, "the sim is identical with a night and a dusk frame drawn between its ticks and without: 20 sampled ticks, every car's place and speed the same (drawing reads the world and writes nothing); by day nothing is drawn (REVISED, slice 27: dusk added)");
    const simDir = ["sim", "core", "map"].flatMap((d) => readdirRec(new URL(`../../src/${d}/`, import.meta.url)));
    check(simDir.length > 50 && !simDir.some((f) => /daynight|timeOf|beam\.js/.test(readFileSync(f, "utf8"))), `no file of src/sim, src/core or src/map (${simDir.length} read) names the time of day or the beams: the sim cannot depend on them (source text)`);
  }

  /* ---------------------------------------------------------------- 2. no tell, and 3. speed and direction */
  console.log("  29.2 NO TELL: the beam reads nothing about who must wait (Jay, 4 December)");
  {
    let relN = 0, otherN = 0, pairs = 0, badReach = [], badBright = [], noBeam = [];
    for (const f of frames()) {
      const bs = beamsOf(f.world, f.poses), vs = f.poses.filter((p) => !p.ped);
      for (const p of vs) if (!bs.some((b) => b.id === p.id)) noBeam.push(`${f.tg} ${p.id}`);
      const R = bs.filter((b) => f.rel.has(b.id)), O = bs.filter((b) => !f.rel.has(b.id));
      relN += R.length; otherN += O.length;
      const first = (b, s = 1) => { const c = recorder(); drawBeams(c, PLANE, { ...f.world, actors: f.world.actors }, f.poses.filter((p) => p.id === b.id), null, s); return c.fills; };   // REVISED, slice 27: at a strength (night 1, dusk 0.5)
      for (const r of R) for (const o of O) {
        if (Math.abs(r.v - o.v) > 0.05) continue;
        pairs++;
        if (Math.abs(r.reach - o.reach) > 0.2) badReach.push(`${f.tg} ${r.id}/${o.id} ${r.reach.toFixed(2)} vs ${o.reach.toFixed(2)}`);
        if (pairs % 7 === 0) for (const s of [BEAM_STRENGTH.night, BEAM_STRENGTH.dusk]) { const a = first(r, s), c = first(o, s); if (a[0] !== c[0] || Math.abs(a.length - c.length) > 1) badBright.push(`${f.tg} ${r.id}/${o.id} at strength ${s}`); }
      }
    }
    check(relN >= 50 && otherN >= 50, `CASE AROSE: ${relN} beams on cars the round marks relevant and ${otherN} on cars it does not (at least 50 each) [M, this run]`);
    check(noBeam.length === 0, `no vehicle goes without a beam because it is not relevant, or at rest${noBeam.length ? ` -- not ${noBeam.slice(0, 4).join("; ")}` : ""}`);
    check(pairs >= 20, `CASE AROSE: ${pairs} pairs of a relevant and a not relevant car at the same speed (within 0.05 m/s; at least 20) [M, this run]`);
    check(badReach.length === 0, `a relevant and a not relevant car at the same speed have beams of the same reach (within 0.2 m) on every pair${badReach.length ? ` -- not ${badReach.slice(0, 4).join("; ")}` : ""}`);
    check(badBright.length === 0, `and of the same brightness: the first strip's fill is the same colour and alpha, and the strips as many (within one), on every pair drawn${badBright.length ? ` -- not ${badBright.slice(0, 4).join("; ")}` : ""}`);
    const rsrc = readFileSync(new URL("../../src/game/beam.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    check(!/relevantIds|openFor|owesWay|openTo|blockedBy|round\.js|reason\.js|stage\.js|verdict/.test(rsrc), "the beam's module names no relevance, verdict or opening: it imports neither stage.js, round.js nor reason.js (source text, comments removed)");
    check(!/fillText|strokeText|measureText|String\(/.test(rsrc), "no text is drawn by the beam's module (source text, comments removed)");
    check((rsrc.match(/rgba\(/g) ?? []).length === 1, "the beam has exactly one colour (a single rgba in its source), so none changes by who it is");
  }

  console.log("  29.3 SPEED AND DIRECTION shape the beam (Jay, 4 December: keep them)");
  {
    /* THE REACH, stated here and not read from the module: the road covered in 2 s at the speed now, never under 8 m */
    let n = 0, atRest = 0, minBinds = 0, fast = 0, bad = [], routeBad = [], bends = 0, fullReach = 0, clipped = 0, follows = [];
    const sources = [...frames().map((f) => ({ tg: f.tg, world: f.world, poses: f.poses }))];
    for (const { tg, world, poses } of sources) {
      for (const b of beamsOf(world, poses)) {
        n++;
        const want = Math.max(8, b.v * 2);
        if (Math.abs(b.reach - want) > 1e-9) bad.push(`${tg} ${b.id} ${b.reach} vs ${want}`);
        if (b.v < 0.05) atRest++; else if (b.v * 2 < 8) minBinds++; else fast++;
        if (b.mode === "route") {
          const Lq = world.course.at[b.k].layout.paths[b.route], wantEnd = Math.min(b.from + b.reach, Lq.length);
          if (Math.abs(b.end - wantEnd) > 1e-9) routeBad.push(`${tg} ${b.id}`);
          /* past its own route's end the beam carries on along the road joined there and stops only where the road does (headlights thread, 16 December; tools/verify-beamseam.mjs holds the legs) */
          const lastL = b.legs[b.legs.length - 1], lastP = world.course.at[lastL.k].layout.paths[lastL.route], run = b.legs.reduce((t, L) => t + L.s1 - L.s0, 0);
          if (Math.abs(run - b.reach) > 1e-6 && !(Math.abs(lastL.s1 - lastP.length) <= 1e-9 && !world.course.joins[`${lastL.k}|${lastP.to}`])) routeBad.push(`${tg} ${b.id} run ${run.toFixed(1)} of ${b.reach.toFixed(1)}`);
          if (b.from + b.reach <= Lq.length) fullReach++; else clipped++;
          const P0 = b.pts[0], P2 = b.pts[b.pts.length - 1], straight = Math.hypot(P2.x - P0.x, P2.y - P0.y);
          let arc = 0; for (let i = 1; i < b.pts.length; i++) arc += Math.hypot(b.pts[i].x - b.pts[i - 1].x, b.pts[i].y - b.pts[i - 1].y);
          if (straight > arc + 0.2) follows.push(`${tg} ${b.id}`);
          if (arc - straight > 0.5) bends++;
          const q0 = poseOnGraph(world.course, lastL.k, lastL.route, lastL.s1);
          if (Math.hypot(q0.x - P2.x, q0.y - P2.y) > 1e-6) follows.push(`${tg} ${b.id} end`);
        }
      }
    }
    check(n >= 500 && atRest >= 10 && minBinds >= 3 && fast >= 20, `CASE AROSE: ${n} beams: ${atRest} at rest, ${minBinds} slow enough that the 8 m floor binds, ${fast} at a speed whose 2 s is the reach (at least 500, 10, 3 and 20) [M, this run]`);
    check(bad.length === 0, `the reach is max(8 m, speed x 2 s) on every beam, to 1e-9 (stated in the check: 8 and 2)${bad.length ? ` -- not ${bad.slice(0, 4).join("; ")}` : ""}`);
    check(BEAM_MIN === 8 && BEAM_S === 2 && reachOf(0) === 8 && reachOf(10) === 20, "and the module's own constants agree: BEAM_MIN 8, BEAM_S 2, reachOf(0) 8, reachOf(10) 20");
    check(fullReach >= 20, `CASE AROSE: ${fullReach} beams ran their full reach along their own route and ${clipped} reached past its end (at least 20 full) [M, this run]`);
    check(routeBad.length === 0, `a beam on its route leaves its own route at the reach or the route's end, whichever is nearer, and covers its whole reach unless the road ends, on every one${routeBad.length ? ` -- not ${routeBad.slice(0, 4).join("; ")}` : ""}`);
    check(bends >= 1 && follows.length === 0, `the beam follows a bend: ${bends} beams round one (the route's arc more than 0.5 m longer than its chord), and none is further from the nose in the plane than along the route, each ending on its last route's own point${follows.length ? ` -- not ${follows.slice(0, 4).join("; ")}` : ""} [M, this run]`);

    /* A LANE-CHANGING CAR points along its body. Constructed: a car on its route, then the same car drawn 1.5 m to the side and turned 15 degrees (a lane change under way). */
    const f0 = frames().find((f) => beamsOf(f.world, f.poses).some((b) => b.mode === "route" && b.v > 3));
    check(!!f0, "EXPOSURE: a sampled frame with a car moving on its route to build the lane-change case on");
    if (f0) {
      const b0 = beamsOf(f0.world, f0.poses).find((b) => b.mode === "route" && b.v > 3), p0 = f0.poses.find((p) => p.id === b0.id), h = (p0.heading * Math.PI) / 180;
      const moved = { ...p0, x: p0.x - Math.sin(h) * 1.5, y: p0.y + Math.cos(h) * 1.5, heading: p0.heading + 15 }, hm = (moved.heading * Math.PI) / 180;
      const bm = beamsOf(f0.world, f0.poses.map((p) => (p.id === p0.id ? moved : p))).find((b) => b.id === p0.id);
      check(b0.mode === "route", "CASE AROSE: the car on its line throws its beam along its route");
      check(bm.mode === "heading", "the same car drawn 1.5 m to the side and 15 degrees off its route throws its beam along its body, not its route");
      const end = bm.pts[bm.pts.length - 1], dir = Math.atan2(end.y - bm.pts[0].y, end.x - bm.pts[0].x), dd = Math.abs(((dir - hm + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      check(dd < 1e-6 && Math.abs(Math.hypot(end.x - bm.pts[0].x, end.y - bm.pts[0].y) - bm.reach) < 1e-6, "and the beam's direction is the body's heading (to 1e-6 rad) and its length the reach");
    }
    /* On a real highway: cars off their route by the same test, drawn along their bodies. */
    let hw = newEndless(3, { wave: 5 }), off = 0, offBad = 0, onRoute = 0;
    for (let i = 0; i < 900 && !hw.end; i++) {
      hw = enTick(hw, { steer: 0, slider: 0.55, signal: null });
      if (i % 15 === 0) for (const b of beamsOf(hw.world, posesOf(hw.world))) {
        if (b.route == null) continue;
        if (b.mode === "route") { onRoute++; continue; }
        off++;
        const end = b.pts[b.pts.length - 1], p = posesOf(hw.world).find((q) => q.id === b.id), dir = Math.atan2(end.y - b.pts[0].y, end.x - b.pts[0].x), hm = (p.heading * Math.PI) / 180;
        if (Math.abs(((dir - hm + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 1e-6) offBad++;
      }
    }
    if (off === 0) console.log(`        CANNOT TELL (real lane changes): no car in 900 ticks of Endless was off its route by the test (${onRoute} on it), so the constructed case above carries the lane-change line [M, this run]`);
    else check(offBad === 0, `${off} cars on a real highway were off their route by the test and every one's beam points along its body [M, this run]`);
  }

  /* ---------------------------------------------------------------- 4. the light is cut by other vehicles */
  console.log("  29.4 THE LIGHT IS CUT BY THE OTHER VEHICLES (Jay, 4 December: \"headlights that actually cast shadows\")");
  {
    const car = (id, x, y, heading = 0) => ({ id, x, y, z: 0, heading, length: 4.5, width: 1.8, kind: "car" });
    const world = { actors: [{ id: "A", v: 10 }], course: null }, A = car("A", 0, 0), B = car("B", 2.25 + 10 + 2.25, 0);
    /* A's nose is at x = 2.25; B is 10 m ahead of it (its rear face at 12.25); its far face at 16.75; the point 5 m behind it on the axis is at 21.75, inside the reach (2.25 + 20) */
    const withB = beamsOf(world, [A, B]).find((b) => b.id === "A"), alone = beamsOf(world, [A]).find((b) => b.id === "A"), P = { x: 16.75 + 5, y: 0 }, Q = { x: 6, y: 0 }, S = { x: 21, y: 2.5 };
    const polyB = litPolygon(withB, footprints([A, B])), polyAlone = litPolygon(alone, footprints([A]));
    check(withB.reach === 20 && Math.abs(withB.nose.x - 2.25) < 1e-9, "CASE AROSE: A is at 10 m/s (reach 20 m) with its nose at 2.25 m, and B stands 10 m ahead of the nose on the beam's axis");
    check(!lit(polyB, P), "the road 5 m behind B on the beam's axis (21.75 m) is OUTSIDE the clipped beam: dark");
    check(lit(polyAlone, P), "the same point with B removed is INSIDE the beam: lit");
    check(lit(polyB, Q) && lit(polyB, S), "the road between A and B (6 m), and beside B outside its width (21 m, 2.5 m to the side), stays lit with B there: the cut is B's shadow and no more");
    /* the clip against the independent statement, on every sampled point of the beams of the sampled frames */
    let beams = 0, pts = 0, litN = 0, darkN = 0, disagree = [], boundary = 0, inside = 0;
    for (const f of frames()) {
      const fps = footprints(f.poses);
      for (const b of beamsOf(f.world, f.poses)) {
        const others = fps.filter((q) => q.id !== b.id && Math.hypot(q.x - b.nose.x, q.y - b.nose.y) <= b.reach + 8);
        if (!others.length) continue;
        if (others.some((q) => insideConvex(q.poly, b.nose))) { inside++; continue; }
        beams++;
        const poly = litPolygon(b, fps), polys = others.map((q) => q.poly);
        for (let i = 1; i < b.pts.length; i += 2) for (const lat of [-1.6, -0.8, 0, 0.8, 1.6]) {
          const q = b.pts[i], P = { x: q.x - Math.sin(q.h) * lat, y: q.y + Math.cos(q.h) * lat };
          const dx = P.x - b.nose.x, dy = P.y - b.nose.y, dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
          const rx = (dx / dl) * 0.06, ry = (dy / dl) * 0.06, vF = !blocked(b.nose, { x: P.x + rx, y: P.y + ry }, polys), vB = !blocked(b.nose, { x: P.x - rx, y: P.y - ry }, polys), v0 = !blocked(b.nose, P, polys), vL = !blocked(b.nose, { x: P.x + nx * 0.06, y: P.y + ny * 0.06 }, polys), vR = !blocked(b.nose, { x: P.x - nx * 0.06, y: P.y - ny * 0.06 }, polys);
          if (v0 !== vL || v0 !== vR || v0 !== vF || v0 !== vB) { boundary++; continue; }
          pts++; if (v0) litN++; else darkN++;
          if (lit(poly, P) !== v0) disagree.push(`${f.tg} ${b.id} (${P.x.toFixed(1)}, ${P.y.toFixed(1)}) clip ${lit(poly, P)} vs ${v0}`);
        }
      }
    }
    console.log(`        ${beams} beams with another vehicle near, ${pts} points compared, ${boundary} within 0.06 m of a shadow's edge not compared, ${inside} beams starting inside another vehicle not compared [M, this run]`);
    check(beams >= 30 && pts >= 300 && litN >= 30 && darkN >= 30, `CASE AROSE: ${beams} beams with a vehicle near them, ${pts} points compared, ${litN} lit and ${darkN} in shadow by the independent test (at least 30, 300, 30 and 30) [M, this run]`);
    check(disagree.length === 0, `the clipped beam agrees with an independent segment-versus-footprint test on every one of the ${pts} points${disagree.length ? ` -- not ${disagree.slice(0, 4).join("; ")}` : ""}`);
    /* the light uses FULL footprints (a car's body stops light), not the view cone's cores */
    const rsrc = readFileSync(new URL("../../src/game/beam.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    check(/viewPolygon/.test(rsrc) && !/occluderOf|CORE_[WL]/.test(rsrc) && /footprintOf/.test(rsrc), "the beam reuses highway.js's viewPolygon on full footprints (footprintOf), not the view cone's cores (occluderOf, CORE_W, CORE_L) (source text, comments removed)");
  }

  /* ---------------------------------------------------------------- 5. the 3D shadow stays on the road */
  console.log("  29.5 THE 3D SHADOW TOUCHES THE CAR (Jay, 4 December: \"floating out of place, offset ... not attached to the vehicle\")");
  {
    const sun = LOOKS.night.at.clone(), sunDay = LOOKS.day.at.clone(), sunDusk = LOOKS.dusk.at.clone();   // REVISED, slice 27: dusk joins night and day
    /* The shadow of a set of meshes on the road: the convex hull of their box corners projected along the light onto y = 0 (the shadow of a convex body is the hull of its vertices' shadows). */
    const hullOf = (pts) => {
      const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), H = [];
      for (const p of P) { while (H.length >= 2 && cr(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); }
      const k = H.length + 1; for (let i = P.length - 2; i >= 0; i--) { while (H.length >= k && cr(H[H.length - 2], H[H.length - 1], P[i]) <= 0) H.pop(); H.push(P[i]); }
      H.pop(); return H;
    };
    const shadowOf = (meshes, at) => {
      const pts = []; let minY = Infinity;
      for (const m of meshes) {
        m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox;
        for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
          const v = new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld); minY = Math.min(minY, v.y);
          pts.push([v.x - (at.x / at.y) * v.y, v.z - (at.z / at.y) * v.y]);
        }
      }
      const hull = hullOf(pts); let a = 0, cx = 0, cz = 0;
      for (let i = 0; i < hull.length; i++) { const p = hull[i], q = hull[(i + 1) % hull.length], w = p[0] * q[1] - q[0] * p[1]; a += w; cx += (p[0] + q[0]) * w; cz += (p[1] + q[1]) * w; }
      return { hull, c: [cx / (3 * a), cz / (3 * a)], minY };
    };
    const inHull = (hull, p) => hull.every((q, i) => { const r = hull[(i + 1) % hull.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) >= -1e-9; });
    const kinds = [["car", 4.5, 1.8, 1.5], ["truck", 9, 2.55, 3.4], ["bus", 12, 2.55, 3.2]];
    let tested = 0, hover = 0, offs = [], lowBad = [], touchBad = [], seen = 0;
    for (const [kind, L, W, H] of kinds) for (const lean of [null, { roll: 0.14, pitch: 0.18, pivot: 0.35 }, { roll: -0.12, pitch: -0.15, pivot: 0.35 }]) {
      const A = newActors(new THREE.Group()), id = `${kind}${lean ? "L" : "R"}`;
      const mk = (body) => { updateActors(A, [{ id, x: 0, y: 0, z: 0, heading: 37, length: L, width: W, height: H, kind, ...(body ? { body } : {}) }], 0); const e = A.byId.get(id); e.root.updateMatrixWorld(true); return e; };
      const rest = mk(null), restHull = shadowOf(rest.root.children.filter((m) => m.isMesh && m.castShadow && m.material.colorWrite === false), sun);
      const e = mk(lean), casters = e.root.children.filter((m) => m.isMesh && m.castShadow && m.material.colorWrite === false), visible = [];
      e.body.traverse((m) => { if (m.isMesh) visible.push(m); });
      check(casters.length >= 2 && visible.length >= 2 && visible.every((m) => !m.castShadow), `CASE AROSE (${id}): ${casters.length} shadow casters at rest on the root and ${visible.length} visible body parts that cast nothing themselves`);
      for (const at of [sun, sunDay, sunDusk]) {
        const sh = shadowOf(casters, at), r0 = shadowOf(rest.root.children.filter((m) => m.isMesh && m.castShadow && m.material.colorWrite === false), at), vis = shadowOf(visible, at);
        tested++;
        if (Math.hypot(sh.c[0] - r0.c[0], sh.c[1] - r0.c[1]) > 0.02) offs.push(`${id} ${Math.hypot(sh.c[0] - r0.c[0], sh.c[1] - r0.c[1]).toFixed(3)} m`);
        if (sh.minY > 0.5 + 1e-6) lowBad.push(`${id} lowest caster ${sh.minY.toFixed(2)} m`);
        /* the footprint's sun-away edge midpoint (the road beside the car on the far side from the light) is in the shadow, and so is the point 0.3 m beyond it */
        const h = (37 * Math.PI) / 180, fwd = [Math.cos(h), -Math.sin(h)], right = [Math.sin(h), Math.cos(h)];   // the root's yaw -37 degrees: local +x forward, +z right
        const away = [-at.x, -at.z], al = Math.hypot(away[0], away[1]), u = [away[0] / al, away[1] / al];
        const sx = Math.abs(u[0] * right[0] + u[1] * right[1]) > Math.abs(u[0] * fwd[0] + u[1] * fwd[1]) ? right : fwd, half = sx === right ? W / 2 : L / 2, dir = Math.sign(u[0] * sx[0] + u[1] * sx[1]);
        const edge = [sx[0] * dir * half, sx[1] * dir * half], beyond = [edge[0] + sx[0] * dir * 0.3, edge[1] + sx[1] * dir * 0.3];
        if (!inHull(sh.hull, edge) || !inHull(sh.hull, beyond)) touchBad.push(`${id} ${at === sun ? "night" : at === sunDusk ? "dusk" : "day"}`);
        if (lean && Math.hypot(vis.c[0] - r0.c[0], vis.c[1] - r0.c[1]) > 0.3) hover++;
        if (lean) seen++;
      }
    }
    check(tested >= 27 && seen >= 18, `CASE AROSE: ${tested} shadows measured (3 vehicle kinds, rest and two leans, night, day and dusk sun), ${seen} of them leaning (REVISED, slice 27: the bars were 18 and 12 with two suns, and are 27 and 18 with three)`);
    check(hover >= 9, `CASE AROSE (the instrument sees the old defect): the shadow of the leaning body itself, as before this slice, is displaced more than 0.3 m from the body at rest in ${hover} of those ${seen} leaning shadows [M, this run]`);
    check(offs.length === 0, `a leaning or lifted vehicle's shadow is the shadow of the body at rest: its centroid is within 0.02 m of the at-rest one, on all ${tested}${offs.length ? ` -- not ${offs.slice(0, 4).join("; ")}` : ""}`);
    check(lowBad.length === 0, `the shadow-casting body is on the road: its lowest point is within 0.5 m of it, on all ${tested}${lowBad.length ? ` -- not ${lowBad.slice(0, 4).join("; ")}` : ""}`);
    check(touchBad.length === 0, `the car's shadow touches its footprint on the side away from the light: the footprint's far edge midpoint and the road 0.3 m beyond it are in the shadow, on all ${tested}${touchBad.length ? ` -- not ${touchBad.slice(0, 4).join("; ")}` : ""}`);
  }

  /* ---------------------------------------------------------------- 6. dusk (slice 27) */
  console.log("  29.6 DUSK (slice 27; Jay, 8 December: \"Add a Dusk light level, so users get one of 3 each time\")");
  {
    const hex = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255], css = (s) => (s.startsWith("#") ? hex(parseInt(s.slice(1), 16)) : /(\d+),(\d+),(\d+)/.exec(s).slice(1, 4).map(Number));
    const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const Ld = LOOKS.dusk, Lday = LOOKS.day, Ln = LOOKS.night;
    /* the 3D dusk: a LOW sun (the light's elevation, at.y, below day's and below night's moon: long shadows), WARM (red over green over blue), a sky between day's and night's, the windows lit */
    check(Ld.at.y < Lday.at.y && Ld.at.y < Ln.at.y && Ld.at.y < 0.4, `the dusk sun is low: its elevation (the light's y, normalised) is ${Ld.at.y.toFixed(2)}, under day's ${Lday.at.y.toFixed(2)} and night's ${Ln.at.y.toFixed(2)}, so its shadows are the longest (${(1 / Math.tan(Math.asin(Ld.at.y))).toFixed(1)} times the height) [M, this run]`);
    const [r, g, b] = hex(Ld.sun);
    check(r > g && g > b && Lday.sun !== Ld.sun, `the dusk sun is warm: orange-pink, red ${r} over green ${g} over blue ${b}`);
    check(lum(hex(Ld.sky)) > lum(hex(Ln.sky)) && lum(hex(Ld.sky)) < lum(hex(Lday.sky)), `the dusk sky is between day's and night's: luminance ${lum(hex(Ld.sky)).toFixed(0)} against night's ${lum(hex(Ln.sky)).toFixed(0)} and day's ${lum(hex(Lday.sky)).toFixed(0)} [M, this run]`);
    const ssrc = readFileSync(new URL("../../src/game/three/stage.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    check(Ld.windows === 1 && Lday.windows === 0 && /time !== "day" && !lamps && scn/.test(ssrc) && /lamps\.visible = time !== "day"/.test(ssrc), "the windows are lit at dusk (windows 1, day's 0) and the street lamps are built and shown at every time but day (source text, comments removed)");
    /* Classic: a lighter, warm multiply layer */
    const Ld2 = css(LAYER.dusk), Ln2 = css(LAYER.night);
    check(lum(Ld2) > lum(Ln2) && Ld2[0] > Ld2[2] && Ln2[2] > Ln2[0], `Classic's dusk layer is lighter than night's (luminance ${lum(Ld2).toFixed(0)} against ${lum(Ln2).toFixed(0)}) and warm where night's is cool (dusk red ${Ld2[0]} over blue ${Ld2[2]}; night blue ${Ln2[2]} over red ${Ln2[0]})`);
    /* the view cone's fog is darker than the ground of its own time: Classic's grass under the time's multiply layer, and for the 3D look the grass lit by the time's hemisphere light, one test for both */
    const grass = css(C.grass), under = (layer) => grass.map((x, i) => (x * layer[i]) / 255);
    const lits = { day: lum(grass), dusk: lum(under(Ld2)), night: lum(under(Ln2)) };
    for (const t of ["day", "dusk", "night"]) check(lum(css(HAZE[t].rgb)) < lits[t], `the view cone's fog reads at ${t}: its colour is darker than the ${t} ground (luminance ${lum(css(HAZE[t].rgb)).toFixed(0)} against ${lits[t].toFixed(0)}) [M, this run]`);
  }
  void newHighway; void highwayType;
}

import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
function readdirRec(url) {
  const out = [], walk = (d) => { for (const n of readdirSync(d)) { const p = `${d}/${n}`; if (statSync(p).isDirectory()) walk(p); else if (/\.(js|jsx|mjs)$/.test(n)) out.push(p); } };
  walk(fileURLToPath(url).replace(/\/$/, ""));
  return out;
}
