/* SLICE 33: RELEASE STOPS THE SLIDE (Endless). Run as tools/verify-sideways.mjs [--quick] (it was verify-endless section 20 until amendment 2).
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
import { lanesHere } from "../../src/game/sideways.js";   // the instrument only: where the box is (geometry), never a constant of the law

/* the release places, metres from the start in the right lane [instrument]: far enough in to have built its full sideways speed (the ramp takes v^2 / 2a = 0.278 grip m, 2.6 m for the Aero) and short enough of the far wall that the soft wall has not yet slowed it
   (it starts at 0.278 grip m from the outermost centre, 7.2 - 2.6 = 4.6 m in): the case-arose line below measures it, at 0.9 of the full speed */
const PLACES = [3, 3.4, 3.8, 4.2, 4.6];
/* AMENDMENT 2, EDGE RELEASES [instrument]: the five places above rarely put the stop point just inside a lane centre, which is where a car that turned back would turn back least and where a tick's rounding could flip the target. Three more runs per car
   and speed release when the stop point (the check's own: y - (vy x 0.1 s + vy^2 / (2 x 0.8 grip))) first falls to the middle lane's centre (3.6 m from the far-left centre) plus this much; the first tick at or under it lands up to half a metre
   short of it, so together they reach 0 to 0.5 m inside the centre. They release mid-ramp (the car is still gaining speed), so the 0.9 x VY_MAX line counts the five places only. */
const EDGE = [-0.02, -0.12, -0.22];
const SETTLE_BY = 4.5;   // s after the release by which the car must be in a lane at rest: an instrument bound for the lane TARGET line, not Jay's 1.2 s [instrument]
const GRIP_REF = 6.0, VYMAX = 4.0, TAU_SETTLE = 0.3, A_SET = 0.8;   // restated [invented, for Jay]; GRIP_REF is the sim's GRIP
const shape = (s) => 0.5 * s + 0.5 * s ** 3;
const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const live = (a) => a.kind !== "parked" && !a.parked;
const emptied = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => !live(a)) } });
const legOf = (es) => { const me = es.me, L = es.world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route]; return p ? L.legs[me.s > p.clearAt ? p.to : p.from] : null; };
/* metres from the far-left lane's centre, negative = further left (the lane's own index across the road, times the lane width) */
export const yOf = (es) => (es.me.off ?? 0) + (legOf(es)?.pos ?? legOf(es)?.lane ?? 0) * LANE;
export const vyOf = (es) => es.me.v * Math.sin(es.me.psi);

/* One run: Endless's own tick (the new law), or the old law's input line copied from 7e8fcef (shaped steer, the side-step, the lane assist) when `old`. The road is emptied and the speed pinned. */
export function run(id, frac, policy, { seconds = 14, old = false, seed = 2, v = null, start = null } = {}) {
  let es = emptied(newEndless(seed, { car: id }));
  const V = v ?? frac * CARS[id].top;
  es = { ...es, me: { ...es.me, v: V, ...(start ?? {}) } };
  const y0 = yOf(es), st = {}, tr = [];
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) {
    const steer = policy(es, i * DT, y0, st);
    if (old) {
      const sh = shapeSteer(steer), strafe = strafeEase(es.strafe ?? 0, strafeTarget(CARS[id], es.me.v, sh), DT);
      const me = stepDriver({ ...es.me, signal: null }, { steer: sh, slider: 0, assist: ASSIST_LOW, ...inputsOf(CARS[id], es.me.v), strafe }, es.world, DT);
      es = { ...es, me, world: withDriver(step(withDriver(es.world, me)), me), strafe };
    } else es = enTick({ ...es, end: null }, { steer, slider: 0 });
    es = { ...es, me: { ...es.me, v: V } };
    tr.push({ t: (i + 1) * DT, y: yOf(es), vy: vyOf(es), psi: es.me.psi, on: onPaved(es.world, es.me), box: !!lanesHere(es.world, es.me)?.inBox, lane: laneState(es.me, es.world), off: es.me.off, steer });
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
/* (c) full left held, then let go. AMENDMENT 1: the hold is 3.0 s, not 1.5 s [instrument]: at the soft wall's pace the lowest-grip car (the hatch, 3.17 m/s at full drag, 3.8 m/s^2 to stop) needs 0.83 s to build its speed, 1.44 s to cover the
   free stretch and about 0.3 s to come within 0.5 m of the far lane's centre, 2.6 s in all [D: from VY_MAX 4.0 x grip / 6.0 and A_SET 0.8, the ramp covering v^2 / 2a = 1.32 m and the wall's profile covering the last 1.32 m],
   and 1.5 s of full left covered less than two lanes for it (4 of 30 runs did not reach the far lane in the first build, [M, executor's run]). */
const pc = (es, t) => (t < 3.0 ? -1 : 0);
/* (d) AMENDMENT 1, the hold-on: full left held for 6 s and never let go. pd2 is its mirror: the car starts in the far-left lane (the run sets off to -7.2 m of its lane, the sim re-bases it as it crosses) and holds full RIGHT for 6 s. */
const pd = () => -1;
const pd2 = () => 1;

export function moveRuns(frac = [0.6, 1.0], ids = CAR_IDS) {
  const out = { a: [], b: [], c: [] };
  for (const id of ids) for (const f of frac) { out.a.push(run(id, f, pa)); out.b.push(run(id, f, pb)); out.c.push(run(id, f, pc)); }
  return out;
}
const best = (r) => Math.min(...r.tr.map((x) => Math.abs(x.y)));
const past = (r) => -Math.min(...r.tr.map((x) => x.y));      // metres past the far-left lane's centre, + = beyond it
const offRoad = (r) => r.tr.some((x) => !x.on);

export function moveChecks(check, R, expectN = 30) {
  const names = { a: "(a) full left, full counter-steer 0.25 s late after half way, then let go", b: "(b) full left until the car's centre is on the far lane's centre, then let go", c: "(c) full left held for 3.0 s, then let go" };
  for (const k of ["a", "b", "c"]) {
    const rs = R[k], n = rs.length, reach = rs.filter((r) => best(r) <= 0.5).length, off = rs.filter(offRoad).length, worst = Math.max(...rs.map(past)), w = rs.reduce((m, r) => (past(r) > past(m) ? r : m), rs[0]);
    check(n === expectN && reach === n, `LINE 1${k}, the case arose: ${reach} of ${n} runs of ${names[k]} reach within 0.5 m of the far-left lane's centre  [M, this run]`);
    check(off === 0, `LINE 1${k}: never off the paved road: ${off} of ${n} runs of ${names[k]} have a tick where onPaved fails (the worst: ${w.id} at ${(w.frac * 100).toFixed(0)}% of top)  [M, this run]`);
    console.log(`      worst overshoot past the far-left lane's centre, ${names[k]}: ${worst.toFixed(2)} m (${w.id}, ${(w.V * 3.6).toFixed(0)} km/h); best ${Math.min(...rs.map(past)).toFixed(2)} m  [M, this run]`);
    check(worst <= 1.0, `LINE 1${k}: the worst overshoot is at most 1.0 m [invented, for Jay]: ${worst.toFixed(2)} m`);
  }
}

/* LINE 1d. The hold-on (amendment 1; Jay, 10 December: "Soft wall at the edge"): holding the finger cannot take the car off the road, and does not carry it past the outermost lane's centre by more than 0.3 m [invented, for Jay].
   AMENDMENT 2, PART 4: the whole 6 s is read, through the intersection boxes the road has (the cut at the first box tick is gone): 'on the road' is onPaved, which is true inside a box by construction, so the wall is read there by the car's
   own lateral position, past() below, on every tick. */
export function holdChecks(check, ids = CAR_IDS, speeds = [0.6, 1.0]) {
  const hiY = 7.2;   // the outermost (right) lane's centre from the far-left centre: the road has three lanes here, the start is the right lane (y0 = 7.2 is printed by every run)
  for (const [name, pol, secs, edge, sign] of [["full left from the near lane, held 6 s", pd, 6, 0, -1], ["the mirror: full right from the far-left lane, held 6 s", pd2, 6, hiY, 1]]) {
    const rs = []; for (const id of ids) for (const f of speeds) rs.push(run(id, f, pol, { seconds: secs, start: sign > 0 ? { off: -hiY } : null }));
    const n = rs.length, atEdge = (r) => Math.min(...r.tr.map((q) => Math.abs(q.y - edge))), past = (r) => Math.max(...r.tr.map((q) => sign * (q.y - edge)));
    const reach = rs.filter((r) => atEdge(r) <= 0.3).length, off = rs.filter((r) => r.tr.some((q) => !q.on)), worst = rs.reduce((m, r) => (past(r) > past(m) ? r : m), rs[0]);
    const boxed = rs.filter((r) => r.tr.some((q) => q.box)), boxOff = boxed.filter((r) => r.tr.some((q) => !q.on)), boxPast = boxed.length ? Math.max(...boxed.map((r) => Math.max(...r.tr.filter((q) => q.box).map((q) => sign * (q.y - edge))))) : NaN;
    check(Math.abs(rs[0].y0 - (sign < 0 ? hiY : 0)) < 0.01 && reach === n, `LINE 1d, the case arose: ${reach} of ${n} runs of ${name} reach within 0.3 m of the outermost lane's centre  [M, this run]`);
    check(boxed.length >= 1, `LINE 1d, through a box, the case arose: ${boxed.length} of ${n} runs of ${name} were inside an intersection's box on some tick of the 6 s with the finger held  [M, this run]`);
    check(off.length === 0, `LINE 1d: never off the paved road, boxes included: ${off.length} of ${n} runs of ${name} have a tick where onPaved fails${off.length ? " (cars: " + [...new Set(off.map((r) => r.id))].join(", ") + ")" : ""}  [M, this run]`);
    console.log(`      worst point past the outermost lane's centre, ${name}: ${past(worst).toFixed(3)} m (${worst.id}, ${(worst.V * 3.6).toFixed(0)} km/h); inside a box ${boxPast.toFixed(3)} m; ${boxOff.length} of the ${boxed.length} runs through a box left the road  [M, this run]`);
    check(past(worst) <= 0.3, `LINE 1d: the worst, through the boxes too, is at most 0.3 m past the outermost centre [invented, for Jay]: ${past(worst).toFixed(3)} m`);
  }
}

/* LINE 2. Held full left from the right lane's centre until the car has gone `place` metres, then released; 15 cars x 2 speeds x 5 places.
   AMENDMENT 2 (Jay, 10 December: "Carry on to next lane"): letting go never turns the car back. The expected lane is the first lane centre at or beyond the stop point at the release, in the direction of travel, stated here: the stop point is
   y - (vy x 0.1 s + vy^2 / (2 x 0.8 grip)) [D: the heading loop trails the command by about two ticks, 0.1 s; the stop at 0.8 grip as the law's], clamped to the leftmost lane. The time bar is the least time to cover the run's own distance to
   that lane (start at vy0, accelerate and brake at 0.8 grip, speed capped at 4.0 x grip / 6.0, end at rest) plus 0.7 s for the approach tail [D: SETTLE_TAU 0.3 x ln(2 m / 0.3 m) = 0.57 s, rounded up]. */
export const minTime = (D, v0, vmax, a) => {
  const vp = Math.sqrt(a * D + (v0 * v0) / 2);   // the peak speed of a bang-bang from v0 over D ending at rest [D: (vp^2 - v0^2) / 2a + vp^2 / 2a = D]
  if (vp <= vmax) return (vp - v0) / a + vp / a;
  const d1 = (vmax * vmax - v0 * v0) / (2 * a), d3 = (vmax * vmax) / (2 * a);
  return (vmax - v0) / a + Math.max(0, D - d1 - d3) / vmax + vmax / a;
};
export function settleChecks(check, ids = CAR_IDS, places = PLACES, expectCars = 15) {
  let arose = 0, total = 0, slow = 0, over = 0, notHeld = 0, strayed = 0, minRatio = Infinity, endedOff = 0, worstEnd = 0, never = 0, wrongLane = 0, carried = 0, notNearest = 0, backWorst = 0, backBad = 0, rev = 0, overshoot = 0;
  let worst = null;
  const per = {};
  let standard = 0, justInside = 0;
  for (const id of ids) for (const f of [0.6, 1.0]) for (const spec of [...places.map((place) => ({ place })), ...EDGE.map((edge) => ({ edge }))]) {
    total++;
    const rel = {}, a0 = A_SET * CARS[id].grip;
    const pol = (es, t, y0, st) => {
      if (st.rel) return 0;
      const y = yOf(es), vy = -vyOf(es);
      if (spec.place != null ? y0 - y >= spec.place : vy > 0.5 && y - (vy * 0.1 + vy * vy / (2 * a0)) <= LANE + spec.edge) { st.rel = { t, y, vy }; rel.x = st.rel; return 0; }
      return -1;
    };
    const r = run(id, f, pol, { seconds: 8 });
    const x = rel.x, vymax = VYMAX * CARS[id].grip / GRIP_REF, aSet = A_SET * CARS[id].grip;
    if (!x) { slow++; continue; }
    if (spec.place != null) { standard++; if (x.vy >= 0.9 * vymax) arose++; minRatio = Math.min(minRatio, x.vy / vymax); }
    { const sY = x.y - (x.vy * 0.1 + x.vy * x.vy / (2 * aSet)), c = LANE; if (c - sY > 0 && c - sY <= 0.4 && x.y > c) justInside++; }   // the middle lane's centre lay up to 0.4 m inside the stopping distance
    const stopY = x.y - (x.vy * 0.1 + x.vy * x.vy / (2 * aSet)), tgt = Math.max(0, Math.floor(stopY / LANE + 1e-9)), near = Math.max(0, Math.round(stopY / LANE));
    const ahead = Math.max(0, Math.floor(x.y / LANE + 1e-9));   // the first lane centre ahead of the car
    if (tgt < ahead) carried++;                 // a centre lay inside the stopping distance and the car had to carry on past it
    const after = r.tr.filter((q) => q.t > x.t);
    const at45 = r.tr.find((q) => q.t >= x.t + SETTLE_BY - 1e-9);
    if (!at45 || Math.abs(at45.y - Math.round(at45.y / LANE) * LANE) > 0.3 || Math.abs(at45.vy) >= 0.2) endedOff++; else worstEnd = Math.max(worstEnd, Math.abs(at45.y - Math.round(at45.y / LANE) * LANE));
    const ok = (q) => Math.abs(q.y - Math.round(q.y / LANE) * LANE) <= 0.3 && Math.abs(q.vy) < 0.2;
    const k = after.findIndex(ok), kStop = after.findIndex((q) => -q.vy < 0.2);   // the sideways speed in the direction it was going, first under 0.2 m/s
    const D = x.y - tgt * LANE, minT = minTime(D, x.vy, vymax, aSet), bound = minT + 0.7;
    const tStop = kStop < 0 ? Infinity : after[kStop].t - x.t, tSet = k < 0 ? Infinity : after[k].t - x.t;
    const P = (per[id] ??= { n: 0, tStop: 0, tAfter: 0, tSet: 0, excess: -Infinity, over: 0 });
    P.n++; P.tStop = Math.max(P.tStop, tStop); P.tAfter = Math.max(P.tAfter, tSet - tStop); P.tSet = Math.max(P.tSet, tSet); P.excess = Math.max(P.excess, tSet - bound);
    if (!worst || tSet - bound > worst.ex) worst = { ex: tSet - bound, id, f, spec: spec.place != null ? `place ${spec.place} m` : `edge ${spec.edge}`, vy0: x.vy, D, vmax: vymax, aSet, minT, bound, tSet, tgt, stopY, y: x.y };
    if (k < 0) never++;
    if (after.some((q) => -q.vy < -0.2)) rev++;   // the car's sideways speed turned the other way after the release
    const fy = after[after.length - 1].y, furthest = Math.min(...after.map((q) => q.y)), back = fy - furthest;   // the furthest point reached (leftmost) against where it settled
    backWorst = Math.max(backWorst, back); if (back > 0.1) backBad++;
    if (Math.round(fy / LANE) !== near) notNearest++;
    if (Math.round(fy / LANE) !== tgt) wrongLane++;
    if (!(tSet <= bound + 1e-9)) { over++; P.over++; continue; }
    const hold = after.filter((q) => q.t >= after[k].t && q.t <= after[k].t + 2.0);
    if (!hold.every(ok)) { notHeld++; continue; }
    if (Math.round(fy / LANE) - near < -1) strayed++;   // RESTATED, amendment 2: one lane beyond the lane the old law would have chosen (the nearest to the stop point), not beyond the lane it was released in: the second needs the finger to stop short of where the car goes (see line 3)
    overshoot = Math.max(overshoot, back);
  }
  check(total === expectCars * 2 * (places.length + EDGE.length) && arose === standard && standard === expectCars * 2 * places.length && slow === 0, `LINE 2, the case arose: the car was moving sideways at least 0.9 x its VY_MAX (4.0 m/s x grip / 6.0) at the release in ${arose} of the ${standard} runs released at the five places (and ${total - standard} more released by the stop point, mid-ramp) (the least ${(minRatio).toFixed(3)} of it; ${slow} never reached the place)  [M, this run]`);
  for (const [id, P] of Object.entries(per)) console.log(`      ${id.padEnd(11)} sideways stop ${P.tStop.toFixed(2)} s (worst of ${P.n}), then to within 0.3 m of a lane at under 0.2 m/s ${P.tAfter.toFixed(2)} s more, settled ${P.tSet.toFixed(2)} s after the release; the most over the bar: ${P.excess.toFixed(2)} s; runs over the bar: ${P.over} of ${P.n}  [M, this run]`);
  if (worst) console.log(`      the worst run against its bar: ${worst.id} at ${(worst.f * 100).toFixed(0)}%, released (${worst.spec}) at y ${worst.y.toFixed(2)} m with vy0 ${worst.vy0.toFixed(2)} m/s: stop point ${worst.stopY.toFixed(2)} m, target lane ${worst.tgt} (${(worst.tgt * LANE).toFixed(1)} m), D ${worst.D.toFixed(2)} m, vmax ${worst.vmax.toFixed(2)} m/s, aSet ${worst.aSet.toFixed(2)} m/s^2: least time ${worst.minT.toFixed(2)} s, bar ${worst.bound.toFixed(2)} s, settled at ${worst.tSet.toFixed(2)} s (${worst.ex >= 0 ? "+" : ""}${worst.ex.toFixed(2)} s)  [M, this run; D: the formula]`);
  check(never === 0 && over === 0, `LINE 2: settled (off within 0.3 m of a lane centre, sideways speed under 0.2 m/s) within the least time to cover the run's own distance to its target lane at 0.8 grip, speed capped at VY_MAX, plus 0.7 s [D: amendment 2]: ${total - over - slow} of ${total} runs did, ${never} never did  [M, this run]`);
  check(notHeld === 0, `LINE 2: and, where it settled in time, stays so for the next 2 s: ${notHeld} runs did not  [M, this run]`);
  check(endedOff === 0, `LINE 2, the lane is the target: ${SETTLE_BY} s after the release every one of the ${total} runs is within 0.3 m of a lane centre (the worst ${worstEnd.toFixed(3)} m) with sideways speed under 0.2 m/s  [M, this run; ${SETTLE_BY} s is an instrument bound]`);
  check(strayed === 0, `LINE 2 (restated, amendment 2: "it may land up to one lane further than the player meant"): it never settles more than one lane beyond the lane nearest to the stop point at the release (the lane the old law chose): ${strayed} of ${total} did  [M, this run]`);
  /* AMENDMENT 2, the two new lines. The case arose first: in how many runs the nearest lane centre lay inside the stopping distance, so that the old law (the nearest centre to the stop point) would have turned the car back. */
  check(carried >= 1 && justInside >= 1, `LINE 2, the case arose for 'never travels back': in ${carried} of ${total} runs a lane centre lay inside the stopping distance (${justInside} of them by at most 0.4 m: the runs a turn back of under 0.4 m would show in) at the release and the car had to carry on past it; ${notNearest} of ${total} settled one lane further than the nearest to the stop point (the old law's lane); ${rev} turned their sideways speed back by more than 0.2 m/s  [M, this run]`);
  check(backBad === 0, `LINE 2: the car never travels back: the furthest point reached less the settled point is at most 0.1 m [invented, for Jay] in all ${total} runs: the worst ${backWorst.toFixed(3)} m (${backBad} over)  [M, this run]`);
  check(wrongLane === 0, `LINE 2: and never more than one lane further: the settled lane is the first centre at or beyond the stop point at the release (stated above), never the one after it: ${wrongLane} of ${total} settled elsewhere  [M, this run]`);
}

/* LINE 3. The finger held at steer 0.5 and 1.0 for 2 s: the sideways speed is shaped steer x 4.0 x grip / 6.0 within 5% (over the last second), the nose asin(that / v) within 0.5 degree. */
export function heldChecks(check, ids = CAR_IDS, expectCars = 15) {
  let n = 0, speedBad = 0, noseBad = 0, worstS = 0, worstN = 0, worstA = 0, aOver = 0, fewest = Infinity;
  for (const id of ids) for (const f of [0.6, 1.0]) for (const s of [0.5, 1.0]) {
    const r = run(id, f, () => -s, { seconds: 2 });
    const want = shape(s) * VYMAX * CARS[id].grip / GRIP_REF, V = r.V, aSet = A_SET * CARS[id].grip;
    n++;
    for (let i = 1; i < r.tr.length; i++) { const a = Math.abs(r.tr[i].vy - r.tr[i - 1].vy) / DT / aSet; worstA = Math.max(worstA, a); if (a > 1.1) aOver++; }
    /* AMENDMENT 1: the soft wall slows the car in the last 0.278 grip m before the far lane, so the steady state is read after the ramp (want / aSet) plus 0.15 s for the heading loop [instrument: a first-order lag of 0.1 s is under 5% of a 6 m/s step after 0.15 s],
       and before the wall's profile begins (the distance still to go to the far centre, 7.2 m, less want^2 / 2 aSet and 0.1 m) */
    const win = r.tr.filter((q) => q.t >= want / aSet + 0.15 && r.y0 - q.y <= 7.2 - want * want / (2 * aSet) - 0.1);
    fewest = Math.min(fewest, win.length);
    for (const q of win) {
      const e = Math.abs(-q.vy - want) / want, d = Math.abs((-q.psi - Math.asin(want / V)) * 180 / Math.PI);
      worstS = Math.max(worstS, e); worstN = Math.max(worstN, d);
      if (e > 0.05) speedBad++;
      if (d > 0.5) noseBad++;
    }
  }
  check(n === expectCars * 2 * 2 && fewest >= 3, `LINE 3, the case arose: ${n} runs held the finger at 0.5 and 1.0 for 2 s on the cars at 60% and 100% of top, each with at least 3 steady ticks before the soft wall (the fewest ${fewest})  [M, this run]`);
  check(speedBad === 0, `LINE 3: the sideways speed is the stated shaped steer x 4.0 x grip / 6.0 within 5% on every steady tick: worst ${(worstS * 100).toFixed(2)}%  [M, this run]`);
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
  settleChecks(check, two, PLACES, two.length);
  heldChecks(check, two, two.length);
  holdChecks(check, two, quick ? [1.0] : [0.6, 1.0]);
  controlChecks(check, two, two.length * 2);
  chainSeesChecks(check);
  await untouchedChecks(check, { quick });
}
export { createHash, A_SET, TAU_SETTLE };
