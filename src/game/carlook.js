/* =====================================================================
   HOW THE FIFTEEN CARS LOOK IN THE CLASSIC LOOK (slice 26; src/game/three/actors.js is the 3D look's half). Jay, 6 December: three cars a tier "that each look different".
   A SHAPE CUE PER LEAD: speed, a rear wing on two struts; braking, a taller and boxier cabin (a roof slab over today's); handling, an open top (a dark cockpit let into the roof, a roll hoop behind it).
   EVERY CUE IS DRAWN INSIDE TODAY'S CAR'S FOOTPRINT, 4.5 by 1.8 m: the sim's contact body is that size, and a part drawn outside it would show a hit that did not happen or hide one that did (CLAUDE.md item 6).
   `CUES` is the one table of the parts, in the car's own frame (forward, right, up from the road), and a check reads it: nothing may leave the footprint. The 3D look builds the same parts from `cueParts`.
   The shared renderer (iso/draw.js) is not changed, so its cabin is today's whatever the car is: the speed cars' lower roof is the 3D look's alone [invented, for Jay].
   ===================================================================== */
export const CAR_L = 4.5, CAR_W = 1.8;   // today's car's footprint, restated from the sim's contact body (sim/traffic.js VEHICLES.car)
/* The classic renderer's own body and cabin (iso/draw.js BODY, CABIN): the cabin's top is at 1.37 m, centred 0.25 m behind the middle. */
const ROOF_Z = 1.37;
/* The parts per lead: { f, r, z } the centre in the car's frame, { l, w, h } the size, and `dark` where the part is glass or the cockpit's void rather than paint. */
export const CUES = Object.freeze({
  speed: [
    { f: -1.9, r: 0, z: 1.02, l: 0.4, w: 1.64, h: 0.05 },
    { f: -1.9, r: 0.55, z: 0.86, l: 0.08, w: 0.08, h: 0.3 },
    { f: -1.9, r: -0.55, z: 0.86, l: 0.08, w: 0.08, h: 0.3 },
  ],
  braking: [
    { f: -0.25, r: 0, z: ROOF_Z + 0.12, l: 2.5, w: 1.7, h: 0.24 },
  ],
  handling: [
    { f: -0.25, r: 0, z: ROOF_Z + 0.005, l: 1.5, w: 1.15, h: 0.03, dark: true },
    { f: -0.95, r: 0, z: ROOF_Z + 0.18, l: 0.1, w: 1.1, h: 0.36 },
  ],
});

const FACES = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
const PT = [0, 0];
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))); return `#${[c(16), c(8), c(0)].map((x) => x.toString(16).padStart(2, "0")).join("")}`; };
/* One box, as iso/draw.js paintBox draws one: the faces toward the eye, far to near, the top lightest. */
function paintCue(ctx, view, b, colour) {
  const e = view.eye, shown = [];
  for (let fi = 0; fi < FACES.length; fi++) {
    const f = FACES[fi], i0 = 3 * f[0], i1 = 3 * f[1], i2 = 3 * f[2], i3 = 3 * f[3];
    const ux = b[i1] - b[i0], uy = b[i1 + 1] - b[i0 + 1], uz = b[i1 + 2] - b[i0 + 2], vx = b[i2] - b[i0], vy = b[i2 + 1] - b[i0 + 1], vz = b[i2 + 2] - b[i0 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * e.x + ny * e.y + nz * e.z <= 0) continue;
    shown.push({ f, key: view.key((b[i0] + b[i1] + b[i2] + b[i3]) / 4, (b[i0 + 1] + b[i1 + 1] + b[i2 + 1] + b[i3 + 1]) / 4, (b[i0 + 2] + b[i1 + 2] + b[i2 + 2] + b[i3 + 2]) / 4), top: fi === 0 });
  }
  shown.sort((p, q) => p.key - q.key);
  for (const { f, top } of shown) {
    ctx.beginPath();
    f.forEach((ci, i) => { view.into(b[3 * ci], b[3 * ci + 1], b[3 * ci + 2], PT); i ? ctx.lineTo(PT[0], PT[1]) : ctx.moveTo(PT[0], PT[1]); });
    ctx.closePath(); ctx.fillStyle = shade(colour, top ? 1 : 0.78); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,0.30)"; ctx.lineWidth = 1; ctx.stroke();
  }
}

/* A part's eight corners in the world, in iso/draw.js's order (the bottom four, then the top four): the car's frame (forward, right, up) turned by the heading, right of travel being (-sin, cos) in plan. */
const CORNER = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
export function cornersOf(at, deg, p) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), out = new Float64Array(24);
  for (let i = 0; i < 8; i++) {
    const F = p.f + (CORNER[3 * i] * p.l) / 2, R = p.r + (CORNER[3 * i + 1] * p.w) / 2;
    out[3 * i] = at.x + F * c - R * s; out[3 * i + 1] = at.y + F * s + R * c; out[3 * i + 2] = at.z + p.z - p.h / 2 + CORNER[3 * i + 2] * p.h;
  }
  return out;
}

/* The cue of lead `lead` for the player's car `a` (x, y, z, heading), painted over what drawFrame drew. `rotDeg` is the view's rotation, as drawFrame quantises the heading relative to it. */
export function paintCarCue(ctx, view, a, lead, colour, rotDeg = 0) {
  const parts = CUES[lead];
  if (!parts) return;
  const deg = Math.round((a.heading + rotDeg) / 11.25) * 11.25 - rotDeg, at = { x: a.x, y: a.y, z: a.z ?? 0 };
  for (const p of parts) paintCue(ctx, view, cornersOf(at, deg, p), p.dark ? "#1b1f27" : p.z > ROOF_Z - 0.01 ? colour : shade(colour, 0.55));
}
