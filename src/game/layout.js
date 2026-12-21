/* =====================================================================
   THE CONTROLS, UPRIGHT AND SIDEWAYS (Jay, 21 December, after holding the phone sideways for the dashcam test build: "the signal buttons can't sit where they do now, that's exactly where the player wants
   to control the car from. It flattens the throttle too, which actually helps a lot with making quick speed changes. How can we design with portrait and landscape orientation in mind?"; he picked two tuned
   layouts first, a control editor after he has played them).

   Upright the screen is as it was, with the throttle shortened to THROTTLE_LEN. Sideways (wider than tall) the left thumb only steers: every button moves into a cluster beside the throttle on the right, because
   the throttle holds where the thumb leaves it (iso/controls.js) while the wheel centres itself when the thumb lifts, so the right thumb is the one free to tap. The cluster, from the foot up: the horn, the two
   signals, the look row (BACK alone unless the LOOK toggle is on). The LOOK toggle and PAUSE keep their top corners. The speed moves up under the LOOK toggle, out of the steering thumb's way.

   Pure, no React, no DOM: signalbuttons.js, glance.js and watch.js take their sideways places from here, HighwayRun.js and the Night Raster HUD their speed's, and a check reads it (tools/verify-layout.mjs).
   Every number [invented, for Jay], kept on the 44 px floor (GAME.md rule 7).
   ===================================================================== */
import { SLIDER_W, sliderTrack } from "../iso/controls.js";

/* Sideways: wider than tall. A square screen counts as upright, as it always did. */
export const sideways = (size) => size.w > size.h;

/* THE THROTTLE'S LENGTH, both ways up: at most this many px of track above its foot. Sideways on a phone 368 px tall or less this is the whole track Jay played (SLIDER_TOP to 24 px above the foot);
   upright it keeps that feel instead of spanning the screen. */
export const THROTTLE_LEN = 260;
export const throttleTrack = (size) => sliderTrack(size, THROTTLE_LEN);

/* THE SIDEWAYS CLUSTER: its right edge stands `gap` px left of the throttle's column, its lowest row `bottom` px above the foot, its rows `rowGap` apart. */
export const CLUSTER = Object.freeze({ gap: 12, bottom: 24, rowGap: 8 });
export const clusterRight = (size) => size.w - SLIDER_W - CLUSTER.gap;

/* THE SPEED'S PLACE (the km/h readout, smooth 3D and Night Raster alike): upright where it always was, over the look row at the left; sideways under the LOOK toggle and the frame counter (54 to 74 px down). */
export const speedSpot = (size) => (sideways(size) ? { x: 12, y: 80 } : { x: 8, y: size.h - 132 });
