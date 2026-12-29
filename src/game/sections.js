/* =====================================================================
   LANE SECTIONS (Jay, 16 December 2026): "Could we tie the highway lanes to the wave? For example, each wave leads you into a new section of highway with a different amount of lanes (2-7).
   I want to see how the game plays with both wider and narrow sections." An experiment: Endless on a longer loop of its own, cut into SECTIONS of 2 to 7 lanes, and the wave goes up by one each time
   the player drives into the next section (endless.js enTick). Pure, no React: a check in Node builds the same map the screen does.

   BUILT ONLY FROM WHAT THE NETWORK SUPPORTS (map/highway.js's rule: lane counts change at junctions, never mid-road):
   - MORE LANES at a plain two-road join: the through lanes carry on and the new ones open on the curb side, empty, and fill as cars move over (sim/lanes.js pairs straight lanes from the centre).
   - FEWER LANES one at a time, by the lane drop of DECISIONS 10.145 (`accel.start.drop`): the curb lane carries on as a lane that ends, open DROP_OPEN m then closing over its taper, and
     whoever is in it merges left by the acceleration lane's own merge. Dropping more than one lane is that many drops in a row, DROP_ROAD m apart.
   - THE MEDIAN EDGE STAYS STRAIGHT. A one-way road's lanes are centred on its centreline, so two roads of different widths sharing a centreline jog every through lane sideways at the join
     (half a lane per lane added, over the few metres of the join's path: sim/graph.js pathBetween). Here each section's centreline sits (lanes - 3) / 2 lanes right of the loop's line, so the
     left (median) edge and every through lane run straight across a join and only the curb side moves; a 3-lane section lies exactly where the old loop's road did. The joins are explicit nodes
     (map/load.js) half way between the two ends, which are never more than SNAP from it (at most MAX_ADD lanes added at once: 5.4 m apart, 2.7 m each from the node).

   THE LAYOUT [invented, for Jay; each number is the map's, not the sim's]: a stadium like testLoop (map/samples.js) with STRAIGHT m straights and BEND_R m bends, one interchange, and
   eight SECTIONS round the lap: 3, 5, 4, 7, 6, 4, 2, 4 lanes, then 3 again on the next lap. Every lane count from 2 to 7 comes up once a lap, wide and narrow in turn, and each bend is in
   a wide section (7, then 4). Every join is on a straight (map/highway.js: every junction on level ground), and the bends stay at testLoop's 600 m, which a 100 km/h road needs (524 m).
   A section runs from where it starts to where the next starts, so a section that loses lanes is in its new wave from its first drop.
   ===================================================================== */
import { emptyMap, road, LANE } from "../map/format.js";
import { rng } from "../core/rng.js";
import { placesFor, windsFor, windAt, windSlope, tunnelsFor, fillSpots, fillTunnels, woodsIn, FILL } from "./places.js";
import { KINDS, PAIR_KINDS, kindOf, isSide, bigSigns, drawSide, climbsAlong, sideZ, planAt, twinsApart, TWIN, followOf, planOf, buildSide, nameSides, plowSides, trapSides, nameTraps } from "./sideroads.js";
import { trapSpots } from "./traps.js";

/* The loop: STRAIGHT m straights, BEND_R m bends [invented: longer than testLoop's 3300 so the sections and both interchanges fit on the straights]. */
export const STRAIGHT = 7000, BEND_R = 600;   // a lap of 17.8 km, the old loop's 10.4
export const LAP = 2 * STRAIGHT + 2 * Math.PI * BEND_R;
/* Each section: its lanes and where it starts, u m round the lap from the start of the first straight [invented, for Jay]. The run starts in the 3-lane one. */
export const SECTIONS = [
  { lanes: 3, at: 300 },
  { lanes: 5, at: 2700 },
  { lanes: 4, at: 5600 },
  { lanes: 7, at: 6600 },
  { lanes: 6, at: 9200 },
  { lanes: 4, at: 10700 },
  { lanes: 2, at: 12700 },
  { lanes: 4, at: 15600 },
];
export const START_SECTION = 0;
/* WHERE THE RUN STARTS: the player is put half way along the road they start on (sim/drive.js playerOn) and rolled START_PREROLL s (endless.js), so the start road is a short one, cut by
   two plain joins that change nothing (SPLITS), from START_AT: about 1 km of the 3-lane section before the first new one [invented]. */
export const SPLITS = [1300, 1700], START_AT = 1300;
const START_ROAD = 240;   // m, the road a run starts on, on a lap with side roads [invented]
export const FIRST_FRAME = START_ROAD / 2 + 210;   // m past `startAt`, where its first frame is, near enough
/* WORK ZONES (Jay, 18 December: "some road hazards like potholes and construction zones would add some flavor to the driving experience"; 20 December: "Build construction zones"). A zone closes
   the right lane at `at` u: the lane stays open ZONE_OPEN m and tapers away as a lane drop's does (the traffic merges out of it as at a drop), and opens again at `to`, a join that adds it back
   (with OPEN_RUN m of road before the next plain join, as every add has). Through the zone the limit is ZONE_KMH, the closed lane is coned off with barrels along the open road's edge (three/world.js),
   and orange signs give warning before it. A car that runs into the barrels has left the road (endless.js: the end "cones", "You drove into the construction barrels."). Every zone's junctions keep
   the junctions' rules below (on a straight, level ground, and the road after the closing as long as a drop's).
   The first is in the 7-lane section, round the bend after it (about three minutes into a run at the limit), so the run's first minutes, which the reckless drivers' and pace's checks are built on,
   are as they were [invented, for Jay: every number here]. */
export const ZONES = [{ at: 6900, to: 8900 }];
export const ZONE_KMH = 80;
export const ZONE_OPEN = 800;   // m the closed lane stays open before its taper: a lane opened just before a zone (the 7-lane section's, 300 m before the first) can be driven into and left again [invented]
/* THE INTERCHANGE: an exit at u and an entrance EXIT_TO_ENTRANCE m on, as testLoop's (two 400 m ramps at 35 degrees need more than 660 m between them). One, not testLoop's four: the drops
   take the room [invented]. */
/* Moved 18 December from 3300 to 3900 (the 5-lane section's drop with it, 5000 to 5600): with the 80 m road after the 3-to-5 add (OPEN_RUN), an exit 520 m after it left the
   traffic about 75 m of that stretch long enough to begin a lane change at speed, against about 175 before, and a reckless driver behind the player seldom got past (verify-hothead section 6,
   3 of 6 seeds). The 7-lane section starts 300 m later with it (6300 to 6600) for the drop road's 1000 m. [invented] */
export const INTERCHANGES = [3900];
export const EXIT_TO_ENTRANCE = 700;
/* An entrance's acceleration lane, testLoop's ACCEL [a flagged figure there]. */
export const ACCEL = 350;
/* A LANE THAT ENDS: open DROP_OPEN m and then its taper, the length of an acceleration lane [invented: DECISIONS 10.145 measured 500 and 1000 m open on its fixture, no crash in either;
   350 matches the loop's entrances]. Two drops in a row are DROP_ROAD m apart, enough for the lane and its taper inside the first half of the road (map/load.js accel-too-long). */
export const DROP_OPEN = 350, DROP_ROAD = 1000;
/* Shoulder patches (map/shoulder.js, Jay's: "it will sometimes be there to bail out the player but they shouldn't rely on it"), [side, from u, to u] on the straights; the right side kept off
   the joins (where the curb edge moves), the drops and the ramps; endless.js's SHOULDER width and taper [invented, for Jay]. */
export const SHOULDERS = [
  ["left", 1900, 2250],
  ["left", 3100, 3450],
  ["left", 4800, 5150],
  ["left", 5700, 6050],
  ["left", 9500, 9850],
  ["right", 10100, 10400],
  ["left", 11000, 11350],
  ["right", 12200, 12450],
  ["left", 12900, 13250],
  ["right", 14300, 14650],
  ["left", 14900, 15250],
];
/* WHERE ADDED LANES BECOME LANES (Jay, 18 December: the new right lanes "force you to full stop almost instantly, and even force you over to the left as if you're out of bounds. Eventually the
   lanes work"). A lane exists for a driver only on a path, and a join's paths run from the middle of the road before it to the middle of the road after it (sim/graph.js), lane to lane; an added lane
   has no lane feeding it, so it had no path until the middle of the road after the join, up to 1.45 km on. On that stretch the player's route was still the curb lane's, whose road edge
   (drive.js geomOf, the road before the join) is the old curb: steered right, the car was off the road (a quarter of its top speed, about 53 km/h) and could not change lane, until that road's middle.
   So every add is followed OPEN_RUN m on by a plain join that changes nothing: from that short road's middle the new lanes have paths, and the player and the traffic change lane into them as anywhere.
   [invented: 80 m; the add's own box ends 14 to 25 m past the join (measured: tools/verify-sections.mjs section 8), inside the short road's first half] */
export const OPEN_RUN = 80;
/* The most lanes added at one join: the two ends are then 3 lanes / 2 apart, 2.7 m each from the node half way, inside map/load.js's SNAP (one lane, 3.6 m). */
export const MAX_ADD = 3;

const r2 = (v) => Math.round(v * 10000) / 10000;
const wrap = (u) => ((u % LAP) + LAP) % LAP;
/* The loop's line, u m round: the first straight along y = -R heading +x, the far bend, back along y = +R, the near bend (testLoop's). `bend` is how far through a bend, for the height. */
function lineAt(u) {
  const L = STRAIGHT, R = BEND_R;
  u = wrap(u);
  if (u < L) return { x: -L / 2 + u, y: -R, h: 0, bend: 0, straight: true };
  u -= L;
  if (u < Math.PI * R) { const a = -Math.PI / 2 + u / R; return { x: L / 2 + R * Math.cos(a), y: R * Math.sin(a), h: a + Math.PI / 2, bend: u / (Math.PI * R), straight: false }; }
  u -= Math.PI * R;
  if (u < L) return { x: L / 2 - u, y: R, h: Math.PI, bend: 0, straight: true };
  u -= L;
  const a = Math.PI / 2 + u / R;
  return { x: -L / 2 + R * Math.cos(a), y: R * Math.sin(a), h: a + Math.PI / 2, bend: u / (Math.PI * R), straight: false };
}
/* HILLS (Jay, 18 December 2026: "Look into if the road can rise and dip, I was driving today and that was a huge part of the experience"; tried at 3% and 4.5 to 9 m he "didn't see a
   single rise or dip in a few minutes of play", so they are now real highway grades). The road climbs and falls between the junctions, from one level to the next: each of HILLS takes the
   road from the level before it to `to` m over `length` m from `at` u round the lap, and the road holds that level until the next. [invented, for Jay: every number here.]
   THE SHAPE OF A CLIMB OR A FALL, as a highway's vertical curves: a sag (the hollow at the foot) of SAG_R m radius, a steady grade, and a crest (the brow at the top) of CREST_R m. The
   sag is tight, so the road ahead swings up into view like a wall; the crest is broad, for the rule below. The steady grade is whatever fits the rise into the length: 5 to 7% here.
   THE RULES THEY KEEP (tools/verify-hills.mjs holds each one):
   - LEVEL JUNCTIONS: every junction sits on a level stretch, LEVEL m either side of it (map/highway.js: every junction on level ground), though not all at the same height: a drop or a join
     can be 60 m up. The interchange and its ramps are at 0, and so are both ends of each straight, where the bends rise and fall as testLoop's.
   - NEVER A BLIND CREST: over every brow the low camera sees a stopped car's roof (SIGHT_OBJECT m up) at least as far ahead as the haze starts for the slowest-stopping car in the worst
     weather (lowcam.js hazeFor). That is the crest's CREST_R: a circle of radius R hides an object h2 up from an eye h1 up beyond sqrt(2R) (sqrt h1 + sqrt h2), 263 m here.
   - Your car feels the grade (sim/player.js gradeAt: more pedal up, it runs on down); the traffic holds its speed (it does not feel hills yet). */
export const HILLS = [
  { at: 450, length: 700, to: -38 },     // down into the valley the run starts in
  { at: 1850, length: 700, to: 0 },      // and up out of it, over a brow, to the interchange
  { at: 4750, length: 700, to: 38 },     // after the entrance (moved with the interchange, 3300 to 3900, on 18 December)
  { at: 5750, length: 700, to: 0 },      // and back down past the 4-lane drop, level again before the 7-lane add and the bend
  { at: 9350, length: 1200, to: 80 },    // THE CLIMB: 80 m up the far straight
  { at: 10850, length: 700, to: 42 },
  { at: 11850, length: 700, to: 80 },
  { at: 12850, length: 700, to: 42 },
  { at: 13850, length: 800, to: 0 },
];
export const SAG_R = 800, CREST_R = 4800;   // m: the vertical curves' radii [invented: CREST_R the sight rule's, with room; SAG_R tight enough to feel, about 0.08 g at 110 km/h]
/* THE FAR BEND'S LEVEL (20 December, for the varied laps: Jay, "Not seeing much in the way of elevation changes up or down"): the far bend may be at whatever level the road has climbed or fallen to, held from end
   to end, so a lap's hills need not come back to 0 m there; the near bend, where the lap starts, and the interchange stay at 0. The classic lap's far bend is at 0 either way. */
export const FAR_BEND_LEVEL = true;
export const LEVEL = 150;          // m kept level either side of a junction and at a bend's ends [invented]
export const SIGHT_OBJECT = 1.0;   // m: the height of a stopped car that must show over a crest [invented: a car's roof is about 1.4 m; its rear window and lights lower]
/* THE CLASSIC LAYOUT: the loop as every run drove it until 20 December, the numbers above. Every function here takes a layout and defaults to this one, so a check or a run that names none gets exactly this road
   (a different road every run is layoutOf, below). */
export const CLASSIC = Object.freeze({ seed: null, sections: SECTIONS, interchanges: INTERCHANGES, splits: SPLITS, startAt: START_AT, hills: HILLS, shoulders: SHOULDERS, zones: ZONES });
/* One climb or fall: `H` m (negative down) over `L` m, sag and crest radii a (first) and b (second), x m in. The steady grade g solves H = g L - g^2 (a + b) / 2. */
function rampZ(x, L, H) {
  const up = H >= 0, a = up ? SAG_R : CREST_R, b = up ? CREST_R : SAG_R, h = Math.abs(H), k = a + b;
  const g = (L - Math.sqrt(L * L - 2 * h * k)) / k, s = up ? 1 : -1;
  if (x <= a * g) return (s * x * x) / (2 * a);
  if (x >= L - b * g) { const y = L - x; return s * (h - (y * y) / (2 * b)); }
  return s * (g * x - (g * g * a) / 2);
}
/* The steepest grade of a climb or fall (its steady one), or NaN if the rise cannot fit the length with these curves. */
export const gradeOf = (h) => { const k = SAG_R + CREST_R, H = Math.abs(h.rise), d = h.length * h.length - 2 * H * k; return d < 0 ? NaN : (h.length - Math.sqrt(d)) / k; };
/* HILLS with each one's rise from the level before it: { at, length, from, to, rise }. */
export const hillsOf = (lay = CLASSIC) => { const H = lay.hills; if (!H.length) return []; let z = H[H.length - 1].to; return H.map((h) => { const o = { ...h, from: z, rise: h.to - z }; z = h.to; return o; }); };
const rampMemo = new WeakMap();
const rampsOf = (lay) => { let r = rampMemo.get(lay); if (!r) { r = hillsOf(lay); rampMemo.set(lay, r); } return r; };
/* The hills' height at u: the level the road is at, or part way up or down. */
export function hillZ(u, lay = CLASSIC) {
  if (lay.climbs) return climbZ(u, lay.climbs);
  const RAMPS = rampsOf(lay);
  if (!RAMPS.length) return 0;
  u = wrap(u);
  let z = RAMPS[RAMPS.length - 1].to;
  for (const h of RAMPS) {
    if (u < h.at) return z;
    if (u < h.at + h.length) return h.from + rampZ(u - h.at, h.length, h.rise);
    z = h.to;
  }
  return z;
}
/* The road's height at u: the bends rising 10 m as testLoop's, and the hills on the straights. */
export const heightAt = (u, lay = CLASSIC) => (lay.climbs ? climbZ(u, lay.climbs) : 10 * Math.sin(Math.PI * lineAt(u).bend) ** 2 + hillZ(u, lay));

/* CLIMBS AND DESCENTS (Jay, 23 December 2026: "I'd like to see the highway generate much more elevation changes. I was actually driving last weekend and I noticed the road is almost constantly changing in
   elevation to some degree. I'd like to see it exaggerated in the game somewhat with longer up and downhill sections"). A drawn lap's height is no longer hills between level plateaus: it is one unbroken line of
   grades round the whole lap, bends and junctions included, as a road is laid out by its engineers: `climbs` = [{ at, g }], from `at` u the road runs at grade g (rise over run) until the next one's `at`,
   and where two grades meet a vertical curve rounds the change, a crest of CREST_R m or a hollow of SAG_R m, centred on the meeting point. Some of the grades are 0:
   about an eighth of a lap is level (CLIMB.flat), in a few stretches between a climb and a descent. The classic lap keeps its hills (above).
   THE RULES (climbsWrong): the lap closes (it ends at the height it began); no two curves overlap; and a hollow keeps clear of the junctions, whose
   surface is drawn as one flat piece that would cover the road's paint across a tight curve (over a crest it lies under the road instead). A crest hides no more than the hills' did: the same circle (NEVER A BLIND CREST,
   above), only more of it. */
export const JOIN_BOX = 40, RAMP_BOX = 110;   // m either side of a join, and of an exit or entrance [D: an add's box ends 14 to 25 m past the join, tools/verify-sections.mjs section 8; beside a ramp the box is up to 102 m long (M, 6 laps)], with room
const boxOf = (j) => (j.kind === "exit" || j.kind === "entrance" ? RAMP_BOX : JOIN_BOX);
const climbMemo = new WeakMap();
/* The curves of a line of grades: for each meeting point { at, z (the height where the two grades' lines meet), g0, g1, R, T (the curve reaches T m either side), sag }. */
export function curvesOf(climbs) {
  let c = climbMemo.get(climbs);
  if (c) return c;
  let z = 0;
  c = climbs.map((k, i) => {
    const g0 = climbs[(i + climbs.length - 1) % climbs.length].g, sag = k.g > g0, R = sag ? SAG_R : CREST_R;
    if (i) z += climbs[i - 1].g * (k.at - climbs[i - 1].at);
    return { at: k.at, z, g0, g1: k.g, R, T: (Math.abs(k.g - g0) * R) / 2, sag };
  });
  const base = lineZ(c, 1500);   // the start road's middle is at 0 m
  for (const k of c) k.z -= base;
  climbMemo.set(climbs, c);
  return c;
}
function lineZ(c, u) {
  u = wrap(u);
  let i = -1;   // the last meeting point at or before u; before the first, the lap's last grade
  for (let lo = 0, hi = c.length - 1; lo <= hi;) { const m = (lo + hi) >> 1; if (c[m].at <= u) { i = m; lo = m + 1; } else hi = m - 1; }
  const from = i < 0 ? c[c.length - 1] : c[i], d = i < 0 ? u + LAP - from.at : u - from.at;
  /* on the curve about the point behind, or the one ahead, or on the steady grade between them */
  const bend = (k, x) => { const y = x + k.T; return k.z + k.g0 * x + ((k.sag ? 1 : -1) * y * y) / (2 * k.R); };
  if (d < from.T) return bend(from, d);
  const next = c[(i + 1) % c.length], ahead = wrap(next.at - u);
  if (ahead < next.T) return bend(next, -ahead);
  return from.z + from.g1 * d;
}
export const climbZ = (u, climbs) => lineZ(curvesOf(climbs), u);
/* The road's grade at u (rise over run), of any layout. */
export const gradeAtU = (u, lay = CLASSIC) => (heightAt(u + 2, lay) - heightAt(u - 2, lay)) / 4;
/* What is wrong with a line of grades on a lap with these junctions, or null. */
export function climbsWrong(climbs, J) {
  const c = curvesOf(climbs), n = c.length;
  const net = climbs.reduce((a, k, i) => a + k.g * ((i + 1 < n ? climbs[i + 1].at : climbs[0].at + LAP) - k.at), 0);
  if (Math.abs(net) > 0.01) return `the lap ends ${net.toFixed(2)} m from the height it began at`;
  for (let i = 0; i < n; i++) {
    const a = c[i], b = c[(i + 1) % n], gap = i + 1 < n ? b.at - a.at : b.at + LAP - a.at;
    if (gap < a.T + b.T) return `the curves at u ${a.at.toFixed(0)} and ${b.at.toFixed(0)} overlap`;
    if (a.sag) for (const j of J) { const d = Math.abs(wrap(j.u - a.at + LAP / 2) - LAP / 2); if (d < a.T + boxOf(j)) return `the hollow at u ${a.at.toFixed(0)} is on the ${j.kind} at u ${wrap(j.u).toFixed(0)}`; }
  }
  return null;
}

/* The loop's line at u with the winding of its forests (places.js WIND): { x, y, h }. The classic lap has none, and is lineAt. */
export function lapAt(u, lay = CLASSIC) {
  const p = lineAt(u);
  if (!lay.winds?.length) return p;
  const w = windAt(lay.winds, u, LAP), m = windSlope(lay.winds, u, LAP);
  return w || m ? { ...p, x: p.x - Math.sin(p.h) * w, y: p.y + Math.cos(p.h) * w, h: p.h + Math.atan(m) } : p;
}
/* A pose { x, y, heading (degrees), ... } driven on the road `from`, moved to the same place across `to`: at `to`'s height, and sideways by how differently the two wind there. */
export function poseOn(g, from, to) {
  const u = uOf(g.x, g.y, from), a = lapAt(u, from), b = lapAt(u, to), off = -(g.x - a.x) * Math.sin(a.h) + (g.y - a.y) * Math.cos(a.h);
  return { ...g, x: b.x - Math.sin(b.h) * off, y: b.y + Math.cos(b.h) * off, z: heightAt(u, to), heading: g.heading + ((b.h - a.h) * 180) / Math.PI };
}
/* A road of `lanes` lanes: its centreline (lanes - 3) / 2 lanes to the right of the loop's line (y is down: the right of heading h is h + 90 degrees), at heightAt. */
const centre = (u, lanes, lay = CLASSIC) => {
  const p = lapAt(u, lay), off = ((lanes - 3) / 2) * LANE;
  return { x: r2(p.x - Math.sin(p.h) * off), y: r2(p.y + Math.cos(p.h) * off), z: r2(heightAt(u, lay)), h: p.h };
};

/* The lap's junctions in order from the first section's start: each is { u (unwrapped), kind, lanes after it, section }. A section with fewer lanes than the last gets one drop per lane. */
export function junctions(lay = CLASSIC) {
  const { sections: SECTIONS, interchanges: INTERCHANGES, splits: SPLITS, zones: ZONES } = lay;
  const out = [], base = SECTIONS[0].at;
  const along = (u) => base + wrap(u - base);   // unwrapped from the first section's start
  SECTIONS.forEach((s, i) => {
    const prev = SECTIONS[(i + SECTIONS.length - 1) % SECTIONS.length].lanes, at = along(s.at);
    /* where a side road joins, its lanes are the new section's added ones (sideroads.js) */
    if (s.fork != null) return;   // the narrower highway past a fork: the fork itself, below
    if (s.side != null) out.push({ u: at, kind: "join", lanes: s.lanes, section: i, side: s.side }, { u: at + OPEN_RUN, kind: "split" });
    else if (s.lanes > prev) out.push({ u: at, kind: "add", lanes: s.lanes, section: i }, { u: at + OPEN_RUN, kind: "split" });
    else for (let k = 0; k < prev - s.lanes; k++) out.push({ u: at + k * DROP_ROAD, kind: "drop", lanes: prev - k - 1, section: i });
  });
  INTERCHANGES.forEach((x, j) => { out.push({ u: along(x), kind: "exit", ramp: `off-${j}` }, { u: along(x + EXIT_TO_ENTRANCE), kind: "entrance", ramp: `on-${j}` }); });
  for (const x of SPLITS) out.push({ u: along(x), kind: "split" });
  /* SIDE ROADS (sideroads.js): at a fork the highway's right lanes, as many as the side road has, become the side road; it joins farther on, where a section starts (above), and gives them back */
  (lay.sides ?? []).forEach((s, i) => out.push({ u: along(s.fork), kind: "fork", side: i, takes: KINDS[s.kind].lanes, starts: SECTIONS.findIndex((q) => q.fork === i) }));
  for (const z of ZONES) out.push({ u: along(z.at), kind: "close" }, { u: along(z.to), kind: "add", reopen: true }, { u: along(z.to) + OPEN_RUN, kind: "split" });
  out.sort((a, b) => a.u - b.u);
  /* The lanes and section after a ramp junction are the road's before it; a work zone's closing takes one lane away and its end gives it back. */
  let lanes = SECTIONS[SECTIONS.length - 1].lanes, section = SECTIONS.length - 1;
  for (const j of out) { if (j.kind === "close" || j.kind === "fork" || j.reopen) { j.lanes = lanes + (j.reopen ? 1 : -(j.takes ?? 1)); j.section = j.starts >= 0 ? j.starts : section; } else if (j.lanes == null) { j.lanes = lanes; j.section = section; } lanes = j.lanes; section = j.section; }
  return out;
}

/* THE WORK ZONES as built: { u0 (the closing), u1 (where the lane opens again), lanes (open through it), kmh, open (m the lane stays open before its taper), roads (their ids), along (every loop road and the u it starts at) }, u unwrapped as junctions() has them. */
export function zonesOf(lay = CLASSIC) {
  const J = junctions(lay), out = [];
  /* `along`: every loop road with the u it starts at, for whatever is placed by u (the zone's signs, three/world.js) */
  const along = J.map((q, n) => ({ id: roadIdOf(q.section, J.slice(0, n).filter((r) => r.section === q.section).length), u0: q.u }));
  J.forEach((j, i) => {
    if (j.kind !== "close") return;
    const roads = [];
    for (let n = i; n < i + J.length; n++) {
      const q = J[n % J.length];
      if (n > i && q.kind === "add") { out.push({ u0: j.u, u1: q.u + (n >= J.length ? LAP : 0), lanes: j.lanes, kmh: ZONE_KMH, open: ZONE_OPEN, roads, along }); break; }
      roads.push(roadIdOf(q.section, J.slice(0, n % J.length).filter((r) => r.section === q.section).length));
    }
  });
  return out;
}

/* The road id of the k-th piece, in section `sec`. */
export const roadIdOf = (sec, k) => `lanes-${sec}-${k}`;
/* The section a road is in (a split road keeps its id's start: map/load.js adds "#a" / "#b"); null off the loop (a ramp). */
export const sectionOfRoad = (id) => { const m = /^lanes-(\d+)-/.exec(String(id ?? "")); return m ? Number(m[1]) : null; };
export const lanesOfSection = (sec, lay = CLASSIC) => (isSide(sec) ? kindOf(sec, lay)?.lanes : lay.sections[sec]?.lanes) ?? null;

/* THE MAP. Throws on a layout that breaks its own rules, so a change to the numbers above that cannot be built is caught by tools/verify-sections.mjs, not on the road. */
export function sectionsLoop(lay = CLASSIC) {
  const m = emptyMap("endless-sections", "Endless highway in sections of 2 to 7 lanes");
  const L = STRAIGHT, R = BEND_R;
  m.bounds = { x: -L / 2 - R - 700, y: -R - 700, w: L + 2 * R + 1400, h: 2 * R + 1400 };
  m.traffic = { trucks: 0.12, shape: true };
  if (lay.climbs) m.climbs = true;
  const J = junctions(lay), ids = [];
  /* the roads in a work zone: from its closing to the next junction that adds lanes */
  const zoned = []; { let on = false; for (let n = 0; n < 2 * J.length; n++) { const j = J[n % J.length]; if (j.kind === "close") on = true; else if (j.kind === "add") on = false; if (n >= J.length) zoned[n - J.length] = on; } }
  if (lay.climbs) { const wrong = climbsWrong(lay.climbs, J); if (wrong) throw new Error(`sections: ${wrong}`); }
  for (const h of lay.climbs ? [] : hillsOf(lay)) {
    if (!(h.length > 0)) throw new Error(`sections: the hill at u ${h.at} has no length`);
    if (!Number.isFinite(gradeOf(h))) throw new Error(`sections: the hill at u ${h.at} cannot rise ${h.rise} m in ${h.length} m with its curves`);
    for (const u of [h.at - LEVEL, h.at + h.length + LEVEL]) if (!lineAt(u).straight || !lineAt(h.at).straight) throw new Error(`sections: the hill at u ${h.at} is within ${LEVEL} m of a bend`);
    for (const j of J) { const d = wrap(j.u - h.at); if (d < h.length + LEVEL || d > LAP - LEVEL) throw new Error(`sections: the hill at u ${h.at} is within ${LEVEL} m of the ${j.kind} at u ${wrap(j.u)}`); }
  }
  if (!lay.climbs) {   // the classic hills' levels
    for (const j of J) if ((j.kind === "exit" || j.kind === "entrance") && Math.abs(hillZ(j.u, lay)) > 1e-9) throw new Error(`sections: the ${j.kind} at u ${wrap(j.u)} is not at 0 m (its ramp is level at 0)`);
    /* the near bend, where the lap starts, is at 0 m; the far bend at the level the road is at there (FAR_BEND_LEVEL), the same at both its ends: no hill is on a bend */
    for (const u of [0, 2 * STRAIGHT + Math.PI * BEND_R]) if (Math.abs(hillZ(u - 1, lay)) > 1e-9 || Math.abs(hillZ(u + 1, lay)) > 1e-9) throw new Error(`sections: the road is not at 0 m where the near bend meets a straight (u ${u.toFixed(0)})`);
    if (Math.abs(hillZ(STRAIGHT + 1, lay) - hillZ(STRAIGHT + Math.PI * BEND_R - 1, lay)) > 1e-9 || (!FAR_BEND_LEVEL && Math.abs(hillZ(STRAIGHT + 1, lay)) > 1e-9)) throw new Error("sections: the far bend is not level from end to end, or not at 0 m");
  }
  J.forEach((j, i) => {
    const a = j.u, b = i + 1 < J.length ? J[i + 1].u : J[0].u + LAP;
    if (!lineAt(a).straight) throw new Error(`sections: a ${j.kind} at u ${a} is on a bend; every junction is on a straight`);
    if (b - a < OPEN_RUN - 1e-6) throw new Error(`sections: the road after the ${j.kind} at u ${a} is ${(b - a).toFixed(0)} m; at least ${OPEN_RUN}`);
    if (j.kind === "add" && j.lanes - J[(i + J.length - 1) % J.length].lanes > MAX_ADD) throw new Error(`sections: ${j.lanes - J[(i + J.length - 1) % J.length].lanes} lanes added at u ${a}; at most ${MAX_ADD} at a join (the ends must be within SNAP of the node)`);
    if (j.kind === "close" && (J[(i + J.length - 1) % J.length].lanes < 3)) throw new Error(`sections: the work zone at u ${a} would leave fewer than two lanes`);
    if ((j.kind === "drop" || j.kind === "entrance" || j.kind === "close") && b - a < DROP_ROAD - 1e-6) throw new Error(`sections: the road after the ${j.kind} at u ${a} is ${(b - a).toFixed(0)} m; at least ${DROP_ROAD}`);
    const k = J.slice(0, i).filter((q) => q.section === j.section).length, id = roadIdOf(j.section, k);
    ids.push(id);
    const pts = [];
    /* every 4 m; on a road wider than seven lanes every 2.5, half the loader's own step: its middle runs 11 m inside the loop's line, and there the corners of a 4 m line read as a 525 m bend where the road's is 589 [M], just under what 100 km/h needs
       (map/load.js tightestBend), so a lap here and there had its bend posted at 95 */
    const by = j.lanes > 7 ? 2.5 : 4;
    for (let u = a; u < b - 0.5; u += by) pts.push(centre(u, j.lanes, lay));   // and no step under half a metre before the end (no repeated point)
    pts.push(centre(b, j.lanes, lay));
    const accel = j.kind === "entrance" ? { accel: { start: { from: j.ramp, length: ACCEL } } } : j.kind === "drop" || j.kind === "close" ? { accel: { start: { from: null, length: j.kind === "close" ? ZONE_OPEN : DROP_OPEN, drop: true } } } : {};
    m.roads.push(road({ id, kind: "highway", lanes: j.lanes, oneWay: true, points: pts.map(({ x, y, z }) => ({ x, y, z })), ...accel, ...(zoned[i] ? { speed: ZONE_KMH } : {}) }));
  });
  /* The drops are fed by the road before them; the joins where the width changes are explicit nodes half way between the two ends. */
  J.forEach((j, i) => {
    const prev = (i + J.length - 1) % J.length;
    if (j.kind === "drop" || j.kind === "close") m.roads[i].accel.start.from = ids[prev];
    if (j.kind === "add" || j.kind === "drop" || j.kind === "close") {
      const A = m.roads[prev], B = m.roads[i], pa = A.points[A.points.length - 1], pb = B.points[0];
      m.nodes.push({ id: `join-${i}`, at: { x: r2((pa.x + pb.x) / 2), y: r2((pa.y + pb.y) / 2), z: r2((pa.z + pb.z) / 2) }, legs: [{ road: A.id, end: "end" }, { road: B.id, end: "start" }] });
    }
  });
  /* THE SIDE ROADS (sideroads.js): each leaves beside the road's curb lane, from the exit lane, and joins again beside it, its lanes the loop's new ones; the node at each end stands half way between the loop's road and it. */
  (lay.sides ?? []).forEach((side, i) => {
    const f = J.findIndex((j) => j.kind === "fork" && j.side === i), g = J.findIndex((j) => j.kind === "join" && j.side === i), prev = (k) => (k + J.length - 1) % J.length;
    const p = lineAt(side.fork), y0 = (J[f].lanes - 1) * LANE, y1 = (J[prev(g)].lanes - 1) * LANE;
    const takes = KINDS[side.kind].lanes;
    if (J[prev(f)].lanes !== J[f].lanes + takes || J[f].lanes < 2) throw new Error(`sections: side road ${i} has no lanes to leave by`);
    if (J[g].lanes !== J[prev(g)].lanes + KINDS[side.kind].lanes) throw new Error(`sections: the highway has no room for side road ${i}'s lanes`);
    const b = buildSide(m, i, side, { x: p.x, y: p.y, h: p.h, y0, y1 }, (p, S) => sideZ(side, p, S, (u) => heightAt(u, lay), climbZ));
    const node = (id, on, end, a, c) => {
      const A = m.roads[a], C = m.roads[c], R = m.roads.find((r) => r.id === on), pt = (r, e) => r.points[e === "end" ? r.points.length - 1 : 0];
      const legs = [[A, "end"], [C, "start"], [R, end]], ps = legs.map(([r, e]) => pt(r, e)), xs = ps.map((q) => q.x), ys = ps.map((q) => q.y);
      const at = { x: r2((Math.min(...xs) + Math.max(...xs)) / 2), y: r2((Math.min(...ys) + Math.max(...ys)) / 2), z: r2(ps[0].z) };
      m.nodes.push({ id, at, reach: Math.max(...ps.map((q) => Math.hypot(q.x - at.x, q.y - at.y))) + 0.1, legs: legs.map(([r, e]) => ({ road: r.id, end: e })) });
    };
    const N = J[f].lanes;
    m.roads[prev(f)].turns = { start: null, end: [...Array.from({ length: N }, () => ["straight"]), ...Array.from({ length: takes }, () => ["right"])] };   // the right lanes are the side road's only, and the others go on
    node(`fork-${i}`, b.first, "start", prev(f), f);
    node(`side-join-${i}`, b.last, "end", prev(g), g);
  });
  /* The ramps, 35 degrees off the loop to the right of travel, 400 m long (testLoop's). Level on the classic lap, where the road is; on the climbs each leaves or meets the road on the road's own grade and eases to the
     height of the road half way between the two, where the exit's far end and the entrance's are 45 m apart, so the pair of them and the roads they go on as lie on one piece of land. */
  const RAMP = 400, ANG = (35 * Math.PI) / 180;
  const ray = (h, d) => ({ x: Math.cos(h) * d, y: Math.sin(h) * d });
  const line = (a, b, zOf, n = 40) => Array.from({ length: n + 1 }, (_, i) => ({ x: r2(a.x + ((b.x - a.x) * i) / n), y: r2(a.y + ((b.y - a.y) * i) / n), z: r2(zOf(i / n)) }));
  for (const j of J) {
    if (j.kind !== "exit" && j.kind !== "entrance") continue;
    const p = centre(j.u, j.lanes, lay), exit = j.kind === "exit", far = lay.climbs ? heightAt(j.u + (exit ? 1 : -1) * (EXIT_TO_ENTRANCE / 2), lay) : 0;
    /* the height f of the way from the road (0) to the far end (1), leaving the road at its grade and arriving level */
    const rise = (exit ? 1 : -1) * (lay.climbs ? gradeAtU(j.u, lay) : 0) * RAMP * Math.cos(ANG), zOf = (f) => (lay.climbs ? p.z + rise * f * (1 - f) ** 2 + (far - p.z) * f * f * (3 - 2 * f) : 0);
    if (exit) { const d = ray(p.h + ANG, RAMP); m.roads.push(road({ id: j.ramp, kind: "arterial", lanes: 1, oneWay: true, speed: 60, points: line(p, { x: p.x + d.x, y: p.y + d.y }, zOf) })); }
    else { const d = ray(p.h - ANG, RAMP); m.roads.push(road({ id: j.ramp, kind: "arterial", lanes: 1, oneWay: true, speed: 80, points: line({ x: p.x - d.x, y: p.y - d.y }, p, (f) => zOf(1 - f)) })); }
  }
  return m;
}

/* The shoulder patches by road, in metres along each road from its start: { [road id]: [[side, from, to]] }. Each patch lies on one road. */
export function sectionShoulders(lay = CLASSIC) {
  const J = junctions(lay), out = {}, base = lay.sections[0].at;
  const along = (u) => base + wrap(u - base);
  for (const [side, u0, u1] of lay.shoulders) {
    const a = along(u0), b = a + (u1 - u0);
    const i = J.findIndex((j, n) => j.u <= a && b <= (n + 1 < J.length ? J[n + 1].u : J[0].u + LAP));
    if (i < 0) throw new Error(`sections: the shoulder at u ${u0}-${u1} crosses a junction`);
    const j = J[i], id = roadIdOf(j.section, J.slice(0, i).filter((q) => q.section === j.section).length);
    (out[id] ??= []).push([side, a - j.u, b - j.u]);
  }
  return out;
}

/* The road the run starts on: the short one from START_AT, in the 3-lane section. */
export function sectionsStartRoad(lay = CLASSIC) {
  const J = junctions(lay), i = J.findIndex((j) => Math.abs(wrap(j.u) - lay.startAt) < 1e-6);
  const j = J[i];
  return roadIdOf(j.section, J.slice(0, i).filter((q) => q.section === j.section).length);
}

/* =====================================================================
   A DIFFERENT HIGHWAY EVERY RUN (Jay, 20 December 2026: "I'd definitely like the highway to vary between runs, and offer all possible variations we have made so far to vary gameplay. This seems
   essential to replayability"). layoutOf(seed) draws a whole lap from the run's seed out of the pieces the loop already has: the order and the length of its lane sections (2 to 7 lanes), where the
   interchange is, where the work zone is, the hills and how high they go, and the shoulder patches. The potholes follow the road they are on (potholes.js). The same seed always draws the same road, so
   a seed can bring a road back.

   Every lap keeps the loop's own rules, because each draft is built by sectionsLoop and sectionShoulders, which throw on a layout that breaks one; a draft that does is drawn again (VARY.tries), and the
   classic lap is the last resort. What stays the same every run: the stadium itself (its straights and bends), the start (the short road from START_AT, VARY keeps the first section's change at u 300),
   one interchange and one work zone a lap, and the rules of each piece (hills as steep as the classic lap's, a work zone in a section of 3 lanes or more, lanes added at most MAX_ADD at a join).
   Every number in VARY [invented, for Jay].
   ===================================================================== */
export const VARY = Object.freeze({
  count: 7,                 // sections a lap (the classic lap's 8 left too little level road between junctions for big hills)
  startLanes: [2, 5],       // lanes the first section may have
  maxDrop: 2,               // lanes dropped at one change of section (each drop takes DROP_ROAD m of road)
  narrow: 3, wide: 6,       // every lap has a section this narrow or narrower and one this wide or wider (Jay, 16 December: "both wider and narrow sections")
  edge: 250,                // m a junction keeps from a bend
  afterStart: 500,          // m from the start road's end (SPLITS) to the next junction
  afterAdd: 500,            // m from an add's plain join (OPEN_RUN) to the next junction
  exitAfterAdd: 1100,       // m from an add to the exit after it (the 18 December move of INTERCHANGES: room for fast traffic to change lanes)
  zoneAfterAdd: 800,        // m from an add to a work zone's closing: a lane just opened is not closed at once
  zone: [1850, 2300],       // m from a work zone's closing to where its lane opens again: its lane open ZONE_OPEN m and its taper must lie in the first half of that road (map/load.js accel-too-long)
  hill: [600, 1500],        // m a hill's length
  grade: 0.08,              // the steepest steady grade, as the classic lap's (about 8%: tools/verify-hills.mjs)
  levels: [-60, 100],        // m the road's level stays between
  minRise: 25,              // m a hill climbs or falls at least, so it can be seen
  hillGap: 100,             // m of level road between two hills on one stretch
  hillsPer: 3,              // hills at most between two junctions
  shoulder: [250, 350],     // m a shoulder patch's length
  shoulderEvery: 900,       // m of open road for each patch, about the classic lap's share
  clear: 150,               // m a patch keeps from a junction; on the right also RIGHT_CLEAR's own
  tries: 60,
});
/* On the right a patch keeps clear of where the curb edge moves or the traffic crosses it: after a lane drop (the lane open DROP_OPEN m and its taper), after an entrance (its acceleration lane), before an exit. */
const RIGHT_AFTER = { drop: 750, entrance: 500, add: VARY.clear, split: VARY.clear, exit: VARY.clear, close: VARY.clear }, RIGHT_BEFORE = { exit: 400 };

const STRAIGHTS = [[0, STRAIGHT], [STRAIGHT + Math.PI * BEND_R, 2 * STRAIGHT + Math.PI * BEND_R]];
const pick = (rand, a) => a[Math.floor(rand() * a.length)];
const between = (rand, lo, hi) => lo + rand() * (hi - lo);
/* The highest a hill of length L can climb at VARY.grade with the vertical curves (rampZ: H = g L - g^2 (a + b) / 2). */
const riseFor = (L) => VARY.grade * L - (VARY.grade * VARY.grade * (SAG_R + CREST_R)) / 2;

/* The lanes of the lap's sections, in order: each one different from the last, added at most MAX_ADD and dropped at most maxDrop at a change; the lap's own change, back to the first, a drop of at most
   one lane (it is at u 300 and the start road begins DROP_ROAD m later); a narrow and a wide section in every lap. */
function laneOrder(rand, count = VARY.count) {
  for (let t = 0; t < 400; t++) {
    const l = [VARY.startLanes[0] + Math.floor(rand() * (VARY.startLanes[1] - VARY.startLanes[0] + 1))];
    for (let i = 1; i < count; i++) {
      const p = l[i - 1], opts = [];
      for (let n = 2; n <= 7; n++) if (n !== p && n - p <= MAX_ADD && p - n <= VARY.maxDrop) opts.push(n);
      l.push(pick(rand, opts));
    }
    const first = l[0], last = l[l.length - 1];
    if (last === first || last - first > 1 || first - last > MAX_ADD) continue;
    if (Math.min(...l) > VARY.narrow || Math.max(...l) < VARY.wide) continue;
    return l;
  }
  return null;
}

/* One draft of a lap, or null where its pieces do not fit. */
function draft(rand, seed) {
  const lanes = laneOrder(rand);
  if (!lanes) return null;
  const n1 = 3 + Math.floor(rand() * 2);   // sections starting on the first straight (with the first), the rest on the second
  /* the blocks on each straight: the sections' starts in order, and the interchange and the work zone each on a straight drawn for it, at a place drawn among them */
  const rows = [[], []];
  for (let i = 1; i < VARY.count; i++) rows[i < n1 ? 0 : 1].push({ kind: "section", i });
  for (const kind of ["interchange", "zone"]) { const r = rows[Math.floor(rand() * 2)]; r.splice(Math.floor(rand() * (r.length + 1)), 0, { kind }); }
  /* each block's span (first junction to last) and what it needs after it; the lanes it is in */
  const sections = [{ lanes: lanes[0], at: 300 }], interchanges = [], zones = [];
  let secNow = 0;
  const shaped = rows.map((row, r) => row.map((b) => {
    if (b.kind === "section") {
      secNow = b.i;
      const d = lanes[b.i - 1] - lanes[b.i];
      return d > 0 ? { ...b, span: (d - 1) * DROP_ROAD, after: DROP_ROAD, add: false } : { ...b, span: OPEN_RUN, after: VARY.afterAdd, add: true };
    }
    if (b.kind === "interchange") return { ...b, span: EXIT_TO_ENTRANCE, after: DROP_ROAD };
    const len = between(rand, ...VARY.zone);
    return { ...b, span: len + OPEN_RUN, after: VARY.afterAdd, len, lanes: lanes[secNow] };
  }));
  /* the work zone needs a section of 3 lanes or more (2 stay open) */
  if (shaped.flat().some((b) => b.kind === "zone" && b.lanes < 3)) return null;
  const starts = [STRAIGHTS[0][0] + SPLITS[1] + VARY.afterStart, STRAIGHTS[1][0] + VARY.edge], ends = [STRAIGHTS[0][1] - VARY.edge, STRAIGHTS[1][1] - VARY.edge];
  for (let r = 0; r < 2; r++) {
    const row = shaped[r];
    if (!row.length) continue;
    /* the gap before each block: what the block before needs after it, more where an exit or a zone follows an add */
    const gaps = row.map((b, k) => {
      const prev = k ? row[k - 1] : null;
      if (!prev) return 0;
      let g = prev.after;
      if (prev.add && b.kind === "interchange") g = Math.max(g, VARY.exitAfterAdd - OPEN_RUN);
      if (prev.add && b.kind === "zone") g = Math.max(g, VARY.zoneAfterAdd - OPEN_RUN);
      return g;
    });
    const need = row.reduce((a, b, k) => a + gaps[k] + b.span, 0), slack = ends[r] - starts[r] - need;
    if (slack < 0) return null;
    const w = row.map(() => rand() ** 2 + 0.05), wEnd = rand() ** 2 + 0.05, W = w.reduce((a, b) => a + b, 0) + wEnd;   // uneven, so some stretches are long enough for big hills
    let x = starts[r];
    row.forEach((b, k) => {
      x += gaps[k] + (slack * w[k]) / W;
      const at = Math.round(x);
      if (b.kind === "section") sections.push({ lanes: lanes[b.i], at });
      else if (b.kind === "interchange") interchanges.push(at);
      else zones.push({ at, to: Math.round(at + b.len) });
      x += b.span;
    });
  }
  sections.sort((a, b) => a.at - b.at);
  const base = { seed, sections, interchanges, splits: SPLITS, startAt: START_AT, hills: [], shoulders: [], zones };
  const J = junctions(base).map((j) => ({ ...j, u: wrap(j.u) })).sort((a, b) => a.u - b.u);
  return { ...base, hills: hillsFor(rand, J), shoulders: shouldersFor(rand, J, zones) };
}

/* The hills of a draft: on each straight, between its junctions, LEVEL m clear of each; back to 0 m at the straight's ends and at the interchange (its ramps are level at 0). Each stretch between two of
   those has two hills or more (a single one would have to climb nowhere), each climbing or falling VARY.minRise or more within what its length allows at VARY.grade. */
function hillsFor(rand, J) {
  const out = [];
  let run = [];   // the hills since the level was last 0: a run goes on round the far bend, which holds the level it is at (FAR_BEND_LEVEL)
  for (const [s0, s1] of STRAIGHTS) {
    const pts = J.filter((j) => j.u > s0 && j.u < s1);
    /* the free stretches, each { a, b, zeroAfter }: zeroAfter where the level must be back to 0 at its end */
    const free = [];
    let a = s0 + LEVEL;
    for (const j of pts) { free.push({ a, b: j.u - LEVEL, zeroAfter: j.kind === "exit" || j.kind === "entrance" }); a = j.u + LEVEL; }
    free.push({ a, b: s1 - LEVEL, zeroAfter: s1 === STRAIGHTS[1][1] });
    for (const f of free) {
      const room = f.b - f.a, can = Math.min(VARY.hillsPer, Math.floor((room + VARY.hillGap) / (VARY.hill[0] + VARY.hillGap)));
      if (can > 0) {
        const n = can;   // every stretch with room gets its hills (Jay, 20 December, on the first varied build: "Not seeing much in the way of elevation changes up or down")
        if (n > 0) {
          const lens = [];
          let left = room - (n - 1) * VARY.hillGap;
          for (let k = 0; k < n; k++) { const most = Math.min(VARY.hill[1], left - (n - 1 - k) * VARY.hill[0]); const L = Math.round(between(rand, Math.max(VARY.hill[0], most * 0.75), Math.max(VARY.hill[0], most))); lens.push(L); left -= L; }
          let x = f.a + rand() * Math.max(0, left);
          for (const L of lens) { run.push({ at: Math.round(x), length: L }); x += L + VARY.hillGap; }
        }
      }
      if (f.zeroAfter) { out.push(...levelsFor(rand, run)); run = []; }
    }
  }
  return out.sort((p, q) => p.at - q.at);
}
/* Each hill's level, from 0 before the first back to 0 at the last; none where there are fewer than two. */
function levelsFor(rand, run) {
  if (run.length < 2) return [];
  const R = run.map((h) => riseFor(h.length)), out = [];
  let z = 0;
  for (let k = 0; k < run.length; k++) {
    if (k === run.length - 1) { if (Math.abs(z) < 1e-9) break; out.push({ ...run[k], to: 0 }); break; }
    const back = R.slice(k + 1).reduce((p, q) => p + q, 0), lo = Math.max(VARY.levels[0], z - R[k], -back), hi = Math.min(VARY.levels[1], z + R[k], back);
    let to = null;
    /* a big swing: most of what the hill can climb or fall, up or down, where the level can still get back to 0 by the stretch's end */
    for (let t = 0; t < 12 && to == null; t++) { const up = z + R[k] * 0.8 <= hi && (rand() < 0.5 || z - R[k] * 0.8 < lo), d = R[k] * between(rand, 0.8, 1), c = Math.min(Math.floor(hi), Math.max(Math.ceil(lo), Math.round(up ? z + d : z - d))); if (Math.abs(c - z) >= VARY.minRise) to = c; }
    for (let t = 0; t < 12 && to == null; t++) { const c = Math.min(Math.floor(hi), Math.max(Math.ceil(lo), Math.round(between(rand, lo, hi)))); if (Math.abs(c - z) >= VARY.minRise) to = c; }
    if (to == null) continue;
    out.push({ ...run[k], to });
    z = to;
  }
  return out;
}

/* THE CLIMBS OF A LAP (Jay, 23 December; the header at climbZ). The lap is a chain of long climbs and long descents by turns, each `long` m, and between some of them a run of short rollers. No slope is held for
   long: a climb is made of pieces, steep and easier by turns, so the road keeps changing under the car even half way up. Every run opens on a climb, FIRST m into the lap, a few seconds past where the car is
   put, because a climb shows at once what a car has (Jay, of the drivetrain test build: it "immediately put the player uphill, which lets you see the difference in the vehicles very clearly").
   THE STEEP PIECES ARE SHORT AND THE LONG PULL IS EASIER: at full throttle the slowest cars (140 km/h on the level) hold 103 km/h on 6% and 92 on 8% [M, 23 December], and points need the limit's 100 (pace.js),
   so a whole climb averages about 5 to 6% and only a piece of it goes to 8.
   Every number [invented, for Jay]. */
const LEVEL_G = 0.005;       // rise over run: under this a road reads as level [invented]
export const CLIMB = Object.freeze({
  first: [1800, 1880],       // u of the first climb's foot (the car starts at about u 1710)
  long: [800, 1900],         // m a climb or a descent, its last brow or hollow besides
  open: [700, 1200],         // m the opening climb: shorter, so the first descent comes within a minute or so
  steep: [0.062, 0.08],      // the grade of a steep piece
  ease: [0.028, 0.045],      // and of an easier one
  piece: [240, 460],         // m a piece, the curves at its ends besides
  rollers: 0.45,             // the chance of a run of rollers after a descent
  roll: [0.022, 0.045],      // a roller's grade, up and down by turns
  rollPiece: [60, 180],      // m of steady grade on a roller, its curves besides
  rollCount: [2, 4],         // rises and dips in a run of them, each
  flat: 0.12,                // of the lap, level: whole stretches of it between a climb and a descent [Jay, 23 December, having driven it at 3%: "can we try making flat be about 12% of total road instead of 3%?"]
  flats: [4, 6],             // how many stretches that is shared among
  most: 0.085,               // the steepest grade anywhere, as the classic lap's (tools/verify-hills.mjs)
  range: 230,                // m between the lap's lowest and highest places, at most
  even: [0.85, 1.18],        // how far the climbs' grades may be scaled against the descents' to close the lap
  tries: 400,
});
/* `how`: the numbers a road is drawn by, CLIMB's unless it is given its own, so roads can differ in character ({ ...CLIMB, steep: [0.03, 0.04] } is a gentler one). Null where no line fits in `tries`. */
export function climbsFor(rand, J, how = CLIMB) {
  for (let t = 0; t < how.tries; t++) {
    /* the grades in order, up first; each { g, w: m of its own, between its curves } */
    const legs = [], turns = [], start = Math.round(between(rand, ...how.first));
    let sum = 0, up = true;
    const push = (g, w) => { legs.push({ g, w }); };
    const flatM = how.flat * LAP, size = () => { let a = 0; for (let i = 0; i < legs.length; i++) a += legs[i].w + reach(legs, i); return a; };
    while ((sum = size()) < LAP - flatM - 900) {
      const dir = up ? 1 : -1, want = between(rand, ...(legs.length ? how.long : how.open));
      let steep = rand() < (legs.length ? 0.5 : 0.8), had = 0;   // the opening climb usually starts on its steep piece
      while (had < want) { const w = between(rand, ...how.piece); push(dir * between(rand, ...(steep ? how.steep : how.ease)), w); had += w + 120; steep = !steep; }
      if (!up && rand() < how.rollers) {
        const n = 2 * Math.floor(between(rand, how.rollCount[0], how.rollCount[1] + 1));
        for (let k = 0; k < n; k++) push((k % 2 ? -1 : 1) * between(rand, ...how.roll), between(rand, ...how.rollPiece));
      }
      up = !up; turns.push(legs.length);   // where this climb or descent ends
    }
    /* THE LEVEL STRETCHES, at some of the turns: a flat top before the way down, or a valley floor before the way up; never at the lap's last, so the opening climb is still met from a descent. A road is level for a moment
       at every brow and hollow besides (LEVEL_G of a grade either way), which counts toward the share */
    if (flatM > 0) {
      const own = legs.reduce((a, l, i) => { const g = legs[(i + 1) % legs.length].g; return a + (l.g * g < 0 ? 2 * LEVEL_G * (g > l.g ? SAG_R : CREST_R) : 0); }, 0), at = turns.slice(0, -1), n = Math.min(at.length, Math.floor(between(rand, how.flats[0], how.flats[1] + 1)));
      while (at.length > n) at.splice(Math.floor(rand() * at.length), 1);
      const w = at.map(() => between(rand, 0.7, 1.3)), W = w.reduce((a, b) => a + b, 0), room = Math.max(0, flatM - own);
      for (let i = at.length - 1; i >= 0; i--) legs.splice(at[i], 0, { g: 0, w: (room * w[i]) / W, flat: true });
      sum = size();
    }
    /* it must come round to the first climb from a descent, and the lap must be filled: the pieces stretch or shrink together */
    if (!up || sum > LAP + 900) continue;
    const curves = legs.reduce((a, _, i) => a + reach(legs, i), 0), held = legs.reduce((a, l) => a + (l.flat ? l.w : 0), 0), k = (LAP - curves - held) / (sum - curves - held);
    let at = start;
    const line = legs.map((l, i) => { const o = { at, g: l.g }; at += (l.flat ? l.w : l.w * k) + reach(legs, i); return o; });
    /* a hollow on a junction moves along to clear road */
    for (let i = 1; i < line.length; i++) { if (line[i].g <= line[i - 1].g) continue; const T = ((line[i].g - line[i - 1].g) * SAG_R) / 2 + 15; for (const j of J) { const d = wrap(line[i].at - j.u + LAP / 2) - LAP / 2; if (Math.abs(d) < T + boxOf(j)) line[i].at += (d < 0 ? -1 : 1) * (T + boxOf(j)) - d; } }
    /* the lap closes: the climbs steeper and the descents easier, or the other way, by the same share */
    const len = (i) => (i + 1 < line.length ? line[i + 1].at : line[0].at + LAP) - line[i].at;
    let U = 0, D = 0;
    line.forEach((l, i) => { if (l.g > 0) U += l.g * len(i); else D -= l.g * len(i); });
    const f = Math.sqrt(D / U);
    if (f < how.even[0] || f > how.even[1]) continue;
    const out = line.map((l) => ({ at: Math.round(l.at), g: l.g > 0 ? l.g * f : l.g / f }));
    if (out.some((l) => Math.abs(l.g) > how.most)) continue;
    /* past the lap's end the line goes on from u 0; whole metres moved the sum a little, which the last grade takes up */
    const order = out.map((l) => ({ at: wrap(l.at), g: l.g })).sort((a, b) => a.at - b.at);
    const last = order.length - 1, gap = (i) => (i < last ? order[i + 1].at : order[0].at + LAP) - order[i].at;
    order[last].g -= order.reduce((a, l, i) => a + l.g * gap(i), 0) / gap(last);
    if (climbsWrong(order, J)) continue;
    const zs = curvesOf(order).map((c) => c.z);
    if (Math.max(...zs) - Math.min(...zs) > how.range) continue;
    return Object.freeze(order.map(Object.freeze));
  }
  return null;
}
/* The road the curves at the two ends of the i-th grade take up of it (half of each). */
function reach(legs, i) {
  const T = (a, b) => (Math.abs(b - a) * (b > a ? SAG_R : CREST_R)) / 2, n = legs.length, g = legs[i].g;
  return T(legs[(i + n - 1) % n].g, g) + T(g, legs[(i + 1) % n].g);
}

/* The shoulder patches of a draft: on the straights, between their junctions, none on the start road or in the work zone; sides drawn, keeping the right clear where RIGHT_AFTER and RIGHT_BEFORE say. */
function shouldersFor(rand, J, zones, first = SPLITS) {
  const out = [], inZone = (u) => zones.some((z) => u > z.at - VARY.clear && u < z.to + OPEN_RUN + VARY.clear);
  for (const [s0, s1] of STRAIGHTS) {
    const pts = J.filter((j) => j.u > s0 && j.u < s1);
    const legs = [{ a: s0 + VARY.edge, b: pts[0]?.u ?? s1 - VARY.edge, from: null, to: pts[0] ?? null }];
    pts.forEach((j, k) => legs.push({ a: j.u, b: pts[k + 1]?.u ?? s1 - VARY.edge, from: j, to: pts[k + 1] ?? null }));
    for (const g of legs) {
      if (g.a >= first[0] - 1 && g.b <= first[1] + 1) continue;   // the start road
      const a0 = g.a + VARY.clear, b0 = g.b - VARY.clear;
      const fits = Math.floor((b0 - a0 + VARY.clear) / (VARY.shoulder[1] + VARY.clear)), n = Math.min(fits, Math.round(((b0 - a0) / VARY.shoulderEvery) * between(rand, 0.6, 1.4)));
      let x = a0;
      for (let k = 0; k < n; k++) {
        const len = Math.round(between(rand, ...VARY.shoulder)), room = b0 - x - len;
        if (room <= 0) break;
        const at = Math.round(x + rand() * room / Math.max(1, n - k)), to = at + len;
        let side = rand() < 0.5 ? "left" : "right";
        if (side === "right" && ((g.from && at - g.from.u < (RIGHT_AFTER[g.from.kind] ?? VARY.clear)) || (g.to && g.to.u - to < (RIGHT_BEFORE[g.to.kind] ?? VARY.clear)))) side = "left";
        if (!inZone(at) && !inZone(to)) out.push([side, at, to]);
        x = to + VARY.clear;
      }
    }
  }
  return out;
}

/* A LAP WITH SIDE ROADS (sideroads.js; Jay, 9 and 23 December: choose your road). Six points a lap where roads leave, three on each straight, each a pair of exits or one (Jay, 23 December, told that they came about every
   9 km: "Bring them closer"; and then "They should be recurring throughout the run, whether the user takes the ramp or not"): every 2 to 3 km, and just under 4 round a bend, where no road can leave. The highway's own right lanes leave and come back, so nothing has to open before an exit or close after a join, which is what kept the points far apart: each lane closed takes DROP_ROAD m.
   Between them the highway is wide, beside them narrow; it changes width of itself only where there is room, beside a side road, and nowhere is there the room for a work zone. The run starts just past the first of them, so
   the lap has no place where it is far to the next.
   SIDES [invented, for Jay], m: */
export const SIDES = Object.freeze({
  first: [330, 390],        // from a straight's start to its first exits: as near the bend as a junction may be, for the last exits are on the far side of it
  start: [860, 960],        // from where a run starts, just past the lap's first join, to its first exits: about half a minute
  between: [620, 700],      // from the last join of a point to the next point's fork: the time to read its signs and change lanes, about 20 s
  inner: [1330, 1400], single: [1330, 1500], short: [1330, 1360],   // a side road's length along the highway; the last of a straight, and the one a run starts past, are short
  apart: 300,               // between the two joins of a pair
  late: 40,                 // the last point of a straight is this near its end or nearer
  before: 600, beside: 320, after: 500,   // no other change this near before a fork, after it, and after a join
  end: 330,                 // from the last join to the bend
  lanes: [5, 7],            // the highway's, where a run starts
  wide: 0.2,                // the chance of each single exit but one being the wide road
  change: 0.6, sections: [8, 22], tries: 1500, orders: 300,
});
function wantOf(key) { const r = rng((roadSeedOf(key) ^ 0x2545f491) >>> 0), n = Math.floor(r() * PAIR_KINDS.length); return { kinds: [...PAIR_KINDS.filter((_, i) => i !== n), PAIR_KINDS[n]], second: r() < 0.6 ? ["pair", "pair"] : r() < 0.5 ? ["pair", "single"] : ["single", "pair"] }; }   // the kind the first pair leaves out, each as likely
/* WIDE PAST THE EXITS (Jay, 26 December 2026: "When the user doesn't take an offramp, we should try to keep the main highway wide when possible. Players might want to just continue on the main highway building their combo rather than
   risk it all for a temporary bonus that might not equal what they already have"). A side road still takes as many of the highway's lanes as it has, so what is left past an exit is WIDE_LANES less those: a lap's highway is WIDE_LANES lanes from
   end to end, and past its exits 4 (a pair with the truck route) to 7 of them go on, where 2 to 5 did. And it changes width nowhere else: every lane that closed did so beside a side road, on whoever had stayed.
   Nine because the greediest pair takes five, and four is the least that is wide [invented, for Jay]; map/format.js MAX_LANES is the same nine.
   THE ROAD CODES KEEP THEIR ROADS: a lap is still drawn whole at the widths it had before (sidesOrder), and widened only then (widen): the lanes are added on the right, and each side road moves out by as many, so the ground
   between the two is what it was, and a code has the exits, names, hills, bends and places it always had. */
export const WIDE_LANES = 9;
function widen(d) {
  const takes = (i) => KINDS[d.sides[i].kind].lanes, sections = [];
  let now = WIDE_LANES;   // the first section is the one past the lap's last join
  d.sections.forEach((s, k) => {
    if (s.side != null) now += k ? takes(s.side) : 0;
    else if (s.fork != null) now -= takes(s.fork) + (d.sides[s.fork].exits ? 0 : takes(s.fork - 1));   // the last fork of a point: both of a pair have left by then
    else return;   // a lane that opened or closed beside a side road
    sections.push({ ...s, lanes: now });
  });
  const at = (lay) => { const J = junctions(lay).map((j) => ({ ...j, u: wrap(j.u) })); return (kind, i) => J.find((j) => j.kind === kind && j.side === i).lanes; };
  const was = at(d), is = at({ ...d, sections });
  const sides = d.sides.map((s, i) => {
    const a = (is("fork", i) - was("fork", i)) * LANE, b = (is("join", i) - was("join", i)) * LANE, n = s.ys.length;   // m farther out where it leaves and where it joins; between, evenly from one to the other
    const ys = s.ys.map((y, k) => r2(y + a + ((b - a) * (k + 1)) / (n + 1))), plan = planOf(s.kind, s.join - s.fork, (is("fork", i) - 1) * LANE, (is("join", i) - 1 - takes(i)) * LANE, ys);
    if (!plan) throw new Error(`sections: side road ${i} does not fit beside the wider highway`);
    return { ...s, ys, length: plan[plan.length - 1].s };
  });
  return { ...d, sections, sides };
}
/* The lap's points in the order a run meets them: it starts just past the first join of the first straight, meets that straight's other two, the second straight's three, and round the bend the one it started past (`r` 2: the first straight again, a lap on). */
function draftSides(rand, seed, want) {   // `want`: what the seed asks for while it can be had: the first pair's kinds and the one left, and what the second straight's first two points are; else any
  const bag = () => { const l = PAIR_KINDS.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; },   // shuffled by hand: a sort with a random comparison asks it a different number of times in different browsers, and a road's code gave another road in each
    first = want?.kinds ?? bag(), sides = [], points = [], spans = [...STRAIGHTS, STRAIGHTS[0].map((u) => u + LAP)];
  const second = want?.second ?? [rand() < 0.6 ? "pair" : "single", rand() < 0.6 ? "pair" : "single"];
  const head = Math.round(between(rand, ...SIDES.first)), headRun = Math.round(between(rand, ...SIDES.short)), startAt = head + headRun + OPEN_RUN;   // the point a run starts past
  /* THE WIDE ROAD (sideroads.js KINDS.wide) takes four of the highway's lanes, so it leaves alone: one of the lap's single exits always is one, and each other one now and then */
  const plan = [[0, ["pair", "short"]], [1, [...second, "short"]], [2, ["head"]]], singles = plan.flatMap(([, w]) => w).filter((w) => w !== "pair").length, sure = Math.floor(rand() * singles); let single = -1;
  for (const [r, whats] of plan) {
    const [a, b] = spans[r], end = b - SIDES.end;
    let f = r === 0 ? Math.round(startAt + between(rand, ...SIDES.start)) : r === 1 ? Math.round(a + between(rand, ...SIDES.first)) : a + head;
    for (let n = 0; n < whats.length; n++) {
      const kinds = !points.length ? first : bag(), at = sides.length, two = whats[n] === "pair";
      if (points.length === 1) kinds.sort((x, y) => (y === first[2]) - (x === first[2]));   // the kind the first pair left out is next
      const run = two ? TWIN + between(rand, ...SIDES.inner) : whats[n] === "head" ? headRun : between(rand, ...SIDES[whats[n]]);
      if (whats[n] === "short") { const late = Math.round(end - run - rand() * SIDES.late); if (f > late) return null; f = late; }   // the last of a straight as far on as it can be, for the next is round the bend
      if (two) {
        const j = Math.round(f + run), flip = rand() < 0.5 ? 0 : 1;
        if (j + SIDES.apart > end) return null;
        sides.push({ ...drawSide(rand, kinds[flip], f, j + SIDES.apart, "outer"), exits: 2 }, drawSide(rand, kinds[1 - flip], f + TWIN, j, "inner"));
        if (sides[at].extra && sides[at + 1].extra === sides[at].extra) delete sides[at + 1].extra;   // the two of a pair never have the same extra
        points.push({ r, from: f, to: f + TWIN, all: [at, at + 1], joins: [at + 1, at] });
      } else {
        const j = whats[n] === "head" ? f + run : Math.round(f + run);
        if (j > end) return null;
        single++;
        sides.push({ ...drawSide(rand, single === sure || rand() < SIDES.wide ? "wide" : kinds[0], f, j), exits: 1 });
        points.push({ r, from: f, to: f, all: [at], joins: [at] });
      }
      f = Math.round(sides[at].join + between(rand, ...SIDES.between));
    }
  }
  /* the lap in order: the free stretches ({ win, open: nothing after it on its straight }), the lanes each fork takes and each join gives back */
  const steps = [], lanesOf = (i) => KINDS[sides[i].kind].lanes, joinOf = (i) => sides[i].join;
  points.forEach((p, n) => {
    const [a, b] = spans[p.r], before = points[n - 1], after = points[n + 1], last = joinOf(p.joins[p.joins.length - 1]);
    steps.push({ win: [before?.r === p.r ? joinOf(before.joins[before.joins.length - 1]) + OPEN_RUN + SIDES.after : p.r ? a + VARY.edge : startAt + OPEN_RUN + SIDES.after, p.from - SIDES.before] }, { take: p.all.map(lanesOf), at: p.to, last: p.all[p.all.length - 1] }, { win: [p.to + SIDES.beside, joinOf(p.joins[0])] }, { join: p.joins });
    if (after && after.r !== p.r) steps.push({ win: [last + OPEN_RUN + SIDES.after, b - VARY.edge], open: true });
  });
  const order = sidesOrder(rand, steps, lanesOf);
  if (!order) return null;
  const sections = [];
  steps.forEach((st, k) => {
    if (st.join) st.join.forEach((i, q) => sections.push({ lanes: order.joins.get(i), at: sides[i].join, side: i, ...(q ? { quiet: true } : {}) }));   // `quiet`: no new wave for whoever stayed on the highway (endless.js), the pair's first join was one
    if (st.take) sections.push({ lanes: order.after[k], at: st.at, fork: st.last, quiet: true });   // past a point's last fork the highway is a section of its own, narrower
    if (!st.win) return;
    const bs = order.put[k], slack = st.win[1] - st.win[0] - roomFor(st.open, bs), w = bs.map(() => rand() ** 2 + 0.05), W = w.reduce((a, b) => a + b, 0) + rand() ** 2 + 0.05;
    let x = st.win[0];
    bs.forEach((b, q) => { x += (slack * w[q]) / W; sections.push({ lanes: b.lanes, at: Math.round(x) }); x += b.span + (q + 1 < bs.length ? b.after : 0); });
  });
  sections.unshift(sections.pop());   // the lap's first section is the one a run starts in: past the last point's join
  for (const q of [...sections, ...sides]) for (const e of ["at", "fork", "join"]) if (e === "at" ? q.at != null : q.kind && q[e] != null) q[e] = Math.round(wrap(q[e]));   // a lap on is the same place, in whole metres
  const zones = [];   // no stretch between the exits is long enough to close a lane on
  /* a run is set down halfway along the road that begins at `startAt` and rolls START_PREROLL s before its first frame (endless.js), about 210 m, so that road is cut short here: the first frame is some 330 m past `startAt`, not 660, and the first exits half a kilometre on */
  const base = { seed, sections, interchanges: [], splits: [Math.round(startAt + START_ROAD)], startAt, hills: [], shoulders: [], zones, sides };
  const J = junctions(base).map((j) => ({ ...j, u: wrap(j.u) })).sort((a, b) => a.u - b.u);
  const LN = (u) => J.reduce((best, j) => (j.u <= u + 1e-6 && (!best || j.u >= best.u) ? j : best), null).lanes;
  /* THEIR BENDS, before the climbs, which take the longest to draw: a road whose swings do not fit its length, or its twin's, swings another way */
  const plans = [];
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i], place = s.exits === 2 ? "outer" : i && sides[i - 1].exits === 2 ? "inner" : "single";
    let plan = null, ys = s.ys;
    for (let t = 0; t < 40 && !plan; t++) {
      plan = planOf(s.kind, s.join - s.fork, (LN(s.fork) - 1) * LANE, (LN(s.join) - 1 - KINDS[s.kind].lanes) * LANE, ys);
      if (plan && (!followOf(plan) || (place === "inner" && !twinsApart(plan, s.fork, plans[i - 1], sides[i - 1].fork)))) plan = null;
      if (!plan) ys = drawSide(rand, s.kind, s.fork, s.join, place).ys;
    }
    if (!plan) return null;
    s.ys = ys; plans.push(plan);
  }
  const climbs = climbsFor(rand, J);
  if (!climbs) return null;
  const lay = { ...base, climbs, shoulders: shouldersFor(rand, J, zones, [startAt, startAt + 400]).filter(([side, a, b]) => side === "left" || !sides.some((s) => (b > s.fork - VARY.clear && a < s.fork + SIDES.beside) || (b > s.join - 400 && a < s.join + 500))) };
  lay.sides = sides.map((s, i) => {
    const plan = plans[i];
    const follow = followOf(plan);
    const S = plan[plan.length - 1].s, p = planAt(plan, follow[0]), q = planAt(plan, S - follow[1]), a = s.fork + p.X, b = s.fork + q.X;
    const line = climbsAlong(rand, s.kind, S, { z0: heightAt(a, lay), g0: gradeAtU(a, lay) * p.slope, z1: heightAt(b, lay), g1: gradeAtU(b, lay) * q.slope }, follow, { SAG_R, CREST_R });
    /* a road too short for hills of its own keeps the highway's height all the way, which is hills enough */
    const side = { ...s, length: S, leaves: p.X, follow, ...(line ? { climbs: line } : {}) }, zs = plan.map((q) => sideZ(side, q, S, (u) => heightAt(u, lay), climbZ));
    return { ...side, steep: Math.max(...zs.slice(6).map((z, k) => Math.abs(z - zs[k]) / (plan[k + 6].s - plan[k].s))) };
  });
  lay.sides = plowSides(lay.sides, rng((roadSeedOf(seed) ^ 0x3b9ac9f1) >>> 0));   // the plows, from a stream of their own
  lay.sides = trapSides(lay.sides, rng((roadSeedOf(seed) ^ 0x1f83d9ab) >>> 0));   // the speed traps, the same way
  lay.sides = nameSides(lay.sides, rand);   // last, so the names take nothing from the road's own draws
  lay.sides = nameTraps(lay.sides, rng((roadSeedOf(seed) ^ 0x5be0cd19) >>> 0));
  return lay;
}
/* The m a stretch's blocks need: their spans and what each needs after it, the last one's too unless the straight ends there. */
const roomFor = (open, bs) => bs.reduce((t, b, n) => t + b.span + (open && n + 1 === bs.length ? 0 : b.after), 0);
/* THE LANES OF A LAP WITH SIDE ROADS, in order: at each fork the side roads' lanes go, at each join they come back, and in each free stretch come the changes of width that fit it and are drawn. Under VARY's rules: a lap has a
   narrow section and a wide one; and it comes back to the width it began with at the join it began at. { first, put: the blocks of each stretch, joins: the lanes after each side road's join }, or null. */
function sidesOrder(rand, steps, lanesOf) {
  const room = (k) => steps[k].win[1] - steps[k].win[0];
  for (let t = 0; t < SIDES.orders; t++) {
    const first = SIDES.lanes[0] + Math.floor(rand() * (SIDES.lanes[1] - SIDES.lanes[0] + 1)), put = steps.map(() => []), joins = new Map(), after = [], seen = [first];
    let now = first, ok = true;
    for (let k = 0; k < steps.length && ok; k++) {
      const st = steps[k];
      if (st.take) { now -= st.take.reduce((a, b) => a + b, 0); seen.push(now); after[k] = now; ok = now >= 2; continue; }
      if (st.join) { for (const i of st.join) { now += lanesOf(i); seen.push(now); joins.set(i, now); } ok = now <= 7; continue; }
      const fits = (b) => roomFor(st.open, [...put[k], b]) <= room(k);
      while (rand() < SIDES.change) {
        const opts = [];
        for (let n = 2; n <= 7; n++) if (n !== now && n - now <= MAX_ADD && now - n <= VARY.maxDrop) { const b = n < now ? { kind: "section", lanes: n, span: (now - n - 1) * DROP_ROAD, after: DROP_ROAD } : { kind: "section", lanes: n, span: OPEN_RUN, after: VARY.afterAdd, add: true }; if (fits(b)) opts.push(b); }
        if (!opts.length) break;
        const b = pick(rand, opts); put[k].push(b); now = b.lanes; seen.push(now);
      }
    }
    const n = seen.length;
    if (!ok || now !== first || Math.min(...seen) > VARY.narrow || Math.max(...seen) < VARY.wide || n < SIDES.sections[0]) continue;
    return { first, put, joins, after };
  }
  return null;
}

/* A 32-bit hash of the run's seed for the road's own draws (apart from the traffic's, the time's and the weather's). */
export const roadSeedOf = (seed) => (Math.imul((Number(seed) | 0) ^ 0x27d4eb2f, 0x165667b1) ^ 0x7a3c1e55) >>> 0;
const layouts = new Map();
/* THE ROAD OF A SEED: a lap drawn as above and checked by the loop's own rules, the same for the same seed; CLASSIC where no draft passes in VARY.tries. */
/* `sides`: the lap has side roads (draftSides). It is another road from the same seed, so its `seed`, the name a ghost keeps of the road it was driven on (runghost.js), is another number. */
export const SIDES_SEED = 2 ** 32;
/* The road a layout's `seed` names (a ghost keeps it): a lap with side roads or without. */
export const layoutNamed = (name) => layoutOf(name, { sides: name >= SIDES_SEED / 2 });
/* WHERE THE HIGHWAY MAY WIND AND BE TUNNELLED ON A LAP WITH SIDE ROADS (places.js windsFor, tunnelsFor): for each, { from, to: where it leaves and joins again, room(u): how far to the right the highway may swing at u, m, before the
   pavements are nearer than BESIDE_GAP; 0 where they run together }. The side roads are drawn from the loop's straight, so the winding gives way to them, and a tunnel's hill stands TUNNEL_OFF clear of the whole of one. */
const BESIDE_GAP = 26, TUNNEL_OFF = 90;   // m [invented: twinsApart's own, and the hill's shoulder (three/tunnel.js) with room]
function besideOf(d) {
  const J = junctions(d).map((j) => ({ ...j, u: wrap(j.u) })).sort((a, b) => a.u - b.u), lanes = (u) => (J.filter((j) => j.u <= u + 1e-6).pop() ?? J[J.length - 1]).lanes;
  return d.sides.map((s) => {
    const plan = planOf(s.kind, s.join - s.fork, (lanes(s.fork) - 1) * LANE, (lanes(s.join) - 1 - KINDS[s.kind].lanes) * LANE, s.ys), at = (X) => { let k = 0; while (k + 1 < plan.length && plan[k + 1].X < X) k++; return plan[k].Y; };
    return { from: s.fork, to: s.join, room: (u) => { const v = wrap(u); return v < s.fork - 40 || v > s.join + 40 ? Infinity : v < s.fork || v > s.join ? 0 : at(v - s.fork) - LANE / 2 - (lanes(v) - 1.5) * LANE - BESIDE_GAP; } };
  });
}
export function layoutOf(seed, { sides = false } = {}) {
  const key = (Number(seed) | 0) + (sides ? SIDES_SEED : 0);
  if (layouts.has(key)) return layouts.get(key);
  let lay = CLASSIC;
  for (let t = 0; t < (sides ? SIDES.tries : VARY.tries); t++) {
    let d = null;
    try { d = (sides ? draftSides : draft)(rng((roadSeedOf(key) + t * 0x9e3779b9) >>> 0), key, t < SIDES.tries * 0.6 ? wantOf(key) : null); } catch { /* a side road whose bends or climbs do not fit: drawn again */ }
    if (!d) continue;
    /* THE ROAD CODES KEEP THEIR ROADS (seedrace.js): the draft's own hills are still drawn and checked, though the climbs replace them, because every draw after them and which draft passes depend on it. So a code from before
       23 December gives the same sections, exits, work zone and shoulders as it did, and an old ghost still drives on its road; only the height is new. */
    try { sectionsLoop(d); sectionShoulders(d); } catch { continue; }   // a draft that breaks a rule is drawn again
    const old = d;   // what the places are laid out on
    if (sides) try { d = widen(old); sectionsLoop(d); sectionShoulders(d); } catch { continue; }
    const climbs = sides ? null : climbsFor(rng((roadSeedOf(key) ^ 0x51ed270b) >>> 0), junctions(d));   // draftSides has drawn its climbs, and there are no codes from before it
    lay = climbs ? { ...d, hills: [], climbs } : d;
    /* THE PLACES the lap runs through and the winding of its forests (places.js), from a stream of their own, after everything a road code draws */
    const pr = rng((roadSeedOf(key) ^ 0x2c1b3c6d) >>> 0), JJ = junctions(old);
    const near = sides ? besideOf(d) : null, room = near && ((u) => near.reduce((m, s) => Math.min(m, s.room(u)), Infinity)), signs = sides ? sideSigns(lay).map((q) => wrap(uOf(q.x, q.y))) : [],
      shut = near ? [...near.map((s) => [s.from - TUNNEL_OFF, s.to + TUNNEL_OFF]), ...signs.map((u) => [u - FILL.sight, u + 5])] : [];   // and never over a big sign, or so close before one that it is not read in the open
    const wind = (list) => windsFor(pr, list, JJ, STRAIGHTS, boxOf, LAP, room), bores = sides ? (q) => tunnelsFor(rng(roadSeedOf(q.at)), [{ ...q, kind: "forest" }], [], JJ, boxOf, LAP, shut).length > 0 : null;   // the side roads leave few stretches with room for a tunnel, so one of those is a forest where it can be
    /* and shorter tunnels between, so one is never far off (places.js FILL): the places are drawn to allow them, and each brings its own woods */
    const spots = sides ? fillSpots(JJ, boxOf, LAP, shut, wrap(lay.sections[0].at)) : null;
    let places = placesFor(pr, { ...lay, sections: old.sections }, LAP, (q) => wind([{ ...q, kind: "forest" }]).reduce((a, w) => a + w.length, 0) / q.length, bores, spots), winds = wind(places), tunnels = tunnelsFor(pr, places, winds, JJ, boxOf, LAP, shut);
    if (sides) { tunnels = fillTunnels(tunnels, spots, places, LAP, lay.startAt + FIRST_FRAME); places = woodsIn(places, tunnels, LAP); winds = wind(places); }
    lay = Object.freeze({ ...lay, places, winds, tunnels });
    /* THE SPEED TRAPS along the highway itself (traps.js), clear of all of that */
    if (sides) lay = Object.freeze({ ...lay, traps: trapSpots(rng((roadSeedOf(key) ^ 0x6a09e667) >>> 0), junctions(lay), lay, signs, LAP) });
    sectionsLoop(lay);
    break;
  }
  if (layouts.size > 32) layouts.delete(layouts.keys().next().value);
  layouts.set(key, lay);
  return lay;
}

/* THE SIDE ROADS' BIG SIGNS (sideroads.js bigSigns), each { x, y, z, h, ... } at the road's right edge; none on a lap without side roads. */
export function sideSigns(lay = CLASSIC) {
  if (!lay.sides) return [];
  const J = junctions(lay), base = lay.sections[0].at, lanesAt = (u) => { const a = base + wrap(u - base); return J.reduce((n, j) => (j.u <= a + 1e-6 ? j.lanes : n), J[J.length - 1].lanes); };
  return bigSigns(lay, (u, right) => { const p = lapAt(u, lay); return { x: p.x - Math.sin(p.h) * right, y: p.y + Math.cos(p.h) * right, z: heightAt(u, lay), h: p.h }; }, lanesAt, LAP);
}
/* How far (x, y) is from the loop's line, m: a place on a side road is well off it. */
export const offLoop = (x, y, lay = null) => { const p = lapAt(uOf(x, y, lay), lay ?? CLASSIC); return Math.hypot(x - p.x, y - p.y); };

/* WHERE A POINT IS ROUND THE LAP: the u of the loop's line nearest (x, y), for whatever needs the road's height at a place (runghost.js: a ghost from another road is set on this one). */
export function uOf(x, y, lay = null) {   // `lay`: its road's own line, square to it, where it winds (a lane 15 m to its side is a metre or two farther along than its x says)
  if (lay?.winds?.length) { let u = uOf(x, y); for (let i = 0; i < 3; i++) { const p = lapAt(u, lay); u += (x - p.x) * Math.cos(p.h) + (y - p.y) * Math.sin(p.h); } return wrap(u); }
  const L = STRAIGHT, R = BEND_R;
  if (x >= -L / 2 && x <= L / 2) return y < 0 ? x + L / 2 : L + Math.PI * R + (L / 2 - x);
  if (x > L / 2) { const a = Math.atan2(y, x - L / 2); return L + (a + Math.PI / 2) * R; }
  let a = Math.atan2(y, x + L / 2) - Math.PI / 2; if (a < 0) a += 2 * Math.PI;
  return 2 * L + Math.PI * R + a * R;
}
