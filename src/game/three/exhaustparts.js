/* =====================================================================
   THE EXHAUST PARTS (game/exhaust.js PIPES), built in code to go on a real car's underside: a cast manifold or a tubular header, a mid pipe with its cat and resonator, a muffler over the rear axle. Each is made the way
   the real part is: pipes bent on a mandrel, cans with rolled seams or welded ends, laser-cut flanges, weld beads, and the color the heat leaves. No real maker's part or badge is copied (CAR-DESIGN.md).
   A car's SHEET says where its joints are; every part of a section is built to the same joints, so any of them bolts up.
   ===================================================================== */
import { Forge, bend, endOf, v3, rgb, mix, smooth, fbm, noise, heat, flangeShape, ovalShape, facing } from "./forge.js";
import * as THREE from "three";

/* THE KESTREL'S SHEET (m, x forward from the car's middle, y up from the road, z right) [D: its model's own places, tools/blender/hero_asia.py: the engine at x 1.33, the axle at -1.18, the tip at -2.10, 0.365, 0.34]. */
export const SHEETS = {
  citycar: {
    ports: [1.53, 1.442, 1.354, 1.266], portY: 0.6, headZ: 0.15, nutDX: -0.044, nutY: 0.592,
    front: [0.6, 0.205, 0.17], rear: [-0.78, 0.205, 0.215], span: 0.094, spin: -0.5, flange: 0.011,
    over: [-1.18, 0.408, 0.262], can: [-1.49, -1.94], canY: 0.342, tip: [-2.1, 0.352, 0.34],
    hangmid: [[-0.6, 0.262, 0.262]], hangrear: [[-1.56, 0.4, 0.178], [-1.86, 0.4, 0.5]],
  },
};

const STEEL = rgb("#b9bcbd"), INOX = rgb("#d6d5d0"), TI = rgb("#c3b8a8"), ALU = rgb("#a9adae"), RUST = rgb("#5a3a28"), SCALE = rgb("#3c2a20"), IRON = rgb("#4b403a"), SOOT = rgb("#151413"), ZINC = rgb("#b9b08c"), COPPER = rgb("#b5673a"), WELD = rgb("#9c958c");

/* Old aluminized steel: dull, going brown where the road reaches it and near the welds. */
const worn = (k = 0.5) => (p) => { const n = fbm(p, 17), m = fbm(p, 75), r = 0.85 * smooth(0.6 - 0.25 * k, 0.86 - 0.12 * k, n + 0.42 * (m - 0.5)); return mix(mix(ALU, rgb("#7c7a75"), 0.55 + 0.5 * (m - 0.5)), mix(RUST, SCALE, m), r); };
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
export const BACK = [-1, 0, 0];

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

/* ---------------------------------------------------------------- the mid pipe */
const run = (S) => bend([[...S.front], [0.12, S.front[1], S.front[2]], [-0.42, S.rear[1], S.rear[2]], [...S.rear]], 0.5, 0.05);
/* The pipe's middle at `x` along the car. */
const at = (S, x) => { const p = (S.path ??= run(S)); let i = 1; while (i < p.length - 1 && p[i].x > x) i++; const a = p[i - 1], b = p[i]; return a.clone().lerp(b, Math.max(0, Math.min(1, (a.x - x) / (a.x - b.x)))); };
/* The way it runs over the `len` behind `x`. */
const way = (S, x, len) => at(S, x - len).sub(at(S, x)).normalize();
const MIDS = {
  "mid-stock"(F, S) {
    const f = worn(0.8), c = (s, v, p) => f(p);
    F.tube("dull", run(S), 0.022, wornC(0.75), { seg: 18 });
    /* the converter: two pressed halves, a seam all round, ribs across, in its heat shield */
    const k0 = at(S, 0.42), shell = [[0, 0.022], [0.012, 0.026], [0.05, 0.062], [0.07, 0.068], [0.23, 0.068], [0.25, 0.062], [0.29, 0.026], [0.3, 0.022]];
    const cs = (s, v, p) => mix(f(p), mix(rgb("#8d7a5c"), rgb("#5c4c45"), noise(p.x * 30, p.y * 30, p.z * 30)), 0.55 * smooth(0.03, 0.1, s) * (1 - smooth(0.22, 0.29, s)));
    F.turn("dull", [shell], k0, BACK, cs, { seg: 30, oval: [1.25, 0.74], wrap: (s, r) => r + (s > 0.07 && s < 0.23 ? 0.0035 * Math.max(0, Math.sin((s - 0.07) * (Math.PI * 2) / 0.032)) : 0) });
    const seam = new THREE.Shape(); seam.moveTo(0, -0.05); seam.lineTo(0.05, -0.088); seam.lineTo(0.25, -0.088); seam.lineTo(0.3, -0.05); seam.lineTo(0.3, 0.05); seam.lineTo(0.25, 0.088); seam.lineTo(0.05, 0.088); seam.lineTo(0, 0.05); seam.closePath();
    F.add("dull", new THREE.ExtrudeGeometry(seam, { depth: 0.003, bevelEnabled: false }), new THREE.Matrix4().makeBasis(v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0)).setPosition(k0.x, k0.y - 0.0015, k0.z), (p) => f(p));
    /* the resonator: a rolled can, its ends crimped over */
    const r0 = at(S, -0.1); can(F, r0, 0.36, 0.05, [1, 1], 0.022, c, "dull", { crimp: true, dir: way(S, -0.1, 0.36) });
    band(F, at(S, -0.03), 0.024, f);
    hangPins(F, S, "hangmid", at(S, -0.5), 0.022, RUST);
    flangeAt(F, S, S.front, BACK, 0.022, 1, (p) => f(p)); flangeAt(F, S, S.rear, BACK, 0.022, -1, (p) => f(p));
    gasket(F, S, S.front, 0.022);
  },
  "mid-sport"(F, S) {
    const L = 1.38; F.tube("metal", run(S), 0.029, tinted(INOX, [[0, 0.04, 0.4], [0.2, 0.07, 0.42], [0.46, 0.06, 0.36], [0.72, 0.04, 0.22], [1.1, 0.04, 0.2], [L, 0.04, 0.2]], [0.05, 0]), { seg: 24 });
    const k0 = at(S, 0.4); can(F, k0, 0.24, 0.054, [1, 1], 0.029, (s) => heat(0.5 * (1 - smooth(0, 0.24, s)) + 0.08, INOX), "metal", { cone: 0.05 });
    for (const s of [0.05, 0.19]) F.weld("dull", v3(k0.x - s, k0.y, k0.z), BACK, 0.054, heat(0.45, WELD));
    const r0 = at(S, -0.13); can(F, r0, 0.36, 0.045, [1, 1], 0.029, (s, v, p) => mix(INOX, rgb("#c2c4c4"), noise(4, v * 160, p.z * 30)), "metal", { cone: 0.03, dir: way(S, -0.13, 0.36) });
    for (const s of [0.03, 0.33]) F.weld("dull", at(S, r0.x - s), way(S, -0.13, 0.36), 0.045, heat(0.3, WELD));
    hangPins(F, S, "hangmid", at(S, -0.53), 0.029, STEEL);
    ends(F, S, 0.029);
  },
  "mid-straight"(F, S) {
    const cuts = [0.3, 0.68, 1.06]; F.tube("metal", run(S), 0.032, tinted(INOX, [[0, 0.06, 0.6], ...cuts.map((s, i) => [s, 0.055, 0.62 - 0.1 * i]), [1.38, 0.05, 0.4]], [0.12, 0]), { seg: 28 });
    for (const s of cuts) { const x = S.front[0] - s; F.weld("dull", at(S, x), at(S, x - 0.01).sub(at(S, x + 0.01)), 0.032, heat(0.5, WELD)); }
    hangPins(F, S, "hangmid", at(S, -0.53), 0.032, STEEL);
    ends(F, S, 0.032);
  },
};
const ends = (F, S, r) => { flangeAt(F, S, S.front, BACK, r, 1, INOX, "metal"); flangeAt(F, S, S.rear, BACK, r, -1, INOX, "metal"); for (const [p, s] of [[S.front, -1], [S.rear, 1]]) F.weld("dull", v3(...p).add(v3(s * (S.flange + 0.001), 0, 0)), BACK, r, heat(0.4, WELD)); gasket(F, S, S.front, r); };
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
/* The pins of a section's hangers, each from the pipe or the can at `from` to its rubber. */
function hangPins(F, S, joint, from, r, color) { for (const h of S[joint]) { const d = v3(0, h[1] - from.y, h[2] - from.z).normalize().multiplyScalar(r * 0.95); pin(F, [h[0] + 0.035, from.y + d.y, at(S, h[0] + 0.035).z + d.z], h, color); } }

/* ---------------------------------------------------------------- the muffler */
const overAxle = (S, y) => bend([[...S.rear], [S.rear[0] - 0.1, S.rear[1], S.rear[2]], [S.over[0] + 0.13, S.over[1] - 0.008, S.over[2] - 0.014], [S.over[0] - 0.1, S.over[1], S.over[2] + 0.008], [S.can[0] + 0.07, y, S.tip[2]], [S.can[0] - 0.02, y, S.tip[2]]], 0.09);
const canPins = (F, S, a, y, color) => { for (const h of S.hangrear) { const s = Math.sign(h[2] - S.tip[2]); pin(F, [h[0] + 0.03, y + 0.015, S.tip[2] + s * a * 0.98], h, color); } };
const tipOf = (F, S, y, z, r, len, wall, color, mat, { slash = 0, roll = false, from = S.can[1], end = S.tip[0], seg = 28 } = {}) => {
  const x0 = from, L = x0 - end, cut = (s, th) => 0; void cut; void slash; void len;
  const runs = [[[0, r], [L - (roll ? 0.012 : 0.001), r]], roll ? [[L - 0.012, r], [L - 0.004, r + 0.0045], [L, r + 0.003], [L, r - wall * 0.2], [L - 0.004, r - wall]] : [[L - 0.001, r], [L, r - 0.0006], [L, r - wall]], [[L - (roll ? 0.004 : 0), r - wall], [L - 0.12, r - wall]]];
  F.turn(mat, runs.slice(0, 2), [x0, y, z], BACK, color, { seg });
  F.turn("soot", [runs[2]], [x0, y, z], BACK, (s) => mix(SOOT, rgb("#3a332c"), smooth(L - 0.04, L, s)), { seg });
  F.turn("soot", [[[L - 0.12, r - wall], [L - 0.12, 0]]], [x0, y, z], BACK, SOOT, { seg });
};
const MUFFLERS = {
  "muffler-stock"(F, S) {
    const f = worn(0.85), c = (s, v, p) => f(p), y = S.canY;
    F.tube("dull", overAxle(S, y), 0.022, wornC(0.8), { seg: 18 });
    can(F, v3(S.can[0], y, S.tip[2]), S.can[0] - S.can[1], 0.09, [1.28, 0.8], 0.022, c, "dull", { crimp: true });
    /* the spot-welded brackets */
    canPins(F, S, 0.115, y, RUST);
    F.tube("dull", bend([[S.can[1] + 0.01, S.tip[1] + 0.006, S.tip[2]], [S.can[1] - 0.07, S.tip[1] + 0.006, S.tip[2]], [S.tip[0] - 0.012, S.tip[1] - 0.012, S.tip[2]]], 0.1), 0.0205, wornC(0.55), { seg: 18 });
    F.add("rust", new THREE.CircleGeometry(0.018, 18), facing([S.tip[0] - 0.0125, S.tip[1] - 0.012, S.tip[2]], [-1, -0.35, 0]), SOOT);
    flangeAt(F, S, S.rear, BACK, 0.022, 1, (p) => f(p)); gasket(F, S, S.rear, 0.022);
  },
  "muffler-twin"(F, S, o = {}) {
    const y = S.canY + 0.004, seg = o.seg ?? 36;
    if (!o.tail) {
      F.tube("metal", overAxle(S, y), 0.028, tinted(INOX, [[0, 0.04, 0.26], [0.3, 0.05, 0.24], [-0.02, 0.05, 0.24]]), { seg: 24 });
      F.weld("dull", v3(...S.rear).add(v3(-S.flange - 0.001, 0, 0)), BACK, 0.028, heat(0.35, WELD));
      flangeAt(F, S, S.rear, BACK, 0.028, 1, INOX, "metal"); gasket(F, S, S.rear, 0.028); canPins(F, S, 0.118, y, STEEL);
    }
    const len = S.can[0] - S.can[1], r = 0.09, brushed = (s, v, p) => mix(rgb("#d9d9d6"), rgb("#bfc1c1"), 0.8 * noise(s * 900, v * 9, 1) + 0.2 * noise(p.x * 9, 3, 1));
    F.turn("polish", [[[0.012, r], [len / 2, r + 0.0012], [len - 0.012, r]]], [S.can[0], y, S.tip[2]], BACK, brushed, { seg, oval: [1.3, 0.8] });
    for (const [a, b, d] of [[0, 0.012, 1], [len, len - 0.012, -1]]) { void d; F.turn("metal", [a < b ? [[a, 0.02], [a, r - 0.004]] : [[a, r - 0.004], [a, 0.02]], a < b ? [[a, r - 0.004], [a - 0.001, r + 0.003], [a + 0.008, r + 0.0045], [b, r]] : [[b, r], [a - 0.008, r + 0.0045], [a + 0.001, r + 0.003], [a, r - 0.004]]], [S.can[0], y, S.tip[2]], BACK, INOX, { seg, oval: [1.3, 0.8] }); }
    for (const s of [-1, 1]) { tipOf(F, S, S.tip[1], S.tip[2] + s * 0.044, 0.035, 0.1, 0.004, (q) => heat(0.16 * smooth(0.1, 0.16, q), rgb("#e6e6e4")), "polish", { roll: true, end: S.tip[0] - 0.03, seg }); if (!o.tail) F.weld("dull", [S.can[1] - 0.001, S.tip[1], S.tip[2] + s * 0.044], BACK, 0.035, heat(0.3, WELD), 0.0026); }
  },
  "muffler-can"(F, S, o = {}) {
    const y = S.canY + 0.006, seg = o.seg ?? 40, r = 0.084, len = S.can[0] - S.can[1];
    if (!o.tail) {
      F.tube("metal", overAxle(S, y), 0.032, tinted(TI, [[0, 0.05, 0.5], [0.26, 0.05, 0.62], [0.42, 0.05, 0.55], [0.6, 0.05, 0.62], [-0.02, 0.06, 0.6]], [0.1, 0.06]), { seg: 26 });
      const p = overAxle(S, y); for (const k of [0.3, 0.52, 0.74]) { const i = Math.floor(p.length * k); F.weld("dull", p[i], p[i + 1].clone().sub(p[i - 1]), 0.032, heat(0.55, WELD)); }
      F.weld("dull", v3(...S.rear).add(v3(-S.flange - 0.001, 0, 0)), BACK, 0.032, heat(0.5, WELD));
      flangeAt(F, S, S.rear, BACK, 0.032, 1, TI, "metal"); gasket(F, S, S.rear, 0.032); canPins(F, S, r, y, STEEL);
      for (const s of [0.028, len - 0.02]) F.weld("dull", [S.can[0] - s, y, S.tip[2]], BACK, r, heat(0.5, WELD));
    }
    const shell = (s, v) => heat(0.5 * Math.max(1 - smooth(0.028, 0.075, s), smooth(len - 0.07, len - 0.02, s)), mix(TI, rgb("#aba093"), 0.7 * noise(s * 700, v * 7, 5)));
    F.turn("metal", [[[0, 0.034], [0.028, r]], [[0.028, r], [len / 2, r], [len - 0.02, r]], [[len - 0.02, r], [len - 0.004, r - 0.004], [len, r - 0.012]], [[len, r - 0.012], [len, 0.05]]], [S.can[0], y, S.tip[2]], BACK, shell, { seg });
    if (!o.tail) { F.box("metal", [S.can[0] - len * 0.55, y - r - 0.0006, S.tip[2]], [0.1, 0.0016, 0.034], rgb("#e8e6e0"), null, 0.0006); for (const s of [-1, 1]) F.turn("dull", [[[0, 0], [0, 0.003], [0.002, 0]]], [S.can[0] - len * 0.55 + s * 0.044, y - r - 0.0014, S.tip[2]], [0, -1, 0], STEEL, { seg: 10 }); }
    /* the burnt tip */
    tipOf(F, S, y, S.tip[2], 0.054, 0.16, 0.0035, (q) => heat(0.18 + 0.78 * smooth(0.02, 0.175, q), rgb("#dcd6cd")), "metal", { end: S.tip[0] - 0.055, seg });
    if (!o.tail) F.weld("dull", [S.can[1] - 0.001, y, S.tip[2]], BACK, 0.054, heat(0.5, WELD));
  },
};
const BUILD = { ...HEADERS, ...MIDS, ...MUFFLERS };
export const PIPE_IDS = Object.freeze(Object.keys(BUILD));
/* A part, whole, where it bolts up on the car. */
export function buildPipe(id, carId = "citycar") { const F = new Forge(), S = SHEETS[carId]; if (!S || !BUILD[id]) return null; BUILD[id](F, S); const g = F.pour(); g.userData.triangles = F.triangles; g.userData.pipe = id; return g; }

/* WHERE THE HANDS GO. A joint's fasteners on the car: { at, dir (the way the head faces), kind }. */
export function fastenersOf(carId = "citycar") {
  const S = SHEETS[carId], out = {};
  const pair = (joint, p) => { for (const s of [1, -1]) { const m = facing(p, BACK, S.spin), q = v3((s * S.span) / 2, 0, S.flange + 0.0005).applyMatrix4(m); out[`${joint}:${s > 0 ? 0 : 1}`] = { at: q, dir: v3(...BACK), kind: "bolt" }; } };
  S.ports.forEach((x, i) => { out[`head:${i}`] = { at: v3(x - S.nutDX, S.nutY, S.headZ + 0.011), dir: v3(0, 0, 1), kind: "nut" }; });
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
  const S = SHEETS[carId]; if (!S || id === "muffler-stock" || !MUFFLERS[id]) return null;
  const F = new Forge(); MUFFLERS[id](F, S, { tail: true, seg: 14 }); cutout(F, S, id, true); const g = F.pour({ cast: false }); g.userData.triangles = F.triangles; return g;
}
/* The bumper's cut-out round the tips, dark, with its lip. On the road (`tail`) it stands over the model's own small tip. */
export function cutout(F, S, id, tail = false) { const w = id === "muffler-twin" ? 0.1 : id === "muffler-can" ? 0.075 : 0.062, h = id === "muffler-can" ? 0.072 : 0.058; F.add("soot", new THREE.ShapeGeometry(ovalShape(w, h), 20), facing([tail ? -2.1015 : -2.0765, S.tip[1], S.tip[2]], BACK), rgb("#050505")); F.plate("coat", ovalShape(w + 0.006, h + 0.006, 0.007), tail ? 0.026 : 0.005, [tail ? -2.0895 : -2.077, S.tip[1], S.tip[2]], BACK, rgb("#1b1c1e")); }
void endOf;
