/* =====================================================================
   THE PARTS (Jay, 22 December: "players can instead buy parts that fit specific slots shared on some cars. For example, a turbo could fit on a few different cars"; then, with the garage:
   "I want the upgrade to be a specific part bought from a parts screen (that will show compatible vehicles) separate from the car selection screen. The car select screen should feel more
   like a garage, where the player can make adjustments and fit parts"). They replace buying levels car by car (upgrades.js keeps the arithmetic: a car's three slots, each at level 0 to 3).
   Pure data and arithmetic, no React (tools/verify-parts.mjs).

   A PART is bought once with credits in the parts shop and owned. It sits in one slot of one car at a time; fitting it to another car it fits, in the garage, is free. A part's GRADE
   (1 street, 2 sport, 3 race) is the level it gives the car it is on, so a part takes every car the same share of the way to its own fully fitted self (upgrades.js ceilingOf).
   WHAT FITS WHAT [invented, for Jay]: street parts fit every car; sport and race parts fit a family: the engine's ("big", V8 and up, or "small"; cars.js `engine`), the wheels' (small on the
   lighter cars, large from class 2 up) or where the engine sits (front, or mid and rear; cars.js `layout`).
   TIRES (Jay, 23 December: "tire options that would let a player specialize towards a certain road type") are a fourth slot, "tires", without grades: a set is a choice, not a level (tires.js), so upgrades.js's three slots are as
   they were. Two sets are sold, summer and winter, each for every car; the all-seasons come with the car, and are what is on it with neither fitted.
   (The race parts passed down a tier of 22 December's first build went with the tiers.)
   THE PRICES [invented, for Jay]: GRADE_PRICE by grade, the same for every family.
   OLD SAVES: a car's bought levels (upgrades.js UPGRADES_KEY) become owned parts, one of every grade up to the level bought, the highest fitted (migrate below). Credits stay.
   ===================================================================== */
import { CARS, CAR_IDS } from "./cars.js";
import { SLOTS, LEVELS, cleanUpgrades } from "./upgrades.js";
import { TIRES } from "./tires.js";

export const PARTS_KEY = "yourturn.parts";   // { owned: [{ uid, part }], fitted: { [car id]: { engine, brakes, handling: uid } }, next }, through src/storage.js
export const TIRE_SLOT = "tires", PART_SLOTS = [...SLOTS, TIRE_SLOT];
export const TIRE_PRICE = 1000;             // credits a set [invented, for Jay]: between a street part and a sport one
export const GRADE_NAMES = ["", "Street", "Sport", "Race"];
export const GRADE_PRICE = [0, 500, 1500, 3500];   // credits [invented, for Jay]

/* The families a car belongs to. */
export const engineFamily = (car) => (car.engine === "big" ? "big" : "small");
export const wheelFamily = (car) => (car.tier >= 2 ? "large" : "small");
export const layoutFamily = (car) => (car.layout === "front" ? "front" : "midrear");
const FAMILY = { engine: engineFamily, brakes: wheelFamily, handling: layoutFamily };
export const FAMILY_WORDS = { big: "V8 and bigger engines", small: "fours and sixes", large: "large wheels", front: "front-engine cars", midrear: "mid and rear-engine cars" };
const ids = (f) => CAR_IDS.filter((id) => f(CARS[id]));

const CATALOGUE = [
  { id: "street-engine", slot: "engine", grade: 1, name: "Intake and exhaust" },
  { id: "street-brakes", slot: "brakes", grade: 1, name: "Sport pads" },
  { id: "street-handling", slot: "handling", grade: 1, name: "Sway bars" },
  { id: "turbo", slot: "engine", grade: 2, name: "Turbo kit", family: "small" },
  { id: "supercharger", slot: "engine", grade: 2, name: "Supercharger", family: "big" },
  { id: "bbk-small", slot: "brakes", grade: 2, name: "Big brake kit, small wheels", family: "small" },
  { id: "bbk-large", slot: "brakes", grade: 2, name: "Big brake kit, large wheels", family: "large" },
  { id: "coilovers", slot: "handling", grade: 2, name: "Coilovers", family: "front" },
  { id: "track-susp", slot: "handling", grade: 2, name: "Track suspension", family: "midrear" },
  { id: "race-engine-small", slot: "engine", grade: 3, name: "Race build, four or six", family: "small" },
  { id: "race-engine-big", slot: "engine", grade: 3, name: "Race build, V8 and up", family: "big" },
  { id: "race-brakes-small", slot: "brakes", grade: 3, name: "Race brakes", family: "small" },
  { id: "race-brakes-large", slot: "brakes", grade: 3, name: "Carbon-ceramic brakes", family: "large" },
  { id: "race-aero-front", slot: "handling", grade: 3, name: "Splitter and wing", family: "front" },
  { id: "race-aero-midrear", slot: "handling", grade: 3, name: "Active aero", family: "midrear" },
  ...["summer", "winter"].map((t) => ({ id: `${t}-tires`, slot: TIRE_SLOT, grade: 0, name: TIRES[t].name, tires: t, price: TIRE_PRICE })),
];
export const PARTS = Object.freeze(CATALOGUE.map((p) => Object.freeze({ ...p, family: p.family ?? null, fits: Object.freeze(p.family ? ids((c) => FAMILY[p.slot](c) === p.family) : [...CAR_IDS]), price: p.price ?? GRADE_PRICE[p.grade] })));
export const PART = Object.freeze(Object.fromEntries(PARTS.map((p) => [p.id, p])));
export const fits = (partId, carId) => !!PART[partId]?.fits.includes(carId);
/* The parts that fit a car's slot, best grade first. */
export const partsFor = (carId, slot) => PARTS.filter((p) => p.slot === slot && p.fits.includes(carId)).sort((a, b) => b.grade - a.grade);

export const emptyParts = () => ({ owned: [], fitted: {}, next: 1 });
/* A stored value, cleaned: unknown parts and cars dropped, a part fitted where it does not fit taken off, a part fitted twice kept only once. */
export function cleanParts(v) {
  const out = emptyParts();
  if (!v || typeof v !== "object") return out;
  const seen = new Set();
  for (const o of Array.isArray(v.owned) ? v.owned : []) {
    if (!o || !Number.isInteger(o.uid) || o.uid < 1 || seen.has(o.uid) || !PART[o.part]) continue;
    seen.add(o.uid); out.owned.push({ uid: o.uid, part: o.part });
  }
  const partOf = new Map(out.owned.map((o) => [o.uid, o.part])), used = new Set();
  for (const id of CAR_IDS) {
    const f = v.fitted?.[id];
    if (!f || typeof f !== "object") continue;
    for (const slot of PART_SLOTS) {
      const uid = f[slot], part = partOf.get(uid);
      if (part == null || used.has(uid) || PART[part].slot !== slot || !fits(part, id)) continue;
      used.add(uid); (out.fitted[id] ??= {})[slot] = uid;
    }
  }
  out.next = Math.max(Number.isInteger(v.next) ? v.next : 1, ...out.owned.map((o) => o.uid + 1), 1);
  return out;
}
/* What the run and the looks read (upgrades.js { [car id]: { engine, brakes, handling } }): each fitted part's grade, and `tires`, the set, where one is fitted. */
export function upgradesOf(state) {
  const s = state ?? emptyParts(), partOf = new Map(s.owned.map((o) => [o.uid, o.part])), out = {};
  for (const [id, f] of Object.entries(s.fitted ?? {})) {
    const u = { engine: 0, brakes: 0, handling: 0 };
    for (const slot of SLOTS) { const p = PART[partOf.get(f?.[slot])]; if (p) u[slot] = p.grade; }
    const set = PART[partOf.get(f?.[TIRE_SLOT])]?.tires;
    if (set) u.tires = set;
    if (u.engine || u.brakes || u.handling || set) out[id] = u;
  }
  return out;
}
/* Where an owned part is fitted: { car, slot } or null. */
export function whereIs(state, uid) {
  for (const [id, f] of Object.entries(state.fitted ?? {})) for (const slot of PART_SLOTS) if (f?.[slot] === uid) return { car: id, slot };
  return null;
}
/* The part in a car's slot: { uid, part } or null. */
export const fittedIn = (state, carId, slot) => { const uid = state.fitted?.[carId]?.[slot]; const o = state.owned.find((x) => x.uid === uid); return o ?? null; };
/* Copies of a part the player owns. */
export const ownedOf = (state, partId) => state.owned.filter((o) => o.part === partId);

/* Fit an owned part to a car: it leaves the car it was on, and the part that was in the slot goes back to the shelf. Null when it cannot be fitted. */
export function fit(state, uid, carId) {
  const o = state.owned.find((x) => x.uid === uid);
  if (!o || !fits(o.part, carId)) return null;
  const slot = PART[o.part].slot, fitted = {};
  for (const [id, f] of Object.entries(state.fitted)) { const g = { ...f }; for (const s of PART_SLOTS) if (g[s] === uid) delete g[s]; if (Object.keys(g).length) fitted[id] = g; }
  fitted[carId] = { ...(fitted[carId] ?? {}), [slot]: uid };
  return { ...state, fitted };
}
/* Take a car's part off (it stays owned). */
export function takeOff(state, carId, slot) {
  if (!state.fitted?.[carId]?.[slot]) return state;
  const g = { ...state.fitted[carId] }; delete g[slot];
  const fitted = { ...state.fitted }; if (Object.keys(g).length) fitted[carId] = g; else delete fitted[carId];
  return { ...state, fitted };
}
/* Buy a part in the shop: the new purse and parts (the part on the shelf, or fitted to `carId` where given and it fits), or null when the purse is short or the part unknown. */
export function buyPart(state, credits, partId, carId = null) {
  const p = PART[partId];
  if (!p || !(credits >= p.price) || (carId != null && !fits(partId, carId))) return null;
  const uid = state.next, bought = { ...state, owned: [...state.owned, { uid, part: partId }], next: uid + 1 };
  return { credits: credits - p.price, parts: carId != null ? fit(bought, uid, carId) : bought };
}
/* The part an old level becomes on a car: the grade's part that fits it. */
export const partForLevel = (carId, slot, grade) => partsFor(carId, slot).find((p) => p.grade === grade) ?? null;
/* OLD SAVES: bought levels become owned parts, one of every grade up to the level, the highest fitted. */
export function migrate(oldUpgrades) {
  let s = emptyParts();
  for (const [id, u] of Object.entries(cleanUpgrades(oldUpgrades))) {
    for (const slot of SLOTS) {
      const n = Math.min(LEVELS, u[slot] ?? 0);
      for (let g = 1; g <= n; g++) {
        const p = partForLevel(id, slot, g); if (!p) continue;
        const uid = s.next; s = { ...s, owned: [...s.owned, { uid, part: p.id }], next: uid + 1 };
        if (g === n) s = fit(s, uid, id);
      }
    }
  }
  return s;
}
