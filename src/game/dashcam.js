/* =====================================================================
   DASHCAM (Jay, 20 December: "Would it be possible to make a render mode where it looks like a dashcam footage?"). Endless, the low camera and the 3D look only: the third choice of the car screen's Look button,
   after Night Raster and smooth 3D.

   THE CAMERA: on the windshield at about the driver's eye, fixed to the car, so it turns with the car's own heading and not the chase camera's eased one, and rides a pothole's jolt whole. The player's own
   car is not drawn while the camera stands inside its body (the rear view and the camera rising out after a crash put it outside again). The lens is wide: the picture keeps DASH.hFov degrees across
   where the screen's height allows, and DASH.vFovMax up and down at most, so a phone held upright still gets a wide view. The haze is lowcam.js's, measured through this lens, so it never hides a car the player
   must brake for.
   THE PICTURE (three/dashpost.js, one pass over the scene drawn into a smaller target): the wide-angle bulge (barrel: the middle magnified, the corners where they were), a dark dashboard edge at the foot,
   soft and a little washed out, grain (more at night), glare round bright lamps, darker corners, a colour fringe toward the edges.
   THE STAMP (HighwayRun.js draws it on the canvas): the date and the time from the device's clock, the speed, a blinking REC.

   Pure, no three, no React: the numbers live here in ONE place, and a check reads them. Every number [invented, for Jay] unless marked.
   ===================================================================== */
import { isRig } from "./cars.js";
import { RIG } from "../sim/rig.js";

/* The camera on the windshield: `up` m over the car's ground, `back` m behind the car's centre (negative: ahead of it), looking at the ground `look` m ahead. The fov is set per screen (dashFov). */
export const DASH_CAM = Object.freeze({ up: 1.2, back: -0.5, look: 25 });
/* The truck's: in the cab, whose nose is 3.25 m ahead of its centre and whose roof is 3.6 m up [D: rig.js tractor]. */
export const DASH_RIG = Object.freeze({ up: 2.6, back: -2.4, look: 25 });

export const DASH = Object.freeze({
  hFov: 100,        // degrees across the picture, before the bulge, where the height allows
  vFovMax: 112,     // degrees up and down at most: past this a flat lens stretches the top and foot too far
  scale: 0.7,       // the scene is drawn at this share of the screen's own pixels and blown up, soft as a dashcam's video
  barrel: 0.45,     // the bulge: a point r from the middle is drawn from r (1 + barrel r^2) / (1 + barrel rMax^2) of the scene (r in the picture's height, rMax the corner's)
  dash: 0.085,      // the dashboard's edge, a share of the screen's height from the foot, at the sides
  dashRise: 0.035,  // and how much higher it is in the middle (a gentle curve)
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

/* The player's body, for "is the camera inside it": half its length and its height [D: the car is 4.5 m long (lowcam.js HALF_LEN), 1.5 m covers every car's roof; the truck's cab, rig.js]. */
const BODY = Object.freeze({ car: { half: 2.25, height: 1.5 }, rig: { half: RIG.tractor.length / 2, height: RIG.tractor.height } });
/* Is the camera of `lens` inside the vehicle's body? Then the player's own car is not drawn. A lens turned to look back stands the same distance the other way, so only the distance counts. */
export function insideBody(id, lens) {
  const b = id != null && isRig(id) ? BODY.rig : BODY.car;
  return Math.abs(lens.back) < b.half && lens.up < b.height;
}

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

/* The dashboard's edge, a share of the screen's height from the foot, at `x` (0 to 1): the pass does the same sum. */
export const dashEdge = (x) => DASH.dash + DASH.dashRise * (1 - (2 * x - 1) ** 2);

/* THE STAMP: two lines, the date and time from `d` (a Date, the device's own clock and zone) and the speed. */
const two = (n) => String(n).padStart(2, "0");
export function stampLines(d, kmh) {
  const date = `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())}`, time = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  return [`${date} ${time}`, `${String(Math.max(0, Math.min(999, Math.round(kmh)))).padStart(3, "0")} KM/H`];
}
/* The REC dot: on for the first 600 ms of every second. */
export const recOn = (ms) => ms % 1000 < 600;

/* THE LOOK BUTTON's three choices, in the order a press walks them: Night Raster, smooth 3D, Dashcam. `raster` and `dash` are the two stored switches. */
export const lookOf = (raster, dash) => (raster ? "raster" : dash ? "dashcam" : "smooth");   // Night Raster wins when both are stored on, as the run does (HighwayRun.js)
export const LOOK_LABEL = Object.freeze({ raster: "Night Raster", smooth: "smooth 3D", dashcam: "Dashcam" });
export function nextLook(look) {
  if (look === "raster") return { raster: false, dash: false };
  if (look === "smooth") return { raster: false, dash: true };
  return { raster: true, dash: false };
}
