/* THE UNLOCK MARKS, MEASURED (unlocks.js): the swimmer (tools/lib/endless-drive.mjs) drives each tier's speed car at AIM of its top with the traffic, from wave 1, on SEEDS, for up to the tier's
   gate length; at every minute it prints the distance and the score (metres x the chain multiplier the swimmer earns by its own signals). Usage: node tools/measure/unlock-marks.mjs [tierIndex ...] */
import { newEndless } from "../../src/game/endless.js";
import { CARS } from "../../src/game/cars.js";
import { swimmer, runEndless } from "../lib/endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

const SPEED_CAR = ["hatch", "fastback", "wingedhatch", "gt", "longtail"];
const AIM = Number(process.env.AIM ?? 0.8), SEEDS = (process.env.SEEDS ?? "1,2,3,4").split(",").map(Number), MAX_S = Number(process.env.MAX_S ?? 300);
const tiers = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [0, 1, 2, 3, 4];
for (const ti of tiers) {
  const id = SPEED_CAR[ti];
  for (const seed of SEEDS) {
    const t0 = Date.now(), marks = [];
    let n = 0;
    const es = runEndless(newEndless(seed, { car: id }), swimmer({ car: CARS[id], aimOfTop: AIM }), { maxS: MAX_S, hook: (s) => { n++; if (n % Math.round(60 / DT) === 0) marks.push(`${n * DT / 60}min ${Math.round(s.dist)}m ${Math.round(s.score ?? 0)}pts x${(s.chain?.mult ?? 1).toFixed(1)}`); } });
    console.log(JSON.stringify({ tier: ti, car: id, seed, end: es.end?.why ?? null, s: Math.round((es.world.t - es.t0)), m: Math.round(es.dist), score: Math.round(es.score ?? 0), bestMult: es.chain?.best ?? 1, marks, ms: Date.now() - t0 }));
  }
}
