/* =====================================================================
   THE PAPER LOOK's PICTURE (palette.js): the 3D stage's scene, then one full-screen pass over it. It has the interface of nightraster/post.js and sixteen/pass.js, and stands in three/stage.js where they do. What the pass does with a pixel depends
   on what the materials say it is in its alpha (nightraster/palette.js RASTER, and palette.js PICTURE carMark and cardMark):
     the sky        bands of torn paper, clouds, and a sun with a face that keeps near the way the road goes;
     the road, its lines, the land   the palette's own colours, one where the light falls and one in the shade, with crayon over them, and doodles on the land near by;
     a car          its own flat colours (three/fleet.js, whose cards these are), a white edge cut round it and a fat ink line round that, a pen line where its colours change;
     a sticker      a tree or a flower (trees.js), which has its edge in its own picture;
     anything else  its own colour made louder, in a few brightnesses, an ink line round it.
   A line is never still: the whole picture wanders by a pixel or so and is "drawn again" PICTURE.boilRate times a second.
   The rear-view mirror is drawn by the same pass through its own camera (`glass`). If the pass cannot be compiled `ok` turns false and the stage draws the smooth look.
   ===================================================================== */
import * as THREE from "three";
import { RASTER as R } from "../nightraster/palette.js";
import { VERT } from "../nightraster/post.js";
import { PICTURE as P, paperLook } from "./palette.js";
import { paintClouds, paintCrayon, paintDoodles } from "./art.js";
import { PAPER } from "./switch.js";

const F = (x) => x.toFixed(4), cut = (a, b) => F((a + b) / 2), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), V = (h) => `vec3(${rgb(h).map(F).join(", ")})`;
const FRAG = /* glsl */ `
uniform sampler2D tColor; uniform highp sampler2D tDepth; uniform sampler2D tCloud, tCrayon, tDoodle, tWander;
uniform vec2 res, seed; uniform vec3 eye, sky[6], haze, road, ground, laid, line, yellow, ink, paper, shade, beam, sunA, sunB, gain; uniform mat4 inv;
uniform float cNear, cFar, fogNear, fogFar, carNear, carFar, tunnelGate, uBeat, sunAt, sunUp, over, stars, refRoad, refLand, px, drift, night, inside, hour;
varying vec2 vUv;
float deep(float d) { return (cNear * cFar) / (cFar - (cFar - cNear) * d); }
vec3 plain(vec3 c) { c /= max(1.0, max(c.r, max(c.g, c.b))); return mix(c * 12.92, pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) * 1.055 - 0.055, step(vec3(0.0031308), c)); }
float lum(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
float hash(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43.7585); }
bool isCar(float a) { return abs(a - ${F(P.carMark)}) < 0.02; }
/* the sun, or the moon: rays that turn, a face */
vec4 sunFace(vec2 p) {
  float r = length(p), a = atan(p.y, p.x), hop = 1.0 + 0.05 * abs(sin(3.14159 * uBeat)); p /= hop; r /= hop;
  float ray = night > 0.5 ? 0.0 : 1.34 + 0.20 * sin(a * 12.0 + uBeat * 0.8);
  if (r > max(ray, 1.0) + 0.20) return vec4(0.0);
  if (r > max(ray, 1.0) + 0.09) return vec4(ink, 1.0);
  if (r > 1.0) return vec4(r > max(ray, 1.0) ? paper : r < 1.06 ? ink : sunB, 1.0);
  vec2 q = vec2(abs(p.x), p.y); vec3 c = sunA; float e = length((q - vec2(0.33, 0.20)) / vec2(0.11, night > 0.5 ? 0.10 : 0.21));
  if (night > 0.5 ? abs(e - 1.0) < 0.42 && p.y < 0.20 : e < 1.0) c = ink;
  if (night < 0.5 && length((q - vec2(0.365, 0.28)) / vec2(0.035, 0.06)) < 1.0) c = paper;
  float m = length(p - vec2(0.0, 0.02)); if (abs(m - 0.52) < 0.055 && p.y < -0.16) c = ink;
  if (length(q - vec2(0.62, -0.10)) < 0.14) c = sunB;
  return vec4(c, 1.0);
}
vec3 skyOf(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.z, d.x), v = max(el, 0.0) / 0.80;
  float wave = 0.016 * sin(az * 11.0) + 0.011 * sin(az * 27.0 + 1.7), b = v + wave, k = floor(b * 6.0), e = fract(b * 6.0);
  vec3 c = sky[int(clamp(k, 0.0, 5.0))]; if (k > 0.5 && k < 5.5 && e < 0.07) c = mix(c, paper, 0.55 * (1.0 - over));
  if (stars > 0.0) { vec2 g = vec2(az * 9.0, el * 9.0), i = floor(g), f = fract(g) - 0.5 - (vec2(hash(i + 3.0), hash(i + 9.0)) - 0.5) * 0.5; float h = hash(i); if (h < 0.34 * stars && el > 0.12) { float a = atan(f.y, f.x) + h * 20.0, r = length(f) * (1.0 + 0.45 * cos(a * 5.0)), s = 0.10 + 0.07 * hash(i + 5.0); if (r < s) c = paper; else if (r < s + 0.035) c = ink; } }
  if (over < 0.3) { float da = mod(az - sunAt + 3.14159, 6.28318) - 3.14159; vec4 s = sunFace(vec2(da * cos(sunUp), el - sunUp) / 0.074); c = mix(c, s.rgb, s.a); }
  vec4 t = texture2D(tCloud, vec2(az * 0.63662 + drift, el / 0.72)); if (el > 0.0 && el < 0.72 && t.a > 0.5) c = t.rgb;
  return c;
}
void main() {
  vec2 boil = (texture2D(tWander, vUv * vec2(1.1, 2.2) + seed).rg - 0.5) * 2.0 * ${F(P.boil)} * px / res, uv = vUv + boil;
  float d = texture2D(tDepth, uv).x, dist = d > 0.99999 ? 1e5 : deep(d); vec3 col; float hz = 0.0;
  vec4 w4 = inv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 w = w4.xyz / w4.w; bool mine = false;
  if (dist > 9e4) col = skyOf(normalize(w - eye));
  else {
    vec4 src = texture2D(tColor, uv); float a = src.a; vec3 cr = texture2D(tCrayon, w.xz / 7.0).rgb, c2 = texture2D(tCrayon, uv * res / 520.0).rgb; float grain = cr.r - 0.5;
    bool lamp = a < ${cut(R.markAlpha, P.cardMark)}, card = !lamp && a < ${cut(P.cardMark, R.spriteAlpha)}, car = isCar(a), asph = a > ${cut(P.carMark, R.roadAlpha)} && a < ${cut(R.roadAlpha, R.lineAlpha)}, mark = a >= ${cut(R.roadAlpha, R.lineAlpha)} && a < ${cut(R.lineAlpha, R.landAlpha)}, land = a >= ${cut(R.lineAlpha, R.landAlpha)} && a < ${cut(R.landAlpha, R.leafAlpha)}, soft = a >= ${cut(R.landAlpha, R.leafAlpha)} && a < ${cut(R.leafAlpha, R.tunnelAlpha)}, bored = a >= ${cut(R.leafAlpha, R.tunnelAlpha)} && a < ${cut(R.tunnelAlpha, R.laidAlpha)}, yard = a >= ${cut(R.tunnelAlpha, R.laidAlpha)} && a < ${cut(R.laidAlpha, 1)};
    mine = car;
    if (lamp) col = plain(src.rgb); else if (card) col = src.rgb; else if (car) col = plain(src.rgb) * (1.0 + (c2.r - 0.5) * 0.10);
    else if (asph || land) {   // one colour in the light, one in the shade, brighter where a lamp shines
      float s = lum(src.rgb) / (asph ? refRoad : refLand); vec3 base = asph ? road : ground; float near = 1.0 - smoothstep(40.0, 260.0, dist);
      if (land) { vec3 h = src.rgb / max(max(src.r, max(src.g, src.b)), 1e-4); float pale = smoothstep(0.55, 0.8, min(h.r, min(h.g, h.b))); base = mix(base, ${V("#f4f2ff")} * mix(1.0, 0.62, night), pale * step(0.9, s)); }
      if (land && dist < 130.0) { vec4 q = texture2D(tDoodle, w.xz / 34.0); base = mix(base, q.rgb, q.a * 0.85 * (1.0 - smoothstep(70.0, 130.0, dist))); }
      base *= 1.0 + grain * (asph ? 0.20 : 0.34) * near;
      float lit = mix(asph ? smoothstep(0.50, 0.58, s) : smoothstep(0.11, 0.14, s), 1.0, inside); col = mix(base * (asph ? shade : mix(shade, vec3(0.60, 0.74, 0.66), 0.75)), base, lit);
      if (asph && s < 0.30 && inside < 0.5) col = mix(col, ink, 0.25);
      float hot = smoothstep(1.35, 1.5, s) * (1.0 - step(hour, 0.5)); col = mix(col, min(base * 1.38 + vec3(0.17, 0.11, 0.02), vec3(1.0)), hot); col = mix(col, beam * (0.88 + grain * 0.2), 0.94 * smoothstep(5.0, 5.5, s) * (1.0 - step(hour, 0.5)));
    } else if (mark) { float m = lum(src.rgb); vec3 q = src.rgb / max(src.r, 1e-4); col = q.b < 0.45 ? yellow : line; col *= mix(shade, vec3(1.0), mix(smoothstep(0.10, 0.14, m * gain.g), 1.0, inside)); }
    else {
      vec3 c = plain(src.rgb * (bored ? vec3(1.15) : gain)); float l = lum(c); c = clamp(mix(vec3(l), c, ${F(P.sat)}), 0.0, 1.0); float v = max(c.r, max(c.g, c.b)) + 1e-4, n = bored ? 5.0 : ${F(P.tones)}, q = max(0.56, floor(v * n + 0.5) / n); c *= min(q / v, 2.4); c = mix(c, c * shade * 1.15, 1.0 - smoothstep(0.45, 0.62, q));
      if (yard) c = mix(laid, c, 0.25); if (soft) { float m = max(c.r, max(c.g, c.b)), g = (m - min(c.r, min(c.g, c.b))) / max(m, 0.01); c = mix(laid * (0.88 + grain * 0.3) * (q < 0.6 ? shade * 1.1 : vec3(1.0)), c, smoothstep(0.50, 0.75, g)); } if (bored) c = mix(c, lum(c) * vec3(1.35, 0.92, 1.0) + vec3(0.06, 0.0, 0.10), 0.6);
      col = c * (1.0 + (c2.g - 0.5) * 0.20) + (c2.b - 0.5) * 0.03;
    }
    vec2 z = car && carFar > 0.0 && carFar < 1e5 ? vec2(carNear, carFar) : vec2(fogNear, fogFar);
    hz = clamp(((bored ? min(dist, tunnelGate) : dist) - z.x) / (z.y - z.x), 0.0, 1.0); hz = floor(hz * ${F(P.steps)} + 0.5) / ${F(P.steps)}; if (car) hz *= 0.8; if (!lamp) col = mix(col, haze, hz);
    if (car && dist < 60.0) { float l = lum(src.rgb), e = 0.0; vec2 o = vec2(1.1 * px) / res; for (int i = 0; i < 4; i++) { vec2 s = i < 2 ? vec2(i == 0 ? o.x : -o.x, 0.0) : vec2(0.0, i == 2 ? o.y : -o.y); vec4 q = texture2D(tColor, uv + s); if (isCar(q.a)) e = max(e, sqrt(lum(q.rgb)) - sqrt(l)); } col = mix(col, ink, smoothstep(0.16, 0.34, e) * 0.9 * (1.0 - hz)); }
  }
  /* the edges of what stands nearer: a car's paper and ink, a wall's ink */
  float white = 0.0, pen = 0.0, hw = 0.0, hp = 0.0;
  for (int j = 0; j < 3; j++) { float r = j == 0 ? 1.3 : j == 1 ? 3.1 : 5.4; for (int i = 0; i < 8; i++) {
    float t = (float(i) + 0.33 * float(j)) * 0.785398; vec2 q = uv + vec2(cos(t), sin(t)) * r * px / res; float dd = texture2D(tDepth, q).x; if (dd > 0.99999) continue; float z = deep(dd); if (z > 160.0 || z > dist * (mine ? 0.94 : 1.03) + 0.1) continue;
    float a = texture2D(tColor, q).a; bool c = isCar(a); if (!c && z > dist * 0.94 - 0.12) continue; if (!c && (a < ${cut(P.carMark, R.roadAlpha)} || (a > ${cut(P.carMark, R.roadAlpha)} && a < ${cut(R.leafAlpha, R.tunnelAlpha)}) || (a > ${cut(R.tunnelAlpha, R.laidAlpha)} && a < ${cut(R.laidAlpha, 1)}))) continue;
    float e = c ? clamp(${F(P.edge)} / z, 0.0, ${F(P.edgeMost)}) : 0.0, n = e + clamp(${F(P.pen)} / z, 0.5, ${F(P.penMost)}), f = clamp((z - (c && carFar < 1e5 ? carNear : fogNear)) / ((c && carFar < 1e5 ? carFar : fogFar) - (c && carFar < 1e5 ? carNear : fogNear)), 0.0, 1.0);
    if (r < e + 0.2) { white += 1.0; hw = max(hw, f); } else if (r < n + 0.3) { pen += 1.0; hp = max(hp, f); } } }
  if (!mine || white + pen > 0.5) { float k = smoothstep(0.2, 2.2, white), l = smoothstep(0.2, 2.4, pen) * (1.0 - k); col = mix(mix(col, mix(ink, haze, hp * 0.8), l), mix(paper, haze, hw * 0.8), k); }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
const COPY = "uniform sampler2D tSmall; uniform float flip; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tSmall, vec2(flip > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y)).rgb, 1.0); }";

export function newPaper(renderer) {
  const v = (x) => ({ value: x }), col = () => v(new THREE.Vector3()), U = { tColor: v(null), tDepth: v(null), tCloud: v(null), tCrayon: v(null), tDoodle: v(null), tWander: v(null), res: v(new THREE.Vector2(1, 1)), seed: v(new THREE.Vector2()), eye: col(), sky: v(Array.from({ length: 6 }, () => new THREE.Vector3())), gain: v(new THREE.Vector3(1, 1, 1)), inv: v(new THREE.Matrix4()), uBeat: PAPER.uBeat };
  for (const k of ["haze", "road", "ground", "laid", "line", "yellow", "ink", "paper", "shade", "beam", "sunA", "sunB"]) U[k] = col();
  for (const k of ["cNear", "cFar", "fogNear", "fogFar", "carNear", "carFar", "tunnelGate", "sunAt", "sunUp", "over", "stars", "refRoad", "refLand", "px", "drift", "night", "inside", "hour"]) U[k] = v(0);
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false }), upU = { tSmall: v(null), flip: v(0) }, up = new THREE.ShaderMaterial({ uniforms: upU, vertexShader: VERT, fragmentShader: COPY, depthTest: false, depthWrite: false, toneMapped: false });
  const geo = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sceneOf = (m) => { const q = new THREE.Mesh(geo, m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); return s; }, scene = sceneOf(mat), upScene = sceneOf(up);
  let ok = true, key = "", last = null, way = null; const main = { rt: null, small: null, w: 0, h: 0 }, mir = { rt: null, small: null, w: 0, h: 0 }, PV = new THREE.Matrix4(), A = new THREE.Color(), before = renderer.debug?.onShaderError ?? null;
  if (renderer.debug) renderer.debug.onShaderError = (gl, program, vs, fs) => { ok = false; if (before) before(gl, program, vs, fs); else console.error("Paper look: the picture pass did not compile; drawing the smooth look", gl.getShaderInfoLog?.(fs)); };
  const target = (T, w, h) => { if (T.w === w && T.h === h) return; T.rt?.dispose(); T.small?.dispose(); T.w = w; T.h = h; const N = THREE.NearestFilter; T.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: N, magFilter: N, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h), generateMipmaps: false }); T.small = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); };
  const sheet = (w, h, paint, repeat = true) => { if (typeof document === "undefined") return null; const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); paint(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t; };
  { const N = 64, K = 8, r = new Float32Array(K * K * 2); let s = 7; for (let i = 0; i < r.length; i++) { s = (s * 16807) % 2147483647; r[i] = s / 2147483647; } const D = new Uint8Array(N * N * 4), sm = (x) => x * x * (3 - 2 * x); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 2; c++) { const u = (x / N) * K, w = (y / N) * K, i = Math.floor(u), j = Math.floor(w), f = sm(u - i), g = sm(w - j), at = (a, b) => r[((b % K) * K + (a % K)) * 2 + c]; D[(y * N + x) * 4 + c] = 255 * ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g); } const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.tWander.value = t; }   // a smooth wandering, two ways
  U.tCrayon.value = sheet(512, 512, (g) => paintCrayon(g, 512));
  const dress = (k) => {
    if (k === key) return; key = k; const L = paperLook(k), set = (u, h) => u.value.set(...rgb(h));
    for (const [u, h] of [["haze", L.haze], ["road", L.asphalt], ["ground", L.land], ["laid", L.laid], ["line", L.line], ["yellow", L.yellow], ["ink", L.ink], ["paper", L.paper], ["beam", L.beam], ["sunA", L.sun[0]], ["sunB", L.sun[1]]]) set(U[u], h);
    L.sky.forEach((h, i) => U.sky.value[i].set(...rgb(h))); U.shade.value.set(...L.shade); U.over.value = L.over; U.stars.value = L.stars; U.night.value = L.time === "night" ? 1 : 0; U.hour.value = L.time === "day" ? 0 : 1; U.sunUp.value = L.time === "dusk" ? 0.17 : 0.335;
    for (const q of [U.tCloud, U.tDoodle]) q.value?.dispose(); U.tCloud.value = sheet(2048, 768, (g) => paintClouds(g, 2048, 768, L), false); U.tDoodle.value = sheet(1024, 1024, (g) => paintDoodles(g, 1024, L));
  };
  const draw = (T, scene0, camera, p) => {
    renderer.setRenderTarget(T.rt); renderer.clear(); renderer.render(scene0, camera);
    U.tColor.value = T.rt.texture; U.tDepth.value = T.rt.depthTexture; U.res.value.set(T.w, T.h); U.px.value = Math.max(0.5, T === main ? Math.min(T.w, T.h) / 560 : 0.5); U.eye.value.copy(camera.position);
    U.inv.value.copy(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).invert(); U.cNear.value = camera.near; U.cFar.value = camera.far; U.fogNear.value = p.fogNear; U.fogFar.value = p.fogFar; U.carNear.value = p.cars?.[0] ?? 1e6; U.carFar.value = p.cars?.[1] ?? 1e6;
    renderer.setRenderTarget(T.small); renderer.render(scene, cam);
  };
  const show = (T, flip) => { upU.tSmall.value = T.small.texture; upU.flip.value = flip; renderer.render(upScene, cam); };
  return {
    get ok() { return ok; }, uniforms: U,
    /* One frame, as sixteen/pass.js render: `light` the hour's own light (three/stage.js), `t` the run's clock, s. */
    render(scene0, camera, p) {
      const { w, h, time = "day", place = null, light, t = 0 } = p, pr = renderer.getPixelRatio?.() ?? 1, k = Math.min(1, P.shortSide / (Math.min(w, h) * pr));
      dress(time); target(main, Math.max(1, Math.round(w * pr * k)), Math.max(1, Math.round(h * pr * k)));
      const L = paperLook(time), E = ["r", "g", "b"].map((c) => (light.sky[c] * light.hemi + light.sun[c] * light.sunI * light.up) / Math.PI), ref = (hex) => { A.set(hex); return Math.max(1e-4, 0.3 * A.r * E[0] + 0.55 * A.g * E[1] + 0.15 * A.b * E[2]); };
      U.refRoad.value = ref(L.asphalt); U.refLand.value = ref(L.land); const l = 0.3 * E[0] + 0.55 * E[1] + 0.15 * E[2]; U.gain.value.set(...E.map((e) => 1.25 / (e ** 0.7 * l ** 0.3))); if (L.time === "night") U.gain.value.multiplyScalar(0.72);
      U.tunnelGate.value = place?.gate ?? 1e6; U.inside.value = place?.inside ?? 0; const s = Math.floor(t * P.boilRate); U.seed.value.set((s * 0.371) % 1, (s * 0.593) % 1); U.drift.value = (t * 0.0016) % 1;
      const hd = (p.heading * Math.PI) / 180, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)); way ??= hd; const off = turn(hd - way); if (Math.abs(off) > 0.16) way += off - Math.sign(off) * 0.16; U.sunAt.value = way + (w > h ? 0.34 : 0.13);   // it follows the road, a little behind
      draw(main, scene0, camera, p); renderer.setRenderTarget(null); show(main, 0); last = p;
    },
    glass: {
      draw(scene0, camera, { rect, near, far }) { if (!last) return; const pr = renderer.getPixelRatio?.() ?? 1; target(mir, Math.max(8, Math.round(rect.w * pr)), Math.max(8, Math.round(rect.h * pr))); draw(mir, scene0, camera, { ...last, fogNear: near, fogFar: far, cars: null }); },
      show() { if (mir.small) show(mir, 1); },
    },
    dispose() { for (const q of [U.tCloud, U.tDoodle, U.tCrayon, U.tWander]) q.value?.dispose(); for (const T of [main, mir]) { T.rt?.dispose(); T.small?.dispose(); } mat.dispose(); up.dispose(); geo.dispose(); if (renderer.debug) renderer.debug.onShaderError = before; },
  };
}
