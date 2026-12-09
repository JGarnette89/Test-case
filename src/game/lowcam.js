/* =====================================================================
   THE LOW CHASE CAMERA, A TEST (slice 30; Jay, 8 December: "how low of a chase cam can we get? Low enough to show a horizon even?"). Endless and the 3D look only, behind a switch on the car choice, ON by default since slice 32 (Jay, 9 December).
   Pure, no three, no React: the numbers Jay may want to change live here in ONE place, and the haze is derived from each car's own braking.

   THE CAMERA [invented, for Jay]: a perspective camera, LOW_CAM.fov degrees vertically, LOW_CAM.up m above the car's ground and LOW_CAM.back m behind it, looking at the point LOW_CAM.look m ahead of the CAR on the ground, following
   the car's heading as eased as the chase camera eases it. Edit LOW_CAM and nothing else to change the picture.

   THE HAZE [D: from the game's own braking; the 180 m and the 20 m are invented, for Jay]: three's linear fog in the sky's colour. It starts no nearer than the distance the car needs to stop from its TOP (slice 29's bar:
   0.75 s of reaction holding speed, then the car's full brake through stepPlayerOn) plus half the stopped car's length, so it never hides a car the player has to brake for, rounded up to 5 m; it ends HAZE_LEN beyond.
   New traffic is placed beyond the haze's end plus SIGHT_MARGIN, so no car appears where the haze is not total.
   ===================================================================== */
import { newPlayer, stepPlayerOn } from "../sim/player.js";
import { DT } from "../sim/crossing.js";
import { CARS, inputsOf } from "./cars.js";

/* SLICE 32 (Jay, 9 December: "Low cam as default, need a FoV change to let the user see slightly more to the left, right and behind"; "go with the planned numbers"): 60, 2.5, 7 became 72, 3, 9. On a 412 x 915 phone held upright that is
   36 degrees across instead of 29; 3.0 m either side level with the car instead of 1.9; 9.5 m either side 20 m ahead instead of 7.0; the ground seen to 5.7 m behind the car's centre instead of 3.5 [D: pinhole geometry, the screen's aspect]. */
export const LOW_CAM = Object.freeze({ fov: 72, up: 3, back: 9, look: 20 });   // [Jay: the planned numbers, 9 December]
export const HAZE_LEN = 180;      // m from the haze's start to where it is total [invented, for Jay: the spec's]
export const SIGHT_MARGIN = 20;   // m past the haze's end that new traffic is placed [invented: the spec's]
export const T_REACT = 0.75;      // s: slice 29's reaction, holding speed [invented, for Jay: the spec's, restated]
const HALF_LEN = 2.25;            // m: half the player's 4.5 m car; the stopped car's near end is what appears first [instrument]
const FLAT = { length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6 };

/* The camera's downward pitch, radians: from its height to the ground point LOOK ahead of the car. */
export const lowPitch = () => Math.atan2(LOW_CAM.up, LOW_CAM.back + LOW_CAM.look);
/* The view depth (three's fog is measured along the camera's axis) of the ground point `d` m ahead of the car. */
export const fogDepth = (d, p = lowPitch()) => (d + LOW_CAM.back) * Math.cos(p) + LOW_CAM.up * Math.sin(p);

/* The distance (m) the car travels from the moment the stopped car appears: speed held T_REACT s, then full brake with the car's own inputs, to rest [D: the stepped sim]. */
export function stopDistance(car, v0 = car.top) {
  let me = { ...newPlayer(0, 0, 0), v: v0 };
  for (let i = 0; i < Math.round(T_REACT / DT); i++) { me = stepPlayerOn(me, { steer: 0, slider: 0, assist: 0, ...inputsOf(car, v0) }, FLAT, DT); me = { ...me, v: v0 }; }
  for (let n = 0; me.v > 0.01 && n < 4000; n++) me = stepPlayerOn(me, { steer: 0, slider: -1, assist: 0, ...inputsOf(car, me.v) }, FLAT, DT);
  return me.s;
}

const cache = new Map();
/* Where the haze starts and ends, metres ahead of the car, for a car id. */
export function hazeFor(id) {
  let h = cache.get(id);
  if (!h) { const start = Math.ceil((stopDistance(CARS[id]) + HALF_LEN) / 5) * 5; h = Object.freeze({ start, end: start + HAZE_LEN }); cache.set(id, h); }
  return h;
}
/* The fog's near and far in three's units (depth from the camera) for a car id. */
export const lowFog = (id) => { const h = hazeFor(id); return { near: fogDepth(h.start), far: fogDepth(h.end) }; };
/* The distance beyond which new traffic is placed (world.shapeSight) with the low camera. */
export const lowSightFor = (id) => hazeFor(id).end + SIGHT_MARGIN;
