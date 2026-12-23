/* =====================================================================
   FREE LOOK AFTER A CRASH, AND THE LOOK BUTTONS BEHIND A TOGGLE (freelook.js, glance.js THE TOGGLE; Jay, 15 December: "After a crash, let the player free look with their finger and hide the observation buttons. In
   fact, hide them behind a toggle that's somewhere in the top left corner for all vehicles by default"). What is held:
     1. THE DRAG (freelook.js, pure): a drag to the right turns the view left by degPerPx a pixel, a drag down lifts the camera by mPerPx a pixel, within riseMin and riseMax; the turn wraps; a second finger does nothing;
        letting go keeps the view; the lens never goes below upMin, and is the watch's own until the camera has been lifted.
     2. THE TOGGLE'S PLACE: in the top left, at least 44 px each way, above the score (74 px down), clear of the look buttons, the signals, the horn, AGAIN and SCORE and the slider's track, on a 360 and a 412 px phone.
     3. THE GAME'S OWN LOOP (src/game/HighwayRun.js bundled by vite, run in Node with a stand-in canvas and renderer, as slice 35's check does), on a car and the truck:
        a. while the toggle is off, the start for every vehicle, BACK alone is drawn and turns the camera, and the two sides are not drawn and do not take a press (REVISED 16 December, Jay, with
           reckless drivers: "Return the look back button to the default screen, but not the left and right");
        b. a press on the toggle shows the sides, tells the screen (onLooks), and they then turn the camera; a second press hides them again; BACK is never drawn (revised 23 December: the rear-view mirror took its job);
        c. after a crash, neither the toggle nor the look buttons are drawn, a press where they were turns nothing, and a finger dragged on the road turns the camera and lifts it, by the drag's own amounts.
     4. THE SCREEN (source text): Game.jsx keeps the choice through src/storage.js, off unless a stored true, in a ref (never React state from the loop), and hands it to the run.
   Sabotaged when written (16 December): the look buttons drawn in the watch, the drag's sign flipped, and the buttons shown from the start; each was caught (8, 8 and 10 lines). Revised the same day for BACK
   on the default screen: glance.js shownLooks showing nothing with the toggle off was caught (6 lines). Revised 23 December: nothing with the toggle off is now the rule; shownLooks
   put back to show BACK with the toggle off: the two start and second-press lines fail.
   Usage: node tools/verify-freelook.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/Game.jsx
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { FREE, newFree, grab, drag, letGo, freeLens, wrap } from "../src/game/freelook.js";
import { lookRects, lookToggleRect } from "../src/game/glance.js";
import { watchRects } from "../src/game/watch.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";
import { LOW_CAM, RIG_CAM } from "../src/game/lowcam.js";
import { newEndless, withLowCam, enTick } from "../src/game/endless.js";
import { DEFAULT_CAR, RIG_ID } from "../src/game/cars.js";
import { createStage } from "../src/game/three/stage.js";
import { DT } from "../src/sim/crossing.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

console.log("1. THE DRAG");
{
  const f = newFree();
  grab(f, 1, 100, 300); drag(f, 1, 200, 300);
  check(near(f.yaw, -100 * FREE.degPerPx) && f.rise === 0, `100 px to the right turns the view ${f.yaw.toFixed(1)} degrees (left) and lifts nothing`);
  drag(f, 1, 200, 400);
  check(near(f.rise, 100 * FREE.mPerPx), `100 px down lifts the camera ${f.rise.toFixed(2)} m`);
  grab(f, 2, 0, 0); drag(f, 2, 300, 300);
  check(near(f.yaw, -100 * FREE.degPerPx) && near(f.rise, 100 * FREE.mPerPx), "a second finger, while the first is down, does nothing");
  letGo(f, 1); drag(f, 1, 900, 900);
  check(near(f.yaw, -100 * FREE.degPerPx) && f.drag == null, "let go, the view stays where it was left and a later move does nothing");
  grab(f, 3, 0, 0); drag(f, 3, 0, 10000);
  check(f.rise === FREE.riseMax, `dragged far down it rises ${FREE.riseMax} m at most`);
  drag(f, 3, 0, -10000);
  check(f.rise === FREE.riseMin, `dragged far up it comes down ${-FREE.riseMin} m at most`);
  drag(f, 3, -2000, -10000);
  check(f.yaw > -180 && f.yaw <= 180 && near(f.yaw, wrap(-100 * FREE.degPerPx + 2000 * FREE.degPerPx)), `a long drag wraps the turn (${f.yaw.toFixed(1)} degrees)`);
  check(wrap(190) === -170 && wrap(-190) === 170 && wrap(180) === 180 && wrap(-180) === 180, "the wrap keeps a turn within (-180, 180]");
  const L = { ...LOW_CAM, up: 2 };
  check(freeLens(L, f).up === FREE.upMin, `the lens never goes below ${FREE.upMin} m over the road`);
  check(freeLens(LOW_CAM, newFree()) === LOW_CAM, "unlifted, the lens is the watch's own");
  const g = newFree(); g.rise = 5;
  const R = freeLens(RIG_CAM, g);
  check(R.up === RIG_CAM.up + 5 && R.back === RIG_CAM.back && R.look === RIG_CAM.look && R.fov === RIG_CAM.fov, "lifted, only the height changes");
}

console.log("2. THE TOGGLE'S PLACE");
for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }]) {
  const t = lookToggleRect(), others = [...lookRects(size), ...signalRects(size), hornRect(size), ...watchRects(size), { x: size.w - 64, y: 0, w: 64, h: size.h }];
  check(t.w >= 44 && t.h >= 44, `${size.w} x ${size.h}: ${t.w} by ${t.h} px`);
  check(t.x < size.w / 4 && t.y < 20 && t.y + t.h <= 74, `in the top left (${t.x}, ${t.y}), above the score's top`);
  check(others.every((r) => !overlap(t, r)), "clear of the look buttons, the signals, the horn, AGAIN, SCORE and the slider's track");
}

/* ------------------------------------------------------------------ 3. the game's own loop */
const W = 412, H = 915;
let HW = null;
async function loop() {
  if (HW) return HW;
  const { build } = await import("vite");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "freelook-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/HighwayRun.js"), output: { format: "es", entryFileNames: "run.mjs" } } }, esbuild: { jsx: "automatic" } });
  HW = await import(pathToFileURL(path.join(tmp, "run.mjs")).href);
  return HW;
}
/* A stand-in 2D context that keeps the text drawn each frame. */
function textCtx(drawn) {
  const stub = () => new Proxy(function () {}, { get: (_, p) => (p === "width" ? 0 : stub()), apply: () => stub() });
  return new Proxy({}, {
    get(t, p) { if (p in t) return t[p]; if (p === "fillText") return (s) => drawn.push(String(s)); if (p === "measureText") return (s) => ({ width: 7 * String(s).length }); if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop() {} }); return () => stub(); },
    set(t, p, v) { t[p] = v; return true; },
  });
}
const standIn = () => ({ shadowMap: {}, outputColorSpace: "", toneMapping: 0, toneMappingExposure: 1, setPixelRatio() {}, setSize() {}, dispose() {}, forceContextLoss() {}, render() {} });

/* The run `lead` s before a crash made by holding full throttle in the lane [the probe tools/measure/watch-pileup.mjs, as verify-watch's]. */
function beforeCrash(seed, car, lead) {
  let es = withLowCam(newEndless(seed, { car })), tape = [es];
  for (let n = 0; !es.end && n < 120 / DT; n++) { es = enTick(es, { steer: 0, slider: 1, signal: null }); tape.push(es); if (tape.length > 200) tape.shift(); }
  if (es.end?.why !== "contact") return null;
  return tape[Math.max(0, tape.length - 1 - Math.round(lead / DT))];
}

async function play(hs0, looks) {
  const { runHighwayDrive } = await loop();
  const L = {}, drawn = [], canvas = { clientWidth: W, clientHeight: H, width: 0, height: 0, addEventListener: (t, fn) => { L[t] = fn; }, removeEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  canvas.getContext = () => textCtx(drawn);
  const hz = { ...canvas, getContext: () => textCtx([]) }, keys = [];
  const win = { devicePixelRatio: 1, addEventListener: (t, fn) => keys.push([t, fn]), removeEventListener() {}, document: { createElement: () => hz } };
  let pending = null, p = null, now = 1000;
  const told = [];
  const makeStage = () => { const st = createStage({}, { renderer: standIn() }); const f = st.frame; st.frame = (q) => { p = q; return f(q); }; return st; };
  const stop = runHighwayDrive({ canvas, gl: {}, hs0, low: true, looks, onLooks: (v) => told.push(v), makeStage, win, raf: (fn) => { pending = fn; return 1; }, cancel: () => { pending = null; }, onEnd: () => {} });
  /* ONE CLOCK: the loop stamps presses with performance.now() and steps with the frame's time, the same clock in a browser. Here the frames are 50 ms apart whatever the machine does, so performance.now() is that
     frame clock too; with the real one a held BACK let go after 6 frames read as a tap under a busy machine and kept turning the camera into the later lines (a run of the full checks, 16 December). */
  globalThis.performance.now = () => now;
  const frame = () => { drawn.length = 0; const fn = pending; pending = null; fn?.(now); now += 50; return { text: drawn.slice(), low: p?.low }; };
  const ptr = (t, id, at) => L[t]?.({ pointerId: id, clientX: at.x, clientY: at.y });
  return { frame, ptr, told, stop, alive: () => pending != null };
}
const lookLabels = lookRects({ w: W, h: H }).map((r) => r.label);
const showsLooks = (text) => lookLabels.some((l) => text.includes(l));
const sideLabels = lookRects({ w: W, h: H }).filter((r) => r.kind !== "back").map((r) => r.label);
const showsSides = (text) => sideLabels.some((l) => text.includes(l));
const showsBack = (text) => text.includes(lookRects({ w: W, h: H }).find((r) => r.kind === "back").label);
const showsToggle = (text) => text.includes(lookToggleRect().label);
const turn = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;   // degrees from heading a to b; the low camera's heading is in degrees (glance.js YAW is added to it)

console.log("3. THE GAME'S OWN LOOP");
for (const [name, car] of [["car", DEFAULT_CAR], ["truck", RIG_ID]]) {
  let hs0 = null, seed = 0;
  for (seed = 1; seed <= 12 && !hs0; seed++) hs0 = beforeCrash(seed, car, 3);
  check(hs0 != null, `${name}: the case arose, a crash 3 s on in seed ${seed - 1}`);
  if (!hs0) continue;
  const run = await play(hs0, false), size = { w: W, h: H }, back = lookRects(size).find((r) => r.kind === "back"), left = lookRects(size).find((r) => r.kind === "left"), tg = lookToggleRect();
  /* a. off at the start: BACK alone */
  let f = run.frame(); f = run.frame();
  check(showsToggle(f.text) && !showsBack(f.text) && !showsSides(f.text), `${name}: at the start the toggle is drawn and no look is (BACK left the screen 23 December for the rear-view mirror)`);
  const h0 = f.low.heading;
  run.ptr("pointerdown", 4, centre(left)); for (let i = 0; i < 8; i++) f = run.frame();
  check(Math.abs(turn(h0, f.low.heading)) < 20, `${name}: a press where LOOK left would be turns nothing while the sides are hidden (${turn(h0, f.low.heading).toFixed(0)} degrees)`);
  run.ptr("pointerup", 4, centre(left)); for (let i = 0; i < 12; i++) f = run.frame();
  const h0b = f.low.heading;
  run.ptr("pointerdown", 5, centre(back)); for (let i = 0; i < 8; i++) f = run.frame();
  check(Math.abs(turn(h0b, f.low.heading)) < 20, `${name}: a press where BACK was turns nothing with the toggle off (${turn(h0b, f.low.heading).toFixed(0)} degrees; revised 23 December, the rear-view mirror took its job)`);
  run.ptr("pointerup", 5, centre(back)); for (let i = 0; i < 12; i++) f = run.frame();
  /* b. the toggle */
  run.ptr("pointerdown", 6, centre(tg)); run.ptr("pointerup", 6, centre(tg)); f = run.frame();
  check(showsSides(f.text) && run.told.join() === "true", `${name}: a press on the toggle shows the sides and tells the screen (${run.told.join()})`);
  const h1 = f.low.heading;
  run.ptr("pointerdown", 7, centre(back)); for (let i = 0; i < 8; i++) f = run.frame();
  check(Math.abs(turn(h1, f.low.heading)) < 20, `${name}: with the sides shown, a press where BACK was still turns nothing (${turn(h1, f.low.heading).toFixed(0)} degrees)`);
  run.ptr("pointerup", 7, centre(back));
  run.ptr("pointerdown", 8, centre(tg)); run.ptr("pointerup", 8, centre(tg)); f = run.frame();
  check(!showsSides(f.text) && !showsBack(f.text) && run.told.join() === "true,false", "a second press hides the sides again");
  run.ptr("pointerdown", 9, centre(tg)); run.ptr("pointerup", 9, centre(tg));
  /* c. the watch */
  let watching = false;
  for (let i = 0; i < 200 && !watching; i++) { f = run.frame(); watching = f.text.some((s) => s.startsWith("Crashed.")); }
  check(watching, `${name}: the case arose, the crash is being watched`);
  for (let i = 0; i < 120; i++) f = run.frame();   // 6 s: the watch's rise has eased (WATCH.ease 0.8 s) and the wreck has stopped
  check(!showsLooks(f.text) && !showsToggle(f.text), `${name}: in the watch neither the toggle nor the look buttons are drawn (the toggle was left on)`);
  const a = f.low;
  run.ptr("pointerdown", 10, centre(back)); for (let i = 0; i < 6; i++) f = run.frame(); run.ptr("pointerup", 10, centre(back)); f = run.frame();
  check(Math.abs(turn(a.heading, f.low.heading)) < 1 && near(f.low.lens.up, a.lens.up, 0.05), `${name}: a tap where BACK was turns nothing (${turn(a.heading, f.low.heading).toFixed(2)} degrees)`);
  const b = f.low, from = { x: W / 2, y: H / 2 };
  run.ptr("pointerdown", 11, from); run.ptr("pointermove", 11, { x: from.x + 100, y: from.y }); run.ptr("pointermove", 11, { x: from.x + 100, y: from.y + 50 }); run.ptr("pointerup", 11, { x: from.x + 100, y: from.y + 50 });
  for (let i = 0; i < 3; i++) f = run.frame();
  const dYaw = turn(b.heading, f.low.heading), dUp = f.low.lens.up - b.lens.up;
  check(near(dYaw, -100 * FREE.degPerPx, 0.5), `${name}: 100 px dragged right turns the view ${dYaw.toFixed(1)} degrees (want ${(-100 * FREE.degPerPx).toFixed(1)})`);
  check(near(dUp, 50 * FREE.mPerPx, 0.05), `${name}: 50 px dragged down lifts it ${dUp.toFixed(2)} m (want ${(50 * FREE.mPerPx).toFixed(2)})`);
  for (let i = 0; i < 10; i++) f = run.frame();
  check(near(turn(b.heading, f.low.heading), dYaw, 0.5), `${name}: let go, the view stays turned (${turn(b.heading, f.low.heading).toFixed(2)} degrees from before the drag)`);
  check(run.alive(), `${name}: the watch is still on (a drag is not AGAIN or SCORE)`);
  run.stop();
}

console.log("4. THE SCREEN (source text)");
{
  const game = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/const LOOKS_KEY = "[^"]+";/.test(game) && /readJSON\(LOOKS_KEY, false\)\.then\(\(v\) => \{ if \(!off && v === true\) looksRef\.current = true; \}\)/.test(game), "Game.jsx reads the choice through src/storage.js, hidden unless a stored true");
  check(/const looksRef = useRef\(false\);/.test(game) && !/useState\([^)]*\)[^\n]*looks/i.test(game), "it lives in a ref, not React state");
  check(/writeJSON\(LOOKS_KEY, v\)/.test(game) && /looks: looksRef\.current, onLooks: pickLooks/.test(game), "a press is written back, and the run is given the choice");
}

console.log(failed ? `verify-freelook: ${failed} FAILED` : "verify-freelook: all ok");
process.exit(failed ? 1 : 0);
