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
import { playerContact, worldFor, pacerStep, ROLL } from "../sim/scene.js";
import { limitAt } from "../sim/graph.js";
import { placePlayer } from "../sim/drive.js";
import { pavedAt } from "../sim/surface.js";
import { sceneArgs } from "./round.js";
import { ASSIST_LOW } from "./highway.js";
import { LANE } from "../map/format.js";
import { DEFAULT_MERGE_TOLERANCE } from "../sim/lanechange.js";

/* ------------------------------------------------------------------ the knobs, each marked */

/* A wave is this long (s) of driving [invented, for Jay: the spec's]. */
export const WAVE_S = 30;
/* Wave 1 is the Easy highway's: 30 cars (highway.js HIGHWAY_LEVELS.easy), its trucks 0.1, the dial at 0. The cars rise STEP_CARS a wave to CAP_CARS [invented, for Jay; the cap is measured: tools/measure/endless-cap.mjs]. */
export const START_CARS = 30, STEP_CARS = 3;
/* The cap: what the phone can draw is Jay's phone reading [unread]. In the 800 m window below the swimmer's world held 93% of a target of 60 over 180 s on seeds 1-8 [M, tools/scratch/endless-met.mjs, 4 December]. It arrives at wave 11. */
export const CAP_CARS = 60;
/* THE WINDOW (4 December; Jay: "Drove 5km and still saw maybe 10 cars total. Every endless run should start with some traffic ahead of you"). Slice 22 kept shaping's 1500 m ahead and 600 m behind, narrowing toward 700:
   30 cars over 2.1 km of a three-lane road left 2 to 5 within 300 m of the player, and runs that opened with nobody within 100 m for 90 s [M, tools/scratch/endless-where.mjs and endless-met.mjs, seeds 1-8].
   So the window is fixed and tight, WINDOW_AHEAD m ahead and WINDOW_BEHIND m behind [invented, for Jay], and the cars added each wave make it denser. Measured over 180 s, seeds 1-8, the swimmer
   [M, tools/scratch/endless-met.mjs]: as slice 22 shipped, 2.7 cars met a minute (within 30 m) and longest stretches with no car within 100 m of 0 to 91 s; with this window, SIGHT_GAME and fast cars placed
   behind, 5.1 a minute and 0 to 9 s. */
export const WINDOW_AHEAD = 500, WINDOW_BEHIND = 300;
/* OUT OF SIGHT ON THIS SCREEN: the game's chase camera has no zoom-out, so it shows at most 183 m from the car on any phone or tablet held either way, against the map screen's 400 m (sim/shaping.js SIGHT)
   [D: zoomFor at LEAD_MAX with no zoom-out, the screens verify-shaping lists; held in tools/verify-endless.mjs]. A car is placed farther than SIGHT_GAME, and never on screen. The 3D look is an orthographic
   camera with the same projection (three/view.js), so the same bound holds. */
export const SIGHT_GAME = 200;
/* BEFORE THE FIRST FRAME the run is filled around the player: START_PREROLL s of the shaped world with the car rolling at 95% of the limit (scene.js pacerStep), placing cars as near as START_SIGHT
   [invented, for Jay], since nothing is on screen yet; then the player is cleared by verify-start's rule (drive.js placePlayer) and the screen's own SIGHT_GAME holds from the first frame. */
export const START_PREROLL = 8, START_SIGHT = 40;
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
    ahead: WINDOW_AHEAD,
  };
}

/* ------------------------------------------------------------------ the map and the run */

/* The loop with its trucks at `trucks`, shaped around the player. */
export function endlessMap(trucks = START_TRUCKS) {
  const m = testLoop();
  return { ...m, id: "game-endless", name: "Endless", sections: [], traffic: { ...m.traffic, trucks, shape: true } };
}
/* The run starts ON THE MAIN LINE (4 December: "every endless run should start with some traffic ahead of you"), as the highway round does since slice 23, not on a slip road at 36 km/h. */
export const startRoad = () => "loop-1";

export function endlessType() {
  return { id: "endless", title: "Endless", task: "endless", endless: true, map: () => endlessMap(START_TRUCKS), start: { road: startRoad(), end: "end" }, skill: 0, cars: START_CARS };
}

/* The world and the player: worldFor with no pre-roll of its own, the run's fields set, then the run's own pre-roll (START_PREROLL, cars placed as near as START_SIGHT), the player cleared, and SIGHT_GAME from there. */
export function newEndless(seed, { wave = 1 } = {}) {
  const def = { ...endlessType(), seed };
  const r = worldFor(...sceneArgs(def), false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: 0 });
  const L = levelOf(wave);
  let world = { ...r.world, target: L.target, skill: L.skill, trucks: L.trucks, shapeAhead: L.ahead, shapeBehind: WINDOW_BEHIND, spawnSide: true, shapeSight: START_SIGHT };
  let me = { ...r.me, v: ROLL * (limitAt(world.course, r.me) ?? 27.8) };
  for (let i = 0, n = Math.round(START_PREROLL / DT); i < n; i++) { me = pacerStep(me, world); world = step(withDriver(world, me)); }
  world = { ...placePlayer(world, me), shapeSight: SIGHT_GAME };
  return { def, world, me, t0: world.t, wave, fixedWave: wave > 1 ? wave : null, dist: 0, end: null, events: [] };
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
