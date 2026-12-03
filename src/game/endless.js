/* =====================================================================
   ENDLESS (slice 22; Jay, 3 December 2026): "reintroduce the endless highway, as a game mode about 'swimming' in traffic rather than necessarily legal driving. Players drive and traffic gets more and more
   difficult to swim through until they crash." Pure, no React: a check in Node builds the same run the screen does.

   THE ROAD is the sim's own endless loop (map/samples.js `testLoop`: one carriageway of three lanes round a stadium, four interchanges, traffic that comes up the on-ramps and leaves by the off-ramps, shaped
   around the player by sim/shaping.js), started on its first slip road as the loop's own section does. Nothing in src/sim, core, iso or map is changed.

   NO FAULTS, NO INSTRUCTIONS, NO LIMIT GRADING: the stalk still works and still makes the traffic's courtesy possible; the run ends at the first contact with anything, or when the car leaves the paved road
   [invented, for Jay]. The score is the distance driven.

   ESCALATION, EVERY WAVE_S s OF DRIVING [invented, for Jay]: the three levers are the world's own live fields and nothing else: `target` (the cars shaping holds around the player: sim/shaping.js reads it every
   tick), `skill` (the traffic skill dial: sim/skill.js redraws everybody from their own seed when it moves), `trucks` (the share of new arrivals and placed cars that are trucks: crossing.js reads it at each draw).
   Worse drivers sit closer, change lanes tighter and brake later by the sim's own axes; nothing is scripted.
   ===================================================================== */
import { testLoop } from "../map/samples.js";
import { step, DT } from "../sim/crossing.js";
import { stepDriver, withDriver, driverPose } from "../sim/drive.js";
import { afterContact } from "../sim/contact.js";
import { playerContact, worldFor } from "../sim/scene.js";
import { pavedAt } from "../sim/surface.js";
import { sceneArgs } from "./round.js";
import { ASSIST_LOW, HIGHWAY_PREROLL } from "./highway.js";
import { LANE } from "../map/format.js";
import { DEFAULT_MERGE_TOLERANCE } from "../sim/lanechange.js";

/* ------------------------------------------------------------------ the knobs, each marked */

/* A wave is this long (s) of driving [invented, for Jay: the spec's]. */
export const WAVE_S = 30;
/* Wave 1 is the Easy highway's: 30 cars (highway.js HIGHWAY_LEVELS.easy), its trucks 0.1, the dial at 0. The cars rise STEP_CARS a wave to CAP_CARS [invented, for Jay; the cap is measured: tools/measure/endless-cap.mjs]. */
export const START_CARS = 30, STEP_CARS = 3;
/* The cap is what shaping can HOLD at the 700 m window, rounded down to a multiple of 10 [M, tools/scratch probe, 3 December: at a target of 160 the swimmer's world held 64 to 96 cars (median 80); at a target of 80 it held 64 to 79 (medians 75 to 78), the floor sitting exactly on the check's 80%, the first run at 70 failed the held-count line (11 s under 80%), so 60]. It arrives at wave 12 [invented, for Jay]. Jay's phone reading decides what the phone can draw; 160 was the 22 October shaping measurement, which the narrowed window cannot fill. */
export const CAP_CARS = 60;
/* THE WINDOW, the fourth lever: shaping's window ahead of the player (metres), narrowed from shaping's 1500 to 700 by wave 12 so the added cars land near the player [invented, for Jay]. It is the world's own field `shapeAhead` (sim/shaping.js windowOf reads it each tick); 700 stays beyond shaping's SIGHT (400 m), where nothing is placed in view. */
export const START_AHEAD = 1500, AHEAD_STEP = 73, AHEAD_FLOOR = 700;
/* The dial steps SKILL_STEP a wave, down to slice 19's Hard (-0.45) and one step past it [invented: the spec's]. */
export const SKILL_STEP = 0.05, SKILL_FLOOR = -0.5;
/* The trucks' share rises TRUCK_STEP a wave from 0.1 (Easy's) to at most 0.3 [invented: the spec's]. */
export const START_TRUCKS = 0.1, TRUCK_STEP = 0.02, TRUCK_CAP = 0.3;
export const BEST_KEY = "yourturn.endless.best";   // the best distance, through src/storage.js

const round3 = (v) => Math.round(v * 1000) / 1000;
/* Wave number (1-based) after `t` s of driving. */
export const waveAt = (t) => 1 + Math.floor(Math.max(0, t) / WAVE_S);
/* The three levers at a wave. */
export function levelOf(wave) {
  const n = Math.max(0, wave - 1);
  return {
    target: Math.min(CAP_CARS, START_CARS + STEP_CARS * n),
    skill: round3(Math.max(SKILL_FLOOR, -SKILL_STEP * n)) || 0,
    trucks: round3(Math.min(TRUCK_CAP, START_TRUCKS + TRUCK_STEP * n)),
    ahead: Math.max(AHEAD_FLOOR, START_AHEAD - AHEAD_STEP * n),
  };
}

/* ------------------------------------------------------------------ the map and the run */

/* The loop with its trucks at `trucks`, shaped around the player. */
export function endlessMap(trucks = START_TRUCKS) {
  const m = testLoop();
  return { ...m, id: "game-endless", name: "Endless", sections: [], traffic: { ...m.traffic, trucks, shape: true } };
}
/* The first slip road the loop has: where the loop's own section starts the player. */
export const startRoad = () => testLoop().roads.find((r) => /^on-/.test(r.id)).id;

export function endlessType() {
  return { id: "endless", title: "Endless", task: "endless", endless: true, map: () => endlessMap(START_TRUCKS), start: { road: startRoad(), end: "end" }, skill: 0, cars: START_CARS };
}

/* The world and the player, as highway.js builds them: one call, worldFor, with this run's own pre-roll. */
export function newEndless(seed, { wave = 1 } = {}) {
  const def = { ...endlessType(), seed };
  const r = worldFor(...sceneArgs(def), false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: HIGHWAY_PREROLL });
  const L = levelOf(wave);
  const world = { ...r.world, target: L.target, skill: L.skill, trucks: L.trucks, shapeAhead: L.ahead };
  return { def, world, me: r.me, t0: world.t, wave, fixedWave: wave > 1 ? wave : null, dist: 0, end: null, events: [] };
}

/* ON THE PAVED ROAD, as the sim's own grass judges it with the real position on (drive.js, DECISIONS 10.67): within the route's own road edges (half a lane of slack, as player.js), or on any road's drawn surface
   (sim/surface.js); and inside an intersection's box, where the committed arc is the road. */
export function onPaved(world, me) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route];
  if (!p) return true;
  if (me.s >= p.stopAt && me.s <= p.clearAt) return true;
  const leg = L.legs[me.s > p.clearAt ? p.to : p.from], mine = leg?.pos ?? leg?.lane ?? 0, count = leg?.lanes ?? 1, across = leg?.across ?? count;
  const left = -(0.5 + mine + (leg?.oneWay ? 0 : count)) * LANE, right = (across - mine - 0.5) * LANE, off = me.off ?? 0;
  return (off >= left - 0.5 && off <= right + 0.5) || pavedAt(world.course, driverPose(me, world.course)) === true;
}

/* ONE TICK. `inp` is { steer, slider, signal }. The run ends on the first contact with anything, and on leaving the paved road. */
export function enTick(es, inp) {
  let me = stepDriver({ ...es.me, signal: inp.signal ?? null }, { steer: inp.steer ?? 0, slider: inp.slider ?? 0, assist: ASSIST_LOW }, es.world, DT);
  const w = step(withDriver(es.world, me));
  const c = playerContact(w, me);
  let world = c.world;
  if (es.end) { me = afterContact(me, c, world).me; return { ...es, me, world: withDriver(world, me) }; }
  let end = null, dist = es.dist + me.v * DT;
  const wave = es.fixedWave ?? waveAt(world.t - es.t0);
  if (wave !== es.wave) { const L = levelOf(wave); world = { ...world, target: L.target, skill: L.skill, trucks: L.trucks, shapeAhead: L.ahead }; }
  if (c.fresh?.length) end = { why: "contact" };
  else if (me.atEdge) end = { why: "edge" };
  else if (!onPaved(world, me)) end = { why: "road" };
  me = afterContact(me, c, world).me;
  return { ...es, me, world: withDriver(world, me), dist, wave, end };
}

/* The score: km to one decimal. */
export const kmOf = (m) => Math.round(m / 100) / 10;
/* The best kept: a longer distance replaces it, a shorter or equal one does not. */
export const betterBest = (prev, m) => (Number.isFinite(prev) && prev >= m ? prev : m);
export const END_WORDS = { contact: "You hit something.", edge: "You left the highway by an exit ramp.", road: "You left the paved road." };
