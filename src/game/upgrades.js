/* =====================================================================
   THE UPGRADES (Jay, 17 December: "I'd also like to see the vehicle the player chooses expand and show stats before the game itself starts. This could be where the user spends
   points/currency to upgrade their car at the current tier and can see the change in appearance clearly"; he approved the showcase plan the same day with "Build it").
   Pure data and arithmetic, no React, so the checks run it (tools/verify-upgrades.mjs).

   THE SLOTS are the three categories of Jay's 6 December ruling (SCOPE-endless-vehicles.md): ENGINE (top speed and 0-100), BRAKES and HANDLING (grip). LEVELS per slot: 3 [invented, for Jay,
   7 December's planner: "three levels per slot, so nine per car"]. Every level shows a part on the car (three/actors.js, built in Blender: tools/blender/build_cars.py upgrades()).

   THE CEILING [Jay, 6 December: "a car upgraded in one category stays below the next tier's rating in that category"]: a slot's three levels end just under the next tier's BASE, the
   tier's two cars that do not lead in it. So a specialist never reaches the next tier, and a higher tier is always better overall. The gain per level is the same for the tier's three cars,
   so each keeps its own strength:
   - brakes and grip: +GAIN m/s^2 a level, 0.45 in all, under the next tier's base (the tiers are 1.0 apart, cars.js TIERS) by 0.05 or more.
   - engine: the top speed rises a third of the way a level to TOP_GAP km/h under the next tier's slower cars (its braking car's top), and the 0-100 falls a third of the way a level to
     T100_GAP s over theirs. The Hyper tier has no tier above it: its engine adds launch only, HYPER_T100 s off the 0-100 in all, and no top speed, because the camera and the haze are
     measured to the Longtail's 370 km/h (lowcam.js) [invented, for Jay].
   The car the sim gets is re-derived from the new top and 0-100 by cars.js deriveCar, as the fifteen are.

   THE PRICES [invented, for Jay]: PRICE credits for levels 1, 2 and 3, times the tier's factor. THE CREDITS [invented, for Jay]: one for every CREDIT_PER points of a run's score
   (chain.js), banked at every run's end, test drives included. One purse for all the cars. Credits never open a tier; the score gates (unlocks.js) do.
   THE TRUCK has no upgrades (it is no tier's car).

   Not built yet (in the plan, later): the cross-tier bonus of 7 December and selling an upgrade.
   ===================================================================== */
import { CARS, CAR_IDS, TIERS, deriveCar, t100Of } from "./cars.js";

export const SLOTS = ["engine", "brakes", "handling"];
export const SLOT_NAMES = { engine: "Engine", brakes: "Brakes", handling: "Handling" };
export const LEVELS = 3;
export const GAIN = 0.15;              // m/s^2 of brake or grip a level [invented, for Jay: 0.45 in all, under the next tier's base]
export const TOP_GAP = 2;              // km/h a maxed engine stays under the next tier's slower cars [invented]
export const T100_GAP = 0.2;           // s a maxed engine's 0-100 stays over theirs [invented]
export const HYPER_T100 = 0.3;         // s a maxed Hyper engine takes off the 0-100 [invented, for Jay]
export const PRICE = [150, 300, 450];  // credits for levels 1, 2, 3 in the Economy tier [invented, for Jay]
export const TIER_PRICE = [1, 1.5, 2, 3, 4];   // [invented, for Jay]
export const CREDIT_PER = 10;          // points of score for one credit [invented, for Jay]

export const UPGRADES_KEY = "yourturn.upgrades";   // { [car id]: { engine, brakes, handling } }, through src/storage.js
export const CREDITS_KEY = "yourturn.credits";     // a whole number, through src/storage.js

const carOf = (tier, lead) => CARS[CAR_IDS.find((id) => CARS[id].tier === tier && CARS[id].lead === lead)];
/* A tier's engine steps: km/h and seconds a level. */
export function engineStep(tier) {
  if (tier >= TIERS.length - 1) return { top: 0, t100: HYPER_T100 / LEVELS };
  const fast = carOf(tier, "speed"), next = carOf(tier + 1, "braking");
  return { top: (next.topKmh - TOP_GAP - fast.topKmh) / LEVELS, t100: (fast.stated - (next.stated + T100_GAP)) / LEVELS };
}

export const upgradable = (id) => CAR_IDS.includes(id);
export const noUps = () => ({ engine: 0, brakes: 0, handling: 0 });
const level = (v) => (Number.isInteger(v) && v >= 0 ? Math.min(LEVELS, v) : 0);
/* A stored value, cleaned: anything unreadable is a stock car. */
export function cleanUpgrades(v) {
  const out = {};
  if (!v || typeof v !== "object") return out;
  for (const id of CAR_IDS) {
    const u = v[id];
    if (!u || typeof u !== "object") continue;
    const c = { engine: level(u.engine), brakes: level(u.brakes), handling: level(u.handling) };
    if (c.engine || c.brakes || c.handling) out[id] = c;
  }
  return out;
}
export const cleanCredits = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export const upsOf = (all, id) => (upgradable(id) && all?.[id] ? { ...noUps(), ...all[id] } : noUps());
export const isStock = (u) => !u || (!u.engine && !u.brakes && !u.handling);
export const levelsOf = (u) => (u ? (u.engine ?? 0) + (u.brakes ?? 0) + (u.handling ?? 0) : 0);

/* The car with its upgrades: the fields cars.js gives every car, re-derived where the engine changed. A stock car is cars.js's own object. */
const memo = new Map();
export function tunedCar(id, u) {
  const base = CARS[id];
  if (!base || !upgradable(id) || isStock(u)) return base;
  const e = level(u.engine), b = level(u.brakes), h = level(u.handling), key = `${id}:${e}${b}${h}`;
  let car = memo.get(key);
  if (car) return car;
  const step = engineStep(base.tier);
  const topKmh = base.topKmh + step.top * e, stated = base.stated - step.t100 * e, top = topKmh / 3.6;
  const d = e ? deriveCar(top, stated, base.drag) : { A0: base.A0, P: base.P, exact: base.exact };
  car = Object.freeze({ ...base, topKmh, stated, top, A0: d.A0, P: d.P, exact: d.exact, t100: e ? Math.round(t100Of(d.A0, d.P, base.drag) * 10) / 10 : base.t100, brake: base.brake + GAIN * b, grip: base.grip + GAIN * h, ups: Object.freeze({ engine: e, brakes: b, handling: h }) });
  memo.set(key, car);
  return car;
}

/* The price of a slot's next level on this car, or null when the slot is full. */
export const priceOf = (id, u, slot) => {
  const n = level(u?.[slot]);
  if (!upgradable(id) || n >= LEVELS) return null;
  return Math.round((PRICE[n] * TIER_PRICE[CARS[id].tier]) / 50) * 50;
};
/* Buying a slot's next level: the new purse and the new upgrades, or null when it cannot be bought. */
export function buy(all, credits, id, slot) {
  const u = upsOf(all, id), p = priceOf(id, u, slot);
  if (p == null || !SLOTS.includes(slot) || credits < p) return null;
  return { credits: credits - p, upgrades: { ...cleanUpgrades(all), [id]: { ...u, [slot]: u[slot] + 1 } } };
}
/* What a run's score earns. */
export const creditsFor = (score) => (Number.isFinite(score) && score > 0 ? Math.floor(score / CREDIT_PER) : 0);
/* FOR TESTING, as ?cars=all is (unlocks.js): the page opened with ?credits=N tops this device's purse up to N credits (never lowers it), at most 100,000; null when the address says nothing. */
export function creditsFromSearch(search) {
  const m = /[?&]credits=(\d{1,6})\b/.exec(search ?? "");
  return m ? Math.min(100000, Number(m[1])) : null;
}

/* THE SHOWCASE'S NUMBERS: top speed (km/h), 0-100 (s), the stop from 100 km/h at full brake (m, the sim's own car, no reaction: lowcam.js stopDistance less the reaction run), and grip (g). */
export const G = 9.81;
/* THE SHOWCASE'S BARS, each across all fifteen stock AND fully upgraded, so an upgrade always shows on its bar (cars.js barsOf spans the stock cars only, and the Hypercars' upgrades would pass its end). */
const MAXED = CAR_IDS.map((id) => tunedCar(id, { engine: LEVELS, brakes: LEVELS, handling: LEVELS }));
const span = (f) => { const v = [...CAR_IDS.map((id) => f(CARS[id])), ...MAXED.map(f)]; return [Math.min(...v), Math.max(...v)]; };
const RANGE = { speed: span((c) => c.topKmh), braking: span((c) => c.brake), handling: span((c) => c.grip) };
const scaled = (x, [lo, hi]) => 0.12 + (0.88 * (x - lo)) / (hi - lo);
export const tunedBars = (c) => ({ speed: scaled(c.topKmh, RANGE.speed), braking: scaled(c.brake, RANGE.braking), handling: scaled(c.grip, RANGE.handling) });
/* The bar each slot moves. */
export const BAR_OF = { engine: "speed", brakes: "braking", handling: "handling" };
