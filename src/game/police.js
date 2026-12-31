/* =====================================================================
   THE POLICE (Jay, 29 December 2026: "police/speed traps, who would chase both the player and NPC cars. Seeing them take off from the rear view or ahead of you at a car speeding off would be an experience, and could even end up affecting
   traffic around the player. One thing I want is for traffic NOT to effectively move over for the police and instead the police car driver is also swimming through the traffic, but very intolerant of causing an accident (aside from the chased
   car which gets a PIT maneuver). This could be a modifier on an exit or along the main highway"). Endless only, where the run asks for it (endless.js newEndless `police`), at the traps the lap has (traps.js).

   THE TRAP. A marked car stands on a wide shoulder, its lights off, and its radar reads whoever is coming from RADAR.M m off. Over the line for READ s, the player or anybody else, is a lock; slowing down before that clears it. Then it
   does not wait to be passed: it sets off early enough to be up to most of their speed as they draw level, lights on, along the shoulder, and comes into the traffic at the first gap that makes nobody brake hard. Jay had driven the first build, where it was read at the car and started from a stand, and lost them all, about five times, "by just simply going really fast, no real feeling of pursuit" (30 December); a push to a speed it does
   not have was his fallback, "which will seem strange", and is not in it. The player is shown the radar (radarView), and a lock on somebody else is not. At some traps a car of the traffic ahead of the player has lost patience and may be
   the one that is caught (BAIT), so the player sees one happen.

   HOW IT DRIVES. AS THE PLAYER DOES, from the moment it moves (flow.js) [Jay, 30 December, still outrunning it: "Can you make them drive like the player? Less lane hunting and more free to move and flow between traffic"]: the
   player's own car model, a wheel and tyres, anywhere across the road, over a line or between two cars where it fits, looking for the way that gets it furthest. It is CAREFUL still: no way that touches anybody, and none that would have
   somebody behind brake harder than CARE; and what it takes in of the one it is after is REACT s late, so they can shake it off for a moment.
   THE TRAFFIC MAKES WAY FOR IT [Jay, 30 December, in place of what he asked for the day before, quoted above, having lost every one: "they don't get around traffic well. Let's try making traffic actually move out of the polices way
   instead"; "I want weaving to still matter"]: whoever is ahead in the lane it is in goes over when they have heard it and there is room, as for the player's horn but without a panic or a dash (SIREN; sim/makeway.js), nobody comes into
   that lane, or the one it is making for, in front of it, and somebody level there lets it in. The lane beside is not cleared for it until it is in it.

   THE PIT. It sits on their tail first (TAIL). Then it has a go: it comes up beside the one it is after and holds its nose level with their rear wheel, and drops back to try again if they shake it off (GO_S). Once it has been there HOLD s with nobody else near enough to be hurt (CLEAR), it leans in, and they spin. If they are not where they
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
import { changing, lateralOf, lateralRate } from "../sim/lanechange.js";
import { skirtOffset } from "../sim/skirt.js";
import { bySiren } from "../sim/makeway.js";
import { rng } from "../core/rng.js";
import { asHot, relOf, usable, stuckOf, HOT } from "./hothead.js";
import { SWIM } from "./swim.js";
import { sectionOfRoad } from "./sections.js";
import { isSide, SIDE_BASE } from "./sideroads.js";
import { rightWay, endWay } from "./plow.js";
import { BAY } from "./traps.js";
import { flowStep, placeOn, FLOW } from "./flow.js";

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
     their speed, its lights on as it goes; WAIT s for them to come, at most. */
  RADAR: Object.freeze({ M: 460, READ: 1.2, OVERTAKE: 5, LEVEL: 0.9, WAIT: 25 }),
  /* THE CAR: its pull and its everyday braking, m/s^2, its sideways comfort (hothead.js LATERAL), its top; and never less than OVER_TOP of the player's car's, or a fast enough car would only have to hold its foot down. */
  ACCEL: 8, BRAKE: 5.5, LATERAL: 5, TOP: 250 / KMH, OVER_TOP: 1.12,
  /* THE SIREN [Jay, 30 December 2026, having lost them easily again: "they don't get around traffic well. Let's try making traffic actually move out of the polices way instead"]: everybody in the lane it is in, or making for, from M m ahead,
     but no more than PAST m beyond the one it is after, makes way (sim/makeway.js), asked again after AGAIN s; and nobody from BEHIND m back goes into that lane; one within GIVE m back in a lane it wants lets it in. */
  SIREN: Object.freeze({ M: 450, PAST: 60, BEHIND: 25, AGAIN: 7, GIVE: 28 }),
  RUNNING: 0.85,   // of the limit: GIVE_UP counts only the time they go at least that fast, so nobody waits one out
  /* THE CHASE, now that it is driven as the player's car is (flow.js) [Jay, 30 December, still outrunning them "fairly easily": "Can you make them drive like the player? Less lane hunting and more free to move and flow between traffic"].
     EASE_NEAR: EASE once within 40 m, for it has to follow somebody braking. REACT s late in what it takes in of them. TAIL m off their tail for TAIL_S s; then GO_S s to come up beside them and push, or back for BACK_S s and again.
     Beside them is ALONGSIDE m between the two; the push stops TOUCH m short; PULL_OVER: m of road a m, what being over on their side of the road is worth from afar. RUNNING: of the limit; GIVE_UP counts only the time they go at least
     that fast, so nobody waits one out. */
  EASE_NEAR: 8, REACT: 0.65, TAIL: 15, TAIL_S: 7, GO_S: 6, BACK_S: 6, ALONGSIDE: 0.75, TOUCH: 0.3, PULL_OVER: 0.12, RUNNING: 0.85,
  PART: 450,   // m before a road's end that it makes for their side of it, whoever is in the way
  /* THE DRIVER. `caution` is a gap taker's (sim/lanechange.js kappaOf): bold, but never under CARE. */
  RATINGS: Object.freeze({ observation: 1, confidence: 0.85, steering: 1, braking: 1, knowledge: 0.3, compliance: 0.1 }), CAUTION: 0.15, CARE: 2.5,
  LOOK: 4, SETTLE: 0.3, EDGE: 8, HEADWAY: 0.7,
  /* m/s^2 it comes off its speed at; CATCH m/s faster than the one it is after, PULL m/s for each m it is off its place and no more than it can come off again before it is there, DROP m/s slower at most; beside them from NEAR m back. */
  EASE: 4.5, CATCH: 90 / KMH, PULL: 1.2, DROP: 9, NEAR: 90,
  /* THE PIT: its middle this far behind theirs, m, so its nose is beside their rear wheel, and no more than SLIP off that; HOLD s there, ROOM m of it free; LEAN s at most to get across; STOP: m/s it wants to be slower than it is while it pulls up beside them; nobody else within BACK s behind them (CLEAR s, and the lane on either side, where they are one of the traffic) nor AHEAD m in front, and SLIDE s more of any closing speed, in their lane; and with anybody in the one they are pushed toward (WIDE m) only as hard as LIGHT; and after a miss REST s. And where the one it is after
     is not the player, never where the player could not stop or steer round the spin: SAFE_S s of the player's speed behind it, SAFE m at least. */
  SLOT: 3.4, ROOM: 8, SLIP: Object.freeze([-2.6, 0.9]), HOLD: 1.2, LEAN: 1.6, BACK: 0.6, CLEAR: 1.2, AHEAD: 9, SLIDE: 1.8, WIDE: 5.4, NARROW: 2, LIGHT: 0.25, ASIDE: 3.6, STOP: 1.3, REST: 1, SAFE_S: 2, SAFE: 45, FROM: 25 / KMH,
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
      const v = Math.min(top, vT + cfg.CATCH);
      set(id, { dual: undefined, v0: v, follows: true, steered: true, off: skirtOffset(a.skirt, a.s), psi: 0, skirt: undefined, plan: [], flow: null, damage: 0, hot: { ...a.hot, v, base: v }, police: { ...a.police, on: true, after: T.o.id } });
      unit(id, { state: "chase", t, best: Infinity, off: 0, hold: 0, rest: 0 });
      continue;
    }
    if (u0.state === "over" || u0.state === "scene") {
      if (a.steered) {   // it stops by the one it spun, a little to the far side; or eases back into a lane, and is then an ordinary driver again
        const still = u0.state === "scene", y = a.off ?? 0, wreck = still && get(u0.after), q = wreck && placeOn({ ...world, actors }, a, wreck), beside = q && Math.abs(q.along) < 9 && Math.abs(q.across) < cfg.ASIDE;   // it slides on level with them for a while: over from it, not into it
        if (!still && Math.abs(y) < 0.4 && Math.abs(a.psi ?? 0) < 0.02 && anyPlace(world, a)) set(id, { steered: false, nudge: { y, vy: 0 }, off: 0, psi: 0, flow: null });
        else set(id, flowStep({ ...world, actors }, a, { want: still ? Math.max(0, (a.v ?? 0) - cfg.STOP) : postedOf(world, a) / KMH, line: { x: beside ? -Math.sign(u0.dir || q.across || 1) * 1.8 : still ? 0 : -y, pull: 2 }, care: cfg.CARE }));
      } else if (a.nudge) { const y = Math.sign(a.nudge.y) * Math.max(0, Math.abs(a.nudge.y) - DT); set(id, { nudge: y ? { y, vy: (y - a.nudge.y) / DT } : null }); }
      continue;
    }

    /* THE CHASE */
    const T = get(u0.after), stop = (why) => { unit(id, { state: "over", why }); log = [...log, { t, what: why, after: u0.after }];
      const v = postedOf(world, a) / KMH; set(id, { v0: v, headway: 1.4, follows: false, plan: [], careful: cfg.CARE, hot: { ...a.hot, v, base: v, lane: null, wide: false, skirt: false }, police: { ...a.police, on: false } }); };
    if (!T) { stop("lost"); continue; }
    if (T.crash) {   // spun out, by the police or by themselves: it stops there
      unit(id, { state: "scene", t, dir: u0.spun }); log = [...log, { t, what: "scene", after: u0.after }]; if (bait?.id === T.id) bait = null;
      set(id, { dual: 5, scene: true, hot: { ...a.hot, v: 0.1, base: 0.1 } }); continue;
    }
    const W = { ...world, actors }, at = anyPlace(world, a), on = anyPlace(world, T), seen = placeOn(W, a, T), r = seen ?? relOf(world, a, T), across = r.across, vT = T.v ?? 0, far = Math.hypot(r.along, r.across), v0 = a.v ?? 0;
    const same = seen ? !at || !on || isSide(secOf(at.road)) === isSide(secOf(on.road)) : !!at && !!on && at.road === on.road, bodies = (widthOf(a) + widthOf(T)) / 2;
    /* lost them? */
    const off = r.along > cfg.LOSE.M || r.along < -cfg.LOSE.M || (!same && isSide(secOf(at?.road)) !== isSide(secOf(on?.road)) && far > 60) ? u0.off + DT : 0;
    if (off > cfg.LOSE.S || (u0.run ?? 0) > cfg.GIVE_UP) { stop(off > cfg.LOSE.S ? "lost" : "called off"); if (mine) { result = { kind: "away", why: "lost" }; count("lost"); show = { kind: "away", t }; } if (bait?.id === T.id) bait = null; continue; }
    /* WHAT IT HAS TAKEN IN OF THEM: how fast they go and where they are, REACT s late, as anybody following is: so a sudden brake or a swerve shakes it off for a moment, and a steady driver does not */
    const late = { v: (u0.late?.v ?? vT) + ((vT - (u0.late?.v ?? vT)) * DT) / cfg.REACT, x: (u0.late?.x ?? 0) * (1 - DT / cfg.REACT) + (T.player ? vT * Math.sin(T.psi ?? 0) : T.lc ? lateralRate(T.lc, t) : 0) * DT };
    const u = { off, best: Math.min(u0.best, far), rest: Math.max(0, u0.rest - DT), hold: u0.hold, pit: u0.pit ?? null, late, run: (u0.run ?? 0) + (vT * KMH > postedOf(world, a) * cfg.RUNNING ? DT : 0), go: u0.go ?? null, tail: u0.tail ?? 0 };

    /* A GO AT THEM, AND ONE AGAIN: it sits on their tail for TAIL_S s first, then comes up beside them to push; if that has not come off in GO_S s, for they have swerved or braked or there was somebody there, it drops back for BACK_S s. */
    if (!u.pit) {
      const near = same && r.along > -12 && r.along < 45;
      if (u.go != null) { u.go += DT; u.tail = 0; if (u.go > cfg.GO_S || !near) { u.go = null; u.tail = cfg.TAIL_S - cfg.BACK_S; } }
      else { if (near && r.along > 0) u.tail += DT; if (u.tail >= cfg.TAIL_S) u.go = 0; }
    }
    const going = u.go != null || !!u.pit, close = same && r.along < cfg.NEAR && r.along > -20 && r.turn < 60, slotOff = r.along - (going ? cfg.SLOT : cfg.TAIL), beside = Math.abs(across) > bodies + 0.2 && Math.abs(across) < LANE + 0.8;
    /* right in front of them: out of the way first, for if it eased off there they would too */
    const inFront = r.along < 0 && r.along > -30 && Math.abs(across) < bodies + 0.4, gap = inFront ? 0 : same ? slotOff : Math.max(slotOff, 0), ease = far < 40 ? cfg.EASE_NEAR : cfg.EASE;
    const want = Math.min(top, Math.max(close ? 0 : postedOf(world, a) / KMH, late.v + Math.max(-cfg.DROP, Math.min(cfg.CATCH, gap * cfg.PULL, gap > 0 ? Math.sqrt(2 * cfg.EASE * 0.7 * gap) : 0)))), base = a.hot.base ?? want;
    const v = Math.max(want, base > v0 ? Math.min(base, Math.max(want, v0 - ease * DT)) : base - ease * DT);   // off its speed by and by, so nobody behind it is caught out

    /* THE PIT */
    if (u.pit) {
      if (!(same && t - u.pit.t < cfg.LEAN && slotOff > cfg.SLIP[0] - 0.8 && slotOff < cfg.SLIP[1] + 0.8 && Math.abs(across) < LANE + 0.9 && Math.sign(across) === u.pit.dir)) { u.pit = null; u.rest = cfg.REST; u.hold = 0; }
      else if (Math.abs(across) - bodies < cfg.TOUCH + 0.3) {   // short of touching by what its nose gains by being turned in: the sim's own contact would wreck them both
        count("pits"); log = [...log, { t, what: "pit", after: u0.after }];
        const dir = u.pit.dir, push = clearRound(W, a, T, dir, cfg) ? 1 : cfg.LIGHT;   // somebody in the lane they would be sent into: lightly, so they stay out of it
        if (mine) { result = { kind: "pit", dir: dir * push, by: id }; }
        else { const p = poseOf(world, T); actors = actors.map((x) => (x.id === T.id ? { ...x, v: 0, a: 0, crash: { t, with: "road", at: { x: p.x, y: p.y }, speed: vT, spun: dir * push, nose: -dir, by: "police", shover: id } } : x)); if (bait?.id === T.id) bait = null; }
        u.pit = null; u.rest = 99; u.spun = dir;
      }
    } else {
      const ready = going && close && beside && slotOff > cfg.SLIP[0] && slotOff < cfg.SLIP[1] && (T.player || !T.lc) && !T.skirt && u.rest <= 0 && vT > cfg.FROM && clearRound(W, a, T, Math.sign(across), cfg, cfg.NARROW);
      u.hold = ready ? u.hold + DT : Math.max(0, u.hold - 2 * DT);
      if (u.hold >= cfg.HOLD) u.pit = { t, dir: Math.sign(across) };
    }

    /* WHERE ACROSS THE ROAD: beside them for a go, on the side it is nearer; out of their way in front; before that only roughly toward them; and into the lanes that go where they are going, before the road parts */
    const L = world.course.at[a.k ?? 0].layout, path = L.paths[a.route], room = (d) => !on || (on.pos - d >= 0 && on.pos - d < on.across), dir = u0.dir && slotOff < 12 ? u0.dir : Math.sign(across) || 1, to = room(dir) ? dir : -dir, x = across - late.x; u.dir = to;
    const line = u.pit ? { x: across - u.pit.dir * (bodies + cfg.TOUCH) } : inFront ? { x: across - to * LANE, pull: 2 } : close && going && slotOff < 25 ? { x: x - to * (bodies + cfg.ALONGSIDE), pull: slotOff < 6 ? 3 : 1 } : same ? { x: across, pull: cfg.PULL_OVER } : null;
    const theirs = T.k === a.k && a.s < path.stopAt && L.legs[L.paths[T.route]?.from]?.base === L.legs[path.from].base ? L.legs[L.paths[T.route].to]?.road : null, left = path.stopAt - a.s, leg = L.legs[path.from];
    const not = theirs && left < cfg.PART ? (y) => { const l = L.legAt?.(leg.base, (leg.pos ?? leg.lane) + Math.round(((a.off ?? 0) + y) / LANE)); return l && L.routesFrom(l).some((q) => L.legs[L.paths[q].to].road === theirs) ? 0 : 200 * (1 - left / cfg.PART) + 20; } : null;
    const go = u.pit ? Math.max(0, vT + slotOff * 2) : v, moved = flowStep(W, a, { want: go, line, care: cfg.CARE, hold: !!u.pit, not, enough: same ? Math.max(20, slotOff + vT * FLOW.H * 1.8) : Infinity });
    set(id, { ...moved, hot: { ...a.hot, v: go, base: go }, police: { ...a.police, on: true, close, hold: Math.min(1, u.hold / cfg.HOLD), pit: !!u.pit, side: beside && going && close && r.along < 12 ? Math.sign(across) : 0 } });
    unit(id, u);
  }

  /* 2a. MAKING WAY for each one that is after somebody. */
  const S = cfg.SIREN, asked = new Map();
  for (const [id, u] of Object.entries(units)) {
    const a = u.state === "chase" ? get(id) : null, T = a && get(u.after); if (!T || a.crash) continue;
    const at = anyPlace(world, a), P = poseOf(world, a), own = a.off ?? 0, to = Math.sign(Math.round((a.flow?.aim ?? 0) / LANE));
    let give = null;
    const far = Math.min(S.M, Math.max(S.PAST, relOf(world, a, T).along + S.PAST));
    for (const o of actors) {
      if (o.id === id || o.player || o.police || o.crash || o.shadow || o.shadowOf || o.id === T.id || o.n == null) continue;
      const r = relOf(world, a, o); if (r.along > far || r.along < -S.BEHIND || r.turn > 50) continue;
      const bend = ((((poseOf(world, o).rot - P.rot) % 360) + 540) % 360 - 180) * (Math.PI / 360), p = at && !changing(o.lc, t) ? anyPlace(world, o) : null,
        l = p && p.road === at.road ? p.pos - at.pos : Math.round((r.across + own - r.along * Math.tan(bend) - (changing(o.lc, t) ? lateralOf(o.lc, t) : 0)) / LANE);   // lanes to the right of its own: by the road's own lanes, or on the next road by the bend between them
      if (to && l === to && !changing(a.lc, t) && r.along > -S.GIVE && r.along < 3 && (!give || r.along > give.y)) give = { id: o.id, y: r.along };
      const lanes = to ? [0, to] : [0], inIt = r.along > (own > 2.5 ? -15 : 5) && l === 0, on = lanes.includes(l + 1) ? 1 : lanes.includes(l - 1) ? -1 : 0, was = asked.get(o.id);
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
