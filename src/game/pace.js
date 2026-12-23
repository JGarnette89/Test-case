/* =====================================================================
   POINTS NEED PACE (Jay, 16 December 2026: "If you just sat in the right lane forever, going 50kmh what would eventually stop the player? This could be an easy way to AFK and unlock all the
   vehicles, which is the exact opposite of what we want the next tier to represent"; of the ways offered, "Points need pace, and reward full throttle in some way").

   Endless's score is metres times the chain's multiplier (chain.js). With pace, each metre counts for `factor` of itself:
   - BELOW THE LIMIT it counts for less: nothing at or under ZERO of the road's limit, all of it at FULL of it, in a straight line between. On Endless's road (100 km/h) that is nothing at
     60 km/h or slower, half at 80 and all of it from 100: a car parked in the curb lane at 50 earns no points at all, however long it sits there.
   - FLAT OUT, the throttle at least FLAT_IN of the way up and the car at FULL of the limit or more, it counts FLAT times: driving at the traffic pays as before, holding the throttle down
     through it pays half as much again. Braking, easing off for a gap or a wreck, drops back to x1 until the throttle is down again.
   Nothing here changes the drive: endless.js enTick scales the metres it hands the chain, and keeps the answer (`paceNow`) for the HUD. Only a run made with `pace` (endless.js newEndless) has it.
   Every number [invented, for Jay].
   ===================================================================== */
export const PACE = Object.freeze({ ZERO: 0.6, FULL: 1.0, FLAT: 1.5, FLAT_IN: 0.98 });

/* A ROAD IN BAD WEATHER ASKS FOR LESS (23 December: on deep snow, where the traffic does 50 km/h and pushing it puts you off the road, a careful driver was told TOO SLOW: NO POINTS all the way): the limit counts as what the traffic makes of it there,
   its weather's `pace` (game/conditions.js), and on a side road under snow, or deep snow, this much of that again. */
export const SLOWED = Object.freeze({ snow: 0.8, deep: 0.65 });
export const fairLimit = (limit, pace = 1, extra = null) => limit * pace * (SLOWED[extra] ?? 1);

/* At speed `v` (m/s) on a road of `limit` (m/s), the throttle at `slider` (-1 to 1): { share: 0 to 1 below the limit, flat: whether flat out, factor: what a metre counts for }. */
export function paceOf(v, limit, slider, cfg = PACE) {
  const r = (v ?? 0) / limit, share = Math.max(0, Math.min(1, (r - cfg.ZERO) / (cfg.FULL - cfg.ZERO))), flat = (slider ?? 0) >= cfg.FLAT_IN && r >= cfg.FULL;
  return { share, flat, factor: flat ? cfg.FLAT : share };
}

/* What the HUD says under the score, or null at a plain x1: flat out, too slow to score, or scoring less. */
export const paceWord = (p, cfg = PACE) => (!p ? null : p.flat ? `FLAT OUT ×${cfg.FLAT}` : p.share <= 0 ? "TOO SLOW: NO POINTS" : p.share < 1 ? "SPEED UP" : null);
