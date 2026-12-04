/* =====================================================================
   A SET AT A LEVEL (slice 15, section 5; slice 23: the merge round is the hand-driven merge onto the highway, and a yield-merge can take a plain slot): the same shape as rounds.js drawSet (four plain, the signal round, the merge round, the highway), each round drawn from THE LEVEL'S pool for
   its type (level-pools.js, searched and banded by tools/measure/round-seeds-levels.mjs) and played on the variant the seed was found on (levels.js). Pure; the seed is taken
   when Play is pressed, never in a render.

   A pool smaller than SIGNAL_MIN is not drawn (the floor is the variety floor every pool is held to); a type with no pool left at a level is not drawn at it, and
   LEVEL_POOL_REPORTS says which (level-pools.js, from the search). NO VARIANT TWICE IN A ROW: a round never repeats the variant of the round before it when its pool holds another.
   ===================================================================== */
import { rng } from "../core/rng.js";
import { TYPES, SIGNAL_TYPES, YIELD_TYPES, SIGNAL_MIN, P_WAIT, P_YIELD } from "./rounds.js";
import { variantsOf } from "./levels.js";
import { LEVEL_POOLS } from "./level-pools.js";
import { LEVELS } from "./difficulty.js";
import { highwayEntry } from "./highway.js";

export const DEFAULT_LEVEL = "easy";
export const isLevel = (x) => LEVELS.includes(x);

/* The pools a type has at a level, with any under the floor dropped: { now: [[vi, seed]], wait: [[vi, seed]] }. */
export const levelPoolsOf = (typeId, level, pools = LEVEL_POOLS) => {
  const P = pools[typeId]?.[level];
  const keep = (p) => (p && p.length >= SIGNAL_MIN ? p : []);
  return { now: keep(P?.now), wait: keep(P?.wait) };
};
const drawable = (typeId, level, pools) => { const p = levelPoolsOf(typeId, level, pools); return p.now.length + p.wait.length > 0; };

/* One round of a type at a level: its pool (`wait` with probability P_WAIT, the other when that one is empty), then an entry not on the variant before it when there is another. */
function pick(rg, typeId, level, prev, pools) {
  const p = levelPoolsOf(typeId, level, pools), want = rg() < P_WAIT ? "wait" : "now", vs = variantsOf(typeId);
  const fresh = (list) => (prev ? list.filter(([vi]) => vs[vi]?.variant !== prev) : list);
  /* The wanted pool, unless it has nothing but the variant just played and the other pool has something else (variety over the wait rate, only then); an empty pool falls back as rounds.js does. */
  const order = want === "wait" ? ["wait", "now"] : ["now", "wait"];
  const pool = order.find((k) => fresh(p[k]).length) ?? order.find((k) => p[k].length);
  const all = p[pool];
  const other = fresh(all);
  const list = other.length ? other : all, [vi, seed] = list[Math.floor(rg() * list.length)];
  const type = vs[vi];
  return { type, pool, seed, cars: type.cars, level };
}

export function drawLevelSet(setSeed, level = DEFAULT_LEVEL, pools = LEVEL_POOLS) {
  const r = rng(setSeed), plain = TYPES.filter((t) => drawable(t.id, level, pools)), signals = SIGNAL_TYPES.filter((t) => drawable(t.id, level, pools)), yields = YIELD_TYPES.filter((t) => drawable(t.id, level, pools));
  const set = [];
  const prevOf = () => set[set.length - 1]?.type.variant ?? null;
  for (const t of plain) set.push(pick(r, t.id, level, prevOf(), pools));
  const rs = rng((setSeed ^ 0x7f4a7c15) >>> 0), rm = rng((setSeed ^ 0x3c6ef372) >>> 0);
  /* A YIELD ENTRY IN ONE PLAIN SLOT (slice 23), as rounds.js drawSet draws it: two rolls and a pick off its own stream, at the levels its pools allow (a pool under the floor is dropped by `drawable`). */
  const ry = rng((setSeed ^ 0x2545f491) >>> 0), roll = ry(), slot = ry();
  if (yields.length && set.length && roll < P_YIELD) { const j = Math.floor(slot * set.length), t = yields[Math.floor(ry() * yields.length)]; set[j] = pick(ry, t.id, level, set[j - 1]?.type.variant ?? null, pools); }
  if (signals.length) { const t = signals[Math.floor(rs() * signals.length)]; set.push(pick(rs, t.id, level, prevOf(), pools)); }
  /* THE MERGE ROUND (slice 23), the hand-driven merge onto the highway, from its own stream; then THE HIGHWAY DRIVE (slice 19), the last round of every set, at the set's level, from its own stream. */
  if (set.length) { set.push(highwayEntry(level, rm, "merge")); set.push(highwayEntry(level, rng((setSeed ^ 0x5bd1e995) >>> 0))); }
  return set;
}
