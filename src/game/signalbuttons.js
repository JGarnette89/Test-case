/* =====================================================================
   THE TWO INDICATOR BUTTONS ON THE HIGHWAY (slice 20; Jay, 3 December: "I was penalized for changing lanes but as far as I could tell I didn't have any way to indicate").

   The map screen's indicator is two tap zones in the top corners of the canvas (iso/controls.js SIGNAL_ZONE) with a faint chevron over each: on the highway nobody found them. These are
   two buttons, LEFT and RIGHT, at the bottom left, each over the 44 px floor (GAME.md rule 7), lit and blinking while on. Pure geometry, so a check can read it where the screen cannot be
   imported; HighwayRun.js draws them and takes the taps.
   ===================================================================== */
export const SIGNAL_BUTTON = { w: 96, h: 56, gap: 8, margin: 16, bottom: 52 };   // px, over the 44 px floor
/* `bottom`: the buttons stand this far above the canvas's foot, over the wheel bar and its "steer: drag here" (iso/hud.js drawWheelBar: the bar at 22 px from the foot, its words 8 px above it), which they
   used to cover (Jay, 4 December: "the instructions for steering (drag to steer) are hidden behind the left and right signal buttons") [instrument: clear of the words with a few px to spare]. */

export const signalRects = (size) => ["left", "right"].map((kind, i) => ({
  kind, label: kind === "left" ? "◀ LEFT" : "RIGHT ▶",
  x: SIGNAL_BUTTON.margin + i * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: size.h - SIGNAL_BUTTON.bottom - SIGNAL_BUTTON.h, w: SIGNAL_BUTTON.w, h: SIGNAL_BUTTON.h,
}));

/* THE HORN BUTTON (slice 27, Endless): in the signal buttons' row, to their right and clear of the throttle slider (iso/controls.js SLIDER_W 64, at the screen's right edge): 64 by 56 px, over the 44 px floor. At 360 px wide it stands
   at x 224 to 288, the slider's track from 296. It shows its charges as pips. Pure geometry, so a check can read it where the screen cannot be imported; HighwayRun.js draws it and takes the taps. */
export const HORN_BUTTON = { w: 64, h: 56 };
export const hornRect = (size) => ({ kind: "horn", label: "HORN", x: SIGNAL_BUTTON.margin + 2 * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: size.h - SIGNAL_BUTTON.bottom - SIGNAL_BUTTON.h, w: HORN_BUTTON.w, h: HORN_BUTTON.h });
