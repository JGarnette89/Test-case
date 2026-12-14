/* =====================================================================
   NIGHT RASTER (Jay, 12 December 2026, picked from three Mode 7 ideas; built 14 December): Endless with the low chase camera, drawn the way the SNES drew F-Zero, at night.
   The ground is the 3D stage's own road and land, rendered small (about 240 px on the short side, raised from 130 after Jay played it) and blown up with hard pixels; the haze comes in steps with a 4 by 4 Bayer
   dither; every colour is cut to 32 levels a channel, as 15-bit colour was; the sky is a flat backdrop fixed to the horizon that slides sideways as the car turns.

   THIS FILE IS EVERY COLOUR AND EVERY NUMBER OF THE LOOK, in one place, so Jay can change the picture without reading the rest [all invented, for Jay, from the mock-ups on
   the design canvas of 12 December]. Nothing here is read by the sim.
   ===================================================================== */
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

export const RASTER = Object.freeze({
  shortSide: 240,     // px: the internal picture's short side, about a Super NES screen's 224 to 256; the screen is a whole multiple of it in device px, at least 2. Was 130 until Jay played it (14 December): far cars and road were muddled
  lightCut: 0.85,     // of the haze a lamp cuts through at most, so far cars' lights read through it
  lightFrom: 0.5,     // the brightness (brightest channel, 0 to 1, the screen's) where a pixel starts to cut through
  lightTo: 0.9,       // and where it cuts through fully
  lampPx: 2,          // internal px: every vehicle's tail lamps are at least this big, however far, so a car far ahead is never under a pixel
  levels: 32,         // per colour channel, as the SNES's 15-bit colour
  hazeSteps: 6,       // the haze comes in this many hard steps, dithered between them
  skyRepeat: 3,       // the backdrop goes round the horizon this many times in a full turn
  skyShare: 0.42,     // of the internal picture's height: the backdrop's own height above the horizon
  catEyeEvery: 12,    // m between cat's eyes on a lane line
  reflectorEvery: 6,  // m between the reflectors at the road's edges
  trailS: 0.22,       // s of travel a light trail is long
  lights: 520,        // lights scattered on the land: farms and the street grids of small towns
});
