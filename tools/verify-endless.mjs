/* =====================================================================
   ENDLESS (slice 22; src/game/endless.js, tools/lib/endless-drive.mjs). The swimmer is a policy: it signals, changes lane where the sim's own gapFor gives a sound driver a gap, and holds 20 km/h over the traffic.
   Expectations are restated here in the check, not read from the module's constants. Every negative assertion has its case-arose line directly above it.

     1. THE ROAD HOLDS TRAFFIC: over each swimmer run, the cars shaped around the player hold the wave's target.
     2. ESCALATION: the three levers step each wave as specified, the world's own fields carry them, and the swimmer is harder to swim through (the share of seconds with a gap into a neighbouring lane, by the sim's gapFor, falls wave 1 to 6 to the cap). THE PLANNER'S RULING, 3 December: the close-call line is retired as an instrument error [M, instrument does not measure the named quantity] and reported only.
     3. THE END: a constructed contact ends the run on that tick, leaving the paved road ends it, and with no contact it goes on.
     4. THE SWIMMER'S SURVIVAL, reported, nothing asserted.
     5. PLACEMENT: nothing is placed inside the view polygon or within the camera's sight, at every shaping step of the runs.
     6. THE BEST: written through storage, survives a reload of the adapter, replaced only by a longer one.
     7. THE TITLE: Endless is reachable and mounts.
     20 (slice 33) MOVED to tools/verify-sideways.mjs (amendment 2).
     19 (slice 31): THE CHAIN: lane-change and near-miss links, the multiplier, the score and its per-car best, the chain on the HUD and the end screen.
     8-11 (slice 25, revised in slice 26 for fifteen cars): THE CARS, TODAY'S CAR UNTOUCHED, THE CHOICE AND EACH CAR'S BEST, SPEED AND THE SCREEN.
     18 (slice 30): THE LOW CHASE CAMERA, a test (tools/lib/slice30-check.mjs; alone: node tools/lib/slice30-run.mjs).
     17 (slice 29): BRAKING YOU CAN ALWAYS USE (tools/lib/slice29-check.mjs); slice 29 also changes 15's discourteous lines (every driver answers the horn).
     15 (slice 27): THE HORN THAT CLEARS THE ROAD. Section 11 also holds slice 27's meets a minute, on a corrected instrument (tools/lib/endless-drive.mjs runPinned).
     12-14 (slice 26): THE LANE CHANGE, THE STEERING CURVE, HOW THE FIFTEEN LOOK (every cue inside today's footprint).
   Usage: node tools/verify-endless.mjs [sections, e.g. 2 5]   (sections need the runs they read; all of them are made lazily)
   ===================================================================== */
import { newEndless, enTick, levelOf, waveAt, kmOf, betterBest, onPaved, BEST_KEY, WAVE_S, endlessZoom, SIGHT_GAME } from "../src/game/endless.js";
import { CARS, CAR_IDS, DEFAULT_CAR, LAST_CAR_KEY, OLD_BEST_KEYS, bestKeyOf, scoreKeyOf, inputsOf, dropOldBests } from "../src/game/cars.js";
import { hwTick, newHighway } from "../src/game/highway.js";
import { newPlayer, stepPlayerOn, V_MAX, GRIP, BRAKE_MAX } from "../src/sim/player.js";
import { highwayType, HIGHWAY_LEVELS, laneState, gapOpen, viewCone, inPolygon, footprintOf, eyeAt } from "../src/game/highway.js";
import { swimmer, runEndless, runPinned } from "./lib/endless-drive.mjs";
import { hornChecks } from "./lib/slice27-check.mjs";
import { brakingChecks } from "./lib/slice29-check.mjs";
import { lowCamChecks } from "./lib/slice30-check.mjs";
import { chainChecks } from "./lib/slice31-check.mjs";
import { run as sidewaysRun } from "./lib/slice33-check.mjs";
import { strafeChecks, strafeContact, untouched as strafeUntouched, measure as strafeMeasure } from "./lib/slice28-check.mjs";
import { poseOf, DT } from "../src/sim/crossing.js";
import { zoomFor, LEAD_MAX } from "../src/iso/chase.js";
import { groundAt, CENTRE_Y } from "../src/iso/freecam.js";
import { driverPose } from "../src/sim/drive.js";
import { pavedAt } from "../src/sim/surface.js";
import { readFileSync, mkdirSync, mkdtempSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/* A window just real enough for storage.js to find a localStorage that works (it detects by writing), and for the title to render. */
const store = new Map();
globalThis.window = { location: { hash: "", href: "http://localhost/", search: "" }, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame() {}, cancelAnimationFrame() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 780,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
globalThis.localStorage = globalThis.window.localStorage;
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const RUN_S = Number(process.env.ENDLESS_RUN_S) || 600;   // the spec's ten-minute run [Jay's spec]; ENDLESS_RUN_S shortens it for a sabotage run only

/* The drawn poses of a state, as the screen's tick draws them (the player's own and every other vehicle's). */
const posesOf = (es) => {
  const mePose = driverPose(es.me, es.world.course);
  return { mePose, poses: es.world.actors.filter((a) => !a.shadow && !a.offLane).map((a) => (a.player ? { ...mePose, id: a.id, player: true } : { ...poseOf(es.world, a), id: a.id, heading: poseOf(es.world, a).rot, kind: a.kind })) };
};
/* Two footprints overlap: a corner of one inside the other (an independent test of the sim's contact). */
const overlap = (a, b0, m = 0) => { const b = { ...b0, length: (b0.length ?? 4.5) + 2 * m, width: (b0.width ?? 1.8) + 2 * m }, A = footprintOf(a), B = footprintOf(b); return A.some((q) => inPolygon(B, q)) || B.some((q) => inPolygon(A, q)) || inPolygon(A, b) || inPolygon(B, a); };

/* ---------------------------------------------------------------- the runs, made once */
/* THE GAME CAMERA'S SIGHT, derived here and not read from endless.js (REVISED 4 December: Endless places cars nearer than shaping's 400 m, at the game screen's own bound): the farthest ground point a screen
   corner shows from the car, at the chase camera's longest lead with no zoom-out (REVISED slice 25: the game now widens with speed, endlessZoom, so the widest is the fastest car at its top, not LEAD_MAX alone), over the screens verify-shaping lists, held either way. [D: iso/chase.js zoomFor, iso/freecam.js groundAt] */
const sightMOf = (ids, tops = ids.map((id) => CARS[id].top)) => { let widest = 0; for (const [a, b] of [[360, 780], [393, 851], [412, 915], [430, 932], [768, 1024], [820, 1180], [1024, 1366]]) for (const [w, h] of [[a, b], [b, a]]) for (const top of tops) {
  const k = endlessZoom(w, h, LEAD_MAX, zoomFor(w, h, LEAD_MAX), top), cam = { x: 0, y: 0, k, rot: 0 }, canvas = { w, h }, me = groundAt(cam, canvas, w / 2, h * CENTRE_Y + 0.707 * k * LEAD_MAX);
  for (const [px, py] of [[0, 0], [w, 0], [0, h], [w, h]]) { const g = groundAt(cam, canvas, px, py); widest = Math.max(widest, Math.hypot(g.x - me.x, g.y - me.y)); } } return widest; };
/* REVISED slice 25: a run places beyond its own car's sight (endless.js sightFor): section 5 runs today's car, section 11 the fastest car, the Longtail. */
const SIGHT_M = sightMOf([], [V_MAX]), SIGHT_HYPER = sightMOf(["longtail"]);   // REVISED slice 26: section 5 runs today's car (`car: null`), so its reference is V_MAX, not the default car's top; section 11's is the Longtail's, 370 km/h
let FULL = null;
/* THE REFERENCE ORACLE DRIVES THE REFERENCE CAR (planner, 4 December): the full runs of sections 1 to 6 are today's car (`car: null`: no power, vmax or drag; the game itself never passes null, its default is the Sedan), because every bar here was set against it
   (the swimmer line read 10.9 in it at 200 m, 9.1 in the Sedan, 9.4 in the Sedan with the aim capped at V_MAX [M, 4 December]). The five cars are covered at speed by section 11, which passes each car. */
function fullRuns() {
  if (FULL) return FULL;
  FULL = SEEDS.map((seed) => {
    const es0 = newEndless(seed, { car: null }), pol = swimmer(), rec = { gap: [], seed, held: [], near: [], waves: new Map(), placed: [], freeDv: [], contactTicks: 0, overlapTicks: 0, overlapAt: [], nearTicks: 0, ticks: 0, endTickOverlap: null };
    const known = new Set(es0.world.actors.map((a) => a.id));
    let prev = null;
    const es = runEndless(es0, pol, { maxS: RUN_S, hook: (e) => {
      rec.ticks++;
      const w = e.world;
      /* THE WAVE'S FIELDS, a second and more into each wave, as the world has them */
      if (!rec.waves.has(e.wave) && w.t - e.t0 >= (e.wave - 1) * WAVE_S + 2) rec.waves.set(e.wave, { ahead: w.shapeAhead, target: w.target, skill: w.skill, trucks: w.trucks, drawn: w.skillDrawn });
      const others = w.actors.filter((a) => !a.player && !a.crash && !a.parked && !a.shadow);
      if (rec.ticks % 20 === 0) {
        /* THE GAP SHARE [Jay: "harder to swim through"]: is there a gap, by the sim's own gapFor asked of a sound driver (highway.js gapOpen, the way tools/lib/highway-gaps.mjs asks), into EITHER adjacent lane of the carriageway, at the player this second */
        const ln = laneState(e.me, w);
        if (!ln.accel) rec.gap.push({ wave: e.wave, open: [-1, 1].some((d) => ln.pos + d >= 0 && ln.pos + d < ln.lanes && gapOpen(w, e.me, d)) });
        rec.held.push({ t: w.t - e.t0, n: others.length, target: w.target, wave: e.wave });
        const me = poseOf(w, e.me);
        const ds = others.map((a) => { const p = poseOf(w, a); return Math.hypot(p.x - me.x, p.y - me.y); });
        rec.near.push({ wave: e.wave, n: ds.filter((d) => d < 300).length, nearest: Math.min(Infinity, ...ds) });
      }
      /* NEW CARS THIS TICK THAT SHAPING PLACED: in the state they first exist in, against the view the screen draws from the player's eye */
      const fresh = w.actors.filter((a) => !known.has(a.id));
      for (const a of fresh) known.add(a.id);
      const placed = fresh.filter((a) => a.placed != null);
      if (placed.length) {
        const { mePose, poses } = posesOf(e), cone = viewCone(eyeAt(mePose, e.me), poses), shown = new Set(cone.shown.map((q) => q.id));
        for (const a of placed) { const q = poses.find((x) => x.id === a.id); if (q) rec.placed.push({ t: w.t - e.t0, id: a.id, inView: shown.has(a.id), dist: Math.hypot(q.x - mePose.x, q.y - mePose.y) }); }
      }
      /* THE NEGATIVE'S EXPOSURE AND ITS SUBJECT: every tick the run goes on, does the player's footprint overlap anybody's? */
      if (rec.ticks % 2 === 0) {
        const { mePose, poses } = posesOf(e), mine = poses.find((q) => q.player);
        let close = false;
        for (const q of poses) { if (q.player) continue; if (Math.hypot(q.x - mine.x, q.y - mine.y) < 30) close = true; if (Math.hypot(q.x - mine.x, q.y - mine.y) < 12 && overlap(mine, q)) { rec.overlapTicks++; rec.overlapAt.push(w.t - e.t0); rec.overlapInfo ??= { seed, t: w.t - e.t0, other: q.id, kind: q.kind, d: Math.hypot(q.x - mine.x, q.y - mine.y).toFixed(2), actor: JSON.stringify((({ crash, parked, shadow, offLane, lc, v, s }) => ({ crash, parked, shadow, offLane, v, s, lc: !!lc }))(w.actors.find((x) => x.id === q.id))) }; } }
        if (close) rec.nearTicks++;
        /* the speed held over the traffic around it, with nobody within 6 s ahead in its lane (free running): the oracle's 20 km/h */
        const around = others.filter((a) => (a.k ?? 0) === (e.me.k ?? 0) && a.s - e.me.s >= -100 && a.s - e.me.s <= 200);
        if (around.length >= 2 && !around.some((a) => a.route === e.me.route && a.s > e.me.s && a.s - e.me.s < 6 * Math.max(e.me.v, 1))) rec.freeDv.push(e.me.v - around.reduce((s, a) => s + (a.v ?? 0), 0) / around.length);
      }
      prev = e;
    } });
    return { ...rec, es, t: es.world.t - es.t0, closeCalls: pol.closeCalls };
  });
  return FULL;
}
const fmt = (xs) => xs.join(", ");

/* ---------------------------------------------------------------- 1 */
if (on(1)) {
  console.log("1. THE ROAD HOLDS TRAFFIC: the cars shaped around the player hold the wave's target");
  const runs = fullRuns();
  /* The spec's "cars within 300 m of the player" cannot be the shaped count: a 300 m disc of the loop is a fraction of the shaping window (endless.js WINDOW_AHEAD and WINDOW_BEHIND, 500 and 300 m since 4 December), so the shaped count (n) is held and the cars near the player are reported. */
  const secs = runs.reduce((s, r) => s + r.held.length, 0), long = runs.filter((r) => r.t >= RUN_S - 1).length;
  check(secs >= 600 && runs.every((r) => r.t >= 60), `the case arose: ${secs} one-second samples of the shaped count over ${runs.length} runs, each at least 60 s; ${long} of ${runs.length} runs went the full ${RUN_S} s  [M, this run]`);
  const targets = new Set(runs.flatMap((r) => r.held.map((h) => h.target)));
  check(targets.size >= 5, `the case arose: the target itself moved through ${targets.size} values (${[...targets].sort((a, b) => a - b).join(", ")}), so the count was held against a rising target`);
  let worst = 0;
  for (const r of runs) {
    let low = 0;
    for (const h of r.held) { if (h.n < 0.8 * h.target) { low++; worst = Math.max(worst, low); } else low = 0; }   // [invented: the spec's 20% and 5 s]
  }
  check(worst <= 5, `never more than 20% under the wave's target for more than 5 s: the longest run under it was ${worst} s  [M, this run]`);
  /* NEVER EMPTY (4 December; Jay: "Every endless run should start with some traffic ahead of you, driving with nothing going on for minutes is the opposite of the instant gameplay endless is supposed to offer"):
     the run opens with a car on screen, and never goes EMPTY_S s with nobody within 100 m of the player [invented, for Jay]. Slice 22 as shipped went up to 91 s [M, tools/scratch/endless-met.mjs, 180 s, seeds 1-8]. */
  const EMPTY_S = 20, ON_SCREEN = 150;   // [invented, for Jay]; 150 m: well inside what the game camera shows ahead (SIGHT_M is its widest corner)
  const opens = runs.map((r) => r.near[0]?.nearest ?? Infinity);
  check(runs.every((r) => r.near.length >= 30), `the case arose: every run has at least 30 one-second samples of the nearest car (fewest ${Math.min(...runs.map((r) => r.near.length))})`);
  check(opens.every((d) => d < ON_SCREEN), `every run opens with a car within ${ON_SCREEN} m of the player at its first second: ${opens.map((d) => d.toFixed(0)).join(", ")} m  [M, this run]`);
  const empty = runs.map((r) => { let run = 0, most = 0; for (const n of r.near) { if (n.nearest >= 100) { run++; most = Math.max(most, run); } else run = 0; } return most; });
  check(empty.every((x) => x < EMPTY_S), `no run goes ${EMPTY_S} s with nobody within 100 m: the longest per run ${empty.join(", ")} s  [M, this run]`);
  const byWave = new Map();
  for (const r of runs) for (const n of r.near) { const a = byWave.get(n.wave <= 1 ? 1 : n.wave <= 4 ? 4 : n.wave <= 8 ? 8 : 12) ?? []; a.push(n.n); byWave.set(n.wave <= 1 ? 1 : n.wave <= 4 ? 4 : n.wave <= 8 ? 8 : 12, a); }
  const zero = runs.flatMap((r) => r.near).filter((n) => n.n === 0).length, all = runs.flatMap((r) => r.near).length;
  const nearMean = (f) => { const x = runs.flatMap((r) => r.near).filter((n) => f(n.wave)).map((n) => n.n); return { m: x.reduce((s, v) => s + v, 0) / Math.max(1, x.length), k: x.length }; };
  const n1 = nearMean((w) => w === 1), n6 = nearMean((w) => w === 6), nc = nearMean((w) => w >= 12);
  console.log(`      cars within 300 m of the player: wave 1 ${n1.m.toFixed(1)}, wave 6 ${n6.m.toFixed(1)}, cap waves (12 and on) ${nc.m.toFixed(1)}  (${n1.k}, ${n6.k}, ${nc.k} samples)  [M, this run]`);
  check(n1.k >= 100 && n6.k >= 100 && nc.k >= 100, "the case arose: at least 100 one-second samples in wave 1, in wave 6 and at the cap");
  check(n6.m > n1.m && nc.m > n6.m, `cars within 300 m of the player rise: wave 1 ${n1.m.toFixed(1)} < wave 6 ${n6.m.toFixed(1)} < cap ${nc.m.toFixed(1)}  [M, this run]`);
  console.log(`      REPORTED, NOT ASSERTED: cars within 300 m of the player, mean by wave band: ${[...byWave.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `to wave ${k}: ${(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)}`).join("; ")}; nobody within 300 m in ${zero} of ${all} samples  [M, this run]`);
}

/* ---------------------------------------------------------------- 2 */
if (on(2)) {
  console.log("\n2. ESCALATION: the shaped count, the skill dial and the trucks step each wave");
  /* restated from the spec: cars +3 a wave to the cap 60 by wave 12, the window ahead fixed at 500 m (REVISED 4 December: it narrowed -73 m a wave to 700, and the window is now tight from the start), the dial -0.05 a wave to -0.5 (slice 19's Hard, -0.45, at wave 10), trucks +0.02 a wave from 0.1 to 0.3 */
  const expect = (w) => ({ ahead: 500, target: Math.min(60, 30 + 3 * (w - 1)), skill: Math.max(-0.5, Math.round(-0.05 * (w - 1) * 1000) / 1000) || 0, trucks: Math.min(0.3, Math.round((0.1 + 0.02 * (w - 1)) * 1000) / 1000) });
  let bad = 0;
  for (let w = 1; w <= 25; w++) { const a = levelOf(w), e = expect(w); if (a.target !== e.target || a.ahead !== e.ahead || Math.abs(a.skill - e.skill) > 1e-9 || Math.abs(a.trucks - e.trucks) > 1e-9) { bad++; console.log(`      wave ${w}: ${JSON.stringify(a)} against ${JSON.stringify(e)}`); } }
  check(bad === 0, `levelOf steps as specified at waves 1 to 25 (${bad} differ)`);
  const L1 = levelOf(1), L10 = levelOf(10), L11 = levelOf(11), L30 = levelOf(30);
  check(L1.target === HIGHWAY_LEVELS.easy.cars && L1.trucks === HIGHWAY_LEVELS.easy.trucks && L1.skill === HIGHWAY_LEVELS.easy.skill, `wave 1 is the Easy highway's: ${JSON.stringify(L1)}`);
  check(Math.abs(L10.skill - HIGHWAY_LEVELS.hard.skill) < 1e-9 && L11.skill < HIGHWAY_LEVELS.hard.skill && L30.skill === L11.skill, `the dial reaches slice 19's Hard (${HIGHWAY_LEVELS.hard.skill}) at wave 10, goes one step past it at wave 11 (${L11.skill}), and stops`);
  check(L30.trucks === 0.3 && L30.target === 60 && L30.ahead === 500 && levelOf(12).target === 60 && levelOf(10).target < 60 && waveAt(0) === 1 && waveAt(WAVE_S - 0.05) === 1 && waveAt(WAVE_S) === 2 && waveAt(10 * WAVE_S) === 11, "trucks stop at 0.3, the count at its cap, and a wave is 30 s of driving");
  /* in the runs: the world's own fields carry it */
  const runs = fullRuns();
  let seen = 0, off = 0, redrawn = 0, drawnN = 0;
  for (const r of runs) for (const [w, f] of r.waves) { seen++; const e = expect(w); if (f.target !== e.target || f.ahead !== e.ahead || Math.abs(f.skill - e.skill) > 1e-9 || Math.abs(f.trucks - e.trucks) > 1e-9) off++; drawnN++; if (Math.abs((f.drawn ?? 0) - e.skill) < 1e-9) redrawn++; }
  check(seen >= 20 && new Set(runs.flatMap((r) => [...r.waves.keys()])).size >= 5, `the case arose: ${seen} wave starts recorded across the runs, ${new Set(runs.flatMap((r) => [...r.waves.keys()])).size} different waves`);
  check(off === 0, `at every wave start of every run the world's target, skill and trucks are the wave's (${off} of ${seen} differ)  [M, this run]`);
  check(redrawn === drawnN, `and the sim has redrawn its drivers at the dial (world.skillDrawn): ${redrawn} of ${drawnN}`);
  /* the swimmer's close calls, fixed at a wave, over the seeds: a close call is a gap under 1 s to a car in the lane entered */
  const fixed = (wave, secs) => {
    let T = 0, lc = 0, cc = 0, D = 0, ended = 0; const gaps = [];
    for (const seed of SEEDS) { const pol = swimmer(), es = runEndless(newEndless(seed, { wave }), pol, { maxS: secs }); T += es.world.t - es.t0; D += es.dist; if (es.end) ended++; lc += pol.closeCalls.length; for (const c of pol.closeCalls) { gaps.push(c.gap); if (c.gap < 1) cc++; } }
    return { T, lc, cc, per: cc / (T / 60), gaps, kmpm: D / 1000 / (T / 60), ended };
  };
  const a = fixed(1, 240), b = fixed(6, 240);
  check(a.lc >= 20 && b.lc >= 20, `the case arose: lane changes into a gap, ${a.lc} in wave 1 and ${b.lc} in wave 6 (${(a.T / 60).toFixed(0)} and ${(b.T / 60).toFixed(0)} minutes of driving, ${SEEDS.length} seeds each)  [M, this run]`);
  console.log(`      close calls (a gap under 1 s to a car in the lane entered): wave 1 ${a.cc} (${a.per.toFixed(2)} a minute), wave 6 ${b.cc} (${b.per.toFixed(2)} a minute)  [M, this run]`);
  const med = (g) => { const x = g.filter(Number.isFinite).sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
  console.log(`      REPORTED, NOT ASSERTED: median headway in the lane entered ${med(a.gaps).toFixed(1)} s (wave 1) and ${med(b.gaps).toFixed(1)} s (wave 6); distance ${a.kmpm.toFixed(2)} and ${b.kmpm.toFixed(2)} km a minute; runs ended ${a.ended} and ${b.ended} of ${SEEDS.length}  [M, this run]`);
  /* RETIRED, NOT LOOSENED (the planner's ruling, 3 December): the swimmer takes only gaps gapFor gives a sound driver, so its close calls cannot rise however hard the road gets. [M, instrument does not measure the named quantity.] The numbers stay reported above; the quantity Jay named is the gap share, below. */
  console.log(`      REPORTED, NOT ASSERTED [M, instrument does not measure the named quantity]: close calls per minute, wave 6 ${b.per.toFixed(2)} against wave 1 ${a.per.toFixed(2)}`);
  {
    const share = (f) => { const x = runs.flatMap((r) => r.gap).filter((g) => f(g.wave)); return { p: x.filter((g) => g.open).length / Math.max(1, x.length), k: x.length }; };
    const g1 = share((w) => w === 1), g6 = share((w) => w === 6), gc = share((w) => w >= 12);
    console.log(`      share of seconds with a gap into either adjacent lane: wave 1 ${(100 * g1.p).toFixed(1)}%, wave 6 ${(100 * g6.p).toFixed(1)}%, cap waves ${(100 * gc.p).toFixed(1)}%  (${g1.k}, ${g6.k}, ${gc.k} samples)  [M, this run]`);
    check(g1.k >= 100 && g6.k >= 100 && gc.k >= 100, "the case arose: at least 100 one-second samples of the gap share in wave 1, wave 6 and at the cap");
    check(g6.p < g1.p && gc.p < g6.p, `it is harder to swim through: a sound driver has a gap in a neighbouring lane less often in wave 6 than in wave 1, and less at the cap than in wave 6  [M, this run]`);
  }
  const dv = runs.flatMap((r) => r.freeDv), mean = dv.reduce((s, x) => s + x, 0) / Math.max(1, dv.length);
  check(dv.length >= 1000, `the case arose: ${dv.length} samples of the swimmer running free among traffic  [M, this run]`);
  /* the swimmer's aim is capped at V_MAX (tools/lib/endless-drive.mjs): the oracle's pace does not move with the car's capability; 10.9 in today's car, 9.1 in the Sedan uncapped, 10.1 with its vmax omitted [M, 4 December]. The bar is unchanged. */
  check(mean * 3.6 > 10, `the swimmer holds well over the traffic around it when nothing is in its way: ${(mean * 3.6).toFixed(1)} km/h over (the spec's 20, less where the road is full)  [M, this run]`);
}

/* ---------------------------------------------------------------- 3 */
if (on(3)) {
  console.log("\n3. THE END: contact, leaving the road, and going on");
  /* a constructed contact: a player who never lifts, on seeds where it meets somebody. The end tick has the player's footprint on another's, and the tick before does not. */
  let ended = 0, onTick = 0, preClear = 0;
  for (const seed of SEEDS) {
    let es = newEndless(seed), before = null, i = 0;
    const pol = swimmer({ flatOut: true });
    while (!es.end && i++ < 120 / DT) { before = es; es = enTick(es, pol(es)); }
    if (es.end?.why === "contact") {
      ended++;
      const now = posesOf(es), mine = now.poses.find((q) => q.player);
      if (now.poses.some((q) => !q.player && overlap(mine, q, 0.5))) onTick++;   // the sim pushes the car out of what it touched in the same tick, so the end tick is judged to within half a metre
      const pre = posesOf(before), m0 = pre.poses.find((q) => q.player);
      if (!pre.poses.some((q) => !q.player && overlap(m0, q))) preClear++;
    }
  }
  check(ended >= 5, `the case arose: a player who never lifts touched something on ${ended} of ${SEEDS.length} seeds  [M, this run]`);
  check(onTick === ended && preClear === ended, `the run ended on the tick of the touch: the footprints are within 0.5 m on the end tick (${onTick} of ${ended}) and did not on the tick before (${preClear} of ${ended})  [M, this run]`);
  /* leaving the paved road: a steady push on the wheel. REVISED AT SLICE 33 (9 December): the push is 1.0, not 0.25. In a car's run the finger now sets the SIDEWAYS SPEED, so a push of 0.25 is half a metre a second that the swimmer's own lane keeping (a sideways-speed law there, tools/lib/endless-drive.mjs)
     holds at a small offset, and the run went on 60 s on all ten seeds (0 of 10 left the road in the first run after the change [M, this section on 5a318f9]); a full push is more than that law can cancel [instrument]. */
  let road = 0, unpaved = 0, tried = 0;
  /* REVISED 4 December (the road begun filled, cars near from the first frame): a steady push now meets a car first on some seeds (on seeds 1-5, contact on 1, 2 and 3, the road on 4 and 5 [M, tools/scratch/offroad.mjs]),
     so all ten seeds are tried; the line still asks for three that leave the road, each on no road's drawn surface. */
  /* REVISED AT SLICE 33 AMENDMENT 2 (10 December; Jay: "Soft wall at the edge", boxes included): HOLDING THE FINGER CAN NO LONGER TAKE A CAR OFF THE ROAD in Endless, so a steady full push now leaves it on 0 of 10 seeds [M, this section on the merged tree before the revision]: it was leaving
     through the intersection boxes, where the wall did not reach, and now it does. The road's edge still ends the run when something else puts the car there (a shove from a contact does), so the car is put 2.0 m past the road's edge (the half lane of slack onPaved allows is 0.5 m; the half-lane to the
     edge is 1.8 m: (across - mine - 0.5) x 3.6 from the lane's centre, restated) with the finger off, as a shove would, and the line asks that the run ends "road" on the first ticks. */
  for (const seed of SEEDS) {
    tried++;
    let es = newEndless(seed);
    const L = es.world.course.at[es.me.k ?? 0].layout, leg = L.legs[L.paths[es.me.route].from], mine = leg.pos ?? leg.lane ?? 0, across = leg.across ?? leg.lanes ?? 1;
    es = { ...es, me: { ...es.me, off: (across - mine - 0.5) * 3.6 + 2.0 } };
    for (let i = 0; i < 20 && !es.end; i++) es = enTick(es, { steer: 0, slider: 0 });
    if (es.end?.why === "road") { road++; if (pavedAt(es.world.course, driverPose(es.me, es.world.course)) !== true) unpaved++; }
  }
  check(road >= 3, `the case arose: a car put 2.0 m past the road's edge ended the run on the road's edge on ${road} of ${tried} seeds  [M, this run]`);
  check(unpaved === road, `and at the end the car is on no road's drawn surface (${unpaved} of ${road}); ended "road"`);
  /* no contact: the run goes on */
  const runs = fullRuns();
  const reach2 = runs.filter((r) => r.t >= WAVE_S).length;
  check(reach2 >= 8, `the case arose: the swimmer is still going at wave 2 (30 s) on ${reach2} of ${runs.length} seeds  [M, this run]`);
  check(runs.reduce((s, r) => s + r.nearTicks, 0) >= 1000, `the case arose: ${runs.reduce((s, r) => s + r.nearTicks, 0)} ticks of the runs with somebody within 30 m  [M, this run]`);
  console.log(`      first overlapping tick: ${JSON.stringify(runs.find((r) => r.overlapInfo)?.overlapInfo ?? null)}`);
  /* The drawn footprints and the sim's contact box differ by a few centimetres, so a touch can show here a tick or two before the sim ends the run (seed 7, 0.45 s before its contact, a truck's tail, measured 3 December). An overlapping tick that is NOT within OVERLAP_LEAD s of the run's end is a run that went on through a touch. */
  const OVERLAP_LEAD = 1;   // s [instrument]
  const stray = runs.reduce((n, r) => n + r.overlapAt.filter((x) => !(r.es.end && r.t - x <= OVERLAP_LEAD)).length, 0), lead = runs.reduce((n, r) => n + r.overlapAt.filter((x) => r.es.end && r.t - x <= OVERLAP_LEAD).length, 0);
  check(stray === 0, `in every tick a run went on, the player's footprint overlapped nobody's, but for ${lead} ticks within ${OVERLAP_LEAD} s of a run's own contact (${stray} stray overlapping ticks)  [M, this run]`);
  check(runs.every((r) => r.es.end == null || ["contact", "edge", "road"].includes(r.es.end.why)), `and every run that ended ended for contact, an exit ramp or the road: ${runs.map((r) => r.es.end?.why ?? "still going").join(", ")}`);
}

/* ---------------------------------------------------------------- 4 */
if (on(4)) {
  console.log("\n4. THE SWIMMER'S SURVIVAL (reported; nothing asserted)");
  const runs = fullRuns();
  for (const r of runs) console.log(`      seed ${r.seed}: ${r.es.end?.why ?? `still going at ${RUN_S} s`}, waves reached ${r.es.wave}, ${kmOf(r.es.dist).toFixed(1)} km in ${r.t.toFixed(0)} s  [M, this run]`);
  check(runs.length === SEEDS.length, `${runs.length} runs reported`);
}

/* ---------------------------------------------------------------- 5 */
if (on(5)) {
  console.log("\n5. PLACEMENT: nothing is placed inside the view polygon or within the camera's sight");
  const runs = fullRuns(), placed = runs.flatMap((r) => r.placed);
  check(placed.length >= 100, `the case arose: shaping placed ${placed.length} cars across the ${runs.length} runs, each judged in the state it first existed in  [M, this run]`);
  /* the detector can fail: a car put on the player's own road 60 m ahead, with nothing between, is inside the polygon */
  const es = newEndless(1), { mePose, poses } = posesOf(es);
  const h = (mePose.heading * Math.PI) / 180, ahead = { id: "probe", x: mePose.x + Math.cos(h) * 60, y: mePose.y + Math.sin(h) * 60, heading: mePose.heading, length: 4.5, width: 1.8 };
  check(viewCone(eyeAt(mePose, es.me), [...poses.filter((q) => !q.player && Math.hypot(q.x - mePose.x, q.y - mePose.y) > 120), poses.find((q) => q.player), ahead]).shown.some((q) => q.id === "probe"), "the case arose: the same detector says a car 60 m ahead on the player's road IS in the view polygon");
  /* REVISED 4 December: the polygon reaches VIEW_RANGE (300 m) in every direction, past the screen's edge by construction [instrument, highway.js], and Endless now places cars from 200 m, beyond the game camera's
     widest (SIGHT_M). A car in the polygon farther than SIGHT_M is in clear line of sight but off the screen, and nobody sees it appear. So the line asks what the player could see: placed inside the polygon AND
     on screen (nearer than SIGHT_M). The ones in the polygon beyond the screen are reported. */
  const inside = placed.filter((p) => p.inView && p.dist <= SIGHT_M), beyond = placed.filter((p) => p.inView && p.dist > SIGHT_M).length, min = Math.min(...placed.map((p) => p.dist));
  check(inside.length === 0, `no car was placed inside the view polygon where the screen shows it (within ${SIGHT_M.toFixed(0)} m): ${inside.length} of ${placed.length}; REPORTED: ${beyond} were in the polygon beyond the screen's edge  [M, this run]`);
  check(min > SIGHT_M, `and none within the camera's sight (${SIGHT_M} m, shaping's own rule): the nearest was ${min.toFixed(0)} m from the player  [M, this run]`);
}

/* ---------------------------------------------------------------- 6 */
if (on(6)) {
  console.log("\n6. THE BEST: through storage, across a reload of the adapter, replaced only by a longer one");
  const S1 = await import("../src/storage.js?first"), S2 = await import("../src/storage.js?second");
  check(S1.isPersistent === true && S1.Storage !== S2.Storage, `the case arose: the adapter is a persistent one (${S1.Storage.name}) and the second import is a different instance (a reload)`);
  check(Number.isFinite(await S1.readJSON(BEST_KEY, NaN)) === false, "nothing is stored before the first run (the key reads as absent)");
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  /* REVISED slice 31: the screen writes each car's best SCORE through scoreKeyOf(car), the default car's being BEST_KEY's own key (section 10 holds the three). */
  check(/betterBest\(best,/.test(src) && /writeJSON\(scoreKeyOf\(car\)/.test(src) && !/localStorage/.test(src), "the screen keeps the best through writeJSON(scoreKeyOf(car)) with betterBest, and never touches localStorage itself");
  let best = 0;
  const finish = async (m) => { const nb = betterBest(best, m); if (nb !== best) { best = nb; await S1.writeJSON(BEST_KEY, nb); } };
  await finish(5200);
  check((await S2.readJSON(BEST_KEY, 0)) === 5200, "a distance written through one instance is read back through a reloaded one: 5200 m");
  await finish(3100);
  check((await S2.readJSON(BEST_KEY, 0)) === 5200 && betterBest(5200, 5200) === 5200, "a shorter distance, and an equal one, leave it");
  await finish(7400);
  check((await S2.readJSON(BEST_KEY, 0)) === 7400 && kmOf(7400) === 7.4 && kmOf(7449) === 7.4 && kmOf(7451) === 7.5, "a longer one replaces it, and the score reads in km to one decimal (7.4, 7.4, 7.5)");
}

/* ---------------------------------------------------------------- 7 */
if (on(7)) {
  console.log("\n7. THE TITLE: Endless is reachable and mounts");
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  /* REVISED slice 25: the title's Endless button opens the car choice, and a car's button starts the run through newEndless with the car. */
  check(/setPhase\("carchoice"\)/.test(src) && /newEndless\(endSeed, \{ car \}\)/.test(src) && /onPick=\{playEndless\}/.test(src), "the title's Endless button opens the car choice, and the choice starts a run through newEndless with the car");
  const { build } = await import("vite");
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "endless-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/Game.jsx"), output: { format: "es", entryFileNames: "screen.mjs" } } }, esbuild: { jsx: "automatic" } });
  const mod = await import(pathToFileURL(path.join(tmp, "screen.mjs")).href);
  const html = renderToStaticMarkup(createElement(mod.default));
  check(/Endless/.test(html) && /not graded as driving/.test(html), "the title renders an Endless button and says, in one line, that it is not graded as driving");
  const btn = /<button[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)?\s*Endless/.exec(html)?.[0] ?? "";
  check(/min-height:48px/.test(btn), `the Endless button is at least 44 px tall (${/min-height:(\d+)px/.exec(btn)?.[1] ?? "?"} px)`);
  /* SLICE 26: the car choice mounts: five tier rows of three cards, each 44 px or more, each the car's name, top speed and 0-100, three bars and its own best */
  const choice = renderToStaticMarkup(createElement(mod.CarChoice, { bests: { gt: 9100 }, last: "fastback", onPick() {}, onBack() {} }));
  const buttons = [...choice.matchAll(/<button[^>]*style="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)].map((x) => ({ h: Number(/min-height:(\d+)px/.exec(x[1])?.[1] ?? 0), text: x[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(), html: x[2] }));
  const carBtns = buttons.filter((b) => CAR_IDS.some((id) => b.text.startsWith(CARS[id].name + " ")));
  const rows = (choice.match(/grid-template-columns:repeat\(3/g) ?? []).length;
  check(carBtns.length === 15 && buttons.length === 16 && rows === 5, `the case arose: the car choice renders ${carBtns.length} car cards in ${rows} rows of three, and one more button (${buttons.length} in all)`);
  check(carBtns.every((b) => b.h >= 44), `each car card is at least 44 px tall (${[...new Set(carBtns.map((b) => b.h))].join(", ")} px)`);
  check(CAR_IDS.every((id) => carBtns.some((b) => b.text.startsWith(CARS[id].name + " ") && b.text.includes(`${Math.round(CARS[id].top * 3.6)} km/h`) && b.text.includes(`0-100 in ${CARS[id].t100.toFixed(1)} s`))), "each card shows the car's name, its top speed in km/h and its 0-100 time");
  check(carBtns.every((b) => /SPD/.test(b.text) && /BRK/.test(b.text) && /HND/.test(b.text) && (b.html.match(/width:\d+%/g) ?? []).length === 3), "and three bars each, speed, braking and handling");
  check(carBtns.some((b) => b.text.includes("best 9,100")) && carBtns.filter((b) => b.text.includes("best")).length === 1, "and a car's own best score, only where it has one (REVISED slice 31: a score, not km)");
  /* the choice fits a 360 px phone: a 16 px gutter each side leaves 328 px, three cards and two 6 px gaps is 105 px a card; the longest name at 13 px bold wraps inside it, and no card sets a width past its column */
  check(!/(?:^|;)width:\d{3,}px/.test(carBtns.map((b) => b.html).join("")) && /minmax\(0, 1fr\)/.test(choice), "the cards are three equal columns that may shrink (minmax(0, 1fr)): they fit 360 px");
}

/* ---------------------------------------------------------------- 8 (slices 25 and 26: the cars) */
/* THE MEASUREMENTS, made once: each of the fifteen cars through the sim's own stepPlayerOn on a flat straight with no traffic [instrument: the bench is the sim's step, nothing else]. */
const ROWS = {   // restated from SCOPE-endless-vehicles.md (Jay, 6 December), not read from cars.js: [tier, lead, top km/h, 0-100 s, brake m/s^2, grip m/s^2]   [invented, for Jay]
  hatch: [0, "speed", 170, 11.5, 6.25, 4.75], wagon: [0, "braking", 140, 15.0, 7.0, 4.75], citycar: [0, "handling", 140, 15.0, 6.25, 5.5],
  fastback: [1, "speed", 210, 7.8, 7.25, 5.75], estate: [1, "braking", 180, 9.6, 8.0, 5.75], sportsedan: [1, "handling", 180, 9.6, 7.25, 6.5],
  wingedhatch: [2, "speed", 255, 5.5, 8.25, 6.75], bigbrake: [2, "braking", 220, 7.0, 9.0, 6.75], widebody: [2, "handling", 220, 7.0, 8.25, 7.5],
  gt: [3, "speed", 310, 3.7, 9.25, 7.75], midengine: [3, "braking", 265, 4.9, 10.0, 7.75], roadster: [3, "handling", 265, 4.9, 9.25, 8.5],
  longtail: [4, "speed", 370, 2.4, 10.25, 8.75], airbrake: [4, "braking", 325, 3.0, 11.0, 8.75], aero: [4, "handling", 325, 3.0, 10.25, 9.5],
};
const ROW_IDS = Object.keys(ROWS);
const FLAT = { length: 1e7, headingAt: () => 0, edges: { left: -50, right: 50 }, lane: 3.6 };
const V100 = 100 / 3.6;
let MEAS = null;
/* THE LANE CHANGE, bang-bang [instrument: the input is full steer one way for n1 steps and full the other until the heading is back to straight (within 1 degree), the speed pinned at 100 km/h after each step, stepped at dt 0.005 s through stepPlayerOn (the sim steps at
   0.05 s, which cannot tell two cars 0.05 s apart)]: the shortest total time that has moved the car 3.6 m across, found by bisection on n1 (the lateral shift only rises with it). It is the floor a perfect driver could not beat, not what a thumb does. */
function laneChange(car, sign = 1) {
  const DT2 = 0.005;
  const run = (n1) => {
    let me = { ...newPlayer(0, 0, 0), v: V100 }, n = 0;
    const step = (steer) => { me = stepPlayerOn(me, { steer: steer * sign, slider: 0, assist: 0, ...inputsOf(car, V100) }, FLAT, DT2); me = { ...me, v: V100 }; n++; };
    for (let i = 0; i < n1; i++) step(1);
    while (sign * me.psi > 0 && n < 4000) step(-1);
    return { y: Math.abs(me.off), psi: Math.abs(me.psi), t: n * DT2 };
  };
  let lo = 1, hi = 1000;
  if (run(hi).y < 3.6) return NaN;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (run(mid).y >= 3.6) hi = mid; else lo = mid + 1; }
  const r = run(lo);
  return r.psi < (1 * Math.PI) / 180 ? r.t : NaN;
}
function measureCars() {
  if (MEAS) return MEAS;
  MEAS = {};
  for (const id of ROW_IDS) {
    const car = CARS[id];
    let me = newPlayer(0, 0, 0), t100 = null;
    for (let i = 0; i < 120 / DT; i++) { me = stepPlayerOn(me, { steer: 0, slider: 1, assist: 0, ...inputsOf(car, me.v) }, FLAT, DT); if (t100 == null && me.v >= V100) t100 = (i + 1) * DT; }
    const top = me.v * 3.6;
    /* the stop: from 100 km/h at full brake, no steer, until at rest */
    me = { ...newPlayer(0, 0, 0), v: V100 }; let n = 0;
    /* REVISED slice 29 (named, not loosened): lines 1c and 2b are about each car's STATED braking, `car.brake` against the closed form and the next tier's base, so this stop is measured with the car's own constant brake, exactly what \`inputsOf\` sent before slice 29.
       The game's speed-dependent brake (cars.js brakeAt, above V_REF) makes the 100 km/h stop 2.5 times shorter on purpose [M, this run: hatch 23.0 m against 58.0 m]; that is held by section 17, not here. */
    while (me.v > 0.01 && n++ < 4000) me = stepPlayerOn(me, { steer: 0, slider: -1, assist: 0, ...inputsOf(car, me.v), brake: car.brake }, FLAT, DT);
    const stop = me.s;
    /* the grip: full steer held at 100 km/h (the speed pinned), the yaw rate over one second times the speed */
    me = { ...newPlayer(0, 0, 0), v: V100 }; const psi0 = me.psi;
    for (let i = 0; i < 20; i++) { me = stepPlayerOn(me, { steer: 1, slider: 0, assist: 0, ...inputsOf(car, V100) }, FLAT, DT); me = { ...me, v: V100 }; }
    const grip = ((me.psi - psi0) / (20 * DT)) * V100;
    MEAS[id] = { t100, top, stop, grip, lane: laneChange(car, 1), laneL: laneChange(car, -1) };
  }
  return MEAS;
}
if (on(8) || on(12)) {
  const m = measureCars();
  if (on(8)) {
    console.log("\n8. THE CARS (slice 26: fifteen): each driven flat out from rest, braked from 100 km/h and steered at full lock at 100 km/h on a flat straight with no traffic, through the sim's own stepPlayerOn");
    /* the stop's expectation, stated here: v^2/2a is the table's own [D: assuming no reaction time and NO ROAD DRAG]; the sim's road takes ROLL 0.25 m/s^2 and the car's drag x v^2 off the speed at the same time (the brakes are "on top of what the road already takes",
       player.js), which shortens every stop. The closed form that states both is s = ln(1 + c v^2 / (a + R0)) / (2c) with R0 = 0.25 restated here [D: from the brake a, the car's own drag c and the sim's rolling resistance R0 as the spec of the car states them] */
    const R0 = 0.25, stopD = (c, a) => Math.log(1 + (c * V100 * V100) / (a + R0)) / (2 * c);
    for (const id of ROW_IDS) {
      const [, , top, t100, brake, grip] = ROWS[id], x = m[id];
      console.log(`      ${id}: 0-100 ${x.t100.toFixed(2)} s (row ${t100}), top ${x.top.toFixed(1)} km/h (row ${top}), stop ${x.stop.toFixed(1)} m (v^2/2a ${(V100 * V100 / (2 * brake)).toFixed(1)} m = ${(100 * x.stop / (V100 * V100 / (2 * brake))).toFixed(1)}%; with the road's own drag ${stopD(CARS[id].drag, brake).toFixed(1)} m), grip ${x.grip.toFixed(2)} m/s^2 (row ${grip}), lane change ${x.lane.toFixed(2)} s right, ${x.laneL.toFixed(2)} s left  [M, this run]`);
    }
    check(ROW_IDS.every((id) => m[id].t100 != null && m[id].top > 100 && Number.isFinite(m[id].lane) && m[id].stop > 10 && m[id].grip > 1), "the case arose: every car, driven flat out for 120 s, reached 100 km/h and kept going, stopped from 100 km/h, held a yaw rate at full steer, and completed a bang-bang lane change");
    check(ROW_IDS.length === 15 && CAR_IDS.length === 15 && ROW_IDS.every((id) => CAR_IDS.includes(id)), "the case arose: the game has exactly the table's fifteen cars (CAR_IDS)");
    check(ROW_IDS.every((id) => Math.abs(m[id].t100 - ROWS[id][3]) <= 0.1 * ROWS[id][3]), `LINE 1a: 0-100 within 10% of its row: ${ROW_IDS.map((id) => `${id} ${m[id].t100.toFixed(2)} of ${ROWS[id][3]} (${(100 * (m[id].t100 / ROWS[id][3] - 1)).toFixed(1)}%)`).join("; ")}  [M, this run]`);
    check(ROW_IDS.every((id) => Math.abs(m[id].top - ROWS[id][2]) <= 0.03 * ROWS[id][2]), `LINE 1b: top within 3% of its row: ${ROW_IDS.map((id) => `${id} ${m[id].top.toFixed(1)} of ${ROWS[id][2]}`).join(", ")}  [M, this run]`);
    check(ROW_IDS.every((id) => Math.abs(m[id].stop - stopD(CARS[id].drag, ROWS[id][4])) <= 0.05 * stopD(CARS[id].drag, ROWS[id][4])), `LINE 1c (REVISED, see below): the stop from 100 within 5% of the closed form with the road's own drag: ${ROW_IDS.map((id) => `${id} ${m[id].stop.toFixed(1)} of ${stopD(CARS[id].drag, ROWS[id][4]).toFixed(1)}`).join(", ")}  [M, this run; D: the closed form]`);
    console.log(`      REVISED LINE 1c: the spec asked for within 5% of v^2/2a, which assumes no road drag. The sim's road takes ROLL and drag off the speed as the brakes act, so every measured stop is SHORTER than v^2/2a: ${ROW_IDS.map((id) => `${id} ${(100 * m[id].stop / (V100 * V100 / (2 * ROWS[id][4]))).toFixed(1)}%`).join(", ")} [M, this run]; against v^2/2a, ${ROW_IDS.filter((id) => Math.abs(m[id].stop / (V100 * V100 / (2 * ROWS[id][4])) - 1) > 0.05).length} of 15 are over 5% off. The line states the same expectation with the road's drag in it and holds the same 5%. Not loosened: restated.`);
    check(ROW_IDS.every((id) => Math.abs(m[id].grip - ROWS[id][5]) <= 0.05 * ROWS[id][5]), `LINE 1d: the steady cornering limit (the yaw rate at full steer times the speed, at 100 km/h) within 5% of its row: ${ROW_IDS.map((id) => `${id} ${m[id].grip.toFixed(2)} of ${ROWS[id][5]}`).join(", ")}  [M, this run]`);
    /* LINE 2, THE ORDER: the bases and the categories are stated here from the spec, not read from cars.js. A category's number: speed = top speed, braking = the stop (shorter is better), handling = the grip. */
    const BASE = [{ top: 140, brake: 6.5, grip: 5.0 }, { top: 180, brake: 7.5, grip: 6.0 }, { top: 220, brake: 8.5, grip: 7.0 }, { top: 265, brake: 9.5, grip: 8.0 }, { top: 325, brake: 10.5, grip: 9.0 }];   // [invented, for Jay]: each tier's base (its non-lead car's top; the brake and grip steps of 1.0 from today's 7.5 and 6.0)
    const catOf = { speed: (id) => m[id].top, braking: (id) => -m[id].stop, handling: (id) => m[id].grip };
    const tierOf = (id) => ROWS[id][0], leadOf = (id) => ROWS[id][1];
    check(ROW_IDS.every((id) => ROW_IDS.filter((q) => tierOf(q) === tierOf(id)).length === 3) && ["speed", "braking", "handling"].every((l) => ROW_IDS.filter((id) => leadOf(id) === l).length === 5), "the case arose: every tier has three cars and every lead is five cars, so each lead car has two tier-mates to beat");
    const bad = [];
    for (const id of ROW_IDS) for (const q of ROW_IDS) if (q !== id && tierOf(q) === tierOf(id) && !(catOf[leadOf(id)](id) > catOf[leadOf(id)](q))) bad.push(`${id}/${q}`);
    check(bad.length === 0, `LINE 2a: every lead car beats its tier's other two in its lead category (speed by top, braking by the shorter stop, handling by grip), measured; failing: ${bad.join(", ") || "none"}  [M, this run]`);
    const over = [];
    for (const id of ROW_IDS) { const t = tierOf(id), l = leadOf(id); if (t >= 4) continue; const nb = BASE[t + 1]; if (l === "speed" && !(m[id].top < nb.top)) over.push(id); if (l === "braking" && !(m[id].stop > (V100 * V100) / (2 * nb.brake) * 0.92)) over.push(id); if (l === "handling" && !(m[id].grip < nb.grip)) over.push(id); }
    check(over.length === 0, `LINE 2b: no car reaches the next tier's base in its lead (a speed car's top under the next tier's base top, a braking car's measured stop not under the next base's stop (the next base 's v^2/2a less the road's 8%), a handling car's grip under the next base's): reaching it: ${over.join(", ") || "none"}  [M, this run; the bases stated here]`);
    const rises = [];
    for (let t = 1; t < 5; t++) for (const k of ["top", "brake", "grip"]) if (!(BASE[t][k] > BASE[t - 1][k])) rises.push(`${t}:${k}`);
    const nonLead = (t, l) => ROW_IDS.filter((id) => tierOf(id) === t && leadOf(id) !== l);
    const measuredRises = [];
    for (let t = 1; t < 5; t++) for (const [l, key] of [["speed", "top"], ["braking", "stop"], ["handling", "grip"]]) { const base = (tt) => { const o = nonLead(tt, l)[0]; return key === "stop" ? -m[o].stop : m[o][key]; }; if (!(base(t) > base(t - 1))) measuredRises.push(`${t}:${key}`); }
    check(rises.length === 0 && measuredRises.length === 0, `LINE 2c: each tier's base rises in all three categories, stated (${rises.join(", ") || "none failing"}) and measured on each tier's non-lead cars (${measuredRises.join(", ") || "none failing"})  [M, this run]`);
  }
}

/* ---------------------------------------------------------------- 9 (slice 25: today's car is untouched) */
if (on(9)) {
  console.log("\n9. TODAY'S CAR IS UNTOUCHED: the rounds' and the highway drive's player steps pass no vmax, grip or brake, and no steering curve (slice 26)");
  const dir = new URL("../src/game/", import.meta.url);
  const files = ["round.js", "rounds.js", "highway.js", "autopilot.js", "merge.js", "HighwayRun.js", "boost.js"];
  const hits = files.filter((f) => /vmax|\bgrip\s*:|\bbrake\s*:|inputsOf|shapeSteer/i.test(readFileSync(new URL(f, dir), "utf8")));
  check(files.every((f) => readFileSync(new URL(f, dir), "utf8").length > 500), `the case arose: ${files.length} files were read, each over 500 characters`);
  check(hits.length === 0, `none of ${files.join(", ")} mentions vmax, grip:, brake:, inputsOf or shapeSteer (found in: ${hits.join(", ") || "none"})`);
  const ends = readFileSync(new URL("endless.js", dir), "utf8");
  check(/es\.car \? inputsOf\(CARS\[es\.car\]/.test(ends) && /es\.car \? shapeSteer\(/.test(ends), "Endless passes a car's inputs, and shapes the steering, only where the run has a car (es.car)");
  const { runHighway, oracle } = await import("./lib/highway-drive.mjs");
  const { highwayType } = await import("../src/game/highway.js");
  const hw = runHighway({ ...highwayType("easy"), seed: 1 }, oracle(), { maxS: 60 });
  const vmaxHw = Math.max(...hw.trace.map((t) => t.v));
  check(vmaxHw >= 20, `the case arose: the highway drive's player reached ${vmaxHw.toFixed(1)} m/s in 60 s  [M, this run]`);
  check(vmaxHw <= V_MAX + 1e-9, `and never passed V_MAX (${V_MAX} m/s): ${vmaxHw.toFixed(2)}  [M, this run]`);
  const old = runEndless({ ...newEndless(1), car: null }, swimmer(), { maxS: 60 });
  let top = 0; { let e = { ...newEndless(1), car: null }; const pol = swimmer(); for (let i = 0; i < 60 / DT && !e.end; i++) { e = enTick(e, pol(e)); top = Math.max(top, e.me.v); } }
  check(top >= 20 && old.dist > 500, `the case arose: an Endless run with no car reached ${top.toFixed(1)} m/s and ${(old.dist / 1000).toFixed(2)} km  [M, this run]`);
  check(top <= V_MAX + 1e-9, `and today's car in Endless never passed V_MAX: ${top.toFixed(2)} m/s  [M, this run]`);
  /* A RUN: today's player steps behave as GRIP and BRAKE_MAX say, and nothing else. At 25 m/s, full steer for 5 ticks (longer leaves the lane, and the road edge changes the car) yields a lateral acceleration of GRIP (6.0); full brake for 20 ticks yields the brake plus what the road takes. Over the highway tick and Endless's tick with no car. */
  const yawAt = (tick, st, steer) => { let s2 = { ...st, me: { ...st.me, v: 25, psi: 0, steer: 0 } }; for (let i = 0; i < 5; i++) { s2 = tick(s2, { steer, slider: 0 }); s2 = { ...s2, me: { ...s2.me, v: 25 } }; } return (s2.me.psi / (5 * DT)) * 25; };
  /* half the difference of full right and full left cancels the loop's own road curvature in psi */
  const lat = (tick, st) => (yawAt(tick, st, 1) - yawAt(tick, st, -1)) / 2;
  const dec = (tick, st) => { let s2 = { ...st, me: { ...st.me, v: 25 } }; const v0 = 25; for (let i = 0; i < 10; i++) s2 = tick(s2, { steer: 0, slider: -1 }); return (v0 - s2.me.v) / (10 * DT); };
  /* the expected braking, integrated independently here: the brake plus the road's roll 0.25 and drag 0.0025 v^2 [instrument: constants restated, not read from player.js] */
  const expDec = (() => { let v = 25; for (let i = 0; i < 10; i++) v -= (7.5 + 0.25 + 0.0025 * v * v) * DT; return (25 - v) / (10 * DT); })();
  const hw0 = newHighway({ ...highwayType("easy"), seed: 1 }), en0 = { ...newEndless(1), car: null };
  const rows = [["the highway drive", hwTick, hw0], ["Endless with no car", enTick, en0]];
  const lats = rows.map(([, tk, st]) => lat(tk, st)), decs = rows.map(([, tk, st]) => dec(tk, st));
  check(lats.every((l) => Number.isFinite(l) && l > 3) && decs.every((d) => d > BRAKE_MAX), `the case arose: full steer at 25 m/s turned at ${lats.map((l) => l.toFixed(2)).join(" and ")} m/s^2 and full brake slowed at ${decs.map((d) => d.toFixed(2)).join(" and ")} m/s^2 in the highway tick and Endless's with no car  [M, this run]`);
  check(lats.every((l) => Math.abs(l - GRIP) <= 0.02 * GRIP) && decs.every((d) => Math.abs(d - expDec) <= 0.03 * expDec), `and they are today's: the lateral limit is GRIP (${GRIP}) within 2% (${lats.map((l) => l.toFixed(2)).join(", ")}) and the braking is BRAKE_MAX (${BRAKE_MAX}) plus the road's roll and drag, within 3% of an independent integration (${expDec.toFixed(2)}; ${decs.map((d) => d.toFixed(2)).join(", ")} m/s^2)  [M, this run]`);
  const hw1 = hwTick(hw0, { steer: 0.25, slider: 0.5 }), en1 = enTick(en0, { steer: 0.25, slider: 0.5 });
  check(hw1.me.steer === 0.25 && en1.me.steer === 0.25, `the steering sent is unshaped in the highway drive and in Endless with no car (0.25 sent, ${hw1.me.steer} and ${en1.me.steer} recorded)  [M, this run]`);
}


/* ---------------------------------------------------------------- 10 (slices 25 and 26: the choice, each car's best, the fresh start) */
if (on(10)) {
  console.log("\n10. THE CHOICE: each of the fifteen cars' best under its own key, across a reload, replaced only by a longer one of the same car; the old keys deleted when the choice opens; the last choice remembered");
  const C1 = await import("../src/storage.js?car-first"), C2 = await import("../src/storage.js?car-second");
  check(C1.isPersistent === true && C1.Storage !== C2.Storage, "the case arose: the adapter is a persistent one and the second import is a different instance (a reload)");
  /* REVISED slice 31: the best is a SCORE, under yourturn.endless.score.<car>; the fifteen km keys of slice 26 are old keys now, deleted with the six before them. */
  const keys = CAR_IDS.map(scoreKeyOf), KM15 = CAR_IDS.map((id) => `yourturn.endless.best.${id}`);
  const OLD = ["yourturn.endless.best", "yourturn.endless.best.economy", "yourturn.endless.best.sedan", "yourturn.endless.best.tuner", "yourturn.endless.best.sports", "yourturn.endless.best.hyper"];   // restated: slice 22's single best and slice 25's five
  check(new Set(keys).size === 15 && keys.every((k) => k.startsWith("yourturn.endless.score.") && !OLD.includes(k)) && BEST_KEY === scoreKeyOf(DEFAULT_CAR) && DEFAULT_CAR === "fastback", `fifteen keys, each its own, none an old key, and the default car (the Sedan Fastback) holds BEST_KEY: ${keys.slice(0, 4).join(", ")} ...`);
  /* THE FRESH START: write the six old keys and two new bests, open the choice's deletion, read back through a reloaded adapter */
  for (const k of [...keys, LAST_CAR_KEY, ...OLD]) await C1.writeJSON(k, null);
  for (const k of OLD) await C1.writeJSON(k, 12345);
  await C1.writeJSON(scoreKeyOf("gt"), 4000);
  check((await Promise.all(OLD.map((k) => C2.readJSON(k, 0)))).every((v) => v === 12345) && (await C2.readJSON(scoreKeyOf("gt"), 0)) === 4000, "the case arose: the six old keys and a new best are stored, and read back through a reloaded adapter");
  await dropOldBests(C1.Storage);
  check((await Promise.all(OLD.map((k) => C2.readJSON(k, 0)))).every((v) => v === 0) && (await C2.readJSON(scoreKeyOf("gt"), 0)) === 4000 && OLD_BEST_KEYS.length === 21 && [...OLD, ...KM15].every((k) => OLD_BEST_KEYS.includes(k)), "the old keys are gone after the choice opens (dropOldBests), the six and the fifteen km keys among the 21, and a car's new best is left");
  const bests = {}, finish = async (id, m) => { const prev = await C1.readJSON(scoreKeyOf(id), 0), nb = betterBest(Number.isFinite(prev) ? prev : 0, m); if (nb !== prev) await C1.writeJSON(scoreKeyOf(id), nb); };
  await C1.writeJSON(scoreKeyOf("gt"), null);
  await finish("hatch", 5200); await finish("fastback", 7400); await finish("gt", 9100);
  for (const id of CAR_IDS) bests[id] = await C2.readJSON(scoreKeyOf(id), 0);
  check(bests.hatch === 5200 && bests.fastback === 7400 && bests.gt === 9100 && CAR_IDS.filter((id) => bests[id] > 0).length === 3, `the case arose: three distances written through one instance read back, each its own, through a reloaded one: ${JSON.stringify(Object.fromEntries(Object.entries(bests).filter(([, v]) => v > 0)))}`);
  await finish("gt", 3000); await finish("hatch", 5200);
  check((await C2.readJSON(scoreKeyOf("gt"), 0)) === 9100 && (await C2.readJSON(scoreKeyOf("hatch"), 0)) === 5200, "a shorter distance and an equal one leave that car's best");
  await finish("hatch", 6000);
  check((await C2.readJSON(scoreKeyOf("hatch"), 0)) === 6000 && (await C2.readJSON(scoreKeyOf("fastback"), 0)) === 7400 && (await C2.readJSON(scoreKeyOf("gt"), 0)) === 9100, "a longer one replaces that car's best and no other's (the Hatch's 6000 left the Fastback's 7400 and the GT's 9100)");
  await C1.writeJSON(LAST_CAR_KEY, "gt");
  check((await C2.readJSON(LAST_CAR_KEY, DEFAULT_CAR)) === "gt" && DEFAULT_CAR === "fastback", "the last car chosen is remembered across a reload, and the default is the Sedan Fastback");
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/writeJSON\(scoreKeyOf\(car\)/.test(src) && /betterBest\(best,/.test(src) && /writeJSON\(LAST_CAR_KEY/.test(src) && !/localStorage/.test(src), "the screen keeps each car's best through writeJSON(scoreKeyOf(car)) with betterBest, the last car through LAST_CAR_KEY, and never touches localStorage itself");
  check(/phase === "carchoice"\) dropOldBests\(Storage\)/.test(src), "the screen deletes the old keys the first time the choice opens (an effect on the carchoice phase calling dropOldBests with src/storage.js's Storage)");
  check(/Change car/.test(src) && /onClick=\{\(\) => playEndless\(car\)\}/.test(src) && /CARS\[car\]\.name/.test(src) && /pointsText\(best\)/.test(src), "the end card shows the car, the distance, that car's best, Again (the same car) and Change car");
}

/* ---------------------------------------------------------------- 11 (slices 25 and 26: speed and the screen) */
if (on(11)) {
  console.log("\n11. SPEED AND THE SCREEN: the road ahead, the window, the meets, and placement at the Longtail's top, 370 km/h = 103 m/s");
  const SCREENS = [[360, 780], [393, 851], [412, 915], [430, 932], [768, 1024], [820, 1180], [1024, 1366]];   // the screens verify-shaping lists, either way up
  const ahead = (w, h, k) => { const cam = { x: 0, y: 0, k, rot: 0 }, cv = { w, h }, me = groundAt(cam, cv, w / 2, h * CENTRE_Y + 0.707 * k * LEAD_MAX), top = groundAt(cam, cv, w / 2, 0); return Math.hypot(top.x - me.x, top.y - me.y); };
  const VIEW = 2.5;   // s [invented, for Jay: the spec's], restated
  let worstOld = Infinity, worstNew = Infinity, screens = 0;
  const topSports = CARS.longtail.top;   // judged at the fastest car's top (REVISED slice 26: the Longtail, 370 km/h)
  for (const [a, b] of SCREENS) for (const [w, h] of [[a, b], [b, a]]) {
    screens++;
    const k0 = zoomFor(w, h, LEAD_MAX);
    worstOld = Math.min(worstOld, ahead(w, h, k0) / topSports);
    for (const id of CAR_IDS) worstNew = Math.min(worstNew, ahead(w, h, endlessZoom(w, h, LEAD_MAX, k0, CARS[id].top)) / CARS[id].top);   // all fifteen cars, each at its own top
  }
  console.log(`      the road ahead at each car's top, worst screen: old zoom ${(worstOld * topSports).toFixed(0)} m = ${worstOld.toFixed(2)} s at the Longtail's top (GT ${(worstOld * topSports / CARS.gt.top).toFixed(2)} s, Fastback ${(worstOld * topSports / CARS.fastback.top).toFixed(2)} s, Hatch ${(worstOld * topSports / CARS.hatch.top).toFixed(2)} s); with the speed zoom ${worstNew.toFixed(2)} s  [M, this run]`);
  check(screens === 14 && worstOld < VIEW, `the case arose: over ${screens} screens the old zoom shows ${worstOld.toFixed(2)} s ahead at the Longtail's top, under the ${VIEW} s bar, so the camera had to widen`);
  check(worstNew >= VIEW - 1e-3, `with the game's zoom every car at its top sees at least ${VIEW} s of road ahead on every screen: worst ${worstNew.toFixed(3)} s  [M, this run]`);
  check(endlessZoom(393, 851, LEAD_MAX, zoomFor(393, 851, LEAD_MAX), 20) === zoomFor(393, 851, LEAD_MAX), "and it never zooms out where the old view already shows 2.5 s (at 72 km/h the zoom is the chase zoom exactly)");
  /* SIGHT_GAME against the camera's widest, at the game's own zoom rule (not LEAD_MAX alone) */
  let widest = 0;
  for (const [a, b] of SCREENS) for (const [w, h] of [[a, b], [b, a]]) for (const id of CAR_IDS) {
    const k = endlessZoom(w, h, LEAD_MAX, zoomFor(w, h, LEAD_MAX), CARS[id].top), cam = { x: 0, y: 0, k, rot: 0 }, cv = { w, h }, me = groundAt(cam, cv, w / 2, h * CENTRE_Y + 0.707 * k * LEAD_MAX);
    for (const [px, py] of [[0, 0], [w, 0], [0, h], [w, h]]) { const g = groundAt(cam, cv, px, py); widest = Math.max(widest, Math.hypot(g.x - me.x, g.y - me.y)); }
  }
  check(Math.abs(widest - SIGHT_HYPER) < 1e-6 && SIGHT_GAME >= widest && SIGHT_GAME < widest + 5, `SIGHT_GAME (${SIGHT_GAME} m) exceeds the camera's widest at the game's zoom rule, ${widest.toFixed(1)} m, by under 5 m  [D: endlessZoom at each car's top over the screens above]`);
  /* the road at each car's top: pinned at 90% of the top, the swimmer steering, no contact judged */
  const SECS = 60, rows = {}, RUN_IDS = ROW_IDS.filter((id) => ROWS[id][1] === "speed");   // REVISED slice 26: the speed-held runs are the five speed cars, one a tier, as slice 25's five were; the camera and the zoom above are all fifteen
  for (const id of RUN_IDS) {
    const r = { met: 0, T: 0, held: 0, n: 0, placed: [], ahead: 0 };
    for (const seed of [1, 2, 3, 4]) {
      const seen = new Set(), es0 = newEndless(seed, { car: id }), known = new Set(es0.world.actors.map((a) => a.id)); let i = 0;
      runPinned(es0, CARS[id], { frac: 0.9, secs: SECS, hook: (e) => {
        i++; const w = e.world, mp = poseOf(w, e.me), others = w.actors.filter((a) => !a.player && !a.parked && !a.shadow && !a.offLane);
        for (const a of others) { const p = poseOf(w, a); if (Math.hypot(p.x - mp.x, p.y - mp.y) < 30) seen.add(a.id); }
        if (id === "longtail") {
          const fresh = w.actors.filter((a) => !known.has(a.id)); for (const a of fresh) known.add(a.id);
          const placed = fresh.filter((a) => a.placed != null);
          if (placed.length) { const { mePose, poses } = posesOf(e), cone = viewCone(eyeAt(mePose, e.me), poses), shown = new Set(cone.shown.map((q) => q.id)); for (const a of placed) { const q = poses.find((x) => x.id === a.id); if (q) r.placed.push({ inView: shown.has(a.id), dist: Math.hypot(q.x - mePose.x, q.y - mePose.y) }); } }
        }
        if (i % 20 === 0) { r.held += others.length / w.target; r.n++; r.ahead += others.filter((a) => (a.k ?? 0) === (e.me.k ?? 0) && a.s - e.me.s > 0 && a.s - e.me.s < 500).length; }
      } });
      r.met += seen.size; r.T += SECS;
    }
    rows[id] = r;
    console.log(`      ${id} held at ${(0.9 * CARS[id].top * 3.6).toFixed(0)} km/h (90% of its top), wave 1, ${(r.T / 60).toFixed(0)} min over 4 seeds: ${(r.met / (r.T / 60)).toFixed(1)} cars met a minute (within 30 m); the shaped count held ${(100 * r.held / r.n).toFixed(0)}% of the target; ${(r.ahead / r.n).toFixed(1)} cars within 500 m ahead on its road  [M, this run]`);
  }
  check(RUN_IDS.every((id) => rows[id].n >= 200), `the case arose: at least 200 one-second samples of the shaped count at each speed car's speed (fewest ${Math.min(...RUN_IDS.map((id) => rows[id].n))})`);
  check(RUN_IDS.every((id) => rows[id].held / rows[id].n >= 0.9), `shaping holds the wave's target in its 500 m window at every speed car's speed, the Longtail's included: ${RUN_IDS.map((id) => `${id} ${(100 * rows[id].held / rows[id].n).toFixed(0)}%`).join(", ")} (the bar 90% [invented])  [M, this run]`);
  /* SLICE 27, LINE 6: THE MEETS A MINUTE, on a honest instrument. Slice 26 printed 16.3 (Fastback) and 10.8 (Longtail) here and read the fall as the placement band being crossed too fast. The cause was the instrument: runPinned pinned the car's SPEED after each step but did
     not pass the car's own vmax, so stepDriver clamped the car's movement at V_MAX, 33 m/s, whatever it was pinned to (ground speed over 20 s: 32.9 m/s for both [M, tools/scratch/s27-probe3.mjs, 8 December]): the "Longtail at 333 km/h" met cars at 33 m/s. runPinned passes
     inputsOf(car) now. Held at 90% of its top the car meets cars at its own speed, so a faster car meets more. REVISED, and the line it revises: the "REPORTED, NOT ASSERTED" statement that the traffic a car meets is limited by the count and not by how fast the car goes, which was a
     reading of the broken instrument and is retired. */
  const metRate = (id) => rows[id].met / (rows[id].T / 60);
  console.log(`      cars met a minute at 90% of each car's top, wave 1, 4 seeds, 4 minutes each: ${RUN_IDS.map((id) => `${id} ${metRate(id).toFixed(1)}`).join(', ')}  [M, this run]`);
  check(RUN_IDS.every((id) => metRate(id) >= 1), `the case arose: every speed car met cars (fewest ${Math.min(...RUN_IDS.map(metRate)).toFixed(1)} a minute)  [M, this run]`);
  check(["wingedhatch", "gt", "longtail"].every((id) => metRate(id) >= metRate("fastback")), `at wave 1, at 90% of each speed car's top, every car faster than the Fastback (the slower Hatch is outside the goal) meets at least as many cars a minute as the Fastback does at its own 90% (the goal [invented, for Jay]): ${RUN_IDS.map((id) => `${id} ${metRate(id).toFixed(1)}`).join(", ")}  [M, this run]`);
  {
    const seen5 = []; let T5 = 0;
    for (const seed of [1, 2, 3, 4]) {
      const seen = new Set(); runPinned(newEndless(seed, { car: "fastback", wave: 5 }), CARS.fastback, { frac: 0.9, secs: SECS, hook: (e) => { const w = e.world, mp = poseOf(w, e.me); for (const a of w.actors) if (!a.player && !a.parked && !a.shadow && !a.offLane) { const p = poseOf(w, a); if (Math.hypot(p.x - mp.x, p.y - mp.y) < 30) seen.add(a.id); } } });
      seen5.push(seen.size); T5 += SECS;
    }
    const m5 = seen5.reduce((s, x) => s + x, 0) / (T5 / 60);
    console.log(`      the Fastback at wave 5: ${m5.toFixed(1)} cars met a minute against ${metRate("fastback").toFixed(1)} at wave 1  [M, this run]`);
    check(m5 > metRate("fastback"), `"thicker and thicker": the Fastback meets more cars a minute at wave 5 (${m5.toFixed(1)}) than at wave 1 (${metRate("fastback").toFixed(1)})  [M, this run]`);
  }
  const pl = rows.longtail.placed;
  check(pl.length >= 50, `the case arose: shaping placed ${pl.length} cars around the Longtail, each judged in the state it first existed in  [M, this run]`);
  check(pl.filter((p) => p.inView && p.dist <= SIGHT_HYPER).length === 0 && Math.min(...pl.map((p) => p.dist)) > SIGHT_HYPER, `at the Longtail's top (333 km/h held, 90%) nothing was placed inside the view polygon where the screen shows it, and none within the camera's sight (${SIGHT_HYPER.toFixed(0)} m): the nearest was ${Math.min(...pl.map((p) => p.dist)).toFixed(0)} m  [M, this run]`);
}


/* ---------------------------------------------------------------- 12 (slice 26: the lane change) */
if (on(12)) {
  console.log("\n12. THE LANE CHANGE: the shortest time to move one lane (3.6 m) over and straighten at 100 km/h, full steer one way and then full the other, the switch timed to end straight [instrument: the bang-bang input, not what a thumb does]");
  const m = measureCars();
  const ids = ROW_IDS, tiers = [0, 1, 2, 3, 4];
  for (const t of tiers) console.log(`      ${["Economy", "Sedan", "Tuner", "Sports", "Hyper"][t]}: ${ids.filter((id) => ROWS[id][0] === t).map((id) => `${id} ${m[id].lane.toFixed(2)} s (left ${m[id].laneL.toFixed(2)})`).join(", ")}  [M, this run]`);
  check(ids.every((id) => Number.isFinite(m[id].lane) && Number.isFinite(m[id].laneL) && m[id].lane > 0.5), `the case arose: all 15 lane changes completed, ${Math.min(...ids.map((id) => m[id].lane)).toFixed(2)} to ${Math.max(...ids.map((id) => m[id].lane)).toFixed(2)} s  [M, this run]`);
  check(ids.every((id) => Math.abs(m[id].lane - m[id].laneL) <= 0.1), "and to the right and to the left agree within 0.1 s for every car (the instrument is symmetric)");
  const slow = tiers.filter((t) => { const h = ids.find((id) => ROWS[id][0] === t && ROWS[id][1] === "handling"), b = ids.find((id) => ROWS[id][0] === t && ROWS[id][1] === "braking"); return !(m[h].lane < m[b].lane); });
  check(slow.length === 0, `LINE 3: the lane change is shorter for every handling car than for its tier's braking car: ${tiers.map((t) => { const h = ids.find((id) => ROWS[id][0] === t && ROWS[id][1] === "handling"), b = ids.find((id) => ROWS[id][0] === t && ROWS[id][1] === "braking"); return `${h} ${m[h].lane.toFixed(2)} < ${b} ${m[b].lane.toFixed(2)}`; }).join("; ")}  [M, this run]`);
}

/* ---------------------------------------------------------------- 13 (slice 26: the steering curve) */
if (on(13)) {
  console.log("\n13. THE STEERING CURVE: Endless shapes the drag before sending it, s' = (1 - K) s + K s^3, and nothing else does");
  const K = 0.5;   // [invented, for Jay]: restated here, not read from endless.js
  /* REVISED AT SLICE 33: what a car's run sends the SIM is now the controller's wheel, so the shaped drag is read where it ends up: the steady sideways speed (the last half second of a 2 s hold, the road emptied and the speed pinned, as tools/lib/slice33-check.mjs) over
     the full finger's 4.0 m/s x grip / 6.0 [restated; invented, for Jay]. The curve is the same; the instrument reads it to within 2% (slice 33's line 3 measures 0.6%). */
  /* REVISED AT AMENDMENT 1 (10 December, the soft wall): a held finger toward the edge is capped there, and the car starts in the outermost RIGHT lane, so a push right read 0.000 and a push left was slowed by the wall in its last 2 s. A push right now starts from the far-left lane (the run's off set to -7.2 m of its lane), and the reading is taken
     in the steady stretch: after the command's ramp (want / 0.8 grip) plus 0.15 s for the heading loop, and before the wall's profile begins (7.2 m less want^2 / 2 aSet and 0.1 m) [instrument; the same window as slice 33's line 3]. */
  const sent = (car, steer) => {
    const r = sidewaysRun(car, 0.6, () => steer, { seconds: 2, start: steer > 0 ? { off: -7.2 } : null }), g = CARS[car].grip, aSet = 0.8 * g, w = Math.abs(0.5 * steer + 0.5 * steer ** 3) * 4.0 * g / 6.0;
    const q = r.tr.filter((x) => x.t >= w / aSet + 0.15 && Math.abs(x.y - r.y0) <= 7.2 - w * w / (2 * aSet) - 0.1);
    return q.reduce((a, x) => a + x.vy, 0) / q.length / (4.0 * g / 6.0);
  };
  const near = (a, b) => Math.abs(a - b) < 0.02;
  check(sent(DEFAULT_CAR, 0.25) !== 0.25 && sent("gt", 0.25) !== 0.25, `the case arose: a car's run sends a quarter drag changed (${sent(DEFAULT_CAR, 0.25)}), so the curve is in the path`);
  check(near(sent(DEFAULT_CAR, 1), 1) && near(sent("gt", 1), 1) && near(sent(DEFAULT_CAR, -1), -1), `a full drag gives the full finger's sideways speed, either way (${sent(DEFAULT_CAR, 1).toFixed(3)}, ${sent("gt", 1).toFixed(3)}, ${sent(DEFAULT_CAR, -1).toFixed(3)}) to 0.02  [M, this run]`);
  const want = 0.25 * (1 - K) + K * 0.25 ** 3;
  check(ROW_IDS.every((id) => near(sent(id, 0.25), want)) && near(sent(DEFAULT_CAR, -0.25), -want), `a quarter drag gives 0.25 x (1 - K) + K x 0.25^3 = ${want.toFixed(6)} of the full finger's sideways speed with K = ${K}, for every car, to 0.02, and the mirror image the other way  [M, this run]`);
  check([0.1, 0.5, 0.75].every((x) => sent(DEFAULT_CAR, x) < x) && sent(DEFAULT_CAR, 0.1) < 0.6 * 0.1, "and it is gentler everywhere inside full: a tenth of a drag gives " + sent(DEFAULT_CAR, 0.1).toFixed(4) + " of the full sideways speed, under 60% of it, so near centre the response is about half as sharp  [M, this run]");
  const ends = readFileSync(new URL("../src/game/endless.js", import.meta.url), "utf8"), dir = new URL("../src/game/", import.meta.url);
  const others = ["round.js", "rounds.js", "highway.js", "autopilot.js", "merge.js", "HighwayRun.js"];
  const hit = others.filter((f) => /shapeSteer|STEER_K/.test(readFileSync(new URL(f, dir), "utf8")));
  check(others.every((f) => readFileSync(new URL(f, dir), "utf8").length > 500) && hit.length === 0, `the case arose: ${others.length} files were read; none of the rounds' and highway's step files mentions shapeSteer (found in: ${hit.join(", ") || "none"})`);
  check(/shapeSteer\(inp\.steer \?\? 0\)/.test(ends) && /es\.car \? shapeSteer/.test(ends), "and in endless.js the shaping is applied to inp.steer before stepDriver, only where the run has a car");
  const hw = hwTick(newHighway({ ...highwayType("easy"), seed: 1 }), { steer: 0.25, slider: 0 }), en = enTick({ ...newEndless(1), car: null }, { steer: 0.25, slider: 0 });
  check(hw.me.steer === 0.25 && en.me.steer === 0.25, "the highway drive's step and Endless's with no car (the reference runs) send 0.25 as 0.25 (a run)");
}

/* ---------------------------------------------------------------- 14 (slice 26: how the cars look) */
if (on(14)) {
  console.log("\n14. HOW THE FIFTEEN LOOK: a colour family per tier (three shades), a shape cue per lead, every cue inside today's 4.5 by 1.8 m footprint in both looks");
  const THREE = await import("three"), { newActors, updateActors } = await import("../src/game/three/actors.js"), { CUES, CAR_L, CAR_W } = await import("../src/game/carlook.js");
  const L = 4.5, W = 1.8;   // today's car's contact body, restated from the spec (sim/traffic.js VEHICLES.car)
  check(CAR_L === L && CAR_W === W, "the case arose: the Classic look's cue table states the same 4.5 by 1.8 m footprint");
  /* the Classic cues: every part's box, in the car's frame, within the footprint */
  const out = [];
  for (const [lead, parts] of Object.entries(CUES)) for (const p of parts) if (Math.abs(p.f) + p.l / 2 > L / 2 + 1e-9 || Math.abs(p.r) + p.w / 2 > W / 2 + 1e-9) out.push(`${lead}`);
  check(Object.keys(CUES).sort().join() === "braking,handling,speed" && Object.values(CUES).every((v) => v.length >= 1), `the case arose: a cue table for each of the three leads (${Object.entries(CUES).map(([k, v]) => `${k} ${v.length} parts`).join(", ")})`);
  check(out.length === 0, `Classic: every cue part lies within the 4.5 by 1.8 m footprint (outside: ${out.join(", ") || "none"})`);
  /* the 3D cues: the meshes the game builds for each car, in the car's own frame (heading 0, at the origin), measured */
  const group = new THREE.Group(), A = newActors(group), boxes = {};
  for (const id of CAR_IDS) {
    const c = CARS[id], a = { id, n: 0, x: 0, y: 0, z: 0, heading: 0, colour: c.colour, shape: c.lead, tier: c.tier, length: L, width: W, height: 1.5, player: true };
    A.byId.clear(); A.group.clear(); updateActors(A, [a], 0);
    const root = A.byId.get(id).root; root.updateMatrixWorld(true);
    let n = 0; const box = new THREE.Box3();
    root.traverse((o) => { if (o.isMesh && o.material?.visible !== false && !o.userData.effect) { n++; box.expandByObject(o); } });
    boxes[id] = { n, min: box.min.clone(), max: box.max.clone() };
  }
  const outside = CAR_IDS.filter((id) => boxes[id].max.x > L / 2 + 0.05 || boxes[id].min.x < -L / 2 - 0.05 || boxes[id].max.z > W / 2 + 0.05 || boxes[id].min.z < -W / 2 - 0.05);
  console.log(`      3D extents (m, x forward, z right): ${CAR_IDS.map((id) => `${id} x ${boxes[id].min.x.toFixed(2)}..${boxes[id].max.x.toFixed(2)} z ${boxes[id].min.z.toFixed(2)}..${boxes[id].max.z.toFixed(2)} y to ${boxes[id].max.y.toFixed(2)}`).join("; ")}  [M, this run]`);
  check(CAR_IDS.every((id) => boxes[id].n >= 8), `the case arose: every car built its meshes (${Math.min(...CAR_IDS.map((id) => boxes[id].n))} to ${Math.max(...CAR_IDS.map((id) => boxes[id].n))} each)`);
  check(outside.length === 0, `3D: every car's meshes lie within the 4.5 by 1.8 m footprint to 5 cm (the lamps stand 2 cm proud on today's car too; the red pool on the road behind a braking car is a light effect, tagged userData.effect, slice 35, and is measured in verify-three 35.2): outside ${outside.join(", ") || "none"}  [M, this run]`);
  /* the cues tell the leads apart, and are true: the three leads of a tier have three different shapes, the same lead in two tiers has the same */
  const sig = (id) => `${boxes[id].n}:${boxes[id].max.y.toFixed(2)}`;
  const diff = [0, 1, 2, 3, 4].filter((t) => new Set(CAR_IDS.filter((id) => CARS[id].tier === t).map(sig)).size !== 3);
  const same = ["speed", "braking", "handling"].filter((l) => new Set(CAR_IDS.filter((id) => CARS[id].lead === l).map(sig)).size !== 1);
  check(diff.length === 0 && same.length === 0, `the three cars of a tier are three different shapes (mesh count and height: ${[0].map(() => CAR_IDS.slice(0, 3).map((id) => `${id} ${sig(id)}`).join(", "))} in tier 0), and a lead is the same shape in every tier (tiers not three-different: ${diff.join(", ") || "none"}; leads not alike: ${same.join(", ") || "none"})  [M, this run]`);
  check(boxes.fastback.max.y < boxes.estate.max.y && boxes.roadster.max.y <= boxes.estate.max.y, `speed is a lower roof and braking a taller cabin (Fastback ${boxes.fastback.max.y.toFixed(2)} m, Estate ${boxes.estate.max.y.toFixed(2)} m, Roadster ${boxes.roadster.max.y.toFixed(2)} m)  [M, this run]`);
  /* the paint: a colour family per tier, three shades */
  const hue = (hex) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn || 1e-9; return 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4); };
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };
  const fam = [0, 1, 2, 3, 4].map((t) => CAR_IDS.filter((id) => CARS[id].tier === t).map((id) => CARS[id].colour));
  const spread = fam.map((f) => Math.max(...f.map(hue)) - Math.min(...f.map(hue)));
  check(new Set(CAR_IDS.map((id) => CARS[id].colour)).size === 15 && fam.every((f) => new Set(f).size === 3), "the case arose: fifteen distinct paints, three distinct shades in each tier");
  const mean = fam.map((f) => f.map(hue).reduce((x, y) => x + y, 0) / 3), gaps = mean.flatMap((h, i) => mean.slice(i + 1).map((g) => Math.min(Math.abs(h - g), 360 - Math.abs(h - g))));
  check(spread.every((x) => x < 30) && Math.min(...gaps) > 25 && fam.every((f) => f.map(lum).sort((x, y) => x - y).every((v, i, a) => i === 0 || v - a[i - 1] > 15)), `a colour family per tier: the three shades of a tier are within ${Math.max(...spread).toFixed(0)} degrees of hue (under 30) and differ in lightness, and the tiers' hues are at least ${Math.min(...gaps).toFixed(0)} degrees apart (over 25)  [instrument: hue and luma of the hex]`);
}

/* ---------------------------------------------------------------- 15 (slice 27: the horn that clears the road; its lines are in tools/lib/slice27-check.mjs, which runs alone as tools/lib/slice27-run.mjs) */
if (on(15)) {
  console.log("\n15. THE HORN THAT CLEARS THE ROAD: a honk is a request the driver ahead decides on; the charges; the world is today's with the flag absent");
  await hornChecks(check);
}

/* ---------------------------------------------------------------- 16 (slice 28: the side-step at speed; its lines are in tools/lib/slice28-check.mjs) */
if (on(16)) {
  console.log("\n16. THE SIDE-STEP AT SPEED (Endless; RETIRED FROM A CAR'S RUN AT SLICE 33, so lines 1 to 4 measure its kept functions through a copy of the old input line and line 6 states that Endless sends none): a sideways speed on top of the turn, none below 100 km/h, more for a handling car, on the car's real position, and today's car untouched");
  strafeChecks(check);
  await strafeContact(check);
  strafeUntouched(check);
  const M = strafeMeasure();
  for (const [id, r] of Object.entries(M)) console.log(`      ${id} at ${r.kmh.toFixed(0)} km/h (90% of top) [M, this run; instrument: bang-bang at dt 0.005 s, the speed pinned]: lane change ${r.laneWithout.toFixed(3)} s without the side-step, ${r.laneWith.toFixed(3)} s with; sideways in the first 0.5 s of full steer ${r.halfWithout.toFixed(3)} m without, ${r.halfWith.toFixed(3)} m with`);
  check(Object.values(M).every((r) => Number.isFinite(r.laneWithout) && Number.isFinite(r.laneWith)), "the case arose: all three cars completed a lane change, with and without");
}

/* ---------------------------------------------------------------- 17 (slice 29: braking you can always use; its lines are in tools/lib/slice29-check.mjs, which runs alone as tools/lib/slice29-run.mjs) */
if (on(17)) {
  console.log("\n17. BRAKING YOU CAN ALWAYS USE: a stopped car at the top of the screen is avoidable for all fifteen cars at every speed, the braking cars keep the best brakes, low speed is slice 28's");
  brakingChecks(check);   // the "behind you" report is 6 minutes of swimmer runs and is run alone: node tools/lib/slice29-run.mjs (behindReport)
}

/* ---------------------------------------------------------------- 18 (slice 30: the low chase camera test; its lines are in tools/lib/slice30-check.mjs, which runs alone as tools/lib/slice30-run.mjs) */
if (on(18)) {
  console.log("\n18. THE LOW CHASE CAMERA (a test): a haze per car past its stopping distance, a perspective camera 2.5 m up and 7 m behind, traffic placed beyond the haze, the top-down overlays left out, the other screens untouched");
  await lowCamChecks(check);
}

/* ---------------------------------------------------------------- 19 (slice 31: the chain; its lines are in tools/lib/slice31-check.mjs, which runs alone as tools/lib/slice31-run.mjs) */
if (on(19)) {
  console.log("\n19. THE CHAIN: signalled lane changes and near misses link into a multiplier on the distance score, in traffic only, broken by a quiet stretch, kept per car as a score");
  await chainChecks(check);
}

/* ---------------------------------------------------------------- 20 (slice 33: release stops the slide) MOVED, amendment 2 (10 December): it is tools/verify-sideways.mjs now */

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
