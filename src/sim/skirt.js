/* =====================================================================
   SKIRTING THE SHOULDER (Jay, 17 December 2026: reckless drivers "should even be willing to skirt the shoulder if they get really stuck").
   Endless only: nobody carries `hot` anywhere else (game/hothead.js), and only a hothead whose `hot.skirt` is set (stuck long enough,
   hothead.js) ever plans one, so every other world is today's, tick for tick.

   WHERE: a reckless driver in the outermost lane on a side with a shoulder patch (map/shoulder.js, endless.js's patches), held behind a
   car close in front, pulls out onto the shoulder, drives past the cars in its lane, and cuts back in at the first gap. The plan is
   POSITIONAL, like a car going round a bus (passing.js): out over the room it has behind the car in front, along the shoulder at its
   middle, back in over IN m, by where the car is along its own path, never on a clock. The car stays on its own path the whole time.

   WHO SEES WHOM. Out on the shoulder the car is in no lane: the cars it passes do not follow it, and it does not follow them (crossing.js
   whatStops). It still stops for the player on that shoulder ahead of it, or the player's body over the line into it. Going out and
   coming back in, it is in its lane as any car is, and the cars behind brake for it.

   COMING BACK IN: at the first gap beside it that it fits, with CLEAR m behind it (more if the car there is the player: a second at the
   player's speed, so a skirter never cuts in under the player's nose) and its stopping room to the car ahead; or, with no gap before the
   shoulder narrows, it stops at the end of the patch and waits for one. It never forces its way in: the lane car coming up behind it
   lets it in, zipper style (skirtYields); the player never has to.

   Pure. No React, no DOM.
   ===================================================================== */
import { lenOf, widthOf, clearBetween } from "./traffic.js";
import { sharesLane } from "./occupancy.js";
import { shoulderOn } from "./shoulderside.js";
import { LANE } from "../map/format.js";

export const SKIRT = Object.freeze({
  OUT: 15,        // m: the longest the move out is [invented, for Jay: about a lane change's distance at a crawl]
  IN: 12,         // m: the move back in [invented]
  CLEAR: 2,       // m clear behind them when they come back in, past the car they cut in front of [invented]
  PLAYER_S: 1.0,  // s at the player's speed clear behind them, when the car they cut in front of is the player's [invented: the fair zone's spirit]
  AHEAD: 6,       // m clear ahead in the lane, on top of their stopping room to that car [invented]
  NEAR: 10,       // m, and HEAD s at their speed: held by a car no farther in front than this, their following distance [invented]
  HEAD: 2,
  SPARE: 0.3,     // m of shoulder spare each side of the body [invented]
  REACH: 300,     // m: the farthest a skirt runs [invented]
  MIN: 40,        // m: a stretch of shoulder shorter than this is not worth it [invented]
  BRAKE: 4,       // m/s^2: the braking their stopping room to the car ahead is judged at [invented]
  GO: 2.5,        // m/s^2: the pick-up their move back in is timed at, from however slow they are [invented]
  YIELD: 25,      // m: a lane car this close behind a skirter waiting at the end of the shoulder lets it in, zipper style [invented, for Jay]
  RUN_BRAKE: 4.5, LOOK_S: 4,   // m/s^2, s: a police car running up along it (below) [invented]
  WAIT_V: 1,      // m/s: slower than this at the end of the shoulder, a skirter is waiting to get in [invented]
});

const runRoom = (v, cfg = SKIRT) => 10 + (v * v) / (2 * cfg.RUN_BRAKE);
const ease = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

/* Where the car is across its lane at `q` m along its path: signed, right positive (as crossing.js poseOf adds it). */
export function skirtOffset(p, q) {
  if (!p) return 0;
  const out = q <= p.s0 ? 0 : q < p.s1 ? ease((q - p.s0) / (p.s1 - p.s0)) : 1;
  const back = p.s2 == null || q <= p.s2 ? 0 : q >= p.s3 ? 1 : ease((q - p.s2) / (p.s3 - p.s2));
  return p.side * p.off * out * (1 - back);
}
/* Wholly on the shoulder at its own place: the body past where the lane ends. */
export const skirtOut = (a) => !!a.skirt && Math.abs(skirtOffset(a.skirt, a.s)) - widthOf(a) / 2 >= LANE / 2;
/* Still away from its lane (out, or out and not yet begun coming back): the cars of its lane are not in front of it. */
const away = (a) => !!a.skirt && (a.skirt.s2 == null || a.s < a.skirt.s2);

/* The leg the car is on at `s` along its path, and the shoulder width on `side` there. */
const legAt = (layout, path, s) => layout.legs[s > path.clearAt ? path.to : path.from];
const widthOn = (layout, path, s, side) => { const w = shoulderOn(layout, path, s); return side > 0 ? w.right : w.left; };
/* The last place along the path the plan may reach: short of the line on the approach, short of the seam after the box. */
const limitOf = (path, s) => (s <= path.stopAt ? path.stopAt - 15 : path.length - 5);

/* A SHOULDER WORTH MAKING FOR: the side (+1 right, -1 left) where the shoulder is wide enough for this car from `from` m ahead for MIN m, or 0.
   A stuck reckless driver not yet in the lane beside it changes lane toward it (lanechange.js), so a wall of traffic beside a shoulder
   patch gets skirted from whichever lane they were stuck in. */
export function shoulderSide(layout, path, me, from = SKIRT.OUT / 2, cfg = SKIRT) {
  const need = widthOf(me) + 2 * cfg.SPARE, limit = limitOf(path, me.s);
  if (me.s + from + cfg.MIN > limit) return 0;
  for (const side of [1, -1]) {
    let ok = true;
    for (let d = from; d <= from + cfg.MIN && ok; d += 5) ok = widthOn(layout, path, me.s + d, side) >= need;
    if (ok) return side;
  }
  return 0;
}

/* SHOULD THIS RECKLESS DRIVER SKIRT THE SHOULDER, NOW? A plan or null. `view` is whatStops's answer for them. */
export function planSkirt(world, me, view, layout, path, cfg = SKIRT) {
  if (!me.hot?.skirt || me.skirt || me.lc || me.player) return null;
  const leader = view?.leader;
  if (!leader || leader.id === "line" || !(view.gap <= cfg.NEAR + cfg.HEAD * (me.v ?? 0))) return null;
  const leg = legAt(layout, path, me.s);
  if (!leg) return null;
  const pos = leg.pos ?? leg.lane ?? 0, across = leg.across ?? leg.lanes ?? 1, limit = limitOf(path, me.s), need = widthOf(me) + 2 * cfg.SPARE;
  for (const side of [1, -1]) {
    if (side > 0 ? pos !== across - 1 : pos !== 0) continue;   // only from the outermost lane on that side
    /* The move out, over the room behind the car in front (as passing.js: a car pulling out over the full distance from close behind meets its tail). */
    const out = Math.min(cfg.OUT, view.gap / 0.6);
    if (out < 4) continue;
    const s0 = me.s, s1 = s0 + out;
    /* The shoulder wide enough from halfway out to `end`, then back in by `end`. */
    let w = Infinity, end = null;
    for (let s = s0 + out / 2; s <= Math.min(limit, s0 + cfg.REACH); s += 2) {
      const here = widthOn(layout, path, s, side);
      if (here < need) break;
      w = Math.min(w, here); end = s;
    }
    if (end == null || end - s0 < cfg.MIN || end - cfg.IN <= s1) continue;
    /* Nobody already on it in the way: the player on that shoulder, another skirter in this lane, a wreck that may have slid onto it. */
    const blocked = world.actors.some((a) => a.id !== me.id && a.s != null && sharesLane(layout, me, a) && a.s > s0 - lenOf(me) && a.s < end + lenOf(me)
      && ((a.player && a.offLane) || a.skirt || a.crash));
    if (blocked) continue;
    return { side, off: (LANE + Math.min(w, need + 1)) / 2, s0, s1, end, s2: null, s3: null, ...(me.careful ? { care: me.careful } : {}) };
  }
  return null;
}

/* One on their way out of this lane is still in it until the change is done, for whoever has to be sure (`care`): a police car came in from the shoulder on to one that had just begun to go [M, seed 601: the one crash of theirs with a
   bystander in 60 chases]. */
const leaving = (layout, me, a) => !!a.lc?.from && !!layout?.paths?.[a.lc.from] && sharesLane(layout, me, { ...a, route: a.lc.from });

/* ONE TICK OF A SKIRT: begins coming back in at a gap, or holds. Returns the plan, or null once it is over. `world` this tick, `me` the driver. */
export function skirtStep(world, me, layout, cfg = SKIRT) {
  const p = me.skirt;
  if (!p) return null;
  if (p.s3 != null) return me.s > p.s3 ? null : p;
  if (me.s < p.s1) return p;   // still going out
  /* A POLICE CAR AT ITS TRAP (game/police.js): parked on the shoulder while `hold`; then running along it until it is up to `minV`, unless the shoulder is about to end: LOOK_S s of it before it would have to brake for that (runRoom). Nobody else's plan carries either. */
  if (p.hold || (p.minV && (me.v ?? 0) < p.minV && me.s < p.end - runRoom(me.v ?? 0) - cfg.LOOK_S * (me.v ?? 0))) return p;
  const IN = p.in ?? cfg.IN;
  /* The cars of this lane beside and ahead, by where they are along it (the same leg: its paths share the approach's metres). */
  let behind = null, ahead = null;
  for (const a of world.actors) {
    if (a.id === me.id || a.s == null || a.offLane || a.shadow || !(sharesLane(layout, me, a) || (p.care && leaving(layout, me, a))) || skirtOut(a)) continue;
    if (a.s <= me.s) { if (!behind || a.s > behind.s) behind = a; }
    else if (!ahead || a.s < ahead.s) ahead = a;
  }
  const backRoom = behind ? clearBetween(me.s - behind.s, behind, me) : Infinity;
  /* The time the move in takes, picking up at GO from their speed now (a car stopped at the end of the shoulder is not stuck there for ever). */
  const v = Math.max(me.v ?? 0, 0), tIn = (Math.sqrt(v * v + 2 * cfg.GO * IN) - v) / cfg.GO;
  /* A lane car holding back for them (skirtYields), stopped behind them, has let them in: half of CLEAR is all they need behind. */
  const lets = !!behind && !behind.player && (behind.v ?? 0) < cfg.WAIT_V / 2 && !!p.wait;
  const over = Math.max(0, (behind?.v ?? 0) - v), eased = p.care && behind ? 4 + (over * over) / (2 * p.care) : 0;   // `care`: no harder braking than this asked of the car behind (police.js)
  const backNeed = lets ? cfg.CLEAR / 2 : cfg.CLEAR + eased + over * tIn + (behind?.player ? cfg.PLAYER_S * (behind.v ?? 0) : 0);
  const frontRoom = ahead ? clearBetween(ahead.s - me.s, me, ahead) - (p.care ? Math.max(0, v - (ahead.v ?? 0)) * tIn : IN) : Infinity;
  const closing = Math.max(0, (me.v ?? 0) - (ahead?.v ?? 0));
  const frontNeed = cfg.AHEAD + (closing * closing) / (2 * cfg.BRAKE);
  if (backRoom >= backNeed && frontRoom >= frontNeed) return { ...p, s2: me.s, s3: me.s + IN, wait: false };
  /* Held at the end of the shoulder: waiting to get in, which the lane car behind them sees (skirtYields). */
  const wait = (me.v ?? 0) < cfg.WAIT_V && me.s >= p.end - IN - lenOf(me) / 2 - 6;   // its stopping short of the hold, and some
  return wait === !!p.wait ? p : { ...p, wait };
}
/* ...and the lane car that lets them in: not the player, behind a skirter waiting at the end of the shoulder, its nose clear of their tail
   and within YIELD m of it, stops for them as the car in front. A car already beside them drives on, so the two never wait on each other. */
export function skirtYields(me, them, layout, cfg = SKIRT) {
  if (me.player || !them.skirt?.wait || them.skirt.s2 != null || them.s <= me.s || !sharesLane(layout, me, them)) return false;
  const room = clearBetween(them.s - me.s, me, them);
  return room > 1 && room < cfg.YIELD;
}

/* What a driver sees, skirting: the cars of their own lane are not in front of them while they are away from it; the player is, on that
   shoulder or over the line into it. True when `them` is not this driver's to follow now. */
export function skirtIgnores(me, them, layout) {
  if (!away(me) || them.id === me.id || !sharesLane(layout, me, them)) return false;
  if (!them.player) return true;
  const off = them.off ?? 0, reach = (LANE - widthOf(them)) / 2;
  return !(Math.sign(off) === me.skirt.side && Math.abs(off) > reach);
}
/* Where a skirter must stop with no gap to come back into: the end of the shoulder, less the move back in. Null while that is no matter. */
export const skirtHold = (me, cfg = SKIRT) => {
  if (!away(me) || me.skirt.s2 != null) return null;
  const room = me.skirt.end - (me.skirt.in ?? cfg.IN) - me.s - lenOf(me) / 2;
  return me.skirt.minV && room > runRoom(me.v ?? 0) ? null : room;   // a police car picking up speed along it keeps its foot down until it has to brake for its end
};
/* ...and the player this driver does have to stop for while away from their lane: in it, on that shoulder or over the line into it. */
export const skirtMeets = (me, them, layout) => away(me) && them.player && them.id !== me.id && sharesLane(layout, me, them) && !skirtIgnores(me, them, layout);
