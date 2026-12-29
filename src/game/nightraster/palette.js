/* =====================================================================
   NIGHT RASTER (Jay, 12 December 2026, picked from three Mode 7 ideas; built 14 December): Endless with the low chase camera, drawn the way the SNES drew F-Zero, at night; since 14 December by day and at dusk as well (TIMES).
   The ground is the 3D stage's own road and land, rendered small (about 240 px on the short side, raised from 130 after Jay played it) and blown up with hard pixels; the haze comes in steps with a 4 by 4 Bayer
   dither; every colour is cut to 32 levels a channel, as 15-bit colour was; the sky is a flat backdrop fixed to the horizon that slides sideways as the car turns.

   THIS FILE IS EVERY COLOUR AND EVERY NUMBER OF THE LOOK, in one place, so Jay can change the picture without reading the rest [all invented, for Jay, from the mock-ups on
   the design canvas of 12 December]. Nothing here is read by the sim.
   ===================================================================== */
import { isWet } from "../conditions.js";

export const NR = Object.freeze({
  /* the road and the land */
  asphalt: "#191d2b", line: "#4a5168", yellow: "#6b5626",
  catEye: "#ffe9a8", reflAmber: "#ffb020", reflRed: "#e2453a",
  land: "#0d131b", farm: "#ffd9a0", sodium: "#c9812a",
  /* the haze the far road melts into, and the backdrop's horizon */
  haze: "#141a30",
  /* the sky, raster bars from the top down to the horizon */
  sky: ["#060914", "#0a0f22", "#10152e", "#171a3a", "#1f1f45", "#2b264e", "#3a2f55"],
  star: "#cfe3ff", moon: "#f3efd8", moonShade: "#b9b49a",
  skylineFar: "#121731", skyline: "#090d19", window: "#ffcf6b", towerLight: "#ff3b30",
  /* the red light trails behind every car */
  trail: "#ff2a1a",
  /* the HUD */
  hud: Object.freeze({ panel: "rgba(10,14,28,0.75)", border: "#5d6b9a", ink: "#cfe3ff", dim: "#7f8bb0", amber: "#ffcc33", glow: "rgba(255,204,51,0.28)", green: "#2bd07a", red: "#e2453a", dark: "#0a0e1c" }),
});

/* THE THREE TIMES OF DAY in the raster look (Jay, 14 December: "I'd like to see the dusk and daytime return too"). Each Endless run is still day, dusk or night from its own seed, as every other
   screen is (daynight.js timeOf); the light itself is the stage's (three/stage.js LOOKS), these are the look's own colours. Night is NR above. Each time names:
     asphalt and its two specks, line, yellow, land: the road and the ground;
     haze: the far road's colour and the backdrop's foot;
     sky: raster bands top to horizon; star (null: none); disc and discShade (the moon by night, the sun by day and dusk); discAt [x, y, size] as shares of the strip; clouds (null: none);
     skylineFar, skyline, window (null: unlit), towerLight (null: none): the town on the horizon;
     landLights: the farm and town lights' share shown (0: off); trails: whether the red light trails show; lamp: a far car's tail-lamp colour (far.js);
     markReach: m out to which the cat's eyes and reflectors show (0: none, as by day they catch no light; beyond it they would run into the far traffic, Jay, 14 December);
     outline and outlineMix: the edge drawn round anything standing in front of what is behind it, and how strongly (a dark edge by day and dusk, a cool light one by night, when the cars themselves are dark). */
export const TIMES = Object.freeze({
  night: Object.freeze({
    asphalt: NR.asphalt, specks: ["#222739", "#141826"], line: NR.line, yellow: NR.yellow, land: NR.land, haze: NR.haze,
    sky: NR.sky, star: NR.star, disc: NR.moon, discShade: NR.moonShade, discAt: [0.065, 0.22, 0.07], clouds: null,
    skylineFar: NR.skylineFar, skyline: NR.skyline, window: NR.window, towerLight: NR.towerLight,
    landLights: 1, trails: true, lamp: "#ff7a6a", markReach: 150, outline: "#7d8cc0", outlineMix: 0.55,
  }),
  dusk: Object.freeze({
    asphalt: "#2e2936", specks: ["#3a3443", "#231f2a"], line: "#a497ad", yellow: "#b8873c", land: "#2b2431", haze: "#6e4a68",
    sky: ["#1b1736", "#2c2046", "#462955", "#6a3459", "#954658", "#c4624f", "#ee8c4b"], star: "#e8d8ff", disc: "#ffd07a", discShade: "#ffb25a", discAt: [0.05, 0.8, 0.11], clouds: "#7a3f5c",
    skylineFar: "#4a3352", skyline: "#211a2c", window: "#ffcf6b", towerLight: "#ff3b30",
    landLights: 0.6, trails: true, lamp: "#ff5a48", markReach: 100, outline: "#120c18", outlineMix: 0.7,
  }),
  day: Object.freeze({
    asphalt: "#525765", specks: ["#5f6472", "#454a57"], line: "#e4e8ef", yellow: "#d8a63c", land: "#4f7d3b", haze: "#a6bcd8",
    sky: ["#3a68c0", "#4778cb", "#5687d5", "#6897dd", "#7ca8e4", "#93b9ea", "#aecbef"], star: null, disc: "#fff6d2", discShade: "#fff6d2", discAt: [0.15, 0.2, 0.08], clouds: "#eef3fb",
    skylineFar: "#8aa0c0", skyline: "#62708c", window: null, towerLight: null,
    landLights: 0, trails: false, lamp: "#d0231a", markReach: 0, outline: "#121722", outlineMix: 0.75,
  }),
});
/* `time` as the stage spells it, any other value read as day, as three/stage.js setTime does. */
export const baseTime = (time) => { const t = typeof time === "string" ? time.split("|")[0] : "day"; return t === "night" || t === "dusk" ? t : "day"; };

/* THE SEASONS AND THE WEATHER in the raster look (conditions.js; Jay, 17 December: the road follows the real date and time) [invented, for Jay]. Summer is TIMES as it was.
   LAND: the ground's colour in each season at each time: spring a fresher green, fall brown and orange, winter snow (bluish by night, as snow under a dark sky is).
   OVERCAST (rain, snow, fog): the sky's bands, the haze and the backdrop's town are mixed toward the time's grey by `sky` (fog the most), and there is no sun, moon or star.
   WET (rain): the road darker and its lines duller; SLUSH (snow): the road a step lighter and the lines half buried. */
export const LAND = Object.freeze({
  spring: Object.freeze({ day: "#5c8f3f", dusk: "#2d2a2f", night: "#0e141b" }),
  fall: Object.freeze({ day: "#8a6a32", dusk: "#3a2a26", night: "#16130f" }),
  winter: Object.freeze({ day: "#dfe5ec", dusk: "#7a6a86", night: "#323b52" }),
});
export const GREY = Object.freeze({ day: "#8e98a6", dusk: "#4a3f52", night: "#14171f" });
export const OVERCAST = Object.freeze({ rain: 0.6, snow: 0.55, fog: 0.8, heavy: 0.75 });
export const WET = 0.35, SLUSH = 0.18;

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixed = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
/* Each mixture is worked out once: a dashboard (sixteen/skin.js) asks for the same few dozen with every picture. */
const MIXED = new Map();
export const mix = (a, b, t) => { const k = `${a}${b}${t}`; let c = MIXED.get(k); if (c === undefined) { if (MIXED.size > 2000) MIXED.clear(); MIXED.set(k, (c = mixed(a, b, t))); } return c; };

const looks = new Map();
/* A time ("day", "dusk", "night") gives TIMES's own look, exactly as before; a key "time|season|weather" (conditions.js lookKey) gives that time's look in that season and weather. */
export const timeLook = (time) => {
  const t = baseTime(time);
  if (typeof time !== "string" || !time.includes("|")) return TIMES[t];
  let L = looks.get(time);
  if (L) return L;
  const [, season, weather] = time.split("|"), B = TIMES[t], g = GREY[t], o = OVERCAST[weather] ?? 0;
  const land = LAND[season]?.[t] ?? B.land;
  L = { ...B, time: t, season, weather, land };
  if (o > 0) Object.assign(L, {
    sky: B.sky.map((c) => mix(c, g, o)), haze: mix(B.haze, g, o), star: null, disc: null, discShade: null, clouds: null,
    skylineFar: mix(B.skylineFar, g, o), skyline: mix(B.skyline, g, o * 0.7),
  });
  if (isWet(weather)) Object.assign(L, { asphalt: mix(B.asphalt, "#000000", WET), specks: B.specks.map((c) => mix(c, "#000000", WET)), line: mix(B.line, B.asphalt, 0.3) });
  if (weather === "snow" || season === "winter" && !isWet(weather)) Object.assign(L, { asphalt: mix(L.asphalt, land, SLUSH), specks: L.specks.map((c) => mix(c, land, SLUSH * 2)), line: mix(L.line, land, 0.25) });
  L = Object.freeze(L);
  looks.set(time, L);
  return L;
};

export const RASTER = Object.freeze({
  shortSide: 240,     // px: the internal picture's short side, about a Super NES screen's 224 to 256; the screen is a whole multiple of it in device px, at least 2. Was 130 until Jay played it (14 December): far cars and road were muddled
  lightCut: 0.85,     // of the haze a lamp cuts through at most, so far cars' lights read through it
  lightFrom: 0.5,     // the brightness (brightest channel, 0 to 1, the screen's) where a pixel starts to cut through
  lightTo: 0.9,       // and where it cuts through fully
  edgeK: 0.012,       // an edge is drawn where a pixel stands nearer than its neighbours' average by more than this share of its own depth: about a 5% jump in distance, so a car in front of the next car in a bunch
  edgeHaze: 0.4,      // and the haze takes away at most this share of the edge, so a bunch far ahead stays separate (0.6 until Jay's horizon screenshot, 14 December)
  markAlpha: 0.25,    // the alpha a lamp or reflector dot writes into the small picture, so the pass knows a light: it never takes an edge and cuts the haze fully
  spriteAlpha: 0.5,   // the alpha a far car's stand-in writes (far.js), so the pass knows one: it takes no edge of its own (the pass draws one round it) and cuts spriteHaze of the haze
  roadAlpha: 0.72, lineAlpha: 0.76, landAlpha: 0.8,   // the pavement, its painted lines and the land write their own (three/kit.js quiet), which the 16-bit look tells apart (sixteen/pass.js); to this look they are all leafAlpha's
  laidAlpha: 0.985,   // and what lies on them, a yard or a side road's snow (three/surroundings.js), for the same reason: to this look it is a thing like any other
  leafAlpha: 0.85,    // the alpha a tree writes (three/woods.js), so the pass outlines the woods against the sky and not every leaf
  tunnelAlpha: 0.93,  // the alpha a tunnel's inside writes (three/tunnel.js): the haze reaches it only as far as its mouth
  spriteHaze: 0.55,   // of the haze a far car's stand-in cuts through, so its paint still reads at the haze's far end
  farBelow: 6,        // internal px: a car narrower than this on the picture is drawn as its stand-in, a little car of pixels (far.js); nearer, its own body
  farMin: 5,          // internal px: the stand-in is at least this wide (a roof, a body, two lamps and a bumper need four rows), however far
  farMax: 7,          // and at most this wide, just over farBelow, so the change to the real body is a pixel
  trailFull: 80,      // m: a light trail is at full strength out to here
  trailGone: 160,     // and gone by here, so far trails don't run together into one red smear
  levels: 32,         // per colour channel, as the SNES's 15-bit colour
  hazeSteps: 6,       // the haze comes in this many hard steps, dithered between them
  skyRepeat: 2,       // the backdrop goes round the horizon this many times in a full turn: at 3 a phone held sideways had two moons in view
  skyShare: 0.42,     // of the internal picture's height: the backdrop's own height above the horizon
  catEyeEvery: 12,    // m between cat's eyes on a lane line
  reflectorEvery: 6,  // m between the reflectors at the road's edges
  trailS: 0.22,       // s of travel a light trail is long
  lights: 520,        // lights scattered on the land: farms and the street grids of small towns
});
