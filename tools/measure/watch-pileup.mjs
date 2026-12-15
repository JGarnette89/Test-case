/* A one-off probe (watch.js): after a crash in Endless, with the player's hands off (HANDS_OFF), how many more crashes does the traffic make in WATCH_S seconds? The crash is made by holding full throttle in the lane.
   Usage: node tools/measure/watch-pileup.mjs [wave] [seeds]  -- reports, asserts nothing. */
import { newEndless, enTick } from "../../src/game/endless.js";
import { HANDS_OFF } from "../../src/game/watch.js";
import { DT, PERCEIVE } from "../../src/sim/crossing.js";
const LATE = process.env.LATE === "1", SKILL = process.env.SKILL != null ? Number(process.env.SKILL) : null;
const wave = Number(process.argv[2] ?? 1), seeds = Number(process.argv[3] ?? 10), WATCH_S = 30;
const rows = [];
for (let seed = 1; seed <= seeds; seed++) {
  let es = newEndless(seed, { wave });
  let n = 0;
  while (!es.end && n++ < 120 / DT) es = enTick(es, { steer: 0, slider: 1, signal: null });
  if (!es.end) { rows.push({ seed, end: "none" }); continue; }
  if (LATE) es = { ...es, world: { ...es.world, road: { ...es.world.road, perceive: { ...PERCEIVE, who: "all" } } } };
  if (SKILL != null) es = { ...es, world: { ...es.world, skill: SKILL } };
  const t0 = es.world.t, c0 = (es.world.crashes ?? []).length;
  const v0 = es.me.v;
  let firstMore = null;
  for (let i = 0; i < WATCH_S / DT; i++) {
    es = enTick(es, HANDS_OFF);
    const more = (es.world.crashes ?? []).filter((c) => c.t > t0).length;
    if (more && firstMore == null) firstMore = es.world.t - t0;
  }
  const after = (es.world.crashes ?? []).filter((c) => c.t > t0);
  const slid = es.world.actors.filter((a) => a.slide);
  rows.push({ seed, end: es.end.why, slid: slid.length, at: Math.round(t0 - 0), kmh: Math.round(v0 * 3.6), more: after.length, withPlayer: after.filter((c) => c.a === "player" || c.b === "player").length, first: firstMore?.toFixed(1) ?? "-", restKmh: Math.round(es.me.v * 3.6) });
}
console.table(rows);
