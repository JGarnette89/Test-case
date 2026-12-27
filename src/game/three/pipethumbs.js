/* THE SHELF'S PICTURES (Workbench.jsx): each exhaust part drawn once, on its own, to a small image. One renderer for all, freed after. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildPipe } from "./exhaustparts.js";
import { PIPES } from "../exhaust.js";

export function pipeThumbs(carId = "citycar", w = 300, h = 200, renderer = null) {   // each as it is made for this car
  let r; const canvas = renderer ? null : document.createElement("canvas");
  if (canvas) { canvas.width = w; canvas.height = h; }
  try { r = renderer ?? new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return {}; }
  r.setPixelRatio(1); r.setSize(w, h, false); r.setClearColor(0x000000, 0); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const p = new THREE.PMREMGenerator(r), env = p.fromScene(new RoomEnvironment(), 0.03), sc = new THREE.Scene(); sc.environment = env.texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-1, 3, 2); sc.add(key);
  const cam = new THREE.PerspectiveCamera(22, w / h, 0.05, 30), out = {}, box = new THREE.Box3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  for (const { id, section } of PIPES) {
    const g = buildPipe(id, carId); if (!g) continue; sc.add(g); box.setFromObject(g); box.getCenter(c);
    const dir = section === "header" ? new THREE.Vector3(-0.35, 0.3, 1) : new THREE.Vector3(-0.75, 0.55, 0.8); dir.normalize();
    cam.position.copy(c).addScaledVector(dir, 4); cam.lookAt(c); cam.updateMatrixWorld();
    let x = 0, y = 0; for (let k = 0; k < 8; k++) { q.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(cam); x = Math.max(x, Math.abs(q.x)); y = Math.max(y, Math.abs(q.y)); }
    cam.zoom = 0.97 / Math.max(x, y); cam.updateProjectionMatrix();
    r.render(sc, cam); if (canvas) out[id] = canvas.toDataURL("image/png"); else out[id] = renderer.snap?.(id);
    cam.zoom = 1; cam.updateProjectionMatrix(); sc.remove(g); g.traverse((o) => o.geometry?.dispose());
  }
  env.dispose(); p.dispose(); if (!renderer) { r.dispose(); r.forceContextLoss?.(); }
  return out;
}
