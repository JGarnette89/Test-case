/* =====================================================================
   THE FAR VIEW'S CHECK (Jay, 24 December 2026: "can we show what's coming up next?"; three/farland.js). No GPU: the world is built in Node, and what the far view would hand over is read.
     1. IT IS TRUE: the far road runs at the road's own height all round the lap, its edges where the road's edges are, and the land beside it at the land's own height; the side roads are on it too.
     2. NOTHING HANGS: every row of the strip is joined to the next, right round the lap, and the country past the land's edge begins at the land's own height there.
     3. THE TRAFFIC'S HAZE IS AS IT WAS: a car shows nothing at the depth where lowcam.js's haze is total, and all of itself where that haze starts, for every car in every weather; so new traffic, placed past the end, is still never seen to appear.
     4. FROM THE EYE: the rows ahead are handed over and most of those behind are not; no far tree is packed where the near ones stand; the farther, the fewer; in fog there is no far view.
     5. THE BIG THINGS are drawn from far off and the small ones only near.
   SABOTAGE (each must be caught here, every run): a road 3 m too high fails 1; a row left out fails 2; a haze that ends 30 m early fails 3.
   Run: node tools/verify-farland.mjs
   ===================================================================== */
import * as THREE from "three";
import { layoutOf, LAP, heightAt, lapAt, uOf } from "../src/game/sections.js";
import { endlessMap } from "../src/game/endless.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { buildWorld } from "../src/game/three/world.js";
import { stripOf, pavingOf, newFarLand, carShown, sightIn, SIGHT, thinned, ROW } from "../src/game/three/farland.js";
import { newScenery } from "../src/game/three/scenery.js";
import { hazeFor, fogFor, lowCamFor } from "../src/game/lowcam.js";
import { CAR_IDS } from "../src/game/cars.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const worldOf = (s) => { const lay = layoutOf(s, { sides: true }), ld = loadMap(endlessMap(0.12, { sections: true, lay })); return { lay, W: buildWorld({ lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }) }; };

/* how far the far road is from the road's own height, at the pieces' corners and half way along them; and how much of the lap it covers */
const roadOff = (site, S, P, lift = 0) => {
  let most = 0, n = 0; const seen = new Set();
  for (let k = 0; k < S.N; k++) { const q = P.row.indexOf(k), at = (c) => [P.pos[(q * 4 + c) * 3], P.pos[(q * 4 + c) * 3 + 1] + lift, P.pos[(q * 4 + c) * 3 + 2]], A = at(0), B = at(1), C = at(2), D = at(3), u = k * (LAP / S.N); seen.add(k);
    for (const f of [0, 0.5]) { const z = (A[1] + (B[1] - A[1]) * f + D[1] + (C[1] - D[1]) * f) / 2; most = Math.max(most, Math.abs(z - site.roadZ(u + (f * LAP) / S.N))); n++; } }
  return { most, n, rows: seen.size };
};
const joined = (rows, S) => { let gaps = 0; for (let i = 0; i < S.N; i++) { const a = new Set(rows[i]), next = ((i + 1) % S.N) * S.cols, own = i * S.cols; for (let j = 0; j < S.cols; j++) if (!a.has(own + j) || !a.has(next + j)) gaps++; } return gaps; };

for (const s of [6, 7]) {
  const { lay, W } = worldOf(s), { site } = W.places, S = stripOf(site, W.landAt), P = pavingOf(site, S, W.places.roads), du = LAP / S.N;
  if (s === 6) console.log("1. IT IS TRUE");
  const R = roadOff(site, S, P);
  check(R.rows === S.N && R.most < 0.6, `seed ${s}: the far road is within ${R.most.toFixed(2)} m of the road's own height at ${R.n} places round the lap`);
  check(roadOff(site, S, P, 3).most > 0.6, `seed ${s}: (a far road 3 m too high would be caught)`);
  let side = 0, wide = 0; for (let i = 0; i < S.N; i++) { const u = i * du, p = lapAt(u, lay), v = (i * S.cols) * 3, d = Math.hypot(S.pos[v] - p.x, S.pos[v + 2] - p.y); wide = Math.max(wide, Math.abs(d - site.edge(u) - 0.6)); }
  check(wide < 0.05, `seed ${s}: its right edge is the road's (${wide.toFixed(3)} m)`);
  let land = 0, n = 0; for (let i = 0; i < S.N; i++) for (let j = 1; j < S.C; j++) { const v = (i * S.cols + j) * 3; land = Math.max(land, Math.abs(S.pos[v + 1] - W.landAt(S.pos[v], S.pos[v + 2]))); n++; }
  check(land < 0.01, `seed ${s}: the land beside it is the land (${n} places, ${land.toFixed(3)} m)`);
  const others = W.places.roads.filter((r) => /^lanes-\d{3}-/.test(String(r.id))); for (const r of others) { const q = r.pts[Math.floor(r.pts.length / 2)]; let near = Infinity; for (let k = 0; k < P.row.length; k++) { const c = [0, 1, 2].map((t) => (P.pos[k * 12 + t] + P.pos[k * 12 + 6 + t]) / 2); near = Math.min(near, Math.hypot(c[0] - q.x, c[2] - q.y)); } if (near < ROW) side++; }
  check(others.length > 3 && side === others.length, `seed ${s}: ${side} of ${others.length} pieces of side road are on it`);

  if (s === 6) console.log("2. NOTHING HANGS");
  const scene = new THREE.Scene(); scene.add(W.group); const F = newFarLand(scene, W), rows = [];
  { const ix = F.land.geometry.index.array; for (let i = 0; i < S.N; i++) rows.push([]); const nv = S.N * S.cols; let t = 0; for (; t < ix.length; t += 3) if (ix[t] < nv) rows[Math.floor(Math.min(...[0, 1, 2].map((k) => Math.floor(ix[t + k] / S.cols))) === 0 && [0, 1, 2].some((k) => Math.floor(ix[t + k] / S.cols) === S.N - 1) ? S.N - 1 : Math.min(...[0, 1, 2].map((k) => Math.floor(ix[t + k] / S.cols))))].push(ix[t], ix[t + 1], ix[t + 2]); }
  check(joined(rows, S) === 0, `seed ${s}: ${S.N} rows of ${S.cols}, each joined to the next, the last to the first`);
  check(joined(rows.map((r, i) => (i === 5 ? [] : r)), S) > 0, `seed ${s}: (a row left out would be caught)`);
  let step = 0; for (let i = 0; i < S.N; i++) { const a = (i * S.cols + S.C + 8) * 3, b = a + 3, run = Math.hypot(S.pos[b] - S.pos[a], S.pos[b + 2] - S.pos[a + 2]); step = Math.max(step, Math.abs(S.pos[b + 1] - S.pos[a + 1]) / run); }
  check(step < 0.45, `seed ${s}: past the land's edge the country goes on from it (the steepest first step is ${(step * 100).toFixed(0)}%)`);

  if (s === 6) console.log("4. FROM THE EYE");
  const cam = new THREE.PerspectiveCamera(72, 0.45, 0.5, 5300), look = (u) => { const p = lapAt(u, lay), z = heightAt(u, lay); cam.position.set(p.x, z + 3, p.y); cam.lookAt(p.x + Math.cos(p.h) * 20, z, p.y + Math.sin(p.h) * 20); cam.updateMatrixWorld(true); return p; };
  let sees = 0, looks = 0, close = Infinity, most = 0, trees = 0, treesNear = 0;
  for (const u of [500, 3000, 9000, 12500, 15000]) {
    const p = look(u); F.setLook({ time: "day", season: "summer" }); F.update(cam, 465, 5200, 1830, false); looks++;
    const ix = F.land.geometry.index.array, k = F.land.geometry.drawRange.count, has = new Set(); for (let t = 0; t < k; t += 3) has.add(ix[t]);
    let all = true; for (let d = 400; d < 3000; d += ROW) { const i = Math.round((((u + d) % LAP) + LAP) % LAP / du) % S.N; if (!has.has(i * S.cols)) all = false; } if (all) sees++;
    most = Math.max(most, k / 3);
    for (const m of F.sets) for (let i = 0; i < m.count; i++) { const M = m.instanceMatrix.array, d = Math.hypot(M[i * 16 + 12] - p.x, M[i * 16 + 14] - p.y); close = Math.min(close, d); trees++; if (d < 900) treesNear++; }
  }
  check(sees === looks, `seed ${s}: from ${looks} places, every row of the road ahead is there (at most ${most} triangles of land)`);
  check(trees > 500 && close > 465 - 125, `seed ${s}: ${trees} far trees, the nearest ${close.toFixed(0)} m off, inside the near ones' last metres`);
  F.update(cam, 465, 365, 1830, false); check(!F.group.visible, `seed ${s}: in fog, none of it`);

  if (s === 6) console.log("5. THE BIG THINGS");
  const N = newScenery(W); look(500); cam.userData.reach = 465; N.show([cam], cam.position); const fwd = cam.getWorldDirection(new THREE.Vector3());   // how far ahead, along the view, as scenery.js counts it
  let far = 0, small = 0, hid = 0; for (const { o, s: b, far: f } of N.things) { const d = b.center.clone().sub(cam.position).dot(fwd) - b.radius; if (o.userData.kind !== "place-chunk" || d < 700) continue; if (o.visible && f) far++; if (o.visible && !f) small++; if (!o.visible && !f) hid++; }
  check(far > 0 && small === 0 && hid > 10, `seed ${s}: past 700 m ahead, ${far} pieces of big things are drawn, and none of ${hid} of small ones`);
  F.dispose();
}

console.log("3. THE TRAFFIC'S HAZE IS AS IT WAS");
{
  let end = 0, start = 1, n = 0, early = 0;
  for (const id of CAR_IDS) for (const w of ["clear", "rain", "snow", "heavy"]) { const f = fogFor(id, lowCamFor(id), w); n++; end = Math.max(end, carShown(f.far, f.near, f.far)); start = Math.min(start, carShown(f.near, f.near, f.far)); early = Math.max(early, 1 - carShown(f.near + (f.far - f.near) / 2, f.near, f.far)); if (!(hazeFor(id, w).end > hazeFor(id, w).start)) end = 1; }
  check(end === 0 && start === 1 && early === 0, `${n} cars and weathers: nothing of a car at the haze's end, all of it at its start and half way`);
  const f = fogFor(CAR_IDS[0], lowCamFor(CAR_IDS[0]), "clear"); check(carShown(f.far - 30, f.near, f.far) > 0, "(a haze that ended 30 m early would be caught)");
  check(sightIn("fog") === 0 && SIGHT.clear > SIGHT.rain && SIGHT.rain > SIGHT.snow && SIGHT.snow > SIGHT.heavy && sightIn({ from: "clear", to: "rain", f: 0.5 }) === (SIGHT.clear + SIGHT.rain) / 2, "the air is shorter in worse weather, and changes with it");
  let k = 2; let less = true; for (let d = 300; d < 2400; d += 50) { const t = thinned(d); if (t.keep > k + 1e-9) less = false; k = t.keep; } check(less && thinned(400).keep === 1, "the farther off, the fewer the trees");
}
console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
void uOf;
