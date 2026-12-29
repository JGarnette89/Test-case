/* =====================================================================
   BANKED CURVES (Jay, 28 December 2026: "Our road should bank too right? Does it ever", then "Build banked curves"). A real highway tilts into its bends, the inside edge lower than the outside; this road was level from side to side.

   HOW MUCH is a road designer's own table, not a feeling: E, the tilt a 110 km/h highway is given at each radius where 8% is the most allowed (the B.C. supplement to the Transportation Association of Canada's design guide, 2019, table 330;
   Texas DOT's roadway design manual, table 4-7, the AASHTO figures, agrees within half a percent). So the loop's 600 m bends tilt about 7.5%, the forest's swings a little less, a ridge road's tight ones the full 8%, and a straight none.
   (A real straight is also crowned 2% for the rain; that is not drawn.)
   WHERE IT COMES ON: a designer brings the tilt on over 60 to 140 m, two thirds of it before the bend begins, so the road is already tilted when the car turns. The game's cars go twice as fast, so RUN is 160 m, and SIDE_RUN 100 on a
   side road, whose bends are shorter.

   THE TILT IS A HEIGHT ADDED TO THE ROAD'S OWN: `lift(x, y)` m, nothing on the loop's line, up to its left and down to its right in a right-hand bend, the same slope across every lane, both shoulders and the other carriageway, and
   eased back to the land's own level past them. Everything that stands on or beside the road is raised by the lift where it stands (three/bankworld.js), so nothing moves against anything else. THE SIM STAYS FLAT: it drives in metres along and across
   a road, and no contact, gap or lane is any different. What a driver feels is `slope` alone (endless.js, sim/player.js `bank`): the road carries part of the turn for them.
   A side road tilts by its own bends; where it runs beside the highway the two are eased into one another, and where they are one pavement the highway's holds.

   The lift is worked out once for a lap, on a grid of CELL m, and read between its corners; one and the same answer for the road, the paint, the land, the cars and the camera, so none sinks into another.
   Pure: no three, no canvas. Every number [invented, for Jay] unless marked.
   ===================================================================== */
import { LAP, lapAt, uOf, junctions, sectionsLoop, sectionOfRoad, BEND_R, STRAIGHT } from "./sections.js";
import { isSide, kindOf } from "./sideroads.js";
import { windAt } from "./places.js";

/* [radius m, tilt] for 110 km/h, 8% at most [D: the tables named above] */
export const E = Object.freeze([[530, 0.08], [600, 0.0745], [750, 0.067], [1000, 0.057], [1500, 0.044], [2000, 0.036], [4100, 0.02], [Infinity, 0]].map(Object.freeze));
export const MOST = 0.08;
export const RUN = 160, SIDE_RUN = 100, LEAD = 2 / 3;   // m; how much of it comes before the bend [D]
export const CELL = 10;                                  // m [instrument: the tilt is a plane across the road, so between two corners it is exact but for a few mm]
const DU = 4, FLAT_TO = 60, GONE_AT = 250;               // m between the table's entries; m from the loop's line out to which the tilt is one slope, and by which it is gone
const OWN = [16, 62], HOLD = [14, 32], PART = [8, 60];   // m past a side road's pavement its own tilt holds to, and is gone by; the same for the highway against a side road; the gap to the highway over which a side road's tilt comes on
const LEFT = 5.4, LANE = 3.6;

const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/* The tilt for a curvature `k`, 1/m, positive bending right: the right side down by so much a metre. */
export function tiltFor(k) {
  const a = Math.abs(k); if (!(a > 1e-7)) return 0;
  if (a >= 1 / E[0][0]) return Math.sign(k) * MOST;
  let i = 1; while (1 / E[i][0] > a) i++;
  const k0 = 1 / E[i - 1][0], k1 = 1 / E[i][0], f = (k0 - a) / (k0 - k1);
  return Math.sign(k) * (E[i - 1][1] + (E[i][1] - E[i - 1][1]) * f);
}
/* `raw` every DU m, brought on over `run` m with LEAD of it ahead of the bend: the mean of what lies from there back to here, and once more over a quarter of it, so it neither starts nor stops with a jerk. `loops`: its end meets its start. */
function broughtOn(raw, run, loops) {
  const n = raw.length, at = (a, i) => (loops ? a[((i % n) + n) % n] : a[Math.max(0, Math.min(n - 1, i))]);
  const mean = (a, back, ahead) => { const out = new Float64Array(n); let s = 0; for (let j = -back; j <= ahead; j++) s += at(a, j); for (let i = 0; i < n; i++) { out[i] = s / (back + ahead + 1); s += at(a, i + ahead + 1) - at(a, i - back); } return out; };
  const q = Math.round((run * 0.25) / DU / 2), w = Math.round((run * 0.75) / DU);
  return mean(mean(raw, Math.round(w * (1 - LEAD)), Math.round(w * LEAD)), q, q).map((e) => (Math.abs(e) < 1e-9 ? 0 : e));   // level is level: a running sum leaves dust
}
const turnOf = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/* The highway's tilt every DU m round the lap. */
export function tiltsOf(lay) {
  const n = Math.round(LAP / DU), du = LAP / n, raw = new Float64Array(n), H = 6;
  for (let i = 0; i < n; i++) {
    const u = i * du, a = lapAt(u, lay);
    /* the loop's own bend, and the winding's, from the line itself: its sideways place `w` bends it by w'' */
    const w = lay.winds?.length ? (windAt(lay.winds, u + H, LAP) - 2 * windAt(lay.winds, u, LAP) + windAt(lay.winds, u - H, LAP)) / (H * H) : 0;
    raw[i] = tiltFor((a.straight ? 0 : 1 / BEND_R) + w);
  }
  return { n, du, e: broughtOn(raw, RUN, true) };
}

const made = new WeakMap();
/* THE BANK OF A LAP: { lift(x, y), slope(x, y, h): how far the ground falls a metre to the right of heading `h` (radians), at(u): the highway's tilt there, most }, or null for the classic lap and the rounds, which stay level. */
export function bankOf(lay) {
  if (!lay?.places?.length) return null;
  if (made.has(lay)) return made.get(lay);
  const T = tiltsOf(lay), at = (u) => { const x = (((u % LAP) + LAP) % LAP) / T.du, i = Math.floor(x), f = x - i; return T.e[i % T.n] * (1 - f) + T.e[(i + 1) % T.n] * f; };
  const J = junctions(lay).map((j) => ({ u: ((j.u % LAP) + LAP) % LAP, lanes: j.lanes })).sort((a, b) => a.u - b.u), lanesAt = (u) => { let l = J[J.length - 1].lanes; for (const j of J) if (j.u <= u) l = j.lanes; return l; };
  const edge = (u) => -LEFT + LANE * Math.max(lanesAt(u), lanesAt((u + 60) % LAP), lanesAt((u + LAP - 60) % LAP));
  const L = STRAIGHT / 2, x0 = -L - BEND_R - 420, y0 = -BEND_R - 420, nx = Math.ceil((-2 * x0) / CELL) + 1, ny = Math.ceil((-2 * y0) / CELL) + 1, Z = new Float32Array(nx * ny);
  /* where (x, y) is on the highway: m round it and m to the right of its line */
  const wound = (u) => (lay.winds ?? []).some((w) => { const d = (((u - w.at + 80) % LAP) + LAP) % LAP; return d < w.length + 160; });
  const place = (x, y) => {
    let u = uOf(x, y); if (wound(u)) { u = uOf(x, y, lay); const p = lapAt(u, lay); return { u, off: -(x - p.x) * Math.sin(p.h) + (y - p.y) * Math.cos(p.h) }; }
    return { u, off: x >= -L && x <= L ? (y < 0 ? y + BEND_R : BEND_R - y) : BEND_R - Math.hypot(Math.abs(x) - L, y) };
  };
  const main = (e, off) => { const a = Math.abs(off); return -e * Math.sign(off) * Math.min(a, FLAT_TO) * (1 - ease((a - FLAT_TO) / (GONE_AT - FLAT_TO))); };

  /* the side roads, each with its own tilt along it, and the ground about them */
  const D = new Float32Array(nx * ny).fill(Infinity), I = new Int32Array(nx * ny), near = new Map();   // node -> [{ w: how much of the ground there is the side road's, z: its lift }]
  if (lay.sides) for (const r of sectionsLoop(lay).roads) {
    const sec = sectionOfRoad(r.id); if (!isSide(sec)) continue;
    const P = [], pts = r.points; { let owed = 0; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y); while (owed < l) { const f = owed / l; P.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }); owed += DU; } owed -= l; } }
    const n = P.length, half = (kindOf(sec, lay).lanes * LANE) / 2 + 1.2, W = 3, h = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return Math.atan2(b.y - a.y, b.x - a.x); });
    const raw = P.map((p, i) => tiltFor(turnOf(h[Math.max(0, i - W)], h[Math.min(n - 1, i + W)]) / (2 * W * DU))), e = broughtOn(raw, SIDE_RUN, false);
    for (let i = 0; i < n; i++) { const q = place(P[i].x, P[i].y); e[i] *= ease((Math.abs(q.off) - half - edge(q.u) - PART[0]) / (PART[1] - PART[0])); }
    const hit = [], R = half + OWN[1];   // the ground within R of it, each corner with the nearest of its places
    for (let i = 0; i < n; i += 2) {
      const p = P[i];
      for (let j = Math.ceil((p.y - R - y0) / CELL); j <= (p.y + R - y0) / CELL; j++) for (let k = Math.ceil((p.x - R - x0) / CELL); k <= (p.x + R - x0) / CELL; k++) {
        if (j < 0 || k < 0 || j >= ny || k >= nx) continue;
        const dx = x0 + k * CELL - p.x, dy = y0 + j * CELL - p.y, d = dx * dx + dy * dy, v = j * nx + k;
        if (d <= R * R && d < D[v]) { if (D[v] === Infinity) hit.push(v); D[v] = d; I[v] = i; }
      }
    }
    for (const v of hit) {
      const i = I[v], p = P[i], c = Math.cos(h[i]), s = Math.sin(h[i]), dx = x0 + (v % nx) * CELL - p.x, dy = y0 + Math.floor(v / nx) * CELL - p.y, f = Math.max(-1, Math.min(1, (dx * c + dy * s) / DU)), o = Math.max(0, Math.min(n - 1, i + Math.sign(f)));
      const tilt = e[i] + (e[o] - e[i]) * Math.abs(f), w = 1 - ease((Math.sqrt(D[v]) - half - OWN[0]) / (OWN[1] - OWN[0]));
      if (w > 0) { let l = near.get(v); if (!l) near.set(v, l = []); l.push({ w, z: -tilt * (-dx * s + dy * c) }); }
      D[v] = Infinity;
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = j * nx + i, x = x0 + i * CELL, y = y0 + j * CELL, far = x >= -L && x <= L ? Math.abs(Math.abs(y) - BEND_R) > GONE_AT + 130 : false, own = near.get(v);
    if (far && !own) continue;
    const q = place(x, y), z = Math.abs(q.off) < GONE_AT ? main(at(q.u), q.off) : 0;
    if (!own) { Z[v] = z; continue; }
    let free = 1, W = 0, S = 0; for (const o of own) { free *= 1 - o.w; W += o.w; S += o.w * o.z; }
    const side = (1 - free) * ease((q.off - edge(q.u) - HOLD[0]) / (HOLD[1] - HOLD[0]));   // what is the highway's pavement, or hard by it, is the highway's
    Z[v] = z * (1 - side) + (S / W) * side;
  }
  const lift = (x, y) => {
    const a = (x - x0) / CELL, b = (y - y0) / CELL, i = Math.floor(a), j = Math.floor(b); if (!(i >= 0 && j >= 0 && i + 1 < nx && j + 1 < ny)) return 0;
    const f = a - i, g = b - j, v = j * nx + i; return (Z[v] * (1 - f) + Z[v + 1] * f) * (1 - g) + (Z[v + nx] * (1 - f) + Z[v + nx + 1] * f) * g;
  };
  const slope = (x, y, h, d = 3) => { const sx = -Math.sin(h) * d, sy = Math.cos(h) * d; return (lift(x - sx, y - sy) - lift(x + sx, y + sy)) / (2 * d); };
  const out = Object.freeze({ lift, slope, at, edge, most: MOST });
  made.set(lay, out);
  return out;
}
