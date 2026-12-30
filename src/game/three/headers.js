/* =====================================================================
   HEADERS AND TURBOS for every engine the garage has (Jay, 27 December 2026: "Exhausts on every car"). Drawn in the engine's own frame (sheets.js E): x from the bell housing to the pulleys, y up from the crank, z toward the exhaust.
   A tube runs from each port to a collector. Which tube goes to which place in the collector, and how far each stands out before it turns, is not drawn by hand: it is searched for (`route`), so that no tube of any engine passes through
   another or through the block, and tools/verify-exhaust.mjs measures that it holds.
   ===================================================================== */
import * as THREE from "three";
import { PAIR } from "../chassis.js";
import { Forge, bend, v3, rgb, mix, smooth, fbm, noise, heat, flangeShape, ovalShape, facing } from "./forge.js";

const INOX = rgb("#d6d5d0"), IRON = rgb("#4b403a"), RUST = rgb("#5a3a28"), SCALE = rgb("#3c2a20"), WELD = rgb("#9c958c"), ALU = rgb("#b4b7b8"), ZINC = rgb("#b9b08c"), BRASS = rgb("#b08a4c"), STEEL = rgb("#b9bcbd");
export const iron = (p) => { const n = fbm(p, 40), g = noise(p.x * 420, p.y * 420, p.z * 420); return mix(mix(IRON, RUST, smooth(0.35, 0.7, n)), rgb("#74452b"), 0.3 * smooth(0.5, 0.9, g)); };
const ironC = (s, v, p) => iron(p), cast = (p) => mix(ALU, rgb("#8d9091"), fbm(p, 55)), castC = (s, v, p) => cast(p);
const hot = (base, spots, run) => (s, v, p, L) => { let h = run[0] + (run[1] - run[0]) * (s / L); for (const [at, reach, k] of spots) h = Math.max(h, k * (1 - Math.min(1, Math.abs(s - (at < 0 ? L + at : at)) / reach))); return heat(h + 0.05 * (noise(p.x * 60, p.y * 60, p.z * 60) - 0.5) * (h > 0.05 ? 1 : 0), base); };

/* THE PORTS of one bank, on its right (a left bank is its mirror image): where each is and the way it faces. */
export function portsOf(M) {
  if (M.kind === "inline") return { d: v3(0, 0, 1), at: Array.from({ length: M.n }, (_, i) => v3(0.176 + i * M.pitch, 0.195, 0.15)) };
  if (M.kind === "rotary") return { d: v3(0, 0, 1), at: [0, 1].map((i) => v3(0.12 + i * M.pitch, -0.01, 0.165)) };
  const h = M.lean, up = v3(0, Math.cos(h), Math.sin(h)), e = v3(0, -Math.sin(h), Math.cos(h)), base = M.kind === "flat" ? up.clone().multiplyScalar(0.235).addScaledVector(e, 0.075) : up.clone().multiplyScalar(0.21).addScaledVector(e, 0.085);
  return { d: e, at: Array.from({ length: M.n }, (_, i) => base.clone().setX((M.len - (M.n - 1) * M.pitch) / 2 - 0.01 + i * M.pitch)) };
}
/* The four nuts of the head joint, two a bank where there are two: { at, dir }. */
export function nutsOf(M, both) {
  const P = portsOf(M), out = [], n = P.at.length, w = v3(1, 0, 0).cross(P.d).normalize();
  const spot = (x, k) => P.at[0].clone().setX(x).addScaledVector(P.d, 0.011).addScaledVector(w, k);
  if (both) { const a = P.at[0].x, b = P.at[n - 1].x, q = n > 2 ? [a + M.pitch / 2, b - M.pitch / 2] : [a - 0.042, b + 0.042]; for (const s of [1, -1]) for (const x of q) { const p = spot(x, 0.004), d = P.d.clone(); if (s < 0) { p.z *= -1; d.z *= -1; } out.push({ at: p, dir: d }); } return out; }
  if (M.kind === "rotary") return [[1.24, 0], [0.34, 0.6], [-0.34, -0.6], [-1.24, 0]].map(([i, k]) => ({ at: spot((P.at[0].x + P.at[1].x) / 2 + i * 0.1, k * 0.05), dir: P.d.clone() }));
  const gaps = Array.from({ length: n + 1 }, (_, i) => P.at[0].x + (i - 0.5) * M.pitch), use = [n, Math.round(n * 0.66), Math.round(n * 0.33), 0];
  return use.map((i) => ({ at: spot(gaps[i], -0.003), dir: P.d.clone() }));
}

/* ---------------------------------------------------------------- the search */
const PATTERN = { 2: [[-1.03, 0], [1.03, 0]], 3: [[-1.03, -0.6], [1.03, -0.6], [0, 1.19]], 4: [[-1.04, 1.04], [1.04, 1.04], [-1.04, -1.04], [1.04, -1.04]], 5: Array.from({ length: 5 }, (_, k) => [1.76 * Math.cos(1.571 + k * 1.2566), 1.76 * Math.sin(1.571 + k * 1.2566)]), 6: [[-1.04, 2.08], [1.04, 2.08], [-1.04, 0], [1.04, 0], [-1.04, -2.08], [1.04, -2.08]] };
export const mouthOf = (n) => (n === 6 ? 3.35 : n === 5 ? 2.78 : n === 4 ? 2.5 : n === 3 ? 2.2 : 2.05);
const pathOf = (p, d, o, q, C, dir, lead, m) => { const a = p.clone().addScaledVector(d, o), c = q.clone().addScaledVector(dir, -lead), k = a.clone().lerp(c, m).addScaledVector(d, 0.012 + o * 0.12); return [p, a, k, c, q]; };
const sample = (pts) => { const out = []; for (let i = 1; i < pts.length; i++) { const n = i === 1 ? 2 : 5; for (let k = i === 1 ? 1 : 0; k < n; k++) out.push(pts[i - 1].clone().lerp(pts[i], k / n)); } out.push(pts[pts.length - 1]); return out; };
/* What a tube has to keep clear of (engine frame): the block with its pan, the heads, the bell housing. How far inside, m (0 clear). */
export function inside(M, p, r) {
  let d = 0; const half = M.kind === "flat" ? 0.13 : M.kind === "v" ? 0.125 : M.kind === "rotary" ? 0.15 : 0.112;
  const low = M.kind === "flat" ? -0.16 : -0.2;
  if (p.x > -r && p.x < M.len + r && p.y > low - r && p.y < 0.2) d = Math.max(d, Math.min(half + r - Math.abs(p.z), p.y - (low - r)));
  if (p.x <= 0 && p.x > -0.2) d = Math.max(d, (p.x > -0.06 ? 0.14 : 0.115) + r - Math.hypot(p.y, p.z));
  return Math.max(0, d);
}
const found = new Map();
/* The tubes from a bank's ports into a collector at `C` facing `dir`: a path a port, and the least room left between any two (m, less than 0 where they touch). Four turns of the collector's pattern are tried; in each, the tubes start in a
   few orders and are improved, one tube or two at a time, until nothing helps. */
export function route(M, ports, d, C, dir, r, key) {
  if (key && found.has(key)) return found.get(key);
  const n = ports.length, OUT = [0.045, 0.07, 0.1, 0.135], MID = [0.3, 0.55, 0.8], V = OUT.flatMap((o) => MID.map((m) => [o, m])), nv = V.length, lead = 0.075 + 0.006 * n;
  let win = null;
  for (const turn of n === 2 ? [0, Math.PI / 2] : [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) {
    const F = facing(C, dir, turn), slots = PATTERN[n].map(([a, b]) => v3(a * r, b * r, 0).applyMatrix4(F));
    const O = ports.map(() => new Map()), opt = (i, k) => { let q = O[i].get(k); if (!q) { const [o, m] = V[k % nv], pts = pathOf(ports[i], d, o, slots[Math.floor(k / nv)], C, dir, lead, m), sm = sample(pts); let bad = 0; sm.forEach((x, a) => { if (a > 1) bad += inside(M, x, r); }); O[i].set(k, (q = { pts, sm, cost: bad * 60 + o * 0.6 })); } return q; };
    const G = new Map(), gap = (i, a, j, b) => { const k = ((i * 8 + j) * 1024 + a) * 1024 + b; let q = G.get(k); if (q == null) { const A = opt(i, a).sm, B = opt(j, b).sm; let m = 9; for (let x = 0; x < A.length - 5; x++) for (let y = 0; y < B.length - 5; y++) m = Math.min(m, A[x].distanceToSquared(B[y])); G.set(k, (q = Math.sqrt(m) - 2 * r)); } return q; };   // not at the mouth, where they lie side by side
    const one = (pick, i) => { let t = opt(i, pick[i]).cost; for (let j = 0; j < n; j++) if (j !== i) { const x = i < j ? gap(i, pick[i], j, pick[j]) : gap(j, pick[j], i, pick[i]); if (x < 0.008) t += (0.008 - x) * 40; } return t; };
    const orders = [[...ports.keys()], [...ports.keys()].reverse(), ports.map((_, i) => (i + Math.floor(n / 2)) % n)];
    for (const ord of orders) {
      const pick = ord.map((s, i) => s * nv + ((i % 4) * 3 + 1)); let more = true, laps = 0;
      while (more && laps++ < 12) {
        more = false;
        for (let i = 0; i < n; i++) { const s = Math.floor(pick[i] / nv) * nv; let b = pick[i], t = one(pick, i); for (let v = 0; v < nv; v++) { pick[i] = s + v; const u = one(pick, i); if (u < t - 1e-7) { t = u; b = s + v; more = true; } } pick[i] = b; }
        for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const a = pick[i], b = pick[j], t = one(pick, i) + one(pick, j); pick[i] = Math.floor(b / nv) * nv + (a % nv); pick[j] = Math.floor(a / nv) * nv + (b % nv); if (one(pick, i) + one(pick, j) < t - 1e-7) more = true; else { pick[i] = a; pick[j] = b; } }
      }
      let score = 0; for (let i = 0; i < n; i++) score += one(pick, i) + opt(i, pick[i]).cost;
      if (!win || score < win.score - 1e-9) { let room = 9; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) room = Math.min(room, gap(i, pick[i], j, pick[j])); win = { score, room, turn, opts: pick.map((k, i) => opt(i, k)) }; }
    }
    if (win.room > 0.006 && win.opts.every((q) => q.cost < 0.1)) break;
  }
  const res = { paths: win.opts.map((q) => bend(q.pts.map((p) => [p.x, p.y, p.z]), Math.max(0.045, r * 2.4))), room: win.room, turn: win.turn, hit: Math.max(...win.opts.map((q) => Math.max(0, ...q.sm.slice(2).map((x) => inside(M, x, r))))) };
  if (key) found.set(key, res); return res;
}

/* ---------------------------------------------------------------- the turbo */
/* A TURBO on the right of its engine at T, its shaft along x with the turbine toward `ax`'s back; the gas comes in at the volute's mouth from above (`from` 1) or below (-1), and leaves behind. */
export function turboAt(F, T, { ax = 1, from = 1, big = false, base = null } = {}) {
  const k = big ? 1.12 : 1, fe = big ? (s, v, p) => heat(0.3 + 0.25 * noise(p.x * 30, p.y * 30, p.z * 30), rgb("#b9aea2")) : ironC, al = big ? (s, v, p) => mix(rgb("#dfe1e2"), rgb("#c4c7c8"), fbm(p, 40)) : castC, dir = [ax, 0, 0], tr = big ? "metal" : "rust", tc = big ? "polish" : "dull"; void base;
  const scroll = (mat, x, R, r0, r1, col, sgn, a0, seg = 44) => F.surface(mat, seg, 14, (u, v) => { const a = a0 + sgn * u * Math.PI * 2 * 0.985, r = r0 + (r1 - r0) * u, th = v * Math.PI * 2, q = R + r * 0.55 + r * Math.cos(th); return v3(T.x + ax * (x + r * 0.92 * Math.sin(th)), T.y + q * Math.sin(a), T.z + q * Math.cos(a)); }, (u, v, p) => (col.isColor ? col : col(u, v, p)), sgn * ax < 0);
  /* the turbine: its volute grows toward the mouth, on the outer side; then the outlet's neck and flange */
  scroll(tr, -0.045 * k, 0.034 * k, 0.012, 0.027 * k, fe, -from, 0);
  F.turn(tr, [[[-0.078 * k, 0.0], [-0.078 * k, 0.034 * k]], [[-0.078 * k, 0.034 * k], [-0.066 * k, 0.034 * k], [-0.058 * k, 0.046 * k], [-0.03 * k, 0.046 * k], [-0.022 * k, 0.03 * k]]], [T.x, T.y, T.z], dir, fe, { seg: 26 });
  F.turn(tr, [[[-0.088 * k, 0.03], [-0.088 * k, 0.047 * k], [-0.078 * k, 0.047 * k], [-0.078 * k, 0.03]]], [T.x, T.y, T.z], dir, fe, { seg: 26 });
  /* the bearing housing, its oil lines' bosses */
  F.turn(tr, [[[-0.024, 0.032], [-0.014, 0.024], [0.012, 0.024], [0.022, 0.034]]], [T.x, T.y, T.z], dir, ironC, { seg: 20 });
  F.tube("dull", bend([[T.x, T.y - 0.02, T.z], [T.x, T.y - 0.05, T.z - 0.01], [T.x, T.y - 0.06, T.z - 0.09]], 0.03), 0.0075, STEEL, { seg: 10 });
  F.tube("rubber", bend([[T.x, T.y + 0.02, T.z], [T.x, T.y + 0.07, T.z - 0.02], [T.x + 0.03 * ax, T.y + 0.1, T.z - 0.1]], 0.03), 0.0055, rgb("#5d6468"), { seg: 8 });
  /* the compressor: a bigger, colder scroll and its open mouth */
  scroll(tc, 0.05 * k, 0.04 * k, 0.012, 0.025 * k, al, from, Math.PI * 0.5);
  F.turn(tc, [[[0.02 * k, 0.03], [0.026 * k, 0.057 * k], [0.044 * k, 0.057 * k]], [[0.044 * k, 0.057 * k], [0.068 * k, 0.043 * k], [0.078 * k, 0.036 * k], [0.104 * k, 0.036 * k]], [[0.104 * k, 0.036 * k], [0.104 * k, 0.032 * k], [0.082 * k, 0.026 * k]]], [T.x, T.y, T.z], dir, al, { seg: 28 });
  F.turn("dull", [[[0.082 * k, 0.026 * k], [0.082 * k, 0.012 * k], [0.094 * k, 0.005], [0.096 * k, 0]]], [T.x, T.y, T.z], dir, rgb("#a9adae"), { seg: 18 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; F.box("polish", [T.x + ax * 0.085 * k, T.y + Math.sin(a) * 0.017 * k, T.z + Math.cos(a) * 0.017 * k], [0.008, 0.002, 0.019 * k], rgb("#d5d8d9"), [Math.PI / 2 * 0 - a + 0.0, 0.35, 0]); }
  /* the clamp round the middle and the wastegate's can and rod */
  F.turn("dull", [[[-0.029 * k, 0.04 * k], [-0.029 * k, 0.05 * k], [-0.021 * k, 0.05 * k], [-0.021 * k, 0.036 * k]]], [T.x, T.y, T.z], dir, ZINC, { seg: 28 });
  const w = v3(T.x + ax * 0.075, T.y - 0.052 * k, T.z + 0.045 * k);
  F.turn("dull", [[[0, 0], [0, 0.022], [0.004, 0.026], [0.012, 0.026], [0.014, 0.028], [0.017, 0.028], [0.02, 0.026], [0.032, 0.022], [0.034, 0]]], [w.x, w.y, w.z], dir, big ? rgb("#b32a22") : rgb("#c4a24e"), { seg: 22 });
  F.tube("dull", bend([[w.x, w.y, w.z], [T.x - ax * 0.05, w.y, w.z]]), 0.0028, STEEL, { seg: 8 });
  return { mouth: v3(T.x - ax * 0.045 * k, T.y + from * 0.062 * k, T.z + 0.052 * k), into: v3(0, -from, 0), outlet: v3(T.x - ax * 0.088 * k, T.y, T.z), away: v3(-ax, 0, 0) };
}

/* Where the turbo hangs on an engine; `S.nth` 1 or 2, the front or the back one of a pair on one side (chassis.js PAIR). */
export function turboPlace(S) {
  const { M, C } = S;
  if (!C.air || C.air === "blower") return null;
  if (M.kind === "flat") return { at: v3(-0.13, 0.03, 0.31), ax: 1, from: -1 };
  if (C.sits === "across") return { at: v3(0.2, C.drive === "fwd" ? 0.17 : 0.0, 0.29), ax: -1, from: 1 };   // behind the engine it stands up high, where it can be reached
  if (M.kind === "v") return { at: v3(C.sits === "mid" ? 0.27 : 0.2, -0.045, 0.335), ax: 1, from: 1 };
  if (M.kind === "rotary") return { at: v3(0.17, -0.1, 0.33), ax: 1, from: 1 };
  return { at: v3(0.176 + ((M.n - 1) * M.pitch) / 2 + (S.nth === 1 ? 1 : S.nth === 2 ? -1 : 0) * (M.n * M.pitch) / 4, M.n === 6 ? -0.01 : 0, M.n === 6 ? 0.265 : 0.28), ax: 1, from: 1 };
}

/* ---------------------------------------------------------------- a header, whole */
const GRADE = {
  "header-stock": { cast: true, pipe: 0.023 },
  "header-421": { r: 0.0178, pipe: 0.028, tint: [[0, 0.16, 0.62], [-0.001, 0.05, 0.5]], run: [0.3, 0.12], weld: 0.5 },
  "header-41": { r: 0.0194, pipe: 0.032, tint: [[0, 0.3, 0.86], [-0.001, 0.07, 0.6]], run: [0.62, 0.2], weld: 0.7, race: true },
};
const small = { i6: 0.94, v10: 0.92, v12: 0.84, f6: 0.96, r2: 1.28 };   // more cylinders, smaller tubes; a rotary's two ports are big
export const pipeOf = (id) => GRADE[id].pipe;
/* One bank's side of the plan: its collector, where the gas goes from there. `line` the joint it must reach, in the engine's frame. */
export function planOf(S, id) {
  const { M, C } = S, G = GRADE[id], P = portsOf(M), T = turboPlace(S), n = P.at.length, r = (G.r ?? 0.0178) * (small[C.motor] ?? 1), far = P.at[n - 1].x, near = P.at[0].x, m = (far + near) / 2, longTube = G.race;
  if (T) { const k = longTube || S.kit ? 1.12 : 1; return { P, T, r, C: v3(T.at.x - T.ax * 0.045 * k, T.at.y + T.from * (0.062 * k + 0.085), T.at.z + 0.052 * k), dir: v3(0, -T.from, 0) }; }
  if (M.kind === "flat") return { P, r, C: v3(0.06, -0.185, 0.285), dir: v3(-1, 0, 0.12).normalize() };
  if (C.sits === "mid") return { P, r, C: v3(longTube ? 0.13 : M.n === 3 ? 0.12 : 0.17, longTube ? (M.n === 3 ? -0.13 : -0.17) : M.n === 3 ? -0.08 : -0.12, M.n === 3 ? 0.335 : longTube ? 0.3 : 0.32), dir: v3(-1, longTube ? -0.12 : -0.45, -0.1).normalize() };
  if (C.out === "side") return { P, r, C: v3(near + (longTube ? 0.12 : 0.07), longTube ? -0.13 : -0.12, longTube ? 0.49 : 0.43), dir: v3(-0.42, -0.14, 0.9).normalize() };
  if (C.sits === "across") return { P, r, C: v3(m - 0.035, longTube ? -0.09 : -0.05, longTube ? 0.36 : 0.27), dir: v3(longTube ? -0.4 : -0.1, longTube ? -0.6 : -0.9, longTube ? 0.6 : 0.35).normalize() };
  if (M.kind === "v") return longTube ? { P, r, C: v3(-0.07, -0.155, 0.235), dir: v3(-1, -0.12, -0.1).normalize() } : { P, r, C: v3(near + 0.02, -0.08, 0.285), dir: v3(-0.8, -0.75, -0.12).normalize() };
  return longTube ? { P, r, C: v3(-0.09, -0.13, 0.215), dir: v3(-1, -0.2, -0.1).normalize() } : { P, r, C: v3(near + 0.04, -0.02, 0.24), dir: v3(-0.75, -0.8, -0.12).normalize() };
}
/* From the collector or the turbo to the joint at the end of the header: straight out, then round to meet it square. */
function away(S, from, dir, end, ed, R) {
  const { C } = S, a = from.clone().addScaledVector(dir, 0.045), z = end.clone().addScaledVector(ed, C.sits === "mid" ? -0.05 : C.sits === "rear" ? -0.06 : C.out === "side" ? -0.06 : -Math.min(0.17, 0.3 * from.distanceTo(end))), mid = [];
  if (C.sits === "across" && C.drive === "awd") mid.push([a.x + 0.05, -0.2, a.z - 0.02], [a.x + 0.05, -0.2, 0.05], [z.x + 0.1, -0.2, -0.3]);   // the turbo is in front of the engine: down, and back under the oil pan's shallow end
  if (S.nth === 1) mid.push([a.x - 0.03, a.y - 0.13, a.z + 0.015], [a.x - 0.3, a.y - 0.135, a.z]);   // the front one's pipe drops under the back turbo, and the two meet
  return bend([[from.x, from.y, from.z], [a.x, a.y, a.z], ...mid, [z.x, z.y, z.z], [end.x, end.y, end.z]], R);
}
export function buildHeader(F0, S, id, finishJoint) {
  const { M, C, E, front } = S, G = GRADE[id], inv = E.clone().invert(), F = new Forge(), pl0 = planOf(S, id), { P, r } = pl0, D = P.d, pipeR = G.pipe;
  const one = (F, line, onlyPorts = null, pl = pl0, nth = 0) => {   // a bank on the engine's right, to its joint; `nth` of a pair of turbos on one side
    const end = v3(...line.at).applyMatrix4(inv), ed = v3(...line.dir).transformDirection(inv), at = onlyPorts ?? P.at, n = at.length, ports = at.map((p) => p.clone().addScaledVector(D, 0.012));
    let from, dir;
    plate(F, M, P.at, D, G);
    if (G.cast) {   // a cast log along the head, a rib and a short neck at each port
      const o = 0.062, logs = at.map((p) => p.clone().addScaledVector(D, o).add(v3(0, M.kind === "flat" ? 0.012 : -0.03, 0))), a = logs[n - 1].clone().add(v3(0.028, 0, 0)), b = logs[0].clone().add(v3(-0.028, -0.012, 0));
      at.forEach((p, i) => F.tube("rust", bend([p.toArray(), p.clone().addScaledVector(D, o * 0.6).toArray(), logs[i].toArray()], 0.03, 0.25), 0.024 * (small[C.motor] ?? 1), ironC, { seg: 14 }));
      F.tube("rust", bend([a.toArray(), a.clone().lerp(b, 0.5).addScaledVector(D, 0.006).toArray(), b.toArray()], 0.2), (s, L) => 0.026 + 0.007 * (s / L), ironC, { seg: 18, caps: true });
      for (let i = 0; i < n - 1; i++) { const q = logs[i].clone().lerp(logs[i + 1], 0.5); F.turn("rust", [[[-0.003, 0.02], [-0.003, 0.0375], [0.003, 0.0375], [0.003, 0.02]]], q.toArray(), [1, 0, 0], ironC, { seg: 18 }); }
      if (pl.T) { const c = v3(pl.C.x, 0, 0).setY(logs[0].y - 0.006).setZ(logs[0].z); const m = pl.C.clone().addScaledVector(pl.dir, 0.085); F.tube("rust", bend([c.toArray(), [pl.C.x, c.y + (m.y - c.y) * 0.3, m.z], m.toArray()], 0.05), 0.027, ironC, { seg: 18 }); from = m; dir = pl.dir; }
      else {
        const k = M.kind === "flat" || C.sits === "mid" ? 0 : C.out === "side" ? 1 : 0, q = logs[k].clone().add(v3(k ? 0 : 0.0, -0.02, 0)); dir = M.kind === "flat" ? v3(-1, -0.1, 0.1).normalize() : C.out === "side" ? v3(-0.3, -0.6, 0.8).normalize() : v3(-0.45, -0.88, C.sits === "across" ? 0.25 : 0).normalize();
        if (M.kind === "flat") q.copy(b).add(v3(-0.002, 0, 0));
        F.plate("rust", flangeShape(0.022, 0.09, 0.016), 0.012, q.clone().addScaledVector(dir, 0.022).toArray(), dir.toArray(), iron, { bevel: 0.0012 }); for (const s of [-1, 1]) { const f = facing(q.clone().addScaledVector(dir, 0.028), dir); F.hex("rust", v3(s * 0.045, 0, 0).applyMatrix4(f), dir, 0.0085, 0.009, SCALE); }
        F.tube("rust", [q, q.clone().addScaledVector(dir, 0.02)], 0.025, ironC, { seg: 16 }); from = q.clone().addScaledVector(dir, 0.02);
      }
    } else {
      const R = route(M, ports, D, pl.C, pl.dir, r, `${S.id}|${id}|${n}|${nth}|${S.kit ? 1 : 0}`); from = pl.C; dir = pl.dir;
      R.paths.forEach((path, i) => { F.tube("metal", path, r, hot(INOX, G.tint, G.run), { seg: 16 }); F.weld("dull", ports[i].clone().addScaledVector(D, 0.001), D, r, heat(G.weld, WELD)); });
      /* the collector: a square-shouldered cone down to one pipe */
      const w = r * mouthOf(n), L = pl.T ? 0.085 : G.race ? 0.115 : 0.075, e = pl.T ? 0.026 : pipeR, wide = n === 6 ? [0.72, 1] : [1, 1];
      F.turn("metal", [[[-0.006, 0], [-0.006, w], [0.004, w + 0.0005]], [[0.004, w + 0.0005], [L * 0.22, w * 0.98], [L * 0.9, e + 0.001], [L, e]]], from.toArray(), dir.toArray(), (s) => heat((G.race ? 0.62 : 0.42) - 3.2 * Math.max(0, s), INOX), { seg: 32, oval: wide, spin: R.turn });
      F.weld("dull", from.clone().addScaledVector(dir, L), dir, e, heat(G.weld - 0.1, WELD)); from = from.clone().addScaledVector(dir, L);
    }
    if (pl.T) {
      const t = turboAt(F, pl.T.at, { ax: pl.T.ax, from: pl.T.from, big: !!G.race || !!S.kit });
      F.plate(G.cast ? "rust" : "dull", ovalShape(0.043, 0.036), 0.012, t.mouth.clone().addScaledVector(t.into, -0.006).toArray(), t.into.toArray(), G.cast ? iron : (p) => heat(0.45, INOX), { bevel: 0.0015 });
      for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) F.hex("dull", t.mouth.clone().add(v3(i * 0.031, -t.into.y * 0.001, j * 0.024)), t.into.clone().negate(), 0.006, 0.007, BRASS, { washer: false });
      from = t.outlet; dir = t.away;
      F.turn(G.cast ? "rust" : "metal", [[[0, 0.03], [0, 0.05], [0.009, 0.05], [0.009, pipeR]], [[0.009, pipeR], [0.03, pipeR]]], from.toArray(), dir.toArray(), G.cast ? ironC : (s) => heat(0.5 - 4 * s, INOX), { seg: 26 });
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; F.hex("dull", from.clone().addScaledVector(dir, 0.009).add(v3(0, 0.041 * Math.sin(a), 0.041 * Math.cos(a))), dir, 0.0055, 0.006, G.cast ? SCALE : ZINC, { washer: false }); }
    }
    const path = away({ ...S, nth }, from, dir, end, ed, C.sits === "mid" ? 0.07 : C.sits === "front" ? 0.2 : 0.11);
    F.tube(G.cast ? "dull" : "metal", path, pipeR, G.cast ? finishJoint.worn : hot(INOX, [[0, 0.09, G.race ? 0.62 : 0.45], [-0.001, 0.035, G.race ? 0.55 : 0.4]], [0.12, 0.04]), { seg: 22 });
  };
  const flip = new THREE.Matrix4().makeScale(1, 1, -1);
  if (S.two) { const R = new Forge(); one(R, S.E.determinant() > 0 && C.sits === "rear" ? { at: [front[0].at[0], front[0].at[1], -front[0].at[2]], dir: front[0].dir } : front[0]); F.join(R, new THREE.Matrix4()); F.join(R, flip); }
  else if (M.kind === "flat") boxer(F, S, G, pl0, one, front[0], id);
  else if (PAIR.includes(S.id) && C.air) { const h = P.at.length / 2; for (const nth of [1, 2]) one(F, front[0], nth === 1 ? P.at.slice(h) : P.at.slice(0, h), planOf({ ...S, nth }, id), nth); }
  else one(F, front[0]);
  F0.join(F, E);
}
/* A flat four with one turbo: the left bank's pair crosses under the engine to meet the right's. */
function boxer(F, S, G, pl, one, line, id) {
  const { M } = S, P = pl.P, left = P.at.map((p) => v3(p.x, p.y, -p.z)), all = [...P.at, ...left], C = pl.C, r = pl.r, T = pl.T, inv = S.E.clone().invert(), end = v3(...line.at).applyMatrix4(inv), ed = v3(...line.dir).transformDirection(inv);
  for (const at of [P.at, left]) plate(F, M, at, P.d, G);
  if (G.cast) {
    const under = -0.192;
    for (const at of [P.at, left]) { const q = at.map((p) => v3(p.x, -0.105, p.z)); at.forEach((p, i) => F.tube("rust", [p, q[i]], 0.024, ironC, { seg: 14 })); F.tube("rust", bend([[q[1].x + 0.03, q[1].y, q[1].z], [q[0].x - 0.03, q[0].y, q[0].z]]), 0.03, ironC, { seg: 18, caps: true }); }
    F.tube("rust", bend([[left[0].x + 0.05, -0.12, left[0].z], [left[0].x + 0.05, under, left[0].z + 0.03], [left[0].x + 0.05, under, 0.12], [C.x + 0.06, under + 0.005, C.z - 0.03], [C.x, under + 0.03, C.z], C.toArray()], 0.06), 0.024, ironC, { seg: 18 });
    F.tube("rust", bend([[P.at[0].x - 0.03, -0.105, P.at[0].z], [C.x, -0.13, C.z - 0.01], C.toArray(), C.clone().addScaledVector(pl.dir, 0.085).toArray()], 0.05), 0.026, ironC, { seg: 18 });
  } else {
    /* each pair joins, equal lengths on the race one: the left pair's pipe runs under the block to the right pair's */
    const low = G.race ? -0.2 : -0.196, y = v3(P.at[0].x - 0.005, -0.16, P.at[0].z + 0.02), Lj = v3(left[0].x + 0.12, low + 0.012, left[0].z + 0.045), rr = 0.0235;
    const tint = hot(INOX, G.tint, G.run);
    const pair = (ps, J, dir) => { const f = facing(J, dir); ps.forEach((p, i) => { const q = v3((i ? 1 : -1) * r * 1.03, 0, 0).applyMatrix4(f), a = q.clone().addScaledVector(dir, -0.05); F.tube("metal", bend([p.toArray(), [p.x, p.y - 0.055 - 0.02 * i, p.z], a.toArray(), q.toArray()], 0.05), r, tint, { seg: 16 }); F.weld("dull", p.clone().add(v3(0, -0.013, 0)), P.d, r, heat(G.weld, WELD)); }); F.turn("metal", [[[-0.004, 0], [-0.004, r * 2.05], [0.01, r * 2.05], [0.05, rr]]], J.toArray(), dir.toArray(), (s) => heat(0.45 - 4 * Math.max(0, s), INOX), { seg: 22 }); return J.clone().addScaledVector(dir, 0.048); };
    const dl = v3(0.1, -0.12, 1).normalize(), a = pair(left.slice().reverse().map((p) => p), Lj, dl);
    const slot = (k) => C.clone().add(v3(k * (rr + 0.0005), 0, 0)), top = v3(0, 1, 0);
    F.tube("metal", bend([a.toArray(), [a.x + 0.01, low, -0.1], [a.x - 0.01, low, 0.12], [slot(1).x, low, C.z], slot(1).toArray()], 0.06), rr, hot(INOX, [[0, 0.06, 0.45], [0.2, 0.05, 0.4], [-0.001, 0.05, 0.5]], [0.15, 0.2]), { seg: 18 });
    const dr = v3(-1, -0.25, 0.02).normalize(), b = pair(P.at.slice().reverse(), y, dr);
    F.tube("metal", bend([b.toArray(), [slot(-1).x + 0.0, -0.215, C.z], slot(-1).toArray()], 0.045), rr, hot(INOX, [[0, 0.06, 0.5], [-0.001, 0.05, 0.5]], [0.2, 0.2]), { seg: 18 }); void top;
    F.turn("metal", [[[-0.006, 0], [-0.006, rr * 2.05], [0.012, rr * 2.05], [0.085, 0.026]]], C.toArray(), pl.dir.toArray(), (s) => heat(0.5 - 3 * Math.max(0, s), INOX), { seg: 26 });
  }
  const t = turboAt(F, T.at, { ax: T.ax, from: T.from, big: !!G.race || !!S.kit }), c = G.cast ? ironC : (s) => heat(0.5 - 4 * s, INOX), mat = G.cast ? "rust" : "metal";
  F.plate(G.cast ? "rust" : "dull", ovalShape(0.043, 0.036), 0.012, t.mouth.clone().addScaledVector(t.into, -0.006).toArray(), t.into.toArray(), G.cast ? iron : () => heat(0.45, INOX), { bevel: 0.0015 });
  F.turn(mat, [[[0, 0.03], [0, 0.05], [0.009, 0.05], [0.009, G.pipe]], [[0.009, G.pipe], [0.03, G.pipe]]], t.outlet.toArray(), t.away.toArray(), c, { seg: 26 });
  F.tube(G.cast ? "dull" : "metal", away(S, t.outlet, t.away, end, ed, 0.16), G.pipe, G.cast ? (s, v, p) => mix(ALU, RUST, 0.75 * fbm(p, 30)) : hot(INOX, [[0, 0.09, 0.6], [-0.001, 0.035, 0.45]], [0.12, 0.04]), { seg: 22 }); void one; void id;
}
/* The plate against the head: one strip cut round its ports, or a pad a port on a casting. */
function plate(F, M, at, d, G) {
  const n = at.length;
  if (G.cast) { for (const p of at) F.plate("rust", ovalShape(M.pitch * 0.5, 0.03), 0.012, p.clone().addScaledVector(d, 0.006).toArray(), d.toArray(), iron, { bevel: 0.002, spin: M.kind === "flat" ? Math.PI / 2 : 0 }); return; }
  const m = at[0].clone().lerp(at[n - 1], 0.5), w = (at[n - 1].x - at[0].x) / 2 + (M.kind === "rotary" ? 0.075 : 0.052), h = M.kind === "rotary" ? 0.042 : 0.029, s = new THREE.Shape();
  s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); s.closePath();
  F.plate("metal", s, 0.01, m.clone().addScaledVector(d, 0.005).toArray(), d.toArray(), (p) => heat(0.3 + 0.12 * noise(p.x * 40, p.y * 40, 2), INOX), { bevel: 0.0015, spin: M.kind === "flat" ? Math.PI / 2 : 0 });
}
