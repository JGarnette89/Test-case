/* =====================================================================
   THE HIGHWAY DRIVE (slice 19; Jay, 2 December 2026): "Would it be possible to still use the endless/generated highway? A good way to brake up the
   gameplay and give players actual control of the car... a task to safely change to a certain lane and back safely (like a road test) and merge off
   at a certain exit." The LAST round of every set. Pure, no React: a check in Node builds the same drive the screen does.

   THE MAP IS THE SIM'S OWN (map/highway.js `testHighway`, the open highway): its third entrance, the 2 km of three lanes at 100 km/h after it, and the
   curb lane that leaves as an exit-only lane (node 1), with the road that goes on (two lanes) and the ramp. This file keeps those five roads of the
   15 km and drops the rest; nothing in src/map is changed.

   FULL CONTROL: the car is stepped through `stepDriver` with the player's own pedal and wheel, as #/map does, with `assist` set LOW (ASSIST_LOW:
   Jay, "very minor lane assist to help users snap into a stable position"). The two things this file adds are the examiner's voice (the task, said
   as an examiner says it, each step as soon as it is clear) and the view cone (slice 21, Jay, 3 December: "more like a 2D projection, similar to how a view cone would work in a game like Commandos"; "cars have transparent windows and can be seen around, we can relax how obscured the vision actually is").
   THE VIEW IS DRAWING ONLY: every car still drives and still reacts exactly as in the sim; `viewCone` reads the drawn poses and draws less of them, and nothing here is read back by the sim. It is a game reading of sight,
   not sim/sight.js (where only a box over 2 m hides): a car occludes its core only (CORE_W, CORE_L), a truck or bus its full footprint [invented, for Jay]; a road user that leaves the view is carried on as a fading ghost.

   FAULTS ARE DERIVED, NEVER AUTHORED: what the player did (a signal, a check, a lane, a speed) against what the sim's traffic did.
   Severities are [invented, for Jay] unless marked.
   ===================================================================== */
import { testHighway } from "../map/highway.js";
import { LANE } from "../map/format.js";
import { step, DT, atNode } from "../sim/crossing.js";
import { stepDriver, withDriver, aheadOf, placePlayer } from "../sim/drive.js";
import { sliderFor } from "../sim/player.js";
import { afterContact } from "../sim/contact.js";
import { playerContact } from "../sim/scene.js";
import { limitAt, poseOnGraph } from "../sim/graph.js";
import { eyeOf } from "../sim/sight.js";
import { CAR } from "../sim/traffic.js";
import { SIGNAL_LEAD, TRIGGERS } from "../sim/events.js";
import { gapFor, changing } from "../sim/lanechange.js";
import { sceneArgs, reactionsOf, FAILED_TO_YIELD, FORCED_BRAKE } from "./round.js";
import { worldFor } from "../sim/scene.js";
import { DEFAULT_MERGE_TOLERANCE } from "../sim/lanechange.js";
import { RAN_OUT_SEVERITY, MERGE_WATCH } from "./merge.js";
import { faultWords } from "./words.js";
import { CARS, inputsOf, isRig } from "./cars.js";
import { withRig } from "../sim/rig.js";

/* ------------------------------------------------------------------ the knobs, each marked */

/* THE LANE ASSIST: the share of the assist's full strength (player.js ASSIST: off 0, gentle 0.5, firm 1) [invented, for Jay: "very minor ... to snap into a stable position"]. Gentle is the
   map screen's default; this is under half of it. tools/verify-highway.mjs 5 holds that it settles a car and never carries it over a line. */
export const ASSIST_LOW = 0.4;
/* A lane change BEGINS when the car is this far off its lane's centre (m) [invented, instrument]: half a lane is where the sim re-bases it (drive.js laneChange), so this is the first of the move. */
export const BEGIN_OFF = 0.2;
/* The left lane is held this long before "Return to the right lane" (s) [invented, the spec's]. */
export const HOLD_LEFT = 5;
/* The right lane must be held this long before the first lane is asked of the player (s): "given once the player is settled in the right lane" [invented]. */
export const SETTLE_S = 1;
/* "Take exit N" is said at the latest this far (m) before the exit [invented: the spec asks for at least 1 km]. */
export const EXIT_CALL_M = 1020;
/* m before the gore by which the car must be in the right lane for the exit [invented]. */
export const EXIT_LANE_M = 600;
/* Seconds of the shaped world run before the player has the wheel (sim/scene.js worldFor `preroll`; the rounds' is PREROLL, 15): 8 s leaves the player 169 m up its slip road at 76 km/h, so the drive "starts on the on-ramp, moving"
   and the stretch to the exit is the 2.2 km that fits 60 to 90 s [invented, for Jay; the length measured by tools/verify-highway.mjs 1]. */
export const HIGHWAY_PREROLL = 8;
/* SPEED YOU CAN FEEL (slice 23; Jay: "the highway isn't zooming past"). [M, tools/scratch/s23/speed.mjs, on a 390 x 760 phone held upright, 100 km/h] the chase camera's own zoom left the ground moving down the screen at 99 px/s, 0.131 screens a second, 7.7 s from the
   top to the bottom, with the lane dashes (5 m, gap 5 m) crossing a point at 2.8 a second and 165 m of road ahead of the car. So the view TIGHTENS with speed: the zoom is multiplied by up to ZOOM_AT_SPEED at ZOOM_FULL and not at all
   at ZOOM_FROM or under, but never past the zoom at which the car (which sits `lead` m below the camera's centre) would leave the bottom of the screen -- on a wide, short canvas that cap binds and the view is the chase camera's own.
   [invented, for Jay; the drive's two rounds, never the endless one.] No effect is added: the same picture, nearer. */
export const ZOOM_AT_SPEED = 1.3;
export const ZOOM_FROM = 50 / 3.6, ZOOM_FULL = 100 / 3.6;
export function speedZoom(k, v, kCap) {
  const s = Math.max(0, Math.min(1, (v - ZOOM_FROM) / (ZOOM_FULL - ZOOM_FROM)));
  return Math.min(k * (1 + (ZOOM_AT_SPEED - 1) * s), Math.max(k, kCap));
}

/* THE MERGE ROUND (slice 23; Jay, 3 December: "It might flow better if you merge here using the manual controls, and the next section begins with you already merged on the highway"): the set's merge slot is
   the merge onto this highway, by hand, from the top of its on-ramp. The player begins at MERGE_START_V (40 km/h) [invented, for Jay], so the pedal brings the car up to the traffic's speed along the ramp and
   the lane. The traffic is filled by MERGE_PREROLL s run with the car held at that speed (the sim's own pre-roll holds it at 95% of the limit instead). The round ends when the car is in the right lane and
   settled for SETTLE_S s, after the MERGE_WATCH s in which a car's reaction to it is read; on running out of the lane (ranOutOfLane, drive.js `forcedIn`); on contact; or at MERGE_TIME_CAP s [invented]. */
export const MERGE_START_V = 40 / 3.6;
export const MERGE_PREROLL = 8;
export const MERGE_TIME_CAP = 60;
/* The drive is over this far (m) down the exit ramp past its gore [invented], and at this time cap (s) [invented]. */
export const EXIT_PAST = 40;
export const TIME_CAP = 180;
/* THE ROAD TEST (roadtest.js; Jay, 17 December: "Build it") is the merge and the drive in one: it starts at the top of the on-ramp as the merge round does and goes on to the exit as the drive does, so it is given longer [invented, for Jay]. */
export const TEST_TIME_CAP = 300;
/* SPEEDING: more than this over the limit (m/s, 10 km/h) for more than this long (s) [invented, the spec's]. */
export const SPEED_OVER = 10 / 3.6;
export const SPEED_FOR = 3;
/* The severities [invented, for Jay]; the signal faults and the reactions are the established ones (events.js TRIGGERS, round.js). */
export const WRONG_LANE = 2;
export const SPEEDING = 3;
export const MISSED_EXIT = 5;
/* The world's roads this drive keeps, from map/highway.js. */
const KEEP = new Set(["hw-5", "hw-6", "hw-7", "on-3", "off-3"]);
export const EXIT_ROAD = "off-3";
export const EXIT_NO = Number(/(\d+)$/.exec(EXIT_ROAD)[1]);

/* ------------------------------------------------------------------ the three levels: the knobs are the sim's and the map format's own */

/* The traffic's count, its truck share and its skill dial (sim/skill.js: lower is worse drivers), per level [invented, for Jay]. Slice 21: medium 40 -> 32 and hard 55 -> 40 (Jay: "a little too dense ... to change lanes freely"); easy unchanged. */
export const HIGHWAY_LEVELS = {
  easy: { cars: 30, trucks: 0.1, skill: 0 },
  medium: { cars: 32, trucks: 0.15, skill: -0.25 },
  hard: { cars: 40, trucks: 0.25, skill: -0.45 },
};
/* THE POOLS: seeds an oracle (tools/lib/highway-drive.mjs) drives through with no fault, per level, found by tools/measure/highway-seeds.mjs. */
export const HIGHWAY_POOLS_RUN = "[M, tools/measure/highway-seeds.mjs 60, 3 December 2026 (slice 23), the oracle of tools/lib/highway-drive.mjs, ASSIST_LOW 0.4, on the counts 30 / 32 / 40, the round BEGUN MERGED (main line, right lane, 95% of the limit, placePlayer at the hand-over), seeds 1-60: easy 56 clean (98 to 107 s), medium 51 (98 to 109 s), hard 39 (98 to 113 s). Slice 21, the round begun on the ramp, seeds 1-40 / 1-40 / 1-80: easy 33 clean (85 to 107 s), medium 25 (84 to 142 s), hard 40 (88 to 144 s). Not clean now: mostly contacts (easy 2, medium 6, hard 12 of 60)]";
export const HIGHWAY_POOLS = {
  easy: [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 33, 34, 35, 36, 37, 38, 39, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 55, 56, 57, 58, 59, 60],
  medium: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 21, 22, 23, 24, 25, 26, 27, 28, 30, 31, 32, 34, 36, 37, 38, 39, 40, 41, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 58, 59],
  hard: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 17, 20, 23, 24, 26, 27, 30, 31, 33, 34, 35, 36, 38, 40, 43, 44, 46, 47, 48, 49, 50, 52, 55, 56, 58, 59],
};

/* THE MERGE ROUND'S POOLS: seeds the oracle drives through with no fault, per level, found by tools/measure/highway-seeds.mjs merge. */
export const HIGHWAY_MERGE_POOLS_RUN = "[M, tools/measure/highway-seeds.mjs --merge 40, 3 December 2026 (slice 23), the oracle of tools/lib/highway-drive.mjs, ASSIST_LOW 0.4, on the counts 30 / 32 / 40, seeds 1-40: easy 40 clean (40 to 43 s), medium 40 (40 to 43 s), hard 40 (34 to 47 s); none not clean]";
const MERGE_SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);   // every seed searched was clean, so the pool is the search range
export const HIGHWAY_MERGE_POOLS = { easy: MERGE_SEEDS, medium: MERGE_SEEDS, hard: MERGE_SEEDS };

export function highwayMap(trucks = 0.15) {
  const m = testHighway();
  const roads = m.roads.filter((r) => KEEP.has(r.id));
  const xs = roads.flatMap((r) => r.points.map((p) => p.x)), ys = roads.flatMap((r) => r.points.map((p) => p.y));
  return {
    ...m, id: "game-highway", name: "The highway", roads, sections: [],
    bounds: { x: Math.min(...xs) - 800, y: Math.min(...ys) - 800, w: Math.max(...xs) - Math.min(...xs) + 1600, h: Math.max(...ys) - Math.min(...ys) + 1600 },
    traffic: { trucks, shape: true },
  };
}

/* The round type for a level and a seed: what Game.jsx and the set's drawing read. `pools` is the level's, so a seed is in `type.pools[pool]` as every round's is.
   `mode` "drive" is the last round of the set (slice 23: it begins MERGED, on the highway's main line in the right lane, at the limit); "merge" is the set's merge slot, from the top of the on-ramp. */
export function highwayType(level = "easy", mode = "drive") {
  const L = HIGHWAY_LEVELS[level], merge = mode === "merge", pool = (merge ? HIGHWAY_MERGE_POOLS : HIGHWAY_POOLS)[level] ?? [];
  return {
    id: merge ? "highway-merge" : "highway", title: merge ? "The on-ramp" : "The highway", task: merge ? "highwayMerge" : "highway", highway: true, mode, level,
    brief: merge ? "Merge onto the highway. You have the wheel: bring the car up to the traffic's speed along the ramp, use your indicator, and move over when there is room."
      : "Change lanes around the traffic and take your exit. You have the wheel. Use your indicator, and look for the gaps: you can see around cars but not past a truck, and what leaves your view fades.",
    say: merge ? "Merge onto the highway" : "Take the highway", map: () => highwayMap(L.trucks), start: merge ? { road: "on-3", end: "end" } : { road: "hw-5", end: "end" }, skill: L.skill, cars: L.cars, pools: { now: pool, wait: [] },
  };
}
export function highwayEntry(level, rg, mode = "drive") {
  const type = highwayType(level, mode), pool = type.pools.now;
  return { type, pool: "now", seed: pool.length ? pool[Math.floor(rg() * pool.length)] : 1, cars: type.cars, level };
}

/* ------------------------------------------------------------------ where the car is */

/* The lane the player is in, from the sim's own layout: { leg, id, pos, lanes, accel, road }. In the box the lane is the one it came from. */
export function laneState(me, world) {
  const L = world.course.at[me.k ?? 0].layout, p = L.paths[me.route];
  const id = me.s > p.clearAt ? p.to : p.from, leg = L.legs[id];
  return { leg, id, pos: leg.pos ?? leg.lane, lanes: leg.lanes, accel: !!leg.accel, road: leg.road, L, path: p };
}
/* The node with the exit: the one with a path onto the exit ramp, and where its gore is along the approach (the stop line's own place, where the exit lane leaves). */
export function exitOf(course) {
  for (const [k, a] of course.at.entries()) for (const [route, p] of Object.entries(a.layout.paths)) if (a.layout.legs[p.to]?.road === EXIT_ROAD) return { k, gore: p.stopAt, clearAt: p.clearAt, route };
  return null;
}
/* Metres from the car to the gore, along the road. */
export function toExit(me, world, ex = exitOf(world.course)) {
  if (!ex || (me.k ?? 0) > ex.k) return -Infinity;
  if (me.k === ex.k) return ex.gore - me.s;
  const p = world.course.at[me.k ?? 0].layout.paths[me.route];
  return p.length - me.s + ex.gore;
}

/* ------------------------------------------------------------------ the neighbours a lane change is judged against: the sim's own gap test is gapFor */

/* The cars in the lane `dir` over (-1 left, +1 right) and where they are against the player: { ahead, behind, da, db } (centre to centre, the sim's own shape for gapFor). Null where there is no such lane. */
export function adjacent(world, me, dir) {
  const L = world.course.at[me.k ?? 0].layout, p = L.paths[me.route], exit = me.s > p.clearAt + 1;
  if (!exit && me.s > p.stopAt) return null;
  const mine = L.legs[exit ? p.to : p.from], toId = mine && L.legAt?.(mine.base, (mine.pos ?? mine.lane) + dir);
  if (!toId || !L.legs[toId]) return null;
  let ahead = null, behind = null, da = Infinity, db = Infinity;
  for (const a of atNode(world, world.actors, me.k ?? 0)) {
    if (a.id === me.id || a.shadow || a.player || a.offLane || a.route == null || (a.k ?? 0) !== (me.k ?? 0)) continue;
    const q = L.paths[a.route];
    if (!q) continue;
    const inLane = exit ? (q.to === toId && a.s > q.clearAt - 60) || (changing(a.lc, world.t) && a.lc.fromTo === toId) : (q.from === toId && a.s <= q.stopAt) || (changing(a.lc, world.t) && a.lc.fromLeg === toId);
    if (!inLane) continue;
    const d = exit ? (p.length - me.s) - (q.length - a.s) : a.s - me.s;   // positive: the car is ahead
    if (d >= 0 && d < da) { da = d; ahead = a; }
    if (d < 0 && -d < db) { db = -d; behind = a; }
  }
  return { ahead, behind, da, db, toId };
}
/* Whether a sound driver (caution 1) would take the gap in the lane `dir` over: gapFor, the sim's own. */
export function gapOpen(world, me, dir) {
  const nb = adjacent(world, me, dir);
  if (!nb) return false;
  const g = gapFor({ ...me, caution: 1 }, nb, 1, world, false, 1);
  return g.leadOk && g.lagOk;
}
/* The cars level with or behind the player in its lane, at the moment it has come into it: the ones a reaction to it is read from (round.js reactionsOf). */
export function behindIn(world, me) {
  const L = world.course.at[me.k ?? 0].layout, p = L.paths[me.route], exit = me.s > p.clearAt;
  const out = [];
  for (const a of atNode(world, world.actors, me.k ?? 0)) {
    if (a.id === me.id || a.shadow || a.player || a.offLane || a.route == null || (a.k ?? 0) !== (me.k ?? 0)) continue;
    const q = L.paths[a.route];
    if (!q) continue;
    const d = exit ? (q.to === p.to ? (q.length - a.s) - (p.length - me.s) : null) : q.from === p.from ? me.s - a.s : null;   // positive: behind
    if (d != null && d >= -4.5) out.push(a.id);
  }
  return out;
}

/* ------------------------------------------------------------------ the drive */

export const SAY = [
  () => "Merge onto the highway.",
  () => "Move into the left lane.",
  () => "Return to the right lane.",
  () => `Take exit ${EXIT_NO}.`,
];
/* THE ROAD TEST'S EXAMINER (roadtest.js): the same four steps, said as a calm examiner says them [invented, for Jay: the plan's "When it's safe, move into the left lane"]. */
export const SAY_TEST = [
  () => "When it's safe, merge onto the highway.",
  () => "When it's safe, move into the left lane.",
  () => "When it's safe, return to the right lane.",
  () => `Take the next exit, exit ${EXIT_NO}.`,
];
const sayOf = (def) => (def?.mode === "test" ? SAY_TEST : SAY);

/* The world and the player, built as round.js roundWorld builds them (one call, worldFor, with the options a round passes), with this drive's own pre-roll, and the level's skill dial as the sim's own field.
   The MERGE round (slice 23) holds the car at MERGE_START_V while the world fills (the sim's pre-roll would carry it up the ramp at 95% of the limit). */
export function highwayWorld(def) {
  const merge = def.mode === "merge" || def.mode === "test";   // the road test starts where the merge round does
  let r = worldFor(...sceneArgs(def), false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: merge ? 0 : HIGHWAY_PREROLL });
  if (merge) {
    let { me, world } = r;
    if (def.car && isRig(def.car)) me = withRig(me, world.course);   // the truck's road test: the rig's body (sim/rig.js), as Endless gives it before its pre-roll
    me = { ...me, v: MERGE_START_V };
    for (let i = 0, n = Math.round(MERGE_PREROLL / DT); i < n; i++) {
      let slider = sliderFor(Math.max(-1.5, Math.min(1.2, (MERGE_START_V - me.v) * 0.6)), me.v, me.grade ?? 0);
      const ahead = aheadOf(me, world.course, world);
      if (ahead.stop) slider = Math.min(slider, ahead.stop.at);
      me = stepDriver(me, { steer: -(me.off ?? 0) * 0.25 - (me.psi ?? 0) * 2.5, slider, assist: 0, ...(def.car ? inputsOf(CARS[def.car], me.v) : {}) }, world, DT);
      world = step(withDriver(world, me));
    }
    r = { ...r, me, world };
  }
  /* CLEAR BY verify-start'S RULE at the hand-over (drive.js placePlayer: nobody within START_NEAR, nobody able to reach a car standing there), after the pre-roll, before the player has seen anything. */
  r = { ...r, world: placePlayer(r.world, r.me) };
  return def.skill ? { ...r, world: { ...r.world, skill: def.skill } } : r;
}

export function newHighway(def) {
  const { world, me } = highwayWorld(def);
  const merge = def.mode === "merge", fromRamp = merge || def.mode === "test", ex = merge ? null : exitOf(world.course);
  return {
    def, world, me, ex, t0: world.t, end: null, events: [], said: fromRamp ? [{ n: 0, text: sayOf(def)[0](), t: world.t }] : [], n: 0, sigLast: { left: -1e9, right: -1e9 }, car: def.car ?? null,
    leftAt: null, rightSince: null, reached: [false, false, false], laneMiss: false, mv: null, settling: false, react: null, watchUntil: -1, speedSince: null, speeded: false,
    lanes: laneState(me, world).id, ranOut: 0, exited: false, tape: null,
  };
}

const event = (hs, id, severity, extra = {}) => ({ id, t: hs.world.t, severity, praise: false, ...extra });

/* ONE TICK. `inp` is { steer, slider, signal }: the player's two controls and the stalk. Returns the new state; `hs.me.signal` is the stalk as the sim left it (a lane change cancels it, as a car's does). */
export function hwTick(hs, inp) {
  const prev = { me: hs.me, world: hs.world };
  let me = stepDriver({ ...hs.me, signal: inp.signal ?? null }, { steer: inp.steer ?? 0, slider: inp.slider ?? 0, assist: ASSIST_LOW, ...(hs.car ? inputsOf(CARS[hs.car], hs.me.v ?? 0) : {}) }, hs.world, DT);   // `car`: the road test's car pulls as itself (cars.js), absent the old call
  const w = step(withDriver(hs.world, me));
  const c = playerContact(w, me);
  let world = c.world;
  if (hs.end) {
    me = afterContact(me, c, world).me;
    return { ...hs, me, world: withDriver(world, me) };
  }
  const t = world.t, events = [];
  let { laneMiss, mv, settling, react, watchUntil, speedSince, speeded, n, leftAt, rightSince, reached, said } = hs;
  /* THE INDICATOR'S MEMORY: the last moment each side's indicator was on (the player's own stalk this tick). */
  const sigLast = { ...hs.sigLast }; if (inp.signal === "left" || inp.signal === "right") sigLast[inp.signal] = t;
  const lane = laneState(me, world), was = laneState(prev.me, prev.world);
  /* A MOVE BEGINS when the car is BEGIN_OFF off its lane's centre. THE RULE [Jay, 3 December: "forgiving about the player changing lanes as long as they indicate at all and don't cause anyone to take
     defensive action"]: it is a noSignal only if no indicator toward that side was on at any moment from SIGNAL_LEAD s before the move began to the move's end; judged when the move ends. A late
     indicator is not a fault here (lateSignal is dropped on the highway). */
  /* A ONE-LANE ROAD HAS NO LANE TO MOVE INTO (the road test, 17 December): on the ramp before its acceleration lane, the truck's long body swings more than BEGIN_OFF off the line where the ramp bends into the lane,
     and that was read as a lane change with no signal. A car stays within BEGIN_OFF there, so the merge round and the drive are as they were. */
  if (!mv && !settling && Math.abs(me.off ?? 0) > BEGIN_OFF && !c.fresh?.length && (was.accel || was.lanes > 1) && (lane.accel || lane.lanes > 1)) {
    const dir = me.off < 0 ? "left" : "right";
    mv = { t, dir, from: hs.lanes, sigOk: sigLast[dir] >= t - SIGNAL_LEAD - 1e-6 };
  }
  if (mv && !mv.sigOk && inp.signal === mv.dir) mv = { ...mv, sigOk: true };
  /* The move is done when the sim has re-based the car into the next lane; the stalk cancels as a car's does, and the cars level with or behind it are watched for a reaction. */
  /* ...nor is leaving onto a one-lane ramp a lane change: the exit has its own signal rule, below. The truck's body swings off the line at the gore; a car does not reach BEGIN_OFF there. */
  if (mv && !lane.accel && lane.lanes === 1 && lane.pos !== was.pos) mv = null;
  if (mv && (lane.pos !== was.pos || lane.accel !== was.accel)) {
    if (!mv.sigOk) events.push(event(hs, "noSignal", TRIGGERS.noSignal.severity, { words: faultWords("noSignalMerge") }));
    me = { ...me, signal: null };
    react = { entitled: behindIn(world, me), cars: {} }; watchUntil = t + MERGE_WATCH;
    mv = null; settling = true;
  } else if (mv && Math.abs(me.off ?? 0) < BEGIN_OFF / 2) mv = null;   // drifted back: not a move
  if (settling && Math.abs(me.off ?? 0) < BEGIN_OFF) settling = false;
  if (react && t <= watchUntil) {
    const r = reactionsOf(prev, world, me, { accel: true }, react);
    react = r.react;
    for (const f of r.found) {
      if (f.fty) events.push(event(hs, "failedToYield", FAILED_TO_YIELD, { by: f.id }));
      if (f.fb) events.push(event(hs, "forcedBrake", FORCED_BRAKE, { by: f.id }));
    }
  }
  /* The lane's end: the sim forces the car on (drive.js laneChange `forcedIn`). */
  if ((me.forcedIn ?? 0) > (prev.me.forcedIn ?? 0)) events.push(event(hs, "ranOutOfLane", RAN_OUT_SEVERITY));
  /* SPEEDING: more than SPEED_OVER over the posted limit for more than SPEED_FOR s, once. */
  const limit = limitAt(world.course, me) ?? 27.8;
  if (me.v > limit + SPEED_OVER) { speedSince = speedSince ?? t; if (!speeded && t - speedSince > SPEED_FOR) { speeded = true; events.push(event(hs, "speeding", SPEEDING)); } } else speedSince = null;

  /* THE EXAMINER'S VOICE: each step as soon as it is clear, in order. */
  const dist = toExit(me, world, hs.ex), right = !lane.accel && lane.pos === lane.lanes - 1, onThrough = !lane.accel && lane.road !== "on-3";
  const say = (i) => { n = i; said = [...said, { n: i, text: sayOf(hs.def)[i](), t }]; };
  const merge = hs.def?.mode === "merge";
  let exited = hs.exited, end = null;
  if (merge) {
    /* THE MERGE ROUND ENDS (slice 23): the sim forced the car onto the road at the lane's end; or the car is in the highway's right lane, settled for SETTLE_S, and the reaction watch of its move is over. */
    if (right && onThrough) rightSince = rightSince ?? t; else rightSince = null;
    if ((me.forcedIn ?? 0) > (prev.me.forcedIn ?? 0)) end = { why: "ranOut" };
    else if (rightSince != null && t - rightSince >= SETTLE_S && Math.abs(me.off ?? 0) < BEGIN_OFF && t >= watchUntil) end = { why: "merged" };
  } else {
  if (n === 0) { if (right && onThrough) { rightSince = rightSince ?? t; if (t - rightSince >= SETTLE_S && Math.abs(me.off ?? 0) < BEGIN_OFF) say(1); } else rightSince = null; }
  if (n === 1 && onThrough) {
    if (lane.pos === 0) { reached = [reached[0], true, reached[2]]; leftAt = leftAt ?? t; if (t - leftAt >= HOLD_LEFT) say(2); } else leftAt = null;
  }
  if (n === 2 && right && onThrough) { reached = [reached[0], reached[1], true]; say(3); }
  /* The exit is called at the latest EXIT_CALL_M out: a step not reached by then is a wrong lane, and the next instruction comes anyway. */
  if (n < 3 && dist <= EXIT_CALL_M) {
    if (n === 1 && !reached[1]) { events.push(event(hs, "wrongLane", WRONG_LANE)); laneMiss = true; }
    say(3);
  }
  /* A step still not done when the call comes is not yet a fault (the return to the right lane takes about 13 s, and the call is the latest 1 km out): the wrong lane is the car not in the right one EXIT_LANE_M before the gore. */
  if (n === 3 && !laneMiss && !right && dist <= EXIT_LANE_M && !hs.exited) { events.push(event(hs, "wrongLane", WRONG_LANE)); laneMiss = true; }
  }
  /* The exit: a right indicator on at some moment in the SIGNAL_LEAD s before the car takes the ramp, the same rule as a lane change. */
  if (hs.ex && me.k === hs.ex.k) {
    const p = world.course.at[me.k].layout.paths[me.route], toRoad = world.course.at[me.k].layout.legs[p.to]?.road;
    if (!exited && me.s > p.stopAt && toRoad === EXIT_ROAD) {
      exited = true;
      if (!(sigLast.right >= t - SIGNAL_LEAD - 1e-6)) events.push(event(hs, "noSignal", TRIGGERS.noSignal.severity, { words: faultWords("noSignalMerge") }));
    }
    if (toRoad === EXIT_ROAD && me.s > p.clearAt + EXIT_PAST) end = { why: "through" };
    else if (toRoad !== EXIT_ROAD && me.s > p.clearAt) { end = { why: "missedExit" }; events.push(event(hs, "missedExit", MISSED_EXIT)); }
  } else if (hs.ex && (me.k ?? 0) > hs.ex.k) { end = { why: "missedExit" }; events.push(event(hs, "missedExit", MISSED_EXIT)); }
  if (!end && c.fresh?.some((f) => f.kind === "person" || f.atFault)) { end = { why: "contact" }; events.push(event(hs, "collision", TRIGGERS.collision.severity)); }
  if (!end && me.atEdge) end = { why: "edge" };
  if (!end && t - hs.t0 > (merge ? MERGE_TIME_CAP : hs.def?.mode === "test" ? TEST_TIME_CAP : TIME_CAP)) end = { why: "time" };
  me = afterContact(me, c, world).me;
  world = withDriver(world, me);
  return { ...hs, me, world, sigLast, events: [...hs.events, ...events], laneMiss, mv, settling, react, watchUntil, speedSince, speeded, n, leftAt, rightSince, reached, said, exited, lanes: lane.id, end };
}

/* THE VERDICT, in the round card's own shape (round.js verdictOf): faults by id with a count, the stars by the worst of them [invented, for Jay: the round's table]. */
export function highwayVerdict(hs) {
  const faults = [];
  for (const e of hs.events) {
    const at = faults.find((x) => x.id === e.id);
    if (at) { at.count++; continue; }
    faults.push({ id: e.id, count: 1, severity: e.severity, words: e.words ?? faultWords(e.id) });
  }
  const merge = hs.def?.mode === "merge", through = hs.end?.why === (merge ? "merged" : "through"), worst = faults.reduce((m, f) => Math.max(m, f.severity), 0);
  const stars = !through || worst >= 5 ? 0 : worst >= 3 ? 1 : worst >= 1 ? 2 : 3;
  return { stars, why: through ? "through" : hs.end?.why ?? null, faults, praise: [], notes: [], made: null, task: merge ? "highwayMerge" : "highway", delay: null, timingStars: null, openAtFreeze: false, hazard: null };
}

/* ------------------------------------------------------------------ the view cone: what the player's car can see, drawing only (slice 21) */

/* A vehicle's footprint corners from its drawn pose { x, y, heading (degrees), length, width }. */
export function footprintOf(a) {
  const h = (((a.heading ?? a.rot) ?? 0) * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), L = (a.length ?? CAR.length) / 2, W = (a.width ?? CAR.width) / 2;
  return [[L, W], [L, -W], [-L, -W], [-L, W]].map(([u, v]) => ({ x: a.x + u * c - v * s, y: a.y + u * s + v * c }));
}
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const inConvex = (poly, p) => { let pos = false, neg = false; for (let i = 0; i < poly.length; i++) { const d = cross(poly[i], poly[(i + 1) % poly.length], p); if (d > 1e-9) pos = true; else if (d < -1e-9) neg = true; } return !(pos && neg); };

/* WHAT HIDES WHAT [invented, for Jay: "cars have transparent windows and can be seen around"]: a car occludes only its core, its footprint at CORE_W of its width and CORE_L of its length; a truck or a bus
   (kind, or longer than TRUCK_LEN) occludes its full footprint. */
export const CORE_W = 0.5, CORE_L = 0.7;
export const TRUCK_LEN = 6;   // m: a vehicle longer than this is a truck whatever its kind says [instrument]
export const isLarge = (a) => a.kind === "truck" || a.kind === "bus" || (a.length ?? CAR.length) > TRUCK_LEN;
export const occluderOf = (a) => footprintOf(isLarge(a) ? a : { ...a, length: (a.length ?? CAR.length) * CORE_L, width: (a.width ?? CAR.width) * CORE_W });

/* How far the polygon reaches (m) [instrument: past the screen's edge at the chase camera's widest]. */
export const VIEW_RANGE = 300;
const RAYS = 120;   // the uniform rays that round the polygon's far arc [instrument]
const EPS = 2e-4;   // rad either side of a corner's ray, so the polygon steps at the corner [instrument]

/* THE VISIBILITY POLYGON from `eye`: rays in plan view against the occluders' edges, each as far as the nearest edge or VIEW_RANGE, in angle order. `occluders` are corner lists. An occluder the eye is inside is ignored. */
export function viewPolygon(eye, occluders, range = VIEW_RANGE, rays = RAYS) {
  const edges = [], angles = [];
  for (let i = 0; i < rays; i++) angles.push((i / rays) * 2 * Math.PI - Math.PI);
  for (const o of occluders) {
    if (inConvex(o, eye) || o.every((q) => Math.hypot(q.x - eye.x, q.y - eye.y) > range + 5)) continue;
    for (let i = 0; i < 4; i++) edges.push([o[i], o[(i + 1) % 4]]);
    for (const q of o) { const a = Math.atan2(q.y - eye.y, q.x - eye.x); angles.push(a - EPS, a, a + EPS); }
  }
  angles.sort((a, b) => a - b);
  return angles.map((a) => {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = range;
    for (const [p, q] of edges) {   // ray eye + t (dx, dy) against the segment p-q
      const ex = q.x - p.x, ey = q.y - p.y, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = p.x - eye.x, wy = p.y - eye.y, t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return { x: eye.x + dx * best, y: eye.y + dy * best };
  });
}
/* Whether a point is inside the polygon (even-odd). */
export function inPolygon(poly, p) {
  let in_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) in_ = !in_;
  }
  return in_;
}
/* PARTLY SEEN IS SEEN: a road user is in view if its centre or any corner of its footprint is inside the polygon. */
export const EDGE_SLACK = 0.1;   // m: the corners are tried this far out, since a truck's own near corners are ON the polygon's edge (its footprint is the occluder) [instrument]
export const inView = (poly, a) => inPolygon(poly, a) || footprintOf({ ...a, length: (a.length ?? CAR.length) + 2 * EDGE_SLACK, width: (a.width ?? CAR.width) + 2 * EDGE_SLACK }).some((q) => inPolygon(poly, q));

/* WHAT THE PLAYER SEES OF THE TRAFFIC. `actors` are the drawn poses ({ id, x, y, heading, length, width, kind, player, ped }), `eye` the driver's eye in the plane. Every other vehicle occludes (occluderOf); the
   player's own car is always drawn and occludes nothing; a person is hidden the same way and occludes nothing. Returns { shown, hidden, poly }. Pure: it reads the poses and nothing reads it back. */
export function viewCone(eye, actors) {
  const poly = viewPolygon(eye, actors.filter((a) => !a.player && !a.ped).map(occluderOf));
  const shown = [], hidden = [];
  for (const a of actors) (a.player || inView(poly, a) ? shown : hidden).push(a);
  return { shown, hidden, poly };
}

/* PERSISTENCE [invented, for Jay]: a road user that leaves the view stays as a ghost, carried on in its lane at the speed it had when last seen, and fades out over GHOST_S s. `mem` maps id -> the last live
   record { actor (its drawn pose), at (when), k, route, s, v (its place on its lane and speed then) }. `lane(id)` gives { k, route, s, v } of the sim's actor now (read only for the record at the moment it is seen). */
export const GHOST_S = 3;
export function viewStep(mem, eye, actors, t, lane) {
  const { shown, hidden, poly } = viewCone(eye, actors), next = new Map(), live = [], ghosts = [];
  for (const a of shown) {
    live.push(a);
    if (!a.player && !a.ped) { const l = lane(a.id); if (l) next.set(a.id, { actor: a, at: t, ...l }); }
  }
  for (const a of hidden) {
    const r = mem.get(a.id);
    if (!r || t - r.at >= GHOST_S) continue;
    next.set(a.id, r);
    ghosts.push({ id: a.id, rec: r, age: t - r.at, alpha: 1 - (t - r.at) / GHOST_S });
  }
  return { live, ghosts, hidden, poly, mem: next };
}
/* The ghost's pose: where the car's lane takes it from where it was last seen, at its last-seen speed for the time since (the belief rule: they carry on driving properly). */
/* FOUND IN SLICE 23 (verify-highway 3.3, on the seed the new pools put first, [M, tools/scratch/s23/ghost.mjs]: ghosts of cars within 14 m of their route's end were off by up to 17.5 m at 1 s): poseOnGraph clamps at the end of the route, so a ghost whose lane
   ends before its time is up froze there while the real car went on into the next node. Past the route's end the ghost now carries on straight along the heading it had at the end, the same belief rule. */
export function ghostPose(course, g) {
  const r = g.rec, path = course.at[r.k ?? 0]?.layout.paths[r.route], s = r.s + r.v * g.age, end = path?.length ?? Infinity;
  const q = poseOnGraph(course, r.k ?? 0, r.route, Math.min(s, end)), heading = q.heading ?? r.actor.heading, over = Math.max(0, s - end), h = (heading * Math.PI) / 180;
  return { ...r.actor, x: q.x + Math.cos(h) * over, y: q.y + Math.sin(h) * over, heading };
}
/* The driver's eye in the plane, the sim's own (sight.js eyeOf) from the player's drawn pose. */
export const eyeAt = (pose, me) => eyeOf(pose, me);
