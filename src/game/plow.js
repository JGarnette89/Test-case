/* =====================================================================
   THE SNOW PLOW (Jay, 23 December 2026: "Maybe a chance for rivals/street racers for example, or bad weather (deep snow with plows)"; "Snow plows making the road better is good, but let's take it a step further and affect how the
   drivers actually interact with the road"; 24 December: "Add plows"). Endless only, on the side roads that have one (sideroads.js `plow`).

   WHAT IT DOES. It drives the right lane at KMH, far slower than anybody else, and scrapes it down to the road (sim/tracks.js BLADE, PLOWED): behind it is the best grip on a snow road, deep snow's too, and it fills in slowly. So the
   choice is the player's: the clear strip and the queue behind the plow, or the loose snow beside it, which is the only way past.

   WHERE IT IS. It has been at work before the player comes: once the road's fork is within LAY m, the first HEAD m of its lane are scraped, as if it had just driven them; and it is put at the end of that strip once the player is on the road, which
   is out of their sight and inside the traffic's window. One a road each time the player comes by. Off its road the blade is up, and it drives AWAY km/h until the traffic's window leaves it behind.

   Pure: no React, no three, no canvas.
   ===================================================================== */
import { carFor, poseOf } from "../sim/crossing.js";
import { driver, PERSONAL } from "../sim/traffic.js";
import { driverRoad } from "../sim/skill.js";
import { exitSAt } from "../sim/graph.js";
import { admissible } from "../sim/placement.js";
import { placeOn, middleOf, anyPlace } from "../sim/bare.js";
import { scrape, buried } from "../sim/tracks.js";
import { LANE } from "../map/format.js";
import { waysOnto } from "./putcar.js";
import { SIDE_BASE } from "./sideroads.js";

export const PLOW = Object.freeze({
  KMH: 50, AWAY: 85,          // [invented, for Jay]
  LAY: 900, HEAD: 470,        // m [invented: the first over the farthest sight, the second between that and the traffic's window (endless.js WINDOW_AHEAD)]
  ROOM: 60,                   // m farther on it may be put, where somebody is there [invented]
  /* Who drives it: sees everything, sure, and by the book. */
  RATINGS: Object.freeze({ observation: 1, confidence: 0.6, steering: 1, braking: 1, knowledge: 1, compliance: 1 }),
});
export const PLOW_PAINT = "#e8641b";
const roadIs = (i) => `lanes-${SIDE_BASE + i}-0`;

/* The way on to the right lane of road `road`. */
const rightWay = (course, road) => waysOnto(course, road).reduce((best, w) => { const pos = (q) => { const l = course.at[q.k].layout.legs[q.p.to]; return l.pos ?? l.lane ?? 0; }; return !best || pos(w) > pos(best) ? w : best; }, null);

/* ONE TICK of it, after the sim's. `st`: { side, laid, id } or null; `near`: the side roads with a plow whose fork is ahead of the player or that they are on, [{ side, to, on }], `to` m to its fork, less than 0 past it,
   `on` once they are on it; `sight` m: nothing is put nearer than that. Returns { world, st }. */
export function plowTick(st, world, near, sight, cfg = PLOW) {
  const here = near.find((n) => n.side === st?.side) ?? near.find((n) => n.to < cfg.LAY);
  if (!here) return { world: put(world, cfg), st: null };
  if (st?.side !== here.side) st = { side: here.side, laid: false, id: null };
  const road = roadIs(here.side), w = st.id == null ? rightWay(world.course, road) : null;
  if (!st.laid && w) {
    const s = exitSAt(world.course, w.k, w.route, 200), at = s == null ? null : anyPlace(world, { k: w.k, route: w.route, s });
    if (at) {
      let from = 0; while (from < at.end && !buried(from, at.end)) from += 2;
      world = scrape(world, at, at.pos * LANE + LANE / 2, from, cfg.HEAD, (u) => world.t - (cfg.HEAD - u) / (cfg.KMH / 3.6));
      st = { ...st, laid: true };
    }
  }
  if (st.laid && st.id == null && w && here.on) {
    const a = plowAt(world, w, Math.max(cfg.HEAD, sight - here.to), cfg);
    if (a) {
      const at = placeOn(world, a), x = middleOf(a, at);
      world = scrape({ ...world, spawned: (world.spawned ?? 0) + 1, actors: [...world.actors, a] }, at, x, cfg.HEAD, at.u, () => world.t);
      st = { ...st, id: a.id };
    }
  }
  return { world: put(world, cfg), st };
}
/* The blade is down on a road under snow, and up anywhere else. */
function put(world, cfg) {
  if (!world.actors.some((a) => a.plow)) return world;
  return { ...world, actors: world.actors.map((a) => {
    if (!a.plow || a.crash) return a;
    const v = (placeOn(world, a) ? cfg.KMH : cfg.AWAY) / 3.6;
    return a.plow.v === v ? a : { ...a, plow: { v }, v0: v };
  }) };
}
function plowAt(world, w, from, cfg) {
  const v = cfg.KMH / 3.6;
  for (let u = from; u <= from + cfg.ROOM; u += 10) {
    const s = exitSAt(world.course, w.k, w.route, u);
    if (s == null || s < w.p.clearAt + 5 || s > w.p.length - 5) continue;
    const a = { ...carFor(world, world.spawned ?? 0, w.k, w.route, null, "truck"), s, v, placed: world.t }, who = driver(driverRoad(world, a), world.seed, a.n, cfg.RATINGS, null, "truck", 0);
    for (const k of PERSONAL) a[k] = who[k];
    const plow = { ...a, kind: "plow", v0: v, plow: { v }, plan: [], want: null, weave: 0, colour: PLOW_PAINT };
    if (admissible(world, plow, { poseOf, all: false }).ok) return plow;
  }
  return null;
}
