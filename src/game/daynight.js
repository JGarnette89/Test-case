/* =====================================================================
   DAY OR NIGHT (slice 24; Jay, 4 December: "add a chance for a day or night map"). Each round, highway drive, merge round and Endless run is drawn as day or night, from its own seed, so the same
   seed always gives the same time. ONE PLACE decides it, this function, and every screen reads it. Drawing only: the sim is identical by day and by night.

   Replaces the dusk the 3D look had always been drawn in: the time of day is now a draw.
   ===================================================================== */
export const P_NIGHT = 0.35;   // the chance a drawn scene is at night [invented, for Jay]

/* The seed's hash, as a number in [0, 1): a murmur-style finalizer, so seeds 1, 2, 3 ... (the pools' own) do not fall in runs. */
export function unitOf(seed) {
  let h = (Number(seed) | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const timeOf = (seed) => (unitOf(seed) < P_NIGHT ? "night" : "day");
