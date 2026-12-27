/* =====================================================================
   WATCH THE CRASH (watch.js; Jay, 15 December: keep the game going after a crash so the player can watch the outcome, then go again). What is held:
     1. WHICH ENDS ARE WATCHED: a crash is; leaving by a ramp or off the pavement is not.
     2. THE WORLD GOES ON: after a constructed crash, stepping with the hands off moves the traffic and the clock, brings the player's car to rest, and leaves the score, the distance and the chain as they were at the crash.
     3. THE TRAFFIC'S OWN CRASHES: over a few seeds, a car that runs into the wreck while it is watched is logged by the sim (crossing.js crashWith), with nothing in watch.js making it. Reported per seed; one must arise.
     4. THE BUTTONS: AGAIN and SCORE, each over the 44 px floor, in the signals' row, clear of the look buttons, the speed line and the throttle slider's track, on a 360 and a 412 px phone.
     5. THE CAMERA: the lens is the car's own at the crash, rises and pulls back by WATCH.up and WATCH.back, never past them, without a step back; the haze measured through the car's own lens is lowFog's.
     6. THE SCREEN (source text): the watch steps with HANDS_OFF, the run waits for a button while watched, AGAIN reaches Game.jsx as `again`, and Game.jsx keeps the best before it starts the next run.
   Usage: node tools/verify-watch.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/Game.jsx
import fs from "node:fs";
import { watched, HANDS_OFF, WATCH, watchRects, watchLens } from "../src/game/watch.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { signalRects } from "../src/game/signalbuttons.js";
import { lookRects } from "../src/game/glance.js";
import { LOW_CAM, RIG_CAM, lowFog, fogFor } from "../src/game/lowcam.js";
import { DEFAULT_CAR, RIG_ID } from "../src/game/cars.js";
import { DT } from "../src/sim/crossing.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. WHICH ENDS ARE WATCHED");
check(watched({ why: "contact" }) === true, "a crash is watched");
check(!watched({ why: "edge" }) && !watched({ why: "road" }) && !watched(null), "leaving by a ramp, leaving the pavement and no end are not");

/* A crash made by holding full throttle in the lane [the probe tools/measure/watch-pileup.mjs]. */
const crashed = (seed) => { let es = newEndless(seed); for (let n = 0; !es.end && n < 120 / DT; n++) es = enTick(es, { steer: 0, slider: 1, signal: null }); return es; };

console.log("2. THE WORLD GOES ON");
{
  const es0 = crashed(3);
  check(es0.end?.why === "contact", `the case arose: full throttle in the lane crashed at ${es0.world.t.toFixed(1)} s`);
  let es = es0;
  const others0 = new Map(es0.world.actors.filter((a) => !a.player && !a.crash).map((a) => [a.id, a.s]));
  for (let i = 0; i < 10 / DT; i++) es = enTick(es, HANDS_OFF);
  const moved = es.world.actors.filter((a) => others0.has(a.id) && a.s !== others0.get(a.id)).length;
  check(es.world.t - es0.world.t > 9.99, `the clock ran on ${(es.world.t - es0.world.t).toFixed(1)} s`);
  check(moved > 0, `the traffic moved: ${moved} of ${others0.size} cars that were driving at the crash`);
  check((es.me.v ?? 0) < 0.05, `the player's car came to rest with the hands off (${((es.me.v ?? 0) * 3.6).toFixed(1)} km/h after 10 s)`);
  check(es.score === es0.score && es.dist === es0.dist && es.chain === es0.chain && es.wave === es0.wave && es.end === es0.end, "the score, the distance, the chain, the wave and the end are the crash's own");
}

console.log("3. THE TRAFFIC'S OWN CRASHES (20 s watched, seeds 1 to 4)");
{
  let any = 0;
  for (const seed of [1, 2, 3, 4]) {
    let es = crashed(seed);
    if (es.end?.why !== "contact") { console.log(`     seed ${seed}: no crash to watch`); continue; }
    const t0 = es.world.t;
    for (let i = 0; i < 20 / DT; i++) es = enTick(es, HANDS_OFF);
    const later = (es.world.crashes ?? []).filter((c) => c.t > t0);
    console.log(`     seed ${seed}: ${later.length} more crash${later.length === 1 ? "" : "es"} in 20 s${later.length ? `, the first ${(later[0].t - t0).toFixed(1)} s after` : ""}  [M, this run]`);
    if (later.length) any++;
  }
  check(any > 0, `the case arose: a car ran into the wreck while it was watched in ${any} of 4 seeds, logged by the sim`);
}

console.log("4. THE BUTTONS");
for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }]) {
  const W = watchRects(size), row = { y: size.h - 52 - 56, h: 56 }, looks = lookRects(size), speed = { x: 0, y: size.h - 132, w: 200, h: 16 }, slider = { x: size.w - 64, y: 0, w: 64, h: size.h };
  check(W.map((r) => r.kind).join() === "again,score" && W.every((r) => r.w >= 44 && r.h >= 44), `${size.w} x ${size.h}: AGAIN and SCORE, each at least 44 px (${W[0].w} by ${W[0].h})`);
  check(W.every((r) => r.y === row.y && r.h === row.h) && !overlap(W[0], W[1]), "in the bottom row, where the signals stood until they moved to the middle of the left side (21 December; the row stated here: 52 px up, 56 tall), apart");
  check(W.every((r) => !looks.some((l) => overlap(r, l)) && !overlap(r, speed) && !overlap(r, slider)), `clear of the look buttons, the speed line and the slider's track (the row ends at ${W[1].x + W[1].w} px)`);
}
check(WATCH.armMs >= 300, `the buttons wait ${WATCH.armMs} ms before they take a tap`);

console.log("5. THE CAMERA");
for (const [name, lens] of [["car", LOW_CAM], ["truck", RIG_CAM]]) {
  check(watchLens(lens, 0) === lens, `${name}: at the crash the lens is the car's own`);
  let prev = lens, mono = true;
  for (let s = 0.1; s <= 10; s += 0.1) { const L = watchLens(lens, s); if (L.up < prev.up || L.back < prev.back || L.up > lens.up + WATCH.up + 1e-9 || L.back > lens.back + WATCH.back + 1e-9) mono = false; prev = L; }
  check(mono, `${name}: it rises and pulls back without a step back, never past ${WATCH.up} m up and ${WATCH.back} m back`);
  const late = watchLens(lens, 10);
  check(Math.abs(late.up - lens.up - WATCH.up) < 0.01 && Math.abs(late.back - lens.back - WATCH.back) < 0.01 && late.fov === lens.fov && late.look === lens.look, `${name}: after 10 s it is ${late.up.toFixed(2)} m up, ${late.back.toFixed(2)} m back, the same fov and aim`);
}
{ const a = lowFog(DEFAULT_CAR), b = fogFor(DEFAULT_CAR, LOW_CAM), c = lowFog(RIG_ID), d = fogFor(RIG_ID, RIG_CAM); check(a.near === b.near && a.far === b.far && c.near === d.near && c.far === d.far, "the haze through the car's own lens is lowFog's, for a car and the truck"); }
{ const a = fogFor(DEFAULT_CAR, LOW_CAM), b = fogFor(DEFAULT_CAR, watchLens(LOW_CAM, 10)); check(b.near > a.near && b.far > a.far, `pulled back, the haze is further from the camera (${a.near.toFixed(0)} to ${b.near.toFixed(0)} m), so it stays where it was on the road`); }

console.log("6. THE SCREEN (source text)");
{
  const src = fs.readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), game = fs.readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/if \(watching\) \{ hs = \(together\?\.tick \?\? enTick\)\(hs, HANDS_OFF\); continue; \}/.test(src), "the watch steps the world with the hands off");   // `together`: the two-phone proof's own branch, 27 December 2026
  check(/if \(endless && watched\(hs\.end\)\) watchAt = now;/.test(src) && /watchAt == null \? now - endAt >= AFTER_END : leave != null/.test(src), "a watched end waits for a button; any other ends as before");
  check(/leave === "again" \? \{ again: true \}/.test(src), "AGAIN reaches the screen as `again`");
  const i = game.indexOf("if (v.again) { playEndless(car); return; }"), j = game.indexOf("const nb = betterBest(best, v.score)");
  check(i > 0 && j > 0 && j < i, "Game.jsx keeps the best before AGAIN starts the next run");
}

console.log(failed ? `verify-watch: ${failed} FAILED` : "verify-watch: all ok");
process.exit(failed ? 1 : 0);
