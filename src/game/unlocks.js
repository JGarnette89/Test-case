/* =====================================================================
   THE CAR UNLOCKS (Jay, 16 December 2026, picking "Score gates" from the vehicle unlock plan: "let's work out the unlock logic for the vehicles, how long it should take and what level of mastery we are looking
   for to reach the next unlock level. Is there a way to keep players engaged for a long time improving their skills, but immediately reward excellent players"). Pure data and arithmetic, no React.

   THE LADDER: the Economy tier is open from the start. A tier's three cars open together [Jay, 7 December] when the player's best SCORE with any car of the tier below reaches that tier's MARK
   (the score is metres x the chain multiplier, chain.js, so signalling well and threading near misses reach it sooner). Jay's 4 December ruling: "reaching a certain distance will unlock the next tier of car,
   as the higher tiers will travel further distances faster so the unlock rate will stay consistent", so the mark grows with the speed of the tier below.

   THE MARK of tier t (t = 1..4) = SCALE x GATE_MIN[t] x PACE x (top of the speed car of tier t-1 / the Hatch's top), rounded to ROUND_TO:
   - PACE [M, tools/measure/unlock-marks.mjs, 16 December]: the swimmer keeping with the traffic scored 1,790 to 2,200 points in its first minute in each tier's speed car, seeds 1-4, AIM 0.8 (it follows the
     traffic, so about 105 km/h in every car). 1,850 is that minute's middle.
   - GATE_MIN [invented, for Jay: the plan's run lengths, 2 to 5 minutes, rising]: so the Sedans ask a 2-minute run at the traffic's pace, and the Hypercars a 5-minute one at a pace scaled up to the GT's top.
   - The speed ratio [D: Jay's ruling above]. A player who drives faster than the traffic, or keeps a chain, reaches each mark in a shorter run.

   THE TEST DRIVE (the plan's skip for excellent players): after any regular run, one try at the next locked tier in a car of that tier: TEST_S seconds in that tier's gate traffic (the wave the gate's
   run length reaches, held: endless.js fixedWave). Survive the TEST_S and reach a chain of TEST_MULT or more at least once, and the tier opens. A test drive keeps no best.

   THE TRUCK (the plan's default, Jay to confirm): the 53-ft rig opens like a truck licence, through Learn to drive: a Hard set finished with TRUCK_STARS of its stars or more.

   OPEN EVERYTHING FOR TESTING: the page opened with ?cars=all keeps every vehicle open on that device (stored), ?cars=locked puts the ladder back.
   ===================================================================== */
import { CARS, CAR_IDS, BODY_IDS, TIERS, isRig } from "./cars.js";
import { waveAt } from "./endless.js";

export const PACE = 1850;                     // points a minute at the traffic's pace [M: see above]
export const GATE_MIN = [0, 2, 3, 4, 5];      // minutes of run each tier's mark stands for, at the pace scaled to the tier below [invented, for Jay]
export const ROUND_TO = 500;                  // [invented]
/* Jay, 17 December, having played it ("I was able to unlock sedans and tuners sequentially, within just a few minutes without having to try especially hard"), picking
   "Mix, option 3": the marks about three times higher, and the test drive's chain x3 for x2. SCALE multiplies the marks only: the test drive's wave stays GATE_MIN's. */
export const SCALE = 3;                       // [Jay]
/* Since the garage (22 December) the ladder only reads old saves (garage.js): its cars are the fifteen before it (cars.js BODY_IDS, the same ids). */
const SPEED_CAR = TIERS.map((_, ti) => BODY_IDS.find((id) => CARS[id].tier === ti && CARS[id].lead === "speed"));
const REF_TOP = CARS[SPEED_CAR[0]].topKmh;
/* The mark of each tier, by index (Economy's is 0: open from the start). */
export const MARKS = TIERS.map((_, ti) => (ti === 0 ? 0 : Math.round((SCALE * GATE_MIN[ti] * PACE * CARS[SPEED_CAR[ti - 1]].topKmh / REF_TOP) / ROUND_TO) * ROUND_TO));
/* The wave a tier's test drive is held at: the wave its gate's run length reaches. */
export const testWaveOf = (ti) => waveAt(GATE_MIN[ti] * 60);
export const TEST_S = 90;                     // s [invented, for Jay: the plan's]
export const TEST_MULT = 3.0;                 // the chain to reach at least once [Jay, 17 December: "Mix, option 3"; was 2.0, the plan's]
export const TRUCK_LEVEL = "hard", TRUCK_STARS = 18;   // of 21 (rounds.js SET_SIZE 7 x 3) [invented, for Jay: the plan's]

export const UNLOCKS_KEY = "yourturn.unlocks";   // { tier: highest tier opened by a test drive, truck: bool, all: bool }, through src/storage.js
export const emptyUnlocks = () => ({ tier: 0, truck: false, all: false });
/* A stored value, cleaned: anything unreadable counts as nothing earned. */
export function cleanUnlocks(v) {
  const e = emptyUnlocks();
  if (!v || typeof v !== "object") return e;
  return { tier: Number.isInteger(v.tier) && v.tier >= 0 && v.tier < TIERS.length ? v.tier : 0, truck: v.truck === true, all: v.all === true };
}

/* The best score with any car of tier ti. */
export const tierBest = (bests, ti) => Math.max(0, ...CAR_IDS.filter((id) => CARS[id].tier === ti).map((id) => (Number.isFinite(bests?.[id]) ? bests[id] : 0)));
/* THE HIGHEST OPEN TIER: climbs from Economy while the tier below's best reaches the next mark; a test drive's tier counts as earned, and so does everything below it. */
export function openTierOf(bests, unlocks = emptyUnlocks()) {
  if (unlocks.all) return TIERS.length - 1;
  let t = 0;
  while (t + 1 < TIERS.length && (tierBest(bests, t) >= MARKS[t + 1] || unlocks.tier >= t + 1)) t++;
  return t;
}
/* Is this vehicle open? */
export function isOpen(id, bests, unlocks = emptyUnlocks()) {
  if (unlocks.all) return true;
  if (isRig(id)) return unlocks.truck === true;
  const c = CARS[id];
  return !!c && c.tier <= openTierOf(bests, unlocks);
}
/* The next locked tier and how far the player is toward it, or null when every tier is open. */
export function nextGoal(bests, unlocks = emptyUnlocks()) {
  const t = openTierOf(bests, unlocks) + 1;
  if (t >= TIERS.length) return null;
  return { tier: t, name: TIERS[t].name, mark: MARKS[t], best: tierBest(bests, t - 1), from: TIERS[t - 1].name, wave: testWaveOf(t) };
}
/* The car to start on when the stored one is locked: the first open car. */
export const fallbackCar = (bests, unlocks) => CAR_IDS.find((id) => isOpen(id, bests, unlocks)) ?? CAR_IDS[0];

/* A finished test drive (HighwayRun's Endless end: why, bestMult): passed when it ran its whole time and the chain reached TEST_MULT. */
export const testPassed = (v) => !!v && v.why === "time" && (v.bestMult ?? 1) >= TEST_MULT - 1e-9;
/* What a passed test drive of tier ti stores. */
export const withTestTier = (unlocks, ti) => ({ ...unlocks, tier: Math.max(unlocks.tier, ti) });
/* A finished Learn to drive set: does it open the truck? */
export const truckEarned = (level, stars) => level === TRUCK_LEVEL && Number.isFinite(stars) && stars >= TRUCK_STARS;

/* The words for a tier that a run just opened, comparing before and after (Game.jsx's result card). */
export function newlyOpen(before, after) {
  const out = [];
  for (let t = before + 1; t <= after; t++) out.push(TIERS[t].name);
  return out;
}
/* ?cars=all / ?cars=locked on the page's address: true, false, or null when the address says nothing. */
export function allFromSearch(search) {
  const m = /[?&]cars=(all|locked)\b/.exec(search ?? "");
  return m ? m[1] === "all" : null;
}
