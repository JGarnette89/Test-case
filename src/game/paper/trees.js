/* =====================================================================
   THE PAPER LOOK's TREES: every tree of the lap as a sticker on a stick (art.js STICKERS) that turns to face the eye and sways to the beat. One draw; which of them are in view is worked out again only as the camera moves.
   Where each stands and how tall it is are the woods' own (three/woods.js, three/farland.js). Drawing only. Every number [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { thinned } from "../three/farland.js";
import { PICTURE } from "./palette.js";
import { PAPER } from "./switch.js";
import { CELL, stickerOf, paintStickers } from "./art.js";

const SQUARE = 120, MOST = 4200, STEP = 18, SWING = 0.1, TO = 1500;   // m to a square of them; the most drawn; m and radians the eye moves before they are sorted again; m out to which they stand
const VERT = `attribute vec4 aAt; attribute vec2 aAs; uniform float uBeat; varying vec2 vUv;
void main() { float k = floor(aAs.x + 0.5), b = 3.14159 * uBeat + aAs.y * 6.28; vec2 c = vec2(mod(k, ${CELL.across}.0), floor(k / ${CELL.across}.0));
  vec2 to = normalize(cameraPosition.xz - aAt.xz + vec2(1e-4)), side = vec2(to.y, -to.x); float h = aAt.w * (1.0 + 0.03 * abs(sin(b))), w = aAt.w * ${(CELL.w / CELL.h).toFixed(4)};
  float y = position.y * h, x = (position.x - 0.5) * w * (aAs.y > 0.5 ? -1.0 : 1.0) + position.y * position.y * aAt.w * 0.05 * sin(b);
  vUv = vec2((c.x + 0.004 + position.x * 0.992) * ${(CELL.w / CELL.sheet[0]).toFixed(6)}, 1.0 - (c.y + 0.996 - position.y * 0.992) * ${(CELL.h / CELL.sheet[1]).toFixed(6)});
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt.x + side.x * x, aAt.y + y, aAt.z + side.y * x, 1.0); }`;
const FRAG = `uniform sampler2D map; uniform float dim; varying vec2 vUv; void main() { vec4 t = texture2D(map, vUv); if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb * dim, ${PICTURE.cardMark.toFixed(2)}); }`;

export function newCards(scene) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  const A = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage), B = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute("aAt", A); g.setAttribute("aAs", B);
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, dim: { value: 1 }, uBeat: PAPER.uBeat }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, fog: false }), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  let list = null, cells = [], last = null, drawn = 0, key = ""; const F = new THREE.Vector3();
  const sort = (all) => { const by = new Map(); for (const t of all) { const i = Math.floor(t.x / SQUARE), j = Math.floor(t.y / SQUARE), k = i * 10007 + j; let c = by.get(k); if (!c) by.set(k, c = { x: (i + 0.5) * SQUARE, y: (j + 0.5) * SQUARE, list: [] }); c.list.push(t); } cells = [...by.values()]; };
  return {
    mesh, get drawn() { return drawn; },
    dress(L, k) { if (k === key) return; key = k; mat.uniforms.map.value?.dispose(); mat.uniforms.map.value = null; if (typeof document === "undefined") return; const c = Object.assign(document.createElement("canvas"), { width: CELL.sheet[0], height: CELL.sheet[1] }); paintStickers(c.getContext("2d"), L); const t = new THREE.CanvasTexture(c); t.anisotropy = 2; mat.uniforms.map.value = t; },
    /* `all` the lap's trees; `air` m to where the haze hides them */
    update(cam, all, air, dim = 1) {
      mat.uniforms.dim.value = dim; if (all !== list) { list = all; sort(all ?? []); last = null; }
      cam.getWorldDirection(F); const l = Math.hypot(F.x, F.z) || 1, dx = F.x / l, dy = F.z / l, x = cam.position.x, y = cam.position.z, a = Math.atan2(dy, dx), to = Math.min(TO, air * 0.9);
      if (!last || Math.hypot(last.x - x, last.y - y) > STEP || Math.abs(Math.atan2(Math.sin(a - last.a), Math.cos(a - last.a))) > SWING || Math.abs(last.to - to) > 100) {
        last = { x, y, a, to }; const spread = Math.cos(Math.min(1.5, Math.atan(1 / cam.projectionMatrix.elements[0]) + SWING + 0.06)); let n = 0;
        for (const c of cells) { const vx = c.x - x, vy = c.y - y, d = Math.hypot(vx, vy); if (d > to + SQUARE || (d > SQUARE * 1.2 && (vx * dx + vy * dy) / d < spread - SQUARE / d)) continue; const { keep, wide } = thinned(d); for (const t of c.list) { if ((t.tint * 13.7) % 1 > keep * 0.72 || n >= MOST) continue; if ((t.x - x) * dx + (t.y - y) * dy < -STEP) continue; const s = t.card ??= stickerOf(t), i = n * 4; A.array[i] = t.x; A.array[i + 1] = t.z; A.array[i + 2] = t.y; A.array[i + 3] = t.h * (s === 5 || s === 6 ? 0.62 : 1.12) * (1 + (wide - 1) * 0.5); B.array[n * 2] = s; B.array[n * 2 + 1] = (t.tint * 31) % 1; n++; } }
        g.instanceCount = drawn = n; for (const q of [A, B]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * q.itemSize); q.needsUpdate = true; }
      }
      mesh.visible = drawn > 0 && !!mat.uniforms.map.value;
    },
    dispose() { scene.remove(mesh); g.dispose(); mat.uniforms.map.value?.dispose(); mat.dispose(); },
  };
}
