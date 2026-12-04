/* =====================================================================
   VERIFY-ROUNDS SECTION 27 (WORK-game-slice15): THREE LEVELS AND VARIETY. The body is here so it can be run alone (tools/scratch drivers, the sabotages) and is called by
   tools/verify-rounds.mjs. `check(ok, msg)` is the caller's. Every negative assertion carries its own line saying the case arose.

   27.1 difficultyOf is monotone in each input, on stated inputs.
   27.2 the bands hold: each sampled pooled seed, re-run by the oracle, measures in its level's band; the median rises Easy < Medium < Hard for every type with all three.
   27.3 harder is harder for a player: the eager policy is faulted at least as often at Hard as at Easy, and more overall; the oracle is never marked.
   27.4 variety: at least 3 visibly different variants per type across the levels, the roads' angles in range, buildings that load; no variant twice in a row in 80 sets per level.
   27.5 the level choice: drawn sets take every round from the level's pools, and the choice survives a reload through storage.
   ===================================================================== */
import { readFileSync } from "node:fs";
import { LEVELS, EDGES, levelOf, scoreOf, difficultyOf, inputsOf, W_STREAMS, W_HIDDEN, W_WINDOW, W_CLOSING, W_PEOPLE, WINDOW_REF } from "../../src/game/difficulty.js";
import { LEVEL_POOLS, LEVEL_POOL_REPORTS } from "../../src/game/level-pools.js";
import { drawLevelSet, levelPoolsOf } from "../../src/game/levelset.js";
import { VARIANTS, variantsOf, FAMILY_OF, FAMILIES } from "../../src/game/levels.js";
import { TYPES, SIGNAL_TYPES, MERGE_TYPES, SIGNAL_MIN, SET_SIZE } from "../../src/game/rounds.js";
import { HIGHWAY_POOLS, HIGHWAY_MERGE_POOLS } from "../../src/game/highway.js";
import { loadMap } from "../../src/map/load.js";
import { readJSON, writeJSON } from "../../src/storage.js";
import { driveDecision, driveMerge, oracle, eager, mergeOracle, mergeEager } from "./round-drive.mjs";

const ALL_TYPES = [...TYPES, ...SIGNAL_TYPES, ...MERGE_TYPES];
const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
const SAMPLE = 3;   // seeds per type x level x pool kind, re-run for 27.2 and 27.3 [invented: the sample's size, so the section stays minutes and not hours]

export async function levelChecks(check, { sample = SAMPLE } = {}) {
  /* The sample: per type and level, the first SAMPLE entries of each pool kind (the pools are round-robin across variants, so the first entries are on different variants). */
  const entries = [];
  for (const t of ALL_TYPES) for (const level of LEVELS) { const P = levelPoolsOf(t.id, level); for (const pool of ["now", "wait"]) P[pool].slice(0, sample).forEach(([vi, seed]) => entries.push({ t, level, pool, vi, seed, type: variantsOf(t.id)[vi] })); }
  const runOf = (type, seed, make) => (type.accel ? driveMerge(type, seed, type.cars, make) : driveDecision(type, seed, type.cars, make));
  const runs = entries.map((e) => ({ e, o: runOf(e.type, e.seed, e.type.accel ? mergeOracle : oracle), g: runOf(e.type, e.seed, e.type.accel ? mergeEager : eager) }));

  /* ---- 27.1 */
  console.log("  27.1 difficultyOf IS MONOTONE IN EACH INPUT (stated inputs)");
  {
    const base = { streams: 2, hidden: 1, window: 3, closing: 6, people: 1 };
    let pairs = 0, strict = 0, lowered = 0;
    const grid = { streams: [0, 1, 2, 3, 5], hidden: [0, 1, 2, 4], window: [6, 4.5, 3, 1.5, 0.5, 0], closing: [0, 3, 6, 9, 14], people: [0, 1, 2, 3] };
    for (const [k, xs] of Object.entries(grid)) {
      /* window runs from long to short: each step makes the input HARDER, so the score must not fall; the others run from low to high. */
      for (let i = 1; i < xs.length; i++) {
        const lo = scoreOf({ ...base, [k]: xs[i - 1] }), hi = scoreOf({ ...base, [k]: xs[i] });
        pairs++; if (hi > lo + 1e-9) strict++; if (hi < lo - 1e-9) lowered++;
      }
    }
    check(pairs === 5 - 1 + 4 - 1 + 6 - 1 + 5 - 1 + 4 - 1 && strict >= pairs - 2, `EXPOSURE: ${pairs} stated steps, ${strict} of them strictly raise the score (a window of 6 s or over is the one reference, so a step inside it is flat)`);
    check(lowered === 0, `no step of one more stream, one more hidden car, a shorter window, a faster closing speed or one more person ever LOWERS the score (${lowered} of ${pairs} did)`);
    check(scoreOf({ streams: 0, hidden: 0, window: WINDOW_REF, closing: 0, people: 0 }) === 0, "an empty road with a long opening scores 0, the floor");
    check(Math.abs(scoreOf({ ...base, hidden: 2 }) - scoreOf(base) - W_HIDDEN) < 1e-9 && Math.abs(scoreOf({ ...base, streams: 3 }) - scoreOf(base) - W_STREAMS) < 1e-9 && Math.abs(scoreOf({ ...base, people: 2 }) - scoreOf(base) - W_PEOPLE) < 1e-9 && Math.abs(scoreOf({ ...base, closing: 7 }) - scoreOf(base) - W_CLOSING) < 1e-9, `the weights, restated here: a hidden car adds ${W_HIDDEN}, a stream ${W_STREAMS}, a person ${W_PEOPLE}, a m/s of closing ${W_CLOSING} [invented, for Jay]`);
    check(Math.abs(scoreOf({ ...base, window: 0 }) - scoreOf({ ...base, window: WINDOW_REF }) - W_WINDOW) < 1e-9, `an opening of no length adds ${W_WINDOW} over a long one [invented, for Jay]`);
    check(EDGES.length === 2 && EDGES[0] < EDGES[1] && levelOf(EDGES[0] - 0.01) === "easy" && levelOf(EDGES[0]) === "medium" && levelOf(EDGES[1] - 0.01) === "medium" && levelOf(EDGES[1]) === "hard" && levelOf(0) === "easy" && levelOf(99) === "hard", `the bands: Easy below ${EDGES[0]}, Medium from ${EDGES[0]} below ${EDGES[1]}, Hard from ${EDGES[1]} [invented, for Jay, set from the search's spread]`);
    /* THE SAME PROPERTY ON A REAL RUN, through difficultyOf itself: a finished wait round of the sample, with the two inputs a record can be given (the closing speed at GO, the first opening) changed. */
    const real = runs.find((r) => r.e.pool === "wait" && !r.e.type.accel)?.o.rs;
    check(!!real && difficultyOf(real) != null, "EXPOSURE: a finished wait round of the sample to change the inputs of");
    const withClosing = (c) => ({ ...real, decision: { ...real.decision, closeAtGo: c } }), withWindow = (w) => ({ ...real, decision: { ...real.decision, openings: [{ from: real.decision.decideAt, to: real.decision.decideAt + w }] } });
    const climb = (xs, make) => { const ds = xs.map((x) => difficultyOf(make(x))); return { lowered: ds.some((d, i) => i && d < ds[i - 1] - 1e-9), raised: ds.some((d, i) => i && d > ds[i - 1] + 1e-9), ds }; };
    const cl = climb([0, 3, 6, 9, 14], withClosing), wi = climb([8, 4, 2, 1, 0.5], withWindow);
    check(cl.raised && wi.raised, `EXPOSURE: on the real run a faster closing speed (${cl.ds.map((d) => d.toFixed(2)).join(", ")}) and a shorter opening (${wi.ds.map((d) => d.toFixed(2)).join(", ")}) each RAISE difficultyOf [M, this run]`);
    check(!cl.lowered && !wi.lowered, "on the real run, no faster closing speed and no shorter opening ever lowers difficultyOf");
  }

  console.log(`  27.2 THE BANDS HOLD (a sample of ${entries.length}: the first ${sample} of each pool of each type at each level, re-run by the oracle)`);
  {
    check(entries.length >= 3 * ALL_TYPES.length && runs.every((r) => r.o && r.g), `EXPOSURE: ${entries.length} sampled entries, every one builds a decision point and runs`);
    const rows = runs.map((r) => ({ ...r, d: difficultyOf(r.o.rs) }));
    check(rows.every((r) => r.d != null), "every sampled run has a measured difficulty");
    const off = rows.filter((r) => levelOf(r.d) !== r.e.level);
    check(off.length === 0, `every sampled entry's measured difficulty lies in its level's band (${off.length} of ${rows.length} outside${off.length ? `: ${off.slice(0, 4).map((r) => `${r.e.t.id}/${r.e.level}#${r.e.seed} ${r.d.toFixed(2)}`).join(" ")}` : ""}) [M, this run]`);
    const byLevel = Object.fromEntries(LEVELS.map((L) => [L, rows.filter((r) => r.e.level === L).map((r) => r.d)]));
    console.log(`        measured difficulty, sampled: ${LEVELS.map((L) => `${L} n ${byLevel[L].length} median ${median(byLevel[L]).toFixed(2)} (${Math.min(...byLevel[L]).toFixed(2)} to ${Math.max(...byLevel[L]).toFixed(2)})`).join("; ")} [M, this run]`);
    check(median(byLevel.easy) < median(byLevel.medium) && median(byLevel.medium) < median(byLevel.hard), `over every type, the median rises Easy ${median(byLevel.easy).toFixed(2)} < Medium ${median(byLevel.medium).toFixed(2)} < Hard ${median(byLevel.hard).toFixed(2)} [M, this run]`);
    const full = ALL_TYPES.filter((t) => LEVELS.every((L) => rows.some((r) => r.e.t.id === t.id && r.e.level === L)));
    check(full.length >= 1, `EXPOSURE: ${full.length} of ${ALL_TYPES.length} types have all three levels in the sample${full.length < ALL_TYPES.length ? ` (the rest are named in LEVEL_POOL_REPORTS: ${ALL_TYPES.filter((t) => !full.includes(t)).map((t) => t.id).join(", ")})` : ""}`);
    const bad = full.filter((t) => { const m = LEVELS.map((L) => median(rows.filter((r) => r.e.t.id === t.id && r.e.level === L).map((r) => r.d))); return !(m[0] < m[1] && m[1] < m[2]); });
    check(bad.length === 0, `for every type with all three, the median rises Easy < Medium < Hard${bad.length ? ` -- not ${bad.map((t) => t.id).join(" ")}` : ""} [M, this run]`);
    /* WHAT THE SAMPLE DID NOT EXERCISE, said and not hidden. */
    const has = (k) => rows.filter((r) => (inputsOf(r.o.rs)?.[k] ?? 0) > 0).length;
    console.log(`        inputs seen in the sample: streams>0 in ${has("streams")}, hidden>0 in ${has("hidden")}, closing>0 in ${has("closing")}, people>0 in ${has("people")} of ${rows.length} [M, this run]`);
    check(has("streams") > 0 && has("closing") > 0, "EXPOSURE: the sample has runs with relevant streams and with a closing speed, so the bands are not read from the window alone");
    runs.rows = rows;
  }

  console.log("  27.3 HARDER IS HARDER FOR A PLAYER, NOT ONLY BY LABEL (the same sample, the eager policy and the oracle)");
  {
    const faulted = (L) => runs.filter((r) => r.e.level === L && r.g.verdict.faults.length > 0).length, total = (L) => runs.filter((r) => r.e.level === L).length;
    const f = Object.fromEntries(LEVELS.map((L) => [L, faulted(L)])), n = Object.fromEntries(LEVELS.map((L) => [L, total(L)]));
    console.log(`        EAGER (go at once) faulted: ${LEVELS.map((L) => `${L} ${f[L]} of ${n[L]}`).join(", ")} [M, this run]`);
    check(n.easy >= 12 && n.hard >= 12 && f.easy > 0, `EXPOSURE: at least 12 sampled runs at Easy and at Hard (${n.easy}, ${n.hard}), and the eager policy is faulted at Easy at all (${f.easy}), so a rate can rise`);
    check(f.hard / n.hard >= f.easy / n.easy, `eager is faulted at least as often at Hard (${(f.hard / n.hard).toFixed(2)}) as at Easy (${(f.easy / n.easy).toFixed(2)}) [M, this run]`);
    check(f.hard / n.hard > f.easy / n.easy, `...and more often overall: Hard ${(f.hard / n.hard).toFixed(2)} > Easy ${(f.easy / n.easy).toFixed(2)} [M, this run]`);
    const marked = runs.filter((r) => r.o.verdict.faults.length > 0 || r.o.verdict.stars < 3 || r.o.rs.end?.why !== "through");
    check(runs.length >= 3 * ALL_TYPES.length && runs.every((r) => r.o.rs.end), `EXPOSURE: ${runs.length} oracle runs, every one ended`);
    check(marked.length === 0, `the oracle is never marked at any level (${marked.length} of ${runs.length}${marked.length ? `: ${marked.slice(0, 4).map((r) => `${r.e.t.id}/${r.e.level}#${r.e.seed}`).join(" ")}` : ""} faulted, under 3 stars or not through) [M, this run]`);
  }

  console.log("  27.4 VARIETY (what a player sees, from the map format alone)");
  {
    const loaded = new Map(VARIANTS.map((v) => [`${v.id}/${v.variant}`, { v, m: v.map(), l: loadMap(v.map()) }]));
    const sig = (k) => [k.tilt ?? "-", k.kind ?? "-", k.lanes ?? "-", k.drop ?? "-", !!k.walk, k.props?.[0] ?? "-", k.angle ?? "-"].join("|");
    const rows = [];
    for (const t of ALL_TYPES) {
      const used = new Set();
      for (const L of LEVELS) { const P = levelPoolsOf(t.id, L); for (const [vi] of [...P.now, ...P.wait]) used.add(vi); }
      const vs = variantsOf(t.id), sigs = new Set([...used].map((vi) => sig(vs[vi].knobs)));
      rows.push({ id: t.id, used: used.size, distinct: sigs.size });
    }
    console.log(`        variants that appear in the pools, per type [M, this run]: ${rows.map((r) => `${r.id} ${r.distinct}`).join(", ")}`);
    check(rows.every((r) => r.used >= 1), "EXPOSURE: every type has pooled seeds on at least one variant");
    const few = rows.filter((r) => r.distinct < 3);
    check(few.length === 0, `every type has at least 3 visibly different variants across the levels (angle, kind, lanes, T, crosswalk or buildings differ)${few.length ? ` -- not ${few.map((r) => `${r.id} ${r.distinct}`).join(" ")}` : ""}`);
    const bad = [...loaded.values()].filter(({ l }) => !l.ok);
    check(bad.length === 0, `every variant's map loads (${loaded.size} of them)`);
    /* the roads' angles, from the map data itself: the angle between the player's road (S) and the cross road (W or E) at the middle. */
    const angles = [...loaded.values()].filter(({ v, m }) => ["allWay", "twoWay", "signal", "arterial"].includes(FAMILY_OF[v.id])).map(({ m }) => {
      const S = m.roads.find((r) => r.id === "S").points, E = m.roads.find((r) => r.id === "E").points;
      const a = { x: S[0].x - S[1].x, y: S[0].y - S[1].y }, b = { x: E[0].x - E[1].x, y: E[0].y - E[1].y };
      return (Math.acos((a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y))) * 180) / Math.PI;
    });
    check(angles.some((x) => Math.abs(x - 90) > 5), `EXPOSURE: some crossroads are not square (${new Set(angles.map((x) => x.toFixed(0))).size} distinct angles: ${[...new Set(angles.map((x) => x.toFixed(0)))].sort().join(", ")} degrees) [M, this run]`);
    check(angles.every((x) => x >= 70 - 0.01 && x <= 110 + 0.01), `every crossroads meets at 70 to 110 degrees (${Math.min(...angles).toFixed(1)} to ${Math.max(...angles).toFixed(1)}) [invented range, the spec's]`);
    const drawn = [...loaded.values()].map(({ m, l }) => ({ asked: (m.props ?? []).length, got: (l.props ?? []).length }));
    check(drawn.every((d) => d.asked >= 2 && d.got >= 2), `every variant loads with at least 2 buildings (the fewest ${Math.min(...drawn.map((d) => d.got))} of ${Math.min(...drawn.map((d) => d.asked))} asked) [M, this run]`);
    check(new Set([...loaded.values()].map(({ m }) => m.roads.length)).size >= 2 && [...loaded.values()].some(({ v, m }) => v.knobs.drop && m.roads.length === 3), "a T exists (a variant with three roads) beside crossroads");

    /* NO VARIANT TWICE IN A ROW, over 80 sets at each level. */
    let pairs = 0, sameFamily = 0, twice = 0, sets = 0;
    for (const L of LEVELS) for (let s = 1; s <= 80; s++) {
      const set = drawLevelSet(s * 7919 + 13, L); sets++;
      /* REVISED IN SLICE 23: the sixth and seventh rounds are both highway rounds, which have no map family (undefined === undefined would count them as one family and a repeated variant); the line reads the rounds that have one. The exposure line below is unchanged. */
      for (let i = 1; i < set.length; i++) { pairs++; if (set[i].type.family != null && set[i].type.family === set[i - 1].type.family) { sameFamily++; if (set[i].type.variant === set[i - 1].type.variant) twice++; } }
    }
    check(sets === 240 && sameFamily >= 80, `EXPOSURE: ${sets} sets drawn, ${pairs} neighbouring pairs, ${sameFamily} of them on the same map family (where a variant could repeat) [M, this run]`);
    check(twice === 0, `over 80 sets at each level, no variant appears twice in a row (${twice} of ${sameFamily} same-family neighbours repeated) [M, this run]`);
  }

  console.log("  27.5 THE LEVEL CHOICE");
  {
    const gsrc = readFileSync(new URL("../../src/game/Game.jsx", import.meta.url), "utf8");
    let rounds = 0, wrongLevel = 0, notInPool = 0, short = 0;
    for (const L of LEVELS) for (let s = 1; s <= 40; s++) {
      const set = drawLevelSet(s * 104729 + 5, L);
      if (set.length < SET_SIZE) short++;
      /* REVISED IN SLICE 19: the seventh round is the highway drive, whose seeds are highway.js HIGHWAY_POOLS at the level (not level-pools.js, which holds the intersection types): it is held to the level and its own pool. */
      for (const r of set) { rounds++; if (r.level !== L) wrongLevel++; /* REVISED IN SLICE 23: the sixth is the hand-driven merge (highway.js HIGHWAY_MERGE_POOLS at the level), the seventh the drive; both are highway rounds. */
      if (r.type.highway) { if (!(r.type.mode === "merge" ? HIGHWAY_MERGE_POOLS : HIGHWAY_POOLS)[L].includes(r.seed)) notInPool++; continue; } const P = levelPoolsOf(r.type.id, L)[r.pool]; if (!P.some(([vi, seed]) => seed === r.seed && variantsOf(r.type.id)[vi].variant === r.type.variant)) notInPool++; }
    }
    check(rounds >= 3 * 40 * 4, `EXPOSURE: ${rounds} rounds drawn over 120 sets, ${short} sets shorter than ${SET_SIZE} (a type with no pool at that level, named in LEVEL_POOL_REPORTS)`);
    check(wrongLevel === 0 && notInPool === 0, `every drawn round is from the chosen level's pool for its type, on the variant its seed was found on (${wrongLevel} at another level, ${notInPool} not in the pool) [M, this run]`);
    const a = JSON.stringify(drawLevelSet(31337, "hard").map((r) => [r.type.id, r.type.variant, r.pool, r.seed])), b = JSON.stringify(drawLevelSet(31337, "hard").map((r) => [r.type.id, r.type.variant, r.pool, r.seed]));
    check(a === b && a !== JSON.stringify(drawLevelSet(31337, "easy").map((r) => [r.type.id, r.type.variant, r.pool, r.seed])), "a set is deterministic in its seed and level, and the level changes it");
    /* THE CHOICE SURVIVES A RELOAD: written through src/storage.js, read back by a fresh read. */
    const KEY = /const LEVEL_KEY = "([^"]+)"/.exec(gsrc)?.[1];
    check(!!KEY && /readJSON\(LEVEL_KEY/.test(gsrc) && /writeJSON\(LEVEL_KEY/.test(gsrc) && !/localStorage/.test(gsrc), `the screen reads and writes its level through src/storage.js under "${KEY}" and never touches localStorage`);
    for (const L of LEVELS) { await writeJSON(KEY, L); const back = await readJSON(KEY, "easy"); check(back === L, `the choice "${L}" is read back from storage as "${back}"`); }
    check(await (async () => { await writeJSON(KEY, "hard"); return (await readJSON(KEY, "easy")) === "hard"; })() && (await readJSON("yourturn.no-such-key", "easy")) === "easy", "EXPOSURE: a stored choice differs from the default (hard against easy), and an unset key reads the default");
    check(/LEVELS\.map\(\(L\) =>/.test(gsrc) && /minHeight: 48/.test(gsrc.slice(gsrc.indexOf("btn: {"), gsrc.indexOf("btn: {") + 60)) && /btnGhost: \{ minHeight: 48/.test(gsrc), "the three level buttons are the screen's own buttons, 48 px high (44 or more)");
    check(/LEVEL_NAMES\[cur\.level \?\? level\]/.test(gsrc) && /LEVEL_NAMES\[plan\[0\]\?\.level \?\? level\]/.test(gsrc), "the result card and the set summary name the level");
    check(Object.keys(LEVEL_POOL_REPORTS).every((k) => k.includes("/")) , "LEVEL_POOL_REPORTS keys are type/level");
  }
  void FAMILIES; void SIGNAL_MIN;
}
