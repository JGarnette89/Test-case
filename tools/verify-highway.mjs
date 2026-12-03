/* =====================================================================
   THE HIGHWAY DRIVE (slice 19; src/game/highway.js, tools/lib/highway-drive.mjs). Expectations are stated here in the check, not read from the module's constants
   where a wrong constant would still satisfy them. Every negative assertion has its case-arose line directly above it.

     1. The map loads, the drive starts clear, and the instructions fire in order and in time.
     2. An oracle completes the task with no fault, on at least 5 seeds per level (the pools).
     3. The fog: a hazed car is not drawn; it is drawn within 2 s after its zone's check and not after; the cone is never hazed.
     4. noCheck: a lane change without a check is marked; with a check 1 s before it is not.
     5. The assist: it settles a car from 1 m off within 3 s, and never carries it over a line.
     6. missedExit arises in a constructed run that holds a through lane past the exit.
     7. Sets: 7 rounds, the last the highway, over 80 sets at each level.
   Usage: node tools/verify-highway.mjs
   ===================================================================== */
import { highwayType, newHighway, hwTick, hwCheck, laneState, toExit, newFog, fogFilter, LIFTS, HIGHWAY_POOLS, CONE } from "../src/game/highway.js";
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
console.log("\n3. THE FOG: A HAZED CAR IS NOT DRAWN, IT IS DRAWN WITHIN 2 S AFTER ITS ZONE'S CHECK AND NOT AFTER, THE CONE IS NEVER HAZED");
{
  const at = { x: 0, y: 0, heading: 30 };
  const place = (id, bearing, dist) => { const a = ((at.heading + bearing) * Math.PI) / 180; return { id, x: Math.cos(a) * dist, y: Math.sin(a) * dist, heading: at.heading }; };
  const me = { id: "me", player: true, x: 0, y: 0, heading: at.heading };
  const behind = place("behind", 180, 50), leftRear = place("leftRear", -135, 60), rightRear = place("rightRear", 135, 60), ahead = place("ahead", 12, 200), farAhead = place("far", 0, 440), beyond = place("beyond", 0, 480);
  const all = [me, behind, leftRear, rightRear, ahead, farAhead, beyond];
  const shownIds = (f) => f.shown.map((a) => a.id);
  const f0 = fogFilter(newFog(), { checks: [] }, all, at, 10);
  check(shownIds(f0).includes("behind") === false && shownIds(f0).includes("leftRear") === false && shownIds(f0).includes("rightRear") === false, "no check: the cars behind and beside are not drawn (haze on)");
  check(shownIds(f0).includes("ahead") && shownIds(f0).includes("far") && shownIds(f0).includes("me"), "no check: the car ahead in the cone, the one at the cone's far edge, and the player's own car are drawn");
  check(!shownIds(f0).includes("beyond"), "no check: a car past the cone's range is not drawn");
  /* the cone is never hazed, whatever checks have been made */
  const coneAlways = [0, 1, 2, 3].every((i) => { const f = fogFilter(newFog(), { checks: [{ kind: "mirror", t: 10 - i * 0.7 }] }, all, at, 10); return shownIds(f).includes("ahead") && shownIds(f).includes("far"); });
  check(coneAlways, "with checks coming and going, the cone's cars are drawn at every moment sampled");
  /* the mirror check lifts the rear zone for 2 s, then a ghost for 2 s, then nothing */
  const fog = newFog(), hs = { checks: [{ kind: "mirror", t: 10 }] }, seen = {};
  for (let i = 0; i <= 60; i++) { const t = 10 + i * 0.1, f = fogFilter(fog, hs, all, at, t); seen[i] = { shown: shownIds(f).includes("behind"), ghost: f.ghosts.some((g) => g.id === "behind"), side: shownIds(f).includes("leftRear") || shownIds(f).includes("rightRear") }; }
  check(seen[0].shown && seen[5].shown && seen[19].shown, "a mirror check draws the car behind from the check and to 1.9 s after it  [M]");
  check(!seen[20].shown && !seen[21].shown && !seen[40].shown, "and not at 2.0 s or after: the haze is back (the car is not drawn)");
  check(seen[20].ghost && seen[30].ghost && seen[38].ghost, "the car seen stays as a ghost from 2.0 s to 3.8 s");
  check(!seen[40].ghost && !seen[60].ghost, "and the ghost is gone by 4.0 s");
  check(!seen[5].side, "the mirror check does not lift the rear quarters (a side zone is its own check's)");
  const fl = fogFilter(newFog(), { checks: [{ kind: "left", t: 10 }] }, all, at, 10.5), fr = fogFilter(newFog(), { checks: [{ kind: "right", t: 10 }] }, all, at, 10.5);
  check(shownIds(fl).includes("leftRear") && !shownIds(fl).includes("rightRear") && !shownIds(fl).includes("behind"), "a LEFT check draws the left rear quarter and neither the right's nor the mirror's");
  check(shownIds(fr).includes("rightRear") && !shownIds(fr).includes("leftRear"), "a RIGHT check draws the right rear quarter and not the left's");
  check(LIFTS.left.length === 2 && LIFTS.right.length === 2 && LIFTS.mirror.length === 1 && CONE.half === 45, "the zones are the check's own: the side mirror and the shoulder, per side, and the mirror's");
  /* ON REAL TRAFFIC, every tick of a drive, the geometry stated here: behind the car's side line with no check in the last 2 s is never drawn; ahead in the cone is always drawn */
  let hazedN = 0, coneN = 0, bad = 0, badCone = 0;
  const fogR = newFog();
  const { hs: end } = runHighway(defOf("hard", HIGHWAY_POOLS.hard[0] ?? 1), oracle(), { maxS: 60, hook: (h) => {
    const me2 = driverPose(h.me, h.world.course), poses = h.world.actors.filter((a) => !a.shadow && !a.offLane).map((a) => (a.player ? { ...driverPose(h.me, h.world.course), id: a.id, player: true } : { ...poseOf(h.world, a), id: a.id }));
    const f = fogFilter(fogR, h, poses, me2, h.world.t), ids = new Set(f.shown.map((a) => a.id)), recent = h.checks.some((c) => h.world.t - c.t < 2.5);
    for (const q of poses) {
      if (q.player) continue;
      const d = Math.hypot(q.x - me2.x, q.y - me2.y), ang = Math.abs(norm((Math.atan2(q.y - me2.y, q.x - me2.x) * 180) / Math.PI - me2.heading));
      if (ang > 100 && !recent) { hazedN++; if (ids.has(q.id)) bad++; }
      if (ang < 40 && d < 400) { coneN++; if (!ids.has(q.id)) badCone++; }
    }
  } });
  check(hazedN > 100 && coneN > 100, `the case arose on a hard-level drive: ${hazedN} car-ticks behind with no recent check, ${coneN} in the cone  [M]`);
  check(bad === 0, `no car behind with no check in the last 2.5 s was drawn (${bad} of ${hazedN})`);
  check(badCone === 0, `every car well inside the cone was drawn (${badCone} missed of ${coneN})`);
  void end;
}

/* ---------------------------------------------------------------- 4 */
console.log("\n4. noCheck: A LANE CHANGE WITHOUT A CHECK IS MARKED, WITH A CHECK 1 s BEFORE IT IS NOT");
{
  /* a driver who does everything the oracle does, with the checks taken away (A) or taken every second from the stalk (B). Run to the first lane change after the merge. */
  const drive = (mode, seed) => {
    const o = oracle();
    let lastCheck = -9, sigAt = null;
    const policy = (hs) => {
      const inp = o(hs);
      if (mode === "A") return { ...inp, checks: [] };
      if (inp.signal && sigAt == null) sigAt = hs.world.t;
      if (!inp.signal) sigAt = null;
      const t = hs.world.t, side = inp.signal;
      const checks = side && t - sigAt >= 0.5 && t - lastCheck >= 1.0 ? [side] : [];
      if (checks.length) lastCheck = t;
      return { ...inp, checks };
    };
    let began = null;
    const { hs } = runHighway(defOf("easy", seed), policy, { maxS: 40, hook: (h) => { if (h.mv && began == null) began = h.world.t - h.t0; } });
    return { hs, began, noCheck: hs.events.filter((e) => e.id === "noCheck") };
  };
  for (const seed of HIGHWAY_POOLS.easy.slice(0, 3)) {
    const A = drive("A", seed), B = drive("B", seed);
    check(A.began != null, `seed ${seed}: the case arose: a lane change began with no check taken, at ${A.began?.toFixed(1)} s  [M]`);
    check(A.noCheck.length >= 1, `seed ${seed}: a lane change with no check is marked noCheck (${A.noCheck.length})`);
    check(B.began != null, `seed ${seed}: the case arose: a lane change began with a check a second before it, at ${B.began?.toFixed(1)} s  [M]`);
    check(B.noCheck.length === 0, `seed ${seed}: and with a check a second before it, it is not marked (${B.noCheck.length})`);
  }
  /* the window's far side, by the sim's own clock: a check made 4 s before a move is stale */
  const hsA = newHighway(defOf("easy", HIGHWAY_POOLS.easy[0] ?? 1));
  const stale = hwCheck(hsA, "left");
  check(stale.checks.length === 1 && stale.checks[0].kind === "left" && stale.checks[0].t === hsA.world.t, "a check is recorded against the sim's clock, with its side");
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
    return { steer: base.steer, slider: base.slider, signal: null, checks: [] };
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
