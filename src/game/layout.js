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

/* THE THROTTLE'S LENGTH. Sideways at most this many px of track above its foot: on a phone 368 px tall or less the whole track Jay played (SLIDER_TOP to 24 px above the foot). Upright the full height again
   (Jay, 23 December: "Make the portrait throttle long again, it's quicker to go from full gas to full brake, but everything in-between gets lost"); it was this short there from 21 to 23 December. */
export const THROTTLE_LEN = 260;
export const throttleTrack = (size) => (sideways(size) ? sliderTrack(size, THROTTLE_LEN) : sliderTrack(size));

/* THE SIDEWAYS CLUSTER: its right edge stands `gap` px left of the throttle's column, its lowest row `bottom` px above the foot, its rows `rowGap` apart. */
export const CLUSTER = Object.freeze({ gap: 12, bottom: 24, rowGap: 8 });
export const clusterRight = (size) => size.w - SLIDER_W - CLUSTER.gap;

/* THE SPEED'S PLACE (the km/h readout, smooth 3D and Night Raster alike): upright where it always was, over the look row at the left; sideways under the LOOK toggle, on a panel of its own so it reads over the sky
   (Jay, 21 December, after the first sideways build: "Hard to see"). `panel`: draw that panel. */
export const speedSpot = (size) => (sideways(size) ? { x: 12, y: 58, panel: true } : { x: 8, y: size.h - 132, panel: false });

/* THE GAUGES (Jay, 25 December, of three ways to bring the car's inside to the player's view: "Working gauges"; sixteen/gauges.js, the 16-bit look's alone), in place of the km/h readout. Upright at the left, over the
   steering gauge: under ◀ LOOK when that is shown (glance.js sideRowY), left of the signals. Sideways at the foot, in the middle under the car, left of the signals (and of AGAIN) and right of the wheel bar (iso/hud.js drawWheelBar),
   smaller where those leave less room; null where they leave too little, and the readout stays. */
export const GAUGES = Object.freeze({ x: 16, w: 168, h: 74, bottom: 188, wide: 184, tall: 86, foot: 6, least: 120, gap: 8 });
export function gaugesRect(size) {
  const G = GAUGES;
  if (!sideways(size)) return { kind: "gauges", x: G.x, y: size.h - G.bottom, w: G.w, h: G.h };
  const x0 = 24 + Math.min(180, size.w * 0.4) + G.gap, x1 = clusterRight(size) - 248 - G.gap, w = Math.min(G.wide, Math.floor(x1 - x0));   // 248: AGAIN and SCORE after a crash and the gap between them (watch.js), wider than the two signals
  if (w < G.least) return null;
  const h = Math.min(G.tall, Math.round(w / 2 - 6)), x = Math.round(Math.max(x0, Math.min(x1 - w, size.w / 2 - w / 2)));
  return { kind: "gauges", x, y: size.h - G.foot - h, w, h };
}

/* THE HUD'S LINES, px from the top (Jay, 21 December, the first sideways build: the score, the wave, "LEVEL WITH BEST" and "SPEED UP" sat "right where the player needs to look"). Upright they stand where they always
   stood. Sideways the score panel moves up into the top row between the LOOK toggle and PAUSE, and the lines under it follow in the sky, in a stack that never puts two of them on one line: the chain's word under the
   multiplier, the pace word under the score, the ghost's readout (or the test drive's line, which never shows with a ghost) under that, and the rival race under that.
   `top`: the score panel's top; `pop`: the chain's word; `pace`: the pace word; `gap`: the ghost's readout; `test`: the test drive's line; `race`: the rival race's line. */
export const hudRows = (size) => (sideways(size) ? (size.mirror ? MIRROR_ROWS : { top: 8, pop: 52, pace: 58, gap: 84, gapX: null, test: 84, race: 110 }) : { top: 74, pop: 118, pace: 164, gap: 52, gapX: 12, test: 140, race: 180 });
/* SIDEWAYS WITH THE REAR-VIEW MIRROR (game/mirror.js; `size.mirror`, set by HighwayRun each frame). The mirror takes the top row's middle. Stacked under it, the score's lines covered the road (Jay, 23 December,
   with a screenshot: "Road totally blocked in landscape"), so they move out to the two sides (hudSides): at the left under the speed, the score panel with its wave sign under it and its multiplier to its right,
   the chain's word under the multiplier; at the right under PAUSE, beside the throttle, the pace word, the ghost's readout (or the test drive's line) and the race, right-aligned. Nothing stands in the middle
   under the mirror, which is kept clear of SCORE_REACH on either side (mirror.js). */
const MIRROR_ROWS = Object.freeze({ top: 84, pop: 128, pace: 58, gap: 84, gapX: null, test: 84, race: 110 });
/* Where the lines stand across in that case: `scoreX`, the score panel's left edge (under the speed, layout's speedSpot); `right`, the right edge of the lines at the right (the throttle cluster's, clusterRight).
   Null in every other case: the lines are centred, as they always were. */
/* How far the left block reaches across at most, px: 12 + the panel for "123,456" (147) + 8 + the multiplier "x3.5" (81) + 12 [M: nightraster/pixelfont.js pixelWidth, 23 December]. */
export const SCORE_REACH = 260;
export const hudSides = (size) => (sideways(size) && size.mirror ? { scoreX: 12, right: clusterRight(size) } : null);
/* `gapX`: upright the ghost's readout stands left-aligned at this x, just under the LOOK toggle and above the score (Jay, 23 December: "Ahead of best ... it's overlapping with the flat out bonus indicator, it could be
   moved to" the top left, under LOOK); null, centred. It used to stand at 150, across the pace word at 164. */
/* THE FRAME COUNTER (HighwayRun: the median and 90th percentile of the last frames): only while paused, both ways up. Sideways it sat over the road (21 December); upright its place under the LOOK toggle is the
   ghost's readout's since 23 December, which is not drawn while paused. */
export const counterShown = (size, paused) => !!paused;

/* FULL SCREEN, SIDEWAYS (the same screenshot: "the game isn't truly full screen in landscape"): a touch in a run held sideways asks the browser for the whole screen, once a run, when the page can have it and does not
   already. A browser that refuses (the Claude app's page frame, an iPhone) leaves the page as it was. `doc`: the page's document. */
export const wantsFullscreen = (size, doc) => !!(sideways(size) && doc && doc.fullscreenEnabled && !doc.fullscreenElement && doc.documentElement?.requestFullscreen);
