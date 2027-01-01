/* =====================================================================
   KEEPING THE DEEP LOOK QUICK (rich.js). It asks more of a phone's graphics chip than the old smooth look did, nearly all of it by the pixel, and how much a given phone has cannot be known beforehand. So while that look is on, the time
   between pictures is watched, and where they come too slowly for a while the picture is drawn with fewer pixels, a step at a time, never under LEAST to a point of the screen. A phone that keeps up never notices. Left for another look,
   the picture is as sharp as it was; come back to, it goes on from where it had got to.
   Every number [invented, for Jay].
   ===================================================================== */
export const PACE = Object.freeze({ SLOW: 21, LEAST: 1.15, STEP: 0.82, WAIT: 1400, FIRST: 2500 });   // ms between pictures it will not put up with; pixels to a point, at the fewest; what one step keeps; ms it watches before a step, and when the look has just come on

/* `ratio`: what the stage set out with. `step(on, now)`: once a picture; `now` ms. Answers whether the picture's size has just changed. */
export function newPace(renderer, kept = {}) {   // `kept`: what the last run came down to, so the next one need not find out again
  const full = renderer.getPixelRatio?.() ?? 1; let held = Math.min(full, kept.held ?? full), was = null, avg = null, from = 0, lit = false;
  const set = (r) => { if (Math.abs((renderer.getPixelRatio?.() ?? r) - r) < 1e-3) return false; renderer.setPixelRatio(r); return true; };
  return {
    get held() { return held; },
    step(on, now) {
      if (!on) { lit = false; was = null; return set(full); }
      if (!lit) { lit = true; avg = null; from = now + PACE.FIRST; was = now; return set(held); }
      const ms = now - was; was = now;
      if (ms <= 0 || ms > 250 || now < from) return false;   // a page put away and come back to, or the look's own pictures being painted
      avg = avg == null ? ms : avg * 0.94 + ms * 0.06; const before = from + PACE.WAIT > now;
      if (before || avg < PACE.SLOW || held <= PACE.LEAST + 1e-3) return false;
      held = kept.held = Math.max(PACE.LEAST, held * PACE.STEP); from = now; avg = null; return set(held);
    },
  };
}
