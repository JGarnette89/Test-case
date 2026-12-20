/* =====================================================================
   POTHOLES ON ENDLESS (Jay, 18 December 2026: "some road hazards like potholes and construction zones would add some flavor to the driving experience"; he picked potholes first, 18 December, after the hills).
   A pothole is a broken patch in one wheel's track of one lane of the lane sections' loop (sections.js). Drive a wheel into it and the car jolts and loses JOLT_DV m/s for that wheel; steer a little and you miss it.
   The traffic drives over them and is not slowed (they are the player's flavour, not the traffic's). Only where the run has the low camera (endless.js withLowCam), since only the 3D stage draws them.
   Where they are is fixed by the map, the same every run and every lap, so a player can learn them:
     - one every EVERY m round the lap, moved up to JITTER m either way [invented, for Jay: about one every 15 s at 110 km/h];
     - never within CLEAR m of a junction (a join, a split, a lane drop or add, the exit or the entrance), where the lanes are changing under the car and a pothole could sit in a lane being opened or closed;
     - in a whole lane at that spot (a lane still opening or closing is not one), centred in the left or the right wheel's track of a car centred in the lane, WHEEL m from the lane's centre, so a car driving
       down the middle of the lane hits it with one wheel and moving over by half a car's width misses it.
   Pure: no canvas, no clock. The sim's step (endless.js enTick) asks `holeHits`, the stage draws `potholes()` (three/world.js), and HighwayRun bounces the camera and the car with `joltOf`.
   ===================================================================== */
import { sectionsLoop, junctions, LAP, zonesOf, CLASSIC, roadSeedOf } from "./sections.js";
import { loadMap } from "../map/load.js";
import { rng } from "../core/rng.js";

export const EVERY = 450, JITTER = 150;   // m [invented, for Jay]
export const CLEAR = 150;                  // m either side of a junction [invented: sections.js LEVEL, where the road is also kept level]
export const HALF_LEN = 1.9, HALF_WID = 0.7;   // m: the pothole's half length along the road and half width across: 3.8 by 1.4 m, near a lane dash's 4.5 m, which shows from about 80 m, a big one, since from the low camera a flat patch on the road shows only a few pixels deep until it is near; 1.8 by 1.1 showed as a sliver at 40 m, 2.8 by 1.4 little more [invented, for Jay; instrument: rendered]
export const WHEEL = 0.75;                 // m: a wheel's track from the middle of a car 1.8 m wide [restated: three/actors.js CAR's width, less a tyre's half width]
export const LANE_W = 3.6;                 // m [restated: map/format.js LANE]
export const JOLT_DV = 1.4;                // m/s lost for each wheel that drops in: about 5 km/h a wheel, 10 for front and back [invented, for Jay: "lose a bit of speed"]
export const CAR_LEN = 4.5, CAR_WID = 1.8; // m: the player's wheels are at the corners of this, less a tyre [restated: three/actors.js CAR]
const SEED = 0x9e3779b9;


const memo = new WeakMap();
/* Every pothole on the loop: { id, road, s, u, lane, side, x, y, z, h (radians: the road's heading), g (the road's grade there) }. Worked out once a layout.
   `lay` (sections.js layoutOf; Jay, 20 December: a different road every run): the potholes of that road, drawn from its own seed; absent, the classic lap's, as before. */
export function potholes(lay = CLASSIC) {
  if (memo.has(lay)) return memo.get(lay);
  const map = sectionsLoop(lay), L = loadMap(map), J = junctions(lay), zones = zonesOf(lay), rand = rng(lay.seed == null ? SEED : (SEED ^ roadSeedOf(lay.seed)) >>> 0), out = [];
  const nearJunction = (u) => J.some((j) => { const d = Math.abs(((u - j.u) % LAP + LAP * 1.5) % LAP - LAP / 2); return d < CLEAR; });
  for (let u0 = EVERY / 2; u0 < LAP; u0 += EVERY) {
    const u = u0 + (rand() * 2 - 1) * JITTER, pickLane = rand(), pickSide = rand();
    if (nearJunction(u)) continue;
    if (zones.some((z) => u > z.u0 - CLEAR && u < z.u1 + CLEAR)) continue;   // none in a work zone (sections.js ZONES): its barrels and its merge are the hazard there
    const i = J.findIndex((j, n) => j.u <= u && u < (n + 1 < J.length ? J[n + 1].u : J[0].u + LAP));
    if (i < 0) continue;
    const road = L.roads.find((r) => r.id === map.roads[i].id), s = u - J[i].u;
    if (!road || s < 0 || s > road.length) continue;
    let k = 1; while (k < road.at.length - 1 && road.at[k] < s) k++;
    const f = Math.min(1, Math.max(0, (s - road.at[k - 1]) / (road.at[k] - road.at[k - 1] || 1))), a = road.pts[k - 1], b = road.pts[k];
    const lerp = (p, q) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: (p.z ?? 0) + ((q.z ?? 0) - (p.z ?? 0)) * f });
    const c = lerp(a, b), left = lerp(road.left[k - 1], road.left[k]), right = lerp(road.right[k - 1], road.right[k]);
    const width = Math.hypot(right.x - left.x, right.y - left.y), lanes = Math.floor(width / LANE_W + 0.05);
    if (lanes < 2) continue;   // never the only lane: there is always one to pass in
    const lane = Math.min(lanes - 1, Math.floor(pickLane * lanes)), side = pickSide < 0.5 ? -1 : 1;
    const ax = (right.x - left.x) / width, ay = (right.y - left.y) / width, across = (lane + 0.5) * LANE_W + side * WHEEL;   // from the left edge
    const h = Math.atan2(b.y - a.y, b.x - a.x), run = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    out.push({ id: `pot-${out.length}`, road: road.id, s, u, lane, side, lanes, x: left.x + ax * across, y: left.y + ay * across, z: c.z, h, g: ((b.z ?? 0) - (a.z ?? 0)) / run });
  }
  memo.set(lay, out);
  return out;
}

/* Is (x, y) inside pothole `p`? Its outline is an ellipse HALF_LEN along the road by HALF_WID across. */
export function inHole(p, x, y) {
  const dx = x - p.x, dy = y - p.y, c = Math.cos(p.h), s = Math.sin(p.h), along = dx * c + dy * s, across = -dx * s + dy * c;
  return (along / HALF_LEN) ** 2 + (across / HALF_WID) ** 2 <= 1;
}

/* The player's four wheels, where they touch the road, from its pose { x, y, heading (degrees) }. */
export function wheelsOf(pose, len = CAR_LEN, wid = CAR_WID) {
  const h = ((pose.heading ?? 0) * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), fx = len * 0.35, sy = wid / 2 - 0.15;
  return [[fx, -sy], [fx, sy], [-fx, -sy], [-fx, sy]].map(([a, b]) => ({ x: pose.x + c * a - s * b, y: pose.y + s * a + c * b }));
}

/* One tick: which wheels are in a pothole now (["pot-3:0", ...], a wheel by its index), and how many have just dropped in (were not in one the tick before, `was`). */
export function holeHits(holes, pose, was = []) {
  const now = [], wheels = wheelsOf(pose);
  for (const p of holes) {
    if (Math.abs(p.x - pose.x) > 8 || Math.abs(p.y - pose.y) > 8) continue;
    wheels.forEach((w, i) => { if (inHole(p, w.x, w.y)) now.push(`${p.id}:${i}`); });
  }
  const prev = new Set(was);
  return { now, dropped: now.filter((k) => !prev.has(k)).length };
}

/* THE JOLT, drawn: a wheel dropping in kicks the car down and it bounces back, `dt` s after it, in metres (negative is down). A damped bounce: JOLT_M at first, JOLT_HZ, gone in about 0.4 s [invented, for Jay]. */
export const JOLT_M = 0.09, JOLT_HZ = 7, JOLT_TAU = 0.12;
export const joltOf = (dt, wheels = 1) => (dt == null || dt < 0 || dt > 0.6 ? 0 : -JOLT_M * Math.min(2, wheels) * Math.exp(-dt / JOLT_TAU) * Math.cos(2 * Math.PI * JOLT_HZ * dt));
