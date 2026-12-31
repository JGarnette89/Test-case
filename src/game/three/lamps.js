/* =====================================================================
   STREET LAMPS, for the night look (slice 24): a pole beside the road every LAMP_EVERY metres, alternating sides, a lit head and a pool of light on the road under it. Drawing only, and NO Three.js
   light: the pool is an additive quad under the head, because the phone cannot afford a light a lamp (and the sun's one shadow map is all it can afford). Instanced: three meshes however many lamps.
   `sc.roads` are the road ribbons as sceneFor makes them ({ road: { pts, left, right } }); nothing here writes to them.
   ===================================================================== */
import * as THREE from "three";
import { ADD_LIGHT } from "./kit.js";
import * as TX from "./textures.js";

export const LAMP_EVERY = 45;   // m between lamps along a road [invented]
export const LAMP_H = 6.2;      // m, the head's height [invented]
const LAMP_OUT = 1.8;           // m beyond the road's edge the pole stands [invented]
const POOL_LIFT = 0.09;         // m over the road: clear of a hollow's curve across the pool, 0.04 m [D: POOL_R squared over twice sections.js SAG_R]
const MAST_POOL = 0.26, DIM = new THREE.Color();   // a high mast's pool, as a share of a street lamp's brightness [invented]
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

/* `given`: the lamps of a lap with places (three/places.js `lamps`), which stand on poles of their own already: each { x, y, z (the road's height), h (the head's over it), r (its pool's radius), px (where the pool lies), mast }. */
export function buildLamps(sc, given = null) {
  const sites = given ? given.map((s) => ({ ...s, own: true })) : lampSites(sc.roads ?? []), group = new THREE.Group();
  group.userData.kind = "lamps";
  const pole = new THREE.CylinderGeometry(0.08, 0.12, LAMP_H, 8); pole.translate(0, LAMP_H / 2, 0);
  const head = new THREE.BoxGeometry(0.9, 0.14, 0.34), pool = new THREE.PlaneGeometry(POOL_R * 2, POOL_R * 2); pool.rotateX(-Math.PI / 2);
  const glowTex = TX.glow?.() ?? null;
  const poleM = new THREE.MeshStandardMaterial({ color: 0x6d7279, metalness: 0.5, roughness: 0.5 });
  const headM = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffe2a0, emissiveIntensity: 3.0 });
  const poolM = new THREE.MeshBasicMaterial({ color: 0xffd79a, map: glowTex, transparent: true, opacity: 0.55, ...ADD_LIGHT, depthWrite: false });
  const P = new THREE.InstancedMesh(pole, poleM, sites.length), H = new THREE.InstancedMesh(head, headM, sites.length), G = new THREE.InstancedMesh(pool, poolM, sites.length);
  const m = new THREE.Matrix4();
  sites.forEach((s, i) => {
    if (s.own) {
      const k = s.r / POOL_R, w = s.unseen ? 0 : s.mast ? 3.2 : 1.1;   // `unseen`: its light, with nothing hanging there (gas.js: the photo's)
      m.makeScale(0, 0, 0); P.setMatrixAt(i, m);
      m.makeScale(w, s.mast ? 2.4 : 1, w * (s.mast ? 2.6 : 1)).setPosition(s.x, s.z + s.h, s.y); H.setMatrixAt(i, m);
      m.set(k, 0, 0, s.px.x, s.gx * k, 1, s.gy * k, s.pz + POOL_LIFT, 0, 0, k, s.px.y, 0, 0, 0, 1); G.setMatrixAt(i, m);
      return;
    }
    m.makeTranslation(s.x, s.z, s.y); P.setMatrixAt(i, m);
    m.makeTranslation(s.x, s.z + LAMP_H, s.y); H.setMatrixAt(i, m);
    /* the pool lies on the road's own slope (seen drawn, 23 December): laid level, half of it was under the road on a climb and it ended in a straight edge across the lanes */
    m.set(1, 0, 0, s.x, s.gx, 1, s.gy, s.z + POOL_LIFT, 0, 0, 1, s.y, 0, 0, 0, 1); G.setMatrixAt(i, m);
  });
  if (given) sites.forEach((s, i) => G.setColorAt(i, DIM.setScalar(s.mast ? MAST_POOL : 1)));   // a high mast's light falls from three times as high, wide and thin
  for (const o of [P, H, G]) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; group.add(o); }
  group.userData.count = sites.length;
  /* Only the lamps within `r` m of (x, y), for a camera that sees no farther (scenery.js); null, all of them. A highway's lap has hundreds, and each was drawn every frame. */
  const all = [P, H, G].map((o) => o.instanceMatrix.array.slice()), dims = G.instanceColor?.array.slice();
  group.userData.near = (x, y, r) => {
    let n = 0;
    sites.forEach((s, i) => {
      if (x != null && Math.hypot(s.x - x, s.y - y) > r) return;
      [P, H, G].forEach((o, k) => o.instanceMatrix.array.set(all[k].subarray(i * 16, i * 16 + 16), n * 16)); if (dims) G.instanceColor.array.set(dims.subarray(i * 3, i * 3 + 3), n * 3); n++;
    });
    for (const o of [P, H, G]) { o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true; }
    if (dims) G.instanceColor.needsUpdate = true;
    return n;
  };
  return group;
}
