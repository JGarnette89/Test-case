/* =====================================================================
   ARRIVING AT THE TRAVEL CENTER (Jay, 30 December 2026: "your first arrival should feel like a big deal"): what the camera does while the car drives itself in (station.js pullIn), and while it stands at the pumps.
   THE FIRST TIME in a run it leaves the car: it climbs until the whole place is laid out ahead, with the name across it, comes down on the far side of the car to go along the show row with it, and drops in behind as it rolls under the lights.
   After that it stays behind the car, and a tap goes straight to the pumps. PARKED, it stands off the car and drifts; a finger turns it, and it can be sent to look at the rest of the place (lot.js SIGHTS).
   Pure: no React, no three. Every number [invented, for Jay].
   ===================================================================== */
import { YARD } from "./yard.js";
import { SIGHTS, PUMPS } from "./lot.js";

export const ARRIVE = Object.freeze({
  FROM: 270,                   // m along the side road where the camera first leaves the car, and from where a tap skips the rest
  TITLE: [396, 478],           // m between which the name is up: once the sign itself is behind
  EASE: 2.6,                   // 1/s: how fast the camera follows where it is sent
  DRIFT: 0.05,                 // rad/s it goes round what it looks at, parked, until a finger turns it
  TIP: 0.2,                    // the camera looks this share of its distance under what it is shown, so that stands over the page's words
  ASIDE: 0.4,                  // rad to the right it looks of what it is shown, parked, on a screen held sideways: the page stands there
  LOW: 0.8,                    // m over the ground it never goes under
});
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/* The shots, as [eye d, eye e, eye up, target d, target e, target up, how wide it sees (1 is the lens it has)] for a car `d` along and `e` across */
const chase = (d, e) => [d - 9, e, 3, d + 20, e, 0, 1];
const crane = (d, e) => [d - 44, e - 13, 27, d + 112, e + 37, 0, 1];
const beside = (d, e) => [d - 6.5, e - 8.5, 1.7, d + 7, e + 13, 3.4, 0.8];
const under = (d, e) => [d - 10.5, e - 0.6, 2.7, d + 16, e + 1.2, 1.2, 1];
const LEGS = [[ARRIVE.FROM, 345, chase, crane], [402, 455, crane, beside], [506, 556, beside, under]];
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
export function shotAt(d, e, first) {
  if (!first) return mix(chase(d, e), under(d, e), smooth((d - 500) / 60));
  let q = chase(d, e); for (const [a, b, , to] of LEGS) if (d > a) q = mix(q, to(d, e), smooth((d - a) / (b - a)));
  return q;
}
/* How high it may stand at (d, e): never in the canopy's roof, and under it for the car, which is. */
function clear(d, e, z, own) { const { FROM, STEP, COLS, UNDER, CANOPY: [a, b] } = PUMPS; if (d < FROM - 2 || d > FROM + STEP * COLS + 2 || e < a - 1.5 || e > b + 1.5) return z; const low = UNDER - 0.9; return own ? Math.min(z, low) : z < low ? z : z < UNDER + 0.7 ? low : Math.max(z, UNDER + 2.8); }
/* PARKED: the shot of sight `i`, turned `yaw` radians and raised `rise` m by the finger. */
const OWN = Object.freeze({ back: 11, up: 3.1, from: -2.62 });
/* Or a shot of its own, given as a sight is: { at, back, up, from } (stopplay.js). */
export function sightShot(i, yaw = 0, rise = 0) {
  const s = typeof i === "object" ? i : SIGHTS[i] ?? SIGHTS[0], [d, e, z] = s.at ?? [YARD.STOP + 1, YARD.IN + 0.6, 1.3], { back, up, from } = s.at ? s : OWN, a = from + (s.turn ? Math.max(-s.turn, Math.min(s.turn, yaw)) : yaw);
  const x = d + Math.cos(a) * back, y = e + Math.sin(a) * back; return [x, y, clear(x, y, Math.max(ARRIVE.LOW, z + up + rise), !s.at), d, e, z - back * ARRIVE.TIP, 1];
}
/* The camera's own state: where it is now, eased toward the shot. `dt` s. */
export const newArrival = () => ({ q: null, sight: 0, since: 0 });
export function arriveStep(A, shot, dt, snap = false) { A.q = !A.q || snap ? shot : mix(A.q, shot, 1 - Math.exp(-ARRIVE.EASE * dt)); return A.q; }
/* As the stage takes it (three/view.js applyLowView `eye`): in the world's own places. */
export function eyeOf(lot, q, upright, parked = false) {
  const w = parked && !upright ? ARRIVE.ASIDE : 0, D = q[3] - q[0], E = q[4] - q[1], a = lot.spot(q[0], q[1]), o = lot.spot(q[3], q[4]), b = w ? lot.spot(q[0] + D * Math.cos(w) - E * Math.sin(w), q[1] + D * Math.sin(w) + E * Math.cos(w)) : o, z = lot.spot(YARD.STOP, 0).z, on = (p, d) => (d > YARD.FROM - 40 ? z : p.z);
  return { x: a.x, y: a.y, z: on(a, q[0]) + q[2], tx: b.x, ty: b.y, ox: o.x, oy: o.y, tz: on(b, q[3]) + q[5], fov: (upright ? 74 : 54) * q[6] };
}
