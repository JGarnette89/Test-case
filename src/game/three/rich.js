/* =====================================================================
   THE THIRD LOOK, MADE DEEP (Jay, 1 January 2027: "Can you redo the 'smooth 3d' option to be... not smooth? Add texture, depth and detail", and "Go ham, I can wait for something better"). What made it smooth: forty parts in a hundred
   of an upright screen were one blue, the sun stood straight overhead so nothing had a dark side, trees were a few painted facets, the land was a mown carpet, and a car was one colour from sill to roof.

   WHAT IS HERE: the switch every part of it asks, its light at each hour, the pictures it paints for itself on the graphics chip, and the sums the materials share. The parts: the sky (sky.js), the leaves (leaves.js), the grass and weeds
   (meadow.js), the shade in and under a car (carshade.js).
   ONLY THIS LOOK: `RICH.uRich` is 1 while the stage draws it and 0 for Night Raster, the 16-bit look, the dashcam and the camera overhead, whose pictures are what they were; each thing that is its own mesh is hidden for them.
   NO PICTURE FILES: every texture is a sum, done once on the graphics chip (`bake`), so it costs a phone a few thousandths of a second at the start and nothing to download.
   Drawing only; nothing here is read by the sim. Every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import * as THREE from "three";

/* `uSun`: the way to the sun or the moon, the world's; `uSunC`: how strong its light is beside the day's; `uT`: the run's clock, s; `uCloud`: how dark a cloud's shadow is now */
export const RICH = {
  uRich: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uCloud: { value: 0 }, tAsph: { value: null }, tLand: { value: null }, tGrit: { value: null }, tSky: { value: null }, uSkyA: { value: new THREE.Color() }, uSkyB: { value: new THREE.Color() }, uSkyOver: { value: 0 },
};

/* ITS LIGHT. Lower than the old sun, so that everything has a lit side, a dark one and a shadow on the ground; the sky's own light bluer and less of it, so the dark side is dark. */
const at = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
export const DEEP = {
  day: { hemiSky: 0xcfdef8, hemiGround: 0x6b6450, hemi: 1.75, sun: 0xffe8c6, sunI: 7.4, at: at(-0.62, 0.74, -0.42), exposure: 0.92, cloud: 0.55 },
  dusk: { hemiSky: 0x93a0cf, hemiGround: 0x4a3a38, hemi: 1.7, sun: 0xffa562, sunI: 6.2, at: at(-0.75, 0.3, -0.5), exposure: 1.0, cloud: 0.25 },
  night: { hemiSky: 0x666f86, hemiGround: 0x201e20, hemi: 0.95, sun: 0xc2cde2, sunI: 1.5, at: at(-0.55, 0.62, -0.42), exposure: 1.05, cloud: 0 },
};

/* ---- pictures painted on the graphics chip ---- */
const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
/* `frag`: GLSL with a main() that writes gl_FragColor from vUv; answers a texture w by h that repeats, with smaller copies of itself for far off; null where the chip would not have it. */
export function bake(renderer, w, h, frag, { wrapT = THREE.RepeatWrapping, mips = true, sharp = 8, uniforms = {}, parts = 8 } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT });
  rt.texture.anisotropy = Math.min(sharp, renderer.capabilities?.getMaxAnisotropy?.() ?? 1);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; sc.add(quad);
  const was = renderer.getRenderTarget(), dbg = renderer.debug, err = dbg?.onShaderError; let ok = true;
  if (dbg) dbg.onShaderError = (gl, p, v, f) => { ok = false; console.error("Deep look: a picture was not painted", gl.getProgramInfoLog?.(p), gl.getShaderInfoLog?.(f)); };
  /* in strips, each handed to the chip by itself: a phone gives up on one piece of work that takes it seconds, and the clouds are a long one */
  const step = Math.ceil(h / parts), many = rt.texture.generateMipmaps, gl = renderer.getContext?.(); rt.scissorTest = true;
  for (let y = 0; y < h && ok; y += step) { rt.scissor.set(0, y, w, Math.min(step, h - y)); rt.texture.generateMipmaps = many && (y === 0 || y + step >= h); renderer.setRenderTarget(rt); renderer.render(sc, cam); gl?.flush?.(); }
  rt.texture.generateMipmaps = many; rt.scissorTest = false; renderer.setRenderTarget(was);
  if (dbg) dbg.onShaderError = err ?? null;
  quad.geometry.dispose(); mat.dispose();
  if (!ok) { rt.dispose(); return null; }
  rt.texture.userData = { rt }; return rt.texture;
}
/* noise that meets at its edges: `n` cells a side */
export const NOISE = /* glsl */ `
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float n) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(mod(i, n)), h1(mod(i + vec2(1.0, 0.0), n)), f.x), mix(h1(mod(i + vec2(0.0, 1.0), n)), h1(mod(i + 1.0, n)), f.x), f.y); }
float fbm(vec2 u, float n) { float s = 0.0, k = 0.5; for (int i = 0; i < 5; i++) { s += k * vn(u * n + float(i) * 7.0, n); n *= 2.0; k *= 0.5; } return s / 0.97; }
/* stones: x how near the edge of one (0 on the line between two), y its own number, z how far from its middle */
vec3 stones(vec2 u, float n, float loose) { vec2 p = u * n, i = floor(p), f = p - i; float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), c = mod(i + g, n), o = 0.5 + (h2(c) - 0.5) * loose; vec2 r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h1(c + 17.0); } else if (d < b) b = d; } return vec3(sqrt(b) - sqrt(a), id, sqrt(a)); }
`;

/* A surface from above: r, g the way it leans (half is level), b how light, a how high. `H` and `T` are GLSL: float H(vec2 u) its height and float T(vec2 u) its lightness, both 0 to 1, at u in the picture; `deep` how hard the lean is drawn. */
const surface = (px, deep, body) => `varying vec2 vUv;\n${NOISE}\n${body}\nvoid main() { float e = ${(1 / px).toFixed(6)}, h = H(vUv); vec2 n = vec2(h - H(vUv + vec2(e, 0.0)), h - H(vUv + vec2(0.0, e))) * ${deep.toFixed(1)}; n /= sqrt(1.0 + dot(n, n)); gl_FragColor = vec4(n * 0.5 + 0.5, T(vUv), h); }`;
/* ASPHALT: stones of three sizes, half sunk in black binder, some gone and their sockets left */
export const TILE = { asph: 2.2, land: 3.4, grit: 1.7 };   // m a picture covers
export const ASPH = surface(1024, 9, `
float H(vec2 u) { vec3 a = stones(u + 0.004 * (vn(u * 40.0, 40.0) - 0.5), 74.0, 0.95), b = stones(u + 0.37, 150.0, 0.95); float big = smoothstep(0.02, 0.30, a.x) * (0.45 + 0.55 * a.y) * step(0.24, a.y), small = smoothstep(0.02, 0.34, b.x) * (0.3 + 0.5 * b.y); return clamp(0.10 + 0.62 * max(big, small * 0.72) + 0.16 * vn(u * 256.0, 256.0) + 0.20 * (fbm(u, 6.0) - 0.5), 0.0, 1.0); }
float T(vec2 u) { vec3 a = stones(u + 0.004 * (vn(u * 40.0, 40.0) - 0.5), 74.0, 0.95), b = stones(u + 0.37, 150.0, 0.95); float on = smoothstep(0.04, 0.22, a.x) * step(0.24, a.y), pale = smoothstep(0.80, 0.97, fract(a.y * 7.3)), t = 0.33 + 0.10 * (fbm(u, 7.0) - 0.5) * 2.0; t = mix(t, 0.34 + 0.34 * fract(a.y * 13.7) + 0.34 * pale, on * 0.85); return clamp(t + (1.0 - on) * smoothstep(0.04, 0.3, b.x) * (fract(b.y * 9.1) - 0.4) * 0.34 + 0.10 * (h1(floor(u * 1024.0)) - 0.5), 0.0, 1.0); }`);
/* GRASS FROM ABOVE: blades lying over each other every way, thatch and soil between */
export const LAND = surface(1024, 7, `
vec2 blades(vec2 u, float n, float s) { vec2 p = u * n, i = floor(p); float top = 0.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i + vec2(float(x), float(y)), k = mod(c, n), r = h2(k + s), q = p - c - r; float a = 6.283 * h1(k + s + 3.0), l = 0.75 + 0.55 * r.x; vec2 d = vec2(cos(a), sin(a)); float t = clamp(dot(q, d) / l, 0.0, 1.0); q -= d * t * l + vec2(-d.y, d.x) * (r.y - 0.5) * 0.5 * t * t; float w = 0.15 * (1.0 - t * 0.85), h = smoothstep(w, w * 0.2, length(q)) * (0.35 + 0.65 * h1(k + s + 9.0)) * (0.55 + 0.45 * t); if (h > top) { top = h; id = h1(k + s + 21.0); } } return vec2(top, id); }
vec2 grown(vec2 u) { vec2 a = blades(u, 46.0, 0.0), b = blades(u + 0.31, 62.0, 50.0), c = blades(u + 0.67, 84.0, 90.0); a = a.x > b.x ? a : b; return a.x > c.x * 0.8 ? a : vec2(c.x * 0.8, c.y); }
float H(vec2 u) { return clamp(grown(u).x * 0.75 + 0.35 * fbm(u, 5.0) - 0.05, 0.0, 1.0); }
float T(vec2 u) { vec2 a = grown(u); return clamp(mix(0.10 + 0.14 * vn(u * 220.0, 220.0), 0.28 + 0.52 * a.y, smoothstep(0.05, 0.35, a.x)) * (0.72 + 0.56 * fbm(u + 0.5, 4.0)) + 0.10 * a.x, 0.0, 1.0); }`);
/* LOOSE STONES of a shoulder, big ones on small ones, dust between */
export const GRIT = surface(512, 5, `
vec3 pile(vec2 u) { vec3 a = stones(u, 22.0, 1.0), b = stones(u + 0.21, 46.0, 1.0), c = stones(u + 0.63, 96.0, 1.0); float A = smoothstep(0.03, 0.55, a.x) * step(0.52, a.y), B = smoothstep(0.03, 0.55, b.x) * step(0.25, b.y) * 0.62, C = smoothstep(0.03, 0.6, c.x) * 0.36; return A > B && A > C ? vec3(A, a.y, 1.0) : B > C ? vec3(B, b.y, 0.6) : vec3(C, c.y, 0.3); }
float H(vec2 u) { return clamp(pile(u).x * 0.85 + 0.12 * vn(u * 128.0, 128.0), 0.0, 1.0); }
float T(vec2 u) { vec3 p = pile(u); return clamp(0.20 + 0.55 * fract(p.y * 17.3) * smoothstep(0.0, 0.18, p.x) + 0.16 * p.x + 0.08 * (vn(u * 256.0, 256.0) - 0.5), 0.0, 1.0); }`);
/* Painted the first time the look is drawn. */
/* Once for each renderer: a run has its own, and what another one painted went with it. */
let paintedBy = null;
export function paintAll(renderer) {
  if (paintedBy === renderer) return; paintedBy = renderer;
  RICH.tAsph.value = bake(renderer, 1024, 1024, ASPH); RICH.tLand.value = bake(renderer, 1024, 1024, LAND); RICH.tGrit.value = bake(renderer, 512, 512, GRIT);
}

/* ---- what the materials share; it stands after wear.js's own sums, whose sheet it reads ---- */
export const RICH_GLSL = /* glsl */ `
uniform float uRich, uT, uCloud; uniform vec3 uSun; uniform sampler2D tAsph, tLand, tGrit;
/* a level surface's lean, from a picture's r and g, turned into the eye's own space */
vec3 leaned(vec3 n, vec2 rg, float k) { vec2 q = (rg - 0.5) * 2.0 * k; return normalize(n + (viewMatrix * vec4(q.x, 0.0, q.y, 0.0)).xyz); }
/* the shadow of a cloud going over, at a spot of the land */
float cloudOn(vec2 p) { float a = textureLod(tWear, vec3(p / 1150.0 + uT * vec2(0.0052, 0.0021), 0.0), 2.0).b * 0.68 + textureLod(tWear, vec3(p.yx / 410.0 - uT * 0.006, 0.0), 2.0).b * 0.32; return 1.0 - uCloud * smoothstep(0.50, 0.60, a); }
`;
/* put after three's own lights: the sun under the clouds; `p` a GLSL vec2, the spot */
export const clouded = (f, p) => f.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\nif (uRich > 0.5 && uCloud > 0.0) { float cs = cloudOn(${p}); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }`);
