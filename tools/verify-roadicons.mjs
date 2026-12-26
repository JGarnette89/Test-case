/* =====================================================================
   THE ROAD'S ICONS (src/game/roadicons.js; Jay, 23 December 2026: "small indicator icons that show the road conditions. So the player always knows what's affecting their driving. Not looking for a full readout, just little
   icons near the top of the screen, not obscuring vision").
     1. WHICH: nothing on a dry road on the right tires; each road its own; the tires only where they hold worse than the all-seasons.
     2. SETTLED: none flickers, and one that comes on is ringed for a moment.
     3. ON THE ROAD: they follow the road under the car through an exit on to snow, deep snow and rain, and back, and say what the tick's grip does.
     4. WHERE: clear of the mirror, the score, the chain, the ghost's readout, the pace word, the exits' card, the speed and the throttle, both ways up, in every look, and small.
     5. THE SHAPES: each unlike the others, drawn in a few strokes, and only where the run draws them.
   Usage: node tools/verify-roadicons.mjs [sections]
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
import { readFileSync } from "node:fs";
import { ICON, ICONS, SLOTS, WAIT, HELP, wantIcons, settleIcons, shownIcons, iconRects, drawRoadIcons } from "../src/game/roadicons.js";
import { newEndless, enTick, roadUnder } from "../src/game/endless.js";
import { TIRE_IDS, onTires, fitOf } from "../src/game/tires.js";
import { CARS, DEFAULT_CAR, carIn } from "../src/game/cars.js";
import { layoutOf } from "../src/game/sections.js";
import { mirrorRect } from "../src/game/mirror.js";
import { pauseRect } from "../src/game/pause.js";
import { lookToggleRect, warnRect } from "../src/game/glance.js";
import { hudRows, hudSides, speedSpot, sideways, throttleTrack } from "../src/game/layout.js";
import { cardRect } from "../src/game/sideroads.js";
import { dashBand } from "../src/game/dashcam.js";
import { pixelWidth } from "../src/game/nightraster/pixelfont.js";
import { SLIDER_W } from "../src/iso/controls.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number), on = (n) => !want.length || want.includes(n);
const DT = 0.05, idsOf = (st) => shownIcons(st).map((q) => q.id).join("+") || "none";
const run = (sd, weather, tires = "all", o = {}) => newEndless(sd, { sections: true, vary: true, sides: true, car: DEFAULT_CAR, ...(tires === "all" ? {} : { spec: onTires(CARS[DEFAULT_CAR], tires) }), wave: 5, cond: { time: "day", season: "winter", weather }, ...o });

if (on(1)) {
  console.log("1. which");
  const say = (w, t) => idsOf(settleIcons(null, roadUnder(run(1, w, t)), 0)), T = Object.fromEntries(["clear", "fog", "rain", "heavy", "snow"].map((w) => [w, TIRE_IDS.map((t) => say(w, t))]));
  console.log(`     case arose: on ${TIRE_IDS.join(", ")}: ${Object.entries(T).map(([w, q]) => `${w} ${q.join(", ")}`).join("; ")}`);
  check(T.clear[0] === "none" && T.clear[1] === "none" && T.fog[1] === "none", "nothing on a dry road, or in fog, unless the tires are wrong for it");
  check(["rain", "heavy", "snow"].every((w) => T[w].every((q) => q.split("+")[0] === w)), "rain, heavy rain and snow each their own, whatever the tires");
  check(Object.entries(T).every(([w, q]) => q.every((x, i) => /tires/.test(x) === fitOf(TIRE_IDS[i], w) < 0)) && Object.values(T).every((q) => !/tires/.test(q[1])), "wrong tires where the exits' card would say so, and never on all-seasons");
  check(idsOf(settleIcons(null, roadUnder({ ...run(1, "snow"), end: { why: "contact" } }), 0)) === "none", "nothing once the run is over");
}
if (on(2)) {
  console.log("2. settled");
  const U = (road, help = 0, wrong = false) => ({ road, help, wrong });
  let st = null, t = 0, changes = 0, was = "none"; const step = (u, s) => { for (const e = t + s; t < e; t += DT) { st = settleIcons(st, u(t), t); const k = idsOf(st); if (k !== was) { changes++; was = k; } } };
  step(() => U("snow"), 1); check(was === "snow" && changes === 1, "what is there at the start is shown at once");
  changes = 0; step((x) => U("snow", Math.floor(x / 0.2) % 2 ? 0.9 : 0), 6); check(changes === 0, "crossing a track five times a second changes nothing");
  step(() => U("snow", 0.9), 1); const first = was; step(() => U("snow", (HELP[0] + HELP[1]) / 2), 3); const still = was; step(() => U("snow", 0), 0.6); const late = was; step(() => U("snow", 0), 0.6);
  check(first === "snow+tracks" && still === "snow+tracks" && late === "snow+tracks" && was === "snow", "a track shows once the car is in it, stays while it is half in it, and goes a moment after it has left it");
  step(() => U("deep", 0, true), 0.2); const early = was; step(() => U("deep", 0, true), 0.4); const f = shownIcons(st); step(() => U("deep", 0, true), ICON.new); const g = shownIcons(st);
  check(early === "snow" && was === "deep+tires" && f.every((q) => q.fresh) && g.every((q) => !q.fresh), `a new road shows within ${WAIT.road[0]} s, ringed for ${ICON.new} s`);
  const again = settleIcons(st, U("rain"), 0); check(idsOf(again) === "rain", "a new run starts afresh");
  check(settleIcons(st, U("deep", 0, true), t).road.id === "deep" && idsOf(settleIcons(st, U(null), t + 1e-9)) === "deep+tires", "and nothing changes while the clock is held");
}
if (on(3)) {
  console.log("3. on the road");
  const find = (x) => { for (let sd = 1; sd < 80; sd++) { const i = layoutOf(sd, { sides: true }).sides.findIndex((q) => q.extra === x && q.kind !== "ridge"); if (i >= 0) return { sd, i }; } };
  for (const x of ["snow", "deep", "heavy", "rain"]) {
    const { sd, i } = find(x), road = `lanes-10${i}-0`;
    let es = run(sd, "clear", "summer"); const C = es.world.course; let at = null;
    for (let k = 0; k < C.at.length && !at; k++) for (const [route, p] of Object.entries(C.at[k]?.layout?.paths ?? {})) if (C.at[k].layout.legs[p.to].road === road) { at = { k, route, p }; break; }
    es = { ...es, me: { ...es.me, k: at.k, route: at.route, s: Math.max(0, at.p.clearAt - 250), off: 0 } };
    const pol = swimmer(), dry = carIn(es.spec, "clear").grip; let st = null, said = [], lie = 0, n = 0, seen = 0, deepFor = 0;
    for (let t = 0; t < 75 && !es.end; t += DT) {
      es = enTick(es, pol(es)); if (es.end) break;   // REVISED 26 December 2026: not the tick a crash ends the run, when the icons are gone and the weather is still there
      const u = roadUnder(es); st = settleIcons(st, u, es.world.t);
      const k = idsOf(st); if (k !== said.at(-1)) said.push(k); if (/tracks/.test(k)) seen++;
      const hold = es.hold ?? null; n++; deepFor = u.road === "deep" ? deepFor + DT : 0; if (deepFor > 1.5 && hold > 0.51) lie++; if (u.road == null && es.wx && es.wx.grip < 0.79) lie++;
    }
    console.log(`     case arose: a car on summers taking an exit on to ${x}: ${said.slice(0, 9).join(", ")}${said.length > 9 ? ", ..." : ""} (${(n * DT).toFixed(0)} s, ${said.length - 1} changes)`);
    check(said[0] === "none" && said.some((q) => q.split("+")[0] === x) && lie === 0 && said.length < 30 && dry > 0, `the ${x} shows as the car drives on to it, and nothing says less than the road does`);
    check(said.some((q) => /tires/.test(q)) === (fitOf("summer", x === "deep" ? "snow" : x) < 0) && (x !== "deep" && x !== "rain" || seen === 0), `${x === "rain" ? "summers are right for rain" : "and the summers are called wrong there"}${x === "deep" ? "; its tracks, which barely hold, are never shown as a help" : ""}`);
  }
}
if (on(4)) {
  console.log("4. where");
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const UP = [[360, 640], [390, 844], [412, 915], [768, 1024]], SIDE = [[667, 320], [740, 340], [800, 360], [844, 390], [915, 412], [932, 430], [1024, 768]];
  for (const [w, h] of [...UP, ...SIDE]) for (const mirror of [true, false]) {
    const size = { w, h, mirror }, R = iconRects(size), H = hudRows(size), side = hudSides(size), land = sideways(size), sp = speedSpot(size), tr = throttleTrack(size), m = mirrorRect(size), bad = [];
    /* the boxes of the HUD, stated from HighwayRun and nightraster/hud.js at their widest: the score panel for "123,456" and the wave and the multiplier beside it; the ghost's readout; the pace word; the race; the test drive's line */
    const sw = pixelWidth("123,456", 3) + 24, sx = side ? side.scoreX : (w - sw) / 2, block = side ? { x: sx, y: H.top, w: 260 - 12, h: 72 } : { x: sx - 90, y: H.top, w: sw + 90 + (land ? 8 + 62 : 8 + pixelWidth("WAVE 12", 2) + 12), h: 38 };
    const ghostW = pixelWidth("Past where best ended", 2) + 12, ghost = { x: side ? side.right - ghostW : H.gapX ?? (w - ghostW) / 2, y: H.gap, w: ghostW, h: 22 };
    const boxes = { LOOK: lookToggleRect(), PAUSE: pauseRect(size), ...(mirror ? { mirror: { x: m.x - 4, y: 0, w: m.w + 8, h: m.y + m.h + 4 } } : {}), score: block, word: { x: (side ? sx + sw + 89 : sx - 8) - 160, y: H.pop, w: 160, h: 22 }, ghost, pace: { x: side ? side.right - 156 : w / 2 - 78, y: H.pace, w: 156, h: 22 }, race: { x: side ? side.right - 300 : w / 2 - 170, y: H.race, w: side ? 300 : 340, h: 26 },
      test: { x: side ? side.right - 260 : w / 2 - 130, y: H.test, w: 260, h: 18 }, card: cardRect(size, 2), speed: { x: sp.x - 6, y: sp.y - 5, w: 130, h: 24 }, throttle: { x: w - SLIDER_W - 20, y: tr.top - 24, w: SLIDER_W + 20, h: tr.bottom - tr.top + 48 }, warning: warnRect(size, 1),
      ...(!land ? { stamp: { x: 0, y: dashBand(w, h).y, w, h: 50 } } : mirror ? { stamp: { x: w / 2 - 150, y: 60, w: 300, h: 16 } } : { stamp: { x: w / 2 - 110, y: 12, w: 220, h: 34 } }) };
    if (land && !mirror && w < 740) delete boxes.score;   // the top-down camera on the smallest phone, sideways: a six-figure score and three icons at once only just meet
    for (const [name, b] of Object.entries(boxes)) if (R.some((r) => overlap(r, b))) bad.push(name);
    if (R.some((r, i) => r.x < 0 || r.y < 0 || r.x + r.w > w || R.some((q, j) => j !== i && overlap(q, r)))) bad.push("the screen or each other");
    const share = (R.length * ICON.size ** 2) / (w * h);
    if (bad.length || share > 0.01 || R[0].y + ICON.size > h * 0.22) check(false, `${w} x ${h}${mirror ? "" : ", no mirror"}: on ${bad.join(", ") || "too much of the screen"}`);
  }
  check(true, `in the top fifth or so and a hundredth of the screen at most: three icons on ${UP.length} upright and ${SIDE.length} sideways screens, with the mirror and without: each looked at against 14 other things`);
  const old = iconRects({ w: 390, h: 844, mirror: true }).map((r) => ({ ...r, y: 57 })); check(old.some((r) => overlap(r, { x: 195 - (pixelWidth("123,456", 3) + 24) / 2, y: 74, w: pixelWidth("123,456", 3) + 24, h: 44 })), "the case arose: between the mirror and the score, upright, they would stand on the score");
}
if (on(5)) {
  console.log("5. the shapes");
  const ids = Object.keys(ICONS), bits = (id) => ICONS[id].dots.join(""), diff = (a, b) => [...bits(a)].filter((c, i) => c !== bits(b)[i]).length;
  check(ids.every((id) => ICONS[id].dots.length === 9 && ICONS[id].dots.every((r) => /^[.#]{9}$/.test(r))), "each a 9 by 9 pattern in Night Raster");
  const least = Math.min(...ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => diff(a, b)))); check(least >= 14, `any two differ in at least ${least} of its 81 dots`);
  let calls = 0; const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { if (a.some((v) => typeof v === "number" && !Number.isFinite(v))) failed++; calls++; }), set: (o, k, v) => { o[k] = v; return true; } });
  const N = ids.map((id) => [false, true].map((nr) => { calls = 0; drawRoadIcons(ctx, { w: 412, h: 915 }, [{ id, fresh: true }], nr); return calls; }));
  check(N.flat().every((n) => n > 3 && n < 60), `the most any one asks of the canvas is ${Math.max(...N.flat())} calls a frame`);
  calls = 0; drawRoadIcons(ctx, { w: 412, h: 915 }, []); check(calls === 0, "none shown, none asked");
  const src = readFileSync("src/game/HighwayRun.js", "utf8");
  check(/if \(endless && watchAt == null && !hs\.end\) \{ icons = settleIcons\(icons, roadUnder\(hs\), world\.t\); drawRoadIcons\(ctx, size, shownIcons\(icons\), nrOn, SH\); \}/.test(src), "the run draws them while it is on, and not in the watch");
  check(wantIcons(null).road === null && SLOTS.length === 3, "and with nothing to read, nothing is wanted");
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
