/* =====================================================================
   THE WAITING POINT IN THE BOX (slice 11; Jay, 26 November: "A left turn on a plain green light (no arrow) freezes IN THE INTERSECTION: the car
   pulls in and waits where a good driver waits"). ONE IMPLEMENTATION, read by the autopilot (where it stops) and by the round (where it freezes).

   WHERE THE SIM'S OWN DRIVER WAITS IN THE BOX is crossing.js whatStops, "SOMEBODY ALREADY ACROSS MY PATH IS IN FRONT OF ME": a car past its line
   that meets another that is already into the region where the two paths overlap treats `hit.a` -- how far along ITS OWN path the two footprints
   first touch -- as a stopped car, and stops `hit.a - me.s - 1` short of it: ONE METRE SHORT of the first touch, on the car's centre. That is the
   point, derived from the geometry the sim built (conflictOf), and the metre is the sim's own. The sim's driver at a signal waits at its LINE and not
   here (crossing.js `waitAt`: nose at the line); it reaches this point only when it has already gone. So the game takes the sim's in-box point
   and puts the player's car at rest on it: a departure from the spec's "the point where the sim's own left-turner waits for a gap", recorded in the report.

   `oncoming` is every path of the route's own kind of oncoming traffic, by the sim's own question (crossing.js leftYields: a left yields to the
   oncoming that is not itself turning left); the point is short of the NEAREST of their first touches.
   ===================================================================== */
import { firstOncomingTouch, openTo, atNode, blockedBy, conflictOf, AT_REST } from "../sim/crossing.js";
import { lenOf, stoppingRoom } from "../sim/traffic.js";
import { movementLight, arrowAt, lightAt } from "../sim/signal.js";

/* crossing.js's `hit.a - me.s - 1`. [the sim's own] */
export const BOX_BACK = 1;

/* The player's route for `task` from the leg `from`, in `layout`. */
export const taskRoute = (layout, from, task) => layout.routesFrom(from).find((r) => layout.paths[r].intent === task) ?? null;

/* { s, meets }: the centre `s` the car comes to rest at, and `meets`, the centre at which its footprint first touches an oncoming path -- or null when
   the route has no oncoming conflict (a straight, a right). */
export function boxPointOf(layout, routeId) {
  const meets = firstOncomingTouch(layout, routeId);
  return meets == null ? null : { s: meets - BOX_BACK, meets };
}

/* THE PLAYER PUT BACK AT ITS LINE, at rest and not waiting (slice 11b): what the sim's gap question for a left-turner (crossing.js hasGap, through blockedBy and
   openTo) is asked of. A car past its line is committed to the sim (blockedBy: "they finish, you wait"), so asked of the car in the box the question reads only
   the cars already across and never the approaching oncoming; the decision of a left on a green is that gap, asked of the same driver at its line. One
   implementation: round.js (the openings, the GO, the timing) and stage.js (the car that makes it a wait is shown) read it. */
export const lineTwin = (me, world) => { const p = world.course.at[me.k ?? 0].layout.paths[me.route]; return { ...me, s: p.stopAt - lenOf(me) / 2, v: 0, going: false, waitingLeft: false, accepted: false, stoppedAt: me.stoppedAt ?? world.t }; };

/* THE LIGHT THE PLAYER'S OWN MOVEMENT IS UNDER, now (slice 11): "red", "amber", "green", or null where the intersection has no signal. The call the sim's drivers obey (signal.js
   movementLight, which crossing.js controlOf reads), asked for the player's own path with the world's own lights: the HUD draws exactly this (Game.jsx) and the round's own
   conditions read it. ONE implementation (round.js re-exports it; moved here in the slice 11 review so the box's question and the light are read in one place). */
export function playerLight(rs, me = rs.me, world = rs.world) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths[me.route];
  if (!L?.signal || !p) return null;
  return movementLight(L.signal, L.legs[p.from]?.base, p.intent, world.t, world.lights?.[me.k ?? 0]?.live ?? null);
}

/* DOES THIS CAR HOLD THE PLAYER WAITING IN THE BOX (slice 11 review). The ONE reading, per car, of "the way is open for the car in the box":
   - on a GREEN for the player's movement it is the sim's gap question asked of the same driver at its line (lineTwin: the car in the box is committed to the sim and
     blockedBy of it reads only the cars already across);
   - once the light has LEFT green the car is finishing a turn it began on the green (Jay: it finishes once it is safe), and the question is its own: blockedBy asked of
     every car with the player as it stands -- a car past its line or going holds it;
   - on an AMBER, also an oncoming car still to enter that the sim says WILL come through (crossing.js amberGo: committed on the amber, or too close to stop
     comfortably short of its line, the dilemma zone the amber is derived from): the oncoming does not yield to a waiting left (drive.js waitingLeft), so such a car is
     a car the player must let go by. On a red nobody still to enter comes through: the light holds them (crossing.js controlUnder). */
export function holdsBox(me, world, a, light) {
  const L = world.course.at[me.k ?? 0].layout, live = world.lights?.[me.k ?? 0]?.live ?? null, t = world.t ?? 0;
  if (light === "green") return blockedBy({ ...lineTwin(me, world), caution: 1 }, a, L, 1, t, live);
  if (blockedBy({ ...me, caution: 1 }, a, L, 1, t, live)) return true;
  if (light === "amber" && a.route != null && !a.going && conflictOf(L, me.route, a.route)) {
    const q = L.paths[a.route], toLine = q.stopAt - lenOf(a) / 2 - a.s;
    if (a.s < q.stopAt && (a.v ?? 0) > AT_REST && (a.amberGo || stoppingRoom(a.v ?? 0, a.brake ?? 2.7) > toLine)) return true;
  }
  return false;
}
/* IS THE WAY OPEN FOR THE CAR WAITING IN THE BOX: read by round.js (the openings, the GO, the timing), by impededBy (the fault) and by stage.js (the car that holds it is shown). */
export function wayOpenInBox(me, world) {
  const light = playerLight(null, me, world);
  if (light === "green") return openTo({ ...lineTwin(me, world), caution: 1 }, world, 1);
  return !atNode(world, world.actors, me.k ?? 0).some((a) => a.id !== me.id && holdsBox(me, world, a, light));
}

/* THE PLAYER'S ARROW, now (slice 12): the arrow signal.js `movementLight` reads FIRST for a left (arrowAt, which movementLight returns while it is lit), for the player's
   own approach. null where the approach has an arrow that is not lit; undefined where it has none (the map's other approaches, and every map of slices 1-11): the HUD draws an
   arrow lens only where one exists. "green" or "amber" while lit. */
export function playerArrow(rs, me = rs.me, world = rs.world) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths[me.route];
  if (!L?.signal || !p || p.intent !== "left") return undefined;
  const base = L.legs[p.from]?.base;
  if (!L.signal.arrows?.[base]) return undefined;
  return arrowAt(L.signal, base, world.t, world.lights?.[me.k ?? 0]?.live ?? null);
}
/* THE BALL, now: the light the player's movement would have with no arrow (signal.js lightAt, the second term of movementLight). The HUD's three lenses draw this where the
   approach has an arrow, so a lit arrow does not light the ball's green. */
export function playerBall(rs, me = rs.me, world = rs.world) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths[me.route];
  if (!L?.signal || !p) return null;
  return lightAt(L.signal, L.legs[p.from]?.base, world.t, world.lights?.[me.k ?? 0]?.live ?? null);
}
