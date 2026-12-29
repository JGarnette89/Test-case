/* =====================================================================
   THE WORLD LAID ON ITS BANKED ROAD (game/bank.js; Jay, 28 December 2026: "Build banked curves"). DRAWING ONLY.

   Everything the world is made of was built on a road that is level from side to side: the pavement, its paint, the walls and rails along it, the other carriageway, the land, the towers, the tunnels, the trees. Rather than teach each of
   those to stand on a slope, and have one forget, the finished world is raised by the bank's lift, corner by corner, each by the lift where it stands. A thing is never moved sideways, and what stood upright still does.
   Then whatever asks how high the ground is gets the new answer (`groundAt`, `standAt`, `landAt`, the site's `roadBy`).
   The straights, most of a lap, have no lift and are not touched.
   ===================================================================== */
import * as THREE from "three";

const SMALL = 14;   // m: a thing this small that has a place of its own (a sign, its post) is moved whole, by the lift at its middle [instrument]
const FOLD = 0.002;   // m: an edge whose middle the bank would lift this much more or less than its ends' own mean is cut there [instrument: the paint lies 24 mm over the pavement and a ramp's 12; uncut, a 28 m wide piece that twists stood 42 mm off]
const SNOW = 0.012, COARSE = 0.04, FINE = new Set(["road", "junction", "paint-white", "paint-yellow", "other-road", "other-paint"]);   // m: a side road's snow lies 34 mm over it; and the rest, most of the world's triangles, is laid on no road
const KEEP = new Set(["ground", "far-ground"]);   // the land's corners are known by their number (places.js tintLand), and it lies half a metre under
const V = new THREE.Vector3();

/* A PIECE THAT TWISTS IS CUT SMALLER: a quad across six lanes is two flat triangles, and where the tilt comes on along it the fold between them stood above the paint. An edge is cut by what it is alone, so two pieces that share one are cut
   alike and no gap opens between them. */
function cutFine(o, lift, fold) {
  const g = o.geometry, pos = g.attributes.position, m = o.matrixWorld.elements; if (g.groups.length || !pos || o.isPoints || o.isLine) return 0;
  const A = pos.array, old = g.index?.array ?? null, n = old ? old.length : pos.count, ix = [], names = Object.keys(g.attributes), at = names.map((k) => g.attributes[k]), more = at.map(() => []);
  let next = pos.count, cut = 0; const X = [], Y = [], Z = new Float32Array(pos.count), z = (i) => (i < pos.count ? Z[i] : lift(x(i), y(i))), x = (i) => (i < pos.count ? A[i * 3] + m[12] : X[i - pos.count]), y = (i) => (i < pos.count ? A[i * 3 + 2] + m[14] : Y[i - pos.count]), mids = new Map();
  const mid = (a, b) => {   // the corner in the middle of an edge, or -1 where it needs none
    const ax = x(a), ay = y(a), bx = x(b), by = y(b), dx = bx - ax, dy = by - ay; if (dx * dx + dy * dy < 2) return -1;
    if (Math.abs(lift((ax + bx) / 2, (ay + by) / 2) - (z(a) + z(b)) / 2) <= fold) return -1;
    const k = a < b ? a * 1e7 + b : b * 1e7 + a, had = mids.get(k); if (had !== undefined) return had;
    const v = next++; X.push((ax + bx) / 2); Y.push((ay + by) / 2); at.forEach((q, j) => { const s = q.itemSize, get = (i, c) => (i < pos.count ? q.array[i * s + c] : more[j][(i - pos.count) * s + c]); for (let c = 0; c < s; c++) more[j].push((get(a, c) + get(b, c)) / 2); });
    mids.set(k, v); return v;
  };
  const lay = (a, b, c, deep) => {
    const p = deep < 6 ? mid(a, b) : -1, q = deep < 6 ? mid(b, c) : -1, r = deep < 6 ? mid(c, a) : -1, k = (p >= 0) + (q >= 0) + (r >= 0);
    if (!k) { ix.push(a, b, c); return; }
    cut++; deep++;
    if (k === 3) { lay(a, p, r, deep); lay(p, b, q, deep); lay(r, q, c, deep); lay(p, q, r, deep); }
    else if (k === 2) { if (p < 0) { lay(c, r, q, deep); lay(r, a, b, deep); lay(r, b, q, deep); } else if (q < 0) { lay(a, p, r, deep); lay(p, b, c, deep); lay(p, c, r, deep); } else { lay(b, q, p, deep); lay(q, c, a, deep); lay(q, a, p, deep); } }
    else if (p >= 0) { lay(a, p, c, deep); lay(p, b, c, deep); } else if (q >= 0) { lay(b, q, a, deep); lay(q, c, a, deep); } else { lay(c, r, b, deep); lay(r, a, b, deep); }
  };
  let any = false; for (let i = 0; i < pos.count; i++) if ((Z[i] = lift(x(i), y(i)))) any = true;
  if (!any) return 0;
  for (let i = 0; i < n; i += 3) { const a = old ? old[i] : i, b = old ? old[i + 1] : i + 1, c = old ? old[i + 2] : i + 2; if (Z[a] || Z[b] || Z[c]) lay(a, b, c, 0); else ix.push(a, b, c); }   // level at all three: on a straight
  if (!cut) return 0;
  names.forEach((k, j) => { const q = at[j], a = new q.array.constructor(next * q.itemSize); a.set(q.array); a.set(more[j], pos.count * q.itemSize); g.setAttribute(k, new THREE.BufferAttribute(a, q.itemSize, q.normalized)); });
  g.setIndex(next > 65535 ? new THREE.BufferAttribute(new Uint32Array(ix), 1) : new THREE.BufferAttribute(new Uint16Array(ix), 1));
  return cut;
}

/* One mesh, set of points or lines: `done` holds the corners already raised, since tiles share them. */
function raise(o, lift, done) {
  const m = o.matrixWorld.elements;
  if (o.isInstancedMesh) {
    const A = o.instanceMatrix.array; let any = false;
    for (let i = 0; i < o.count; i++) { V.set(A[i * 16 + 12], A[i * 16 + 13], A[i * 16 + 14]).applyMatrix4(o.matrixWorld); const z = lift(V.x, V.z); if (z) { A[i * 16 + 13] += z; any = true; } }
    if (any) { o.instanceMatrix.needsUpdate = true; o.boundingSphere = o.boundingBox = null; }
    return any;
  }
  const g = o.geometry, pos = g?.attributes.position; if (!pos) return false;
  const turned = m[0] !== 1 || m[5] !== 1 || m[10] !== 1 || m[1] || m[2] || m[4] || m[6] || m[8] || m[9];
  if (turned || m[12] || m[14]) {   // built about its own middle and then put somewhere: if it is turned or small it goes up whole
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (turned || g.boundingSphere.radius < SMALL) { V.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); const z = lift(V.x, V.z); if (z) { o.position.y += z; o.updateMatrixWorld(true); } return !!z; }
  }
  if (done.has(pos)) return false;
  done.add(pos);
  const A = pos.array; let any = false;
  for (let i = 0; i < A.length; i += 3) { const z = lift(A[i] + m[12], A[i + 2] + m[14]); if (z) { A[i + 1] += z; any = true; } }
  if (any) { pos.needsUpdate = true; if (g.boundingSphere) g.computeBoundingSphere(); if (g.boundingBox) g.computeBoundingBox(); }
  return any;
}

/* `world` (three/world.js buildWorld's answer) and its far land (three/farland.js), as built, raised by `bank` (game/bank.js bankOf). Once a world. */
export function bankWorld(world, farland, bank) {
  const { lift } = bank, done = new Set(), stats = { meshes: 0, cut: 0 };
  for (const root of [world.group, farland?.group]) {
    if (!root) continue;
    root.updateMatrixWorld(true);
    const all = []; root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) all.push(o); });
    for (const o of all) {
      const e = o.matrixWorld.elements; if (!o.isInstancedMesh && !done.has(o.geometry) && !KEEP.has(o.userData.kind) && e[0] === 1 && e[5] === 1 && e[10] === 1) { done.add(o.geometry); stats.cut += cutFine(o, lift, FINE.has(o.userData.kind) ? FOLD : o.userData.kind === "scenery" ? SNOW : COARSE); }
      if (raise(o, lift, done)) stats.meshes++;
    }
    root.traverse((o) => { const p = o.userData?.panel; if (p?.at && !done.has(p)) { done.add(p); p.at[1] += lift(p.at[0], p.at[2]); } });   // where a sign hangs, for the look that draws its own (sixteen/sprites.js)
  }
  /* the things kept as lists, that are drawn as the camera moves */
  const P = world.places, up = (l) => { for (const t of l ?? []) if (!done.has(t)) { done.add(t); t.z += lift(t.x, t.y); } };
  up(farland?.all); up(P?.trees); up(world.surroundings?.pines); up(P?.turbines); up(P?.mists);
  for (const l of P?.lamps ?? []) if (!done.has(l)) {   // the lamp, and the pool of its light on the road under it, on the road's own slope
    done.add(l); l.z += lift(l.x, l.y);
    if (l.px) {
      const { x, y } = l.px, z = lift(x, y), gx = (lift(x + 3, y) - lift(x - 3, y)) / 6, gy = (lift(x, y + 3) - lift(x, y - 3)) / 6; let over = 0;
      /* the pool is flat and a banked bend is a piece of a cone, which stands over it before and behind: raised by that much, or a mast's light ended in a straight edge across the lanes (seen drawn, 28 December) */
      if (z || gx || gy) for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, dx = Math.cos(a) * l.r, dy = Math.sin(a) * l.r; over = Math.max(over, lift(x + dx, y + dy) - z - gx * dx - gy * dy); }
      l.pz += z + over; l.gx += gx; l.gy += gy;
    }
  }
  const on = (f) => (f ? (x, y, ...a) => f(x, y, ...a) + lift(x, y) : f);
  world.groundAt = on(world.groundAt); world.standAt = on(world.standAt); world.landAt = on(world.landAt);
  if (P?.site) P.site.roadBy = on(P.site.roadBy);
  world.bank = bank; if (P) P.bank = bank;
  return stats;
}
