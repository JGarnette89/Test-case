/* =====================================================================
   THE STATIC WORLD IN 3D (WORK-game-slice16 section 1): built once per scene from the scene's own geometry -- the road ribbons, the junction surfaces, the
   paint, the sidewalks and their curbs, the corner returns, the buildings, the bus stops and the signs -- and nothing the map does not hold, but grass and
   trees on ground it leaves empty. Every mesh is built in code; no model and no image file. The sim's (x, y, z) is Three's (x, z, y).

   `sc` is { roads: [{ road }], junctions, sidewalks, stops, props } as sceneFor (apps/MapRoad.jsx) makes them. Nothing here writes to any of it.
   Built without a document (a check in Node) the same graph is made with flat colours: textures.js answers null.
   ===================================================================== */
import { stationRoads } from "../station.js";
import { padBeds } from "../lot.js";
import * as THREE from "three";
import { cornersOf } from "../../iso/gamelook.js";
import { lightAt, arrowAt, movementLight } from "../../sim/signal.js";
import { signalMast } from "./signals.js";
import * as TX from "./textures.js";
import { buildSurroundings, danglingEnds, CONT_LEN } from "./surroundings.js";
import { newSite } from "./site.js";
import { buildPlaces, tintLand } from "./places.js";
import { shadeRoads } from "./tunnel.js";
import { HALF_LEN as POT_LEN, HALF_WID as POT_WID } from "../potholes.js";
import { WEAR, PAVE, wornRoad, wornPaint, wornLand, wornThing, wornSign, wayTheRoads } from "./wear.js";
import { LAP } from "../sections.js";
import { isSide } from "../sideroads.js";
import { LEFT, OTHER } from "./site.js";

export const CURB_H = 0.15;             // sidewalks are raised 0.15 m with a curb face [the spec's]
const Y_JUNCTION = 0.012, Y_PAINT = 0.024;   // layers above the road, against z-fighting [instrument]
const UP = [0, 0, 1];

/* ---- a geometry built from flat pieces, with explicit normals (the pieces are double-sided, so winding does not matter) ---- */
export class Buf {
  constructor(uvScale = 0) { this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.us = uvScale; }
  vert(p, n) { const i = this.pos.length / 3; this.pos.push(p.x, p.z ?? 0, p.y); this.nor.push(n[0], n[2], n[1]); this.uv.push(p.x * this.us, p.y * this.us); return i; }
  /* Each triangle is wound so that its geometric normal agrees with the one given: the pieces are double-sided, and a back face is lit with its normal turned round (so a road wound the wrong way was lit from below and black). */
  poly(pts, n = UP) {
    const f = pts.map((p) => this.vert(p, n)), P = this.pos, N = [n[0], n[2], n[1]];
    for (let i = 1; i + 1 < f.length; i++) {
      const a = f[0] * 3, b = f[i] * 3, c = f[i + 1] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
      if (gx * N[0] + gy * N[1] + gz * N[2] >= 0) this.idx.push(f[0], f[i], f[i + 1]); else this.idx.push(f[0], f[i + 1], f[i]);
    }
  }
  /* A flat strip along a segment, `w` wide, at height z above the segment's own. */
  line(a, b, w, lift, n = UP) {
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
    if (l < 1e-6) return;
    const nx = (-dy / l) * (w / 2), ny = (dx / l) * (w / 2);
    this.poly([{ x: a.x + nx, y: a.y + ny, z: (a.z ?? 0) + lift }, { x: b.x + nx, y: b.y + ny, z: (b.z ?? 0) + lift }, { x: b.x - nx, y: b.y - ny, z: (b.z ?? 0) + lift }, { x: a.x - nx, y: a.y - ny, z: (a.z ?? 0) + lift }], n);
  }
  get count() { return this.idx.length / 3; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}
const centroid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length, z: pts.reduce((s, p) => s + (p.z ?? 0), 0) / pts.length });
/* A convex surface as a fan round its centroid, so a mildly star-shaped one still fills. */
const fanOf = (buf, pts, lift) => { const c = centroid(pts), L = (p) => ({ x: p.x, y: p.y, z: (p.z ?? 0) + lift }); const ring = pts.map(L), mid = L(c); for (let i = 0; i < ring.length; i++) buf.poly([mid, ring[i], ring[(i + 1) % ring.length]]); };
const hash = (x, y) => { let h = (Math.imul(Math.round(x * 7), 73856093) ^ Math.imul(Math.round(y * 7), 19349663)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return h; };
const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, ...o });
export const LENS_ON = { red: 0xff3b2b, amber: 0xffb21c, green: 0x2fff8a }, LENS_OFF = 0.04;
export const SIGNAL_LINE = { red: 0xff3b30, amber: 0xffa600, green: 0x2fd468 };   // a signal's stop line, in its light (draw.js LINE_LIT)

/* THE LAND UNDER A ROAD THAT RISES AND DIPS (the hills, Jay 18 December 2026). A map with every road level keeps the one flat plane it always had (null here). Otherwise the land is
   map/load.js groundFor's (the scene's `ground`: the smoothest surface that meets every road's centreline), with a ROAD BED stamped over it: flat at the road's own height across the
   road and BED_EDGE m past its edge, then easing to the land over VERGE m, so the land never shows through a lane on a dip (groundFor pins only the nodes nearest the centreline, and on a
   dip the nodes beside the road would sit above the road's outer lanes) and a road on a crest stands on an embankment, not in the air. [invented: every number here, for the look.]
   Returns { at(x, y), x0, y0, cell, nx, ny, h } over the box `b`, the grid's corners on the scene's own 20 m grid when it has one. */
export const LAND_CELL = 20, VERGE = 40, BED_EDGE = 8, LAND_DROP = 0.6, CONT_VERGE = 160, END_ON = 12;   // END_ON: m past a road's end its grade is carried on: a side road (sideroads.js) ends beside the highway it joins, whose own line is farther away, and on an 8% grade the land there stood 0.5 m high
// LAND_DROP:   // [instrument: rendering the 8% dips, 18 December] at 8 cm the grass showed through the road in a tight dip (the land's 20 m grid cut across it stood 15 cm over the outer lanes); at 60 cm it stays 37 cm under (verify-hills section 5)
export function landOf(sc, roads, b, shape = null) {   // `shape`: a place's own land over the beds (three/site.js)
  if (!roads.some((r) => (r.pts ?? []).some((q) => Math.abs(q.z ?? 0) > 0.05))) return null;
  const cell = LAND_CELL, base = typeof sc.ground === "function" ? sc.ground : () => 0;
  const x0 = Math.floor(b.x0 / cell) * cell, y0 = Math.floor(b.y0 / cell) * cell;
  const nx = Math.ceil((b.x1 - x0) / cell) + 1, ny = Math.ceil((b.y1 - y0) / cell) + 1;
  const h = new Float64Array(nx * ny), wt = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = base(x0 + i * cell, y0 + j * cell);
  const bed = new Float64Array(nx * ny), near = new Float64Array(nx * ny).fill(Infinity);
  for (const r of roads) {
    const pts = r.pts ?? [], verge = r.verge ?? VERGE;
    pts.forEach((c, k) => {
      const l = r.left?.[k], rr = r.right?.[k], half = Math.max(l ? Math.hypot(l.x - c.x, l.y - c.y) : 3.6, rr ? Math.hypot(rr.x - c.x, rr.y - c.y) : 3.6);
      const p = pts[Math.max(0, k - 1)], q = pts[Math.min(pts.length - 1, k + 1)], run = Math.hypot(q.x - p.x, q.y - p.y) || 1, tx = (q.x - p.x) / run, ty = (q.y - p.y) / run, g = ((q.z ?? 0) - (p.z ?? 0)) / run, gap = k > 0 && k < pts.length - 1 ? run / 4 : END_ON;
      const reach = half + BED_EDGE + verge, i0 = Math.max(0, Math.floor((c.x - reach - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((c.x + reach - x0) / cell));
      const j0 = Math.max(0, Math.floor((c.y - reach - y0) / cell)), j1 = Math.min(ny - 1, Math.ceil((c.y + reach - y0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(x0 + i * cell - c.x, y0 + j * cell - c.y), over = d - half - BED_EDGE;
        const w = over <= 0 ? 1 : over >= verge ? 0 : 1 - (over / verge) ** 2 * (3 - 2 * over / verge);   // smoothstep down over the verge
        const v = j * nx + i;
        if (w > wt[v] || (w === wt[v] && d < near[v])) { const t = Math.max(-gap, Math.min(gap, (x0 + i * cell - c.x) * tx + (y0 + j * cell - c.y) * ty)); wt[v] = w; bed[v] = (c.z ?? 0) + g * t; near[v] = d; }   // the road's height level with the node: the nearest centreline point's, and the grade from there (without it a node on an 8% grade was up to 0.16 m high)
      }
    });
  }
  for (let v = 0; v < h.length; v++) if (wt[v] > 0) h[v] += (bed[v] - h[v]) * wt[v];
  shape?.(h, nx, ny, (i) => x0 + i * cell, (j) => y0 + j * cell);
  const node = (i, j) => h[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const at = (x, y) => {
    const u = (x - x0) / cell, v = (y - y0) / cell, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
    return (node(i, j) * (1 - fx) + node(i + 1, j) * fx) * (1 - fy) + (node(i, j + 1) * (1 - fx) + node(i + 1, j + 1) * fx) * fy;
  };
  /* the drawn land's own height: the ground mesh's two triangles a cell (three's PlaneGeometry splits each from node (i, j + 1) to (i + 1, j)), LAND_DROP under the land */
  const drawn = (x, y) => {
    const u = (x - x0) / cell, v = (y - y0) / cell, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
    const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1);
    return (fx + fy <= 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy)) - LAND_DROP;
  };
  return { at, drawn, x0, y0, cell, nx, ny, h };
}

/* WHERE A THING STANDS (Jay, 23 December 2026: "I had one wreck disappear under the road, on a hill"): the height under a wreck or a thrown part at (x, y). On a road, or between two of its points, it is the road's own drawn height,
   level with the spot: the land under a road is only near it (its 20 m grid was up to 0.26 m under the outer lanes of the climbs, and where the land falls away beside the road, metres). Past the road's edge it eases to the
   drawn land over STAND_EASE m. Where the ground beside the road is far under it (a deck, a wall), a wreck stays at the road's height (`held`: whatever stands at the edge stops it) and a loose part falls.
   Where two roads are under it, the higher. */
export const STAND_EASE = 3, STAND_REACH = 30, STAND_DROP = [1.5, 3];   // m; m; m of drop from which a wreck begins to be held, and is wholly [invented]
export function standOn(roads, drawn) {
  const bin = 40, bins = new Map(), key = (i, j) => i * 100003 + j;
  for (const r of roads) {
    const pts = r.pts ?? [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); if (!(len > 0)) continue;
      const away = (q, c) => (q ? Math.hypot(q.x - c.x, q.y - c.y) : 3.6), s = { x: a.x, y: a.y, tx: dx / len, ty: dy / len, len, za: a.z ?? 0, zb: b.z ?? 0, la: away(r.left?.[k], a), lb: away(r.left?.[k + 1], b), ra: away(r.right?.[k], a), rb: away(r.right?.[k + 1], b) };
      const m = Math.max(s.la, s.lb, s.ra, s.rb) + STAND_REACH;
      for (let i = Math.floor((Math.min(a.x, b.x) - m) / bin); i <= Math.floor((Math.max(a.x, b.x) + m) / bin); i++) for (let j = Math.floor((Math.min(a.y, b.y) - m) / bin); j <= Math.floor((Math.max(a.y, b.y) + m) / bin); j++) { const c = key(i, j); let l = bins.get(c); if (!l) bins.set(c, l = []); l.push(s); }
    }
  }
  return (x, y, held = true) => {
    let over = Infinity, z = 0;
    for (const s of bins.get(key(Math.floor(x / bin), Math.floor(y / bin))) ?? []) {
      const px = x - s.x, py = y - s.y, along = px * s.tx + py * s.ty, off = py * s.tx - px * s.ty, t = Math.max(0, Math.min(1, along / s.len));   // `off` is to the right of the way the road runs
      const o = Math.max(0, off >= 0 ? off - (s.ra + (s.rb - s.ra) * t) : -off - (s.la + (s.lb - s.la) * t), Math.abs(along - t * s.len)), h = s.za + (s.zb - s.za) * t;
      if (o < over - 1e-6 || (o <= over + 1e-6 && h > z)) { over = Math.min(o, over); z = h; }
    }
    const land = drawn(x, y);
    if (over >= STAND_REACH) return land;
    const w = Math.min(1, over / STAND_EASE), hold = held ? Math.max(0, Math.min(1, (z - land - STAND_DROP[0]) / (STAND_DROP[1] - STAND_DROP[0]))) : 0;
    return z + (land - z) * w * (1 - hold);
  };
}

/* POTHOLES (game/potholes.js; Jay, 18 December): each a dark hole in a broken grey rim, an ellipse POT_LEN along the road by POT_WID across, lying on the road at its grade POT_LIFT over its surface (the road's
   own lines lie 0.012 and 0.024 over it) and drawn in front of it by the depth test's offset. One mesh for all of them. Answers how many. */
export const POT_LIFT = 0.045, POT_SEGS = 18, POT_INNER = 0.72;   // [invented, for the look; POT_LIFT clear of the road's top line at 0.024 even where the road bends up under it]
function potholesOf(list, add) {
  if (!list.length) return 0;
  const pos = [], col = [], rim = new THREE.Color(0xb9b2a4), hole = new THREE.Color(0x0c0c0e);
  for (const p of list) {
    const c = Math.cos(p.h), sn = Math.sin(p.h), g = p.g ?? 0;
    const at = (k, th, lift) => { const a = POT_LEN * k * Math.cos(th) * (1 + 0.12 * Math.sin(3 * th + p.s)), b = POT_WID * k * Math.sin(th) * (1 + 0.1 * Math.cos(5 * th + p.s)); return [p.x + a * c - b * sn, p.z + g * a + lift, p.y + a * sn + b * c]; };   // a ragged edge, the same every time
    for (let i = 0; i < POT_SEGS; i++) {
      const t0 = (i / POT_SEGS) * Math.PI * 2, t1 = ((i + 1) / POT_SEGS) * Math.PI * 2;
      for (const [k0, k1, colr, lift] of [[POT_INNER, 1, rim, POT_LIFT], [0, POT_INNER, hole, POT_LIFT + 0.002]]) {
        const A = at(k0, t0, lift), B = at(k1, t0, lift), C = at(k1, t1, lift), D = at(k0, t1, lift);
        for (const v of k0 === 0 ? [A, C, B] : [A, B, C, A, C, D]) { pos.push(...v); col.push(colr.r, colr.g, colr.b); }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  m.receiveShadow = true; m.userData = { kind: "pothole", n: list.length };
  add(m);
  return list.length;
}

/* WORK ZONES (game/sections.js ZONES; Jay, 20 December: "Build construction zones"): on each zone's roads, the closed lane's pavement beside the open road where the road has narrowed (measured between the lanes' own edges, `edgeL` / `edgeR`, so a shoulder is no lane) (its own
   asphalt, so it looks coned off and not gone), orange and white barrels along the open road's edge every BARREL_EVERY m from where the closing lane starts to narrow, and the signs: ROAD WORK
   ahead SIGN_BEFORE m before the zone, its limit LIMIT_AFTER m into it where the limit starts, RIGHT LANE CLOSED CLOSED_BEFORE m before the lane starts to narrow, and END ROAD WORK where the lane opens again. Answers { barrels, signs, zones }. */
export const BARREL_EVERY = 12, BARREL_OUT = 0.45, BARREL_R = 0.32, BARREL_H = 1.0, SIGN_BEFORE = 150, LIMIT_AFTER = 20, CLOSED_BEFORE = 300;   // m [invented, for the look]
function zonesDrawn(zones, roads, mat, add, S_ASPH) {
  const out = { barrels: 0, signs: 0, zones: zones.length };
  if (!zones.length) return out;
  const byId = new Map(roads.map((r) => [r.id, r])), spots = [], pos = [], uv = [];
  const LANE_W = 3.6;
  for (const z of zones) {
    const full = (z.lanes + 1) * LANE_W;
    let since = Infinity;
    for (const id of z.roads) {
      const r = byId.get(id); if (!r) continue;
      for (let i = 0; i < r.pts.length; i++) {
        const L = r.edgeL?.[i] ?? r.left[i], R = r.edgeR?.[i] ?? r.right[i], w = Math.hypot(R.x - L.x, R.y - L.y), ax = (R.x - L.x) / w, ay = (R.y - L.y) / w, gap = full - w, zz = r.pts[i].z ?? 0;
        if (i > 0 && gap > 0.05) {   // the closed lane's pavement, R out to the full width, as a quad from the point before
          const L0 = r.edgeL?.[i - 1] ?? r.left[i - 1], R0 = r.edgeR?.[i - 1] ?? r.right[i - 1], w0 = Math.hypot(R0.x - L0.x, R0.y - L0.y), bx = (R0.x - L0.x) / w0, by = (R0.y - L0.y) / w0, z0 = r.pts[i - 1].z ?? 0;
          const ra = R0.z ?? z0, rb = R.z ?? zz, A = [R0.x, ra, R0.y], B = [L0.x + bx * full, ra, L0.y + by * full], C = [L.x + ax * full, rb, L.y + ay * full], D = [R.x, rb, R.y];   // at the road's own height, sharing its edge: a lift shows as dots along it in the Night Raster outline
          for (const v of [A, B, C, A, C, D]) { pos.push(...v); uv.push(v[0] * S_ASPH, v[2] * S_ASPH); }
        }
        const s = r.at[i];   // the barrels close together along the taper, BARREL_EVERY apart after it
        if (gap > 0.3 && (since === Infinity || s - since >= (gap < LANE_W - 0.1 ? 4 : BARREL_EVERY) || s < since)) { spots.push({ x: R.x + ax * BARREL_OUT, y: R.y + ay * BARREL_OUT, z: zz }); since = s; }
      }
      since = since === Infinity ? Infinity : -Infinity;
    }
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat.asphalt); m.receiveShadow = true; m.userData = { kind: "work-lane" }; add(m);
  }
  if (spots.length) {
    const body = new THREE.InstancedMesh(new THREE.CylinderGeometry(BARREL_R * 0.9, BARREL_R, BARREL_H, 10), new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: 0.6 }), spots.length);
    const band = new THREE.InstancedMesh(new THREE.CylinderGeometry(BARREL_R * 0.97, BARREL_R * 0.97, 0.18, 10), new THREE.MeshStandardMaterial({ color: 0xf4f4ee, roughness: 0.5, emissive: 0x333333 }), spots.length * 2);
    const M = new THREE.Matrix4();
    spots.forEach((p, i) => {
      body.setMatrixAt(i, M.makeTranslation(p.x, p.z + BARREL_H / 2, p.y));
      band.setMatrixAt(2 * i, M.makeTranslation(p.x, p.z + BARREL_H * 0.42, p.y)); band.setMatrixAt(2 * i + 1, M.makeTranslation(p.x, p.z + BARREL_H * 0.72, p.y));
    });
    body.castShadow = true; body.userData = { kind: "barrels", n: spots.length, at: spots }; band.userData = { kind: "barrel-bands" };
    add(body); add(band); out.barrels = spots.length;
  }
  /* the signs, at the right of the road, facing the traffic */
  const signAt = (u, lines, speed) => {
    const hit = zoneRoadAt(byId, zones[0].along ?? [], u);
    if (!hit) return;
    const { x, y, z, h, right } = hit, sx = right.x + Math.cos(h + Math.PI / 2) * 1.6, sy = right.y + Math.sin(h + Math.PI / 2) * 1.6, top = 2.6;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, top, 8), mat.post); post.position.set(sx, z + top / 2, sy); add(post);
    const t = speed ? TX.faceTexture("speed-limit", { kmh: speed }) : TX.workSign(lines), size = speed ? 1.4 : 1.9;
    const fm = t ? new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: speed ? 0xf4f4ee : 0xff7a12, side: THREE.DoubleSide });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(size, speed ? size * (TX.FACE_H / TX.FACE_W) : size), fm);
    pl.position.set(sx - Math.cos(h) * 0.06, z + top - size / 2 + 0.3, sy - Math.sin(h) * 0.06); pl.rotation.y = Math.atan2(-Math.cos(h), -Math.sin(h));
    pl.userData = { kind: "work-sign", text: speed ? String(speed) : lines.join(" ") }; add(pl); out.signs++;
  };
  for (const z of zones) {
    const shut = z.u0 + z.open;   // where the closed lane starts to narrow
    signAt(z.u0 - SIGN_BEFORE, ["ROAD", "WORK", "AHEAD"]);
    signAt(z.u0 + LIMIT_AFTER, null, z.kmh);   // where the limit starts (the zone's roads post it)
    signAt(shut - CLOSED_BEFORE, ["RIGHT", "LANE", "CLOSED"]);
    signAt(z.u1 + 20, ["END", "ROAD", "WORK"]);
  }
  return out;
}
/* Where u is on the loop: the point of the road there and its right edge, from the table [{ id, u0 }]. */
function zoneRoadAt(byId, table, u) {
  for (let k = table.length - 1; k >= 0; k--) {
    if (table[k].u0 > u) continue;
    const r = byId.get(table[k].id); if (!r) return null;
    const s = u - table[k].u0; let i = 1; while (i < r.at.length - 1 && r.at[i] < s) i++;
    const a = r.pts[i - 1], b = r.pts[i];
    return { x: a.x, y: a.y, z: a.z ?? 0, h: Math.atan2(b.y - a.y, b.x - a.x), right: r.right[i - 1] };
  }
  return null;
}

/* THE SIDE ROADS' BIG SIGNS (game/sideroads.js bigSigns): each a green board on a post at the road's right edge, held out over the lane that leaves, facing the
   traffic, lit by nothing but itself so it reads at night. Answers how many. */
export const BOARD_W = 9, BOARD_H = 4.5, BOARD_UP = 5.6, POST_OUT = 1.6;   // m [invented, for the look: over a truck's 4 m, and wide enough to read from about 80 m on a phone]
function bigSignsDrawn(list, mat, add) {
  for (const q of list) {
    const c = Math.cos(q.h), s = Math.sin(q.h), at = (r) => ({ x: q.x - s * r, y: q.y + c * r }), P = at(POST_OUT), top = BOARD_UP + BOARD_H;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, top, 10), mat.pole); post.position.set(P.x, q.z + top / 2, P.y); post.castShadow = true; if (!q.left) add(post);
    const B = at(POST_OUT - BOARD_W / 2 - (q.left ?? 0) * (BOARD_W + 0.4)), t = TX.bigSign(q.lines, q.pay);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_H), t ? new THREE.MeshBasicMaterial({ map: t }) : std({ color: 0x0b6b3a }));
    const back = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, BOARD_H, 0.15), mat.pole);
    for (const [m, d] of [[face, 0.36], [back, 0.25]]) { m.position.set(B.x - c * d, q.z + BOARD_UP + BOARD_H / 2, B.y - s * d); m.rotation.y = Math.atan2(-c, -s); add(m); }
    face.userData = { kind: "big-sign", text: q.lines.join(" "), d: q.d, panel: { lines: q.lines, pay: q.pay, at: [P.x, q.z + BOARD_UP, P.y], side: 1, over: q.left ? 1 : 0 } };   // `panel`: for a look that draws its own (sixteen/sprites.js): it hangs from the post, one of a pair over the other
    back.userData = { kind: "big-sign-back" };
  }
  return list.length;
}

export function buildWorld(sc, opts = {}) {
  const group = new THREE.Group(), world = { group, roads: [], junctions: [], heads: [], sigLines: [], sidewalks: [], props: [], trees: [], signs: [], stats: {} };
  const texAsphalt = TX.asphalt(), texConcrete = TX.concrete(), texGrass = TX.grass();
  const mat = {
    asphalt: std({ color: texAsphalt ? 0xffffff : 0x3c3f45, map: texAsphalt, roughness: 0.92 }),
    walk: std({ color: texConcrete ? 0xffffff : 0xb8b4ab, map: texConcrete }),
    curb: std({ color: 0xd2cec4 }),
    ground: std({ color: texGrass ? 0xffffff : 0x56743a, map: texGrass, roughness: 1 }),
    white: std({ color: 0xeeeeea, roughness: 0.6 }),
    yellow: std({ color: 0xf0c23a, roughness: 0.6 }),
    pole: std({ color: 0x8a9097, metalness: 0.55, roughness: 0.45 }),
    housing: std({ color: 0x17181b, roughness: 0.5 }),
    post: std({ color: 0x9a9da3, metalness: 0.3, roughness: 0.5 }),
    trunk: std({ color: 0x5a4130, flatShading: true }),
    cyan: new THREE.MeshBasicMaterial({ color: 0x3fd0ff }),
  };
  world.materials = mat;
  const add = (o, parent = group) => { parent.add(o); return o; };
  const mesh = (geo, m, { cast = false, recv = true, kind, data } = {}) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = recv; o.userData = { kind, ...data }; return o; };
  const roads = (sc.roads ?? []).map((r) => r.road ?? r), junctions = sc.junctions ?? [], sidewalks = sc.sidewalks ?? [], props = sc.props ?? [], stops = sc.stops ?? [];

  /* ---- the extent: every road point and building, plus a margin the camera can sweep ---- */
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, zLow = 0;
  for (const r of roads) for (const q of [...r.left, ...r.right]) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; zLow = Math.min(zLow, q.z ?? 0); }
  if (!isFinite(x0)) { x0 = y0 = -50; x1 = y1 = 50; }
  const MARGIN = 400;
  /* A road that goes on past the map's edge (surroundings.js continuations, dead level from the end's height) has its bed too, with a wider verge: on the climbs a ramp ends tens of metres over or under the land beyond it, and
     the road it goes on as hung in the air or ran underground */
  const beds = roads.some((r) => r.pts.some((q) => Math.abs(q.z ?? 0) > 0.05)) ? danglingEnds(roads, junctions).map((e) => {
    const l = e.road.left?.[e.index], r = e.road.right?.[e.index], pts = Array.from({ length: CONT_LEN / 10 }, (_, i) => ({ x: e.x + e.dx * 10 * (i + 1), y: e.y + e.dy * 10 * (i + 1), z: e.z }));
    const on = (q) => (q ? pts.map((p) => ({ x: p.x + q.x - e.x, y: p.y + q.y - e.y })) : undefined);
    return { pts, left: on(l), right: on(r), verge: CONT_VERGE };
  }) : [];
  /* THE PLACES (game/places.js; Jay, 23 December: "fill in the surrounding area with varying environment"): only where the screen gives the lap (`sc.lay`, the low camera's) and it has them */
  const site = sc.lay?.places?.length ? newSite(sc.tall ? { ...sc.lay, tunnels: [] } : sc.lay, roads, junctions) : null;
  for (const id of stationRoads(sc.lay)) { const r = roads.find((q) => String(q.id) === id); if (r) beds.push(...padBeds(r)); }   // THE TRAVEL CENTER'S PAD (gas.js) is level ground
  const land = landOf(sc, [...roads, ...beds], { x0: x0 - MARGIN, y0: y0 - MARGIN, x1: x1 + MARGIN, y1: y1 + MARGIN }, site?.shape);
  world.groundAt = land ? (site ? (x, y) => site.surface(x, y, land.at) : land.at) : () => zLow; world.held = site && land ? site.held : null; world.land = !!land; world.landAt = land?.drawn ?? null; world.standAt = land ? standOn(roads, site ? (x, y) => site.surface(x, y, land.drawn) : land.drawn) : null;
  if (land) {
    /* THE LAND FOLLOWS THE ROAD (the hills, Jay 18 December): a ground mesh with a corner on every node of landOf's grid, LAND_DROP under its height so the road stays on top */
    const { nx, ny, cell, h } = land, W = (nx - 1) * cell, D = (ny - 1) * cell, g = new THREE.PlaneGeometry(W, D, nx - 1, ny - 1); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, u = g.attributes.uv;
    /* PlaneGeometry's vertices run row by row from its -z (the sim's -y) edge after the turn, x from -W/2: vertex (i, j) is node (i, j) */
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = j * nx + i; pos.setY(v, h[v] - LAND_DROP); u.setXY(v, (i * cell) / 4, ((ny - 1 - j) * cell) / 4); }
    g.computeVertexNormals();
    const m = add(mesh(g, mat.ground, { kind: "ground" })); m.position.set(land.x0 + W / 2, 0, land.y0 + D / 2);
    if (site) world.tintLand = tintLand(site, land, m);
  } else { const g = new THREE.PlaneGeometry(x1 - x0 + 2 * MARGIN, y1 - y0 + 2 * MARGIN); g.rotateX(-Math.PI / 2);
    const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * (x1 - x0 + 2 * MARGIN) / 4, u.getY(i) * (y1 - y0 + 2 * MARGIN) / 4);
    const m = add(mesh(g, mat.ground, { kind: "ground" })); m.position.set((x0 + x1) / 2, zLow - 0.05, (y0 + y1) / 2); }
  /* the textures tile by world metres: asphalt every 9 m, concrete every 3, grass every 4 */
  const S_ASPH = 1 / 9, S_WALK = 1 / 3;

  /* ---- road ribbons: one mesh a road, a quad a segment ---- */
  const white = new Buf(), yellow = new Buf();
  for (const road of roads) {
    const { pts, left, right } = road, b = new Buf(S_ASPH);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = left[i], c = left[i + 1], d = right[i + 1], e = right[i];
      if (a && c && d && e) b.poly([a, c, d, e]);
      /* THE PAINT, as iso/draw.js lays it: the edges; a centre line by kind (solid double yellow on an arterial or highway, broken yellow on a collector, none on a residential street or a one-way); the lane lines between lanes going the same way. */
      if (!(a && c && d && e)) continue;
      const inset = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; return { x: p.x + (dx / l) * 0.12, y: p.y + (dy / l) * 0.12, z: p.z }; };
      const edge = (p, q, ctr, buf) => buf.line(inset(p, ctr[0]), inset(q, ctr[1]), 0.15, Y_PAINT);
      const mid = road.centre ?? pts;
      /* a road with a shoulder (map/load.js) has its white and yellow edges where the lanes end (`edgeR`, `edgeL`), and the shoulder's asphalt beyond them */
      if (road.oneWay) { edge(road.edgeR?.[i] ?? e, road.edgeR?.[i + 1] ?? d, [pts[i], pts[i + 1]], white); edge(road.edgeL?.[i] ?? a, road.edgeL?.[i + 1] ?? c, [pts[i], pts[i + 1]], yellow); }
      else {
        edge(a, c, [pts[i], pts[i + 1]], white); edge(e, d, [pts[i], pts[i + 1]], white);
        if (road.kind === "arterial" || road.kind === "highway") {
          const p0 = mid[i], p1 = mid[i + 1], len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1, ox = (-(p1.y - p0.y) / len) * 0.14, oy = ((p1.x - p0.x) / len) * 0.14;
          for (const s of [-1, 1]) yellow.line({ x: p0.x + s * ox, y: p0.y + s * oy, z: p0.z }, { x: p1.x + s * ox, y: p1.y + s * oy, z: p1.z }, 0.12, Y_PAINT);
        } else if (road.kind !== "residential" && i % 3 !== 2) yellow.line(mid[i], mid[i + 1], 0.15, Y_PAINT);
      }
      if (road.laneLines && i % 2 === 0) for (const line of road.laneLines) if (line[i] && line[i + 1]) white.line(line[i], line[i + 1], 0.12, Y_PAINT);
    }
    world.roads.push(add(mesh(b.geometry(), mat.asphalt, { kind: "road", data: { id: road.id, segments: Math.max(0, pts.length - 1), triangles: b.count } })));
  }

  /* ---- junction surfaces, their painted lines, the lane arrows ---- */
  const dyn = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  for (const j of junctions) {
    if (!j.surface?.length) continue;
    const b = new Buf(S_ASPH);
    fanOf(b, j.surface, Y_JUNCTION);
    world.junctions.push(add(mesh(b.geometry(), mat.asphalt, { kind: "junction", data: { node: j.node, k: j.k } })));
    for (const l of j.lines ?? []) {
      const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, len = Math.hypot(dx, dy) || 1;
      if (l.kind === "signal") {
        const lb = new Buf(); lb.line(l.a, l.b, 0.6, Y_PAINT + 0.004);
        const m = add(mesh(lb.geometry(), std({ color: SIGNAL_LINE.red, emissive: SIGNAL_LINE.red, emissiveIntensity: 0.35 }), { kind: "signal-line", data: { base: l.base } }));
        world.sigLines.push({ mesh: m, j, l });
      } else if (l.kind === "stop") white.line(l.a, l.b, 0.6, Y_PAINT);
      else if (l.kind === "yield") {
        /* the shark's teeth: triangles pointing at the driver who yields, away from the intersection's middle */
        let nx = -dy / len, ny = dx / len;
        if (nx * ((l.a.x + l.b.x) / 2 - j.at.x) + ny * ((l.a.y + l.b.y) / 2 - j.at.y) < 0) { nx = -nx; ny = -ny; }
        const n = Math.max(1, Math.floor(len / 0.9)), bw = len / n, z = (l.a.z ?? 0) + Y_PAINT;
        for (let i = 0; i < n; i++) {
          const p = { x: l.a.x + (dx / len) * bw * i, y: l.a.y + (dy / len) * bw * i, z }, q = { x: p.x + (dx / len) * bw, y: p.y + (dy / len) * bw, z };
          white.poly([p, q, { x: (p.x + q.x) / 2 + nx * 0.8, y: (p.y + q.y) / 2 + ny * 0.8, z }]);
        }
      } else white.line(l.a, l.b, 0.5, Y_PAINT);   // a crosswalk bar: half a metre of paint
    }
    /* lane arrows: a stem, and a head for each movement the lane may make */
    for (const ar of j.arrows ?? []) {
      const h = (ar.heading * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h), rx = -Math.sin(h), ry = Math.cos(h), z = ar.at.z ?? 0;
      const pt = (f, r) => ({ x: ar.at.x + fx * f + rx * r, y: ar.at.y + fy * f + ry * r, z });
      white.line(pt(-2.2, 0), pt(0.6, 0), 0.22, Y_PAINT);
      for (const m of ar.moves) {
        const side = m === "left" ? -1 : m === "right" ? 1 : 0, tip = side ? pt(1.6, side * 1.1) : pt(2.4, 0);
        white.line(pt(0.6, 0), tip, 0.22, Y_PAINT);
        const dx = tip.x - pt(0.6, 0).x, dy = tip.y - pt(0.6, 0).y, l2 = Math.hypot(dx, dy) || 1, ux = dx / l2, uy = dy / l2;
        for (const a of [0.6, -0.6]) white.line(tip, { x: tip.x - (ux * Math.cos(a) - uy * Math.sin(a)) * 0.7, y: tip.y - (uy * Math.cos(a) + ux * Math.sin(a)) * 0.7, z }, 0.22, Y_PAINT);
      }
    }
  }
  if (white.count) add(mesh(white.geometry(), mat.white, { kind: "paint-white" }));
  if (yellow.count) add(mesh(yellow.geometry(), mat.yellow, { kind: "paint-yellow" }));

  /* ---- sidewalks: raised 0.15 m, a curb face on each edge ---- */
  const top = new Buf(S_WALK), face = new Buf();
  for (const w of sidewalks) {
    const n = Math.min(w.inner.length, w.outer.length);
    for (let i = 0; i + 1 < n; i++) {
      const a = w.inner[i], b = w.inner[i + 1], c = w.outer[i + 1], d = w.outer[i], L = (p) => ({ x: p.x, y: p.y, z: (p.z ?? 0) + CURB_H });
      top.poly([L(a), L(b), L(c), L(d)]);
      for (const [p, q, o] of [[a, b, d], [d, c, a]]) {   // the inner face looks to the road, the outer to the lawn
        const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
        let nx = -dy / l, ny = dx / l;
        if (nx * (p.x - o.x) + ny * (p.y - o.y) < 0) { nx = -nx; ny = -ny; }
        face.poly([{ x: p.x, y: p.y, z: p.z ?? 0 }, { x: q.x, y: q.y, z: q.z ?? 0 }, L(q), L(p)], [nx, ny, 0]);
      }
    }
    world.sidewalks.push(w.id);
  }
  if (top.count) add(mesh(top.geometry(), mat.walk, { kind: "sidewalk", recv: true }));
  if (face.count) add(mesh(face.geometry(), mat.curb, { kind: "curb", cast: true }));
  /* the curb returns, from the same corners the 2D look finds: the asphalt fillet (over the sidewalk's corner) and a curb round its arc */
  { const fil = new Buf(S_ASPH), arc = new Buf();
    for (const c of cornersOf(sidewalks)) {
      const z = (c.C.z ?? 0) + CURB_H + 0.004;
      fil.poly([c.C, c.T1, ...c.arc, c.T2].map((p) => ({ x: p.x, y: p.y, z })));
      for (let i = 0; i + 1 < c.arc.length; i++) arc.line({ ...c.arc[i], z: z + 0.004 }, { ...c.arc[i + 1], z: z + 0.004 }, 0.3, 0);
    }
    if (fil.count) add(mesh(fil.geometry(), mat.asphalt, { kind: "curb-return" }));
    if (arc.count) add(mesh(arc.geometry(), mat.curb, { kind: "curb-arc" })); }

  /* ---- signals on mast arms, and the other signs ---- */
  const housingGeo = (arrow) => { const g = new THREE.BoxGeometry(0.55, arrow ? 1.95 : 1.5, 0.4); return g; };
  const lensGeo = new THREE.CircleGeometry(0.17, 20);
  for (const j of junctions) for (const s of j.signs ?? []) {
    if (s.kind === "signal") {
      const mast = signalMast(j, s);
      if (!mast) continue;
      const z0 = mast.pole.z, g = new THREE.Group();
      add(g);
      g.userData = { kind: "signal-mast", node: j.node, base: s.base };
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, ARM_POLE_H, 10), mat.pole); pole.position.set(mast.pole.x, z0 + ARM_POLE_H / 2, mast.pole.y); pole.castShadow = true; g.add(pole);
      const len = mast.reach, arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, len, 8), mat.pole);
      arm.castShadow = true;
      /* the arm lies along the left of travel, from the pole at the arm's height */
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(mast.left.x, 0, mast.left.y));
      arm.position.set(mast.pole.x + (mast.left.x * len) / 2, z0 + 6.0 + 0.2, mast.pole.y + (mast.left.y * len) / 2); g.add(arm);
      const hh = (mast.heading * Math.PI) / 180, face = Math.atan2(-Math.cos(hh), -Math.sin(hh));   // front (local +z) toward the driver coming
      for (const hd of mast.heads) {
        const head = new THREE.Group(), body = new THREE.Mesh(housingGeo(hd.arrow), mat.housing), lenses = {};
        body.castShadow = true;
        const drop = hd.pole ? 0 : -(hd.arrow ? 1.95 : 1.5) / 2 - 0.02;   // a hanging head's anchor is its top; the pole's is its centre
        body.position.y = drop; head.add(body);
        const lensAt = (name, y) => { const m = std({ color: 0x222222, emissive: LENS_ON[name], emissiveIntensity: LENS_OFF, roughness: 0.3 }); const l = new THREE.Mesh(lensGeo, m); l.position.set(0, drop + y, 0.205); head.add(l); lenses[name] = m; };
        const oy = hd.arrow ? 0.22 : 0;
        lensAt("red", 0.45 + oy); lensAt("amber", oy); lensAt("green", -0.45 + oy);
        let arrowMat = null;
        if (hd.arrow) { arrowMat = std({ color: 0x222222, emissive: LENS_ON.green, emissiveIntensity: LENS_OFF }); const l = new THREE.Mesh(lensGeo, arrowMat); l.position.set(0, drop - 0.7, 0.205); head.add(l); }
        head.position.set(hd.x, hd.z, hd.y); head.rotation.y = face;
        head.userData = { kind: "signal-head", pole: hd.pole, arrow: hd.arrow, node: j.node, base: s.base, anchor: { x: hd.x, y: hd.y, z: hd.z } };
        let saw = null;
        if (hd.pole) { saw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat.cyan); saw.position.y = drop + 0.95; saw.visible = false; head.add(saw); }
        g.add(head);
        world.heads.push({ group: head, lenses, arrowMat, saw, j, s, hd });
      }
    } else if (s.kind) {
      const kind = ["stop", "yield", "speed-limit", "one-way", "do-not-enter", "no-left-turn"].includes(s.kind) ? s.kind : "yield";
      const z = s.at.z ?? 0, topY = 2.5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, topY, 8), mat.post); post.position.set(s.at.x, z + topY / 2, s.at.y); post.castShadow = true; add(post);
      const t = TX.faceTexture(kind, { allWay: !!s.allWay, kmh: s.kmh });
      const W = (TX.FACE_W / TX.FACE_S) * 1.2, H = (TX.FACE_H / TX.FACE_S) * 1.2;
      const fm = t ? new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }) : std({ color: kind === "stop" || kind === "do-not-enter" ? 0xc8322b : kind === "yield" ? 0xf2b84b : 0xf4f4ee });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(W, H), fm);
      const hh = (s.heading * Math.PI) / 180;
      pl.position.set(s.at.x - Math.cos(hh) * 0.06, z + topY - H / 2 + (6 / TX.FACE_S) * 1.2 + 0.1, s.at.y - Math.sin(hh) * 0.06);
      pl.rotation.y = Math.atan2(-Math.cos(hh), -Math.sin(hh));
      pl.userData = { kind: "sign-face", sign: kind }; add(pl); world.signs.push(pl);
    }
  }
  /* bus stops: a post with a flag at the curb */
  for (const st of stops) {
    const z = st.at.z ?? 0, p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 8), mat.post); p.position.set(st.at.x, z + 1.3, st.at.y); p.castShadow = true; add(p);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.6), std({ color: 0x2d7fd4 })); f.position.set(st.at.x, z + 2.35, st.at.y); f.rotation.y = -(st.heading * Math.PI) / 180; add(f);
  }

  /* ---- buildings: the map's props, with windows lit at dusk ---- */
  const PAL = [0xd8c9a6, 0x6d8aa3, 0xb5604a, 0x8fa185, 0xe7e1d2, 0xc59a52, 0x9b8c78, 0xb7c3c8, 0xc8b38a, 0x7f6d5f];
  props.forEach((p, i) => {
    const z = p.z ?? 0, hsh = hash(p.x, p.y), fac = TX.facade(hsh);
    const geo = new THREE.BoxGeometry(p.l, p.h, p.w);
    const side = std({ color: fac.map ? 0xffffff : PAL[hsh % PAL.length], map: fac.map, emissive: 0xffffff, emissiveMap: fac.emissive, emissiveIntensity: fac.emissive ? 0.9 : 0, flatShading: true });
    if (fac.map) { const cl = (t) => { const c = t.clone(); c.needsUpdate = true; return c; }; side.map = cl(fac.map); side.emissiveMap = cl(fac.emissive); for (const t of [side.map, side.emissiveMap]) t.repeat.set(Math.max(1, Math.round(p.l / 3)), Math.max(1, Math.round(p.h / 3.2))); }
    const roof = std({ color: 0x4b3b33, flatShading: true });
    const m = new THREE.Mesh(geo, [side, side, roof, roof, side, side]);   // +x, -x, +y (roof), -y, +z, -z
    m.position.set(p.x, z + p.h / 2, p.y); m.rotation.y = -(p.heading * Math.PI) / 180; m.castShadow = true; m.receiveShadow = true;
    m.userData = { kind: "building", index: i }; add(m); world.props.push(m);
  });

  /* The slice 16 scatter of random trees is gone: the frontage below places trees with the lots (they would have stood inside a house). */

  /* ---- the world around the road (slice 18): the road ends gone on, the frontage, the corners; drawing only, seeded by the map ---- */
  world.potholes = potholesOf(sc.potholes ?? [], add);
  world.workZones = zonesDrawn(sc.workZones ?? [], roads, mat, add, S_ASPH);
  world.bigSigns = bigSignsDrawn(sc.sideSigns ?? [], mat, add);
  world.surroundings = buildSurroundings(sc, { Buf, mat, CURB_H, S_ASPH, add, ground: land ? land.drawn : null, site }, opts);
  add(world.surroundings.group);
  if (site && land) { world.places = buildPlaces(sc, { site, Buf, mat, S_ASPH, add, ground: land.drawn, pines: world.surroundings.pines, signs: group.children.filter((o) => /sign/.test(o.userData?.kind ?? "") && o.geometry?.parameters?.width) }); add(world.places.group); shadeRoads(site, group, [mat.asphalt, mat.white, mat.yellow]);
    /* THE WORLD USED (wear.js; Jay, 26 December): a lap with places only, so every other map keeps the look it had */
    wayTheRoads(site, world, roads, group, { LAP, LEFT, OTHER, sideRoad: (id) => isSide(Number(/^lanes-(\d+)-/.exec(String(id))?.[1] ?? -1)) });
    WEAR.uPave.value.set(PAVE); WEAR.uPaveBy.value = mat.asphalt.color;   // the same colour object the weather wets (stage.js wetRoad)
    wornRoad(mat.asphalt); wornPaint(mat.white); wornPaint(mat.yellow); wornLand(mat.ground); for (const m of world.surroundings.materials ?? []) wornThing(m); if (world.surroundings.rocks) wornThing(world.surroundings.rocks, { rock: true }); wornThing(mat.pole);
    for (const o of [...group.children, ...world.places.group.children]) if (/^(board|big-sign|work-sign)$/.test(o.userData?.kind ?? "") && o.material.map) wornSign(o.material, o.geometry.parameters.width, o.geometry.parameters.height); }

  world.extent = { x0, y0, x1, y1 };
  world.stats = { roads: world.roads.length, junctions: world.junctions.length, heads: world.heads.length, props: world.props.length, trees: world.trees.length, ...world.surroundings.stats, signs: world.signs.length };
  return world;
}
const ARM_POLE_H = 6.3;

/* THE LIGHT, every frame: each head's lit lens from lightAt and arrowAt (the calls the drivers obey), each signal line in its light from movementLight, the loop's
   mark on the pole's head. `t` and `lights` are what drawFrame is given (the world's clock carried, `world.lights`). Writes materials only. */
export function setLights(world, t, lights) {
  for (const h of world.heads) {
    const live = lights?.[h.j.k]?.live, lit = lightAt(h.j.signal, h.s.base, t, live);
    for (const name of ["red", "amber", "green"]) h.lenses[name].emissiveIntensity = name === lit ? 2.4 : LENS_OFF;
    if (h.arrowMat) h.arrowMat.emissiveIntensity = arrowAt(h.j.signal, h.s.base, t, live) ? 2.4 : LENS_OFF;
    if (h.saw) h.saw.visible = !!lights?.[h.j.k]?.saw?.[h.s.base];
  }
  for (const q of world.sigLines) {
    const lit = movementLight(q.j.signal, q.l.base, q.l.intent ?? "straight", t, lights?.[q.j.k]?.live) ?? "red";
    q.mesh.material.color.setHex(SIGNAL_LINE[lit] ?? SIGNAL_LINE.red); q.mesh.material.emissive.setHex(SIGNAL_LINE[lit] ?? SIGNAL_LINE.red);
    q.lit = lit;
  }
}
