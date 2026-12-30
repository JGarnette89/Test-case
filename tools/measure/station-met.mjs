/* PULLING IN AT THE GAS STATION, MANY TIMES (game/station.js): over seeds, both stations of the lap, the three test cars and three hands (easy, normal, flat out), the car started 520 m before the exit with the climb's racers about. Says how
   many took it, how many stopped at the pumps, how many hit something first, and how long it took; and after driving on, how many were still driving ten seconds later. Usage: node tools/measure/station-met.mjs [from seed] [to seed] [car]; about 20 s a seed and car */
import { enTick } from "../../src/game/endless.js";
import { layoutOf, LAP } from "../../src/game/sections.js";
import { withStations, driveOff } from "../../src/game/station.js";
import { isSide } from "../../src/game/sideroads.js";
import { conditionsFor } from "../../src/game/conditions.js";
import { CARS } from "../../src/game/cars.js";
import { PICKS } from "../../src/game/climb.js";
import { threader } from "../lib/threader.mjs";
import { atFork, toSide } from "../lib/side-start.mjs";
const [a = 1, b = 4] = process.argv.slice(2, 4).map(Number), one = process.argv[4], out = { tries: 0, missed: 0, before: 0, took: 0, stopped: 0, hitIn: 0, on: 0, hitOn: 0 }, secs = [], kmh = [], bad = [];
for (let seed = a; seed <= b; seed++) for (const [i, s] of withStations(layoutOf(seed, { sides: true }), LAP).sides.entries()) if (s.station) for (const [car] of PICKS) if (!one || car === one) for (const nerve of [0.8, 1.3, 1.9]) {
  let es = { ...atFork(seed, i, { car, cond: conditionsFor(seed, { time: "night", season: "summer", weather: "clear" }), race: false, reckless: true, keep: true, climb: true, stations: true }), score: 1000 };
  const to = toSide(i), bot = threader(CARS[car], { nerve, goal: (e) => (isSide(e.sec) ? null : to(e)) }); let t0 = es.world.t, at = null; out.tries++;
  while (es.world.t - t0 < 45 && !es.end && es.stop.phase !== "at" && !(at === null && isSide(es.sec) && !es.stop.phase)) { es = enTick(es, bot(es)); if (at === null && es.stop.phase) { at = es.world.t; kmh.push(es.me.v * 3.6); } }
  if (at === null) { out[es.end ? "before" : "missed"]++; continue; }
  out.took++; if (es.stop.phase !== "at") { out.hitIn++; bad.push(`${seed}/${i} ${car} ${nerve}: ${es.end?.why ?? "45 s"}`); continue; }
  out.stopped++; secs.push(es.world.t - at); es = driveOff(es); t0 = es.world.t; while (es.world.t - t0 < 10 && !es.end) es = enTick(es, bot(es)); if (es.end) out.hitOn++; else out.on++;
}
const s = (l) => { l.sort((x, y) => x - y); return `${l[0]?.toFixed(0)} to ${l.at(-1)?.toFixed(0)}, middle ${l[l.length >> 1]?.toFixed(0)}`; };
console.log(JSON.stringify(out), `| s to the pumps ${s(secs)} | km/h on to its road ${s(kmh)}`, bad.length ? `| ${bad.join("; ")}` : "");
