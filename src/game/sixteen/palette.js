/* =====================================================================
   THE 16-BIT LOOK (Jay, 24 December 2026: "Night raster was a huge addition to the game, are there any other rendering styles we can look at? I want something the evokes 1990s Japanese games, something out of the
   SNES era"; from pictures of three he picked "16-bit sprites"). The low camera's highway drawn as a console of about 1993 would have painted it: bright flat colours, a sky of heaped clouds over far mountains, ground
   in bands that run under the car, cars with an ink line round them, a night that is blue and clear, and the menus of a role-playing game. All of it original and built in code: no game's art, tracks, letters or signs.

   HOW IT DIFFERS FROM NIGHT RASTER, whose size of pixel, far cars (nightraster/far.js) and font it shares: no dither on what stands in the world, no film curve over the colours (a paint is its own colour), few tones
   on each thing, a clear night, no light trails.

   THIS FILE IS EVERY COLOUR AND NUMBER OF THE LOOK [all invented, for Jay, from the pictures he picked from]. Nothing here is read by the sim.
     sky: top to horizon. cloud: [light, middle, shade]. far and near: the two ranges of hills, [the lit face, the other, the snow on top or null]. disc: the sun or the moon, at discAt [x, y, size] of the strip.
     band: how much darker every other band of the land is. The rest is what nightraster/palette.js timeLook answers, so the world is dressed by the same code (nightraster/dress.js).
   ===================================================================== */
import { baseTime, mix, LAND } from "../nightraster/palette.js";
import { isWet } from "../conditions.js";

export const SIXTEEN = Object.freeze({
  day: Object.freeze({
    asphalt: "#6f7488", line: "#ffffff", yellow: "#ffd23a", land: "#46b03c", haze: "#bfe8f6", band: 0.86,
    sky: ["#1746c8", "#1f5fe0", "#2f7cf0", "#4a9af8", "#6cb6fb", "#93cffc", "#bfe8f6"], cloud: ["#ffffff", "#d6e4fb", "#9db6ea"],
    far: ["#a9c4f0", "#8aa6dc", "#ffffff"], near: ["#5f9f8e", "#457c80", null], disc: null, discAt: null, star: null,
    outline: "#14183c", skylineFar: "#a3bce8", skyline: "#7f9ad2", window: "#e8f4ff", towerLight: null,
  }),
  dusk: Object.freeze({
    asphalt: "#5d4f7a", line: "#ffe9d2", yellow: "#ffb52e", land: "#6a7a3a", haze: "#ffb27a", band: 0.88,
    sky: ["#2b1c6e", "#50288c", "#8a3398", "#c8408a", "#f2606c", "#ff8c58", "#ffb868"], cloud: ["#ffd9a8", "#f58a86", "#a04a94"],
    far: ["#a4508c", "#7e3a80", "#ffb48c"], near: ["#5a3270", "#40245c", null], disc: "#fff2b8", discAt: [0.05, 0.74, 0.13], star: null,
    outline: "#1c1038", skylineFar: "#93458c", skyline: "#4c2a66", window: "#ffe07a", towerLight: "#ff4a4a",
  }),
  night: Object.freeze({
    asphalt: "#3a4488", line: "#c8daff", yellow: "#ffc23a", land: "#1e5a5c", haze: "#3a4aa8", band: 0.84,
    sky: ["#080a38", "#0c1050", "#141a6c", "#1e2886", "#2c3a9c", "#4050b0", "#5c68c0"], cloud: ["#6474cc", "#4656b0", "#2c3890"],
    far: ["#3c4aa4", "#2c3888", "#aebcf4"], near: ["#202a6c", "#182058", null], disc: "#fff8d0", discAt: [0.06, 0.24, 0.09], star: "#ffffff",
    outline: "#060828", skylineFar: "#28348a", skyline: "#141b54", window: "#ffe066", towerLight: "#ff4a4a",
  }),
});
export const PICTURE = Object.freeze({
  shortSide: 240,                                    // px: the small picture's short side, Night Raster's own
  levels: 32,                                        // per colour channel, as 15-bit colour
  tones: 6, leafTones: 5,                            // brightnesses a painted thing, and a tree, is drawn in
  steps: 6,                                          // the haze comes in this many
  under: 0.14,                                       // of the sky strip's height: how far below the horizon what stands on it is still seen
  snow: 0.84,                                        // how bright a white ground is drawn, of the light on it
  bandM: 9,                                          // m of road and land to a band
  lit: { day: 0.36, dusk: 0.2, night: 0.27 },        // how strong the light on level ground is, as a share of the smooth look's day: the pass divides it out again, so this says what a lamp's light counts for against it. No higher
                                                     // than this, or white paint is cut off at the small picture's eight bits and changes colour: in a low sun it turned green
  glow: { day: 0.4, dusk: 0.12, night: 0.14 },        // the lamps' soft glows, as a share of their own
  beam: { day: 0.4, dusk: 0.35, night: 0.85 },         // and the headlights' light on the road
  beamTint: [1.1, 1, 0.72],                          // as it is seen, once the hour's colour is divided out
  outOf: { ground: 0.88, rest: 0.3 },                 // how much of the hour's own colour is divided out: most of it from the ground, so the palette's colour stands; less from everything else, so an evening is warm on a car
  tunnel: 1.6,                                       // times the tunnels' own light, which was set for the film curve this look leaves out
  inTunnel: 5.5,                                     // and what those lamps count for on a car
  glowIn: 0.35,                                      // and of a glow in there, how much is left: nothing in a tunnel has the hour's light divided out
  halo: 0.7, haloSteps: 5,                           // the glow round a lamp (three/bloom.js), as a share of the smooth look's, and in how many rings it falls away
  mirrorPx: 1.5,                                     // CSS px to a pixel in the rear-view mirror
});

const WHITE = { day: "#f4f9ff", dusk: "#ffdcdc", night: "#b4c6ff" };   // new snow in the hour's light, on a road as on the land
const SNOW = { day: "#e4ecfa", dusk: "#c8a8d0", night: "#7484c8" }, GREYS = { day: "#a8b4c8", dusk: "#8a6a90", night: "#2c3468" }, OVER = { rain: 0.5, heavy: 0.65, snow: 0.45, fog: 0.75 };
const got = new Map();
/* The look for a time ("day", "dusk", "night") or a key "time|season|weather" (conditions.js lookKey). */
export function sixteenLook(key) {
  let L = got.get(key); if (L) return L;
  const t = baseTime(key), B = SIXTEEN[t], [, season, weather] = String(key).split("|"), o = OVER[weather] ?? 0, g = GREYS[t], grey = (c, k = o) => (c ? mix(c, g, k) : null);
  L = { ...B, time: t, snow: WHITE[t], specks: null, landLights: 0, trails: false, markReach: 0 };
  if (season === "winter") L.land = SNOW[t]; else if (season === "fall") L.land = mix(B.land, LAND.fall[t], 0.7); else if (season === "spring") L.land = mix(B.land, "#8ad848", 0.25);
  if (o) Object.assign(L, { sky: B.sky.map((c) => grey(c)), haze: grey(B.haze), disc: null, star: null, cloud: B.cloud.map((c) => grey(c, o * 0.8)), far: B.far.map((c) => grey(c)), near: B.near.map((c) => grey(c)), skylineFar: grey(B.skylineFar), skyline: grey(B.skyline, o * 0.7) });
  if (isWet(weather)) L.asphalt = mix(B.asphalt, "#101838", 0.35);
  L = Object.freeze(L); got.set(key, L); return L;
}
