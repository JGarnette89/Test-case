/* =====================================================================
   DAY, DUSK OR NIGHT (slice 24 drew day or night; Jay, 4 December: "add a chance for a day or night map"; slice 27, 8 December: "Add a Dusk light level, so users get one of 3 each time"). Each round, highway drive, merge round
   and Endless run is drawn as one of the three, from its own seed, so the same seed always gives the same time. ONE PLACE decides it, this function, and every screen reads it. Drawing only: the sim is identical in all three.
   ===================================================================== */
/* The one unit draw is cut at two thresholds, a third each: night below the first, dusk below the second, day above [invented, for Jay]. (Slice 24's P_NIGHT, 0.35, is these two.) */
export const NIGHT_BELOW = 1 / 3, DUSK_BELOW = 2 / 3;

/* The seed's hash, as a number in [0, 1): a murmur-style finalizer, so seeds 1, 2, 3 ... (the pools' own) do not fall in runs. */
export function unitOf(seed) {
  let h = (Number(seed) | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const timeOf = (seed) => { const u = unitOf(seed); return u < NIGHT_BELOW ? "night" : u < DUSK_BELOW ? "dusk" : "day"; };

/* THE STRENGTH OF EVERY VEHICLE'S BEAM at each time: none by day, full at night, half of night's at dusk [invented, for Jay: 0.5]. Beams.js scales its alpha by this; nothing else reads the time. */
export const BEAM_STRENGTH = { day: 0, dusk: 0.5, night: 1 };

/* THE VIEW CONE'S FOG (highway.js drive, slice 21): a haze over the ground outside what the eye can see, darker than the ground of its own time so it still reads [invented, for Jay]. */
export const HAZE = { day: { rgb: "rgb(52,60,74)", alpha: 0.66 }, dusk: { rgb: "rgb(24,18,30)", alpha: 0.70 }, night: { rgb: "rgb(2,4,9)", alpha: 0.74 } };
