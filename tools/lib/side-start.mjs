/* A RUN STARTED BEFORE A SIDE ROAD (verify-race, verify-swim, measure/swim-met.mjs): the game's own run, moved to the exit lane of side road `i`. */
import { newEndless, withLowCam } from "../../src/game/endless.js";
import { step, DT } from "../../src/sim/crossing.js";
import { pacerStep } from "../../src/sim/scene.js";
import { withDriver, placePlayer } from "../../src/sim/drive.js";

/* What Game.jsx asks of an Endless run, on a clear summer day. */
export const OPTS = Object.freeze({ sections: true, vary: true, sides: true, reckless: true, race: true, pace: true, cond: { time: "day", season: "summer", weather: "clear" } });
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
