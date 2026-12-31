/* =====================================================================
   PAUSE (pause.js; Jay, 16 December: "Pause is a great start, should be light"). What is held:
     1. THE PLACES: the PAUSE button in the top right, at least 44 px each way, above the score (74 px down) and the throttle slider's track (SLIDER_TOP), clear of the LOOK toggle, the look buttons, the signals, the horn,
        AGAIN and SCORE, on a 360 and a 412 px phone; the menu's three buttons on the screen, on the floor, apart from each other.
     2. WHEN A RUN CAN BE PAUSED: Endless, before it ends, never in the watch after a crash.
     3. THE GAME'S OWN LOOP (src/game/HighwayRun.js bundled by vite, run in Node with a stand-in canvas and renderer, as verify-freelook does), in the low camera and the 3D chase look:
        a. the PAUSE button is drawn and the world moves;
        b. a tap on it stops the world's clock dead, draws PAUSED with RESUME, RESTART and QUIT, and hides the button;
        c. RESUME starts the clock again; P pauses and Escape resumes; the page going hidden pauses;
        d. QUIT ends the run to the end card (why "quit", no `again`), RESTART ends it with `again` (Game.jsx starts a fresh run);
        e. in the watch after a crash the button is not drawn, P does nothing, and Escape is still SCORE.
     4. THE WORDS: the end card has words for a quit (endless.js END_WORDS), and Game.jsx starts a fresh run on `again`.
   Sabotaged when written (16 December): the step loop and the frame time both left running while paused (7 lines caught), and the pause allowed in the watch (4 lines caught).
   Usage: node tools/verify-pause.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/Game.jsx
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { pauseRect, pauseMenuRects, canPause, PAUSE_TITLE } from "../src/game/pause.js";
import { lookPickRect } from "../src/game/dashcam.js";
import { soundRect } from "../src/game/sound.js";
import { ghostRect } from "../src/game/runghost.js";
import { statsButton } from "../src/game/stats.js";
import { lookRects, lookToggleRect } from "../src/game/glance.js";
import { watchRects, WATCH } from "../src/game/watch.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";
import { SLIDER_TOP, SLIDER_W } from "../src/iso/controls.js";
import { newEndless, withLowCam, enTick, END_WORDS } from "../src/game/endless.js";
import { DEFAULT_CAR } from "../src/game/cars.js";
import { createStage } from "../src/game/three/stage.js";
import { DT } from "../src/sim/crossing.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

console.log("1. THE PLACES");
for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }]) {
  const b = pauseRect(size), others = [lookToggleRect(), ...lookRects(size), ...signalRects(size), hornRect(size), ...watchRects(size), { x: size.w - SLIDER_W, y: SLIDER_TOP, w: SLIDER_W, h: size.h - SLIDER_TOP }];
  check(b.w >= 44 && b.h >= 44, `${size.w} x ${size.h}: the button is ${b.w} by ${b.h} px`);
  check(b.x > size.w * 0.7 && b.x + b.w <= size.w && b.y >= 0 && b.y + b.h <= 74 && b.y + b.h <= SLIDER_TOP, `in the top right (${b.x}, ${b.y}), above the score and the slider's track`);
  check(others.every((r) => !overlap(b, r)), "clear of the LOOK toggle, the look buttons, the signals, the horn, AGAIN, SCORE and the slider's track");
  const m = pauseMenuRects(size);
  check(m.map((r) => r.kind).join() === "resume,restart,quit", `the menu: ${m.map((r) => r.label).join(", ")}`);
  check(m.every((r) => r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && r.y + r.h <= size.h), "each on the floor and on the screen");
  check(m.every((r, i) => m.every((s, j) => i === j || !overlap(r, s))), "apart from each other");
  check(m[0].y > size.h * 0.6 && m[0].w * m[0].h > m[1].w * m[1].h && m[0].w * m[0].h > m[2].w * m[2].h, "RESUME is the largest of them, in the lower part of the screen where a thumb is (28 December)");
}

console.log("2. WHEN A RUN CAN BE PAUSED");
check(canPause(true, null, false), "an Endless run under way");
check(!canPause(true, { why: "contact" }, false) && !canPause(true, { why: "contact" }, true), "not once it has ended, nor in the watch");
check(!canPause(false, null, false), "not the highway round (Endless only)");

/* ------------------------------------------------------------------ 3. the game's own loop */
const W = 412, H = 915;
let HW = null;
async function loop() {
  if (HW) return HW;
  const { build } = await import("vite");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "pause-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/HighwayRun.js"), output: { format: "es", entryFileNames: "run.mjs" } } }, esbuild: { jsx: "automatic" } });
  HW = await import(pathToFileURL(path.join(tmp, "run.mjs")).href);
  return HW;
}
function textCtx(drawn) {
  const stub = () => new Proxy(function () {}, { get: (_, p) => (p === "width" ? 0 : stub()), apply: () => stub() });
  return new Proxy({}, {
    get(t, p) { if (p in t) return t[p]; if (p === "fillText") return (s) => drawn.push(String(s)); if (p === "measureText") return (s) => ({ width: 7 * String(s).length }); if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop() {} }); return () => stub(); },
    set(t, p, v) { t[p] = v; return true; },
  });
}
const standIn = () => ({ shadowMap: {}, debug: {}, outputColorSpace: "", toneMapping: 0, toneMappingExposure: 1, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, setRenderTarget() {}, clear() {}, dispose() {}, forceContextLoss() {}, render() {} });

/* The run `lead` s before a crash made by holding full throttle in the lane (as verify-freelook's). */
function beforeCrash(seed, car, lead) {
  let es = withLowCam(newEndless(seed, { car })), tape = [es];
  for (let n = 0; !es.end && n < 120 / DT; n++) { es = enTick(es, { steer: 0, slider: 1, signal: null }); tape.push(es); if (tape.length > 200) tape.shift(); }
  if (es.end?.why !== "contact") return null;
  return tape[Math.max(0, tape.length - 1 - Math.round(lead / DT))];
}

async function play(hs0, { low = true, raster = false, carry = null } = {}) {
  const { runHighwayDrive } = await loop();
  const L = {}, drawn = [], canvas = { clientWidth: W, clientHeight: H, width: 0, height: 0, addEventListener: (t, fn) => { L[t] = fn; }, removeEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  canvas.getContext = () => textCtx(drawn);
  const hz = { ...canvas, getContext: () => textCtx([]) }, keys = {}, docL = {};
  const doc = { visibilityState: "visible", createElement: () => hz, addEventListener: (t, fn) => { docL[t] = fn; }, removeEventListener() {} };
  const win = { devicePixelRatio: 1, addEventListener: (t, fn) => { (keys[t] ??= []).push(fn); }, removeEventListener() {}, document: doc };
  let pending = null, p = null, now = 1000;
  const ended = [], looked = [];
  const makeStage = () => { const st = createStage({}, { renderer: standIn() }); const f = st.frame; st.frame = (q) => { p = q; return f(q); }; return st; };
  runHighwayDrive({ canvas, gl: {}, hs0, low, raster, makeStage, win, raf: (fn) => { pending = fn; return 1; }, cancel: () => { pending = null; }, onEnd: (v) => ended.push(v), carry, onLook: (...a) => looked.push(a) });
  globalThis.performance.now = () => now;
  const frame = () => { drawn.length = 0; const fn = pending; pending = null; fn?.(now); now += 50; return { text: drawn.slice(), t: p?.t }; };
  const ptr = (t, id, at) => L[t]?.({ pointerId: id, clientX: at.x, clientY: at.y });
  const tap = (id, r) => { ptr("pointerdown", id, centre(r)); ptr("pointerup", id, centre(r)); };
  const key = (k, type = "keydown") => { for (const fn of keys[type] ?? []) fn({ type, key: k, repeat: false, preventDefault() {} }); };
  const hide = () => { doc.visibilityState = "hidden"; docL.visibilitychange?.(); doc.visibilityState = "visible"; };
  return { frame, tap, key, hide, ended, looked, alive: () => pending != null };
}
const size = { w: W, h: H }, btn = pauseRect(size), menu = Object.fromEntries(pauseMenuRects(size).map((r) => [r.kind, r]));
const showsMenu = (text) => text.includes(PAUSE_TITLE) && ["Resume", "Restart", "End run"].every((l) => text.includes(l));   // REVISED 28 December: the words as the menu says them (menu/onroad.js); they were RESUME, RESTART and QUIT
const showsButton = (text) => text.includes(btn.label);
const frames = (run, n) => { let f = null; for (let i = 0; i < n; i++) f = run.frame(); return f; };

console.log("3. THE GAME'S OWN LOOP");
for (const [name, low] of [["low camera", true], ["3D chase look", false]]) {
  const hs0 = low ? withLowCam(newEndless(5, { car: DEFAULT_CAR })) : newEndless(5, { car: DEFAULT_CAR });
  const run = await play(hs0, { low });
  /* a */
  let f = frames(run, 2); const t0 = f.t;
  f = frames(run, 30);
  check(showsButton(f.text) && !showsMenu(f.text), `${name}: the PAUSE button is drawn and the menu is not`);
  check(f.t > t0 + 1, `${name}: the case arose, the world moves (${t0.toFixed(2)} s to ${f.t.toFixed(2)} s)`);
  /* b */
  run.tap(1, btn); f = run.frame(); const tp = f.t;
  f = frames(run, 40);
  check(f.t === tp, `${name}: paused, the world\'s clock stands still for 2 s (${tp.toFixed(2)} s)`);
  check(showsMenu(f.text) && !showsButton(f.text), `${name}: PAUSED, RESUME, RESTART and QUIT are drawn and the PAUSE button is not`);
  /* c */
  run.tap(2, menu.resume); f = frames(run, 20);
  check(f.t > tp + 0.5 && !showsMenu(f.text) && showsButton(f.text), `${name}: RESUME, and the clock runs again (${f.t.toFixed(2)} s)`);
  run.key("p"); f = run.frame(); const tk = f.t; f = frames(run, 20);
  check(f.t === tk && showsMenu(f.text), `${name}: P pauses`);
  run.key("Escape"); f = frames(run, 20);
  check(f.t > tk + 0.5 && !showsMenu(f.text), `${name}: Escape resumes`);
  run.hide(); f = run.frame(); const th = f.t; f = frames(run, 20);
  check(f.t === th && showsMenu(f.text), `${name}: the page going hidden pauses the run`);
  run.key("p");
  /* d */
  run.key("p"); run.frame(); run.tap(3, menu.quit); frames(run, 2);
  check(run.ended.length === 1 && run.ended[0].why === "quit" && !run.ended[0].again && Number.isFinite(run.ended[0].score) && !run.alive(), `${name}: QUIT ends the run to the end card (${JSON.stringify(run.ended[0] ?? null)})`);
}
{
  const run = await play(withLowCam(newEndless(5, { car: DEFAULT_CAR })));
  frames(run, 10); run.tap(1, btn); run.frame(); run.tap(2, menu.restart); frames(run, 2);
  check(run.ended.length === 1 && run.ended[0].again === true && run.ended[0].why === "quit" && !run.alive(), "RESTART ends the run with `again`, so a fresh run starts");
  const r2 = await play(withLowCam(newEndless(5, { car: DEFAULT_CAR })), { raster: true });
  frames(r2, 5); r2.tap(1, btn); let f = r2.frame(); const t = f.t; f = frames(r2, 10);
  check(f.t === t && r2.alive(), "Night Raster: the pause holds and draws without a fault");
}
/* THE LOOK, from the pause screen (30 December): the next one, the same run, paused still; nothing is ended or scored. */
{
  const hs0 = withLowCam(newEndless(5, { car: DEFAULT_CAR })), run = await play(hs0, { raster: true }), pick = lookPickRect(size);
  let f = frames(run, 30); check(!f.text.some((x) => x.startsWith("Look: ")), "the look's button is not drawn while driving");
  run.tap(1, btn); f = run.frame(); const t = f.t; check(f.text.includes("Look: Night Raster"), "paused, it says the look");
  run.tap(2, pick); const [next, hs, carry] = run.looked[0] ?? []; frames(run, 2);
  check(run.looked.length === 1 && next.sixteen && !next.raster && !next.dash && !run.alive() && !run.ended.length, "a tap: the next look, 16-bit, the old loop stopped and no run ended");
  const on = await play(hs, { raster: false, carry }); f = frames(on, 12);
  check(Math.abs(f.t - t) < 0.06 && f.text.includes("Look: smooth 3D") && showsMenu(f.text), `the run goes on from ${t.toFixed(2)} s, still paused, in the look it is given`);
  on.tap(3, menu.resume); f = frames(on, 20); check(f.t > t + 0.5, "and drives on");
  for (const q of [{ w: 320, h: 568 }, { w: 412, h: 915 }, { w: 568, h: 320 }, { w: 915, h: 412 }]) { const k = lookPickRect(q); check(k.h >= 44 && k.w >= 150 && k.x >= 0 && ![...pauseMenuRects(q), soundRect(q), ghostRect(q), statsButton(q)].some((m) => overlap(k, m)), `${q.w} x ${q.h}: clear of everything else on it`); }
}
/* e */
{
  let hs0 = null, seed = 0;
  for (seed = 1; seed <= 12 && !hs0; seed++) hs0 = beforeCrash(seed, DEFAULT_CAR, 2);
  check(hs0 != null, `the case arose, a crash 2 s on in seed ${seed - 1}`);
  if (hs0) {
    const run = await play(hs0);
    let f = null, watching = false;
    for (let i = 0; i < 200 && !watching; i++) { f = run.frame(); watching = f.text.some((s) => s.startsWith("Crashed.")); }
    check(watching, "the case arose, the crash is being watched");
    check(!showsButton(f.text), "in the watch the PAUSE button is not drawn");
    const tw = f.t; run.tap(4, btn); run.key("p"); f = frames(run, 10);
    check(f.t > tw && !showsMenu(f.text), "in the watch a tap where PAUSE was and P pause nothing");
    frames(run, Math.ceil(WATCH.armMs / 50) + 2); run.key("Escape"); frames(run, 2);
    check(run.ended.length === 1 && run.ended[0].why === "contact" && !run.ended[0].again, `in the watch Escape is still SCORE (${run.ended[0]?.why})`);
  }
}

console.log("4. THE WORDS");
check(typeof END_WORDS.quit === "string" && END_WORDS.quit.length > 0, `the end card says "${END_WORDS.quit}"`);
const game = readFileSync("src/game/Game.jsx", "utf8");
check(/onLook: \(n, hs, carry\) => \{ frozen\.current = hs; carryRef\.current = carry;/.test(game) && (game.match(/\$\{lookN\}/g) ?? []).length === 2 && /\[phase, ix, attempt, lookN\]/.test(game), "Game.jsx goes on with the same run in the next look, on fresh canvases");
check(/if \(v\.again\) \{ playEndless\(car\); return; \}/.test(game), "Game.jsx starts a fresh run on `again`");

console.log(failed ? `\nFAILED: ${failed}` : "\nALL PASS");
process.exit(failed ? 1 : 0);
