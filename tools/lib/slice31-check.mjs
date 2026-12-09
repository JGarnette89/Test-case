/* =====================================================================
   SLICE 31 (WORK-game-slice31; Jay, 9 December 2026: "using their signals correctly when changing lanes/passing ... shows another level of prediction and quick hands to signal in advance at 140kmh"): THE CHAIN. Near misses and signalled
   lane changes add links to ONE chain, the multiplier is on the score, a quiet stretch ends it. Run from verify-endless section 19; alone: `node tools/lib/slice31-run.mjs [--quick]`.
   Every negative line has its case-arose line directly above it (CLAUDE.md item 3). Every number is marked [M] (a run printed it), [D], [invented, for Jay], [Jay] or [instrument].
   THE EXPECTATIONS ARE RESTATED HERE, not read from src/game/chain.js: the spec's numbers are literals below (LEAD_OK 1 s, LEAD_GOOD 2 s, 1 and 2 links, 60 m, 1.0 m, 15 km/h, 0.1 a link, x5, 12 s). Jay tunes CHAIN by feel; a tuned number fails
   the line that states it, on purpose, and the expectation is updated with it.
   The tracker is driven two ways: with STATED SAMPLES (pure; the boundaries of the tiers need leads of 0.99 and 1.99 s that no 0.05 s tick can make), and on the REAL SIM, scripted (a restated lane-keeping law holds the Fastback at 90% of its top
   with the speed pinned and no contact judged, as tools/lib/endless-drive.mjs runPinned does, so a scripted move cannot be ended by a car it never looked at) and unscripted (the swimmer through enTick itself).
   The independent restatements: a lane change from locate.js (the car's pose asked of the world, not the route's bookkeeping); the move start from the logged offsets; the passes and their gaps from the logged poses, the gap by sampling both
   boundaries every 5 cm (chain.js uses corners against edges); the multiplier and the score from the logged links.
   ===================================================================== */
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CARS, CAR_IDS, OLD_BEST_KEYS, scoreKeyOf, bestKeyOf, inputsOf, dropOldBests } from "../../src/game/cars.js";
import { newEndless, enTick, betterBest, BEST_KEY } from "../../src/game/endless.js";
import { CHAIN, newLaneTrack, laneTrackStep, passTrackStep, chainStep, newChain, scoreStep, chainObserve, linkFor, pointsText } from "../../src/game/chain.js";
import { laneState, ASSIST_LOW } from "../../src/game/highway.js";
import { swimmer, runEndless } from "./endless-drive.mjs";
import { stepDriver, withDriver } from "../../src/sim/drive.js";
import { poseOf, step, DT } from "../../src/sim/crossing.js";
import { locate } from "../../src/sim/locate.js";
import { poseOnGraph } from "../../src/sim/graph.js";
import { yawRateFor } from "../../src/sim/player.js";
import { LC_TIME } from "../../src/sim/lanechange.js";
import { LANE } from "../../src/map/format.js";
import { timeOf } from "../../src/game/daynight.js";

const KMH = 3.6, FAST = CARS.fastback;
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
const live = (a) => !a.player && !a.shadow && !a.shadowOf && !a.parked && !a.offLane;

/* ------------------------------------------------------------------ the recorded run */

/* One step of the PINNED harness: the sim's own driver step with the car's inputs and the speed held at frac x top, the world stepped, contact not judged, the chain observed as enTick does (chain.js chainObserve). [instrument] */
function pinnedStep(frac) {
  return (es, inp) => {
    let me = stepDriver({ ...es.me, signal: inp.signal ?? null }, { steer: inp.steer, slider: inp.slider ?? 0, assist: ASSIST_LOW, ...inputsOf(FAST, es.me.v ?? 0) }, es.world, DT);
    me = { ...me, v: frac * FAST.top };
    const world = step(withDriver(es.world, me));
    return { ...es, me, world, ...chainObserve(es, { me, world, inp, t0: es.world.t, end: false, dm: me.v * DT }) };
  };
}
const REAL = (es, inp) => enTick(es, inp);

/* A boundary sampled every 5 cm, for the independent gap [instrument: it reads up to 2.5 cm long]. */
const boundary = (c) => { const out = []; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05)); for (let j = 0; j < n; j++) out.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n }); } return out; };
const cornersOfPose = (p) => { const a = (p.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), hl = p.length / 2, hw = p.width / 2; return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => ({ x: p.x + c * hl * u - s * hw * v, y: p.y + s * hl * u + c * hw * v })); };
const bruteGap = (pa, pb) => { const A = boundary(cornersOfPose(pa)), B = boundary(cornersOfPose(pb)); let d = Infinity; for (const p of A) for (const q of B) { const e = (p.x - q.x) ** 2 + (p.y - q.y) ** 2; if (e < d) d = e; } return Math.sqrt(d); };

/* Runs `ticks` of `stepFn` under `policy`, recording per tick what the independent restatements read. */
function record(es0, stepFn, policy, ticks) {
  let es = es0;
  const trace = [];
  for (let i = 0; i < ticks && !es.end; i++) {
    const inp = policy(es), t0 = es.world.t;
    es = stepFn(es, inp);
    const w = es.world, me = es.me, mp = poseOf(w, me), ls = laneState(me, w), loc = locate(w.course, { x: mp.x, y: mp.y, z: mp.z ?? 0, heading: mp.rot });
    const h = (mp.rot * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h);
    let minDist = Infinity;
    const near40 = [];
    for (const a of w.actors) {
      if (!live(a)) continue;
      const p = poseOf(w, a), dx = p.x - mp.x, dy = p.y - mp.y, d = Math.hypot(dx, dy);
      minDist = Math.min(minDist, d);
      if (d > 40 || Math.abs((((p.rot - mp.rot) % 360) + 540) % 360 - 180) > 60) continue;
      const along = dx * fx + dy * fy, H = (mp.length + p.length) / 2;
      near40.push({ id: a.id, a: along, H, dv: (me.v ?? 0) - (a.v ?? 0), gap: Math.abs(along) <= H + 8 ? bruteGap(mp, p) : null });
    }
    trace.push({ t: w.t, t0, sent: inp.signal ?? null, off: me.off ?? 0, lane: { k: me.k ?? 0, base: ls.leg?.base ?? ls.id, exit: me.s > ls.path.clearAt, pos: ls.pos, accel: !!ls.accel },
      located: loc ? { k: loc.k, part: loc.part, base: loc.leg.split("#")[0], idx: loc.leg.split("#")[1] } : null, minDist, near40, dm: me.v * DT, mult: es.chain.mult, links: es.chain.links, score: es.score });
  }
  return { es, trace };
}

/* THE INDEPENDENT READINGS of a trace ---------------------------------- */
/* Lane changes from the car's pose asked of the world: consecutive ticks both on a lane of the same node, side and road, the lane's index different, neither an acceleration lane ("A0": along its taper locate.js finds the car in it and in the carriageway lane beside it by turns, 4 times in 9 s on one run [M, tools/scratch/s31/probe3.mjs], so the pose cannot say; and it is not a lane of the carriageway). */
function posedChanges(trace) {
  const out = [];
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1].located, b = trace[i].located;
    const ix = (q) => (/^A/.test(q.idx) ? String(q.idx.length > 1 ? 2 : 2) : q.idx);   // the third lane of these roads is where locate.js names the acceleration lane "A0": the sim's layout numbers it 2 (probe4: laneState pos 2 of 3, accel false), so it is read as lane 2
    if (a && b && a.k === b.k && a.base === b.base && ix(a) !== ix(b)) out.push({ i, t: trace[i].t });
  }
  return out;
}
/* The move start of a change at tick i, from the logged offsets: the last tick before it at which |off| <= 0.4, or null. */
function moveStartOf(trace, i, lo = 0) { for (let j = i - 1; j >= lo; j--) if (Math.abs(trace[j].off) <= 0.4) return j; return null; }
/* The lead of a change at tick i in direction dir: from the start of the signal run in that direction that is still running at the move start, to the move start's time. */
function leadOf(trace, i, dir) {
  const m = moveStartOf(trace, i);
  if (m == null || trace[m].sent !== dir) return { m, lead: null };
  let j = m;
  while (j > 0 && trace[j - 1].sent === dir) j--;
  return { m, lead: trace[m].t - trace[j].t0 };
}
const tierOf = (lead) => (lead == null ? 0 : lead >= 2 - 1e-6 ? 2 : lead >= 1 - 1e-6 ? 1 : 0);   // links, restated: 2 s and more is 2, 1 s up to 2 s is 1
/* The passes, from the logged poses: behind a car's rear (centres more than half the lengths apart along the player's heading), then past its front, the gap the least over the last behind tick to the first past tick. */
function posedPasses(trace) {
  const per = new Map();
  trace.forEach((s, i) => { for (const c of s.near40) { if (!per.has(c.id)) per.set(c.id, []); per.get(c.id).push({ i, t: s.t, ...c }); } });
  const out = [];
  for (const [id, rows] of per) {
    let from = -1, closing = null;
    for (let r = 0; r < rows.length; r++) {
      if (r > 0 && rows[r].i !== rows[r - 1].i + 1) { from = -1; closing = null; }   // out of range between: no pass is followed across it
      const q = rows[r];
      if (q.a > q.H) { from = r; closing = null; continue; }
      if (from < 0) continue;
      closing ??= q.dv;
      if (q.a < -q.H) {
        const gaps = rows.slice(from, r + 1).map((x) => x.gap);
        out.push({ id, t: q.t, gap: gaps.some((g) => g == null) ? null : Math.min(...gaps), closing });
        from = -1; closing = null;
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ the scripted driver */
/* A lane move on the real sim, as the swimmer makes one (the same lane-keeping law, restated; the lateral target eased over the sim's own LC_TIME), with the signal as the plan says: { dir (-1 left, +1 right), sigAt, sigUntil, moveAt, signalDir }
   in seconds from the run's start; `signalDir` the side the stalk is put to (the wrong one for the wrong-direction case). [instrument] */
function scripted(plan) {
  let ei = 0, pos0 = null, accel0 = null;
  return (es) => {
    const { me, world } = es, t = world.t - es.t0, lane = laneState(me, world);
    pos0 ??= lane.pos; accel0 ??= lane.accel;
    const sd = plan.signalDir ?? (plan.dir < 0 ? "left" : "right");
    const signal = plan.sigAt != null && t >= plan.sigAt && t < (plan.sigUntil ?? Infinity) ? sd : null;
    let lateral = 0;
    if (t >= plan.moveAt) lateral = plan.dir * LANE * (smooth((t - plan.moveAt) / LC_TIME) - (lane.pos !== pos0 || lane.accel !== accel0 ? 1 : 0));
    const WN = 0.7, ZETA = 0.9, wmax = Math.max(0.02, yawRateFor(1, Math.max(me.v, 5))), kd = (2 * ZETA * WN) / wmax, kp = (WN * WN) / (wmax * Math.max(me.v, 5));
    const h0 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0, h1 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s + 15).rot ?? h0;
    const kappa = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 15, err = (me.off ?? 0) - lateral;
    ei = Math.max(-2, Math.min(2, ei + err * DT));
    return { steer: Math.max(-1, Math.min(1, (kappa * Math.max(me.v, 5)) / wmax - err * kp - ei * kp * WN * 0.3 - (me.psi ?? 0) * kd)), slider: 0, signal };
  };
}
/* The side a scripted move goes: toward a lane that is on the carriageway. */
function dirFor(es) { const l = laneState(es.me, es.world); return l.pos > 0 && !l.accel ? -1 : 1; }
/* `lastAhead`: the chain was last extended this many seconds after the run's first tick, so a move 12 s in finds it live and not just run out (QUIET is 12 s; the pinned move's re-base falls 12.05 s in, and at 12.05 s the chain had lapsed on the seeds with no pass in between [M, this run]) */
const liveChain = (es, links = 6, lastAhead = 0) => ({ ...es, chain: { links, mult: Math.min(5, 1 + 0.1 * links), lastAt: es.world.t + lastAhead, best: Math.min(5, 1 + 0.1 * links) } });
const emptied = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => !live(a)) } });

/* The samples for a STATED lane change: a signal sent from `sigAt`, the car centred until `moveAt` (the last centred tick), then moving out and re-based into the next lane. Times in seconds on a 0.05 grid shifted by `phi` so a lead of 0.99 or 1.99 is exact. */
function stated({ sigAt = 10, lead, dir = "right", signalDir = dir, cancelAt = null, traffic = true, cfg }) {
  let tr = newLaneTrack(), change = null;
  const lane0 = { k: 0, base: "b", exit: false, pos: 1, accel: false }, lane1 = { ...lane0, pos: dir === "right" ? 2 : 0 };
  const feed = (s) => { const r = laneTrackStep(tr, { near: () => traffic, ...s }, cfg); tr = r.tr; if (r.change) change = r.change; };
  const moveAt = sigAt + lead;
  const ticks = [];
  for (let t = 9; t < moveAt - 1e-9; t += 0.05) ticks.push(t + 0.05);
  const centred = ticks.filter((t) => t < moveAt - 0.05 + 1e-9);
  for (const t of centred) feed({ t0: t - 0.05, t, signal: sig(t - 0.05), off: 0.1, lane: lane0 });
  function sig(t0) { if (cancelAt != null && t0 >= cancelAt - 1e-9) return null; return t0 >= sigAt - 1e-9 && signalDir ? signalDir : null; }
  feed({ t0: moveAt - 0.05, t: moveAt, signal: sig(moveAt - 0.05), off: 0.39, lane: lane0 });   // the last centred tick: 0.39 m, inside the bar
  for (const [k, off] of [[1, 0.6], [2, 1.2], [3, 1.7]]) feed({ t0: moveAt + 0.05 * (k - 1), t: moveAt + 0.05 * k, signal: sig(moveAt + 0.05 * (k - 1)), off, lane: lane0 });
  feed({ t0: moveAt + 0.15, t: moveAt + 0.2, signal: sig(moveAt + 0.15), off: dir === "right" ? -1.75 : 1.75, lane: lane1 });
  return change;
}

/* ------------------------------------------------------------------ the checks */
export async function chainChecks(check, { quick = false } = {}) {
  const SEEDS = quick ? [1, 2, 3] : [1, 2, 3, 4, 5, 6], SECS = quick ? 90 : 120;

  /* ---- 19.1 the lead tiers ---- */
  console.log("  19.1 THE LEAD TIERS: a signal 1 s ahead is one link, 2 s or more is two, under 1 s none, and a signal that is wrong, absent or cancelled before the move none");
  const C = CHAIN;
  check(C.LEAD_OK === 1 && C.LEAD_GOOD === 2 && C.LINK_OK === 1 && C.LINK_GOOD === 2 && C.NEAR_TRAFFIC === 60 && C.MOVE_OFF === 0.4 && C.NEAR_GAP === 1 && Math.abs(C.NEAR_CLOSING - 15 / 3.6) < 1e-12 && C.MULT_PER === 0.1 && C.MULT_MAX === 5 && C.QUIET === 12, "CHAIN holds the spec's numbers: 1 s and 2 s leads, 1 and 2 links, 60 m, 0.4 m, 1.0 m, 15 km/h, 0.1 a link, x5, 12 s  [invented, for Jay: the spec's; this line is the record of them, and a number Jay tunes changes it]");
  const table = [[0.5, 0], [0.99, 0], [1.0, 1], [1.5, 1], [1.99, 1], [2.0, 2], [3.0, 2]];
  const got = table.map(([lead]) => stated({ lead })), ours = got.map((c) => c?.links);
  console.log(`        signalled right at 10 s, the last centred tick at 10 + lead, traffic near: leads ${table.map((r) => r[0]).join(", ")} s give links ${ours.join(", ")}  [M, this run]`);
  check(got.every((c) => c && c.dir === "right" && c.traffic) && got.every((c, i) => Math.abs(c.lead - table[i][0]) < 1e-6), `the case arose: a lane change was counted in all ${got.length} stated sequences, to the right, each with the lead it was built with (to 1e-6 s)  [M, this run]`);
  check(table.every(([, want], i) => ours[i] === want), `every lead gives the stated links: ${table.map(([l, w]) => `${l} s -> ${w}`).join(", ")}  [stated in the check; the 2.0 s the rule in CLAUDE.md, the tiering Jay's]`);
  const left = stated({ lead: 2.5, dir: "left" });
  check(left?.dir === "left" && left.links === 2, `a good signal to the left gives two links as one to the right does: ${left?.links}  [M, this run]`);
  const wrong = stated({ lead: 3, dir: "right", signalDir: "left" }), none = stated({ lead: 3, signalDir: null }), cancelled = stated({ lead: 3, cancelAt: 10 + 2.5 }), after = stated({ lead: 3, cancelAt: 10 + 3.1 });
  check([wrong, none, cancelled, after].every((c) => c && c.traffic && c.dir === "right"), "the case arose: the wrong-direction, no-signal and cancelled-before-the-move changes each happened, in traffic, and were detected as changes");
  check(wrong.links === 0 && wrong.lead == null && none.links === 0 && none.lead == null && cancelled.links === 0 && cancelled.lead == null, `a signal in the wrong direction, none, and one cancelled before the move (on 2.5 s of 3) each add nothing: links ${wrong.links}, ${none.links}, ${cancelled.links}  [stated in the check]`);
  check(after.links === 2 && Math.abs(after.lead - 3) < 1e-6, `and a signal still on at the move's start counts even if cancelled after it (the spec: "the signal must still be on at that moment"): ${after.links} links, lead ${after.lead?.toFixed(2)} s  [M, this run]`);
  const unsig = stated({ lead: 3, signalDir: null, traffic: true });
  let ch = chainStep({ links: 6, mult: 1.6, lastAt: 10, best: 1.6 }, unsig.links, 12);
  check(unsig.links === 0 && ch.links === 6 && ch.lastAt === 10, `an unsignalled change adds no link and leaves the chain as it was (6 links, the clock at 10 s): ${ch.links} links, clock ${ch.lastAt}  [stated in the check]`);

  /* ---- 19.2 the move start, and the real sim ---- */
  console.log("  19.2 THE MOVE START: on the real sim, the last tick within 0.4 m of the old lane's centre, against the logged offsets");
  const cases = [];
  for (const seed of SEEDS) for (const [lead, sig] of [[-0.4, true], [0.2, true], [1.0, true], [3.0, true], [null, false]]) {
    const es0 = liveChain(newEndless(seed, { car: "fastback" }), 6, 6), dir = dirFor(es0), moveAt = 8;   // `lead`: the signal goes on this long before the car starts to move off (negative: after); the lead the rules read is longer, by the time a car takes to be 0.4 m out
    const plan = { dir, sigAt: sig ? moveAt - lead : null, moveAt };
    const r = record(es0, pinnedStep(0.9), scripted(plan), Math.round((moveAt + 9) / DT));
    cases.push({ seed, lead, sig, dir, plan, ...r });
  }
  const realChanges = cases.map((c) => ({ c, events: c.es.chainLog.filter((e) => e.kind === "lane"), posed: posedChanges(c.trace) }));
  const nChanged = realChanges.filter((r) => r.events.length === 1 && r.posed.length === 1).length;
  console.log(`        ${cases.length} scripted moves (${SEEDS.length} seeds x signal -0.4, 0.2, 1.0 and 3.0 s before the car starts to move off, and none) at ${(0.9 * FAST.top * KMH).toFixed(0)} km/h: ${nChanged} completed one lane change [M, this run]`);
  check(nChanged === cases.length, `the case arose: every scripted move made exactly one lane change, counted once by the chain and once by the pose (${nChanged} of ${cases.length})  [M, this run]`);
  const rows = realChanges.filter((r) => r.events.length === 1 && r.posed.length === 1).map((r) => {
    const ev = r.events[0], i = r.c.trace.findIndex((s) => Math.abs(s.t - ev.t) < 1e-9), ind = leadOf(r.c.trace, i, ev.dir), near = r.c.trace[i].minDist <= 60;
    return { ev, i, ind, near, c: r.c, wantLinks: near ? tierOf(ind.lead) : 0 };
  });
  const worstStart = Math.max(...rows.map((r) => Math.abs((r.ev.moveT ?? NaN) - r.c.trace[r.ind.m]?.t)));
  check(rows.every((r) => r.ind.m != null && r.ev.moveT != null) && worstStart < 1e-9, `the move start the chain found is the tick the logged offsets give, on all ${rows.length} real changes (worst difference ${worstStart.toExponential(1)} s; the car's offset there ${Math.max(...rows.map((r) => Math.abs(r.c.trace[r.ind.m].off))).toFixed(2)} m at most, the bar 0.4)  [M, this run; restated from the offsets]`);
  check(rows.every((r) => r.i - r.ind.m >= 2), `and the move starts BEFORE the change: ${Math.min(...rows.map((r) => (r.i - r.ind.m) * DT)).toFixed(2)} s at least between the last centred tick and the re-base (a car takes time to cross half a lane)  [M, this run]`);
  const byLinks = [0, 1, 2].map((n) => rows.filter((r) => r.wantLinks === n).length);
  console.log(`        links the independent reading gives the ${rows.length} moves, 0, 1 and 2: ${byLinks.join(", ")}  [M, this run]`);
  check(byLinks.every((n) => n >= 1), `the case arose: the real moves cover every outcome (no link, one, two: ${byLinks.join(", ")})  [M, this run]`);
  check(rows.every((r) => r.ev.links === r.wantLinks && r.ev.traffic === r.near), `every real move's links are the independent reading's: the lead from the sent signal and the offsets, the traffic from the poses (${rows.length} moves, 0 differences: ${rows.filter((r) => r.ev.links !== r.wantLinks).length})  [M, this run]`);
  /* the chain integrates it: before and after, with passes' links counted from the same tick */
  const integ = rows.filter((r) => r.c.trace[r.i - 1].links > 0).map((r) => { const before = r.c.trace[r.i - 1], after = r.c.trace[r.i], extra = r.c.es.chainLog.filter((e) => e.kind === "pass" && e.near && Math.abs(e.t - r.ev.t) < 1e-9).length; return { ok: after.links === before.links + r.ev.links + extra }; });
  check(integ.length === rows.length && integ.every((x) => x.ok), `the case arose, and holds: each of ${integ.length} real changes came with a chain already live, and the chain after it is the chain before plus the change's links (and a pass's on the same tick)  [M, this run]`);
  /* an unsignalled change does not break a live chain */
  const unsignalled = rows.filter((r) => !r.c.sig);
  const kept = unsignalled.filter((r) => r.c.trace[r.i].links >= r.c.trace[r.i - 1].links);
  check(unsignalled.length >= 3 && unsignalled.every((r) => r.c.trace[r.i - 1].links > 0), `the case arose: ${unsignalled.length} unsignalled changes were made with a chain live (${unsignalled.map((r) => r.c.trace[r.i - 1].links).join(", ")} links just before)  [M, this run]`);
  check(kept.length === unsignalled.length, `an unsignalled change does not break the chain: after each of ${unsignalled.length} the links are not fewer than before (${kept.length} kept)  [M, this run]`);

  /* ---- 19.3 lane changes counted ---- */
  console.log("  19.3 LANE CHANGES COUNTED: every change the car's pose shows is counted once, and nothing else is");
  const swim = [];
  for (const seed of SEEDS) swim.push({ seed, ...record(newEndless(seed, { car: "fastback" }), REAL, swimmer({ car: FAST }), Math.round(SECS / DT)) });
  /* The chain's changes the pose can speak to: not the one made on the tick locate.js names the next node (it moves to the next intersection a tick before the sim re-bases, so the pose shows a different node and no lane change): counted, and set aside by name. */
  let seamSet = 0, seamOnce = 0;
  const laneEv = (r) => r.es.chainLog.filter((e) => e.kind === "lane").filter((e) => { const i = r.trace.findIndex((s) => Math.abs(s.t - e.t) < 1e-9), a = r.trace[i - 1]?.located, b = r.trace[i]?.located; if (a && b && a.k !== b.k) { seamSet++; return false; } return true; });
  const poseCount = swim.reduce((n, r) => n + posedChanges(r.trace).length, 0), chainCount = swim.reduce((n, r) => n + laneEv(r).length, 0);
  console.log(`        the swimmer in the Fastback, ${SEEDS.length} seeds x up to ${SECS} s [M, this run]: ${poseCount} lane changes by the poses, ${chainCount} counted by the chain (${seamSet} more on the tick locate.js names the next intersection, set aside); ${swim.map((r) => `${(r.es.world.t - r.es.t0).toFixed(0)} s ${r.es.end?.why ?? "going"}`).join(", ")}`);
  check(poseCount >= 10, `the case arose: at least 10 lane changes in the runs (${poseCount})  [M, this run]`);
  const lags = [];
  const matched = swim.every((r) => { const a = posedChanges(r.trace).map((x) => x.t), b = laneEv(r).map((e) => e.t); a.forEach((x, i) => lags.push(b[i] - x)); return a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= DT + 1e-6) && b.every((x, i) => i === 0 || x > b[i - 1] + 1e-9); });
  check(matched, `every change is counted once, within a tick of the pose showing it, and nothing else is counted (${chainCount} of ${poseCount}, every run's two lists equal; the chain's tick minus the pose's ${Math.min(...lags).toFixed(2)} to ${Math.max(...lags).toFixed(2)} s: the sim re-bases on more than half a lane, locate on at least half)  [M, this run; the independent count is locate.js's, the pose asked of the world]`);
  const starts = swim.flatMap((r) => { const evs = laneEv(r); return evs.map((e, n) => { const i = r.trace.findIndex((s) => Math.abs(s.t - e.t) < 1e-9), lo = n ? r.trace.findIndex((s) => Math.abs(s.t - evs[n - 1].t) < 1e-9) : 0, m = moveStartOf(r.trace, i, lo); return { e, m: m == null ? null : r.trace[m].t }; }); });
  check(starts.length === chainCount && starts.every((s) => (s.m == null) === (s.e.moveT == null) && (s.m == null || Math.abs(s.m - s.e.moveT) < 1e-9)), `and on the swimmer's own changes the move start is the logged offsets' (${starts.filter((s) => s.m != null).length} with a start, ${starts.filter((s) => s.m == null).length} where the car was never within 0.4 m of the old lane's centre, and these have no lead)  [M, this run]`);

  /* ---- 19.4 only in traffic ---- */
  console.log("  19.4 ONLY IN TRAFFIC: no vehicle within 60 m and a good signal adds nothing");
  const lone = [];
  for (const seed of SEEDS.slice(0, 3)) {
    const es0 = emptied(liveChain(newEndless(seed, { car: "fastback" }))), dir = dirFor(es0), r = record(es0, pinnedStep(0.9), scripted({ dir, sigAt: 4, moveAt: 7 }), Math.round(16 / DT));
    lone.push({ seed, ...r });
  }
  const loneRows = lone.map((r) => { const ev = r.es.chainLog.find((e) => e.kind === "lane"), i = ev ? r.trace.findIndex((s) => Math.abs(s.t - ev.t) < 1e-9) : -1; return { ev, i, r, ind: ev ? leadOf(r.trace, i, ev.dir) : null, dist: i >= 0 ? r.trace[i].minDist : null }; });
  console.log(`        alone on the road: ${loneRows.map((x) => `seed ${x.r.seed}: ${x.ev ? `a change with a ${x.ind.lead?.toFixed(1)} s lead, the nearest vehicle ${x.dist === Infinity ? "none" : x.dist.toFixed(0) + " m"}, ${x.ev.links} links` : "no change"}`).join("; ")}  [M, this run]`);
  check(loneRows.every((x) => x.ev && x.ind.lead >= 2 && x.dist > 60), `the case arose: the player made a good-signal change with no vehicle within 60 m, on ${loneRows.filter((x) => x.ev && x.ind.lead >= 2 && x.dist > 60).length} of ${loneRows.length} seeds (the independent lead 2 s or more, the nearest vehicle over 60 m at the change)  [M, this run]`);
  check(loneRows.every((x) => x.ev.links === 0 && x.ev.traffic === false && x.r.trace[x.i].links === x.r.trace[x.i - 1].links && x.r.trace[x.i].links === 6 && x.r.es.chainLog.filter((e) => e.kind === "pass").length === 0), "with nobody near, the good signal added no link: the chain was 6 links before the change and 6 after; nobody was passed either  [M, this run]");
  const withTraffic = rows.filter((r) => r.ind.lead >= 2 && r.near);
  check(withTraffic.length >= 3 && withTraffic.every((r) => r.ev.links === 2), `and the control: the same good signals with a vehicle within 60 m gave two links, on all ${withTraffic.length}  [M, this run]`);
  const so = stated({ lead: 3, traffic: false }), sn = stated({ lead: 3, traffic: true });
  check(so.links === 0 && sn.links === 2, `and at the tracker, the same stated change with and without a vehicle near: ${so.links} and ${sn.links} links  [stated in the check]`);

  /* ---- 19.5 near misses ---- */
  console.log("  19.5 NEAR MISSES: a pass within 1.0 m at 15 km/h faster or more is one link, once a vehicle a pass");
  const passRun = (gap, closingKmh, o = {}) => {
    const v0 = 25, vp = v0 + closingKmh / KMH, w = 1.8, L = 4.5, lat = w + gap;
    let pt = { cars: {} }, passes = [];
    for (let k = 0; k <= 400; k++) {
      const t = k * DT, me = { x: -20 + (vp - v0) * t, y: 0, rot: 0, length: L, width: w, v: vp }, other = { id: "o", x: 0, y: lat, rot: o.rot ?? 0, length: L, width: w, v: v0 };
      const r = passTrackStep(pt, me, [other, ...(o.extra ?? [])]); pt = r.pt; passes.push(...r.passes);
    }
    return passes;
  };
  const near = [[0.5, 10, 0], [0.5, 20, 1], [0.9, 10, 0], [0.9, 20, 1], [1.1, 10, 0], [1.1, 20, 0], [1.6, 10, 0], [1.6, 20, 0], [1.0, 20, 1], [1.001, 20, 0], [0.5, 15, 1], [0.5, 14.9, 0]];
  const results = near.map(([g, c]) => passRun(g, c));
  console.log(`        scripted passes (clear gap m, closing km/h): ${near.map((n, i) => `(${n[0]}, ${n[1]}) -> ${results[i].length} pass ${results[i][0]?.near ? "near" : "not"}`).join("; ")}  [M, this run]`);
  check(results.every((r) => r.length === 1 && r[0].gap > 0), `the case arose: every scripted pass was detected, once, with a measured gap above 0 (${results.length} of ${near.length})  [M, this run]`);
  check(results.every((r, i) => Math.abs(r[0].gap - near[i][0]) < 1e-6), `the measured gap is the clear distance built (to 1e-6 m): ${results.map((r) => r[0].gap.toFixed(3)).join(", ")}  [M, this run; built as lateral 1.8 m of width plus the gap]`);
  check(results.every((r, i) => (r[0].near ? 1 : 0) === near[i][2]), `the links are the stated ones at gaps 0.5, 0.9, 1.0, 1.001 (just over), 1.1 and 1.6 m and closing 10, 14.9, 15 and 20 km/h: ${near.map((n) => n[2]).join(", ")}  [stated in the check: a near miss is a gap of 1.0 m or less at 15 km/h or more]`);
  const doubled = passRun(0.5, 20), tw = (() => { let c = newChain(); for (const p of doubled) c = chainStep(c, p.near ? 1 : 0, 5); return c; })();
  check(doubled.length === 1 && doubled[0].near && tw.links === 1 && Math.abs(tw.mult - 1.1) < 1e-9, `one near pass is one link, once, though the bodies are level for ten ticks (${doubled.length} pass, chain ${tw.links} link, x${tw.mult.toFixed(2)})  [stated in the check]`);
  const crossing = passRun(0.5, 20, { rot: 90 });
  check(passRun(0.5, 20).length === 1 && crossing.length === 0, `and a car heading across the player's is no pass (${crossing.length} passes with it turned 90 degrees)  [stated in the check]`);
  const overtaken = (() => { let pt = { cars: {} }, n = 0; for (let k = 0; k <= 400; k++) { const t = k * DT, me = { x: 20 - 5 * t, y: 0, rot: 0, length: 4.5, width: 1.8, v: 20 }, other = { id: "o", x: 0, y: 2.3, rot: 0, length: 4.5, width: 1.8, v: 25 }; const r = passTrackStep(pt, me, [other]); pt = r.pt; n += r.passes.length; } return n; })();
  check(overtaken === 0, `and a car that passes the player is not a pass by the player (${overtaken}; the case it is built against: a car 5 m/s faster going by 0.5 m clear)  [stated in the check]`);
  /* real passes: the chain's gaps against the independent footprint measurement */
  const pin = [];
  for (const seed of SEEDS.slice(0, quick ? 2 : 4)) pin.push({ seed, ...record(newEndless(seed, { car: "fastback" }), pinnedStep(0.9), swimmer({ car: FAST, aimOfTop: 0.9, follow: false }), Math.round((quick ? 60 : 120) / DT)) });
  const compare = (runs, label) => {
    const mine = runs.flatMap((r) => r.es.chainLog.filter((e) => e.kind === "pass").map((e) => ({ ...e, seed: r.seed, ind: posedPasses(r.trace).find((p) => p.id === e.id && Math.abs(p.t - e.t) < 1e-9) })));
    const both = mine.filter((m) => m.ind && m.ind.gap != null && m.gap > 0);
    const worst = Math.max(0, ...both.map((m) => Math.abs(m.gap - m.ind.gap)));
    const nOther = runs.reduce((n, r) => n + posedPasses(r.trace).length, 0);
    console.log(`        ${label}: ${mine.length} passes by the chain, ${nOther} by the poses, ${both.length} compared, the gap's worst difference ${worst.toFixed(3)} m, near ${mine.filter((m) => m.near).length}  [M, this run]`);
    return { mine, both, worst, nOther };
  };
  const real = compare(swim, "the swimmer through enTick"), pinned = compare(pin, "the Fastback pinned at 90%, no contact judged");
  check(real.mine.length + pinned.mine.length >= 30 && real.both.length >= 10 && pinned.both.length >= 10, `the case arose: ${real.mine.length + pinned.mine.length} real passes, ${real.both.length + pinned.both.length} with a clear gap to compare (at least 10 in each kind of run)  [M, this run]`);
  check(real.worst < 0.05 && pinned.worst < 0.05, `every real pass's minimum gap equals the independent footprint measurement to the sampling (worst ${Math.max(real.worst, pinned.worst).toFixed(3)} m; the bar 0.05 m [instrument: the sampling is 5 cm])  [M, this run]`);
  const keyset = (runs, f) => new Set(runs.flatMap((r) => f(r).map((p) => `${r.seed}|${p.id}|${p.t.toFixed(2)}`)));
  const kA = keyset(swim, (r) => r.es.chainLog.filter((e) => e.kind === "pass")), kB = keyset(swim, (r) => posedPasses(r.trace)), kC = keyset(pin, (r) => r.es.chainLog.filter((e) => e.kind === "pass")), kD = keyset(pin, (r) => posedPasses(r.trace));
  const same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  check(same(kA, kB) && same(kC, kD), `and the passes counted are the passes the poses show, car for car and tick for tick (${kA.size} against ${kB.size} in the swimmer's runs, ${kC.size} against ${kD.size} in the pinned ones)  [M, this run]`);
  const nearReal = [...real.mine, ...pinned.mine].filter((m) => m.near && m.ind && m.ind.gap != null);
  console.log(`        near misses among them: ${nearReal.length}; their independent gaps ${nearReal.map((m) => m.ind.gap.toFixed(2)).join(", ")} m  [M, this run]`);
  check(nearReal.length === 0 || nearReal.every((m) => m.ind.gap <= 1.0 + 0.05 && m.ind.closing >= 15 / 3.6 - 1e-6), `every real near miss the chain counted is within 1.0 m (to the 5 cm sampling) and 15 km/h by the independent reading too (${nearReal.length}; with none the line is "cannot tell")  [M, this run]`);

  /* ---- 19.6 the quiet stretch, the cap ---- */
  console.log("  19.6 THE QUIET STRETCH: 12 s with no link and the chain is gone; a link at 11.9 s keeps it; the cap is x5");
  let c1 = chainStep(newChain(), 3, 100);
  check(c1.links === 3 && Math.abs(c1.mult - 1.3) < 1e-9 && c1.lastAt === 100, `the case arose: a chain of 3 links at x1.3 was made at t = 100 s  [stated in the check: 1 + 0.1 x 3]`);
  const at = (dt) => chainStep(c1, 0, 100 + dt);
  check(at(11.9).links === 3 && at(11.99).links === 3 && at(12.0).links === 0 && at(12.0).mult === 1 && at(30).links === 0, `no link for 11.9 s keeps the chain; for 12.0 s sends it to 0 and x1: ${at(11.9).links}, ${at(11.99).links}, ${at(12.0).links} links  [stated in the check: 12 s]`);
  const c2 = chainStep(c1, 1, 111.9);
  check(c2.links === 4 && at(11.9).links === 3 && chainStep(c2, 0, 111.9 + 11.9).links === 4 && chainStep(c2, 0, 111.9 + 12).links === 0, `a link at 11.9 s keeps it and restarts the clock: 4 links; 11.9 s later still 4, 12 s later 0  [stated in the check]`);
  let big = newChain();
  for (let k = 0; k < 60; k++) big = chainStep(big, 2, 5 + 0.05 * k);
  check(big.links === 120 && big.mult === 5 && big.best === 5 && chainStep(newChain(), 40, 1).mult === 5 && Math.abs(chainStep(newChain(), 39, 1).mult - 4.9) < 1e-9, `the multiplier is capped at x5: 120 links read x${big.mult}, 40 links x5, 39 links x4.9  [stated in the check]`);
  const bestRun = [newChain()]; for (const [l, t] of [[2, 1], [0, 14], [1, 15]]) bestRun.push(chainStep(bestRun.at(-1), l, t));
  check(bestRun.at(-1).best === 1.2 && bestRun.at(-1).mult === 1.1 && bestRun[2].links === 0, `the best multiplier is kept through a reset: x${bestRun.at(-1).best} after the chain of 2 links went and one came  [stated in the check]`);

  /* ---- 19.7 the score ---- */
  console.log("  19.7 THE SCORE: the metres driven times the multiplier at that moment, summed");
  let scoreBad = 0, resetsSeen = 0, liveTicks = 0, worstMult = 0, runsChecked = 0;
  /* the pinned runs are in too: the swimmer's own runs hold almost no near miss (2 in 39 minutes [M, tools/lib/slice31-report.mjs]), and a near-miss link counted twice would pass unseen */
  let nearSeen = 0;
  for (const r of [...swim, ...pin]) {
    runsChecked++;
    let L = 0, last = null, sum = 0;
    const ev = new Map();
    for (const e of r.es.chainLog) { const w = e.kind === "lane" ? e.links : e.near ? 1 : 0; if (w) ev.set(e.t.toFixed(4), (ev.get(e.t.toFixed(4)) ?? 0) + w); }
    for (const s of r.trace) {
      if (L > 0 && s.t - last >= 12 - 1e-9) { L = 0; last = null; resetsSeen++; }
      const add = ev.get(s.t.toFixed(4)) ?? 0;
      if (add) { L += add; last = s.t; }
      const mult = Math.min(5, 1 + 0.1 * L);
      worstMult = Math.max(worstMult, Math.abs(mult - s.mult));
      if (L > 0) liveTicks++;
      sum += s.dm * mult;
    }
    if (Math.abs(sum - r.es.score) / Math.max(1, sum) > 1e-6) scoreBad++;
  }
  console.log(`        ${runsChecked} runs, ${swim.reduce((n, r) => n + r.trace.length, 0)} ticks: ${liveTicks} with a chain live, ${resetsSeen} quiet-stretch resets, the score ${swim.map((r) => pointsText(r.es.score)).join(", ")} against distances ${swim.map((r) => Math.round(r.es.dist)).join(", ")} m  [M, this run]`);
  nearSeen = [...swim, ...pin].reduce((n, r) => n + r.es.chainLog.filter((e) => e.kind === "pass" && e.near).length, 0);
  check(nearSeen >= 1, `the case arose: a near-miss link was among the runs scored (${nearSeen}), so a link counted twice would show in the multiplier  [M, this run]`);
  check(liveTicks >= 100 && resetsSeen >= 1, `the case arose: the runs had a chain live for ${liveTicks} ticks and at least one quiet-stretch reset (${resetsSeen})  [M, this run]`);
  check(worstMult < 1e-12 && scoreBad === 0, `the multiplier on every tick, and every run's score, equal the independent restatement from the logged links: multiplier worst difference ${worstMult.toExponential(1)}, scores within 1e-6 relative (${runsChecked} runs)  [M, this run]`);
  /* an empty road, nobody passed, no change: the score is the distance */
  const bare = record(emptied(newEndless(3, { car: "fastback" })), REAL, (es) => ({ ...scripted({ dir: 1, sigAt: null, moveAt: 1e9 })(es), slider: 0.8 }), Math.round(40 / DT));
  const bareLinks = bare.es.chainLog.filter((e) => (e.kind === "lane" && e.links > 0) || (e.kind === "pass" && e.near)).length;
  check(bare.es.dist > 500 && bareLinks === 0 && bare.es.chain.best === 1 && Math.abs(bare.es.score - bare.es.dist) / bare.es.dist < 1e-6, `the case arose, and holds: a run on an empty road with no change and no pass has no link (${bareLinks}) and drove ${bare.es.dist.toFixed(0)} m; its score ${bare.es.score.toFixed(3)} equals its distance to 1e-6 relative  [M, this run]`);
  const sc = scoreStep(10, 3, 1.5);
  check(sc === 14.5 && scoreStep(0, 100, 1) === 100, `the score step is the metres times the multiplier: 10 + 3 x 1.5 = ${sc}  [stated in the check]`);

  /* ---- 19.8 the world is untouched ---- */
  console.log("  19.8 THE WORLD IS UNTOUCHED: the same seed and inputs make the same world with the chain code in and out");
  const { fingerprints } = await import("./slice33-fp.mjs");
  const gold = JSON.parse(read("tools/lib/slice33-golden.json")), now = fingerprints();
  check(Object.keys(gold).length === 4 && swim.some((r) => r.es.chainLog.length > 0), `the case arose: the chain code ran on the swimmer (${swim.reduce((n, r) => n + r.es.chainLog.length, 0)} chain events in the runs), and the golden holds four seeds`);
  check(Object.keys(gold).every((k) => now[k] === gold[k]), `Endless seeds 1 to 4, the reference car (car: null; re-pointed from the Fastback at slice 33, whose controller moves a car's run by design) driven 60 s by the swimmer: the hash of every car's place, speed, route and lane change, and the player's place, offset and speed, equals the one the tree BEFORE the chain printed (tools/lib/slice33-golden.json; printed by commit ee93b16 AND by 7e8fcef, the same four hashes) on all four  [M, this run and both baselines, 9 December]`);
  const src = read("src/game/endless.js");
  const chainSrc = read("src/game/chain.js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  check(!/\bworld\.[A-Za-z_]+\s*=[^=]/.test(chainSrc) && !/\bme\.[A-Za-z_]+\s*=[^=]/.test(chainSrc) && !/Object\.assign/.test(chainSrc) && /chainObserve\(es, \{ me, world, inp,/.test(src) && /\.\.\.ch \}/.test(src), "chain.js assigns no field of a world or a car, and enTick merges what it returns (chain, score, track, pop, chainLog) into the state and nothing else  [source text]");

  /* ---- 19.9 storage ---- */
  console.log("  19.9 STORAGE: each car's best SCORE under its own new key, the old km bests dropped");
  const C1 = await import("../../src/storage.js?s31-first"), C2 = await import("../../src/storage.js?s31-second");
  const keys = CAR_IDS.map(scoreKeyOf), oldKm = CAR_IDS.map(bestKeyOf);
  check(C1.isPersistent === true && C1.Storage !== C2.Storage && new Set(keys).size === 15 && keys.every((k) => k.startsWith("yourturn.endless.score.")) && BEST_KEY === scoreKeyOf("fastback"), "the case arose: a persistent adapter, a second instance as a reload, fifteen score keys each its own, the default car's the BEST_KEY");
  for (const k of [...keys, ...OLD_BEST_KEYS]) await C1.writeJSON(k, null);
  for (const k of oldKm) await C1.writeJSON(k, 12345);
  await C1.writeJSON(scoreKeyOf("gt"), 9100);
  check((await Promise.all(oldKm.map((k) => C2.readJSON(k, 0)))).every((v) => v === 12345) && (await C2.readJSON(scoreKeyOf("gt"), 0)) === 9100, "the case arose: fifteen old km bests and a new score are stored, and read back through a reloaded adapter");
  await dropOldBests(C1.Storage);
  check((await Promise.all(oldKm.map((k) => C2.readJSON(k, 0)))).every((v) => v === 0) && (await C2.readJSON(scoreKeyOf("gt"), 0)) === 9100 && oldKm.every((k) => OLD_BEST_KEYS.includes(k)) && OLD_BEST_KEYS.length === 21, "the old keys (slice 22's, slice 25's five and the fifteen km bests of slices 26 to 30: 21) are gone after the choice opens, and a car's new score is left");
  const fin = async (id, m) => { const prev = await C1.readJSON(scoreKeyOf(id), 0), nb = betterBest(Number.isFinite(prev) ? prev : 0, m); if (nb !== prev) await C1.writeJSON(scoreKeyOf(id), nb); };
  await fin("hatch", 5200); await fin("hatch", 3100); await fin("fastback", 7400); await fin("hatch", 6000);
  check((await C2.readJSON(scoreKeyOf("hatch"), 0)) === 6000 && (await C2.readJSON(scoreKeyOf("fastback"), 0)) === 7400 && (await C2.readJSON(scoreKeyOf("gt"), 0)) === 9100, "a higher score replaces that car's best and no other's, a lower one leaves it, across a reload");
  const gm = read("src/game/Game.jsx");
  check(/readJSON\(scoreKeyOf\(id\)/.test(gm) && /betterBest\(best, v\.score\)/.test(gm) && /writeJSON\(scoreKeyOf\(car\)/.test(gm) && !/bestKeyOf/.test(gm) && !/localStorage/.test(gm), "Game.jsx reads and writes each car's best through scoreKeyOf with betterBest on the run's score, never the old distance key, never localStorage  [source text]");
  check(/pointsText\(endRes\.score\)/.test(gm) && /multText\(endRes\.bestMult\)/.test(gm) && /kmOf\(endRes\.m\)/.test(gm) && /pointsText\(best\)/.test(gm), "the end card shows the score, the km, the run's best multiplier and the car's best score  [source text]");
  const { build } = await import("vite"), { createElement } = await import("react"), { renderToStaticMarkup } = await import("react-dom/server");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  globalThis.navigator ??= { userAgent: "node" };
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "slice31-"));
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/Game.jsx"), output: { format: "es", entryFileNames: "screen.mjs" } } }, esbuild: { jsx: "automatic" } });
  const mod = await import(pathToFileURL(path.join(tmp, "screen.mjs")).href);
  const html = renderToStaticMarkup(createElement(mod.CarChoice, { bests: { gt: 12480, hatch: 7 }, last: "fastback", onPick() {}, onBack() {} }));
  check(/best 12,480/.test(html) && /best 7</.test(html) && !/ km</.test(html.replace(/\d+ km\/h/g, "")), "the car choice card renders each car's best score with a thousands separator (GT 12,480, Hatch 7) and no km best  [M, this run: the bundled CarChoice]");
  check(pointsText(1234567.4) === "1,234,567" && pointsText(999) === "999" && pointsText(0) === "0" && pointsText(12480.49) === "12,480" && pointsText(12480.5) === "12,481", "the score reads as whole points with a thousands separator: 1,234,567, 999, 0, 12,480, 12,481  [stated in the check]");

  stalkChecks(check, SEEDS);

  /* ---- 19.10 the HUD ---- */
  console.log("  19.10 THE HUD: the score pill always; the multiplier and its bar only with a chain; the link's word for a second");
  const hud = await hudChecks(check, { timeOf });
  return { swim, pin, cases, hud };
}

/* The HUD through the stand-in canvas: HighwayRun.js bundled and driven for a few frames, every text and every filled rectangle recorded with the fill that was set. */
let HW = null;
async function loop() {
  if (HW) return HW;
  const { build } = await import("vite");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "slice31-hud-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/HighwayRun.js"), output: { format: "es", entryFileNames: "run.mjs" } } }, esbuild: { jsx: "automatic" } });
  HW = await import(pathToFileURL(path.join(tmp, "run.mjs")).href);
  return HW;
}
function recCtx(log) {
  const store = { globalAlpha: 1 }, stub = () => new Proxy(function () {}, { get: (_, p) => (p === "width" ? 0 : stub()), apply: () => stub() });
  return new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s) => ({ width: 7 * String(s).length });
      if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop() {} });
      return (...a) => { if (p === "fillText") log.texts.push({ text: String(a[0]), x: a[1], y: a[2], fill: t.fillStyle, alpha: t.globalAlpha }); if (p === "fillRect") log.rects.push({ x: a[0], y: a[1], w: a[2], h: a[3], fill: t.fillStyle }); if (p === "roundRect") log.rounds.push(a); return stub(); };
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}
async function hudFrames(hs0, { frames = 3, finish = false } = {}) {
  const { runHighwayDrive } = await loop();
  const log = { texts: [], rects: [], rounds: [] };
  const canvas = { clientWidth: 412, clientHeight: 915, width: 0, height: 0, addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), getContext: () => recCtx(log) };
  let pending = null, ended = null;
  const stop = runHighwayDrive({ canvas, gl: null, hs0, win: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} }, raf: (fn) => { pending = fn; return 1; }, cancel: () => { pending = null; }, onEnd: (v) => { ended = v; } });
  let now = 1000;
  for (let n = 0; n < (finish ? 40 : frames) && pending; n++) { const fn = pending; pending = null; if (n === (finish ? 0 : frames - 1)) { log.texts.length = 0; log.rects.length = 0; log.rounds.length = 0; } fn(now); now += 50; }
  stop();
  return { log, ended };
}
async function hudChecks(check) {
  const day = (() => { for (let s = 1; s < 200; s++) if (timeOf(s) === "day") return s; return 1; })();
  const base = () => newEndless(day, { car: "fastback" });
  const withState = (es, chain, extra = {}) => ({ ...es, chain, ...extra });
  const t = base().world.t;
  const none = await hudFrames(withState({ ...base(), score: 12000.4, dist: 11000 }, { links: 0, mult: 1, lastAt: null, best: 1 }));
  const live = await hudFrames(withState({ ...base(), score: 12000.4, dist: 11000 }, { links: 5, mult: 1.5, lastAt: t - 3, best: 1.5 }, { pop: { word: "GREAT SIGNAL", t: t - 0.2 } }));
  const stale = await hudFrames(withState({ ...base(), score: 12000.4, dist: 11000 }, { links: 5, mult: 1.5, lastAt: t - 3, best: 1.5 }, { pop: { word: "GREAT SIGNAL", t: t - 5 } }));
  const bar = (r) => r.log.rects.filter((x) => x.w <= 56.001 && x.h === 3 && x.y === 103);
  const txt = (r) => r.log.texts.map((x) => x.text);
  const pill = (r) => r.log.rounds.filter((a) => a[1] === 78 && a[3] === 34 && a[4] === 17);
  console.log(`        no chain: texts ${JSON.stringify(txt(none).filter((x) => /\d/.test(x)))}; a chain of 5 links: ${JSON.stringify(txt(live).filter((x) => /\d|SIGNAL/.test(x)))}, bar rects ${JSON.stringify(bar(live).map((b) => [b.w.toFixed(1)]))}  [M, this run]`);
  check(txt(none).some((x) => /^12,0\d\d$/.test(x)) && txt(none).includes("11.0 km") && pill(none).length === 1 && pill(live).length === 1, "the case arose: a frame was drawn through the stand-in canvas with the score pill (a score of about 12,000 points, 11.0 km under it) and the pill is where it was (y 78, 34 px, slice 29's bar is set against its lower edge)  [M, this run]");
  check(!txt(none).some((x) => /^x\d/.test(x)) && bar(none).length === 0 && !txt(none).some((x) => /SIGNAL|CLOSE/.test(x)), `with no chain nothing of it is drawn: no multiplier text, no bar (${bar(none).length} bar rects), no word  [M, this run]`);
  check(txt(live).includes("x1.5") && bar(live).length === 2 && txt(live).includes("GREAT SIGNAL") && txt(live).some((x) => /^12,0\d\d$/.test(x)), `with 5 links the multiplier (x1.5), its bar (a track and a fill) and the link's word are drawn, and the score still is: bar rects ${bar(live).length}  [M, this run]`);
  const fill = bar(live).find((b) => b.fill === "#F2B84B"), want = 56 * (1 - 3 / 12);
  check(fill && Math.abs(fill.w - want) < 1, `the bar's fill is the share of the quiet stretch left: 3 s of 12 gone is ${want.toFixed(1)} of 56 px (drawn ${fill?.w.toFixed(1)})  [stated in the check]`);
  check(!txt(stale).includes("GREAT SIGNAL") && txt(stale).includes("x1.5"), "a word older than a second is not drawn, the multiplier still is  [M, this run]");
  /* the end screen's numbers: a run that has ended hands the screen its score and its best multiplier */
  const e0 = base(), ending = { ...e0, me: { ...e0.me, off: 60 }, score: 4321.9, dist: 5000, chain: { links: 0, mult: 1, lastAt: null, best: 2.4 } };   // 60 m off the road: the first tick ends the run
  const done = await hudFrames(ending, { finish: true });
  check(done.ended && done.ended.endless === true && Math.abs(done.ended.score - 4321.9) < 5 && done.ended.bestMult === 2.4 && Math.abs(done.ended.m - 5000) < 5, `a run that ends hands the end screen its score (${done.ended?.score?.toFixed(1)}, the 4321.9 it had and the metres of the tick), its distance in metres (${done.ended?.m?.toFixed(1)}) and the best multiplier (${done.ended?.bestMult})  [M, this run]`);
  const src = read("src/game/HighwayRun.js");
  check(!/useState|setState/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "nothing in the frame loop touches React state  [source text]");
  return { none, live };
}

/* SECTION 19.11, THE STALK (slice 31 review): Endless never cancelled the signal after a lane change, so one tap paid GREAT SIGNAL on every later change the same way. A change now cancels a stalk pointing the way just moved, and only that. Its own function so `slice31-run.mjs --stalk` runs it alone. */
export function stalkChecks(check, SEEDS) {
  /* ---- 19.11 the stalk (slice 31 review) ---- */
  console.log("  19.11 THE STALK: a lane change cancels the signal, as a car's does, so one tap pays one change; on the real enTick with the button as HighwayRun keeps it");
  const stalkRun = (seed, retapAt) => {
    const es0 = emptied(newEndless(seed, { car: "fastback" })), d = dirFor(es0), moves = [{ at: 5, dir: d }, { at: 14, dir: -d }, { at: 23, dir: d }];
    const name = (x) => (x < 0 ? "left" : "right");
    let stalk = null, pos0 = null, ei = 0;
    const offAfterFirst = [], atSecond = [];
    const policy = (es) => {
      const { me, world } = es, t = world.t - es.t0, lane = laneState(me, world);
      if (stalk && !me.signal) stalk = null;   // HighwayRun.js: "if (sent && !hs.me.signal) ctl.state.signal = null"
      if (Math.abs(t - 2) < DT / 2) stalk = name(d);   // one tap, before the first move only
      if (retapAt != null && Math.abs(t - retapAt) < DT / 2) stalk = name(d);   // tapped again for the third: at 20 s (the second change done), or at 17 s (the second still under way)
      pos0 ??= lane.pos;
      const X = moves.reduce((x, m) => x + (t >= m.at ? m.dir * LANE * smooth((t - m.at) / LC_TIME) : 0), 0), lateral = X - (lane.pos - pos0) * LANE;
      const WN = 0.7, ZETA = 0.9, wmax = Math.max(0.02, yawRateFor(1, Math.max(me.v, 5))), kd = (2 * ZETA * WN) / wmax, kp = (WN * WN) / (wmax * Math.max(me.v, 5));
      const h0 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0, h1 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s + 15).rot ?? h0;
      const kappa = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 15, err = (me.off ?? 0) - lateral;
      ei = Math.max(-2, Math.min(2, ei + err * DT));
      const lanesNow = es.chainLog.filter((e) => e.kind === "lane");
      if (lanesNow.length === 2 && Math.abs(lanesNow[1].t - es.world.t) < 1e-9) atSecond.push({ stalk, sig: me.signal ?? null });   // the tick the second change (the other way) was made
      const first = es.chainLog.find((e) => e.kind === "lane");
      if (first && es.world.t > first.t && es.world.t <= first.t + 1 + 1e-9) offAfterFirst.push({ stalk, sig: me.signal ?? null });
      return { steer: Math.max(-1, Math.min(1, (kappa * Math.max(me.v, 5)) / wmax - err * kp - ei * kp * WN * 0.3 - (me.psi ?? 0) * kd)), slider: 0, signal: stalk };
    };
    const r = record(es0, REAL, policy, Math.round(32 / DT));
    return { seed, d, r, lanes: r.es.chainLog.filter((e) => e.kind === "lane"), offAfterFirst, atSecond, retapAt };
  };
  const stalkSeeds = SEEDS.slice(0, 3), once = stalkSeeds.map((sd) => stalkRun(sd, null)), again = stalkSeeds.map((sd) => stalkRun(sd, 20)), during = stalkSeeds.map((sd) => stalkRun(sd, 17));
  const fmt = (x) => x.lanes.map((e) => `${e.dir} ${e.lead == null ? "no lead" : e.lead.toFixed(1) + " s"}`).join(", ");
  console.log(`        one tap: ${once.map((x) => `seed ${x.seed}: ${fmt(x)}`).join("; ")}  [M, this run]`);
  console.log(`        tapped at 17 s, during the change back: ${during.map((x) => `seed ${x.seed}: ${fmt(x)} (the change back at ${(x.lanes[1].t - x.r.es.t0).toFixed(1)} s)`).join("; ")}  [M, this run]`);
  console.log(`        tapped again before the third: ${again.map((x) => `seed ${x.seed}: ${fmt(x)}`).join("; ")}  [M, this run]`);
  const three = (x) => !x.r.es.end && x.lanes.length === 3 && x.lanes[0].dir === x.lanes[2].dir && x.lanes[1].dir !== x.lanes[0].dir;
  check([...once, ...again, ...during].every(three), `the case arose: on ${stalkSeeds.length} seeds, with and without the second tap, the car changed lane three times, there, back, and there again, with no end to the run  [M, this run]`);
  check(once.every((x) => x.lanes[0].lead >= 2), `the case arose: the first change of each run was signalled, with a lead of ${once.map((x) => x.lanes[0].lead?.toFixed(1)).join(", ")} s  [M, this run]`);
  check(once.every((x) => x.offAfterFirst.length >= 19 && x.offAfterFirst.every((o) => o.stalk === null && o.sig === null)), "after the first change the stalk is off: the button (HighwayRun's) and the car's signal, every tick of the second after the change, on every seed  [M, this run]");
  check(once.every((x) => x.lanes[2].lead == null), `so the third change, the same way as the first with no new tap, has no lead and pays nothing: ${once.map((x) => x.lanes[2].lead ?? "none").join(", ")}  [M, this run]`);
  check(again.every((x) => x.lanes[2].lead >= 2), `and the control: tapped again at 20 s, the third change has its own lead, ${again.map((x) => x.lanes[2].lead?.toFixed(1)).join(", ")} s  [M, this run]`);
  check(during.every((x) => x.atSecond.length === 1 && x.lanes[1].t - x.r.es.t0 > 17), `the case arose: tapped at 17 s, the stalk was put on the next way while the car was still changing back, on every seed (the change back at ${during.map((x) => (x.lanes[1].t - x.r.es.t0).toFixed(1)).join(", ")} s)  [M, this run]`);
  check(during.every((x) => x.atSecond[0].stalk === (x.d < 0 ? "left" : "right") && x.atSecond[0].sig === (x.d < 0 ? "left" : "right") && x.lanes[2].lead >= 2), `and the change back did not cancel it (a signal for the next move stays): the button and the car's signal both still on at that tick, and the third change has its lead, ${during.map((x) => x.lanes[2].lead?.toFixed(1)).join(", ")} s  [M, this run]`);
  check(/if \(sent && !hs\.me\.signal\) ctl\.state\.signal = null/.test(read("src/game/HighwayRun.js")), "and the screen turns the button off when the car's signal comes back off  [source text]");

}
