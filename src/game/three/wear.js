/* =====================================================================
   A WORLD THAT HAS BEEN USED (Jay, 26 December 2026, after driving the wet-road reflections: they "highlight how lacking in texture and detail the rest of the world is. Everything feels flat and paper thin. No dents or dings or
   scratches. It doesn't feel like you're on a highway that really exists. Can we make the highway itself look real, used, fixed and used and fixed again? I am not looking for hyper photorealism, but perhaps just realism within the
   world we already have").

   THE WEAR SHEET: four square pictures, worked out in code (no image files), that every worn thing reads: grain (stones, mottling, stains), cracks (open ones, ones sealed with tar, a net of them), scuffs (rubber, scratches, the
   drips under a joint, chips) and rock. Each repeats, so none is ever read alone: two sizes of it that do not come round together are laid over each other, and a slow noise says where each shows.
   What a place HAS is not in a picture but in a sum on its own spot (`hash`): which lot of pavement it is, where a patch was cut and how big, which seam was sealed. So no two stretches are the same and nothing comes round again, and a
   patch's edge is sharp however near the camera is.

   THE ROAD (`wornRoad`) needs to know where along and across itself it is, so each of its corners carries `way`: m along the highway, m right of the lanes' left edge, the lanes' width there, and what it is (2 pavement, up to 3 the
   city's deck, whose slabs meet in steel joints). A piece of pavement without one (a junction of the old maps) reads three's own answer for a missing attribute, w = 1, and is worn by its place on the ground.
   DRAWN WEAR IS NEVER A POTHOLE: those jolt the car (game/potholes.js), and are a black hole in a pale ragged ring. A patch is a rectangle with straight sides, never darker than PATCH_DARK of the road round it.

   Drawing only; nothing here is read by the sim. Every number [invented, for Jay] unless it says otherwise. With no WebGL2, or no numbers to put in the sheet, everything keeps the flat look it had.
   ===================================================================== */
import * as THREE from "three";
import { MATTE } from "./bloom.js";
import { keyOf } from "./gloss.js";
import { RICH, RICH_GLSL, TILE, clouded } from "./rich.js";

export const SHEET = 512, GRAIN = 0, CRACK = 1, SCUFF = 2, ROCK = 3;
export const PATCH_DARK = 0.6;   // the darkest a patch is, beside the pavement it was cut into (a pothole's hole is under 0.1)
export const DECK_JOINT = 34;    // m between the steel joints of the city's deck

/* ---- the sheet, in plain numbers, so a check in Node makes the same one ---- */
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* soft noise that meets at the edges: `nx` by `ny` lattice cells a side, added to `out` times `k` */
function soft(out, N, nx, ny, seed, k) {
  const r = rnd(seed), L = Float32Array.from({ length: nx * ny }, r), ix = new Int32Array(N), jx = new Int32Array(N), fx = new Float32Array(N);
  for (let x = 0; x < N; x++) { const u = (x / N) * nx, i = Math.floor(u), f = u - i; ix[x] = i; jx[x] = (i + 1) % nx; fx[x] = f * f * (3 - 2 * f); }
  for (let y = 0; y < N; y++) {
    const v = (y / N) * ny, j = Math.floor(v), g = v - j, b = g * g * (3 - 2 * g), r0 = j * nx, r1 = ((j + 1) % ny) * nx, o = y * N;
    for (let x = 0; x < N; x++) { const a = fx[x], p = L[r0 + ix[x]], q = L[r0 + jx[x]], s = L[r1 + ix[x]], t = L[r1 + jx[x]]; out[o + x] += k * ((p + (q - p) * a) * (1 - b) + (s + (t - s) * a) * b); }
  }
  return out;
}
const field = (N, list, seed) => { const f = new Float32Array(N * N); let t = 0; list.forEach(([nx, ny, k], i) => { soft(f, N, nx, ny, seed + i * 131, k); t += k; }); for (let i = 0; i < f.length; i++) f[i] /= t; return f; };
/* scattered points, one a cell: for each pixel, how far the nearest is and how much farther the next (0 on the line between two), in cells; and the nearest's own number */
function cells(N, n, m, seed, warp = null, amp = 0) {
  const r = rnd(seed), P = Array.from({ length: n * m }, () => [r(), r(), r()]), d1 = new Float32Array(N * N), gap = new Float32Array(N * N), id = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, w = warp ? (warp[o] - 0.5) * amp : 0, u = (x / N) * n + w, v = (y / N) * m + w, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, k = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = P[(((j + q) % m) + m) % m * n + (((i + p) % n) + n) % n], dx = i + p + c[0] - u, dy = j + q + c[1] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; k = c[2]; } else if (d < b) b = d; }
    d1[o] = a; gap[o] = b - a; id[o] = k;
  }
  return { d1, gap, id };
}
/* rock's blocks, n across and m up: how far it is to the next block's edge, and how high each face stands, which is flat and tilts its own way */
function blocks(N, n, m, seed, warp, amp) {
  const r = rnd(seed), P = Array.from({ length: n * m }, () => [r(), r(), r(), r() - 0.5, r() - 0.5]), gap = new Float32Array(N * N), high = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, w = (warp[o] - 0.5) * amp, u = (x / N) * n + w, v = (y / N) * m + w * 0.6, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, k = null, X = 0, Y = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = P[((((j + q) % m) + m) % m) * n + (((i + p) % n) + n) % n], dx = i + p + 0.1 + 0.8 * c[0] - u, dy = j + q + 0.1 + 0.8 * c[1] - v, d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.8 + 0.2 * (Math.abs(dx) + Math.abs(dy)); if (d < a) { b = a; a = d; k = c; X = dx; Y = dy; } else if (d < b) b = d; }
    gap[o] = b - a; high[o] = clamp(0.2 + 0.6 * k[2] + X * k[3] * 0.9 + Y * k[4] * 0.9);
  }
  return { gap, high };
}
/* a wandering line stamped into `out`, soft at its sides, meeting itself at the edges */
function line(out, N, x, y, dx, dy, len, wide, k, r, wander) {
  let a = Math.atan2(dy, dx); const a0 = a, R = Math.ceil(wide + 1.5);
  for (let q = 0; q < len; q++) {
    a += (r() - 0.5) * wander; a += (a0 - a) * 0.06; x += Math.cos(a); y += Math.sin(a);
    const w = wide * (0.75 + 0.5 * r()), X = Math.round(x), Y = Math.round(y);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(X + i - x, Y + j - y), s = k * clamp(w + 0.8 - d); if (s <= 0) continue; const o = ((((Y + j) % N) + N) % N) * N + ((((X + i) % N) + N) % N); if (out[o] < s) out[o] = s; }
  }
  return [x, y, a];
}
const put = (data, N, layer, chans) => { const o0 = layer * N * N * 4; for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) data[o0 + i * 4 + c] = clamp(chans[c][i]) * 255; };

export function sheetNumbers(N = SHEET) {
  const data = new Uint8Array(N * N * 4 * 4), n2 = N * N, zero = () => new Float32Array(n2);
  {   /* GRAIN. r: the stones' tone; g: how high they stand; b: slow mottling; a: stains, few and round-edged */
    const r = rnd(5), st = cells(N, 84, 84, 6), slow = field(N, [[4, 4, 1], [9, 9, 0.6], [21, 21, 0.32], [48, 48, 0.16]], 7), blot = field(N, [[7, 7, 1], [17, 17, 0.55], [43, 43, 0.3]], 9), tone = zero(), high = zero(), stain = zero();
    for (let i = 0; i < n2; i++) {
      const s = 1 - ease(0.18, 0.62, st.d1[i]), dust = r() - 0.5;
      tone[i] = 0.44 + (st.id[i] - 0.42) * 0.5 * s + dust * 0.2 + (st.id[i] > 0.93 ? 0.24 * s : 0); high[i] = 0.25 + 0.6 * s * (0.5 + 0.5 * st.id[i]) + dust * 0.12; stain[i] = ease(0.6, 0.76, blot[i]);
      slow[i] = clamp((slow[i] - 0.5) * 1.9 + 0.5);
    }
    put(data, N, GRAIN, [tone, high, slow, stain]);
  }
  {   /* CRACK, x along the road. r: open cracks; g: cracks sealed with tar, wider and wandering; b: the net a tired wheel track breaks into; a: middling noise */
    const r = rnd(41), open = zero(), tar = zero(), mid = field(N, [[13, 13, 1], [31, 31, 0.7], [70, 70, 0.4]], 43), warp = field(N, [[10, 10, 1], [24, 24, 0.5]], 47), net = cells(N, 30, 34, 45, warp, 1.6), al = zero();
    for (let i = 0; i < 4; i++) line(open, N, (i + r()) * (N / 4), 0, 0.1 * (r() - 0.5), 1, N, 0.55, 1, r, 0.55);   // across
    for (let i = 0; i < 3; i++) line(open, N, r() * N, (i + r()) * (N / 3), 1, 0.05 * (r() - 0.5), N * (0.4 + 0.5 * r()), 0.6, 1, r, 0.4);   // along
    for (let i = 0; i < 26; i++) line(open, N, r() * N, r() * N, r() - 0.5, r() - 0.5, 20 + r() * 70, 0.3, 0.8, r, 0.7);
    for (let i = 0; i < 3; i++) { const x = (i + 0.2 + 0.6 * r()) * (N / 3); line(tar, N, x, 0, 0.12 * (r() - 0.5), 1, N, 1.5, 1, r, 0.24); if (r() < 0.7) line(tar, N, x, r() * N, 1, 0.5 * (r() - 0.5), 40 + r() * 120, 1.3, 1, r, 0.22); }
    for (let i = 0; i < 2; i++) line(tar, N, r() * N, (i + 0.25 + 0.5 * r()) * (N / 2), 1, 0, N * (0.6 + 0.4 * r()), 1.6, 1, r, 0.16);
    for (let i = 0; i < n2; i++) al[i] = 1 - ease(0.02, 0.11, net.gap[i]);
    put(data, N, CRACK, [open, tar, al, mid]);
  }
  {   /* SCUFF, x along a wall, y up it. r: rubber, long low strokes; g: scratches to the bright metal; b: what has run down from the top; a: chips */
    const r = rnd(71), rub = zero(), scr = zero(), chip = zero(), run = field(N, [[46, 2, 1], [90, 3, 0.8], [170, 5, 0.6]], 73), ch = field(N, [[26, 26, 1], [60, 60, 0.6]], 79);
    const stroke = (out, x, y, len, wide, k, tilt) => { for (let q = 0; q < len; q++) { const f = q / len, e = k * ease(0, 0.18, f) * (1 - ease(0.55, 1, f)), Y = y + q * tilt; for (let j = -Math.ceil(wide) - 1; j <= wide + 1; j++) { const s = e * clamp(wide + 0.7 - Math.abs(j)) * (0.7 + 0.3 * r()), o = ((((Math.round(Y) + j) % N) + N) % N) * N + ((((x + q) % N) + N) % N); if (out[o] < s) out[o] = s; } } };
    for (let i = 0; i < 34; i++) { const y = Math.round(r() * N), x = Math.round(r() * N), l = 70 + r() * r() * 380; for (let q = 0, m = 1 + Math.floor(r() * 4); q < m; q++) stroke(rub, x + Math.round(r() * 40), y + Math.round((r() - 0.5) * 34), Math.round(l * (0.5 + 0.5 * r())), 1 + r() * 5, 0.35 + 0.65 * r(), (r() - 0.5) * 0.06); }
    for (let i = 0; i < 90; i++) stroke(scr, Math.round(r() * N), Math.round(r() * N), Math.round(24 + r() * 180), r() * 0.8, 0.4 + 0.6 * r(), (r() - 0.5) * 0.24);
    for (let i = 0; i < n2; i++) { run[i] = clamp((run[i] - 0.5) * 2.6 + 0.42); chip[i] = ease(0.73, 0.79, ch[i]); }
    put(data, N, SCUFF, [rub, scr, run, chip]);
  }
  {   /* ROCK, x along a face, y up it. r: tone, in beds; g: how far it stands out: blocks with flat, tilted faces, as rock breaks; b: its joints, open here and closed there; a: moss and lichen */
    const warp = field(N, [[3, 3, 1], [8, 8, 0.5]], 91), bed = field(N, [[2, 34, 1], [4, 78, 0.7], [9, 150, 0.4]], 93), fine = field(N, [[52, 60, 1], [120, 130, 0.8]], 99), m = field(N, [[8, 6, 1], [19, 17, 0.7], [50, 50, 0.6]], 101), show = field(N, [[6, 6, 1], [15, 15, 0.6]], 103), tone = zero(), high = zero(), crk = zero(), moss = zero(), big = blocks(N, 5, 9, 95, warp, 0.9), small = blocks(N, 15, 30, 97, warp, 1.4);
    for (let i = 0; i < n2; i++) {
      const c = Math.max((1 - ease(0.01, 0.05, big.gap[i])) * ease(0.35, 0.55, show[i]), 0.5 * (1 - ease(0.01, 0.06, small.gap[i])) * ease(0.5, 0.66, show[i]));
      crk[i] = c; high[i] = clamp(0.12 + 0.46 * big.high[i] + 0.2 * small.high[i] + 0.12 * fine[i] + 0.12 * bed[i] - 0.12 * c); tone[i] = clamp(0.5 + (bed[i] - 0.5) * 1.1 + (small.high[i] - 0.5) * 0.22 + (fine[i] - 0.5) * 0.6 + (big.high[i] - 0.5) * 0.3); moss[i] = ease(0.56, 0.7, m[i]);
    }
    put(data, N, ROCK, [tone, high, crk, moss]);
  }
  return data;
}
let sheet;   // made once a page
export function wearSheet() {
  if (sheet !== undefined) return sheet;
  const t = new THREE.DataArrayTexture(sheetNumbers(), SHEET, SHEET, 4);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (sheet = t);
}

/* What every worn material shares: the sheet, how much of the wear shows (0 none, for the before and after), and the pavement's own colour, which shows through worn paint. */
export const PAVE = 0x45474d;   // the asphalt picture's own mean (textures.js asphalt)
export const WEAR = { tWear: { value: null }, uWear: { value: 1 }, uSoft: { value: 0 }, uPave: { value: new THREE.Color(PAVE) }, uPaveBy: { value: new THREE.Color(1, 1, 1) } };

export const WEAR_GLSL = /* glsl */ `
uniform highp sampler2DArray tWear; uniform float uWear, uSoft;   // uSoft: how much blurrier a copy of the sheet is read (in copies): the small-picture looks take one point of each big pixel, and what is finer than that sparkles as the car moves
vec4 wearOf(vec2 p, float layer) { return texture(tWear, vec3(p, layer), uSoft); }
/* THE SAME FOR LESS (a phone reads a slanted road's picture up to four times a pixel each time it is asked): only the cracks need that. For everything else the size of a pixel on the surface is worked out once, wB, and each read
   goes straight to the right copy of the sheet: \`tile\`, log2 of the m one copy covers. */
float wB;
float footLod(vec3 dx, vec3 dy) { float a = dot(dx, dx), b = dot(dy, dy); return uSoft + ${Math.log2(SHEET).toFixed(1)} + 0.35 * log2(max(a, b) + 1e-12) + 0.15 * log2(min(a, b) + 1e-12); }
vec4 wearAt(vec2 p, float layer, float tile) { return textureLod(tWear, vec3(p, layer), max(0.0, wB - tile)); }
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 hash4(vec2 p) { vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
/* a surface turned by a height that is not in its shape: h in m, seen from \`at\` (view space) */
vec3 bumped(vec3 n, vec3 at, float h) {
  vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); vec3 v = abs(det) * n - g; float q = dot(v, v); return q > 1e-24 && q < 1e12 ? v * inversesqrt(q) : n;
}
/* which way a face looks, in the world, from the picture alone */
vec3 faceOf(vec3 at) { vec3 c = cross(dFdx(at), dFdy(at)); return abs((c / max(length(c), 1e-12)) * mat3(viewMatrix)); }
/* 1 inside a shape whose signed distance is d (m), soft over a pixel w */
float inside(float d, float w) { return clamp(0.5 - d / max(w, 1e-4), 0.0, 1.0); }
/* a line of half width t round d = 0, thinner than a pixel fading out instead of breaking into dots */
float seam(float d, float t, float w) { return clamp((t + w * 0.5 - abs(d)) / max(w, 1e-4), 0.0, 1.0) * min(1.0, 2.0 * t / max(w, 1e-4)); }
${RICH_GLSL}`;
/* Worn, on top of whatever a material's shader already does. `edit(s)` changes the shader; `tag` tells its program from the plain one's. */
export function wearing(m, tag, edit) {
  if (m.userData.worn) return m;
  m.userData.worn = true;
  const was = m.onBeforeCompile, key = keyOf(m);
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); WEAR.tWear.value ??= wearSheet(); Object.assign(s.uniforms, WEAR, RICH); edit(s); };
  m.customProgramCacheKey = () => `${key()}|${tag}`; m.needsUpdate = true;
  return m;
}

/* ---- THE ROAD ---- */
const ROAD_GLSL = /* glsl */ `
varying vec4 vWay; varying float vRim; varying vec3 vSpot;
float rTone, rRough, rHigh, rStone; vec3 rTint; vec2 rLean;   // rLean, rStone: the deep look's own stones (rich.js ASPH): which way the surface leans there, and how much of it is stone and not tar
/* A PATCH, at most one a cell of \`len\` m in a lane: x how far inside (signed, m), y its tone, z its own number (0: no patch here) */
vec3 patchIn(float s, float lane, float x, float len, float odds, float seed, float wob) {
  float c = floor(s / len); vec4 h = hash4(vec2(c + seed, lane * 7.0 + seed)), k = hash4(vec2(c * 3.0 + seed, lane + 41.0));
  if (h.x > odds) return vec3(9.0, 1.0, 0.0);
  float hl = mix(0.6, len * 0.4, h.y * h.y), hw = h.z < 0.45 ? 1.78 : mix(0.4, 1.2, k.x), at = (c + 0.5) * len + (k.y - 0.5) * (len - 2.0 * hl) * 0.9, cx = (k.z - 0.5) * (3.6 - 2.0 * hw);
  return vec3(max(abs(s - at) - hl, abs(x - cx) - hw) + wob, h.w < 0.72 ? mix(${PATCH_DARK.toFixed(2)}, 0.86, k.w) : mix(1.1, 1.24, k.w), h.w + 0.01);
}
void wearRoad(float depth) {
  bool own = vWay.w > 1.5; vec2 p = own ? vWay.xy : vSpot.xz; float s = p.x, o = p.y, deck = own ? clamp(vWay.w - 2.0, 0.0, 1.0) : 0.0;
  float lane = floor(o / 3.6), x = (o / 3.6 - lane) * 3.6 - 1.8, w = max(fwidth(p.x), fwidth(p.y)), off = own ? max(-o, o - vWay.z) : -1.0, on = own ? 1.0 - smoothstep(0.0, 0.25, off) : 0.0;
  float near = 1.0 - smoothstep(18.0, 60.0, depth * (1.0 + 0.8 * uSoft)); vec4 g = vec4(0.47, 0.4, 0.5, 0.0), g2 = g; if (near > 0.0) { g = wearAt(p / 2.7, 0.0, 1.43); g2 = wearAt(vec2(-p.y, p.x) / 7.9 + 0.37, 0.0, 2.98); }
  float slow = wearAt(p / vec2(61.0, 23.0), 0.0, 4.52).b, slower = wearAt(vec2(p.x / 211.0 + 0.2, p.y / 97.0), 0.0, 6.60).b, mid = wearAt(p / 9.3, 1.0, 3.22).a;
  /* THE LOTS: the pavement was laid, and laid again, in lengths; each has its own age, so its own grey and its own cracks */
  float lot = s / 150.0 + 0.35 * hash1(vec2(floor(lane * 0.5), 3.0)), lotAt = floor(lot), L = hash1(vec2(lotAt, floor(lane * 0.5) + 11.0)), age = clamp(L * 0.75 + (slower - 0.5) * 1.3 + 0.12, 0.0, 1.0);
  rTone = mix(0.86, 1.30, age) * (0.80 + 0.40 * slow) * (0.93 + 0.14 * mid); rRough = 0.0; rTint = mix(vec3(0.985, 1.0, 1.02), vec3(1.035, 1.0, 0.95), age);
  rLean = vec2(0.5); rStone = 1.0;
  if (uRich > 0.5) {
    vec4 a = texture2D(tAsph, p / ${TILE.asph.toFixed(2)}), b = texture2D(tAsph, vec2(p.y, -p.x) / ${(TILE.asph*3.7).toFixed(2)} + 0.29); float loose = smoothstep(0.42, 0.66, mid * 0.6 + slow * 0.4);   // worn to its stones in one place, tight and dark in the next
    rTone *= mix(1.0, 0.40 + 1.42 * a.b, 0.55 + 0.45 * loose) * (1.10 + 0.36 * b.b); rLean = mix(vec2(0.5), a.rg, 0.5 + 0.5 * loose); rHigh = near * mid * 0.004; rRough = -0.16 - 0.14 * a.a;
  } else {
  rTone *= 1.0 + near * ((g.r - 0.47) * 0.62 + (g2.r - 0.47) * 0.3);
  rHigh = near * (g.g * 0.0045 + mid * 0.004); }
  float fresh = 1.0;
  if (own) {
    /* WHERE THE WHEELS RUN: two darker, smoother tracks a lane, and the drip line between them */
    float track = exp(-pow((abs(x) - 0.84 - (mid - 0.5) * 0.16) / 0.34, 2.0)) * on, drip = exp(-pow((x + (slow - 0.5) * 0.3) / 0.24, 2.0)) * on;
    rTone *= 1.0 - track * (0.10 + 0.10 * age) * (0.6 + 0.8 * slow) - drip * (0.05 + 0.13 * slow) * (0.5 + mid); rRough -= track * 0.17; rHigh -= track * 0.004;
    rTone *= 1.0 - 0.30 * g2.a * drip;   // oil
  }
  /* THE LOT'S SEAMS, the joint between two passes of the paver */
  float ds = (lot - floor(lot + 0.5)) * 150.0 + (mid - 0.5) * 0.10, dj = o - 3.6 * floor(o / 3.6 + 0.5) + (mid - 0.5) * 0.12, tar = seam(ds, 0.05, w);
  if (own) tar = max(tar, seam(dj, 0.03, w) * smoothstep(0.42, 0.62, slow) * on);
  /* CRACKS: two sizes of the same picture that never come round together, shown where the pavement is old; the sealed ones where someone has been to seal them */
  vec4 c1 = wearOf(p / vec2(13.0, 11.7), 1.0), c2 = wearOf(vec2(p.x / 17.7 + 0.31, -p.y / 15.9 + 0.17), 1.0);
  float m1 = smoothstep(0.50, 0.62, slow + (age - 0.5) * 0.34), m2 = smoothstep(0.54, 0.66, slower * 0.6 + mid * 0.4 + (age - 0.5) * 0.3);
  float net = wearAt(p / vec2(5.1, 4.3), 1.0, 2.10).b * smoothstep(0.60, 0.72, slow * 0.7 + mid * 0.3) * smoothstep(0.45, 0.8, age);
  tar = max(tar, smoothstep(0.38, 0.62, max(c1.g * m1, c2.g * m2))); float open = max(max(c1.r * m2, c2.r * m1) * 0.9, net * 0.7);
  /* PATCHES: small ones, long ones a lane wide, and a trench cut right across for a pipe */
  if (own && off < 0.2) {
    float wob = (mid - 0.5) * 0.10 + (g.g - 0.4) * 0.03;
    for (int i = 0; i < 2; i++) {
      vec3 q = i == 0 ? patchIn(s, lane, x, 47.0, 0.34 + 0.3 * age, 5.0, wob) : patchIn(s, lane, x, 13.0, 0.10 + 0.34 * age * age, 91.0, wob);
      if (q.x > 0.5) continue;
      float a = inside(q.x, w); fresh = mix(fresh, 0.15, a); rTone = mix(rTone, q.y * (0.93 + 0.14 * slow) * (1.0 + near * (g2.r - 0.47) * 0.8), a * 0.92); rTint = mix(rTint, vec3(0.99, 1.0, 1.015), a);
      tar = max(tar * (1.0 - 0.8 * a), seam(q.x, 0.045, w) * (0.55 + 0.45 * step(0.4, fract(q.z * 17.0)))); open *= 1.0 - a * 0.9; rHigh += near * (fract(q.z * 9.0) < 0.5 ? 0.010 : -0.008) * smoothstep(0.03, -0.03, q.x);
    }
    float cut = floor(s / 113.0); vec4 h = hash4(vec2(cut, 77.0));
    if (h.x < 0.42) { float d = abs(s - (cut + 0.2 + 0.6 * h.y) * 113.0 - (o - 5.0) * (h.w - 0.5) * 0.16) - mix(0.22, 0.6, h.z) + wob, a = inside(d, w); rTone = mix(rTone, mix(0.7, 1.12, step(0.6, h.w)), a * 0.9); tar = max(tar, seam(d, 0.04, w)); open *= 1.0 - a; }
    /* RUBBER, where someone braked hard */
    float k = floor(s / 58.0); vec4 b = hash4(vec2(k + 13.0, lane));
    if (b.x < 0.24) { float len = mix(7.0, 26.0, b.y), f = (s - (k + 0.05) * 58.0 - b.z * (54.0 - len)) / len, dx = abs(abs(x - (b.w - 0.5) * 1.1 - f * f * (b.y - 0.5) * 0.9) - 0.76) - 0.10; if (f > 0.0 && f < 1.0) rTone *= 1.0 - 0.42 * inside(dx, max(w, 0.05)) * smoothstep(0.0, 0.25, f) * (1.0 - smoothstep(0.8, 1.0, f)) * (0.7 + 0.5 * g.r); }
    /* a line that was ground off when the lanes were moved */
    float gl = seam(dj - (L < 0.5 ? 0.42 : -0.38), 0.07, w) * step(0.62, hash1(vec2(lotAt, 29.0))) * step(fract(s / 9.0 + 0.3), 0.5); rTone *= 1.0 + 0.13 * gl * (0.5 + mid);
  }
  rStone = (1.0 - tar) * mix(0.55, 1.0, fresh);
  rTone = mix(rTone, 0.50, tar * 0.82); rRough -= tar * 0.42; rHigh += near * tar * 0.004;
  rTone *= 1.0 - open * 0.55; rHigh -= near * open * 0.012;
  if (own) {
    /* THE CITY'S DECK: concrete slabs end to end, a steel joint between each and the next, in a strip of paler concrete that has been broken out and poured again */
    if (deck > 0.5) { float d = abs(fract(s / ${DECK_JOINT.toFixed(1)}) - 0.5) * ${DECK_JOINT.toFixed(1)}, head = inside(d - 0.55 - (mid - 0.5) * 0.12, w), steel = inside(d - 0.15, w), slit = seam(d, 0.045, w); rTone = mix(rTone, 1.42 * (0.8 + 0.4 * mid), head * 0.8); rTint = mix(rTint, vec3(1.04, 1.0, 0.93), head); rTone = mix(rTone, 1.12, steel); rTone = mix(rTone, 0.16, slit); rRough -= steel * 0.35; rHigh += near * (steel - slit * 2.0) * 0.012; }
    /* THE SHOULDER: nobody drives there, so it is paler and dusty; what the tires throw off the lanes lies along it; and a strip of grooves to wake a driver */
    float sh = smoothstep(0.05, 0.7, off); rTone *= 1.0 + sh * (0.10 + 0.12 * (slow - 0.4)); rTint = mix(rTint, vec3(1.07, 1.0, 0.89), sh * 0.7);
    if (off > 0.0 && deck < 0.5) { float gr = inside(abs(off - 0.62) - 0.19, w) * (vWay.z < o + 3.0 ? 1.0 : 0.0), e = 0.5 + 0.5 * cos(s * 20.944); gr *= 1.0 - smoothstep(0.05, 0.16, w); rTone *= 1.0 - 0.34 * gr * e; rHigh -= near * gr * e * 0.012; }
    rTone *= 1.0 + sh * near * (step(0.80, g.r) * 0.5 + step(0.84, g2.r) * 0.4);
  }
  rTone = max(rTone, 0.12);
}
`;
export function wornRoad(m) {
  return wearing(m, "road", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 way; attribute float rim; varying vec4 vWay; varying float vRim; varying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWay = way; vRim = rim; vSpot = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${WEAR_GLSL}${ROAD_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
rTone = 1.0; rRough = 0.0; rHigh = 0.0; rTint = vec3(1.0);
if (uWear > 0.0) {
  wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition));
  /* its edge, broken away */
  if (vRim > 0.5) { float e = vRim - vWay.y, n = wearAt(vWay.xy / 3.1, 1.0, 1.63).a * 0.6 + wearAt(vWay.xy / 0.9, 0.0, -0.15).b * 0.4; if (e < (n - 0.36) * 0.75) discard; }
  wearRoad(vViewPosition.z); diffuseColor.rgb *= mix(vec3(1.0), rTone * rTint, uWear);
}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + rRough * uWear, 0.22, 1.0);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (uWear > 0.0) normal = bumped(normal, -vViewPosition, rHigh * uWear);\nif (uRich > 0.5) normal = leaned(normal, mix(vec2(0.5), rLean, rStone), 1.15);");
    s.fragmentShader = clouded(s.fragmentShader, "vSpot.xz");
    if (s.fragmentShader.includes("uTunRoad * tunLight")) s.fragmentShader = s.fragmentShader.replace("uTunRoad * tunLight", "uTunRoad * mix(1.0, rTone, uWear) * tunLight");   // inside a tunnel the lamps' own light is painted on (kit.js quiet): the wear in it too
  });
}
/* `way` and `rim` for a mesh of the road's: `of(x, y, i)` answers [along, across, the lanes' width, what it is, the pavement's right edge where it is broken (0: whole)] */
export function layWay(g, of) {
  const p = g.attributes.position, W = new Float32Array(p.count * 4), R = new Float32Array(p.count); let any = 0;
  for (let i = 0; i < p.count; i++) { const q = of(p.getX(i), p.getZ(i), i); if (!q) { W[i * 4 + 3] = 1; continue; } W.set(q.slice(0, 4), i * 4); R[i] = q[4] ?? 0; any++; }
  if (any) { g.setAttribute("way", new THREE.BufferAttribute(W, 4)); g.setAttribute("rim", new THREE.BufferAttribute(R, 1)); }
  return any;
}

/* ---- THE PAINT ON IT: worn through to the pavement, more in one place than the next, and cracked where that is; some lengths were painted again last year ---- */
export function wornPaint(m) {
  return wearing(m, "paint", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vSpot; uniform vec3 uPave, uPaveBy; vec2 pLean = vec2(0.5);\n${WEAR_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
{ wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); vec2 p = vSpot.xz; float slow = wearAt(p / 71.0, 0.0, 6.15).b, mid = wearAt(p / 6.1, 1.0, 2.61).a, g = wearAt(p / 1.3, 0.0, 0.38).r, c = wearAt(p / 7.7, 1.0, 2.94).r, w = fwidth(p.x) + fwidth(p.y);
  float gone = clamp((slow * 0.62 + mid * 0.38 - 0.42) * 2.6, 0.0, 0.92), k = smoothstep(gone - 0.16, gone + 0.16, mix(g * 0.9 + 0.1, 0.5 + 0.18 * (g - 0.5), smoothstep(0.03, 0.14, w))) * (1.0 - 0.7 * c);
  k = mix(1.0, min(1.0, 0.38 + 0.74 * k), uWear); if (uRich > 0.5) { vec4 a = texture2D(tAsph, p / ${TILE.asph.toFixed(2)}); pLean = a.rg; float chip = smoothstep(0.50, 0.72, a.a + (gone - 0.45) * 0.9); k = mix(k, k * (1.0 - 0.8 * chip), smoothstep(0.03, 0.0, w * 0.25)); diffuseColor.rgb *= 0.74 + 0.36 * a.b + 0.12 * (slow - 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.75, 0.70), smoothstep(0.45, 0.7, mid) * 0.6); }
  diffuseColor.rgb = mix(uPave * uPaveBy, diffuseColor.rgb * mix(1.0, 0.86 + 0.16 * slow, uWear), k); }`).replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (uRich > 0.5) normal = leaned(normal, pLean, 0.6);");
    s.fragmentShader = clouded(s.fragmentShader, "vSpot.xz");
  });
}

/* ---- THE GROUND: grass that is not one green: dry in one place, rank in the next, trodden and bare in a third ---- */
export const LAND_GLSL = /* glsl */ `
/* THE DEEP LOOK's (rich.js): the blades themselves near by, and over them the land's own patches: cut and uncut, dry, clover, bare earth; gLean is for the light on it */
vec2 gLean = vec2(0.5);
vec3 deepLand(vec2 p, vec3 c, float depth) {
  float a = wearAt(p / 83.0, 0.0, 6.38).b, b = wearAt(p.yx / 27.0 + 0.4, 0.0, 4.75).b, d = wearAt(p / 11.0, 1.0, 3.46).a, lum = dot(c, vec3(0.3, 0.6, 0.1)), near = 1.0 - smoothstep(40.0, 150.0, depth), e = wearAt(p / 4.3, 1.0, 2.1).a;
  vec4 t = texture2D(tLand, p / ${TILE.land.toFixed(2)}), t2 = texture2D(tLand, vec2(-p.y, p.x) / ${(TILE.land * 4.3).toFixed(2)} + 0.4), s = texture2D(tGrit, p / 2.9);
  float bare = smoothstep(0.57, 0.70, b * 0.55 + d * 0.3 + e * 0.15), dry = smoothstep(0.40, 0.68, a * 0.7 + e * 0.3), rank = smoothstep(0.55, 0.40, b * 0.6 + d * 0.4);
  vec3 green = lum * mix(vec3(0.92, 1.18, 0.40), vec3(0.58, 0.95, 0.34), rank), straw = lum * vec3(1.55, 1.28, 0.62), q = mix(green, straw, dry * 0.50);
  q = mix(q, straw * 1.15, smoothstep(0.62, 0.9, fract(t.b * 7.7)) * (0.18 + 0.5 * dry) * near);   // a dead blade among the green
  float shade = mix(1.0, (0.20 + 2.25 * t.b) * mix(1.0, 0.45 + 0.9 * t.a, near), 0.35 + 0.65 * near) * (0.62 + 1.05 * t2.b) * (0.70 + 0.34 * d + 0.26 * e); q *= shade;
  vec3 soil = lum * vec3(1.18, 0.88, 0.60) * (0.45 + 1.15 * s.b); bare *= 0.35 + 0.65 * smoothstep(0.62, 0.30, t.a); q = mix(q, soil, bare * 0.85);
  gLean = mix(mix(vec2(0.5), t.rg, near), s.rg, bare); return q;
}
vec3 landWear(vec2 p, vec3 c, float depth) {
  if (min(c.r, c.b) > 0.70 * c.g) return c * (0.93 + 0.10 * wearAt(p / 41.0, 0.0, 5.36).b + 0.04 * wearAt(p / 7.0, 1.0, 2.81).a);   // new snow: drifts, and none of what lies under it
  if (uRich > 0.5) return deepLand(p, c, depth);
  float a = wearAt(p / 83.0, 0.0, 6.38).b, b = wearAt(p.yx / 27.0 + 0.4, 0.0, 4.75).b, d = wearAt(p / 11.0, 1.0, 3.46).a, f = wearAt(p / 2.3, 0.0, 1.20).r, near = 1.0 - smoothstep(25.0, 90.0, depth);
  float lum = dot(c, vec3(0.3, 0.6, 0.1)), bare = smoothstep(0.60, 0.74, b * 0.6 + d * 0.4), dry = smoothstep(0.42, 0.72, a);
  c = mix(c, vec3(1.02, 1.0, 0.62) * lum, 0.30); float e = wearAt(p / vec2(5.3, 1.7) + 0.2, 2.0, 0.77).b; vec3 q = c * (0.62 + 0.70 * (0.55 * b + 0.45 * d)) * (1.0 + near * ((f - 0.47) * 0.9 + (e - 0.42) * 0.5));
  q = mix(q, vec3(1.35, 1.12, 0.52) * lum * (0.8 + 0.4 * d), dry * 0.42); return mix(q, vec3(1.02, 0.80, 0.56) * lum * (0.75 + 0.5 * f), bare * 0.62);
}
`;
export function wornLand(m) {
  return wearing(m, "land", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\n${WEAR_GLSL}${LAND_GLSL}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nwB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); diffuseColor.rgb = mix(diffuseColor.rgb, landWear(vSpot.xz, diffuseColor.rgb, vViewPosition.z), uWear);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (uWear > 0.0) { float near = 1.0 - smoothstep(12.0, 45.0, vViewPosition.z); if (near > 0.0) normal = bumped(normal, -vViewPosition, near * uWear * (wearAt(vSpot.xz / 11.0, 1.0, 3.46).a * 0.10 + wearAt(vSpot.xz / 1.9, 0.0, 0.93).g * 0.03)); if (uRich > 0.5) normal = leaned(normal, gLean, 1.0); }");
    s.fragmentShader = clouded(s.fragmentShader, "vSpot.xz");
  });
}

/* ---- ANYTHING ELSE BUILT: a wall, a shed, a barrier of the old frontage and the side roads (surroundings.js): grime by its place in the world, run down its sides, and a face that is not dead flat ---- */
export function wornThing(m, { rock = false, marks = true } = {}) {   // `marks` false: one that writes its own alpha
  return wearing(m, `thing${rock ? "r" : ""}${marks ? "" : "m"}`, (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vSpot; float tHigh;\n${WEAR_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
tHigh = 0.0;
if (uWear > 0.0) {
  wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition));
  vec3 a = faceOf(vViewPosition); float up = a.y, near = 1.0 - smoothstep(20.0, 70.0, vViewPosition.z);
  vec2 q = up > 0.72 ? vSpot.xz : vec2(a.x > a.z ? vSpot.z : vSpot.x, vSpot.y); float slow = wearAt(q / 19.0, 0.0, 4.25).b, mid = wearAt(q / 3.7, 1.0, 1.89).a, f = wearAt(q / 1.4, 0.0, 0.49).r, run = up > 0.72 ? 0.0 : wearAt(q / vec2(5.3, 9.0), 2.0, 2.41).b, t;
${rock ? `  vec4 k = wearAt(q / vec2(11.0, 9.0), 3.0, 3.17), k2 = wearAt(q / 3.7 + 0.3, 3.0, 1.89); t = (0.62 + 0.82 * k.r) * (1.0 - 0.45 * k.b) * (1.0 + near * ((k2.r - 0.5) * 0.55 - k2.b * 0.16)) * (0.86 + 0.28 * slow); tHigh = (1.0 - smoothstep(40.0, 110.0, vViewPosition.z)) * (k.g * 0.42 + near * k2.g * 0.10);
  if (up > 0.6) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.14, 0.055), k.a * 0.6 * uWear * (1.0 - smoothstep(0.35, 0.6, dot(diffuseColor.rgb, vec3(0.33)))));` : `  vec4 c = wearAt(q / 8.3, 1.0, 3.05), s = wearAt(q / vec2(5.7, 2.3), 2.0, 1.20); t = (0.78 + 0.44 * slow) * (1.0 + near * (f - 0.47) * 0.35) * (1.0 - 0.32 * run * smoothstep(0.35, 0.65, slow)) * (1.0 - 0.35 * c.r * smoothstep(0.42, 0.6, slow)) * (1.0 - 0.25 * s.a * smoothstep(0.5, 0.66, mid)); tHigh = near * mid * 0.012;`}
  diffuseColor.rgb *= mix(1.0, t, uWear);
}`).replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (uWear > 0.0) normal = bumped(normal, -vViewPosition, tHigh * uWear);");
    s.fragmentShader = clouded(s.fragmentShader, "vSpot.xz");
    if (marks && !s.fragmentShader.includes("gl_FragColor.a =")) s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = dot(totalEmissiveRadiance, vec3(1.0)) > 0.3 ? 1.0 : ${MATTE.toFixed(5)};`);   // as the kit's walls (kit.js)
  });
}

/* ---- A TUNNEL'S LINING (tunnel.js): soot under the crown, water let in at the joints and run down the tiles, every joint of the tiles close by ---- */
export function wornLining(m) {
  return wearing(m, "lining", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vRise; varying vec3 vSpot; varying vec3 vViewPosition;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRise = position.y; vSpot = position; vViewPosition = -(modelViewMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vRise; varying vec3 vSpot; varying vec3 vViewPosition;\n${WEAR_GLSL}`).replace("{ diffuseColor.rgb *= tunLight(vTun) * vTun.z; }", `{ diffuseColor.rgb *= tunLight(vTun) * vTun.z;
  if (uWear > 0.0) {
    wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); vec3 a = faceOf(vViewPosition); vec2 q = a.y > 0.8 ? vSpot.xz + 0.31 : vec2(vTun.x, vRise), pw = fwidth(q); float slow = wearAt(q / vec2(23.0, 17.0), 0.0, 4.09).b, mid = wearAt(q / 5.1, 1.0, 2.35).a, run = wearAt(vec2(q.x / 5.7, q.y / 13.0), 2.0, 2.51).b, fine = 1.0 - smoothstep(0.04, 0.12, max(pw.x, pw.y));
    float t = (0.84 + 0.26 * slow) * (0.90 + 0.20 * mid) * (1.0 - (a.y > 0.8 ? 0.15 : 0.50) * run * smoothstep(0.35, 0.6, slow)) * (1.0 - 0.45 * wearAt(q / 9.7, 1.0, 3.28).r * smoothstep(0.45, 0.6, slow)) * (1.0 - 0.30 * fine * step(a.y, 0.3) * max(seam((fract(q.x / 0.6) - 0.5) * 0.6, 0.012, pw.x), seam((fract(q.y / 0.6) - 0.5) * 0.6, 0.012, pw.y)));
    diffuseColor.rgb *= mix(vec3(1.0), t * mix(vec3(1.0), vec3(1.0, 0.92, 0.78), run), uWear);
  } }`);
  });
}

/* ---- SIGNS: faded by the sun, dirt run down from the bolts, a scuff or two, the planks they are made of; never so much that one is hard to read ---- */
export function wornSign(m, w, h) {
  const own = { value: new THREE.Vector3(w, h, 0) };
  return wearing(m, "sign", (s) => {
    if (!own.value.z) own.value.z = 0.137 + ((signs++ * 0.618034) % 1); s.uniforms.uSign = own;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec3 uSign;\n${WEAR_GLSL}`).replace("#include <map_fragment>", `#include <map_fragment>
if (uWear > 0.0) {
  wB = footLod(vec3(dFdx(vMapUv) * uSign.xy, 0.0), vec3(dFdy(vMapUv) * uSign.xy, 0.0)); vec2 q = vMapUv * uSign.xy, at = q + uSign.z * vec2(37.0, 11.0), pw = fwidth(q); float px = max(pw.x, pw.y), near = 1.0 - smoothstep(0.02, 0.09, px), top = uSign.y - q.y, edge = min(min(q.x, uSign.x - q.x), min(q.y, top));
  float slow = wearAt(at / 6.1, 0.0, 2.61).b, mid = wearAt(at / 2.3, 1.0, 1.20).a, run = wearAt(vec2(at.x / 2.6, at.y / 9.0), 2.0, 1.38).b; vec4 sc = wearAt(at / 3.1, 2.0, 1.63);
  float t = (0.80 + 0.30 * slow) * (1.0 - 0.34 * run * smoothstep(0.30, 0.62, slow) * exp(-top / (0.8 * uSign.y))) * (1.0 - 0.22 * exp(-q.y / 0.12)) * (1.0 - 0.35 * inside(edge - 0.03, px));
  if (uSign.y > 2.0) t *= 1.0 - 0.30 * near * seam((fract(q.y / 0.45) - 0.5) * 0.45, 0.008, pw.y);
  vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(l) * vec3(1.05, 1.0, 0.92) + 0.012, 0.10 + 0.30 * smoothstep(0.45, 0.7, mid * 0.5 + slow * 0.5));
  c = mix(c * t, vec3(0.34), clamp(sc.g * near * 0.5 + sc.a * near * step(0.62, slow) * 0.35, 0.0, 0.6)); diffuseColor.rgb = mix(diffuseColor.rgb, c, uWear);
}`);
  });
}
let signs = 0;

/* ---- THE TRAFFIC (fleet.js): road dirt up from the sills, a dull film, a few old scratches and dings; each car its own share, by its number ---- */
export function wornCars(m) {
  return wearing(m, "cars", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nflat varying float vOwn; varying vec3 vBody;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBody = position; vOwn = 0.0;\n#ifdef USE_INSTANCING\nvOwn = fract(dot(iPaint, vec3(17.3, 31.7, 47.9)));\n#endif");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nflat varying float vOwn; varying vec3 vBody; float cHigh, cDirt;\n${WEAR_GLSL}`)
      .replace("float roughnessFactor = vFRM.x;", `cHigh = cDirt = 0.0;
if (uWear > 0.0 && dot(vFEmi, vec3(1.0)) < 0.05) {
  wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); vec3 b = vBody; float wear = fract(vOwn * 7.13), near = 1.0 - smoothstep(14.0, 45.0, vViewPosition.z); vec2 q = vec2(b.x + b.z * 0.7 + vOwn * 9.0, b.y);
  float d = wearAt(q / 2.1, 1.0, 1.07).a, st = wearAt(q / vec2(1.7, 2.6), 2.0, 0.77).b, sc = wearAt(q / vec2(2.3, 1.4) + vOwn, 2.0, 0.49).g;
  cDirt = (1.0 - smoothstep(0.18, 0.62 + 0.5 * wear * d, b.y)) * (0.35 + 0.55 * wear) + 0.10 * wear * d + 0.12 * st * wear; if (vFRM.x > 0.99) cDirt = 0.0; else if (uRich > 0.5 && vAoIn.w < -1.5) cDirt *= 0.3; else if (vFRM.y > 0.9) cDirt *= 0.35; vec3 mud = vec3(0.16, 0.145, 0.125);
  diffuseColor.rgb = mix(diffuseColor.rgb, mud, clamp(cDirt, 0.0, 0.8) * uWear); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42), sc * near * step(0.45, wear) * 0.45 * uWear);
  if (near > 0.0 && vFRM.x > 0.2) { vec2 cell = floor(q / 0.7); vec4 h = hash4(cell + vOwn * 91.0); if (h.x < 0.10 + 0.22 * wear) { vec2 o = (fract(q / 0.7) - 0.5 - (h.yz - 0.5) * 0.4) * 0.7 * vec2(1.0, 0.7 + h.w); cHigh = -near * 0.016 * exp(-dot(o, o) / 0.006); } }   // a ding here and there, in the paint and never in glass
}
float roughnessFactor = mix(vFRM.x, 0.95, clamp(cDirt * 1.2, 0.0, 1.0) * uWear);`).replace("material.roughness, vFCoat)", "material.roughness, vFCoat * (1.0 - clamp(cDirt * 1.4, 0.0, 0.9) * uWear))")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (cHigh > 0.0) normal = bumped(normal, -vViewPosition, cHigh * uWear);")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
if (uRich > 0.5) {   // the deep look: what is behind the glass, and a lamp's ribs (carshade.js); less of the sky's light in the folds and under the sills (carshade.js), less of the sky's reflection too; and the clouds' shadow
  float open = openSky(normalize(vAoN)); reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open; reflectedLight.directDiffuse *= 0.45 + 0.55 * open; reflectedLight.directSpecular *= open;
  if (uCloud > 0.0) { float cs = cloudOn((cameraPosition - vViewPosition * mat3(viewMatrix)).xz); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }
  if (vFRM.x <= 0.2 && vCabin > 0.5 && abs(vAo.z - 0.5) < 0.5 - 0.48 * vAoIn.z && vViewPosition.z < 90.0) {
    vec3 c = vec3(floor(vCabin / 65536.0), mod(floor(vCabin / 256.0), 256.0), mod(vCabin, 256.0)) / 255.0 / vec3(vAoIn.x, vAoIn.x, vAoIn.y), p = vec3(vAo.x, vAo.y, vAo.z - 0.5) / vAoIn.xyz;
    vec2 k = cabinAt(p, normalize(vAoE), c.x, c.y, c.z, 0.5 / vAoIn.z - 0.55); reflectedLight.indirectDiffuse *= 0.25; reflectedLight.directDiffuse *= 0.25;
    totalEmissiveRadiance += (1.0 - smoothstep(50.0, 90.0, vViewPosition.z)) * (uHor * vec3(0.55, 0.68, 0.66) * k.y * 0.42 + uHor * 0.030 * k.x + uGnd * 0.012);
  }
}`)
  });
}

/* WHERE EVERY PIECE OF THE HIGHWAY'S PAVEMENT IS (`way`, above), once the world is built: the lap's own roads, their junctions and the closed lanes by the lap unrolled (site.js), so the wear runs on across a seam between two; the other
   carriageway across from its own yellow line; a side road by its own length and lanes. Its right edge crumbles into the gravel where nothing else is paved beside it, and not on the city's deck, which ends in a wall. */
export function wayTheRoads(site, world, roads, group, { LAP, LEFT, OTHER, sideRoad }) {
  const wrapTo = (u, near) => near + (((u - near + LAP / 2) % LAP) + LAP) % LAP - LAP / 2, deck = (u) => 2 + (site.share("city", u) > 0.5 ? 1 : 0), D = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);
  let n = 0;
  world.roads.forEach((mesh, k) => {
    const r = roads[k], main = /^lanes-/.test(String(r.id)) && !sideRoad(r.id), segs = [], base = main ? 0 : 1000 + (k % 97) * 137;
    for (let i = 0; i + 1 < r.pts.length; i++) if (r.left[i] && r.left[i + 1] && r.right[i + 1] && r.right[i]) segs.push(i);
    let last = 0;
    const row = r.pts.map((q, i) => {
      const lane = D(r.edgeL?.[i] ?? r.left[i], r.edgeR?.[i] ?? r.right[i]), sl = D(r.left[i], r.edgeL?.[i] ?? r.left[i]), sr = D(r.right[i], r.edgeR?.[i] ?? r.right[i]); let s = base + (r.at?.[i] ?? 0);
      if (main) { s = site.unroll(q.x, q.y).u; s = i ? wrapTo(s, last) : s; last = s; }
      const right = r.right[i], free = main && right && site.share("city", s) < 0.05 && site.ramp(right.x, right.y) > 5 && site.bore(s).m < -2;
      return { s, lane, l: -sl, r: lane + sr, kind: main ? deck(s) : 2, rim: free ? lane + sr : 0 };
    });
    n += layWay(mesh.geometry, (x, y, v) => { const i = segs[v >> 2], c = v & 3, q = row[c === 0 || c === 3 ? i : i + 1], other = row[c === 0 || c === 3 ? i + 1 : i]; return [q.s, c < 2 ? q.l : q.r, q.lane, Math.min(q.kind, other.kind), q.rim > 0 && other.rim > 0 ? q.rim : 0]; });
  });
  group.traverse((o) => {
    if (!o.isMesh || o.material !== world.materials.asphalt || o.geometry.attributes.way) return;
    const other = o.userData.kind === "other-road"; let near = null;
    n += layWay(o.geometry, (x, y, v) => {
      const p = site.unroll(x, y); if (Math.abs(p.off) > 100) return null;
      if (near == null || (other && v % 4 === 0)) near = p.u;
      const u = wrapTo(p.u, near);
      return other ? [u, -p.off - site.otherIn(p.u), OTHER.lanes * OTHER.lane, deck(p.u), 0] : [u, p.off + LEFT, Math.max(7.2, site.edge(p.u) + LEFT), deck(p.u), 0];
    });
  });
  return n;
}
