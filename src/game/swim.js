/* =====================================================================
   DRIVERS WHO SWIM AS YOU DO (Jay, 23 December 2026: "There's a street racer modifier but I'm not sure what it does, I never see anyone trying to swim with me. NPCs driving like you are and occasionally making
   accidents would add a good amount of spice to driving along"). Endless only, where the run has reckless drivers (endless.js `reckless`).

   WHY THE RECKLESS DRIVERS (hothead.js) ARE NOT THIS: they want 190 km/h or more whatever the player does, so they go by and are gone, or sit in the queue behind; and none is ever on a road of two lanes, which most
   side roads are. Somebody weaving was near the player 16% of the time; with these, 57%, and a lane changed beside them 3.4 times a minute, not 1.0 [M, tools/measure/swim-met.mjs runs, 20 seeds at 110, 140 and 170 km/h].

   WHAT ONE IS: a car of the traffic, out of sight, made into a sound and bold driver in a sports car (their own paint, SWIM_PAINT), who wants THE PLAYER'S speed, not the road's, and weaves for it as a reckless driver
   does (hothead.js asHot: the look ahead, the short settling, two lanes in one move), judging every gap truly. Three parts, one after the other:
     COME: from ahead they ease off until the player is up with them; from behind they come up faster than the player.
     SWIM: for STAY s they keep company. The place they want is a point near the player that moves slowly from FAR m ahead to BACK m behind and forward again, so the two trade places.
     GO: they have had enough and leave the way a reckless driver drives. Some of them (WILD) overdo it: they misjudge gaps, and lunge into a car beside them (sim/lanechange.js), only well ahead of the player,
     where the player can still stop or steer (hothead.js's fair zone), and never on a road of two lanes [Jay, 16 December: "keep them out of 2-lane sections", of the reckless drivers' wrecks].
   At most `most` at once: MAX's for the wave, one on a road of two lanes, and whatever a road asks for itself (sideroads.js `swimmers`). Every number is in SWIM, [invented, for Jay] unless marked.
   Pure: no React, no three, no canvas.
   ===================================================================== */
import { DT } from "../sim/crossing.js";
import { limitAt } from "../sim/graph.js";
import { rng } from "../core/rng.js";
import { CARS } from "./cars.js";
import { asHot, relOf, usable, stuckOf, hotSpeed, readsAt, HOT } from "./hothead.js";
import { sectionOfRoad } from "./sections.js";
import { isSide } from "./sideroads.js";

export const SWIM = Object.freeze({
  /* The first FIRST s into the run at the earliest; the next REST s after one has left, or SOON s after one who never met the player; on a road just driven on to, SOON s after. */
  FIRST: 8, REST: Object.freeze([12, 22]), SOON: 2,
  /* At most this many at once from this wave: [wave, how many]. */
  MAX: Object.freeze([Object.freeze([1, 1]), Object.freeze([3, 2]), Object.freeze([7, 3])]), NARROW: 1,
  /* Made from a car past the sight ahead, up to AHEAD m past it, or BEHIND m behind. */
  AHEAD: 90, BEHIND: Object.freeze([90, 200]),
  /* COME: EASE m/s slower than the player from ahead, never under LEAST of the road's speed; PUSH m/s faster from behind; with them once within WITH m, given up after COME_S s; and let go once they
     have been on another road than the player for APART s (the two seldom pass a fork in the same second). */
  EASE: 20, LEAST: 0.55, PUSH: 40 / 3.6, WITH: 62, COME_S: 50, APART: 8,
  /* SWIM: how long (s), then on until they are LEAVE m ahead, so they are seen to go, LATE s more at most; the place they want, FAR m ahead to BACK m behind, there and back in ROUND s; every m they are off it is PULL m/s, up to FASTER and SLOWER m/s of difference. */
  STAY: Object.freeze([28, 48]), LEAVE: 15, LATE: 20, FAR: 48, BACK: 24, ROUND: Object.freeze([22, 34]), PULL: 0.35, FASTER: 9, SLOWER: 9,
  /* GO: this share of them overdo it; the lunge comes from MORE m (a lunge drops back toward the player) to LUNGE_SPAN m past the fair zone's near edge, after WAIT s there; they pull away from the player at AWAY m/s
     until they are there, and then hold it, for GO_S s in all. */
  WILD: 0.9, LUNGE_SPAN: 240, WAIT: Object.freeze([0, 1]), GO_S: 50, AWAY: 20, MORE: 14,
  /* THE WEAVE (hothead.js HOT.LOOK and EDGE): they look LOOK s ahead and take a lane whose car ahead is EDGE m farther off. */
  LOOK: 2.5, EDGE: 8,
  /* Who they are: they see well and steer well, sure of themselves, and care little for the rules. */
  RATINGS: Object.freeze({ observation: 0.9, confidence: 1.0, steering: 0.9, braking: 0.8, knowledge: 0.8, compliance: 0.1 }),
});
/* THEIR PAINT, one that nothing else on the road has (three/actors.js TRAFFIC_PALETTE, hothead.js HOT_PAINT, sim/rivals.js), and THEIR CARS, bodies of cars.js BODY_IDS [invented, for Jay]. */
export const SWIM_PAINT = "#a6ff1f";
export const SWIM_CARS = Object.freeze(["aero", "widebody", "midengine"]);

export const swimMax = (wave, narrow, own = 0, cfg = SWIM) => Math.max(own, Math.min(narrow ? cfg.NARROW : Infinity, cfg.MAX.reduce((n, [w, m]) => (wave >= w ? m : n), 0)));
const between = (r, [a, b]) => a + (b - a) * r();

/* The fastest one goes for the player's company: their own car is as good as the player's. */
const topFor = (car, posted) => Math.max(hotSpeed(car, posted), CARS[car]?.top ?? 0);
/* The place they want near the player, m ahead of them, `t` s into the company: from FAR to -BACK and forward again. */
export const placeAt = (sw, t, cfg = SWIM) => (cfg.FAR - cfg.BACK) / 2 + ((cfg.FAR + cfg.BACK) / 2) * Math.cos((2 * Math.PI * t) / sw.round + sw.turn);
/* In the player's own lane and just ahead of them, they never slow down to let the player by: that would be a brake check. LANE_M m across is the same lane, NOSE m ahead is just ahead [invented]. */
const LANE_M = 2.6, NOSE = 60;
/* The speed they want: `along` m ahead of the player and `across` m to their right, whose speed is `vMe`, on a road of `posted` m/s; never over `top`. */
export function swimSpeed(sw, along, across, vMe, posted, top, t, cfg = SWIM) {
  const inFront = along > 0 && along < NOSE && Math.abs(across) < LANE_M;
  if (sw.phase === "come") return inFront ? Math.min(top, Math.max(cfg.LEAST * posted, vMe)) : along < 0 ? Math.min(top, Math.max(posted, vMe + cfg.PUSH)) : Math.min(top, Math.max(cfg.LEAST * posted, vMe - Math.min(cfg.EASE, 2 + Math.max(0, along - cfg.WITH) / 5)));
  const off = placeAt(sw, t - sw.at, cfg) - along;
  return Math.min(top, Math.max(cfg.LEAST * posted, vMe + Math.max(inFront ? 0 : -cfg.SLOWER, Math.min(cfg.FASTER, off * cfg.PULL))));
}

const roadOf = (world, a) => { const L = world.course.at[a.k ?? 0]?.layout, p = L?.paths?.[a.route]; return p ? L.legs[a.s > p.clearAt ? p.to : p.from]?.road : null; };
/* On the player's own way: the same side road, or the highway with them. */
const withMe = (sec, his) => his != null && (isSide(sec) || isSide(his) ? sec === his : true);

/* Make `a` one of them. */
export function asSwimmer(world, a, v, seed, cfg = SWIM) {
  const r = rng(seed), h = asHot(world, a, v, { ...HOT, RATINGS: cfg.RATINGS, LOOK: cfg.LOOK, EDGE: cfg.EDGE });
  return { ...h, plan: [], want: null, colour: SWIM_PAINT, drives: SWIM_CARS[Math.floor(r() * SWIM_CARS.length)], hot: { ...h.hot, reads: 1, lunge: false },
    swim: { phase: "come", at: world.t, stay: between(r, cfg.STAY), round: between(r, cfg.ROUND), turn: 2 * Math.PI * r(), wild: r() < cfg.WILD, wait: between(r, cfg.WAIT), zoneT: 0 } };
}

/* The nearest car in the lane beside `a`, whose place from the player is `r`: { d (m it is ahead of `a`), v }, or null; none nearer the player than the fair zone's edge, `near`. */
function beside(world, pl, a, r, near) {
  let best = null;
  for (const o of world.actors) {
    if (o === a || o === pl || o.crash || o.hot || o.shadow || o.parked) continue;
    const q = relOf(world, pl, o), side = Math.abs(q.across - r.across), d = q.along - r.along;
    if (side > 2.4 && side < 4.9 && Math.abs(d) < 45 && q.along > near && q.turn < 60 && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, v: o.v ?? 0 };
  }
  return best;
}

/* ONE TICK, after the sim's: `st` { next, n } (when the next may be made, how many have been) or null, `wave`, `narrow` whether the player is on a road of two lanes, `sec` the section they are in, `turned` whether they have
   just driven on to a side road or off one, `own` how many this road asks for. Returns { world, st }. */
export function swimTick(st, world, { wave, narrow, sec, car, t0, turned = false, own = 0 }, cfg = SWIM) {
  const pl = world.actors.find((a) => a.player), t = world.t;
  let { next, n } = st ?? { next: t0 + cfg.FIRST, n: 0 };
  if (!pl) return { world, st: { next, n } };
  if (turned) next = Math.min(next, t + cfg.SOON);
  const vMe = pl.v ?? 0, zoneNear = Math.max(HOT.ZONE_S * vMe, HOT.ZONE_MIN), posted = limitAt(world.course, pl) ?? 27.8, top = topFor(car, posted), rest = rng((world.seed ?? 1) * 2027 + n * 17 + 5);
  let company = 0, changed = false;
  let actors = world.actors.map((a) => {
    if (!a.swim || a.crash) return a;
    changed = true;
    let sw = a.swim;
    const r = relOf(world, pl, a), here = withMe(sec, sectionOfRoad(roadOf(world, a)));
    if (sw.phase !== "go" && (here ? sw.apart : true)) sw = { ...sw, apart: here ? 0 : (sw.apart ?? 0) + DT };
    if (sw.phase === "come" && here && Math.abs(r.along) < cfg.WITH) sw = { ...sw, phase: "swim", at: t };
    else if ((sw.phase === "come" && t - sw.at > cfg.COME_S) || (sw.phase === "swim" && t - sw.at > sw.stay && (r.along > cfg.LEAVE || t - sw.at > sw.stay + cfg.LATE)) || (sw.phase !== "go" && sw.apart > cfg.APART)) { next = sw.phase === "swim" ? t + between(rest, cfg.REST) : Math.min(next, t + cfg.SOON); sw = { ...sw, phase: "go", at: t }; }   // one who never met the player makes room for the next at once
    if (sw.phase !== "go") {
      company++;
      const v = swimSpeed(sw, r.along, r.across, vMe, posted, top, t, cfg), stuck = stuckOf(a, v);
      return { ...a, v0: v, swim: sw, hot: { ...a.hot, v, base: v, reads: 1, lunge: false, stuck, skirt: stuck >= HOT.STUCK_S } };
    }
    /* Leaving; and the one who overdoes it, only well ahead of the player and never on a narrow road. */
    const wild = sw.wild && !narrow && here && t - sw.at < cfg.GO_S, inZone = wild && r.along > zoneNear + cfg.MORE && r.along < zoneNear + cfg.LUNGE_SPAN;
    /* The wild one pulls away at a pace the player can still see, and holds it once in the zone, squeezing up beside whoever is near in the next lane, until it goes wrong; mid-lunge, at the speed of the car it is going into, or it would be past it before it got there. */
    const into = a.lc?.lunge ? world.actors.find((x) => x.id === a.lc.unseen) : null;
    const by = inZone && !into ? beside(world, pl, a, r, zoneNear) : null;
    const v = into ? Math.max(0.7 * posted, into.v ?? 0) : by ? Math.min(top, Math.max(0.7 * posted, by.v + Math.max(-6, Math.min(8, by.d * 0.5)))) : !wild ? top : Math.min(top, Math.max(posted, r.along > zoneNear + 4 * cfg.MORE ? vMe : vMe + cfg.AWAY));
    if (inZone) sw = { ...sw, zoneT: sw.zoneT + DT };
    if (a.lc?.lunge && a.hot.lunge) sw = { ...sw, zoneT: 0 };
    const stuck = stuckOf(a, v);
    return { ...a, v0: v, swim: sw, hot: { ...a.hot, v, base: v, reads: wild && r.along > zoneNear ? readsAt(wave) : 1, lunge: inZone && sw.zoneT >= sw.wait, stuck, skirt: stuck >= HOT.STUCK_S } };
  });
  /* A new one, from a car on the player's way that they cannot see: ahead first unless the player is slow, for one behind is held in the same traffic the player has just got past, or behind. */
  if (company < swimMax(wave, narrow, own, cfg) && t >= next) {
    const sight = world.shapeSight ?? 200, pick = (lo, hi) => actors.filter((a) => { if (!usable(a) || !withMe(sec, sectionOfRoad(roadOf(world, a)))) return false; const r = relOf(world, pl, a); return r.turn < 60 && r.along >= lo && r.along <= hi; });
    const ahead = pick(sight + 5, sight + cfg.AHEAD), behind = pick(-cfg.BEHIND[1], -cfg.BEHIND[0]), list = vMe > posted * 0.9 ? (ahead.length ? ahead : behind) : behind.length ? behind : ahead;
    if (list.length) {
      const c = list[Math.floor(rest() * list.length)];
      actors = actors.map((a) => (a.id === c.id ? asSwimmer(world, a, vMe, (world.seed ?? 1) * 6151 + n * 101 + 9, cfg) : a));
      n += 1; next = t + between(rest, cfg.REST); changed = true;
    }
  }
  return { world: changed ? { ...world, actors } : world, st: { next, n } };
}
