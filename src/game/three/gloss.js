/* =====================================================================
   WHAT SHINY THINGS REFLECT (Jay, 26 December 2026, from an article on graphics words: "Build the first three", of which this is the third, and half of the first). Until then paint and glass had only the sun to answer to, so a car
   was the same flat colour from bumper to roof, and a wet road was only a darker one.

   THE SKY is a sum, not a picture: a colour overhead, one at the horizon, the ground's below it, the edge between them as soft as the surface is rough. A car's roof, its glass and the top of its flanks take the sky, the
   sills take the road, and the line between runs along the body as it does on a real one. It costs a phone a few multiplies a pixel and no texture; three's own way (a picture of the surroundings, blurred at each roughness)
   costs several texture reads for every pixel of every car.
     - PAINT has a clear coat over it: 4% of the light facing you, more and more as the panel turns away (Fresnel). CAR-DESIGN.md section 8 holds it down: "a clear coat that reflects but is not mirror-like", and Jay's
       "We do NOT want our models to look like shiny toys": the coat is a little blurred, and only paint and glass have one. Trim, tyres and chrome answer by their own roughness and metal.
     - BY DUSK AND NIGHT the nearest street lamps are in the sky too, so each one slides over the car as it passes under.
   THE WET ROAD reflects the same sky, most where it lies flattest to the eye, far ahead, and more where the water stands: a map of puddles, painted in code. The lights on it are wetlights.js's.
   Drawing only, every number [invented, for Jay] unless it says otherwise. `uGloss` 0 and `uWet` 0 leave three's own answer as it was.
   ===================================================================== */
import * as THREE from "three";

export const LAMPS_NEAR = 4;   // street lamps a car reflects [instrument: the phone]
export const LAMPS_AHEAD = 24;   // m ahead of the car they are the nearest to: seen from behind and above, its roof and trunk show what hangs over the road there
/* overhead, at the horizon, the ground; `gain`: how bright beside what the sun lights; `lamp`: how bright a street lamp is in the paint */
export const SKIES = {
  day: { zen: 0x4f86cf, hor: 0xd3e4f6, gnd: 0x3d3e40, gain: 0.85, lamp: 0 },
  dusk: { zen: 0x54476e, hor: 0xff9d6a, gnd: 0x1d161a, gain: 1.0, lamp: 9 },
  night: { zen: 0x0b1024, hor: 0x4a5a92, gnd: 0x050609, gain: 1.5, lamp: 12 },
  studio: { zen: 0xe6ecf5, hor: 0x5a6470, gnd: 0x15171b, gain: 1.0, lamp: 0 },   // the garage: one broad soft light overhead (CAR-DESIGN.md section 10)
};
export const COAT = { f0: 0.04, rough: 0.13, paint: 0.85, glass: 1, under: 0.84 };   // f0 [physics: clear lacquer and glass]; `under`: what the coat lets through of the color under it, or the sky on top only bleaches it
export const WATER = { f0: 0.02, graze: 0.42, dry: 0.6, tile: 14 };   // f0 [physics: water]; the most a rough road reflects at a grazing eye; what a wet road with no puddle has of a puddle's; m a repeat of the puddles covers

export const SKYLINE = { top: 0.2, dark: 0.34 };   // how high (the sine of the angle) what stands along the horizon reaches, and how dark it is beside the sky

export const U = {
  uGloss: { value: 0 }, uWet: { value: 0 }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() },
  uLampAt: { value: Array.from({ length: LAMPS_NEAR }, () => new THREE.Vector4(0, 1e5, 0, 0)) }, uLampCol: { value: new THREE.Color(0xffc987) }, tPuddle: { value: null }, uWetIn: { value: 1 },
};
const A = new THREE.Color();
/* The sky for a time, greyed `o` of the way to `grey` by the weather, and `inside` a tunnel put out. `on`: 0 leaves everything as three has it. */
export function setSky(time, { o = 0, grey = null, inside = 0, on = 1 } = {}) {
  const S = SKIES[time] ?? SKIES.day, g = S.gain * (1 - 0.85 * inside);
  U.uGloss.value = on;
  for (const [u, hex, k] of [[U.uZen, S.zen, 1], [U.uHor, S.hor, 1.15]]) { u.value.set(hex); if (grey != null && o > 0) u.value.lerp(A.set(grey).multiplyScalar(k), o); u.value.multiplyScalar(g); }
  U.uGnd.value.set(S.gnd).multiplyScalar(g);
}
/* The street lamps nearest (x, y), each { x, y, z, h }: the four places are the shader's; `k` their brightness. */
const best = [];
export function setLamps(lamps, x, y, k) {
  best.length = 0;
  if (k > 0 && lamps) for (const l of lamps) {
    const d = (l.x - x) ** 2 + (l.y - y) ** 2;
    if (d > 90 * 90) continue;
    let i = best.length; while (i > 0 && best[i - 1].d > d) i--;
    if (i < LAMPS_NEAR) { best.splice(i, 0, { d, l }); if (best.length > LAMPS_NEAR) best.pop(); }
  }
  U.uLampAt.value.forEach((v, i) => { const b = best[i]; if (!b) { v.set(0, 1e5, 0, 0); return; } v.set(b.l.x, b.l.z + b.l.h, b.l.y, k * (1 - Math.sqrt(b.d) / 90)); });
}

/* ---- the sums, for the shaders ---- */
export const SKY_GLSL = /* glsl */ `
uniform float uGloss; uniform vec3 uZen, uHor, uGnd, uLampCol; uniform vec4 uLampAt[${LAMPS_NEAR}];
#ifdef DEEP_SKY
/* THE DEEP LOOK (rich.js): the real clouds overhead, and along the horizon not one even band but what stands there, high here and low there, sliding by as the car passes it */
vec3 deepSky(vec3 r, float rough) {
  float w = 0.02 + 0.5 * rough, e = r.y, az = atan(r.z, r.x); vec3 up = mix(uHor, uZen, smoothstep(0.05, 0.75, e));
  if (e > 0.0) { vec4 k = textureLod(tSky, vec2(az / 3.14159265 + uT * 0.00022, pow(min(asin(min(e, 1.0)) / 1.02, 1.0), 0.7407)), 1.0 + 6.0 * rough); up = mix(up, mix(uSkyB, uSkyA, k.r), max(k.a, k.b * 0.4) * (1.0 - uSkyOver)); }
  vec2 q = (cameraPosition.xz + r.xz * 30.0) / 17.0; float tall = 0.10 + 0.13 * sin(az * 5.0 + q.x) * sin(az * 3.0 - q.y * 0.7) + 0.07 * sin(az * 17.0 + q.y * 2.3);
  up *= mix(0.22, 1.0, smoothstep(tall - w, tall + w, e));
  return mix(uGnd, up, smoothstep(-w, w, e));
}
#endif
/* what lies in direction r (the world's), seen in a surface this rough */
vec3 skyIn(vec3 r, float rough) {
#ifdef DEEP_SKY
  if (uRich > 0.5) return deepSky(r, rough);
#endif
  float w = 0.03 + 0.55 * rough, e = r.y;
  vec3 up = mix(uHor, uZen, smoothstep(0.12, 0.8, e));
  up *= mix(${SKYLINE.dark.toFixed(2)}, 1.0, smoothstep(${SKYLINE.top.toFixed(2)} - w, ${SKYLINE.top.toFixed(2)} + w, e));   // the towers and trees that stand along the horizon, darker than the sky over them
  return mix(uGnd, up, smoothstep(-w, w, e));
}
vec3 lampsIn(vec3 r, vec3 at) {
  float s = 0.0; vec2 q = r.xz * inversesqrt(max(dot(r.xz, r.xz), 1e-4));   // drawn out up and down, as a lamp is along a car's long panels
  for (int i = 0; i < ${LAMPS_NEAR}; i++) { vec3 l = uLampAt[i].xyz - at; float d2 = dot(l, l), el = r.y - l.y * inversesqrt(d2); s += uLampAt[i].w * exp2((dot(q, l.xz) * inversesqrt(max(dot(l.xz, l.xz), 1e-4)) - 1.0) * 110.0 - el * el * 14.0) * 300.0 / (300.0 + d2); }
  return uLampCol * s;
}
/* the light a surface sends back from its surroundings: its own (three's f0, f90 and roughness), and a clear coat over it */
vec3 glossOf(vec3 n, vec3 v, vec3 fromEye, vec3 f0, float f90, float rough, float coat) {
  float nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 r = normalize(reflect(-v, n) * mat3(viewMatrix)), c = skyIn(r, rough) * EnvironmentBRDF(n, v, f0, f90, rough);
  if (coat > 0.0) { float g = 1.0 - nv, F = coat * (${COAT.f0.toFixed(2)} + ${(1 - COAT.f0).toFixed(2)} * g * g * g * g * g); c = c * (1.0 - F) + (skyIn(r, ${COAT.rough.toFixed(2)}) + lampsIn(r, cameraPosition - fromEye * mat3(viewMatrix))) * F; }
  return c * uGloss;
}
`;
/* Put after three's own lights, in a standard material's shader; `coat` a GLSL number or name. */
export const glossed = (fragment, coat) => fragment.replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${SKY_GLSL}`)
  .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\nif (uGloss > 0.0) { if (${coat} > 0.0) { float under = 1.0 - ${(1 - COAT.under).toFixed(2)} * uGloss; reflectedLight.directDiffuse *= under; reflectedLight.indirectDiffuse *= under; }\nreflectedLight.indirectSpecular += glossOf(normal, normalize(vViewPosition), vViewPosition, material.specularColor, material.specularF90, material.roughness, ${coat}); }`);
export const coatOf = (rough, painted) => (painted ? COAT.paint : rough <= 0.2 ? COAT.glass : 0);   // glass is the smoothest thing on a car (actors.js GLASS 0.15)
/* A material of a car's own meshes (the garage's, and the few in a run the fleet cannot carry). */
export function shine(m, painted) {
  if (!m?.isMeshStandardMaterial || m.userData.gloss) return m;
  const coat = coatOf(m.roughness, painted).toFixed(2);
  m.userData.gloss = true;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = glossed(s.fragmentShader, coat); };
  m.customProgramCacheKey = () => `gloss${coat}`; m.needsUpdate = true;
  return m;
}

/* ---- the puddles: 128 by 128, two sizes of soft noise that meet at the edges; r where the water stands, g a finer grain that breaks up the lights in it ---- */
function puddles() {
  const N = 128, d = new Uint8Array(N * N * 4), h = (i, j, n, s) => { const x = Math.sin((((i % n) + n) % n) * 127.1 + (((j % n) + n) % n) * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };
  const at = (x, y, n, s) => { const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (h(i, j, n, s) * (1 - a) + h(i + 1, j, n, s) * a) * (1 - b) + (h(i, j + 1, n, s) * (1 - a) + h(i + 1, j + 1, n, s) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = 0.55 * at(x, y, 5, 1) + 0.3 * at(x, y, 11, 2) + 0.15 * at(x, y, 23, 3), q = 0.5 * at(x, y, 32, 4) + 0.5 * at(x, y, 64, 5), t = Math.max(0, Math.min(1, (p - 0.42) / 0.22)), o = (y * N + x) * 4;
    d[o] = 255 * t * t * (3 - 2 * t); d[o + 1] = 255 * q; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/* The pavement's material, wet: the sky in it (`uWet`, 0 dry to 1). `world` is a GLSL name for the point's own place, given by `place` in the vertex shader; the far pavement (farland.js) takes `sheen` alone. */
export const WET_GLSL = /* glsl */ `
uniform float uWet; uniform sampler2D tPuddle; uniform vec3 uZen, uHor;
float puddleAt(vec2 p) { return texture2D(tPuddle, p / ${WATER.tile.toFixed(1)}).r; }
vec3 sheen(float nv, vec3 r, float pud) {
  float g = 1.0 - nv; g *= g * g * g * g;
  return mix(uHor, uZen, smoothstep(0.0, 0.8, r.y)) * (${WATER.f0.toFixed(2)} + ${WATER.graze.toFixed(2)} * g) * mix(${WATER.dry.toFixed(2)}, 1.0, pud);
}
`;
/* A material's shader as it stands, told apart from another's before something is laid on top. three goes by the text of the material's own `onBeforeCompile` where it gives no key, and once wrapped every wrapped one has the same text:
   the yards' paving and the plain walls beside it shared one shader, whichever was drawn first, and in the 16-bit look a wall could take the paving's shade (found 29 December). */
export const keyOf = (m) => { const own = Object.hasOwn(m, "customProgramCacheKey") ? m.customProgramCacheKey : null, text = String(m.onBeforeCompile); return () => (own ? own.call(m) : text); };
export function wetPavement(m) {
  if (m.userData.wettable) return m;
  U.tPuddle.value ??= puddles();
  m.userData.wettable = true;
  const was = m.onBeforeCompile, key = keyOf(m);
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r);
    for (const k of ["uWet", "tPuddle", "uZen", "uHor"]) s.uniforms[k] = U[k];
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${WET_GLSL}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
if (uWet > 0.0) {
  vec3 ve = normalize(vViewPosition), rw = normalize(reflect(-ve, normal) * mat3(viewMatrix)); float pud = puddleAt((cameraPosition - vViewPosition * mat3(viewMatrix)).xz);
  reflectedLight.directDiffuse *= mix(1.0, 0.72, pud * uWet); reflectedLight.indirectDiffuse *= mix(1.0, 0.72, pud * uWet);
  reflectedLight.indirectSpecular += sheen(clamp(dot(normal, ve), 0.0, 1.0), rw, pud) * uWet;
}`);
  };
  m.customProgramCacheKey = () => `${key()}|wet`; m.needsUpdate = true;
  return m;
}
