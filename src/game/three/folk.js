/* =====================================================================
   PEOPLE AND THE MOOSE, IN THE ROUND, for the deep look (rich.js; Jay, 1 January 2027: "Add texture, depth and detail"). The travel center's people were a dozen boxes each and its bronze moose was a stack of crates. Here each is made of
   lofts: rings of eight corners set along a line and skinned over, so a thigh narrows to a knee and a neck goes into its shoulders, shaded smooth. Near the eye only (lotlife.js NEAR): farther off nobody can tell, and the boxes stay.
   Drawing only. Every number [invented, for the look].
   ===================================================================== */
import * as THREE from "three";

/* `rings`: [x, y, z, a, b] in order: the middle, and how far it reaches across (a: toward the front or up, b: sideways). The ends are closed. */
function loft(out, rings, hex, N = 8) {
  const V = rings.map(([x, y, z]) => new THREE.Vector3(x, y, z)), c = new THREE.Color(hex), Z = new THREE.Vector3(0, 0, 1), rows = rings.map(([, , , a, b], i) => {
    const d = V[Math.min(i + 1, V.length - 1)].clone().sub(V[Math.max(0, i - 1)]).normalize(), s = Z.clone().addScaledVector(d, -d.dot(Z)).normalize(), u = new THREE.Vector3().crossVectors(s, d).normalize();
    return Array.from({ length: N }, (_, k) => { const t = (k / N) * 2 * Math.PI; return V[i].clone().addScaledVector(u, Math.cos(t) * a).addScaledVector(s, Math.sin(t) * b); });
  });
  const tri = (p, q, r) => { for (const w of [p, q, r]) { out.pos.push(w.x, w.y, w.z); out.col.push(c.r, c.g, c.b); } };
  const nor = (row, i, k) => { const around = row[(k + 1) % N].clone().sub(row[(k + N - 1) % N]), on = rows[Math.min(i + 1, rows.length - 1)][k].clone().sub(rows[Math.max(0, i - 1)][k]); return around.cross(on).normalize(); };
  const way = (() => { const n = nor(rows[1] ?? rows[0], 1, 0), o = rows[1][0].clone().sub(V[1]); return n.dot(o) < 0 ? -1 : 1; })(), NN = rows.map((row, i) => row.map((_, k) => nor(row, i, k).multiplyScalar(way)));
  const put = (n) => out.nor.push(n.x, n.y, n.z), face = (a, b, d, na, nb, nd) => { const g = b.clone().sub(a).cross(d.clone().sub(a)), m = na.clone().add(nb).add(nd); if (g.dot(m) < 0) { [b, d] = [d, b]; [nb, nd] = [nd, nb]; } tri(a, b, d); put(na); put(nb); put(nd); };
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < N; k++) { const j = (k + 1) % N; face(rows[i][k], rows[i][j], rows[i + 1][j], NN[i][k], NN[i][j], NN[i + 1][j]); face(rows[i][k], rows[i + 1][j], rows[i + 1][k], NN[i][k], NN[i + 1][j], NN[i + 1][k]); }
  for (const [i, to] of [[0, 1], [rows.length - 1, rows.length - 2]]) { const n = V[i].clone().sub(V[to]).normalize(); for (let k = 0; k < N; k++) face(V[i], rows[i][k], rows[i][(k + 1) % N], n, NN[i][k].clone().add(n).normalize(), NN[i][(k + 1) % N].clone().add(n).normalize()); }
}
const brick = (out, x, y, z, sx, sy, sz, hex) => { const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed(), A = g.attributes, c = new THREE.Color(hex); for (let i = 0; i < A.position.count; i++) { out.pos.push(A.position.getX(i) + x, A.position.getY(i) + y, A.position.getZ(i) + z); out.nor.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); out.col.push(c.r, c.g, c.b); } g.dispose(); };
const build = (fn) => { const out = { pos: [], nor: [], col: [] }; fn((rings, hex = 0xffffff, n = 8) => loft(out, rings, hex, n), (...a) => brick(out, ...a)); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(out.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(out.col, 3)); return g; };

/* A PERSON, x forward and y up, 1.8 m: { cloth (tinted), skin (tinted), rest (trousers, shoes, hair) }, for each pose of lotlife.js POSES */
const ARMS = { down: (s) => [[0, 1.37, s * 0.19], [-0.03, 1.12, s * 0.255], [0.04, 0.90, s * 0.245]], up: (s) => [[0, 1.38, s * 0.19], [0.08, 1.60, s * 0.30], [0.05, 1.86, s * 0.34]], film: (s) => [[0, 1.37, s * 0.19], [0.11, 1.17, s * 0.25], [0.44, 1.46, s * 0.21]] };
const POSE = { stand: ["down", "down"], film: ["down", "film"], cheer: ["up", "up"] };
export function person(pose) {
  const arms = POSE[pose].map((k, i) => ARMS[k](i ? 1 : -1));
  const cloth = build((L) => {
    L([[0, 0.83, 0, 0.115, 0.165], [0.005, 0.93, 0, 0.115, 0.158], [0.012, 1.10, 0, 0.118, 0.168], [0.01, 1.28, 0, 0.125, 0.200], [0, 1.39, 0, 0.100, 0.195], [-0.008, 1.45, 0, 0.066, 0.085]]);
    L([[-0.06, 1.38, 0, 0.05, 0.10], [-0.085, 1.46, 0, 0.05, 0.09], [-0.07, 1.50, 0, 0.03, 0.06]], 0xd8d8d8, 6);   // a hood, lying on the back
    for (const [a, b, c] of arms) L([[...a, 0.058, 0.062], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0.056, 0.056], [...b, 0.048, 0.046], [...c, 0.040, 0.038]], 0xf0f0f0, 6);
  });
  const skin = build((L) => {
    L([[0, 1.43, 0, 0.05, 0.05], [0.005, 1.53, 0, 0.048, 0.048]], 0xe8e0dc, 6);
    L([[0.02, 1.515, 0, 0.045, 0.040], [0.018, 1.55, 0, 0.078, 0.060], [0.012, 1.62, 0, 0.098, 0.074], [0.005, 1.69, 0, 0.100, 0.078], [0, 1.75, 0, 0.075, 0.062], [0, 1.78, 0, 0.03, 0.03]]); L([[0.10, 1.645, 0, 0.012, 0.010], [0.118, 1.605, 0, 0.018, 0.016]], 0xf4ecea, 5);
    for (const [, b, c] of arms) { const d = new THREE.Vector3(c[0] - b[0], c[1] - b[1], c[2] - b[2]).normalize(), at = (k) => [c[0] + d.x * k, c[1] + d.y * k, c[2] + d.z * k]; L([[...at(-0.01), 0.026, 0.022], [...at(0.05), 0.040, 0.022], [...at(0.11), 0.026, 0.016]], 0xffffff, 6); }
  });
  const rest = build((L) => {
    for (const s of [-1, 1]) { L([[0, 0.88, s * 0.07, 0.100, 0.085], [0.004, 0.70, s * 0.088, 0.086, 0.078], [0.012, 0.47, s * 0.095, 0.062, 0.058], [-0.006, 0.28, s * 0.098, 0.060, 0.054], [-0.01, 0.09, s * 0.10, 0.052, 0.050]], 0x2c3650, 7); L([[-0.08, 0.045, s * 0.10, 0.044, 0.040], [0.02, 0.055, s * 0.103, 0.052, 0.046], [0.12, 0.042, s * 0.108, 0.038, 0.046], [0.17, 0.035, s * 0.108, 0.024, 0.030]], 0x202126, 6); }
    L([[-0.05, 1.56, 0, 0.055, 0.070], [-0.035, 1.64, 0, 0.083, 0.086], [-0.012, 1.72, 0, 0.100, 0.088], [-0.006, 1.78, 0, 0.082, 0.070], [-0.006, 1.81, 0, 0.035, 0.032]], 0x33241a);
    L([[0, 0.845, 0, 0.118, 0.168], [0, 0.875, 0, 0.119, 0.168]], 0x15161a);
  });
  return { cloth, skin, rest };
}
/* WHAT HANGS ON A PUMP (gas.js draws the pump as three boxes), both sides of it: the price and its buttons over the lit panel, a steel front, a card slot, the nozzle in its boot and the hose in a loop */
export function pumpGear() {
  return build((L, B) => {
    for (const s of [-1, 1]) {
      const z = s * 0.345; B(0, 1.34, z, 0.84, 0.24, 0.02, 0x17191d); B(0, 1.765, z, 0.84, 0.05, 0.02, 0x17191d); for (const x of [-0.41, 0.41]) B(x, 1.5, z, 0.04, 0.56, 0.02, 0x17191d);
      for (const [x, y, w] of [[-0.14, 1.68, 0.34], [-0.20, 1.60, 0.22], [-0.16, 1.52, 0.30], [0.22, 1.60, 0.18]]) B(x, y, z, w, 0.035, 0.012, 0x202a33);
      [0xe8e8e8, 0xf0c030, 0x3a7a4a].forEach((c, i) => B(-0.25 + i * 0.25, 1.345, s * 0.36, 0.17, 0.10, 0.02, c));
      B(0, 0.78, s * 0.318, 0.86, 0.60, 0.014, 0xa9afb4); B(0, 1.13, s * 0.318, 0.96, 0.05, 0.016, 0xd8dadc); B(-0.30, 0.98, s * 0.33, 0.14, 0.05, 0.02, 0x17191d); B(0, 0.28, s * 0.318, 0.96, 0.12, 0.014, 0x2a2c30);
      B(0.30, 0.88, s * 0.36, 0.17, 0.34, 0.09, 0x1b1d21); L([[0.30, 1.16, s * 0.44, 0.030, 0.026], [0.30, 1.04, s * 0.47, 0.034, 0.028], [0.30, 0.92, s * 0.44, 0.026, 0.022]], s > 0 ? 0xc8342a : 0x2f8a4a, 6); L([[0.30, 1.14, s * 0.45, 0.016, 0.016], [0.34, 1.20, s * 0.40, 0.014, 0.014], [0.36, 1.10, s * 0.38, 0.013, 0.013]], 0xb9bdc0, 5);
      L([[0.50, 2.16, s * 0.37, 0.022, 0.022], [0.60, 2.06, s * 0.48, 0.022, 0.022], [0.63, 1.55, s * 0.56, 0.022, 0.022], [0.62, 0.95, s * 0.60, 0.022, 0.022], [0.55, 0.52, s * 0.60, 0.022, 0.022], [0.44, 0.44, s * 0.57, 0.022, 0.022], [0.34, 0.58, s * 0.52, 0.022, 0.022], [0.30, 0.92, s * 0.45, 0.020, 0.020]], 0x141519, 5);
    }
  });
}
/* THE BRONZE MOOSE, looking toward -x, its hooves on y 0, as tall as gas.js statue's */
export function bronzeMoose() {
  return build((L) => {
    const B = 0x9a6a3a, D = 0x6d4727, A = 0xb98a4a;
    L([[1.78, 2.28, 0, 0.16, 0.14], [1.62, 2.34, 0, 0.44, 0.38], [1.15, 2.40, 0, 0.62, 0.52], [0.45, 2.36, 0, 0.66, 0.60], [-0.35, 2.42, 0, 0.74, 0.62], [-0.95, 2.62, 0, 0.84, 0.56], [-1.40, 2.74, 0, 0.72, 0.44], [-1.80, 2.95, 0, 0.50, 0.33], [-2.15, 3.18, 0, 0.36, 0.27]], B, 12);
    L([[-1.95, 3.30, 0, 0.24, 0.22], [-2.25, 3.34, 0, 0.34, 0.27], [-2.62, 3.16, 0, 0.29, 0.23], [-3.00, 2.94, 0, 0.24, 0.20], [-3.32, 2.74, 0, 0.27, 0.23], [-3.52, 2.56, 0, 0.22, 0.19], [-3.60, 2.47, 0, 0.09, 0.09]], B, 10); L([[-2.35, 2.96, 0, 0.15, 0.10], [-2.28, 2.62, 0, 0.12, 0.08], [-2.24, 2.30, 0, 0.05, 0.03]], D, 6);   // the head, and the bell under its chin
    L([[1.74, 2.55, 0, 0.09, 0.08], [1.92, 2.36, 0, 0.06, 0.05]], D, 6);
    for (const s of [-1, 1]) {
      L([[1.30, 2.35, s * 0.30, 0.44, 0.24], [1.22, 1.72, s * 0.36, 0.28, 0.17], [1.50, 1.20, s * 0.37, 0.13, 0.10], [1.42, 0.55, s * 0.37, 0.085, 0.08], [1.38, 0.24, s * 0.37, 0.10, 0.09], [1.28, 0.02, s * 0.37, 0.16, 0.12]], B, 8);
      L([[-1.02, 2.30, s * 0.32, 0.36, 0.22], [-1.05, 1.60, s * 0.36, 0.20, 0.15], [-1.10, 1.05, s * 0.36, 0.125, 0.11], [-1.06, 0.50, s * 0.36, 0.082, 0.08], [-1.10, 0.24, s * 0.36, 0.10, 0.09], [-1.20, 0.02, s * 0.36, 0.16, 0.12]], B, 8);
      L([[-2.02, 3.50, s * 0.20, 0.07, 0.03], [-1.92, 3.66, s * 0.42, 0.12, 0.03], [-1.86, 3.74, s * 0.62, 0.03, 0.02]], D, 6);   // the ears
      L([[-2.22, 3.58, s * 0.14, 0.09, 0.09], [-2.22, 3.66, s * 0.48, 0.085, 0.085], [-2.18, 3.78, s * 0.86, 0.10, 0.10]], A, 6);   // an antler: a beam, a broad palm, and its points
      const palm = [[-2.14, 3.84, s * 0.84, 0.20, 0.06], [-2.02, 4.00, s * 1.22, 0.52, 0.08], [-1.92, 4.22, s * 1.66, 0.66, 0.08], [-1.86, 4.42, s * 2.02, 0.50, 0.06]]; L(palm, A, 8);
      for (const [x, y, z, dx, dy, dz] of [[-2.42, 3.86, 0.95, -0.42, 0.42, 0.10], [-2.52, 4.04, 1.28, -0.34, 0.50, 0.16], [-2.44, 4.26, 1.64, -0.26, 0.52, 0.24], [-2.16, 4.42, 1.98, -0.12, 0.54, 0.30], [-1.80, 4.44, 2.10, 0.06, 0.50, 0.32], [-1.44, 4.32, 1.92, 0.26, 0.44, 0.26], [-1.36, 4.06, 1.50, 0.36, 0.34, 0.16]]) L([[x, y, s * z, 0.11, 0.09], [x + dx * 0.6, y + dy * 0.55, s * (z + dz * 0.6), 0.065, 0.055], [x + dx, y + dy, s * (z + dz), 0.015, 0.015]], A, 5);
    }
  });
}
