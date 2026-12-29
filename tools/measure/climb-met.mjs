/* THE CLIMB, DRIVEN MANY TIMES (game/climb.js): the game's own night run with the swimmer bot in a slow, a middle and a super car. Who went past whom, how long they were in company, and the races. Usage: node tools/measure/climb-met.mjs [car,car] [seeds] [seconds] [aim of top] */
import { newEndless, enTick, withLowCam } from "../../src/game/endless.js";
import { GROUPS } from "../../src/game/climb.js";
import { relOf } from "../../src/game/hothead.js";
import { DT } from "../../src/sim/crossing.js";
import { threader, withRacers } from "../lib/threader.mjs";
import { OPTS } from "../lib/side-start.mjs";
import { CARS } from "../../src/game/cars.js";
const [cars = "hatch,wingedhatch,mclarenf1", seeds = "6", secs = "180", aim = "1", stay = ""] = process.argv.slice(2);
for (const car of cars.split(",")) {
  const T = {}, S = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, { made: 0, held: 0, by: 0, passed: 0, won: 0, lost: 0, near: 0, v: 0, vt: 0, top: 0, crash: 0 }])); let time = 0, dist = 0, ends = {}, firstBy = [], logs = [], hit = {};
  for (let seed = 1; seed <= +seeds; seed++) {
    let es = withLowCam(newEndless(seed, { ...OPTS, race: false, climb: process.env.CLIMB ? JSON.parse(process.env.CLIMB) : true, car, cond: { time: "night", season: "winter", weather: "clear" } })); const bot = threader(CARS[car], { aim: +aim, ...JSON.parse(process.env.BOT ?? "{}"), ...(stay ? { pace: withRacers(), wake: true } : {}) }), t0 = es.world.t, ids = new Set(), dead = new Set(); let fb = null;
    while (es.world.t - t0 < +secs && !es.end) {
      es = enTick(es, bot(es)); const pl = es.world.actors.find((a) => a.player);
      for (const a of es.world.actors) if (a.climb) { const s = S[a.climb.g]; if (!ids.has(a.id)) { ids.add(a.id); s.made++; } if (a.crash) { if (!dead.has(a.id)) { dead.add(a.id); s.crash++; } continue; } s.v += a.v * DT; s.vt += DT; s.top = Math.max(s.top, a.v * 3.6); if (Math.abs(relOf(es.world, pl, a).along) < 60) s.near += DT; }
      if (fb == null && Object.values(es.climb.met).some((m) => m.by)) fb = es.world.t - t0;
    }
    for (const g in S) for (const k of ["by", "passed", "won", "lost"]) S[g][k] += es.climb.met[g][k];
    for (const l of es.climb.log) logs.push(`${l.g} ${l.won ? "won" : "lost"} (${l.why})`); time += es.world.t - t0; dist += es.dist; const w = es.end?.why ?? "time"; ends[w] = (ends[w] ?? 0) + 1; if (fb != null) firstBy.push(Math.round(fb));
    if (w === "contact") { const c = es.world.crashes.at(-1), o = es.world.actors.find((a) => !a.player && (a.id === c.a || a.id === c.b)); const k = o?.climb?.g ?? "traffic"; hit[k] = (hit[k] ?? 0) + 1; }
  }
  console.log(`\n${CARS[car].name} (${CARS[car].topKmh}): ${(time / 60).toFixed(1)} min, ${(dist / time * 3.6).toFixed(0)} km/h on average, ends ${JSON.stringify(ends)}, hit ${JSON.stringify(hit)}, first passed at ${firstBy.join(" ")} s; races: ${logs.join(", ") || "none"}`);
  for (const [g, s] of Object.entries(S)) if (s.made) console.log(`  ${g.padEnd(6)} made ${s.made}, went past you ${s.by}, you passed ${s.passed}, won ${s.won}, lost ${s.lost}, near ${(s.near / (time / 60)).toFixed(0)} s a min, ${(s.v / Math.max(0.1, s.vt) * 3.6).toFixed(0)} km/h on average (most ${s.top.toFixed(0)}), crashed ${s.crash}`);
}
