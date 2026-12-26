/* =====================================================================
   THE STATS (src/game/stats.js; Jay, 24 December: "Give me a show stats option in the menu, so I can give real feedback on performance"). Expectations are stated here, not read from the module.
     1. A steady 60 a second reads 60 FPS and LOW 60, with no hitch; one second at 30 among them reads LOW 30 while FPS comes back to 60, the 90 a second of a faster screen reads 90.
     2. ONE 200 ms picture is a hitch and the longest; the first second and a half, when the shaders are made, counts for neither LOW nor the hitches; nothing is counted twice.
     3. The full lines say the average, the lowest, the hitches, the game's own work, the look, the conditions, the car, the screen and the build.
     4. WHERE THEY STAND, on phones of every size both ways up: on the screen, clear of the LOOK toggle, PAUSE, the mirror, the throttle, the score's rows, the road's icons, the speed and every button; the pause screen's
        switch clear of the sound's and the ghost's and of the menu; the full sheet clear of the menu and of the switches.
     5. THEY COST LITTLE: two boxes of text at most a picture, and the words made again once a second and no oftener.
     6. THE WIRING (source text): off by default and remembered; measured only while the run is not paused; drawn only where they are on; handed to the end card.
   SABOTAGE (24 December), each put back after: LOW taken from the first second too: section 2 failed. The place upright moved to y 100: section 4 failed on all four upright phones. `st.lines = null` for each picture: section 5 failed.
   Usage: node tools/verify-stats.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { newStats, noteFrame, driveLines, fullLines, statsRect, statsButton, sheetRect, drawStats, HITCH_MS } from "../src/game/stats.js";
import { pauseRect, pauseMenuRects } from "../src/game/pause.js";
import { lookToggleRect, lookRects } from "../src/game/glance.js";
import { mirrorRect } from "../src/game/mirror.js";
import { iconRects } from "../src/game/roadicons.js";
import { ghostRect } from "../src/game/runghost.js";
import { soundRect } from "../src/game/sound.js";
import { hudRows, speedSpot } from "../src/game/layout.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";
import { SLIDER_W } from "../src/iso/controls.js";

let fails = 0, passes = 0;
const check = (ok, what) => { if (ok) passes++; else { fails++; console.log("  FAIL", what); } };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const run = (...parts) => { const st = newStats(); for (const [n, ms, work = 4] of parts) for (let i = 0; i < n; i++) noteFrame(st, ms, work); return st; };

console.log("1. the rate");
{
  const a = run([600, 1000 / 60]); check(a.fps === 60 && a.low === 60 && a.hitches === 0, `steady: ${a.fps}, low ${a.low}, ${a.hitches} hitches`);
  const b = run([300, 1000 / 60], [32, 1000 / 30], [200, 1000 / 60]); check(b.fps === 60 && b.low >= 29 && b.low <= 31 && b.hitches === 0, `a slow second: ${b.fps}, low ${b.low}`);
  const c = run([900, 1000 / 90]); check(c.fps === 90 && c.low === 90, `a 90 a second screen: ${c.fps}`);
  check(driveLines(b).join("|") === `60 FPS|LOW ${b.low}`, driveLines(b).join(" "));
  check(driveLines(newStats()).join("|") === "-- FPS|LOW --", "before the first second, dashes");
}
console.log("2. the hitches");
{
  const a = run([300, 1000 / 60], [1, 200], [120, 1000 / 60]); check(a.hitches === 1 && Math.round(a.longest) === 200, `one picture of 200 ms: ${a.hitches} hitch, longest ${a.longest.toFixed(0)}`);
  const b = run([10, 140], [400, 1000 / 60]); check(b.hitches === 0 && b.low >= 59 && b.longest < 20, `a slow start of 1.4 s is left out: low ${b.low}, ${b.hitches} hitches`);
  const c = run([300, 1000 / 60], [5, HITCH_MS]); check(c.hitches === 0, "a picture of 50 ms is not yet one");
  const d = run([300, 1000 / 60], [1, 0], [1, NaN], [1, -5]); check(d.all.n === 300, "a picture with no time to it is not counted");
}
console.log("3. the full lines");
{
  const L = fullLines(run([300, 1000 / 60, 7], [1, 90, 7]), { look: "Night Raster", time: "night", weather: "rain", car: "Pony", w: 412, h: 915, scale: 2, build: "abc1234 built" }), all = L.join("\n");
  check(L.length === 6 && ["59 FPS average", "lowest", "1 hitch, longest 90 ms", "Game work 7.0 of", "Night Raster, night, rain, Pony", "412 x 915", "2x", "abc1234"].every((s) => all.includes(s)), all.replaceAll("\n", " | "));
  check(!/undefined|NaN|null/.test(fullLines(newStats(), { w: 1, h: 1, scale: 1 }).join()), "and nothing odd before the first picture");
}
console.log("4. where they stand");
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
for (const s0 of [[320, 568], [360, 640], [390, 844], [412, 915], [568, 320], [667, 375], [844, 390], [915, 412]]) {
  const size = { w: s0[0], h: s0[1], mirror: true }, wide = size.w > size.h, r = statsRect(size), R = hudRows(size), sp = speedSpot(size), name = `${size.w} x ${size.h}`;
  const lines = wide ? [{ kind: "score and multiplier", x: 12, y: R.top, w: 260, h: 70 }] : [{ kind: "multiplier and its word", x: 0, y: R.top, w: size.w, h: 66 }, { kind: "pace word", x: 0, y: R.pace, w: size.w, h: 22 }, { kind: "best run's line", x: 0, y: R.gap, w: size.w, h: 22 }];
  const things = [lookToggleRect(size), pauseRect(size), mirrorRect(size), { kind: "throttle", x: size.w - SLIDER_W, y: 0, w: SLIDER_W, h: size.h }, ...iconRects(size).map((q) => ({ kind: "icon", ...q, w: q.w ?? 24, h: q.h ?? 24 })), { kind: "speed", x: sp.x - 4, y: sp.y - 5, w: 130, h: 24 }, ...lookRects(size), ...(signalRects(size) ?? []), hornRect(size), ...lines];
  const hit = things.filter((q) => q && over(r, q)).map((q) => q.kind);
  check(r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && r.y + r.h <= size.h * (wide ? 0.25 : 0.35), `${name}: the two lines are on the screen and up in the sky`);
  check(!hit.length, `${name}: they touch nothing (${hit.join(", ")})`);
  const b = statsButton(size), M = pauseMenuRects(size), sh = sheetRect(size, M);
  check(b.h >= 44 && b.w >= 44 && b.x + b.w <= size.w && b.y + b.h <= size.h && ![soundRect(size), ghostRect(size), ...M].some((q) => over(b, q)), `${name}: the switch, 44 px or more, is clear of the sound, the ghost and the menu`);
  check(sh.x >= 0 && sh.y >= 0 && sh.x + sh.w <= size.w && sh.y + sh.h <= size.h && ![b, ...M].some((q) => over(sh, q)), `${name}: the full sheet (${sh.w} by ${sh.h}) is on the screen and clear of the menu and the switch`);
}
console.log("5. what they cost");
{
  let calls = 0; const ctx = { fillRect() { calls++; }, fillText() { calls++; }, save() {}, restore() {}, drawImage() { calls++; } }, st = run([200, 1000 / 60]);
  drawStats(ctx, { w: 412, h: 915 }, st, {}); check(calls === 3, `one box and two lines (${calls} calls)`);
  const seen = new Set(); for (let i = 0; i < 300; i++) { noteFrame(st, 1000 / 60, 4); seen.add(driveLines(st)); }
  check(seen.size <= 7, `in five seconds the words are made ${seen.size} times`);
}
console.log("6. the wiring");
{
  const run = src("../src/game/HighwayRun.js"), game = src("../src/game/Game.jsx");
  check(/statsOn = false, onStatsOn = null/.test(run) && /useState\(false\), \[statsNote/.test(game) && /writeJSON\(STATS_KEY, v\)/.test(game) && /statsOn: statsRef\.current, onStatsOn: pickStats/.test(game), "off until turned on, and remembered");
  check(/if \(lowOn && !paused\) noteFrame\(stats, raw, performance\.now\(\) - w0\);/.test(run), "measured while the run runs");
  check(/if \(lowOn && statsShown && !paused && watchAt == null\) drawStats\(/.test(run) && /if \(statsShown\) drawSheet\(/.test(run), "drawn only where they are on, in full while paused");
  check(/tell\(statsShown \? \{ \.\.\.v, stats: sheet\(\) \} : v, run\)/.test(run) && /endRes\.stats && \(/.test(game), "and handed to the end card where they are on");
  check(!/setState|useState/.test(src("../src/game/stats.js")), "no React state in them");
}
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
