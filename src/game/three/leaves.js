/* =====================================================================
   LEAVES, for the deep look (rich.js; Jay, 1 January 2027: "not smooth... Add texture, depth and detail"). A tree was a few dozen flat painted facets. Here it is what a tree is from a road: a trunk, and sprays of leaves hung all over the
   crown, with light through the gaps, dark inside and bright on the side the sun is on.

   THE PICTURE (`SPRAYS`): eight tiles painted once on the graphics chip (rich.js `bake`): two sprays of broad leaves, a spruce bough, bare twigs; short grass, tall grass gone to seed, weeds in flower, dry stalks. r: how light; g: how much of
   it is not leaf but twig, seed or petal; b: how deep in the spray; a: the shape.
   NEAR BY a tree is its trunk and some fifty sprays (about as many triangles as the faceted one had); FARTHER OFF it is a picture of itself, taken by the graphics chip from the near one, standing on two or three crossed cards: fewer
   triangles than the cone it stands in for.
   The woods (woods.js) and the far land (farland.js) go on choosing which trees are drawn and where; only the shape and the surface are from here.
   ===================================================================== */
import * as THREE from "three";
import { RICH, NOISE, bake } from "./rich.js";
import { WEAR, WEAR_GLSL, wearSheet } from "./wear.js";

export const TILES = [4, 2], T = { broad: 0, broad2: 1, bough: 2, twigs: 3, grass: 4, seed: 5, bloom: 6, dry: 7 };
export const SPRAYS = `
varying vec2 vUv;
${NOISE}
vec4 C; void lay(float a, vec3 v) { C = mix(C, vec4(v, 1.0), a); }
float seg(vec2 p, vec2 a, vec2 b, out float t) { vec2 d = b - a; t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t); }
const float E = 0.0028;
float on(float d) { return smoothstep(E, -E, d); }
/* a pointed leaf, its foot at a, l long, turned by an angle */
void leaf(vec2 p, vec2 a, float ang, float l, float w, float tone, float deep) { vec2 q = p - a; float c = cos(ang), s = sin(ang); q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / l; if (q.x < -0.05 || q.x > 1.05 || abs(q.y) > w * 1.2) return;
  float x = clamp(q.x, 0.0, 1.0), lobes = 1.0 + 0.30 * abs(sin(x * 9.4)) - 0.12, e = w * lobes * pow(sin(3.14159 * pow(x, 0.72)), 0.85); float d = (abs(q.y) - e) * l, a1 = on(d); if (a1 <= 0.0) return;
  float rib = smoothstep(0.02, 0.0, abs(q.y)) * 0.16, side = q.y > 0.0 ? 0.09 : -0.07; lay(a1, vec3(clamp(tone + side + rib - 0.12 * smoothstep(0.6, 1.0, abs(q.y) / max(e, 0.01)), 0.0, 1.0), 0.0, deep)); }
void stem(vec2 p, vec2 a, vec2 b, float w0, float w1, float tone, float kind) { float t, d = seg(p, a, b, t); lay(on(d - mix(w0, w1, t)), vec3(tone, kind, 0.5)); }
void broad(vec2 p, float seed) {
  for (int i = 0; i < 7; i++) { float a = float(i) * 0.9 + seed; vec2 b = 0.5 + 0.36 * vec2(cos(a), sin(a)) * (0.6 + 0.4 * h1(vec2(float(i), seed))); stem(p, vec2(0.5), b, 0.010, 0.003, 0.25, 1.0); }
  for (int i = 0; i < 210; i++) { float f = float(i) / 210.0; vec2 h = h2(vec2(float(i), seed)), g = h2(vec2(seed, float(i) + 7.0)); float a = h.x * 6.283, r = 0.41 * pow(h.y, 0.60) * (0.82 + 0.28 * sin(a * 3.0 + seed)) * mix(1.0, 0.86, f); vec2 c = 0.5 + r * vec2(cos(a), sin(a)); if (length(p - c) > 0.10) continue;
    leaf(p, c, a + (g.x - 0.5) * 2.6 - 0.35, 0.052 + 0.034 * g.y, 0.34, 0.20 + 0.62 * f + 0.14 * (g.x - 0.5), 1.0 - f); }
}
void bough(vec2 p) {   // it grows from the left edge to the right
  float droop = 0.10 * p.x * p.x; p.y += droop - 0.02;
  for (int k = 0; k < 18; k++) { float f = float(k / 2) / 9.0, sd = mod(float(k), 2.0) < 0.5 ? 1.0 : -1.0, j = h1(vec2(float(k), 3.0)); vec2 a = vec2(0.03 + f * 0.86, 0.5), dir = normalize(vec2(0.80 + 0.2 * j, sd * (0.62 + 0.3 * j))); float l = (0.36 * (1.0 - f) + 0.075) * (0.62 + 0.55 * j);
    vec2 q = p - a; float s = dot(q, dir), t = dot(q, vec2(-dir.y, dir.x)); if (s < -0.02 || s > l + 0.03) continue;
    float len = 0.026 * (1.0 - 0.45 * clamp(s / l, 0.0, 1.0)), comb = abs(fract((s - abs(t) * 0.75) * 74.0 + j) - 0.5); float a1 = smoothstep(0.44, 0.30, comb) * smoothstep(len, len * 0.72, abs(t)) * step(0.0, s + 0.01) * smoothstep(l + 0.025, l + 0.01, s + abs(t) * 0.5);
    lay(smoothstep(0.0055, 0.003, abs(t)) * step(0.0, s) * step(s, l), vec3(0.20, 0.8, 0.5)); lay(a1, vec3(0.28 + 0.42 * s / l + 0.22 * (j - 0.5) + 0.16 * (1.0 - abs(t) / len), 0.0, 1.0 - s / l)); }
  float c = abs(fract((p.x - abs(p.y - 0.5) * 0.7) * 70.0) - 0.5), w = 0.032 * (1.0 - 0.6 * p.x); lay(smoothstep(0.44, 0.30, c) * smoothstep(w, w * 0.7, abs(p.y - 0.5)) * step(p.x, 0.965), vec3(0.50 + 0.25 * p.x, 0.0, 0.3)); lay(on(abs(p.y - 0.5) - 0.006 * (1.3 - p.x)) * step(p.x, 0.93), vec3(0.22, 1.0, 0.4));
}
void twigs(vec2 p) { for (int i = 0; i < 9; i++) { float fi = float(i); vec2 h = h2(vec2(fi, 31.0)); vec2 a = vec2(0.02, 0.5) + vec2(0.55 * h.x * step(0.5, fi), 0.0), b = a + vec2(0.42 + 0.3 * h.y, (h1(vec2(fi, 8.0)) - 0.5) * 0.9); b = clamp(b, 0.03, 0.97); stem(p, a, b, 0.0095, 0.003, 0.45, 1.0);
    for (int k = 0; k < 5; k++) { float f = 0.25 + 0.16 * float(k); vec2 g = h2(vec2(fi * 7.0 + float(k), 5.0)), c = mix(a, b, f); stem(p, c, clamp(c + vec2(0.10 + 0.16 * g.x, (g.y - 0.5) * 0.42), 0.02, 0.98), 0.0045, 0.0016, 0.5, 1.0); } } }
/* a blade from the ground at x, bent over to another, h tall */
void blade(vec2 p, float x, float to, float h, float w, float tone, float kind) { if (p.y > h + 0.01) return; float t = clamp(p.y / h, 0.0, 1.0), cx = x + (to - x) * t * t; lay(on(abs(p.x - cx) - w * (1.0 - t * t) - 0.0006) * step(p.y, h), vec3(clamp(tone * (0.35 + 0.75 * t) + (p.x > cx ? 0.05 : -0.05), 0.0, 1.0), kind, 1.0 - t)); }
void grass(vec2 p, float n, float tall, float wide, float seed, float kind) { for (int i = 0; i < 90; i++) { if (float(i) >= n) break; vec2 h = h2(vec2(float(i), seed)), g = h2(vec2(seed, float(i) + 3.0)); float x = 0.5 + (h.x - 0.5) * 0.66; blade(p, x, clamp(x + (x - 0.5) * 0.45 + (g.x - 0.5) * 0.36, 0.04, 0.96), tall * (0.45 + 0.55 * h.y) * (1.0 - 0.5 * abs(x - 0.5)), wide * (0.7 + 0.6 * g.y), 0.48 + 0.42 * g.y + 0.1 * float(i) / n, kind * step(0.5, g.x)); } }
void heads(vec2 p, float seed, float petals) { for (int i = 0; i < 13; i++) { vec2 h = h2(vec2(float(i), seed + 40.0)); float x = 0.5 + (h.x - 0.5) * 0.5, to = clamp(x + (h.x - 0.5) * 0.55, 0.08, 0.92), t = 0.58 + 0.36 * h.y; if (abs(p.x - to) > 0.14 && abs(p.x - x) > 0.3) continue; blade(p, x, to, t, 0.0042, 0.62, 0.35);
    vec2 q = p - vec2(to, t); if (petals < 0.5) { float l = 0.13, s = clamp(-q.y / l, 0.0, 1.0); lay(on(abs(q.x - (to - x) * 0.0 - 0.0) - 0.015 * sin(3.14159 * s) * (0.65 + 0.5 * abs(sin(q.y * 190.0)))) * step(q.y, 0.0) * step(-l, q.y), vec3(0.74 + 0.2 * h.y, 0.9, 0.2)); }
    else for (int k = 0; k < 16; k++) { vec2 g = h2(vec2(float(k), float(i) + seed)), c = (g - vec2(0.5, 0.85)) * vec2(0.085 * (1.3 - g.y), 0.15); float d = length(q - c); lay(on(d - 0.0085), vec3(0.80 + 0.25 * g.x - 0.3 * smoothstep(0.004, 0.0, d), 1.0, 0.0)); } } }
void main() {
  vec2 g = vUv * vec2(${TILES[0]}.0, ${TILES[1]}.0), i = floor(g), p = g - i; int k = int(i.x + 0.5) + int(i.y + 0.5) * ${TILES[0]}; C = vec4(0.45, 0.0, 0.5, 0.0);
  if (k == ${T.broad}) broad(p, 2.0); else if (k == ${T.broad2}) broad(p, 5.0); else if (k == ${T.bough}) bough(p); else if (k == ${T.twigs}) twigs(p);
  else if (k == ${T.grass}) grass(p, 74.0, 0.80, 0.0085, 3.0, 0.0); else if (k == ${T.seed}) { grass(p, 46.0, 0.72, 0.0075, 11.0, 0.3); heads(p, 1.0, 0.0); } else if (k == ${T.bloom}) { grass(p, 40.0, 0.52, 0.0095, 19.0, 0.0); heads(p, 6.0, 1.0); } else { grass(p, 52.0, 0.86, 0.0060, 29.0, 1.0); heads(p, 9.0, 0.0); }
  float e = min(min(p.x, 1.0 - p.x), 1.0 - p.y); C.a *= smoothstep(0.008, 0.030, k < 4 && k != ${T.bough} && k != ${T.twigs} ? min(e, p.y) : min(min(1.0 - p.x, 1.0 - p.y), k < 4 ? p.y : min(p.x, p.y + 0.008))); gl_FragColor = C;
}`;

/* ---- the shapes: 1 tall, standing on the ground, as woods.js has its own ---- */
const noise = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/* corners with a place on the picture, the way the light takes them, and `lk`: how light, and 1 where it is bark */
class Spray {
  constructor() { this.p = []; this.n = []; this.u = []; this.k = []; this.i = []; }
  at(p, n, u, v, lit, bark = 0) { this.p.push(...p); this.n.push(...n); this.u.push(u, v); this.k.push(lit, bark); return this.p.length / 3 - 1; }
  /* `g` below: clear of the tile beside it on the picture, which a far or slanted card would show a line of */
  /* a card: its foot's middle `o`, `U` along it and `V` across it; `tile` of the picture (null: the whole of one); `way`(p) its normal; `lit`(p) how light */
  card(o, U, V, tile, way, lit, cols = TILES[0], rows = TILES[1], from = 0.5) {
    const tx = tile % cols, ty = Math.floor(tile / cols), c = [[0, -from], [1, -from], [1, 1 - from], [0, 1 - from]].map(([a, b]) => { const p = add(add(o, U, a), V, b); const g = cols === TILES[0] ? 0.022 : 0.004; return this.at(p, way(p), (tx + g + a * (1 - 2 * g)) / cols, (ty + g + (b + from) * (1 - 2 * g)) / rows, lit(p)); });
    this.i.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  }
  limb(a, b, r0, r1, n = 5) { const d = unit(add(b, a, -1)), s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s), L = Math.hypot(...add(b, a, -1)), ring = (o, r, v) => Array.from({ length: n + 1 }, (_, i) => { const q = (i / n) * 6.2832, w = add(s.map((x) => x * Math.cos(q)), t, Math.sin(q)); return this.at(add(o, w, r), w, i / n, v, 1, 1); }), A = ring(a, r0, a[1]), B = ring(b, r1, a[1] + L); for (let i = 0; i < n; i++) this.i.push(A[i], B[i], B[i + 1], A[i], B[i + 1], A[i + 1]); }
  done() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute("position", F(this.p, 3)); g.setAttribute("normal", F(this.n, 3)); g.setAttribute("uv", F(this.u, 2)); g.setAttribute("lk", F(this.k, 2)); g.setIndex(this.i); return g; }
}
export const HALF = { spruce: 0.27, maple: 0.47 };   // how far from its trunk the widest of each reaches, times its height
export function spruceNear(rings = 8, each = 5) {
  const S = new Spray(); S.limb([0, -0.06, 0], [0, 0.86, 0], 0.015, 0.003, 5);
  const way = (p) => unit([p[0] * 3.2, 0.42 + 0.25 * p[1], p[2] * 3.2]);
  for (let k = 0; k < rings; k++) {
    const f = k / (rings - 1), y = 0.13 + 0.72 * f ** 0.92, r = 0.235 * (1 - f) ** 0.8 + 0.05;
    for (let i = 0; i < each; i++) {
      const q = noise(k * 13 + i * 3.7), a = (i / each) * 6.2832 + k * 1.1 + (q - 0.5) * 0.5, l = r * (0.82 + 0.36 * q), out = [Math.cos(a), 0, Math.sin(a)], U = unit([out[0], -0.30 - 0.25 * (1 - f) + 0.55 * f, out[2]]), side = [-out[2], 0, out[0]], roll = (i % 2 ? 1 : -1) * (0.55 + 0.35 * q), V = unit(add(side.map((v) => v * Math.cos(roll)), [0, 1, 0], Math.sin(roll))), W = l * (1.02 + 0.25 * noise(i + k * 7));
      S.card([0, y + 0.02 * q, 0], U.map((v) => v * l), V.map((v) => v * W), T.bough, way, (p) => (0.34 + 0.86 * Math.min(1, Math.hypot(p[0], p[2]) / (r * 0.95))) * (0.72 + 0.38 * p[1]));
    }
  }
  for (const a of [0.3, 1.87]) S.card([0, 0.80, 0], [0, 0.215, 0], [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], T.bough, way, () => 1.05);
  return S.done();
}
const LOBES = [[0, 0, 0.80, 0.19], [0.4, 0.19, 0.64, 0.19], [2.5, 0.20, 0.61, 0.185], [4.6, 0.18, 0.67, 0.185], [1.5, 0.16, 0.46, 0.165], [3.6, 0.15, 0.45, 0.16], [5.5, 0.17, 0.49, 0.155]];
export function mapleNear(per = 7) {
  const S = new Spray(), G = Math.PI * (3 - Math.sqrt(5)); S.limb([0, -0.05, 0], [0.01, 0.46, 0], 0.024, 0.013, 6);
  LOBES.forEach(([a, d, y, r], k) => {
    const c = [Math.cos(a) * d, y, Math.sin(a) * d]; S.limb([0.008, 0.22 + 0.03 * k, 0], add(c, [0, -0.3 * r, 0]), 0.0085, 0.003, 3);
    for (let i = 0; i < per; i++) {
      const t = (i + 0.5) / per, yy = 0.96 - 1.62 * t, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), g = i * G + k * 2, o = [Math.cos(g) * rr, yy, Math.sin(g) * rr], p = add(c, o, r * 0.62), q = noise(k * 17 + i * 5.1), q2 = noise(k * 7 + i * 9.3);
      const N = unit(add(o, [q - 0.5, 0.35 * (q2 - 0.3), noise(i + k) - 0.5], 1.15)), T0 = unit(cross(N, Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), B0 = cross(N, T0), sp = q * 6.28, U = add(T0.map((v) => v * Math.cos(sp)), B0, Math.sin(sp)), V = cross(N, U), s = r * (1.42 + 0.34 * q2);
      S.card(add(p, U, -s / 2), U.map((v) => v * s), V.map((v) => v * s), i % 2 ? T.broad : T.broad2, (w) => unit([w[0] * 1.5 + (w[0] - c[0]) * 2.4, (w[1] - 0.50) * 1.3 + (w[1] - c[1]) * 2.0 + 0.12, w[2] * 1.5 + (w[2] - c[2]) * 2.4]), (w) => 0.50 + 0.50 * Math.min(1, Math.max(0, (w[1] - 0.30) / 0.55)) * 0.75 + 0.42 * Math.min(1, Math.hypot(w[0], (w[1] - 0.6) * 0.9, w[2]) / 0.36) - 0.24);
    }
  });
  return S.done();
}
export function bareNear() {
  const S = new Spray(); S.limb([0, -0.05, 0], [0.01, 0.52, 0], 0.022, 0.011, 6); const way = (p) => unit([p[0], 0.4, p[2]]);
  for (let i = 0; i < 9; i++) { const f = i / 9, a = i * 2.4, y = 0.24 + 0.32 * f, l = 0.50 - 0.20 * f, up = 0.75 + 0.9 * f, d = unit([Math.cos(a), up, Math.sin(a)]), e = add([0, y, 0], d, l * 0.55); S.limb([0, y, 0], e, 0.0085, 0.0035, 3);
    for (const [o, k, q] of [[[0, y, 0], 0.9, 0], [add([0, y, 0], d, l * 0.35), 0.8, 1.3]]) { const s = unit(cross(d, [Math.cos(q + i), 0.3, Math.sin(q + i)])); S.card(o, d.map((v) => v * l * k), s.map((v) => v * l * k * 0.9), T.twigs, way, () => 0.95); } }
  return S.done();
}
/* a tree seen from farther off: `n` crossed cards of its own picture (PICS) */
export const PICS = { spruce: 0, maple: 1, bare: 2, maple2: 3 };
export function treeCards(kind, n) {
  const S = new Spray(), h = HALF[kind === "spruce" ? "spruce" : "maple"], way = (p) => unit([p[0] / h * 1.1, 0.30 + 0.5 * p[1], p[2] / h * 1.1]);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + 0.4, V = [Math.cos(a) * 2 * h, 0, Math.sin(a) * 2 * h]; const t = PICS[kind === "maple" && i % 2 ? "maple2" : kind], b = S.p.length / 3; S.card([0, -0.03, 0], [0, 1.06, 0], V, t, way, () => 1, 4, 1); for (let k = 0; k < 4; k++) { const u = [[0, 0], [0, 1], [1, 1], [1, 0]][k]; S.u[(b + k) * 2] = (t + 0.004 + u[0] * 0.992) / 4; S.u[(b + k) * 2 + 1] = u[1]; } }   // the card runs up, its picture stands up
  return S.done();
}

/* ---- the surface ---- */
const BARK_GL = "vec3(0.120, 0.092, 0.070)";
const LEAF = { tSpray: { value: null }, tTree: { value: null } };
const ALPHA = (size) => `vec2 px = vUvL * vec2(${size}); vec2 ax = dFdx(px), ay = dFdy(px); float lod = max(0.0, 0.5 * log2(max(dot(ax, ax), dot(ay, ay)) + 1e-8)); float al = s.a * (1.0 + lod * 0.28);`;   // a small copy of a spray is thinner than the spray: made up for, or a tree thins out as it goes away
/* `far`: it reads the trees' own pictures, and takes no shadow */
export function leafMaterial(far) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    WEAR.tWear.value ??= wearSheet(); Object.assign(s.uniforms, WEAR, RICH, LEAF);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 lk; varying vec2 vUvL, vLk; varying vec3 vSpot; uniform float uT;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvUvL = uv; vLk = lk; vec4 foot = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float gust = sin(uT * 0.9 + foot.x * 0.05 + foot.z * 0.07) * 0.6 + sin(uT * 2.3 + foot.x * 0.31) * 0.4;
transformed.xz += vec2(0.008, 0.005) * gust * position.y * position.y${far ? "" : " + (1.0 - lk.y) * 0.0022 * sin(uT * vec2(5.1, 4.3) + position.yx * 40.0 + foot.x)"}; vSpot = (instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vUvL, vLk; varying vec3 vSpot; uniform sampler2D ${far ? "tTree" : "tSpray"}; float lAl, lThin;\n${WEAR_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
lThin = 0.0;
{ vec4 s = texture2D(${far ? "tTree" : "tSpray"}, vUvL); ${ALPHA(far ? "1024.0, 512.0" : "2048.0, 1024.0")}
  if (vLk.y > 0.5) { wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); lAl = 1.0; float b = wearAt(vec2(vUvL.x * 0.9, vUvL.y * 2.2), 2.0, 1.0).b, g = wearAt(vec2(vUvL.x, vUvL.y * 9.0), 1.0, 1.0).a; diffuseColor.rgb = mix(${BARK_GL}, vec3(0.30, 0.31, 0.29), smoothstep(0.55, 0.75, g) * 0.35) * (0.45 + 1.1 * b); }
  else { ${far ? "" : "if (vUvL.x < 0.5 && vUvL.y < 0.5)"} al *= smoothstep(${far ? "0.06, 0.24" : "0.14, 0.40"}, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));   // a card seen from its edge would be a green blade sticking out of the crown
    lAl = clamp((al - 0.42) / max(fwidth(al), 0.06) + 0.5, 0.0, 1.0); if (lAl < 0.30) discard;
    vec3 c = diffuseColor.rgb, warm = c * vec3(1.22, 1.06, 0.72); c = mix(c, warm, fract(s.r * 5.3 + vSpot.y * 0.13) * 0.5); diffuseColor.rgb = mix(c * (${far ? "0.10 + 2.35" : "0.16 + 1.95"} * s.r), ${BARK_GL} * (0.5 + s.r), s.g) * vLk.x; lThin = (1.0 - s.g) * (0.35 + 0.65 * s.r); } }`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0) * lThin; reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.9, 1.0, 0.35) * directionalLights[0].color * through * 0.16 * vLk.x; }   // the sun through the leaves
#endif
if (uCloud > 0.0) { float cs = cloudOn(vSpot.xz); reflectedLight.directDiffuse *= cs; }`)
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a = lAl;");
  };
  m.customProgramCacheKey = () => `leaves${far ? "-far" : ""}`;
  return m;
}
/* and its shadow, with the gaps in it */
export function leafShadow() {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LEAF);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 lk; varying vec2 vUvL; varying float vBk;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvUvL = uv; vBk = lk.y;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vUvL; varying float vBk; uniform sampler2D tSpray;").replace("void main() {", "void main() {\nif (vBk < 0.5 && texture2D(tSpray, vUvL).a < 0.45) discard;");
  };
  d.customProgramCacheKey = () => "leaf-shadow"; return d;
}

/* THE TREES' OWN PICTURES, each taken from the side with no light on it: r its tone, g bark, a its shape */
function takeTrees(renderer) {
  const rt = new THREE.WebGLRenderTarget(1024, 512, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 }); rt.texture.anisotropy = 4;
  const m = new THREE.ShaderMaterial({ uniforms: LEAF, side: THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending, vertexShader: "attribute vec2 lk; varying vec2 v, k; varying float d; void main() { v = uv; k = lk; d = normalize(normal).z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D tSpray; varying vec2 v, k; varying float d; void main() { vec4 s = texture2D(tSpray, v); if (k.y > 0.5) s = vec4(0.5, 1.0, 0.0, 1.0); if (s.a < 0.42) discard; gl_FragColor = vec4(clamp(s.r * k.x * (0.70 + 0.30 * d), 0.0, 1.0), s.g, 0.0, 1.0); }" });
  const geos = [spruceNear(10, 7), mapleNear(10), bareNear(), null], sc = new THREE.Scene(), was = renderer.getRenderTarget(), auto = renderer.autoClear, col = new THREE.Color(), al = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate; renderer.getClearColor(col);
  geos[3] = geos[1]; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(new THREE.Color(0.42, 0, 0), 0); renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.clear(true, true, false);
  geos.forEach((g, i) => { const h = i === 0 ? HALF.spruce : HALF.maple, o = new THREE.Mesh(g, m), cam = new THREE.OrthographicCamera(-h, h, 1.03, -0.03, 0, 4); o.frustumCulled = false; o.rotation.y = i === 3 ? 1.9 : 0.3; cam.position.set(0, 0, 2); cam.updateMatrixWorld(); sc.clear(); sc.add(o); rt.viewport.set(i * 256, 0, 256, 512); renderer.setRenderTarget(rt); renderer.render(sc, cam); });
  rt.viewport.set(0, 0, 1024, 512); renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh; m.dispose(); geos.slice(0, 3).forEach((g) => g.dispose());
  return rt.texture;
}
let paintedBy = null;   // as rich.js paintAll
export function paintLeaves(renderer) { if (paintedBy === renderer) return !!LEAF.tSpray.value; paintedBy = renderer; LEAF.tSpray.value = LEAF.tTree.value = null; const t = bake(renderer, 2048, 1024, SPRAYS, { sharp: 4 }); if (!t) return false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; LEAF.tSpray.value = t; LEAF.tTree.value = takeTrees(renderer); return true; }
export { LEAF, ALPHA };
