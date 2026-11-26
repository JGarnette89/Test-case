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
import { conflictOf, leftYields } from "../sim/crossing.js";

/* crossing.js's `hit.a - me.s - 1`. [the sim's own] */
export const BOX_BACK = 1;

/* The player's route for `task` from the leg `from`, in `layout`. */
export const taskRoute = (layout, from, task) => layout.routesFrom(from).find((r) => layout.paths[r].intent === task) ?? null;

/* { s, meets }: the centre `s` the car comes to rest at, and `meets`, the centre at which its footprint first touches an oncoming path -- or null when
   the route has no oncoming conflict (a straight, a right). */
export function boxPointOf(layout, routeId) {
  const mine = layout.paths[routeId];
  if (!mine) return null;
  let meets = Infinity;
  for (const [id, q] of Object.entries(layout.paths)) {
    if (id === routeId || q.from === mine.from || leftYields(mine, q, layout) !== true) continue;
    const hit = conflictOf(layout, routeId, id);
    if (hit && hit.a < meets) meets = hit.a;
  }
  return meets < Infinity ? { s: meets - BOX_BACK, meets } : null;
}
