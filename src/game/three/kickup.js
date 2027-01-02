/* =====================================================================
   WHAT THE TRAFFIC THROWS UP, for the deep look (heft.js has the words it answers: "Make me really feel the weight of the traffic"). Off a wet road every wheel lifts water, and a truck drags a wall of it; off snow, powder; off a dry road a
   truck's wake carries dust and grit and the odd leaf; locked tires smoke, and so does a wreck that slides.
   Each puff is a card facing the eye, its edge torn out of the wear sheet's noise (wear.js), which grows, slows and thins as it ages. It is the air's own colour a little lighter, red where a tail lamp is in it by night.
   THE PHONE: one draw, at most MOST cards, none nearer the eye than NEAR m (a card there would cover the screen, and the player must see the traffic first), and thrown only within REACH m.
   Drawing only. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { WEAR, wearSheet } from "./wear.js";
import { BIG_M, SMOKE_AT } from "./heft.js";

export const MOST = 300, NEAR = 5, REACH = 85;
/* A puff: m of road between two of them at each side, its size new and old (m), its life (s), how much it hides, how fast it rises and spreads (m/s), and how much of the vehicle's speed it keeps */
export const PUFF = Object.freeze({
  sprayBig: { every: 1.15, size: [0.8, 4.2], life: 1.3, hide: 0.40, up: 1.5, wide: 1.5, keep: 0.62 },
  spray: { every: 2.8, size: [0.35, 2.0], life: 0.8, hide: 0.24, up: 0.9, wide: 0.7, keep: 0.55 },
  dustBig: { every: 5.5, size: [0.5, 3.0], life: 1.3, hide: 0.13, up: 0.6, wide: 0.9, keep: 0.5 },
  smoke: { every: 0.7, size: [0.4, 2.8], life: 1.25, hide: 0.42, up: 0.9, wide: 0.5, keep: 0.25 },
  grit: { every: 4.5, size: [0.05, 0.05], life: 0.8, hide: 0.95, up: 2.6, wide: 1.6, keep: 0.6 },
});
const AIR = { white: new THREE.Color(0xe9eef2), dust: new THREE.Color(0xa08e74), smoke: new THREE.Color(0xc9ccd0), grit: new THREE.Color(0x2a2724), leaf: new THREE.Color(0x8a5a22) };

const VERT = /* glsl */ `
attribute vec4 aAt; attribute vec4 aHow; attribute vec4 aCol;   // where, and its size; how old (0 to 1), its own number, how much it hides, solid or not; its colour, and how red a lamp makes it
uniform float uNight;
varying vec2 vQ; varying vec2 vN; varying vec4 vC; varying float vS;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = viewMatrix * vec4(aAt.xyz, 1.0); float r = aHow.y * 6.28 + aHow.x * (fract(aHow.y * 7.0) - 0.5) * 1.6, c = cos(r), s = sin(r), d = -mvPosition.z;
  vQ = position.xy; vN = position.xy * (0.10 + 0.05 * aHow.x) + vec2(aHow.y * 5.3, aHow.y * 3.1 + aHow.x * 0.05); vS = aHow.w;
  mvPosition.xy += mat2(c, s, -s, c) * position.xy * aAt.w * 0.5;
  float lamp = uNight * exp(-max(0.0, d - 8.0) / 26.0);
  vC = vec4(aCol.rgb * (1.0 + 1.6 * lamp) + vec3(0.9, 0.10, 0.04) * aCol.a * uNight, aHow.z * smoothstep(${NEAR.toFixed(1)}, ${(NEAR + 6).toFixed(1)}, d));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tWear;
varying vec2 vQ; varying vec2 vN; varying vec4 vC; varying float vS;
#include <common>
#include <fog_pars_fragment>
void main() {
  float q = dot(vQ, vQ), n = texture(tWear, vec3(vN, 0.0)).b * 0.6 + texture(tWear, vec3(vN * 2.9 + 0.37, 1.0)).a * 0.4;
  float k = vS > 0.5 ? step(q, 0.7) : smoothstep(0.0, 0.75, (1.0 - q) * (0.35 + 1.1 * n));
  gl_FragColor = vec4(vC.rgb, k * vC.a); if (gl_FragColor.a < 0.005) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function newKickup(scene) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage), aAt = attr(), aHow = attr(), aCol = attr(); g.setAttribute("aAt", aAt); g.setAttribute("aHow", aHow); g.setAttribute("aCol", aCol); g.instanceCount = 0;
  WEAR.tWear.value ??= wearSheet();
  const U = { tWear: WEAR.tWear, uNight: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } };
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; mesh.userData.kind = "kickup"; scene.add(mesh);
  const live = [], owed = new Map(), order = [], col = new THREE.Color(); let last = null, seed = 1;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const api = {
    mesh, live,
    clear() { live.length = 0; owed.clear(); last = null; mesh.visible = false; },
    /* `o`: { wet, snow (0 to 1), night, inside (0 to 1, a tunnel), air (the haze's colour), eye (the camera's place, three's) }; `heft`: the springs, for who is braking (heft.js) */
    update(actors, t, heft, o) {
      const dt = last == null ? 0 : t - last; last = t; if (dt < 0 || dt > 0.3) { api.clear(); last = t; return; }
      const open = 1 - (o.inside ?? 0), wet = o.wet * open, snow = o.snow * open, dry = Math.max(0, 1 - Math.max(wet, snow) * 2);
      if (dt > 0) for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i]; p.age += dt; if (p.age >= p.life) { live[i] = live[live.length - 1]; live.pop(); continue; }
        const k = Math.exp(-dt * (p.solid ? 0.6 : 1.5)); p.vx *= k; p.vy *= k; p.vz = p.solid ? p.vz - 7 * dt : p.vz * k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.solid && p.z < p.g + 0.03) { p.z = p.g + 0.03; p.vz = Math.abs(p.vz) * 0.35; }
      }
      const throwUp = (key, K, a, s, c, q, at, side, rows, tint, lit, solid = false) => {
        const id = `${a.id}|${key}|${side}`; let left = (owed.get(id) ?? rnd() * K.every) - s.v * dt; while (left <= 0) {
          left += K.every; if (live.length >= MOST) break; const j = rows[Math.floor(rnd() * rows.length)], vs = s.v * K.keep * (0.85 + 0.3 * rnd()), w = (side * 0.6 + (rnd() - 0.5)) * K.wide;
          live.push({ x: a.x + c * j - q * side * at, y: a.y + q * j + c * side * at, z: (a.z ?? 0) + K.size[0] * 0.35, g: a.z ?? 0, vx: c * vs - q * w, vy: q * vs + c * w, vz: K.up * (0.6 + 0.8 * rnd()), age: 0, life: K.life * (0.75 + 0.5 * rnd()), K, own: rnd(), tint, lit, solid, k: 1 });
        } owed.set(id, left);
      };
      if (dt > 0) for (const a of actors) {
        if (a.ped || a.id == null || a.runGhost) continue; const s = heft.of(a.id); if (!s || !(s.v > 5)) continue;
        if (Math.hypot(a.x - o.eye.x, a.y - o.eye.z) > REACH) continue;
        const h = (a.heading * Math.PI) / 180, c = Math.cos(h), q = Math.sin(h), big = (a.length ?? 4.5) >= BIG_M, L = a.length ?? 4.5, W = (a.width ?? 1.8) / 2 - 0.15, back = [-L * 0.38], rows = big ? [-L * 0.42, -L * 0.3, L * 0.3] : back, lit = o.night > 0 ? (a.braking || a.brakeLamp ? 0.5 : 0.16) : 0, go = Math.min(1, Math.max(0, (s.v - 9) / 14)), skid = (a.crashed || a.wrecked) || s.felt > SMOKE_AT;
        for (const side of [-1, 1]) {
          if (go > 0.05 && Math.max(wet, snow) > 0.1) { const K = big ? PUFF.sprayBig : PUFF.spray; throwUp("w", K, a, { v: s.v * go * Math.max(wet, snow) }, c, q, W, side, rows, AIR.white, lit); const p = live[live.length - 1]; if (p && !p.age) { p.vx /= Math.max(0.3, go); p.vy /= Math.max(0.3, go); } }
          if (big && dry > 0.5 && go > 0.05) { throwUp("d", PUFF.dustBig, a, s, c, q, W, side, rows, AIR.dust, lit * 0.6); throwUp("g", PUFF.grit, a, s, c, q, W, side, back, rnd() < 0.3 ? AIR.leaf : AIR.grit, 0, true); }
          if (skid && dry > 0.5) throwUp("s", PUFF.smoke, a, s, c, q, W, side, back, AIR.smoke, lit);
        }
      }
      if (owed.size > 900) owed.clear();
      order.length = 0; for (const p of live) order.push([(p.x - o.eye.x) ** 2 + (p.y - o.eye.z) ** 2, p]); order.sort((a, b) => b[0] - a[0]);
      order.forEach(([, p], i) => {
        const k = p.age / p.life, e = 1 - (1 - k) * (1 - k); aAt.array.set([p.x, p.z + (p.solid ? 0 : p.K.size[1] * e * 0.22), p.y, p.K.size[0] + (p.K.size[1] - p.K.size[0]) * e], i * 4); aHow.array.set([k, p.own, p.K.hide * Math.min(1, k * 9) * (1 - k) ** 1.3 * (p.solid ? 2 : 1), p.solid ? 1 : 0], i * 4);
        col.copy(p.solid ? p.tint : o.air); if (!p.solid) col.lerp(p.tint, o.night > 0.5 ? 0.06 : p.tint === AIR.dust ? 0.5 : 0.42); else if (o.night > 0.5) col.multiplyScalar(0.3); aCol.array.set([col.r, col.g, col.b, p.lit * (1 - k)], i * 4);
      });
      g.instanceCount = order.length; mesh.visible = order.length > 0; U.uNight.value = o.night; if (!mesh.visible) return;
      for (const a of [aAt, aHow, aCol]) { a.clearUpdateRanges(); a.addUpdateRange(0, order.length * 4); a.needsUpdate = true; }
    },
    dispose() { scene.remove(mesh); g.dispose(); m.dispose(); },
  };
  return api;
}
