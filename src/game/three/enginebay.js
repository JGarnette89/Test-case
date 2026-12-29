/* =====================================================================
   UNDER THE HOOD (Jay, 22 December 2026: "something to show where the turbo gets attached would be nice"; 29 December: "Start on the engines"): each car's own engine in its own bay, seen from above with the lid up, built in code as the
   exhaust under it is (exhaustparts.js, underbody.js). Drawn only in the garage (menu/room.js), never on the road.
   ONE ENGINE A CAR, the same everywhere: its type, its place and what feeds it are chassis.js's, the joints and the header sheets.js's and headers.js's (the header drawn here is the one bolted up on the lift, turbo and all), and whether it
   breathes through a turbo or a blower is sound.js's airOf, so what is seen is what is heard. The engines modeled in Blender on 22 December (tools/blender/hero_engines.py) gave the types their sizes.
   DRESS: what tells one car's engine from another's of its type: its covers, its intake, its colors. After the kind of engine the car it is drawn from has, with no maker's name, badge or part copied (CAR-DESIGN.md) [invented, for Jay].
   Frames: the engine's own (sheets.js E: x from the bell housing to the pulleys, y up from the crank, z toward a one-bank engine's exhaust) and the car's (x forward, y up from the road, z right). Meters.
   ===================================================================== */
import * as THREE from "three";
import { Forge, bend, v3, rgb, mix, smooth, fbm, noise, ovalShape } from "./forge.js";
import { PAIR } from "../chassis.js";
import { sheetOf } from "./sheets.js";
import { headerInto } from "./exhaustparts.js";
import { portsOf, turboPlace } from "./headers.js";

const C_ = (h) => rgb(h), ALU = C_("#a7abad"), ALU2 = C_("#8a8f92"), IRON = C_("#3d3f42"), BLACK = C_("#17181a"), CHAR = C_("#26282b"), CHROME = C_("#e8eaeb"), ZINC = C_("#b9b08c"), STEEL = C_("#b4b8ba"), RUB = C_("#131314"), BRASS = C_("#c89b45"), GOLD = C_("#d9a83c"), CARBON = C_("#1c1e21");
const speck = (a, b, k = 46) => (p) => mix(a, b, fbm(p, k)), cast = speck(ALU, ALU2), iron = speck(IRON, C_("#524d48"), 30), dark = speck(BLACK, CHAR, 20);
const crinkle = (c) => { const d = mix(c, C_("#000000"), 0.3); return (p) => mix(d, c, noise(p.x * 420, p.y * 420, p.z * 420)); };
const weave = (p) => mix(C_("#101113"), C_("#3a3d42"), (Math.floor(p.x * 90) + Math.floor((p.z + p.y) * 90)) & 1 ? 0.75 : 0.1);
const by = (f) => (f.isColor ? f : (s, v, p) => f(p));

/* covers: how the cam covers are made ("stamped" steel, "finned" cast, "twin" two humps with the plugs between, "wide" one flat one); in: the intake; wire: plug leads, or null for coils on the plugs */
const DRESS = {
  hatch:       { covers: "stamped", c: "#8f9496", fin: "dull", in: "efi", block: "#2b2d30", wire: "#1a1a1b" },
  fastback:    { covers: "stamped", c: "#1c1d20", fin: "paint", in: "spider", ic: "#1f2124", block: "#26282b", wire: "#1a1a1b" },
  stingray:    { covers: "finned", c: "#b9bdbf", fin: "dull", in: "carb", block: "#d9541e", wire: "#1a1a1b", clean: "paper" },
  wingedhatch: { covers: "stamped", c: "#e6e8e9", fin: "metal", in: "carb", block: "#d9541e", wire: "#d05a1c", clean: "red" },
  cobra:       { covers: "finned", c: "#c6cacc", fin: "metal", in: "dual", block: "#1f2023", wire: "#1d4fa8" },
  hellcat:     { covers: "wide", c: "#141517", fin: "paint", in: "composite", block: "#d2561f", wire: null },
  gt:          { covers: "wide", c: "#b3201b", fin: "paint", in: "cross", ic: "#b3201b", block: "#7d8285", wire: "#1a1a1b" },
  longtail:    { covers: "twin", c: "#1f4fa0", fin: "paint", in: "composite", block: "#8c9194", wire: null },
  wagon:       { covers: "wide", c: "#1b1c1f", fin: "paint", in: "swan", block: "#34363a", wire: "#1a1a1b" },
  estate:      { covers: "twin", c: "#a9adb0", fin: "dull", in: "itb", box: "#17181a", block: "#34363a", wire: "#1a1a1b" },
  quattro:     { covers: "finned", c: "#a2a7aa", fin: "dull", in: "runners", block: "#34363a", wire: "#1a1a1b" },
  bigbrake:    { covers: "twin", c: "#bfc3c5", fin: "dull", in: "swan", block: "#34363a", wire: "#1a1a1b" },
  midengine:   { covers: "wide", c: "#1b1c1f", fin: "paint", in: "fan", shroud: "#b8241d", block: "#9a9ea0", wire: "#1a1a1b" },
  countach:    { covers: "twin", c: "#17181a", fin: "paint", in: "webers", block: "#8c9194", wire: "#1a1a1b" },
  airbrake:    { covers: "twin", c: "#b01d18", fin: "paint", in: "plenums", ic: "#b01d18", block: "#8c9194", wire: "#1a1a1b" },
  mclarenf1:   { covers: "twin", c: "#1a1b1e", fin: "paint", in: "airbox", block: "#8c9194", wire: null, foil: true },
  citycar:     { covers: "twin", c: "#1b1c1f", fin: "paint", stripe: "#2e6fc4", in: "runners", block: "#34363a", wire: "#1c4f9c" },
  miata:       { covers: "twin", c: "#aeb2b4", fin: "dull", in: "runners", block: "#34363a", wire: "#1a1a1b" },
  sportsedan:  { covers: "twin", c: "#b3241c", fin: "paint", in: "runners", block: "#34363a", wire: "#1a1a1b" },
  widebody:    { covers: "wide", c: "#9a9ea0", fin: "dull", in: "boxer", ic: "#b3241c", block: "#8c9194", wire: "#1a1a1b" },
  rx7:         { covers: null, in: "chamber", block: "#8c9194", wire: "#b3241c" },
  roadster:    { covers: "twin", c: "#a81d18", fin: "paint", in: "itb", box: "#b4b8ba", block: "#34363a", wire: null },
  supra:       { covers: "twin", c: "#1a1b1e", fin: "paint", in: "runners", block: "#34363a", wire: null },
  aero:        { covers: "twin", c: "#8f1f1c", fin: "paint", in: "spider", block: "#8c9194", wire: "#1a1a1b" },
};
export const DRESSED = Object.freeze(Object.keys(DRESS));

/* ---------------------------------------------------------------- shapes */
/* an outline of [z, y] points pulled along x from x0 to x1 */
function ext(F, m, pts, x0, x1, col, bevel = 0) { const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y))); s.closePath(); return F.plate(m, s, x1 - x0, [(x0 + x1) / 2, 0, 0], [1, 0, 0], col, { bevel }); }
const pipe = (F, m, pts, r, col, seg = 12, R = 0.05, caps = false) => F.tube(m, bend(pts.map((p) => (p.isVector3 ? p.toArray() : p)), R, 0.24), r, by(col), { seg, caps });
const can = (F, m, at, dir, r, h, col, seg = 18, lip = 0.004) => F.turn(m, [[[0, 0], [0, r - lip]], [[0, r - lip], [lip, r]], [[lip, r], [h - lip, r]], [[h - lip, r], [h, r - lip]], [[h, r - lip], [h, 0]]], at, dir, by(col), { seg });
const ring = (F, m, at, dir, r, w, t, col, seg = 20) => F.turn(m, [[[-w / 2, r], [-w / 2, r + t]], [[-w / 2, r + t], [w / 2, r + t]], [[w / 2, r + t], [w / 2, r]]], at, dir, by(col), { seg });
const bolt = (F, at, dir, r = 0.0062, h = 0.006, col = ZINC) => F.turn("dull", [[[0, r], [h, r]], [[h, r], [h, 0]]], at, dir, col, { seg: 6 });
const clamp = (F, at, dir, r) => { ring(F, "metal", at, dir, r, 0.009, 0.0025, STEEL, 16); };
/* a hose or a charge pipe: metal with a rubber joint and two clamps at each end that is asked for */
function charge(F, pts, r, col, m = "metal", ends = [1, 1], R = 0.06) {
  const path = bend(pts.map((p) => (p.isVector3 ? p.toArray() : p)), R, 0.2); F.tube(m, path, r, by(col), { seg: 16 });
  const n = path.length - 1; [[path[0], path[1], ends[0]], [path[n], path[n - 1], ends[1]]].forEach(([a, b, on]) => { if (!on) return; const d = b.clone().sub(a).normalize(); F.turn("rubber", [[[-0.02, r + 0.003], [0.035, r + 0.003]]], a.toArray(), d.toArray(), RUB, { seg: 16 }); for (const k of [-0.012, 0.026]) clamp(F, a.clone().addScaledVector(d, k).toArray(), d.toArray(), r + 0.003); });
}
/* a cone filter, its pleats and its cap; `dir` the way it points away from the engine */
function cone(F, at, dir, r = 0.06, L = 0.13) {
  F.turn("rubber", [[[-0.02, r * 0.72], [0, r * 0.72]], [[0, r * 0.72], [0.004, r * 1.06], [0.016, r * 1.06]]], at, dir, RUB, { seg: 22 });
  F.turn("rubber", [[[0.016, r], [L - 0.014, r * 0.74]]], at, dir, (s, v, p) => (Math.round(v * 80) & 1 ? C_("#7d1512") : C_("#c8322a")), { seg: 80, wrap: (s, q, th) => q * (1 + 0.035 * Math.sin(th * 40)) });
  F.turn("polish", [[[L - 0.016, r * 0.76], [L, r * 0.76]], [[L, r * 0.76], [L + 0.004, r * 0.66], [L + 0.004, 0]]], at, dir, CHROME, { seg: 24 });
}
/* an intercooler: end tanks and thin fins, [sx, sy, sz] with its tanks at ±z, tilted by `rot` */
function cooler(F, at, [sx, sy, sz], rot = [0, 0, 0], tank = ALU, tankFin = "dull") {
  const G = new Forge(), n = Math.round(sz / 0.0125), flat = sy < sx;
  G.box("dull", [0, 0, 0], [sx * 0.97, sy * 0.92, sz], C_("#4e5356")); for (let i = 0; i <= n; i++) G.box("metal", [0, 0, -sz / 2 + (i * sz) / n], flat ? [sx, sy * 0.96, 0.003] : [sx, sy * 0.98, 0.003], C_("#c3c8ca"));
  for (let k = 0; k < 3; k++) flat ? G.box("metal", [-sx / 2 + (k * sx) / 2, sy / 2, 0], [0.012, 0.006, sz], C_("#d5d9da")) : G.box("metal", [0, -sy / 2 + (k * sy) / 2, 0], [sx + 0.004, 0.01, sz], C_("#d5d9da"));
  for (const s of [-1, 1]) G.box(tankFin, [0, 0, s * (sz / 2 + 0.026)], [sx * 0.96, sy * 0.98, 0.055], by2(tank), null, 0.012);
  F.join(G, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at));
}
const by2 = (c) => (c.isColor ? c : (p) => c(p));

/* ---------------------------------------------------------------- a bank: its head and its covers, in its own frame (y out along the cylinders, z toward the exhaust), as every bank of every engine has it */
function bank(F, M, D, { y0, z0 = 0, w, x0 = 0, L, flip = false, race }) {
  const xa = x0 + 0.008, xb = x0 + L - 0.008, m = (xa + xb) / 2, at = (i) => (L - (M.n - 1) * M.pitch) / 2 + x0 + i * M.pitch, col = D.fin === "paint" ? crinkle(C_(D.c)) : speck(C_(D.c), mix(C_(D.c), C_("#5c6063"), 0.35)), fin = D.fin, top = race && D.fin === "paint" ? weave : null, edge = [];
  /* the gasket face all round, and its bolts */
  F.box("dull", [m, y0 + 0.004, z0], [xb - xa + 0.006, 0.01, w * 2 + 0.014], cast, null, 0.002);
  const n = M.n + 1; for (let i = 0; i < n; i++) for (const s of [-1, 1]) edge.push([xa + 0.012 + (i * (xb - xa - 0.024)) / (n - 1), s]);
  if (D.covers === "stamped") {
    ext(F, fin, [[z0 - w, y0 + 0.008], [z0 - w, y0 + 0.018], [z0 - w * 0.86, y0 + 0.022], [z0 - w * 0.78, y0 + 0.056], [z0 - w * 0.5, y0 + 0.064], [z0 + w * 0.5, y0 + 0.064], [z0 + w * 0.78, y0 + 0.056], [z0 + w * 0.86, y0 + 0.022], [z0 + w, y0 + 0.018], [z0 + w, y0 + 0.008]], xa, xb, col, 0.004);
    ext(F, fin, [[z0 - w * 0.4, y0 + 0.062], [z0 - w * 0.34, y0 + 0.068], [z0 + w * 0.34, y0 + 0.068], [z0 + w * 0.4, y0 + 0.062]], xa + 0.05, xb - 0.05, col, 0.002);
    for (const [x, s] of edge) bolt(F, [x, y0 + 0.018, z0 + s * w * 0.93], [0, 1, 0], 0.006, 0.006, STEEL);
  } else if (D.covers === "finned") {
    ext(F, fin, [[z0 - w, y0 + 0.008], [z0 - w * 0.94, y0 + 0.045], [z0 - w * 0.8, y0 + 0.055], [z0 + w * 0.8, y0 + 0.055], [z0 + w * 0.94, y0 + 0.045], [z0 + w, y0 + 0.008]], xa, xb, col, 0.003);
    const k = 9; for (let i = 0; i < k; i++) F.box("metal", [m, y0 + 0.0605, z0 + (-0.72 + (1.44 * i) / (k - 1)) * w], [xb - xa - 0.036, 0.012, 0.0042], C_("#dfe2e3"));
    for (const [x, s] of edge) bolt(F, [x, y0 + 0.03, z0 + s * w * 0.99], [0, 0.6, s], 0.006, 0.007, STEEL);
  } else if (D.covers === "twin") {
    const hump = (s) => ext(F, fin, [[z0 + s * w, y0 + 0.008], [z0 + s * w, y0 + 0.032], [z0 + s * w * 0.9, y0 + 0.054], [z0 + s * w * 0.68, y0 + 0.066], [z0 + s * w * 0.42, y0 + 0.062], [z0 + s * w * 0.27, y0 + 0.046], [z0 + s * w * 0.24, y0 + 0.008]], xa, xb, col, 0.004);
    hump(1); hump(-1); ext(F, top ? "paint" : fin, [[z0 - w * 0.27, y0 + 0.008], [z0 - w * 0.27, y0 + 0.04], [z0 + w * 0.27, y0 + 0.04], [z0 + w * 0.27, y0 + 0.008]], xa + 0.01, xb - 0.004, top ?? (D.stripe ? C_(D.stripe) : crinkle(mix(C_(D.c), BLACK, 0.55))), 0.002);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) F.box(fin === "paint" ? "metal" : fin, [m, y0 + 0.0655 - Math.abs(i - 1) * 0.0018, z0 + s * w * (0.6 + 0.09 * (i - 1))], [xb - xa - 0.07, 0.003, 0.003], C_("#d9dcdd"));
    for (const [x, s] of edge) { bolt(F, [x, y0 + 0.028, z0 + s * w * 1.0], [0, 1, 0], 0.0055, 0.008, STEEL); }
  } else if (D.covers === "wide") {
    ext(F, fin, [[z0 - w, y0 + 0.008], [z0 - w, y0 + 0.04], [z0 - w * 0.84, y0 + 0.058], [z0 + w * 0.84, y0 + 0.058], [z0 + w, y0 + 0.04], [z0 + w, y0 + 0.008]], xa, xb, col, 0.004);
    for (let i = 0; i < 5; i++) F.box(fin === "paint" ? "metal" : "dull", [m, y0 + 0.0595, z0 + (i - 2) * w * 0.26], [xb - xa - 0.09, 0.004, 0.004], C_("#cfd3d4"));
    for (const [x, s] of edge) bolt(F, [x, y0 + 0.05, z0 + s * w * 0.9], [0, 0.8, s * 0.6], 0.0055, 0.007, STEEL);
  }
  const lid = y0 + (D.covers === "twin" ? 0.04 : D.covers === "finned" ? 0.055 : D.covers === "stamped" ? 0.066 : 0.058), zc = z0;
  /* on the plugs: coils, or the leads' boots */
  if (!D.wire) for (let i = 0; i < M.n; i++) { F.box("coat", [at(i), lid + 0.01, zc], [0.034, 0.022, 0.03], dark, null, 0.004); F.box("coat", [at(i) + 0.022, lid + 0.014, zc], [0.016, 0.012, 0.018], CHAR, null, 0.002); bolt(F, [at(i) - 0.006, lid + 0.021, zc + 0.008], [0, 1, 0], 0.0045, 0.004); if (i) pipe(F, "rubber", [[at(i - 1) + 0.028, lid + 0.014, zc - 0.012], [at(i - 1) + M.pitch / 2, lid + 0.02, zc - 0.02], [at(i) + 0.02, lid + 0.014, zc - 0.012]], 0.0035, RUB, 6, 0.02); }
  /* the oil filler */
  { const x = flip ? xa + 0.06 : xb - 0.05, z = D.covers === "twin" ? z0 + w * 0.6 : z0, y = D.covers === "twin" ? y0 + 0.062 : lid; F.turn(race ? "metal" : "coat", [[[0, 0.024], [0.012, 0.024]], [[0.012, 0.024], [0.015, 0.021], [0.015, 0]]], [x, y, z], [0, 1, 0], race ? C_("#c23a2c") : BLACK, { seg: 16 }); F.box(race ? "metal" : "coat", [x, y + 0.018, z], [0.036, 0.008, 0.008], race ? C_("#c23a2c") : BLACK); }
  return { plug: (i) => v3(at(i), lid, zc), lid };
}

/* ---------------------------------------------------------------- the engine: block, heads, what turns at its nose. `Q` = { S, M, C, D, L, top (the room over the crank), race } */
function longBlock(F, Q) {
  const { M, D, L, race } = Q, m = L / 2, block = speck(C_(D.block), mix(C_(D.block), C_("#1b1b1b"), 0.35), 26), painted = D.block === "#d9541e" || D.block === "#d2561f" ? "paint" : "dull", ports = [], h = M.lean;
  if (M.kind === "inline") {
    F.box(painted, [m, 0.03, 0], [L, 0.24, 0.22], block, null, 0.012); for (let k = 0; k < M.n; k++) F.box(painted, [0.05 + k * (L - 0.1) / (M.n - 1), 0.04, 0], [0.016, 0.2, 0.236], block);
    F.box("dull", [m, 0.2, 0.02], [L, 0.09, 0.25], cast, null, 0.006); const B = bank(F, M, D, { y0: 0.245, z0: 0.02, w: 0.105, L, race }); Q.plugs = [Array.from({ length: M.n }, (_, i) => B.plug(i))]; Q.coverTop = B.lid + 0.03;
    F.box("dull", [L + 0.012, 0.14, 0.02], [0.026, 0.3, 0.2], cast, null, 0.008);
    for (const z of D.covers === "twin" ? [-0.04, 0.08] : [0.02]) can(F, "coat", [L + 0.018, 0.235, z], [1, 0, 0], D.covers === "twin" ? 0.056 : 0.07, 0.02, speck(BLACK, CHAR, 60), 24, 0.006);
    for (let i = 0; i < M.n; i++) ports.push(v3((L - (M.n - 1) * M.pitch) / 2 + i * M.pitch, 0.2, -0.105));
  } else if (M.kind === "v") {
    F.box(painted, [m, -0.01, 0], [L, 0.16, 0.27], block, null, 0.014); F.box(painted, [m, 0.16, 0], [L - 0.03, 0.03, 0.2], block); Q.plugs = [];
    const G = new Forge(), wide = D.covers === "twin" || D.covers === "wide", w = h < 0.6 ? 0.07 : wide ? 0.085 : 0.066; G.box(painted, [m, 0.1, 0], [L - 0.01, 0.17, 0.165], block, null, 0.008); G.box("dull", [m, 0.215, 0], [L, 0.085, 0.17], cast, null, 0.006); const B = bank(G, M, D, { y0: 0.257, w, L, race });
    for (const s of [1, -1]) { const X = new THREE.Matrix4().makeBasis(v3(1, 0, 0), v3(0, Math.cos(h), Math.sin(h)), v3(0, -Math.sin(h), Math.cos(h))); if (s < 0) X.premultiply(new THREE.Matrix4().makeScale(1, 1, -1)); F.join(G, X); Q.plugs.push(Array.from({ length: M.n }, (_, i) => B.plug(i).applyMatrix4(X))); }
    for (const s of [1, -1]) for (let i = 0; i < M.n; i++) ports.push(v3((L - (M.n - 1) * M.pitch) / 2 + i * M.pitch, 0.215 * Math.cos(h) + 0.083 * Math.sin(h), s * (0.215 * Math.sin(h) - 0.083 * Math.cos(h))));
    Q.coverTop = 0.33 * Math.cos(h) + w * Math.sin(h);
    /* the timing cover between the banks */
    ext(F, "dull", [[-0.1, -0.1], [-0.13, 0.05], [-0.2 * Math.sin(h) - 0.1, 0.24 * Math.cos(h)], [-0.07, 0.24], [0.07, 0.24], [0.2 * Math.sin(h) + 0.1, 0.24 * Math.cos(h)], [0.13, 0.05], [0.1, -0.1]], L, L + 0.026, cast, 0.005);
  } else if (M.kind === "flat") {
    F.box("dull", [m, 0, 0], [L, 0.23, 0.24], cast, null, 0.016); F.box("dull", [m, 0.02, 0], [L + 0.004, 0.2, 0.02], cast); Q.plugs = [];
    const G = new Forge(); for (let k = 0; k < M.n; k++) { const x = (L - (M.n - 1) * M.pitch) / 2 - 0.01 + k * M.pitch; G.turn("dull", [[[0.115, 0.046], [0.21, 0.046]]], [x, 0, 0], [0, 1, 0], by(cast), { seg: 18 }); for (let i = 0; i < 7; i++) can(G, "dull", [x, 0.122 + i * 0.012, 0], [0, 1, 0], 0.057, 0.004, cast, 18, 0.0005); }
    G.box("dull", [m, 0.245, 0], [L - 0.01, 0.08, 0.15], cast, null, 0.01); const B = bank(G, M, D, { y0: 0.285, w: 0.066, L, race });
    for (const s of [1, -1]) { const X = new THREE.Matrix4().makeBasis(v3(1, 0, 0), v3(0, 0, 1), v3(0, -1, 0)); if (s < 0) X.premultiply(new THREE.Matrix4().makeScale(1, 1, -1)); F.join(G, X); Q.plugs.push(Array.from({ length: M.n }, (_, i) => v3((L - (M.n - 1) * M.pitch) / 2 - 0.01 + i * M.pitch, 0.06, s * 0.31))); for (let i = 0; i < M.n; i++) ports.push(v3((L - (M.n - 1) * M.pitch) / 2 - 0.01 + i * M.pitch, 0.08, s * 0.24)); }
    void B; Q.coverTop = 0.12;
  } else {
    const lobe = (r) => { const s = new THREE.Shape(); for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 2, q = r * (1 - 0.09 * Math.cos(2 * a)), x = q * Math.cos(a), y = q * 1.12 * Math.sin(a); k ? s.lineTo(x, y) : s.moveTo(x, y); } return s; };
    for (const [x, t, f] of [[0.045, 0.06, 0], [0.115, 0.08, 1], [0.18, 0.05, 0], [0.245, 0.08, 1], [0.315, 0.06, 0]]) F.plate(f ? "dull" : "rust", lobe(f ? 0.146 : 0.153), t, [x, 0.02, 0], [1, 0, 0], f ? cast : iron, { bevel: 0.003 });
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, q = 0.13 * (1 - 0.09 * Math.cos(2 * a)); bolt(F, [L - 0.014, 0.02 + q * 1.1 * Math.sin(a), q * Math.cos(a)], [1, 0, 0], 0.007, 0.008); }
    can(F, "dull", [L - 0.01, 0.0, 0], [1, 0, 0], 0.11, 0.05, cast, 26, 0.01); can(F, "coat", [0.08, 0.17, 0.06], [0, 1, 0], 0.028, 0.09, C_("#1f4f8f"), 18); ring(F, "coat", [0.08, 0.225, 0.06], [0, 1, 0], 0.028, 0.03, 0.0008, C_("#e9e4d6"), 18);
    Q.plugs = [[v3(0.115, 0.03, 0.155), v3(0.245, 0.03, 0.155)]]; for (const x of [0.115, 0.245]) ports.push(v3(x, 0.08, -0.13)); Q.coverTop = 0.2;
    pipe(F, "dull", [[L - 0.03, 0.17, 0.03], [L - 0.03, 0.27, 0.04]], 0.018, cast, 14); can(F, "coat", [L - 0.03, 0.27, 0.04], [0, 1, 0], 0.026, 0.016, BLACK, 16);
  }
  Q.ports = ports;
  /* the bell housing behind it */
  if (Q.C.sits !== "across") F.turn("dull", [[[0, 0.15], [0.012, 0.155]], [[0.012, 0.155], [0.05, 0.15], [0.17, 0.1]]], [0, 0, 0], [-1, 0, 0], by(cast), { seg: 26, oval: [0.9, 0.9] });
}
/* the pulleys and the belt round them, the alternator, the pump */
function nose(F, Q) {
  const { M, L } = Q, x = L + (M.kind === "flat" || M.kind === "rotary" ? 0.012 : 0.034), y = M.kind === "inline" ? 0.13 : M.kind === "v" ? 0.13 : 0.12, side = M.kind === "inline" ? -1 : 1, P = [[0, 0, 0.074], [0, y, 0.05], [side * 0.19, M.kind === "flat" ? 0.13 : 0.1, 0.032], [-side * 0.17, 0.02, 0.05]];
  for (const [z, yy, r] of P) { F.turn("dull", [[[0, 0], [0, r]], [[0, r], [0.005, r + 0.002]], [[0.005, r + 0.002], [0.009, r - 0.004], [0.013, r + 0.002]], [[0.013, r + 0.002], [0.017, r - 0.004], [0.021, r + 0.002]], [[0.021, r + 0.002], [0.024, r * 0.8]], [[0.024, r * 0.8], [0.016, r * 0.6], [0.016, 0]]], [x, yy, z], [1, 0, 0], by(speck(C_("#5d6265"), C_("#3c4043"))), { seg: 24 }); bolt(F, [x + 0.016, yy, z], [1, 0, 0], 0.012, 0.01, STEEL); }
  /* the alternator */
  { const [z, yy] = P[2], a = [x - 0.012, yy, z]; can(F, "dull", a, [-1, 0, 0], 0.062, 0.11, cast, 22, 0.012); for (let k = 0; k < 12; k++) { const t = (k / 12) * Math.PI * 2; F.box("soot", [x - 0.036, yy + 0.0575 * Math.sin(t), z + 0.0575 * Math.cos(t)], [0.024, 0.0125, 0.008], C_("#0b0b0c"), [-t, 0, 0]); } }
  /* one belt, over them all */
  const ord = [P[0], P[2], P[1], P[3]].map(([z, yy, r]) => [z, yy, r]), hull = belt(ord, x + 0.012); F.tube("rubber", hull, 0.0055, RUB, { seg: 6 });
}
function belt(P, x) {   // the outline round the pulleys: the outermost points of all their circles, in order
  const pts = P.flatMap(([z, y, r]) => Array.from({ length: 28 }, (_, k) => [z + (r + 0.004) * Math.cos((k / 28) * 6.2832), y + (r + 0.004) * Math.sin((k / 28) * 6.2832)])).sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const H = [...half(pts), ...half([...pts].reverse())]; return bend([...H, H[0]].map(([z, y]) => [x, y, z]), 0.004);
}
/* the distributor and its leads, or nothing where the coils sit on the plugs */
function leads(F, Q) {
  const { D, M, L } = Q; if (!D.wire) return; const col = C_(Q.race ? "#c2281e" : D.wire), v = M.kind === "v", at = M.kind === "inline" ? v3(L * 0.86, 0.3, -0.14) : v ? v3(0.0, Math.min(0.29, Q.top - 0.06), 0) : M.kind === "flat" ? v3(L * 0.2, 0.17, 0.1) : v3(-0.02, 0.2, 0.05);
  if (v || M.kind === "flat") { can(F, "coat", at.clone().add(v3(0, -0.05, 0)).toArray(), [0, 1, 0], 0.034, 0.045, dark, 18); can(F, "coat", at.toArray(), [0, 1, 0], 0.03, 0.022, C_("#8e2a1c"), 18); } else { F.box("coat", at.toArray(), [0.09, 0.05, 0.04], dark, null, 0.006); }
  Q.plugs.forEach((b, s) => b.forEach((p, i) => { const a = at.clone().add(v3(((i + 0.5) / b.length - 0.5) * 0.04, 0.024, (s ? -1 : 1) * 0.012)), side = Math.sign(p.z) || 1;
    if (v) { const over = p.clone().add(v3(0, 0.026 + 0.006 * i, 0)), end = p.clone().add(v3(0, -0.07, side * 0.085)); if (D.covers === "twin") pipe(F, "rubber", [a, a.clone().add(v3(0.01, 0.03, side * 0.03)), v3(0.02 + i * 0.012, over.y + 0.015, p.z * 0.92), v3(p.x - 0.015, p.y + 0.024, p.z), p], 0.0042, col, 6, 0.03); else { pipe(F, "rubber", [a, a.clone().add(v3(0.01, 0.03, side * 0.03)), v3(0.03 + i * 0.014, over.y + 0.012, p.z * 0.9), v3(p.x, over.y - 0.03, p.z + side * 0.055), end], 0.0042, col, 6, 0.03); } }
    else if (M.kind === "flat") pipe(F, "rubber", [a, v3(p.x, 0.19, side * 0.2), v3(p.x, 0.12, side * 0.27), v3(p.x, 0.05, side * 0.29)], 0.0042, col, 6, 0.03);
    else if (M.kind === "rotary") for (const k of [0, 1]) pipe(F, "rubber", [v3(-0.02 + k * 0.02, 0.21, 0.05 + s * 0.02), v3(p.x - 0.04, 0.24 - k * 0.02, 0.12), v3(p.x, 0.06 - k * 0.06, 0.2), v3(p.x, 0.05 - k * 0.06, 0.15)], 0.0042, col, 6, 0.03);
    else { pipe(F, "rubber", [a, v3(L * 0.8 - i * 0.02, p.y + 0.035 + i * 0.004, -0.08), v3(p.x + 0.03, p.y + 0.028, p.z - 0.012), p.clone().add(v3(0, 0.022, 0)), p], 0.0042, col, 6, 0.025); can(F, "rubber", p.toArray(), [0, 1, 0], 0.011, 0.016, col, 10, 0.002); }
  }));
}

/* ---------------------------------------------------------------- the intakes. Each leaves Q.mouth { at, dir }: where its air comes in, and Q.seat: the place a supercharger bolts to */
const throttle = (F, Q, at, dir, r = 0.036) => { const d = v3(...dir).normalize(), a = v3(...at); F.turn("dull", [[[-0.004, r + 0.016], [0.006, r + 0.016]], [[0.006, r + 0.016], [0.008, r + 0.005], [0.05, r + 0.005]]], a.toArray(), d.toArray(), by(cast), { seg: 20 }); Q.mouth = { at: a.addScaledVector(d, 0.05), dir: d, r }; };
const rail = (F, x0, x1, y, z, race) => { F.box(race ? "metal" : "dull", [(x0 + x1) / 2, y, z], [x1 - x0, 0.018, 0.018], race ? C_("#b22a20") : cast, null, 0.004); for (const x of [x0, x1]) can(F, "metal", [x, y, z], [x === x0 ? -1 : 1, 0, 0], 0.009, 0.02, race ? C_("#2454a8") : ZINC, 8, 0.002); };
const spout = (F, at, r, h, col = CHROME) => F.turn("polish", [[[0, r], [h * 0.6, r * 1.02], [h * 0.86, r * 1.14], [h, r * 1.36]], [[h, r * 1.36], [h * 0.97, r * 1.38], [h * 0.8, r * 1.1]], [[h * 0.98, r * 1.3], [h * 0.8, r * 0.98], [h * 0.3, r * 0.92]]], at, [0, 1, 0], col, { seg: 18 });
const cleaner = (F, at, r, h, el, oval = null) => {   // a round one, or an oval: pan, element, lid, wing nut
  const O = oval ? { oval: [1, oval], seg: 40 } : { seg: 40 }, up = [0, 1, 0], pleat = { seg: 90, ...(oval ? { oval: [1, oval] } : {}), wrap: (s, q, th) => q * (1 + 0.012 * Math.sin(th * 45)) };
  F.turn("polish", [[[0, 0], [0, r * 0.98]], [[0, r * 0.98], [0.006, r]], [[0.006, r], [0.008, r * 0.94]]], at, up, CHROME, O);
  F.turn("rubber", [[[0.008, r * 0.92], [h - 0.012, r * 0.92]]], at, up, (s, v) => (Math.round(v * 90) & 1 ? el[0] : el[1]), pleat);
  F.turn("polish", [[[h - 0.012, r * 0.94], [h - 0.012, r], [h - 0.006, r]], [[h - 0.006, r], [h, r * 0.96]], [[h, r * 0.96], [h + 0.003, r * 0.7], [h + 0.006, r * 0.34]], [[h + 0.006, r * 0.34], [h + 0.003, r * 0.3], [h + 0.003, 0]]], at, up, CHROME, O);
  const n = v3(...at).add(v3(0, h + 0.003, 0)); can(F, "metal", n.toArray(), up, 0.007, 0.014, STEEL, 8, 0.002); F.box("metal", [n.x, n.y + 0.016, n.z], [0.036, 0.014, 0.005], STEEL, null, 0.002);
};
const ELEMENT = { paper: [C_("#d8cfb4"), C_("#a79c7e")], red: [C_("#c8322a"), C_("#7d1512")] };
const carb = (F, x, y, z = 0) => { F.box("dull", [x, y + 0.008, z], [0.115, 0.016, 0.13], cast, null, 0.003); F.box("metal", [x, y + 0.04, z], [0.085, 0.05, 0.105], speck(C_("#c9b98a"), C_("#a8976a")), null, 0.006); for (const s of [-1, 1]) { F.box("metal", [x + s * 0.058, y + 0.036, z], [0.036, 0.042, 0.095], speck(C_("#cdbd8f"), C_("#ab9a6c")), null, 0.007); for (const q of [-1, 1]) bolt(F, [x + s * 0.076, y + 0.026, z + q * 0.036], [s, 0, 0], 0.005, 0.005); } F.box("dull", [x, y + 0.066, z], [0.09, 0.012, 0.1], C_("#6a6d6e")); };
const manifoldV = (F, Q, y1) => { const { L, ports } = Q; F.box("dull", [L / 2, y1 - 0.024, 0], [L * 0.62, 0.048, 0.13], cast, null, 0.014); for (const p of ports) pipe(F, "dull", [p, v3(p.x * 0.75 + L * 0.125, p.y + 0.02, p.z * 0.7), v3(p.x * 0.55 + L * 0.225, y1 - 0.026, Math.sign(p.z) * 0.035)], 0.021, cast, 10, 0.04); };
const INTAKE = {
  carb(F, Q) { const { L, D, top, up } = Q, y = Math.min(0.29, top - 0.13); manifoldV(F, Q, y); carb(F, L / 2, y); Q.seat = v3(L / 2, y, 0); const h = Math.min(up ? 0.07 : 0.055, top - y - 0.07); cleaner(F, [L / 2, top - h - 0.012, 0], Math.min(0.185, L * 0.34), h, ELEMENT[up ? "red" : D.clean]); },
  dual(F, Q) { const { L, top, up } = Q, y = Math.min(0.29, top - 0.12); manifoldV(F, Q, y); for (const s of [-1, 1]) carb(F, L / 2 + s * 0.1, y); Q.seat = v3(L / 2, y, 0); cleaner(F, [L / 2, top - 0.062, 0], 0.115, up ? 0.055 : 0.045, ELEMENT[up ? "red" : "paper"], 2.05); },
  efi(F, Q) {   // the upper plenum stands to one side on long runners that come over and down into the valley
    const { L, ports, top } = Q, y = Math.min(0.42, top - 0.055), px = L / 2 - 0.01; F.box("dull", [L / 2, 0.245, 0], [L * 0.76, 0.05, 0.17], cast, null, 0.012);
    for (const p of ports) pipe(F, "dull", [p, v3(p.x, 0.235, p.z * 0.6)], 0.02, cast, 10); Q.seat = v3(L / 2, 0.27, 0);
    F.box("dull", [px, y, 0.105], [L * 0.62, 0.085, 0.12], cast, null, 0.02); F.box("coat", [px, y + 0.043, 0.105], [L * 0.44, 0.004, 0.07], dark, null, 0.0015); for (const i of [-1, 1]) for (const k of [-1, 1]) bolt(F, [px + i * L * 0.2, y + 0.044, 0.105 + k * 0.027], [0, 1, 0], 0.005, 0.004);
    for (let i = 0; i < 6; i++) { const x = px - L * 0.25 + (i * L * 0.5) / 5; pipe(F, "dull", [[x, y, 0.06], [x, y + 0.012, -0.02], [x, y - 0.02, -0.095], [x, 0.3, -0.085], [x, 0.255, -0.05]], 0.0195, cast, 12, 0.06); }
    throttle(F, Q, [px + L * 0.31, y, 0.105], [1, 0, 0]); rail(F, L * 0.16, L * 0.84, 0.285, 0.075, Q.up > 2); },
  spider(F, Q) {   // a ribbed box down the middle, a runner to each cylinder
    const { L, ports, top, D } = Q, y = Math.min(0.375, top - 0.07), c = D.ic ? crinkle(C_(D.ic)) : cast, m = D.ic ? "paint" : "dull"; F.box("dull", [L / 2, 0.225, 0], [L * 0.76, 0.04, 0.14], cast, null, 0.01); Q.seat = v3(L / 2, 0.25, 0);
    F.box(m, [L / 2, y, 0], [L * 0.8, 0.095, 0.15], c, null, 0.022); for (let i = 0; i < 7; i++) F.box(D.ic ? "metal" : m, [L * 0.18 + (i * L * 0.64) / 6, y + 0.049, 0], [0.006, 0.006, 0.11], D.ic ? C_("#cfd3d4") : cast);
    for (const p of ports) pipe(F, "dull", [v3(p.x, y - 0.005, Math.sign(p.z) * 0.06), v3(p.x, y - 0.005, Math.sign(p.z) * 0.13), v3(p.x, y - 0.07, Math.sign(p.z) * 0.145), v3(p.x, p.y + 0.03, p.z + Math.sign(p.z) * 0.01), p], 0.021, cast, 12, 0.045);
    throttle(F, Q, [L * 0.9, y, 0], [1, 0, 0], 0.038); for (const s of [1, -1]) rail(F, L * 0.12, L * 0.88, 0.27, s * 0.1, Q.up > 2); },
  cross(F, Q) {   // a long plenum over each bank, its runners crossing to the other
    const { L, ports, top, D } = Q, y = Math.min(0.35, top - 0.055), c = crinkle(C_(D.ic)), z = 0.235; Q.seat = v3(L / 2, 0.24, 0); F.box("dull", [L / 2, 0.205, 0], [L * 0.84, 0.03, 0.14], cast, null, 0.008);
    for (const s of [1, -1]) { ext(F, "paint", [[s * (z - 0.055), y - 0.035], [s * (z - 0.06), y + 0.025], [s * (z - 0.03), y + 0.048], [s * (z + 0.035), y + 0.044], [s * (z + 0.06), y + 0.012], [s * (z + 0.05), y - 0.035]], 0.04, L + 0.005, c, 0.006); for (let i = 0; i < 4; i++) F.box("metal", [L / 2, y + 0.05, s * (z - 0.022 + i * 0.017)], [L * 0.72, 0.0035, 0.0035], C_("#dcdfe0")); throttle(F, Q, [L + 0.006, y + 0.003, s * z], [1, 0, 0], 0.032); }
    for (const p of ports) { const s = Math.sign(p.z); pipe(F, "paint", [v3(p.x + s * 0.012, y + 0.004, -s * (z - 0.05)), v3(p.x + s * 0.01, y - 0.004 + 0.016, -s * 0.09), v3(p.x, y - 0.035, s * 0.04), v3(p.x, p.y + 0.02, p.z - s * 0.005), p], 0.019, c, 12, 0.06); }
    Q.mouth = { ...Q.mouth, two: z }; },
  composite(F, Q) {   // a molded one: a barrel each cylinder under a flat lid
    const { L, ports, top } = Q, y = Math.min(0.345, top - 0.08), n = ports.length / 2; Q.seat = v3(L / 2, 0.24, 0); F.box("coat", [L / 2, 0.225, 0], [L * 0.86, 0.06, 0.16], dark, null, 0.014);
    for (let i = 0; i < n; i++) { const x = ports[i].x; F.turn("coat", [[[-0.036, 0.1], [-0.03, 0.112]], [[-0.03, 0.112], [0.03, 0.112]], [[0.03, 0.112], [0.036, 0.1]]], [x, y - 0.045, 0], [1, 0, 0], by(speck(C_("#1b1c1f"), C_("#2b2d31"), 60)), { seg: 26, oval: [1.2, 0.92] }); for (const s of [1, -1]) pipe(F, "coat", [ports[i + (s < 0 ? n : 0)], v3(x, ports[i].y + 0.045, s * 0.12), v3(x, y - 0.07, s * 0.1)], 0.024, dark, 12, 0.03); }
    ext(F, "paint", [[-0.055, y + 0.03], [-0.045, y + 0.066], [0.045, y + 0.066], [0.055, y + 0.03]], L * 0.12, L * 0.9, Q.paint, 0.006); F.box("metal", [L * 0.51, y + 0.0675, 0], [L * 0.6, 0.003, 0.05], C_("#c9cdcf"), null, 0.001);
    throttle(F, Q, [L * 0.94, y - 0.03, 0], [1, 0, 0], 0.044); for (const s of [1, -1]) rail(F, L * 0.1, L * 0.9, 0.255, s * 0.13, Q.up > 2); },
  webers(F, Q) {   // six twin-choke carburetors down the middle, under two long air boxes; tuned, their trumpets stand open
    const { L, ports, top, up } = Q, y = 0.3, n = ports.length / 2, o = 0.075; Q.seat = v3(L / 2, 0.24, 0); F.box("dull", [L / 2, 0.215, 0], [L * 0.86, 0.03, 0.15], cast, null, 0.008);
    for (const s of [1, -1]) { for (let i = 0; i < n; i++) { const p = ports[i + (s < 0 ? n : 0)]; pipe(F, "dull", [p, v3(p.x, y - 0.03, s * o), v3(p.x, y, s * o)], 0.02, cast, 10, 0.03); if (up) spout(F, [p.x, y + 0.075, s * o], 0.024, Math.min(0.095, top - y - 0.09)); }
      for (let i = 0; i < n; i += 2) { const x = (ports[i].x + ports[i + 1].x) / 2; F.box("metal", [x, y + 0.036, s * o], [0.165, 0.072, 0.085], speck(C_("#c9b98a"), C_("#a3946c")), null, 0.008); can(F, "metal", [x, y + 0.03, s * (o + 0.04)], [0, 0, s], 0.022, 0.014, BRASS, 14, 0.004); }
      if (!up) { ext(F, "coat", [[s * (o - 0.055), y + 0.076], [s * (o - 0.06), y + 0.14], [s * (o - 0.035), y + 0.158], [s * (o + 0.04), y + 0.158], [s * (o + 0.062), y + 0.135], [s * (o + 0.055), y + 0.076]], 0.03, L - 0.02, crinkle(C_("#202226")), 0.006); for (let i = 0; i < 5; i++) { bolt(F, [L * 0.12 + i * L * 0.18, y + 0.158, s * o], [0, 1, 0], 0.011, 0.008, STEEL); } can(F, "coat", [L - 0.02, y + 0.116, s * o], [1, 0, 0], 0.036, 0.05, dark, 16); }
      F.tube("metal", bend([[L * 0.08, y + 0.05, s * (o - 0.05)], [L * 0.92, y + 0.05, s * (o - 0.05)]]), 0.0045, STEEL, { seg: 6 }); }
    Q.mouth = up ? null : { at: v3(L + 0.03, y + 0.116, 0), dir: v3(1, 0, 0), r: 0.036, two: o }; },
  plenums(F, Q) {   // two painted plenums between the banks, each fed from behind
    const { L, ports, top, D } = Q, y = Math.min(0.37, top - 0.12), c = crinkle(C_(D.ic)), n = ports.length / 2; Q.seat = v3(L / 2, 0.24, 0); F.box("dull", [L / 2, 0.205, 0], [L * 0.86, 0.03, 0.14], cast, null, 0.008);
    for (const s of [1, -1]) { F.box("paint", [L / 2, y, s * 0.068], [L * 0.86, 0.085, 0.105], c, null, 0.018); for (let i = 0; i < n; i++) { const p = ports[i + (s < 0 ? n : 0)]; pipe(F, "dull", [p, v3(p.x, p.y + 0.05, p.z), v3(p.x, y - 0.03, s * 0.07)], 0.022, cast, 12, 0.03); F.box("metal", [p.x, y + 0.044, s * 0.068], [0.006, 0.005, 0.075], C_("#d5d8d9")); } rail(F, L * 0.1, L * 0.9, y - 0.05, s * 0.14, Q.up > 2); }
    throttle(F, Q, [0.04, y, 0.068], [-1, 0, 0], 0.03); throttle(F, Q, [0.04, y, -0.068], [-1, 0, 0], 0.03); Q.mouth = { ...Q.mouth, two: 0.068 }; },
  airbox(F, Q) {   // twelve trumpets under a carbon box; tuned, the box comes off
    const { L, ports, top, up } = Q, y = 0.27, n = ports.length / 2, o = 0.07; Q.seat = v3(L / 2, 0.24, 0); F.box("dull", [L / 2, 0.215, 0], [L * 0.86, 0.03, 0.15], cast, null, 0.008);
    for (const s of [1, -1]) { for (let i = 0; i < n; i++) { const p = ports[i + (s < 0 ? n : 0)]; pipe(F, "dull", [p, v3(p.x, y, s * o), v3(p.x, y + 0.04, s * o)], 0.023, cast, 12, 0.03); ring(F, "metal", [p.x, y + 0.045, s * o], [0, 1, 0], 0.024, 0.02, 0.004, STEEL, 16); if (up) spout(F, [p.x, y + 0.05, s * o], 0.025, 0.11, C_("#d9dcde")); } rail(F, L * 0.06, L * 0.94, y + 0.01, s * (o + 0.045), Q.up > 2); }
    if (!up) { ext(F, "paint", [[-0.13, y + 0.06], [-0.135, y + 0.15], [-0.1, y + 0.19], [0.1, y + 0.19], [0.135, y + 0.15], [0.13, y + 0.06]], 0.03, L - 0.01, weave, 0.01); for (const s of [1, -1]) for (let i = 0; i < 5; i++) bolt(F, [L * 0.12 + i * L * 0.18, y + 0.17, s * 0.12], [0, 0.7, s * 0.7], 0.006, 0.005, STEEL); F.turn("paint", [[[0, 0.07], [0.08, 0.06]], [[0.08, 0.06], [0.08, 0.05], [0.0, 0.055]]], [L - 0.01, y + 0.12, 0], [1, 0.25, 0], by(weave), { seg: 24, oval: [1.5, 0.8] }); }
    Q.mouth = null; void top; },
  /* one bank */
  runners(F, Q) {
    const { L, ports, D } = Q, px = -0.27, y = Math.min(0.26, Q.top - 0.07), big = Q.M.n > 4 || Q.S.C.air; Q.seat = v3(L / 2, 0.23, px); F.box("dull", [L / 2, 0.2, -0.115], [L * 0.96, 0.062, 0.014], cast, null, 0.004);
    for (const p of ports) pipe(F, "dull", [p, v3(p.x, 0.2, -0.17), v3(p.x, y - 0.035, px + 0.015)], 0.021, cast, 12, 0.05);
    F.turn("dull", [[[0, 0], [0, 0.036]], [[0, 0.036], [0.016, big ? 0.054 : 0.046]], [[0.016, big ? 0.054 : 0.046], [L * 0.88, big ? 0.058 : 0.046]], [[L * 0.88, big ? 0.058 : 0.046], [L * 0.92, 0.036], [L * 0.92, 0]]], [L * 0.03, y, px], [1, 0, 0], by(cast), { seg: 24, oval: [0.92, 1.05] });
    for (let i = 0; i < Q.M.n - 1; i++) ring(F, "dull", [(ports[i].x + ports[i + 1].x) / 2, y, px], [1, 0, 0], big ? 0.052 : 0.042, 0.007, 0.008, cast, 22);
    throttle(F, Q, [L * 0.95, y, px], [1, 0, 0], big ? 0.04 : 0.033); rail(F, L * 0.08, L * 0.92, 0.255, -0.15, Q.up > 2); void D; },
  swan(F, Q) {   // long runners up from a low plenum and over to the head
    const { L, ports, top } = Q, y = Math.min(0.33, top - 0.075), px = -0.29; Q.seat = v3(L / 2, 0.2, -0.24); F.box("dull", [L / 2, 0.2, -0.115], [L * 0.96, 0.062, 0.014], cast, null, 0.004);
    F.box("dull", [L / 2, 0.13, px], [L * 0.86, 0.09, 0.1], cast, null, 0.022); for (const p of ports) { pipe(F, "dull", [v3(p.x, 0.15, px), v3(p.x, y - 0.01, px + 0.005), v3(p.x, y + 0.014, -0.21), v3(p.x, 0.215, -0.17), p], 0.0225, cast, 14, 0.06); }
    F.box("dull", [L / 2, y - 0.045, px + 0.005], [L * 0.72, 0.02, 0.035], cast, null, 0.006); throttle(F, Q, [L * 0.93, 0.13, px], [1, 0, 0], 0.034); rail(F, L * 0.08, L * 0.92, 0.255, -0.15, Q.up > 2); },
  itb(F, Q) {   // a throttle each, then a plenum over their mouths; tuned with no boost, open trumpets
    const { L, ports, D, up, air } = Q, y = Math.min(0.235, Q.top - 0.09), open = up && !air; Q.seat = v3(L / 2, 0.23, -0.26);
    for (const p of ports) { pipe(F, "dull", [p, v3(p.x, 0.205, -0.15), v3(p.x, y - 0.01, -0.2)], 0.0225, cast, 12, 0.05); F.turn("metal", [[[0, 0.031], [0.032, 0.031]], [[0.032, 0.031], [0.036, 0.026], [0.05, 0.026]]], [p.x, y - 0.012, -0.196], [0, 0.1, -1], C_("#c5c9cb"), { seg: 18 }); if (open) { const G = new Forge(); spout(G, [0, 0, 0], 0.026, 0.09); F.join(G, new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.2).setPosition(p.x, y - 0.007, -0.244)); } }
    F.tube("metal", bend([[ports[0].x - 0.05, y + 0.03, -0.215], [ports[ports.length - 1].x + 0.05, y + 0.03, -0.215]]), 0.005, STEEL, { seg: 8 }); rail(F, L * 0.08, L * 0.92, 0.262, -0.15, Q.up > 2);
    if (open) { Q.mouth = null; return; }
    const c = C_(D.box), lacquer = D.box === "#17181a"; F.turn(lacquer ? "coat" : "dull", [[[0, 0], [0, 0.045]], [[0, 0.045], [0.018, 0.064]], [[0.018, 0.064], [L * 0.93, 0.066]], [[L * 0.93, 0.066], [L * 0.97, 0.046], [L * 0.97, 0]]], [L * 0.01, y + 0.012, -0.302], [1, 0, 0], by(lacquer ? speck(c, CHAR, 60) : speck(c, ALU2)), { seg: 26, oval: [0.88, 1.05] }); for (let i = 0; i < ports.length; i++) ring(F, lacquer ? "coat" : "dull", [ports[i].x, y + 0.012, -0.302], [1, 0, 0], 0.062, 0.007, 0.007, lacquer ? CHAR : cast, 22);
    throttle(F, Q, [L * 0.985, y + 0.012, -0.302], [1, 0, 0], 0.036); },
  /* a flat engine's: up from both heads to the middle */
  boxer(F, Q) {
    const { L, ports, top, D } = Q, y = Math.min(0.27, top - 0.17), c = crinkle(C_(D.ic)); Q.seat = v3(L / 2, 0.2, 0); for (const p of ports) pipe(F, "paint", [p, v3(p.x, 0.15, Math.sign(p.z) * 0.23), v3(p.x * 0.7 + L * 0.15, y, Math.sign(p.z) * 0.14), v3(p.x * 0.6 + L * 0.2, y, 0)], 0.022, c, 12, 0.07);
    F.box("paint", [L / 2, y + 0.005, 0], [L * 0.62, 0.075, 0.17], c, null, 0.02); for (let i = 0; i < 5; i++) F.box("metal", [L / 2, y + 0.0435, -0.05 + i * 0.025], [L * 0.46, 0.0035, 0.004], C_("#d5d8d9")); throttle(F, Q, [L * 0.82, y, 0], [1, 0, 0], 0.036); for (const s of [1, -1]) rail(F, L * 0.12, L * 0.88, 0.17, s * 0.2, Q.up > 2); },
  fan(F, Q) {   // air-cooled: the upright fan in its ring at the back, tin over the cylinders, a throttle for each under the air box
    const { L, ports, top, D, up, air } = Q, red = C_(D.shroud), y = Math.min(0.29, top - 0.16), fx = L + 0.0; Q.seat = v3(L / 2, 0.2, 0);
    ext(F, "paint", [[-0.27, 0.075], [-0.26, 0.105], [-0.13, 0.15], [0.13, 0.15], [0.26, 0.105], [0.27, 0.075], [0.2, 0.06], [-0.2, 0.06]], 0.0, L - 0.015, Q.race ? weave : speck(red, mix(red, BLACK, 0.2)), 0.006);
    F.turn("metal", [[[-0.04, 0.142], [0.045, 0.14]], [[0.045, 0.14], [0.052, 0.134], [0.045, 0.128]], [[0.045, 0.128], [-0.04, 0.128]]], [fx, y, 0], [1, 0, 0], C_("#c9cdcf"), { seg: 36 }); for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2; F.box("metal", [fx + 0.02, y + 0.088 * Math.sin(a), 0.088 * Math.cos(a)], [0.05, 0.004, 0.08], C_(Q.race ? "#c2281e" : "#aeb3b5"), [-a, 0, 0.0]); } F.turn("dull", [[[0, 0.052], [0.05, 0.05]], [[0.05, 0.05], [0.058, 0.044], [0.058, 0]]], [fx, y, 0], [1, 0, 0], by(cast), { seg: 22 }); bolt(F, [fx + 0.058, y, 0], [1, 0, 0], 0.016, 0.014, STEEL); F.turn("soot", [[[0, 0.127], [0, 0]]], [fx - 0.03, y, 0], [1, 0, 0], C_("#0c0c0d"), { seg: 26 });
    F.tube("rubber", belt([[0, y, 0.058], [0, 0.0, 0.06]], fx + 0.062), 0.006, RUB, { seg: 6 });
    const yt = Math.min(0.33, top - 0.1), box = !up || air; for (const p of ports) { pipe(F, "dull", [p, v3(p.x - 0.03, 0.16, Math.sign(p.z) * 0.18), v3(p.x - 0.03, yt - 0.06, Math.sign(p.z) * 0.12)], 0.021, cast, 12, 0.08); if (box) ring(F, "dull", [p.x - 0.03, yt - 0.05, Math.sign(p.z) * 0.118], [0, 1, 0], 0.022, 0.026, 0.006, cast, 14); else spout(F, [p.x - 0.03, yt - 0.06, Math.sign(p.z) * 0.118], 0.026, 0.11); }
    if (box) { for (const s of [1, -1]) F.box("coat", [L * 0.42, yt, s * 0.115], [L * 0.8, 0.075, 0.09], speck(BLACK, CHAR, 60), null, 0.02); F.box("coat", [L * 0.2, yt + 0.012, 0], [0.13, 0.06, 0.17], dark, null, 0.018); throttle(F, Q, [L * 0.2 - 0.07, yt + 0.012, 0], [-1, 0, 0], 0.034); } else Q.mouth = null; },
  /* a rotary's: two pairs of pipes up from the side and over the top of it */
  chamber(F, Q) {
    const { L, ports, top } = Q, y = Math.min(0.27, top - 0.075); Q.seat = v3(L / 2, 0.2, -0.05); for (const p of ports) for (const k of [-1, 1]) pipe(F, "dull", [p.clone().add(v3(k * 0.024, 0, 0)), v3(p.x + k * 0.024, 0.09, -0.2), v3(p.x + k * 0.022, y - 0.02, -0.2), v3(p.x + k * 0.02, y, -0.09)], 0.0195, cast, 12, 0.07);
    F.box("dull", [L / 2, y + 0.004, -0.02], [L * 0.82, 0.085, 0.17], cast, null, 0.024); for (let i = 0; i < 4; i++) F.box("metal", [L / 2, y + 0.0475, -0.065 + i * 0.03], [L * 0.6, 0.0035, 0.005], C_("#dcdfe0")); throttle(F, Q, [L * 0.91, y, -0.03], [1, 0, 0], 0.038); },
};

/* ---------------------------------------------------------------- a supercharger, in the intake's place: "roots" a tall ribbed one with its scoop, "low" the factory's flat one */
function blower(F, Q, kind) {
  const { L, M, ports, top } = Q, y0 = 0.235, roots = kind === "roots", h = Math.min(roots ? 0.17 : 0.13, top - y0 - 0.02), y1 = y0 + h, w = 0.115, xa = L * 0.08, xb = L * 0.9, fin = roots ? "polish" : "coat", c = roots ? C_("#dfe2e3") : speck(C_("#33363a"), C_("#44484d"), 60);
  F.box("dull", [L / 2, y0 - 0.015, 0], [L * 0.9, 0.04, 0.19], cast, null, 0.008); for (const p of ports) pipe(F, "dull", [p, v3(p.x, p.y + 0.012, p.z * 0.6)], 0.021, cast, 10);
  if (roots) {   // two rotors' round shoulders, ribbed across
    const prof = (g) => { const o = []; for (let k = 0; k <= 14; k++) { const a = Math.PI * (k / 14), z = Math.cos(a); o.push([(w + g) * z, y0 + 0.02 + (h - 0.03) * (0.42 + 0.58 * Math.min(1, Math.pow(Math.sin(a), 0.42))) + g]); } return [[-(w + g), y0 - 0.0], [(w + g), y0 - 0.0], ...o]; };
    ext(F, fin, prof(-0.006), xa, xb, c, 0.002); const n = 13; for (let i = 0; i < n; i++) { const x = xa + 0.012 + (i * (xb - xa - 0.024)) / (n - 1); ext(F, fin, prof(0), x - 0.003, x + 0.003, c); }
    for (const x of [xa - 0.008, xb]) ext(F, "polish", prof(0.004), x, x + 0.012, C_("#cfd3d4"), 0.002); for (let k = 0; k < 8; k++) { const a = Math.PI * (0.1 + (0.8 * k) / 7); bolt(F, [xb + 0.012, y0 + 0.03 + (h - 0.05) * Math.sin(a), 0.1 * Math.cos(a)], [1, 0, 0], 0.006, 0.006, STEEL); }
  } else { ext(F, fin, [[-w, y0], [-w, y1 - 0.03], [-w * 0.8, y1], [w * 0.8, y1], [w, y1 - 0.03], [w, y0]], xa, xb, c, 0.008); for (let i = 0; i < 9; i++) F.box("coat", [L / 2, y1 + 0.004, (-0.76 + (1.52 * i) / 8) * w], [xb - xa - 0.06, 0.012, 0.006], c); F.box("paint", [L / 2, y1 + 0.004, 0], [L * 0.5, 0.016, 0.062], crinkle(C_("#b3201b")), null, 0.004); for (const s of [1, -1]) for (let i = 0; i < 5; i++) bolt(F, [L * 0.16 + i * L * 0.16, y1 - 0.012, s * w * 0.93], [0, 0.6, s], 0.006, 0.006, STEEL); }
  /* the snout, its pulley and the belt down to the crank */
  const ys = y0 + h * 0.52, xs = L + 0.066, r = roots ? 0.052 : 0.04, R = roots ? 0.078 : 0.074; F.turn(roots ? "polish" : "dull", [[[0, 0.05], [0.02, 0.036], [xs - xb, 0.03]]], [xb, ys, 0], [1, 0, 0], roots ? CHROME : by(cast), { seg: 20 });
  for (const [yy, q] of [[ys, r], [0, R]]) { F.turn(roots ? "metal" : "dull", [[[0, 0], [0, q + 0.008], [0.004, q + 0.008]], [[0.004, q], [0.05, q]], [[0.05, q + 0.008], [0.054, q + 0.008], [0.054, 0]]], [xs, yy, 0], [1, 0, 0], C_("#c1c5c7"), { seg: 26 }); bolt(F, [xs + 0.054, yy, 0], [1, 0, 0], 0.013, 0.012, STEEL); }
  for (const s of [-1, 1]) { const a = v3(xs + 0.027, ys, 0), b = v3(xs + 0.027, 0, 0), dy = ys, k = Math.asin((R - r) / dy), n = v3(0, Math.sin(k), s * Math.cos(k)), p = a.addScaledVector(n, r + 0.004), q = b.addScaledVector(n, R + 0.004), mid = p.clone().add(q).multiplyScalar(0.5), d = p.clone().sub(q); F.box("rubber", mid.toArray(), [0.044, d.length(), 0.006], RUB, [Math.atan2(d.z, d.y), 0, 0]); }
  for (const [yy, q, a0] of [[ys, r + 0.004, 0], [0, R + 0.004, Math.PI]]) F.surface("rubber", 14, 1, (u, v) => { const t = a0 + Math.PI * u; return v3(xs + 0.005 + 0.044 * v, yy + q * Math.sin(t), q * Math.cos(t)); }, RUB);
  const room = top - y1; Q.boostTop = v3(L / 2, y1, 0);
  if (roots && room > 0.075) {   // two carburetors' hat: the scoop with its three butterflies
    const hh = Math.min(0.12, room - 0.01), x = L * 0.47; F.box("dull", [x, y1 + 0.012, 0], [L * 0.5, 0.026, 0.16], cast, null, 0.006); const s = new THREE.Shape(); s.moveTo(-0.12, 0); s.lineTo(0.1, 0); s.lineTo(0.13, hh); s.lineTo(-0.06, hh); s.lineTo(-0.12, hh * 0.55); s.closePath();
    F.plate("polish", s, 0.2, [x, y1 + 0.025, 0], [0, 0, 1], CHROME, { bevel: 0.006 }); F.box("soot", [x + 0.121, y1 + 0.027 + hh / 2, 0], [0.012, hh * 0.72, 0.168], C_("#0a0a0b"), [0, 0, -0.24]); for (const z of [-0.055, 0, 0.055]) can(F, "metal", [x + 0.124, y1 + 0.027 + hh / 2, z], [1, 0.24, 0], hh * 0.27, 0.005, BRASS, 16, 0.001);
  } else if (!roots) throttle(F, Q, [xa - 0.002, ys, 0], [-1, 0, 0], 0.044);
  void M;
}

/* ---------------------------------------------------------------- the bay round it, in the car's frame */
/* `lid` { x0, x1, edge(x) → { y, z }, mid(x) } the opening, read off the car's own lid (menu/room.js) */
function shell(F, Q) {
  const { S, C, lid, D } = Q, paint = Q.paint, deep = mix(paint, C_("#050505"), 0.45), foil = D.foil, front = C.sits === "front" || C.sits === "across", X = front ? C.xf : C.xr, fl = C.ride + 0.12, x0 = Q.wall, x1 = Q.end, wall = () => C.bay - 0.005, crown = (x, e) => (front ? lid.mid(x) - e.y : Math.min(0.05, lid.mid(x) - e.y));
  const tin = (p) => (foil && p.y < 0.8 ? mix(GOLD, C_("#8a6418"), noise(p.x * 26, p.y * 26, p.z * 26)) : mix(deep, paint, 0.25 + 0.75 * smooth(0.45, 0.9, p.y))), finish = foil ? "metal" : "paint";
  for (const s of [-1, 1]) {   // each inner fender: the gutter under the lid's edge, the shelf, then down past the wheel
    const at = (x) => { const e = lid.edge(x), w = Math.min(wall(x), e.z - 0.06), y = e.y - 0.6 * Math.max(0, x - lid.x1); return [[e.z - 0.006, y - 0.008], [e.z - 0.01, y - 0.034], [e.z - 0.034, y - 0.036], [e.z - 0.04, y - 0.056], [w + 0.035, y - 0.075], [w + 0.006, y - 0.1], [w, y - 0.16], [w, fl]]; };
    const strips = [[0, 3], [3, 4], [4, 6], [6, 7]]; for (const [a, b] of strips) F.surface(a === 4 || a === 6 ? finish : "paint", 26, (b - a) * 3, (u, v) => { const x = x0 + (x1 - x0) * u, q = at(x), k = a + (b - a) * v, i = Math.max(a, Math.min(b - 1, Math.floor(k))), t = k - i; return v3(x, q[i][1] + (q[i + 1][1] - q[i][1]) * t, s * (q[i][0] + (q[i + 1][0] - q[i][0]) * t)); }, (u, v, p) => tin(p), s > 0);
    for (let i = 0; i < 5; i++) { const x = x0 + (x1 - x0) * (0.14 + 0.18 * i), e = lid.edge(x); bolt(F, [x, e.y - 0.036, s * (e.z - 0.022)], [0, 1, 0], 0.0065, 0.006, STEEL); }
    /* behind it, where the wheel is, the dark; along the floor the frame's rail */
    F.surface("soot", 8, 1, (u, v) => { const x = x0 - 0.12 + (x1 - x0 + (front ? 0.3 : 0.6)) * u, e = lid.edge(x); return v3(x, e.y - 0.115 - (C.sits === "mid" ? 0.6 : 0) * Math.max(0, x - lid.x1), s * (C.bay - 0.01 + (C.half - 0.05 - C.bay) * v)); }, C_("#08090a"), s < 0);
    F.box("paint", [(x0 + x1) / 2, fl + 0.07, s * (C.bay - 0.1)], [x1 - x0, 0.1, 0.08], (p) => tin(p.clone().setY(0.8)), null, 0.01); for (let i = 0; i < 5; i++) F.turn("soot", [[[0, 0.014], [0, 0]]], [x0 + (x1 - x0) * (0.14 + i * 0.18), fl + 0.1205, s * (C.bay - 0.1)], [0, 1, 0], C_("#08090a"), { seg: 12 });
    /* the strut's tower and its top nuts */
    if (X > x0 + 0.12 && X < x1 - 0.1) { const e = lid.edge(X), z = s * Math.min(C.bay + 0.03, e.z - 0.12), y = e.y - 0.052; F.turn("paint", [[[-0.24, 0.13], [-0.05, 0.105]], [[-0.05, 0.105], [-0.012, 0.098], [0, 0.085]], [[0, 0.085], [0, 0]]], [X, y, z], [0, 1, 0], (q, v, p) => tin(p), { seg: 26 }); can(F, "coat", [X, y, z], [0, 1, 0], 0.045, 0.008, dark, 20, 0.003); can(F, "metal", [X, y + 0.008, z], [0, 1, 0], 0.012, 0.016, Q.up > 2 ? C_("#c2a13a") : STEEL, 10, 0.003); for (let k = 0; k < 3; k++) { const a = 0.5 + (k * Math.PI * 2) / 3; bolt(F, [X + 0.064 * Math.cos(a), y, z + 0.064 * Math.sin(a)], [0, 1, 0], 0.0085, 0.01, ZINC); } (Q.towers ??= []).push(v3(X, y, z)); }
  }
  /* the wall between the engine and the cabin (or behind a rear engine's back seat), and the floor's dark */
  const wallAt = (x, w, face, col) => F.surface("paint", 10, 24, (u, v) => { const z = -w + 2 * w * v, e = lid.edge(x), t = e.y - 0.045 + crown(x, e) * (1 - (z / e.z) ** 2) * 0.85; return v3(x + face * 0.012 * Math.max(0, Math.sin(z * 24)) * smooth(0.02, 0.2, t - fl - (t - fl) * u) * smooth(0, 0.15, u), fl + (t - fl) * u, z); }, (u, v, p) => col(p), face < 0);
  wallAt(front ? x0 : x1, lid.edge(front ? x0 : x1).z - 0.02, front ? 1 : -1, tin); wallAt(front ? x1 : x0, lid.edge(front ? x1 : x0).z - 0.02, front ? -1 : 1, tin);
  /* the tin from the wall back to where the lid is hinged */
  const h0 = front ? lid.x0 : x1, h1 = front ? x0 : lid.x1; if (h1 - h0 > 0.03) F.surface("coat", 6, 16, (u, v) => { const x = h0 + (h1 - h0) * u, e = lid.edge(x), z = (-1 + 2 * v) * (e.z - 0.01); return v3(x, e.y - 0.045 + crown(x, e) * (1 - (z / e.z) ** 2) * 0.85, z); }, (u, v, p) => dark(p), true);
  F.surface("soot", 1, 1, (u, v) => v3(x0 + (x1 - x0) * u, fl, (-1 + 2 * v) * C.bay), C_("#08090a"), true); void S;
  if (front) { const xc = Math.min(x1 - 0.2, C.xf + 0.12); F.box("coat", [xc, fl + 0.05, 0], [0.11, 0.07, C.bay * 1.7], speck(BLACK, C_("#33363a"), 14), null, 0.014); F.tube("coat", bend([[xc - 0.05, fl + 0.1, -(C.bay - 0.05)], [xc + 0.13, fl + 0.1, -(C.bay - 0.12)], [xc + 0.13, fl + 0.1, C.bay - 0.12], [xc - 0.05, fl + 0.1, C.bay - 0.05]], 0.05), 0.012, by(speck(C_("#7a7e81"), C_("#53585b"))), { seg: 10 }); }
}
const reservoir = (F, at, [sx, sy, sz], cap = BLACK, fluid = null) => { F.box("coat", at, [sx, sy, sz], (p) => (fluid && p.y < at[1] ? mix(C_("#d9d6c8"), fluid, 0.35) : C_("#dcd9cc")), null, 0.014); can(F, "coat", [at[0], at[1] + sy / 2, at[2]], [0, 1, 0], 0.021, 0.018, cap, 16); };
function battery(F, [x, y, z], turned = false) { const s = turned ? [0.17, 0.17, 0.23] : [0.23, 0.17, 0.17]; F.box("coat", [x, y - s[1] / 2, z], s, dark, null, 0.006); F.box("coat", [x, y - 0.012, z], [s[0] + 0.004, 0.024, s[2] + 0.004], CHAR, null, 0.004); const k = (d) => (turned ? [x + 0.045, y, z + d] : [x + d, y, z + 0.045]); can(F, "coat", k(-0.075), [0, 1, 0], 0.016, 0.022, C_("#b3241c"), 12); can(F, "metal", k(0.075), [0, 1, 0], 0.011, 0.018, STEEL, 12); F.box("metal", [x, y + 0.006, z], turned ? [0.03, 0.006, 0.25] : [0.25, 0.006, 0.03], STEEL); return { plus: v3(...k(-0.075)).add(v3(0, 0.02, 0)) }; }
function radiator(F, Q) {
  const { S, C, lid } = Q, x = Q.end - 0.055, e = lid.edge(x), y1 = e.y - 0.07, y0 = C.ride + 0.16, w = Math.min(0.66, C.bay * 1.08), y = (y0 + y1) / 2, h = y1 - y0; void S;
  F.box("dull", [x, y, 0], [0.036, h, w], C_("#1b1d1f"), null, 0.003); for (let i = 0; i < 26; i++) F.box("dull", [x - 0.019, y, -w / 2 + ((i + 0.5) * w) / 26], [0.002, h * 0.94, 0.004], C_("#6c7173")); F.box(Q.up > 2 ? "metal" : "coat", [x, y1 + 0.006, 0], [0.062, 0.05, w + 0.03], Q.up > 2 ? C_("#c9cdcf") : dark, null, 0.012); can(F, "metal", [x, y1 + 0.03, w * 0.3], [0, 1, 0], 0.026, 0.014, C_("#c9b98a"), 18, 0.004);
  /* the fan in its shroud */
  const n = w > 0.55 ? 2 : 1; for (let k = 0; k < n; k++) { const z = n === 2 ? (k ? 1 : -1) * w * 0.25 : 0, r = Math.min(h * 0.44, w * 0.235); F.turn("coat", [[[0, r + 0.018], [0.03, r + 0.012]], [[0.03, r + 0.012], [0.03, r]], [[0.03, r], [0, r]]], [x - 0.022, y, z], [-1, 0, 0], by(dark), { seg: 26 }); can(F, "coat", [x - 0.026, y, z], [-1, 0, 0], 0.036, 0.036, dark, 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + k; F.box("coat", [x - 0.042, y + (r * 0.58) * Math.sin(a), z + (r * 0.58) * Math.cos(a)], [0.004, 0.05, r * 0.76], CHAR, [-a, 0.0, 0.5]); } }
  const yl = Math.min(e.y, lid.mid(x + 0.045), lid.mid(lid.x1)) - 0.01; F.box("paint", [x + 0.045, yl - 0.04, 0], [0.05, 0.03, lid.edge(x).z * 2 - 0.08], mix(Q.paint, C_("#050505"), 0.25), null, 0.004); F.box("metal", [x + 0.045, yl - 0.018, 0], [0.036, 0.014, 0.05], ZINC, null, 0.003);
  /* the top hose, from the engine's nose */
  const a = Q.toCar(v3(Q.L + 0.02, Math.min(0.2, Q.top - 0.1), C.sits === "across" ? -0.05 : Q.M.kind === "inline" ? 0.05 : 0)); pipe(F, "rubber", [a, a.clone().add(v3(C.sits === "across" ? 0.06 : 0.05, 0.02, 0)), v3(x - 0.09, y1 - 0.01, -w * 0.3), v3(x - 0.02, y1 - 0.0, -w * 0.36)], 0.02, RUB, 14, 0.06); clamp(F, [x - 0.05, y1 - 0.003, -w * 0.333], [1, 0.1, -0.5], 0.0205);
  Q.rad = { x: x - 0.09, y0, y1, w };
}
/* what stands round the engine */
function furniture(F, Q) {
  const { C, lid, S, M, L, air } = Q, front = C.sits === "front" || C.sits === "across", at = (x) => lid.edge(x), z = (x, d = 0.1) => Math.min(C.bay + 0.05, at(x).z - d);
  if (front) {
    const xw = Q.wall, yb = at(xw + 0.1).y;
    /* the brake servo on the left, its cylinder and its bottle */
    { const zb = -Math.min(0.42, C.bay - 0.13), y = yb - 0.17; F.turn("dull", [[[0, 0], [0, 0.1]], [[0, 0.1], [0.02, 0.112], [0.034, 0.112]], [[0.034, 0.112], [0.036, 0.118], [0.044, 0.118]], [[0.044, 0.118], [0.05, 0.11], [0.085, 0.07], [0.092, 0.03]]], [xw + 0.012, y, zb], [1, 0, 0], by(speck(C_("#c4a24e"), C_("#8f7434"), 24)), { seg: 30 }); F.turn("dull", [[[0, 0.024], [0.12, 0.022]], [[0.12, 0.022], [0.122, 0]]], [xw + 0.1, y, zb], [1, 0, 0], by(cast), { seg: 14 }); reservoir(F, [xw + 0.155, y + 0.052, zb], [0.1, 0.05, 0.05], BLACK, C_("#d8b04a")); for (const k of [0, 1]) pipe(F, "metal", [[xw + 0.14 + k * 0.05, y - 0.02, zb], [xw + 0.13 + k * 0.05, y - 0.09, zb - 0.03], [xw + 0.05, y - 0.13 - k * 0.012, zb - 0.1]], 0.0028, C_("#8d8f88"), 6, 0.02); }
    /* the battery and the fuse box, on the side the air doesn't use */
    const xr = xw + 0.17, xf = Q.end - 0.3, B = battery(F, [xr, yb - 0.085, z(xr, 0.13)], true); pipe(F, "rubber", [B.plus, B.plus.clone().add(v3(0.05, 0.03, -0.03)), v3(xr + 0.16, yb - 0.13, z(xr) - 0.12), Q.toCar(v3(L * 0.3, 0.05, 0.16))], 0.007, C_("#a3211a"), 8, 0.05);
    { const x = xw + 0.44, zf = at(x).z - 0.13; if (Math.abs(x - C.xf) > 0.2) { F.box("coat", [x, at(x).y - 0.07, zf], [0.2, 0.06, 0.1], dark, null, 0.006); F.box("coat", [x, at(x).y - 0.036, zf], [0.19, 0.014, 0.092], CHAR, null, 0.004); } }
    reservoir(F, [Q.end - 0.17, at(Q.end - 0.17).y - 0.11, z(Q.end - 0.17, 0.1)], [0.13, 0.12, 0.09], C_("#1f5fae"), C_("#3d8fd0")); reservoir(F, [xf + 0.02, at(xf).y - 0.11, -z(xf, 0.1)], [0.12, 0.1, 0.08], BLACK, C_("#4fae5a"));
    /* the loom along the wall and the heater's hoses */
    pipe(F, "rubber", [[xw + 0.022, yb - 0.17, -(C.bay - 0.06)], [xw + 0.022, yb - 0.09, -(C.bay - 0.1)], [xw + 0.022, yb - 0.085, C.bay - 0.12], [xw + 0.022, yb - 0.16, C.bay - 0.06]], 0.011, RUB, 8, 0.1); for (let i = 0; i < 5; i++) ring(F, "coat", [xw + 0.022, yb - 0.087, -0.36 + i * 0.18], [0, 0, 1], 0.011, 0.012, 0.002, C_("#4b4e52"), 10);
    if (C.sits === "front") for (const k of [0, 1]) pipe(F, "rubber", [[xw + 0.01, yb - 0.2, 0.16 + k * 0.05], [xw + 0.09, yb - 0.19, 0.16 + k * 0.05], Q.toCar(v3(0.03, 0.17, 0.09 + k * 0.03))], 0.0105, RUB, 8, 0.05);
  } else {
    const xe = C.sits === "mid" ? Q.end : Q.wall, xb = C.sits === "mid" ? C.xr - C.r - 0.08 : Q.end - 0.16, y = at(xb).y; reservoir(F, [Math.max(Q.wall + 0.16, xb), y - 0.13, z(xb, 0.13)], [0.15, 0.13, 0.1], BLACK, C_("#4fae5a"));
    { const x = C.sits === "rear" ? Q.wall + 0.17 : Math.max(Q.wall + 0.16, xb); F.box("coat", [x, y - 0.1, -z(x, 0.14)], [0.2, 0.07, 0.11], dark, null, 0.006); F.box("coat", [x, y - 0.062, -z(x, 0.14)], [0.19, 0.012, 0.1], CHAR, null, 0.004); } void xe;
    if (C.sits === "mid") {   // the gearbox behind it, its ribs, and the frame's tubes over it
      const G = new Forge(); G.box("dull", [-0.2, -0.02, 0], [0.24, 0.21, 0.24], cast, null, 0.03); G.box("dull", [-0.42, -0.015, 0], [0.22, 0.16, 0.16], cast, null, 0.022); for (let k = 0; k < 9; k++) G.box("dull", [-0.12 - k * 0.045, -0.015, 0], [0.006, k < 4 ? 0.225 : 0.175, k < 4 ? 0.252 : 0.172], cast); F.join(G, S.E);
      for (const s of [-1, 1]) pipe(F, "coat", [[Q.end - 0.02, S.yc + 0.3, s * (C.bay - 0.05)], [C.xr + 0.02, S.yc + 0.3, s * (C.bay - 0.05)], [Q.wall + 0.1, S.yc + 0.12, s * (C.bay - 0.1)]], 0.016, dark, 12, 0.1); pipe(F, "coat", [[C.xr - 0.12, S.yc + 0.26, -(C.bay - 0.05)], [C.xr - 0.12, S.yc + 0.26, C.bay - 0.05]], 0.016, dark, 12); }
  }
  if (Q.up > 2 && Q.towers?.length === 2) {   // a race build ties the towers together
    const [a, b] = Q.towers, y = Math.max(a.y + 0.02, Math.min(lid.mid(a.x) - 0.058, Q.toCar(v3(0, (Q.coverTop ?? 0.3) + 0.03, 0)).y)); for (const t of [a, b]) { F.box("metal", [t.x, t.y + 0.006, t.z], [0.11, 0.008, 0.11], C_("#c9cdcf"), null, 0.002); F.box("metal", [t.x, (t.y + y) / 2 + 0.004, t.z - Math.sign(t.z) * 0.035], [0.05, y - t.y + 0.01, 0.01], C_("#c9cdcf")); }
    if (front) { const back = Q.wall + 0.05; pipe(F, "metal", [[a.x, y, a.z + 0.03], [Math.max(back, a.x - 0.0), y + 0.012, 0], [b.x, y, b.z - 0.03]], 0.014, C_("#c2281e"), 14, 0.6, true); } else pipe(F, "metal", [[a.x, y, a.z + 0.03], [b.x, y, b.z - 0.03]], 0.014, C_("#c2281e"), 14, 0.1, true); }
  void M; void air;
}
/* the way the air goes: from the filter to the engine, through a turbo's cooler where there is one */
function plumbing(F, Q) {
  const { S, C, L, M, air, up, lid, mouth } = Q, front = C.sits === "front" || C.sits === "across", boosted = air === "single" || air === "twin", at = (x) => lid.edge(x), kit = up >= 2, tube = kit ? C_("#d3d7d9") : speck(C_("#7f8487"), C_("#5f6467")), fin = kit ? "polish" : "dull";
  if (!boosted) {
    if (!mouth) return; const a = Q.toCar(mouth.at), d = Q.turn(mouth.dir);
    if (mouth.two && !front) { for (const s of [1, -1]) { const p = Q.toCar(mouth.at.clone().setZ(s * mouth.two)), e = v3(Math.min(Q.end - 0.09, p.x + 0.12), at(p.x).y - 0.17, s * (C.bay - 0.06)); pipe(F, "rubber", [p, p.clone().addScaledVector(d, 0.05), e], mouth.r, RUB, 16, 0.06); F.box("coat", [e.x - 0.03, e.y, e.z], [0.2, 0.16, 0.1], dark, null, 0.014); } return; }
    if (mouth.two) { for (const s of [1, -1]) { const p = Q.toCar(mouth.at.clone().setZ(s * mouth.two)); if (up) cone(F, p.toArray(), [1, -0.1, s * 0.25], 0.05, 0.11); else { const e = v3(Math.min(Q.end - 0.2, p.x + 0.34), at(p.x).y - 0.14, s * 0.4); pipe(F, "rubber", [p, p.clone().add(v3(0.09, 0, 0)), e], mouth.r + 0.004, RUB, 16, 0.08); F.box("coat", [e.x + 0.02, e.y - 0.02, e.z], [0.16, 0.14, 0.2], dark, null, 0.014); } } return; }
    if (air === "blower") {   // its throttle is at the back: a filter on it, or the way round to the box in the corner
      if (up) { cone(F, a.toArray(), d.toArray(), 0.066, 0.13); return; } const e = v3(Q.end - 0.24, at(C.xf).y - 0.15, C.bay - 0.12); pipe(F, "rubber", [a, a.clone().addScaledVector(d, 0.07), [a.x - 0.05, a.y + 0.03, 0.27], [e.x - 0.2, e.y, e.z - 0.1], [e.x - 0.05, e.y, e.z - 0.02]], mouth.r + 0.004, RUB, 16, 0.09); F.box("coat", [e.x, e.y - 0.02, e.z], [0.2, 0.15, 0.17], dark, null, 0.014); F.box("coat", [e.x, e.y + 0.06, e.z], [0.19, 0.03, 0.16], CHAR, null, 0.01); return;
    }
    const side = a.z > 0.05 ? 1 : -1, xe = front ? Math.min(Q.end - 0.26, Math.max(a.x + 0.1, C.xf + 0.26)) : a.x + d.x * 0.18, e = v3(front ? xe : Math.max(Q.wall + 0.2, Math.min(Q.end - 0.14, xe)), at(front ? xe : a.x).y - 0.15, side * Math.min(C.bay - 0.1, at(xe).z - 0.2)), far = e.clone().sub(a), go = far.length() > 0.1;
    if (up) { const q = a.clone().addScaledVector(d, 0.05), t = a.clone().lerp(e, 0.55).setY(Math.max(a.y, e.y) * 0.5 + e.y * 0.5), w = e.clone().sub(t).setY(0).normalize(); if (go) { charge(F, [a, q, t, t.clone().addScaledVector(w, 0.05)], mouth.r, C_("#d3d7d9"), "polish", [1, 0], 0.08); cone(F, t.clone().addScaledVector(w, 0.05).toArray(), [w.x, 0, w.z], 0.066, 0.14); } else cone(F, a.toArray(), d.toArray(), 0.066, 0.14); return; }
    const G = new Forge(); G.box("coat", [0, -0.03, 0], [0.24, 0.11, 0.2], dark, null, 0.012); G.box("coat", [0, 0.045, 0], [0.232, 0.05, 0.192], CHAR, null, 0.016); G.box("coat", [0, 0.026, 0], [0.252, 0.008, 0.212], BLACK); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.box("metal", [i * 0.07, 0.026, j * 0.107], [0.02, 0.04, 0.006], STEEL); F.join(G, new THREE.Matrix4().setPosition(e.x + (front ? 0.02 : 0), e.y, e.z));
    const path = bend([a.toArray(), a.clone().addScaledVector(d, 0.06).toArray(), e.clone().add(v3(front ? -0.1 : -d.x * 0.1, 0.045, -side * 0.02)).toArray()], 0.07, 0.2), rib = (s, T) => mouth.r + 0.004 + (s > 0.04 && s < T - 0.03 ? 0.0035 * Math.sin(s * 520) : 0); F.tube("rubber", dense(path, 0.003), rib, RUB, { seg: 16 }); clamp(F, a.toArray(), d.toArray(), mouth.r + 0.005); return;
  }
  /* TURBOS: from each one's compressor, by way of the cooler, to the throttle */
  const k = S.kit ? 1.12 : 1, pair = PAIR.includes(Q.id), places = S.two ? [1, -1] : pair ? [1, 2] : [1], T0 = turboPlace(S), spot = (s) => (pair ? turboPlace({ ...S, nth: s }) : T0), w = (z) => (S.two && z < 0 ? -1 : 1), T = T0; Q.mount = Q.toCar(spot(1).at.clone());
  const out = (s) => { const T = spot(s), p = v3(T.at.x + T.ax * 0.05 * k, T.at.y - 0.05 * k, T.at.z + 0.01); p.z *= w(s); return p; }, inlet = (s) => { const T = spot(s), p = v3(T.at.x + T.ax * 0.1 * k, T.at.y, T.at.z); p.z *= w(s); return p; };
  for (const s of places) {   // what it breathes through
    const a = Q.toCar(inlet(s)), d = Q.turn(v3(T.ax, 0, 0)); if (up) { const o = Math.sign(a.z || 1) * (C.sits === "across" ? 0 : 1), n = d.clone().multiplyScalar(0.55).add(v3(C.sits === "across" ? 0.5 : 0, 0.5, o * 0.55)).normalize(), e = a.clone().addScaledVector(d, 0.05).addScaledVector(n, 0.06); charge(F, [a, a.clone().addScaledVector(d, 0.05), e], 0.036, C_("#d3d7d9"), "polish", [1, 0], 0.05); cone(F, e.toArray(), n.toArray(), 0.056, 0.11); }
    else { const e = front ? v3(Q.end - 0.22, at(C.xf).y - 0.2, Math.sign(a.z || 1) * (C.bay - 0.08)) : a.clone().addScaledVector(d, 0.16).setY(at(a.x).y - 0.2).setZ(Math.sign(a.z) * (C.bay - 0.08)); pipe(F, "rubber", [a, a.clone().addScaledVector(d, 0.05), e.clone().lerp(a, 0.35).setY(e.y - 0.02), e], 0.037, RUB, 16, 0.06); F.box("coat", [e.x + (front ? 0.04 : 0), e.y - 0.02, e.z], [0.16, 0.12, 0.14], dark, null, 0.014); F.box("coat", [e.x + (front ? 0.04 : 0), e.y + 0.042, e.z], [0.15, 0.03, 0.13], CHAR, null, 0.01); }
  }
  const M0 = mouth ? { at: Q.toCar(mouth.at), dir: Q.turn(mouth.dir), r: mouth.r } : null; if (!M0) return;
  if (M.kind === "flat") {   // the cooler lies on top of a flat engine, in the scoop's wind
    const y = Q.top - 0.055, cx = C.sits === "rear" ? 0.12 : 0.0, c = Q.toCar(v3(cx, y, 0)); cooler(F, c.toArray(), [0.2, 0.07, 0.36], [0, 0, 0], kit ? C_("#d3d7d9") : cast, fin);
    for (const s of places) { const a = Q.toCar(out(s)), z = Math.sign(a.z || 1); charge(F, [a, a.clone().add(v3(0, 0.08, 0)), v3(c.x, c.y, z * 0.29), v3(c.x, c.y, z * 0.225)], 0.028, tube, fin, [1, 1], 0.05); } const b = v3(c.x + M0.dir.x * 0.1, c.y - 0.01, -0.14); charge(F, [M0.at, M0.at.clone().addScaledVector(M0.dir, 0.05), v3(M0.at.x + M0.dir.x * 0.05, c.y - 0.01, -0.1), b], 0.03, tube, fin, [1, 0], 0.05); return;
  }
  if (!front) {   // a cooler each side, by the ducts
    for (const s of places) { const a = Q.toCar(out(s)), z = Math.sign(a.z || 1), x = (a.x + Q.end) / 2 + 0.02, y = at(x).y - 0.2, c = [x, y, z * (C.bay - 0.075)]; if (Q.D.in === "plenums") { const h = [Q.toCar(v3(L * 0.5, 0, 0)).x, Q.toCar(v3(0, Math.min(0.5, Q.top - 0.1), 0)).y, z * 0.24]; cooler(F, h, [0.34, 0.07, 0.26], [z * 0.12, 0, 0], kit ? C_("#d3d7d9") : cast, fin); charge(F, [a, a.clone().add(v3(0, 0.12, 0)), [h[0] - 0.1, h[1] - 0.03, z * 0.47], [h[0] - 0.1, h[1] - 0.012, z * 0.41]], 0.028, tube, fin, [1, 1], 0.06); const m = M0.at.clone().setZ(z * mouth.two); charge(F, [m, m.clone().add(v3(-0.06, 0, 0)), [m.x - 0.07, h[1], z * 0.09], [h[0] - 0.17, h[1], z * 0.13]], 0.027, tube, fin, [1, 0], 0.05); continue; }
      cooler(F, c, [0.26, 0.2, 0.06], [0, 0, 0], kit ? C_("#d3d7d9") : cast, fin); charge(F, [a, a.clone().add(v3(0, 0.07, z * 0.04)), [x - 0.06, y - 0.05, z * (C.bay - 0.16)], [x - 0.02, y - 0.05, z * (C.bay - 0.12)]], 0.027, tube, fin, [1, 0], 0.05); const j = M0.at.clone().addScaledVector(M0.dir, 0.06); charge(F, [[x, y + 0.05, z * (C.bay - 0.12)], [x, y + 0.055, z * (C.bay - 0.2)], [j.x, j.y, z * 0.1], [j.x, j.y, 0]], 0.028, tube, fin, [1, 0], 0.07); if (z > 0 || !S.two) charge(F, [M0.at, j], 0.036, tube, fin, [1, 0]); } return;
  }
  /* in front: forward past the engine and down ahead of the radiator, back up the other side to the throttle */
  const R = Q.rad, yh = Math.min(R.y1 - 0.03, Q.toCar(v3(0, Q.top - 0.1, 0)).y);
  for (const s of places) { const a = Q.toCar(out(s)), z = Math.sign(a.z || 1), zf = z * (R.w / 2 + 0.055), y = a.y - 0.03; charge(F, [a, [a.x + 0.02, y - 0.02, a.z], [a.x + 0.14, y, z * Math.max(Math.abs(a.z), 0.34)], [R.x + 0.02, y + 0.03, zf], [R.x + 0.12, y + 0.02, zf]], 0.027, tube, fin, [1, 0], 0.08); }
  const both = S.two && C.sits === "front" && M.kind === "v", j = M0.at.clone().addScaledVector(M0.dir, 0.05), zc = both ? 0 : -(R.w / 2 + 0.05), yc = Math.min(yh + 0.02, Math.max(j.y, R.y1 - 0.09));
  if (both) { charge(F, [M0.at, j, [R.x - 0.02, j.y, 0.0], [R.x + 0.02, R.y1 - 0.02, 0.06], [R.x + 0.1, R.y1 + 0.03, 0.08]], 0.034, tube, fin, [1, 0], 0.07); } else { const z2 = Math.max(zc, -(C.bay - 0.06)); charge(F, C.sits === "across" ? [M0.at, j, [Math.max(j.x, C.xf - 0.1), yc, z2 * 0.98], [R.x, yc - 0.02, z2], [R.x + 0.1, yc - 0.06, z2]] : [M0.at, j, [Math.min(R.x - 0.06, j.x + 0.12), yc, (j.z + z2) / 2], [R.x + 0.02, yc - 0.02, z2], [R.x + 0.12, yc - 0.07, z2]], 0.034, tube, fin, [1, 0], 0.08); }
  /* the relief valve on the cold side */
  if (!both) { const p = j.clone().add(v3(0.03, 0.03, 0)); can(F, kit ? "polish" : "dull", p.toArray(), [0, 1, -0.2], 0.02, 0.05, kit ? C_("#c2281e") : cast, 16, 0.004); }
  /* a bigger cooler behind the grille shows over the front panel of a kit */
}
const dense = (path, d) => { const out = [path[0]]; for (let i = 1; i < path.length; i++) { const n = Math.max(1, Math.ceil(path[i].distanceTo(path[i - 1]) / d)); for (let k = 1; k <= n; k++) out.push(path[i - 1].clone().lerp(path[i], k / n)); } return out; };
/* the place for a turbo on an engine without one: a short neck off the manifold, closed with a plate, brass so it is seen */
function blank(F, Q, S) {
  const { M } = Q, P = portsOf(M), n = P.at.length, a = P.at[Math.max(0, (n >> 1) - 1)], b = P.at[n >> 1], fwd = Q.C.sits === "across" && Q.C.drive === "fwd";
  for (const s of S.two ? [1, -1] : [1]) {
    let from, at, up; if (M.kind === "flat") { from = v3(-0.01, -0.09, 0.28); at = v3(-0.06, 0.03, 0.31); up = v3(0, 1, 0.1); } else { from = a.clone().add(b).multiplyScalar(0.5).addScaledVector(P.d, 0.064).add(v3(0, -0.03, 0)); up = v3(0, 0.86, 0).add(v3(0, Math.max(0, P.d.y) * 0.4, 0.42)); at = from.clone().addScaledVector(up.normalize(), fwd ? 0.075 : 0.056); }
    up.normalize(); const G = new Forge(); G.tube("rust", bend([from.toArray(), ...(M.kind === "flat" ? [[-0.06, -0.08, 0.31]] : []), at.toArray()], 0.05), 0.024, by(iron), { seg: 14 }); G.plate("metal", ovalShape(0.044, 0.037), 0.009, at.toArray(), up.toArray(), BRASS, { bevel: 0.0015 });
    const u = v3(1, 0, 0), q = up.clone().cross(u).normalize(); for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) bolt(G, at.clone().addScaledVector(up, 0.0045).addScaledVector(u, i * 0.026).addScaledVector(q, j * 0.021).toArray(), up.toArray(), 0.0065, 0.008, STEEL);
    F.join(G, new THREE.Matrix4().makeScale(1, 1, s)); if (s > 0) Q.mount = Q.toCar(at.addScaledVector(up, 0.012));
  }
}

/* ---------------------------------------------------------------- the whole */
/* `air`: what feeds it now (sound.js airOf); `kit` what the shop sells for it, "turbo" or "blower"; `up` the engine part's grade, 0 to 3; `header` the header on the car; `paint` its color; `lid` its opening. Two Forges, the engine and the bay round it, in the car's frame, and `mount`, where the
   turbo or the supercharger is or would go: { at, kind, on }. */
export function buildEngineBay(id, { air = null, up = 0, header = "header-stock", paint = "#888888", kit = "turbo", lid }) {
  const S0 = sheetOf(id), D = DRESS[id]; if (!S0 || !D) return null; const { C, M } = S0, front = C.sits === "front" || C.sits === "across", big = air === "blower" || !["single", "twin"].includes(air ?? "") ? null : air;
  const S = big ? { ...S0, kit: up >= 2, C: { ...C, air: C.air === "single" || C.air === "twin" ? C.air : big } } : S0, turn = (d) => d.clone().transformDirection(S.E), toCar = (p) => p.clone().applyMatrix4(S.E), L = M.len;
  /* the room over the crank, from the lid down */
  let top = 9; for (let i = 0; i <= 6; i++) { const p = toCar(v3(L * (i / 6), 0, 0)); if (p.x > lid.x0 && p.x < lid.x1) top = Math.min(top, lid.mid(p.x) - S.yc); } if (C.sits === "across") top = lid.mid(S.x1) - S.yc; top = Math.min(top - 0.03, front ? 0.5 : 0.56);
  const ends = C.sits === "mid" ? [lid.x0 + 0.02, S.x1 + L + 0.13] : C.sits === "rear" ? [lid.x0 + 0.02, lid.x1 - 0.02] : [Math.max(lid.x0 + 0.01, S.x1 - (C.sits === "across" ? 0.42 : 0.3)), lid.x1 - 0.02];
  const Q = { id, S, C: S.C, M, D, L, top, up, air, race: up >= 3, lid, paint: rgb(paint), toCar, turn, wall: ends[0], end: ends[1], mouth: null, mount: null };
  const E = new Forge(); longBlock(E, Q); if (D.in !== "fan") nose(E, Q); const blown = air === "blower";
  if (blown) { E_blower(E, Q); } else INTAKE[D.in](E, Q); leads(E, Q);
  const G = new Forge(), H = new Forge(); if (!big && C.air !== "blower" && !blown && kit === "turbo") blank(E, Q, S0); G.join(E, S.E); headerInto(H, S, header); G.join(H, new THREE.Matrix4());
  const B = new Forge(); shell(B, Q); if (front) radiator(B, Q); furniture(B, Q); if (Q.mouth || !blown) plumbing(B, Q);
  const mount = kit === "blower" && !big ? { at: toCar(Q.boostTop ?? v3(L / 2, Math.min(top, (Q.seat?.y ?? 0.25) + 0.1), 0)), kind: "blower", on: blown } : { at: Q.mount ?? toCar(v3(L / 2, 0.2, 0.2)), kind: "turbo", on: !!big, twin: big === "twin" };
  shade(G, S.yc - 0.12, S.yc + 0.26); shade(B, C.ride + 0.12, S.yc + 0.42);
  return { engine: G, bay: B, mount, triangles: G.triangles + B.triangles };
}
const E_blower = (F, Q) => { Q.seat = v3(Q.L / 2, 0.24, 0); blower(F, Q, Q.C.air === "blower" && Q.up < 2 ? "low" : "roots"); };
/* the light doesn't reach the bottom of a bay */
function shade(F, y0, y1) { for (const [, b] of F.by) for (let i = 0; i < b.pos.length; i += 3) { const k = 0.3 + 0.7 * smooth(y0, y1, b.pos[i + 1]); b.col[i] *= k; b.col[i + 1] *= k; b.col[i + 2] *= k; } }
