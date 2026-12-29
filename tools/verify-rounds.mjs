/* =====================================================================
   THE SHORT GAME'S OWN CHECK (WORK-game-slice2 section 8; GAME.md).
   A round is one frozen decision: the car at its line, hold or go.

   THE POLICIES (tools/lib/round-drive.mjs) READ THE OPENINGS THEMSELVES, tick
   by tick, with crossing.js openTo -- never the round's own record -- so the
   round's timing is compared with a second statement of the same quantity.

   1. EVERY POOLED SEED BUILDS, and what the freeze shows is the pool's.
   2. THE ORACLE PASSES EVERY POOLED SEED, and in the wait pool it waited.
   3. GOING AT ONCE IS RIGHT IN `now` AND WRONG IN `wait`.
   4. GO WORKS WHEN THE WAY IS SHUT.
   5. THE TIMING TABLE, on real runs.
   6. THE RESTATED CONSTANT, held to crossing.js's own text.
   7. DETERMINISTIC.
   8. failedToYield (slice 1's rule, unchanged): the eager policy is the GO.
   9. THE VERDICT TABLE, on stated inputs.
  (slice 5: 12 holds the decision FRAME and the time filter, 13 the stopping order, 14 forcedBrake and threading the needle, 15 the playback and
   the gestures as source text.)

   Every negative assertion carries its own line asserting the case arose.
   ===================================================================== */
import { BODY, resolveBody } from "../src/iso/body.js";
import { GAME_BODY, withGameBody } from "../src/game/look.js";
import { readFileSync } from "node:fs";
import { gameLookChecks } from "./lib/game-look-check.mjs";
import { levelChecks } from "./lib/levels-check.mjs";
import { slice17Checks } from "./lib/slice17-check.mjs";
import { slice24Checks } from "./lib/slice24-check.mjs";
import { isDeepStrictEqual } from "node:util";
import { TYPES, POOLS_RUN, drawSet, SET_SIZE, HAZARD_MIN, SIGNAL_TYPES, SIGNAL_POOLS_RUN, SIGNAL_MIN, signalCrossroads, arterialSignal, ARTERIAL_POOLS_RUN, POOL_REPORTS, MERGE_TYPES, YIELD_TYPES, MERGE_POOLS_RUN, MERGE_POOL_REPORTS, yieldEntry, accelEntry } from "../src/game/rounds.js";
import { movementLight, lightAt } from "../src/sim/signal.js";
import { playerArrow, playerBall } from "../src/game/box.js";
import { playerLight, impededBy, openFor, toDecision, toDecisionFrom, startRound, roundTick, press, release, setTarget, stopNow, clearOfBox, outOfTurn, freeButForPlayer, roundWorld, verdictOf, timingStars, timingOf, signalTap, entitledAtGo, UNDUE, LAUNCH_SPAN, AT_LINE, FRONT_CLEAR, LIMIT, KMH } from "../src/game/round.js";
import { DEAD, RANGE_OF, rangeOf, targetOf, offsetOf, thumbTarget, zoneRect, isTap, TAP_MS, mergeRects } from "../src/game/control.js";
import { mergePlan, gapFor, kappaOf } from "../src/sim/lanechange.js";
import { hazardRun, cwAheadOf } from "./lib/hazard-drive.mjs";
import { crosswalksOf } from "../src/sim/peds.js";
import { accelFor, sliderFor, T_MAX, NEUTRAL, resistance } from "../src/sim/player.js";
import { BOOST, HARD_AT, LAG_M, EASE_BACK, SHAKE_PX, SHAKE_S, SMOKE_S, STREAKS_MAX, newBoost, boostStep, isHard, hardShare, lagOf, shakeOf, streaksOf, spawnPuffs } from "../src/game/boost.js";
import { createHash } from "node:crypto";
import { limitAt } from "../src/sim/graph.js";
import { autoInput } from "../src/game/autopilot.js";
import { HARSH_AT } from "../src/sim/traffic.js";
import { DT } from "../src/sim/crossing.js";
import { pageMore, pageLeft, PAGE_STEPS } from "../src/sim/pace.js";
import { driveDecision, oracle, eager, late, creep, tracker, openOf, offset, driveMerge, mergeOracle, mergeEager, mergeAfter, mergeNever } from "./lib/round-drive.mjs";
import { readReactions, owedTo, SPEC, turnAtGo } from "./lib/reaction-read.mjs";
import { drawReasoning, claimsOf, whyWords, wayBar, BAR_PAST, BAR_FROM_BOTTOM, CLAIM_RED, CLAIM_GREY } from "../src/game/reason.js";
import { poseOnGraph as poseOnGraphR } from "../src/sim/graph.js";
import { loadMap } from "../src/map/load.js";
import { openTo, AT_REST, atNode, blockedBy, conflictOf, CAR, poseOf, carriedWorld, carriedPose } from "../src/sim/crossing.js";
import { viewOf } from "../src/iso/project.js";
import { UP_HEADING } from "../src/iso/chase.js";
import { driverPose, carriedPlayer } from "../src/sim/drive.js";
import { poseOnGraph } from "../src/sim/graph.js";
import { relevantIds, screechAt, settleAt, introAt, frameCamera, decisionFrame, skidLines, stopOrder, SAME_MOMENT, FAST, speedOf, SCREECH, SETTLE, INTRO_END, replayAt, ghostOf, GHOST_INSET, GHOST_ALPHA, ARRIVE_WITHIN, SCREECH_MIN_M, REPLAY, REPLAY_RATE } from "../src/game/stage.js";
import { lenOf } from "../src/sim/traffic.js";
import { aheadOf } from "../src/sim/drive.js";
import { REACTION_FLOOR } from "../src/core/perception.js";
import { END_WORDS, WORDS, delayWords } from "../src/game/words.js";

let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
const ids = (v) => v.faults.map((f) => f.id);
const pathOf = (rs) => rs.world.course.at[rs.me.k].layout.paths[rs.me.route];
const pct = (a, b) => `${a} of ${b}`;
const stat = (xs) => { const s = xs.slice().sort((a, b) => a - b); return xs.length ? `min ${s[0].toFixed(2)}, median ${s[s.length >> 1].toFixed(2)}, max ${s[s.length - 1].toFixed(2)}` : "none"; };

/* Every pooled seed, as { type, pool, seed }. */
const POOLED = TYPES.flatMap((type) => ["now", "wait"].flatMap((pool) => type.pools[pool].map((seed) => ({ type, pool, seed }))));
const tag = (x) => `${x.type.id}/${x.pool ?? "-"}#${x.seed}`;

console.log(`\n0. THE POOLS (${POOLS_RUN})`);
for (const type of TYPES) {
  console.log(`        ${type.id}: ${type.cars} cars, now ${type.pools.now.length}, wait ${type.pools.wait.length}`);
  check(type.pools.now.length >= 5 && type.pools.wait.length >= 5, `${type.id}: at least 5 seeds in each pool (now ${type.pools.now.length}, wait ${type.pools.wait.length})`);
  const l = loadMap(type.map());
  const odd = (l.warnings ?? []).filter((w) => w.code !== "snapped-join");
  check(l.ok === true && odd.length === 0, `${type.id}: the map loads ok with no warning but the loader's note that roads end at the intersection`);
}

console.log("\n1. EVERY POOLED SEED BUILDS, AND THE FREEZE SHOWS THE POOL'S OWN CASE");
const frozenOf = new Map();
{
  const bad = [], notAtLine = [], notStopped = [], notFront = [], wrongOpen = [];
  let openNow = 0, shutWait = 0;
  for (const x of POOLED) {
    const rs = toDecision(x.type, x.seed, x.type.cars);
    if (!rs) { bad.push(tag(x)); continue; }
    frozenOf.set(tag(x), rs);
    const p = pathOf(rs);
    if (!(rs.me.v < AT_REST && Math.abs(p.stopAt - (rs.me.s + lenOf(rs.me) / 2)) <= AT_LINE)) notAtLine.push(tag(x));
    if (rs.me.stoppedAt == null) notStopped.push(tag(x));
    /* The check's own statement of "at the front": no other car of this leg ahead within FRONT_CLEAR bumper to bumper. */
    const L = rs.world.course.at[rs.me.k].layout;
    const ahead = rs.world.actors.some((a) => a.id !== rs.me.id && !a.shadow && L.paths[a.route]?.from === p.from && (a.k ?? 0) === (rs.me.k ?? 0) && a.s > rs.me.s && a.s - rs.me.s - lenOf(a) / 2 - lenOf(rs.me) / 2 < FRONT_CLEAR);
    if (ahead) notFront.push(tag(x));
    const open = openTo({ ...rs.me, caution: 1 }, rs.world, 1);
    if (open === (x.pool === "now")) { if (open) openNow++; else shutWait++; } else wrongOpen.push(tag(x));
  }
  check(POOLED.length >= 40, `EXPOSURE: ${POOLED.length} pooled seeds, at least 40`);
  check(bad.length === 0, `every pooled seed reaches its decision point${bad.length ? ` -- not ${bad.slice(0, 6).join(" ")}` : ""}`);
  check(notAtLine.length === 0, `the car is at rest with its front bumper within ${AT_LINE} m of the line in every one${notAtLine.length ? ` -- not ${notAtLine.slice(0, 6).join(" ")}` : ""}`);
  check(notStopped.length === 0, `its stop is counted in every one${notStopped.length ? ` -- not ${notStopped.slice(0, 6).join(" ")}` : ""}`);
  check(notFront.length === 0, `it is at the front in every one (no car of its leg within ${FRONT_CLEAR} m ahead)${notFront.length ? ` -- not ${notFront.slice(0, 6).join(" ")}` : ""}`);
  check(openNow >= 20 && shutWait >= 20, `EXPOSURE: open at the freeze in ${openNow} now seeds, shut in ${shutWait} wait seeds, at least 20 each`);
  check(wrongOpen.length === 0, `the way is open at the freeze in every now seed and shut in every wait seed (pools are not stale)${wrongOpen.length ? ` -- not ${wrongOpen.slice(0, 6).join(" ")}` : ""}`);
}

/* THE RELEVANT CARS, THE CHECK'S OWN STATEMENT (slice 5): another road user at the player's node whose path conflicts with the player's route
   and which is not yet past that conflict (the sim's own test, stated here from conflictOf and CAR), AND one of: standing at its line with its
   stop counted (`stoppedAt`) and not going; in the box (past its stop line) or going; or arriving -- its distance to ITS conflict over its speed
   at most 4.0 s [invented, the spec's]. Stated here and not read from stage.js, which is what is under test. Returns [{ a, why, secs }] for
   the conflicting cars not yet past, `why` null for the ones the time filter drops. */
const ARRIVE = 4.0;
function conflictingNow(rs) {
  const k = rs.me.k ?? 0, L = rs.world.course.at[k].layout, out = [];
  for (const a of atNode(rs.world, rs.world.actors, k)) {
    if (a.id === rs.me.id || a.shadow || a.player || a.route == null) continue;
    const hit = conflictOf(L, rs.me.route, a.route);
    if (!hit || a.s > hit.clearOf + CAR.length / 2 + (lenOf(a) - CAR.length)) continue;
    const q = L.paths[a.route], meet = conflictOf(L, a.route, rs.me.route), secs = meet && a.v > AT_REST ? (meet.a - a.s) / a.v : Infinity;
    let why = null;
    if (a.going || a.s >= q.stopAt) why = "box";
    else if (a.v < AT_REST && a.stoppedAt != null) why = "line";
    else if (secs <= ARRIVE) why = "arriving";
    /* ...or the sim's own sound driver must yield to it, however far out (review, 25 November): the car that makes it a wait round is shown. */
    else if (blockedBy({ ...rs.me, caution: 1 }, a, L, 1, rs.world.t)) why = "holds";
    out.push({ a, why, secs });
  }
  return out;
}

/* THE RING, READ BY THE CHECK ITSELF (section 11): one observation of a round state. The expectations are stated here from the sim's own
   calls (atNode, conflictOf, blockedBy) and not read from stage.js, which only supplies the ringed set under test. */
const relScan = { ticks: 0, holds: 0, farHolds: 0, missed: [], pastCars: 0, ringedPast: [], ringedNoConflict: [], withRing: 0, mismatch: [], dropped: 0, kept: 0 };
function observeRing(rs, acc) {
  const k = rs.me.k ?? 0, L = rs.world.course.at[k].layout, sound = { ...rs.me, caution: 1 }, t = rs.world.t;
  const ringed = new Set(relevantIds(rs.world, rs.me));
  const own = conflictingNow(rs), want = new Set(own.filter((c) => c.why).map((c) => c.a.id));
  acc.ticks++;
  acc.dropped += own.filter((c) => !c.why).length; acc.kept += want.size;
  if (ringed.size) acc.withRing++;
  if (ringed.size !== want.size || [...ringed].some((id) => !want.has(id))) acc.mismatch.push(`${rs.def.id}@${t.toFixed(2)}`);
  for (const a of atNode(rs.world, rs.world.actors, k)) {
    if (a.id === rs.me.id || a.shadow || a.player) continue;
    const hit = conflictOf(L, rs.me.route, a.route);
    /* PAST ITS CONFLICT: a car's `s` beyond where its path stops conflicting with the player's, with its length (the sim's own reading, blockedBy). */
    const past = !!hit && a.s > hit.clearOf + CAR.length / 2 + (lenOf(a) - CAR.length);
    if (blockedBy(sound, a, L, 1, t)) {
      acc.holds++;
      /* A holding car the time filter dropped is one the sound driver's CONSERVATIVE gap still waits for, further out than 4 s: counted, not a miss. */
      if (!ringed.has(a.id)) { if (own.some((c) => c.a.id === a.id && !c.why)) acc.farHolds++; else acc.missed.push(`${a.id}@${t.toFixed(2)}`); }
    }
    if (past) { acc.pastCars++; if (ringed.has(a.id)) acc.ringedPast.push(`${a.id}@${t.toFixed(2)}`); }
  }
  for (const id of ringed) {
    const a = rs.world.actors.find((c) => c.id === id);
    if (!a || !conflictOf(L, rs.me.route, a.route)) acc.ringedNoConflict.push(`${id}@${t.toFixed(2)}`);
  }
}

/* THE STOPPING ORDER, READ BY THE CHECK ITSELF (section 13): one observation of a round state at an all-way stop. Every pair of numbered cars with
   different numbers i < j: the later one stopped more than 0.4 s [stated here] after the earlier, and the sim's own blockedBy says (where their
   paths conflict at all) that j must yield to i and i need not yield to j. Pairs sharing a number are exempt (the right-hand rule settles them). */
const orderAcc = { freezes: 0, ticks: 0, numbered: 0, pairs: 0, pairsFreeze: 0, same: 0, flat: 0, youMissing: [], notSorted: [], wrong: [], reverse: [] };
function orderScan(rs, acc, name, atFreeze) {
  const L = rs.world.course.at[rs.me.k].layout, t = rs.world.t, rows = stopOrder(rs.world, rs.me);
  const byId = (id) => rs.world.actors.find((a) => a.id === id) ?? (rs.me.id === id ? rs.me : null);
  if (atFreeze) acc.freezes++; else acc.ticks++;
  acc.numbered += rows.length;
  if (atFreeze && !rows.some((r) => r.you && r.id === rs.me.id)) acc.youMissing.push(name);
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < rows.length; j++) {
    const ri = rows[i], rj = rows[j];
    if (ri.n >= rj.n) { if (i < j && ri.n === rj.n) acc.same++; continue; }
    const ci = byId(ri.id), cj = byId(rj.id);
    if (!(cj.stoppedAt - ci.stoppedAt > 0.4)) acc.notSorted.push(`${name}:${ri.id}<${rj.id}`);
    if (!conflictOf(L, cj.route, ci.route)) { acc.flat++; continue; }
    acc.pairs++; if (atFreeze) acc.pairsFreeze++;
    if (!blockedBy({ ...cj, caution: 1 }, ci, L, 1, t)) acc.wrong.push(`${name}@${t.toFixed(2)}:${rj.id} should yield to ${ri.id}`);
    if (blockedBy({ ...ci, caution: 1 }, cj, L, 1, t)) acc.reverse.push(`${name}@${t.toFixed(2)}:${ri.id} should not yield to ${rj.id}`);
  }
}

console.log("\n2. THE ORACLE (hold until the first opening has run REACTION_FLOOR, then go) PASSES EVERY POOLED SEED");
const holds = [], oracleForced = [], oracleFty = [], oracleNotes = [], goToEnd = [];
{
  const bad = [];
  for (const x of POOLED) {
    /* Slice 3: every waiting tick of a wait seed is also read for who is ringed (section 11), so the relevance is judged on the road as
       it changes and not at the freeze alone. */
    const r = driveDecision(x.type, x.seed, x.type.cars, oracle, x.pool === "wait" ? { onTick: (before) => { if (before.phase === "waiting") { observeRing(before, relScan); if (x.type.id.startsWith("four-way")) orderScan(before, orderAcc, tag(x), false); } } } : {});
    const v = r.verdict;
    if (!(r.rs.end?.why === "through" && v.made === x.type.task && v.stars === 3 && v.faults.length === 0)) bad.push(`${tag(x)}(${r.rs.end?.why},${v.stars}*,[${ids(v)}])`);
    if (ids(v).includes("forcedBrake")) oracleForced.push(tag(x));
    if (ids(v).includes("failedToYield")) oracleFty.push(tag(x));
    if (v.notes.some((n) => n.id === "missedGap") || ids(v).includes("undueDelay")) oracleNotes.push(tag(x));
    if (x.pool === "wait") holds.push(r.rs.decision.goAt - r.rs.decision.decideAt);
  }
  check(bad.length === 0, `all ${POOLED.length} end through, make the task, earn 3 stars with no fault${bad.length ? ` -- not ${bad.slice(0, 6).join(" ")}` : ""}`);
  check(holds.length >= 20 && holds.every((h) => h >= 1.0 - 1e-6), `EXPOSURE: in the ${holds.length} wait seeds the oracle held at least 1.0 s (shortest ${Math.min(...holds).toFixed(2)} s)`);
  console.log(`        oracle hold times in the wait pool: ${stat(holds)} s [M, this run]`);
}

console.log("\n3. GOING AT ONCE IS RIGHT IN now AND WRONG IN wait");
const eagerRuns = [];
{
  for (const x of POOLED) eagerRuns.push({ x, r: driveDecision(x.type, x.seed, x.type.cars, eager) });
  const now = eagerRuns.filter((e) => e.x.pool === "now"), wait = eagerRuns.filter((e) => e.x.pool === "wait");
  check(now.length >= 20 && now.every((e) => e.r.T.freezeOpen === true), `EXPOSURE: ${now.length} now seeds, the way open at the freeze in every one (the check's own openTo)`);
  const notThree = now.filter((e) => e.r.verdict.stars !== 3);
  check(notThree.length === 0, `eager in every now seed: 3 stars${notThree.length ? ` -- not ${notThree.slice(0, 6).map((e) => `${tag(e.x)}(${e.r.rs.end?.why},${e.r.verdict.stars}*,[${ids(e.r.verdict)}])`).join(" ")}` : ""}`);
  check(wait.length >= 20 && wait.every((e) => e.r.T.freezeOpen === false), `EXPOSURE: ${wait.length} wait seeds, the way shut at the freeze in every one (the check's own openTo)`);
  /* SLICE 5 (section 4): going early is no longer a star penalty in itself, so slice 4's "never 3 stars" and "at most 1 star" lines are gone;
     what the early GO did to the traffic is judged in section 14 (forcedBrake, threaded). */
  const fty = wait.filter((e) => ids(e.r.verdict).includes("failedToYield")), hit = wait.filter((e) => e.r.rs.end?.why === "contact" || ids(e.r.verdict).some((f) => f === "collision" || f === "struckPerson"));
  const hard = wait.filter((e) => ids(e.r.verdict).includes("failedToYield") || e.r.rs.end?.why === "contact");
  console.log(`        eager in the ${wait.length} wait seeds [M, this run]: failedToYield ${fty.length}; contact or a collision ${hit.length}; failedToYield or contact ${hard.length} (${((100 * hard.length) / wait.length).toFixed(0)}%);  0 stars ${wait.filter((e) => e.r.verdict.stars === 0).length}, 1 star ${wait.filter((e) => e.r.verdict.stars === 1).length}, 2 stars ${wait.filter((e) => e.r.verdict.stars === 2).length}, 3 stars ${wait.filter((e) => e.r.verdict.stars === 3).length}`);
}

console.log("\n4. GO WORKS WHEN THE WAY IS SHUT");
{
  const wait = eagerRuns.filter((e) => e.x.pool === "wait");
  const times = wait.filter((e) => e.r.rs.decision.crossedAt != null).map((e) => e.r.rs.decision.crossedAt - e.r.rs.decision.goAt);
  const noCross = wait.filter((e) => e.r.rs.decision.crossedAt == null);
  check(wait.length >= 20 && wait.every((e) => e.r.T.freezeOpen === false), `EXPOSURE: ${wait.length} wait seeds, the way shut at the freeze in every one`);
  check(noCross.length === 0, `the car crossed its line in every one of them${noCross.length ? ` -- not ${noCross.slice(0, 6).map((e) => `${tag(e.x)}(${e.r.rs.end?.why})`).join(" ")}` : ""}`);
  check(times.length > 0 && times.every((t) => t <= 3.0 + 1e-6), `...within 3.0 s of GO in every one (worst ${times.length ? Math.max(...times).toFixed(2) : "-"} s; ${stat(times)}) [M, this run]`);
}

{
  /* THE AUTOPILOT'S RULE "ignore a line stop marker before the line while going" is exercised only if such a marker ever appears in `go`
     before the line. Counted on the eager runs, tick by tick (aheadOf on the world before the tick). Zero means the rule is dead code on
     these seeds and a sabotage of it cannot fail anything: CANNOT TELL, reported, never a pass. */
  let markers = 0, goTicks = 0;
  const waitSeeds = POOLED.filter((p) => p.pool === "wait");
  for (const x of waitSeeds) {
    driveDecision(x.type, x.seed, x.type.cars, eager, { onTick: (before) => {
      if (before.phase !== "gone" || before.decision.crossedAt != null || before.me.v < 0.3) return;
      goTicks++;
      if (aheadOf(before.me, before.world.course, before.world).stop?.line) markers++;
    } });
  }
  console.log(`        line stop markers met in go before the line: ${markers} in ${goTicks} moving ticks of ${waitSeeds.length} eager runs [M, this run]`);
  if (markers === 0) console.log("        CANNOT TELL: no line marker ever appeared before the line in go, so the autopilot's rule to ignore it is not exercised here and nothing above would fail if it were removed");
}

console.log("\n5. THE TIMING TABLE, ON REAL RUNS (late(x): go at the first opening plus x)");
{
  const waitSeeds = POOLED.filter((x) => x.pool === "wait");
  for (const [x, stars, undue] of [[0.5, 3, false], [1.8, 2, false], [3.0, 1, false], [4.5, 1, true]]) {
    const runs = waitSeeds.map((s) => ({ s, r: driveDecision(s.type, s.seed, s.type.cars, () => late(x)) }));
    const kept = runs.filter((e) => e.r.T.goneIn === true), skipped = runs.length - kept.length;
    const wrong = kept.filter((e) => e.r.verdict.timingStars !== stars || ids(e.r.verdict).includes("undueDelay") !== undue);
    const off = kept.filter((e) => Math.abs(e.r.verdict.delay - (e.r.T.goAt - e.r.T.first.from)) > 1e-6 || Math.abs(e.r.verdict.delay - x) > 0.051);
    console.log(`        late(${x}): kept ${kept.length}, skipped ${skipped} (the opening did not stay open) [M, this run]`);
    check(kept.length >= 10, `late(${x}): EXPOSURE ${kept.length} wait seeds where the opening stays open long enough, at least 10`);
    check(wrong.length === 0, `late(${x}): ${stars} timing stars${undue ? " and undueDelay" : " and no undueDelay"} in every one of ${kept.length}${wrong.length ? ` -- not ${wrong.slice(0, 4).map((e) => `${tag(e.s)}(${e.r.verdict.timingStars}*, delay ${e.r.verdict.delay?.toFixed(2)})`).join(" ")}` : ""}`);
    check(off.length === 0, `late(${x}): the round's delay is the check's own (go minus the first opening's start) and within a tick of ${x} s in every one${off.length ? ` -- not ${off.slice(0, 4).map((e) => tag(e.s)).join(" ")}` : ""}`);
  }
  /* The praise and the notes on the table's two ends, said. */
  const r = driveDecision(waitSeeds[0].type, waitSeeds[0].seed, waitSeeds[0].type.cars, () => late(0.5));
  check(r.verdict.delay != null && delayWords(r.verdict.delay, r.verdict.openAtFreeze).startsWith("You went 0.5 s after the road was clear"), `the delay is said: "${delayWords(r.verdict.delay, r.verdict.openAtFreeze)}"`);
  check(delayWords(1.44, true) === "The road was clear when you arrived; you went after 1.4 s.", "and, when the way was open at the freeze, as the spec words it");
}

console.log("\n6. THE RESTATED CONSTANT");
{
  /* round.js's UNDUE restates crossing.js's `const UNDUE_AT = 4.0;` (not exported; exporting it is an edit under src/sim). This is the one place the two are held together. */
  const src = readFileSync(new URL("../src/sim/crossing.js", import.meta.url), "utf8");
  const m = /const UNDUE_AT = ([0-9.]+);/.exec(src);
  check(!!m, "crossing.js has a line `const UNDUE_AT = <n>;` (the exposure: the text was found)");
  check(m && Number(m[1]) === UNDUE, `round.js UNDUE (${UNDUE}) equals crossing.js UNDUE_AT (${m?.[1]})`);
  /* stage.js's SAME_MOMENT restates crossing.js's `const SAME_MOMENT = 0.4;` (line 661, not exported), the sim's own tie tolerance between two stops. */
  const sm = /const SAME_MOMENT = ([0-9.]+);/.exec(src);
  check(!!sm, "crossing.js has a line `const SAME_MOMENT = <n>;` (the exposure: the text was found)");
  check(sm && Number(sm[1]) === SAME_MOMENT, `stage.js SAME_MOMENT (${SAME_MOMENT}) equals crossing.js SAME_MOMENT (${sm?.[1]})`);
}

console.log("\n7. DETERMINISTIC");
{
  const x = POOLED.find((p) => p.pool === "wait");
  const a = driveDecision(x.type, x.seed, x.type.cars, () => late(1.8)), b = driveDecision(x.type, x.seed, x.type.cars, () => late(1.8));
  check(a.ticks > 100 && a.rs.end != null, `the run arose (${a.ticks} ticks, ended ${a.rs.end?.why})`);
  check(isDeepStrictEqual(a.verdict, b.verdict) && isDeepStrictEqual(a.rs.me, b.rs.me) && a.rs.world.t === b.rs.world.t, `the same type, seed, cars and policy twice: the same verdict, car and clock (${a.rs.world.t.toFixed(2)} s)`);
  const s1 = drawSet(12345), s2 = drawSet(12345), s3 = drawSet(54321);
  check(s1.length === SET_SIZE && isDeepStrictEqual(s1.map((r) => [r.type.id, r.pool, r.seed]), s2.map((r) => [r.type.id, r.pool, r.seed])), `a set seed draws the same ${SET_SIZE} rounds twice`);
  check(!isDeepStrictEqual(s1.map((r) => r.seed), s3.map((r) => r.seed)) || !isDeepStrictEqual(s1.map((r) => r.type.id), s3.map((r) => r.type.id)), "and another set seed draws other rounds");
  /* REVISED IN SLICE 23: yield-merge is drawn into a plain slot with chance P_YIELD (tools/verify-highway.mjs 10 holds how often) and accel-merge has left the set, so a set no longer holds one of EVERY type; it holds one of each type that is still certain. The two it may lack are named, and 10 of verify-highway holds that they are the only difference. */
  check((() => { const ids = s1.slice(0, 4).map((r) => r.type.id.replace("-hazard", "")), y = ids.filter((i) => i === "yield-merge").length; return new Set(ids).size === 4 && ids.every((i) => i === "yield-merge" || TYPES.some((t) => t.id === i)) && TYPES.filter((t) => !ids.includes(t.id)).length === y; })(), "a set holds one of each type, but for the slots yield-merge took (a hazard round counts as its type; the four plain slots are distinct, and each type missing was replaced by a yield-merge)");
  check(s1.slice(0, 4).filter((r) => r.type.id === "yield-merge").length >= 1, "the case arose: the set drawn for this seed holds a yield-merge, so the replacement clause was exercised");
  /* Over many sets: wait drawn at about P_WAIT. [instrument: a tolerance wide enough for 400 draws] */
  let w = 0, n = 0, all = 0, hz = 0, hw = 0;
  /* REVISED IN SLICE 19 (the set is seven, the highway drive last): the highway round has a `now` pool only and is no decision to wait or go, so it is counted apart from the wait share (as a hazard round is) and n + hz + hw is all. */
  for (let i = 1; i <= 80; i++) for (const r of drawSet(i)) { all++; if (r.pool === "hazard") hz++; r.type.pools[r.pool].includes(r.seed) || failed++; if (r.type.highway) { hw++; continue; } if (r.pool === "hazard") continue; n++; if (r.pool === "wait") w++; }   // slice 8: a hazard round is neither wait nor now; the share is of the plain draws
  check(all === 80 * SET_SIZE && n + hz + hw === all && Math.abs(w / n - 0.7) < 0.08, `over 80 sets, the wait pool is drawn ${((100 * w) / n).toFixed(0)}% of the plain draws (0.7 asked; ${hz} of ${all} draws were hazard rounds, ${(100 * hz / all).toFixed(0)}% against HAZARD_P 35% from the types that have a pool), every seed from its own pool [M, this run]`);
}

console.log("\n8. failedToYield IS A REACTION (SLICE 13; Jay, 1 December): slice 1's pull-away and entry lines are retired, the rule itself is section 25");
{
  /* SLICE 13 RETIRES THIS SECTION'S SLICE 1 LINES, it does not loosen them: Jay ruled that going into a gap is a failure to yield only if a driver with the right of way
     REACTS ("I feel like I'm being punished for gaps I can cleanly get through"). The lines that held `failedToYield` to the way having been shut at the pull-away or
     at the entry (the stop rule's "pulling away from a stop sign while somebody who stopped first waits" among them) asserted the rule Jay replaced; what replaces each is
     in section 25, which reads the rule from the sim's own calls with a second statement of it. What stays here is what was never about the rule's shape. */
  const oracleRuns = POOLED.slice(0, 60).map((x) => driveDecision(x.type, x.seed, x.type.cars, oracle));
  const pulled = oracleRuns.filter((r) => r.rs.decision.launch != null);
  check(pulled.length >= 30 && pulled.every((r) => !ids(r.verdict).includes("failedToYield")), `oracle control: it pulled away from rest at the line in ${pulled.length} of ${oracleRuns.length} runs, at least 30, and has failedToYield in none`);
  /* The fault is raised in ONE place, the reaction. Source text: a second `id: "failedToYield"` is a second rule. */
  const src = readFileSync(new URL("../src/game/round.js", import.meta.url), "utf8");
  check((src.match(/id: "failedToYield"/g) ?? []).length === 1 && /for \(const f of r\.found\) \{\s*if \(f\.fty\) events\.push\(\{ id: "failedToYield"/.test(src), "round.js raises failedToYield in exactly one place, from reactionsOf's findings, and nowhere at the pull-away or the entry (source text)");
}

console.log("\n9. THE VERDICT TABLE, ON STATED INPUTS");
{
  const type = TYPES[0];
  const ev = (id, severity, extra = {}) => ({ id, t: 1, severity, praise: false, ...extra });
  const rs = (events, { made = type.task, end = { why: "through" }, timing = null, openings = [], decideAt = 0 } = {}) => ({ def: type, events, end, decision: { made, timing, openings, decideAt } });
  const stars = (events, o) => verdictOf(rs(events, o)).stars;
  const inside = (delay, extra = {}) => ({ kind: "inside", delay, from: 0, missedGap: false, atFreeze: false, ...extra });
  check(stars([]) === 3, "no event, through: 3 stars");
  check(stars([ev("underLimit", 1)]) === 2 && stars([ev("stoppedShort", 2)]) === 2, "worst fault severity 1 or 2: 2 stars");
  check(stars([ev("harshBraking", 3)]) === 1 && stars([ev("rolledStop", 4)]) === 1, "worst fault severity 3 or 4: 1 star");
  check(stars([ev("failedToYield", 5)]) === 0 && stars([ev("collision", 5), ev("underLimit", 1)]) === 0, "any fault of severity 5: 0 stars, whatever else");
  check(stars([], { end: { why: "time" } }) === 0 && stars([], { end: { why: "contact" } }) === 0 && stars([], { end: { why: "edge" } }) === 0, "a round that did not end through: 0 stars, with no fault at all");
  check(stars([ev("underLimit", 1)], { made: "left" }) === 2 && verdictOf(rs([], { made: "left" })).faults.some((f) => f.id === "wrongTurn" && f.severity === 2), "another turn than the task adds wrongTurn at severity 2");
  const two = verdictOf(rs([ev("harshBraking", 3), ev("harshBraking", 3), ev("underLimit", 1)]));
  check(two.faults.length === 2 && two.faults.find((f) => f.id === "harshBraking").count === 2, "each id once, with a count (two harshBraking is one entry of 2)");
  const by = verdictOf(rs([{ id: "struckBy", t: 1, severity: 4, praise: false, noFault: true }]));
  check(by.faults.length === 0 && by.stars === 3 && by.notes.length === 1, "being struck through no fault is no fault: 3 stars, said as a note");
  const pr = verdictOf(rs([{ id: "letIn", t: 1, severity: 1, praise: true }, { id: "streak", t: 1, severity: 2, praise: true }]));
  check(pr.praise.length === 1 && pr.praise[0].words === WORDS.letIn, "praise with words is shown, praise with none is not");
  /* REVISED IN SLICE 19: the highway drive can end on a missed exit, a fourth not-finished reason with words (the intersection rounds never end on it). */
  check(Object.keys(END_WORDS).sort().join() === "contact,edge,missedExit,ranOut,time", "the five not-finished reasons have words (slice 19 added missedExit, slice 23 ranOut)");
  /* THE TIMING, stated: the stars by delay, the lower of timing and faults, the notes. */
  check([0, 1.0].every((d) => stars([], { timing: inside(d) }) === 3) && [1.01, 2.5].every((d) => stars([], { timing: inside(d) }) === 2) && [2.51, 3.9].every((d) => stars([], { timing: inside(d) }) === 1), "stars by delay: up to 1.0 s 3, up to 2.5 s 2, later 1");
  check(timingStars({ kind: "early" }) === 3 && timingStars(null) === 3, "going early is not a timing fault (3 timing stars: what it did to the traffic is the verdict's); no timing yet: no limit");
  const u = verdictOf(rs([], { timing: inside(UNDUE) })), u2 = verdictOf(rs([], { timing: inside(UNDUE - 0.05) }));
  check(u.faults.some((f) => f.id === "undueDelay" && f.severity === 2) && u.stars === 1 && !u2.faults.some((f) => f.id === "undueDelay"), `undueDelay (severity 2) at ${UNDUE} s and not a tick before; 1 star`);
  check(stars([ev("underLimit", 1)], { timing: inside(0.2) }) === 2 && stars([ev("harshBraking", 3)], { timing: inside(0.2) }) === 1, "the lower of the timing and the fault table: a quick go with a fault keeps the fault's stars");
  const early = { kind: "early", delay: null, missedGap: false };
  const e1 = verdictOf(rs([], { timing: early })), e2 = verdictOf(rs([ev("failedToYield", 5)], { timing: early })), e3 = verdictOf(rs([ev("forcedBrake", 3)], { timing: early })), e4 = verdictOf(rs([ev("collision", 5)], { timing: early })), e5 = verdictOf(rs([], { timing: early, end: { why: "contact" } })), e6 = verdictOf(rs([], { timing: inside(0.3) }));
  check(e1.stars === 3 && e1.praise.some((x) => x.id === "threaded" && x.words === "Threaded the needle.") && !e1.notes.some((n) => n.id === "early"), "early with nothing forced: threaded, 3 stars, praised in the words, and no note");
  check(e2.stars === 0 && !e2.praise.some((x) => x.id === "threaded") && e4.stars === 0 && !e4.praise.some((x) => x.id === "threaded") && e5.stars === 0 && !e5.praise.some((x) => x.id === "threaded"), "early with failedToYield, a collision or an ended-by-contact round: 0 stars and not threaded");
  check(e3.stars === 1 && e3.faults.some((f) => f.id === "forcedBrake" && f.severity === 3 && f.words === "You made another driver brake hard.") && !e3.praise.some((x) => x.id === "threaded"), "forcedBrake is a severity-3 fault in the words, 1 star, and the GO is not threaded");
  check(!e6.praise.some((x) => x.id === "threaded") && stars([ev("forcedBrake", 3)], { timing: inside(0.2) }) === 1, "a GO inside an opening is never threaded; a forcedBrake costs a timely GO its stars too (a consequence is a consequence)");
  check(!verdictOf(rs([ev("dawdling", 2)], { timing: inside(4.2) })).faults.some((f) => f.id === "dawdling") && verdictOf(rs([ev("dawdling", 2)], { timing: inside(4.2) })).faults.some((f) => f.id === "undueDelay"), "waiting is said once: with a timing verdict, dawdling is not a fault beside undueDelay");
  check(verdictOf(rs([], { timing: inside(0.3, { missedGap: true }) })).notes.some((n) => n.id === "missedGap"), "missedGap is a note");
  /* THE DELAY RUNS FROM THE FIRST OPENING, as the sim reads Jay's undue-delay band (crossing.js, above UNDUE_AT), not from the stretch
     finally taken. Stated, because the pooled runs cannot tell the two apart: sabotaged to the stretch taken, every real run still
     passed (review, 25 November). */
  const fo = timingOf([{ from: 10, to: 11 }, { from: 13, to: null }], 10, 13.5), late = timingOf([{ from: 10.2, to: 10.3 }, { from: 12, to: null }], 10, 12.5);
  check(fo.kind === "inside" && Math.abs(fo.delay - 3.5) < 1e-6 && fo.missedGap === false, `an opening let pass and a later one taken: the delay is from the first (3.5 s, not 0.5; got ${fo.delay?.toFixed(2)})`);
  check(late.kind === "inside" && Math.abs(late.delay - 0.5) < 1e-6, `a flicker shorter than REACTION_FLOOR was never an opening: the delay is from the real one (0.5 s; got ${late.delay?.toFixed(2)})`);
  check(verdictOf(rs([], { timing: inside(0.3) })).praise.some((p) => p.id === "quick" && p.words === "Right on time.") && !verdictOf(rs([], { timing: inside(2) })).praise.some((p) => p.id === "quick"), "quick is praise at 3 timing stars and at no other");
  check(verdictOf(rs([], { timing: inside(0), openings: [{ from: 0, to: null }], decideAt: 0 })).openAtFreeze === true && verdictOf(rs([], { timing: inside(1), openings: [{ from: 2, to: null }], decideAt: 0 })).openAtFreeze === false, "openAtFreeze says whether the first opening is the freeze moment");
  check(["undueDelay", "forcedBrake", "threaded", "missedGap", "quick"].every((id) => WORDS[id]) && !("early" in WORDS), "the words exist, and the dropped note `early` has none");
}

console.log("\n10. THE GAME'S BODY MOTION (Jay, 25 November: overemphasize it, so arrivals and movement read at a glance)");
{
  /* Stated here, not read from look.js: at least double the amplitude, less damping than the shared table, for every vehicle kind. */
  for (const kind of Object.keys(BODY)) {
    const base = BODY[kind], g = resolveBody(kind, GAME_BODY);
    check(g.roll >= 2 * base.roll - 1e-9 && g.pitch >= 2 * base.pitch - 1e-9 && g.rollZeta < base.rollZeta && g.pitchZeta < base.pitchZeta,
      `${kind}: the game's body moves at least twice as far (roll ${base.roll} to ${g.roll.toFixed(2)}, pitch ${base.pitch} to ${g.pitch.toFixed(2)} degrees per m/s^2) and is less damped (${base.rollZeta} to ${g.rollZeta.toFixed(2)})`);
  }
  const T0 = TYPES[0], { world } = roundWorld({ ...T0, seed: T0.pools.wait[0], cars: T0.cars });
  const sc = { world }, out = withGameBody(sc);
  check(world.actors.length > 0, `EXPOSURE: a round's world has ${world.actors.length} actors to dress`);
  check(out.world.actors.every((a) => a.bodyMods === GAME_BODY) && world.actors.every((a) => a.bodyMods === undefined), "every actor drawn carries the game's modifiers, and the sim's own world is untouched");
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/actorsOf\(withGameBody\(rp \? \{ \.\.\.sc, world \} : sc\), carry, body\)/.test(src), "the screen draws through withGameBody (slice 6: of the replayed world while the intro plays, of the sim's own otherwise) (source text: a React screen no check can run to a frame)");
}

console.log("\n11. THE STAGING (slice 3): the arrival recorded, the screech, the ringed traffic, the cameras");
{
  const rsOf = (x) => frozenOf.get(tag(x));
  const frozen = POOLED.map((x) => ({ x, rs: rsOf(x) })).filter((e) => e.rs);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const lenTrail = (tr) => tr.slice(1).reduce((s, p, i) => s + dist(p, tr[i]), 0);
  check(frozen.length >= 40, `EXPOSURE: ${frozen.length} frozen rounds read, at least 40`);

  /* 1. THE TRAIL. */
  const lastOff = [], short = [], back = [], sShort = [], spans = [];
  for (const { x, rs } of frozen) {
    const tr = rs.decision.trail, p = driverPose(rs.me, rs.world.course);
    if (!tr?.length) { lastOff.push(tag(x)); continue; }
    const e = tr[tr.length - 1];
    if (!(dist(e, p) <= 0.01 && Math.abs(e.z - (p.z ?? 0)) <= 0.01 && Math.abs(e.heading - p.heading) <= 0.5)) lastOff.push(tag(x));
    spans.push(e.t - tr[0].t);
    for (let i = 1; i < tr.length; i++) {
      /* distance along, stated twice: the car's own `s`, and the displacement along the heading it was pointing */
      const h = (tr[i - 1].heading * Math.PI) / 180, along = (tr[i].x - tr[i - 1].x) * Math.cos(h) + (tr[i].y - tr[i - 1].y) * Math.sin(h);
      if (tr[i].s < tr[i - 1].s - 1e-9 || along < -1e-6) { back.push(`${tag(x)}[${i}]`); break; }
    }
  }
  const lens = frozen.filter((e) => e.rs.decision.trail?.length).map((e) => lenTrail(e.rs.decision.trail));
  for (const e of frozen) if (e.rs.decision.trail?.length && lenTrail(e.rs.decision.trail) < 10) short.push(tag(e.x));
  check(lens.length === frozen.length, `every frozen round carries a trail (${lens.length} of ${frozen.length})`);
  check(lastOff.length === 0, `the trail's last entry is the frozen pose, to 1 cm, in every one${lastOff.length ? ` -- not ${lastOff.slice(0, 6).join(" ")}` : ""}`);
  check(lens.length > 0 && short.length === 0, `EXPOSURE: every trail covers at least 10 m of road (shortest ${Math.min(...lens).toFixed(2)} m)${short.length ? ` -- not ${short.slice(0, 6).join(" ")}` : ""}`);
  check(back.length === 0, `its distance along is non-decreasing, by the car's s and by the displacement along its heading, in every one${back.length ? ` -- not ${back.slice(0, 6).join(" ")}` : ""}`);
  check(spans.every((s) => s >= 3.0 - 1e-6), `each trail spans at least 3.0 s of ticks (shortest ${Math.min(...spans).toFixed(2)} s)`);
  console.log(`        trail lengths over ${lens.length} pooled seeds: ${stat(lens)} m; spans ${stat(spans)} s [M, this run]`);

  /* 2. screechAt. */
  const bad0 = [], bad1 = [], notMono = [], notAbrupt = [], notFast = [], notDive = [];
  for (const { x, rs } of frozen) {
    const tr = rs.decision.trail, a = screechAt(tr, 0), b = screechAt(tr, 1), D = dist(tr[0], tr[tr.length - 1]);
    if (!(dist(a, tr[0]) <= 0.01)) bad0.push(tag(x));
    if (!(dist(b, tr[tr.length - 1]) <= 0.01)) bad1.push(tag(x));
    const covered = []; for (let i = 0; i <= 100; i++) covered.push(dist(screechAt(tr, i / 100), tr[0]));
    if (covered.some((c, i) => i && c < covered[i - 1] - 1e-9)) notMono.push(tag(x));
    if (!((covered[100] - covered[90]) / D < 0.1 - 1e-6)) notAbrupt.push(tag(x));
    if (!(covered[10] / D > 0.1 + 1e-6)) notFast.push(tag(x));
    if (!(screechAt(tr, 1).pitch <= (-8 * Math.PI) / 180 && screechAt(tr, 0.5).pitch <= (-8 * Math.PI) / 180 && screechAt(tr, 0).pitch >= -1e-9)) notDive.push(tag(x));
  }
  check(bad0.length === 0 && bad1.length === 0, `screechAt(0) is the trail's first pose and screechAt(1) the frozen pose, each to 1 cm, in every one${bad0.length + bad1.length ? ` -- not ${[...bad0, ...bad1].slice(0, 6).join(" ")}` : ""}`);
  check(notMono.length === 0, `the distance covered is non-decreasing in u (101 samples) in every one${notMono.length ? ` -- not ${notMono.slice(0, 6).join(" ")}` : ""}`);
  check(notAbrupt.length === 0, `the last tenth of u covers less than a tenth of the distance (the stop is abrupt) in every one${notAbrupt.length ? ` -- not ${notAbrupt.slice(0, 6).join(" ")}` : ""}`);
  check(notFast.length === 0, `the first tenth of u covers more than a tenth (the arrival is fast) in every one${notFast.length ? ` -- not ${notFast.slice(0, 6).join(" ")}` : ""}`);
  check(notDive.length === 0, `the nose is down at least 8 degrees at u = 0.5 and at the stop, and level at u = 0, in every one${notDive.length ? ` -- not ${notDive.slice(0, 6).join(" ")}` : ""}`);
  {
    const taus = Array.from({ length: 41 }, (_, i) => (i * SETTLE) / 40), ps = taus.map(settleAt);
    const signs = ps.map((p) => Math.sign(p)).filter((s) => s !== 0);
    let changes = 0; for (let i = 1; i < signs.length; i++) if (signs[i] !== signs[i - 1]) changes++;
    check(ps[0] <= (-8 * Math.PI) / 180 && ps.some((p) => p > 0) && changes === 1 && settleAt(SETTLE) === 0 && settleAt(SETTLE + 1) === 0, `the settle starts nose-down, overshoots nose-up once (${(Math.max(...ps) * 180 / Math.PI).toFixed(2)} degrees at most) and is level at ${SETTLE} s and after [M, this run]`);
  }
  console.log(`        the durations [invented]: screech ${SCREECH} s, settle ${SETTLE} s, intro ${INTRO_END.toFixed(2)} s (no far shot)`);
  check(SCREECH === 0.8 && SETTLE === 0.25 && Math.abs(INTRO_END - 1.05) < 1e-9 && introAt(frozen[0].rs.decision.trail, SCREECH - 0.01).phase === "screech" && introAt(frozen[0].rs.decision.trail, SCREECH + 0.01).phase === "settle" && introAt(frozen[0].rs.decision.trail, INTRO_END).phase === "done", "the intro is a screech of 0.8 s (slice 6, from 0.6) then a settle of 0.25 s, with no far phase (stated here, the spec's)");

  /* THE SKID MARKS. */
  {
    const off = [], notLateral = [], farEnough = [];
    let marked = 0;
    for (const { x, rs } of frozen) {
      const [l, r] = skidLines(rs.decision.trail, 1), e = rs.decision.trail[rs.decision.trail.length - 1];
      if (l.length < 2 || r.length !== l.length) { off.push(tag(x)); continue; }
      marked++;
      if (l.some((q, i) => Math.abs(dist(q, r[i]) - 1.6) > 0.01)) notLateral.push(tag(x));
      const ds = l.concat(r).map((q) => dist(q, e));
      if (Math.max(...ds) > 12 + 1 || Math.min(...ds) < 2.25) farEnough.push(tag(x));
    }
    check(marked === frozen.length && off.length === 0, `EXPOSURE: two skid lines in every one (${marked} of ${frozen.length})`);
    check(notLateral.length === 0 && farEnough.length === 0, `the lines are 1.6 m apart (0.8 m either side of the centre line), lie within the last 12 m, and stop clear of the car's own body (2.25 m from its centre)${notLateral.length + farEnough.length ? ` -- not ${[...notLateral, ...farEnough].slice(0, 6).join(" ")}` : ""}`);
    check(skidLines(frozen[0].rs.decision.trail, 0).every((l) => l.length === 0) && skidLines(frozen[0].rs.decision.trail, 1)[0].length > skidLines(frozen[0].rs.decision.trail, 0.5)[0].length, "the marks grow as the car covers the road: none at u = 0, more at u = 1 than at 0.5");
  }

  /* 3. RELEVANCE (slice 5: the time filter). */
  {
    const waitFrozen = frozen.filter((e) => e.x.pool === "wait"), atFreeze = { ticks: 0, holds: 0, farHolds: 0, missed: [], pastCars: 0, ringedPast: [], ringedNoConflict: [], withRing: 0, mismatch: [], dropped: 0, kept: 0 };
    let firstRinged = 0;
    for (const { rs } of waitFrozen) { const before = atFreeze.withRing; observeRing(rs, atFreeze); if (atFreeze.withRing > before) firstRinged++; }
    const all = { missed: [...atFreeze.missed, ...relScan.missed], ringedPast: [...atFreeze.ringedPast, ...relScan.ringedPast], ringedNoConflict: [...atFreeze.ringedNoConflict, ...relScan.ringedNoConflict], mismatch: [...atFreeze.mismatch, ...relScan.mismatch] };
    check(atFreeze.holds + relScan.holds >= 20, `EXPOSURE: the sim says a car holds the sound driver in ${atFreeze.holds} observations at the freeze and ${relScan.holds} on ${relScan.ticks} waiting ticks (at least 20)`);
    check(all.missed.length === 0, `every car blockedBy says holds the sound driver is ringed, however far out, at the freeze and on every waiting tick${all.missed.length ? ` -- not ${all.missed.slice(0, 6).join(" ")}` : ""}`);
    console.log(`        holding cars further out than 4 s and so not ringed: ${atFreeze.farHolds + relScan.farHolds} of ${atFreeze.holds + relScan.holds} holding observations (the sound driver's gap is conservative) [M, this run]`);
    check(all.mismatch.length === 0, `the ringed set is exactly the check's own relevant set (conflicting, not past, and at its line, in the box, arriving within 4 s, or holding the sound driver) at the freeze and on every waiting tick${all.mismatch.length ? ` -- not ${all.mismatch.slice(0, 6).join(" ")}` : ""}`);
    check(all.ringedNoConflict.length === 0, `no ringed car's path fails to conflict with the player's (conflictOf, the check's own call)${all.ringedNoConflict.length ? ` -- not ${all.ringedNoConflict.slice(0, 6).join(" ")}` : ""}`);
    check(atFreeze.pastCars + relScan.pastCars > 0, `EXPOSURE: ${atFreeze.pastCars + relScan.pastCars} car-observations of a car conflicting but already past its conflict (the case the not-yet-past test is for)`);
    check(all.ringedPast.length === 0, `no car already past its conflict is ringed${all.ringedPast.length ? ` -- ringed past: ${all.ringedPast.slice(0, 6).join(" ")}` : ""}`);
    const share = firstRinged / waitFrozen.length;
    check(waitFrozen.length >= 20 && share >= 0.8, `EXPOSURE: at least one car is ringed at the freeze in ${(100 * share).toFixed(0)}% of ${waitFrozen.length} wait seeds (at least 80% [invented])`);
    if (share < 0.8) console.log(`        FINDING: ${waitFrozen.length - firstRinged} of ${waitFrozen.length} wait seeds show NO ringed car at the freeze: the car the sound driver waits for is more than 4 s out (${atFreeze.farHolds + relScan.farHolds} of ${atFreeze.holds + relScan.holds} holding observations were dropped by the time filter). The 80% line above is slice 3's [invented] floor, left as it was and left RED: the spec's time filter makes it false`);
    console.log(`        ringed at the freeze: ${firstRinged} of ${waitFrozen.length} wait seeds (${(100 * share).toFixed(0)}%); ${relScan.withRing} of ${relScan.ticks} waiting ticks had a ring [M, this run]`);
  }

  /* 4. THE SOURCE: the intro and its rings, as text (a React screen no check can run to a frame). The camera itself is section 12's. */
  {
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
    check(/frameCamera\(decisionFrame\(rs\), p, size\)/.test(src) && !/farCamera|introCamera|decisionCamera/.test(src) && /relevantIds\(world, drawMe\)/.test(src) && /skidLines\(trail/.test(src) && /intro >= INTRO_END/.test(src) && /intro < INTRO_END\) \{ if \(ev\.type === "down"/.test(src), "the screen holds the decision frame from the first frame (no far shot, no introCamera), draws the rings and the skid marks, shows the button only after the intro, and a tap during it only skips (source text)");
  }
}

console.log("\n12. THE DECISION FRAME AND THE LAUNCH (slice 5): only what decides the decision, the trail, the launch, toDecisionFrom");
{
  const frozen = POOLED.map((x) => ({ x, rs: frozenOf.get(tag(x)) })).filter((e) => e.rs);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const sizes = [{ w: 400, h: 800 }, { w: 800, h: 400 }];
  const onScreen = (v, size, [x, y, z]) => { const [px, py] = v.P(x, y, z); return px >= 0 && px <= size.w && py >= 0 && py <= size.h; };

  /* 1. THE FRAME. The cars that matter are read here by the check's own statement (conflictingNow: atNode, conflictOf, the time filter),
     not through stage.js relevantIds; the points are the player's stop pose and those cars as the world poses them. */
  const missed = [], notEqual = [], boxMissed = [], widths = [];
  let relSeen = 0, seedsDropping = 0, droppedCars = 0;
  for (const { x, rs } of frozen) {
    const k = rs.me.k ?? 0, L = rs.world.course.at[k].layout, p = driverPose(rs.me, rs.world.course);
    const pts = [[p.x, p.y, p.z ?? 0, "stop pose"]];
    const own = conflictingNow(rs);
    /* Slice 7: the frame holds only the stop pose and the cars `line` and `box`; an `arriving` or `holds` car is not in it and is shown by its GHOST at the
       screen's edge when off the screen (section 19). The edge badges of slices 5 and 6 are gone. */
    for (const c of own) if (c.why === "line" || c.why === "box") { const q = poseOf(rs.world, c.a); pts.push([q.x, q.y, q.z ?? 0, `car ${c.a.id}`]); relSeen++; }
    const dropped = own.filter((c) => !c.why && c.secs > ARRIVE && c.secs !== Infinity);   // conflicting, not past, MORE THAN 4 s out and moving
    if (dropped.length) { seedsDropping++; droppedCars += dropped.length; }
    if (new Set(relevantIds(rs.world, rs.me)).size !== own.filter((c) => c.why).length) notEqual.push(tag(x));
    const f = decisionFrame(rs);
    widths.push(Math.max(f.w, f.h));
    const half = 8;   // the box's own corners, from the layout: a frame must hold the whole intersection (the check reads place.at and a 6 m half-size at least)
    for (const size of sizes) {
      const fc = frameCamera(f, p, size), v = viewOf(fc.k, { ...fc.cam, id: null }, fc.rot, size);
      for (const q of pts) if (!onScreen(v, size, q)) missed.push(`${tag(x)}/${size.w}x${size.h}:${q[3]}`);
      const at = L.place.at;
      for (const [dx, dy] of [[-half, -half], [half, -half], [half, half], [-half, half]]) if (!onScreen(v, size, [at.x + dx, at.y + dy, 0])) boxMissed.push(`${tag(x)}/${size.w}x${size.h}`);
    }
  }
  check(frozen.length >= 40 && relSeen >= 20, `EXPOSURE: ${frozen.length} frozen rounds and ${relSeen} relevant cars read (at least 40 and 20)`);
  check(missed.length === 0, `the player's stop pose and every relevant car AT ITS LINE OR IN THE BOX project inside the screen, 400x800 and 800x400, in every pooled seed${missed.length ? ` -- not ${missed.slice(0, 5).join(" ")}` : ""}`);
  check(boxMissed.length === 0, `the intersection's own box (8 m either side of its centre [instrument]) projects inside the screen in every one${boxMissed.length ? ` -- not ${boxMissed.slice(0, 5).join(" ")}` : ""}`);
  check(notEqual.length === 0, `stage.js relevantIds is the check's own relevant set in every one (the time filter applied: at its line, in the box, within 4 s, or holding the sound driver)${notEqual.length ? ` -- not ${notEqual.slice(0, 5).join(" ")}` : ""}`);
  const ws = widths.slice().sort((a, b) => a - b), within = widths.filter((w) => w <= 40).length / widths.length;
  /* REVIEW: tightened from the spec's 50 m in 95% (sabotage (b) cleared it by only 3 points) to 40 m in every seed; clean widest 31.1 m [M]. */
  check(within === 1, `the frame's longer side is at most 40 m [invented, slice 6 review; slice 5's was 120] in ${(100 * within).toFixed(1)}% of ${widths.length} seeds (all of them)`);
  console.log(`        frame size (the longer side): median ${ws[ws.length >> 1].toFixed(1)} m, widest ${ws[ws.length - 1].toFixed(1)} m, over ${widths.length} seeds [M, this run]`);
  const dshare = seedsDropping / frozen.length;
  check(dshare >= 0.2, `EXPOSURE: the time filter bites -- in ${(100 * dshare).toFixed(1)}% of ${frozen.length} seeds a conflicting, not-yet-past car is NOT relevant because it is more than 4 s out (at least 20%)`);
  console.log(`        time filter: ${seedsDropping} of ${frozen.length} seeds (${(100 * dshare).toFixed(1)}%) drop a conflicting car, ${droppedCars} cars in all [M, this run]`);

  /* 2. THE TRAIL, at least 20 m, stated here and not as stage.js's TRAIL_MIN_M. */
  const trLens = frozen.map(({ rs }) => rs.decision.trail.slice(1).reduce((s, q, i) => s + dist(q, rs.decision.trail[i]), 0));
  check(trLens.length >= 40 && trLens.every((l) => l >= 20), `every trail is at least 20 m of road over ${trLens.length} seeds (${stat(trLens)} m [M, this run])`);

  /* 3. THE LAUNCH: in every wait seed under the oracle, the car's speed one second after GO. The old autopilot capped the wanted
     acceleration at 1.2 m/s^2 and its median here was 1.20 m/s [M, tools/scratch/launch.mjs on the 108 wait seeds of the pools of
     run 2026-11-25, before this change]. */
  const speeds = [], waitRuns = [];
  for (const x of POOLED.filter((e) => e.pool === "wait")) {
    let goAt = null, v1 = null;
    const r = driveDecision(x.type, x.seed, x.type.cars, oracle, { onTick: (b, a) => { if (b.phase === "gone" && goAt == null) goAt = b.decision.goAt; if (goAt != null && v1 == null && a.world.t - goAt >= 1.0 - 1e-6) v1 = a.me.v; } });
    waitRuns.push(r); if (v1 != null) speeds.push(v1);
    goToEnd.push(r.rs.world.t - r.rs.decision.goAt);
  }
  check(speeds.length >= 20 && speeds.length === waitRuns.length, `EXPOSURE: the car was still driving 1.0 s after GO in ${speeds.length} of ${waitRuns.length} wait seeds (at least 20, all of them)`);
  check(speeds.every((v) => v >= 2.2), `in every wait seed the car's speed 1.0 s after GO is at least 2.2 m/s (${stat(speeds)} m/s [M, this run]; 2.2 is 0.8 of ACCEL_MAX for 1 s, allowing for the slider's response [invented])`);
  console.log(`        speed 1.0 s after GO: median ${speeds.slice().sort((a, b) => a - b)[speeds.length >> 1].toFixed(2)} m/s [M, this run]; the old autopilot's, on the same kind of seeds: 1.20 m/s [M, before the change]`);

  /* 4. toDecisionFrom FROM A RUNNING STATE. The only exercise the multi-decision path gets until there is content for it: a state
     3 s past GO has its car past the line, so there is no decision at that node and it must return null. A positive control shows the
     function is not simply always null: from a state before the decision it gives the same decision toDecision does. */
  const x0 = POOLED.find((e) => e.pool === "wait"), type0 = x0.type;
  let past = null;
  { let rs = toDecision(type0, x0.seed, type0.cars), t = null; const { policy } = oracle();
    /* SLICE 9 REVIEW: stop at the first tick the car is 2 m past its stop line [instrument]. The fixed 3 s past GO outlived the boosted round. */
    const pathOf = (q) => q.world.course.at[q.targetK].layout.paths[q.me.route];
    while (rs && !rs.end && !(t != null && rs.me.k === rs.targetK && rs.me.s > pathOf(rs).stopAt + 2)) {
      if (rs.phase !== "gone") { if (policy(rs) === "go") rs = release(rs); else if (rs.phase === "frozen") rs = press(rs); }
      rs = roundTick(rs); if (rs.phase === "gone" && t == null) t = rs.decision.goAt;
    }
    past = rs; }
  const p0 = past.world.course.at[past.targetK].layout.paths[past.me.route];
  check(past.phase === "gone" && !past.end && past.me.k === past.targetK && past.me.s > p0.stopAt, `EXPOSURE: the state is running, ${(past.world.t - past.decision.goAt).toFixed(2)} s past GO, not ended, and the car is past its stop line (s ${past.me.s.toFixed(1)} > ${p0.stopAt.toFixed(1)} [M, this run])`);
  check(toDecisionFrom(past, past.targetK) === null, "toDecisionFrom toward the same node from that state returns null (the car is past that line)");
  const fresh = startRound({ ...type0, seed: x0.seed, cars: type0.cars }, roundWorld({ ...type0, seed: x0.seed, cars: type0.cars }));
  let mid = fresh; for (let i = 0; i < 40; i++) mid = roundTick(mid);
  const ref = frozenOf.get(tag(x0)), a1 = toDecisionFrom(fresh, fresh.me.k), a2 = toDecisionFrom(mid, mid.me.k);
  check(a1 != null && a2 != null && a1.phase === "frozen" && a2.phase === "frozen" && a1.decision.decideAt === ref.decision.decideAt && a2.decision.decideAt === ref.decision.decideAt, `POSITIVE CONTROL: from the start, and from 2 s into the approach, toDecisionFrom freezes at the same moment toDecision does (${a1?.decision.decideAt?.toFixed(2)}, ${a2?.decision.decideAt?.toFixed(2)}, ${ref.decision.decideAt.toFixed(2)} s)`);
  check(a1 != null && isDeepStrictEqual(Object.keys(a1.decision).sort(), ["crossedAt", "decideAt", "goAt", "hazard", "launch", "made", "openings", "peopleAtGo", "replay", "screech", "timing", "trail"]), "the per-decision state is ONE object, rs.decision, holding the openings, decideAt, goAt, the trail, the replay (slice 6), the screech chosen (slice 7), launch, made, crossedAt, the timing, and (slice 8) the hazard and who was there at GO");
  check(a1 != null && ["decideAt", "goAt", "openings", "timing", "trail", "replay", "screech", "launch", "made", "crossedAt", "hazard", "peopleAtGo"].every((f) => !(f in a1)), "and none of those fields is left on the round itself");
}

console.log("\n13. THE STOPPING ORDER (slice 5): numbered from stoppedAt, held to the sim's own blockedBy");
{
  const freezes = POOLED.map((x) => ({ x, rs: frozenOf.get(tag(x)) })).filter((e) => e.rs);
  const allWay = freezes.filter((e) => e.x.type.id.startsWith("four-way"));
  for (const { x, rs } of allWay) orderScan(rs, orderAcc, tag(x), true);
  const A = orderAcc;
  check(A.freezes >= 20 && A.numbered >= A.freezes, `EXPOSURE: ${A.freezes} all-way freezes and ${A.ticks} waiting ticks read, ${A.numbered} car-observations numbered`);
  check(A.youMissing.length === 0, `the player's car is numbered at every freeze${A.youMissing.length ? ` -- not ${A.youMissing.slice(0, 5).join(" ")}` : ""}`);
  check(A.notSorted.length === 0, `a lower number always stopped earlier, by more than 0.4 s, by the cars' own stoppedAt${A.notSorted.length ? ` -- not ${A.notSorted.slice(0, 5).join(" ")}` : ""}`);
  check(A.pairs >= 20, `EXPOSURE: ${A.pairs} pairs of numbered cars with different numbers whose paths conflict (${A.pairsFreeze} at the freeze, the rest on the waiting ticks of the oracle's wait runs) (at least 20); ${A.same} pair-observations share a number and are exempt, ${A.flat} do not conflict and have nothing to yield [M, this run]`);
  check(A.wrong.length === 0, `blockedBy (the sim's own call) says the car numbered j must yield to the one numbered i, in all ${A.pairs} pairs${A.wrong.length ? ` -- not ${A.wrong.slice(0, 5).join(" ")}` : ""}`);
  check(A.reverse.length === 0, `...and never the other way round, in any of them${A.reverse.length ? ` -- not ${A.reverse.slice(0, 5).join(" ")}` : ""}`);
  console.log(`        order pairs [M, this run]: ${A.pairs} over ${A.freezes} all-way freezes and ${A.ticks} waiting ticks (only ${A.pairsFreeze} at the freeze itself: the player has usually just stopped and the others are not yet at their lines)`);
  /* SLICE 28: THE "Ns" BADGE IS GONE (Jay, 8 December: "remove the 2s bubble too"). RETIRED: "N arriving cars labelled with their seconds" (EXPOSURE) and "each is labelled with its own distance
     to the conflict over its speed, in whole seconds, and no other car is". Both read arrivalSeconds, which no longer exists, so a line left on it would assert about nothing. Their place is the
     three lines below: the case arose (an arriving unnumbered car on a road with no stop, by this check's own statement, conflictingNow), the drawing function is live (so the negative reads
     something), and no badge is labelled with seconds (source text). The drawing itself is rendered by tools/scratch/s28/render.mjs. */
  const twoWay = freezes.filter((e) => e.x.type.id.startsWith("two-way"));
  let arrN = 0, scanN = 0;
  const scan = [...twoWay.map((e) => e.rs), ...twoWay.filter((e) => e.x.pool === "wait").slice(0, 20).map((e) => { let w = press(e.rs); for (let i = 0; i < 20 && !w.end; i++) w = roundTick(w); return w; })];
  for (const rs of scan) {
    const numberedIds = new Set(stopOrder(rs.world, rs.me).map((r) => r.id));
    scanN++; arrN += conflictingNow(rs).filter((c) => (c.why === "arriving" || (c.why === "holds" && c.a.v > AT_REST)) && !numberedIds.has(c.a.id)).length;
  }
  check(arrN >= 20, `EXPOSURE: ${arrN} relevant arriving cars on a road with no stop, over ${scanN} two-way observations (at least 20), the case the removed badge used to label [M, this run]`);
  {
    const gsrc = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), st = readFileSync(new URL("../src/game/stage.js", import.meta.url), "utf8");
    const badgeCalls = gsrc.split("\n").filter((l) => /\bbadge\(/.test(l) && !/const badge =/.test(l));
    check(badgeCalls.length >= 2, `EXPOSURE: the screen still draws ${badgeCalls.length} badge calls (the stopping order and the player's YOU), so the line below is reading a live drawing function (at least 2) (source text)`);
    check(!/arrivalSeconds/.test(gsrc) && !/arrivalSeconds/.test(st) && !badgeCalls.some((l) => /secs|\}s[`"']/.test(l)), "no \"Ns\" badge is drawn in any round, in either look: Game.jsx draws the one set of badges both looks share, and it neither calls arrivalSeconds nor labels a badge with seconds (source text)");
  }
}

console.log("\n14. FORCED BRAKING AND THREADING THE NEEDLE (slice 5, slice 13): the traffic's own tick-to-tick braking, past HARSH_AT, by an entitled driver the sim's reason says is braking for the player");
const eagerRead = [];
{
  /* THE CHECK'S OWN READING (tools/lib/reaction-read.mjs), tick by tick on every eager run: from GO until the player is clear of the box, an ENTITLED driver (owed the way at GO)
     whose speed fell by more than HARSH_AT over one tick on a tick the sim's own reason (whatStops) names the player. Slice 13: forcedBrake is the severe reading of the
     SAME reaction failedToYield is, so a hard stop for a red light or the car ahead is not one. */
  const rows = [];
  for (const x of POOLED) {
    const R = readReactions(x.type, x.seed, x.type.cars, eager);
    eagerRead.push({ x, R });
    rows.push({ x, r: R.r, hard: R.harsh.size > 0 });
  }
  /* THE SIGNAL ROUNDS' WAIT POOLS WIDEN THE HARD-BRAKE SAMPLE (planner, slice 17 review): slice 17's path rule took one hard-brake run out of the plain pools (2 left, the floor
     is 3), and the floor is held by finding more exposure, never by lowering it. These rows join the hard-brake lines only (never the calm ones); eagerRead, which later sections read, stays the plain pools. */
  const sigRows = [];   // the hard-brake lines only: an eager run on a signal can run a red, which the calm lines below are not about
  for (const type of SIGNAL_TYPES) for (const seed of type.pools.wait) {
    const x = { type, pool: "wait", seed }, R = readReactions(type, seed, type.cars, eager);
    sigRows.push({ x, r: R.r, hard: R.harsh.size > 0 });
  }
  const has = (e, id) => ids(e.r.verdict).includes(id), wait = rows.filter((e) => e.x.pool === "wait");
  const hardRuns = [...rows, ...sigRows].filter((e) => e.hard), calm = rows.filter((e) => !e.hard);
  check(wait.length >= 20 && rows.length >= 40, `EXPOSURE: ${rows.length} eager runs, ${wait.length} in the wait pools`);
  check(hardRuns.length >= 3, `EXPOSURE: ${hardRuns.length} eager runs (${hardRuns.filter((e) => e.x.pool === "wait").length} in the wait pools) where an entitled car's tick-to-tick deceleration passed HARSH_AT (${HARSH_AT.toFixed(1)} m/s^2) after GO, read by the check itself (at least 3) [M, this run]`);
  check(hardRuns.every((e) => has(e, "forcedBrake")), `forcedBrake in every one of those ${hardRuns.length} runs${hardRuns.filter((e) => !has(e, "forcedBrake")).length ? ` -- not ${hardRuns.filter((e) => !has(e, "forcedBrake")).slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
  check(calm.length >= 20 && calm.every((e) => !has(e, "forcedBrake")), `...and in none of the ${calm.length} where it did not happen${calm.filter((e) => has(e, "forcedBrake")).length ? ` -- in ${calm.filter((e) => has(e, "forcedBrake")).slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
  check(hardRuns.every((e) => { const f = e.r.verdict.faults.find((q) => q.id === "forcedBrake"); return f && f.severity === 3 && f.words === "You made another driver brake hard."; }), "forcedBrake is severity 3 with the spec's words in every one");
  check(oracleForced.length === 0, `the oracle has forcedBrake in none of the ${POOLED.length} pooled seeds${oracleForced.length ? ` -- FINDING, in ${oracleForced.slice(0, 8).join(" ")}` : ""}`);

  /* THREADED: an early GO, through, with neither forcedBrake, failedToYield nor contact. */
  const bad = (e) => ["forcedBrake", "failedToYield", "collision", "struckPerson"].some((id) => has(e, id)) || e.r.rs.end?.why === "contact";
  const early = wait.filter((e) => e.r.T.freezeOpen === false), threaded = early.filter((e) => !bad(e) && e.r.rs.end?.why === "through"), notThreaded = early.filter(bad);
  check(threaded.length >= 3, `EXPOSURE: ${threaded.length} eager wait runs were early and drew neither forcedBrake, failedToYield nor contact (at least 3) [M, this run]`);
  const wrongT = threaded.filter((e) => !e.r.verdict.praise.some((p) => p.id === "threaded" && p.words === "Threaded the needle.") || e.r.verdict.timingStars !== 3 || e.r.verdict.stars !== 3);
  check(wrongT.length === 0, `each of them gets the praise threaded, 3 timing stars and 3 stars${wrongT.length ? ` -- not ${wrongT.slice(0, 5).map((e) => `${tag(e.x)}(${e.r.verdict.stars}*,[${ids(e.r.verdict)}])`).join(" ")}` : ""}`);
  check(notThreaded.length >= 3 && notThreaded.every((e) => !e.r.verdict.praise.some((p) => p.id === "threaded") && e.r.verdict.stars <= 1), `EXPOSURE: ${notThreaded.length} early runs did draw one (at least 3), and none of them is threaded or has more than 1 star`);
  check(!rows.filter((e) => e.x.pool === "now").some((e) => e.r.verdict.praise.some((p) => p.id === "threaded")), "a GO into an open road (the now pool) is never threaded");
  const dist = [0, 1, 2, 3].map((n) => wait.filter((e) => e.r.verdict.stars === n).length);
  console.log(`        eager outcomes in the ${wait.length} wait runs [M, this run]: 0 stars ${dist[0]}, 1 star ${dist[1]}, 2 stars ${dist[2]}, 3 stars ${dist[3]}; forcedBrake in ${wait.filter((e) => has(e, "forcedBrake")).length}, failedToYield in ${wait.filter((e) => has(e, "failedToYield")).length}, threaded ${threaded.length}`);
}

console.log("\n15. THE PLAYBACK AND THE GESTURES (slice 5), as source text and the pace budget");
{
  check(FAST === 2 && speedOf("gone") === FAST && speedOf("waiting") === 1 && speedOf("frozen") === 1, `after GO the sim runs ${FAST} ticks per tick of real time, and only after GO (stated here: 2 [invented])`);
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/owed \+= dt \* speedOf\(rs\.phase, clearOfBox\(rs\)\)/.test(src) && /pageMore\(owed, steps/.test(src) && /owed = pageLeft\(owed\)/.test(src), "Game.jsx adds FAST ticks' worth of time a tick after GO once the car is clear of the box, and still steps through pageMore / pageLeft (source text)");
  const down = /const onDown = [\s\S]*?\n  \};/.exec(src)?.[0] ?? "", move = /const onMove = [\s\S]*?\n  \};/.exec(src)?.[0] ?? "", up = /const onUp = [\s\S]*?\n  \};/.exec(src)?.[0] ?? "";
  check(down.length > 0 && move.length > 0 && up.length > 0, "EXPOSURE: onDown, onMove and onUp were found in the source");
  const dragBranch = /if \(canPan\(\)[\s\S]*?return;\s*\}/.exec(down)?.[0] ?? "";
  check(/!inRect\(zone, q\.x, q\.y\)/.test(dragBranch) && dragBranch.length > 0, "a finger that lands OUTSIDE the control's zone takes the drag branch (source text)");
  check(/panFree\(/.test(move) && /pinchFree\(/.test(move), "a drag outside the button routes to panFree and pinchFree (source text)");
  check(!/decide\(|press\(|release\(/.test(dragBranch) && !/decide\(|press\(|release\(/.test(move), "the drag branch and the move handler never call decide, press or release (source text)");
  check(/if \(ptrs\.delete\(e\.pointerId\)\) \{[^}]*return;/.test(up), "a drag finger lifting never reaches decide (source text)");
  check(/userCam = null/.test(src) && /goCam/.test(src), "after GO the player's camera is dropped and the chase blends in from where it was (source text)");
  /* THE PAGE BUDGET at FAST: frames of 60, 30 and 20 fps, ticks per second of real time, and no frame over PAGE_STEPS ticks. */
  for (const fps of [60, 30, 20]) {
    let owed = 0, total = 0, most = 0;
    for (let f = 0; f < fps * 10; f++) { owed += (1 / fps) * FAST; let steps = 0; while (pageMore(owed, steps, 0)) { owed -= DT; steps++; total++; } owed = pageLeft(owed); most = Math.max(most, steps); }
    check(most <= PAGE_STEPS && Math.abs(total / 10 - FAST / DT) <= 1.5, `at ${fps} fps the page steps ${(total / 10).toFixed(1)} ticks per second (${(FAST / DT).toFixed(0)} wanted) and no frame more than ${PAGE_STEPS} (most ${most}) [M, this run]`);
  }
  /* GO TO THE RESULT CARD [D]: the oracle's sim seconds from GO to the end, over FAST, plus AFTER_END. */
  const after = Number(/const AFTER_END = (\d+)/.exec(src)?.[1]);
  const sorted = goToEnd.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1], worst = sorted[sorted.length - 1];
  check(goToEnd.length >= 20 && Number.isFinite(after), `EXPOSURE: ${goToEnd.length} oracle wait runs timed from GO to their end, AFTER_END read from the source (${after} ms)`);
  console.log(`        GO to the result card [D: the oracle's GO-to-end in sim seconds / ${FAST} + AFTER_END ${after} ms, assuming the page keeps up]: median ${(med / FAST + after / 1000).toFixed(2)} s (sim ${med.toFixed(2)} s), worst ${(worst / FAST + after / 1000).toFixed(2)} s (sim ${worst.toFixed(2)} s) over ${goToEnd.length} runs [M for the sim seconds, this run]`);
}

console.log("\n16. THE WORLD ARRIVES WITH YOU (slice 6): the replay, which world is drawn when, as source text");
{
  const frozen = POOLED.map((x) => ({ x, rs: frozenOf.get(tag(x)) })).filter((e) => e.rs);
  const posOf = (w, a) => { const q = poseOf(w, a); return { x: q.x, y: q.y }; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  check(frozen.length >= 40, `EXPOSURE: ${frozen.length} frozen rounds read, at least 40`);
  console.log(`        REPLAY ${REPLAY} s [invented], played over the intro ${INTRO_END.toFixed(2)} s: ${REPLAY_RATE.toFixed(2)}x real time [D: REPLAY / INTRO_END]`);

  /* 1. THE RECORDING, read by the check's own statements. */
  const short = [], order = [], notLast = [], jump = [], spans = [], moved = [], nWorlds = [];
  let ticksRead = 0, maxStep = 0;
  for (const { x, rs } of frozen) {
    const rp = rs.decision.replay;
    if (!Array.isArray(rp) || !rp.length) { short.push(tag(x)); continue; }
    nWorlds.push(rp.length);
    const span = rp[rp.length - 1].t - rp[0].t;
    spans.push(span);
    if (!(span >= 1.9 - 1e-6)) short.push(`${tag(x)}(${span.toFixed(2)})`);
    for (let i = 1; i < rp.length; i++) if (!(Math.abs(rp[i].t - rp[i - 1].t - DT) < 1e-6 && rp[i].world.t === rp[i].t)) { order.push(`${tag(x)}[${i}]`); break; }
    /* the last world is the frozen world: the same actors, at the same places to 1 cm */
    const lw = rp[rp.length - 1].world;
    if (!(lw.t === rs.world.t && lw.actors.length === rs.world.actors.length && rs.world.actors.every((a) => { const b = lw.actors.find((c) => c.id === a.id); return b && dist(posOf(rs.world, a), posOf(lw, b)) <= 0.01; }))) notLast.push(tag(x));
    /* consecutive recorded ticks are CONSECUTIVE STATES of the sim: no car jumps between two (a car at 25 m/s moves 1.25 m a tick; 3 m is generous [instrument]) */
    for (let i = 1; i < rp.length; i++) {
      for (const a of rp[i].world.actors) {
        const b = rp[i - 1].world.actors.find((c) => c.id === a.id);
        if (!b) continue;
        const d = dist(posOf(rp[i].world, a), posOf(rp[i - 1].world, b)); ticksRead++; maxStep = Math.max(maxStep, d);
        if (d > 3) jump.push(`${tag(x)}[${i}]:${a.id}`);
      }
    }
    /* does the world MOVE in it: the largest displacement of any OTHER road user between the first world and the last */
    let most = 0;
    for (const a of rs.world.actors) {
      if (a.player || a.shadow) continue;
      const b = rp[0].world.actors.find((c) => c.id === a.id);
      if (b) most = Math.max(most, dist(posOf(rp[0].world, b), posOf(rs.world, a)));
    }
    moved.push(most);
  }
  check(short.length === 0 && spans.length === frozen.length, `every pooled seed's replay spans at least 1.9 s of ticks (${stat(spans)} s, ${stat(nWorlds)} worlds [M, this run])${short.length ? ` -- not ${short.slice(0, 5).join(" ")}` : ""}`);
  check(order.length === 0, `its ticks are in order, one DT apart, each world stamped with its own time${order.length ? ` -- not ${order.slice(0, 5).join(" ")}` : ""}`);
  check(notLast.length === 0, `its last world's actors are the frozen world's, every one within 1 cm${notLast.length ? ` -- not ${notLast.slice(0, 5).join(" ")}` : ""}`);
  check(ticksRead >= 1000 && jump.length === 0, `EXPOSURE: ${ticksRead} car-ticks read across consecutive recorded worlds (at least 1000), none moving more than 3 m in a tick (largest ${maxStep.toFixed(2)} m [M, this run])${jump.length ? ` -- not ${jump.slice(0, 5).join(" ")}` : ""}`);
  const share = moved.filter((m) => m >= 3).length / moved.length;
  check(moved.length === frozen.length && share >= 0.8, `EXPOSURE: some other road user moves at least 3 m [invented] over the replay in ${(100 * share).toFixed(1)}% of ${moved.length} seeds (at least 80%) [M, this run]`);
  console.log(`        the most any other road user moves over the replay: ${stat(moved)} m [M, this run]`);

  /* 2. replayAt: the world drawn at t, stated here. */
  {
    const bad0 = [], badEnd = [], notMono = [], notCovered = [], badCarry = [];
    for (const { x, rs } of frozen) {
      const rp = rs.decision.replay, last = rp.length - 1;
      if (replayAt(rp, 0).world !== rp[0].world) bad0.push(tag(x));
      for (const t of [INTRO_END, INTRO_END + 0.01, INTRO_END + 5]) { const r = replayAt(rp, t); if (r.world !== rs.world || r.carry !== 0) badEnd.push(`${tag(x)}@${t}`); }
      let prev = -1, seen = new Set();
      for (let i = 0; i <= 200; i++) {
        const t = (INTRO_END * i) / 200, r = replayAt(rp, t);
        if (r.i < prev) notMono.push(`${tag(x)}@${t.toFixed(3)}`);
        prev = r.i; seen.add(r.i);
        if (!(r.carry >= 0 && r.carry < DT + 1e-9 && r.world === rp[r.i].world)) badCarry.push(`${tag(x)}@${t.toFixed(3)}`);
      }
      if (!(seen.has(0) && seen.has(last))) notCovered.push(tag(x));
    }
    check(bad0.length === 0, `the replay drawn at t = 0 is the first recorded world, in every seed${bad0.length ? ` -- not ${bad0.slice(0, 5).join(" ")}` : ""}`);
    check(badEnd.length === 0, `at t = INTRO_END and after it the drawn world is the frozen world itself, with no carry, in every seed (nothing jumps when the button appears)${badEnd.length ? ` -- not ${badEnd.slice(0, 5).join(" ")}` : ""}`);
    check(notMono.length === 0 && badCarry.length === 0, `between them the world drawn only moves forward through the replay, and its carry is within one tick (201 samples a seed)${notMono.length + badCarry.length ? ` -- not ${[...notMono, ...badCarry].slice(0, 5).join(" ")}` : ""}`);
    check(notCovered.length === 0, `EXPOSURE: the intro passes through the first world and the last of every seed's replay (so the whole arrival is drawn)${notCovered.length ? ` -- not ${notCovered.slice(0, 5).join(" ")}` : ""}`);
  }

  /* 3. THE REPLAY IS DRAWABLE: every world of every replay can be read by the rings and the order as the screen reads it, with the player as THAT world has them. */
  {
    let worlds = 0, threw = [], ringedWorlds = 0, orderedWorlds = 0;
    for (const { x, rs } of frozen) for (const { world } of rs.decision.replay) {
      const meAt = world.actors.find((a) => a.player && !a.shadow);
      try { relevantIds(world, meAt); stopOrder(world, meAt); worlds++; if (relevantIds(world, meAt).length) ringedWorlds++; if (stopOrder(world, meAt).length) orderedWorlds++; }
      catch (err) { threw.push(`${tag(x)}@${world.t.toFixed(2)}:${String(err.message).slice(0, 40)}`); }
    }
    check(worlds >= 1000 && threw.length === 0, `${worlds} replayed worlds are read by relevantIds and stopOrder without throwing (at least 1000) [M, this run]${threw.length ? ` -- threw ${threw.slice(0, 4).join(" ")}` : ""}`);
    check(ringedWorlds > 0 && orderedWorlds > 0, `EXPOSURE: ${ringedWorlds} of those worlds have a ringed car and ${orderedWorlds} a numbered one (so the reading was of something)`);
  }

  /* 5. THE SOURCE: the screen plays the replay in the intro. (Slice 7: the streaks of slice 6 are gone.) */
  {
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
    check(/replayAt\(rs\.decision\.replay, intro\)/.test(src) && /const it = rs\.phase === "frozen" && intro < INTRO_END \? introAt\(trail, intro\) : null;\s*\n\s*const rp = it && rs\.decision\.replay\?\.length/.test(src) && /const world = rp \? rp\.world : rs\.world/.test(src) && /actorsOf\(withGameBody\(rp \? \{ \.\.\.sc, world \} : sc\), carry, body\)/.test(src), "Game.jsx draws the recorded worlds over the intro (replayAt on rs.decision.replay at the intro clock, the world and carry from it, through actorsOf and withGameBody) and the frozen world after it (source text)");
    check(/body\.dt = dt \* \(rp \? REPLAY_RATE : speedOf\(rs\.phase, clearOfBox\(rs\)\)\)/.test(src), "the body's clock runs at the replay's rate while it plays (source text)");
    check(/relevantIds\(world, drawMe\)/.test(src) && /stopOrder\(world, drawMe\)/.test(src) && /px < 0 \|\| px > size\.w/.test(src), "the rings and the order are read from the drawn world, and a car off the screen is not ringed (source text)");
    check(/it \? it\.u : 1/.test(src) && !/replay[^\n]*roundTick|roundTick[^\n]*replay/.test(src), "the replay is never stepped through the sim: nothing in Game.jsx feeds a recorded world to roundTick (source text)");
  }
}

console.log("\n17. NO CLIPPING IN THE ARRIVAL (slice 7): the player's drawn footprint overlaps no other drawn road user's, at every 1/60 of the intro");
const clipKinds = { full: 0, shortened: 0, own: 0 };
{
  const frozen = POOLED.map((x) => ({ x, rs: frozenOf.get(tag(x)) })).filter((e) => e.rs);
  const SAMPLES = 60;   // [the spec's]
  /* The check's own statement of two oriented rectangles' overlap: the half-extent of each on each of the four axes (stage.js tests the corners). */
  const rectOf = (p) => { const h = (p.heading * Math.PI) / 180; return { cx: p.x, cy: p.y, ux: Math.cos(h), uy: Math.sin(h), hl: p.length / 2, hw: p.width / 2 }; };
  const depthOf = (A, B) => {
    const a = rectOf(A), b = rectOf(B);
    let least = Infinity;
    for (const r of [a, b]) for (const [ax, ay] of [[r.ux, r.uy], [-r.uy, r.ux]]) {
      const ext = (q) => q.hl * Math.abs(q.ux * ax + q.uy * ay) + q.hw * Math.abs(-q.uy * ax + q.ux * ay);
      const pen = ext(a) + ext(b) - Math.abs((b.cx - a.cx) * ax + (b.cy - a.cy) * ay);
      if (pen <= 0) return 0;
      least = Math.min(least, pen);
    }
    return least;
  };
  /* How far apart two footprints are (0 when they overlap): perimeter points of each, 0.25 m apart, against the other's rectangle. */
  const gapBetween = (A, B) => {
    if (depthOf(A, B) > 0) return 0;
    let m = Infinity;
    for (const [P, Q] of [[A, B], [B, A]]) {
      const q = rectOf(Q), p = rectOf(P);
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
        if (i % 8 && j % 8) continue;
        const lx = (i / 8 - 0.5) * 2 * p.hl, ly = (j / 8 - 0.5) * 2 * p.hw;
        const wx = p.cx + p.ux * lx - p.uy * ly, wy = p.cy + p.uy * lx + p.ux * ly;
        const dx = wx - q.cx, dy = wy - q.cy, along = dx * q.ux + dy * q.uy, across = -dx * q.uy + dy * q.ux;
        m = Math.min(m, Math.hypot(Math.max(Math.abs(along) - q.hl, 0), Math.max(Math.abs(across) - q.hw, 0)));
      }
    }
    return m;
  };
  /* What the screen draws at `t`, from the calls it makes: the replayed world at t with each car carried (actorsOf's), and the player as introAt
     poses them over the screech trail given, else as that world has them. */
  const drawnAt = (rs, trail, t) => {
    const r = replayAt(rs.decision.replay, t), w = r.world, wc = carriedWorld(w, r.carry), others = [];
    for (const a of w.actors) if (!a.shadow && !a.player) { const q = carriedPose(wc, a, r.carry); others.push({ id: a.id, x: q.x, y: q.y, heading: q.rot, length: q.length, width: q.width }); }
    const me = w.actors.find((a) => a.player && !a.shadow), it = introAt(trail, t), mp = it.pose ?? driverPose(carriedPlayer(me, r.carry), w.course);
    return { me: { x: mp.x, y: mp.y, heading: mp.heading, length: lenOf(me), width: CAR.width }, others, parked: w.parked?.length ?? 0 };
  };
  const worstOver = (rs, trail) => {
    let worst = 0, at = null, nearest = Infinity;
    for (let i = 0; i <= SAMPLES; i++) {
      const t = (INTRO_END * i) / SAMPLES, d = drawnAt(rs, trail, t);
      for (const o of d.others) { const dp = depthOf(d.me, o); if (dp > worst) { worst = dp; at = { t, id: o.id }; } nearest = Math.min(nearest, gapBetween(d.me, o)); }
    }
    return { worst, at, nearest };
  };
  const rows = frozen.map(({ x, rs }) => {
    const sc = rs.decision.screech, after = worstOver(rs, sc.trail), before = worstOver(rs, rs.decision.trail);
    return { x, rs, sc, after, before };
  });
  for (const r of rows) clipKinds[r.sc.kind]++;
  const hitBefore = rows.filter((r) => r.before.worst > 0.01), hitAfter = rows.filter((r) => r.after.worst > 0.01);
  check(rows.length >= 40 && rows.every((r) => r.rs.decision.replay.length > 1 && r.sc), `EXPOSURE: ${rows.length} frozen rounds, each with a replay and a screech decision, the intro read at ${SAMPLES + 1} instants (at least 40)`);
  check(hitAfter.length === 0, `the player's drawn footprint overlaps no other drawn road user's at any of the ${SAMPLES + 1} instants of the intro, in every pooled seed${hitAfter.length ? ` -- not ${hitAfter.slice(0, 5).map((r) => `${tag(r.x)}(${r.after.worst.toFixed(2)} m with ${r.after.at.id})`).join(" ")}` : ""}`);
  const needed = clipKinds.shortened + clipKinds.own, near2 = rows.filter((r) => r.after.nearest <= 2).length;
  console.log(`        slice 6's whole trail overlapped another car in ${hitBefore.length} of ${rows.length} seeds (worst ${Math.max(0, ...hitBefore.map((r) => r.before.worst)).toFixed(2)} m); the screech chosen: ${clipKinds.full} whole, ${clipKinds.shortened} shortened (${rows.filter((r) => r.sc.kind === "shortened").map((r) => r.sc.meters.toFixed(1)).join(" ")} m), ${clipKinds.own} drawn at the player's own pose; ${near2} seeds had another road user within 2 m of the player's drawn footprint [M, this run]`);
  check(needed >= 1 ? hitBefore.length === needed : near2 >= 10, `EXPOSURE: ${needed > 0 ? `the fix was needed (a: ${clipKinds.shortened}, b: ${clipKinds.own}) in exactly the ${hitBefore.length} seeds where the whole trail overlaps, so the line above had a case to pass` : `no seed needed the fix, and another road user came within 2 m of the player's drawn footprint in ${near2} seeds (at least 10), else CANNOT TELL`}`);
  /* (a) keeps at least SCREECH_MIN_M of road; (b) is chosen only when no screech of that length clears. */
  const cut = (trail, L) => { const d = [0]; for (let i = 1; i < trail.length; i++) d.push(d[i - 1] + Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y)); let i = trail.length - 1; while (i > 0 && d[d.length - 1] - d[i] < L - 1e-9) i--; return trail.slice(i); };
  const short = rows.filter((r) => r.sc.kind === "shortened" && !(r.sc.meters >= 6 - 1e-9 && r.sc.trail.length > 1 && r.before.worst > 0.01));
  check(clipKinds.shortened >= 1 && short.length === 0, `EXPOSURE: ${clipKinds.shortened} seeds took a shortened screech; each keeps at least 6 m of road (stated here [the spec's]) and is one the whole trail needed${short.length ? ` -- not ${short.slice(0, 5).map((r) => tag(r.x)).join(" ")}` : ""}`);
  const unjust = rows.filter((r) => r.sc.kind === "own").filter((r) => {
    const tr = r.rs.decision.trail; let total = 0; for (let i = 1; i < tr.length; i++) total += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].y - tr[i - 1].y);
    for (let L = 6; L <= total; L += 1) if (!(worstOver(r.rs, cut(tr, L)).worst > 0.01)) return true;   // a clean screech of at least 6 m existed
    return r.sc.trail.length !== 0;
  });
  check(clipKinds.own >= 1 && unjust.length === 0, `EXPOSURE: ${clipKinds.own} seeds draw the player at its own pose; in each, every screech of 6 m or more (1 m steps up to the whole trail) overlaps, and the decision's screech is empty${unjust.length ? ` -- not ${unjust.slice(0, 5).map((r) => tag(r.x)).join(" ")}` : ""}`);
  /* Nothing jumps when the button appears: the player at INTRO_END is the frozen pose, whichever screech. */
  const jump = rows.filter((r) => { const d = drawnAt(r.rs, r.sc.trail, INTRO_END), p = driverPose(r.rs.me, r.rs.world.course); return Math.hypot(d.me.x - p.x, d.me.y - p.y) > 0.01; });
  check(jump.length === 0, `at INTRO_END the player is drawn at the frozen pose to 1 cm in every seed (nothing jumps when the button appears)${jump.length ? ` -- not ${jump.slice(0, 5).map((r) => tag(r.x)).join(" ")}` : ""}`);
  const parked = rows.filter((r) => drawnAt(r.rs, r.sc.trail, 0).parked > 0).length;
  check(parked === 0, `PRECONDITION: no round's world has parked cars (${parked} do), so every road user a footprint could meet is among the world's actors`);
  { const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"); check(/const trail = rs0\.decision\.screech\?\.trail \?\? rs0\.decision\.trail \?\? \[\];/.test(src), "Game.jsx screeches along the decision's chosen trail, not the whole recorded one (source text)"); }
}

console.log("\n18. THE THUMB SETS THE SPEED (slice 7): the control, the car's answer, the creep policy, the verdicts");
const dragSizes = [{ w: 400, h: 800 }, { w: 800, h: 400 }];
{
  /* 1. targetOf, stated here. */
  check(DEAD === 14 && RANGE_OF === 0.3 && Math.abs(LIMIT - 50 / 3.6) < 1e-12, `the constants: DEAD 14 px [invented], RANGE 0.3 of the screen height [invented], the top the round's limit ${LIMIT.toFixed(3)} m/s = ${KMH} km/h (stated here)`);
  for (const size of dragSizes) {
    const R = 0.3 * size.h, ys = Array.from({ length: 1601 }, (_, i) => -400 + i), ts = ys.map((dy) => targetOf(dy, size));
    check(ys.filter((dy) => dy <= 14).every((dy) => targetOf(dy, size) === 0), `${size.w}x${size.h}: targetOf is 0 at and under 14 px of drag (waiting)`);
    check(ts.every((v, i) => v >= 0 && v <= LIMIT + 1e-12 && (i === 0 || v >= ts[i - 1] - 1e-12)), `${size.w}x${size.h}: it is never negative, never above the limit and non-decreasing in dy (1601 samples)`);
    check(Math.abs(targetOf(14 + R, size) - LIMIT) < 1e-9 && ts[ys.indexOf(Math.round(14 + R)) + 5] === targetOf(14 + R + 5, size) && targetOf(2000, size) === LIMIT, `${size.w}x${size.h}: it reaches the limit at 14 + ${R} px and holds it above`);
    check(ts.filter((v) => v > 0 && v < LIMIT).length >= 100, `EXPOSURE: ${ts.filter((v) => v > 0 && v < LIMIT).length} of the samples are strictly between waiting and the limit (at least 100), so the monotone line saw a rising stretch`);
    /* A later touch takes over from the target it had: the offset is the inverse, and dragging back down brakes. */
    const back = [0.1, 0.4, 0.75, 1].map((f) => f * LIMIT).every((T) => Math.abs(targetOf(offsetOf(T, size), size) - T) < 1e-9 && Math.abs(thumbTarget({ y: 500, base: offsetOf(T, size) }, 500, size) - T) < 1e-9);
    const down = thumbTarget({ y: 500, base: offsetOf(LIMIT, size) }, 500 + 14 + R, size), up = thumbTarget({ y: 500, base: offsetOf(0.4 * LIMIT, size) }, 500 - 30, size);
    check(back && down === 0 && up > 0.4 * LIMIT && thumbTarget({ y: 500, base: 0 }, 500 - 10, size) === 0, `${size.w}x${size.h}: a later touch reads its drag from the target the last one left (a press at the same place keeps it; a drag of the whole range down is 0; up from 0.4 of the limit is faster)`);
    const zone = zoneRect(size, { x: 16, y: size.h - 120, w: size.w - 32, h: 96 });
    check(zone.x === 16 && zone.w === size.w - 32 && Math.abs(zone.y - (size.h - 120 - R)) < 1e-9 && Math.abs(zone.y + zone.h - (size.h - 24)) < 1e-9, `${size.w}x${size.h}: the control's zone is the button's rectangle extended up by the range (${R} px)`);
  }

  /* 2. The round's API. */
  /* The car's own answers are read on a `now` seed of a straight task (an open road: nobody to hit), where a thumb that drags to the limit really
     can go, and not on a `wait` seed, where going is a collision (the car stopping there is the crash, not the brake). */
  const x0 = POOLED.find((e) => e.pool === "now" && e.type.task === "straight"), fz = frozenOf.get(tag(x0));
  check(!!x0 && fz.phase === "frozen", `EXPOSURE: the car tests run on ${tag(x0)}, a straight task with the way open at the freeze`);
  const z0 = setTarget(fz, 0), w1 = setTarget(press(fz), 0), g1 = setTarget(press(fz), 3);
  check(z0.phase === "frozen" && w1.phase === "waiting" && z0.target === 0 && g1.phase === "gone" && g1.target === 3 && g1.decision.goAt === fz.world.t, "a target of 0 is not GO (frozen stays frozen, waiting stays waiting); the first target above 0 is GO, at that tick's world time, with the target kept");
  const g2 = setTarget(g1, 0), g3 = setTarget(g1, 1e9);
  check(g2.phase === "gone" && g2.target === 0 && g2.decision.goAt === g1.decision.goAt && g3.target === LIMIT, "after GO the target moves freely: back to 0 (still gone, GO not re-stamped) and never above the limit");

  /* 3. The car answers: speed after GO is the target's, a drag down brakes, a 0 stops it where it is, and the corner still caps it. */
  {
    const run = (target, down) => {
      let rs = setTarget(press(fz), target), v = [], mx = 0, dec = 0, at = null;
      for (let i = 0; i < 400 && !rs.end; i++) {
        const before = rs.me.v;
        rs = roundTick(rs);
        v.push(rs.me.v); mx = Math.max(mx, rs.me.v); dec = Math.max(dec, (before - rs.me.v) / DT);
        if (down && at == null && rs.me.v >= down.v) { at = { s: rs.me.s, v: rs.me.v }; rs = setTarget(rs, 0); down = null; at.mark = v.length; }
      }
      return { rs, v, mx, dec, at };
    };
    const pathX = fz.world.course.at[fz.targetK].layout.paths[fz.me.route];
    const slow = run(2.5), fast = run(LIMIT);
    check(slow.mx <= 2.5 * 1.1 + 0.05 && fast.mx > slow.mx + 2 && slow.rs.end?.why !== "contact" && fast.rs.end?.why !== "contact", `the speed follows the target: a 2.5 m/s target peaks at ${slow.mx.toFixed(2)} m/s, the full limit at ${fast.mx.toFixed(2)} m/s [M, this run, ${tag(x0)}]`);
    const stop = run(LIMIT, { v: 5 });
    const after = stop.v.slice(stop.at?.mark ?? 0), rest = after.findIndex((q) => q < 0.1);
    check(stop.at != null && stop.at.v >= 5 && rest > 0 && rest * DT <= 6, `EXPOSURE + the brake: from ${stop.at?.v.toFixed(1)} m/s (at least 5) a drag to 0 stops the car in ${(rest * DT).toFixed(2)} s (at most 6 s) [M, this run]`);
    check(stop.dec <= HARSH_AT + 0.5 && stop.dec > 0, `it brakes at the sim's own harsh threshold at most, not harder: peak ${stop.dec.toFixed(2)} m/s^2 against HARSH_AT ${HARSH_AT.toFixed(2)} (+0.5 slack [instrument]) [M, this run]`);
  }

  /* 4. The creep policy, on every wait seed: a third of the limit from the oracle's moment. */
  {
    const T3 = LIMIT / 3, rows = [];
    for (const x of POOLED.filter((e) => e.pool === "wait")) {
      let atLine = null, cap = null, settledAt = null;
      const r = driveDecision(x.type, x.seed, x.type.cars, creep, { onTick: (b, a) => {
        const p = a.world.course.at[a.me.k]?.layout.paths[a.me.route];
        if (b.phase === "gone" && p && a.me.k === a.targetK) {
          if (atLine == null && a.me.s > p.stopAt) atLine = { v: a.me.v, s: a.me.s - p.stopAt };
          if (settledAt == null && Math.abs(a.me.v - T3) <= 0.1 * T3) settledAt = { s: a.me.s - p.stopAt, box: p.clearAt - p.stopAt };
        }
        if (b.phase === "gone") cap = Math.max(cap ?? 0, a.me.v);
      } });
      rows.push({ x, r, atLine, settledAt, peak: cap });
    }
    const ended = rows.filter((q) => q.r.rs.end), noContact = rows.filter((q) => q.r.rs.end?.why !== "contact" && !q.r.verdict.faults.some((f) => f.id === "collision" || f.id === "struckPerson"));
    check(rows.length >= 20 && ended.length === rows.length, `EXPOSURE: the creep policy (${T3.toFixed(2)} m/s from the oracle's moment) drove ${rows.length} wait seeds and the round ended in every one`);
    check(noContact.length === rows.length, `...and with no contact in any of them (${rows.length - noContact.length} had one)`);
    const reached = rows.filter((q) => q.settledAt);
    const peaks = rows.map((q) => q.peak).filter((v) => v != null);
    console.log(`        creep (a third of the limit, ${T3.toFixed(2)} m/s): speed when the car's front axle reaches the line (the box): ${stat(rows.filter((q) => q.atLine).map((q) => q.atLine.v))} m/s; first within 10% of the target ${reached.length} of ${rows.length} seeds, at ${stat(reached.map((q) => q.settledAt.s))} m past the line (the box is ${stat(reached.map((q) => q.settledAt.box))} m deep); peak ${stat(peaks)} m/s [M, this run]`);
    /* Revised in review (the planner's own [invented] bar, on evidence): "within 10% before the box" is unreachable.
       The car is at rest at its line and pulls away at ACCEL_MAX, so it crosses the line at 2.71 m/s in every seed and first
       reaches the target 8.56 m past it, while boxes are 6.05-17.35 m deep [M, the executor's run]. What the line must show is
       that the autopilot aims for the player's target and not for full speed: it reaches the target and never overshoots it. */
    check(reached.length === rows.length, `in every wait seed the creeping car reaches within 10% of a third of the limit (${reached.length} of ${rows.length})`);
    check(peaks.length === rows.length && peaks.every((v) => v <= 1.1 * T3), `...and never goes faster than 10% over it (peak ${stat(peaks)} m/s against ${(1.1 * T3).toFixed(2)})`);
  }

  /* 5. The verdicts under the thumb are slice 6's: the stored table (made on slice 6's code, tools/lib/slice6-verdicts.json) against this run. */
  {
    const old = JSON.parse(readFileSync(new URL("./lib/slice6-verdicts.json", import.meta.url), "utf8"));
    const diff = [];
    let n = 0;
    /* SLICE 9 REVIEW: the ORACLE only. The boost changes what an eager driver threads, which the spec expected; eager is compared with slice 8,
       contact by contact, in section 21. */
    for (const x of POOLED) for (const [name, make] of [["oracle", oracle]]) {
      const r = driveDecision(x.type, x.seed, x.type.cars, make), v = r.verdict, key = `${x.type.id}/${x.pool}#${x.seed}/${name}`;
      const now = { end: r.rs.end?.why, stars: v.stars, faults: ids(v).sort().join(","), praise: v.praise.map((f) => f.id).sort().join(","), delay: v.delay == null ? null : +v.delay.toFixed(2) };
      n++;
      if (!isDeepStrictEqual(old[key], now)) diff.push(`${key}: ${JSON.stringify(old[key])} -> ${JSON.stringify(now)}`);
    }
    check(n >= 200 && Object.keys(old).filter((key) => key.endsWith("/oracle")).length === n, `EXPOSURE: ${n} oracle (seed, policy) pairs compared with slice 6's stored verdicts (at least 200)`);
    check(diff.length === 0, `under the thumb at the full limit, the oracle's end, star, fault, praise and delay exactly as in slice 6 in every pooled seed: ${n - diff.length} of ${n} the same${diff.length ? ` -- differ: ${diff.slice(0, 5).join(" | ")}` : ""}`);
  }

  /* 6. Source text: the thumb is drawn, releasing keeps the speed, and a drag inside the zone never pans. */
  {
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
    const down = /const onDown = [\s\S]*?\n  \};/.exec(src)?.[0] ?? "", move = /const onMove = [\s\S]*?\n  \};/.exec(src)?.[0] ?? "", up = /const onUp = [\s\S]*?\n  \};/.exec(src)?.[0] ?? "";
    check(down.length > 0 && move.length > 0 && up.length > 0, "EXPOSURE: onDown, onMove and onUp were found in the source");
    check(!/aim\(|setTarget\(|\.target = |press\(/.test(up) && /grab = null/.test(up), "releasing the finger keeps the target: onUp ends the grab and sets no speed (source text)");
    check(/inRect\(zone, q\.x, q\.y\)\) \{[\s\S]*?return;\s*\}/.test(down) && down.indexOf("grab = {") > -1 && down.indexOf("grab = {") < down.indexOf("canPan()") && /canPan\(\) && !inRect\(zone, q\.x, q\.y\)/.test(down), "a touch inside the control's zone starts the grab and returns before the pan branch; the pan branch needs a touch outside the zone (source text)");
    check(/if \(grab && e\.pointerId === grab\.id\) \{[^}]*aim\(thumbTarget\(grab, q\.y, size\)\)[^}]*return;/.test(move) && move.indexOf("grab") < move.indexOf("panFree("), "the grabbing finger's moves set the speed and return before any pan or pinch (source text)");
    check(/offsetOf\(rs\.target, size\)/.test(src) && /offsetOf\(me\.v, size\)/.test(src) && /bar = \{ x: q\.x, y: q\.y \}/.test(src), "the bar is drawn from the press point on the canvas, the target and the car's own speed on one scale (source text)");
    check(/const go = \(\) =>/.test(src) && /if \(was !== "gone" && rs\.phase === "gone"\) go\(\)/.test(src), "the camera's GO runs when setTarget makes the round gone, wherever the finger is (source text)");
    check(speedOf("gone", false) === 1 && speedOf("gone", true) === FAST && speedOf("waiting", true) === 1, "FAST applies only once the car is clear of the box: speedOf(gone, not clear) is 1, (gone, clear) is FAST");
    {
      const fz2 = frozenOf.get(tag(x0)); let rs = setTarget(press(fz2), LIMIT), seenIn = false, seenClear = false, wrong = 0;
      for (let i = 0; i < 400 && !rs.end; i++) { rs = roundTick(rs); const p = pathOf(rs), inBox = rs.me.k === rs.targetK && rs.me.s > p.stopAt && rs.me.s < p.clearAt; if (inBox) { seenIn = true; if (clearOfBox(rs)) wrong++; } else if (rs.me.s >= p.clearAt || rs.me.k !== rs.targetK) { seenClear = true; if (!clearOfBox(rs)) wrong++; } }
      check(seenIn && seenClear && wrong === 0, `EXPOSURE: clearOfBox is false while the car is in the box and true once it is out, over a whole round (seen in the box: ${seenIn}, seen clear: ${seenClear})`);
    }
  }
}

console.log("\n19. GHOST CARS AT THE EDGE (slice 7): an arriving or holding car off the screen, on its own path, 24 px in, gone when it is on");
{
  const frozen = POOLED.map((x) => ({ x, rs: frozenOf.get(tag(x)) })).filter((e) => e.rs);
  const sizes = [{ w: 400, h: 800 }, { w: 800, h: 400 }];
  const viewFor = (rs, size) => { const p = driverPose(rs.me, rs.world.course), fc = frameCamera(decisionFrame(rs), p, size); return viewOf(fc.k, { ...fc.cam, id: null }, fc.rot, size); };
  const inside = (v, size, q, m = 0) => { const [px, py] = v.P(q.x, q.y, q.z ?? 0); return px >= m && px <= size.w - m && py >= m && py <= size.h - m; };
  const pathPts = (rs, a) => { const L = rs.world.course.at[a.k ?? 0].layout, path = L.paths[a.route], out = []; for (let s = 0; s <= path.length; s += 0.1) out.push({ s, ...poseOnGraph(rs.world.course, a.k ?? 0, a.route, s) }); return { path, out }; };
  check(GHOST_INSET === 24 && GHOST_ALPHA[0] === 0.25 && GHOST_ALPHA[1] === 0.6 && ARRIVE_WITHIN === 4, "the constants: inset 24 px, opacity 0.25 to 0.6, 4 s (stated here, [invented])");
  const offGhosts = [], notOnScreen = [], notOnPath = [], badHeading = [], badAlpha = [], ghostOnScreen = [], ghostIrrelevant = [], missing = [];
  let seedsOff = 0, placements = 0, onScreenRel = 0, offIrrelevant = 0, worstPath = 0, worstHead = 0, worstIn = Infinity;
  for (const { x, rs } of frozen) {
    const own = conflictingNow(rs);
    let any = false;
    for (const size of sizes) {
      const v = viewFor(rs, size);
      for (const c of own) {
        const a = c.a, q = poseOf(rs.world, a), rel = c.why === "arriving" || c.why === "holds", on = inside(v, size, q), g = ghostOf(rs.world, rs.me, a, v, size);
        if (rel && !on) {
          placements++; any = true;
          if (!g) { missing.push(`${tag(x)}/${size.w}x${size.h}:${a.id}`); continue; }
          const [gx, gy] = v.P(g.x, g.y, g.z), inset = Math.min(gx, size.w - gx, gy, size.h - gy);
          worstIn = Math.min(worstIn, inset);
          if (!(inset >= GHOST_INSET - 1)) notOnScreen.push(`${tag(x)}/${size.w}x${size.h}:${a.id}(${inset.toFixed(1)})`);
          const { path, out } = pathPts(rs, a);
          let best = Infinity, bs = 0;
          for (const o of out) { if (o.s < a.s - 0.5) continue; const d = Math.hypot(o.x - g.x, o.y - g.y); if (d < best) { best = d; bs = o.s; } }
          worstPath = Math.max(worstPath, best);
          if (!(best <= 0.5)) notOnPath.push(`${tag(x)}/${size.w}x${size.h}:${a.id}(${best.toFixed(2)} m)`);
          const e0 = poseOnGraph(rs.world.course, a.k ?? 0, a.route, Math.max(0, bs - 0.25)), e1 = poseOnGraph(rs.world.course, a.k ?? 0, a.route, Math.min(path.length, bs + 0.25));
          const ph = (Math.atan2(e1.y - e0.y, e1.x - e0.x) * 180) / Math.PI, dh = Math.abs((((g.heading - ph) % 360) + 540) % 360 - 180);
          worstHead = Math.max(worstHead, dh);
          if (!(dh <= 5)) badHeading.push(`${tag(x)}/${size.w}x${size.h}:${a.id}(${dh.toFixed(1)})`);
          if (!(g.alpha >= 0.25 - 1e-9 && g.alpha <= 0.6 + 1e-9)) badAlpha.push(`${tag(x)}:${a.id}(${g.alpha})`);
        } else if (rel && on) { onScreenRel++; if (g) ghostOnScreen.push(`${tag(x)}/${size.w}x${size.h}:${a.id}`); }
        else if (!rel) { if (!on) offIrrelevant++; if (g) ghostIrrelevant.push(`${tag(x)}/${size.w}x${size.h}:${a.id}`); }
      }
    }
    if (any) seedsOff++;
  }
  check(seedsOff >= 10 && placements >= 20, `EXPOSURE: in ${seedsOff} of ${frozen.length} seeds (${(100 * seedsOff / frozen.length).toFixed(1)}%) an arriving or holding car is off the screen at the freeze, ${placements} placements over 400x800 and 800x400 (at least 10 seeds, 20 placements) [M, this run]`);
  check(missing.length === 0, `every such car gets a ghost${missing.length ? ` -- not ${missing.slice(0, 5).join(" ")}` : ""}`);
  check(notOnScreen.length === 0, `every ghost projects at least ${GHOST_INSET - 1} px inside the screen (the closest was ${worstIn.toFixed(1)} px) [M, this run]${notOnScreen.length ? ` -- not ${notOnScreen.slice(0, 5).join(" ")}` : ""}`);
  check(notOnPath.length === 0, `every ghost lies on that car's own path, ahead of it, within 0.5 m of a point on it (the furthest was ${worstPath.toFixed(3)} m) [M, this run]${notOnPath.length ? ` -- not ${notOnPath.slice(0, 5).join(" ")}` : ""}`);
  check(badHeading.length === 0, `its heading is the path's there to 5 degrees (the largest was ${worstHead.toFixed(2)}) [M, this run]${badHeading.length ? ` -- not ${badHeading.slice(0, 5).join(" ")}` : ""}`);
  check(badAlpha.length === 0, `its opacity is in [0.25, 0.6]${badAlpha.length ? ` -- not ${badAlpha.slice(0, 5).join(" ")}` : ""}`);
  check(onScreenRel >= 10, `EXPOSURE: ${onScreenRel} arriving or holding cars are ON the screen at the freeze (at least 10), and ${offIrrelevant} other cars are off it`);
  check(ghostOnScreen.length === 0 && ghostIrrelevant.length === 0, `no car on the screen has a ghost, and no car that is neither arriving nor holding has one${ghostOnScreen.length + ghostIrrelevant.length ? ` -- not ${[...ghostOnScreen, ...ghostIrrelevant].slice(0, 5).join(" ")}` : ""}`);

  /* The opacity rises as the car closes, over a waiting run (the camera held where it was at the freeze). */
  {
    const series = [];
    for (const { x, rs: rs0 } of frozen.filter((e) => e.x.pool === "wait")) {
      const size = sizes[0], v = viewFor(rs0, size), by = new Map();
      let rs = press(rs0);
      for (let i = 0; i < 200 && !rs.end && rs.world.t - rs0.decision.decideAt < 10; i++) {
        for (const a of rs.world.actors) {
          if (a.player || a.shadow) continue;
          const g = ghostOf(rs.world, rs.me, a, v, size);
          if (g) { if (!by.has(a.id)) by.set(a.id, []); by.get(a.id).push({ alpha: g.alpha, s: a.s }); }
        }
        rs = roundTick(rs);
      }
      for (const [id, xs] of by) if (xs.length >= 3) series.push({ x, id, xs });
    }
    const seeds = new Set(series.map((q) => tag(q.x))), bad = series.filter((q) => q.xs.some((p, i) => i && p.alpha < q.xs[i - 1].alpha - 1e-9 && p.s >= q.xs[i - 1].s));
    const rising = series.filter((q) => q.xs[q.xs.length - 1].alpha > q.xs[0].alpha + 0.02);
    check(seeds.size >= 5 && series.length >= 5, `EXPOSURE: ${series.length} ghosted cars followed over a waiting run (3 or more ticks each), in ${seeds.size} seeds (at least 5)`);
    check(rising.length >= 3, `EXPOSURE: the opacity actually rises in ${rising.length} of them (at least 3), so the line below has a rise to hold`);
    check(bad.length === 0, `while a ghosted car closes (its distance along the path grows) its ghost's opacity never falls${bad.length ? ` -- not ${bad.slice(0, 5).map((q) => `${tag(q.x)}:${q.id}`).join(" ")}` : ""}`);
  }

  /* Source text: the ghost is drawn as a silhouette through the view, with no number; the slice-5/6 streaks and edge badges are gone. */
  {
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), st = readFileSync(new URL("../src/game/stage.js", import.meta.url), "utf8");
    check(/ghostOf\(world, drawMe, a, view, size, carry\)/.test(src) && /ctx\.globalAlpha = g\.alpha/.test(src) && /ghostBox\(g\)/.test(src), "Game.jsx draws each ghost as a filled silhouette of its box through the view with its own opacity (source text)");
    const block = /const g = ghostOf\([\s\S]*?ctx\.restore\(\);/.exec(src)?.[0] ?? "";
    check(block.length > 0 && !/fillText|measureText/.test(block), "...and no number goes with it (source text)");
    check(!/streaksFor|streakOf|edgePoint|createLinearGradient/.test(src) && !/export (const|function) (streakOf|streaksFor|edgePoint|STREAK_S|EDGE_INSET)\b/.test(st), "the motion streaks and the edge badges are gone from the screen and from stage.js (source text)");
  }
}

console.log("\n20. A HAZARD AFTER THE TURN (slice 8): the sim's person, STOP at the full brake, the verdict");
{
  const HT = TYPES.map((t) => t.hazardType), HAZ = HT.flatMap((ht) => ht.pools.hazard.map((seed) => ({ ht, seed })));
  const htag = (x) => `${x.ht.id}#${x.seed}`;
  const LAG = REACTION_FLOOR + 0.5;   // the oracle's STOP, s after the step-off [invented, the spec's]
  /* Each hazard seed driven three ways by the check's own driver (tools/lib/hazard-drive.mjs): the oracle's GO and no stop; and a STOP at REACTION_FLOOR + 0.5 s after the person steps off. */
  const free = new Map(), stopped = new Map();
  for (const x of HAZ) { free.set(htag(x), hazardRun(x.ht, x.seed, x.ht.cars)); stopped.set(htag(x), hazardRun(x.ht, x.seed, x.ht.cars, { stopAfter: LAG })); }

  /* 1. The pools, and whether they are the sim's. */
  for (const ht of HT) console.log(`        ${ht.id}: cars ${ht.cars}, ${ht.pools.hazard.length} hazard seeds`);
  /* SLICE 9 REVIEW: the floor is held where it is drawn. A pool under HAZARD_MIN (5) is never drawn, over 2000 sets (10000 rounds). */
  { const counts = new Map(); let rounds = 0;
    for (let s = 1; s <= 2000; s++) for (const x of drawSet(s)) { rounds++; if (x.pool === "hazard") counts.set(x.type.id, (counts.get(x.type.id) ?? 0) + 1); }
    const small = HT.filter((ht) => ht.pools.hazard.length > 0 && ht.pools.hazard.length < HAZARD_MIN);
    const drawnSmall = small.filter((ht) => counts.get(ht.id));
    const hz = [...counts.values()].reduce((a, b) => a + b, 0);
    console.log(`        pool sizes: ${HT.map((ht) => `${ht.id.replace("-hazard", "")} ${ht.pools.hazard.length}`).join(", ")}; hazard rounds ${hz} of ${rounds} (${(100 * hz / rounds).toFixed(1)}%) [M, this run], by type: ${[...counts].map(([k, n]) => `${k} ${n}`).join(", ")}`);
    check(hz > 0 && counts.size >= 2, `EXPOSURE: hazard rounds were drawn (${hz}) in ${counts.size} types (at least 2)`);
    check(drawnSmall.length === 0 && [...counts.keys()].every((id) => HT.find((ht) => ht.id === id).pools.hazard.length >= HAZARD_MIN), `no hazard pool under HAZARD_MIN (${HAZARD_MIN}) is ever drawn${small.length ? ` (under it, not drawn: ${small.map((ht) => `${ht.id} ${ht.pools.hazard.length}`).join(", ")})` : ""}${drawnSmall.length ? ` -- DRAWN: ${drawnSmall.map((ht) => ht.id).join(" ")}` : ""}`); }
  check(HAZ.length >= 20 && HT.filter((ht) => ht.pools.hazard.length).length >= 2, `EXPOSURE: ${HAZ.length} hazard seeds in ${HT.filter((ht) => ht.pools.hazard.length).length} types (at least 20 seeds, 2 types)`);
  const gone = HAZ.filter((x) => !free.get(htag(x))?.step);
  check(gone.length === 0, `every hazard seed has a person who steps onto the player's path after its stop line, with the player's nose still short of the paint, under the oracle's drive${gone.length ? ` -- not ${gone.slice(0, 5).map(htag).join(" ")}` : ""}`);
  const mine = HAZ.filter((x) => free.get(htag(x))?.step && !free.get(htag(x)).step.preGo);
  check(HAZ.filter((x) => free.get(htag(x))?.step?.preGo).length === HAZ.length - gone.length && mine.length === 0, `THE PERSON IS THE SIM'S: in every hazard seed the one who steps out is in the world's people before the player's GO (their id is in \`world.peds\` at the freeze or while it waited)${mine.length ? ` -- not ${mine.slice(0, 5).map(htag).join(" ")}` : ""}`);
  {
    /* Source text: nothing in src/game writes a person into the world. The detector is shown to fire on a sample that does. */
    const writes = /\bpeds\s*:|\.peds\s*=[^=]|peds\.push|\bpedN\s*:|strikePed|stepPeds|\.peds\s*\[[^\]]*\]\s*=[^=]/;
    const files = ["Game.jsx", "autopilot.js", "control.js", "round.js", "rounds.js", "stage.js", "words.js", "look.js"];
    const hits = files.filter((f) => writes.test(readFileSync(new URL(`../src/game/${f}`, import.meta.url), "utf8")));
    check(writes.test("const w = { ...world, peds: [{ id: 'x' }] };") && writes.test("world.peds.push(p)") && !writes.test("const q = world.peds ?? [];"), "EXPOSURE: the source-text detector fires on a sample that writes a person into the world and not on one that reads");
    check(hits.length === 0, `src/game never writes a person into the world (source text, ${files.length} files)${hits.length ? ` -- in ${hits.join(" ")}` : ""}`);
    const rsrc = readFileSync(new URL("../src/game/round.js", import.meta.url), "utf8");
    check(/pedRisk: HAZARD_RISK, pedEvery: HAZARD_EVERY/.test(rsrc) && (rsrc.match(/pedRisk/g) ?? []).length === 2, "the world's two fields, pedRisk and pedEvery, are set in one place, roundWorld, from the two constants (source text)");
  }

  /* 2. Fairness: the oracle with STOP at REACTION_FLOOR + 0.5 s strikes nobody. */
  {
    const bad = HAZ.filter((x) => { const r = stopped.get(htag(x)); return !r?.step || r.struck || !r.restShort || r.step.id !== free.get(htag(x))?.step?.id; });
    check(bad.length === 0, `FAIRNESS: with STOP ${LAG.toFixed(2)} s (REACTION_FLOOR ${REACTION_FLOOR} + 0.5) after they step off, the oracle strikes nobody and rests short of the crosswalk, for the same person, in every hazard seed (${HAZ.length - bad.length} of ${HAZ.length})${bad.length ? ` -- not ${bad.slice(0, 5).map(htag).join(" ")}` : ""}`);
    const room = HAZ.map((x) => { const r = stopped.get(htag(x)); return r?.step ? cwAheadOf(r.rs.me, r.rs.world, crosswalksOf(r.rs.world.course)[r.step.cw]) : NaN; }).filter((v) => v === v);
    const gap = HAZ.map((x) => stopped.get(htag(x))?.minGap).filter((v) => v != null && v < 1e6);
    console.log(`        the oracle's margin: at rest the nose is ${stat(room)} m short of the crosswalk's middle; the closest the person came to the car ${stat(gap)} m [M, this run]`);
    check(room.length === HAZ.length && room.every((v) => v > 0), "EXPOSURE: every stop run came to rest with the crosswalk's middle ahead of the nose (the margin above is positive in all of them)");
  }

  /* 3. The danger is real: without a stop the person is struck or within 1 m. */
  {
    const near = HAZ.filter((x) => { const r = free.get(htag(x)); return r && (r.struck || r.minGap <= 1 + 1e-9); });
    const struck = HAZ.filter((x) => free.get(htag(x))?.struck);
    const share = near.length / Math.max(1, HAZ.length);
    console.log(`        no stop: ${near.length} of ${HAZ.length} hazard seeds strike the person or come within 1 m (${(100 * share).toFixed(0)}%), ${struck.length} strike [M, this run]`);
    check(HAZ.length >= 20 && share >= 0.8, `THE DANGER IS REAL: in ${(100 * share).toFixed(0)}% of hazard seeds the oracle with NO stop strikes the person or comes within 1 m of them (at least 80% [invented, the spec's])`);
  }

  /* 4. STOP: a tap after GO brakes at the car's full brake, and a drag is never a tap. */
  {
    const rows = [];
    for (const x of HAZ) {
      const r = stopped.get(htag(x));
      if (!r?.stopTick) continue;
      for (const q of r.speeds) if (q.t > r.stopTick + 1e-9 && q.v0 > 0.5) rows.push({ x, ratio: ((q.v0 - q.v) / DT) / -accelFor(-1, q.v0), dec: (q.v0 - q.v) / DT });
    }
    const worst = rows.reduce((m, q) => Math.min(m, q.ratio), Infinity);
    check(rows.length >= 100, `EXPOSURE: ${rows.length} braking ticks after a STOP, over ${new Set(rows.map((q) => htag(q.x))).size} seeds (at least 100)`);
    check(rows.every((q) => q.ratio >= 0.9), `STOP brakes at the car's full brake: every tick's deceleration is at least 0.9 of -accelFor(-1, v) (worst ${worst.toFixed(3)}; deceleration ${stat(rows.map((q) => q.dec))} m/s^2 [M, this run])`);
    check(rows.some((q) => q.dec > HARSH_AT + 1), `...and it is the full brake and not the drag's soft one: some tick brakes harder than HARSH_AT + 1 (${(HARSH_AT + 1).toFixed(2)} m/s^2; HARSH_AT is the drag's own pace) [M, this run: peak ${Math.max(...rows.map((q) => q.dec)).toFixed(2)}]`);
    /* A drag to 0 is the soft brake, in the same place: measured, so the two are shown to differ. */
    const x1 = HAZ[0], st = free.get(htag(x1));
    check(isTap(100, 0) && isTap(TAP_MS - 1, DEAD - 1) && !isTap(TAP_MS, 0) && !isTap(100, DEAD) && !isTap(100, 3 * DEAD) && TAP_MS === 250, `isTap: under TAP_MS (250 ms [invented]) and under DEAD (${DEAD} px) is a tap; a touch that lasts TAP_MS, or moves DEAD px or more, is not`);
    let drag = true;
    for (let ms = 0; ms <= 600; ms += 10) for (let px = DEAD; px <= 400; px += 2) if (isTap(ms, px)) drag = false;
    check(drag, "A DRAG IS NEVER READ AS A TAP: no duration under 600 ms and movement from DEAD to 400 px is a tap (a 61 x 200 grid)");
    /* STOP before GO is nothing; after it, a later drag up clears it and the car goes. */
    const fz = toDecision(x1.ht, x1.seed, x1.ht.cars), w = press(fz);
    check(stopNow(fz) === fz && stopNow(w) === w, "STOP before GO is nothing (frozen and waiting rounds are returned as they were): a tap there is slice 7's press");
    let rs = setTarget(press(fz), LIMIT);
    for (let i = 0; i < 200 && !rs.end && rs.me.v < 3.5; i++) rs = roundTick(rs);   // SLICE 9 REVIEW: to 3.5 m/s [instrument], not a fixed 60 ticks the boosted round outlives
    const v0 = rs.me.v;
    rs = stopNow(rs);
    let n = 0;
    while (rs.me.v > 0.1 && n++ < 200 && !rs.end) rs = roundTick(rs);
    const atRest = rs.me.v <= 0.1, held = rs.stop === true && rs.target === 0;
    const restS = rs.me.s;
    rs = setTarget(rs, LIMIT);
    for (let i = 0; i < 40 && !rs.end; i++) rs = roundTick(rs);
    check(v0 > 3 && atRest && held && !rs.stop && rs.me.v > 1 && rs.me.s > restS + 1, `STOP, then a drag up: at ${v0.toFixed(1)} m/s STOP brings the car to rest (target 0, stop held), and the next target above 0 clears it and the car goes again (${rs.me.v.toFixed(1)} m/s two seconds on)`);
    void st;
  }

  /* 5. The verdict. */
  {
    /* STOP runs at several lags, over every hazard seed, to get stops short, late stops and strikes. */
    const lags = [LAG, 0.6, 1.0, 1.5, 2.2], runs = [];
    for (const x of HAZ) for (const lag of lags) { const r = lag === LAG ? stopped.get(htag(x)) : hazardRun(x.ht, x.seed, x.ht.cars, { stopAfter: lag }); if (r?.step) runs.push({ x, lag, r }); }
    const hits = runs.filter((q) => q.r.struck), shorts = runs.filter((q) => !q.r.struck && q.r.restShort);
    check(hits.length >= 3 && shorts.length >= 20, `EXPOSURE: ${hits.length} runs strike the person (at least 3) and ${shorts.length} stop short of them (at least 20), over ${runs.length} stop runs`);
    check(hits.every((q) => q.r.rs.end?.why === "contact" && q.r.verdict.stars === 0 && q.r.verdict.faults.some((f) => f.id === "struckPerson" && f.words === "You hit a pedestrian.")), `a strike gives 0 stars, the round ends in contact, and the words "You hit a pedestrian." (${hits.length} runs)`);
    check(hits.every((q) => !q.r.verdict.praise.some((f) => f.id === "stoppedInTime")), "...and no \"Stopped in time.\" with it (every strike run)");
    check(shorts.every((q) => q.r.verdict.praise.some((f) => f.id === "stoppedInTime" && f.words === "Stopped in time.")), `a stop short gives the praise stoppedInTime, "Stopped in time." (${shorts.length} runs)`);
    const off = shorts.map((q) => ({ q, d: Math.abs(q.r.verdict.hazard.reaction - (q.r.stopTick - q.r.step.t)) }));
    check(shorts.every((q) => q.r.verdict.hazard?.reaction != null) && off.every((o) => o.d <= DT + 1e-9), `the reaction time on the verdict equals the check's own (the tick of the STOP less the tick the person stepped off) to one tick: worst difference ${Math.max(...off.map((o) => o.d)).toFixed(3)} s (DT ${DT}) over ${shorts.length} runs; reactions ${stat(shorts.map((q) => q.r.verdict.hazard.reaction))} s [M, this run]`);
    /* A STOP with no hazard costs nothing from this slice: seeds where nobody steps out, stopped two seconds after GO. */
    const quiet = [];
    for (const ht of HT) for (let seed = 1; seed <= 40 && quiet.length < 40; seed++) {
      const f = hazardRun(ht, seed, ht.cars);
      if (!f || f.step) continue;
      let rs = toDecision(ht, seed, ht.cars);
      const { policy } = oracle();
      let t0 = null, anyStep = false, prevPeds = new Map();
      while (!rs.end) {
        if (rs.phase !== "gone") { if (policy(rs) === "go") { rs = setTarget(rs, LIMIT); t0 = rs.world.t; } else if (rs.phase === "frozen") rs = press(rs); }
        else if (t0 != null && rs.world.t - t0 >= 2 && !rs.stop && rs.me.v > 1) rs = stopNow(rs);
        rs = roundTick(rs);
        if (rs.phase === "gone") { for (const p of rs.world.peds ?? []) if (p.state === "crossing" && prevPeds.get(p.id) !== "crossing") anyStep = true; prevPeds = new Map((rs.world.peds ?? []).map((p) => [p.id, p.state])); }
        if (rs.phase === "gone" && rs.stop && rs.me.v < 0.1) break;
      }
      if (rs.stop && !anyStep) quiet.push({ ht, seed, v: verdictOf(rs) });
    }
    check(quiet.length >= 10, `EXPOSURE: ${quiet.length} rounds where nobody stepped out and the player stopped anyway (at least 10)`);
    check(quiet.every((q) => q.v.hazard === null && !q.v.praise.some((f) => f.id === "stoppedInTime") && !q.v.faults.some((f) => f.id === "struckPerson")), "a STOP with no hazard has no hazard verdict: no reaction time, no praise, no struck person (the intersection's own faults are whatever the sim's detectors say)");
  }

  /* 6. Plain seeds are the plain maps, untouched; the autopilot's people rule only reaches the go phase. */
  {
    check(TYPES.every((t) => !t.hazard && t.map().roads.every((r) => !r.crosswalk)), "every plain type's map has no crosswalk and is not a hazard round: the plain seeds' verdicts are section 18's, unchanged");
    const asrc = readFileSync(new URL("../src/game/autopilot.js", import.meta.url), "utf8");
    check(/phase === "go" \? \{ \.\.\.world, ignorePeds: true \} : world/.test(asrc), "after GO the autopilot asks the sim's stop marker without people (ignorePeds); before GO it is asked as ever (source text)");
    check(/if \(thumb && stopped\) slider = me\.v > 0\.05 \? -1 : HOLD/.test(asrc), "STOP is slider -1 until the car is at rest, then the hold (source text)");
    const gsrc = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
    check(/if \(rs\.phase === "gone"\) tap = \{/.test(gsrc) && /isTap\(performance\.now\(\) - was\.t0, was\.moved\)\) rs = stopNow\(rs\)/.test(gsrc), "a tap is decided at lift with isTap, and a touch only becomes a tap candidate when the round is already gone (source text)");
  }
}

console.log("\n21. THE LAUNCH IS A BOOST (slice 9): one opt-in sim change, power 1 is the old arithmetic to the bit, the boost is real, the top is the limit, no new contact, the feel drawn only while boosting");
{
  /* 1. THE SIM IS UNTOUCHED AT POWER 1. The expectation is a hash of the OLD code's output, made on 31a9d3d (slice 8) and stated here, not read from the code under test. */
  const grid = (f) => { const out = []; for (let i = -100; i <= 100; i++) for (let v = 0; v <= 40; v += 0.5) for (const g of [-0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.23]) out.push(f(i / 100, v, g).toString()); return out; };
  const sha = (a) => createHash("sha1").update(a.join(",")).digest("hex");
  const OLD_ACCEL = "4bbdc5d3d2038e96dd44c43c355f6b003d0daa59", OLD_SLIDER = "0a0e55cb850b3bcd078ce07d2044727a7feb4a97";   // [M, node on 31a9d3d's src/sim/player.js: 113967 and 22413 values]
  const absent = grid((s, v, g) => accelFor(s, v, g)), one = grid((s, v, g) => accelFor(s, v, g, 1));
  check(absent.length === 113967 && sha(absent) === OLD_ACCEL, `accelFor with power absent is the old formula to the last bit: the SHA-1 of ${absent.length} values (slider -1..1 by 0.01, speed 0..40 by 0.5, 7 grades) is slice 8's [M, 31a9d3d]`);
  check(sha(one) === OLD_ACCEL, "...and with power 1, the same 113967 values, to the last bit");
  const so = [], so1 = [];
  for (let a = -9; a <= 3; a += 0.05) for (let v = 0; v <= 30; v += 1) for (const g of [-0.1, 0, 0.1]) { so.push(sliderFor(a, v, g).toString()); so1.push(sliderFor(a, v, g, 1).toString()); }
  check(sha(so) === OLD_SLIDER && sha(so1) === OLD_SLIDER, `sliderFor, power absent and 1, is the old values to the last bit (${so.length} values) [M, 31a9d3d]`);
  /* Power moves only the throttle: brake and coast are the same at every power (a negative assertion, with its exposure line). */
  let moved = 0, same = 0, brakeDiff = 0;
  for (let i = -100; i <= 100; i++) for (let v = 0; v <= 33; v += 1.5) for (const g of [-0.1, 0, 0.1]) for (const p of [0.5, 2.5, 4]) {
    const s = i / 100, a1 = accelFor(s, v, g), ap = accelFor(s, v, g, p);
    if (s <= NEUTRAL) { if (ap !== a1) brakeDiff++; else same++; } else if (ap !== a1) moved++;
  }
  check(moved >= 1000 && same >= 1000, `EXPOSURE: power moved ${moved} throttle values and was applied to ${same + brakeDiff} brake and coast values`);
  check(brakeDiff === 0, `power never touches the brake or the coast: slider at or under the neutral band is the same at power 0.5, 2.5 and 4 as at 1, in all ${same} samples`);
  check(Math.abs(accelFor(1, 0, 0, BOOST) - (BOOST * T_MAX - resistance(0))) < 1e-9 && accelFor(1, 10, 0, 2) > accelFor(1, 10, 0, 1) && accelFor(1, 10, 0, 2) < accelFor(1, 10, 0, 3), `full throttle's supply is power x T_MAX: from rest at BOOST ${BOOST} it is ${accelFor(1, 0, 0, BOOST).toFixed(2)} m/s^2 (${BOOST} x ${T_MAX.toFixed(3)} - ${resistance(0).toFixed(2)}), against ${accelFor(1, 0).toFixed(2)} at 1, and it rises with power [M, this run]`);
  check(BOOST === 2.5, "BOOST is 2.5 [invented, for Jay to tune]");

  /* 2. THE BOOST IS REAL and 3. THE TOP IS THE LIMIT, measured tick to tick under the oracle, over every `now` seed of all four types. The round ends a few metres past
     the box, before the car is at its road's limit, so each run is carried on past its end (roundTick moves the world and the car on past rs.end, the autopilot still
     aiming for the kept target) for the top-speed lines. The limit is the ROAD's own (graph.js limitAt: 40 km/h on the residential legs, 50 on the collector), not the
     thumb's 50 km/h. */
  const peaks = [], over = [], tops = [], reach10 = [], byTask = {};
  let tickCount = 0, hardAfterGo = 0, hardBeforeGo = 0;
  for (const x of POOLED.filter((e) => e.pool === "now")) {
    let peak = 0, goT = null, r10 = null, worstOver = -Infinity, topShare = 0;
    const note = (me, world) => { const posted = limitAt(world.course, me) ?? LIMIT; worstOver = Math.max(worstOver, me.v - posted); topShare = Math.max(topShare, me.v / posted); };
    const r = driveDecision(x.type, x.seed, x.type.cars, oracle, { onTick: (b, a) => {
      if (b.phase !== "gone") { if (a.phase !== "gone" && isHard(a.me)) hardBeforeGo++; return; }
      goT ??= b.decision.goAt;
      const acc = (a.me.v - b.me.v) / DT, full = BOOST * T_MAX - resistance(b.me.v, 0);
      if (b.me.v < 0.95 * LIMIT && Math.abs(b.me.grade ?? 0) < 0.01) peak = Math.max(peak, acc / full);
      tickCount++; note(a.me, a.world);
      if (isHard(a.me)) hardAfterGo++;
      if (r10 == null && a.me.v >= 10) r10 = a.world.t - goT;
    } });
    if (r.rs.end?.why === "through" && r.rs.decision.goAt != null) {
      let rs = r.rs;
      for (let i = 0; i < 400; i++) { rs = roundTick(rs); note(rs.me, rs.world); if (r10 == null && rs.me.v >= 10) r10 = rs.world.t - goT; }
    }
    peaks.push({ x, peak }); over.push(worstOver); tops.push(topShare); if (r10 != null) reach10.push(r10), (byTask[x.type.task] ??= []).push(r10);
  }
  const worstPeak = peaks.reduce((m, q) => Math.min(m, q.peak), Infinity);
  check(peaks.length >= 100 && hardAfterGo > 0, `EXPOSURE: ${peaks.length} oracle runs over the now pools, ${tickCount} ticks after GO, ${hardAfterGo} of them hard accelerating`);
  check(peaks.every((q) => q.peak >= 0.9), `THE BOOST IS REAL: in every oracle run the car's peak acceleration after GO is at least 0.9 of BOOST x T_MAX - resistance(v) on the flat (worst ${worstPeak.toFixed(3)}; peak ratios ${stat(peaks.map((q) => q.peak))}) [M, this run]`);
  console.log(`        from GO to 36 km/h (10 m/s), over ${reach10.length} oracle runs: ${stat(reach10)} s; by task: ${Object.entries(byTask).map(([k, v]) => `${k} ${v.length} runs ${stat(v)}`).join("; ")} [M, this run]`);
  const time50 = (power) => { for (let t = 0, vv = 0; t < 60; t += DT) { vv = Math.min(LIMIT, vv + accelFor(1, vv, 0, power) * DT); if (vv >= LIMIT - 1e-9) return t + DT; } return NaN; };
  console.log(`        GO to 50 km/h on the flat, full throttle: ${time50(BOOST).toFixed(2)} s at power ${BOOST}, against ${time50(1).toFixed(2)} s at power 1 (slice 8's car) [D: accelFor(1, v, 0, power) integrated at ${DT} s, the road's own limit not applied]`);
  check(reach10.length >= 100, `EXPOSURE: ${reach10.length} of ${peaks.length} oracle runs reached 36 km/h (at least 100)`);
  check(over.every((d) => d <= 0.3), `THE TOP IS THE LIMIT: no oracle run's speed, carried on past the round's end, exceeds its road's posted limit by more than 0.3 m/s [instrument] (worst ${Math.max(...over).toFixed(2)} m/s over)`);
  check(tops.filter((u) => u >= 0.9).length >= 100, `EXPOSURE: ${tops.filter((u) => u >= 0.9).length} runs got within 10% of their road's limit (at least 100), so the top line saw the top`);
  check(hardBeforeGo === 0, "the feel's trigger is silent before GO: not one tick before GO is hard accelerating, over every oracle run (the frozen and waiting car)");

  /* 4. NO NEW CONTACT: every pooled seed under oracle, eager and creep against slice 8's stored verdicts (tools/lib/slice8-verdicts.json, made by tools/measure/slice8-verdicts.mjs on 31a9d3d). */
  {
    const old = JSON.parse(readFileSync(new URL("./lib/slice8-verdicts.json", import.meta.url), "utf8"));
    const diff = [], byPol = { oracle: { b: 0, n: 0 }, eager: { b: 0, n: 0 }, creep: { b: 0, n: 0 } }, fresh = [];
    let n = 0;
    const contactOf = (r) => r.rs.end?.why === "contact" || r.verdict.faults.some((f) => f.id === "collision" || f.id === "struckPerson");
    for (const x of POOLED) for (const [name, make] of [["oracle", oracle], ["eager", eager], ["creep", creep]]) {
      const r = driveDecision(x.type, x.seed, x.type.cars, make), v = r.verdict, key = `${x.type.id}/${x.pool}#${x.seed}/${name}`, o = old[key];
      const now = { end: r.rs.end?.why, stars: v.stars, faults: ids(v).sort().join(","), praise: v.praise.map((f) => f.id).sort().join(","), delay: v.delay == null ? null : +v.delay.toFixed(2), contact: contactOf(r) };
      n++;
      if (o?.contact) byPol[name].b++;
      if (now.contact) byPol[name].n++;
      if (!isDeepStrictEqual(o, now)) diff.push(`${key} ${o ? `${o.stars}* [${o.faults}]${o.contact ? " CONTACT" : ""}` : "(none)"} -> ${now.stars}* [${now.faults}]${now.contact ? " CONTACT" : ""}`);
      if (now.contact && !o?.contact) fresh.push(key);
    }
    check(n >= 400 && Object.keys(old).filter((k) => /(now|wait)#\d+\/(oracle|eager|creep)$/.test(k)).length === n, `EXPOSURE: ${n} (seed, policy) pairs compared with slice 8's stored verdicts (at least 400; the stored table has the same pairs)`);
    check(byPol.eager.b >= 1, `EXPOSURE: slice 8 itself had ${byPol.eager.b} eager contacts (the policy that drives into traffic), so "no more contact" saw a case`);
    for (const name of ["oracle", "eager", "creep"]) console.log(`        ${name}: contact in ${byPol[name].b} seeds in slice 8, ${byPol[name].n} now [M, this run]`);
    check(["oracle", "eager", "creep"].every((p) => byPol[p].n <= byPol[p].b), `NO MORE CONTACT than slice 8, per policy: oracle ${byPol.oracle.n} against ${byPol.oracle.b}, eager ${byPol.eager.n} against ${byPol.eager.b}, creep ${byPol.creep.n} against ${byPol.creep.b}`);
    const calm = diff.filter((d) => /\/(oracle|creep) /.test(d));
    check(calm.length === 0, `oracle and creep verdicts are slice 8's in every pooled seed (${calm.length} differ${calm.length ? `: ${calm.slice(0, 3).join(" | ")}` : ""})`);
    console.log(`        verdicts changed: ${diff.length} of ${n} (eager ${diff.filter((d) => /\/eager /.test(d)).length}); seeds newly in contact under a policy: ${fresh.length ? fresh.join(", ") : "none"} [M, this run]`);
    for (const d of diff) console.log(`          ${d}`);
  }

  /* 5. The feel: pure properties, then source text. */
  {
    const hardMe = { v: 3, a: 6.5, grade: 0 }, softMe = { v: 3, a: 1, grade: 0 };
    check(isHard(hardMe) && !isHard(softMe) && !isHard({ v: 0, a: 0 }) && hardShare(hardMe) > HARD_AT && HARD_AT === 0.6, "isHard is above 0.6 of what the boosted full throttle could give at that speed: 6.5 m/s^2 at 3 m/s is hard, 1 is not, rest is not");
    const box = { w: 400, h: 800 }, dims = { length: 4.5, width: 1.8 };
    let st = newBoost();
    check(lagOf(st) === 0 && streaksOf(st, 13, LIMIT, box, 1).length === 0 && shakeOf(st, 1).x === 0 && shakeOf(st, 1).y === 0 && spawnPuffs(st, { x: 0, y: 0, heading: 0 }, dims) === st, "with the car not boosting nothing is drawn: no lag, no streaks, no shake, no puffs");
    let maxLag = 0, maxShake = 0, puffsMade = 0, lateSmoke = 0, lastStreaks = 0;
    for (let t = 0; t < 1.0; t += 0.05) {
      st = boostStep(st, true, 0.05);
      maxLag = Math.max(maxLag, lagOf(st)); const sh = shakeOf(st, t); maxShake = Math.max(maxShake, Math.abs(sh.x), Math.abs(sh.y));
      const before = st.puffs.length; st = spawnPuffs(st, { x: 0, y: 0, heading: 0 }, dims);
      if (st.puffs.length > before) { puffsMade++; if (st.since >= SMOKE_S) lateSmoke++; }
      lastStreaks = streaksOf(st, 13.9, LIMIT, box, t).length;
    }
    check(puffsMade >= 4 && lateSmoke === 0 && puffsMade <= Math.ceil(SMOKE_S / 0.05) + 1, `EXPOSURE + smoke: ${puffsMade} frames spawned puffs, all in the first ${SMOKE_S} s of the launch (${lateSmoke} later)`);
    check(maxLag > 0.95 * LAG_M && maxLag <= LAG_M + 1e-9 && maxShake <= SHAKE_PX + 1e-9 && maxShake > 0.5, `the camera trails by up to ${LAG_M} m (reached ${maxLag.toFixed(2)}) and the shake is at most ${SHAKE_PX} px per axis (reached ${maxShake.toFixed(2)}) [spec; M, this run]`);
    check(lastStreaks > 0 && lastStreaks <= STREAKS_MAX, `speed lines: ${lastStreaks} streaks at 50 km/h while boosting (at most ${STREAKS_MAX})`);
    const fast = streaksOf(st, 13.9, LIMIT, box, 1), slow = streaksOf(st, 4, LIMIT, box, 1);
    check(fast.length > slow.length && slow.length > 0 && (fast[0].y1 - fast[0].y0) > (slow[0].y1 - slow[0].y0), `their count and length rise with speed: ${slow.length} short ones at 4 m/s, ${fast.length} long ones at 13.9`);
    let u = boostStep({ ...st, k: 1, shake: 0 }, false, 0), steps = 0;
    while (lagOf(u) > 1e-9 && steps < 100) { u = boostStep(u, false, 0.05); steps++; }
    check(Math.abs(steps * 0.05 - EASE_BACK) <= 0.1 && SHAKE_S === 0.4, `the camera eases back in ${(steps * 0.05).toFixed(2)} s (about ${EASE_BACK} s) and the shake fades over ${SHAKE_S} s`);
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
    check(/boost = boostStep\(boost, rs\.phase === "gone" && !rs\.end && isHard\(me\), dt\)/.test(src), "Game.jsx feeds the feel only while the round is gone and not over and the car is accelerating hard (source text)");
    check(/const lag = lagOf\(boost\);\s*\n\s*if \(lag > 0\)/.test(src) && /boost\.shake > 0 \? shakeOf\(boost,/.test(src) && /if \(boost\.on\)[^\n]*spawnPuffs\(boost,/.test(src) && /if \(boost\.k > 0\) \{[\s\S]*?streaksOf\(boost,/.test(src), "the camera lag, the shake, the tire smoke and the speed lines are each drawn under a guard on the boost state, in Game.jsx (source text)");
    const loop = src.slice(src.indexOf("export function runRound"), src.indexOf("export default function"));
    check(loop.length > 5000 && !/useState|setState|useReducer/.test(loop), `EXPOSURE + no React state is written inside runRound's frame loop (${loop.length} characters of source text read)`);
    const asrc = readFileSync(new URL("../src/game/autopilot.js", import.meta.url), "utf8"), rsrc = readFileSync(new URL("../src/game/round.js", import.meta.url), "utf8");
    check(/const power = phase === "go" \? BOOST : 1;/.test(asrc) && /power: inp\.power/.test(rsrc), "the car carries BOOST only in the go phase, and round.js hands it to the sim as the input's power (source text)");
    /* ...and by behaviour: the autopilot's input. */
    const rs0 = frozenOf.get(tag(POOLED.find((e) => e.pool === "now" && e.type.task === "straight"))), w = setTarget(press(rs0), LIMIT);
    const go = autoInput(w.me, w.world, { task: w.def.task, phase: "go", target: LIMIT }), hold = autoInput(w.me, w.world, { task: w.def.task, phase: "hold" }), app = autoInput(w.me, w.world, { task: w.def.task, phase: "approach" });
    check(go.power === BOOST && hold.power === 1 && app.power === 1 && go.slider === 1, `autoInput: go carries power ${go.power} with the throttle at full (slider ${go.slider}) at a full target from rest; hold and approach carry ${hold.power} and ${app.power}`);
    const nearTop = autoInput({ ...w.me, v: LIMIT - 0.2 }, w.world, { task: w.def.task, phase: "go", target: LIMIT });
    check(nearTop.slider < 1, `within 0.5 m/s of the target the full throttle gives way to slice 7's pull (slider ${nearTop.slider.toFixed(2)} at 0.2 m/s short)`);
  }

  /* 6. STOP is still the full brake and no more: a boosted engine does not strengthen it. */
  {
    const HZ = TYPES.map((t) => t.hazardType).flatMap((ht) => ht.pools.hazard.slice(0, 15).map((seed) => ({ ht, seed })));
    const rows = [];
    for (const x of HZ) {
      const r = hazardRun(x.ht, x.seed, x.ht.cars, { stopAfter: REACTION_FLOOR + 0.5 });
      if (!r.stopTick) continue;
      for (const q of r.speeds) if (q.t > r.stopTick + 1e-9 && q.v0 > 0.5) rows.push((q.v0 - q.v) / DT / -accelFor(-1, q.v0));
    }
    check(rows.length >= 100, `EXPOSURE: ${rows.length} braking ticks after a STOP in the boosted car (at least 100)`);
    check(Math.max(...rows) <= 1.02, `STOP is the unboosted full brake and no stronger: the worst tick is ${Math.max(...rows).toFixed(3)} of -accelFor(-1, v) (at most 1.02 [instrument]); the weakest is ${Math.min(...rows).toFixed(3)} (section 20 holds the lower bound 0.9) [M, this run]`);
  }
}

/* 22. THE GAME LOOK (slice 10): people, signs and the intersection as the game paints them, and the default left alone. */
console.log("\n22. THE GAME LOOK (WORK-game-slice10)");
await gameLookChecks(check);

/* 23. THE LIGHTS (slice 11). */
console.log(`\n23. TWO TRAFFIC-LIGHT ROUNDS (WORK-game-slice11): a left on a green frozen in the box, a right on a red frozen at the line  ${SIGNAL_POOLS_RUN}`);
{
  const [LEFT, RIGHT] = [SIGNAL_TYPES.find((t) => t.id === "signal-left"), SIGNAL_TYPES.find((t) => t.id === "signal-right")];
  const pooledOf = (type) => ["now", "wait"].flatMap((pool) => type.pools[pool].map((seed) => ({ type, pool, seed })));
  const sig = (x) => `${x.type.id}/${x.pool}#${x.seed}`;
  const frozen = new Map();
  for (const type of SIGNAL_TYPES) for (const x of pooledOf(type)) frozen.set(sig(x), toDecision(type, x.seed, type.cars));
  /* THE CHECK'S OWN READING OF THE LIGHT, stated here: the call crossing.js's drivers obey, asked of the player's own path in the world as it stands. */
  const lightNow = (rs, me = rs.me, w = rs.world) => { const L = w.course.at[me.k ?? 0].layout, p = L.paths[me.route]; return movementLight(L.signal, L.legs[p.from].base, p.intent, w.t, w.lights?.[me.k ?? 0]?.live ?? null); };
  const stateOf = (rs) => ({ L: rs.world.course.at[rs.me.k].layout, path: rs.world.course.at[rs.me.k].layout.paths[rs.me.route] });

  console.log("  23.0 THE POOLS");
  for (const t of SIGNAL_TYPES) {
    console.log(`        ${t.id}: ${t.cars} cars, now ${t.pools.now.length}, wait ${t.pools.wait.length}`);
    if (POOL_REPORTS[t.id]) { console.log(`        ${t.id}: a REPORTED short pool (rounds.js POOL_REPORTS, held by section 24.2): ${POOL_REPORTS[t.id]}`); continue; }
    check(t.pools.now.length >= SIGNAL_MIN && t.pools.wait.length >= SIGNAL_MIN, `${t.id}: at least ${SIGNAL_MIN} seeds in each pool (now ${t.pools.now.length}, wait ${t.pools.wait.length})`);
  }
  { const drawn = new Set(); for (let s = 1; s <= 400; s++) for (const x of drawSet(s)) drawn.add(x.type.id);
    const every = [...Array(400)].every((_, i) => drawSet(i + 1).some((x) => SIGNAL_TYPES.some((t) => t.id === x.type.id)));
    /* SLICE 12 REVIEW: "under" is a NON-EMPTY pool under the floor (rounds.js poolsDrawable); an empty pool is a type with one shape, drawn from the other. */
    const under = SIGNAL_TYPES.filter((t) => [t.pools.now, t.pools.wait].some((p) => p.length > 0 && p.length < SIGNAL_MIN) || (!t.pools.now.length && !t.pools.wait.length));
    check(SIGNAL_TYPES.some((t) => drawn.has(t.id)), `EXPOSURE: a signal round is drawn in the sets (types drawn over 400 sets: ${SIGNAL_TYPES.filter((t) => drawn.has(t.id)).map((t) => t.id).join(", ") || "none"})`);
    check(every, "every one of 400 sets holds a signal round (the set's fifth round, from its own stream)");
    check(under.length === 0 ? true : under.every((t) => !drawn.has(t.id)), `a signal type with a non-empty pool under ${SIGNAL_MIN} is never drawn${under.length ? ` (under, not drawn: ${under.map((t) => `${t.id} now ${t.pools.now.length} wait ${t.pools.wait.length}`).join(", ")})` : ""}`);
    /* The plain rounds are what they were: the first four of every set are drawn from the plain types by the old stream. */
    const plainOnly = (s) => drawSet(s, TYPES, [], []);
    /* REVISED IN SLICE 14 (the set is six: the plain four, the signal round, the merge round): the line compared `SET_SIZE - 1` rounds, which was the four plain ones when the set was five. It compares FOUR now, as it always meant to. */
    /* REVISED IN SLICE 23 (a yield-merge can take one plain slot, from its own stream): the line said the first four are EXACTLY the plain draw's. It says now that each is the plain draw's or the one yield-merge, and that the rest
       of the set is untouched. The plain draw here is the one with no yield type to draw (the fourth argument empty). Its case-arose lines: some sets took a yield-merge and some did not. */
    const sig = (x) => [x.type.id, x.pool, x.seed].join(), four = (set) => set.slice(0, 4).map(sig), withY = [...Array(200)].map((_, i) => drawSet(i + 1)), noY = [...Array(200)].map((_, i) => plainOnly(i + 1));
    const nY = withY.filter((set) => set.slice(0, 4).some((x) => x.type.id === "yield-merge")).length;
    check(nY >= 20 && nY <= 180, `EXPOSURE: ${nY} of 200 sets took a yield-merge in a plain slot, and ${200 - nY} did not`);
    check(withY.every((set, i) => four(set).every((x, j) => x === four(noY[i])[j] || x.startsWith("yield-merge,")) && set.slice(0, 4).filter((x) => x.type.id === "yield-merge").length <= 1), "the first four rounds of every one of 200 sets are the rounds the plain draw gives, but for at most one yield-merge (the fifth is the signal round, the sixth the hand-driven merge)"); }

  console.log("  23.1 THE MAP");
  {
    const m = signalCrossroads(), l = loadMap(m), roads = m.roads;
    check(l.ok === true && (l.warnings ?? []).every((w) => w.code === "snapped-join"), "the map loads ok with no warning but the loader's note that roads end at the intersection");
    check(["S", "N", "W", "E"].every((s) => roads.find((r) => r.id === s)?.control?.end === "signal") && roads.length === 4, "a signal on all four approaches (the map data: each road's end control is \"signal\")");
    check(roads.every((r) => !r.leftArrow && !r.bays && !r.crosswalk), "no protected-left arrow, no turn bay and no crosswalk on any road (the map data)");
    const w = roundWorld({ ...LEFT, seed: 1, cars: LEFT.cars }).world, L = w.course.at[0].layout;
    check(!!L.signal && Object.values(L.signal.arrows).every((a) => a === false) && L.signal.phases.length === 2, `the sim's plan for it: two phases, ${JSON.stringify(L.signal.phases)}, no arrow on any approach (signal.arrows ${JSON.stringify(L.signal.arrows)})`);
    check(roads.every((r) => r.kind === "collector" && r.lanes === 1), "four collector legs (50 km/h) with one lane each way (the map data)");
  }

  console.log("  23.2 signal-left: FROZEN IN THE BOX, ON A GREEN");
  {
    const pooled = pooledOf(LEFT), rows = pooled.map((x) => ({ x, rs: frozen.get(sig(x)) }));
    check(rows.length >= 1 && rows.every((r) => r.rs), `EXPOSURE: ${rows.filter((r) => r.rs).length} of ${rows.length} pooled signal-left seeds build a decision point`);
    const OPP = "N|end#0/S|end#0";   // the oncoming straight, from the north leg [the map's own: the player comes from the south]
    const bad = { past: [], short: [], rest: [], green: [], left: [] };
    const past = [], gapToTouch = [];
    for (const { x, rs } of rows) {
      if (!rs) continue;
      const { L, path } = stateOf(rs), hit = conflictOf(L, rs.me.route, OPP), nose = rs.me.s + lenOf(rs.me) / 2;
      if (!(nose > path.stopAt)) bad.past.push(sig(x)); else past.push(nose - path.stopAt);
      if (!(hit && rs.me.s < hit.a)) bad.short.push(sig(x)); else gapToTouch.push(hit.a - rs.me.s);
      if (!(rs.me.v < AT_REST)) bad.rest.push(sig(x));
      if (lightNow(rs) !== "green") bad.green.push(sig(x));
      if (path.intent !== "left" || !(L.paths[OPP]?.intent === "straight")) bad.left.push(sig(x));
    }
    check(L_precond(), "PRECONDITION: the oncoming path named here is a straight from the opposite leg");
    function L_precond() { const L = roundWorld({ ...LEFT, seed: 1, cars: LEFT.cars }).world.course.at[0].layout; return L.paths[OPP]?.intent === "straight" && L.paths[OPP].from === "N|end#0"; }
    check(past.length >= 1, `EXPOSURE: ${past.length} frozen rounds were read for where the car stands`);
    check(bad.past.length === 0, `at every pooled freeze the car's front bumper is past its stop line (${past.length ? `by ${Math.min(...past).toFixed(2)} to ${Math.max(...past).toFixed(2)} m` : "none"} [M, this run])${bad.past.length ? ` -- not ${bad.past.slice(0, 5).join(" ")}` : ""}`);
    check(bad.short.length === 0, `...and its centre is short of where its footprint first touches the oncoming path (${gapToTouch.length ? `${Math.min(...gapToTouch).toFixed(2)} to ${Math.max(...gapToTouch).toFixed(2)} m short` : "none"} [M, this run]; conflictOf, asked here)${bad.short.length ? ` -- not ${bad.short.slice(0, 5).join(" ")}` : ""}`);
    check(bad.rest.length === 0, `...at rest (speed under AT_REST ${AT_REST} m/s)${bad.rest.length ? ` -- not ${bad.rest.slice(0, 5).join(" ")}` : ""}`);
    check(bad.green.length === 0, `...and the player's own light is green (signal.js movementLight, asked here)${bad.green.length ? ` -- not ${bad.green.slice(0, 5).join(" ")}` : ""}`);
    check(bad.left.length === 0, `...on the left turn's path${bad.left.length ? ` -- not ${bad.left.slice(0, 5).join(" ")}` : ""}`);
    /* In the wait pool an oncoming car is relevant at the freeze. */
    const waits = rows.filter((r) => r.x.pool === "wait" && r.rs);
    const withOncoming = waits.filter((r) => relevantIds(r.rs.world, r.rs.me).some((id) => (r.rs.world.actors.find((a) => a.id === id)?.route ?? "").startsWith("N|")));
    check(waits.length >= 5, `EXPOSURE: at least 5 wait seeds for signal-left to read (${waits.length})`);
    check(waits.length > 0 && withOncoming.length === waits.length, `in the wait seeds an oncoming car is relevant at the freeze (${withOncoming.length} of ${waits.length})`);
    const oracleRows = pooled.map((x) => ({ x, r: driveDecision(x.type, x.seed, x.type.cars, oracle) })).filter((e) => e.r);
    const oFail = oracleRows.filter(({ r }) => !(r.rs.end?.why === "through" && r.verdict.made === "left" && r.verdict.stars === 3 && r.verdict.faults.length === 0));
    check(oracleRows.length >= 5, `EXPOSURE: the oracle drove ${oracleRows.length} pooled signal-left seeds`);
    check(oFail.length === 0, `the oracle passes every pooled seed with 3 stars and no fault${oFail.length ? ` -- not ${oFail.slice(0, 5).map(({ x, r }) => `${sig(x)} ${r.verdict.stars}* [${r.verdict.faults.map((f) => f.id)}]`).join(" ")}` : ""}`);
    /* 11b: IN THE ORACLE'S RUNS no oncoming car stops or is held for the player waiting in the box (sim/drive.js waitingLeft, crossing.js blockedBy). Read tick by tick
       while the player is waiting (the flag set): every oncoming straight or right car first seen short of its line, whether the sim says it must wait for the player
       (blockedBy), and whether a car that was MOVING came to rest short of its line with nobody ahead of it (a queue, or a standing start from the red, is nobody yielding). */
    {
      const OPPOSITE = (L, a) => L.paths[a.route]?.from.startsWith("N|") && L.paths[a.route].intent !== "left";
      let arrivals = 0, stops = 0, blockedTicks = 0, ticks = 0, runs = 0; const where = [];
      /* The pooled seeds, and every other seed of 1-80 that has a decision point (the oracle's runs, for a bigger sample of oncoming arrivals: the pools keep 30 of each). */
      const sample = [...pooled, ...[...Array(80)].map((_, i) => ({ type: LEFT, pool: "x", seed: i + 1 })).filter((x) => !pooled.some((p) => p.seed === x.seed))];
      for (const x of sample) {
        const seen = new Map();
        driveDecision(x.type, x.seed, x.type.cars, oracle, { onTick: (before, after) => {
          if (!after.me.waitingLeft) return;
          runs++;
          const L = after.world.course.at[0].layout;
          for (const a of atNode(after.world, after.world.actors, 0)) {
            if (a.player || a.shadow || !a.route || !OPPOSITE(L, a)) continue;
            const q = L.paths[a.route], r = seen.get(a.id) ?? { short: a.s < q.stopAt, moved: false, stopped: false };
            ticks++;
            if (conflictOf(L, after.me.route, a.route) && blockedBy(a, after.me, L, 1, after.world.t)) blockedTicks++;
            if (a.v > 1) r.moved = true;
            if (r.moved && a.v < AT_REST && a.s < q.stopAt - 1 && !after.world.actors.some((b) => b.id !== a.id && !b.player && !b.shadow && b.route && L.paths[b.route].from === q.from && b.s > a.s && b.s - a.s < 25)) r.stopped = true;
            seen.set(a.id, r);
          }
        } });
        for (const [id, r] of seen) if (r.short) { arrivals++; if (r.stopped) { stops++; where.push(`${sig(x)}:${id}`); } }
      }
      check(arrivals >= 30, `EXPOSURE: ${arrivals} oncoming straight or right cars, short of their line when first seen, were read while the oracle's player waited in the box, over the pooled seeds and the other decision points of seeds 1-80 (${ticks} car-ticks over ${runs} waiting ticks; at least 30) [M, this run]`);
      check(blockedTicks === 0, `no oncoming car is held by the waiting player: blockedBy(oncoming, player) is false on every one of the ${ticks} car-ticks (${blockedTicks} true)`);
      check(stops === 0, `...and no oncoming car stopped short of its line for it: ${stops} of the ${arrivals}${where.length ? ` -- ${where.slice(0, 5).join(" ")}` : ""} (before the change, 9 of 41 rolling oncoming cars at the freeze did [M, a probe on the 46887fa tree])`);
    }
  }

  console.log("  23.3 signal-left: THE LIGHT TURNS DURING THE HOLD");
  {
    /* The spec's line is over the WAIT seeds. Those are the seeds where the way is shut at the freeze; an empty pool is a case that did not arise. */
    const waitX = pooledOf(LEFT).filter((x) => x.pool === "wait");
    check(waitX.length >= 1, `EXPOSURE: at least one signal-left wait seed (${waitX.length}) in which the light could leave green during the hold`);
    /* The same property read where it can be read, over the NOW seeds (labelled as such, not the spec's line): hold until the light has left green for REACTION_FLOOR, then go. */
    const holdUntilRed = () => { const st = { leftAt: null }; return { st, policy: (rs) => { const l = lightNow(rs); if (l !== "green" && st.leftAt == null) st.leftAt = rs.world.t; return st.leftAt != null && rs.world.t - st.leftAt >= REACTION_FLOOR ? "go" : "hold"; } }; };
    const rows = pooledOf(LEFT).filter((x) => x.pool === "now").map((x) => { const h = holdUntilRed(); const r = driveDecision(x.type, x.seed, x.type.cars, () => h); return r && { x, r, h: h.st }; }).filter(Boolean);
    const turned = rows.filter((e) => e.h.leftAt != null && e.r.rs.phase === "gone");
    const bad = turned.filter((e) => e.r.rs.me.contacts > 0 || e.r.verdict.faults.some((f) => f.id === "forcedBrake") || e.r.rs.end?.why !== "through");
    console.log(`        (labelled: over the NOW seeds, which is not the spec's line) ${turned.length} of ${rows.length} seeds saw the light leave green within 60 s of waiting in the box; verdicts: ${turned.map((e) => `${e.x.seed}:${e.r.verdict.stars}*[${e.r.verdict.faults.map((f) => f.id)}]`).join(" ") || "none"} [M, this run]`);
    check(turned.length >= 3, `EXPOSURE: ${turned.length} now seeds saw the light leave green during the hold, and the run went and finished (at least 3)`);
    check(turned.length > 0 && bad.length === 0, `after the light has turned the oracle's GO completes the turn: no contact, no forced braking, through${bad.length ? ` -- not ${bad.slice(0, 5).map((e) => sig(e.x)).join(" ")}` : ""}`);
  }

  console.log("  23.3c signal-left: ONE READING OF \"THE WAY IS OPEN\" FOR THE CAR IN THE BOX, THROUGH THE LIGHT'S CHANGE (slice 11 review)");
  {
    const pooled = pooledOf(LEFT);
    /* Every pooled seed held past the light's change with roundTick(rs, { held: true }): each tick, round.js openFor against the check's own statement (round-drive.mjs openOf);
       and wherever impededBy names a car, openFor says the way is open. */
    let ticks = 0, differ = 0, impeded = 0, impededShut = 0, ambers = 0, amberOpen = 0; const delays = [], never = [], notRed = []; let reached = 0;
    for (const x of pooled) {
      let rs = frozen.get(sig(x)); if (!rs) continue; rs = press(rs);
      let redAt = null, opened = null;
      for (let i = 0; i < 30 * 20 && !rs.end; i++) {
        const prev = rs; rs = roundTick(rs, { held: true }); ticks++;
        const light = lightNow(rs), mine = openFor(rs.def, rs.me, rs.world);
        if (mine !== openOf(rs)) differ++;
        if (light === "amber") { ambers++; if (mine) amberOpen++; }
        if (impededBy(prev, rs)) { impeded++; if (!mine) impededShut++; }
        if (light === "red" && redAt == null) redAt = rs.world.t;
        if (redAt != null && opened == null && mine) { opened = rs.world.t - redAt; if (light !== "red") notRed.push(sig(x)); }
      }
      if (redAt != null) { reached++; if (opened == null) never.push(sig(x)); else delays.push(opened); }
    }
    delays.sort((a, b) => a - b);
    console.log(`        ${ticks} ticks over ${pooled.length} held seeds; ${reached} reached red; seconds from the red to the opening: median ${delays.length ? delays[delays.length >> 1].toFixed(2) : "-"}, worst ${delays.length ? delays[delays.length - 1].toFixed(2) : "-"}; amber ticks ${ambers}, open on ${amberOpen} of them [M, this run]`);
    check(ticks >= 3000 && ambers >= 100, `EXPOSURE: ${ticks} held ticks (at least 3000), ${ambers} of them under an amber (at least 100)`);
    check(differ === 0, `on every one of the ${ticks} ticks round.js openFor equals the check's own statement of the way (round-drive.mjs openOf: the sim's gap at the line on a green, nobody holding the car in the box after it, and on an amber nobody still to enter that will come through) (${differ} differ)`);
    check(impeded >= 1 && impededShut === 0, `impededBy names a held cross driver on ${impeded} ticks, and on every one openFor says the way is open (${impededShut} shut): one reading`);
    check(reached >= 30, `EXPOSURE: ${reached} of ${pooled.length} held seeds reached red (at least 30)`);
    check(never.length === 0, `after the red the way opens in every seed that reaches it (${delays.length} of ${reached})${never.length ? ` -- never in ${never.slice(0, 5).join(" ")}` : ""}`);
    check(delays.length > 0 && notRed.length === 0, `...and it opens within the red: the light is still red on the tick it opens (${notRed.length} not)`);
    { const src = readFileSync(new URL("../src/game/round.js", import.meta.url), "utf8"), bsrc = readFileSync(new URL("../src/game/box.js", import.meta.url), "utf8"), ssrc = readFileSync(new URL("../src/game/stage.js", import.meta.url), "utf8");
      check(/wayOpenInBox\(me, world\)/.test(src) && /def\.waitIn === "box" \? wayOpenInBox\(me, world\)/.test(src) && /holdsBox\(me, world, a, playerLight/.test(ssrc) && (bsrc.match(/function wayOpenInBox/g) ?? []).length === 1 && !/atNode\(world, world\.actors, me\.k\)\.some/.test(src), "openFor and impededBy call box.js wayOpenInBox, stage.js calls holdsBox, and round.js restates no second reading of it (source text)"); }
    /* THE ORACLE, past the green: it takes the first opening once the light has left green (the openings before it were not taken) and finishes. */
    const rows = [];
    for (const x of pooled) {
      let rs = frozen.get(sig(x)); if (!rs) continue; rs = press(rs); let go = null;
      for (let i = 0; i < 40 * 20 && !rs.end; i++) {
        if (rs.phase !== "gone" && lightNow(rs) !== "green" && openFor(rs.def, rs.me, rs.world)) { go = lightNow(rs); rs = setTarget(rs, LIMIT); }
        rs = roundTick(rs, { held: true });
      }
      if (go) rows.push({ x, go, rs, v: verdictOf(rs) });
    }
    const ids2 = (r) => r.v.faults.map((f) => f.id);
    const bad = rows.filter((r) => r.rs.end?.why !== "through" || r.rs.me.contacts > 0 || ids2(r).some((f) => ["forcedBrake", "failedToYield", "ranRed", "collision", "impededFromBox", "blockingBox"].includes(f)));
    const wait = {}; for (const r of rows) for (const f of ids2(r)) wait[f] = (wait[f] ?? 0) + 1;
    console.log(`        the oracle past the green: ${rows.length} runs, went on ${JSON.stringify(rows.reduce((m, r) => ({ ...m, [r.go]: (m[r.go] ?? 0) + 1 }), {}))}; stars ${[0, 1, 2, 3].map((n) => rows.filter((r) => r.v.stars === n).length).join("/")}; faults ${JSON.stringify(wait)} [M, this run]`);
    check(rows.length >= 30, `EXPOSURE: ${rows.length} runs in which the light left green and the oracle took the first opening after it (at least 30)`);
    check(rows.length > 0 && bad.length === 0, `in every one the oracle finishes the turn through: no contact, no forced braking, no failure to yield, no red run, no impeding the cross traffic, no blockingBox${bad.length ? ` -- not ${bad.slice(0, 5).map((r) => sig(r.x)).join(" ")}` : ""}`);
    check(rows.every((r) => ids2(r).every((f) => ["undueDelay", "honkedAt"].includes(f))), `...and its only marks are the waiting's own (undueDelay, honkedAt: it let the green go by) -- "3 stars and no fault" is not attainable for a player who did not take the green's opening`);
  }

  console.log("  23.3b signal-left: IMPEDED FROM THE BOX (Jay, 26 November: sitting in the box after the light has ended and holding up the cross traffic is a violation)");
  {
    const nowX = pooledOf(LEFT).filter((x) => x.pool === "now");
    /* The check's own reading, stated here. A CROSS DRIVER WITH A GREEN: another base, its own light green, short of its line, not yet going. HELD BY THE PLAYER: such a car
       that the sim says must wait for the player's car (crossing.js blockedBy, asked here) and is at rest or slowing faster than 0.3 m/s^2 [instrument] over the tick. */
    const crossGreen = (w, me) => { const L = w.course.at[me.k].layout, mine = L.legs[L.paths[me.route].from].base; return w.actors.filter((a) => !a.player && !a.shadow && a.route != null && !a.going && L.paths[a.route] && L.legs[L.paths[a.route].from].base !== mine && a.s < L.paths[a.route].stopAt && movementLight(L.signal, L.legs[L.paths[a.route].from].base, L.paths[a.route].intent, w.t, w.lights?.[0]?.live ?? null) === "green"); };
    const mustWait = (w, me, a) => blockedBy(a, me, w.course.at[me.k].layout, 1, w.t, w.lights?.[0]?.live ?? null);
    const heldByMe = (prev, rs) => crossGreen(rs.world, rs.me).filter((a) => mustWait(rs.world, rs.me, a) && (a.v < AT_REST || ((prev.world.actors.find((x) => x.id === a.id)?.v ?? a.v) - a.v) / DT > 0.3));
    const wayOpen = (rs) => !atNode(rs.world, rs.world.actors, rs.me.k).some((a) => a.id !== rs.me.id && blockedBy({ ...rs.me, caution: 1 }, a, rs.world.course.at[rs.me.k].layout, 1, rs.world.t, rs.world.lights?.[0]?.live ?? null));
    /* A policy that holds in the box past the light's end until a cross driver with a green is standing held by the player, then goes. */
    const holdUntilHeld = () => ({ policy: (rs) => (lightNow(rs) === "red" && crossGreen(rs.world, rs.me).some((a) => a.v < AT_REST && mustWait(rs.world, rs.me, a)) ? "go" : "hold") });
    const rows = nowX.map((x) => ({ x, r: driveDecision(x.type, x.seed, x.type.cars, holdUntilHeld) })).filter((e) => e.r && e.r.rs.phase === "gone" && e.r.rs.decision.goAt != null);
    const commit = rows.filter((e) => e.r.verdict.faults.some((f) => f.id === "impededFromBox"));
    console.log(`        ${rows.length} of ${nowX.length} now seeds had a cross driver with a green held at rest by the player's car while it sat in the box past the light's end; the fault was committed in ${commit.length}: ${commit.map((e) => e.x.seed).join(" ")} [M, this run]`);
    check(rows.length >= 3, `EXPOSURE: ${rows.length} runs held past the light's end until a cross driver with a green was held by the player (at least 3)`);
    check(rows.length > 0 && commit.length === rows.length, `a policy that holds in the box past the light's end until a cross driver is held DOES commit impededFromBox (${commit.length} of ${rows.length})${commit.length < rows.length ? ` -- not ${rows.filter((e) => !commit.includes(e)).slice(0, 5).map((e) => sig(e.x)).join(" ")}` : ""}`);
    const or = pooledOf(LEFT).map((x) => ({ x, r: driveDecision(x.type, x.seed, x.type.cars, oracle) })).filter((e) => e.r);
    check(or.length >= 5 && or.every((e) => !e.r.verdict.faults.some((f) => f.id === "impededFromBox")), `the oracle (going as soon as the way opens) never commits it (${or.filter((e) => e.r.verdict.faults.some((f) => f.id === "impededFromBox")).length} of ${or.length})`);
    /* The sabotage's line: ticks where the light is red and the way is open but NOBODY is held by the player -- the detector says nothing. Among them, the dawdler:
       a cross driver with a green at rest who the player is NOT holding (the sim has them waiting to notice the green, or behind somebody). */
    let calm = 0, redOpen = 0, dawdle = 0; const wrong = [], wrongDawdle = [];
    for (const x of nowX) {
      let rs = frozen.get(sig(x)); if (!rs) continue; rs = press(rs);
      for (let i = 0; i < 25 * 20 && !rs.end; i++) {
        const prev = rs; rs = roundTick(rs);
        if (lightNow(rs) !== "red" || !wayOpen(rs) || heldByMe(prev, rs).length) continue;
        redOpen++; calm++;
        const hit = impededBy(prev, rs);
        if (hit) wrong.push(sig(x));
        if (crossGreen(rs.world, rs.me).some((a) => a.v < AT_REST && !mustWait(rs.world, rs.me, a))) { dawdle++; if (hit) wrongDawdle.push(sig(x)); }
      }
    }
    check(calm >= 20, `EXPOSURE: ${calm} ticks in the box with a red light, the way open and NOBODY held by the player (at least 20)`);
    check(wrong.length === 0, `on those ticks the fault is never reported: a car held by nobody is not a held car${wrong.length ? ` -- reported on ${[...new Set(wrong)].slice(0, 5).join(" ")}` : ""}`);
    check(dawdle >= 1, `EXPOSURE: ${dawdle} of those ticks had a cross driver with a green AT REST who the player was not holding (the dawdler)`);
    check(dawdle > 0 && wrongDawdle.length === 0, `...and on those the fault is not reported either${wrongDawdle.length ? ` -- reported on ${[...new Set(wrongDawdle)].slice(0, 5).join(" ")}` : ""}`);
    { const w = readFileSync(new URL("../src/game/words.js", import.meta.url), "utf8"); check(/impededFromBox: "Failure to take your right of way: you held up the cross traffic"/.test(w), "the fault's words are the ruling's (source text)"); }
  }

  console.log("  23.4 signal-right: STOPPED AT THE LINE, ON A RED");
  {
    const pooled = pooledOf(RIGHT), rows = pooled.map((x) => ({ x, rs: frozen.get(sig(x)) }));
    check(rows.length >= 1 && rows.every((r) => r.rs), `EXPOSURE: ${rows.filter((r) => r.rs).length} of ${rows.length} pooled signal-right seeds build a decision point`);
    const bad = { stop: [], line: [], rest: [], red: [], right: [] }, off = [];
    for (const { x, rs } of rows) {
      if (!rs) continue;
      const { path } = stateOf(rs), nose = rs.me.s + lenOf(rs.me) / 2;
      if (rs.me.stoppedAt == null) bad.stop.push(sig(x));
      if (!(Math.abs(path.stopAt - nose) <= AT_LINE)) bad.line.push(sig(x)); else off.push(path.stopAt - nose);
      if (!(rs.me.v < AT_REST)) bad.rest.push(sig(x));
      if (lightNow(rs) !== "red") bad.red.push(sig(x));
      if (path.intent !== "right") bad.right.push(sig(x));
    }
    check(off.length >= 5, `EXPOSURE: ${off.length} frozen signal-right rounds were read`);
    check(bad.stop.length === 0, `at every pooled freeze the stop is counted (stoppedAt set)${bad.stop.length ? ` -- not ${bad.stop.slice(0, 5).join(" ")}` : ""}`);
    check(bad.line.length === 0, `...the car is at the line (front bumper ${off.length ? `${Math.min(...off).toFixed(2)} to ${Math.max(...off).toFixed(2)} m` : "-"} short of it, within AT_LINE ${AT_LINE} m [M, this run])${bad.line.length ? ` -- not ${bad.line.slice(0, 5).join(" ")}` : ""}`);
    check(bad.rest.length === 0 && bad.right.length === 0, `...at rest, and on the right turn's path${bad.rest.length + bad.right.length ? ` -- not ${[...bad.rest, ...bad.right].slice(0, 5).join(" ")}` : ""}`);
    check(bad.red.length === 0, `...and the player's own light is red (signal.js movementLight, asked here)${bad.red.length ? ` -- not ${bad.red.slice(0, 5).join(" ")}` : ""}`);
    const oracleRows = pooled.map((x) => ({ x, r: driveDecision(x.type, x.seed, x.type.cars, oracle) })).filter((e) => e.r);
    const oFail = oracleRows.filter(({ r }) => !(r.rs.end?.why === "through" && r.verdict.made === "right" && r.verdict.stars === 3 && r.verdict.faults.length === 0));
    check(oracleRows.length >= 5, `EXPOSURE: the oracle drove ${oracleRows.length} pooled signal-right seeds`);
    check(oFail.length === 0, `the oracle passes every pooled seed with 3 stars and no fault${oFail.length ? ` -- not ${oFail.slice(0, 5).map(({ x, r }) => `${sig(x)} ${r.verdict.stars}* [${r.verdict.faults.map((f) => f.id)}]`).join(" ")}` : ""}`);
    /* A wait seed in which the light turns green during the hold. */
    const turned = pooled.filter((x) => x.pool === "wait").filter((x) => {
      let rs = frozen.get(sig(x)); if (!rs) return false;
      rs = press(rs);
      for (let i = 0; i < 12 * 20 && !rs.end; i++) { rs = roundTick(rs); if (lightNow(rs) === "green") return true; }
      return false;
    });
    if (turned.length >= 1) check(true, `EXPOSURE: ${turned.length} signal-right wait seeds see the light turn green while the player holds (${turned.slice(0, 6).map((x) => x.seed).join(" ")}...) [M, this run]`);
    else console.log("        CANNOT TELL: no signal-right wait seed sees the light turn green during a 12 s hold");
    /* ...and in one of them the oracle goes on the green and finishes clean (the oracle pass above holds for every seed; this is the green one's own line). */
    const greenOnes = turned.filter((x) => { const e = oracleRows.find((o) => sig(o.x) === sig(x)); return e && e.r.rs.decision.goAt != null; });
    if (greenOnes.length) check(greenOnes.every((x) => { const r = oracleRows.find((e) => sig(e.x) === sig(x)).r; return r.rs.end?.why === "through" && r.verdict.faults.length === 0; }), `in the seeds where the light turns green the oracle goes and finishes with no fault (${greenOnes.length} seeds)`);
  }

  console.log("  23.5 THE HUD LIGHT IS movementLight FOR THE PLAYER'S MOVEMENT");
  {
    const seen = new Set(); let ticks = 0, off = 0; const mism = [];
    for (const [type, pool] of [[LEFT, "now"], [RIGHT, "wait"], [RIGHT, "now"], [LEFT, "wait"]]) {
      const seed = type.pools[pool][0];
      if (seed == null) continue;
      let rs = frozen.get(`${type.id}/${pool}#${seed}`);
      if (!rs) continue;
      rs = press(rs);
      for (let i = 0; i < 40 * 20 && !rs.end; i++) {
        rs = roundTick(rs); ticks++;
        const hud = playerLight(rs), want = lightNow(rs);
        seen.add(`${type.id}:${want}`);
        if (hud !== want) mism.push(`${type.id}#${seed} t${rs.world.t.toFixed(2)} ${hud}/${want}`);
        if (want == null) off++;
      }
    }
    check(ticks >= 400 && off === 0, `EXPOSURE: ${ticks} ticks of sampled rounds, every one under a signal (none without)`);
    const colours = new Set([...seen].map((s) => s.split(":")[1]));
    check(colours.size >= 2, `EXPOSURE: the light was seen as ${[...colours].join(" and ")} (at least two colours), so a wrong approach's light could differ`);
    check(mism.length === 0, `on every one of the ${ticks} ticks the HUD's light (round.js playerLight) equals signal.js movementLight for the player's own path${mism.length ? ` -- not ${mism.slice(0, 5).join(" ")}` : ""}`);
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), rsrc = readFileSync(new URL("../src/game/round.js", import.meta.url), "utf8");
    check(/if \(def\.light\) drawLight\(ctx, playerBall\(rs, drawMe, world\), playerArrow\(rs, drawMe, world\)\);/.test(src), "Game.jsx draws the light only on a type that has one (`def.light`), from box.js (the ball and the arrow), on the drawn world and its player (source text; slice 12 widened the call from playerLight alone, which is still the light the round reads)");
    check(!/\blightAt\b|\barrowAt\b|\bmovementLight\b/.test(src), "Game.jsx reads the light from no call of its own: no lightAt, arrowAt or movementLight in the screen (source text)");
    { const bsrc = readFileSync(new URL("../src/game/box.js", import.meta.url), "utf8"); check(/movementLight\(L\.signal, L\.legs\[p\.from\]\?\.base, p\.intent, world\.t,/.test(bsrc) && (bsrc.match(/movementLight\(/g) ?? []).length === 1 && (rsrc.match(/movementLight\(/g) ?? []).length === 1 && /export \{ playerLight \}/.test(rsrc), "ONE reading of the PLAYER's light: box.js playerLight calls movementLight on the player's own leg and intent (round.js re-exports it), and round.js has one other call, impededBy's, for a CROSS driver's own green (source text; the reading moved to box.js in the slice 11 review)"); }
  }

  console.log("  23.7 NO CLIPPING IN THE ARRIVAL, ON THE SIGNAL TYPES TOO (the section 17 property, restated here: the player's drawn footprint overlaps no other drawn road user's at any of 61 instants of the intro)");
  {
    const rows = SIGNAL_TYPES.flatMap((t) => pooledOf(t)).map((x) => ({ x, rs: frozen.get(sig(x)) })).filter((e) => e.rs);
    const rectOf = (p) => { const h = (p.heading * Math.PI) / 180; return { cx: p.x, cy: p.y, ux: Math.cos(h), uy: Math.sin(h), hl: p.length / 2, hw: p.width / 2 }; };
    const depthOf = (A, B) => {
      const a = rectOf(A), b = rectOf(B); let least = Infinity;
      for (const r of [a, b]) for (const [ax, ay] of [[r.ux, r.uy], [-r.uy, r.ux]]) {
        const ext = (q) => q.hl * Math.abs(q.ux * ax + q.uy * ay) + q.hw * Math.abs(-q.uy * ax + q.ux * ay);
        const pen = ext(a) + ext(b) - Math.abs((b.cx - a.cx) * ax + (b.cy - a.cy) * ay);
        if (pen <= 0) return 0; least = Math.min(least, pen);
      }
      return least;
    };
    const gapBetween = (A, B) => {
      if (depthOf(A, B) > 0) return 0;
      let m = Infinity;
      for (const [P, Q] of [[A, B], [B, A]]) { const q = rectOf(Q), p = rectOf(P);
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { if (i % 8 && j % 8) continue;
          const lx = (i / 8 - 0.5) * 2 * p.hl, ly = (j / 8 - 0.5) * 2 * p.hw, wx = p.cx + p.ux * lx - p.uy * ly, wy = p.cy + p.uy * lx + p.ux * ly;
          const dx = wx - q.cx, dy = wy - q.cy, along = dx * q.ux + dy * q.uy, across = -dx * q.uy + dy * q.ux;
          m = Math.min(m, Math.hypot(Math.max(Math.abs(along) - q.hl, 0), Math.max(Math.abs(across) - q.hw, 0))); } }
      return m;
    };
    const drawnAt = (rs, t) => {
      const r = replayAt(rs.decision.replay, t), w = r.world, wc = carriedWorld(w, r.carry), others = [];
      for (const a of w.actors) if (!a.shadow && !a.player) { const q = carriedPose(wc, a, r.carry); others.push({ x: q.x, y: q.y, heading: q.rot, length: q.length, width: q.width }); }
      const me = w.actors.find((a) => a.player && !a.shadow), it = introAt(rs.decision.screech.trail, t), mp = it.pose ?? driverPose(carriedPlayer(me, r.carry), w.course);
      return { me: { x: mp.x, y: mp.y, heading: mp.heading, length: lenOf(me), width: CAR.width }, others };
    };
    let worst = 0, nearest = Infinity; const bad = [], kinds = { full: 0, shortened: 0, own: 0 };
    for (const { x, rs } of rows) {
      kinds[rs.decision.screech.kind]++;
      let w = 0;
      for (let i = 0; i <= 60; i++) { const d = drawnAt(rs, (INTRO_END * i) / 60); for (const o of d.others) { w = Math.max(w, depthOf(d.me, o)); nearest = Math.min(nearest, gapBetween(d.me, o)); } }
      worst = Math.max(worst, w); if (w > 0.01) bad.push(`${sig(x)}(${w.toFixed(2)} m)`);
    }
    console.log(`        the screech chosen: ${kinds.full} whole, ${kinds.shortened} shortened, ${kinds.own} drawn at the player's own pose; the nearest any other footprint came to the player's: ${nearest.toFixed(2)} m [M, this run]`);
    check(rows.length >= 40 && rows.every((e) => e.rs.decision.replay.length > 1), `EXPOSURE: ${rows.length} frozen signal rounds, each with a replay, read at 61 instants (at least 40)`);
    check(nearest <= 2, `EXPOSURE: another road user came within 2 m of the player's drawn footprint (nearest ${nearest.toFixed(2)} m), so the line below had a case to pass`);
    check(bad.length === 0, `the player's drawn footprint overlaps no other drawn road user's at any instant of the intro, in every pooled signal seed (worst ${worst.toFixed(3)} m)${bad.length ? ` -- not ${bad.slice(0, 5).join(" ")}` : ""}`);
  }
  console.log("  23.6 EAGER AND CREEP ON THE NEW TYPES");
  for (const [name, make] of [["eager", eager], ["creep", creep]]) for (const type of SIGNAL_TYPES) {
    const rows = pooledOf(type).map((x) => ({ x, r: driveDecision(x.type, x.seed, x.type.cars, make) })).filter((e) => e.r);
    const contact = rows.filter((e) => e.r.rs.me.contacts > 0 || e.r.rs.end?.why === "contact");
    const stars = [0, 1, 2, 3].map((n) => rows.filter((e) => e.r.verdict.stars === n).length), faults = {};
    for (const e of rows) for (const f of e.r.verdict.faults) faults[f.id] = (faults[f.id] ?? 0) + 1;
    console.log(`        ${name} ${type.id}: ${rows.length} seeds, stars 0/1/2/3 = ${stars.join("/")}, faults ${JSON.stringify(faults)}, contact ${contact.length}${contact.length ? ` (${contact.map((e) => sig(e.x)).join(" ")})` : ""}, ended ${JSON.stringify(rows.reduce((m, e) => ({ ...m, [e.r.rs.end?.why]: (m[e.r.rs.end?.why] ?? 0) + 1 }), {}))} [M, this run]`);
    console.log(`          verdicts: ${rows.map((e) => `${e.x.pool[0]}${e.x.seed}:${e.r.verdict.stars}*${e.r.verdict.faults.length ? `[${e.r.verdict.faults.map((f) => f.id)}]` : ""}`).join(" ")}`);
    check(rows.length >= 5, `EXPOSURE: ${name} drove ${rows.length} ${type.id} seeds (at least 5)`);
    check(rows.every((e) => e.r.rs.end != null), `every ${name} ${type.id} run ended (none left running)`);
  }
}

/* 24. THE ARTERIAL INTERSECTION (slice 12). */
console.log(`\n24. A COMPLEX INTERSECTION (WORK-game-slice12): two arterials, a left bay on every approach, a protected arrow on the player's  ${ARTERIAL_POOLS_RUN}`);
{
  const byId = (id) => SIGNAL_TYPES.find((t) => t.id === id);
  const [AL, AA, AR] = ["arterial-left", "arterial-arrow", "arterial-right"].map(byId);
  const pooledOf = (type) => ["now", "wait"].flatMap((pool) => type.pools[pool].map((seed) => ({ type, pool, seed })));
  const sig = (x) => `${x.type.id}/${x.pool}#${x.seed}`;
  const frozen = new Map();
  for (const type of [AL, AA, AR]) for (const x of pooledOf(type)) frozen.set(sig(x), toDecision(type, x.seed, type.cars));
  /* THE CHECK'S OWN READINGS: the call the drivers obey, and the ball alone, both asked of the player's own path in the world as it stands. */
  const at = (rs, me = rs.me, w = rs.world) => { const L = w.course.at[me.k ?? 0].layout, p = L.paths[me.route]; return { L, p, base: L.legs[p.from].base, live: w.lights?.[me.k ?? 0]?.live ?? null, t: w.t }; };
  const moveLight = (rs, me, w) => { const s = at(rs, me, w); return movementLight(s.L.signal, s.base, s.p.intent, s.t, s.live); };
  const ballOnly = (rs, me, w) => { const s = at(rs, me, w); return lightAt(s.L.signal, s.base, s.t, s.live); };
  const lit = (rs, me, w) => { const m = moveLight(rs, me, w), b = ballOnly(rs, me, w); return m !== b ? m : null; };   // an arrow is lit exactly when the movement's light is not the ball's

  console.log("  24.1 THE MAP");
  {
    const m = arterialSignal(), l = loadMap(m), roads = m.roads;
    check(l.ok === true && (l.warnings ?? []).every((w) => w.code === "snapped-join"), "the map loads ok with no warning but the loader's note that roads end at the intersection");
    check(roads.length === 4 && roads.every((r) => r.kind === "arterial" && r.lanes === 2 && r.control?.end === "signal"), "four arterial legs, two lanes each way, a signal on every approach (the map data)");
    check(roads.every((r) => r.bays?.end?.left === 1), "a left-turn bay on every approach (the map data: bays.end.left is 1 on all four roads)");
    check(roads.filter((r) => r.leftArrow?.end).map((r) => r.id).join() === "S", `a protected-left arrow on the player's approach, the south, and on no other (map data: ${roads.filter((r) => r.leftArrow).map((r) => r.id).join() || "none"})`);
    const w = roundWorld({ ...AL, seed: 4, cars: AL.cars }).world, L = w.course.at[0].layout;
    const bayLegs = Object.values(L.legs).filter((l2) => l2.bay);
    check(bayLegs.length === 4 && ["S", "N", "W", "E"].every((r) => bayLegs.some((l2) => l2.road === r)), `the sim's graph has a bay leg on all four approaches (${bayLegs.map((l2) => l2.id).join(" ")})`);
    check(!!L.signal && Object.entries(L.signal.arrows).filter(([, a]) => a).map(([b]) => b).length === 1 && L.signal.arrows[L.legs[bayLegs.find((l2) => l2.road === "S").id].base] === true, `signal.js plans an arrow for exactly one approach, the south's (arrows ${JSON.stringify(L.signal.arrows)}), ${L.signal.phases.length} phases`);
    const legOf = (rs) => { const s = at(rs); return s.L.legs[s.p.from]; };
    const leftFrozen = [...pooledOf(AL), ...pooledOf(AA)].map((x) => frozen.get(sig(x))).filter(Boolean), rightFrozen = pooledOf(AR).map((x) => frozen.get(sig(x))).filter(Boolean);
    check(leftFrozen.length >= 10 && rightFrozen.length >= 10, `EXPOSURE: ${leftFrozen.length} left and ${rightFrozen.length} right frozen rounds read for the lane they stand in (at least 10 each)`);
    check(leftFrozen.every((rs) => !!legOf(rs).bay && at(rs).p.intent === "left"), "every left round starts and freezes in the bay lane, on the left turn's path");
    check(rightFrozen.every((rs) => !legOf(rs).bay && legOf(rs).curb === true && at(rs).p.intent === "right"), "every right round freezes in the curb lane, on the right turn's path");
  }

  console.log("  24.2 THE POOLS");
  {
    for (const t of [AL, AA, AR]) console.log(`        ${t.id}: ${t.cars} cars, now ${t.pools.now.length}, wait ${t.pools.wait.length}`);
    check(AL.pools.now.length >= SIGNAL_MIN && AL.pools.wait.length >= SIGNAL_MIN, `arterial-left: at least ${SIGNAL_MIN} seeds in each pool (now ${AL.pools.now.length}, wait ${AL.pools.wait.length})`);
    check(AR.pools.now.length >= SIGNAL_MIN && AR.pools.wait.length >= SIGNAL_MIN, `arterial-right: at least ${SIGNAL_MIN} seeds in each pool (now ${AR.pools.now.length}, wait ${AR.pools.wait.length})`);
    check(AA.pools.wait.length >= SIGNAL_MIN, `arterial-arrow: at least ${SIGNAL_MIN} seeds in the wait pool (${AA.pools.wait.length})`);
    /* THE REPORTED SHORT POOL: no seed of 600 searched (200 seeds at each of 4, 8 and 12 cars) had the arrow lit at the freeze, so the type has no `now` pool [M, the search]. The floor stays
       where it was for every pool that exists; the type is drawn from its wait pool (slice 12 review, rounds.js poolsDrawable), and POOL_REPORTS says why in the data. */
    check(AA.pools.now.length === 0 && !!POOL_REPORTS["arterial-arrow"] && Object.keys(POOL_REPORTS).join() === "arterial-arrow", `REPORTED: arterial-arrow has no now pool (${AA.pools.now.length}) and rounds.js POOL_REPORTS names exactly it`);
    const drawn = new Set(); for (let s = 1; s <= 400; s++) for (const x of drawSet(s)) drawn.add(x.type.id);
    check(drawn.has("arterial-left") && drawn.has("arterial-right"), `EXPOSURE: the arterial types with both pools are drawn in 400 sets (${[...drawn].filter((id) => id.startsWith("arterial")).join(", ")})`);
    /* SLICE 12 REVIEW: a wait-only type is drawn, from its wait pool (rounds.js poolsDrawable). */
    const arrowRounds = []; for (let s = 1; s <= 400; s++) for (const x of drawSet(s)) if (x.type.id === "arterial-arrow") arrowRounds.push(x);
    check(arrowRounds.length > 0 && arrowRounds.every((x) => x.pool === "wait" && AA.pools.wait.includes(x.seed)), `arterial-arrow, wait-only, is drawn from its wait pool (${arrowRounds.length} rounds in 400 sets, all wait)`);
  }

  console.log("  24.3 THE FREEZES");
  {
    const rowsOf = (type) => pooledOf(type).map((x) => ({ x, rs: frozen.get(sig(x)) })).filter((e) => e.rs);
    const nose = (rs) => rs.me.s + lenOf(rs.me) / 2;
    /* arterial-left: in the box, at rest, on a PLAIN green. The first touch with ANY oncoming straight or right (from the north leg, any lane) is the check's own statement of "short of the conflict". */
    {
      const rows = rowsOf(AL), bad = { past: [], short: [], rest: [], plain: [] }, gaps = [];
      for (const { x, rs } of rows) {
        const s = at(rs), oncoming = Object.keys(s.L.paths).filter((k) => s.L.paths[k].from.startsWith("N|") && s.L.paths[k].intent !== "left");
        const hits = oncoming.map((k) => conflictOf(s.L, rs.me.route, k)).filter(Boolean), first = Math.min(...hits.map((h) => h.a));
        if (!(nose(rs) > s.p.stopAt)) bad.past.push(sig(x));
        if (!(hits.length > 0 && rs.me.s < first)) bad.short.push(sig(x)); else gaps.push(first - rs.me.s);
        if (!(rs.me.v < AT_REST)) bad.rest.push(sig(x));
        if (!(moveLight(rs) === "green" && lit(rs) === null)) bad.plain.push(sig(x));
      }
      check(rows.length >= 20, `EXPOSURE: ${rows.length} pooled arterial-left freezes read (at least 20)`);
      check(bad.past.length === 0, `arterial-left: at every freeze the front bumper is past the stop line, in the box${bad.past.length ? ` -- not ${bad.past.slice(0, 5).join(" ")}` : ""}`);
      check(bad.short.length === 0, `...its centre short of where it first touches any oncoming straight or right (${gaps.length ? `${Math.min(...gaps).toFixed(2)} to ${Math.max(...gaps).toFixed(2)} m short` : "none"} [M, this run])${bad.short.length ? ` -- not ${bad.short.slice(0, 5).join(" ")}` : ""}`);
      check(bad.rest.length === 0, `...at rest${bad.rest.length ? ` -- not ${bad.rest.slice(0, 5).join(" ")}` : ""}`);
      check(bad.plain.length === 0, `...on a plain green: movementLight green and no arrow lit (the movement's light is the ball's)${bad.plain.length ? ` -- not ${bad.plain.slice(0, 5).join(" ")}` : ""}`);
      /* THE TWO ONCOMING LANES: a car in the NEAR lane (N|end#0, beside the centre line) in front of one in the FAR lane (N|end#1), recorded in the wait seeds [M]. */
      const waits = rows.filter((e) => e.x.pool === "wait");
      const lanesAt = (rs) => { const ids2 = relevantIds(rs.world, rs.me).map((id) => rs.world.actors.find((a) => a.id === id)).filter((a) => a?.route?.startsWith("N|") && a.route.split("/")[0] !== "N|end#L0"); return { near: ids2.filter((a) => a.route.startsWith("N|end#0")).length, far: ids2.filter((a) => a.route.startsWith("N|end#1")).length }; };
      const counts = waits.map((e) => lanesAt(e.rs));
      console.log(`        wait seeds with an oncoming car relevant at the freeze: ${counts.filter((c) => c.near + c.far > 0).length} of ${waits.length}; in the near lane ${counts.filter((c) => c.near > 0).length}, in the far lane ${counts.filter((c) => c.far > 0).length}, in both (a near-lane car beside a far-lane one) ${counts.filter((c) => c.near > 0 && c.far > 0).length} [M, this run, relevantIds]`);
      check(waits.length >= 5 && counts.every((c) => c.near + c.far > 0), `EXPOSURE and the line: in every one of the ${waits.length} arterial-left wait seeds an oncoming car is relevant at the freeze`);
    }
    /* arterial-arrow and arterial-right: at the line, the stop counted, at rest, the light red (or the arrow lit, for the arrow type). */
    for (const [type, arrowOk] of [[AA, true], [AR, false]]) {
      const rows = rowsOf(type), bad = { line: [], stop: [], rest: [], light: [] }; let red = 0, arrow = 0;
      for (const { x, rs } of rows) {
        const s = at(rs);
        if (!(Math.abs(s.p.stopAt - nose(rs)) <= AT_LINE)) bad.line.push(sig(x));
        if (!(rs.me.stoppedAt != null)) bad.stop.push(sig(x));
        if (!(rs.me.v < AT_REST)) bad.rest.push(sig(x));
        const l = moveLight(rs), a = lit(rs);
        if (l === "red" && a === null) red++; else if (arrowOk && a) arrow++; else bad.light.push(sig(x));
      }
      check(rows.length >= 10, `EXPOSURE: ${rows.length} pooled ${type.id} freezes read (at least 10)`);
      check(bad.line.length === 0 && bad.stop.length === 0 && bad.rest.length === 0, `${type.id}: at every freeze the car is at the line (within AT_LINE ${AT_LINE} m), at rest, with its stop counted${bad.line.length + bad.stop.length + bad.rest.length ? ` -- not ${[...bad.line, ...bad.stop, ...bad.rest].slice(0, 5).join(" ")}` : ""}`);
      check(bad.light.length === 0 && red + arrow === rows.length, `...and the light is ${arrowOk ? "red or the arrow" : "red"}: ${red} on the red ball, ${arrow} on a lit arrow [M, this run]${bad.light.length ? ` -- not ${bad.light.slice(0, 5).join(" ")}` : ""}`);
    }
  }

  console.log("  24.4 THE ORACLE, AND THE NO-CLIPPING PROPERTY (23.7 reads these seeds too)");
  {
    const oracleRows = [AL, AA, AR].flatMap((t) => pooledOf(t)).map((x) => ({ x, r: driveDecision(x.type, x.seed, x.type.cars, oracle) })).filter((e) => e.r);
    const oFail = oracleRows.filter(({ x, r }) => !(r.rs.end?.why === "through" && r.verdict.made === x.type.task && r.verdict.stars === 3 && r.verdict.faults.length === 0));
    check(oracleRows.length >= 60, `EXPOSURE: the oracle drove ${oracleRows.length} pooled arterial seeds (at least 60)`);
    check(oFail.length === 0, `the oracle passes every pooled arterial seed with 3 stars and no fault${oFail.length ? ` -- not ${oFail.slice(0, 5).map(({ x, r }) => `${sig(x)} ${r.verdict.stars}* [${r.verdict.faults.map((f) => f.id)}]`).join(" ")}` : ""}`);
    check([AL, AA, AR].every((t) => SIGNAL_TYPES.includes(t)), "the three arterial types are in SIGNAL_TYPES, so sections 23.6 (eager and creep) and 23.7 (no clipping in the arrival) read them");
  }

  console.log("  24.5 arterial-arrow: THE ARROW LIGHTS DURING THE HOLD");
  {
    /* Each wait seed held by `late(x)` -- go x seconds after the first opening -- with the arrow read tick by tick by the check's own call (movementLight against the ball). */
    const run = (x) => AA.pools.wait.map((seed) => {
      let litAny = false, litAtGo = null;
      const make = () => { const l = late(x); return { ...l, policy: (rs) => { const g = l.policy(rs); if (g === "go" && litAtGo == null) litAtGo = lit(rs) !== null; return g; } }; };
      const r = driveDecision(AA, seed, AA.cars, make, { onTick: (b, a) => { if (lit(a) !== null) litAny = true; } });
      return r && { seed, litAny, litAtGo: !!litAtGo, r };
    }).filter(Boolean);
    const o = run(0), six = run(6), twelve = run(12);
    check(o.length >= 5 && o.filter((e) => e.litAny).length >= 5, `EXPOSURE: the arrow lights during the hold in ${o.filter((e) => e.litAny).length} of ${o.length} arterial-arrow wait seeds (at least 5)`);
    check(o.length > 0 && o.every((e) => e.litAny), `...in every one of them: the opening the wait pool is made of is the arrow`);
    const sixAtArrow = six.filter((e) => e.litAtGo);
    check(sixAtArrow.length >= 5, `EXPOSURE: ${sixAtArrow.length} runs went 6 s into the opening with the arrow still lit (at least 5)`);
    /* THE SPEC'S "marked undue delay, or the report says what the detectors do": the marked runs are counted and the unmarked ones are NAMED in the report, not asserted away. */
    const marked = sixAtArrow.filter((e) => e.r.verdict.faults.some((f) => f.id === "undueDelay")), unmarked = sixAtArrow.filter((e) => !marked.includes(e));
    check(marked.length === sixAtArrow.length, `a player who holds 6 s of the arrow is marked undue delay in ${marked.length} of ${sixAtArrow.length} runs, ALL of them since slice 13 (a GO into a shut road after an opening let pass is timed from that opening: round.js timingOf; slice 12 asserted a majority and named seeds 56 and 76); NOT marked:${unmarked.map((e) => `${e.seed} (${e.r.verdict.stars}*)`).join(" ") || "none"}`);
    const tally = (rows) => { const m = {}; for (const e of rows) { const k = `${e.r.verdict.stars}*[${e.r.verdict.faults.map((f) => f.id)}]${e.litAtGo ? "" : " arrow over"}`; m[k] = (m[k] ?? 0) + 1; } return JSON.stringify(m); };
    console.log(`        REPORT (what the detectors do), over the ${o.length} wait seeds [M, this run]: go at the first opening plus REACTION_FLOOR ${tally(o)}; plus 6 s ${tally(six)}; plus 12 s, past the arrow's end ${tally(twelve)}`);
    check(twelve.some((e) => !e.litAtGo), `EXPOSURE: ${twelve.filter((e) => !e.litAtGo).length} runs held through the whole arrow (the go came after it had ended), so the report line above has its case`);
  }

  console.log("  24.6 THE HUD SHOWS THE ARROW EXACTLY WHEN movementLight GIVES IT");
  {
    let on = 0, off = 0, ballDiffers = 0; const mism = [];
    for (const [type, pool] of [[AA, "wait"], [AL, "wait"], [AL, "now"]]) for (const seed of type.pools[pool].slice(0, 6)) {
      let rs = frozen.get(`${type.id}/${pool}#${seed}`);
      if (!rs) continue;
      rs = press(rs);
      for (let i = 0; i < 40 * 20 && !rs.end; i++) {
        rs = roundTick(rs);
        const want = lit(rs), got = playerArrow(rs);
        if (want ? got !== want : got !== null) mism.push(`${type.id}#${seed} t${rs.world.t.toFixed(2)} ${got}/${want}`);
        if (want) { on++; if (playerBall(rs) !== want) ballDiffers++; } else off++;
        if (playerBall(rs) !== ballOnly(rs)) mism.push(`ball ${type.id}#${seed}`);
      }
    }
    check(on >= 50 && off >= 50, `EXPOSURE: the arrow was lit on ${on} sampled ticks and unlit on ${off} (at least 50 each)`);
    check(ballDiffers >= 1, `EXPOSURE: on ${ballDiffers} of the lit ticks the ball's own light differs from the arrow, so a HUD that drew the movement's light on the ball would be wrong there`);
    check(mism.length === 0, `on every sampled tick the HUD's arrow (box.js playerArrow) is exactly the colour movementLight gives when it differs from the ball, and null otherwise; its ball is the ball alone${mism.length ? ` -- not ${mism.slice(0, 5).join(" ")}` : ""}`);
    const SL = SIGNAL_TYPES.find((t) => t.id === "signal-left"), other = toDecision(SL, SL.pools.now[0], SL.cars);
    check(!!other && playerArrow(other) === undefined, "on a map with no arrow (slice 11's) playerArrow is undefined, so the HUD draws no arrow lens there");
    const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
    check(/if \(def\.light\) drawLight\(ctx, playerBall\(rs, drawMe, world\), playerArrow\(rs, drawMe, world\)\);/.test(src), "Game.jsx hands drawLight the player's ball and arrow, from box.js, on the drawn world and its player (source text)");
    check(/if \(arrow !== undefined\) \{/.test(src) && /ctx\.fillText\(arrow \? ARROW_LABEL : ""/.test(src) && /LENS\[arrow\]\[0\]/.test(src), "drawLight draws the arrow lens wherever the approach has an arrow, lit in the arrow's own colour (source text)");
  }
}

{ const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/actorsOf\(withGameBody\([^\n]*\)\.map\(\(a\) => \(a\.name \? \{ \.\.\.a, name: undefined \} : a\)\)/.test(src), "no name tags: the game drops every actor's name before drawFrame (Jay, 29 November; source text)"); }

console.log("\n25. SCORING BY REACTION, AND THE REASONING DRAWN (WORK-game-slice13; Jay, 1 December)");
{
  /* The rule is read TWICE: round.js reactionsOf, and tools/lib/reaction-read.mjs, a second statement from the sim's calls and the spec's numbers (REACT_AT 1.5 m/s^2 held 0.3 s, or 5 km/h
     lost, over ticks in which whatStops names the player, for a driver the player owed the way at GO). The two must name the SAME drivers, run by run. [invented, for Jay: all three numbers.] */
  const WAIT = [...TYPES, ...SIGNAL_TYPES].flatMap((type) => type.pools.wait.map((seed) => ({ type, pool: "wait", seed })));
  const evs = (r, id) => r.rs.events.filter((e) => e.id === id);
  const bys = (r, id) => new Set(evs(r, id).map((e) => e.by));
  const same = (p, q) => p.size === q.size && [...p].every((v) => q.has(v));
  const offRead = WAIT.map((x) => ({ x, R: readReactions(x.type, x.seed, x.type.cars, () => offset(1.0)) }));
  const runs = [...eagerRead, ...offRead].filter((e) => e.R);
  const shut = (e) => (e.R.r.T.goOpen !== undefined ? e.R.r.T.goOpen === false : e.R.r.T.freezeOpen === false);
  const faultIds = (e) => ids(e.R.r.verdict), praised = (e, id) => e.R.r.verdict.praise.some((p) => p.id === id);
  console.log(`        ${runs.length} runs read: eager over the ${eagerRead.length} plain pooled seeds, and a GO ${1.0} s after the freeze over the ${offRead.filter((e) => e.R).length} wait seeds of every type [M, this run]; SPEC ${JSON.stringify({ accel: SPEC.accel, hold: SPEC.hold, lossKmh: +(SPEC.loss * 3.6).toFixed(2) })}`);

  console.log("  25.1 A GAP NOBODY HAS TO ANSWER IS THREADED");
  {
    const clean = runs.filter((e) => shut(e) && e.R.reacted.size === 0 && e.R.r.rs.end?.why === "through" && !faultIds(e).some((f) => f === "collision" || f === "struckPerson"));
    check(clean.length >= 10, `EXPOSURE: ${clean.length} GOs while the way was shut (the check's own openOf) that no entitled driver reacted to, the round through and no contact (at least 10) [M, this run]`);
    /* Praise only on a round with no fault (code review, 13 December; tools/verify-reviewfixes.mjs section 4): a clean thread that carries another mark (honkedAt, say) is not praised. */
    const wrong = clean.filter((e) => faultIds(e).includes("failedToYield") || faultIds(e).includes("forcedBrake") || praised(e, "threaded") !== (faultIds(e).length === 0) || e.R.r.rs.decision.timing?.kind !== "early");
    check(wrong.length === 0, `none of them has failedToYield or forcedBrake, every one is on an early GO, and every one with no fault at all is praised "threaded" (${clean.filter((e) => faultIds(e).length === 0).length}), the others not${wrong.length ? ` -- not ${wrong.slice(0, 5).map((e) => `${tag(e.x)}[${faultIds(e)}]`).join(" ")}` : ""}`);
    const types = new Set(clean.map((e) => e.x.type.id));
    check(types.size >= 3, `EXPOSURE: the clean threads come from ${types.size} round types (at least 3): ${[...types].join(", ")}`);
  }

  console.log("  25.2 A DRIVER WHO REACTS IS THE FAULT, AND THE HARD BRAKE IS THE SAME DRIVER'S");
  {
    const reacting = runs.filter((e) => e.R.reacted.size > 0), harsh = runs.filter((e) => e.R.harsh.size > 0);
    check(reacting.length >= 10, `EXPOSURE: ${reacting.length} GOs where an entitled driver reacted, read by the check itself (at least 10) [M, this run]`);
    const noAttr = reacting.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
    check(noAttr.length === 0, `each gets failedToYield, attributed to exactly the drivers the check read reacting${noAttr.length ? ` -- not ${noAttr.slice(0, 5).map((e) => `${tag(e.x)} read ${[...e.R.reacted]} gave ${[...bys(e.R.r, "failedToYield")]}`).join("; ")}` : ""}`);
    const noCount = reacting.filter((e) => { const f = e.R.r.verdict.faults.find((q) => q.id === "failedToYield"); return !f || f.count !== e.R.reacted.size || f.severity !== 5 || evs(e.R.r, "failedToYield").length !== e.R.reacted.size; });
    check(noCount.length === 0, `one failedToYield per driver, never two (count = the drivers read, severity 5)${noCount.length ? ` -- not ${noCount.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    check(harsh.length >= 1, `EXPOSURE: ${harsh.length} runs where an entitled driver, named by the sim's reason, braked past HARSH_AT (at least 1) [M, this run]`);
    const noHarsh = runs.filter((e) => !same(bys(e.R.r, "forcedBrake"), e.R.harsh) || ![...e.R.harsh].every((id) => bys(e.R.r, "failedToYield").has(id)));
    check(noHarsh.length === 0, `forcedBrake is exactly the drivers read braking harder than HARSH_AT, and each of them has failedToYield too, in all ${runs.length} runs${noHarsh.length ? ` -- not ${noHarsh.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    const extra = runs.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
    check(extra.length === 0, `and failedToYield is raised by no driver the check did not read reacting, in all ${runs.length} runs${extra.length ? ` -- not ${extra.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    check(reacting.every((e) => e.R.r.verdict.stars === 0 || e.R.r.rs.end?.why !== "through"), "a failedToYield (severity 5) is 0 stars in every run that has one");
  }

  console.log("  25.3 ATTRIBUTION: A DRIVER WHO SLOWED FOR SOMETHING ELSE IS NEVER COUNTED");
  {
    /* An entitled driver slowing past the thresholds on ticks where the sim's reason does NOT name the player: its own red, the car ahead of it. Each run with such a driver, read apart from
       any tick on which the reason did name the player. */
    const elseRuns = runs.filter((e) => [...e.R.slowedElse].some((id) => !e.R.reacted.has(id)));
    check(elseRuns.length >= 3, `EXPOSURE: ${elseRuns.length} runs where an entitled driver slowed past the thresholds for something other than the player (the sim's reason did not name it) and was never named (at least 3) [M, this run]`);
    const counted = elseRuns.filter((e) => [...e.R.slowedElse].filter((id) => !e.R.reacted.has(id)).some((id) => bys(e.R.r, "failedToYield").has(id) || bys(e.R.r, "forcedBrake").has(id)));
    check(counted.length === 0, `none of those drivers has failedToYield or forcedBrake${counted.length ? ` -- counted in ${counted.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    /* ...and nearness is not the reason: those drivers were at the player's node, with a path that conflicts, in the world the player was released in. */
    check(elseRuns.every((e) => e.R.entitled.length > 0), "every one of them was an entitled driver: near the player and owed the way at GO, and still not counted");
  }

  console.log("  25.4 THE ORACLE IS NEVER MARKED");
  {
    check(POOLED.length >= 100, `EXPOSURE: section 2 drove the oracle through ${POOLED.length} plain pooled seeds (at least 100)`);
    check(oracleFty.length === 0 && oracleNotes.length === 0, `the oracle has no failedToYield, no missedGap and no undueDelay in any of them${oracleFty.length || oracleNotes.length ? ` -- in ${[...oracleFty, ...oracleNotes].slice(0, 8).join(" ")}` : ""} (section 2 holds the 3 stars; 24.4 the arterial seeds)`);
  }

  console.log("  25.5 THE REASONING DRAWN: THE WAY EQUALS openFor ON EVERY TICK, THE CLAIM IS THE SIM'S CONFLICT GEOMETRY");
  const tapes = [];
  {
    const SAMPLE = [...TYPES, ...SIGNAL_TYPES].flatMap((t) => t.pools.wait.slice(0, 2).map((seed) => ({ type: t, seed })));
    for (const x of SAMPLE) {
      const tape = [];
      const r = driveDecision(x.type, x.seed, x.type.cars, () => offset(1.0), { onTick: (b, a) => { if (!tape.length) tape.push({ t: b.world.t, world: b.world, me: b.me }); tape.push({ t: a.world.t, world: a.world, me: a.me }); } });
      if (r) tapes.push({ x, r, tape });
    }
    check(tapes.length >= 12, `EXPOSURE: ${tapes.length} sampled rounds recorded tick by tick (at least 12), ${tapes.reduce((n, e) => n + e.tape.length, 0)} ticks`);
    let nOpen = 0, nShut = 0, bad = [], cellsBad = 0;
    for (const { x, tape } of tapes) {
      const last = tape[tape.length - 1].t;
      for (let now = tape[0].t; now < last + BAR_PAST / 2; now += BAR_PAST / 2) {
        const at = Math.min(now, last), cells = wayBar(x.type, tape, at);
        if (cells.length !== tape.filter((e) => e.t <= at + 1e-9 && e.t >= at - BAR_PAST - 1e-9).length) cellsBad++;
      }
      for (const e of tape) {
        const want = !!openOf({ def: x.type, me: e.me, world: e.world });
        if (e.open === undefined || e.open !== want) bad.push(`${tag(x)}@${e.t.toFixed(2)}`);
        if (want) nOpen++; else nShut++;
      }
    }
    check(nOpen >= 30 && nShut >= 100, `EXPOSURE: the sampled ticks have the way open ${nOpen} times and shut ${nShut} (at least 30 and 100) [M, this run]`);
    check(bad.length === 0 && cellsBad === 0, `the way bar's cell for every one of those ${nOpen + nShut} ticks is the check's own openOf of that tick's world and car, and the bar holds one cell per recorded tick${bad.length ? ` -- not ${bad.slice(0, 5).join(" ")}` : ""}`);

    /* THE CLAIMS, against the sim's conflict geometry stated here from conflictOf, and the drawing against them. */
    let nClaims = 0, nRest = 0, nMove = 0, nIn = 0; const badClaim = [];
    for (const { x, tape } of tapes) for (let i = 0; i < tape.length; i += 3) {
      const { me, world } = tape[i], L = world.course.at[me.k ?? 0].layout, claims = claimsOf(x.type, me, world), rel = relevantIds(world, me);
      if (claims.length !== rel.length) { badClaim.push(`${tag(x)}@${i}: ${claims.length} claims for ${rel.length} relevant`); continue; }
      for (const c of claims) {
        const a = world.actors.find((q) => q.id === c.id), meet = conflictOf(L, a.route, me.route), back = conflictOf(L, me.route, a.route);
        const moving = a.v > AT_REST || !!a.going, inside = a.s >= meet.a, to = inside ? back.clearOf : meet.a, claims2 = moving && to > a.s;
        nClaims++; if (!moving) nRest++; else nMove++; if (inside) nIn++;
        const ok = c.claims === claims2 && c.ring === meet.b && Math.abs(c.nose[0] - (a.s + lenOf(a) / 2)) < 1e-9 && (claims2 ? Math.abs(c.to - to) < 1e-9 : c.to === a.s && c.nose[1] === c.nose[0]);
        if (!ok) badClaim.push(`${tag(x)}@${i} ${c.id}`);
      }
    }
    check(nRest >= 10 && nMove >= 30 && nIn >= 3, `EXPOSURE: ${nClaims} claims read: ${nRest} cars at rest, ${nMove} moving, ${nIn} already inside the conflict (at least 10, 30 and 3) [M, this run]`);
    check(badClaim.length === 0, `every claim is the sim's own: a car at rest at its line claims nothing; one moving claims from its nose to conflictOf's first touch (to its last, once inside); its ring is the player's s at that touch${badClaim.length ? ` -- not ${badClaim.slice(0, 5).join("; ")}` : ""}`);

    /* THE DRAWING, on a recording canvas. */
    const mk = () => {
      const rec = { strokes: [], arcs: [], rects: [], texts: [] }; let cur = [], arcs = [];
      const ctx = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "", lineCap: "", lineJoin: "",
        save() {}, restore() {}, beginPath() { cur = []; arcs = []; }, moveTo(px, py) { cur.push([px, py]); }, lineTo(px, py) { cur.push([px, py]); }, arc(px, py, r) { arcs.push({ x: px, y: py, r }); },
        stroke() { if (cur.length) rec.strokes.push({ style: ctx.strokeStyle, pts: cur }); for (const q of arcs) rec.arcs.push({ ...q, style: ctx.strokeStyle }); cur = []; arcs = []; }, fill() {},
        fillRect(px, py, w, h) { rec.rects.push({ x: px, y: py, w, h, style: ctx.fillStyle }); }, fillText(t, px, py) { rec.texts.push({ t, x: px, y: py }); }, measureText(t) { return { width: 7 * t.length }; } };
      return { ctx, rec };
    };
    const size = { w: 400, h: 760 }, badDraw = []; let frames = 0, red = 0, grey = 0, restRings = 0, barOpen = 0, barShut = 0, wordsMoving = 0;
    for (const { x, r, tape } of tapes) for (let i = 0; i < tape.length; i += 4) {
      const e = tape[i], at = e.world.course.at[e.me.k ?? 0].layout.place.at, view = { ...viewOf(8, { x: at.x, y: at.y, z: 0 }, 0, size), size };
      const { ctx, rec } = mk(), rs = { def: x.type, me: e.me, decision: r.rs.decision, tape: tape.slice(0, i + 1) };
      const out = drawReasoning(ctx, view, rs, e.world), L = e.world.course.at[e.me.k ?? 0].layout, k = e.me.k ?? 0;
      frames++;
      const probe = { def: x.type, me: e.me, world: e.world }, P = (route, s) => { const q = poseOnGraphR(e.world.course, k, route, s); return view.P(q.x, q.y, q.z ?? 0); };
      const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
      const claimStrokes = rec.strokes.filter((s2) => s2.style === CLAIM_RED || s2.style === CLAIM_GREY);
      let want = 0;
      for (const id of relevantIds(e.world, e.me)) {
        const a = e.world.actors.find((q) => q.id === id), meet = conflictOf(L, a.route, e.me.route), back = conflictOf(L, e.me.route, a.route);
        const moving = a.v > AT_REST || !!a.going, inside = a.s >= meet.a, to = inside ? back.clearOf : meet.a, owed = owedTo(probe, a);
        if (moving && to > a.s) {
          want++;
          const s0 = P(a.route, a.s + lenOf(a) / 2), s1 = P(a.route, to + lenOf(a) / 2), st = claimStrokes.find((s2) => near(s2.pts[0], s0) && near(s2.pts[s2.pts.length - 1], s1));
          if (!st || st.style !== (owed ? CLAIM_RED : CLAIM_GREY)) badDraw.push(`${tag(x)}@${i} claim ${id}${st ? " colour" : ""}`); else if (owed) red++; else grey++;
        } else restRings++;
        const ring = rec.arcs.find((q) => near([q.x, q.y], P(e.me.route, meet.b)) && q.style === (owed ? "#ff6a5e" : "#cfd5df"));
        if (!ring) badDraw.push(`${tag(x)}@${i} ring ${id}`);
      }
      if (claimStrokes.length !== want) badDraw.push(`${tag(x)}@${i} ${claimStrokes.length} claim strokes for ${want} claims`);
      const barY = size.h - BAR_FROM_BOTTOM, cells = rec.rects.filter((q) => q.y === barY && q.h === 12 && (q.style === "#34d27b" || q.style === "#ff3b30")), openNow = !!openOf(probe);
      if (!cells.length || cells[cells.length - 1].style !== (openNow ? "#34d27b" : "#ff3b30")) badDraw.push(`${tag(x)}@${i} bar`); else if (openNow) barOpen++; else barShut++;
      const why = whyWords(x.type, e.me, e.world);
      if (out.words !== (why ?? "The way is open") || !rec.texts.some((q) => q.t === out.words)) badDraw.push(`${tag(x)}@${i} words`);
      if (openNow !== (why === null)) badDraw.push(`${tag(x)}@${i} words vs way`);
      for (const c of claimsOf(x.type, e.me, e.world)) if (why && c.holds && c.moving && !c.inside && c.secs != null && why.includes(`${c.secs.toFixed(1)} s away`)) { wordsMoving++; break; }
    }
    check(frames >= 60 && red >= 5 && grey >= 5 && restRings >= 10 && barOpen >= 5 && barShut >= 20, `EXPOSURE: ${frames} frames drawn on a recording canvas: ${red} red claims, ${grey} grey, ${restRings} cars at rest with a ring and no band, the bar's last cell open ${barOpen} times and shut ${barShut} (at least 60, 5, 5, 10, 5, 20) [M, this run]`);
    check(badDraw.length === 0, `in every frame the drawing is the sim's: each claim's band runs from the car's nose to conflictOf's first touch in the colour of whether the player owes the car the way, each ring sits on the player's path at that touch, the bar's last cell is openFor now, and the words are whyWords${badDraw.length ? ` -- not ${badDraw.slice(0, 6).join("; ")}` : ""}`);
    check(wordsMoving >= 3, `EXPOSURE + words: ${wordsMoving} frames say a moving holder's seconds ("... s away") and the number is the car's distance to the conflict over its speed (at least 3) [M, this run]`);

    /* ONE drawReasoning, used by the replay and by the live toggle: source text. */
    const gsrc = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), rsrc = readFileSync(new URL("../src/game/reason.js", import.meta.url), "utf8"), msrc = readFileSync(new URL("../src/game/menu/Menu.jsx", import.meta.url), "utf8");
    const others = ["round.js", "rounds.js", "stage.js", "box.js", "words.js", "look.js", "control.js", "boost.js", "autopilot.js"].filter((f) => /function drawReasoning|drawReasoning\s*=/.test(readFileSync(new URL(`../src/game/${f}`, import.meta.url), "utf8")));
    const live = gsrc.slice(gsrc.indexOf("export function runRound"), gsrc.indexOf("export const REPLAY_TAIL")), replay = gsrc.slice(gsrc.indexOf("export function runReplay"), gsrc.indexOf("export default function"));
    check((rsrc.match(/export function drawReasoning/g) ?? []).length === 1 && others.length === 0 && !/function drawReasoning/.test(gsrc) && /import \{ drawReasoning \} from "\.\/reason\.js"/.test(gsrc), "there is ONE drawReasoning, in reason.js, and Game.jsx imports it rather than drawing its own (source text)");
    check(/learn && !rp && intro >= INTRO_END\) drawReasoning\(ctx,/.test(live) && /drawReasoning\(ctx, \{ \.\.\.view, size \}/.test(replay) && (gsrc.match(/drawReasoning\(ctx/g) ?? []).length === 2, "the live toggle (runRound, while `learn`, after the arrival's replay) and the replay (runReplay) call it, and nothing else does (source text)");
    check(!/useState|setState|useReducer/.test(replay) && replay.length > 2000 && /requestAnimationFrame/.test(replay), `no React state is written inside runReplay's frame loop (${replay.length} characters of source text read)`);
    check(/<Eye size=\{18\} \/> See why/.test(gsrc) && /setPhase\("replay"\)/.test(gsrc) && /runReplay\(\{ canvas: canvasRef\.current, (gl: [^,]+, )?run: runRef\.current/.test(gsrc), "the result card has a \"See why\" button that plays the replay of the round just played (source text)");
    check(/replay: runRef\.current\?\.tape\?\.length > 1 \? \(\) => setPhase\("replay"\) : null/.test(gsrc) && /flipReasoning: flipLearn/.test(gsrc) && /onClick=\{L\.replay\}>See why/.test(msrc) && /toggle\("Reasoning", L\.reasoning, L\.flipReasoning/.test(msrc), "and the menu's own verdict and Learn to drive screens (28 December) have both, on the same replay and the same switch (source text)");
    check(/readJSON\(LEARN_KEY/.test(gsrc) && /writeJSON\(LEARN_KEY/.test(gsrc) && !/localStorage/.test(gsrc) && /Reasoning: \{learn \? "on" : "off"\}/.test(gsrc) && /phase === "learnmenu"[\s\S]*?onClick=\{flipLearn\}/.test(gsrc) && /canvas: canvasRef\.current, (gl: [^,]+, )?rs0: frozen\.current, learn,/.test(gsrc), "the Learn switch (labelled Reasoning) is on the Learn to drive menu, kept through src/storage.js (readJSON and writeJSON, never localStorage), and handed to the round (source text)");
  }

  console.log("  25.7 TURN ORDER AT A STOP (Jay, 1 December): the first to arrive goes first, unless something else holds them");
  {
    /* "Without any obstruction though, the first to arrive should always go first" -- and "if another driver arrived first but they are blocked by crossers, and your way is clear
       it doesn't harm anyone if you go ahead of them". Read by the check's own turnAtGo (tools/lib/reaction-read.mjs) and held against round.js, which raises it in reactionsOf. */
    const took = runs.filter((e) => e.R.turn.taken.length > 0);
    check(took.length >= 10, `EXPOSURE: ${took.length} GOs ahead of a driver who stopped first at a stop sign and was free to go but for the player (at least 10) [M, this run]`);
    const miss = took.filter((e) => !e.R.turn.taken.every((id) => bys(e.R.r, "failedToYield").has(id)));
    check(miss.length === 0, `each is a failedToYield attributed to that driver, with no reaction needed${miss.length ? ` -- not ${miss.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    check(took.every((e) => e.x.type.id.startsWith("four-way") || e.x.type.id.startsWith("two-way")), "every one is at a stop-sign round");
    const blockedRuns = runs.filter((e) => e.R.turn.blocked.length > 0);
    console.log(`        ${blockedRuns.length} runs in the pools where the driver who stopped first was blocked by somebody else at GO [M, this run]: the nuance is read on a constructed case below, not on these`);
    /* THE NUANCE, ON A CONSTRUCTED CASE (the pools give none): the world at GO of a run where the turn was taken, with one car added -- a copy of the player, standing committed in the
       box on the player's own route -- which the free driver must also wait for. Same world, one thing changed: the turn must no longer be counted, by round.js and the check alike. */
    const e0 = took[0], g = e0?.R.atGo;
    if (g) {
      const L = g.world.course.at[g.targetK].layout, p = L.paths[g.me.route];
      const crosser = { ...g.me, id: "crosser", player: false, s: (p.stopAt + p.clearAt) / 2, v: 0, going: true, accepted: true };
      const w2 = { ...g.world, actors: [...g.world.actors, crosser] };
      const ent = e0.R.entitled, id = e0.R.turn.taken[0];
      check(outOfTurn(ent, g.me, g.world).includes(id) && turnAtGo(g, ent).taken.includes(id), `control: in ${tag(e0.x)}'s world at GO, ${id} is the turn taken, by round.js and by the check`);
      check(!outOfTurn(ent, g.me, w2).includes(id) && turnAtGo({ ...g, world: w2 }, ent).blocked.includes(id), `with a car committed across its path as well, ${id} is blocked by somebody else and the turn is not counted (round.js outOfTurn and the check's turnAtGo agree)`);
    } else check(false, "the constructed case needs a run where the turn was taken");
  }

  console.log("  25.6 WAITING THROUGH A WHOLE OPENING IS A MISSED GAP, THE PROTECTED ARROW INCLUDED");
  {
    const AA = SIGNAL_TYPES.find((t) => t.id === "arterial-arrow"), MISSED_GAP_ROUND = 1.5;   // the spec's MISSED_GAP, restated: an opening this long let pass is a missed gap [invented, the spec's]
    const litOf =(rs) => { const w = rs.world, kk = rs.me.k ?? 0, L = w.course.at[kk].layout, p = L.paths[rs.me.route], b = L.legs[p.from].base, live = w.lights?.[kk]?.live ?? null; return movementLight(L.signal, b, p.intent, w.t, live) !== lightAt(L.signal, b, w.t, live); };
    /* THE HOLD-THROUGH POLICY: wait until the arrow has been lit AND is over, then go at the next opening; the seconds the arrow was lit are counted by the check, tick by tick. */
    const rows = AA.pools.wait.map((seed) => {
      let held = null;
      const make = () => { const T = tracker(); held = { T, litFor: 0, was: false }; return { T, policy: (rs) => { T.see(rs); const l = litOf(rs); if (l) { held.was = true; held.litFor += DT; } return held.was && !l && openOf(rs) ? "go" : "hold"; } }; };
      const r = driveDecision(AA, seed, AA.cars, make);
      return r && { seed, r, litFor: held.litFor, went: r.rs.decision.goAt != null };
    }).filter(Boolean);
    const long = rows.filter((e) => e.litFor >= MISSED_GAP_ROUND), went = long.filter((e) => e.went);
    check(long.length >= 10 && went.length >= 5, `EXPOSURE: the arrow was lit at least ${MISSED_GAP_ROUND} s (the check's own tick count) in ${long.length} of ${rows.length} arterial-arrow wait seeds, and the player went after it in ${went.length} (at least 10 and 5) [M, this run]`);
    const unmarked = went.filter((e) => !e.r.verdict.notes.some((n) => n.id === "missedGap") || e.r.verdict.stars > 2 || !e.r.rs.decision.timing?.missedGap);
    check(unmarked.length === 0, `holding through the whole arrow, then going, is marked in all ${went.length}: the missed-gap reading (a note, round.js timingOf) with the timing's own stars, 2 or fewer${unmarked.length ? ` -- not ${unmarked.slice(0, 5).map((e) => `${e.seed} ${e.r.verdict.stars}*`).join(" ")}` : ""}`);
    const never = long.filter((e) => !e.went);
    console.log(`        the arrow held through, never gone in the time cap: ${never.length} (seeds ${never.map((e) => e.seed).join(" ") || "none"}): ended ${never.map((e) => `${e.r.rs.end?.why} ${e.r.verdict.stars}*`).join(", ") || "-"} [M, this run]`);
    /* the oracle, going on the arrow, is never marked */
    let onArrow = 0; const orBad = [];
    for (const seed of AA.pools.wait) {
      let litAtGo = null;
      const make = () => { const o = oracle(); return { ...o, policy: (rs) => { const g = o.policy(rs); if (g === "go" && litAtGo == null) litAtGo = litOf(rs); return g; } }; };
      const r = driveDecision(AA, seed, AA.cars, make);
      if (r && litAtGo) onArrow++;
      if (r && (r.verdict.notes.some((n) => n.id === "missedGap") || ids(r.verdict).includes("undueDelay") || r.verdict.stars !== 3)) orBad.push(seed);
    }
    check(onArrow >= 5, `EXPOSURE: the oracle went with the arrow lit in ${onArrow} arterial-arrow wait seeds (at least 5) [M, this run]`);
    check(orBad.length === 0, `the oracle is never marked there: no missedGap, no undueDelay and 3 stars${orBad.length ? ` -- not ${orBad.slice(0, 5).join(" ")}` : ""}`);
    /* WHY SEEDS 56 AND 76 WERE NOT MARKED AT 6 s (slice 12): the opening the arrow made closed with the arrow still lit, and the go at +6 s fell into the shut road. */
    for (const seed of [56, 76]) {
      const r = driveDecision(AA, seed, AA.cars, () => late(6)), d = r?.rs.decision;
      if (!d) continue;
      console.log(`        seed ${seed} at a 6 s delay [M, this run]: openings ${d.openings.map((o) => `${(o.from - d.decideAt).toFixed(2)}..${o.to == null ? "open" : (o.to - d.decideAt).toFixed(2)}`).join(" ")} s after the freeze, GO at +${(d.goAt - d.decideAt).toFixed(2)} s, timing ${d.timing.kind}${d.timing.missedGap ? ` with a missed gap, ${d.timing.sinceOpening.toFixed(1)} s since the opening` : ""}; verdict ${r.verdict.stars}* [${ids(r.verdict)}]`);
      check(d.timing.kind === "early" && d.timing.missedGap && ids(r.verdict).includes("undueDelay"), `seed ${seed}: the 6 s go fell into a road that had shut after the arrow's opening, so it was "early" with no clock; with the missed gap it is timed from the opening and marked undue delay`);
    }
  }
}

console.log(`\n26. A YIELD ENTRY, AN ACCELERATION-LANE MERGE, AND A SET OF SIX (WORK-game-slice14a and 14b; Jay: "work on the merges")  ${MERGE_POOLS_RUN}`);
{
  const YM = MERGE_TYPES.find((t) => t.id === "yield-merge");
  const pooledOf = (type) => ["now", "wait"].flatMap((pool) => type.pools[pool].map((seed) => ({ type, pool, seed })));
  const MP = pooledOf(YM), WP = MP.filter((x) => x.pool === "wait");
  const evs = (r, id) => r.rs.events.filter((e) => e.id === id);
  const bys = (r, id) => new Set(evs(r, id).map((e) => e.by));
  const same = (p, q) => p.size === q.size && [...p].every((v) => q.has(v));
  const stateOf = (rs) => { const L = rs.world.course.at[rs.me.k].layout; return { L, p: L.paths[rs.me.route] }; };

  console.log("  26.1 THE MAP");
  {
    const m = yieldEntry(), l = loadMap(m), roads = m.roads, slip = roads.find((r) => r.id === "R");
    check(l.ok === true && (l.warnings ?? []).every((w) => w.code === "snapped-join"), "the map loads ok with no warning but the loader's note that roads end at the intersection");
    check(!!slip && slip.control?.end === "yield" && roads.filter((r) => r.control?.end === "yield").length === 1, "a yield sign on the slip road's end, and on no other road (the map data: control.end is \"yield\")");
    check(roads.every((r) => !r.accel) && roads.filter((r) => r.lanes === 2).length === 2, "no acceleration lane anywhere (no road carries `accel`), and the road in and the road out are of two lanes each");
    const rs0 = toDecision(YM, YM.pools.now[0], YM.cars), { L, p } = stateOf(rs0);
    check(L.legs[p.from]?.control === "yield" && p.intent === "right", `the loaded layout agrees: the player's approach is governed by a yield (${L.legs[p.from]?.control}) and the path out is a ${p.intent} onto the road [M, this run]`);
    check(!TYPES.some((t) => t.id === YM.id) && !SIGNAL_TYPES.some((t) => t.id === YM.id) && !YM.waitIn, "yield-merge is a LINE round (no waitIn) and in its own list, so the sections that read a stop-line round at rest do not read it");
  }

  console.log("  26.2 THE POOLS");
  {
    console.log(`        ${YM.id}: ${YM.cars} cars, now ${YM.pools.now.length}, wait ${YM.pools.wait.length}`);
    check(YM.pools.now.length >= SIGNAL_MIN && YM.pools.wait.length >= SIGNAL_MIN, `yield-merge: at least ${SIGNAL_MIN} seeds in each pool (now ${YM.pools.now.length}, wait ${YM.pools.wait.length})`);
  }

  console.log("  26.3 THE FREEZE: AT THE YIELD LINE, AT REST IF THE SIM'S CAR STOPPED, ROLLING IF IT DID NOT");
  const frozen = new Map(MP.map((x) => [`${x.pool}#${x.seed}`, toDecision(YM, x.seed, YM.cars)]));
  {
    const all = MP.map((x) => ({ x, rs: frozen.get(`${x.pool}#${x.seed}`) }));
    check(all.length >= 2 * SIGNAL_MIN && all.every((e) => e.rs), `EXPOSURE: all ${all.length} pooled seeds build a decision point`);
    /* the check's own statement of the freeze: the front bumper (centre + half a car, CAR.length / 2) within AT_LINE of the stop line, the car's speed under the roll limit restated here (3.5 m/s). */
    const wrong = all.filter((e) => { const { p } = stateOf(e.rs); return !(Math.abs(p.stopAt - (e.rs.me.s + CAR.length / 2)) <= 2 + 1e-9 && e.rs.me.v < 3.5 && e.rs.phase === "frozen"); });
    check(wrong.length === 0, `every freeze is at the yield line, frozen, and under 3.5 m/s${wrong.length ? ` -- not ${wrong.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    const rest = all.filter((e) => e.rs.me.v < AT_REST), roll = all.filter((e) => e.rs.me.v >= AT_REST);
    console.log(`        the sim's car, at the freeze: ${rest.length} at rest and ${roll.length} rolling, of ${all.length} [M, this run]; rolling speeds ${stat(roll.map((e) => e.rs.me.v))} m/s. THE AT-REST CASE DOES NOT ARISE: the freeze is the first tick the bumper is within ${AT_LINE} m of the line, before a car braking for that line has stopped [D: atDecision's own first-tick rule, assuming the sim's yield slow-down to about 2 m/s there, M, the probe of 40 seeds]`);
    check(roll.length >= SIGNAL_MIN, `EXPOSURE: ${roll.length} freezes are ROLLING (at least ${SIGNAL_MIN}): the yield round freezes a moving car, which no stop-line round does`);
    const held = all.filter((e) => e.x.pool === "wait").map((e) => { const r = driveDecision(YM, e.x.seed, YM.cars, oracle); return r; });
    check(held.length >= SIGNAL_MIN && held.every((r) => r && r.rs.decision.goAt - r.rs.decision.decideAt > 0), `the held car comes to rest and waits: the oracle's hold is positive in all ${held.length} wait seeds, and it is held with no hard braking (no harshBraking, no stoppedShort in its verdict)`);
    check(held.every((r) => !ids(r.verdict).includes("harshBraking") && !ids(r.verdict).includes("stoppedShort")), "no oracle run in the wait pool has harshBraking or stoppedShort (the rolling freeze is held at the comfortable rate, autopilot.js)");
  }

  console.log("  26.4 THE ORACLE IS NEVER MARKED; THE EAGER AND THE EARLY ARE MARKED BY REACTION ONLY");
  {
    const oracleRuns = MP.map((x) => ({ x, r: driveDecision(YM, x.seed, YM.cars, oracle) }));
    const bad = oracleRuns.filter((e) => !e.r || e.r.verdict.stars !== 3 || e.r.verdict.faults.length || e.r.verdict.made !== "right" || e.r.rs.end?.why !== "through" || e.r.verdict.notes.length);
    check(oracleRuns.length >= 2 * SIGNAL_MIN, `EXPOSURE: the oracle drove ${oracleRuns.length} yield-merge seeds (at least ${2 * SIGNAL_MIN})`);
    check(bad.length === 0, `the oracle goes through on the right turn with 3 stars, no fault and no note (no failedToYield, no missedGap, no undueDelay) in every one${bad.length ? ` -- not ${bad.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);

    /* THE POOLS' OWN CASES, by the check's own reading of the road (openOf, in the oracle's tracker): `now` is open at the freeze; `wait` is shut at it and the first opening begins 1.0 to 10.0 s into the wait
       (the search's WAIT_FROM and WAIT_TO, restated here [invented, the spec's]). */
    const nowRuns = oracleRuns.filter((e) => e.x.pool === "now" && e.r), waitRuns = oracleRuns.filter((e) => e.x.pool === "wait" && e.r);
    const opensAt = (e) => (e.r.T.first ? e.r.T.first.from - e.r.rs.decision.decideAt : null);
    check(nowRuns.length >= SIGNAL_MIN && waitRuns.length >= SIGNAL_MIN, `EXPOSURE: ${nowRuns.length} now and ${waitRuns.length} wait seeds read (at least ${SIGNAL_MIN} each)`);
    const badNow = nowRuns.filter((e) => e.r.T.freezeOpen !== true), badWait = waitRuns.filter((e) => e.r.T.freezeOpen !== false || opensAt(e) == null || opensAt(e) < 1.0 - 1e-6 || opensAt(e) > 10.0 + 1e-6);
    check(badNow.length === 0, `every now seed has the way open at the freeze${badNow.length ? ` -- not ${badNow.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    check(badWait.length === 0, `every wait seed has the way shut at the freeze and its first opening 1.0 to 10.0 s into the wait (${stat(waitRuns.map(opensAt).filter((v) => v != null))} s [M, this run])${badWait.length ? ` -- not ${badWait.slice(0, 5).map((e) => `${tag(e.x)}@${opensAt(e)?.toFixed(1)}`).join(" ")}` : ""}`);
    const eagerR = MP.map((x) => ({ x, R: readReactions(YM, x.seed, YM.cars, eager) })).filter((e) => e.R);
    const offR = WP.map((x) => ({ x, R: readReactions(YM, x.seed, YM.cars, () => offset(1.0)) })).filter((e) => e.R);
    /* MORE OF THE SAME READING, so the case "an entitled driver slowed for something other than the player" has the runs it needs to arise: a GO 3 s after the freeze over every pooled seed. */
    const lateR = MP.map((x) => ({ x, R: readReactions(YM, x.seed, YM.cars, () => offset(3.0)) })).filter((e) => e.R);
    const runs = [...eagerR, ...offR, ...lateR];
    const shut = (e) => (e.R.r.T.goOpen !== undefined ? e.R.r.T.goOpen === false : e.R.r.T.freezeOpen === false);
    const fids = (e) => ids(e.R.r.verdict);
    console.log(`        ${runs.length} runs read: eager over the ${eagerR.length} pooled seeds, a GO 1.0 s after the freeze over the ${offR.length} wait seeds and a GO 3.0 s after it over the ${lateR.length} pooled seeds [M, this run]`);
    const clean = runs.filter((e) => shut(e) && e.R.reacted.size === 0 && e.R.r.rs.end?.why === "through" && !fids(e).some((f) => f === "collision" || f === "struckPerson"));
    check(clean.length >= SIGNAL_MIN, `EXPOSURE: ${clean.length} GOs into a shut road that no entitled driver reacted to (at least ${SIGNAL_MIN}) [M, this run]`);
    /* Praise only on a round with no fault (code review, 13 December): see 25.1. */
    const wrongClean = clean.filter((e) => fids(e).includes("failedToYield") || fids(e).includes("forcedBrake") || e.R.r.verdict.praise.some((q) => q.id === "threaded") !== (fids(e).length === 0));
    check(wrongClean.length === 0, `none of them has failedToYield or forcedBrake, and each with no fault at all is praised "threaded" (${clean.filter((e) => fids(e).length === 0).length}), the others not${wrongClean.length ? ` -- not ${wrongClean.slice(0, 5).map((e) => `${tag(e.x)}[${fids(e)}]`).join(" ")}` : ""}`);
    const reacting = runs.filter((e) => e.R.reacted.size > 0);
    check(reacting.length >= SIGNAL_MIN, `EXPOSURE: ${reacting.length} GOs where an entitled driver reacted, read by the check itself (at least ${SIGNAL_MIN}) [M, this run]`);
    const noAttr = reacting.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
    check(noAttr.length === 0, `each gets failedToYield, attributed to exactly the drivers the check read reacting${noAttr.length ? ` -- not ${noAttr.slice(0, 5).map((e) => `${tag(e.x)} read ${[...e.R.reacted]} gave ${[...bys(e.R.r, "failedToYield")]}`).join("; ")}` : ""}`);
    const extra = runs.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
    check(extra.length === 0, `and failedToYield is raised by no driver the check did not read reacting, in all ${runs.length} runs${extra.length ? ` -- not ${extra.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    const elseRuns = runs.filter((e) => [...e.R.slowedElse].some((id) => !e.R.reacted.has(id)));
    console.log(`        ${elseRuns.length} runs had an entitled driver slow for something other than the player [M, this run]`);
    /* THE ATTRIBUTION NEGATIVE (25.3's) CAN BE TOLD ONLY WHERE ITS CASE ARISES. On this map at 4 cars no entitled driver slows for anything but the player in any read run (0 of the 140 runs read [M, this run]: a car
       on the road in has the road to itself, and the only one that slows is the one the player pulled in front of), so the line is reported as CANNOT TELL, not as a pass; 25.3 holds it on the stop-line and signal types. */
    if (elseRuns.length >= 1) check(elseRuns.every((e) => [...e.R.slowedElse].filter((id) => !e.R.reacted.has(id)).every((id) => !bys(e.R.r, "failedToYield").has(id) && !bys(e.R.r, "forcedBrake").has(id))), `EXPOSURE ${elseRuns.length} runs: none of the drivers who slowed for something other than the player has failedToYield or forcedBrake`);
    else console.log(`        CANNOT TELL (not a pass): no yield-merge run has an entitled driver slowing for something other than the player, so "such a driver is never counted" has no case here (0 of ${runs.length} runs [M, this run])`);
    /* TURN ORDER IS A STOP'S: round.js outOfTurn reads a stop sign's line only. Constructed, since no pooled yield seed holds a stopped car free but for the player: a through car of the
       road in, put AT REST at its line, with the player removed from the world it would go (the other two conditions of outOfTurn hold), is still not out of turn here: its control is not "stop". */
    const rs = frozen.get(`wait#${WP[0].seed}`), { L } = stateOf(rs);
    const car = rs.world.actors.find((a) => a.id !== rs.me.id && a.route != null && !a.shadow && L.legs[L.paths[a.route].from]?.control !== "yield");
    const q = car && L.paths[car.route], stood = car && { ...car, s: q.stopAt - 2.25, v: 0, stoppedAt: rs.world.t, going: false };
    const world2 = car && { ...rs.world, actors: rs.world.actors.map((a) => (a.id === car.id ? stood : a)) };
    check(!!car && stood.stoppedAt != null && stood.s <= q.stopAt + 0.5 && freeButForPlayer(stood, rs.me, world2), "EXPOSURE: a through car at rest at its line, free to go with the player removed, so every condition of outOfTurn but the sign's holds");
    check(!!car && (L.place.control?.[q.from] ?? L.legs[q.from]?.control) !== "stop" && outOfTurn([car.id], rs.me, world2).length === 0, "and outOfTurn does not name it: turn order stays a stop sign's (its control is not \"stop\")");
  }

  console.log("  26.5 THE SET: SEVEN ROUNDS, THE SIXTH THE HAND-DRIVEN MERGE, THE LAST THE HIGHWAY; yield-merge IN THE PLAIN SLOTS (REVISED IN SLICE 23)");
  {
    const sets = [...Array(80)].map((_, i) => drawSet(i + 1));
    /* REVISED IN SLICE 23: the sixth round is no longer "from a merge type" (yield-merge left the merge slot, accel-merge left the set): it is the hand-driven merge onto the highway (highway.js, mode merge, played by
       tools/verify-highway.mjs 8 to 10); yield-merge joined the plain slots. The lines below say so, and verify-highway 10 holds the same over the level draw. */
    check(SET_SIZE === 7 && sets.every((s) => s.length === 7 && s[5].type.id === "highway-merge" && s[6].type.id === "highway"), "over 80 sets, every set holds seven rounds, the sixth the hand-driven merge and the seventh the highway drive (SET_SIZE 7)");
    const ySlots = sets.flatMap((s) => s.map((x, i) => [x.type.id, i])).filter(([id]) => id === "yield-merge");
    check(ySlots.length >= 5, `EXPOSURE: yield-merge is drawn ${ySlots.length} times over the 80 sets (at least 5)`);
    check(ySlots.every(([, i]) => i < 4), "and only ever in a plain slot, never the fifth, sixth or seventh");
    check(sets.every((s) => SIGNAL_TYPES.some((t) => t.id === s[4].type.id)) && sets.every((s) => s.slice(0, 4).every((x) => x.type.id === "yield-merge" || TYPES.some((t) => t.id === x.type.id || t.hazardType?.id === x.type.id))), "the fifth is a signal round and the first four are plain rounds or the yield-merge (a hazard round counts as its type)");
    check(sets.every((s) => s[5].type.pools[s[5].pool].includes(s[5].seed)), "the merge round's seed is from its own pool");
    const own = readFileSync(new URL("../src/game/rounds.js", import.meta.url), "utf8");
    check(/rng\(\(setSeed \^ 0x3c6ef372\) >>> 0\), "merge"/.test(own) && /rng\(\(setSeed \^ 0x2545f491\) >>> 0\)/.test(own), "the merge round keeps its stream (setSeed ^ 0x3c6ef372) and the yield draw has its own (setSeed ^ 0x2545f491), source text");
    /* A YIELD TYPE WITH A POOL UNDER THE FLOOR IS NOT DRAWN: a stand-in with 3 seeds in its wait pool (and the real now pool), against one with 5. */
    const small = { ...YM, id: "stand-in-small", pools: { now: YM.pools.now, wait: YM.pools.wait.slice(0, SIGNAL_MIN - 2) } }, fair = { ...YM, id: "stand-in-fair", pools: { now: YM.pools.now, wait: YM.pools.wait.slice(0, SIGNAL_MIN) } };
    const drawnSmall = [...Array(80)].some((_, i) => drawSet(i + 1, TYPES, SIGNAL_TYPES, [small]).some((x) => x.type.id === small.id));
    const drawnFair = [...Array(80)].some((_, i) => drawSet(i + 1, TYPES, SIGNAL_TYPES, [fair]).some((x) => x.type.id === small.id || x.type.id === fair.id));
    check(drawnFair, `EXPOSURE: a stand-in yield type with ${SIGNAL_MIN} seeds in each pool is drawn`);
    check(!drawnSmall, `a stand-in yield type with ${SIGNAL_MIN - 2} seeds in its wait pool is never drawn over 80 sets`);
    /* Its own stream: the yield draw moves no round but the one it replaces, and not the signal round or the merge round. */
    const nonY = (s, ys) => drawSet(s, TYPES, SIGNAL_TYPES, ys).map((x, i) => [x.type.id, x.pool, x.seed, i]);
    const diff = [...Array(200)].map((_, i) => { const a = nonY(i + 1, YIELD_TYPES), b = nonY(i + 1, []); return a.filter((x, j) => x.join() !== b[j].join()).length; });
    check(diff.filter((d) => d === 1).length >= 20 && diff.every((d) => d <= 1), `the yield draw changes at most one round of a set and leaves the other six as the draw without it (${diff.filter((d) => d === 1).length} of 200 sets changed one; EXPOSURE at least 20)`);
  }

  /* ===================================================================================================================================================
     RETIRED IN SLICE 23: THE ACCELERATION-LANE MERGE (`accel-merge`, a frozen go-or-wait decision on `accelEntry`). It leaves the set: the merge slot is the hand-driven merge (WORK-game-slice23.md 1). The type, its pools and
     round.js's code for it stay in the tree, undrawn; nothing here is deleted, and every line below is kept as it was with its reasoning, and not run: a check of a round no set draws would pass or fail about nothing the player meets.
     Sections 26.6 to 26.13 are RETIRED: 26.6 (the map), 26.7 (the pools), 26.8 (the freeze), 26.9 (the opening is the sim's own), 26.10 (the entitled), 26.11 and 26.11b (the oracle never marked, the eager and the early marked by reaction only, a cut-in
     constructed), 26.12 (the signal, and the lane's end), 26.13 (the controls). The same rules now hold of the hand-driven merge in verify-highway 8: noSignal by Jay's forgiving rule (slice 20), failedToYield / forcedBrake by slice 17's path
     rule, ranOutOfLane, and contact.
     =================================================================================================================================================== */
  const RETIRED_ACCEL = true;
  if (!RETIRED_ACCEL) {
  /* ===================================================================================================================================================
     SLICE 14b: THE ACCELERATION-LANE MERGE (WORK-game-slice14.md 2.1 and its addendum). 26.6 to 26.13. Every negative line has its case-arose line.
     =================================================================================================================================================== */
  const AM = MERGE_TYPES.find((t) => t.id === "accel-merge");
  const AP = pooledOf(AM), AW = AP.filter((x) => x.pool === "wait"), AN = AP.filter((x) => x.pool === "now");
  const mergeEnts = new Map();   // pooled seed -> its frozen round, built once
  const frozenA = (x) => { const key = `${x.pool}#${x.seed}`; if (!mergeEnts.has(key)) mergeEnts.set(key, toDecision(AM, x.seed, AM.cars)); return mergeEnts.get(key); };

  console.log("  26.6 THE ACCELERATION-LANE MAP");
  {
    const m = accelEntry(), l = loadMap(m), roads = m.roads, out = roads.find((r) => r.id === "T-out");
    check(l.ok === true && (l.warnings ?? []).every((w) => w.code === "snapped-join"), "the map loads ok with no warning but the loader's note that roads end at the intersection");
    check(roads.filter((r) => r.accel).length === 1 && out.accel?.start?.from === "R" && out.accel.start.length > 0, `exactly one road carries an acceleration lane, the road out, fed by the slip road R, ${out.accel?.start?.length} m long (the map data)`);
    check(roads.every((r) => r.control?.end !== "yield" && r.oneWay) && roads.length === 3, "no yield sign on any road (the acceleration lane IS the entry, map/accel.js), and every road is one-way");
    const rs0 = frozenA(AP[0]), L = rs0.world.course.at[rs0.me.k].layout, p = L.paths[rs0.me.route];
    check(L.legs[p.to]?.accel === true && L.legs[p.to].accelFrom === "R" && p.intent === "right" && Object.values(L.legs).filter((q) => q.accel).length === 1, `the loaded layout agrees: the player's path leaves by the acceleration leg (${p.to}), fed by R, a ${p.intent} turn through the box, the only acceleration leg [M, this run]`);
    check(!TYPES.some((t) => t.id === AM.id) && !SIGNAL_TYPES.some((t) => t.id === AM.id) && AM.accel === true && !AM.waitIn && !AM.yieldLine, "accel-merge is in the merge list only, flagged `accel`, and is neither a box round nor a yield round");
    check(MERGE_TYPES.every((t) => t.merge === true), "every merge type is flagged `merge`");
  }

  console.log("  26.7 THE POOLS");
  {
    console.log(`        ${AM.id}: ${AM.cars} cars, now ${AM.pools.now.length}, wait ${AM.pools.wait.length}; ${MERGE_POOL_REPORTS["accel-merge"] ?? "(no report)"}`);
    check(AM.pools.now.length >= SIGNAL_MIN, `accel-merge: at least ${SIGNAL_MIN} seeds in the now pool (${AM.pools.now.length})`);
    check(AM.pools.wait.length >= SIGNAL_MIN || !!MERGE_POOL_REPORTS["accel-merge"], `accel-merge: at least ${SIGNAL_MIN} seeds in the wait pool (${AM.pools.wait.length}), or rounds.js MERGE_POOL_REPORTS says why not`);
  }

  console.log("  26.8 THE FREEZE: MOVING, IN THE ACCELERATION LANE, PAST THE BOX, UP TO THE TRAFFIC'S SPEED");
  {
    const all = AP.map((x) => ({ x, rs: frozenA(x) }));
    check(all.length >= SIGNAL_MIN && all.every((e) => e.rs), `EXPOSURE: all ${all.length} pooled seeds build a decision point`);
    /* the check's own statement of the freeze, from the layout: the player's out leg is the acceleration leg, it is 20 m (restated: FREEZE_PAST) or more beyond the box, and it is moving. */
    const st = (rs) => { const L = rs.world.course.at[rs.me.k].layout, p = L.paths[rs.me.route]; return { L, p, past: rs.me.s - p.clearAt }; };
    const wrong = all.filter((e) => { const { L, p, past } = st(e.rs); return !(L.legs[p.to].accel && past >= 20 - 1e-9 && e.rs.me.v >= AT_REST && e.rs.phase === "frozen" && e.rs.decision.trail.length === 0); });
    check(wrong.length === 0, `every freeze is in the acceleration lane, at least 20 m past the box, moving, frozen, with no screech trail${wrong.length ? ` -- not ${wrong.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    console.log(`        at the freeze [M, this run]: speed ${stat(all.map((e) => e.rs.me.v))} m/s, ${stat(all.map((e) => st(e.rs).past))} m past the box, lane left ${stat(all.map((e) => { const { L, p } = st(e.rs); return p.length - L.legs[p.to].accelClose - e.rs.me.s; }))} m before its taper`);
    check(all.every((e) => e.rs.me.v >= 9), `EXPOSURE: no freeze is a crawl: the slowest is ${Math.min(...all.map((e) => e.rs.me.v)).toFixed(1)} m/s (at least 9: the traffic's own up-to-speed test passed there)`);
    check(all.every((e) => e.rs.target === e.rs.me.v), "the thumb starts at the car's own speed, so a press holds it");
    const cut = all.filter((e) => e.rs.decision.made === "right");
    check(cut.length === all.length, "the turn through the box was made on the way to the freeze (decision.made is the task's, right)");
  }

  console.log("  26.9 THE OPENING IS THE SIM'S OWN GAP TEST, NEVER A SECOND ONE");
  {
    const mergeSrc = readFileSync(new URL("../src/game/merge.js", import.meta.url), "utf8"), lcSrc = readFileSync(new URL("../src/sim/lanechange.js", import.meta.url), "utf8");
    check(/import \{[^}]*\bmergePlan\b[^}]*\bgapFor\b[^}]*\} from "\.\.\/sim\/lanechange\.js"/.test(mergeSrc) && /export function gapFor\(/.test(lcSrc) && /export function mergePlan\(/.test(lcSrc), "merge.js imports mergePlan and gapFor from sim/lanechange.js, where both are exported (source text)");
    check(!/leadNeed|lagNeed|clearBetween|wantedGap|stopIn|\.lagGap\s*[<>]|\.leadGap\s*[<>]/.test(mergeSrc.replace(/\/\*[\s\S]*?\*\//g, "")), "and merge.js carries no gap arithmetic of its own (no need, no clearance, no comparison of a gap with a number), source text with the comments removed");
    /* THE SIM'S OWN, CALLED BY THE CHECK from the same two functions and compared with the round's reading, tick by tick over a held run: openFor equals leadOk && lagOk of gapFor for mergePlan's own neighbours. */
    let ticks = 0, open = 0, shut = 0, diff = 0;
    for (const x of AP.slice(0, 6)) {
      const rd = driveMerge(AM, x.seed, AM.cars, mergeNever, { onTick: (b) => {
        if (b.phase === "frozen" || b.end) return;
        const L = b.world.course.at[b.me.k].layout, p = L.paths[b.me.route], leg = L.legs[p.to];
        if (!leg?.accel || b.me.s <= p.clearAt) return;
        const twin = { ...b.me, caution: 1 }, plan = mergePlan(b.world, twin, L, p, leg), g = plan && gapFor(twin, plan.best.nb, kappaOf(twin), b.world, true, plan.best.squeeze), mine = !!(g && g.leadOk && g.lagOk);
        ticks++; mine ? open++ : shut++;
        if (mine !== !!openFor(AM, b.me, b.world)) diff++;
      } });
      void rd;
    }
    check(ticks >= 200 && open >= 20 && shut >= 20, `EXPOSURE: ${ticks} ticks read over 6 held runs, ${open} with the way open and ${shut} shut [M, this run]`);
    check(diff === 0, "openFor equals the sim's own mergePlan + gapFor (leadOk and lagOk, a sound twin at caution 1) on every one of them");
    /* AND THE SPEED IS PART OF IT: a car below the traffic's pace is not a car a sound driver merges (mergePlan returns null: "up to speed first"). The same world at the freeze, the car slowed to 2 m/s. */
    const x = AN[0], rs = frozenA(x), slow = { ...rs.me, v: 2 };
    check(openFor(AM, rs.me, rs.world) === true || openFor(AM, rs.me, rs.world) === false, "EXPOSURE: the freeze world builds");
    const fast = AP.map((y) => frozenA(y)).filter((r) => openFor(AM, r.me, r.world));
    check(fast.length >= SIGNAL_MIN && fast.every((r) => openFor(AM, { ...r.me, v: 2 }, r.world) === false), `${fast.length} freezes have the way open (at least ${SIGNAL_MIN}), and in every one the same car at 2 m/s has it shut (a joiner below the traffic's pace is not one the sim's driver would send)`);
    void slow;
  }

  console.log("  26.10 THE ENTITLED ARE THE TARGET LANE'S CARS LEVEL WITH OR BEHIND");
  {
    let seen = 0, notEntitledAtNode = 0, differ = 0;
    for (const x of AP) {
      const rs = frozenA(x), got = new Set(entitledAtGo(AM, rs.me, rs.world));
      const L = rs.world.course.at[rs.me.k].layout, want = new Set(atNode(rs.world, rs.world.actors, rs.me.k ?? 0).filter((a) => a.id !== rs.me.id && !a.shadow && !a.player && a.route != null && owedTo(rs, a)).map((a) => a.id));
      const everyone = atNode(rs.world, rs.world.actors, rs.me.k ?? 0).filter((a) => a.id !== rs.me.id && !a.shadow && !a.player && a.route != null);
      seen++;
      if (everyone.length > want.size) notEntitledAtNode++;
      if (got.size !== want.size || [...got].some((id) => !want.has(id))) differ++;
    }
    check(seen >= SIGNAL_MIN && notEntitledAtNode >= SIGNAL_MIN, `EXPOSURE: ${notEntitledAtNode} of ${seen} freezes have cars at the node who are NOT entitled (ahead of the player, or in another lane), so "everyone at the node" would be a different answer [M, this run]`);
    check(differ === 0, "round.js's entitled set at GO equals the check's own (a car of the lane one to the left of the acceleration lane, level with or behind) in every one");
  }

  console.log("  26.11 THE ORACLE IS NEVER MARKED ON THE ACCELERATION LANE; THE EAGER AND THE EARLY ARE MARKED BY REACTION ONLY");
  {
    const oracleRuns = AP.map((x) => ({ x, r: driveMerge(AM, x.seed, AM.cars, mergeOracle) }));
    const bad = oracleRuns.filter((e) => !e.r || e.r.verdict.stars !== 3 || e.r.verdict.faults.length || e.r.verdict.made !== "right" || e.r.rs.end?.why !== "through" || e.r.verdict.notes.length);
    check(oracleRuns.length >= SIGNAL_MIN, `EXPOSURE: the oracle drove ${oracleRuns.length} accel-merge seeds (at least ${SIGNAL_MIN})`);
    check(bad.length === 0, `the oracle (the indicator at the freeze, the thumb to the limit, MERGE at the first opening once the indicator has been on 2 s) goes through with 3 stars, no fault and no note in every one${bad.length ? ` -- not ${bad.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    const leads = oracleRuns.filter((e) => e.r).map((e) => e.r.rs.decision.lead);
    check(leads.length >= SIGNAL_MIN && leads.every((l) => l != null && l >= 2 - 1e-6), `EXPOSURE: every oracle run made its move with the indicator on 2 s or more (${stat(leads.filter((l) => l != null))} s [M, this run])`);
    const nowRuns = oracleRuns.filter((e) => e.x.pool === "now" && e.r), waitRuns = oracleRuns.filter((e) => e.x.pool === "wait" && e.r);
    const opensAt = (e) => (e.r.T.first ? e.r.T.first.from - e.r.rs.decision.decideAt : null);
    check(nowRuns.length >= SIGNAL_MIN, `EXPOSURE: ${nowRuns.length} now seeds read (at least ${SIGNAL_MIN}); ${waitRuns.length} wait seeds read`);
    const badNow = nowRuns.filter((e) => e.r.T.freezeOpen !== true), badWait = waitRuns.filter((e) => e.r.T.freezeOpen !== false || opensAt(e) == null || opensAt(e) < 1.0 - 1e-6 || opensAt(e) > 10.0 + 1e-6);
    check(badNow.length === 0, `every now seed has the way open at the freeze, by the check's own reading${badNow.length ? ` -- not ${badNow.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    check(badWait.length === 0, `every wait seed has the way shut at the freeze and its first opening 1.0 to 10.0 s into the wait${badWait.length ? ` -- not ${badWait.slice(0, 5).map((e) => `${tag(e.x)}@${opensAt(e)?.toFixed(1)}`).join(" ")}` : ""}`);

    /* THE EAGER AND THE EARLY, read by the check's own rule (reaction-read.mjs, with its merge branch of owedTo): MERGE at once, and at fixed offsets after the freeze with the indicator on from the freeze. */
    const eagerR = AP.map((x) => ({ x, R: readReactions(AM, x.seed, AM.cars, mergeEager) })).filter((e) => e.R);
    const offR = AP.map((x) => ({ x, R: readReactions(AM, x.seed, AM.cars, () => mergeAfter(2.0)) })).filter((e) => e.R);
    const lateR = AP.map((x) => ({ x, R: readReactions(AM, x.seed, AM.cars, () => mergeAfter(3.5)) })).filter((e) => e.R);
    const runs = [...eagerR, ...offR, ...lateR];
    const shutAt = (e) => (e.R.r.T.goOpen !== undefined ? e.R.r.T.goOpen === false : e.R.r.T.freezeOpen === false);
    const fids = (e) => ids(e.R.r.verdict);
    console.log(`        ${runs.length} runs read: MERGE at once over the ${eagerR.length} pooled seeds, and at +2.0 s and +3.5 s over ${offR.length} and ${lateR.length} [M, this run]`);
    const clean = runs.filter((e) => shutAt(e) && e.R.reacted.size === 0 && e.R.r.rs.end?.why === "through" && !fids(e).some((f) => f === "collision" || f === "struckPerson" || f === "ranOutOfLane"));
    console.log(`        ${clean.length} MERGEs into a shut way that no entitled driver reacted to; ${runs.filter((e) => e.R.reacted.size > 0).length} where one reacted; ${runs.filter((e) => [...e.R.slowedElse].some((id) => !e.R.reacted.has(id))).length} where one slowed for something other than the player [M, this run]`);
    if (clean.length >= 3) {
      const wrongClean = clean.filter((e) => fids(e).includes("failedToYield") || fids(e).includes("forcedBrake"));
      check(wrongClean.length === 0, `EXPOSURE ${clean.length}: none of the MERGEs into a shut way that nobody answered has failedToYield or forcedBrake${wrongClean.length ? ` -- not ${wrongClean.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    } else console.log(`        CANNOT TELL (not a pass): fewer than 3 MERGEs into a shut way went unanswered, so "a gap nobody answers is not a failure to yield" has no case on this map`);
    const reacting = runs.filter((e) => e.R.reacted.size > 0);
    if (reacting.length >= 3) {
      const noAttr = reacting.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
      check(noAttr.length === 0, `EXPOSURE ${reacting.length}: each MERGE an entitled driver reacted to gets failedToYield, attributed to exactly the drivers the check read reacting${noAttr.length ? ` -- not ${noAttr.slice(0, 5).map((e) => `${tag(e.x)} read ${[...e.R.reacted]} gave ${[...bys(e.R.r, "failedToYield")]}`).join("; ")}` : ""}`);
    } else console.log(`        CANNOT TELL (not a pass): fewer than 3 MERGEs were answered by an entitled driver, so "a reaction is a failure to yield" has no case on this map`);
    const extra = runs.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
    check(runs.length >= 3 * SIGNAL_MIN && extra.length === 0, `failedToYield is raised by no driver the check did not read reacting, in all ${runs.length} runs (at least ${3 * SIGNAL_MIN} read)${extra.length ? ` -- not ${extra.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    const elseRuns = runs.filter((e) => [...e.R.slowedElse].some((id) => !e.R.reacted.has(id)));
    if (elseRuns.length >= 1) check(elseRuns.every((e) => [...e.R.slowedElse].filter((id) => !e.R.reacted.has(id)).every((id) => !bys(e.R.r, "failedToYield").has(id) && !bys(e.R.r, "forcedBrake").has(id))), `EXPOSURE ${elseRuns.length} runs: none of the drivers who slowed for something other than the player has failedToYield or forcedBrake`);
    else console.log(`        CANNOT TELL (not a pass): no accel-merge run has an entitled driver slowing for something other than the player (0 of ${runs.length} runs [M, this run])`);
  }

  console.log("  26.11b A CUT-IN, CONSTRUCTED: THE TARGET LANE'S CAR PUT 6 m BEHIND THE PLAYER AND CLOSING");
  {
    /* No pooled seed has an entitled driver react (0 of the 111 runs of 26.11 [M, this run]: the sim's merge gap, which the oracle waits for and the others take too, leaves the follower room). The reaction
       path is held on a constructed case: at the freeze the nearest target-lane car is moved to a bumper gap of 6 m behind the player (as it is, that is in the intersection: the player has only just cleared the box)'s tail (its remaining distance to the seam = the player's + the two
       half-lengths + 6 m) and 4 m/s faster than the player, and the player merges at once. [invented: 6 m and 4 m/s, a gap no sound driver takes.] */
    const cut = (rs) => {
      const L = rs.world.course.at[rs.me.k].layout, p = L.paths[rs.me.route], leg = L.legs[p.to], toLeg = L.legAt(leg.base, leg.pos - 1);
      const near = rs.world.actors.filter((a) => a.route != null && !a.shadow && !a.player && (a.k ?? 0) === rs.me.k && L.paths[a.route]?.to === toLeg).sort((a, b) => Math.abs((L.paths[a.route].length - a.s) - (p.length - rs.me.s)) - Math.abs((L.paths[b.route].length - b.s) - (p.length - rs.me.s)))[0];
      if (!near) return null;
      const q = L.paths[near.route], s = q.length - ((p.length - rs.me.s) + 4.5 + 6);
      if (s < q.stopAt + 1) return null;
      return { car: near.id, rs: { ...rs, world: { ...rs.world, actors: rs.world.actors.map((a) => (a.id === near.id ? { ...a, s, v: rs.me.v + 4, lc: null } : a)) } } };
    };
    const built = AP.map((x) => ({ x, c: cut(frozenA(x)) })).filter((e) => e.c);
    const rr = built.map((e) => ({ ...e, R: readReactions(AM, e.x.seed, AM.cars, mergeEager, { from: e.c.rs }) })).filter((e) => e.R);
    const reacted = rr.filter((e) => e.R.reacted.size > 0);
    console.log(`        ${built.length} cut-ins built over ${AP.length} pooled seeds, ${reacted.length} answered by an entitled driver (${[...new Set(reacted.flatMap((e) => [...e.R.reacted]))].length} drivers), ${rr.filter((e) => e.R.harsh.size > 0).length} hard [M, this run]`);
    check(built.length >= SIGNAL_MIN && rr.every((e) => e.R.entitled.includes(e.c.car)), `EXPOSURE: ${built.length} cut-ins built (at least ${SIGNAL_MIN}), and in each the moved car is one the check reads as entitled (owed the way at the MERGE)`);
    check(reacted.length >= SIGNAL_MIN, `EXPOSURE: ${reacted.length} cut-ins were answered by an entitled driver, by the check's own reading (at least ${SIGNAL_MIN})`);
    const noAttr = rr.filter((e) => !same(bys(e.R.r, "failedToYield"), e.R.reacted));
    check(noAttr.length === 0, `each gets failedToYield attributed to exactly the drivers the check read reacting, and nobody else, in all ${rr.length}${noAttr.length ? ` -- not ${noAttr.slice(0, 5).map((e) => `${tag(e.x)} read ${[...e.R.reacted]} gave ${[...bys(e.R.r, "failedToYield")]}`).join("; ")}` : ""}`);
    const hard = rr.filter((e) => e.R.harsh.size > 0);
    check(rr.every((e) => same(bys(e.R.r, "forcedBrake"), e.R.harsh)), `forcedBrake is raised for exactly the drivers the check read braking past the sim's harsh threshold (${hard.length} runs with one)`);
  }

  console.log("  26.12 THE SIGNAL: 2 s OR MORE IS NOT LATE, UNDER 2 s IS, NONE IS NOT SIGNALLING; THE LANE'S END IS ranOutOfLane");
  {
    /* THE CHECK'S OWN CLOCK: the tick the indicator lamp first shows on the car (me.signal "left" after the freeze) and the tick MERGE was tapped, both read from the ticks themselves, against the spec's 2 s restated here. */
    const leadOf = (seed, go, sig) => {
      let lampAt = null, goTick = null;
      const r = driveMerge(AM, seed, AM.cars, () => mergeAfter(go, { signal: sig }), { onTick: (b, a) => { if (lampAt == null && a.me.signal === "left" && a.me.s > a.world.course.at[a.me.k].layout.paths[a.me.route].clearAt) lampAt = a.world.t; if (goTick == null && a.decision.mergeAt != null) goTick = a.decision.mergeAt; } });
      return r && { r, lampAt, goTick, lead: lampAt != null && goTick != null ? goTick - lampAt : null, f: ids(r.verdict) };
    };
    const seeds = AP.slice(0, 6).map((x) => x.seed);
    const ok2 = seeds.map((s) => leadOf(s, 2.5, 0)).filter(Boolean), ok2b = seeds.map((s) => leadOf(s, 2.05, 0)).filter(Boolean), under = seeds.map((s) => leadOf(s, 1.0, 0)).filter(Boolean), under2 = seeds.map((s) => leadOf(s, 2.0, 1.0)).filter(Boolean);
    const eagerNo = seeds.map((s) => { const r = driveMerge(AM, s, AM.cars, mergeEager); return r && { r, f: ids(r.verdict) }; }).filter(Boolean);
    console.log(`        leads read by the check from the lamp [M, this run]: 2.5 s run ${stat(ok2.map((e) => e.lead))}; 2.05 s run ${stat(ok2b.map((e) => e.lead))}; 1.0 s run ${stat(under.map((e) => e.lead))}; 1.0 s via a late tap ${stat(under2.map((e) => e.lead))}`);
    check(ok2.length >= 3 && ok2.every((e) => e.lead != null && e.lead >= 2 - 1e-6 && e.r.rs.decision.mergeAt != null), `EXPOSURE: ${ok2.length} merges made with the indicator on 2.5 s (the check's lamp clock: ${stat(ok2.map((e) => e.lead))} s)`);
    check(ok2.every((e) => !e.f.includes("lateSignal") && !e.f.includes("noSignal")) && ok2b.every((e) => e.lead >= 2 - 1e-6 && !e.f.includes("lateSignal") && !e.f.includes("noSignal")), "a merge with the indicator on for 2 s or more is neither lateSignal nor noSignal (the 2.5 s and the 2.05 s runs)");
    check(under.length >= 3 && under.every((e) => e.lead != null && e.lead < 2 - 1e-6 && e.lead > 0), `EXPOSURE: ${under.length} merges made with the indicator on under 2 s (the check's lamp clock: ${stat(under.map((e) => e.lead))} s)`);
    check(under.every((e) => e.f.includes("lateSignal") && !e.f.includes("noSignal")) && under2.every((e) => e.lead < 2 - 1e-6 ? e.f.includes("lateSignal") : true), "a merge with the indicator on for under 2 s is lateSignal and not noSignal (a 1.0 s lead from the freeze, and from a late tap)");
    check(eagerNo.length >= 3 && eagerNo.every((e) => e.r.rs.decision.mergeAt != null && e.r.rs.decision.lead == null && e.f.includes("noSignal") && !e.f.includes("lateSignal")), `MERGE with no indicator at all is noSignal and not lateSignal, in all ${eagerNo.length} runs (MERGE before SIGNAL moves at once, and the indicator never came on)`);
    /* THE LANE'S END. "Never press MERGE": the sim forces the car onto the road at the end of the taper (drive.js laneChange: past `accelEnd - 1` the car is re-based into the curb lane) and that tick is ranOutOfLane. */
    const nev = AP.slice(0, 12).map((x) => ({ x, r: driveMerge(AM, x.seed, AM.cars, mergeNever) }));
    const ran = nev.filter((e) => e.r.rs.decision.ranOutAt != null);
    console.log(`        never pressing MERGE, over ${nev.length} seeds [M, this run]: ${ran.length} reach the end of the lane and are forced onto the road; the rest end otherwise: ${JSON.stringify(nev.filter((e) => e.r.rs.decision.ranOutAt == null).map((e) => e.r.rs.end?.why).reduce((m, w) => ({ ...m, [w]: (m[w] ?? 0) + 1 }), {}))}`);
    check(ran.length >= 3, `EXPOSURE: ${ran.length} constructed runs reach the end of the lane unmerged (at least 3), the car's own forcedIn counter up in each`);
    check(ran.every((e) => (e.r.rs.me.forcedIn ?? 0) >= 1 && e.r.rs.decision.mergeAt == null && e.r.verdict.faults.some((f) => f.id === "ranOutOfLane" && f.severity === 5 && f.count === 1) && e.r.verdict.stars === 0), "each is marked ranOutOfLane once, at severity 5, with no MERGE tapped and no stars");
    check(ran.every((e) => e.r.rs.events.filter((ev) => ev.id === "ranOutOfLane").length === 1 && e.r.rs.decision.mergedAt === e.r.rs.decision.ranOutAt), "the forcing is the one event, on the very tick the car leaves the lane (the sim forces it in; it is not stopped)");
    const ranOracle = AP.map((x) => driveMerge(AM, x.seed, AM.cars, mergeOracle)).filter((r) => r && r.rs.decision.ranOutAt != null);
    check(ranOracle.length === 0, `and the oracle is never run out of lane (0 of ${AP.length} pooled seeds: ${ranOracle.length})`);
  }

  console.log("  26.13 THE CONTROLS, ON THE SCREEN AND IN THE ROUND");
  {
    let worst = Infinity, overlap = 0, off = 0;
    const gsrc = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), num = (name) => Number(new RegExp(`${name} = (\\d+)`).exec(gsrc)?.[1]);
    const [BM, BH, BB] = [num("BUTTON_MARGIN"), num("BUTTON_H"), num("BUTTON_FROM_BOTTOM")];
    check(BH >= 88 && BM > 0, `the screen's own button numbers, read from Game.jsx: height ${BH}, margin ${BM}, from the bottom ${BB}`);
    for (const w of [320, 360, 390, 412, 430]) {
      const size = { w, h: 800 }, b = mergeRects(size, BM, BH, BB), rs = Object.values(b);
      for (const r of rs) { worst = Math.min(worst, r.w, r.h); if (r.x < 0 || r.x + r.w > w || r.y < 0 || r.y + r.h > size.h) off++; }
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (rs[i].x < rs[j].x + rs[j].w && rs[j].x < rs[i].x + rs[i].w) overlap++;
    }
    check(Object.keys(mergeRects({ w: 390, h: 800 }, BM, BH, BB)).join() === "signal,merge,speed", "EXPOSURE: three controls: signal, merge, speed");
    check(worst >= 44 && off === 0 && overlap === 0, `at widths 320 to 430 each control is at least 44 px in both directions (the smallest ${worst.toFixed(0)} px), on the screen, and none overlaps another`);
    /* THE ROUND'S SIDE: SIGNAL at the freeze starts the sim and lights the lamp; the thumb sets a speed and never goes; MERGE is the go; STOP works while waiting. */
    let rs = toDecision(AM, AM.pools.now[0], AM.cars);
    const tapped = signalTap(rs);
    check(rs.phase === "frozen" && tapped.phase === "waiting" && tapped.decision.blinker === true && signalTap(tapped) === tapped, "SIGNAL at the freeze lets the sim run, sets the indicator once, and a second tap changes nothing");
    const aimed = setTarget(rs, 0.5 * LIMIT);
    check(aimed.phase === "waiting" && aimed.target === 0.5 * LIMIT && aimed.decision.goAt == null, "the thumb sets the speed and never goes: the sim runs and MERGE is still to come");
    const gone = release(tapped);
    check(gone.phase === "gone" && gone.decision.mergeAt === gone.world.t && gone.react.entitled.length >= 0 && gone.target === tapped.target, "MERGE is the go: it records the moment, fixes who is entitled, and keeps the thumb's speed");
    check(stopNow(aimed).stop === true && stopNow(aimed).target === 0 && stopNow(rs) === rs, "STOP works while waiting (the speed pad's tap) and does nothing at the freeze");
    check(/signalTap\(rs\)/.test(gsrc) && /mergeNow\(\)/.test(gsrc) && /mergeButtons\(size\)/.test(gsrc) && /mergeRects\(box, BUTTON_MARGIN, BUTTON_H, BUTTON_FROM_BOTTOM\)/.test(gsrc) && /"Signal"/.test(gsrc) && /"Merge"/.test(gsrc), "Game.jsx draws Signal and Merge (REVISED 28 December, the words as the menu says them) and calls signalTap and release for them (source text)");
  }  } // RETIRED_ACCEL
}

console.log("\n27. THREE LEVELS AND VARIETY (WORK-game-slice15; Jay: \"More variety, most of the intersections look exactly the same and play very simple. Maybe build out the 3 levels of difficulty\")");
await levelChecks(check);

console.log("\n28. A REACTION IS A FAULT ONLY IF YOU ENTERED THEIR PATH, AND THE TIME RULER (WORK-game-slice17; Jay, 2 December)");
await slice17Checks(check, { eagerRead });
console.log("\n29. DAY OR NIGHT, THE HEADLIGHT ON EVERY VEHICLE, THE LIGHT CUT BY OTHER VEHICLES, THE 3D SHADOW ON THE ROAD (WORK-game-slice24; Jay, 4 December)");
await slice24Checks(check);

console.log(`\n${failed === 0 ? "ALL PASSED" : `${failed} FAILED`}`);
process.exit(failed ? 1 : 0);
void REACTION_FLOOR; void tracker;
