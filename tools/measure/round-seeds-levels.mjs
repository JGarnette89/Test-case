/* =====================================================================
   THE LEVEL POOLS (WORK-game-slice15 section 4). For each type x variant (levels.js) the seeds 1..N are classified exactly as round-seeds.mjs classifies them (the oracle's own
   criteria: now / wait, the oracle passes with 3 stars and no fault), and each pooled seed carries its MEASURED difficulty (difficulty.js difficultyOf of the oracle's run). A seed is kept
   for a LEVEL only if that number falls in the level's band (EDGES), whatever knobs made the variant. The first KEEP of each pool are kept, taken round-robin across variants so a
   pool shows its variety.

     node tools/measure/round-seeds-levels.mjs search [--seeds=100] [--part=0/4] [typeId ...]   classify, writing tools/scratch/levels/<type>__<variant>.json (skipped if present)
     node tools/measure/round-seeds-levels.mjs compile [--write]                                the pools for the current EDGES, the table, and (with --write) src/game/level-pools.js
   ===================================================================== */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VARIANTS, variantsOf } from "../../src/game/levels.js";
import { TYPES, SIGNAL_TYPES, MERGE_TYPES } from "../../src/game/rounds.js";
import { classify } from "./round-seeds.mjs";
import { driveDecision, driveMerge, oracle, mergeOracle } from "../lib/round-drive.mjs";
import { difficultyOf, inputsOf } from "../../src/game/difficulty.js";
import { EDGES, LEVELS } from "../../src/game/difficulty.js";

export const KEEP = 30;   // per pool, the floor of 5 as everywhere [invented, the spec's]
const here = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(here, "..", "scratch", "levels");
const args = process.argv.slice(2), mode = args[0];
const opt = (name, d) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${d}`).split("=")[1];
const file = (v) => path.join(DIR, `${v.id}__${v.variant}.json`);

export function loadRows() {
  const out = {};
  for (const v of VARIANTS) { const f = file(v); if (fs.existsSync(f)) (out[v.id] ??= {})[v.variant] = JSON.parse(fs.readFileSync(f, "utf8")); }
  return out;
}
/* The pools for the current EDGES: { typeId: { variants: [ids in levels.js order], easy|medium|hard: { now: [[vi, seed]], wait: [[vi, seed]] } } }. */
export function poolsFor(rows, edges = EDGES) {
  const level = (d) => (d < edges[0] ? "easy" : d < edges[1] ? "medium" : "hard");
  const out = {};
  for (const tid of new Set(VARIANTS.map((v) => v.id))) {
    const vs = variantsOf(tid), P = { variants: vs.map((v) => v.variant) };
    for (const L of LEVELS) P[L] = { now: [], wait: [] };
    for (const pool of ["now", "wait"]) for (const L of LEVELS) {
      const per = vs.map((v) => (rows[tid]?.[v.variant]?.rows ?? []).filter((r) => r.pool === pool && level(r.difficulty) === L).map((r) => [v.vi, r.seed]));
      const lists = per.map((p) => p.slice()), picked = [];
      while (picked.length < KEEP && lists.some((l) => l.length)) for (const l of lists) { if (l.length && picked.length < KEEP) picked.push(l.shift()); }
      P[L][pool] = picked;
    }
    out[tid] = P;
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith("round-seeds-levels.mjs")) {
  if (mode === "search") {
    const N = Number(opt("seeds", 100)), [pi, pn] = opt("part", "0/1").split("/").map(Number), ids = args.slice(1).filter((a) => !a.startsWith("--"));
    fs.mkdirSync(DIR, { recursive: true });
    /* --variant=a,b with --more: carry on a variant's search from the seeds it has to N (a variant whose pool came out short), adding to its file. */
    const only = opt("variant", "").split(",").filter(Boolean), more = args.includes("--more");
    VARIANTS.filter((v) => (!ids.length || ids.includes(v.id)) && (!only.length || only.includes(v.variant))).forEach((v, i) => {
      if (i % pn !== pi || (fs.existsSync(file(v)) && !more)) return;
      const old = more && fs.existsSync(file(v)) ? JSON.parse(fs.readFileSync(file(v), "utf8")) : null;
      const rows = old ? old.rows : [], why = old ? old.why : {}, from = old ? old.seeds + 1 : 1;
      const t0 = Date.now();
      for (let seed = from; seed <= N; seed++) {
        const r = classify(v, v.cars, seed);
        if (r.pool) rows.push({ seed, pool: r.pool, difficulty: r.difficulty, inputs: r.inputs, opens: r.opens ?? null, lasts: r.lasts }); else why[r.reason] = (why[r.reason] ?? 0) + 1;
      }
      fs.writeFileSync(file(v), JSON.stringify({ id: v.id, variant: v.variant, cars: v.cars, seeds: N, why, rows }));
      console.log(`${v.id.padEnd(18)} ${v.variant.padEnd(20)} cars ${String(v.cars).padStart(2)}: now ${rows.filter((r) => r.pool === "now").length} wait ${rows.filter((r) => r.pool === "wait").length} rejected ${JSON.stringify(why)} (${Math.round((Date.now() - t0) / 1000)} s)`);
    });
  } else if (mode === "rescore") {
    /* A CHANGE TO THE MEASURE ONLY (difficulty.js, round.js closeAtGo) needs the oracle's runs again and not the probe: every pooled row's difficulty and inputs are re-read from the same oracle drive. */
    const [pi, pn] = opt("part", "0/1").split("/").map(Number);
    VARIANTS.forEach((v, i) => {
      if (i % pn !== pi || !fs.existsSync(file(v))) return;
      const f = JSON.parse(fs.readFileSync(file(v), "utf8"));
      for (const r of f.rows) { const run = v.accel ? driveMerge(v, r.seed, v.cars, mergeOracle) : driveDecision(v, r.seed, v.cars, oracle); r.difficulty = difficultyOf(run.rs); r.inputs = inputsOf(run.rs); }
      fs.writeFileSync(file(v), JSON.stringify(f)); console.log(`${v.id} ${v.variant}: ${f.rows.length} rescored`);
    });
  } else if (mode === "compile") {
    const rows = loadRows(), pools = poolsFor(rows);
    const all = Object.values(rows).flatMap((o) => Object.values(o).flatMap((f) => f.rows.map((r) => r.difficulty))).sort((a, b) => a - b);
    const q = (p) => all[Math.min(all.length - 1, Math.floor(p * all.length))];
    console.log(`DIFFICULTY of ${all.length} pooled seeds: min ${all[0].toFixed(2)} p33 ${q(1 / 3).toFixed(2)} median ${q(0.5).toFixed(2)} p67 ${q(2 / 3).toFixed(2)} max ${all[all.length - 1].toFixed(2)}; EDGES ${JSON.stringify(EDGES)}`);
    console.log("type x level, now/wait kept (variants in the kept):");
    for (const [tid, P] of Object.entries(pools)) console.log(`  ${tid.padEnd(18)} ` + LEVELS.map((L) => `${L} ${P[L].now.length}/${P[L].wait.length} (${new Set([...P[L].now, ...P[L].wait].map((e) => e[0])).size}v)`).join("   "));
    if (args.includes("--write")) {
      /* A POOL UNDER THE FLOOR IS NOT DRAWN (SIGNAL_MIN), and is said so here: type/level -> what the search found. */
      const reports = {};
      for (const [tid, P] of Object.entries(pools)) for (const L of LEVELS) {
        const n = P[L].now.length, w = P[L].wait.length, low = [n, w].map((x, i) => [x, ["now", "wait"][i]]).filter(([x]) => x < 5);
        if (low.length) reports[`${tid}/${L}`] = `${low.map(([x, k]) => `${k} ${x}`).join(", ")} of seeds 1-${Object.values(Object.values(rows)[0])[0].seeds} on ${P.variants.length} variants: under the floor of 5, ${n + w === 0 || (n < 5 && w < 5) ? "so the type is not drawn at this level" : "so that pool is not drawn"} [M, round-seeds-levels.mjs compile]`;
      }
      const body = `/* THE LEVEL POOLS (slice 15) [M, tools/measure/round-seeds-levels.mjs compile, run of ${new Date().toISOString().slice(0, 10)}, seeds 1-${Object.values(rows)[0] ? Object.values(Object.values(rows)[0])[0].seeds : "?"} of every type x variant, EDGES ${JSON.stringify(EDGES)}]. GENERATED: do not edit by hand.\n   { typeId: { variants: [variant ids in levels.js order], easy|medium|hard: { now|wait: [[variant index, seed], ...] } } }, the first ${KEEP} of each, round-robin across variants. */\nexport const LEVEL_POOLS = ${JSON.stringify(pools)};\n/* A pool under the floor is not drawn; the search's count, per type/level. */\nexport const LEVEL_POOL_REPORTS = ${JSON.stringify(reports, null, 1)};\n`;
      fs.writeFileSync(path.join(here, "..", "..", "src", "game", "level-pools.js"), body);
      console.log("wrote src/game/level-pools.js");
    }
  }
}
