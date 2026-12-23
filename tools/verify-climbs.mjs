/* =====================================================================
   LONG CLIMBS AND DESCENTS ON EVERY DRAWN HIGHWAY (src/game/sections.js climbsFor, climbZ; src/sim/graph.js `climbs`; Jay, 23 December 2026: "I'd like to see the highway generate much more elevation
   changes. I was actually driving last weekend and I noticed the road is almost constantly changing in elevation to some degree. I'd like to see it exaggerated in the game somewhat with longer up and downhill
   sections"; and of the drivetrain test build, that it "immediately put the player uphill, which lets you see the difference in the vehicles very clearly").
   Expectations are restated here, not read from the module's constants. Every negative assertion has its case-arose line directly above it. The classic lap's hills are tools/verify-hills.mjs's.

     1. SELDOM LEVEL: over many seeds the road is on a grade nearly nine tenths of the way round, steep for a good part of it, with climbs and descents a kilometre long and more, and no grade past the classic lap's steepest;
        the lap closes with no step; the same seed draws the same road; and a gentler set of numbers draws a gentler road (`how`).
     2. A RUN OPENS ON A CLIMB, seconds from where the car is put.
     3. THE ROAD CODES KEEP THEIR ROADS: the sections, exits, work zones and shoulders of 300 seeds are what they were before the climbs (hashed on main a85ab1e), so a code or a ghost from before still fits.
     4. NEVER A BLIND CREST: from the low camera a stopped car's roof shows over every brow at least as far ahead as the haze starts, for the slowest-stopping car in the worst weather (as verify-hills section 3).
     5. THE CARS STAY ON THE ROAD: every path, through every join and up and down every ramp, is at the road's own height, and none steps.
     6. THE LAND AND THE ROADSIDE on drawn laps: the land never shows through the road, no building is sunk in it, the yards lie on it (as verify-hills sections 5 and 8), and it costs no more triangles than before.
     7. THE CARS FEEL IT: flat out up the steepest long climb a slow car loses far more of its speed than a fast one, every car pulls harder down than up, and none is held under the pace that scores for long.
     8. NO BUILDING STANDS ON A ROAD, in the scene the game builds: a ramp passed under a shop between the points its lot was tested at (seen drawn, 23 December, seeds 2 and 7).
     9. PAST THE TOP, DOWNHILL (Jay, 23 December: "Allow cars to exceed their maximum speeds with momentum gained going downhill"): flat out, every car passes its top on the descents and none does on the level or uphill; the level
        takes it back; no part throttle beats full throttle; and at every such speed the car still stops for what it can see, in the haze, over a brow and from the top-down camera, in every weather.
     10. A WRECK LIES ON THE ROAD (Jay, 23 December: "I had one wreck disappear under the road, on a hill"): sliding up, down and over the steepest places it is drawn at the road's own height, the parts thrown off it land there
        too, and beside a road whose land falls away a wreck is held at the edge.
   Usage: node tools/verify-climbs.mjs [sections, e.g. 1 4]
   ===================================================================== */
import * as THREE from "three";
import { createHash } from "node:crypto";
import path from "node:path";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { layoutOf, climbsFor, CLIMB, heightAt, gradeAtU, uOf, LAP, junctions, sectionsLoop, CLASSIC } from "../src/game/sections.js";
import { newEndless, endlessMap, enTick, viewPast, sightPast, sightFor } from "../src/game/endless.js";
import { hazeFor, hazeAt } from "../src/game/lowcam.js";
import { CARS, CAR_IDS, inputsOf, carIn, isRig } from "../src/game/cars.js";
import { tunedCar, LEVELS } from "../src/game/upgrades.js";
import { accelFor, newPlayer, stepPlayerOn } from "../src/sim/player.js";
import { topCentreAt } from "./lib/slice29-check.mjs";
import { rng } from "../src/core/rng.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { buildWorld, standOn } from "../src/game/three/world.js";
import { newActors, updateActors } from "../src/game/three/actors.js";
import { startSlide, slideStep } from "../src/sim/wreck.js";
import { buildLamps, lampSites } from "../src/game/three/lamps.js";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);   // [instrument]
const FLAT = 0.005, STEEP = 0.05;   // rise over run: under FLAT a road reads as level; STEEP a real highway's steep grade begins at about 5% [invented]
const LEVEL_IS = 0.12, LEVEL_OFF = 0.02;   // of a lap level, and how far any lap may be from it [Jay, 23 December, having driven 3%: "can we try making flat be about 12% of total road instead of 3%?"; before the climbs, half of every lap (M)]
const FLAT_RUN = 150, FLAT_RUNS = 3;       // m a stretch reads as flat, and how many a lap has at least [invented: 4 s at the limit]
const STEEP_LEAST = 0.2;            // of any lap steep, at least [before: 19% on average (M)]
const LONG = 1000, LONGS = 6;       // m a long climb or descent, and how many a lap has at least [Jay: "longer up and downhill sections"; before, the longest was 941 m on average (M)]
const MAX_GRADE = 0.086;            // [restated: verify-vary]
const START_U = 1710;               // where a run's car is put [M: verify-hills section 1; held in section 2 here]
const SOON = 900;                   // m from there to a 5% climb, at most [invented: half a minute at the limit; before, 1.9 km on average (M)]
const PLANS = "8608433c2417";       // [M, main a85ab1e, 23 December: section 3's own hash over seeds 1 to 300]
const LOW_UP = 3, LOW_BACK = 9, OBJECT = 1.0, WEATHERS = [null, "rain", "snow", "fog", "heavy"];   // [restated: verify-hills]
const PATH_TOL = 0.03;              // m a car's path may be off the road's height [instrument: before the paths followed the road, 0.05 to 0.17]
const STEP_MOST = 0.06;             // m a path may step beyond an even 9% grade, where a ramp lands on its lane [instrument]
const LAND_UNDER = 0.3, YARD_STEP = 0.08;   // m [restated: verify-hills]

/* The runs of one direction round a lap: { k (1 up, -1 down), n (m), h (m climbed or fallen) }. */
function runsOf(lay) {
  const out = []; let cur = null;
  for (let u = 0; u < LAP; u += 10) { const g = gradeAtU(u, lay), k = g > 0 ? 1 : -1; if (cur?.k === k) { cur.n += 10; cur.h += g * 10; } else out.push((cur = { k, n: 10, h: g * 10 })); }
  if (out.length > 1 && out[0].k === out[out.length - 1].k) { const e = out.pop(); out[0].n += e.n; out[0].h += e.h; }
  return out;
}

if (on(1)) {
  console.log("1. SELDOM LEVEL");
  const lays = SEEDS.map((s) => layoutOf(s)), drawn = lays.filter((l) => l !== CLASSIC && l.climbs).length;
  check(drawn === lays.length, `every seed's lap has its own climbs (${drawn} of ${lays.length})`);
  const rows = lays.map((lay) => {
    let level = 0, steep = 0, flatRun = 0; const flatRuns = []; let most = 0, n = 0, step = 0;
    for (let u = 0; u < LAP; u += 10) { const g = Math.abs(gradeAtU(u, lay)); n++; if (g < FLAT) { level++; flatRun += 10; } else { if (flatRun >= FLAT_RUN) flatRuns.push(flatRun); flatRun = 0; } if (g >= STEEP) steep++; most = Math.max(most, g); }
    for (let u = -5; u < LAP + 5; u += 1) step = Math.max(step, Math.abs(heightAt(u + 1, lay) - heightAt(u, lay)));
    const r = runsOf(lay);
    return { flats: flatRuns.length, flatLong: Math.max(0, ...flatRuns), level: level / n, steep: steep / n, most, step, longs: r.filter((x) => x.n >= LONG).length, longest: Math.max(...r.map((x) => x.n)), tall: Math.max(...r.map((x) => Math.abs(x.h))) };
  });
  const col = (k) => rows.map((r) => r[k]);
  console.log(`     case arose: ${rows.length} laps; level ${(mean(col("level")) * 100).toFixed(1)}% of the way on average, steep ${(mean(col("steep")) * 100).toFixed(0)}%, ${mean(col("longs")).toFixed(1)} climbs or descents of ${LONG} m or more, the longest ${mean(col("longest")).toFixed(0)} m, the tallest ${mean(col("tall")).toFixed(0)} m`);
  check(Math.abs(mean(col("level")) - LEVEL_IS) < 0.01 && col("level").every((x) => Math.abs(x - LEVEL_IS) <= LEVEL_OFF), `about ${LEVEL_IS * 100}% of every lap is level (${(Math.min(...col("level")) * 100).toFixed(1)} to ${(Math.max(...col("level")) * 100).toFixed(1)}%)`);
  check(Math.min(...col("flats")) >= FLAT_RUNS, `in whole stretches of ${FLAT_RUN} m or more, ${Math.min(...col("flats"))} to ${Math.max(...col("flats"))} a lap (the longest ${Math.max(...col("flatLong"))} m)`);
  check(Math.min(...col("steep")) >= STEEP_LEAST, `every lap is steep for at least ${STEEP_LEAST * 100}% of it (least ${(Math.min(...col("steep")) * 100).toFixed(0)}%)`);
  check(Math.min(...col("longs")) >= LONGS, `every lap has ${LONGS} climbs and descents of ${LONG} m or more (fewest ${Math.min(...col("longs"))})`);
  check(Math.max(...col("most")) <= MAX_GRADE, `none is steeper than ${(MAX_GRADE * 100).toFixed(1)}% (steepest ${(Math.max(...col("most")) * 100).toFixed(1)}%)`);
  check(Math.max(...col("step")) <= MAX_GRADE + 0.001, `the lap closes, and no metre of it steps (most ${(Math.max(...col("step")) * 100).toFixed(1)} cm in a metre)`);
  check(JSON.stringify(layoutOf(7).climbs) === JSON.stringify(climbsAgain(7)) && JSON.stringify(layoutOf(7).climbs) !== JSON.stringify(layoutOf(8).climbs), "the same seed draws the same climbs, another seed others");
  const J = junctions(layoutOf(5)), gentle = climbsFor(rng(5), J, { ...CLIMB, steep: [0.03, 0.04], ease: [0.012, 0.02] }), full = climbsFor(rng(5), J);
  const top = (c) => Math.max(...c.map((k) => Math.abs(k.g)));
  check(gentle && full && top(gentle) < 0.05 && top(full) > 0.06, `a gentler set of numbers draws a gentler road (steepest ${(top(gentle) * 100).toFixed(1)}% against ${(top(full) * 100).toFixed(1)}%)`);
}
function climbsAgain(s) { for (let i = 1000; i < 1040; i++) layoutOf(i); return layoutOf(s).climbs; }   // the memo holds 32 laps: after 40 more, the seed is drawn afresh

if (on(2)) {
  console.log("2. A RUN OPENS ON A CLIMB");
  const es = newEndless(3, { car: "hatch", sections: true, vary: true }), p = es.world.course.at[es.me.k].layout.paths[es.me.route];
  let i = 1; while (i < p.at.length - 1 && p.at[i] < es.me.s) i++;
  const u0 = uOf(p.pts[i].x, p.pts[i].y, es.lay);
  check(Math.abs(u0 - START_U) < 60, `a run's car is put at about u ${START_U} (${u0.toFixed(0)})`);
  const far = SEEDS.map((s) => { const lay = layoutOf(s); for (let d = 0; d < 6000; d += 10) if (gradeAtU(u0 + d, lay) >= STEEP) return d; return Infinity; });
  const firstUp = SEEDS.map((s) => { const lay = layoutOf(s); for (let d = 100; d < 400; d += 10) if (gradeAtU(u0 + d, lay) < 0 && d > 250) return false; return true; }).filter(Boolean).length;
  console.log(`     case arose: the first ${STEEP * 100}% climb is ${Math.min(...far)} to ${Math.max(...far)} m on, ${mean(far).toFixed(0)} m on average`);
  check(Math.max(...far) <= SOON, `every run meets a ${STEEP * 100}% climb within ${SOON} m`);
  check(firstUp === SEEDS.length, `and is already going up 250 m on (${firstUp} of ${SEEDS.length})`);
}

if (on(3)) {
  console.log("3. THE ROAD CODES KEEP THEIR ROADS");
  const one = (s) => { const l = layoutOf(s); return createHash("sha256").update(JSON.stringify([l.sections, l.interchanges, l.zones, l.shoulders, l.splits, l.startAt])).digest("hex").slice(0, 12); };
  const all = createHash("sha256"); for (let s = 1; s <= 300; s++) all.update(one(s));
  check(all.digest("hex").slice(0, 12) === PLANS, "the sections, exits, work zones and shoulders of seeds 1 to 300 are what they were before the climbs");
}

if (on(4)) {
  console.log("4. NEVER A BLIND CREST");
  let need = 0; for (const id of Object.keys(CARS)) for (const w of WEATHERS) need = Math.max(need, hazeFor(id, w).start);
  let worst = Infinity, at = "", blinds = 0;
  for (const s of SEEDS.slice(0, 12)) {
    const lay = layoutOf(s), N = Math.round(LAP / 2), z = new Float64Array(N + 400); for (let i = 0; i < z.length; i++) z[i] = heightAt(i * 2, lay);
    for (let i = 5; i < N; i += 5) {   // the car every 10 m; the eye LOW_BACK behind it, LOW_UP over the higher of the two places (three/view.js applyLowView); the steepest line of sight so far against the roof's, out to 600 m
      const ez = Math.max(z[i], heightAt(i * 2 - LOW_BACK, lay)) + LOW_UP; let steepest = -Infinity;
      for (let k = 2; k <= 300; k++) { const d = k * 2 + LOW_BACK; if ((z[i + k] + OBJECT - ez) / d < steepest) { blinds++; if (k * 2 < worst) { worst = k * 2; at = `seed ${s}, u ${i * 2}`; } break; } steepest = Math.max(steepest, (z[i + k] - ez) / d); }
    }
  }
  console.log(`     case arose: from ${blinds} places on 12 laps a crest hides the road within 600 m; the nearest hidden car is ${worst} m ahead (${at}); the haze starts at most ${need} m ahead`);
  check(blinds > 500 && worst >= need, "no crest hides a stopped car nearer than the haze starts");
}

if (on(5)) {
  console.log("5. THE CARS STAY ON THE ROAD");
  let off = 0, offAt = "", steep = 0, steepAt = "", n = 0, onGrade = 0, ramps = 0;
  for (const s of SEEDS.slice(0, 8)) {
    const es = newEndless(s, { car: "hatch", sections: true, vary: true }), lay = es.lay;
    for (const j of junctions(lay)) if (Math.abs(gradeAtU(j.u, lay)) > 0.02) onGrade++;
    for (const spot of es.world.course.at) for (const [id, p] of Object.entries(spot.layout?.paths ?? {})) {
      const ramp = /(^|[/|])(off|on)-/.test(id); if (ramp) ramps++;
      for (let i = 1; i < p.pts.length; i++) {
        const a = p.pts[i - 1], b = p.pts[i], d = p.at[i] - p.at[i - 1];
        n++;
        const g = Math.abs((b.z ?? 0) - (a.z ?? 0)) - 0.09 * d; if (g > steep) { steep = g; steepAt = `seed ${s}, ${id}`; }
        if (!ramp) { const e = Math.abs(((a.z ?? 0) + (b.z ?? 0)) / 2 - heightAt(uOf((a.x + b.x) / 2, (a.y + b.y) / 2, lay), lay)); if (e > off) { off = e; offAt = `seed ${s}, ${id} at ${p.at[i].toFixed(0)} m`; } }
      }
    }
  }
  console.log(`     case arose: 8 laps, ${n} pieces of path; ${onGrade} junctions on a grade of 2% or more, ${ramps} paths to or from a ramp`);
  check(onGrade > 40 && off <= PATH_TOL, `every path along the road is at the road's height (furthest ${(off * 100).toFixed(1)} cm, ${offAt})`);
  check(ramps >= 16 && steep <= STEP_MOST, `no path steps, on the road or a ramp (at most ${(steep * 100).toFixed(1)} cm past an even grade${steepAt ? `, ${steepAt}` : ""})`);
}

if (on(6)) {
  console.log("6. THE LAND AND THE ROADSIDE");
  const sceneOf = (raw) => { const ld = loadMap(raw); return { loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }; };
  const tris = (W) => { let n = 0; W.group.traverse((o) => { if (o.isMesh) { const g = o.geometry; n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.count ?? 1); } }); return n; };
  for (const s of [2, 13, 29]) {
    const lay = layoutOf(s), sc = sceneOf(endlessMap(0.12, { sections: true, lay })), W = buildWorld(sc);
    const ground = W.group.children.find((o) => o.userData?.kind === "ground"); ground.updateMatrixWorld(true);
    check(!(sc.loaded.warnings ?? []).some((w) => /grade-clamped/.test(JSON.stringify(w))), `seed ${s}: no slope was flattened by the loader`);
    /* the drawn land from its own grid, as the ray of verify-hills reads it: two triangles a cell */
    const pos = ground.geometry.attributes.position, P = ground.geometry.parameters, nx = P.widthSegments + 1, cw = P.width / P.widthSegments, cd = P.height / P.heightSegments, ox = ground.position.x - P.width / 2, oy = ground.position.z - P.height / 2;
    const drawn = (x, y) => { const u = (x - ox) / cw, v = (y - oy) / cd, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, q = (a, b) => pos.getY(b * nx + a), a = q(i, j), b = q(i + 1, j), c = q(i, j + 1), d = q(i + 1, j + 1); return fx + fy <= 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy); };
    const ray = new THREE.Raycaster(new THREE.Vector3(sc.loaded.roads[0].pts[9].x + 3, 900, sc.loaded.roads[0].pts[9].y + 4), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObject(ground, false)[0];
    check(hit && Math.abs(hit.point.y - drawn(hit.point.x, hit.point.z)) < 1e-3, `seed ${s}: the land read here is the land drawn`);
    let worst = Infinity, at = "", n = 0;
    for (const r of sc.loaded.roads) for (let i = 0; i + 1 < r.pts.length; i++) for (const e of [r.left, r.pts, r.right]) for (const f of [0, 0.5]) {
      const a = e[i], b = e[i + 1], x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = (r.pts[i].z ?? 0) + ((r.pts[i + 1].z ?? 0) - (r.pts[i].z ?? 0)) * f, gap = z - drawn(x, y); n++;
      if (gap < worst) { worst = gap; at = `${r.id} at ${r.at[i].toFixed(0)} m`; }
    }
    console.log(`     case arose: seed ${s}, ${n} points on the roads and ramps and their edges, the road ${Math.min(...sc.loaded.roads.flatMap((r) => r.pts.map((p) => p.z))).toFixed(0)} to ${Math.max(...sc.loaded.roads.flatMap((r) => r.pts.map((p) => p.z))).toFixed(0)} m`);
    check(worst >= LAND_UNDER, `seed ${s}: the land never shows through a road or a ramp (closest ${worst.toFixed(2)} m under, ${at})`);
    const conts = W.surroundings.continuations.flatMap((c) => { const z = c.mesh.geometry.attributes.position.getY(0); return [20, 80, 150, 220, 290].map((t) => z - drawn(c.x + c.dx * t, c.y + c.dy * t)); });
    check(conts.length > 0 && Math.min(...conts) >= LAND_UNDER && Math.max(...conts) < 2, `seed ${s}: past the ramps' ends the roads that go on lie on the land (${Math.min(...conts).toFixed(1)} to ${Math.max(...conts).toFixed(1)} m over it)`);
    const built = W.surroundings.lots.filter((l) => l.foot); let sunk = Infinity, sloped = 0;
    for (const l of built) { const hs = l.foot.map((p) => drawn(p.x, p.y)); if (Math.max(...hs) - Math.min(...hs) > 0.5) sloped++; sunk = Math.min(sunk, l.base - Math.max(...hs)); }
    console.log(`     case arose: ${built.length} buildings, ${sloped} on sloping land`);
    check(sloped > 10 && sunk >= 0, `seed ${s}: no building is sunk in the land (lowest ${sunk.toFixed(2)} m over it)`);
    let far = 0, m = 0;
    for (const y of W.surroundings.meshes.filter((q) => q.material?.polygonOffset)) { const q = y.geometry.attributes.position; for (let i = 0; i < q.count; i += 9) { const h = drawn(q.getX(i), q.getZ(i)); m++; if (q.getY(i) < h + 0.3) far = Math.max(far, Math.abs(q.getY(i) - h)); } }
    check(m > 1000 && far <= YARD_STEP, `seed ${s}: the yards lie within ${YARD_STEP * 100} cm of the land (${m} points, furthest ${(far * 100).toFixed(1)} cm)`);
    const was = tris(buildWorld(sceneOf(endlessMap(0.12, { sections: true, lay: { ...lay, climbs: undefined, hills: [{ at: 450, length: 700, to: -38 }, { at: 2300, length: 700, to: 0 }].filter(() => false) } })))), now = tris(W);
    check(now <= was * 1.25, `seed ${s}: the hills cost little to draw (${now} triangles; the same lap dead level ${was})`);
  }
}

if (on(6)) {
  /* the street lamps' pools of light lie on the slope: a point of each, near its rim up and down the road, over the road and not far over it */
  const ld = loadMap(endlessMap(0.12, { sections: true, lay: layoutOf(2) })), roads = ld.roads.filter((r) => /^lanes-/.test(r.id)), sites = lampSites(roads.map((road) => ({ road }))), G = buildLamps({ roads: roads.map((road) => ({ road })) }).children[2], m = new THREE.Matrix4(), v = new THREE.Vector3();
  let under = 0, over = 0, n = 0, slopes = 0;
  sites.forEach((q, i) => {
    G.getMatrixAt(i, m); const g = Math.hypot(q.gx, q.gy); if (g > 0.03) slopes++; if (g < 1e-6) return;
    for (const d of [-7, 7]) { v.set((q.gx / g) * d, 0, (q.gy / g) * d).applyMatrix4(m); const gap = v.y - heightAt(uOf(v.x, v.z, layoutOf(2)), layoutOf(2)); under = Math.min(under, gap); over = Math.max(over, gap); n++; }
  });
  console.log(`     case arose: ${sites.length} street lamps, ${slopes} on a grade of 3% or more; ${n} points of their pools`);
  check(slopes > 100 && under >= -0.001 && over < 0.4, `a lamp's pool of light lies on the road up and down a hill (${under.toFixed(2)} to ${over.toFixed(2)} m over it)`);
}

if (on(7)) {
  console.log("7. THE CARS FEEL IT");
  const step = (c, v, g) => { const i = inputsOf(c, v); return Math.max(0, Math.min(i.vmax + i.over, v + accelFor(1, v, g, i.power, i.drag, i.brake) * 0.05)); };
  const hold = (c, g) => { let v = c.top; for (let i = 0; i < 6000; i++) v = step(c, v, g); return v * 3.6; }, gain = (c, g) => { let v = 27.8; for (let i = 0; i < 80; i++) v = step(c, v, g); return (v - 27.8) * 3.6; };
  const slow = CARS.citycar, fast = CARS.gt;
  console.log(`     flat out on the level, up 6% and up 8%: ${[slow, fast].map((c) => `${c.name} ${(c.top * 3.6).toFixed(0)}, ${hold(c, 0.06).toFixed(0)}, ${hold(c, 0.08).toFixed(0)} km/h`).join("; ")}`);
  check(hold(slow, 0.08) / (slow.top * 3.6) < 0.7 && hold(fast, 0.08) / (fast.top * 3.6) > 0.8, "a steep climb takes a third of the slow car's speed, and far less of the fast one's");
  check(Object.values(CARS).every((c) => gain(c, -0.08) > gain(c, 0.08) + 8), "every car gains 8 km/h or more in 4 s down an 8% grade than up one");
  let under = 0, n = 0;
  for (const s of SEEDS.slice(0, 20)) { const lay = layoutOf(s); let v = 27.8, d = 0; while (d < LAP) { v = step(slow, v, gradeAtU(START_U + d, lay)); d += v * 0.05; n++; if (v < 27.4) under++; } }
  console.log(`     case arose: the slowest car flat out round 20 laps, ${((n * 0.05) / 60).toFixed(0)} minutes of driving`);
  check(under / n < 0.05, `it is under the pace that scores in full (100 km/h) for less than 5% of it (${((100 * under) / n).toFixed(1)}%)`);
}

if (on(8)) {
  console.log("8. NO BUILDING STANDS ON A ROAD");
  const { build } = await import("vite");
  const dir = path.resolve("node_modules/.cache"); mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(path.join(dir, "climbs-")), at = (f) => JSON.stringify(path.resolve(f));
  writeFileSync(path.join(tmp, "entry.js"), `export { sceneFor } from ${at("src/apps/MapRoad.jsx")}; export { sceneArgs } from ${at("src/game/round.js")}; export { buildWorld } from ${at("src/game/three/world.js")}; export { newEndless } from ${at("src/game/endless.js")};`);
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: path.join(tmp, "out"), emptyOutDir: true, minify: false, rollupOptions: { input: path.join(tmp, "entry.js"), output: { format: "es", entryFileNames: "scene.mjs" } } }, esbuild: { jsx: "automatic" } });
  const G = await import(pathToFileURL(path.join(tmp, "out", "scene.mjs")).href);
  const inside = (f, x, y) => { const q = [f[0], f[1], f[3], f[2]]; let c = false; for (let i = 0, j = 3; i < 4; j = i++) if ((q[i].y > y) !== (q[j].y > y) && x < ((q[j].x - q[i].x) * (y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) c = !c; return c; };
  let built = 0, bad = "", self = 0;
  for (const s of [2, 7, 11]) {
    const sc = G.sceneFor(...G.sceneArgs(G.newEndless(s, { car: "hatch", sections: true, vary: true }).def)), lots = G.buildWorld(sc).surroundings.lots.filter((l) => l.foot), pts = sc.roads.flatMap((r) => (r.road ?? r).pts.slice(1).flatMap((b, i) => { const a = (r.road ?? r).pts[i]; return [0, 0.25, 0.5, 0.75].map((f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, id: (r.road ?? r).id })); }));
    built += lots.length;
    for (const l of lots) { if (inside(l.foot, l.F.x, l.F.y)) self++; const p = pts.find((q) => inside(l.foot, q.x, q.y)); if (p) bad += ` seed ${s} on ${p.id}`; }
  }
  console.log(`     case arose: ${built} buildings on 3 laps, ${self} of whose footprints hold their own middle`);
  check(self === built && built > 900 && !bad, `no building stands on a road or a ramp${bad}`);
}

if (on(9)) {
  console.log("9. PAST THE TOP, DOWNHILL");
  const DT = 0.05, KMH = 3.6, REACT = 0.75, HALF = 2.25, CAB = 3.25, ROADS = 8;   // s; the stopped car's half length and the rig's cab [restated: verify-endless]; laps [instrument]
  const road = (gradeAt) => ({ length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6, gradeAt });
  const tick = (me, c, slider, R) => stepPlayerOn(me, { steer: 0, slider, assist: 0, ...inputsOf(c, me.v) }, R, DT);
  const run = (c, v, slider, g, s) => { let me = { ...newPlayer(0, 0, 0), v }; const R = road(() => g), out = [v]; for (let i = 0; i < s / DT; i++) { me = tick(me, c, slider, R); out.push(me.v); } return out; };
  const all = [...Object.values(CARS), ...CAR_IDS.map((id) => tunedCar(id, { engine: LEVELS, brakes: LEVELS, handling: LEVELS }))];   // the sixteen, then the fifteen with every part
  const laps = SEEDS.slice(0, ROADS).map((s) => { const lay = layoutOf(s), n = Math.floor(LAP / 5), g = Array.from({ length: n }, (_, i) => gradeAtU(i * 5, lay)); return { lay, n, g, at: (s0) => g[Math.floor(s0 / 5) % n] }; });

  const drove = all.map((c) => { let most = 0, past = 0, up = 0, n = 0; for (const L of laps) { const R = road(L.at); let me = { ...newPlayer(0, 0, 0), v: 27 }; while (me.s < LAP) { const g = L.at(me.s), was = me.v; me = tick(me, c, 1, R); most = Math.max(most, me.v); n++; if (me.v > c.top + 0.1) { past++; if (g >= 0 && me.v > was) up++; } } } return { c, most, past: past / n, up }; });
  const gain = (d) => (d.most - d.c.top) * KMH, stock = drove.slice(0, CAR_IDS.length), slowest = stock.reduce((a, b) => (b.c.top < a.c.top ? b : a)), fastest = stock.reduce((a, b) => (b.c.top > a.c.top ? b : a));
  console.log(`     case arose: ${all.length} cars flat out round ${ROADS} laps, past their tops ${(mean(drove.map((d) => d.past)) * 100).toFixed(0)}% of the time; ${slowest.c.name} ${slowest.c.topKmh} km/h reached ${(slowest.most * KMH).toFixed(0)}, ${fastest.c.name} ${fastest.c.topKmh} reached ${(fastest.most * KMH).toFixed(0)}`);
  check(drove.every((d) => gain(d) > 15) && gain(slowest) > gain(fastest), `every car passes its top by 15 km/h or more on a descent (least ${Math.min(...drove.map(gain)).toFixed(0)}), the slow ones by the most`);
  check(drove.every((d) => d.most < d.c.down - 0.1), "and it is the hill that sets how fast, never the clamp");
  check(drove.every((d) => d.up === 0), "past its top a car gains nothing on the level or uphill");
  check(all.every((c) => [0, 0.03, 0.08].every((g) => Math.max(...run(c, 0.9 * c.top, 1, g, 200)) <= c.top + 1e-6)), "from under its top no car passes it on the level or uphill");
  const back = all.map((c) => { const v = run(c, 1.1 * c.top, 1, 0, 60); return v.findIndex((x) => x < 1.03 * c.top) * DT; });
  check(back.every((s) => s > 1 && s < 25), `on the level the extra speed runs off by itself, the throttle still down: from 10% over to 3% over in ${Math.min(...back).toFixed(0)} to ${Math.max(...back).toFixed(0)} s`);

  let beat = 0, held = 0, tried = 0;
  for (const c of all) for (const g of [-0.08, -0.03, 0, 0.03, 0.08]) for (let f = 0.2; f <= 1.15; f += 0.05) { const v = f * c.top, i = inputsOf(c, v), R = road(() => g), me = { ...newPlayer(0, 0, 0), v }, full = tick(me, c, 1, R).v;
    for (let x = 0.15; x < 1; x += 0.05) { tried++; if (tick(me, c, x, R).v > full + 1e-9) beat++; if (accelFor(x, v, g, i.power, i.drag, i.brake) > accelFor(1, v, g, i.power, i.drag, i.brake) + 1e-9) held++; } }
  console.log(`     case arose: ${tried} part throttles tried; at ${held} of them the maintain band alone would hold a speed that full throttle loses`);
  check(held > 1000 && beat === 0, `no part throttle beats full throttle (${beat} do)`);

  const stop = (c, v0, R, s0) => { let me = { ...newPlayer(0, 0, 0), s: s0, v: v0 }; for (let i = 0; i < Math.round(REACT / DT); i++) me = { ...tick(me, c, 0, R), v: v0 }; while (me.v > 0.01) me = tick(me, c, -1, R); return me.s - s0; };
  let seen = 0, short = "", least = Infinity, brows = 0, blind = "", near = Infinity, thin = Infinity;
  for (const L of laps) {
    L.z = Float64Array.from({ length: L.n + 160 }, (_, i) => heightAt((i * 5) % LAP, L.lay));
    L.brow = L.g.map((_, i) => { const e = Math.max(L.z[i], heightAt((i * 5 - LOW_BACK + LAP) % LAP, L.lay)) + LOW_UP; let steepest = -Infinity; for (let k = 2; k <= 66; k++) { const d = k * 5 + LOW_BACK; if ((L.z[i + k] + OBJECT - e) / d < steepest) return k * 5; steepest = Math.max(steepest, (L.z[i + k] - e) / d); } return Infinity; });   // as section 4, every 5 m, out to 330 m
  }
  for (const w of WEATHERS) for (const c0 of w === "fog" ? [] : all) {   // fog brakes as a clear day does; its haze is asked for below
    const c = carIn(c0, w), nose = isRig(c.id) ? CAB : HALF;
    for (const L of laps) { const R = road(L.at); let me = { ...newPlayer(0, 0, 0), v: 27 }, t = 0; while (me.s < LAP) { me = tick(me, c, 1, R); if (++t % 20 || me.v <= c.top) continue;   // each second it is past its top
      const need = stop(c, me.v, R, me.s) + nose, hz = hazeAt(c.id, w, c0, me.v), b = L.brow[Math.floor(me.s / 5) % L.n]; seen++; thin = Math.min(thin, hz.end - hz.start); least = Math.min(least, hz.start - need); if (hz.start < need) short = `${c.id} ${w}`; if (b < Infinity) { brows++; near = Math.min(near, b - need); if (b < need) blind = `${c.id} ${c0.topKmh} ${w} u ${me.s.toFixed(0)}`; } } }
  }
  for (const w of WEATHERS) for (const c of all) { const far = hazeAt(c.id, w, c, carIn(c, w).down), h = hazeFor(c.id, w, c); if (far.end !== h.end || far.start >= far.end) short = `${c.id} ${w} the haze's end`; }
  console.log(`     case arose: stopped for from ${seen} moments past the top, ${brows} of them with a brow ahead; the least to spare ${least.toFixed(0)} m before the haze, ${near.toFixed(0)} m before a brow hides the car`);
  check(seen > 3000 && !short, `past its top, the haze starts farther out than the car needs to stop, in every weather${short && `: not ${short}`}`);
  check(brows > 500 && !blind, `and no brow hides a stopped car nearer than it can stop${blind && `: ${blind}`}`);
  check(thin > 25, `the haze still closes over ${thin.toFixed(0)} m or more, and ends where it did`);
  const spare = CAR_IDS.map((id) => { const c = CARS[id], R = road(() => 0); return Math.min(...[0.05, 0.25, 0.5, 0.75, 1].map((f) => { const v = c.top + f * (c.down - c.top); return topCentreAt(v, viewPast(id, c, v)) - HALF - stop(c, v, R, 0); })); });
  check(spare.every((x) => x > 0), `the top-down camera opens to show it too: ${Math.min(...spare).toFixed(0)} m or more to spare at the top of the screen`);

  let es = newEndless(3, { car: "hatch", sections: true, vary: true }); const c = CARS.hatch, own = es.world.shapeSight;
  es = { ...es, me: { ...es.me, v: 1.1 * c.top } }; es = enTick(es, { steer: 0, slider: 1 }); const went = es.me.v, wide = es.world.shapeSight; es = enTick({ ...es, me: { ...es.me, v: 0.9 * c.top } }, { steer: 0, slider: 0 });
  check(went > 1.09 * c.top && own === sightFor("hatch") && wide === sightPast("hatch") && wide > own && es.world.shapeSight === own, `in the run itself the car keeps ${(went * KMH).toFixed(0)} of ${(1.1 * c.top * KMH).toFixed(0)} km/h; its new traffic comes from ${wide} m while past the top and ${own} m again under it`);
}

if (on(10)) {
  console.log("10. A WRECK LIES ON THE ROAD");
  const { readFileSync } = await import("node:fs"), RAD = Math.PI / 180, DT = 0.05, SIT = 0.05;   // m a wreck or a part may be off the road's height [instrument: the road is drawn straight between points up to 10 m apart]
  let pts = 0, worstLand = 0, worst = 0, over = 0, at = "", slides = 0, moved = 0, rose = 0, off = 0, parts = 0, partOff = 0, partFar = 0, partAt = "", offAt = "";
  for (const seed of [2, 5]) {
    const lay = layoutOf(seed), ld = loadMap(endlessMap(0.12, { sections: true, lay })), W = buildWorld({ roads: ld.roads.map((road) => ({ road })), ground: groundFor(ld), junctions: [] }), z = (x, y) => heightAt(uOf(x, y, lay), lay);
    for (const r of ld.roads) if (/^lanes-/.test(r.id)) for (let i = 0; i + 1 < r.pts.length; i++) for (const f of [0.02, 0.5, 0.98]) for (const m of [0, 0.5]) {
      const P = (k) => ({ x: r.left[k].x + (r.right[k].x - r.left[k].x) * f, y: r.left[k].y + (r.right[k].y - r.left[k].y) * f }), a = P(i), b = P(i + 1), x = a.x + (b.x - a.x) * m, y = a.y + (b.y - a.y) * m, d = z(x, y) - W.standAt(x, y);
      pts++; over = Math.max(over, -d); if (d > worst) { worst = d; at = `seed ${seed} ${r.id} ${r.at[i].toFixed(0)} m`; } worstLand = Math.max(worstLand, z(x, y) - W.groundAt(x, y));
    }
    /* real slides (sim/wreck.js) from the steepest climbs and descents and the brows, at the fastest the game's cars go, with a part thrown up off each */
    const where = [...Array(Math.floor(LAP / 50)).keys()].map((i) => i * 50).map((u) => ({ u, g: gradeAtU(u, lay), bend: Math.abs(gradeAtU(u + 40, lay) - gradeAtU(u - 40, lay)) })), pick = [...[...where].sort((a, b) => b.g - a.g).slice(0, 12), ...[...where].sort((a, b) => a.g - b.g).slice(0, 12), ...[...where].sort((a, b) => b.bend - a.bend).slice(0, 12)];
    for (const { u } of pick) {
      let best = null; for (const r of ld.roads) if (/^lanes-/.test(r.id)) r.pts.forEach((q, i) => { const d = Math.abs(uOf(q.x, q.y, lay) - u); if (i + 1 < r.pts.length && (!best || d < best.d)) best = { d, q, n: r.pts[i + 1] }; });
      const h = Math.atan2(best.n.y - best.q.y, best.n.x - best.q.x), v = 105, vx = v * Math.cos(h), vy = v * Math.sin(h);
      let sl = startSlide({ x: best.q.x, y: best.q.y, z: best.q.z, rot: h / RAD, length: 4.5, width: 1.8 }, { x: best.q.x, y: best.q.y, vx, vy }, { x: best.q.x + 4 * Math.cos(h), y: best.q.y + 4 * Math.sin(h), vx: vx * 0.3, vy: vy * 0.3 });
      const A = newActors(new THREE.Group()), box = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 0.5)); A.groundAt = W.standAt; A.debrisT = 0; box.position.set(sl.x, sl.z + 1, sl.y); A.group.add(box);
      A.debris.push({ obj: box, v: new THREE.Vector3(vx * 0.15, 5, vy * 0.15), w: new THREE.Vector3(0.01, 0, 0), floor: sl.z, born: 0, rest: false });
      for (let t = DT; t < 6; t += DT) { sl = slideStep(sl); updateActors(A, [{ id: "w", kind: "car", x: sl.x, y: sl.y, z: sl.z, heading: sl.rot, length: 4.5, width: 1.8, crashed: true }], t); const d = Math.abs(A.byId.get("w").root.position.y - z(sl.x, sl.y)); if (d > off) { off = d; offAt = `seed ${seed} u ${u}`; } }
      slides++; moved = Math.max(moved, Math.hypot(sl.x - best.q.x, sl.y - best.q.y)); rose = Math.max(rose, Math.abs(z(sl.x, sl.y) - best.q.z));
      const lies = new THREE.Box3().setFromObject(box).min.y; if (Math.hypot(box.position.x - best.q.x, box.position.z - best.q.y) > 5) { parts++; const d = Math.abs(lies - z(box.position.x, box.position.z)); partFar = Math.max(partFar, Math.abs(z(box.position.x, box.position.z) - best.q.z)); if (d > partOff) { partOff = d; partAt = `seed ${seed} u ${u}`; } }
    }
  }
  console.log(`     case arose: ${pts} places across the lanes, the land up to ${worstLand.toFixed(2)} m under them; ${slides} wrecks slid up to ${moved.toFixed(0)} m, their road up to ${rose.toFixed(2)} m higher or lower than where they were hit`);
  check(worst < SIT && over < 0.2, `anywhere on the lanes a wreck stands on the road (at most ${worst.toFixed(3)} m under it, ${at}, and ${over.toFixed(2)} m over it, where a ramp lies on the lane)`);
  check(slides === 72 && rose > 0.5 && off < SIT, `and stays on it all the way through its slide (at most ${off.toFixed(3)} m off, ${offAt})`);
  check(parts > 40 && partOff < 0.1, `${parts} thrown parts come to rest on the road where they land (at most ${partOff.toFixed(3)} m off, ${partAt}; the road there up to ${partFar.toFixed(1)} m from where they came off)`);
  /* a deck: the land 11 m down from 4 m past the edge, as a city's streets are */
  const deck = standOn([{ pts: [{ x: 0, y: 0, z: 5 }, { x: 100, y: 0, z: 9 }], left: [{ x: 0, y: -8 }, { x: 100, y: -8 }], right: [{ x: 0, y: 6 }, { x: 100, y: 6 }] }], (x, y) => (y > 10 || y < -12 ? -4 : 6.4)), near = (a, b) => Math.abs(a - b) < 1e-6;
  check(near(deck(50, 5), 7) && near(deck(50, -7.5), 7) && near(deck(50, 14), 7) && near(deck(50, 14, false), -4) && near(deck(50, 9.5), 6.4), "beside a drop a wreck is held at the road's height and a loose part falls; beside a verge it lies on the grass");
  check(/actors\.groundAt = world\.land \? world\.standAt : null;/.test(readFileSync(new URL("../src/game/three/stage.js", import.meta.url), "utf8")), "the stage stands its cars by it (source text)");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
