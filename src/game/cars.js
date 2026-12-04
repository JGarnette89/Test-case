/* =====================================================================
   THE CHOICE OF CAR IN ENDLESS (slice 25; Jay, 4 December 2026: "a good point earlier on rate of speed affecting how much traffic you pass. We should offer the player a few different options for vehicles in the
   endless scenario, emulating different levels of vehicles from a underpowered economy car all the way up to a car that will reach 200kmh or more."). Pure data and arithmetic, no React.

   WHAT A CAR IS: how it pulls and where it stops pulling. NOTHING ELSE: grip, brakes, steering and size are today's car's for all five [invented, for Jay]. Handling differences are the next slice.
   The sim takes it through three opt-in inputs the game sends each tick: `power` (the drive's share of T_MAX, the boost's own channel, src/game/boost.js), `vmax` and `drag` (sim/player.js, slice 25).

   HOW IT PULLS, by power and not a constant force: the drive per unit mass is min(A0, P / v), a grip-limited launch A0 and then power over speed. The net acceleration at full throttle is that drive
   less the car's resistance(v) = ROLL + drag v^2 (sim/player.js).
   THE SIM'S OWN DRAG (0.0025) IS ABOUT NINE TIMES A REAL CAR'S, which made the stated 0-100 times unreachable (a top needs A0 >= resistance(top), a launch faster than stated [M, the first build: 7.7 s for the Economy
   car's stated 14]). So each car has its own `drag` of real-car order [D: 0.5 x 1.2 kg/m^3 x CdA / mass, 0.0002 to 0.0004 per metre with CdA 0.6 to 0.9 m^2 and 1100 to 1800 kg; the values are invented for Jay, a bigger
   drag for the humbler car] and the other two numbers are DERIVED from it:
   THE TOP is where the drive meets the resistance: P / vtop = resistance(vtop), so P = vtop x resistance(vtop) [D].
   THE 0-100 is then A0's: it falls as A0 rises, so A0 is SOLVED by bisection on a fine Euler integration of dv/dt = drive - resistance for the stated time (A0 never under resistance(vtop), or the top is not reached).
   ===================================================================== */
import { resistance, T_MAX } from "../sim/player.js";

const KMH = 3.6, V100 = 100 / KMH;
/* The five cars [invented, for Jay]: the stated 0-100 s and top km/h, the drag, and the paint (its own in both looks; the Sedan's is today's car's white). */
const SPEC = [
  { id: "economy", name: "Economy", stated: 14, topKmh: 150, drag: 0.0004, colour: "#e8c547" },
  { id: "sedan", name: "Sedan", stated: 9, topKmh: 190, drag: 0.00035, colour: "#f4f4f2" },
  { id: "tuner", name: "Tuner", stated: 6.5, topKmh: 230, drag: 0.0003, colour: "#3a8fd6" },
  { id: "sports", name: "Sports", stated: 4.5, topKmh: 280, drag: 0.00025, colour: "#d63a3a" },
  { id: "hyper", name: "Hyper", stated: 2.8, topKmh: 340, drag: 0.0002, colour: "#8a3ad6" },
];

/* The drive per unit mass at speed v, m/s^2. */
export const driveAt = (A0, P, v) => Math.min(A0, P / Math.max(v, 1e-6));
/* Seconds from rest to 100 km/h at full throttle on the flat, by a fine Euler integration of the net acceleration [instrument: dt 0.005 s against the sim's 0.05 s]. */
export function t100Of(A0, P, drag) {
  let v = 0, t = 0;
  while (v < V100 && t < 200) { v += (driveAt(A0, P, v) - resistance(v, 0, drag)) * 0.005; t += 0.005; }
  return t;
}
/* A0 and P for a top (m/s), a stated 0-100 (s) and a drag: P from the top, A0 by bisection from the floor; `exact` is false where the stated time is slower than the floor can give. */
export function deriveCar(topMs, stated, drag) {
  const P = topMs * resistance(topMs, 0, drag), floor = resistance(topMs, 0, drag);
  if (t100Of(floor, P, drag) < stated) return { A0: floor, P, exact: false };
  let lo = floor, hi = 200;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (t100Of(mid, P, drag) > stated) lo = mid; else hi = mid; }
  return { A0: (lo + hi) / 2, P, exact: true };
}

export const CARS = Object.fromEntries(SPEC.map((c) => {
  const top = c.topKmh / KMH, d = deriveCar(top, c.stated, c.drag);
  return [c.id, Object.freeze({ ...c, top, A0: d.A0, P: d.P, exact: d.exact, t100: Math.round(t100Of(d.A0, d.P, c.drag) * 10) / 10 })];
}));
export const CAR_IDS = SPEC.map((c) => c.id);
export const DEFAULT_CAR = "sedan";
export const LAST_CAR_KEY = "yourturn.endless.car";
/* A car's best distance, through src/storage.js: the Sedan keeps today's single best's own key [invented: the nearest to the car it was driven in]. */
export const bestKeyOf = (id) => (id === DEFAULT_CAR ? "yourturn.endless.best" : `yourturn.endless.best.${id}`);
/* What the game sends the sim each tick for this car at speed v. */
export const inputsOf = (car, v) => ({ power: driveAt(car.A0, car.P, v) / T_MAX, vmax: car.top, drag: car.drag });
/* The speed to hand the HUD's slider for v: its maintain band is drawn with the old car's drag (iso/hud.js), so a car's speed is shown as the speed whose OLD resistance equals the car's at v. */
export function hudSpeed(car, v) {
  const want = resistance(v, 0, car.drag);
  let lo = 0, hi = 200;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (resistance(mid) < want) lo = mid; else hi = mid; }
  return lo;
}
