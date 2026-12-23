/* =====================================================================
   THE REAR-VIEW MIRROR, DRAWN (game/mirror.js has the strip and the view). The scene is drawn into a small target through a camera looking back, then laid on the screen in the strip, flipped left for right
   as a mirror is, by a quad whose texture runs the other way. The shadow map is the main picture's (not drawn again), and three's own fog stands at the main picture's haze for the mirror's drawing and is put
   back after. Made the first time a frame asks for it (three/stage.js).
   ===================================================================== */
import * as THREE from "three";

/* A renderer that can draw the mirror: a real one; a check's stand-in for the GPU (verify-pause, verify-freelook) has none of these, and the mirror is left out there. */
export const canMirror = (r) => ["getPixelRatio", "getRenderTarget", "setRenderTarget", "setScissor", "setScissorTest", "setViewport"].every((k) => typeof r?.[k] === "function");

/* The mirror's camera for a view `m` (game/mirror.js mirrorView) and its strip `rect`: the sim's (x, y, z up) is three's (x, z, y). */
export function aimMirror(cam, m, rect) {
  cam.fov = m.fov; cam.aspect = rect.w / rect.h; cam.far = m.far;
  cam.position.set(m.from.x, m.from.z, m.from.y); cam.up.set(0, 1, 0); cam.lookAt(m.to.x, m.to.z, m.to.y);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  return cam;
}

/* THE MIRROR IS REDRAWN EVERY OTHER FRAME (23 December: with it on, GitHub's browser counted about twice main's draws a frame upright). Between, its strip shows the picture it drew a frame before: at
   60 frames a second the view behind is 1/30 s old, too little to see in a strip 44 px tall [invented]. */
export const MIRROR_EVERY = 2;

export function newMirror(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1);
  const cam = new THREE.PerspectiveCamera(16, 4, 0.5, 300);
  const tex = target.texture;
  tex.repeat.set(-1, 1); tex.offset.set(1, 0);   // the flip: u runs 1 to 0 across the strip
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false }));
  const flat = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  flat.add(quad);
  return {
    /* `m` = { rect: { x, y, w, h } in CSS px from the top left, from, to (the sim's frame), fov, far, fog: { near, far } }; `size` the canvas in CSS px; `fresh`: draw the view behind into the strip's
       picture this frame (MIRROR_EVERY), or show the one drawn before. A strip of a new size is always drawn afresh. */
    render(scene, m, size, fresh = true) {
      const { rect } = m;
      if (rect.w < 1 || rect.h < 1) return;
      const pr = renderer.getPixelRatio(), tw = Math.max(1, Math.round(rect.w * pr)), th = Math.max(1, Math.round(rect.h * pr));
      if (target.width !== tw || target.height !== th) { target.setSize(tw, th); fresh = true; }
      if (fresh) this.draw(scene, m, rect);
      const y = size.h - rect.y - rect.h;   // three's viewport counts from the bottom
      const clear = renderer.autoClear;
      renderer.autoClear = false; renderer.setScissorTest(true); renderer.setScissor(rect.x, y, rect.w, rect.h); renderer.setViewport(rect.x, y, rect.w, rect.h);
      renderer.render(flat, ortho);
      renderer.setScissorTest(false); renderer.setViewport(0, 0, size.w, size.h); renderer.autoClear = clear;
    },
    /* The view behind, drawn into the strip's picture. */
    draw(scene, m, rect) {
      aimMirror(cam, m, rect);
      const fog = scene.fog, fogNear = fog?.near, fogFar = fog?.far, shadows = renderer.shadowMap.autoUpdate, clear = renderer.autoClear, was = renderer.getRenderTarget();
      if (fog && m.fog) { fog.near = m.fog.near; fog.far = m.fog.far; }
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target); renderer.autoClear = true; renderer.render(scene, cam);
      renderer.setRenderTarget(was);
      renderer.shadowMap.autoUpdate = shadows;
      if (fog && m.fog) { fog.near = fogNear; fog.far = fogFar; }
      renderer.autoClear = clear;
    },
    camera: cam,
    /* Aim the camera for this frame's view (three/stage.js does it before the fleet and the scenery pick what is drawn, so the mirror's camera is among their eyes). */
    aim(m) { return aimMirror(cam, m, m.rect); },
    texture: tex,   // for a check: the flip is its repeat and offset
    dispose() { target.dispose(); quad.geometry.dispose(); quad.material.dispose(); },
  };
}
