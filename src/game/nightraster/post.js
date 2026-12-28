/* =====================================================================
   NIGHT RASTER's PICTURE: the 3D stage's scene rendered into a small target (dither.js internalSize, about 240 px on the short side), then one full-screen pass that blows it up with hard pixels and
   does the rest of the look in the order the SNES would have:
     1. the sky: where nothing was drawn (the depth is the far plane) and above the horizon, the backdrop strip (backdrop.js), fixed to the horizon and slid sideways by the car's heading;
     2. the scene's colour turned into the screen's (ACES, as the stage's renderer does, then sRGB), written here because a render target gets neither;
     3. the haze: the distance from the depth, in RASTER.hazeSteps hard steps with the Bayer dither between them, towards NR.haze (the low camera's own near and far, lowcam.js); a lamp cuts
        through it (dither.js throughHaze), so far cars' lights stay readable;
     4. the edges (none on a lamp or a far car's stand-in, far.js, which writes its own alpha; the edge round a stand-in is drawn on what is behind it): a pixel that stands in front of what is behind it (its depth well nearer than its neighbours' average; dither.js edgeOf) takes the time's outline colour, so a car is drawn round
        against the road and the car behind it, and a bunch of traffic ahead reads as separate cars; the haze takes away at most RASTER.edgeHaze of it;
     5. the glow round the bright lights (three/bloom.js) laid over it, by dusk and night;
     6. every channel cut to RASTER.levels levels with the same dither.
   Day, dusk and night (palette.js TIMES) change the backdrop, the haze's colour and the outline's.
   dither.js holds the same sums in JS for the check. If the pass cannot be compiled on a device, `ok` turns false and the stage draws as before (the caller asks it).
   ===================================================================== */
import * as THREE from "three";
import { RASTER, timeLook } from "./palette.js";
import { internalSize, skyWidth } from "./dither.js";
import { paintBackdrop } from "./backdrop.js";
import { paintHorizon } from "../three/horizon.js";
import { newBloom } from "../three/bloom.js";

/* THE SCREEN'S COLOUR from the scene's (a render target gets neither the stage's tone mapping nor its sRGB step): ACES as three's ACESFilmicToneMapping does it, then sRGB. Needs a uniform `exposure`.
   Shared with the dashcam's pass (three/dashpost.js): one implementation. */
export const TONE = /* glsl */ `
vec3 rrtOdt(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= exposure / 0.6;
  return clamp(OUT * rrtOdt(IN * c), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, step(vec3(0.0031308), c)); }
`;

/* How the level horizon lies across the picture of a camera that leans (game/bank.js): px up for each px to the right; 0 for one that is level. */
export const leanOf = (camera) => { const e = camera.matrixWorld.elements; return -e[1] / e[5]; };

export const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform highp sampler2D tDepth;   // highp: a sampler is lowp unless it says so, and a phone then hands the depth over in steps so coarse that the edges below found one every few rows of any level ground, a black line across it (Jay, 24 December: "lots of black horizontal lines", on snow)
uniform sampler2D tSky;
uniform vec2 res;
uniform float cNear, cFar, fogNear, fogFar, horizon, lean, skyH, skyW, skyU0, levels, steps, exposure, lightCut, lightFrom, lightTo, edgeK, edgeHaze, edgeMix, lampCut, spriteCut, spriteHaze, leafCut, tunnelCut, tunnelGate, carNear, carFar, airy, skirt;
uniform vec3 hazeCol, edgeCol;
uniform sampler2D tFarA, tFarB;   // the horizon of the place and of the next one (three/horizon.js), each sunk by its share
uniform float farA, farB;
uniform sampler2D tGlow;
uniform float glowK;
varying vec2 vUv;

float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
${TONE}
float viewDist(float d) { return (cNear * cFar) / (cFar - (cFar - cNear) * d); }

void main() {
  vec2 p = floor(vUv * res);
  vec2 uv = (p + 0.5) / res;
  float t = bayer4(p) + 1.0 / 32.0;
  float d = texture2D(tDepth, uv).x;
  vec3 col;
  if (d >= 0.99999) {
    float v = ((uv.y - horizon) * res.y - floor(lean * (p.x - res.x * 0.5) + 0.5)) / skyH;   // on a banked bend the horizon leans, a whole pixel at a time
    if (v < 0.0 && skirt < 0.5) col = hazeCol;
    else {
      v = max(v, 0.0);   // behind the far land (three/farland.js) the strip's foot goes on down
      float su = fract(skyU0 + (p.x - res.x * 0.5) / skyW);
      col = texture2D(tSky, vec2(su, min(v, 0.995))).rgb;
      if (farA > 0.01 && v < farA) { vec4 q = texture2D(tFarA, vec2(su, v / farA)); if (q.a > 0.5) col = mix(q.rgb, hazeCol, airy); }
      if (farB > 0.01 && v < farB) { vec4 q = texture2D(tFarB, vec2(su, v / farB)); if (q.a > 0.5) col = mix(q.rgb, hazeCol, airy); }
    }
  } else {
    vec4 src = texture2D(tColor, uv);
    bool lamp = src.a < lampCut;   // a lamp or reflector dot (dress.js, far.js write RASTER.markAlpha)
    bool sprite = !lamp && src.a < spriteCut;   // a far car's stand-in (far.js writes RASTER.spriteAlpha)
    col = toSRGB(aces(src.rgb));
    bool bored = src.a >= leafCut && src.a < tunnelCut;
    vec2 hz = sprite && carFar > 0.0 ? vec2(carNear, carFar) : vec2(fogNear, fogFar);   // a far car in the traffic's own haze, which is shorter than the land's
    float f = clamp(((bored ? min(viewDist(d), tunnelGate) : viewDist(d)) - hz.x) / (hz.y - hz.x), 0.0, 1.0);
    f = clamp(floor(f * steps + t) / steps, 0.0, 1.0);
    f *= 1.0 - lightCut * (lamp ? 1.0 : smoothstep(lightFrom, lightTo, max(col.r, max(col.g, col.b))));
    if (sprite) f *= 1.0 - spriteHaze;
    col = mix(col, hazeCol, f);
    vec2 px1 = 1.0 / res;
    vec4 near4 = vec4(texture2D(tDepth, uv - vec2(px1.x, 0.0)).x, texture2D(tDepth, uv + vec2(px1.x, 0.0)).x, texture2D(tDepth, uv - vec2(0.0, px1.y)).x, texture2D(tDepth, uv + vec2(0.0, px1.y)).x);
    float dn = dot(near4, vec4(0.25)), top4 = max(max(near4.x, near4.y), max(near4.z, near4.w));
    bool leaf = !lamp && !sprite && src.a < leafCut;   // a tree (three/woods.js) or the ground (three/kit.js) writes RASTER.leafAlpha: outlined against the sky and nothing else, or every leaf and verge is drawn round, in dots that crawl as the car moves
    if (!lamp && !sprite && (leaf ? top4 >= 0.99999 : dn - d > edgeK * (1.0 - d))) col = mix(col, edgeCol, edgeMix * (1.0 - edgeHaze * f));
  }
  if (glowK > 0.0) col = 1.0 - (1.0 - col) * (1.0 - min(vec3(1.0), texture2D(tGlow, uv).rgb * glowK));
  col = clamp(floor(col * (levels - 1.0) + t) / (levels - 1.0), 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;

/* A palette colour as the screen's own numbers (the pass mixes in the screen's colours, after its own sRGB step), with no conversion. */
const raw = (h) => new THREE.Color().setRGB(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), THREE.LinearSRGBColorSpace);

export function newRaster(renderer) {
  const U = {
    tColor: { value: null }, tDepth: { value: null }, tSky: { value: null }, res: { value: new THREE.Vector2(1, 1) },
    cNear: { value: 0.5 }, cFar: { value: 1000 }, fogNear: { value: 100 }, fogFar: { value: 300 }, horizon: { value: 0.57 }, lean: { value: 0 },
    skyH: { value: 50 }, skyW: { value: 200 }, skyU0: { value: 0 }, levels: { value: RASTER.levels }, steps: { value: RASTER.hazeSteps }, exposure: { value: 1 },
    lightCut: { value: RASTER.lightCut }, lightFrom: { value: RASTER.lightFrom }, lightTo: { value: RASTER.lightTo },
    hazeCol: { value: raw(timeLook("night").haze) }, edgeCol: { value: raw(timeLook("night").outline) }, tFarA: { value: null }, tFarB: { value: null }, farA: { value: 0 }, farB: { value: 0 }, edgeMix: { value: timeLook("night").outlineMix },
    edgeK: { value: RASTER.edgeK }, edgeHaze: { value: RASTER.edgeHaze }, lampCut: { value: (RASTER.markAlpha + RASTER.spriteAlpha) / 2 }, spriteCut: { value: (RASTER.spriteAlpha + RASTER.leafAlpha) / 2 }, leafCut: { value: (RASTER.leafAlpha + RASTER.tunnelAlpha) / 2 }, tunnelCut: { value: (RASTER.tunnelAlpha + 1) / 2 }, tunnelGate: { value: 1e6 }, spriteHaze: { value: RASTER.spriteHaze }, carNear: { value: 0 }, carFar: { value: 0 }, airy: { value: 0 }, skirt: { value: 0 }, tGlow: { value: null }, glowK: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(quad);
  /* THE PASS AT ITS OWN SIZE (phone speed): the pass answers one colour for each pixel of the small picture, so it is drawn into a target of that size (`small`) and then blown up by a shader that only looks each
     pixel up; before, the whole sum ran for every pixel of the phone's screen, many times over for the same answer. The same `p` as the pass's own, so the blocks fall where they did. */
  const upU = { tSmall: { value: null }, res: U.res }, up = new THREE.ShaderMaterial({ uniforms: upU, vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: "uniform sampler2D tSmall; uniform vec2 res; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tSmall, (floor(vUv * res) + 0.5) / res).rgb, 1.0); }" });
  const upQuad = new THREE.Mesh(quad.geometry, up), upScene = new THREE.Scene();
  upQuad.frustumCulled = false; upScene.add(upQuad);
  let bloom = null;   // the glow's passes, made the first time a frame asks for it
  let rt = null, small = null, sky = null, key = "", ok = true, strips = new Map(), skySize = [0, 0], town = true;
  /* A place's strip in the look's own skyline colours, painted the first time it is met */
  const stripOf = (kind, time) => {
    let t = strips.get(kind); if (t) return t;
    const [W, H] = skySize, L = timeLook(time), c = Object.assign(document.createElement("canvas"), { width: W, height: H });
    paintHorizon(c.getContext("2d"), W, H, kind, { far: L.skylineFar, near: L.skyline, window: L.window, red: L.towerLight }, 7, 1);
    t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; strips.set(kind, t); return t;
  };
  const ahead = new THREE.Vector3(), dir = new THREE.Vector3();
  /* A device that cannot compile the pass says so here, once (three r160 calls it in place of logging) [instrument]. */
  const before = renderer.debug?.onShaderError ?? null;
  if (renderer.debug) renderer.debug.onShaderError = (gl, program, vs, fs) => { ok = false; if (before) before(gl, program, vs, fs); else console.error("Night Raster: the picture pass did not compile; drawing as before"); };

  const fit = (w, h, fov, time, places) => {
    const { nw, nh } = internalSize(w, h, renderer.getPixelRatio?.() ?? 1), sw = skyWidth(nw, nh, fov), sh = Math.max(8, Math.round(nh * RASTER.skyShare)), k = `${nw}x${nh}x${sw}x${sh}x${time}x${places ? 1 : 0}`;
    if (k === key) return;
    key = k; for (const t of strips.values()) t.dispose(); strips = new Map(); skySize = [sw, sh]; town = !places;
    rt?.dispose(); small?.dispose(); sky?.dispose();
    const depthTexture = new THREE.DepthTexture(nw, nh);
    rt = new THREE.WebGLRenderTarget(nw, nh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, depthTexture, generateMipmaps: false });
    small = new THREE.WebGLRenderTarget(nw, nh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    upU.tSmall.value = small.texture;
    sky = null;
    if (typeof document !== "undefined") {
      const c = Object.assign(document.createElement("canvas"), { width: sw, height: sh });
      paintBackdrop(c.getContext("2d"), sw, sh, 7, time, { town });
      sky = new THREE.CanvasTexture(c);
      sky.magFilter = sky.minFilter = THREE.NearestFilter; sky.generateMipmaps = false;
      sky.wrapS = THREE.RepeatWrapping; sky.wrapT = THREE.ClampToEdgeWrapping;
    }
    U.tColor.value = rt.texture; U.tDepth.value = depthTexture; U.tSky.value = sky;
    U.res.value.set(nw, nh); U.skyW.value = sw; U.skyH.value = sh;
    const L = timeLook(time);
    U.hazeCol.value.copy(raw(L.haze)); U.edgeCol.value.copy(raw(L.outline)); U.edgeMix.value = L.outlineMix;
  };

  return {
    get ok() { return ok; },
    /* One frame: `scene` through the perspective `camera` into the small target, then the pass to the screen. `heading` in degrees, the sim's (the backdrop slides with it); `fogNear`, `fogFar` the haze's depths; `time` day, dusk or night. */
    render(scene0, camera, { w, h, heading, fogNear, fogFar, time = "night", points = null, place = null, cars = null, airy = 0, glow = 0 }) {   // `place`: where the run is between two places (game/places.js placeAt), on a lap that has them
      fit(w, h, camera.fov, time, place);
      if (place && typeof document !== "undefined") { const one = place.a === place.b; U.tFarA.value = stripOf(place.a, time); U.tFarB.value = stripOf(place.b, time); U.farA.value = (one ? 1 : 1 - place.f) * (place.upA ?? 1); U.farB.value = one ? 0 : place.f * (place.upB ?? 1); } else U.farA.value = U.farB.value = 0;
      /* three multiplies a point's size by the screen's pixel ratio even into a target, so a point meant as `rasterPx` px of the small picture is divided back here [instrument: WebGLMaterials refreshUniformsPoints, r160] */
      const pr = renderer.getPixelRatio?.() ?? 1;
      const sizeOf = (o) => {
        if (!o.isPoints) return;
        const px = o.material?.userData?.rasterPx;
        if (px) o.material.size = px / pr;
        if (o.material?.userData?.rasterResY) o.material.uniforms.resY.value = U.res.value.y;   // far.js: its stand-ins are sized in px of the small picture
      };
      if (points) points.forEach(sizeOf); else scene0.traverseVisible(sizeOf);   // `points`: the stage's own list, in place of a walk of the whole scene every frame
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene0, camera);
      renderer.setRenderTarget(null);
      /* The horizon: where a point far ahead, level with the camera, lands on the screen */
      camera.getWorldDirection(dir); dir.y = 0;
      if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0);
      ahead.copy(camera.position).addScaledVector(dir.normalize(), camera.far * 0.9).project(camera);
      U.horizon.value = Math.min(1.2, Math.max(-0.2, (ahead.y + 1) / 2)); U.lean.value = leanOf(camera);
      U.cNear.value = camera.near; U.cFar.value = camera.far;
      U.tunnelGate.value = place?.gate ?? 1e6;
      U.fogNear.value = fogNear; U.fogFar.value = fogFar; U.carNear.value = cars?.[0] ?? 0; U.carFar.value = cars?.[1] ?? 0; U.airy.value = cars ? airy : 0; U.skirt.value = cars ? 1 : 0;
      U.skyU0.value = ((((heading * Math.PI) / 180) / (2 * Math.PI)) * RASTER.skyRepeat) % 1;
      U.exposure.value = renderer.toneMappingExposure;
      U.glowK.value = 0;
      if (glow > 0) { bloom ??= newBloom(renderer, { first: 2, tone: (c) => `toSRGB(aces(${c}))`, head: `uniform float exposure;\n${TONE}`, uniforms: { exposure: U.exposure } }); const tex = bloom.of(rt.texture, U.res.value.x, U.res.value.y); if (bloom.ok) { U.tGlow.value = tex; U.glowK.value = glow; } }
      renderer.setRenderTarget(small);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.render(upScene, cam);
    },
    dispose() { bloom?.dispose(); for (const t of strips.values()) t.dispose(); rt?.dispose(); small?.dispose(); sky?.dispose(); mat.dispose(); up.dispose(); quad.geometry.dispose(); if (renderer.debug) renderer.debug.onShaderError = before; },
  };
}
