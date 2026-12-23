/* =====================================================================
   THE RIVAL RACE, "A CHALLENGER APPEARS" (Jay, 16 December 2026: "rival cars that will race against you"; he picked "Both, reckless first", and of the race: "I want it to feel like
   'a challenger appears' type of moment when they go past the player and the chase begins"; 17 December, the reckless drivers live: "Start it"). Endless only, where the run asks for it
   (endless.js newEndless `race`).

   WHAT HAPPENS: from wave FROM_WAVE, a named driver (sim/rivals.js: Victor, Mason, Hannah, in turn) is made from a traffic car behind the player, out of sight, in the fastest car of the
   player's tier. The reckless drivers' warning shows them coming with their name. When they come past the player, the race is on: the first to cover RACE_M more metres wins. A win pays
   BONUS points times the multiplier and LINKS chain links; a loss costs nothing; a crash still ends the run. One who falls out of the window behind the player (sim/shaping.js retires a car
   there) has lost; one who crashes has lost. The next challenger is due EVERY waves after a race ends; one who never gets past within COME_S s is let go and the next is due a wave later.

   HOW THEY DRIVE: as a reckless driver does (hothead.js asHot: the same weave, the wide moves and the shoulder when stuck), with their own ratings (sim/rivals.js) and never a misjudged gap or a
   lunge: a challenger races, they do not cause wrecks. KEPT CLOSE, so the race stays a race (the plan: "He is kept close to you so the race stays tight"): ahead of the player by more than HOLD m
   they want the player's speed, so they do not vanish; ahead by less, SHARE of their car's top; behind, the player's speed plus CATCH, never over their car's top, so a player at their own top
   in clear road cannot be caught by a car no faster. Every number is in RACE, [invented, for Jay] unless marked.
   ===================================================================== */
import { RIVALS } from "../sim/rivals.js";
import { DT } from "../sim/crossing.js";
import { rng } from "../core/rng.js";
import { CARS, CAR_IDS } from "./cars.js";
import { asHot, relOf, usable, stuckOf, HOT } from "./hothead.js";

export const RACE = Object.freeze({
  /* The first from this wave; the next EVERY waves after the last one ended; never a race in the test drive (unlocks.js) [invented, for Jay: the plan's waves 3, 6 and 9]. */
  FROM_WAVE: 3, EVERY: 3,
  /* Made from a car this far behind the player (m), out of sight; nearer than the reckless drivers' 320 m (hothead.js BAND_FAR), since a challenger is no faster than the fastest car of the tier and one made 280 m back took 45 s to arrive [M, seed 1, wave 3, the Hatch] [invented]. */
  BAND_NEAR: 90, BAND_FAR: 220,
  /* One who has not come past the player within COME_S s is let go, and the next is due a wave later [invented]. */
  COME_S: 75,
  /* The race: RACE_M metres from where they come past [invented, for Jay: the plan's "2 to 3 km"]. */
  RACE_M: 2000,
  /* Kept close: see the header [invented, for Jay]. SHARE of their car's top when racing near (0.92 left the bot that drives the checks 80 to 110 m behind every race [M, seeds 3 to 6]); CATCH km/h over
     the player's speed behind; more than HOLD m ahead and they hold the player's speed (80 m let them stay out of the player's reach). */
  SHARE: 0.88, CATCH: 20 / 3.6, HOLD: 50,
  /* Coming up from behind, before the race: the player's speed plus COME, so they arrive (hothead.js HOT.CHASE's reason) [invented]. */
  COME: 40 / 3.6,
  /* A win: BONUS points times the multiplier, and LINKS links on the chain [invented, for Jay: the plan's "about 1,500 points times your multiplier plus 5 chain links"]. */
  BONUS: 1500, LINKS: 5,
  /* The words on screen: the moment held APPEAR_S s, the result END_S s [invented]. */
  APPEAR_S: 3, END_S: 3.5,
  /* Who races, in turn: the bold and the expert (sim/rivals.js); Brenda, the timid one, does not race [invented, for Jay]. */
  WHO: Object.freeze(["Victor", "Mason", "Hannah"]),
});

/* The challenger's car: the fastest of the player's tier (cars.js), or null for a car with no tier (the rig: no races). */
export function rivalCarOf(car) {
  const tier = CARS[car]?.tier;
  if (tier == null) return null;
  return CAR_IDS.filter((id) => CARS[id].tier === tier).reduce((b, id) => (!b || CARS[id].top > CARS[b].top ? id : b), null);
}

/* The speed a challenger wants: `phase` "coming", "on" or "done", `along` m ahead of the player (negative behind), `vMe` the player's speed, `top` their car's top (m/s). */
export function raceSpeed(phase, along, vMe, top, cfg = RACE) {
  if (phase === "done") return cfg.SHARE * top;
  if (phase === "coming") return Math.min(top, Math.max(cfg.SHARE * top, vMe + cfg.COME));
  if (along > cfg.HOLD) return Math.min(top, vMe);
  if (along >= 0) return cfg.SHARE * top;
  return Math.min(top, vMe + cfg.CATCH);
}

/* The race's own state on the run: { n (races begun), next (the wave the next is due), now (the race on, or null), log, show (the words on screen, or null) }. */
export const newRaceState = (cfg = RACE) => ({ n: 0, next: cfg.FROM_WAVE, now: null, log: [], show: null });

/* On a way that goes straight on: a car already on its way to an exit ramp is not made a challenger (its plan, below, takes effect at the next junction). */
const straightOn = (world, a) => world.course.at[a.k ?? 0]?.layout?.paths?.[a.route]?.intent === "straight";

/* Make `a` the challenger `who` (sim/rivals.js) in car `rc`. */
export function asChallenger(world, a, who, rc, vMe, cfg = RACE) {
  const top = CARS[rc].top, v = raceSpeed("coming", -cfg.BAND_NEAR, vMe, top, cfg);
  const h = asHot(world, a, v, { ...HOT, RATINGS: who.ratings });
  /* `plan: []`: at every junction the sim's route choice takes "straight" (sim/crossing.js wantFor: a plan's step past its end is "straight"), so a challenger never takes an exit ramp, as one
     did before this (seed 2, wave 3: Victor, 46 m behind the player, on his way to the off-ramp) [M]; `want: null` drops a lane change toward an exit already wanted. */
  return { ...h, plan: [], want: null, colour: who.colour, hot: { ...h.hot, reads: 1, lunge: false }, race: { name: who.name, car: rc, top } };
}

/* ONE TICK, after the sim's and the reckless drivers': `rs` the race state, `world` now, `wave`, `vMe` the player's speed, `meDist` the player's metres so far, `car` the player's car, `narrow`
   whether the player is in a narrow section, `test` whether this is a test drive. Returns { world, rs, result } (result: null, or { name, won, why } on the tick a race ends). */
export function raceTick(rs, world, { wave, vMe, meDist, car, narrow = false, test = false }, cfg = RACE) {
  const pl = world.actors.find((a) => a.player);
  if (!pl || test) return { world, rs, result: null };
  let { n, next, now, log, show } = rs, actors = world.actors, changed = false, result = null;
  const t = world.t;
  if (show && t - show.t > (show.kind === "appear" ? cfg.APPEAR_S : cfg.END_S)) show = null;
  /* Steer every challenger on the road, the one racing and any who has finished and is driving off. */
  actors = actors.map((a) => {
    if (!a.race || a.crash) return a;
    const r = relOf(world, pl, a), phase = now?.id === a.id ? now.phase : "done";
    const v = raceSpeed(phase, r.along, vMe, a.race.top, cfg), stuck = stuckOf(a, v);
    changed = true;
    return { ...a, v0: v, hot: { ...a.hot, v, base: v, reads: 1, lunge: false, stuck, skirt: stuck >= HOT.STUCK_S } };
  });
  /* The race on. */
  if (now) {
    const a = actors.find((x) => x.id === now.id), end = (won, why) => { result = { name: now.name, won, why }; log = [...log, { t, name: now.name, won, why }]; show = { kind: won ? "won" : "lost", name: now.name, t }; now = null; next = wave + cfg.EVERY; };
    if (!a) { if (now.phase === "on") end(true, "behind"); else { now = null; next = wave + 1; } }   // retired by shaping: out of the window behind the player
    else if (a.crash) { if (now.phase === "on") end(true, "crash"); else { now = null; next = wave + 1; } }
    else if (now.phase === "coming") {
      const r = relOf(world, pl, a);
      if (r.along > 0) { now = { ...now, phase: "on", at: t, me0: meDist, them: 0 }; show = { kind: "appear", name: now.name, t }; }
      else if (t - now.made > cfg.COME_S) { actors = actors.map((x) => (x.id === a.id ? { ...x, race: { ...x.race, done: true } } : x)); now = null; next = wave + 1; changed = true; }
    } else {
      const them = now.them + (a.v ?? 0) * DT, mine = meDist - now.me0;
      now = { ...now, them };
      if (mine >= cfg.RACE_M && mine >= them) end(true, "line");
      else if (them >= cfg.RACE_M) end(false, "line");
    }
  }
  /* A new challenger, when one is due. */
  if (!now && !narrow && wave >= next) {
    const rc = rivalCarOf(car);
    const pick = rc ? actors.map((a) => (usable(a) && straightOn(world, a) ? { a, r: relOf(world, pl, a) } : null)).filter((c) => c && c.r.turn < 60 && c.r.along >= -cfg.BAND_FAR && c.r.along <= -cfg.BAND_NEAR) : [];
    if (pick.length) {
      const c = pick[Math.floor(rng(world.seed * 4111 + Math.round(t * 20))() * pick.length)];
      const name = cfg.WHO[n % cfg.WHO.length], who = RIVALS.find((x) => x.name === name);
      actors = actors.map((a) => (a.id === c.a.id ? asChallenger(world, a, who, rc, vMe, cfg) : a));
      now = { id: c.a.id, name, phase: "coming", made: t };
      n += 1; changed = true;
    }
  }
  return { world: changed ? { ...world, actors } : world, rs: { n, next, now, log, show }, result };
}

/* THE PLAYER TOOK ANOTHER ROAD (sideroads.js): the challenger stays on the highway, so the race is off, neither won nor lost, and the next is due a wave later. */
export function raceOff(rs, world, wave) {
  if (!rs?.now) return { rs, world };
  return { rs: { ...rs, now: null, next: wave + 1, show: rs.show?.kind === "appear" ? null : rs.show }, world: { ...world, actors: world.actors.map((a) => (a.id === rs.now.id && a.race ? { ...a, race: { ...a.race, done: true } } : a)) } };
}

/* A CHALLENGER NOW, where a side road has a street racer (sideroads.js EXTRAS): the next is due at once, whatever the wave, if none is on. */
export const raceSoon = (rs) => (rs && !rs.now ? { ...rs, next: 0 } : rs);

/* What the screen shows of the race on: { name, gap (m, + they are ahead), left (m the player has to go) } or null. */
export function raceView(rs, world, meDist, cfg = RACE) {
  const now = rs?.now;
  if (!now || now.phase !== "on") return null;
  const pl = world.actors.find((a) => a.player), a = world.actors.find((x) => x.id === now.id);
  if (!pl || !a) return null;
  return { name: now.name, gap: relOf(world, pl, a).along, left: Math.max(0, cfg.RACE_M - (meDist - now.me0)) };
}
