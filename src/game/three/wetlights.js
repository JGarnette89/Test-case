/* =====================================================================
   THE LIGHTS ON A WET ROAD (Jay, 26 December 2026: "Build the first three"; the first is reflections: "Headlights and brake lights would shine off it"). In rain every lamp that faces the eye draws a long streak on the road under it, as
   on a real wet street at night.

   NOT A SECOND DRAWING OF THE WORLD: a mirrored scene would double a phone's work and be wrong on a hill. Only the lamps matter at night, so each is one thin strip laid on the road from under the lamp toward the eye, all of them one
   draw. What a point of the strip sends back is worked out there: the road is a rough mirror, so it shines where the slope that would send this lamp to this eye is a slope wet asphalt has (a bell curve of slopes, narrow where the water
   stands, wide on the bare stones). That sum alone draws the streak long toward the eye and thin across, brightest where a mirror would show the lamp, broken by the puddles (gloss.js), and longer as the lamp is farther.
   It starts a little behind the lamp, where the last of the light lies, or a tall lamp's would begin in a straight edge. THE STRIP's half width grows from the lamp's own height's share at its foot to the eye's at the near end [D: for a slope m across, the point x off the line needs x (1/a + 1/b) = m (h/a + H/b)], and it follows the road's rise
   and fall through three heights along it and its slope across. A lamp on a pole stands beside the pavement: its streak is cut off at the road's edge.
   WHICH LAMPS: tail and brake lamps of cars ahead, head lamps of cars facing the eye (behind, in the mirror; the other carriageway's), indicators, street lamps. By day only brake lamps and indicators, which are lit then too.
   Drawing only, every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import * as THREE from "three";
import { U as GLOSS, WATER } from "./gloss.js";

export const MOST = 160;            // strips drawn at most [instrument]
export const REACH = 150;           // m from the eye a lamp still draws one
export const LONG = 46;             // m a strip is at the most
export const SLOPE = { wet: 0.12, dry: 0.3 };   // how steep the road's own small slopes are, in standing water and on wet stones
export const DRAWN = 1.6;            // how much longer than that toward the eye: rain running in the road's grain draws a lamp out more than its slopes alone do
export const SHINE = { tail: 5, brake: 15, head: 26, blink: 14, lamp: 140, mast: 900 };   // each lamp's strength, against 1 / (distance squared)
const COLOUR = { tail: new THREE.Color(0xff2412), brake: new THREE.Color(0xff2a16), head: new THREE.Color(0xfff0cf), blink: new THREE.Color(0xffa51c), lamp: new THREE.Color(0xffce8c), mast: new THREE.Color(0xffd9a0) };
const ROWS = 9, WIDE = 2.6;         // rows along a strip [instrument]; how many of the bell curve's widths to a side
const LIFT = 0.055;                 // m over the road [instrument: as beams.js LIFT]

const VERT = /* glsl */ `
attribute vec4 aL;    // the lamp: x, y (up), z, and half its own width
attribute vec4 aG;    // the road's height where the strip starts, half way and at its near end; how far that end is from the lamp
attribute vec4 aC;    // its light, times its strength; how far past the pavement's edge its foot is
attribute vec4 aE;    // the same at the near end; how that grows across the strip; how far behind the lamp it starts; the road's slope across it
uniform vec3 uEye;
varying vec3 vP; varying vec3 vL; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vS;
void main() {
  vec2 d = uEye.xz - aL.xz; float D = max(length(d), 0.01); d /= D;
  float run = aG.w + aE.z, t = position.x, a = t * run - aE.z, t0 = aE.z / run, k1 = 4.0 * aG.y - 3.0 * aG.x - aG.z, k2 = 2.0 * (aG.x + aG.z - 2.0 * aG.y);
  float g = aG.x + k1 * t + k2 * t * t, g0 = aG.x + k1 * t0 + k2 * t0 * t0, h = aL.y - g0, H = max(0.3, uEye.y - g0 - (aG.z - g0) * D / aG.w);
  float half_ = aL.w + ${(WIDE * SLOPE.dry).toFixed(3)} * mix(h, H, clamp(a / D, 0.0, 1.0));
  vec2 s = vec2(-d.y, d.x) * position.z * half_;
  vP = vec3(aL.x + d.x * a + s.x, g + aE.w * position.z * half_ + ${LIFT.toFixed(3)}, aL.z + d.y * a + s.y);
  vL = vec3(aL.x + s.x * min(1.0, aL.w / half_), aL.y, aL.z + s.y * min(1.0, aL.w / half_));
  float up = (k1 + 2.0 * k2 * t) / run;
  vN = vec3(-up * d.x + aE.w * d.y, 1.0, -up * d.y - aE.w * d.x); vC = aC.rgb; vE = mix(aC.w, aE.x, a / aG.w) + aE.y * position.z * half_; vS = vec2(position.z, position.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const FRAG = /* glsl */ `
#include <common>
uniform sampler2D tPuddle; uniform float uWet, uT; uniform vec2 uK; uniform vec2 uFade;
varying vec3 vP; varying vec3 vL; varying vec3 vN; varying vec3 vC; varying float vE; varying vec2 vS;
void main() {
  if (vE > 0.4) discard;
  vec3 n = normalize(vN), l = vL - vP, v = cameraPosition - vP; float dl = length(l), dv = length(v); l /= dl; v /= dv;
  vec4 q = texture2D(tPuddle, vP.xz / ${WATER.tile.toFixed(1)}); float grain = texture2D(tPuddle, vP.xz / 1.7 + vec2(0.0, uT * 0.9)).g;
  float a = mix(${SLOPE.dry.toFixed(2)}, ${SLOPE.wet.toFixed(2)}, q.r);
  vec3 h = l + v; float hn = dot(h, n); vec3 hs = h - n * hn, w = normalize(v - n * dot(v, n)); float al = dot(hs, w), m2 = (dot(hs, hs) - al * al * ${(1 - 1 / DRAWN ** 2).toFixed(3)}) / (hn * hn);
  float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.02), g = 1.0 - max(dot(v, normalize(h)), 0.0); g *= g * g * g * g;
  float s = exp(-m2 / (a * a)) / (12.57 * a * a) * (${WATER.f0.toFixed(2)} + 0.98 * g) / max(nv, 0.05) * nl / (dl * dl + 0.5);   // the microfacet sum, its shadowing left out
  s *= (0.55 + 0.9 * grain) * mix(0.7, 1.0, q.r) * (1.0 - smoothstep(0.7, 1.0, abs(vS.x))) * smoothstep(1.0, 0.82, vS.y) * smoothstep(0.0, 0.16, vS.y) * (1.0 - smoothstep(-0.2, 0.4, vE)) * (1.0 - smoothstep(uFade.x, uFade.y, dv));
  vec3 c = vC * s * uWet; if (uK.y > 0.0) { c *= uK.x; c *= uK.y / (uK.y + max(c.r, max(c.g, c.b))); }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function newWetLights(scene) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], ix = [];
  for (let i = 0; i < ROWS; i++) { const t = (i / (ROWS - 1)) ** 1.5; pos.push(t, 0, -1, t, 0, 1); if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage);
  const aL = attr(4), aG = attr(4), aC = attr(4), aE = attr(4); g.setAttribute("aL", aL); g.setAttribute("aG", aG); g.setAttribute("aC", aC); g.setAttribute("aE", aE);
  const U = { uEye: { value: new THREE.Vector3() }, uFade: { value: new THREE.Vector2(100, 300) }, uT: { value: 0 }, uK: { value: new THREE.Vector2(1, 0) }, uWet: GLOSS.uWet, tPuddle: GLOSS.tPuddle };
  /* added onto the picture; its alpha, which is Night Raster's mark of what a pixel is, left alone */
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false; mesh.userData.kind = "wet-lights"; scene.add(mesh);
  let n = 0, G = null, ex = 0, ey = 0, ez = 0;
  const api = {
    mesh, get count() { return n; },
    /* A frame: `on` 0 to 1 how wet; `eye` the camera's place; `ground` (x, y) -> the road's height; `fade` { near, far } m the haze hides them over, `of` the share of its light drawn and `most` the brightest one may be (0: no limit). */
    begin(on, eye, ground, fade, t) { n = 0; G = on > 0.01 ? ground : null; ex = eye.x; ey = eye.y; ez = eye.z; U.uEye.value.copy(eye); U.uFade.value.set(fade.near, fade.far); U.uT.value = t % 100; U.uK.value.set(fade.of ?? 1, fade.most ?? 0); },
    get open() { return !!G; },
    /* A lamp at (x, y up, z) in three's frame, facing (fx, fz) (0, 0: every way), `half` m its own half width; `edge` (x, z) -> m past the pavement's edge, for one beside the road;
       `most` the share of the way to the eye the strip may go, where a wall or snow stands across it;
       `under` (x, z) -> the road's height, for a lamp beside the road, where the ground itself may be a street far below. */
    add(kind, x, y, z, fx = 0, fz = 0, half = 0.12, k = 1, edge = null, most = 1, under = G) {
      if (!G || n >= MOST) return false;
      const dx = ex - x, dz = ez - z, D = Math.hypot(dx, dz); if (D > REACH || D < 1.5) return false;
      const face = fx || fz ? (fx * dx + fz * dz) / D : 1; if (face <= 0.05) return false;
      const T = Math.min(LONG, D - 0.6, D * most); if (T < 1) return false;
      const ux = dx / D, uz = dz / D, low = under(x, z), B = Math.min(9, 0.9 * Math.max(0.15, y - low)), m = (T - B) / 2, g0 = under(x - ux * B, z - uz * B), g1 = under(x + ux * m, z + uz * m), g2 = under(x + ux * T, z + uz * T);
      const s = SHINE[kind] * k * face, c = COLOUR[kind], i = n * 4;
      aL.array[i] = x; aL.array[i + 1] = Math.max(y, low + 0.15); aL.array[i + 2] = z; aL.array[i + 3] = half;
      aG.array[i] = g0; aG.array[i + 1] = g1; aG.array[i + 2] = g2; aG.array[i + 3] = T;
      let e0 = -9, e1 = -9, ec = 0;
      if (edge) { e0 = edge(x, z); e1 = edge(x + ux * T, z + uz * T); ec = edge(x + ux * T * 0.5 - uz, z + uz * T * 0.5 + ux) - (e0 + e1) / 2; if (e0 > 0.4 && e1 > 0.4 + 3) return false; }
      aC.array[i] = c.r * s; aC.array[i + 1] = c.g * s; aC.array[i + 2] = c.b * s; aC.array[i + 3] = e0; aE.array[i] = e1; aE.array[i + 1] = ec; aE.array[i + 2] = B; aE.array[i + 3] = (under(x + ux * m - uz * 3, z + uz * m + ux * 3) - g1) / 3;   // a strip that runs across the road has the road's own climb from side to side
      n++; return true;
    },
    end() { mesh.visible = n > 0; g.instanceCount = n; if (n) for (const [a, w] of [[aL, 4], [aG, 4], [aC, 4], [aE, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } },
    dispose() { scene.remove(mesh); g.dispose(); m.dispose(); },
  };
  return api;
}
