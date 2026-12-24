/* HOW OFTEN THE STREET RACER AND THE DRIVERS WHO SWIM ARE MET (Jay, 23 December: "There's a street racer modifier but I'm not sure what it does, I never see anyone trying to swim with me").
   Two readings, both with the game's own run (Game.jsx's options, the low camera) and the swimmer bot at a player's pace:
     racers: every side road that says "street racer" on seeds 1 to N, driven from about 500 m before its fork, the traffic settled round the car first;
     runs:   whole runs from the start line, S seconds each, or to the crash.
   A car is WITH the player within NEAR m ahead or BACK m behind. snow and side: the drivers who weave, on the side roads with snow and on the others. Usage: node tools/measure/swim-met.mjs racers|runs|snow|side [seeds] [km/h] [seconds] */
import { newEndless, enTick, withLowCam } from "../../src/game/endless.js";
import { layoutOf } from "../../src/game/sections.js";
import { relOf } from "../../src/game/hothead.js";
import { DT } from "../../src/sim/crossing.js";
import { swimmer } from "../lib/endless-drive.mjs";
import { CARS, DEFAULT_CAR } from "../../src/game/cars.js";

const [mode = "racers", nSeeds = "12", kmh = "140", secs = "180"] = process.argv.slice(2);
const NEAR = 80, BACK = 40, CAR = process.env.CAR ?? "wingedhatch", TIRES = process.env.TIRES ?? null;
import { tunedCar } from "../../src/game/upgrades.js";
import { OPTS as GAME, atFork as start } from "../lib/side-start.mjs";
const SPEC = TIRES ? { spec: tunedCar(CAR, { tires: TIRES }) } : {};   // on another set of tires (tires.js): TIRES=summer or winter
export const OPTS = { ...GAME, car: CAR, ...SPEC }, atFork = (seed, i, o = {}) => start(seed, i, { car: CAR, ...SPEC, ...o });
export const bot = () => swimmer({ car: { ...(SPEC.spec ?? CARS[CAR]), top: Number(kmh) / 3.6 }, aimOfTop: 1 });
const pct = (x, n) => `${Math.round((100 * x) / Math.max(1, n))}%`;
if (mode === "racers") {
  let n = 0, made = 0, met = 0, came = 0, share = 0, onT = 0, crashed = 0; const when = [];
  for (let seed = 1; seed <= Number(nSeeds); seed++) for (const [i, s] of layoutOf(seed, { sides: true }).sides.entries()) {
    if (s.extra !== "racers") continue;
    let es; try { es = atFork(seed, i, { wave: 1 }); } catch (e) { console.log(seed, i, e.message); continue; }
    const pol = bot(); let on = null, off = null, near = 0, seenAt = null, madeAt = null, dMin = Infinity, onLen = 0, left = 0;
    for (let t = 0; t < 120 && !es.end; t += DT) {
      es = enTick(es, pol(es));
      const now = es.sec === 100 + i;
      if (now && on == null) on = es.world.t;
      if (on != null && !now) { off = es.world.t; break; }
      if (on == null) continue;
      onLen += DT;
      const pl = es.world.actors.find((a) => a.player);
      let with1 = false;
      for (const a of es.world.actors) if (a.race && !a.crash) { madeAt ??= es.world.t - on; const r = relOf(es.world, pl, a), sameRoad = Math.abs(r.across) < 14; if (Math.abs(r.along) < Math.abs(dMin)) dMin = r.along; if (sameRoad && r.along < NEAR && r.along > -BACK) { with1 = true; if (r.along > -5) seenAt ??= es.world.t - on; } }
      if (with1) near += DT;
    }
    if (on == null) { console.log(`  seed ${seed} road ${i}: never got on (${es.end?.why})`); continue; }
    n++; made += madeAt != null; met += near > 0; came += seenAt != null; share += near; onT += onLen; crashed += !!es.end; if (seenAt != null) when.push(seenAt);
    console.log(`  seed ${seed} road ${i} ${s.kind}${es.end ? ` (${es.end.why})` : ""}: ${onLen.toFixed(0)} s on it; racer ${madeAt == null ? "never made" : `made at ${madeAt.toFixed(0)} s, nearest ${Math.round(dMin)} m`}, level or ahead ${seenAt == null ? "never" : `at ${seenAt.toFixed(0)} s`}, with the player ${near.toFixed(0)} s`);
  }
  when.sort((a, b) => a - b);
  console.log(`${kmh} km/h: ${n} racer roads: made on ${made}, near the player on ${met}, level with or ahead of the player on ${came}${when.length ? ` (after ${when[when.length >> 1].toFixed(0)} s as a rule)` : ""}; with the player ${pct(share, onT)} of the time; ${crashed} ended in a crash`);
} else if (mode === "snow" || mode === "side") {
  /* the drivers who weave, on the side roads with snow (or every other one), from the fork on */
  let n = 0, onT = 0, near = 0, across = 0, none = 0, ends = 0;
  for (let seed = 1; seed <= Number(nSeeds); seed++) for (const [i, s] of layoutOf(seed, { sides: true }).sides.entries()) {
    if ((/^(snow|deep)$/.test(s.extra)) !== (mode === "snow") || s.extra === "racers") continue;
    let es = atFork(seed, i), t1 = 0, len = 0; const pol = bot(), was = new Map();
    for (let t = 0; t < 120 && !es.end; t += DT) {
      es = enTick(es, pol(es));
      if (es.sec !== 100 + i) { if (len) break; continue; }
      len += DT; let any = false; const pl = es.world.actors.find((a) => a.player);
      for (const a of es.world.actors) if (a.hot && !a.crash) { const r = relOf(es.world, pl, a); if (r.along < NEAR && r.along > -BACK && Math.abs(r.across) < 14) { any = true; const y = r.across + (es.me.off ?? 0), w = was.get(a.id) ?? { y }; if (Math.abs(y - w.y) > 2.7) { across++; w.y = y; } was.set(a.id, w); } }
      if (any) t1 += DT;
    }
    if (len < 5) continue;
    n++; onT += len; near += t1; none += t1 < 2; ends += es.end?.why === "contact";
  }
  console.log(`${kmh} km/h, ${mode === "snow" ? "snow roads" : "other side roads"}: ${n} driven, ${(onT / 60).toFixed(1)} min: somebody weaving near ${pct(near, onT)} of the time, nobody at all on ${none}, ${(across / (onT / 60)).toFixed(1)} moves of a lane across a minute beside the player, ${ends} ended in a crash`);
} else if (mode === "runs") {
  let hits = [], T = 0, D = 0, withT = 0, met = new Map(), moves = 0, wrecks = 0, seenWrecks = 0, ends = {}; const per = [];
  for (let seed = 1; seed <= Number(nSeeds); seed++) {
    let es = withLowCam(newEndless(seed, OPTS)); const pol = bot(), t0 = es.world.t, mine = new Map(), done = new Set(); let w = 0, sw = 0, mv = 0, near = 0;
    for (let t = 0; t < Number(secs) && !es.end; t += DT) {
      es = enTick(es, pol(es));
      const pl = es.world.actors.find((a) => a.player); let any = false;
      for (const a of es.world.actors) if (a.hot && !a.crash) { const r = relOf(es.world, pl, a); if (Math.abs(r.across) < 26 && r.along < NEAR && r.along > -BACK && r.turn < 60) { any = true; const m = mine.get(a.id) ?? { s: 0, lc: 0, was: null }; m.s += DT; if (a.lc && !m.was) m.lc++; m.was = a.lc; mine.set(a.id, m); } }
      if (any) near += DT;
      for (const c of es.world.crashes ?? []) { const k = `${c.t}|${c.a}|${c.b}`; if (done.has(k) || c.a === "player" || c.b === "player") continue; done.add(k); const xs = [c.a, c.b].map((id) => es.world.actors.find((a) => a.id === id)).filter(Boolean); if (xs.some((a) => a.hot)) { w++; const r = relOf(es.world, pl, xs[0]); if (r.along > 0 && r.along < 330 && Math.abs(r.across) < 40) sw++; } }
    }
    if (es.end?.why === "contact") { const c = es.world.crashes.at(-1), o = es.world.actors.find((a) => !a.player && (a.id === c.a || a.id === c.b)); hits.push(o?.race ? "racer" : o?.swim ? "swimmer" : o?.hot ? "reckless" : o?.crash && es.world.t - o.crash.t > 0.2 ? "wreck" : "traffic"); }
    const len = es.world.t - t0, met2 = [...mine.values()].filter((m) => m.s >= 2).length; mv = [...mine.values()].reduce((s, m) => s + m.lc, 0);
    T += len; D += es.dist; withT += near; moves += mv; wrecks += w; seenWrecks += sw; ends[es.end?.why ?? "time"] = (ends[es.end?.why ?? "time"] ?? 0) + 1; per.push(met2);
    console.log(`  seed ${seed}: ${len.toFixed(0)} s, ${(es.dist / 1000).toFixed(1)} km, wave ${es.wave}, ${es.end?.why ?? "time"}: ${met2} weaving drivers near for 2 s or more, ${near.toFixed(0)} s in all, ${mv} lane changes seen, ${w} wrecks of theirs (${sw} ahead in sight)`);
  }
  const N = per.length, sum = per.reduce((a, b) => a + b, 0);
  console.log(`${kmh} km/h, ${N} runs, ${(T / 60).toFixed(1)} min, ${(D / 1000).toFixed(0)} km: ${(sum / (T / 60)).toFixed(2)} weaving drivers met a minute, near ${pct(withT, T)} of the time, ${(moves / (T / 60)).toFixed(1)} lane changes beside you a minute; none at all on ${per.filter((x) => !x).length} of ${N} runs; ${(wrecks / (T / 60)).toFixed(2)} wrecks a minute, ${(seenWrecks / (T / 60)).toFixed(2)} ahead in sight; ends ${JSON.stringify(ends)}, into ${hits.join(", ") || "nobody"}`);
}
