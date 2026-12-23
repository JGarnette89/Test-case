/* =====================================================================
   THE REAR-VIEW MIRROR (Jay, 23 December, after the look-back button: "we may want to just add a persistent rear view mirror at the top of the screen mimicking how it would be in reality"; he picked a test
   build to try it).

   With the low camera, before a crash, a strip at the top centre of the screen shows the road behind, all the time, as a car's mirror does: a camera MIRROR.back m behind the car's middle and MIRROR.up m above the
   road, looking back along the car's own heading at a point MIRROR.look m further back and MIRROR.aim m up, with a narrow lens. The picture is flipped left for right, as a mirror's is, so a car coming up in the
   lane to your left shows on the left of the glass (three/mirror.js draws it). The mirror is drawn after the main picture, into its own small rectangle; it costs one more drawing of the scene every
   other frame, at the strip's size and only as far as a car can be made out in it, the shadows reused.

   Upright it stands in the top row between the LOOK toggle and PAUSE. Sideways that row held the score (layout.js hudRows), so with the mirror on the score's lines move down one row under it (`size.mirror`).
   In the watch after a crash it is not drawn: the camera turns freely there (freelook.js). BACK stays, for a longer look.

   Pure, no three, no React: HighwayRun.js asks for the strip and its view, three/mirror.js draws it, and a check reads it here. Every number [invented, for Jay].
   ===================================================================== */
import { LOOK_TOGGLE } from "./glance.js";
import { sideways, SCORE_REACH } from "./layout.js";

export const MIRROR = Object.freeze({
  y: 8, h: 44,        // px: the strip's top and height, the LOOK toggle's row
  gap: 12,            // px between the strip and the LOOK toggle and PAUSE on either side
  maxW: 240,          // px: the widest strip
  minW: 120,          // px: the narrowest
  back: 2.6,          // m behind the car's middle: past its tail, so the player's own car is not in the glass
  up: 1.5,            // m over the road
  look: 40, aim: 1,   // m further back, and m up, the point it looks at
  fov: 16,            // degrees, the lens's height
  far: 180,           // m: as far as it draws: a car past it is under two pixels high in the glass [D]
  every: 2,           // frames: its picture is drawn again every other one, and laid on the screen every one
});
/* THE TRUCK (sim/rig.js): its trailer's tail is 16.95 m behind the tractor's middle [D: hitch 1.75 m behind it, kingpin 1.0 m into a 16.2 m trailer], so its mirror stands just past that, higher, as a camera on the
   trailer's tail would; a real tractor's centre mirror sees only the trailer's front. */
export const RIG_MIRROR = Object.freeze({ back: 17.5, up: 3 });

/* Shown: the low camera, outside the watch. */
export const mirrorShown = (lowOn, watching) => !!lowOn && !watching;

/* The strip on the screen: centred, between the LOOK toggle (glance.js, from the left margin) and PAUSE (pause.js, its mirror on the right), at most maxW wide. */
export const mirrorRect = (size) => {
  /* Sideways the score's block stands at the left of the top rows (layout.js hudSides), so the strip keeps SCORE_REACH clear on either side, narrower on a narrow phone. */
  const room = sideways(size) ? size.w - 2 * SCORE_REACH : size.w - 2 * (LOOK_TOGGLE.x + LOOK_TOGGLE.w + MIRROR.gap), w = Math.max(MIRROR.minW, Math.min(MIRROR.maxW, room));
  return { kind: "mirror", x: Math.round((size.w - w) / 2), y: MIRROR.y, w: Math.round(w), h: MIRROR.h };
};

/* The view: from and to in the sim's frame (x, y on the map, z up), for a car at `pose` { x, y, z, heading } (degrees, forward = (cos, sin)); `ground(x, y)` the land's height where the hills are, else null;
   `rig` true for the truck. */
export function mirrorView(pose, ground = null, rig = false) {
  const a = (pose.heading * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), z = pose.z ?? 0, back = rig ? RIG_MIRROR.back : MIRROR.back, up = rig ? RIG_MIRROR.up : MIRROR.up;
  const fx = pose.x - c * back, fy = pose.y - s * back, tx = pose.x - c * (back + MIRROR.look), ty = pose.y - s * (back + MIRROR.look);
  return {
    from: { x: fx, y: fy, z: (ground ? Math.max(z, ground(fx, fy)) : z) + up },
    to: { x: tx, y: ty, z: (ground ? ground(tx, ty) : z) + MIRROR.aim },
    fov: MIRROR.fov, far: MIRROR.far,
  };
}
