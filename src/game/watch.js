/* =====================================================================
   WATCH THE CRASH (Jay, 15 December: "I'd like to see the game continue for a few seconds after a crash to let the player see the outcome, could make for dramatic pileups (content for social)", then "It could actually be a
   feature to let the user just watch traffic after they crash, see how crazy the crash ends up being ... or they just start again").

   In Endless, a crash (endless.js end.why "contact") no longer ends the picture. The world keeps stepping in real time for as long as the player likes, with the player's hands off the car: the brake held, the wheel
   straight, no signal, no horn. What the traffic does next is the sim's own (crossing.js step, contact.js playerContact): a car that cannot stop in time crashes into the wreck, and nothing here makes it. The score was
   settled at the crash (endless.js enTick's `es.end` branch moves neither the distance nor the chain).
   Two buttons stand where the signals and the horn were: AGAIN starts a fresh run at once, SCORE goes to the end card. Both save the best the same way (Game.jsx). The low camera rises and pulls back so the wreck and the
   road behind it are in the frame. The look buttons and their toggle are not drawn in the watch: a finger dragged on the screen turns the camera instead (freelook.js; Jay, 15 December).
   Pure, no three, no React: HighwayRun.js draws it and takes the taps, and a check can read it here.
   ===================================================================== */
import { SIGNAL_BUTTON, signalRowY, bottomRowY } from "./signalbuttons.js";
import { sideways, clusterRight } from "./layout.js";

/* Which ends are watched: a crash. Leaving the highway by a ramp or off the pavement ends as before. */
export const watched = (end) => end?.why === "contact" || end?.why === "pit";

/* The player's hands after the crash: the brake held [invented, for Jay: the car stops where it is, as a driver who has just crashed does], nothing else. */
export const HANDS_OFF = Object.freeze({ steer: 0, slider: -1, signal: null });

export const WATCH = Object.freeze({
  armMs: 800,    // ms after the crash before AGAIN and SCORE take a tap, so the thumb still on the screen at the crash does not end the watch [invented, for Jay]
  up: 9,         // m the low camera rises over the car [invented, for Jay]
  back: 16,      // m it pulls back [invented, for Jay]
  ease: 0.8,     // s: the rise's time constant (95% of the way in 2.4 s) [invented, for Jay]
});

/* The two buttons, in the signal buttons' row (signalbuttons.js), each over the 44 px floor. At 360 px wide the row ends at 264 px; the throttle slider's track starts at 296. */
export const WATCH_BUTTON = Object.freeze({ w: 120 });
/* Sideways (layout.js) they stand in the signals' row of the cluster beside the throttle, right-aligned to it; upright in the bottom row, where the signals stood before they moved to the middle of the left side. */
export const watchRects = (size) => {
  const x0 = sideways(size) ? clusterRight(size) - 2 * WATCH_BUTTON.w - SIGNAL_BUTTON.gap : SIGNAL_BUTTON.margin, y = sideways(size) ? signalRowY(size) : bottomRowY(size);
  return [["again", "Again"], ["score", "Score"]].map(([kind, label], i) => ({ kind, label, x: x0 + i * (WATCH_BUTTON.w + SIGNAL_BUTTON.gap), y, w: WATCH_BUTTON.w, h: SIGNAL_BUTTON.h }));
};

/* The low camera's lens `s` seconds into the watch: the car's own lens (lowcam.js), eased up and back. */
export function watchLens(lens, s) {
  const f = s > 0 ? 1 - Math.exp(-s / WATCH.ease) : 0;
  return f ? { ...lens, up: lens.up + WATCH.up * f, back: lens.back + WATCH.back * f } : lens;
}
