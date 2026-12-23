/* =====================================================================
   THE FINGERPRINT of an Endless world, for slice 31's line "the world is untouched" (verify-endless section 19, line 8): the world's own state after 1200 ticks (60 s) of the swimmer driving the Fastback on seeds 1 to 4 (the game's own
   car, the horn and the side-step as shipped), hashed. Written to be run from ANY tree that has src/ and tools/lib/ beside it, the baseline's (before the chain was written) and this one's: `node tools/lib/slice31-fp.mjs`.
   It reads no field the chain adds, so a tree before the change and a tree after it must print the same lines. The baseline's lines are held in tools/lib/slice31-golden.json, printed by the baseline commit ee93b16 [M, that tree, 9 December].
   REVISED 22 December 2026 (the drivetrains, game/drivetrain.js): the Fastback now turns by its drivetrain under power, on purpose, so it is run here with none, and must still print the baseline's lines.
   ===================================================================== */
import { createHash } from "node:crypto";
import { newEndless, enTick } from "../../src/game/endless.js";
import { CARS } from "../../src/game/cars.js";
import { swimmer } from "./endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export function fingerprints(seeds = [1, 2, 3, 4], ticks = 1200) {
  const out = {};
  for (const seed of seeds) {
    let es = newEndless(seed, { car: "fastback", spec: { ...CARS.fastback, drive: undefined } });
    const pol = swimmer({ car: CARS.fastback });
    for (let i = 0; i < ticks && !es.end; i++) es = enTick(es, pol(es));
    const state = es.world.actors.map((a) => [a.id, +a.s.toFixed(6), +a.v.toFixed(6), a.k ?? 0, a.route, a.lc ? +a.lc.t0.toFixed(3) : null, a.lcCount ?? 0, a.placed ?? null]);
    out[seed] = createHash("sha1").update(JSON.stringify([state, +es.me.s.toFixed(6), +es.me.off.toFixed(6), +es.me.v.toFixed(6), +es.world.t.toFixed(4), es.dist.toFixed(4), es.end?.why ?? null, es.wave, DT])).digest("hex");
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith("slice31-fp.mjs")) console.log(JSON.stringify(fingerprints()));
