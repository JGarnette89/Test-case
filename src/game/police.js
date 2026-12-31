/* =====================================================================
   THE POLICE (Jay, 29 December 2026: "police/speed traps, who would chase both the player and NPC cars. Seeing them take off from the rear view or ahead of you at a car speeding off would be an experience, and could even end up affecting
   traffic around the player. One thing I want is for traffic NOT to effectively move over for the police and instead the police car driver is also swimming through the traffic, but very intolerant of causing an accident (aside from the chased
   car which gets a PIT maneuver). This could be a modifier on an exit or along the main highway"). Endless only, where the run asks for it (endless.js newEndless `police`), at the traps the lap has (traps.js).

   THE TRAP. A marked car stands on a wide shoulder, its lights off, and its radar reads whoever is coming from RADAR.M m off. Over the line for READ s, the player or anybody else, is a lock; slowing down before that clears it. Then it
   does not wait to be passed: it sets off early enough to be up to most of their speed as they draw level, lights on, along the shoulder, and comes into the right lane at the first gap that makes nobody brake hard (gapSpeed, and
   sim/skirt.js `care`). Jay had driven the first build, where it was read at the car and started from a stand, and lost them all, about five times, "by just simply going really fast, no real feeling of pursuit" (30 December); a push to a speed it does
   not have was his fallback, "which will seem strange", and is not in it. The player is shown the radar (radarView), and a lock on somebody else is not. At some traps a car of the traffic ahead of the player has lost patience and may be
   the one that is caught (BAIT), so the player sees one happen.

   HOW IT DRIVES. As a reckless driver does (hothead.js asHot: it looks ahead for the better lane, takes two at once, takes the shoulder when stuck), with a sound driver's eyes and hands, never misjudging a gap; and it is CAREFUL
   (sim/lanechange.js careOk): it takes no gap that would have the car behind brake harder than CARE, never goes faster than it could stop from behind whoever is in its lane, however far ahead (seeSpeed), and it comes off its own speed gently, so nobody behind it is caught out. THE TRAFFIC MAKES WAY FOR IT
   [Jay, 30 December, in place of what he asked for the day before, quoted above, having lost every one: "they don't get around traffic well. Let's try making traffic actually move out of the polices way instead"; "I want weaving to still
   matter"]: whoever is ahead in the lane it is in goes over when they have heard it and there is room, as for the player's horn but without a panic or a dash (SIREN; sim/makeway.js), nobody comes into that
   lane, or the one it is making for, in front of it, and somebody level there lets it in. The lane beside is not cleared for it until it is in it, so the player who crosses lanes makes it find its own way over [M: with both cleared, none of 30
   chases was got away from].

   THE PIT. It makes for the lane beside the one it is after and holds its nose level with their rear wheel. Once it has been there HOLD s with nobody else near enough to be hurt (CLEAR), it leans in, and they spin. If they are not where they
   were when it gets across, it missed and has to line up again. So a car with traffic round it is not touched: the player's cover is the traffic, and an empty road is the dangerous one. The player spun out is the end of the run
   [Jay, 3 December: "Getting caught (the cruiser touches the back of your vehicle) ends the run"].

   GETTING AWAY. More than LOSE.M m clear for LOSE.S s, or on another road for as long, and it has lost them; and after GIVE_UP s it calls it off, as a pursuit in traffic is; the player who has woven that long has won it. The player who gets away is paid (BONUS), as for a race won (race.js).

   Pure: no React, no three, no canvas. Every number is in POLICE, [invented, for Jay] unless marked.
   ===================================================================== */
import { DT, carFor, poseOf } from "../sim/crossing.js";
import { limitAt, exitSAt, approachSAt } from "../sim/graph.js";
import { VEHICLES, lenOf, widthOf } from "../sim/traffic.js";
import { anyPlace } from "../sim/bare.js";
import { LANE } from "../map/format.js";
import { changing, lateralOf } from "../sim/lanechange.js";
import { skirtOffset } from "../sim/skirt.js";
import { bySiren } from "../sim/makeway.js";
import { rng } from "../core/rng.js";
import { asHot, relOf, usable, stuckOf, HOT } from "./hothead.js";
import { SWIM } from "./swim.js";
import { sectionOfRoad } from "./sections.js";
import { isSide, SIDE_BASE } from "./sideroads.js";
import { rightWay, endWay } from "./plow.js";
import { BAY } from "./traps.js";

const KMH = 3.6;
export const POLICE = Object.freeze({
  /* HOW FAST SETS IT OFF: km/h over the limit, by the limit: Ontario's own line for stunt driving, 40 over where the limit is under 80 and 50 over from there up [D: Highway Traffic Act, O. Reg. 455/07], read as they pass it */
  OVER: Object.freeze([Object.freeze([80, 40]), Object.freeze([Infinity, 50])]),
  /* Whether anybody is at a trap this time round; at most MOST police cars on the road at once. */
  THERE: 0.8, MOST: 2,
  /* THE TRAP: `off` m from the right lane's middle, on its shoulder; put there from this far past the player's sight, inside the traffic's window (endless.js WINDOW_AHEAD). */
  OFF: 4.0, WINDOW: 480,
  /* THE RADAR AND THE START [Jay, 30 December 2026: "They would see you speeding on the approach and be ready to go by the time you're passing"]. It reads everybody coming who is over the line from M m off; READ s of it, all but unbroken,
     locks (slowing down in time does not), the fastest where there are several, and one OVERTAKE m/s faster than the one it has takes their place until it sets off. It sets off so that by the time they draw level it is up to LEVEL of
     their speed, its lights on as it goes; WAIT s for them to come, at most. On the shoulder until RUN of their speed, where there is shoulder enough. */
  RADAR: Object.freeze({ M: 460, READ: 1.2, OVERTAKE: 5, LEVEL: 0.9, WAIT: 25, RUN: 0.6 }),
  /* THE CAR: its pull and its everyday braking, m/s^2, its sideways comfort (hothead.js LATERAL), its top; and never less than OVER_TOP of the player's car's, or a fast enough car would only have to hold its foot down. */
  ACCEL: 8, BRAKE: 5.5, LATERAL: 5, TOP: 250 / KMH, OVER_TOP: 1.12,
  SEE: Object.freeze({ M: 350, FROM: 35, EASE: 6, ROOM: 10, WIDE: 1.5, WIDER: 0.006, BETTER: 4 }),   // seeSpeed: from FROM m/s up; m off its lane's middle that somebody counts as in it, and m more for each m away
  /* THE SIREN [Jay, 30 December 2026, having lost them easily again: "they don't get around traffic well. Let's try making traffic actually move out of the polices way instead"]: everybody in the lane it is in, or making for, from M m ahead,
     but no more than PAST m beyond the one it is after, makes way (sim/makeway.js), asked again after AGAIN s; and nobody from BEHIND m back goes into that lane; one within GIVE m back in a lane it wants lets it in. */
  SIREN: Object.freeze({ M: 450, PAST: 60, BEHIND: 25, AGAIN: 7, GIVE: 28 }),
  PART: 450,   // m before a road's end that it makes for their side of it, whoever is in the way
  /* COMING IN OFF THE SHOULDER (gapSpeed): m clear in front and behind of a gap it takes, how much worse one behind it is than one ahead, m/s it goes up or back to one at most and m/s^2 it eases to it; from LOOK s of shoulder left on. */
  GAP_IN: Object.freeze({ FRONT: 9, BACK: 4, WORSE: 2, OVER: 1, MOST: 9, EASE: 3, LOOK: 4 }),
  /* THE DRIVER. `caution` is a gap taker's (sim/lanechange.js kappaOf): bold, but never under CARE. */
  RATINGS: Object.freeze({ observation: 1, confidence: 0.85, steering: 1, braking: 1, knowledge: 0.3, compliance: 0.1 }), CAUTION: 0.15, CARE: 2.5,
  /* SKIRT_S s held up and it takes the shoulder, where there is one. HEADWAY s behind whoever is ahead, HEEL s once it is close to the one it is after. */
  LOOK: 4, SETTLE: 0.3, EDGE: 8, HEADWAY: 0.7, HEEL: 0.3, HELD_S: 0.3, SKIRT_S: 0.8, GAP: 30, BACK_OFF: 3.5, PASS: 11, PASS_M: 40,
  /* m/s^2 it comes off its speed at; CATCH m/s faster than the one it is after, PULL m/s for each m it is off its place and no more than it can come off again before it is there, DROP m/s slower at most; beside them from NEAR m back. */
  EASE: 4.5, CATCH: 90 / KMH, PULL: 1.2, DROP: 9, NEAR: 90,
  /* THE PIT: its middle this far behind theirs, m, so its nose is beside their rear wheel, and no more than SLIP off that; HOLD s there, ROOM m of it free; LEAN s to get across; nobody else within BACK s behind them (CLEAR s, and the lane on either side, where they are one of the traffic) nor AHEAD m in front, and SLIDE s more of any closing speed, in their lane; and with anybody in the one they are pushed toward (WIDE m) only as hard as LIGHT; and after a miss REST s. And where the one it is after
     is not the player, never where the player could not stop or steer round the spin: SAFE_S s of the player's speed behind it, SAFE m at least. */
  SLOT: 3.4, ROOM: 8, SLIP: Object.freeze([-2.6, 0.9]), HOLD: 0.25, LEAN: 0.4, BACK: 0.6, CLEAR: 1.2, AHEAD: 9, SLIDE: 1.8, WIDE: 5.4, NARROW: 2, LIGHT: 0.25, ASIDE: 0.5, STOP: 0.89, REST: 1, SAFE_S: 2, SAFE: 45, FROM: 40 / KMH,
  /* PASSING A SCENE: within M m of it and WIDE m to its side, down to V m/s by FROM m before it, at EASE m/s^2. Where it lies across their way, seen from NEAR m, they stop SHORT m short of it at STOP m/s^2, and creep at CREEP m/s while they change lane round it. */
  PASSBY: Object.freeze({ M: 170, WIDE: 24, V: 11, FROM: 25, EASE: 2, NEAR: 70, STOP: 2.5, SHORT: 9, CREEP: 3 }),
  /* GETTING AWAY. Harder since Jay drove it (29 December: "Make them harder"): the fast hand of the checks was caught in 2 of 17 chases on seeds 401-420 and in 7 with these, the numbers of the chase, the PIT and the shoulder above among them [M]. */
  LOSE: Object.freeze({ M: 350, S: 6 }), GIVE_UP: 80, BONUS: 1500, LINKS: 5,
  /* ONE OF THE TRAFFIC IN A HURRY: at this share of the traps, a car from BAIT_AT[0] m ahead of the player to BAIT_AT[1] m short of the trap; the speed it wants, km/h over what sets the trap off, though held up by the traffic it is gone after at BAIT_TRIP km/h less. Chased, its NERVE goes: from AFTER s into the chase, over S s, down to TO of the limit, and it makes for the right lane, the shoulder beside it: which is where it can be caught. */
  BAIT: 0.7, BAIT_AT: Object.freeze([25, 130]), BAIT_OVER: 20, BAIT_TRIP: 20, BAIT_ACCEL: 5, NERVE: Object.freeze({ AFTER: 8, S: 16, TO: 1.02 }),
  /* THE WORDS on the screen, s. */
  SAY_S: 3,
});
/* ITS PAINT AND ITS BODY (cars.js BODY_IDS): an invented force's; the rest of its look is three/patrol.js's. */
export const POLICE_PAINT = "#e9ecef", POLICE_BODY = "sportsedan";

const HELD = Object.freeze({ ...HOT, STUCK_SHARE: 0.92 });   // it counts as held up sooner than a reckless driver does
/* km/h at which somebody passing on a road of `posted` km/h sets the trap off. */
export const tripAt = (posted, cfg = POLICE) => posted + cfg.OVER.find(([under]) => posted < under)[1];
const postedOf = (world, a) => (limitAt(world.course, a) ?? 27.8) * KMH;
const secOf = (road) => sectionOfRoad(road);

/* The run's own state. `units`: { [id]: { trap, state, t, ... } }; `gone`: how often each trap has been decided on; `show`: the words on the screen; `n`: { traps, chases, player, pits, lost, away }. */
export const newPolice = (traps) => ({ traps, units: {}, near: {}, bait: null, show: null, n: { traps: 0, onYou: 0, onThem: 0, pits: 0, lost: 0, crashed: 0 }, log: [] });

/* Where a trap is: the way into its road's right lane, { k, route, s, end }, `end` the last m along that path a car on the shoulder may reach; or null. */
export function spotOf(course, trap) {
  const run = trap.run ?? BAY.run;
  const w = rightWay(course, trap.road), s = w && exitSAt(course, w.k, w.route, trap.at);
  if (s != null && s > w.p.clearAt + 5 && s + run * 0.5 < w.p.length) return { k: w.k, route: w.route, s, end: Math.min(w.p.length - 5, s + run - BAY.taper) };
  const e = endWay(course, trap.road), s2 = e && approachSAt(course, e.k, e.route, trap.at);
  if (s2 == null || s2 < 5) return null;
  const p = course.at[e.k].layout.paths[e.route];
  return { k: e.k, route: e.route, s: s2, end: Math.min(p.stopAt - 15, s2 + run - BAY.taper) };
}
/* The police car at trap `i`, standing there. */
export function patrolAt(world, trap, i, cfg = POLICE) {
  const at = spotOf(world.course, trap); if (!at) return null;
  const a = asHot(world, { ...carFor(world, world.spawned ?? 0, at.k, at.route, null, "car"), s: at.s, v: 0, placed: world.t }, 0.1, { ...HOT, RATINGS: cfg.RATINGS, LOOK: cfg.LOOK, SETTLE: cfg.SETTLE, EDGE: cfg.EDGE });
  return { ...a, v0: 0.1, plan: [], want: null, weave: 0, colour: POLICE_PAINT, drives: POLICE_BODY, caution: cfg.CAUTION, headway: cfg.HEADWAY, brake: cfg.BRAKE, careful: cfg.CARE, dual: 8, dims: { ...VEHICLES.car, accel: cfg.ACCEL, brake: cfg.BRAKE, lateral: cfg.LATERAL }, hot: { ...a.hot, v: 0.1, base: 0.1, reads: 1, lunge: false },
    skirt: { side: 1, off: cfg.OFF, s0: at.s - 90, s1: at.s - 40, end: at.end, s2: null, s3: null, hold: true, in: 40, care: cfg.CARE }, police: { trap: i, on: false } };
}
/* One of the traffic, looking as it did, in a hurry from here on. */
export function inHurry(world, a, v, cfg = POLICE) {
  const h = asHot(world, a, v, { ...HOT, RATINGS: SWIM.RATINGS, LOOK: SWIM.LOOK, EDGE: SWIM.EDGE });
  return { ...h, colour: a.colour, plan: [], want: null, dims: { ...VEHICLES.car, accel: cfg.BAIT_ACCEL, lateral: HOT.LATERAL }, hot: { ...h.hot, v, base: v, reads: 1, lunge: false }, flees: true };
}

/* Nobody near enough to `T` to be hurt when it spins: not the police car `a`, everybody else, wrecks and all. It goes on up its own lane and away from the police car (`dir`: 1 when that is to the right), slowing hard: so in those two
   lanes nobody within the room a driver needs to see it and stop, and nobody close in front whom it could still catch; the police car itself is in the lane on the other side. `wide`: how far to that side is looked at; with
   NARROW, their own lane only, which is enough for a push so light that they turn round where they are. */
export function clearRound(world, a, T, dir, cfg = POLICE, wide = cfg.WIDE) {
  const other = !T.player, least = other ? -1.9 - LANE : -1.9, most = other ? cfg.WIDE : wide, back = other ? cfg.CLEAR : cfg.BACK;   // one of the traffic is left standing in the road for whoever comes next, so nobody may be coming: in its lane or either beside
  for (const o of world.actors) {
    if (o.id === a.id || o.id === T.id || o.shadow || o.shadowOf) continue;
    const r = relOf(world, T, o);
    if (o.player) { if (r.along > -Math.max(cfg.SAFE, cfg.SAFE_S * (o.v ?? 0)) && r.along < 25 && Math.abs(r.across) < 9) return false; continue; }
    const y = r.across * dir, w = (widthOf(o) - 1.8) / 2, l = (lenOf(o) - 4.5) / 2, ov = o.crash ? 0 : o.v ?? 0;
    if (y < least - w || y > most + w) continue;
    if (r.along > -Math.max(8, back * ov) - l && r.along < cfg.AHEAD + cfg.SLIDE * Math.max(0, (T.v ?? 0) - ov) + l) return false;
  }
  return true;
}
/* NOBODY AHEAD IN ITS LANE THAT IT COULD NOT STOP BEHIND: the most it does with them there, at SEE.EASE m/s^2 and ROOM m to spare, out to SEE.M m. The sim's drivers read the car in front only as far as the next junction piece of the
   road, about 100 m, which is far enough for everybody else; at 250 km/h it is not, and three police cars in 70 chases ran into somebody just past a seam [M, seeds 901-938, traffic thinned to 0.4]. On a bend the lane goes off to the
   side: by half of what they are turned, over the way to them. For its own lane, 0, and the ones to its left and right, -1 and 1. */
export function seeSpeed(world, a, T, cfg = POLICE) {
  const S = cfg.SEE, P = poseOf(world, a), v = a.v ?? 0, most = { [-1]: Infinity, 0: Infinity, 1: Infinity }; if (v < S.FROM) return most;
  const shift = (o) => (changing(o.lc, world.t) ? lateralOf(o.lc, world.t) : 0), own = shift(a);   // one changing lane counts in both: a police car at 238 km/h met a truck coming over at 100 [M, seed 966]
  for (const o of world.actors) {
    if (o.id === a.id || o.id === T?.id || o.shadow || o.shadowOf || (!o.crash && (o.v ?? 0) > v)) continue;
    const r = relOf(world, a, o); if (r.along < -5 || r.along > S.M || r.turn > 50) continue;
    const t = ((((poseOf(world, o).rot - P.rot) % 360) + 540) % 360 - 180) * (Math.PI / 360), y = r.across + (a.nudge?.y ?? 0) + own - r.along * Math.tan(o.crash ? 0 : t), to = y - shift(o), u = o.crash ? 0 : o.v ?? 0;
    for (const l of [-1, 0, 1]) if ((l || r.along > 5) && Math.min(Math.abs(y - l * LANE), Math.abs(to - l * LANE)) < S.WIDE + S.WIDER * Math.abs(r.along)) most[l] = Math.min(most[l], Math.sqrt(u * u + 2 * S.EASE * Math.max(0, r.along - S.ROOM - (lenOf(a) + lenOf(o)) / 2)));
  }
  return most;
}
/* NEVER PAST ANYBODY MUCH FASTER THAN THEY GO: the most it does with somebody close ahead in the lane beside, who may come across without looking (nobody who has heard the siren does, so they are passed at any speed): PASS m/s more than they, from PASS_M m back. */
export function pastSpeed(world, a, T, cfg = POLICE) {
  let most = Infinity;
  for (const o of world.actors) {
    if (o.id === a.id || o.id === T?.id || o.shadow || o.shadowOf || o.sirenOn || (o.v ?? 0) + cfg.PASS > most || (o.v ?? 0) + cfg.PASS > (a.v ?? 0) + 6) continue;
    const r = relOf(world, a, o); if (r.along > 0 && r.along < cfg.PASS_M && r.turn < 60 && Math.abs(r.across) < 1.5 * LANE) most = Math.max(8, o.v ?? 0) + cfg.PASS;
  }
  return most;
}
/* HELD UP with somebody level in the lane it would go to: the speed at which it drops in behind them, the quickest such side; Infinity where there is none. Nobody makes room for it, so it has to make its own. */
export function dropIn(world, a, at, cfg = POLICE) {
  const side = { [-2]: [], [-1]: [], 1: [], 2: [] }; let lead = null;
  for (const o of world.actors) {
    if (o.id === a.id || o.shadow || o.shadowOf) continue;
    const r = relOf(world, a, o); if (r.turn > 60 || r.along < -60 || r.along > 110) continue;
    const l = Math.round(r.across / LANE);
    if (l === 0 && r.along > 0 && (!lead || r.along < lead.along)) lead = { along: r.along, v: o.v ?? 0 };
    else if (l && Math.abs(l) < 3) side[l].push({ along: r.along, v: o.crash ? 0 : o.v ?? 0 });
  }
  if (!lead) return Infinity;
  let best = null;
  for (const d of [-1, 1]) {
    if (at.pos + d < 0 || at.pos + d >= at.across) continue;
    const beside = side[d].filter((c) => c.along > -9 && c.along < 20).sort((p, q) => p.along - q.along)[0]; if (!beside) continue;
    const on = at.pos + 2 * d >= 0 && at.pos + 2 * d < at.across && !side[2 * d].some((c) => c.along > -9 && c.along < 80);   // the lane beyond open: worth getting to, whatever this one does
    if (!on && beside.v < lead.v + 1) continue;
    const next = side[d].filter((c) => c.along < beside.along - 1).sort((p, q) => q.along - p.along)[0];
    if (next && beside.along - next.along < cfg.GAP) continue;
    if (!best || beside.v + (on ? 8 : 0) > best.w) best = { ...beside, w: beside.v + (on ? 8 : 0) };
  }
  return best ? Math.max(8, best.v - (best.along < 14 ? cfg.BACK_OFF : 0)) : Infinity;
}
/* THE LANE TO MAKE FOR beside `T`, of `on`'s place: the one with nobody in the way of its slot there (level with their tail) nor on the way up to it, the nearer of two, sooner the one from which they are sent onto the shoulder; with
   both taken, the one they are in, close behind them, until one opens. Null where there is somebody slower in the way in every one: round them first, as anywhere else. `x`, `y`: how far they are ahead and to the right of it. */
export function besideLane(world, a, T, at, on, x, y, cfg = POLICE) {
  const mine = Math.round(y / LANE), block = { 0: false, 1: false, [-1]: false }, vT = T.v ?? 0;
  for (const o of world.actors) {
    if (o.id === a.id || o.id === T.id || o.shadow || o.shadowOf) continue;
    const r = relOf(world, a, o); if (r.along < -2 || r.along > x + cfg.ROOM || r.turn > 60) continue;
    const l = Math.round((r.across - y) / LANE); if (l < -1 || l > 1) continue;
    const from = r.along - (x - cfg.SLOT), level = from > -7 && from < cfg.ROOM;
    if (l !== 0 && level) block[l] = true;
    else if (r.along > 2 && r.along < x && (o.v ?? 0) < vT + 2) block[l] = true;
  }
  let best = null;
  for (const l of [-1, 1]) {
    const p = on.pos + l; if (p < 0 || p >= on.across || block[l]) continue;
    const s = Math.abs(l + mine) - ((l > 0 ? on.pos : on.across - 1 - on.pos) === 0 ? 1.5 : 0);   // `mine` lanes to the right of it they are, so it is -mine from them
    if (!best || s < best.s) best = { p, s };
  }
  return best ? best.p : block[0] ? null : on.pos;
}

/* THE GAP IT GOES IN AT, off the shoulder: the speed that brings it level with the nearest one it fits in the lane beside, one ahead sooner than one behind, or Infinity where that lane is open. A police car that only put its foot
   down ran out of shoulder beside a line of cars in five starts of eleven and stood there while the player drove off [M, seeds 921-928]. */
export function gapSpeed(world, a, cfg = POLICE) {
  const line = []; let v = 0;
  for (const o of world.actors) {
    if (o.id === a.id || o.shadow || o.shadowOf) continue;
    const r = relOf(world, a, o); if (r.turn > 60 || Math.abs(r.along) > 130 || Math.abs(r.across + cfg.OFF) > 1.9) continue;
    line.push({ y: r.along, v: o.crash ? 0 : o.v ?? 0, half: lenOf(o) / 2 });
  }
  if (!line.length) return Infinity;
  line.sort((p, q) => p.y - q.y); for (const c of line) v += c.v / line.length;
  const G = cfg.GAP_IN, half = lenOf(a) / 2; let best = null;
  for (let i = 0; i <= line.length; i++) {   // the gap behind line[i], in front of line[i - 1]
    const lo = i ? line[i - 1].y + line[i - 1].half + half + G.BACK : -Infinity, hi = i < line.length ? line[i].y - line[i].half - half - G.FRONT : Infinity; if (hi < lo) continue;
    const y = lo > 0 ? lo + 1 : hi < 0 ? hi - 1 : 0, u = i < line.length ? line[i].v : line[i - 1].v, cost = y >= 0 ? y : -y * G.WORSE;
    if (!best || cost < best.cost) best = { y, u, cost, open: i === line.length };
  }
  return !best ? v : best.y === 0 ? (best.open ? Infinity : best.u + G.OVER) : Math.max(5, best.u + Math.sign(best.y) * Math.min(G.MOST, Math.sqrt(2 * G.EASE * Math.abs(best.y))));
}

/* ONE TICK, after the sim's and everybody else's: `st` as above, `sec` the section the player is in, `fastest` their car's top speed, m/s. Returns { world, st, result }: `result` "pit" on the tick the player is spun
   out ({ dir }), "away" on the one they are free of it, else null. */
export function policeTick(st, world, { sec, fastest = 0 }, cfg = POLICE) {
  const pl = world.actors.find((a) => a.player), t = world.t;
  if (!pl) return { world, st, result: null };
  let { units, near, bait, show, n, log } = st, actors = world.actors, result = null, spawned = world.spawned ?? 0;
  const set = (id, over) => { actors = actors.map((a) => (a.id === id ? { ...a, ...over } : a)); }, get = (id) => actors.find((a) => a.id === id), count = (k) => { n = { ...n, [k]: n[k] + 1 }; };
  const unit = (id, over) => { units = { ...units, [id]: { ...units[id], ...over } }; };
  if (show && t - show.t > cfg.SAY_S) show = null;
  const top = Math.max(cfg.TOP, cfg.OVER_TOP * fastest);
  const sight = (world.shapeSight ?? 200) + 5, here = anyPlace(world, pl);

  /* 1. SOMEBODY AT THE NEXT TRAP: put there out of the player's sight, once each time it comes near */
  st.traps.forEach((trap, i) => {
    if (trap.side != null ? sec !== SIDE_BASE + trap.side : isSide(sec)) { if (near[i]) near = { ...near, [i]: false }; return; }
    const at = spotOf(world.course, trap); if (!at) return;
    const p = poseOf(world, { kind: "car", ...at, v: 0, n: 0 }), P = poseOf(world, pl), h = (P.rot * Math.PI) / 180, dx = p.x - P.x, dy = p.y - P.y, d = Math.hypot(dx, dy), ahead = dx * Math.cos(h) + dy * Math.sin(h) > 0;
    if (d > cfg.WINDOW + 150 || !ahead) { if (near[i]) near = { ...near, [i]: false }; return; }
    if (near[i] || d > cfg.WINDOW || d < sight) return;
    near = { ...near, [i]: true };
    const r = rng((world.seed ?? 1) * 5077 + i * 613 + n.traps * 31 + 7);
    if (Object.keys(units).length >= cfg.MOST || r() > cfg.THERE) return;
    const a = patrolAt({ ...world, spawned }, trap, i, cfg); if (!a) return;
    spawned++; actors = [...actors, a]; count("traps");
    units = { ...units, [a.id]: { trap: i, state: "wait", t, read: {}, lead: r() < cfg.BAIT, trip: tripAt(postedOf(world, a), cfg) } };
    /* the one in a hurry: between the player and the trap, whoever has the most road in front of it, and it only has to put its foot down, so it may well be in sight */
    if (units[a.id].lead && !bait) {
      const room = (c) => actors.reduce((y, o) => { if (o.id === c.id || o.shadow) return y; const q = relOf(world, c, o); return q.turn < 60 && Math.abs(q.across) < 2.2 && q.along > 0 ? Math.min(y, q.along) : y; }, 200);
      const list = actors.filter((c) => usable(c) && anyPlace(world, c)?.road === anyPlace(world, a)?.road || usable(c) && here && anyPlace(world, c)?.road === here.road).map((c) => ({ c, r: relOf(world, pl, c) })).filter(({ r: q }) => q.turn < 60 && q.along > cfg.BAIT_AT[0] && q.along < d - cfg.BAIT_AT[1]).map((q) => ({ ...q, y: room(q.c) })).sort((p1, q) => q.y - p1.y);
      if (list.length) { const c = list[0].c, v = (units[a.id].trip + cfg.BAIT_OVER) / KMH; actors = actors.map((x) => (x.id === c.id ? inHurry(world, x, v, cfg) : x)); bait = { id: c.id, for: a.id }; }
    }
  });

  /* 2. EVERY POLICE CAR ON THE ROAD */
  for (const [id, u0] of Object.entries(units)) {
    let a = get(id); const mine = u0.after === pl.id;
    if (!a) { const { [id]: _, ...rest } = units; units = rest; if (mine && u0.state === "chase") { result = { kind: "away", why: "gone" }; count("lost"); show = { kind: "away", t }; } continue; }   // left behind by the traffic's window (sim/shaping.js)
    if (a.crash) { if (u0.state !== "over") { unit(id, { state: "over" }); count("crashed"); set(id, { police: { ...a.police, on: true } }); if (mine && u0.state === "chase") { result = { kind: "away", why: "crash" }; show = { kind: "away", t }; } } continue; }
    if (a.hornAt != null) set(id, { hornAt: null });   // it does not make way for a horn

    if (u0.state === "wait" || u0.state === "seen") {
      set(id, { v: 0, brakeLamp: false, blinker: null });
      /* who is coming, how fast, and for how long it has been reading them */
      const R = cfg.RADAR, side = isSide(secOf(anyPlace(world, a)?.road)), read = {}; let lock = null, from = null;
      for (const o of actors) {
        if (o.id === id || o.crash || o.shadow || o.police || o.shadowOf || (o.v ?? 0) < 10) continue;
        const over = o.v * KMH >= u0.trip - (bait?.id === o.id ? cfg.BAIT_TRIP : 0), held = u0.read?.[o.id] ?? 0, had = u0.after === o.id; if (!over && !held && !had) continue;
        const q = relOf(world, a, o); if (q.along > 12 && !had || q.along < -R.M || q.turn > 60 || isSide(secOf(anyPlace(world, o)?.road)) !== side) continue;
        read[o.id] = Math.min(R.READ, Math.max(0, held + (over ? DT : -2 * DT)));
        if (had) from = { o, d: -q.along };
        if (read[o.id] >= R.READ - DT / 2 && (!lock || o.v > lock.o.v)) lock = { o, d: -q.along };
      }
      const T = from && !(lock && lock.o.v > from.o.v + R.OVERTAKE) ? from : lock ?? from;
      if (!T || (u0.state === "seen" && t - u0.t > R.WAIT)) { unit(id, { state: "wait", after: null, read: T ? {} : read }); continue; }
      if (u0.after !== T.o.id) unit(id, { state: "seen", t, after: T.o.id });
      unit(id, { read });
      const vT = T.o.v ?? 0, k = R.LEVEL; if (T.d > (vT * vT * (k - (k * k) / 2)) / (0.85 * cfg.ACCEL)) continue;
      count(T.o.id === pl.id ? "onYou" : "onThem"); log = [...log, { t, what: "go", after: T.o.id }];
      const flow = Math.max(0.8 * Math.min(110 / KMH, postedOf(world, a) / KMH), R.RUN * vT), v = Math.min(top, vT + cfg.CATCH);
      set(id, { dual: undefined, v0: v, follows: true, skirt: { ...a.skirt, hold: false, minV: flow }, hot: { ...a.hot, v, base: v }, police: { ...a.police, on: true, after: T.o.id } });
      unit(id, { state: "chase", t, best: Infinity, off: 0, hold: 0, rest: 0 });
      continue;
    }
    if (u0.state === "over" || u0.state === "scene") {   // back from the push into its own lane, and a little to its far side while it stops beside the one it spun
      const y = a.nudge?.y ?? 0, to = u0.state === "scene" && (a.v ?? 0) > 1 ? -(u0.dir ?? 0) * cfg.ASIDE : u0.state === "scene" ? y : 0, by = Math.max(-2.5 * DT, Math.min(2.5 * DT, to - y));
      if (y || to) set(id, { nudge: { y: y + by, vy: by / DT } });
      if (u0.state === "scene") set(id, { v0: Math.max(0.1, cfg.STOP * (a.v ?? 0)) });   // it comes to rest at about 4.5 m/s^2, so whoever is behind has the time to as well
      continue;
    }

    /* THE CHASE */
    const T = get(u0.after), stop = (why) => { unit(id, { state: "over", why }); log = [...log, { t, what: why, after: u0.after }];
      const v = postedOf(world, a) / KMH; set(id, { v0: v, headway: 1.4, follows: false, plan: [], careful: cfg.CARE, hot: { ...a.hot, v, base: v, lane: null, wide: false, skirt: false }, police: { ...a.police, on: false } }); };
    if (!T) { stop("lost"); continue; }
    if (T.crash) {   // spun out, by the police or by themselves: it stops there
      unit(id, { state: "scene", t, dir: u0.spun }); log = [...log, { t, what: "scene", after: u0.after }]; if (bait?.id === T.id) bait = null;
      set(id, { dual: 5, scene: true, v0: Math.max(0.1, cfg.STOP * (a.v ?? 0)), hot: { ...a.hot, v: 0.1, base: 0.1, lane: null, skirt: false } }); continue;
    }
    const at = anyPlace(world, a), on = anyPlace(world, T), same = !!at && !!on && at.road === on.road, r = relOf(world, a, T), lean = a.nudge?.y ?? 0, across = r.across + lean, vT = T.v ?? 0, far = Math.hypot(r.along, r.across);
    /* lost them? */
    const off = r.along > cfg.LOSE.M || r.along < -cfg.LOSE.M || (!same && isSide(secOf(at?.road)) !== isSide(secOf(on?.road)) && far > 60) ? u0.off + DT : 0;
    if (off > cfg.LOSE.S || t - u0.t > cfg.GIVE_UP) { stop(off > cfg.LOSE.S ? "lost" : "called off"); if (mine) { result = { kind: "away", why: "lost" }; count("lost"); show = { kind: "away", t }; } if (bait?.id === T.id) bait = null; continue; }
    let u = { off, best: Math.min(u0.best, far), rest: Math.max(0, u0.rest - DT), hold: u0.hold, pit: u0.pit ?? null }, nudge = a.nudge ?? null;

    /* where it wants to be: behind until NEAR, then the lane beside, its nose at their rear wheel */
    const close = same && r.along < cfg.NEAR && r.along > -20 && r.turn < 60 && !a.skirt;
    const slotOff = r.along - cfg.SLOT, beside = Math.abs(Math.abs(across) - LANE) < 1.1;
    let lane = null;
    if (close) {
      lane = besideLane({ ...world, actors }, a, T, at, on, r.along, across, cfg);
      if (u.pit) lane = at.pos;
    }
    const aT = close ? 0.85 * (u0.aT ?? 0) + (0.15 * (vT - (u0.vT ?? vT))) / DT : 0;   // whether they are speeding up or slowing, smoothed: it goes with them, not after them
    u.vT = vT; u.aT = aT;
    const gap = close ? slotOff : Math.max(slotOff, 0), want = Math.min(top, Math.max(close ? 0 : postedOf(world, a) / KMH, vT + Math.max(-cfg.DROP, Math.min(cfg.CATCH, gap * cfg.PULL, gap > 0 ? Math.sqrt(2 * cfg.EASE * 0.7 * gap) : 0)) + aT));
    let v = Math.max(want, (a.hot.base ?? want) > (a.v ?? 0) ? Math.min(a.hot.base, Math.max(want, (a.v ?? 0) - cfg.EASE * DT)) : a.hot.base - cfg.EASE * DT);

    /* THE PIT */
    if (u.pit) {
      const f = Math.min(1, (t - u.pit.t) / cfg.LEAN), s = f * f * (3 - 2 * f), y = u.pit.dir * u.pit.need * s, held = slotOff > cfg.SLIP[0] - 0.8 && slotOff < cfg.SLIP[1] + 0.8 && Math.abs(Math.abs(across) - u.pit.across) < 0.9 && Math.sign(across) === u.pit.dir && same;
      nudge = { y, vy: (y - lean) / DT };
      if (!held) { u.pit = null; u.rest = cfg.REST; u.hold = 0; }
      else if (f >= 0.85) {
        count("pits"); log = [...log, { t, what: "pit", after: u0.after }];
        const dir = u.pit.dir, push = clearRound({ ...world, actors }, a, T, dir, cfg) ? 1 : cfg.LIGHT;   // somebody in the lane they would be sent into: lightly, so they stay out of it
        if (mine) { result = { kind: "pit", dir: dir * push, by: id }; }
        else { const p = poseOf(world, T); actors = actors.map((x) => (x.id === T.id ? { ...x, v: 0, a: 0, crash: { t, with: "road", at: { x: p.x, y: p.y }, speed: vT, spun: dir * push, nose: -dir, by: "police", shover: id } } : x)); if (bait?.id === T.id) bait = null; }
        u.pit = null; u.rest = 99; u.spun = dir;
      }
    } else {
      if (nudge) { const y = Math.sign(nudge.y) * Math.max(0, Math.abs(nudge.y) - 3 * DT); nudge = Math.abs(y) < 0.01 ? null : { y, vy: (y - nudge.y) / DT }; }
      const ready = close && beside && !nudge && slotOff > cfg.SLIP[0] && slotOff < cfg.SLIP[1] && !a.lc && (T.player || !T.lc) && !T.skirt && u.rest <= 0 && vT > cfg.FROM && clearRound({ ...world, actors }, a, T, Math.sign(across), cfg, cfg.NARROW);
      u.hold = ready ? u.hold + DT : Math.max(0, u.hold - 2 * DT);
      if (u.hold >= cfg.HOLD) u.pit = { t, dir: Math.sign(across), across: Math.abs(across), need: Math.max(0.1, Math.abs(across) - (widthOf(a) + widthOf(T)) / 2 - 0.42) };   // short of touching by what its nose gains by being turned in: the sim's own contact would wreck them both
    }
    v = Math.min(v, Math.max(pastSpeed({ ...world, actors }, a, T, cfg), (a.v ?? 0) - cfg.EASE * DT));
    if (a.skirt && a.skirt.s2 == null && a.skirt.minV && ((a.v ?? 0) >= a.skirt.minV || a.skirt.end - a.s < 50 + ((a.v ?? 0) ** 2) / 9 + cfg.GAP_IN.LOOK * (a.v ?? 0))) v = Math.min(v, Math.max(gapSpeed({ ...world, actors }, a, cfg), (a.v ?? 0) - cfg.EASE * DT));
    const stuck = close && lane != null ? 0 : stuckOf(a, v, HELD);
    if (stuck > cfg.HELD_S && at) v = Math.min(v, dropIn({ ...world, actors }, a, at, cfg));
    unit(id, u);
    const see = seeSpeed({ ...world, actors }, a, T, cfg);
    if (!close && at && !a.skirt && see[0] < Math.max(v, want)) {   // held up by somebody still far off: over to the better lane beside now, while there is time to
      let best = null; for (const l of [-1, 1]) if (at.pos + l >= 0 && at.pos + l < at.across && see[l] > see[0] + cfg.SEE.BETTER && (!best || see[l] > see[best])) best = l;
      if (best) lane = at.pos + best;
    }
    /* and the side of the road they are on: more than a lane off, toward it when that lane is no worse, and whatever it is like where the lanes part before long. One that wove up the far side was carried off by the exit lane while they drove on [M, seed 921] */
    u.pos = same ? on.pos : isSide(secOf(on?.road)) && !isSide(secOf(at?.road)) ? 99 : u0.pos ?? null;
    if (!close && at && !a.skirt && !a.lc && u.pos != null && Math.abs(u.pos - at.pos) >= 2) {
      const l = Math.sign(u.pos - at.pos), p = at.pos + l;
      if (p >= 0 && p < at.across && (lane == null || lane === at.pos) && (see[l] >= Math.min(see[0], Math.max(v, want)) - cfg.SEE.BETTER || at.end - at.u < cfg.PART)) lane = p;
    }
    const v0 = close && lane != null && v > (a.v ?? 0) ? Math.min(top, v + 3 * (v - (a.v ?? 0))) : v;   // foot down for a small difference too: a driver easing up to the speed they want would never stay beside them
    set(id, { v0: Math.min(v0, see[0]), headway: close ? cfg.HEEL : cfg.HEADWAY, nudge: nudge ?? undefined, hot: { ...a.hot, v: Math.max(v0, want), base: Math.max(v, want), lane, stuck, skirt: stuck >= cfg.SKIRT_S }, police: { ...a.police, on: true, close, hold: Math.min(1, u.hold / cfg.HOLD), pit: !!u.pit, side: beside && close && r.along < 12 ? Math.sign(across) : 0 } });
  }

  /* 2a. MAKING WAY for each one that is after somebody. */
  const S = cfg.SIREN, asked = new Map();
  for (const [id, u] of Object.entries(units)) {
    const a = u.state === "chase" ? get(id) : null, T = a && get(u.after); if (!T || a.crash) continue;
    const at = anyPlace(world, a), P = poseOf(world, a), lc = changing(a.lc, t) ? lateralOf(a.lc, t) : 0, own = (a.nudge?.y ?? 0) + lc + (a.skirt ? skirtOffset(a.skirt, a.s) : 0), to = a.hot.lane != null && at ? Math.max(-1, Math.min(1, a.hot.lane - at.pos)) : 0;
    let give = null;
    const far = Math.min(S.M, Math.max(S.PAST, relOf(world, a, T).along + S.PAST));
    for (const o of actors) {
      if (o.id === id || o.player || o.police || o.crash || o.shadow || o.shadowOf || o.id === T.id || o.n == null) continue;
      const r = relOf(world, a, o); if (r.along > far || r.along < -S.BEHIND || r.turn > 50) continue;
      const bend = ((((poseOf(world, o).rot - P.rot) % 360) + 540) % 360 - 180) * (Math.PI / 360), p = at && !changing(o.lc, t) ? anyPlace(world, o) : null,
        l = p && p.road === at.road ? p.pos - at.pos : Math.round((r.across + own - r.along * Math.tan(bend) - (changing(o.lc, t) ? lateralOf(o.lc, t) : 0)) / LANE);   // lanes to the right of its own: by the road's own lanes, or on the next road by the bend between them
      if (to && l === to && !changing(a.lc, t) && r.along > -S.GIVE && r.along < 3 && (!give || r.along > give.y)) give = { id: o.id, y: r.along };
      const lanes = to ? [0, to] : [0], inIt = r.along > (a.skirt ? -15 : 5) && l === 0, on = lanes.includes(l + 1) ? 1 : lanes.includes(l - 1) ? -1 : 0, was = asked.get(o.id);
      asked.set(o.id, { ask: inIt || !!was?.ask, on: on || was?.on || 0 });
    }
    if (give || a.nose) set(id, { nose: give ? { at: t, dir: to, give: give.id, after: null } : null });   // it wants to come over: whoever is level with it or just behind there eases off and lets it in (sim/makeway.js giveWay)
  }
  if (asked.size || actors.some((o) => o.sirenOn)) actors = actors.map((o) => {
    const q = asked.get(o.id); if (!q && !o.sirenOn) return o;
    const ask = q?.ask && !(bySiren(o) && t - o.hornAt < S.AGAIN) && !changing(o.lc, t), on = q ? q.on : 0;
    return ask || on !== (o.sirenOn ?? 0) ? { ...o, sirenOn: on, ...(ask ? { hornAt: t, siren: t, hornV: 0 } : {}) } : o;
  });

  /* 2b. PASSING THE SCENE: drivers coming up on a police car's lights and a spun car ease off well before it, down to PASSBY.V, and pick up again past it. Not making way for the police: slowing to look, as anybody does, and it is
     what keeps the next car out of the wreck. Without it one in three spun cars was run into by somebody [M, seeds 501-618]. */
  const scenes = Object.values(units).filter((u) => u.state === "scene").map((u) => get(u.after)).filter((T) => T?.crash).map((T) => poseOf(world, T));
  if (scenes.length || actors.some((a) => a.passby != null)) actors = actors.map((o) => {
    if (o.player || o.police || o.crash || o.shadow || o.v0 == null || (!scenes.length && o.passby == null)) return o;
    const full = o.passby != null && o.v0 === o.eased ? o.passby : o.v0; let cap = Infinity;   // `full`: the speed they want otherwise, whoever else has set it since
    if (scenes.length) {
      const P = poseOf(world, o), h = (P.rot * Math.PI) / 180;
      for (const q of scenes) {
        const dx = q.x - P.x, dy = q.y - P.y, d = dx * Math.cos(h) + dy * Math.sin(h), y = Math.abs(dy * Math.cos(h) - dx * Math.sin(h)), B = cfg.PASSBY;
        if (d < -5 || d > B.M || y > B.WIDE) continue;
        cap = Math.min(cap, Math.sqrt(B.V ** 2 + 2 * B.EASE * Math.max(0, d - B.FROM)));
        /* and stop short of it where it lies across their own way: it has slid out of the lane it was in, which is the one the sim's drivers follow it in */
        const e = ((q.rot - P.rot) * Math.PI) / 180, L = (q.length ?? 4.5) / 2, W = (q.width ?? 1.8) / 2, half = L * Math.abs(Math.sin(e)) + W * Math.abs(Math.cos(e)), deep = L * Math.abs(Math.cos(e)) + W * Math.abs(Math.sin(e));
        if (d > 0 && d < B.NEAR && y < half + widthOf(o) / 2 + 0.3) cap = Math.min(cap, Math.max(o.lc ? B.CREEP : 0.1, Math.sqrt(2 * B.STOP * Math.max(0, d - deep - lenOf(o) / 2 - B.SHORT))));
      }
    }
    if (cap < full) return { ...o, v0: cap, passby: full, eased: cap };
    if (o.passby == null) return o;
    const { passby: _p, eased: _e, ...rest } = o; return { ...rest, v0: full };
  });

  /* 3. THE ONE IN A HURRY: keeps going until it is caught, or out of anybody's way */
  if (bait) {
    const b = get(bait.id), u = units[bait.for];
    if (!b || b.crash || !u || (u.after && u.after !== bait.id && u.state !== "wait") || u.state === "over") { if (b && !b.crash) { const v = postedOf(world, b) / KMH; set(b.id, { v0: v, hot: { ...b.hot, v, base: v, wide: false, skirt: false } }); } bait = null; }
    else { const n = u.state === "chase" ? Math.max(0, Math.min(1, (t - u.t - cfg.NERVE.AFTER) / cfg.NERVE.S)) : 0, top = b.hot.top ?? b.hot.base, v = top + n * (Math.min(top, (cfg.NERVE.TO * postedOf(world, b)) / KMH) - top), stuck = stuckOf(b, v); set(b.id, { v0: v, hot: { ...b.hot, v, base: v, top, lane: n >= 1 ? (anyPlace(world, b)?.across ?? 0) - 1 || null : null, stuck, skirt: stuck >= HOT.STUCK_S } }); }
  }
  return { world: actors === world.actors ? world : { ...world, actors, spawned }, st: { ...st, units, near, bait, show, n, log }, result };
}

/* THE RADAR, as the player is told of it: { v, trip: km/h, read: how much of a lock it has on them, 0 to 1, locked, d: m off }; null where none can read them, or the one that can has somebody else. */
export function radarView(st, world, cfg = POLICE) {
  const pl = world.actors.find((a) => a.player); if (!st || !pl) return null;
  let best = null;
  for (const [id, u] of Object.entries(st.units)) {
    if (u.state !== "wait" && !(u.state === "seen" && u.after === pl.id)) continue;
    const a = world.actors.find((x) => x.id === id); if (!a) continue;
    const r = relOf(world, pl, a); if (r.along < 0 || r.along > cfg.RADAR.M || r.turn > 60 || isSide(secOf(anyPlace(world, a)?.road)) !== isSide(secOf(anyPlace(world, pl)?.road))) continue;
    if (!best || r.along < best.d) best = { v: (pl.v ?? 0) * KMH, trip: u.trip, read: Math.min(1, (u.read?.[pl.id] ?? 0) / cfg.RADAR.READ), locked: u.state === "seen", d: r.along };
  }
  return best;
}
/* ...AND OF WHOM IT IS AFTER, where that is them, as the radar told them already: { d: m behind, or ahead where it is `ahead` and still pulling out, side: -1, 0 or 1 where it is beside them, hold: how near it is to spinning them, 0 to 1 };
   null where none is. A police car after somebody else says nothing: whom that is is theirs to wonder. And `show`, for SAY_S s: that they are free of it. */
export function policeView(st, world) {
  const pl = world.actors.find((a) => a.player); if (!st || !pl) return null;
  let best = null;
  for (const [id, u] of Object.entries(st.units)) {
    if (u.state !== "chase" || u.after !== pl.id) continue;
    const a = world.actors.find((x) => x.id === id); if (!a) continue;
    const r = relOf(world, pl, a), d = -r.along;
    if (!best || Math.abs(d) < best.d) best = { id, d: Math.abs(d), ahead: d < -6, side: a.police.side ? Math.sign(r.across) : 0, hold: a.police.pit ? 1 : a.police.hold ?? 0, losing: u.off > 0 };
  }
  return best;
}
/* The police cars with their lights on, for the sound and whoever draws them: [{ id, d: m off, along }], nearest first. */
export function sirens(world) {
  const pl = world.actors.find((a) => a.player); if (!pl) return [];
  return world.actors.filter((a) => a.police?.on && !a.scene).map((a) => { const r = relOf(world, pl, a); return { id: a.id, along: r.along, d: Math.hypot(r.along, r.across), v: a.v ?? 0 }; }).sort((p, q) => p.d - q.d);
}
