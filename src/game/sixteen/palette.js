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
  shortSide: 160,                                    // px: the small picture's short side. It was Night Raster's 240 until Jay set the two side by side (26 December: "Could you tell which is which just by looking?")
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
  lampHue: [1.09, 0.97, 0.76], hued: 0.65,            // a tunnel is seen by its lamps alone: how far its lining and road are drawn in their hue, or its greys came out green beside a dusk's land
  tunnel: 1.6,                                       // times the tunnels' own light, which was set for the film curve this look leaves out
  inTunnel: 5.5,                                     // and what those lamps count for on a car
  glowIn: 0.35,                                      // and of a glow in there, how much is left: nothing in a tunnel has the hour's light divided out
  halo: 0.7, haloSteps: 5,                           // the glow round a lamp (three/bloom.js), as a share of the smooth look's, and in how many rings it falls away
  stood: { day: 1.3, dusk: 1.1, night: 0.74 },        // how bright what is built is drawn, of the light it has: walls are in their own shade half the day, and a downtown sank to one dark purple
  field: { day: 1, dusk: 0.88, night: 0.46 },          // and a field of corn or wheat, and gravel: a ripe one shone yellow at midnight
  shine: { day: 0.1, dusk: 0.07, night: 0.035 }, shineOf: 0.12,                                    // the most of a lamp's light a wet road gives back, 0 to 1 before the screen's curve, and what share of it to begin with: in a few colours a whole one was a flat red patch
  treeMark: 0.42,                                    // the alpha a painted tree writes (sprites.js): a sprite, like nightraster/palette.js spriteAlpha, but in the land's haze and not the traffic's
  nearMark: 0.47,                                    // the alpha a vehicle close by writes, whose model is drawn and not its picture: it gets its ink line from the pass
  flatMark: 0.48, dull: [0.4, 0.49],                 // and a sprite's paint, against its lamps that are on, which keep spriteAlpha: a white truck glowed at dusk as if it were lit
  paintMs: 2.5,                                      // ms a frame for painting it all again when the weather turns in a run
  mirrorPx: 2,                                       // CSS px to a pixel in the rear-view mirror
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

/* A COLOUR OF NOON as the hour, the season's light and the weather have it: what is painted once (art.js, sky.js's sheets) and the set below are given by day alone. `key` as sixteenLook's. */
const HOUR = { day: { by: [1, 1, 1], to: "#ffffff", k: 0 }, dusk: { by: [0.86, 0.62, 0.66], to: "#5a2f70", k: 0.2 }, night: { by: [0.3, 0.42, 0.62], to: "#141c5c", k: 0.22 } };
export function grade(c, key) {
  const t = baseTime(key), H = HOUR[t], o = OVER[String(key).split("|")[2]] ?? 0, v = [1, 3, 5].map((i, j) => Math.round(parseInt(c.slice(i, i + 2), 16) * H.by[j]).toString(16).padStart(2, "0")).join("");
  return mix(mix(`#${v}`, H.to, H.k), GREYS[t], o * 0.35);
}
/* THE COLOURS A PICTURE IS MADE OF (Jay, 26 December, of pictures with fewer: "All three changes"): every pixel of the world is the nearest of these, in ramps of a few as a console's palettes were; the cars, the trees and the signs have
   ramps of their own, as its sprites had (art.js, photo.js). By day; `coloursOf` adds what the look itself is painted in. */
export const COLOURS = [
  "#101028", "#282850", "#484878", "#6c70a0", "#949cc4", "#c0c8e4", "#e4ecf8", "#ffffff",            // ink to white, bluish
  "#383444", "#565468", "#6e6e84", "#80829a", "#a6a8b8",                                               // the road
  "#5468b4", "#7c94dc", "#b0c4f4",                                                                      // far peaks
  "#0c3a34", "#14603c", "#209048", "#48b838", "#84dc40", "#c8f464",                                    // leaves and grass
  "#0c4048", "#187068", "#30a07c", "#74d4a0", "#b0f0bc",                                               // spruce and mint
  "#1838b0", "#2060e0", "#3c8cf4", "#70b8fc", "#a4dcfc", "#d0f4fc",                                    // the sky
  "#501830", "#981c38", "#e03038", "#fc6c50", "#fca880",                                               // reds
  "#6c2c2c", "#9c4838", "#c46c4c", "#e09c74",                                                          // brick
  "#26405c", "#3c6484", "#5c90ac", "#94c0d0",                                                          // glass
  "#584838", "#847054", "#b09c78", "#d8c8a4", "#f0e8d0",                                               // stone and concrete
  "#905020", "#c88030", "#f4b838", "#fce468", "#fcf8c0",                                               // earth to yellow
  "#5c1c60", "#9838a0", "#d878d8",                                                                      // violet
];
const BORED = ["#2c2a34", "#4c4440", "#6c6054", "#948470", "#bca684", "#e4cc9c", "#fcecc0"];   // a tunnel's lining and road under its own lamps, at any hour
const LAMPS = ["#ffffff", "#ffe066", "#ff4a4a", "#ffb030"];   // what shines by itself, at any hour
export function coloursOf(key) {
  const L = sixteenLook(key), own = [L.asphalt, L.line, L.yellow, L.land, mix(L.land, "#000000", 0.18), mix(L.land, "#000000", 0.38), mix(L.land, "#ffffff", 0.14), mix(L.asphalt, "#000000", 0.16), mix(L.asphalt, "#ffffff", 0.08), L.haze, L.outline, L.snow, mix(L.snow, "#000000", 0.12), ...L.sky, ...L.cloud, L.skyline, L.skylineFar, L.window];
  const lit = L.time === "day" ? [] : ["#a6a8b8", "#48b838", "#9c4838", "#e09c74", "#5c90ac", "#b09c78", "#f0e8d0", "#c88030", "#f4b838", "#e03038", "#c0c8e4"].map((c) => mix(grade(c, key), c, 0.4));   // what a lamp's light, or the last of the sun, still shows of a wall or a field
  const wet = isWet(String(key).split("|")[2]) ? ["#ff4a4a", "#ffd890"].flatMap((c) => [0.2, 0.4].map((k) => mix(L.asphalt, c, k))) : [];   // and a lamp in a wet road
  return [...new Set([...COLOURS.map((c) => grade(c, key)), ...lit, ...wet, ...own.map((c) => (c.startsWith("#") ? c : `#${c}`)), ...BORED, ...LAMPS])];
}
