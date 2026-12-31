/* =====================================================================
   YOUR TURN (working title): the short game's screen (GAME.md;
   WORK-game-slice2 section 7). Five rounds, each ONE FROZEN DECISION: the
   car is already at its stop line, the scene is frozen, and the player
   holds the button while the sim runs and DRAGS UP when it is their turn:
   how far up is how fast (control.js; slice 7), letting go keeps the speed,
   dragging back down brakes. The car steers itself (autopilot.js) and the
   traffic answers.

   REACT STATE CHANGES ONLY BETWEEN ROUNDS (GAME.md rule 3): the world, the
   camera and the button live in `runRound`'s own variables, the readouts
   and the button are drawn on the canvas, and when a round ends the loop
   is stopped FIRST and the result set after.

   The scene and the drawn poses are MapRoad's own (`sceneFor`, `actorsOf`):
   one implementation of the quantity (GAME.md rule 4). `sceneFor` also
   builds a world of its own from the same arguments (its static parts --
   roads, terrain, junctions -- are what is wanted); the round's world, built
   by round.js toDecision, replaces it.
   ===================================================================== */
import React, { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, ChevronRight, ChevronLeft, Eye, GraduationCap, Infinity as InfinityIcon, Wrench } from "lucide-react";
import { readJSON, writeJSON, Storage } from "../storage.js";
import { drawReasoning } from "./reason.js";
import { drawBeams, nightLayer } from "./beam.js";
import { timeOf, BEAM_STRENGTH } from "./daynight.js";
import { sceneFor, actorsOf } from "../apps/MapRoad.jsx";
import { withGameBody } from "./look.js";
import { SET_SIZE } from "./rounds.js";
import { drawLevelSet, DEFAULT_LEVEL, isLevel } from "./levelset.js";
import { LEVELS } from "./difficulty.js";
import { newHighway } from "./highway.js";
import { runHighwayDrive } from "./HighwayRun.js";
import { atTrap } from "../../tools/lib/side-start.mjs";
import { newEndless, withLowCam, kmOf, betterBest, END_WORDS as ENDLESS_END } from "./endless.js";
import { conditionsFor, skyPlan, cleanLock, isReal, realNow, LOCK0, REAL, TIMES_OF_DAY, SEASONS, WEATHERS, WEATHER_NAMES } from "./conditions.js";
import { CARS, CAR_IDS, CHOICE_IDS, RIG_ID, TIERS, REGIONS, REGION, BODY_IDS, DEFAULT_CAR, LAST_CAR_KEY, dropOldBests, scoreKeyOf, barsOf, isRig } from "./cars.js";
import { OWNED_KEY, FREE_IDS, carsOf, cleanOwned, ownedFromOld, owns, buyCar } from "./garage.js";
import { SLOTS, SLOT_NAMES, LEVELS as UP_LEVELS, UPGRADES_KEY, CREDITS_KEY, CREDIT_PER, cleanCredits, upsOf, isStock, levelsOf, tunedCar, tunedBars, creditsFor, creditsFromSearch, BAR_OF, upgradable, gainOf } from "./upgrades.js";
import { PARTS_KEY, PARTS, PART, GRADE_NAMES, FAMILY_WORDS, emptyParts, cleanParts, upgradesOf, migrate, partsFor, ownedOf, whereIs, fittedIn, fit, takeOff, buyPart, PART_SLOTS, TIRE_SLOT } from "./parts.js";
import { TIRES, TIRE_IDS, STOCK_TIRES, cleanTires, comparingTires } from "./tires.js";
import { EXHAUST_KEY, hasExhaust, cleanExhausts, cleanSystem, isStockSystem, SECTIONS as PIPE_SECTIONS, SECTION_NAMES as PIPE_SECTION_NAMES, pipeOn, SOLD as PIPES_SOLD, PIPES_KEY, cleanPipes, pipesFor, hasPipe, buyPipe, soundWords } from "./exhaust.js";
import Workbench from "./Workbench.jsx";
import Menu, { Brief } from "./menu/Menu.jsx";
import { drawLine } from "./menu/onroad.js";
import { stopFrom100, statsOf, stopOnTires } from "./carstats.js";
import { lookOf, nextLook, LOOK_LABEL } from "./dashcam.js";
import { pointsText, multText } from "./chain.js";
import { STATS_KEY } from "./stats.js";
import { ghostKeyOf, GHOST_ON_KEY, unpackGhost } from "./runghost.js";
import { driveLabel, driveFeel, COMPARE, comparing } from "./drivetrain.js";
import { roadOf, roadFromCode, roadFromSearch, roadOfRun, condOfRoad, dailyRoad, isDaily, keepRoadGhost, roadGhostKeyOf, roadWords, ROAD_GHOSTS_KEY } from "./seedrace.js";
import { copyText } from "../copy.js";
import { UNLOCKS_KEY, cleanUnlocks, emptyUnlocks, isOpen, openTierOf, nextGoal, fallbackCar, testPassed, withTestTier, truckEarned, newlyOpen, allFromSearch, MARKS, TEST_S, TEST_MULT, TRUCK_STARS, testWaveOf } from "./unlocks.js";
import { LIMIT, sceneArgs, toDecision, press, setTarget, stopNow, roundTick, verdictOf, clearOfBox, release, signalTap, TIME_CAP } from "./round.js";
import { playerBall, playerArrow } from "./box.js";
import { offsetOf, thumbTarget, zoneRect, rangeOf, isTap, DEAD, mergeRects } from "./control.js";
import { END_WORDS, TASK_WORDS, LIGHT_WORDS, LIGHT_LABEL, ARROW_LABEL, delayWords, reactionWords } from "./words.js";
import { DT } from "../sim/crossing.js";
import { pageMore, pageLeft } from "../sim/pace.js";
import { driverPose, carriedPlayer } from "../sim/drive.js";
import { drawFrame } from "../iso/draw.js";
import { createStage, hasWebGL } from "./three/stage.js";
import { overlayContext, drawOverlays } from "./three/overlay.js";
import { viewOf } from "../iso/project.js";
import { newChase, chaseStep, zoomFor } from "../iso/chase.js";
import { INTRO_END, RING_MIN_PX, REPLAY_RATE, introAt, frameCamera, decisionFrame, skidLines, relevantIds, stopOrder, speedOf, replayAt, ghostOf, ghostBox } from "./stage.js";
import { panFree, pinchFree } from "../iso/freecam.js";
import { newBody } from "../iso/body.js";
import { BUILD } from "../iso/perf.js";
import { CAR } from "../sim/traffic.js";
import { newBoost, boostStep, isHard, lagOf, shakeOf, streaksOf, spawnPuffs, PUFF_S } from "./boost.js";

const DPR_CAP = 2;
const LEVEL_KEY = "yourturn.level";   // the chosen level, through src/storage.js (slice 15)
const LEVEL_NAMES = { easy: "EASY", medium: "MEDIUM", hard: "HARD" };
const LOWCAM_KEY = "yourturn.lowcam";   // slice 30: the low chase camera in Endless, true or false, through src/storage.js; ON by default since slice 32 (Jay, 9 December: "Low cam as default"), a stored false (the player turned it off) kept
const COND_KEY = "yourturn.conditions";   // THE CONDITIONS LOCK (conditions.js; Jay, 17 December): { time, season, weather }, each "real" or a value, through src/storage.js; all "real" by default
const RASTER_KEY = "yourturn.raster";   // Night Raster (nightraster/; Jay's pick, 12 December): the low camera's look in Endless, true or false, through src/storage.js; ON by default, a stored false (the player turned it off) kept
const SIXTEEN_KEY = "yourturn.sixteen";   // THE 16-BIT LOOK (sixteen/; Jay's pick of 24 December): the low camera's look after Night Raster in Endless, true or false, through src/storage.js; OFF by default. Night Raster wins when both are stored true.
const DASHCAM_KEY = "yourturn.dashcam";   // THE DASHCAM (dashcam.js; Jay, 20 December): the low camera's third look in Endless, true or false, through src/storage.js; OFF by default. Night Raster wins when both are stored true.
const CAR_MODEL_KEY = "yourturn.carModels";   // the cars' look in 3D (Jay, 15 December: "Truck's good, start cars"): true draws the Blender cars, player and traffic (three/carmodels.js), false the code-built boxes; ON by default, a stored false kept
const TRUCK_MODEL_KEY = "yourturn.truckModel";   // the truck's look in 3D (Jay, 14 December: "Model the truck"): true draws the Blender model (three/rigmodel.js), false the code-built boxes; ON by default, a stored false kept
const LOOKS_KEY = "yourturn.lookButtons";   // the look buttons in Endless (glance.js THE TOGGLE; Jay, 15 December: hidden "for all vehicles by default"): true shows them, through src/storage.js; OFF by default, a stored true (the player turned them on) kept
const LOOK_KEY = "yourturn.look";   // "3d" or "classic", through src/storage.js (slice 16); 3D by default
const SAVING_KEY = "yourturn.garage.saving";   // the car the player is saving for (menu/Menu.jsx), through src/storage.js
const LEARN_KEY = "yourturn.learn";   // the reasoning switch (slice 13's "Learn"; labelled "Reasoning" since it moved into the Learn to drive menu), through src/storage.js
/* THE TITLE (Jay, 14 December: "Your Turn should be retired, or put behind a tutorial/learning menu"): the game opens on driving (Endless), and Your Turn's
   rounds sit behind LEARN TO DRIVE. The game has no name yet, so the title is a plain placeholder until Jay picks one; play.html's <title> matches it. */
const GAME_NAME = "Drive";
const AFTER_END = 600;    // ms the round keeps drawing after it ends, so the player sees what happened [invented; slice 4: from 1000]
const TEXT = "#E6E8EC", DIM = "#9AA3B2", AMBER = "#F2B84B", BG = "#08090b", INK = "#0b0c0e";
const FONT = "Archivo, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/* THE DECISION CAMERA holds the decision FRAME (stage.js decisionFrame: the box, the player's stop pose and the cars that decide it, from the
   first frame to GO); after GO it eases into the chase camera over BLEND ms [invented]. The player may pan and pinch while frozen or waiting
   (iso/freecam.js panFree, pinchFree) and the camera returns to the frame on its own after GO. */
export const BLEND = 600;         // ms
/* The camera follows the frame as the cars that decide it change, at this rate (1/s) [invented]. */
const FOLLOW = 6;
/* The button: at least 88 px tall [the spec's], near the bottom, full width minus margins. [instrument] */
export const BUTTON_H = 96, BUTTON_MARGIN = 16, BUTTON_FROM_BOTTOM = 24;

export const buttonRect = (box) => ({ x: BUTTON_MARGIN, y: box.h - BUTTON_H - BUTTON_FROM_BOTTOM, w: box.w - 2 * BUTTON_MARGIN, h: BUTTON_H });
/* THE MERGE ROUND'S THREE CONTROLS (slice 14b): SIGNAL turns the indicator on, MERGE moves the car over (the pressing is the decision, as GO is), the third is the speed pad (control.js mergeRects). */
export const mergeButtons = (box) => mergeRects(box, BUTTON_MARGIN, BUTTON_H, BUTTON_FROM_BOTTOM);
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/* THE CONTROL (slice 7; control.js): the player's thumb sets the speed. A touch that lands in the control's ZONE (the button's rectangle, and the
   range above it) holds the button -- the sim runs, the car waits -- and a drag UP from where it landed sets the speed the car aims for, 0 under a
   small dead zone, the limit at the top of the range. Letting go KEEPS the speed; a later touch takes over from it; a drag back down brakes. GO is the
   first tick at which the speed is above 0 (round.js setTarget). Steering is the autopilot's. */

const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const ease = (b) => b * b * (3 - 2 * b);

/* THE PLAYER'S OWN LIGHT, on the canvas (slice 11): a small three-lens housing at the top left, red over amber over green, the lit lens bright with a glow and
   the others dim, and its word under it. `lit` is round.js `playerLight`, the call the sim's drivers obey for this car's own movement -- never a second
   reading. Drawn only on the types that are about a light (`def.light`): the world's own signal heads are small at this zoom and there are four of them. */
const LENS = { red: ["#ff3b30", "#3d1411"], amber: ["#ffb020", "#3d2d0e"], green: ["#34d27b", "#0e3322"] };
const LAMP = { x: 16, y: 12, w: 36, pad: 9, gap: 5, r: 11 };
export function drawLight(ctx, lit, arrow) {
  const { x, y, w, pad, gap, r } = LAMP, h = 2 * pad + 6 * r + 2 * gap;
  ctx.save();
  ctx.fillStyle = "rgba(10,10,12,0.9)"; ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.stroke();
  ["red", "amber", "green"].forEach((c, i) => {
    const on = c === lit, cy = y + pad + r + i * (2 * r + gap);
    ctx.shadowColor = on ? LENS[c][0] : "transparent"; ctx.shadowBlur = on ? 16 : 0;
    ctx.fillStyle = on ? LENS[c][0] : LENS[c][1];
    ctx.beginPath(); ctx.arc(x + w / 2, cy, r, 0, Math.PI * 2); ctx.fill();
  });
  ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
  /* THE ARROW LENS (slice 12): beside the three, on an approach that has a protected-left arrow (`arrow` is undefined where it has none: box.js playerArrow). Lit
     green or amber exactly while the sim gives the arrow (box.js playerArrow); dim otherwise. A left-pointing arrow glyph on the lens. */
  if (arrow !== undefined) {
    const ax = x + w + 8, aw = 36, ay = y, ah = 2 * pad + 2 * r, on = !!arrow, col = on ? LENS[arrow][0] : LENS.green[1], cx = ax + aw / 2, cy = ay + pad + r;
    ctx.fillStyle = "rgba(10,10,12,0.9)"; ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(ax, ay, aw, ah, 9); ctx.fill(); ctx.stroke();
    ctx.shadowColor = on ? col : "transparent"; ctx.shadowBlur = on ? 16 : 0;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    ctx.strokeStyle = on ? "#06130c" : "rgba(255,255,255,0.35)"; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(cx + 5, cy + 5); ctx.lineTo(cx + 5, cy - 1); ctx.quadraticCurveTo(cx + 5, cy - 5, cx, cy - 5); ctx.lineTo(cx - 6, cy - 5);
    ctx.moveTo(cx - 2, cy - 9); ctx.lineTo(cx - 6, cy - 5); ctx.lineTo(cx - 2, cy - 1); ctx.stroke();
    ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = arrow ? LENS[arrow][0] : "#9AA3B2"; ctx.font = `700 11px ${FONT}`;
    ctx.fillText(arrow ? ARROW_LABEL : "", ax, ay + ah + 5);
  }
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(230,232,236,0.75)"; ctx.font = `700 11px ${FONT}`;
  ctx.fillText(LIGHT_LABEL, x, y + h + 5);
  ctx.fillStyle = lit ? LENS[lit][0] : "#9AA3B2"; ctx.font = `700 15px ${FONT}`;
  ctx.fillText(LIGHT_WORDS[lit] ?? "", x, y + h + 19);
  ctx.restore();
}

/* ONE ROUND ON A CANVAS. The world, the player and the camera are this function's own variables, never React state. `rs0` is the frozen
   round (round.js toDecision); `onEnd(verdict)` is called once, AFTER the loop has been stopped. Returns a stop. */
export function runRound({ canvas, gl = null, rs0, onEnd, learn = false, raf: schedule = requestAnimationFrame, cancel = cancelAnimationFrame, win = typeof window !== "undefined" ? window : null }) {
  const ctx = canvas.getContext("2d");
  const def = rs0.def;
  const sc = gameScene(def);
  /* THE 3D LOOK (slice 16): a WebGL canvas under this one, when the screen gave one and the device can. With none, or when the context cannot be made, drawFrame (the classic look) paints the whole frame and covers it. */
  const stage = gl ? createStage(gl) : null, over = overlayContext(ctx);
  const time = timeOf(def.seed), strength = BEAM_STRENGTH[time];   // the round's own draw of day or night (daynight.js)
  if (stage) { stage.setScene(sc); stage.setTime(time); }
  let rs = rs0;
  sc.world = rs.world; sc.me = rs.me;
  /* THE TAPE (slice 13): the world and the car on every tick from the freeze, kept as references to the world objects the sim already made (as round.js keeps the
     arrival's), for the "See why" replay and the way bar of the live "Learn" reasoning. A closure variable, never React state; capped at a round's own time cap. */
  const tape = [{ t: rs.world.t, world: rs.world, me: rs.me }], TAPE_MAX = Math.ceil((TIME_CAP + 10) / DT);
  /* BODY MOTION: on, as MapRoad's default (settings.js bodyMotion: true). Its saved setting is async to load and is not read here. */
  const body = newBody();
  let owed = 0, lastAt = 0, handle = 0, endAt = null, goneAt = null, stopped = false;
  /* THE THUMB: the touch holding the control ({ id, y, base }, base the drag its target was at when it landed), and where the bar is drawn from
     (the last press point, kept after the finger lifts so the kept speed stays on the screen). Closure variables, never React state. */
  let grab = null, bar = null;
  /* A TAP AFTER GO IS STOP (slice 8): the touch that might be one ({ id, t0, x, y, moved }), anywhere on the screen once the car is gone. Decided at lift (control.js isTap). */
  let tap = null;
  let chase = null;   // the chase camera, started at GO
  /* THE BOOST'S FEEL (boost.js, slice 9): the camera's trail, the shake, the speed lines and the smoke, all a function of this closure variable and the car's own
     acceleration. Never React state. */
  let boost = newBoost();
  /* THE CAMERA SHOWN: { x, y, z, k, rot }, eased toward the decision frame; `userCam` is the player's own (pan and pinch) and wins while set. */
  let shown = null, userCam = null, goCam = null, pinch = null;
  const ptrs = new Map();   // pointer id -> { x, y }: the fingers that are DRAGGING (never the one holding the button)
  /* THE INTRO CLOCK (stage.js): seconds since the round was shown. A closure variable, never React state. The decision is not
     accepted before INTRO_END; a tap during it skips to its end and counts as nothing. */
  let intro = 0;
  const trail = rs0.decision.screech?.trail ?? rs0.decision.trail ?? [];

  const fit = () => {
    const dpr = Math.min(DPR_CAP, (win && win.devicePixelRatio) || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  };
  /* GO, the camera's side: the decision camera hands over to the chase, from where it was. */
  const go = () => { goneAt = performance.now(); goCam = shown; userCam = null; ptrs.clear(); pinch = null; };
  const aim = (v) => { const was = rs.phase; rs = setTarget(rs, v); if (was !== "gone" && rs.phase === "gone") go(); };
  /* A MERGE ROUND (slice 14b): MERGE is GO, with the camera's hand-over; SIGNAL is the indicator. */
  const mergeNow = () => { const was = rs.phase; rs = release(rs); if (was !== "gone" && rs.phase === "gone") go(); };
  /* The keys and the intro's skip: a tap during the intro skips to its end and is not a decision; Space waits, the arrows set the speed (the limit, or 0). */
  const decide = (ev) => {
    if (stopped || rs.end) return;
    if (intro < INTRO_END) { if (ev.type === "down" || ev.type === "key-down") intro = INTRO_END; return; }
    if (ev.type === "key-down" && rs.phase === "frozen") rs = press(rs);
    else if (ev.type === "key-fast") aim(Infinity);
    else if (ev.type === "key-stop") aim(0);
    else if (def.accel && ev.type === "key-signal") rs = signalTap(rs);
    else if (def.accel && ev.type === "key-merge" && rs.phase !== "gone") mergeNow();
  };
  const canPan = () => (rs.phase === "frozen" || rs.phase === "waiting") && intro >= INTRO_END && !rs.end && !stopped;
  const local = (e) => { const b = canvas.getBoundingClientRect(); return { id: e.pointerId, x: e.clientX - b.left, y: e.clientY - b.top }; };
  /* A DRAG OUTSIDE THE CONTROL'S ZONE IS NEVER THE CONTROL: a finger that lands outside the zone while the decision is open pans (one) or pinch-zooms
     (two) and takes no part in the decision; one that lands INSIDE it is the thumb and never pans. */
  const onDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    const q = local(e), size = { w: canvas.clientWidth, h: canvas.clientHeight };
    if (intro < INTRO_END) { decide({ type: "down" }); return; }
    if (stopped || rs.end) return;
    /* A MERGE ROUND: the two buttons, then the speed pad is the control's zone. */
    if (def.accel && rs.phase !== "gone") {
      const mb = mergeButtons(size);
      if (inRect(mb.signal, q.x, q.y)) { rs = signalTap(rs); return; }
      if (inRect(mb.merge, q.x, q.y)) { mergeNow(); return; }
    }
    const zone = zoneRect(size, def.accel ? mergeButtons(size).speed : buttonRect(size));
    if (!grab && inRect(zone, q.x, q.y)) {
      grab = { id: q.id, y: q.y, base: offsetOf(rs.target, size) };
      bar = { x: q.x, y: q.y };
      if (rs.phase === "gone") tap = { id: q.id, t0: performance.now(), x: q.x, y: q.y, moved: 0 };   // a touch before GO is the press, never STOP
      if (def.accel && rs.phase === "waiting") tap = { id: q.id, t0: performance.now(), x: q.x, y: q.y, moved: 0 };   // a merge round's speed pad is STOP once the sim runs
      if (rs.phase === "frozen") rs = press(rs);
      return;
    }
    /* After GO a touch anywhere is a candidate for STOP: the thumb should not have to find the button to brake. */
    if (rs.phase === "gone" && !tap) { tap = { id: q.id, t0: performance.now(), x: q.x, y: q.y, moved: 0 }; return; }
    if (canPan() && !inRect(zone, q.x, q.y) && shown) {
      userCam = userCam ?? { ...shown };
      ptrs.set(q.id, { x: q.x, y: q.y });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { cam: userCam, a: { ...a }, b: { ...b } }; }
      return;
    }
  };
  const onMove = (e) => {
    const q = local(e), size = { w: canvas.clientWidth, h: canvas.clientHeight };
    if (tap && e.pointerId === tap.id) tap.moved = Math.max(tap.moved, Math.hypot(q.x - tap.x, q.y - tap.y));
    if (grab && e.pointerId === grab.id) { if (!stopped && !rs.end) aim(thumbTarget(grab, q.y, size)); return; }
    const was = ptrs.get(e.pointerId);
    if (!was || !userCam) return;
    ptrs.set(q.id, { x: q.x, y: q.y });
    if (ptrs.size === 1) userCam = panFree(userCam, size, was, q);
    else if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; userCam = pinchFree(pinch, size, a, b); }
  };
  const onUp = (e) => {
    if (ptrs.delete(e.pointerId)) { pinch = null; return; }
    /* LETTING GO KEEPS THE SPEED (Jay): the target stays where the thumb left it; only the grab ends. */
    if (grab && e.pointerId === grab.id) grab = null;
    /* ...UNLESS IT WAS A TAP: a touch after GO that lifts inside TAP_MS having moved less than DEAD is STOP, the car's full brake (round.js stopNow). */
    if (tap && e.pointerId === tap.id) {
      const was = tap;
      tap = null;
      if (!stopped && !rs.end && rs.phase === "gone" && isTap(performance.now() - was.t0, was.moved)) rs = stopNow(rs);
      else if (!stopped && !rs.end && def.accel && rs.phase === "waiting" && isTap(performance.now() - was.t0, was.moved)) rs = stopNow(rs);
    }
  };
  const onKey = (e) => {
    if (e.type !== "keydown" || e.repeat) return;
    if (e.key === " ") decide({ type: "key-down" });
    else if (e.key === "ArrowUp") decide({ type: "key-fast" });
    else if (e.key === "ArrowDown") decide({ type: "key-stop" });
    else if (e.key === "s") decide({ type: "key-signal" });
    else if (e.key === "m") decide({ type: "key-merge" });
    else return;
    e.preventDefault();
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  win?.addEventListener("keydown", onKey);
  const stop = () => {
    if (stopped) return;   // the end of a round stops the loop, then the screen's cleanup calls stop again: the stage is torn down once (code review, 13 December)
    stopped = true;
    cancel(handle);
    stage?.dispose();
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointercancel", onUp);
    win?.removeEventListener("keydown", onKey);
  };

  const tick = (now) => {
    if (stopped) return;
    const size = fit();
    const dt = lastAt ? Math.min(0.25, Math.max(0, (now - lastAt) / 1000)) : 0;
    lastAt = now;

    /* THE SIM STEPS AT 20 Hz FROM AN ACCUMULATOR, as #/map does (sim/pace.js) -- and not at all while frozen. */
    if (rs.phase === "frozen") { owed = 0; if (intro < INTRO_END) intro = Math.min(INTRO_END, intro + dt); }
    else {
      owed += dt * speedOf(rs.phase, clearOfBox(rs));   // FAST sim ticks per tick of real time once the car is GONE and clear of the box (stage.js; slice 7)
      const sp0 = performance.now();
      for (let steps = 0; pageMore(owed, steps, performance.now() - sp0); steps++) {
        owed -= DT;
        rs = roundTick(rs);
        if (tape.length < TAPE_MAX) tape.push({ t: rs.world.t, world: rs.world, me: rs.me });
        if (rs.end && endAt == null) endAt = now;
      }
      owed = pageLeft(owed);
    }
    sc.world = rs.world; sc.me = rs.me;

    /* THE END: keep drawing for a second, THEN stop the loop, THEN tell the screen. */
    if (endAt != null && now - endAt >= AFTER_END) { stop(); onEnd(verdictOf(rs), { tape, def, targetK: rs.targetK, decision: rs.decision }); return; }

    const me = rs.me;
    /* THE BOOST's state for this frame: hard acceleration after GO, and only then (boost.js isHard). */
    boost = boostStep(boost, rs.phase === "gone" && !rs.end && isHard(me), dt);
    /* THE ARRIVAL OF THE WORLD (slice 6; Jay: "it should actually be the most visually busy moment"): over the intro the drawn world is the sim's own
       last REPLAY seconds, recorded by round.js, played at REPLAY_RATE x (stage.js replayAt) and ending on the frozen world exactly. Every other
       road user moves and its body moves with it; the player's own car is the screech, below. A tap during the intro skips to its end. */
    const it = rs.phase === "frozen" && intro < INTRO_END ? introAt(trail, intro) : null;
    const rp = it && rs.decision.replay?.length ? replayAt(rs.decision.replay, intro) : null;
    const world = rp ? rp.world : rs.world, carry = rp ? rp.carry : owed;
    /* The player as THAT world has them (the rings and the order are read for the moment drawn); the frozen car once the intro is over. */
    const drawMe = rp ? (world.actors.find((a) => a.player && !a.shadow) ?? me) : me;
    body.dt = dt * (rp ? REPLAY_RATE : speedOf(rs.phase, clearOfBox(rs)));
    /* NO NAME TAGS (Jay, 29 November: "we don't need them for this, just visual clutter"): a rival is drawn as any car, its name dropped before drawFrame. */
    const actors = actorsOf(withGameBody(rp ? { ...sc, world } : sc), carry, body).map((a) => (a.name ? { ...a, name: undefined } : a));   // the game's exaggerated body motion (look.js)
    const p = driverPose(carriedPlayer(me, owed), world.course);
    /* THE INTRO (stage.js): the player's drawn pose and body are the screech's, for as long as it plays; every other car keeps its own. */
    if (it?.pose) {
      const mine = actors.find((a) => a.player);
      if (mine) { mine.x = it.pose.x; mine.y = it.pose.y; mine.z = it.pose.z; mine.heading = it.pose.heading; mine.body = it.body; mine.brakeLamp = true; }
    }
    /* THE DECISION FRAME holds from the first frame to GO (the intro included: no far shot, no dive), eased as the cars that decide it change;
       the player's own pan and pinch win while they last. After GO, the chase camera is blended in from where the camera was. */
    let cam, k;
    if (rs.phase !== "gone") {
      const fr = frameCamera(decisionFrame(rs), p, size), a = shown ? 1 - Math.exp(-FOLLOW * dt) : 1;
      shown = shown ? { x: shown.x + (fr.cam.x - shown.x) * a, y: shown.y + (fr.cam.y - shown.y) * a, z: 0, k: shown.k + (fr.k - shown.k) * a, rot: fr.rot } : { ...fr.cam, k: fr.k, rot: fr.rot };
      if (userCam) shown = { ...userCam, z: userCam.z ?? 0 };
      cam = { x: shown.x, y: shown.y, z: shown.z, rot: shown.rot }; k = shown.k;
    } else {
      const dec = goCam ?? shown, kDec = dec.k;
      chase = chase ? { ...chaseStep(chase, { ...p, v: me.v }, dt, { rotate: true }) } : newChase({ x: p.x, y: p.y, z: p.z ?? 0 }, p.heading);
      const kChase = zoomFor(size.w, size.h, chase.lead, 0.55, 30);
      const b = ease(Math.min(1, (performance.now() - (goneAt ?? now)) / BLEND));
      cam = { x: dec.x + (chase.x - dec.x) * b, y: dec.y + (chase.y - dec.y) * b, z: dec.z + (chase.z - dec.z) * b, rot: norm(dec.rot + norm(chase.rot - dec.rot) * b) };
      k = kDec + (kChase - kDec) * b;
      /* THE CAMERA TRAILS the car at the launch's peak (up to 3 m, back over ~0.6 s): the view is pulled back along the car's heading, so the car pulls away up the screen. */
      const lag = lagOf(boost);
      if (lag > 0) { const hh = (p.heading * Math.PI) / 180; cam = { ...cam, x: cam.x - Math.cos(hh) * lag, y: cam.y - Math.sin(hh) * lag }; }
    }
    /* THE SHAKE: while the launch's shake lasts (at most 2 px, ~0.4 s) the whole world frame is offset; the HUD below is drawn after the restore, steady. */
    const shk = boost.shake > 0 ? shakeOf(boost, now / 1000) : null;
    if (stage) ctx.clearRect(0, 0, size.w, size.h);   // 3D: the 2D canvas is transparent over the WebGL one, and only the overlays below are drawn on it
    ctx.save();
    if (shk) ctx.translate(shk.x, shk.y);
    const frameScene = { roads: sc.roads, terrain: sc.terrain, cam: { ...cam, id: null }, rot: cam.rot, k, tilt: false, actors, groundAt: sc.ground, junctions: sc.junctions, sidewalks: sc.sidewalks, stops: sc.stops, props: sc.props, t: world.t + carry, lights: world.lights };
    if (stage) {
      /* THE 3D LOOK: the same camera, actors, clock and lights the classic frame is given (the camera is derived from the projector, three/view.js), the shake carried as a pixel offset; then what drawFrame draws OVER the world, by drawFrame itself (three/overlay.js). */
      stage.frame({ size, k, cam, rot: cam.rot, offset: shk, actors, t: frameScene.t, lights: world.lights, beams: { world, poses: actors, strength, reach: 400 } });   // slice 35: the beams are a mesh on the road in the stage, drawn below with the same light as the other looks
      drawOverlays(over, size, frameScene);
    } else { drawFrame(ctx, size, frameScene, { look: "game" }); if (strength) nightLayer(ctx, size, time); }   // the game's own paint for people, signs and intersections (iso/gamelook.js)

    /* THE SKID MARKS: over the road, AFTER the cars (drawFrame is one painter's pass this slice may not edit, so they cannot go under
       the cars). Low alpha dark lines; they stop short of the player's own footprint (stage.js SKID_REAR), so nothing is drawn across
       its roof, and they stay for the rest of the round. During the intro they grow as the car covers the road. */
    const view = viewOf(k, { ...cam, id: null }, cam.rot, size);
    const marks = skidLines(trail, it ? it.u : 1);
    ctx.strokeStyle = "rgba(10,10,12,0.5)"; ctx.lineWidth = Math.max(1.5, 0.25 * k); ctx.lineCap = "round";
    for (const line of marks) {
      if (line.length < 2) continue;
      ctx.beginPath();
      line.forEach((q, i) => { const [qx, qy] = view.P(q.x, q.y, q.z); if (i) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy); });
      ctx.stroke();
    }
    /* TIRE SMOKE: for the first 0.4 s of a launch, puffs from the rear wheels (boost.js spawnPuffs), grey, growing and fading as they age. */
    if (boost.on) { const mine = actors.find((a) => a.player); if (mine) boost = spawnPuffs(boost, mine, CAR); }
    for (const pf of boost.puffs) {
      const [qx, qy] = view.P(pf.x, pf.y, pf.z), u = pf.age / PUFF_S;
      ctx.fillStyle = `rgba(225,225,228,${(0.5 * (1 - u)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(qx, qy - u * 0.9 * k, (0.5 + 1.1 * u) * k, 0, Math.PI * 2); ctx.fill();
    }
    /* SPEED LINES: streaks at the screen's edges, their count and length rising with the car's speed, only while the car is boosting (boost.js streaksOf). */
    if (boost.k > 0) {
      ctx.lineWidth = 2; ctx.lineCap = "round";
      for (const sl of streaksOf(boost, me.v, LIMIT, size, now / 1000)) {
        ctx.strokeStyle = `rgba(255,255,255,${sl.alpha.toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(sl.x, sl.y0); ctx.lineTo(sl.x, sl.y1); ctx.stroke();
      }
    }
    ctx.restore();
    /* THE HEADLIGHT BEAMS (slice 24, beam.js), BY NIGHT ONLY: every vehicle's, cut by the others' footprints, reaching as far as it travels in 2 s (never under 8 m). Nothing about who must wait is read: information, never the answer. */
    if (strength && !stage) drawBeams(ctx, { ...view, size }, world, actors, null, strength);   // the plain 2D look's; the 3D look has the mesh in the stage (slice 35)
    /* THE RELEVANT TRAFFIC, ringed (stage.js relevantIds: conflicts with the player's route, not past it, and at its line, in the box or
       arriving within a few seconds), recomputed from the drawn world every frame, as MapRoad rings a picked driver. */
    if (rs.phase !== "gone") {
      ctx.strokeStyle = AMBER; ctx.lineWidth = 2;
      for (const id of relevantIds(world, drawMe)) {
        const pose = actors.find((a) => a.id === id);
        if (!pose) continue;
        const [px, py] = view.P(pose.x, pose.y, pose.z ?? 0);
        /* A car off the screen has no ring: it has its ghost (below). */
        if (px < 0 || px > size.w || py < 0 || py > size.h) continue;
        ctx.beginPath(); ctx.arc(px, py, Math.max(RING_MIN_PX, 3.2 * k), 0, Math.PI * 2); ctx.stroke();
      }
      /* THE GHOSTS (slice 7, Jay: "a ghost car at the edge of the screen that becomes real once the car enters the players actual view"): an
         arriving or holding car whose own pose is off the screen is a translucent silhouette on ITS OWN PATH, at the first point 24 px inside the
         screen, more opaque as it closes, no number. Drawn as one filled silhouette of the car's box projected by the view (drawFrame is one pass
         over the whole scene and cannot be run again for a few cars). The moment the car's own pose is on the screen the ghost is gone. */
      for (const a of world.actors) {
        if (a.player || a.shadow) continue;
        const g = ghostOf(world, drawMe, a, view, size, carry);
        if (!g) continue;
        const pts = ghostBox(g).map((q) => view.P(q.x, q.y, q.z)).sort((m, n) => m[0] - n[0] || m[1] - n[1]);
        const cross = (o, a1, b1) => (a1[0] - o[0]) * (b1[1] - o[1]) - (a1[1] - o[1]) * (b1[0] - o[0]);
        const hull = [];
        for (const pass of [pts, pts.slice().reverse()]) {
          const start = hull.length;
          for (const q of pass) { while (hull.length >= start + 2 && cross(hull[hull.length - 2], hull[hull.length - 1], q) <= 0) hull.pop(); hull.push(q); }
          hull.pop();
        }
        ctx.save();
        ctx.globalAlpha = g.alpha; ctx.fillStyle = "#dfe9ff"; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.lineJoin = "round";
        ctx.beginPath(); hull.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      /* THE STOPPING ORDER (stage.js stopOrder, from each car's own stoppedAt) in a disc above each car at its line, the player's reading YOU;
         (slice 28: an arriving car's seconds to the conflict are no longer drawn). Recomputed every frame, so it updates while the player waits. */
      const badge = (id, text, you) => {
        const pose = actors.find((a) => a.id === id);
        if (!pose) return;
        const [qx, qy] = view.P(pose.x, pose.y, pose.z ?? 0), px = qx, py = qy - Math.max(22, 4.5 * k);
        if (qx < 0 || qx > size.w || qy < 0 || qy > size.h) return;   // a car off the screen has its ghost, and no number
        ctx.font = `700 ${you ? 14 : 15}px ${FONT}`;
        const w = Math.max(20, ctx.measureText(text).width + 12), h = 20;
        ctx.fillStyle = you ? AMBER : "#ffffff"; ctx.strokeStyle = "#14161a"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(px - w / 2, py - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#14161a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(text, px, py + 0.5);
      };
      for (const r of stopOrder(world, drawMe)) badge(r.id, r.you ? `YOU ${r.n}` : `${r.n}`, r.you);
      if (def.accel) badge(drawMe.id, "YOU", true);   // a car among thirty is not found by its place at a line: a merge round names the player
    }

    /* THE REASONING, LIVE (slice 13, the "Learn" switch on the title screen): the claims, the conflict rings, the way bar and the words, over the freeze, the hold
       and the go (reason.js drawReasoning, the one function the replay uses too). Not during the arrival's replay, whose worlds are earlier ones. */
    if (learn && !rp && intro >= INTRO_END) drawReasoning(ctx, { ...view, size }, { def, me: rs.me, decision: rs.decision, tape }, rs.world);

    /* THE HUD, all on the canvas. */
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    topShade(ctx, size);
    ctx.fillStyle = "#ffffff"; ctx.font = `800 24px ${FONT}`;
    ctx.fillText(TASK_WORDS[def.task] ?? def.task, size.w / 2, 14);
    ctx.fillStyle = "rgba(230,232,236,0.8)"; ctx.font = `13px ${FONT}`;
    ctx.fillText(def.say, size.w / 2, 42);
    if (def.light) drawLight(ctx, playerBall(rs, drawMe, world), playerArrow(rs, drawMe, world));   // the round is about a light: the player's own, from the call the sim's drivers obey (round.js)
    if (rs.phase === "frozen") {
      ctx.fillStyle = "rgba(8,9,11,0.72)"; ctx.fillRect(size.w - 84, 12, 72, 26);
      ctx.fillStyle = "#ffffff"; ctx.font = `600 14px ${FONT}`; ctx.textBaseline = "middle"; ctx.fillText("Frozen", size.w - 48, 26); ctx.textBaseline = "top";
    } else if (rs.phase === "waiting") {
      ctx.fillStyle = "#ffffff"; ctx.font = `700 34px ${FONT}`;
      ctx.fillText(`${(world.t - rs.decision.decideAt).toFixed(1)} s`, size.w / 2, 66);
    }
    if (def.accel && rs.phase !== "gone" && intro >= INTRO_END) {
      /* THE MERGE'S THREE CONTROLS (slice 14b): SIGNAL (green once on), MERGE, and the speed pad with its one line of words. */
      const mb = mergeButtons(size), on = rs.decision.blinker, small = size.w < 360 ? 15 : 18;
      const btn = (r, fill, text, sub) => {
        ctx.fillStyle = fill; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `750 ${small}px ${FONT}`;
        ctx.fillText(text, r.x + r.w / 2, r.y + r.h / 2 - (sub ? 9 : 0));
        if (sub) { ctx.font = `500 13px ${FONT}`; ctx.fillText(sub, r.x + r.w / 2, r.y + r.h / 2 + 12); }
      };
      btn(mb.signal, on ? "#8fd694" : "#ffffff", on ? "Signal on" : "Signal", on ? "" : "2 s before");
      btn(mb.merge, "#ffffff", "Merge", "move over");
      btn(mb.speed, "#a9afb9", "Speed", "drag up, tap to stop");
    } else if (rs.phase !== "gone" && intro >= INTRO_END) {
      const r = buttonRect(size), held = rs.phase === "waiting";
      ctx.fillStyle = held ? "#8fd694" : "#ffffff";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = INK; ctx.textBaseline = "middle"; ctx.font = `750 ${size.w < 360 ? 18 : 21}px ${FONT}`;
      ctx.fillText(held ? "Waiting. Drag up to go" : "Hold to wait, drag up to go", size.w / 2, r.y + r.h / 2);
    }
    /* THE SPEED BAR (slice 7): from the press point, a vertical bar showing the target (0 to the limit, the dead zone marked), and beside it the
       car's own speed on the same scale. Drawn from the last press point after the finger lifts, so the kept speed stays on the screen. */
    if (bar && intro >= INTRO_END && !rs.end) {
      const R = rangeOf(size), top = DEAD + R, x = Math.min(bar.x, size.w - 44), kmh = (v) => Math.round(v * 3.6);
      ctx.fillStyle = "rgba(20,22,26,0.55)"; ctx.fillRect(x - 6, bar.y - top, 12, top);
      ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x - 6, bar.y - DEAD - 1, 12, 2);
      ctx.fillStyle = grab ? AMBER : "rgba(242,184,75,0.7)"; ctx.fillRect(x - 6, bar.y - offsetOf(rs.target, size), 12, offsetOf(rs.target, size));
      ctx.fillStyle = "#ffffff"; ctx.fillRect(x + 8, bar.y - offsetOf(me.v, size), 4, offsetOf(me.v, size));
      ctx.fillStyle = "#ffffff"; ctx.font = `700 13px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillText(`${kmh(rs.target)} km/h`, x + 16, bar.y - offsetOf(rs.target, size) + 6);
      ctx.textAlign = "center";
    }
    /* After GO, one small line says what a tap does. It says nothing of any hazard: nothing here announces one (slice 8). */
    if (rs.phase === "gone" && !rs.end && intro >= INTRO_END) {
      ctx.fillStyle = "rgba(8,9,11,0.66)"; ctx.fillRect(0, size.h - 38, size.w, 38);
      ctx.fillStyle = "#ffffff"; ctx.font = `500 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText(def.accel ? "Watch the traffic behind you" : "Tap to stop, drag to set your speed", size.w / 2, size.h - 10);
    }
    /* The round is over: say so on the canvas for the second it is still drawn. */
    if (endAt != null) {
      ctx.fillStyle = "rgba(8,9,11,0.8)"; ctx.fillRect(0, size.h / 2 - 32, size.w, 64);
      ctx.fillStyle = "#ffffff"; ctx.font = `700 24px ${FONT}`; ctx.textBaseline = "middle";
      ctx.fillText(rs.end.why === "through" ? "Through" : END_WORDS[rs.end.why] ?? rs.end.why, size.w / 2, size.h / 2);
    }
    handle = schedule(tick);
  };
  handle = schedule(tick);
  return stop;
}

/* THE REPLAY, "See why" (slice 13; Jay, 1 December): the decision from the freeze to the end at 1x, from the tape runRound kept, drawn in the game's look with the
   reasoning over it (reason.js drawReasoning, the same function the live "Learn" switch uses). The camera is the decision frame, eased, the whole way. It plays
   once and hands back to the result card; a tap on CLOSE (top right) ends it at once. Closure variables only, never React state. */
export const REPLAY_TAIL = 1.5;   // s held on the last frame before it hands back [invented]
export const CLOSE_RECT = { w: 92, h: 44, margin: 10 };
export function runReplay({ canvas, gl = null, run, onDone, raf: schedule = requestAnimationFrame, cancel = cancelAnimationFrame }) {
  const ctx = canvas.getContext("2d"), { tape, def } = run;
  const sc = gameScene(def), body = newBody();
  const stage = gl ? createStage(gl) : null, over = overlayContext(ctx);
  const time = timeOf(def.seed), strength = BEAM_STRENGTH[time];
  if (stage) { stage.setScene(sc); stage.setTime(time); }
  const t0 = tape[0].t, t1 = tape[tape.length - 1].t;
  let start = 0, lastAt = 0, handle = 0, stopped = false, shown = null, i = 0;
  const closeRect = (size) => ({ x: size.w - CLOSE_RECT.w - CLOSE_RECT.margin, y: CLOSE_RECT.margin, w: CLOSE_RECT.w, h: CLOSE_RECT.h });
  const stop = () => { if (stopped) return; stopped = true; cancel(handle); stage?.dispose(); canvas.removeEventListener("pointerdown", onDown); };
  const finish = () => { if (stopped) return; stop(); onDone(); };
  function onDown(e) {
    const b = canvas.getBoundingClientRect(), q = { x: e.clientX - b.left, y: e.clientY - b.top };
    if (inRect(closeRect({ w: canvas.clientWidth, h: canvas.clientHeight }), q.x, q.y)) finish();
  }
  canvas.addEventListener("pointerdown", onDown);
  const tick = (now) => {
    if (stopped) return;
    const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1), size = { w: canvas.clientWidth, h: canvas.clientHeight };
    if (canvas.width !== Math.round(size.w * dpr) || canvas.height !== Math.round(size.h * dpr)) { canvas.width = Math.round(size.w * dpr); canvas.height = Math.round(size.h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!start) start = now;
    const dt = lastAt ? Math.min(0.25, Math.max(0, (now - lastAt) / 1000)) : 0;
    lastAt = now;
    const simT = Math.min(t1, t0 + (now - start) / 1000);
    if ((now - start) / 1000 > t1 - t0 + REPLAY_TAIL) { finish(); return; }
    while (i < tape.length - 1 && tape[i + 1].t <= simT + 1e-9) i++;
    const e = tape[i], world = e.world, me = e.me, carry = i === tape.length - 1 ? 0 : Math.min(DT, Math.max(0, simT - e.t));
    sc.world = world; sc.me = me;
    body.dt = dt;
    const actors = actorsOf(withGameBody({ ...sc, world }), carry, body).map((a) => (a.name ? { ...a, name: undefined } : a));
    const p = driverPose(carriedPlayer(me, carry), world.course);
    const fr = frameCamera(decisionFrame({ world, me, targetK: run.targetK }), p, size), a = shown ? 1 - Math.exp(-FOLLOW * dt) : 1;
    shown = shown ? { x: shown.x + (fr.cam.x - shown.x) * a, y: shown.y + (fr.cam.y - shown.y) * a, z: 0, k: shown.k + (fr.k - shown.k) * a, rot: fr.rot } : { ...fr.cam, k: fr.k, rot: fr.rot };
    const cam = { x: shown.x, y: shown.y, z: 0, rot: shown.rot }, k = shown.k;
    const frameScene = { roads: sc.roads, terrain: sc.terrain, cam: { ...cam, id: null }, rot: cam.rot, k, tilt: false, actors, groundAt: sc.ground, junctions: sc.junctions, sidewalks: sc.sidewalks, stops: sc.stops, props: sc.props, t: world.t + carry, lights: world.lights };
    if (stage) { ctx.clearRect(0, 0, size.w, size.h); stage.frame({ size, k, cam, rot: cam.rot, actors, t: frameScene.t, lights: world.lights, beams: { world, poses: actors, strength, reach: 400 } }); drawOverlays(over, size, frameScene); }
    else { drawFrame(ctx, size, frameScene, { look: "game" }); if (strength) nightLayer(ctx, size, time); }
    const view = viewOf(k, { ...cam, id: null }, cam.rot, size);
    if (strength && !stage) drawBeams(ctx, { ...view, size }, world, actors, null, strength);   // the plain 2D look's; the 3D look has the mesh in the stage (slice 35)
    drawReasoning(ctx, { ...view, size }, { def, me, decision: run.decision, tape }, world);
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    topShade(ctx, size);
    ctx.fillStyle = "#ffffff"; ctx.font = `800 24px ${FONT}`;
    ctx.fillText("See why", size.w / 2, 14);
    ctx.fillStyle = "rgba(230,232,236,0.8)"; ctx.font = `13px ${FONT}`;
    ctx.fillText(`${(simT - t0).toFixed(1)} s from the freeze`, size.w / 2, 42);
    if (def.light) drawLight(ctx, playerBall(null, me, world), playerArrow(null, me, world));
    const r = closeRect(size);
    drawLine(ctx, r, "Close");
    handle = schedule(tick);
  };
  handle = schedule(tick);
  return stop;
}

/* The dark the words at the top of a round stand on, by day too. */
const topShade = (ctx, size) => { const g = ctx.createLinearGradient(0, 0, 0, 96); g.addColorStop(0, "rgba(8,9,11,0.82)"); g.addColorStop(0.55, "rgba(8,9,11,0.6)"); g.addColorStop(1, "rgba(8,9,11,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, size.w, 96); };

/* NO DO NOT ENTER WHERE NOBODY CAN ENTER (slice 14a review): graph.js posts DO NOT ENTER where a one-way road arrives at a node, for a driver at that node who might turn
   into it the wrong way. Where EVERY road at the node is one-way -- a merge, a yield entry -- nobody at the node is ever heading against it, and under the game look (a face turned
   to the camera) the sign stood beside the player's own yield sign reading "don't go". Dropped from what the game DRAWS only; the sim's signs are untouched. */
function gameScene(def) {
  const sc = sceneFor(...sceneArgs(def));
  if (!def.map().roads.every((r) => r.oneWay)) return sc;
  return { ...sc, junctions: sc.junctions.map((j) => (j.signs.some((s) => s.kind === "do-not-enter") ? { ...j, signs: j.signs.filter((s) => s.kind !== "do-not-enter") } : j)) };
}

/* THE CAR CHOICE (slice 25, redrawn in slice 26 for fifteen cars), opened by Endless on the title: five tier rows of three cards, each 44 px or more and the three across a 360 px phone. A card is the car's name, its top speed and 0-100 (the honest ones,
   cars.js), three short bars for speed, braking and handling (each scaled across all fifteen: cars.js barsOf), and that car's own best. Pure props, so a check renders it. */
const BARS = [["speed", "SPD"], ["braking", "BRK"], ["handling", "HND"]];
/* THE CONDITIONS (conditions.js; Jay, 17 December: "the road follows the real date and time", and a way for players to pick conditions): one button that says what the road will be, opening three rows,
   time, season and weather, each "Real" or a value. (20 December: the weather's Real reads "Changing", since that weather changes during the run: conditions.js skyPlan; Jay: "how do I lock weather to dynamic? I'm only seeing real or I choose".) With everything real it says what the clock and the date give now; the weather is each run's own draw, so it is not named. */
const COND_ROWS = [["time", "Time", TIMES_OF_DAY], ["season", "Season", SEASONS], ["weather", "Weather", WEATHERS]];
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
export function ConditionsPicker({ lock = LOCK0, onLock, open = false, onOpen = () => {}, now = null }) {
  const L = cleanLock(lock), n = now ?? realNow();
  const said = isReal(L) ? `real time (${n.time}, ${n.season})` : COND_ROWS.map(([k]) => (L[k] === REAL ? (k === "weather" ? "changing weather" : `real ${k}`) : WEATHER_NAMES[L[k]] ?? L[k])).join(", ");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button style={isReal(L) ? S.btnGhost : S.btn} onClick={() => onOpen(!open)} aria-expanded={open}>Conditions: {said}</button>
      {open && COND_ROWS.map(([k, name, values]) => (
        <div key={k} style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          <span style={{ width: 62, fontSize: 12, fontWeight: 700, color: DIM, textAlign: "left" }}>{name.toUpperCase()}</span>
          {[REAL, ...values].map((v) => (
            <button key={v} style={{ ...(L[k] === v ? S.btn : S.btnGhost), minHeight: 44, minWidth: 0, padding: "4px 8px", fontSize: 12, flex: "1 1 auto" }} aria-pressed={L[k] === v} onClick={() => onLock({ ...L, [k]: v })}>{v === REAL ? (k === "weather" ? "Changing" : "Real") : cap(WEATHER_NAMES[v] ?? v)}</button>
          ))}
        </div>
      ))}
      {open && <div style={{ ...S.dim, fontSize: 12 }}>Real follows this phone's clock and date. Changing weather is drawn for each run by the season and changes as you drive; pick one to keep it all run. Snow and rain cut your grip and braking.</div>}
    </div>
  );
}

/* A LOCKED CAR (Jay, 22 December: "blacked out like a locked character when not available, with only a dark outline showing the shape of the car until the user unlocks them"): its own
   picture turned black with a faint rim of light, or, with no picture (no WebGL, or before the pictures are drawn), a car's side drawn the same way. */
const SILHOUETTE = { filter: "brightness(0) drop-shadow(0 0 1px rgba(230,232,236,0.75)) drop-shadow(0 0 4px rgba(230,232,236,0.25))" };
const CarShape = () => (
  <svg viewBox="0 0 240 132" style={{ width: "100%", aspectRatio: "240 / 132", margin: "2px 0" }} aria-hidden="true">
    <path d="M18 92 L24 70 L70 62 L98 40 L160 38 L196 62 L224 68 L226 92 Z" fill="#000" stroke="rgba(230,232,236,0.6)" strokeWidth="1.5" />
    <circle cx="62" cy="94" r="16" fill="#000" stroke="rgba(230,232,236,0.6)" strokeWidth="1.5" /><circle cx="186" cy="94" r="16" fill="#000" stroke="rgba(230,232,236,0.6)" strokeWidth="1.5" />
  </svg>
);
/* The end card. QUIT and SCORE are taken as the finger comes down on the run's canvas (HighwayRun.js), so this card can be up before the finger is off the glass, and the browser then gives the lifted finger's click to whatever button of the
   card lies under it: QUIT started a new run [seen 27 December 2026, the browser's racer drive, on the live game too]. A click counts here only if its press began on the card; one from the keyboard has no press (`detail` 0) and always counts. */
function FreshCard({ children }) {
  const pressed = useRef(false);
  return <div style={S.card} onPointerDownCapture={() => { pressed.current = true; }} onClickCapture={(e) => { if (!pressed.current && e.detail > 0) { e.preventDefault(); e.stopPropagation(); } }}>{children}</div>;
}
/* HOW THE NEXT DRIVE LOOKS AND WHERE IT GOES: the camera, the look, the stats, the conditions and the road. In the garage, folded, and on the car choice. */
export function DriveSettings({ lowCam = false, onLowCam = null, raster = false, onRaster = null, sixteen = false, onSixteen = null, dash = false, onDash = null, stats = false, onStats = null, cond = LOCK0, onCond = null, condOpen = false, onCondOpen = () => {}, road = null, onRoad = null }) {
  return (
    <>
      {onLowCam && <button style={lowCam ? S.btn : S.btnGhost} onClick={() => onLowCam(!lowCam)} aria-pressed={lowCam}>Low cam: {lowCam ? "on" : "off (top-down)"}</button>}
      {onLowCam && lowCam && onRaster && onDash && (() => { const lk = lookOf(raster, dash, sixteen); return <button style={lk !== "smooth" ? S.btn : S.btnGhost} onClick={() => { const n = nextLook(lk); onRaster(n.raster); onSixteen?.(n.sixteen); onDash(n.dash); }}>Look: {LOOK_LABEL[lk]}</button>; })()}
      {onLowCam && lowCam && onStats && <button style={stats ? S.btn : S.btnGhost} onClick={() => onStats(!stats)} aria-pressed={stats}>Show stats: {stats ? "on" : "off"}</button>}
      {onCond && <ConditionsPicker lock={cond} onLock={onCond} open={condOpen} onOpen={onCondOpen} />}
      {onRoad && <RoadPicker road={road} onRoad={onRoad} />}
    </>
  );
}
/* THE CAR CHOICE IS A GARAGE (Jay, 22 December: "I want the player to choose a region, and then see all the cars from that region"; cars bought with credits, garage.js). With no `region`
   it asks for one (America, Europe, Asia, each with how many of its cars are owned, and the truck below); with one it shows all that region's cars, cheapest first: an owned car as it is
   fitted, its numbers, bars and best, which opens it in the garage (Showcase); a locked one as a black silhouette with its price and a Buy button, on only when the purse can pay. */
export function CarChoice({ bests = {}, last = DEFAULT_CAR, onPick, onBack, backTo = "Title", region = null, onRegion = () => {}, owned = null, all = false, onBuyCar = null, onShop = null, open = null, lowCam = false, onLowCam = null, raster = false, onRaster = null, sixteen = false, onSixteen = null, dash = false, onDash = null, stats = false, onStats = null, truckModel = true, onTruckModel = null, carModels = true, onCarModels = null, road = null, onRoad = null, cond = LOCK0, onCond = null, condOpen = false, onCondOpen = () => {}, upgrades = {}, credits = null, thumbs = {} }) {
  const has = (id) => (isRig(id) ? (open ? open(id) : true) : owns(owned ?? FREE_IDS, id, all));
  const cardOf = (id) => {
    const ups = upsOf(upgrades, id), tuned = !isStock(ups) || !!ups.exhaust, c = tuned ? tunedCar(id, ups) : CARS[id], b = bests[id] ?? 0, bars = tuned ? tunedBars(c) : barsOf(c);
    if (!has(id) && !isRig(id)) {
      const can = credits != null && credits >= c.price;
      return (
        <div key={id} data-locked={id} style={{ ...S.btnGhost, minHeight: 96, minWidth: 0, padding: "6px 6px", flexDirection: "column", justifyContent: "flex-start", alignItems: "stretch", gap: 2, textAlign: "left", fontSize: 12, cursor: "default" }}>
          <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.15, opacity: 0.8 }}>Locked</span>
          {thumbs[id] ? <img src={thumbs[id]} alt="" style={{ width: "100%", aspectRatio: "240 / 132", objectFit: "contain", margin: "2px 0", ...SILHOUETTE }} /> : <CarShape />}
          <span style={{ fontSize: 12, fontWeight: 700 }}>{c.price.toLocaleString("en-US")} credits</span>
          {onBuyCar && <button style={{ ...(can ? S.btn : S.btnGhost), minHeight: 44, padding: "0 8px", fontSize: 13, ...(can ? {} : { opacity: 0.5 }) }} disabled={!can} onClick={() => onBuyCar(id)}>Buy</button>}
        </div>
      );
    }
    const shut = isRig(id) && !has(id);
    return (
      <button key={id} disabled={shut} style={{ ...(id === last && !shut ? S.btn : S.btnGhost), ...(shut ? { opacity: 0.4 } : {}), minHeight: 96, minWidth: 0, padding: "6px 6px", flexDirection: "column", justifyContent: "flex-start", alignItems: "stretch", gap: 2, textAlign: "left", fontSize: 12 }} onClick={() => { if (!shut) onPick(id); }} aria-pressed={id === last && !shut}>
        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 700, lineHeight: 1.15 }}><span style={{ width: 9, height: 9, borderRadius: 2, flex: "none", background: c.colour, border: "1px solid rgba(0,0,0,0.5)" }} />{c.name}{shut ? " · locked" : ""}</span>
        {c.regionName && <span style={{ fontSize: 10, fontWeight: 600, lineHeight: 1.1, opacity: 0.75 }}>{c.regionName}{c.kind ? ` ${c.kind}` : ""}</span>}
        {thumbs[id] && <img src={thumbs[id]} alt="" style={{ width: "100%", aspectRatio: "240 / 132", objectFit: "contain", margin: "2px 0" }} />}
        {upgradable(id) && levelsOf(ups) > 0 && <span style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.1 }}>Upgraded {levelsOf(ups)} of {UP_LEVELS * SLOTS.length}</span>}
        <span style={{ fontSize: 11, fontWeight: 400, lineHeight: 1.2 }}>{Math.round(c.top * 3.6)} km/h<br />0-100 in {c.t100.toFixed(1)} s</span>
        {BARS.map(([key, tag]) => (
          <span key={key} style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 9, fontWeight: 700, opacity: key === c.lead ? 1 : 0.7 }}>
            <span style={{ width: 20, flex: "none" }}>{tag}</span>
            <span style={{ flex: 1, height: 4, borderRadius: 2, background: "rgba(128,128,128,0.35)" }}><span style={{ display: "block", height: "100%", width: `${Math.round(bars[key] * 100)}%`, borderRadius: 2, background: "currentColor" }} /></span>
          </span>
        ))}
        {b > 0 && <span style={{ fontSize: 10, fontWeight: 400 }}>best {pointsText(b)}</span>}
      </button>
    );
  };
  const purse = credits != null && <div style={{ ...S.sub, fontSize: 14 }}>Credits: {credits.toLocaleString("en-US")}</div>;
  const shop = onShop && <button style={S.btnGhost} onClick={onShop}><Wrench size={18} /> Parts shop</button>;
  if (!region) return (
    <div style={{ ...S.card, maxWidth: 460, gap: 8 }}>
      <div style={{ ...S.big, fontSize: 28 }}>Choose a region</div>
      <div style={{ ...S.dim, fontSize: 13 }}>Each region has its own cars. Earn credits in every run and spend them on the car you want.</div>
      {purse}
      {REGIONS.map((r) => {
        const list = carsOf(r.id), n = list.filter(has).length;
        return <button key={r.id} data-region={r.id} style={{ ...S.btn, minHeight: 64, justifyContent: "space-between", fontSize: 20 }} onClick={() => onRegion(r.id)}><span>{r.name}</span><span style={{ fontSize: 13, fontWeight: 600, opacity: 0.85 }}>{n} of {list.length} owned</span></button>;
      })}
      {shop}
      <DriveSettings {...{ lowCam, onLowCam, raster, onRaster, sixteen, onSixteen, dash, onDash, stats, onStats, cond, onCond, condOpen, onCondOpen, road, onRoad }} />
      {/* SLICE 34: the truck's own row, "Truck: 53-ft rig", on the same bars' scales (cars.js barsOf, BAR_FLOOR) and with its own best (scoreKeyOf("rig")). It is not bought: a Hard Learn to drive set opens it. */}
      <div key="truck" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: DIM, textAlign: "left", letterSpacing: 0.5 }}>TRUCK</div>
        {open && !open(RIG_ID) && <div style={{ fontSize: 12, color: DIM, textAlign: "left" }}>LOCKED: {TRUCK_STARS} stars on a Hard Learn to drive set</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>{[RIG_ID].map(cardOf)}</div>
        {onCarModels && <button style={carModels ? S.btn : S.btnGhost} onClick={() => onCarModels(!carModels)} aria-pressed={carModels}>Car look: {carModels ? "Blender models" : "simple boxes"}</button>}
        {onTruckModel && <button style={truckModel ? S.btn : S.btnGhost} onClick={() => onTruckModel(!truckModel)} aria-pressed={truckModel}>Truck look: {truckModel ? "Blender model" : "simple boxes"}</button>}
      </div>
      <button style={S.btnGhost} onClick={onBack}>{backTo}</button>
    </div>
  );
  const list = carsOf(region);
  return (
    <div style={{ ...S.card, maxWidth: 460, gap: 8 }}>
      <div style={{ ...S.big, fontSize: 28 }}>{REGION[region]?.name}</div>
      <div style={{ ...S.dim, fontSize: 13 }}>{list.filter(has).length} of {list.length} owned. Pick a car to fit parts and drive it.</div>
      {purse}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>{list.map(cardOf)}</div>
      {shop}
      <button style={S.btnGhost} onClick={() => onRegion(null)}><ChevronLeft size={18} /> Regions</button>
    </div>
  );
}

/* THE SHOWCASE (Jay, 17 December: "I'd also like to see the vehicle the player chooses expand and show stats before the game itself starts. This could be where the user spends
   points/currency to upgrade their car at the current tier and can see the change in appearance clearly"). Opened by picking a car: the car turning in 3D (three/showroom.js, where
   the device has WebGL), its numbers as the run will drive it, and its three upgrade slots (upgrades.js), each with its levels, what the next one changes and its price in credits.
   Pure props apart from the turntable's own effect, so a check renders it. */
export { stopFrom100 };
/* What a set of tires does on this car, in the metres it takes to stop from 100 km/h on a clear road and in snow. */
const tireWords = (car, t) => { const m = (w) => Math.round(stopOnTires(car, t, w)); return `Stops from 100 in ${m("clear")} m on a clear road, ${m("snow")} m in snow`; };
/* What a slot's next level changes, in words. */
function nextWords(slot, now, next) {
  const a = statsOf(now), b = statsOf(next);
  if (slot === "engine") return b.top > a.top ? `${a.top} to ${b.top} km/h, 0-100 ${a.t100.toFixed(1)} to ${b.t100.toFixed(1)} s` : `0-100 ${a.t100.toFixed(1)} to ${b.t100.toFixed(1)} s`;
  if (slot === "brakes") return `stops from 100 in ${b.stop.toFixed(1)} m, not ${a.stop.toFixed(1)}`;
  return `grip ${a.grip.toFixed(2)} to ${b.grip.toFixed(2)} g`;
}
/* A SLOT'S BAR (upgrades.js gainOf): from the car's stock number at the left edge, three chunks, one a level (bought in amber, the next to buy fainter, the last fainter
   still), and a white line where its make's next car stands, the next tier's ground shaded beyond it, named under the line. */
function GainBar({ g, n, words }) {
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ height: 12, borderRadius: 4, background: "rgba(128,128,128,0.25)", position: "relative", overflow: "hidden" }} aria-label={`${n} of ${UP_LEVELS} levels`}>
        {g.next != null && <span style={{ position: "absolute", left: pct(g.next), right: 0, top: 0, bottom: 0, background: "rgba(255,255,255,0.14)" }} />}
        {g.steps.map((to, k) => {
          const from = k ? g.steps[k - 1] : 0;
          return <span key={k} data-chunk={k < n ? "bought" : "open"} style={{ position: "absolute", top: 0, bottom: 0, left: `calc(${pct(from)} + ${k ? 2 : 0}px)`, width: `calc(${pct(to - from)} - ${k ? 2 : 0}px)`, background: k < n ? AMBER : k === n ? "rgba(242,184,75,0.4)" : "rgba(242,184,75,0.16)" }} />;
        })}
        {g.next != null && <span data-next="" style={{ position: "absolute", left: `calc(${pct(g.next)} - 1px)`, width: 2, top: 0, bottom: 0, background: TEXT }} />}
      </span>
      <span style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: DIM, lineHeight: 1.1 }}>
        <span>stock</span>
        <span style={g.next != null ? { marginRight: `calc(${pct(1 - g.next)} + 3px)` } : {}}>{words}</span>
      </span>
    </div>
  );
}
const PIP = { width: 12, height: 12, borderRadius: 3, border: `1px solid ${AMBER}` };
/* A part's row in the garage (parts.js): an owned part that fits this car's slot, what it does on this car, and what pressing does: take it off, fit a spare copy, or move one here from another car. */
function partRow(id, slot, p, parts, car, u) {
  const here = fittedIn(parts, id, slot)?.part === p.id, copies = ownedOf(parts, p.id), spare = copies.find((o) => !whereIs(parts, o.uid));
  const away = !spare && copies.length ? whereIs(parts, copies[0].uid) : null;
  const words = p.grade === u[slot] ? "the level fitted now" : nextWords(slot, car, tunedCar(id, { ...u, [slot]: p.grade }));
  const act = here ? { label: "Take off", kind: "off" } : spare ? { label: "Fit", kind: "fit", uid: spare.uid } : { label: "Move here", kind: "fit", uid: copies[0].uid };
  return { key: p.id, here, act, words, note: [GRADE_NAMES[p.grade], away ? `on the ${CARS[away.car].name} now` : null, copies.length > 1 ? `${copies.length} owned` : null].filter(Boolean).join(" · ") };
}
/* THE GARAGE (Jay, 22 December: "The car select screen should feel more like a garage, where the player can make adjustments and fit parts"): the car turning, its numbers as fitted, and its
   three slots, each with the part in it and the parts the player owns that fit it; parts are bought in the parts shop (PartsShop), not here. */
/* THE GARAGE (Jay, 27 December: "Perhaps we have users buy and equip an owned car, rather than choose from the list each time. Car now sits in the garage (upgradable) and the user continually works on it"): the equipped car stays
   here from one visit to the next, and Endless opens on it. `mine` the cars the player owns, to put another one in (onEquip); onCars the regions, where cars are bought; `settings` the next drive's. */
export function Showcase({ id, parts = emptyParts(), credits = 0, exhaust = null, onExhaust = null, onFit, onTakeOff, onShop = null, onDrive, onBack, backTo = "Cars", mine: cars = null, onEquip = null, onCars = null, thumbs = {}, settings = null, settingsOpen = false, onSettings = () => {}, gl = false, carLook = true }) {
  const base = CARS[id], u = { ...upsOf(upgradesOf(parts), id), ...(exhaust ? { exhaust } : {}) }, car = tunedCar(id, u), st = statsOf(car);
  const canvasRef = useRef(null), roomRef = useRef(null);
  const showRef = useRef(null); showRef.current = () => roomRef.current?.show(id, u, base.colour);   // the car as it is now, for a picture that comes up late
  /* the garage's picture: started once, given the car again whenever it or its parts change */
  useEffect(() => {
    if (!gl || !canvasRef.current) return undefined;
    let off = false;
    import("./three/showroom.js").then((m) => { if (off || !canvasRef.current) return; roomRef.current = m.newShowroom(canvasRef.current, carLook); showRef.current(); }).catch(() => {});
    return () => { off = true; roomRef.current?.stop(); roomRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, carLook]);   // one picture for every car put in here: a second renderer on the same canvas would take over a used context
  const key = `${id}${u.engine}${u.brakes}${u.handling}${exhaust?.muffler ?? ""}`;
  useEffect(() => { roomRef.current?.show(id, u, base.colour); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);
  return (
    <div style={{ ...S.card, maxWidth: 460, gap: 10 }}>
      <div style={S.dim}>{cars ? "Your garage" : "Garage"} · {base.regionName}{base.kind ? ` ${base.kind}` : ""}</div>
      <div style={{ ...S.big, fontSize: 30, marginTop: -6 }}>{base.name}</div>
      {gl && <canvas ref={canvasRef} style={{ width: "100%", height: "clamp(210px, 38dvh, 330px)", display: "block", touchAction: "pan-y", borderRadius: 12, background: "#23262a" }} aria-label={`${base.name} in the garage`} />}
      {cars && <button style={S.btn} onClick={onDrive}><Play size={18} /> Drive</button>}
      {cars && (
        <div data-cars="" style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}><span style={{ fontSize: 12, fontWeight: 700, color: DIM, letterSpacing: 0.5 }}>YOUR CARS</span>{onCars && <button style={{ ...S.btnGhost, minHeight: 44, padding: "0 12px", fontSize: 13 }} onClick={onCars}>Buy a car · {credits.toLocaleString("en-US")} credits</button>}</div>
          <div key={id} style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4, touchAction: "pan-x pan-y" }}>
            {[id, ...cars.filter((c) => c !== id)].map((c) => (
              <button key={c} data-equip={c} aria-pressed={c === id} onClick={() => { if (c !== id) onEquip?.(c); }} style={{ ...S.btnGhost, flex: "none", width: 104, minHeight: 78, padding: "4px 6px", flexDirection: "column", gap: 2, fontSize: 12, borderColor: c === id ? AMBER : "rgba(255,255,255,0.2)", color: c === id ? AMBER : TEXT }}>
                {thumbs[c] ? <img src={thumbs[c]} alt="" style={{ width: "100%", aspectRatio: "240 / 132", objectFit: "contain" }} /> : <span style={{ width: 24, height: 12, borderRadius: 3, background: CARS[c].colour }} />}
                <span style={{ fontWeight: 700, lineHeight: 1.1 }}>{CARS[c].name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
        {[["Top speed", `${st.top} km/h`], ["0-100", `${st.t100.toFixed(1)} s`], ["Stop from 100", `${st.stop.toFixed(1)} m`], ["Grip", `${st.grip.toFixed(2)} g`]].map(([k, v]) => (
          <div key={k} style={{ display: "flex", flexDirection: "column", gap: 2, padding: "6px 4px", borderRadius: 8, background: "rgba(255,255,255,0.06)" }}>
            <span style={{ fontSize: 10, color: DIM }}>{k}</span><span style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>{v}</span>
          </div>
        ))}
      </div>
      {driveLabel(base) && (
        <div data-drive={base.drive} style={{ display: "flex", flexDirection: "column", gap: 2, padding: "8px 10px", borderRadius: 8, background: "rgba(255,255,255,0.06)", textAlign: "left" }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>{driveLabel(base)}</span>
          <span style={{ fontSize: 12, color: DIM }}>{driveFeel(base)}</span>
        </div>
      )}
      {gl && onExhaust && hasExhaust(id) && (
        <div data-exhaust="" style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", padding: "10px", borderRadius: 10, border: `1px solid ${AMBER}` }}>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, lineHeight: 1.25 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>Exhaust</span>
            <span style={{ fontSize: 12, color: DIM }}>{isStockSystem(exhaust) ? "Stock. Put the car up and change it yourself." : PIPE_SECTIONS.map((k) => pipeOn(id, cleanSystem(exhaust)[k]).name).join(", ")}</span>
          </span>
          <button style={{ ...S.btn, minHeight: 44, padding: "0 12px", fontSize: 14 }} onClick={onExhaust}><Wrench size={16} /> Work on it</button>
        </div>
      )}
      {upgradable(id) && SLOTS.map((slot) => {
        const n = u[slot], g = gainOf(id, slot), now = fittedIn(parts, id, slot), mine = partsFor(id, slot).filter((p) => ownedOf(parts, p.id).length > 0), fitting = partsFor(id, slot).length;
        return (
          <div key={slot} data-slot={slot} style={{ display: "flex", flexDirection: "column", gap: 4, textAlign: "left", padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: TEXT, flex: 1 }}>{SLOT_NAMES[slot]}{base.lead === BAR_OF[slot] ? " (its strength)" : ""}</span>
              <span style={{ display: "flex", gap: 3 }} aria-label={`level ${n} of ${UP_LEVELS}`}>{Array.from({ length: UP_LEVELS }, (_, i) => <span key={i} style={{ ...PIP, background: i < n ? AMBER : "transparent" }} />)}</span>
            </div>
            <GainBar g={g} n={n} words="fully fitted" />
            <span style={{ fontSize: 12, color: TEXT }}>{now ? `Fitted: ${PART[now.part].name}` : "Stock"}</span>
            {mine.length === 0 && <span style={{ fontSize: 12, color: DIM }}>You have no {SLOT_NAMES[slot].toLowerCase()} parts for this car yet. {fitting} in the parts shop fit it.</span>}
            {mine.map((p) => partRow(id, slot, p, parts, car, u)).map((r) => (
              <div key={r.key} data-part={r.key} style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 4, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                <span style={{ display: "flex", flexDirection: "column", flex: 1, gap: 1, lineHeight: 1.25 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: r.here ? AMBER : TEXT }}>{PART[r.key].name}</span>
                  <span style={{ fontSize: 11, color: DIM }}>{r.note}</span>
                  <span style={{ fontSize: 11, color: DIM }}>{r.words}</span>
                </span>
                <button style={{ ...(r.act.kind === "off" ? S.btnGhost : S.btn), minHeight: 44, padding: "0 10px", fontSize: 13 }} onClick={() => { if (r.act.kind === "fit") onFit?.(r.act.uid); else onTakeOff?.(slot); }}>{r.act.label}</button>
              </div>
            ))}
          </div>
        );
      })}
      {upgradable(id) && <TireRack id={id} parts={parts} car={car} onFit={onFit} onTakeOff={onTakeOff} />}
      {upgradable(id) && <div style={{ ...S.dim, fontSize: 12 }}>A part you own fits any car it suits, one car at a time, and moving it is free. Each bar starts at this car as it came and ends fully fitted.</div>}
      {upgradable(id) && onShop && <button style={S.btnGhost} onClick={onShop}><Wrench size={18} /> Parts shop · {credits.toLocaleString("en-US")} credits</button>}
      {settings && <button style={S.btnGhost} aria-expanded={settingsOpen} onClick={() => onSettings(!settingsOpen)}>Drive settings {settingsOpen ? "\u25B4" : "\u25BE"}</button>}
      {settings && settingsOpen && settings}
      <div style={S.row}>
        <button style={S.btnGhost} onClick={onBack}><ChevronLeft size={18} /> {backTo}</button>
        {!cars && <button style={S.btn} onClick={onDrive}><Play size={18} /> Drive</button>}
      </div>
    </div>
  );
}

/* THE TIRES (tires.js; Jay, 23 December: "tire options that would let a player specialize towards a certain road type"): the three sets, each with what it is for and where this car stops on it; the all-seasons are the car's own, the
   others are bought in the parts shop. */
function TireRack({ id, parts, car, onFit, onTakeOff }) {
  const on = cleanTires(car.tires);
  return (
    <div data-slot={TIRE_SLOT} style={{ display: "flex", flexDirection: "column", gap: 4, textAlign: "left", padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)" }}>
      <span style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>Tires</span>
      <span style={{ fontSize: 12, color: DIM }}>The exits show how your tires suit each road.</span>
      {TIRE_IDS.map((t) => {
        const p = PARTS.find((q) => q.tires === t), copies = p ? ownedOf(parts, p.id) : [], spare = copies.find((o) => !whereIs(parts, o.uid)), away = !spare && copies.length && on !== t ? whereIs(parts, copies[0].uid) : null, have = t === STOCK_TIRES || copies.length > 0;
        const act = on === t || !have ? null : t === STOCK_TIRES ? () => onTakeOff?.(TIRE_SLOT) : () => onFit?.((spare ?? copies[0]).uid);
        return (
          <div key={t} data-tires={t} style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 4, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <span style={{ display: "flex", flexDirection: "column", flex: 1, gap: 1, lineHeight: 1.25 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: on === t ? AMBER : TEXT }}>{TIRES[t].name}</span>
              <span style={{ fontSize: 11, color: DIM }}>{TIRES[t].say}{away ? ` On the ${CARS[away.car].name} now.` : ""}</span>
              <span style={{ fontSize: 11, color: DIM }}>{tireWords(car, t)}</span>
            </span>
            {act ? <button style={{ ...S.btn, minHeight: 44, padding: "0 10px", fontSize: 13 }} onClick={act}>{away ? "Move here" : "Fit"}</button> : <span style={{ fontSize: 12, color: on === t ? AMBER : DIM }}>{on === t ? "Fitted" : "In the shop"}</span>}
          </div>
        );
      })}
    </div>
  );
}

/* THE PARTS SHOP (Jay, 22 December: "a specific part bought from a parts screen (that will show compatible vehicles) separate from the car selection screen"). Every part, by slot: its grade,
   price, how many the player owns, and the cars it fits, the owned ones first and marked. A part bought here goes on the shelf and is fitted in the garage. */
export function PartsShop({ parts = emptyParts(), credits = 0, owned = null, all = false, pipes = {}, exhaustCar = DEFAULT_CAR, exhaustFirst = false, onBuy, onBuyPipe, onBack }) {
  const has = (id) => owns(owned ?? FREE_IDS, id, all);
  /* THE EXHAUST PARTS (exhaust.js; Jay, 26 December: "Buy one by one"): made for the car in the garage (`exhaustCar`), bought once each and fitted by hand on the lift. First in the list when the shop was opened from there. */
  const exhaust = (
    <div key="exhaust" style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: DIM, letterSpacing: 0.5 }}>EXHAUST FOR YOUR {CARS[exhaustCar].name.toUpperCase()}</div>
      <div style={{ fontSize: 11, color: DIM, lineHeight: 1.35 }}>Each car's exhaust is its own, and you fit it yourself with the car on the lift. Put another car in your garage to see its parts.</div>
      {PIPES_SOLD.map((q) => pipeOn(exhaustCar, q.id)).map((p) => {
        const mine = hasPipe(pipesFor(pipes, exhaustCar), p.id), can = credits >= p.price;
        return (
          <div key={p.id} data-shop={p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)" }}>
            <span style={{ display: "flex", flexDirection: "column", flex: 1, lineHeight: 1.25 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>{p.name}</span>
              <span style={{ fontSize: 11, color: DIM }}>{PIPE_SECTION_NAMES[p.section]} · {soundWords(p)}</span>
              <span style={{ fontSize: 11, color: DIM }}>{p.say}</span>
            </span>
            {mine ? <span style={{ fontSize: 13, fontWeight: 700, color: AMBER, padding: "0 10px" }}>Owned</span>
              : <button style={{ ...(can ? S.btn : S.btnGhost), minHeight: 44, padding: "0 10px", fontSize: 13, ...(can ? {} : { opacity: 0.5 }) }} disabled={!can} onClick={() => onBuyPipe?.(p.id, exhaustCar)}>Buy · {p.price.toLocaleString("en-US")}</button>}
          </div>
        );
      })}
    </div>
  );
  return (
    <div style={{ ...S.card, maxWidth: 460, gap: 10 }}>
      <div style={{ ...S.big, fontSize: 28 }}>Parts shop</div>
      <div style={{ ...S.sub, fontSize: 14 }}>Credits: {credits.toLocaleString("en-US")}</div>
      <div style={{ ...S.dim, fontSize: 12 }}>Buy a part once and fit it in the garage to any car it suits. Street parts fit every car; sport and race parts fit a family of cars. Summer and winter tires suit different roads.</div>
      {exhaustFirst && exhaust}
      {PART_SLOTS.map((slot) => (
        <div key={slot} style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: DIM, letterSpacing: 0.5 }}>{slot === TIRE_SLOT ? "TIRES" : SLOT_NAMES[slot].toUpperCase()}</div>
          {PARTS.filter((p) => p.slot === slot).map((p) => {
            const can = credits >= p.price, mine = ownedOf(parts, p.id).length, cars = [...p.fits].sort((a, b) => has(b) - has(a));
            return (
              <div key={p.id} data-shop={p.id} style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ display: "flex", flexDirection: "column", flex: 1, lineHeight: 1.25 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>{p.name}</span>
                    <span style={{ fontSize: 11, color: DIM }}>{p.tires ? TIRES[p.tires].say : GRADE_NAMES[p.grade]}{p.family ? ` · for ${FAMILY_WORDS[p.family]}` : " · fits every car"}{mine ? ` · ${mine} owned` : ""}</span>
                  </span>
                  <button style={{ ...(can ? S.btn : S.btnGhost), minHeight: 44, padding: "0 10px", fontSize: 13, ...(can ? {} : { opacity: 0.5 }) }} disabled={!can} onClick={() => onBuy?.(p.id)}>Buy · {p.price.toLocaleString("en-US")}</button>
                </div>
                <span style={{ fontSize: 11, color: DIM, lineHeight: 1.35 }}>Fits {p.fits.length === CAR_IDS.length ? "every car" : cars.map((id) => (has(id) ? `${CARS[id].name} (yours)` : CARS[id].name)).join(", ")}</span>
              </div>
            );
          })}
        </div>
      ))}
      {!exhaustFirst && exhaust}
      <button style={S.btnGhost} onClick={onBack}><ChevronLeft size={18} /> Back</button>
    </div>
  );
}

/* THE COMPARISON OF THE DRIVETRAINS (drivetrain.js COMPARE, ?compare=drives): one car of each kind on one road, stock, so the only thing that changes between two runs is the car. For testing only. */
const COMPARE_ROADS = [["Dry", roadOf({ seed: 20261222, time: "day", season: "summer", weather: "clear" })], ["Snow", roadOf({ seed: 20261222, time: "day", season: "winter", weather: "snow" })]];
export function DriveCompare({ onDrive }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={S.sub}>Compare the drivetrains. Same road every time.</div>
      {COMPARE.map(({ id, words }) => (
        <div key={id} data-compare={id} style={{ display: "flex", alignItems: "center", gap: 6, textAlign: "left" }}>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", lineHeight: 1.25 }}><span style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>{CARS[id].name}</span><span style={{ fontSize: 11, color: DIM }}>{words}</span></span>
          {COMPARE_ROADS.map(([name, r]) => <button key={name} style={{ ...S.btn, minHeight: 44, padding: "0 12px", fontSize: 14 }} onClick={() => onDrive(id, r)}>{name}</button>)}
        </div>
      ))}
    </div>
  );
}

/* THE COMPARISON OF THE TIRES (tires.js, ?compare=tires): the same car and roads on each set, dry to begin with, their first exits the two snows, one with a plow, or the two rains. For testing only. */
export const TIRE_ROADS = [["Snow", roadOf({ seed: 107, time: "day", season: "winter", weather: "clear" })], ["Rain", roadOf({ seed: 89, time: "day", season: "summer", weather: "clear" })]];   // tools/verify-tires.mjs holds them to it
export function TireCompare({ car, onDrive }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={S.sub}>Compare the tires on your {CARS[car].name}. Both roads start dry. The first exits are snow with a plow (left) and deep snow (right) on one, rain and heavy rain on the other.</div>
      {TIRE_IDS.map((t) => (
        <div key={t} data-compare={t} style={{ display: "flex", alignItems: "center", gap: 6, textAlign: "left" }}>
          <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: TEXT }}>{TIRES[t].name}</span>
          {TIRE_ROADS.map(([name, r]) => <button key={name} style={{ ...S.btn, minHeight: 44, padding: "0 12px", fontSize: 14 }} onClick={() => onDrive(t, r)}>{name}</button>)}
        </div>
      ))}
    </div>
  );
}

export default function Game() {
  const compareTires = typeof location !== "undefined" && comparingTires(location.search);
  const compare = typeof location !== "undefined" && comparing(location.search);
  const canvasRef = useRef(null);
  const frozen = useRef(null);                      // the frozen round the loop starts from
  const [phase, setPhase] = useState("title");      // title | learnmenu | carchoice | showcase | shop | building | round | result | replay | summary | endresult
  /* THE "LEARN" SWITCH (slice 13), labelled "Reasoning" since 14 December: draws the game's reasoning live. Stored through src/storage.js, read once on mount, changed on the Learn to drive menu only. */
  const [learn, setLearn] = useState(false);
  /* THE LOOK (slice 16): 3D or Classic, chosen on the title screen and remembered through src/storage.js, 3D by default. `glOk` is whether the device can make a WebGL context (null until asked, once, on mount); where it cannot, the game is Classic and the title says so. */
  const [look, setLook] = useState("3d");
  const [glOk, setGlOk] = useState(null);
  useEffect(() => { setGlOk(hasWebGL()); }, []);
  useEffect(() => { let off = false; readJSON(LOOK_KEY, "3d").then((v) => { if (!off && (v === "3d" || v === "classic")) setLook(v); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickLook = (v) => { setLook(v); writeJSON(LOOK_KEY, v).catch(() => {}); };
  /* SLICE 30, THE LOW CAM TEST: the switch on the car choice, kept through src/storage.js, off by default; with it on Endless runs in the 3D look whatever the look setting says (where the device can). */
  const [lowCam, setLowCam] = useState(true);
  useEffect(() => { let off = false; readJSON(LOWCAM_KEY, true).then((v) => { if (!off && v === false) setLowCam(false); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickLowCam = (v) => { setLowCam(v); writeJSON(LOWCAM_KEY, v).catch(() => {}); };
  const [raster, setRaster] = useState(true);
  /* THE LOOK BUTTONS' TOGGLE is pressed inside the drive's own loop (HighwayRun.js), so it lives in a ref, not React state (a state change would restart the run); it is read once here and written when pressed. */
  const looksRef = useRef(false);
  useEffect(() => { let off = false; readJSON(LOOKS_KEY, false).then((v) => { if (!off && v === true) looksRef.current = true; }).catch(() => {}); return () => { off = true; }; }, []);
  const pickLooks = (v) => { looksRef.current = v; writeJSON(LOOKS_KEY, v).catch(() => {}); };
  /* THE GHOST OF YOUR BEST RUN (runghost.js): each car's, read once on mount through src/storage.js and replaced when a run beats the car's best; shown unless the player switched it off (a stored false). */
  const ghostsRef = useRef({}), ghostOnRef = useRef(true);
  useEffect(() => {
    let off = false;
    readJSON(GHOST_ON_KEY, true).then((v) => { if (!off && v === false) ghostOnRef.current = false; }).catch(() => {});
    CAR_IDS.forEach((id) => readJSON(ghostKeyOf(id), null).then((v) => { const g = unpackGhost(v, id); if (!off && g) ghostsRef.current[id] = g; }).catch(() => {}));
    return () => { off = true; };
  }, []);
  /* THE STATS (stats.js; Jay, 24 December): off until turned on, here or on the pause screen, and remembered. */
  const [stats, setStats] = useState(false), [statsNote, setStatsNote] = useState(null), statsRef = useRef(false);
  useEffect(() => { let off = false; readJSON(STATS_KEY, false).then((v) => { if (!off && v === true) { statsRef.current = true; setStats(true); } }).catch(() => {}); return () => { off = true; }; }, []);
  const pickStats = (v) => { statsRef.current = v; setStats(v); writeJSON(STATS_KEY, v).catch(() => {}); };
  const pickGhostOn = (v) => { ghostOnRef.current = v; writeJSON(GHOST_ON_KEY, v).catch(() => {}); };
  /* SEED RACES (seedrace.js; Jay, 20 December): `road` is the road pinned for the next runs (from a link, a typed code, the daily road or SAME ROAD), null for a new road every run. Each car keeps
     its best ghost on each road it has raced (roadGhostsRef, by roadGhostKeyOf), read on mount; `lastRoad` is the road the run just built was on, for SAME ROAD and SHARE ROAD. */
  const [road, setRoad] = useState(() => (typeof location !== "undefined" ? roadFromSearch(location.search) : null));
  const [roadNote, setRoadNote] = useState(null);
  const roadGhostsRef = useRef({}), lastRoadRef = useRef(null);
  useEffect(() => {
    let off = false;
    readJSON(ROAD_GHOSTS_KEY, []).then((keys) => (Array.isArray(keys) ? keys : []).forEach((k) => readJSON(k, null).then((v) => { const g = v?.car ? unpackGhost(v, v.car) : null; if (!off && g) roadGhostsRef.current[k] = g; }).catch(() => {}))).catch(() => {});
    return () => { off = true; };
  }, []);
  const roadGhostOf = (id, r) => (r ? roadGhostsRef.current[roadGhostKeyOf(id, r.code)] ?? null : null);
  /* SHARE THIS ROAD copies the road's code and nothing else (Jay, 20 December: "they should only copy the seed, leave out the high score and link to the game for now"): a friend types it on the car screen. */
  const shareRoad = (r) => {
    if (!r) return;
    copyText(r.code).then((how) => setRoadNote(how === "selected" ? `Copy this road code: ${r.code}` : `Road code ${r.code} copied.`)).catch(() => setRoadNote(`Road code: ${r.code}`));
  };
  useEffect(() => { let off = false; readJSON(RASTER_KEY, true).then((v) => { if (!off && v === false) setRaster(false); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickRaster = (v) => { setRaster(v); writeJSON(RASTER_KEY, v).catch(() => {}); };
  const [sixteen, setSixteen] = useState(false);
  useEffect(() => { let off = false; readJSON(SIXTEEN_KEY, false).then((v) => { if (!off && v === true) setSixteen(true); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickSixteen = (v) => { setSixteen(v); writeJSON(SIXTEEN_KEY, v).catch(() => {}); };
  /* THE DASHCAM (dashcam.js): the Look button's last choice after Night Raster, 16-bit and smooth 3D, remembered; off by default. */
  const [dash, setDash] = useState(false);
  useEffect(() => { let off = false; readJSON(DASHCAM_KEY, false).then((v) => { if (!off && v === true) setDash(true); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickDash = (v) => { setDash(v); writeJSON(DASHCAM_KEY, v).catch(() => {}); };
  /* THE LOOK CHANGED FROM THE PAUSE MENU (pause.js): the same run in another loop, on canvases of its own (`lookN`), since a drawing context is given up with its loop. */
  const [lookN, setLookN] = useState(0), carryRef = useRef(null);
  /* THE TRUCK'S LOOK (14 December): the Blender model or the boxes, remembered; the model's loader is imported only here, in the browser, and only once the 3D look is possible. */
  const [truckModel, setTruckModel] = useState(true);
  useEffect(() => { let off = false; readJSON(TRUCK_MODEL_KEY, true).then((v) => { if (!off && v === false) setTruckModel(false); }).catch(() => {}); return () => { off = true; }; }, []);
  useEffect(() => { if (glOk === true) import("./three/rigmodel.js").then((m) => m.pickRigModel(truckModel)).catch(() => {}); }, [truckModel, glOk]);
  const pickTruckModel = (v) => { setTruckModel(v); writeJSON(TRUCK_MODEL_KEY, v).catch(() => {}); };
  const [carModels, setCarModels] = useState(true);
  useEffect(() => { let off = false; readJSON(CAR_MODEL_KEY, true).then((v) => { if (!off && v === false) setCarModels(false); }).catch(() => {}); return () => { off = true; }; }, []);
  useEffect(() => { if (glOk === true) import("./three/carmodels.js").then((m) => m.pickCarModels(carModels)).catch(() => {}); }, [carModels, glOk]);
  const pickCarModels = (v) => { setCarModels(v); writeJSON(CAR_MODEL_KEY, v).catch(() => {}); };
  const [condLock, setCondLock] = useState(LOCK0);
  const [condOpen, setCondOpen] = useState(false);   // the Conditions list open on the car screen (kept here: the screens between runRound and Game hold no state, verify-rounds)
  useEffect(() => { let off = false; readJSON(COND_KEY, LOCK0).then((v) => { if (!off) setCondLock(cleanLock(v)); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickCond = (v) => { const c = cleanLock(v); setCondLock(c); writeJSON(COND_KEY, c).catch(() => {}); };
  const [endless, setEndless] = useState(false);
  const useLow = endless && lowCam && glOk === true;
  const use3d = (look === "3d" || useLow) && glOk === true;
  const glRef = useRef(null);
  /* THE LEVEL (slice 15): chosen on the title screen, remembered through src/storage.js, read once on mount. */
  const [level, setLevel] = useState(DEFAULT_LEVEL);
  useEffect(() => { let off = false; readJSON(LEVEL_KEY, DEFAULT_LEVEL).then((v) => { if (!off && isLevel(v)) setLevel(v); }).catch(() => {}); return () => { off = true; }; }, []);
  const pickLevel = (L) => { setLevel(L); writeJSON(LEVEL_KEY, L).catch(() => {}); };
  const runRef = useRef(null);                      // the last round's tape, for "See why" (set when the round ends)
  useEffect(() => { let off = false; readJSON(LEARN_KEY, false).then((v) => { if (!off) setLearn(v === true); }).catch(() => {}); return () => { off = true; }; }, []);
  const flipLearn = () => { const v = !learn; setLearn(v); writeJSON(LEARN_KEY, v).catch(() => {}); };
  const [plan, setPlan] = useState([]);              // the set: six { type, pool, seed, cars }
  const [ix, setIx] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [verdict, setVerdict] = useState(null);
  const [stars, setStars] = useState([]);            // the last verdict's stars per round
  const cur = plan[ix];
  const def = cur?.type;
  /* ENDLESS (slice 22): its own seed, its best distance (metres, through src/storage.js, read once on mount), and the run's end. */
  const [endSeed, setEndSeed] = useState(1);
  /* SLICE 25: the car, the last one chosen (through src/storage.js), and each car's own best SCORE (slice 31: cars.js scoreKeyOf; the km bests of slices 22 to 30 are dropped). */
  const [car, setCar] = useState(DEFAULT_CAR);
  const [bests, setBests] = useState({});
  const best = bests[car] ?? 0;
  const [endRes, setEndRes] = useState(null);
  /* THE UNLOCKS (unlocks.js; Jay, 16 December: "Score gates"): what test drives and Learn to drive have opened, through src/storage.js; the score gates themselves are read from `bests`.
     `unlocksOk` turns true once the stored value is read, so nothing is locked by a read still on its way. `testReady`: a test drive is offered once after each regular run. `testRef`: the tier a test drive now running is for. */
  const [unlocks, setUnlocks] = useState(emptyUnlocks());
  const [unlocksOk, setUnlocksOk] = useState(false);
  const [testReady, setTestReady] = useState(false);
  const testRef = useRef(null), tryTiresRef = useRef(null);   // the tires a comparison run is on (TireCompare), in place of the car's own
  const prevCarRef = useRef(null);   // the car chosen before a test drive, given back if the test fails
  const saveUnlocks = (u) => { setUnlocks(u); writeJSON(UNLOCKS_KEY, u).catch(() => {}); };
  useEffect(() => {
    let off = false;
    readJSON(UNLOCKS_KEY, null).then((v) => {
      if (off) return;
      let u = cleanUnlocks(v);
      const all = allFromSearch(typeof window !== "undefined" ? window.location?.search : "");   // ?cars=all opens every vehicle on this device for testing; ?cars=locked puts the ladder back
      if (all != null && all !== u.all) { u = { ...u, all }; writeJSON(UNLOCKS_KEY, u).catch(() => {}); }
      setUnlocks(u); setUnlocksOk(true);
    }).catch(() => { if (!off) setUnlocksOk(true); });
    return () => { off = true; };
  }, []);
  /* THE PARTS AND THE CREDITS (parts.js, upgrades.js), through src/storage.js. Both are read again from storage before each change is written, so a read that failed on mount never
     costs the player what they had: the stored value is the one the change is made to. A device with no parts yet but old bought levels (UPGRADES_KEY) has them turned into parts once. */
  const [parts, setParts] = useState(emptyParts);
  /* THE EXHAUSTS fitted by hand (exhaust.js), a store of their own: read once, written whole. */
  const [exhausts, setExhausts] = useState({});
  const [pipes, setPipes] = useState({}), [benchShop, setBenchShop] = useState(false);   // the exhaust parts bought; the parts shop open over the lift, the job behind it as it was
  const readPipes = () => readJSON(PIPES_KEY, null).then(cleanPipes);
  useEffect(() => { let off = false; Promise.all([readJSON(EXHAUST_KEY, null), readPipes()]).then(([v, o]) => { if (!off) { setPipes(o); setExhausts(cleanExhausts(v, o)); } }).catch(() => {}); return () => { off = true; }; }, []);
  const keepExhaust = (id, system) => Promise.all([readJSON(EXHAUST_KEY, null), readPipes()]).then(([v, o]) => { const n = cleanExhausts({ ...cleanExhausts(v), [id]: system }, o); setExhausts(n); return writeJSON(EXHAUST_KEY, n); }).catch(() => {});
  const upgrades = upgradesOf(parts);
  for (const [id, x] of Object.entries(exhausts)) upgrades[id] = { ...upsOf(upgrades, id), exhaust: x };
  const [credits, setCredits] = useState(0);
  const readParts = () => readJSON(PARTS_KEY, null).then((v) => (v != null ? cleanParts(v) : readJSON(UPGRADES_KEY, null).then((old) => migrate(old))));
  useEffect(() => {
    let off = false;
    readJSON(PARTS_KEY, null).then((v) => {
      if (v != null) { if (!off) setParts(cleanParts(v)); return null; }
      return readJSON(UPGRADES_KEY, null).then((old) => { const m = migrate(old); if (!off) setParts(m); return m.owned.length ? writeJSON(PARTS_KEY, m) : null; });
    }).catch(() => {});
    readJSON(CREDITS_KEY, 0).then((v) => {
      if (off) return;
      const had = cleanCredits(v), top = creditsFromSearch(typeof window !== "undefined" ? window.location?.search : "");   // ?credits=N tops the purse up for testing
      if (top != null && top > had) { setCredits(top); writeJSON(CREDITS_KEY, top).catch(() => {}); } else setCredits(had);
    }).catch(() => {});
    return () => { off = true; };
  }, []);
  /* A run's credits, banked when it ends. */
  const bank = (score) => {
    const n = creditsFor(score);
    if (n <= 0) return;
    setCredits((c) => c + n);
    readJSON(CREDITS_KEY, 0).then((was) => { const now = cleanCredits(was) + n; setCredits(now); return writeJSON(CREDITS_KEY, now); }).catch(() => {});
  };
  /* Buying a part, on the shelf, or fitted to car `carId` at once where one is given. Each of these answers whether it was done. */
  const buyOn = (partId, carId = null) =>
    Promise.all([readParts(), readJSON(CREDITS_KEY, 0)]).then(([p, c]) => {
      const r = buyPart(p, cleanCredits(c), partId, carId);
      if (!r) { setParts(p); setCredits(cleanCredits(c)); return false; }
      setParts(r.parts); setCredits(r.credits);
      return Promise.all([writeJSON(PARTS_KEY, r.parts), writeJSON(CREDITS_KEY, r.credits)]).then(() => true);
    }).catch(() => false);
  /* Buying an exhaust part: the stored list and purse read again first, as for parts. */
  const buyPipeOn = (id, carId) =>
    Promise.all([readPipes(), readJSON(CREDITS_KEY, 0)]).then(([o, c]) => {
      const r = buyPipe(o, cleanCredits(c), id, carId);
      if (!r) { setPipes(o); setCredits(cleanCredits(c)); return false; }
      setPipes(r.owned); setCredits(r.credits);
      return Promise.all([writeJSON(PIPES_KEY, r.owned), writeJSON(CREDITS_KEY, r.credits)]).then(() => true);
    }).catch(() => false);
  /* THE CARS OWNED (garage.js), through src/storage.js: read once; a device with none stored yet gets the cars its old ladder had opened (its stored bests and unlocks, read here). */
  const [owned, setOwned] = useState(FREE_IDS);
  const [region, setRegion] = useState(null);
  const [shopBack, setShopBack] = useState("carchoice");
  const readOwned = () => readJSON(OWNED_KEY, null).then((v) => (v != null ? cleanOwned(v) : Promise.all([readJSON(UNLOCKS_KEY, null), ...BODY_IDS.map((id) => readJSON(scoreKeyOf(id), 0))]).then(([u, ...sc]) => ownedFromOld(Object.fromEntries(BODY_IDS.map((id, i) => [id, Number.isFinite(sc[i]) ? sc[i] : 0])), cleanUnlocks(u)))));
  useEffect(() => {
    let off = false;
    readJSON(OWNED_KEY, null).then((v) => (v != null ? (off ? null : setOwned(cleanOwned(v))) : readOwned().then((o) => { if (!off) setOwned(o); return writeJSON(OWNED_KEY, o); }))).catch(() => {});
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* Buying a car: the stored list and purse read again first, as for parts. */
  const buyCarOn = (id) =>
    Promise.all([readOwned(), readJSON(CREDITS_KEY, 0)]).then(([o, c]) => {
      const r = buyCar(o, cleanCredits(c), id);
      if (!r) { setOwned(o); setCredits(cleanCredits(c)); return false; }
      setOwned(r.owned); setCredits(r.credits);
      return Promise.all([writeJSON(OWNED_KEY, r.owned), writeJSON(CREDITS_KEY, r.credits)]).then(() => true);
    }).catch(() => false);
  const changeParts = (f) => readParts().then((p) => { const n = f(p); if (!n) { setParts(p); return false; } setParts(n); return writeJSON(PARTS_KEY, n).then(() => true); }).catch(() => false);
  /* THE CAR BEING SAVED FOR (menu/Menu.jsx): the player's pick; without one, the cheapest they don't have. */
  const [saving, setSaving] = useState(null);
  useEffect(() => { let off = false; readJSON(SAVING_KEY, null).then((v) => { if (!off && CAR_IDS.includes(v)) setSaving(v); }).catch(() => {}); return () => { off = true; }; }, []);
  const saveFor = (id) => { setSaving(id); writeJSON(SAVING_KEY, id).catch(() => {}); };
  /* THE CAR CHOICE'S PICTURES (three/showroom.js thumbsOf): each car drawn as upgraded, when the choice opens and the 3D cars are on. */
  const [thumbs, setThumbs] = useState({});
  useEffect(() => {
    if ((phase !== "carchoice" && phase !== "showcase") || glOk !== true || !carModels) return undefined;
    let off = false;
    const h = setTimeout(() => {
      import("./three/showroom.js").then((m) => m.thumbsOf((phase === "showcase" ? CAR_IDS.filter(hasCar) : CAR_IDS).map((id) => ({ id, ups: upsOf(upgrades, id), colour: CARS[id].colour })), carModels)).then((t) => { if (!off) setThumbs((was) => ({ ...was, ...t })); }).catch(() => {});
    }, 50);
    return () => { off = true; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, glOk, carModels, owned, unlocks.all, JSON.stringify(upgrades)]);
  const [settingsOpen, setSettingsOpen] = useState(false), [equipped, setEquipped] = useState(false);   // a car has been chosen on this device, so Endless opens on it in the garage; before that, on the choice
  const openFn = unlocksOk ? (id) => isOpen(id, bests, unlocks) : null;
  /* A stored last car that is still locked (a new player's default, or ?cars=locked after ?cars=all) gives way to the first open one. */
  const hasCar = (id) => (isRig(id) ? isOpen(id, bests, unlocks) : owns(owned, id, unlocks.all));
  useEffect(() => { if (unlocksOk && (phase === "title" || phase === "carchoice" || phase === "showcase") && !hasCar(car)) setCar(CAR_IDS.find(hasCar) ?? FREE_IDS[0]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [unlocksOk, phase, car, bests, unlocks, owned]);
  useEffect(() => {
    let off = false;
    readJSON(LAST_CAR_KEY, null).then((v) => { if (!off && CARS[v]) { setCar(v); setEquipped(!isRig(v)); } }).catch(() => {});
    CHOICE_IDS.forEach((id) => readJSON(scoreKeyOf(id), 0).then((v) => { if (!off && Number.isFinite(v)) setBests((b) => ({ ...b, [id]: v })); }).catch(() => {}));
    return () => { off = true; };
  }, []);

  /* THE TRUCK'S KEY (unlocks.js): a finished Hard set with TRUCK_STARS stars or more opens the truck in Endless. */
  useEffect(() => {
    if (phase !== "summary" || !unlocksOk || unlocks.truck || plan.length === 0 || stars.length < plan.length) return;
    if (plan.every((r) => (r.level ?? level) === "hard") && truckEarned("hard", total)) saveUnlocks({ ...unlocks, truck: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, unlocksOk]);

  /* THE FRESH START (Jay, 7 December: "Don't worry about preserving the best score"): the first time the choice opens, the old keys (slice 22's single best and slice 25's five) are deleted, through src/storage.js. Idempotent. */
  useEffect(() => { if (phase === "carchoice") dropOldBests(Storage).catch(() => {}); }, [phase]);

  /* BUILDING THE DECISION POINT, after the card has painted (not in the first paint). */
  useEffect(() => {
    if (phase !== "building" || (!cur && !endless)) return undefined;
    let cancelled = false;
    const h = setTimeout(() => {
      const ti = testRef.current;   // a test drive (unlocks.js): held at its tier's gate wave, ended after TEST_S
      const pinned = endless && ti == null && road && road.seed === endSeed ? road : null;   // A PINNED ROAD (seedrace.js): its own conditions in place of the clock's
      const cond = endless ? (pinned ? condOfRoad(pinned) : conditionsFor(endSeed, condLock)) : null;   // the run's conditions, read from the clock and the date now (conditions.js)
      const ups = upsOf(upgrades, car), spec = tunedCar(car, tryTiresRef.current ? { ...ups, tires: tryTiresRef.current } : ups);   // the car as upgraded (upgrades.js); a stock car is cars.js's own and the run is as it was
      /* A DIFFERENT HIGHWAY EVERY RUN (sections.js layoutOf, `vary`) and WEATHER THAT CHANGES DURING THE RUN (conditions.js skyPlan, `sky`), unless the player locked the weather (Jay, 20 December) */
      const sky = pinned ? (pinned.sky ? skyPlan(endSeed, cond.season, cond.weather) : null) : cond && cleanLock(condLock).weather === REAL ? skyPlan(endSeed, cond.season, cond.weather) : null;
      lastRoadRef.current = endless && ti == null ? roadOfRun(endSeed, cond, sky) : null;
      const test = endless && ti != null ? newEndless(endSeed, { car, wave: testWaveOf(ti), limit: TEST_S, sections: true, vary: true, sides: true, cond, sky, reckless: true, spec, keep: true, pace: true }) : null;
      const rs = test ? (useLow ? withLowCam(test) : test) : endless ? (useLow ? withLowCam(newEndless(endSeed, { car, sections: true, vary: true, sides: true, cond, sky, reckless: true, race: true, police: true, spec, keep: true, pace: true })) : newEndless(endSeed, { car, sections: true, vary: true, sides: true, cond, sky, reckless: true, race: true, police: true, spec, keep: true, pace: true })) : cur.type.highway ? newHighway({ ...cur.type, seed: cur.seed, cars: cur.cars }) : toDecision(cur.type, cur.seed, cur.cars);
      if (cancelled) return;
      const T = window.__trap; frozen.current = T ? atTrap(T.seed, T.i, { car, cond: { time: T.time, season: "summer", weather: T.weather ?? "clear" } }, T.back ?? 420) : rs;
      carryRef.current = null;
      setPhase(rs ? "round" : "summary");
    }, 60);
    return () => { cancelled = true; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ix, attempt]);

  useEffect(() => {
    if (phase !== "round" || !canvasRef.current || !frozen.current) return undefined;
    if (frozen.current.def?.endless) {
      return runHighwayDrive({ canvas: canvasRef.current, gl: use3d ? glRef.current : null, hs0: frozen.current, low: useLow, raster: useLow && raster, sixteen: useLow && sixteen && !raster, dash: useLow && dash && !raster, looks: looksRef.current, onLooks: pickLooks, ghost: roadGhostOf(car, lastRoadRef.current) ?? ghostsRef.current[car] ?? null, ghostOn: ghostOnRef.current, onGhostOn: pickGhostOn, statsOn: statsRef.current, onStatsOn: pickStats, coach: coachRef.current && !carryRef.current, carry: carryRef.current, onLook: (n, hs, carry) => { frozen.current = hs; carryRef.current = carry; pickRaster(n.raster); pickSixteen(n.sixteen); pickDash(n.dash); setLookN((x) => x + 1); }, onEnd: (v, run) => { coachRef.current = false;
        /* THE RUN'S CREDITS (upgrades.js): every run's score earns them, a test drive's too. */
        const earned = creditsFor(v.score);
        bank(v.score);
        v = { ...v, credits: earned };
        /* A TEST DRIVE (unlocks.js) keeps no best and is one try: AGAIN from its watch goes to the result card instead. */
        const test = testRef.current;
        if (test != null) {
          testRef.current = null; setTestReady(false);
          const passed = testPassed(v);
          if (passed) saveUnlocks(withTestTier(unlocks, test)); else if (prevCarRef.current) setCar(prevCarRef.current);
          setEndRes({ ...v, test: { tier: test, passed, car }, opened: passed ? newlyOpen(openTierOf(bests, unlocks), openTierOf(bests, withTestTier(unlocks, test))) : [] }); setPhase("endresult");
          return;
        }
        setTestReady(true);
        /* THE CAR'S BEST ON THIS ROAD (seedrace.js): kept when the run beats it, held at once so SAME ROAD races it, and stored with its key in the index (the oldest dropped past ROAD_GHOSTS). */
        const rd = lastRoadRef.current, rpath = run?.ghost ?? null, rg = rd && rpath ? unpackGhost(rpath, car) : null, rkey = rd ? roadGhostKeyOf(car, rd.code) : null;
        if (rg && !(roadGhostsRef.current[rkey]?.score >= v.score)) {
          roadGhostsRef.current[rkey] = rg;
          writeJSON(rkey, rpath).then(() => readJSON(ROAD_GHOSTS_KEY, [])).then((idx) => { const k = keepRoadGhost(idx, rkey); k.drop.forEach((d) => { delete roadGhostsRef.current[d]; Storage.remove(d).catch(() => {}); }); return writeJSON(ROAD_GHOSTS_KEY, k.index); }).catch(() => {});
        }
        v = { ...v, road: rd, roadBest: roadGhostsRef.current[rkey]?.score ?? null };
        const nb = betterBest(best, v.score);
        const opened = [];   // no tiers open any more (the garage, 22 December): cars are bought with credits
        /* THE STORED BEST IS READ AGAIN BEFORE IT IS WRITTEN (code review, 13 December): `best` is 0 when the read on mount failed, and a lower score then overwrote the real best. A read that fails now writes nothing. */
        /* The run's path goes with its best (runghost.js): held at once, so AGAIN races it straight away, and stored only where the score is, so the stored ghost is always the stored best's. */
        if (nb !== best) {
          setBests((b) => ({ ...b, [car]: nb }));
          const path = run?.ghost ?? null, g = path ? unpackGhost(path, car) : null;
          if (g) ghostsRef.current[car] = g;
          readJSON(scoreKeyOf(car), null).then((was) => (Number.isFinite(was) && was >= nb ? null : writeJSON(scoreKeyOf(car), nb))).then((kept) => (kept === null || !g ? null : writeJSON(ghostKeyOf(car), path))).catch(() => {});   // null: a stored best as high stood, so its own ghost stays
        }
        /* AGAIN from the watch after a crash (watch.js): the best is kept as above, and a fresh run starts at once, with no end card. */
        if (opened.length) v = { ...v, again: false };   // a run that opened a tier shows its card first
        if (v.again) { playEndless(car); return; }
        setStatsNote(null); setEndRes({ ...v, newBest: nb !== best && best > 0, opened }); setPhase("endresult");
      } });
    }
    if (frozen.current.def?.highway) {
      return runHighwayDrive({ canvas: canvasRef.current, gl: use3d ? glRef.current : null, hs0: frozen.current, onEnd: (v, run) => { runRef.current = run; setVerdict(v); setStars((s) => { const n = s.slice(); n[ix] = v.stars; return n; }); setPhase("result"); } });
    }
    return runRound({
      canvas: canvasRef.current, gl: use3d ? glRef.current : null, rs0: frozen.current, learn,
      /* The loop has stopped; only now does React hear of the round. */
      onEnd: (v, run) => { runRef.current = run; setVerdict(v); setStars((s) => { const n = s.slice(); n[ix] = v.stars; return n; }); setPhase("result"); },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ix, attempt, lookN]);

  /* "SEE WHY": the replay of the round just played, over the same canvas; it hands back to the result card when it ends or is closed. */
  useEffect(() => {
    if (phase !== "replay" || !canvasRef.current || !runRef.current) return undefined;
    return runReplay({ canvas: canvasRef.current, gl: use3d ? glRef.current : null, run: runRef.current, onDone: () => setPhase("result") });
  }, [phase]);

  /* THE MENU (menu/Menu.jsx; Jay, 28 December: "Build and install"): the garage the game opens in, wherever the device can draw it. A device that cannot, and the two test pages (?compare=), keep the plain screens below.
     `veil` the color of the light the car drove out into, over the run's first moments; `menuAt` where the menu was left, so coming back from the lift or a run opens it there. */
  const [veil, setVeil] = useState(null);
  /* A NEW PLAYER (Jay, 28 December: "A new player will have no idea what to do"): nobody has read How to play here and no car has a best yet. The garage then says what its ways on are for, the first Drive stops at How to play, and
     that run says its controls as it goes (HighwayRun.js `coach`). ?start=new shows it to someone who is not one, for testing, as ?credits= and ?cars= do. */
  const [howSeen, setHowSeen] = useState(null), [asNew, setAsNew] = useState(() => typeof window !== "undefined" && /[?&]start=new\b/.test(window.location?.search ?? "")), coachRef = useRef(false);
  useEffect(() => { let off = false; readJSON(HOW_KEY, false).then((v) => { if (!off) setHowSeen(v === true); }).catch(() => {}); return () => { off = true; }; }, []);
  const newcomer = asNew || (howSeen === false && !Object.values(bests).some((b) => b > 0));
  const sawHow = () => { coachRef.current = newcomer; setAsNew(false); setHowSeen(true); writeJSON(HOW_KEY, true).catch(() => {}); };
  const menuAt = useRef({ view: "title" }), bodyRef = useRef(null), liftFor = useRef(null);
  const menuOn = glOk === true && !compare && !compareTires;
  if (!isRig(car) && hasCar(car)) bodyRef.current = car;   // the garage holds the last car, not the truck
  const inGarage = bodyRef.current ?? CAR_IDS.find(hasCar) ?? FREE_IDS[0];
  const total = stars.reduce((s, n) => s + (n ?? 0), 0);
  const isLast = ix >= plan.length - 1;
  /* The set's seed is taken here, when Play is pressed: never inside a render or a useMemo (GAME.md). */
  const playEndless = (id = car, r = road, tires = r && r === road ? tryTiresRef.current : null, light = null) => { setVeil(light); testRef.current = null; tryTiresRef.current = tires; setCar(id); writeJSON(LAST_CAR_KEY, id).catch(() => {}); setEndless(true); setRoad(r); setRoadNote(null); setEndSeed(r ? r.seed : (Math.random() * 2 ** 31) >>> 0); setEndRes(null); setAttempt((a) => a + 1); setPhase("building"); };
  /* THE TEST DRIVE of tier `ti` in car `id` (unlocks.js): the run is held at the tier's gate wave and ends after TEST_S; the last car stays the one the player chose. */
  /* PICKING A CAR opens its showcase (the truck, which has no upgrades, goes straight to its run). */
  const showcase = (id) => { if (isRig(id)) { playEndless(id); return; } testRef.current = null; setEquipped(true); setCar(id); writeJSON(LAST_CAR_KEY, id).catch(() => {}); setPhase("showcase"); };
  const testDrive = (ti, id) => { testRef.current = ti; prevCarRef.current = car; setTestReady(false); setCar(id); setEndless(true); setEndSeed((Math.random() * 2 ** 31) >>> 0); setEndRes(null); setAttempt((a) => a + 1); setPhase("building"); };
  const play = () => { setEndless(false); const p = drawLevelSet((Math.random() * 2 ** 31) >>> 0, level); setPlan(p); setIx(0); setStars([]); setVerdict(null); setAttempt((a) => a + 1); setPhase(p.length ? "building" : "learnmenu"); };

  const driveSet = { lowCam, onLowCam: glOk === true ? pickLowCam : null, raster, onRaster: glOk === true ? pickRaster : null, sixteen, onSixteen: glOk === true ? pickSixteen : null, dash, onDash: glOk === true ? pickDash : null, stats, onStats: glOk === true ? pickStats : null, road, onRoad: setRoad, cond: condLock, onCond: pickCond, condOpen, onCondOpen: setCondOpen };   // what the garage and the car choice both set

  const runEnd = phase === "endresult" && endRes && !endRes.test, making = phase === "building" && endless && testRef.current == null;
  const lesson = phase === "result" && verdict && def ? "verdict" : phase === "summary" ? "set" : null;   // Learn to drive's own screens, in the menu since 28 December
  const inMenu = menuOn && (["title", "showcase", "carchoice", "shop", "learnmenu"].includes(phase) || runEnd || making || lesson);
  const menu = {
    garage: inGarage, car, has: hasCar, credits, parts, upgrades, exhausts, pipes, bests, saving, saveFor, truck: hasCar(RIG_ID), road, setRoad, cond: condLock, setCond: pickCond, raster, dash, sixteen, lowCam, setLowCam: pickLowCam, stats, setStats: pickStats, veil,
    setLook: (k) => { if (!lowCam) pickLowCam(true); pickRaster(k === "raster"); pickSixteen(k === "sixteen"); pickDash(k === "dashcam"); },
    models: carModels && truckModel, setModels: (on) => { pickCarModels(on); pickTruckModel(on); },
    end: endRes, roadNote, statsNote, shareRoad, copyStats: () => { const t = endRes.stats.join("\n"); copyText(t).then((how) => setStatsNote(how === "selected" ? "Copy the lines above." : "Stats copied.")).catch(() => setStatsNote("Copy the lines above.")); },
    name: GAME_NAME, newcomer, sawHow,
    lessons: { size: SET_SIZE, level, levels: LEVELS.map((L) => [L, sentence(LEVEL_NAMES[L])]), levelName: (L) => sentence(LEVEL_NAMES[L ?? level]), pickLevel, reasoning: learn, flipReasoning: flipLearn, look, pickLook, play, plan, ix, stars, verdict, title: def?.title, last: isLast,
      replay: runRef.current?.tape?.length > 1 ? () => setPhase("replay") : null, again: () => { setAttempt((a) => a + 1); setPhase("building"); }, next: () => { if (isLast) setPhase("summary"); else { setIx(ix + 1); setPhase("building"); } }, toLearn: () => setPhase("learnmenu"), toGarage: () => { menuAt.current = { view: "home" }; setPhase("title"); } },
    toLift: (what) => { liftFor.current = what; setCar(inGarage); setPhase("exhaust"); },
    buyPart: buyOn, buyPipe: buyPipeOn, buyCar: buyCarOn, fit: (uid, id) => changeParts((p) => fit(p, uid, id)), takeOff: (id, slot) => changeParts((p) => takeOff(p, id, slot)),
    equip: (id) => { setEquipped(true); setCar(id); writeJSON(LAST_CAR_KEY, id).catch(() => {}); }, drive: (id, light, r = road) => playEndless(id, r, null, light),
  };

  if (phase === "round" || phase === "replay") {
    return (
      <div style={S.fill}>
        {use3d && <canvas key={`gl${lookN}`} ref={glRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }} />}
        <canvas key={`2d${lookN}`} ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none" }} />
        {phase === "round" && veil && <div style={{ position: "absolute", inset: 0, background: veil, pointerEvents: "none", animation: "mn-veil 0.7s ease-out both" }} />}
      </div>
    );
  }
  if (inMenu) return <Menu key={runEnd ? `end${attempt}` : making ? `run${attempt}` : lesson ? `round${ix}-${attempt}` : "menu"} g={menu} start={runEnd ? { ...menuAt.current, view: "result" } : lesson ? { ...menuAt.current, view: lesson, now: true } : phase === "learnmenu" ? { ...menuAt.current, view: "learn" } : menuAt.current} building={making} onView={(v) => { menuAt.current = ["result", "out", "buying", "verdict", "set"].includes(v.view) ? { ...v, view: "home" } : v; }} />;
  if (menuOn && phase === "building" && !endless && def) return <Brief paint={CARS[inGarage].colour} ix={ix} of={plan.length} title={TASK_WORDS[def.task]} say={def.brief} hint={ix === 0 && attempt === 1 ? FIRST_HINT : null} />;

  return (
    <div style={{ ...S.page, ...(glOk == null && !compare ? { visibility: "hidden" } : {}) }}>
      {phase === "title" && (
        <div style={S.card}>
          <div style={S.big}>{GAME_NAME}</div>
          {road && <div style={S.hint}>Road {road.code} is ready to race{isDaily(road) ? " (today's daily road)" : ""}. Pick a car in Endless.</div>}
          {compare && <DriveCompare onDrive={(id, r) => playEndless(id, r)} />}
          {compareTires && !isRig(car) && <TireCompare car={car} onDrive={(t, r) => playEndless(car, r, t)} />}
          <button style={S.btn} onClick={() => { setRegion(null); if (equipped && !isRig(car) && hasCar(car)) showcase(car); else setPhase("carchoice"); }}><InfinityIcon size={18} /> Endless</button>
          <div style={S.dim}>Swim through the traffic until you crash. Endless is not graded as driving.</div>
          <div style={S.row} role="group" aria-label="Look">
            {[["3d", "3D"], ["classic", "Classic"]].map(([v, name]) => <button key={v} style={{ ...(look === v ? S.btn : S.btnGhost), minWidth: 44, flex: 1 }} onClick={() => pickLook(v)} aria-pressed={look === v}>Look: {name}</button>)}
          </div>
          {glOk === false && <div style={S.hint}>3D is not available on this device, so the game uses the Classic look.</div>}
          <button style={S.btnGhost} onClick={() => setPhase("learnmenu")}><GraduationCap size={18} /> Learn to drive</button>
          <div style={S.dim}>Your Turn, the intersection rounds: learn when it is your turn to go, then merge onto the highway.</div>
          <div style={S.stamp}>{BUILD}</div>
        </div>
      )}

      {/* LEARN TO DRIVE (14 December): Your Turn's rounds, their level and the reasoning switch, moved here from the title unchanged. */}
      {phase === "learnmenu" && (
        <div style={S.card}>
          <div style={S.dim}>Learn to drive</div>
          <div style={S.big}>Your Turn</div>
          <div style={S.sub}>{SET_SIZE} rounds. Decide at the intersections: go now, or wait for your turn. Then you drive onto the highway by hand, and drive on it.</div>
          <div style={S.row} role="group" aria-label="Level">
            {LEVELS.map((L) => <button key={L} style={{ ...(level === L ? S.btn : S.btnGhost), minWidth: 44, flex: 1 }} onClick={() => pickLevel(L)} aria-pressed={level === L}>{LEVEL_NAMES[L]}</button>)}
          </div>
          <button style={S.btn} onClick={play}><Play size={18} /> Play {LEVEL_NAMES[level]}</button>
          <button style={learn ? S.btn : S.btnGhost} onClick={flipLearn} aria-pressed={learn}><Eye size={18} /> Reasoning: {learn ? "on" : "off"}</button>
          <div style={S.dim}>Reasoning draws the game's thinking over the road while you play: who has the way, and when it opens.</div>
          <button style={S.btnGhost} onClick={() => setPhase("title")}><ChevronLeft size={18} /> Title</button>
        </div>
      )}

      {phase === "exhaust" && CARS[car] && <Workbench key={car} id={car} ups={upsOf(upgrades, car)} owned={pipesFor(pipes, car)} credits={credits} want={menuOn ? liftFor.current : null} onBuy={menuOn ? (pid) => buyPipeOn(pid, car) : null} onShop={() => setBenchShop(true)} onSave={(s) => keepExhaust(car, s)} onDrive={(s) => keepExhaust(car, s).then(() => playEndless(car))} onBack={() => setPhase(menuOn ? "title" : "showcase")} />}
      {phase === "exhaust" && benchShop && <div data-benchshop="" style={{ ...S.fill, zIndex: 5, overflowY: "auto", display: "flex", justifyContent: "center", padding: "max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))", boxSizing: "border-box" }}><div style={{ width: "100%", maxWidth: 460, margin: "0 auto" }}><PartsShop parts={parts} credits={credits} owned={owned} all={unlocks.all} pipes={pipes} exhaustCar={car} exhaustFirst onBuy={buyOn} onBuyPipe={buyPipeOn} onBack={() => setBenchShop(false)} /></div></div>}
      {phase === "showcase" && CARS[car] && <Showcase id={car} parts={parts} credits={credits} exhaust={exhausts[car] ?? null} onExhaust={carModels ? () => setPhase("exhaust") : null} onFit={(uid) => changeParts((p) => fit(p, uid, car))} onTakeOff={(slot) => changeParts((p) => takeOff(p, car, slot))} onShop={() => { setShopBack("showcase"); setPhase("shop"); }} onDrive={() => playEndless(car)} backTo="Title" onBack={() => setPhase("title")} mine={CAR_IDS.filter(hasCar)} onEquip={showcase} onCars={() => { setRegion(null); setPhase("carchoice"); }} thumbs={carModels ? thumbs : {}} settings={<DriveSettings {...driveSet} />} settingsOpen={settingsOpen} onSettings={setSettingsOpen} gl={glOk === true} carLook={carModels} />}
      {phase === "shop" && <PartsShop parts={parts} credits={credits} owned={owned} all={unlocks.all} pipes={pipes} exhaustCar={CARS[car] ? car : DEFAULT_CAR} onBuy={buyOn} onBuyPipe={buyPipeOn} onBack={() => setPhase(shopBack)} />}

      {phase === "carchoice" && <CarChoice bests={bests} open={openFn} region={region} onRegion={setRegion} owned={owned} all={unlocks.all} onBuyCar={buyCarOn} onShop={() => { setShopBack("carchoice"); setPhase("shop"); }} last={car} onPick={showcase} backTo={equipped ? "Garage" : "Title"} onBack={() => (equipped ? showcase(car) : setPhase("title"))} {...driveSet} truckModel={truckModel} onTruckModel={glOk === true ? pickTruckModel : null} carModels={carModels} onCarModels={glOk === true ? pickCarModels : null} upgrades={upgrades} credits={credits} thumbs={carModels ? thumbs : {}} />}

      {phase === "building" && endless && (
        <div style={S.card}>
          <div style={S.big}>{testRef.current != null ? "Test drive" : "Endless"}</div>
          <div style={S.sub}>{testRef.current != null ? `Last ${TEST_S} seconds in wave ${testWaveOf(testRef.current)} traffic and reach ${multText(TEST_MULT)} once to open the ${TIERS[testRef.current].name}s. Touch anything or leave the road and the test is over.` : "Swim through the traffic for as long as you can. It gets harder every 30 seconds. The run ends when you touch anything or leave the road."}</div>
        </div>
      )}

      {phase === "endresult" && endRes && (
        <FreshCard>
          <div style={S.dim}>{endRes.test ? "Test drive" : "Endless"} · {CARS[endRes.test?.car ?? car].regionName ?? CARS[endRes.test?.car ?? car].tierName} {CARS[endRes.test?.car ?? car].name}</div>
          <div style={S.big}>{pointsText(endRes.score)}</div>
          <div style={S.sub}>{kmOf(endRes.m).toFixed(1)} km · best multiplier {multText(endRes.bestMult)}</div>
          <div style={S.fault}>{ENDLESS_END[endRes.why] ?? endRes.why}</div>
          {!endRes.test && <div style={S.sub}>Wave {endRes.wave}. {CARS[car].name} best {pointsText(best)}{endRes.newBest ? " (a new best)" : ""}.</div>}
          {endRes.test && <div style={endRes.test.passed ? S.praise : S.sub}>{endRes.test.passed ? `Test drive passed.` : `Test drive: ${endRes.why === "time" ? `the chain reached ${multText(endRes.bestMult)}, short of ${multText(TEST_MULT)}` : "the run ended before the 90 seconds"}. Try again after your next run.`}</div>}
          {endRes.credits > 0 && <div style={S.sub}>+{endRes.credits.toLocaleString("en-US")} credits · {credits.toLocaleString("en-US")} to spend</div>}
          {endRes.opened?.map((n) => <div key={n} style={{ ...S.praise, fontSize: 20, fontWeight: 700 }}>The {n}s are open.</div>)}
          {(() => {
            /* THE NEXT CAR (the garage, 22 December): the cheapest car not owned yet, and how many credits it still needs. */
            const next = CAR_IDS.filter((id) => !hasCar(id)).sort((a, b) => CARS[a].price - CARS[b].price)[0];
            if (!next || endRes.test) return null;
            const short = CARS[next].price - credits;
            return <div style={S.dim}>{short > 0 ? `${short.toLocaleString("en-US")} more credits buys the ${CARS[next].name} (${CARS[next].regionName}).` : `You can buy the ${CARS[next].name} (${CARS[next].regionName}) now.`}</div>;
          })()}
          <div style={S.row}>
            <button style={S.btnGhost} onClick={() => { setRegion(CARS[car]?.region ?? null); setPhase("carchoice"); }}>Change car</button>
            {upgradable(car) && hasCar(car) && <button style={S.btnGhost} onClick={() => showcase(car)}><Wrench size={18} /> Garage</button>}
            <button style={S.btn} onClick={() => playEndless(car)}><RotateCcw size={18} /> {endRes.test && !endRes.test.passed ? `Drive the ${CARS[car].name}` : road ? "Same road" : "Again"}</button>
          </div>
          {compare && <DriveCompare onDrive={(id, r) => playEndless(id, r)} />}
          {compareTires && !isRig(car) && <TireCompare car={car} onDrive={(t, r) => playEndless(car, r, t)} />}
          {/* THE RUN'S STATS (stats.js), where they are on: to read out or copy */}
          {endRes.stats && (<div style={{ ...S.dim, textAlign: "left", display: "flex", flexDirection: "column", gap: 2 }}>
            {endRes.stats.map((l, i) => <div key={i} style={i < 3 ? { fontWeight: 700 } : undefined}>{l}</div>)}
            <button style={S.btnGhost} onClick={() => { const t = endRes.stats.join("\n"); copyText(t).then((how) => setStatsNote(how === "selected" ? "Copy the lines above." : "Stats copied.")).catch(() => setStatsNote("Copy the lines above.")); }}>Copy stats</button>
            {statsNote && <div style={S.hint}>{statsNote}</div>}
          </div>)}
          {/* SEED RACES (seedrace.js): race this road again with its ghost, send it to a friend, or go back to a new road every run. */}
          {!endRes.test && endRes.road && (<>
            <div style={S.dim}>Road {endRes.road.code}{isDaily(endRes.road) ? " (today's daily road)" : ""} · {roadWords(endRes.road)}{endRes.roadBest != null ? ` · your best here ${pointsText(endRes.roadBest)}` : ""}</div>
            <div style={S.row}>
              {!road && <button style={S.btnGhost} onClick={() => playEndless(car, endRes.road)}>Race this road again</button>}
              <button style={S.btnGhost} onClick={() => shareRoad(endRes.road)}>Share this road</button>
              {road && <button style={S.btnGhost} onClick={() => playEndless(car, null)}>New road</button>}
            </div>
            {roadNote && <div style={{ ...S.hint, wordBreak: "break-all" }}>{roadNote}</div>}
          </>)}
        </FreshCard>
      )}

      {phase === "building" && !endless && def && (
        <div style={S.card}>
          <div style={S.dim}>Round {ix + 1} of {plan.length}</div>
          <div style={S.big}>{TASK_WORDS[def.task]}</div>
          <div style={S.sub}>{def.brief}</div>
          {ix === 0 && attempt === 1 && <div style={S.hint}>{FIRST_HINT}</div>}
        </div>
      )}

      {phase === "result" && verdict && def && (
        <div style={S.card}>
          <div style={S.dim}>Round {ix + 1} of {plan.length} · {def.title} · {LEVEL_NAMES[cur.level ?? level]}</div>
          <div style={S.starsRow} aria-label={`${verdict.stars} of 3 stars`}>{[0, 1, 2].map((i) => (i < verdict.stars ? "★" : "☆")).join(" ")}</div>
          {verdict.why !== "through" && <div style={S.fault}>{END_WORDS[verdict.why] ?? verdict.why}</div>}
          {verdict.delay != null && <div style={S.sub}>{delayWords(verdict.delay, verdict.openAtFreeze)}</div>}
          {verdict.hazard?.stoppedShort && !verdict.hazard.struck && verdict.hazard.reaction != null && <div style={S.sub}>{reactionWords(verdict.hazard.reaction)}</div>}
          {verdict.faults.map((f) => <div key={f.id} style={S.fault}>{f.words}{f.count > 1 ? ` (×${f.count})` : ""}</div>)}
          {verdict.notes.map((f) => <div key={f.id} style={S.note}>{f.words}</div>)}
          {verdict.praise.map((f) => <div key={f.id} style={S.praise}>{f.words}{f.count > 1 ? ` (×${f.count})` : ""}</div>)}
          {verdict.why === "through" && !verdict.faults.length && !verdict.praise.length && <div style={S.praise}>A clean round.</div>}
          <div style={S.row}>
            {runRef.current?.tape?.length > 1 && <button style={S.btnGhost} onClick={() => setPhase("replay")}><Eye size={18} /> See why</button>}
            <button style={S.btnGhost} onClick={() => { setAttempt((a) => a + 1); setPhase("building"); }}><RotateCcw size={18} /> Try again</button>
            <button style={S.btn} onClick={() => { if (isLast) setPhase("summary"); else { setIx(ix + 1); setPhase("building"); } }}>{isLast ? "See your set" : "Next"} <ChevronRight size={18} /></button>
          </div>
        </div>
      )}

      {phase === "summary" && (
        <div style={S.card}>
          <div style={S.big}>Your set</div>
          <div style={S.dim}>{LEVEL_NAMES[plan[0]?.level ?? level]}</div>
          {plan.map((r, i) => (
            <div key={i} style={S.sumRow}><span>{r.type.title}</span><span style={S.starsSmall}>{[0, 1, 2].map((j) => (j < (stars[i] ?? 0) ? "★" : "☆")).join("")}</span></div>
          ))}
          <div style={S.sub}>{total} of {plan.length * 3} stars</div>
          <div style={S.row}>
            <button style={S.btnGhost} onClick={() => setPhase("learnmenu")}><ChevronLeft size={18} /> Learn to drive</button>
            <button style={S.btn} onClick={play}><RotateCcw size={18} /> Play again</button>
          </div>
        </div>
      )}
    </div>
  );
}

const HOW_KEY = "yourturn.howto";   // true once How to play has been read before a drive
const sentence = (w) => w.charAt(0) + w.slice(1).toLowerCase();
const FIRST_HINT = "Hold the big button to let the traffic move while you wait. Drag up to go: the further up, the faster. Let go and the car keeps its speed.";
const pad = "max(16px, env(safe-area-inset-left))";
const S = {
  fill: { position: "fixed", inset: 0, height: "100dvh", background: BG },
  page: { minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: BG, color: TEXT, fontFamily: FONT, padding: `max(16px, env(safe-area-inset-top)) ${pad} max(16px, env(safe-area-inset-bottom)) ${pad}` },
  card: { width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 14, alignItems: "stretch", textAlign: "left" },
  big: { fontSize: 44, lineHeight: 0.98, fontWeight: 800, fontStretch: "118%", letterSpacing: "-0.03em", color: "#fff" },
  sub: { fontSize: 16, color: TEXT, lineHeight: 1.4 },
  dim: { fontSize: 13, color: DIM },
  hint: { fontSize: 14, color: "rgba(255,255,255,0.78)", lineHeight: 1.4 },
  stamp: { fontSize: 11, color: "rgba(154,163,178,0.6)" },
  btn: { minHeight: 48, padding: "0 20px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, border: "none", background: "#fff", color: "#0b0c0e", fontSize: 17, fontWeight: 700, fontFamily: FONT },
  btnGhost: { minHeight: 48, padding: "0 20px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, border: "1px solid rgba(255,255,255,0.25)", background: "transparent", color: TEXT, fontSize: 16, fontFamily: FONT },
  row: { display: "flex", gap: 8, flexWrap: "wrap" },
  starsRow: { fontSize: 48, color: "#fff", letterSpacing: 6 },
  starsSmall: { fontSize: 20, color: "#fff", letterSpacing: 3 },
  fault: { fontSize: 16, color: "#ff9a8f", lineHeight: 1.35 },
  note: { fontSize: 15, color: DIM, lineHeight: 1.35 },
  praise: { fontSize: 16, color: "#8fd694", lineHeight: 1.35 },
  sumRow: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 17, padding: "6px 4px", borderBottom: "1px solid rgba(255,255,255,0.1)" },
};

/* THE ROAD (seedrace.js; Jay, 20 December): a new road every run, or one road pinned: today's daily road, or one from a code a friend sent. A pinned road brings its own time and weather. */
export function RoadPicker({ road = null, onRoad, today = dailyRoad() }) {
  const [text, setText] = useState(""), [bad, setBad] = useState(false);
  const take = () => { const r = roadFromCode(text); setBad(!r); if (r) { onRoad(r); setText(""); } };
  if (road) return (
    <div style={{ ...S.hint, display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
      <div>Road {road.code}{isDaily(road) ? ", today's daily road" : ""}: every run is on this road until you change it. {roadWords(road)}; it replaces Conditions.</div>
      <button style={S.btnGhost} onClick={() => onRoad(null)}>New road every run</button>
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button style={S.btnGhost} onClick={() => onRoad(today)}>Daily road · {today.code}</button>
      <div style={{ display: "flex", gap: 6 }}>
        <input value={text} onChange={(e) => { setText(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === "Enter") take(); }} placeholder="Road code from a friend" aria-label="Road code" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, padding: "0 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "transparent", color: "inherit" }} />
        <button style={{ ...S.btnGhost, minWidth: 0, padding: "0 14px" }} onClick={take}>Use</button>
      </div>
      {bad && <div style={{ ...S.dim, fontSize: 12 }}>That code isn't a road. It looks like 03NQK8N-84.</div>}
    </div>
  );
}
