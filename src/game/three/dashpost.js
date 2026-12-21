/* =====================================================================
   THE DASHCAM'S PICTURE (game/dashcam.js): the 3D stage's scene drawn into a target DASH.scale of the screen's pixels, then one full-screen pass that blows it up, softly, and makes it look like a dashcam's video:
     1. the bulge: each pixel is drawn from dashcam.js `bend` of itself (the same sum), the red and the blue a little further out and in toward the corners (the fringe);
     2. the scene's colour turned into the screen's (nightraster/post.js TONE: ACES and sRGB, as the stage does it, because a render target gets neither);
     3. glare: eight taps round the pixel, each brighter than DASH.glareCut adds its excess, most at night;
     4. the grade: some colour taken out, the blacks lifted, a faint green cast;
     5. the corners darkened and the grain (new every frame) over it;
     6. the dashboard: below dashcam.js dashEdge, a dark band, lighter toward its top edge, grained too.
   UPRIGHT (dashcam.js dashBand): the picture is a band across the middle and the rest is black; every sum above is made in the band's own coordinates, and the target is the band's size.
   If the pass cannot be compiled on a device, `ok` turns false and the stage draws as before (the caller asks it).
   ===================================================================== */
import * as THREE from "three";
import { DASH } from "../dashcam.js";
import { TONE, VERT } from "../nightraster/post.js";

const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform vec2 res;
uniform float bandLo, bandHi, aspect, barrel, fringe, exposure, glare, glareCut, saturation, lift, vignette, grain, seed, dash, dashRise;
uniform vec3 tint;
varying vec2 vUv;
${TONE}
vec2 bend(vec2 uv, float k) {
  vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float rm2 = 0.25 * (aspect * aspect + 1.0);
  c *= (1.0 + k * dot(c, c)) / (1.0 + k * rm2);
  return vec2(0.5 + c.x / aspect, 0.5 + c.y);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void main() {
  if (vUv.y < bandLo || vUv.y > bandHi) { gl_FragColor = vec4(0.015, 0.015, 0.017, 1.0); return; }
  vec2 b = vec2(vUv.x, (vUv.y - bandLo) / (bandHi - bandLo));   // the band's own coordinates (the whole screen where there is no band)
  vec2 uv = bend(b, barrel);
  vec2 off = (uv - 0.5) * fringe * 2.0;
  vec3 src = vec3(texture2D(tColor, uv + off).r, texture2D(tColor, uv).g, texture2D(tColor, uv - off).b);
  vec3 col = toSRGB(aces(src));
  if (glare > 0.0) {
    vec3 g = vec3(0.0);
    vec2 r = vec2(0.012 / aspect, 0.012);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec3 s = texture2D(tColor, uv + r * vec2(cos(a), sin(a)) * (1.0 + mod(float(i), 2.0))).rgb;
      g += s * max(0.0, luma(s) - glareCut);
    }
    col += toSRGB(aces(g)) * glare * 0.5;
  }
  col = mix(vec3(luma(col)), col, saturation);
  col = (lift + col * (1.0 - lift)) * tint;
  vec2 q = vec2((b.x - 0.5) * aspect, b.y - 0.5);
  float rr = length(q) / sqrt(0.25 * (aspect * aspect + 1.0));
  col *= 1.0 - vignette * smoothstep(0.45, 1.05, rr);
  float n = hash(floor(b * res) + seed) - 0.5;
  float ex = 2.0 * b.x - 1.0;   // pow() of a negative number is undefined in GLSL: square it by hand
  float edge = dash + dashRise * (1.0 - ex * ex);
  float px = 1.5 / res.y;
  vec3 board = vec3(0.045, 0.047, 0.05) * (0.6 + 0.4 * smoothstep(0.0, edge, b.y)) + vec3(0.03) * smoothstep(edge - 6.0 * px, edge, b.y);
  col = mix(col, board, 1.0 - smoothstep(edge - px, edge + px, b.y));
  col += n * grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function newDashcam(renderer) {
  const U = {
    tColor: { value: null }, bandLo: { value: 0 }, bandHi: { value: 1 }, res: { value: new THREE.Vector2(1, 1) }, aspect: { value: 1 }, barrel: { value: DASH.barrel }, fringe: { value: DASH.fringe }, exposure: { value: 1 },
    glare: { value: DASH.glare.day }, glareCut: { value: DASH.glareCut }, saturation: { value: DASH.saturation }, lift: { value: DASH.lift }, vignette: { value: DASH.vignette },
    grain: { value: DASH.grain.day }, seed: { value: 0 }, dash: { value: DASH.dash }, dashRise: { value: DASH.dashRise }, tint: { value: new THREE.Vector3(...DASH.tint) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(quad);
  let rt = null, key = "", ok = true, frameN = 0;
  /* A device that cannot compile the pass says so here, once (three r160 calls it in place of logging) [instrument]. */
  const before = renderer.debug?.onShaderError ?? null;
  if (renderer.debug) renderer.debug.onShaderError = (gl, program, vs, fs) => { ok = false; if (before) before(gl, program, vs, fs); else console.error("Dashcam: the picture pass did not compile; drawing as before"); };

  const fit = (w, h) => {
    const pr = renderer.getPixelRatio?.() ?? 1, nw = Math.max(16, Math.round(w * pr * DASH.scale)), nh = Math.max(16, Math.round(h * pr * DASH.scale)), k = `${nw}x${nh}`;
    if (k === key) return;
    key = k;
    rt?.dispose();
    rt = new THREE.WebGLRenderTarget(nw, nh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: false });
    U.tColor.value = rt.texture;
  };

  return {
    get ok() { return ok; },
    /* One frame: `scene` through the perspective `camera` into the target, then the pass to the screen. `time` day, dusk or night sets the grain and the glare; `band` (dashcam.js dashBand) is the picture's
       { y, h } on a screen held upright, null where it fills the screen. The camera's aspect is the picture's (three/stage.js). */
    render(scene0, camera, { w, h, time = "day", band = null }) {
      const ph = band ? band.h : h;
      fit(w, ph);
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene0, camera);
      renderer.setRenderTarget(null);
      const pr = renderer.getPixelRatio?.() ?? 1, t = time === "night" || time === "dusk" ? time : "day";
      U.res.value.set(w * pr, ph * pr); U.aspect.value = w / ph;
      U.bandLo.value = band ? 1 - (band.y + band.h) / h : 0; U.bandHi.value = band ? 1 - band.y / h : 1;
      U.exposure.value = renderer.toneMappingExposure;
      U.grain.value = DASH.grain[t]; U.glare.value = DASH.glare[t];
      U.seed.value = (frameN++ % 64) * 17.0;
      renderer.render(scene, cam);
    },
    dispose() { rt?.dispose(); mat.dispose(); quad.geometry.dispose(); if (renderer.debug) renderer.debug.onShaderError = before; },
  };
}
