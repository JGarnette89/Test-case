/* =====================================================================
   PAUSE (Jay, 16 December: "Pause is a great start, should be light"): a PAUSE button in the top right of an Endless run freezes it, and a small menu offers Resume, Restart and End run (RESUME, RESTART and QUIT below).

   Endless only, before a crash: in the watch after a crash (watch.js) AGAIN and SCORE already stand where the controls were and nothing is at stake. The keys P and Escape pause and resume (Escape keeps its own meaning in
   the watch, SCORE). A run also pauses when the page is hidden (the phone locked, another app or tab), so a player who comes back is not already in the traffic. While paused nothing is stepped: the world, the score and the
   chain stand still, and the picture stays as it was. RESTART starts a fresh run at once and QUIT goes to the end card; both keep the best the way a crash does (Game.jsx), because the points so far were earned and nothing
   here makes up a score. The look is changed at the top left of it (dashcam.js lookPickRect),
   beside the sound, the ghost and the stats.

   Pure geometry and words, no three, no React: HighwayRun.js draws the button and the menu and takes the taps, and a check reads it here where the screen cannot be imported.
   Every number [invented, for Jay], kept on the 44 px floor (GAME.md rule 7).
   ===================================================================== */

/* THE BUTTON: the top right, the mirror of the LOOK toggle in the top left (glance.js LOOK_TOGGLE), above the score's top (74 px down) and above the throttle slider's track (iso/controls.js SLIDER_TOP, 84 px down). */
export const PAUSE_BUTTON = Object.freeze({ w: 76, h: 44, margin: 12, y: 8 });
export const pauseRect = (size) => ({ kind: "pause", label: "PAUSE", x: size.w - PAUSE_BUTTON.margin - PAUSE_BUTTON.w, y: PAUSE_BUTTON.y, w: PAUSE_BUTTON.w, h: PAUSE_BUTTON.h });

/* THE MENU, as the garage's screens are laid out (menu/menu.css; Jay, 28 December: "just bring it into the whole experience"): RESUME the solid block at the foot, in a thumb's reach, RESTART and END RUN beside each other over it.
   Sideways they stand at the right, as the garage's words do. Until 28 December they were a column in the middle of the screen. */
export const PAUSE_MENU = Object.freeze({ side: 20, foot: 24, slab: 68, line: 52, gap: 8, most: 440, wideSlab: 52, wideLine: 46 });
export const pauseMenuRects = (size) => {
  const M = PAUSE_MENU, wide = size.w > size.h, w = wide ? Math.min(M.most, Math.round(size.w * 0.4)) : Math.min(M.most, size.w - 2 * M.side), x = wide ? size.w - 24 - w : M.side, h = wide ? M.wideSlab : M.slab, l = wide ? M.wideLine : M.line;
  const y = size.h - M.foot - h, half = (w - M.gap) / 2, y2 = y - M.gap - l;
  return [{ kind: "resume", label: "Resume", x, y, w, h }, { kind: "restart", label: "Restart", x, y: y2, w: half, h: l }, { kind: "quit", label: "End run", x: x + half + M.gap, y: y2, w: half, h: l }];
};
export const PAUSE_TITLE = "Paused";
/* The title's middle line: over the menu upright; at the foot of the left side held sideways, where nothing else stands. */
export const pauseHead = (size) => (size.w > size.h ? { x: 24, y: size.h - PAUSE_MENU.foot - 62 } : { x: PAUSE_MENU.side, y: pauseMenuRects(size)[1].y - 74 });

/* The keys that pause and resume. */
export const PAUSE_KEYS = Object.freeze(["p", "P", "Escape"]);

/* Whether a run can be paused now: Endless, not ended, not in the watch. */
export const canPause = (endless, ended, watching) => !!endless && !ended && !watching;
