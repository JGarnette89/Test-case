/* =====================================================================
   THE TRAVEL CENTER'S LOT (station.js; Jay, 30 December 2026: "I'm thinking of a huge Buc-ees type deal with some things to look at, other cars fueling or showing off in the parking lot. Think much grander, your first arrival should feel like
   a big deal"). Where everything on it is and what it does: the pump rows, the store, the show row, the cars and the people. MONTE'S is a made-up chain (the story is the Count of Monte Cristo's), with a moose [mine, for Jay].

   A place on it is (d, e): d m along the side road, e m right of its last lane, and `lotOf(road).spot(d, e)` is where that is, so the lot bends with its road. Everything alive on it is a DRAWING: none of these cars or people is in the world the
   run is played in (sim/), so none can be hit and none changes a run; `carsAt` gives poses the game's own cars are drawn from (three/actors.js), `CROWD` the people for three/lotlife.js.
   Pure: no React, no three, no canvas. Every number [invented, for Jay].
   ===================================================================== */
import { YARD } from "./yard.js";
import { RIVALS } from "../sim/rivals.js";
import { rng } from "../core/rng.js";
import { CARS } from "./cars.js";

/* The lot beside `road` (a loaded one: map/load.js). */
export function lotOf(road) {
  const edge = road.edgeR ?? road.right, cum = [0]; for (let i = 1; i < road.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(road.pts[i].x - road.pts[i - 1].x, road.pts[i].y - road.pts[i - 1].y));
  const headAt = (i) => { const a = road.pts[Math.max(0, i - 2)], b = road.pts[Math.min(road.pts.length - 1, i + 2)]; return Math.atan2(b.y - a.y, b.x - a.x); }, heads = road.pts.map((_, i) => headAt(i));
  const spot = (d, e) => {
    let lo = 1, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m + 1; else hi = m; }
    const t = (d - cum[lo - 1]) / (cum[lo] - cum[lo - 1] || 1), m = (p, q) => p + (q - p) * t, a = edge[lo - 1], b = edge[lo], h = heads[lo - 1] + Math.atan2(Math.sin(heads[lo] - heads[lo - 1]), Math.cos(heads[lo] - heads[lo - 1])) * t;
    return { x: m(a.x, b.x) - Math.sin(h) * e, y: m(a.y, b.y) + Math.cos(h) * e, z: m(road.pts[lo - 1].z ?? 0, road.pts[lo].z ?? 0), h };
  };
  return { id: String(road.id), spot, length: cum[cum.length - 1] };
}
/* Where `p` ({ x, y }) is on it: { d, e }. */
export function lotPlace(lot, p) { let d = lot.was ?? YARD.STOP, e = 0; for (let i = 0; i < 8; i++) { const q = lot.spot(Math.max(0, d), 0), dx = p.x - q.x, dy = p.y - q.y; d += dx * Math.cos(q.h) + dy * Math.sin(q.h); e = -dx * Math.sin(q.h) + dy * Math.cos(q.h); } lot.was = d; return { d, e }; }
/* The pad as beds for the land (three/world.js landOf, three/site.js): four strips along it, each a road to them. */
export function padBeds(road) {
  const L = lotOf(road), W = YARD.DEEP / 4, out = [];
  for (let k = 0; k < 4; k++) { const at = (e) => { const l = []; for (let d = YARD.FROM - 10; d <= YARD.TO + 10; d += 10) l.push(L.spot(d, e)); return l; }; out.push({ id: `pad-${L.id}-${k}`, pts: at(W * (k + 0.5)), left: at(W * k), right: at(W * (k + 1)) }); }
  return out;
}

/* THE PUMPS: rows along the road under one canopy; the car stops at the first row. */
export const PUMPS = Object.freeze({ FROM: 536, STEP: 13.2, COLS: 12, ROWS: [14, 24, 34], CANOPY: [6, 42], UNDER: 6.4, SIDE: 3 });
export const PUMP_COUNT = PUMPS.COLS * PUMPS.ROWS.length * 2;
export const pumpAt = (col, row) => ({ d: PUMPS.FROM + (col + 0.5) * PUMPS.STEP, e: PUMPS.ROWS[row] });
export const STORE = Object.freeze({ FROM: 540, TO: 690, FRONT: 72, BACK: 116, HIGH: 9, DOOR: 615, TOWER: 19 });
/* THE BAY: a workshop past the store's far end, two doors wide and open to the road, where tires and looks are changed; and THE INFO DESK's board, beside the bronze moose at the store's door */
export const BAY = Object.freeze({ d: 722, FRONT: 80, WIDE: 24, DEEP: 15, HIGH: 6.6 });
export const DESK = Object.freeze({ d: 605.5, e: 58.5, WIDE: 8.4, HIGH: 4.6 });
/* THE BOARD of tonight's three (tonight.js): hung from the canopy ahead of the player's own pump, facing them */
export const BOARD = Object.freeze({ d: 621, e: 20.5, WIDE: 7.4, LOW: 4.1, TOP: 5.9 });
export const SHOW = Object.freeze({ FROM: 442, STEP: 5.4, N: 16, E: 31 });      // the show row: nose to the road, a car every STEP m
export const PIT = Object.freeze({ d: 478, e: 78, R: 9.5, CROWD: 18 });         // where somebody is doing donuts, and how far out the crowd stands
export const AISLE = Object.freeze({ a: 48, b: 66, FROM: 528, TO: 700 });       // the lane two cars go round, between the canopy and the parked cars and in front of the store
export const PARKED = Object.freeze({ FROM: 532, STEP: 3.1, E: 57 });

const SHAPES = ["hatch", "wagon", "citycar", "estate", "sportsedan", "pickup", "van", "crossover", "fastback"], PLAIN = ["#8e1b22", "#1d3557", "#c9b98a", "#8d939a", "#1a1c20", "#d9dbdc", "#5f9bd0", "#6b4428", "#2d5a3d"];
/* WHO IS IN THE SHOW ROW: the crews of the night's named racers, two at a time with their paint, and others who came to be looked at. `glow`: the light under the car. */
const paintOf = (name) => RIVALS.find((r) => r.name === name)?.colour ?? "#f2f2f0";
export const ROW = [   // [car, paint, the light under it, whose crew]
  ["widebody", "#a6ff1f", "#a6ff1f"], ["midengine", "#a6ff1f", "#a6ff1f"], ["aero", "#2b2f36", "#38e1ff"],
  ["gt", paintOf("Hannah"), "#ffd24a", "Hannah"], ["roadster", paintOf("Hannah"), null, "Hannah"], ["fastback", paintOf("Hannah"), null, "Hannah"],
  ["countach", "#f4f4f2", "#ff2e88"], ["supra", "#7a3cff", "#7a3cff"],
  ["bigbrake", paintOf("Mason"), "#38e1ff", "Mason"], ["sportsedan", paintOf("Mason"), null, "Mason"],
  ["cobra", "#c9302c", "#ff5a2a"], ["wingedhatch", "#ff2e88", "#ff2e88"], ["fastback", "#ff2e88", null],
  ["longtail", paintOf("Victor"), "#ffffff", "Victor"], ["gt", paintOf("Victor"), null, "Victor"], ["wingedhatch", paintOf("Victor"), null, "Victor"],
];
export const bodyOf = (id) => CARS[id]?.body ?? id;   // the model the game draws that car with

/* Everything that stands where it is, made once: { id, d, e, turn (radians from the road's way), drives, colour, glow, kind } */
const STILL = (() => {
  const out = [], r = rng(77);
  ROW.forEach(([id, colour, glow], i) => out.push({ id: `lot-show-${i}`, d: SHOW.FROM + i * SHOW.STEP, e: SHOW.E + (i % 3) * 0.25, turn: -Math.PI / 2 - 0.32, drives: bodyOf(id), colour, glow, kind: "show", i }));
  /* fueling: most of the pumps have somebody at them, but never the player's own */
  for (let c = 0; c < PUMPS.COLS; c++) for (let w = 0; w < PUMPS.ROWS.length; w++) for (const side of [-1, 1]) {
    const p = pumpAt(c, w), e = p.e + side * PUMPS.SIDE; if (r() > 0.36 || (Math.abs(e - YARD.IN) < 4 && p.d < YARD.STOP + 9) || (w === 0 && side < 0 && p.d < YARD.STOP + 2)) continue;
    out.push({ id: `lot-fuel-${c}-${w}-${side}`, d: p.d + (r() - 0.5) * 1.6, e, turn: r() < 0.7 ? 0 : Math.PI, drives: SHAPES[Math.floor(r() * SHAPES.length)], colour: PLAIN[Math.floor(r() * PLAIN.length)], kind: "fuel", side, i: out.length });
  }
  for (let i = 0, d = PARKED.FROM; d < 696; i++, d += PARKED.STEP) if (r() < 0.42 && Math.abs(d - STORE.DOOR) > 9) out.push({ id: `lot-park-${i}`, d, e: PARKED.E, turn: r() < 0.75 ? Math.PI / 2 : -Math.PI / 2, drives: SHAPES[Math.floor(r() * SHAPES.length)], colour: PLAIN[Math.floor(r() * PLAIN.length)], kind: "park", i });
  return Object.freeze(out.filter((x) => x.kind !== "park" || Math.abs(x.d - DESK.d) > DESK.WIDE / 2 + 2).map(Object.freeze));
})();
export const lotCars = STILL;

/* A REV: every few seconds each show car is revved, one after another down the row: 0 to 1, how hard at `t`. */
export const revAt = (i, t) => { const T = 7.5, x = (((t - i * 0.55) % T) + T) % T, k = (a, w) => Math.max(0, 1 - Math.abs(x - a) / w); return i % 2 && i % 5 ? 0 : Math.min(1, k(0.35, 0.3) + k(1.0, 0.32) + 1.15 * k(1.9, 0.6)); };
/* THE DONUTS: where the car is and which way it points, its tail out; round one way for a while, a breath, then the other. */
const TURN_S = 3.1;
export function donutAt(t) {
  const T = TURN_S * 9, x = ((t % T) + T) % T, dir = Math.floor(t / T) % 2 ? 1 : -1, go = Math.min(1, x / 1.4, (T - x) / 1.4), a = dir * ((x * 2 * Math.PI) / TURN_S);
  const R = PIT.R * (0.55 + 0.45 * go), slide = dir * 0.95 * go;
  return { d: PIT.d + Math.cos(a) * R, e: PIT.e + Math.sin(a) * R, turn: a + (dir * Math.PI) / 2 + slide, go, dir };
}
/* The same while the player has the pit (stopplay.js): `pit` { at(t): the donuts' own clock, off: when they stopped, or null }, or null for the car that is always there. */
export function donutsOf(pit, t) { if (!pit) return donutAt(t); const q = donutAt(pit.at(t)); return pit.off != null && t > pit.off ? { ...q, go: q.go * Math.max(0, 1 - (t - pit.off) / 0.8) } : q; }
/* The two cars going round the aisles: a loop with rounded ends, `s` m along it. */
export const LOOP = (() => { const r = (AISLE.b - AISLE.a) / 2, L = AISLE.TO - AISLE.FROM - 2 * r; return { r, L, all: 2 * L + 2 * Math.PI * r }; })();
export function loopAt(s) {
  const { r, L, all } = LOOP, x = ((s % all) + all) % all, d0 = AISLE.FROM + r, d1 = AISLE.TO - r, m = (AISLE.a + AISLE.b) / 2;
  if (x < L) return { d: d0 + x, e: AISLE.a, turn: 0 };
  if (x < L + Math.PI * r) { const a = (x - L) / r; return { d: d1 + Math.sin(a) * r, e: m - Math.cos(a) * r, turn: a }; }
  if (x < 2 * L + Math.PI * r) return { d: d1 - (x - L - Math.PI * r), e: AISLE.b, turn: Math.PI };
  const a = (x - 2 * L - Math.PI * r) / r; return { d: d0 - Math.sin(a) * r, e: m + Math.cos(a) * r, turn: Math.PI + a };
}

const DEG = 180 / Math.PI;
/* A car stood at (d, e) and turned `turn` from the road's way: where it is in the world, for a pose. */
export const standAt = (lot, { d, e, turn }) => { const p = lot.spot(d, e); return { x: p.x, y: p.y, z: p.z, heading: (p.h + turn) * DEG }; };
/* THE LOT'S CARS at `t`, as poses for the picture (HighwayRun.js adds them to the frame's): the player's car is not one. `pit`: the player has it, and its own car is away; `rev`: { i, k } the one being revved for them. */
export function carsAt(lot, t, { pit = null, rev = null } = {}) {
  if (!lot.still) lot.still = STILL.map((c, i) => { const p = lot.spot(c.d, c.e); return { id: c.id, n: i, kind: "car", x: p.x, y: p.y, z: p.z, heading: (p.h + c.turn) * DEG, length: 4.5, width: 1.8, drives: c.drives, colour: c.colour, hot: true, dark: c.kind !== "show", show: c.kind === "show" ? c.i : null }; });
  const out = lot.still.map((a) => { if (a.show == null) return a; const k = rev ? (rev.i === a.show ? rev.k : 0) : revAt(a.show, t); return k > 0.02 ? { ...a, body: { roll: 0.035 * k * Math.sin(t * 34 + a.show), pitch: 0.012 * k, pivot: 0.35 }, brakeLamp: k > 0.7 } : a; });
  const at = (id, q, more) => { const p = lot.spot(q.d, q.e); return { id, n: 7, kind: "car", x: p.x, y: p.y, z: p.z, heading: (p.h + q.turn) * DEG, length: 4.5, width: 1.8, hot: true, ...more }; };
  const q = donutAt(t); if (!pit) out.push(at("lot-donut", q, { drives: "fastback", colour: "#ff7a1a", body: { roll: 0.06 * q.dir * q.go, pitch: 0, pivot: 0.35 } }));
  out.push(at("lot-round-0", loopAt(t * 5.2), { drives: "pickup", colour: "#d9dbdc" }), at("lot-round-1", loopAt(t * 5.2 + LOOP.all * 0.55), { drives: "crossover", colour: "#1d3557" }));
  return out;
}

/* THE PEOPLE, for three/lotlife.js: { d, e, face (radians from the road's way), pose: "film" (a phone held up), "cheer" (arms up) or "stand", walk: { to: [d, e], every s } or null, c: a number for their clothes, k: their height } */
export const CROWD = (() => {
  const out = [], r = rng(4242), add = (d, e, face, pose = "stand", walk = null) => out.push(Object.freeze({ d, e, face, pose, walk, c: r(), k: 0.93 + r() * 0.16, t: r() * 9 }));
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 2 * Math.PI + (r() - 0.5) * 0.12, R = PIT.CROWD + r() * 3.2; if (Math.abs(Math.atan2(Math.sin(a + 2.2), Math.cos(a + 2.2))) < 0.3) continue; add(PIT.d + Math.cos(a) * R, PIT.e + Math.sin(a) * R, a + Math.PI, r() < 0.45 ? "film" : r() < 0.4 ? "cheer" : "stand"); }
  for (let i = 0; i < SHOW.N; i++) { if (r() < 0.75) add(SHOW.FROM + i * SHOW.STEP + 2.4, SHOW.E - 1 + r() * 2.4, Math.PI * (r() < 0.5 ? 0.9 : 0.1) + r(), "stand"); if (r() < 0.6) add(SHOW.FROM + i * SHOW.STEP - 0.6 + r() * 2, SHOW.E - 5.2 - r() * 1.8, Math.PI / 2 + (r() - 0.5), r() < 0.55 ? "film" : "stand"); }
  for (const c of STILL) if (c.kind === "fuel" && r() < 0.8) add(c.d - 0.9, c.e - c.side * 1.35, (-c.side * Math.PI) / 2, "stand");
  for (let i = 0; i < 9; i++) add(STORE.DOOR - 12 + r() * 24, STORE.FRONT - 1.5 - r() * 3, r() * 6.28, r() < 0.3 ? "film" : "stand");
  for (let i = 0; i < 9; i++) { const d = 545 + r() * 140, w = STORE.DOOR - 4 + r() * 8; add(d, 45, Math.PI / 2, "stand", { to: [w, STORE.FRONT - 1], every: 34 + r() * 14 }); }
  return Object.freeze(out);
})();
export const personAt = (p, t) => { if (!p.walk) return p; const T = p.walk.every, x = (((t + p.t * 4) % T) + T) % T / T, out = x < 0.5, f = Math.min(1, (out ? x : 1 - x) / 0.44), dd = p.walk.to[0] - p.d, de = p.walk.to[1] - p.e; return { ...p, d: p.d + dd * f, e: p.e + de * f, face: Math.atan2(de, dd) + (out ? 0 : Math.PI), going: f < 1 }; };

/* THINGS TO LOOK AT from the pumps: what the camera is turned to (d, e and m up), from how far, how high and which way round, and what the page says of it. */
export const SIGHTS = Object.freeze([
  { id: "board", say: "Tonight", line: "Take one on to the next Monte's." },
  { id: "car", say: "The pump", line: "" },
  { id: "pit", say: "The pit", line: "Somebody is always showing off.", at: [PIT.d, PIT.e, 1], back: 25, up: 8.5, from: -2.2 },
  { id: "row", say: "The show row", line: "Crews park here between races.", at: [SHOW.FROM + 40, SHOW.E, 0.8], back: 17, up: 3.2, from: -0.75 },
  { id: "store", say: "The store", line: "Open all night. So is the grill.", at: [STORE.DOOR, STORE.FRONT, 7], back: 28.5, up: -0.5, from: -1.42, turn: 1 },
  { id: "bay", say: "The bay", line: "Tires and looks. Engine work waits for daylight.", at: [BAY.d, BAY.FRONT - 8, 1], back: 10.5, up: 1.7, from: -1.6, turn: 1.1 },
  { id: "desk", say: "The info desk", line: "The moose knows what's up ahead.", at: [STORE.DOOR - 6.6, STORE.FRONT - 12, 3], back: 20, up: 0.3, from: -1.62, turn: 0.7 },
]);
