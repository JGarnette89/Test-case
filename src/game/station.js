/* =====================================================================
   THE GAS STATION (Jay, 29 December 2026: "right now the only thing the ends a run is crashing or leaving the road, neither of which really fit with the idea of progression. Pulling into a gas station or rest stop (motel?) of some sort
   makes sense"; "I see it as a way for a player to bank their score as well, swim and then successfully exit to a save point to get your credits, which are instead lost when you crash"; 30 December, asked whether to build it into the night
   climb: "Build the gas station"). A TEST BUILD: a run asks for it with `stations` (endless.js newEndless) and nothing in the game does but the night climb's page. Absent, every run is exactly as before.

   WHERE: two of the lap's side roads (sideroads.js) have a station on them. The road is the one the lap always had: only what is on it changes (withStations), and its signs say GAS STATION. It is taken as every side road is, by lane.

   WHAT HAPPENS: the score is banked the moment the car is on that road, so nobody loses it to the last fifty metres; the car then drives itself off the road on to the forecourt and stops at the pumps (pullIn), and the run waits there for
   the station's screen (HighwayRun.js, ClimbTest.jsx). Driving on (driveOff) starts the next stretch from nothing: no points at risk, no chain, no multiplier. A crash, or leaving the road, or ending the run from the pause menu loses what
   has been made since the last stop and never what is banked.

   `es.stop`: { banked: points safe, got: what the last stop banked, n: stops made, phase: "in" while it pulls in, "at" at the pumps, null on the road, and while pulling in lat, brake: where across the road it has got to and how hard it
   slows }. `es.score` is what is at risk. Pure: no React, no three, no canvas. Every number [invented, for Jay].
   ===================================================================== */
import { LANE } from "../map/format.js";
import { callOff, newPolice } from "./police.js";
import { trapsOn } from "./traps.js";
import { sectionsLoop } from "./sections.js";
import { begun, settledTonight, skyAfter } from "./tonight.js";
import { DT } from "../sim/crossing.js";
import { exitAlong, approachAlong, limitAt } from "../sim/graph.js";
import { yawRateFor, sliderFor } from "../sim/player.js";
import { laneState } from "./highway.js";
import { inputsOf } from "./cars.js";
import { relOf } from "./hothead.js";
import { newChainState, chainStep } from "./chain.js";
import { chainOf, coverOf, carsOf } from "./stopplay.js";
import { isSide, sideOf, SIDE_BASE } from "./sideroads.js";
import { FIRST_FRAME, heightAt } from "./sections.js";
import { YARD, padFor } from "./yard.js";

export const STATION = Object.freeze({
  FIRST: [2600, 4000],      // m from where a run's picture starts to its first one, every run (Jay, 30 December: "Always about 3 km"): a lap's second exits, 3.1 to 3.3 km in, on whatever road they lead to
  APART: 4500,              // m from one to the next, at the least
  CRUISE: 42,               // m/s: slower than this, it drives on at this until it has to slow
  ROLL: [13, 22], ROLL_AT: 430,   // m/s it rolls through the lot at, the first time that run and after; and m along the road it is down to that by
  BRAKE: 8, LEAD: 14,       // m/s^2: the least it slows at for the pumps, and the most for a car in front
  ACROSS: 3.6, TURN: 0.3,   // m/s across the road, and never more than this share of its speed
  BESIDE: 9,                // m either way in which a car in the next lane keeps it in its own
  ON: 60, ON_V: 25,         // m past the pumps and m/s it is back on the road at
  CLEAR: 260,               // m round it with nobody else on the road, as it is
  NAME: "Monte's",
});
/* How good a side road is for one: gentle hills and two or three lanes first, the wide road next, the steep one last; and never the inner of a pair, whose right side is the outer one's. */
export const RANK = { express: 0, trucks: 0, wide: 1, ridge: 2 };
/* The lap `lay` with its stations: the two points where roads leave, about half a lap apart and the first about 3 km from the start, that suit one best: a road that comes level for the pad (yard.js) without a steep climb before or after it, on a road of a fitting kind. The same roads in the same places: their extras, plow and drivers' tempers go, and their name is the station's. */
const made = new WeakMap(), steepness = (q) => Math.max(0, q.pad.steep - 0.07) * 250;   // 2.5 for each 1 % over 7 %
export function withStations(lay, lap) {
  if (!lay?.sides) return lay;
  if (made.has(lay)) return made.get(lay);
  const can = lay.sides.flatMap((s, i) => (s.exits ? [{ i, s, from: (((s.fork - lay.startAt) % lap) + lap) % lap, pad: padFor((q) => heightAt(s.fork + (q * (s.join - s.fork)) / s.length, lay), s.length) }] : [])).sort((a, b) => a.from - b.from), pairs = [];
  can.forEach((a, k) => can.slice(k + 1).forEach((b) => pairs.push({ of: [a, b], bad: 10 * (RANK[a.s.kind] + RANK[b.s.kind]) + steepness(a) + steepness(b) + Math.abs(b.from - a.from - lap / 2) / 300 + (a.from - FIRST_FRAME < STATION.FIRST[0] || a.from - FIRST_FRAME > STATION.FIRST[1] ? 1000 : 0) + (Math.min(b.from - a.from, lap - b.from + a.from) < STATION.APART ? 200 : 0) })));
  const best = new Map((pairs.sort((a, b) => a.bad - b.bad)[0]?.of ?? []).map((q) => [q.i, q.pad.z]));
  const sides = lay.sides.map((s, i) => { if (!best.has(i)) return s; const { extra, plow, trap, ...rest } = s; return Object.freeze({ ...rest, drivers: "good", station: true, level: best.get(i), name: STATION.NAME }); });
  const out = Object.freeze({ ...lay, sides });
  made.set(lay, out);
  return out;
}
export const newStop = () => ({ banked: 0, got: 0, n: 0, phase: null });
/* How far along the road it is on the car is, m. */
const alongRoad = (world, me) => { const p = world.course.at[me.k ?? 0]?.layout?.paths?.[me.route]; return p ? (me.s > p.clearAt ? exitAlong : approachAlong)(world.course, me.k ?? 0, me.route, me.s) ?? 0 : 0; };
/* How far across it: m right of the middle of the right lane. */
const acrossRoad = (world, me) => { const l = laneState(me, world); return (l.pos - (l.lanes - 1)) * LANE + (me.off ?? 0); };
/* Whether the car has just driven on to a road with a station. */
export const stationOn = (sec, lay) => isSide(sec) && !!sideOf(sec, lay)?.station;

/* BANKED: what the run has made since the last stop is safe, and the car is the station's from here. Returns the run with its stop, its score and its chain so. */
export function bankIt(es) {
  const v = es.me.v ?? 0, d = Math.max(60, YARD.STOP - alongRoad(es.world, es.me)), got = Math.round(es.score ?? 0), was = es.stop ?? newStop();
  const { world, st: police } = es.police ? callOff(es.police, es.world, es.me.id) : { world: es.world, st: null };   // whoever was after them from the police breaks off as they pull in (police.js)
  const { paid, tonight } = settledTonight(es), sky = skyAfter(es);   // tonight's rival, road or job pays here (tonight.js)
  return { ...es, ...newChainState(), ...(tonight ? { tonight } : {}), ...(sky ? { sky } : {}), perks: null, mark: null, deal: (es.deal ?? 0) + 1, world: carsOf(es) === 1 ? world : { ...world, target: Math.round(world.target / carsOf(es)) }, stop: { ...was, banked: was.banked + got + (paid?.points ?? 0), paid, got, n: was.n + 1, did: null, phase: "in", at: es.world.t, lat: acrossRoad(es.world, es.me), brake: Math.max(STATION.BRAKE, (v * v) / (2 * d)) }, ...(es.climb ? { climb: { ...es.climb, now: null, near: {}, show: null, call: null } } : {}), ...(police ? { police: es.perks?.take?.police ? { ...police, traps: [] } : police } : {}) };
}

const smooth = (x) => { const p = Math.max(0, Math.min(1, x)); return p * p * (3 - 2 * p); };
/* THE CAR DRIVES ITSELF IN: over to the right lane, then on to the forecourt as it opens, slowing for the pumps and for whoever is in front. Returns { inp: the hands' input, most: the fastest it may be going after this tick, stop: es.stop
   with where across it has got to }. */
export function pullIn(es, car) {
  const { me, world, stop } = es, C = STATION, v = me.v ?? 0, along = alongRoad(world, me), left = YARD.STOP - along, lat = acrossRoad(world, me);
  const pl = world.actors.find((a) => a.player), near = []; for (const a of pl ? world.actors : []) if (!a.player && !a.shadow) { const r = relOf(world, pl, a); if (Math.abs(r.along) < 160 && r.turn < 60) near.push({ r, a }); }
  /* where across it is making for, no faster than it can, and not into a car beside it */
  const want = smooth((along - YARD.FROM) / (YARD.TAPER + 25)) * (LANE / 2 + YARD.IN), step = Math.min(C.ACROSS, C.TURN * v) * DT, move = Math.max(-step, Math.min(step, want - stop.lat)), dir = Math.sign(want - stop.lat);
  const shut = Math.abs(want - stop.lat) > 0.3 && near.some(({ r }) => Math.abs(r.along) < C.BESIDE && r.across * dir > 0.5 && r.across * dir < 3.8);
  const lat1 = shut ? stop.lat : stop.lat + move;
  let most = Math.sqrt(2 * stop.brake * Math.max(0, left));
  for (const { r, a } of near) if (r.along > 0 && Math.abs(r.across) < 2.3) most = Math.min(most, Math.sqrt((a.crash ? 0 : a.v ?? 0) ** 2 + 2 * C.LEAD * Math.max(0, r.along - 9)));
  most = Math.min(most, Math.sqrt(C.ROLL[stop.n > 1 ? 1 : 0] ** 2 + 2 * C.BRAKE * Math.max(0, C.ROLL_AT - along)));
  const acc = Math.max(-0.95 * car.brake, Math.min(4, (Math.min(most, Math.max(v, C.CRUISE)) - v) * 2)), sp = Math.max(v, 5);
  /* the wheel: held to that line as the road bends, with the car's own grip */
  const wmax = Math.max(0.02, yawRateFor(1, sp, car.grip)), W = 1.7, kd = (2 * 0.95 * W) / wmax, kp = (W * W) / (wmax * sp), slope = shut ? 0 : move / DT / sp, st = Math.max(-1, Math.min(1, -(lat - lat1) * kp - ((me.psi ?? 0) - slope) * kd));
  return { inp: { steer: st, slider: acc < 0 ? Math.max(-1, acc / car.brake) : sliderFor(acc, v, me.grade ?? 0, inputsOf(car, v).power, car.drag), signal: null }, most: Math.max(left > 1 ? 1.2 : 0, most), stop: { ...stop, lat: lat1 }, there: left <= 1 };
}

/* STRAIGHT TO THE PUMPS (a tap while it pulls in): the car where it would have come to rest. */
export function atOnce(es) {
  if (es.stop?.phase !== "in" || es.end) return es;
  const { world } = es; let me = { ...es.me }; const p = world.course.at[me.k ?? 0].layout.paths[me.route], left = YARD.STOP - alongRoad(world, me);
  me = { ...me, s: Math.min(me.s + left, p.length - 5), off: me.off + LANE / 2 + YARD.IN - acrossRoad(world, me), psi: 0, slip: 0, slipDot: 0, v: 0 };
  const w = { ...world, actors: world.actors.map((a) => (a.player ? { ...a, s: me.s, off: me.off, psi: 0, v: 0 } : a)) };
  return { ...es, me, world: w, strafe: 0, slip: 0, hand: undefined, stop: { ...es.stop, phase: "at" } };
}

/* BACK ON THE ROAD, past the station in its right lane, at the road's pace, with nobody close: the picture has been the station's screen. The racers there are gone and the next is a while off. */
export function driveOff(es) {
  const { world } = es, C = STATION, L = world.course.at[es.me.k ?? 0].layout, p = L.paths[es.me.route];
  const me = { ...es.me, s: Math.min(es.me.s + C.ON, p.length - 5), off: 0, psi: 0, slip: 0, slipDot: 0, signal: null, v: Math.min(C.ON_V, limitAt(world.course, es.me) ?? C.ON_V) };
  const at = { ...world.actors.find((a) => a.player), s: me.s, off: 0, psi: 0, v: me.v }, w = { ...world, actors: world.actors.map((a) => (a.player ? at : a)) };
  const actors = w.actors.filter((a) => a.player || (!a.climb && Math.hypot(...((r) => [r.along, r.across])(relOf(w, at, a))) > C.CLEAR));
  const laid = begun(es, { ...w, actors, ...(carsOf(es) === 1 ? {} : { target: Math.round(w.target * carsOf(es)) }) }), { perks } = es, fresh = newChainState();   // what was got at the stop, for this stretch (stopplay.js)
  return { ...es, ...fresh, ...(perks?.links || chainOf(es).FLOOR ? { chain: chainStep(fresh.chain, Math.max(perks.links ?? 0, chainOf(es).FLOOR ?? 0), world.t, chainOf(es)) } : {}), me, ...laid, ...(perks?.take?.police && es.lay?.sides && !(es.police?.traps.length) ? { police: { ...(es.police ?? newPolice([])), traps: trapsOn(sectionsLoop(es.lay), es.lay), near: {} } } : {}), strafe: 0, slip: 0, hand: undefined, stop: { ...es.stop, phase: null }, ...(es.climb ? { climb: { ...es.climb, now: null, near: {}, ahead: {}, show: null, crew: null, next: Math.max(es.climb.next, world.t + 6), call: perks?.call ? { ...perks.call, at: world.t, id: null } : null } } : {}) };
}
/* m to the next station's exit from `u` m round the loop, or null on a lap with none. */
export function gasAhead(lay, u, lap) { const d = (lay?.sides ?? []).filter((s) => s.station).map((s) => (((s.fork - u) % lap) + lap) % lap); return d.length ? Math.min(...d) : null; }
export const stationRoads = (lay) => (lay?.sides ?? []).flatMap((s, i) => (s.station ? [`lanes-${SIDE_BASE + i}-0`] : []));
/* What it leaves on the end card: the points kept, and those that were not banked. */
export function settled(es) { if (!es.stop) return null; const all = es.stop.phase ? 0 : Math.round(es.score ?? 0), kept = es.end ? coverOf(es, all) : 0; return { banked: es.stop.banked + kept, lost: all - kept, stops: es.stop.n, ...(kept ? { kept } : {}) }; }
