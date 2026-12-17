/* =====================================================================
   THE HIGHWAY DRIVE ON THE SCREEN (slice 19): the loop that draws highway.js's drive and carries the player's hands into it. The shape is Game.jsx's runRound: a canvas
   (and a WebGL one under it in the 3D look), a 20 Hz accumulator, the chase camera, everything on the canvas and nothing in React state from a frame.

   The controls are the map screen's (iso/controls.js): a horizontal drag steers, the right-hand slider is the pedal; the indicator is two visible buttons, LEFT and RIGHT, at the
   bottom left (slice 20: it had been two faint top-corner tap zones, and Jay found no way to indicate), lit and blinking while on. THE VIEW CONE IS A DRAWING (slice 21): the world is stepped whole,
   `viewStep` (highway.js) decides what is drawn, the ground outside the view polygon is fogged, and a road user that left the view stays as a fading ghost.
   ===================================================================== */
import { sceneFor, actorsOf } from "../apps/MapRoad.jsx";
import { withGameBody } from "./look.js";
import { sceneArgs } from "./round.js";
import { hwTick, highwayVerdict, speedZoom, viewStep, ghostPose, footprintOf, eyeAt, EXIT_NO, toExit, laneState } from "./highway.js";
import { DT } from "../sim/crossing.js";
import { pageMore, pageLeft } from "../sim/pace.js";
import { driverPose, carriedPlayer, followTarget, headwayOf, aheadOf } from "../sim/drive.js";
import { poseOnGraph, limitAt } from "../sim/graph.js";
import { drawFrame } from "../iso/draw.js";
import { createStage } from "./three/stage.js";
import { overlayContext, drawOverlays } from "./three/overlay.js";
import { viewOf } from "../iso/project.js";
import { newChase, chaseStep, zoomFor, UP_HEADING } from "../iso/chase.js";
import { lowFog, lowCamFor, fogFor } from "./lowcam.js";
import { watched, HANDS_OFF, WATCH, watchRects, watchLens } from "./watch.js";
import { withRigDrawn } from "./rigdraw.js";
import { newBody } from "../iso/body.js";
import { controls } from "../iso/controls.js";
import { signalRects, hornRect } from "./signalbuttons.js";
import { lookRects, LOOK_KEYS, newGlance, press as lookPress, release as lookRelease, stepGlance, glanceLens, lookToggleRect } from "./glance.js";
import { newFree, grab as freeGrab, drag as freeDrag, letGo as freeLetGo, holding as freeHolding, freeLens } from "./freelook.js";
import { drawSlider, drawWheelBar, drawReadout } from "../iso/hud.js";
import { enTick, kmOf, endlessZoom, HORN_MAX } from "./endless.js";
import { CHAIN, pointsText, multText, quietLeft } from "./chain.js";
import { TEST_MULT } from "./unlocks.js";
import { CARS, hudSpeed } from "./cars.js";
import { paintCarCue } from "./carlook.js";
import { drawBeams, nightLayer } from "./beam.js";
import { withCues, drawHornCues } from "./hornCue.js";
import { DRAW_M } from "./three/beams.js";
import { timeOf, BEAM_STRENGTH, HAZE } from "./daynight.js";
import { drawRasterHud, drawRasterButton, drawRasterPips } from "./nightraster/hud.js";
import { drawPixelText } from "./nightraster/pixelfont.js";
import { NR } from "./nightraster/palette.js";
import { pauseRect, pauseMenuRects, PAUSE_TITLE, PAUSE_KEYS, canPause } from "./pause.js";
import { throttleOf, soundRect, soundLabel } from "./sound.js";
import { carSound } from "./audio.js";
import { newRadio, radioRects, radioLabel, volumeAt, STATION } from "./radio.js";
import { radioSound, setRadioOn, setRadioVolume } from "./radioAudio.js";

const DPR_CAP = 2;
const AFTER_END = 600;                       // ms the drive keeps drawing after it ends [invented, the round's own]
const EDGE_PX = 10;   // the fog of war outside the view: dark, cool, grey, with a soft edge of EDGE_PX [invented, for Jay]
/* The fog's colour and strength at each time are daynight.js HAZE: darker than the ground of its own time, by day, at dusk and by night (slice 24, 27) [invented, for Jay]. */
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const AMBER = "#F2B84B";
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/* THE RADIO'S LINE (radio.js, radioAudio.js): a dark pill under the score, the station's tag in amber, the words wrapped to at most three lines, on the canvas like the rest of the HUD. */
export const TICKER = Object.freeze({ y: 160, px: 14, line: 18, pad: 10, max: 3 });
function drawTicker(ctx, size, text) {
  const maxW = Math.min(size.w - 32, 420), tag = STATION.tag;
  ctx.font = `700 ${TICKER.px}px ${FONT}`;
  const tagW = ctx.measureText(tag).width + 10;
  ctx.font = `500 ${TICKER.px}px ${FONT}`;
  const lines = [], words = text.split(" "), room = maxW - 2 * TICKER.pad - tagW;
  let cur = "";
  for (const w of words) { const next = cur ? `${cur} ${w}` : w; if (ctx.measureText(next).width > room && cur) { lines.push(cur); cur = w; } else cur = next; }
  if (cur) lines.push(cur);
  if (lines.length > TICKER.max) { lines.length = TICKER.max; lines[TICKER.max - 1] += "…"; }
  const h = lines.length * TICKER.line + 2 * TICKER.pad - 4, x = (size.w - maxW) / 2;
  ctx.fillStyle = "rgba(20,22,26,0.78)"; ctx.beginPath(); ctx.roundRect(x, TICKER.y, maxW, h, 12); ctx.fill();
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.font = `700 ${TICKER.px}px ${FONT}`; ctx.fillStyle = AMBER; ctx.fillText(tag, x + TICKER.pad, TICKER.y + TICKER.pad - 1);
  ctx.font = `500 ${TICKER.px}px ${FONT}`; ctx.fillStyle = "rgba(240,242,246,0.95)";
  lines.forEach((l, i) => ctx.fillText(l, x + TICKER.pad + tagW, TICKER.y + TICKER.pad - 1 + i * TICKER.line));
}

/* THE FOLLOW MARK on the throttle (slice 21; MapRoad.jsx's own line): the sim's followTarget for the car ahead in the player's lane, none where there is a stop to make or nobody ahead. */
export const followFor = (me, world, ahead = aheadOf(me, world.course, world)) => (ahead.stop ? null : followTarget(me, headwayOf(me, world)));

function gameScene(def) {
  const sc = sceneFor(...sceneArgs(def));
  if (!def.map().roads.every((r) => r.oneWay)) return sc;
  return { ...sc, junctions: sc.junctions.map((j) => (j.signs.some((s) => s.kind === "do-not-enter") ? { ...j, signs: j.signs.filter((s) => s.kind !== "do-not-enter") } : j)) };
}

/* THE EXIT'S SIGNS, in the world: the board at the gore and the advance board a kilometre out, each a green board on its posts at the right of the road, drawn with the picture. */
export function exitSigns(world, ex) {
  if (!ex?.route) return [];
  const out = [];
  for (const [d, text] of [[10, `EXIT ${EXIT_NO}`], [1000, `EXIT ${EXIT_NO}  1 KM`]]) {
    const s = Math.max(0, ex.gore - d), pose = poseOnGraph(world.course, ex.k, ex.route, s);
    const h = ((pose.heading ?? 0) * Math.PI) / 180, side = 6.5;
    out.push({ x: pose.x + Math.cos(h + Math.PI / 2) * side, y: pose.y + Math.sin(h + Math.PI / 2) * side, z: pose.z ?? 0, text });
  }
  return out;
}

/* SLICE 30, THE LOW CHASE CAMERA (lowcam.js; Endless and the 3D look only): with `low` and a stage, the frame is the perspective camera at the car, in the car's own haze, and the 2D overlays that are a top-down drawing -- the headlight beams,
   the view-cone fog and the ghosts, the exit signs and the horn badge -- are not drawn (they do not fit a perspective view); the cars' own lamps in 3D, the HUD and a frame counter (median and 90th percentile of the last 90 frames, for Jay's phone) are. `makeStage` is createStage, replaceable by a check. */
/* NIGHT RASTER (nightraster/, Jay's pick of 12 December): with `raster` as well as the low camera, the run is always night, the stage draws the look (three/stage.js `low.raster`) and the HUD is redrawn in it at the same places. */
export function runHighwayDrive({ canvas, gl = null, hs0, onEnd, low = false, raster = false, looks = false, onLooks = null, makeStage = createStage, raf: schedule = requestAnimationFrame, cancel = cancelAnimationFrame, win = typeof window !== "undefined" ? window : null }) {
  const ctx = canvas.getContext("2d"), def = hs0.def, sc = gameScene(def), endless = !!def.endless, car = endless ? CARS[hs0.car] ?? null : null;   // ENDLESS (slice 22) is this loop with its own tick, HUD and verdict
  const stage = gl ? makeStage(gl) : null, over = overlayContext(ctx);
  const lowOn = !!(low && stage && endless && car), haze = lowOn ? lowFog(hs0.car) : null, frames = [];   // `frames`: the last 90 frame times in ms (the counter)
  let counter = "";
  const nrOn = lowOn && !!raster;
  const sound = endless ? carSound(car) : null;   // the make's engine and horn (sound.js, audio.js); the sound button is on the pause screen and M mutes
  const radio = endless ? newRadio(def.seed ?? 0, car) : null, radioOut = endless ? radioSound() : null;   // THE HIGHWAY RADIO (radio.js decides, radioAudio.js plays); its switch and volume are on the pause screen
  let crashAt = null, crashLane = null, volId = null;   // the crash's tick (world.t) and the lane it closed, for the radio; `volId`: the finger on the radio's volume track
  const time = timeOf(def.seed), strength = BEAM_STRENGTH[time], fog = HAZE[time];   // the drive's own draw of day or night (daynight.js)
  if (stage) { stage.setScene(sc); stage.setTime(time); }
  let tickN = 0, hornQ = false, hs = hs0, owed = 0, lastAt = 0, handle = 0, endAt = null, watchAt = null, leave = null, stopped = false, chase = null, hzCanvas = null, mem = new Map(), cueDone = new Map();
  /* `watchAt`: when the watch after a crash began (watch.js), the frame clock; `leave`: the button that ends it, "again" or "score". */
  sc.world = hs.world; sc.me = hs.me;
  const body = newBody(), ctl = controls(), held = new Set(), btnIds = new Set(), glance = newGlance(), free = newFree();   // `glance`: look left, right and back (glance.js), the low camera only; `free`: the finger's turn of the camera in the watch (freelook.js)
  let looksOn = !!looks;   // the look buttons shown (glance.js THE TOGGLE): hidden unless the player turned them on; kept by Game.jsx through onLooks
  let paused = false, pauseLeave = null;   // PAUSE (pause.js): nothing is stepped while `paused`; `pauseLeave` is the menu's RESTART or QUIT, taken on the next frame
  const pauseNow = () => { if (paused || stopped || !canPause(endless, hs.end, watchAt != null)) return; paused = true; held.clear(); hornQ = false; };   // a key held at the pause is let go, so the car does not run on at the resume

  const fit = () => {
    const dpr = Math.min(DPR_CAP, (win && win.devicePixelRatio) || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, dpr };
  };
  const local = (e) => { const b = canvas.getBoundingClientRect(); return { id: e.pointerId, x: e.clientX - b.left, y: e.clientY - b.top }; };
  const onDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    if (stopped) return;
    const q = local(e), size = { w: canvas.clientWidth, h: canvas.clientHeight };
    /* PAUSED (pause.js): the menu takes the tap; nothing else does. */
    if (paused) {
      btnIds.add(q.id);
      if (sound && inRect(soundRect(size), q.x, q.y)) { sound.toggleMute(); return; }
      if (radioOut) {   // THE RADIO (radio.js): its switch, and its volume, set where the finger lands and followed while it moves
        const rr = radioRects(size, pauseMenuRects(size));
        if (inRect(rr.toggle, q.x, q.y)) { setRadioOn(!radioOut.on); return; }
        if (inRect(rr.volume, q.x, q.y)) { volId = q.id; setRadioVolume(volumeAt(rr.volume, q.x)); return; }
      }
      const m = pauseMenuRects(size).find((r) => inRect(r, q.x, q.y)); if (m) { if (m.kind === "resume") paused = false; else pauseLeave = m.kind; } return; }
    /* THE WATCH (watch.js): AGAIN and SCORE take a tap once armed; anywhere else a finger turns the camera (freelook.js); the look buttons and their toggle are not there. */
    if (watchAt != null) {
      const w = watchRects(size).find((r) => inRect(r, q.x, q.y));
      if (w) { if (performance.now() - watchAt >= WATCH.armMs) leave = w.kind; return; }
      if (lowOn) freeGrab(free, q.id, q.x, q.y);
      return;
    }
    if (hs.end) return;
    if (canPause(endless, hs.end, false) && inRect(pauseRect(size), q.x, q.y)) { btnIds.add(q.id); pauseNow(); return; }
    if (endless && inRect(hornRect(size), q.x, q.y)) { btnIds.add(q.id); hornQ = true; return; }
    if (lowOn && inRect(lookToggleRect(), q.x, q.y)) { btnIds.add(q.id); looksOn = !looksOn; onLooks?.(looksOn); return; }   // THE TOGGLE (glance.js)
    const lk = lowOn && looksOn ? lookRects(size).find((r) => inRect(r, q.x, q.y)) : null;
    if (lk) { btnIds.add(q.id); lookPress(glance, q.id, lk.kind, performance.now()); return; }
    const b = signalRects(size).find((r) => inRect(r, q.x, q.y));
    if (b) { btnIds.add(q.id); ctl.signal(b.kind); return; }
    ctl.pointer("down", q.id, q.x, q.y, size, performance.now());
  };
  const onMove = (e) => { if (!stopped && paused && volId === e.pointerId && radioOut) { const q = local(e), size = { w: canvas.clientWidth, h: canvas.clientHeight }; setRadioVolume(volumeAt(radioRects(size, pauseMenuRects(size)).volume, q.x)); return; } if (stopped || paused || btnIds.has(e.pointerId)) return; const q = local(e); if (freeHolding(free, q.id)) { freeDrag(free, q.id, q.x, q.y); return; } ctl.pointer("move", q.id, q.x, q.y, { w: canvas.clientWidth, h: canvas.clientHeight }, performance.now()); };
  // The map screen's corner signal zones are not used here (Jay, 3 December: the buttons only), so a tap in a top corner leaves the indicator as it was.
  const onUp = (e) => { if (volId === e.pointerId) volId = null; if (freeHolding(free, e.pointerId)) { freeLetGo(free, e.pointerId); return; } if (btnIds.delete(e.pointerId)) { lookRelease(glance, e.pointerId, performance.now()); return; } const q = local(e), before = ctl.state.signal; ctl.pointer("up", q.id, q.x, q.y, { w: canvas.clientWidth, h: canvas.clientHeight }, performance.now()); ctl.state.signal = before; };
  const onKey = (e) => {
    if (stopped) return;
    if (e.type === "keyup") { held.delete(e.key); if (LOOK_KEYS[e.key]) lookRelease(glance, `key:${e.key}`, performance.now()); return; }
    if (e.repeat) return;
    if (sound && (e.key === "m" || e.key === "M")) { sound.toggleMute(); e.preventDefault(); return; }
    if (PAUSE_KEYS.includes(e.key) && (paused || canPause(endless, hs.end, watchAt != null))) { if (paused) paused = false; else pauseNow(); e.preventDefault(); return; }   // P and Escape (pause.js); in the watch Escape is SCORE, below
    if (paused) return;
    if (watchAt != null && (e.key === "Enter" || e.key === "Escape")) { if (performance.now() - watchAt >= WATCH.armMs) leave = e.key === "Enter" ? "again" : "score"; e.preventDefault(); return; }   // the watch's buttons on a keyboard
    if (lowOn && LOOK_KEYS[e.key]) { lookPress(glance, `key:${e.key}`, LOOK_KEYS[e.key], performance.now()); e.preventDefault(); return; }
    if (e.key === "q") ctl.signal("left"); else if (e.key === "e") ctl.signal("right"); else if (e.key === "h" && endless) hornQ = true;
    else if (e.key.startsWith("Arrow") || "wasd ".includes(e.key)) held.add(e.key);
    else return;
    e.preventDefault();
  };
  canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerup", onUp); canvas.addEventListener("pointercancel", onUp);
  win?.addEventListener("keydown", onKey); win?.addEventListener("keyup", onKey);
  const onHide = () => { if (win?.document?.visibilityState === "hidden") pauseNow(); };   // the phone locked or another app opened: the run waits (pause.js)
  win?.document?.addEventListener?.("visibilitychange", onHide);
  const stop = () => {
    if (stopped) return;   // the run's end stops the loop and the screen's cleanup calls stop again: the stage is torn down once (code review, 13 December)
    stopped = true; cancel(handle); stage?.dispose(); sound?.dispose(); radioOut?.dispose();
    canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp);
    win?.removeEventListener("keydown", onKey); win?.removeEventListener("keyup", onKey);
    win?.document?.removeEventListener?.("visibilitychange", onHide);
  };

  const tick = (now) => {
    if (stopped) return;
    const size = fit(), dt = paused ? 0 : lastAt ? Math.min(0.25, Math.max(0, (now - lastAt) / 1000)) : 0;
    const raw = lastAt ? now - lastAt : 0;
    lastAt = now;
    if (lowOn && raw > 0) { frames.push(raw); if (frames.length > 90) frames.shift(); if (frames.length >= 10 && (tickN++ % 15) === 0) { const q = frames.slice().sort((a, b) => a - b); counter = `${q[Math.floor(q.length / 2)].toFixed(1)} ms median · ${q[Math.floor(q.length * 0.9)].toFixed(1)} ms p90 · low cam`; } }
    if (held.size) ctl.keys(held, dt);
    owed += dt;
    const sp0 = performance.now();
    const watching = watchAt != null;
    for (let steps = 0; !paused && (!hs.end || watching) && pageMore(owed, steps, performance.now() - sp0); steps++) {
      owed -= DT;
      if (watching) { hs = enTick(hs, HANDS_OFF); continue; }   // after the crash the world goes on with the player's hands off (watch.js); the score is already settled
      const sent = ctl.state.signal;
      hs = (endless ? enTick : hwTick)(hs, { steer: ctl.state.steer, slider: ctl.state.slider, signal: sent, ...(hornQ ? { horn: true } : {}) }); hornQ = false;   // a horn press is one tick's input
      if (sent && !hs.me.signal) ctl.state.signal = null;   // a lane change cancels the stalk, as a car's does
      if (hs.end && endAt == null) { endAt = now; if (endless && watched(hs.end)) watchAt = now; }
      if (watchAt != null && crashAt == null) { crashAt = hs.world.t; try { crashLane = laneState(hs.me, hs.world); } catch { crashLane = null; } }   // the crash's tick and the lane it closed, for the radio
    }
    owed = hs.end && watchAt == null ? 0 : pageLeft(owed);
    sound?.frame({ v: hs.me.v ?? 0, throttle: hs.end ? 0 : throttleOf(ctl.state.slider), honkAt: hs.me.honkAt ?? null, paused, ended: !!hs.end, dt: raw / 1000 });
    if (radio && radioOut.on) for (const l of radio.observe({ t: hs.world.t, t0: hs.t0 ?? 0, wave: hs.wave ?? 1, crashAt, crashes: hs.world.crashes, lane: crashLane })) radioOut.say(l.text, { cut: l.kind === "crash" });   // the crash report cuts in
    radioOut?.frame({ paused, now });
    sc.world = hs.world; sc.me = hs.me;
    if (endAt != null && (watchAt == null ? now - endAt >= AFTER_END : leave != null)) { stop(); onEnd(endless ? { endless: true, why: hs.end.why, m: hs.dist, wave: hs.wave, score: hs.score ?? 0, bestMult: hs.chain?.best ?? 1, ...(leave === "again" ? { again: true } : {}) } : highwayVerdict(hs), { tape: null, def }); return; }
    /* RESTART and QUIT from the pause menu (pause.js): the run so far ends as a crash's would, RESTART straight into a fresh run (Game.jsx's AGAIN), QUIT to the end card. */
    if (pauseLeave) { stop(); onEnd({ endless: true, why: "quit", m: hs.dist, wave: hs.wave, score: hs.score ?? 0, bestMult: hs.chain?.best ?? 1, ...(pauseLeave === "restart" ? { again: true } : {}) }, { tape: null, def }); return; }

    const me = hs.me, world = hs.world, t = world.t + owed;
    let all = actorsOf(withGameBody(sc), owed, body).map((a) => (a.player && car ? { ...a, colour: car.colour, shape: car.lead, tier: car.tier, carId: car.id, ...(endless && watched(hs.end) ? { wrecked: true } : {}) } : a.name ? { ...a, name: undefined } : a));   // the chosen car's own paint (cars.js), in both looks, and its id for its Blender model (three/actors.js carModelIdOf); after a crash it is `wrecked`, so its parts come off (three/actors.js breakCar)
    if (hs.me.body) all = withRigDrawn(all, hs.me, owed, hs.world.course);   // slice 34: the rig's tractor and trailer (rigdraw.js)
    const p = driverPose(carriedPlayer(me, owed), world.course);
    const byId = new Map(world.actors.map((a) => [a.id, a]));
    const vs = viewStep(mem, eyeAt(p, me), all, t, (id) => { const a = byId.get(id); return a && a.route != null ? { k: a.k ?? 0, route: a.route, s: a.s, v: a.v ?? 0 } : null; });
    mem = vs.mem;
    const shown = vs.live, shownC = withCues(shown, world, byId, cueDone), allC = withCues(all, world, byId, cueDone);   // slice 35: the horn's answer on the poses that have one (hornCue.js)
    chase = chase ? chaseStep(chase, { ...p, ...(me.slide ? { heading: me.slide.h0 } : {}), v: me.v }, dt, { rotate: true }) : newChase({ x: p.x, y: p.y, z: p.z ?? 0 }, p.heading);   // a wreck that spins (sim/wreck.js): the camera keeps the way the car pointed when it hit
    const k0 = zoomFor(size.w, size.h, chase.lead, 0.55, 30), k = endless ? endlessZoom(size.w, size.h, chase.lead, k0, me.v) : speedZoom(k0, me.v, zoomFor(1e6, size.h, chase.lead, 0.55, 30)), cam = { x: chase.x, y: chase.y, z: chase.z, rot: chase.rot };
    if (stage) ctx.clearRect(0, 0, size.w, size.h);
    const view = viewOf(k, { ...cam, id: null }, cam.rot, size);
    const frameScene = { roads: sc.roads, terrain: sc.terrain, cam: { ...cam, id: null }, rot: cam.rot, k, tilt: false, actors: shown, groundAt: sc.ground, junctions: sc.junctions, sidewalks: sc.sidewalks, stops: sc.stops, props: sc.props, t, lights: world.lights };
    const lens0 = lowOn && watchAt != null ? freeLens(watchLens(lowCamFor(hs0.car), (now - watchAt) / 1000), free) : lowCamFor(hs0.car), gl8 = lowOn ? stepGlance(glance, dt, now, lens0) : null;   // a glance turns the low camera round the car (glance.js): the picture only; in the watch it also rises and pulls back (watch.js)
    const fogNow = lowOn && watchAt != null ? fogFor(hs0.car, glanceLens(lens0, gl8.back)) : haze;   // in the watch the haze stays where it is on the road (lowcam.js fogFor)
    if (lowOn) stage.frame({ size, k, cam: { x: p.x, y: p.y, z: p.z ?? 0 }, rot: cam.rot, offset: null, actors: allC, t, lights: world.lights, beams: { world, poses: all, strength, reach: Math.min(DRAW_M, haze.far) }, low: { heading: UP_HEADING - chase.rot + gl8.yaw + free.yaw, fogNear: fogNow.near, fogFar: fogNow.far, raster: nrOn, lens: glanceLens(lens0, gl8.back) } });   // the car's own place, not the chase camera's lead; no overlays. EVERY actor, not the view cone's: the cone stops at VIEW_RANGE 300 m, nearer than the haze's end for 9 of the 15 cars, so cars popped in through thin haze; in perspective the depth buffer hides what is behind a truck and the fog what is far (slice 30 review)
    else if (stage) { stage.frame({ size, k, cam, rot: cam.rot, offset: null, actors: shownC, t, lights: world.lights, beams: { world, poses: all, strength, only: new Set(shown.map((a) => a.id)) } }); drawOverlays(over, size, frameScene); }
    else {
      drawFrame(ctx, size, frameScene, { look: "game" });
      /* THE CAR'S SHAPE CUE in the Classic look (carlook.js), over the shared renderer's car; the 3D look builds its own (three/actors.js). */
      const mine = car ? shown.find((a) => a.player) : null;
      if (mine) paintCarCue(ctx, view, mine, car.lead, car.colour, cam.rot);
      if (strength) nightLayer(ctx, size, time);
    }
    const poly = (c, pts) => { c.beginPath(); pts.forEach((q, i) => { const [x, y] = view.P(q.x, q.y, p.z ?? 0); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); };
    /* THE HEADLIGHT BEAMS (slice 24, beam.js), BY NIGHT: every vehicle in the view, cut by every other vehicle's footprint (the hidden ones cast their shadows too), before the fog so the fog covers what the eye cannot see. */
    /* SLICE 35: with the 3D stage the beams are a mesh on the road in the stage (three/beams.js, from beam.js's own beamsOf and litPolygon), in both of its cameras; only the plain 2D look paints them on the canvas, and its horn cues */
    if (!stage) { if (strength) drawBeams(ctx, { ...view, size }, world, all, new Set(shown.map((a) => a.id)), strength); drawHornCues(ctx, view, shownC, k); }

    /* THE EXIT'S SIGNS, in the world (before the haze: a sign a long way ahead is in the cone). */
    for (const sg of lowOn ? [] : exitSigns(world, hs.ex)) {
      const [x, y] = view.P(sg.x, sg.y, sg.z);
      if (x < -80 || x > size.w + 80 || y < -80 || y > size.h + 80) continue;
      const w = Math.max(54, 9 * k), h = Math.max(24, 3.4 * k);
      ctx.font = `700 ${Math.max(11, Math.round(h * 0.42))}px ${FONT}`;
      ctx.fillStyle = "#3b3f46"; ctx.fillRect(x - w * 0.34, y - h * 0.2, 3, h * 0.9); ctx.fillRect(x + w * 0.34 - 3, y - h * 0.2, 3, h * 0.9);
      ctx.fillStyle = "#0b6b3a"; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x - w / 2, y - h * 1.25, w, h, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(sg.text, x, y - h * 0.75);
    }
    /* THE VIEW CONE (slice 21), as Commandos draws it: the world as it is inside the polygon the eye can see, and outside it the ground dark, cool and grey with a soft edge. The fog is solid on a scratch
       canvas with the polygon cut out of it (blurred, so the edge is soft), then laid over the picture. The cars outside the view were not drawn. */
    const hz = lowOn ? null : (hzCanvas = hzCanvas ?? (win?.document ? win.document.createElement("canvas") : null));
    if (hz) {
      if (hz.width !== canvas.width || hz.height !== canvas.height) { hz.width = canvas.width; hz.height = canvas.height; }
      const hc = hz.getContext("2d"), dpr = canvas.width / size.w;
      hc.setTransform(dpr, 0, 0, dpr, 0, 0); hc.globalCompositeOperation = "source-over"; hc.filter = "none"; hc.clearRect(0, 0, size.w, size.h);
      hc.fillStyle = fog.rgb; hc.fillRect(0, 0, size.w, size.h);
      hc.globalCompositeOperation = "destination-out"; hc.filter = `blur(${EDGE_PX}px)`; hc.fillStyle = "#000";
      poly(hc, vs.poly); hc.fill();
      hc.filter = "none"; hc.globalCompositeOperation = "source-over";
      ctx.save(); ctx.globalAlpha = fog.alpha; ctx.drawImage(hz, 0, 0, size.w, size.h); ctx.restore();
    }
    /* THE GHOSTS: a road user that left the view, carried on in its lane at the speed it was last seen at, translucent with a dashed outline, fading over 3 s: never a live car. */
    for (const g of lowOn ? [] : vs.ghosts) {
      poly(ctx, footprintOf(ghostPose(world.course, g)));
      ctx.fillStyle = `rgba(214,226,240,${(0.34 * g.alpha).toFixed(3)})`; ctx.fill();
      ctx.setLineDash([6, 4]); ctx.strokeStyle = `rgba(255,255,255,${(0.9 * g.alpha).toFixed(3)})`; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    }

    /* THE HUD, on the canvas. */
    if (lowOn && counter) { ctx.font = `600 12px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "top"; const cw = ctx.measureText(counter).width + 12; ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.fillRect(8, 54, cw, 20); ctx.fillStyle = "rgba(230,232,236,0.9)"; ctx.fillText(counter, 14, 58); }   // under the look toggle (glance.js)
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    /* ENDLESS draws its SCORE here, on the canvas (slice 31): points with a thousands separator, the km beneath it, smaller; the wave on the right; and on the left, with a chain live, the multiplier with a thin bar that drains over the
       quiet stretch, and the word of the last link for a second. Nothing is React state. Without a chain nothing is drawn at the left. */
    if (endless && nrOn) {
      const ch = hs.chain ?? { links: 0, mult: 1 };
      drawRasterHud(ctx, size, { score: hs.score ?? 0, km: kmOf(hs.dist), wave: hs.wave, kmh: me.v * 3.6, mult: ch.mult, links: ch.links, quiet: ch.links > 0 ? quietLeft(ch, world.t) : 0, pop: hs.pop ? { word: hs.pop.word, age: world.t - hs.pop.t } : null, popS: CHAIN.POP_S });
      ctx.textAlign = "center"; ctx.textBaseline = "top";
    } else if (endless) {
      const pts = pointsText(hs.score ?? 0), kmText = `${kmOf(hs.dist).toFixed(1)} km`, ch = hs.chain ?? { links: 0, mult: 1 };
      ctx.font = `700 18px ${FONT}`;
      const bw = Math.min(size.w - 32, ctx.measureText(pts).width + 32), left = (size.w - bw) / 2;   // the pill's own place and size, as slice 29's bar was set against its lower edge (112 px)
      ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect((size.w - bw) / 2, 78, bw, 34, 17); ctx.fill();
      ctx.fillStyle = AMBER; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(pts, size.w / 2, 91);
      ctx.font = `600 10px ${FONT}`; ctx.fillStyle = "rgba(230,232,236,0.75)"; ctx.fillText(kmText, size.w / 2, 104);
      ctx.font = `600 14px ${FONT}`; ctx.textAlign = "left"; ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.fillText(`wave ${hs.wave}`, left + bw + 10, 95);
      if (ch.links > 0) {
        const xr = left - 10, q = quietLeft(ch, world.t);
        ctx.font = `700 19px ${FONT}`; ctx.textAlign = "right"; ctx.fillStyle = AMBER; ctx.fillText(multText(ch.mult), xr, 92);
        ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(xr - 56, 103, 56, 3);
        ctx.fillStyle = AMBER; ctx.fillRect(xr - 56 * q, 103, 56 * q, 3);
        const age = hs.pop ? world.t - hs.pop.t : Infinity;
        if (age >= 0 && age < CHAIN.POP_S) {
          ctx.globalAlpha = Math.min(1, (CHAIN.POP_S - age) / 0.3); ctx.font = `700 13px ${FONT}`; ctx.fillStyle = hs.pop.word === "CLOSE" ? "#ff9a8f" : "#8fd694"; ctx.fillText(hs.pop.word, xr, 118); ctx.globalAlpha = 1;
        }
      }
      ctx.textAlign = "center"; ctx.textBaseline = "top";
    } else {
      const say = hs.said[hs.said.length - 1]?.text ?? "";
      ctx.font = `700 19px ${FONT}`;
      const bw = Math.min(size.w - 32, ctx.measureText(say).width + 32);
      ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect((size.w - bw) / 2, 78, bw, 34, 17); ctx.fill();
      ctx.fillStyle = AMBER; ctx.textBaseline = "middle"; ctx.fillText(say, size.w / 2, 95); ctx.textBaseline = "top";
    }
    const lim = limitAt(world.course, me) ?? 27.8, kmh = Math.round(me.v * 3.6), left = toExit(me, world, hs.ex), lane = laneState(me, world);
    if (!nrOn) drawReadout(ctx, endless ? `${kmh} km/h` : `${kmh} km/h · limit ${Math.round(lim * 3.6)}${left > 0 && hs.n >= 3 ? ` · exit ${left > 950 ? (left / 1000).toFixed(1) + " km" : Math.round(left / 10) * 10 + " m"}` : ""}`, 8, size.h - 96 - 36, { maxW: size.w - 80 });
    const ahead = aheadOf(me, world.course, world), follow = followFor(me, world, ahead);
    if (watchAt == null) {
    drawSlider(ctx, size, ctl.state.slider, car ? hudSpeed(car, me.v) : me.v, me.grade ?? 0, ahead.stop, follow);   // the maintain band is drawn against the old car's T_MAX: a car's own speed is shown as the one that costs the same share
    drawWheelBar(ctx, size, ctl.state.steer);
    }
    const blink = Math.floor(now / 400) % 2 === 0;
    /* THE WATCH (watch.js): AGAIN and SCORE in the signals' row, faint until they take a tap; the signals, the horn, the pedal and the wheel are not drawn. */
    if (watchAt != null) {
      const armed = now - watchAt >= WATCH.armMs;
      ctx.globalAlpha = armed ? 1 : 0.45;
      for (const r of watchRects(size)) {
        const main = r.kind === "again";
        if (nrOn) { drawRasterButton(ctx, r, r.label, main && armed ? "lit" : "off"); continue; }
        ctx.fillStyle = main ? AMBER : "rgba(20,22,26,0.72)"; ctx.strokeStyle = main ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = main ? "#1a1c20" : "#ffffff"; ctx.font = `700 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.font = `600 13px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(lowOn ? "Crashed. Drag to look around, or go again." : "Crashed. Watch the traffic, or go again.", size.w / 2, 124);
    }
    if (watchAt == null) for (const r of signalRects(size)) {
      const on = ctl.state.signal === r.kind, lit = on && blink;
      if (nrOn) { drawRasterButton(ctx, r, r.label, lit ? "lit" : on ? "armed" : "off"); continue; }
      ctx.fillStyle = lit ? AMBER : on ? "rgba(242,184,75,0.4)" : "rgba(20,22,26,0.72)"; ctx.strokeStyle = on ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lit ? "#1a1c20" : "#ffffff"; ctx.font = `700 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
    }
    /* LOOK LEFT, RIGHT AND BACK (glance.js): three buttons above the signals, the low camera only, lit while that way is being looked; shown only while the toggle in the top left is on, and never in the watch,
       where a finger turns the camera (freelook.js). */
    if (lowOn && watchAt == null) {
      const r = lookToggleRect();
      if (nrOn) drawRasterButton(ctx, r, r.label, looksOn ? "armed" : "off");
      else {
        ctx.fillStyle = looksOn ? "rgba(242,184,75,0.4)" : "rgba(20,22,26,0.72)"; ctx.strokeStyle = looksOn ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }
    if (lowOn && looksOn && watchAt == null) {
      for (const r of lookRects(size)) {
        const on = gl8?.kind === r.kind;
        if (nrOn) { drawRasterButton(ctx, r, r.label, on ? "lit" : "off"); continue; }
        ctx.fillStyle = on ? AMBER : "rgba(20,22,26,0.72)"; ctx.strokeStyle = on ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = on ? "#1a1c20" : "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }
    /* THE HORN (slice 27, Endless): its button with the charges as pips, lit for the length of a honk (the sim's HONK_FOR is the badge's; the button follows the same stamp). */
    if (endless && watchAt == null) {
      const r = hornRect(size), n = hs.horn?.n ?? 0, honking = me.honkAt != null && world.t - me.honkAt < 0.35;
      if (nrOn) { drawRasterButton(ctx, r, r.label, honking ? "lit" : "off", { labelY: r.y + 11 }); drawRasterPips(ctx, r, n, HORN_MAX); }
      else {
      ctx.fillStyle = honking ? AMBER : "rgba(20,22,26,0.72)"; ctx.strokeStyle = honking ? AMBER : n ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.22)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = honking ? "#1a1c20" : n ? "#ffffff" : "rgba(255,255,255,0.45)"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + 18);
      for (let i = 0; i < HORN_MAX; i++) { ctx.fillStyle = i < n ? AMBER : "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.arc(r.x + r.w / 2 + (i - (HORN_MAX - 1) / 2) * 14, r.y + r.h - 14, 4.5, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    /* THE TEST DRIVE (unlocks.js): the time left and the chain to reach, under the score; gone once the run has ended. */
    if (endless && hs.limit != null && !hs.end) {
      const left = Math.max(0, Math.ceil(hs.limit - (world.t - hs.t0))), got = (hs.chain?.best ?? 1) >= TEST_MULT - 1e-9;
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = `700 15px ${FONT}`; ctx.fillStyle = got ? "#8fd694" : AMBER;
      ctx.fillText(`TEST DRIVE ${left} s · ${got ? `${multText(TEST_MULT)} reached` : `reach ${multText(TEST_MULT)}`}`, size.w / 2, 140);
    }
    if (lane.accel && hs.n === 0) { ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.font = `13px ${FONT}`; ctx.textBaseline = "top"; ctx.fillText("Signal, and move over when there is room.", size.w / 2, 120); }
    const said = radioOut?.line(now);
    if (said && !paused) drawTicker(ctx, size, said);
    /* PAUSE (pause.js): the button in the top right while the run can be paused; paused, the picture is dimmed under the menu. */
    if (!paused && canPause(endless, hs.end, watchAt != null)) {
      const r = pauseRect(size);
      if (nrOn) drawRasterButton(ctx, r, r.label, "off");
      else {
        ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }
    if (paused) {
      ctx.fillStyle = "rgba(10,12,16,0.62)"; ctx.fillRect(0, 0, size.w, size.h);
      const ms = pauseMenuRects(size);
      if (nrOn) drawPixelText(ctx, PAUSE_TITLE, size.w / 2, ms[0].y - 48, { px: 3, colour: NR.hud.amber, align: "center", glow: NR.hud.glow });
      else { ctx.fillStyle = AMBER; ctx.font = `700 26px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(PAUSE_TITLE, size.w / 2, ms[0].y - 32); }
      for (const r of ms) {
        const main = r.kind === "resume";
        if (nrOn) { drawRasterButton(ctx, r, r.label, main ? "lit" : "off"); continue; }
        ctx.fillStyle = main ? AMBER : "rgba(20,22,26,0.85)"; ctx.strokeStyle = main ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = main ? "#1a1c20" : "#ffffff"; ctx.font = `700 16px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
      if (radioOut) {   // THE RADIO (radio.js): its switch, and its volume as a track with the level filled
        const rr = radioRects(size, ms), on = radioOut.on, label = radioLabel(on), vol = radioOut.volume, tr = rr.volume;
        if (nrOn) drawRasterButton(ctx, rr.toggle, label, on ? "armed" : "off");
        else {
          ctx.fillStyle = on ? "rgba(242,184,75,0.4)" : "rgba(20,22,26,0.85)"; ctx.strokeStyle = on ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(rr.toggle.x, rr.toggle.y, rr.toggle.w, rr.toggle.h, 12); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(`${label} · ${STATION.tag}`, rr.toggle.x + rr.toggle.w / 2, rr.toggle.y + rr.toggle.h / 2);
        }
        ctx.globalAlpha = on ? 1 : 0.45;
        ctx.fillStyle = "rgba(20,22,26,0.85)"; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(tr.x, tr.y, tr.w, tr.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(242,184,75,0.55)"; ctx.beginPath(); ctx.roundRect(tr.x + 2, tr.y + 2, Math.max(0, (tr.w - 4) * vol), tr.h - 4, 10); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.font = `700 13px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(`RADIO VOLUME ${Math.round(vol * 100)}%`, tr.x + tr.w / 2, tr.y + tr.h / 2);
        ctx.globalAlpha = 1;
      }
      if (sound) {   // THE SOUND BUTTON (sound.js), where PAUSE stood
        const r = soundRect(size), label = soundLabel(sound.muted);
        if (nrOn) drawRasterButton(ctx, r, label, sound.muted ? "off" : "armed");
        else {
          ctx.fillStyle = sound.muted ? "rgba(20,22,26,0.85)" : "rgba(242,184,75,0.4)"; ctx.strokeStyle = sound.muted ? "rgba(255,255,255,0.5)" : AMBER; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
        }
      }
    }
    handle = schedule(tick);
  };
  handle = schedule(tick);
  return stop;
}
