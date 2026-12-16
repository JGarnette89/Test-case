/* =====================================================================
   FREE LOOK AFTER A CRASH (Jay, 15 December, after playing the watch: "After a crash, let the player free look with their finger and hide the observation buttons").

   In the watch (watch.js), the look buttons are not drawn and a finger dragged anywhere on the screen but AGAIN and SCORE turns the low camera round the wreck. The picture is grabbed, as a map is: a drag to the right
   turns the view to the left, a drag down lifts the camera and tips it to look down on the road, a drag up brings it down toward the car. The turn stays where the finger leaves it. A mouse drags the same way.
   It adds to what the watch already does (the camera rises and pulls back, watch.js watchLens) and to a glance from the keys (glance.js). Nothing here touches the sim: a drag changes the picture only.

   Pure, no three, no React: HighwayRun.js holds one free look, hands it the pointer, and gives `yaw` and the lens to the low camera. A check reads it here.
   Every number [invented, for Jay].
   ===================================================================== */
export const FREE = Object.freeze({
  degPerPx: 0.35,   // degrees the view turns for a pixel of drag across (a 360 px phone: a full width is 126 degrees)
  mPerPx: 0.06,     // m the camera rises for a pixel of drag down
  riseMin: -12,     // m: the most it comes down from where the watch put it
  riseMax: 30,      // m: the most it rises over that
  upMin: 1.5,       // m: never lower than this over the road
});

export const newFree = () => ({ yaw: 0, rise: 0, drag: null });

/* A finger down: `who` is the pointer id. One finger turns the camera at a time; a second is ignored until the first lets go. */
export function grab(f, who, x, y) { if (!f.drag) f.drag = { who, x, y }; }
/* The finger moved: turn and lift by how far it moved since last time. */
export function drag(f, who, x, y) {
  if (!f.drag || f.drag.who !== who) return;
  f.yaw = wrap(f.yaw - (x - f.drag.x) * FREE.degPerPx);
  f.rise = Math.min(FREE.riseMax, Math.max(FREE.riseMin, f.rise + (y - f.drag.y) * FREE.mPerPx));
  f.drag.x = x; f.drag.y = y;
}
/* The finger let go: the view stays where it was left. */
export function letGo(f, who) { if (f.drag?.who === who) f.drag = null; }
/* Is this pointer the one turning the camera? */
export const holding = (f, who) => f.drag?.who === who;

/* Degrees, wrapped to (-180, 180]. */
export const wrap = (d) => { const w = ((((d + 180) % 360) + 360) % 360) - 180; return w === -180 ? 180 : w; };
/* The lens the low camera is given: the watch's, raised by the drag, never below upMin. */
export const freeLens = (lens, f) => (f.rise ? { ...lens, up: Math.max(FREE.upMin, lens.up + f.rise) } : lens);
