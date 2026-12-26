/* =====================================================================
   WHAT STANDS OUT FROM A WALL, AND ROCK WITH A SHAPE (Jay, 26 December 2026: "Everything is missing a certain bulk and presence"). facade.js gives a wall depth inside its outline; this gives the outline: ledges, cornices, a parapet
   round a roof and what stands on it, the slabs of balconies, fins, fire escapes; a barrier's real section and a guardrail's; a rock cut broken the way blasting breaks it; boulders; and the rough growth at the edge of a wood.
   Built in code into the kit's own pour (kit.js), near the road only: a few hundred triangles a building, in the pieces of road that are drawn only near the camera (places.js CHUNK). Every size [invented, from the real things].
   ===================================================================== */
import { box, bar, drum, LAYER, SKINS, mixHex, pointIn } from "./kit.js";

/* A band all round a box w by l: `out` m proud of it, from y up `h` */
export function ring(P, f, y, w, l, out, h, hex, { skin = "plain", over = 0, top = true, under = true, toward = 0 } = {}) {   // its face, its underside and, where it can be looked down on, its top: what is inside the wall is never poured
  const S = SKINS[skin], L = LAYER[skin], O = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (k, y1, a) => pointIn(f, O[k][0] * (w / 2 + a), y1, O[k][1] * (l / 2 + a));
  for (let k = 0; k < 4; k++) {   // `toward`: only the front (-z) and the end a driver comes up to
    if (toward && k !== 0 && k !== (toward > 0 ? 1 : 3)) continue; const n = (k + 1) % 4, d = (k % 2 ? l : w) + 2 * out; P.quad(at(n, y, out), at(k, y, out), at(k, y + h, out), at(n, y + h, out), hex, L, 0, 0, d / S.w, h / S.h, null, 0, 0, [0.6, h + over, 0.6 + h, over]);
    if (out > 0.1 && under) P.quad(at(k, y, out), at(n, y, out), at(n, y, -0.02), at(k, y, -0.02), mixHex(hex, 0x000000, 0.2)); if (top) P.quad(at(k, y + h, out), at(n, y + h, out), at(n, y + h, -0.25), at(k, y + h, -0.25), hex);
  }
}
/* A flat roof: a parapet, and what every roof in a city has on it. R a seeded stream, `y` the roof, `old` a water tank on legs */
export function roofTop(P, f, y, w, l, hex, R, old = false, seen = true, toward = 0) {   // `seen` false: the roof is over the eye, so only what stands up past its parapet is poured
  const r = (a, b) => a + R() * (b - a), GREY = [0x9aa0a3, 0x7f8588, 0xb4b6b4, 0x6c7174];
  ring(P, f, y - 0.05, w, l, 0.06, 1.05, hex, { skin: "concrete", top: seen, under: false, toward: seen ? 0 : toward }); if (seen) ring(P, f, y + 1, w, l, 0.16, 0.16, mixHex(hex, 0xffffff, 0.15), { under: false });
  const n = Math.min(5, 2 + Math.floor((w * l) / 260));
  for (let i = 0; i < n; i++) { const x = r(-w * 0.38, w * 0.38), z = r(-l * 0.36, l * 0.36), s = r(1.4, 3.4), h = r(1.1, 2.2); const g = GREY[Math.floor(R() * 4)], fan = R() < 0.5; if (!seen && (h < 1.6 || i > 3)) continue; if (seen) box(P, f, x, y, z, s, 0.3, s * 0.8, 0x4c4f52); box(P, f, x, y + 0.3, z, s * 1.1, h, s, g, { skin: "steel", roof: seen ? g : null, sides: seen || !toward ? 15 : toward > 0 ? 3 : 9 }); if (fan && seen) drum(P, f, x, y + 0.3 + h, z, s * 0.32, s * 0.32, 0.25, 0x3a3d40, { n: 6 }); }
  { const x = r(-w * 0.3, w * 0.3), z = r(0, l * 0.3); box(P, f, x, y, z, 3.4, 2.9, 4.6, hex, { skin: "concrete", roof: seen ? 0x5d5f62 : null, sides: seen || !toward ? 15 : toward > 0 ? 3 : 9 }); if (seen) box(P, f, x, y + 2.9, z, 3.8, 0.18, 5, 0x6c7174); }   // the stair's head
  if (seen) for (let i = 0; i < 2; i++) { const z = r(-l * 0.4, l * 0.4), x = r(-w * 0.3, w * 0.1); box(P, f, x + w * 0.12, y + 0.35, z, w * r(0.2, 0.4), 0.55, 0.55, 0xa4a8aa, { skin: "steel" }); }   // ducts
  if (seen) for (let i = 0; i < 3; i++) { const x = r(-w * 0.42, w * 0.42), z = r(-l * 0.42, l * 0.42); drum(P, f, x, y, z, 0.11, 0.11, r(0.7, 1.6), 0x55585b, { n: 5 }); }
  if (old) { const x = r(-w * 0.28, w * 0.28), z = r(-l * 0.25, l * 0.1), q = r(1.6, 2.1); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(P, f, x + a * q * 0.7, y, z + b * q * 0.7, 0.18, 3.2, 0.18, 0x4a3f36, { roof: null }); box(P, f, x, y + 3.1, z, q * 2, 0.2, q * 2, 0x4a3f36); drum(P, f, x, y + 3.3, z, q, q * 0.94, 3.3, 0x7a5f47, { n: 10, skin: "boards", cap: null }); drum(P, f, x, y + 6.6, z, q * 1.05, 0.05, 1.2, 0x4d4a46, { n: 10, cap: null }); }
  else if (R() < 0.5) { const x = r(-w * 0.3, w * 0.3); drum(P, f, x, y, 0, 0.1, 0.04, r(5, 11), 0x9aa0a6, { n: 4, cap: null }); }
}
/* A wall's own relief, by what it is made of. The body is w by l from y0 to y1; `hex` its colour; `road` 1 for the face toward the road alone (z -l/2) */
export function dressBody(P, f, { w, l, y0, y1, skin, hex, R, top = true, upTo = Infinity, toward = 0, deck = -Infinity }) {
  const h = y1 - y0, pale = mixHex(hex, 0xffffff, 0.25), dark = mixHex(hex, 0x000000, 0.25), S = SKINS[skin], yy = Math.min(y1, upTo);
  /* how the kit lays the skin on a wall d long: the bays come out whole (kit.js box) */
  const band = (y, out, h, c, o = {}) => ring(P, f, y, w, l, out, h, c, { ...o, toward, top: y < deck + 3, under: out > 0.2 && y > deck - 2 });   // `deck`: the road's height, which the eye is about 3 m over
  const edge = toward > 0 ? 3 : toward < 0 ? 9 : 11;   // a rib's own faces: its front and the side a driver comes up to
  const ends = toward ? [toward] : [-1, 1];   // the end wall a driver comes up to; the other is seen in the mirror alone, and left flat
  const bays = (d, n) => Math.max(0.05, Math.round((d / S.w) * 8) / 8) * n;
  if (skin === "stone" || skin === "brick") {
    if (top) { const c = skin === "brick" ? pale : mixHex(hex, 0xffffff, 0.12); band(y1 - 1.5, 0.16, 0.3, c, { over: 1 }); band(y1 - 0.8, 0.52, 0.8, c); }
    const floor = S.h / (skin === "brick" ? 4 : 8), every = skin === "brick" ? 3 : 4; for (let k = every; k * floor < h - 4 && y0 + k * floor < yy; k += every) band(y0 + k * floor - 0.2, 0.14, 0.34, pale, { over: 1 });
    if (skin === "stone") {   // piers up its front and sides, between every second pair of windows
      const y2 = top ? y1 - 1.5 : y1;
      for (const [d, side] of [[w, 0], [l, 1]]) { const n = Math.round(bays(d, 8)); for (let k = 0; k <= n; k += side ? 4 : 2) { const a = -d / 2 + (k * d) / n; if (side) { for (const s of ends) box(P, f, s * (w / 2 + 0.1), y0, a, 0.34, y2 - y0, 0.62, hex, { roof: null, sides: s > 0 ? 3 : 9, skin: "concrete" }); } else box(P, f, a, y0, -(l / 2 + 0.1), 0.62, y2 - y0, 0.34, hex, { roof: null, sides: edge, skin: "concrete" }); } }
    } else for (const a of [-1, 1]) for (const b of [-1, 1]) box(P, f, a * (w / 2 - 0.35), y0, b * (l / 2 - 0.35), 0.95, h - 1.5, 0.95, dark, { roof: null });
  } else if (skin === "office" || skin === "glass") {
    const n = Math.round(bays(w, 16)), m = Math.round(bays(l, 16)), step = skin === "office" ? 2 : 4, out = skin === "office" ? 0.34 : 0.2, c = skin === "office" ? mixHex(hex, 0x5a636b, 0.75) : 0x9fb0bc;
    for (let k = 0; k <= n; k += step) box(P, f, -w / 2 + (k * w) / n, y0, -(l / 2 + out / 2), 0.2, yy - y0, out, c, { roof: null, sides: edge });
    for (let k = step; k < m; k += 2 * step) for (const s of ends) box(P, f, s * (w / 2 + out / 2), y0, -l / 2 + (k * l) / m, out, yy - y0, 0.2, c, { roof: null, sides: s > 0 ? 3 : 9 });
    if (top) band(y1 - 1.1, 0.42, 1.2, mixHex(c, 0x000000, 0.35));
  } else if (skin === "condo") {   // the slabs of its balconies, standing out over the street
    const n = bays(w, 2), d = w / n; for (let y = y0 + 3, k = 0; y < yy - 1; y += 3, k++) for (let i = 0; i < Math.floor(n + 0.31); i++) { const a = -w / 2 + d * i; box(P, f, w / 2 - (a + w / 2) - d * 0.35, y - 0.42, -(l / 2 + 0.55), d * 0.69, 0.3, 1.1, 0xe4e1da, { sides: toward > 0 ? 3 : 9, skin: "concrete", over: 1, roof: y < deck + 3 ? 0xe4e1da : null }); if (y > deck) { const V = (e, z) => pointIn(f, w / 2 - (a + w / 2) + d * (e * 0.345) - d * 0.35 + (0), y - 0.42, z); P.quad(V(-1, -l / 2 - 1.1), V(1, -l / 2 - 1.1), V(1, -l / 2), V(-1, -l / 2), 0x8d8a85); } box(P, f, w / 2 - (a + w / 2) - d * 0.35, y - 0.12, -(l / 2 + 1.06), d * 0.69, 0.95, 0.05, 0x8fa3ad, { roof: null, sides: 1 }); }
  }
}
/* A fire escape down the front of an old brick building, from the third floor to the eaves: a landing at each floor, its rail, and the stair to the next */
export function fireEscape(P, f, x, z, y0, floors, floor, hex = 0x2a2623) {
  const V = (a, y, b) => pointIn(f, a, y, b), D = 1.25, W = 5.4;
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * floor; box(P, f, x, y, z - D / 2, W, 0.12, D, hex);
    for (const h of [0.55, 1.05]) { bar(P, V(x - W / 2, y + h, z - D), V(x + W / 2, y + h, z - D), 0.07, hex); for (const s of [-1, 1]) bar(P, V(x + (s * W) / 2, y + h, z - D), V(x + (s * W) / 2, y + h, z), 0.07, hex); }
    for (let i = 0; i <= 2; i++) { const a = x - W / 2 + (i * W) / 2; bar(P, V(a, y, z - D), V(a, y + 1.05, z - D), 0.05, hex); }
    if (k + 1 < floors) { const s = k % 2 ? 1 : -1; for (const b of [0.25, 0.95]) bar(P, V(x - s * 1.9, y + 0.1, z - b), V(x + s * 1.9, y + floor, z - b), 0.1, hex); for (let i = 1; i < 5; i++) { const t = i / 5; box(P, f, x + s * (-1.9 + 3.8 * t), y + 0.1 + (floor - 0.1) * t, z - 0.6, 0.26, 0.04, 0.7, hex, { sides: 0 }); } }
  }
}

/* A CONCRETE BARRIER'S SECTION, from its foot up: [how far out from its middle, m up]. The low step throws a tire back; a flat wall with a slant is a sheet of card */
export const SECTION = [[0.34, -0.02], [0.21, 0.33], [0.12, 1]];   // the last at 1, times its height
/* One face of it from point to point: `at(end, out, up)` a corner in three's frame at each end; `u0`, `u1` m along */
export function barrierFace(P, at, H0, H1, u0, u1, hex, foot = true) {
  const L = LAYER.barrier, S = SKINS.barrier; for (let i = foot ? 0 : 1; i + 1 < SECTION.length; i++) { const [o0, y0] = SECTION[i], [o1, y1] = SECTION[i + 1]; P.quad(at(0, o0, y0 * H0), at(1, o0, y0 * H1), at(1, o1, y1 * H1), at(0, o1, y1 * H0), hex, L, u0 / S.w, y0 / S.h, u1 / S.w, y1 / S.h, null, 0, 0, [Math.max(0, y0), 1.02 - y0, Math.max(0, y1), 1.02 - y1]); }
}
/* A GUARDRAIL'S: a ribbed beam, from its lower lip to its upper [m out, m up]. */
export const BEAM = [[0, 0.44], [0.085, 0.5], [0.015, 0.6], [0.085, 0.7], [0, 0.76]];
export function beamFace(P, at, u0, u1, hex) {
  const L = LAYER.rail, S = SKINS.rail; for (let i = 0; i + 1 < BEAM.length; i++) { const [o0, y0] = BEAM[i], [o1, y1] = BEAM[i + 1]; P.quad(at(0, o0, y0), at(1, o0, y0), at(1, o1, y1), at(0, o1, y1), i % 2 ? mixHex(hex, 0x000000, 0.12) : hex, L, u0 / S.w, y0 / S.h, u1 / S.w, y1 / S.h, null, 0, 0, [y0 - 0.3, 1, y1 - 0.3, 1]); }
}

/* A BOULDER, half sunk: a rough lump of flat faces, no two alike. R a seeded stream */
const LUMP = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => p.map((q) => q / Math.hypot(1, t))); return { v, f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }; })();
export function boulder(P, x, y, z, r, hex, R, { layer = "rock", flat = 0.72, sink = 0.35, up = null } = {}) {
  const a = R() * 6.28, c = Math.cos(a), s = Math.sin(a), sx = 0.8 + R() * 0.5, sy = 0.8 + R() * 0.45, q = LUMP.v.map(([X, Y, Z]) => { const k = 0.72 + R() * 0.5, X1 = X * sx * k * r, Z1 = Z * sy * k * r; return [x + X1 * c - Z1 * s, z + (Y * k * flat + flat * (1 - sink * 2)) * r, y + X1 * s + Z1 * c]; }), S = SKINS[layer];
  for (const [i, j, k] of LUMP.f) { if (Math.min(q[i][1], q[j][1], q[k][1]) < z - 0.1 && Math.max(q[i][1], q[j][1], q[k][1]) < z + 0.08) continue; const uv = (p) => [(p[0] + p[2] * 0.7) / S.w, p[1] / S.h]; P.tri(q[i], q[j], q[k], up && Math.min(q[i][1], q[j][1], q[k][1]) > z + r * 0.5 ? up : mixHex(hex, 0x000000, R() * 0.14), LAYER[layer], [...uv(q[i]), ...uv(q[j]), ...uv(q[k])], [q[i][1] - z, q[j][1] - z, q[k][1] - z]); }
}
/* A TUFT of long grass or weeds: a few blades leaning apart, dark at the root */
export function tuft(P, x, y, z, h, R, layer = "turf", hex = 0xffffff) {
  const n = 3, root = mixHex(hex, 0x000000, 0.35), L = LAYER[layer]; for (let i = 0; i < n; i++) { const a = R() * 6.28, b = a + 1.57, w = h * (0.16 + 0.14 * R()), d = h * (0.25 + 0.5 * R()), t = h * (0.7 + 0.5 * R()), ox = Math.cos(a) * h * 0.15, oy = Math.sin(a) * h * 0.15; P.tri([x + ox - Math.cos(b) * w, z - 0.05, y + oy - Math.sin(b) * w], [x + ox + Math.cos(b) * w, z - 0.05, y + oy + Math.sin(b) * w], [x + ox + Math.cos(a) * d, z + t, y + oy + Math.sin(a) * d], i % 2 ? hex : mixHex(hex, root, 0.4), L); }
}
