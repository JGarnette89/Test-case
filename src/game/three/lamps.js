/* =====================================================================
   STREET LAMPS, for the night look (slice 24): a pole beside the road every LAMP_EVERY metres, alternating sides, a lit head and a pool of light on the road under it. Drawing only, and NO Three.js
   light: the pool is an additive quad under the head, because the phone cannot afford a light a lamp (and the sun's one shadow map is all it can afford). Instanced: three meshes however many lamps.
   `sc.roads` are the road ribbons as sceneFor makes them ({ road: { pts, left, right } }); nothing here writes to them.
   ===================================================================== */
import * as THREE from "three";
import * as TX from "./textures.js";

export const LAMP_EVERY = 45;   // m between lamps along a road [invented]
export const LAMP_H = 6.2;      // m, the head's height [invented]
const LAMP_OUT = 1.8;           // m beyond the road's edge the pole stands [invented]
const POOL_LIFT = 0.09;         // m over the road: clear of a hollow's curve across the pool, 0.04 m [D: POOL_R squared over twice sections.js SAG_R]
const POOL_R = 8;               // m, the pool of light's radius on the road [invented]

/* Where the lamps stand: along each ribbon's edge, alternating sides, the pole a little outside the edge. */
export function lampSites(roads) {
  const out = [];
  roads.forEach((r0, ri) => {
    const r = r0.road ?? r0, edge = ri % 2 ? r.left : r.right;
    if (!edge || !r.pts || edge.length < 2) return;
    let owed = LAMP_EVERY / 2, flip = 0;
    for (let i = 0; i + 1 < edge.length; i++) {
      const a = edge[i], b = edge[i + 1], c = r.pts[i], seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (!(seg > 1e-6) || !a || !b || !c) continue;
      let at = owed;
      while (at <= seg) {
        const u = at / seg, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, z = (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * u;
        const ox = a.x - c.x, oy = a.y - c.y, ol = Math.hypot(ox, oy) || 1;
        out.push({ x: x + (ox / ol) * LAMP_OUT, y: y + (oy / ol) * LAMP_OUT, z, side: flip++ % 2, gx: (((b.z ?? 0) - (a.z ?? 0)) * (b.x - a.x)) / (seg * seg), gy: (((b.z ?? 0) - (a.z ?? 0)) * (b.y - a.y)) / (seg * seg) });   // gx, gy: how fast the road rises there along x and along y
        at += LAMP_EVERY;
      }
      owed = at - seg;
    }
  });
  return out;
}

export function buildLamps(sc) {
  const sites = lampSites(sc.roads ?? []), group = new THREE.Group();
  group.userData.kind = "lamps";
  const pole = new THREE.CylinderGeometry(0.08, 0.12, LAMP_H, 8); pole.translate(0, LAMP_H / 2, 0);
  const head = new THREE.BoxGeometry(0.9, 0.14, 0.34), pool = new THREE.PlaneGeometry(POOL_R * 2, POOL_R * 2); pool.rotateX(-Math.PI / 2);
  const glowTex = TX.glow?.() ?? null;
  const poleM = new THREE.MeshStandardMaterial({ color: 0x6d7279, metalness: 0.5, roughness: 0.5 });
  const headM = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffe2a0, emissiveIntensity: 3.0 });
  const poolM = new THREE.MeshBasicMaterial({ color: 0xffd79a, map: glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const P = new THREE.InstancedMesh(pole, poleM, sites.length), H = new THREE.InstancedMesh(head, headM, sites.length), G = new THREE.InstancedMesh(pool, poolM, sites.length);
  const m = new THREE.Matrix4();
  sites.forEach((s, i) => {
    m.makeTranslation(s.x, s.z, s.y); P.setMatrixAt(i, m);
    m.makeTranslation(s.x, s.z + LAMP_H, s.y); H.setMatrixAt(i, m);
    /* the pool lies on the road's own slope (seen drawn, 23 December): laid level, half of it was under the road on a climb and it ended in a straight edge across the lanes */
    m.set(1, 0, 0, s.x, s.gx, 1, s.gy, s.z + POOL_LIFT, 0, 0, 1, s.y, 0, 0, 0, 1); G.setMatrixAt(i, m);
  });
  for (const o of [P, H, G]) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; group.add(o); }
  group.userData.count = sites.length;
  /* Only the lamps within `r` m of (x, y), for a camera that sees no farther (scenery.js); null, all of them. A highway's lap has hundreds, and each was drawn every frame. */
  const all = [P, H, G].map((o) => o.instanceMatrix.array.slice());
  group.userData.near = (x, y, r) => {
    let n = 0;
    sites.forEach((s, i) => {
      if (x != null && Math.hypot(s.x - x, s.y - y) > r) return;
      [P, H, G].forEach((o, k) => o.instanceMatrix.array.set(all[k].subarray(i * 16, i * 16 + 16), n * 16)); n++;
    });
    for (const o of [P, H, G]) { o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true; }
    return n;
  };
  return group;
}
