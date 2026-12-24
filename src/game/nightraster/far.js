/* =====================================================================
   NIGHT RASTER's FAR TRAFFIC (Jay, 14 December, with a screenshot: "how things appear on the horizon. We quickly lose the ability to see separate cars clearly"). At 240 px across, a car 250 m
   ahead is two or three pixels wide, too few to read as a car, and its red lamps ran into the red and amber reflector dots along the road's edges. So a car narrower than RASTER.farBelow px on the
   small picture is drawn as a stand-in: a little car of pixels at least RASTER.farMin px wide, in its own paint, with a roof, a body, two lamps at its outer corners and a dark bumper. The post pass
   (post.js) draws its outline round it like any car's, so a bunch far ahead is a row of separate little cars. Nearer, the stand-in is not drawn and the car's own body shows.
   The stand-in is one point a vehicle, drawn at the vehicle's middle, pulled towards the camera by half its length so the body behind it never covers it and a nearer car always does.
   The sums the shader does are here in JS as well (widthPx, standInSize, standInCell), so the check reads them. Drawing only; the poses are actorsOf's.
   ===================================================================== */
import * as THREE from "three";
import { RASTER, timeLook, baseTime } from "./palette.js";
import { paintOf } from "../three/actors.js";
import { CAR_HAZE, GONE } from "../three/farland.js";

const MAX = 120;              // vehicles drawn at most [instrument: the busiest wave is 60 cars]
const HEAD = "#fff1c8";       // a car coming towards the camera shows its head lamps [invented]
const PULL = 0.3;             // m past the vehicle's half length the stand-in is pulled towards the camera [invented; instrument]

/* How many px of the small picture a vehicle `w` m wide is, `dist` m ahead (along the view), through a camera of `fovDeg` vertical, on a picture `resY` px high. Pure. */
export const widthPx = (w, dist, fovDeg, resY) => (w * resY) / (2 * Math.tan((fovDeg * Math.PI) / 360) * Math.max(dist, 1e-6));

/* The stand-in's width in px for a vehicle `wpx` px wide, or 0 when its own body is big enough to read. Pure; the shader's sum. */
export const standInSize = (wpx) => (wpx >= RASTER.farBelow ? 0 : Math.min(RASTER.farMax, Math.max(RASTER.farMin, Math.ceil(wpx) + 1)));

/* What cell (x, y) of an `n` px stand-in shows, counted from its top left: "off", "paint", "lamp" or "bumper". The top row is empty, so a car is a little wider than it is tall. Pure; the shader's sum. */
export function standInCell(x, y, n) {
  const r = y - 1, rows = n - 1, edge = x === 0 || x === n - 1;
  if (r < 0) return "off";
  if (r === 0) return edge ? "off" : "paint";            // the roof, its corners rounded off
  if (r === rows - 1) return "bumper";                     // the bottom row: bumper and the shadow under it
  if (r === rows - 2 && edge) return "lamp";               // the lamps, at the outer corners, just above the bumper
  return "paint";
}

/* A light trail's strength `dist` m from the camera: full to RASTER.trailFull, none past RASTER.trailGone, smooth between. Pure. */
export function trailFade(dist) {
  const u = Math.min(1, Math.max(0, (dist - RASTER.trailFull) / (RASTER.trailGone - RASTER.trailFull)));
  return 1 - u * u * (3 - 2 * u);
}

const VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec3 aLamp;
attribute vec2 aSize;
uniform float resY, below, nMin, nMax, gone;
uniform vec2 uCar;
varying vec3 vCol;
varying vec3 vLamp;
varying float vN;
void main() {
  vCol = aCol; vLamp = aLamp;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xyz += normalize(-mv.xyz) * aSize.y;
  vec4 clip = projectionMatrix * mv;
  float wpx = aSize.x * projectionMatrix[1][1] * resY * 0.5 / max(clip.w, 1e-6);
  vN = wpx >= below ? 0.0 : clamp(ceil(wpx) + 1.0, nMin, nMax);
  float q = clamp((clip.w - uCar.x) / (uCar.y - uCar.x), 0.0, 1.0);   // where the land shows past the traffic's haze (farland.js), a car grows from a dot; elsewhere the haze hides it, and q is 0
  if (vN > 0.0) vN = q >= 1.0 ? 0.0 : max(1.0, floor(vN * (1.0 - smoothstep(gone, 1.0, q)) + 0.5));
  gl_PointSize = vN;
  gl_Position = vN > 0.0 ? clip : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float spriteAlpha, markAlpha;
varying vec3 vCol;
varying vec3 vLamp;
varying float vN;
void main() {
  vec2 c = floor(gl_PointCoord * vN);
  if (vN < 3.5) { gl_FragColor = vec4(c.y > vN - 1.5 && vN > 1.5 ? vCol * 0.45 : vCol, spriteAlpha); return; }
  float r = c.y - 1.0, rows = vN - 1.0;
  bool edge = c.x < 0.5 || c.x > vN - 1.5;
  if (r < 0.0 || (r < 0.5 && edge)) discard;
  if (r > rows - 1.5) gl_FragColor = vec4(vCol * 0.35, spriteAlpha);
  else if (r > rows - 2.5 && edge) gl_FragColor = vec4(vLamp, markAlpha);
  else gl_FragColor = vec4(vCol, spriteAlpha);
}`;

export function newFarCars(scene) {
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), lamp = new Float32Array(MAX * 3), size = new Float32Array(MAX * 2);
  const geo = new THREE.BufferGeometry(), dyn = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", dyn(pos, 3)); geo.setAttribute("aCol", dyn(col, 3)); geo.setAttribute("aLamp", dyn(lamp, 3)); geo.setAttribute("aSize", dyn(size, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      resY: { value: 240 }, below: { value: RASTER.farBelow }, nMin: { value: RASTER.farMin }, nMax: { value: RASTER.farMax },
      spriteAlpha: { value: RASTER.spriteAlpha }, markAlpha: { value: RASTER.markAlpha }, uCar: CAR_HAZE.uCar, gone: { value: GONE },
    },
    vertexShader: VERT, fragmentShader: FRAG, blending: THREE.NoBlending, toneMapped: false, fog: false,
  });
  mat.userData.rasterResY = true;   // post.js sets resY to the small picture's height
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  const C = new THREE.Color(), lamps = {
    night: new THREE.Color(timeLook("night").lamp).multiplyScalar(2.2), dusk: new THREE.Color(timeLook("dusk").lamp).multiplyScalar(1.8), day: new THREE.Color(timeLook("day").lamp),
  }, head = new THREE.Color(HEAD);

  return {
    points,
    /* One frame: `poses` actorsOf's, `camera` the low camera, `time` day, dusk or night. Every other vehicle gets a stand-in; the shader draws only those far enough to need one. */
    update(poses, camera, time = "night") {
      const tail = lamps[baseTime(time)] ?? lamps.day, cx = camera.position.x, cz = camera.position.z;
      let n = 0;
      for (const a of poses) {
        if (n >= MAX) break;
        if (a.ped || a.player || a.trailer || a.kind === "rigcab" || a.x == null) continue;   // the rig's cab and trailer (the truck work) are the player's own
        const hd = ((a.heading ?? 0) * Math.PI) / 180, L = a.length ?? 4.5, W = a.width ?? 1.8, H = a.height ?? 1.45;
        const facing = Math.cos(hd) * (cx - a.x) + Math.sin(hd) * (cz - a.y) > 0;   // the camera is ahead of it: its front shows
        pos.set([a.x, (a.z ?? 0) + H / 2, a.y], n * 3);
        C.set(paintOf(a)); col.set([C.r, C.g, C.b], n * 3);
        const lc = facing ? head : tail, k = !facing && a.brakeLamp ? 1.5 : 1;
        lamp.set([lc.r * k, lc.g * k, lc.b * k], n * 3);
        size.set([W, L / 2 + PULL], n * 2);
        n++;
      }
      geo.setDrawRange(0, n);
      for (const k of ["position", "aCol", "aLamp", "aSize"]) geo.attributes[k].needsUpdate = true;
    },
    dispose() { scene.remove(points); geo.dispose(); mat.dispose(); },
  };
}
