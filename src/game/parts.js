/* =====================================================================
   THE SHARED PARTS (Jay, 22 December: "players can instead buy parts that fit specific slots shared on some cars. For example, a turbo could fit on a few different cars";
   then "I'd like to see some parts passed down, for example if you unlock a higher tier car sometimes you can fit that part to a lower tier car, when it makes sense").
   They replace buying levels car by car (upgrades.js keeps the arithmetic: a car's three slots, each at level 0 to 3, and the ceiling under the next tier's car).
   Pure data and arithmetic, no React (tools/verify-parts.mjs).

   A PART is bought once with credits and owned. It sits in one slot of one car at a time; moving it to another car it fits is free. A part's GRADE (1 street, 2 sport, 3 race) is the level
   it gives the car it is on, so a part takes every car the same share of the way to that car's own ceiling (upgrades.js ceilingOf) and no part lifts a car past the tier above it.
   WHAT FITS WHAT [invented, for Jay]:
   - STREET (grade 1): fits every car.
   - SPORT (grade 2): fits a family. Engine: the turbo kit on the four and six cylinder engines, the supercharger on the V8s (the engine each car sounds, sound.js engineAt).
     Brakes: the big brake kit for small wheels (Economy, GT) or for large wheels (Tuner up). Handling: coilovers on front-engine cars, track suspension on mid and rear-engine cars (cars.js layout).
   - RACE (grade 3): made for one tier, and PASSED DOWN: it also fits the tier just below, where it makes sense (the same engine family for an engine part, the same engine layout
     for suspension; race brakes fit both tiers). It is on sale once that tier is open (unlocks.js), so opening a tier opens race parts for the tier below too.
   THE PRICES [invented, for Jay]: GRADE_PRICE for the grade (what the levels up to it cost one Economy slot before, upgrades.js PRICE summed) times a tier's factor (upgrades.js TIER_PRICE): for a street
   or sport part the lowest tier it fits, so a part bought early keeps its worth on a better car, and for a race part its own tier, so a race part costs what a slot's three levels cost before.
   OLD SAVES: a car's bought levels (upgrades.js UPGRADES_KEY) become owned parts, one of every grade up to the level bought, the highest fitted (migrate below). Credits stay.
   ===================================================================== */
import { CARS, CAR_IDS, TIERS } from "./cars.js";
import { engineAt } from "./sound.js";
import { SLOTS, LEVELS, PRICE, TIER_PRICE, cleanUpgrades } from "./upgrades.js";

export const PARTS_KEY = "yourturn.parts";   // { owned: [{ uid, part }], fitted: { [car id]: { engine, brakes, handling: uid } }, next }, through src/storage.js
export const GRADE_NAMES = ["", "Street", "Sport", "Race"];

/* The families a car belongs to. */
export const engineFamily = (car) => ((engineAt(car.lead, car.tier)?.cyl ?? 4) >= 8 ? "v8" : "small");
export const wheelFamily = (car) => (car.tier >= 2 ? "large" : "small");
export const layoutFamily = (car) => (car.layout === "front" ? "front" : "midrear");
const FAMILY = { engine: engineFamily, brakes: wheelFamily, handling: layoutFamily };
const ids = (f) => CAR_IDS.filter((id) => f(CARS[id]));
const round50 = (x) => Math.round(x / 50) * 50;
export const GRADE_PRICE = [PRICE[0], PRICE[0] + PRICE[1], PRICE[0] + PRICE[1] + PRICE[2]];   // 150, 450, 900 credits
const lowFactor = (fits) => Math.min(...fits.map((id) => TIER_PRICE[CARS[id].tier]));

const STREET = { engine: "Intake and exhaust", brakes: "Sport pads", handling: "Sway bars" };
const SPORT = [
  { id: "turbo", slot: "engine", name: "Turbo kit", family: "small" },
  { id: "supercharger", slot: "engine", name: "Supercharger", family: "v8" },
  { id: "bbk-small", slot: "brakes", name: "Big brake kit, small wheels", family: "small" },
  { id: "bbk-large", slot: "brakes", name: "Big brake kit, large wheels", family: "large" },
  { id: "coilovers", slot: "handling", name: "Coilovers", family: "front" },
  { id: "track-susp", slot: "handling", name: "Track suspension", family: "midrear" },
];
const RACE_NAME = { engine: "race engine", brakes: "race brakes", handling: "race suspension" };
const FAMILY_WORD = { v8: "V8", small: "four and six", front: "front-engine", midrear: "mid and rear-engine" };

function buildParts() {
  const out = [];
  for (const slot of SLOTS) { const fits = [...CAR_IDS]; out.push({ id: `street-${slot}`, slot, grade: 1, name: STREET[slot], fits, tier: null, price: round50(GRADE_PRICE[0] * lowFactor(fits)) }); }
  for (const p of SPORT) { const fits = ids((c) => FAMILY[p.slot](c) === p.family); if (fits.length) out.push({ ...p, grade: 2, fits, tier: null, price: round50(GRADE_PRICE[1] * lowFactor(fits)) }); }
  TIERS.forEach((t, ti) => {
    for (const slot of SLOTS) {
      /* brakes: one part a tier; engine and handling: one a family present in the tier */
      const fams = slot === "brakes" ? [null] : [...new Set(ids((c) => c.tier === ti).map((id) => FAMILY[slot](CARS[id])))];
      for (const fam of fams) {
        const fits = ids((c) => (c.tier === ti || c.tier === ti - 1) && (fam == null || FAMILY[slot](c) === fam));
        const name = `${t.name} ${RACE_NAME[slot]}${fam && fams.length > 1 ? `, ${FAMILY_WORD[fam]}` : ""}`;
        out.push({ id: `race-${t.id}-${slot}${fam ? `-${fam}` : ""}`, slot, grade: 3, name, fits, tier: ti, family: fam, price: round50(GRADE_PRICE[2] * TIER_PRICE[ti]) });
      }
    }
  });
  return out.map((p) => Object.freeze({ ...p, fits: Object.freeze(p.fits) }));
}
export const PARTS = Object.freeze(buildParts());
export const PART = Object.freeze(Object.fromEntries(PARTS.map((p) => [p.id, p])));
export const fits = (partId, carId) => !!PART[partId]?.fits.includes(carId);
/* Race parts come with their tier: on sale once a car of that tier is open (`open(id)` as unlocks.js isOpen; absent, everything is on sale). */
export const onSale = (partId, open = null) => { const p = PART[partId]; if (!p) return false; if (p.tier == null || !open) return true; return CAR_IDS.some((id) => CARS[id].tier === p.tier && open(id)); };
/* The parts that fit a car's slot, best grade first, then its own tier's before a passed-down one. */
export const partsFor = (carId, slot) => PARTS.filter((p) => p.slot === slot && p.fits.includes(carId)).sort((a, b) => b.grade - a.grade || (a.tier === CARS[carId].tier ? -1 : 0) - (b.tier === CARS[carId].tier ? -1 : 0));
/* Is a part passed down to this car (made for the tier above)? */
export const passedDown = (partId, carId) => { const p = PART[partId]; return !!p && p.tier != null && p.tier > CARS[carId].tier; };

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
    for (const slot of SLOTS) {
      const uid = f[slot], part = partOf.get(uid);
      if (part == null || used.has(uid) || PART[part].slot !== slot || !fits(part, id)) continue;
      used.add(uid); (out.fitted[id] ??= {})[slot] = uid;
    }
  }
  out.next = Math.max(Number.isInteger(v.next) ? v.next : 1, ...out.owned.map((o) => o.uid + 1), 1);
  return out;
}
/* The levels the run and the looks read (upgrades.js { [car id]: { engine, brakes, handling } }): each fitted part's grade. */
export function upgradesOf(state) {
  const s = state ?? emptyParts(), partOf = new Map(s.owned.map((o) => [o.uid, o.part])), out = {};
  for (const [id, f] of Object.entries(s.fitted ?? {})) {
    const u = { engine: 0, brakes: 0, handling: 0 };
    for (const slot of SLOTS) { const p = PART[partOf.get(f?.[slot])]; if (p) u[slot] = p.grade; }
    if (u.engine || u.brakes || u.handling) out[id] = u;
  }
  return out;
}
/* Where an owned part is fitted: { car, slot } or null. */
export function whereIs(state, uid) {
  for (const [id, f] of Object.entries(state.fitted ?? {})) for (const slot of SLOTS) if (f?.[slot] === uid) return { car: id, slot };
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
  for (const [id, f] of Object.entries(state.fitted)) { const g = { ...f }; for (const s of SLOTS) if (g[s] === uid) delete g[s]; if (Object.keys(g).length) fitted[id] = g; }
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
/* Buy a part and fit it to the car it was bought from: the new purse and parts, or null when it is not for sale, does not fit, or the purse is short. */
export function buyPart(state, credits, partId, carId, open = null) {
  const p = PART[partId];
  if (!p || !fits(partId, carId) || !onSale(partId, open) || !(credits >= p.price)) return null;
  const uid = state.next, bought = { ...state, owned: [...state.owned, { uid, part: partId }], next: uid + 1 };
  return { credits: credits - p.price, parts: fit(bought, uid, carId) };
}
/* The part an old level becomes on a car: the grade's part that fits it (its own tier's race part for level 3). */
export const partForLevel = (carId, slot, grade) => partsFor(carId, slot).find((p) => p.grade === grade && (p.tier == null || p.tier === CARS[carId].tier)) ?? null;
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
