/* =====================================================================
   THE CHOICE OF CAR IN ENDLESS (slice 25, Jay 4 December 2026: "offer the player a few different options for vehicles in the endless scenario, from an underpowered economy car all the way up to a car that will reach 200kmh or more";
   slice 26, Jay 6 December: "Higher car tiers definitely need better braking and steering", three cars per tier "that each look different and offer different top stats (one will max out speed, the other braking and the other handling)").
   Pure data and arithmetic, no React.

   FIFTEEN CARS: five tiers, three cars in each, every one a specialist in speed, braking or handling [invented, for Jay: SCOPE-endless-vehicles.md's table]. The Sedan's base is today's car exactly (BRAKE_MAX 7.5, GRIP 6.0, 190 km/h);
   each tier steps up 1.0 m/s^2 in braking and in grip; a specialist is half a step above its tier's base in its lead category and a quarter below in the other two, so no specialist reaches the next tier's base in its lead.
   The sim takes a car through five opt-in inputs the game sends each tick (sim/player.js): `power`, `vmax`, `drag` (slice 25) and `brake`, `grip` (slice 26).

   HOW IT PULLS, by power and not a constant force: the drive per unit mass is min(A0, P / v), a grip-limited launch A0 and then power over speed. The net acceleration at full throttle is that drive
   less the car's resistance(v) = ROLL + drag v^2 (sim/player.js).
   THE SIM'S OWN DRAG (0.0025) IS ABOUT NINE TIMES A REAL CAR'S, which made the stated 0-100 times unreachable. So each tier has its own `drag` of real-car order [D: 0.5 x 1.2 kg/m^3 x CdA / mass; the values are invented for Jay, a bigger
   drag for the humbler car] and the other two numbers are DERIVED from it:
   THE TOP is where the drive meets the resistance: P / vtop = resistance(vtop), so P = vtop x resistance(vtop) [D].
   THE 0-100 is then A0's: A0 is SOLVED by bisection on a fine Euler integration of dv/dt = drive - resistance for the stated time (never under resistance(vtop), or the top is not reached).
   ===================================================================== */
import { resistance, T_MAX } from "../sim/player.js";
import { weatherOf } from "./conditions.js";
import { CLIMB } from "./sections.js";
import { driveOf } from "./drivetrain.js";
import { onRoad } from "./tires.js";

const KMH = 3.6, V100 = 100 / KMH;
/* The tiers: the drag (slice 25's), the base braking and grip (m/s^2), and a colour family of three shades (speed, braking, handling) [invented, for Jay].
   The second tier is named GT (Jay, 17 December: "Let's go with GT"; a factory performance trim, not a body style); its id stays "sedan" so stored bests and unlocks carry over. */
export const TIERS = [
  { id: "economy", name: "Economy", drag: 0.0004, brake: 6.5, grip: 5.0, paint: ["#f2d45c", "#d9b52e", "#b38f12"] },
  { id: "sedan", name: "GT", drag: 0.00035, brake: 7.5, grip: 6.0, paint: ["#8fc2ee", "#4f95d8", "#2a64a8"] },
  { id: "tuner", name: "Tuner", drag: 0.0003, brake: 8.5, grip: 7.0, paint: ["#7fd29a", "#3fae67", "#1f7d46"] },
  { id: "sports", name: "Sports", drag: 0.00025, brake: 9.5, grip: 8.0, paint: ["#f08a8a", "#d63a3a", "#9c1f1f"] },
  { id: "hyper", name: "Hyper", drag: 0.0002, brake: 10.5, grip: 9.0, paint: ["#c9a0ee", "#8a3ad6", "#5a1f9c"] },
];
/* THE GARAGE (Jay, 22 December: "get away from the tiers entirely and strictly just gate cars behind the user spending credits. Better cars can cost more without being forced to meet a certain
   standard ... offer as many as possible and let them grind directly towards them"; "Garage first" on the plan). Twenty-four cars, eight a region, each with its own stats and its own price in credits;
   the cheapest car of each region is free. Each is drawn from a car "coveted by car guys" (Jay), never named or copied in the game [invented, for Jay: the lineup he took].
   `tier` is kept, HIDDEN: a car's class (0 to 4), which only sets its drag, its sound's layers (sound.js) and the rival's car (race.js). Nothing is grouped, shown or opened by it.
   Ids of the fifteen cars before the garage are kept for fifteen of the twenty-four, so stored bests and upgrades carry over; a car bought before (unlocks.js) stays owned (garage.js).
   `body` is the Blender model each car is drawn with until its own is built (tools/blender/build_cars.py, a later step); `engine` is its engine family for the parts (parts.js): "big" (V8 and up)
   or "small"; `layout` where the engine sits. Columns: id, region, lead (its strength), name, the card's line, class, stated 0-100 s, top km/h, brake and grip (m/s^2), layout, engine, body, price. */
const ROWS = [
  // AMERICA: Fox-body Mustang, Grand National, Corvette C2, '69 Camaro, Cobra, Hellcat, Viper, Ford GT
  ["hatch", "america", "speed", "Gust", "eighties pony coupe", 0, 11.5, 170, 6.25, 4.75, "front", "big", "fastback", 0],
  ["fastback", "america", "speed", "Squall", "turbo coupe", 1, 7.8, 210, 7.25, 5.75, "front", "small", "sportsedan", 3000],
  ["stingray", "america", "handling", "Downburst", "split-window coupe", 1, 8.8, 195, 7.25, 6.5, "front", "big", "bigbrake", 3500],
  ["wingedhatch", "america", "speed", "Gale", "V8 muscle coupe", 2, 5.5, 255, 8.25, 6.75, "front", "big", "wingedhatch", 7000],
  ["cobra", "america", "handling", "Derecho", "V8 roadster", 2, 5.2, 235, 8.25, 7.5, "front", "big", "roadster", 8000],
  ["hellcat", "america", "speed", "Hailstone", "supercharged V8 muscle car", 3, 3.9, 300, 9.0, 7.5, "front", "big", "fastback", 14000],
  ["gt", "america", "speed", "Thunderhead", "big-engine sports car", 3, 3.7, 310, 9.25, 7.75, "front", "big", "gt", 16000],
  ["longtail", "america", "speed", "Supercell", "mid-engine supercar", 4, 2.4, 370, 10.25, 8.75, "mid", "small", "longtail", 32000],
  // EUROPE: Golf GTI Mk2, E30 M3, Audi Quattro, 190E Evo, 911, Countach, F40, McLaren F1
  ["wagon", "europe", "braking", "Grimsel", "boxy hot hatch", 0, 15.0, 140, 7.0, 4.75, "front", "small", "wagon", 0],
  ["estate", "europe", "braking", "Julier", "box-flared sport coupe", 1, 9.6, 180, 8.0, 5.75, "front", "small", "bigbrake", 3000],
  ["quattro", "europe", "handling", "Spluga", "rally coupe", 1, 9.0, 190, 7.5, 6.5, "front", "small", "estate", 3500],
  ["bigbrake", "europe", "braking", "Albula", "winged sport sedan", 2, 7.0, 220, 9.0, 6.75, "front", "small", "sportsedan", 7000],
  ["midengine", "europe", "braking", "Furka", "rear-engine coupe", 3, 4.9, 265, 10.0, 7.75, "rear", "small", "midengine", 13000],
  ["countach", "europe", "speed", "Gavia", "wedge supercar", 3, 4.2, 295, 9.25, 7.75, "mid", "big", "airbrake", 15000],
  ["airbrake", "europe", "braking", "Iseran", "twin-turbo supercar", 4, 3.0, 325, 11.0, 8.75, "mid", "big", "gt", 28000],
  ["mclarenf1", "europe", "speed", "Bernina", "three-seat hypercar", 4, 2.6, 360, 10.25, 8.75, "mid", "big", "longtail", 35000],
  // ASIA: AE86, Miata, Lancer Evo, Impreza 22B, RX-7, Skyline GT-R, Supra, NSX
  ["citycar", "asia", "handling", "Kestrel", "eighties rear-drive coupe", 0, 15.0, 140, 6.25, 5.5, "front", "small", "citycar", 0],
  ["miata", "asia", "handling", "Hobby", "pop-up-lamp roadster", 0, 13.0, 150, 6.75, 5.75, "front", "small", "roadster", 1500],
  ["sportsedan", "asia", "handling", "Merlin", "turbo rally sedan", 1, 9.6, 180, 7.25, 6.5, "front", "small", "sportsedan", 3000],
  ["widebody", "asia", "handling", "Lanner", "widebody rally coupe", 2, 7.0, 220, 8.25, 7.5, "front", "small", "widebody", 7000],
  ["rx7", "asia", "speed", "Laggar", "rotary coupe", 2, 6.0, 240, 8.25, 7.25, "front", "small", "aero", 7500],
  ["roadster", "asia", "handling", "Peregrine", "twin-turbo coupe", 3, 4.9, 265, 9.25, 8.5, "front", "small", "roadster", 13000],
  ["supra", "asia", "speed", "Barbary", "long-nose turbo coupe", 3, 4.2, 290, 9.0, 7.75, "front", "small", "fastback", 14000],
  ["aero", "asia", "handling", "Gyrfalcon", "mid-engine coupe", 4, 3.0, 325, 10.25, 9.5, "mid", "small", "aero", 28000],
];
const LEADS = ["speed", "braking", "handling"];
/* THE THREE REGIONS (Jay, 22 December: "Instead of three brands, let's do regions. America, Europe and Asia"). Each region keeps its make's horn, gearbox and shifts
   (sound.js VOICES), and `voice` is that key; the engine a car sounds as is its own (sound.js CAR_ENGINE, 27 December). */
export const REGIONS = Object.freeze([
  Object.freeze({ id: "america", name: "America", voice: "speed" }),
  Object.freeze({ id: "europe", name: "Europe", voice: "braking" }),
  Object.freeze({ id: "asia", name: "Asia", voice: "handling" }),
]);
export const REGION = Object.freeze(Object.fromEntries(REGIONS.map((r) => [r.id, r])));
/* The fifteen models built in Blender before the garage (tools/blender/build_cars.py); each car is drawn with one of them (`body`). */
export const BODY_IDS = Object.freeze(["hatch", "fastback", "wingedhatch", "gt", "longtail", "wagon", "estate", "bigbrake", "midengine", "airbrake", "citycar", "sportsedan", "widebody", "roadster", "aero"]);
/* Each car's own paint [invented, for Jay]: the class's shades where they were, a colour of its own for the nine new cars, so no two cars on one body share a look. */
const PAINT = { stingray: "#c9302c", cobra: "#2f5fb3", hellcat: "#3a3d42", quattro: "#d8d2c4", countach: "#e8c21a", mclarenf1: "#ff7a1a", miata: "#cf2b2b", rx7: "#e9e9e6", supra: "#f08a24" };
const SPEC = ROWS.map(([id, region, lead, name, kind, tier, stated, topKmh, brake, grip, layout, engine, body, price]) => ({ id, tier, tierId: TIERS[tier].id, tierName: TIERS[tier].name, lead, region, regionName: REGION[region].name, voice: REGION[region].voice, name, kind, layout, drive: driveOf(id), engine, body, price, stated, topKmh, drag: TIERS[tier].drag, brake, grip, colour: PAINT[id] ?? TIERS[tier].paint[LEADS.indexOf(lead)] }));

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
  /* A stated time under what the power alone allows (the Wagon and the City car: 15.0 s at a 140 km/h top and drag 0.0004 is 15.74 s at an unbounded launch [M, t100Of at A0 200]) is met to within 3% of that floor, not by an unbounded launch [invented]. */
  const stated0 = stated, tmin = t100Of(200, P, drag), want = Math.max(stated0, tmin * 1.03);
  let lo = floor, hi = 200;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (t100Of(mid, P, drag) > want) lo = mid; else hi = mid; }
  return { A0: (lo + hi) / 2, P, exact: want === stated0 };
}

/* PAST THE TOP, DOWNHILL (Jay, 23 December 2026: "Allow cars to exceed their maximum speeds with momentum gained going downhill"). The top is where the drive meets the resistance ON THE FLAT; down a hill the hill pays part
   of the resistance, so the balance is at a higher speed, and that is how fast the car can go there. Nothing is granted: the sim's own forces carry the car past its top and bring it back once the hill ends, and `down` is only
   where the clamp now stands, the balance on the steepest road the game draws (STEEPEST, sections.js's own limit), which no road reaches [D: P / v = resistance(v, -STEEPEST), bisection]. */
export const STEEPEST = CLIMB.most;   // the steepest grade any lap has
export function downOf(top, P, drag) {
  let lo = top, hi = 3 * top;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (P / mid > resistance(mid, -STEEPEST, drag)) lo = mid; else hi = mid; }
  return hi;
}

export const CARS = Object.fromEntries(SPEC.map((c) => {
  const top = c.topKmh / KMH, d = deriveCar(top, c.stated, c.drag);
  return [c.id, Object.freeze({ ...c, top, down: downOf(top, d.P, c.drag), A0: d.A0, P: d.P, exact: d.exact, t100: Math.round(t100Of(d.A0, d.P, c.drag) * 10) / 10 })];
}));
/* THE 53-FOOT RIG (slice 34; Jay, 4 December: "For now I'd just like to see how the trucks are to drive, if it's fun we could expand to a delivery mode complete with backing"). One more choice in Endless and nothing more: the run, the waves,
   the chain, the horn and the end are a car's. Every number [invented, for Jay] (WORK-game-slice34.md section 2): top 120 km/h, 0-100 in 28 s, drag 0.0005 (the spec's "the Economy tier's order or more": at the Economy's own 0.0004 the stated 28 s is under what the power allows, 28.7 s and `exact` false [M, deriveCar];
   at 0.0005 `exact` is true, A0 1.88 m/s^2 [M]), brake 4.5 m/s^2, grip 3.5 m/s^2 (0.36 g: a loaded trailer's
   rollover margin, not a tyre's). P and A0 derived by deriveCar as the cars' are. KEPT OUT OF THE FIFTEEN'S ARITHMETIC: not in CAR_IDS, not in the bars' span (its bars are on the cars' scales, held at BAR_FLOOR where it is below
   the slowest car), not a tier. Its body is sim/rig.js RIG. */
export const RIG_ID = "rig";
const RIG_SPEC = { id: RIG_ID, tier: null, tierId: "rig", tierName: "Truck", lead: "rig", name: "53-ft rig", stated: 28, topKmh: 120, drag: 0.0005, brake: 4.5, grip: 3.5, colour: "#c8322b", trailer: "#f2f2ee", rig: true };
CARS[RIG_ID] = (() => { const top = RIG_SPEC.topKmh / KMH, d = deriveCar(top, RIG_SPEC.stated, RIG_SPEC.drag); return Object.freeze({ ...RIG_SPEC, top, down: downOf(top, d.P, RIG_SPEC.drag), A0: d.A0, P: d.P, exact: d.exact, t100: Math.round(t100Of(d.A0, d.P, RIG_SPEC.drag) * 10) / 10 }); })();
export const isRig = (id) => id === RIG_ID;
export const CAR_IDS = SPEC.map((c) => c.id);
/* Everything the choice offers and keeps a best for: the fifteen, then the rig (slice 34). */
export const CHOICE_IDS = [...CAR_IDS, RIG_ID];
export const DEFAULT_CAR = "fastback";
export const LAST_CAR_KEY = "yourturn.endless.car";
/* A car's best distance, slice 26 to 30's key, in metres: RETIRED in slice 31, which keeps the best SCORE instead (scoreKeyOf) and drops these (OLD_BEST_KEYS) [Jay, 7 December: "Don't worry about preserving the best score"]. */
export const bestKeyOf = (id) => `yourturn.endless.best.${id}`;
/* A car's best SCORE (slice 31, chain.js: metres driven times the multiplier), through src/storage.js: each of the fifteen its own. */
export const scoreKeyOf = (id) => `yourturn.endless.score.${id}`;
/* The keys of slice 22 and slice 25 (its five) and slice 26's fifteen km bests, deleted the first time the choice opens (Game.jsx). */
export const OLD_BEST_KEYS = ["yourturn.endless.best", "yourturn.endless.best.economy", "yourturn.endless.best.sedan", "yourturn.endless.best.tuner", "yourturn.endless.best.sports", "yourturn.endless.best.hyper", ...SPEC.map((c) => bestKeyOf(c.id))];
/* The fresh start: remove the old keys through a storage adapter (src/storage.js's Storage). Idempotent. */
export const dropOldBests = (store) => Promise.all(OLD_BEST_KEYS.map((k) => store.remove(k)));
/* BRAKING YOU CAN ALWAYS USE (slice 29; Jay, 8 December: "fully braking will still hit a car that is at the very top of the screen, basically unavoidable"): in the game only, the brake grows with speed above V_REF,
   brakeAt = car.brake x max(1, v / V_REF). V_REF is ONE constant for all fifteen cars, so the braking cars keep the best brakes at every speed; at or below it the brake is the car's own, exactly slice 28's.
   V_REF = 11.8 m/s (42.5 km/h): the largest, to 0.1 m/s, for which every car stops short of a stopped car first seen at the top of the screen (below the distance pill, narrowest PORTRAIT screen, endlessZoom), after
   0.75 s of reaction and then full brake, at every tenth of its top and at 60% [D: bisection over the 15 cars, the stepped sim; tools/lib/slice29-check.mjs].
   PORTRAIT ONLY (review, 9 December): held sideways the pill takes a third of the screen, the view is 1.4 s at 300 km/h, and the bar gave V_REF 6.3 and 16 g at the Air-brake's top -- a camera defect in landscape
   that brakes must not paper over. The sim's `input.brake` is unchanged. */
export const V_REF = 11.8;
export const brakeAt = (car, v) => car.brake * Math.max(1, v / V_REF);
/* THE CAR IN THE RUN'S WEATHER (conditions.js WEATHER; Jay, 17 December): its grip and braking as the road lets it have them. Clear weather, or none given, is the car itself. */
/* HOW FAR PAST ITS TOP A HILL CARRIES IT THERE is held to what a brow leaves it to stop in: over V_REF the stop is close to v x (T_REACT + V_REF / brake), and the nearest a brow hides a stopped car is 260 m (tools/verify-climbs.mjs 4).
   On a dry road, in rain and in fog no car comes near it; in snow it holds the fastest few at or near their tops, which stop in about 250 m there already [M: verify-climbs.mjs 9]. Never under the top. */
export const T_REACT = 0.75;      // s: slice 29's reaction, holding speed [invented, for Jay: the spec's, restated]
export const BROW_SIGHT = 250;    // m [D: the 260 m, less the half car and what a downhill adds to the stop]
export const carIn = (car, weather = null) => {
  const W = weatherOf(weather);
  if (W.grip === 1 && W.brake === 1 && !car.tires) return car;
  const brake = car.brake * onRoad(car.tires, W.brake, W);   // its tires: tires.js, the one place they change what the road gives
  return { ...car, grip: car.grip * onRoad(car.tires, W.grip, W), brake, down: Math.max(car.top, Math.min(car.down, BROW_SIGHT / (T_REACT + V_REF / brake))) };
};
/* What the game sends the sim each tick for this car at speed v. */
export const inputsOf = (car, v) => ({ power: driveAt(car.A0, car.P, v) / T_MAX, vmax: car.top, over: car.down - car.top, drag: car.drag, brake: brakeAt(car, v), grip: car.grip });   // `over`: how far past the top a hill may carry it
/* A car's bars, each scaled across all fifteen: 0.12 for the lowest, 1 for the highest. */
const span = (f) => { const v = SPEC.map(f); return [Math.min(...v), Math.max(...v)]; };
const RANGE = { speed: span((c) => c.topKmh), braking: span((c) => c.brake), handling: span((c) => c.grip) };
/* BAR_FLOOR (slice 34): the rig is below every car on all three scales, and a bar is never drawn shorter than this [invented, for Jay]; the fifteen never reach it, so theirs are unchanged. */
export const BAR_FLOOR = 0.04;
const bar = (x) => Math.max(BAR_FLOOR, x);
export const barsOf = (c) => ({
  speed: bar(0.12 + 0.88 * (c.topKmh - RANGE.speed[0]) / (RANGE.speed[1] - RANGE.speed[0])),
  braking: bar(0.12 + 0.88 * (c.brake - RANGE.braking[0]) / (RANGE.braking[1] - RANGE.braking[0])),
  handling: bar(0.12 + 0.88 * (c.grip - RANGE.handling[0]) / (RANGE.handling[1] - RANGE.handling[0])),
});
/* The speed to hand the HUD's slider for v: its maintain band is drawn with the old car's drag (iso/hud.js), so a car's speed is shown as the speed whose OLD resistance equals the car's at v. */
export function hudSpeed(car, v) {
  const want = resistance(v, 0, car.drag);
  let lo = 0, hi = 200;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (resistance(mid) < want) lo = mid; else hi = mid; }
  return lo;
}
