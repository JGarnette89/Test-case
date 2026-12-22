/* =====================================================================
   THE UPGRADES (Jay, 17 December: "I'd also like to see the vehicle the player chooses expand and show stats before the game itself starts. This could be where the user spends
   points/currency to upgrade their car at the current tier and can see the change in appearance clearly"; he approved the showcase plan the same day with "Build it").
   Pure data and arithmetic, no React, so the checks run it (tools/verify-upgrades.mjs).

   THE SLOTS are the three categories of Jay's 6 December ruling (SCOPE-endless-vehicles.md): ENGINE (top speed and 0-100), BRAKES and HANDLING (grip). LEVELS per slot: 3 [invented, for Jay,
   7 December's planner: "three levels per slot, so nine per car"]. Every level shows a part on the car (three/actors.js, built in Blender: tools/blender/build_cars.py upgrades()).

   THE CEILING [Jay, 6 December: "a car upgraded in one category stays below the next tier's rating in that category"; 18 December, on the first test build: "Upgrades are lackluster,
   increasing top speed from 170kmh to 178 won't excite anyone. The car needs to be closer to the tier above when fully upgraded"]: a car fully upgraded in a slot ends just under its own
   make's car in the tier above (the same lead: a Hartwell under the next Hartwell), TOP_GAP km/h under its top, a T100_GAP share over its 0-100, and BRAKE_GAP and GRIP_GAP m/s^2 under its brake
   and grip; each level is a third of the way. So the Hatch's engine runs 170 to 205 km/h, and a car never matches the tier above, which the score gates open (unlocks.js), not credits.
   Each tier's specialist keeps its lead, because each car climbs towards its own make's next car. The Hyper tier has no tier above it: its levels add what one more step would,
   HYPER_TOP km/h (never past the Longtail's 370 km/h, to which the camera and the haze are measured: lowcam.js), HYPER_T100 s off the 0-100, and HYPER_GAIN m/s^2 of brake and grip [invented, for Jay].
   The car the sim gets is re-derived from the new top and 0-100 by cars.js deriveCar, as the fifteen are.

   THE PRICES [invented, for Jay]: PRICE credits for levels 1, 2 and 3, times the tier's factor. THE CREDITS [invented, for Jay]: one for every CREDIT_PER points of a run's score
   (chain.js), banked at every run's end, test drives included. One purse for all the cars. Credits never open a tier; the score gates (unlocks.js) do.
   THE TRUCK has no upgrades (it is no tier's car).

   SINCE 22 DECEMBER THE PLAYER BUYS PARTS, not levels (parts.js; Jay: "players can instead buy parts that fit specific slots shared on some cars"): a fitted part's grade is the slot's level here,
   so the ceiling, the run and the looks are unchanged. priceOf and buy stay for the arithmetic and its check; the game no longer calls them.
   Not built yet (in the plan, later): the cross-tier bonus of 7 December and selling an upgrade.
   ===================================================================== */
import { CARS, CAR_IDS, TIERS, deriveCar, t100Of } from "./cars.js";

export const SLOTS = ["engine", "brakes", "handling"];
export const SLOT_NAMES = { engine: "Engine", brakes: "Brakes", handling: "Handling" };
export const LEVELS = 3;
export const TOP_GAP = 5;              // km/h a maxed engine stays under its make's next car [invented, for Jay]
export const T100_GAP = 0.05;          // a maxed engine's 0-100 stays this share of its make's next car's over it, and 0.1 s at least [invented, for Jay]
export const BRAKE_GAP = 0.1;          // m/s^2 maxed brakes stay under its make's next car's [invented, for Jay]
export const GRIP_GAP = 0.1;           // m/s^2 maxed handling stays under its make's next car's grip [invented, for Jay]
export const HYPER_TOP = 25;           // km/h a maxed Hyper engine adds, up to MAX_TOP [invented, for Jay]
export const MAX_TOP = 370;            // km/h: the Longtail's, to which the low camera and the haze are measured (lowcam.js)
export const HYPER_T100 = 0.3;         // s a maxed Hyper engine takes off the 0-100 [invented, for Jay]
export const HYPER_GAIN = 0.9;         // m/s^2 of brake or grip maxed Hyper brakes or handling add, as a tier's step less the gap [invented, for Jay]
export const PRICE = [150, 300, 450];  // credits for levels 1, 2, 3 in the Economy tier [invented, for Jay]
export const TIER_PRICE = [1, 1.5, 2, 3, 4];   // [invented, for Jay]
export const CREDIT_PER = 10;          // points of score for one credit [invented, for Jay]

export const UPGRADES_KEY = "yourturn.upgrades";   // { [car id]: { engine, brakes, handling } }, through src/storage.js
export const CREDITS_KEY = "yourturn.credits";     // a whole number, through src/storage.js

const carOf = (tier, lead) => CARS[CAR_IDS.find((id) => CARS[id].tier === tier && CARS[id].lead === lead)];
/* A car fully upgraded in every slot: its make's next car less the gaps, or for a Hypercar, one more step. */
export function ceilingOf(id) {
  const base = CARS[id];
  if (base.tier >= TIERS.length - 1) return { topKmh: Math.min(MAX_TOP, base.topKmh + HYPER_TOP), stated: base.stated - HYPER_T100, brake: base.brake + HYPER_GAIN, grip: base.grip + HYPER_GAIN };
  const next = carOf(base.tier + 1, base.lead);
  return { topKmh: next.topKmh - TOP_GAP, stated: next.stated + Math.max(0.1, T100_GAP * next.stated), brake: next.brake - BRAKE_GAP, grip: next.grip - GRIP_GAP };
}
/* The car's next-tier counterpart, or null for a Hypercar (the check holds a maxed car under it). */
export const nextOf = (id) => (CARS[id].tier >= TIERS.length - 1 ? null : carOf(CARS[id].tier + 1, CARS[id].lead));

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
  const m = ceilingOf(id), at = (x0, x1, n) => x0 + ((x1 - x0) * n) / LEVELS;
  const topKmh = at(base.topKmh, m.topKmh, e), stated = at(base.stated, m.stated, e), top = topKmh / 3.6;
  const d = e ? deriveCar(top, stated, base.drag) : { A0: base.A0, P: base.P, exact: base.exact };
  car = Object.freeze({ ...base, topKmh, stated, top, A0: d.A0, P: d.P, exact: d.exact, t100: e ? Math.round(t100Of(d.A0, d.P, base.drag) * 10) / 10 : base.t100, brake: at(base.brake, m.brake, b), grip: at(base.grip, m.grip, h), ups: Object.freeze({ engine: e, brakes: b, handling: h }) });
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

/* THE SHOWCASE'S UPGRADE BARS (Jay, 18 December: "I want it to show how much it improves relatively to its stock self as the bar fills, with a visable indicator showing where the
   next tier starts", in "three visable chunks"). Each slot's bar starts at the car's own stock number and runs to its make's next car, which stands at NEXT_AT of the bar's length, so
   the line that marks it sits inside the bar with the next tier's ground beyond it. A Hypercar has no next car: its bar runs from stock to fully upgraded. The engine's bar is top
   speed, or 0-100 where a maxed engine adds no speed (the Longtail, held at MAX_TOP). steps[k] is where level k+1 ends, from the car as tunedCar makes it, so every chunk is true to the
   numbers the run drives. */
export const NEXT_AT = 0.9;   // share of the bar at which the next car stands [invented, for Jay]
const QUANTITY = { engine: (c) => c.topKmh, brakes: (c) => c.brake, handling: (c) => c.grip };
export function gainOf(id, slot) {
  const base = CARS[id], next = nextOf(id), at = (n) => tunedCar(id, { ...noUps(), [slot]: n });
  const top = slot === "engine" && at(LEVELS).topKmh - base.topKmh < 0.5;
  const q = top ? (c) => -c.t100 : QUANTITY[slot];
  const q0 = q(base), end = next ? q0 + (q(next) - q0) / NEXT_AT : q(at(LEVELS));
  const f = (c) => (q(c) - q0) / (end - q0);
  return { steps: Array.from({ length: LEVELS }, (_, k) => f(at(k + 1))), next: next ? f(next) : null, nextCar: next, measure: top ? "t100" : QUANTITY_NAME[slot] };
}
const QUANTITY_NAME = { engine: "top", brakes: "brake", handling: "grip" };
