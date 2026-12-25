/* =====================================================================
   THE SCENERY NEAR THE CAMERA (phone speed; Jay, 23 December 2026: "Start 1"). DRAWING ONLY, over the world three/world.js built; the picture is the same.

   A highway lap is 17.8 km, and the camera sees a few hundred metres of it. The land, the painted lines and the street lamps were each ONE mesh the length of the lap, so all of it went to the GPU every frame:
   140,000 of a frame's 170,000 triangles [M: wave 11, seed 7, 23 December]. And three asked every one of some 800 buildings and signs, twice a frame, whether it was in the picture.
     - A long mesh is cut into tiles of TILE m, which share the mesh's own vertices (so no vertex moves and no seam can open), and three leaves out the tiles it cannot see.
     - Nothing here moves, so its places are worked out once.
     - With the low camera, what lies wholly past its far plane or behind it is hidden before three asks. A thing that casts a shadow stays while it is within SHADE m, for its shadow can fall into the picture from outside it.
     - The lamps are repacked to those the camera can reach as it moves (lamps.js `near`).
   ===================================================================== */
import * as THREE from "three";

export const TILE = 320;          // m a side [instrument: a few tiles in view, each a small part of the lap]
export const LONG = 4000;         // triangles: a mesh with more is cut [instrument]
const SHADE = 300;                // m: past the reach of the sun's shadow at its lowest (stage.js SHADOW_REACH over the dusk sun's 0.3: 233 m) [D]
const STEP = 40;                  // m the camera moves before the lamps are repacked [instrument]

/* One mesh as tiles, or null where it is not worth cutting. */
export function tilesOf(mesh, tile = TILE) {
  const g = mesh.geometry, ix = g.index, pos = g.attributes.position;
  if (!ix || Array.isArray(mesh.material) || mesh.isInstancedMesh || ix.count / 3 <= LONG) return null;
  const by = new Map(), A = ix.array;
  for (let i = 0; i < A.length; i += 3) {
    const x = (pos.getX(A[i]) + pos.getX(A[i + 1]) + pos.getX(A[i + 2])) / 3, z = (pos.getZ(A[i]) + pos.getZ(A[i + 1]) + pos.getZ(A[i + 2])) / 3, k = `${Math.floor(x / tile)},${Math.floor(z / tile)}`;
    let t = by.get(k); if (!t) by.set(k, t = []);
    t.push(A[i], A[i + 1], A[i + 2]);
  }
  if (by.size < 2) return null;
  const V = new THREE.Vector3(), out = [];
  for (const idx of by.values()) {
    const q = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.attributes[k]);
    q.setIndex(new THREE.BufferAttribute(new A.constructor(idx), 1));
    for (const i of idx) box.expandByPoint(V.fromBufferAttribute(pos, i));
    const c = box.getCenter(new THREE.Vector3()); let r = 0;
    for (const i of idx) r = Math.max(r, c.distanceToSquared(V.fromBufferAttribute(pos, i)));
    q.boundingBox = box; q.boundingSphere = new THREE.Sphere(c, Math.sqrt(r));   // from the tile's own vertices: three would take every shared one
    const m = new THREE.Mesh(q, mesh.material);
    m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale);
    m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder; m.userData = { ...mesh.userData, tile: true };
    out.push(m);
  }
  return out;
}

export function newScenery(world) {
  const root = world.group, things = [];
  let lamps = null, packed = null, all = true;
  for (const parent of [root, world.surroundings?.group].filter(Boolean)) for (const o of [...parent.children]) {
    const t = o.isMesh ? tilesOf(o) : null;
    if (t) { parent.remove(o); parent.add(...t); }
  }
  root.updateMatrixWorld(true);
  root.matrixWorldAutoUpdate = false;   // nothing in it moves
  for (const parent of [root, world.surroundings?.group, world.places?.group].filter(Boolean)) for (const o of parent.children) {
    if (!o.isMesh || !o.frustumCulled || !o.visible) continue;
    if (o.isInstancedMesh) { o.computeBoundingSphere(); things.push({ o, s: o.boundingSphere.clone().applyMatrix4(o.matrixWorld) }); continue; }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    things.push({ o, s: o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld), far: o.userData.far ?? 0 });
  }
  return {
    things,
    /* The lamps, once they are built (stage.js setTime: only at dusk and at night), and anything else put into the world since. */
    settle(l) { lamps = l ?? null; packed = null; root.updateMatrixWorld(true); },
    /* Before a frame: `cameras` the low camera (and a mirror's), or null (the camera overhead: everything is shown). `at` is the point the shadows are round. Answers how many things are left for three to ask about. */
    show(cameras, at) {
      if (!cameras) {
        if (!all) { for (const { o } of things) o.visible = true; lamps?.userData.near?.(null); packed = null; all = true; }
        return things.length;
      }
      all = false;
      const eyes = cameras.map((c) => { const e = c.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14], fx: -e[8], fy: -e[9], fz: -e[10], far: c.userData.reach ?? c.far, air: c.far }; });   // `reach`: how far the near world is drawn, where the camera sees farther (farland.js)
      let n = 0;
      for (const { o, s, far } of things) {   // `far`: m a big thing is drawn out to, past the near world
        const c = s.center;
        let v = false;
        for (const q of eyes) { const d = (c.x - q.x) * q.fx + (c.y - q.y) * q.fy + (c.z - q.z) * q.fz; if (d - s.radius <= Math.max(q.far, Math.min(far ?? 0, q.air)) && d + s.radius >= 0) { v = true; break; } }
        v ||= (o.castShadow && Math.hypot(c.x - at.x, c.z - at.z) - s.radius <= SHADE);
        if (o.visible !== v) o.visible = v;
        if (v) n++;
      }
      if (lamps?.userData.near) {
        const { x: cx, z: cz } = eyes[0], r = Math.max(...cameras.map((c) => { const p = c.projectionMatrix.elements; return (c.userData.reach ?? c.far) * Math.sqrt(1 + 1 / (p[0] * p[0]) + 1 / (p[5] * p[5])); })) + STEP + 20;   // to the picture's far corner
        if (!packed || Math.hypot(packed.x - cx, packed.z - cz) > STEP || r > packed.r + 1 || r < packed.r * 0.8) { packed = { x: cx, z: cz, r }; lamps.userData.near(cx, cz, r); }
      }
      return n;
    },
  };
}
