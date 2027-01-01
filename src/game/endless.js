/* =====================================================================
   ENDLESS (slice 22; Jay, 3 December 2026): "reintroduce the endless highway, as a game mode about 'swimming' in traffic rather than necessarily legal driving. Players drive and traffic gets more and more
   difficult to swim through until they crash." Pure, no React: a check in Node builds the same run the screen does.

   THE ROAD is the sim's own endless loop (map/samples.js `testLoop`: one carriageway of three lanes round a stadium, four interchanges, traffic that comes up the on-ramps and leaves by the off-ramps, shaped
   around the player by sim/shaping.js), started on its first slip road as the loop's own section does. Nothing in src/sim, core, iso or map is changed.

   NO FAULTS, NO INSTRUCTIONS, NO LIMIT GRADING: the stalk still works and still makes the traffic's courtesy possible; the run ends at the first contact with anything, or when the car leaves the paved road
   [invented, for Jay]. The score is the distance driven.

   ESCALATION, EVERY WAVE_S s OF DRIVING [invented, for Jay]: the three levers are the world's own live fields and nothing else: `target` (the cars shaping holds around the player: sim/shaping.js reads it every
   tick), `skill` (the traffic skill dial: sim/skill.js redraws everybody from their own seed when it moves), `trucks` (the share of new arrivals and placed cars that are trucks: crossing.js reads it at each draw).
   Worse drivers sit closer, change lanes tighter and brake later by the sim's own axes; nothing is scripted.
   ===================================================================== */
import { testLoop } from "../map/samples.js";
import { step, DT } from "../sim/crossing.js";
import { GRIP, yawRateFor } from "../sim/player.js";
import { stepDriver, withDriver, driverPose } from "../sim/drive.js";
import { afterContact } from "../sim/contact.js";
import { playerContact, worldFor, pacerStep, ROLL } from "../sim/scene.js";
import { limitAt, exitAlong, approachAlong } from "../sim/graph.js";
import { paceOf, fairLimit } from "./pace.js";
import { placePlayer, roadEdges, shoulderOn } from "../sim/drive.js";
import { placeOf, laneIndexOf } from "../sim/placement.js";
import { lenOf } from "../sim/traffic.js";
import { pavedAt } from "../sim/surface.js";
import { sceneArgs } from "./round.js";
import { ASSIST_LOW } from "./highway.js";
import { LANE } from "../map/format.js";
import { DEFAULT_MERGE_TOLERANCE } from "../sim/lanechange.js";
import { zoomFor, LEAD_MAX } from "../iso/chase.js";
import { groundAt, CENTRE_Y } from "../iso/freecam.js";
import { CARS, DEFAULT_CAR, inputsOf, driveAt, scoreKeyOf, isRig, carIn } from "./cars.js";
import { weatherOf, skyAt, mixWeather, roadSky, backSky } from "./conditions.js";
import { slideOf, fitOf, TIRE_IDS } from "./tires.js";
import { newHandling, stepHandling } from "./drivetrain.js";
import { throttleOf } from "./sound.js";
import { withRig } from "../sim/rig.js";
import { placeOn, anyPlace, middleOf, shareAt } from "../sim/bare.js";
import { lateralOf } from "../sim/lanechange.js";
import { TRACKS, bestLine, trackStep, packedUnder, holdOf, easeHold, gaugeOf, marked, print, scrapedOf } from "../sim/tracks.js";
import { newChainState, chainObserve, chainStep, pointsText } from "./chain.js";
import { chainOf, carsOf, metresOf, winsOf } from "./stopplay.js";
import { lowSightFor, hazeAt } from "./lowcam.js";
import { slideWrecks } from "../sim/wreck.js";
import { hotTick, HOT } from "./hothead.js";
import { swimTick } from "./swim.js";
import { plowTick } from "./plow.js";
import { withStations, newStop, stationOn, bankIt, pullIn, gasAhead } from "./station.js";
import { climbTick, newClimb, CLIMB, groupOf } from "./climb.js";
import { tonightTick } from "./tonight.js";
import { raceTick, newRaceState, raceOff, raceWait, raceArrive, RACE } from "./race.js";
import { sectionsLoop, sectionShoulders, sectionsStartRoad, sectionOfRoad, lanesOfSection, START_SECTION, zonesOf, layoutOf, CLASSIC, LAP, uOf } from "./sections.js";
import { KINDS, EXTRAS, TEMPO, SIDE_BASE, isSnowy, weatherOn, kindOf, sideOf, DRIVERS, payOf, isSide, cardOf, exitOf } from "./sideroads.js";
import { trapsOn, bayOf } from "./traps.js";
import { newPolice, policeTick, POLICE } from "./police.js";
import { potholes, holeHits, JOLT_DV } from "./potholes.js";
import { bankOf } from "./bank.js";

/* ------------------------------------------------------------------ the knobs, each marked */

/* A wave is this long (s) of driving [invented, for Jay: the spec's]. */
export const WAVE_S = 30;
/* Wave 1 is the Easy highway's: 30 cars (highway.js HIGHWAY_LEVELS.easy), its trucks 0.1, the dial at 0. The cars rise STEP_CARS a wave to CAP_CARS [invented, for Jay; the cap is measured: tools/measure/endless-cap.mjs]. */
export const START_CARS = 30, STEP_CARS = 3;
/* The cap: what the phone can draw is Jay's phone reading [unread]. In the 800 m window below the swimmer's world held 93% of a target of 60 over 180 s on seeds 1-8 [M, tools/scratch/endless-met.mjs, 4 December]. It arrives at wave 11. */
export const CAP_CARS = 60;
/* THE WINDOW (4 December; Jay: "Drove 5km and still saw maybe 10 cars total. Every endless run should start with some traffic ahead of you"). Slice 22 kept shaping's 1500 m ahead and 600 m behind, narrowing toward 700:
   30 cars over 2.1 km of a three-lane road left 2 to 5 within 300 m of the player, and runs that opened with nobody within 100 m for 90 s [M, tools/scratch/endless-where.mjs and endless-met.mjs, seeds 1-8].
   So the window is fixed and tight, WINDOW_AHEAD m ahead and WINDOW_BEHIND m behind [invented, for Jay], and the cars added each wave make it denser. Measured over 180 s, seeds 1-8, the swimmer
   [M, tools/scratch/endless-met.mjs]: as slice 22 shipped, 2.7 cars met a minute (within 30 m) and longest stretches with no car within 100 m of 0 to 91 s; with this window, SIGHT_GAME and fast cars placed
   behind, 5.1 a minute and 0 to 9 s. */
export const WINDOW_AHEAD = 500, WINDOW_BEHIND = 300;
/* OUT OF SIGHT ON THIS SCREEN: the game's chase camera has no zoom-out, so it shows at most 183 m from the car on any phone or tablet held either way, against the map screen's 400 m (sim/shaping.js SIGHT)
   [D: zoomFor at LEAD_MAX with no zoom-out, the screens verify-shaping lists; held in tools/verify-endless.mjs]. A car is placed farther than SIGHT_GAME, and never on screen. The 3D look is an orthographic
   camera with the same projection (three/view.js), so the same bound holds. */
/* SLICE 25: the camera now widens with speed (endlessZoom below), so the screen's widest is the fastest car's at its top, and SIGHT_GAME is that, rounded up to 5 m [D: endlessZoom at each car's top over the screens below]. */
export const VIEW_S = 2.5;   // s of road ahead the camera shows at the car's speed, at least [invented, for Jay: the spec's]
/* Ground distance from the car to the top-centre of the screen, m, at zoom k and lead `lead` (the chase camera's own anchor: iso/freecam.js groundAt). */
export function viewAhead(w, h, k, lead = LEAD_MAX) {
  const cam = { x: 0, y: 0, k, rot: 0 }, canvas = { w, h }, me = groundAt(cam, canvas, w / 2, h * CENTRE_Y + 0.707 * k * lead), top = groundAt(cam, canvas, w / 2, 0);
  return Math.hypot(top.x - me.x, top.y - me.y);
}
/* THE ENDLESS CAMERA'S ZOOM: the chase zoom (iso/chase.js zoomFor), widened until the road ahead is at least VIEW_S seconds at the car's speed v. The game's own, in src/game only: no sim or iso file is changed. At the old zoom the view ahead
   was 119 m, 1.7 s at 250 km/h and 2.3 s at 190 [M, tools/verify-endless.mjs section 11]. Never narrower than the chase zoom: below about 171 km/h the old zoom already shows VIEW_S. */
export function endlessZoom(w, h, lead, k0, v, need = VIEW_S * Math.max(0, v)) {   // `need`: the road ahead to show, m (viewPast, for a car past its top)
  if (viewAhead(w, h, k0, lead) >= need) return k0;
  let lo = k0 * 0.1, hi = k0;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (viewAhead(w, h, mid, lead) < need) hi = mid; else lo = mid; }
  return lo;
}
/* PAST THE TOP, DOWNHILL (cars.js `down`; Jay, 23 December): the road ahead the top-down camera shows a car going faster than its top. VIEW_S seconds of it is less than a car needs to stop there, so the view opens from what it is
   at the top to the stop on the steepest hill at `down` (lowcam.js hazeAt, the low camera's own bar), all of it by a third of the way there [invented: evenly, the slowest cars were a metre short just past the top], over PILL_CLEAR, the share of the view the distance pill leaves on the narrowest screen. At or below the top, VIEW_S as ever. */
export const PILL_CLEAR = 0.78;   // [M: slice29-check.mjs topCentreAt over the view asked for is 0.78 to 0.87 past the cars' tops; the least of them]
export function viewPast(id, car, v) {
  if (!car || v <= car.top) return VIEW_S * Math.max(0, v);
  const at = Math.max(VIEW_FLOOR, VIEW_S * car.top), end = Math.max(VIEW_S * car.down, hazeAt(id, null, car, car.down).start / PILL_CLEAR);
  return at + Math.min(1, (3 * (v - car.top)) / (car.down - car.top)) * (end - at);
}
export const VIEW_FLOOR = 119;   // m the chase zoom shows with no widening [M, tools/verify-endless.mjs section 11]
const SCREENS = [[360, 780], [393, 851], [412, 915], [430, 932], [768, 1024], [820, 1180], [1024, 1366]];   // the screens verify-shaping lists, held either way
/* The farthest ground point a screen corner shows from the car, over the screens, with the camera at the zoom the game gives a car at speed v. */
export function sightAt(v, need) {
  let widest = 0;
  for (const [a, b] of SCREENS) for (const [w, h] of [[a, b], [b, a]]) {
    const k = endlessZoom(w, h, LEAD_MAX, zoomFor(w, h, LEAD_MAX), v, need), cam = { x: 0, y: 0, k, rot: 0 }, canvas = { w, h }, me = groundAt(cam, canvas, w / 2, h * CENTRE_Y + 0.707 * k * LEAD_MAX);
    for (const [px, py] of [[0, 0], [w, 0], [0, h], [w, h]]) { const g = groundAt(cam, canvas, px, py); widest = Math.max(widest, Math.hypot(g.x - me.x, g.y - me.y)); }
  }
  return widest;
}
/* Each car's own: the camera at ITS top (a slower car never has the camera wider). SIGHT_GAME is the widest of them, the Hyper car's; a run places beyond its own car's, so the Hyper car's 340 km/h view does not push the slower cars' traffic out. */
/* never under today's 200 (the constant SIGHT_GAME was before this slice): the Sedan's own camera is 185 m, and placing its traffic 15 m nearer than today's made the swimmer hold 8.0 km/h over the traffic where today's 200 held 10.9 [M, controlled comparison on the same ten seeds, 4 December]. */
export const SIGHT_TODAY = 200;
export const sightFor = (id, car = id == null ? null : CARS[id]) => (id == null ? SIGHT_TODAY : Math.max(SIGHT_TODAY, Math.ceil(sightAt(car.top) / 5) * 5));   // null: today's car, today's 200 m
/* The same past the car's top (viewPast): what the corners show at `down`, the widest a descent opens the camera. A run places beyond it only while the car is past its top (enTick), so at or below it every run's traffic is as it was. */
const pasts = new Map();
export function sightPast(id, car = CARS[id]) {
  const ck = `${id}|${car.top}|${car.brake}`;
  if (!pasts.has(ck)) pasts.set(ck, Math.max(sightFor(id, car), Math.ceil(sightAt(car.down, viewPast(id, car, car.down)) / 5) * 5));
  return pasts.get(ck);
}
export const SIGHT_GAME = Math.max(...Object.keys(CARS).map((id) => sightFor(id)));
/* BEFORE THE FIRST FRAME the run is filled around the player: START_PREROLL s of the shaped world with the car rolling at 95% of the limit (scene.js pacerStep), placing cars as near as START_SIGHT
   [invented, for Jay], since nothing is on screen yet; then the player is cleared by verify-start's rule (drive.js placePlayer) and the screen's own SIGHT_GAME holds from the first frame. */
export const START_PREROLL = 8, START_SIGHT = 40;
/* The dial steps SKILL_STEP a wave, down to slice 19's Hard (-0.45) and one step past it [invented: the spec's]. */
export const SKILL_STEP = 0.05, SKILL_FLOOR = -0.5;
/* ON A LAP WITH SIDE ROADS THE DIAL IS EASED: a side road's drivers are far from the wave's, and every driver in view is redrawn when the dial moves (sim/skill.js), which shifts a car up to 0.38 m sideways in one tick over 0.8 of
   it [M, 23 December, seeds 1 to 3]. So it goes a wave's own step at a time, one every SKILL_EVERY s, about 4 s from one road's drivers to another's [invented]. */
export const SKILL_EVERY = 0.25;
/* The trucks' share rises TRUCK_STEP a wave from 0.1 (Easy's) to at most 0.3 [invented: the spec's]. */
export const START_TRUCKS = 0.1, TRUCK_STEP = 0.02, TRUCK_CAP = 0.3;
export const BEST_KEY = scoreKeyOf(DEFAULT_CAR);   // the best SCORE of the default car, through src/storage.js (slice 31: the best is the score, each car its own, cars.js scoreKeyOf)

/* THE HORN THAT CLEARS THE ROAD (slice 27; Jay, 8 December: "We need to find a way to allow the user to clear up the road (power up? Horn working a few times a minute?)"). HORN_MAX charges to start, one back every HORN_EVERY s,
   a honk spends one and is aimed at the car directly ahead in the player's lane within HORN_RANGE m; with no such car it still sounds and spends nothing [invented, for Jay]. What the honked driver does is the sim's
   (world.hornYield; sim/makeway.js): every one who has heard it speeds up and pushes into the next lane, fast [Jay, 26 December 2026], and a poor driver may overreact and crash. */
export const HORN_MAX = 3, HORN_EVERY = 20, HORN_RANGE = 80;
/* The car directly ahead in the player's lane and its clear road, within HORN_RANGE; null if none. The sim's own lane index (placement.js), as headwayOf reads it, without headwayOf's five-second cut. */
export function hornTargetOf(world, me) {
  const at = placeOf(world.course, me.k ?? 0, me.route, me.s);
  if (!at) return null;
  let best = null;
  for (const e of laneIndexOf(world).get(at.lane) ?? []) {
    if (e.a.id === me.id || e.a.shadowOf === me.id || e.c <= at.c) continue;
    const clear = e.c - at.c - lenOf(me) / 2 - lenOf(e.a) / 2;
    if (clear >= 0 && clear <= HORN_RANGE && (!best || clear < best.clear)) best = { id: e.a.id, clear };
  }
  return best;
}
/* One tick of the charges: a press at a target spends one (and sounds only with one to spend), a press at nobody sounds and spends none, and one comes back each HORN_EVERY s of running short, never above HORN_MAX. */
export function hornTick(h, dt, pressed, target) {
  let { n, acc } = h, honk = false;
  if (pressed && (!target || n > 0)) { honk = true; if (target) n--; }
  if (n < HORN_MAX) { acc += dt; if (acc >= HORN_EVERY - 1e-9) { n++; acc = 0; } } else acc = 0;
  return { h: { n, acc }, honk };
}

const round3 = (v) => Math.round(v * 1000) / 1000;
/* Wave number (1-based) after `t` s of driving. */
export const waveAt = (t) => 1 + Math.floor(Math.max(0, t) / WAVE_S);
/* The three levers at a wave. `lanes`: the lane sections' road (sections.js) has 2 to 7 lanes where these numbers were set on the loop's 3, so the cars scale with the lanes, the same cars to a lane as
   the 3-lane road at that wave, never above CAP_CARS [invented, for Jay: a narrow section as busy a lane as a wide one, so the width is what changes; the cap is the phone's, unread]. */
export const BASE_LANES = 3;
export function levelOf(wave, lanes = BASE_LANES) {
  const n = Math.max(0, wave - 1);
  return {
    target: Math.min(CAP_CARS, Math.round(((START_CARS + STEP_CARS * n) * lanes) / BASE_LANES)),
    skill: round3(Math.max(SKILL_FLOOR, -SKILL_STEP * n)) || 0,
    trucks: round3(Math.min(TRUCK_CAP, START_TRUCKS + TRUCK_STEP * n)),
    ahead: WINDOW_AHEAD,
  };
}

/* The levers at a wave in section `sec` of a layout (null: the old loop's three lanes): levelOf's, and on a side road (sideroads.js) that road's own trucks, its busier traffic and its drivers' skill in place of the wave's. */
export function levelHere(wave, sec, lay = CLASSIC) {
  const L = levelOf(wave, sec == null ? BASE_LANES : lanesOfSection(sec, lay)), K = kindOf(sec, lay);
  if (!K) return L;
  return { ...L, target: Math.min(CAP_CARS, Math.round(L.target * K.busy)), skill: DRIVERS[sideOf(sec, lay).drivers].skill, trucks: K.trucks };
}

/* ------------------------------------------------------------------ the map and the run */

/* THE SHOULDER, IN PATCHES (map/shoulder.js has Jay's two messages: 14 December, a shoulder to pass on when the lanes are all occupied, "This isn't a penalty for now"; then, having driven the
   first one, a 3.6 m shoulder the whole way round: "This ends up just feeling like a completely free lane to drive in, needs to be narrower and maybe less constant, or alternate which shoulder has
   space. The idea is that it will sometimes be there to bail out the player but they shouldn't rely on it").

   So: ten patches round the 10.4 km loop, about a third of it, with two pieces left bare [invented, for Jay], taking turns right and left of the lanes, each SHOULDER m wide and opening and closing over SHOULDER_TAPER m.
   Between them there is none, and a car still out there when one closes runs off the road, which ends the run as it always has. It is no lane: the traffic never drives on it, and a car wholly on it is
   in nobody's lane (sim/drive.js onShoulder). On it there is no fault and no loss of speed.
   SHOULDER: the rig's 2.6 m cab fits with 10 cm either side, a car with room [invented, for Jay: Ontario's freeways pave 2.5 to 3 m right and less on the left]. SHOULDER_TAPER: long enough to
   see it coming at 100 km/h, about two seconds [invented]. Placed by the loop's own layout (map/samples.js testLoop, eight pieces between its interchanges): the right side stays clear of the first
   500 m after an entrance, where the acceleration lane is and the joining traffic shares the road's edge, and of the last 400 m before an exit, where the leaving traffic slows across it; the left side
   has no ramps and goes anywhere. Metres along each piece's centreline. */
export const SHOULDER = 2.8;
export const SHOULDER_TAPER = 60;
export const SHOULDER_PATCHES = {
  /* 700 m from an exit to the next entrance */
  "loop-0": [["right", 180, 520]],
  /* 1050 m from an entrance to an exit */
  "loop-1": [["left", 250, 600]],
  "loop-2": [],
  /* 2735 m, the far bend in it */
  "loop-3": [["right", 650, 1000], ["left", 1500, 1850], ["right", 1950, 2300]],
  "loop-4": [["left", 150, 500]],
  "loop-5": [],
  "loop-6": [["right", 180, 520]],
  /* the near bend */
  "loop-7": [["left", 600, 950], ["right", 1450, 1800], ["left", 1950, 2300]],
};
/* The loop with its trucks at `trucks`, shaped around the player, and its shoulder patches (the ramps have none). `sections`: the lane sections' loop (sections.js) and its own patches. */
/* `lay`: the lane sections' layout (sections.js layoutOf: a different road every run); absent, the classic lap. */
export function endlessMap(trucks = START_TRUCKS, { sections = false, lay = CLASSIC } = {}) {
  const m = sections ? sectionsLoop(lay) : testLoop(), patches = sections ? sectionShoulders(lay) : SHOULDER_PATCHES;
  const shoulder = (id) => (patches[id] ?? []).map(([side, from, to]) => ({ side, from, to, width: SHOULDER, taper: SHOULDER_TAPER }));
  const bays = new Map(); if (sections) for (const t of trapsOn(m, lay)) bays.set(t.road, [...(bays.get(t.road) ?? []), bayOf(t)]);   // the wide shoulders the police stand on (traps.js)
  const edged = (r) => { const own = shoulder(r.id), more = bays.get(r.id) ?? []; return own.length || more.length ? { ...r, shoulder: [...(own.length ? own : r.shoulder ?? []), ...more] } : r; };
  return { ...m, id: sections ? "game-endless-sections" : "game-endless", name: "Endless", sections: [], roads: m.roads.map(edged), traffic: { ...m.traffic, trucks, shape: true } };
}
/* The run starts ON THE MAIN LINE (4 December: "every endless run should start with some traffic ahead of you"), as the highway round does since slice 23, not on a slip road at 36 km/h. */
export const startRoad = () => "loop-1";

export function endlessType({ sections = false, lay = CLASSIC } = {}) {
  return { id: "endless", title: "Endless", task: "endless", endless: true, map: () => endlessMap(START_TRUCKS, { sections, lay }), start: { road: sections ? sectionsStartRoad(lay) : startRoad(), end: "end" }, skill: 0, cars: START_CARS, ...(sections ? { sections: true } : {}) };
}

/* IN A WORK ZONE (sections.js ZONES): the road under the car, read as sectionNow reads it, is one of a zone's roads (a split road keeps its id's start, "#a" / "#b"). */
export function inWorkZone(es, me) {
  const L = es.world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route], id = String((p ? L.legs[me.s > p.clearAt ? p.to : p.from]?.road : null) ?? "").split("#")[0];
  return (es.workZones ?? []).some((z) => z.roads.includes(id));
}

/* THE SECTION THE PLAYER IS IN (sections.js), read off the road under the car as onPaved reads it: the leg the path leaves until the box is cleared, the one it joins after. Null on a ramp or off the lane sections' loop. */
export const OVER_S = 8;   // s after driving on to a side road, or off one, in which the next change of section is no new wave [invented]
export function sectionNow(world, me) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route];
  if (!p) return null;
  return sectionOfRoad(L.legs[me.s > p.clearAt ? p.to : p.from]?.road);
}

/* WHERE A RUN WITH SIDE ROADS STARTS: in the rightmost lane that stays on the highway at the first exits (sideroads.js), so whoever only drives on stays on it, and a side road is always chosen. */
function stayLane(me, course, lay) {
  const L = course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route], from = p && L.legs[p.from], n = lay.sides.findIndex((s, i) => i && s.exits), off = lay.sides.slice(0, n < 0 ? 1 : n).reduce((a, s) => a + KINDS[s.kind].lanes, 0);
  const at = from && Object.entries(L.paths).find(([, q]) => String(L.legs[q.from].road) === String(from.road) && L.legs[q.from].lane === from.lanes - 1 - off && !isSide(sectionOfRoad(L.legs[q.to].road)));
  return at ? { ...me, route: at[0] } : me;
}

/* The world and the player: worldFor with no pre-roll of its own, the run's fields set, then the run's own pre-roll (START_PREROLL, cars placed as near as START_SIGHT), the player cleared, and SIGHT_GAME from there. */
/* `sections`: the lane sections' road (sections.js, Jay 16 December), where each section the player drives into is the next wave. */
/* `limit` (s, or null): THE TEST DRIVE (unlocks.js): the run ends on its own after that much driving, with why "time". Absent, the run is exactly as before. */
/* `pace` (pace.js; Jay, 16 December): points need pace, and flat out pays more. Absent, a metre is a metre, as before. */
/* `reckless` (hothead.js; Jay, 16 December): reckless drivers from wave 2, and every wreck slides and spins while the run is on (sim/wreck.js), not only after it ends. Absent, the run is exactly as before. */
/* `swim` (swim.js; Jay, 23 December): drivers who swim as the player does, wherever there are reckless ones; false leaves them out, for a check of something else. */
/* `race` (race.js; Jay, 16 and 17 December): from wave 3 a named challenger comes past the player and races them. Absent, the run is exactly as before. */
/* `cond` (conditions.js conditionsFor, or null): THE RUN'S CONDITIONS, { time, season, weather } (Jay, 17 December: the road follows the real date and time). The weather reaches the traffic (world.weather, sim/traffic.js
   inWeather, from before the pre-roll) and the player's car (enTick, cars.js carIn); the time and season are the picture's (HighwayRun.js). Absent, the run is exactly as before. */
/* `spec`: the car as driven when it is upgraded (upgrades.js tunedCar), kept on the run as `spec`; a stock car's run carries none and is exactly what it was. */
/* `vary` (sections.js layoutOf; Jay, 20 December: "I'd definitely like the highway to vary between runs"): on the lane sections' road, the lap is the one the run's seed draws, kept on the run as `lay`; absent, the classic lap, exactly as before. */
/* `sides` (sideroads.js; Jay, 23 December: "Choose your road"): the lap has side roads to choose, one on each straight; only with `vary`. Absent, the run is exactly as before. */
/* `sky` (conditions.js skyPlan; Jay, 20 December: "Dynamic weather within a run"): the weather's spells through the run; absent, the run's weather (cond.weather) holds all run, as before. */
/* `police` (police.js; Jay, 29 December): police cars at the lap's speed traps (traps.js), who chase whoever passes one too fast; only on a lap with side roads. Absent, nobody is ever at one. */
/* `keep` (chain.js followStep; Jay, 23 December: "a way to preserve their chain when stuck behind a wall of traffic"): a close, steady follow holds the chain. Absent, the chain is exactly as before. */
export function newEndless(seed, { wave = 1, car = DEFAULT_CAR, limit = null, sections = false, vary = false, reckless = false, pace = false, race = false, cond = null, sky = null, spec = null, sides = false, keep = false, climb = false, stations = false, swim = reckless && !climb, police = false, tonight = null } = {}) {
  const lay0 = sections && vary ? layoutOf(seed, { sides }) : CLASSIC, lay = stations ? withStations(lay0, LAP) : lay0;   // `stations` (station.js): two of the lap's side roads have a gas station; absent, none has
  const def = { ...endlessType({ sections, lay }), seed };
  const r = worldFor(...sceneArgs(def), false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: 0 });
  const L = levelOf(wave, sections ? lanesOfSection(START_SECTION, lay) : BASE_LANES);
  const W = cond ? weatherOf(cond.weather) : null, wx = W && (W.pace !== 1 || W.gap !== 1) ? { pace: W.pace, gap: W.gap } : null;
  let world = { ...r.world, ...(lay.sides ? { beside: true, ...bareOf(lay) } : {}), hornYield: true, aroundWrecks: true, target: climb ? Math.round(L.target * CLIMB.TRAFFIC) : L.target, skill: L.skill, trucks: L.trucks, shapeAhead: L.ahead, shapeBehind: WINDOW_BEHIND, spawnSide: true, shapeSight: START_SIGHT, ...(wx ? { weather: wx } : {}) };
  let me = { ...(lay.sides ? stayLane(r.me, world.course, lay) : r.me), v: ROLL * (limitAt(world.course, r.me) ?? 27.8) };
  if (isRig(car)) me = withRig(me, world.course);   // SLICE 34: the rig's body (sim/rig.js), before the pre-roll, so the trailer settles behind the cab and the clear start clears the whole rig
  for (let i = 0, n = Math.round(START_PREROLL / DT); i < n; i++) { me = pacerStep(me, world); world = step(withDriver(world, me)); }
  const tuned = spec && spec !== CARS[car] ? spec : null;
  world = { ...placePlayer(world, me), shapeSight: sightFor(car, tuned ?? CARS[car]), shapeBehind: behindFor(sightFor(car, tuned ?? CARS[car])) };
  return { def, world, me, car, ...(tuned ? { spec: tuned } : {}), ...(cond ? { cond } : {}), horn: { n: HORN_MAX, acc: 0 }, t0: world.t, wave, fixedWave: wave > 1 ? wave : null, ...(limit != null ? { limit } : {}), ...(reckless ? { reckless: true } : {}), ...(swim ? { swim: null } : {}), ...(race && !climb ? { race: newRaceState() } : {}), ...(climb ? { climb: newClimb(world.t, climb === true ? null : climb) } : {}), ...(stations && lay.sides ? { stop: newStop() } : {}), ...(stations && lay.sides && tonight != null ? { tonight: { night: tonight, beaten: [], still: cond?.weather ?? "clear" } } : {}), ...(police && lay.sides && limit == null ? { police: newPolice(trapsOn(sectionsLoop(lay), lay)) } : {}), ...(pace ? { pace: true } : {}), ...(keep ? { keep: true } : {}), dist: 0, end: null, events: [], ...newChainState(), ...(sections ? { sections: true, sec: sectionNow(world, me) ?? START_SECTION, workZones: zonesOf(lay), ...(lay !== CLASSIC ? { lay } : {}) } : {}), ...(sky ? { sky } : {}) };
}

/* THE WINDOW BEHIND FOLLOWS THE SIGHT (code review, 13 December). Shaping places a car behind the player only between the sight (world.shapeSight) and the window's back edge (world.shapeBehind; sim/shaping.js),
   and that band was empty wherever the sight reached WINDOW_BEHIND's 300 m: the low camera's sight is 285 to 385 m by car, so with the low camera on, the default view, no car was ever placed behind the player
   [M, the swimmer, 4 seeds x 60 s: 12 a minute top-down, 0 low], and the same held top-down for the Longtail (sight 335 m) and nearly for the GT (275 m). The back edge is now BEHIND_PAST_SIGHT past the sight,
   never nearer than WINDOW_BEHIND, so the band is never shallower than the default car's top-down one has always been (300 - 200 m), and that car's run is unchanged. tools/verify-reviewfixes.mjs section 3 holds it. */
export const BEHIND_PAST_SIGHT = 100;   // m [invented: the default car's own top-down band, WINDOW_BEHIND - SIGHT_TODAY; the review suggested about 150]
export const behindFor = (sight) => Math.max(WINDOW_BEHIND, sight + BEHIND_PAST_SIGHT);

/* SLICE 30, THE LOW CAMERA'S RUN: the same run with new traffic placed beyond the car's own haze plus 20 m (lowcam.js lowSightFor) in place of the usual camera's sight, and the window behind following it (behindFor).
   Applied once, after newEndless, which sets the sight last. */
export const withLowCam = (es) => {
  if (!es.car) return es;
  const sight = lowSightFor(es.car, es.cond?.weather ?? null, es.spec);
  /* POTHOLES (potholes.js) on the lane sections' loop: only here, where the 3D stage draws them */
  return { ...es, lowSight: true, world: { ...es.world, shapeSight: sight, shapeBehind: behindFor(sight) }, ...(es.sections ? { potholes: potholes(es.lay ?? CLASSIC), holes: { in: [], n: 0, at: null, wheels: 0 } } : {}) };
};

/* ON THE PAVED ROAD, as the sim's own grass judges it with the real position on (drive.js, DECISIONS 10.67): within the route's own road edges (half a lane of slack, as player.js; the shoulder
   included, drive.js roadEdges), or on any road's drawn surface (sim/surface.js); and inside an intersection's box, where the committed arc is the road. */
export function onPaved(world, me) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route];
  if (!p) return true;
  if (me.s >= p.stopAt && me.s <= p.clearAt) return true;
  const { left, right } = roadEdges(L.legs[me.s > p.clearAt ? p.to : p.from], LANE, shoulderOn(L, p, me.s)), off = me.off ?? 0;
  return (off >= left - 0.5 && off <= right + 0.5) || pavedAt(world.course, driverPose(me, world.course)) === true;
}

/* THE STEERING CURVE (slice 26; Jay, 8 December: "Right now it can be hard to steer well enough to hit some gaps"): the finger's drag sets the turn rate in direct proportion, so a small correction on a phone is easily too much.
   Endless shapes it before sending: s' = (1 - K) s + K s^3. A full drag still gives the full turn; near centre the response is half as sharp (K = 0.5) [invented, for Jay]. Only where the run has a car, as the car's inputs are:
   the reference runs of today's car (car: null) and the rounds and the highway drive send the drag unshaped. */
export const STEER_K = 0.5;
export const shapeSteer = (s, K = STEER_K) => (1 - K) * s + K * s * s * s;

/* THE SIDE-STEP AT SPEED (slice 28; Jay, 8 December: "make the car strafe slightly at higher speeds so the user is moving side to side a bit instead of pointing just the nose"):
   a sideways speed on top of the turn, the shaped steer x STRAFE_MAX x a ramp of the speed (0 at 100 km/h, 1 at 300 km/h) x the car's grip over the sim's GRIP, so a handling car steps more,
   eased first-order with STRAFE_TAU so a flick does not jump the car sideways. Endless's own car only: the rounds and the highway drive never send it. All three constants [invented, for Jay]. */
export const STRAFE_MAX = 2.5, STRAFE_TAU = 0.25, STRAFE_V0 = 100 / 3.6, STRAFE_V1 = 300 / 3.6;
export const strafeRamp = (v, v0 = STRAFE_V0) => Math.max(0, Math.min(1, (v - v0) / (STRAFE_V1 - v0)));
export const strafeTarget = (car, v, steer, v0 = STRAFE_V0) => steer * STRAFE_MAX * strafeRamp(v, v0) * (car.grip / GRIP);
export const strafeEase = (prev, target, dt = DT) => prev + (target - prev) * (1 - Math.exp(-dt / STRAFE_TAU));

/* THE PLAYER'S CAR AS A WRECK (sim/wreck.js): once slideWrecks has given the player's actor a slide, the driver carries it, so their
   pose (pose.js playerPoseOn) is the slide's, for the picture, the camera and the traffic alike; standing still on their lane. */
const asWreck = (me, world) => {
  const sl = world.actors.find((a) => a.player)?.slide;
  return sl ? { ...me, slide: sl, v: 0, a: 0 } : me;
};

/* THE WEATHER THIS TICK, where the run's weather changes (newEndless `sky`, conditions.js skyPlan): the mix of the two through a change (conditions.js mixWeather), kept on the run as `wx` for the car's grip
   and braking (carIn); the traffic's speed and gaps (world.weather, as newEndless sets it); with the low camera, new traffic placed beyond the farther of the two weathers' haze (lowcam.js lowSightFor), so
   no car appears where either haze is thin; and `cond.weather` the one of the two that is the more (skyAt `now`), for whatever reads one weather. Without `sky`, the run as it was. */
/* AND FAST DRIVERS (sideroads.js TEMPO), on the wide road that has them: `tempo`, on top of whatever the weather makes of the traffic's speed and gaps. */
const paced = (world, W, fast) => { const { weather: _, ...rest } = world, pace = W.pace * fast, gap = W.gap * (fast > 1 ? TEMPO.gap : 1); return pace !== 1 || gap !== 1 ? { ...rest, weather: { pace, gap } } : rest; };
export function skyTick(es) {
  const swift = es.perks?.take?.tempo ?? 1, fast = (!!es.lay?.sides && sideOf(es.sec, es.lay)?.extra === "fast" ? TEMPO.pace : 1) * swift;   // `swift`: a night when everybody is in a hurry (tonight.js)
  if (!es.sky) return fast !== 1 || es.tempo ? { ...es, tempo: fast !== 1, world: paced(es.world, weatherOf(es.cond?.weather), fast) } : es;
  const k = skyAt(es.sky, es.world.t - es.t0), W = k.f >= 1 ? weatherOf(k.to) : mixWeather(k.from, k.to, k.f);
  const world = paced(es.world, W, fast);
  if (es.lowSight && es.car) { const sight = Math.max(lowSightFor(es.car, k.from, es.spec), lowSightFor(es.car, k.to, es.spec)); world.shapeSight = sight; world.shapeBehind = behindFor(sight); }
  return { ...es, world, wx: W, cond: k.now === es.cond?.weather ? es.cond : { ...es.cond, weather: k.now } };
}

/* WHAT THE DRIVETRAIN MAKES OF ONE TICK'S HANDS (drivetrain.js stepHandling): `sent` is what the sim would be sent without it (the shaped steer, the car's inputs); back come the new state `h`, the tail's `rate` and the `input` to
   send. The nose's own carry goes in as the sim's `pull`, a turn that is not the player's hand, so the lane assist still knows when the hands are off (sim/player.js). */
export function driven(car, hand, v, inp, sent, dt = DT) {
  const throttle = throttleOf(inp.slider), { h, steer, power, carry, rate } = stepHandling(hand ?? newHandling(), { car, pull: throttle * driveAt(car.A0, car.P, v), throttle, steer: inp.steer ?? 0, shaped: sent.steer, dt });
  const turn = carry ? yawRateFor(1, v, sent.grip ?? car.grip) : 0;   // on snow the nose turns by more grip than the car has there (snowSteer)
  return { h, rate, input: { ...sent, steer, power: sent.power * power, ...(turn > 0 ? { pull: (sent.pull ?? 0) + carry / turn } : {}) } };
}
/* THE ROADS WITH NO LANES TO SEE (sim/bare.js): the side roads it snows on. */
export const bareOf = (lay) => { const on = (f) => (lay.sides ?? []).flatMap((x, i) => (f(x) ? [`lanes-${SIDE_BASE + i}-0`] : [])), bare = on(isSnowy), deep = on((x) => x.extra === "deep"); return bare.length ? { bare, ...(deep.length ? { deep } : {}) } : {}; };

/* WHAT THE SNOW UNDER THE PLAYER'S CAR HOLDS (sim/tracks.js; Jay, 23 December: "better grip in the tracks"): the share of a dry road's grip and braking, eased; null off such a road. */
const trackMiddle = (world, a, at) => middleOf(a, at, a.player ? 0 : lateralOf(a.lc, world.t));
export function snowHold(es) {
  const w = es.world, a = w.bare ? w.actors.find((q) => q.player) : null, at = a && placeOn(w, a);
  if (!at) return null;
  const was = es.hold ?? weatherOf("snow").grip, p0 = packedUnder(w, a, at, at.u + TRACKS.ROW, trackMiddle(w, a, at)), to = holdOf(p0, at.deep);   // the snow it is coming on to, not what it has just packed itself
  return { hold: easeHold(was, to, DT), share: shareAt(at.u, at.end), a, at, p: p0 };
}
/* ...and under any vehicle, for the marks it leaves (three/snowtracks.js): half its gauge, m, and how packed the snow is; null off the packed snow; and in heavy rain, `water` of it standing, `wet`: the line it clears. */
export function trackUnder(world, a, water = 0) {
  const at = a && placeOn(world, a);
  if (!at && water > 0.2) return a && a.route != null && !a.parked ? { g: gaugeOf(a), p: 1, wet: water } : null;
  return at && marked(at.u, at.end) ? { ...(at.deep ? { deep: true } : {}), g: gaugeOf(a), p: packedUnder(world, a, at, at.u, trackMiddle(world, a, at)) } : null;
}
/* ...put in the weather's place: its grip and braking, scaled by how the snow there compares with the weather's own; never over what the weather mixing in leaves, or a packed track's. */
export function onTracks(W, h) {
  const snow = weatherOf("snow"), as = (x, own) => { const y = x * (1 + (h.hold / own - 1) * h.share); return Math.min(y, Math.max(x, h.hold)); };
  /* ON A STRIP A PLOW HAS SCRAPED (tracks.js PLOWED) it is a wet road and not snow that is under the tires, so each set holds there as it does in rain (conditions.js) */
  const c = scrapedOf(h.p ?? 0) * h.share, rain = weatherOf("rain"), on = c > 0 ? Object.fromEntries(TIRE_IDS.map((k) => [k, (W[k] ?? 1) + ((rain[k] ?? 1) - (W[k] ?? 1)) * c])) : null;
  return { ...W, grip: as(W.grip, snow.grip), brake: as(W.brake, snow.brake), ...on };
}

/* HOW THE CAR STEERS ON SNOW (Jay, 23 December, having driven the tracks: "didn't notice much difference driving on the tracks or not though. Maybe a major increase to how much snow affects your steering is needed").
   Why it was hard to feel: less grip only made the wheel turn the car less, so a thumb went a little further and the car still went exactly where it pointed; and with the thumb off, the lane assist held the lane, on a road whose lanes nobody can see.
     THE CAR SLIDES. Its nose turns as on a dry road, and the way it goes trails the way it points, `slip` radians, by SNOW.TRAIL s: little in a worn track, a lot in fresh snow; and the tyres can only pull it round so hard, SNOW.BITE of the grip there.
     FRESH SNOW TUGS at the wheel, one way and the other, by up to SNOW.TUG of a full drag; a worn track doesn't.
     THE TRACKS HOLD YOU. With the thumb off the car settles into a track near it (the lane assist's own hand, aimed at the track); in fresh snow nothing holds it.
     DEEP SNOW (tracks.js DEEP) slides more, SNOW.DEEP: a track there takes away only HELP of the looseness, the trail is MORE times as long, and up to PUSH times that again the more of the tyres' grip the wheel asks for:
     driven gently it goes where it is sent, pushed it doesn't, and tires that hold there are pushed later.
     A PLOW'S STRIP (tracks.js PLOWED), in deep snow too, is the road again: neither slide nor tug but what a worn track has, less SCRAPED of it, and a set of tires is worth there what it is in rain.
     THE TIRES (tires.js) take or add a share of the slide and the tug, slideOf.
     SLOW DOWN AND IT COMES BACK: what deep snow and summer tires add to the slide comes on with the speed, SNOW.EASY, so any road can be got through on any tires.
   Everything by how loose the snow is under the car, `looseAt`, and in and out with the road's own snow (bare.js shareAt). [invented, for Jay] */
export const SNOW = Object.freeze({
  WORN: Object.freeze([0.2, 0.65]),     // packed this little is loose, and this much worn (tracks.js: an old track 0.4, one pass 0.35)
  TRAIL: Object.freeze([0.12, 0.7]),    // s, in a worn track and in loose snow
  BITE: 0.85, MOST: 0.35,               // of the grip there; radians of slip at most
  DEEP: Object.freeze({ HELP: 0.25, MORE: 1.3, PUSH: 0.6, FROM: 0.8 }),   // FROM: the share of the grip from which it is pushed; all of it 2 grips further on
  EASY: Object.freeze([50, 110]),       // km/h: whatever makes a road or a set of tires slide more than the all-seasons in ordinary snow does nothing up to the first, all of it from the second (easedIn; REVISED 23 December: on a highway in snow too, for summers' slide there)
  SCRAPED: 0.6,
  TUG: 0.16, WAVES: Object.freeze([61, 37]),   // of a full drag; m, the lengths of the tugs
});
/* AND IN THE RAIN (Jay, 23 December: "Same idea, we should have rain and heavy rain as well from time to time ... In heavy rain we could even have some quickly fading tire tracks, similar to snow that improve grip slightly").
   Rain had the snow's old weakness: it only made the wheel turn the car a little less. Now the way the car goes trails the way it points there too, by the weather's own `trail` (conditions.js): a third of loose snow's at most, and the lanes hold as ever.
     HEAVY RAIN stands on the road, and at speed the tyres ride up on it: over WATER.FLOAT km/h the trail grows by MORE s and the wheel goes light, TUG.
     THE CARS IN FRONT CLEAR IT: for a few seconds the lines their wheels ran are nearly free of water. In them the car floats less and has GRIP more of a dry road's grip and braking. They are read from where those cars are now, so nothing is kept. [invented, for Jay] */
export const WATER = Object.freeze({ FADE: 2, GRIP: 0.07, FLOAT: Object.freeze([80, 130]), MORE: 0.25, TUG: 0.07, REACH: 6 });   // s for a cleared line to fill to a third; s back, the oldest looked for
export function clearedBy(world) {
  const me = world.actors.find((a) => a.player), at = me && anyPlace(world, me);
  if (!at) return 0;
  const x = middleOf(me, at), g = gaugeOf(me); let best = 0;
  for (const a of world.actors) {
    if (a === me || a.crash || a.shadow || !(a.v > 3) || a.route == null) continue;
    if (Math.abs((a.k ?? 0) - (me.k ?? 0)) > 1) continue;
    const q = anyPlace(world, a);
    if (q?.road !== at.road) continue;
    const since = (q.u - at.u - (lenOf(a) + lenOf(me)) / 2) / a.v;
    if (!(since >= 0 && since < WATER.REACH)) continue;
    const y = middleOf(a, q, lateralOf(a.lc, world.t)), h = gaugeOf(a), side = (s) => Math.max(print(x + s * g - y - h), print(x + s * g - y + h));
    best = Math.max(best, Math.exp(-since / WATER.FADE) * (side(-1) + side(1)) / 2);
  }
  return best;
}
/* ...its grip and braking, in the weather's place. */
export const onCleared = (W, clear) => (clear > 0 ? { ...W, grip: Math.min(1, W.grip + WATER.GRIP * W.water * clear), brake: Math.min(1, W.brake + WATER.GRIP * W.water * clear) } : W);
/* SLOW DOWN AND IT COMES BACK: `more` times the slide, a road's or a set of tires', comes on with the speed (SNOW.EASY); less than 1 is there at any speed. */
const easedIn = (more, v) => (more > 1 ? 1 + (more - 1) * Math.max(0, Math.min(1, (v * 3.6 - SNOW.EASY[0]) / (SNOW.EASY[1] - SNOW.EASY[0]))) : more);
/* Off the packed snow of a side road: how far the way it goes trails, s, how much of that is the tyres floating, and the tug. */
function wetOf(W, car, v, clear, u) {
  const [a, b] = WATER.FLOAT, float = W.water * (1 - clear) * Math.max(0, Math.min(1, (v * 3.6 - a) / (b - a))), soft = easedIn(slideOf(car.tires, W), v);
  return { trail: soft * (W.trail + WATER.MORE * float), float, tug: soft * WATER.TUG * float * Math.sin((2 * Math.PI * u) / SNOW.WAVES[1]) };
}
const looseAt = (p) => { const x = Math.max(0, Math.min(1, (p - SNOW.WORN[0]) / (SNOW.WORN[1] - SNOW.WORN[0]))); return 1 - x * x * (3 - 2 * x); };
/* ONE TICK of it, on any road: `W` the weather's row, `held` the packed snow under the car (snowHold) or null, `clear` how clear of water its wheels' lines are. Null where nothing slides. */
export function slideSteer(es, car, held, W, clear = 0) {
  const share = held?.share ?? 0, v = es.me.v ?? 0, wet = share < 1 && W.trail > 0 ? wetOf(W, car, v, clear, es.dist ?? 0) : null;
  if (!held && !wet && !es.slip) return null;
  return snowSteer(es, car, held ?? BARE_ROAD, wet);
}
const BARE_ROAD = Object.freeze({ share: 0, p: 1, at: Object.freeze({ u: 0, pos: 0 }) });
export function snowSteer(es, car, held, wet = null) {
  const { me } = es, v = me.v ?? 0, at = held.at, x = me.off + at.pos * LANE + LANE / 2, c = scrapedOf(held.p), helpAt = (s) => (at.deep ? SNOW.DEEP.HELP + (1 - SNOW.DEEP.HELP) * s : 1), loose = 1 - (1 - looseAt(held.p)) * helpAt(c);
  const nose = car.grip + (carIn(es.spec ?? CARS[es.car]).grip - car.grip) * held.share, turn = yawRateFor((me.steer ?? 0) + (me.assist ?? 0) + (es.tug ?? 0), v, nose), was = es.slip ?? 0;
  const D = SNOW.DEEP, on = slideOf(car.tires) * (1 - c) + slideOf(car.tires, "rain") * c, pushed = at.deep ? Math.max(0, Math.min(1, ((Math.abs(turn) * v) / car.grip - D.FROM) / 2)) : 0;
  const soft = easedIn(on * (at.deep ? 1 + (D.MORE * (1 + D.PUSH * pushed) - 1) * (1 - c) : 1), v) * (1 - SNOW.SCRAPED * c);
  const tau = held.share * soft * (SNOW.TRAIL[0] + (SNOW.TRAIL[1] - SNOW.TRAIL[0]) * loose) + (1 - held.share) * (wet?.trail ?? 0);
  let slip = 0;
  if (tau > 1e-3 && v > 1) {
    const most = (SNOW.BITE * car.grip) / v, eased = turn * tau + (was - turn * tau) * Math.exp(-DT / tau);
    slip = Math.abs(was / tau) > most ? was + (turn - Math.sign(was) * most) * DT : eased;
    slip = Math.max(-SNOW.MOST, Math.min(SNOW.MOST, slip));
  }
  const tug = held.share * soft * SNOW.TUG * loose * (0.6 * Math.sin((2 * Math.PI * at.u) / SNOW.WAVES[0]) + 0.4 * Math.sin((2 * Math.PI * at.u) / SNOW.WAVES[1] + 1)) + (1 - held.share) * (wet?.tug ?? 0);
  /* the track to settle into, and how much there is of one */
  const line = held.share > 0.5 ? bestLine(es.world, held.a, at, at.u + 0.5 * v, x, x) : x, pAt = held.share > 0.5 ? packedUnder(es.world, held.a, at, at.u + 0.5 * v, line) : 0, there = held.share > 0.5 ? helpAt(scrapedOf(pAt)) * (1 - looseAt(pAt)) : (1 - held.share) * (1 - 0.5 * (wet?.float ?? 0));
  return { slip, tug, nose, slide: v * (Math.sin((me.psi ?? 0) - slip) - Math.sin(me.psi ?? 0)), aim: held.share > 0.5 ? line - x + me.off : null, hand: there };
}

/* THE ROAD'S TILT UNDER THE CAR (bank.js; Jay, 28 December 2026: "Build banked curves"), as the sim takes it (sim/player.js `input.bank`): the part of the car's weight that points down the slope. Only where the picture shows the tilt, which
   is the low camera's; every car and every drivetrain gets the same. */
const GRAVITY = 9.81;
function bankNow(es) {
  const B = es.car && es.lowSight && !es.end ? bankOf(es.lay) : null; if (!B) return {};
  const p = driverPose(es.me, es.world.course), e = p ? B.slope(p.x, p.y, (p.heading * Math.PI) / 180) : 0;
  return Math.abs(e) > 1e-4 ? { bank: GRAVITY * e } : {};
}

/* ONE TICK. `inp` is { steer, slider, signal }. The run ends on the first contact with anything, and on leaving the paved road. */
export function enTick(es, inp) {
  es = skyTick(es);
  if (es.stop?.phase === "at") return { ...es, world: withDriver(step(withDriver(es.world, es.me)), es.me) };   // at the pumps (station.js) the player's car stands and the road goes by, until they drive on
  const held = es.car ? snowHold(es) : null, W = weatherOf(es.wx ?? es.cond?.weather ?? null), clear = es.car && W.water > 0 ? clearedBy(es.world) : 0;
  const myCar = es.car ? carIn(es.spec ?? CARS[es.car], held ? onTracks(W, held) : onCleared(W, clear)) : null;   // the car as upgraded (es.spec) and as the run's weather lets it grip and brake (cars.js carIn): clear and stock, the car itself
  /* THE TOP-DOWN CAMERA PAST THE TOP: it opens wider on a descent (viewPast), so new traffic is placed beyond that, and at the car's own sight again once it is back under its top. The low camera's sight already covers it (hazeAt). */
  if (es.car && !es.lowSight && ((es.me.v ?? 0) > myCar.top) !== !!es.past) {
    const past = !es.past, sight = (past ? sightPast : sightFor)(es.car, es.spec ?? CARS[es.car]);
    es = { ...es, past, world: { ...es.world, shapeSight: sight, shapeBehind: behindFor(sight) } };
  }
  /* PULLING IN (station.js): the car drives itself on to the forecourt; the hands are the station's, and its wheel is a wheel's, not a thumb's */
  const pull = es.stop?.phase === "in" && !es.end ? pullIn(es, myCar) : null; if (pull) inp = pull.inp;
  const shaped = pull ? inp.steer : es.car ? shapeSteer(inp.steer ?? 0) : inp.steer ?? 0, strafe = es.car ? strafeEase(es.strafe ?? 0, strafeTarget(myCar, es.me.v ?? 0, shaped), DT) : 0;
  /* SNOW IN THE STEERING, AND THE DRIVETRAIN (drivetrain.js; Jay, 22 December): which wheels drive, and how much of their grip the throttle is using, change how far the car turns, how hard it pulls and how far its tail steps
     out. On a road under snow or water (slideSteer) both work at once: the snow's own part goes in first (the slide, the tug, the track that holds), and the drivetrain then answers to the grip there, so the same throttle loads the driven wheels
     more. The two slips are two things: `es.slip` is how far the way the car goes trails the way it points, `me.slip` how far the tail is out. The truck has no drivetrain, and after the run's end the wreck is the slide's. */
  const v0 = es.me.v ?? 0, snow = myCar ? slideSteer(es, myCar, held, W, clear) : null;
  const sent = { steer: shaped, slider: inp.slider ?? 0, assist: ASSIST_LOW * (snow ? snow.hand : 1), ...(es.car ? inputsOf(myCar, v0) : {}), ...(es.car ? { strafe: strafe + (snow?.slide ?? 0) } : {}),
    ...(snow ? { grip: snow.nose, pull: snow.tug, ...(snow.aim != null ? { aim: snow.aim } : {}) } : {}), ...bankNow(es) };
  const hd = myCar?.drive && !es.end ? driven(myCar, es.hand, v0, inp, sent) : null, hands = hd ? hd.input : sent;
  let me = stepDriver({ ...es.me, signal: inp.signal ?? null }, hands, es.world, DT);
  if (hd) me = { ...me, slip: hd.h.slip, slipDot: hd.rate };
  if (pull) me = { ...me, v: Math.min(me.v ?? 0, pull.there ? 0 : pull.most) };
  /* THE HORN: the target is asked of the world as it stands before the tick, as the sim's own playerHonk is. */
  /* POTHOLES (potholes.js), where the run has them: a wheel that drops into one costs the car JOLT_DV before the sim steps it on, and the jolt's time is kept for the picture and the sound. */
  let holes = es.holes;
  if (es.potholes) {
    const hh = holeHits(es.potholes, driverPose(me, es.world.course), es.holes?.in);
    if (hh.dropped) me = { ...me, v: Math.max(0, (me.v ?? 0) - JOLT_DV * hh.dropped) };
    holes = { in: hh.now, n: (es.holes?.n ?? 0) + hh.dropped, at: hh.dropped ? es.world.t + DT : es.holes?.at ?? null, wheels: hh.dropped || (es.holes?.wheels ?? 0) };
  }
  const tgt = inp.horn ? hornTargetOf(es.world, me) : null, ht = hornTick(es.horn ?? { n: HORN_MAX, acc: 0 }, DT, !!inp.horn, tgt);
  if (ht.honk) me = { ...me, honkAt: es.world.t, honkTo: tgt ? tgt.id : null };
  const w = step(withDriver(es.world, me));
  const c = playerContact(w, me);
  let world = c.world;
  /* AFTER THE END, WRECKS SLIDE AND SPIN (sim/wreck.js): the run is over, so the show can be bigger than the rules. While the run is
     on, a wreck stops where it hit, as everywhere else, unless the run has reckless drivers (below). */
  if (es.end) { world = slideWrecks(es.world, world); me = asWreck(afterContact(me, c, world).me, world); return { ...es, me, world: withDriver(world, me) }; }
  let end = null, dist = es.dist + me.v * DT;
  /* THE WAVE: every WAVE_S s on the loop; on the lane sections' road, one more each time the car drives into the next section (a ramp is no section and changes nothing). */
  const secAt = es.sections ? sectionNow(world, me) : null, sec = secAt ?? es.sec, newSec = es.sections && sec !== es.sec;
  const turned = !!es.lay?.sides && newSec && (isSide(sec) || isSide(es.sec)), quiet = newSec && !turned && !!es.lay?.sections?.[sec]?.quiet;   // on to a side road, or off one (sideroads.js); quiet: a pair's second join, passed on the highway
  const over = newSec && es.turnedAt != null && world.t - es.turnedAt < OVER_S;   // back over the line between a side road and the highway beside it, or on to the highway just before the join's own section: one wave, not two
  const wave = es.fixedWave ?? (es.sections ? es.wave + (newSec && !over && !quiet ? 1 : 0) : waveAt(world.t - es.t0));
  /* THE RECKLESS DRIVERS (hothead.js): made and steered after the sim's step, before the chain reads the world, so a pass of one this tick is a pass of a hothead. None in a narrow section. */
  let hotAt = es.hotAt, hotN = es.hotN;
  const narrow = !!es.sections && (lanesOfSection(sec, es.lay ?? CLASSIC) ?? Infinity) <= HOT.NARROW;
  if (es.reckless && !es.climb && !c.fresh?.length) ({ world, hotAt, hotN } = hotTick(es, world, wave, narrow));
  /* THOSE WHO SWIM AS THE PLAYER DOES (swim.js), narrow roads and all. */
  let swim = es.swim;
  if (swim !== undefined && !c.fresh?.length) ({ world, st: swim } = swimTick(swim, world, { wave, narrow, sec, car: es.car, t0: es.t0, turned, own: EXTRAS[sideOf(sec, es.lay)?.extra]?.swimmers ?? 0 }));
  /* THE RIVAL RACE (race.js): after the reckless drivers, so a challenger is never taken for one; read against the metres driven to the end of this tick. */
  let race = es.race, raceEnd = null;
  /* THE CLIMB (climb.js), in place of the three above: racers with a pace of their own. */
  let climb = es.climb, climbEnd = null;
  if (climb && !c.fresh?.length) ({ world, st: climb, result: climbEnd } = climbTick(climb, world, { sec, meDist: dist }));
  const side = turned ? sideOf(sec, es.lay) : null;
  if (turned && race && isSide(sec)) ({ rs: race, world } = raceOff(race, world, wave));
  let plow = es.plow ?? null;
  if (world.bare && es.lay?.sides) ({ world, st: plow } = plowTick(plow, world, plowsNear(world, me, es.lay, sec), sightOfRun(world)));
  if (race && es.lay?.sides) ({ race, world } = racersAhead(es, world, race, me, sec));
  if (race && !c.fresh?.length) ({ world, rs: race, result: raceEnd } = raceTick(race, world, { wave, vMe: me.v ?? 0, meDist: dist, car: es.car, narrow: narrow && sideOf(sec, es.lay)?.extra !== "racers", test: es.limit != null }));
  /* THE POLICE (police.js), last, so whoever they are after is where everybody else has put them. */
  let police = es.police ?? null, law = null;
  if (police && !c.fresh?.length) ({ world, st: police, result: law } = policeTick(police, world, { sec, fastest: (es.spec ?? CARS[es.car])?.top ?? 0, downhill: (es.spec ?? CARS[es.car])?.down ?? 0 }));
  /* WHAT KINDS HAVE BEEN TAKEN (sideroads.js AGAIN): `taken` counts the side roads left behind, so on one it is how often its kind was taken before this time; a road left for a moment and driven back on to is the same time. */
  const taken = turned && isSide(es.sec) && !over ? { ...(es.taken ?? {}), [sideOf(es.sec, es.lay).kind]: (es.taken?.[sideOf(es.sec, es.lay).kind] ?? 0) + 1 } : es.taken ?? null, here = taken;
  /* SNOW OR RAIN ON THIS ROAD ONLY (sideroads.js weatherOn): in as the car drives on, and the run's own weather back as it drives off. `snowed`: the run's own plan while it has a weather of its own. */
  let sky = es.sky, snowed = es.snowed ?? null;
  if (turned && es.cond) {
    const rt = world.t - es.t0;
    if (weatherOn(side) && !snowed) { snowed = { plan: es.sky ?? null, still: es.cond.weather, w: weatherOn(side) }; sky = roadSky(es.cond.weather, snowed.w, rt); }
    else if (!weatherOn(side) && snowed) { sky = backSky(snowed.plan, snowed.still, snowed.w, rt); snowed = null; }
  }
  /* THE CHAIN (slice 31, chain.js): read from the state the sim has just made, written back to nothing of the world's. A tick of contact adds no link. */
  /* POINTS NEED PACE (pace.js): with `pace`, the metres the chain scores are scaled by how near the limit the car is, and by half again flat out. */
  const pc = es.pace ? paceOf(me.v, fairLimit(limitAt(world.course, me) ?? 27.8, W.pace, sideOf(sec, es.lay)?.extra), inp.slider) : null;
  const { moved, ...ch } = chainObserve(es, { me, world, inp, t0: es.world.t, end: !!c.fresh?.length, dm: me.v * DT * (pc ? pc.factor : 1) * metresOf(es, payOf(sec, es.lay, here), isSide(sec)) }, chainOf(es));   // a side road pays more (sideroads.js KINDS pay)
  /* A RACE WON (race.js): RACE.LINKS links on the chain, then RACE.BONUS points at the multiplier they make. */
  if (raceEnd?.won) { ch.chain = chainStep(ch.chain, RACE.LINKS, world.t, chainOf(es)); const bonus = Math.round(RACE.BONUS * ch.chain.mult); ch.score += bonus; race = { ...race, show: { ...race.show, bonus }, log: race.log.map((e, i) => (i === race.log.length - 1 ? { ...e, bonus } : e)) }; }
  if (climbEnd?.won) { ch.chain = chainStep(ch.chain, CLIMB.LINKS, world.t, chainOf(es)); const bonus = Math.round(groupOf(climbEnd.g).bonus * winsOf(es) * ch.chain.mult); ch.score += bonus; climb = { ...climb, show: { ...climb.show, bonus } }; }
  /* GOT AWAY FROM THE POLICE: paid as a race won is. */
  if (law?.kind === "away") { ch.chain = chainStep(ch.chain, POLICE.LINKS, world.t, chainOf(es)); const bonus = Math.round(POLICE.BONUS * ch.chain.mult); ch.score += bonus; if (police.show) police = { ...police, show: { ...police.show, bonus } }; }
  /* A LANE CHANGE CANCELS THE STALK, as a car's does and as hwTick's does (slice 31 review): Endless left it on, so one signal could pay GREAT SIGNAL on every later change the same way, and the traffic kept
     offering courtesy to a signal already spent. HighwayRun turns the button off when me.signal comes back null. */
  if (moved && me.signal === moved) me = { ...me, signal: null };   // only the signal for the move just made: one already put on the other way, for the next move, stays
  let skillTo = es.skillTo ?? null, skillAt = es.skillAt ?? null;
  if (wave !== es.wave || newSec) { const L = levelHere(wave, es.sections ? sec : null, es.lay ?? CLASSIC); world = { ...world, target: es.climb ? Math.round(L.target * CLIMB.TRAFFIC * carsOf(es)) : L.target, skill: es.lay?.sides ? world.skill : L.skill, trucks: es.perks?.take?.trucks ?? L.trucks, shapeAhead: L.ahead }; skillTo = L.skill; }
  if (es.lay?.sides && skillTo != null && world.skill !== skillTo && world.t - (es.skillAt ?? -Infinity) >= SKILL_EVERY - 1e-6) { world = { ...world, skill: round3(world.skill + Math.max(-SKILL_STEP, Math.min(SKILL_STEP, skillTo - world.skill))) || 0 }; skillAt = world.t; }
  /* SPUN OUT BY THE POLICE, or touched by the one after them, which is as good as (Jay, 3 December: "Getting caught (the cruiser touches the back of your vehicle) ends the run") */
  const touched = c.fresh?.length && police ? (world.crashes ?? []).filter((q) => q.t === world.t && (q.a === "player" || q.b === "player")).map((q) => (q.a === "player" ? q.b : q.a)).find((id) => police.units[id]?.after === me.id && police.units[id].state === "chase") : null;
  if (law?.kind === "pit") end = { why: "pit", dir: law.dir };
  else if (c.fresh?.length) end = { why: touched ? "pit" : "contact" };
  else if (me.atEdge) end = { why: "edge" };
  else if (!onPaved(world, me)) end = { why: inWorkZone(es, me) ? "cones" : "road" };   // off the road in a work zone is into its barrels
  else if (es.limit != null && world.t - es.t0 >= es.limit - 1e-9) end = { why: "time" };   // the test drive's time is up (unlocks.js), with no contact on this tick
  if (end) world = slideWrecks(es.world, world, { ended: end.why === "contact" || end.why === "pit", ...(end.dir ? { spun: end.dir } : {}) });   // the tick that ends the run: the cars it crashed start to slide from how they moved before it
  else if (es.reckless) world = slideWrecks(es.world, world);   // with reckless drivers, a wreck slides and spins while the run is on: the thing to get past
  me = asWreck(afterContact(me, c, world).me, world);
  world = trackStep(es.world, withDriver(world, me), placeOn, trackMiddle);   // the tracks everybody has left this tick, on a road under snow
  const out = { ...es, me, world, ...(held || es.hold != null ? { hold: held?.hold ?? null } : {}), ...(snow || es.slip ? { slip: snow?.slip ?? 0, tug: snow ? hands.pull ?? 0 : 0 } : {}), ...(W.water > 0 || es.clear ? { clear } : {}), horn: es.perks?.horn ? { n: HORN_MAX, acc: 0 } : ht.h, strafe, ...(hd ? { hand: hd.h } : {}), dist, wave, end, ...ch, ...(holes ? { holes } : {}), ...(es.sections ? { sec } : {}), ...(es.lay?.sides ? { taken, snowed, ...(sky ? { sky } : {}), skillTo, skillAt, ...(turned ? { turnedAt: world.t } : {}) } : {}), ...(es.reckless ? { hotAt, hotN } : {}), ...(swim !== undefined ? { swim } : {}), ...(plow || es.plow ? { plow } : {}), ...(race ? { race } : {}), ...(climb ? { climb } : {}), ...(police ? { police } : {}), ...(pc ? { paceNow: pc } : {}) };
  /* THE GAS STATION (station.js): on to its road, and what the run has made is banked; pulling in, nothing more is made; at the pumps, it waits. */
  if (!out.stop) return out;
  if (pull) return { ...out, ...newChainState(), paceNow: null, stop: { ...pull.stop, ...(pull.there && !end ? { phase: "at" } : {}) } };
  const now = es.perks?.take ? tonightTick(out, es, { raced: climbEnd, dropped: (holes?.n ?? 0) - (es.holes?.n ?? 0) }) : out;   // tonight's rival, road or job (tonight.js)
  return turned && !end && stationOn(sec, es.lay) ? bankIt(now) : now;
}

/* WHERE THE CAR IS AMONG THE SIDE ROADS: `u` m round the loop, and `lane`, the side road whose exit lanes it is in (the highway's right lanes, the next fork's outermost: sideroads.js exitOf), or null. */
function amongSides(world, me, lay, sec) {
  const L = world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route];
  if (!p) return null;
  const at = driverPose(me, world.course), leg = L.legs[me.s > p.clearAt ? p.to : p.from], u = uOf(at.x, at.y);
  return { u, lane: isSide(sec) || leg?.lane == null ? null : exitOf(lay, u, LAP, leg.lanes - 1 - leg.lane) };
}
/* THE STREET RACERS OF THE ROAD AHEAD (race.js raceWait): put on it once the car is in its exit lane and near its fork, or, for a car that got into the lane late, once it is on it; always out of sight. */
function racersAhead(es, world, race, me, sec) {
  const { lay } = es, on = isSide(sec) ? sec - SIDE_BASE : null, at = race.met != null || on != null || lay.sides.some((s) => s.extra === "racers") ? amongSides(world, me, lay, sec) : null;
  if (!at) return { race, world };
  const to = (i) => (((lay.sides[i].fork - at.u) % LAP) + LAP) % LAP, i = on ?? at.lane, extra = i == null ? null : EXTRAS[lay.sides[i].extra];
  const past = race.met == null ? 0 : LAP - to(race.met);   // m the fork of the one they wait on is behind the player
  race = raceArrive(race, world, on, past > PAST_FORK && past < LAP / 2);
  if (!extra?.racers) return { race, world };
  const along = on == null ? -to(i) : (me.s > world.course.at[me.k].layout.paths[me.route].clearAt ? exitAlong : approachAlong)(world.course, me.k, me.route, me.s);
  if (along == null || along < -RACE.WAIT_AT * Math.max(20, me.v ?? 0)) return { race, world };
  const r = raceWait(race, world, { side: i, road: `lanes-${SIDE_BASE + i}-0`, past: Math.max(RACE.WAIT_PAST, along + sightOfRun(world)), pack: extra.racers, car: es.car, vMe: me.v ?? 0 });
  return { race: r.rs, world: r.world };
}
/* THE ROADS WITH A PLOW NEAR THE PLAYER (plow.js plowTick): the one they are on, or whose fork is ahead of them. */
function plowsNear(world, me, lay, sec) {
  const on = isSide(sec) ? sec - SIDE_BASE : null;
  if (on != null) return lay.sides[on].plow ? [{ side: on, to: -((me.s > world.course.at[me.k].layout.paths[me.route].clearAt ? exitAlong : approachAlong)(world.course, me.k, me.route, me.s) ?? 0), on: true }] : [];
  const at = amongSides(world, me, lay, sec);
  return at ? lay.sides.flatMap((s, i) => (s.plow ? [{ side: i, to: (((s.fork - at.u + PAST_FORK) % LAP) + LAP) % LAP - PAST_FORK, on: false }] : [])).sort((a, b) => a.to - b.to) : [];
}
const PAST_FORK = 250;   // m past a fork on the highway from which its side road is another one's [invented]
const sightOfRun = (world) => (world.shapeSight ?? SIGHT_TODAY) + 5;

/* WHAT THE PLAYER IS TOLD ABOUT THE SIDE ROADS NOW (sideroads.js cardOf), read off the run: where round the loop the car is, whether it is in an exit lane, and how long since it changed road. */
/* WHAT THE ROAD UNDER THE CAR DOES TO IT (roadicons.js; Jay, 23 December: "small indicator icons that show the road conditions. So the player always knows what's affecting their driving"), read from what the tick reads:
   `road`: "rain", "heavy", "snow" or "deep", whichever has most of it, or null; `help`: 0 to 1, how packed the track under the wheels is on ordinary snow, or how clear of water in heavy rain (deep snow's tracks barely hold, so there only on a strip a plow has scraped);
   `wrong`: the car's tires hold worse here than the all-seasons (tires.js fitOf); never on a plow's strip, where no set is wrong. Writes nothing. */
export function roadUnder(es) {
  if (!es.car || es.end) return { road: null, help: 0, wrong: false };
  const held = snowHold(es), on = held && held.share > 0.5, c = on ? scrapedOf(held.p) : 0, sky = es.sky ? skyAt(es.sky, es.world.t - es.t0).now : es.cond?.weather ?? null, w = on ? "snow" : sky, W = weatherOf(es.wx ?? es.cond?.weather ?? null);
  return { road: on && held.at.deep ? "deep" : ["rain", "heavy", "snow"].includes(w) ? w : null, help: on ? (held.at.deep ? c : Math.min(1, held.p)) : w === "heavy" && W.water > 0 ? clearedBy(es.world) : 0, wrong: c < 0.5 && fitOf((es.spec ?? CARS[es.car]).tires, w) < 0 };
}

export function sideCard(es) {
  if (!es.lay?.sides || es.end) return null;
  if (es.stop?.phase) return { head: "GAS STATION", lit: true, rows: [{ name: `BANKED ${pointsText(es.stop.got)}`, say: "Pulling in", pay: null }] };   // station.js
  const at = amongSides(es.world, es.me, es.lay, es.sec);
  return at && cardOf({ lay: es.lay, sec: es.sec, u: at.u, lap: LAP, lane: at.lane, taken: es.taken, tires: es.spec?.tires, wx: es.wx ?? es.cond?.weather ?? null, risk: es.stop && (es.score ?? 0) >= 1 ? pointsText(es.score) : null, since: es.turnedAt != null ? es.world.t - es.turnedAt : null });
}

/* m to the next gas station's exit (station.js), or null on a run without them, and while it pulls in. */
export function toGas(es) {
  if (!es.stop || es.stop.phase || es.end) return null;
  const p = driverPose(es.me, es.world.course); return gasAhead(es.lay, uOf(p.x, p.y), LAP);
}

/* The score: km to one decimal. */
export const kmOf = (m) => Math.round(m / 100) / 10;
/* The best kept: a longer distance replaces it, a shorter or equal one does not. */
export const betterBest = (prev, m) => (Number.isFinite(prev) && prev >= m ? prev : m);
export const END_WORDS = { contact: "You hit something.", pit: "The police spun you out.", cones: "You drove into the construction barrels.", edge: "You left the highway by an exit ramp.", road: "You left the paved road.", quit: "You ended the run.", time: "Time is up." };
