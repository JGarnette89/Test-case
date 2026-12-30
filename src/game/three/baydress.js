/* =====================================================================
   WHAT STANDS ROUND THE ENGINE (Jay, 29 December 2026: "the rest of the engine bay looks a little barren, can you fill it in?"): the frame and the trays under it, the steering, the mounts, the bottles, boxes, canisters, looms, lines and
   shields that crowd a real bay, so the floor and the fenders are not bare. Drawn only in the garage, with the engine (enginebay.js).
   OF ITS TIME (`era`): "old" is a bare painted wall with a heater box, a coil and a voltage regulator; "box" the eighties and nineties, with solenoids, relays, a charcoal canister and quilted felt; "new" sealed boxes, an anti-lock unit and
   silver-faced quilt [invented, for Jay].
   NOTHING GROWS THROUGH ANYTHING. `Solid` is a coarse grid of what is already there, the engine, its header, its turbos and their pipes; each thing has a place it likes and stands at the nearest one that is free under the lid, or is left out.
   Frame: the car's (x forward, y up from the road, z right), meters. `u` below is meters from the cabin's wall toward the bay's far end.
   ===================================================================== */
import * as THREE from "three";
import { Forge, bend, v3, mix, smooth, noise } from "./forge.js";
import { C_, ALU, BLACK, CHAR, ZINC, STEEL, RUB, BRASS, cast, iron, dark, speck, crinkle, pipe, can, ring, bolt, clamp, by, ext } from "./bayshapes.js";

/* ---------------------------------------------------------------- what is already there */
const CELL = 0.02;
export class Solid {
  constructor([x0, y0, z0], [x1, y1, z1]) { this.o = [x0, y0, z0]; this.n = [x1 - x0, y1 - y0, z1 - z0].map((v) => Math.ceil(v / CELL) + 1); this.g = new Uint8Array(this.n[0] * this.n[1] * this.n[2]); }
  i(x, y, z) { const a = Math.floor((x - this.o[0]) / CELL), b = Math.floor((y - this.o[1]) / CELL), c = Math.floor((z - this.o[2]) / CELL); return a < 0 || b < 0 || c < 0 || a >= this.n[0] || b >= this.n[1] || c >= this.n[2] ? -1 : (a * this.n[1] + b) * this.n[2] + c; }
  put(x, y, z) { const k = this.i(x, y, z); if (k >= 0) this.g[k] = 1; }
  add(F) {   // every triangle, sampled finer than a cell
    for (const [, { pos: p, idx }] of F.by) for (let k = 0; k < idx.length; k += 3) {
      const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], q = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz);
      if (q < CELL * CELL * 0.64) { this.put(p[a], p[a + 1], p[a + 2]); continue; } const n = Math.ceil(Math.sqrt(q) / (CELL * 0.8)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) this.put(p[a] + (ux * i + vx * j) / n, p[a + 1] + (uy * i + vy * j) / n, p[a + 2] + (uz * i + vz * j) / n);
    } return this;
  }
  each([x0, y0, z0], [x1, y1, z1], f) { for (let x = x0; x < x1 + CELL / 2; x += CELL) for (let y = y0; y < y1 + CELL / 2; y += CELL) for (let z = z0; z < z1 + CELL / 2; z += CELL) if (f(Math.min(x, x1), Math.min(y, y1), Math.min(z, z1))) return true; return false; }
  hit(lo, hi) { return this.each(lo, hi, (x, y, z) => { const k = this.i(x, y, z); return k >= 0 && this.g[k] === 1; }); }
  fill(lo, hi) { this.each(lo, hi, (x, y, z) => { this.put(x, y, z); return false; }); }
}

/* ---------------------------------------------------------------- the things, each in its own frame: x along the wall it hangs on, y up from its foot, z out from the wall into the bay. `size` is the room it needs. */
const hose = (F, pts, r = 0.006, col = RUB, R = 0.03) => pipe(F, "rubber", pts, r, col, r > 0.01 ? 10 : 7, R), line = (F, pts, r = 0.003, col = C_("#9a9c96"), R = 0.018) => pipe(F, "metal", pts, r, col, 6, R);
const label = (F, at, [w, h], face = "z", kind = "white") => {   // a paper label: its colored head, then lines of print too small to read; `face` "y" lies flat, its lines along x
  const base = kind === "yellow" ? C_("#d9ae2c") : C_("#cfcfc8"), ink = C_("#55564f"), head = kind === "yellow" ? C_("#1c1c1c") : kind === "green" ? C_("#3f7d4f") : C_("#7a2a22"), flat = face === "y", put = (d, t, k, c) => F.box("coat", flat ? [at[0] + d * w, at[1] + 0.001, at[2]] : [at[0], at[1] - d * h, at[2] + 0.001], flat ? [w * t, 0.0012, h * k] : [w * k, h * t, 0.0012], c);
  F.box("coat", at, flat ? [w, 0.0015, h] : [w, h, 0.0015], base); put(-0.34, 0.16, 0.86, head); for (let i = 0; i < 4; i++) put(-0.12 + i * 0.15, 0.05, [0.8, 0.84, 0.7, 0.45][i], ink);
};
const MILK = C_("#d6d4c8"), ORANGE = C_("#d2691e"), SILVER = speck(C_("#bfc3c5"), C_("#9da2a5"), 30);
const plug = (F, at, s = [0.03, 0.02, 0.02], col = C_("#5b5e61")) => { F.box("coat", at, s, col, null, 0.003); };
const THING = {
  canister: { size: [0.12, 0.17, 0.12], build(F) { can(F, "coat", [0, 0, 0.06], [0, 1, 0], 0.05, 0.13, dark, 20, 0.012); ring(F, "metal", [0, 0.07, 0.06], [0, 1, 0], 0.05, 0.016, 0.0025, STEEL, 20); F.box("metal", [0, 0.07, 0.006], [0.05, 0.05, 0.012], STEEL); for (const [x, z, k] of [[-0.018, 0.05, 1], [0.02, 0.066, -1]]) { can(F, "coat", [x, 0.128, z], [0, 1, 0], 0.0075, 0.018, CHAR, 10, 0.002); hose(F, [[x, 0.14, z], [x, 0.166, z], [x + k * 0.05, 0.17, 0.03], [x + k * 0.09, 0.13, 0.008]], 0.006); } } },
  bottle: { size: [0.17, 0.2, 0.11], build(F) { F.box("coat", [0, 0.075, 0.055], [0.16, 0.15, 0.1], (p) => (p.y < 0.09 ? mix(MILK, C_("#7fb0d8"), 0.35) : MILK), null, 0.016); can(F, "coat", [0.045, 0.148, 0.055], [0, 1, 0], 0.026, 0.014, MILK, 16); can(F, "coat", [0.045, 0.16, 0.055], [0, 1, 0], 0.03, 0.014, C_("#1f5fae"), 18); can(F, "coat", [-0.05, 0.02, 0.105], [0, 1, 0], 0.014, 0.05, BLACK, 12); hose(F, [[-0.05, 0.07, 0.105], [-0.05, 0.13, 0.11], [-0.07, 0.17, 0.05], [-0.1, 0.18, 0.01]], 0.0035); } },
  coil: { size: [0.08, 0.17, 0.08], build(F, Q) { can(F, "metal", [0, 0, 0.042], [0, 1, 0], 0.028, 0.105, Q.up > 2 ? C_("#c9312a") : speck(C_("#2f3338"), C_("#44494f"), 20), 20, 0.005); can(F, "coat", [0, 0.105, 0.042], [0, 1, 0], 0.024, 0.014, BLACK, 18); can(F, "rubber", [0, 0.117, 0.042], [0, 1, 0], 0.011, 0.026, RUB, 12); ring(F, "metal", [0, 0.05, 0.042], [0, 1, 0], 0.028, 0.03, 0.002, STEEL, 20); F.box("metal", [0, 0.05, 0.008], [0.07, 0.03, 0.012], STEEL); for (const s of [-1, 1]) { can(F, "metal", [s * 0.016, 0.119, 0.042], [0, 1, 0], 0.004, 0.008, BRASS, 8, 0.001); hose(F, [[s * 0.016, 0.125, 0.042], [s * 0.03, 0.135, 0.04], [s * 0.035, 0.1, 0.012]], 0.0025, s > 0 ? C_("#8b2a22") : RUB); } } },
  regulator: { size: [0.12, 0.09, 0.05], build(F) { F.box("dull", [0, 0.045, 0.004], [0.11, 0.08, 0.008], STEEL); F.box("coat", [0, 0.048, 0.024], [0.09, 0.055, 0.034], dark, null, 0.004); for (let i = 0; i < 3; i++) { F.box("metal", [-0.028 + i * 0.028, 0.012, 0.02], [0.012, 0.014, 0.012], BRASS); hose(F, [[-0.028 + i * 0.028, 0.01, 0.022], [-0.028 + i * 0.028, -0.02, 0.022], [-0.05 + i * 0.02, -0.05, 0.01]], 0.0025, [C_("#a3211a"), C_("#2454a8"), RUB][i]); } for (const s of [-1, 1]) bolt(F, [s * 0.05, 0.075, 0.008], [0, 0, 1], 0.005, 0.005); } },
  relays: { size: [0.17, 0.06, 0.06], build(F, Q) { F.box("metal", [0, 0.012, 0.03], [0.16, 0.004, 0.05], ZINC); const k = Q.seed % 5, set = [CHAR, C_("#8c9093"), CHAR, C_("#5c6468"), C_("#8a6a2c")]; [0, 1, 2, 3].map((i) => set[(i * 2 + k) % 5]).slice(0, 3 + (Q.seed & 1)).forEach((c, i) => { const x = -0.06 + i * 0.04; F.box("coat", [x, 0.034, 0.03], [0.031, 0.036, 0.031], c, null, 0.003); F.box("coat", [x, 0.01, 0.03], [0.026, 0.016, 0.026], BLACK); hose(F, [[x, 0.008, 0.04], [x + 0.005, 0.0, 0.062], [x + 0.02, -0.004, 0.066]], 0.003); }); } },
  fusebox: { size: [0.21, 0.07, 0.12], build(F) { F.box("coat", [0, 0.024, 0.06], [0.2, 0.048, 0.11], dark, null, 0.006); F.box("coat", [0, 0.054, 0.06], [0.192, 0.016, 0.102], CHAR, null, 0.005); label(F, [0.02, 0.063, 0.06], [0.1, 0.06], "y"); for (const s of [-1, 1]) F.box("coat", [s * 0.06, 0.045, 0.117], [0.02, 0.03, 0.006], BLACK); } },
  abs: { size: [0.17, 0.15, 0.13], build(F) { F.box("metal", [0, 0.012, 0.06], [0.15, 0.006, 0.1], C_("#4a4d50")); F.box("dull", [0, 0.055, 0.06], [0.1, 0.075, 0.09], cast, null, 0.004); can(F, "coat", [-0.05, 0.055, 0.06], [-1, 0, 0], 0.036, 0.03, dark, 18); F.box("coat", [0.062, 0.055, 0.06], [0.026, 0.078, 0.094], BLACK, null, 0.005); for (let i = 0; i < 4; i++) { const x = -0.034 + i * 0.022; bolt(F, [x, 0.0925, 0.05], [0, 1, 0], 0.007, 0.01, BRASS); line(F, [[x, 0.1, 0.05], [x, 0.125 + i * 0.006, 0.05], [x - 0.02 - i * 0.01, 0.128 + i * 0.006, 0.02], [x - 0.05 - i * 0.012, 0.11 + i * 0.006, 0.006], [x - 0.08 - i * 0.01, 0.02 + i * 0.01, 0.005]], 0.0032); } } },
  power: { size: [0.11, 0.18, 0.11], build(F) { can(F, "coat", [0, 0.05, 0.055], [0, 1, 0], 0.044, 0.085, dark, 20, 0.008); can(F, "coat", [0, 0.135, 0.055], [0, 1, 0], 0.03, 0.02, BLACK, 18); F.box("coat", [0, 0.16, 0.055], [0.044, 0.012, 0.009], BLACK); F.box("metal", [0, 0.09, 0.006], [0.045, 0.06, 0.012], STEEL); label(F, [0, 0.1, 0.0995], [0.035, 0.03], "z", "yellow"); hose(F, [[-0.015, 0.055, 0.06], [-0.015, 0.02, 0.065], [-0.04, -0.03, 0.06], [-0.06, -0.12, 0.05]], 0.009); hose(F, [[0.018, 0.055, 0.05], [0.02, 0.02, 0.05], [0.03, -0.05, 0.05], [0.03, -0.12, 0.04]], 0.007); clamp(F, [-0.015, 0.045, 0.06], [0, 1, 0], 0.0095); } },
  clutch: { size: [0.07, 0.12, 0.13], build(F) { can(F, "dull", [0, 0.03, 0], [0, 0, 1], 0.017, 0.1, cast, 14); F.box("dull", [0, 0.03, 0.004], [0.06, 0.05, 0.008], cast); can(F, "coat", [0, 0.045, 0.05], [0, 1, 0], 0.022, 0.045, MILK, 16); can(F, "coat", [0, 0.09, 0.05], [0, 1, 0], 0.025, 0.014, BLACK, 16); line(F, [[0, 0.03, 0.1], [0, 0.03, 0.122], [0.0, -0.02, 0.125], [0.01, -0.14, 0.08]]); } },
  filter: { size: [0.18, 0.08, 0.08], build(F) { can(F, "metal", [-0.05, 0.035, 0.042], [1, 0, 0], 0.03, 0.1, SILVER, 18, 0.008); ring(F, "rubber", [0, 0.035, 0.042], [1, 0, 0], 0.03, 0.03, 0.003, RUB, 18); F.box("metal", [0, 0.035, 0.008], [0.03, 0.05, 0.014], ZINC); hose(F, [[0.05, 0.035, 0.042], [0.08, 0.035, 0.04], [0.09, 0.01, 0.02], [0.095, -0.05, 0.01]], 0.0065); hose(F, [[-0.05, 0.035, 0.042], [-0.08, 0.035, 0.04], [-0.09, 0.05, 0.02], [-0.12, 0.055, 0.01]], 0.0065); for (const s of [-1, 1]) clamp(F, [s * 0.062, 0.035, 0.042], [1, 0, 0], 0.007); } },
  horns: { size: [0.17, 0.13, 0.09], build(F) { for (const s of [-1, 1]) { can(F, "coat", [s * 0.042, 0.065, 0.028], [0, 0, 1], 0.038, 0.016, s > 0 ? dark : C_("#7b1c16"), 22, 0.005); F.turn("coat", [[[0, 0.022], [0.02, 0.022], [0.026, 0.016]], [[0.026, 0.016], [0.026, 0]]], [s * 0.042, 0.065, 0.044], [0, 0, 1], BLACK, { seg: 16 }); F.box("coat", [s * 0.042, 0.024, 0.034], [0.036, 0.03, 0.022], dark, null, 0.004); } F.box("metal", [0, 0.1, 0.012], [0.1, 0.018, 0.004], ZINC); hose(F, [[0.042, 0.065, 0.07], [0.02, 0.09, 0.075], [-0.02, 0.09, 0.075], [-0.042, 0.065, 0.07]], 0.003); } },
  brain: { size: [0.19, 0.15, 0.06], build(F) { F.box("dull", [0, 0.075, 0.022], [0.17, 0.13, 0.034], cast, null, 0.004); for (let i = 0; i < 9; i++) F.box("dull", [-0.068 + i * 0.017, 0.085, 0.043], [0.004, 0.09, 0.01], ALU); plug(F, [0, 0.018, 0.046], [0.11, 0.03, 0.024], CHAR); label(F, [0.045, 0.122, 0.04], [0.05, 0.016]); pipe(F, "rubber", [[0, 0.02, 0.055], [0, -0.01, 0.06], [-0.05, -0.04, 0.03], [-0.1, -0.04, 0.012]], 0.011, RUB, 9, 0.03); } },
  solenoids: { size: [0.18, 0.09, 0.07], build(F) { F.box("metal", [0, 0.03, 0.006], [0.17, 0.05, 0.004], ZINC); [[C_("#3a5fa8")], [CHAR], [C_("#4a8a57")], [CHAR]].forEach(([c], i) => { const x = -0.06 + i * 0.04; F.box("coat", [x, 0.03, 0.026], [0.026, 0.036, 0.034], c, null, 0.004); can(F, "coat", [x, 0.03, 0.043], [0, 0, 1], 0.009, 0.012, BLACK, 10, 0.002); can(F, "coat", [x, 0.048, 0.026], [0, 1, 0], 0.004, 0.012, BLACK, 8, 0.001); hose(F, [[x, 0.058, 0.026], [x, 0.082 + (i % 2) * 0.008, 0.028], [x + 0.03, 0.086 + (i % 2) * 0.008, 0.02], [0.1 + i * 0.004, 0.07, 0.008]], 0.003, i === 2 ? C_("#8b2a22") : RUB); }); } },
  servo: { size: [0.15, 0.13, 0.12], build(F) { F.turn("coat", [[[0, 0], [0, 0.048]], [[0, 0.048], [0.02, 0.052], [0.026, 0.056]], [[0.026, 0.056], [0.034, 0.056]], [[0.034, 0.056], [0.052, 0.04], [0.06, 0.02], [0.06, 0]]], [-0.01, 0.062, 0.062], [1, 0, 0], by(dark), { seg: 24 }); F.box("metal", [-0.014, 0.06, 0.02], [0.006, 0.08, 0.06], ZINC); F.box("coat", [-0.045, 0.062, 0.062], [0.05, 0.06, 0.06], CHAR, null, 0.006); pipe(F, "coat", [[0.05, 0.062, 0.062], [0.09, 0.062, 0.064], [0.13, 0.09, 0.05]], 0.0045, BLACK, 8, 0.05); } },
  dryer: { size: [0.1, 0.24, 0.1], build(F) { can(F, "metal", [0, 0, 0.05], [0, 1, 0], 0.036, 0.19, SILVER, 20, 0.014); ring(F, "coat", [0, 0.1, 0.05], [0, 1, 0], 0.036, 0.02, 0.003, BLACK, 20); F.box("coat", [0, 0.1, 0.01], [0.03, 0.03, 0.02], BLACK); for (const s of [-1, 1]) bolt(F, [s * 0.015, 0.188, 0.05], [0, 1, 0], 0.009, 0.014, STEEL); label(F, [0, 0.055, 0.0865], [0.03, 0.05], "z", "green"); } },
  pot: { size: [0.13, 0.25, 0.13], build(F) { can(F, "metal", [0, 0, 0.064], [0, 1, 0], 0.052, 0.19, SILVER, 24, 0.008); can(F, "metal", [0, 0.19, 0.064], [0, 1, 0], 0.024, 0.02, SILVER, 18); can(F, "metal", [0, 0.208, 0.064], [0, 1, 0], 0.031, 0.014, STEEL, 20); for (const y of [0.05, 0.15]) ring(F, "metal", [0, y, 0.064], [0, 1, 0], 0.052, 0.014, 0.0025, STEEL, 24); for (const [y, s] of [[0.03, 1], [0.165, -1]]) { can(F, "metal", [s * 0.045, y, 0.07], [s, 0, 0], 0.013, 0.025, SILVER, 12, 0.002); } hose(F, [[0.066, 0.03, 0.07], [0.1, 0.03, 0.07], [0.11, -0.02, 0.06], [0.12, -0.1, 0.05]], 0.0135); clamp(F, [0.076, 0.03, 0.07], [1, 0, 0], 0.014); hose(F, [[0.02, 0.2, 0.09], [0.04, 0.215, 0.11], [0.05, 0.1, 0.115], [0.05, -0.08, 0.1]], 0.005); } },
  tank: { size: [0.19, 0.36, 0.17], build(F) { can(F, "metal", [0, 0, 0.085], [0, 1, 0], 0.074, 0.3, SILVER, 28, 0.01); can(F, "metal", [0.02, 0.298, 0.09], [0, 1, 0], 0.032, 0.02, SILVER, 20); can(F, "coat", [0.02, 0.316, 0.09], [0, 1, 0], 0.036, 0.016, BLACK, 20); for (const y of [0.07, 0.23]) { ring(F, "coat", [0, y, 0.085], [0, 1, 0], 0.074, 0.022, 0.003, BLACK, 28); F.box("coat", [0, y, 0.008], [0.06, 0.022, 0.016], BLACK); } for (const s of [-1, 1]) { can(F, "metal", [s * 0.035, 0.04, 0.15], [0, 0, 1], 0.012, 0.02, C_("#2454a8"), 12, 0.002); } label(F, [0, 0.15, 0.1605], [0.05, 0.035], "z", "yellow"); } },
  fan: { size: [0.26, 0.24, 0.09], build(F) { F.box("dull", [0, 0.12, 0.03], [0.22, 0.2, 0.03], C_("#4e5356")); for (let i = 0; i < 14; i++) F.box("metal", [0, 0.025 + i * 0.0146, 0.047], [0.215, 0.003, 0.003], C_("#c3c8ca")); for (const s of [-1, 1]) F.box("dull", [s * 0.118, 0.12, 0.03], [0.02, 0.21, 0.04], cast, null, 0.005); ring(F, "coat", [0, 0.12, 0.062], [0, 0, 1], 0.08, 0.03, 0.006, BLACK, 26); can(F, "coat", [0, 0.12, 0.052], [0, 0, 1], 0.026, 0.026, BLACK, 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; F.box("coat", [0.05 * Math.cos(a), 0.12 + 0.05 * Math.sin(a), 0.062], [0.066, 0.026, 0.003], CHAR, [0.5, 0, a]); } } },
  spark: { size: [0.2, 0.09, 0.07], build(F, Q) { F.box("dull", [0, 0.04, 0.032], [0.18, 0.066, 0.05], Q.up > 2 ? C_("#a8231b") : crinkle(C_("#8f1f1a")), null, 0.004); for (let i = 0; i < 8; i++) F.box("dull", [-0.07 + i * 0.02, 0.04, 0.06], [0.005, 0.06, 0.01], Q.up > 2 ? C_("#a8231b") : C_("#7d1a16")); for (let i = 0; i < 4; i++) hose(F, [[-0.09, 0.02 + i * 0.012, 0.03], [-0.115, 0.02 + i * 0.012, 0.03], [-0.13, 0.0, 0.012]], 0.0025, [C_("#a3211a"), C_("#c9a227"), RUB, C_("#2454a8")][i]); } },
};
/* on the cabin's wall: x across the car, z out from the wall */
const HEATER = { size: [0.34, 0.25, 0.15], build(F, Q) { const c = Q.era === "old" ? mix(Q.paint, C_("#050505"), 0.75) : BLACK, s = speck(c, mix(c, C_("#ffffff"), 0.07), 20); F.box("coat", [0, 0.125, 0.055], [0.32, 0.23, 0.11], s, null, 0.02); for (let i = 0; i < 4; i++) F.box("coat", [-0.02, 0.05 + i * 0.045, 0.111], [0.2, 0.008, 0.006], s, null, 0.002); can(F, "dull", [0.09, 0.13, 0.108], [0, 0, 1], 0.05, 0.03, by2dark(Q), 22, 0.008); can(F, "dull", [0.09, 0.13, 0.136], [0, 0, 1], 0.012, 0.008, STEEL, 10); for (const k of [0, 1]) { can(F, "metal", [-0.12, 0.17 - k * 0.07, 0.108], [0, 0, 1], 0.01, 0.024, BRASS, 12, 0.002); } } };
const by2dark = () => speck(C_("#3c3f42"), C_("#55595c"), 26);
const WIPER = { size: [0.2, 0.1, 0.12], build(F) { can(F, "coat", [0.02, 0.05, 0.05], [1, 0, 0], 0.034, 0.075, dark, 20, 0.006); F.box("dull", [-0.03, 0.05, 0.045], [0.09, 0.066, 0.05], cast, null, 0.012); can(F, "dull", [-0.045, 0.05, 0.068], [0, 0, 1], 0.026, 0.008, cast, 18); F.box("metal", [-0.02, 0.05, 0.01], [0.13, 0.05, 0.008], ZINC); plug(F, [0.05, 0.088, 0.05], [0.034, 0.016, 0.022], CHAR); } };
const GROMMET = { size: [0.08, 0.08, 0.07], build(F, Q) { F.turn("rubber", [[[0, 0.038], [0.008, 0.036]], [[0.008, 0.036], [0.018, 0.024], [0.04, 0.018]]], [0, 0.04, 0], [0, 0, 1], RUB, { seg: 18 }); void Q; } };
const PLATE = { size: [0.12, 0.06, 0.02], build(F) { F.box("metal", [0, 0.03, 0.002], [0.11, 0.05, 0.002], C_("#c6c9ca")); for (let i = 0; i < 3; i++) F.box("coat", [-0.006 + (i === 2 ? -0.01 : 0), 0.016 + i * 0.013, 0.0035], [i === 2 ? 0.05 : 0.08, 0.004, 0.0008], C_("#2a2a2a")); for (const s of [-1, 1]) for (const t of [0, 1]) bolt(F, [s * 0.05, 0.009 + t * 0.042, 0.003], [0, 0, 1], 0.003, 0.002, STEEL); } };
const SOCKET = { size: [0.12, 0.08, 0.06], build(F) { F.box("coat", [0, 0.04, 0.012], [0.11, 0.07, 0.024], CHAR, null, 0.005); F.box("coat", [0, 0.04, 0.032], [0.09, 0.05, 0.02], C_("#4b4e52"), null, 0.004); bolt(F, [0, 0.04, 0.042], [0, 0, 1], 0.007, 0.006, STEEL); } };

/* what each side of the bay wants, [thing, u's share of the bay, where]: "wall" hangs on the inner fender, "shelf" stands on its ledge; first come, first placed */
const LIST = {
  front: {
    old: { [-1]: [["coil", 0.36, "wall"], ["filter", 0.6, "wall"], ["horns", 0.84, "wall"], ["relays", 0.12, "shelf"], ["regulator", 0.8, "shelf"]], [1]: [["canister", 0.62, "wall"], ["regulator", 0.4, "wall"], ["horns", 0.88, "wall"], ["filter", 0.5, "shelf"]] },
    box: { [-1]: [["power", 0.34, "wall"], ["canister", 0.74, "wall"], ["solenoids", 0.56, "wall"], ["relays", 0.12, "shelf"], ["filter", 0.76, "shelf"]], [1]: [["dryer", 0.84, "wall"], ["servo", 0.44, "wall"], ["horns", 0.7, "wall"], ["solenoids", 0.3, "wall"], ["relays", 0.72, "shelf"], ["spark", 0.42, "shelf"]] },
    new: { [-1]: [["abs", 0.4, "wall"], ["power", 0.62, "wall"], ["brain", 0.78, "wall"], ["fusebox", 0.12, "shelf"], ["fusebox", 0.8, "shelf"]], [1]: [["dryer", 0.86, "wall"], ["canister", 0.6, "wall"], ["brain", 0.42, "wall"], ["relays", 0.74, "shelf"], ["fusebox", 0.45, "shelf"]] },
  },
  back: {
    old: { [-1]: [["tank", 0.66, "wall"], ["coil", 0.3, "wall"], ["coil", 0.4, "wall"], ["filter", 0.12, "wall"], ["relays", 0.5, "shelf"]], [1]: [["pot", 0.3, "wall"], ["filter", 0.12, "wall"], ["regulator", 0.72, "wall"], ["bottle", 0.86, "wall"], ["spark", 0.24, "shelf"]] },
    box: { [-1]: [["tank", 0.7, "wall"], ["spark", 0.3, "wall"], ["canister", 0.14, "wall"], ["solenoids", 0.46, "wall"], ["relays", 0.4, "shelf"]], [1]: [["pot", 0.2, "wall"], ["fan", 0.72, "wall"], ["brain", 0.44, "wall"], ["filter", 0.1, "wall"], ["spark", 0.34, "shelf"], ["relays", 0.8, "shelf"]] },
    new: { [-1]: [["tank", 0.7, "wall"], ["brain", 0.3, "wall"], ["canister", 0.14, "wall"], ["solenoids", 0.48, "wall"], ["fusebox", 0.36, "shelf"]], [1]: [["pot", 0.2, "wall"], ["fan", 0.72, "wall"], ["brain", 0.42, "wall"], ["filter", 0.1, "wall"], ["fusebox", 0.34, "shelf"]] },
  },
};

/* `F` the bay's Forge; `E` the engine's, in the car's frame; `P` what already stands in the bay (its shell left out) */
export function dressBay(F, Q, E, P) {
  Q.seed = [...Q.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0xffff, 7); Q.across = Q.C.sits === "across";
  const { C, lid, S, L, M } = Q, front = C.sits === "front" || C.sits === "across", cab = front ? Q.wall : Q.end, dir = front ? 1 : -1, long = Q.end - Q.wall, fl = C.ride + 0.12, W = C.bay, X = front ? C.xf : C.xr, at = (u) => cab + dir * u, edge = (x) => lid.edge(x), old = Q.era === "old";
  const off = C.sits === "mid" ? 0.07 : 0; const over = (x, z) => { const e = lid.edge(x); return e.y + Math.max(0, lid.mid(x) - e.y) * Math.max(0, 1 - (z / e.z) ** 2); }, deep = mix(Q.paint, C_("#050505"), 0.5), tin = (p) => mix(deep, Q.paint, 0.25 + 0.75 * smooth(0.45, 0.9, p.y));
  const solid = new Solid([Q.wall - 0.3, 0, -C.half], [Q.end + 0.3, 1.3, C.half]).add(E).add(P);
  /* stand a thing: its box free, under the lid and inside the bay's ends */
  const boxOf = (m, [sx, sy, sz]) => { const b = new THREE.Box3(); for (const x of [-sx / 2, sx / 2]) for (const y of [0, sy]) for (const z of [0.012, sz]) b.expandByPoint(v3(x, y, z).applyMatrix4(m)); return b; };
  const fits = (b, gap = 0.006) => { if (b.min.x < Q.wall + 0.01 || b.max.x > Q.end - 0.02 || b.min.y < fl) return false; for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) if (b.max.y > over(x, z) - 0.02) return false; return !solid.hit([b.min.x - gap, b.min.y - gap, b.min.z], [b.max.x + gap, b.max.y + gap, b.max.z]); };
  const stand = (T, m) => { const b = boxOf(m, T.size); if (!fits(b)) return false; const G = new Forge(); T.build(G, Q); F.join(G, m); solid.fill([b.min.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.max.z]); return true; };
  const free = (pts, r = 0.012, ends = 3) => { const p = bend(pts, 0.05); return p.every((q, i) => i < ends || i >= p.length - ends || !solid.hit([q.x - r, q.y - r, q.z - r], [q.x + r, q.y + r, q.z + r])); }, mark = (pts, r = 0.01) => { for (const q of bend(pts, 0.05)) solid.fill([q.x - r, q.y - r, q.z - r], [q.x + r, q.y + r, q.z + r]); };
  const basis = (x, z, p) => new THREE.Matrix4().makeBasis(x, v3(0, 1, 0), z).setPosition(p), near = (u, step, n) => { const l = [u]; for (let i = 1; i <= n; i++) l.push(u + i * step, u - i * step); return l; };

  underneath(F, Q, { solid, stand, free, fl, W, X, at, tin, deep, front, dir, long });
  if (front && Q.rad) deck(F, Q, E, { solid, stand, basis, fl, W, old });
  /* THE LINES AND THE LOOMS, before the boxes, which stand clear of them */
  for (const s of [-1, 1]) {
    const x0 = Q.wall + 0.03, x1 = Q.end - 0.07, z = (x) => s * (edge(x).z - 0.052), y = (x) => edge(x).y - 0.6 * Math.max(0, x - lid.x1) - 0.05, n = 7, P0 = Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n; return [x, y(x), z(x)]; });
    pipe(F, "rubber", P0, old ? 0.0075 : 0.0105, old ? C_("#1d1d1e") : RUB, 8, 0.2); for (let i = 1; i < n; i++) { ring(F, "coat", P0[i], [1, 0, 0], old ? 0.0075 : 0.0105, 0.014, 0.002, i % 2 ? C_("#5a5d60") : BLACK, 10); }
    /* where it leaves the wall */
    pipe(F, "rubber", front ? [P0[0], [x0 - 0.005, y(x0) - 0.02, s * (W - 0.02)], [x0 - 0.012, y(x0) - 0.1, s * (W - 0.1)]] : [P0[n], [x1 + 0.04, y(x1) - 0.02, s * (W - 0.02)], [x1 + 0.055, y(x1) - 0.1, s * (W - 0.1)]], old ? 0.0075 : 0.0105, RUB, 8, 0.05); { const x = front ? x0 : x1; F.turn("rubber", [[[0, 0.034], [0.008, 0.032]], [[0.008, 0.032], [0.022, 0.018], [0.03, 0]]], [cab + dir * 0.012, y(x) - 0.1, s * (W - 0.1)], [dir, 0, 0], RUB, { seg: 16 }); }
  }
  if (front) {
    /* the brake lines along the left, a pair, clipped to the fender and down at the wheel */
    for (const k of [0, 1]) { const y = (x) => edge(x).y - 0.185 - k * 0.014, z = -(W - 0.008), a = Q.wall + 0.05, b = Math.min(Q.end - 0.12, X + 0.2); line(F, [[Q.wall + 0.03, y(a) - 0.02, z + 0.09], [a, y(a), z], [(a + b) / 2, y((a + b) / 2), z], [b, y(b), z], [b + 0.02, fl + 0.14, z]]); if (!k) for (let i = 0; i < 4; i++) { const x = a + ((b - a) * (i + 0.5)) / 4; F.box("coat", [x, y(x) - 0.007, z], [0.016, 0.034, 0.012], BLACK, null, 0.002); } }
    /* the air conditioning's aluminum lines down the right, to the front: not on an old car */
    if (!old) for (const [k, r] of [[0, 0.009], [1, 0.006]]) for (const d of [0.13, 0.18, 0.23]) { const y = (x) => edge(x).y - d - k * 0.026, z = W - 0.045 - k * 0.012, a = Q.wall + 0.02, m = (a + Q.end) / 2, p = [[a, y(a) - 0.03, W - 0.16 - k * 0.03], [a + 0.05, y(a) - 0.03, W - 0.15 - k * 0.03], [a + 0.12, y(a), z], [m, y(m), z], [Q.end - 0.16, y(Q.end - 0.16), z], [Q.end - 0.06, y(Q.end - 0.1) - 0.05, z - 0.05]]; if (!free(p, 0.009, 4)) continue; pipe(F, "metal", p, r, C_("#c3c7c9"), 9, 0.05); mark(p, 0.01); if (!k) { const q = p[3]; can(F, "coat", [q[0], q[1] + r, q[2]], [0, 1, 0], 0.0075, 0.018, C_("#2454a8"), 12, 0.002); } break; }
  }
  /* THE BOXES AND BOTTLES */
  const L0 = LIST[front ? "front" : "back"][Q.era]; const names = [];
  for (const s of [-1, 1]) for (const [name, share, where] of L0[s]) {
    const T = THING[name]; let done = false;
    for (const u of near(share * long, 0.04, 9)) { const x = at(u); if (x - T.size[0] / 2 < Q.wall + 0.02 || x + T.size[0] / 2 > Q.end - 0.03) continue; const e = edge(x);
      for (const d of where === "shelf" ? [0] : [0.125, 0.17, 0.22, 0.27]) { const p = where === "shelf" ? v3(x, Math.min(edge(x - T.size[0] / 2).y, edge(x + T.size[0] / 2).y, e.y) - 0.074, s * Math.min(e.z - 0.075, W + 0.035 + T.size[2])) : v3(x, e.y - d - T.size[1], s * (W - 0.004 - off)); if (stand(T, basis(v3(s * dir > 0 ? -1 : 1, 0, 0), v3(0, 0, -s), p))) { done = true; names.push(name); break; } }
      if (done) break; }
  }
  cabin(F, Q, { stand, basis, near, at, cab, dir, fl, W, over, free, mark, front, solid, E });
  if (front) nosePanel(F, Q, { W, over, solid, long, old, tin });
  engineSide(F, Q, { solid, free, mark, fl, front, over, L, M, S, old });
  return names;
}

/* THE FRAME AND THE TRAYS: what the bay's floor is made of, and what turns the wheels */
function underneath(F, Q, { solid, stand, free, fl, W, X, at, tin, deep, front, dir, long }) {
  const { C, S, M, L } = Q, x0 = Q.wall, x1 = Q.end, tray = speck(C_("#54585b"), C_("#3d4043"), 9), G = new Forge(); void stand; void free; void at; void long; void dir;
  /* pressed panels lean from the frame's rails down under the engine, with their beads and drain holes */
  for (const s of [-1, 1]) {
    const zo = W - 0.14, zi = 0.2, yo = fl + 0.115, yi = fl + 0.035, sag = (x, k) => 0.007 * Math.max(0, Math.sin((x - x0) * 34)) * smooth(0, 0.15, k) * smooth(1, 0.8, k);
    G.surface("coat", 30, 6, (u, v) => { const x = x0 + (x1 - x0) * u; return v3(x, yo + (yi - yo) * v + sag(x, v), s * (zo + (zi - zo) * v)); }, (u, v, p) => (front ? tray(p) : mix(tray(p), deep, 0.4)), s < 0);
    for (let i = 0; i < 6; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / 6; G.turn("soot", [[[0.001, 0.016], [0.001, 0]]], [x, (yo + yi) / 2 + 0.004, s * (zo + zi) * 0.5], [0, 1, s * -0.35], C_("#060607"), { seg: 12 }); }
    /* the beads pressed in the inner fender, and the plugs in its holes */
    const b = [[x0 + 0.05, X - 0.16], [X + 0.16, x1 - 0.06]]; for (const [a, c] of b) if (c - a > 0.12) { const m = (a + c) / 2, e = Q.lid.edge(m).y; for (let k = 0; k < 3; k++) { const y = e - 0.2 - k * 0.07; if (y > fl + 0.16) F.box(Q.D.foil ? "metal" : "paint", [m, y, s * (W + 0.001)], [c - a, 0.022, 0.016], Q.D.foil ? C_("#b08a30") : tin, null, 0.007); } for (const [i, k] of [[0.2, 0.235], [0.8, 0.305]]) can(F, "rubber", [a + (c - a) * i, e - k, s * (W - 0.001)], [0, 0, -s], 0.013, 0.005, RUB, 14, 0.002); }
  }
  G.box("coat", [(x0 + x1) / 2, fl + 0.02, 0], [x1 - x0, 0.02, 0.4], tray); for (let i = 0; i < 9; i++) G.box("coat", [x0 + ((x1 - x0) * (i + 0.5)) / 9, fl + 0.031, 0], [0.03, 0.008, 0.34], tray, null, 0.003);
  if (front) {
    /* the front subframe's own rails, the lower arms and the steering rack with its boots */
    const xc = Math.min(x1 - 0.2, C.xf + 0.12), xr = xc - 0.2 > x0 + 0.1 ? xc - 0.2 : xc + 0.14; for (const s of [-1, 1]) { G.box("coat", [(xc + x0) / 2, fl + 0.07, s * 0.33], [xc - x0, 0.055, 0.06], speck(BLACK, C_("#33363a"), 14), null, 0.012); for (const [a, b] of [[xc + 0.05, C.xf], [xr - 0.02, C.xf]]) pipe(G, "coat", [[a, fl + 0.09, s * 0.36], [b, fl + 0.07, s * (W - 0.02)]], 0.02, dark, 10); can(G, "rubber", [xc + 0.05, fl + 0.075, s * 0.36], [0, 1, 0], 0.028, 0.034, RUB, 14); }
    pipe(G, "dull", [[xr, fl + 0.135, -0.3], [xr, fl + 0.135, 0.3]], 0.021, cast, 12); for (const s of [-1, 1]) { G.turn("rubber", [Array.from({ length: 15 }, (_, i) => [i * 0.0095, i % 2 ? 0.019 : 0.03])], [xr, fl + 0.135, s * 0.29], [0, -0.03, s], RUB, { seg: 12, step: 1 }); pipe(G, "metal", [[xr, fl + 0.13, s * 0.42], [C.xf - 0.1, fl + 0.12, s * (W - 0.01)]], 0.008, STEEL, 8); }
    /* the column's shaft comes through the wall to it, with its joints */
    const a = v3(x0 + 0.01, fl + 0.37, -0.36), b = v3(xr - 0.0, fl + 0.17, -0.25), d = b.clone().sub(a).normalize(); pipe(G, "dull", [a, b], 0.011, cast, 10); for (const k of [0.09, 0.9]) { const q = a.clone().lerp(b, k); G.box("dull", q.toArray(), [0.05, 0.034, 0.034], iron, [0, Math.atan2(-d.z, d.x), 0], 0.006); } can(G, "rubber", a.toArray(), d.toArray(), 0.034, 0.03, RUB, 16);
  } else {
    /* behind the seats: the axle's shafts out to the wheels in their boots, the arms under them */
    const yg = S.yc - 0.015, rear = C.sits === "rear"; for (const s of [-1, 1]) {
      const a = v3(C.xr, rear ? S.yc - 0.05 : yg, s * 0.13), b = v3(C.xr, C.r, s * (C.half - 0.2)), d = b.clone().sub(a).normalize(), q = (k) => a.clone().addScaledVector(d, k).toArray(), T = a.distanceTo(b);
      can(G, "dull", q(0), d.toArray(), 0.055, 0.05, cast, 20, 0.006); G.turn("rubber", [[[0.05, 0.05], [0.058, 0.046], [0.066, 0.05], [0.074, 0.041], [0.082, 0.044], [0.09, 0.034], [0.098, 0.037], [0.106, 0.027], [0.12, 0.022]]], q(0), d.toArray(), RUB, { seg: 18 }); pipe(G, "dull", [q(0.1), q(T)], 0.0145, iron, 10);
      for (const [x, y] of [[C.xr + 0.24, fl + 0.06], [C.xr - 0.2, fl + 0.06]]) { if (x > x0 + 0.04 && x < x1 - 0.04) pipe(G, "coat", [[x, y, s * 0.26], [C.xr, y - 0.01, s * (C.half - 0.24)]], 0.017, dark, 10); }
    }
    for (const x of [C.xr + 0.24, C.xr - 0.2]) if (x > x0 + 0.05 && x < x1 - 0.05) G.box("coat", [x, fl + 0.07, 0], [0.05, 0.05, W * 1.7], speck(BLACK, C_("#33363a"), 14), null, 0.01);
  }
  if (C.sits === "across") {   // the gearbox on the engine's end, its arm and the cables that shift it
    const H = new Forge(); H.turn("dull", [[[0, 0.15], [0.012, 0.155]], [[0.012, 0.155], [0.05, 0.15], [0.09, 0.125]]], [0, 0, 0], [-1, 0, 0], by(cast), { seg: 24 }); H.box("dull", [-0.16, -0.03, 0.01], [0.17, 0.2, 0.23], cast, null, 0.024); for (let k = 0; k < 5; k++) H.box("dull", [-0.105 - k * 0.028, -0.03, 0.01], [0.006, 0.212, 0.242], cast); can(H, "dull", [-0.244, -0.02, 0.02], [-1, 0, 0], 0.085, 0.03, cast, 24, 0.008);
    can(H, "dull", [-0.15, 0.07, -0.02], [0, 1, 0], 0.026, 0.045, cast, 16); H.box("dull", [-0.15, 0.12, 0.01], [0.02, 0.008, 0.1], ZINC); can(H, "coat", [-0.2, 0.07, 0.06], [0, 1, 0], 0.012, 0.03, BLACK, 10); F.join(H, S.E); solid.add(new Forge().join(H, S.E)); const a = Q.toCar(v3(-0.15, 0.122, 0.05)); for (const k of [0, 1]) pipe(F, "coat", [a.clone().add(v3(0, 0.002, k * 0.03)), [(a.x + x0) / 2, a.y + 0.07, a.z + 0.03 + k * 0.03], [x0 + 0.02, a.y + 0.02, a.z + 0.06 + k * 0.03]], 0.0055, BLACK, 7, 0.1);
  }
  /* what the engine sits on */
  if (C.sits !== "across") for (const s of [-1, 1]) { const p = Q.toCar(v3(L * 0.55, -0.02, s * (M.kind === "flat" ? 0.1 : 0.13))), e = v3(p.x, fl + 0.12, s * (W - 0.14)), m = p.clone().lerp(e, 0.62); G.box("coat", p.clone().lerp(m, 0.5).toArray(), [0.075, 0.03, p.distanceTo(m)], dark, [Math.atan2(p.y - m.y, Math.abs(m.z - p.z)) * s, 0, 0], 0.006); can(G, "rubber", [m.x, e.y - 0.0, m.z], [0, 1, 0], 0.04, Math.max(0.03, m.y - e.y), RUB, 18, 0.006); can(G, "metal", [m.x, m.y + 0.014, m.z], [0, 1, 0], 0.012, 0.02, ZINC, 8, 0.002); }
  F.join(G); solid.add(G);
}

/* AHEAD OF AN ENGINE THAT SITS WELL BACK: a pressed panel that carries the radiator's air down and out, louvered, with the header tank and the oil's cooler on it */
function deck(F, Q, E, { solid, stand, basis, fl, W, old }) {
  let nose = -9; for (const [, b] of E.by) for (let i = 0; i < b.pos.length; i += 3) nose = Math.max(nose, b.pos[i]); const R = Q.rad, xa = nose + 0.05, xb = R.x + 0.035; if (xb - xa < 0.2) return;
  const G = new Forge(), ya = fl + 0.13, yb = Math.min(R.y0 + 0.62 * (R.y1 - R.y0), ya + 0.2), zw = W - 0.17, y = (x) => ya + (yb - ya) * smooth(xa, xb, x), c = mix(Q.paint, C_("#050505"), 0.3), n = Math.max(2, Math.floor((xb - xa - 0.12) / 0.075));
  G.surface("paint", 14, 10, (u, v) => { const x = xa + (xb - xa) * u; return v3(x, y(x), -zw + 2 * zw * v); }, c, false); G.box("paint", [xa, ya - 0.03, 0], [0.012, 0.06, zw * 2], c); for (const s of [-1, 1]) G.surface("paint", 8, 2, (u, v) => { const x = xa + (xb - xa) * u; return v3(x, y(x) - 0.12 * v, s * zw); }, c, s > 0);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = xa + 0.09 + i * 0.075; G.box("soot", [x + 0.012, y(x) + 0.001, s * zw * 0.5], [0.011, 0.004, zw * 0.42], C_("#060607")); G.box("paint", [x, y(x) + 0.006, s * zw * 0.5], [0.022, 0.004, zw * 0.46], c, [0, 0, 0.5]); }
  for (const z of [-zw * 0.9, 0, zw * 0.9]) G.box("paint", [(xa + xb) / 2, (y(xa) + y(xb)) / 2 + 0.004, z], [Math.hypot(xb - xa, y(xb) - y(xa)) * 0.8, 0.012, 0.03], c, [0, 0, Math.atan2(y(xb) - y(xa), xb - xa)], 0.004);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bolt(G, [xa + 0.03 + ((xb - xa - 0.06) * i) / 3, y(xa + 0.03 + ((xb - xa - 0.06) * i) / 3), s * (zw - 0.02)], [0, 1, 0], 0.007, 0.006, ZINC);
  F.join(G); solid.add(G); const m = basis(v3(0, 0, 1), v3(-1, 0, 0), v3(0, 0, 0)), try_ = (T, zs, xs) => { for (const x of xs) for (const z of zs) for (const h of [0.004, 0.03, 0.06, 0.09]) if (stand(T, m.clone().setPosition(x, y(x - T.size[2]) + h, z))) return true; return false; };
  const metal = old ? speck(C_("#9f8050"), C_("#82673c"), 20) : SILVER, header = { size: [0.4, 0.13, 0.12], build(H) { can(H, "metal", [-0.17, 0.06, 0.06], [1, 0, 0], 0.048, 0.34, metal, 24, 0.01); for (const s of [-1, 1]) { ring(H, "coat", [s * 0.1, 0.06, 0.06], [1, 0, 0], 0.048, 0.02, 0.0025, BLACK, 24); H.box("coat", [s * 0.1, 0.012, 0.06], [0.02, 0.024, 0.07], BLACK); } can(H, "metal", [0.03, 0.105, 0.06], [0, 1, 0], 0.024, 0.014, metal, 16); can(H, "metal", [0.03, 0.117, 0.06], [0, 1, 0], 0.03, 0.01, STEEL, 18); hose(H, [[-0.17, 0.06, 0.06], [-0.2, 0.06, 0.06], [-0.215, 0.0, 0.05]], 0.014); clamp(H, [-0.176, 0.06, 0.06], [1, 0, 0], 0.0145); } };
  const zs = [0.1, 0.16, 0.05, 0, -0.06, 0.22], xs = [xb - 0.05, xb - 0.1, xb - 0.15, xb - 0.2, xb - 0.27]; try_(header, zs, xs);
  /* the braces from the radiator's frame back to the front member */
  if (xb - xa > 0.34) for (const s of [-1, 1]) { const a = [xb - 0.01, yb + 0.1, s * 0.1], b = [xa + 0.05, ya + 0.09, s * (zw - 0.03)], p = bend([a, b], 0.05); if (p.some((q, i) => i > p.length * 0.25 && i < p.length * 0.75 && solid.hit([q.x - 0.014, q.y - 0.014, q.z - 0.014], [q.x + 0.014, q.y + 0.014, q.z + 0.014]))) continue; pipe(F, "coat", [a, b], 0.013, dark, 12, 0.05, true); for (const q of [a, b]) F.box("coat", [q[0], q[1] - 0.05, q[2]], [0.03, 0.09, 0.036], dark, null, 0.004); }
}

/* THE CABIN'S WALL: its quilt, the heater, the wiper's motor, where the wires and the cables come through */
function cabin(F, Q, { stand, basis, near, cab, dir, fl, W, over, free, mark, front, solid, E }) {
  const old = Q.era === "old", top = (z) => Math.min(over(cab + dir * 0.02, z) - 0.06, Q.lid.edge(cab).y + 0.03), hang = (T, z, d, tries = 5) => { for (const q of near(z, 0.05, tries)) for (const k of [0, 0.05]) { if (Math.abs(q) + T.size[0] / 2 > W - 0.02) continue; const y = top(q) - d - k - T.size[1]; if (stand(T, basis(v3(0, 0, 1), v3(dir, 0, 0), v3(cab + dir * 0.012, y, q)))) return [q, y]; } return null; };
  if (!old) {   // felt or foil, quilted, pinned with round clips; an old car's wall is bare paint
    const z0 = W - 0.14, y0 = fl + 0.14, face = Q.era === "new" ? C_("#8d9295") : C_("#2b2d30"), hi = Q.era === "new" ? C_("#b4b9bc") : C_("#3a3d41"), q = (y, z) => 0.5 + 0.25 * (Math.cos(((y - y0) * 6.2832) / 0.11) * Math.cos((z * 6.2832) / 0.13) + 1) - 0.25;
    F.surface(Q.era === "new" ? "dull" : "rubber", 16, 44, (u, v) => { const z = -z0 + 2 * z0 * v, t = top(z) - 0.12, y = y0 + (t - y0) * u, r = smooth(0, 0.06, u) * smooth(1, 0.94, u) * smooth(0, 0.03, v) * smooth(1, 0.97, v); return v3(cab + dir * (0.013 + 0.017 * r * (0.55 + q(y, z))), y, z); }, (u, v, p) => mix(face, hi, 0.25 + 0.75 * q(p.y, p.z)), dir < 0);
    for (let i = 0; i < 6; i++) for (const u of [0.3, 0.8]) { const z = -z0 * 0.86 + (i * z0 * 1.72) / 5; can(F, "coat", [cab + dir * 0.026, y0 + (top(z) - 0.12 - y0) * u, z], [dir, 0, 0], 0.012, 0.006, BLACK, 12, 0.003); }
  } else for (const z of [-0.2, 0.0, 0.2]) F.box("paint", [cab + dir * 0.006, fl + 0.3, z], [0.02, 0.22, 0.03], mix(Q.paint, C_("#050505"), 0.35), null, 0.008);
  if (front) {
    if (old) {   // its heater's box, where the hoses already go; only the engine can be in its way
      const only = new Solid([Q.wall - 0.3, 0, -Q.C.half], [Q.end + 0.3, 1.3, Q.C.half]).add(E); for (const z of [0.3, 0.27, 0.34]) { const y = top(z) - 0.15 - HEATER.size[1], x = cab + 0.012, lo = [x, y, z - 0.17], hi = [x + 0.14, y + 0.23, z + 0.17]; if (y < fl || only.hit(lo, hi)) continue; const H = new Forge(); HEATER.build(H, Q); F.join(H, basis(v3(0, 0, 1), v3(1, 0, 0), v3(x, y, z))); solid.fill(lo, hi); break; }
    } hang(WIPER, old ? -0.12 : 0.02, 0.0); hang(THING.clutch, -0.24, 0.08, 3);
    const g = hang(SOCKET, 0.14, 0.0) ?? hang(SOCKET, -0.1, 0.03); if (g) { const [z, y] = g, a = [cab + 0.055, y + 0.04, z]; for (const s of [-1, 1]) { const p = [a, [a[0] + 0.05, a[1] + 0.02, z + s * 0.02], [a[0] + 0.06, a[1] + 0.02, z + s * 0.14], [a[0] + 0.01, a[1] + 0.0, z + s * 0.26]]; if (free(p, 0.01)) { pipe(F, "rubber", p, 0.009, RUB, 8, 0.05); mark(p); } } }
    hang(GROMMET, 0.38, 0.12); hang(PLATE, -0.02, 0.01, 7) ;
  } else { hang(SOCKET, 0.32, 0.02); hang(SOCKET, -0.32, 0.02); hang(PLATE, 0.1, 0.02, 6); hang(GROMMET, -0.2, 0.1); }
}

/* THE PANEL OVER THE RADIATOR, the corners behind the lamps */
function nosePanel(F, Q, { W, over, solid, long, old, tin }) {
  const { lid, C } = Q, xe = Q.end, e = lid.edge(xe), yl = Math.min(lid.edge(xe - 0.055).y, lid.mid(xe - 0.01), lid.mid(lid.x1)) - 0.01, xp = xe - 0.01; void long; void solid; void C;
  /* each lamp's back, its rubber boot and its wires */
  for (const s of [-1, 1]) { const y = e.y - 0.15, z = s * (W - 0.02); can(F, "coat", [xe + 0.0, y, z], [-1, 0, 0], 0.075, 0.05, dark, 24, 0.012); F.turn("rubber", [[[0.05, 0.06], [0.06, 0.045], [0.072, 0.04]], [[0.072, 0.04], [0.076, 0]]], [xe, y, z], [-1, 0, 0], RUB, { seg: 20 }); plug(F, [xe - 0.085, y, z], [0.024, 0.026, 0.034], CHAR); hose(F, [[xe - 0.095, y, z], [xe - 0.12, y + 0.01, z], [xe - 0.13, y + 0.06, z + s * 0.05], [xe - 0.1, e.y - 0.055, s * (e.z - 0.06)]], 0.005); }
  /* the lid's prop laid in its clips, the latch's cable, and the paper labels */
  const y = yl - 0.012; pipe(F, "metal", [[xp + 0.012, y, W * 0.86], [xp + 0.012, y + 0.002, 0.1], [xp + 0.006, y + 0.002, 0.07]], 0.0045, STEEL, 7, 0.02); for (const z of [0.18, 0.36]) F.box("coat", [xp + 0.012, y, z], [0.018, 0.014, 0.014], C_("#c9a227"), null, 0.003);
  pipe(F, "coat", [[xp - 0.01, y - 0.004, 0.0], [xp - 0.03, y - 0.004, -0.06], [xp - 0.024, y - 0.004, -0.3], [xp - 0.05, y - 0.02, -(W - 0.03)], [xp - 0.2, lid.edge(xp - 0.2).y - 0.075, -(W + 0.04)]], 0.0035, BLACK, 6, 0.05);
  if (!old) { label(F, [xp - 0.002, y - 0.0115, -0.2], [0.042, 0.09], "y", "yellow"); label(F, [xp - 0.002, y - 0.0115, -0.34], [0.042, 0.13], "y"); } void tin; void over;
}

/* ON THE ENGINE'S FLANKS AND ROUND IT: the starter, the oil filter, the pump and the compressor by the belt, the dipstick, the cables and hoses that tie it to the bay */
function engineSide(F, Q, { solid, free, mark, front, over, L, M, old }) {
  const put = (f, spots, r, len, ax = [1, 0, 0]) => { for (const p of spots) { const a = Q.toCar(v3(...p)), d = Q.turn(v3(...ax)), b = a.clone().addScaledVector(d, len), q = r * 0.8, lo = [Math.min(a.x, b.x) - (Math.abs(d.x) > 0.5 ? 0 : q), Math.min(a.y, b.y) - (Math.abs(d.y) > 0.5 ? 0 : q), Math.min(a.z, b.z) - (Math.abs(d.z) > 0.5 ? 0 : q)], hi = [Math.max(a.x, b.x) + (Math.abs(d.x) > 0.5 ? 0 : q), Math.max(a.y, b.y) + (Math.abs(d.y) > 0.5 ? 0 : q), Math.max(a.z, b.z) + (Math.abs(d.z) > 0.5 ? 0 : q)]; if (solid.hit(lo, hi)) continue; f(a.toArray(), d.toArray()); solid.fill(lo, hi); return a; } return null; };
  const w = M.kind === "flat" ? 0.18 : M.kind === "rotary" ? 0.2 : 0.2, spot = (x, y) => [-1, 1].map((s) => [x, y, s * w]);
  /* the starter by the flywheel, the filter by the sump, the compressor low at the front */
  put((a, d) => { can(F, "dull", a, d, 0.038, 0.15, speck(C_("#5a5e61"), C_("#74797c"), 26), 18); can(F, "dull", v3(...a).add(v3(0, 0.05, 0)).toArray(), d, 0.021, 0.09, cast, 14); }, spot(0.03, -0.06), 0.05, 0.16);
  put((a, d) => { can(F, "coat", a, d, 0.036, 0.09, Q.up > 2 ? C_("#1f5fae") : old ? C_("#c9691e") : C_("#d8d8d4"), 20, 0.008); }, [...spot(L * 0.62, -0.05), ...spot(L * 0.62, 0.03)], 0.036, 0.09, [0, 0, 1]);
  if (!old) put((a, d) => { can(F, "dull", a, d, 0.058, 0.13, cast, 22, 0.01); for (let i = 0; i < 4; i++) ring(F, "dull", v3(...a).addScaledVector(v3(...d), 0.03 + i * 0.024).toArray(), d, 0.058, 0.007, 0.004, cast, 22); }, [[L - 0.13, 0.02, 0.21], [L - 0.13, 0.02, -0.21], [L - 0.13, -0.06, 0.22], [L - 0.13, -0.06, -0.22]], 0.058, 0.13);
  /* the dipstick, its loop where a hand finds it */
  for (const [x, s] of [[0.42, 1], [0.42, -1], [0.62, 1], [0.62, -1], [0.24, 1], [0.24, -1]]) {
    const y1 = Math.min((Q.coverTop ?? 0.3) + 0.01, Q.top - 0.05), z = M.kind === "v" ? 0.33 : M.kind === "flat" ? 0.36 : 0.22, p = [Q.toCar(v3(L * x, 0.0, s * (z - 0.05))), Q.toCar(v3(L * x + 0.01, y1 * 0.5, s * z)), Q.toCar(v3(L * x + 0.02, y1, s * (z + 0.015)))].map((q) => q.toArray()); if (!free(p, 0.01, 4)) continue;
    pipe(F, "metal", p, 0.0045, STEEL, 7, 0.1); const t = v3(...p[2]); F.add("coat", new THREE.TorusGeometry(0.013, 0.003, 7, 16), new THREE.Matrix4().makeTranslation(t.x, t.y + 0.014, t.z), C_("#e0a91c")); mark(p, 0.012); break;
  }
  /* what ties it to the bay: a loom, a ground strap, the throttle's cable, fuel lines, each only where the way is clear */
  const cab = front ? Q.wall : Q.end, dir = front ? 1 : -1, tie = (pts, r, col, finish = "rubber", R = 0.07) => { const q = pts.map((p) => (p.isVector3 ? p.toArray() : p)), t = q[q.length - 1], w = q[q.length - 2]; if (!solid.hit(t.map((v) => v - 0.02), t.map((v) => v + 0.02)) || q.some((p) => p[1] > over(p[0], p[2]) - 0.025) || !free(q, r + 0.002, 4)) return false; pipe(F, finish, q, r, col, r > 0.008 ? 9 : 7, R); mark(q, r); if (r > 0.0045) F.turn("rubber", [[[0, r + 0.013], [0.007, r + 0.012]], [[0.007, r + 0.012], [0.018, r + 0.003]]], q[0], v3(...q[1]).sub(v3(...q[0])).normalize().toArray(), RUB, { seg: 14, step: 1 }); { const d = v3(...w).sub(v3(...t)).normalize(); if (r > 0.0045) can(F, finish === "metal" ? "dull" : "coat", t, d.toArray(), r * 1.9, r * 3.4, finish === "metal" ? ZINC : CHAR, 10, 0.002); } return true; };
  const yw = Q.lid.edge(cab).y - 0.12, back = (x, y, z) => Q.toCar(v3(x, y, z)), cv = Q.coverTop ?? 0.3;
  const tops = Q.across ? [[0.3, 0, 0], [0.5, 0, 0], [0.7, 0, 0]] : [[0.06, 0, 1], [0.06, 0, -1], [0.2, 0, 1], [0.2, 0, -1]], spread = M.kind === "v" ? 0.2 : M.kind === "flat" ? 0.26 : 0.06;
  if (!Q.across) some: for (const [x, , s] of tops) for (const down of [0.02, 0.05, 0.09, 0.14, 0.2]) for (const h of [0.03, 0.07]) if (tie([[cab + dir * 0.012, yw, (s || -1) * 0.3], [cab + dir * 0.09, yw + h, (s || -1) * 0.27], back(L * x, cv + 0.05, s * spread).add(v3(-dir * 0.03, 0, 0)), back(L * x, cv - down, s * spread)], old ? 0.0055 : 0.0095, RUB)) break some;   // the engine's loom, over from the wall
  for (const h of [0.05, 0.09, 0.02]) if (Q.mouth && tie([[cab + dir * 0.012, yw + 0.02, -0.17], [cab + dir * 0.13, yw + 0.02 + h, -0.18], Q.toCar(Q.mouth.at.clone().add(v3(-0.05, 0.07, -0.05))), Q.toCar(Q.mouth.at.clone().add(v3(-0.02, 0.03, -0.045)))], 0.004, BLACK, "coat", 0.12)) break;   // the throttle's cable
  fuel: for (const s of M.kind === "inline" || M.kind === "rotary" ? [-1] : [-1, 1]) for (const y of [0.92, 0.8]) for (const z of [0.12, 0.17, 0.22, 0.27]) if (!Q.across && tie([[cab + dir * 0.012, yw - 0.1, s * 0.3], [cab + dir * 0.09, yw - 0.1, s * (z + 0.07)], back(L * 0.22, cv * y, s * (z + 0.06)), back(L * 0.3, cv * y, s * z)], 0.0055, old ? C_("#b87a4a") : C_("#8f9396"), "metal", 0.04)) break fuel;   // fuel
}
