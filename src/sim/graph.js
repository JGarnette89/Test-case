/* =====================================================================
   THE SIM ON A ROAD NETWORK: intersections wherever roads meet, at
   whatever bearings, with however many legs.

   SIMULATOR.md 2.4, the one real refactor in the core. The compass
   intersection (intersection.js) has four legs at N/E/S/W and a grid
   places them a reach apart; the map has nodes where strokes met,
   three-legged, four-legged, five-legged, skewed. THE RULES DO NOT
   CHANGE; THEIR COORDINATES DO. Right of way is still path conflict
   (DECISIONS.md 5.3), the right-hand rule and left-yields-to-oncoming
   are still the tie-breaks, gap acceptance is still the whole of a
   two-way stop -- crossing.js keeps every one of them and asks the
   LAYOUT what "on my right" and "oncoming" mean, in bearings, instead
   of looking them up in a table.

   So this file produces, for every node of a loaded map, a layout in
   the shape crossing.js already consumes:

     layout.paths[route]      a path from one leg to another, as a
                              polyline with cumulative distance, where
                              the stop line and the box are along it
     layout.conflicts["a|b"]  where two paths would put two cars in the
                              same place, by footprint scan, unchanged
     layout.legs[id]          each leg's bearing and control

   and a COURSE in the shape course.js already consumes: `at[k]` per
   node, `joins` for what is on the other end of each leg, and lanes
   with positions along them.

   THE LINK IS THE ROAD, and the seam is its midpoint. A road between
   two nodes is the exit leg of one and the approach leg of the other,
   as course.js has always had it; a car runs off the end of one path
   onto the start of the next at the same metre, and the seam is exact
   because both paths are cut from the same polyline at the same point.
   A road with an edge at one end starts or ends the path there
   instead, and a road with edges at both ends -- stage 0's two roads
   -- is a lane with no intersection on it at all: one path, no line,
   no conflicts.

   Metres and seconds, like everything in src/sim/.
   ===================================================================== */
import { turnPoints } from "../core/turn.js";

import { CAR, weaveRoom } from "./traffic.js";
import { conflictsBetween, poseAt, segAt, LINE_SETBACK } from "./intersection.js";
import { CROSSWALK_W } from "../map/format.js";
import { signalFor, isSignal } from "./signal.js";
import { coordinate } from "./progression.js";
import { defaultTurns, receive, checkTurns } from "./lanes.js";
import { ribbonOf } from "../iso/road.js";
import { rng } from "../core/rng.js";
import { hasBays, offsetsOf, offsetLine } from "../map/bays.js";
import { hasAccel, accelAt, accelLane } from "../map/accel.js";

/* HOW FAR FROM OPPOSITE STILL COUNTS AS ONCOMING. A left turn yields
   to the oncoming approach; at a skewed crossing "oncoming" is the leg
   within this many degrees of straight across. FLAGGED AS A DESIGN
   CONSTANT AND A DOMAIN QUESTION: a five-way at 72 degrees has no leg
   inside it and every pair falls to the right-hand rule, which is a
   claim about how a driver reads such a place that the maintainer has
   not ruled on. Forty degrees so that anything a driver would call
   "straight ahead" is oncoming and a crossing at sixty is not. */
export const ONCOMING_TOL = 40;
/* WHAT A DRIVER CALLS STRAIGHT ON. The test map's bent road arrives at
   its crossroads 25 degrees off square -- a bow's tangent at its end --
   and at twelve degrees there was no straight exit from the north, so
   "no signal" became a right turn. A driver at a crossroads whose other
   exits are right angles calls a 25 degree kink straight on, and does
   not signal for it. Thirty degrees. Separate from ARC_FROM: whether to
   BUILD an arc is geometry, and a 25 degree kink still wants one. */
const STRAIGHT_TOL = 30;
const ARC_FROM = 5;

const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;   // to (-180, 180]
const bearingOf = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* IS `theirs` ON THE RIGHT OF A CAR ARRIVING FROM `mine`? The car is
   travelling in from its leg, so its right hand points at bearings
   between its own leg's bearing and the one opposite, going the short
   way round clockwise -- which with y down and headings clockwise is
   the half-turn BELOW its bearing. The compass version was `rightOf(N)
   === W`: north is -90, west is 180, and 180 - (-90) normalised is
   -90, on the right. Exactly opposite is on nobody's right, which is
   what leaves two opposing lefts to `settle`'s next rule. */
export function onRightOf(layout, mine, theirs) {
  const a = layout.legs[mine]?.bearing, b = layout.legs[theirs]?.bearing;
  if (a == null || b == null) return false;
  const d = norm(b - a);
  return d < 0 && d > -180;
}

/* IS `theirs` ONCOMING TO `mine`: within ONCOMING_TOL of straight
   across. The compass version was `OPPOSITE[from]`. */
export function oncoming(layout, mine, theirs) {
  const a = layout.legs[mine]?.bearing, b = layout.legs[theirs]?.bearing;
  if (a == null || b == null) return false;
  return Math.abs(norm(b - a)) >= 180 - ONCOMING_TOL;
}

/* WHAT KIND OF TURN a path from one leg to another is, from the
   heading change: the car arrives heading opposite to its leg's
   bearing and leaves along the other's. Positive is clockwise, which
   with y down is a right turn. */
export function intentOf(layout, from, to) {
  if (from === to) return "straight";
  if (layout.legs[to].fork && !layout.legs[from].fork) return "right";   // A FORK (map/format.js road `fork`): a road that leaves beside the carriageway almost straight on, as a highway exit does, is the turn to the right by name, not by its angle
  const turn = norm(layout.legs[to].bearing - (layout.legs[from].bearing + 180));
  return Math.abs(turn) < STRAIGHT_TOL ? "straight" : turn > 0 ? "right" : "left";
}

/* ---- lanes along a road --------------------------------------------- */
/* THE LANES A CAR DRIVES ALONG A ROAD, in one direction: the centreline
   offset to the right of travel by half a lane for lane 0, a lane and
   a half for lane 1, and so on -- lane 0 is BESIDE THE CENTRE LINE and
   the last lane is the curb lane -- each with cumulative distance from
   its own start. `dir` +1 runs the road's points in order, -1 reversed.

   MORE THAN ONE LANE EACH WAY, from 20 September. Every road had been
   one lane each way, the examiner project's narrow street, and the
   maintainer's first drive called the roads "very restrictive": with
   one lane there is nowhere to go, nothing to pass, and any car ahead
   is a wall. The map's `lanes` per direction is honoured from here,
   and lane changing is REACHABLE -- a lane is a polyline with an id,
   following is per lane already, and a car that moves to the next lane
   is a car on the next polyline. The player does it now (drive.js);
   the traffic will. */
/* THE ROAD'S OWN DISTANCE AT EACH SAMPLE OF A LANE, in its direction of
   travel: the one coordinate that agrees ACROSS lanes. A lane's own arc
   length does not -- on a bend the inner lane is shorter, so two lanes'
   midpoints (their seams) are not level, and "distance remaining to the
   seam" compared across lanes was out by half the difference: 5.7 m on the
   endless highway's bend, enough for a car changing lane to believe it had
   room behind a car it was touching (21 October). Every lane is built from
   its road's samples, so the road's distance is carried sample for sample. */
export const alongFor = (road, dir) => (dir > 0 ? road.at.slice() : road.at.map((x) => road.length - x).reverse());
export function laneAlong(road, dir, lane, index = 0, oneWayOf = 0) {
  const pts = dir > 0 ? road.pts : road.pts.slice().reverse();
  /* ribbonOf offsets by width/2 each side. A two-way road's lane i is
     (i + 1/2) lanes right of the centre line; a ONE-WAY road's lanes are
     centred on it, lane 0 leftmost -- a negative width puts `right` on the
     left (8 October: one-way was drawn one-way and driven two-way). */
  const { right } = ribbonOf(pts, lane * (2 * index + 1 - oneWayOf));
  const at = [0];
  for (let i = 1; i < right.length; i++) at.push(at[i - 1] + dist(right[i], right[i - 1]));
  return { id: `${road.id}:${dir > 0 ? "fwd" : "rev"}#${index}`, road: road.id, dir, index, pts: right, at, length: at[at.length - 1], along: alongFor(road, dir) };
}

/* THE LANES OF A ROAD WITH TURN BAYS (map/bays.js): the through lanes,
   which move out as the median opens, and each bay's own lane, which lies
   on its neighbour until the taper and then eases across. Every lane runs
   the whole road so that positions on two lanes compare by length the way
   every lane change already does. `opensAt` is where, along the bay's
   lane, the taper begins -- nobody enters a bay, or appears in one,
   before it. */
function lanesWithBays(road) {
  const o = offsetsOf(road);
  const out = {};
  const mk = (dir, key, offs) => {
    const fwd = dir === "fwd";
    const pts = offsetLine(fwd ? road.pts : road.pts.slice().reverse(), fwd ? offs : offs.slice().reverse());
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i], pts[i - 1]));
    return { id: `${road.id}:${dir}#${key}`, road: road.id, dir: fwd ? 1 : -1, index: key, pts, at, length: at[at.length - 1], along: alongFor(road, fwd ? 1 : -1) };
  };
  for (const dir of ["fwd", "rev"]) {
    o[dir].through.forEach((offs, i) => { out[`${road.id}:${dir}#${i}`] = mk(dir, i, offs); });
    const open = o.open[dir === "fwd" ? "end" : "start"];
    /* Sample order along THIS direction's travel. */
    const seq = dir === "fwd" ? open : open.slice().reverse();
    const first = seq.findIndex((f) => f > 1e-3);
    for (const [side, list] of [["L", o[dir].left], ["R", o[dir].right]]) {
      list.forEach((offs, j) => {
        const L = mk(dir, `${side}${j}`, offs);
        L.bay = side === "L" ? "left" : "right";
        L.opensAt = first < 0 ? L.length : L.at[Math.max(0, first - 1)];
        out[L.id] = L;
      });
    }
  }
  return out;
}

/* THE OLD SINGLE RULE, kept for what still asks it the old way. The
   graph no longer uses it: permitted movements are per lane now and
   connectivity is checked (lanes.js). Its straight-on branch -- "the
   nearest lane the road ahead has" -- is exactly the silent merge
   inside the box that the maintainer ruled out. */
export function laneForTurn(kind, fromLeg, toLanes) {
  if (kind === "right") return fromLeg.curb ? toLanes - 1 : null;
  if (kind === "left") return fromLeg.inner ? 0 : null;
  return Math.min(fromLeg.lane, toLanes - 1);
}

/* The polyline of a lane between two arc positions, cut exactly. */
function cut(laneP, s0, s1) {
  const { pts, at } = laneP;
  const posAt = (s) => {
    const t = Math.max(0, Math.min(laneP.length, s));
    let i = 1;
    while (i < at.length - 1 && at[i] < t) i++;
    const f = (t - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f, z: (pts[i - 1].z ?? 0) + ((pts[i].z ?? 0) - (pts[i - 1].z ?? 0)) * f };
  };
  const out = [posAt(s0)];
  for (let i = 0; i < pts.length; i++) if (at[i] > s0 + 1e-6 && at[i] < s1 - 1e-6) out.push(pts[i]);
  out.push(posAt(s1));
  return out;
}

/* Nearest arc position on a lane to a point. */
function nearestAlong(laneP, p) {
  let best = { s: 0, d: Infinity };
  for (let i = 0; i + 1 < laneP.pts.length; i++) {
    const a = laneP.pts[i], b = laneP.pts[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const q = { x: a.x + dx * f, y: a.y + dy * f };
    const d = dist(p, q);
    if (d < best.d) best = { s: laneP.at[i] + f * (laneP.at[i + 1] - laneP.at[i]), d };
  }
  return best;
}

const cumulative = (pts) => {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i], pts[i - 1]));
  return at;
};

/* Where two lines cross, given a point and a direction on each. */
function crossOf(p, pu, q, qu) {
  const den = pu.x * qu.y - pu.y * qu.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.x - p.x) * qu.y - (q.y - p.y) * qu.x) / den;
  return { x: p.x + pu.x * t, y: p.y + pu.y * t };
}
const unit = (a, b) => { const L = dist(a, b) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L }; };

/* ---- the course ------------------------------------------------------ */
/* THE WHOLE NETWORK AS A COURSE: one entry in `at` per node, plus one
   per road that touches no node (a lane with nothing on it), joins
   between legs, and lanes. `lane` is the lane width; `control` may
   override the map's per-end controls for every leg (a test's
   convenience). */
/* `conflicts: false` skips the conflict table -- the footprint scan
   between every pair of paths at every node, which is almost all of
   this function's cost (594 of 600 ms on the test map, 25 September).
   The EDITOR asks for it that way: what it needs from a graph is the
   authoring errors (a lane with nowhere to land), and those are decided
   before any path exists. A graph built without conflicts CANNOT BE
   DRIVEN -- nothing would yield to anything -- so it is marked
   `conflictsSkipped` and nothing that steps a world should accept one. */
/* The sharpest turn offered at a node, in degrees off straight ahead. */
export const HAIRPIN = 120;

export function graphOf(loaded, { lane = 3.6, control = null, conflicts: withConflicts = true, progression = true, turn: turnPolicy = "tangent" } = {}) {
  const roads = loaded.roads;
  /* AUTHORING ERRORS: lanes whose permitted movement has nowhere to land,
     named by lane and intersection (lanes.js). The graph is still built
     -- the offending movement is simply not offered, so no car is sent
     into a wall -- and it is the editor's job to refuse to save a map
     that has any. */
  const errors = [];
  const approaches = [];   // per approach: what it offers and what each lane may do, for the editor
  const roadOf = Object.fromEntries(roads.map((r) => [r.id, r]));
  /* The district a road runs through (its middle), for who is a local on
     it (sim/reading.js). */
  const districts = (loaded.zones ?? []).filter((z) => z.kind === "residential" || z.kind === "commercial" || z.kind === "industrial");
  const inside = (poly, p) => { let o = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) o = !o; } return o; };
  const zoneOf = (r) => { if (!districts.length) return null; const m = r.pts[Math.floor(r.pts.length / 2)]; return districts.find((z) => inside(z.polygon, m))?.id ?? null; };
  const lanesOf = (r) => Math.max(1, Math.round(r.lanes ?? 1));
  const lanes = {};
  for (const r of roads) {
    if (hasBays(r)) { Object.assign(lanes, lanesWithBays(r)); continue; }
    /* ONE-WAY: the road's lanes all run from its start to its end, and
       there is no other direction. Until 8 October the format, the loader
       and the renderer all carried `oneWay` and the graph built both
       directions on every road anyway: a one-way street the editor could
       draw was driven two-way, in a carriageway one direction wide -- a
       state the screen expressed and the sim silently did not honour. */
    for (let i = 0; i < lanesOf(r); i++) {
      if (r.oneWay) { lanes[`${r.id}:fwd#${i}`] = laneAlong(r, 1, lane, i, lanesOf(r)); continue; }
      lanes[`${r.id}:fwd#${i}`] = laneAlong(r, 1, lane, i);
      lanes[`${r.id}:rev#${i}`] = laneAlong(r, -1, lane, i);
    }
  }
  /* ACCELERATION LANES (map/accel.js): a lane of its own at a road's start,
     beside the curb lane, for the traffic joining from the road that feeds it. */
  for (const r of roads) {
    if (!hasAccel(r)) continue;
    const acc = accelAt(r, (id) => roadOf[id]?.speed);
    if (acc) lanes[`${r.id}:fwd#A0`] = { ...accelLane(r, acc, lane), along: alongFor(r, 1) };
  }
  /* Which node each road end belongs to, if any. */
  const endNode = {};
  loaded.nodes.forEach((n, k) => { for (const l of n.legs) endNode[`${l.road}|${l.end}`] = { k, leg: l }; });

  const at = [];
  const joins = {};
  const links = [];

  /* Whether a road has a node at both ends, and so a seam. THE SEAM IS
     THE LANE'S OWN MIDPOINT, not the road's: a lane is the centreline
     offset to one side, and on a bend the outside lane is longer than
     the centreline and the inside one shorter, so halves cut at the
     road's midpoint met a metre or two apart -- measured as 33 cars
     jumping at the seam of the test map's one bend. Each lane's two
     halves are cut from the same polyline at the same arc position,
     so the seam is exact whatever the road does. A road with an edge
     starts or ends the path at the edge instead. */
  const seamed = (r) => !!(endNode[`${r.id}|start`] && endNode[`${r.id}|end`]);

  for (const [k, n] of loaded.nodes.entries()) {
    /* THE BOX is as wide as the widest road meeting here, so the stop
       line on every leg sits clear of the crossing traffic's lanes. */
    /* Bays count: the box has to clear the widest approach AT THE LINE.
       A node with no bays gets exactly what it always did. */
    const baysHere = (l) => Object.keys(lanes).filter((id) => id.startsWith(`${l.road}:${l.end === "end" ? "fwd" : "rev"}#`) && /#[LR]\d+$/.test(id)).length;
    /* ...and an acceleration lane, open at the start it begins from. */
    const accelHere = (l) => (l.end === "start" && lanes[`${l.road}:fwd#A0`] ? 1 : 0);
    const widest = Math.max(1, ...n.legs.map((l) => (roadOf[l.road] ? lanesOf(roadOf[l.road]) + baysHere(l) + accelHere(l) : 1)));
    const boxHalf = lane * widest;
    const lineAt = boxHalf + LINE_SETBACK;      // the stop line beyond the box, as intersection.js has it
    const legs = {};
    for (const l of n.legs) {
      const r = roadOf[l.road];
      if (!r) continue;
      const seam = seamed(r);
      const base = l.id ?? `${r.id}|${l.end}`;
      /* A control override by leg id, or for every leg ("*"), else the
         map's own. */
      const ctl = control?.[base] ?? control?.["*"] ?? l.control ?? "none";
      const count = lanesOf(r);
      /* TURN BAYS AT THIS END, for the direction arriving here: left bays
         beside the centre line, right bays beside the curb (map/bays.js).
         `pos` is a lane's place across the approach at the line, centre
         line out -- the order a map's `turns` lists them in and the order
         a lane change moves through. Through lanes keep `lane`, their
         index on the link, so joins and every exit are untouched. */
      const inDir = l.end === "end" ? "fwd" : "rev";
      const leftBays = Object.keys(lanes).filter((id) => id.startsWith(`${r.id}:${inDir}#L`)).length;
      const rightBays = Object.keys(lanes).filter((id) => id.startsWith(`${r.id}:${inDir}#R`)).length;
      const across = leftBays + count + rightBays;
      const bayLeg = (key, pos, kind) => {
        const inLane = lanes[`${r.id}:${inDir}#${key}`];
        const inFrom = seam ? inLane.length / 2 : 0;
        const id = `${base}#${key}`;
        legs[id] = {
          id, base, lane: null, lanes: count, pos, across, bay: kind, inner: false, curb: false,
          road: r.id, end: l.end, bearing: l.bearing, control: ctl, arrow: !!r.leftArrow?.[l.end], sign: r.signAt?.[l.end] ?? null, zone: zoneOf(r),
          speed: (r.speed ?? 50) / 3.6, inLane, outLane: null, inFrom, outTo: 0,
          /* Along the PATH, whose s = 0 is `inFrom`. */
          opensAt: Math.max(0, inLane.opensAt - inFrom),
        };
      };
      for (let j = 0; j < leftBays; j++) bayLeg(`L${j}`, leftBays - 1 - j, "left");
      for (let j = 0; j < rightBays; j++) bayLeg(`R${j}`, leftBays + count + j, "right");
      /* ONE LEG PER LANE: `road|end#i`. Travelling TOWARD the node on
         this road is the lane whose direction ends at this end. */
      for (let i = 0; i < count; i++) {
        /* On a one-way road a leg is only inbound (at its end) or only outbound (at its start). */
        const inLane = lanes[`${r.id}:${l.end === "end" ? "fwd" : "rev"}#${i}`] ?? null;
        const outLane = lanes[`${r.id}:${l.end === "end" ? "rev" : "fwd"}#${i}`] ?? null;
        const id = `${base}#${i}`;
        legs[id] = {
          id, base, lane: i, lanes: count, pos: leftBays + i, across, bay: null, inner: i === 0, curb: i === count - 1,
          road: r.id, end: l.end, bearing: l.bearing, control: ctl, arrow: !!r.leftArrow?.[l.end], sign: r.signAt?.[l.end] ?? null, zone: zoneOf(r),
          /* THE POSTED SPEED OF THE ROAD THIS LEG IS ON, in m/s. The
             loader already derives it -- the kind's default, the road's
             override, lowered where a bend cannot be taken at it
             (map/load.js) -- and until now the sim threw it away and
             drove the whole map at one limit. It rides on the leg
             because the leg is what a car knows it is on. */
          speed: (r.speed ?? 50) / 3.6,
          inLane, outLane, oneWay: !!r.oneWay, ...(r.fork && l.end === "start" ? { fork: true } : {}),
          /* The road's shoulder patches, paved road outside its lanes either side (map/shoulder.js); none on most roads. */
          ...(r.shoulder ? { shoulder: r.shoulder } : {}),
          /* Arc positions on the two lanes: where the approach begins
             (the lane's midpoint, or the far edge) and where the exit
             ends (the lane's midpoint, or the road's end). */
          inFrom: seam && inLane ? inLane.length / 2 : 0,
          outTo: outLane ? (seam ? outLane.length / 2 : outLane.length) : 0,
        };
      }
      /* THE ACCELERATION LANE LEAVING THIS START (map/accel.js): outbound
         only, beside the curb lane, landed in only by the road that feeds
         it. `accelClose` and `accelEnd` are distances back from the path's
         end (its seam): where its taper begins, and where it lies on the
         curb lane -- nobody may be in it past there. */
      const accLane = l.end === "start" ? lanes[`${r.id}:fwd#A0`] : null;
      if (accLane) {
        const outTo = seam ? accLane.length / 2 : accLane.length;
        const id = `${base}#A0`;
        legs[id] = {
          id, base, lane: null, lanes: count, pos: leftBays + count, across: across + 1, bay: null, accel: true, accelFrom: r.accel.start.from, accelDrop: !!r.accel.start.drop,
          inner: false, curb: false, road: r.id, end: l.end, bearing: l.bearing, control: ctl, arrow: false, sign: null, zone: zoneOf(r),
          speed: (r.speed ?? 50) / 3.6, inLane: null, outLane: accLane, oneWay: !!r.oneWay, ...(r.shoulder ? { shoulder: r.shoulder } : {}), inFrom: 0, outTo,
          accelClose: Math.max(0, outTo - accLane.closesAt), accelEnd: Math.max(0, outTo - accLane.endsAt),
        };
      }
    }
    const ids = Object.keys(legs);

    /* WHAT EACH LANE MAY DO HERE, AND WHERE IT LANDS (lanes.js). The
       movements each approach has on offer, then each lane's permitted
       ones -- the map's `turns` for that road end where it gives them,
       the general rule where it does not -- then, for every exit, which
       destination lane each permitting lane goes into. A lane that has
       nowhere to land is an authoring error. */
    const bases = [...new Set(ids.map((id) => legs[id].base))];
    /* A through lane of each approach: what an exit is measured by. */
    const first = (b) => ids.find((id) => legs[id].base === b && !legs[id].bay);
    const recv = {};
    for (const a of bases) {
      const A0 = legs[first(a)];
      /* A one-way road leaving here brings nobody in: no approach. */
      if (!A0.inLane) continue;
      const exits = new Map();
      /* NO HAIRPINS (28 September). At a leg that meets another at 45
         degrees, "right" onto it is a 135 degree turn, and the arc the sim
         builds for it curls back across its own approach lane into the car
         queued behind -- measured at the signal check's five-way, the day
         contact became a crash that stays where it happened. Following
         cannot protect that car: along the path the two look well apart.
         So a turn sharper than HAIRPIN is not offered and drivers use the
         other exits. The maintainer is asked whether such turns are
         normally allowed; this is the default until he answers. */
      const turnOf = (b) => Math.abs(norm(legs[first(b)].bearing - (legs[first(a)].bearing + 180)));
      for (const b of bases) if (b !== a && legs[first(b)].outLane && turnOf(b) <= HAIRPIN) exits.set(b, intentOf({ legs }, first(a), first(b)));
      const offered = new Set(exits.values());
      /* A NO-LEFT-TURN SIGN (the maintainer's sign list, fifth) takes the
         left off what this approach is offered, before any lane is given
         its movements: the general rule then gives nobody a left, and a
         map's own `turns` that still list one are refused by name like any
         other movement the approach does not have. */
      if (roadOf[A0.road]?.noLeft?.[A0.end]) offered.delete("left");
      const given = roadOf[A0.road]?.turns?.[A0.end];
      const checked = checkTurns(given, A0.across, offered);
      if (checked.why) errors.push({ code: "bad-turns", node: n.id, lane: a, message: `at ${n.id}, the turns given for ${a} ${checked.why}; the general rule is used instead` });
      const baysOf = (side) => ids.filter((id) => legs[id].base === a && legs[id].bay === side).length;
      const turns = checked.turns ?? defaultTurns(A0.across, offered, { left: baysOf("left"), right: baysOf("right") });
      for (const id of ids) if (legs[id].base === a) legs[id].turns = turns[legs[id].pos];
      approaches.push({ node: n.id, road: A0.road, end: A0.end, offered: [...offered], turns: turns.map((t) => t.slice()), given: !!checked.turns });
      turns.forEach((t, i) => { if (!t.length) errors.push({ code: "lane-goes-nowhere", node: n.id, lane: `${a}#${i}`, message: `at ${n.id}, lane ${a}#${i} is permitted no movement at all` }); });
      for (const [b, move] of exits) {
        const B0 = legs[first(b)];
        const r = receive(turns, move, B0.lanes);
        /* A ROAD THAT JOINS BESIDE ANOTHER (map/format.js road `beside`; game/sideroads.js): its lanes carry on as the last lanes of the road they join, which has room for them all, and nobody merges. */
        const shift = move === "straight" && A0.end === "end" && roadOf[A0.road]?.beside ? Math.max(0, B0.lanes - A0.across) : 0;
        recv[`${a}>${b}`] = shift ? Object.fromEntries(Object.entries(r.map).map(([i, l]) => [i, l + shift])) : r.map;
        for (const i of r.excess) {
          const n0 = turns.filter((t) => t.includes(move)).length;
          errors.push({
            code: "unreceived-lane", node: n.id, lane: `${a}#${i}`, move, into: b,
            message: `at ${n.id}, lane ${a}#${i} may go ${move} into ${B0.road}, which has ${B0.lanes} lane${B0.lanes === 1 ? "" : "s"} to receive ${n0} ${move} lane${n0 === 1 ? "" : "s"}: give ${B0.road} more lanes, converge the lanes before the intersection, or change what lane ${i} may do`,
          });
        }
      }
    }

    /* THE STOP LINE CLEARS THE CROSSING TRAFFIC ON A SKEWED LEG TOO. The
       box's half-width is measured along a leg's own axis, and on a leg
       that meets the crossing road at an angle that is not far enough:
       at the five-way a car at rest at its line on the 45 degree
       diagonal sat inside the swept path of the eastbound curb lane,
       and was clipped twice in five minutes. A leg's setback is the
       box's, divided by the sine of the smallest angle to any leg that
       actually crosses it -- 1 at a right angle, 1.41 at 45 degrees,
       capped at 2 for a fork -- with the legs that run parallel to it
       (its own opposite) left out, since they do not cross its lane.

       AND THAT WAS STILL SHORT, BY THE OTHER ROAD'S WIDTH (28 September).
       It scaled this box by the angle but never asked how wide the OTHER
       road is: at a 45 degree leg between two two-lane roads the two
       surfaces overlap out to 17.4 m from the centre and the line sat at
       12.2, so a car waiting there stood in the other road's exit lane and
       northbound traffic ran into it -- found the day contact became a
       crash that stays where it happened (the check that looked had only
       ever read the last tick of four minutes). The line now stands where
       this approach's surface stops overlapping the other road's: the
       distance D along this leg at which D sin(theta) - wA cos(theta)
       reaches wB, i.e. D = (wB + wA cos(theta)) / sin(theta), wA and wB the
       two roads' half-widths. At a right angle that is wB, so a square
       crossroads does not move.

       ONLY THE LINE MOVES. The leg's box -- where its exit begins, and so
       the shape of every turn arc into it -- stays the angle-scaled one it
       was: the first version moved both, the player's committed right
       turn came off its arc by 0.77 m against a 0.45 m bound, and nothing
       about the turns was wrong. The waiting position was. */
    const halfOf = (leg) => lane * (roadOf[leg.road] ? lanesOf(roadOf[leg.road]) + baysHere(leg) + accelHere(leg) : 1);
    for (const id of ids) {
      const A = legs[id];
      let sinMin = 1, need = 0;
      for (const other of ids) {
        const B = legs[other];
        if (B.base === A.base) continue;
        const theta = Math.abs(norm(B.bearing - A.bearing));
        if (theta < 15 || theta > 165) continue;           // parallel or oncoming: does not cross this lane
        const t = (theta * Math.PI) / 180;
        sinMin = Math.min(sinMin, Math.sin(t));
        need = Math.max(need, (halfOf(B) + halfOf(A) * Math.cos(t)) / Math.sin(t));
      }
      const f = 1 / Math.max(sinMin, 0.5);
      A.boxHalf = boxHalf * f;
      A.lineAt = Math.max(boxHalf * f, need) + LINE_SETBACK;
      /* A CROSSWALK on this road end: the line stands its width further
         back, so a car waiting at it is clear of the people crossing. */
      if (roadOf[A.road]?.crosswalk?.[A.end]) { A.lineAt += CROSSWALK_W; A.crosswalk = true; }
    }
    const place = { lane, boxHalf, lineAt, control: Object.fromEntries(ids.map((id) => [id, legs[id].control])), at: n.at, reach: 0, turnPolicy, ...(loaded.climbs ? { climbs: true } : {}) };   // `climbs`: OPT-IN, a map whose junctions lie on grades (map/load.js): the paths through them follow the road's height
    /* A SIGNAL IS A CONTROL THAT CHANGES WITH TIME (signal.js). The
       phases are derived from these legs' own bearings, so a node that
       gains a leg gets the phase it needs and nobody writes a timing
       plan down. Null where no leg is signalised, which is every node
       the sim had before. */
    const signal = signalFor(legs, ids, boxHalf);
    const paths = {};
    for (const from of ids) {
      const A = legs[from];
      for (const to of ids) {
        const B = legs[to];
        if (B.base === A.base || !A.inLane || !B.outLane) continue;
        const kind = intentOf({ legs }, from, to);
        /* The one lane this lane lands in for this movement, from the
           permissions and pairing above -- or none, which is a lane that
           may not make this movement, or one with nowhere to land. */
        if (B.accel) {
          /* The feeding road lands in the acceleration lane, and only there. */
          /* A DROP (`accel.start.drop`, DECISIONS 10.145): the feeding road's through lanes land in the road's own lanes as at any seam, and its CURB lane, the one the road no longer has, lands here and runs out: the same lane that ends, for a car already on the carriageway. */
          if (B.accelDrop) { if (A.road !== B.accelFrom || !A.curb) continue; }
          else if (A.road !== B.accelFrom || recv[`${A.base}>${B.base}`]?.[A.pos] == null) continue;
        } else {
          if (B.bay || recv[`${A.base}>${B.base}`]?.[A.pos] !== B.lane) continue;
          if (ids.some((id) => legs[id].base === B.base && legs[id].accel && !legs[id].accelDrop && legs[id].accelFrom === A.road)) continue;
        }
        paths[`${from}/${to}`] = pathBetween(place, A, B, { from, to, intent: kind });
      }
    }
    place.reach = Math.max(0, ...Object.values(paths).map((p) => p.stopAt));
    const conflicts = {};
    const keys = Object.keys(paths);
    if (withConflicts) for (const ka of keys) {
      for (const kb of keys) {
        if (ka === kb || paths[ka].from === paths[kb].from) continue;
        const hit = conflictsBetween(paths[ka], paths[kb], weaveRoom(lane));
        if (hit) conflicts[`${ka}|${kb}`] = hit;
      }
    }
    const byFrom = {};
    for (const key of keys) (byFrom[paths[key].from] ??= []).push(key);
    /* The leg at a place across an approach, for anything that moves a car
       sideways: `legAt(base, pos)`. Position, not the id's number -- a bay
       sits between lanes without renumbering them. */
    const byPos = {};
    for (const id of ids) byPos[`${legs[id].base}@${legs[id].pos}`] = id;
    at.push({ at: { x: 0, y: 0 }, node: n.id, layout: { place, paths, conflicts, legs, signal, routesFrom: (leg) => byFrom[leg] ?? [], legAt: (base, pos) => byPos[`${base}@${pos}`] ?? null } });
  }

  /* Joins: a road between two nodes joins their two legs, lane by
     lane -- the lane a car leaves one node in is the lane it arrives
     at the next in. */
  for (const r of roads) {
    const a = endNode[`${r.id}|start`], b = endNode[`${r.id}|end`];
    if (a && b) {
      const id = links.length;
      const aBase = a.leg.id ?? `${r.id}|start`, bBase = b.leg.id ?? `${r.id}|end`;
      links.push({ id, road: r.id, a: a.k, aSide: aBase, b: b.k, bSide: bBase });
      /* TWO INTERSECTIONS TOO CLOSE TO BOTH BE INTERSECTIONS. The road
         between them has to hold both stop lines -- each leg's own
         `lineAt`, the box and the setback, skew included -- and one car
         waiting between them. Shorter and the two boxes run into each
         other, which no path through either is built for. An authoring
         error, named by both nodes, like a lane with nowhere to land. */
      const lineOf = (k, base) => Math.max(0, ...Object.values(at[k].layout.legs).filter((l) => l.base === base).map((l) => l.lineAt ?? 0));
      const need = lineOf(a.k, aBase) + lineOf(b.k, bBase) + CAR.length;
      if (r.length < need) {
        const na = at[a.k].node, nb = at[b.k].node;
        errors.push({ code: "junctions-too-close", node: na, other: nb, road: r.id, message: `${na} and ${nb} are ${r.length.toFixed(0)} m apart on ${r.id}; two intersections need ${need.toFixed(0)} m between them here (both stop lines and a car) -- move one, or make them one intersection` });
      }
      for (let i = 0; i < lanesOf(r); i++) {
        joins[`${a.k}|${aBase}#${i}`] = { k: b.k, side: `${bBase}#${i}`, link: id };
        joins[`${b.k}|${bBase}#${i}`] = { k: a.k, side: `${aBase}#${i}`, link: id };
      }
    }
  }

  /* ROADS WITH NO NODE AT EITHER END are lanes with nothing on them:
     one path per lane each way, the whole lane, no line and no
     conflicts. Cars spawn at the start and are gone at the end. */
  for (const r of roads) {
    if (endNode[`${r.id}|start`] || endNode[`${r.id}|end`]) continue;
    for (const dir of r.oneWay ? ["fwd"] : ["fwd", "rev"]) {
      for (let i = 0; i < lanesOf(r); i++) {
        const L = lanes[`${r.id}:${dir}#${i}`];
        const id = `${r.id}:${dir}#${i}`;
        const legs = { [id]: { id, base: `${r.id}:${dir}`, lane: i, lanes: lanesOf(r), pos: i, across: lanesOf(r), bay: null, inner: i === 0, curb: i === lanesOf(r) - 1, road: r.id, end: dir === "fwd" ? "end" : "start", bearing: bearingOf(L.pts[L.pts.length - 2], L.pts[L.pts.length - 1]) + 180, control: "none", speed: (r.speed ?? 50) / 3.6, inLane: L, outLane: L, inFrom: 0, outTo: L.length } };
        const path = { from: id, to: id, intent: "straight", pts: L.pts, at: L.at, length: L.length, stopAt: L.length, clearAt: L.length, laneIn: { id: L.id, at0: 0 }, laneOut: { id: L.id, at0: 0 } };
        at.push({ at: { x: 0, y: 0 }, node: id, through: true, layout: { place: { lane, boxHalf: lane, lineAt: lane + LINE_SETBACK, control: { [id]: "none" }, at: L.pts[L.pts.length - 1], reach: L.length }, paths: { [`${id}/${id}`]: path }, conflicts: {}, legs, routesFrom: (leg) => [`${leg}/${leg}`], legAt: () => null } });
      }
    }
  }

  /* GREEN WAVES (progression.js): the signals along a road timed for a
     car at the posted speed. `progression: false` keeps every light on
     the shared cycle it had before, for comparing against. */
  const waves = progression ? coordinate(at, links, roadOf, lanes) : null;
  return { graph: true, n: at.length, at, joins, links, lanes, roads, map: loaded, errors, approaches, ...(waves?.systems?.length ? { waves } : {}), ...(withConflicts ? {} : { conflictsSkipped: true }) };
}

/* The lane-leg a car should start on for a road end: the curb lane,
   which is where a driver keeps to. */
export function curbLegOf(course, roadId, end, { through = false } = {}) {
  /* A through spot (a road with no node at either end) is only a start
     when asked for one: on a road that meets a node, the approach INTO
     it is the start, and a through spot never exists there anyway. */
  for (const [k, spot] of course.at.entries()) {
    for (const leg of Object.values(spot.layout.legs)) {
      if (leg.road === roadId && leg.end === end && leg.curb && !leg.bay && !!spot.through === through) return { k, leg: leg.id };
    }
  }
  return null;
}

/* A PASSENGER CAR AT FULL LOCK: the old engine's TURN_R_MIN, the radius
   nothing tighter than which a car can follow. Read only by the turn
   policies below that are not the default (SIMULATOR IN FLIGHT 22). */
export const TURN_LOCK = 5.5;
/* A STRAIGHT PATH OVER A BROW (Endless's climbs, 23 December: a junction may lie on a crest). The path crosses the box in one straight piece, up to 100 m long beside a ramp, so on a crest it cut under the road and a car
   on it sank up to 0.2 m into the pavement. Here are points along that same straight piece, every STEP_Z m, at the height of the lanes it joins; none where the road between is one even grade. Only on a map that asks (`climbs`). */
const STEP_Z = 8, FLAT_Z = 0.005;   // m [instrument]
function overTheBrow(inL, s0, outL, s1, a, b) {
  const L = dist(a, b), n = Math.floor(L / STEP_Z), before = inL.length - s0, all = before + s1, out = [];
  if (n < 2 || !(all > 0)) return out;
  let off = 0;
  for (let i = 1; i < n; i++) {
    const f = i / n, d = f * all, z = (d < before ? cut(inL, s0 + d, inL.length) : cut(outL, d - before, outL.length))[0].z ?? 0;
    off = Math.max(off, Math.abs(z - ((a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * f)));
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z });
  }
  return off > FLAT_Z ? out : [];
}
/* ---- a path between two legs of one node ---------------------------- */
/* Approach along the inbound lane to the stop line, an arc where a
   driver turns the wheel, out along the outbound lane to the seam. The
   arc is tangent to both lanes: its radius follows from the corner
   where the two lane lines cross and the angle turned, so a wider road
   turns wider on its own and a skew turns as its angle demands. */
function pathBetween(place, A, B, meta) {
  const inL = A.inLane, outL = B.outLane;
  const stopS = inL.length - (A.lineAt ?? place.lineAt);       // the stop line, along the inbound lane
  /* WHERE THE WHEEL TURNS IS NOT WHERE THE CAR WAITS. A leg crossed at a
     shallow angle has its stop line set back (up to twice the box, see
     the skew setback above) so that a WAITING car is clear of the lanes
     that cross it -- but a driver released from a line that far back
     does not start turning there, they drive forward and turn where the
     corner is. Starting the arc at the set-back line made the arc's
     radius the setback: at the test map's crossroads a left from the
     north began 23.7 m out, swept a 25 m arc, and ran its last metres
     through the spot where westbound traffic waits at its red --
     measured as sixteen overlapping car-ticks in two minutes at 300
     cars. So the arc starts where an ordinary line would be (the
     node's own `lineAt`), after a straight run from the real one. At a
     square crossroads the two are the same point and nothing moves. */
  const turnS = Math.max(stopS, inL.length - place.lineAt);
  const toLine = cut(inL, A.inFrom, stopS);
  const approach = turnS > stopS + 0.01 ? [...toLine, ...cut(inL, stopS, turnS).slice(1)] : toLine;
  const stop = approach[approach.length - 1];
  const inDir = unit(approach[approach.length - 2] ?? inL.pts[inL.pts.length - 2], stop);
  const leaveS = Math.min(outL.length, B.boxHalf ?? place.boxHalf);   // the box edge, along the outbound lane
  const exit0 = cut(outL, leaveS, Math.min(outL.length, leaveS + 20));
  const outDir = unit(exit0[0], exit0[exit0.length - 1]);
  const turn = norm((Math.atan2(outDir.y, outDir.x) - Math.atan2(inDir.y, inDir.x)) * 180 / Math.PI);

  let pts, iStop, iClear, exitFrom, laneAt0 = null;
  if (Math.abs(turn) < ARC_FROM) {
    /* Straight on: line to box edge to the way out. */
    pts = [...approach, ...(place.climbs ? overTheBrow(inL, Math.min(inL.length, turnS), outL, leaveS, stop, exit0[0]) : []), exit0[0]];
    iStop = toLine.length - 1;
    iClear = pts.length - 1;
    exitFrom = leaveS;
  } else {
    const corner = crossOf(stop, inDir, exit0[0], outDir);
    const d = corner ? dist(corner, stop) : place.lineAt;
    /* Tangent to both lines: the arc meets the outbound line as far
       from the corner as it left the inbound one. At a right angle that
       is the corner distance itself, which is what the compass version
       used; at a skew it is not.

       NOT FLOORED AT A CAR'S LOCK, DELIBERATELY. The corner at a
       one-lane crossroads is 3.85 m from the stop point, tighter than
       the 5.5 m a car can steer; flooring the radius swung the arc wide
       of the corner and finished 1.65 m into the next lane -- measured
       here as twelve waiting cars clipped by right-turners in two
       minutes, and it is exactly the old engine's horn of DECISIONS.md
       5.15.12. The compass path does not floor, and the question of
       what a driver actually does at that corner is the maintainer's
       and still open. */
    const tangentR = d / Math.tan((Math.abs(turn) * Math.PI) / 360);
    /* A CORNER TIGHTER THAN A CAR CAN STEER (SIMULATOR IN FLIGHT 22,
       DECISIONS 5.15.12, the maintainer's ruling still open). No arc is
       tangent to both lanes, starts at the stop point and is at least
       TURN_LOCK at once; the policy says which gives, and the default is
       today's path exactly:
         tangent  the radius the corner gives, under lock if need be
         wide     TURN_LOCK from the stop point, finishing off the exit
                  lane, the run out bringing it back (the old engine's)
         early    TURN_LOCK and tangent to both, begun before the line --
                  the line then lies on the arc. NOT READY (22 October,
                  tools/measure/turn-policy.mjs): at test map 1's node 2 it
                  lands a right on its exit lane 7.4 m further along, past
                  where another right joins the same lane, and the conflict
                  table loses the pair -- three crashes in ten minutes.
                  Choosing it means fixing how two paths into one lane are
                  matched first. And no lock-radius arc serves a 169 deg
                  corner (tangent length 57 m): that is map design. */
    const policy = place.turnPolicy ?? "tangent";
    const radius = policy === "tangent" || !(tangentR < TURN_LOCK) || !corner ? tangentR : TURN_LOCK;
    let early = 0;
    if (policy === "early" && radius > tangentR) {
      const T = radius * Math.tan((Math.abs(turn) * Math.PI) / 360);
      early = Math.min(T - d, Math.max(0, turnS - A.inFrom - 1));
    }
    /* No corner is a turn whose two lane lines never cross: the same
       fallback `d` above and `turnPoints` below already take, which this
       line alone did not -- it threw, on two junctions 10 m apart. */
    const c0 = corner ?? exit0[0];
    const far = { x: c0.x + outDir.x * 30, y: c0.y + outDir.y * 30 };
    let lead = approach, from = stop;
    if (early > 0) {
      /* Begun before the line: the approach stops where the arc begins. */
      lead = cut(inL, A.inFrom, turnS - early);
      from = lead[lead.length - 1];
    }
    const arc = turnPoints(from, corner ?? exit0[0], far, radius).map((p) => ({ ...p, z: stop.z ?? 0 }));
    arc.pop();
    pts = [...lead.slice(0, -1), ...arc];
    iStop = early > 0 ? -1 : toLine.length - 1;
    iClear = pts.length - 1;
    /* The way out begins where the arc lands on the outbound lane --
       WHEREVER that is. It used to be floored at the box edge, and where
       an angled road makes the arc land short of it (A-north into C-A on
       the test map: ten metres short) the path jumped from the arc's end
       to the next lane point while `at0` said the box edge -- so every
       position on the way out read ten metres AHEAD of the car, and the
       car behind, reading the same car from the next node a tick later,
       saw it leap ten metres back towards it. 29 paths on the test map,
       found by the seam-following check. `clearAt` is the arc's end
       either way; only the lane mapping moves. */
    exitFrom = nearestAlong(outL, pts[pts.length - 1]).s;
    /* ON A GRADE (Endless's climbs, 23 December: the ramps leave and join on a slope), the arc climbs or falls evenly from the stop point to the lane it lands on; it was flat at the stop point's height, and a car
       on it stepped up or down where it landed. Only on a map that asks (`climbs`). */
    if (place.climbs) {
      const zEnd = cut(outL, exitFrom, Math.min(outL.length, exitFrom + 1))[0]?.z ?? 0, z0 = stop.z ?? 0, n0 = pts.length - arc.length;
      if (Math.abs(zEnd - z0) > 1e-6) for (let i = 0; i < arc.length; i++) pts[n0 + i].z = z0 + ((zEnd - z0) * i) / Math.max(1, arc.length - 1);
    }
    /* ...AND WHERE IT LANDS BEFORE THE LANE EVEN BEGINS -- a slip road
       coming in from behind the node, whose arc ends 6.4 m short of the
       acceleration lane's first point -- that shortfall is part of the
       way out: the lane's arc there is NEGATIVE, or every position on
       the exit read 6.4 m against its own lane (21 October: a car behind
       a merging one read it as behind, and drove into it). */
    if (exitFrom <= 1e-9) {
      const e = pts[pts.length - 1], p0 = outL.pts[0], d0 = unit(p0, outL.pts[1]);
      const back = (p0.x - e.x) * d0.x + (p0.y - e.y) * d0.y;
      if (back > 0.01) laneAt0 = -back;
    }
  }
  const away = cut(outL, exitFrom, B.outTo);
  pts.push(...away.slice(1));
  const at = cumulative(pts);
  let stopAtS = iStop >= 0 ? at[iStop] : null;
  if (stopAtS == null) {
    /* The line lies on the arc: the first place the path is level with it along the inbound lane. */
    const line = toLine[toLine.length - 1];
    const dir = unit(toLine[toLine.length - 2] ?? inL.pts[inL.pts.length - 2], line);
    const past = (p) => (p.x - line.x) * dir.x + (p.y - line.y) * dir.y;
    stopAtS = at[0];
    for (let i = 1; i < pts.length; i++) {
      const a0 = past(pts[i - 1]), a1 = past(pts[i]);
      if (a0 < 0 && a1 >= 0) { stopAtS = at[i - 1] + ((at[i] - at[i - 1]) * -a0) / (a1 - a0); break; }
    }
  }
  return {
    ...meta, pts, at, length: at[at.length - 1], stopAt: stopAtS, clearAt: at[iClear],
    /* Where this path is on its two lanes: s=0 is `inFrom` along the
       inbound lane; the exit portion starts at `exitFrom` along the
       outbound one. */
    laneIn: { id: inL.id, at0: A.inFrom },
    laneOut: { id: outL.id, at0: laneAt0 ?? exitFrom },
  };
}

/* ---- what course.js and crossing.js ask of a course ------------------ */
/* WHERE A CAR IS ON ITS TWO LANES, as arc positions, so following
   across a seam compares metres along the same piece of road -- exact
   on a curve, where a projection onto one direction is not. In the box
   a car is held at the end of its approach and the start of its exit. */
export function laneSpanOnGraph(course, k, route, s) {
  const p = course.at[k].layout.paths[route], at = lanePlacesOf(p, s);
  return [
    { lane: p.laneIn.id, along: at.inAlong, on: at.inOn },
    { lane: p.laneOut.id, along: at.outAlong, on: at.outOn },
  ];
}

/* WHERE A CAR IS ON ITS TWO LANES, AND WHETHER IT IS ON EACH -- THE ONE
   DEFINITION (IN FLIGHT 39). It was `min(s, stopAt)` and
   `max(0, s - clearAt)`, meant to hold a car IN ITS BOX at the end of its
   approach and the start of its exit -- but applied at every s, so a car
   still on its approach stood at the start of its exit lane and a car already
   on its exit stood at the end of its approach lane: on a lane it was not on,
   at that lane's nearest end. Following across a seam matched lanes, and a
   quarter of the city's following decisions read the car ahead two or more
   times nearer than it was. Two readers had already found it and fixed it
   downstream (placement.js placeOf; buses.js laneAt, 30 September) and the
   source was never corrected (DECISIONS 10.23 item 17). Now: ON the approach
   lane while short of the box's far side, ON the exit lane once past the stop
   line -- both through the box -- at UNCLAMPED positions, so distance runs
   along the path and a car in the box shows just beyond its approach lane's
   end, where it is. Read by laneSpanOnGraph, the lane index and takePlain
   (crossing.js) alike: one definition, never restated. */
export function lanePlacesOf(p, s) {
  return {
    inOn: s <= p.clearAt, inAlong: p.laneIn.at0 + s,
    outOn: s >= p.stopAt, outAlong: p.laneOut.at0 + (s - p.clearAt),
  };
}

/* THE POSTED SPEED A CAR IS DRIVING TO, in m/s: the speed of the road
   it came in on. A route is `from/to` and the car spends its approach
   on `from`'s road, so that is the limit it has been driving to and
   the one it is judged against. It changes at the NODE rather than
   mid-box, which is where a driver reads the next road's sign anyway.

   `null` where the course cannot say -- a grid course has no map under
   it -- and the caller keeps the world's single limit, which is what
   every compass course has always run on. */
export function postedAt(course, k, route) {
  const layout = course.at?.[k]?.layout;
  const from = layout?.paths?.[route]?.from;
  const s = from == null ? null : layout.legs?.[from]?.speed;
  return typeof s === "number" && s > 0 ? s : null;
}

/* The posted speed of the road a route LEAVES by. A path runs on past the
   box along its exit road to the seam, which on a long road is most of a
   kilometre: the car is on the new road from the box's far edge, and its
   limit with it (crossing.js). */
/* THE ROUTE INTO AN EXIT LANE, for a lane change on the exit stretch: every
   path that leaves by a leg shares that leg's whole final stretch, so any of
   them carries the car there; the one making the same movement is preferred,
   then a straight one. Per layout, cached. */
const intoCache = new WeakMap();
export function exitRouteInto(layout, toLeg, intent = "straight", fromBase = null, strict = false) {
  let m = intoCache.get(layout);
  if (!m) {
    m = new Map();
    for (const [r, p] of Object.entries(layout.paths)) { let xs = m.get(p.to); if (!xs) m.set(p.to, (xs = [])); xs.push(r); }
    intoCache.set(layout, m);
  }
  const xs = m.get(toLeg) ?? [];
  /* From the same road the car came in on, where there is one: the route's
     `from` is still read past the box (which road a car arrived by), and a
     car must not be re-filed under a road it never drove. */
  const same = fromBase == null ? xs : xs.filter((r) => layout.legs[layout.paths[r].from]?.base === fromBase);
  const pick = (ys) => ys.find((r) => layout.paths[r].intent === intent) ?? ys.find((r) => layout.paths[r].intent === "straight") ?? ys[0] ?? null;
  /* STRICT, for the traffic: the same road and the same movement, or none.
     A route past the box also says how the car got there -- the exam reads
     the turn a candidate took from it -- so a right-turner moved to a lane
     no right lands in must not become a car that went straight
     (20 October). The player's drift keeps the fallback: where they are
     matters to everybody else more than how they arrived. */
  if (strict) return same.find((r) => layout.paths[r].intent === intent) ?? null;
  return pick(same) ?? pick(xs);
}

/* THE LIMIT IN FORCE where a car is NOW: the road it came in on, until it is
   past the box's far edge, and the road it has turned onto from there --
   exactly where the traffic changes its wanted speed (crossing.js). Before
   this, the fare meter, the voice's speed events and the HUD's limit sign
   read the approach road's limit for the whole exit stretch, often most of
   a kilometre: turning from a 40 street onto a 60 road and driving 57, the
   meter called it speeding and the sign said 40 (20 October). One function,
   so the player is judged and told by the same number the traffic drives to. */
/* WHERE A CAR PAST THE BOX IS, along its exit road's centreline
   (`alongFor`): comparable between the road's lanes, where distance
   remaining is not. Null on the approach or the box. */
export const interp = (xs, ys, x) => {
  let lo = 0, hi = xs.length - 1;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  const f = (x - xs[lo]) / ((xs[hi] - xs[lo]) || 1);
  return ys[lo] + f * (ys[hi] - ys[lo]);
};
export function exitAlong(course, k, route, s) {
  const layout = course.at?.[k]?.layout, p = layout?.paths?.[route];
  if (!p || s <= p.clearAt) return null;
  const lane = layout.legs[p.to]?.outLane;
  if (!lane?.along) return null;
  return interp(lane.at, lane.along, p.laneOut.at0 + (s - p.clearAt));
}
/* ...and on an approach, before the line: the second half of the same road's lane. */
export function approachAlong(course, k, route, s) {
  const layout = course.at?.[k]?.layout, p = layout?.paths?.[route];
  if (!p || s > p.stopAt) return null;
  const lane = layout.legs[p.from]?.inLane;
  if (!lane?.along) return null;
  return interp(lane.at, lane.along, p.laneIn.at0 + s);
}
/* And back, on an approach: the s on `route`'s approach at a centreline distance (the inverse of approachAlong, as exitSAt is of exitAlong). */
export function approachSAt(course, k, route, along) {
  const layout = course.at?.[k]?.layout, p = layout?.paths?.[route];
  const lane = p && layout.legs[p.from]?.inLane;
  if (!lane?.along) return null;
  return interp(lane.along, lane.at, along) - p.laneIn.at0;
}
/* And back: the s on `route`'s exit stretch at a centreline distance. */
export function exitSAt(course, k, route, along) {
  const layout = course.at?.[k]?.layout, p = layout?.paths?.[route];
  const lane = p && layout.legs[p.to]?.outLane;
  if (!lane?.along) return null;
  return p.clearAt + interp(lane.along, lane.at, along) - p.laneOut.at0;
}

export function limitAt(course, me) {
  const p = course.at?.[me.k ?? 0]?.layout?.paths?.[me.route];
  if (p && me.s > p.clearAt) { const out = postedOutAt(course, me.k ?? 0, me.route); if (out != null) return out; }
  return postedAt(course, me.k ?? 0, me.route);
}

/* The KIND of the road a route is on ("from") or leaves by ("to"): what a
   driver reads from the road itself -- a highway is driven differently from
   a street at the same limit (traffic.js wantedOnHighway). */
const roadKinds = new WeakMap();
export function kindAt(course, k, route, which = "from") {
  const layout = course.at?.[k]?.layout, p = layout?.paths?.[route];
  const id = p && layout.legs?.[p[which]]?.road;
  if (id == null) return null;
  let m = roadKinds.get(course);
  if (!m) roadKinds.set(course, (m = new Map((course.roads ?? []).map((r) => [r.id, r.kind]))));
  return m.get(id) ?? null;
}
export function postedOutAt(course, k, route) {
  const layout = course.at?.[k]?.layout;
  const to = layout?.paths?.[route]?.to;
  const s = to == null ? null : layout.legs?.[to]?.speed;
  return typeof s === "number" && s > 0 ? s : null;
}

/* Every leg of every node with nothing beyond it: where traffic enters,
   weighted so a through road carries more than the street that stops
   for it (crossing.js). A lane with no node spawns at its start. */
export function edgesOfGraph(course, busier = 2) {
  const out = [];
  course.at.forEach((spot, k) => {
    for (const id of Object.keys(spot.layout.legs)) {
      if (course.joins[`${k}|${id}`]) continue;
      if (spot.layout.legs[id].bay) continue;   // nobody appears in a turn bay
      if (!spot.layout.legs[id].inLane) continue;   // nor comes in down a one-way road leaving the map
      out.push({ k, side: id, weight: spot.layout.legs[id].control === "stop" ? 1 : busier });
    }
  });
  return out;
}

/* A random route out of a leg, drawn from a number: the graph's
   version of "pick an intent". */
export function routeFromGraph(course, k, leg, x) {
  const routes = course.at[k].layout.routesFrom(leg);
  return routes[Math.floor(x * routes.length) % routes.length];
}

/* Roads for a renderer: the loaded map's, as they are. */
export const roadsOfGraph = (course) => course.roads;

/* THE JUNCTIONS, FOR WHATEVER DRAWS THEM: per node, the surface where
   the legs meet (a polygon through each leg's road edges at the box
   edge), each controlled leg's STOP LINE across its inbound lane where
   the sim actually holds a car (the path's stop point), and the sign
   beside it. Derived from the same geometry the cars use, so what is
   drawn is where the line is -- the screen said "stop at the line" and
   drew none, which is the lie CLAUDE.md item 6 names. */
export function junctionsOf(course) {
  const out = [];
  const roadOf = Object.fromEntries(course.roads.map((r) => [r.id, r]));
  for (const [k, spot] of course.at.entries()) {
    if (spot.through) continue;
    const { legs, paths, place } = spot.layout;
    const centre = place.at;
    const corners = [];
    const lines = [], signs = [], arrows = [], crossings = [];
    const seenBase = new Set();
    for (const leg of Object.values(legs)) {
      const r = roadOf[leg.road];
      if (!r) continue;
      if (!seenBase.has(leg.base)) {
        seenBase.add(leg.base);
        /* The road's edges at the box edge: the ribbon sample nearest
           boxHalf from this end. */
        const n = r.pts.length;
        const idx = (() => {
          const half = leg.boxHalf ?? place.boxHalf;
          if (leg.end === "end") { let i = n - 1; while (i > 0 && r.length - r.at[i] < half) i--; return i; }
          let i = 0; while (i < n - 1 && r.at[i] < half) i++; return i;
        })();
        corners.push(r.left[idx], r.right[idx]);
      }
      /* The stop line: across this lane at the stop point of any path
         out of it (they share the approach). */
      const route = Object.keys(paths).find((k) => paths[k].from === leg.id);
      if (!route) continue;
      const p = paths[route];
      const pose = poseAt(p, p.stopAt);
      const h = (pose.rot * Math.PI) / 180, nx = -Math.sin(h), ny = Math.cos(h);   // right of travel
      const z = poseOnGraph(course, course.at.indexOf(spot), route, p.stopAt).z ?? 0;
      const lane = place.lane;
      /* EVERY CONTROL THAT HOLDS A CAR HAS A LINE AND SOMETHING TO
         READ. A signal's head carries its own `base` rather than a
         colour, because the colour is a function of the clock and the
         renderer is the only thing that knows what time it is
         (signal.js `lightAt`). */
      /* LANE ARROWS, where the map restricts a lane (`turns`): painted on
         the approach a few metres before the line, the way a real road
         marks a turn-only lane. A restriction the driver cannot see is
         a car turned where they meant to go straight, with nothing to
         say why -- a state the screen cannot express (CLAUDE.md). Lanes
         on the general rule are not painted, as they are not on a real
         road. */
      if ((roadOf[leg.road]?.turns?.[leg.end] || leg.bay) && leg.turns) {
        const ap = poseAt(p, Math.max(0, p.stopAt - 7));
        arrows.push({ at: { x: ap.x, y: ap.y, z }, heading: ap.rot, moves: leg.turns.slice() });
      }
      /* The NO-LEFT-TURN sign: on the curb side, eight metres before the
         line, so it reads before the stop or yield sign at the line. */
      if (r.noLeft?.[leg.end] && leg.pos === leg.across - 1) {
        const np = poseAt(p, Math.max(0, p.stopAt - 8));
        const nh = (np.rot * Math.PI) / 180;
        signs.push({ kind: "no-left-turn", base: leg.base, at: { x: np.x - Math.sin(nh) * (lane / 2 + 0.6), y: np.y + Math.cos(nh) * (lane / 2 + 0.6), z }, heading: np.rot });
      }
      const lit = isSignal(leg.control);
      if (leg.control === "stop" || leg.control === "yield" || lit) {
        /* A signal's line carries its approach and whether the lane follows the
           arrow (a left bay, or a lane that may only turn left), so the
           renderer can paint it in the light THIS lane obeys -- the same
           `movementLight` the drivers do. */
        const followsArrow = leg.bay === "left" || (Array.isArray(leg.turns) && leg.turns.length === 1 && leg.turns[0] === "left");
        lines.push({ kind: lit ? "signal" : leg.control, a: { x: pose.x - nx * lane / 2, y: pose.y - ny * lane / 2, z }, b: { x: pose.x + nx * lane / 2, y: pose.y + ny * lane / 2, z }, ...(lit ? { base: leg.base, intent: followsArrow ? "left" : "straight" } : {}) });
        /* One per road end, at the curb lane's right-hand edge, level with the line, facing the approaching driver. */
        /* A sign stands where the map puts it: `back` metres before the line
           along the approach (map/load.js `signAt`), level with it by default. */
        const back = lit ? 0 : (r.signAt?.[leg.end]?.back ?? 0);
        const sp = back ? poseAt(p, Math.max(0, p.stopAt - back)) : pose;
        const sh = (sp.rot * Math.PI) / 180, sx = -Math.sin(sh), sy = Math.cos(sh);
        /* THE ALL-WAY PLATE under a stop sign where every approach stops
           (the maintainer's sign list, third). Derived, never placed: it
           can only say what the controls already say, and a plate
           authored separately could disagree with them. */
        const allWay = leg.control === "stop" && Object.values(spot.layout.legs).every((q) => q.control === "stop");
        if (leg.pos === leg.across - 1) signs.push({ kind: lit ? "signal" : leg.control, base: leg.base, at: { x: sp.x + sx * (lane / 2 + 0.6), y: sp.y + sy * (lane / 2 + 0.6), z }, heading: sp.rot, ...(allWay ? { allWay } : {}) });
      }
    }
    /* CROSSWALKS: continental bars across each road end that has one,
       from the box edge out by its width -- drawn from the node's road
       ends, so a one-way street leaving here (no inbound leg) gets its
       crossing too. `crossings` is the same band as data, for the people
       who walk it. */
    for (const nl of (course.map?.nodes ?? []).find((q) => q.id === spot.node)?.legs ?? []) {
      const r = roadOf[nl.road];
      if (!r?.crosswalk?.[nl.end] || r.pts.length < 2) continue;
      const box = Math.max(...Object.values(legs).filter((l) => l.road === r.id).map((l) => l.boxHalf ?? place.boxHalf), place.boxHalf);
      const along = (d) => {   // a point d metres from this end along the road, and the road's direction there
        const s = nl.end === "end" ? r.length - d : d;
        let k = 0; while (k < r.pts.length - 2 && r.at[k + 1] < s) k++;
        const a = r.pts[k], b = r.pts[k + 1], f = Math.max(0, Math.min(1, (s - r.at[k]) / Math.max(1e-6, r.at[k + 1] - r.at[k])));
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * f, dx: b.x - a.x, dy: b.y - a.y };
      };
      const p0 = along(box), p1 = along(box + CROSSWALK_W), mid = along(box + CROSSWALK_W / 2);
      const len = Math.hypot(mid.dx, mid.dy) || 1, ux = mid.dx / len, uy = mid.dy / len, nx = -uy, ny = ux;
      const half = r.width / 2;
      for (let o = -half + 0.5; o <= half - 0.4; o += 1.0) {
        lines.push({ kind: "zebra", a: { x: p0.x + nx * o, y: p0.y + ny * o, z: p0.z }, b: { x: p1.x + nx * o, y: p1.y + ny * o, z: p1.z } });
      }
      crossings.push({ road: r.id, end: nl.end, from: box, to: box + CROSSWALK_W, width: r.width, a: { x: mid.x - nx * half, y: mid.y - ny * half, z: mid.z }, b: { x: mid.x + nx * half, y: mid.y + ny * half, z: mid.z } });
    }
    /* ONE WAY AND DO NOT ENTER (the maintainer's sign list, sixth and
       seventh), derived from the road's own `oneWay` and never placed, like
       the all-way plate: a sign authored apart from the road could say the
       opposite of it. Where a one-way road LEAVES this intersection, a ONE
       WAY sign beside its mouth, parallel to it, for the cross traffic
       turning in; where one ARRIVES, DO NOT ENTER facing anybody who would
       turn into it the wrong way. */
    for (const nl of (course.map?.nodes ?? []).find((q) => q.id === spot.node)?.legs ?? []) {
      const r = roadOf[nl.road];
      if (!r?.oneWay || r.pts.length < 2) continue;
      const half = place.boxHalf + 3;
      const i = nl.end === "end"
        ? (() => { let k = r.pts.length - 1; while (k > 1 && r.length - r.at[k] < half) k--; return k; })()
        : (() => { let k = 0; while (k < r.pts.length - 2 && r.at[k] < half) k++; return k; })();
      const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)];
      const flow = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;   // the direction traffic may go
      /* Facing the driver who meets it: into the road from this node. */
      const face = nl.end === "end" ? flow + 180 : flow;
      const fh = (face * Math.PI) / 180, off = (r.outer ?? r.width) / 2 + 0.6;
      const at = { x: r.pts[i].x - Math.sin(fh) * off, y: r.pts[i].y + Math.cos(fh) * off, z: r.pts[i].z ?? 0 };
      signs.push(nl.end === "end" ? { kind: "do-not-enter", at, heading: face } : { kind: "one-way", at, heading: face + 90, flow });
    }
    /* SPEED LIMIT SIGNS (the maintainer's sign list, eighth), derived from
       what each road posts. Unsigned is 50 (his ruling), so a road leaving
       this intersection gets a sign where its limit is not 50, or where a
       road meeting it here posts something else -- a driver coming
       straight through would otherwise carry that road's limit onto it.
       Drawn only: the traffic already drives each road at its own posted
       speed. A limit that a driver CARRIES through intersections until the
       next sign (his second ruling) is driver state, and not built. */
    const here = (course.map?.nodes ?? []).find((q) => q.id === spot.node)?.legs ?? [];
    const kmhOf = (r) => Math.round(r?.speed ?? 50);
    for (const nl of here) {
      const r = roadOf[nl.road];
      if (!r || r.pts.length < 2 || (r.oneWay && nl.end === "end")) continue;
      const others = here.filter((q) => q !== nl).map((q) => kmhOf(roadOf[q.road]));
      if (kmhOf(r) === 50 && others.every((v) => v === 50)) continue;
      const along = place.boxHalf + 18;
      const i = nl.end === "end"
        ? (() => { let k = r.pts.length - 1; while (k > 1 && r.length - r.at[k] < along) k--; return k; })()
        : (() => { let k = 0; while (k < r.pts.length - 2 && r.at[k] < along) k++; return k; })();
      const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)];
      const out = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + (nl.end === "end" ? 180 : 0);   // travelling away from this node
      const oh = (out * Math.PI) / 180, off = (r.outer ?? r.width) / 2 + 0.6;
      signs.push({ kind: "speed-limit", kmh: kmhOf(r), road: r.id, at: { x: r.pts[i].x - Math.sin(oh) * off, y: r.pts[i].y + Math.cos(oh) * off, z: r.pts[i].z ?? 0 }, heading: out });
    }
    /* The surface: the corners in order round the centre. */
    const c2 = { x: centre.x, y: centre.y };
    corners.sort((p, q) => Math.atan2(p.y - c2.y, p.x - c2.x) - Math.atan2(q.y - c2.y, q.x - c2.x));
    out.push({ k, node: spot.node, at: centre, surface: corners, lines, signs, arrows, crossings, signal: spot.layout.signal });
  }
  return out;
}

/* WHERE A CAR IS, WITH ITS HEIGHT: the path's pose plus z interpolated
   along the path's own points, for a renderer that draws elevation. */
export function poseOnGraph(course, k, route, s) {
  const p = course.at[k].layout.paths[route];
  const pose = poseAt(p, s);
  const { pts, at } = p;
  const i = segAt(at, s);
  const f = Math.max(0, Math.min(1, (s - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  const z = (pts[i - 1].z ?? 0) + ((pts[i].z ?? 0) - (pts[i - 1].z ?? 0)) * f;
  return { ...pose, z };
}

export { norm as normDeg, bearingOf };
