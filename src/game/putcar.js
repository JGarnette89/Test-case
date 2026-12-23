/* =====================================================================
   A CAR PUT ON A ROAD AHEAD (the street racers waiting on a side road, race.js; Jay, 23 December). The sim's own arrival (crossing.js carFor), its next number, standing in a lane of road `road` past the node the road
   leaves, `from` m along it or up to SPAN m more, 2.5 times that where there is no room, at `v`; and only where the sim's one test for a car to appear in the stream says it may (sim/placement.js admissible: a lane, room both ways, nobody beside). The caller
   keeps it out of the player's sight. Returns the car, not yet in the world, or null where there is no room this tick. Pure.
   ===================================================================== */
import { carFor, poseOf } from "../sim/crossing.js";
import { exitSAt } from "../sim/graph.js";
import { admissible } from "../sim/placement.js";
import { rng } from "../core/rng.js";

const SPAN = 80;   // m [invented]
/* Every way on to a road from the node it leaves: [{ k, route, p }], once a course. */
const ways = new WeakMap();
export function waysOnto(course, road) {
  let m = ways.get(course);
  if (!m) ways.set(course, (m = new Map()));
  if (!m.has(road)) {
    const out = [];
    course.at.forEach((spot, k) => { for (const [route, p] of Object.entries(spot.layout?.paths ?? {})) if (String(spot.layout.legs[p.to]?.road) === String(road)) out.push({ k, route, p }); });
    m.set(road, out);
  }
  return m.get(road);
}
export function putCar(world, { road, from, v, n = 0 }) {
  const all = waysOnto(world.course, road), r = rng((world.seed ?? 1) * 3571 + (world.tick ?? 0) * 13 + n * 7 + 1);
  for (let tries = 0; tries < 6 && all.length; tries++) {
    const w = all[Math.floor(r() * all.length)], s = exitSAt(world.course, w.k, w.route, from + r() * SPAN * (tries < 3 ? 1 : 2.5));
    if (s == null || s < w.p.clearAt + 5 || s > w.p.length - 5) continue;
    const car = { ...carFor(world, world.spawned ?? 0, w.k, w.route, null, "car"), s, v, placed: world.t };
    if (admissible(world, { ...car, v0: Math.max(car.v0, v) }, { poseOf, all: false }).ok) return car;
  }
  return null;
}
