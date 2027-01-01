/* A RUN STARTED BEFORE A SIDE ROAD (verify-race, verify-swim, measure/swim-met.mjs): the game's own run, moved to the exit lane of side road `i`. */
import { newEndless, withLowCam } from "../../src/game/endless.js";
import { step, DT } from "../../src/sim/crossing.js";
import { pacerStep } from "../../src/sim/scene.js";
import { uOf, LAP } from "../../src/game/sections.js";
import { exitOf } from "../../src/game/sideroads.js";
import { withDriver, placePlayer, driverPose } from "../../src/sim/drive.js";
import { spotOf } from "../../src/game/police.js";

/* What Game.jsx asks of an Endless run, on a clear summer day. */
export const OPTS = Object.freeze({ sections: true, vary: true, sides: true, reckless: true, race: true, police: true, pace: true, cond: { time: "day", season: "summer", weather: "clear" } });
const forkOf = (C, road) => { for (let k = 0; k < C.at.length; k++) for (const [route, p] of Object.entries(C.at[k].layout?.paths ?? {})) if (String(C.at[k].layout.legs[p.to]?.road) === road) return { k, route, p }; return null; };
/* In a side road's exit lane, about `back` m before the fork, with the traffic settled round the car (as newEndless settles a start): back along the lane from node to node. */
export function atFork(seed, i, o = {}, back = 520) {
  const es = newEndless(seed, { ...OPTS, ...o }), C = es.world.course, road = `lanes-${100 + i}-0`;
  let { k, route, p } = forkOf(C, road), d = p.stopAt;
  while (d < back + 250) {
    const lane = C.at[k].layout.legs[p.from].inLane.id; let prev = null;
    C.at.forEach((n, j) => { for (const [r, q] of Object.entries(n.layout?.paths ?? {})) if (n.layout.legs[q.to]?.outLane?.id === lane && q.intent === "straight" && !/^lanes-1\d\d-/.test(n.layout.legs[q.from].road)) prev = { k: j, route: r, p: q }; });
    if (!prev) break;
    ({ k, route, p } = prev); d += p.stopAt;
  }
  const sight = es.world.shapeSight, s0 = Math.max(5, Math.min(p.stopAt - 5, d - back - 250));
  let me = { ...es.me, k, route, s: s0, off: 0, psi: 0, v: 30 }, world = { ...es.world, shapeSight: 40, actors: es.world.actors.filter((a) => a.player) };
  for (let t = 0; t < 8; t += DT) { me = pacerStep(me, world); world = step(withDriver(world, me)); }
  world = { ...placePlayer(world, me), shapeSight: sight };
  return withLowCam({ ...es, me, world, t0: world.t });
}
/* About `back` m before the speed trap `i` of the lap's (police.js; trapsOn's order), in the middle of its road, the traffic settled round the car, at `v` m/s. */
export function atTrap(seed, i, o = {}, back = 700, v = 33) {
  const es = newEndless(seed, { ...OPTS, police: true, ...o }), C = es.world.course, at = spotOf(C, es.police.traps[i]);
  let { k, route, s } = at, p = C.at[k].layout.paths[route];
  s -= back + v * 8;
  while (s < 5) {
    const lane = C.at[k].layout.legs[p.from].inLane.id; let prev = null;
    C.at.forEach((n, j) => { for (const [r, q] of Object.entries(n.layout?.paths ?? {})) if (n.layout.legs[q.to]?.outLane?.id === lane && q.intent === "straight") prev = { k: j, route: r, p: q }; });
    if (!prev) { s = 5; break; }
    ({ k, route, p } = prev); s += p.length - 0;
  }
  const sight = es.world.shapeSight; let me = { ...es.me, k, route, s, off: 0, psi: 0, v }, world = { ...es.world, shapeSight: 40, actors: es.world.actors.filter((a) => a.player) };
  for (let t = 0; t < 8; t += DT) { me = pacerStep(me, world); world = step(withDriver(world, me)); }
  world = { ...placePlayer(world, me), shapeSight: sight };
  return withLowCam({ ...es, me, world, t0: world.t });
}
/* Which way a hand that means to take side road `side` wants to go (endless-drive.mjs swimmer's `dir`): toward its exit's lanes from 1000 m before the fork until in one of them, then on along the lane. */
export const toSide = (side) => (e) => {
  if (e.sec >= 100) return 0;
  const L = e.world.course.at[e.me.k ?? 0]?.layout, p = L?.paths?.[e.me.route], leg = p && L.legs[e.me.s > p.clearAt ? p.to : p.from];
  if (leg?.lane == null) return 0;
  const at = driverPose(e.me, e.world.course), u = uOf(at.x, at.y), S = e.lay.sides, to = (((S[side].fork - u) % LAP) + LAP) % LAP;
  if (to > 1000) return 0;
  for (let k = 0; k < leg.lanes; k++) { const l = leg.lanes - 1 - ((leg.lanes - 1 - leg.lane) + (k % 2 ? 1 : -1) * Math.ceil(k / 2)), now = exitOf(e.lay, u, LAP, leg.lanes - 1 - l); if (l >= 0 && l < leg.lanes && now === side) return Math.sign(l - leg.lane); }
  return 0;
};
