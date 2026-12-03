/* =====================================================================
   THE TWO INDICATOR BUTTONS ON THE HIGHWAY (slice 20; Jay, 3 December: "I was penalized for changing lanes but as far as I could tell I didn't have any way to indicate").

   The map screen's indicator is two tap zones in the top corners of the canvas (iso/controls.js SIGNAL_ZONE) with a faint chevron over each: on the highway nobody found them. These are
   two buttons, LEFT and RIGHT, at the bottom left, each over the 44 px floor (GAME.md rule 7), lit and blinking while on. Pure geometry, so a check can read it where the screen cannot be
   imported; HighwayRun.js draws them and takes the taps.
   ===================================================================== */
export const SIGNAL_BUTTON = { w: 96, h: 56, gap: 8, margin: 16 };   // px, over the 44 px floor

export const signalRects = (size) => ["left", "right"].map((kind, i) => ({
  kind, label: kind === "left" ? "◀ LEFT" : "RIGHT ▶",
  x: SIGNAL_BUTTON.margin + i * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: size.h - SIGNAL_BUTTON.margin - SIGNAL_BUTTON.h, w: SIGNAL_BUTTON.w, h: SIGNAL_BUTTON.h,
}));
