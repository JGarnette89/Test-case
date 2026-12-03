/* =====================================================================
   THE HIGHWAY DRIVE (slice 19; Jay, 2 December 2026): "Would it be possible to still use the endless/generated highway? A good way to brake up the
   gameplay and give players actual control of the car... a task to safely change to a certain lane and back safely (like a road test) and merge off
   at a certain exit." The LAST round of every set. Pure, no React: a check in Node builds the same drive the screen does.

   THE MAP IS THE SIM'S OWN (map/highway.js `testHighway`, the open highway): its third entrance, the 2 km of three lanes at 100 km/h after it, and the
   curb lane that leaves as an exit-only lane (node 1), with the road that goes on (two lanes) and the ramp. This file keeps those five roads of the
   15 km and drops the rest; nothing in src/map is changed.

   FULL CONTROL: the car is stepped through `stepDriver` with the player's own pedal and wheel, as #/map does, with `assist` set LOW (ASSIST_LOW:
   Jay, "very minor lane assist to help users snap into a stable position"). The two things this file adds are the examiner's voice (the task, said
   as an examiner says it, each step as soon as it is clear) and the fog of war (Jay: "the player actually can't see traffic unless they check
   mirrors/blind spots ... When you make an observation check the fog is temporarily lifted"). THE FOG IS DRAWING ONLY: every car still drives and
   still reacts exactly as in the sim; `fogFilter` reads the world and draws less of it, and nothing here is read back by the sim.

   FAULTS ARE DERIVED, NEVER AUTHORED: what the player did (a signal, a check, a lane, a speed) against what the sim's traffic did.
   Severities are [invented, for Jay] unless marked.
   ===================================================================== */
import { testHighway } from "../map/highway.js";
import { LANE } from "../map/format.js";
import { step, DT, atNode } from "../sim/crossing.js";
import { stepDriver, withDriver } from "../sim/drive.js";
import { afterContact } from "../sim/contact.js";
import { playerContact } from "../sim/scene.js";
import { limitAt, poseOnGraph } from "../sim/graph.js";
import { CHECKS } from "../sim/checks.js";
import { SIGNAL_LEAD, TRIGGERS } from "../sim/events.js";
import { gapFor, changing } from "../sim/lanechange.js";
import { sceneArgs, reactionsOf, FAILED_TO_YIELD, FORCED_BRAKE } from "./round.js";
import { worldFor } from "../sim/scene.js";
import { DEFAULT_MERGE_TOLERANCE } from "../sim/lanechange.js";
import { RAN_OUT_SEVERITY, MERGE_WATCH } from "./merge.js";
import { faultWords } from "./words.js";

/* ------------------------------------------------------------------ the knobs, each marked */

/* THE LANE ASSIST: the share of the assist's full strength (player.js ASSIST: off 0, gentle 0.5, firm 1) [invented, for Jay: "very minor ... to snap into a stable position"]. Gentle is the
   map screen's default; this is under half of it. tools/verify-highway.mjs 5 holds that it settles a car and never carries it over a line. */
export const ASSIST_LOW = 0.4;
/* How long a check lifts the haze (s) [invented, for Jay], and how long a car seen in one stays as a fading ghost (s) [invented, for Jay]. */
export const LIFT_S = 2;
export const GHOST_S = 2;
/* The clear cone ahead, the half-angle in degrees either side of the car's heading, and how far it reaches (m) [invented, for Jay: "the road AHEAD, a cone through the windshield"]. */
export const CONE = { bearing: 0, half: 45, range: 450 };
/* A check of a car's side counts for a lane change begun within this many seconds after it (s) [invented; the requirement itself is Jay's, "like a road test"]. */
export const CHECK_WINDOW = 3;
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
/* The drive is over this far (m) down the exit ramp past its gore [invented], and at this time cap (s) [invented]. */
export const EXIT_PAST = 40;
export const TIME_CAP = 180;
/* SPEEDING: more than this over the limit (m/s, 10 km/h) for more than this long (s) [invented, the spec's]. */
export const SPEED_OVER = 10 / 3.6;
export const SPEED_FOR = 3;
/* The severities [invented, for Jay]; the signal faults and the reactions are the established ones (events.js TRIGGERS, round.js). */
export const NO_CHECK = 2;
export const WRONG_LANE = 2;
export const SPEEDING = 3;
export const MISSED_EXIT = 5;
/* The world's roads this drive keeps, from map/highway.js. */
const KEEP = new Set(["hw-5", "hw-6", "hw-7", "on-3", "off-3"]);
export const EXIT_ROAD = "off-3";
export const EXIT_NO = Number(/(\d+)$/.exec(EXIT_ROAD)[1]);

/* ------------------------------------------------------------------ the three levels: the knobs are the sim's and the map format's own */

/* The traffic's count, its truck share and its skill dial (sim/skill.js: lower is worse drivers), per level [invented, for Jay]. */
export const HIGHWAY_LEVELS = {
  easy: { cars: 30, trucks: 0.1, skill: 0 },
  medium: { cars: 40, trucks: 0.15, skill: -0.25 },
  hard: { cars: 55, trucks: 0.25, skill: -0.45 },
};
/* THE POOLS: seeds an oracle (tools/lib/highway-drive.mjs) drives through with no fault, per level, found by tools/measure/highway-seeds.mjs. */
export const HIGHWAY_POOLS_RUN = "[M, tools/measure/highway-seeds.mjs, 2 December 2026 (slice 19), the oracle of tools/lib/highway-drive.mjs: easy ASSIST_LOW 0.4, seeds 1-40 gave 32 clean (85 to 107 s), medium seeds 1-40 gave 21 (88 to 138 s), hard seeds 1-80 gave 9 (104 to 146 s); not clean were mostly contacts on hard (39 of 80) and a wrong lane or a missed exit where a gap did not come]";
export const HIGHWAY_POOLS = {
  easy: [1, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 19, 20, 21, 23, 24, 25, 28, 29, 30, 31, 33, 34, 35, 36, 37, 38, 39, 40],
  medium: [2, 4, 5, 10, 11, 15, 16, 17, 18, 20, 21, 22, 23, 26, 27, 30, 32, 33, 35, 38, 40],
  hard: [12, 14, 15, 20, 25, 38, 50, 54, 76],
};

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

/* The round type for a level and a seed: what Game.jsx and the set's drawing read. `pools` is the level's, so a seed is in `type.pools[pool]` as every round's is. */
export function highwayType(level = "easy") {
  const L = HIGHWAY_LEVELS[level], pool = HIGHWAY_POOLS[level] ?? [];
  return {
    id: "highway", title: "The highway", task: "highway", highway: true, level, brief: "Merge onto the highway, change lanes around the traffic, and take your exit. You have the wheel. Check your mirrors and your blind spot: you cannot see what you have not looked at.",
    say: "Take the highway", map: () => highwayMap(L.trucks), start: { road: "on-3", end: "end" }, skill: L.skill, cars: L.cars, pools: { now: pool, wait: [] },
  };
}
export function highwayEntry(level, rg) {
  const type = highwayType(level), pool = type.pools.now;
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

/* The world and the player, built as round.js roundWorld builds them (one call, worldFor, with the options a round passes), with this drive's own pre-roll, and the level's skill dial as the sim's own field. */
export function highwayWorld(def) {
  const r = worldFor(...sceneArgs(def), false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: HIGHWAY_PREROLL });
  return def.skill ? { ...r, world: { ...r.world, skill: def.skill } } : r;
}

export function newHighway(def) {
  const { world, me } = highwayWorld(def);
  const ex = exitOf(world.course);
  return {
    def, world, me, ex, t0: world.t, end: null, events: [], checks: [], said: [{ n: 0, text: SAY[0](), t: world.t }], n: 0,
    leftAt: null, rightSince: null, reached: [false, false, false], laneMiss: false, mv: null, settling: false, react: null, watchUntil: -1, speedSince: null, speeded: false,
    lanes: laneState(me, world).id, ranOut: 0, exited: false, tape: null,
  };
}

/* THE PLAYER'S CHECK (the three buttons): recorded against the sim's clock. `which` is "left", "mirror" or "right". */
export function hwCheck(hs, which) {
  if (hs.end || !CHECKS[which === "mirror" ? "mirror" : `mirror-${which}`]) return hs;
  return { ...hs, checks: [...hs.checks, { kind: which, t: hs.world.t }] };
}

const event = (hs, id, severity, extra = {}) => ({ id, t: hs.world.t, severity, praise: false, ...extra });

/* ONE TICK. `inp` is { steer, slider, signal }: the player's two controls and the stalk. Returns the new state; `hs.me.signal` is the stalk as the sim left it (a lane change cancels it, as a car's does). */
export function hwTick(hs, inp) {
  const prev = { me: hs.me, world: hs.world };
  let me = stepDriver({ ...hs.me, signal: inp.signal ?? null }, { steer: inp.steer ?? 0, slider: inp.slider ?? 0, assist: ASSIST_LOW }, hs.world, DT);
  const w = step(withDriver(hs.world, me));
  const c = playerContact(w, me);
  let world = c.world;
  if (hs.end) {
    me = afterContact(me, c, world).me;
    return { ...hs, me, world: withDriver(world, me) };
  }
  const t = world.t, events = [];
  let { laneMiss, mv, settling, react, watchUntil, speedSince, speeded, n, leftAt, rightSince, reached, said } = hs;
  const lane = laneState(me, world), was = laneState(prev.me, prev.world);
  /* A MOVE BEGINS when the car is BEGIN_OFF off its lane's centre, and is judged on its signal and its check at that moment (one move, one judgement). */
  if (!mv && !settling && Math.abs(me.off ?? 0) > BEGIN_OFF && !c.fresh?.length) {
    const dir = me.off < 0 ? "left" : "right", on = world.signalOn, lead = on && on.dir === dir && me.signal === dir ? t - on.since : null;
    mv = { t, dir, from: hs.lanes, lead };
    if (lead == null) events.push(event(hs, "noSignal", TRIGGERS.noSignal.severity, { words: faultWords("noSignalMerge") }));
    else if (lead < SIGNAL_LEAD - 1e-6) events.push(event(hs, "lateSignal", TRIGGERS.lateSignal.severity, { words: faultWords("lateSignalMerge") }));
    if (!hs.checks.some((k) => k.kind === dir && t - k.t >= 0 && t - k.t <= CHECK_WINDOW)) events.push(event(hs, "noCheck", NO_CHECK));
  }
  /* The move is done when the sim has re-based the car into the next lane; the stalk cancels as a car's does, and the cars level with or behind it are watched for a reaction. */
  if (mv && (lane.pos !== was.pos || lane.accel !== was.accel)) {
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
  const say = (i) => { n = i; said = [...said, { n: i, text: SAY[i](), t }]; };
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
  /* The exit: the signal on SIGNAL_LEAD s before the car takes the ramp, the same rule as a lane change. */
  let exited = hs.exited, end = null;
  if (hs.ex && me.k === hs.ex.k) {
    const p = world.course.at[me.k].layout.paths[me.route], toRoad = world.course.at[me.k].layout.legs[p.to]?.road;
    if (!exited && me.s > p.stopAt && toRoad === EXIT_ROAD) {
      exited = true;
      const on = world.signalOn, lead = on && on.dir === "right" && me.signal === "right" ? t - on.since : null;
      if (lead == null) events.push(event(hs, "noSignal", TRIGGERS.noSignal.severity, { words: faultWords("noSignalMerge") }));
      else if (lead < SIGNAL_LEAD - 1e-6) events.push(event(hs, "lateSignal", TRIGGERS.lateSignal.severity, { words: faultWords("lateSignalMerge") }));
    }
    if (toRoad === EXIT_ROAD && me.s > p.clearAt + EXIT_PAST) end = { why: "through" };
    else if (toRoad !== EXIT_ROAD && me.s > p.clearAt) { end = { why: "missedExit" }; events.push(event(hs, "missedExit", MISSED_EXIT)); }
  } else if (hs.ex && (me.k ?? 0) > hs.ex.k) { end = { why: "missedExit" }; events.push(event(hs, "missedExit", MISSED_EXIT)); }
  if (!end && c.fresh?.some((f) => f.kind === "person" || f.atFault)) { end = { why: "contact" }; events.push(event(hs, "collision", TRIGGERS.collision.severity)); }
  if (!end && me.atEdge) end = { why: "edge" };
  if (!end && t - hs.t0 > TIME_CAP) end = { why: "time" };
  me = afterContact(me, c, world).me;
  world = withDriver(world, me);
  return { ...hs, me, world, events: [...hs.events, ...events], laneMiss, mv, settling, react, watchUntil, speedSince, speeded, n, leftAt, rightSince, reached, said, exited, lanes: lane.id, end };
}

/* THE VERDICT, in the round card's own shape (round.js verdictOf): faults by id with a count, the stars by the worst of them [invented, for Jay: the round's table]. */
export function highwayVerdict(hs) {
  const faults = [];
  for (const e of hs.events) {
    const at = faults.find((x) => x.id === e.id);
    if (at) { at.count++; continue; }
    faults.push({ id: e.id, count: 1, severity: e.severity, words: e.words ?? faultWords(e.id) });
  }
  const through = hs.end?.why === "through", worst = faults.reduce((m, f) => Math.max(m, f.severity), 0);
  const stars = !through || worst >= 5 ? 0 : worst >= 3 ? 1 : worst >= 1 ? 2 : 3;
  return { stars, why: hs.end?.why ?? null, faults, praise: [], notes: [], made: null, task: "highway", delay: null, timingStars: null, openAtFreeze: false, hazard: null };
}

/* ------------------------------------------------------------------ the fog of war: drawing only */

/* A zone is a sector about the car: { bearing, half, range } in degrees clockwise from the heading (sim/checks.js CHECKS' own bearings) and metres. */
const zoneOf = (kind, half, range) => ({ kind, bearing: CHECKS[kind].bearing, half, range });
/* What each check lifts [invented, for Jay]: the rear-view mirror is straight behind, a side check is the side mirror's rear quarter and the shoulder check's blind spot (the spec's "the rear quarter and the blind spot"). */
export const LIFTS = {
  mirror: [zoneOf("mirror", 30, 160)],
  left: [zoneOf("mirror-left", 28, 130), zoneOf("shoulder-left", 50, 22)],
  right: [zoneOf("mirror-right", 28, 130), zoneOf("shoulder-right", 50, 22)],
};
const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
/* Is the point (x, y) in the zone, from a car at `at` ({ x, y, heading } degrees)? */
export function inZone(z, at, x, y) {
  const dx = x - at.x, dy = y - at.y, dist = Math.hypot(dx, dy);
  if (dist > z.range) return false;
  if (dist < 1e-6) return true;
  return Math.abs(norm((Math.atan2(dy, dx) * 180) / Math.PI - at.heading - z.bearing)) <= z.half;
}
/* The zones a check made at time `t0` lifts at time `t`: for LIFT_S. */
export const liftedAt = (checks, t) => checks.filter((c) => t - c.t >= 0 && t - c.t < LIFT_S).flatMap((c) => LIFTS[c.kind] ?? []);
/* The world polygon of a zone, for the haze to be cut away from. */
export function zonePolygon(z, at, n = 14) {
  const h = (at.heading * Math.PI) / 180, b0 = h + (z.bearing - z.half) * Math.PI / 180, span = (2 * z.half * Math.PI) / 180, pts = [{ x: at.x, y: at.y }];
  for (let i = 0; i <= n; i++) { const a = b0 + (span * i) / n; pts.push({ x: at.x + Math.cos(a) * z.range, y: at.y + Math.sin(a) * z.range }); }
  return pts;
}

export const newFog = () => ({ seen: new Map() });
/* WHAT THE PLAYER SEES OF THE TRAFFIC at time `t`: the drawn actors (poses { id, x, y, heading, player }) in the clear cone, or in a zone a check lifted; the player's own car always. A car seen in a check and
   now out of sight stays at the place it was seen as a ghost for GHOST_S, fading. Returns { shown, ghosts: [{ pose, alpha }] }. `fog` is the memory of what was seen (newFog). */
export function fogFilter(fog, hs, actors, at, t) {
  const live = liftedAt(hs.checks, t), shown = [], now = new Set();
  for (const a of actors) {
    if (a.player) { shown.push(a); continue; }
    const cone = inZone(CONE, at, a.x, a.y), lifted = !cone && live.some((z) => inZone(z, at, a.x, a.y));
    if (cone || lifted) {
      shown.push(a); now.add(a.id);
      fog.seen.set(a.id, { pose: a, t, via: cone ? "cone" : "check" });
    }
  }
  const ghosts = [];
  for (const [id, s] of fog.seen) {
    if (now.has(id)) continue;
    if (t - s.t >= GHOST_S || t < s.t) { fog.seen.delete(id); continue; }
    if (s.via === "check") ghosts.push({ id, pose: s.pose, alpha: 1 - (t - s.t) / GHOST_S });
  }
  return { shown, ghosts };
}
