/* =====================================================================
   THE SHADE IN A CAR'S OWN FOLDS, for the deep look (rich.js; Jay, 22 December: "We do NOT want our models to look like shiny toys"). A car was lit as if each of its panels hung alone in the air: as bright under the bumper as on the roof,
   as bright inside a wheel arch as on the door beside it. Light reaches those places from fewer sides, and that is most of what makes a thing look solid.

   Each kind of vehicle is stood once in a box of NX by NY by NZ small cubes, the ones its panels pass through filled in, and the ground under it; blurred twice, the box says at any spot how much there is close by and how much a hand
   farther off. The boxes of every kind are one picture with depth (`SHADE.tShade`), and a pixel of a car asks it twice, a little way out along the way the surface faces (`SHADE_GLSL`). Nothing is worked out again while driving.
   UNDER EACH CAR lies its own dark patch, soft at the edge (`patchMaterial`): the sun's shadow falls to one side and by night there is none, and without the patch a car hangs over the road.
   Drawing only. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { RICH } from "./rich.js";

export const NX = 56, NY = 20, NZ = 26, SLOTS = 48, KEPT = 42;   // cubes along, up and across; kinds at once; those from KEPT on are for wrecks, which take turns
const NN = NX * NY * NZ, data = new Uint8Array(NN * SLOTS * 2);
let tex = null, next = 0, turn = 0;
export const SHADE = { tShade: { value: null } };
const texture = () => { if (!tex) { tex = new THREE.Data3DTexture(data, NX, NY, NZ * SLOTS); tex.format = THREE.RGFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; SHADE.tShade.value = tex; } return tex; };
function blur(a, r) { const b = new Float32Array(NN), w = 1 / (2 * r + 1); for (const [n, step, m1, s1, m2, s2] of [[NX, 1, NY, NX, NZ, NX * NY], [NY, NX, NX, 1, NZ, NX * NY], [NZ, NX * NY, NX, 1, NY, NX]]) { for (let q = 0; q < m2; q++) for (let p = 0; p < m1; p++) { const o = p * s1 + q * s2; let s = 0; for (let k = -r; k <= r; k++) s += a[o + Math.max(0, Math.min(n - 1, k)) * step]; for (let i = 0; i < n; i++) { b[o + i * step] = s * w; s += a[o + Math.min(n - 1, i + r + 1) * step] - a[o + Math.max(0, i - r) * step]; } } a.set(b); } return a; }

/* A new run's fleet (fleet.js) starts from the first box again: the last one's is gone, and its cars with it. */
export const freshShades = () => { next = turn = 0; };

/* `tris`: a flat list of corners, x y z each, nine to a triangle, standing on y 0. Answers { slot, min, inv }: where its box is in the picture, or null where there is no room left. `once`: a wreck's, whose box another wreck may take later. */
export function shadeBox(tris, once = false) {
  let slot; if (once) { slot = KEPT + (turn++ % (SLOTS - KEPT)); } else { if (next >= KEPT) return null; slot = next++; }
  const lo = [Infinity, 0, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { const v = tris[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const PAD = 0.35; lo[0] -= PAD; lo[2] -= PAD; lo[1] = -0.12; hi[0] += PAD; hi[1] += PAD; hi[2] += PAD; const N = [NX, NY, NZ], inv = [0, 1, 2].map((k) => 1 / (hi[k] - lo[k])), G = new Float32Array(NN), put = (x, y, z) => { const i = Math.floor((x - lo[0]) * inv[0] * NX), j = Math.floor((y - lo[1]) * inv[1] * NY), k = Math.floor((z - lo[2]) * inv[2] * NZ); if (i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ) G[(k * NY + j) * NX + i] = 1; };
  const cell = Math.min(...[0, 1, 2].map((k) => 1 / (inv[k] * N[k]))) * 0.8;
  for (let t = 0; t + 8 < tris.length; t += 9) {
    const a = tris.slice(t, t + 3), e = [tris[t + 3] - a[0], tris[t + 4] - a[1], tris[t + 5] - a[2]], f = [tris[t + 6] - a[0], tris[t + 7] - a[1], tris[t + 8] - a[2]], n = Math.min(60, Math.max(1, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(e[0] - f[0], e[1] - f[1], e[2] - f[2])) / cell)));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, v = j / n; put(a[0] + e[0] * u + f[0] * v, a[1] + e[1] * u + f[1] * v, a[2] + e[2] * u + f[2] * v); }
  }
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) for (let j = 0; j < NY && lo[1] + (j + 0.5) / (inv[1] * NY) < 0; j++) G[(k * NY + j) * NX + i] = 1;   // the ground
  const near = blur(G.slice(), 1), wide = blur(blur(G.slice(), 2), 2), o = slot * NN * 2; for (let i = 0; i < NN; i++) { data[o + i * 2] = Math.min(255, near[i] * 255); data[o + i * 2 + 1] = Math.min(255, wide[i] * 255); }
  texture().needsUpdate = true;
  return { slot, min: lo, inv };
}
/* in the vertex shader: `aoAt` the corner's place in its box, 0 to 1 each way, and the box's number; `aoIn` one over the box's size. A car without one (slot -1) is shaded by its height alone. */
export const SHADE_VERT = { head: "attribute vec4 aoAt; attribute vec4 aoIn; varying vec3 vAo; flat varying vec4 vAoIn; flat varying float vCabin; varying vec3 vAoN; varying vec3 vAoE;", body: "vAo = aoAt.xyz; vAoIn = vec4(aoIn.xyz, aoAt.w); vCabin = aoIn.w; vAoN = normal;\nvAoE = vec3(0.0);\n#ifdef USE_INSTANCING\n{ mat4 w = modelMatrix * instanceMatrix; vec4 p = w * vec4(aoAt.w < -2.5 ? aoIn.xyz : position, 1.0); vAoE = (p.xyz - cameraPosition) * mat3(w); }\n#endif" };
export const SHADE_GLSL = /* glsl */ `
precision highp sampler3D; uniform sampler3D tShade; varying vec3 vAo; flat varying vec4 vAoIn; flat varying float vCabin; varying vec3 vAoN, vAoE;
vec2 boxAt(vec3 p) { p = clamp(p, vec3(0.5 / ${NX}.0, 0.5 / ${NY}.0, 0.5 / ${NZ}.0), 1.0 - vec3(0.5 / ${NX}.0, 0.5 / ${NY}.0, 0.5 / ${NZ}.0)); p.z = (p.z + vAoIn.w) / ${SLOTS}.0; return textureLod(tShade, p, 0.0).rg; }
/* how much of the open sky a spot sees, 0 to 1 */
float openSky(vec3 n) { if (vAoIn.w < -0.5) return 1.0; float a = boxAt(vAo + n * 0.14 * vAoIn.xyz).r, b = boxAt(vAo + (n + vec3(0.0, 0.25, 0.0)) * 0.38 * vAoIn.xyz).g; return clamp(1.10 - 1.15 * max(0.0, a - 0.16) - 1.9 * max(0.0, b - 0.06), 0.10, 1.0); }
`;
/* THROUGH THE GLASS: a car's windows were flat dark panels. What is behind one is worked out from where it is looked through: the seats' backs and their headrests, the wheel's side of the dash, and the day coming in by the glass across from it.
   `cabinOf`: the glass parts' own stretch of the box, packed into one number. `plateOf`: the corners of a car's number plate, which gets its number here. All of it in the car's own metres. */
export const pack = (a, b, c) => Math.round(Math.min(1, Math.max(0, a)) * 255) * 65536 + Math.round(Math.min(1, Math.max(0, b)) * 255) * 256 + Math.round(Math.min(1, Math.max(0, c)) * 255);
export const CABIN_GLSL = /* glsl */ `
float blob(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/* (how dark a shape stands there: its tone; the day from the glass beyond) */
vec2 cabinAt(vec3 p, vec3 d, float c0, float c1, float top, float half_) {
  float L = c1 - c0, sg = d.x > 0.0 ? 1.0 : -1.0; vec2 o = vec2(0.0);
  float tx = ((d.x > 0.0 ? c1 - 0.16 * L : c0 + 0.10 * L) - p.x) / (abs(d.x) < 0.001 ? 0.001 * sg : d.x), tz = ((d.z > 0.0 ? half_ : -half_) - p.z) / (abs(d.z) < 0.001 ? (d.z > 0.0 ? 0.001 : -0.001) : d.z), te = max(0.0, min(tx, tz)); vec3 e = p + d * te;
  float wy = smoothstep(top - 0.50, top - 0.42, e.y) * (1.0 - smoothstep(top - 0.10, top - 0.05, e.y)), post = tz < tx ? smoothstep(0.05, 0.08, abs(e.x - mix(c0, c1, 0.46))) * smoothstep(c0 + 0.12 * L, c0 + 0.16 * L, e.x) * (1.0 - smoothstep(c1 - 0.3 * L, c1 - 0.26 * L, e.x)) : 1.0 - smoothstep(half_ - 0.16, half_ - 0.1, abs(e.z));
  o.y = wy * post;
  for (int i = 0; i < 2; i++) {   // the rows of seats, far one first
    float x = mix(c0, c1, (i == 0) == (d.x > 0.0) ? 0.50 : 0.22), t = (x - p.x) / (abs(d.x) < 0.02 ? 0.02 * sg : d.x); if (t < 0.0 || t > te) continue;
    vec3 q = p + d * t; vec2 s = vec2(abs(q.z) - half_ * 0.50, q.y - top);
    float k = min(blob(s + vec2(0.0, 0.74), vec2(0.25, 0.36), 0.09), blob(s + vec2(0.0, 0.27), vec2(0.125, 0.085), 0.05)), a = 1.0 - smoothstep(-0.008, 0.012, k);
    o = mix(o, vec2(0.55 + 0.45 * smoothstep(-0.09, 0.0, k), 0.0), a);
  }
  return o;
}
/* a plate's number: five by three dots to a figure, seven figures, from the car's own number id */
float figures(vec2 uv, float id) {
  const int F[16] = int[16](31599, 11415, 29671, 29647, 23497, 31183, 31215, 29257, 31727, 31695, 11245, 27566, 31015, 27501, 23533, 23213);
  vec2 g = (uv - vec2(0.09, 0.24)) / vec2(0.82, 0.50); if (g.x < 0.0 || g.x >= 1.0 || g.y < 0.0 || g.y >= 1.0) return 0.0;
  float n = floor(g.x * 7.0); vec2 c = vec2(fract(g.x * 7.0) * 4.0, (1.0 - g.y) * 5.0); if (c.x >= 3.0) return 0.0;
  int k = int(fract(sin(id * 61.7 + n * 12.9) * 4375.5) * 16.0), b = 14 - (int(c.y) * 3 + int(c.x)); return float((F[k] >> b) & 1);
}
`;
/* The patch under a car: a square lying on the road, drawn darker than it is */
export function patchMaterial() {
  return new THREE.ShaderMaterial({ uniforms: { uRich: RICH.uRich, uK: { value: 0.72 } }, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: "varying vec2 v; varying float vD; void main() { v = position.xz * 2.0; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }",
    fragmentShader: "uniform float uK; varying vec2 v; varying float vD; void main() { vec2 q = abs(v); float d = length(max(q - vec2(0.72, 0.52), 0.0) / vec2(0.28, 0.48)); float a = uK * (1.0 - smoothstep(0.0, 1.0, d)) * (1.0 - smoothstep(140.0, 220.0, vD)); if (a < 0.01) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }" });
}
