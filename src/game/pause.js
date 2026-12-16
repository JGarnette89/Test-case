/* =====================================================================
   PAUSE (Jay, 16 December: "Pause is a great start, should be light"): a PAUSE button in the top right of an Endless run freezes it, and a small menu offers RESUME, RESTART and QUIT.

   Endless only, before a crash: in the watch after a crash (watch.js) AGAIN and SCORE already stand where the controls were and nothing is at stake. The keys P and Escape pause and resume (Escape keeps its own meaning in
   the watch, SCORE). A run also pauses when the page is hidden (the phone locked, another app or tab), so a player who comes back is not already in the traffic. While paused nothing is stepped: the world, the score and the
   chain stand still, and the picture stays as it was. RESTART starts a fresh run at once and QUIT goes to the end card; both keep the best the way a crash does (Game.jsx), because the points so far were earned and nothing
   here makes up a score. No settings yet: the camera and the look buttons have their own places (glance.js, lowcam.js).

   Pure geometry and words, no three, no React: HighwayRun.js draws the button and the menu and takes the taps, and a check reads it here where the screen cannot be imported.
   Every number [invented, for Jay], kept on the 44 px floor (GAME.md rule 7).
   ===================================================================== */

/* THE BUTTON: the top right, the mirror of the LOOK toggle in the top left (glance.js LOOK_TOGGLE), above the score's top (74 px down) and above the throttle slider's track (iso/controls.js SLIDER_TOP, 84 px down). */
export const PAUSE_BUTTON = Object.freeze({ w: 76, h: 44, margin: 12, y: 8 });
export const pauseRect = (size) => ({ kind: "pause", label: "PAUSE", x: size.w - PAUSE_BUTTON.margin - PAUSE_BUTTON.w, y: PAUSE_BUTTON.y, w: PAUSE_BUTTON.w, h: PAUSE_BUTTON.h });

/* THE MENU: three buttons in a column, centred on the screen, RESUME first and largest in reach of a thumb. */
export const PAUSE_MENU = Object.freeze({ w: 200, h: 56, gap: 12 });
export const pauseMenuRects = (size) => {
  const items = [["resume", "RESUME"], ["restart", "RESTART"], ["quit", "QUIT"]], total = items.length * PAUSE_MENU.h + (items.length - 1) * PAUSE_MENU.gap;
  const top = Math.round((size.h - total) / 2), x = Math.round((size.w - PAUSE_MENU.w) / 2);
  return items.map(([kind, label], i) => ({ kind, label, x, y: top + i * (PAUSE_MENU.h + PAUSE_MENU.gap), w: PAUSE_MENU.w, h: PAUSE_MENU.h }));
};
export const PAUSE_TITLE = "PAUSED";

/* The keys that pause and resume. */
export const PAUSE_KEYS = Object.freeze(["p", "P", "Escape"]);

/* Whether a run can be paused now: Endless, not ended, not in the watch. */
export const canPause = (endless, ended, watching) => !!endless && !ended && !watching;
