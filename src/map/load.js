/* =====================================================================
   LOADING A MAP: normalise, warn, and produce a graph -- or refuse.

   SIMULATOR.md 3.2, in that order. Everything a badly drawn map can
   contain is handled here so that nothing downstream has to: points on
   top of each other, a road shorter than a car, a bend no car could
   take at the posted speed, a crest no road has, an end drawn a metre
   short of the road it was meant to join, two roads drawn across each
   other by accident. Each becomes a normalisation with a warning, and
   only an empty map, or one with no drivable road, is refused.

   The output roads are the shape the isometric renderer and the
   player's car already consume (iso/road.js: `pts`, `at`, `left`,
   `right`, `length`, `width`, `step`), so a loaded map draws and
   drives with no change to either. The graph -- nodes with legs at
   real bearings -- is what the intersection refactor (2.4) will build
   its paths and conflicts from; here it is only assembled.

   Pure. No React, no canvas, no colour.
   ===================================================================== */
import { KINDS, CHUNK, LANE, SAMPLE, CONTROLS, PROP_KINDS, ZONES, CHARACTERS, PARK_W, SIGN_KINDS, SIGN_BACK_MAX, STOP_KINDS, BAY, bayShape, MAX_LANES } from "./format.js";
import { ribbonOf } from "../iso/road.js";
import { hasBays, baySurfaceOf, baysAt } from "./bays.js";
import { hasAccel, accelAt, accelSurface } from "./accel.js";

/* A road's ribbon and, for more than one lane each way, the lines
   between lanes: the centreline offset a whole lane, two lanes, each
   side -- the same offsets the sim drives its lanes between. */
function surfaceOf(pts, width, lanes, oneWay = false) {
  const out = { ...ribbonOf(pts, width), laneLines: [] };
  /* A ONE-WAY ROAD'S LANES ARE CENTRED ON IT (sim/graph.js `laneAlong`), so
     its lines sit between them -- (k - lanes/2) lanes off the centreline.
     Painted the two-way way, the highway carried six lanes' lines over a
     three-lane surface, two of them out on the grass, and every lane's
     centre lay on a painted line (the maintainer's screenshot, 9 October). */
  if (oneWay) {
    for (let k = 1; k < lanes; k++) out.laneLines.push(ribbonOf(pts, 2 * (k - lanes / 2) * LANE).right);
    return out;
  }
  for (let k = 1; k < lanes; k++) {
    const { left, right } = ribbonOf(pts, 2 * k * LANE);
    out.laneLines.push(left, right);
  }
  return out;
}
/* A road's surface from the road itself: the plain ribbon, or -- where an
   end carries turn bays -- the widening one (map/bays.js). A road with no
   bays goes the old way, byte for byte. */
const plainSurface = (r) => (hasBays(r) ? baySurfaceOf(r) : surfaceOf(r.pts, r.outer ?? r.width, r.lanes, !!r.oneWay));
/* ...and an acceleration lane (map/accel.js) widens the right edge where it is open. */
const laneSurface = (r) => (hasAccel(r) ? accelSurface(r, accelAt(r), plainSurface(r)) : plainSurface(r));
/* ...and a SHOULDER (map/shoulder.js, Jay's words there): paved road outside the lanes on a one-way road, in patches, on either side of travel. The drawn surface (`left`, `right`) moves out by the
   patch's width at each point, tapers included, an acceleration lane's edge with it; `edgeL` and `edgeR` keep where the lanes end, where the yellow and white edge lines are painted. No lane is made: the
   traffic drives by the lanes and never uses it. A road without one goes the old way, byte for byte. */
const surfaceFor = (r) => {
  const base = laneSurface(r);
  if (!r.shoulder?.length) return base;
  const along = [0];
  for (let i = 1; i < r.pts.length; i++) along.push(along[i - 1] + dist(r.pts[i - 1], r.pts[i]));
  const out = (edge, side) => edge.map((q, i) => { const w = shoulderAt(r.shoulder, along[i])[side]; if (!(w > 0)) return q; const c = r.pts[i], dx = q.x - c.x, dy = q.y - c.y, l = Math.hypot(dx, dy) || 1; return { x: q.x + (dx / l) * w, y: q.y + (dy / l) * w, z: q.z }; });
  const has = (side) => r.shoulder.some((p) => p.side === side);
  return { ...base, ...(has("left") ? { left: out(base.left, "left"), edgeL: base.left } : {}), ...(has("right") ? { right: out(base.right, "right"), edgeR: base.right } : {}) };
};
import { radiusFor, LATERAL } from "../sim/course.js";
import { shoulderPatches, shoulderAt, shoulderMax } from "./shoulder.js";

export const THIN = 0.5;                 // m: points closer than this are one point
export const MIN_ROAD = 4.5;             // m: a road shorter than a car is not a road
export const MAX_GRADE = 0.25;           // rise over run. Stage 0's hill is 0.23 at its steepest and was judged by eye (SIMULATOR.md stage 0); a real street rarely passes 0.15
export const SNAP = LANE;                // m: a road end this close to another road joins it
export const CLEARANCE_MIN = 4.5;        // m: roads that cross without a node need at least this between them, or it is a warning

/* ---- geometry helpers ------------------------------------------------ */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * f });
const headingOf = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const wrap = (d) => ((d + 540) % 360) - 180;

/* Nearest point on a polyline to `p`: the segment index, the fraction
   along it, the point, and the distance. */
function nearestOn(pts, p) {
  let best = { d: Infinity, i: 0, f: 0, at: pts[0] };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const q = lerp(a, b, f);
    const d = dist(p, q);
    if (d < best.d) best = { d, i, f, at: q };
  }
  return best;
}

/* Where two segments cross in plan, if they do: the fractions along each. */
function crossing(a, b, c, d) {
  const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const qp = { x: c.x - a.x, y: c.y - a.y };
  const t = (qp.x * s.y - qp.y * s.x) / den, u = (qp.x * r.y - qp.y * r.x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

/* ---- the steps -------------------------------------------------------- */
/* 1. Dedupe and thin. */
function thin(points) {
  const out = [];
  for (const p of points) {
    const q = { x: Number(p.x) || 0, y: Number(p.y) || 0, z: Number(p.z) || 0 };
    if (!out.length || dist(out[out.length - 1], q) >= THIN) out.push(q);
  }
  return out;
}

/* 2. Resample evenly along the polyline. */
function resample(points, step = SAMPLE) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + dist(points[i], points[i - 1]));
  const length = cum[cum.length - 1];
  const n = Math.max(2, Math.ceil(length / step));
  const pts = [], at = [];
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const s = (length * i) / n;
    while (j < cum.length - 1 && cum[j] < s) j++;
    const f = (s - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    pts.push(lerp(points[j - 1], points[j], f));
    at.push(s);
  }
  return { pts, at, length, step: length / n };
}

/* 3. The tightest bend, and the speed it allows. Curvature from the
   heading change between neighbouring samples; the radius the posted
   speed needs is the side-friction rule the sim's bends already use. */
function tightestBend(pts, at) {
  let worst = { radius: Infinity, s: 0 };
  for (let i = 1; i + 1 < pts.length; i++) {
    const d = wrap(headingOf(pts[i], pts[i + 1]) - headingOf(pts[i - 1], pts[i]));
    const ds = (at[i + 1] - at[i - 1]) / 2;
    const kappa = Math.abs((d * Math.PI) / 180) / (ds || 1);
    if (kappa > 1e-6 && 1 / kappa < worst.radius) worst = { radius: 1 / kappa, s: at[i] };
  }
  return worst;
}
const speedForRadius = (r) => Math.floor((Math.sqrt(r * LATERAL) * 3.6) / 5) * 5;   // radiusFor(v) = v^2 / LATERAL, inverted, to the 5 km/h below

/* 4. Grade clamp: smooth z until no segment is steeper than MAX_GRADE.
   Diffusion, applied only where a segment is too steep: an offending
   interior point moves toward the mean of its neighbours, which brings
   a crest down from its top and a dip up from its bottom, and stops the
   moment every grade is legal. (A first version averaged each steep
   PAIR toward its own midpoint, which preserves the pair's mean and so
   pushes a crest's shoulders UP: it could not converge, and a 40% ramp
   came out with its peak higher than it went in.) The ends are held,
   since they are where the road meets the world. Returns how far any
   point moved. */
function clampGrade(pts, at) {
  const z0 = pts.map((p) => p.z);
  const steep = (i) => Math.abs(pts[i + 1].z - pts[i].z) / (at[i + 1] - at[i] || 1) > MAX_GRADE + 1e-9;
  for (let pass = 0; pass < 20000; pass++) {
    let fixed = 0;
    for (let i = 1; i + 1 < pts.length; i++) {
      if (!steep(i - 1) && !steep(i)) continue;
      pts[i].z = (pts[i - 1].z + pts[i].z + pts[i + 1].z) / 3;
      fixed++;
    }
    if (!fixed) break;
  }
  return Math.max(0, ...pts.map((p, i) => Math.abs(p.z - z0[i])));
}

/* ---- the load --------------------------------------------------------- */
/* Does building `b`'s footprint reach road `r`'s surface? The road's
   centre line walked in steps of at most a metre, each point taken into
   the building's own frame and its distance to the footprint compared
   with the road's half-width -- exact for a rectangle, where growing the
   footprint by the half-width would square off the corners. A road with
   turn bays is widened by two lanes throughout, which errs toward
   keeping buildings off it. */
export function standsOn(b, r) {
  const a = (b.heading * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const reach = (r.outer ?? r.width) / 2 + (hasBays(r) ? 2 * LANE : 0) + (hasAccel(r) ? LANE : 0) + shoulderMax(r.shoulder);
  const R = Math.hypot(b.l, b.w) / 2 + reach;
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const p = r.pts[i], q = r.pts[i + 1];
    if (Math.min(p.x, q.x) > b.at.x + R || Math.max(p.x, q.x) < b.at.x - R || Math.min(p.y, q.y) > b.at.y + R || Math.max(p.y, q.y) < b.at.y - R) continue;
    const n = Math.max(1, Math.ceil(dist(p, q)));
    for (let k = 0; k <= n; k++) {
      const dx = p.x + ((q.x - p.x) * k) / n - b.at.x, dy = p.y + ((q.y - p.y) * k) / n - b.at.y;
      const u = dx * c + dy * s, v = -dx * s + dy * c;
      if (Math.hypot(Math.max(Math.abs(u) - b.l / 2, 0), Math.max(Math.abs(v) - b.w / 2, 0)) < reach) return true;
    }
  }
  return false;
}

export function loadMap(map) {
  const warnings = [];
  const warn = (code, message, at = null, extra = {}) => warnings.push({ code, message, at, ...extra });
  if (!map || !Array.isArray(map.roads)) return { ok: false, error: "not a map: no roads array", warnings };

  /* SIGNS, by the road end they stand at. Resolved onto each road's own
     control BEFORE any road is split at a T, so a sign follows its end
     onto the right half exactly as the control always has. */
  const signsAt = new Map();
  const drawnIds = new Set((map.roads ?? []).map((r) => String(r?.id)));
  (Array.isArray(map.signs) ? map.signs : []).forEach((sg, i) => {
    const id = String(sg?.id ?? `sign${i}`);
    if (!SIGN_KINDS.includes(sg?.kind)) { warn("unknown-sign", `sign ${id}: kind "${sg?.kind}" is not one of ${SIGN_KINDS.join(", ")}; dropped`); return; }
    if (!drawnIds.has(String(sg.road)) || (sg.end !== "start" && sg.end !== "end")) { warn("sign-no-road", `sign ${id}: stands at no road end on the map; dropped`); return; }
    const back = Math.max(0, Math.min(SIGN_BACK_MAX, Number(sg.back) || 0));
    const key = `${sg.road}|${sg.end}`;
    if (!signsAt.has(key)) signsAt.set(key, []);
    /* A sign may be harder than its kind (core/driver.js DIFFICULTY): 0..1. */
    const difficulty = Number.isFinite(sg.difficulty) ? Math.max(0, Math.min(1, sg.difficulty)) : null;
    signsAt.get(key).push({ id, kind: sg.kind, back, ...(difficulty != null ? { difficulty } : {}) });
  });

  /* Roads: fill from the kind, thin, drop the short, resample, clamp. */
  let roads = [];
  const seen = new Set();
  for (const r of map.roads) {
    const kind = KINDS[r.kind] ? r.kind : "collector";
    if (!KINDS[r.kind]) warn("unknown-kind", `road ${r.id}: kind "${r.kind}" is not one of ${Object.keys(KINDS).join(", ")}; treated as collector`);
    let id = String(r.id ?? `road${roads.length}`);
    if (seen.has(id)) { warn("duplicate-id", `road id "${id}" appears twice; the second is renamed`); id = `${id}~${roads.length}`; }
    seen.add(id);
    const points = thin(r.points ?? []);
    if (points.length < 2) { warn("degenerate", `road ${id}: fewer than two distinct points; dropped`); continue; }
    const raw = resample(points);
    if (raw.length < MIN_ROAD) { warn("too-short", `road ${id}: ${raw.length.toFixed(1)} m is shorter than a car; dropped`, raw.pts[0]); continue; }
    const asked = Math.round(r.lanes ?? KINDS[kind].lanes);
    const lanes = Math.max(1, Math.min(MAX_LANES, asked));
    if (asked > MAX_LANES) warn("lanes-capped", `road ${id}: ${asked} lanes each way asked for, ${MAX_LANES} is the most a road carries; drawn with ${MAX_LANES}`);
    const oneWay = !!r.oneWay;
    const width = lanes * LANE * (oneWay ? 1 : 2);
    let speed = Number(r.speed) > 0 ? Number(r.speed) : KINDS[kind].speed;
    const bend = tightestBend(raw.pts, raw.at);
    const allowed = radiusFor(speed / 3.6);
    if (bend.radius < allowed) {
      const posted = Math.max(10, speedForRadius(bend.radius));
      /* On a map whose bends are the drivers' business the speed stays, and the warning says what the bend asks. */
      warn("bend-too-tight", `road ${id}: a bend of radius ${bend.radius.toFixed(0)} m at ${bend.s.toFixed(0)} m needs ${allowed.toFixed(0)} m at ${speed} km/h; ${map.traffic?.bends === "driver" && lanes >= 2 ? "posted speed kept (the drivers' business)" : `posted speed lowered to ${posted}`}`, raw.pts[Math.round(bend.s / raw.step)], { from: speed, to: posted });
      if (!(map.traffic?.bends === "driver" && lanes >= 2)) speed = posted;   // a multi-lane carriageway on a map whose bends are the drivers' business keeps its speed; a ramp does not
    }
    const moved = clampGrade(raw.pts, raw.at);
    if (moved > 0.01) warn("grade-clamped", `road ${id}: a slope steeper than ${Math.round(MAX_GRADE * 100)}% was flattened by up to ${moved.toFixed(2)} m`);
    const control = { start: CONTROLS.includes(r.control?.start) ? r.control.start : "none", end: CONTROLS.includes(r.control?.end) ? r.control.end : "none" };
    /* THE SIGN AT EACH END, AND THE CONTROL IT MAKES. A stop or yield sign
       is the control at its approach; a stop or yield control with no sign
       is shorthand, and the sign is made for it (`implicit`). Where they
       disagree the sign wins, warned; a stop or yield sign on a signal's
       approach is refused, warned, since the light governs; the
       no-right-on-red plate means something only on a signal. */
    const signAt = { start: null, end: null };
    /* A NO-LEFT-TURN sign at an end: that approach offers no left (the
       graph takes it off what the intersection offers, sim/graph.js). */
    const noLeft = { start: null, end: null };
    for (const e of ["start", "end"]) {
      const here = signsAt.get(`${String(r.id)}|${e}`) ?? [];
      const rule = here.find((q) => q.kind === "stop") ?? here.find((q) => q.kind === "yield");
      const plate = here.find((q) => q.kind === "no-right-on-red");
      const noLeftSign = here.find((q) => q.kind === "no-left-turn");
      if (noLeftSign) noLeft[e] = { id: noLeftSign.id };
      const lit = control[e] === "signal" || control[e] === "signal-no-right-on-red";
      if (rule && lit) warn("sign-at-signal", `road ${id}: a ${rule.kind} sign at its ${e} is on a signal's approach; the signal governs, the sign is ignored`);
      else if (rule) {
        if ((control[e] === "stop" || control[e] === "yield") && control[e] !== rule.kind) warn("control-vs-sign", `road ${id}: its ${e} says ${control[e]} and a ${rule.kind} sign stands there; the sign governs`);
        control[e] = rule.kind;
        signAt[e] = { ...rule };
      } else if (control[e] === "stop" || control[e] === "yield") signAt[e] = { id: `${id}:${e}`, kind: control[e], back: 0, implicit: true };
      if (plate) {
        if (control[e] === "signal") control[e] = "signal-no-right-on-red";
        else if (!lit) warn("plate-without-signal", `road ${id}: a no-right-on-red plate at its ${e} has no signal; ignored`);
      }
    }
    /* Per-lane permitted movements, passed through for the graph to check
       against the node it arrives at (sim/lanes.js) -- only the graph
       knows what movements an end offers. */
    const turns = r.turns && typeof r.turns === "object" ? { start: r.turns.start ?? null, end: r.turns.end ?? null } : null;
    /* Turn bays and left arrows, per road end (map/bays.js). A one-way
       road has no median to open a bay into and no oncoming to protect a
       left from; both are dropped with a warning rather than half-built. */
    let bays = r.bays && typeof r.bays === "object" ? { start: r.bays.start ?? null, end: r.bays.end ?? null } : null;
    if (bays && oneWay) { warn("bays-one-way", `road ${id}: turn bays on a one-way road are not supported; dropped`); bays = null; }
    const leftArrow = r.leftArrow && typeof r.leftArrow === "object" ? { start: !!r.leftArrow.start, end: !!r.leftArrow.end } : null;
    /* An acceleration lane at the road's start (map/accel.js), fed by the road named in `from`. */
    const accel = r.accel?.start && typeof r.accel.start === "object" ? { start: { from: r.accel.start.from ?? null, ...(Number(r.accel.start.length) > 0 ? { length: Number(r.accel.start.length) } : {}), ...(r.accel.start.drop ? { drop: true } : {}) } } : null;
    const crosswalk = r.crosswalk && typeof r.crosswalk === "object" && (r.crosswalk.start || r.crosswalk.end) ? { start: !!r.crosswalk.start, end: !!r.crosswalk.end } : null;
    const parking = r.parking ?? KINDS[kind].parking;
    /* THE SURFACE OUTSIDE THE LANES: a parallel-parking strip each side of
       a two-way road with no bays (sim/parking.js `hasParking`, the same
       rule). `width` stays the carriageway -- the lanes and everything the
       traffic drives by are unchanged; `outer` is what is drawn and what
       a building has to keep off. */
    const outer = parking === "parallel" && !oneWay && !bays ? width + 2 * PARK_W : width;
    /* A shoulder (surfaceFor above, map/shoulder.js) on a one-way road only: on a two-way road each side of the road is the right of one direction, which nothing yet asks for. */
    let shoulder = shoulderPatches(r.shoulder, (why) => warn("shoulder-bad", `road ${id}: a shoulder ${why}; dropped`));
    if (shoulder.length && !oneWay) { warn("shoulder-two-way", `road ${id}: a shoulder on a two-way road is not supported; dropped`); shoulder = []; }
    const built = { id, kind, lanes, oneWay, width, outer, speed, ...(r.fork ? { fork: true } : {}), ...(r.beside ? { beside: true } : {}), ...(shoulder.length ? { shoulder } : {}), parking, control, signAt, ...(turns ? { turns } : {}), ...(bays ? { bays } : {}), ...(accel ? { accel } : {}), ...(leftArrow ? { leftArrow } : {}), ...(crosswalk ? { crosswalk } : {}), ...(noLeft.start || noLeft.end ? { noLeft } : {}), ...raw };
    { const a = accelAt(built); if (a && a.length + a.taper > raw.length / 2) warn("accel-too-long", `road ${id}: its acceleration lane needs ${(a.length + a.taper).toFixed(0)} m (length and taper) within the first half of a ${raw.length.toFixed(0)} m road, where the intersection it starts at reaches`); }
    /* A bay longer than its road cannot open: it and its taper must fit. */
    for (const end of ["start", "end"]) {
      const b = baysAt(built, end);
      if (b && b.length + b.taper > raw.length) warn("bay-too-long", `road ${id}: the ${end} bay needs ${(b.length + b.taper).toFixed(0)} m (storage and taper) on a ${raw.length.toFixed(0)} m road`);
    }
    roads.push({ ...built, ...surfaceFor(built) });
  }
  if (!roads.length) return { ok: false, error: "no drivable road", warnings };

  /* 5. Snap road ends. Explicit nodes first, then ends near a road. A
     snapped end splits the road it lands on into two, which keeps every
     road a simple curve between two nodes or edges. */
  const nodes = [];
  const byId = () => Object.fromEntries(roads.map((r) => [r.id, r]));
  /* `reach` (m), on an explicit node: how far a leg's end may be from it, where a road leaves or joins beside a wide carriageway (game/sideroads.js: the lane that leaves is the curb lane's neighbour, and the node
     stands half way between it and the carriageway's centre). Absent, SNAP, as before. */
  for (const n of map.nodes ?? []) {
    const at = { x: Number(n.at?.x) || 0, y: Number(n.at?.y) || 0, z: Number(n.at?.z) || 0 };
    const legs = [];
    for (const leg of n.legs ?? []) {
      const r = byId()[leg.road];
      if (!r) { warn("node-leg-missing", `node ${n.id}: leg names road "${leg.road}", which does not exist`, at); continue; }
      const end = leg.end === "start" ? "start" : "end";
      const p = end === "start" ? r.pts[0] : r.pts[r.pts.length - 1];
      if (dist(p, at) > Math.max(SNAP, Number(n.reach) || 0)) { warn("node-leg-far", `node ${n.id}: road ${r.id}'s ${end} is ${dist(p, at).toFixed(1)} m from the node; not joined`, at); continue; }
      legs.push({ road: r.id, end });
    }
    nodes.push({ id: String(n.id ?? `node${nodes.length}`), at, legs, explicit: true });
  }
  const joinedEnds = new Set(nodes.flatMap((n) => n.legs.map((l) => `${l.road}|${l.end}`)));
  for (const r of roads.slice()) {
    if (!roads.includes(r)) continue;   // split by an earlier end; its halves are handled as themselves
    for (const end of ["start", "end"]) {
      if (joinedEnds.has(`${r.id}|${end}`)) continue;
      const p = end === "start" ? r.pts[0] : r.pts[r.pts.length - 1];
      /* An existing node within reach takes the end. */
      const near = nodes.find((n) => dist(n.at, p) <= SNAP);
      if (near) { near.legs.push({ road: r.id, end }); joinedEnds.add(`${r.id}|${end}`); continue; }
      /* Otherwise the nearest other road, if it is within a lane width. */
      let hit = null;
      for (const o of roads) {
        if (o === r) continue;
        const q = nearestOn(o.pts, p);
        if (q.d <= SNAP && (!hit || q.d < hit.q.d)) hit = { o, q };
      }
      if (!hit) continue;
      const { o, q } = hit;
      const atEnd = q.i === 0 && q.f < 0.01 ? "start" : q.i === o.pts.length - 2 && q.f > 0.99 ? "end" : null;
      const node = { id: `n${nodes.length}`, at: { ...q.at }, legs: [{ road: r.id, end }], explicit: false };
      if (atEnd) {
        /* Landed on the other road's own end: a plain join, no split. */
        node.legs.push({ road: o.id, end: atEnd });
        joinedEnds.add(`${o.id}|${atEnd}`);
      } else {
        /* Split the other road at the landing point. */
        const cut = q.i + 1;
        const aPts = [...o.pts.slice(0, cut), { ...q.at }], bPts = [{ ...q.at }, ...o.pts.slice(cut)];
        /* Each half keeps its own original end's control and turns; the
           new ends, at the node this split makes, get the general rule. */
        /* Bays and arrows likewise stay with the end that carried them. */
        const mk = (suffix, pts, controlStart, controlEnd, turnsStart, turnsEnd, which) => {
          const rs = resample(pts);
          const keep = (f) => (o[f] ? { [f]: { start: which === "a" ? o[f].start : null, end: which === "b" ? o[f].end : null } } : {});
          const half = { ...o, id: `${o.id}${suffix}`, control: { start: controlStart, end: controlEnd }, turns: { start: turnsStart, end: turnsEnd }, signAt: { start: which === "a" ? o.signAt?.start ?? null : null, end: which === "b" ? o.signAt?.end ?? null : null }, ...keep("bays"), ...keep("accel"), ...keep("leftArrow"), ...keep("noLeft"), ...keep("crosswalk"), ...rs };
          /* A shoulder's patches are measured along the road (map/shoulder.js): the far half's from where it now begins. */
          if (o.shoulder?.length) { const by = which === "b" ? aPts.reduce((t, p, j) => (j ? t + dist(aPts[j - 1], p) : 0), 0) : 0; half.shoulder = o.shoulder.map((p) => ({ ...p, from: p.from - by, to: p.to - by })); }
          return { ...half, ...surfaceFor(half) };
        };
        const a = mk("#a", aPts, o.control.start, "none", o.turns?.start ?? null, null, "a"), b = mk("#b", bPts, "none", o.control.end, null, o.turns?.end ?? null, "b");
        roads.splice(roads.indexOf(o), 1, a, b);
        for (const n of nodes) for (const l of n.legs) if (l.road === o.id) l.road = l.end === "start" ? a.id : b.id;
        for (const k of [...joinedEnds]) if (k.startsWith(`${o.id}|`)) { joinedEnds.delete(k); joinedEnds.add(k.replace(`${o.id}|`, k.endsWith("|start") ? `${a.id}|` : `${b.id}|`)); }
        node.legs.push({ road: a.id, end: "end" }, { road: b.id, end: "start" });
        joinedEnds.add(`${a.id}|end`); joinedEnds.add(`${b.id}|start`);
        warn("snapped-split", `road ${r.id}'s ${end} joined road ${o.id} ${q.d.toFixed(2)} m away; ${o.id} is split there`, q.at);
      }
      /* Move the snapped end onto the node. */
      const pts = r.pts.slice();
      pts[end === "start" ? 0 : pts.length - 1] = { ...q.at };
      const rs = resample(pts);
      Object.assign(r, rs);
      Object.assign(r, surfaceFor(r));
      joinedEnds.add(`${r.id}|${end}`);
      nodes.push(node);
      if (atEnd) warn("snapped-join", `road ${r.id}'s ${end} joined road ${o.id}'s ${atEnd} ${q.d.toFixed(2)} m away`, q.at);
    }
  }

  /* Legs get bearings -- the direction the road leaves the node in --
     and every end that joined nothing is an edge: a spawn and despawn. */
  const roadOf = byId();
  for (const n of nodes) {
    for (const l of n.legs) {
      const r = roadOf[l.road];
      if (!r) continue;
      const a = l.end === "start" ? r.pts[0] : r.pts[r.pts.length - 1];
      const b = l.end === "start" ? r.pts[1] : r.pts[r.pts.length - 2];
      l.id = `${l.road}|${l.end}`;
      l.bearing = Math.round(headingOf(a, b) * 10) / 10;
      l.control = r.control[l.end];
    }
    n.legs.sort((p, q) => p.bearing - q.bearing);
    if (n.legs.length < 2) warn("node-one-leg", `node ${n.id} has ${n.legs.length} leg${n.legs.length === 1 ? "" : "s"}`, n.at);
  }
  for (const r of roads) {
    r.edge = { start: !joinedEnds.has(`${r.id}|start`), end: !joinedEnds.has(`${r.id}|end`) };
    /* A bay opens for an intersection; at an edge there is none, so the
       road would widen toward nothing. Dropped, with a warning. */
    if (r.accel?.start && r.edge.start) { warn("accel-at-edge", `road ${r.id}: an acceleration lane at its start, which meets no intersection; dropped`); r.accel = null; Object.assign(r, { centre: undefined }, surfaceFor(r)); }
    if (r.bays) {
      let changed = false;
      for (const end of ["start", "end"]) if (r.bays[end] && r.edge[end]) { warn("bay-at-edge", `road ${r.id}: turn bays at its ${end}, which meets no intersection; dropped`); r.bays = { ...r.bays, [end]: null }; changed = true; }
      if (changed) Object.assign(r, { centre: undefined }, surfaceFor(r));
    }
  }

  /* 7. Roads that cross in plan without meeting: an overpass if there
     is clearance, a warning if there is not. Bounding boxes first. */
  const box = (r) => r.pts.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), y0: Math.min(b.y0, p.y), x1: Math.max(b.x1, p.x), y1: Math.max(b.y1, p.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  const boxes = roads.map(box);
  const crossings = [];
  for (let i = 0; i < roads.length; i++) {
    for (let j = i + 1; j < roads.length; j++) {
      const A = boxes[i], B = boxes[j];
      if (A.x1 < B.x0 || B.x1 < A.x0 || A.y1 < B.y0 || B.y1 < A.y0) continue;
      const p = roads[i].pts, q = roads[j].pts;
      for (let a = 0; a + 1 < p.length; a++) {
        for (let b = 0; b + 1 < q.length; b++) {
          const x = crossing(p[a], p[a + 1], q[b], q[b + 1]);
          if (!x) continue;
          const at = lerp(p[a], p[a + 1], x.t), zq = lerp(q[b], q[b + 1], x.u).z;
          if (nodes.some((n) => dist(n.at, at) <= SNAP)) continue;   // they meet there
          /* A crossing on a sample point is found by every segment that
             shares it; it is one crossing. */
          if (crossings.some((c) => c.roads[0] === roads[i].id && c.roads[1] === roads[j].id && dist(c.at, at) < 1)) continue;
          const gap = Math.abs(at.z - zq);
          crossings.push({ roads: [roads[i].id, roads[j].id], at, gap, over: at.z >= zq ? roads[i].id : roads[j].id });
          if (gap < CLEARANCE_MIN) warn("cross-no-node", `roads ${roads[i].id} and ${roads[j].id} cross at (${at.x.toFixed(0)}, ${at.y.toFixed(0)}) with no intersection there and only ${gap.toFixed(1)} m between them`, at);
        }
      }
    }
  }

  /* WHICH ROAD IS BRIDGING, AND OVER HOW MUCH OF ITS LENGTH. The upper
     road at a crossing is not sitting on the land there, and it cannot
     have come down to the land any faster than its own steepest
     allowed grade -- so `gap / MAX_GRADE` either side of the crossing
     is span it cannot have been on the ground for. Derived from the
     clearance rather than chosen, and it is what lets a renderer tell a
     road CLIMBING a hill (the land rises with it) from one SPANNING
     another (the land stays under it) without guessing from height,
     which is what the renderer used to do. */
  for (const r of roads) for (const p of r.pts) p.bridge = false;
  for (const c of crossings) {
    const r = roads.find((x) => x.id === c.over);
    if (!r) continue;
    const span = c.gap / MAX_GRADE;
    for (const p of r.pts) if (dist(p, c.at) <= span) p.bridge = true;
  }

  /* PROPS, normalised like a road: an unknown kind is a house, a size is
     clamped to something a building can be, and one with no position is
     dropped. A building standing on a road's surface is DROPPED, with a
     warning at the spot: nothing in the sim collides with a prop, so the
     traffic would drive straight through it -- a state the sim would
     produce and nothing could honestly draw (CLAUDE.md item 6). The test
     is the plan only, so a building under an overpass deck is dropped
     too; nothing here is elevated yet. */
  const props = [];
  const propIds = new Set();
  (Array.isArray(map.props) ? map.props : []).forEach((pr, i) => {
    let id = String(pr?.id ?? `prop${i}`);
    const x = Number(pr?.at?.x), y = Number(pr?.at?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { warn("prop-no-place", `prop ${id}: no position; dropped`); return; }
    if (propIds.has(id)) id = `${id}~${i}`;
    propIds.add(id);
    const kind = PROP_KINDS[pr.kind] ? pr.kind : "house";
    if (!PROP_KINDS[pr.kind]) warn("unknown-prop", `prop ${id}: kind "${pr.kind}" is not one of ${Object.keys(PROP_KINDS).join(", ")}; treated as a house`, { x, y });
    const size = (f) => { const v = Number(pr[f]); return v > 0 ? Math.min(200, Math.max(1, v)) : PROP_KINDS[kind][f]; };
    const built = { id, kind, at: { x, y }, heading: Number(pr.heading) || 0, l: size("l"), w: size("w"), h: size("h") };
    const on = roads.find((r) => standsOn(built, r));
    if (on) { warn("prop-on-road", `building ${id} stands on road ${on.id}; dropped -- the traffic would drive through it`, { x, y }); return; }
    props.push(built);
  });

  /* ZONES, normalised: a polygon of at least three finite points and a
     kind the format knows, or dropped with a warning. The sim reads them
     for where the districts are (crossing.js: traffic from inside them). */
  const zones = [];
  (Array.isArray(map.zones) ? map.zones : []).forEach((z, i) => {
    const id = String(z?.id ?? `zone${i}`);
    const polygon = (Array.isArray(z?.polygon) ? z.polygon : []).map((p) => ({ x: Number(p?.x), y: Number(p?.y) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (polygon.length < 3) { warn("zone-no-area", `zone ${id}: fewer than three points; dropped`); return; }
    if (!ZONES.includes(z.kind)) { warn("unknown-zone", `zone ${id}: kind "${z.kind}" is not one of ${ZONES.join(", ")}; dropped`, polygon[0]); return; }
    let character = z.character ?? "ordinary";
    if (!CHARACTERS.includes(character)) { warn("unknown-character", `zone ${id}: character "${character}" is not one of ${CHARACTERS.join(", ")}; treated as ordinary`, polygon[0]); character = "ordinary"; }
    zones.push({ id, kind: z.kind, polygon, density: Math.max(0, Math.min(1, Number.isFinite(Number(z.density)) ? Number(z.density) : 0.5)), character });
  });

  /* SECTIONS: named places on a test map to watch, and optionally to start
     driving from, each with a line on what to judge there (the Test maps
     screen and #/map's view buttons). A section needs a finite place to
     look at; a start is kept only if it names a road that loaded and an
     end -- whether it can actually be driven from is the screen's to
     refuse, as with any start. */
  const roadIds = new Set(roads.map((r) => r.id));
  const sections = [];
  (Array.isArray(map.sections) ? map.sections : []).forEach((sec, i) => {
    const id = String(sec?.id ?? `section${i}`);
    const x = Number(sec?.look?.x), y = Number(sec?.look?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { warn("section-no-place", `section ${id}: nowhere to look; dropped`); return; }
    const st = sec.start && roadIds.has(sec.start.road) && (sec.start.end === "start" || sec.start.end === "end") ? { road: sec.start.road, end: sec.start.end, ...(sec.start.through ? { through: true } : {}) } : null;
    if (sec.start && !st) warn("section-bad-start", `section ${id}: its start names no road on the map; it can be watched but not driven from`);
    sections.push({ id, name: String(sec.name ?? id), look: { x, y, z: Number(sec.look.z) || 0 }, start: st, judge: String(sec.judge ?? "") });
  });

  /* BUS STOPS: each on the road it stands beside, on the side it stands
     -- which says the direction it serves, since a bus stops at its own
     curb -- and how far along. Refused, by name, where there is no such
     road near, on a highway, on the wrong side of a one-way road, or too
     near an intersection for a bus to stop clear of it (the parking rule,
     sim/parking.js PARK_CLEAR, 15 m). */
  const stops = [];
  (Array.isArray(map.stops) ? map.stops : []).forEach((st, i) => {
    const id = String(st?.id ?? `stop${i}`);
    const x = Number(st?.at?.x), y = Number(st?.at?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { warn("stop-no-place", `stop ${id}: nowhere; dropped`); return; }
    const kind = STOP_KINDS.includes(st.kind) ? st.kind : "curb";
    if (st.kind != null && st.kind !== kind) warn("stop-kind", `stop ${id}: kind "${st.kind}" is not one of ${STOP_KINDS.join(", ")}; taken as a curb stop`);
    let best = null;
    for (const r of roads) {
      if (r.kind === "highway") continue;
      const q = nearestOn(r.pts, { x, y });
      if (!best || q.d < best.q.d) best = { r, q };
    }
    const r = best?.r;
    if (!r || best.q.d > (r.outer ?? r.width) / 2 + 6) { warn("stop-no-road", `stop ${id}: stands beside no road`, { x, y }); return; }
    const a = r.pts[best.q.i], b = r.pts[best.q.i + 1];
    const h = Math.atan2(b.y - a.y, b.x - a.x);
    /* Right of travel in plan, y down: (-sin, cos) of the heading. */
    const right = (x - best.q.at.x) * -Math.sin(h) + (y - best.q.at.y) * Math.cos(h) > 0;
    if (!right && r.oneWay) { warn("stop-wrong-side", `stop ${id}: on the left of one-way road ${r.id}, where no bus stops; dropped`, { x, y }); return; }
    const s = r.at[best.q.i] + best.q.f * (r.at[best.q.i + 1] - r.at[best.q.i]);
    if (s < 15 || s > r.length - 15) { warn("stop-near-intersection", `stop ${id}: within 15 m of the end of road ${r.id}; dropped`, { x, y }); return; }
    /* A BAY needs its length and tapers clear of the road's ends; where
       they are not, it is a curb stop, said so. */
    let k = kind;
    const reach = BAY.back + BAY.taper, past = BAY.ahead + BAY.taper;
    if (k === "bay" && ((right ? s - reach : s - past) < 10 || (right ? s + past : s + reach) > r.length - 10)) {
      warn("bay-too-near", `stop ${id}: its bay would reach within 10 m of the end of road ${r.id}; a curb stop instead`, { x, y });
      k = "curb";
    }
    /* ...and it is drawn: the curb on its side set back by the bay's shape,
       so the sidewalk, which follows the drawn edge, steps back with it. */
    if (k === "bay") {
      const edge = right ? r.right : r.left;
      r.right = r.right.slice(); r.left = r.left.slice();
      const out = right ? r.right : r.left;
      r.pts.forEach((c, i) => {
        const d = right ? r.at[i] - s : s - r.at[i];
        const f = bayShape(d);
        if (f <= 0) return;
        const e = edge[i], ux = e.x - c.x, uy = e.y - c.y, ul = Math.hypot(ux, uy) || 1;
        out[i] = { ...e, x: e.x + (ux / ul) * BAY.w * f, y: e.y + (uy / ul) * BAY.w * f };
      });
    }
    stops.push({ id, kind: k, road: r.id, dir: right ? "fwd" : "rev", s, at: { x, y }, heading: ((h * 180) / Math.PI) + (right ? 0 : 180) });
  });

  /* The chunk index: every road sample knows its chunk. */
  const chunks = new Map();
  const keyOf = (x, y) => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
  for (const r of roads) {
    const mine = new Set();
    r.pts.forEach((p, i) => {
      const k = keyOf(p.x, p.y);
      mine.add(k);
      if (!chunks.has(k)) chunks.set(k, { roads: new Set(), samples: [], props: [] });
      const c = chunks.get(k);
      c.roads.add(r.id); c.samples.push({ road: r.id, i });
    });
    r.chunks = [...mine];
  }
  for (const pr of props) {
    const k = keyOf(pr.at.x, pr.at.y);
    if (!chunks.has(k)) chunks.set(k, { roads: new Set(), samples: [], props: [] });
    chunks.get(k).props.push(pr);
  }

  const bounds = map.bounds ?? { x: Math.min(...boxes.map((b) => b.x0)), y: Math.min(...boxes.map((b) => b.y0)), w: 0, h: 0 };
  /* HOW MUCH ROAD THERE IS TO FILL, in lane-kilometres: what a car count
     has to be read against. 120 cars is a busy test map 1 (28 lane-km)
     and an empty city (71). */
  const laneKm = roads.reduce((s, r) => s + r.length * (r.lanes ?? 1) * (r.oneWay ? 1 : 2), 0) / 1000;
  /* Every sign on the map, where it stands: the list the editor shows. */
  const signs = [
    ...roads.flatMap((r) => ["start", "end"].filter((e) => r.signAt?.[e]).map((e) => ({ ...r.signAt[e], road: r.id, end: e }))),
    ...roads.flatMap((r) => ["start", "end"].filter((e) => r.noLeft?.[e]).map((e) => ({ id: r.noLeft[e].id, kind: "no-left-turn", back: 0, road: r.id, end: e }))),
  ];
  /* THE TRAFFIC MIX a map asks for: today the share of trucks, for a road
     where trucks are the point (the highway). Absent, the sim's own share. */
  const tr = Number(map.traffic?.trucks);
  /* ...and whether its traffic is SHAPED around a player (sim/shaping.js):
     a map's own choice, because where it helps is measured per map -- the
     endless highway's corridor, not a dense grid (DECISIONS 10.17). */
  /* ...and how many cars it is meant to be driven at (map/cars.js
     `carsFor`): a map too big for the density formula to give a count the
     phone can run says so itself. Absent, the formula. */
  const cars = Number(map.traffic?.cars);
  /* ...and how sorted its cars are where they first appear (sim/crossing.js `sortedEntry`, DECISIONS 10.91): the share, 0 to 1, already in the lane their speed asks for. Absent, 0: a draw across the lanes, as it always was. */
  const sorted = Number(map.traffic?.spawnSort);
  /* ...and whether a shaped road puts fast cars behind the player and slow ones ahead (sim/shaping.js `side`, DECISIONS 10.102). */
  const sideRule = map.traffic?.spawnSide === true;
  /* ...and the most its dial offers (map/cars.js `carsMaxFor`): a map the phone cannot afford at the general ceiling says so itself. */
  const carsMax = Number(map.traffic?.carsMax);
  /* ...and whose business a bend is: "driver" (sim/corner.js, DECISIONS 10.96): the road's posted speed is then not lowered to the bend, and the cars' own speeds and skills decide what the bend asks of them. */
  const bends = map.traffic?.bends === "driver" ? "driver" : null;
  const traffic = Number.isFinite(tr) || map.traffic?.shape === true || cars > 0 || sorted > 0 || sideRule || carsMax > 0 || bends
    ? { ...(bends ? { bends } : {}), ...(carsMax > 0 ? { carsMax: Math.round(carsMax) } : {}), ...(sorted > 0 ? { spawnSort: Math.min(1, sorted) } : {}), ...(sideRule ? { spawnSide: true } : {}), ...(Number.isFinite(tr) ? { trucks: Math.max(0, Math.min(0.5, tr)) } : {}), ...(map.traffic?.shape === true ? { shape: true } : {}), ...(cars > 0 ? { cars: Math.round(cars) } : {}) }
    : null;
  /* `climbs`: the map's junctions lie on grades (game/sections.js), so the paths through them take the road's height (sim/graph.js pathBetween). */
  return { ok: true, id: map.id, name: map.name, ...(map.climbs === true ? { climbs: true } : {}), bounds, roads, nodes, crossings, chunks, props, zones, sections, signs, stops, laneKm, warnings, ...(traffic ? { traffic } : {}) };
}

/* THE LAND, WHERE THE MAP GIVES NONE.

   A map is roads; the format carries no terrain, and terrain is the
   editor's business (SIMULATOR.md 4). So until it does, THE LAND IS
   WHAT THE ROADS SAY IT IS: it meets every road that is on it, and
   between them it is the smoothest surface that does -- a Laplace
   solve on a coarse grid, the roads pinned, everything else the
   average of its neighbours. A bridging point (above) is left out, so
   the land stays under an overpass and rises with a road that climbs.

   The grid is as coarse as the ground mesh drawn from it, so a mesh
   corner lands on a grid node and takes a road's own height exactly.
   Returned as a sampler; built once per map. */
export function groundFor(loaded, { cell = 20 } = {}) {
  const b = loaded.bounds;
  const nx = Math.max(2, Math.ceil(b.w / cell) + 1), ny = Math.max(2, Math.ceil(b.h / cell) + 1);
  const sum = new Float64Array(nx * ny), hits = new Float64Array(nx * ny);
  for (const r of loaded.roads) for (const p of r.pts) {
    if (p.bridge) continue;
    const i = Math.round((p.x - b.x) / cell), j = Math.round((p.y - b.y) / cell);
    if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
    sum[j * nx + i] += p.z ?? 0; hits[j * nx + i] += 1;
  }
  let h = new Float64Array(nx * ny), next = new Float64Array(nx * ny);
  const pinned = new Uint8Array(nx * ny);
  for (let k = 0; k < h.length; k++) if (hits[k]) { h[k] = sum[k] / hits[k]; pinned[k] = 1; }
  /* Enough passes for a road's height to reach the far corner: the
     value spreads one cell a pass, and twice the grid settles it. */
  const passes = 2 * Math.max(nx, ny);
  const edge = (i, j) => {
    const k = j * nx + i;
    if (pinned[k]) { next[k] = h[k]; return; }
    let s = 0, c = 0;
    if (i > 0) { s += h[k - 1]; c++; }
    if (i + 1 < nx) { s += h[k + 1]; c++; }
    if (j > 0) { s += h[k - nx]; c++; }
    if (j + 1 < ny) { s += h[k + nx]; c++; }
    next[k] = c ? s / c : h[k];
  };
  for (let pass = 0; pass < passes; pass++) {
    /* a cell with four neighbours, nearly every one, added in the same order as at an edge (29 December: a third of the wait when a run starts was this sum) */
    for (let j = 1; j + 1 < ny; j++) for (let k = j * nx + 1, end = (j + 1) * nx - 1; k < end; k++) next[k] = pinned[k] ? h[k] : (0 + h[k - 1] + h[k + 1] + h[k - nx] + h[k + nx]) / 4;
    for (let i = 0; i < nx; i++) { edge(i, 0); edge(i, ny - 1); }
    for (let j = 1; j + 1 < ny; j++) { edge(0, j); edge(nx - 1, j); }
    const t = h; h = next; next = t;
  }
  const at = (i, j) => h[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  return (x, y) => {
    const u = (x - b.x) / cell, v = (y - b.y) / cell;
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
}

/* One road by id, for callers holding a name rather than an object. */
export const roadById = (loaded, id) => loaded.roads.find((r) => r.id === id) ?? null;
