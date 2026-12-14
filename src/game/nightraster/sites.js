/* =====================================================================
   NIGHT RASTER's ROADSIDE, WHERE THINGS GO, pure (no three), so a check reads it on the real Endless loop in Node:
     the cat's eyes, one every RASTER.catEyeEvery m on every lane line;
     the reflectors, one every RASTER.reflectorEvery m just inside each edge of the road: amber on the left edge (a one-way road's median side, where its yellow line is), red on the right;
     the lights on the land: farms scattered, and small towns as grids of sodium street lights, none within LIGHT_CLEAR m of a road.
   Roads are the scene's own (apps/MapRoad.jsx sceneFor): { pts, left, right, laneLines, oneWay } in the sim's metres.
   ===================================================================== */
import { RASTER } from "./palette.js";
import { stream } from "./backdrop.js";

const EDGE_IN = 0.3;      // m inside the road's edge, a reflector's place [invented]
const LIGHT_CLEAR = 45;   // m from any road point, the nearest a land light stands [invented: clear of the verge the low camera sees]
const MARGIN = 380;       // m beyond the roads' extent that lights reach (world.js's ground plane goes 400) [instrument]

/* Points every `every` m along a run of points, the first `first` m in. Each { x, y, z }. */
export function alongLine(pts, every, first = every / 2) {
  const out = [];
  let acc = 0, next = first;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y);
    while (L > 0 && next <= acc + L) { const t = (next - acc) / L; out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * t }); next += every; }
    acc += L;
  }
  return out;
}
/* A line with gaps (undefined points) as its unbroken runs. */
const runs = (line) => { const out = []; let cur = []; for (const q of line ?? []) { if (q) cur.push(q); else { if (cur.length > 1) out.push(cur); cur = []; } } if (cur.length > 1) out.push(cur); return out; };

export function roadMarks(roads) {
  const eyes = [], amber = [], red = [];
  for (const road of roads) {
    for (const line of road.laneLines ?? []) for (const run of runs(line)) eyes.push(...alongLine(run, RASTER.catEyeEvery));
    const inset = (side) => (side ?? []).map((q, i) => { const c = road.pts?.[i]; if (!q || !c) return undefined; const dx = c.x - q.x, dy = c.y - q.y, l = Math.hypot(dx, dy) || 1; return { x: q.x + (dx / l) * EDGE_IN, y: q.y + (dy / l) * EDGE_IN, z: q.z ?? 0 }; });
    for (const run of runs(inset(road.left))) (road.oneWay ? amber : red).push(...alongLine(run, RASTER.reflectorEvery));
    for (const run of runs(inset(road.right))) red.push(...alongLine(run, RASTER.reflectorEvery));
  }
  return { eyes, amber, red };
}

/* The lights on the land, seeded: { farms, streets }, each a list of { x, y }. */
export function landLights(roads, seed = 3) {
  const r = stream(seed), CELL = 50, near = new Map();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const road of roads) for (const q of [...(road.left ?? []), ...(road.right ?? []), ...(road.pts ?? [])]) {
    if (!q) continue;
    x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
    const k = `${Math.floor(q.x / CELL)},${Math.floor(q.y / CELL)}`;
    if (!near.has(k)) near.set(k, []);
    near.get(k).push(q);
  }
  if (!isFinite(x0)) return { farms: [], streets: [] };
  const clear = (x, y) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of near.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(q.x - x, q.y - y) < LIGHT_CLEAR) return false;
    return true;
  };
  const pick = () => ({ x: x0 - MARGIN + r() * (x1 - x0 + 2 * MARGIN), y: y0 - MARGIN + r() * (y1 - y0 + 2 * MARGIN) });
  const farms = [], streets = [], nStreets = Math.round(RASTER.lights * 0.6), nFarms = RASTER.lights - nStreets;
  /* the towns: a grid of street lights 24 m apart, 3 to 6 a side, turned to a random angle */
  for (let tries = 0; streets.length < nStreets && tries < 200; tries++) {
    const c = pick(), n = 3 + Math.floor(r() * 4), a = r() * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const u = (i - (n - 1) / 2) * 24, v = (j - (n - 1) / 2) * 24, x = c.x + u * ca - v * sa, y = c.y + u * sa + v * ca;
      if (streets.length < nStreets && clear(x, y)) streets.push({ x, y });
    }
  }
  for (let tries = 0; farms.length < nFarms && tries < nFarms * 20; tries++) { const q = pick(); if (clear(q.x, q.y)) farms.push(q); }
  return { farms, streets };
}
