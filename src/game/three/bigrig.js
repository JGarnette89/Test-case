/* =====================================================================
   A BOX TRUCK WITH SOME WEIGHT TO IT, for the deep look (rich.js; Jay, 1 January 2027: "Make me really feel the weight of the traffic"). The traffic's truck was three boxes and six small wheels, and nothing that plain looks heavy. Here it is what
   a truck is from behind, which is where a player sees one: two doors on hinges with their locking bars, a steel bumper under them in red and white, mud flaps, twin tires on an axle with its gears hung in the middle, rails and a tank under a ribbed
   box, lamps along the roof, and a cab with a raked screen, mirrors on arms and a stack behind it. Same length, width and height as the sim's, its lamps where the plain one's are.
   The names on their sides are made up for this game. Built in code, once for each of LIVERIES, and handed to the fleet to fuse (fleet.js); the other looks never see it. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";

export const LIVERIES = Object.freeze([
  { box: 0xe6e3da, band: 0x1f4f8f, ink: 0x1f4f8f, name: "NORWICK" }, { box: 0xd9d4c4, band: 0x2f6b46, ink: 0xf3efe2, name: "TALL PINE", wide: true },
  { box: 0x8f2f27, band: 0xe8dcc0, ink: 0xf0e6cf, name: "REDFERN" }, { box: 0xc9cdd0, band: 0x30353c, ink: 0x30353c, name: null }, { box: 0xe2b33c, band: 0x262a30, ink: 0x262a30, name: "HALDEN" },
]);
const ALU = 0xa9adb0, STEEL = 0x6d7176, BLACK = 0x1a1b1d, RUBBER = 0x151516, RAIL = 0x26282b, RED = 0xb3261c, WHITE = 0xe9e9e4, AMBER = 0xd98a1f;
/* Letters as strokes on a grid four wide and six tall. */
const LETTERS = { A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2.2, 3.2, 2.2]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]], D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]], E: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [0, 3, 3.2, 3]], F: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 3, 3.2, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], K: [[0, 0, 0, 6], [4, 6, 0, 2.6], [1.3, 3.6, 4, 0]], L: [[0, 6, 0, 0], [0, 0, 4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0]], P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.6, 3, 4, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], W: [[0, 6, 1, 0], [1, 0, 2, 4], [2, 4, 3, 0], [3, 0, 4, 6]] };

/* Triangles with a colour at each corner, piled into one geometry. */
function pile() {
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), n3 = new THREE.Vector3();
  const api = {
    /* corners in order, seen from the side its light falls on counter-clockwise */
    poly(pts, hex) { c.set(hex); a3.subVectors(pts[1], pts[0]); b3.subVectors(pts[2], pts[0]); n3.crossVectors(a3, b3).normalize(); const o = pos.length / 3; for (const p of pts) { pos.push(p.x, p.y, p.z); nor.push(n3.x, n3.y, n3.z); col.push(c.r, c.g, c.b); } for (let i = 1; i < pts.length - 1; i++) idx.push(o, o + i, o + i + 1); },
    box(x0, x1, y0, y1, z0, z1, hex, skip = "") {
      const V = (x, y, z) => new THREE.Vector3(x, y, z), F = { b: [V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0)], f: [V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1)], l: [V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0)], r: [V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)], t: [V(x0, y1, z0), V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0)], u: [V(x0, y0, z1), V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1)] };
      for (const k in F) if (!skip.includes(k)) api.poly(F[k], hex);
    },
    /* a round bar along `axis` (0 x, 1 y, 2 z) from a to b about (p, q), the other two in order; its ends closed in `end`'s colour */
    bar(axis, a, b, p, q, r, hex, n = 10, end = hex) {
      const at = (t, k) => { const u = Math.cos(k) * r + p, v = Math.sin(k) * r + q; return axis === 0 ? new THREE.Vector3(t, u, v) : axis === 1 ? new THREE.Vector3(v, t, u) : new THREE.Vector3(u, v, t); }, ring = (t) => Array.from({ length: n }, (_, i) => at(t, (i / n) * Math.PI * 2)), A = ring(a), B = ring(b);
      const o = pos.length / 3; c.set(hex); for (let i = 0; i < n; i++) { const k = (i / n) * Math.PI * 2, m = at(0, k).sub(axis === 0 ? new THREE.Vector3(0, p, q) : axis === 1 ? new THREE.Vector3(q, 0, p) : new THREE.Vector3(p, q, 0)).normalize(); for (const P of [A[i], B[i]]) { pos.push(P.x, P.y, P.z); nor.push(m.x, m.y, m.z); col.push(c.r, c.g, c.b); } }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(o + i * 2, o + j * 2, o + j * 2 + 1, o + i * 2, o + j * 2 + 1, o + i * 2 + 1); } api.poly([...A].reverse(), end); api.poly(B, end);
    },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; },
    get size() { return idx.length / 3; },
  };
  return api;
}
const mats = { flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 }), glass: new THREE.MeshStandardMaterial({ color: 0x141c26, metalness: 0.5, roughness: 0.15 }), paint: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2 }) };

/* `s`: { L, W, H } the sim's. `use`: the fleet's own { box, tail: [off], blink: [off], shadowOnly }, by which it knows a lamp and a shadow. Answers what actors.js buildVehicle does, for fleet.js to fuse; its lamps' glows and pool stay the plain truck's. */
export function bigRig({ L, W, H }, use, which = 0) {
  const Y = LIVERIES[which % LIVERIES.length], root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(); tilt.add(body); root.add(tilt);
  const F = pile(), M = pile(), G = pile(), P = pile(), U = pile(), V = (x, y, z) => new THREE.Vector3(x, y, z), back = -L / 2, cabL = 2.2, x1 = back + L - cabL - 0.2, floor = 0.98, half = W / 2, hw = half - 0.02;
  /* ---- the box ---- */
  F.box(back + 0.06, x1, floor, H - 0.03, -hw + 0.03, hw - 0.03, Y.box, "u");
  const ribs = 12, step = (x1 - back - 0.3) / ribs, lo = floor + 0.14, hi = H - 0.14;
  for (const s of [-1, 1]) {
    for (let i = 0; i <= ribs; i++) { const x = back + 0.15 + i * step; for (const [ya, yb] of Y.wide && x < x1 - 0.2 && x > back + 0.28 ? [[lo, 1.9], [2.95, hi]] : [[lo, 1.34], [1.6, hi]]) F.box(x - 0.03, x + 0.03, ya, yb, s > 0 ? hw - 0.03 : -hw + 0.005, s > 0 ? hw - 0.005 : -hw + 0.03, Y.box, "tu" + (s > 0 ? "l" : "r")); }
    for (const [a, b] of [[floor - 0.03, lo], [hi, H]]) M.box(back + 0.02, x1 + 0.02, a, b, s > 0 ? hw - 0.05 : -hw, s > 0 ? hw : -hw + 0.05, ALU);
    const z = s * (hw + 0.004), lay = (xa, xb, ya, yb, hex, o = 0) => { const q = [V(xa, ya, z + s * o), V(xb, ya, z + s * o), V(xb, yb, z + s * o), V(xa, yb, z + s * o)]; F.poly(s > 0 ? q : q.reverse(), hex); };
    if (Y.wide) lay(back + 0.3, x1 - 0.25, 1.9, 2.95, Y.band); else { lay(back + 0.2, x1 - 0.15, 1.42, 1.60, Y.band); lay(back + 0.2, x1 - 0.15, 1.34, 1.38, Y.band); }
    for (let i = 0; i < 9; i++) { const x = back + 0.25 + i * 0.68; lay(x, x + 0.3, floor + 0.015, floor + 0.07, i % 2 ? WHITE : RED, 0.006); }   // the tape that shines back along its foot
    if (Y.name) { const k = Y.wide ? 0.115 : 0.12, w = 5.2 * k, all = Y.name.length * w - 1.2 * k, cx = (back + x1) / 2, y0 = Y.wide ? 2.08 : 2.05, t = 0.5 * k; [...Y.name].forEach((ch, i) => { for (const [ax, ay, bx, by] of LETTERS[ch] ?? []) { const X = (u) => cx + (s > 0 ? 1 : -1) * (-all / 2 + i * w + u * k), dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), nx = (-dy / d) * t, ny = (dx / d) * t, e = t / d, pt = (u, v, o) => V(X(u) + (s > 0 ? 1 : -1) * nx * o, y0 + v * k + ny * o, z + s * 0.012), q = [pt(ax - dx * e / k * 0.5, ay - dy * e / k * 0.5, -1), pt(bx + dx * e / k * 0.5, by + dy * e / k * 0.5, -1), pt(bx + dx * e / k * 0.5, by + dy * e / k * 0.5, 1), pt(ax - dx * e / k * 0.5, ay - dy * e / k * 0.5, 1)]; F.poly(q, Y.ink); } }); }
    F.box(x1 - 0.2, x1 - 0.12, H - 0.2, H - 0.12, s > 0 ? hw : -hw - 0.03, s > 0 ? hw + 0.03 : -hw, AMBER); F.box(back + 0.12, back + 0.2, H - 0.2, H - 0.12, s > 0 ? hw : -hw - 0.03, s > 0 ? hw + 0.03 : -hw, RED);
  }
  M.box(back + 0.02, x1, H - 0.03, H, -hw + 0.02, hw - 0.02, 0xc4c7c8, "u"); for (let i = 1; i < 6; i++) M.box(back + i * 1.1, back + i * 1.1 + 0.04, H, H + 0.015, -hw + 0.05, hw - 0.05, ALU, "u");
  /* ---- its back: a steel frame, two doors, four bars, the hinges, a handle each ---- */
  for (const s of [-1, 1]) M.box(back, back + 0.1, floor - 0.06, H, s > 0 ? hw - 0.11 : -hw, s > 0 ? hw : -hw + 0.11, ALU); M.box(back, back + 0.1, H - 0.17, H, -hw + 0.11, hw - 0.11, ALU); M.box(back, back + 0.1, floor - 0.06, floor + 0.06, -hw + 0.11, hw - 0.11, STEEL);
  F.box(back + 0.055, back + 0.06, floor + 0.06, H - 0.17, -0.012, 0.012, BLACK, "tulrf");
  for (const s of [-1, 1]) {
    const edge = s * (hw - 0.14);
    for (const y of [0.2, 0.5, 0.8]) { const Y0 = floor + (H - floor) * y; M.box(back + 0.01, back + 0.06, Y0 - 0.05, Y0 + 0.05, Math.min(edge, edge - s * 0.2), Math.max(edge, edge - s * 0.2), STEEL, "f"); }
    for (const o of [0.17, 0.62]) { M.bar(1, floor + 0.04, H - 0.14, s * o, back + 0.035, 0.018, 0xbfc3c5, 6); for (const y of [floor + 0.14, floor + 0.85, H - 0.5]) M.box(back + 0.005, back + 0.06, y - 0.03, y + 0.03, s * o - 0.045, s * o + 0.045, STEEL, "f"); }
    M.box(back + 0.0, back + 0.03, floor + 0.5, floor + 0.54, Math.min(s * 0.17, s * 0.44), Math.max(s * 0.17, s * 0.44), 0xbfc3c5, "f");
  }
  if (Y.name) { const q = [V(back + 0.054, 2.5, 0.95), V(back + 0.054, 2.5, 0.24), V(back + 0.054, 2.62, 0.24), V(back + 0.054, 2.62, 0.95)]; F.poly([q[1], q[0], q[3], q[2]], Y.band); }
  for (let i = -5; i <= 5; i++) { const z = i * 0.2; const q = [V(back - 0.004, floor - 0.045, z - 0.095), V(back - 0.004, floor - 0.045, z + 0.095), V(back - 0.004, floor + 0.035, z + 0.095), V(back - 0.004, floor + 0.035, z - 0.095)]; F.poly(q, i % 2 ? WHITE : RED); }
  const lampT = (x, y, z, sy, sz) => { const m = new THREE.Mesh(use.box, use.tail[0]); m.scale.set(0.05, sy, sz); m.position.set(x, y, z); body.add(m); return m; };
  for (const z of [-0.16, 0, 0.16, -hw + 0.16, hw - 0.16]) lampT(back + 0.0, H - 0.085, z, 0.05, 0.1);
  /* ---- under it ---- */
  for (const s of [-1, 1]) { F.box(back + 0.1, L / 2 - 0.7, 0.7, floor, s * 0.43 - 0.05, s * 0.43 + 0.05, RAIL); F.box(back + 0.35, back + 0.43, 0.42, 0.75, s * 0.7 - 0.05, s * 0.7 + 0.05, RAIL); }
  for (let i = 0; i < 9; i++) F.box(back + 0.4 + i * 0.7, back + 0.48 + i * 0.7, floor - 0.1, floor, -hw + 0.1, hw - 0.1, RAIL, "t");
  F.box(back + 0.16, back + 0.28, 0.38, 0.53, -hw + 0.1, hw - 0.1, STEEL); for (let i = 0; i < 10; i++) { const w = (hw - 0.1) * 2 / 10, z = -hw + 0.1 + i * w, q = [V(back + 0.157, 0.385, z), V(back + 0.157, 0.385, z + w), V(back + 0.157, 0.525, z + w), V(back + 0.157, 0.525, z)]; F.poly(q, i % 2 ? WHITE : RED); }
  { const q = [V(back + 0.12, 0.60, -0.16), V(back + 0.12, 0.60, 0.16), V(back + 0.12, 0.76, 0.16), V(back + 0.12, 0.76, -0.16)]; F.poly(q, 0xd8dbdc); F.box(back + 0.13, back + 0.2, 0.56, 0.9, -0.3, 0.3, BLACK); }
  for (const s of [-1, 1]) {   // mud flaps, a bright edge along the foot of each
    const z0 = Math.min(s * (half - 0.62), s * (half - 0.04)), z2 = Math.max(s * (half - 0.62), s * (half - 0.04)); F.box(back + 0.46, back + 0.485, 0.2, 0.92, z0, z2, 0x101112); M.box(back + 0.45, back + 0.49, 0.2, 0.25, z0 + 0.03, z2 - 0.03, 0xc8cbcc);
  }
  M.bar(0, x1 - 2.1, x1 - 0.9, 0.66, hw - 0.36, 0.29, 0xb9bdbf, 14); for (const x of [x1 - 1.9, x1 - 1.1]) F.box(x - 0.04, x + 0.04, 0.35, 0.97, hw - 0.67, hw - 0.05, BLACK); F.box(x1 - 1.9, x1 - 0.9, 0.45, 0.92, -hw + 0.06, -hw + 0.6, BLACK);   // the tank, and the batteries across from it
  /* ---- the cab ---- */
  { const X = L / 2, w = half - 0.07, b = 0.07, prof = [[X - 2.15, 0.62], [X - 0.06, 0.62], [X - 0.01, 0.82], [X, 1.38], [X - 0.09, 1.74], [X - 0.42, 2.6], [X - 0.62, 2.72], [X - 2.08, 2.72], [X - 2.15, 2.6]], cx = X - 1.1, cy = 1.66, ins = prof.map(([x, y]) => [x + Math.sign(cx - x) * b, y + Math.sign(cy - y) * b]);
    for (let i = 0; i < prof.length; i++) { const j = (i + 1) % prof.length, [ax, ay] = prof[i], [bx, by] = prof[j], [cx1, cy1] = ins[i], [dx1, dy1] = ins[j], z = w - b; P.poly([V(ax, ay, z), V(ax, ay, -z), V(bx, by, -z), V(bx, by, z)], 0xffffff); P.poly([V(cx1, cy1, w), V(ax, ay, z), V(bx, by, z), V(dx1, dy1, w)], 0xffffff); P.poly([V(dx1, dy1, -w), V(bx, by, -z), V(ax, ay, -z), V(cx1, cy1, -w)], 0xffffff); }
    P.poly(ins.map(([x, y]) => V(x, y, w)), 0xffffff); P.poly([...ins].reverse().map(([x, y]) => V(x, y, -w)), 0xffffff);
    const on = (t, o) => V(X - 0.09 - 0.33 * t + 0.012, 1.74 + 0.86 * t + 0.006, o); G.poly([on(0.08, w - 0.14), on(0.08, -w + 0.14), on(0.93, -w + 0.2), on(0.93, w - 0.2)], 0xffffff);
    for (const s of [-1, 1]) {
      const z = s * (w + 0.008), lay = (pts, hex, to = F) => { const q = pts.map(([x, y]) => V(x, y, z)); to.poly(s > 0 ? q : q.reverse(), hex); };
      lay([[X - 1.5, 1.72], [X - 0.34, 1.72], [X - 0.58, 2.5], [X - 1.5, 2.5]], 0xffffff, G); for (const [xa, xb, ya, yb] of [[X - 1.64, X - 1.62, 0.75, 2.58], [X - 0.26, X - 0.24, 0.9, 1.7], [X - 1.64, X - 0.26, 0.74, 0.76]]) lay([[xa, ya], [xb, ya], [xb, yb], [xa, yb]], 0x1c1d20);
      lay([[X - 1.52, 1.5], [X - 1.34, 1.5], [X - 1.34, 1.54], [X - 1.52, 1.54]], 0x202226);
      F.box(X - 0.36, X - 0.24, 1.55, 2.3, s * (half + 0.12) - 0.08, s * (half + 0.12) + 0.08, BLACK); for (const y of [1.66, 2.2]) F.box(X - 0.32, X - 0.29, y, y + 0.03, Math.min(s * (w - 0.02), s * (half + 0.1)), Math.max(s * (w - 0.02), s * (half + 0.1)), BLACK);   // a mirror on its arms
      F.box(X - 0.02, X + 0.02, 0.86, 1.08, s * 0.92 - 0.2, s * 0.92 + 0.2, 0xf2ead2); F.box(X - 1.5, X - 0.9, 0.42, 0.5, s > 0 ? w - 0.3 : -w, s > 0 ? w : -w + 0.3, STEEL); F.box(X - 1.62, X - 0.3, 0.5, 0.62, s > 0 ? w - 0.12 : -w, s > 0 ? w : -w + 0.12, BLACK);
    }
    for (let i = 0; i < 6; i++) F.box(X - 0.03, X + 0.015, 0.94 + i * 0.08, 0.985 + i * 0.08, -0.62, 0.62, i % 2 ? BLACK : 0x2b2d31, "b"); F.box(X - 0.25, X, 0.38, 0.72, -half + 0.05, half - 0.05, 0x2a2c30);
    for (const z of [-0.9, -0.2, 0, 0.2, 0.9]) F.box(X - 0.74, X - 0.64, 2.72, 2.77, z - 0.05, z + 0.05, AMBER, "u");
    P.poly([V(X - 0.95, 2.72, 0.82), V(X - 0.95, 2.72, -0.82), V(X - 2.1, H - 0.02, -1.02), V(X - 2.1, H - 0.02, 1.02)], 0xffffff); for (const s of [-1, 1]) { const q = [V(X - 2.1, 2.72, s * 1.02), V(X - 0.95, 2.72, s * 0.82), V(X - 2.1, H - 0.02, s * 1.02)]; P.poly(s > 0 ? q : q.reverse(), 0xffffff); } P.poly([V(X - 2.1, 2.72, -1.02), V(X - 2.1, 2.72, 1.02), V(X - 2.1, H - 0.02, 1.02), V(X - 2.1, H - 0.02, -1.02)], 0xffffff);   // the scoop that throws the air over the box
    M.bar(1, 0.8, H + 0.12, -half + 0.22, X - 2.27, 0.065, 0xc9ccce, 8, BLACK); M.bar(1, 1.3, 2.3, -half + 0.22, X - 2.27, 0.1, 0x8e9295, 8);
  }
  /* ---- the wheels, which stay on the road: one in front, two and two behind, and the axles they turn on ---- */
  const R = 0.5, wheel = (x, s, wide, twin) => { const zo = s * (half - 0.05), a = Math.min(zo, zo - s * wide), b = Math.max(zo, zo - s * wide); U.bar(2, a, b, x, R, R, RUBBER, 20, 0x1d1d1f); if (twin) { const z2 = zo - s * (wide + 0.06), a2 = Math.min(z2, z2 - s * wide), b2 = Math.max(z2, z2 - s * wide); U.bar(2, a2, b2, x, R, R, RUBBER, 20, 0x1d1d1f); }
    const o = s > 0 ? b : a; U.bar(2, Math.min(o, o + s * 0.012), Math.max(o, o + s * 0.012), x, R, 0.3, 0x9da1a4, 16); U.bar(2, Math.min(o, o + s * 0.02), Math.max(o, o + s * 0.02), x, R, 0.2, 0x3a3c40, 12); U.bar(2, Math.min(o, o + s * 0.07), Math.max(o, o + s * 0.07), x, R, 0.1, 0xa9adb0, 8); };
  for (const s of [-1, 1]) { wheel(L / 2 - 0.9, s, 0.3, false); for (const x of [back + 1.2, back + 2.35]) wheel(x, s, 0.26, true); }
  for (const x of [back + 1.2, back + 2.35]) { U.bar(2, -half + 0.6, half - 0.6, x, R, 0.085, 0x2b2c2f, 8); U.bar(2, -0.2, 0.2, x, R, 0.21, 0x232427, 10); } U.bar(2, -half + 0.3, half - 0.3, L / 2 - 0.9, R - 0.05, 0.06, 0x2b2c2f, 6);
  for (const s of [-1, 1]) for (const [x, a] of [[back + 0.62, back + 2.9], [L / 2 - 1.48, L / 2 - 0.3]]) { const z0 = Math.min(s * (half - 0.64), s * (half - 0.02)), z2 = Math.max(s * (half - 0.64), s * (half - 0.02)); if (x < 0) F.box(x, a, 1.06 - 0.1, 1.06 - 0.08, z0, z2, BLACK); }
  const mesh = (p, m, to) => { if (!p.size) return null; const o = new THREE.Mesh(p.done(), m); to.add(o); return o; }; mesh(F, mats.flat, body); mesh(M, mats.metal, body); mesh(G, mats.glass, body); const painted = mesh(P, mats.paint, body); mesh(U, mats.flat, root);
  /* ---- lamps: the plain truck's places ---- */
  for (const s of [-1, 1]) { const z = s * (W - 0.7) / 2; lampT(back + 0.07, 0.72, z + s * 0.02, 0.15, 0.36); for (const x of [back + 0.07, L / 2 + 0.005]) { const m = new THREE.Mesh(use.box, use.blink[0]); m.scale.set(0.05, 0.12, 0.16); m.position.set(x, x < 0 ? 0.72 : 1.16, s * (half - (x < 0 ? 0.72 : 0.24))); m.userData.side = s; body.add(m); } }
  for (const [a, b, y0, y1, w] of [[back, x1, 0.62, H, W], [L / 2 - 2.15, L / 2, 0.45, 2.72, W - 0.1]]) { const m = new THREE.Mesh(use.box, use.shadowOnly); m.scale.set(b - a, y1 - y0, w); m.position.set((a + b) / 2, (y0 + y1) / 2, 0); m.castShadow = true; root.add(m); }
  return { root, tilt, body, paintParts: [painted], lamps: { headGlow: [], tailGlow: [], blinkGlow: [], pool: null }, L, W, H, kind: "truck" };
}
