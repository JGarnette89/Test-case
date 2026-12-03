/* =====================================================================
   THE HIGHWAY DRIVE (slice 19; src/game/highway.js, tools/lib/highway-drive.mjs). Expectations are stated here in the check, not read from the module's constants
   where a wrong constant would still satisfy them. Every negative assertion has its case-arose line directly above it.

     1. The map loads, the drive starts clear, and the instructions fire in order and in time.
     2. An oracle completes the task with no fault, on at least 5 seeds per level (the pools).
     3. The fog is line of sight (slice 20): a car behind another is not drawn, it is drawn once the line clears, an unshadowed car in any direction is drawn, the sim is unmoved.
     4. The signal and the rule (slice 20): two visible buttons, a tap stays on until the change completes; a change is noSignal only with no indicator from 2 s before it to its end.
     5. The assist: it settles a car from 1 m off within 3 s, and never carries it over a line.
     6. missedExit arises in a constructed run that holds a through lane past the exit.
     7. Sets: 7 rounds, the last the highway, over 80 sets at each level.
   Usage: node tools/verify-highway.mjs
   ===================================================================== */
import { highwayType, newHighway, hwTick, laneState, toExit, sightFog, eyeAt, footprintOf, HIGHWAY_POOLS } from "../src/game/highway.js";
import { signalRects } from "../src/game/signalbuttons.js";
import { controls, SLIDER_W } from "../src/iso/controls.js";
import { readFileSync } from "node:fs";
import { oracle, runHighway, speedSlider } from "./lib/highway-drive.mjs";
import { SET_SIZE, drawSet } from "../src/game/rounds.js";
import { drawLevelSet } from "../src/game/levelset.js";
import { poseOf, DT } from "../src/sim/crossing.js";
import { driverPose } from "../src/sim/drive.js";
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
  check(calls.map((c) => c.n).join() === "0,1,2,3" && hs.said.map((s) => s.n).join() === "0,1,2,3", `${level}: the four instructions are said once each, in order (merge, left lane, return, exit)`);
  const c1 = calls.find((c) => c.n === 1), c2 = calls.find((c) => c.n === 2), c3 = calls.find((c) => c.n === 3);
  check(c1 && !c1.accel && c1.pos === c1.lanes - 1, `${level}: "move into the left lane" is said once the car is merged and in the right lane (seed ${seed})`);
  /* the case arose: the left lane was held and the return said */
  check(hs.said.length === 4 && hs.reached[1], `${level}: the left lane was reached, so the return is judged`);
  check(hs.said[2].t - hs.said[1].t >= 5, `${level}: "return to the right lane" came ${(hs.said[2].t - hs.said[1].t).toFixed(1)} s after the left lane was asked, over the 5 s hold  [M]`);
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
console.log("3. THE FOG IS LINE OF SIGHT: A CAR BEHIND ANOTHER IS NOT DRAWN, THE SAME CAR IS DRAWN ONCE THE LINE CLEARS, ANY UNSHADOWED CAR IS DRAWN, THE SIM IS UNMOVED");
{
  const eye = { x: 0, y: 0 };
  const car = (id, x, y, heading = 0) => ({ id, x, y, heading, length: 4.5, width: 1.8 });
  const me = { id: "me", player: true, x: -2, y: 0, heading: 0 };
  const idsOf = (list) => list.shown.map((a) => a.id);
  /* the stated geometry: from the eye at the origin, a car 20 m ahead on the axis, one 40 m ahead behind it on the same line */
  const A = car("A", 20, 0), B = car("B", 40, 0);
  const behind = sightFog(eye, [me, A, B]);
  check(idsOf(behind).includes("A") && idsOf(behind).includes("me"), "the nearer car, and the player's own, are drawn");
  check(!idsOf(behind).includes("B") && behind.hidden.some((a) => a.id === "B"), "a car directly behind another, as seen from the eye, is NOT drawn");
  const clear = sightFog(eye, [me, A, car("B", 40, 9)]);
  check(idsOf(clear).includes("B"), "the same car 9 m to the side, once the line clears, IS drawn");
  /* the case arose that the near car is what hides it: with the near car gone, the far one is drawn */
  check(idsOf(sightFog(eye, [me, B])).includes("B"), "the case arose: the far car is drawn when the near car is not there (it was the near car that hid it)");
  /* an unshadowed car in any direction is drawn */
  const dirs = [car("N", 0, -30), car("S", 0, 30), car("W", -30, 0), car("E", 60, 12), car("NW", -25, -25), car("SE", 25, 25)];
  const all8 = sightFog(eye, [me, ...dirs]);
  check(dirs.every((d) => idsOf(all8).includes(d.id)), "with nothing in the way, a car ahead, behind, to either side and on the diagonals is drawn (no cone, no mirror)");
  /* a truck's footprint is longer and wider and shadows more than a car's */
  const wide = sightFog(eye, [me, { ...A, length: 12, width: 2.6, id: "T" }, car("C", 40, 2.2)]);
  check(!idsOf(wide).includes("C"), "a wide footprint shadows what a car's would not (a truck at 20 m hides a car 2.2 m off its line at 40 m)");
  /* ON REAL TRAFFIC every tick: the sight-line test, stated another way (the segment from the eye to a car's centre crosses another vehicle's footprint edge) agrees with the fog */
  const segHit = (p, q, a, b) => {
    const d = (o, u, v) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
    return d(p, q, a) * d(p, q, b) < 0 && d(a, b, p) * d(a, b, q) < 0;
  };
  let hiddenN = 0, shownN = 0, mismatch = 0, behindCar = 0;
  const fogHs = { ...newHighway(defOf("hard", HIGHWAY_POOLS.hard[0] ?? 1)) };
  const { hs: endH } = runHighway(defOf("hard", HIGHWAY_POOLS.hard[0] ?? 1), oracle(), { maxS: 60, hook: (h) => {
    const mePose = driverPose(h.me, h.world.course), poses = h.world.actors.filter((a) => !a.shadow && !a.offLane).map((a) => (a.player ? { ...mePose, id: a.id, player: true } : { ...poseOf(h.world, a), id: a.id }));
    const e = eyeAt(mePose, h.me), f = sightFog(e, poses), hid = new Set(f.hidden.map((a) => a.id));
    for (const q of poses) {
      if (q.player) continue;
      if (Math.hypot(q.x - e.x, q.y - e.y) > 1400) continue;   // inside the shadows' reach (FOG_RANGE 1500) [instrument]
      const blockers = poses.filter((o) => !o.player && o.id !== q.id);
      const blocked = blockers.some((o) => { const fp = footprintOf(o); return fp.some((c, i) => segHit(e, q, c, fp[(i + 1) % 4])); });
      if (blocked) behindCar++;
      if (hid.has(q.id)) hiddenN++; else shownN++;
      if (blocked !== hid.has(q.id)) mismatch++;
    }
  } });
  check(hiddenN >= 50 && shownN >= 500 && behindCar >= 50, `the case arose on a hard-level drive: ${hiddenN} car-ticks hidden, ${shownN} drawn, ${behindCar} with another vehicle across the line of sight [M, this run]`);
  check(mismatch === 0, `on every tick of that drive a car is hidden exactly when another vehicle's footprint crosses the line from the eye to it (${mismatch} disagreements of ${hiddenN + shownN})`);
  /* DRAWING ONLY: the sim is identical with the fog on and off, 20 sampled ticks */
  const snap = (h) => JSON.stringify([h.world.t, h.me.s, h.me.off, h.me.v, h.world.actors.map((a) => [a.id, a.s, a.v, a.route])]);
  const A1 = [], B1 = [];
  let calls = 0, mutated = 0;
  const drive = (fogOn, out) => {
    let n = 0;
    runHighway(defOf("medium", HIGHWAY_POOLS.medium[0] ?? 1), oracle(), { maxS: 30, hook: (h) => {
      if (fogOn) {
        const mePose = driverPose(h.me, h.world.course), poses = h.world.actors.filter((a) => !a.shadow && !a.offLane).map((a) => (a.player ? { ...mePose, id: a.id, player: true } : { ...poseOf(h.world, a), id: a.id }));
        const before = JSON.stringify(poses); sightFog(eyeAt(mePose, h.me), poses); calls++; if (JSON.stringify(poses) !== before) mutated++;
      }
      if (n++ % 30 === 0 && out.length < 20) out.push(snap(h));
    } });
  };
  drive(false, A1); drive(true, B1);
  check(A1.length === 20 && B1.length === 20 && calls > 400, `the case arose: 20 ticks sampled in each run, the fog computed ${calls} times in the second  [M]`);
  check(A1.every((x, i) => x === B1[i]) && mutated === 0, "the sim is identical with the fog on and off at all 20 sampled ticks (the player, the cars and the clock), and the fog never changes the poses it reads");
  void fogHs; void endH;
}

/* ---------------------------------------------------------------- 4 */
console.log("\n4. THE SIGNAL YOU CAN FIND, AND THE FORGIVING RULE: A CHANGE IS MARKED noSignal ONLY IF NO INDICATOR TOWARD ITS SIDE WAS ON FROM 2 s BEFORE IT BEGAN TO ITS END");
{
  const size = { w: 390, h: 760 }, rects = signalRects(size);
  check(rects.length === 2 && rects[0].kind === "left" && rects[1].kind === "right", "two indicator buttons, LEFT and RIGHT");
  check(rects.every((r) => r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w - SLIDER_W && r.y + r.h <= size.h), "each is 44 px or more each way, on the screen, and clear of the pedal slider");
  const a = rects[0], b = rects[1];
  check(a.x + a.w <= b.x || b.x + b.w <= a.x, "and the two do not overlap");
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

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
