/* =====================================================================
   ENDLESS IN SECTIONS (src/game/sections.js, src/game/endless.js; Jay, 16 December 2026: "each wave leads you into a new section of highway with a different amount of lanes (2-7)").
   Expectations are restated here in the check, not read from the modules' constants. Every negative assertion has its case-arose line directly above it.

     1. THE MAP: it loads with no lane count capped and no added or closing lane too long for its road, and every lane count from 2 to 7 is a section of it.
     2. THE JOINS: where the lane count changes, the median edge runs straight on (the two roads' left edges meet), and the through lanes' paths across the join do not kink.
     3. THE WAVES: over swimmer runs, the wave goes up by one each time the player enters a new section and at no other time (not on the clock), and the traffic target is the wave's,
        scaled by the section's lanes and capped.
     4. THE TRAFFIC: a wide section carries more cars than a narrow one. Traffic cars touching is reported, not asserted: a busy lane drop queues and a slow reactor can touch at a crawl
        (DECISIONS 10.145 to 10.148), and traffic crashing is part of the game.
     5. THE START: the first wave is long enough to be a wave.
     6. THE OLD LOOP: Endless without sections is the old loop, on the clock.
     7. THE GAME: the Endless screen asks for sections.
     8. WHERE LANES OPEN (Jay, 18 December: the new right lanes "force you to full stop almost instantly, and even force you over to the left as if you're out of bounds"): at every join that adds
        lanes, a driver in the old curb lane steers right from the join's own line (its box), lane by lane into the new curb lane, at speed, and keeps its speed: the new lanes are road at once
        (drive.js widened) and lanes from just past the join (sections.js OPEN_RUN).
   Usage: node tools/verify-sections.mjs [sections, e.g. 2 3]
   ===================================================================== */
import { sectionsLoop, sectionOfRoad, lanesOfSection, SECTIONS, zonesOf } from "../src/game/sections.js";
import { newEndless, sectionNow, enTick, inWorkZone } from "../src/game/endless.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { CARS as CAR_SPECS, DEFAULT_CAR } from "../src/game/cars.js";
import { loadMap } from "../src/map/load.js";
import { seedGraph, DT } from "../src/sim/crossing.js";
// BARE WORLD: only the road graph's lane paths across the joins are read (section 2); no car moves in that world, so who is in it cannot change the answer. The runs use newEndless, the game's own world.
import { readFileSync } from "node:fs";
import { yawRateFor } from "../src/sim/player.js";
import { poseOnGraph } from "../src/sim/graph.js";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const on = (n) => want.length === 0 || want.includes(n);

const LANE_W = 3.6;                          // m, a lane [restated: map/format.js LANE]
const COUNTS = [2, 3, 4, 5, 6, 7];           // [Jay: "a different amount of lanes (2-7)"]
const CARS = (wave, lanes) => Math.min(60, Math.round(((30 + 3 * (wave - 1)) * lanes) / 3));   // [restated: wave 1 is 30 cars on 3 lanes, 3 more a wave, cap 60]
const WAVE_S = 30;                           // s, the old loop's wave [restated: endless.js WAVE_S]
const KINK_DEG = 2;                          // degrees between two path segments across a join [instrument: the old loop's joins measure under 2]
const EDGE_M = 0.05;                         // m, the median edges' miss at a join [instrument]
const FIRST_WAVE_M = 500;                    // m, the least first wave [invented: about 20 s at 100 km/h]
const SEEDS = [1, 2, 3, 4], RUN_S = Number(process.env.SECTIONS_RUN_S) || 240;   // SECTIONS_RUN_S shortens it for a sabotage run only
const LAP_SEEDS = [1], LAP_S = Number(process.env.SECTIONS_RUN_S) || 420, LAP_AIM = 0.7;   // a faster run, at 0.7 of the car's top, on a road kept empty of traffic, that drives a whole lap and every section: the waves and their targets are read, not the traffic (a busy run can end in a contact first) [instrument]

const map = sectionsLoop();
const L = loadMap(map);

/* ---------------------------------------------------------------- 1. THE MAP */
if (on(1)) {
  console.log("1. THE MAP");
  check(L.ok !== false && !L.error, `the sections map loads (${map.roads.length} roads, ${map.nodes.length} explicit nodes)`);
  const warns = L.warnings ?? [];
  const wide = map.roads.filter((r) => r.lanes > 5).length;
  console.log(`     case arose: ${wide} roads wider than 5 lanes, the old cap`);
  check(wide > 0 && !warns.some((w) => w.code === "lanes-capped" || /lanes-capped/.test(JSON.stringify(w))), "no road's lanes are capped");
  const drops = map.roads.filter((r) => r.accel?.start?.drop).length, adds = map.roads.filter((r) => r.accel?.start && !r.accel.start.drop).length;
  console.log(`     case arose: ${drops} closing lanes and ${adds} slip-road lanes on the map`);
  check(drops > 0 && !warns.some((w) => /accel-too-long/.test(JSON.stringify(w))), "no closing lane or slip-road lane is too long for its road");
  const steps = map.roads.flatMap((r) => r.points.slice(1).map((q, i) => Math.hypot(q.x - r.points[i].x, q.y - r.points[i].y)));
  console.log(`     case arose: ${steps.length} steps between road points`);
  check(steps.length > 0 && Math.min(...steps) > 0.1, `no road repeats a point (shortest step ${Math.min(...steps).toFixed(2)} m)`);
  const have = [...new Set(map.roads.filter((r) => /^lanes-/.test(r.id)).map((r) => r.lanes))].sort((a, b) => a - b);
  check(COUNTS.every((n) => have.includes(n)) && have.every((n) => COUNTS.includes(n)), `every lane count from 2 to 7 is on the map, and no other (${have.join(", ")})`);
  const secLanes = SECTIONS.map((s) => s.lanes);
  check(COUNTS.every((n) => secLanes.includes(n)), `every lane count from 2 to 7 is a section's (${secLanes.join(", ")})`);
}

/* ---------------------------------------------------------------- 2. THE JOINS */
if (on(2)) {
  console.log("2. THE JOINS");
  const main = map.roads.filter((r) => /^lanes-/.test(r.id));   // in lap order
  const head = (p, q) => Math.atan2(q.y - p.y, q.x - p.x);
  const leftEdge = (p, h, lanes) => ({ x: p.x + Math.sin(h) * (lanes * LANE_W) / 2, y: p.y - Math.cos(h) * (lanes * LANE_W) / 2 });   // left of heading h, y down
  let changes = 0, worstEdge = 0;
  main.forEach((a, i) => {
    const b = main[(i + 1) % main.length];
    if (a.lanes === b.lanes) return;
    changes++;
    const n = a.points.length;
    const ea = leftEdge(a.points[n - 1], head(a.points[n - 2], a.points[n - 1]), a.lanes), eb = leftEdge(b.points[0], head(b.points[0], b.points[1]), b.lanes);
    worstEdge = Math.max(worstEdge, Math.hypot(ea.x - eb.x, ea.y - eb.y));
  });
  console.log(`     case arose: ${changes} joins where the lane count changes`);
  check(changes >= COUNTS.length && worstEdge < EDGE_M, `the median edge runs straight on at every join (worst miss ${worstEdge.toFixed(3)} m)`);
  const w = seedGraph(1, 30, L, { every: 1, target: 10, posted: true });
  check(!w.course?.graph?.error, "the road graph builds");
  let joins = 0, worst = 0, worstAt = "";
  for (const a of w.course.at) {
    const ps = a.layout?.paths;
    if (!ps || !Object.keys(ps).some((k) => /lanes-/.test(k))) continue;
    if (/^(off|on)-/.test(String(a.node)) || Object.keys(ps).some((k) => /(off|on)-/.test(k))) continue;   // the interchanges are the old loop's ramps
    joins++;
    for (const [k, p] of Object.entries(ps)) {
      const pts = p.pts ?? [];
      for (let i = 2; i < pts.length; i++) {
        const h1 = Math.atan2(pts[i - 1].y - pts[i - 2].y, pts[i - 1].x - pts[i - 2].x), h2 = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
        const d = (Math.abs(((h2 - h1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * 180) / Math.PI;
        if (d > worst) { worst = d; worstAt = `${a.node} ${k}`; }
      }
    }
  }
  console.log(`     case arose: ${joins} joins between highway roads with paths across them`);
  check(joins >= COUNTS.length && worst < KINK_DEG, `no path across a join kinks (worst ${worst.toFixed(2)} degrees, ${worstAt})`);
}

/* ---------------------------------------------------------------- the runs, made once */
let runs = null;
const theRuns = () => {
  if (runs) return runs;
  const plan = [...SEEDS.map((seed) => ({ seed, secs: RUN_S, pol: () => swimmer() })), ...LAP_SEEDS.map((seed) => ({ seed, secs: LAP_S, pol: () => swimmer({ car: CAR_SPECS[DEFAULT_CAR], aimOfTop: LAP_AIM }), lap: true }))];
  runs = plan.map(({ seed, secs, pol, lap }) => {
    let es = newEndless(seed, { sections: true });
    const start = { sec: es.sec, wave: es.wave, target: es.world.target };
    const log = { seed, lap: !!lap, start, entries: 0, narrower: 0, badWave: [], clockWaves: 0, badTarget: [], longest: 0, traffic: new Set(), touches: [], cars: {}, lanesSeen: new Set(), firstWaveM: null, dist0: es.dist ?? 0, ticks: 0 };
    let sec = es.sec, wave = es.wave, since = 0;
    const hook = (e) => {
      log.ticks++;
      if (e.sec !== sec) {
        log.entries++;
        if (lanesOfSection(e.sec) < lanesOfSection(sec)) log.narrower++;
        if (e.wave !== wave + 1) log.badWave.push(`t${(e.world.t - e.t0).toFixed(0)} section ${sec}->${e.sec} wave ${wave}->${e.wave}`);
        if (log.firstWaveM === null) log.firstWaveM = (e.dist ?? 0) - log.dist0;
        sec = e.sec; since = 0;
      } else {
        since += DT;
        log.longest = Math.max(log.longest, since);
        if (e.wave !== wave) log.clockWaves++;
      }
      wave = e.wave;
      if (e.world.target !== CARS(e.wave, lanesOfSection(e.sec))) log.badTarget.push(`t${(e.world.t - e.t0).toFixed(0)} wave ${e.wave} ${lanesOfSection(e.sec)} lanes target ${e.world.target}`);
      for (const c of e.world.crashes ?? []) if (!String(c.a).includes("player") && !String(c.b).includes("player") && !log.traffic.has(`${c.a}|${c.b}`)) { log.traffic.add(`${c.a}|${c.b}`); log.touches.push(`${(e.world.t - e.t0).toFixed(0)} s in the ${lanesOfSection(e.sec)}-lane section, ${["a", "b"].map((k) => e.world.actors.find((x) => x.id === c[k])?.v ?? 0).map((v) => (v * 3.6).toFixed(0)).join(" and ")} km/h`); }
      const n = e.world.actors.filter((a) => !a.parked && !a.player).length;
      (log.cars[lanesOfSection(e.sec)] ??= []).push(n);
      log.lanesSeen.add(lanesOfSection(e.sec));
    };
    const strip = (e) => ({ ...e, world: { ...e.world, actors: e.world.actors.filter((a) => a.player) } });
    if (!lap) es = runEndless(es, pol(), { maxS: secs, hook });
    else { const P = pol(); es = strip(es); for (let i = 0; i < secs / DT && !es.end; i++) { hook(es); es = strip(enTick(es, P(es))); } }   // the road kept empty: every car placed is taken off again
    log.end = es.end?.why ?? null; log.km = ((es.dist ?? 0) - log.dist0) / 1000; log.wave = es.wave;
    console.log(`     seed ${seed}${lap ? " (the faster lap)" : ""}: ${log.km.toFixed(1)} km in ${secs} s or to its end (${log.end ?? "none"}), ${log.entries} sections entered, wave ${log.wave}`);
    return log;
  });
  return runs;
};

/* ---------------------------------------------------------------- 3. THE WAVES */
if (on(3)) {
  console.log("3. THE WAVES");
  const R = theRuns();
  check(R.every((r) => r.start.wave === 1 && r.start.sec === 0 && r.start.target === CARS(1, 3)), `every run starts at wave 1 in the 3-lane section with ${CARS(1, 3)} cars`);
  const entries = R.reduce((s, r) => s + r.entries, 0), narrower = R.reduce((s, r) => s + r.narrower, 0);
  console.log(`     case arose: ${entries} sections entered over the runs, ${narrower} of them narrower than the one before`);
  check(entries >= 2 * R.length && narrower > 0 && R.every((r) => r.badWave.length === 0), `the wave goes up by one at every new section${R.flatMap((r) => r.badWave).slice(0, 3).map((s) => `; ${s}`).join("")}`);
  const longest = Math.max(...R.map((r) => r.longest));
  console.log(`     case arose: the longest stay in one section is ${longest.toFixed(0)} s, over the old loop's ${WAVE_S} s wave`);
  check(longest > WAVE_S && R.every((r) => r.clockWaves === 0), "the wave never changes inside a section (not on the clock)");
  const laps = R.filter((r) => r.lap), lapSeen = new Set(laps.flatMap((r) => [...r.lanesSeen]));
  console.log(`     case arose: the faster runs drove sections of ${[...lapSeen].sort().join(", ")} lanes`);
  check(COUNTS.every((n) => lapSeen.has(n)) && laps.every((r) => r.badWave.length === 0), "on the faster runs the player drives every lane count from 2 to 7, a wave each");
  const ticks = R.reduce((s, r) => s + r.ticks, 0), lanesSeen = new Set(R.flatMap((r) => Object.keys(r.cars).map(Number)));
  console.log(`     case arose: ${ticks} ticks read, in sections of ${[...lanesSeen].sort().join(", ")} lanes`);
  check(lanesSeen.size >= 3 && R.every((r) => r.badTarget.length === 0), `the traffic target is the wave's, scaled by the lanes and capped at 60${R.flatMap((r) => r.badTarget).slice(0, 3).map((s) => `; ${s}`).join("")}`);
}

/* ---------------------------------------------------------------- 4. THE TRAFFIC */
if (on(4)) {
  console.log("4. THE TRAFFIC");
  const R = theRuns();
  const ticks = R.reduce((s, r) => s + r.ticks, 0);
  console.log(`     case arose: ${ticks} ticks of traffic over ${R.reduce((s, r) => s + r.km, 0).toFixed(1)} km`);
  const touched = R.flatMap((r) => r.touches.map((t) => `seed ${r.seed}${r.lap ? " lap" : ""} at ${t}`));
  console.log(`     reported: ${touched.length} traffic touches${touched.length ? `: ${touched.join("; ")}` : ""}`);
  const mean = (lanes) => { const v = R.flatMap((r) => r.cars[lanes] ?? []); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const by = Object.fromEntries(COUNTS.map((n) => [n, mean(n)]).filter(([, m]) => m !== null));
  console.log(`     mean cars by lanes: ${Object.entries(by).map(([k, m]) => `${k}: ${m.toFixed(0)}`).join(", ")}`);
  check(by[3] != null && Math.max(...Object.entries(by).filter(([k]) => k > 3).map(([, m]) => m)) > by[3] * 1.4, "a wide section carries more cars than the 3-lane one");
}

/* ---------------------------------------------------------------- 5. THE START */
if (on(5)) {
  console.log("5. THE START");
  const R = theRuns();
  const firsts = R.map((r) => r.firstWaveM).filter((m) => m !== null);
  console.log(`     case arose: ${firsts.length} runs reached their second section`);
  check(firsts.length > 0 && Math.min(...firsts) >= FIRST_WAVE_M, `the first wave is at least ${FIRST_WAVE_M} m of driving (${firsts.map((m) => m.toFixed(0)).join(", ")} m)`);
}

/* ---------------------------------------------------------------- 6. THE OLD LOOP */
if (on(6)) {
  console.log("6. THE OLD LOOP");
  let es = newEndless(1);
  check(!es.sections && es.world.course.map?.id !== "game-endless-sections" && !es.world.actors.some((a) => /^lanes-/.test(String(a.road ?? ""))), "Endless without sections is not on the sections map");
  const w0 = es.wave;
  es = runEndless(es, swimmer(), { maxS: WAVE_S + 2 });
  console.log(`     case arose: the old loop ran ${(es.world.t - es.t0).toFixed(0)} s, past one ${WAVE_S} s wave`);
  check(es.world.t - es.t0 > WAVE_S && es.wave === w0 + 1, `the old loop's wave still goes on the clock (wave ${w0} to ${es.wave})`);
  check(sectionNow(es.world, es.me) === null, "the old loop has no sections");
}

/* ---------------------------------------------------------------- 7. THE GAME */
if (on(7)) {
  console.log("7. THE GAME");
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  const calls = src.match(/newEndless\(endSeed, \{[^}]*\}\)/g) ?? [];   // the whole options object, which may hold a call of its own (the test drive's wave)
  console.log(`     case arose: ${calls.length} Endless starts in the game`);
  check(calls.length > 0 && calls.every((c) => /sections:\s*true/.test(c)), "every Endless start in the game asks for sections");
}

/* ---------------------------------------------------------------- 8. WHERE LANES OPEN */
if (on(8)) {
  console.log("8. WHERE LANES OPEN");
  const KEEP = 0.95;          // of its speed at the join, the least it may hold after it [instrument: a car at a steady 70% throttle only gains here]
  const AFTER_M = 200;        // m driven in the new curb lane before the run is read [instrument]
  const LC_S = 2;             // s, the test driver's lane change: a quick one, so the first crosses the old curb inside the join's box [instrument]
  const SWERVE_S = 0.8;        // s of full wheel each way [instrument: at 125 km/h it puts the car a lane right inside the box]
  const KEEP_SWERVE = 0.9;     // of its speed: a full-lock swerve scrubs some, the grass took 60% [instrument: measured 0.93 to 0.95 with the widening, 0.38 without]
  const BOX_ROOM = 40;        // m: half the 80 m road after an add, which its box must end inside [restated: sections.js OPEN_RUN / 2]
  const main = map.roads.filter((r) => /^lanes-/.test(r.id));
  /* the joins where a section adds lanes; a work zone's end, which gives back the lane it closed, is the zone's (tools/verify-zones.mjs) */
  const zoned = new Set(zonesOf().flatMap((z) => z.roads));
  const adds = main.map((b, i) => [main[(i + main.length - 1) % main.length], b]).filter(([a, b]) => b.lanes > a.lanes && !zoned.has(a.id));
  let entered = 0;
  for (const [A, B] of adds) {
    const es0 = newEndless(1, { sections: true });
    const C = es0.world.course;
    const k = C.at.findIndex((x) => Object.values(x.layout?.paths ?? {}).some((p) => String(x.layout.legs[p.from]?.road) === A.id && String(x.layout.legs[p.to]?.road) === B.id));
    const Lk = C.at[k]?.layout;
    const route = Lk && Object.keys(Lk.paths).find((r) => Lk.legs[Lk.paths[r].from]?.road === A.id && Lk.legs[Lk.paths[r].from]?.lane === A.lanes - 1);
    if (!route) { check(false, `${A.lanes} to ${B.lanes} lanes: a path out of ${A.id}'s curb lane`); continue; }
    const p0 = Lk.paths[route];
    /* where the join itself is along the path: the from-road's half (the path starts at its middle) */
    const half = (A.points.length - 1) * 4 / 2;
    console.log(`     ${A.lanes} to ${B.lanes} lanes: the join's box ends ${(p0.clearAt - half).toFixed(0)} m past it`);
    check(p0.clearAt - half > 0 && p0.clearAt - half < BOX_ROOM, `${A.lanes} to ${B.lanes} lanes: the join's box ends inside the short road after it`);
    let es = { ...es0, me: { ...es0.me, k, route, s: p0.stopAt - 150, off: 0, v: 30, psi: 0, signal: null }, world: { ...es0.world, target: 0, actors: es0.world.actors.filter((a) => a.player) } };
    /* a work zone's closing lane (sections.js ZONES, a lane that ends: its leg has no lane number) is the curb lane carried on from the road before it, until its taper */
    const laneOf = (e) => { const P = e.world.course.at[e.me.k].layout, p = P.paths[e.me.route]; const leg = P.legs[e.me.s > p.clearAt ? p.to : p.from], lane = leg?.lane ?? -1; return { lane: lane < 0 && zoned.has(String(leg?.road).split("#")[0]) ? B.lanes - 1 : lane, road: leg?.road }; };
    let plan = null, past = false, vSeam = null, minV = Infinity, reached = null, lanes = new Set(), why = null;
    for (let i = 0; i < 40 / DT; i++) {
      const P = es.world.course.at[es.me.k].layout, p = P.paths[es.me.route];
      const here = laneOf(es);
      if (!past && (es.me.s >= p.stopAt - 10 || P.legs[p.from]?.road !== A.id)) { past = true; vSeam = es.me.v; }   // from the join's line on: Jay, 18 December, "if I go into the new lane close to when it opens"
      if (past && here.lane >= A.lanes) lanes.add(here.lane);
      if (past && !plan && here.lane < B.lanes - 1) plan = { t0: es.world.t, from: here.lane };
      let lateral = 0;
      if (plan) { const q = Math.min(1, (es.world.t - plan.t0) / LC_S), sm = q * q * (3 - 2 * q); lateral = LANE_W * (sm - (here.lane !== plan.from ? 1 : 0)); if (q >= 1 && here.lane !== plan.from) plan = null; }
      const v = Math.max(es.me.v, 5), wmax = Math.max(0.02, yawRateFor(1, v)), kd = (2 * 0.9 * 0.7) / wmax, kp = (0.7 * 0.7) / (wmax * v);
      const h0 = poseOnGraph(C, es.me.k ?? 0, es.me.route, es.me.s).rot ?? 0, h1 = poseOnGraph(C, es.me.k ?? 0, es.me.route, es.me.s + 15).rot ?? h0;
      const kappa = (((((h1 - h0 + 180) % 360) + 360) % 360) - 180) * Math.PI / 180 / 15;
      const steer = Math.max(-1, Math.min(1, (kappa * v) / wmax - ((es.me.off ?? 0) - lateral) * kp - (es.me.psi ?? 0) * kd));
      es = enTick(es, { steer, slider: 0.7, signal: plan ? "right" : null });
      if (past) minV = Math.min(minV, es.me.v);
      if (es.end) { why = es.end.why; break; }
      if (reached == null && laneOf(es).lane === B.lanes - 1 && !plan) reached = es.dist;
      if (reached != null && (es.dist - reached > AFTER_M || inWorkZone(es, es.me))) break;   // read before a work zone, where the curb lane closes (sections.js ZONES)
    }
    entered += lanes.size;
    /* THE SWERVE AT THE JOIN (Jay, 18 December, on the first fix: "Still being slowed down abruptly if I go into the new lane close to when it opens"): from 10 m before the join's line, the wheel
       hard right for SWERVE_S, then hard left as long, the car crossing the old curb inside the join's box, where no lane change can be made. */
    {
      let e = { ...es0, me: { ...es0.me, k, route, s: p0.stopAt - 100, off: 0, v: 33, psi: 0, signal: null }, world: { ...es0.world, target: 0, actors: es0.world.actors.filter((a) => a.player) } };
      let tS = null, v0 = null, least = Infinity, overInBox = 0, why2 = null;
      for (let i = 0; i < 6 / DT; i++) {
        if (tS == null && e.me.route === route && e.me.s >= p0.stopAt - 10) { tS = e.world.t; v0 = e.me.v; }
        const dt = tS == null ? -1 : e.world.t - tS;
        const steer = dt < 0 ? 0 : dt < SWERVE_S ? 1 : dt < 2 * SWERVE_S ? -1 : 0;
        e = enTick(e, { steer, slider: 0.7 });
        if (tS != null) least = Math.min(least, e.me.v);
        if (e.me.route === route && e.me.s >= p0.stopAt && e.me.s <= p0.clearAt && (e.me.off ?? 0) > LANE_W / 2 + 0.5) overInBox++;
        if (e.end) { why2 = e.end.why; break; }
      }
      console.log(`     case arose: ${A.lanes} to ${B.lanes} lanes, the swerve had the car past the old curb inside the join's box on ${overInBox} ticks`);
      check(overInBox > 0 && !why2 && least >= KEEP_SWERVE * v0, `${A.lanes} to ${B.lanes} lanes: a hard swerve into the new lanes at the join keeps its speed (least ${(least * 3.6).toFixed(0)} km/h against ${(v0 * 3.6).toFixed(0)})${why2 ? `; the run ended: ${why2}` : ""}`);
    }
    console.log(`     case arose: ${A.lanes} to ${B.lanes} lanes, the driver entered new lanes ${[...lanes].sort().join(", ")} at ${(vSeam * 3.6).toFixed(0)} km/h`);
    check(reached != null && !why && lanes.size === B.lanes - A.lanes, `${A.lanes} to ${B.lanes} lanes: the driver reaches the new curb lane on the road${why ? ` (the run ended: ${why})` : ""}`);
    check(minV >= KEEP * vSeam, `${A.lanes} to ${B.lanes} lanes: it keeps its speed into the new lanes (least ${(minV * 3.6).toFixed(0)} km/h against ${(vSeam * 3.6).toFixed(0)} at the join)`);
  }
  console.log(`     case arose: ${adds.length} joins add lanes, ${entered} new lanes driven into`);
  check(adds.length >= 3 && entered >= 7, "every added lane was driven into");
}

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
