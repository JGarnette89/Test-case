/* THE HIGHWAY POOLS (slice 19; mode added slice 23): per level, the seeds the oracle (tools/lib/highway-drive.mjs) drives through with no fault and to the end of the round, in seeds 1..N.
   usage: node tools/measure/highway-seeds.mjs [--merge] [N=40] [level ...]; prints one JSON line per level for src/game/highway.js HIGHWAY_POOLS (drive) or HIGHWAY_MERGE_POOLS (--merge: the set's merge slot, from the on-ramp). */
import { highwayType } from "../../src/game/highway.js";
import { oracle, runHighway } from "../lib/highway-drive.mjs";
const args = process.argv.slice(2), merge = args.includes("--merge"), rest = args.filter((a) => a !== "--merge");
const N = Number(rest[0] ?? 40), levels = rest.slice(1).length ? rest.slice(1) : ["easy", "medium", "hard"];
const mode = merge ? "merge" : "drive", good = merge ? "merged" : "through";
for (const level of levels) {
  const clean = [], why = {}, secs = [];
  for (let seed = 1; seed <= N; seed++) {
    const { hs } = runHighway({ ...highwayType(level, mode), seed }, oracle());
    const ok = hs.end?.why === good && hs.events.length === 0;
    if (ok) { clean.push(seed); secs.push(hs.world.t - hs.t0); }
    else { const k = hs.end?.why + ":" + [...new Set(hs.events.map((e) => e.id))].join("+"); why[k] = (why[k] ?? 0) + 1; }
  }
  console.log(JSON.stringify({ mode, level, seeds: N, clean: clean.length, pool: clean, secs: clean.length ? [Math.min(...secs).toFixed(0), Math.max(...secs).toFixed(0)] : null, notClean: why }));
}
