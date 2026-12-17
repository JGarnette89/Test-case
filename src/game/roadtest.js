/* =====================================================================
   THE ROAD TEST (Jay, 17 December 2026: "First 4 yes, especially number 1. That's where the dna of the whole project exists. This could be another mode to send players into to unlock vehicles";
   then, to the plan, "Build it"). A calm examiner rides along on the highway and marks the drive; a pass opens a tier of cars, or the truck. Pure, no React: a check in Node runs the same test the screen does.

   THE DRIVE IS THE HIGHWAY DRIVE'S (highway.js, mode "test"): from the top of the on-ramp, merge, move into the left lane, return to the right lane, take exit 3, with the examiner's lines said one at a
   time (SAY_TEST). Everything the highway drive already marks is marked here, from the same code: no signal (noSignal), a driver reacting to the player coming into their lane (failedToYield, forcedBrake),
   running out of the acceleration lane, speeding, the wrong lane at the exit, a missed exit, a collision. THIS FILE ADDS what an examiner watches that the drive did not:
   - OBSERVATION: a look toward the side (glance.js LOOK left or right) or BACK, in the LOOK_LEAD s before a lane change or the merge begins, and before the car leaves for the exit ramp.
   - FOLLOWING DISTANCE: closer than FOLLOW_MIN s to the vehicle ahead for longer than FOLLOW_FOR s.
   - TOO SLOW: well under the limit on a clear road (the events.js CRAWL rule's share and time).
   - FAR OVER THE LIMIT: SPEED_MAJOR over for longer than the drive's own SPEED_FOR.
   - LEAVING THE ROAD, and a test that runs out of time.

   THE MARKING IS THE GAME'S OWN, NOT AN EXAMINER'S (GAME.md rule 2: "the marking logic examiners use is not public and stays out"): which marks are major, how many minors fail, and the score
   are all [invented, for Jay: the plan he said "Build it" to]. Any major mark fails; so do MINOR_FAIL minors. A pass scores 100 less POINTS_PER_MINOR a minor.

   WHAT IT OPENS (the plan): each tier's road test is the second way into that tier, beside the score (unlocks.js withTestTier, the store the test drive used), and the truck's road test, driven in the truck,
   opens the truck (unlocks.truck). Only the next locked tier can be tested, as the test drive allowed.
   ===================================================================== */
import { newHighway, hwTick, highwayType, laneState, toExit, BEGIN_OFF, SAY_TEST, HIGHWAY_MERGE_POOLS } from "./highway.js";
import { whatStops } from "../sim/crossing.js";
import { limitAt } from "../sim/graph.js";
import { CRAWL, CRAWL_SHARE } from "../sim/events.js";
import { CARS, CAR_IDS, TIERS, RIG_ID } from "./cars.js";
import { WORDS } from "./words.js";
import { nextGoal, isOpen, withTestTier, openTierOf, newlyOpen } from "./unlocks.js";

/* ------------------------------------------------------------------ the knobs, each marked */

export const LOOK_LEAD = 3;          // s before a move begins in which a look counts for it [invented, for Jay]
export const LOOK_EXIT = 6;          // s before the car leaves for the ramp in which a look counts for the exit [invented, for Jay: the look comes before slowing, which is earlier than the move]
export const FOLLOW_MIN = 2;         // s of following distance, the plan's [invented, for Jay to rule]
export const FOLLOW_FOR = 3;         // s closer than FOLLOW_MIN before it is a mark: room to drop back after someone cuts in [invented]
export const FOLLOW_RESET = 1;       // s back at FOLLOW_MIN or more before a new mark can be given [invented]
export const FOLLOW_FROM = 50 / 3.6; // m/s: following distance is read at highway speeds only, not in a queue on the ramp [invented]
export const SPEED_MAJOR = 20 / 3.6; // m/s over the limit that is a major mark, the plan's [invented, for Jay]
export const SPEED_MAJOR_FOR = 3;    // s [invented: highway.js SPEED_FOR's]
export const CLEAR_AHEAD = 4;        // s: the road is clear when the vehicle ahead is farther than this at the limit [invented]
export const MINOR_FAIL = 5;         // minors that fail the test, the plan's [invented, for Jay]
export const POINTS_PER_MINOR = 5;   // [invented, for Jay]

/* WHICH MARKS ARE MAJOR [invented, for Jay: the plan's "a collision, making someone brake hard, or speeding 20 km/h or more over"]: those, and the car forced onto the road at the end of the
   acceleration lane, a missed exit (the test's route ends there), leaving the road, and not finishing. Every other mark is minor. */
export const MAJOR = new Set(["collision", "forcedBrake", "speedingMajor", "ranOutOfLane", "missedExit", "leftRoad", "notFinished"]);

/* The test's own words; the rest are words.js's. */
export const TEST_WORDS = {
  noLook: "You changed lanes without looking first.",
  noLookMerge: "You merged without looking first.",
  noLookExit: "You took the exit without checking your mirror.",
  tooClose: "You followed the vehicle ahead too closely.",
  tooSlow: "You drove well under the limit on a clear road.",
  speedingMajor: "You drove 20 km/h or more over the limit.",
  failedToYield: "You moved into a lane and a driver there had to ease off for you.",
  leftRoad: "You left the road.",
  notFinished: "The test ran out of time before you reached the exit.",
};
export const markWords = (id) => TEST_WORDS[id] ?? WORDS[id] ?? id;

/* ------------------------------------------------------------------ the tests */

/* The traffic of each test [invented, for Jay]: the higher the tier, the busier the highway (highway.js HIGHWAY_LEVELS). The car is the tier's speed car (or the truck). */
const LEVEL_OF = ["easy", "easy", "medium", "hard", "hard"];
const SPEED_CAR = TIERS.map((_, ti) => CAR_IDS.find((id) => CARS[id].tier === ti && CARS[id].lead === "speed"));
/* A test for tier ti (1..4), or the truck's ("truck"). */
export function testOf(which) {
  if (which === "truck") return { id: "truck", truck: true, tier: null, car: RIG_ID, level: "medium", name: "Truck licence", opens: "the truck" };
  const ti = which;
  return { id: `tier-${ti}`, truck: false, tier: ti, car: SPEED_CAR[ti], level: LEVEL_OF[ti], name: `${TIERS[ti].name} road test`, opens: `the ${TIERS[ti].name}s` };
}
/* The round type the drive runs on: the highway drive's, from the on-ramp, with the test's car. The seeds are the merge round's (every one the oracle drove through clean, highway.js). */
export function roadTestDef(test, seed) {
  const type = highwayType(test.level, "merge");
  return { ...type, id: "roadtest", title: test.name, task: "roadTest", mode: "test", roadTest: test, car: test.car, seed, cars: type.cars };
}
/* THE TESTS ON OFFER: the next locked tier's (as the test drive offered only that one), and the truck's while the truck is locked. */
export function testsOn(bests, unlocks) {
  const g = nextGoal(bests, unlocks), out = [];
  if (g) out.push(testOf(g.tier));
  if (!isOpen(RIG_ID, bests, unlocks)) out.push(testOf("truck"));
  return out;
}
/* WHAT A PASS OPENS: the stored unlocks after it, and the tier names it opened ([] for the truck, whose card says so itself). */
export function withPassed(unlocks, test, bests) {
  if (test.truck) return { unlocks: { ...unlocks, truck: true }, opened: [] };
  const after = withTestTier(unlocks, test.tier);
  return { unlocks: after, opened: newlyOpen(openTierOf(bests, unlocks), openTierOf(bests, after)) };
}
/* THE SEEDS each test draws from: the merge round's 40, less those the oracle (tools/lib/highway-drive.mjs, looking before every move, 2.4 s back) did not pass, so every test drawn can be passed.
   [M, tools/measure/roadtest-seeds.mjs 1 40, 17 December 2026: Sedan 39 of 40 (19 a collision), Tuner 40, Sports 37 (20 and 29 a missed exit, 31 a collision), Hyper 35 (13, 20 and 29 a missed exit,
   30 and 31 a collision), truck 40; 67 to 159 s] */
export const ROADTEST_DROP = Object.freeze({ "tier-1": [19], "tier-2": [], "tier-3": [20, 29, 31], "tier-4": [13, 20, 29, 30, 31], truck: [] });
export const testSeeds = (test) => HIGHWAY_MERGE_POOLS[test.level].filter((s) => !(ROADTEST_DROP[test.id] ?? []).includes(s));
export const drawTestSeed = (test, r) => { const p = testSeeds(test); return p[Math.floor(r * p.length) % p.length]; };

/* ------------------------------------------------------------------ the drive, marked */

export function newRoadTest(def) {
  const hs = newHighway(def);
  return { ...hs, rt: { looks: { left: -1e9, right: -1e9, back: -1e9 }, move: null, closeFor: 0, clearFor: 0, closeMarked: false, slowFor: 0, slowMarked: false, overFor: 0, overMarked: false, exitLooked: null, marks: [] } };
}

/* The instruction in force at time t (what the examiner last said): the sheet says where a mark happened by it. */
const stepAt = (said, t) => { let s = said[0]; for (const x of said) if (x.t <= t + 1e-9) s = x; return s; };

/* ONE TICK. `inp` is the highway drive's { steer, slider, signal } and `look`: "left", "right", "back" or null, where the driver is looking now (glance.js wanted). */
export function rtTick(hs, inp) {
  const prevEvents = hs.events.length, prevMv = hs.mv, wasExited = hs.exited;
  const next = hwTick(hs, inp);
  if (hs.end) return next;
  const t = next.world.t, me = next.me;
  const rt = { ...hs.rt, looks: { ...hs.rt.looks }, marks: hs.rt.marks.slice() };
  if (inp.look === "left" || inp.look === "right" || inp.look === "back") rt.looks[inp.look] = t;
  const mark = (id, extra = {}) => { const st = stepAt(next.said, t); rt.marks.push({ id, t: t - hs.t0, major: MAJOR.has(id), step: st?.n ?? 0, stepText: st?.text ?? "", ...extra }); };
  const lookedFor = (dir, since) => rt.looks[dir] >= since - 1e-6 || rt.looks.back >= since - 1e-6;

  /* Every mark the drive itself gave this tick. failedToYield is minor here: the driver eased off; forcedBrake (they braked hard) is major. */
  for (const e of next.events.slice(prevEvents)) mark(e.id);

  /* OBSERVATION. A move begins when hwTick opens `mv`; whether a look came in time is settled then, and marked only if the move is completed (a drift back is no move). */
  if (!prevMv && next.mv) rt.move = { dir: next.mv.dir, ok: lookedFor(next.mv.dir, next.mv.t - LOOK_LEAD), merge: laneState(hs.me, hs.world).accel };
  if (rt.move && prevMv && !next.mv) {
    if (next.settling && !rt.move.ok) mark(rt.move.merge ? "noLookMerge" : "noLook");
    rt.move = null;
  }
  /* THE EXIT: a look right or back in the LOOK_EXIT s before the car leaves for the ramp (hwTick's `exited`). */
  if (!wasExited && next.exited && !lookedFor("right", t - LOOK_EXIT)) mark("noLookExit");

  /* FOLLOWING DISTANCE: the vehicle the sim's own following model follows (crossing.js whatStops), the gap over the car's speed. */
  const lane = laneState(me, next.world), onRamp = lane.accel || lane.road === "on-3", limit = limitAt(next.world.course, me) ?? 27.8;
  const w = whatStops(me, next.world), lead = w.leader && w.leader.id !== "ped" && Number.isFinite(w.gap) ? w : null;
  const headway = lead && me.v > 0.1 ? w.gap / me.v : Infinity, dt = t - hs.world.t;
  if (!onRamp && me.v >= FOLLOW_FROM && headway < FOLLOW_MIN) { rt.closeFor += dt; rt.clearFor = 0; if (!rt.closeMarked && rt.closeFor > FOLLOW_FOR) { rt.closeMarked = true; mark("tooClose"); } }
  else { rt.clearFor += dt; if (rt.clearFor >= FOLLOW_RESET) { rt.closeFor = 0; rt.closeMarked = false; } }

  /* TOO SLOW: under CRAWL_SHARE of the limit for CRAWL s on the through road with nothing within CLEAR_AHEAD s at the limit. Once per stretch. */
  const clear = !lead || w.gap > CLEAR_AHEAD * limit;
  if (!onRamp && clear && me.v < CRAWL_SHARE * limit && !next.exited) { rt.slowFor += dt; if (!rt.slowMarked && rt.slowFor > CRAWL) { rt.slowMarked = true; mark("tooSlow"); } }
  else { rt.slowFor = 0; rt.slowMarked = false; }

  /* FAR OVER THE LIMIT, once. */
  if (me.v > limit + SPEED_MAJOR) { rt.overFor += dt; if (!rt.overMarked && rt.overFor > SPEED_MAJOR_FOR) { rt.overMarked = true; mark("speedingMajor"); } } else rt.overFor = 0;

  /* How the test ended, when it is not through or a mark the drive already gave. */
  if (next.end?.why === "edge") mark("leftRoad");
  if (next.end?.why === "time") mark("notFinished");
  return { ...next, rt };
}

/* THE SHEET: every mark with the instruction it came under and when; passed or not; the score [invented, for Jay]. */
export function rtVerdict(hs) {
  const marks = hs.rt.marks.map((m) => ({ ...m, words: markWords(m.id) }));
  const majors = marks.filter((m) => m.major).length, minors = marks.length - majors;
  const finished = hs.end?.why === "through";
  const passed = finished && majors === 0 && minors < MINOR_FAIL;
  return { roadTest: true, test: hs.def.roadTest, passed, score: passed ? 100 - POINTS_PER_MINOR * minors : null, majors, minors, marks, why: hs.end?.why ?? null, secs: hs.world.t - hs.t0 };
}

/* The time into the test, as the sheet says it. */
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/* The instruction a mark came under, short: "merging", "the left lane", ... for the sheet. */
export const STEP_NAMES = ["the merge", "moving to the left lane", "returning to the right lane", "the exit"];
export { SAY_TEST, BEGIN_OFF, toExit };
