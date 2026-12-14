/* =====================================================================
   A ROUND, PURE (WORK-game-slice2 section 4): the decision point, one
   tick, the timing, the end condition and the verdict. No React, no DOM,
   no .jsx import, so a check in Node builds the same world the screen does.

   A ROUND IS ONE FROZEN DECISION (Jay, 25 November). `toDecision` runs the
   autopilot (autopilot.js) to the stop line and returns the round FROZEN
   there. The player presses (`press`: the sim runs, the car holds) and lets
   go (`release`: the car goes). Phases: approach (building), frozen,
   waiting, gone.

   WHAT HAPPENED IN A ROUND IS WHAT THE SIM'S TRAFFIC DID AND WHAT THE
   PLAYER'S DETECTORS (sim/events.js) NOTICED (GAME.md rule 1). Two things
   are added here, each the sim's own question asked at one moment:
   - failedToYield (slice 13; Jay, 1 December): an ENTITLED driver REACTS to the player between GO and the player clearing the box (reactionsOf,
     below). It is no longer read from the way having been shut at the pull-away or the entry: openFor still decides the openings, the timing and
     the overlay, and only the fault changed;
   - the TIMING: when the road became the player's (openTo, asked every
     tick from the freeze) against when they went.

   Every grade below -- the stars and the constants beside them -- is
   [invented] until Jay rules (GAME.md rule 2): the marking logic examiners
   use is not public and stays out.
   ===================================================================== */
import { worldFor, playerContact, PREROLL } from "../sim/scene.js";
import { step, DT, openTo, AT_REST, atNode, blockedBy, conflictOf, whatStops, CAR } from "../sim/crossing.js";
import { stepDriver, withDriver, driverPose } from "../sim/drive.js";
import { afterContact } from "../sim/contact.js";
import { detect, newEventState, TRIGGERS } from "../sim/events.js";
import { DEFAULT_MERGE_TOLERANCE } from "../sim/lanechange.js";
import { SIGNAL_LEAD } from "../sim/events.js";
import { laneOf, mergeRead, mergeOpen, mergeEntitled, FREEZE_PAST, MERGE_WATCH, RAN_OUT_SEVERITY } from "./merge.js";
import { lenOf, HARSH_AT } from "../sim/traffic.js";
import { REACTION_FLOOR } from "../core/perception.js";
import { movementLight } from "../sim/signal.js";
import { autoInput } from "./autopilot.js";
import { boxPointOf, playerLight, playerArrow, taskRoute, wayOpenInBox, holdsBox, lineTwin } from "./box.js";
import { TRAIL, TRAIL_MIN_M, REPLAY, chooseScreech, relevantIds } from "./stage.js";
import { bandsAhead } from "../sim/peds.js";
import { faultWords, praiseWords } from "./words.js";

/* What `sceneFor` is called with by its other callers (ExamRide: 50 and 2.0; MapRoad: 50 and 2.0). `kmh` only sizes
   the geometry of a map whose roads post their own speeds; `every` is the spawn spacing the screens pass. [instrument] */
export const KMH = 50;
export const EVERY = 2.0;
/* THE TOP OF THE THUMB'S SPEED, m/s (slice 7; control.js): the limit the round is built at. [D: KMH / 3.6] */
export const LIMIT = KMH / 3.6;

export const CLEAR_BY = 10;       // m past the far edge of the box, in the lane out, and the round is through [invented; slice 4: from 25, the tail after the box is shorter]
export const TIME_CAP = 60;       // s of a round, counted from the freeze, before it is called out of time [invented]
export const APPROACH_CAP = 60;   // s of sim time to build the decision point; past it the seed is not a round [invented, the spec's]
export const FRONT_CLEAR = 10;    // m of clear road ahead in the player's own lane for "at the front" [invented, the spec's]
/* m: at rest with the FRONT BUMPER within this of the stop line [invented, the spec's 2 m]. The spec said the car's position within 2 m of the line,
   but `me.s` is the car's centre and a sound driver stops with the bumper at the line, so the centre is half a car length (2.25 m [M,
   a probe: s 132.1 at rest, stopAt 134.35]) short of it, always. The bumper is the quantity the spec means. */
export const AT_LINE = 2;
/* A YIELD ROUND'S FREEZE (slice 14a): the sim's car at a yield sign slows to a crawl and goes on if the road is clear, and stops only if it must (crossing.js yield), so a
   `def.yieldLine` round freezes at the line ROLLING if the car arrives under this speed, m/s [invented: the sim's own crawl reads 2.04 m/s 2 m short of the line in most seeds, M,
   tools/scratch probe of 40 seeds at 8 cars; a car that carries speed past the line (4 m/s and up there) did not yield at all, and that seed is not a round]. */
export const YIELD_ROLL = 3.5;
export const FAILED_TO_YIELD = 5;  // severity of going when the way was not open [invented]
export const WRONG_TURN = 2;      // severity of making another turn than the one asked [invented] (TRIGGERS gives missedTurn 2)
/* m short of the stop line within which a pull-away from rest is THE pull-away from the line, the moment a stop-and-go driver
   commits (crossing.js blockedBy: "commitment begins at the launch rather than at the line"). [invented] */
export const LAUNCH_SPAN = 6;

/* THE TIMING [invented] until Jay rules. */
/* Seconds after the road became the player's at which waiting is UNDUE DELAY. It restates crossing.js's `const UNDUE_AT = 4.0;`
   (line 745), which is not exported and cannot be without an edit under src/sim. tools/verify-rounds.mjs section 6 reads that
   line's text and holds the two equal: it is the one place they are held together. [the Ontario scoresheet's "4-5 seconds"
   is Jay's; the reading as time since the opening is the sim's] */
export const UNDUE = 4.0;
export const UNDUE_SEVERITY = 2;      // [invented]
export const MISSED_GAP = 1.5;        // s: an earlier opening at least this long, let pass, is a missed gap [invented, the spec's]
export const STARS_AT = [1.0, 2.5];   // s of delay: at most the first is 3 stars, at most the second 2, later 1 [invented, the spec's]
/* THE FORCED BRAKE (slice 5, section 4; Jay: "thread the needle if need be"). If an ENTITLED car brakes harder than the sim's own harsh
   threshold (HARSH_AT, traffic.js) at any tick between GO and the player clearing the box, the fault `forcedBrake` is added: "You made another
   driver brake hard." THIS IS A DELIBERATE DEPARTURE FROM THE OLD ENGINE'S STANDARD, where a fault was intrusion on entitled space whether or
   not anybody reacted (CLAUDE.md, "Encroachment is measured in seconds"). Here an early GO that nobody had to answer is threaded, and a GO
   that made somebody stand on the brakes is the fault: Jay's call for this game. Severity [invented]. */
export const FORCED_BRAKE = 3;
/* A FAILURE TO YIELD IS A REACTION (slice 13; Jay, 1 December: "I feel like I'm being punished for gaps I can cleanly get through"). It is read from what an
   ENTITLED driver DOES because of the player: a deceleration above REACT_AT held for REACT_HOLD, or a loss of REACT_LOSS of speed, over ticks in which the
   sim's own reason for that driver's slowing names the player. All three numbers [invented, for Jay]. The sim's drivers brake and never swerve (GAME.md,
   "Wanted later: drivers who swerve"), so a swerve is not modelled and cannot be read here. */
export const REACT_AT = 1.5;           // m/s^2
export const REACT_HOLD = 0.3;         // s
export const REACT_LOSS = 5 / 3.6;     // m/s: 5 km/h
/* IMPEDED FROM THE BOX (slice 11; Jay, 26 November: "Sitting in the intersection after the light expires and impeding the cross traffic is a violation. Failure to
   take own right of way resulting in impeding of traffic."). Its severity is the failure-to-yield fault's own (FAILED_TO_YIELD, 5): [Jay] that it is a violation of
   that kind, [invented] that it weighs the same. A cross driver counts as HELD when they are waiting (at rest) or braking harder than this, m/s^2 [instrument]. */
export const IMPEDED_BRAKING = 0.3;
export const IMPEDED_SEVERITY = 5;
const EPS = 1e-6;                     // [instrument] float slack on sums of DT

/* The arguments `sceneFor` (apps/MapRoad.jsx) takes, positionally. */
export const sceneArgs = (def) => [def.seed, KMH, EVERY, true, def.cars, def.map(), def.start];

/* THE HAZARD (slice 8; Jay: "after turning maybe have a chance for a hazard to appear and the user has to quickly hit stop"). A hazard round is the same
   round on a map with a crosswalk on the EXIT leg (rounds.js), in a world whose people are more often trusting or heedless than the city's (the sim's own
   `world.pedRisk`, peds.js) and who come to the curb more often (`world.pedEvery`). NOBODY IS PLACED, AND NOTHING IS TIMED: the sim creates the people, and
   in front of the PLAYER it lets one step out only where a response exists (peds.js playerCanRespond: reacting at REACTION_FLOOR, braking as hard as the car
   can). Which seeds carry a hazard is measured (tools/measure/round-seeds.mjs). */
export const HAZARD_RISK = { trusting: 0.2, heedless: 0.7 };   // shares of people, the rest careful [invented]
export const HAZARD_EVERY = 1;                                    // s between people at a crosswalk, on average [invented; the city's is peds.js PED_EVERY, 25]
export const HAZARD_HOLD = 3;                                     // s at rest short of a person who will not leave the paint, and the round is over [invented]
export const HAZARD_REACH = 40;                                   // m along the exit, past the box's edge, a hazard round runs to [invented, the spec's]

/* The same world `sceneFor` builds, through the one function it calls (sim/scene.js worldFor), with the trailing options it passes. A hazard round's
   world has its own people (HAZARD_RISK, HAZARD_EVERY): the world's two fields, set here and nowhere else. */
export const roundWorld = (def) => {
  const r0 = worldFor(...sceneArgs(def), false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: PREROLL });
  /* A ROUND FROM THE LEFT-TURN BAY (slice 12, `def.bay`): the sim starts the player in the curb lane (drive.js playerOn), and a left on an arterial is made from the bay,
     two lanes over. The round puts the player on the bay's left route at the start, before the first tick, at rest at the far end of the leg (s = 0, t = 0: no pre-roll on
     these maps, so nothing has been seen and no car is beside it): the same car, on the lane the task is made from. One implementation of the route: box.js taskRoute. */
  let r = r0;
  if (def.bay) {
    const L = r0.world.course.at[r0.me.k ?? 0].layout, bay = Object.values(L.legs).find((l) => l.road === def.start.road && l.end === def.start.end && l.bay);
    const route = bay && taskRoute(L, bay.id, def.task);
    if (route) r = { ...r0, me: { ...r0.me, route } };
  }
  /* THE TRAFFIC'S SKILL DIAL (slice 15, `def.skill`; sim/skill.js): the world's own field, which the sim redraws everybody at on its next step. A level variant's knob; unset, the world as it was. */
  if (def.skill) r = { ...r, world: { ...r.world, skill: def.skill } };
  if (!def.hazard) return r;
  /* NO WALKERS IN A HAZARD WORLD: with them a crossing is "wanted" and waits (up to 90 s) for somebody walking by to take it, and the round maps' two
     walkers are seldom near the one crosswalk (2 of 40 seeds had a person step off at the default rate). Without them the sim creates the person at the
     curb at its own seeded rate (the sim's own people step), the older path. Still the sim's person, at the sim's rate. */
  const { walkers, walkerN, walkRng, pedWant, ...world } = r.world;
  void walkers; void walkerN; void walkRng; void pedWant;
  return { ...r, world: { ...world, pedRisk: HAZARD_RISK, pedEvery: HAZARD_EVERY } };
};

/* THE PER-DECISION STATE, in ONE object (slice 4, section 1): the openings, when the car froze and when it went, the arrival's trail, the
   pull-away, the turn made, the crossing and the timing verdict. A later slice with several decision points keeps a list of these; `rs`
   carries the world, the car, the events and the end, which are the round's. */
export const newDecision = () => ({ hazard: null, peopleAtGo: null, decideAt: null, goAt: null, openings: [], timing: null, trail: null, replay: null, screech: null, launch: null, made: null, crossedAt: null });

export function startRound(def, { world, me }) {
  return { def, world, me, ev: newEventState(), events: [], t0: world.t, targetK: me.k, end: null, phase: "approach", target: 0, stop: false, decision: newDecision(), react: { entitled: null, cars: {} } };
}

/* WHO HOLDS THE WAY, BY THE STOP RULE: a driver the sim says this one must yield to (crossing.js blockedBy, the same call openTo
   makes) who is themselves at a stop sign as posted and not yet under way -- waiting for a turn they have. Classifies why the
   way was shut; openTo decides whether it was. */
function waitingByStop(me, world) {
  const L = world.course.at[me.k ?? 0].layout;
  return atNode(world, world.actors, me.k ?? 0).some((a) => {
    if (a.id === me.id || a.going || !blockedBy(me, a, L, 1, world.t ?? 0)) return false;
    const q = L.paths[a.route];
    return (L.place.control?.[q.from] ?? L.legs[q.from]?.control) === "stop";
  });
}

const layoutOf = (w, me) => w.course.at[me.k ?? 0]?.layout;
const pathOf = (w, me) => layoutOf(w, me)?.paths[me.route];

/* THE OPENINGS: whether the road is the player's now, for a sound driver standing at the line -- the question the sim's undue-delay
   clock asks (crossing.js openTo, caution 1). The list holds stretches { from, to } in world.t; `to` is null while one is still open. */
/* THE OPENING FOR A CAR WAITING IN THE BOX (slice 11b). A car past its line is COMMITTED to the sim (blockedBy: "they finish, you wait"), so openTo asked of it
   reads only the cars already across; the approaching oncoming is not in that question at all. The decision of a left on a green is the GAP in the oncoming
   traffic, and the sim asks that question of a left-turner standing at its LINE (hasGap, through blockedBy). So a box round asks openTo of the same driver at its
   line -- the player as it stands, put back at the line at rest, not waiting -- and nothing else: the sim's own gap, for the sound driver (caution 1). A line
   round asks it of the car as it is. One implementation: the openings, the GO's failure to yield and the timing all read it. */
/* THE ACCELERATION-LANE MERGE (slice 14b, `def.accel`): the opening is the SIM'S OWN gap test for a joining driver, asked of the player as a sound twin (merge.js mergeRead: mergePlan's neighbours, gapFor's judgement). */
export const openFor = (def, me, world) => (def.accel ? mergeOpen(me, world) : def.waitIn === "box" ? wayOpenInBox(me, world) : openTo({ ...me, caution: 1 }, world, 1));
const wayOpen = (rs) => openFor(rs.def, rs.me, rs.world);
function trackOpenings(rs) {
  const open = wayOpen(rs), t = rs.world.t, { openings } = rs.decision, last = openings[openings.length - 1];
  const set = (o) => ({ ...rs, decision: { ...rs.decision, openings: o } });
  if (open && (!last || last.to != null)) return set([...openings, { from: t, to: null }]);
  if (!open && last && last.to == null) return set([...openings.slice(0, -1), { ...last, to: t }]);
  return rs;
}

/* IS A FRONT CAR NEARER THAN FRONT_CLEAR: any other car of the player's own approach leg and node, past the player, with a bumper-to-bumper
   gap under it. Measured on the leg, not the lane index, which reads nothing at rest (drive.js headwayOf needs 2 m/s). */
function carAhead(rs) {
  const { me, world } = rs, L = layoutOf(world, me), path = L.paths[me.route];
  return world.actors.some((a) => {
    if (a.id === me.id || a.shadow || (a.k ?? 0) !== (me.k ?? 0)) return false;
    const q = L.paths[a.route];
    return q && q.from === path.from && a.s > me.s && a.s - me.s - lenOf(a) / 2 - lenOf(me) / 2 < FRONT_CLEAR;
  });
}

/* The player's own light (box.js playerLight, moved there in the slice 11 review): the HUD, the round's conditions and the box's question read this one. */
export { playerLight };

/* WHERE A BOX ROUND FREEZES (slice 11): within this many metres of the box point (box.js), at rest. The car is held at the point by the autopilot; this is
   the freeze's own tolerance, as AT_LINE is the line's. [instrument] */
export const BOX_TOL = 0.5;
/* m short of the stop line from which the front bumper is "at the line" for the arrival's light (slice 11) [instrument]. */
export const ARRIVE_LINE = 1;

/* IS THIS THE DECISION POINT -- "yes", "no", or "void" (the seed cannot be a round: the light is not the one the type is about). One implementation of
   "where the freeze is", for every type: a LINE type is at rest with its stop counted and the front bumper within AT_LINE of the stop line (slice 2's);
   a BOX type (`waitIn: "box"`) is at rest on the box point, short of where it would first touch the oncoming. A type with a `light` needs the player's light
   to be that one at the freeze. */
export function atDecision(rs) {
  const { def, me, world } = rs, path = pathOf(world, me);
  /* SLICE 14b, THE ACCELERATION-LANE MERGE: the freeze is the car MOVING along the lane, FREEZE_PAST m beyond the end of the box (merge.js) and UP TO THE TRAFFIC'S SPEED by the sim's own reading (mergePlan is not null: the lane is beside it, and the speed is within a tenth of the traffic's -- the car the autopilot has brought up the ramp), with nothing nearer than FRONT_CLEAR ahead in its own lane. */
  if (def.accel) {
    const at = path && me.k === rs.targetK ? laneOf(me, world) : null;
    return at && me.s >= at.path.clearAt + FREEZE_PAST && !carAhead(rs) && mergeRead(me, world).why !== "noPlan" ? "yes" : "no";
  }
  if (!path || me.v >= (def.yieldLine ? YIELD_ROLL : AT_REST) || me.k !== rs.targetK) return "no";
  let at;
  if (def.yieldLine) at = Math.abs(path.stopAt - (me.s + lenOf(me) / 2)) <= AT_LINE;   // slice 14a: rolling or at rest, the bumper at the yield line
  else if (def.waitIn === "box") {
    const pt = boxPointOf(layoutOf(world, me), me.route);
    at = path.intent === def.task && !!pt && Math.abs(me.s - pt.s) <= BOX_TOL && me.s < pt.meets;
  } else at = me.stoppedAt != null && Math.abs(path.stopAt - (me.s + lenOf(me) / 2)) <= AT_LINE;
  if (!at || carAhead(rs)) return "no";
  return lightOk(rs, playerLight(rs), playerArrow(rs)) ? "yes" : "void";
}

/* THE LIGHT A TYPE IS ABOUT, held at the arrival and at the freeze (slice 12 widens slice 11's one-word test). `def.light` is the player's light for its movement, read by
   playerLight (movementLight: a lit arrow reads as green). A type that is `plain` is about the BALL alone, so a lit arrow (box.js playerArrow) is not its light: arterial-left
   is a left on a plain green with no arrow in it. A type that is `arrowOk` freezes on its light or on a lit arrow: arterial-arrow arrives on a red and is frozen on the red
   or on the arrow that has come (the arrow is the opening the round is about). */
export function lightOk(rs, light, arrow) {
  const def = rs.def;
  if (!def.light) return true;
  if (def.plain && arrow) return false;
  return light === def.light || (!!def.arrowOk && !!arrow);
}

/* BUILDING TO THE DECISION POINT: the world for (def, seed, cars), the autopilot's approach until the car is at rest at its line, at
   the front, with its stop counted -- and the round frozen there. Null when the point is not reached inside APPROACH_CAP, or the car
   was touched or ended the round on the way: the seed is not a round. The approach's events are not the player's: the list starts
   empty (the detectors' own state carries on, so the stop is still judged as one). */
export function toDecision(def0, seed, cars) {
  const def = { ...def0, seed, cars };
  const rs = startRound(def, roundWorld(def));
  return toDecisionFrom(rs, rs.me.k);
}

/* EVERY DECISION POINT IS A CUT (slice 4, section 1): from ANY running round state, run on -- unseen, the autopilot -- to rest at the line
   of node `k`, record the arrival, freeze, and return the decision state; null when there is no decision there. The per-decision
   state is fresh (`newDecision`): the world, the car and the round's events carry on from `rs0`.
   NULL BEFORE RUNNING when the round has ended, or the car is already past that line (on a later node, or on this one beyond its stop
   line): there is no decision to come. toDecision is this from the round's start. */
export function toDecisionFrom(rs0, k) {
  if (rs0.end) return null;
  const at = rs0.world.course.at[k];
  if (!at) return null;
  if ((rs0.me.k ?? 0) > k) return null;
  if ((rs0.me.k ?? 0) === k) { const p = at.layout.paths[rs0.me.route]; if (p && rs0.me.s > p.stopAt) return null; }
  let rs = { ...rs0, targetK: k, phase: "approach", target: 0, decision: newDecision(), events: [], react: { entitled: null, cars: {} } };
  const t0 = rs.world.t;
  /* THE ARRIVAL, RECORDED (slice 3): the car as it stood on each of the last TRAIL seconds of ticks (the car objects themselves; their
     poses are worked out once, at the freeze). Nothing here is read by the sim. */
  const hist = [];
  /* THE WORLD'S ARRIVAL, RECORDED (slice 6, Jay: "the player is the only car moving when they arrive... it should be the most visually busy
     moment"): the sim's world as it stood on each tick of the last REPLAY seconds before the freeze, kept as references to the world objects
     the sim already made (each tick builds new actors and shares the course, so a kept world costs its actors and little else). Nothing here is
     read by the sim, and the LAST ENTRY IS THE FROZEN WORLD ITSELF (the same object). Older ones are dropped as new ones arrive. */
  const wh = [];
  while (rs.world.t - t0 <= APPROACH_CAP) {
    if (rs.end || (!rs.def.accel && rs.decision.crossedAt != null) || rs.me.contacts > 0) return null;
    hist.push({ t: rs.world.t, me: rs.me });
    wh.push({ t: rs.world.t, world: rs.world });
    while (wh.length > 1 && rs.world.t - wh[0].t > REPLAY + 1e-6) wh.shift();
    /* THE ARRIVAL'S LIGHT (slice 11): the player's own light on the first tick the front bumper is within ARRIVE_LINE of the stop line. A type with a `light`
       is about an arrival at THAT light: a seed that meets another is not a round (the seed searches measure this, nothing is typed in). */
    const path = pathOf(rs.world, rs.me);
    if (rs.def.light && rs.decision.arrival == null && rs.me.k === rs.targetK && path && rs.me.s + lenOf(rs.me) / 2 >= path.stopAt - ARRIVE_LINE) {
      const arrival = { t: rs.world.t, light: playerLight(rs), v: rs.me.v };
      if (!lightOk(rs, arrival.light, playerArrow(rs))) return null;
      rs = { ...rs, decision: { ...rs.decision, arrival } };
    }
    const at = atDecision(rs);
    if (at === "void") return null;
    if (at === "yes") {
      /* decision.trail: the drawn pose and speed of the player on each tick of the last TRAIL s; the LAST ENTRY IS THE FROZEN POSE. Entries on
         another node or route than the freeze's (a car only just arrived on this approach) are left out. */
      const own = hist.filter((h) => h.me.k === rs.me.k && h.me.route === rs.me.route);
      /* THE SPEC'S 3.0 s IS NOT ENOUGH ROAD (review of slice 3): the sim's comfortable stop sheds speed over about 9 s, so the last 3 s
         cover 5.4-5.5 m [M, probe, 64 pooled seeds] and the screech would replay a crawl. The trail is the last TRAIL s OR the last
         TRAIL_MIN_M of road, whichever is LONGER. */
      let i = own.length - 1;
      const end = own[i];
      while (i > 0 && (end.t - own[i].t < TRAIL - 1e-6 || end.me.s - own[i].me.s < TRAIL_MIN_M)) i--;
      const trail = own.slice(i).map((h) => {
        const p = driverPose(h.me, rs.world.course);
        return { x: p.x, y: p.y, z: p.z ?? 0, heading: p.heading, v: h.me.v, s: h.me.s, t: h.t };
      });
      /* A MOVING FREEZE (slice 14b) has no screech, and the turn through the box was made on the way to it (`made`, the path's own intent): the trail is empty and the arrival is the world's own last REPLAY seconds, the player's included. The thumb starts at the car's own
         speed, so the car holds it while the sim runs. */
      const screech = rs.def.accel ? { kind: "own", trail: [], meters: 0, clip: null } : chooseScreech(trail, wh);
      /* ...and the merge's own per-decision fields, which only a merge round carries: when MERGE was tapped, when the car left the lane, the indicator's lead at the tap, whether SIGNAL was tapped, when the sim forced the car in. */
      const mergeKeys = { mergeAt: null, mergedAt: null, lead: null, blinker: false, ranOutAt: null };
      rs = { ...rs, events: [], phase: "frozen", t0: rs.world.t, ...(rs.def.accel ? { target: rs.me.v } : {}), decision: { ...rs.decision, decideAt: rs.world.t, trail: rs.def.accel ? [] : trail, replay: wh, screech, ...(rs.def.accel ? { ...mergeKeys, made: pathOf(rs.world, rs.me)?.intent ?? null } : {}) } };
      return trackOpenings(rs);
    }
    rs = roundTick(rs);
  }
  return null;
}

/* The player presses: the sim runs, the car holds. */
export const press = (rs) => (rs.phase === "frozen" ? { ...rs, phase: "waiting" } : rs);

/* THE TIMING VERDICT, at GO. Looks at the openings as they stand at `now` (the world the car is released in).
   - inside an opening: the stretch the GO falls in is open now and has run REACTION_FLOOR (a shorter one was never an opening),
     or is the one open at the freeze (going at once is the right answer, and it has no history to measure).
     delay = now - THE FIRST OPENING's start (review, 25 November): the sim reads Jay's undue-delay band ("waiting 4-5 seconds
     beyond when the opening is there") as time since the opening APPEARED, not since the stretch the driver finally took
     (crossing.js, the comment above UNDUE_AT: on a busy road an opening is a rapid series of brief ones, and the unbroken
     reading never fires). The first opening is the first stretch that ran REACTION_FLOOR, or the one open at the freeze.
     missedGap: an EARLIER stretch of at least MISSED_GAP, let pass.
   - otherwise: before an opening (or into a shut road after one): kind "early". */
export function timingOf(openings, decideAt, now) {
  const cur = openings[openings.length - 1];
  const atFreeze = !!cur && cur.to == null && cur.from === decideAt;
  if (cur && cur.to == null && (atFreeze || now - cur.from >= REACTION_FLOOR - EPS)) {
    const earlier = openings.slice(0, -1);
    const first = openings.find((o) => o.from === decideAt || (o.to ?? now) - o.from >= REACTION_FLOOR - EPS) ?? cur;
    return { kind: "inside", delay: now - first.from, from: first.from, missedGap: earlier.some((o) => o.to - o.from >= MISSED_GAP - EPS), atFreeze };
  }
  /* WAITING THROUGH A WHOLE OPENING IS A MISSED GAP, GO OR NO GO IN ONE (slice 13; the protected arrow is one). A GO into a shut road is "early", and it used to say
     nothing of an opening the player had let pass: holding through a whole arrow, then going later, scored 3 stars in 26 of 30 arterial-arrow seeds [M, slice 12's
     report]. An opening that CLOSED while the player held, at least MISSED_GAP long, is a missed gap, and the clock the sim reads (the time since the first opening
     appeared) runs to this GO: `sinceOpening`. The cost is the timing's own (timingStars, undueDelay at UNDUE): no new number. */
  const missed = openings.filter((o) => o.to != null && o.to - o.from >= MISSED_GAP - EPS);
  if (missed.length) {
    const first = openings.find((o) => o.from === decideAt || (o.to ?? now) - o.from >= REACTION_FLOOR - EPS) ?? missed[0];
    return { kind: "early", delay: null, from: first.from, missedGap: true, sinceOpening: now - first.from, atFreeze: false };
  }
  return { kind: "early", delay: null, from: null, missedGap: false, atFreeze: false };
}

/* THE MERGE'S TIMING (slice 14b) [invented, for Jay]: the same machinery as a line (timingOf), with ONE departure the signal rule forces. A merge may not be made before the indicator
   has been on SIGNAL_LEAD s (events.js, [Jay]), so a way that is open at the freeze cannot be taken for SIGNAL_LEAD s whatever the player does, and a delay measured from the freeze
   would charge the oracle two seconds for obeying the rule. The clock of an opening therefore starts at the later of its start and the moment the signal was READY (its onset plus
   SIGNAL_LEAD, the sim's own world.signalOn): an opening that closed before then was not one the player could take and is not a missed gap. With no signal on, nothing is clamped. */
export function mergeTiming(world, d, now) {
  const on = world.signalOn, ready = on && on.dir === "left" ? on.since + SIGNAL_LEAD : null;
  if (ready == null || ready > now + EPS) return timingOf(d.openings, d.decideAt, now);
  const ops = d.openings.filter((o) => o.to == null || o.to > ready + EPS).map((o) => ({ ...o, from: Math.max(o.from, ready) }));
  return timingOf(ops, ready, now);
}

/* GO (slice 7): the first tick at which the thumb's target speed is above 0. `release` is the GO itself, with the speed the car is aimed at (the
   limit by default, so a caller with no thumb still goes at full pace); `setTarget` is what the control calls, every time the target changes: it
   sets the speed, and the first time it is above 0 it is GO. Everything that reads GO (timing, launch, failedToYield, forcedBrake, threading) reads
   it at that tick, unchanged. After GO the target is the thumb's to move: down to brake, up to hurry, 0 to stop wherever the car is. */
export function release(rs, target = LIMIT) {
  if (rs.phase !== "frozen" && rs.phase !== "waiting") return rs;
  /* THE CLOSING SPEED AT GO (slice 15, difficulty.js): the speed, m/s, of the fastest car the player goes ahead of or past at this tick -- a line round's relevant cars that are moving (stage.js
     relevantIds: the sim's own conflict geometry, at the line, in the box or arriving within ARRIVE_WITHIN), a merge's target-lane cars level with or behind the player, over the player's own
     speed (they close on it). 0 with none. A record, read by nothing in the round. */
  const vOf = (id) => rs.world.actors.find((a) => a.id === id)?.v ?? 0;
  const closeAtGo = rs.def.accel ? entitledAtGo(rs.def, rs.me, rs.world).reduce((m, id) => Math.max(m, vOf(id) - rs.me.v), 0) : relevantIds(rs.world, rs.me).reduce((m, id) => Math.max(m, vOf(id) >= AT_REST ? vOf(id) : 0), 0);
  const d = { ...rs.decision, closeAtGo };
  /* THE MERGE TAP (slice 14b): GO is the move. The signal's lead is the sim's own record of when the indicator came on (world.signalOn, crossing.js), read at this tick; null with no indicator
     on. Entitlement is fixed HERE, for the target lane's cars level with or behind (merge.js mergeEntitled). The thumb's speed is kept as it is. */
  if (rs.def.accel) {
    const on = rs.world.signalOn, lead = on && on.dir === "left" && rs.me.signal === "left" ? rs.world.t - on.since : null;
    return { ...rs, phase: "gone", react: { entitled: mergeEntitled(rs.me, rs.world), cars: {} }, decision: { ...d, goAt: rs.world.t, mergeAt: rs.world.t, lead, peopleAtGo: [], timing: mergeTiming(rs.world, d, rs.world.t) } };
  }
  return { ...rs, target, phase: "gone", decision: { ...d, goAt: rs.world.t, peopleAtGo: (rs.world.peds ?? []).map((p) => p.id), timing: timingOf(d.openings, d.decideAt, rs.world.t) } };
}

/* THE REACTION'S END (slice 8): the tick a stop is asked for after a person stepped off -- STOP, or the target going to 0 -- recorded once, in the world's
   own time. A stop asked for before anybody stepped off is nobody's reaction and records nothing. */
const markStop = (rs) => {
  const h = rs.decision.hazard;
  return h && h.stopAt == null ? { ...rs, decision: { ...rs.decision, hazard: { ...h, stopAt: rs.world.t } } } : rs;
};

/* STOP (slice 8; Jay: "quickly hit stop"): after GO, the target goes to 0 and the autopilot brakes with the car's FULL brake (slider -1, the braking
   peds.js playerCanRespond assumes) until it is at rest. A later drag up clears it (setTarget). Before GO it is nothing (a tap there is the press). */
export function stopNow(rs) {
  if (rs.phase !== "gone" && !(rs.def.accel && rs.phase === "waiting")) return rs;
  return markStop({ ...rs, target: 0, stop: true });
}

/* THE SIGNAL TAP (slice 14b): the indicator comes on when the sim next runs; a tap at the freeze lets the sim run, as the press does. */
export function signalTap(rs) {
  if (!rs.def.accel || rs.end || rs.decision.blinker || (rs.phase !== "frozen" && rs.phase !== "waiting")) return rs;
  return { ...rs, phase: "waiting", decision: { ...rs.decision, blinker: true } };
}

export function setTarget(rs, target) {
  const v = Math.max(0, Math.min(LIMIT, target));
  /* A MERGE ROUND (slice 14b): the thumb sets the speed and never goes; MERGE (release) is the move. */
  if (rs.def.accel && (rs.phase === "frozen" || rs.phase === "waiting")) return { ...rs, phase: "waiting", target: v, stop: false };
  if (rs.phase === "frozen" || rs.phase === "waiting") return v > 0 ? release(rs, v) : { ...rs, target: 0 };
  const next = { ...rs, target: v, stop: v > 0 ? false : rs.stop };   // a drag up clears a STOP
  return v === 0 ? markStop(next) : next;
}

/* CLEAR OF THE BOX: the car has left the round's own intersection, past its clear line or on to another node (what FAST waits for, stage.js speedOf). */
export function clearOfBox(rs) {
  if (rs.def?.accel) return false;   // a merge is watched at 1x: the traffic's answer is what it is about
  const p = pathOf(rs.world, rs.me);
  return rs.me.k !== rs.targetK || !p || rs.me.s >= p.clearAt;
}

/* ENTITLED (slice 13): the player owed THIS driver the way, by the sim's own reading -- the question openFor asks, asked of one car. A line round asks
   crossing.js blockedBy of the player put back at its line at rest (box.js lineTwin: a car that has gone is committed and blockedBy of it would read nobody);
   a box round asks the box's own question (box.js holdsBox). It is the same call that shuts openFor, never a nearness. */
export function owesWay(def, me, world, a) {
  const k = me.k ?? 0, L = world.course?.at[k]?.layout;
  if (!L || a.route == null) return false;
  if (def.accel) return mergeEntitled(me, world).includes(a.id);
  if (def.waitIn === "box") return holdsBox(me, world, a, playerLight(null, me, world));
  return blockedBy({ ...lineTwin(me, world), caution: 1 }, a, L, 1, world.t ?? 0, world.lights?.[k]?.live ?? null);
}
/* THE SIM'S REASON NAMES THE PLAYER (slice 13), never nearness: whatStops asked of THAT driver names the player as what constrains it most (the car in front in its
   lane, the car already across its path, the car straddling its lane -- all `leader`), or the driver is held at its line (`held`) by blockedBy of the player. */
export function namesPlayer(a, me, world) {
  const k = me.k ?? 0, L = world.course?.at[k]?.layout;
  if (!L) return false;
  const w = whatStops(a, world);
  if (w.leader && w.leader.id === me.id) return true;
  return !!w.held && blockedBy(a, me, L, a.caution, world.t ?? 0, world.lights?.[k]?.live ?? null);
}

/* WHO THE PLAYER OWED THE WAY AT GO (slice 13): the ids of every car at the node for which owesWay is true in the world the player is released in. "At that moment" is
   THE GO, fixed once: asked every tick of a stationary twin at the line it flips the moment the traffic closes up (a car the player had a clean gap on becomes
   "owed" as it comes nearer), which faulted the oracle in 2 of 445 pooled runs [M, this slice's first run] -- exactly the gap Jay says he got through cleanly. */
export function entitledAtGo(def, me, world) {
  const k = me.k ?? 0;
  if (def.accel) return mergeEntitled(me, world);
  return atNode(world, world.actors, k).filter((a) => a.id !== me.id && !a.shadow && !a.player && a.route != null && (a.k ?? 0) === k && owesWay(def, me, world, a)).map((a) => a.id);
}

/* THE REACTIONS of one tick (slice 13), read on the world BEFORE the tick and the speeds of the world after it (the deceleration is the change in speed from
   one tick to the next, in the round's own tick). `react` is { entitled: [ids] | null, cars: { id: { run, top, fty, fb } } }: the ticks in a row slowing past REACT_AT, the
   speed the slowing began at, and whether the fault has been given. A driver counts only if entitled at GO AND while the sim's reason for slowing names the player; a
   tick it does not, the episode is over. Returns { found: [{ id, fty, fb }], react }: `fb` is a tick harder than HARSH_AT (forcedBrake, which implies failedToYield:
   one driver, one failedToYield, never two). */
/* TURN ORDER AT A STOP (Jay, 1 December): "Without any obstruction though, the first to arrive should always go first" -- and "if another driver arrived first but
   they are blocked by crossers, and your way is clear it doesn't harm anyone if you go ahead of them". A driver who stopped first has little speed to lose (one
   pulling away at a crawl slows by a fraction of REACT_LOSS), so here the turn itself is the fault, not a reaction: at GO, a driver the player owed the way, standing
   at a stop sign's line (stopped, not yet past it), whose way is clear with the player taken out of the world -- the sim's own openTo: its control, a crosswalk
   somebody holds, every other driver it must yield to. One blocked by crossers or another driver at GO is not counted. */
export function freeButForPlayer(a, me, world) {
  return openTo(a, { ...world, actors: world.actors.filter((x) => x.id !== me.id) }, a.caution);
}
export function outOfTurn(entitled, me, world) {
  const k = me.k ?? 0, L = world.course?.at[k]?.layout;
  if (!L) return [];
  const byId = new Map(world.actors.map((a) => [a.id, a]));
  return entitled.filter((id) => {
    const a = byId.get(id), q = a && L.paths[a.route];
    if (!q || a.stoppedAt == null || a.s > q.stopAt + 0.5) return false;
    return (L.place.control?.[q.from] ?? L.legs[q.from]?.control) === "stop" && freeButForPlayer(a, me, world);
  });
}

/* A REACTION COUNTS ONLY IF THE PLAYER ENTERED THEIR PATH (slice 17; Jay, 2 December: "a car in the second lane stomped on its brakes while I turned into the first lane cleanly. This
   driver is taking a precautionary move (rightfully perhaps) but at no time did my car actually enter their path and force the defensive action"). "Their path" is the sim's own
   geometry, crossing.js conflictOf, the table whyRelevant, stage.js and reason.js all read, never a second statement of it:
   1. the two movements conflict -- `conflictOf(L, a.route, me.route).b` is where along the PLAYER's path the shared region begins, and `conflictOf(L, me.route, a.route).clearOf` where along
      THEIR path they are out of it -- and the player's car has reached the region (me.s >= b) while the driver has not yet left it (a.s < clearOf): the driver was still approaching, or in, what
      the player had taken; or
   2. they share a lane: the same route, or the same exit (`to`) with the player already out of the box into it (me.s >= clearAt), the driver braking for the car now ahead of it.
   Otherwise the player never entered their path and nothing was forced on them. A MERGE round (`def.accel`) keeps its own rule (slice 14b: entitled are the target lane's cars level with or behind
   the player, and the player's body is in their lane by construction), and so does TURN ORDER AT A STOP (outOfTurn below): a turn is taken at the line, before any path is entered. [Jay] that the
   path must be entered; the geometry is the sim's. `me` is the player AFTER the tick, `a` the driver BEFORE it. */
export function enteredTheirPath(def, me, a, world) {
  if (def.accel) return true;
  const L = world.course?.at[me.k ?? 0]?.layout, p = L?.paths[me.route], q = L?.paths[a.route];
  if (!p || !q) return false;
  if (a.route === me.route) return me.s > a.s;
  const meet = conflictOf(L, a.route, me.route), back = conflictOf(L, me.route, a.route);
  if (meet && back && me.s >= meet.b && a.s < back.clearOf) return true;
  return p.to === q.to && me.s >= p.clearAt;
}

export function reactionsOf(prev, world, me, def, react, { reasonOf = namesPlayer } = {}) {
  const k = me.k ?? 0;
  const first = react.entitled == null;
  const entitled = react.entitled ?? entitledAtGo(def, prev.me, prev.world);
  const turn = first ? outOfTurn(entitled, prev.me, prev.world) : [];
  const after = new Map(world.actors.map((a) => [a.id, a])), next = { ...react.cars }, found = [];
  for (const a of atNode(prev.world, prev.world.actors, k)) {
    if (a.id === me.id || a.shadow || a.player || a.route == null || (a.k ?? 0) !== k || !entitled.includes(a.id)) continue;
    const b = after.get(a.id);
    if (!b) continue;
    const st = { run: 0, top: null, fty: false, fb: false, ...(next[a.id] ?? {}) };
    const decel = (a.v - b.v) / DT;
    const mine = decel > 0 && reasonOf(a, prev.me, prev.world) && enteredTheirPath(def, me, a, prev.world);
    let fty = false, fb = false;
    if (turn.includes(a.id)) fty = true;   // its turn, taken (above)
    if (mine) {
      st.run = decel > REACT_AT ? st.run + 1 : 0;
      st.top = st.top == null ? a.v : Math.max(st.top, a.v);
      if (!st.fty && (st.run * DT >= REACT_HOLD - EPS || st.top - b.v >= REACT_LOSS - EPS)) fty = true;
      if (!st.fb && decel > HARSH_AT) fb = true;
    } else { st.run = 0; st.top = null; }
    if (fb && !st.fty) fty = true;   // forcedBrake implies failedToYield, for this driver, once
    if (fty) st.fty = true;
    if (fb) st.fb = true;
    next[a.id] = st;
    if (fty || fb) found.push({ id: a.id, fty, fb });
  }
  return { found, react: { entitled, cars: next } };
}

/* WHO THE PLAYER IS HOLDING UP FROM THE BOX (slice 11), derived and never authored: the first cross-traffic car for which ALL THREE hold on this tick --
   1. the player's own light for its movement is red (playerLight, the call the sim's drivers obey);
   2. the way through is open by the sim's own rule for a sound driver (crossing.js blockedBy asked of every car at the node, as openTo asks it: nothing past its line in the region, the oncoming stopped or clear), so
      the car in the box may finish and nothing but its own waiting holds it;
   3. the car has a GREEN of its own (movementLight for ITS path), is not yet going, must wait for the player (crossing.js blockedBy, the question the sim asks of
      every driver) and is waiting or braking because of it (at rest, or slowing faster than IMPEDED_BRAKING over the tick).
   Only for a round frozen in the box (def.waitIn "box"), only while the car is still in the box; roundTick asks it only while the player is still waiting there
   (not once GO is given). Returns the car's id or null. `prev` and `now` are { me, world }. */
export function impededBy(prev, now) {
  const { me, world } = now, L = layoutOf(world, me), path = pathOf(world, me);
  if (!L?.signal || !path || me.k == null || !(me.s > path.stopAt && me.s < path.clearAt)) return null;
  if (playerLight(null, me, world) !== "red") return null;
  /* The way is open for the car in the box: the ONE reading (box.js wayOpenInBox), the same the openings and the GO read. */
  if (!wayOpenInBox(me, world)) return null;
  const mineBase = L.legs[path.from]?.base, live = world.lights?.[me.k]?.live ?? null;
  for (const a of atNode(world, world.actors, me.k)) {
    if (a.id === me.id || a.shadow || a.player || a.route == null || (a.k ?? 0) !== me.k || a.going) continue;
    const q = L.paths[a.route];
    if (!q || L.legs[q.from]?.base === mineBase) continue;
    if (movementLight(L.signal, L.legs[q.from]?.base, q.intent, world.t, live) !== "green") continue;
    if (!blockedBy(a, me, L, 1, world.t ?? 0, live)) continue;
    const before = prev.world.actors.find((x) => x.id === a.id);
    if (a.v < AT_REST || (before && (before.v - a.v) / DT > IMPEDED_BRAKING)) return a.id;
  }
  return null;
}

/* One tick. In `frozen` it does nothing (the screen does not call it) and returns `rs`. `held === false` while waiting is a release
   (a screen that reads the button's state each tick can pass it instead of calling `release`). The autopilot drives the car: `hold` in
   waiting, `go` once gone, `approach` while building. */
export function roundTick(rs, { held } = {}) {
  if (rs.phase === "frozen") return rs;
  if (rs.phase === "waiting" && held === false) rs = release(rs);
  const { def } = rs;
  const prev = { me: rs.me, world: rs.world };
  let me = rs.me, world = rs.world;
  /* A MERGE ROUND (slice 14b) cruises at the thumb's speed from the press, waiting or gone: only the lateral move and the indicator are the player's taps. */
  const phase = rs.phase === "waiting" ? (def.accel ? "go" : "hold") : rs.phase === "gone" ? "go" : "approach";
  const inp = autoInput(me, world, { task: def.task, phase, target: rs.target, stop: rs.stop, waitIn: def.waitIn, rolling: !!def.yieldLine, merge: def.accel && rs.phase !== "approach" ? { mergeAt: rs.decision.mergeAt, blinker: rs.decision.blinker || rs.decision.mergeAt != null } : null });
  me = stepDriver({ ...me, signal: inp.signal }, { steer: inp.steer, slider: inp.slider, assist: 0, power: inp.power }, world, DT);
  let w = step(withDriver(world, me));
  const c = playerContact(w, me);
  world = c.world;
  /* After the end the world and the car go on moving, so the player sees what happened, but nothing more is noticed or judged. */
  if (rs.end) {
    me = afterContact(me, c, world).me;
    world = withDriver(world, me);
    return { ...rs, me, world };
  }
  const { events: found, state } = detect(prev, { me, world, hit: c.hit, contact: c }, rs.ev);
  const events = found.slice();

  /* THE REACTIONS (slice 13): from GO until the player has cleared the box, per entitled driver the sim says is slowing for the player: failedToYield once
     (a reaction past REACT_AT / REACT_HOLD / REACT_LOSS), forcedBrake once on a tick harder than HARSH_AT, which implies it. */
  let react = rs.react ?? { entitled: null, cars: {} };
  /* THE MERGE'S OWN MOMENTS (slice 14b): the tick the car leaves the acceleration lane for the through lane (mergedAt), and the tick the sim FORCES it in at the lane's end
     (drive.js laneChange, `forcedIn`): that tick is ranOutOfLane. A forced car that never tapped MERGE is judged by the timing at that moment, as a GO would be. */
  let { mergedAt, ranOutAt, timing } = rs.decision;
  if (def.accel && rs.phase !== "approach" && me.k === rs.targetK) {
    if (mergedAt == null && laneOf(prev.me, prev.world) && !laneOf(me, world)) mergedAt = world.t;
    if (ranOutAt == null && (me.forcedIn ?? 0) > (prev.me.forcedIn ?? 0)) {
      ranOutAt = world.t;
      events.push({ id: "ranOutOfLane", t: world.t, severity: RAN_OUT_SEVERITY, praise: false });
      if (timing == null) timing = mergeTiming(world, rs.decision, world.t);
    }
  }
  if (rs.phase === "gone" && rs.decision.goAt != null && me.k === rs.targetK) {
    const pp = pathOf(world, me);
    if (def.accel ? (mergedAt == null || world.t - mergedAt <= MERGE_WATCH) : (pp && me.s < pp.clearAt)) {
      const r = reactionsOf(prev, world, me, def, react);
      react = r.react;
      for (const f of r.found) {
        if (f.fty) events.push({ id: "failedToYield", t: world.t, severity: FAILED_TO_YIELD, praise: false, by: f.id });
        if (f.fb) events.push({ id: "forcedBrake", t: world.t, severity: FORCED_BRAKE, praise: false, by: f.id });
      }
    }
  }

  /* IMPEDED FROM THE BOX (above): once, the first tick it is so, WHILE THE PLAYER IS STILL WAITING (holding) in the box. Jay's ruling is SITTING in the
     intersection after the light ends; once GO is given the car is driving out, and a cross driver whose green comes while it clears is waiting for a car
     that is leaving, which is the light working, not a fault. Before this (code review, 13 December) the check ran from the freeze to the end, and a GO on
     the amber faulted a car that was moving at 6 m/s and 2 m from clear (arterial-left seed 68): 0 stars. tools/verify-reviewfixes.mjs section 1 holds it. */
  if (def.waitIn === "box" && rs.phase === "waiting" && !rs.events.some((e) => e.id === "impededFromBox")) {
    const by = impededBy(prev, { me, world });
    if (by) events.push({ id: "impededFromBox", t: world.t, severity: IMPEDED_SEVERITY, praise: false, by });
  }

  /* THE TURN MADE, and FAILED TO YIELD: on the tick the line is crossed at the round's own intersection (events.js's own test). */
  let { made, crossedAt, launch } = rs.decision;
  const path = pathOf(world, me), pPath = pathOf(prev.world, prev.me);
  const sameApproach = me.k === rs.targetK && (prev.me.k ?? 0) === (me.k ?? 0) && path && pPath && pPath.from === path.from;
  /* THE PULL-AWAY FROM THE LINE: the last one before the crossing, and whether a sound driver standing there had an opening. */
  if (sameApproach && made == null && (prev.me.v ?? 0) < AT_REST && (me.v ?? 0) >= AT_REST && prev.me.s <= path.stopAt && path.stopAt - prev.me.s < LAUNCH_SPAN) {
    const sound = { ...prev.me, caution: 1 }, open = openTo(sound, prev.world, 1);
    launch = { t: world.t, open, byStop: !open && waitingByStop(sound, prev.world) };
  }
  /* A BOX ROUND (slice 11) crosses its line on the way in, before the freeze, where nothing is the player's: its "crossing" is the GO, the first tick the
     car moves under the player's hand, from the box point. The questions are the same ones asked at that moment (below). */
  const crossed = def.accel ? false : def.waitIn === "box" ? sameApproach && rs.phase === "gone" : sameApproach && prev.me.s <= path.stopAt && me.s > path.stopAt;
  if (crossed && made == null) {
    made = path.intent; crossedAt = world.t;
    /* NO FAILED TO YIELD HERE (slice 13). Slices 1 to 12 read it at this tick, from the way having been shut at the pull-away or the entry (openFor); it is now
       an ENTITLED driver's REACTION between GO and the box cleared (reactionsOf, above), so a gap nobody has to answer is threaded. The pull-away (`launch`) is
       still recorded: the decision frame and the launch checks read it. */
  }

  me = afterContact(me, c, world).me;
  world = withDriver(world, me);

  /* THE HAZARD (slice 8): a person the SIM sent onto a crosswalk the player's route crosses, after the player cleared its stop line. Recorded once, at
     the tick they stepped off; then whether the car came to rest short of them, and whether they are still crossing. Nothing here moves anybody. */
  const p2 = pathOf(world, me);
  const bands = p2 ? bandsAhead(world, me.k ?? 0, p2) : [];
  let hazard = rs.decision.hazard;
  const crossing = (world.peds ?? []).filter((q) => q.state === "crossing" && bands.some((b) => b.cw.i === q.cw));
  /* STILL IN THE WAY: crossing, and the player's tail not yet past the far edge of the paint. One who stays out on the paint after the car has gone by
     (the sim lets a person wait for a car that is not going to move) is nothing the player can still hit, and does not hold the round open. */
  const inWay = crossing.filter((q) => { const b = bands.find((x) => x.cw.i === q.cw); return me.s - lenOf(me) / 2 < b.s + (b.cw.to - b.cw.from) / 2; });
  if (!hazard && crossedAt != null && rs.phase === "gone") {
    const was = new Map((prev.world.peds ?? []).map((q) => [q.id, q.state]));
    /* ...and only while the player's nose is still short of the paint: somebody who steps off behind the car is not in its way. */
    const q = crossing.find((x) => { const b = bands.find((y) => y.cw.i === x.cw); return was.get(x.id) !== "crossing" && me.s + lenOf(me) / 2 < b.s - (b.cw.to - b.cw.from) / 2; });
    if (q) hazard = { id: q.id, cw: q.cw, stepAt: world.t, stopAt: null, restShort: false, struck: false };
  }
  if (hazard) {
    const b = bands.find((x) => x.cw.i === hazard.cw);
    const short = !!b && me.v < AT_REST && me.s + lenOf(me) / 2 < b.s;   // short of the line the person crosses on: the crosswalk's middle
    const struck = hazard.struck || !!c.fresh?.some((f) => f.kind === "person");
    if ((short && !hazard.restShort) || struck !== hazard.struck) hazard = { ...hazard, restShort: hazard.restShort || short, struck };
    if (short && hazard.restSince == null) hazard = { ...hazard, restSince: world.t };
    if (!short && hazard.restSince != null) hazard = { ...hazard, restSince: null };
  }
  /* A hazard round is not over while somebody is still crossing the player's path, and runs HAZARD_REACH along the exit; one that ends with the
     person clear and the car at rest short of where they crossed ends there. */
  const reach = def.hazard ? HAZARD_REACH : CLEAR_BY, clearOfIt = !def.hazard || inWay.length === 0;

  /* THE END: the first of these. The time is counted from the freeze, and not at all while the decision point is being built. */
  let end = null;
  if (def.accel ? mergedAt != null && world.t - mergedAt >= MERGE_WATCH : crossedAt != null && clearOfIt && ((me.k === rs.targetK && p2 && me.s >= p2.clearAt + reach) || me.k !== rs.targetK)) end = { why: "through" };
  else if (def.hazard && hazard?.restShort && !hazard.struck && me.v < AT_REST && (inWay.length === 0 || (hazard.restSince != null && world.t - hazard.restSince >= HAZARD_HOLD))) end = { why: "through" };
  else if (c.fresh?.some((f) => f.kind === "person" || f.atFault)) end = { why: "contact" };
  else if (me.atEdge) end = { why: "edge" };
  else if (rs.decision.decideAt != null && world.t - rs.decision.decideAt > TIME_CAP) end = { why: "time" };

  let next = { ...rs, me, world, ev: state, events: [...rs.events, ...events], decision: { ...rs.decision, made, crossedAt, launch, hazard, ...(def.accel ? { mergedAt, ranOutAt, timing } : {}) }, react, end };
  /* The openings are kept from the freeze until the car is released. */
  if (next.phase === "waiting") next = trackOpenings(next);
  return next;
}

/* The stars the TIMING alone earns. */
export function timingStars(t) {
  if (!t) return 3;
  if (t.kind === "early" && !t.missedGap) return 3;   // going early is not a timing fault; what it did to the traffic is the verdict's (forcedBrake, failedToYield, contact)
  const d = t.kind === "early" ? t.sinceOpening : t.delay;   // an early GO after a missed gap is late by the clock of the opening it let pass (timingOf)
  return d <= STARS_AT[0] + EPS ? 3 : d <= STARS_AT[1] + EPS ? 2 : 1;
}

/* The verdict. Each id appears once, with a count. */
export function verdictOf(rs) {
  const { def } = rs;
  const faults = [], praise = [], notes = [];
  const bump = (list, e, words) => {
    const at = list.find((x) => x.id === e.id);
    if (at) { at.count++; return; }
    list.push({ id: e.id, count: 1, ...(e.severity != null && !e.praise ? { severity: e.severity } : {}), words });
  };
  for (const e of rs.events) {
    /* Waiting is the TIMING verdict's (undueDelay, below): the sim's own dawdling detector would say it a second time. */
    if (e.id === "dawdling" && rs.decision.timing) continue;
    if (e.praise) { const w = praiseWords(e.id); if (w) bump(praise, e, w); }
    else if (e.noFault) bump(notes, e, faultWords(e.id));
    else bump(faults, { ...e, severity: e.severity ?? TRIGGERS[e.id]?.severity ?? 1 }, faultWords(e.id));
  }
  /* The other turn than the one asked. */
  const D = rs.decision;
  if (D.made != null && D.made !== def.task) faults.push({ id: "wrongTurn", count: 1, severity: WRONG_TURN, words: faultWords("wrongTurn") });
  /* THE MERGE'S SIGNAL (slice 14b): the indicator on at least SIGNAL_LEAD s (events.js, the established 2 s [Jay]) before the move begins. None at all is noSignal; under it, lateSignal. */
  if (def.accel && D.mergeAt != null) {
    if (D.lead == null) faults.push({ id: "noSignal", count: 1, severity: TRIGGERS.noSignal.severity, words: faultWords("noSignalMerge") });
    else if (D.lead < SIGNAL_LEAD - EPS) faults.push({ id: "lateSignal", count: 1, severity: TRIGGERS.lateSignal.severity, words: faultWords("lateSignalMerge") });
  }
  /* THE TIMING, once the player has let go. */
  const t = D.timing ?? null;
  const delay = t?.kind === "inside" ? t.delay : t?.missedGap ? t.sinceOpening : null;
  const tStars = timingStars(t);
  if (delay != null && delay >= UNDUE - EPS) faults.push({ id: "undueDelay", count: 1, severity: UNDUE_SEVERITY, words: faultWords("undueDelay") });
  /* THREADED: went before the first opening and nobody had to answer it: no forced braking, no failure to yield, no contact. */
  /* PRAISE ONLY ON A CLEAN ROUND (code review, 13 December): "Threaded the needle" stood beside "You entered the intersection on a red light", and "Right on time" beside a
     fault, on a card that scored 0 [M: 26 times on arterial-arrow]. Either praise now needs a round with no fault at all; the notes (missedGap) are not faults.
     tools/verify-reviewfixes.mjs section 4 holds it. */
  const clean = faults.length === 0;
  if (clean && t?.kind === "early" && !t.missedGap && rs.end?.why === "through" && praiseWords("threaded")) praise.push({ id: "threaded", count: 1, words: praiseWords("threaded") });
  if (t?.missedGap) notes.push({ id: "missedGap", count: 1, words: faultWords("missedGap") });
  /* THE HAZARD'S VERDICT (slice 8): a strike is the sim's own struckPerson (stars 0 below: the round ends in contact); a stop short of the person is
     the praise, whatever the reaction time, which is information and not a fault [invented, for Jay]. The reaction runs from the tick the person
     stepped off to the tick STOP (or the target 0) was asked for [M per round]; null when it was not asked after the step. */
  const H = D.hazard ?? null;
  const reaction = H && H.stopAt != null ? H.stopAt - H.stepAt : null;
  if (H && H.restShort && !H.struck && praiseWords("stoppedInTime")) praise.push({ id: "stoppedInTime", count: 1, words: praiseWords("stoppedInTime") });
  const worst = faults.reduce((m, f) => Math.max(m, f.severity), 0);
  /* STARS, one table, all [invented] until Jay rules: the LOWER of the fault table and the timing's. */
  const through = rs.end?.why === "through";
  const byFaults = !through || worst >= 5 ? 0 : worst >= 3 ? 1 : worst >= 1 ? 2 : 3;
  const stars = Math.min(byFaults, tStars);
  if (clean && through && tStars === 3 && t?.kind === "inside" && praiseWords("quick")) praise.push({ id: "quick", count: 1, words: praiseWords("quick") });
  return { stars, why: rs.end?.why ?? null, faults, praise, notes, made: D.made, task: def.task, delay, timingStars: t ? tStars : null, openAtFreeze: !!D.openings?.[0] && D.openings[0].from === D.decideAt, hazard: H ? { stepAt: H.stepAt, reaction, stoppedShort: H.restShort, struck: H.struck } : null };
}
