/* =====================================================================
   THE EXHAUST PARTS (game/exhaust.js PIPES), built in code to go on a real car's underside: a cast manifold or a tubular header, a mid pipe with its cat and resonator, a muffler over the rear axle. Each is made the way
   the real part is: pipes bent on a mandrel, cans with rolled seams or welded ends, laser-cut flanges, weld beads, and the color the heat leaves. No real maker's part or badge is copied (CAR-DESIGN.md).
   A car's SHEET (sheets.js) says where its joints are; every part of a section is built to the same joints, so any of them bolts up. Two lines of pipe meet in V-band clamps, one bolt each; a single one in a two-bolt flange.
   ===================================================================== */
import { Forge, bend, v3, rgb, mix, smooth, fbm, noise, heat, flangeShape, ovalShape, facing, lengthOf, endOf } from "./forge.js";
import { sheetOf, BACK } from "./sheets.js";
import { buildHeader, nutsOf, pipeOf } from "./headers.js";
import * as THREE from "three";

/* THE FIRST HEADERS, drawn by hand for the Kestrel's inline four in its own places (m, x forward from the car's middle, y up from the road, z right) [D: tools/blender/hero_asia.py: the engine at x 1.33]. Every car with that engine lengthwise in
   front has them, moved as one with its engine; every other engine's are three/headers.js's. */
const I4 = { ports: [1.53, 1.442, 1.354, 1.266], portY: 0.6, headZ: 0.15, nutDX: -0.044, nutY: 0.592, front: [0.6, 0.205, 0.17], span: 0.094, spin: -0.5, flange: 0.011 };
const byHand = (S) => S.C.motor === "i4" && S.C.sits === "front" && !S.C.air;
const moved = (S) => new THREE.Matrix4().makeTranslation(S.x1 - 1.09, S.yc - 0.405, 0);

const STEEL = rgb("#b9bcbd"), INOX = rgb("#d6d5d0"), TI = rgb("#c3b8a8"), ALU = rgb("#a9adae"), RUST = rgb("#5a3a28"), SCALE = rgb("#3c2a20"), IRON = rgb("#4b403a"), SOOT = rgb("#151413"), ZINC = rgb("#b9b08c"), COPPER = rgb("#b5673a"), WELD = rgb("#9c958c");

/* Old aluminized steel: dull, going brown where the road reaches it and near the welds. */
const worn = (k = 0.5) => (p) => { const n = fbm(p, 21), m = fbm(p, 75), r = 0.66 * smooth(0.6 - 0.25 * k, 0.86 - 0.12 * k, n + 0.42 * (m - 0.5)); return mix(mix(ALU, rgb("#7c7a75"), 0.55 + 0.5 * (m - 0.5)), mix(RUST, SCALE, m), r); };
const wornC = (k) => { const f = worn(k); return (s, v, p) => f(p); };
/* Bare stainless or titanium pipe, tinted by the heat near `spots` ([length along the pipe, reach, strength]) and by `run`, how hot the whole pipe ran at its start and end. */
const tinted = (base, spots = [], run = [0, 0]) => (s, v, p, L) => {
  let h = run[0] + (run[1] - run[0]) * (s / L);
  for (const [at, reach, k] of spots) h = Math.max(h, k * (1 - Math.min(1, Math.abs(s - (at < 0 ? L + at : at)) / reach)));
  return heat(h + 0.05 * (noise(p.x * 60, p.y * 60, p.z * 60) - 0.5) * (h > 0.05 ? 1 : 0), base);
};

const flangeAt = (F, S, at, dir, bore, side, color, mat = "dull") => F.plate(mat, flangeShape(bore, S.span), S.flange, v3(...at).addScaledVector(v3(...dir), (side * S.flange) / 2), dir, color, { spin: S.spin, bevel: 0.0012 });
/* The hanger's pin: a bent rod welded to the part, its head through the rubber. */
const pin = (F, from, to, color) => { const a = v3(...from), b = v3(...to), path = bend([[a.x, a.y, a.z], [a.x, b.y, a.z + (b.z - a.z) * 0.25], [b.x, b.y, b.z], [b.x - 0.03, b.y, b.z]], 0.012, 0.4); F.tube("dull", path, 0.0045, color, { seg: 8, caps: true }); F.turn("dull", [[[0, 0], [0, 0.0075], [0.004, 0.0075], [0.004, 0]]], [b.x - 0.032, b.y, b.z], [-1, 0, 0], color, { seg: 10 }); };

/* ---------------------------------------------------------------- the header */
const HEADERS = {
  "header-stock"(F, S) {
    const iron = (p) => { const n = fbm(p, 40), g = noise(p.x * 420, p.y * 420, p.z * 420); return mix(mix(IRON, RUST, smooth(0.35, 0.7, n)), rgb("#74452b"), 0.3 * smooth(0.5, 0.9, g)); }, ic = (s, v, p) => iron(p);
    const z0 = S.headZ, logY = S.portY - 0.045, logZ = z0 + 0.085;
    for (const x of S.ports) {
      F.plate("rust", ovalShape(0.046, 0.03, 0), 0.012, [x, S.portY, z0 + 0.006], [0, 0, 1], (p) => iron(p), { bevel: 0.002 });
      F.tube("rust", bend([[x, S.portY, z0 + 0.01], [x, S.portY, z0 + 0.05], [x - 0.02, logY, logZ]], 0.03, 0.25), (s) => 0.026 - 0.05 * Math.min(s, 0.05) , ic, { seg: 16 });
    }
    const a = S.ports[0] + 0.03, b = S.ports[3] - 0.03;
    F.tube("rust", bend([[a, logY, logZ], [(a + b) / 2, logY - 0.012, logZ + 0.006], [b, logY - 0.03, logZ]], 0.2), (s, L) => 0.026 + 0.008 * (s / L), ic, { seg: 20, caps: true });
    /* the ribs a casting has, and its part number's pad */
    for (const x of [1.48, 1.4, 1.31]) F.box("rust", [x, logY - 0.03, logZ + 0.004], [0.006, 0.02, 0.05], (p) => iron(p));
    F.box("rust", [1.36, logY + 0.002, logZ + 0.032], [0.07, 0.022, 0.006], (p) => iron(p), null, 0.002);
    /* the outlet flange and the pipe down */
    F.plate("rust", flangeShape(0.022, 0.09, 0.016), 0.012, [b + 0.006, logY - 0.055, logZ], [-0.15, -1, 0], (p) => iron(p), { bevel: 0.0012 });
    F.tube("dull", bend([[b + 0.01, logY - 0.03, logZ], [b - 0.02, 0.3, logZ - 0.02], [0.92, S.front[1], S.front[2] + 0.01], [S.front[0], S.front[1], S.front[2]]], 0.11), 0.022, wornC(0.75), { seg: 18 });
    for (const s of [-1, 1]) F.hex("rust", [b + 0.006 + s * 0.044, logY - 0.063, logZ], [-0.15, -1, 0], 0.0085, 0.009, SCALE);
    flangeAt(F, S, S.front, BACK, 0.022, -1, (p) => worn(0.9)(p));
  },
  "header-421"(F, S) {
    const z0 = S.headZ, r = 0.0185, Y = [[1.085, 0.335, 0.222], [1.085, 0.335, 0.172]];
    headPlate(F, S, INOX);
    [0, 1, 2, 3].forEach((i) => {
      const x = S.ports[i], k = i === 0 || i === 3 ? 0 : 1, out = k ? 0.075 : 0.105, side = i === 0 || i === 1 ? 0.014 : -0.014;
      const path = bend([[x, S.portY, z0 + 0.01], [x, S.portY - 0.004, z0 + out], [x - 0.05 - 0.02 * (3 - i), 0.45, z0 + out + 0.012 - 0.02 * k], [Y[k][0] + 0.06, Y[k][1] + 0.03 + side * 0.4, Y[k][2] + side], [Y[k][0], Y[k][1], Y[k][2] + side * 0.7]], 0.055);
      F.tube("metal", path, r, tinted(INOX, [[0.0, 0.16, 0.62], [-0.001, 0.05, 0.5]], [0.3, 0.12]), { seg: 16 });
      F.weld("dull", [x, S.portY, z0 + 0.012], [0, 0, 1], r, heat(0.5, WELD));
    });
    /* the two Ys, then the two pipes into one */
    Y.forEach((y, k) => {
      const d = [-0.55, -0.3, k ? 0.02 : -0.05];
      F.turn("metal", [[[-0.004, 0.0], [-0.004, 0.034], [0.012, 0.034], [0.055, 0.024], [0.062, 0.0235]]], y, d, (s) => heat(0.42 - 4 * Math.max(0, s), INOX), { seg: 20, oval: [1.02, 0.92] });
      F.weld("dull", v3(...y).addScaledVector(v3(...d).normalize(), 0.06), d, 0.0235, heat(0.45, WELD));
      const end = [0.86, 0.222, 0.19 + (k ? -0.016 : 0.018)], q = v3(...y).addScaledVector(v3(...d).normalize(), 0.055);
      F.tube("metal", bend([q.toArray(), [0.95, 0.245, q.z + (end[2] - q.z) * 0.6], end], 0.12), 0.0235, tinted(INOX, [[0, 0.06, 0.45], [-0.001, 0.05, 0.42]], [0.1, 0.05]), { seg: 18 });
    });
    F.turn("metal", [[[-0.004, 0], [-0.004, 0.044], [0.014, 0.044], [0.075, 0.029], [0.082, 0.029]]], [0.868, 0.222, 0.19], [-1, -0.08, -0.08], (s) => heat(0.36 - 3 * Math.max(0, s), INOX), { seg: 24, oval: [1.02, 0.78] });
    F.weld("dull", [0.788, 0.2155, 0.1836], [-1, -0.08, -0.08], 0.029, heat(0.4, WELD));
    F.tube("metal", bend([[0.794, 0.216, 0.184], [0.72, 0.206, 0.174], S.front], 0.16), 0.029, tinted(INOX, [[0, 0.05, 0.42], [-0.001, 0.03, 0.4]]), { seg: 22 });
    F.weld("dull", v3(...S.front).add(v3(S.flange + 0.001, 0, 0)), BACK, 0.029, heat(0.4, WELD));
    flangeAt(F, S, S.front, BACK, 0.029, -1, INOX, "metal");
  },
  "header-41"(F, S) {
    const z0 = S.headZ, r = 0.0195, C = v3(0.965, 0.262, 0.2), d = v3(-1, -0.18, -0.08).normalize(), M = facing(C, d);
    headPlate(F, S, INOX);
    const slots = [[-0.021, 0.021], [0.021, 0.021], [-0.021, -0.021], [0.021, -0.021]];
    [0, 1, 2, 3].forEach((i) => {
      const x = S.ports[i], e = v3(slots[i][0], slots[i][1], 0).applyMatrix4(M), b = e.clone().addScaledVector(d, -0.1), out = [0.13, 0.095, 0.115, 0.08][i], drop = [0.44, 0.5, 0.42, 0.47][i], swing = [0.05, 0.03, -0.012, -0.03][i];
      F.tube("metal", bend([[x, S.portY, z0 + 0.01], [x + swing * 0.4, S.portY - 0.002, z0 + out], [x + swing * 0.6 - 0.03, drop, z0 + out + 0.012], [b.x + 0.04, b.y + 0.045, b.z], b.toArray(), e.toArray()], 0.052), r, tinted(INOX, [[0, 0.3, 0.86], [-0.001, 0.07, 0.6]], [0.62, 0.2]), { seg: 18 });
      F.weld("dull", [x, S.portY, z0 + 0.012], [0, 0, 1], r, heat(0.7, WELD));
    });
    /* the merge collector: a square-shouldered cone down to one pipe */
    F.turn("metal", [[[-0.006, 0], [-0.006, 0.05], [0.004, 0.0505]], [[0.004, 0.0505], [0.03, 0.049], [0.12, 0.033], [0.132, 0.032]]], C, d, (s) => heat(0.62 - 3.2 * Math.max(0, s), INOX), { seg: 32, wrap: (s, q, th) => q * (1 + 0.07 * Math.max(0, 1 - s / 0.06) * Math.cos(4 * th + Math.PI)) });
    const e = C.clone().addScaledVector(d, 0.13);
    F.weld("dull", e, d, 0.032, heat(0.55, WELD));
    F.tube("metal", bend([e.toArray(), [0.735, 0.209, 0.178], S.front], 0.2), 0.032, tinted(INOX, [[0, 0.07, 0.6], [-0.001, 0.04, 0.55]], [0.12, 0.05]), { seg: 24 });
    /* a sensor's boss, plugged */
    F.turn("dull", [[[0, 0], [0, 0.013], [0.012, 0.013], [0.012, 0]]], [0.735, 0.185, 0.19], [0, -0.8, 0.6], ZINC, { seg: 6 });
    F.weld("dull", v3(...S.front).add(v3(S.flange + 0.001, 0, 0)), BACK, 0.032, heat(0.5, WELD));
    flangeAt(F, S, S.front, BACK, 0.032, -1, INOX, "metal");
  },
};
/* The header's one long plate against the head, cut round its four ports. */
function headPlate(F, S, color) {
  const s = new THREE.Shape(), a = S.ports[3], b = S.ports[0], m = (a + b) / 2, h = 0.029, w = (b - a) / 2 + 0.056;
  s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); s.closePath();
  F.plate("metal", s, 0.01, [m, S.portY, S.headZ + 0.005], [0, 0, 1], (p) => heat(0.3 + 0.12 * noise(p.x * 40, p.y * 40, 2), color), { bevel: 0.0015 });
  for (const x of S.ports) F.turn("dull", [[[0, 0.02], [0, 0.026], [0.003, 0.026], [0.003, 0.02]]], [x, S.portY, S.headZ + 0.01], [0, 0, 1], heat(0.5, color), { seg: 20 });
}

/* ---------------------------------------------------------------- the lines */
/* The middle of a line's mid pipe, front joint to rear joint. On two lines the freer pipes come together under the floor and cross (`x`). */
function runOf(S, k, x = false) {
  const a = S.front[k].at, b = S.rear[k].at, s = S.sides[k];
  if (S.C.sits === "rear") return bend([a, [a[0] + 0.085, a[1], a[2]], [a[0] + 0.085, a[1] + 0.004, b[2]], [b[0] + 0.3, b[1], b[2]], b], 0.065);
  if (S.C.sits === "mid" || S.C.out === "side") return bend([a, [a[0] - 0.06, a[1], a[2]], [b[0] + 0.06, b[1], b[2]], b], 0.12, 0.08);
  if (x) { const m = (a[0] + b[0]) / 2 + 0.06, z = s * 0.0335; return bend([a, [a[0] - 0.12, a[1], a[2]], [m + 0.16, a[1], z], [m - 0.16, a[1], z], [b[0] + 0.14, b[1], b[2]], b], 0.3, 0.05); }
  return bend([a, [a[0] - 0.48, a[1], a[2]], [b[0] + 0.36, b[1], b[2]], b], 0.5, 0.05);
}
/* Its middle and the way it runs, `s` m along it from the front (from the back when less than 0). */
function along(path, s) {
  const L = lengthOf(path); let u = s < 0 ? L + s : s, i = 1; for (; i < path.length - 1; i++) { const d = path[i].distanceTo(path[i - 1]); if (u <= d) break; u -= d; }
  const d = path[i].clone().sub(path[i - 1]), n = d.length(); return { at: path[i - 1].clone().addScaledVector(d, u / n), dir: d.divideScalar(n) };
}
const jointFlange = (F, S, J, r, side, color, mat = "dull") => {
  if (!S.two) { flangeAt(F, S, J.at, J.dir, r, side, color, mat); return; }
  /* half of a V-band joint: a rolled lip; the band itself stays on the part ahead of it */
  const d = v3(...J.dir), at = v3(...J.at), c = typeof color === "function" ? color : () => color;
  F.turn(mat, [[[0, r], [side * 0.002, r + 0.013]], [[side * 0.002, r + 0.013], [side * 0.008, r + 0.004], [side * 0.013, r]]].map((q) => (side > 0 ? q : q.map(([a, b]) => [a, b]).reverse())), at.toArray(), d.toArray(), (s, v, p) => c(p), { seg: 26 });
  if (side < 0) {
    F.turn("metal", [[[-0.0085, r + 0.005], [-0.006, r + 0.0165]], [[-0.006, r + 0.0165], [0.006, r + 0.0165]], [[0.006, r + 0.0165], [0.0085, r + 0.005]]], at.toArray(), d.toArray(), rgb("#c9cac8"), { seg: 30 });
    const s = Math.sign(J.at[2]) || 1; for (const q of [-0.012, 0.012]) F.box("metal", [J.at[0], J.at[1] - r - 0.019, J.at[2] + q], [0.014, 0.014, 0.004], rgb("#c9cac8"), null, 0.001); void s;
  }
};
/* A color down a pipe that has run through a `spots` list already in m from the front. */
const MIDS = {
  "mid-stock"(F, S) {
    const f = worn(0.8), c = (s, v, p) => f(p), r = 0.022;
    S.sides.forEach((side, k) => {
      const path = runOf(S, k), L = lengthOf(path), short = L < 0.75 || S.C.sits === "rear";
      F.tube("dull", path, r, wornC(0.75), { seg: 18 });
      cat(F, along(path, short ? Math.max(0.05, L - 0.36) : 0.18), short ? 0.26 : 0.3, r, f);
      if (!short) { const n = Math.min(0.36, L - 0.72), q = along(path, L - 0.32 - n), e = along(path, L - 0.32); can(F, q.at, n, 0.05, [1, 1], r, c, "dull", { crimp: true, dir: e.at.sub(q.at).normalize() }); const b = along(path, L - 0.4 - n); band(F, b.at, 0.024, f); }
      jointFlange(F, S, S.front[k], r, 1, (p) => f(p)); jointFlange(F, S, S.rear[k], r, -1, (p) => f(p)); if (!S.two) gasket(F, S, S.front[k].at, r);
      /* a balance pipe ties the two together */
      if (k === 0 && S.two && !short) { const q = along(path, 0.58).at; F.tube("dull", [q, v3(q.x, q.y, 0), v3(q.x, q.y, -q.z)], 0.019, wornC(0.7), { seg: 16 }); }
      void side;
    });
    hangPin(F, S, r, RUST);
  },
  "mid-sport"(F, S) {
    const r = 0.029;
    S.sides.forEach((side, k) => {
      const x = S.two && S.C.sits === "front" && S.C.out !== "side", path = runOf(S, k, x), L = lengthOf(path), short = L < 0.75 || S.C.sits === "rear", c0 = short ? Math.max(0.07, L - 0.34) : x ? 0.12 : 0.2, cl = short ? 0.2 : x ? 0.2 : 0.24;
      F.tube("metal", path, r, tinted(INOX, [[0, 0.04, 0.4], [c0, 0.07, 0.42], [c0 + cl, 0.06, 0.36], [L, 0.04, 0.2]], [0.05, 0]), { seg: 24 });
      const q = along(path, c0), e = along(path, c0 + cl), d = e.at.clone().sub(q.at).normalize(); can(F, q.at, cl, 0.054, [1, 1], r, (s) => heat(0.5 * (1 - smooth(0, cl, s)) + 0.08, INOX), "metal", { cone: 0.05, dir: d });
      for (const s of [0.05, cl - 0.05]) F.weld("dull", q.at.clone().addScaledVector(d, s), d, 0.054, heat(0.45, WELD));
      if (!short) { const n = x ? 0.26 : Math.min(0.36, L - 0.72), t = L - (x ? 0.2 : 0.3) - n, a = along(path, t), b = along(path, t + n), w = b.at.clone().sub(a.at).normalize(); can(F, a.at, n, 0.045, [1, 1], r, (s, v, p) => mix(INOX, rgb("#c2c4c4"), noise(4, v * 160, p.z * 30)), "metal", { cone: 0.03, dir: w }); for (const s of [0.03, n - 0.03]) F.weld("dull", a.at.clone().addScaledVector(w, s), w, 0.045, heat(0.3, WELD)); }
      if (x && k === 0) crossWeld(F, S, path);
      ends(F, S, r, k); void side;
    });
    hangPin(F, S, r, STEEL, true);
  },
  "mid-straight"(F, S) {
    const r = 0.032;
    S.sides.forEach((side, k) => {
      const x = S.two && S.C.sits === "front" && S.C.out !== "side", path = runOf(S, k, x), L = lengthOf(path), cuts = L < 0.75 || S.C.sits === "rear" ? [L * 0.5] : [0.217, 0.493, 0.768].map((q) => q * L);
      F.tube("metal", path, r, tinted(INOX, [[0, 0.06, 0.6], ...cuts.map((s, i) => [s, 0.055, 0.62 - 0.1 * i]), [L, 0.05, 0.4]], [0.12, 0]), { seg: 28 });
      for (const s of cuts) { const q = along(path, s); F.weld("dull", q.at, q.dir, r, heat(0.5, WELD)); }
      if (x && k === 0) crossWeld(F, S, path);
      ends(F, S, r, k); void side;
    });
    hangPin(F, S, r, STEEL, true);
  },
};
/* Where the two pipes of an X touch: the seam between them. */
function crossWeld(F, S, path) { const m = path.reduce((a, p) => (Math.abs(p.z) < Math.abs(a.z) - 1e-5 ? p : a), path[0]), y = m.y; for (const s of [-1, 1]) F.surface("dull", 40, 5, (u, v) => { const x = (S.front[0].at[0] + S.rear[0].at[0]) / 2 + 0.06 + 0.13 - 0.26 * u, a = v * Math.PI * 2, k = 0.0032 * (0.8 + 0.35 * Math.abs(Math.sin(u * 60))); return v3(x, y + s * 0.011 + k * Math.sin(a), k * 1.6 * Math.cos(a)); }, heat(0.5, WELD)); }
/* THE CONVERTER: two pressed halves, a seam all round, ribs across, in its heat shield. */
function cat(F, q, len, r, f) {
  const k = len / 0.3, shell = [[0, r], [0.012, r + 0.004], [0.05 * k, 0.062], [0.07 * k, 0.068], [len - 0.07 * k, 0.068], [len - 0.05 * k, 0.062], [len - 0.01, r + 0.004], [len, r]];
  const cs = (s, v, p) => mix(f(p), mix(rgb("#8d7a5c"), rgb("#5c4c45"), noise(p.x * 30, p.y * 30, p.z * 30)), 0.55 * smooth(0.03, 0.1, s) * (1 - smooth(len - 0.08, len - 0.01, s)));
  F.turn("dull", [shell], q.at, q.dir, cs, { seg: 30, oval: [1.25, 0.74], wrap: (s, R) => R + (s > 0.07 * k && s < len - 0.07 * k ? 0.0035 * Math.max(0, Math.sin((s - 0.07 * k) * (Math.PI * 2) / 0.032)) : 0) });
  const seam = new THREE.Shape(); seam.moveTo(0, -0.05); seam.lineTo(0.05 * k, -0.088); seam.lineTo(len - 0.05 * k, -0.088); seam.lineTo(len, -0.05); seam.lineTo(len, 0.05); seam.lineTo(len - 0.05 * k, 0.088); seam.lineTo(0.05 * k, 0.088); seam.lineTo(0, 0.05); seam.closePath();
  const up = v3(0, 1, 0), z = q.dir.clone().cross(up).normalize().negate(), y = q.dir.clone().cross(z).normalize(); F.add("dull", new THREE.ExtrudeGeometry(seam, { depth: 0.003, bevelEnabled: false }), new THREE.Matrix4().makeBasis(q.dir, z, y).setPosition(q.at.clone().addScaledVector(y, -0.0015)), (p) => f(p));
}
/* The pin of the mid pipe's one hanger, from the right line's pipe to its rubber. */
function hangPin(F, S, r, color, x = false) {
  const path = runOf(S, 0, x && S.two && S.C.sits === "front" && S.C.out !== "side"), h = S.hangmid[0]; let q = path[0]; for (const p of path) if (Math.abs(p.x - h[0] - 0.035) + (S.C.sits === "rear" ? Math.abs(p.z - h[2]) : 0) < Math.abs(q.x - h[0] - 0.035) + (S.C.sits === "rear" ? Math.abs(q.z - h[2]) : 0)) q = p;
  const d = v3(0, h[1] - q.y, h[2] - q.z).normalize().multiplyScalar(r * 0.95); pin(F, [h[0] + 0.035, q.y + d.y, q.z + d.z], h, color);
}
const ends = (F, S, r, k) => { for (const [J, s] of [[S.front[k], 1], [S.rear[k], -1]]) { jointFlange(F, S, J, r, s, INOX, "metal"); const d = v3(...J.dir); F.weld("dull", v3(...J.at).addScaledVector(d, s * ((S.two ? 0.012 : S.flange) + 0.001)), d, r, heat(0.4, WELD)); } if (!S.two) gasket(F, S, S.front[k].at, r); };
const gasket = (F, S, p, r) => F.plate("dull", flangeShape(r, S.span, 0.0178), 0.0022, p, BACK, COPPER, { spin: S.spin });
const band = (F, p, r, f) => F.turn("dull", [[[0, r], [0, r + 0.004], [0.022, r + 0.004], [0.022, r]]], p, BACK, (s, v, q) => f(q), { seg: 20 });
/* A CAN round its pipe, `len` back from `p`: straight sides, then ends rolled over the shell (`crimp`), or cones welded on (`cone` long). */
function can(F, p, len, r, oval, pipe, color, mat, { crimp = false, cone = 0.02, dir = BACK } = {}) {
  const inn = pipe / Math.min(...oval), runs = crimp
    ? [[[0.002, inn], [0.002, r - 0.012]], [[0.002, r - 0.012], [-0.002, r - 0.006], [-0.003, r + 0.001], [0.001, r + 0.0045], [0.009, r + 0.0045], [0.011, r]], [[0.011, r], [len * 0.33, r], [len * 0.34, r - 0.0025], [len * 0.38, r - 0.0025], [len * 0.39, r], [len * 0.63, r], [len * 0.64, r - 0.0025], [len * 0.68, r - 0.0025], [len * 0.69, r], [len - 0.011, r]],
      [[len - 0.011, r], [len - 0.009, r + 0.0045], [len - 0.001, r + 0.0045], [len + 0.003, r + 0.001], [len + 0.002, r - 0.006], [len - 0.002, r - 0.012]], [[len - 0.002, r - 0.012], [len - 0.002, inn]]]
    : [[[0, inn], [cone * 0.15, inn + 0.001], [cone, r]], [[cone, r], [len / 2, r], [len - cone, r]], [[len - cone, r], [len - cone * 0.15, inn + 0.001], [len, inn]]];
  F.turn(mat, runs, p, dir, color, { seg: 36, oval });
}
/* ---------------------------------------------------------------- the muffler */
/* What a can beside the axle is built to, one a line: its joint, the way over the axle, the can and the tip. */
const cansOf = (S) => S.cans.map((c, k) => ({ k, J: S.rear[k], rear: S.rear[k].at, over: [S.over[0], S.over[1], c.side * S.over[2]], can: [c.x0, c.x1], canY: c.y, tip: [c.x1 - 0.16, c.y + 0.01, c.z], tips: c.tips, side: S.C.out === "side" ? c.side : 0, pins: S.two ? [S.hangrear[k]] : S.hangrear }));
const overAxle = (Q, y) => (Q.side ? bend([Q.rear, [Q.can[0], y, Q.tip[2]]]) : bend([[...Q.rear], [Q.rear[0] - 0.1, Q.rear[1], Q.rear[2]], [Q.over[0] + 0.13, Q.over[1] - 0.008, Q.over[2] - 0.014 * Math.sign(Q.over[2])], [Q.over[0] - 0.1, Q.over[1], Q.over[2] + 0.008 * Math.sign(Q.over[2])], [Q.can[0] + 0.07, y, Q.tip[2]], [Q.can[0] - 0.02, y, Q.tip[2]]], 0.09));
const canPins = (F, Q, a, y, color) => { for (const h of Q.pins) { const s = Math.sign(h[2] - Q.tip[2]); pin(F, [h[0] + 0.03, y + 0.015, Q.tip[2] + s * (Q.side ? 0.045 : a * 0.98)], h, color); } };
const tipOf = (F, y, z, r, wall, color, mat, { roll = false, from, end, seg = 28 }) => {
  const x0 = from, L = x0 - end;
  const runs = [[[0, r], [L - (roll ? 0.012 : 0.001), r]], roll ? [[L - 0.012, r], [L - 0.004, r + 0.0045], [L, r + 0.003], [L, r - wall * 0.2], [L - 0.004, r - wall]] : [[L - 0.001, r], [L, r - 0.0006], [L, r - wall]], [[L - (roll ? 0.004 : 0), r - wall], [L - 0.12, r - wall]]];
  F.turn(mat, runs.slice(0, 2), [x0, y, z], BACK, color, { seg });
  F.turn("soot", [runs[2]], [x0, y, z], BACK, (s) => mix(SOOT, rgb("#3a332c"), smooth(L - 0.04, L, s)), { seg });
  F.turn("soot", [[[L - 0.12, r - wall], [L - 0.12, 0]]], [x0, y, z], BACK, SOOT, { seg });
};
/* A side pipe's end: a short turn outward ahead of the rear wheel. */
const turnOut = (F, Q, y, z, r, color, mat, seg = 26) => { const x = Q.can[1], p = bend([[x + 0.01, y, z], [x - 0.05, y, z], [x - 0.105, y - 0.004, z + Q.side * 0.05]], 0.09); F.tube(mat, p, r, color, { seg }); const e = endOf(p); F.add("soot", new THREE.CircleGeometry(r * 0.9, seg), facing(e.at.clone().addScaledVector(e.dir, 0.0006), e.dir), SOOT); };
const oneCan = (fn) => (F, S, o = {}) => { for (const Q of cansOf(S)) fn(F, S, Q, o); };
const OWN = {
  "muffler-stock": oneCan((F, S, Q) => {
    const f = worn(0.85), c = (s, v, p) => f(p), y = Q.canY, tr = Math.min(0.0205, 0.0205) * (S.C.tipR / 0.03);
    F.tube("dull", overAxle(Q, y), 0.022, wornC(0.8), { seg: 18 });
    if (Q.side) { F.turn("polish", [[[0, 0.024], [0.05, 0.043]], [[0.05, 0.043], [Q.can[0] - Q.can[1] - 0.04, 0.043]], [[Q.can[0] - Q.can[1] - 0.04, 0.043], [Q.can[0] - Q.can[1], 0.034]]], [Q.can[0], y, Q.tip[2]], BACK, rgb("#d3d5d6"), { seg: 30 }); turnOut(F, Q, y, Q.tip[2], 0.034, rgb("#cfd1d2"), "polish"); }
    else {
      can(F, v3(Q.can[0], y, Q.tip[2]), Q.can[0] - Q.can[1], 0.09, [1.28, 0.8], 0.022, c, "dull", { crimp: true });
      for (const z of Q.tips) { F.tube("dull", bend([[Q.can[1] + 0.01, Q.tip[1] + 0.006, z], [Q.can[1] - 0.07, Q.tip[1] + 0.006, z], [Q.tip[0] - 0.012, Q.tip[1] - 0.012, z]], 0.1), tr, wornC(0.55), { seg: 18 }); F.add("rust", new THREE.CircleGeometry(tr * 0.88, 18), facing([Q.tip[0] - 0.0125, Q.tip[1] - 0.012, z], [-1, -0.35, 0]), SOOT); }
    }
    canPins(F, Q, 0.115, y, RUST);
    jointFlange(F, S, Q.J, 0.022, 1, (p) => f(p)); if (!S.two) gasket(F, S, Q.rear, 0.022);
  }),
  "muffler-twin": oneCan((F, S, Q, o) => {
    const y = Q.canY + 0.004, seg = o.seg ?? 36, len = Q.can[0] - Q.can[1], brushed = (s, v, p) => mix(rgb("#d9d9d6"), rgb("#bfc1c1"), 0.8 * noise(s * 900, v * 9, 1) + 0.2 * noise(p.x * 9, 3, 1));
    if (!o.tail) {
      F.tube("metal", overAxle(Q, y), 0.028, tinted(INOX, [[0, 0.04, 0.26], [0.3, 0.05, 0.24], [-0.02, 0.05, 0.24]]), { seg: 24 });
      F.weld("dull", v3(...Q.rear).add(v3(-S.flange - 0.001, 0, 0)), BACK, 0.028, heat(0.35, WELD));
      jointFlange(F, S, Q.J, 0.028, 1, INOX, "metal"); if (!S.two) gasket(F, S, Q.rear, 0.028); canPins(F, Q, 0.118, y, STEEL);
    }
    const r = Q.side ? 0.05 : 0.09, oval = Q.side ? [1, 1] : [1.3, 0.8];
    F.turn("polish", [[[0.012, r], [len / 2, r + 0.0012], [len - 0.012, r]]], [Q.can[0], y, Q.tip[2]], BACK, brushed, { seg, oval });
    for (const [a, b] of [[0, 0.012], [len, len - 0.012]]) F.turn("metal", [a < b ? [[a, 0.02], [a, r - 0.004]] : [[a, r - 0.004], [a, 0.02]], a < b ? [[a, r - 0.004], [a - 0.001, r + 0.003], [a + 0.008, r + 0.0045], [b, r]] : [[b, r], [a - 0.008, r + 0.0045], [a + 0.001, r + 0.003], [a, r - 0.004]]], [Q.can[0], y, Q.tip[2]], BACK, INOX, { seg, oval });
    if (Q.side) { for (const s of [-1, 1]) turnOut(F, Q, y + s * 0.024, Q.tip[2], 0.0215, rgb("#e6e6e4"), "polish", Math.min(seg, 20)); return; }
    for (const s of [-1, 1]) { tipOf(F, Q.tip[1], Q.tip[2] + s * 0.044, 0.035, 0.004, (q) => heat(0.16 * smooth(0.1, 0.16, q), rgb("#e6e6e4")), "polish", { roll: true, from: Q.can[1], end: Q.tip[0] - 0.03, seg }); if (!o.tail) F.weld("dull", [Q.can[1] - 0.001, Q.tip[1], Q.tip[2] + s * 0.044], BACK, 0.035, heat(0.3, WELD), 0.0026); }
  }),
  "muffler-can": oneCan((F, S, Q, o) => {
    const y = Q.canY + 0.006, seg = o.seg ?? 40, r = Q.side ? 0.057 : 0.084, len = Q.can[0] - Q.can[1];
    if (!o.tail) {
      F.tube("metal", overAxle(Q, y), 0.032, tinted(TI, [[0, 0.05, 0.5], [0.26, 0.05, 0.62], [0.42, 0.05, 0.55], [0.6, 0.05, 0.62], [-0.02, 0.06, 0.6]], [0.1, 0.06]), { seg: 26 });
      const p = overAxle(Q, y); if (!Q.side) for (const k of [0.3, 0.52, 0.74]) { const i = Math.floor(p.length * k); F.weld("dull", p[i], p[i + 1].clone().sub(p[i - 1]), 0.032, heat(0.55, WELD)); }
      F.weld("dull", v3(...Q.rear).add(v3(-S.flange - 0.001, 0, 0)), BACK, 0.032, heat(0.5, WELD));
      jointFlange(F, S, Q.J, 0.032, 1, TI, "metal"); if (!S.two) gasket(F, S, Q.rear, 0.032); canPins(F, Q, r, y, STEEL);
      for (const s of [0.028, len - 0.02]) F.weld("dull", [Q.can[0] - s, y, Q.tip[2]], BACK, r, heat(0.5, WELD));
    }
    const shell = tiShell(len);
    F.turn("metal", [[[0, 0.034], [0.028, r]], [[0.028, r], [len / 2, r], [len - 0.02, r]], [[len - 0.02, r], [len - 0.004, r - 0.004], [len, r - 0.012]], [[len, r - 0.012], [len, Q.side ? 0.03 : 0.05]]], [Q.can[0], y, Q.tip[2]], BACK, shell, { seg });
    if (!o.tail) badge(F, [Q.can[0] - len * 0.55, y - r - 0.0006, Q.tip[2]], [1, 0]);
    /* the burnt tip */
    if (Q.side) turnOut(F, Q, y, Q.tip[2], 0.043, (q) => heat(0.3 + 5 * q, rgb("#dcd6cd")), "metal", seg);
    else tipOf(F, y, Q.tip[2], 0.054, 0.0035, (q) => heat(0.18 + 0.78 * smooth(0.02, 0.175, q), rgb("#dcd6cd")), "metal", { from: Q.can[1], end: Q.tip[0] - 0.055, seg });
    if (!o.tail && !Q.side) F.weld("dull", [Q.can[1] - 0.001, y, Q.tip[2]], BACK, 0.054, heat(0.5, WELD));
  }),
};
const tiShell = (len) => (s, v) => heat(0.5 * Math.max(1 - smooth(0.028, 0.075, s), smooth(len - 0.07, len - 0.02, s)), mix(TI, rgb("#aba093"), 0.7 * noise(s * 700, v * 7, 5)));
/* A riveted plate with no name on it. */
const badge = (F, [x, y, z], [ax]) => { F.box("metal", [x, y, z], ax ? [0.1, 0.0016, 0.034] : [0.034, 0.0016, 0.1], rgb("#e8e6e0"), null, 0.0006); for (const s of [-1, 1]) F.turn("dull", [[[0, 0], [0, 0.003], [0.002, 0]]], ax ? [x + s * 0.044, y - 0.0008, z] : [x, y - 0.0008, z + s * 0.044], [0, -1, 0], STEEL, { seg: 10 }); };
/* THE TIPS a part ends in, across the tail: { z, r } each. */
export function tipsOf(S, id) {
  const { tips, tipR, out } = S.C, wide = Math.max(...tips.map(Math.abs)) > 0.2;
  if (out !== "cross") return id === "muffler-twin" ? S.cans.flatMap((c) => [-0.044, 0.044].map((d) => ({ z: c.z + d, r: 0.035 }))) : id === "muffler-can" ? S.cans.map((c) => ({ z: c.z, r: 0.054 })) : tips.map((z) => ({ z, r: tipR * 0.7 }));
  if (id === "muffler-twin") return tips.length === 1 ? [-0.05, 0.05].map((z) => ({ z, r: 0.041 })) : tips.length === 2 && wide ? tips.flatMap((z) => [-0.04, 0.04].map((d) => ({ z: z + d, r: 0.033 }))) : tips.map((z) => ({ z: z * 1.06, r: Math.min(0.041, tipR * 1.12) }));
  if (id === "muffler-can") return tips.length === 1 ? [{ z: 0, r: 0.068 }] : (tips.length === 3 ? [-0.08, 0.08] : tips.length === 4 ? [-0.19, 0.19] : tips.map((z) => Math.sign(z) * Math.max(0.066, Math.abs(z)))).map((z) => ({ z, r: 0.056 }));
  return tips.map((z) => ({ z, r: tipR * 0.8 }));
}
/* ONE CAN ACROSS THE TAIL that every line runs into. */
function crossCan(id) {
  const stock = id === "muffler-stock", ti = id === "muffler-can", pr = stock ? 0.022 : ti ? 0.032 : 0.028, metal = ti ? TI : INOX;
  return (F, S, o = {}) => {
    const c = S.cans[0], y = c.y, H = c.half, R = ti ? 0.082 : 0.09, oval = ti ? [1, 0.94] : [1.02, 0.8], f = worn(0.85), seg = o.seg ?? 38, len = 2 * H, at = [c.x, y, -H], dir = [0, 0, 1], deep = R * oval[0];
    if (!o.tail) S.sides.forEach((side, k) => {
      const a = S.rear[k].at, zi = side * Math.min(H - 0.09, S.C.sits === "rear" ? 0.43 : 0.24), xin = c.x + deep;
      const path = S.C.sits === "front" ? bend([a, [a[0] - 0.1, a[1], a[2]], [S.over[0] + 0.13, S.over[1] - 0.008, side * 0.25], [S.over[0] - 0.1, S.over[1], side * 0.25], [xin + 0.07, y, zi], [xin - 0.02, y, zi]], 0.09) : bend([a, [a[0] - 0.035, a[1], a[2]], [xin + 0.05, y, zi], [xin - 0.02, y, zi]], 0.07);
      F.tube(stock ? "dull" : "metal", path, pr, stock ? wornC(0.8) : tinted(metal, [[0, 0.05, ti ? 0.5 : 0.28], [-0.02, 0.06, ti ? 0.6 : 0.26]], [0.1, 0.05]), { seg: 24 });
      if (!stock) { F.weld("dull", v3(xin - 0.001, y, zi), BACK, pr, heat(0.45, WELD)); F.weld("dull", v3(...a).add(v3(-S.flange - 0.001, 0, 0)), BACK, pr, heat(0.4, WELD)); }
      jointFlange(F, S, S.rear[k], pr, 1, stock ? (p) => f(p) : metal, stock ? "dull" : "metal"); if (!S.two) gasket(F, S, a, pr);
    });
    if (stock) can(F, v3(...at), len, R, oval, 0, (s, v, p) => f(p), "dull", { crimp: true, dir });
    else if (ti) { F.turn("metal", [[[0, 0], [0, R - 0.022]], [[0, R - 0.022], [0.006, R - 0.006], [0.022, R]], [[0.022, R], [len / 2, R], [len - 0.022, R]], [[len - 0.022, R], [len - 0.006, R - 0.006], [len, R - 0.022]], [[len, R - 0.022], [len, 0]]], at, dir, tiShell(len), { seg, oval }); if (!o.tail) { for (const s of [0.024, len - 0.024]) F.weld("dull", [c.x, y, -H + s], dir, R, heat(0.5, WELD), 0.0032, oval); badge(F, [c.x, y - R * oval[1] - 0.0006, 0], [0]); } }
    else { F.turn("polish", [[[0.012, R], [len / 2, R + 0.001], [len - 0.012, R]]], at, dir, (s, v, p) => mix(rgb("#d9d9d6"), rgb("#bfc1c1"), 0.8 * noise(s * 900, v * 9, 1) + 0.2 * noise(p.z * 9, 3, 1)), { seg, oval }); for (const [a, b] of [[0, 0.012], [len, len - 0.012]]) F.turn("metal", [a < b ? [[a, 0], [a, R - 0.004]] : [[a, R - 0.004], [a, 0]], a < b ? [[a, R - 0.004], [a - 0.001, R + 0.003], [a + 0.008, R + 0.0045], [b, R]] : [[b, R], [a - 0.008, R + 0.0045], [a + 0.001, R + 0.003], [a, R - 0.004]]], at, dir, INOX, { seg, oval }); }
    for (const t of tipsOf(S, id)) {
      const from = c.x - deep + 0.012, end = S.C.tail - (stock ? 0.002 : ti ? 0.05 : 0.03);
      tipOf(F, y + 0.012, t.z, t.r, stock ? 0.0025 : 0.004, stock ? (s, v, p) => mix(f(p), rgb("#c9cbcb"), 0.65) : ti ? (q) => heat(0.18 + 0.78 * smooth(0.02, 0.18, q), rgb("#dcd6cd")) : (q) => heat(0.16 * smooth(0.1, 0.16, q), rgb("#e6e6e4")), stock || ti ? "metal" : "polish", { roll: !stock && !ti, from, end, seg: Math.min(seg, 28) });
      if (!o.tail && !stock) F.weld("dull", [from - 0.013, y + 0.012, t.z], BACK, t.r, heat(0.4, WELD), 0.0026);
    }
    if (!o.tail) for (const h of S.hangrear) { const s = Math.sign(h[2]); pin(F, [h[0] + 0.02, y + 0.005, s * (H - 0.002)], h, stock ? RUST : STEEL); }
  };
}
const CROSS = Object.fromEntries(Object.keys(OWN).map((id) => [id, crossCan(id)]));
const PIPE_IDS_ = [...Object.keys(HEADERS), ...Object.keys(MIDS), ...Object.keys(OWN)];
export const PIPE_IDS = Object.freeze(PIPE_IDS_);
const finishJoint = { worn: wornC(0.75) };
function build(F, S, id, o) {
  if (HEADERS[id]) {
    if (byHand(S)) { const G = new Forge(); HEADERS[id](G, I4); F.join(G, moved(S)); return; }
    buildHeader(F, S, id, finishJoint); const r = pipeOf(id), stock = id === "header-stock", f = worn(0.9);
    S.sides.forEach((_, k) => { const J = S.front[k], d = v3(...J.dir); jointFlange(F, S, J, r, -1, stock ? (p) => f(p) : INOX, stock ? "dull" : "metal"); if (!stock) F.weld("dull", v3(...J.at).addScaledVector(d, -(S.two ? 0.013 : S.flange) - 0.001), d, r, heat(0.5, WELD)); });
  } else if (MIDS[id]) MIDS[id](F, S);
  else (S.C.out === "cross" ? CROSS : OWN)[id](F, S, o);
}
/* A header, gathered into another Forge in the car's own places, for the open hood (enginebay.js); `S` may be a sheet with a turbo put on it. */
export const headerInto = (F, S, id) => build(F, S, id);
/* A part, whole, where it bolts up on the car. */
export function buildPipe(id, carId = "citycar") { const F = new Forge(), S = sheetOf(carId); if (!S || !PIPE_IDS.includes(id)) return null; build(F, S, id); const g = F.pour(); g.userData.triangles = F.triangles; g.userData.pipe = id; return g; }

/* WHERE THE HANDS GO. A joint's fasteners on the car: { at, dir (the way the head faces), kind }. */
export function fastenersOf(carId = "citycar") {
  const S = sheetOf(carId), out = {};
  const pair = (joint, J) => {
    if (S.two) { J.forEach((q, i) => { out[`${joint}:${i}`] = { at: v3(q.at[0] + 0.007, q.at[1] - 0.049, q.at[2] + 0.015), dir: v3(0, 0, 1), kind: "bolt" }; }); return; }
    for (const s of [1, -1]) { const m = facing(J[0].at, J[0].dir, S.spin), q = v3((s * S.span) / 2, 0, S.flange + 0.0005).applyMatrix4(m); out[`${joint}:${s > 0 ? 0 : 1}`] = { at: q, dir: v3(...J[0].dir), kind: "bolt" }; }
  };
  if (byHand(S)) { const m = moved(S); I4.ports.forEach((x, i) => { out[`head:${i}`] = { at: v3(x - I4.nutDX, I4.nutY, I4.headZ + 0.011).applyMatrix4(m), dir: v3(0, 0, 1), kind: "nut" }; }); }
  else nutsOf(S.M, S.two || S.M.kind === "flat").forEach((n, i) => { out[`head:${i}`] = { at: n.at.applyMatrix4(S.E), dir: n.dir.transformDirection(S.E), kind: "nut" }; });
  pair("front", S.front); pair("rear", S.rear);
  S.hangmid.forEach((h, i) => { out[`hangmid:${i}`] = { at: v3(...h), dir: v3(...BACK), kind: "rubber" }; });
  S.hangrear.forEach((h, i) => { out[`hangrear:${i}`] = { at: v3(...h), dir: v3(...BACK), kind: "rubber" }; });
  return out;
}
export function buildBolt(kind) {
  const F = new Forge();
  if (kind === "rubber") {   // a figure of eight: the lower eye on the part's pin, the upper on the body's
    const R = 0.0135, t = 0.0062, D = 0.037, black = (s, v, p) => mix(rgb("#1c1c1d"), rgb("#2c2a28"), noise(p.x * 90, p.y * 90, p.z * 90));
    const pts = []; for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pts.push(v3(0, (s > 0 ? D : 0) + s * R, c * R * (1 - 0.18 * (1 - Math.abs(s))))); }
    F.tube("rubber", pts, t, black, { seg: 10 });
    F.box("rubber", [0, D / 2, 0], [t * 1.7, 0.009, R * 1.7], rgb("#232323"));
  } else if (kind === "nut") { F.hex("dull", [0, 0, 0], [0, 0, 1], 0.0095, 0.0105, rgb("#b08a4c")); F.add("dull", new THREE.CylinderGeometry(0.005, 0.005, 0.02, 12).rotateX(Math.PI / 2), new THREE.Matrix4().setPosition(0, 0, 0.012), STEEL); }
  else { F.hex("dull", [0, 0, 0], [0, 0, 1], 0.0098, 0.0092, ZINC); F.add("dull", new THREE.CylinderGeometry(0.0052, 0.0052, 0.044, 12).rotateX(Math.PI / 2), new THREE.Matrix4().setPosition(0, 0, -0.022), ZINC); }
  return F.pour();
}
/* The nut at the front of a flange bolt, which comes away with it. */
export function buildRatchet() {
  const F = new Forge(), chrome = rgb("#e2e4e6"), dark = rgb("#33363a");
  F.turn("polish", [[[-0.004, 0.0092], [-0.004, 0.0145], [0.0, 0.0155]], [[0, 0.0155], [0.03, 0.0155], [0.036, 0.012]], [[0.036, 0.012], [0.052, 0.012]]], [0, 0, 0], [0, 0, 1], chrome, { seg: 24 });
  F.turn("polish", [[[0.05, 0], [0.05, 0.021], [0.053, 0.0235]], [[0.053, 0.0235], [0.069, 0.0235], [0.072, 0.021]], [[0.072, 0.021], [0.072, 0]]], [0, 0, 0], [0, 0, 1], chrome, { seg: 28 });
  F.turn("dull", [[[0.072, 0.011], [0.0735, 0.0105], [0.0735, 0]]], [0, 0, 0], [0, 0, 1], dark, { seg: 20 });
  F.turn("polish", [[[0.015, 0.0095], [0.04, 0.0085], [0.11, 0.0078], [0.118, 0.0088]]], [0, 0, 0.061], [0, 1, 0], chrome, { seg: 16 });
  F.turn("rubber", [[[0.118, 0.0088], [0.122, 0.0118], [0.15, 0.0125], [0.2, 0.0122], [0.232, 0.0132], [0.24, 0.009], [0.241, 0]]], [0, 0, 0.061], [0, 1, 0], (s) => (s > 0.126 && s < 0.132 ? rgb("#c8322b") : rgb("#1e2023")), { seg: 18 });
  return F.pour();
}
/* THE TAIL SEEN FROM THE ROAD: only what stands out behind the car, light enough to drive (three/actors.js). null for the stock muffler, whose tip is the model's own. */
export function buildTail(id, carId = "citycar") {
  const S = sheetOf(carId); if (!S || id === "muffler-stock" || !OWN[id]) return null;
  const F = new Forge(); (S.C.out === "cross" ? CROSS : OWN)[id](F, S, { tail: true, seg: 14 }); cutout(F, S, id, true); const g = F.pour({ cast: false }); g.userData.triangles = F.triangles; return g;
}
/* The bumper's cut-out round the tips, dark, with its lip: one for each group of tips that stand together. On the road (`tail`) it stands over the model's own small tips. */
export function cutout(F, S, id, tail = false) {
  if (S.C.out === "side") return;
  const groups = []; for (const t of tipsOf(S, id).concat(tail ? S.C.tips.map((z) => ({ z, r: S.C.tipR * 0.9 })) : []).sort((a, b) => a.z - b.z)) { const g = groups[groups.length - 1]; if (g && t.z - t.r - g.b < 0.035) { g.b = Math.max(g.b, t.z + t.r); g.r = Math.max(g.r, t.r); } else groups.push({ a: t.z - t.r, b: t.z + t.r, r: t.r }); }
  const x = S.C.tail, y = S.C.tipY - 0.013;
  for (const g of groups) { const w = (g.b - g.a) / 2 + 0.021, h = Math.max(0.05, g.r + 0.019), z = (g.a + g.b) / 2; F.add("soot", new THREE.ShapeGeometry(ovalShape(w, h), 20), facing([tail ? x - 0.0015 : x + 0.0235, y, z], BACK), rgb("#050505")); F.plate("coat", ovalShape(w + 0.006, h + 0.006, 0.007), tail ? 0.026 : 0.005, [tail ? x + 0.0105 : x + 0.023, y, z], BACK, rgb("#1b1c1e")); }
}
