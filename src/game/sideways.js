/* =====================================================================
   RELEASE STOPS THE SLIDE (slice 33; Jay, 9 December: "Release stops the slide"). In Endless the finger sets how fast the car moves SIDEWAYS, and letting go settles it into a lane (a stop from full slide takes vy / aSet, 0.83 s for every car, and a car that has to come back from rest takes more). The nose
   still turns to match. Pure: the game works out a WHEEL from a sideways speed it wants and sends that as `steer`; the sim still integrates the heading and still limits it by grip, so the physics is the sim's own.

   WHY: at speed full steer asks for the car's whole grip sideways (yawRateFor: grip / v), the heading built up stays when the thumb lets go, and only the lane assist (under 1 m/s^2) catches it, so a let-go two-lane move
   overshot by tens of metres at any speed (tools/lib/slice33-probe.mjs, 30 of 30 left the road).

   THE LAW. Finger held: vyWant = shaped steer x VY_MAX x (car grip / GRIP). Finger off: the nearest lane centre to where the car would stop at the settle deceleration, reached at
   sign(d) x min(VY_MAX', sqrt(2 aSet |d|), |d| / SETTLE_TAU). The COMMANDED sideways speed moves toward the wanted one at most aSet = 0.8 grip m/s^2 per second; its heading is asin(vyCmd / v) against the path,
   and the wheel is the yaw rate that reaches that heading in HEAD_TAU, plus the road's curvature feed-forward, over the yaw rate a full wheel gives, clamped to [-1, 1].
   THE SOFT WALL (amendment 1; Jay, 10 December: "Soft wall at the edge"): held toward the outermost lane, the wanted speed is capped at sqrt(2 aSet dEdge), so the car can always stop ON that lane's centre and holding the finger
   cannot take it off the road. Every distance here is taken from where the car WILL be once its heading loop has caught up (off + its own sideways speed x HEAD_TAU): the loop lags the command, and planned from `off` alone the
   car ran 0.45 m past the outermost centre and 0.5 m past a lane it was settling into (measured, see the check).
   Inside an intersection's box (2.8% of a swimmer's ticks, measured) the shaped steer goes as it did, and the controller resumes from the car's own sideways speed on leaving.
   ===================================================================== */
import { GRIP, yawRateFor } from "../sim/player.js";
import { poseAt } from "../sim/intersection.js";
import { normDeg } from "../sim/graph.js";
import { LANE } from "../map/format.js";
import { DT } from "../sim/crossing.js";

export const VY_MAX = 4.0;          // m/s of sideways speed at full drag for a car of the sim's GRIP: a one-lane change at full drag in about 1.1 s [invented, for Jay]
export const SETTLE_TAU = 0.3;      // s: the settle closes a gap d at d / SETTLE_TAU at most, so the last metre takes about this long [invented, for Jay]
export const A_SET = 0.8;           // of the car's grip: the most the commanded sideways speed changes per second, and the settle's deceleration. Under the tyres' limit with room for the loop's bends [invented, for Jay]
export const HEAD_TAU = 2 * DT;     // s: the commanded heading is reached in two ticks. One tick is a dead-beat step, three or more lags a 0.8 grip ramp; two leaves the loop gain at 0.5 per tick [chosen; line 3 of the check measures the nose]
export const HEAD_CLAMP = 0.5;      // the sine of the commanded heading never exceeds this: below about 10 m/s asin of vy / v must stay sane at the start [instrument]
export const DEAD = 0.05;           // the sim's ASSIST_DEAD: the shaped steer within it is a finger off

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/* The lanes of the road the car is on, as onPaved reads the same leg: centres at (i - mine) x LANE for i in 0 .. across - 1; null where there is no path (the world has no say). */
export function lanesHere(world, me) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route];
  if (!p) return null;
  const leg = L.legs[me.s > p.clearAt ? p.to : p.from], mine = leg?.pos ?? leg?.lane ?? 0, count = leg?.lanes ?? 1, across = leg?.across ?? count;
  return { p, lo: -mine * LANE, hi: (across - 1 - mine) * LANE, inBox: me.s >= p.stopAt && me.s <= p.clearAt };
}

/* The road's curvature under the car, radians per metre, positive bending right: player.js curvatureOf outside a box (the headings 2 m either side of the car). */
export function kappaAt(p, s) {
  let s0 = Math.max(0, s - 2), s1 = Math.min(p.length, s + 2);
  if (s < p.stopAt) s1 = Math.min(s1, p.stopAt - 0.01);
  if (s > p.clearAt) s0 = Math.max(s0, p.clearAt + 0.01);
  if (s1 - s0 < 0.5) return 0;
  return (normDeg(poseAt(p, s1).rot - poseAt(p, s0).rot) * Math.PI) / 180 / (s1 - s0);
}

/* The sideways speed wanted: held, the finger's; off, the settle's. `vy` is the commanded sideways speed now, `vyNow` the car's own. */
export function vyWantOf(car, shaped, offNow, vy, lanes, vyNow = 0) {
  const off = offNow + vyNow * HEAD_TAU;   // the position the car will have when its heading loop has caught up: the loop lags the command, so a car at sideways speed vyNow still travels vyNow x HEAD_TAU after the command has gone to nothing [D: y' = c, v' = (c - v) / tau gives the integral of v as the integral of c plus tau v0]
  const vmax = VY_MAX * (car.grip / GRIP), aSet = A_SET * car.grip;
  if (Math.abs(shaped) > DEAD) {
    /* THE SOFT WALL (amendment 1; Jay, 10 December: "Soft wall at the edge"): toward the outermost lane's centre the held finger's speed is capped so the car can always stop ON that centre (sqrt(2 aSet dEdge)), so holding the
       finger cannot take the car off the road. Past the centre (dEdge < 0: only by arriving from outside the law, such as leaving a box) a finger asking outward wants the settle's speed back toward it, never further out. */
    const want = shaped * vmax, dir = Math.sign(want), dEdge = dir > 0 ? lanes.hi - off : off - lanes.lo;
    if (dEdge < 0) return -dir * Math.min(vmax, Math.sqrt(2 * aSet * -dEdge), -dEdge / SETTLE_TAU);
    return dir * Math.min(Math.abs(want), Math.sqrt(2 * aSet * dEdge));
  }
  const stop = off + (vy * Math.abs(vy)) / (2 * aSet);
  const i = clamp(Math.round((stop - lanes.lo) / LANE), 0, Math.round((lanes.hi - lanes.lo) / LANE));
  const d = lanes.lo + i * LANE - off;
  return Math.sign(d) * Math.min(vmax, Math.sqrt(2 * aSet * Math.abs(d)), Math.abs(d) / SETTLE_TAU);
}

/* One tick of the controller: the wheel to send and the commanded sideways speed to keep. Outside the law's reach (no path, a standstill, inside a box) the shaped steer goes through as it did and the commanded
   speed is the car's own. */
export function sidewaysTick(es, shaped) {
  const me = es.me, car = es.carDef, v = me.v ?? 0, lanes = lanesHere(es.world, me), own = v * Math.sin(me.psi ?? 0);
  if (!lanes || lanes.inBox || v < 1) return { steer: shaped, vy: own };
  const prev = es.vyCmd ?? own;
  const want = vyWantOf(car, shaped, me.off ?? 0, prev, lanes, own), da = A_SET * car.grip * DT;
  const lim = HEAD_CLAMP * v, vy = clamp(prev + clamp(want - prev, -da, da), -lim, lim);
  const psiCmd = Math.asin(vy / v), full = yawRateFor(1, v, car.grip);
  const rate = kappaAt(lanes.p, me.s) * v * Math.cos(me.psi ?? 0) + (psiCmd - (me.psi ?? 0)) / HEAD_TAU;
  return { steer: full > 0 ? clamp(rate / full, -1, 1) : 0, vy };
}
