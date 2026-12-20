/* =====================================================================
   A DIFFERENT HIGHWAY EVERY RUN, AND WEATHER THAT CHANGES DURING A RUN (src/game/sections.js layoutOf, src/game/conditions.js skyPlan, src/game/endless.js `vary` and `sky`;
   Jay, 20 December 2026: "I'd definitely like the highway to vary between runs, and offer all possible variations we have made so far to vary gameplay ... Dynamic weather within a run would be ideal too").
   Expectations are restated here, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. DIFFERENT ROADS: over many seeds every lap is a drawn one (none falls back to the classic lap), the lane order, the interchange, the work zone, the hills and the shoulders differ between
        seeds, every lap has a narrow and a wide section, and the same seed draws the same road in another process (a seed can bring a road back).
     2. EVERY LAP KEEPS THE LOOP'S RULES: each loads with no lane capped, no closing or slip-road lane too long, no repeated point; hills no steeper than the classic lap's, level 0 at the
        near bend and at the interchange, the far bend level from end to end; real hills on every lap (Jay, 20 December, on the first build: "Not seeing much in the way of elevation changes up or down"); the work zone in a section of 3 lanes or more; potholes on each lap, and not the classic lap's.
     3. A RUN ON IT: a run with `vary` is on its seed's lap (its start road, the first section's lanes for wave 1), and a swimmer drives it for a minute and a half without leaving the road at the start
        and with the wave rising section by section. A run without `vary` is on the classic lap, exactly as before.
     4. THE WEATHER'S SPELLS: each spell a change, every weather one the season has, the same seed the same spells; a run with `sky` moves its car's grip and braking, the traffic's speed and gaps and
        the weather it names from one to the next through a change, with new traffic placed beyond the farther haze; the game turns it on only for real (unlocked) weather.
     5. THE PICTURE: through a change the screen's haze moves from the one weather's to the other's, the stage is set to the new look once and its sky and road mixed in between, and the falling snow
        or rain thins out by its amount.
     6. THE GHOST ON ANOTHER ROAD: a ghost keeps the road it was driven on, and uOf finds the place round the lap where this road's height is taken.
   Usage: node tools/verify-vary.mjs [sections, e.g. 1 4]
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/Game.jsx
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { layoutOf, CLASSIC, sectionsLoop, sectionShoulders, junctions, hillsOf, gradeOf, heightAt, hillZ, uOf, LAP, sectionsStartRoad, zonesOf, lanesOfSection } from "../src/game/sections.js";
import { potholes } from "../src/game/potholes.js";
import { newEndless, withLowCam, enTick, skyTick, sectionNow, levelOf } from "../src/game/endless.js";
import { skyPlan, skyAt, ODDS, WEATHER } from "../src/game/conditions.js";
import { lowSightFor, lowFog } from "../src/game/lowcam.js";
import { packTape, unpackGhost, newTape, recordAt } from "../src/game/runghost.js";
import { newWeatherFx, stepWeatherFx, drawWeatherFx } from "../src/game/weatherfx.js";
import { CARS, DEFAULT_CAR, carIn } from "../src/game/cars.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { loadMap } from "../src/map/load.js";
import { createStage } from "../src/game/three/stage.js";
import { DT } from "../src/sim/crossing.js";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);   // [instrument]
const MAX_GRADE = 0.085;          // the classic lap's steepest is about 8.3% [M: verify-hills]; a drawn hill no steeper [restated]
const STRAIGHT = 7000, BEND = Math.PI * 600;   // m [restated: sections.js STRAIGHT, BEND_R]
const NEAR = [0, 2 * STRAIGHT + BEND];   // where the near bend meets the straights [restated]
const LAP_CLIMB = 180, MEAN_CLIMB = 250;   // m climbed and fallen round a lap, at least on every lap and on average [Jay: "Not seeing much ... elevation"; the first build's laps averaged 123 m, the classic lap's is 388 (M, this check's own sum)]
const NARROW = 3, WIDE = 6;       // [Jay, 16 December: "both wider and narrow sections"; restated]
const SEASON_HAS = { winter: ["clear", "snow", "fog"], spring: ["clear", "rain", "fog"], summer: ["clear", "rain"], fall: ["clear", "rain", "fog"] };   // [restated: conditions.js ODDS]

/* ---------------------------------------------------------------- 1. DIFFERENT ROADS */
if (on(1)) {
  console.log("1. DIFFERENT ROADS");
  const lays = SEEDS.map((s) => layoutOf(s));
  const fell = lays.filter((l) => l === CLASSIC).length;
  console.log(`     case arose: ${lays.length} seeds drawn`);
  check(fell === 0, `every seed draws a lap of its own (${fell} fell back to the classic lap)`);
  const key = (f) => new Set(lays.map(f)).size;
  const orders = key((l) => l.sections.map((x) => x.lanes).join("")), ics = key((l) => l.interchanges.join()), zs = key((l) => JSON.stringify(l.zones)), hs = key((l) => JSON.stringify(l.hills)), sh = key((l) => JSON.stringify(l.shoulders)), lens = key((l) => l.sections.map((x) => x.at).join());
  check(orders >= 30, `the lane order differs between seeds (${orders} orders in ${lays.length})`);
  check(lens >= 35, `the sections' lengths differ (${lens} in ${lays.length})`);
  check(ics >= 30 && zs >= 30, `the interchange (${ics} places) and the work zone (${zs}) are in different places`);
  check(hs >= 30 && sh >= 30, `the hills (${hs}) and the shoulder patches (${sh}) differ`);
  const straightSides = new Set(lays.map((l) => (l.zones[0].at < STRAIGHT ? "first" : "second")));
  check(straightSides.size === 2, `the work zone comes on both straights (${[...straightSides].join(", ")})`);
  const counts = new Set(lays.flatMap((l) => l.sections.map((x) => x.lanes)));
  check([2, 3, 4, 5, 6, 7].every((n) => counts.has(n)), `every lane count from 2 to 7 comes up (${[...counts].sort().join(", ")})`);
  const both = lays.filter((l) => Math.min(...l.sections.map((x) => x.lanes)) <= NARROW && Math.max(...l.sections.map((x) => x.lanes)) >= WIDE).length;
  check(both === lays.length, `every lap has a section of ${NARROW} lanes or fewer and one of ${WIDE} or more (${both} of ${lays.length})`);
  const starts = lays.map((l) => l.sections[0].lanes);
  check(new Set(starts).size >= 3, `the run starts in sections of different widths (${[...new Set(starts)].sort().join(", ")} lanes)`);
  const code = `import("${pathToFileURL(path.resolve("src/game/sections.js")).href}").then((m) => console.log(JSON.stringify([7, 23, 911].map((s) => m.layoutOf(s)))))`;
  const other = spawnSync(process.execPath, ["-e", code], { encoding: "utf8" });
  check(other.status === 0 && other.stdout.trim() === JSON.stringify([7, 23, 911].map((s) => layoutOf(s))), "the same seed draws the same lap in another process");
  check(JSON.stringify(layoutOf(7)) !== JSON.stringify(layoutOf(8)), "seeds 7 and 8 draw different laps");
}

/* ---------------------------------------------------------------- 2. EVERY LAP KEEPS THE LOOP'S RULES */
if (on(2)) {
  console.log("2. EVERY LAP KEEPS THE LOOP'S RULES");
  let maps = 0, warned = 0, repeated = 0, steep = 0, notLevel = 0, narrowZone = 0, holes = 0, sameHoles = 0, worst = 0, zoneLanes = [];
  const classicHoles = JSON.stringify(potholes(CLASSIC).map((p) => [Math.round(p.u), p.lane]));
  for (const s of SEEDS.slice(0, 12)) {
    const lay = layoutOf(s), map = sectionsLoop(lay), L = loadMap(map);
    maps++;
    if (L.ok === false || L.error || (L.warnings ?? []).some((w) => /lanes-capped|accel-too-long/.test(JSON.stringify(w)))) warned++;
    for (const r of map.roads) for (let i = 1; i < r.points.length; i++) if (Math.hypot(r.points[i].x - r.points[i - 1].x, r.points[i].y - r.points[i - 1].y) < 0.1) repeated++;
    for (const h of hillsOf(lay)) { const g = gradeOf(h); worst = Math.max(worst, g); if (!(g <= MAX_GRADE)) steep++; }
    for (const u of NEAR) if (Math.abs(hillZ(u - 1, lay)) > 1e-9 || Math.abs(hillZ(u + 1, lay)) > 1e-9) notLevel++;
    if (Math.abs(hillZ(STRAIGHT + 1, lay) - hillZ(STRAIGHT + BEND - 1, lay)) > 1e-9) notLevel++;
    for (const j of junctions(lay)) if ((j.kind === "exit" || j.kind === "entrance") && Math.abs(hillZ(j.u, lay)) > 1e-9) notLevel++;
    for (const z of zonesOf(lay)) { zoneLanes.push(z.lanes); if (z.lanes < 2) narrowZone++; }
    const ph = potholes(lay);
    holes += ph.length;
    if (JSON.stringify(ph.map((p) => [Math.round(p.u), p.lane])) === classicHoles) sameHoles++;
  }
  console.log(`     case arose: ${maps} laps built and loaded`);
  check(warned === 0, `each loads, with no lane capped and no closing or slip-road lane too long for its road (${warned} did not)`);
  check(repeated === 0, `no road repeats a point (${repeated})`);
  console.log(`     case arose: ${SEEDS.slice(0, 12).reduce((a, s) => a + hillsOf(layoutOf(s)).length, 0)} hills; the steepest ${(worst * 100).toFixed(1)}%`);
  check(steep === 0, `no hill steeper than ${(MAX_GRADE * 100).toFixed(1)}% (${steep})`);
  check(notLevel === 0, `level 0 where the near bend meets the straights and at the interchange, and the far bend level end to end (${notLevel} places not)`);
  const climbs = SEEDS.map((s) => hillsOf(layoutOf(s)).reduce((a, h) => a + Math.abs(h.rise), 0)), classicClimb = hillsOf(CLASSIC).reduce((a, h) => a + Math.abs(h.rise), 0);
  const mean = climbs.reduce((a, b) => a + b, 0) / climbs.length, farUp = SEEDS.filter((s) => Math.abs(hillZ(STRAIGHT + 1, layoutOf(s))) > 1).length;
  console.log(`     case arose: ${SEEDS.length} laps climb and fall ${Math.round(Math.min(...climbs))} to ${Math.round(Math.max(...climbs))} m, ${Math.round(mean)} m on average (the classic lap ${classicClimb} m); ${farUp} take the far bend off 0 m`);
  check(Math.min(...climbs) >= LAP_CLIMB && mean >= MEAN_CLIMB, `every lap climbs and falls ${LAP_CLIMB} m or more, ${MEAN_CLIMB} m on average`);
  console.log(`     case arose: work zones with ${zoneLanes.join(", ")} lanes open`);
  check(narrowZone === 0, "every work zone leaves two lanes open or more");
  check(holes > 12 * 10, `potholes on every lap (${holes} on 12 laps)`);
  check(sameHoles === 0, `no lap has the classic lap's potholes (${sameHoles})`);
}

/* ---------------------------------------------------------------- 3. A RUN ON IT */
if (on(3)) {
  console.log("3. A RUN ON IT");
  for (const s of [3, 11, 29]) {
    const es = newEndless(s, { car: DEFAULT_CAR, sections: true, vary: true, reckless: true, pace: true });
    const lay = layoutOf(s);
    check(es.lay === lay && es.def.start.road === sectionsStartRoad(lay), `seed ${s}: the run is on its own lap (starts on ${es.def.start.road})`);
    check(es.world.target === levelOf(1, lay.sections[0].lanes).target, `seed ${s}: wave 1's traffic is the first section's (${lay.sections[0].lanes} lanes, ${es.world.target} cars)`);
    const roads = es.world.course.at[0].layout.legs, z = es.me && es.world.course;
    let rises = 0, wrong = 0, last = es.wave, lastSec = es.sec;
    const out = runEndless(withLowCam(es), swimmer({ car: CARS[DEFAULT_CAR] }), { maxS: 90, hook: (e) => { if (e.wave !== last) { rises++; if (e.sec === lastSec) wrong++; last = e.wave; lastSec = e.sec; } } });
    console.log(`     case arose: seed ${s} ran ${(out.dist / 1000).toFixed(1)} km, ended ${out.end?.why ?? "not"}, ${rises} waves up`);
    check(!(out.end && out.end.why !== "contact" && out.dist < 1500), `seed ${s}: the swimmer does not leave the road at the start (${out.end?.why ?? "still driving"} at ${(out.dist / 1000).toFixed(2)} km)`);
    check(wrong === 0, `seed ${s}: the wave rises only with a new section`);
  }
  const plain = newEndless(3, { car: DEFAULT_CAR, sections: true });
  check(plain.lay === undefined && plain.def.start.road === sectionsStartRoad(CLASSIC) && JSON.stringify(plain.workZones) === JSON.stringify(zonesOf(CLASSIC)), "without `vary` the run is on the classic lap");
  check(withLowCam(plain).potholes === potholes(), "and its potholes are the classic lap's");
  const game = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  console.log(`     case arose: the game builds ${(game.match(/newEndless\(/g) ?? []).length} Endless runs`);
  check((game.match(/sections: true, vary: true/g) ?? []).length === 3, "the game draws a new lap for every Endless run, the test drive's too");
}

/* ---------------------------------------------------------------- 4. THE WEATHER'S SPELLS */
if (on(4)) {
  console.log("4. THE WEATHER'S SPELLS");
  let repeats = 0, foreign = 0, spells = 0;
  for (const season of Object.keys(SEASON_HAS)) for (const s of SEEDS) {
    const p = skyPlan(s, season, "clear");
    spells += p.spells.length;
    p.spells.forEach((x, i) => { if (i && x.w === p.spells[i - 1].w) repeats++; if (!SEASON_HAS[season].includes(x.w)) foreign++; });
  }
  console.log(`     case arose: ${spells} spells over ${SEEDS.length} seeds in each season`);
  check(repeats === 0, `every spell is a change from the one before (${repeats} were not)`);
  check(foreign === 0, `every spell's weather is one its season has (${foreign} were not)`);
  const p1 = skyPlan(5, "winter", "snow");
  check(JSON.stringify(p1) === JSON.stringify(skyPlan(5, "winter", "snow")) && JSON.stringify(p1) !== JSON.stringify(skyPlan(6, "winter", "snow")), "the same seed gives the same spells, another seed others");
  const firstAt = SEEDS.map((s) => skyPlan(s, "fall", "clear").spells[1]?.at ?? Infinity);
  check(Math.max(...firstAt) <= 120, `the first change comes within two minutes of a run (latest ${Math.max(...firstAt)} s)`);

  /* a run whose weather turns from clear to snow 3 s in, over 2 s */
  const sky = { spells: [{ at: 0, w: "clear" }, { at: 3, w: "snow" }], blend: 2 };
  let es = withLowCam(newEndless(4, { car: DEFAULT_CAR, sections: true, vary: true, cond: { time: "day", season: "winter", weather: "clear" }, sky }));
  const car = CARS[DEFAULT_CAR], snow = carIn(car, "snow"), seen = [];
  for (let i = 0; i < 7 / DT && !es.end; i++) { const k = skyTick(es); seen.push({ rt: k.world.t - k.t0, grip: carIn(car, k.wx).grip, pace: k.world.weather?.pace ?? 1, w: k.cond.weather, sight: k.world.shapeSight }); es = enTick(es, { steer: 0, slider: 0.4, signal: null }); }
  const at = (rt) => seen.reduce((b, x) => (Math.abs(x.rt - rt) < Math.abs(b.rt - rt) ? x : b));
  const before = at(2), mid = at(4), after = at(6);
  console.log(`     case arose: grip ${before.grip.toFixed(2)} -> ${mid.grip.toFixed(2)} -> ${after.grip.toFixed(2)}, the traffic's pace ${before.pace} -> ${mid.pace.toFixed(3)} -> ${after.pace}`);
  check(before.grip === car.grip && Math.abs(after.grip - snow.grip) < 1e-9 && mid.grip < before.grip && mid.grip > after.grip, "the car's grip goes from clear's to snow's, part way at the change's middle");
  check(before.pace === 1 && Math.abs(after.pace - WEATHER.snow.pace) < 1e-9 && mid.pace < 1 && mid.pace > WEATHER.snow.pace, "the traffic's speed goes the same way");
  check(before.w === "clear" && after.w === "snow", `the run's weather is clear, then snow (${before.w}, ${mid.w}, ${after.w})`);
  const farther = Math.max(lowSightFor(DEFAULT_CAR, "clear"), lowSightFor(DEFAULT_CAR, "snow"));
  check(mid.sight === farther && after.sight === lowSightFor(DEFAULT_CAR, "snow"), `new traffic is placed beyond the farther haze through the change (${mid.sight} m), then snow's (${after.sight} m)`);
  const still = withLowCam(newEndless(4, { car: DEFAULT_CAR, sections: true, cond: { time: "day", season: "winter", weather: "fog" } }));
  let s2 = still; for (let i = 0; i < 4 / DT; i++) s2 = enTick(s2, { steer: 0, slider: 0.4, signal: null });
  check(s2.cond.weather === "fog" && s2.wx === undefined && s2.world.weather === still.world.weather, "without `sky` the weather holds all run, as before");
  const game = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/const sky = (pinned \? \(pinned\.sky \? skyPlan\(endSeed, cond\.season, cond\.weather\) : null\) : )?cond && cleanLock\(condLock\)\.weather === REAL \? skyPlan\(/.test(game), "the game changes the weather only where the player has not locked it (a pinned road, seedrace.js, carries its own: verify-seedrace section 5)");
}

/* ---------------------------------------------------------------- 5. THE PICTURE */
const W = 412, H = 915;
async function loop() {
  const { build } = await import("vite");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "vary-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/HighwayRun.js"), output: { format: "es", entryFileNames: "run.mjs" } } }, esbuild: { jsx: "automatic" } });
  return import(pathToFileURL(path.join(tmp, "run.mjs")).href);
}
function countCtx(n) {
  const stub = () => new Proxy(function () {}, { get: (_, p) => (p === "width" ? 0 : stub()), apply: () => stub() });
  return new Proxy({}, {
    get(t, p) { if (p in t) return t[p]; if (p === "fillRect") return () => { n.rects++; }; if (p === "measureText") return (s) => ({ width: 7 * String(s).length }); if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop() {} }); return () => stub(); },
    set(t, p, v) { t[p] = v; return true; },
  });
}
const standIn = () => ({ shadowMap: {}, debug: {}, outputColorSpace: "", toneMapping: 0, toneMappingExposure: 1, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, setRenderTarget() {}, clear() {}, dispose() {}, forceContextLoss() {}, render() {} });
if (on(5)) {
  console.log("5. THE PICTURE");
  const fx = newWeatherFx("snow", 3), all = { rects: 0 }, half = { rects: 0 };
  stepWeatherFx(fx, 0.1, 20);
  drawWeatherFx(countCtx(all), fx, { w: W, h: H }, { low: false });
  drawWeatherFx(countCtx(half), fx, { w: W, h: H }, { low: false, amount: 0.5 });
  console.log(`     case arose: ${all.rects} flakes drawn in full`);
  check(all.rects > 100 && Math.abs(half.rects - all.rects / 2) <= all.rects * 0.1, `half the amount draws about half the flakes (${half.rects} of ${all.rects})`);

  const { runHighwayDrive } = await loop();
  const sky = { spells: [{ at: 0, w: "clear" }, { at: 2, w: "fog" }], blend: 2 };
  const hs0 = withLowCam(newEndless(9, { car: DEFAULT_CAR, sections: true, vary: true, cond: { time: "day", season: "fall", weather: "clear" }, sky }));
  const canvas = { clientWidth: W, clientHeight: H, width: 0, height: 0, addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  canvas.getContext = () => countCtx({ rects: 0 });
  const hz = { ...canvas, getContext: () => countCtx({ rects: 0 }) }, doc = { visibilityState: "visible", createElement: () => hz, addEventListener() {}, removeEventListener() {} };
  const win = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, document: doc };
  const frames = [], times = [], mixes = [];
  let pending = null, now = 1000;
  const makeStage = () => { const st = createStage({}, { renderer: standIn() }); const f = st.frame, sT = st.setTime, sW = st.setWeather; st.frame = (q) => { frames.push({ t: q.t, near: q.low?.fogNear, far: q.low?.fogFar }); return f(q); }; st.setTime = (c) => { times.push(c); return sT(c); }; st.setWeather = (k) => { mixes.push({ ...k, bg: st.scene.background.getHex() }); return sW(k); }; return st; };
  globalThis.performance.now = () => now;
  runHighwayDrive({ canvas, gl: {}, hs0, low: true, makeStage, win, raf: (fn) => { pending = fn; return 1; }, cancel: () => { pending = null; }, onEnd() {} });
  for (let i = 0; i < 120 && pending; i++) { const fn = pending; pending = null; fn(now); now += 50; }
  const clear = lowFog(DEFAULT_CAR, "clear"), fog = lowFog(DEFAULT_CAR, "fog");
  const rt = (f) => f.t - hs0.t0, early = frames.find((f) => rt(f) > 0.5 && rt(f) < 1.5), late = frames.find((f) => rt(f) > 4.5), mid = frames.find((f) => rt(f) > 2.8 && rt(f) < 3.2);
  console.log(`     case arose: ${frames.length} frames over ${(rt(frames[frames.length - 1])).toFixed(1)} s of run; haze far ${early?.far.toFixed(0)} -> ${mid?.far.toFixed(0)} -> ${late?.far.toFixed(0)}`);
  check(early && late && mid && Math.abs(early.far - clear.far) < 1e-6 && Math.abs(late.far - fog.far) < 1e-6 && mid.far < clear.far && mid.far > fog.far, "the haze closes in from clear's to fog's, part way in the middle of the change");
  const sets = times.filter((c) => c && typeof c === "object").map((c) => c.weather);
  check(sets.join() === "clear,fog", `the stage's look is set to clear, then once to fog (${sets.join(", ")})`);
  const midMix = mixes.find((k) => k.f > 0.3 && k.f < 0.7), endMix = mixes[mixes.length - 1];
  console.log(`     case arose: ${mixes.length} sky mixes, one at f ${midMix?.f.toFixed(2)}`);
  check(midMix && endMix && midMix.from === "clear" && midMix.to === "fog" && midMix.bg !== endMix.bg, "through the change the sky is mixed part way between the two");
}

/* ---------------------------------------------------------------- 6. THE GHOST ON ANOTHER ROAD */
if (on(6)) {
  console.log("6. THE GHOST ON ANOTHER ROAD");
  const tape = newTape();
  recordAt(tape, 0, { x: 1, y: 2, z: 3, heading: 0 }, 0); recordAt(tape, 0.25, { x: 2, y: 2, z: 3, heading: 0 }, 1);
  const g = unpackGhost(packTape(tape, DEFAULT_CAR, 10, 42), DEFAULT_CAR), g0 = unpackGhost(packTape(tape, DEFAULT_CAR, 10), DEFAULT_CAR);
  check(g?.road === 42 && g0?.road === null, "a ghost keeps the seed of the road it was driven on, and none on the classic lap");
  const lay = layoutOf(17), map = sectionsLoop(lay);
  let n = 0, worst = 0;
  for (const r of map.roads.filter((q) => /^lanes-/.test(q.id))) for (let i = 0; i < r.points.length; i += 25) { const p = r.points[i]; worst = Math.max(worst, Math.abs(heightAt(uOf(p.x, p.y), lay) - (p.z ?? 0))); n++; }
  console.log(`     case arose: ${n} road points round a drawn lap`);
  check(worst < 0.05, `uOf finds each road point's place round the lap: the road's height there within 5 cm (worst ${(worst * 100).toFixed(1)} cm)`);
  const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  check(/best\.road \?\? null\) !== \(hs\.lay\?\.seed \?\? null\)/.test(src) && /packTape\(tape, hs0\.car, hs\.score \?\? 0, hs0\.lay\?\.seed \?\? null\)/.test(src), "the run records its road with its ghost, and sets a ghost from another road on this road's height");
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
