/* =====================================================================
   SLICE 30 (WORK-game-slice30; Jay, 8 December 2026: "how low of a chase cam can we get? Low enough to show a horizon even?"): THE LOW CHASE CAMERA, A TEST. Run from verify-endless section 18; alone: `node tools/lib/slice30-run.mjs`.
   Every negative line has its case-arose line directly above it (CLAUDE.md item 3). Every number is marked [M] (a run printed it), [D], [invented, for Jay], [Jay] or [instrument].

   The loop under test is the game's own (src/game/HighwayRun.js, bundled by vite's SSR build as verify-endless section 7 bundles Game.jsx), run in Node with a stand-in canvas that RECORDS what is drawn and a stand-in renderer under the real
   three/stage.js that records the camera it is asked to render with and the fog it has set. Nothing here can say how it LOOKS; the renders (scratchpad s30-lowcam-*.png) and the browser's frame times are the measured side.
   The haze is restated independently of src/game/lowcam.js: the stopping distance is slice 29's own stopFrom (tools/lib/slice29-check.mjs), not lowcam.js's.
   ===================================================================== */
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import { CARS, CAR_IDS } from "../../src/game/cars.js";
import { newEndless, withLowCam, sightFor } from "../../src/game/endless.js";
import { highwayType, newHighway, VIEW_RANGE } from "../../src/game/highway.js";
import { timeOf } from "../../src/game/daynight.js";
import { createStage, LOOKS } from "../../src/game/three/stage.js";
import { BACK, newLowCamera, applyLowView } from "../../src/game/three/view.js";
import { poseOf } from "../../src/sim/crossing.js";
import { stopFrom } from "./slice29-check.mjs";
import { runPinned } from "./endless-drive.mjs";

const HALF_LEN = 2.25;   // m [instrument: slice 29's, restated]
const W = 412, H = 915;  // a phone [instrument: the game-look check's own]
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

/* ------------------------------------------------------------------ the stand-ins */
/* A 2D context that records and draws nothing: every method answers a stub, `fillStyle` assignments are logged, a drawImage logs what it was given. */
function fakeCtx(log) {
  const store = {}, stub = () => new Proxy(function () {}, { get: (_, p) => (p === "width" ? 0 : stub()), apply: () => stub() });
  return new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s) => ({ width: 7 * String(s).length });
      if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop() {} });
      return (...a) => { log.calls[p] = (log.calls[p] ?? 0) + 1; if (p === "drawImage") log.images.push(a[0]); if (p === "fillText") log.texts.push(String(a[0])); return stub(); };
    },
    set(t, p, v) { t[p] = v; if (p === "fillStyle") log.fills.push(String(v)); return true; },
  });
}
const newLog = () => ({ calls: {}, images: [], texts: [], fills: [] });
/* The renderer stand-in: it records the camera and the fog of each render, and the stage's own call parameters are recorded by wrapping `frame`. */
function standIn(rec) {
  return { shadowMap: {}, outputColorSpace: "", toneMapping: 0, toneMappingExposure: 1, setPixelRatio() {}, setSize() {}, dispose() {}, forceContextLoss() {},
    render(scene, camera) { const e = camera.matrixWorld.elements; rec.renders.push({ ortho: !!camera.isOrthographicCamera, persp: !!camera.isPerspectiveCamera, fov: camera.fov, aspect: camera.aspect, pos: [e[12], e[13], e[14]], fwd: [-e[8], -e[9], -e[10]], near: scene.fog.near, far: scene.fog.far, fog: scene.fog.color.getHex(), bg: scene.background.getHex(), camFar: camera.far, vp: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse) }); } };
}

let HW = null;
/* The game's loop, bundled (JSX and all) the way verify-endless section 7 bundles Game.jsx. */
async function loop() {
  if (HW) return HW;
  const { build } = await import("vite");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "slice30-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/HighwayRun.js"), output: { format: "es", entryFileNames: "run.mjs" } } }, esbuild: { jsx: "automatic" } });
  HW = await import(pathToFileURL(path.join(tmp, "run.mjs")).href);
  return HW;
}
/* Frames of the loop at 50 ms each (one sim tick a frame), with the stand-ins; returns what was recorded. */
async function drive(hs0, { low, frames = 100, hold = null }) {
  const { runHighwayDrive } = await loop();
  const log = newLog(), hzLog = newLog(), rec = { renders: [], params: [] };
  const mk = () => ({ clientWidth: W, clientHeight: H, width: 0, height: 0, addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  const canvas = mk(), ctx = fakeCtx(log), hz = { ...mk(), getContext: () => fakeCtx(hzLog) };
  canvas.getContext = () => ctx;
  const keys = [], win = { devicePixelRatio: 1, addEventListener: (t, fn) => keys.push([t, fn]), removeEventListener() {}, document: { createElement: () => hz } };
  let pending = null, ended = null;
  const makeStage = () => { const st = createStage({}, { renderer: standIn(rec) }), f = st.frame; st.frame = (p) => { rec.params.push(p); return f(p); }; return st; };
  const stop = runHighwayDrive({ canvas, gl: {}, hs0, low, makeStage, win, raf: (fn) => { pending = fn; return 1; }, cancel: () => { pending = null; }, onEnd: (v) => { ended = v; } });
  let now = 1000, n = 0;
  for (; n < frames && pending; n++) {
    if (hold && n === hold.from) for (const [t, fn] of keys) if (t === "keydown") fn({ type: "keydown", key: hold.key, repeat: false, preventDefault() {} });
    if (hold && n === hold.to) for (const [t, fn] of keys) if (t === "keyup") fn({ type: "keyup", key: hold.key, preventDefault() {} });
    const fn = pending; pending = null; fn(now); now += 50;
  }
  stop();
  return { log, hz, rec, frames: n, ended };
}
/* A seed whose draw is the time wanted. */
const seedOf = (time) => { for (let s = 1; s < 200; s++) if (timeOf(s) === time) return s; return null; };

/* ------------------------------------------------------------------ the checks */
export async function lowCamChecks(check, { quick = false } = {}) {
  /* ---- 18.0 the haze ---- */
  console.log("  18.0 THE HAZE: per car, no nearer than the stopping distance at its top, 180 m deep; placement beyond it");
  const { hazeFor, lowFog, lowSightFor, HAZE_LEN, SIGHT_MARGIN, LOW_CAM } = await import("../../src/game/lowcam.js");
  const rows = CAR_IDS.map((id) => { const stop = stopFrom(CARS[id], CARS[id].top), h = hazeFor(id); return { id, stop, ...h }; });
  console.log(`        haze start-end ahead of the car (stopping distance at the top, slice 29's, in brackets) [D: stopFrom, the stepped sim, +${HALF_LEN} m half a car, up to 5 m; end = start + ${HAZE_LEN}]:`);
  for (const r of rows) console.log(`          ${CARS[r.id].name.padEnd(16)} ${String(r.start).padStart(3)} m to ${String(r.end).padStart(3)} m  (stop ${r.stop.toFixed(1)} m at ${(CARS[r.id].top * 3.6).toFixed(0)} km/h)  placed beyond ${lowSightFor(r.id)} m`);
  check(rows.length === CAR_IDS.length && rows.every((r) => r.stop > 0 && r.start >= r.stop + HALF_LEN && r.start < r.stop + HALF_LEN + 5), `the case arose, and the start: for all ${rows.length} cars the haze starts at or past slice 29's stopping distance at the car's top plus half a car, within 5 m of it (nearest margin ${Math.min(...rows.map((r) => r.start - r.stop)).toFixed(1)} m)  [D: slice 29's stopFrom, restated]`);
  check(rows.every((r) => r.end - r.start === 180 && HAZE_LEN === 180) && rows.every((r) => lowSightFor(r.id) === r.end + 20) && SIGHT_MARGIN === 20, "the haze is 180 m deep and new traffic is placed 20 m beyond its end, for every car  [invented, for Jay: the spec's 180 and 20]");
  const longtail = rows.find((r) => r.id === "longtail"), maxStart = Math.max(...rows.map((r) => r.start));
  console.log(`        the Longtail at its top: stops in ${longtail.stop.toFixed(1)} m, so its haze starts at ${longtail.start} m and ends at ${longtail.end} m  [D]; the spec's "about 257 m" was VIEW_S 2.5 s x 103 m/s [D], the camera's view and not the braking's`);
  check(longtail.start < 257 && maxStart === Math.max(...rows.map((r) => r.start)), `the spec's 257 m estimate was not the stopping distance: the Longtail's is ${longtail.stop.toFixed(1)} m, the farthest start of any car is ${maxStart} m  [D: stopFrom]`);
  /* the fog is in three's view depth from the camera: a ground point `start` ahead of the car sits at depth fog.near on the real camera, `end` at fog.far (the fog is measured along the camera's axis) */
  const cam = newLowCamera(); applyLowView(cam, { car: { x: 100, y: -40, z: 3 }, heading: 33, size: { w: W, h: H } });
  const depthOf = (x, y, z) => -new THREE.Vector3(x, z, y).applyMatrix4(cam.matrixWorldInverse).z, f33 = [Math.cos((33 * Math.PI) / 180), Math.sin((33 * Math.PI) / 180)];
  const worst = Math.max(...CAR_IDS.map((id) => { const h = hazeFor(id), fg = lowFog(id); return Math.max(Math.abs(depthOf(100 + f33[0] * h.start, -40 + f33[1] * h.start, 3) - fg.near), Math.abs(depthOf(100 + f33[0] * h.end, -40 + f33[1] * h.end, 3) - fg.far)); }));
  check(worst < 1e-6, `the fog's near and far are the view depths, on the real camera, of the ground point the haze starts and ends at (worst error ${worst.toExponential(1)} m, all 15 cars)  [M, this run]`);
  check(CAR_IDS.every((id) => lowFog(id).near > 0 && lowFog(id).far > lowFog(id).near) && withLowCam(newEndless(1, { car: "longtail" })).world.shapeSight === lowSightFor("longtail") && newEndless(1, { car: "longtail" }).world.shapeSight === sightFor("longtail"), "with the switch on a run's shapeSight is the haze's end plus 20 m, and off it is the usual camera's sight, as today");

  /* ---- 18.1 the switch ---- */
  console.log("  18.1 THE SWITCH: off, the usual orthographic camera; on, a perspective camera with the stated numbers");
  const day = seedOf("day"), dusk = seedOf("dusk"), night = seedOf("night");
  check(day && dusk && night, `the case arose: a seed for each time of day (day ${day}, dusk ${dusk}, night ${night})`);
  const esOf = (seed, id, low) => (low ? withLowCam(newEndless(seed, { car: id })) : newEndless(seed, { car: id }));
  const runOf = (seed, id, low) => drive(esOf(seed, id, low), { low, frames: 100 });
  const off = await runOf(day, "fastback", false), on = await runOf(day, "fastback", true);
  check(off.rec.renders.length >= 60 && on.rec.renders.length >= 60, `the case arose: ${off.rec.renders.length} frames rendered with the switch off and ${on.rec.renders.length} with it on, none ended early (${off.frames} and ${on.frames} of 100)  [M, this run]`);
  check(off.rec.renders.every((r) => r.ortho && !r.persp), `OFF: every frame of the Endless run is rendered with an orthographic camera, as today (${off.rec.renders.length} frames)`);
  check(off.rec.renders.every((r) => r.near === BACK + 120 && r.far === BACK + 320), `OFF: and with the usual fog, ${BACK + 120} to ${BACK + 320} (as slice 18 set it)`);
  check(on.rec.renders.every((r) => r.persp && !r.ortho && r.fov === 72 && Math.abs(r.aspect - W / H) < 1e-9), `ON: every frame is a perspective camera, vertical field of view 72 degrees (REVISED slice 32, from 60), the screen's aspect (${on.rec.renders.length} frames)`);
  /* the camera's place from what the stage was asked for: the car's place and heading, restated here */
  let worstPos = 0, worstAim = 0, worstHead = 0, horizon = [];
  on.rec.params.forEach((p, i) => {
    if (!p.low) return;
    const r = on.rec.renders[i], a = (p.low.heading * Math.PI) / 180, f = [Math.cos(a), Math.sin(a)], c = p.cam;
    const want = [c.x - 9 * f[0], c.z + 3, c.y - 9 * f[1]];   // 9 m behind and 3 m up, in three's (x, up, y) frame (REVISED slice 32, from 7 and 2.5)
    worstPos = Math.max(worstPos, Math.hypot(r.pos[0] - want[0], r.pos[1] - want[1], r.pos[2] - want[2]));
    const ahead = new THREE.Vector4(c.x + 20 * f[0], c.z, c.y + 20 * f[1], 1).applyMatrix4(r.vp);   // the point 20 m ahead of the car on the ground
    worstAim = Math.max(worstAim, Math.hypot(ahead.x / ahead.w, ahead.y / ahead.w));
    const far = new THREE.Vector4(c.x + 5e4 * f[0], c.z + 3, c.y + 5e4 * f[1], 1).applyMatrix4(r.vp);   // the horizon: a point very far ahead at the camera's own height
    horizon.push(far.y / far.w);
    const me = p.actors.find((x) => x.player);
    if (me) { let d = Math.abs((((me.heading - p.low.heading) % 360) + 540) % 360 - 180); worstHead = Math.max(worstHead, d); }
  });
  console.log(`        worst camera position error ${worstPos.toExponential(1)} m; the point 20 m ahead lands ${worstAim.toExponential(1)} from the screen's centre (NDC); the horizon at NDC y ${Math.min(...horizon).toFixed(3)} to ${Math.max(...horizon).toFixed(3)}; the camera's heading is within ${worstHead.toFixed(2)} degrees of the car's  [M, this run]`);
  check(on.rec.params.filter((p) => p.low).length === on.rec.renders.length, "the case arose: every frame of the run carried the low camera's parameters");
  /* REVIEW (slice 30): the stage is given every actor, not the view cone's, which stops at VIEW_RANGE (300 m) -- nearer than the haze's end for 9 of 15 cars, so with the cone cars popped in through thin haze */
  const farOf = (p) => { const me = p.actors.find((x) => x.player); return me ? p.actors.filter((x) => !x.player && Math.hypot(x.x - me.x, x.y - me.y) > VIEW_RANGE + 10).length : 0; };   // +10 m [instrument]: the cone admits a car whose footprint reaches inside it, so a centre can sit a few metres past 300 m
  const beyond = on.rec.params.filter((p) => p.low).reduce((n, p) => n + farOf(p), 0), beyondOff = off.rec.params.reduce((n, p) => n + farOf(p), 0);
  check(CAR_IDS.filter((id) => hazeFor(id).end > VIEW_RANGE).length > 0 && lowFog("fastback").far > 0 && hazeFor("fastback").end > VIEW_RANGE, `the case arose: the Fastback's haze ends at ${hazeFor("fastback").end} m, past the view cone's ${VIEW_RANGE} m (${CAR_IDS.filter((id) => hazeFor(id).end > VIEW_RANGE).length} of 15 cars' do)`);
  check(beyond > 0, `ON: cars more than 10 m beyond the view cone's ${VIEW_RANGE} m are given to the stage, for the fog to fade in (${beyond} car-frames over the run; with the switch off ${beyondOff})  [M, this run]`);
  check(worstPos < 1e-9 && worstAim < 1e-6, `ON: the camera is 3 m up and 9 m behind the car (REVISED slice 32, from 2.5 and 7), along its heading, and looks at the ground point 20 m ahead of the car (worst ${worstPos.toExponential(1)} m, ${worstAim.toExponential(1)} NDC)  [M, this run; the numbers Jay's, 9 December: lowcam.js LOW_CAM = ${JSON.stringify(LOW_CAM)}]`);
  /* SLICE 32 (Jay, 9 December: "see slightly more to the left, right and behind"): what the real camera shows, ground points projected through every frame's own view-projection. The planned edges [D: pinhole geometry, lowview]:
     3.0 m either side level with the car (it was 1.9), 9.5 m either side 20 m ahead (it was 7.0), the ground to 5.7 m behind the car's centre (it was 3.5). Each is held both ways: a point a little inside the edge is on the screen, one a
     little outside is not, so neither a wider nor a narrower camera passes. */
  const ndcOf = (r, c, f, along, side) => { const n = [-f[1], f[0]], v = new THREE.Vector4(c.x + along * f[0] + side * n[0], c.z, c.y + along * f[1] + side * n[1], 1).applyMatrix4(r.vp); return { x: v.x / v.w, y: v.y / v.w, w: v.w }; };
  const onScreen = (q) => q.w > 0 && Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1;
  const wide = { car: [], ahead: [], back: [] };
  on.rec.params.forEach((p, i) => {
    if (!p.low) return;
    const r = on.rec.renders[i], h = (p.low.heading * Math.PI) / 180, f = [Math.cos(h), Math.sin(h)], c = p.cam;
    wide.car.push(onScreen(ndcOf(r, c, f, 0, 2.8)) && onScreen(ndcOf(r, c, f, 0, -2.8)) && !onScreen(ndcOf(r, c, f, 0, 3.2)) && !onScreen(ndcOf(r, c, f, 0, -3.2)));
    wide.ahead.push(onScreen(ndcOf(r, c, f, 20, 9.2)) && onScreen(ndcOf(r, c, f, 20, -9.2)) && !onScreen(ndcOf(r, c, f, 20, 9.8)) && !onScreen(ndcOf(r, c, f, 20, -9.8)));
    wide.back.push(onScreen(ndcOf(r, c, f, -5.5, 0)) && !onScreen(ndcOf(r, c, f, -5.9, 0)));
  });
  const allOf = (xs) => xs.length > 0 && xs.every(Boolean);
  check(wide.car.length === on.rec.renders.length && wide.car.length >= 60, `the case arose: the ground was projected through all ${wide.car.length} frames' cameras  [M, this run]`);
  check(allOf(wide.car), `SLICE 32, MORE TO THE SIDES: level with the car the ground 2.8 m either side is on the screen and 3.2 m is not, on every frame (it was 1.9 m)  [M, this run; the planned 3.0 m D: pinhole geometry]`);
  check(allOf(wide.ahead), `and 20 m ahead, 9.2 m either side is on the screen and 9.8 m is not, on every frame (it was 7.0 m)  [M, this run; the planned 9.5 m]`);
  check(allOf(wide.back), `SLICE 32, MORE BEHIND: the ground 5.5 m behind the car's centre is on the screen and 5.9 m is not, on every frame (it was 3.5 m)  [M, this run; the planned 5.7 m]`);
  const gm32 = read("src/game/Game.jsx");
  check(/const \[lowCam, setLowCam\] = useState\(true\)/.test(gm32) && /readJSON\(LOWCAM_KEY, true\)\.then\(\(v\) => \{ if \(!off && v === false\) setLowCam\(false\)/.test(gm32) && /const useLow = endless && lowCam && glOk === true/.test(gm32), "SLICE 32, THE DEFAULT: the low cam starts on, a stored false (a player who turned it off) is kept, and without WebGL the run is the usual one  [source text]");

  check(horizon.length > 0 && horizon.every((y) => y > 0.05 && y < 0.5), `THE HORIZON SHOWS: the horizon line lands above the screen's centre and inside the picture on every frame (NDC y ${Math.min(...horizon).toFixed(3)} to ${Math.max(...horizon).toFixed(3)}; 0 is the middle, 1 the top)  [M, this run]`);
  check(worstHead < 8, `the camera follows the car's heading, eased as the chase camera is (within ${worstHead.toFixed(2)} degrees of the car's drawn heading over the run, on the loop's gentle road; the bar 8 degrees [invented])  [M, this run]`);
  /* THE EASING, on a run that turns: the wheel held left for 2 s; the car's heading moves, and the camera's follows it eased, never ahead of the car and never more than the bar behind */
  const turn = await drive(esOf(day, "fastback", true), { low: true, frames: 100, hold: { from: 20, to: 60, key: "a" } });
  const heads = turn.rec.params.map((p) => ({ cam: p.low.heading, car: p.actors.find((x) => x.player)?.heading })), swing = Math.max(...heads.map((h) => Math.abs(((h.car - heads[0].car + 540) % 360) - 180)));
  const lag = Math.max(...heads.map((h) => Math.abs((((h.car - h.cam) % 360) + 540) % 360 - 180)));
  console.log(`        a run with the wheel held for 2 s: the car's heading swung ${swing.toFixed(1)} degrees and the camera's lagged it by at most ${lag.toFixed(2)} degrees  [M, this run]`);
  check(turn.rec.renders.length >= 60 && swing > 5, `the case arose: a run in which the car turned (its heading moved ${swing.toFixed(1)} degrees over ${turn.rec.renders.length} frames)  [M, this run]`);
  check(lag > 0.05 && lag < 12, `the camera's heading is eased, not locked and not adrift: it lags the car's by ${lag.toFixed(2)} degrees at most while turning (above 0.05, so it is eased; the bar 12 degrees [invented])  [M, this run]`);
  const fogOk = on.rec.renders.every((r) => r.near > 0 && r.far > r.near && r.near === lowFog("fastback").near && r.far === lowFog("fastback").far && r.camFar > r.far);
  check(fogOk, `ON: the fog is the car's own haze (${lowFog("fastback").near.toFixed(1)} to ${lowFog("fastback").far.toFixed(1)} in view depth for the Fastback) and the camera's far plane is past it`);
  for (const time of ["day", "dusk", "night"]) {
    const seed = { day, dusk, night }[time], r = await runOf(seed, "gt", true);
    check(r.rec.renders.length >= 30 && timeOf(seed) === time && r.rec.renders.every((x) => x.fog === x.bg && x.fog === LOOKS[time].sky), `the haze is the sky's colour at ${time} (${r.rec.renders.length} frames; fog ${r.rec.renders[0]?.fog.toString(16)} = background = ${LOOKS[time].sky.toString(16)})  [M, this run]`);
  }
  /* the switch back: a frame with the switch off after one with it on gets the usual fog and camera (the stage restores both) */
  check(/scene\.fog\.near = FOG0\.near/.test(read("src/game/three/stage.js")), "the stage puts the usual fog back on a frame without the low camera");

  /* ---- 18.2 the frame counter ---- */
  console.log("  18.2 THE FRAME COUNTER works in the low camera");
  const counter = (r) => r.log.texts.filter((t) => /ms median/.test(t));
  check(on.frames >= 60, `the case arose: ${on.frames} frames drawn with the low camera, past the counter's ten-frame start`);
  /* REVISED 23 December (src/game/layout.js counterShown; Jay, 21 December, of the sideways screen: the text "is right where the player needs to look"; upright its place went to the ghost's readout): the counter is drawn only
     while the run is paused, so it is read from a run paused with P at frame 60. */
  const held = await drive(esOf(day, "fastback", true), { low: true, frames: 100, hold: { from: 60, to: 61, key: "p" } });
  check(counter(on).length === 0, `in a run it is not drawn (${counter(on).length} frames carried it)  [M, this run]`);
  check(counter(held).length >= 20 && /^\d+\.\d ms median · \d+\.\d ms p90 · low cam$/.test(counter(held).at(-1)), `paused, the low camera draws a counter, median and p90 of the last frames, on the canvas (${counter(held).length} frames carried it; last "${counter(held).at(-1)}")  [M, this run]`);
  check(/50\.0 ms median/.test(counter(held).at(-1) ?? ""), "and it reads the frame time it was given (the run's frames were 50 ms apart)  [M, this run]");
  check(counter(off).length === 0, `and the usual camera draws none (${counter(off).length})`);

  /* ---- 18.3 the overlays left out ---- */
  console.log("  18.3 THE OVERLAYS LEFT OUT: beams and view-cone fog, drawn at night without the switch and not with it");
  const nOff = await runOf(night, "fastback", false), nOn = await runOf(night, "fastback", true);
  const beams = (r) => r.log.fills.filter((f) => f.startsWith("rgba(255,236,176,")).length;
  const hzOf = (r) => r.log.images.filter((i) => typeof i === "object" && i && "clientWidth" in i).length;
  console.log(`        a night run of ${nOff.frames} frames [M, this run]: switch off, ${beams(nOff)} beam fills and ${hzOf(nOff)} view-cone fog draws; switch on, ${beams(nOn)} and ${hzOf(nOn)}`);
  check(timeOf(night) === "night" && nOff.frames >= 60 && nOn.frames >= 60 && hzOf(nOff) >= 60, `the case arose: at night with the switch off the view-cone fog is drawn every frame (the 2D beam fills are the plain 2D look's alone since slice 35, so ${beams(nOff)} here) (${hzOf(nOff)} of ${nOff.frames})  [M, this run]`);
  check(beams(nOff) === 0, `OFF (superseded by slice 35): the 3D look draws its beams as a mesh, so the 2D overlay beams are not drawn (${beams(nOff)} fills; the mesh is checked in 35.1)`);
  check(beams(nOn) === 0, `ON: the headlight beams are not drawn at night (${beams(nOn)} beam fills over ${nOn.frames} frames)`);
  check(hzOf(nOn) === 0, `ON: the view-cone fog is not drawn (${hzOf(nOn)} draws over ${nOn.frames} frames)`);
  const src = read("src/game/HighwayRun.js");
  check(/if \(lowOn\) stage\.frame\([^\n]*\n\s*else if \(stage\) \{ stage\.frame\([^\n]*drawOverlays\(over, size, frameScene\)/.test(src), "the horn badge, name tags and route are drawn by drawOverlays, and it is called only on the branch without the low camera  [source text]");
  check(/lowOn \? \[\] : exitSigns/.test(src) && /lowOn \? \[\] : vs\.ghosts/.test(src), "the exit signs and the ghosts, also drawn top-down, are left out with the low camera too (REPORTED: the spec named three; these two follow from it)  [source text]");

  /* ---- 18.4 the other screens ---- */
  console.log("  18.4 THE OTHER SCREENS never construct a perspective camera");
  const files = ["src/game/Game.jsx", "src/game/round.js", "src/game/rounds.js", "src/game/stage.js", "src/game/highway.js", "src/game/endless.js", "src/game/three/world.js", "src/game/three/actors.js", "src/game/three/surroundings.js", "src/game/three/lamps.js", "src/game/three/overlay.js"];
  const hits = files.filter((f) => /PerspectiveCamera|newLowCamera|applyLowView/.test(read(f)));
  check(files.every((f) => read(f).length > 100), `the case arose: ${files.length} source files read`);
  check(hits.length === 0, `no round, highway, 3D-world or Endless-sim source names a perspective camera (${hits.join(", ") || "none"}); the stage's use is behind \`p.low\`, and only HighwayRun.js passes it  [source text]`);
  const lowCalls = ["src/game/Game.jsx", "src/game/round.js", "src/game/rounds.js", "src/game/stage.js"].filter((f) => /frame\(\{[^\n]*\blow:/.test(read(f)));
  check(lowCalls.length === 0 && (read("src/game/HighwayRun.js").match(/low: \{ heading/g) ?? []).length === 1, "only the one branch of HighwayRun.js passes `low` to the stage; the rounds' own stage calls never do  [source text]");
  const gm = read("src/game/Game.jsx"), hwCall = /if \(frozen\.current\.def\?\.highway\) \{\s*return runHighwayDrive\(\{[^\n]*\}\);/.exec(gm)?.[0] ?? "";
  check(hwCall.length > 50 && !/\blow\b/.test(hwCall), "the highway round's runHighwayDrive call passes no `low`; Endless's passes `low: useLow`  [source text]");
  const hw = await drive(newHighway({ ...highwayType("easy"), seed: 1 }), { low: true, frames: 100 });   // even asked for, a highway round is not the low camera
  check(hw.rec.renders.length >= 60, `the case arose: ${hw.rec.renders.length} frames of a highway round drawn through the stage`);
  check(hw.rec.renders.every((r) => r.ortho && !r.persp) && hw.rec.params.every((p) => !p.low), "a highway round run through the same loop, even with `low` asked for, never builds a perspective camera: every frame is orthographic and carries no low parameters  [M, this run]");
  const rnd = read("src/game/Game.jsx");
  /* REVISED 16 December 2026: the run also asks for reckless drivers (verify-hothead) and pace (verify-pace). */
  /* REVISED 17 December 2026 (the showcase, verify-upgrades): and is handed the car as upgraded (spec); and (18 December, verify-race) for the rival race; the low camera's condition is unchanged. */
  /* REVISED 20 December 2026 (verify-vary): and for its own lap (vary) and the weather's spells (sky); the low camera's condition is unchanged. */
  /* REVISED 23 December 2026 (choose your road, verify-sideroads): the run also asks for side roads (sides). */
  /* REVISED 23 December 2026 (a close follow keeps the chain, verify-follow): and for the hold (keep). */
  check(/useLow = endless && lowCam && glOk === true/.test(rnd) && /\(useLow \? withLowCam\(newEndless\(endSeed, \{ car, sections: true, vary: true, sides: true, cond, sky, reckless: true, race: true, spec, keep: true, pace: true \}\)\) : newEndless\(endSeed, \{ car, sections: true, vary: true, sides: true, cond, sky, reckless: true, race: true, spec, keep: true, pace: true \}\)\)/.test(rnd), "in Game.jsx the low camera is Endless only and 3D only: `useLow = endless && lowCam && glOk`  [source text]");

  /* ---- 18.5 placement beyond the haze ---- */
  console.log("  18.5 PLACEMENT: with the low camera on, no car is placed nearer than the haze's end, at 90% of the top, 120 s, the Fastback and the Longtail");
  const SECS = quick ? 60 : 120, SEEDS = quick ? [1, 2] : [1, 2, 3, 4];
  const meet = async (id, low) => {
    const r = { id, low, met: 0, T: 0, held: 0, n: 0, placed: [], ahead: 0 };
    for (const seed of SEEDS) {
      const seen = new Set(), es0 = esOf(seed, id, low), known = new Set(es0.world.actors.map((a) => a.id)); let i = 0;
      runPinned(es0, CARS[id], { frac: 0.9, secs: SECS, hook: (e) => {
        i++; const w = e.world, mp = poseOf(w, e.me), others = w.actors.filter((a) => !a.player && !a.parked && !a.shadow && !a.offLane);
        for (const a of others) { const p = poseOf(w, a); if (Math.hypot(p.x - mp.x, p.y - mp.y) < 30) seen.add(a.id); }
        for (const a of w.actors) { if (known.has(a.id)) continue; known.add(a.id); if (a.placed != null) { const p = poseOf(w, a); r.placed.push({ dist: Math.hypot(p.x - mp.x, p.y - mp.y), seed }); } }
        if (i % 20 === 0) { r.held += others.length / w.target; r.n++; r.ahead += others.filter((a) => (a.k ?? 0) === (e.me.k ?? 0) && a.s - e.me.s > 0 && a.s - e.me.s < 500).length; }
      } });
      r.met += seen.size; r.T += SECS;
    }
    return r;
  };
  const res = {};
  for (const id of ["fastback", "longtail"]) {
    res[id] = await meet(id, true);
    const r = res[id], end = hazeFor(id).end, min = Math.min(...r.placed.map((p) => p.dist));
    console.log(`        ${id} low cam, held at ${(0.9 * CARS[id].top * 3.6).toFixed(0)} km/h, ${SEEDS.length} seeds x ${SECS} s [M, this run]: ${r.placed.length} cars placed, the nearest at ${min.toFixed(0)} m against the haze's end ${end} m; ${(r.met / (r.T / 60)).toFixed(1)} cars met a minute; the shaped count held ${(100 * r.held / r.n).toFixed(0)}% of the target`);
    check(r.placed.length >= 20, `the case arose: shaping placed ${r.placed.length} cars around the ${CARS[id].name} in the low camera (at least 20)  [M, this run]`);
    check(r.placed.every((p) => p.dist >= end) && r.placed.every((p) => p.dist >= end - 1e-9), `no car was placed nearer than the haze's far end for the ${CARS[id].name}, ${end} m: nearest ${min.toFixed(1)} m of ${r.placed.length}  [M, this run]`);
  }
  /* the meets a minute, low against usual, the Fastback at its 90% (spec section 2): reported; the window held is asserted at slice 22's own 90% bar */
  const usual = await meet("fastback", false), low = res.fastback;
  console.log(`        THE FASTBACK at 90% of its top (${(0.9 * CARS.fastback.top * 3.6).toFixed(0)} km/h), ${SEEDS.length} seeds x ${SECS} s [M, this run]: cars met a minute (within 30 m) ${(low.met / (low.T / 60)).toFixed(1)} low camera against ${(usual.met / (usual.T / 60)).toFixed(1)} usual; shaped count held ${(100 * low.held / low.n).toFixed(0)}% against ${(100 * usual.held / usual.n).toFixed(0)}%; cars within 500 m ahead on its road ${(low.ahead / low.n).toFixed(1)} against ${(usual.ahead / usual.n).toFixed(1)}`);
  check(low.n >= 100 && usual.n >= 100 && low.met > 0 && usual.met > 0, `the case arose: ${low.n} and ${usual.n} one-second samples of the shaped count, and cars met in both  [M, this run]`);
  check(low.held / low.n >= 0.9, `the low camera's window still holds the target at the Fastback's 90% top: ${(100 * low.held / low.n).toFixed(0)}% (the bar 90%, slice 22's [invented]); if it fell short, shapeAhead would be widened as slice 27 did  [M, this run]`);
  return { rows, low, usual, res };
}
