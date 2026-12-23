/* =====================================================================
   SLICE 34'S "UNTOUCHED" FINGERPRINTS: a run with no body is bit for bit what it was. The world's own state after 1200 ticks (60 s) of the swimmer on seeds 1 to 4, hashed, for `car: null` (today's car, the reference
   swimmer) and for `car: "fastback"` (the game's default car). Written to run from ANY tree with src/ and tools/lib/ beside it -- the baseline's and this one's: `node tools/lib/slice34-fp.mjs`. It reads no field the rig adds.
   REVISED 22 December 2026 (the drivetrains, game/drivetrain.js): the default car now turns by its drivetrain under power, on purpose, so it is run here with none, and must still be bit for bit what it was.
   The baseline's lines are in tools/lib/slice34-golden.json, printed by main at b2a6da0 (slice 33 reverted; 7e8fcef's sim plus slice 35's drawing) [M, that tree, 14 December].
   ===================================================================== */
import { createHash } from "node:crypto";
import { newEndless, enTick } from "../../src/game/endless.js";
import { CARS } from "../../src/game/cars.js";
import { swimmer } from "./endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export function fingerprints(seeds = [1, 2, 3, 4], ticks = 1200) {
  const out = {};
  for (const car of [null, "fastback"]) for (const seed of seeds) {
    let es = newEndless(seed, { car, ...(car ? { spec: { ...CARS[car], drive: undefined } } : {}) });
    const pol = swimmer(car ? { car: CARS[car] } : {});
    for (let i = 0; i < ticks && !es.end; i++) es = enTick(es, pol(es));
    const state = es.world.actors.map((a) => [a.id, +a.s.toFixed(6), +a.v.toFixed(6), a.k ?? 0, a.route, a.lc ? +a.lc.t0.toFixed(3) : null, a.lcCount ?? 0, a.placed ?? null]);
    out[`${car ?? "null"}/${seed}`] = createHash("sha1").update(JSON.stringify([state, +es.me.s.toFixed(6), +es.me.off.toFixed(6), +es.me.v.toFixed(6), +es.world.t.toFixed(4), es.dist.toFixed(4), es.end?.why ?? null, es.wave, DT])).digest("hex");
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith("slice34-fp.mjs")) console.log(JSON.stringify(fingerprints()));
