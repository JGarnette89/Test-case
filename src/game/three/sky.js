/* =====================================================================
   THE SKY of the deep look (rich.js): until now one flat colour, behind everything. A dome the eye is always in the middle of: a deeper blue overhead than along the horizon, a sun that is really there, high thin cloud, and heaped clouds
   with lit tops and grey floors, in the distance that heaped clouds stand in. By dusk their floors catch the light from under, by night there are stars and a moon.

   THE CLOUDS are marched through once, on the graphics chip, when the look is first drawn (rich.js `bake`), into a picture of half the sky's round: nobody sees more than an eighth of it at a time, and the other half is the same. After that a
   piece of sky costs a phone one read. The picture holds no colour, only how lit, how deep and how thick each spot is, so one serves every hour (r: light; g: how near its floor; b: high thin cloud; a: how much cloud).
   WHAT THE WEATHER GREYS is the stage's own number (stage.js `grey`): the heaps melt into a lid of cloud, drawn from the wear sheet's slow noise.
   THE HORIZON is the very colour the haze ends in (`hor`), so the far land goes into the sky with no line.
   ===================================================================== */
import * as THREE from "three";
import { RICH, NOISE, bake } from "./rich.js";
import { WEAR } from "./wear.js";

export const UP = 1.02, BEND = 1.35;   // the highest the picture reaches, radians over the horizon; and how much of it is kept for what is low
/* hor: along the horizon and in the far haze; mid: a hand over it; zen: overhead; sun: its own colour; halo: the air round it; lit, dim: a cloud's top and floor; grey, lid: the horizon and the cloud under rain or snow */
export const SKY = {
  day: { hor: 0xc3d6e6, mid: 0x7fb0e0, zen: 0x2f6fbd, sun: 0xfff6e0, halo: 0xffe9c0, lit: 0xffffff, dim: 0x93a5bb, grey: 0x9fa8b2, lid: 0x7d8791, glow: 0.45, disc: 1, stars: 0 },
  dusk: { hor: 0xe79a6a, mid: 0xb0708a, zen: 0x3a3f74, sun: 0xffe0a8, halo: 0xff9a50, lit: 0xffb48a, dim: 0x6a5278, grey: 0x6a5c6c, lid: 0x4d4659, glow: 0.9, disc: 1, stars: 0.12 },
  night: { hor: 0x171d2b, mid: 0x0b111e, zen: 0x04070f, sun: 0xe8eefc, halo: 0x5a6c9a, lit: 0x36425e, dim: 0x0c1220, grey: 0x12161f, lid: 0x0c1017, glow: 0.35, disc: 1, stars: 1 },
};

export const CLOUDS = /* glsl */ `
varying vec2 vUv;
${NOISE}
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + 1.0), f.x), f.y), f.z); }
float seamW;
/* how much cloud wants to be over a spot of the land (km): the picture comes round after half a turn, where the far side's own is blended in */
float want(vec2 q) { q += 300.0; return 0.55 * n3(vec3(q * 0.34, 3.0)) + 0.28 * n3(vec3(q * 0.81, 9.0)) + 0.17 * n3(vec3(q * 2.1, 5.0)); }
float cover(vec2 q) { float a = want(q); return seamW > 0.0 ? mix(a, want(-q), seamW) : a; }
/* the heaps' own shape: round swellings with creases between them, smaller ones on those, and smaller on those */
float puff(float n) { return abs(2.0 * n - 1.0); }
float swell(vec3 q, bool fine) { q.xy += 300.0; float e = puff(n3(q * vec3(1.5, 1.5, 1.9))) * 0.50 + puff(n3(q * 3.3 + 11.0)) * 0.27 + puff(n3(q * 6.9 + 5.0)) * 0.15; return fine ? e + puff(n3(q * 14.5)) * 0.08 : e + 0.03; }
const float BASE = 1.35, TOP = 3.3;
float dens(vec3 p, bool fine) {
  float h = (p.z - BASE) / (TOP - BASE); if (h < 0.0 || h > 1.0) return 0.0;
  float heap = clamp((cover(p.xy) - 0.535) * 4.6, 0.0, 1.0); if (heap <= 0.0) return 0.0;
  float d = heap - h * 1.5; if (d < -0.75) return 0.0;
  float e = swell(p, fine); if (seamW > 0.0) e = mix(e, swell(vec3(-p.xy, p.z), fine), seamW);
  return clamp(min(d + (e - 0.42) * 1.25 - 0.10, h * 5.0 + (e - 0.45) * 0.4) * 6.0, 0.0, 1.0);
}
float comb(vec2 q) { q += 200.0; return n3(vec3(q * vec2(0.55, 1.5), 1.0)) * 0.5 + n3(vec3(q * vec2(1.3, 5.0) + n3(vec3(q * 1.7, 4.0)) * 1.2, 2.0)) * 0.32 + n3(vec3(q * vec2(3.1, 13.0), 7.0)) * 0.18; }
void main() {
  float az = vUv.x * 3.14159265, el = pow(max(vUv.y, 0.002), ${BEND.toFixed(2)}) * ${UP.toFixed(3)}; seamW = smoothstep(0.84, 1.0, vUv.x);
  vec3 r = vec3(cos(az) * cos(el), sin(az) * cos(el), sin(el)); const float R = 420.0;
  float b = R * r.z, t0 = -b + sqrt(b * b + 2.0 * R * BASE + BASE * BASE), t1 = -b + sqrt(b * b + 2.0 * R * TOP + TOP * TOP);
  float far = smoothstep(46.0, 16.0, t0), T = 1.0, lit = 0.0, low = 0.0, sum = 0.0; const int N = 72; float dt = (t1 - t0) / float(N); vec3 L = normalize(vec3(-r.xy * 0.55 - vec2(r.y, -r.x) * 0.5, 0.8));
  float t = t0 + dt * h1(gl_FragCoord.xy);
  for (int i = 0; i < N; i++) {
    vec3 p = r * t; p.z = length(vec3(r.xy * t, r.z * t + R)) - R; float d = dens(p, true);
    if (d > 0.01) {
      float a = 1.0 - exp(-d * dt * 9.0), s = 0.0; for (int k = 1; k <= 4; k++) s += dens(p + L * (0.10 * float(k * k)), false) * float(k);
      float l = exp(-s * 0.55) * 0.85 + 0.15 * smoothstep(BASE, TOP, p.z), hh = (p.z - BASE) / (TOP - BASE);
      lit += T * a * l; low += T * a * (1.0 - smoothstep(0.0, 0.45, hh)); sum += T * a; T *= 1.0 - a; if (T < 0.03) break;
    }
    t += dt;
  }
  float al = (1.0 - T) * far; lit /= max(sum, 0.001); low /= max(sum, 0.001);
  /* high and thin: combed by the wind */
  vec2 q = r.xy / max(r.z + 0.10, 0.02); float ci = comb(q); if (seamW > 0.0) ci = mix(ci, comb(-q), seamW);
  gl_FragColor = vec4(lit, low, smoothstep(0.46, 0.86, ci), al);
}`;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`;
const FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2D tSky; uniform sampler2DArray tWear; uniform vec3 uSun, uHor, uMid, uZen, uSunCol, uHalo, uLit, uDim, uLid; uniform float uOver, uGlow, uDisc, uStars, uT, uHas; varying vec3 vDir;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 d = normalize(vDir); float e = max(d.y, 0.0), el = asin(min(e, 1.0)), mu = max(dot(d, uSun), 0.0), low = exp(-e * 9.0);
  vec3 c = mix(mix(uHor, uMid, smoothstep(0.0, 0.26, e)), uZen, smoothstep(0.14, 0.85, e));
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), clear = 1.0 - uOver;
  float halo = (0.22 * pow(mu, 5.0) + 0.45 * pow(mu, 40.0) + 0.6 * pow(mu, 420.0)) * uGlow * clear * smoothstep(0.0, 0.05, e);
  if (uStars > 0.0 && clear > 0.01) { vec2 g = vec2(atan(d.z, d.x) * 300.0, el * 300.0), i = floor(g); float k = h1(i), m = smoothstep(0.34, 0.0, length(g - i - 0.25 - 0.5 * vec2(h1(i + 3.0), h1(i + 9.0)))); c += vec3(0.85, 0.9, 1.0) * m * step(0.955, k) * (0.12 + 0.88 * pow(fract(k * 91.0), 2.5)) * uStars * clear * smoothstep(0.04, 0.25, e); }
  c += uHalo * halo; c += uSunCol * smoothstep(0.99955, 0.99975, mu) * uDisc * clear;
  if (uHas > 0.5 && e > 0.0) {
    vec2 uv = vec2(atan(d.z, d.x) / 3.14159265 + uT * 0.00022, pow(min(el / ${UP.toFixed(3)}, 1.0), ${(1 / BEND).toFixed(4)})); vec4 k = textureLod(tSky, uv, 0.0);
    float ci = k.b * 0.42 * clear * smoothstep(0.03, 0.3, e); c = mix(c, mix(uLit, uHalo, 0.25 * uGlow), ci);
    vec3 cl = mix(uDim, uLit, k.r); cl = mix(cl, mix(uDim, uHor, 0.45), k.g * 0.35); cl += uHalo * (pow(mu, 8.0) * (1.0 - k.a * 0.8) + 0.25 * pow(mu, 3.0) * k.r) * uGlow;   // its edge burns where the sun is behind it
    cl = mix(cl, uHor, clamp(low * 0.95, 0.0, 0.85));
    c = mix(c, cl, k.a * clear * smoothstep(0.0, 0.035, e));
  }
  if (uOver > 0.0) { vec2 q = d.xz / (e + 0.16); float a = texture(tWear, vec3(q / 9.0 + uT * 0.0009, 0.0)).b, b = texture(tWear, vec3(q.yx / 3.7 + 0.3 - uT * 0.0013, 0.0)).b, m = texture(tWear, vec3(q / 2.3, 1.0)).a; vec3 lid = mix(uLid, uHor, 0.35 + 0.75 * (a * 0.55 + b * 0.3 + m * 0.15)); c = mix(c, mix(lid, uHor, exp(-e * 5.0)), uOver); }
  c = mix(c, uHor, smoothstep(0.03, 0.0, e));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 0.99);
  #include <colorspace_fragment>
}`;

const C = (hex) => new THREE.Color(hex);
/* The sky in `scene`; `renderer` paints its clouds the first time it is shown. */
export function newSky(scene, renderer) {
  const U = { tSky: RICH.tSky, tWear: WEAR.tWear, uSun: RICH.uSun, uT: RICH.uT, uOver: { value: 0 }, uGlow: { value: 1 }, uDisc: { value: 1 }, uStars: { value: 0 }, uHas: { value: 0 } };
  for (const k of ["uHor", "uMid", "uZen", "uSunCol", "uHalo", "uLit", "uDim", "uLid"]) U[k] = { value: new THREE.Color() };
  const geo = new THREE.SphereGeometry(1, 24, 12), mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 0.4; mesh.userData.kind = "sky"; mesh.visible = false; scene.add(mesh);   // after everything solid, so that only the sky that shows is painted, and before the cars, which fade into it (farland.js AFTER)
  const hor = new THREE.Color(); let painted = false;
  return {
    mesh, hor,
    /* This frame's: the hour, how far it is overcast (stage.js `grey`), whether it is this look */
    show(on, time, over) {
      mesh.visible = on; if (!on) return hor;
      if (!painted) { painted = true; RICH.tSky.value = null; RICH.tSky.value = bake(renderer, 2048, 512, CLOUDS, { wrapT: THREE.ClampToEdgeWrapping, mips: true, sharp: 2, parts: 16 }); U.uHas.value = RICH.tSky.value ? 1 : 0; }
      const S = SKY[time] ?? SKY.day, o = Math.min(1, over * 1.15); hor.set(S.hor).lerp(C(S.grey), o);
      U.uHor.value.copy(hor); U.uMid.value.set(S.mid); U.uZen.value.set(S.zen); U.uSunCol.value.set(S.sun); U.uHalo.value.set(S.halo); U.uLit.value.set(S.lit); U.uDim.value.set(S.dim); U.uLid.value.set(S.lid);
      RICH.uSkyA.value.set(S.lit).lerp(hor, 0.15); RICH.uSkyB.value.set(S.dim); RICH.uSkyOver.value = o;
      U.uOver.value = o; U.uGlow.value = S.glow; U.uDisc.value = S.disc; U.uStars.value = S.stars;
      return hor;
    },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
