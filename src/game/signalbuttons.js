/* =====================================================================
   THE TWO INDICATOR BUTTONS ON THE HIGHWAY (slice 20; Jay, 3 December: "I was penalized for changing lanes but as far as I could tell I didn't have any way to indicate").

   The map screen's indicator is two tap zones in the top corners of the canvas (iso/controls.js SIGNAL_ZONE) with a faint chevron over each: on the highway nobody found them. These are
   two buttons, LEFT and RIGHT, at the bottom left, each over the 44 px floor (GAME.md rule 7), lit and blinking while on. Pure geometry, so a check can read it where the screen cannot be
   imported; HighwayRun.js draws them and takes the taps.
   ===================================================================== */
import { sideways, clusterRight, CLUSTER } from "./layout.js";
export const SIGNAL_BUTTON = { w: 96, h: 56, gap: 8, margin: 16, bottom: 52 };   // px, over the 44 px floor
/* `bottom`: the buttons stand this far above the canvas's foot, over the wheel bar and its "steer: drag here" (iso/hud.js drawWheelBar: the bar at 22 px from the foot, its words 8 px above it), which they
   used to cover (Jay, 4 December: "the instructions for steering (drag to steer) are hidden behind the left and right signal buttons") [instrument: clear of the words with a few px to spare]. */

/* SIDEWAYS (layout.js): the pair stands in the cluster beside the throttle, right-aligned to it, one row above the horn. UPRIGHT (Jay, 21 December: "In portrait, the signal buttons should move to the mid-left of the
   screen"): at the left margin, centred on the screen's height; the bottom row they left keeps the horn, the steering gauge in their place (steerGaugeRect) and, after a crash, AGAIN and SCORE (watch.js). */
export const bottomRowY = (size) => size.h - SIGNAL_BUTTON.bottom - SIGNAL_BUTTON.h;
export const signalRowY = (size) => (sideways(size) ? hornRowY(size) - CLUSTER.rowGap - SIGNAL_BUTTON.h : Math.round(size.h / 2 - SIGNAL_BUTTON.h / 2));
/* THE STEERING GAUGE (Jay, the same message: "maybe a visual steer indicator in the place of where they are now (how far left-right)"): upright only, where the two signals stood, the width of the pair. Drawn, never
   touched: a drag that starts on it steers, as anywhere else. Sideways there is none (the wheel bar at the foot stays). */
export const steerGaugeRect = (size) => (sideways(size) ? null : { kind: "gauge", x: SIGNAL_BUTTON.margin, y: bottomRowY(size), w: 2 * SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap, h: SIGNAL_BUTTON.h });
export const signalRects = (size) => {
  const x0 = sideways(size) ? clusterRight(size) - 2 * SIGNAL_BUTTON.w - SIGNAL_BUTTON.gap : SIGNAL_BUTTON.margin, y = signalRowY(size);
  return ["left", "right"].map((kind, i) => ({ kind, label: kind === "left" ? "◀ LEFT" : "RIGHT ▶", x: x0 + i * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y, w: SIGNAL_BUTTON.w, h: SIGNAL_BUTTON.h }));
};

/* THE HORN BUTTON (slice 27, Endless): in the signal buttons' row, to their right and clear of the throttle slider (iso/controls.js SLIDER_W 64, at the screen's right edge): 64 by 56 px, over the 44 px floor. At 360 px wide it stands
   at x 224 to 288, the slider's track from 296. It shows its charges as pips. Pure geometry, so a check can read it where the screen cannot be imported; HighwayRun.js draws it and takes the taps. */
export const HORN_BUTTON = { w: 64, h: 56 };
/* SIDEWAYS (layout.js): the cluster's lowest row, under RIGHT, against the throttle's side, where the right thumb rests. */
function hornRowY(size) { return sideways(size) ? size.h - CLUSTER.bottom - HORN_BUTTON.h : bottomRowY(size); }
export const hornRect = (size) => ({ kind: "horn", label: "HORN", x: sideways(size) ? clusterRight(size) - HORN_BUTTON.w : SIGNAL_BUTTON.margin + 2 * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: hornRowY(size), w: HORN_BUTTON.w, h: HORN_BUTTON.h });
