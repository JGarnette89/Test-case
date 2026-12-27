/* A CAR A MOMENT LATER (the two-phone proof). A message is old by the time it is read, so both ends carry what it says forward to now, the same way: the traffic along its lane at the speed it was changing, a person's car the way
   the picture carries one's own between ticks (sim/pose.js carriedPlayer), and either on to the next road where its path ends. */
import { carriedPlayer } from "../sim/pose.js";
import { nextFor } from "../sim/course.js";
import { routeForSignal } from "../sim/drive.js";

export const EASE_A = 0.4;      // s a car is taken to go on speeding up or slowing as it was; its speed holds after that [invented]
export const TURN_FOR = 0.25;   // s a person's car is taken to go on turning; past that it runs along its lane, so a connection that drops leaves the car on the road and not in the ditch [invented]

/* Past the end of its path: on to the road that joins it, in the same lane. Which way it goes at the far end is not asked, only where it is now. */
export function onward(course, a) {
  const len = course.at[a.k ?? 0].layout.paths[a.route].length;
  if (!(a.s > len)) return a;
  const on = nextFor(course, a.k ?? 0, a.route, (k, side) => routeForSignal(course.at[k].layout, side, a.signal ?? null));
  return on?.route ? { ...a, k: on.k, route: on.route, s: a.s - len } : { ...a, s: len };
}
export function carryCar(course, a, dt) {
  if (!(dt > 0) || !(a.v > 0)) return a;
  const acc = a.a ?? 0, t1 = Math.min(dt, EASE_A, acc < 0 ? a.v / -acc : Infinity), v = Math.max(0, a.v + acc * t1);
  return onward(course, { ...a, v, s: a.s + a.v * t1 + (acc * t1 * t1) / 2 + v * (dt - t1) });
}
export function carryPerson(course, m, dt) {
  if (m.slide || !(dt > 0)) return m;
  const t1 = Math.min(dt, TURN_FOR), a = carriedPlayer(m, t1), rest = dt - t1;
  return onward(course, rest > 0 ? { ...a, psi: 0, slip: 0, psiDot: 0, slipDot: 0, s: a.s + a.v * rest } : a);
}
