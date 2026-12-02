/* =====================================================================
   THE 3D STAGE (WORK-game-slice16 section 1 and 2): a WebGL canvas that sits UNDER Game.jsx's 2D canvas. The 2D canvas stays the one that takes the
   touches and draws the overlays (rings, ghosts, skid marks, badges, the HUD) with the same projector, so the camera here is view.js's, derived from it.

   `createStage(canvas)` returns null where WebGL cannot be had (the caller falls back to the classic look). `stage.setScene(sc)` builds the static world once;
   `stage.frame(p)` is the whole of a frame: the camera, the light, every actor, every lens, one render. Nothing here is React state, and nothing is
   allocated per frame but what three.js itself does.
   The light is the sketch's dusk: a low warm sun with shadows, a cool sky, lit windows, headlamps. Time of day is not a control this slice.
   ===================================================================== */
import * as THREE from "three";
import { newCamera, applyView, BACK } from "./view.js";
import { buildWorld, setLights } from "./world.js";
import { newActors, updateActors } from "./actors.js";

export function hasWebGL() {
  try {
    if (typeof document === "undefined") return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

/* The dusk [invented, from the sketch Jay approved: "That live preview looks great"]. */
/* Three r155 and later light physically (no legacy factor of pi), so the sketch's r128 intensities are scaled up by about pi. */
/* Three r155 and later light physically (no legacy factor of pi): the sketch's r128 intensities (0.75 sky, 2.1 sun) are scaled by about pi. */
const SKY = 0x2b3142, SUN = 0xffc98a, SUN_AT = new THREE.Vector3(-0.55, 0.62, -0.42).normalize();   // from the west-south-west, low
const SHADOW_REACH = 70;   // m about the point the camera looks at [instrument: the frame is a few tens of metres across at the game's zoom]

export function createStage(canvas, { dpr = 2 } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" }); } catch { return null; }
  renderer.setPixelRatio(Math.min(dpr, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  /* The far horizon closes in fog: depth is measured from the camera, which stands BACK from the point it looks at, and the frame is a few tens of metres across [invented, slice 18]. */
  scene.fog = new THREE.Fog(SKY, BACK + 120, BACK + 320);
  const camera = newCamera();
  scene.add(new THREE.HemisphereLight(0x8fa4d0, 0x3a3326, 2.3));
  const sun = new THREE.DirectionalLight(SUN, 5.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 400 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  let world = null, actors = null, w = 0, h = 0;
  const size = { w: 0, h: 0 };
  const api = {
    renderer, scene, camera,
    get world() { return world; },
    get actors() { return actors; },
    setScene(sc) {
      if (world) scene.remove(world.group);
      if (actors) scene.remove(actors.group);
      world = buildWorld(sc);
      scene.add(world.group);
      actors = newActors(scene);
    },
    /* p = { size: { w, h }, k, cam: { x, y, z }, rot, offset, actors, t, lights } */
    frame(p) {
      if (!world) return;
      if (p.size.w !== w || p.size.h !== h) { w = p.size.w; h = p.size.h; renderer.setSize(w, h, false); }
      size.w = w; size.h = h;
      applyView(camera, { k: p.k, cam: p.cam, rot: p.rot, size, offset: p.offset });
      const c = p.cam;
      sun.target.position.set(c.x, c.z ?? 0, c.y);
      sun.position.copy(sun.target.position).addScaledVector(SUN_AT, 160);
      sun.target.updateMatrixWorld();
      updateActors(actors, p.actors, p.t);
      setLights(world, p.t, p.lights);
      renderer.render(scene, camera);
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss(); },
  };
  return api;
}
