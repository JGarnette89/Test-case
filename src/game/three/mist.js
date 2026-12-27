/* =====================================================================
   THE MIST ON THE MOUNTAIN ROAD (Jay, 26 December 2026: "a dim mountain trail"; of what the article he sent offers for it, light marched through a cloud is too much for a phone). Banks of it hang low between the trees and in the dips,
   thin over the pavement, and drift. Each is one upright card facing the eye, its shape torn out of the wear sheet's slow noise (wear.js), and standing at its own depth among the trees, so the near trunks are dark and clear and each
   row behind is paler: that is the whole of what makes a wood look deep.
   WHY CARDS and not a term in the haze: the small-picture looks (nightraster/, sixteen/) work out their haze from the depth alone, after the scene is drawn; a card is in the scene, so all four looks have it from one drawing.
   THE PHONE: one draw, at most MOST cards, none nearer than FROM m, where one would cover the screen, and none over the car or the road just ahead of it: the player must see the traffic first.
   Drawing only: nothing in the sim knows of it. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { WEAR, wearSheet } from "./wear.js";

export const MOST = 90, FROM = 16, FULL = 42, REACH = 420;   // cards; m from the eye one begins to show, is all there, and is gone
export const STRENGTH = { day: 0.62, dusk: 0.62, night: 0.55 }, OVER_ROAD = 0.35;   // how much of what is behind a bank it hides at its thickest; and of that, one that hangs over the pavement
export const WEATHER = { rain: 1.5, heavy: 1.7, fog: 0.6, snow: 0.9 };              // times that, by the weather: rain hangs in the trees, and in fog there is enough already

const VERT = /* glsl */ `
attribute vec4 aAt; attribute vec4 aSize;   // where its foot is, and its own number; how wide, how tall, how thick
uniform float uT;
varying vec2 vCard; varying vec2 vTorn; varying float vK;
void main() {
  vec2 to = cameraPosition.xz - aAt.xz; float d = max(length(to), 0.01); to /= d;
  vCard = position.xy; vec3 p = vec3(aAt.x - to.y * position.x * aSize.x, aAt.y + (position.y * 1.15 - 0.15) * aSize.y, aAt.z + to.x * position.x * aSize.x);
  vTorn = vec2(position.x * aSize.x / 46.0 + aAt.w * 7.0 + uT * 0.006 * (0.6 + fract(aAt.w * 5.0)), position.y * aSize.y / 21.0 + aAt.w * 3.0);
  vK = aSize.z * smoothstep(${FROM.toFixed(1)}, ${FULL.toFixed(1)}, d) * (1.0 - smoothstep(${(REACH * 0.55).toFixed(1)}, ${REACH.toFixed(1)}, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tWear; uniform vec3 uCol; uniform float uK;
varying vec2 vCard; varying vec2 vTorn; varying float vK;
void main() {
  float a = texture(tWear, vec3(vTorn, 0.0)).b, b = texture(tWear, vec3(vTorn * 2.7 + 0.37, 1.0)).a, e = 1.0 - vCard.x * vCard.x * 4.0;
  float k = smoothstep(0.30, 0.78, a * 0.72 + b * 0.28 + 0.16 * (1.0 - vCard.y)) * smoothstep(0.0, 0.55, e) * smoothstep(0.0, 0.22, vCard.y) * (1.0 - smoothstep(0.35, 1.0, vCard.y));
  gl_FragColor = vec4(uCol, k * vK * uK); if (gl_FragColor.a < 0.004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* `banks`: [{ x, y, z, w, h, k (0 to 1, how thick), own (0 to 1, its number) }] (places.js), the sim's x and y, z up. */
export function newMist(scene, banks) {
  if (!banks?.length) return { update() {}, dispose() {}, count: 0 };
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage), aAt = attr(), aSize = attr(); g.setAttribute("aAt", aAt); g.setAttribute("aSize", aSize);
  WEAR.tWear.value ??= wearSheet();
  const U = { tWear: WEAR.tWear, uCol: { value: new THREE.Color() }, uK: { value: 0 }, uT: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // the alpha under it left alone: it is what the small-picture looks know a thing by
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; mesh.userData.kind = "mist"; scene.add(mesh);
  const pick = []; let api;
  return (api = {
    mesh, count: 0,
    /* `e` { x, y, dx, dy, spread }: the eye on the ground and the way it looks; `k` how strong; `col` the air's colour now */
    update(e, k, col, t) {
      pick.length = 0;
      if (k > 0.004) for (const b of banks) { const vx = b.x - e.x, vy = b.y - e.y, d = Math.hypot(vx, vy); if (d > REACH || d < FROM || (vx * e.dx + vy * e.dy) / d < e.spread - (b.w * 0.6) / d) continue; pick.push([d, b]); }
      pick.sort((a, b) => b[0] - a[0]); if (pick.length > MOST) pick.splice(0, pick.length - MOST);   // the farthest first, since each is laid over what is behind it
      pick.forEach(([, b], i) => { aAt.array.set([b.x, b.z, b.y, b.own], i * 4); aSize.array.set([b.w, b.h, b.k, 0], i * 4); });
      api.count = g.instanceCount = pick.length; mesh.visible = pick.length > 0; if (!mesh.visible) return;
      for (const a of [aAt, aSize]) { a.clearUpdateRanges(); a.addUpdateRange(0, pick.length * 4); a.needsUpdate = true; }
      U.uCol.value.copy(col); U.uK.value = k; U.uT.value = t % 10000;
    },
    dispose() { scene.remove(mesh); g.dispose(); m.dispose(); },
  });
}
