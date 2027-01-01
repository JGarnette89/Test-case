/* =====================================================================
   THE 3D CAMERA IS TODAY'S CAMERA (WORK-game-slice16 section 0).

   iso/project.js `viewOf` is an affine map from the world to the screen, so an orthographic Three camera reproduces it exactly, derived and not fitted:

     px = cx + k (u - v)                 u = dx c - dy s,  v = dx s + dy c   (the world turned by `rot` about the camera point)
     py = cy + k ((u + v) g - dz h)      g, h = lensOf(elev)

   so the screen's right is (c - s, -(s + c), 0) / sqrt 2 and its up is (-g (c + s), -g (c - s), h) / n, n = sqrt (2 g^2 + h^2), in the sim's frame, with a
   horizontal scale of sqrt 2 k and a vertical one of n k (the 2:1 look is not a square-pixel view, so the frustum's two extents are set apart; that is the
   whole of the trick). The sim's (x east, y south, z up) is Three's (x, z, y): a swap, which is a mirror, of a left-handed frame, so the result is
   right-handed. The depth axis is the line of sight (1, 1, tz) turned by `rot`, which is the camera's `back`.

   Pure but for Three's own classes: no canvas, so the check runs it in Node.
   ===================================================================== */
import { OrthographicCamera, PerspectiveCamera, Vector3, Matrix4 } from "three";
import { lensOf } from "../../iso/project.js";
import { LOW_CAM } from "../lowcam.js";

/* How far back along the line of sight the camera stands, and the depth range around it [instrument: only the ordering of depths matters, and a map is a few hundred metres across]. */
export const BACK = 600;
const NEAR = 1, FAR = 2400;

export function newCamera() {
  const cam = new OrthographicCamera(-1, 1, 1, -1, NEAR, FAR);
  cam.matrixAutoUpdate = false;
  return cam;
}

/* Set `camera` to the view of one frame. `p` = { k, cam: { x, y, z }, rot, size: { w, h }, centreY = 0.55, elev = 30, offset: { x, y } in px (the shake) }. */
export function applyView(camera, p) {
  const { k, cam, rot = 0, size, centreY = 0.55, elev = 30, offset } = p;
  const { g, h } = lensOf(elev), a = (rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const n = Math.sqrt(2 * g * g + h * h), root2 = Math.SQRT2;
  /* The screen's right and up, in the sim's frame (rx, ry, rz), then in Three's (rx, rz, ry). */
  const R = new Vector3((c - s) / root2, 0, -(s + c) / root2);
  const U = new Vector3((-g * (c + s)) / n, h / n, (-g * (c - s)) / n);
  const B = new Vector3().crossVectors(R, U);
  const ox = offset?.x ?? 0, oy = offset?.y ?? 0;
  /* The frustum: ndc x = (px - w/2) / (w/2) and ndc y = 1 - 2 py / h, with the camera point at py = h * centreY. */
  const hw = size.w / 2 / (k * root2), shiftX = ox / (k * root2);
  const span = size.h / (k * n), mid = (2 * size.h * centreY - size.h) / (k * n), shiftY = oy / (k * n);   // t - b, t + b, and the shake
  camera.left = -hw - shiftX; camera.right = hw - shiftX;
  camera.top = (span + mid) / 2 + shiftY; camera.bottom = (mid - span) / 2 + shiftY;
  camera.updateProjectionMatrix();
  const at = new Vector3(cam.x, cam.z ?? 0, cam.y);
  camera.matrixWorld.makeBasis(R, U, B).setPosition(at.addScaledVector(B, BACK));
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camera.userData.view = { R, U, B };
  return camera;
}

/* Where a world point lands on the canvas through this camera, in pixels: the camera's own answer, for the check and for anything drawn in 2D over the 3D. */
const V = new Vector3(), M = new Matrix4();
export function screenOf(camera, size, x, y, z, out = [0, 0]) {
  V.set(x, z, y).applyMatrix4(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  out[0] = ((V.x + 1) / 2) * size.w; out[1] = ((1 - V.y) / 2) * size.h;
  return out;
}

/* THE LOW CHASE CAMERA (slice 30, lowcam.js LOW_CAM): a perspective camera LOW_CAM.up m above the car and LOW_CAM.back m behind it along its heading, looking at the ground LOW_CAM.look m ahead of the car. `heading` is the car's, in degrees,
   in the sim's frame (forward is (cos, sin) in x, y); `car` is { x, y, z }. Only the Endless screen with the switch on builds one: nothing else constructs a perspective camera. */
export const newLowCamera = () => new PerspectiveCamera(LOW_CAM.fov, 1, 0.5, 1000);
/* `lens` (slice 34): lowcam.js's own numbers for a car, RIG_CAM for the truck; LOW_CAM when absent. */
/* `ground` (the hills, Jay 18 December; three/world.js world.groundAt): the land's height at (x, y). With it the camera looks at the ROAD'S height LOOK m ahead, so it tilts up a climb and down
   over a crest as a driver's eyes do, and it stands `up` m over whichever is higher, the car or the land under the camera, so a sag behind never puts it under the road. Absent, as before. */
export function applyLowView(camera, { car, heading, size, far = 1000, lens = LOW_CAM, ground = null, lean = 0, eye = null }) {   // `eye` (game/arrive.js): the camera stands at { x, y, z } and looks at { tx, ty, tz } instead, both `up` m higher
  if (eye) {
    camera.fov = eye.fov ?? lens.fov; camera.aspect = size.w / size.h; camera.near = 0.5; camera.far = far; camera.up.set(0, 1, 0);
    camera.position.set(eye.x, eye.z + (eye.up ?? 0), eye.y); camera.lookAt(eye.tx, eye.tz + (eye.up ?? 0), eye.ty); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); return camera;
  }
  const a = (heading * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), z = car.z ?? 0;
  const bx = car.x - c * lens.back, by = car.y - s * lens.back, lx = car.x + c * lens.look, ly = car.y + s * lens.look;
  camera.fov = lens.fov; camera.aspect = size.w / size.h; camera.near = lens.near ?? 0.5; camera.far = far;   // `near`: the dashcam's cockpit (game/dashcam.js) is closer than half a metre
  camera.position.set(bx, (ground ? Math.max(z, ground(bx, by)) : z) + lens.up, by);
  camera.up.set(-s * lean, 1, c * lean).normalize();   // `lean` (game/bank.js): how far the picture's right side is down, metres a metre, on a banked bend
  camera.lookAt(lx, ground ? ground(lx, ly) : z, ly);
  if (lens.side) camera.translateX(-lens.side);   // the driver's seat (game/dashcam.js): the eye `side` m left of the car's middle, looking the same way
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  return camera;
}
