/* =====================================================================
   THE WORLD AROUND THE ROAD, IN 3D (WORK-game-slice18). Drawing only: nothing here is read by the sim, and nothing here is in `sceneFor`'s scene.

   1. THE ROAD GOES ON. Every road end the map leaves dangling (a leg that stops at the map's edge) continues as drawn road, CONT_LEN metres straight on, with its
      paint, its sidewalks and its scenery, so the car that has turned never drives toward an end. Fog and the ground's margin close the far horizon.
   2. THE FRONTAGE. Along both sides of every road and its continuation: houses on residential and collector roads, larger lots and shops on arterials, set back
      from the sidewalk, with a lawn, trees, hedges, fences and a driveway; at some corners of a crossroads a shop or a parking lot.

   THE RULE: scenery never hides a road user the player needs. The iso camera looks down at a fixed elevation, so a building of height H hides the ground for
   COT_EL * H metres behind it, whichever way the view is turned. A thing whose road-facing face stands d metres from the road's edge is therefore capped at
   CAP_FRAC * d / COT_EL: its shadow on the picture stops short of the road. The cap clamps a building's WISH height (a house wants 5 to 8 m, a corner shop 9 to
   18 m); it is the one place the rule lives, and tools/verify-three.mjs section 5 measures it by casting rays from points of each body toward the camera.

   3. A ROAD WITH A LOOK OF ITS OWN (`sc.roadLooks`, by the section in the road's id; Endless's side roads, game/sideroads.js; Jay, 23 December 2026: "The graphics need work"): the ridge has a pine forest,
      rock cuts and a guardrail, the truck route depots with their trailers and containers, the express road concrete barriers and open land, each in place of the shops; and on a snow road the land is
      under snow, with a plowed bank along each edge and tracks wandering across it where no lane can be seen. The rule above holds for every one of them.

   Everything is seeded by the map and merged into a few meshes (a wall mesh, which carries the windows, and a plain one, per 80 m cell), so a lot costs triangles and
   not draw calls. Walls and roofs are built in code; no model, no image.
   ===================================================================== */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as TX from "./textures.js";
import { LANE } from "../../map/format.js";
import { TRACKS, SNOW_ROAD, DEEP_ROAD, oldLine, buried, darkOf } from "../../sim/tracks.js";
import { RASTER } from "../nightraster/palette.js";

/* Horizontal metres hidden per metre of height: the eye is (1, 1/cos 30, 1) in Three's axes (iso/project.js TOWARD_EYE), so the run is sqrt 2 over 1/cos 30 [D: from the projection's lens, cos 30 = 0.866]. */
export const COT_EL = Math.SQRT2 * Math.cos(Math.PI / 6);
export const CAP_FRAC = 0.9;       // share of the hiding limit a building may use [invented]
export const WALK = 2.6;           // m of sidewalk between a road's edge and a lot's front [invented; the map's own sidewalk is read where there is one]
export const CONT_LEN = 300;       // m a dangling road end goes on [invented; the camera's whole view is about a tenth of it]
const CONTINUE = true;
const capFor = (d) => (CAP_FRAC * d) / COT_EL;

const ni = (g) => (g.index ? g.toNonIndexed() : g);
const hash = (x, y) => { let h = (Math.imul(Math.round(x * 7), 73856093) ^ Math.imul(Math.round(y * 7), 19349663)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return h; };
const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const range = (r, a, b) => a + r() * (b - a);

const WALLS = [0xf1e3c4, 0xd9a58f, 0xb9c8d6, 0xc9d6b4, 0xefe9dc, 0xe3c47a, 0xcfa98a, 0xa9bccb];
const ROOFS = [0x5a3b32, 0x44464d, 0x6b2f2a, 0x3a4a3c, 0x59524a];
const TRIM = [0xb23a2e, 0x1f4a7a, 0x2f6b3c, 0xd6a73a, 0x7a3b1e];
const LEAF = [0x3f6b34, 0x4c7a3a, 0x355e2e, 0x5b7f36];

function paint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
/* the frame of a lot: x along the road (or the shop's front), z away from the front, y up; right-handed so nothing mirrors */
/* On the hills: a lot's yard lies LOT_LIFT over the drawn land (and the depth test's offset in front of it, below), and a building stands BASE_LIFT over the highest drawn land under it, on a foundation LOT_SINK under the lowest [invented, for the look]. */
const LOT_LIFT = 0.03, LOT_SINK = 1.0, BASE_LIFT = 0.1;
function frameOf(cx, cy, z0, Xx, Xy) {
  const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(Xx, 0, Xy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Xy, 0, Xx)).setPosition(cx, z0, cy);
  return { M, X: { x: Xx, y: Xy }, Z: { x: -Xy, y: Xx }, cx, cy };
}
const worldOf = (F, lx, lz) => ({ x: F.cx + F.X.x * lx + F.Z.x * lz, y: F.cy + F.X.y * lx + F.Z.y * lz });

class Cells {
  constructor() { this.cells = new Map(); }
  of(x, y) { const k = `${Math.floor(x / 80)},${Math.floor(y / 80)}`; let c = this.cells.get(k); if (!c) this.cells.set(k, c = { wall: [], plain: [], yard: [], rock: [] }); return c; }
}

/* A road's half width at each of its points, from its own edges and the wider side, so a lane that opens beside it (an acceleration lane, a bay) counts: scenery is kept clear of the widest the road is there. */
const halfAt = (road) => road.pts.map((c, i) => { const l = road.left?.[i], r = road.right?.[i]; return Math.max(l ? Math.hypot(l.x - c.x, l.y - c.y) : 3.6, r ? Math.hypot(r.x - c.x, r.y - c.y) : 3.6); });
const halfOf = (road) => Math.max(...halfAt(road));

/* Road ends the map leaves dangling: no junction within the box's reach and no other road near. Outward is the direction the road was going. */
export function danglingEnds(roads, junctions) {
  const out = [];
  for (const road of roads) {
    const pts = road.pts;
    if (!pts || pts.length < 2) continue;
    for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
      const e = pts[i];
      if (junctions.some((q) => Math.hypot(q.at.x - e.x, q.at.y - e.y) < 25)) continue;
      if (roads.some((o) => o !== road && o.pts.some((q) => Math.hypot(q.x - e.x, q.y - e.y) < 6))) continue;
      const dx = e.x - pts[j].x, dy = e.y - pts[j].y, l = Math.hypot(dx, dy) || 1;
      out.push({ road, index: i, x: e.x, y: e.y, z: e.z ?? 0, dx: dx / l, dy: dy / l });
    }
  }
  return out;
}

export function buildSurroundings(sc, ctx, opts = {}) {
  const { Buf, mat, CURB_H, S_ASPH, add, ground = null } = ctx;   // ground: the drawn land's height at (x, y) where it rises and dips (three/world.js), else null
  const roads = (sc.roads ?? []).map((r) => r.road ?? r), junctions = sc.junctions ?? [], props = sc.props ?? [];
  const group = new THREE.Group();
  group.userData.kind = "surroundings";
  const out = { group, continuations: [], ends: [], lots: [], stats: {}, meshes: [], pines: [] };   // `pines`: the side roads' trees, for the woods to draw (places.js), on a lap that has them

  /* ---- the strips scenery stands along: every road, and every continuation ---- */
  const strips = roads.filter((r) => r.pts?.length >= 2).map((r) => ({ pts: r.pts, hwAt: halfAt(r), hw: halfOf(r), kind: r.kind, road: r }));
  const walkOf = sc.sidewalks?.length ? Math.max(1.5, Math.min(4, Math.hypot(sc.sidewalks[0].inner[0].x - sc.sidewalks[0].outer[0].x, sc.sidewalks[0].inner[0].y - sc.sidewalks[0].outer[0].y))) : WALK;
  const ends = danglingEnds(roads, junctions);
  out.ends = ends.map((e) => ({ x: e.x, y: e.y, dx: e.dx, dy: e.dy }));
  const WK = Math.abs(walkOf - WALK) < 0.01 ? WALK : walkOf;

  /* ---- 1. the continuations: a ribbon, its paint and its walks, straight on from the dangling end's own edges ---- */
  if (CONTINUE) for (const e of ends) {
    const road = e.road, L = road.left?.[e.index], R = road.right?.[e.index];
    if (!L || !R) continue;
    const far = (p) => ({ x: p.x + e.dx * CONT_LEN, y: p.y + e.dy * CONT_LEN, z: p.z ?? 0 });
    const hw = Math.hypot(L.x - R.x, L.y - R.y) / 2, centre = { x: e.x, y: e.y, z: e.z };
    const asph = new Buf(S_ASPH), white = new Buf(), yellow = new Buf(), walk = new Buf(), face = new Buf();
    asph.poly([L, far(L), far(R), R]);
    const lineAt = (p, buf, w, dash) => { for (let t = 0; t < CONT_LEN; t += dash ? 9 : CONT_LEN) buf.line({ x: p.x + e.dx * t, y: p.y + e.dy * t, z: p.z ?? 0 }, { x: p.x + e.dx * Math.min(CONT_LEN, t + (dash ? 4.5 : CONT_LEN)), y: p.y + e.dy * Math.min(CONT_LEN, t + (dash ? 4.5 : CONT_LEN)), z: p.z ?? 0 }, w, 0.024); };
    const nx = -e.dy, ny = e.dx;   // to the left of the outward direction
    for (const side of [L, R]) { const s = Math.sign((side.x - centre.x) * nx + (side.y - centre.y) * ny) || 1; lineAt({ x: side.x - nx * s * 0.12, y: side.y - ny * s * 0.12, z: side.z ?? 0 }, white, 0.15, false); }
    if (road.kind === "arterial" || road.kind === "highway") for (const s of [-1, 1]) lineAt({ x: centre.x + nx * 0.14 * s, y: centre.y + ny * 0.14 * s, z: e.z }, yellow, 0.12, false);
    else if (road.kind !== "residential" && !road.oneWay) lineAt(centre, yellow, 0.15, true);
    for (const line of road.laneLines ?? []) if (line[e.index]) lineAt(line[e.index], white, 0.12, true);
    if (sc.sidewalks?.length) for (const side of [L, R]) {
      const s = Math.sign((side.x - centre.x) * nx + (side.y - centre.y) * ny) || 1, o = (p, m) => ({ x: p.x + nx * s * m, y: p.y + ny * s * m, z: p.z ?? 0 }), up = (p) => ({ ...p, z: (p.z ?? 0) + CURB_H });
      const a = side, b = far(side), c = { ...far(o(side, WK)) }, d = o(side, WK);
      walk.poly([up(a), up(b), up(c), up(d)]); face.poly([a, b, up(b), up(a)], [-nx * s, -ny * s, 0]);
    }
    const mk = (b, m, kind) => { if (!b.count) return null; const o = new THREE.Mesh(b.geometry(), m); o.receiveShadow = true; o.userData = { kind }; add(o, group); return o; };
    const road3 = mk(asph, mat.asphalt, "continuation");
    mk(white, mat.white, "continuation-paint"); mk(yellow, mat.yellow, "continuation-paint"); mk(walk, mat.walk, "continuation-walk"); const cf = mk(face, mat.curb, "continuation-curb"); if (cf) cf.castShadow = true;
    out.continuations.push({ x: e.x, y: e.y, far: { x: e.x + e.dx * CONT_LEN, y: e.y + e.dy * CONT_LEN }, dx: e.dx, dy: e.dy, mesh: road3 });
    strips.push({ pts: [{ x: e.x, y: e.y, z: e.z }, { x: e.x + e.dx * CONT_LEN, y: e.y + e.dy * CONT_LEN, z: e.z }], hw, hwAt: [hw, hw], kind: road.kind, road, cont: true });
  }

  /* ---- 2. scenery: placed against the strips, never over a road or each other ---- */
  const segs = [];
  for (const s of strips) for (let i = 0; i + 1 < s.pts.length; i++) segs.push({ a: s.pts[i], b: s.pts[i + 1], hw: Math.max(s.hwAt[i], s.hwAt[i + 1]) });
  /* across a junction between two pieces of highway there is no road in the list, only the junction's own surface, up to 25 m long and as wide as the wider of them: nothing stands there either (with looks only, so every other map's lots are the same) */
  if (sc.roadLooks) for (const j of junctions) {
    const near = roads.flatMap((r) => [[0, false], [r.pts.length - 1, true]].map(([i, end]) => ({ p: r.pts[i], end, hw: halfAt(r)[i] }))).filter((q) => q.p && Math.hypot(q.p.x - j.at.x, q.p.y - j.at.y) < 60);
    for (const e of near) if (e.end) for (const f of near) if (!f.end) segs.push({ a: e.p, b: f.p, hw: Math.max(e.hw, f.hw) });
  }
  const edgeDist = (x, y) => { let d = Infinity; for (const g of segs) { const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - g.a.x) * dx + (y - g.a.y) * dy) / l2)), q = Math.hypot(x - g.a.x - dx * t, y - g.a.y - dy * t) - g.hw; if (q < d) d = q; } return d; };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of roads) for (const q of r.pts ?? []) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const rand = seeded(hash(x0, y0) ^ hash(x1, y1) ^ (roads.length * 7919));
  const cells = new Cells(), placed = [];
  const inProp = (x, y) => props.some((p) => { const h = (p.heading * Math.PI) / 180, dx = x - p.x, dy = y - p.y, u = dx * Math.cos(h) + dy * Math.sin(h), v = -dx * Math.sin(h) + dy * Math.cos(h); return Math.abs(u) < p.l / 2 + 3 && Math.abs(v) < p.w / 2 + 3; });
  const stats = { houses: 0, shops: 0, parking: 0, trees: 0, corners: 0, hedges: 0, fences: 0, drives: 0, windows: 0 };

  const wallMat = { tex: TX.facade(7) };
  const box = (F, bucket, lx, ly, lz, sx, sy, sz, hex, wall = false) => {
    let g = new THREE.BoxGeometry(sx, sy, sz);
    if (wall) {
      const uv = g.attributes.uv, idx = g.index.array, keep = [];
      for (const f of [0, 1, 4, 5]) { for (let k = 0; k < 6; k++) keep.push(idx[f * 6 + k]); for (let v = f * 4; v < f * 4 + 4; v++) uv.setXY(v, uv.getX(v) * Math.max(1, Math.round((f < 2 ? sz : sx) / 3)), uv.getY(v) * Math.max(1, Math.round(sy / 3.2))); }
      g.setIndex(keep); g.clearGroups();
    }
    paint(g, hex); g.translate(lx, ly, lz); g.applyMatrix4(F.M);
    bucket.push(ni(g));
  };
  const flat = (F, bucket, lx, y, lz, w, d, hex) => { const g = ground ? new THREE.PlaneGeometry(w, d, Math.ceil(w / 5), Math.ceil(d / 5)) : new THREE.PlaneGeometry(w, d);   /* in 5 m squares where it is laid on the land */ g.rotateX(-Math.PI / 2); paint(g, hex); g.translate(lx, y, lz); g.applyMatrix4(F.M); bucket.push(ni(g)); };
  const gable = (F, bucket, lx, ly, lz, L, W, R, roofHex, endHex, turn) => {
    const a = [-L / 2, 0, -W / 2], b = [L / 2, 0, -W / 2], c = [L / 2, 0, W / 2], d = [-L / 2, 0, W / 2], r1 = [-L / 2, R, 0], r2 = [L / 2, R, 0];
    const tri = (p, q, r) => [...p, ...q, ...r];
    for (const [arr, hex] of [[[...tri(a, b, r2), ...tri(a, r2, r1), ...tri(c, d, r1), ...tri(c, r1, r2)], roofHex], [[...tri(d, a, r1), ...tri(b, c, r2)], endHex]]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
      g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((arr.length / 3) * 2), 2));
      paint(g, hex); if (turn) g.rotateY(Math.PI / 2); g.translate(lx, ly, lz); g.applyMatrix4(F.M); bucket.push(g);
    }
  };
  const trunkG = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 6), crownG = new THREE.IcosahedronGeometry(1.5, 0);
  const tree = (F, bucket, lx, lz, s) => {
    const p = worldOf(F, lx, lz), T = new THREE.Matrix4().makeScale(s, s, s).setPosition(p.x, F.M.elements[13], p.y);
    const t = trunkG.clone(); t.translate(0, 1.2, 0); paint(t, 0x5a4130); t.applyMatrix4(T); bucket.push(ni(t));
    const c = crownG.clone(); c.scale(1, 1.1, 1); c.translate(0, 3.6, 0); paint(c, pick(rand, LEAF)); c.applyMatrix4(T); bucket.push(ni(c));
    stats.trees++;
  };
  /* A tree wishes to be s in 0.7..1.4 and is capped by its own distance from the road's edge (its crown's top is 5.25 s) */
  const treeAt = (F, bucket, lx, lz) => {
    const p = worldOf(F, lx, lz), d = edgeDist(p.x, p.y) - 1.6;
    if (d < 4) return;
    const s = Math.min(range(rand, 0.7, 1.4), capFor(d) / 5.25);
    if (s >= 0.5) tree(F, bucket, lx, lz, s);
  };

  /* A lot: `kind` house | shop | parking. F is the frame at the lot's centre, x along its front, -z toward the road. W by D its footprint. */
  const lot = (kind, F, W, D, o = {}) => {
    const c = cells.of(F.cx, F.cy), z0 = F.M.elements[13];
    const sample = [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, 0], [0, -D / 2], [-W / 2, 0], [W / 2, 0]].map(([a, b]) => worldOf(F, a, b));
    const minD = o.minD ?? WK - 0.3;
    if (sample.some((p) => edgeDist(p.x, p.y) < minD - 0.01 || inProp(p.x, p.y))) return false;
    /* nor may a road run through it between those points: a ramp is narrower than a lot, and one passed under a shop that stood across it (one run in six [M, 12 seeds]) */
    if (segs.some((g) => { const dx = g.a.x - F.cx, dy = g.a.y - F.cy; return Math.abs(dx * F.X.x + dy * F.X.y) < W / 2 + g.hw && Math.abs(dx * F.Z.x + dy * F.Z.y) < D / 2 + g.hw; })) return false;
    const rad = Math.hypot(W, D) / 2;
    if (placed.some((q) => Math.hypot(q.x - F.cx, q.y - F.cy) < (q.r + rad) * 0.8)) return false;
    placed.push({ x: F.cx, y: F.cy, r: rad });
    /* ON THE HILLS (Jay, 18 December, on the second test build: "buildings along the road are underground"): a lot stood flat at its road's height, so on a climb its uphill half and its
       building went under the land, and its yard cut through the land. Now the yard and what lies on it (stripes, drive, hedge, fence, trees) are laid on the land LOT_LIFT over it, and the
       building stands level on the highest land under its own footprint, on a foundation down below the lowest. Where the land is flat, as before. */
    let cp = c.plain;
    if (ground) {
      F = { ...F, M: F.M.clone() }; F.M.elements[13] = 0;
      cp = { push: (g) => { const q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + ground(q.getX(i), q.getZ(i)) + LOT_LIFT); c.yard.push(g); } };
    }
    const wallHex = pick(rand, WALLS), roofHex = pick(rand, ROOFS), trim = pick(rand, TRIM);
    flat(F, cp, 0, 0.005, 0, W, D, kind === "depot" ? 0x43454a : kind === "parking" ? 0x34363b : pick(rand, [0x5f8142, 0x6a8a48, 0x587a3e]));
    if (kind === "parking") {
      for (let i = -Math.floor(W / 2 / 2.8) + 1; i < Math.floor(W / 2 / 2.8); i++) { box(F, cp, i * 2.8, 0.02, -D / 2 + 3.5, 0.12, 0.02, 5, 0xeeeeea); box(F, cp, i * 2.8, 0.02, D / 2 - 3.5, 0.12, 0.02, 5, 0xeeeeea); }
      box(F, cp, 0, 0.9, D / 2 - 0.4, 0.15, 1.8, 0.15, 0x8a9097);
      stats.parking++; out.lots.push({ kind, x: F.cx, y: F.cy, h: 0, wish: 0, d: edgeDist(F.cx, F.cy), corner: !!o.corner });
      return true;
    }
    /* the body, its front wall `setback` behind the lot's front edge */
    const bl = o.bl, bd = o.bd, bz = -D / 2 + o.setback + bd / 2, bx = o.bx ?? 0;
    const fp = [[-bl / 2, -bd / 2], [bl / 2, -bd / 2], [-bl / 2, bd / 2], [bl / 2, bd / 2], [0, -bd / 2]].map(([a, b]) => worldOf(F, bx + a, bz + b));
    const dFoot = Math.min(...fp.map((p) => edgeDist(p.x, p.y)));
    let FB = F;   // the building's own frame: level, on the highest land under its footprint
    if (ground) {
      const hs = []; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 2; b++) { const p = worldOf(F, bx - bl / 2 + (bl * a) / 4, bz - bd / 2 + (bd * b) / 2); hs.push(ground(p.x, p.y)); }   // its corners and between
      const top = Math.max(...hs) + BASE_LIFT, deep = top - Math.min(...hs) + LOT_SINK;
      FB = { ...F, M: F.M.clone() }; FB.M.elements[13] = top;
      box(FB, c.plain, bx, -deep / 2, bz, bl, deep, bd, 0x8f8a7e);   // the foundation
    }
    const cap = capFor(dFoot);
    let h;
    if (kind === "house") {
      const R = Math.min(range(rand, 1.7, 2.4), cap * 0.3), hwall = Math.max(2.4, Math.min(o.wallWish, cap - R));
      h = hwall + R;
      box(FB, c.wall, bx, hwall / 2, bz, bl, hwall, bd, wallHex, true);
      gable(FB, c.plain, bx, hwall, bz, bl + 0.6, bd + 0.6, R, roofHex, wallHex, rand() < 0.5);
      box(FB, c.plain, bx - bl * 0.2, hwall + R * 0.8, bz, 0.6, 1.4, 0.6, 0x7a4a3a);   // a chimney
      box(FB, c.plain, bx + bl * 0.15, 1.05, bz - bd / 2 - 0.03, 1.0, 2.1, 0.08, trim);   // the door
      stats.houses++;
    } else if (kind === "depot") {   // the truck route's: a long shed, a door to each dock, trailers backed up to some, containers stacked at the side
      h = Math.max(3.5, Math.min(o.wallWish, cap));
      box(FB, c.plain, bx, h / 2, bz, bl, h, bd, pick(rand, METAL)); box(FB, c.plain, bx, h + 0.12, bz, bl + 0.5, 0.24, bd + 0.5, o.snow ? SNOW : 0x565a60); box(FB, c.plain, bx, h - 0.7, bz - bd / 2 - 0.04, bl, 0.9, 0.08, trim);
      for (let u = -bl / 2 + 4; u <= bl / 2 - 4; u += 6) {
        box(FB, c.plain, bx + u, 2, bz - bd / 2 - 0.05, 3, 3.2, 0.1, 0xe4e2da);
        if (rand() < 0.45) { const zt = bz - bd / 2 - 7.2; if (capFor(edgeDist(worldOf(F, bx + u, zt - 6.5).x, worldOf(F, bx + u, zt - 6.5).y)) < 4) continue; box(F, cp, bx + u, 2.5, zt, 2.5, 2.7, 12.4, pick(rand, [0xe8e8e4, 0xd8dbe0, 0xc6cfd6, 0xb8452f])); box(F, cp, bx + u, 0.6, zt + 3.5, 2.2, 1.1, 4, 0x24262a); }
      }
      for (let i = 0, u = -W / 2 + 3; i < 3 && u + 1.5 < bx - bl / 2; i++, u += 3) for (let k = 0; k < 1 + Math.floor(rand() * 2.4); k++) box(F, cp, u, 1.3 + 2.6 * k, bz, 2.4, 2.5, 12, pick(rand, BOXES));
      stats.depots++;
    } else {
      h = Math.max(3.2, Math.min(o.wallWish, cap));
      box(FB, c.wall, bx, h / 2, bz, bl, h, bd, wallHex, true);
      box(FB, c.plain, bx, h + 0.15, bz, bl + 0.4, 0.3, bd + 0.4, 0x4a4c52);   // the roof slab
      box(FB, c.plain, bx, 2.7, bz - bd / 2 - 0.55, bl * 0.8, 0.12, 1.1, trim);   // the awning
      box(FB, c.plain, bx, 3.3 + Math.min(0.6, (h - 3.3) / 2), bz - bd / 2 - 0.05, bl * 0.5, 0.8, 0.1, 0xf2e6c0);   // the sign
      box(FB, c.plain, bx, 1.3, bz - bd / 2 - 0.04, bl * 0.7, 2.2, 0.08, 0x1d2b36);   // the shopfront glass
      stats.shops++;
    }
    out.lots.push({ kind, x: F.cx, y: F.cy, h, wish: o.wallWish, d: dFoot, corner: !!o.corner, bl, bd, F: { x: worldOf(F, bx, bz).x, y: worldOf(F, bx, bz).y }, base: FB.M.elements[13], foot: fp.slice(0, 4) });
    /* the green: a driveway for a house, hedges and fences low enough to see over, trees */
    if (kind === "house") {
      box(F, cp, bx + bl * 0.15 + 3.2, 0.02, -D / 2 + o.setback / 2, 3, 0.02, o.setback, 0x4a4b50); stats.drives++;
      if (rand() < 0.6) { box(F, cp, -W * 0.25, 0.45, -D / 2 + 0.5, W * 0.45, 0.9, 0.6, 0x3a6a30); stats.hedges++; }
      if (rand() < 0.5) { box(F, cp, 0, 0.5, D / 2 - 0.2, W, 1.0, 0.08, 0xcfc8b8); box(F, cp, -W / 2 + 0.04, 0.5, 0, 0.08, 1.0, D, 0xcfc8b8); box(F, cp, W / 2 - 0.04, 0.5, 0, 0.08, 1.0, D, 0xcfc8b8); stats.fences++; }
    }
    const nTrees = kind === "depot" ? 0 : kind === "house" ? 1 + (rand() < 0.5 ? 1 : 0) : rand() < 0.4 ? 1 : 0;
    for (let i = 0; i < nTrees; i++) treeAt(F, cp, range(rand, -W / 2 + 1.5, W / 2 - 1.5), range(rand, -D / 2 + o.setback * 0.5, -D / 2 + o.setback + 1));
    return true;
  };

  /* TOWERS are for the check only (tools/verify-three.mjs 5.2): a tall wish placed where the check says, through the same `lot` and so the same cap. */
  out.towers = [];
  for (const t of opts.towers ?? []) {
    const F = frameOf(t.x, t.y, 0, 1, 0);
    if (lot("shop", F, 14, 14, { corner: true, minD: 2.5, setback: 2, bl: 10, bd: 10, wallWish: t.wish })) out.towers.push(out.lots[out.lots.length - 1]);
  }

  /* ---- 3. A ROAD'S OWN LOOK [invented: every number in it, for the look] ---- */
  const lookOf = (s) => (s.cont ? null : sc.roadLooks?.[/^lanes-(\d+)-/.exec(String(s.road.id))?.[1]] ?? null);
  /* how far (x, y) is from the nearest road's edge, as edgeDist, but from the segments near it only, so a forest does not ask about a whole lap: NEAR where it is farther than that */
  const NEAR = 60, BIN = 80, bins = new Map();
  if (sc.roadLooks) for (const g of segs) for (let i = Math.floor((Math.min(g.a.x, g.b.x) - NEAR - g.hw) / BIN); i <= Math.floor((Math.max(g.a.x, g.b.x) + NEAR + g.hw) / BIN); i++) for (let j = Math.floor((Math.min(g.a.y, g.b.y) - NEAR - g.hw) / BIN); j <= Math.floor((Math.max(g.a.y, g.b.y) + NEAR + g.hw) / BIN); j++) { const k = i * 1e5 + j; let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(g); }
  const nearDist = (x, y) => { let d = NEAR; for (const g of bins.get(Math.floor(x / BIN) * 1e5 + Math.floor(y / BIN)) ?? []) { const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - g.a.x) * dx + (y - g.a.y) * dy) / l2)), q = Math.hypot(x - g.a.x - dx * t, y - g.a.y - dy * t) - g.hw; if (q < d) d = q; } return d; };
  /* on a lap with places (three/site.js) the other side of the highway is theirs: a side road's trees and snow, where it runs beside the highway, reached across it and stood on the other carriageway (seen drawn, 23 December: white pines
     along the left of a summer highway) */
  const mine = (x, y) => !ctx.site || ctx.site.unroll(x, y).off > 0;
  const PINE = [0x2f5230, 0x27482c, 0x3a5e36, 0x31563a], ROCK = [0x73675d, 0x807264, 0x625a52], METAL = [0xa9b2b8, 0x8fa3b0, 0xc4c0b2, 0x9aa88f, 0xb7a48f], BOXES = [0xb8452f, 0x2f5f8f, 0x3c7a4c, 0xc98a2b, 0x7d7f86], SNOW = 0xe9eef4;
  const mixHex = (a, b, f) => new THREE.Color(a).lerp(new THREE.Color(b), f).getHex();
  const cone1 = new THREE.ConeGeometry(1, 1, 6, 1, true), stem = new THREE.CylinderGeometry(0.2, 0.28, 1, 5, 1, true), rockG = new THREE.IcosahedronGeometry(1, 0);
  Object.assign(stats, { pines: 0, rocks: 0, rails: 0, depots: 0, barriers: 0, snow: 0 });
  const landAt = (x, y, z) => (ground ? ground(x, y) : z);
  const put = (g, hex, x, y, z, turn, sx, sy, sz) => { const q = g.clone(); paint(q, hex); q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, z, y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(sx, sy, sz))); cells.of(x, y)[g === rockG ? "rock" : "plain"].push(ni(q)); };
  /* a pine as tall as it wishes or as its distance from the road allows; in snow its boughs are white over green */
  const pine = (x, y, z, wish, snow) => {
    const d = nearDist(x, y) - 2, h = Math.min(wish, capFor(d)); if (d < 2.5 || h < 3 || inProp(x, y) || !mine(x, y)) return;
    const g = landAt(x, y, z), r = h * range(rand, 0.17, 0.23), hex0 = pick(rand, PINE), hex = mixHex(hex0, SNOW, snow ? 0.38 : 0), t = rand() * 6;
    if (ctx.site) { out.pines.push({ x, y, z: g - 0.2, h: h * 1.04, kind: "spruce", wide: (r / h) * 4.6, tint: (PINE.indexOf(hex0) + 0.5) / PINE.length, turn: t, snow }); stats.pines++; return; }   // on a lap with places, one of the woods' own spruces (woods.js), with boughs and gaps, and not two cones
    put(stem, 0x4a382a, x, y, g + h * 0.08, t, h / 12, h * 0.2, h / 12); put(cone1, hex, x, y, g + h * 0.42, t, r, h * 0.56, r); put(cone1, snow ? mixHex(hex, SNOW, 0.4) : hex, x, y, g + h * 0.76, t, r * 0.68, h * 0.48, r * 0.68); stats.pines++;
  };
  const rock = (x, y, z, h, w, snow) => {
    const d = nearDist(x, y) - w; if (d < 1 || inProp(x, y) || !mine(x, y)) return;
    const top = Math.min(h, capFor(d)); if (top < 0.5) return;
    put(rockG, mixHex(pick(rand, ROCK), SNOW, snow ? 0.45 : 0), x, y, landAt(x, y, z) + top * 0.2, rand() * 6, w, top * 0.8, w * range(rand, 0.7, 1)); stats.rocks++;
  };
  function ownLook(s, L) {
    const cum = [0]; for (let i = 0; i + 1 < s.pts.length; i++) cum.push(cum[i] + Math.hypot(s.pts[i + 1].x - s.pts[i].x, s.pts[i + 1].y - s.pts[i].y));
    const total = cum[cum.length - 1]; let k = 0;
    const at = (d) => { if (cum[k] > d) k = 0; while (k + 2 < cum.length && cum[k + 1] < d) k++; const a = s.pts[k], b = s.pts[k + 1], l = cum[k + 1] - cum[k] || 1, t = Math.max(0, Math.min(1, (d - cum[k]) / l)); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * t, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l, hw: s.hwAt[k] + (s.hwAt[k + 1] - s.hwAt[k]) * t }; };
    const beside = (d, sgn, off) => { const p = at(d); return { x: p.x - sgn * p.uy * (p.hw + off), y: p.y + sgn * p.ux * (p.hw + off), z: p.z, p }; };   // `off` m past the road's edge; sgn 1 the right
    const gapAt = (d, sgn) => { const q = beside(d, sgn, 4); return nearDist(q.x, q.y) < 3.6; };   // another road is within about 8 m on that side: where they part and join, the ground between is paved and driven over, and nothing stands on it
    const kept = (d, sgn, run = 0) => !!L.clear && sgn > 0 && d + run > L.clear[0] && d < L.clear[1];   // the gas station's ground (game/station.js; three/gas.js)
    for (const sgn of [1, -1]) {
      if (L.kind === "ridge") {
        for (let d = 2; d < total; d += 9) for (const [a, b, lo, hi] of [[6, 10, 5, 8], [14, 22, 8, 13], [26, 42, 10, 16]]) if (rand() < 0.85 && !kept(d, sgn, 8)) { const q = beside(Math.min(total, d + rand() * 8), sgn, range(rand, a, b)); pine(q.x, q.y, q.z, range(rand, lo, hi), L.snow); }
        for (let d = 60 + rand() * 120; d + 70 < total; d += range(rand, 160, 320)) for (let m = 0; m < 70; m += 4.5) { if (kept(d + m, sgn)) continue; const q = beside(d + m, sgn, range(rand, 6, 7.5)); rock(q.x, q.y, q.z, range(rand, 3, 5.5), range(rand, 2.6, 4), L.snow); }   // a cut in the rock
        for (let d = 0; d + 6 <= total; d += 6) {   // the guardrail: a post, and the rail to the next
          const a = beside(d, sgn, 0.7), b = beside(d + 6, sgn, 0.7); if (kept(d, sgn, 6) || gapAt(d, sgn) || gapAt(d + 6, sgn) || nearDist(a.x, a.y) < 0.6 || nearDist(b.x, b.y) < 0.6 || nearDist((a.x + b.x) / 2, (a.y + b.y) / 2) < 0.6) continue;
          const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, F = frameOf((a.x + b.x) / 2, (a.y + b.y) / 2, 0, (b.x - a.x) / l, (b.y - a.y) / l), g = new THREE.PlaneGeometry(l, 0.31, 1, 4), q = g.attributes.position;
          for (let i = 0; i < q.count; i++) { const row = Math.floor(i / 2); q.setY(i, q.getY(i) + 0.62 + (q.getX(i) < 0 ? a.z : b.z)); q.setZ(i, row % 2 ? 0.07 : row === 2 ? 0.02 : 0); }   // a steel beam's two ribs
          g.computeVertexNormals();
          paint(g, 0xb4babf); g.applyMatrix4(F.M); cells.of(F.cx, F.cy).plain.push(ni(g)); put(stem, 0x7c8287, a.x, a.y, a.z - 0.1, 0, 0.3, 1.5, 0.3); stats.rails++;
        }
      } else if (L.kind === "trucks") {
        for (let d = 0; d + 60 < total;) {
          const W = range(rand, 62, 84); if (d + W > total) break;
          const p = at(d + W / 2), D = 46, off = p.hw + 5 + D / 2, F = frameOf(p.x - sgn * p.uy * off, p.y + sgn * p.ux * off, p.z, sgn * p.ux, sgn * p.uy);
          if (rand() < 0.86 && !kept(d, sgn, W) && mine(F.cx, F.cy)) lot("depot", F, W, D, { setback: 23, bl: W - range(rand, 14, 24), bd: 18, wallWish: range(rand, 8, 13), snow: L.snow });
          d += W + 4;
        }
      } else {
        for (let d = 20; d < total; d += range(rand, 90, 170)) {   // a run of concrete barrier, then open land
          const run = range(rand, 180, 340);
          for (let m = 0; m < run && d + m + 6 <= total; m += 6) {
            if (kept(d + m, sgn, 6)) continue;
            const a = beside(d + m, sgn, 3.6), b = beside(d + m + 6, sgn, 3.6); if (nearDist(a.x, a.y) < 3.3 || nearDist(b.x, b.y) < 3.3 || !mine(a.x, a.y)) continue;
            const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, F = frameOf((a.x + b.x) / 2, (a.y + b.y) / 2, 0, (b.x - a.x) / l, (b.y - a.y) / l), h = capFor(3.3), za = landAt(a.x, a.y, a.z), zb = landAt(b.x, b.y, b.z), g = new THREE.BoxGeometry(l - 0.08, h + 0.8, 0.22);
            const lean = (q) => { const y = q.attributes.position; for (let i = 0; i < y.count; i++) y.setY(i, y.getY(i) + (y.getX(i) < 0 ? za : zb)); return q; };   // its top and foot along the land's grade
            g.translate(0, (h + 0.8) / 2 - 0.8, 0); lean(g); paint(g, Math.floor(m / 6) % 2 ? 0xbcb7ab : 0xb1aca0); g.applyMatrix4(F.M); cells.of(F.cx, F.cy).plain.push(ni(g));
            const c = new THREE.BoxGeometry(l, 0.16, 0.36); c.translate(0, h, 0); lean(c); paint(c, L.snow ? SNOW : 0x3f6f78); c.applyMatrix4(F.M); cells.of(F.cx, F.cy).plain.push(ni(c)); stats.barriers++;
          }
          d += run;
        }
        for (let d = 5; d < total; d += 34) if (rand() < 0.7 && !kept(d, sgn, 25)) { const q = beside(Math.min(total, d + rand() * 25), sgn, range(rand, 11, 40)); pine(q.x, q.y, q.z, range(rand, 6, 10), L.snow); }
      }
    }
    if (L.snow) snowOn(s, total, at, gapAt, L.deep);
  }
  /* SNOW ON THE LAND: a sheet each side from the road's edge out to SHEET m, banked by the plow along the edge, and the snow left between the wheel tracks. Never on another road. */
  function snowOn(s, total, at, gapAt, deep = false) {
    const OFF = [-0.15, 0.8, 1.7, 4, 16, 38], UP = deep ? [0.05, 1.5, 1.35, 0.8, 0.45, 0.3] : [0.03, 0.75, 0.6, 0.16, 0.12, 0.12], lanes = Math.max(1, s.road.lanes ?? 1);
    const quad = (a, b, c, d, hex) => { const x = (a.x + c.x) / 2, y = (a.y + c.y) / 2, g = new THREE.BufferGeometry(), P = (q) => [q.x, q.h, q.y]; g.setAttribute("position", new THREE.Float32BufferAttribute([...P(a), ...P(b), ...P(c), ...P(a), ...P(c), ...P(d)], 3)); g.computeVertexNormals(); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(12), 2)); paint(g, hex); cells.of(x, y).yard.push(g); };
    for (let d = 0; d < total - 0.5; d += 8) {
      const e = Math.min(total, d + 8), p = at(d), q = at(e);
      for (const sgn of [1, -1]) {
        const row = (w) => OFF.map((o, i) => { const x = w.x - sgn * w.uy * (w.hw + o), y = w.y + sgn * w.ux * (w.hw + o), land = landAt(x, y, w.z), f = Math.min(1, o / 6); return { x, y, h: Math.max(land, w.z * (1 - f) + land * f) + UP[i], ok: (nearDist(x, y) > o * 0.9 - 0.05 || nearDist(x, y) > 3) && mine(x, y) }; });
        if (gapAt(d, sgn) || gapAt(e, sgn)) continue;
        const A = row(p), B = row(q);
        for (let i = 0; i + 1 < OFF.length; i++) if (A[i].ok && A[i + 1].ok && B[i].ok && B[i + 1].ok && (!i || [[A[i], A[i + 1]], [B[i], B[i + 1]], [A[i], B[i + 1]], [A[i + 1], B[i]], [A[i + 1], B[i + 1]]].every(([u, v]) => [0.25, 0.5, 0.75].every((f) => nearDist(u.x + (v.x - u.x) * f, u.y + (v.y - u.y) * f) > 0.3)))) { sgn > 0 ? quad(A[i], A[i + 1], B[i + 1], B[i], i < 3 ? 0xdfe6ee : SNOW) : quad(A[i], B[i], B[i + 1], A[i + 1], i < 3 ? 0xdfe6ee : SNOW); stats.snow++; }
      }
      const on = (w, off, up = 0.018) => ({ x: w.x - w.uy * off, y: w.y + w.ux * off, h: w.z + up });
      /* NO LANES TO SEE (sideroads.js buryLines, sim/bare.js): packed snow from edge to edge, and through it the tracks of whoever went before, each pair of wheels wandering across the road as its driver did, over the lines that are not
         there. At the ends the snow thins, with the slush between the wheels of each lane, and the lines show. */
      if (buried(d, total) && buried(e, total)) quad(on(p, -p.hw + 0.7, 0.034), on(p, p.hw - 0.7, 0.034), on(q, q.hw - 0.7, 0.034), on(q, -q.hw + 0.7, 0.034), deep ? DEEP_ROAD : SNOW_ROAD);   // over the painted edges too (world.js Y_PAINT): the banks show where the road ends
      const track = (w, x, i) => oldLine(i, x, total, lanes * LANE) - (lanes * LANE) / 2;   // the ones a car holds the road better in (sim/tracks.js)
      for (let i = 0; i < lanes; i++) {
        const c0 = track(p, d, i), c1 = track(q, e, i);
        if (buried(d, total)) for (const k of [-0.7, 0.7]) quad(on(p, c0 + k - 0.17, 0.04 + 0.003 * (i % 3)), on(p, c0 + k + 0.17, 0.04 + 0.003 * (i % 3)), on(q, c1 + k + 0.17, 0.04 + 0.003 * (i % 3)), on(q, c1 + k - 0.17, 0.04 + 0.003 * (i % 3)), darkOf(TRACKS.OLD, deep));
        else quad(on(p, c0 - 0.38), on(p, c0 + 0.38), on(q, c1 + 0.38), on(q, c1 - 0.38), 0x9aa2ab);   // between the wheels
      }
      for (const side of [1, -1]) quad(...(side > 0 ? [on(p, p.hw - 0.75), on(p, p.hw), on(q, q.hw), on(q, q.hw - 0.75)] : [on(p, -p.hw), on(p, -p.hw + 0.75), on(q, -q.hw + 0.75), on(q, -q.hw)]), 0xc9d1da);
    }
  }

  /* corners first: at some corners of each junction a shop (which WISHES to be a mid-rise) or a parking lot */
  for (const j of sc.lay?.places?.length ? [] : junctions) {
    const legs = [];
    for (const r of roads) for (const [i, k] of [[0, 1], [r.pts.length - 1, r.pts.length - 2]]) {
      const e = r.pts[i], q = r.pts[k];
      if (e && q && Math.hypot(e.x - j.at.x, e.y - j.at.y) < 25) { const l = Math.hypot(q.x - e.x, q.y - e.y) || 1; legs.push(Math.atan2((q.y - e.y) / l, (q.x - e.x) / l)); }
    }
    legs.sort((a, b) => a - b);
    if (legs.length < 3) continue;
    for (let i = 0; i < legs.length; i++) {
      const a = legs[i], b = i + 1 < legs.length ? legs[i + 1] : legs[0] + Math.PI * 2, gap = b - a;
      if (gap < 0.9 || gap > 2.8 || rand() > 0.75) continue;
      const mid = (a + b) / 2, zx = Math.cos(mid), zy = Math.sin(mid), shop = rand() < 0.55;
      const W = shop ? range(rand, 16, 22) : 24, D = shop ? 18 : 22;
      for (let r = 8; r < 60; r += 1.5) {
        const F = frameOf(j.at.x + zx * r, j.at.y + zy * r, j.at.z ?? 0, zy, -zx);   // x = (zy, -zx), so z = (zx, zy): away from the junction
        if (lot(shop ? "shop" : "parking", F, W, D, { corner: true, minD: range(rand, 3, 9), setback: 3, bl: W - 4, bd: D - 6, wallWish: range(rand, 9, 18) })) { stats.corners++; break; }
      }
    }
  }

  /* the roads with a look of their own first, then the frontage, strip by strip, both sides */
  if (sc.roadLooks) for (const s of strips) { const L = lookOf(s); if (L) ownLook(s, L); }
  /* a lap with places has theirs in the frontage's stead (three/places.js), but for the side roads' own looks above */
  for (const s of sc.lay?.places?.length ? [] : strips) {
    if (sc.roadLooks && lookOf(s)) continue;
    const cum = [0]; for (let i = 0; i + 1 < s.pts.length; i++) cum.push(cum[i] + Math.hypot(s.pts[i + 1].x - s.pts[i].x, s.pts[i + 1].y - s.pts[i].y));
    const total = cum[cum.length - 1], at = (d) => { let i = 0; while (i + 2 < cum.length && cum[i + 1] < d) i++; const a = s.pts[i], b = s.pts[i + 1], l = cum[i + 1] - cum[i] || 1, t = Math.max(0, Math.min(1, (d - cum[i]) / l)); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z ?? 0, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l }; };
    const big = s.kind === "arterial" || s.kind === "highway", coll = s.kind === "collector";
    for (const sgn of [1, -1]) {
      for (let d = 0; d < total;) {
        const W = big ? range(rand, 30, 38) : coll ? range(rand, 20, 24) : range(rand, 15, 21);
        if (d + W > total + 0.01) break;
        const p = at(d + W / 2), D = big ? 30 : 24;
        const kind = big ? (rand() < 0.3 ? "parking" : "shop") : coll ? (rand() < 0.22 ? "shop" : "house") : "house";
        const off = s.hw + WK + D / 2, F = frameOf(p.x + sgn * -p.uy * off, p.y + sgn * p.ux * off, p.z, sgn * p.ux, sgn * p.uy);
        // F.Z is (-Xy, Xx) = sgn * (-uy, ux): away from the road. Its -z faces the road.
        const bl = kind === "shop" ? (big ? range(rand, 20, 28) : range(rand, 10, 14)) : range(rand, 9, 12), bd = kind === "shop" ? (big ? range(rand, 11, 15) : range(rand, 8, 10)) : range(rand, 7.5, 9.5);
        const setback = big ? range(rand, 9, 13) : coll ? range(rand, 7, 9) : range(rand, 5, 8);
        if (rand() < 0.88) lot(kind, F, W, D, { setback, bl, bd, bx: range(rand, -(W - bl) / 2 + 0.5, (W - bl) / 2 - 0.5) * 0.7, wallWish: kind === "shop" ? range(rand, 6, 12) : range(rand, 3.2, 5.6) });
        d += W;
      }
    }
  }

  /* ---- merge each cell into a wall mesh and a plain one ---- */
  const wallM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: wallMat.tex.map, emissive: 0xffffff, emissiveMap: wallMat.tex.emissive, emissiveIntensity: wallMat.tex.emissive ? 0.9 : 0, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, flatShading: true });
  const plainM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, flatShading: true });
  /* a yard laid on the hills is drawn a hair in front of the land by the depth test's own offset, not lifted off it: lifted, its edge was a step the post pass (nightraster/post.js) outlined in a dotted
     line that crawled as you drove (Jay, 18 December: "dots moving across the terrain") */
  const yardM = plainM.clone(); yardM.polygonOffset = true; yardM.polygonOffsetFactor = -1; yardM.polygonOffsetUnits = -4;
  const rockM = plainM.clone();   // rock's own wear (wear.js), or a cut in it is as smooth as a wall
  yardM.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = ${RASTER.laidAlpha};`); };   // told to the small-picture looks as lying on the ground (nightraster/palette.js)
  for (const c of cells.cells.values()) for (const [list, m, kind] of [[c.wall, wallM, "scenery-wall"], [c.plain, plainM, "scenery"], [c.yard, yardM, "scenery"], [c.rock, rockM, "scenery"]]) {
    if (!list.length) continue;
    const g = mergeGeometries(list, false);
    const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; o.userData = { kind }; add(o, group); out.meshes.push(o);
    for (const q of list) q.dispose();
  }
  out.materials = [wallM, plainM, yardM]; out.rocks = rockM;
  out.stats = { ...stats, lots: out.lots.length, continuations: out.continuations.length, ends: ends.length, tallest: out.lots.reduce((m, l) => Math.max(m, l.h), 0) };
  return out;
}
