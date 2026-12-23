/* =====================================================================
   THE GARAGE'S CARS (Jay, 22 December: "strictly just gate cars behind the user spending credits. Better cars can cost more without being forced to meet a certain standard ...
   let them grind directly towards them"; "I want the player to choose a region, and then see all the cars from that region. They can be blacked out like a locked character when not
   available"). Which cars the player owns, and buying one. Pure data and arithmetic, no React (tools/verify-garage.mjs).

   A car is OWNED when it is free (cars.js price 0: the cheapest of each region), when it was bought, or when the device has every vehicle open for testing (unlocks.js ?cars=all).
   OLD SAVES: a car the old ladder had opened (unlocks.js isOpen, on the fifteen ids it knew, cars.js BODY_IDS) is owned from the first time the garage opens; credits stay as they were.
   The truck is not bought: it still opens with a Hard Learn to drive set (unlocks.js).
   ===================================================================== */
import { CARS, CAR_IDS, BODY_IDS, REGIONS } from "./cars.js";
import { isOpen } from "./unlocks.js";

export const OWNED_KEY = "yourturn.garage.owned";   // [car id, ...], through src/storage.js
export const FREE_IDS = Object.freeze(CAR_IDS.filter((id) => CARS[id].price === 0));
/* A region's cars, cheapest first. */
export const carsOf = (region) => CAR_IDS.filter((id) => CARS[id].region === region).sort((a, b) => CARS[a].price - CARS[b].price || CARS[a].topKmh - CARS[b].topKmh);
export const REGION_IDS = Object.freeze(REGIONS.map((r) => r.id));

/* A stored list, cleaned: known cars only, each once, the free ones always in. */
export function cleanOwned(v) {
  const out = new Set(FREE_IDS);
  for (const id of Array.isArray(v) ? v : []) if (CAR_IDS.includes(id)) out.add(id);
  return CAR_IDS.filter((id) => out.has(id));
}
/* An old save's cars: the free ones and every car of the fifteen the ladder had opened. */
export const ownedFromOld = (bests, unlocks) => cleanOwned(BODY_IDS.filter((id) => CARS[id] && isOpen(id, bests ?? {}, { ...unlocks, all: false })));
/* Does the player have this car? `all` is unlocks.js's testing switch. */
export const owns = (owned, id, all = false) => all || (owned ?? FREE_IDS).includes(id);
/* Buying a car: the new purse and list, or null when it is owned, unknown or the purse is short. */
export function buyCar(owned, credits, id) {
  const c = CARS[id], have = cleanOwned(owned);
  if (!c || have.includes(id) || !(credits >= c.price)) return null;
  return { credits: credits - c.price, owned: cleanOwned([...have, id]) };
}
