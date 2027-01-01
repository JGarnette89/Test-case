/* =====================================================================
   MAKING WAY FOR THE PLAYER'S HORN (Endless only: `world.hornYield`; Jay, 26 December 2026: "The horn doesn't do much, and when it does it takes a long time. I want this to function as a way to clear that lane ahead
   quickly, let's try having the other drive react quickly, accelerating and finding their way onto the other lane aggressively. Bad drivers might have a chance to even just overreact and crash or force traffic
   around them to react (potentially causing crashes)").

   WHAT WAS WRONG [M, tools/measure/horn-clear.mjs, 26 December, the game's own run at 140 km/h]: a honked driver was out of the lane within 5 s on 29% of honks at wave 1 and 14% at wave 9 (5% and 4% with no honk), a median
   3.9 and 4.6 s after it, and never sped up. They changed lanes at leisure (a 3.8 s blend), into a gap the car behind would find comfortable, considered only the lane to the right where there was one, and only twice a second.

   WHAT A HONK DOES NOW, to the one driver it is aimed at, and nobody else:
     HEARD: a horn is heard, not looked for: the sim's own reaction floor, and a little more for a poor observer.
     THE PUSH: they want PUSH times their speed, or OVER m/s more than the car behind them was doing when it honked, pull ACCEL times as hard and follow closer, for FOR s, and then ease off over FADE s.
     THE MOVE: either side, whichever has more road, every tick, in SWERVE of an ordinary change's time, from TAIL m behind whoever is ahead of them (above BRISK m/s), into any gap the car behind can still stop for (lanechange.js gapFor's floor): so that car has to brake, hard.
     NO GAP: they push in. A car level with them in that lane, or too close behind their tail, sees them coming and brakes at GIVE to let them in (`nose`, `giveWay`), once it has noticed; behind one just ahead they
     ease off to its speed and slot in after it. The cars behind those have to brake too, as well as they can.
     THE OVERREACTION: a poor driver (`nervesOf`: nobody sound) sometimes swerves without looking, whoever is there, in as little as JERK[0] s, and runs wide. Whether that ends in a wreck is the
     sim's: they hit whoever is beside them, or the swerve asks more sideways of the car than this driver can hold (corner.js lateralCapability, the measure of every bend) and they spin (`loses`, crossing.js, wreck.js), or neither. Never a truck, never
     into the player's own car, and never on a road of two lanes, where a wreck leaves no way past [Jay, 16 December, of the reckless drivers' wrecks: "keep them out of 2-lane sections"].
   A SIREN (game/police.js) asks the same of everybody in its lane [Jay, 30 December: "Let's try making traffic actually move out of the polices way instead"]: `hornAt` with `siren` the same time. They hear it, move over by the same rules
   and push in where there is no gap; but nobody speeds up for it (SIREN of their own speed, while they make way) and nobody panics, so the police clear a lane and do not strew it with wrecks.
   Every number is in MAKE_WAY, [invented, for Jay] unless marked. Pure; it draws from the driver's own seed and the honk's time, so a run replays exactly.
   ===================================================================== */
import { deficitOf } from "../core/driver.js";
import { REACTION_FLOOR } from "../core/perception.js";
import { rng } from "../core/rng.js";
import { vehicleOf } from "./traffic.js";
import { lateralCapability } from "./corner.js";

export const MAKE_WAY = Object.freeze({
  SIREN: 0.95,
  HEAR: REACTION_FLOOR, HEAR_POOR: 0.3,
  FOR: 6, FADE: 4,
  PUSH: 1.3, PUSH_HEAVY: 1.1, OVER: 4, ACCEL: 2, HEADWAY: 0.5,
  SWERVE: 0.5, KAPPA: 0.3, TAIL: 2, BRISK: 8,
  GIVE: 4, GIVE_UNDER: 8, NOTICE_MOST: 1,
  /* Having made way, they stay out of it this long (an ordinary change settles for 6 s). */
  SETTLE: 12,
  /* THE OVERREACTION: none up to NERVES_FROM, rising evenly to PANIC of honks at NERVES_TO; WIDE m past the new lane's centre, WIDE_EDGE where there is no lane beyond it; LANES lanes at least.
     JERK: how long the swerve takes, s, drawn between; one who cannot hold it loses the car LOST_AT of the way across, straightening up. */
  NERVES_FROM: 0.2, NERVES_TO: 0.6, PANIC: 0.75, JERK: Object.freeze([1.5, 3.6]), LOST_AT: 0.6, WIDE: 1.6, WIDE_EDGE: 0.6, LANES: 3,
});

/* When a honked driver has heard it. */
export const heardAt = (me, cfg = MAKE_WAY) => me.hornAt + cfg.HEAR + cfg.HEAR_POOR * (deficitOf(me.ratings ?? {}, "observation").deficit ?? 0);

/* Whether it is a siren they heard last, not the player's horn. */
export const bySiren = (a) => a.siren != null && a.siren === a.hornAt;
/* HOW HARD THEY ARE PUSHING NOW: 0 (nobody honked at them, or it has worn off) to 1. */
export function pushOf(world, me, cfg = MAKE_WAY) {
  if (!world.hornYield || me.hornAt == null || me.player || me.crash) return 0;
  const t = world.t - heardAt(me, cfg);
  return t < 0 ? 0 : t < cfg.FOR ? 1 : Math.max(0, 1 - (t - cfg.FOR) / cfg.FADE);
}
/* The driver as they decide while pushing (crossing.js, where the weather and the load are read: decided from, never written back). */
export function pushed(world, me, cfg = MAKE_WAY) {
  const p = pushOf(world, me, cfg);
  if (!p) return me;
  if (bySiren(me)) { const out = me.hornDone === me.hornAt, v = cfg.SIREN * me.v0, after = nosing(world, me) ? me.nose.after : null; return out ? me : { ...me, v0: after != null ? Math.min(v, Math.max(after, 0.6 * me.v0)) : v, headway: me.headway * cfg.HEADWAY }; }
  const body = vehicleOf(me), heavy = body.accel < 2, most = Math.max(me.v0 * (heavy ? cfg.PUSH_HEAVY : cfg.PUSH), heavy ? 0 : (me.hornV ?? 0) + cfg.OVER), want = nosing(world, me) && me.nose.after != null ? Math.min(most, me.nose.after) : most;
  return { ...me, v0: me.v0 + p * (want - me.v0), headway: me.headway * (1 - p * (1 - cfg.HEADWAY)), dims: { ...body, accel: body.accel * (1 + p * (cfg.ACCEL - 1)) } };
}

/* PUSHING IN (lanechange.js makeWay sets `nose` on the honked driver while no gap takes them: { at, give, after }): `give`, the car in the lane they want that is in their way; `after`, the speed of one just ahead there. */
export const nosing = (world, me) => me.nose != null && world.t - me.nose.at < 0.12 && !me.crash;
/* Who is being pushed in on this tick: the car's id to the pusher; null, almost always, when nobody is. */
export function givers(world) {
  if (!world.hornYield) return null;
  let m = null;
  for (const a of world.actors) if (a.nose && a.nose.give != null && nosing(world, a)) (m ??= new Map()).set(a.nose.give, a);
  return m;
}
/* What that asks of the car pushed in on: braking (m/s^2, negative) from when they have noticed, never to more than GIVE_UNDER m/s under the pusher's speed; Infinity asks nothing. `since`: when it began. */
export const giveWay = (world, me, who, since, cfg = MAKE_WAY) => (world.t - since < Math.min(cfg.NOTICE_MOST, me.notices ?? cfg.HEAR) || (me.v ?? 0) < (who.v ?? 0) - cfg.GIVE_UNDER ? Infinity : -cfg.GIVE * (vehicleOf(me).most / 8));

/* HOW POOR A DRIVER, for this: the mean deficit on the four axes a fright is handled with, 0 to 1. */
export const nervesOf = (ratings) => ["observation", "confidence", "steering", "braking"].reduce((s, a) => s + (deficitOf(ratings ?? {}, a).deficit ?? 0), 0) / 4;
export const panicChance = (ratings, cfg = MAKE_WAY) => cfg.PANIC * Math.max(0, Math.min(1, (nervesOf(ratings) - cfg.NERVES_FROM) / (cfg.NERVES_TO - cfg.NERVES_FROM)));
/* Whether this honk is one they overreact to: { dir, T }, the side they swerve to (-1 or 1) and how long they take over it (s), or null. One draw a honk, so asked again it is the same answer. */
export function panicOf(world, me, cfg = MAKE_WAY) {
  if ((me.kind ?? "car") !== "car" || me.hot || bySiren(me) || me.flashed === me.hornAt) return null;   // `flashed`: asked by a racer's lights and not by the player's horn (game/climb.js)
  const r = rng((world.seed ?? 1) * 6151 + (me.n ?? 0) * 104729 + Math.round(me.hornAt * 20) * 31 + 11);
  return r() < panicChance(me.ratings, cfg) ? { dir: r() < 0.5 ? -1 : 1, T: cfg.JERK[0] + (cfg.JERK[1] - cfg.JERK[0]) * r() } : null;
}
/* Whether a swerve of `sep` m across in T s is more than they, their car and the road have to give: the blend's steepest sideways acceleration, 6 sep / T^2 (core/motion.js changeTime), against their own capability. */
export const loses = (world, me, sep, T) => (6 * sep) / (T * T) > lateralCapability(me, world.grip ?? 1);
/* The ones who lose it on the tick to time `t`, from the cars as they are after it: [id]. */
export const lostNow = (cars, t) => cars.filter((a) => a.lc?.lostAt != null && !a.crash && t >= a.lc.lostAt).map((a) => a.id);
