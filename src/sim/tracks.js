/* =====================================================================
   TRACKS IN THE SNOW (Jay, 23 December 2026: "The lane-free snow zones worked well, id like to see the cars make fresh tracks if possible,
   including the user car"; and asked whether a car in someone's tracks should hold the road better: "Yes for sure, better grip in the
   tracks"). Only on a road with no lanes to see (bare.js, `world.bare`).

   WHAT IS KEPT. How packed the snow is, 0 fresh to 1 packed hard, in cells ROW m along the road and CELL m across it. Every wheel path of
   every car, the player's too, packs the cells it runs over, each pass STEP of what is left; and the snow fills them again, over FILL s, back
   to the road's OLD tracks: those of whoever went before, which wander over it as those drivers did. The same places are the ones drawn
   (three/surroundings.js the old ones, three/snowtracks.js the fresh), and the darker a track is drawn the more it holds: `darkOf`.

   WHAT IT DOES. A car's grip and its braking are HOLD's, by how packed the snow under its two sides is, each side half: from a little under
   the weather's own snow (conditions.js) in fresh snow to well over it in a packed track, and always under a cleared road's.
     - the player's car: endless.js snowHold, into the car's grip and brakes;
     - the traffic: the most they can brake (crossing.js), and the room they leave for it. Bends are not in it: they take them well inside even fresh snow's grip.
     - and a driver who reads the road well steers for the best track near where they mean to be (bare.js bareStep); a poor one is found out of them more.

   DEEP SNOW (`world.deep`, those of the bare roads it lies on; Jay, 23 December, having driven the tracks: "I think an extra deep snow road type is needed, where the tracks don't help much at all and the car slides even
   more if you push it without the right tire on"). The same tracks are made there, and they hold little better than the snow beside them: DEEP.

   Pure: a tick makes new rows, and shares the rest with the world before it. No React, no DOM.
   ===================================================================== */
import { widthOf } from "./traffic.js";
import { LANE } from "../map/format.js";

export const TRACKS = Object.freeze({
  ROW: 2, CELL: 0.25,             // m along and across [instrument]
  STEP: 0.35,                      // of the loose snow left that one wheel path packs [invented]
  OLD: 0.4,                       // how packed the old tracks are [invented]
  FILL: 120,                      // s for a track to fill to a third of what it was [invented]
  HALF: 0.25, EDGE: 0.7,          // m either side of a wheel's own line: packed whole within the first, not at all beyond the second [invented: wider than a tyre, so a car needs no surgeon's hand to be in a track]
  HOLD: Object.freeze([0.55, 0.8]),   // the share of a dry road's grip and braking in fresh snow, and in a track packed hard (snow weather's own is 0.6) [invented, for Jay]
  DEEP: Object.freeze([0.44, 0.5]),   // ...and the same in deep snow [invented, for Jay]
  EASE_S: 0.25,                   // s over which a car's grip follows what is under it [invented]
  REACH: 1.2, TRY: 0.3,           // m: how far to either side of where they mean to be a driver looks for a track, and how finely [invented]
  PULL: 0.8,                      // the share of the way the best reader of the road goes to it [invented]
  FAR: 0.15, KEEP: 0.05,          // packing given up for a metre from where they mean to be, and for a metre from where they are [invented]
  GAUGE_IN: 0.2,                  // m from a vehicle's side to the middle of its wheels [invented: 0.7 m either side of a car's middle]
});
/* Where a vehicle's wheel paths are, either side of its middle, m. */
export const gaugeOf = (a) => widthOf(a) / 2 - TRACKS.GAUGE_IN;
const OLD_GAUGE = 0.7;

/* THE OLD TRACKS: how far off its lane's middle (m, + right) the track of lane i runs at `u` along a road `end` m long; none at its ends, where the lanes can be seen. */
const inAt = (u, end) => { const c = Math.max(0, Math.min(1, (Math.min(u, end - u) - 30) / 60)); return c * c * (3 - 2 * c); };
export const oldTrack = (i, u, end) => inAt(u, end) * (1.5 * Math.sin(u / 41 + i * 2.3) + 0.9 * Math.sin(u / 23 + i * 4.1));
export const buried = (u, end) => inAt(u, end) > 0.5;   // the road is under packed snow from edge to edge
export const marked = (u, end) => inAt(u, end) > 0.7;   // ...and well on to it (its sheet is drawn in lengths of 8 m): where a fresh mark is drawn, so none lies on the bare road
/* ...held on the road, `w` m of lanes wide: the middle of the track, m right of the road's left edge. */
export const oldLine = (i, u, end, w) => Math.max(1.3, Math.min(w - 1.3, (i + 0.5) * LANE + oldTrack(i, u, end)));

export const print = (d) => { const x = Math.abs(d); return x <= TRACKS.HALF ? 1 : x >= TRACKS.EDGE ? 0 : (TRACKS.EDGE - x) / (TRACKS.EDGE - TRACKS.HALF); };
function oldAt(x, u, at) {
  if (!buried(u, at.end)) return 0;
  let p = 0;
  for (let i = 0; i < at.across; i++) { const d = x - oldLine(i, u, at.end, at.across * LANE); p = Math.max(p, print(d - OLD_GAUGE), print(d + OLD_GAUGE)); }
  return p * TRACKS.OLD;
}
const LUMP = 32;   // rows kept together, so a tick copies little
const rowAt = (road, r) => road?.[Math.floor(r / LUMP)]?.[r % LUMP] ?? null;

const left = (row, c, t) => row[2 * c] * Math.exp(-Math.max(0, t - row[2 * c + 1]) / TRACKS.FILL);   // what the snow has not filled yet

/* HOW PACKED it is at `x` m right of the road's left edge, `u` along it, at `t`. `at` is bare.js placeOn's. */
export function packedAt(world, at, u, x, t = world.t ?? 0) {
  const c = Math.floor(x / TRACKS.CELL), row = rowAt(world.tracks?.[at.road], Math.floor(u / TRACKS.ROW)), old = oldAt(x, u, at);
  if (!row || c < 0 || 2 * c >= row.length || !row[2 * c]) return old;
  return Math.max(old, left(row, c, t));
}
/* ...under a vehicle whose middle is at `x`: its two sides, half each. */
export const packedUnder = (world, a, at, u, x) => { const g = gaugeOf(a); return (packedAt(world, at, u, x - g) + packedAt(world, at, u, x + g)) / 2; };
export const holdOf = (p, deep = false) => { const [fresh, packed] = deep ? TRACKS.DEEP : TRACKS.HOLD; return fresh + (packed - fresh) * p; };

/* ONE TICK: the snow after every car has driven from where it is in `was` to where it is in `now`. `placeOf(world, a)`: bare.js placeOn; `middleOf(world, a, at)`: how far right of the road's left edge its middle is. */
export function trackStep(was, now, placeOf, middleOf) {
  if (!now.bare) return now;
  let tracks = was.tracks ?? {}, own = null;
  const before = new Map(), fresh = new Set(), t = now.t ?? 0;
  for (const a of now.actors) {
    if (a.crash || a.shadow || !(a.v > 0)) continue;
    const at = placeOf(now, a);
    if (!at) continue;
    if (!before.size) for (const b of was.actors) before.set(b.id, b);
    const b = before.get(a.id), at0 = b && placeOf(was, b);
    if (at0?.road !== at.road) continue;
    const r0 = Math.floor(at0.u / TRACKS.ROW), r1 = Math.floor(at.u / TRACKS.ROW);
    if (r1 <= r0 || r1 - r0 > 4) continue;
    const x1 = middleOf(now, a, at), g = gaugeOf(a), n = Math.ceil((at.across * LANE) / TRACKS.CELL);
    for (let r = r0 + 1; r <= r1; r++) {
      if (r < 0) continue;
      /* its own copy of whatever this tick changes, once */
      if (!own) { own = new Set(); tracks = { ...tracks }; }
      if (!own.has(at.road)) { own.add(at.road); tracks[at.road] = [...(tracks[at.road] ?? [])]; }
      const road = tracks[at.road], k = Math.floor(r / LUMP), key = `${at.road}:${k}`;
      if (!own.has(key)) { own.add(key); road[k] = [...(road[k] ?? new Array(LUMP).fill(null))]; }
      const j = r % LUMP, rk = `${key}:${j}`;
      if (!fresh.has(rk)) { fresh.add(rk); road[k][j] = road[k][j] ? road[k][j].slice() : new Float32Array(2 * n); }
      const row = road[k][j], u = (r + 0.5) * TRACKS.ROW;
      for (const w of [x1 - g, x1 + g]) for (let c = Math.max(0, Math.floor((w - TRACKS.EDGE) / TRACKS.CELL)); c <= Math.min(n - 1, Math.floor((w + TRACKS.EDGE) / TRACKS.CELL)); c++) {
        const x = (c + 0.5) * TRACKS.CELL, f = print(x - w);
        if (!f) continue;
        const p = Math.max(oldAt(x, u, at), left(row, c, t));
        row[2 * c] = p + (1 - p) * TRACKS.STEP * f; row[2 * c + 1] = t;
      }
    }
  }
  return tracks === now.tracks ? now : { ...now, tracks };
}

/* THE BEST TRACK near `want` (both m from the road's left edge), for a driver at `here`, `u` along the road. */
export function bestLine(world, a, at, u, want, here) {
  const score = (x) => packedUnder(world, a, at, u, x) - TRACKS.FAR * Math.abs(x - want) - TRACKS.KEEP * Math.abs(x - here);
  let best = want, top = score(want);
  for (let d = TRACKS.TRY; d <= TRACKS.REACH + 1e-9; d += TRACKS.TRY) for (const x of [want - d, want + d]) { const s = score(x); if (s > top + 1e-9) { top = s; best = x; } }
  return best;
}
/* The grip under a car, eased from what it was. */
export const easeHold = (was, to, dt) => was + (to - was) * Math.min(1, dt / TRACKS.EASE_S);

/* HOW DARK A TRACK IS DRAWN, by how packed it is: from the snow's own colour to nearly the road's. */
export const SNOW_ROAD = 0xbcc5cf, PACKED = 0x3f464e;
/* ...and in deep snow, which is whiter, a rut goes down to more snow: never more than DEEP_DARK of the way to the road's colour, since it holds little better. */
export const DEEP_ROAD = 0xdbe2ea, DEEP_DARK = 0.45;
export function darkOf(p, deep = false) {
  let out = 0;
  if (deep) p *= DEEP_DARK;
  for (const s of [16, 8, 0]) { const a = ((deep ? DEEP_ROAD : SNOW_ROAD) >> s) & 255, b = (PACKED >> s) & 255; out |= Math.round(a + (b - a) * p) << s; }
  return out;
}
