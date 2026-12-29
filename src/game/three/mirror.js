/* =====================================================================
   THE REAR-VIEW MIRROR, DRAWN (game/mirror.js has the strip and the view). The scene is drawn into a small target through a camera looking back, then laid on the screen in the strip, flipped left for right
   as a mirror is, by a quad whose texture runs the other way. The shadow map is the main picture's (not drawn again), and three's own fog stands at the main picture's haze for the mirror's drawing and is put
   back after. Made the first time a frame asks for it (three/stage.js).
   ===================================================================== */
import * as THREE from "three";
import { MIRROR } from "../mirror.js";

/* A renderer that can draw the mirror: a real one; a check's stand-in for the GPU (verify-pause, verify-freelook) has none of these, and the mirror is left out there. */
export const canMirror = (r) => ["getPixelRatio", "getRenderTarget", "setRenderTarget", "setScissor", "setScissorTest", "setViewport"].every((k) => typeof r?.[k] === "function");

/* The mirror's camera for a view `m` (game/mirror.js mirrorView) and its strip `rect`: the sim's (x, y, z up) is three's (x, z, y). */
export function aimMirror(cam, m, rect) {
  cam.fov = m.fov; cam.aspect = rect.w / rect.h; cam.far = m.far;
  cam.position.set(m.from.x, m.from.z, m.from.y); { const e = m.lean ?? 0, dx = m.to.x - m.from.x, dy = m.to.y - m.from.y, l = Math.hypot(dx, dy) || 1; cam.up.set(e * dy / l, 1, -e * dx / l).normalize(); }   // `lean` (game/bank.js, stage.js CAM_LEAN): the car's right side down on a banked bend; the lens looks the other way, so its own left
  cam.lookAt(m.to.x, m.to.z, m.to.y);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  return cam;
}

export function newMirror(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1);
  const cam = new THREE.PerspectiveCamera(16, 4, 0.5, 300);
  const tex = target.texture;
  tex.repeat.set(-1, 1); tex.offset.set(1, 0);   // the flip: u runs 1 to 0 across the strip
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false }));
  const flat = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  flat.add(quad);
  let glass = null;   // the 16-bit look's own mirror (sixteen/pass.js glass), where the frame gives one
  let left = 0, last = "";   // frames until its picture is drawn again; the strip it was drawn for
  return {
    /* Whether this frame draws its picture again: every MIRROR.every-th, and at once where the strip has changed or the mirror was away. */
    due(m) { const k = `${m.rect.w},${m.rect.h}`; if (left > 0 && k === last) { left--; return false; } left = MIRROR.every - 1; last = k; return true; },
    stale() { left = 0; },
    /* `m` = { rect: { x, y, w, h } in CSS px from the top left, from, to (the sim's frame), fov, far, fog: { near, far } }; `size` the canvas in CSS px. */
    render(scene, m, size, redraw = true) {   // `redraw`: due's answer
      const { rect } = m;
      if (rect.w < 1 || rect.h < 1) return;
      glass = m.glass ?? null;
      if (redraw) this.draw(scene, m);
      const clear = renderer.autoClear, y = size.h - rect.y - rect.h;   // three's viewport counts from the bottom
      renderer.autoClear = false; renderer.setScissorTest(true); renderer.setScissor(rect.x, y, rect.w, rect.h); renderer.setViewport(rect.x, y, rect.w, rect.h);
      if (glass) glass.show(); else renderer.render(flat, ortho);
      renderer.setScissorTest(false); renderer.setViewport(0, 0, size.w, size.h); renderer.autoClear = clear;
    },
    /* The scene into the target. Its haze closes in a little before the mirror's own far plane, or a tower would be cut off there. */
    draw(scene, m) {
      const { rect } = m, pr = renderer.getPixelRatio(), tw = Math.max(1, Math.round(rect.w * pr)), th = Math.max(1, Math.round(rect.h * pr));
      if (target.width !== tw || target.height !== th) target.setSize(tw, th);
      aimMirror(cam, m, rect);
      const fog = scene.fog, fogNear = fog?.near, fogFar = fog?.far, shadows = renderer.shadowMap.autoUpdate, clear = renderer.autoClear, was = renderer.getRenderTarget();
      if (fog) { const f = m.fog ?? fog; fog.far = Math.min(f.far, m.far * 0.96); fog.near = Math.min(f.near, m.far * 0.5); }
      renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = true;
      if (m.glass) m.glass.draw(scene, cam, { rect, near: Math.min(m.fog?.near ?? 1e6, m.far * 0.5), far: Math.min(m.fog?.far ?? 1e6, m.far * 0.96) });   // the haze as here, but the pass's own
      else { renderer.setRenderTarget(target); renderer.render(scene, cam); }
      renderer.setRenderTarget(was);
      renderer.shadowMap.autoUpdate = shadows;
      if (fog) { fog.near = fogNear; fog.far = fogFar; }
      renderer.autoClear = clear;
    },
    camera: cam,
    /* Aim the camera for this frame's view (three/stage.js does it before the fleet and the scenery pick what is drawn, so the mirror's camera is among their eyes). */
    aim(m) { return aimMirror(cam, m, m.rect); },
    texture: tex,   // for a check: the flip is its repeat and offset
    dispose() { target.dispose(); quad.geometry.dispose(); quad.material.dispose(); },
  };
}
