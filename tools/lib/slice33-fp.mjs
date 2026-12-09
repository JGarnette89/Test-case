/* SLICE 33'S FINGERPRINT: the reference car's run (car: null) must be bit-for-bit what it was. Same state and hash as slice31-fp.mjs but the run has NO car (today's car: no shaped steer, no side-step, no controller): 1200 ticks (60 s) of the swimmer on seeds 1 to 4.
   Printed on 7e8fcef before the slice was written and held in tools/lib/slice33-golden.json [M, that tree, 9 December]. Run: node tools/lib/slice33-fp.mjs */
import { createHash } from "node:crypto";
import { newEndless, enTick } from "../../src/game/endless.js";
import { swimmer } from "./endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export function fingerprints(seeds = [1, 2, 3, 4], ticks = 1200) {
  const out = {};
  for (const seed of seeds) {
    let es = { ...newEndless(seed), car: null };
    const pol = swimmer();
    for (let i = 0; i < ticks && !es.end; i++) es = enTick(es, pol(es));
    const state = es.world.actors.map((a) => [a.id, +a.s.toFixed(6), +a.v.toFixed(6), a.k ?? 0, a.route, a.lc ? +a.lc.t0.toFixed(3) : null, a.lcCount ?? 0, a.placed ?? null]);
    out[seed] = createHash("sha1").update(JSON.stringify([state, +es.me.s.toFixed(6), +es.me.off.toFixed(6), +es.me.psi.toFixed(9), +es.me.v.toFixed(6), +es.world.t.toFixed(4), es.dist.toFixed(4), es.end?.why ?? null, es.wave, es.strafe ?? 0, DT])).digest("hex");
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith("slice33-fp.mjs")) console.log(JSON.stringify(fingerprints()));
