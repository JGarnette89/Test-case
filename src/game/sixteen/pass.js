/* =====================================================================
   THE 16-BIT LOOK's PICTURE: the 3D stage's scene rendered small, then one full-screen pass over it (nightraster/post.js does the same work for Night Raster, and has the same interface, so three/stage.js swaps the one for
   the other). What the pass does with a pixel depends on what it is, which the materials say in its alpha (nightraster/palette.js RASTER, the marks):
     the sky       sky.js's strip, fixed to the horizon, slid by the heading, with the place's own horizon over it;
     the road, its lines, the land and what is laid on it (a side road's snow)   the palette's own colours, in shade where the scene's are: the light of the hour is divided out of them (`light`), so #46b03c is #46b03c at noon and the land is not dulled by a film
                   curve. Bands BAND m long run under the car, straight across the view, as the consoles drew them line by line; tufts on the land near by;
     anything else its own colour in a few tones, cooler in the shade and warmer in the light, with an ink line round it where it stands before something farther (Night Raster's own edge);
     a lamp, a far car's stand-in   as they are.
   Then the haze in hard steps and 32 levels a channel.
   The rear-view mirror is drawn by the same pass through its own camera (`glass`), or the road in it would be another game's.
   If the pass cannot be compiled on a device `ok` turns false and the stage draws the smooth look, as with Night Raster.
   ===================================================================== */
import * as THREE from "three";
import { RASTER } from "../nightraster/palette.js";
import { internalSize, skyWidth } from "../nightraster/dither.js";
import { VERT } from "../nightraster/post.js";
import { paintHorizon } from "../three/horizon.js";
import { newBloom } from "../three/bloom.js";
import { PICTURE, sixteenLook } from "./palette.js";
import { paintSky } from "./sky.js";

const cut = (a, b) => ((a + b) / 2).toFixed(4), R = RASTER, F = (x) => x.toFixed(3);
/* the screen's colour, with no film curve: a light too bright for the screen keeps its hue */
const PLAIN = "vec3 plain(vec3 c) { c /= max(1.0, max(c.r, max(c.g, c.b))); return mix(c * 12.92, pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) * 1.055 - 0.055, step(vec3(0.0031308), c)); }\n";
const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform highp sampler2D tDepth;   // highp: see nightraster/post.js
uniform sampler2D tSky, tFarA, tFarB, tGlow;
uniform vec2 res, fwd;
uniform vec3 eye, hazeCol, edgeCol, lineCol, snowCol, nearCol, gainG, gainO;
uniform mat4 inv;
uniform float cNear, cFar, fogNear, fogFar, horizon, skyH, skyW, skyU0, farA, farB, odo, band, tunnelGate, carNear, carFar, airy, glowK;
varying vec2 vUv;
float viewDist(float d) { return (cNear * cFar) / (cFar - (cFar - cNear) * d); }
float hash(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43.7585); }
${PLAIN}/* a few tones, bluer in the shade, warmer in the light */
vec3 paint(vec3 c, float n, float sat) {
  float l = dot(c, vec3(0.3, 0.55, 0.15)); c = max(vec3(0.0), mix(vec3(l), c, sat));
  float v = max(c.r, max(c.g, c.b)) + 1e-4, q = max(0.6, floor(v * n + 0.5)) / n;
  return c * (q / v) * mix(vec3(0.86, 0.88, 1.22), vec3(1.05, 1.02, 0.94), smoothstep(0.15, 0.75, q)) + vec3(0.0, 0.0, 0.05) * (1.0 - q);
}
void main() {
  vec2 uv = (floor(vUv * res) + 0.5) / res;
  float d = texture2D(tDepth, uv).x;
  vec3 col;
  if (d >= 0.99999) {
    float v = (uv.y - horizon) * res.y / skyH;
    float su = fract(skyU0 + (floor(vUv.x * res.x) - res.x * 0.5) / skyW);
    if (v < 0.0) {   // looked down on, from a crest: what stands on the horizon goes on down to the land, into the haze in steps
      col = mix(nearCol, hazeCol, clamp(floor(-v / ${F(PICTURE.under)} * 5.0 + 1.0) / 5.0, 0.0, 1.0));
    } else {
      col = texture2D(tSky, vec2(su, min(v, 0.995))).rgb;
      if (farA > 0.01 && v < farA) { vec4 q = texture2D(tFarA, vec2(su, v / farA)); if (q.a > 0.5) col = mix(q.rgb, hazeCol, airy); }
      if (farB > 0.01 && v < farB) { vec4 q = texture2D(tFarB, vec2(su, v / farB)); if (q.a > 0.5) col = mix(q.rgb, hazeCol, airy); }
    }
  } else {
    vec4 src = texture2D(tColor, uv);
    float a = src.a, dist = viewDist(d);
    bool lamp = a < ${cut(R.markAlpha, R.spriteAlpha)}, sprite = !lamp && a < ${cut(R.spriteAlpha, R.roadAlpha)}, road = !lamp && !sprite && a < ${cut(R.roadAlpha, R.lineAlpha)};
    bool line = a >= ${cut(R.roadAlpha, R.lineAlpha)} && a < ${cut(R.lineAlpha, R.landAlpha)}, land = a >= ${cut(R.lineAlpha, R.landAlpha)} && a < ${cut(R.landAlpha, R.leafAlpha)}, leaf = a >= ${cut(R.landAlpha, R.leafAlpha)} && a < ${cut(R.leafAlpha, R.tunnelAlpha)}, bored = a >= ${cut(R.leafAlpha, R.tunnelAlpha)} && a < ${cut(R.tunnelAlpha, R.laidAlpha)}, laid = a >= ${cut(R.tunnelAlpha, R.laidAlpha)} && a < ${cut(R.laidAlpha, 1)};
    bool ground = road || line || land || laid;
    if (lamp || sprite) col = plain(src.rgb);
    else if (road || land || laid) {
      vec3 c = src.rgb * gainG; float m = max(c.r, max(c.g, c.b)), w = smoothstep(0.45, 0.7, m) * smoothstep(0.6, 0.78, min(c.r, min(c.g, c.b)) / max(m, 1e-4));
      col = plain(mix(c, snowCol * m * ${F(PICTURE.snow)}, w));   // snow, in the hour's own white and a little under the screen's, so the tracks in it and its shaded sides are seen
    } else col = plain(src.rgb * (line ? gainG : bored ? vec3(${F(PICTURE.tunnel)}) : gainO));
    if (road || land || laid) {
      vec4 w4 = inv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec2 w = w4.xz / w4.w;
      bool odd = mod(floor((dot(w - eye.xz, fwd) + odo) / ${F(PICTURE.bandM)}), 2.0) > 0.5;
      if (road) col *= odd ? 0.92 : 1.0;
      else if (land) { col *= odd ? band : 1.0; if (dist < 70.0 && hash(floor(w / 0.55)) > 0.9) col *= 0.88; }
      float m = max(col.r, max(col.g, col.b)); float n = m > 0.7 ? 28.0 : 16.0; col *= floor(m * n + 0.5) / n / max(m, 0.001);   // in tones too, so a lamp's light and a shadow come in steps
    } else if (line) { float m = min(1.0, max(col.r, max(col.g, col.b)) * 1.3); col = col.b > 0.62 * max(col.r, col.g) ? lineCol * m : min(vec3(1.0), col * 1.3); }   // white is the hour's white, in the shade too
    else if (!lamp && !sprite) col = paint(col, leaf ? ${F(PICTURE.leafTones)} : ${F(PICTURE.tones)}, 1.13);
    vec2 hz = sprite && carFar > 0.0 ? vec2(carNear, carFar) : vec2(fogNear, fogFar);   // a far car in the traffic's own haze, which is shorter than the land's (three/farland.js)
    float f = clamp(((bored ? min(dist, tunnelGate) : dist) - hz.x) / (hz.y - hz.x), 0.0, 1.0);
    f = clamp(floor(f * ${F(PICTURE.steps)} + 0.5) / ${F(PICTURE.steps)}, 0.0, 1.0);
    f *= lamp ? ${F(1 - R.lightCut)} : sprite ? ${F(1 - R.spriteHaze)} : 1.0;
    col = mix(col, hazeCol, f);
    if (!lamp && !sprite && !ground) {
      vec2 q = 1.0 / res;
      vec4 n4 = vec4(texture2D(tDepth, uv - vec2(q.x, 0.0)).x, texture2D(tDepth, uv + vec2(q.x, 0.0)).x, texture2D(tDepth, uv - vec2(0.0, q.y)).x, texture2D(tDepth, uv + vec2(0.0, q.y)).x);
      if (leaf) { if (max(max(n4.x, n4.y), max(n4.z, n4.w)) >= 0.99999) col = mix(col, col * 0.55, 1.0 - 0.6 * f); }
      else if (dot(n4, vec4(0.25)) - d > ${F(R.edgeK)} * (1.0 - d)) col = mix(col, edgeCol, 0.9 * (1.0 - 0.6 * f));
    }
  }
  if (glowK > 0.0) { vec3 g = texture2D(tGlow, uv).rgb * glowK; float m = max(g.r, max(g.g, g.b)); g *= floor(m * ${F(PICTURE.haloSteps)} + 0.35) / ${F(PICTURE.haloSteps)} / max(m, 0.001); col = 1.0 - (1.0 - col) * (1.0 - min(vec3(1.0), g)); }   // the glow round a lamp, in rings
  gl_FragColor = vec4(clamp(floor(col * ${F(PICTURE.levels - 1)} + 0.5) / ${F(PICTURE.levels - 1)}, 0.0, 1.0), 1.0);
}`;
const COPY = "uniform sampler2D tSmall; uniform vec2 res; uniform float flip; varying vec2 vUv; void main() { vec2 u = vec2(flip > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y); gl_FragColor = vec4(texture2D(tSmall, (floor(u * res) + 0.5) / res).rgb, 1.0); }";
const raw = (h) => new THREE.Color().setRGB(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), THREE.LinearSRGBColorSpace);

/* WHAT THE LIGHT OF THE HOUR DOES TO LEVEL GROUND, per channel: the sky's and the sun's, as three's materials take them. `light` = { sky, sun (THREE.Color), hemi, sunI (their strengths), up (the sun's height, its y) }. */
export const lightOn = ({ sky, sun, hemi, sunI, up }) => ["r", "g", "b"].map((c) => (sky[c] * hemi + sun[c] * sunI * up) / Math.PI);
export const lumOf = ([r, g, b]) => 0.3 * r + 0.55 * g + 0.15 * b;

export function newSixteen(renderer) {
  const v = (x) => ({ value: x }), U = { tColor: v(null), tDepth: v(null), tSky: v(null), tFarA: v(null), tFarB: v(null), tGlow: v(null), res: v(new THREE.Vector2(1, 1)), fwd: v(new THREE.Vector2(1, 0)), eye: v(new THREE.Vector3()), hazeCol: v(new THREE.Color()), edgeCol: v(new THREE.Color()), lineCol: v(new THREE.Color()), snowCol: v(new THREE.Color()), nearCol: v(new THREE.Color()), gainG: v(new THREE.Vector3(1, 1, 1)), gainO: v(new THREE.Vector3(1, 1, 1)), inv: v(new THREE.Matrix4()) };
  for (const k of ["cNear", "cFar", "fogNear", "fogFar", "horizon", "skyH", "skyW", "skyU0", "farA", "farB", "odo", "band", "tunnelGate", "carNear", "carFar", "airy", "glowK"]) U[k] = v(0);
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const upU = { tSmall: v(null), res: v(new THREE.Vector2(1, 1)), flip: v(0) }, up = new THREE.ShaderMaterial({ uniforms: upU, vertexShader: VERT, fragmentShader: COPY, depthTest: false, depthWrite: false, toneMapped: false });
  const geo = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sceneOf = (m) => { const q = new THREE.Mesh(geo, m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); return s; }, scene = sceneOf(mat), upScene = sceneOf(up);
  let ok = true, bloom = null, key = "", sky = null, strips = new Map(), sz = [1, 1], L = null, lastP = null;
  const main = { rt: null, small: null, w: 0, h: 0 }, mir = { rt: null, small: null, w: 0, h: 0 }, dir = new THREE.Vector3(), ahead = new THREE.Vector3(), eye0 = new THREE.Vector3(NaN, 0, 0), PV = new THREE.Matrix4();
  const before = renderer.debug?.onShaderError ?? null;
  if (renderer.debug) renderer.debug.onShaderError = (gl, program, vs, fs) => { ok = false; if (before) before(gl, program, vs, fs); else console.error("16-bit look: the picture pass did not compile; drawing the smooth look"); };
  const N = THREE.NearestFilter, target = (T, w, h) => {
    if (T.w === w && T.h === h) return;
    T.rt?.dispose(); T.small?.dispose(); T.w = w; T.h = h;
    T.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: N, magFilter: N, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h), generateMipmaps: false });
    T.small = new THREE.WebGLRenderTarget(w, h, { minFilter: N, magFilter: N, depthBuffer: false, generateMipmaps: false });
  };
  const paper = (paintIt) => {
    if (typeof document === "undefined") return null;
    const c = Object.assign(document.createElement("canvas"), { width: sz[0], height: sz[1] }); paintIt(c.getContext("2d"));
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = N; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; return t;
  };
  const stripOf = (kind) => { if (!strips.has(kind)) strips.set(kind, paper((g) => paintHorizon(g, ...sz, kind, { far: L.skylineFar, near: L.skyline, window: L.window, red: L.towerLight }, 7, 1))); return strips.get(kind); };

  /* the scene through `camera` into T, then the pass; `p` as render's */
  const draw = (T, scene0, camera, p, heading, zoom) => {
    const pr = renderer.getPixelRatio?.() ?? 1;
    for (const o of p.points ?? []) { const q = o.material?.userData; if (q?.rasterPx) o.material.size = q.rasterPx / pr; if (q?.rasterResY) o.material.uniforms.resY.value = T.h; }   // sizes in px of the small picture (nightraster/post.js sizeOf)
    renderer.setRenderTarget(T.rt); renderer.clear(); renderer.render(scene0, camera);
    camera.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0); dir.normalize();
    ahead.copy(camera.position).addScaledVector(dir, camera.far * 0.9).project(camera);
    U.tColor.value = T.rt.texture; U.tDepth.value = T.rt.depthTexture; U.res.value.set(T.w, T.h);
    U.horizon.value = Math.min(1.2, Math.max(-0.2, (ahead.y + 1) / 2)); U.fwd.value.set(dir.x, dir.z); U.eye.value.copy(camera.position);
    U.inv.value.copy(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).invert();
    U.cNear.value = camera.near; U.cFar.value = camera.far; U.fogNear.value = p.fogNear; U.fogFar.value = p.fogFar; U.carNear.value = p.cars?.[0] ?? 0; U.carFar.value = p.cars?.[1] ?? 0; U.airy.value = p.cars ? p.airy ?? 0 : 0;
    U.skyW.value = sz[0] * zoom; U.skyH.value = sz[1] * zoom; U.skyU0.value = ((((heading / 360) * R.skyRepeat) % 1) + 1) % 1;
    U.glowK.value = 0;
    if (p.glow > 0 && T === main) { bloom ??= newBloom(renderer, { first: 2, tone: (c) => `plain(${c})`, head: PLAIN }); const tex = bloom.of(T.rt.texture, T.w, T.h); if (bloom.ok) { U.tGlow.value = tex; U.glowK.value = p.glow * PICTURE.halo; } }   // as Night Raster has it (nightraster/post.js)
    renderer.setRenderTarget(T.small); renderer.render(scene, cam);
  };
  const show = (T, flip) => { upU.tSmall.value = T.small.texture; upU.res.value.set(T.w, T.h); upU.flip.value = flip; renderer.render(upScene, cam); };

  return {
    get ok() { return ok; },
    /* One frame, as nightraster/post.js render: `light` as lightOn's, the hour's own light (three/stage.js), whatever a tunnel has made of it now. */
    render(scene0, camera, p) {
      const { w, h, time = "day", place = null, light } = p, { nw, nh } = internalSize(w, h, renderer.getPixelRatio?.() ?? 1, PICTURE.shortSide), sw = skyWidth(nw, nh, camera.fov), sh = Math.max(8, Math.round(nh * R.skyShare)), k = `${sw}x${sh}x${time}`;
      target(main, nw, nh);
      if (k !== key) {
        key = k; L = sixteenLook(time); for (const t of strips.values()) t?.dispose(); strips = new Map(); sz = [sw, sh]; sky?.dispose(); sky = paper((g) => paintSky(g, sw, sh, L));
        U.tSky.value = sky; U.hazeCol.value.copy(raw(L.haze)); U.edgeCol.value.copy(raw(L.outline)); U.lineCol.value.copy(raw(L.line)); U.snowCol.value.set(L.snow); U.nearCol.value.copy(raw(L.skyline)); U.band.value = L.band;
      }
      const E = lightOn(light), l = lumOf(E);
      const out = (k, of) => E.map((e) => k / (e ** of * l ** (1 - of)));
      U.gainG.value.set(...out(1.06, PICTURE.outOf.ground)); U.gainO.value.set(...out(1.5, PICTURE.outOf.rest));
      if (place) { const one = place.a === place.b; U.tFarA.value = stripOf(place.a); U.tFarB.value = stripOf(place.b); U.farA.value = (one ? 1 : 1 - place.f) * (place.upA ?? 1); U.farB.value = one ? 0 : place.f * (place.upB ?? 1); } else U.farA.value = U.farB.value = 0;
      U.tunnelGate.value = place?.gate ?? 1e6;
      camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
      const step = (camera.position.x - eye0.x) * dir.x + (camera.position.z - eye0.z) * dir.z; eye0.copy(camera.position);
      if (Math.abs(step) < 60) U.odo.value = (((U.odo.value + step) % (200 * PICTURE.bandM)) + 200 * PICTURE.bandM) % (200 * PICTURE.bandM);   // how far the camera has come along its own way, so the bands stay on the road
      draw(main, scene0, camera, p, p.heading, 1); renderer.setRenderTarget(null); show(main, 0); lastP = p;
    },
    /* THE REAR-VIEW MIRROR in the look (three/mirror.js): `draw` its scene through its camera, `rect` its strip in CSS px; `show` lays it on the screen, flipped, in the viewport the mirror has set. */
    glass: {
      draw(scene0, camera, { rect, near, far }) {
        if (!lastP) return;
        target(mir, Math.max(8, Math.round(rect.w / PICTURE.mirrorPx)), Math.max(8, Math.round(rect.h / PICTURE.mirrorPx)));
        draw(mir, scene0, camera, { ...lastP, fogNear: near, fogFar: far, cars: null }, lastP.heading + 180, skyWidth(mir.w, mir.h, camera.fov) / sz[0]);
      },
      show() { if (mir.small) show(mir, 1); },
    },
    dispose() { bloom?.dispose(); for (const t of strips.values()) t?.dispose(); for (const T of [main, mir]) { T.rt?.dispose(); T.small?.dispose(); } sky?.dispose(); mat.dispose(); up.dispose(); geo.dispose(); if (renderer.debug) renderer.debug.onShaderError = before; },
  };
}
