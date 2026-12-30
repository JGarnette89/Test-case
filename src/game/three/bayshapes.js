/* The small shapes and colors an engine bay is made of, shared by the engine and its pipes (enginebay.js) and by what stands round them (baydress.js). Drawn only in the garage. Meters. */
import * as THREE from "three";
import { Forge, bend, v3, rgb, mix, fbm, noise } from "./forge.js";

const kept = {};
export const C_ = (h) => (kept[h] ??= rgb(h)), ALU = C_("#a7abad"), ALU2 = C_("#8a8f92"), IRON = C_("#3d3f42"), BLACK = C_("#17181a"), CHAR = C_("#26282b"), CHROME = C_("#e8eaeb"), ZINC = C_("#b9b08c"), STEEL = C_("#b4b8ba"), RUB = C_("#131314"), BRASS = C_("#c89b45"), GOLD = C_("#d9a83c"), CARBON = C_("#1c1e21");
export const speck = (a, b, k = 46) => (p) => mix(a, b, fbm(p, k)), cast = speck(ALU, ALU2), iron = speck(IRON, C_("#524d48"), 30), dark = speck(BLACK, CHAR, 20);
export const crinkle = (c) => { const d = mix(c, C_("#000000"), 0.3); return (p) => mix(d, c, noise(p.x * 420, p.y * 420, p.z * 420)); };
export const weave = (p) => mix(C_("#101113"), C_("#3a3d42"), (Math.floor(p.x * 90) + Math.floor((p.z + p.y) * 90)) & 1 ? 0.75 : 0.1);
export const by = (f) => (f.isColor ? f : (s, v, p) => f(p));

/* an outline of [z, y] points pulled along x from x0 to x1 */
export function ext(F, m, pts, x0, x1, col, bevel = 0) { const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y))); s.closePath(); return F.plate(m, s, x1 - x0, [(x0 + x1) / 2, 0, 0], [1, 0, 0], col, { bevel }); }
/* A plain color needs no points along a straight, so there a pipe keeps only its bends, and a can its corners: half the triangles of a bay. */
const spare = (path, plain) => path.filter((p, i) => { const a = path[i - 1], b = path[i + 1]; return !a || (!plain && i % 4 === 0) || !b || p.clone().sub(a).normalize().dot(b.clone().sub(p).normalize()) < 0.99995; }), coarse = (col) => (col.isColor ? 9 : 0.045);
export const pipe = (F, m, pts, r, col, seg = 12, R = 0.05, caps = false) => { const path = bend(pts.map((p) => (p.isVector3 ? p.toArray() : p)), R, 0.24); return F.tube(m, spare(path, col.isColor), r, by(col), { seg, caps }); };
export const can = (F, m, at, dir, r, h, col, seg = 18, lip = 0.004) => F.turn(m, [[[0, 0], [0, r - lip]], [[0, r - lip], [lip, r]], [[lip, r], [h - lip, r]], [[h - lip, r], [h, r - lip]], [[h, r - lip], [h, 0]]], at, dir, by(col), { seg, step: coarse(col) });
export const ring = (F, m, at, dir, r, w, t, col, seg = 20) => F.turn(m, [[[-w / 2, r], [-w / 2, r + t]], [[-w / 2, r + t], [w / 2, r + t]], [[w / 2, r + t], [w / 2, r]]], at, dir, by(col), { seg, step: coarse(col) });
export const bolt = (F, at, dir, r = 0.0062, h = 0.006, col = ZINC) => F.turn("dull", [[[0, r], [h, r]], [[h, r], [h, 0]]], at, dir, col, { seg: 6 });
export const clamp = (F, at, dir, r) => { ring(F, "metal", at, dir, r, 0.009, 0.0025, STEEL, 16); };
/* a hose or a charge pipe: metal with a rubber joint and two clamps at each end that is asked for */
export function charge(F, pts, r, col, m = "metal", ends = [1, 1], R = 0.06) {
  const path = bend(pts.map((p) => (p.isVector3 ? p.toArray() : p)), R, 0.2); F.tube(m, path, r, by(col), { seg: 16 });
  const n = path.length - 1; [[path[0], path[1], ends[0]], [path[n], path[n - 1], ends[1]]].forEach(([a, b, on]) => { if (!on) return; const d = b.clone().sub(a).normalize(); F.turn("rubber", [[[-0.02, r + 0.003], [0.035, r + 0.003]]], a.toArray(), d.toArray(), RUB, { seg: 16 }); for (const k of [-0.012, 0.026]) clamp(F, a.clone().addScaledVector(d, k).toArray(), d.toArray(), r + 0.003); });
}
/* a cone filter, its pleats and its cap; `dir` the way it points away from the engine */
export function cone(F, at, dir, r = 0.06, L = 0.13) {
  F.turn("rubber", [[[-0.02, r * 0.72], [0, r * 0.72]], [[0, r * 0.72], [0.004, r * 1.06], [0.016, r * 1.06]]], at, dir, RUB, { seg: 22 });
  F.turn("rubber", [[[0.016, r], [L - 0.014, r * 0.74]]], at, dir, (s, v, p) => (Math.round(v * 80) & 1 ? C_("#7d1512") : C_("#c8322a")), { seg: 80, wrap: (s, q, th) => q * (1 + 0.035 * Math.sin(th * 40)) });
  F.turn("polish", [[[L - 0.016, r * 0.76], [L, r * 0.76]], [[L, r * 0.76], [L + 0.004, r * 0.66], [L + 0.004, 0]]], at, dir, CHROME, { seg: 24 });
}
/* an intercooler: end tanks and thin fins, [sx, sy, sz] with its tanks at ±z, tilted by `rot` */
export function cooler(F, at, [sx, sy, sz], rot = [0, 0, 0], tank = ALU, tankFin = "dull") {
  const G = new Forge(), n = Math.round(sz / 0.0125), flat = sy < sx;
  G.box("dull", [0, 0, 0], [sx * 0.97, sy * 0.92, sz], C_("#4e5356")); for (let i = 0; i <= n; i++) G.box("metal", [0, 0, -sz / 2 + (i * sz) / n], flat ? [sx, sy * 0.96, 0.003] : [sx, sy * 0.98, 0.003], C_("#c3c8ca"));
  for (let k = 0; k < 3; k++) flat ? G.box("metal", [-sx / 2 + (k * sx) / 2, sy / 2, 0], [0.012, 0.006, sz], C_("#d5d9da")) : G.box("metal", [0, -sy / 2 + (k * sy) / 2, 0], [sx + 0.004, 0.01, sz], C_("#d5d9da"));
  for (const s of [-1, 1]) G.box(tankFin, [0, 0, s * (sz / 2 + 0.026)], [sx * 0.96, sy * 0.98, 0.055], by2(tank), null, 0.012);
  F.join(G, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at));
}
export const by2 = (c) => (c.isColor ? c : (p) => c(p));
export const reservoir = (F, at, [sx, sy, sz], cap = BLACK, fluid = null) => { F.box("coat", at, [sx, sy, sz], (p) => (fluid && p.y < at[1] ? mix(C_("#d9d6c8"), fluid, 0.35) : C_("#dcd9cc")), null, 0.014); can(F, "coat", [at[0], at[1] + sy / 2, at[2]], [0, 1, 0], 0.021, 0.018, cap, 16); };
