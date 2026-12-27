/* =====================================================================
   THE GLOW ROUND BRIGHT LIGHTS (Jay, 26 December 2026: "Build the first three"; the second is bloom, "real glow around lamps, neon-style at night"). A camera, and an eye, spreads a little of every bright light over what is round it. So
   the finished picture's bright parts are taken out small, blurred at four sizes, and added back over it: lamps, lit windows, signs and beams all glow by how bright they came out, and nothing has to be told that it is a lamp.

   THE PHONE: the picture is copied once and everything after is done on pictures a quarter as wide and smaller (all four together are under a tenth of the screen's pixels); the last step adds one texture read to each pixel. By day
   nothing is bright against the sky and none of it runs.
   Two users, one sum: the smooth look (three/stage.js), which draws straight to the screen, so its picture is copied off it (`ofScreen`, `lay`); and Night Raster (nightraster/post.js), which has its small picture already and adds the
   glow before its colours are cut and dithered, so the glow is in the look's own big pixels. The dashcam keeps its own glare (dashpost.js), which is the same thing done its way.
   If a pass cannot be compiled on a device, `ok` turns false and the picture is left as it was. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { RASTER } from "../nightraster/palette.js";

/* WHAT MAY GLOW: what gives a light of its own, and never what only stands in one, however hard a low sun hits it: a sunlit wall that glowed had no windows, no stains and no edge left. Told by the alpha a pixel was drawn with
   (nightraster/palette.js RASTER, the marks): MATTE is a car's panels (fleet.js), a wall and whatever else is no lamp (kit.js, wear.js); the road, its lines, the land and what lies on it glow by GROUND's share, for a lamp's light on wet
   ground. MATTE is a hair under 1, so that both small-picture looks take it for a solid thing. */
export const MATTE = 254 / 255, GROUND = { from: (RASTER.spriteAlpha + RASTER.roadAlpha) / 2, to: (RASTER.leafAlpha + RASTER.tunnelAlpha) / 2, laid: RASTER.laidAlpha, share: 0.35 };
export const BLOOM = { sizes: 4, cut: 0.62, knee: 0.3, spread: 0.85, strength: { day: 0, dusk: 0.9, night: 1.15 } };   // sizes of blur; how bright (0 to 1, the screen's) a colour starts to glow, and over how much more it is all in; each wider blur's share of the last

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const HEAD = "uniform sampler2D tMap; uniform vec2 px; varying vec2 vUv;\n";
/* the bright part, a quarter (or half) the size: sixteen pixels to one through four reads, each weighted down the brighter it is, so that a lamp a pixel wide does not flash as it moves */
const pickOf = (tone, head, dull) => `${HEAD}uniform float cut, knee;\n${head}
vec3 take(vec2 o) { vec4 q = texture2D(tMap, vUv + o * px); vec3 c = ${tone("q.rgb")}; float m = max(c.r, max(c.g, c.b)), k = abs(q.a - ${MATTE.toFixed(5)}) < 0.003 ? 0.0 : (q.a > ${GROUND.from.toFixed(3)} && q.a < ${GROUND.to.toFixed(3)}) || abs(q.a - ${GROUND.laid.toFixed(4)}) < 0.004 ? ${GROUND.share.toFixed(2)} : 1.0; ${dull ? `if (q.a > ${dull[0].toFixed(3)} && q.a < ${dull[1].toFixed(3)}) k = 0.0; ` : ""}return c * pow(c / max(m, 0.01), vec3(1.5)) * smoothstep(cut, cut + knee, m) * k; }   // a colored light's glow is more its own color than its burnt-out middle
void main() {
  vec3 a = take(vec2(-1.0, -1.0)), b = take(vec2(1.0, -1.0)), c = take(vec2(-1.0, 1.0)), d = take(vec2(1.0, 1.0));
  vec4 w = 1.0 / (1.0 + vec4(dot(a, vec3(0.33)), dot(b, vec3(0.33)), dot(c, vec3(0.33)), dot(d, vec3(0.33))));
  gl_FragColor = vec4((a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.0)), 1.0);
}`;
/* half the size, blurred; and back up, blurred again (Bjorge's "dual filter", made for phones) */
const DOWN = `${HEAD}void main() { vec3 c = texture2D(tMap, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture2D(tMap, vUv + px * vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) * 2.0 - 1.0)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`;
const UP = `${HEAD}uniform float k; void main() {
  vec3 c = texture2D(tMap, vUv + px * vec2(-1.0, 0.0)).rgb + texture2D(tMap, vUv + px * vec2(1.0, 0.0)).rgb + texture2D(tMap, vUv + px * vec2(0.0, -1.0)).rgb + texture2D(tMap, vUv + px * vec2(0.0, 1.0)).rgb;
  for (int i = 0; i < 4; i++) c += 2.0 * texture2D(tMap, vUv + px * 0.5 * vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) * 2.0 - 1.0)).rgb;
  gl_FragColor = vec4(c / 12.0 * k, 1.0); }`;
/* over the screen: the glow, with half a step of noise so that a wide faint one has no rings in it */
const LAY = `${HEAD}uniform float k; void main() { vec3 c = texture2D(tMap, vUv).rgb * k; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); gl_FragColor = vec4(c + (n - 0.5) / 255.0 * step(0.002, max(c.r, max(c.g, c.b))), 0.0); }`;

/* `tone`: a GLSL expression (text -> text) turning what is read into the screen's colour, and `head` what it needs; the screen's own picture needs none. `first`: how many of the picture's pixels to one of the first small one's.
   `dull`: [from, to], alphas a look gives to what shines but must not glow, a painted white board in particular. */
export function newBloom(renderer, { tone = (c) => c, head = "", uniforms = {}, first = 4, dull = null } = {}) {
  const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true };
  const mat = (frag, u, more = {}) => new THREE.ShaderMaterial({ uniforms: { tMap: { value: null }, px: { value: new THREE.Vector2() }, ...u }, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const pick = mat(pickOf(tone, head, dull), { cut: { value: BLOOM.cut }, knee: { value: BLOOM.knee }, ...uniforms }), down = mat(DOWN, {}), up = mat(UP, { k: { value: BLOOM.spread } }, add), lay = mat(LAY, { k: { value: 1 } }, { ...add, blendDst: THREE.OneMinusSrcColorFactor });   // laid over as light on light: what is white already stays white
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pick), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), at = new THREE.Vector2();
  quad.frustumCulled = false; scene.add(quad);
  let shot = null, rts = [], key = "", ok = true;
  const watch = (f) => { const d = renderer.debug, was = d?.onShaderError ?? null; if (d) d.onShaderError = (gl, p, v, s) => { ok = false; console.error("Glow: a pass did not compile; drawing without it"); void [gl, p, v, s, was]; }; try { f(); } finally { if (d) d.onShaderError = was; } };
  const fit = (w, h) => {
    const k = `${w}x${h}`; if (k === key) return; key = k;
    for (const r of rts) r.dispose(); rts = [];
    for (let i = 0, a = Math.ceil(w / first), b = Math.ceil(h / first); i < BLOOM.sizes && Math.min(a, b) >= 4; i++, a = Math.ceil(a / 2), b = Math.ceil(b / 2)) rts.push(new THREE.WebGLRenderTarget(a, b, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }));
  };
  const draw = (m, tex, w, h, to) => { quad.material = m; m.uniforms.tMap.value = tex; m.uniforms.px.value.set(1 / w, 1 / h); renderer.setRenderTarget(to); renderer.render(scene, cam); };
  /* the glow of the picture `tex`, w by h: a texture, the first small one */
  const of = (tex, w, h) => {
    fit(w, h);
    const clear = renderer.autoClear, was = renderer.getRenderTarget(); renderer.autoClear = false;
    watch(() => {
      draw(pick, tex, w, h, rts[0]);
      for (let i = 1; i < rts.length; i++) draw(down, rts[i - 1].texture, rts[i - 1].width, rts[i - 1].height, rts[i]);
      for (let i = rts.length - 1; i > 0; i--) draw(up, rts[i].texture, rts[i].width, rts[i].height, rts[i - 1]);
    });
    renderer.setRenderTarget(was); renderer.autoClear = clear;
    return rts[0].texture;
  };
  return {
    get ok() { return ok; }, of, pick,
    /* The smooth look: the glow of what is on the screen now, `w` by `h` device px, laid over it, `k` strong. */
    overScreen(w, h, k) {
      if (!ok || k <= 0) return;
      if (!shot || shot.image.width !== w || shot.image.height !== h) { shot?.dispose(); shot = new THREE.FramebufferTexture(w, h); shot.minFilter = shot.magFilter = THREE.LinearFilter; }
      renderer.copyFramebufferToTexture(at, shot);
      const tex = of(shot, w, h); if (!ok) return;
      const clear = renderer.autoClear; renderer.autoClear = false;
      watch(() => { lay.uniforms.k.value = k; draw(lay, tex, rts[0].width, rts[0].height, null); });
      renderer.autoClear = clear;
    },
    dispose() { shot?.dispose(); for (const r of rts) r.dispose(); rts = []; key = ""; for (const m of [pick, down, up, lay]) m.dispose(); quad.geometry.dispose(); },
  };
}
