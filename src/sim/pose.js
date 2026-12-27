/* =====================================================================
   WHERE THE PLAYER'S CAR IS, IN THE WORLD -- THE ONE PLACE THAT SAYS SO
   (DECISIONS 10.66, 10.67).

   The player's car is kept as a distance along its route, an offset from
   its line and a heading relative to it. Two things turned that into a
   pose: `driverPose` (drive.js), and the traffic's `poseOf` (crossing.js),
   which has no player's case -- it built the offset from the weave, the
   lane change, the bay and the pass, none of which the player has, so it
   put the player on their route's centreline pointing along it, wrong by
   exactly `off`. encounters.js, shaping.js, placement.js and what a truck
   hides all read that one. Both read this now.

   Imports only the graph, so the traffic can read it without reaching
   for the player's own modules.
   ===================================================================== */
import { poseOnGraph } from "./graph.js";

/* { x, y, z, heading }: the path's pose at their distance along, moved
   across by their line, turned by their heading against the road's. */
export function playerPoseOn(course, me) {
  /* ON NO LANE (drive.js, DECISIONS 10.67): the car's pose is kept in the world itself, and
     its route says only where the traffic last had it. */
  /* A WRECK (sim/wreck.js, Endless after its crash only): the slide's own pose. */
  if (me.slide) return { x: me.slide.x, y: me.slide.y, z: me.slide.z ?? 0, heading: me.slide.rot };
  if (me.noLane && me.at) return { x: me.at.x, y: me.at.y, z: me.at.z ?? 0, heading: me.at.heading };
  /* `slip` (Endless's own car only, game/drivetrain.js): how far the body is turned past the way it travels, its tail out; `psi` stays the way it travels. Absent, as before. */
  const p = poseOnGraph(course, me.k ?? 0, me.route, Math.min(me.s, course.at[me.k ?? 0].layout.paths[me.route].length));
  const h = (p.rot * Math.PI) / 180, off = me.off ?? 0;
  return { x: p.x - Math.sin(h) * off, y: p.y + Math.cos(h) * off, z: p.z ?? 0, heading: p.rot + (((me.psi ?? 0) + (me.slip ?? 0)) * 180) / Math.PI };
}

/* THE PLAYER, CARRIED `carry` SECONDS PAST THE TICK, THE WAY THE TICK MOVES IT (player.js stepPlayerOn: psi += psiDot dt, s += v cos(psi) dt, off += v sin(psi) dt). The screen draws between ticks; it carried only `s`, so `off` and `psi`
   were held still for 50 ms and then stepped, twenty times a second, on the car in the middle of the screen (up to 208 mm sideways and 0.8 degrees of heading a tick in a steered weave at 80 km/h; tools/measure/player-carry.mjs, 13 November,
   DECISIONS 10.70). ONE IMPLEMENTATION: the same arithmetic as the tick, for a part of a tick, used by the picture and the camera that follows it. On no lane the pose is kept in the world (`at`) and is not carried, as before. */
export function carriedPlayer(me, carry) {
  if (me.slide) return carry ? { ...me, slide: { ...me.slide, x: me.slide.x + me.slide.vx * carry, y: me.slide.y + me.slide.vy * carry, rot: me.slide.rot + me.slide.w * carry } } : me;   // a wreck (sim/wreck.js)
  if (!carry || me.noLane) return me;
  const psi = me.psi + (me.psiDot ?? 0) * carry;
  return { ...me, ...(me.slipDot ? { slip: me.slip + me.slipDot * carry } : {}), psi, s: me.s + me.v * Math.cos(psi) * carry, off: me.off + me.v * Math.sin(psi) * carry };
}
