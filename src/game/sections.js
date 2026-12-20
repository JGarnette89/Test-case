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
export const LEVEL = 150;          // m kept level either side of a junction and at a bend's ends [invented]
export const SIGHT_OBJECT = 1.0;   // m: the height of a stopped car that must show over a crest [invented: a car's roof is about 1.4 m; its rear window and lights lower]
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
export const hillsOf = () => { let z = HILLS[HILLS.length - 1].to; return HILLS.map((h) => { const o = { ...h, from: z, rise: h.to - z }; z = h.to; return o; }); };
const RAMPS = hillsOf();
/* The hills' height at u: the level the road is at, or part way up or down. */
export function hillZ(u) {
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
export const heightAt = (u) => { const p = lineAt(u); return 10 * Math.sin(Math.PI * p.bend) ** 2 + hillZ(u); };

/* A road of `lanes` lanes: its centreline (lanes - 3) / 2 lanes to the right of the loop's line (y is down: the right of heading h is h + 90 degrees), at heightAt. */
const centre = (u, lanes) => {
  const p = lineAt(u), off = ((lanes - 3) / 2) * LANE;
  return { x: r2(p.x - Math.sin(p.h) * off), y: r2(p.y + Math.cos(p.h) * off), z: r2(heightAt(u)), h: p.h };
};

/* The lap's junctions in order from the first section's start: each is { u (unwrapped), kind, lanes after it, section }. A section with fewer lanes than the last gets one drop per lane. */
export function junctions() {
  const out = [], base = SECTIONS[0].at;
  const along = (u) => base + wrap(u - base);   // unwrapped from the first section's start
  SECTIONS.forEach((s, i) => {
    const prev = SECTIONS[(i + SECTIONS.length - 1) % SECTIONS.length].lanes, at = along(s.at);
    if (s.lanes > prev) out.push({ u: at, kind: "add", lanes: s.lanes, section: i }, { u: at + OPEN_RUN, kind: "split" });
    else for (let k = 0; k < prev - s.lanes; k++) out.push({ u: at + k * DROP_ROAD, kind: "drop", lanes: prev - k - 1, section: i });
  });
  INTERCHANGES.forEach((x, j) => { out.push({ u: along(x), kind: "exit", ramp: `off-${j}` }, { u: along(x + EXIT_TO_ENTRANCE), kind: "entrance", ramp: `on-${j}` }); });
  for (const x of SPLITS) out.push({ u: along(x), kind: "split" });
  for (const z of ZONES) out.push({ u: along(z.at), kind: "close" }, { u: along(z.to), kind: "add", reopen: true }, { u: along(z.to) + OPEN_RUN, kind: "split" });
  out.sort((a, b) => a.u - b.u);
  /* The lanes and section after a ramp junction are the road's before it; a work zone's closing takes one lane away and its end gives it back. */
  let lanes = SECTIONS[SECTIONS.length - 1].lanes, section = SECTIONS.length - 1;
  for (const j of out) { if (j.kind === "close" || j.reopen) { j.lanes = lanes + (j.reopen ? 1 : -1); j.section = section; } else if (j.lanes == null) { j.lanes = lanes; j.section = section; } lanes = j.lanes; section = j.section; }
  return out;
}

/* THE WORK ZONES as built: { u0 (the closing), u1 (where the lane opens again), lanes (open through it), kmh, open (m the lane stays open before its taper), roads (their ids), along (every loop road and the u it starts at) }, u unwrapped as junctions() has them. */
export function zonesOf() {
  const J = junctions(), out = [];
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
export const lanesOfSection = (sec) => SECTIONS[sec]?.lanes ?? null;

/* THE MAP. Throws on a layout that breaks its own rules, so a change to the numbers above that cannot be built is caught by tools/verify-sections.mjs, not on the road. */
export function sectionsLoop() {
  const m = emptyMap("endless-sections", "Endless highway in sections of 2 to 7 lanes");
  const L = STRAIGHT, R = BEND_R;
  m.bounds = { x: -L / 2 - R - 700, y: -R - 700, w: L + 2 * R + 1400, h: 2 * R + 1400 };
  m.traffic = { trucks: 0.12, shape: true };
  const J = junctions(), ids = [];
  /* the roads in a work zone: from its closing to the next junction that adds lanes */
  const zoned = []; { let on = false; for (let n = 0; n < 2 * J.length; n++) { const j = J[n % J.length]; if (j.kind === "close") on = true; else if (j.kind === "add") on = false; if (n >= J.length) zoned[n - J.length] = on; } }
  for (const h of hillsOf()) {
    if (!(h.length > 0)) throw new Error(`sections: the hill at u ${h.at} has no length`);
    if (!Number.isFinite(gradeOf(h))) throw new Error(`sections: the hill at u ${h.at} cannot rise ${h.rise} m in ${h.length} m with its curves`);
    for (const u of [h.at - LEVEL, h.at + h.length + LEVEL]) if (!lineAt(u).straight || !lineAt(h.at).straight) throw new Error(`sections: the hill at u ${h.at} is within ${LEVEL} m of a bend`);
    for (const j of J) { const d = wrap(j.u - h.at); if (d < h.length + LEVEL || d > LAP - LEVEL) throw new Error(`sections: the hill at u ${h.at} is within ${LEVEL} m of the ${j.kind} at u ${wrap(j.u)}`); }
  }
  for (const j of J) if ((j.kind === "exit" || j.kind === "entrance") && Math.abs(hillZ(j.u)) > 1e-9) throw new Error(`sections: the ${j.kind} at u ${wrap(j.u)} is not at 0 m (its ramp is level at 0)`);
  for (const u of [0, STRAIGHT, STRAIGHT + Math.PI * BEND_R, 2 * STRAIGHT + Math.PI * BEND_R]) if (Math.abs(hillZ(u - 1)) > 1e-9 || Math.abs(hillZ(u + 1)) > 1e-9) throw new Error(`sections: the road is not at 0 m where a bend meets a straight (u ${u.toFixed(0)})`);
  J.forEach((j, i) => {
    const a = j.u, b = i + 1 < J.length ? J[i + 1].u : J[0].u + LAP;
    if (!lineAt(a).straight) throw new Error(`sections: a ${j.kind} at u ${a} is on a bend; every junction is on a straight`);
    if (j.kind === "add" && j.lanes - J[(i + J.length - 1) % J.length].lanes > MAX_ADD) throw new Error(`sections: ${j.lanes - J[(i + J.length - 1) % J.length].lanes} lanes added at u ${a}; at most ${MAX_ADD} at a join (the ends must be within SNAP of the node)`);
    if (j.kind === "close" && (J[(i + J.length - 1) % J.length].lanes < 3)) throw new Error(`sections: the work zone at u ${a} would leave fewer than two lanes`);
    if ((j.kind === "drop" || j.kind === "entrance" || j.kind === "close") && b - a < DROP_ROAD - 1e-6) throw new Error(`sections: the road after the ${j.kind} at u ${a} is ${(b - a).toFixed(0)} m; at least ${DROP_ROAD}`);
    const k = J.slice(0, i).filter((q) => q.section === j.section).length, id = roadIdOf(j.section, k);
    ids.push(id);
    const pts = [];
    for (let u = a; u < b - 0.5; u += 4) pts.push(centre(u, j.lanes));   // every 4 m, and no step under half a metre before the end (no repeated point)
    pts.push(centre(b, j.lanes));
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
  /* The ramps, 35 degrees off the loop to the right of travel, 400 m long (testLoop's). */
  const RAMP = 400, ANG = (35 * Math.PI) / 180;
  const ray = (h, d) => ({ x: Math.cos(h) * d, y: Math.sin(h) * d });
  const line = (a, b, n = 40) => Array.from({ length: n + 1 }, (_, i) => ({ x: r2(a.x + ((b.x - a.x) * i) / n), y: r2(a.y + ((b.y - a.y) * i) / n), z: 0 }));
  for (const j of J) {
    if (j.kind !== "exit" && j.kind !== "entrance") continue;
    const p = centre(j.u, j.lanes);
    if (j.kind === "exit") { const d = ray(p.h + ANG, RAMP); m.roads.push(road({ id: j.ramp, kind: "arterial", lanes: 1, oneWay: true, speed: 60, points: line(p, { x: p.x + d.x, y: p.y + d.y }) })); }
    else { const d = ray(p.h - ANG, RAMP); m.roads.push(road({ id: j.ramp, kind: "arterial", lanes: 1, oneWay: true, speed: 80, points: line({ x: p.x - d.x, y: p.y - d.y }, p) })); }
  }
  return m;
}

/* The shoulder patches by road, in metres along each road from its start: { [road id]: [[side, from, to]] }. Each patch lies on one road. */
export function sectionShoulders() {
  const J = junctions(), out = {};
  const along = (u) => SECTIONS[0].at + wrap(u - SECTIONS[0].at);
  for (const [side, u0, u1] of SHOULDERS) {
    const a = along(u0), b = a + (u1 - u0);
    const i = J.findIndex((j, n) => j.u <= a && b <= (n + 1 < J.length ? J[n + 1].u : J[0].u + LAP));
    if (i < 0) throw new Error(`sections: the shoulder at u ${u0}-${u1} crosses a junction`);
    const j = J[i], id = roadIdOf(j.section, J.slice(0, i).filter((q) => q.section === j.section).length);
    (out[id] ??= []).push([side, a - j.u, b - j.u]);
  }
  return out;
}

/* The road the run starts on: the short one from START_AT, in the 3-lane section. */
export function sectionsStartRoad() {
  const J = junctions(), i = J.findIndex((j) => Math.abs(wrap(j.u) - START_AT) < 1e-6);
  const j = J[i];
  return roadIdOf(j.section, J.slice(0, i).filter((q) => q.section === j.section).length);
}
