/* =====================================================================
   UNDER THE CAR (Jay, 26 December 2026: "detailed models"): what a player sees from below with the car on the lift, built in code round the exhaust's own places (exhaustparts.js SHEETS). The Kestrel is a front-engined,
   rear-driven car on a live axle: engine and gearbox, driveshaft, the axle on its trailing arms, coils and dampers, the front struts and arms, rails, tank and lines. Drawn only on the lift, never on the road, so it has the
   garage's budget and not the drive's (CAR-DESIGN.md section 11).
   ===================================================================== */
import * as THREE from "three";
import { Forge, bend, v3, rgb, mix, smooth, fbm, noise, facing } from "./forge.js";

const SEAL = rgb("#3f4346"), DUST = rgb("#5a534b"), CAST = rgb("#8b8d8c"), IRON = rgb("#4a4541"), BLACK = rgb("#222427"), RUST = rgb("#5a3a28"), STEEL = rgb("#9fa3a5"), ZINC = rgb("#b9b08c"), LINE = rgb("#8d8f88"), OIL = rgb("#17130f");
const PT = new THREE.Color();
/* Underseal: dark, stippled, dusty where the road throws dirt. */
const seal = (p) => { const n = fbm(p, 3.5), g = noise(p.x * 60, p.y * 60, p.z * 60); return mix(mix(SEAL, rgb("#2c2f32"), 0.35 + 0.25 * g), DUST, 0.32 * smooth(0.45, 0.8, n) + 0.05 * g); };
const dirty = (base, k = 0.35) => (p) => { const n = fbm(p, 22); return mix(base, mix(OIL, DUST, noise(p.x * 70, p.y * 70, p.z * 70)), k * smooth(0.35, 0.8, n)); };
const rusty = (base, k = 0.6) => (p) => mix(base, RUST, k * smooth(0.45, 0.75, fbm(p, 30)));
const by = (f) => (s, v, p) => f(p);

/* THE FLOOR'S HEIGHT over the road at (x, z): the cabin pan with its tunnel and its pressed ribs, the kick over the rear axle and the boot, the bay's dark roof in front. */
const FLOOR = 0.3, KICK = 0.485, BAY = 0.76;
function floorAt(x, z) {
  const az = Math.abs(z), front = smooth(0.86, 0.95, x), back = 1 - smooth(-0.94, -0.76, x), tail = 1 - smooth(-2.05, -1.98, x);
  let y = FLOOR + 0.135 * (1 - smooth(0.095, 0.155, az)) * (1 - back * 0.55);
  const rib = Math.max(0, Math.cos((x + 0.03) * 2 * Math.PI / 0.17)) ** 3 * smooth(0.21, 0.24, az) * (1 - smooth(0.34, 0.37, az)) + Math.max(0, Math.cos((x + 0.03) * 2 * Math.PI / 0.17)) ** 3 * smooth(0.45, 0.48, az) * (1 - smooth(0.6, 0.63, az));
  y -= 0.007 * rib * (1 - front) * (1 - back);
  y = y + (Math.max(y, KICK) - y) * back - 0.006 * back * Math.max(0, Math.cos(z * 2 * Math.PI / 0.15)) ** 4 * (1 - tail);
  y = y + (0.36 - y) * tail;
  y = y + (BAY - y) * front;
  const sill = smooth(0.66, 0.7, az) * (1 - front) * smooth(-0.82, -0.78, x);
  return y + (0.165 - y) * sill;
}
const sideOf = (x) => (x > 0.86 ? 0.6 : x < -0.82 ? 0.61 : 0.835);

export function buildUnderbody() {
  const F = new Forge(), cast = dirty(CAST, 0.6), iron = rusty(IRON, 0.5), blk = dirty(BLACK, 0.5);
  /* the pressed floor, in three sheets so its width can follow the wheels */
  for (const [x0, x1, nx] of [[0.88, -0.84, 96], [1.98, 0.86, 10], [-0.815, -2.06, 60]]) {   // they overlap a little, so no light comes through where they meet
    const w = sideOf((x0 + x1) / 2);
    F.surface("coat", nx, 72, (u, v) => { const x = x0 + (x1 - x0) * u, z = -w + 2 * w * v; return v3(x, floorAt(x, z), z); }, (u, v, p) => (p.x > 0.95 ? mix(seal(p), OIL, 0.6) : seal(p)), true);
  }
  /* the inner fenders, down to the arches */
  for (const s of [-1, 1]) {
    F.surface("coat", 12, 6, (u, v) => v3(1.98 - 1.12 * u, 0.33 + 0.43 * v, s * 0.6), (u, v, p) => mix(seal(p), OIL, 0.4), s > 0);
    F.surface("coat", 14, 5, (u, v) => v3(-0.82 - 1.24 * u, 0.3 + 0.19 * v, s * 0.61), (u, v, p) => seal(p), s > 0);
    /* the arches' liners over the wheels */
    for (const x of [1.22, -1.18]) F.surface("coat", 26, 4, (u, v) => { const a = -0.25 + u * (Math.PI + 0.5); return v3(x + 0.35 * Math.cos(a), 0.3 + 0.35 * Math.sin(a), s * (0.59 + 0.25 * v)); }, (u, v, p) => mix(seal(p), DUST, 0.35 * noise(p.x * 40, p.y * 40, p.z * 40)), s > 0);
    /* the closing plate under each corner behind the bumper, and the sill's jacking seam */
    F.box("coat", [0.02, 0.15, s * 0.7], [1.5, 0.03, 0.004], (p) => mix(seal(p), DUST, 0.3));
    for (const x of [0.62, -0.62]) F.box("coat", [x, 0.146, s * 0.7], [0.14, 0.022, 0.012], (p) => rusty(SEAL, 0.7)(p), null, 0.003);
    /* the box rails: folded sheet, spot-welded flanges */
    F.box("coat", [1.36, 0.325, s * 0.42], [1.04, 0.09, 0.075], (p) => seal(p), null, 0.008);
    F.box("coat", [0.05, 0.287, s * 0.405], [1.62, 0.034, 0.085], (p) => seal(p), null, 0.006);
    F.box("coat", [-1.4, 0.445, s * 0.47], [1.18, 0.075, 0.07], (p) => seal(p), null, 0.007);
    for (let k = 0; k < 16; k++) F.turn("coat", [[[0, 0], [0.0008, 0.005], [0, 0.0075]]], [0.8 - k * 0.1, 0.2695, s * 0.405], [0, -1, 0], rgb("#26292b"), { seg: 8 });
    /* drain plugs in the floor */
    for (const x of [0.52, -0.36]) F.turn("rubber", [[[0, 0], [0.004, 0.018], [0.002, 0.023], [0, 0.024]]], [x, 0.292, s * 0.29], [0, -1, 0], rgb("#17181a"), { seg: 16 });
  }
  /* the corners outside the bay, and behind the rear wheels, closed over */
  for (const s of [-1, 1]) for (const [x0, x1, y] of [[2.0, 1.54, 0.5], [-1.5, -2.05, 0.46]]) F.surface("coat", 8, 6, (u, v) => v3(x0 + (x1 - x0) * u, y - 0.12 * Math.max(0, v - 0.6), s * (0.6 + 0.235 * v)), (u, v, p) => mix(seal(p), OIL, 0.45), s > 0);
  engine(F, cast, iron); gearbox(F, cast, iron); rear(F, iron, blk); front(F, iron, blk); tank(F, blk); lines(F);
  const g = F.pour(); g.userData.triangles = F.triangles; return g;
}

function engine(F, cast, iron) {
  const x0 = 1.605, x1 = 1.09, xm = (x0 + x1) / 2;
  /* the block, the head and the cam covers */
  F.box("rust", [xm, 0.44, 0.0], [x0 - x1, 0.2, 0.22], (p) => iron(p), null, 0.012);
  for (let k = 0; k < 5; k++) F.box("rust", [x1 + 0.03 + k * 0.1, 0.44, 0.113], [0.014, 0.17, 0.012], (p) => iron(p));
  for (let k = 0; k < 4; k++) F.turn("dull", [[[0, 0], [0.002, 0.019], [0.004, 0.0215], [0, 0.023]]], [x1 + 0.08 + k * 0.1, 0.46, 0.11], [0, 0, 1], ZINC, { seg: 18 });   // core plugs
  F.box("dull", [xm, 0.6, 0.02], [x0 - x1 + 0.01, 0.1, 0.26], (p) => cast(p), null, 0.008);
  F.box("dull", [xm, 0.68, 0.075], [x0 - x1, 0.055, 0.1], rgb("#5f6467"), null, 0.012);
  /* the oil pan: a deep well at the back, a shallow front, a rail of bolts and a drain plug */
  F.box("coat", [xm, 0.325, 0], [x0 - x1, 0.05, 0.2], (p) => dirty(BLACK, 0.7)(p), null, 0.01);
  F.box("coat", [x1 + 0.13, 0.252, 0], [0.24, 0.125, 0.19], (p) => dirty(BLACK, 0.7)(p), null, 0.022);
  F.box("coat", [xm, 0.347, 0], [x0 - x1 + 0.012, 0.006, 0.236], (p) => dirty(BLACK, 0.5)(p));
  for (let k = 0; k < 8; k++) for (const s of [-1, 1]) F.hex("dull", [x1 + 0.03 + k * 0.057, 0.344, s * 0.11], [0, -1, 0], 0.005, 0.006, ZINC, { washer: false });
  F.hex("dull", [x1 + 0.06, 0.1905, 0.04], [0, -1, 0], 0.0095, 0.009, ZINC);
  /* the oil filter, hung off the left side */
  F.turn("paint", [[[0, 0], [0, 0.03], [0.006, 0.037]], [[0.006, 0.037], [0.08, 0.037]], [[0.08, 0.037], [0.083, 0.034], [0.083, 0]]], [1.4, 0.375, -0.13], [0, -0.55, -0.83], (s) => (s > 0.02 && s < 0.062 ? rgb("#e9e4d6") : rgb("#1f4f8f")), { seg: 24 });
  /* pulleys and the belt at the nose */
  F.turn("dull", [[[0, 0], [0, 0.07], [0.006, 0.074], [0.011, 0.066], [0.016, 0.074], [0.024, 0.072], [0.024, 0.03], [0.024, 0]]], [x0 + 0.002, 0.4, 0], [1, 0, 0], (s, v, p) => cast(p), { seg: 30 });
  F.turn("dull", [[[0, 0], [0, 0.05], [0.02, 0.05], [0.02, 0]]], [x0 + 0.004, 0.56, -0.13], [1, 0, 0], (s, v, p) => cast(p), { seg: 24 });
  { const n = 48, a = v3(x0 + 0.014, 0.4, 0), b = v3(x0 + 0.014, 0.56, -0.13); for (const s of [-1, 1]) { const d = b.clone().sub(a).normalize(), q = v3(0, -d.z, d.y).multiplyScalar(s); F.tube("rubber", bend([a.clone().addScaledVector(q, 0.07).toArray(), b.clone().addScaledVector(q, 0.05).toArray()]), 0.0065, rgb("#161616"), { seg: 8 }); } void n; }
  /* the radiator, its lower hose, the fan */
  F.box("dull", [1.86, 0.47, 0], [0.04, 0.34, 0.62], (p) => mix(rgb("#26282a"), rgb("#4c5052"), Math.abs(Math.sin(p.z * 420))), null, 0.003);
  F.box("coat", [1.86, 0.292, 0], [0.055, 0.03, 0.66], (p) => dirty(BLACK, 0.4)(p), null, 0.006);
  F.tube("rubber", bend([[1.84, 0.32, -0.24], [1.74, 0.31, -0.24], [1.66, 0.42, -0.17], [1.56, 0.47, -0.1]], 0.06), 0.02, rgb("#1a1a1b"), { seg: 14 });
  F.box("coat", [1.66, 0.3, 0], [0.02, 0.02, 0.5], (p) => dirty(BLACK, 0.4)(p));
}
function gearbox(F, cast, iron) {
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
  /* the driveshaft, its joints and a balance weight */
  F.turn("rust", [[[0, 0.024], [0.07, 0.024], [0.072, 0.034], [0.09, 0.034]], [[0.09, 0.034], [0.098, 0.031], [1.18, 0.031], [1.19, 0.034]], [[1.19, 0.034], [1.21, 0.034], [1.215, 0.024], [1.24, 0.024]]], [0.275, y - 0.004, 0], v3(-1.02, -0.315 + 0.24, 0), by(iron), { seg: 24 });
  for (const [x, yy] of [[0.225, 0.4], [-0.925, 0.32]]) { F.turn("dull", [[[-0.042, 0], [-0.042, 0.013], [0.042, 0.013], [0.042, 0]]], [x, yy, 0], [0, 0, 1], STEEL, { seg: 14 }); F.turn("dull", [[[-0.042, 0], [-0.042, 0.013], [0.042, 0.013], [0.042, 0]]], [x, yy, 0], [0, 1, 0], STEEL, { seg: 14 }); }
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
function front(F, iron, blk) {
  const X = 1.22;
  /* the crossmember under the engine, the steering rack ahead of it */
  F.box("coat", [X - 0.085, 0.245, 0], [0.105, 0.06, 0.62], (p) => dirty(BLACK, 0.45)(p), null, 0.014);
  F.box("coat", [X - 0.085, 0.272, 0], [0.13, 0.012, 0.7], (p) => dirty(BLACK, 0.45)(p), null, 0.003);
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
  /* the splash panel behind the bumper */
  F.box("coat", [1.99, 0.27, 0], [0.07, 0.012, 1.14], (p) => dirty(BLACK, 0.4)(p), null, 0.003);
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
function lines(F) {
  /* brake and fuel lines clipped along the left of the tunnel, a brake cable each side */
  [0, 1, 2].forEach((k) => {
    const z = -0.19 - k * 0.017, y = 0.291 - 0.0005 * k;
    F.tube("dull", bend([[1.0, 0.42, z - 0.05], [0.93, 0.32, z], [0.84, y, z], [-0.7, y, z], [-0.86, 0.36, z], [-0.98, 0.462, z], [-1.36, 0.465, z - 0.02 * k]], 0.045), 0.0036, k === 2 ? rgb("#6e8f6a") : LINE, { seg: 8 });
  });
  for (let k = 0; k < 6; k++) F.box("rubber", [0.72 - k * 0.27, 0.289, -0.207], [0.018, 0.013, 0.056], rgb("#d8d4c6"), null, 0.003);
  for (const s of [-1, 1]) F.tube("rubber", bend([[-0.2, 0.31, s * 0.03], [-0.5, 0.285, s * 0.2], [-0.8, 0.29, s * 0.34], [-1.12, 0.27, s * 0.56]], 0.12), 0.0055, rgb("#1b1b1b"), { seg: 8 });
}

/* THE HERO'S BODY, OPENED BELOW: the model's flat underside and its own exhaust tip taken out, so the floor and the parts here can stand in their place. Its other shapes are the car's own, untouched. */
export function openBelly(node) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), M = new THREE.Matrix4();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const name = (o.userData.finish ?? o.material?.name ?? "").replace(/\.\d+$/, ""), g = o.geometry, ix = g.index, p = g.attributes.position, keep = [];
    M.multiplyMatrices(inv, o.matrixWorld);
    for (let k = 0; k < ix.count; k += 3) {
      const t = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)]; a.fromBufferAttribute(p, t[0]).applyMatrix4(M); b.fromBufferAttribute(p, t[1]).applyMatrix4(M); c.fromBufferAttribute(p, t[2]).applyMatrix4(M);
      const m = a.clone().add(b).add(c).divideScalar(3); n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      const wide = name === "Under" && Math.min(Math.abs(a.z), Math.abs(b.z), Math.abs(c.z)) < 0.6 && m.x > -2.0 && m.x < 1.98;   // the plain bay over each pair of wheels
      const tip = m.x < -2.0 && Math.hypot(m.y - 0.365, Math.abs(m.z) - 0.34) < 0.05 && Math.max(a.distanceTo(b), b.distanceTo(c)) < 0.12;
      const belly = (name === "Under" || name === "Clad" || name === "Satin") && n.y < -0.6 && m.y < 0.27 && Math.abs(m.z) < 0.8 && m.x > -2.0 && m.x < 1.98;
      const wheel = Math.min(Math.hypot(m.x - 1.22, m.y - 0.3), Math.hypot(m.x + 1.18, m.y - 0.3)) < 0.17, rag = /^(Under|Clad|Satin|Gap)$/.test(name) && !wheel && m.y < 0.6 && Math.abs(m.z) < (name === "Under" ? 0.825 : 0.795) && m.x > -1.98 && m.x < 1.96;   // what the cut leaves hanging
      if (!tip && !belly && !wide && !rag) keep.push(...t);
    }
    if (keep.length !== ix.count) { const q = g.clone(); q.setIndex(keep); o.geometry = q; }
  });
  return node;
}
void PT; void facing;
