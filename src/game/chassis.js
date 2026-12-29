/* =====================================================================
   WHAT EACH CAR IS UNDERNEATH (Jay, 27 December 2026: "Exhausts on every car"): where its wheels, its engine and its tailpipes are, and how its exhaust runs from one to the other. Pure data, no three; the shapes built from it are
   three/exhaustparts.js and three/underbody.js, the words exhaust.js.
   MEASURED [M, 27 December, from the models in heroes.glb as the garage draws them, m from the car's middle]: `tail` and `nose` its ends, `xf` and `xr` the axles, `r` the wheel's radius, `ride` the floor's height, `half` the body's half
   width, `bay` the free half width between the wheels, `tips` each tailpipe's distance to the right, `tipR` and `tipY` its size and height.
   ENGINE: the model's own type (tools/blender/hero_*.py `motor`), where it sits, and what feeds it (`air`: none, one turbo, two, a blower). The types are the ones the garage already names; no real car's drawings are copied (CAR-DESIGN.md).
   `out`: how the pipes end. "own": each pipe has its own can beside the rear axle; "cross": one can across the tail takes them all; "side": along the sills, ahead of the rear wheels. `axle` a live one, or each wheel sprung alone.
   ===================================================================== */
const ROWS = {
  /*            tail    nose   xf     xr      r     ride   half  bay   motor  sits    air       drive  axle    out      tips                       tipR   tipY */
  hatch:       [-2.253, 2.25, 1.312, -1.238, 0.310, 0.136, 0.89, 0.60, "v8", "front", null, "rwd", "live", "own", [-0.4, 0.4], 0.032, 0.366],
  fastback:    [-2.25, 2.25, 1.350, -1.350, 0.330, 0.146, 0.88, 0.59, "v6", "front", "twin", "rwd", "live", "own", [-0.38, 0.38], 0.030, 0.404],
  stingray:    [-2.27, 2.25, 1.191, -1.299, 0.310, 0.126, 0.87, 0.60, "v8", "front", null, "rwd", "free", "own", [-0.3, 0.3], 0.028, 0.35],
  wingedhatch: [-2.25, 2.25, 1.370, -1.370, 0.320, 0.146, 0.90, 0.59, "v8", "front", null, "rwd", "live", "own", [-0.38, 0.38], 0.036, 0.386],
  cobra:       [-2.116, 2.10, 1.122, -1.168, 0.300, 0.116, 0.83, 0.57, "v8", "front", null, "rwd", "free", "side", [-0.86, 0.86], 0.040, 0.166],
  hellcat:     [-2.255, 2.26, 1.429, -1.371, 0.350, 0.135, 0.90, 0.57, "v8", "front", "blower", "rwd", "free", "own", [-0.42, 0.42], 0.042, 0.404],
  gt:          [-2.257, 2.25, 1.120, -1.321, 0.330, 0.116, 0.90, 0.54, "v10", "front", null, "rwd", "free", "cross", [-0.1, 0.1], 0.036, 0.326],
  longtail:    [-2.257, 2.25, 1.350, -1.449, 0.330, 0.108, 0.88, 0.55, "v8", "mid", null, "rwd", "free", "cross", [-0.07, 0.07], 0.048, 0.307],
  wagon:       [-2.075, 2.08, 1.207, -1.363, 0.325, 0.156, 0.88, 0.61, "i4", "across", null, "fwd", "beam", "own", [0.36], 0.030, 0.384],
  estate:      [-2.19, 2.19, 1.398, -1.222, 0.320, 0.131, 0.85, 0.60, "i4", "front", null, "rwd", "free", "own", [0.3, 0.38], 0.030, 0.384],
  quattro:     [-2.22, 2.22, 1.143, -1.437, 0.320, 0.155, 0.85, 0.60, "i5", "front", "single", "awd", "free", "own", [0.4], 0.036, 0.405],
  bigbrake:    [-2.225, 2.23, 1.492, -1.218, 0.320, 0.126, 0.86, 0.58, "i4", "front", null, "rwd", "free", "own", [0.3, 0.38], 0.032, 0.403],
  midengine:   [-2.152, 2.15, 1.211, -1.089, 0.320, 0.127, 0.83, 0.57, "f6", "rear", null, "rwd", "free", "cross", [-0.3, 0.3], 0.034, 0.345],
  countach:    [-2.105, 2.10, 1.102, -1.378, 0.320, 0.097, 0.84, 0.54, "v12", "mid", null, "rwd", "free", "cross", [-0.24, -0.14, 0.14, 0.24], 0.030, 0.305],
  airbrake:    [-2.21, 2.21, 1.230, -1.220, 0.330, 0.096, 0.87, 0.54, "v8", "mid", "twin", "rwd", "free", "cross", [-0.09, 0, 0.09], 0.034, 0.306],
  mclarenf1:   [-2.182, 2.18, 1.462, -1.257, 0.330, 0.096, 0.87, 0.54, "v12", "mid", null, "rwd", "free", "cross", [0], 0.052, 0.306],
  citycar:     [-2.1, 2.1, 1.22, -1.18, 0.300, 0.135, 0.855, 0.60, "i4", "front", null, "rwd", "live", "own", [0.34], 0.030, 0.365],
  miata:       [-2.005, 2.0, 1.199, -1.091, 0.290, 0.116, 0.845, 0.60, "i4", "front", null, "rwd", "free", "own", [0.3], 0.028, 0.325],
  sportsedan:  [-2.225, 2.23, 1.353, -1.207, 0.330, 0.145, 0.86, 0.60, "i4", "across", "single", "awd", "free", "own", [0.36], 0.040, 0.404],
  widebody:    [-2.2, 2.2, 1.300, -1.270, 0.330, 0.145, 0.85, 0.59, "f4", "front", "single", "awd", "free", "own", [0.4], 0.040, 0.404],
  rx7:         [-2.155, 2.15, 1.308, -1.122, 0.320, 0.117, 0.84, 0.58, "r2", "front", "single", "rwd", "free", "cross", [-0.12, 0.12], 0.036, 0.326],
  roadster:    [-2.25, 2.25, 1.359, -1.251, 0.330, 0.135, 0.86, 0.57, "i6", "front", "single", "awd", "free", "own", [0.38], 0.044, 0.394],
  supra:       [-2.255, 2.25, 1.250, -1.290, 0.330, 0.116, 0.86, 0.58, "i6", "front", "single", "rwd", "free", "own", [0.36], 0.042, 0.345],
  aero:        [-2.207, 2.20, 1.161, -1.368, 0.320, 0.107, 0.86, 0.57, "v6", "mid", null, "rwd", "free", "cross", [-0.28, 0.28], 0.034, 0.306],
};
const KEYS = ["tail", "nose", "xf", "xr", "r", "ride", "half", "bay", "motor", "sits", "air", "drive", "axle", "out", "tips", "tipR", "tipY"];
export const CHASSIS = Object.freeze(Object.fromEntries(Object.entries(ROWS).map(([id, row]) => [id, Object.freeze({ id, ...Object.fromEntries(KEYS.map((k, i) => [k, row[i]])) })])));

/* How far the engine stands ahead of (or behind) where the Kestrel's stands to its front axle, m [D: hero_*.py engine_x]: an engine out ahead of the axle, or one set back behind it. */
export const SET = Object.freeze({ gt: -0.17, cobra: -0.4, rx7: -0.31, quattro: 0.16, widebody: 0.13 });

/* THE ENGINE TYPES: `rows` of cylinders (one bank, or two at `lean` from upright, radians), `n` in each, `pitch` m between them, `len` m from the bell housing's face to the pulleys [D: hero_engines.py ENGINES, whose sizes these follow]. `ring`: how much
   higher than an inline four's its pipes ring (exhaust.js `body`) [invented, for Jay's ear: a V8 sits lower, a V12 and a rotary higher]. */
export const MOTORS = Object.freeze(Object.fromEntries(Object.entries({
  i4: { kind: "inline", n: 4, lean: 0, pitch: 0.088, len: 0.515, ring: 1 },
  i5: { kind: "inline", n: 5, lean: 0, pitch: 0.088, len: 0.603, ring: 0.9 },
  i6: { kind: "inline", n: 6, lean: 0, pitch: 0.088, len: 0.691, ring: 1.08 },
  v6: { kind: "v", n: 3, lean: Math.PI / 6, pitch: 0.105, len: 0.455, ring: 1.04 },
  v8: { kind: "v", n: 4, lean: Math.PI / 4, pitch: 0.105, len: 0.56, ring: 0.8 },
  v10: { kind: "v", n: 5, lean: Math.PI / 4, pitch: 0.105, len: 0.665, ring: 0.92 },
  v12: { kind: "v", n: 6, lean: Math.PI / 6, pitch: 0.1, len: 0.74, ring: 1.14 },
  f4: { kind: "flat", n: 2, lean: Math.PI / 2, pitch: 0.12, len: 0.42, ring: 0.92 },
  f6: { kind: "flat", n: 3, lean: Math.PI / 2, pitch: 0.115, len: 0.53, ring: 1.05 },
  r2: { kind: "rotary", n: 2, lean: 0, pitch: 0.12, len: 0.36, ring: 1.3 },
}).map(([k, v]) => [k, Object.freeze(v)])));
/* Two banks make two pipes; everything else one. */
export const twoPipes = (id) => { const c = CHASSIS[id]; return !!c && ["v", "flat"].includes(MOTORS[c.motor].kind) && !(c.motor === "f4"); };
/* Two turbos on one side of an engine in a row, one to each half of its cylinders: its card says twin, it sounds as two (sound.js airOf) and shows two (three/headers.js, enginebay.js). */
export const PAIR = Object.freeze(["roadster"]);
