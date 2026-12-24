/* =====================================================================
   PLACES ALONG THE HIGHWAY (src/game/places.js, src/game/three/site.js, places.js, woods.js, placelife.js; Jay, 23 December 2026: "fill in the surrounding area with varying environment. Sometimes the user should
   feel like they're driving over a major city, or a rural road, something like the 401 in Ontario or even a winding mountain road with thick forest on each side of the road").
   Expectations are restated here, not read from the module's constants. Every negative assertion has its case-arose line directly above it.

     1. EVERY LAP HAS ALL FIVE, one place at a time, each believable beside the next (never forest against downtown), the first three a run comes to all different, and the same seed the same places.
     2. THE FOREST WINDS, and only the forest: swings a car feels, never tighter than the loop's own bends, none at a join or a ramp, easing in and out without a step.
     3. THE ROAD CODES KEEP THEIR ROADS: the sections, exits, work zones and shoulders of 300 seeds are what they were before the places (the hash verify-climbs holds), and the classic lap has no places.
     4. THE LAND NEVER COVERS THE ROAD in the scene the game builds, though the forest's hills and the city's streets move it (seen drawn, 23 December: grass over the left lane, seed 7 at u 800).
     5. NOTHING SOLID STANDS WHERE A CAR CAN BE: every wall, tower, rock, pole and trunk under the height of a truck is clear of the pavement by more than half a car.
     6. IT IS CHEAP: what is built along the road is a mesh every 160 m and no more, of one material.
     7. A GHOST KEEPS ITS LANE where this road winds and its own did not, and the other way round.
     8. A WRECK STAYS ON THE ROAD it was on, and stops at a wall that stands beside it (Jay, 23 December: "I had one wreck disappear under the road, on a hill in the city biome").
     9. THE SIGNS ARE TRUE: each says what kind of road comes next and how far it is.
    10. EVERY LAP HAS A TUNNEL (Jay, 23 December: "Add a tunnel first"), inside a forest and clear of every ramp, with room over each lane and beside it, the road in it lit by its lamps, and none for the truck's high camera.
   AND ALL OF IT AGAIN ON THE LAPS WITH SIDE ROADS (src/game/sideroads.js), which the game drives since the two were joined: `--sides`, run by itself at the end of a plain run. There 3 has no codes to keep and is left out; 2 also holds that the
   road's winding leaves a side road its room, 5 that nothing solid stands on a side road or within a car's reach of one, 9 that every sign names the exits that really come next, and 10 that no tunnel is beside a side road.
   Usage: node tools/verify-highwayplaces.mjs [sections, e.g. 1 4] [--sides]
   ===================================================================== */
import { createHash } from "node:crypto";
import { layoutOf as layoutBy, sideSigns, CLASSIC, LAP, lapAt, uOf, heightAt, junctions, poseOn, sectionsLoop, FIRST_FRAME } from "../src/game/sections.js";
import { placeAt, shareOf, windAt, FILL } from "../src/game/places.js";
import { endlessMap } from "../src/game/endless.js";
import { packTape, unpackGhost, newTape, recordAt } from "../src/game/runghost.js";
import { DEFAULT_CAR } from "../src/game/cars.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { buildWorld as buildFrom } from "../src/game/three/world.js";
import { BIG } from "../src/game/three/places.js";
import { roadLooks } from "../src/game/sideroads.js";
import { graphOf, junctionsOf } from "../src/sim/graph.js";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);
const SIDES = process.argv.includes("--sides"), layoutOf = (s) => layoutBy(s, { sides: SIDES });
const buildWorld = (sc, o) => buildFrom(sc.lay?.sides ? { ...sc, sideSigns: sideSigns(sc.lay), roadLooks: roadLooks(sc.lay), junctions: junctionsOf(graphOf(sc.loaded)) } : sc, o);   // as HighwayRun.js hands the stage a lap with side roads
if (SIDES) console.log("\nON THE LAPS WITH SIDE ROADS");
const mod = (x) => ((x % LAP) + LAP) % LAP;

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);   // [instrument]
const ALL = ["city", "metro", "country", "rural", "forest"];
const START_U = 1710;               // where a run's car is put [restated: verify-climbs]
const RADIUS = 600;                 // m, the loop's own bends: no swing is tighter [restated: verify-sections]
const SWING = 12;                   // m a winding forest road goes from side to side, at least, on the median lap [invented: more than three lanes, or it reads as straight]
const LAND_UNDER = 0.05;            // m the drawn land stays under the pavement [instrument: a climb's hollow on main's own land comes to 0.06 at seed 43; the climbs' own check holds its three seeds to 0.3]
const BODY = 1.5;                   // m from the pavement's edge a car whose middle is half a metre off the road can reach, with room [D: half of 1.9 m, and 0.5]
const TALL = 4.2;                   // m, a truck's height: what is higher is over the road, not beside it
const PLANS = "8608433c2417";       // [M, main a85ab1e: verify-climbs section 3's own hash over seeds 1 to 300]

if (on(1)) {
  console.log("1. EVERY LAP HAS ALL FIVE");
  let missing = 0, clash = 0, same = 0, three = 0, gap = 0, changes = 0, long = 0;
  for (const s of SEEDS) {
    const { places } = layoutOf(s), n = places.length, kinds = new Set(places.map((p) => p.kind));
    if (!ALL.every((k) => kinds.has(k))) missing++;
    let run = 0;
    places.forEach((p, i) => { const q = places[(i + 1) % n]; changes++; if ([p.kind, q.kind].sort().join() === "city,forest") clash++; if (p.kind === q.kind) same++; if (Math.abs(mod(p.at + p.length) - q.at) > 3) gap++; run += p.length; long = Math.max(long, p.length); });
    if (Math.abs(run - LAP) > n) gap++;
    const from = places.findIndex((p) => mod(START_U - p.at) < p.length), next = new Set([0, 1, 2, 3].map((i) => places[(from + i) % n].kind));
    if (next.size >= 3) three++;
  }
  console.log(`     case arose: ${SEEDS.length} laps, ${changes} changes of place, the longest place ${long} m`);
  check(missing === 0, `every lap has a city, the suburbs, the country, a back road and a forest (${missing} without)`);
  check(clash === 0, `no forest stands against downtown (${clash})`);
  check(gap === 0, `the places go round the lap with none missing between (${gap})`);
  check(same <= changes * 0.12, `one place turns into another, seldom into itself (${same} of ${changes})`);
  check(three >= SEEDS.length * 0.9, `the first four places a run comes to are of three kinds or more on ${three} of ${SEEDS.length} laps`);
  const A = layoutOf(11), B = layoutOf(11);
  check(JSON.stringify([A.places, A.winds]) === JSON.stringify([B.places, B.winds]) && JSON.stringify(A.places) !== JSON.stringify(layoutOf(12).places), "the same seed draws the same places, another seed others");
  let worst = 0, off = 0;
  for (let u = 0; u < LAP; u += 5) { const p = placeAt(A.places, u, LAP), q = placeAt(A.places, u + 5, LAP); let sum = 0; for (const k of ALL) { worst = Math.max(worst, Math.abs(shareOf(p, k) - shareOf(q, k))); sum += shareOf(p, k); } off = Math.max(off, Math.abs(sum - 1)); }
  check(worst < 0.04 && off < 1e-9, `one place fades into the next: no share moves more than ${(worst * 100).toFixed(1)}% in 5 m, and they always come to one whole`);
}

if (on(2)) {
  console.log("2. THE FOREST WINDS");
  const swings = []; let tight = Infinity, near = Infinity, out = 0, n = 0, step = 0, pts = 0;
  for (const s of SEEDS) {
    const lay = layoutOf(s), J = junctions(lay); let most = 0;
    for (const w of lay.winds) {
      n++; let lo = 0, hi = 0;
      for (let d = 0; d <= w.length; d += 4) {
        const u = w.at + d, a = lapAt(u - 4, lay), b = lapAt(u, lay), c = lapAt(u + 4, lay), A = Math.hypot(b.x - a.x, b.y - a.y), B = Math.hypot(c.x - b.x, c.y - b.y), C = Math.hypot(c.x - a.x, c.y - a.y), area = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
        if (area > 1e-9) tight = Math.min(tight, (A * B * C) / (4 * area));
        step = Math.max(step, Math.abs(A - 4)); pts++;
        const y = windAt(lay.winds, u, LAP); lo = Math.min(lo, y); hi = Math.max(hi, y);
        if (Math.abs(y) > 0.5 && shareOf(placeAt(lay.places, u, LAP), "forest") < 0.5) out++;
      }
      most = Math.max(most, hi - lo);
      for (const j of J) near = Math.min(near, ...[0, w.length].map((d) => { const q = mod(j.u - w.at - d); return Math.min(q, LAP - q); }), mod(j.u - w.at) < w.length ? -1 : Infinity);
    }
    swings.push(most);
  }
  swings.sort((a, b) => a - b); const mid = swings[swings.length >> 1], none = swings.filter((x) => x === 0).length;
  console.log(`     case arose: ${n} winding stretches on ${SEEDS.length} laps, ${pts} points; ${none} laps have no room for one; the median lap's road goes ${mid.toFixed(0)} m from side to side`);
  check(none <= SEEDS.length * 0.1 && mid >= SWING, `nearly every lap has a winding forest road, and its swings are wide enough to feel`);
  check(tight >= RADIUS, `no swing is tighter than the loop's bends (${tight.toFixed(0)} m, theirs ${RADIUS})`);
  check(near >= 60, `every winding stretch is clear of the joins and the ramps (nearest ${near.toFixed(0)} m)`);
  check(out === 0, `only the forest winds (${out} points outside it)`);
  check(step < 0.5, `it eases in and out with no step (4 m of road is ${(4 + step).toFixed(2)} m at most)`);
  check(!CLASSIC.winds && !CLASSIC.places, "the classic lap has neither places nor winding");
}

if (on(3) && !SIDES) {
  console.log("3. THE ROAD CODES KEEP THEIR ROADS");
  const one = (s) => { const l = layoutOf(s); return createHash("sha256").update(JSON.stringify([l.sections, l.interchanges, l.zones, l.shoulders, l.splits, l.startAt])).digest("hex").slice(0, 12); };
  const all = createHash("sha256"); for (let s = 1; s <= 300; s++) all.update(one(s));
  const got = all.digest("hex").slice(0, 12);
  check(got === PLANS, `300 codes' sections, exits, work zones and shoulders are what they were (${got})`);
}

if (on(4) || on(5) || on(6)) {
  const sceneOf = (lay) => { const ld = loadMap(endlessMap(0.12, { sections: true, lay })); return { lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }; };
  for (const s of [7, 9, 29, 4]) {
    const lay = layoutOf(s), sc = sceneOf(lay), W = buildWorld(sc), ground = W.group.children.find((o) => o.userData?.kind === "ground");
    if (on(4)) {
      if (s === 7) console.log("4. THE LAND NEVER COVERS THE ROAD");
      const pos = ground.geometry.attributes.position, P = ground.geometry.parameters, nx = P.widthSegments + 1, cw = P.width / P.widthSegments, cd = P.height / P.heightSegments, ox = ground.position.x - P.width / 2, oy = ground.position.z - P.height / 2;
      const drawn = (x, y) => { const u = (x - ox) / cw, v = (y - oy) / cd, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, q = (a, b) => pos.getY(b * nx + a), a = q(i, j), b = q(i + 1, j), c = q(i, j + 1), d = q(i + 1, j + 1); return fx + fy <= 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy); };
      let worst = Infinity, at = "", n = 0, hills = 0, streets = 0;
      for (const r of sc.loaded.roads) for (let i = 0; i + 1 < r.pts.length; i++) for (const e of [r.left, r.pts, r.right]) for (const f of [0, 0.25, 0.5, 0.75]) {
        const a = e[i], b = e[i + 1], x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = r.pts[i].z + (r.pts[i + 1].z - r.pts[i].z) * f, gap = z - drawn(x, y); n++;
        if (gap < worst) { worst = gap; at = `${r.id}, u ${uOf(x, y).toFixed(0)}`; }
      }
      for (let u = 0; u < LAP; u += 40) for (const off of [70, -70, 140]) { const p = lapAt(u, lay), d = drawn(p.x - Math.sin(p.h) * off, p.y + Math.cos(p.h) * off) - heightAt(u, lay); if (d > 10) hills++; if (d < -9) streets++; }
      console.log(`     case arose: seed ${s}, ${n} points on the pavement; beside it the land stands 10 m over the road at ${hills} places and 9 m under it at ${streets}`);
      check(hills > 10 && streets > 10 && worst >= LAND_UNDER, `seed ${s}: the land is under the pavement everywhere (closest ${worst.toFixed(2)} m, ${at})`);
    }
    if (on(5)) {
      if (s === 7) console.log("5. NOTHING SOLID STANDS WHERE A CAR CAN BE");
      /* the road's own edges, as offsets from the loop's line every 4 m (the widest of the pavement within 6 m) */
      const N = Math.ceil(LAP / 4), R = new Float32Array(N).fill(-99), L = new Float32Array(N).fill(-99);
      const off = (x, y) => { const u = uOf(x, y, lay), p = lapAt(u, lay); return { u, o: -(x - p.x) * Math.sin(p.h) + (y - p.y) * Math.cos(p.h) }; };
      for (const r of sc.loaded.roads.filter((q) => /^lanes-\d\d?-/.test(q.id))) for (const [e, T, k] of [[r.right, R, 1], [r.left, L, -1]]) for (let i = 0; i + 1 < e.length; i++) for (const f of [0, 0.5]) { const q = off(e[i].x + (e[i + 1].x - e[i].x) * f, e[i].y + (e[i + 1].y - e[i].y) * f), c = Math.floor(mod(q.u) / 4) % N; for (const j of [-1, 0, 1]) { const m = (c + j + N) % N; T[m] = Math.max(T[m], q.o * k); } }
      let close = Infinity, where = "", n = 0, up = 0, closeS = Infinity, whereS = "", beside = 0;
      /* how far a point is past the pavement of the nearest side road, or null where it is far off or not between that road's surface and a truck's roof */
      const SR = sc.loaded.roads.filter((q) => /^lanes-\d{3}-/.test(q.id)).flatMap((r) => r.pts.slice(0, -1).map((a, k) => ({ a, b: r.pts[k + 1], r: r.right[k], l: r.left[k] }))), cell = new Map(), key = (x, y) => `${Math.floor(x / 40)},${Math.floor(y / 40)}`;
      for (const g of SR) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(g.a.x + i * 40, g.a.y + j * 40); cell.set(k, [...(cell.get(k) ?? []), g]); }
      const onSide = (x, y, z) => { let best = null, zr = 0; for (const g of cell.get(key(x, y)) ?? []) { const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l = Math.hypot(dx, dy) || 1, t = ((x - g.a.x) * dx + (y - g.a.y) * dy) / (l * l); if (t < -0.2 || t > 1.2) continue; const o = ((y - g.a.y) * dx - (x - g.a.x) * dy) / l, e = o > 0 ? Math.hypot(g.r.x - g.a.x, g.r.y - g.a.y) : Math.hypot(g.l.x - g.a.x, g.l.y - g.a.y), d = Math.abs(o) - e; if (best == null || d < best) { best = d; zr = g.a.z ?? 0; } } return best != null && best < 30 && z > zr + 0.35 && z < zr + TALL ? best : null; };
      const see = (x, z, y, what) => { const q = off(x, y), i = Math.floor(mod(q.u) / 4) % N, h = z - heightAt(q.u, lay); if (SIDES && q.o > 0) { const d = onSide(x, y, z); if (d != null) { beside++; if (d < closeS) { closeS = d; whereS = `${what}, u ${q.u.toFixed(0)}, ${q.o.toFixed(1)} m across`; } } } if (h < 0.35) return; if (h > TALL) { up++; return; } if (Math.abs(q.o) > 60) return; const d = q.o > 0 ? q.o - R[i] : -q.o - L[i]; n++; if (d < close) { close = d; where = `${what}, u ${q.u.toFixed(0)}, ${q.o.toFixed(1)} m across`; } };
      /* every built triangle, a point each 2 m of it: a house's walls have no corner between the ground and a truck's roof (one stood across the lanes, 23 December, seed 9 at u 16610, and its corners alone said nothing) */
      for (const c of W.places.chunks) {
        const p = c.geometry.attributes.position, V = (i) => [p.getX(i), p.getY(i), p.getZ(i)];
        for (let i = 0; i < p.count; i += 3) {
          const A = V(i), B = V(i + 1), C = V(i + 2), q = off((A[0] + B[0] + C[0]) / 3, (A[2] + B[2] + C[2]) / 3), z = heightAt(q.u, lay), size = Math.max(Math.hypot(...A.map((v, k) => v - B[k])), Math.hypot(...A.map((v, k) => v - C[k])), Math.hypot(...B.map((v, k) => v - C[k])));
          if (Math.max(A[1], B[1], C[1]) < z + 0.2 || Math.min(A[1], B[1], C[1]) > z + TALL + 1 || Math.abs(q.o) > (SIDES && q.o > 0 ? 420 : 45) + size) continue;
          const m = Math.max(1, Math.min(40, Math.ceil(size / 2)));
          for (let a = 0; a <= m; a++) for (let b = 0; a + b <= m; b++) { const k = 1 - (a + b) / m; see(...[0, 1, 2].map((t) => A[t] * k + (B[t] * a) / m + (C[t] * b) / m), "built"); }
        }
      }
      const built = n; for (const t of W.places.trees) see(t.x, t.z + 1, t.y, "a trunk");
      console.log(`     case arose: seed ${s}, ${built} points of built things and ${n - built} trunks beside the road under ${TALL} m, ${up} points higher`);
      check(built > 2000 && n > built && close >= BODY, `seed ${s}: the nearest solid thing is ${close.toFixed(2)} m past the pavement (${where})`);
      if (SIDES) check(beside > 100 && closeS >= BODY, `seed ${s}: and ${closeS.toFixed(2)} m past a side road's (${whereS}; ${beside} points within 30 m of one)`);
    }
    if (on(6)) {
      if (s === 7) console.log("6. IT IS CHEAP");
      const C = W.places.chunks.filter((o) => !o.userData.far), mats = new Set(W.places.chunks.map((o) => o.material)), T = W.places.chunks.map((o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3), most = Math.max(...T), sum = T.reduce((a, b) => a + b, 0), big = W.places.chunks.length - C.length;   // the big things, seen from far off, are poured apart in pieces of BIG m (places.js)
      check(C.length <= Math.ceil(LAP / 160) && big > 0 && big <= Math.ceil(LAP / BIG) && mats.size === 1, `seed ${s}: ${C.length} meshes round the lap and ${big} of big things, of one material`);
      check(most <= 6000 && sum <= 180000, `seed ${s}: the fullest piece has ${most} triangles, the lap ${sum}`);
    }
  }
}

if (on(9)) {
  console.log("9. THE SIGNS ARE TRUE");
  let n = 0, wrong = 0, order = 0, empty = 0;
  for (const s of [7, 9, 29]) {
    const lay = layoutOf(s), ld = loadMap(endlessMap(0.12, { sections: true, lay })), W = buildWorld({ lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] });
    for (const t of W.places.told) {
      n++;
      if (t.exits) {   // on a lap with side roads: the exits that leave at the next fork, by name
        const S = lay.sides, d = (q) => mod(q.fork - t.u), next = S.filter((q) => q.exits && d(q) > 400).sort((a, b) => d(a) - d(b))[0], i = S.indexOf(next), names = (next.exits === 2 ? [S[i + 1], next] : [next]).map((q) => q.name.toUpperCase());
        if (JSON.stringify(names) !== JSON.stringify(t.exits) || Math.abs(d(next) - t.m) > 260) wrong++; continue;
      }
      if (!t.says.length) empty++;
      if (t.says.length > 1 && t.says[0].m > t.says[1].m) order++;
      for (const q of t.says) { const at = (d) => shareOf(placeAt(lay.places, t.u + d, LAP), q.kind); if (!(at(q.m + 420) > 0.5 && at(q.m - 420) < 0.5)) wrong++; }   // it begins within a sign's half kilometre of where the sign says
    }
  }
  console.log(`     case arose: ${n} signs on 3 laps`);
  /* nothing stands between a driver and a sign beside the road: the way to its middle from the right lane 60, 40 and 20 m before it (a power pole stood across "TUNNEL 500 m", seed 4 at u 2183, seen drawn 23 December) */
  let across = 0, looks = 0, what = "";
  for (const s of [4, 7, 9]) {
    const lay = layoutOf(s), ld = loadMap(endlessMap(0.12, { sections: true, lay })), W = buildWorld({ lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }), S = W.places.site, faces = [];
    W.places.group.traverse((o) => { if (o.userData?.kind === "board") { const q = S.unroll(o.position.x, o.position.z); if (q.off > S.edge(q.u) && o.geometry.parameters.width > 2) faces.push({ x: o.position.x, y: o.position.z, z: o.position.y, u: q.u }); } });
    const solid = W.places.trees.filter((t) => t.h > 3).map((t) => [t.x, t.z, t.y, 0.5, 99]);
    for (const c of W.places.chunks) { const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { const y = [0, 1, 2].map((k) => p.getY(i + k)); solid.push([(p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, Math.min(...y), (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, 0.3, Math.max(...y)]); } }
    for (const f of faces) {
      const near = solid.filter((q) => Math.abs(q[0] - f.x) < 70 && Math.abs(q[2] - f.y) < 70);
      for (const d of [60, 40, 20]) {
        const p = lapAt(mod(f.u - d), lay), o = S.edge(f.u) - 1.8, ex = p.x - Math.sin(p.h) * o - f.x, ey = p.y + Math.cos(p.h) * o - f.y, ez = heightAt(mod(f.u - d), lay) + 2 - f.z, l = ex * ex + ey * ey; looks++;
        if (near.some(([x, lo, y, r, hi]) => { const dx = x - f.x, dy = y - f.y, k = (dx * ex + dy * ey) / l, z = f.z + ez * k, hit = k * Math.sqrt(l) > 1.5 && k < 0.95 && Math.hypot(dx - ex * k, dy - ey * k) < r && lo < z && hi > z; if (hit) what = `seed ${s}, u ${f.u.toFixed(0)}, ${d} m before`; return hit; })) across++;
      }
    }
  }
  check(looks > 20 && across === 0, `nothing stands across a sign beside the road as it is driven up to (${across} of ${looks} looks${what && ", " + what})`);
  check(n > 20 && empty === 0 && wrong === 0 && order === 0, `every sign names a kind of road that begins where it says, the nearer first (${wrong} wrong, ${order} out of order, ${empty} with nothing to say)`);
}

if (on(8)) {
  console.log("8. A WRECK STAYS ON THE ROAD");
  /* every place a car's middle can come to rest: anywhere on the pavement and 3 m past its edges, all round the lap */
  for (const s of [7, 9]) {
    const lay = layoutOf(s), ld = loadMap(endlessMap(0.12, { sections: true, lay })), W = buildWorld({ lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }), S = W.places.site;
    let low = 0, high = 0, n = 0, city = 0, through = -Infinity, held = 0, over = 0;
    for (let u = 0; u < LAP; u += 9) {
      const p = lapAt(u, lay), R = S.edge(u); if (shareOf(placeAt(lay.places, u, LAP), "city") > 0.9) city++;
      for (let o = -5.4 - 3; o <= R + 3; o += 0.8) {
        const x = p.x - Math.sin(p.h) * o, y = p.y + Math.cos(p.h) * o; if (S.ramp(x, y) < 3) continue;
        const q = W.held(x, y, p.h + 1.2, 4.5, 1.9), at = q ?? { x, y }, g = W.standAt(at.x, at.y, true) - heightAt(uOf(at.x, at.y, lay), lay); n++;
        if (o > -5.4 && o < R) { low = Math.min(low, g); high = Math.max(high, g); } else over = Math.min(over, g);
        if (q) { held++; const d = Math.sin(1.2) * 2.25 + Math.cos(1.2) * 0.95, k = -(q.x - p.x) * Math.sin(p.h) + (q.y - p.y) * Math.cos(p.h); if (k > 0) through = Math.max(through, k + d - S.solid(u)); }
      }
    }
    console.log(`     case arose: seed ${s}, ${n} places, ${city} of them along the city, ${held} held off by a wall`);
    /* it stands on the road as drawn (three/world.js standOn), straight between the ribbon's points, and this compares it with the road's own curve: they part by up to 7 cm where a steep climb of a lap with side roads turns over while it winds [M, seed 7, u 12222] */
    const part = SIDES ? 0.09 : 0.06; check(city > 100 && low > -part && high < part, `seed ${s}: a wreck on the pavement stands on it (${(low * 100).toFixed(1)} to ${(high * 100).toFixed(1)} cm)`);
    check(over > -2.5, `seed ${s}: within 3 m of the pavement it is never far under it (${over.toFixed(2)} m)`);
    check(held > 200 && through < 0.35, `seed ${s}: one turned across the road stops at the parapet (${through.toFixed(2)} m into it at most)`);
  }
}

if (on(7)) {
  console.log("7. A GHOST KEEPS ITS LANE");
  const lay = layoutOf(SEEDS.find((s) => layoutOf(s).winds.length > 1)), flat = { ...lay, winds: [] }, off = (g, l) => { const u = uOf(g.x, g.y, l), p = lapAt(u, l); return -(g.x - p.x) * Math.sin(p.h) + (g.y - p.y) * Math.cos(p.h); };
  let was = 0, now = 0, turn = 0, n = 0;
  for (const [a, b] of [[flat, lay], [lay, flat], [lay, lay]]) for (let u = 0; u < LAP; u += 15) { const p = lapAt(u, a), g = { x: p.x - Math.sin(p.h) * 1.8, y: p.y + Math.cos(p.h) * 1.8, z: 0, heading: (p.h * 180) / Math.PI, m: 5 }, q = poseOn(g, a, b), v = uOf(q.x, q.y, b), h = (lapAt(v, b).h * 180) / Math.PI; n++; was = Math.max(was, Math.abs(off(g, b) - 1.8)); now = Math.max(now, Math.abs(off(q, b) - 1.8)); turn = Math.max(turn, Math.abs(((q.heading - h + 540) % 360) - 180)); }
  console.log(`     case arose: ${n} places; left where it was driven, the ghost would be up to ${was.toFixed(0)} m off its lane`);
  check(was > 8 && now < 0.1 && turn < 0.6, `moved across, it is within ${(now * 100).toFixed(1)} cm of its lane and ${turn.toFixed(2)} degrees of the road's heading`);
  const tape = newTape(); for (let i = 0; i < 9; i++) recordAt(tape, i * 0.25, { x: i, y: 0, z: 0, heading: 0 }, i);
  check(unpackGhost(packTape(tape, DEFAULT_CAR, 1, 5, true), DEFAULT_CAR)?.winds === true && unpackGhost(packTape(tape, DEFAULT_CAR, 1, 5), DEFAULT_CAR)?.winds === false, "a ghost keeps whether its road wound");
}

if (on(10)) {
  console.log("10. EVERY LAP HAS A TUNNEL");
  let none = 0, out = 0, near = 0, count = 0, short = Infinity;
  for (const s of SEEDS) {
    const lay = layoutOf(s), T = lay.tunnels, js = junctions(lay).map((j) => j.u ?? j.at).filter(Number.isFinite); if (!T.length) none++;
    for (const t of T) { for (const q of lay.sides ?? []) for (let d = -60; d <= t.length + 60; d += 20) if (mod(t.at + d - q.fork) < q.join - q.fork) near++; count++; short = Math.min(short, t.length); for (let d = -20; d <= t.length + 20; d += 20) { if (shareOf(placeAt(lay.places, mod(t.at + d), LAP), "forest") < 0.9) out++; if (js.some((u) => Math.min(mod(u - t.at - d), mod(t.at + d - u)) < 120)) near++; } }
  }
  console.log(`     case arose: ${count} tunnels on ${SEEDS.length} laps, the shortest ${short.toFixed(0)} m`);
  check(none === 0 && short >= (SIDES ? 220 : 250), `every lap has one, long enough to be in for a while (${none} without)`);
  if (SIDES) {   // Jay, 23 December: "Tunnel was great, but rare": with side roads, shorter ones fill the gaps (places.js FILL)
    let first = 0, gap = 0, least = Infinity, signs = 0, over = 0; const N = 60;
    for (let s = 1; s <= N; s++) {
      const lay = layoutOf(s), T = lay.tunnels.map((t) => mod(t.at - lay.startAt - FIRST_FRAME)).sort((a, b) => a - b), far = T.map((a, i) => (i ? a - T[i - 1] : a + LAP - T[T.length - 1])); first = Math.max(first, T[0]); gap = Math.max(gap, ...far); least = Math.min(least, T.length); if (Math.max(...far) > FILL.gap + 100) over++;
      for (const q of sideSigns(lay)) { const u = uOf(q.x, q.y); if (lay.tunnels.some((t) => mod(u - t.at) < t.length)) signs++; }
    }
    check(least >= 2 && first <= FILL.first && gap <= 7500 && over <= N * 0.1, `a run meets its first within ${(first / 1000).toFixed(1)} km on ${N} laps, every lap has at least ${least}, and the farthest from one to the next is ${(gap / 1000).toFixed(1)} km (${over} laps over ${FILL.gap / 1000})`);
    check(signs === 0, `none stands over a big sign (${signs})`);
  }
  check(out === 0 && near === 0, `each is inside a forest and clear of the joins (${out} points outside one, ${near} by a join)`);
  for (const s of [7, 9, 4]) {
    const lay = layoutOf(s), ld = loadMap(endlessMap(0.12, { sections: true, lay })), sc = { lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }, W = buildWorld(sc), S = W.places.site;
    let low = Infinity, tight = Infinity, n = 0, over = 0, ramps = Infinity, wall = -Infinity, hit = 0, dark = 0, road = 0;
    const place = (x, y) => { const u = uOf(x, y, lay), p = lapAt(u, lay); return { u, o: -(x - p.x) * Math.sin(p.h) + (y - p.y) * Math.cos(p.h) }; };
    const roof = (o, all) => { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.34, 0.33]]) {   // each triangle's corners, the middles of its sides and its own
      const c = 1 - a - b, x = p.getX(i) * a + p.getX(i + 1) * b + p.getX(i + 2) * c, y = p.getZ(i) * a + p.getZ(i + 1) * b + p.getZ(i + 2) * c, q = place(x, y); if (!all && !(S.bore(q.u).m > -4)) continue;
      const h = p.getY(i) * a + p.getY(i + 1) * b + p.getY(i + 2) * c - heightAt(q.u, lay), past = q.o > 0 ? q.o - S.edge(q.u) : -q.o - 5.4; n++;
      if (h < 0.3) continue; if (past < 0) { over++; low = Math.min(low, h); } else if (h < TALL) tight = Math.min(tight, past); } };
    for (const o of W.places.bores) roof(o, true); for (const o of W.places.chunks) roof(o, false);
    for (const t of lay.tunnels) for (let d = 0; d <= t.length; d += 7) for (let o = -8; o <= S.edge(t.at + d) + 4; o += 1.5) {
      const u = mod(t.at + d), p = lapAt(u, lay), x = p.x - Math.sin(p.h) * o, y = p.y + Math.cos(p.h) * o; ramps = Math.min(ramps, S.ramp(x, y));
      const q = W.held(x, y, p.h + 1.2, 4.5, 1.9); if (q) { hit++; const k = place(q.x, q.y).o, r = Math.sin(1.2) * 2.25 + Math.cos(1.2) * 0.95; wall = Math.max(wall, k > 0 ? k + r - S.solid(u) : -k + r - S.left(u)); }
    }
    W.group.traverse((o) => { if (o.userData?.kind !== "road") return; const p = o.geometry.attributes.position, T = o.geometry.attributes.tun; for (let i = 0; i < p.count; i++) { const q = place(p.getX(i), p.getZ(i)); if (Math.abs(q.o) > 30 || !(S.bore(q.u).m > 1)) continue; road++; if (!(T?.getY(i) > 1000)) dark++; } });
    console.log(`     case arose: seed ${s}, ${W.places.bores.length} tunnels, ${n} points of the lining, the fronts and the hill, ${over} of them over the lanes, ${road} corners of road inside, ${hit} wrecks held off a wall`);
    check(over > 500 && low >= 5 && tight >= BODY, `seed ${s}: ${low.toFixed(2)} m of room over the lanes, and the walls ${tight.toFixed(2)} m past the pavement at the closest`);
    check(road > 50 && dark === 0, `seed ${s}: all the road inside is lit by the lamps (${dark} corners not)`);
    check(hit > 50 && wall < 0.35 && ramps > 20, `seed ${s}: a wreck stops at the tunnel's wall (${wall.toFixed(2)} m into it at most), and no ramp comes near (${ramps.toFixed(0)} m)`);
    if (s === 7) check(buildWorld({ ...sc, tall: true }).places.bores.length === 0, "the truck, whose camera stands over the tunnel's roof, has an open road there");
  }
}

if (!SIDES) { const again = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), "--sides"], { stdio: "inherit" }); if (again.status !== 0) failed++; }
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
