/* =====================================================================
   POINTS NEED PACE (game/pace.js; Jay, 16 December: "If you just sat in the right lane forever, going 50kmh what would eventually stop the player? This could be an easy way to AFK and unlock
   all the vehicles"; his pick, "Points need pace, and reward full throttle in some way"). What is held:
     1. THE RULE, on paceOf: on a 100 km/h road nothing at 50 or 60 km/h, half at 80, all of it at 100 and over, half as much again flat out (the throttle all but full at the limit or
        over), and never flat out below the limit however hard the throttle is down. paceWord says TOO SLOW, SPEED UP, nothing or FLAT OUT to match.
     2. NONE UNASKED, AND THE DRIVE UNCHANGED: a run without `pace` carries none of its keys; over 40 s, seed 2, the swimmer driving, the car and the distance are the same tick for tick
        with `pace` and without: pace only scales the score.
     3. SITTING AT 50 SCORES NOTHING: from the start, the Hatch held at 50 km/h by the swimmer, over 120 s on seeds 1-3, no point is scored once the car is down to 60 km/h; without `pace`
        the same drive scores over 1,000 (measured 1,706 [M]).
     4. FLAT OUT PAYS: from the same state at the limit or over, a tick with the throttle full scores FLAT times a metre's points, a tick at half throttle exactly one, the chain the same.
     5. SHOWN AND ASKED FOR: the Night Raster HUD carries the word (nightraster/hud.js hudOf), HighwayRun hands it paceWord on both HUDs, and Game.jsx asks every Endless run for pace.
   Sabotaged once each (16 December): enTick handing the chain the metres unscaled failed 3 (3 of 3 runs scored) and 4; paceOf without
   the flat-out factor failed 1 and 4.
   Usage: node tools/verify-pace.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { PACE, paceOf, paceWord } from "../src/game/pace.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { CARS } from "../src/game/cars.js";
import { limitAt } from "../src/sim/graph.js";
import { hudOf } from "../src/game/nightraster/hud.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const K = 3.6, L = 100 / K, near = (a, b) => Math.abs(a - b) < 1e-9;

console.log("1. THE RULE");
{
  const at = (kmh, slider = 0.5) => paceOf(kmh / K, L, slider);
  check(at(50).factor === 0 && at(60).factor === 0, `nothing at 50 or 60 km/h (${at(50).factor}, ${at(60).factor})`);
  check(near(at(80).factor, 0.5), `half at 80 (${at(80).factor})`);
  check(near(at(100).factor, 1) && near(at(140).factor, 1), `all at 100 and 140 off the throttle (${at(100).factor}, ${at(140).factor})`);
  check(at(140, 1).flat && near(at(140, 1).factor, PACE.FLAT) && near(at(100, PACE.FLAT_IN).factor, PACE.FLAT), `flat out at 140 and at 100, the throttle full: x${at(140, 1).factor}`);
  check(!at(90, 1).flat && near(at(90, 1).factor, 0.75) && !at(140, -1).flat, "never flat out below the limit, or braking");
  check(paceWord(at(50)) === "TOO SLOW: NO POINTS" && paceWord(at(80)) === "SPEED UP" && paceWord(at(120)) === null && paceWord(at(120, 1)) === `FLAT OUT ×${PACE.FLAT}` && paceWord(null) === null, "the words match");
}

console.log("2. NONE UNASKED, AND THE DRIVE UNCHANGED");
{
  const off = newEndless(2, { car: "hatch", sections: true }), on = newEndless(2, { car: "hatch", sections: true, pace: true });
  check(!("pace" in off) && on.pace === true, "only a run made with pace carries it");
  const pol = (car) => swimmer({ car: CARS[car], aimOfTop: 0.8 });
  const trace = (es0) => { const out = []; const fin = runEndless(es0, pol("hatch"), { maxS: 40, hook: (es) => out.push(`${es.me.s.toFixed(6)},${es.me.v.toFixed(6)},${(es.me.off ?? 0).toFixed(6)},${es.dist.toFixed(6)}`) }); return { out, fin }; };
  const a = trace(off), b = trace(on);
  const diff = a.out.findIndex((x, i) => x !== b.out[i]);
  check(a.out.length === b.out.length && diff < 0, `the same drive tick for tick over ${a.out.length} ticks${diff >= 0 ? ` (first difference at tick ${diff})` : ""}`);
  check(!("paceNow" in a.fin) && "paceNow" in b.fin, "only the paced run keeps paceNow");
}

console.log("3. SITTING AT 50 SCORES NOTHING");
{
  const notes = [];
  let bad = 0, ref = Infinity;
  for (const seed of [1, 2, 3]) for (const pace of [true, false]) {
    const es0 = newEndless(seed, { car: "hatch", sections: true, pace });
    let at60 = null;
    const fin = runEndless(es0, swimmer({ car: CARS.hatch, aimOfTop: 50 / K / CARS.hatch.top }), { maxS: 120, hook: (es) => { if (at60 == null && es.me.v <= 60 / K) at60 = es.score; } });
    if (pace) { if (fin.end || at60 == null || fin.score !== at60) bad++; notes.push(`${seed}: ${Math.round(at60 ?? NaN)} at 60 km/h, ${Math.round(fin.score)} after 120 s${fin.end ? ` (${fin.end.why})` : ""}`); }
    else ref = Math.min(ref, fin.score);
  }
  console.log("   " + notes.join(" | "));
  check(bad === 0, `with pace, no point once down to 60 km/h (${bad} of 3 runs scored)`);
  check(ref > 1000, `without pace the same drive scores ${Math.round(ref)} at least`);
}

console.log("4. FLAT OUT PAYS");
{
  let es = newEndless(1, { car: "hatch", sections: true, pace: true });
  const pol = swimmer({ car: CARS.hatch, aimOfTop: 0.75 });
  for (let i = 0; i < 400 && !(es.me.v >= limitAt(es.world.course, es.me) + 1); i++) es = enTick(es, pol(es));
  const lim = limitAt(es.world.course, es.me);
  check(es.me.v >= lim && !es.end, `a state at the limit or over (${(es.me.v * K).toFixed(0)} km/h)`);
  const tick = (slider) => { const n = enTick(es, { steer: 0, slider, signal: null }); return { per: (n.score - es.score) / (n.me.v * 0.05) / n.chain.mult, flat: n.paceNow.flat, v: n.me.v, mult: n.chain.mult }; };
  const full = tick(1), half = tick(0.5);
  check(full.flat && near(full.per, PACE.FLAT), `the throttle full: ${full.per.toFixed(4)} points a metre at x${full.mult}`);
  check(!half.flat && half.v >= lim && near(half.per, 1), `half throttle at ${(half.v * K).toFixed(0)} km/h: ${half.per.toFixed(4)} a metre`);
}

console.log("5. SHOWN AND ASKED FOR");
{
  const h = hudOf({ pace: "FLAT OUT ×1.5", paceFlat: true }), h0 = hudOf({});
  check(h.pace?.word === "FLAT OUT ×1.5" && h.pace.flat === true && h0.pace === null, "the Night Raster HUD carries the word, and none without it");
  const run = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), game = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/drawRasterHud\(ctx, size, \{ pace: paceWord\(hs\.paceNow\), paceFlat: !!hs\.paceNow\?\.flat,/.test(run) && /const pw = paceWord\(hs\.paceNow\);/.test(run), "HighwayRun hands paceWord to both HUDs");
  /* two: the run with the low camera and without (the 90-second test drive, a third, left the screen for the road test on 17 December, roadtest.js) */
  check((game.match(/newEndless\(endSeed, \{[^}]*pace: true \}\)/g) ?? []).length === 2 && !/newEndless\(endSeed, \{(?![^}]*pace: true)[^}]*\}\)/.test(game), "Game.jsx asks every Endless run for pace");
}

console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
