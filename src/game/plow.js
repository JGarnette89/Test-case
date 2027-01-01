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
import { exitSAt, approachSAt, poseOnGraph } from "../sim/graph.js";
import { admissible } from "../sim/placement.js";
import { placeOn, middleOf, anyPlace } from "../sim/bare.js";
import { scrape, buried } from "../sim/tracks.js";
import { LANE } from "../map/format.js";
import { waysOnto } from "./putcar.js";
import { usable } from "./hothead.js";
import { SIDE_BASE, PLOW_PAINT } from "./sideroads.js";

export const PLOW = Object.freeze({
  KMH: 50, AWAY: 85,          // [invented, for Jay]
  LAY: 900, HEAD: 470,        // m [invented: the first over the farthest sight, the second between that and the traffic's window (endless.js WINDOW_AHEAD)]
  WINDOW: 490, WAIT: 1.5,     // m ahead of the player it is put at most, inside the traffic's window; s it waits for a gap in its lane there [invented]
  REACH: 3.5,                 // m from its middle to its blade (three/actors.js): the snow is gone from there back (Jay, 24 December: "can it remove the snow closer to the front")
  /* Who drives it: sees everything, sure, and by the book. */
  RATINGS: Object.freeze({ observation: 1, confidence: 0.6, steering: 1, braking: 1, knowledge: 1, compliance: 1 }),
});
const roadIs = (i) => `lanes-${SIDE_BASE + i}-0`;

/* The way on to the right lane of road `road`. */
export const rightWay = (course, road) => waysOnto(course, road).reduce((best, w) => { const pos = (q) => { const l = course.at[q.k].layout.legs[q.p.to]; return l.pos ?? l.lane ?? 0; }; return !best || pos(w) > pos(best) ? w : best; }, null);

/* WHERE A STRIP LIES, for whoever draws it (three/plowstrip.js): { x, y, z, rot } of the middle of road `road`'s right lane `u` m along it, or null. The road is two lanes of the course end to end: out of the node it leaves, then up to the one it
   ends at. */
export function stripAt(course, road, u) {
  const w = rightWay(course, road), s = w && exitSAt(course, w.k, w.route, u);
  if (s != null && s <= w.p.length) return poseOnGraph(course, w.k, w.route, s);
  const e = endWay(course, road), s2 = e && approachSAt(course, e.k, e.route, u);
  return s2 != null && s2 >= 0 ? poseOnGraph(course, e.k, e.route, s2) : null;
}
const ends = new WeakMap();
export function endWay(course, road) {
  let m = ends.get(course);
  if (!m) ends.set(course, (m = new Map()));
  if (!m.has(road)) {
    let best = null, top = -1;
    course.at.forEach((spot, k) => { for (const [route, p] of Object.entries(spot.layout?.paths ?? {})) { const l = spot.layout.legs[p.from], pos = l?.pos ?? l?.lane ?? 0; if (String(l?.road) === road && pos > top) { top = pos; best = { k, route }; } } });
    m.set(road, best);
  }
  return m.get(road);
}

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
      world = scrape(world, at, at.pos * LANE + LANE / 2, from, cfg.HEAD, (u) => world.t - (cfg.HEAD - u) / (cfg.KMH / 3.6), true);
      st = { ...st, laid: true };
    }
  }
  if (st.laid && st.id == null && w && here.on) {
    const from = Math.max(cfg.HEAD, sight - here.to), to = Math.max(from, cfg.WINDOW - here.to);
    let a = plowAt(world, w, from, to, cfg);
    /* nowhere in a full lane for WAIT s: whoever is in its way there, out of the player's sight, gives up their place */
    if (!a && st.since != null && world.t - st.since > cfg.WAIT) {
      const room = { ...world, actors: world.actors.filter((q) => { const at = usable(q) || q.kind === "truck" ? anyPlace(world, q) : null; return !(at?.road === road && at.u > from - 40 && at.u < to + 60 && at.pos === at.across - 1); }) };
      a = plowAt(room, w, from, to, cfg); if (a) world = room;
    }
    if (!a && st.since == null) st = { ...st, since: world.t };
    if (a) {
      const at = placeOn(world, a), x = middleOf(a, at);
      world = scrape({ ...world, spawned: (world.spawned ?? 0) + 1, actors: [...world.actors, a] }, at, x, cfg.HEAD, at.u + cfg.REACH, () => world.t);
      st = { side: st.side, laid: true, id: a.id };
    }
  }
  return { world: put(world, cfg), st };
}
/* The blade is down on a road under snow, and up anywhere else. */
function put(world, cfg) {
  if (!world.actors.some((a) => a.plow)) return world;
  return { ...world, actors: world.actors.map((a) => {
    if (!a.plow || a.crash) return a;
    const v = (placeOn(world, a) ? cfg.KMH / (world.weather?.pace ?? 1) : cfg.AWAY) / 3.6;   // its own pace, whatever the snow makes of everybody else's
    return a.plow.v === v ? a : { ...a, plow: { ...a.plow, v }, v0: v };
  }) };
}
function plowAt(world, w, from, to, cfg) {
  const v = cfg.KMH / 3.6;
  for (let u = from; u <= to; u += 10) {
    const s = exitSAt(world.course, w.k, w.route, u);
    if (s == null || s < w.p.clearAt + 5 || s > w.p.length - 5) continue;
    const a = { ...carFor(world, world.spawned ?? 0, w.k, w.route, null, "truck"), s, v, placed: world.t }, who = driver(driverRoad(world, a), world.seed, a.n, cfg.RATINGS, null, "truck", 0);
    for (const k of PERSONAL) a[k] = who[k];
    const plow = { ...a, kind: "plow", v0: v, plow: { v, reach: cfg.REACH }, plan: [], want: null, weave: 0, colour: PLOW_PAINT };
    if (admissible(world, plow, { poseOf, all: false }).ok) return plow;
  }
  return null;
}
