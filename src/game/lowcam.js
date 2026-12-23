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
import { CARS, STEEPEST, inputsOf, isRig, carIn, T_REACT } from "./cars.js";
import { tiresOf } from "./tires.js";
import { weatherOf } from "./conditions.js";
import { RIG } from "../sim/rig.js";

/* SLICE 32 (Jay, 9 December: "Low cam as default, need a FoV change to let the user see slightly more to the left, right and behind"; "go with the planned numbers"): 60, 2.5, 7 became 72, 3, 9. On a 412 x 915 phone held upright that is
   36 degrees across instead of 29; 3.0 m either side level with the car instead of 1.9; 9.5 m either side 20 m ahead instead of 7.0; the ground seen to 5.7 m behind the car's centre instead of 3.5 [D: pinhole geometry, the screen's aspect]. */
export const LOW_CAM = Object.freeze({ fov: 72, up: 3, back: 9, look: 20 });   // [Jay: the planned numbers, 9 December]
/* SLICE 34, THE RIG'S CAMERA [invented, for Jay]: with LOW_CAM the camera would sit inside the 4.1 m trailer (it reaches 17 m behind the cab's centre). So the rig's camera is high and far back, and sees over the trailer's
   top to the road LOOK m ahead of the cab: the sight line from (-back, up) to (look, 0) clears the trailer's top (4.1 m) at the trailer's front (0.75 m behind the cab's centre) because 10 x 20.75 / 44 = 4.7 > 4.1 [D:
   rig.js's lengths]. Same fov and look as the car's. Edit RIG_CAM to change it.
   PULLED BACK (Jay, 14 December, after playing it: "Truck cam is too close, need to be able to see the whole vehicle"): 10 up and 24 back put the camera 7 m behind the trailer's tail, and the frame's lower edge cut the
   tail and its wheels off. At 13 up and 36 back the tail's foot is 34 degrees below the horizontal, inside the frame's 49 (the pitch 13 plus half the fov 36), and the cab's roof still shows over the trailer (the sight line
   to the cab's nose passes 4.6 m up at the trailer's front, over its 4.1) [D: rig.js's lengths; checked in verify-truck section 6]. */
export const RIG_CAM = Object.freeze({ fov: 72, up: 13, back: 36, look: 20 });
export const lowCamFor = (id) => (id != null && isRig(id) ? RIG_CAM : LOW_CAM);
export const HAZE_LEN = 180;      // m from the haze's start to where it is total [invented, for Jay: the spec's]
export const SIGHT_MARGIN = 20;   // m past the haze's end that new traffic is placed [invented: the spec's]
export { T_REACT };
const HALF_LEN = 2.25;            // m: half the player's 4.5 m car; the stopped car's near end is what appears first [instrument]
const LEVEL = { length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6 };

/* The camera's downward pitch, radians: from its height to the ground point LOOK ahead of the car. */
export const lowPitch = (cam = LOW_CAM) => Math.atan2(cam.up, cam.back + cam.look);
/* The view depth (three's fog is measured along the camera's axis) of the ground point `d` m ahead of the car. */
export const fogDepth = (d, p = lowPitch(), cam = LOW_CAM) => (d + cam.back) * Math.cos(p) + cam.up * Math.sin(p);

/* The distance (m) the car travels from the moment the stopped car appears: speed held T_REACT s, then full brake with the car's own inputs, to rest [D: the stepped sim]. `grade`: on that hill, level when not given. */
export function stopDistance(car, v0 = car.top, grade = 0) {
  const FLAT = grade ? { ...LEVEL, gradeAt: () => grade } : LEVEL;
  let me = { ...newPlayer(0, 0, 0), v: v0 };
  for (let i = 0; i < Math.round(T_REACT / DT); i++) { me = stepPlayerOn(me, { steer: 0, slider: 0, assist: 0, ...inputsOf(car, v0) }, FLAT, DT); me = { ...me, v: v0 }; }
  for (let n = 0; me.v > 0.01 && n < 4000; n++) me = stepPlayerOn(me, { steer: 0, slider: -1, assist: 0, ...inputsOf(car, me.v) }, FLAT, DT);
  return me.s;
}

const cache = new Map();
/* Where the haze starts and ends, metres ahead of the car, for a car id.
   IN THE RUN'S WEATHER (conditions.js, Jay 17 December; absent or clear, exactly as before): the start is the same bar with the car braking as the weather lets it (cars.js carIn), so the haze never hides
   a car the player must brake for, in snow either; the haze's length is HAZE_LEN times the weather's `haze`, so rain, snow and fog close in sooner beyond it.
   `car` is the car as driven when it is upgraded (upgrades.js tunedCar: better brakes move its stop), cars.js's own otherwise. */
export function hazeFor(id, weather = null, car = CARS[id]) {
  const W = weatherOf(weather), ck = `${id}|${weather ?? "clear"}${car === CARS[id] ? "" : `|${car.top}|${car.brake}|${tiresOf(car)}`}`;
  let h = cache.get(ck);
  /* the rig (slice 34): its cab's nose is 3.25 m ahead of its centre, not the car's 2.25, so the haze starts that much further out */
  if (!h) { const start = Math.ceil((stopDistance(carIn(car, weather)) + HALF_LEN + (isRig(id) ? RIG.tractor.length / 2 - HALF_LEN : 0)) / 5) * 5; h = Object.freeze({ start, end: start + Math.round(HAZE_LEN * W.haze) }); cache.set(ck, h); }
  return h;
}
/* FASTER THAN ITS TOP, DOWNHILL (cars.js `down`): the car needs more road to stop than the haze above was measured for, so the haze's start moves out with the speed and its end stays where it is: new traffic is placed beyond
   the end as before, and every other rule about it holds. The start is what the stop needs on the steepest hill, from the stepped sim at the top and at `down` and a straight line between them: above V_REF the brake
   grows with the speed, so the stop is that line already [M, tools/verify-climbs.mjs 9]. Below the top the haze is hazeFor's own wherever that is farther. */
const lines = new Map();
export function hazeAt(id, weather = null, car = CARS[id], v = 0) {
  const h = hazeFor(id, weather, car), ck = `${id}|${weather ?? "clear"}|${car.top}|${car.brake}|${tiresOf(car)}`;
  let L = lines.get(ck);
  if (!L) { const c = carIn(car, weather), nose = isRig(id) ? RIG.tractor.length / 2 : HALF_LEN; L = { top: stopDistance(c, c.top, -STEEPEST) + nose, down: stopDistance({ ...c, down: car.down }, car.down, -STEEPEST) + nose }; lines.set(ck, L); }
  const start = L.top + ((v - car.top) / (car.down - car.top)) * (L.down - L.top);
  return start > h.start ? { start, end: h.end } : h;
}
/* The fog's near and far in three's units (depth from the camera) for a car id, `v` the car's speed now (m/s). */
export const lowFog = (id, weather = null, car, v = 0) => fogFor(id, lowCamFor(id), weather, car, v);
/* The same haze seen through another lens (watch.js: the camera risen and pulled back after a crash): the haze stays where it is on the road, so its depths from the camera are measured again. */
export const fogFor = (id, cam, weather = null, car, v = 0) => { const h = hazeAt(id, weather, car, v), p = lowPitch(cam); return { near: fogDepth(h.start, p, cam), far: fogDepth(h.end, p, cam) }; };
/* The distance beyond which new traffic is placed (world.shapeSight) with the low camera. */
export const lowSightFor = (id, weather = null, car) => hazeFor(id, weather, car).end + SIGHT_MARGIN;
