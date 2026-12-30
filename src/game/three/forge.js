/* =====================================================================
   THE FORGE: shapes for the parts a player handles in the garage (exhaustparts.js, underbody.js), built in code (CLAUDE.md: "Art is built in code"). A Forge gathers any number of shapes by finish and
   pours them into one mesh a finish, with a color at every point, so a pipe can carry its weld beads, its heat tint and its rust without a texture. Meters; x forward, y up, z right, as the cars.
   ===================================================================== */
import * as THREE from "three";

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const V = (p) => (p.isVector3 ? p : new THREE.Vector3(...p));
export const rgb = (hex) => new THREE.Color(hex);
export const mix = (a, b, t) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* Value noise, 0 to 1, the same every time. */
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash(X + i, Y + j, Z + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export const fbm = (p, k) => 0.55 * noise(p.x * k, p.y * k, p.z * k) + 0.3 * noise(p.x * k * 2.1 + 7, p.y * k * 2.1, p.z * k * 2.1) + 0.15 * noise(p.x * k * 4.3, p.y * k * 4.3 + 3, p.z * k * 4.3);

/* THE FINISHES. Rough and metal are the finish's; the color is each point's. */
const FINISH = {
  metal: { metalness: 0.92, roughness: 0.34 },        // stainless, bare or brushed
  polish: { metalness: 1, roughness: 0.13 },          // polished tips and cans
  dull: { metalness: 0.62, roughness: 0.58 },         // aluminized steel, castings, zinc
  rust: { metalness: 0.22, roughness: 0.88 },         // iron, scale
  coat: { metalness: 0.04, roughness: 0.82 },         // underseal, primer
  paint: { metalness: 0.1, roughness: 0.42 },
  rubber: { metalness: 0, roughness: 0.92 },
  soot: { metalness: 0, roughness: 1 },               // the inside of a pipe, a dark opening: never dusted (wear.js)
};
const made = {};
export const finish = (name) => (made[name] ??= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, ...FINISH[name] }), { name: `forge-${name}` }));

export class Forge {
  constructor() { this.by = new Map(); }
  _of(name) { let b = this.by.get(name); if (!b) this.by.set(name, (b = { pos: [], nor: [], col: [], idx: [] })); return b; }

  /* A SURFACE from a function of (u, v), each 0 to 1, to a point; `color` a Color or a function of (u, v, point). Normals are measured on the surface; `flip` turns it inside out. */
  surface(name, nu, nv, P, color, flip = false) {
    const b = this._of(name), base = b.pos.length / 3, e = 1e-3, c0 = color?.isColor ? color : null;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = P(u, v), a = P(Math.min(1, u + e), v).sub(P(Math.max(0, u - e), v)), d = P(u, v + e).sub(P(u, v - e)), n = a.cross(d);
      if (n.lengthSq() < 1e-18) { const w = u < 0.5 ? u + 0.01 : u - 0.01; n.copy(P(w + 0.005, v).sub(P(w - 0.005, v)).cross(P(w, v + 0.02).sub(P(w, v - 0.02)))); }   // a point where the surface closes: the way it faces just beside it
      n.normalize(); if (flip) n.negate();
      const c = c0 ?? color(u, v, p);
      b.pos.push(p.x, p.y, p.z); b.nor.push(n.x, n.y, n.z); b.col.push(c.r, c.g, c.b);
    }
    const w = nv + 1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = base + i * w + j, c = a + w;
      if (flip) b.idx.push(a, a + 1, c, a + 1, c + 1, c); else b.idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
    return this;
  }
  /* A three geometry, placed. */
  add(name, geo, matrix, color) {
    const b = this._of(name), base = b.pos.length / 3, g = matrix ? geo.clone().applyMatrix4(matrix) : geo, p = g.attributes.position, n = g.attributes.normal, q = new THREE.Vector3(), turned = matrix && matrix.determinant() < 0;
    for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const c = color.isColor ? color : color(q); b.pos.push(q.x, q.y, q.z); b.nor.push(n.getX(i), n.getY(i), n.getZ(i)); b.col.push(c.r, c.g, c.b); }
    const ix = g.index, m = ix ? ix.count : p.count, at = (k) => base + (ix ? ix.getX(k) : k);
    for (let k = 0; k < m; k += 3) turned ? b.idx.push(at(k), at(k + 2), at(k + 1)) : b.idx.push(at(k), at(k + 1), at(k + 2));
    return this;
  }
  box(name, [x, y, z], [sx, sy, sz], color, rot = null, bevel = 0) {
    const g = bevel > 0 ? bevelBox(sx, sy, sz, bevel) : new THREE.BoxGeometry(sx, sy, sz), m = new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), v3(1, 1, 1));
    return this.add(name, g, m, color);
  }
  /* A flat outline (a THREE.Shape in its own x, y) with thickness `t`, its middle at `at`, facing along `dir`, its own x turned by `spin`. */
  plate(name, shape, t, at, dir, color, { spin = 0, bevel = 0, seg = 18 } = {}) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: t - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: seg });
    g.translate(0, 0, -(t - 2 * bevel) / 2);
    return this.add(name, g, facing(at, dir, spin), color);
  }
  /* TURNED ON A LATHE: `runs` is a list of profiles, each a list of [s along the axis, r], smooth within a run and creased between runs; `oval` [a, b] stretches it across its axis (b up). */
  turn(name, runs, at, dir, color, { seg = 28, oval = [1, 1], spin = 0, wrap = null, step = 0.016 } = {}) {
    const M = facing(at, dir, spin);
    for (const run0 of runs) {
      const run = [run0[0]]; for (let i = 1; i < run0.length; i++) { const [a, b] = [run0[i - 1], run0[i]], n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / step)); for (let k = 1; k <= n; k++) run.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }   // long straights cut up, so their color has points to sit on
      this.surface(name, run.length - 1, seg, (u, v) => {
        const k = u * (run.length - 1), i = Math.min(run.length - 2, Math.floor(k)), f = k - i, s = run[i][0] + (run[i + 1][0] - run[i][0]) * f, r = run[i][1] + (run[i + 1][1] - run[i][1]) * f, th = v * Math.PI * 2, q = wrap ? wrap(s, r, th) : r;
        return v3(q * oval[0] * Math.cos(th), q * oval[1] * Math.sin(th), s).applyMatrix4(M);
      }, color.isColor ? color : (u, v, p) => { const k = u * (run.length - 1), i = Math.min(run.length - 2, Math.floor(k)); return color(run[i][0] + (run[i + 1][0] - run[i][0]) * (k - i), v, p); }, true);
    }
    return this;
  }
  /* A TUBE along `path` (points from bend()), of radius `r` (a number, or a function of the length so far). `color(s, v, p, L)`: s the length so far. */
  tube(name, path, r, color, { seg = 20, caps = false } = {}) {
    const f = frames(path), R = typeof r === "function" ? r : () => r, n = path.length - 1;
    const P = (u, v) => { const k = Math.max(0, Math.min(n, u * n)), i = Math.min(n - 1, Math.floor(k)), t = k - i, A = f[i], B = f[i + 1], th = v * Math.PI * 2, s = A.s + (B.s - A.s) * t, rr = R(s, f[n].s), nn = A.n.clone().lerp(B.n, t).normalize(), bb = A.b.clone().lerp(B.b, t).normalize(); return A.p.clone().lerp(B.p, t).addScaledVector(nn, rr * Math.cos(th)).addScaledVector(bb, rr * Math.sin(th)); };
    this.surface(name, n, seg, P, color.isColor ? color : (u, v, p) => { const k = u * n, i = Math.min(n - 1, Math.floor(k)); return color(f[i].s + (f[i + 1].s - f[i].s) * (k - i), v, p, f[n].s); }, true);
    if (caps) for (const [e, dir] of [[f[0], -1], [f[n], 1]]) this.add(name, new THREE.CircleGeometry(R(e.s, f[n].s), seg), facing(e.p, e.t.clone().multiplyScalar(dir)), color.isColor ? color : color(e.s, 0, e.p, f[n].s));
    return this;
  }
  /* A hex head (a bolt or a nut) with its washer; `r` across the flats' half, `h` tall, standing on `at` along `dir`. */
  hex(name, at, dir, r, h, color, { washer = true, shank = 0, spin = 0 } = {}) {
    const d = V(dir).clone().normalize(), P = V(at);
    if (washer) this.add(name, new THREE.CylinderGeometry(r * 1.55, r * 1.55, h * 0.16, 20).rotateX(Math.PI / 2), facing(P.clone().addScaledVector(d, h * 0.08), d), color);
    const s = new THREE.Shape(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + spin, q = r / Math.cos(Math.PI / 6); k ? s.lineTo(q * Math.cos(a), q * Math.sin(a)) : s.moveTo(q * Math.cos(a), q * Math.sin(a)); } s.closePath();
    this.plate(name, s, h * 0.84, P.clone().addScaledVector(d, h * 0.58), d, color, { bevel: r * 0.12 });
    if (shank) this.add(name, new THREE.CylinderGeometry(r * 0.55, r * 0.55, Math.abs(shank), 12).rotateX(Math.PI / 2), facing(P.clone().addScaledVector(d, shank > 0 ? h + shank / 2 : shank / 2), d), color);
    return this;
  }
  /* A WELD round a tube: a rippled bead. */
  weld(name, at, dir, r, color, w = 0.0032, oval = [1, 1]) {
    const M = facing(at, dir), n = Math.max(36, Math.round((r * 2 * Math.PI) / 0.004) * 2);
    return this.surface(name, n, 6, (u, v) => { const th = u * Math.PI * 2, a = v * Math.PI * 2, k = w * (0.82 + 0.3 * Math.abs(Math.sin(th * n * 0.25))), q = r + k * 0.75 * Math.cos(a); return v3(q * oval[0] * Math.cos(th), q * oval[1] * Math.sin(th), k * 1.25 * Math.sin(a)).applyMatrix4(M); }, color);
  }
  /* Everything another Forge holds, placed by `matrix` (a mirror image too), so a thing is drawn once in its own frame and stood wherever a car has it. */
  join(other, matrix = null) {
    if (!matrix) {   // where it already stands
      for (const [name, a] of other.by) { const b = this._of(name), base = b.pos.length / 3; for (const k of ["pos", "nor", "col"]) { const from = a[k], to = b[k]; for (let i = 0; i < from.length; i++) to.push(from[i]); } for (let i = 0; i < a.idx.length; i++) b.idx.push(base + a.idx[i]); }
      return this;
    }
    const q = new THREE.Vector3(), N = new THREE.Matrix3().getNormalMatrix(matrix), turned = matrix.determinant() < 0;
    for (const [name, a] of other.by) {
      const b = this._of(name), base = b.pos.length / 3;
      for (let i = 0; i < a.pos.length; i += 3) { q.set(a.pos[i], a.pos[i + 1], a.pos[i + 2]).applyMatrix4(matrix); b.pos.push(q.x, q.y, q.z); q.set(a.nor[i], a.nor[i + 1], a.nor[i + 2]).applyMatrix3(N).normalize(); b.nor.push(q.x, q.y, q.z); b.col.push(a.col[i], a.col[i + 1], a.col[i + 2]); }
      for (let k = 0; k < a.idx.length; k += 3) turned ? b.idx.push(base + a.idx[k], base + a.idx[k + 2], base + a.idx[k + 1]) : b.idx.push(base + a.idx[k], base + a.idx[k + 1], base + a.idx[k + 2]);
    }
    return this;
  }
  pour({ cast = true } = {}) {
    const g = new THREE.Group();
    for (const [name, b] of this.by) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx);
      const m = new THREE.Mesh(geo, finish(name)); m.castShadow = cast; m.receiveShadow = true; g.add(m);
    }
    return g;
  }
  /* The same as plain arrays, for a renderer that is not three's (menu/gl.js): [finish's name, its metalness and roughness, positions, normals (-127 to 127), index, colors]. */
  arrays() { return [...this.by].map(([name, b]) => { const n = new Int8Array(b.nor.length); for (let i = 0; i < n.length; i++) n[i] = b.nor[i] * 127; return [name, FINISH[name], new Float32Array(b.pos), n, new Uint32Array(b.idx), new Float32Array(b.col)]; }); }
  get triangles() { let n = 0; for (const b of this.by.values()) n += b.idx.length / 3; return n; }
}

/* A matrix that stands a shape's own z along `dir` at `at`, its own y as near up as it can be. */
export function facing(at, dir, spin = 0) {
  const z = V(dir).clone().normalize(), up = Math.abs(z.y) > 0.94 ? v3(1, 0, 0) : v3(0, 1, 0), x = up.clone().cross(z).normalize(), y = z.clone().cross(x), m = new THREE.Matrix4().makeBasis(x, y, z);
  if (spin) m.multiply(new THREE.Matrix4().makeRotationZ(spin));
  return m.setPosition(V(at));
}
/* A path through `pts` with each corner bent to a radius, as a mandrel bender makes it: [x, y, z, R?]. Straight runs stay straight. */
export function bend(pts, R = 0.09, step = 0.14) {
  const P = pts.map((p) => v3(p[0], p[1], p[2])), out = [P[0].clone()];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1].clone().sub(P[i]), b = P[i + 1].clone().sub(P[i]), la = a.length(), lb = b.length(); a.normalize(); b.normalize();
    const ang = Math.PI - a.angleTo(b); if (ang < 0.02) { out.push(P[i].clone()); continue; }
    const r = pts[i][3] ?? R, t = Math.min(r * Math.tan(ang / 2), la * 0.49, lb * 0.49), rr = t / Math.tan(ang / 2), n = Math.max(3, Math.ceil(ang / step)), bis = a.clone().add(b).normalize(), c = P[i].clone().addScaledVector(bis, rr / Math.cos(ang / 2));
    const s = P[i].clone().addScaledVector(a, t).sub(c), ax = s.clone().cross(P[i].clone().addScaledVector(b, t).sub(c)).normalize();
    for (let k = 0; k <= n; k++) out.push(c.clone().add(s.clone().applyAxisAngle(ax, (ang * k) / n)));
  }
  out.push(P[P.length - 1].clone());
  /* long straights are cut up, so rust and tint have points to sit on */
  const fine = [out[0]];
  for (let i = 1; i < out.length; i++) { const d = out[i].distanceTo(out[i - 1]), n = Math.max(1, Math.ceil(d / 0.03)); for (let k = 1; k <= n; k++) fine.push(out[i - 1].clone().lerp(out[i], k / n)); }
  return fine.filter((p, i) => !i || p.distanceTo(fine[i - 1]) > 1e-5);
}
/* Frames carried along a path without twist. */
function frames(path) {
  const out = []; let n = null, s = 0;
  path.forEach((p, i) => {
    const t = (path[i + 1] ?? p).clone().sub(path[i - 1] ?? p).normalize();
    if (!n) { n = (Math.abs(t.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0)); }
    n = n.clone().addScaledVector(t, -n.dot(t)).normalize();
    if (i) s += p.distanceTo(path[i - 1]);
    out.push({ p, t, n, b: t.clone().cross(n), s });
  });
  return out;
}
export const endOf = (path, back = false) => { const n = path.length - 1; return back ? { at: path[0].clone(), dir: path[0].clone().sub(path[1]).normalize() } : { at: path[n].clone(), dir: path[n].clone().sub(path[n - 1]).normalize() }; };
export const lengthOf = (path) => path.reduce((s, p, i) => s + (i ? p.distanceTo(path[i - 1]) : 0), 0);

export function bevelBox(sx, sy, sz, b) {
  b = Math.min(b, sx / 3, sy / 3, sz / 3);
  const s = new THREE.Shape(), x = sx / 2 - b, y = sy / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: sz - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -(sz - 2 * b) / 2); return g;
}
/* The two-bolt flange: an oval plate with ears, its bolt holes `span` apart along its own x and a bore of radius `bore`. */
export function flangeShape(bore, span, ear = 0.017) {
  const s = new THREE.Shape(), R = bore + 0.013, d = span / 2, a = Math.acos((R - ear) / d);
  s.absarc(d, 0, ear, -a, a, false); s.absarc(0, 0, R, a, Math.PI - a, false); s.absarc(-d, 0, ear, Math.PI - a, Math.PI + a, false); s.absarc(0, 0, R, Math.PI + a, 2 * Math.PI - a, false); s.closePath();
  const h = new THREE.Path(); h.absarc(0, 0, bore, 0, Math.PI * 2, true); s.holes.push(h);
  return s;
}
export const ovalShape = (a, b, hole = 0) => { const s = new THREE.Shape(); s.absellipse(0, 0, a, b, 0, Math.PI * 2, false, 0); if (hole) { const h = new THREE.Path(); h.absellipse(0, 0, a - hole, b - hole, 0, Math.PI * 2, true, 0); s.holes.push(h); } return s; };

/* THE HEAT. How stainless and titanium color by how hot they ran: straw, bronze, purple, blue, then grey; `h` 0 (cold) to 1. */
const TINT = [[0, "#ffffff"], [0.16, "#f3ddb0"], [0.32, "#d9a45a"], [0.46, "#a8604f"], [0.58, "#7a4a86"], [0.72, "#4a63b8"], [0.86, "#6f9fcf"], [1, "#b9c3c9"]].map(([t, c]) => [t, rgb(c)]);
export function heat(h, base) {
  h = Math.max(0, Math.min(1, h)); let i = 0; while (i < TINT.length - 2 && h > TINT[i + 1][0]) i++;
  const c = TINT[i][1].clone().lerp(TINT[i + 1][1], (h - TINT[i][0]) / (TINT[i + 1][0] - TINT[i][0]));
  return c.multiply(base);
}
