/* =====================================================================
   TRAFFIC STEERS ROUND A WRECK (sim/lanechange.js aroundWreck; Jay, 16 December: "upon a crash can we have traffic try to navigate
   around the wreck? Currently they will try braking but not Changing lanes even when traffic has slowed and they easily could").
   Endless runs crashed flat out (crash-view.mjs's `flat`) on seeds 1-SEEDS at wave 1, then watched hands off for 20 s, once as the
   game has it and once with world.aroundWrecks cleared each tick (what it was before). What is held:
     1. ONLY AFTER THE END: no car starts a change round a wreck while an Endless run is on.
     2. THEY STEER ROUND IT: cars start changes round a wreck in the watch, and most of them get past it rather than crash.
     3. MORE GET PAST: more cars that came up behind the crash get PAST m beyond it than without.
     4. PILEUPS STILL: the traffic still adds a crash of its own within VIEW m of the player's car on most runs (verify-slide 5's
        promise, which this must not take away).
   Measured 16 December, seeds 1-6 [M]: 93 cars came up behind, 18 got past with it and 11 of 91 without; 8 steered round a wreck and
   3 of them crashed; crashes in view on 6 of 6 runs. Held at 5 cars steering round, under half of them crashing, more past than
   without, pileups on over half the runs.
   On the fixed loop (newEndless without `sections`): with lane sections the flat-out pileup spreads across every lane within about 5 s
   and there is rarely a lane to go to (DECISIONS 10.153).
   Sabotaged once (16 December): endless.js with aroundWrecks false failed 2 and 3. Probe for more seeds and waves: tools/measure/wreck-pass.mjs.
   Usage: node tools/verify-wreckpass.mjs
   ===================================================================== */
import { newEndless, enTick } from "../src/game/endless.js";
import { HANDS_OFF } from "../src/game/watch.js";
import { DT, poseOf } from "../src/sim/crossing.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const SEEDS = 6, WATCH_S = 20, VIEW = 60, NEAR = 80, PAST = 15;

function run(seed, around) {
  let es = newEndless(seed, { wave: 1 });
  const pol = swimmer({ flatOut: true });
  let early = 0;
  for (let n = 0; !es.end && n < 180 / DT; n++) {
    es = enTick(es, pol(es));
    if (!es.end) early += es.world.actors.filter((a) => a.lc?.wreck).length;
  }
  if (es.end?.why !== "contact") return null;
  const pl = es.world.actors.find((a) => a.player), at = poseOf(es.world, pl), h = (pl.slide?.h0 ?? at.rot) * Math.PI / 180;
  const along = (p) => (p.x - at.x) * Math.cos(h) + (p.y - at.y) * Math.sin(h);
  const across = (p) => -(p.x - at.x) * Math.sin(h) + (p.y - at.y) * Math.cos(h);
  const front = (w) => Math.max(0, ...w.actors.filter((a) => a.crash || a.player).map((a) => along(poseOf(w, a))).filter((d) => Math.abs(d) < 120));
  const seen = new Set((es.world.crashes ?? []).map((c) => `${c.t}|${c.a}|${c.b}`));
  const watch = new Map(), swerved = new Map();
  let pile = 0;
  for (let i = 0; i < WATCH_S / DT; i++) {
    if (!around) es = { ...es, world: { ...es.world, aroundWrecks: false } };
    es = enTick(es, HANDS_OFF);
    const w = es.world, f = front(w);
    for (const a of w.actors) {
      if (a.lc?.wreck && !swerved.has(a.id)) swerved.set(a.id, a);
      if (a.player || a.parked || a.shadow || a.offLane) continue;
      const p = poseOf(w, a), d = along(p);
      if (Math.abs(across(p)) > 15) continue;
      let r = watch.get(a.id);
      if (!r && !a.crash && d < 0 && d > -NEAR) { r = { passed: false, crashed: false }; watch.set(a.id, r); }
      if (!r) continue;
      if (a.crash && !r.passed) r.crashed = true;
      if (!r.crashed && d > f + PAST) r.passed = true;
    }
    const me = poseOf(w, w.actors.find((a) => a.player));
    for (const c of w.crashes ?? []) {
      const k = `${c.t}|${c.a}|${c.b}`; if (seen.has(k)) continue; seen.add(k);
      if (Math.hypot(c.at.x - me.x, c.at.y - me.y) <= VIEW) pile++;
    }
  }
  const end = es.world.actors;
  const swervedCrashed = [...swerved.keys()].filter((id) => end.find((a) => a.id === id)?.crash).length;
  return { early, near: watch.size, passed: [...watch.values()].filter((r) => r.passed).length, swerved: swerved.size, swervedCrashed, pile };
}

const on = [], off = [];
for (let seed = 1; seed <= SEEDS; seed++) { const a = run(seed, true), b = run(seed, false); if (a && b) { on.push(a); off.push(b); } }
const sum = (xs, k) => xs.reduce((s, x) => s + x[k], 0);
console.log(`runs ${on.length}: with it, ${sum(on, "near")} cars came up behind, ${sum(on, "passed")} passed, ${sum(on, "swerved")} steered round (${sum(on, "swervedCrashed")} of those crashed), crashes in view ${sum(on, "pile")} on ${on.filter((r) => r.pile).length} runs; without, ${sum(off, "near")} came up, ${sum(off, "passed")} passed`);
check(on.length >= SEEDS - 1, `the flat-out driver crashes on ${on.length} of ${SEEDS} seeds (needs ${SEEDS - 1}, so the rest has runs to look at)`);

console.log("1. ONLY AFTER THE END");
check(sum(on, "early") === 0, `no change round a wreck during play (${sum(on, "early")} car-ticks)`);

console.log("2. THEY STEER ROUND IT");
check(sum(on, "swerved") >= 5, `cars that start a change round a wreck: ${sum(on, "swerved")} (needs 5)`);
check(sum(on, "swervedCrashed") * 2 < sum(on, "swerved"), `of those, ${sum(on, "swervedCrashed")} crashed (needs under half)`);

console.log("3. MORE GET PAST");
check(sum(on, "passed") > sum(off, "passed"), `cars past the crash: ${sum(on, "passed")} with it, ${sum(off, "passed")} without`);

console.log("4. PILEUPS STILL");
check(on.filter((r) => r.pile).length * 2 > on.length, `runs with a new crash in view: ${on.filter((r) => r.pile).length} of ${on.length} (needs over half)`);

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
