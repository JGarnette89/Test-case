/* =====================================================================
   THE CODE REVIEW'S FIXES (13 December 2026, the Claude Doc "Your Turn code review"; fixed 14 December on the branch review-fixes).
   One section per fix, each with its own line asserting the case arose.

   1. Finding 1: "you held up the cross traffic" (impededFromBox) is judged only while the player is still WAITING in the box (round.js roundTick), never while
      the car is driving out after GO. A player who sits in the box past the light's end and holds a cross driver still commits it.
   2. Finding 2: Endless's 3D cars are dropped once they have been missing DROP_AFTER updates (three/actors.js); a car missing for less keeps its model.
      Needs the `three` package (npm install), as verify-endless and verify-three do.
   3. Finding 6: the window behind the player is always BEHIND_PAST_SIGHT past the sight (endless.js behindFor), so cars are placed behind with the low camera on.
   4. Finding 7: the round's praise ("Threaded the needle.", "Right on time.") is given only on a round with no fault.
   5. Findings 15 and 16 (source text): a run's stop tears the stage down once, and the Endless best is read again before it is written.
   ===================================================================== */
import { readFileSync } from "node:fs";
import { TYPES, SIGNAL_TYPES } from "../src/game/rounds.js";
import { impededBy } from "../src/game/round.js";
import { driveDecision, late, eager, offset } from "./lib/round-drive.mjs";
import { movementLight } from "../src/sim/signal.js";
import { blockedBy, AT_REST, poseOf, DT } from "../src/sim/crossing.js";
import { newEndless, withLowCam, enTick, sightFor, behindFor, WINDOW_BEHIND, BEHIND_PAST_SIGHT } from "../src/game/endless.js";
import { lowSightFor } from "../src/game/lowcam.js";
import { CARS, DEFAULT_CAR } from "../src/game/cars.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
const ALL = [...TYPES, ...SIGNAL_TYPES];
/* `node tools/verify-reviewfixes.mjs 3 4` runs only those sections. */
const ONLY = process.argv.slice(2).map(Number).filter(Boolean), on = (n) => !ONLY.length || ONLY.includes(n);
const pooled = (type) => ["now", "wait"].flatMap((pool) => type.pools[pool].map((seed) => ({ type, pool, seed })));

if (on(1)) {
console.log("\n1. HELD UP THE CROSS TRAFFIC: ONLY WHILE YOU WAIT IN THE BOX");
  const BOX = ALL.filter((t) => t.waitIn === "box");
  const lightOf = (rs) => { const L = rs.world.course.at[rs.me.k ?? 0].layout, p = L.paths[rs.me.route]; return movementLight(L.signal, L.legs[p.from].base, p.intent, rs.world.t, rs.world.lights?.[rs.me.k ?? 0]?.live ?? null); };
  /* lightOf and crossHeld below restate verify-rounds 23.3b's readings (the player's own light; a cross driver with a green, short of its line, that the sim says must wait for the player). */
  /* A GO 1 s and 2 s after the first opening (the review's measurement: an instant GO never showed it). `wouldHave` counts the runs in which the old rule (impededBy asked on every
     tick from the freeze to the end) names a held cross driver after GO: the case that faulted before. */
  let runs = 0, faultedAfterGo = 0, zero = 0, wouldHave = 0;
  const bad = [];
  for (const x of [1, 2]) for (const type of BOX) for (const { seed } of pooled(type)) {
    let old = false, at = null;
    const r = driveDecision(type, seed, type.cars, () => late(x), { onTick: (b, a) => {
      if (a.phase === "gone" && b.phase === "gone" && impededBy(b, a)) old = true;
      if (at == null && a.events.some((e) => e.id === "impededFromBox")) at = b.phase;
    } });
    if (!r) continue;
    runs++; if (old) wouldHave++;
    if (at === "gone") { faultedAfterGo++; bad.push(`${type.id}#${seed}@${x}s`); }
    if (old && r.verdict.stars === 0) zero++;
  }
  console.log(`        ${runs} box runs with a GO 1 s and 2 s after the first opening; in ${wouldHave} the old rule named a held cross driver after GO [M, this run]`);
  check(wouldHave >= 5, `EXPOSURE: in ${wouldHave} runs a cross driver waited on its green for the player's car still driving out of the box (at least 5)`);
  check(faultedAfterGo === 0, `the fault is never given after GO (${faultedAfterGo} runs)${bad.length ? ` -- ${bad.slice(0, 5).join(" ")}` : ""}`);
  check(wouldHave > 0 && zero === 0, `and none of those runs scores 0 stars (${zero})`);

  /* THE VIOLATION STILL STANDS: a player who holds in the box past the light's end until a cross driver with a green is standing held by their car (verify-rounds 23.3b's policy, restated). */
  const crossHeld = (rs) => {
    const w = rs.world, me = rs.me, L = w.course.at[me.k].layout, mine = L.legs[L.paths[me.route].from].base, live = w.lights?.[me.k]?.live ?? null;
    return w.actors.some((a) => !a.player && !a.shadow && a.route != null && !a.going && L.paths[a.route] && L.legs[L.paths[a.route].from].base !== mine && a.s < L.paths[a.route].stopAt && a.v < AT_REST
      && movementLight(L.signal, L.legs[L.paths[a.route].from].base, L.paths[a.route].intent, w.t, live) === "green" && blockedBy(a, me, L, 1, w.t, live));
  };
  const holdUntilHeld = () => ({ policy: (rs) => (lightOf(rs) === "red" && crossHeld(rs) ? "go" : "hold") });
  const rows = BOX.flatMap((type) => pooled(type).filter((x) => x.pool === "now").map((x) => ({ x, r: driveDecision(type, x.seed, type.cars, holdUntilHeld) }))).filter((e) => e.r && e.r.rs.phase === "gone" && e.r.rs.decision.goAt != null);
  const commit = rows.filter((e) => e.r.verdict.faults.some((f) => f.id === "impededFromBox"));
  check(rows.length >= 3, `EXPOSURE: ${rows.length} runs held in the box past the light's end until a cross driver with a green stood held by the player (at least 3)`);
  check(rows.length > 0 && commit.length === rows.length, `each of them still commits the fault while waiting (${commit.length} of ${rows.length})`);
  const src = readFileSync(new URL("../src/game/round.js", import.meta.url), "utf8");
  check(/def\.waitIn === "box" && rs\.phase === "waiting" && !rs\.events\.some\(\(e\) => e\.id === "impededFromBox"\)/.test(src), "roundTick asks impededBy only while the phase is waiting (source text)");
}

if (on(2)) {
console.log("\n2. ENDLESS LETS GO OF THE CARS IT HAS FINISHED WITH (needs three)");
  let THREE = null, act = null;
  try { THREE = await import("three"); act = await import("../src/game/three/actors.js"); } catch (e) { console.log(`        three did not load: ${e.code ?? e.message}`); }
  check(!!act, "three/actors.js loads (the `three` package is installed: npm install)");
  if (act) {
    const { newActors, updateActors, DROP_AFTER } = act;
    const car = (id, x) => ({ id, n: id, x, y: 0, z: 0, heading: 0, length: 4.5, width: 1.8, height: 1.5 });
    /* A stream as Endless makes it: ten cars on screen, one retired and one new every ten frames, for 5000 frames (510 ids in all). */
    const A = newActors(new THREE.Group());
    let most = 0, ids = new Set();
    for (let f = 0; f < 5000; f++) { const b = Math.floor(f / 10), list = []; for (let i = 0; i < 10; i++) { list.push(car(b + i, i * 10)); ids.add(b + i); } updateActors(A, list, f / 60); most = Math.max(most, A.byId.size); }
    const bound = 10 + Math.ceil(DROP_AFTER / 10) + 1;
    console.log(`        ${ids.size} cars streamed past over 5000 updates; models kept at most ${most}, at the end ${A.byId.size} (${A.group.children.length} groups in the scene) [M, this run]`);
    check(ids.size >= 500, `EXPOSURE: ${ids.size} different cars passed through the stage (at least 500)`);
    check(most <= bound && A.group.children.length === A.byId.size, `the models kept never pass the ten on screen plus those missing under DROP_AFTER (${most}, bound ${bound}), and the scene holds no more groups than the lookup (${A.group.children.length})`);
    /* A car that drops out of the list for less than DROP_AFTER updates keeps its own model; one missing for DROP_AFTER is gone, and is built again if it returns. */
    const B = newActors(new THREE.Group());
    updateActors(B, [car(1, 0), car(2, 5)], 0); const first = B.byId.get(1);
    for (let f = 0; f < DROP_AFTER - 1; f++) updateActors(B, [car(2, 5)], 0);
    check(B.byId.get(1) === first && first.root.visible === false, `a car missing for ${DROP_AFTER - 1} updates is hidden and keeps its model`);
    updateActors(B, [car(1, 0), car(2, 5)], 0);
    check(B.byId.get(1) === first && first.root.visible === true, "and when it returns the same model is shown again, not rebuilt");
    for (let f = 0; f < DROP_AFTER; f++) updateActors(B, [car(2, 5)], 0);
    check(!B.byId.has(1) && !B.group.children.includes(first.root), `a car missing for ${DROP_AFTER} updates is dropped from the lookup and the scene`);
    updateActors(B, [car(1, 0), car(2, 5)], 0);
    check(B.byId.has(1) && B.byId.get(1) !== first && B.byId.get(1).root.visible, "and if it comes back it is built again and shown");
  }
}

if (on(3)) {
console.log("\n3. CARS ARE PLACED BEHIND YOU WITH THE LOW CAMERA");
  const ids = Object.keys(CARS);
  const top = ids.map((id) => ({ id, w: newEndless(1, { car: id }).world })), low = ids.map((id) => ({ id, w: withLowCam(newEndless(1, { car: id })).world }));
  check(top.every(({ id, w }) => w.shapeSight === sightFor(id) && w.shapeBehind === behindFor(w.shapeSight) && w.shapeBehind - w.shapeSight >= BEHIND_PAST_SIGHT), `top-down, every car's window reaches ${BEHIND_PAST_SIGHT} m or more behind its sight (the narrowest band ${Math.min(...top.map(({ w }) => w.shapeBehind - w.shapeSight))} m)`);
  check(low.every(({ id, w }) => w.shapeSight === lowSightFor(id) && w.shapeBehind - w.shapeSight >= BEHIND_PAST_SIGHT), `with the low camera, every car's window reaches ${BEHIND_PAST_SIGHT} m or more behind its sight, the haze's end plus 20 m (sights ${Math.min(...low.map(({ w }) => w.shapeSight))} to ${Math.max(...low.map(({ w }) => w.shapeSight))} m)`);
  check(newEndless(1, { car: DEFAULT_CAR }).world.shapeBehind === WINDOW_BEHIND && newEndless(1, { car: null }).world.shapeBehind === WINDOW_BEHIND, `the default car's top-down run keeps its ${WINDOW_BEHIND} m window, as before`);
  /* The swimmer in the default car, 4 seeds x 60 s, low camera against top-down: a car new to the world counts as placed behind when it is behind the player's direction of travel. */
  const placed = (low) => {
    let ahead = 0, behind = 0, T = 0;
    for (const seed of [1, 2, 3, 4]) {
      let es = low ? withLowCam(newEndless(seed)) : newEndless(seed); const pol = swimmer(), known = new Set(es.world.actors.map((a) => a.id)); let last = poseOf(es.world, es.me);
      for (let i = 0; i < 60 / DT && !es.end; i++) {
        es = enTick(es, pol(es)); T += DT;
        const w = es.world, mp = poseOf(w, es.me), d = [mp.x - last.x, mp.y - last.y]; last = mp;
        for (const a of w.actors) { if (known.has(a.id)) continue; known.add(a.id); if (a.placed == null) continue; const p = poseOf(w, a); if ((p.x - mp.x) * d[0] + (p.y - mp.y) * d[1] < 0) behind++; else ahead++; }
      }
    }
    return { ahead, behind, perMin: behind / (T / 60) };
  };
  const L = placed(true), U = placed(false);
  console.log(`        the swimmer, 4 seeds x 60 s [M, this run]: low camera ${L.ahead} placed ahead, ${L.behind} behind (${L.perMin.toFixed(1)} a minute); top-down ${U.ahead} ahead, ${U.behind} behind (${U.perMin.toFixed(1)} a minute); the review measured 0 a minute low before the fix`);
  check(U.behind >= 10, `EXPOSURE: top-down, ${U.behind} cars were placed behind (at least 10)`);
  check(L.perMin >= 0.5 * U.perMin && L.ahead >= 0.5 * U.ahead, `with the low camera, cars are placed behind at least half as often as top-down (${L.perMin.toFixed(1)} against ${U.perMin.toFixed(1)} a minute), and ahead still at least half as often (${L.ahead} against ${U.ahead})`);
}

if (on(4)) {
console.log("\n4. PRAISE ONLY ON A ROUND WITH NO FAULT");
  /* The first 8 seeds of each pool of every type, driven eager and with a GO 1 s after the freeze: the policies that give early GOs, GOs inside an opening, and GOs into a red. */
  let runs = 0, faulted = 0, praisedFault = 0, praisedClean = 0, wouldHave = 0;
  const bad = [];
  for (const type of ALL.filter((t) => !t.accel)) for (const { seed } of pooled(type).filter((x, i, all) => all.filter((y) => y.pool === x.pool).indexOf(x) < 8)) for (const make of [eager, () => offset(1.0)]) {
    const r = driveDecision(type, seed, type.cars, make);
    if (!r) continue;
    runs++;
    const v = r.verdict, t = r.rs.decision.timing;
    if (v.faults.length) { faulted++; if (r.rs.end?.why === "through" && (t?.kind === "early" || t?.kind === "inside")) wouldHave++; }
    if (v.praise.some((p) => p.id === "threaded" || p.id === "quick")) { if (v.faults.length) { praisedFault++; bad.push(`${type.id}#${seed}[${v.faults.map((f) => f.id)}]`); } else praisedClean++; }
  }
  console.log(`        ${runs} runs; ${faulted} with a fault, of which ${wouldHave} went through on an early or timely GO (the case that was praised before); ${praisedClean} clean runs praised [M, this run]`);
  check(wouldHave >= 5, `EXPOSURE: ${wouldHave} faulted runs went through on an early or timely GO (at least 5)`);
  check(praisedFault === 0, `no run with a fault is praised "Threaded the needle." or "Right on time." (${praisedFault})${bad.length ? ` -- ${bad.slice(0, 5).join(" ")}` : ""}`);
  check(praisedClean >= 10, `clean runs are still praised (${praisedClean}, at least 10)`);
}

if (on(5)) {
console.log("\n5. ONE STOP, AND THE BEST READ BEFORE IT IS WRITTEN (source text)");
  const g = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), h = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  const stops = [...g.matchAll(/const stop = \(\) => \{\s*(if \(stopped\) return;)?/g), ...h.matchAll(/const stop = \(\) => \{\s*(if \(stopped\) return;)?/g)];
  check(stops.length === 3 && stops.every((m) => m[1]), `every stop (the round, the replay and the highway run, which Endless uses) returns at once if it has already run (${stops.filter((m) => m[1]).length} of ${stops.length})`);
  check(/readJSON\(scoreKeyOf\(car\), null\)\.then\(\(was\) => \(Number\.isFinite\(was\) && was >= nb \? null : writeJSON\(scoreKeyOf\(car\), nb\)\)\)/.test(g), "the Endless best is read again before it is written, and a stored best as high or higher is never overwritten; a read that fails writes nothing");
}

console.log(`\n${failed === 0 ? "ALL PASSED" : `${failed} FAILED`}`);
process.exit(failed ? 1 : 0);
