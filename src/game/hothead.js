/* =====================================================================
   RECKLESS DRIVERS, "HOTHEADS" (Jay, 16 December 2026: "rival cars that will race against you, or just drive like assholes amongst regular traffic (high speed) and can occasionally
   create a wreck you need to avoid"; he picked "Both, reckless first"). Endless only, and only where the run asks for them (endless.js newEndless `reckless`).

   WHAT ONE IS: a traffic car behind the player, out of sight, made into a driver who wants far more than the road's speed and has no patience for anybody. Nothing about how the sim drives
   changes; three fields carry it, read in three places:
   - `hot.v`, the speed they want (sim/traffic.js wantedFor reads it before the road's);
   - `hot.reads`, how much shorter than it is they believe the room for a lane change to be (sim/lanechange.js leadNeed and lagNeed divide by it): 1 is the truth;
   - `hot.look`, `hot.settle` and `hot.edge`, how far ahead they look for a better lane, how long they stay in one and how much longer a gap must be to go for it (sim/lanechange.js): so they weave;
   - `dims`, a car's body with a stronger pull and a sharper swerve (traffic.js vehicleOf), so they get up to that speed in seconds rather than in a minute, and snap across a lane.
   Their ratings are HOT.RATINGS, drawn through traffic.js `driver` like anybody's, so caution, gap and lane changes follow from them exactly as for every other driver. The skill dial never
   redraws them (sim/skill.js).

   THE FAIR ZONE: they misjudge a gap (`reads` above 1) only away from the player: well ahead, at least ZONE_S s of the player's speed and ZONE_MIN m, or well behind, BEHIND m or more (where it gets
   them through the traffic to the player). Near the player they judge the room as it is, and they never misjudge the room to the player's own car (sim/lanechange.js readsOf). So a wreck they cause
   ahead starts far enough off to stop or steer for.

   THE WRECK: a misjudged gap alone almost never ends in contact, because the sim's drivers brake hard enough to save it (measured, 16 December: 0 wrecks in 12 runs of 90 s, waves 3 to 10,
   with `reads` at 2.4 everywhere but near the player). So now and then, inside the lunge zone, a hothead LUNGES: changes lanes into a car beside them without looking, and does not swing back
   (`hot.lunge`, sim/lanechange.js attempt). That is the wreck; it slides and spins (sim/wreck.js), and the cars behind it brake, or do not. Every number is in HOT, [invented, for Jay] unless marked.
   ===================================================================== */
import { driver, PERSONAL, VEHICLES, HIGHWAY_TOP } from "../sim/traffic.js";
import { poseOf, DT } from "../sim/crossing.js";
import { limitAt } from "../sim/graph.js";
import { driverRoad } from "../sim/skill.js";
import { rng } from "../core/rng.js";
import { CARS } from "./cars.js";

export const HOT = Object.freeze({
  /* From this wave; at most MAX[i][1] on the road at once from wave MAX[i][0] (the highest that applies) [invented, for Jay: the plan's]. */
  FROM_WAVE: 2, MAX: [[2, 1], [5, 2], [9, 3]],
  /* At most one made every EVERY s, the first FIRST s into the run at the earliest [invented]. */
  EVERY: 12, FIRST: 20,
  /* Made from a car this far behind the player, along the player's heading (m): out of sight, and near enough to arrive; every other one from a car AHEAD_NEAR to AHEAD_FAR m ahead, past the
     sight, because in the thick traffic of the middle waves one made behind is held in the same traffic the player is and seldom gets past (measured, 16 December: on 2 of 6 seeds at wave 6
     no hothead got ahead of the player in 90 s) [invented]. */
  BAND_NEAR: 90, BAND_FAR: 320, AHEAD_NEAR: 180, AHEAD_FAR: 300,
  /* THE SPEED: SHARE of the player's car's top, never less than the fastest traffic (the road's speed x traffic.js HIGHWAY_TOP) plus OVER [invented, for Jay: the plan's 85% and +50 km/h]. */
  SHARE: 0.85, OVER: 50 / 3.6,
  /* THE WEAVE: they look LOOK s ahead for a lane worth taking (traffic looks 4) and settle SETTLE s between changes (traffic 6) (sim/lanechange.js) [invented, for Jay]. */
  LOOK: 1.5, SETTLE: 1.5,
  /* ...and take a lane whose car ahead is EDGE m farther off than the one they are behind (sim/lanechange.js thereOf) [invented, for Jay]. */
  EDGE: 15,
  /* Their pull (m/s^2): a quick car's, against traffic's 2.4; and their sideways comfort, LATERAL times a car's, so a lane change takes 1/sqrt(LATERAL) of a car's time and fits a shorter stretch (sim/lanechange.js T0) [invented]. */
  ACCEL: 4.5, LATERAL: 3,
  /* Who they are: bold and careless, sure of themselves, sharp enough at the wheel [invented, for Jay]. */
  RATINGS: Object.freeze({ observation: 0.4, confidence: 1.0, steering: 0.75, braking: 0.55, knowledge: 0.6, compliance: 0.0 }),
  /* THE MISJUDGEMENT: inside the fair zone a hothead believes the room is READS times what it is; READS grows by READS_WAVE a wave from FROM_WAVE, to READS_MAX [invented, tuned: see verify-hothead]. */
  READS: 2.0, READS_WAVE: 0.1, READS_MAX: 3.0,
  /* THE FAIR ZONE (s of the player's speed, and m) [invented, for Jay: the plan's "only far enough ahead that the player can stop"]. */
  ZONE_S: 2.0, ZONE_MIN: 40, BEHIND: 60,
  /* THE LUNGE (sim/lanechange.js attempt): after WAIT s in the lunge zone, WAIT drawn between WAIT_MIN and WAIT_MAX for each hothead and again after each lunge, a hothead changes lanes into a car
     beside them. The lunge zone is the fair zone's near edge to LUNGE_SPAN m past it: far enough off to stop or steer for, near enough to see happen [invented, for Jay; tuned in verify-hothead]. */
  /* LUNGE_SPAN 250 to 300 (20 December): once the lanes added where the road widens became road (sim/drive.js widened, 18 December), cars no longer stalled at the joins, and the
     wrecks that the stalls had made went with them: 2 of 6 runs with a hothead wreck at wave 6, against 4 of 6 at 250 before. At 300, 4 of 6 again (8 crashes); 350 made 5 of 6, with two
     more runs ending in the player's own crash [M, verify-hothead section 4]. */
  WAIT_MIN: 1, WAIT_MAX: 4, LUNGE_SPAN: 300,
  /* THE CHASE (Jay, having played it, 16 December: the warning shows "but it has yet to pass me and tends to just disappear after a few seconds"): one behind the player wants at least the
     player's speed plus CHASE, so it comes up and past; ahead of them, its own speed again. Before this the one behind wanted only its own speed, which a player near their car's top outran,
     and in traffic it came up to the player's speed and sat there [M, 16 December: of 16 warnings over waves 3 and 6, the swimmer driving, 3 ended with the car past, 10 with it no faster than the
     player] [invented]. */
  CHASE: 40 / 3.6,
  /* THE WARNING: one behind the player, nearer than WARN m and closing fast enough to reach them within WARN_S s, is shown at the bottom of the screen; a car merely faster for a moment, 200 m
     back, is not one coming past [invented; WARN_S for Jay's feedback above]. */
  WARN: 250, WARN_S: 8,
  /* ...and once shown for a car, held for HOLD s after it stops qualifying while that car is still behind the player within WARN, so traffic slowing it for a moment does not blink it off [invented]. */
  HOLD: 2,
  /* Never in a section of this many lanes or fewer (sections.js) [Jay: the plan's "keep them out of 2-lane sections"]. */
  NARROW: 2,
  /* MORE AGGRESSIVE (Jay, 17 December: "Reckless drivers should be a little more aggressive even, looking beyond changing lanes just once (or
     even multiple lanes in one move) to around a wall of traffic. They should even be willing to skirt the shoulder if they get really stuck").
     WIDE: they weigh the lane two over too, and take it in one move (sim/lanechange.js wideOf). STUCK_SHARE, STUCK_S: below this share of the
     speed they want for this long, not changing lane, they are stuck, and from then on skirt the shoulder where there is one (sim/skirt.js)
     [invented, for Jay]. */
  WIDE: true,
  STUCK_SHARE: 0.65, STUCK_S: 2.5,
});

/* THEIR PAINT: a hot magenta, brighter than any of the traffic's (three/actors.js TRAFFIC_PALETTE) and far from the player's near-white and a wreck's orange flash [invented, for Jay]. Set on
   the car itself too, so the 2D look (iso/draw.js, which paints a car its `colour`) shows it. */
export const HOT_PAINT = "#ff2e88";

/* How many may be on the road at once at this wave. */
export const hotMax = (wave, cfg = HOT) => (wave < cfg.FROM_WAVE ? 0 : cfg.MAX.reduce((n, [w, m]) => (wave >= w ? m : n), 0));
/* How hard they misjudge at this wave. */
export const readsAt = (wave, cfg = HOT) => Math.min(cfg.READS_MAX, cfg.READS + cfg.READS_WAVE * Math.max(0, wave - cfg.FROM_WAVE));
/* The speed a hothead wants with the player in `car` on a road of `roadSpeed` (m/s). */
export const hotSpeed = (car, roadSpeed, cfg = HOT) => Math.max(roadSpeed * HIGHWAY_TOP + cfg.OVER, cfg.SHARE * (CARS[car]?.top ?? 0));

/* Where `o` is from the player: `along` the player's heading (ahead is positive) and `across` it (m; positive to the player's right, toward the curb lane [M: 851 of 851 cars a lane over, seed 2])), and `turn`, the angle between their headings (degrees). */
export function relOf(world, pl, o) {
  const P = poseOf(world, pl), Q = poseOf(world, o), h = (P.rot * Math.PI) / 180, dx = Q.x - P.x, dy = Q.y - P.y;
  return { along: dx * Math.cos(h) + dy * Math.sin(h), across: -dx * Math.sin(h) + dy * Math.cos(h), turn: Math.abs((((Q.rot - P.rot) % 360) + 540) % 360 - 180) };
}

/* A car that may be made into one (or into a challenger, race.js): an ordinary car of the traffic, driving, on the player's own way. */
export const usable = (a) => !a.player && !a.hot && !a.crash && !a.rival && !a.candidate && !a.parked && !a.offLane && !a.shadow && !a.shadowOf && !a.slide && (a.kind ?? "car") === "car" && a.n != null;

/* How long a hothead waits in the lunge zone before its `i`th lunge, from its own seed. */
const waitFor = (world, a, i, cfg = HOT) => cfg.WAIT_MIN + (cfg.WAIT_MAX - cfg.WAIT_MIN) * rng((world.seed ?? 1) * 104729 + (a.n ?? 0) * 31 + i * 7 + 3)();

/* Make `a` a hothead: drawn again with HOT.RATINGS (traffic.js `driver`, the same person's seed), wanting `v`. */
export function asHot(world, a, v, cfg = HOT) {
  const who = driver(driverRoad(world, a), world.seed, a.n, cfg.RATINGS, null, "car", 0);
  const out = { ...a };
  for (const k of PERSONAL) out[k] = who[k];
  return { ...out, v0: v, colour: HOT_PAINT, hot: { v, base: v, reads: 1, look: cfg.LOOK, settle: cfg.SETTLE, edge: cfg.EDGE, wide: cfg.WIDE, lunge: false, zoneT: 0, wait: waitFor(world, a, 0, cfg), stuck: 0, skirt: false }, dims: { ...VEHICLES.car, accel: cfg.ACCEL, lateral: cfg.LATERAL } };
}

/* STUCK: how long `a` has been held well under the speed `v` they want, not changing lane and not already on the shoulder; at STUCK_S they skirt it (sim/skirt.js). The challenger (race.js) reads it too. */
export const stuckOf = (a, v, cfg = HOT) => (!a.lc && !a.skirt && (a.v ?? 0) < cfg.STUCK_SHARE * v ? (a.hot.stuck ?? 0) + DT : 0);

/* ONE TICK, after the sim's: `es` the run before it, `world` after it, `wave` the wave now, `narrow` whether the player is in a narrow section. Returns { world, hotAt, hotN } (hotAt: when the next may
   be made; hotN: how many have been made). */
export function hotTick(es, world, wave, narrow, cfg = HOT) {
  const pl = world.actors.find((a) => a.player);
  if (!pl) return { world, hotAt: es.hotAt, hotN: es.hotN ?? 0 };
  const vMe = pl.v ?? 0, zoneNear = Math.max(cfg.ZONE_S * vMe, cfg.ZONE_MIN), reads = narrow ? 1 : readsAt(wave, cfg);
  let hotAt = es.hotAt ?? es.t0 + cfg.FIRST, hotN = es.hotN ?? 0, changed = false;
  /* The ones on the road: misjudging inside the fair zone, judging truly everywhere else. A wrecked one is a wreck like any other. */
  let actors = world.actors.map((a) => {
    if (!a.hot || a.crash || a.race || a.swim || a.police || a.flees) return a;   // a challenger (race.js) and one who swims (swim.js) are steered there, not here
    const r = relOf(world, pl, a), want = r.along > zoneNear || r.along < -cfg.BEHIND ? reads : 1;
    /* The lunge: the clock runs in the lunge zone; once it passes the wait the next change is a lunge; one begun starts the clock again with a new wait. */
    const inLunge = !narrow && r.along > zoneNear && r.along < zoneNear + cfg.LUNGE_SPAN;
    let { zoneT, wait, lunges = 0 } = a.hot;
    if (a.lc?.lunge && a.hot.lunge) { lunges += 1; zoneT = 0; wait = waitFor(world, a, lunges, cfg); }
    else if (inLunge) zoneT += DT;
    const lunge = inLunge && zoneT >= wait;
    /* The chase: behind the player, at least their speed plus CHASE; level with them or ahead, its own. */
    const base = a.hot.base ?? a.hot.v, v = r.along < 0 ? Math.max(base, vMe + cfg.CHASE) : base;
    const stuck = stuckOf(a, v, cfg);
    const hot = { ...a.hot, v, reads: want, zoneT, wait, lunges, lunge, stuck, skirt: stuck >= cfg.STUCK_S };
    changed = true;
    return { ...a, v0: v, hot };
  });
  /* A new one, if the wave allows another and it is time. */
  const live = actors.filter((a) => a.hot && !a.crash && !a.race && !a.swim && !a.police && !a.flees).length;
  if (!narrow && live < hotMax(wave, cfg) && world.t >= hotAt) {
    const [lo, hi] = hotN % 2 === 0 ? [-cfg.BAND_FAR, -cfg.BAND_NEAR] : [cfg.AHEAD_NEAR, cfg.AHEAD_FAR];
    const pick = actors.map((a) => (usable(a) ? { a, r: relOf(world, pl, a) } : null)).filter((c) => c && c.r.turn < 60 && c.r.along >= lo && c.r.along <= hi);
    if (pick.length) {
      const c = pick[Math.floor(rng(world.seed * 7919 + Math.round(world.t * 20))() * pick.length)];
      const v = hotSpeed(es.car, limitAt(world.course, c.a) ?? 27.8, cfg);
      actors = actors.map((a) => (a.id === c.a.id ? asHot(world, a, v, cfg) : a));
      hotAt = world.t + cfg.EVERY; hotN += 1; changed = true;
    }
  }
  return { world: changed ? { ...world, actors } : world, hotAt, hotN };
}

/* THE WARNING: the nearest hothead behind the player, nearer than WARN m and closing on them fast enough to reach them within WARN_S s, or, for HOLD s after it stops qualifying, the one last
   warned of while it is still behind the player within WARN: { id, d (m behind), across (m, + to the player's right), at (the clock when it last qualified) } or null. `prev` is the last answer. */
export function hotBehind(world, prev = null, cfg = HOT) {
  const pl = world.actors.find((a) => a.player);
  if (!pl) return null;
  let best = null;
  for (const a of world.actors) {
    const closing = (a.v ?? 0) - (pl.v ?? 0);
    if (!a.hot || a.crash || a.police || closing <= 0 || (a.swim && a.swim.phase !== "come")) continue;   // one who swims with the player (swim.js) trades places all the time
    const r = relOf(world, pl, a);
    if (r.along < 0 && -r.along <= cfg.WARN && -r.along <= closing * cfg.WARN_S && r.turn < 60 && (!best || -r.along < best.d)) best = { id: a.id, d: -r.along, across: r.across, at: world.t };
  }
  if (best || !prev || world.t - prev.at > cfg.HOLD) return best;
  const a = world.actors.find((x) => x.id === prev.id);
  if (!a?.hot || a.crash) return null;
  const r = relOf(world, pl, a);
  return r.along < 0 && -r.along <= cfg.WARN && r.turn < 60 ? { id: a.id, d: -r.along, across: r.across, at: prev.at } : null;
}
