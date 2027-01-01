/* TONIGHT'S THREE, DRIVEN (game/tonight.js): from the pumps of the lap's first center to the next with each of them taken, in the test page's three cars, by a hand that threads the traffic. Says how each went: what it paid, whether the
   car got there, and how long it took; for a rival, whether the race was on and who won. Usage: node tools/measure/tonight-met.mjs <rival|road|job|id> [from seed] [to seed] [car]; about 10 s a drive. NERVE=1.6 is a bolder hand */
import { enTick, toGas } from "../../src/game/endless.js";
import { driveOff, bankIt } from "../../src/game/station.js";
import { isSide } from "../../src/game/sideroads.js";
import { conditionsFor } from "../../src/game/conditions.js";
import { CARS } from "../../src/game/cars.js";
import { PICKS } from "../../src/game/climb.js";
import { roadAhead } from "../../src/game/stopplay.js";
import { withStations } from "../../src/game/station.js";
import { layoutOf, LAP } from "../../src/game/sections.js";
import { NIGHT, boardOf, took, worth, ROADS, JOBS, tonightTag } from "../../src/game/tonight.js";
import { threader } from "../lib/threader.mjs";
import { atFork, toSide } from "../lib/side-start.mjs";
const NERVE = Number(process.env.NERVE ?? 1), [what = "rival", a = "1", b = "3", only] = process.argv.slice(2), sum = {};
/* A run standing at the pumps of `seed`'s first center, on night `night`. */
export function parked(seed, car, night = seed, more = {}) {
  const lay = withStations(layoutOf(seed, { sides: true }), LAP), i = lay.sides.findIndex((s) => s.station); let es = { ...atFork(seed, i, { car, cond: conditionsFor(seed, { time: "night", season: "summer", weather: "clear" }), race: false, reckless: true, keep: true, climb: true, stations: true, tonight: night, police: false, ...more }), score: 1000 };
  const to = toSide(i), bot = threader(CARS[car], { nerve: 0.8, goal: (e) => (isSide(e.sec) ? null : to(e)) }); for (let t = 0; t < 75 && !es.end && es.stop.phase !== "at"; t += 0.05) es = enTick(es, bot(es));
  return es.stop.phase === "at" && !es.end ? es : null;
}
if (process.argv[1].endsWith("tonight-met.mjs")) for (let seed = Number(a); seed <= Number(b); seed++) for (const [car] of PICKS) {
  if (only && car !== only) continue; const p = parked(seed, car); if (!p) { console.log(seed, car, "never stood at the pumps"); continue; }
  const far = roadAhead(p).at(-1).d, board = boardOf(p, far), pool = what === "rival" ? [board[0]] : what === "road" ? ROADS : what === "job" ? JOBS : [...ROADS, ...JOBS].filter((x) => x.id === what);
  for (const x0 of pool) {
    const x = x0.id === "late" ? { ...boardOf({ ...p, tonight: { ...p.tonight, night: 1 } }, far)[2], ...x0, secs: Math.ceil(far / Math.min(NIGHT.MOST, NIGHT.PACE * CARS[car].top) / 5) * 5 } : x0;
    let es = driveOff(took(p, x.kind, [x])), raced = null, near = 1e9; const n = es.lay.sides.findIndex((s, i) => s.station && i !== p.stop.i && i === roadAhead(p).at(-1).i), to = toSide(n), t0 = es.world.t, bot = threader(CARS[car], { nerve: NERVE, aim: 0.95, goal: (e) => (!isSide(e.sec) && (toGas(e) ?? 1e9) < 700 ? to(e) : null) });
    let last = es; while (es.world.t - t0 < 500 && !es.end && !es.stop.phase) { last = es; es = enTick(es, bot(es)); if (es.climb.now?.g === "rival" && raced == null) raced = es.world.t - t0; if (x.kind === "rival" && es.perks?.take?.st.how) break; }
    const t = es.world.t - t0, r = { there: !!es.stop.phase, how: es.stop.paid?.say ?? es.perks?.take?.st.how ?? es.end?.why ?? "still going", pays: es.stop.paid?.points ?? 0 }, k = `${x.id} ${car}`; (sum[k] ??= []).push(r);
    console.log(`${seed} ${car} ${x.id}: ${(far / 1000).toFixed(1)} km, ${t.toFixed(0)} s, ${(3.6 * (es.dist - p.dist) / t).toFixed(0)} km/h${raced != null ? `, race on at ${raced.toFixed(0)} s` : ""}; ${tonightTag(es) ?? tonightTag(last)}, at ${Math.round(es.me.v * 3.6)} in ${es.sec}; ${r.how}${r.pays ? ` +${r.pays}` : ""}`);
  }
}
