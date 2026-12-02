/* =====================================================================
   THREE LEVELS AND VARIETY (slice 15; Jay, 2 December: "More variety, most of the intersections look exactly the same and play very simple. Maybe build out the 3 levels of
   difficulty for what we have, show we can keep things interesting.").

   A VARIANT is a map the existing round types are played on, written in the map format and in the sim's own knobs, and nothing else:
     tilt     the angle between the roads (the cross road leans `tilt` degrees from square, so the roads meet at 90 - tilt; a slip road's own angle for the merges),
     kind     the road's kind (width, posted speed, markings follow it) and lanes,
     drop     a T (the two-way stop types only),
     walk     a crosswalk on the leg the task exits by, with the people the sim sends (as the hazard rounds, rounds.js, without their world),
     props    buildings at the corners (a house on a residential corner, larger lots on an arterial one),
     trucks   the map's own truck share (map/load.js `traffic`: a truck hides what is behind it, sim/sight.js),
     skill    the traffic's skill dial (sim/skill.js: worse drivers roll stops and take tight gaps),
     cars     the car count (a type's own measured count, plus `carsAdd`).
   EVERY KNOB VALUE BELOW IS [invented, for Jay]. NO KNOB MAKES A VARIANT EASY OR HARD: a round's level is the BAND its MEASURED difficulty falls in (difficulty.js), whatever knobs made
   it, so a variant whose knobs are meant to be hard and whose seed measures easy plays as Easy. The pools (level-pools.js) are searched by tools/measure/round-seeds-levels.mjs.
   Parked cars are not a knob: they need a district, and a round's map has none (sim/parking.js).
   ===================================================================== */
import { crossroads, arterialSignal, yieldEntry, accelEntry, TYPES, SIGNAL_TYPES, MERGE_TYPES } from "./rounds.js";
import { prop, PROP_KINDS } from "../map/format.js";
import { LEVELS } from "./difficulty.js";

export { LEVELS };
const C = { x: 250, y: 250 };
const MAX_H = 6;         // m: the tallest a corner building is drawn [invented]
const ROAD_HALF = 10;   // m: half the widest road drawn here with its sidewalk, [invented]; a corner's building stands clear of it
const EXIT = { straight: "N", left: "W", right: "E" };   // the leg the task exits by (rounds.js: the player comes from the south)

/* BUILDINGS: one at each corner, on the bisector of the two roads that make it, `d` m out and facing along the roads. Kinds are format.js PROP_KINDS. A prop that stands on a road is dropped
   by the loader (map/load.js), so the count that loads is MEASURED (verify-rounds 27.4), not assumed. */
export function cornerProps(kind, d, tilt = 0, drop = null) {
  const t = (tilt * Math.PI) / 180, e = { x: Math.cos(t), y: Math.sin(t) };
  const legs = { S: { x: 0, y: 1 }, E: e, N: { x: 0, y: -1 }, W: { x: -e.x, y: -e.y } };
  const dirs = Object.entries(legs).filter(([k]) => k !== drop).map(([k, v]) => ({ k, v, a: Math.atan2(v.y, v.x) })).sort((p, q) => p.a - q.a);
  const out = [];
  dirs.forEach((p, i) => {
    const q = dirs[(i + 1) % dirs.length];
    let bx = p.v.x + q.v.x, by = p.v.y + q.v.y;
    const n = Math.hypot(bx, by);
    if (n < 0.3) return;
    bx /= n; by /= n;
    /* A NARROW CORNER needs the building further out: its clearance from either road is out * sin(half the corner's angle), and it must clear the road's half width and its own half diagonal. */
    const half = Math.acos(Math.max(-1, Math.min(1, p.v.x * q.v.x + p.v.y * q.v.y))) / 2, size = PROP_KINDS[kind], out_ = Math.max(d, (ROAD_HALF + Math.hypot(size.l, size.w) / 2) / Math.max(0.2, Math.sin(half)));
    /* LOW BUILDINGS (the render of 2 December): a 20 m apartment drawn in the isometric view stood over the cross road and hid the traffic the round is about. The height is the prop's own `h` (drawing only: nothing in the sim reads it, and the footprint, which the walkers' doors do read, is the kind's), capped at MAX_H. */
    out.push(prop({ id: `b${out.length}`, kind, at: { x: C.x + bx * out_, y: C.y + by * out_ }, heading: (Math.atan2(by, bx) * 180) / Math.PI, h: Math.min(size.h, MAX_H) }));
  });
  return out;
}

/* THE VARIANTS, per map family. `props: [kind, d]`. `kind` for a two-way stop is the MAJOR road's. */
const FAMILIES = {
  allWay: { types: ["four-way-straight", "four-way-left"], variants: [
    { id: "a-quiet", tilt: 0, kind: "residential", trucks: 0, skill: 0, carsAdd: 0, props: ["house", 24] },
    { id: "a-houses-left", tilt: 10, kind: "residential", walk: true, trucks: 0.1, skill: 0, carsAdd: 2, props: ["house", 24] },
    { id: "a-collector-right", tilt: -10, kind: "collector", trucks: 0.1, skill: -0.3, carsAdd: 2, props: ["shop", 34] },
    { id: "a-collector-sharp", tilt: 20, kind: "collector", walk: true, trucks: 0.25, skill: -0.3, carsAdd: 4, props: ["shop", 34] },
    { id: "a-collector-wide", tilt: -20, kind: "collector", walk: true, trucks: 0.3, skill: -0.6, carsAdd: 4, props: ["shop", 34] },
    { id: "a-collector-busy", tilt: 0, kind: "collector", walk: true, trucks: 0.3, skill: -0.6, carsAdd: 6, props: ["apartment", 40] },
    { id: "a-empty", tilt: 0, kind: "residential", trucks: 0, skill: 0, carsAdd: -2, props: ["house", 24] },
    { id: "a-rush", tilt: -15, kind: "collector", walk: true, trucks: 0.4, skill: -0.8, carsAdd: 8, props: ["apartment", 40] },
  ] },
  twoWay: { types: ["two-way-right", "two-way-left"], variants: [
    { id: "b-tee", tilt: 0, kind: "collector", drop: "N", trucks: 0, skill: 0, carsAdd: 0, props: ["house", 26] },
    { id: "b-cross", tilt: 0, kind: "collector", skill: 0, carsAdd: 0, props: ["house", 26] },
    { id: "b-cross-left", tilt: 10, kind: "collector", walk: true, trucks: 0.15, skill: 0, carsAdd: 2, props: ["house", 26] },
    { id: "b-arterial-right", tilt: -10, kind: "arterial", lanes: 2, trucks: 0.15, skill: -0.3, carsAdd: 2, props: ["shop", 40] },
    { id: "b-arterial-sharp", tilt: 20, kind: "arterial", lanes: 2, walk: true, trucks: 0.3, skill: -0.3, carsAdd: 4, props: ["shop", 40] },
    { id: "b-arterial-busy", tilt: -20, kind: "arterial", lanes: 2, walk: true, trucks: 0.3, skill: -0.6, carsAdd: 6, props: ["apartment", 44] },
    { id: "b-rush", tilt: 15, kind: "arterial", lanes: 2, walk: true, trucks: 0.4, skill: -0.8, carsAdd: 10, props: ["apartment", 44] },
    { id: "b-rush-left", tilt: -15, kind: "arterial", lanes: 2, trucks: 0.3, skill: -0.6, carsAdd: 8, props: ["shop", 40] },
  ] },
  signal: { types: ["signal-left", "signal-right"], variants: [
    { id: "c-collector", tilt: 0, kind: "collector", trucks: 0, skill: 0, carsAdd: 0, props: ["house", 28] },
    { id: "c-collector-left", tilt: 10, kind: "collector", skill: 0, carsAdd: 2, props: ["shop", 36] },
    { id: "c-wide", tilt: -10, kind: "arterial", lanes: 1, trucks: 0.15, skill: 0, carsAdd: 2, props: ["shop", 40] },
    { id: "c-collector-sharp", tilt: 20, kind: "collector", trucks: 0.25, skill: -0.3, carsAdd: 4, props: ["shop", 36] },
    { id: "c-wide-sharp", tilt: -20, kind: "arterial", lanes: 1, trucks: 0.3, skill: -0.5, carsAdd: 4, props: ["apartment", 44] },
    { id: "c-wide-busy", tilt: 0, kind: "arterial", lanes: 1, trucks: 0.3, skill: -0.7, carsAdd: 6, props: ["apartment", 44] },
  ] },
  arterial: { types: ["arterial-left", "arterial-arrow", "arterial-right"], variants: [
    { id: "d-square", tilt: 0, trucks: 0, skill: 0, carsAdd: 0, props: ["shop", 46] },
    { id: "d-lean-right", tilt: 10, skill: 0, carsAdd: 2, props: ["shop", 46] },
    { id: "d-lean-left", tilt: -10, trucks: 0.15, skill: 0, carsAdd: 2, props: ["apartment", 50] },
    { id: "d-sharp", tilt: 20, trucks: 0.25, skill: -0.3, carsAdd: 4, props: ["shop", 46] },
    { id: "d-wide", tilt: -20, trucks: 0.3, skill: -0.5, carsAdd: 4, props: ["apartment", 50] },
    { id: "d-busy", tilt: 0, trucks: 0.3, skill: -0.7, carsAdd: 6, props: ["apartment", 50] },
    { id: "d-rush", tilt: 0, trucks: 0.4, skill: -0.8, carsAdd: 8, props: ["apartment", 50] },
  ] },
  yield: { types: ["yield-merge"], variants: [
    { id: "e-collector", kind: "collector", angle: 35, cars: 4, trucks: 0, skill: 0, props: ["house", 30] },
    { id: "e-shallow", kind: "collector", angle: 25, cars: 5, skill: 0, props: ["house", 30] },
    { id: "e-steep", kind: "collector", angle: 45, cars: 6, trucks: 0.15, skill: 0, props: ["shop", 36] },
    { id: "e-arterial", kind: "arterial", angle: 35, cars: 6, trucks: 0.15, skill: -0.3, props: ["shop", 40] },
    { id: "e-arterial-shallow", kind: "arterial", angle: 25, cars: 8, trucks: 0.3, skill: -0.3, props: ["shop", 40] },
    { id: "e-arterial-busy", kind: "arterial", angle: 45, cars: 8, trucks: 0.3, skill: -0.6, props: ["apartment", 44] },
    { id: "e-rush", kind: "arterial", angle: 30, cars: 12, trucks: 0.4, skill: -0.8, props: ["apartment", 44] },
    { id: "e-rush-steep", kind: "collector", angle: 40, cars: 10, trucks: 0.3, skill: -0.6, props: ["shop", 36] },
  ] },
  accel: { types: ["accel-merge"], variants: [
    { id: "f-light", kind: "collector", angle: 35, cars: 22, trucks: 0, skill: 0, props: ["house", 30] },
    { id: "f-shallow", kind: "collector", angle: 25, cars: 26, skill: 0, props: ["house", 30] },
    { id: "f-steep", kind: "collector", angle: 45, cars: 28, trucks: 0.15, skill: 0, props: ["shop", 36] },
    { id: "f-arterial", kind: "arterial", angle: 35, cars: 30, skill: 0, props: ["shop", 40] },
    { id: "f-arterial-trucks", kind: "arterial", angle: 25, cars: 30, trucks: 0.3, skill: 0, props: ["shop", 40] },
    { id: "f-busy", kind: "collector", angle: 35, cars: 30, trucks: 0.3, skill: -0.5, props: ["apartment", 44] },
    { id: "f-trucks", kind: "collector", angle: 35, cars: 30, trucks: 0.5, skill: -0.8, props: ["apartment", 44] },
    { id: "f-fast-trucks", kind: "arterial", angle: 35, cars: 30, trucks: 0.5, skill: 0, props: ["shop", 40] },
  ] },
};

const BASE = Object.fromEntries([...TYPES, ...SIGNAL_TYPES, ...MERGE_TYPES].map((t) => [t.id, t]));
const KINDS_OF = {
  /* A left turn is made from the one lane there is (sim/lanes.js: the curb lane of a two-lane road is a right-or-straight lane), so a collector under a LEFT type is a one-lane collector. */
  allWay: (v, type) => Object.fromEntries(["S", "N", "W", "E"].map((s) => [s, { kind: v.kind, control: "stop", ...(type.task === "left" ? { lanes: 1 } : {}) }])),
  twoWay: (v) => ({ S: { kind: "residential", control: "stop" }, N: { kind: "residential", control: "stop" }, W: { kind: v.kind, control: "none", ...(v.lanes ? { lanes: v.lanes } : {}) }, E: { kind: v.kind, control: "none", ...(v.lanes ? { lanes: v.lanes } : {}) } }),
  signal: (v) => Object.fromEntries(["S", "N", "W", "E"].map((s) => [s, { kind: v.kind, control: "signal", lanes: v.lanes ?? 1 }])),
};

/* The map of a variant for a type: a function, as rounds.js types carry it (`def.map()`). */
function mapOf(family, v, type) {
  const props = v.props ? cornerProps(v.props[0], v.props[1], v.tilt ?? 0, v.drop ?? null) : undefined;
  const opts = { tilt: v.tilt ?? 0, drop: v.drop, trucks: v.trucks, props };
  const walk = v.walk ? EXIT[type.task] : null;
  if (family === "allWay") return () => crossroads("round-all-way", "An all-way stop", KINDS_OF.allWay(v, type), walk, opts);
  if (family === "twoWay") return () => crossroads("round-two-way", "A two-way stop", KINDS_OF.twoWay(v), walk, opts);
  if (family === "signal") return () => crossroads("round-signal", "A signalled crossroads", KINDS_OF.signal(v), null, opts);
  if (family === "arterial") return () => arterialSignal(opts);
  if (family === "yield") return () => yieldEntry(v.kind, v.angle, opts);
  return () => accelEntry(v.kind, v.angle, opts);
}

/* EVERY VARIANT OF EVERY TYPE, as a round type the sim plays: the type's own task, light, pools-by-level aside, with the variant's map, car count and skill. `variant` is its id. */
export const VARIANTS = [];
for (const [family, F] of Object.entries(FAMILIES)) for (const tid of F.types) {
  const type = BASE[tid];
  F.variants.forEach((v, i) => VARIANTS.push({ ...type, hazardType: undefined, pools: undefined, family, variant: v.id, vi: i, map: mapOf(family, v, type), cars: v.cars ?? type.cars + (v.carsAdd ?? 0), skill: v.skill || 0, knobs: v }));
}
export const variantsOf = (typeId) => VARIANTS.filter((t) => t.id === typeId);
export const variantOf = (typeId, variantId) => VARIANTS.find((t) => t.id === typeId && t.variant === variantId);
export const FAMILY_OF = Object.fromEntries(Object.entries(FAMILIES).flatMap(([f, F]) => F.types.map((t) => [t, f])));
export { FAMILIES };
