/* =====================================================================
   DASHCAM (Jay, 20 December: "Would it be possible to make a render mode where it looks like a dashcam footage?"). Endless, the low camera and the 3D look only: the third choice of the car screen's Look button,
   after Night Raster and smooth 3D.

   THE CAMERA: at the driver's eye in the driver's seat, fixed to the car, so it turns with the car's own heading and not the chase camera's eased one, and rides a pothole's jolt whole. The player's own
   car is not drawn while the camera stands inside its body (the camera rising out after a crash puts it outside again); in its place is THE COCKPIT (three/cockpit.js; Jay, 20 December: "more of a cockpit
   view with a dashcam filter on top ... More interior"): the dashboard, the wheel, the pillars, the mirror and the hood in the car's paint, shown while the camera looks ahead from the seat. The lens is wide: the picture keeps DASH.hFov degrees across
   where the screen's height allows, and DASH.vFovMax up and down at most, so a phone held upright still gets a wide view. The haze is lowcam.js's, measured through this lens, so it never hides a car the player
   must brake for.
   THE PICTURE (three/dashpost.js, one pass over the scene drawn into a smaller target, the cockpit with it): the wide-angle bulge (barrel: the middle magnified, the corners where they were),
   soft and a little washed out, grain (more at night), glare round bright lamps, darker corners, a colour fringe toward the edges.
   THE STAMP (HighwayRun.js draws it on the canvas): the date and the time from the device's clock, the speed, a blinking REC.

   Pure, no three, no React: the numbers live here in ONE place, and a check reads them. Every number [invented, for Jay] unless marked.
   ===================================================================== */
import { soundRect } from "./sound.js";
import { isRig } from "./cars.js";
import { RIG } from "../sim/rig.js";

/* The camera at the driver's eye: `up` m over the car's ground, `back` m behind the car's centre (negative: ahead of it), `side` m left of its middle (the driver's seat; North American cars), looking at the
   ground `look` m ahead; `near` m is the nearest it draws, so the wheel half a metre away is not cut. The fov is set per screen (dashFov). */
export const DASH_CAM = Object.freeze({ up: 1.15, back: 0.3, side: 0.37, look: 25, near: 0.08 });
/* The truck's: in the cab, whose nose is 3.25 m ahead of its centre and whose roof is 3.6 m up [D: rig.js tractor]. */
export const DASH_RIG = Object.freeze({ up: 2.6, back: -1.6, side: 0.55, look: 25, near: 0.08 });

export const DASH = Object.freeze({
  hFov: 100,        // degrees across the picture, before the bulge, where the height allows
  vFovMax: 112,     // degrees up and down at most: past this a flat lens stretches the top and foot too far
  scale: 0.7,       // the scene is drawn at this share of the screen's own pixels and blown up, soft as a dashcam's video
  barrel: 0.45,     // the bulge: a point r from the middle is drawn from r (1 + barrel r^2) / (1 + barrel rMax^2) of the scene (r in the picture's height, rMax the corner's)
  grain: { day: 0.035, dusk: 0.055, night: 0.085 },   // the grain's strength, by the time of day
  glare: { day: 0.18, dusk: 0.6, night: 1.0 },        // the glare round a lamp, by the time of day
  glareCut: 0.78,   // a pixel brighter than this (its luminance, 0 to 1) throws glare
  vignette: 0.42,   // how much the corners darken
  fringe: 0.0035,   // the colour fringe at the corners, a share of the screen
  saturation: 0.82, // colour kept
  lift: 0.035,      // the blacks lifted, as a cheap sensor's are
  tint: [0.97, 1.0, 0.96],   // a faint green cast
  shake: 0.012,     // m: the camera's vibration at 100 km/h, more with speed
  band: 16 / 9,     // UPRIGHT (Jay, 20 December: "much better in landscape than portrait", then "Try it"): on a screen taller than wide the picture is a band this wide for its height, as a dashcam's video is, across the middle
});

/* The vertical fov, degrees, for a screen `w` by `h`: DASH.hFov across where that fits under DASH.vFovMax up and down. */
export function dashFov(w, h) {
  const aspect = w > 0 && h > 0 ? w / h : 1, half = (DASH.hFov * Math.PI) / 360;
  const v = (2 * Math.atan(Math.tan(half) / aspect) * 180) / Math.PI;
  return Math.min(DASH.vFovMax, v);
}
/* THE BAND on a screen held upright: { y, h } in px from the top, the picture's own height and where it starts, centred; null on a screen as wide as it is tall or wider (the picture fills it). */
export function dashBand(w, h) {
  if (!(w > 0 && h > 0) || w >= h) return null;
  const bh = Math.min(h, Math.round(w / DASH.band));
  return { y: Math.round((h - bh) / 2), h: bh };
}
/* The lens for a vehicle on a screen: the camera's place, and the fov. `h` is the picture's height: the band's, upright. */
export const dashLensFor = (id, w, h) => ({ ...(id != null && isRig(id) ? DASH_RIG : DASH_CAM), fov: dashFov(w, h) });

/* The player's body, for "is the camera inside it": half its length, its height and its width [D: the car is 4.5 by 1.8 m (lowcam.js HALF_LEN, SCOPE-endless-vehicles.md), 1.5 m covers every car's roof; the truck's cab, rig.js]. */
const BODY = Object.freeze({ car: { half: 2.25, height: 1.5, width: 1.8 }, rig: { half: RIG.tractor.length / 2, height: RIG.tractor.height, width: RIG.tractor.width } });
const bodyOf = (id) => (id != null && isRig(id) ? BODY.rig : BODY.car);
/* Is the camera of `lens` inside the vehicle's body? Then the player's own car is not drawn. A lens turned to look back stands the same distance the other way, so only the distance counts. */
export function insideBody(id, lens) {
  const b = bodyOf(id);
  return Math.abs(lens.back) < b.half && lens.up < b.height;
}

/* THE COCKPIT's measures for a vehicle seen through `lens` (three/cockpit.js): the eye to the nose, the body's width, the seat's offset; `paint` is the car's colour. Shown only while the camera is in the
   body looking ahead: a glance more than COCKPIT_YAW degrees aside, or the watch, takes it away (the camera has left the seat, or turned in it, and the cockpit is not drawn round). */
export const COCKPIT_YAW = 15;
export function cockpitFor(id, lens, paint) {
  const b = bodyOf(id);
  return { paint, reach: b.half + lens.back, width: b.width, side: lens.side ?? 0 };
}
export const cockpitShown = (id, lens, yaw, watching) => !watching && Math.abs(yaw) < COCKPIT_YAW && insideBody(id, lens);

/* The camera's vibration this moment, m up or down: a small shake that grows with speed `v` (m/s), from the time `t` (s). Two sines that never line up, so it never reads as a beat. */
export function shakeAt(t, v) {
  const k = DASH.shake * Math.min(2, Math.max(0, v) / 27.78);
  return k * (0.6 * Math.sin(t * 61.3) + 0.4 * Math.sin(t * 97.1 + 1.3));
}

/* THE BULGE, as the pass does it (three/dashpost.js holds the same sum in GLSL): a point of the picture at (x, y), each 0 to 1, is drawn from this point of the scene. `aspect` is w / h. */
export function bend(x, y, aspect, k = DASH.barrel) {
  const cx = (x - 0.5) * aspect, cy = y - 0.5, r2 = cx * cx + cy * cy, rm2 = 0.25 * (aspect * aspect + 1);
  const f = (1 + k * r2) / (1 + k * rm2);
  return [0.5 + (cx * f) / aspect, 0.5 + cy * f];
}


/* THE STAMP: two lines, the date and time from `d` (a Date, the device's own clock and zone) and the speed. */
const two = (n) => String(n).padStart(2, "0");
export function stampLines(d, kmh) {
  const date = `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())}`, time = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  return [`${date} ${time}`, `${String(Math.max(0, Math.min(999, Math.round(kmh)))).padStart(3, "0")} KM/H`];
}
/* The REC dot: on for the first 600 ms of every second. */
export const recOn = (ms) => ms % 1000 < 600;

/* THE LOOK BUTTON's four choices, in the order a press walks them: Night Raster, 16-bit (sixteen/, Jay's pick of 24 December), smooth 3D, Dashcam. `raster`, `sixteen` and `dash` are the three stored switches. */
export const lookOf = (raster, dash, sixteen = false) => (raster ? "raster" : sixteen ? "sixteen" : dash ? "dashcam" : "smooth");   // Night Raster wins when both are stored on, as the run does (HighwayRun.js)
export const LOOK_LABEL = Object.freeze({ raster: "Night Raster", sixteen: "16-bit", paper: "Paper", smooth: "smooth 3D", dashcam: "Dashcam" });
/* THE LOOK, CHANGED ON THE PAUSE SCREEN (Jay, 30 December: "I can't change the renderer in the police test, add this to a menu"): at the top left, level with the sound's button; each tap is the next look, and the run goes on in it, still paused.
   The garage's Road screen has the same choice, with pictures (menu/Menu.jsx). */
export const lookPickRect = (size) => { const s = soundRect(size); return { kind: "look", x: 12, y: s.y, w: Math.min(200, s.x - 20), h: s.h }; };
export const lookPickLabel = (look) => `Look: ${LOOK_LABEL[look]}`;
export function nextLook(look) {
  if (look === "raster") return { raster: false, sixteen: true, dash: false };
  if (look === "sixteen") return { raster: false, sixteen: false, dash: false, paper: true };   // TEST ONLY: the paper look in the walk
  if (look === "paper") return { raster: false, sixteen: false, dash: false };
  if (look === "smooth") return { raster: false, sixteen: false, dash: true };
  return { raster: true, sixteen: false, dash: false };
}
