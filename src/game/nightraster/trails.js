/* =====================================================================
   NIGHT RASTER's LIGHT TRAILS: a red streak behind each tail lamp of every vehicle, as far back as the car was RASTER.trailS s ago, bright at the lamp and fading to nothing, added onto the picture
   (so two trails over each other are brighter, as light is). Each streak is a strip turned to face the camera, so it reads from the low camera behind the player as it does from the side.
   The player's own is half as long, so it never reaches back past the camera [invented, from the mock-ups]. Drawing only; the poses are actorsOf's, the history is kept here.
   Each lamp is also a dot at least RASTER.lampPx internal px across, standing or moving, so a car far ahead is two red points however small its body gets (Jay, 14 December: far traffic was muddled).
   ===================================================================== */
import * as THREE from "three";
import { NR, RASTER, timeLook } from "./palette.js";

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
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 2;
  scene.add(mesh);
  /* the lamps' dots: a pixel size, not a world size, so they never shrink below RASTER.lampPx with distance; drawn without blending, over the trails */
  const dotPos = new Float32Array(MAX * 3), dotCol = new Float32Array(MAX * 3), dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute("position", new THREE.BufferAttribute(dotPos, 3).setUsage(THREE.DynamicDrawUsage));
  dotGeo.setAttribute("color", new THREE.BufferAttribute(dotCol, 3).setUsage(THREE.DynamicDrawUsage));
  const dotMat = new THREE.PointsMaterial({ size: RASTER.lampPx, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false, blending: THREE.NoBlending, opacity: RASTER.markAlpha });   // the alpha marks a light for post.js
  dotMat.userData.rasterPx = RASTER.lampPx;   // post.js keeps it this many px of the small picture
  const dots = new THREE.Points(dotGeo, dotMat);
  dots.frustumCulled = false; dots.renderOrder = 3;
  mesh.add(dots);
  const lamps = { night: new THREE.Color(timeLook("night").lamp).multiplyScalar(2.2), dusk: new THREE.Color(timeLook("dusk").lamp).multiplyScalar(1.8), day: new THREE.Color(timeLook("day").lamp) };
  const red = new THREE.Color(NR.trail).multiplyScalar(1.6), hist = new Map(), seen = new Map();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Vector3(), V = new THREE.Vector3();

  return {
    mesh,
    /* One frame: `poses` actorsOf's, `t` the world's time in s, `camera` the low camera, `time` day, dusk or night (the trails show by palette.js TIMES; the lamp dots always, in the time's colour). */
    update(poses, t, camera, time = "night") {
      const L = timeLook(time), lamp = lamps[time] ?? lamps.day;
      let n = 0, m = 0;
      for (const a of poses) {
        if (a.ped || a.crashed || a.x == null || a.kind === "rigcab") continue;   // the rig's cab (slice 34): its tail lamps are under the trailer, which draws the rig's trail
        let h = hist.get(a.id);
        if (!h) { h = []; hist.set(a.id, h); }
        if (!h.length || t > h[h.length - 1].t) h.push({ t, x: a.x, y: a.y, z: a.z ?? 0 });
        while (h.length > 2 && h[1].t < t - RASTER.trailS - 0.1) h.shift();
        seen.set(a.id, t);
        const hd = ((a.heading ?? 0) * Math.PI) / 180, c = Math.cos(hd), s = Math.sin(hd), L = a.length ?? 4.5, W = a.width ?? 1.8;
        const k = a.brakeLamp ? 1.5 : 1;
        if (!a.player && !a.trailer) for (const side of [-1, 1]) {   // the dots; the player's own lamps sit just ahead of the camera and need none
          if (m >= MAX) break;
          dotPos.set([a.x - c * (L / 2) - s * side * ((W - 0.7) / 2), (a.z ?? 0) + LAMP_Y, a.y - s * (L / 2) + c * side * ((W - 0.7) / 2)], m * 3);
          dotCol.set([lamp.r * k, lamp.g * k, lamp.b * k], m * 3);
          m++;
        }
        if (!L.trails) continue;
        const back = wasAt(h, t, a.player || a.trailer ? RASTER.trailS / 2 : RASTER.trailS);   // the rig's trailer is the player's own too
        if (!back) continue;
        const dx = back.x - a.x, dy = back.y - a.y, dz = back.z - (a.z ?? 0);
        if (dx * dx + dy * dy < 0.25) continue;   // under half a metre: standing, or nearly
        for (const side of [-1, 1]) {
          if (n >= MAX) break;
          const lx = a.x - c * (L / 2) - s * side * ((W - 0.7) / 2), ly = a.y - s * (L / 2) + c * side * ((W - 0.7) / 2), lz = (a.z ?? 0) + LAMP_Y;
          A.set(lx, lz, ly); B.set(lx + dx, lz + dz, ly + dy);
          E.subVectors(B, A); V.subVectors(camera.position, A);
          S.crossVectors(E, V); if (S.lengthSq() < 1e-9) continue;
          S.normalize().multiplyScalar(HALF_W);
          const o = n * 12;
          pos.set([A.x - S.x, A.y - S.y, A.z - S.z, A.x + S.x, A.y + S.y, A.z + S.z, B.x - S.x, B.y - S.y, B.z - S.z, B.x + S.x, B.y + S.y, B.z + S.z], o);
          col.set([red.r * k, red.g * k, red.b * k, red.r * k, red.g * k, red.b * k, 0, 0, 0, 0, 0, 0], o);
          n++;
        }
      }
      for (const [id, at] of seen) if (t - at > KEEP_S || at > t) { seen.delete(id); hist.delete(id); }
      geo.setDrawRange(0, n * 6);
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      dotGeo.setDrawRange(0, m);
      dotGeo.attributes.position.needsUpdate = true; dotGeo.attributes.color.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); dotGeo.dispose(); dotMat.dispose(); },
  };
}
