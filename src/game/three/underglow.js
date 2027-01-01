/* =====================================================================
   THE LIGHT UNDER THE PLAYER'S CAR (game/stopplay.js GLOWS; Jay, 1 January 2027: "certain night mods (aesthetic only ...)"): a soft patch of colour lying on the road under the car, as the show cars have theirs (lotlife.js), following the road's slope
   and lean. One small mesh, and none until a light is bought. Every number [invented, for the look].
   ===================================================================== */
import * as THREE from "three";
import { ADD_LIGHT } from "./kit.js";
import * as TX from "./textures.js";

const LONG = 7.6, WIDE = 4.8, UP = 0.07, N = 4;   // m; and squares along it
export function newUnderglow(scene) {
  const g = new THREE.PlaneGeometry(1, 1, N, 2), P = g.attributes.position, flat = P.array.slice();
  const m = new THREE.MeshBasicMaterial({ map: TX.glow?.() ?? null, transparent: true, ...ADD_LIGHT, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.userData.kind = "underglow"; scene.add(mesh);
  return {
    mesh,
    /* `q`: { x, y, z, heading (degrees), hex } or null; `ground(x, y)`: the road's height, or null; `bank`: its lean (bank.js), or null */
    update(q, ground, bank) {
      mesh.visible = !!q; if (!q) return; m.color.set(q.hex);
      const h = (q.heading * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), g0 = ground ? ground(q.x, q.y) : 0;
      for (let i = 0; i < P.count; i++) { const a = flat[i * 3] * LONG, b = flat[i * 3 + 1] * WIDE, x = q.x + c * a - s * b, y = q.y + s * a + c * b, d = ground ? ground(x, y) - g0 : 0; P.setXYZ(i, x, (q.z ?? 0) + (Math.abs(d) < 0.8 ? d : 0) + (bank ? bank.lift(x, y) : 0) + UP, y); }
      P.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); g.dispose(); m.dispose(); },
  };
}
