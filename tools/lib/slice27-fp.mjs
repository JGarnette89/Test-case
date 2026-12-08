/* =====================================================================
   THE FINGERPRINT of an Endless world with `hornYield` absent (slice 27 line 1): the world's own state after 400 ticks (20 s) of a swimmer driving seeds 1 to 3, hashed. Written to be run from ANY tree that has src/ and tools/lib/
   beside it (the baseline's, before the horn was written, and this one's): `node tools/lib/slice27-fp.mjs`. It touches nothing the horn adds (no `horn` input, no `hornYield`), so a tree before the change and a tree after it must print
   the same lines. The baseline's lines are held in tools/lib/slice27-golden.json, printed by the baseline commit 3136540 [M, this commit's parent].
   ===================================================================== */
import { createHash } from "node:crypto";
import { newEndless, enTick } from "../../src/game/endless.js";
import { swimmer } from "./endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export function fingerprints(seeds = [1, 2, 3], ticks = 400, flagOn = false) {
  const out = {};
  for (const seed of seeds) {
    let es = newEndless(seed, { car: null });
    if (es.world.hornYield && !flagOn) es = { ...es, world: { ...es.world, hornYield: undefined } };   // the flag absent: the baseline's world (a tree before the horn has no such field)
    const pol = swimmer({ car: null });
    for (let i = 0; i < ticks && !es.end; i++) es = enTick(es, pol(es));
    const state = es.world.actors.map((a) => [a.id, +a.s.toFixed(6), +a.v.toFixed(6), a.k ?? 0, a.route, a.lc ? +a.lc.t0.toFixed(3) : null, a.lcCount ?? 0, a.placed ?? null]);
    out[seed] = createHash("sha1").update(JSON.stringify([state, +es.me.s.toFixed(6), +es.me.v.toFixed(6), +es.world.t.toFixed(4), es.dist.toFixed(4), DT])).digest("hex");
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith("slice27-fp.mjs")) console.log(JSON.stringify(fingerprints()));
