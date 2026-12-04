/* =====================================================================
   THE CHOICE OF CAR IN ENDLESS (slice 25; Jay, 4 December 2026: "a good point earlier on rate of speed affecting how much traffic you pass. We should offer the player a few different options for vehicles in the
   endless scenario, emulating different levels of vehicles from a underpowered economy car all the way up to a car that will reach 200kmh or more."). Pure data and arithmetic, no React.

   WHAT A CAR IS: how it pulls and where it stops pulling. NOTHING ELSE: grip, brakes, steering and size are today's car's for all three [invented, for Jay].
   The sim takes it through two inputs the game sends each tick: `power` (the drive's share of T_MAX, the boost's own channel, src/game/boost.js) and `vmax` (sim/player.js, opt-in, slice 25).

   HOW IT PULLS, by power and not a constant force: the drive per unit mass is min(A0, P / v), a grip-limited launch A0 and then power over speed. The net acceleration at full throttle is that drive
   less the sim's own resistance(v) (sim/player.js: ROLL + DRAG v^2).
   THE TOP is where the drive meets the resistance: P / vtop = resistance(vtop), so P = vtop * resistance(vtop) [D: the sim's resistance at the top], and it is a top only if the power region is reached there, which needs
   A0 >= P / vtop = resistance(vtop) (the cap on the drive must not already be under what the road takes).
   THE 0-100 is then A0's: it falls as A0 rises, so A0 is SOLVED numerically (bisection on a fine Euler integration of dv/dt = drive - resistance) for the stated time, and where the stated time is slower than the slowest A0 that
   still reaches the top (A0 = resistance(vtop)) it is not reachable and A0 is that floor. THAT IS ALL FIVE CARS [M, tools/verify-endless.mjs section 8]: the sim's drag (DRAG 0.0025) is about nine times a real car's [D: a real
   car's drag per unit mass is about 0.0003 v^2, assuming Cd 0.3, 2.2 m^2 and 1500 kg], so a car that reaches 150, 190 or 250 here pulls harder than the stated times at every speed on the way. The honest 0-100 times are in `t100`,
   and the buttons show them, never the stated ones.
   ===================================================================== */
import { resistance, T_MAX } from "../sim/player.js";

const KMH = 3.6, V100 = 100 / KMH;
/* The five cars [invented, for Jay]: the stated 0-100 s and top km/h of his brief, and the paint (its own in both looks; the Sedan's is today's car's white). */
const SPEC = [
  { id: "economy", name: "Economy", stated: 14, topKmh: 150, colour: "#e8c547" },
  { id: "sedan", name: "Sedan", stated: 9, topKmh: 190, colour: "#f4f4f2" },
  { id: "tuner", name: "Tuner", stated: 6.5, topKmh: 230, colour: "#3a8fd6" },
  { id: "sports", name: "Sports", stated: 4.5, topKmh: 280, colour: "#d63a3a" },
  { id: "hyper", name: "Hyper", stated: 2.8, topKmh: 340, colour: "#8a3ad6" },
];

/* The drive per unit mass at speed v, m/s^2. */
export const driveAt = (A0, P, v) => Math.min(A0, P / Math.max(v, 1e-6));
/* Seconds from rest to 100 km/h at full throttle on the flat, by a fine Euler integration of the sim's own net acceleration [instrument: dt 0.005 s against the sim's 0.05 s]. */
export function t100Of(A0, P) {
  let v = 0, t = 0;
  while (v < V100 && t < 120) { v += (driveAt(A0, P, v) - resistance(v)) * 0.005; t += 0.005; }
  return t;
}
/* A0 and P for a top (m/s) and a stated 0-100 (s): P from the top, A0 by bisection on t100Of from the floor; `exact` is false where the stated time cannot be had. */
export function deriveCar(topMs, stated) {
  const P = topMs * resistance(topMs), floor = resistance(topMs);
  if (t100Of(floor, P) >= stated) {
    let lo = floor, hi = 100;
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (t100Of(mid, P) > stated) lo = mid; else hi = mid; }
    return { A0: (lo + hi) / 2, P, exact: true };
  }
  return { A0: floor, P, exact: false };
}

export const CARS = Object.fromEntries(SPEC.map((c) => {
  const top = c.topKmh / KMH, d = deriveCar(top, c.stated);
  return [c.id, Object.freeze({ ...c, top, A0: d.A0, P: d.P, exact: d.exact, t100: Math.round(t100Of(d.A0, d.P) * 10) / 10 })];
}));
export const CAR_IDS = SPEC.map((c) => c.id);
export const DEFAULT_CAR = "sedan";
export const LAST_CAR_KEY = "yourturn.endless.car";
/* A car's best distance, through src/storage.js: the Sedan keeps today's single best's own key [invented: the nearest to the car it was driven in]. */
export const bestKeyOf = (id) => (id === DEFAULT_CAR ? "yourturn.endless.best" : `yourturn.endless.best.${id}`);
/* What the game sends the sim each tick for this car at speed v. */
export const inputsOf = (car, v) => ({ power: driveAt(car.A0, car.P, v) / T_MAX, vmax: car.top });
/* The speed to hand the HUD's slider for v: its maintain band is drawn against T_MAX (iso/hud.js), so a car's speed is shown as the speed whose resistance is the same share of T_MAX as v's is of the car's top. */
export function hudSpeed(car, v) {
  const want = (T_MAX * resistance(v)) / resistance(car.top);
  let lo = 0, hi = 200;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (resistance(mid) < want) lo = mid; else hi = mid; }
  return lo;
}
