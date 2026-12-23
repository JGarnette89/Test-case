/* =====================================================================
   NIGHT RASTER's LIGHT TRAILS: a red streak behind each tail lamp of every vehicle, as far back as the car was RASTER.trailS s ago, bright at the lamp and fading to nothing, added onto the picture
   (so two trails over each other are brighter, as light is). Each streak is a strip turned to face the camera, so it reads from the low camera behind the player as it does from the side.
   The player's own is half as long, so it never reaches back past the camera [invented, from the mock-ups]. Drawing only; the poses are actorsOf's, the history is kept here.
   A trail fades with distance (far.js trailFade), so far trails don't run together; a far car's lamps are its stand-in's (far.js). Until Jay's horizon screenshot (14 December) each lamp was also a
   dot of its own at any distance, and far off those ran into the road's red reflectors.
   ===================================================================== */
import * as THREE from "three";
import { NR, RASTER, timeLook } from "./palette.js";
import { trailFade } from "./far.js";

const MAX = 240;                       // lamps drawn at most (two a vehicle) [instrument: the busiest wave is 60 cars]
const LAMP_Y = 0.6, HALF_W = 0.11;     // m: the lamps' height and half a streak's width [invented]
const KEEP_S = 1;                      // s a vehicle's history is kept after it was last seen [instrument]

/* Where a vehicle was `ago` s before `t`, from its history (oldest first), or null with too little of it. Pure, so the check reads it. */
export function wasAt(hist, t, ago) {
  const want = t - ago;
  if (!hist?.length || hist[0].t > want) return hist?.length ? hist[0] : null;
  for (let i = hist.length - 1; i > 0; i--) {
    const a = hist[i - 1], b = hist[i];
    if (a.t <= want && b.t >= want) { const u = b.t > a.t ? (want - a.t) / (b.t - a.t) : 0; return { t: want, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u }; }
  }
  return hist[0];
}

export function newTrails(scene) {
  const pos = new Float32Array(MAX * 4 * 3), col = new Float32Array(MAX * 4 * 3), idx = [];
  for (let i = 0; i < MAX; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 2;
  scene.add(mesh);
  const red = new THREE.Color(NR.trail).multiplyScalar(1.6), hist = new Map(), seen = new Map();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Vector3(), V = new THREE.Vector3();

  return {
    mesh,
    /* One frame: `poses` actorsOf's, `t` the world's time in s, `camera` the low camera, `time` day, dusk or night (the trails show by palette.js TIMES). */
    update(poses, t, camera, time = "night") {
      const L = timeLook(time);
      let n = 0;
      for (const a of poses) {
        if (a.ped || a.crashed || a.x == null || a.kind === "rigcab") continue;   // the rig's cab (slice 34): its tail lamps are under the trailer, which draws the rig's trail
        let h = hist.get(a.id);
        if (!h) { h = []; hist.set(a.id, h); }
        if (!h.length || t > h[h.length - 1].t) h.push({ t, x: a.x, y: a.y, z: a.z ?? 0 });
        while (h.length > 2 && h[1].t < t - RASTER.trailS - 0.1) h.shift();
        seen.set(a.id, t);
        const hd = ((a.heading ?? 0) * Math.PI) / 180, c = Math.cos(hd), s = Math.sin(hd), L = a.length ?? 4.5, W = a.width ?? 1.8;
        const k = a.brakeLamp ? 1.5 : 1;
        if (!L.trails) continue;
        const back = wasAt(h, t, a.player || a.trailer ? RASTER.trailS / 2 : RASTER.trailS);   // the rig's trailer is the player's own too
        if (!back) continue;
        const dx = back.x - a.x, dy = back.y - a.y, dz = back.z - (a.z ?? 0);
        if (dx * dx + dy * dy < 0.25) continue;   // under half a metre: standing, or nearly
        for (const side of [-1, 1]) {
          if (n >= MAX) break;
          const lx = a.x - c * (L / 2) - s * side * ((W - 0.7) / 2), ly = a.y - s * (L / 2) + c * side * ((W - 0.7) / 2), lz = (a.z ?? 0) + LAMP_Y;
          A.set(lx, lz, ly); B.set(lx + dx, lz + dz, ly + dy);
          const fade = trailFade(A.distanceTo(camera.position)) * k;
          if (fade <= 0) continue;
          E.subVectors(B, A); V.subVectors(camera.position, A);
          S.crossVectors(E, V); if (S.lengthSq() < 1e-9) continue;
          S.normalize().multiplyScalar(HALF_W);
          const o = n * 12;
          pos.set([A.x - S.x, A.y - S.y, A.z - S.z, A.x + S.x, A.y + S.y, A.z + S.z, B.x - S.x, B.y - S.y, B.z - S.z, B.x + S.x, B.y + S.y, B.z + S.z], o);
          col.set([red.r * fade, red.g * fade, red.b * fade, red.r * fade, red.g * fade, red.b * fade, 0, 0, 0, 0, 0, 0], o);
          n++;
        }
      }
      for (const [id, at] of seen) if (t - at > KEEP_S || at > t) { seen.delete(id); hist.delete(id); }
      geo.setDrawRange(0, n * 6);
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
