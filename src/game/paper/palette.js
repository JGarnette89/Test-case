/* =====================================================================
   THE PAPER LOOK (Jay, 1 January 2027: "Give me a look like we're leaning into a parappa the rapper universe a bit more"). Flat paper cutouts standing in a round world: every car is a card with a white edge and a fat ink line, trees and
   giant flowers are stickers on sticks, the land is crayon, the sky is torn paper with a sun that has a face, and all of it bops to one beat. Only that way of drawing is taken: no character, name, lettering or design of any other game's
   is in it, and all of it is painted here in code.

   It stands where Night Raster's pass and the 16-bit look's do (three/stage.js), is dressed by the same code (nightraster/dress.js) and gives that code the same words for its colours.
   THIS FILE IS EVERY COLOUR AND NUMBER OF THE LOOK [all invented, for Jay]. Nothing here is read by the sim.
   ===================================================================== */
import { baseTime, mix } from "../nightraster/palette.js";
import { isWet } from "../conditions.js";

export const TIMES = Object.freeze({
  day: Object.freeze({
    asphalt: "#8d86c4", line: "#ffffff", yellow: "#ffd400", land: "#a4e03c", laid: "#ffc27a", haze: "#ffe9a6", ink: "#2b1452", paper: "#ffffff",
    sky: ["#ffe9a6", "#a8f0e0", "#62dcf2", "#38bdf5", "#2b9cf0", "#2a7ee6"], cloud: ["#ffffff", "#ffd1e6"], sun: ["#ffd21f", "#ff8a1f"], stars: 0,
    shade: [0.66, 0.56, 0.90], beam: "#ffee7a", hills: ["#6fd36a", "#ff9ec4"],
  }),
  dusk: Object.freeze({
    asphalt: "#7a5aa8", line: "#fff1d0", yellow: "#ffc400", land: "#d9a63a", laid: "#ff9a6a", haze: "#ffb35c", ink: "#31104a", paper: "#fff6e6",
    sky: ["#ffb35c", "#ff8a5c", "#ff5f86", "#d84aa8", "#8f3fc0", "#5a34ae"], cloud: ["#ffe0a8", "#ff9ab8"], sun: ["#ffe14a", "#ff5a3c"], stars: 0.3,
    shade: [0.64, 0.50, 0.86], beam: "#ffe97a", hills: ["#b04a9a", "#ff8a5c"],
  }),
  night: Object.freeze({
    asphalt: "#4a3a96", line: "#e6dcff", yellow: "#ffce2e", land: "#1f8a86", laid: "#7a4ab0", haze: "#7a4ac8", ink: "#12062e", paper: "#f4ecff",
    sky: ["#7a4ac8", "#5a38b8", "#40299e", "#2e1f86", "#21176c", "#170f56"], cloud: ["#9a7ae8", "#6a4ad0"], sun: ["#fff3b0", "#c8b8ff"], stars: 1,
    shade: [0.66, 0.56, 0.92], beam: "#ffec80", hills: ["#2a5fb0", "#8a3fb0"],
  }),
});
const LAND = { spring: { day: "#b6ea5a" }, fall: { day: "#ffb03a", dusk: "#e0803a", night: "#8a5a8a" }, winter: { day: "#f2f6ff", dusk: "#e2c4ea", night: "#8a92dc" } };
const GREY = { day: "#b4b0d8", dusk: "#8a6a9e", night: "#3c3274" }, OVER = { rain: 0.5, heavy: 0.68, snow: 0.45, fog: 0.75 };

export const PICTURE = Object.freeze({
  shortSide: 620,                                    // px: the picture's short side; the screen's own where that is smaller
  tones: 3.5, sat: 1.55,                             // brightnesses a wall is drawn in, and how much stronger its colour is
  steps: 5,                                          // the haze comes in this many
  carMark: 0.62, cardMark: 0.38,                     // what a car and a tree write into the alpha, among nightraster/palette.js RASTER's
  edge: 40, edgeMost: 3.6, pen: 150, penMost: 2.5,    // px at a metre off of a car's white edge, and the widest; and of the ink line
  boil: 1.5, boilRate: 7,                            // px a line wanders, and how often a second it is drawn again
});

/* The colours of the houses: each wall takes one by its own colour. */
export const WALLS = ["#ff6f91", "#ffc53d", "#3fc9c0", "#ff8f3c", "#8f7bf0", "#5cc8ff", "#f4f0e0"];
/* ...as linear GLSL vec3s, for three/kit.js */
export const wallsGLSL = () => WALLS.map((h) => `vec3(${[1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); }).join(", ")})`);

const looks = new Map();
/* A key "time|season|weather" as nightraster/palette.js timeLook takes it; the answer has its words too, so nightraster/dress.js can dress the world by it. */
export function paperLook(key) {
  let L = looks.get(key); if (L) return L;
  const t = baseTime(key), B = TIMES[t], [, season = "summer", weather = "clear"] = String(key).split("|"), o = OVER[weather] ?? 0, g = GREY[t];
  L = { ...B, time: t, season, weather, land: LAND[season]?.[t] ?? B.land, over: o, specks: null, markReach: 0, landLights: 0, trails: false, lamp: "#ff3b30", outline: B.ink };
  if (o) Object.assign(L, { sky: B.sky.map((c) => mix(c, g, o)), haze: mix(B.haze, g, o), cloud: B.cloud.map((c) => mix(c, g, o * 0.6)), stars: 0 });
  if (isWet(weather)) Object.assign(L, { asphalt: mix(B.asphalt, "#3a2f8a", 0.3) });
  if (season === "winter") Object.assign(L, { asphalt: mix(L.asphalt, L.land, weather === "snow" ? 0.35 : 0.15) });
  L = Object.freeze(L); looks.set(key, L); return L;
}
