/* =====================================================================
   RAIN AND HEAVY RAIN (Jay, 23 December 2026: "Same idea, we should have rain and heavy rain as well from time to time, if we don't already. In heavy rain we could even have some quickly fading tire tracks, similar to snow that improve grip
   slightly").
     1. FROM TIME TO TIME: every season has some of both, winter a little, and a run's weather can turn to either.
     2. IN THE STEERING: the same thumb in rain, heavy rain and loose snow: rain slides a little, heavy rain more, snow most; and the tires matter there.
     3. THE TRACKS: a car in front leaves two lines clear of water for a few seconds, which hold a little better; what is drawn fades as the sim says; none in ordinary rain.
     4. AN EXIT TO THEM: it rains on that road only, whatever the highway's weather, and the highway's is back after it.
     5. HARDER TO SEE THROUGH: the haze is nearer in heavy rain than in rain, and still past where the car can stop.
   Usage: node tools/verify-rain.mjs [sections]
   ===================================================================== */
import { ODDS, SEASONS, WEATHER, weatherOf, skyPlan, WEATHERS } from "../src/game/conditions.js";
import { newEndless, enTick, clearedBy, onCleared, WATER, trackUnder } from "../src/game/endless.js";
import { CARS, DEFAULT_CAR } from "../src/game/cars.js";
import { TIRE_IDS, TIRES } from "../src/game/tires.js";
import { hazeFor, stopDistance } from "../src/game/lowcam.js";
import { carIn } from "../src/game/cars.js";
import { layoutOf } from "../src/game/sections.js";
import { sidePay, weatherOn } from "../src/game/sideroads.js";
import { newSnowTracks } from "../src/game/three/snowtracks.js";
import { thumbOn, roadLike } from "./lib/snow-thumb.mjs";
import { swimmer } from "./lib/endless-drive.mjs";
import * as THREE from "three";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number), on = (n) => !want.length || want.includes(n), DT = 0.05;
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

if (on(1)) {
  console.log("1. from time to time");
  const got = Object.fromEntries(SEASONS.map((s) => { const n = { rain: 0, heavy: 0, all: 0 }; for (let k = 1; k <= 400; k++) for (const q of skyPlan(k, s, "clear").spells.slice(0, 6)) { n.all++; if (n[q.w] != null) n[q.w]++; } return [s, n]; }));
  console.log(`     case arose: of the first six spells of 400 runs a season, ${SEASONS.map((s) => `${s} ${(100 * got[s].rain / got[s].all).toFixed(0)}% rain and ${(100 * got[s].heavy / got[s].all).toFixed(0)}% heavy`).join(", ")}`);
  check(SEASONS.every((s) => ODDS[s].rain > 0 && ODDS[s].heavy > 0 && ODDS[s].heavy <= ODDS[s].rain && got[s].heavy > 0) && ODDS.winter.rain + ODDS.winter.heavy <= 0.12, "every season has both, heavy the rarer, and winter only a little");
  check(WEATHERS.indexOf("heavy") === 4, "the weathers a road code could already name keep their places");
}
if (on(2)) {
  console.log("2. in the steering");
  const drive = thumbOn(roadLike(SEEDS, (q) => q.extra === "snow" && q.kind === "express")), kinds = ["clear", "rain", "heavy", "loose"], R = Object.fromEntries(kinds.map((k) => [k, drive(k, 100)])), T = Object.fromEntries(TIRE_IDS.map((t) => [t, drive("heavy", 100, true, t)]));
  console.log(`     case arose: at 100 km/h, one move across by the same thumb: ${kinds.map((k) => `${k} ${R[k].past.toFixed(1)} m past, then within ${R[k].rms.toFixed(2)}`).join("; ")}; in heavy rain ${TIRE_IDS.map((t) => `${TIRES[t].short} ${T[t].past.toFixed(1)}`).join(", ")}`);
  check(R.rain.past > R.clear.past + 0.12 && R.heavy.past > R.rain.past + 0.2 && R.loose.past > R.heavy.past, "you can tell rain from a dry road, heavy rain from rain, and none of it is as bad as snow");
  check(T.all.past < T.summer.past && T.all.past < T.winter.past, "and there all-seasons hold best (REVISED 23 December, with Jay's numbers for the tires: summers did)");
  check(Object.values(R).every((r) => !r.end), "no road is left over it");
}
if (on(3)) {
  console.log("3. the tracks");
  /* the player at speed on the loop, and one car put `gap` seconds ahead in the same lane, `off` m to the side: every place read from the sim's own */
  const es = newEndless(3, { sections: true, vary: true, sides: true, car: DEFAULT_CAR, cond: { time: "day", season: "fall", weather: "heavy" } }), me = es.world.actors.find((a) => a.player), v = 25;
  const with1 = (gap, off = 0) => clearedBy({ ...es.world, actors: [{ ...me, off: 0 }, { ...me, id: "x", player: false, off: undefined, v, s: me.s + gap * v + 4.5, bare: { y: off } }] }), near = [0.5, 1, 2, 4, 5.9].map((g) => with1(g));
  console.log(`     case arose: behind a car by 0.5, 1, 2, 4 and 5.9 s the lines are ${near.map((x) => x.toFixed(2)).join(", ")} clear; by 7 s ${with1(7).toFixed(2)}; 3 m to its side ${with1(1, 3).toFixed(2)}; with nobody ahead ${clearedBy({ ...es.world, actors: [me] }).toFixed(2)}`);
  check(near.every((x, i) => x > 0 && (!i || x < near[i - 1])) && near[0] > 0.7 && near[3] < 0.2 && with1(7) === 0 && with1(1, 3) === 0 && clearedBy({ ...es.world, actors: [me] }) === 0, "right behind a car its lines are nearly clear, gone within seconds, and only where its wheels went");
  const H = weatherOf("heavy"), C = onCleared(H, 1);
  check(C.grip > H.grip && C.grip - H.grip <= 0.1 && C.grip < WEATHER.rain.grip + 1e-9 && onCleared(weatherOf("rain"), 1).grip === WEATHER.rain.grip, `in them the grip is ${H.grip} to ${C.grip.toFixed(2)} of a dry road's, no better than ordinary rain, which has none`);
  const a = es.world.actors.find((q) => !q.player && q.route != null);
  check(trackUnder(es.world, a, 1)?.wet === 1 && trackUnder(es.world, a, 0) === null, "every car draws them in heavy rain, and none in any other weather off the snow");
  const st = newSnowTracks(new THREE.Scene()), sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; st.mesh.material.onBeforeCompile(sh);
  const fade = /exp\(-age \/ ([\d.]+)\), inWet\)/.exec(sh.vertexShader)?.[1];
  check(+fade === WATER.FADE && /diffuseColor\.a \*= vA;/.test(sh.fragmentShader), `what is drawn fades over the same ${WATER.FADE} s, and lets the lane lines show through`);
  st.dispose();
}
if (on(4)) {
  console.log("4. an exit to them");
  const forkOf = (C, road) => { for (let k = 0; k < C.at.length; k++) for (const [route, p] of Object.entries(C.at[k].layout?.paths ?? {})) if (String(C.at[k].layout.legs[p.to]?.road) === road) return { k, route, p }; return null; };
  for (const w of ["rain", "heavy"]) {
    const { sd, i } = roadLike(SEEDS, (q) => q.extra === w && q.kind !== "ridge"), s = layoutOf(sd, { sides: true }).sides[i];
    let es = newEndless(sd, { sections: true, vary: true, sides: true, car: DEFAULT_CAR, cond: { time: "day", season: "winter", weather: "clear" } }); const f = forkOf(es.world.course, `lanes-10${i}-0`), pol = swimmer(); let onIt = [], after = null;
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: f.p.stopAt - 60, off: 0, v: 28, psi: 0 } };
    for (let t = 0; t < 170 && !es.end && after == null; t += DT) { const es1 = { ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => a.player) } }; es = enTick(es1, pol(es1)); if (es.sec >= 100) onIt.push(es.cond.weather); else if (onIt.length && es.wx?.grip === 1) after = es.cond.weather; }
    console.log(`     case arose: ${s.name}, ${(onIt.length * DT).toFixed(0)} s on it`);
    check(weatherOn(s) === w && (w === "rain" ? /^(Rainy|Wet|Drizzle) / : /^(Downpour|Stormy|Flooded) /).test(s.name) && onIt.slice(120).every((x) => x === w) && onIt.length > 400 && after === "clear" && !es.end, `${w === "rain" ? "it rains" : "it pours"} on that road, and the highway is dry again after it`);
  }
  const all = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides), n = (x) => all.filter((q) => q.extra === x).length, pay = (x) => sidePay({ kind: "express", drivers: "good", extra: x });
  console.log(`     case arose: of ${all.length} side roads, ${["snow", "deep", "rain", "heavy", "racers"].map((x) => `${n(x)} ${x}`).join(", ")}, ${n(undefined)} with nothing more`);
  check(n("rain") > 10 && n("heavy") > 10 && pay("deep") > pay("snow") && pay("snow") >= pay("heavy") && pay("heavy") > pay("rain") && pay("rain") > pay(undefined), "both turn up, and the harder the weather the more a road pays");
}
if (on(5)) {
  console.log("5. harder to see through");
  const h = (w) => hazeFor(DEFAULT_CAR, w), stop = stopDistance(carIn(CARS[DEFAULT_CAR], "heavy"));
  const len = (w) => h(w).end - h(w).start;
  console.log(`     case arose: the haze closes in over ${len("clear")} m on a clear day, ${len("rain")} in rain and ${len("heavy")} in heavy rain, from ${h("heavy").start} m there; the car stops in ${stop.toFixed(0)}`);
  check(len("heavy") < 0.7 * len("rain") && h("heavy").start >= stop, "heavy rain shuts the road off sooner, and never nearer than you can stop");
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
