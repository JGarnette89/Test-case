/* =====================================================================
   THE SEED POOLS (WORK-game-slice2 section 5; GAME.md rule 1: never author
   the answer). For each round type, each seed 1-200 at each car count:
   build the decision point (round.js toDecision), watch the road from the
   freeze with the way held for PROBE_FOR seconds, and sort the seed into a
   POOL by what the freeze shows:

     now   open at the freeze, and that opening lasts at least NOW_LONG s
           (going at once is right);
     wait  shut at the freeze, and the FIRST opening (a stretch of at least
           REACTION_FLOOR) begins between WAIT_FROM and WAIT_TO s of waiting
           and lasts at least WAIT_LONG s (waiting is right, and then going);

   and rejected when the point is not reached, an opening is shorter than
   that, nothing opens in time, or the ORACLE fails. THE ORACLE holds until
   the first opening plus REACTION_FLOOR and goes: it must end through,
   make the task, and earn 3 stars with no fault. A seed it cannot pass
   cleanly is not a fair round.

   THE OPENINGS ARE READ HERE BY openTo, tick by tick (tools/lib/round-drive
   tracker), never from the round's own record.

   usage: node tools/measure/round-seeds.mjs [typeId ...] [--cars=4,8,12] [--seeds=200] [--json]
   ===================================================================== */
import { TYPES as PLAIN_TYPES, SIGNAL_TYPES, MERGE_TYPES } from "../../src/game/rounds.js";
const TYPES = [...PLAIN_TYPES, ...SIGNAL_TYPES, ...MERGE_TYPES];   // slice 11: the two traffic-light types are searched exactly as the plain ones
import { toDecision, press, roundTick, signalTap, setTarget, LIMIT } from "../../src/game/round.js";
import { driveDecision, driveMerge, oracle, mergeOracle, tracker } from "../lib/round-drive.mjs";
import { hazardRun } from "../lib/hazard-drive.mjs";
import { REACTION_FLOOR } from "../../src/core/perception.js";
import { difficultyOf, inputsOf } from "../../src/game/difficulty.js";

export const NOW_LONG = 2.0;     // s [invented, the spec's]
export const WAIT_LONG = 1.5;    // s [invented, the spec's]
export const WAIT_FROM = 1.0;    // s [invented, the spec's]
export const WAIT_TO = 10.0;     // s [invented, the spec's]
export const PROBE_FOR = 12;     // s held, to see WAIT_TO plus WAIT_LONG [instrument]
const EPS = 1e-6;

/* Hold the car at the freeze and read the road for PROBE_FOR s. Returns the tracker and the freeze time, or null with no decision point. */
export function probe(type, cars, seed) {
  let rs = toDecision(type, seed, cars);
  if (!rs) return null;
  const T = tracker(), t0 = rs.decision.decideAt;
  /* A MERGE ROUND (slice 14b) is probed as the oracle drives it before the move: the indicator on and the thumb to the limit (the openings depend on the player's own speed, which
     the sim's gap test reads), the move itself never made. */
  rs = type.accel ? setTarget(signalTap(rs), LIMIT) : press(rs);
  T.see(rs);
  while (rs.world.t - t0 < PROBE_FOR && !rs.end) { rs = roundTick(rs); T.see(rs); }
  return { T, t0, tEnd: rs.world.t, ended: rs.end?.why ?? null };
}

/* One seed: its pool or its reason for none. */
export function classify(type, cars, seed) {
  const p = probe(type, cars, seed);
  if (!p) return { seed, pool: null, reason: "noPoint" };
  const { T, t0, tEnd } = p;
  const len = (s) => (s.to ?? tEnd) - s.from;
  let pool, reason = null, opens = null, lasts = null;
  if (T.freezeOpen) {
    const s0 = T.stretches[0];
    lasts = len(s0);
    if (lasts + EPS >= NOW_LONG) pool = "now"; else reason = "shortOpening";
  } else {
    const first = T.stretches.find((s) => len(s) >= REACTION_FLOOR - EPS);
    if (!first) reason = "nothingOpens";
    else {
      opens = first.from - t0; lasts = len(first);
      if (opens < WAIT_FROM - EPS) reason = "opensTooSoon";
      else if (opens > WAIT_TO + EPS) reason = "nothingOpens";
      else if (lasts + EPS < WAIT_LONG) reason = "shortOpening";
      else pool = "wait";
    }
  }
  if (!pool) return { seed, pool: null, reason };
  /* THE ORACLE. */
  const r = type.accel ? driveMerge(type, seed, cars, mergeOracle) : driveDecision(type, seed, cars, oracle);
  const v = r.verdict, ok = r.rs.end?.why === "through" && v.made === type.task && v.stars === 3 && v.faults.length === 0;
  if (!ok) return { seed, pool: null, reason: "oracleFails", forced: v.faults.some((f) => f.id === "forcedBrake"), wouldBe: pool, detail: `${r.rs.end?.why} ${v.stars}* [${v.faults.map((f) => f.id)}]` };
  return { seed, pool, opens, lasts, held: r.rs.decision.goAt - r.rs.decision.decideAt, difficulty: difficultyOf(r.rs), inputs: inputsOf(r.rs) };   // slice 15: the measured difficulty of the oracle's own run
}

/* A type at a car count over seeds 1..n. */
export function sweep(type, cars, n, onSeed = null) {
  const rows = [];
  for (let seed = 1; seed <= n; seed++) { const row = classify(type, cars, seed); rows.push(row); if (onSeed) onSeed(row); }
  const why = {};
  for (const r of rows) if (!r.pool) why[r.reason] = (why[r.reason] ?? 0) + 1;
  const forced = rows.filter((r) => r.forced).length;   // slice 5: the oracle's seeds that now fail ONLY for a forcedBrake among their faults (a count, not a reason)
  if (forced) why.oracleForcedBrake = forced;
  return { cars, rows, now: rows.filter((r) => r.pool === "now").map((r) => r.seed), wait: rows.filter((r) => r.pool === "wait").map((r) => r.seed), why };
}

/* THE HAZARD SEEDS (slice 8; GAME.md rule 1: chosen by measurement). On the type's hazard map (rounds.js: a crosswalk on the exit leg, people by round.js
   HAZARD_RISK), the oracle's drive with NO stop, and again with a STOP at REACTION_FLOOR + HAZARD_LAG after the person steps off. A seed is a HAZARD seed when
   - a person who was in the world before the player's GO steps onto the player's path after its stop line and before the round ends [the spec's];
   - the oracle WITH the stop strikes nobody and comes to rest short of them [the spec's];
   - (mine, so the hazard is not decoration) the oracle with NO stop strikes them or comes within DANGER_M of them [invented, the spec's check 3 stated as a criterion].
   Otherwise it is a plain seed, and the reason is kept. */
export const HAZARD_LAG = 0.5;   // s, on top of REACTION_FLOOR, between a person stepping off and the oracle's STOP [invented, the spec's]
export const DANGER_M = 1;       // m: "comes within 1 m of them" [invented, the spec's]
export function classifyHazard(type, cars, seed) {
  const free = hazardRun(type, seed, cars);
  if (!free) return { seed, pool: null, reason: "noPoint" };
  if (!free.step) return { seed, pool: null, reason: "nobodyStepped" };
  if (!free.step.preGo) return { seed, pool: null, reason: "personNotThereAtGo" };
  const danger = free.struck || free.minGap <= DANGER_M + EPS;
  const stop = hazardRun(type, seed, cars, { stopAfter: REACTION_FLOOR + HAZARD_LAG });
  if (!stop?.step || stop.step.id !== free.step.id) return { seed, pool: null, reason: "stopRunDiffers" };
  if (stop.struck || !stop.restShort) return { seed, pool: null, reason: stop.struck ? "stopStillStrikes" : "stopNotShort", danger };
  if (!danger) return { seed, pool: null, reason: "notDangerous", minGap: free.minGap };
  return { seed, pool: "hazard", danger, minGap: free.minGap, struck: free.struck, step: free.step.t - free.goAt, manner: free.step.manner };
}

const args = process.argv.slice(2);
const main = !!process.argv[1] && process.argv[1].endsWith("round-seeds.mjs");
if (main) {
  const ids = args.filter((a) => !a.startsWith("--"));
  const opt = (name, d) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${d}`).split("=")[1];
  const COUNTS = opt("cars", "4,8,12").split(",").map(Number), SEEDS = Number(opt("seeds", 200)), FROM = Number(opt("from", 1));   // --from: the first seed of a --hazard search, so a long search can be split across processes (slice 9)
  if (args.includes("--hazard")) {
    for (const type of PLAIN_TYPES.filter((t) => !ids.length || ids.includes(t.id))) {
      const ht = type.hazardType, rows = [], why = {};
      for (let seed = FROM; seed <= SEEDS; seed++) { const r = classifyHazard(ht, ht.cars, seed); rows.push(r); if (!r.pool) why[r.reason] = (why[r.reason] ?? 0) + 1; }
      const pool = rows.filter((r) => r.pool === "hazard");
      console.log(`${ht.id.padEnd(26)} cars ${ht.cars}: hazard ${pool.length} of ${SEEDS}, rejected ${JSON.stringify(why)}; strikes under no stop ${pool.filter((r) => r.struck).length}`);
      console.log(`  HAZARDS ${JSON.stringify({ id: type.id, cars: ht.cars, seeds: pool.map((r) => r.seed) })}`);
    }
    process.exit(0);
  }
  for (const type of TYPES.filter((t) => !ids.length || ids.includes(t.id))) {
    const table = [];
    for (const cars of COUNTS) {
      const s = sweep(type, cars, SEEDS);
      console.log(`${type.id.padEnd(18)} cars ${String(cars).padStart(2)}: now ${String(s.now.length).padStart(3)}  wait ${String(s.wait.length).padStart(3)}  rejected ${JSON.stringify(s.why)}`);
      table.push(s);
    }
    const best = table.slice().sort((a, b) => b.now.length + b.wait.length - (a.now.length + a.wait.length) || a.cars - b.cars)[0];
    const hold = best.rows.filter((r) => r.pool === "wait").map((r) => r.held).sort((a, b) => a - b);
    console.log(`  CHOSEN ${type.id}: cars ${best.cars}, now ${best.now.length}, wait ${best.wait.length}; oracle hold in wait seeds min ${hold[0]?.toFixed(2)} median ${hold[hold.length >> 1]?.toFixed(2)} max ${hold[hold.length - 1]?.toFixed(2)} [M]`);
    console.log(`  POOL ${JSON.stringify({ id: type.id, cars: best.cars, now: best.now, wait: best.wait })}`);
  }
}
