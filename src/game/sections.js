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
  { lanes: 4, at: 5000 },
  { lanes: 7, at: 6300 },
  { lanes: 6, at: 9200 },
  { lanes: 4, at: 10700 },
  { lanes: 2, at: 12700 },
  { lanes: 4, at: 15600 },
];
export const START_SECTION = 0;
/* WHERE THE RUN STARTS: the player is put half way along the road they start on (sim/drive.js playerOn) and rolled START_PREROLL s (endless.js), so the start road is a short one, cut by
   two plain joins that change nothing (SPLITS), from START_AT: about 1 km of the 3-lane section before the first new one [invented]. */
export const SPLITS = [1300, 1700], START_AT = 1300;
/* THE INTERCHANGE: an exit at u and an entrance EXIT_TO_ENTRANCE m on, as testLoop's (two 400 m ramps at 35 degrees need more than 660 m between them). One, not testLoop's four: the drops
   take the room [invented]. */
export const INTERCHANGES = [3300];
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
  ["left", 4500, 4850],
  ["left", 5300, 5650],
  ["left", 9500, 9850],
  ["right", 10100, 10400],
  ["left", 11000, 11350],
  ["right", 12200, 12450],
  ["left", 12900, 13250],
  ["right", 14300, 14650],
  ["left", 14900, 15250],
];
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
/* HILLS (Jay, 18 December 2026: "Look into if the road can rise and dip, I was driving today and that was a huge part of the experience"). Crests and dips on the straights, each one raised
   cosine: `rise` m (negative is a dip) over `length` m from `at` u round the lap, level at both ends. [invented, for Jay: every number here.]
   THE RULES THEY KEEP (tools/verify-hills.mjs holds each one):
   - LEVEL JUNCTIONS: no hill within LEVEL m of a junction or a bend (map/highway.js: every junction on level ground; the ramps are level), so a join, a drop, an exit or an entrance is flat.
   - NEVER A BLIND CREST: over every crest the low camera sees a stopped car's roof (SIGHT_OBJECT m up) at least as far ahead as the haze starts for the slowest-stopping car in the worst
     weather (lowcam.js hazeFor: the distance the car needs to stop from its top speed). The haze's own promise, that it never hides a car the player must brake for, holds over the hills.
     A raised cosine's tightest curve is length^2 / (2 pi^2 |rise|) m in radius, at its middle and, as tight the other way, at its two ends: so the lip at the top of a DIP is a crest
     too, and a dip is held to the same rule. A taller hill needs a longer one: about 4,400 m of radius here, so 6 m wants 720 m and 9 m 900 m.
   - The steepest grade is pi rise / length: about 3.5% here. Your car feels it (sim/player.js gradeAt: more pedal up, it runs on down); the traffic holds its speed (it does not feel hills yet). */
export const HILLS = [
  { at: 450, length: 700, rise: 5.5 },
  { at: 1850, length: 700, rise: -5.5 },
  { at: 4150, length: 700, rise: 5.5 },
  { at: 5200, length: 900, rise: -8 },
  { at: 9350, length: 900, rise: 9 },
  { at: 10850, length: 700, rise: -5.5 },
  { at: 11850, length: 700, rise: 5.5 },
  { at: 12850, length: 650, rise: -4.5 },
  { at: 13850, length: 800, rise: 7 },
  { at: 14700, length: 750, rise: -6.5 },
];
export const LEVEL = 150;          // m kept level either side of a junction and at a bend's ends [invented]
export const SIGHT_OBJECT = 1.0;   // m: the height of a stopped car that must show over a crest [invented: a car's roof is about 1.4 m; its rear window and lights lower]
/* The hills' height at u (0 off every hill). */
export function hillZ(u) {
  u = wrap(u);
  let z = 0;
  for (const h of HILLS) { const t = (u - h.at) / h.length; if (t > 0 && t < 1) z += (h.rise * (1 - Math.cos(2 * Math.PI * t))) / 2; }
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
    if (s.lanes > prev) out.push({ u: at, kind: "add", lanes: s.lanes, section: i });
    else for (let k = 0; k < prev - s.lanes; k++) out.push({ u: at + k * DROP_ROAD, kind: "drop", lanes: prev - k - 1, section: i });
  });
  INTERCHANGES.forEach((x, j) => { out.push({ u: along(x), kind: "exit", ramp: `off-${j}` }, { u: along(x + EXIT_TO_ENTRANCE), kind: "entrance", ramp: `on-${j}` }); });
  for (const x of SPLITS) out.push({ u: along(x), kind: "split" });
  out.sort((a, b) => a.u - b.u);
  /* The lanes and section after a ramp junction are the road's before it. */
  let lanes = SECTIONS[SECTIONS.length - 1].lanes, section = SECTIONS.length - 1;
  for (const j of out) { if (j.lanes == null) { j.lanes = lanes; j.section = section; } lanes = j.lanes; section = j.section; }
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
  for (const h of HILLS) {
    if (!(h.length > 0)) throw new Error(`sections: the hill at u ${h.at} has no length`);
    for (const u of [h.at - LEVEL, h.at + h.length + LEVEL]) if (!lineAt(u).straight || !lineAt(h.at).straight) throw new Error(`sections: the hill at u ${h.at} is within ${LEVEL} m of a bend`);
    for (const j of J) { const d = wrap(j.u - h.at); if (d < h.length + LEVEL || d > LAP - LEVEL) throw new Error(`sections: the hill at u ${h.at} is within ${LEVEL} m of the ${j.kind} at u ${wrap(j.u)}`); }
  }
  J.forEach((j, i) => {
    const a = j.u, b = i + 1 < J.length ? J[i + 1].u : J[0].u + LAP;
    if (!lineAt(a).straight) throw new Error(`sections: a ${j.kind} at u ${a} is on a bend; every junction is on a straight`);
    if (j.kind === "add" && j.lanes - J[(i + J.length - 1) % J.length].lanes > MAX_ADD) throw new Error(`sections: ${j.lanes - J[(i + J.length - 1) % J.length].lanes} lanes added at u ${a}; at most ${MAX_ADD} at a join (the ends must be within SNAP of the node)`);
    if ((j.kind === "drop" || j.kind === "entrance") && b - a < DROP_ROAD - 1e-6) throw new Error(`sections: the road after the ${j.kind} at u ${a} is ${(b - a).toFixed(0)} m; at least ${DROP_ROAD}`);
    const k = J.slice(0, i).filter((q) => q.section === j.section).length, id = roadIdOf(j.section, k);
    ids.push(id);
    const pts = [];
    for (let u = a; u < b - 0.5; u += 4) pts.push(centre(u, j.lanes));   // every 4 m, and no step under half a metre before the end (no repeated point)
    pts.push(centre(b, j.lanes));
    const accel = j.kind === "entrance" ? { accel: { start: { from: j.ramp, length: ACCEL } } } : j.kind === "drop" ? { accel: { start: { from: null, length: DROP_OPEN, drop: true } } } : {};
    m.roads.push(road({ id, kind: "highway", lanes: j.lanes, oneWay: true, points: pts.map(({ x, y, z }) => ({ x, y, z })), ...accel }));
  });
  /* The drops are fed by the road before them; the joins where the width changes are explicit nodes half way between the two ends. */
  J.forEach((j, i) => {
    const prev = (i + J.length - 1) % J.length;
    if (j.kind === "drop") m.roads[i].accel.start.from = ids[prev];
    if (j.kind === "add" || j.kind === "drop") {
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
