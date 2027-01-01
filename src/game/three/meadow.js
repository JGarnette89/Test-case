/* =====================================================================
   GRASS AND WEEDS for the deep look (rich.js): the land beside a road was a mown carpet to the foot of every tree. Here are tufts of it standing up: short grass, tall grass gone to seed, goldenrod, dry stalks, thick in one place and thin in
   the next, out to where they are a pixel or two, each bending a little in the wind.

   A tuft is three crossed cards of the sprays' picture (leaves.js). The land is taken in squares of CELL m; a square's tufts are worked out from its own number the first time it comes near, so they stand where they stood when the road comes
   by again, and only the squares the eye can see are handed over, a few times a second. None stands on pavement, on a ramp or its edge, in a field of corn, or in town.
   Drawing only: nothing in the sim knows of them, and none is tall enough to hide a car. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { RICH } from "./rich.js";
import { WEAR, WEAR_GLSL } from "./wear.js";
import { LEAF, ALPHA, T, TILES } from "./leaves.js";
import { LEFT, OTHER } from "./site.js";

export const CELL = 5, REACH = 74, SIDE = 30, MOST = 3200;   // m a side; m ahead of the eye, and to either side of the way it looks, they are drawn to; the most of them
const TALL = { [T.grass]: [0.24, 0.62], [T.seed]: [0.45, 0.95], [T.bloom]: [0.45, 0.85], [T.dry]: [0.40, 0.85] };
/* each season's green and its dead color, linear shares; and how much of each kind grows */
const SEASON = { spring: { leaf: 0x7f9f3c, dead: 0xb9a870, petal: 0xfff2c0, mix: [0.66, 0.10, 0.20] }, summer: { leaf: 0x5f7d2c, dead: 0xa8935a, petal: 0xe8b020, mix: [0.62, 0.18, 0.10] }, fall: { leaf: 0x8a7a38, dead: 0xbf9350, petal: 0xc98a3a, mix: [0.34, 0.22, 0.06] }, winter: { leaf: 0xa08a60, dead: 0xb09468, petal: 0x8a6a48, mix: [0, 0.10, 0] } };
const hash = (a, b, c) => { let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const soft = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), h = (p, q) => hash(p, q, 7); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };

/* The tufts of a square: [x, y, z, height, turn, tile, tint, dark], flat; `W` the world (world.js), `bank` game/bank.js's or null. */
export function tuftsIn(W, ci, cj, bank = null) {
  const S = W.places.site, out = [], stand = W.standAt;
  for (let k = 0; k < 17; k++) {
    const x = (ci + hash(ci, cj, k * 5 + 1)) * CELL, y = (cj + hash(ci, cj, k * 5 + 2)) * CELL, p = S.unroll(x, y); if (Math.abs(p.off) > 120) continue;
    const right = p.off > 0, d = right ? p.off - S.edge(p.u) : -p.off - LEFT, city = S.share("city", p.u), metro = S.share("metro", p.u), wood = S.share("forest", p.u), farm = S.share("country", p.u), back = S.share("rural", p.u);
    if (d < 0.5 || city > 0.35 || S.bore(p.u).m > -6) continue;
    if (!right && S.beside(p.u) > 0.03) { const out0 = S.otherOut(p.u) - LEFT; if (d > OTHER.wall - 0.4 && d < out0 + 1.2) continue; }
    const past = !right && S.beside(p.u) > 0.03 ? -p.off - S.otherOut(p.u) : d; if (farm > 0.5 && past > 10.4) continue; if (back > 0.5 && past > 4.6) continue; if (metro > 0.5 && past > 2.6 && hash(ci, cj, k + 190) < 0.7) continue;
    if (S.ramp(x, y) < 0.7) continue;
    const clump = soft(x / 7.3, y / 7.3) * 0.6 + soft(x / 2.1 + 40, y / 2.1) * 0.4, edge = Math.min(1, (past - 0.4) / 1.6), want = (0.20 + 1.25 * clump - 0.28) * (0.30 + 0.70 * edge) * (1 - 0.5 * metro) * (wood > 0.5 ? 1.15 : 1);
    if (hash(ci, cj, k * 5 + 3) > want) continue;
    const q = hash(ci, cj, k * 5 + 4), z = stand(x, y, false) + (bank ? bank.lift(x, y) : 0);
    out.push(x, y, z, hash(ci, cj, k * 5 + 5), q * 6.283, hash(ci, cj, k + 300), soft(x / 23, y / 23) * 0.7 + 0.3 * hash(ci, cj, k + 400), wood);
  }
  return out;
}

export function newMeadow(scene, world) {
  const g = new THREE.InstancedBufferGeometry(), P = [], U = [], I = []; for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = P.length / 3; P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage), how = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("aAt", at); g.setAttribute("aHow", how); g.instanceCount = 0;
  const own = { uLeaf: { value: new THREE.Color() }, uDead: { value: new THREE.Color() }, uPetal: { value: new THREE.Color() } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WEAR, RICH, LEAF, own);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aAt, aHow; uniform float uT; varying vec2 vUvL; varying vec3 vSpot; varying vec4 vHow; varying float vUp;")   // aAt: where, and how tall; aHow: turn, tile, tint, how deep in a wood
      .replace("#include <begin_vertex>", `float far = distance(cameraPosition.xz, aAt.xz), grown = 1.0 - smoothstep(${(REACH * 0.66).toFixed(1)}, ${REACH.toFixed(1)}, far), c0 = cos(aHow.x), s0 = sin(aHow.x);
vec3 transformed = vec3(position.x * c0 - position.z * s0, position.y, position.x * s0 + position.z * c0) * vec3(aAt.w * 1.5, aAt.w * grown, aAt.w * 1.5); float gust = sin(uT * 1.7 + aAt.x * 0.21 + aAt.z * 0.17) * 0.6 + sin(uT * 3.9 + aAt.x * 0.9) * 0.25;
transformed.xz += vec2(0.16, 0.09) * (gust + 0.5) * aAt.w * position.y * position.y; transformed += aAt.xyz; transformed.y -= 0.03; vSpot = transformed; vUvL = (vec2(mod(aHow.y, ${TILES[0]}.0), floor(aHow.y / ${TILES[0]}.0)) + vec2(0.02 + uv.x * 0.96, 0.02 + uv.y * 0.96)) / vec2(${TILES[0]}.0, ${TILES[1]}.0); vHow = aHow; vUp = position.y;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vUvL; varying vec3 vSpot; varying vec4 vHow; varying float vUp; uniform sampler2D tSpray; uniform vec3 uLeaf, uDead, uPetal; float lAl;\n${WEAR_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ vec4 s = texture2D(tSpray, vUvL); ${ALPHA("2048.0, 1024.0")} lAl = clamp((al - 0.40) / max(fwidth(al), 0.08) + 0.5, 0.0, 1.0); if (lAl < 0.28) discard;
  float dry = smoothstep(0.34, 0.74, vHow.z); vec3 c = mix(uLeaf * mix(vec3(0.72, 0.95, 0.8), vec3(1.15, 1.05, 0.9), vHow.z), uDead, dry * 0.34); c = mix(c, abs(vHow.y - ${T.bloom}.0) < 0.5 ? uPetal * 1.05 : uDead, s.g); diffuseColor.rgb = c * (0.12 + 1.02 * s.r) * mix(0.26, 1.02, smoothstep(0.0, 0.7, vUp)) * (1.0 - 0.35 * vHow.w); }`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 2.0) * vUp; reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * through * 0.12; }
#endif
if (uCloud > 0.0) { float cs = cloudOn(vSpot.xz); reflectedLight.directDiffuse *= cs; }`)
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a = lAl;");
  };
  m.customProgramCacheKey = () => "meadow";
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.kind = "meadow"; mesh.visible = false; scene.add(mesh);
  const cells = new Map(), bank = world.bank ?? null; let last = null, season = "", snowy = false;
  const kindOf = (q, tint) => { const M = SEASON[season].mix; return q < M[0] ? T.grass : q < M[0] + M[1] ? T.seed : q < M[0] + M[1] + M[2] && tint < 0.62 ? T.bloom : T.dry; };
  const pack = (x, y, dx, dy) => {
    let n = 0; const A = at.array, H = how.array, R = Math.ceil(REACH / CELL) + 1, i0 = Math.floor(x / CELL), j0 = Math.floor(y / CELL);
    for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) {
      const vx = (i + 0.5) * CELL - x, vy = (j + 0.5) * CELL - y, along = vx * dx + vy * dy, side = Math.abs(vy * dx - vx * dy); if (along < -CELL || along > REACH + CELL || side > Math.min(SIDE, along * 0.95 + 9)) continue;
      const k = i * 100003 + j; let c = cells.get(k); if (!c) cells.set(k, c = tuftsIn(world, i, j, bank)); c.seen = n0;
      for (let q = 0; q < c.length && n < MOST; q += 8) { const t = snowy && c[q + 5] < 0.55 ? null : kindOf(c[q + 5], c[q + 6]); if (t == null) continue; const [lo, hi] = TALL[t], o = n * 4; A[o] = c[q]; A[o + 1] = c[q + 2]; A[o + 2] = c[q + 1]; A[o + 3] = lo + (hi - lo) * c[q + 3]; H[o] = c[q + 4]; H[o + 1] = t; H[o + 2] = c[q + 6]; H[o + 3] = c[q + 7]; n++; }
    }
    n0++; if (cells.size > 3000) for (const [k, c] of cells) if (c.seen < n0 - 40) cells.delete(k);
    g.instanceCount = n; for (const a of [at, how]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  };
  let n0 = 0;
  return {
    mesh,
    /* `on`: this look, and land with grass on it; `cam` the frame's camera */
    update(on, cam, s = "summer") {
      mesh.visible = on && !!LEAF.tSpray.value; if (!mesh.visible) return;
      if (s !== season) { season = SEASON[s] ? s : "summer"; snowy = s === "winter"; const C = SEASON[season]; own.uLeaf.value.set(C.leaf); own.uDead.value.set(C.dead); own.uPetal.value.set(C.petal); last = null; }
      const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, dx = -e[8] / l, dy = -e[10] / l, x = e[12], y = e[14];
      if (!last || Math.hypot(x - last.x, y - last.y) > CELL || dx * last.dx + dy * last.dy < 0.996) { last = { x, y, dx, dy }; pack(x, y, dx, dy); }
      mesh.visible = g.instanceCount > 0;
    },
    dispose() { scene.remove(mesh); g.dispose(); m.dispose(); },
  };
}
