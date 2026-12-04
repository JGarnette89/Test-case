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
   Usage: node tools/verify-endless.mjs [sections, e.g. 2 5]   (sections need the runs they read; all of them are made lazily)
   ===================================================================== */
import { newEndless, enTick, levelOf, waveAt, kmOf, betterBest, onPaved, BEST_KEY, WAVE_S } from "../src/game/endless.js";
import { HIGHWAY_LEVELS, laneState, gapOpen, viewCone, inPolygon, footprintOf, eyeAt } from "../src/game/highway.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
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
const want = process.argv.slice(2).filter((a) => /^\d$/.test(a)).map(Number);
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
   corner shows from the car, at the chase camera's longest lead with no zoom-out (the game has none), over the screens verify-shaping lists, held either way. [D: iso/chase.js zoomFor, iso/freecam.js groundAt] */
const SIGHT_M = (() => { let widest = 0; for (const [a, b] of [[360, 780], [393, 851], [412, 915], [430, 932], [768, 1024], [820, 1180], [1024, 1366]]) for (const [w, h] of [[a, b], [b, a]]) {
  const k = zoomFor(w, h, LEAD_MAX), cam = { x: 0, y: 0, k, rot: 0 }, canvas = { w, h }, me = groundAt(cam, canvas, w / 2, h * CENTRE_Y + 0.707 * k * LEAD_MAX);
  for (const [px, py] of [[0, 0], [w, 0], [0, h], [w, h]]) { const g = groundAt(cam, canvas, px, py); widest = Math.max(widest, Math.hypot(g.x - me.x, g.y - me.y)); } } return widest; })();
let FULL = null;
function fullRuns() {
  if (FULL) return FULL;
  FULL = SEEDS.map((seed) => {
    const es0 = newEndless(seed), pol = swimmer(), rec = { gap: [], seed, held: [], near: [], waves: new Map(), placed: [], freeDv: [], contactTicks: 0, overlapTicks: 0, overlapAt: [], nearTicks: 0, ticks: 0, endTickOverlap: null };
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
  /* leaving the paved road: a steady push on the wheel */
  let road = 0, unpaved = 0, tried = 0;
  /* REVISED 4 December (the road begun filled, cars near from the first frame): a steady push now meets a car first on some seeds (on seeds 1-5, contact on 1, 2 and 3, the road on 4 and 5 [M, tools/scratch/offroad.mjs]),
     so all ten seeds are tried; the line still asks for three that leave the road, each on no road's drawn surface. */
  for (const seed of SEEDS) {
    tried++;
    const es = runEndless(newEndless(seed), swimmer({ bias: 0.25 }), { maxS: 60 });
    if (es.end?.why === "road") { road++; if (pavedAt(es.world.course, driverPose(es.me, es.world.course)) !== true) unpaved++; }
  }
  check(road >= 3, `the case arose: a steady push on the wheel left the paved road on ${road} of ${tried} seeds  [M, this run]`);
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
  check(/betterBest\(best,/.test(src) && /writeJSON\(BEST_KEY/.test(src) && !/localStorage/.test(src), "the screen keeps the best through writeJSON(BEST_KEY) with betterBest, and never touches localStorage itself");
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
  check(/onClick=\{playEndless\}/.test(src) && /newEndless\(endSeed\)/.test(src), "the title's Endless button starts a run through newEndless");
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
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
