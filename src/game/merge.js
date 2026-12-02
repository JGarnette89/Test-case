/* =====================================================================
   THE ACCELERATION-LANE MERGE (slice 14b; GAME.md "The merge as the same test"; WORK-game-slice14.md 2.1 and the addendum). Pure, no React.

   ONE IMPLEMENTATION OF ONE QUANTITY (GAME.md rule 4): whether a gap beside the player is one a sound driver would take is the SIM'S OWN, the question a joining driver
   of the traffic asks of itself every tick -- `mergePlan` (sim/lanechange.js) builds the neighbours and the squeeze, `gapFor` judges them, `kappaOf` is the driver's
   confidence. The player is asked as a twin at caution 1, exactly as `openFor` asks the line rounds (openTo with caution 1). Nothing here is a second gap rule.
   Not asked here, and said so: `attempt`'s own-lane check (a car ahead in the SAME lane too close to get past half-way) and its checks-as-events; the round's world
   has `checks: false`, and a car in the accel lane ahead of the player within a car's length is a seed the oracle's own measurement would refuse.

   WHAT THE MOVE IS: the player's lane change by STEERING (sim/drive.js laneChange re-bases the route when the car is more than half a lane across), at the moment
   the player taps MERGE. The steering profile is the traffic's own blend shape over the traffic's own time: a smoothstep of one lane over LC_TIME
   (core/motion.js changeTime(LANE) via lanechange.js), tracked by the lane-keeping law the autopilot already uses (autopilot.js).
   ===================================================================== */
import { mergePlan, gapFor, kappaOf, LC_TIME, changing } from "../sim/lanechange.js";
import { atNode } from "../sim/crossing.js";
import { lenOf } from "../sim/traffic.js";
import { LANE } from "../map/format.js";

export { LC_TIME };

/* Past the end of the box by this many metres the freeze is called: the car has left the arc and runs along the lane (the box's arc is straightened by then:
   mergePlan's own `turn <= 5 degrees`, which reads null before it) [invented; measured by the pool run, which prints the freeze's speed and place]. */
export const FREEZE_PAST = 20;
/* The target-lane traffic the screen shows and the frame holds: a car this far ahead of the player, or this many seconds of its own speed behind [invented; Jay: "only the target
   lane's cars beside and behind the player within a few seconds"]. */
export const SHOW_AHEAD_M = 40;
export const SHOW_BEHIND_S = 5;
export const SHOW_BEHIND_MIN_M = 25;
/* After the player is in the through lane, the round watches the traffic behind for this long (s) before it is called through [invented]. */
export const MERGE_WATCH = 4;
/* The fault the lane's end is: the sim forces the car in at `accelEnd - 1` (drive.js laneChange); that tick is ranOutOfLane. Severity [invented, for Jay]: the worst the table has. */
export const RAN_OUT_SEVERITY = 5;

const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));

/* The layout, the player's path and its out-leg when the player is in an acceleration lane past the box; else null. */
export function laneOf(me, world) {
  const L = world.course?.at[me.k ?? 0]?.layout, path = L?.paths[me.route], leg = path && L.legs[path.to];
  return leg?.accel && me.s > path.clearAt ? { L, path, leg } : null;
}

/* THE SIM'S OWN READING for the player as a sound driver (caution 1): { open, leadOk, lagOk, lagGap, leadGap, nb } or { open: false, why }. */
export function mergeRead(me, world) {
  const at = laneOf(me, world);
  if (!at) return { open: false, why: "notInLane" };
  const twin = { ...me, caution: 1 };
  const plan = mergePlan(world, twin, at.L, at.path, at.leg);
  if (!plan) return { open: false, why: "noPlan" };
  const g = gapFor(twin, plan.best.nb, kappaOf(twin), world, true, plan.best.squeeze);
  const open = g.leadOk && g.lagOk;
  return { ...g, open, why: open ? null : !g.lagOk ? "behind" : "ahead", nb: plan.best.nb };
}
export const mergeOpen = (me, world) => mergeRead(me, world).open;

/* The cars of the TARGET lane, with where each is against the player: `d` metres of distance remaining to the seam, theirs minus the player's (positive: the car is behind,
   further from the seam), the same coordinate the sim's own neighbours use (lanechange.js exitNeighbours' fallback). A car still on the approach counts as behind, as the sim counts it. */
export function targetCars(me, world) {
  const at = laneOf(me, world);
  if (!at) return [];
  const { L, path, leg } = at, toLeg = L.legAt?.(leg.base, leg.pos - 1);
  if (!toLeg) return [];
  const mine = path.length - me.s, out = [];
  for (const a of atNode(world, world.actors, me.k ?? 0)) {
    if (a.id === me.id || a.shadow || a.player || a.crash || a.offLane || a.route == null || (a.k ?? 0) !== (me.k ?? 0)) continue;
    const p = L.paths[a.route];
    if (!p || !(p.to === toLeg || (changing(a.lc, world.t) && a.lc.fromTo === toLeg))) continue;
    const theirs = p.length - a.s;
    out.push({ id: a.id, a, d: theirs - mine, gap: Math.abs(theirs - mine) - (lenOf(a) + lenOf(me)) / 2 });
  }
  return out;
}

/* ENTITLED, at the MERGE tap: the target-lane cars level with or behind the player -- the car's nose not yet clear of the player's tail (WORK-game-slice14 2.1). */
export function mergeEntitled(me, world) {
  return targetCars(me, world).filter((c) => c.d >= -(lenOf(c.a) + lenOf(me)) / 2).map((c) => c.id);
}

/* THE CARS THE SCREEN SHOWS: { id, rel: "ahead" | "beside" | "behind", d, secs }, `secs` the time the car behind takes to cover its own gap at its own speed. */
export function shownCars(me, world) {
  const out = [];
  for (const c of targetCars(me, world)) {
    const v = Math.max(c.a.v ?? 0, 1), half = (lenOf(c.a) + lenOf(me)) / 2, behind = c.d >= half, ahead = c.d <= -half;
    if (ahead && -c.d - half > SHOW_AHEAD_M) continue;
    if (behind && c.d - half > Math.max(SHOW_BEHIND_MIN_M, SHOW_BEHIND_S * v)) continue;
    out.push({ id: c.id, rel: behind ? "behind" : ahead ? "ahead" : "beside", d: c.d, gap: c.gap, secs: behind ? Math.max(0, c.gap) / v : null });
  }
  return out;
}

/* THE LATERAL TARGET of the autopilot, as the offset from the lane's centre (negative is left): 0 until MERGE, then the smoothstep of one lane over LC_TIME. While the car is
   still in the accel lane only: once the route is the through lane's the lane-keeping law holds its centre. */
export const lateralOf = (mergeAt, t) => (mergeAt == null ? 0 : -LANE * smooth((t - mergeAt) / LC_TIME));

/* Why the way is shut, in a line (reason.js): the sim's own two halves of the gap, named. */
export function mergeWords(me, world) {
  const r = mergeRead(me, world);
  if (r.open) return null;
  if (r.why === "noPlan") return "Not up to the traffic's speed yet";
  if (r.why === "behind") return `Car behind is too close (${Math.max(0, r.lagGap).toFixed(0)} m)`;
  if (r.why === "ahead") return `Car ahead is too close (${Math.max(0, r.leadGap).toFixed(0)} m)`;
  return "The lane is not beside you yet";
}
