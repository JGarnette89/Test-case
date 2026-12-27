/* =====================================================================
   UNDER THE CAR (Jay, 26 December 2026: "detailed models"; 27 December: "Exhausts on every car"): what a player sees from below with the car on the lift, built in code round each exhaust's own places (sheets.js). Seven kinds of car:
   the engine in front driving the back wheels (on a live axle, or each wheel sprung alone), all four or only the front ones; in the middle; behind the axle. Each is put together from the same few assemblies, each drawn once in the
   Kestrel's places and stood where this car has it: engine (by type), gearbox, driveshaft, axles, struts, tank, lines. Drawn only on the lift, never on the road, so it has the garage's budget and not the drive's (CAR-DESIGN.md
   section 11).
   ===================================================================== */
import * as THREE from "three";
import { Forge, bend, v3, rgb, mix, smooth, fbm, noise, facing } from "./forge.js";
import { sheetOf } from "./sheets.js";

const SEAL = rgb("#3f4346"), DUST = rgb("#5a534b"), CAST = rgb("#8b8d8c"), IRON = rgb("#4a4541"), BLACK = rgb("#222427"), RUST = rgb("#5a3a28"), STEEL = rgb("#9fa3a5"), ZINC = rgb("#b9b08c"), LINE = rgb("#8d8f88"), OIL = rgb("#17130f");
const PT = new THREE.Color();
/* Underseal: dark, stippled, dusty where the road throws dirt. */
const seal = (p) => { const n = fbm(p, 3.5), g = noise(p.x * 60, p.y * 60, p.z * 60); return mix(mix(SEAL, rgb("#2c2f32"), 0.35 + 0.25 * g), DUST, 0.32 * smooth(0.45, 0.8, n) + 0.05 * g); };
const dirty = (base, k = 0.35) => (p) => { const n = fbm(p, 22); return mix(base, mix(OIL, DUST, noise(p.x * 70, p.y * 70, p.z * 70)), k * smooth(0.35, 0.8, n)); };
const rusty = (base, k = 0.6) => (p) => mix(base, RUST, k * smooth(0.45, 0.75, fbm(p, 30)));
const by = (f) => (s, v, p) => f(p);

/* THE FLOOR'S HEIGHT over the road at (x, z): the cabin pan with its tunnel and its pressed ribs, and the regions ahead of it and behind it, each blended in: a kick over the rear axle and the trunk, a luggage floor, or the open dark of
   an engine bay. `R` = { fl, tunnel, zones: [{ a, b, y, ribs }], sill } worked out once a car. */
function planFloor(S) {
  const { C } = S, fl = S.floor, front = ["front", "across"].includes(C.sits), z = [];
  if (front) z.push({ a: C.xf - 0.31, b: 9, y: 0.76, down: [C.xf + 0.15, C.nose - 0.25, 0.24], dark: true }, { a: C.tail - 1, b: C.xr + 0.33, y: S.kick, ribs: true });
  else if (C.sits === "mid") z.push({ a: C.xf - 0.36, b: 9, y: C.r + 0.13, ribs: true }, { a: C.tail - 1, b: S.x1 + S.M.len + 0.17, y: 0.66, dark: true });
  else z.push({ a: C.xf - 0.36, b: 9, y: C.r + 0.15, ribs: true }, { a: C.xr - 0.13, b: C.xr + 0.33, y: S.kick }, { a: C.tail - 1, b: C.xr - 0.13, y: 0.68, dark: true });
  return { fl, tunnel: front ? 0.135 : 0.075, half: front ? 0.095 : 0.12, zones: z, lip: C.tail + 0.07, sill: C.ride + 0.03, w: C.half - 0.045, bay: C.bay };
}
function floorAt(R, x, z) {
  const az = Math.abs(z), rib = (k, lo, hi) => Math.max(0, Math.cos((x + 0.03) * 2 * Math.PI / k)) ** 3 * smooth(lo, lo + 0.03, az) * (1 - smooth(hi, hi + 0.03, az));
  let cabin = 1, y = R.fl + R.tunnel * (1 - smooth(R.half, R.half + 0.06, az));
  y -= 0.007 * (rib(0.17, 0.21, 0.34) + rib(0.17, 0.45, 0.6));
  for (const q of R.zones) { const w = smooth(q.a - 0.045, q.a + 0.045, x) * (1 - smooth(q.b - 0.09, q.b + 0.09, x)); if (w <= 0) continue; cabin *= 1 - w; const to = q.y - (q.down ? q.down[2] * smooth(q.down[0], q.down[1], x) : 0) - (q.ribs ? 0.006 * Math.max(0, Math.cos(z * 2 * Math.PI / 0.15)) ** 4 : 0); y += (Math.max(to, q.dark ? to : y) - y) * w; }
  const tail = 1 - smooth(R.lip, R.lip + 0.07, x); y += (R.fl + 0.06 - y) * tail;
  const sill = smooth(0.66 * R.w / 0.835, 0.7 * R.w / 0.835, az) * smooth(0.6, 1, cabin);
  return y + (R.sill - y) * sill;
}
const sheet = (F, R, x0, x1, nx, w) => F.surface("coat", nx, 72, (u, v) => { const x = x0 + (x1 - x0) * u, z = -w + 2 * w * v; return v3(x, floorAt(R, x, z), z); }, (u, v, p) => (p.y > 0.6 ? mix(seal(p), OIL, 0.6) : seal(p)), true);

/* AN ASSEMBLY drawn in the Kestrel's places, stood `d` away from them; `wide` stretches it across to this car's track. */
const stand = (F, draw, d, wide = 1) => { const G = new Forge(); draw(G); F.join(G, new THREE.Matrix4().makeScale(1, 1, wide).setPosition(...d)); };

export function buildUnderbody(carId = "citycar") {
  const S = sheetOf(carId), { C, M } = S, F = new Forge(), cast = dirty(CAST, 0.6), iron = rusty(IRON, 0.5), blk = dirty(BLACK, 0.5), R = planFloor(S), frontEngine = C.sits === "front" || C.sits === "across", W = C.bay / 0.6, dyE = S.yc - 0.405, dyF = S.floor - 0.3, dyR = C.r - 0.3;
  /* the pressed floor, in three sheets so its width can follow the wheels; they overlap a little, so no light comes through where they meet */
  const fa = C.xf - C.r - 0.04, fb = C.xr + C.r + 0.04;
  sheet(F, R, fa - 0.02, fb - 0.02, 96, R.w); sheet(F, R, C.nose - 0.1, fa - 0.04, 40, C.bay + 0.03); sheet(F, R, fb + 0.005, C.tail + 0.04, 60, C.bay + 0.05);
  F.surface("coat", 6, 20, (u, v) => v3(C.nose - 0.1 - 0.01 * u, C.ride + 0.1 + (0.56 - C.ride - 0.1) * u, (-1 + 2 * v) * (C.bay + 0.03)), (u, v, p) => mix(seal(p), OIL, 0.6));
  const top = (x) => floorAt(R, x, C.bay * 0.8);
  for (const s of [-1, 1]) {
    /* the inner fenders, down to the arches */
    F.surface("coat", 16, 6, (u, v) => { const x = C.nose - 0.12 + (fa - 0.02 - C.nose + 0.12) * u, y0 = C.ride + 0.195; return v3(x, y0 + Math.max(0.02, top(x) - y0) * v, s * C.bay); }, (u, v, p) => mix(seal(p), OIL, 0.4), s > 0);
    F.surface("coat", 18, 5, (u, v) => { const x = fb - 0.02 + (C.tail + 0.04 - fb + 0.02) * u, y0 = C.ride + 0.165; return v3(x, y0 + Math.max(0.02, top(x) - y0) * v, s * (C.bay + 0.01)); }, (u, v, p) => seal(p), s > 0);
    /* the arches' liners over the wheels */
    for (const x of [C.xf, C.xr]) F.surface("coat", 26, 4, (u, v) => { const a = -0.25 + u * (Math.PI + 0.5); return v3(x + (C.r + 0.05) * Math.cos(a), C.r + (C.r + 0.05) * Math.sin(a), s * (C.bay - 0.01 + (C.half - C.bay) * v)); }, (u, v, p) => mix(seal(p), DUST, 0.35 * noise(p.x * 40, p.y * 40, p.z * 40)), s > 0);
    /* the sill's jacking seam */
    const z = s * (C.half - 0.155), xm = (fa + fb) / 2, y = C.ride + 0.015;
    F.box("coat", [xm, y, z], [fa - fb - 0.12, 0.03, 0.004], (p) => mix(seal(p), DUST, 0.3));
    for (const x of [fa - 0.2, fb + 0.2]) F.box("coat", [x, y - 0.004, z], [0.14, 0.022, 0.012], (p) => rusty(SEAL, 0.7)(p), null, 0.003);
    /* the box rails: folded sheet, spot-welded flanges */
    const rz = frontEngine ? (C.air || M.kind !== "inline" ? Math.min(0.5, C.bay - 0.075) : 0.42 * W) : 0.42 * W, ry = S.yc - 0.08, fx = C.nose - 0.22;
    F.box("coat", [(fx + fa - 0.02) / 2, ry, s * rz], [fx - fa + 0.02, 0.09, 0.075], (p) => seal(p), null, 0.008);
    F.box("coat", [xm, S.floor - 0.013, s * 0.405 * W], [fa - fb - 0.02, 0.034, 0.085], (p) => seal(p), null, 0.006);
    if (frontEngine) F.box("coat", [(fb + C.tail + 0.1) / 2, S.kick - 0.04, s * 0.47 * W], [fb - C.tail - 0.1, 0.075, 0.07], (p) => seal(p), null, 0.007);
    else F.box("coat", [(fb + C.tail + 0.12) / 2, C.r + 0.16, s * (C.bay - 0.05)], [fb - C.tail - 0.12, 0.08, 0.06], (p) => seal(p), null, 0.007);
    for (let k = 0; k < Math.floor((fa - fb - 0.1) / 0.1); k++) F.turn("coat", [[[0, 0], [0.0008, 0.005], [0, 0.0075]]], [fa - 0.06 - k * 0.1, S.floor - 0.0305, s * 0.405 * W], [0, -1, 0], rgb("#26292b"), { seg: 8 });
    for (const x of [fa - 0.35, fb + 0.45]) F.turn("rubber", [[[0, 0], [0.004, 0.018], [0.002, 0.023], [0, 0.024]]], [x, S.floor - 0.008, s * 0.29 * W], [0, -1, 0], rgb("#17181a"), { seg: 16 });
    /* the corners outside the bay, closed over */
    for (const [x0, x1, y1] of [[C.nose - 0.1, C.xf + C.r + 0.02, C.ride + 0.365], [C.xr - C.r - 0.02, C.tail + 0.05, C.ride + 0.325]]) if (Math.abs(x0 - x1) > 0.05) F.surface("coat", 8, 6, (u, v) => v3(x0 + (x1 - x0) * u, y1 - 0.12 * Math.max(0, v - 0.6), s * (C.bay + (C.half - 0.02 - C.bay) * v)), (u, v, p) => mix(seal(p), OIL, 0.45), s > 0);
  }
  /* THE ENGINE, in its own frame (sheets.js E), then its gearbox */
  { const G = new Forge(); ENGINES[M.kind](G, M, cast, iron); extras(G, S); F.join(G, S.E); }
  if (frontEngine) nose(F, S);
  if (C.sits === "front") stand(F, (G) => gearbox(G, cast, iron, C.drive === "awd"), [S.x1 - 1.09, dyE, 0]);
  else if (C.sits === "across") { const G = new Forge(); sideBox(G, cast, C.drive === "awd"); F.join(G, S.E); }
  else { const G = new Forge(); transaxle(G, cast, C.sits === "rear" ? 0.22 : 0.14, C.sits === "rear" ? 0.62 : 0.5); F.join(G, S.E); }
  /* what turns the wheels */
  const backDriven = C.drive !== "fwd", shaftTo = C.xr + (C.axle === "live" ? 0.225 : 0.22);
  if (frontEngine && backDriven) { const from = C.sits === "across" ? C.xf - 0.2 : S.x1 - 0.815; shaft(F, [from, S.yc - 0.004, 0], [shaftTo, C.r + 0.004, 0], iron); }
  if (C.axle === "live") stand(F, (G) => rear(G, iron, blk), [C.xr + 1.18, dyR, 0], W);
  else if (C.axle === "beam") beam(F, S, iron, blk, W);
  else { if (frontEngine) diff(F, S, cast, iron); halfShafts(F, S, C.xr, C.sits === "front" || C.sits === "across" ? 0.115 : 0.13, iron); links(F, S, blk, W); }
  if (C.drive === "awd" || C.drive === "fwd") halfShafts(F, S, C.xf, 0.13, iron);
  /* the front wheels' own */
  stand(F, (G) => front(G, iron, blk, !(C.motor === "i4" && C.sits === "front")), [C.xf - 1.22, dyR * 0.6 + (C.ride - 0.135) * 0.4, 0], W);
  /* the tank, the lines, the hangers' brackets on the body */
  if (C.sits === "front" || C.sits === "across") {
    if (!S.two && C.out === "own") stand(F, (G) => tank(G, blk), [C.xr + 1.18 - (C.axle === "beam" ? 0 : 0.0), S.kick - 0.485, 0], C.axle === "live" ? 1 : 0.95);
    else if (C.out === "own") middleTank(F, S);
    stand(F, (G) => lines(G, C.xf - C.xr - 2.4), [C.xf - 1.22, dyF, 0]);
  } else { saddle(F, S); coolant(F, S); }
  for (const h of [...S.hangmid, ...S.hangrear]) { const y = floorAt(R, h[0], h[2]), t = h[1] + 0.037; if (y - t > 0.03) { const up = Math.min(y, t + 0.3); F.tube("coat", bend([[h[0] + 0.004, t + 0.004, h[2]], [h[0] + 0.03, t + 0.012, h[2]], [h[0] + 0.03, up, h[2]]], 0.012), 0.0048, by(blk), { seg: 8, caps: true }); } }
  const g = F.pour(); g.userData.triangles = F.triangles; return g;
}

/* ---------------------------------------------------------------- the engines, each in its own frame: x from the bell housing to the pulleys, y up from the crank, z toward the exhaust */
const pan = (F, L, w, deepAt, deep = 0.2145) => {
  F.box("coat", [L / 2, -0.08, 0], [L, 0.05, w], (p) => dirty(BLACK, 0.7)(p), null, 0.01);
  F.box("coat", [deepAt, -(deep + 0.09) / 2, 0], [0.24, deep - 0.09, w * 0.95], (p) => dirty(BLACK, 0.7)(p), null, 0.022);
  F.box("coat", [L / 2, -0.058, 0], [L + 0.012, 0.006, w + 0.036], (p) => dirty(BLACK, 0.5)(p));
  const n = Math.round(L / 0.065); for (let k = 0; k <= n; k++) for (const s of [-1, 1]) F.hex("dull", [0.03 + (k * (L - 0.06)) / n, -0.061, s * (w / 2 + 0.01)], [0, -1, 0], 0.005, 0.006, ZINC, { washer: false });
  F.hex("dull", [deepAt - 0.07, -deep, 0.04], [0, -1, 0], 0.0095, 0.009, ZINC);
};
const filterCan = (F, at, dir) => F.turn("paint", [[[0, 0], [0, 0.03], [0.006, 0.037]], [[0.006, 0.037], [0.08, 0.037]], [[0.08, 0.037], [0.083, 0.034], [0.083, 0]]], at, dir, (s) => (s > 0.02 && s < 0.062 ? rgb("#e9e4d6") : rgb("#1f4f8f")), { seg: 24 });
/* The pulleys at the nose, and the belt round them. */
function belts(F, x, cast, off = [0.155, -0.13]) {
  F.turn("dull", [[[0, 0], [0, 0.07], [0.006, 0.074], [0.011, 0.066], [0.016, 0.074], [0.024, 0.072], [0.024, 0.03], [0.024, 0]]], [x + 0.002, -0.005, 0], [1, 0, 0], by(cast), { seg: 30 });
  F.turn("dull", [[[0, 0], [0, 0.05], [0.02, 0.05], [0.02, 0]]], [x + 0.004, off[0], off[1]], [1, 0, 0], by(cast), { seg: 24 });
  const a = v3(x + 0.014, -0.005, 0), b = v3(x + 0.014, off[0], off[1]); for (const s of [-1, 1]) { const d = b.clone().sub(a).normalize(), q = v3(0, -d.z, d.y).multiplyScalar(s); F.tube("rubber", bend([a.clone().addScaledVector(q, 0.07).toArray(), b.clone().addScaledVector(q, 0.05).toArray()]), 0.0065, rgb("#161616"), { seg: 8 }); }
}
const ENGINES = {
  inline(F, M, cast, iron) {
    const L = M.len, m = L / 2;
    F.box("rust", [m, 0.035, 0], [L, 0.2, 0.22], (p) => iron(p), null, 0.012);
    for (let k = 0; k < Math.round(L / 0.1); k++) F.box("rust", [0.03 + k * 0.1, 0.035, 0.113], [0.014, 0.17, 0.012], (p) => iron(p));
    for (let k = 0; k < M.n; k++) F.turn("dull", [[[0, 0], [0.002, 0.019], [0.004, 0.0215], [0, 0.023]]], [0.08 + k * 0.1, 0.055, 0.11], [0, 0, 1], ZINC, { seg: 18 });   // core plugs
    F.box("dull", [m, 0.195, 0.02], [L + 0.01, 0.1, 0.26], (p) => cast(p), null, 0.008); F.box("dull", [m, 0.275, 0.075], [L, 0.055, 0.1], rgb("#5f6467"), null, 0.012);
    pan(F, L, 0.2, 0.13); filterCan(F, [L * 0.6, -0.03, -0.13], [0, -0.55, -0.83]); belts(F, L, cast);
  },
  v(F, M, cast, iron) {
    const L = M.len, m = L / 2, h = M.lean, O = v3(m, 0, 0);
    F.box("rust", [m, -0.015, 0], [L, 0.13, 0.24], (p) => iron(p), null, 0.014);
    for (const s of [-1, 1]) {
      const d = v3(0, Math.cos(h), s * Math.sin(h)), rot = [s * h, 0, 0], at = (k, x = 0) => O.clone().addScaledVector(d, k).add(v3(x, 0, 0)).toArray();
      F.box("rust", at(0.095), [L - 0.01, 0.17, 0.16], (p) => iron(p), rot, 0.01);
      for (let k = 0; k < M.n; k++) { const e = v3(0, -Math.sin(h), s * Math.cos(h)), q = v3((L - (M.n - 1) * M.pitch) / 2 + k * M.pitch, 0, 0).addScaledVector(d, 0.1).addScaledVector(e, 0.08); F.turn("dull", [[[0, 0], [0.002, 0.018], [0.004, 0.0205], [0, 0.022]]], q.toArray(), e.toArray(), ZINC, { seg: 16 }); }
      F.box("dull", at(0.215), [L, 0.085, 0.17], (p) => cast(p), rot, 0.008); F.box("dull", at(0.285), [L - 0.02, 0.06, 0.135], rgb("#5f6467"), rot, 0.016);
    }
    F.box("dull", [m, 0.24, 0], [L * 0.8, 0.09, 0.16], (p) => cast(p), null, 0.02);
    pan(F, L, 0.21, L > 0.5 ? L - 0.15 : 0.14); filterCan(F, [0.09, -0.02, -0.125], [0, -0.75, -0.66]); belts(F, L, cast, [0.12, -0.2]);
  },
  flat(F, M, cast, iron) {
    const L = M.len, m = L / 2; void iron;
    F.box("dull", [m, 0.0, 0], [L, 0.23, 0.24], (p) => cast(p), null, 0.016); F.box("dull", [m, 0.0, 0], [L + 0.004, 0.16, 0.02], (p) => cast(p));
    for (const s of [-1, 1]) {
      for (let k = 0; k < M.n; k++) { const x = (L - (M.n - 1) * M.pitch) / 2 - 0.01 + k * M.pitch; F.turn("dull", [[[0, 0.046], [0.095, 0.046]]], [x, 0, s * 0.115], [0, 0, s], by(cast), { seg: 22 }); for (let i = 0; i < 9; i++) F.turn("dull", [[[0, 0.044], [0, 0.057], [0.003, 0.057], [0.003, 0.044]]], [x, 0, s * (0.124 + i * 0.0095)], [0, 0, s], by(cast), { seg: 22 }); }
      F.box("dull", [m, 0, s * 0.245], [L - 0.01, 0.15, 0.08], (p) => cast(p), null, 0.01); F.box("dull", [m, 0, s * 0.3], [L - 0.03, 0.14, 0.045], rgb("#565b5e"), null, 0.016);
      for (let k = 0; k < 4; k++) F.hex("dull", [0.05 + (k * (L - 0.1)) / 3, -0.05, s * 0.3235], [0, 0, s], 0.0055, 0.006, ZINC, { washer: false });
    }
    F.box("coat", [m, -0.13, 0], [L * 0.7, 0.05, 0.18], (p) => dirty(BLACK, 0.6)(p), null, 0.014); F.hex("dull", [m - 0.05, -0.155, 0.02], [0, -1, 0], 0.0095, 0.009, ZINC);
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) F.hex("dull", [m - L * 0.32 + k * L * 0.128, -0.112, s * 0.1], [0, -1, 0], 0.005, 0.006, ZINC, { washer: false });
    filterCan(F, [L - 0.05, -0.1, -0.05], [0.2, -0.98, 0]); belts(F, L, cast, [0.16, -0.12]);
  },
  /* the rotary: two rotor housings between flat iron plates, long bolts right through */
  rotary(F, M, cast, iron) {
    const L = M.len, lobe = (r) => { const s = new THREE.Shape(); for (let k = 0; k <= 60; k++) { const a = (k / 60) * Math.PI * 2, q = r * (1 - 0.09 * Math.cos(2 * a)), x = q * Math.cos(a), y = q * 1.12 * Math.sin(a); k ? s.lineTo(x, y) : s.moveTo(x, y); } return s; };
    for (const [x, t, f, c] of [[0.045, 0.06, "rust", iron], [0.115, 0.08, "dull", cast], [0.18, 0.05, "rust", iron], [0.245, 0.08, "dull", cast], [0.315, 0.06, "rust", iron]]) F.plate(f, lobe(f === "rust" ? 0.152 : 0.146), t, [x, 0.02, 0], [1, 0, 0], (p) => c(p), { bevel: 0.003 });
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; F.hex("dull", [L - 0.014, 0.02 + 0.13 * (1 - 0.09 * Math.cos(2 * a)) * 1.1 * Math.sin(a), 0.13 * (1 - 0.09 * Math.cos(2 * a)) * Math.cos(a)], [1, 0, 0], 0.0062, 0.007, ZINC, { washer: false }); }
    pan(F, L, 0.19, 0.17, 0.2); filterCan(F, [0.07, 0.12, -0.13], [0, 0.6, -0.8]); belts(F, L, cast, [0.16, -0.1]);
  },
};
/* What feeds a blown or turbo engine and can be seen from here: a turbo's cold pipe going forward, the blower's nose over the pulleys. */
function extras(F, S) {
  const { M, C } = S, L = M.len;
  if (C.air === "blower") { F.box("dull", [L / 2, 0.36, 0], [L * 0.86, 0.13, 0.22], (p) => dirty(CAST, 0.3)(p), null, 0.02); for (let k = 0; k < 7; k++) F.box("dull", [L * 0.12 + k * L * 0.127, 0.36, 0], [0.007, 0.14, 0.23], (p) => dirty(CAST, 0.3)(p)); F.turn("dull", [[[0, 0], [0, 0.045], [0.024, 0.045], [0.024, 0]]], [L + 0.004, 0.36, 0], [1, 0, 0], rgb("#8b8d8c"), { seg: 26 }); }
}
/* THE NOSE: the radiator with its fan and hose; a turbo car's intercooler ahead of it, its two pipes coming back. */
function nose(F, S) {
  const { C } = S, x = C.nose - 0.24, y = S.yc + 0.065, w = Math.min(0.62, C.bay * 1.03);
  F.box("dull", [x, y, 0], [0.04, 0.34, w], (p) => mix(rgb("#26282a"), rgb("#4c5052"), Math.abs(Math.sin(p.z * 420))), null, 0.003);
  F.box("coat", [x, y - 0.178, 0], [0.055, 0.03, w + 0.04], (p) => dirty(BLACK, 0.4)(p), null, 0.006);
  F.tube("rubber", bend([[x - 0.02, y - 0.15, -0.24], [x - 0.07, y - 0.155, -0.24], [x - 0.09, y - 0.05, -0.19], [x - 0.12, y, -0.13]], 0.05), 0.02, rgb("#1a1a1b"), { seg: 14 });
  F.box("coat", [C.nose - 0.12, C.ride + 0.135, 0], [0.09, 0.012, C.bay * 1.9], (p) => dirty(BLACK, 0.4)(p), null, 0.003);
  if (C.air !== "single" && C.air !== "twin") return;
  const ix = x + 0.075, iy = y - 0.075;
  F.box("metal", [ix, iy, 0], [0.055, 0.17, w * 0.74], (p) => mix(rgb("#c9cccd"), rgb("#7d8284"), Math.abs(Math.sin(p.y * 260))), null, 0.004);
  for (const s of [-1, 1]) { F.box("dull", [ix, iy, s * (w * 0.37 + 0.03)], [0.055, 0.15, 0.06], (p) => dirty(CAST, 0.2)(p), null, 0.02); F.tube("metal", bend([[ix, iy, s * (w * 0.37 + 0.05)], [ix, iy, s * (C.bay - 0.05)], [x - 0.12, iy + 0.03, s * (C.bay - 0.05)], [x - 0.24, iy + 0.06, s * (C.bay - 0.1)]], 0.055), 0.026, rgb("#c3c6c7"), { seg: 16, caps: true }); F.turn("rubber", [[[0, 0.03], [0.05, 0.03]]], [x - 0.12, iy + 0.03, s * (C.bay - 0.05)], [-1, 0.2, -s * 0.35], rgb("#1d1e20"), { seg: 16 }); }
}
function gearbox(F, cast, iron, awd = false) {
  const y = 0.405, c = by(cast);
  /* the bell housing, its ribs and bolts, the case, the tailshaft */
  F.turn("dull", [[[0, 0.158], [0.012, 0.162]], [[0.012, 0.162], [0.05, 0.156], [0.14, 0.108], [0.2, 0.088]]], [1.09, y, 0], [-1, 0, 0], c, { seg: 36, oval: [0.86, 0.86] });
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + 0.2, d = v3(0, Math.sin(a), Math.cos(a)), m = new THREE.Matrix4().makeBasis(v3(-1, 0, 0), d, v3(-1, 0, 0).cross(d)); F.add("dull", new THREE.BoxGeometry(0.17, 0.018, 0.006), m.setPosition(1.0, y + d.y * 0.112, d.z * 0.112), (p) => cast(p)); if (k % 2) F.hex("dull", [1.077, y + d.y * 0.146, d.z * 0.146], [-1, 0, 0], 0.007, 0.007, ZINC, { washer: false }); }
  F.box("dull", [0.735, y - 0.012, 0], [0.33, 0.165, 0.15], (p) => cast(p), null, 0.018);
  for (let k = 0; k < 6; k++) F.box("dull", [0.86 - k * 0.05, y - 0.012, 0], [0.007, 0.178, 0.162], (p) => cast(p), null, 0.002);
  F.box("dull", [0.73, y - 0.098, 0], [0.24, 0.01, 0.13], (p) => cast(p), null, 0.003);
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) F.hex("dull", [0.63 + k * 0.05, y - 0.102, s * 0.055], [0, -1, 0], 0.005, 0.0055, ZINC, { washer: false });
  F.hex("dull", [0.6, y - 0.098, 0.02], [0, -1, 0], 0.0105, 0.009, ZINC);
  F.turn("dull", [[[0, 0.07], [0.02, 0.066], [0.26, 0.044], [0.3, 0.044]], [[0.3, 0.044], [0.302, 0.03]]], [0.575, y - 0.002, 0], [-1, 0, 0], c, { seg: 26 });
  /* its mount and crossmember, bolted to the rails */
  F.box("coat", [0.36, 0.312, 0], [0.075, 0.03, 0.62], (p) => dirty(BLACK, 0.5)(p), null, 0.006);
  F.box("rubber", [0.36, 0.338, 0], [0.08, 0.03, 0.1], rgb("#1d1d1e"), null, 0.006);
  for (const s of [-1, 1]) for (const d of [-0.02, 0.02]) F.hex("dull", [0.36 + d, 0.297, s * 0.285], [0, -1, 0], 0.0075, 0.007, ZINC);
  /* all four driven: a transfer case on the back of it, and a shaft forward along the left to the front wheels' own differential */
  if (awd) {
    F.box("dull", [0.44, y - 0.03, -0.06], [0.14, 0.17, 0.22], (p) => cast(p), null, 0.022); for (let k = 0; k < 4; k++) F.box("dull", [0.39 + k * 0.033, y - 0.03, -0.06], [0.006, 0.182, 0.232], (p) => cast(p), null, 0.002);
    F.hex("dull", [0.44, y - 0.117, -0.1], [0, -1, 0], 0.0095, 0.009, ZINC);
    F.turn("rust", [[[0, 0.03], [0.02, 0.018]], [[0.02, 0.018], [0.7, 0.018]], [[0.7, 0.018], [0.72, 0.03], [0.74, 0.03]]], [0.51, y - 0.06, -0.14], [1, -0.03, -0.01], c, { seg: 18 });
    F.box("dull", [1.25, y - 0.09, -0.15], [0.16, 0.13, 0.12], (p) => cast(p), null, 0.03);
  }
  void iron;
}
/* The driveshaft between two places, its joints and the crossed yokes in them. */
function shaft(F, a, b, iron) {
  const d = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), c = by(iron);
  F.turn("rust", [[[0, 0.024], [0.07, 0.024], [0.072, 0.034], [0.09, 0.034]], [[0.09, 0.034], [0.098, 0.031], [L - 0.06, 0.031], [L - 0.05, 0.034]], [[L - 0.05, 0.034], [L - 0.03, 0.034], [L - 0.025, 0.024], [L, 0.024]]], a, d, c, { seg: 24 });
  for (const [k, q] of [[0.05, a], [L - 0.03, a]]) { const p = v3(...q).addScaledVector(d.clone().normalize(), k); for (const w of [[0, 0, 1], [0, 1, 0]]) F.turn("dull", [[[-0.042, 0], [-0.042, 0.013], [0.042, 0.013], [0.042, 0]]], p.toArray(), w, STEEL, { seg: 14 }); }
}
/* A gearbox beside a crosswise engine, in the engine's frame: the case, the final drive behind it, its ribs. */
function sideBox(F, cast, awd) {
  F.turn("dull", [[[0, 0.158], [0.012, 0.162]], [[0.012, 0.162], [0.05, 0.156], [0.12, 0.118]]], [0, 0, 0], [-1, 0, 0], by(cast), { seg: 34, oval: [0.86, 0.86] });
  F.box("dull", [-0.2, -0.02, 0.01], [0.18, 0.2, 0.2], (p) => cast(p), null, 0.03); F.box("dull", [-0.3, -0.01, 0], [0.06, 0.15, 0.15], (p) => cast(p), null, 0.02);
  for (let k = 0; k < 5; k++) F.box("dull", [-0.13 - k * 0.032, -0.02, 0.01], [0.006, 0.212, 0.212], (p) => cast(p), null, 0.002);
  const s = awd ? -1 : 1;   // the final drive is on the cabin's side
  F.turn("dull", [[[-0.09, 0.05], [-0.07, 0.092], [0.03, 0.092], [0.06, 0.055]]], [-0.12, -0.07, s * 0.11], [1, 0, 0], by(cast), { seg: 28 });
  F.hex("dull", [-0.2, -0.12, 0.03], [0, -1, 0], 0.0105, 0.009, ZINC); for (let k = 0; k < 7; k++) F.hex("dull", [-0.115 - k * 0.028, -0.121, k % 2 ? 0.1 : -0.075], [0, -1, 0], 0.005, 0.006, ZINC, { washer: false });
  if (awd) { F.box("dull", [0.06, -0.06, -0.2], [0.2, 0.13, 0.15], (p) => cast(p), null, 0.026); F.turn("dull", [[[0, 0.055], [0.05, 0.042], [0.09, 0.034]]], [0.1, -0.03, -0.26], [0, 0.05, -1], by(cast), { seg: 22 }); }
}
/* A transaxle behind (or ahead of) a middle or rear engine: `at` how far from the engine's face the wheels' axis is, `len` how long it is. */
function transaxle(F, cast, at, len) {
  const c = by(cast);
  F.turn("dull", [[[0, 0.158], [0.012, 0.162]], [[0.012, 0.162], [0.04, 0.156], [at * 0.8, 0.125]]], [0, 0, 0], [-1, 0, 0], c, { seg: 36, oval: [0.86, 0.86] });
  F.box("dull", [-at, -0.03, 0], [0.2, 0.2, 0.22], (p) => cast(p), null, 0.03);
  for (const s of [-1, 1]) { F.turn("dull", [[[0, 0.085], [0.012, 0.085], [0.03, 0.05]]], [-at, -0.035, s * 0.108], [0, 0, s], c, { seg: 26 }); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; F.hex("dull", [-at + 0.072 * Math.cos(a), -0.035 + 0.072 * Math.sin(a), s * 0.118], [0, 0, s], 0.005, 0.006, ZINC, { washer: false }); } }
  F.box("dull", [-at - (len - at) / 2, -0.015, 0], [len - at, 0.15, 0.15], (p) => cast(p), null, 0.022);
  for (let k = 0; k < 7; k++) F.box("dull", [-at - 0.08 - k * (len - at - 0.1) / 7, -0.015, 0], [0.006, 0.163, 0.163], (p) => cast(p), null, 0.002);
  for (const k of [-0.3, 0.3]) F.box("dull", [-at + 0.0, -0.133, k * 0.3], [0.17, 0.012, 0.005], (p) => cast(p));
  F.hex("dull", [-at, -0.13, 0.03], [0, -1, 0], 0.0105, 0.009, ZINC); F.hex("dull", [-at - (len - at) * 0.6, -0.09, 0], [0, -1, 0], 0.0095, 0.009, ZINC);
  F.turn("dull", [[[0, 0.055], [0.02, 0.05], [0.03, 0]]], [-len, -0.015, 0], [-1, 0, 0], c, { seg: 22 });
}
/* THE DIFFERENTIAL of a car whose rear wheels are sprung alone, hung in its frame. */
function diff(F, S, cast, iron) {
  const { C } = S, X = C.xr, Y = C.r;
  F.add("dull", new THREE.SphereGeometry(0.105, 26, 18).scale(1, 0.95, 1.02), new THREE.Matrix4().setPosition(X, Y, 0), (p) => cast(p));
  F.box("dull", [X - 0.085, Y, 0], [0.05, 0.17, 0.2], (p) => cast(p), null, 0.02); for (let k = -3; k <= 3; k++) F.box("dull", [X - 0.118, Y, k * 0.024], [0.03, 0.14 - Math.abs(k) * 0.012, 0.005], (p) => cast(p));
  F.turn("dull", [[[0, 0.07], [0.05, 0.055], [0.1, 0.043]], [[0.1, 0.043], [0.112, 0.05], [0.125, 0.05], [0.125, 0.02]]], [X + 0.09, Y + 0.004, 0], [1, 0, 0], by(cast), { seg: 24 });
  F.hex("dull", [X - 0.08, Y - 0.088, 0.03], [0, -1, 0], 0.0095, 0.008, ZINC); void iron;
}
/* A shaft from the middle to each wheel, with a pleated boot at both joints. */
function halfShafts(F, S, X, z0, iron) {
  const Y = S.C.r, z1 = S.C.bay + 0.03;
  for (const s of [-1, 1]) {
    F.turn("rust", [[[z0, 0.043], [z0 + 0.035, 0.046]], [[z1 - 0.035, 0.046], [z1 + 0.02, 0.05]]], [X, Y, 0], [0, 0, s], by(iron), { seg: 22 });
    F.turn("dull", [[[z0 + 0.03, 0.014], [z1 - 0.03, 0.014]]], [X, Y, 0], [0, 0, s], by(rusty(STEEL, 0.4)), { seg: 16 });
    for (const [a, d] of [[z0 + 0.035, 1], [z1 - 0.035, -1]]) F.turn("rubber", [Array.from({ length: 13 }, (_, k) => [a + d * k * 0.0065, 0.044 - k * 0.0021 + (k % 2 ? 0 : 0.005)]).sort((p, q) => p[0] - q[0])], [X, Y, 0], [0, 0, s], rgb("#1b1b1c"), { seg: 20 });
  }
}
/* EACH REAR WHEEL SPRUNG ALONE: a folded cross frame, a lower arm and a toe link a side, the coil over its damper, the bar between them. */
function links(F, S, blk, W) {
  const { C } = S, X = C.xr, Y = C.r, b = C.bay, own = C.sits === "front" || C.sits === "across", yl = Y - 0.085 + (own ? 0 : 0.03), fr = own ? [0.2, -0.17] : [0.17, -0.2];
  for (const d of fr) { F.box("coat", [X + d, yl + 0.028, 0], [0.05, 0.05, b * 1.06], (p) => dirty(BLACK, 0.45)(p), null, 0.01); for (const s of [-1, 1]) F.hex("dull", [X + d, yl + 0.002, s * b * 0.48], [0, -1, 0], 0.0095, 0.008, ZINC); }
  for (const s of [-1, 1]) {
    F.box("coat", [X, yl + 0.03, s * b * 0.53], [fr[0] - fr[1], 0.045, 0.045], (p) => dirty(BLACK, 0.45)(p), null, 0.009);
    const arm = new THREE.Shape(); arm.moveTo(-0.13, 0); arm.lineTo(0.1, 0); arm.lineTo(0.035, 0.24); arm.absarc(0, 0.245, 0.03, 0, Math.PI, false); arm.closePath(); const hole = new THREE.Path(); hole.moveTo(-0.075, 0.035); hole.lineTo(0.05, 0.035); hole.lineTo(0.01, 0.17); hole.lineTo(-0.02, 0.17); hole.closePath(); arm.holes.push(hole);
    F.add("coat", new THREE.ExtrudeGeometry(arm, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }), new THREE.Matrix4().makeBasis(v3(1, 0, 0), v3(0, 0.02, s), v3(0, 1, 0)).setPosition(X + 0.01, yl - 0.012, s * (b * 0.57)), (p) => dirty(BLACK, 0.45)(p));
    for (const d of [-0.11, 0.09]) { F.turn("rubber", [[[-0.022, 0.006], [-0.022, 0.018], [0.022, 0.018], [0.022, 0.006]]], [X + d, yl, s * b * 0.57], [1, 0, 0], rgb("#1a1a1a"), { seg: 16 }); F.hex("dull", [X + d + (d > 0 ? 0.024 : -0.024), yl, s * b * 0.57], [Math.sign(d), 0, 0], 0.0085, 0.008, ZINC); }
    F.tube("coat", bend([[X - 0.16, yl + 0.02, s * b * 0.5], [X - 0.14, yl + 0.005, s * (b + 0.03)]]), 0.011, by(blk), { seg: 12, caps: true });
    /* the coil over its damper */
    const a0 = v3(X - 0.045, yl + 0.01, s * (b * 0.57 + 0.17)), ad = v3(-0.03, 0.34, -s * 0.05).normalize(), M = facing(a0.clone().addScaledVector(ad, 0.1), ad);
    F.turn("coat", [[[0, 0], [0, 0.022], [0.1, 0.022]], [[0.1, 0.022], [0.101, 0.052], [0.108, 0.052], [0.11, 0.02]], [[0.11, 0.013], [0.3, 0.013]]], a0.toArray(), ad.toArray(), (q, v, p) => dirty(rgb("#33383d"), 0.3)(p), { seg: 20 });
    const coil = []; for (let k = 0; k <= 130; k++) { const u = k / 130, th = u * Math.PI * 2 * 4.8; coil.push(v3(0.046 * Math.cos(th), 0.046 * Math.sin(th), 0.012 + 0.17 * u).applyMatrix4(M)); } F.tube("coat", coil, 0.0062, (q, v, p) => dirty(rgb("#2d3033"), 0.3)(p), { seg: 9 });
    F.turn("rust", [[[0, 0.04], [0.004, 0.12]], [[0.004, 0.12], [0.012, 0.12], [0.012, 0.05]]], [X, Y, s * (b + 0.0)], [0, 0, s], (q, v, p) => rusty(IRON, 0.5)(p), { seg: 26 });
  }
  F.tube("coat", bend([[X - 0.02, yl + 0.02, -b * 0.93], [X - 0.24, yl + 0.02, -b * 0.88], [X - 0.255, yl + 0.02, -b * 0.75], [X - 0.255, yl + 0.02, b * 0.75], [X - 0.24, yl + 0.02, b * 0.88], [X - 0.02, yl + 0.02, b * 0.93]], 0.04), 0.0095, by(blk), { seg: 12, caps: true }); void W;
}
/* A FRONT-DRIVEN CAR'S REAR AXLE: a twisting beam on two trailing arms, a coil and a damper a side. */
function beam(F, S, iron, blk, W) {
  const { C } = S, X = C.xr, Y = C.r, b = C.bay, bx = X + 0.16;
  F.add("coat", new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-0.035, -0.03); s.lineTo(0, 0.032); s.lineTo(0.035, -0.03); s.lineTo(0.027, -0.03); s.lineTo(0, 0.018); s.lineTo(-0.027, -0.03); s.closePath(); return s; })(), { depth: b * 1.7, bevelEnabled: false }), new THREE.Matrix4().setPosition(bx, Y - 0.03, -b * 0.85), (p) => dirty(BLACK, 0.45)(p));
  for (const s of [-1, 1]) {
    F.tube("coat", bend([[X + 0.38, S.floor - 0.02, s * b * 0.8], [bx, Y - 0.03, s * b * 0.84], [X, Y - 0.01, s * b * 0.9]], 0.1), 0.027, by(blk), { seg: 18, caps: true });
    F.turn("rubber", [[[-0.035, 0.008], [-0.035, 0.034], [0.035, 0.034], [0.035, 0.008]]], [X + 0.39, S.floor - 0.02, s * b * 0.8], [0, 0, 1], rgb("#1a1a1a"), { seg: 20 });
    F.turn("rust", [[[0, 0.04], [0.004, 0.115]], [[0.004, 0.115], [0.012, 0.115], [0.012, 0.05]]], [X, Y, s * b], [0, 0, s], by(iron), { seg: 26 });
    const coil = []; for (let k = 0; k <= 120; k++) { const u = k / 120, th = u * Math.PI * 2 * 4.4; coil.push(v3(X + 0.01 + 0.05 * Math.cos(th), Y + 0.03 + 0.15 * u, s * b * 0.78 + 0.05 * Math.sin(th))); } F.tube("coat", coil, 0.0066, (q, v, p) => dirty(rgb("#2d3033"), 0.3)(p), { seg: 9 });
    F.turn("coat", [[[0, 0], [0, 0.023], [0.15, 0.023]], [[0.15, 0.023], [0.152, 0.028], [0.3, 0.028]]], [X - 0.09, Y - 0.05, s * b * 0.86], [-0.05, 1, -s * 0.08], (q, v, p) => dirty(rgb("#30353a"), 0.4)(p), { seg: 20 });
  }
  void W;
}
function rear(F, iron, blk) {
  const X = -1.18, Y = 0.3;
  /* the live axle: tubes, the differential with its finned cover, brake backing plates */
  F.turn("rust", [[[-0.62, 0.036], [-0.14, 0.036], [-0.11, 0.05]], [[0.11, 0.05], [0.14, 0.036], [0.62, 0.036]]], [X, Y, 0], [0, 0, 1], by(iron), { seg: 22 });
  F.add("rust", new THREE.SphereGeometry(0.118, 28, 20).scale(0.92, 0.98, 1.02), new THREE.Matrix4().setPosition(X, Y, 0), (p) => iron(p));
  F.turn("dull", [[[0, 0.112], [0.01, 0.112]], [[0.01, 0.112], [0.02, 0.1], [0.05, 0.075], [0.056, 0.03], [0.057, 0]]], [X - 0.075, Y, 0], [-1, 0, 0], by(dirty(CAST, 0.5)), { seg: 30 });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; F.hex("dull", [X - 0.084, Y + 0.103 * Math.sin(a), 0.103 * Math.cos(a)], [-1, 0, 0], 0.0062, 0.006, ZINC, { washer: false }); }
  for (let k = -3; k <= 3; k++) F.box("dull", [X - 0.122, Y, k * 0.018], [0.03, 0.12 - Math.abs(k) * 0.016, 0.004], (p) => dirty(CAST, 0.5)(p));
  F.turn("rust", [[[0, 0.062], [0.05, 0.05], [0.1, 0.04]], [[0.1, 0.04], [0.112, 0.05], [0.125, 0.05], [0.125, 0.02]]], [X + 0.1, Y + 0.004, 0], [1, 0.03, 0], by(iron), { seg: 24 });
  for (const s of [-1, 1]) {
    F.turn("rust", [[[0, 0.04], [0.004, 0.125]], [[0.004, 0.125], [0.012, 0.125], [0.012, 0.05]]], [X, Y, s * 0.6], [0, 0, s], by(iron), { seg: 28 });
    /* lower trailing arm with its bushes */
    const a = [X + 0.02, Y - 0.062, s * 0.43], b = [-0.6, 0.262, s * 0.405];
    F.tube("coat", bend([a, b]), 0.019, by(blk), { seg: 16 });
    for (const q of [a, b]) { F.turn("coat", [[[-0.024, 0.014], [-0.024, 0.029], [0.024, 0.029], [0.024, 0.014]]], q, [0, 0, 1], by(blk), { seg: 20 }); F.turn("rubber", [[[-0.028, 0.006], [-0.028, 0.02], [0.028, 0.02], [0.028, 0.006]]], q, [0, 0, 1], rgb("#1a1a1a"), { seg: 16 }); F.hex("dull", [q[0], q[1], q[2] + s * 0.032], [0, 0, s], 0.0095, 0.009, ZINC); }
    F.box("rust", [X, Y - 0.042, s * 0.43], [0.06, 0.05, 0.05], (p) => iron(p), null, 0.005);
    /* the coil on its seat, and the damper behind */
    F.turn("rust", [[[0, 0.03], [0.004, 0.066], [0.01, 0.068], [0.012, 0.04]]], [X + 0.025, Y + 0.03, s * 0.355], [0, 1, 0], by(iron), { seg: 26 });
    const coil = []; for (let k = 0; k <= 150; k++) { const u = k / 150, th = u * Math.PI * 2 * 4.6, y = Y + 0.045 + 0.145 * u; coil.push(v3(X + 0.025 + 0.054 * Math.cos(th), y, s * 0.355 + 0.054 * Math.sin(th))); }
    F.tube("coat", coil, 0.0066, (q, v, p) => dirty(rgb("#2d3033"), 0.3)(p), { seg: 9 });
    const d0 = v3(X - 0.085, Y - 0.05, s * 0.47), dd = v3(-0.05, 0.27, -s * 0.06).normalize();
    F.turn("coat", [[[0, 0], [0, 0.024], [0.012, 0.026]], [[0.012, 0.026], [0.15, 0.026]], [[0.15, 0.026], [0.152, 0.03], [0.3, 0.03]]], d0, dd, (q, v, p) => (q < 0.15 ? dirty(rgb("#3b4046"), 0.4)(p) : dirty(rgb("#26282a"), 0.3)(p)), { seg: 22 });
    F.turn("rubber", [[[-0.02, 0.006], [-0.02, 0.02], [0.02, 0.02], [0.02, 0.006]]], d0, [0, 0, 1], rgb("#1a1a1a"), { seg: 16 }); F.hex("dull", [d0.x, d0.y, d0.z + s * 0.022], [0, 0, s], 0.009, 0.008, ZINC);
  }
  /* the Panhard rod and the sway bar */
  F.tube("coat", bend([[X - 0.15, 0.285, -0.44], [X - 0.15, 0.375, 0.43]]), 0.013, by(blk), { seg: 14 });
  F.tube("coat", bend([[X - 0.02, 0.215, -0.5], [X + 0.2, 0.235, -0.5], [X + 0.225, 0.235, -0.44], [X + 0.225, 0.235, 0.44], [X + 0.2, 0.235, 0.5], [X - 0.02, 0.215, 0.5]], 0.04), 0.0095, by(blk), { seg: 12, caps: true });
}
function front(F, iron, blk, slim = false) {
  const X = 1.22;
  /* the crossmember under the engine, the steering rack ahead of it */
  if (!slim) { F.box("coat", [X - 0.085, 0.245, 0], [0.105, 0.06, 0.62], (p) => dirty(BLACK, 0.45)(p), null, 0.014); F.box("coat", [X - 0.085, 0.272, 0], [0.13, 0.012, 0.7], (p) => dirty(BLACK, 0.45)(p), null, 0.003); }
  else { F.box("coat", [X - 0.085, 0.25, 0], [0.085, 0.05, 0.3], (p) => dirty(BLACK, 0.45)(p), null, 0.014); for (const s of [-1, 1]) { F.tube("coat", bend([[X - 0.085, 0.25, s * 0.13], [X - 0.085, 0.262, s * 0.24], [X - 0.085, 0.31, s * 0.45]], 0.09), 0.0165, by(blk), { seg: 14, caps: true }); F.hex("dull", [X - 0.085, 0.2245, s * 0.115], [0, -1, 0], 0.0095, 0.008, ZINC); } }   // two slim legs, so the headers have their way down
  F.turn("dull", [[[-0.3, 0.019], [0.3, 0.019]]], [X - 0.175, 0.275, 0], [0, 0, 1], by(dirty(CAST, 0.5)), { seg: 18 });
  F.turn("dull", [[[0, 0.03], [0.09, 0.03], [0.095, 0.02], [0.13, 0.012]]], [X - 0.175, 0.27, -0.2], [-0.4, 0.85, 0], by(dirty(CAST, 0.5)), { seg: 18 });
  for (const s of [-1, 1]) {
    F.turn("rubber", Array.from({ length: 1 }, () => Array.from({ length: 23 }, (_, k) => [0.3 + k * 0.0045, 0.021 + (k % 2 ? 0.011 : 0) - k * 0.0003])), [X - 0.175, 0.275, 0], [0, 0, s], rgb("#1b1b1c"), { seg: 20 });
    F.tube("dull", bend([[X - 0.175, 0.275, s * 0.4], [X - 0.165, 0.27, s * 0.615]]), 0.0085, by(iron), { seg: 12 });
    F.add("rust", new THREE.SphereGeometry(0.021, 16, 12), new THREE.Matrix4().setPosition(X - 0.165, 0.27, s * 0.62), (p) => iron(p));
    /* the lower arm: a pressed track arm and the tension rod to the front */
    const arm = new THREE.Shape(); arm.moveTo(0, -0.03); arm.lineTo(0.12, -0.036); arm.lineTo(0.33, -0.022); arm.absarc(0.335, 0, 0.022, -Math.PI / 2, Math.PI / 2, false); arm.lineTo(0.12, 0.036); arm.lineTo(0, 0.03); arm.absarc(0, 0, 0.03, Math.PI / 2, (3 * Math.PI) / 2, false);
    F.add("coat", new THREE.ExtrudeGeometry(arm, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 1 }), new THREE.Matrix4().makeBasis(v3(0, -0.02, s), v3(s, 0, 0), v3(0, 1, 0.02 * s)).setPosition(X, 0.222, s * 0.3), (p) => dirty(BLACK, 0.45)(p));
    F.add("rust", new THREE.SphereGeometry(0.026, 18, 12), new THREE.Matrix4().setPosition(X, 0.232, s * 0.635), (p) => iron(p));
    F.tube("rust", bend([[X + 0.02, 0.222, s * 0.5], [1.66, 0.262, s * 0.4], [1.7, 0.265, s * 0.4]], 0.05), 0.0105, by(iron), { seg: 12, caps: true });
    F.box("coat", [1.7, 0.275, s * 0.4], [0.02, 0.07, 0.06], (p) => dirty(BLACK, 0.4)(p), null, 0.003);
    /* the strut */
    F.turn("coat", [[[0, 0.027], [0.24, 0.027]], [[0.24, 0.027], [0.243, 0.062], [0.25, 0.064], [0.252, 0.02]]], [X, 0.3, s * 0.6], [0, 1, -s * 0.13], by(blk), { seg: 22 });
    /* the sway bar's arm and link */
    F.tube("coat", bend([[1.52, 0.262, 0], [1.52, 0.262, s * 0.47], [1.3, 0.245, s * 0.52]], 0.05), 0.0105, by(blk), { seg: 12, caps: true });
    F.box("rubber", [1.52, 0.262, s * 0.34], [0.036, 0.034, 0.03], rgb("#1a1a1a"), null, 0.006);
  }
}
function tank(F, blk) {
  /* the fuel tank on the left, its seam and straps, and the spare's well behind it */
  const c = (p) => dirty(rgb("#2c2f31"), 0.55)(p), q = [-1.62, 0.392, -0.2];
  F.box("coat", q, [0.42, 0.15, 0.56], c, null, 0.03); F.box("coat", [q[0], q[1] + 0.004, q[2]], [0.448, 0.005, 0.588], c);
  for (const z of [-0.36, -0.06]) { F.box("dull", [q[0], q[1] - 0.077, z], [0.43, 0.0025, 0.028], (p) => rusty(STEEL, 0.5)(p)); for (const s of [-1, 1]) { F.box("dull", [q[0] + s * 0.2145, q[1] + 0.01, z], [0.0025, 0.17, 0.028], (p) => rusty(STEEL, 0.5)(p)); } F.hex("dull", [q[0] + 0.224, q[1] + 0.04, z], [0, -1, 0], 0.007, 0.007, ZINC); }
  for (const x of [-1.72, -1.55]) F.box("coat", [x, q[1] - 0.0755, -0.21], [0.05, 0.006, 0.18], c, null, 0.0025);
  F.hex("dull", [-1.5, q[1] - 0.075, -0.21], [0, -1, 0], 0.0095, 0.008, ZINC);
  F.tube("rubber", bend([[-1.7, 0.42, -0.46], [-1.7, 0.44, -0.56], [-1.68, 0.5, -0.6]], 0.03), 0.021, rgb("#1a1a1b"), { seg: 12 });
  void blk;
}
/* A tank between two cans, behind the axle; and one across the car behind the seats, ahead of a middle or rear engine. */
function box4(F, q, sz) { const c = (p) => dirty(rgb("#2c2f31"), 0.55)(p); F.box("coat", q, sz, c, null, 0.03); F.box("coat", [q[0], q[1] + 0.004, q[2]], [sz[0] + 0.028, 0.005, sz[2] + 0.028], c); }
function middleTank(F, S) {
  const { C } = S, x0 = C.xr - (C.axle === "live" ? 0.17 : 0.31), x1 = C.tail + 0.14, w = 2 * (Math.abs(S.cans[0].z) - 0.17), q = [(x0 + x1) / 2, S.kick - 0.085, 0], sz = [x0 - x1, 0.14, Math.max(0.22, w)];
  if (sz[0] < 0.16) return; box4(F, q, sz);
  for (const s of [-1, 1]) { const z = s * sz[2] * 0.28; F.box("dull", [q[0], q[1] - 0.072, z], [sz[0] + 0.01, 0.0025, 0.026], (p) => rusty(STEEL, 0.5)(p)); for (const d of [-1, 1]) F.box("dull", [q[0] + d * (sz[0] / 2 + 0.0045), q[1] + 0.01, z], [0.0025, 0.16, 0.026], (p) => rusty(STEEL, 0.5)(p)); }
  F.hex("dull", [q[0], q[1] - 0.07, 0], [0, -1, 0], 0.0095, 0.008, ZINC);
}
function saddle(F, S) {
  const { C } = S, x = C.sits === "mid" ? S.x1 + S.M.len + 0.3 : C.xf - 0.18, y = C.sits === "mid" ? S.floor + 0.03 : C.r + 0.07; box4(F, [x, y, 0], [C.sits === "mid" ? 0.2 : 0.34, 0.13, C.bay * 1.5]);
  for (const s of [-1, 1]) F.box("dull", [x, y - 0.0665, s * C.bay * 0.45], [C.sits === "mid" ? 0.21 : 0.35, 0.0025, 0.03], (p) => rusty(STEEL, 0.5)(p)); F.hex("dull", [x, y - 0.065, 0], [0, -1, 0], 0.0095, 0.008, ZINC);
}
/* The long way round: water pipes from the nose to an engine behind the seats, the shifter's cables beside them, and the radiator they feed. */
function coolant(F, S) {
  const { C } = S, y = S.floor + 0.02, xa = C.xf + 0.36, xb = S.x1 + (C.sits === "mid" ? S.M.len + 0.05 : 0.2);
  if (C.sits === "mid") { for (const s of [-1, 1]) F.tube("dull", bend([[xa, y + 0.02, s * 0.2], [C.xf - 0.36, y, s * 0.05], [xb + 0.25, y, s * 0.05], [xb, y + 0.1, s * 0.12]], 0.12), 0.019, (q, v, p) => dirty(rgb("#a6a9aa"), 0.45)(p), { seg: 16, caps: true }); const x = C.nose - 0.26; F.box("dull", [x, S.yc + 0.05, 0], [0.04, 0.3, C.bay], (p) => mix(rgb("#26282a"), rgb("#4c5052"), Math.abs(Math.sin(p.z * 420))), [0, 0, -0.35], 0.003); }
  for (const k of [0, 1]) F.tube("rubber", bend([[C.xf - 0.5, y + 0.03, -0.012 + k * 0.024], [xb + 0.2, y + 0.03, -0.012 + k * 0.024], [xb, y + 0.08, 0.02 + k * 0.03]], 0.1), 0.006, rgb("#1b1b1b"), { seg: 8 });
  for (let k = 0; k < 5; k++) F.box("dull", [C.xf - 0.55 - k * 0.3 * ((C.xf - xb) / 1.9), y - 0.022, 0], [0.03, 0.006, 0.17], (p) => rusty(STEEL, 0.4)(p), null, 0.002);
  F.box("coat", [C.nose - 0.12, C.ride + 0.12, 0], [0.09, 0.012, C.bay * 1.9], (p) => dirty(BLACK, 0.4)(p), null, 0.003);
}
function lines(F, more = 0) {   // `more`: how much longer than the Kestrel's its wheelbase is
  /* brake and fuel lines clipped along the left of the tunnel, a brake cable each side */
  [0, 1, 2].forEach((k) => {
    const z = -0.19 - k * 0.017, y = 0.291 - 0.0005 * k;
    F.tube("dull", bend([[1.0, 0.42, z - 0.05], [0.93, 0.32, z], [0.84, y, z], [-0.7 - more, y, z], [-0.86 - more, 0.36, z], [-0.98 - more, 0.462, z], [-1.36 - more, 0.465, z - 0.02 * k]], 0.045), 0.0036, k === 2 ? rgb("#6e8f6a") : LINE, { seg: 8 });
  });
  for (let k = 0; k < 6 + Math.round(more / 0.27); k++) F.box("rubber", [0.72 - k * 0.27, 0.289, -0.207], [0.018, 0.013, 0.056], rgb("#d8d4c6"), null, 0.003);
  for (const s of [-1, 1]) F.tube("rubber", bend([[-0.2 - more, 0.31, s * 0.03], [-0.5 - more, 0.285, s * 0.2], [-0.8 - more, 0.29, s * 0.34], [-1.12 - more, 0.27, s * 0.56]], 0.12), 0.0055, rgb("#1b1b1b"), { seg: 8 });
}

/* THE HERO'S BODY, OPENED BELOW: the model's flat underside and its own exhaust tips taken out, so the floor and the parts here can stand in their place. Its other shapes are the car's own, untouched. */
export function openBelly(node, carId = "citycar") {
  const S = sheetOf(carId), { C } = S, x0 = C.tail + 0.1, x1 = C.nose - 0.12, low = C.ride + 0.135, half = C.half;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), M = new THREE.Matrix4();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const name = (o.userData.finish ?? o.material?.name ?? "").replace(/\.\d+$/, ""), g = o.geometry, ix = g.index, p = g.attributes.position, keep = [];
    M.multiplyMatrices(inv, o.matrixWorld);
    for (let k = 0; k < ix.count; k += 3) {
      const t = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)]; a.fromBufferAttribute(p, t[0]).applyMatrix4(M); b.fromBufferAttribute(p, t[1]).applyMatrix4(M); c.fromBufferAttribute(p, t[2]).applyMatrix4(M);
      const m = a.clone().add(b).add(c).divideScalar(3); n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      const inside = /^(Leather|Alu|Dark|Screen)$/.test(name) && Math.min(a.y, b.y, c.y) < S.floor + 0.02 && Math.abs(m.z) < half - 0.1 && m.x < C.xf && m.x > C.xr - 0.3;   // an open car's seats, which reach below its floor
      const wide = name === "Under" && Math.min(Math.abs(a.z), Math.abs(b.z), Math.abs(c.z)) < C.bay && m.x > x0 && m.x < x1;   // the plain bay over each pair of wheels
      const small = Math.max(a.distanceTo(b), b.distanceTo(c)) < Math.max(0.13, 4 * C.tipR);
      const tip = C.out === "side" ? /^(Chrome|Gap)$/.test(name) && Math.abs(m.z) > half - 0.03 && Math.abs(m.y - C.tipY) < 0.07 && m.x < C.xf - C.r && m.x > C.xr + C.r - 0.05 : /^(Chrome|Gap)$/.test(name) && m.x < C.tail + 0.1 && small && (C.tips.some((z) => Math.hypot(m.y - C.tipY, m.z - z) < C.tipR * 1.6) || (Math.abs(m.z) < 0.14 && Math.abs(m.y - C.tipY - 0.04) < 0.07));
      const diffuser = name === "Satin" && m.y < C.tipY + 0.06 && m.x < C.tail + 0.32 && m.x > C.tail + 0.03 && Math.abs(m.z) < C.bay + 0.05;
      const belly = (name === "Under" || name === "Clad" || name === "Satin") && n.y < -0.6 && m.y < low && Math.abs(m.z) < half - 0.055 && m.x > x0 && m.x < x1;
      const wheel = Math.min(Math.hypot(m.x - C.xf, m.y - C.r), Math.hypot(m.x - C.xr, m.y - C.r)) < 0.17, rag = /^(Under|Clad|Satin|Gap)$/.test(name) && !wheel && m.y < 0.6 && Math.abs(m.z) < (name === "Under" ? half - 0.03 : half - 0.06) && m.x > x0 + 0.02 && m.x < x1 - 0.02;   // what the cut leaves hanging
      const lining = name === "" && Math.max(Math.abs(a.z), Math.abs(b.z), Math.abs(c.z)) < half - 0.03 && m.y < C.ride + 0.09 && m.x < C.xf - C.r && m.x > C.xr + C.r;   // the painted sill's inner face
      const chin = name === "" && n.y < -0.5 && m.y < 0.6 && (m.x > C.xf + C.r ? m.x < C.nose - 0.09 : m.x < C.xr - C.r && m.x > C.tail + 0.09) && Math.abs(m.z) < C.bay + 0.05;   // a painted bumper's own floor, behind its edge
      if (!tip && !lining && !chin && !inside && !diffuser && !belly && !wide && !rag) keep.push(...t);
    }
    if (keep.length !== ix.count) { const q = g.clone(); q.setIndex(keep); o.geometry = q; }
  });
  return node;
}
void PT;
