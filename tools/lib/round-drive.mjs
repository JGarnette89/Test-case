/* =====================================================================
   DRIVING A ROUND FOR CHECKS (verify-rounds, measure/round-seeds): build
   the decision point (round.js toDecision), then let a POLICY decide, tick
   by tick, whether to hold or to go -- through press, release and
   roundTick, the same calls the screen makes.

   A policy is `policy(rs) -> "hold" | "go"`, called on the frozen frame
   and then once per tick while waiting. SLICE 7: a GO is the thumb's target
   speed (round.js setTarget), the full limit for oracle, eager and late and
   `target` of the policy's own for `creep` (a third of it). THE POLICIES READ THE OPENINGS
   THEMSELVES, tick by tick, with crossing.js openTo: never the round's own
   record (rs.openings), which would compare the code with itself. An
   opening here is a stretch of ticks the way is open, at least
   REACTION_FLOOR long (its own statement of the rule; the one it checks).

   Policies carry state (the tracker), so make a fresh one per run.
   ===================================================================== */
import { toDecision, press, setTarget, roundTick, verdictOf, release, signalTap, openFor, TIME_CAP, LIMIT } from "../../src/game/round.js";
import { SIGNAL_LEAD } from "../../src/sim/events.js";
import { openTo, DT, atNode, blockedBy, conflictOf, AT_REST } from "../../src/sim/crossing.js";
import { stoppingRoom } from "../../src/sim/traffic.js";
import { movementLight } from "../../src/sim/signal.js";
import { REACTION_FLOOR } from "../../src/core/perception.js";

const EPS = 1e-6;
const CAR_LEN = 4.5;   // CAR.length, crossing.js [the sim's own: the line is the bumper, the centre is half a car back]

export function openOf(rs) {
  /* A BOX ROUND (slices 11b, 11 review), the check's own statement of the question: on the player's GREEN the sim's gap question asked of the player put back at its line, at rest
     (a car in the box is committed to the sim and openTo of it never reads the approaching oncoming); once the light has left green, no car at the node holds the player as it stands
     (blockedBy), and on an amber none still to enter that is committed or too close to stop comfortably short. */
  const w = rs.world, t = w.t;
  let open;
  /* A MERGE ROUND (slice 14b): the opening is the sim's own gap test for a joining driver, which only the game's merge.js asks (mergePlan + gapFor); there is no second statement of it
     here (the addendum: "never a second gap rule"). The check's independence for a merge is the sabotage, and the constructed cases, not a restatement. */
  if (rs.def?.accel) open = openFor(rs.def, rs.me, rs.world);
  else if (rs.def?.waitIn === "box") {
    const k = rs.me.k ?? 0, L = w.course.at[k].layout, p = L.paths[rs.me.route], live = w.lights?.[k]?.live ?? null;
    const light = movementLight(L.signal, L.legs[p.from].base, p.intent, t, live);
    if (light === "green") open = openTo({ ...rs.me, s: p.stopAt - CAR_LEN / 2, v: 0, going: false, waitingLeft: false, accepted: false, stoppedAt: rs.me.stoppedAt ?? t, caution: 1 }, w, 1);
    else open = !atNode(w, w.actors, k).some((a) => {
      if (a.id === rs.me.id) return false;
      if (blockedBy({ ...rs.me, caution: 1 }, a, L, 1, t, live)) return true;
      const q = a.route != null && L.paths[a.route];
      return light === "amber" && !!q && !a.going && !!conflictOf(L, rs.me.route, a.route) && a.s < q.stopAt && a.v > AT_REST && (!!a.amberGo || stoppingRoom(a.v, a.brake ?? 2.7) > q.stopAt - CAR_LEN / 2 - a.s);
    });
  } else open = openTo({ ...rs.me, caution: 1 }, w, 1);
  return open;
}

/* THE CHECK'S OWN READING OF THE ROAD: call `see(rs)` once per decision tick. `stretch` is the current open stretch { from } or null;
   `first` is the first stretch that has run REACTION_FLOOR (an opening); `history` holds every stretch, closed ones with `to`. */
export function tracker() {
  const T = { stretches: [], stretch: null, first: null, seen: 0, freezeOpen: null };
  T.see = (rs) => {
    const t = rs.world.t, open = openOf(rs);
    if (T.freezeOpen == null) T.freezeOpen = open;
    if (open && !T.stretch) { T.stretch = { from: t, to: null }; T.stretches.push(T.stretch); }
    else if (!open && T.stretch) { T.stretch.to = t; T.stretch = null; }
    if (!T.first) T.first = T.stretches.find((s) => (s.to ?? t) - s.from >= REACTION_FLOOR - EPS) ?? null;
    T.seen++;
    return T;
  };
  return T;
}

/* THE POLICIES. Each returns { policy, T } so a check can read what the policy saw. */
/* oracle: hold until the first opening has run REACTION_FLOOR, then go. */
export function oracle() {
  const T = tracker();
  return { T, policy: (rs) => { T.see(rs); return T.first ? "go" : "hold"; } };
}
/* eager: go at once. */
export function eager() {
  const T = tracker();
  return { T, policy: (rs) => { T.see(rs); return "go"; } };
}
/* late(x): go at the first opening (one that has run REACTION_FLOOR) plus x seconds. `T.goneIn` records whether, at that moment, the
   stretch of the first opening was still open (the GO is inside it) -- a check skips and counts the runs where it was not. */
export function late(x) {
  const T = tracker();
  return { T, policy: (rs) => {
    T.see(rs);
    if (T.first && rs.world.t - T.first.from >= x - EPS) { T.goneIn = T.stretch === T.first; T.goAt = rs.world.t; return "go"; }
    return "hold";
  } };
}

/* offset(x): go at a FIXED offset after the freeze, whatever the road is doing (slice 13: a GO at a fixed early moment, the clean-thread and reaction samples). `T.goOpen` records
   whether the way was open at that moment by the check's own reading (openOf), `T.goAt` when. */
export function offset(x) {
  const T = tracker();
  return { T, policy: (rs) => {
    T.see(rs);
    if (rs.world.t - rs.decision.decideAt >= x - EPS) { T.goOpen = openOf(rs); T.goAt = rs.world.t; return "go"; }
    return "hold";
  } };
}

/* creep: hold until the first opening has run REACTION_FLOOR (as the oracle does), then go at a THIRD of the limit. */
export const CREEP_OF = 1 / 3;
export function creep() {
  const o = oracle();
  return { ...o, target: LIMIT * CREEP_OF };
}

/* Drive a round to its end. Returns { rs, verdict, ticks, T } or null when the seed has no decision point. */
export function driveDecision(type, seed, cars, make, { maxTicks = Math.round((TIME_CAP + 20) / DT), onTick = null, from = null } = {}) {
  if (type.accel) return driveMerge(type, seed, cars, make, { maxTicks, onTick, from });   // slice 14b: the merge's three controls
  let rs = toDecision(type, seed, cars);
  if (!rs) return null;
  const { policy, T, target = LIMIT } = make();
  const start = rs;
  let ticks = 0;
  while (!rs.end && ticks < maxTicks) {
    if (rs.phase !== "gone") {
      if (policy(rs) === "go") rs = setTarget(rs, target);
      else if (rs.phase === "frozen") rs = press(rs);
    }
    const before = rs;
    rs = roundTick(rs);
    ticks++;
    if (onTick) onTick(before, rs);
  }
  return { rs, verdict: verdictOf(rs), ticks, T, start };
}

/* =====================================================================
   THE MERGE ROUND'S POLICIES (slice 14b). The controls are three: the thumb's speed (setTarget: never a GO on this type), SIGNAL (signalTap) and MERGE (release). A merge policy is
   { policy(rs) -> "hold" | "go", T, signalAfter, speed }: `signalAfter` the seconds from the freeze at which the indicator is tapped (null: never), `speed` the thumb's target (null: held at
   the freeze's own). The oracle reads the openings itself, tick by tick, as the line policies do (openOf above), and the signal's age from the sim's own world.signalOn.
   ===================================================================== */
const signalAge = (rs) => { const on = rs.world.signalOn; return on && on.dir === "left" ? rs.world.t - on.since : null; };
/* mergeOracle: signal at the freeze, thumb to the limit, MERGE at the first opening (one that has run REACTION_FLOOR) once the indicator has been on SIGNAL_LEAD. */
export function mergeOracle() {
  const T = tracker();
  return { T, signalAfter: 0, speed: LIMIT, policy: (rs) => { T.see(rs); const age = signalAge(rs); return T.first && T.stretch && age != null && age >= SIGNAL_LEAD - EPS ? "go" : "hold"; } };
}
/* mergeEager: the thumb to the limit and MERGE at once, with no signal. */
export function mergeEager() {
  const T = tracker();
  return { T, signalAfter: null, speed: LIMIT, policy: (rs) => { T.see(rs); return "go"; } };
}
/* mergeAfter(x, { signal }): MERGE at a fixed offset x from the freeze whatever the road is doing, the indicator tapped `signal` s from the freeze (null: never). `T.goOpen` as offset(). */
export function mergeAfter(x, { signal = 0, speed = LIMIT } = {}) {
  const T = tracker();
  return { T, signalAfter: signal, speed, policy: (rs) => {
    T.see(rs);
    if (rs.world.t - rs.decision.decideAt >= x - EPS) { T.goOpen = openOf(rs); T.goAt = rs.world.t; return "go"; }
    return "hold";
  } };
}
/* mergeNever: the indicator on, the thumb to the limit, and MERGE never tapped: the lane ends under the car. */
export function mergeNever(speed = LIMIT) {
  const T = tracker();
  return { T, signalAfter: 0, speed, policy: (rs) => { T.see(rs); return "hold"; } };
}

/* Drive a MERGE round to its end: the same loop as driveDecision with the merge's three controls. Returns { rs, verdict, ticks, T, start } or null with no decision point. */
export function driveMerge(type, seed, cars, make, { maxTicks = Math.round((TIME_CAP + 20) / DT), onTick = null, from = null } = {}) {
  let rs = from ?? toDecision(type, seed, cars);   // `from`: a frozen round the check has altered (a constructed case)
  if (!rs) return null;
  const m = make(), { policy, T } = m, start = rs;
  let ticks = 0, aimed = false;
  while (!rs.end && ticks < maxTicks) {
    if (rs.phase !== "gone") {
      /* The thumb and the indicator are the player's before the move: set once, then the policy decides MERGE. */
      if (m.signalAfter != null && !rs.decision.blinker && rs.world.t - rs.decision.decideAt >= m.signalAfter - EPS) rs = signalTap(rs);
      if (m.speed != null && !aimed) { rs = setTarget(rs, m.speed); aimed = true; }
      if (policy(rs) === "go") rs = release(rs);
      else if (rs.phase === "frozen") rs = press(rs);
    }
    const before = rs;
    rs = roundTick(rs);
    ticks++;
    if (onTick) onTick(before, rs);
  }
  return { rs, verdict: verdictOf(rs), ticks, T, start };
}

/* The task's turn, for a precondition: the routes out of the start leg of a fresh frozen round, as intents. */
export function routesOfTask(rs) {
  const k = rs.targetK, layout = rs.world.course.at[k].layout, from = layout.paths[rs.me.route].from;
  return layout.routesFrom(from).map((r) => layout.paths[r].intent);
}
