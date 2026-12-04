/* =====================================================================
   THE ROUNDS (WORK-game-slice2 section 5): pure data. A round TYPE is a
   map, a task and a car count; a round is a type plus a SEED drawn from
   one of its two pools. Nothing here says what the traffic does.

   THE SEED AND THE CAR COUNT ARE CHOSEN BY MEASUREMENT, NEVER TYPED IN AS
   A TIME (GAME.md rule 1): tools/measure/round-seeds.mjs builds the
   decision point of every seed and sorts it by what the freeze shows; the
   pools below carry that run's mark.

   Each leg is 140 m, the intersection at the middle of a 500 m square. A leg is straight, so it is its two
   ends (no stroke helper: map/samples.js is imported by 65 checks, and a one-word export there re-runs them all).
   ===================================================================== */
import { highwayEntry } from "./highway.js";
import { emptyMap, road } from "../map/format.js";
import { rng } from "../core/rng.js";

const C = { x: 250, y: 250 };
const LEG = 140;
/* The far end of each leg, and the road that comes from it. */
const FAR = { S: { x: C.x, y: C.y + LEG }, N: { x: C.x, y: C.y - LEG }, W: { x: C.x - LEG, y: C.y }, E: { x: C.x + LEG, y: C.y } };

/* A four-leg intersection, every leg a road that ends at the middle; `legs` says each one's kind and what governs it. */
/* `opts` is the level variants' (slice 15, levels.js): `tilt` the cross road's lean from square, degrees (the roads then meet at 90 - tilt: the W and E legs turned about the middle),
   `drop` a leg left out (a T), `trucks` the map's own truck share (map/load.js `traffic`), `props` buildings. With no opts it is the map it always was. */
export function crossroads(id, name, legs, walk = null, opts = {}) {
  const m = emptyMap(id, name);
  m.bounds = { x: 0, y: 0, w: 500, h: 500 };
  const tilt = ((opts.tilt ?? 0) * Math.PI) / 180, far = { ...FAR };
  if (tilt) { const dx = Math.cos(tilt) * LEG, dy = Math.sin(tilt) * LEG; far.E = { x: C.x + dx, y: C.y + dy }; far.W = { x: C.x - dx, y: C.y - dy }; }
  for (const side of ["S", "N", "W", "E"]) {
    if (opts.drop === side) continue;
    const { kind, control, lanes } = legs[side];
    m.roads.push(road({ id: side, kind, ...(lanes ? { lanes } : {}), points: [far[side], C], control: { start: "none", end: control }, ...(walk === side ? { crosswalk: { end: true } } : {}) }));
  }
  if (opts.trucks != null) m.traffic = { trucks: opts.trucks };
  if (opts.props) m.props = opts.props;
  return m;
}
/* An all-way stop on residential streets. */
const allWayStop = (walk = null) => crossroads("round-all-way", "An all-way stop", Object.fromEntries(["S", "N", "W", "E"].map((s) => [s, { kind: "residential", control: "stop" }])), walk);
/* A two-way stop: a residential minor road stops; a collector (50 km/h) runs through with no control. */
const twoWayStop = (walk = null) => crossroads("round-two-way", "A two-way stop", {
  S: { kind: "residential", control: "stop" }, N: { kind: "residential", control: "stop" },
  W: { kind: "collector", control: "none" }, E: { kind: "collector", control: "none" },
}, walk);
/* A SIGNALLED CROSSROADS (slice 11): four collector legs (50 km/h, one lane each way), every leg's end under a signal, no protected-left arrow (no `leftArrow`
   on any road, so a left is permissive on the green and yields to the oncoming), no turn bays, no crosswalk. The sim's default light is the ACTUATED one
   (seedGraph's `actuated: true`, actuated.js: the loops call and extend a phase, a light rests with nobody waiting): it is the light every other map of the sim runs,
   and a round that replaced it with a clock would be a second light. A round still replays identically from its seed, because the light is decided from the
   traffic as it was and the traffic is seeded. */
export const signalCrossroads = () => crossroads("round-signal", "A signalled crossroads", Object.fromEntries(["S", "N", "W", "E"].map((s) => [s, { kind: "collector", control: "signal", lanes: 1 }])));
/* AN ARTERIAL SIGNAL (slice 12; Jay, 29 November: "complex intersections and merges"): a signalised crossroads of two ARTERIALS, two lanes each way (`lanes: 2`, 60 km/h), a LEFT-TURN BAY
   on every approach (map/bays.js: one bay, so three lanes at the line), and a PROTECTED-LEFT ARROW on the player's approach, the south leg's end (the format's own `leftArrow`,
   sim/signal.js: the arrow leads the phase, then the ball is green and a left yields). The other three approaches have no arrow. Same light as every map: the actuated one. */
/* The bay's storage in metres: the loader refuses (warns "bay-too-long") a bay whose storage and taper do not fit its road, and the default storage at 60 km/h (86.6 m, bays.js) plus the
   taper (69.7 m) is 156 m on a 140 m leg. 60 m + 69.7 m = 129.7 m fits [D: bays.js taperFor and the leg length, as of 29 November]. */
const BAY_STORAGE = 60;
export function arterialSignal(opts = {}) {
  const m = emptyMap("round-arterial-signal", "An arterial signal");
  m.bounds = { x: 0, y: 0, w: 500, h: 500 };
  const tilt = ((opts.tilt ?? 0) * Math.PI) / 180, far = { ...FAR };   // slice 15: the cross road's lean, as crossroads'
  if (tilt) { const dx = Math.cos(tilt) * LEG, dy = Math.sin(tilt) * LEG; far.E = { x: C.x + dx, y: C.y + dy }; far.W = { x: C.x - dx, y: C.y - dy }; }
  if (opts.trucks != null) m.traffic = { trucks: opts.trucks };
  if (opts.props) m.props = opts.props;
  for (const side of ["S", "N", "W", "E"])
    m.roads.push(road({ id: side, kind: "arterial", lanes: 2, points: [far[side], C], control: { start: "none", end: "signal" }, bays: { end: { left: 1, length: BAY_STORAGE } }, ...(side === "S" ? { leftArrow: { end: true } } : {}) }));
  return m;
}
/* A YIELD ENTRY (slice 14a; Jay: "I want to see this with complex intersections and merges", YIELD AND MERGE next after the lights): a one-way road of two lanes in
   the player's direction (a COLLECTOR, 50 km/h: the arterial's 60 gave a `wait` pool of 10 at its best count and the collector's 54 [M, round-seeds.mjs, 1 December 2026, both searched at 4, 6 and 8 cars, 200 seeds], and both clear the floor of 5; the collector's is the player's own limit, 20 m to 480 m along y = 250, split at the node C into the road IN and the road OUT), and a SLIP ROAD, a one-lane collector, that
   joins at C from the right of travel at SLIP_ANGLE degrees, SLIP_LEN m long, its end under the format's own YIELD control and with NO acceleration lane (map/accel.js:
   "a yield-controlled entry is still what a map gets without it"; the entry is the map's to say). The slip road's turn onto the road is a RIGHT to the sim (the loader's
   own reading of the angle [M, a probe of the loaded layout: intent "right"]). Traffic arrives on the road IN, both lanes. */
const SLIP_ANGLE = (35 * Math.PI) / 180;   // [D: testLoop's own ramp angle, samples.js]
const SLIP_LEN = 170;                       // m [invented]
export function yieldEntry(kind = "collector", angle = 35, opts = {}) {
  const m = emptyMap("round-yield-entry", "A yield entry");
  m.bounds = { x: 0, y: 0, w: 500, h: 500 };
  const ANG = (angle * Math.PI) / 180;   // slice 15: the slip road's angle to the road, a level variant's
  if (opts.trucks != null) m.traffic = { trucks: opts.trucks };
  if (opts.props) m.props = opts.props;
  m.roads.push(road({ id: "T-in", kind, lanes: 2, oneWay: true, points: [{ x: 20, y: C.y }, C], control: { start: "none", end: "none" } }));
  m.roads.push(road({ id: "T-out", kind, lanes: 2, oneWay: true, points: [C, { x: 480, y: C.y }], control: { start: "none", end: "none" } }));
  m.roads.push(road({ id: "R", kind: "collector", lanes: 1, oneWay: true, speed: 50, points: [{ x: C.x - Math.cos(ANG) * SLIP_LEN, y: C.y + Math.sin(ANG) * SLIP_LEN }, C], control: { start: "none", end: "yield" } }));
  return m;
}
/* AN ACCELERATION-LANE ENTRY (slice 14b; the addendum: build section 2.1): the same slip road as the yield entry, with NO yield sign (its end is `none`, as testLoop's ramps) and the road
   it joins carrying an ACCELERATION LANE from the node (map/accel.js `accel: { start: { from: "R", length } }`: a third lane beside the through two, open for `length` m, then a taper,
   then lying on the curb lane). The road OUT is long (700 m) so the lane and its taper fit in the first half of it (the node's approach begins at the seam, the road's midpoint;
   testLoop's own rule). `kind` sets the posted speed. ACCEL_LEN is [invented]; the derived default (map/accel.js accelLengthFor) is the alternative, and this is the map's to say. */
export const ACCEL_LEN = 200;   // m [invented, a flagged design constant]
export function accelEntry(kind = "collector", angle = 35, opts = {}) {
  const ANG = (angle * Math.PI) / 180;
  const m = emptyMap("round-accel-entry", "An acceleration-lane entry");
  m.bounds = { x: 0, y: 0, w: 1000, h: 500 };
  if (opts.trucks != null) m.traffic = { trucks: opts.trucks };
  if (opts.props) m.props = opts.props;
  m.roads.push(road({ id: "T-in", kind, lanes: 2, oneWay: true, points: [{ x: 20, y: C.y }, C], control: { start: "none", end: "none" } }));
  m.roads.push(road({ id: "T-out", kind, lanes: 2, oneWay: true, points: [C, { x: 950, y: C.y }], control: { start: "none", end: "none" }, accel: { start: { from: "R", length: ACCEL_LEN } } }));
  m.roads.push(road({ id: "R", kind: "collector", lanes: 1, oneWay: true, speed: 50, points: [{ x: C.x - Math.cos(ANG) * SLIP_LEN, y: C.y + Math.sin(ANG) * SLIP_LEN }, C], control: { start: "none", end: "none" } }));
  return m;
}
const START = { road: "S", end: "end" };   // the approach from the south, whose end is the intersection

/* THE POOLS [M, tools/measure/round-seeds.mjs]: filled from the run named in POOLS_RUN. `now`: the way is open at the freeze and stays
   open at least 2.0 s, so going at once is right. `wait`: shut at the freeze, and an opening of at least 1.5 s begins between 1.0 and
   10.0 s into the wait. Every seed in either pool is one the oracle (hold until the opening, then go) passes with 3 stars and no fault. */
export const POOLS_RUN = "[M, tools/measure/round-seeds.mjs, run 2026-11-25 (slice 5, with forcedBrake in the oracle's criteria), seeds 1-200 at 4, 8 and 12 cars; the rebuilt first 30 of each pool equal slice 4's, now/wait 131/48, 109/64, 162/18, 64/49; no oracle seed rejected for a forcedBrake]";
/* Per type, the car count with the most pooled seeds, and the first 30 seeds of each pool (a cap [invented] so verify-rounds stays short; the
   search found now/wait: straight-4way (131, 48), left-4way (109, 64), right-2way (162, 18), left-2way (64, 49) at the chosen counts). */
const POOLS = {
  "four-way-straight": { cars: 4, now: [1, 2, 4, 5, 7, 9, 10, 11, 13, 15, 16, 17, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 32, 33, 36, 37, 41, 42, 45], wait: [3, 12, 14, 21, 31, 35, 38, 39, 43, 46, 51, 56, 61, 66, 73, 75, 76, 77, 84, 85, 90, 91, 92, 94, 100, 105, 107, 108, 111, 119] },
  "four-way-left": { cars: 4, now: [1, 2, 4, 9, 10, 11, 15, 16, 17, 19, 22, 23, 24, 25, 27, 28, 29, 30, 33, 37, 41, 42, 46, 47, 52, 53, 55, 58, 62, 65], wait: [3, 7, 12, 13, 20, 21, 26, 31, 32, 35, 36, 38, 39, 40, 43, 48, 49, 51, 54, 56, 60, 61, 64, 66, 73, 75, 76, 77, 86, 90] },
  "two-way-right": { cars: 4, now: [1, 2, 3, 4, 6, 7, 8, 9, 10, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 33, 34, 36, 37, 38], wait: [5, 11, 12, 14, 21, 42, 74, 81, 90, 119, 122, 126, 140, 144, 150, 153, 164, 169] },
  "two-way-left": { cars: 4, now: [4, 18, 29, 30, 31, 34, 36, 39, 43, 49, 50, 54, 65, 66, 71, 72, 73, 76, 77, 78, 84, 85, 87, 89, 91, 92, 94, 96, 99, 101], wait: [3, 12, 23, 33, 38, 41, 42, 44, 61, 67, 70, 74, 80, 81, 82, 83, 86, 93, 97, 98, 102, 104, 105, 106, 108, 111, 114, 122, 137, 138] },
};

/* FOUR ROUND TYPES: the same two maps as slice 1, a task each. */
const DEFS = [
  { id: "four-way-straight", title: "Four-way stop, straight", task: "straight", brief: "A four-way stop. Go straight through.", say: "Go straight through the four-way stop", map: allWayStop, start: START },
  { id: "four-way-left", title: "Four-way stop, left", task: "left", brief: "A four-way stop. Turn left.", say: "Turn left at the four-way stop", map: allWayStop, start: START },
  { id: "two-way-right", title: "Two-way stop, right", task: "right", brief: "Stop, then turn right onto the busy road.", say: "Turn right onto the busy road", map: twoWayStop, start: START },
  { id: "two-way-left", title: "Two-way stop, left", task: "left", brief: "Stop, then turn left across the busy road.", say: "Turn left across the busy road", map: twoWayStop, start: START },
];
/* THE HAZARD ROUNDS (slice 8; round.js HAZARD_RISK). The same four types on the same maps with ONE crosswalk, at the box on the leg the task EXITS BY
   (straight N, left W, right E: the player comes from the south), so the people the sim sends there are on the player's path after the turn. Each has
   its own pool of HAZARD seeds, chosen by measurement (tools/measure/round-seeds.mjs --hazard, HAZARDS below): a person the sim made steps onto the
   player's path after its stop line, and a stop at REACTION_FLOOR + 0.5 s after they step off stops short of them. Plain seeds are on the plain maps
   and are not touched. */
const EXIT = { straight: "N", left: "W", right: "E" };
export const HAZARD_P = 0.35;   // the chance a round of a set is a hazard round, from the types that have a pool [invented, the spec's]
export const HAZARDS_RUN = "[M, tools/measure/round-seeds.mjs --hazard, run 2026-11-26 (slice 9, WITH THE BOOST: the car launches at power 2.5), at 4 cars, found by the search and kept if a stop at REACTION_FLOOR + 0.5 s rests with the crosswalk ahead of the nose: straight-4way 1 of 6000 seeds (slice 8: 6 of 1500), left-4way 0 of 1500, right-2way 30 of 1500 (slice 8: 25), left-2way 81 of 1500 (slice 8: 60); the first 30 of each pool are kept (a cap [invented] so verify-rounds stays short)]";
const HAZARDS = {
  "four-way-straight": { cars: 4, seeds: [547] },
  "four-way-left": { cars: 4, seeds: [] },
  "two-way-right": { cars: 4, seeds: [89, 131, 201, 228, 312, 320, 414, 432, 445, 511, 580, 654, 668, 686, 694, 704, 774, 811, 874, 914, 939, 1110, 1112, 1120, 1139, 1245, 1299, 1338, 1429, 1456] },
  "two-way-left": { cars: 4, seeds: [17, 19, 42, 74, 84, 91, 103, 112, 118, 168, 213, 216, 252, 285, 297, 362, 397, 398, 400, 442, 499, 502, 510, 511, 528, 540, 542, 543, 567, 585] },
};
const hazardOf = (d) => ({ ...d, id: `${d.id}-hazard`, hazard: true, map: () => d.map(EXIT[d.task]), cars: HAZARDS[d.id].cars, pools: { hazard: HAZARDS[d.id].seeds } });
/* THE TWO TRAFFIC-LIGHT TYPES (slice 11; Jay, 26 November: "traffic lights first"), on the signalled crossroads. `light` is the player's own light at the arrival and at
   the freeze, which a seed must meet to be a round at all (round.js atDecision, toDecisionFrom); `waitIn: "box"` freezes the car IN the intersection on the box point
   (box.js) instead of at the line. The pools are measured (tools/measure/round-seeds.mjs) exactly as the plain types'. */
const SIGNAL_DEFS = [
  { id: "signal-left", title: "Lights, left", task: "left", light: "green", waitIn: "box", brief: "A green light, no arrow. Pull in and turn left across the oncoming traffic.", say: "Turn left at the lights", map: signalCrossroads, start: START },
  { id: "signal-right", title: "Lights, right on red", task: "right", light: "red", brief: "A red light. Stop, then turn right when the cross traffic leaves you a gap.", say: "Turn right on the red", map: signalCrossroads, start: START },
  /* THE THREE ARTERIAL TYPES (slice 12), on arterialSignal: two lanes each way, a left bay on every approach, a protected arrow on the player's. `bay`: the player starts
     on the bay lane (round.js roundWorld). `plain`: the light is the ball alone, a lit arrow is not it (round.js lightOk). `arrowOk`: frozen on the red or on the arrow. */
  { id: "arterial-left", title: "Arterial, left on the green", task: "left", light: "green", plain: true, bay: true, waitIn: "box", brief: "A green light, no arrow. Pull in from the left-turn lane and turn left across two lanes of oncoming traffic.", say: "Turn left across the arterial", map: arterialSignal, start: START },
  { id: "arterial-arrow", title: "Arterial, left arrow", task: "left", light: "red", arrowOk: true, bay: true, brief: "A red light, and the green arrow is coming. Go on the arrow; once it ends the green is yours to take only when the way is clear.", say: "Turn left on the arrow", map: arterialSignal, start: START },
  { id: "arterial-right", title: "Arterial, right on red", task: "right", light: "red", brief: "A red light. Stop, then turn right across two lanes of cross traffic when they leave you a gap.", say: "Turn right on the red", map: arterialSignal, start: START },
];
export const SIGNAL_POOLS_RUN = "[M, tools/measure/round-seeds.mjs signal-left signal-right --cars=4,8,12 --seeds=200, run 2026-11-26 (slice 11, with 11b and the review: the waiting left-turner of sim/drive.js, and box.js wayOpenInBox for the opening; the search was re-run after the review and gave the same lists): signal-right at 8 cars now/wait 40/22 (4 cars 26/5, 12 cars 17/37); signal-left at 4 cars now/wait 93/25 (8 cars 52/8, 12 cars 26/4); the first 30 of each pool kept]";
/* THE ARTERIAL POOLS (slice 12) [M, tools/measure/round-seeds.mjs arterial-left arterial-arrow arterial-right --cars=4,8,12 --seeds=200, run 2026-11-29, the first 30 of each pool kept]:
   arterial-left at 4 cars now 41 / wait 10 (8 cars 22 / 5, 12 cars 19 / 3); arterial-arrow at 12 cars now 0 / wait 38 (4 cars 0 / 32, 8 cars 0 / 19): NO SEED had the arrow lit at the freeze,
   because a car arriving on a red stops and is frozen before the arrow lights (the arrow came 1.0 to 10.0 s into the hold in every pooled seed, and under 1.0 s into it in 4 to 7 of 200);
   arterial-right at 12 cars now 28 / wait 12 (4 cars 35 / 2, 8 cars 23 / 8). The oracle passes every pooled seed (3 stars, no fault). */
export const ARTERIAL_POOLS_RUN = "[M, tools/measure/round-seeds.mjs arterial-left arterial-arrow arterial-right --cars=4,8,12 --seeds=200, run 2026-11-29 (slice 12); then, after the bay was shortened to fit its leg (BAY_STORAGE), re-run at the chosen counts only (arterial-left 4 cars, arterial-arrow 12, arterial-right 12, 200 seeds each): left now 41 / wait 10 and right now 28 / wait 12, the same lists; arrow now 0 / wait 37 (the first 30 differ from the first run by one seed). The other counts' figures above are from the first run, with the default bay]";
const SIGNAL_POOLS = {
  "signal-left": { cars: 4, now: [2, 5, 9, 10, 11, 12, 13, 16, 17, 18, 21, 23, 24, 34, 36, 37, 42, 43, 46, 49, 50, 51, 53, 56, 60, 64, 69, 70, 75, 78], wait: [3, 7, 20, 22, 28, 30, 32, 35, 39, 48, 52, 54, 65, 66, 77, 114, 120, 138, 155, 157, 161, 162, 167, 192, 193] },
  "arterial-left": { cars: 4, now: [14, 15, 18, 21, 22, 30, 36, 48, 67, 68, 75, 80, 86, 88, 89, 92, 93, 95, 103, 111, 113, 114, 115, 123, 129, 137, 138, 142, 143, 146], wait: [3, 4, 7, 45, 69, 97, 128, 148, 171, 196] },
  "arterial-arrow": { cars: 12, now: [], wait: [1, 7, 21, 28, 35, 43, 51, 56, 59, 64, 68, 69, 71, 76, 80, 93, 95, 96, 109, 112, 122, 124, 131, 136, 146, 147, 149, 154, 155, 157] },
  "arterial-right": { cars: 12, now: [1, 7, 21, 26, 33, 43, 51, 64, 65, 75, 76, 78, 93, 95, 96, 110, 112, 127, 134, 135, 136, 149, 154, 156, 158, 175, 180, 192], wait: [12, 28, 63, 70, 85, 106, 124, 130, 155, 176, 189, 198] },
  "signal-right": { cars: 8, now: [1, 5, 7, 10, 12, 14, 16, 22, 25, 27, 46, 48, 52, 63, 64, 95, 100, 110, 114, 116, 119, 122, 127, 129, 131, 132, 135, 136, 137, 140], wait: [29, 37, 45, 54, 56, 58, 70, 88, 96, 109, 121, 124, 143, 144, 146, 151, 152, 155, 167, 168, 171, 181] },
};
export const TYPES = DEFS.map((d) => ({ ...d, cars: POOLS[d.id].cars, pools: { now: POOLS[d.id].now, wait: POOLS[d.id].wait }, hazardType: hazardOf(d) }));
/* THE SIGNAL TYPES are a separate list on purpose: every section of verify-rounds that iterates TYPES reads a round that freezes AT A STOP LINE under a STOP
   (the stopping order, the stop counted, a hazard type), and a round frozen in the box, or under a light, is not that. Section 23 holds these two. */
export const SIGNAL_TYPES = SIGNAL_DEFS.map((d) => ({ ...d, cars: SIGNAL_POOLS[d.id].cars, pools: { now: SIGNAL_POOLS[d.id].now, wait: SIGNAL_POOLS[d.id].wait } }));

/* THE MERGE TYPES (slice 14; GAME.md "The merge as the same test"), a separate list for the reason SIGNAL_TYPES is one: every section of verify-rounds that iterates TYPES reads a round
   that freezes AT REST at a stop line under a STOP. `yieldLine`: a LINE round (no `waitIn`) whose freeze is the first tick the front bumper is within AT_LINE of the yield line at a
   speed under YIELD_ROLL (round.js atDecision): at rest if the sim's car stopped there, ROLLING if it did not. */
const MERGE_DEFS = [
  { id: "yield-merge", title: "Yield entry, merge", task: "right", yieldLine: true, brief: "A yield sign on the slip road. Merge onto the road when the lane is clear for you.", say: "Merge onto the road", map: yieldEntry, start: { road: "R", end: "end" }, merge: true },
  /* SLICE 14b: the acceleration lane. `accel`: a MOVING freeze in the lane (round.js atDecision), the opening the sim's own merge gap (merge.js), the controls SIGNAL, MERGE and the thumb's speed. */
  { id: "accel-merge", title: "Acceleration lane, merge", task: "right", accel: true, brief: "An acceleration lane. Signal, match the traffic's speed, and move over into a gap before the lane ends.", say: "Merge into the traffic", map: accelEntry, start: { road: "R", end: "end" }, merge: true },
];
/* THE MERGE POOLS [M, tools/measure/round-seeds.mjs yield-merge --cars=4,6,8 --seeds=200, run 1 December 2026 (slice 14a), the collector map]: 4 cars now 25 / wait 54 (6 cars 12 / 19, 8 cars 3 / 19); the arterial map: 4 cars 30 / 10, 6 cars 10 / 45, 8 cars 3 / 31.
   The oracle (hold until the opening, then go) passes every pooled seed with 3 stars and no fault. The first 30 of each pool are kept (a cap [invented] so verify-rounds stays short). */
export const MERGE_POOLS_RUN = "[M, tools/measure/round-seeds.mjs, 1 and 2 December 2026: yield-merge (slice 14a, --cars=4,6,8 --seeds=200): collector map at 4 cars now 25 / wait 54, 6 cars 12 / 19, 8 cars 3 / 19; arterial map 4 cars 30 / 10, 6 cars 10 / 45, 8 cars 3 / 31; accel-merge (slice 14b, --cars=30 --seeds=700): now 261 / wait 7; the first 30 of each pool kept]";
const MERGE_POOLS = {
  "accel-merge": { cars: 30, now: [2,  4,  6,  9,  12,  13,  14,  17,  23,  25,  27,  28,  29,  31,  32,  35,  36,  40,  43,  45,  48,  50,  52,  61,  62,  63,  64,  65,  71,  73], wait: [107,  141,  276,  403,  445,  450,  694] },
  "yield-merge": { cars: 4, now: [12, 14, 15, 19, 32, 34, 55, 59, 61, 67, 85, 91, 103, 116, 128, 135, 139, 146, 148, 155, 159, 168, 182, 185, 188], wait: [2, 4, 5, 9, 13, 21, 22, 31, 37, 43, 45, 46, 50, 53, 56, 60, 70, 75, 76, 77, 78, 81, 90, 96, 97, 101, 106, 108, 119, 121] },
};
/* THE ACCELERATION-LANE POOLS (slice 14b) [M, tools/measure/round-seeds.mjs accel-merge, 1 and 2 December 2026, the map `accelEntry` (a collector, 50 km/h, the slip road at 35 degrees, ACCEL_LEN 200 m)]:
   the traffic's density is the whole of the decision, so the car count was searched upward from the empty road: at 16 cars now 40 / wait 0 of 40 seeds (an empty road is no decision), 24 cars 35 / 0 of 40,
   26 cars now 135 / wait 0 of 200, 28 cars 23 / 0 of 40, 30 cars now 77 / wait 2 of 200, 34 cars 3 / 0 of 40, 40 cars 1 / 0 of 40; 30 cars over seeds 1 to 700: now 261, wait 7, rejected {shortOpening 232,
   nothingOpens 189, noPoint 9, oracleFails 2}, the oracle's hold in the wait seeds 2.50 s to 9.05 s (median 6.10). Thirty cars is the count with a wait pool at all, and its wait pool is 7 seeds (1.0%), which clears the floor of
   five by two: a merge round drawn from `wait` (70% of them, P_WAIT) repeats one of seven seeds, which the planner may want a longer search for. The first 30 of each pool are kept. */
export const MERGE_POOL_REPORTS = {
  "accel-merge": "wait is rare on this map: the way is shut at the freeze and then opens 1.0 to 10.0 s later in 7 of 700 seeds at 30 cars and in 0 of 200 at 26 [M, round-seeds.mjs, 1 and 2 December 2026]; at lighter traffic the way is open at the freeze, at heavier it does not open",
};
export const MERGE_TYPES = MERGE_DEFS.map((d) => ({ ...d, cars: MERGE_POOLS[d.id].cars, pools: { now: MERGE_POOLS[d.id].now, wait: MERGE_POOLS[d.id].wait } }));

/* A SET is SEVEN rounds (slice 19 adds the highway drive as the LAST, at the set's level: highway.js; slice 23: the SIXTH is the merge onto that highway, driven by hand from the top of its on-ramp, and the last
   begins already merged): the four plain rounds, the signal round, the merge round. (It was five: one of each plain type, then one more from a random plain type.) Each frozen round is drawn from its type's pools:
   `wait` with probability P_WAIT, `now` otherwise, so that "go at once" is sometimes right and waiting is not a free habit. From a seed taken when Play is
   pressed (never inside a useMemo). A pool that is empty falls back to the other, and a type with neither is skipped. */
export const SET_SIZE = 7;
/* The plain draw's own length, kept at the five it was drawn at so that every set seed draws its first four rounds as it always did (the order's padding and the per-round rolls come off one stream, in this order). */
const PLAIN_ROUNDS = 5;
export const P_WAIT = 0.7;   // [invented, the spec's]
/* THE YIELD ENTRY IN THE PLAIN SLOTS (slice 23): yield-merge is a frozen go-or-wait round, not a highway merge, so it left the merge slot and joins the plain draw. With probability P_YIELD one of the FOUR plain slots
   (any of them, uniformly) is a yield-merge instead of its type, from its own stream (`setSeed ^ 0x2545f491`) so no other round of the set moves. [invented, for Jay] */
export const P_YIELD = 0.5;
/* The frozen merge types a set can draw in a plain slot: every merge type but the retired acceleration-lane round (slice 23: `accel-merge` is the hand-driven merge now, highway.js; the type and round.js's code for it stay, undrawn). */
export const YIELD_TYPES = MERGE_TYPES.filter((t) => !t.accel);
/* A HAZARD POOL SMALLER THAN THIS IS NEVER DRAWN (slice 9 review): five seeds is the variety floor every pool is held to [invented]. The boost left
   four-way-straight one fair hazard seed in 6000 searched [M, slice 9's run], and one seed drawn every time is a memorised round, not a hazard. */
export const HAZARD_MIN = 5;
/* A SIGNAL TYPE IS DRAWN ONLY WITH AT LEAST THIS MANY SEEDS IN EACH OF ITS POOLS (slice 11) [invented: the floor every pool is held to]. A type with an empty
   `wait` pool is a round where going at once is always right, and that is not the decision the game is about. */
export const SIGNAL_MIN = 5;
/* A SIGNAL TYPE WHOSE POOL IS REPORTED SHORT (slice 12): the search found no seed for it, the floor is not lowered, and the type is drawn from its wait pool alone (drawSet, poolsDrawable). verify-rounds 23.0 skips the
   floor line for a type named here and 24.2 asserts that the type named is exactly the one whose pool is empty. */
export const POOL_REPORTS = {
  "arterial-arrow": "no seed of 600 searched (200 at each of 4, 8 and 12 cars) had the arrow lit at the freeze, so there is no `now` pool [M, round-seeds.mjs, 29 November]: a car arriving on a red is at rest and frozen before the arrow lights",
};
/* THE SET'S SIGNAL ROUND (slice 11; "every set includes at least one of the two signal types" [invented: Jay wants to see them]). The set is drawn exactly as it
   was from the plain types -- the same stream, the same four rounds, one of each type -- and its FIFTH round, which was one more from a random plain type, is
   a signal round instead, from its own stream (`setSeed ^ 0x7f4a7c15`): so every set seed draws its first four rounds as it always did, and only the fifth
   differs. A signal type with a pool under SIGNAL_MIN is not drawn; with none drawable the set is as it was. */
/* DRAWABLE (slice 12 review): every pool the type HAS holds at least SIGNAL_MIN seeds, and it has one. The floor is variety, and it holds for each pool that exists;
   a type whose decision has only one shape (arterial-arrow: you arrive on a red and the arrow comes, never lit at the freeze) is drawn from that pool. */
const poolsDrawable = (t) => (t.pools.now.length || t.pools.wait.length) > 0 && [t.pools.now, t.pools.wait].every((p) => p.length === 0 || p.length >= SIGNAL_MIN);
export function drawSet(setSeed, types = TYPES, signals = SIGNAL_TYPES, yields = YIELD_TYPES, level = "easy") {
  const five = drawFive(setSeed, types, signals, yields);
  /* THE MERGE ROUND (slice 23): the hand-driven merge onto the highway, its own stream (`setSeed ^ 0x3c6ef372`, the old merge round's), then the highway drive. */
  return five.length ? [...five, highwayEntry(level, rng((setSeed ^ 0x3c6ef372) >>> 0), "merge"), highwayEntry(level, rng((setSeed ^ 0x5bd1e995) >>> 0))] : five;
}
function drawFive(setSeed, types, signals, yields) {
  const plain = drawPlain(setSeed, types), drawable = signals.filter(poolsDrawable), yieldable = yields.filter(poolsDrawable);
  if (!plain.length) return plain;
  const pick = (rg, list) => {
    const type = list[Math.floor(rg() * list.length)], want = rg() < P_WAIT ? "wait" : "now";
    const pool = type.pools[want].length ? want : want === "wait" ? "now" : "wait";   // a wait-only type (arterial-arrow) plays its wait pool
    return { type, pool, seed: type.pools[pool][Math.floor(rg() * type.pools[pool].length)], cars: type.cars };
  };
  const set = plain.slice(0, 4);
  /* A YIELD ENTRY IN ONE PLAIN SLOT (slice 23), two rolls and a pick off its own stream, always in this order, whether or not they are used. A yield type with a pool under SIGNAL_MIN is not drawn. */
  const ry = rng((setSeed ^ 0x2545f491) >>> 0), roll = ry(), slot = Math.floor(ry() * 4);
  if (yieldable.length && roll < P_YIELD) set[slot] = pick(ry, yieldable);
  if (drawable.length) set.push(pick(rng((setSeed ^ 0x7f4a7c15) >>> 0), drawable));
  return set;
}
function drawPlain(setSeed, types) {
  const r = rng(setSeed), usable = types.filter((t) => t.pools.now.length || t.pools.wait.length);
  if (!usable.length) return [];
  const order = usable.slice();
  while (order.length < PLAIN_ROUNDS) order.push(usable[Math.floor(r() * usable.length)]);
  /* THE HAZARD ROLL has its own stream, so the plain draws above are the draws they always were (slice 8): with probability HAZARD_P a round is the
     type's HAZARD round, from its hazard pool, when it has one. Two draws per round, always, whether or not they are used. */
  const rh = rng((setSeed ^ 0x9e3779b9) >>> 0);   // HAZARD_MIN: below it the type plays no hazard round (slice 9 review)
  return order.slice(0, PLAIN_ROUNDS).map((type) => {
    const wantWait = r() < P_WAIT;
    const pool = wantWait ? (type.pools.wait.length ? "wait" : "now") : (type.pools.now.length ? "now" : "wait");
    const seeds = type.pools[pool];
    const plain = { type, pool, seed: seeds[Math.floor(r() * seeds.length)], cars: type.cars };
    const roll = rh(), pick = rh(), hz = type.hazardType;
    return hz?.pools.hazard.length >= HAZARD_MIN && roll < HAZARD_P ? { type: hz, pool: "hazard", seed: hz.pools.hazard[Math.floor(pick * hz.pools.hazard.length)], cars: hz.cars } : plain;
  });
}
