/* A RACER HELD UP BY SOMEBODY BLOCKING THEM (Jay, 29 December: "I was able to keep a green car behind me by just blocking it"). The race is put on with a racer close behind, and a hand that goes to whichever lane they make for tries to hold them there. How long
   each took to get past. Usage: node tools/measure/climb-block.mjs [groups] [seeds] [player's km/h] [car] */
import { newEndless, enTick, withLowCam } from "../../src/game/endless.js";
import { asClimber, CLIMB, GROUPS } from "../../src/game/climb.js";
import { relOf, usable } from "../../src/game/hothead.js";
import { DT } from "../../src/sim/crossing.js";
import { threader, blocking } from "../lib/threader.mjs";
import { OPTS } from "../lib/side-start.mjs";
import { CARS } from "../../src/game/cars.js";
const [groups = "green,pink", seeds = "6", kmh = "140", car = "wingedhatch"] = process.argv.slice(2);
export function blocked(g, seed, { kmh = 140, car = "wingedhatch", secs = 30, react = 0.35 } = {}) {
  let es = withLowCam(newEndless(seed, { ...OPTS, race: false, climb: { FIRST: 9999, OLD_AT: 9999 }, car, cond: { time: "night", season: "summer", weather: "clear" } }));
  const bot = threader(CARS[car], { aim: kmh / CARS[car].topKmh, brake: 0.75, nerve: 1.8, T: 0.9, goal: blocking({ react }) }), t0 = es.world.t; let on = null, close = 0, changes = 0, was = null, skirts = 0, why = "held", min = 99;
  while (es.world.t - t0 < 120) {
    es = enTick(es, bot(es)); const pl = es.world.actors.find((a) => a.player);
    if (es.end) { const c = es.world.crashes.at(-1), hit = es.end.why === "contact" && es.world.actors.some((a) => a.climb && (a.id === c.a || a.id === c.b)); why = on ? (hit ? "touched" : "player out") : "never"; break; }
    if (!on) { if (es.world.t - t0 < 8 || es.climb.now) continue; const a = es.world.actors.find((x) => { if (!usable(x)) return false; const r = relOf(es.world, pl, x); return r.along < -14 && r.along > -45 && r.turn < 20 && Math.abs(r.across) < 1.8 && !x.lc; }); if (a) { es = { ...es, world: { ...es.world, actors: es.world.actors.map((x) => (x === a ? { ...asClimber(es.world, a, g, seed, g === "named" ? "Mason" : null), v: Math.max(a.v, pl.v) } : x)) }, climb: { ...es.climb, near: { [a.id]: CLIMB.HOLD_S } } }; on = { id: a.id, t: es.world.t }; } continue; }
    const a = es.world.actors.find((x) => x.id === on.id), r = a && relOf(es.world, pl, a);
    if (!a || a.crash) { why = a ? "they crashed" : "gone"; break; }
    if (r.along > 8) { why = "past"; break; }
    if (r.along < -120) { why = "dropped back"; break; }
    if (a.lc && !was) changes++; was = a.lc; if (a.skirt) skirts++; if (r.along > -30) close += DT; min = Math.min(min, Math.hypot(r.along, r.across));
    if (es.world.t - on.t > secs) break;
  }
  return { g, seed, why, s: on ? +(es.world.t - on.t).toFixed(1) : null, close: +close.toFixed(1), changes, skirt: +(skirts * DT).toFixed(1), v: Math.round((es.me.v ?? 0) * 3.6) };
}
if (process.argv[1]?.endsWith("climb-block.mjs")) for (const g of groups.split(",")) { const out = []; for (let s = 1; s <= +seeds; s++) { const r = blocked(g, s, { kmh: +kmh, car }); out.push(r); } console.log(g, out.map((r) => `${r.why} ${r.s}s (${r.changes} moves${r.skirt ? `, shoulder ${r.skirt}s` : ""}, at ${r.v})`).join("; ")); const ran = out.filter((r) => r.s != null && (r.why === "past" || r.s > 10)).sort((a, b) => a.s - b.s); console.log(`  ${g}: past ${ran.filter((r) => r.why === "past").length} of ${ran.length}, median ${ran[ran.length >> 1]?.s} s; touched the player ${out.filter((r) => r.why === "touched").length}`); }
