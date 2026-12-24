/* =====================================================================
   THE HIGHWAY DRIVE (slice 19; src/game/highway.js, tools/lib/highway-drive.mjs). Expectations are stated here in the check, not read from the module's constants
   where a wrong constant would still satisfy them. Every negative assertion has its case-arose line directly above it.

     1. The map loads, the drive starts clear, and the instructions fire in order and in time.
     2. An oracle completes the task with no fault, on at least 5 seeds per level (the pools).
     3. The view cone (slice 21): a visibility polygon from the eye; a car occludes its core, a truck its footprint; partly seen is seen; the polygon agrees with an independent segment test; a road user
        that leaves the view is a ghost for 3 s along its lane and live again when seen; the lighter Medium and Hard; the follow mark on the throttle; the sim is unmoved.
     4. The signal and the rule (slice 20): two visible buttons, a tap stays on until the change completes; a change is noSignal only with no indicator from 2 s before it to its end.
     5. The assist: it settles a car from 1 m off within 3 s, and never carries it over a line.
     6. missedExit arises in a constructed run that holds a through lane past the exit.
     7. Sets: 7 rounds, the last the highway, over 80 sets at each level.
   Usage: node tools/verify-highway.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// (read as text in sections that check the screen: missing, a change to HighwayRun.js did not run this check, 15 December)
import { highwayType, newHighway, hwTick, laneState, toExit, viewCone, viewPolygon, inPolygon, viewStep, ghostPose, eyeAt, HIGHWAY_POOLS, HIGHWAY_LEVELS, HIGHWAY_MERGE_POOLS, HIGHWAY_MERGE_POOLS_RUN, highwayVerdict, adjacent, speedZoom } from "../src/game/highway.js";
import { limitAt } from "../src/sim/graph.js";
import { lensOf } from "../src/iso/project.js";
import { zoomFor, LEAD_MAX, LEAD_MIN, LEAD_SECONDS } from "../src/iso/chase.js";
import { gapShare, shareOf } from "./lib/highway-gaps.mjs";
import { signalRects } from "../src/game/signalbuttons.js";
import { controls, SLIDER_W } from "../src/iso/controls.js";
import { readFileSync } from "node:fs";
import { oracle, runHighway, speedSlider } from "./lib/highway-drive.mjs";
import { SET_SIZE, drawSet, TYPES } from "../src/game/rounds.js";
import { drawLevelSet } from "../src/game/levelset.js";
import { poseOf, DT } from "../src/sim/crossing.js";
import { driverPose, followTarget, headwayOf, START_NEAR } from "../src/sim/drive.js";
import { yawRateFor } from "../src/sim/player.js";
import { LANE } from "../src/map/format.js";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const LEVELS = ["easy", "medium", "hard"];
const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const defOf = (level, seed) => ({ ...highwayType(level), seed });

/* ---------------------------------------------------------------- 1 */
console.log("1. THE MAP LOADS, THE DRIVE STARTS CLEAR, THE INSTRUCTIONS COME IN ORDER AND IN TIME");
for (const level of LEVELS) {
  const seed = (HIGHWAY_POOLS[level] ?? [])[0] ?? 1, calls = [];
  let last = -1, minD = Infinity, ticks = 0;
  const hook = (hs) => {
    if (hs.world.t - hs.t0 < 5) {
      const me = driverPose(hs.me, hs.world.course);
      for (const a of hs.world.actors) if (!a.player && !a.shadow) { const q = poseOf(hs.world, a); minD = Math.min(minD, Math.hypot(q.x - me.x, q.y - me.y)); }
      ticks++;
    }
    if (hs.n !== last) { last = hs.n; calls.push({ n: hs.n, pos: laneState(hs.me, hs.world).pos, lanes: laneState(hs.me, hs.world).lanes, accel: laneState(hs.me, hs.world).accel, toExit: toExit(hs.me, hs.world, hs.ex), t: hs.world.t - hs.t0, heldLeft: hs.leftAt == null ? null : hs.world.t - hs.leftAt }); }
  };
  const { hs } = runHighway(defOf(level, seed), oracle(), { hook });
  check(ticks > 90 && Number.isFinite(minD), `${level}: the first 5 s were measured against the other cars (${ticks} ticks, ${hs.world.actors.length} actors)  [M]`);
  check(minD > 4.5 && hs.events.every((e) => e.t - hs.t0 >= 5), `${level}: the drive starts clear: nearest car ${minD.toFixed(1)} m centre to centre over 5 s, no fault and no contact in them  [M]`);
  /* REVISED IN SLICE 23: the drive begins merged, so the merge instruction (0) is gone; n starts at 0 (nothing said) and the three that are said are left lane, return, exit. */
  check(calls.map((c) => c.n).join() === "0,1,2,3" && hs.said.map((s) => s.n).join() === "1,2,3", `${level}: the three instructions are said once each, in order (left lane, return, exit)`);
  const c1 = calls.find((c) => c.n === 1), c2 = calls.find((c) => c.n === 2), c3 = calls.find((c) => c.n === 3);
  check(c1 && !c1.accel && c1.pos === c1.lanes - 1, `${level}: "move into the left lane" is said once the car is settled in the right lane (seed ${seed})`);
  /* the case arose: the left lane was held and the return said */
  check(hs.said.length === 3 && hs.reached[1], `${level}: the left lane was reached, so the return is judged`);
  check(hs.said[1].t - hs.said[0].t >= 5, `${level}: "return to the right lane" came ${(hs.said[1].t - hs.said[0].t).toFixed(1)} s after the left lane was asked, over the 5 s hold  [M]`);
  check(c3 && c3.toExit >= 1000, `${level}: "take the exit" was said ${c3?.toExit.toFixed(0)} m before the gore, at least 1 km  [M]`);
  check(hs.end?.why === "through", `${level}: and the oracle took the exit ramp past the gore: ${hs.end?.why}`);
}

/* ---------------------------------------------------------------- 2 */
console.log("\n2. AN ORACLE COMPLETES THE TASK WITH NO FAULT, ON AT LEAST 5 SEEDS PER LEVEL");
for (const level of LEVELS) {
  const pool = HIGHWAY_POOLS[level] ?? [];
  check(pool.length >= 5, `${level}: the pool holds ${pool.length} seeds (at least 5)`);
  let clean = 0, secs = [];
  for (const seed of pool.slice(0, 5)) {
    const { hs } = runHighway(defOf(level, seed), oracle());
    if (hs.end?.why === "through" && hs.events.length === 0) { clean++; secs.push(hs.world.t - hs.t0); }
    else console.log(`      seed ${seed}: ${hs.end?.why} ${hs.events.map((e) => e.id).join()}`);
  }
  check(clean === Math.min(5, pool.length) && clean >= 5, `${level}: ${clean} of the first 5 pool seeds driven end to end by the oracle with no fault (${secs.map((s) => s.toFixed(0)).join(", ")} s)  [M]`);
}

/* ---------------------------------------------------------------- 3 */
console.log("3. THE VIEW CONE: CARS ARE SEEN AROUND, TRUCKS HIDE, THE POLYGON AGREES WITH AN INDEPENDENT TEST; PERSISTENCE; DENSITY; THE FOLLOW MARK; DRAWING ONLY");
/* The poses a drive tick draws: the player's own and every other vehicle's (as actorsOf's drawn poses carry them). */
const posesOf = (h) => {
  const mePose = driverPose(h.me, h.world.course);
  return { mePose, poses: h.world.actors.filter((a) => !a.shadow && !a.offLane).map((a) => (a.player ? { ...mePose, id: a.id, player: true } : { ...poseOf(h.world, a), id: a.id, heading: poseOf(h.world, a).rot, kind: a.kind })) };
};
const laneOf = (h) => { const m = new Map(h.world.actors.map((a) => [a.id, a])); return (id) => { const a = m.get(id); return a && a.route != null ? { k: a.k ?? 0, route: a.route, s: a.s, v: a.v ?? 0 } : null; }; };
{
  /* 3.1 THE VIEW. The occluders are restated here, independently of the module's constants: a car is its core (50% of its width, 70% of its length), a truck its full footprint. */
  const eye = { x: 0, y: 0 };
  const car = (id, x, y, heading = 0) => ({ id, x, y, heading, length: 4.5, width: 1.8 });
  const truck = (id, x, y) => ({ id, x, y, heading: 0, length: 12, width: 2.6, kind: "truck" });
  const me = { id: "me", player: true, x: -2, y: 0, heading: 0 };
  const liveIds = (list) => viewCone(eye, list).shown.map((a) => a.id);
  const rect = (cx, cy, L, W) => [[L / 2, W / 2], [L / 2, -W / 2], [-L / 2, -W / 2], [-L / 2, W / 2]].map(([u, v]) => ({ x: cx + u, y: cy + v }));   // heading 0
  const segHit = (p, q, a, b) => { const d = (o, u, v) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x); return d(p, q, a) * d(p, q, b) < 0 && d(a, b, p) * d(a, b, q) < 0; };
  const blockedBy = (poly, pt) => poly.some((c, i) => segHit(eye, pt, c, poly[(i + 1) % poly.length]));
  /* a truck 20 m ahead: a car directly behind it is not drawn live */
  const T = truck("T", 20, 0), B0 = car("B", 40, 0);
  check(liveIds([me, T]).includes("T") && liveIds([me, T]).includes("me"), "the truck, and the player's own car, are drawn");
  check(!liveIds([me, T, B0]).includes("B"), "a car directly behind a truck, as seen from the eye, is NOT drawn live");
  check(liveIds([me, B0]).includes("B"), "the case arose: the same car is drawn live with the truck gone (it was the truck that hid it)");
  check(liveIds([me, T, car("B", 40, 7)]).includes("B"), "and drawn live 7 m off the truck's line, once the line clears");
  /* a car 20 m ahead: a car directly behind its core is not drawn live */
  const A = car("A", 20, 0), B1 = car("B", 60, 0);
  check(!liveIds([me, A, B1]).includes("B") && liveIds([me, B1]).includes("B"), "a car directly behind a car's core is NOT drawn live, and is with that car gone");
  /* THE RELAXED RULE: B at (40, 0.6) is behind A's FULL footprint (every corner and its centre, by the independent segment test) and behind none of A's CORE (some corner clear of it): it IS drawn live */
  const Bw = car("B", 40, 0.6), Afull = rect(20, 0, 4.5, 1.8), Acore = rect(20, 0, 4.5 * 0.7, 1.8 * 0.5), pts = [{ x: 40, y: 0.6 }, ...rect(40, 0.6, 4.5, 1.8)];
  check(pts.every((q) => blockedBy(Afull, q)), "the relaxed rule arose (1/2): every corner of the car, and its centre, is behind the other car's FULL footprint (an independent segment test)");
  check(!pts.every((q) => blockedBy(Acore, q)) && pts.some((q) => !blockedBy(Acore, q)), "the relaxed rule arose (2/2): at least one corner of it is clear of the other car's CORE");
  check(liveIds([me, A, Bw]).includes("B"), "a car only behind a car's full footprint, and outside its core, IS drawn live (cars are seen around)");
  /* a truck occludes its full footprint where a car's core would not */
  check(!liveIds([me, truck("T2", 20, 0), Bw]).includes("B"), "the same car behind a truck of the same length and width as that footprint IS hidden (the truck occludes its full footprint)");
  /* partly seen is seen, and any direction */
  const dirs = [car("N", 0, -30), car("S", 0, 30), car("W", -30, 0), car("E", 60, 12), car("NW", -25, -25), car("SE", 25, 25)];
  check(dirs.every((d) => liveIds([me, ...dirs]).includes(d.id)), "with nothing in the way, a car ahead, behind, to either side and on the diagonals is drawn (no cone of fixed angle)");
  check(liveIds([me, truck("T3", 20, 0), car("P", 40, 3.2)]).includes("P"), "partly seen is seen: a car whose centre is hidden behind a truck but whose far corner clears the truck's shadow is drawn live");
  check(!liveIds([me, truck("T3", 20, 0), car("P", 40, 1.2)]).includes("P"), "and a car wholly behind the truck (the case arose: same truck, 2 m nearer its line) is not");

  /* 3.2 THE POLYGON AGREES WITH AN INDEPENDENT SEGMENT-VERSUS-OCCLUDER TEST at every sampled point of a hard-level drive: a point is in the polygon exactly when the segment from the eye to it crosses no occluder edge (and is inside VIEW_RANGE). */
  let inN = 0, outN = 0, mismatch = 0, unstable = 0, ticksN = 0;
  let rs = 12345; const rnd = () => ((rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const seedH = HIGHWAY_POOLS.hard[0] ?? 1;
  runHighway(defOf("hard", seedH), oracle(), { maxS: 40, hook: (h) => {
    if (ticksN++ % 10) return;
    const { mePose, poses } = posesOf(h), e = eyeAt(mePose, h.me);
    const occ = poses.filter((a) => !a.player && !a.ped).map((a) => { const large = a.kind === "truck" || a.kind === "bus" || (a.length ?? 4.5) > 6; return rect4(a, large ? 1 : 0.7, large ? 1 : 0.5); });
    const poly = viewPolygon(e, occ);
    const indep = (p) => Math.hypot(p.x - e.x, p.y - e.y) < 300 && !occ.some((o) => !inConvexIn(o, e) && o.some((c, i) => { const d = (a, b, c2) => (b.x - a.x) * (c2.y - a.y) - (b.y - a.y) * (c2.x - a.x), n = o[(i + 1) % 4]; return d(e, p, c) * d(e, p, n) < 0 && d(c, n, e) * d(c, n, p) < 0; }));
    const sample = [...poses.filter((a) => !a.player).map((a) => ({ x: a.x, y: a.y })), ...Array.from({ length: 40 }, () => { const r = 8 + rnd() * 120, a = rnd() * 2 * Math.PI; return { x: e.x + r * Math.cos(a), y: e.y + r * Math.sin(a) }; })];
    for (const p of sample) {
      const ref = indep(p);
      if ([[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([dx, dy]) => indep({ x: p.x + dx, y: p.y + dy }) !== ref)) { unstable++; continue; }   // a point on a shadow's edge: the polygon's own tolerance, not counted [instrument]
      if (ref) inN++; else outN++;
      if (inPolygon(poly, p) !== ref) mismatch++;
    }
  } });
  check(inN >= 500 && outN >= 500, `the case arose on a hard-level drive: ${inN} sampled points in view and ${outN} in the shadow of an occluder (${unstable} on an edge, not counted)  [M, this run]`);
  check(mismatch === 0, `the polygon agrees with the independent segment-versus-occluder test on every sampled point (${mismatch} disagreements of ${inN + outN})`);

  /* 3.3 PERSISTENCE on the same kind of drive: a road user that leaves the view is a ghost carried along its lane at its last-seen speed (within 0.5 m at 1 s), gone by 3 s, live again on the tick it is seen again. */
  {
    let mem = new Map(), last = new Map(), prevGhost = new Set(), at1 = [], maxAge = 0, both = 0, again = 0, ghostTicks = 0, over = 0;
    runHighway(defOf("hard", seedH), oracle(), { maxS: 60, hook: (h) => {
      const { mePose, poses } = posesOf(h), t = h.world.t, lo0 = laneOf(h), vs = viewStep(mem, eyeAt(mePose, h.me), poses, t, lo0);
      mem = vs.mem;
      const liveSet = new Set(vs.live.map((a) => a.id));
      for (const g of vs.ghosts) {
        ghostTicks++; maxAge = Math.max(maxAge, g.age); if (g.age >= 3) over++;
        if (liveSet.has(g.id)) both++;
        const l = last.get(g.id);
        if (l && Math.abs(g.age - 1) < DT / 2 + 1e-9) {
          const gp = ghostPose(h.world.course, g), hd = (l.heading * Math.PI) / 180;
          const along = (gp.x - l.x) * Math.cos(hd) + (gp.y - l.y) * Math.sin(hd);
          at1.push(Math.abs(along - l.v * g.age));
        }
      }
      for (const id of prevGhost) if (liveSet.has(id)) again++;
      prevGhost = new Set(vs.ghosts.map((g) => g.id));
      const lo = laneOf(h);
      for (const a of vs.live) if (!a.player) { const l = lo(a.id); last.set(a.id, { x: a.x, y: a.y, heading: a.heading, v: l?.v ?? 0 }); }
    } });
    check(at1.length >= 5 && ghostTicks >= 100, `the case arose: ${ghostTicks} ghost-ticks, ${at1.length} ghosts measured at age 1 s, a ghost as old as ${maxAge.toFixed(2)} s  [M, this run]`);
    check(at1.every((e) => e <= 0.5), `a ghost at 1 s is within 0.5 m of where its last-seen speed carries it along its lane (worst ${Math.max(...at1).toFixed(2)} m of ${at1.length})`);
    check(maxAge >= 2.5 && over === 0, `no ghost is drawn at 3 s or older (${over} of ${ghostTicks}); the oldest seen was ${maxAge.toFixed(2)} s, so the 3 s fade was reached`);
    check(again >= 3, `the case arose: ${again} cars that were ghosts one tick were seen again the next`);
    check(both === 0, `a car seen again is live on that tick and never also a ghost (${both} ticks with both)`);
  }

  /* 3.4 DENSITY: the order holds, and the gap share is measured at the old and new counts [M, this run, seeds 1-4: tools/lib/highway-gaps.mjs; the full 20-seed figures are in the report]. */
  {
    const L = HIGHWAY_LEVELS;
    check(L.easy.cars === 30 && L.medium.cars === 32 && L.hard.cars === 40, `the counts are easy 30 (unchanged), medium 32, hard 40 (${L.easy.cars}, ${L.medium.cars}, ${L.hard.cars})`);
    check(L.easy.cars < L.medium.cars && L.medium.cars < L.hard.cars && L.easy.trucks < L.medium.trucks && L.medium.trucks < L.hard.trucks && L.easy.skill > L.medium.skill && L.medium.skill > L.hard.skill, "Easy < Medium < Hard still holds by cars, trucks and skill");
    const seeds = [1, 2, 3, 4];
    for (const [level, was] of [["medium", 40], ["hard", 55]]) {
      const now = gapShare(level, L[level].cars, seeds), then = gapShare(level, was, seeds), a = [now.w1[0] + now.w2[0], now.w1[1] + now.w2[1]], b = [then.w1[0] + then.w2[0], then.w1[1] + then.w2[1]];
      check(a[1] * DT >= 100 && b[1] * DT >= 100, `${level}: the case arose, ${(a[1] * DT).toFixed(0)} s of instruction windows at ${L[level].cars} cars and ${(b[1] * DT).toFixed(0)} s at ${was}  [M]`);
      check(shareOf(a) > 0 && shareOf(a) < 1 && shareOf(b) > 0 && shareOf(b) < 1, `${level}: a sound driver has a gap in the instructed lane in ${(100 * shareOf(a)).toFixed(1)}% of those seconds at ${L[level].cars} cars and ${(100 * shareOf(b)).toFixed(1)}% at ${was} (seeds 1-4; recorded, not asserted to rise: the 20-seed hard figure did not)  [M]`);
    }
    for (const level of LEVELS) check((HIGHWAY_POOLS[level] ?? []).length >= 5, `${level}: the oracle's clean pool on the new counts holds ${(HIGHWAY_POOLS[level] ?? []).length} seeds (at least 5; section 2 drives them)`);
  }

  /* 3.5 THE FOLLOW MARK: the target the throttle draws is followTarget's for the car ahead in the lane, and none where nobody is. */
  {
    const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
    check(/export const followFor = \(me, world, ahead = [^)]*\)\) => \(ahead\.stop \? null : followTarget\(me, headwayOf\(me, world\)\)\)/.test(src) && /drawSlider\(ctx, size, ctl\.state\.slider, (?:me\.v|car \? hudSpeed\(car, me\.v\) : me\.v), me\.grade \?\? 0, ahead\.stop, follow(?:, throttleTrack\(size\), sixOn \? sayAt\(skin, size\) : null)?\)/.test(src) && /follow = followFor\(me, world, ahead\)/.test(src), "(REVISED slice 25: Endless's car shows its own speed on the maintain band, hudSpeed; the rounds still pass me.v; REVISED 21 December: the track's ends from layout.js throttleTrack, verify-layout) HighwayRun passes drawSlider ahead.stop and followFor(me, world, ahead), which is ahead.stop ? null : followTarget(me, headwayOf(me, world)), MapRoad's own line (source text)");
    let withCar = 0, none = 0, same = 0, bad = 0;
    runHighway(defOf("hard", seedH), oracle(), { maxS: 40, hook: (h) => {
      const hw = headwayOf(h.me, h.world), ft = followTarget(h.me, hw);
      if (hw) { withCar++; if (ft && typeof ft.at === "number") same++; else bad++; } else { none++; if (ft !== null) bad++; }
    } });
    check(withCar >= 100 && none >= 50, `the case arose: ${withCar} ticks with a car ahead in the lane and ${none} with none  [M, this run]`);
    check(bad === 0 && same === withCar, `with a car ahead the follow target is followTarget's own (a slider position) on all ${withCar} ticks, and with none it is null (${bad} wrong)`);
  }

  /* 3.6 DRAWING ONLY: the sim is identical with the view computed and not, 20 sampled ticks, and the view never changes the poses it reads. */
  const snap = (h) => JSON.stringify([h.world.t, h.me.s, h.me.off, h.me.v, h.world.actors.map((a) => [a.id, a.s, a.v, a.route])]);
  const SA = [], SB = [];
  let calls = 0, mutated = 0;
  const drive = (on, out) => {
    let n = 0, mem = new Map();
    runHighway(defOf("medium", HIGHWAY_POOLS.medium[0] ?? 1), oracle(), { maxS: 30, hook: (h) => {
      if (on) { const { mePose, poses } = posesOf(h), before = JSON.stringify(poses); mem = viewStep(mem, eyeAt(mePose, h.me), poses, h.world.t, laneOf(h)).mem; calls++; if (JSON.stringify(poses) !== before) mutated++; }
      if (n++ % 30 === 0 && out.length < 20) out.push(snap(h));
    } });
  };
  drive(false, SA); drive(true, SB);
  check(SA.length === 20 && SB.length === 20 && calls > 400, `the case arose: 20 ticks sampled in each run, the view computed ${calls} times in the second  [M]`);
  check(SA.every((x, i) => x === SB[i]) && mutated === 0, "the sim is identical with the view on and off at all 20 sampled ticks (the player, the cars and the clock), and the view never changes the poses it reads");
}
/* the occluder's corners from a drawn pose with the check's own fractions of length and width, and the eye-inside test, stated here and not read from the module */
function rect4(a, fl, fw) {
  const h = ((a.heading ?? 0) * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), L = ((a.length ?? 4.5) * fl) / 2, W = ((a.width ?? 1.8) * fw) / 2;
  return [[L, W], [L, -W], [-L, -W], [-L, W]].map(([u, v]) => ({ x: a.x + u * c - v * s, y: a.y + u * s + v * c }));
}
function inConvexIn(poly, p) { let pos = false, neg = false; for (let i = 0; i < poly.length; i++) { const o = poly[i], n = poly[(i + 1) % poly.length], d = (n.x - o.x) * (p.y - o.y) - (n.y - o.y) * (p.x - o.x); if (d > 1e-9) pos = true; else if (d < -1e-9) neg = true; } return !(pos && neg); }


/* ---------------------------------------------------------------- 4 */
console.log("\n4. THE SIGNAL YOU CAN FIND, AND THE FORGIVING RULE: A CHANGE IS MARKED noSignal ONLY IF NO INDICATOR TOWARD ITS SIDE WAS ON FROM 2 s BEFORE IT BEGAN TO ITS END");
{
  const size = { w: 390, h: 760 }, rects = signalRects(size);
  check(rects.length === 2 && rects[0].kind === "left" && rects[1].kind === "right", "two indicator buttons, LEFT and RIGHT");
  check(rects.every((r) => r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w - SLIDER_W && r.y + r.h <= size.h), "each is 44 px or more each way, on the screen, and clear of the pedal slider");
  const a = rects[0], b = rects[1];
  check(a.x + a.w <= b.x || b.x + b.w <= a.x, "and the two do not overlap");
  /* THE STEERING HINT STAYS IN SIGHT (Jay, 4 December: "the instructions for steering (drag to steer) are hidden behind the left and right signal buttons"). The wheel bar and its words, stated here from iso/hud.js
     drawWheelBar and not read from it: the bar 8 px thick with round ends at x 24 to 24 + min(180, 0.4 w), 22 px above the foot; its 10 px words with their bottom 8 px above the bar; the box below is that with 2 px round it. */
  const hintBox = (sz) => ({ x: 18, y: sz.h - 22 - 8 - 10 - 2, w: Math.min(180, sz.w * 0.4) + 12, h: 8 + 10 + 4 + 2 + 2 });
  const sizes = [[360, 640], [390, 760], [412, 915], [768, 1024], [844, 390]];
  const hits = sizes.flatMap(([w, h]) => { const hb = hintBox({ w, h }); return signalRects({ w, h }).filter((r) => r.x < hb.x + hb.w && hb.x < r.x + r.w && r.y < hb.y + hb.h && hb.y < r.y + r.h).map((r) => `${w}x${h} ${r.kind}`); });
  /* Sideways the buttons moved into the cluster beside the throttle (src/game/layout.js; Jay, 21 December), off the hint's columns altogether (tools/verify-layout.mjs holds that), so the case is stated on the upright screens. */
  const upright = sizes.filter(([w, h]) => w <= h);
  /* Upright the signals moved again (23 December, beside BACK) and the steering gauge took the hint's job upright (verify-layout), so the case is stated on some upright screen rather than every one. */
  check(upright.length === 4 && upright.some(([w, h]) => { const hb = hintBox({ w, h }); return signalRects({ w, h }).some((r) => r.x < hb.x + hb.w && hb.x < r.x + r.w); }), "the case arose: on an upright screen tried, a button stands over the hint's columns, so only height keeps them apart");
  check(hits.length === 0, `neither button covers the steering hint ("steer: drag here") on any of ${sizes.length} screens${hits.length ? `: ${hits.join(", ")}` : ""}`);
  const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  check(/for \(const r of signalRects\(size\)\) \{[\s\S]{0,400}roundRect\(r\.x, r\.y, r\.w, r\.h/.test(src) && /signalRects\(size\)\.find\(\(r\) => inRect\(r, q\.x, q\.y\)\)[\s\S]{0,120}ctl\.signal\(b\.kind\)/.test(src), "HighwayRun draws every rectangle signalRects gives, lit and blinking, and a tap inside one toggles the stalk (source text)");

  /* A TAP SETS THE INDICATOR AND IT STAYS ON UNTIL THE CHANGE COMPLETES, driven as the screen drives it: the stalk is the controls object's, handed to hwTick every tick, and cleared when the sim cancels it. */
  {
    const o = oracle(), ctl = controls();
    let hs = newHighway(defOf("easy", HIGHWAY_POOLS.easy[0] ?? 1)), tapped = null, onTicks = 0, offBeforeDone = 0, done = null, lane0 = null, after = 0;
    for (let i = 0; i < 20 * 60 && !hs.end && done == null; i++) {
      const inp = o(hs), l = laneState(hs.me, hs.world);
      if (tapped == null && inp.signal) { ctl.signal(inp.signal); tapped = { dir: inp.signal, t: hs.world.t }; lane0 = `${l.pos}/${l.accel}`; }
      const sent = ctl.state.signal;
      hs = hwTick(hs, { steer: inp.steer, slider: inp.slider, signal: sent });
      if (sent && !hs.me.signal) ctl.state.signal = null;
      const l2 = laneState(hs.me, hs.world);
      if (tapped && `${l2.pos}/${l2.accel}` === lane0) { if (ctl.state.signal === tapped.dir) onTicks++; else offBeforeDone++; }
      else if (tapped) { done = hs.world.t; after = ctl.state.signal; }
    }
    check(tapped != null && done != null && onTicks >= 40, `the case arose: a tap set the ${tapped?.dir} indicator and the change completed ${(done - tapped?.t).toFixed(1)} s later; the stalk was on for ${onTicks} ticks of it  [M]`);
    check(offBeforeDone === 0, `the indicator stayed on at every tick from the tap to the completed change (${offBeforeDone} ticks off)`);
    check(after === null, "and the change cancels it, as a car's does");
  }

  /* THE RULE. A driver who is the oracle in everything but the indicator: A shows it only 0.3 s before its lane change is commanded, B never shows it. */
  const shaped = (mode) => {
    const o = oracle();
    let shownAt = null, began = null;
    const policy = (hs) => {
      const inp = o(hs), t = hs.world.t;
      /* late: the indicator goes on the moment the car has started to leave its lane (0.12 m off its centre), a few ticks before the sim counts a move as begun (0.2 m) */
      let signal = null;
      if (mode === "late" && inp.signal && Math.abs(hs.me.off ?? 0) > 0.12) { signal = inp.signal; shownAt = shownAt ?? t; }
      return { ...inp, signal };
    };
    const run = runHighway(defOf("easy", HIGHWAY_POOLS.easy[0] ?? 1), policy, { maxS: 45, hook: (h) => { if (h.mv && began == null) began = h.world.t; } });
    return { ...run, shownAt, began };
  };
  const late = shaped("late"), none = shaped("none"), ids = (r) => r.hs.events.map((e) => e.id);
  const lead = late.began - late.shownAt;
  check(late.began != null && late.shownAt != null && lead >= 0.1 && lead <= 0.5, `the case arose: a change began with the indicator on only ${lead.toFixed(2)} s before it (under the old 2 s)  [M]`);
  check(!ids(late).includes("noSignal") && !ids(late).includes("lateSignal"), `a change with the indicator on only 0.3 s before the move is NOT marked: ${ids(late).join() || "no fault"}`);
  check(none.began != null && none.trace.some((x, i, a) => i && x.pos !== a[i - 1].pos), "the case arose: a lane change was made with no indicator at all");
  check(ids(none).includes("noSignal"), `a change with no indicator IS marked noSignal: ${ids(none).join()}`);
  /* the dropped lines: lateSignal and noCheck are not faults on the highway any more */
  const srcH = readFileSync(new URL("../src/game/highway.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  check(!/"lateSignal"|"noCheck"/.test(srcH), "highway.js has no lateSignal and no noCheck fault left (source text, comments removed)");
}

/* ---------------------------------------------------------------- 5 */
console.log("\n5. THE ASSIST: IT SETTLES A CAR FROM 1 m OFF WITHIN 3 s AND NEVER CARRIES IT OVER A LINE");
{
  const { hs: h0 } = runHighway(defOf("easy", HIGHWAY_POOLS.easy[0] ?? 1), oracle(), { maxS: 40 });
  const pos0 = laneState(h0.me, h0.world).pos, lane0 = laneState(h0.me, h0.world).id;
  check(!laneState(h0.me, h0.world).accel && h0.me.v > 10, `the case: a car on the highway at ${h0.me.v.toFixed(0)} m/s in lane ${pos0}  [M]`);
  for (const off0 of [1, -1]) {
    let hs = { ...h0, me: { ...h0.me, off: off0, psi: 0 }, mv: null, settling: true }, mx = 0, settled = null, crossed = false;
    const t0 = hs.world.t;
    for (let i = 0; i < 20 * 8 && !hs.end; i++) {
      hs = hwTick(hs, { steer: 0, slider: speedSlider(hs.me, hs.world), signal: null });
      mx = Math.max(mx, Math.abs(hs.me.off));
      if (settled == null && Math.abs(hs.me.off) < 0.35) settled = hs.world.t - t0;
      if (laneState(hs.me, hs.world).id !== lane0) crossed = true;
    }
    check(settled != null && settled <= 3, `hands off from ${off0} m: within 0.35 m of the lane's centre in ${settled?.toFixed(2)} s (at most 3)  [M]`);
    check(mx <= Math.abs(off0) + 0.05 && !crossed && Math.abs(hs.me.off) < 0.05, `hands off from ${off0} m: never further out than it began (${mx.toFixed(2)} m), no line crossed, ${Math.abs(hs.me.off).toFixed(3)} m off at 8 s  [M]`);
  }
  /* hands on: the assist does not steer the car back from a lane change the player is making */
  let hs = { ...h0, mv: null }, left = false;
  for (let i = 0; i < 20 * 6 && !hs.end; i++) { hs = hwTick(hs, { steer: -0.35, slider: speedSlider(hs.me, hs.world), signal: null }); if (laneState(hs.me, hs.world).pos !== pos0) left = true; }
  check(left || Math.abs(hs.me.off) > 1.5, `hands on, a steady steer for 6 s carries the car out of its lane (the assist is a floor, never a ceiling)  [M]`);
  void yawRateFor; void LANE;
}

/* ---------------------------------------------------------------- 6 */
console.log("\n6. missedExit ARISES IN A CONSTRUCTED RUN THAT HOLDS A THROUGH LANE PAST THE EXIT");
{
  const o = oracle();
  let holding = false;
  const policy = (hs) => {
    const l = laneState(hs.me, hs.world);
    if (!holding && !l.accel && l.pos < l.lanes - 1) holding = true;   // out of the exit-only lane: hold what we are in
    if (!holding) return o(hs);
    const base = o({ ...hs, n: -1 });
    return { steer: base.steer, slider: base.slider, signal: null };
  };
  const seed = HIGHWAY_POOLS.easy[0] ?? 1;
  const { hs } = runHighway(defOf("easy", seed), policy);
  const l = laneState(hs.me, hs.world);
  check(holding, "the case arose: the car left the right lane and held a through lane");
  check(hs.end?.why === "missedExit" && hs.events.some((e) => e.id === "missedExit"), `held past the gore it is a missedExit: ended ${hs.end?.why}, ${hs.events.map((e) => e.id).join()}`);
  check(l.road !== "off-3", `and it is not on the exit road (${l.road})`);
  /* the exit taken is not a miss: the oracle's drives in 2 */
  const ok = runHighway(defOf("easy", seed), oracle()).hs;
  check(ok.end?.why === "through" && !ok.events.some((e) => e.id === "missedExit"), "the oracle on the same seed takes the exit and is not marked");
}

/* ---------------------------------------------------------------- 7 */
console.log("\n7. SETS: 7 ROUNDS, THE LAST THE HIGHWAY, OVER 80 SETS AT EACH LEVEL");
{
  check(SET_SIZE === 7, `SET_SIZE is ${SET_SIZE}`);
  for (const level of LEVELS) {
    let seven = 0, lastHw = 0, lvl = 0, onlyLast = 0, seeds = new Set();
    for (let i = 1; i <= 80; i++) {
      const s = drawLevelSet(i * 7919, level);
      if (s.length === 7) seven++;
      if (s[6]?.type.id === "highway") lastHw++;
      if (s[6]?.level === level && s[6]?.type.level === level) lvl++;
      if (s.filter((r) => r.type.id === "highway").length === 1) onlyLast++;
      if (s[6]) seeds.add(s[6].seed);
    }
    check(seven === 80 && lastHw === 80 && lvl === 80 && onlyLast === 80, `${level}: 80 sets of 80 have 7 rounds, the highway at that level once and last (${seven}, ${lastHw}, ${lvl}, ${onlyLast})  [M]`);
    check(seeds.size >= Math.min(5, (HIGHWAY_POOLS[level] ?? []).length), `${level}: the highway seeds drawn vary: ${seeds.size} distinct, all from the pool: ${[...seeds].every((s) => (HIGHWAY_POOLS[level] ?? []).includes(s))}  [M]`);
  }
  let ok = 0;
  for (let i = 1; i <= 80; i++) { const s = drawSet(i * 104729); if (s.length === 7 && s[6].type.id === "highway") ok++; }
  check(ok === 80, `rounds.js drawSet: 80 sets of 80 are 7 rounds ending in the highway (${ok})  [M]`);
}


/* ================================================================ SLICE 23: the merge driven by hand, the highway begun merged, speed you can feel
   Every negative line has its case-arose line directly above it. */
const mdefOf = (level, seed) => ({ ...highwayType(level, "merge"), seed });
const MERGE_POOLS = HIGHWAY_MERGE_POOLS;

/* ---------------------------------------------------------------- 8 */
console.log("\n8. THE MERGE ROUND: THE HIGHWAY'S ON-RAMP, DRIVEN BY HAND; " + HIGHWAY_MERGE_POOLS_RUN);
{
  for (const level of LEVELS) {
    const pool = MERGE_POOLS[level] ?? [];
    check(pool.length >= 5, `${level}: the merge pool holds ${pool.length} seeds (at least 5)`);
    let clean = 0, secs = [], startOk = 0, ends = new Set();
    for (const seed of pool.slice(0, 5)) {
      const def = mdefOf(level, seed), hs0 = newHighway(def), l0 = laneState(hs0.me, hs0.world);
      /* the start is stated here, not read from the module: the ramp (road on-3, one lane, not yet the acceleration lane) at 40 km/h to a km/h */
      if (l0.road === "on-3" && l0.lanes === 1 && !l0.accel && Math.abs(hs0.me.v * 3.6 - 40) < 0.5 && hs0.me.s > 0 && hs0.me.s < 150) startOk++;
      const { hs } = runHighway(def, oracle());
      ends.add(hs.end?.why);
      if (hs.end?.why === "merged" && hs.events.length === 0) { clean++; secs.push(hs.world.t - hs.t0); }
      else console.log(`      seed ${seed}: ${hs.end?.why} ${hs.events.map((e) => e.id).join()}`);
    }
    check(startOk === 5, `${level}: the round starts on the on-ramp (road on-3, before its acceleration lane) at 40 km/h, ${startOk} of 5 seeds  [M]`);
    check(clean === 5, `${level}: the oracle completes the merge clean (ends "merged", no fault) on ${clean} of the first 5 pool seeds (${secs.map((s) => s.toFixed(0)).join(", ")} s)  [M]`);
  }

  /* THE ACCELERATION ARC IS THE PLAYER'S OWN: a player who never touches the pedal (slider 0, no steer) is not brought up to the traffic's speed, and the round ends on running out of the lane or the time cap, never "merged" */
  {
    const def = mdefOf("easy", MERGE_POOLS.easy[0]);
    const { hs, trace } = runHighway(def, () => ({ steer: 0, slider: 0, signal: null }), { maxS: 70 });
    const vMax = Math.max(...trace.map((x) => x.v));
    check(vMax < 100 / 3.6 * 0.9, `the case: a hands-off player's speed never reached the traffic's (${(vMax * 3.6).toFixed(0)} km/h at most, against 100)  [M]`);
    check(hs.end != null && hs.end.why !== "merged", `and the round is not "merged" for it: ended ${hs.end?.why}`);
  }

  /* NO SIGNAL: the oracle in everything but the indicator; the merge is made and is marked noSignal */
  const mshaped = (mode, seed = MERGE_POOLS.easy[0]) => {
    const o = oracle();
    let shownAt = null, began = null;
    const policy = (hs) => {
      const inp = o(hs), t = hs.world.t;
      let signal = null;
      if (mode === "late" && inp.signal && Math.abs(hs.me.off ?? 0) > 0.12) { signal = inp.signal; shownAt = shownAt ?? t; }
      if (mode === "on") signal = inp.signal;
      return { ...inp, signal };
    };
    const run = runHighway(mdefOf("easy", seed), policy, { maxS: 70, hook: (h) => { if (h.mv && began == null) began = h.world.t; } });
    return { ...run, shownAt, began };
  };
  const none = mshaped("none"), late = mshaped("late"), on = mshaped("on"), ids = (r) => r.hs.events.map((e) => e.id);
  const moved = (r) => r.hs.end?.why === "merged" && r.began != null;
  check(moved(none), `the case arose: the merge was made with no indicator at all (ended ${none.hs.end?.why})`);
  check(ids(none).includes("noSignal"), `a merge with no indicator IS marked noSignal: ${ids(none).join()}`);
  const lead = late.began - late.shownAt;
  check(moved(late) && late.shownAt != null && lead >= 0.1 && lead <= 0.5, `the case arose: a merge began with the indicator on only ${lead.toFixed(2)} s before it (under the old 2 s)  [M]`);
  check(!ids(late).includes("noSignal") && !ids(late).includes("lateSignal"), `a merge with the indicator on only 0.3 s before the move is NOT marked: ${ids(late).join() || "no fault"}`);
  check(moved(on), "the case arose: a merge made with the indicator on (the oracle's own) ran to the end");
  check(!ids(on).includes("noSignal"), `and a merge with the indicator on is not marked noSignal: ${ids(on).join() || "no fault"}`);

  /* A SLOW MERGE IN FRONT OF A CAR: at 50 km/h, with the lane's nearest car put 6 m behind the player's tail and closing at 4 m/s over it (invented, as verify-rounds 26.11b's cut-in: a gap no sound driver takes),
     the car's own reaction marks it by slice 17's path rule (round.js reactionsOf): failedToYield, forcedBrake when it braked past the sim's harsh threshold. There is no "too slow" fault. */
  const cutIn = (level, seed, { cut = true, kmh = 50 } = {}) => {
    const def = mdefOf(level, seed), fixed = kmh / 3.6;
    let hs = newHighway(def), armed = !cut, built = null, onTicks = 0;
    const o = oracle({ fixed, takeGap: () => (armed ? true : false) });
    for (let i = 0; i < 20 * 70 && !hs.end; i++) {
      const inp = o(hs), l = laneState(hs.me, hs.world);
      if (!armed && l.accel && hs.me.s > l.path.clearAt + 1 && inp.signal === "left") onTicks++;
      if (!armed && onTicks >= 44) {
        const nb = adjacent(hs.world, hs.me, -1), car = nb?.behind ?? nb?.ahead;
        if (!car) return { built: false };
        const L = hs.world.course.at[hs.me.k].layout, p = L.paths[hs.me.route], q = L.paths[car.route], s = q.length - ((p.length - hs.me.s) + 4.5 + 6);
        if (s < q.stopAt + 1) return { built: false };
        hs = { ...hs, world: { ...hs.world, actors: hs.world.actors.map((a) => (a.id === car.id ? { ...a, s, v: hs.me.v + 4, lc: null } : a)) } };
        built = { car: car.id, v: hs.me.v }; armed = true;
      }
      hs = hwTick(hs, inp);
    }
    return { built: built != null || !cut, car: built?.car, hs, v: built?.v };
  };
  const seeds = MERGE_POOLS.easy.slice(0, 12), runs = seeds.map((sd) => ({ sd, ...cutIn("easy", sd) })).filter((r) => r.built && r.hs);
  const marked = runs.filter((r) => r.hs.events.some((e) => (e.id === "failedToYield" || e.id === "forcedBrake") && e.by === r.car));
  console.log(`        ${runs.length} cut-ins built over ${seeds.length} seeds, ${marked.length} marked by the car's reaction [M, this run]`);
  check(runs.length >= 5, `EXPOSURE: ${runs.length} cut-ins built (at least 5): a car put 6 m behind the player's tail in the lane, the player at ${(runs[0]?.v * 3.6).toFixed(0)} km/h`);
  check(runs.every((r) => r.hs.events.some((e) => e.id === "ranOutOfLane" || e.id === "failedToYield" || e.id === "forcedBrake" || e.id === "collision") || r.hs.end?.why === "merged"), "each ran its course (merged, or a fault of the lane)");
  check(marked.length >= 3, `EXPOSURE: ${marked.length} of the constructed merges at 50 km/h in front of a car are marked failedToYield or forcedBrake BY THAT CAR (at least 3)`);
  check(runs.every((r) => !r.hs.events.some((e) => e.id === "tooSlow" || e.id === "slow" || e.id === "underLimit")), "and no separate too-slow fault exists: none is raised in any of them");
  /* the same 50 km/h merge with nobody put behind is not marked by a reaction (its case arose: it merged) */
  const alone = seeds.map((sd) => ({ sd, ...cutIn("easy", sd, { cut: false }) })).filter((r) => r.hs && r.hs.end?.why === "merged");
  const aloneBad = alone.filter((r) => r.hs.events.some((e) => e.id === "failedToYield" || e.id === "forcedBrake"));
  console.log(`        the same 50 km/h merge with nobody put behind: ${alone.length} merged, ${aloneBad.length} marked by a reaction [M, this run]`);
  check(alone.length >= 5, `EXPOSURE: ${alone.length} merges at 50 km/h with no car put behind them were made (at least 5)`);
  check(aloneBad.length < marked.length, `a 50 km/h merge with nobody put behind it is marked by a reaction less often (${aloneBad.length} of ${alone.length}) than the same merge with a car put behind (${marked.length} of ${runs.length})`);

  /* THE ENDS: running out of the lane ends it (ranOutOfLane), and so does the time cap */
  {
    const o = oracle({ takeGap: () => false });   // signals and never moves: the sim forces the car onto the road at the lane's end
    const { hs } = runHighway(mdefOf("easy", MERGE_POOLS.easy[0]), o, { maxS: 70 });
    check(hs.end?.why === "ranOut" && hs.events.some((e) => e.id === "ranOutOfLane"), `a player who never moves over runs out of the lane: ended ${hs.end?.why}, ${hs.events.map((e) => e.id).join()}`);
    const v = highwayVerdict(hs);
    check(v.stars === 0 && v.faults.some((f) => f.id === "ranOutOfLane"), "and that is a verdict of no stars with ranOutOfLane in it");
  }
  /* THE VERDICT FITS THE ROUND'S SHAPE: a clean merge is three stars, why "through", task highwayMerge */
  {
    const { hs } = runHighway(mdefOf("easy", MERGE_POOLS.easy[0]), oracle());
    const v = highwayVerdict(hs);
    check(hs.end?.why === "merged" && v.stars === 3 && v.why === "through" && v.task === "highwayMerge" && Array.isArray(v.faults) && v.faults.length === 0, `a clean merge's verdict is the round card's shape: ${v.stars} stars, why ${v.why}, task ${v.task}`);
  }
}

/* ---------------------------------------------------------------- 9 */
console.log("\n9. THE HIGHWAY ROUND BEGINS MERGED: THE MAIN LINE, THE RIGHT LANE, AT THE LIMIT, CLEAR, NO MERGE INSTRUCTION");
{
  for (const level of LEVELS) {
    const pool = HIGHWAY_POOLS[level] ?? [];
    let right = 0, atLimit = 0, clear = 0, settle = 0, said3 = 0, minRatio = 9, maxRatio = 0, minNear = Infinity; const texts = [];
    for (const seed of pool.slice(0, 5)) {
      const def = defOf(level, seed), hs0 = newHighway(def), l0 = laneState(hs0.me, hs0.world), lim = limitAt(hs0.world.course, hs0.me);
      if (!l0.accel && l0.road === "hw-5" && l0.pos === l0.lanes - 1 && l0.lanes === 3) right++;
      const ratio = hs0.me.v / lim; minRatio = Math.min(minRatio, ratio); maxRatio = Math.max(maxRatio, ratio);
      if (Math.abs(ratio - 1) <= 0.1) atLimit++;
      const pose = driverPose(hs0.me, hs0.world.course);
      const near = Math.min(...hs0.world.actors.filter((a) => !a.player && !a.shadow).map((a) => { const q = poseOf(hs0.world, a); return Math.hypot(q.x - pose.x, q.y - pose.y); }));
      minNear = Math.min(minNear, near);
      if (near >= START_NEAR && hs0.world.actors.filter((a) => !a.player).length >= 20) clear++;
      /* run it: the first instruction comes at least SETTLE_S after the start, with the car in the right lane the whole of that time */
      let inRight = true;
      const { hs } = runHighway(def, oracle(), { hook: (h) => { if (h.n === 0) { const l = laneState(h.me, h.world); if (l.pos !== l.lanes - 1 || l.accel) inRight = false; } } });
      if (hs.said.length && hs.said[0].t - hs.t0 >= 1 - 1e-6 && inRight) settle++;
      texts.push(...hs.said.map((s) => s.text));
      if (hs.said.length === 3) said3++;
    }
    check(right === 5, `${level}: it starts on the highway's main line (road hw-5, three lanes, not an acceleration lane) in the RIGHT lane, ${right} of 5 seeds  [M]`);
    check(atLimit === 5, `${level}: at the limit (within 10% of it [instrument]: ${(minRatio * 100).toFixed(0)}% to ${(maxRatio * 100).toFixed(0)}% of the posted speed), ${atLimit} of 5  [M]`);
    check(clear === 5, `${level}: with its traffic already running (at least 20 other vehicles) and the player clear by verify-start's rule (nobody within ${START_NEAR} m; nearest ${minNear.toFixed(1)} m), ${clear} of 5  [M]`);
    check(settle === 5, `${level}: the first instruction comes at least 1 s (SETTLE_S) after the start with the car in the right lane the whole time, ${settle} of 5  [M]`);
    check(said3 === 5, `${level}: EXPOSURE: ${said3} of 5 drives said all three instructions (left lane, return, exit)`);
    check(texts.length === 15, `${level}: EXPOSURE: ${texts.length} instructions were said over the 5 drives (15 asked): ${[...new Set(texts)].join(" | ")}`);
    check(texts.every((t) => !/merge/i.test(t)), `${level}: and none of them is a merge instruction`);
  }
  const srcH = readFileSync(new URL("../src/game/highway.js", import.meta.url), "utf8");
  check(/start: merge \? \{ road: "on-3", end: "end" \} : \{ road: "hw-5", end: "end" \}/.test(srcH), "source text: the drive's start is hw-5 and only the merge round's is on-3");
  check(highwayType("easy").start.road === "hw-5" && highwayType("easy", "merge").start.road === "on-3", "and so the two types say");
}

/* ---------------------------------------------------------------- 10 */
console.log("\n10. THE SET: THE MERGE SLOT IS THE HAND-DRIVEN MERGE, THE LAST THE HIGHWAY, yield-merge ONLY IN PLAIN SLOTS");
{
  const draws = [];
  for (const level of LEVELS) for (let i = 1; i <= 80; i++) draws.push({ level, set: drawLevelSet(i * 7919 + 3, level) });
  for (let i = 1; i <= 80; i++) draws.push({ level: "easy", set: drawSet(i * 104729 + 11), legacy: true });
  const sevens = draws.filter((d) => d.set.length === 7);
  check(sevens.length === draws.length, `every one of ${draws.length} sets (80 at each level through drawLevelSet, 80 through drawSet) holds 7 rounds (${sevens.length})`);
  check(draws.every((d) => d.set[5]?.type.id === "highway-merge" && d.set[5].type.highway === true && d.set[5].type.mode === "merge" && d.set[5].type.task === "highwayMerge"), "the sixth round of every set is the hand-driven merge (type highway-merge, a highway round in merge mode)");
  check(draws.every((d) => d.set[6]?.type.id === "highway" && d.set[6].type.mode === "drive"), "and the seventh is the highway drive");
  check(draws.every((d) => d.set[5].type.pools.now.includes(d.set[5].seed) && d.set[5].level === d.level), "the merge round's seed is from its own level's merge pool");
  check(draws.every((d) => d.set.filter((r) => r.type.highway).length === 2), "and each set holds exactly two highway rounds, the sixth and the seventh");
  /* yield-merge: drawn only in the plain slots (the first four), never in the signal slot, the merge slot or the last; accel-merge is not drawn at all */
  let yPlain = 0, yElsewhere = 0, aAny = 0;
  const perSlot = { easy: [0, 0, 0, 0], medium: [0, 0, 0, 0], hard: [0, 0, 0, 0] };
  for (const d of draws) d.set.forEach((r, i) => { if (r.type.id === "yield-merge") { if (i < 4) { yPlain++; if (!d.legacy) perSlot[d.level][i]++; } else yElsewhere++; } if (r.type.id === "accel-merge") aAny++; });
  console.log(`        yield-merge in plain slot 1..4, per level over 80 sets [M, this run]: easy ${perSlot.easy}, medium ${perSlot.medium}, hard ${perSlot.hard}`);
  check(yPlain >= 80, `EXPOSURE: yield-merge was drawn ${yPlain} times in the plain slots over the ${draws.length} sets (at least 80)`);
  check(yElsewhere === 0, `yield-merge is never drawn in the signal, merge or highway slot (${yElsewhere} times)`);
  check(LEVELS.every((l) => perSlot[l].every((c) => c >= 1)), "EXPOSURE: every one of the four plain slots draws it, at every level");
  check(draws.length >= 240 && aAny === 0, `accel-merge is drawn in none of the ${draws.length} sets (${aAny})`);
  check(draws.every((d) => d.set.slice(0, 4).every((r) => r.type.id === "yield-merge" || TYPES.some((t) => t.id === r.type.id || t.hazardType?.id === r.type.id))), "the other plain slots are the plain types, as always");
}

/* ---------------------------------------------------------------- 11 */
console.log("\n11. SPEED YOU CAN FEEL: THE VIEW TIGHTENS WITH SPEED, AND THE CAR STAYS ON THE SCREEN");
{
  const V = 100 / 3.6, lens = lensOf(30);
  const frame = (w, h, v, tighten) => {
    const lead = Math.min(LEAD_MAX, Math.max(LEAD_MIN, v * LEAD_SECONDS)), k0 = zoomFor(w, h, lead, 0.55, 30), k = tighten ? speedZoom(k0, v, zoomFor(1e6, h, lead, 0.55, 30)) : k0;
    const cy = h * 0.55, per = Math.SQRT2 * lens.g;   // px of screen per metre of forward ground, per unit k
    return { k, k0, speed: per * k * v, carY: (cy + per * k * lead) / h, ahead: lead + cy / (per * k) };
  };
  const phone = [390, 760];
  const before = frame(...phone, V, false), after = frame(...phone, V, true);
  console.log(`        100 km/h on a 390 x 760 phone [M, this run]: before ${before.speed.toFixed(0)} px/s (${(before.speed / 760).toFixed(3)} screens/s), ${before.ahead.toFixed(0)} m ahead; after ${after.speed.toFixed(0)} px/s (${(after.speed / 760).toFixed(3)} screens/s), ${after.ahead.toFixed(0)} m ahead`);
  check(after.speed > before.speed * 1.25 && after.carY <= 0.92 + 1e-9, `at 100 km/h the road moves ${(after.speed / before.speed).toFixed(2)}x as fast across the phone's screen and the car is at ${(after.carY * 100).toFixed(0)}% of its height (at most 92%)`);
  check(frame(...phone, 50 / 3.6, true).k === frame(...phone, 50 / 3.6, false).k, "at 50 km/h and under the view is the chase camera's own, unchanged");
  /* REVISED IN SLICE 23 (first run: 1 FAIL): the bound was 0.92 flat, but [M, tools/scratch/s23/cary.mjs] the chase camera's OWN zoom puts the car at 0.92006 of the height on the 844 x 390 screen at every speed (its cap, not the tightening: unboosted and boosted agree to 14 digits there). The claim is what the tightening owns: it never takes the car lower than 92% or than the camera had it. */
  check([[390, 760], [844, 390], [360, 640], [1024, 768]].every(([w, h]) => [0, 5, 10, 14, 20, 27.8, 35].every((v) => frame(w, h, v, true).carY <= Math.max(0.92, frame(w, h, v, false).carY) + 1e-9)), "on four screens at seven speeds the tightening never takes the car lower than 92% or than the camera's own");
  check(frame(844, 390, V, true).k === frame(844, 390, V, false).k0 && frame(844, 390, V, false).carY >= 0.9, "the case arose: on a wide short screen the car is already at the bottom (so the cap binds and the view is the camera's own)");
  const srcR = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  check(/k = endless \? endlessZoom\(size\.w, size\.h, chase\.lead, k0, me\.v, car \? viewPast\(hs0\.car, car, me\.v\) : undefined\) : speedZoom\(k0, me\.v, zoomFor\(1e6, size\.h, chase\.lead, 0\.55, 30\)\)/.test(srcR), "HighwayRun applies speedZoom to the merge and highway rounds and the game's own endlessZoom to the endless run (source text; REVISED slice 25: the endless run has its own speed zoom, endless.js endlessZoom, verify-endless 11, and the rounds keep speedZoom unchanged; REVISED 23 December 2026: with the view a car past its top speed downhill needs, endless.js viewPast, verify-climbs 9)");
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
