/* SLICE 33: RELEASE STOPS THE SLIDE (Endless). Run as verify-endless section 20, or alone: node tools/lib/slice33-run.mjs [--quick].
   Every expectation is stated HERE and never read from src/game/sideways.js: the finger sets the sideways speed at shaped steer x 4.0 m/s x (the car's grip / 6.0) [invented, for Jay]; letting go settles into a lane
   (sign(d) x min(VY_MAX', sqrt(2 x 0.8 grip x |d|), |d| / 0.3 s) [invented, for Jay]); the shaped steer is 0.5 s + 0.5 s^3 (slice 26). Every negative line has its case-arose line directly above it.
   The move is Jay's (WORK-game-slice33 section 1): a two-lane move left from the right lane, on Endless's own enTick, the road emptied, the speed pinned at 60% and at 100% of the car's top. */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { newEndless, enTick, onPaved, shapeSteer, strafeEase, strafeTarget } from "../../src/game/endless.js";
import { CARS, CAR_IDS, inputsOf } from "../../src/game/cars.js";
import { laneTrackStep, newLaneTrack } from "../../src/game/chain.js";
import { laneState, ASSIST_LOW } from "../../src/game/highway.js";
import { stepDriver, withDriver } from "../../src/sim/drive.js";
import { step, DT } from "../../src/sim/crossing.js";
import { LANE } from "../../src/map/format.js";

const SETTLE_BY = 4.5;   // s after the release by which the car must be in a lane at rest: an instrument bound for the lane TARGET line, not Jay's 1.2 s [instrument]
const GRIP_REF = 6.0, VYMAX = 4.0, TAU_SETTLE = 0.3, A_SET = 0.8;   // restated [invented, for Jay]; GRIP_REF is the sim's GRIP
const shape = (s) => 0.5 * s + 0.5 * s ** 3;
const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const live = (a) => a.kind !== "parked" && !a.parked;
const emptied = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => !live(a)) } });
const legOf = (es) => { const me = es.me, L = es.world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route]; return p ? L.legs[me.s > p.clearAt ? p.to : p.from] : null; };
/* metres from the far-left lane's centre, negative = further left (the lane's own index across the road, times the lane width) */
const yOf = (es) => (es.me.off ?? 0) + (legOf(es)?.pos ?? legOf(es)?.lane ?? 0) * LANE;
const vyOf = (es) => es.me.v * Math.sin(es.me.psi);

/* One run: Endless's own tick (the new law), or the old law's input line copied from 7e8fcef (shaped steer, the side-step, the lane assist) when `old`. The road is emptied and the speed pinned. */
export function run(id, frac, policy, { seconds = 14, old = false, seed = 2, v = null, start = null } = {}) {
  let es = emptied(newEndless(seed, { car: id }));
  const V = v ?? frac * CARS[id].top;
  es = { ...es, me: { ...es.me, v: V } };
  const y0 = yOf(es), st = {}, tr = [];
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) {
    const steer = policy(es, i * DT, y0, st);
    if (old) {
      const sh = shapeSteer(steer), strafe = strafeEase(es.strafe ?? 0, strafeTarget(CARS[id], es.me.v, sh), DT);
      const me = stepDriver({ ...es.me, signal: null }, { steer: sh, slider: 0, assist: ASSIST_LOW, ...inputsOf(CARS[id], es.me.v), strafe }, es.world, DT);
      es = { ...es, me, world: withDriver(step(withDriver(es.world, me)), me), strafe };
    } else es = enTick({ ...es, end: null }, { steer, slider: 0 });
    es = { ...es, me: { ...es.me, v: V } };
    tr.push({ t: (i + 1) * DT, y: yOf(es), vy: vyOf(es), psi: es.me.psi, on: onPaved(es.world, es.me), lane: laneState(es.me, es.world), off: es.me.off, steer });
  }
  return { id, frac, V, y0, tr, es };
}
/* the three ways to drive Jay's move (the probe's policies, restated) */
const pa = (es, t, y0, st) => {   // (a) full left; full counter-steer 0.25 s after half way; hands off once the sideways motion has stopped
  const y = yOf(es), vy = (st.py ?? y) - y; st.py = y;
  if (st.ph == null) st.ph = 0;
  if (st.ph === 0) { if (y <= y0 / 2 && st.at == null) st.at = t; if (st.at != null && t >= st.at + 0.25) st.ph = 1; return -1; }
  if (st.ph === 1) { if (vy <= 0 && t > st.at + 0.35) { st.ph = 2; return 0; } return 1; }
  return 0;
};
const pb = (es, t, y0, st) => { if (st.done) return 0; if (yOf(es) <= 0) { st.done = 1; return 0; } return -1; };   // (b) full left until the car's centre is on the far lane's centre, then let go
const pc = (es, t) => (t < 1.5 ? -1 : 0);                                                                          // (c) full left held for 1.5 s, then let go

export function moveRuns(frac = [0.6, 1.0], ids = CAR_IDS) {
  const out = { a: [], b: [], c: [] };
  for (const id of ids) for (const f of frac) { out.a.push(run(id, f, pa)); out.b.push(run(id, f, pb)); out.c.push(run(id, f, pc)); }
  return out;
}
const best = (r) => Math.min(...r.tr.map((x) => Math.abs(x.y)));
const past = (r) => -Math.min(...r.tr.map((x) => x.y));      // metres past the far-left lane's centre, + = beyond it
const offRoad = (r) => r.tr.some((x) => !x.on);

export function moveChecks(check, R, expectN = 30) {
  const names = { a: "(a) full left, full counter-steer 0.25 s late after half way, then let go", b: "(b) full left until the car's centre is on the far lane's centre, then let go", c: "(c) full left held for 1.5 s, then let go" };
  for (const k of ["a", "b", "c"]) {
    const rs = R[k], n = rs.length, reach = rs.filter((r) => best(r) <= 0.5).length, off = rs.filter(offRoad).length, worst = Math.max(...rs.map(past)), w = rs.reduce((m, r) => (past(r) > past(m) ? r : m), rs[0]);
    check(n === expectN && reach === n, `LINE 1${k}, the case arose: ${reach} of ${n} runs of ${names[k]} reach within 0.5 m of the far-left lane's centre  [M, this run]`);
    check(off === 0, `LINE 1${k}: never off the paved road: ${off} of ${n} runs of ${names[k]} have a tick where onPaved fails (the worst: ${w.id} at ${(w.frac * 100).toFixed(0)}% of top)  [M, this run]`);
    console.log(`      worst overshoot past the far-left lane's centre, ${names[k]}: ${worst.toFixed(2)} m (${w.id}, ${(w.V * 3.6).toFixed(0)} km/h); best ${Math.min(...rs.map(past)).toFixed(2)} m  [M, this run]`);
    check(worst <= 1.0, `LINE 1${k}: the worst overshoot is at most 1.0 m [invented, for Jay]: ${worst.toFixed(2)} m`);
  }
}

/* LINE 2. Held full left from the right lane's centre until the car has gone `place` metres, then released; 15 cars x 2 speeds x 5 places. */
export function settleChecks(check, ids = CAR_IDS, places = [3, 4, 5, 6, 7], expectCars = 15) {
  let arose = 0, total = 0, slow = 0, unsettled = 0, strayed = 0, worstT = 0, minRatio = Infinity, endedOff = 0, worstEnd = 0;
  for (const id of ids) for (const f of [0.6, 1.0]) for (const place of places) {
    total++;
    const rel = {};
    const pol = (es, t, y0, st) => { if (st.rel) return 0; if (y0 - yOf(es) >= place) { st.rel = { t, y: yOf(es), vy: -vyOf(es) }; rel.x = st.rel; return 0; } return -1; };
    const r = run(id, f, pol, { seconds: 8 });
    const x = rel.x, vymax = VYMAX * CARS[id].grip / GRIP_REF;
    if (!x) { slow++; continue; }
    if (x.vy >= 0.9 * vymax) arose++;
    minRatio = Math.min(minRatio, x.vy / vymax);
    const laneRel = Math.round(x.y / LANE);
    const after = r.tr.filter((q) => q.t > x.t);
    const at45 = r.tr.find((q) => q.t >= x.t + SETTLE_BY - 1e-9);
    if (!at45 || Math.abs(at45.y - Math.round(at45.y / LANE) * LANE) > 0.3 || Math.abs(at45.vy) >= 0.2) endedOff++; else worstEnd = Math.max(worstEnd, Math.abs(at45.y - Math.round(at45.y / LANE) * LANE));
    const ok = (q) => Math.abs(q.y - Math.round(q.y / LANE) * LANE) <= 0.3 && Math.abs(q.vy) < 0.2;
    const k = after.findIndex(ok);
    if (k < 0 || after[k].t - x.t > 1.2 + 1e-9) { unsettled++; worstT = Math.max(worstT, k < 0 ? Infinity : after[k].t - x.t); continue; }
    worstT = Math.max(worstT, after[k].t - x.t);
    const hold = after.filter((q) => q.t >= after[k].t && q.t <= after[k].t + 2.0);
    if (!hold.every(ok)) { unsettled++; continue; }
    const fin = Math.round(after[after.length - 1].y / LANE);
    if (Math.abs(fin - laneRel) > 1) strayed++;
  }
  check(total === expectCars * 2 * places.length && arose === total && slow === 0, `LINE 2, the case arose: the car was moving sideways at least 0.9 x its VY_MAX (4.0 m/s x grip / 6.0) at the release in ${arose} of ${total} runs (the least ${(minRatio).toFixed(3)} of it; ${slow} never reached the place)  [M, this run]`);
  check(unsettled === 0, `LINE 2: settled within 1.2 s (off within 0.3 m of a lane centre, sideways speed under 0.2 m/s) and stays so for the next 2 s: ${total - unsettled - slow} of ${total} runs did; the slowest settled ${worstT.toFixed(2)} s after the release  [M, this run]`);
  check(endedOff === 0, `LINE 2, the lane is the target: ${SETTLE_BY} s after the release every one of the ${total} runs is within 0.3 m of a lane centre (the worst ${worstEnd.toFixed(3)} m) with sideways speed under 0.2 m/s  [M, this run; ${SETTLE_BY} s is an instrument bound, 1.2 s is Jay's and is the line above]`);
  check(strayed === 0, `LINE 2: it never settles more than one lane beyond the lane it was released in: ${strayed} of ${total} did  [M, this run]`);
}

/* LINE 3. The finger held at steer 0.5 and 1.0 for 2 s: the sideways speed is shaped steer x 4.0 x grip / 6.0 within 5% (over the last second), the nose asin(that / v) within 0.5 degree. */
export function heldChecks(check, ids = CAR_IDS, expectCars = 15) {
  let n = 0, speedBad = 0, noseBad = 0, worstS = 0, worstN = 0, worstA = 0, aOver = 0;
  for (const id of ids) for (const f of [0.6, 1.0]) for (const s of [0.5, 1.0]) {
    const r = run(id, f, () => -s, { seconds: 2 });
    const want = shape(s) * VYMAX * CARS[id].grip / GRIP_REF, V = r.V;
    n++;
    for (let i = 1; i < r.tr.length; i++) { const a = Math.abs(r.tr[i].vy - r.tr[i - 1].vy) / DT / (A_SET * CARS[id].grip); worstA = Math.max(worstA, a); if (a > 1.1) aOver++; }
    for (const q of r.tr.filter((q) => q.t >= 1.0)) {
      const e = Math.abs(-q.vy - want) / want, d = Math.abs((-q.psi - Math.asin(want / V)) * 180 / Math.PI);
      worstS = Math.max(worstS, e); worstN = Math.max(worstN, d);
      if (e > 0.05) speedBad++;
      if (d > 0.5) noseBad++;
    }
  }
  check(n === expectCars * 2 * 2 && worstS < 1, `LINE 3, the case arose: ${n} runs held the finger at 0.5 and 1.0 for 2 s on all 15 cars at 60% and 100% of top  [M, this run]`);
  check(speedBad === 0, `LINE 3: the sideways speed is the stated shaped steer x 4.0 x grip / 6.0 within 5% on every tick of the last second: worst ${(worstS * 100).toFixed(2)}%  [M, this run]`);
  check(aOver === 0, `LINE 3, the command's acceleration: the sideways speed never changes faster than 0.8 x the car's grip (m/s^2) [invented, for Jay] plus 10% for the loop's bends and the heading's own lag, in any of the ${n} runs: the worst is ${(worstA * 100).toFixed(1)}% of it  [M, this run]`);
  check(noseBad === 0, `LINE 3: the nose is asin(stated sideways speed / v) within 0.5 degree on every such tick: worst ${worstN.toFixed(3)} degrees  [M, this run]`);
}

/* LINE 4. The control: policy (b) under the old law's input line leaves the road in at least 25 of 30. */
export function controlChecks(check, ids = CAR_IDS, expectN = 30) {
  const rs = []; for (const id of ids) for (const f of [0.6, 1.0]) rs.push(run(id, f, pb, { old: true }));
  const off = rs.filter(offRoad).length, reach = rs.filter((r) => best(r) <= 0.5).length;
  check(rs.length === expectN && reach === expectN, `LINE 4, the case arose: ${reach} of ${expectN} runs of (b) under the OLD law reach within 0.5 m of the far-left lane's centre  [M, this run]`);
  console.log(`      the old law's (b): ${off} of ${expectN} leave the road; the worst ${Math.max(...rs.map(past)).toFixed(1)} m past the far-left lane's centre, the least ${Math.min(...rs.map(past)).toFixed(1)} m (the probe on 7e8fcef: 15.8 to 57.5 m)  [M, this run]`);
  check(off >= Math.ceil(expectN * 25 / 30), `LINE 4: the old law leaves the road in at least 25 of 30 runs of (b) (${Math.ceil(expectN * 25 / 30)} of ${expectN} here): ${off} (the instrument sees the defect)  [M, this run]`);
}

/* LINE 5. Untouched. */
export function untouchedChecks(check, { quick = false } = {}) {
  const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const hw = read("src/game/highway.js"), i = hw.indexOf("export function hwTick"), body = strip(hw.slice(i, hw.indexOf("\n}\n", i)));
  const line = body.match(/let me = stepDriver\([^\n]*\n/)?.[0] ?? "";
  check(i > 0 && line.length > 50, `the case arose: hwTick's source was found (${body.length} characters) and its stepDriver line read (${line.length} characters)`);
  check(/stepDriver\(\{ \.\.\.hs\.me, signal: inp\.signal \?\? null \}, \{ steer: inp\.steer \?\? 0, slider: inp\.slider \?\? 0, assist: ASSIST_LOW \}, hs\.world, DT\)/.test(line) && !/sidewa|strafe|shapeSteer/i.test(body), "LINE 5: hwTick sends the sim steer: inp.steer ?? 0, slider, assist: ASSIST_LOW and nothing else, and mentions no controller, side-step or shaped steer  [source text, comments removed, as at 7e8fcef]");
  const ends = strip(read("src/game/endless.js")), e0 = ends.indexOf("export function enTick"), tick = ends.slice(e0, ends.indexOf("\n}\n", e0));
  check(/assist: es\.car \? 0 : ASSIST_LOW/.test(tick) && !/strafe\b[^:]/.test(tick.replace(/strafe: 0/, "")), "LINE 5: Endless sends assist 0 where the run has a car and the lane assist where it has none, and sends no side-step  [source text, comments removed]");
  const hw2 = read("src/game/HighwayRun.js"), r2 = read("src/game/Game.jsx");
  check(!/sideways/i.test(hw.concat(hw2, r2)), "LINE 5: highway.js, HighwayRun.js and Game.jsx do not mention the sideways controller  [source text]");
  return import("./slice33-fp.mjs").then(({ fingerprints }) => {
    const gold = JSON.parse(read("tools/lib/slice33-golden.json")), now = fingerprints(quick ? [1] : [1, 2, 3, 4]);
    const keys = Object.keys(now);
    check(Object.keys(gold).length === 4 && keys.length >= 1, `the case arose: the golden holds four seeds and ${keys.length} ran`);
    check(keys.every((k) => now[k] === gold[k]), `LINE 5: Endless with no car (the reference car), the swimmer 60 s on seed${keys.length > 1 ? "s" : ""} ${keys.join(", ")}: the world's hash equals the one printed on 7e8fcef and on ee93b16, before the chain (tools/lib/slice33-golden.json)  [M, this run and both baselines]`);
  });
}

/* LINE 5c. The chain sees a lane change made under the new law: the lane tracker, fed the signal and the sim's own lane state tick by tick of a signalled two-lane move, counts two changes. */
export function chainSeesChecks(check) {
  let es = emptied(newEndless(2, { car: "fastback" })); const V = 0.6 * CARS.fastback.top;
  es = { ...es, me: { ...es.me, v: V } };
  const y0 = yOf(es), st = {}; let tr = newLaneTrack(), changes = [];
  for (let i = 0; i < Math.round(10 / DT); i++) {
    const t0 = es.world.t, signal = i * DT < 4 ? "left" : null;
    es = enTick({ ...es, end: null }, { steer: pb(es, i * DT, y0, st), slider: 0, signal });
    es = { ...es, me: { ...es.me, v: V } };
    const lane = laneState(es.me, es.world), ex = { k: es.me.k ?? 0, base: lane.leg?.base ?? lane.id, exit: es.me.s > lane.path.clearAt, pos: lane.pos, accel: !!lane.accel };
    const r = laneTrackStep(tr, { t0, t: es.world.t, signal, off: es.me.off ?? 0, lane: ex, near: () => false });
    tr = r.tr; if (r.change) changes.push(r.change);
  }
  check(yOf(es) < 0.5 && es.chainLog !== undefined, `the case arose: the signalled two-lane move ended ${(yOf(es)).toFixed(2)} m from the far-left lane's centre with the chain's state present  [M, this run]`);
  check(changes.length === 2 && changes.every((c) => c.dir === "left") && es.chainLog.filter((e) => e.kind === "lane").length === 2, `LINE 5: the chain's lane tracker counts the two lane changes of the move, both to the left (${changes.length} by a tracker fed from outside; ${es.chainLog.filter((e) => e.kind === "lane").length} in the run's own log)  [M, this run]`);
}

export async function sidewaysChecks(check, { quick = false } = {}) {
  /* quick: four cars at 100% for the move, two cars elsewhere, one seed of the fingerprint, with the expected counts scaled to match: for iterating and for the sabotage runs */
  const mv = quick ? ["hatch", "fastback", "sportsedan", "aero"] : CAR_IDS, two = quick ? ["fastback", "aero"] : CAR_IDS;
  const R = moveRuns(quick ? [1.0] : [0.6, 1.0], mv);
  moveChecks(check, R, mv.length * (quick ? 1 : 2));
  settleChecks(check, two, [3, 4, 5, 6, 7], two.length);
  heldChecks(check, two, two.length);
  controlChecks(check, two, two.length * 2);
  chainSeesChecks(check);
  await untouchedChecks(check, { quick });
}
export { createHash, A_SET, TAU_SETTLE };
