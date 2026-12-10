/* =====================================================================
   THE FINGERPRINT for slice 35's line "the sim is untouched" (verify-three, section 35.5): the world's own state after 600 ticks (30 s) of the swimmer driving Endless on seeds 1 to 3, once with `car: null` (today's reference car)
   and once with the Fastback, hashed as slice 31's is (tools/lib/slice31-fp.mjs). Run from ANY tree that has src/ and tools/lib/ beside it, the baseline's (before this slice) and this one's: `node tools/lib/slice35-fp.mjs`.
   The baseline's lines are held in tools/lib/slice35-golden.json, printed by the base commit 7e8fcef [M, that tree, 9 December].
   ===================================================================== */
import { createHash } from "node:crypto";
import { newEndless, enTick } from "../../src/game/endless.js";
import { CARS } from "../../src/game/cars.js";
import { swimmer } from "./endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export function fingerprints(seeds = [1, 2, 3], ticks = 600) {
  const out = {};
  for (const car of [null, "fastback"]) for (const seed of seeds) {
    let es = newEndless(seed, car ? { car } : { car: null });
    const pol = swimmer({ car: car ? CARS[car] : null });
    for (let i = 0; i < ticks && !es.end; i++) es = enTick(es, pol(es));
    const state = es.world.actors.map((a) => [a.id, +a.s.toFixed(6), +a.v.toFixed(6), a.k ?? 0, a.route, a.lc ? +a.lc.t0.toFixed(3) : null, a.lcCount ?? 0, a.placed ?? null, a.hornAt ?? null, a.hornMoves ?? 0]);
    out[`${car ?? "null"}-${seed}`] = createHash("sha1").update(JSON.stringify([state, +es.me.s.toFixed(6), +es.me.off.toFixed(6), +es.me.v.toFixed(6), +es.world.t.toFixed(4), es.dist.toFixed(4), es.end?.why ?? null, es.wave, DT])).digest("hex");
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith("slice35-fp.mjs")) console.log(JSON.stringify(fingerprints()));
