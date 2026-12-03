/* THE GAP SHARE per level and car count (slice 21): see tools/lib/highway-gaps.mjs for what is measured.
   usage: node tools/measure/highway-gaps.mjs [seeds=20] [level:cars ...]   (default: each level at its slice 20 count and at its HIGHWAY_LEVELS count now) */
import { highwayType } from "../../src/game/highway.js";
import { gapShare, shareOf, DT } from "../lib/highway-gaps.mjs";
const N = Number(process.argv[2] ?? 20), seeds = Array.from({ length: N }, (_, i) => i + 1);
const plan = process.argv.slice(3).length ? process.argv.slice(3).map((s) => s.split(":")) : [["easy", null], ["medium", 40], ["medium", null], ["hard", 55], ["hard", null]];
for (const [level, cars] of plan) {
  const n = cars == null ? highwayType(level).cars : Number(cars), r = gapShare(level, n, seeds), tot = [r.w1[0] + r.w2[0], r.w1[1] + r.w2[1]];
  const sh = (a) => (a[1] ? (100 * shareOf(a)).toFixed(1) + "%" : "n/a") + ` of ${(a[1] * DT).toFixed(0)} s`;
  console.log(JSON.stringify({ level, cars: n, seeds: N, window1: sh(r.w1), window2: sh(r.w2), all: sh(tot) }));
}
