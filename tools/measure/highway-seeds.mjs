/* THE HIGHWAY POOLS (slice 19): per level, the seeds the oracle (tools/lib/highway-drive.mjs) drives through with no fault and to the exit, in seeds 1..N.
   usage: node tools/measure/highway-seeds.mjs [N=40] [level ...]; prints one JSON line per level for src/game/highway.js HIGHWAY_POOLS. */
import { highwayType } from "../../src/game/highway.js";
import { oracle, runHighway } from "../lib/highway-drive.mjs";
const N = Number(process.argv[2] ?? 40), levels = process.argv.slice(3).length ? process.argv.slice(3) : ["easy", "medium", "hard"];
for (const level of levels) {
  const clean = [], why = {}, secs = [];
  for (let seed = 1; seed <= N; seed++) {
    const { hs } = runHighway({ ...highwayType(level), seed }, oracle());
    const ok = hs.end?.why === "through" && hs.events.length === 0;
    if (ok) { clean.push(seed); secs.push(hs.world.t - hs.t0); }
    else { const k = hs.end?.why + ":" + [...new Set(hs.events.map((e) => e.id))].join("+"); why[k] = (why[k] ?? 0) + 1; }
  }
  console.log(JSON.stringify({ level, seeds: N, clean: clean.length, pool: clean, secs: [Math.min(...secs).toFixed(0), Math.max(...secs).toFixed(0)], notClean: why }));
}
