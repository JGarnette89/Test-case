/* =====================================================================
   THE HIGHWAY DRIVE ON THE SCREEN (slice 19): the loop that draws highway.js's drive and carries the player's hands into it. The shape is Game.jsx's runRound: a canvas
   (and a WebGL one under it in the 3D look), a 20 Hz accumulator, the chase camera, everything on the canvas and nothing in React state from a frame.

   The controls are the map screen's (iso/controls.js): a horizontal drag steers, the right-hand slider is the pedal; the indicator is two visible buttons, LEFT and RIGHT, at the
   bottom left (slice 20: it had been two faint top-corner tap zones, and Jay found no way to indicate), lit and blinking while on. THE VIEW CONE IS A DRAWING (slice 21): the world is stepped whole,
   `viewStep` (highway.js) decides what is drawn, the ground outside the view polygon is fogged, and a road user that left the view stays as a fading ghost.
   ===================================================================== */
import { pavedAt } from "../sim/surface.js";
import { sceneFor, actorsOf } from "../apps/MapRoad.jsx";
import { loadMap } from "../map/load.js";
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
import { signalRects, hornRect, steerGaugeRect } from "./signalbuttons.js";
import { throttleTrack, speedSpot, hudRows, hudSides, counterShown, wantsFullscreen } from "./layout.js";
import { MIRROR, mirrorShown, mirrorRect, mirrorView } from "./mirror.js";
import { wordsFrom, settleIcons, shownIcons, drawRoadIcons } from "./roadicons.js";
import { shownLooks, LOOK_KEYS, newGlance, press as lookPress, release as lookRelease, stepGlance, glanceLens, lookToggleRect, warnRect } from "./glance.js";
import { newFree, grab as freeGrab, drag as freeDrag, letGo as freeLetGo, holding as freeHolding, freeLens } from "./freelook.js";
import { drawSlider, drawWheelBar, drawReadout } from "../iso/hud.js";
import { enTick, toGas, trackUnder, sideCard, roadUnder, kmOf, endlessZoom, viewPast, HORN_MAX } from "./endless.js";
import { SHOWN, BAY_CAR, showAt, newTurn, turnStep, inBand, bandAt, wideAt, newPitClock, clockStep, clockAt, blipAt, turnShot, filled, turned, bought, called, chainOf, metresOf, shelfOf, rollCosts, rolled, dressed, shod, marked, roadAhead, toMark, hexOf } from "./stopplay.js";
import { boardOf, took, tonightTag } from "./tonight.js";
import { CHAIN, pointsText, multText, quietLeft, isHotWord, heldNow, KEPT, POP_WORDS } from "./chain.js";
import { hotBehind, HOT } from "./hothead.js";
import { raceView, RACE } from "./race.js";
import { relOf } from "./hothead.js";
import { climbView, climbShow, climbBehind, climbLine } from "./climb.js";
import { driveOff, settled, atOnce, stationRoads } from "./station.js";
import { lotOf, lotPlace, carsAt, donutsOf, standAt, SIGHTS } from "./lot.js";
import { ARRIVE, newArrival, arriveStep, shotAt, sightShot, eyeOf } from "./arrive.js";
import { newLotSound } from "./lotsound.js";
import { policeView, radarView, sirens, POLICE } from "./police.js";
import { RIVALS } from "../sim/rivals.js";
import { paceWord } from "./pace.js";
import { TEST_MULT } from "./unlocks.js";
import { CARS, hudSpeed, isRig } from "./cars.js";
import { racesGhost, newTape, dueAt, recordAt, packTape, ghostAt, ghostAlpha, gapOf, ghostRect, ghostLabel, GHOST_KEYS } from "./runghost.js";
import { paintCarCue } from "./carlook.js";
import { drawBeams, nightLayer } from "./beam.js";
import { withCues, drawHornCues } from "./hornCue.js";
import { DRAW_M } from "./three/beams.js";
import { timeOf, BEAM_STRENGTH, HAZE } from "./daynight.js";
import { drawRasterHud, drawRasterButton, drawRasterPips, drawRasterCard, NIGHT_SKIN } from "./nightraster/hud.js";
import { sixteenSkin } from "./sixteen/skin.js";
import { pixelWidth } from "./nightraster/pixelfont.js";
import { RASTER } from "./nightraster/palette.js";
import { newWeatherFx, stepWeatherFx, drawWeatherFx } from "./weatherfx.js";
import { skyAt, weatherOf } from "./conditions.js";
import { poseOn, layoutNamed, uOf, offLoop, sideSigns, CLASSIC, LAP } from "./sections.js";
import { boreAt } from "./places.js";
import { CARD, cardRect, roadLooks, buryLines, payText, payOf } from "./sideroads.js";
import { newStats, noteFrame, fullLines, drawStats, drawSheet, statsButton, statsLabel, sheetRect } from "./stats.js";
import { BUILD } from "../iso/perf.js";
import { pauseRect, pauseMenuRects, PAUSE_TITLE, PAUSE_KEYS, canPause, pauseHead } from "./pause.js";
import { drawPaused, drawCrashed, wantFont, newCoach, coachStep, coachLine, coachSpot, drawCoach } from "./menu/onroad.js";
import { throttleOf, soundRect, soundLabel, sirenOf, radarBeep } from "./sound.js";
import { carSound } from "./audio.js";
import { joltOf } from "./potholes.js";
import { DASH_SEES } from "./drivetrain.js";
import { lookOf, nextLook, LOOK_LABEL, lookPickRect, lookPickLabel, dashLensFor, dashBand, insideBody, shakeAt, stampLines, recOn, cockpitFor, cockpitShown } from "./dashcam.js";

const DPR_CAP = 2;
const AFTER_END = 600;                       // ms the drive keeps drawing after it ends [invented, the round's own]
const EDGE_PX = 10;   // the fog of war outside the view: dark, cool, grey, with a soft edge of EDGE_PX [invented, for Jay]
/* The fog's colour and strength at each time are daynight.js HAZE: darker than the ground of its own time, by day, at dusk and by night (slice 24, 27) [invented, for Jay]. */
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const AMBER = "#F2B84B";
/* The rival race's line and the ghost's readout, px from the top, are layout.js hudRows' `race` and `gap` (upright 180 and 150 as before, sideways up in the sky). */
const GHOST_OFF = 40;   // m off the loop a ghost from another road may be and still be drawn: farther, it is on a side road this lap does not have (sideroads.js), or has a little farther out (runghost.js `wide`), so it is not drawn till it is back; its line goes on
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/* THE FOLLOW MARK on the throttle (slice 21; MapRoad.jsx's own line): the sim's followTarget for the car ahead in the player's lane, none where there is a stop to make or nobody ahead. */
export const followFor = (me, world, ahead = aheadOf(me, world.course, world)) => (ahead.stop ? null : followTarget(me, headwayOf(me, world)));

export const standing = (course, signs) => signs.filter((s) => s.kind !== "do-not-enter" && pavedAt(course, s.at) !== true);
function gameScene(def, course = null) {   // `course`: an endless run's own roads. Its cars are the run's, set below, so a second world with fifteen seconds of traffic driven in it was built here only to be put aside (29 December: a third of the wait after Drive)
  const sc = course ? sceneFor(...sceneArgs(def), false, false, false, undefined, { loaded: loadMap(def.map()), world: { course, t: 0 }, me: null }) : sceneFor(...sceneArgs(def));
  if (!def.map().roads.every((r) => r.oneWay)) return sc;
  /* nor a sign that would stand on the pavement of another road, as the left one of a road beside the highway does */
  return { ...sc, junctions: sc.junctions.map((j) => ({ ...j, signs: standing(sc.world.course, j.signs) })) };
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
/* THE GHOST OF YOUR BEST RUN (runghost.js): `ghost` is this car's best run (unpacked), drawn while `ghostOn`; the switch on the pause screen and G flip it and onGhostOn keeps it. Every regular Endless run records its own path,
   handed to onEnd as `ghost` (packed), and Game.jsx keeps it when the run is the car's new best. */
/* THE 16-BIT LOOK (sixteen/, Jay's pick of 24 December): with `sixteen` as well as the low camera, everything Night Raster does on the canvas is done the same way in the look's own skin (`skin`), and the stage is told (`low.sixteen`). */
/* THE DASHCAM (dashcam.js): with `dash` as well as the low camera (and not Night Raster, which wins), the low camera is on the windshield, fixed to the car, the stage draws dashpost.js's picture, and the stamp is drawn at the top. */
export function runHighwayDrive({ canvas, gl = null, hs0, onEnd, low = false, raster = false, sixteen = false, dash = false, looks = false, onLooks = null, ghost = null, ghostOn = true, onGhostOn = null, statsOn = false, onStatsOn = null, coach = false, onStop = null, onLook = null, carry = null, makeStage = createStage, raf: schedule = requestAnimationFrame, cancel = cancelAnimationFrame, win = typeof window !== "undefined" ? window : null }) {
  const ctx = canvas.getContext("2d"), def = hs0.def, sc = gameScene(def, hs0.def.endless ? hs0.world.course : null), endless = !!def.endless, car = endless ? hs0.spec ?? CARS[hs0.car] ?? null : null;   // ENDLESS (slice 22) is this loop with its own tick, HUD and verdict
  /* `onLook(next, hs, carry)`: the pause menu's LOOK was pressed; this loop has stopped, and Game.jsx starts another on the same run, in the next look, with `carry` handed on: paused still, the ghost's tape so far. */
  if (sixteen) raster = true;   // it is drawn the raster's way: the small picture, the pixel HUD
  const small = !!(low && endless && car && (raster || dash));   // Night Raster and the dashcam draw the scene into a target of their own and lay it over the screen, so the screen itself needs no smoothed edges (they had none in the picture, and the phone paid for them)
  const stage = gl ? makeStage(gl, { smooth: !small }) : null, over = overlayContext(ctx);
  const cond = endless ? hs0.cond ?? null : null, wx = cond ? cond.weather : null;   // THE RUN'S CONDITIONS (conditions.js, endless.js newEndless): the real clock's and date's, or the player's lock; absent, the seed's own time as before
  const lowOn = !!(low && stage && endless && car), frames = [];   // `frames`: the last 90 frame times in ms (the counter)
  let counter = "";
  /* THE STATS (stats.js; Jay, 24 December), with the low camera: measured whether shown or not, so turning them on tells of the run so far; the end card is given them where they are shown. */
  let statsShown = !!statsOn; const stats = newStats();
  const flipStats = () => { statsShown = !statsShown; onStatsOn?.(statsShown); };
  const sheet = (size = { w: canvas.clientWidth, h: canvas.clientHeight }) => fullLines(stats, { look: LOOK_LABEL[lookNow], time: cond?.time, weather: cond?.weather, car: car?.name, w: Math.round(size.w), h: Math.round(size.h), scale: Math.round(((gl?.width ?? canvas.width) / size.w) * 100) / 100, build: BUILD });
  if (lowOn) { const tell = onEnd; onEnd = (v, run) => tell(statsShown ? { ...v, stats: sheet() } : v, run); }
  const nrOn = lowOn && !!raster;
  const sixOn = nrOn && !!sixteen, skin = sixOn ? sixteenSkin(car) : NIGHT_SKIN, SH = skin.H;   // the raster looks' colours, boxes and letters; the 16-bit look has a dashboard for each region's cars
  const dashOn = lowOn && !!dash && !nrOn;
  const lookNow = lookOf(nrOn && !sixOn, dashOn, sixOn);
  const bandOf = (size) => (dashOn ? dashBand(size.w, size.h) : null);   // upright, the dashcam's picture is a band across the middle (dashcam.js)
  const lensOf = (size) => (dashOn ? dashLensFor(hs0.car, size.w, bandOf(size)?.h ?? size.h) : lowCamFor(hs0.car));   // the dashcam's fov follows the picture's shape
  const hazeIn = (w, v) => (dashOn ? fogFor(hs0.car, lensOf({ w: 1, h: 1 }), w, car, v) : lowFog(hs0.car, w, car, v));   // the same haze on the road, measured through the lens that sees it (lowcam.js); `v`: past the car's top it starts farther out
  const sound = endless ? carSound(car) : null;   // the make's engine and horn (sound.js, audio.js); the sound button is on the pause screen and M mutes
  const time = cond ? cond.time : timeOf(def.seed), strength = BEAM_STRENGTH[time], fog = HAZE[time];   // the drive's own draw of day or night (daynight.js), or the run's conditions' time
  if (hs0.potholes) sc.potholes = hs0.potholes;
  if (hs0.workZones) sc.workZones = hs0.workZones;   // WORK ZONES (sections.js ZONES): the stage draws their closed lane, barrels and signs   // POTHOLES (potholes.js): only a run with the low camera has them, and the stage draws them
  if (lowOn && hs0.lay?.places) { sc.lay = hs0.lay; sc.tall = isRig(hs0.car); }   // THE PLACES (places.js; three/places.js): only where the low camera looks along the road; `tall`: the truck's camera is higher than a bridge
  /* how far the car is inside a tunnel (places.js tunnelsFor), 0 to 1: its sound echoes and no rain or snow falls on it */
  const insideNow = () => { if (!sc.lay?.tunnels?.length || sc.tall) return 0; const p = driverPose(hs.me, hs.world.course), m = boreAt(sc.lay.tunnels, uOf(p.x, p.y), LAP).m; return Math.max(0, Math.min(1, (m + 2) / 8)); };
  if (hs0.lay?.sides) { sc.sideSigns = sideSigns(hs0.lay); sc.roadLooks = roadLooks(hs0.lay); if (sc.roads) sc.roads = buryLines(sc.roads, hs0.lay); }   // THE SIDE ROADS' BIG SIGNS (sideroads.js)
  if (stage) { stage.setScene(sc); stage.setTime(cond ?? time); }
  const fx = cond ? newWeatherFx(cond.weather, def.seed) : null;   // falling snow or rain over the picture (weatherfx.js); none in clear weather or fog
  /* WEATHER THAT CHANGES DURING THE RUN (conditions.js skyPlan, endless.js skyTick): each weather's own flakes or drops, made the first time it comes, faded across a change; the haze moves from the one to the other; the
     stage's look is the weather that is the more (skyAt `now`), and its sky and road are mixed part way through a change (three/stage.js setWeather). */
  const fxs = new Map(cond ? [[cond.weather, fx]] : []), fxOf = (w) => { if (!fxs.has(w)) fxs.set(w, newWeatherFx(w, def.seed)); return fxs.get(w); };
  const mixFog = (a, b, f) => ({ near: a.near + (b.near - a.near) * f, far: a.far + (b.far - a.far) * f });
  let lookWx = wx;
  let tickN = 0, hornQ = false, hs = hs0, owed = 0, lastAt = 0, handle = 0, endAt = null, watchAt = null, hotWarn = null, icons = null, leave = null, stopped = false, chase = null, hzCanvas = null, mem = new Map(), cueDone = new Map();
  /* `watchAt`: when the watch after a crash began (watch.js), the frame clock; `leave`: the button that ends it, "again" or "score". */
  sc.world = hs.world; sc.me = hs.me;
  const body = newBody(), ctl = controls({ trackOf: throttleTrack }), held = new Set(), btnIds = new Set(), glance = newGlance(), free = newFree();   // `glance`: look left, right and back (glance.js), the low camera only; `free`: the finger's turn of the camera in the watch (freelook.js)
  const taping = racesGhost(hs0), tape = taping ? carry?.tape ?? newTape() : null, best = taping ? ghost : null, bestLay = best?.winds && best.road != null ? (best.road === hs0.lay?.seed ? hs0.lay : layoutNamed(best.road)) : CLASSIC;   // no ghost for the truck or a test drive (runghost.js)
  let ghostShown = !!ghostOn;
  if (tape && !carry?.tape) recordAt(tape, 0, driverPose(hs0.me, hs0.world.course), 0);
  const taped = () => (tape ? packTape(tape, hs0.car, hs.score ?? 0, hs0.lay?.seed ?? null, !!hs0.lay?.winds?.length, !!hs0.lay?.sides) : null);
  const flipGhost = () => { ghostShown = !ghostShown; onGhostOn?.(ghostShown); };
  wantFont(win?.document);
  let taught = endless && coach ? newCoach() : null;   // a new player's first run says its controls (menu/onroad.js)
  let looksOn = !!looks;   // the look buttons shown (glance.js THE TOGGLE): hidden unless the player turned them on; kept by Game.jsx through onLooks
  let paused = false, pauseLeave = null, askedFull = false;   // PAUSE (pause.js): nothing is stepped while `paused`; `pauseLeave` is the menu's RESTART or QUIT, taken on the next frame
  /* AT THE PUMPS (station.js): the run stands still and only its picture is drawn; the page is told what was banked, how to drive on and how to end the night there. */
  let atPumps = false; const pumps = () => !!hs.stop && hs.stop.phase === "at";
  const endWith = (why, more = {}) => ({ endless: true, ...(hs.climb ? { climb: hs.climb.met } : {}), ...(hs.stop ? { stop: settled(hs) } : {}), why, m: hs.dist, wave: hs.wave, score: hs.score ?? 0, bestMult: hs.chain?.best ?? 1, ...more });
  /* THE TRAVEL CENTERS (lot.js) of this lap, and their own clock, which runs while the run stands at the pumps; `tour`: the camera of an arrival and of the look round after it (arrive.js) */
  const lots = lowOn ? stationRoads(hs0.lay).map((id) => sc.roads.map((r) => r.road ?? r).find((r) => String(r.id) === id)).filter(Boolean).map(lotOf) : [], lotSound = lots.length ? newLotSound() : null; let lotT = 0, tour = newArrival(), cine = false, cineD = 0;
  const lotNear = (x, y) => { let near = null, best = 560; for (const l of lots) { const c = l.mid ??= l.spot(590, 45), d = Math.hypot(c.x - x, c.y - y); if (d < best) { best = d; near = l; } } return near; };
  const skipIn = () => { if (hs.stop?.phase !== "in" || cineD < ARRIVE.FROM || paused) return false; hs = atOnce(hs); return true; };   // a tap while it pulls in: straight to the pumps
  const goOn = () => { if (!atPumps || stopped) return; hs = driveOff(hs); atPumps = false; act = null; tour = newArrival(); free.yaw = free.rise = 0; chase = null; owed = 0; lastAt = 0; held.clear(); };
  /* WHAT THE PLAYER IS DOING THERE (stopplay.js): `act` { kind: "row", i, at } the show car looked at and when it was last revved; { kind: "pit", T, C, hold, onTurn } their turn at the donuts, `off` when it ended; { kind: "bay" } the car stood in the bay. */
  let act = null; const offers = () => boardOf(hs, roadAhead(hs).at(-1)?.d ?? 6000), till = () => ({ board: offers(), take: hs.perks?.take?.kind ?? null, paid: hs.stop?.paid ?? null, banked: hs.stop?.banked ?? 0, did: hs.stop?.did ?? {}, perks: hs.perks ?? {}, looks: hs.looks ?? {}, tires: hs.spec?.tires ?? "all", mark: hs.mark?.i ?? null, shelf: shelfOf(hs), roll: rollCosts(hs), ahead: roadAhead(hs) }), does = (f) => { if (atPumps && !stopped) hs = f(hs); return till(); }, turnTo = (s, a = null) => { act = a; tour.sight = s; tour.since = 0; free.yaw = free.rise = 0; };
  const atMontes = {
    till, take: (kind) => does((s) => took(s, kind, offers())), look: (i) => turnTo(i, SIGHTS[i]?.id === "bay" ? { kind: "bay" } : null), roll: () => does(rolled), dress: (kind, id) => does((s) => dressed(s, kind, id)), shoe: (t) => does((s) => shod(s, t)), mark: (i) => does((s) => marked(s, i)), fill: (level) => does((s) => filled(s, level)), buy: (id) => does((s) => bought(s, id)), call: (i) => does((s) => called(s, i)),
    show: (i) => turnTo(showAt(i), { kind: "row", i, at: null }), rev: () => { if (act?.kind === "row") act.at = lotT; },
    turn: (onTurn) => { if (!hs.stop?.did?.pit) turnTo(SIGHTS.findIndex((x) => x.id === "pit"), { kind: "pit", T: newTurn(), C: newPitClock(), hold: false, off: null, onTurn }); }, hold: (on) => { if (act?.kind === "pit") act.hold = on; },
  };
  const paintNow = () => (hs.looks?.paint ? hexOf("paint", hs.looks.paint) : car.colour);   // the bay's paint, for the night
  const nightOver = () => { if (stopped) return; stop(); onEnd(endWith("night"), { tape: null, def, ghost: null }); };
  if (carry?.paused) paused = true;   // the look was changed from the pause screen: still paused in the new one
  const pauseNow = () => { if (atPumps || paused || stopped || !canPause(endless, hs.end, watchAt != null)) return; paused = true; held.clear(); hornQ = false; };   // a key held at the pause is let go, so the car does not run on at the resume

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
    if (paused) { btnIds.add(q.id); if (lowOn && onLook && inRect(lookPickRect(size), q.x, q.y)) { stop(); onLook(nextLook(lookNow), hs, { paused: true, tape }); return; } if (sound && inRect(soundRect(size), q.x, q.y)) { sound.toggleMute(); return; } if (taping && inRect(ghostRect(size), q.x, q.y)) { flipGhost(); return; } if (lowOn && inRect(statsButton(size), q.x, q.y)) { flipStats(); return; } const m = pauseMenuRects(size).find((r) => inRect(r, q.x, q.y)); if (m) { if (m.kind === "resume") paused = false; else pauseLeave = m.kind; } return; }
    /* THE WATCH (watch.js): AGAIN and SCORE take a tap once armed; anywhere else a finger turns the camera (freelook.js); the look buttons and their toggle are not there. */
    if (watchAt != null) {
      const w = watchRects(size).find((r) => inRect(r, q.x, q.y));
      if (w) { if (performance.now() - watchAt >= WATCH.armMs) leave = w.kind; return; }
      if (lowOn) freeGrab(free, q.id, q.x, q.y);
      return;
    }
    if (atPumps) { if (lowOn) freeGrab(free, q.id, q.x, q.y); return; }   // at the pumps a finger looks round (arrive.js)
    if (hs.end) return;
    if (hs.stop?.phase === "in" && !(canPause(endless, hs.end, false) && inRect(pauseRect(size), q.x, q.y)) && skipIn()) { btnIds.add(q.id); return; }
    if (!askedFull && wantsFullscreen(size, win?.document)) { askedFull = true; win.document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {}); }   // sideways, the whole screen (layout.js), once a run
    if (canPause(endless, hs.end, false) && inRect(pauseRect(size), q.x, q.y)) { btnIds.add(q.id); pauseNow(); return; }
    if (endless && inRect(hornRect(size), q.x, q.y)) { btnIds.add(q.id); hornQ = true; return; }
    if (lowOn && inRect(lookToggleRect(), q.x, q.y)) { btnIds.add(q.id); looksOn = !looksOn; onLooks?.(looksOn); return; }   // THE TOGGLE (glance.js)
    const lk = lowOn ? shownLooks(size, looksOn).find((r) => inRect(r, q.x, q.y)) : null;
    if (lk) { btnIds.add(q.id); lookPress(glance, q.id, lk.kind, performance.now()); return; }
    const b = signalRects(size).find((r) => inRect(r, q.x, q.y));
    if (b) { btnIds.add(q.id); ctl.signal(b.kind); return; }
    ctl.pointer("down", q.id, q.x, q.y, size, performance.now());
  };
  const onMove = (e) => { if (stopped || paused || btnIds.has(e.pointerId)) return; const q = local(e); if (freeHolding(free, q.id)) { freeDrag(free, q.id, q.x, q.y); return; } ctl.pointer("move", q.id, q.x, q.y, { w: canvas.clientWidth, h: canvas.clientHeight }, performance.now()); };
  // The map screen's corner signal zones are not used here (Jay, 3 December: the buttons only), so a tap in a top corner leaves the indicator as it was.
  const onUp = (e) => { if (freeHolding(free, e.pointerId)) { freeLetGo(free, e.pointerId); return; } if (btnIds.delete(e.pointerId)) { lookRelease(glance, e.pointerId, performance.now()); return; } const q = local(e), before = ctl.state.signal; ctl.pointer("up", q.id, q.x, q.y, { w: canvas.clientWidth, h: canvas.clientHeight }, performance.now()); ctl.state.signal = before; };
  const onKey = (e) => {
    if (stopped) return;
    if (e.type === "keyup") { held.delete(e.key); if (LOOK_KEYS[e.key]) lookRelease(glance, `key:${e.key}`, performance.now()); return; }
    if (e.repeat) return;
    if (sound && (e.key === "m" || e.key === "M")) { sound.toggleMute(); e.preventDefault(); return; }
    if (taping && GHOST_KEYS.includes(e.key)) { flipGhost(); e.preventDefault(); return; }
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
    stopped = true; cancel(handle); stage?.dispose(); sound?.dispose(); lotSound?.dispose();
    canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp);
    win?.removeEventListener("keydown", onKey); win?.removeEventListener("keyup", onKey);
    win?.document?.removeEventListener?.("visibilitychange", onHide);
  };

  const tick = (now) => {
    if (stopped) return;
    const size = fit(); size.mirror = mirrorShown(lowOn, watchAt != null);   // THE REAR-VIEW MIRROR (mirror.js): read by layout.js hudRows sideways
    const w0 = performance.now();
    const dt = paused ? 0 : lastAt ? Math.min(0.25, Math.max(0, (now - lastAt) / 1000)) : 0;
    const raw = lastAt ? now - lastAt : 0;
    lastAt = now;
    if (lowOn && raw > 0) { frames.push(raw); if (frames.length > 90) frames.shift(); if (frames.length >= 10 && (tickN++ % 15) === 0) { const q = frames.slice().sort((a, b) => a - b); counter = `${q[Math.floor(q.length / 2)].toFixed(1)} ms median · ${q[Math.floor(q.length * 0.9)].toFixed(1)} ms p90 · ${dashOn ? "dashcam" : "low cam"}`; } }
    if (held.size) ctl.keys(held, dt);
    owed += dt;
    const sp0 = performance.now();
    const watching = watchAt != null;
    for (let steps = 0; !paused && (!hs.end || watching) && pageMore(owed, steps, performance.now() - sp0); steps++) {
      owed -= DT;
      if (watching) { hs = enTick(hs, HANDS_OFF); continue; }   // after the crash the world goes on with the player's hands off (watch.js); the score is already settled
      const sent = ctl.state.signal;
      const bot = win?.__bot?.(hs); if (bot) { ctl.state.slider = bot.slider; ctl.state.steer = bot.steer; }
      hs = (endless ? enTick : hwTick)(hs, { steer: ctl.state.steer, slider: ctl.state.slider, signal: sent, ...(hornQ ? { horn: true } : {}) });
      if (win && hs.climb) { const pl = hs.world.actors.find((a) => a.player); win.__see = { race: hs.climb.now?.name ?? null, d: cineD, lots: lots.length, stop: hs.stop?.phase ?? null, banks: hs.stop?.n, gas: toGas(hs), sec: hs.sec, card: sideCard(hs)?.rows?.length ?? 0, kd: hs.me.s, t: hs.world.t - hs.t0, v: Math.round(hs.me.v * 3.6), end: hs.end?.why ?? null, view: climbView(hs.climb, hs.world, hs.dist), show: hs.climb.show, age: hs.climb.show ? hs.world.t - hs.climb.show.t : 0, behind: climbBehind(hs.world), near: hs.world.actors.filter((a) => a.climb).map((a) => { const r = relOf(hs.world, pl, a); return { g: a.climb.g, y: r.along, x: r.across }; }) }; } hornQ = false;   // a horn press is one tick's input
      if (sent && !hs.me.signal) ctl.state.signal = null;   // a lane change cancels the stalk, as a car's does
      if (tape && dueAt(tape, hs.world.t - hs.t0)) recordAt(tape, hs.world.t - hs.t0, driverPose(hs.me, hs.world.course), hs.dist);
      if (hs.end && endAt == null) { endAt = now; if (endless && watched(hs.end)) watchAt = now; }
    }
    if (pumps() && !atPumps) { atPumps = true; held.clear(); if (onStop) onStop({ banked: hs.stop.banked, got: hs.stop.got, n: hs.stop.n }, { go: goOn, end: nightOver, ...atMontes }); else goOn(); }
    owed = hs.end && watchAt == null ? 0 : pageLeft(owed);
    const inside = insideNow();
    sound?.frame({ v: hs.me.v ?? 0, throttle: hs.end ? 0 : throttleOf(ctl.state.slider), honkAt: hs.me.honkAt ?? null, bumpAt: hs.holes?.at ?? null, paused: paused || atPumps, ended: !!hs.end, dt: raw / 1000, inside, siren: hs.police && !atPumps ? sirenOf(sirens(hs.world)[0]?.d) : null, radar: hs.police && !atPumps ? radarBeep(radarView(hs.police, hs.world)) : null });
    lotT += dt;
    sc.world = hs.world; sc.me = hs.me;
    if (endAt != null && (watchAt == null ? now - endAt >= AFTER_END : leave != null)) { stop(); onEnd(endless ? endWith(hs.end.why, leave === "again" ? { again: true } : {}) : highwayVerdict(hs), { tape: null, def, ghost: taped() }); return; }
    /* RESTART and QUIT from the pause menu (pause.js): the run so far ends as a crash's would, RESTART straight into a fresh run (Game.jsx's AGAIN), QUIT to the end card. */
    if (pauseLeave) { stop(); onEnd(endWith("quit", pauseLeave === "restart" ? { again: true } : {}), { tape: null, def, ghost: taped() }); return; }

    const me = hs.me, world = hs.world, t = world.t + owed;
    let all = actorsOf(withGameBody(sc), owed, body).map((a) => (a.player && car ? { ...a, colour: paintNow(), shape: car.lead, tier: car.tier, carId: car.id, ...(car.ups ? { ups: car.ups } : {}), ...(car.exhaust ? { exhaust: car.exhaust } : {}), ...(endless && watched(hs.end) ? { wrecked: true } : {}) } : a.name ? { ...a, name: undefined } : a));   // the chosen car's own paint (cars.js), in both looks, and its id for its Blender model (three/actors.js carModelIdOf); after a crash it is `wrecked`, so its parts come off (three/actors.js breakCar)
    if (hs.me.body) all = withRigDrawn(all, hs.me, owed, hs.world.course);   // slice 34: the rig's tractor and trailer (rigdraw.js)
    const shown0 = carriedPlayer(me, owed), p = driverPose(shown0, world.course);   // the camera follows the way the car travels, so a tail that steps out (drivetrain.js) is seen to
    /* THE GHOST (runghost.js): where the best run was at this moment of its own run, as a see-through copy of the car, fading as it overlaps the player's own; gone once the run has ended. Never in the world. */
    const gRaw = best && ghostShown && !hs.end ? ghostAt(best, t - hs.t0) : null, gAt0 = gRaw && hs.sections && ((best.road ?? null) !== (hs.lay?.seed ?? null) || !best.wide) && offLoop(gRaw.x, gRaw.y, bestLay) > GHOST_OFF ? null : gRaw, mineA = gAt0 ? all.find((a) => a.player) : null;
    /* THE GHOST IS SET ON THIS ROAD'S OWN HEIGHT where it is: its path is where it drove, but a ghost from another road (sections.js layoutOf: a different road every run), or from this one before its
       hills changed (the climbs, 23 December), would float or sink where the height differs; and through a forest one road winds where the other does not (places.js), so it keeps its lane there (poseOn). On a side road
       of this same road it keeps the height it drove at */
    const gAt = gAt0 && hs.sections && offLoop(gAt0.x, gAt0.y, bestLay) <= GHOST_OFF ? poseOn(gAt0, bestLay, hs.lay ?? CLASSIC) : gAt0;
    const ghostA = gAt ? { id: "best-ghost", kind: "car", x: gAt.x, y: gAt.y, z: gAt.z, heading: gAt.heading, colour: car.colour, shape: car.lead, tier: car.tier, carId: car.id, ...(mineA?.length ? { length: mineA.length, width: mineA.width } : {}), runGhost: { alpha: ghostAlpha(Math.hypot(gAt.x - p.x, gAt.y - p.y)) } } : null;
    const byId = new Map(world.actors.map((a) => [a.id, a])), water = endless ? weatherOf(hs.wx ?? hs.cond?.weather ?? null).water : 0, tracks = endless && (world.bare || water > 0) ? { world, poses: all, under: (q) => trackUnder(world, byId.get(q.id), water) } : null;   // whose wheels leave marks in the snow, and how packed it is under them (three/snowtracks.js)
    const vs = lowOn ? { live: all, poly: null, ghosts: [], mem } : viewStep(mem, eyeAt(p, me), all, t, (id) => { const a = byId.get(id); return a && a.route != null ? { k: a.k ?? 0, route: a.route, s: a.s, v: a.v ?? 0 } : null; });
    mem = vs.mem;
    const shown = vs.live, shownC = withCues(shown, world, byId, cueDone), allC = withCues(all, world, byId, cueDone);   // slice 35: the horn's answer on the poses that have one (hornCue.js)
    chase = chase ? chaseStep(chase, { ...p, ...(me.slide ? { heading: me.slide.h0 } : shown0.slip ? { heading: p.heading - (shown0.slip * 180) / Math.PI } : {}), v: me.v }, dt, { rotate: true }) : newChase({ x: p.x, y: p.y, z: p.z ?? 0 }, p.heading);   // a wreck that spins (sim/wreck.js): the camera keeps the way the car pointed when it hit
    const k0 = zoomFor(size.w, size.h, chase.lead, 0.55, 30), k = endless ? endlessZoom(size.w, size.h, chase.lead, k0, me.v, car ? viewPast(hs0.car, car, me.v) : undefined) : speedZoom(k0, me.v, zoomFor(1e6, size.h, chase.lead, 0.55, 30)), cam = { x: chase.x, y: chase.y, z: chase.z, rot: chase.rot };
    if (stage) ctx.clearRect(0, 0, size.w, size.h);
    const view = viewOf(k, { ...cam, id: null }, cam.rot, size);
    const frameScene = { roads: sc.roads, terrain: sc.terrain, cam: { ...cam, id: null }, rot: cam.rot, k, tilt: false, actors: shown, groundAt: sc.ground, junctions: sc.junctions, sidewalks: sc.sidewalks, stops: sc.stops, props: sc.props, t, lights: world.lights };
    const lens0 = lowOn && watchAt != null ? freeLens(watchLens(lensOf(size), (now - watchAt) / 1000), free) : lensOf(size), gl8 = lowOn ? stepGlance(glance, dt, now, lens0) : null;   // a glance turns the low camera round the car (glance.js): the picture only; in the watch it also rises and pulls back (watch.js)
    const sk = hs.sky ? skyAt(hs.sky, t - hs.t0) : null;   // the weather now, where it changes during the run
    if (sk && stage && sk.now !== lookWx) { lookWx = sk.now; stage.setTime({ ...cond, weather: sk.now }); }
    if (sk && stage) stage.setWeather?.(sk);
    const fogIn = (fn) => (sk && sk.f < 1 ? mixFog(fn(sk.from), fn(sk.to), sk.f) : fn(sk ? sk.to : wx));
    const hazeNow = lowOn ? fogIn((w) => hazeIn(w, me.v ?? 0)) : null;
    const fogNow = lowOn && watchAt != null ? fogIn((w) => fogFor(hs0.car, glanceLens(lens0, gl8.back), w, car, me.v ?? 0)) : hazeNow;   // in the watch the haze stays where it is on the road (lowcam.js fogFor)
    /* A POTHOLE'S JOLT (potholes.js joltOf): the car drops and bounces back, and the camera, riding on it, half as much */
    const jz = lowOn && hs.holes?.at != null ? joltOf(t - hs.holes.at, hs.holes.wheels) : 0, allJ0 = jz ? allC.map((a) => (a.player ? { ...a, z: (a.z ?? 0) + jz } : a)) : allC;
    /* THE DASHCAM (dashcam.js): fixed to the car, it turns with the car's own heading (`mount`: that less the chase camera's eased one) and rides the jolt whole, with a small shake; until the crash's watch, whose camera
       rises out as the low camera's does. The player's own car is not drawn while the camera stands inside it. */
    const lensNow = lowOn ? glanceLens(lens0, gl8.back) : null, mount = dashOn && watchAt == null ? ((((p.heading - (UP_HEADING - chase.rot)) % 360) + 540) % 360) - 180 : 0;
    const swing = dashOn && watchAt == null ? ((1 - DASH_SEES) * (shown0.slip ?? 0) * 180) / Math.PI : 0;   // the part of a stepped-out tail the dashcam leaves out (drivetrain.js DASH_SEES)
    const camDz = dashOn ? jz + (watchAt == null && !paused ? shakeAt(t, me.v ?? 0) : 0) : jz * 0.5;
    const allJ = dashOn && insideBody(hs0.car, lensNow) ? allJ0.filter((a) => !a.player) : allJ0;
    const cockpit = dashOn && cockpitShown(hs0.car, lensNow, gl8.yaw, watchAt != null) ? cockpitFor(hs0.car, lensNow, paintNow()) : null;   // the cockpit in the car's place, looking ahead from the seat (three/cockpit.js)
    /* THE TRAVEL CENTER: its cars among the frame's own; and pulling in or parked, its camera in the chase camera's place (arrive.js) */
    const lot = lots.length ? lotNear(p.x, p.y) : null, here = hs.stop?.phase && lot && !hs.end ? lot : null, doing = here && atPumps ? act : null;
    if (doing?.kind === "pit" && !doing.off) {
      doing.T = turnStep(doing.T, doing.hold, dt); clockStep(doing.C, lotT, dt, doing.T.done ? 0 : 0.55 + 0.75 * doing.T.rev); doing.onTurn({ ...doing.T, band: bandAt(doing.T.t), wide: wideAt(doing.T.warm), good: inBand(doing.T) }, null);
      if (doing.T.done) { doing.off = lotT; does((s) => turned(s, doing.T)); doing.onTurn(doing.T, till()); }
    }
    const pit = doing?.kind === "pit" ? { at: (q) => clockAt(doing.C, q) + 1.5, off: doing.off } : null, rev = doing?.kind === "row" ? { i: doing.i, k: doing.at == null ? 0 : blipAt(lotT - doing.at) } : null;
    const lotCars = lot ? carsAt(lot, lotT, { pit, rev }) : null, q0 = pit ? donutsOf(pit, lotT) : null; if (q0 && !doing.off) tour.sight = turnShot(q0.d, q0.e);
    const stood = q0 ? { ...standAt(here, q0), body: { roll: 0.06 * q0.dir * q0.go, pitch: 0, pivot: 0.35 } } : doing?.kind === "bay" ? standAt(here, BAY_CAR) : null, out = stood ? (list) => list.map((a) => (a.player ? { ...a, ...stood } : a)) : (list) => list;   // the player's own car, where they have taken it
    let eye = null; cine = false;
    if (here) {
      const m = lotPlace(here, p); cineD = m.d; const first = hs.stop.n <= 1;
      if (atPumps) { tour.since += dt; arriveStep(tour, sightShot(tour.sight, (free.yaw * Math.PI) / 180 + (free.yaw || free.rise ? 0 : tour.since * ARRIVE.DRIFT), free.rise), dt); } else if (m.d > ARRIVE.FROM) arriveStep(tour, shotAt(tour.q ? m.d + (hs.me.v ?? 0) / ARRIVE.EASE : m.d, m.e, first), dt);
      if (tour.q) { eye = eyeOf(here, tour.q, size.h > size.w, atPumps); cine = !atPumps && first && m.d > ARRIVE.FROM + 12; }
    } else cineD = 0;
    lotSound?.frame(lot, lotT, eye ? { x: eye.x, y: eye.y } : p, raw / 1000, paused || !!hs.end, pit && !doing.off ? { id: hs0.car, k: doing.T.rev, pit: true } : rev ? { id: SHOWN[rev.i].id, k: rev.k } : null);
    if (eye) size.mirror = false;
    const camAt = eye && atPumps && tour.sight ? { x: eye.ox, y: eye.oy, z: eye.tz } : { x: p.x, y: p.y, z: (p.z ?? 0) + camDz };   // what the picture is about: the lights and the near things are set round it
    const mineNow = hs.looks?.glow && !hs.end ? out(allJ0).find((a) => a.player) : null, glow = mineNow ? { x: mineNow.x, y: mineNow.y, z: mineNow.z, heading: mineNow.heading, hex: hexOf("glow", hs.looks.glow) } : null;   // the light under the car (three/underglow.js)
    if (lowOn) stage.frame({ size, k, cam: camAt, rot: cam.rot, offset: null, actors: [...(eye ? out(allJ0) : allJ), ...(lotCars ?? [])], lotT, pit, glow, fill: doing?.kind === "bay" ? BAY_CAR.fill : 0, t, lights: world.lights, beams: { world, poses: out(all), strength, reach: Math.min(DRAW_M, hazeNow.far) }, low: { heading: eye ? (Math.atan2(eye.ty - eye.y, eye.tx - eye.x) * 180) / Math.PI : UP_HEADING - chase.rot + gl8.yaw + free.yaw + mount - swing, fogNear: fogNow.near, fogFar: fogNow.far, ...(eye ? { eye } : {}), raster: nrOn, dash: dashOn, band: bandOf(size), cockpit: eye ? null : cockpit, lens: glanceLens(lens0, gl8.back), sixteen: sixOn, steer: Math.max(-1, Math.min(1, ctl.state.steer || 0)) }, ghost: ghostA, tracks, mirror: size.mirror ? { rect: mirrorRect(size), fog: { near: hazeNow.near, far: hazeNow.far }, ...mirrorView({ x: p.x, y: p.y, z: (p.z ?? 0) + jz * 0.5 + (stage.world?.bank?.lift(p.x, p.y) ?? 0), heading: p.heading }, stage.world?.land ? stage.world.groundAt : null, !!hs.me.body) } : null });   // `mirror`: the rear-view mirror (mirror.js; hs.me.body is the truck's). The car's own place, not the chase camera's lead; no overlays. EVERY actor, not the view cone's: the cone stops at VIEW_RANGE 300 m, nearer than the haze's end for 9 of the 15 cars, so cars popped in through thin haze; in perspective the depth buffer hides what is behind a truck and the fog what is far (slice 30 review)
    else if (stage) { stage.frame({ size, k, cam, rot: cam.rot, offset: null, actors: shownC, t, lights: world.lights, beams: { world, poses: all, strength, only: new Set(shown.map((a) => a.id)) }, ghost: ghostA, tracks }); drawOverlays(over, size, frameScene); }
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

    /* THE GHOST in the plain 2D look: its footprint, pale and see-through (the 3D look draws the car itself, three/actors.js). */
    if (ghostA && !stage) {
      poly(ctx, footprintOf(ghostA));
      ctx.fillStyle = `rgba(191,228,255,${ghostA.runGhost.alpha.toFixed(3)})`; ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, ghostA.runGhost.alpha * 2).toFixed(3)})`; ctx.lineWidth = 1.5; ctx.stroke();
    }

    /* THE WEATHER (weatherfx.js): over the picture, under the HUD; in Night Raster on the look's own pixel grid. */
    const band = bandOf(size);
    if ((fx || sk) && band) { ctx.save(); ctx.beginPath(); ctx.rect(0, band.y, size.w, band.h); ctx.clip(); }   // upright, the dashcam's rain and snow fall only in its picture
    const fxPx = nrOn ? Math.max(2, Math.round(Math.min(size.w, size.h) / RASTER.shortSide)) : 0;
    const dry = 1 - insideNow();   // no snow or rain falls inside a tunnel
    if (sk) for (const [w, amount] of sk.f < 1 ? [[sk.from, 1 - sk.f], [sk.to, sk.f]] : [[sk.to, 1]]) { const f = fxOf(w); if (f) { stepWeatherFx(f, paused ? 0 : dt, me.v ?? 0); drawWeatherFx(ctx, f, size, { low: lowOn, px: fxPx, v: me.v ?? 0, amount: amount * dry }); } }
    else if (fx) { stepWeatherFx(fx, paused ? 0 : dt, me.v ?? 0); drawWeatherFx(ctx, fx, size, { low: lowOn, px: fxPx, v: me.v ?? 0, amount: dry }); }
    if ((fx || sk) && band) ctx.restore();
    /* THE DASHCAM'S STAMP (dashcam.js stampLines): the device's date and time, the speed and a blinking REC, white on a dark outline at the top of the picture: between the look toggle and PAUSE, or upright inside the band's top. */
    if (dashOn) {
      const under = !band && size.mirror, sy = band ? band.y + 8 : under ? MIRROR.y + MIRROR.h + 10 : 12;   // `under`: held sideways the mirror (mirror.js) has the stamp's old place, so it stands under it, on one line to leave the road its room
      const [l1, l2] = under ? [null, stampLines(new Date(), (me.v ?? 0) * 3.6).join("  ")] : stampLines(new Date(), (me.v ?? 0) * 3.6), y2 = under ? sy : sy + 18, mono = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Roboto Mono', monospace";
      ctx.font = `700 12px ${mono}`; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.fillStyle = "rgba(255,255,255,0.92)";
      if (l1) { ctx.strokeText(l1, size.w / 2, sy); ctx.fillText(l1, size.w / 2, sy); }
      ctx.strokeText(l2, size.w / 2 + 14, y2); ctx.fillText(l2, size.w / 2 + 14, y2);
      const lw = ctx.measureText(l2).width;
      ctx.textAlign = "right"; ctx.fillStyle = "#ff3b30"; ctx.strokeText("REC", size.w / 2 + 14 - lw / 2 - 8, y2); ctx.fillText("REC", size.w / 2 + 14 - lw / 2 - 8, y2);
      if (recOn(now)) { ctx.beginPath(); ctx.arc(size.w / 2 + 14 - lw / 2 - 8 - ctx.measureText("REC").width - 9, y2 + 6.5, 4.5, 0, Math.PI * 2); ctx.fill(); }
    }
    /* THE FIRST ARRIVAL has the screen to itself: the name across it, and nothing else (arrive.js) */
    if (cine && !paused) { drawArrival(ctx, size, cineD, nrOn ? skin : null); noteFrame(stats, raw, performance.now() - w0); handle = schedule(tick); return; }
    /* THE HUD, on the canvas. */
    if (size.mirror) { const mr = mirrorRect(size); ctx.strokeStyle = nrOn ? SH.border : "rgba(20,22,26,0.9)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(mr.x - 2, mr.y - 2, mr.w + 4, mr.h + 4, 8); ctx.stroke(); ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(mr.x + mr.w / 2 - 3, 0, 6, mr.y - 2); }   // the mirror's frame and its stem (mirror.js); the glass is the 3D canvas under this one
    if (lowOn && statsShown && !paused && watchAt == null) drawStats(ctx, size, stats, { raster: nrOn, font: FONT, ...(nrOn ? skin : {}), box: sixOn ? skin.box : null });
    if (lowOn && counter && !statsShown && counterShown(size, paused)) { ctx.font = `600 12px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "top"; const cw = ctx.measureText(counter).width + 12; ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.fillRect(8, 54, cw, 20); ctx.fillStyle = "rgba(230,232,236,0.9)"; ctx.fillText(counter, 14, 58); }   // under the look toggle (glance.js)
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    /* ENDLESS draws its SCORE here, on the canvas (slice 31): points with a thousands separator, the km beneath it, smaller; the wave on the right; and on the left, with a chain live, the multiplier with a thin bar that drains over the
       quiet stretch, and the word of the last link for a second. Nothing is React state. Without a chain nothing is drawn at the left. */
    const roadPay = endless && payOf(hs.sec, hs.lay) !== 1 ? payText(metresOf(hs, payOf(hs.sec, hs.lay, hs.taken), true)) : null;   // on a side road, what it pays, beside the km
    const markIn = endless ? toMark(hs) : null, gasIn = markIn ?? (endless ? toGas(hs) : null);   // m to the next gas station's exit (station.js), in the km's place on a run that has them
    if (endless && nrOn) {
      const ch = hs.chain ?? { links: 0, mult: 1 };
      drawRasterHud(ctx, size, { pace: paceWord(hs.paceNow), paceFlat: !!hs.paceNow?.flat, score: hs.score ?? 0, km: kmOf(hs.dist), gas: gasIn, exit: markIn != null, wave: hs.wave, tag: tonightTag(hs), kmh: watchAt != null ? null : me.v * 3.6, road: roadPay, mult: ch.mult, links: ch.links, quiet: ch.links > 0 ? quietLeft(ch, world.t, chainOf(hs)) : 0, pop: hs.pop ? { word: hs.pop.word, age: world.t - hs.pop.t } : null, top: (car?.top ?? 55) * 3.6, engine: sound?.engine ?? null, popS: CHAIN.POP_S, ...heldNow(hs, world.t, chainOf(hs)) }, skin);
      ctx.textAlign = "center"; ctx.textBaseline = "top";
    } else if (endless) {
      const pts = pointsText(hs.score ?? 0), kmText = `${gasIn != null ? (markIn != null ? `exit ${(gasIn / 1000).toFixed(1)}` : `gas ${(gasIn / 1000).toFixed(1)}`) : kmOf(hs.dist).toFixed(1)} km${roadPay ? ` · ROAD ${roadPay}` : ""}`, ch = hs.chain ?? { links: 0, mult: 1 }, T = hudRows(size).top;   // T: the score's top (layout.js; 74 upright, so 78 is T + 4 as it always was)
      ctx.font = `700 18px ${FONT}`;
      const side = hudSides(size), bw = Math.min(size.w - 32, Math.max(ctx.measureText(pts).width + 32, roadPay ? 136 : 0)), left = side ? side.scoreX : (size.w - bw) / 2, pcx = left + bw / 2;   // side: sideways with the mirror (layout.js)   // the pill's own place and size, as slice 29's bar was set against its lower edge (112 px)
      ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect(left, T + 4, bw, 34, 17); ctx.fill();
      ctx.fillStyle = AMBER; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(pts, pcx, T + 17);
      ctx.font = `600 10px ${FONT}`; ctx.fillStyle = "rgba(230,232,236,0.75)"; ctx.fillText(kmText, pcx, T + 30);
      ctx.font = `600 14px ${FONT}`; ctx.textAlign = "left"; ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.fillText(tonightTag(hs) ?? `wave ${hs.wave}`, side ? left + 4 : left + bw + 10, side ? T + 50 : T + 21);   // at the sides, under the pill
      /* POINTS NEED PACE (pace.js): under the pill. */
      const pw = paceWord(hs.paceNow);
      if (pw) { ctx.font = `700 12px ${FONT}`; ctx.textAlign = "center"; ctx.fillStyle = hs.paceNow.flat ? AMBER : "#ff6b5e"; if (side) { ctx.textAlign = "right"; ctx.fillText(pw, side.right, hudRows(size).pace); } else ctx.fillText(pw, size.w / 2, hudRows(size).pace); }   // layout.js hudRows: upright 164, below the last link's word (118) and the test drive's line (140 to 155)
      if (ch.links > 0) {
        const xr = side ? left + bw + 10 + 56 : left - 10, q = quietLeft(ch, world.t, chainOf(hs));   // the multiplier's right edge: left of the pill, or at the sides to its right
        ctx.font = `700 19px ${FONT}`; ctx.textAlign = "right"; const hold = heldNow(hs, world.t, chainOf(hs)); if (!hold.pays) { ctx.strokeStyle = "#14161a"; ctx.lineWidth = 3; ctx.strokeText(multText(ch.mult), xr, T + 18); } ctx.fillStyle = hold.pays ? AMBER : KEPT; ctx.fillText(multText(ch.mult), xr, T + 18);   // ice blue: kept by a close follow (chain.js followStep)
        if (hold.held) { ctx.fillStyle = KEPT; ctx.fillRect(xr - 58, T + 27, 60, 7); ctx.fillStyle = "#14161a"; ctx.fillRect(xr - 57, T + 28, 58, 5); }
        ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(xr - 56, T + 29, 56, 3);
        ctx.fillStyle = hold.held ? KEPT : AMBER; ctx.fillRect(xr - 56 * q, T + 29, 56 * q, 3);
        const age = hs.pop ? world.t - hs.pop.t : Infinity;
        if (age >= 0 && age < CHAIN.POP_S) {
          ctx.globalAlpha = Math.min(1, (CHAIN.POP_S - age) / 0.3); ctx.font = `700 13px ${FONT}`; ctx.fillStyle = isHotWord(hs.pop.word) ? "#ff9a8f" : hs.pop.word === POP_WORDS.held ? KEPT : "#8fd694"; if (hs.pop.word === POP_WORDS.held) { ctx.strokeStyle = "#14161a"; ctx.lineWidth = 3; ctx.strokeText(hs.pop.word, xr, hudRows(size).pop); } ctx.fillText(hs.pop.word, xr, hudRows(size).pop); ctx.globalAlpha = 1;
        }
      }
      ctx.textAlign = "center"; ctx.textBaseline = "top";
    } else {
      const say = hs.said[hs.said.length - 1]?.text ?? "";
      ctx.font = `700 19px ${FONT}`;
      const bw = Math.min(size.w - 32, ctx.measureText(say).width + 32);
      ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect((size.w - bw) / 2, hudRows(size).top + 4, bw, 34, 17); ctx.fill();
      ctx.fillStyle = AMBER; ctx.textBaseline = "middle"; ctx.fillText(say, size.w / 2, hudRows(size).top + 21); ctx.textBaseline = "top";
    }
    /* A RECKLESS DRIVER COMING UP BEHIND (hothead.js hotBehind): a red chevron low on the screen, just above the look row (glance.js warnRect), pushed to the side it is in, blinking faster the nearer it is; read from the world each frame,
       the last answer kept (`hotWarn`) only so a warning is held a moment rather than blinking off. */
    const hb = (hotWarn = endless && hs.reckless && watchAt == null && !hs.stop?.phase ? hotBehind(world, hotWarn) : null);
    if (hb) {
      const near = 1 - Math.min(1, hb.d / HOT.WARN), on = Math.floor(now / (380 - 260 * near)) % 2 === 0, wr = warnRect(size, hb.across), cx = wr.cx, cy = wr.y;
      ctx.globalAlpha = on ? 1 : 0.45; ctx.fillStyle = "#ff3b3b"; ctx.strokeStyle = "#1a1c20"; ctx.lineWidth = 3;
      for (const dy of [0, 14]) { ctx.beginPath(); ctx.moveTo(cx - 22, cy + dy + 12); ctx.lineTo(cx, cy + dy); ctx.lineTo(cx + 22, cy + dy + 12); ctx.lineTo(cx + 22, cy + dy + 20); ctx.lineTo(cx, cy + dy + 8); ctx.lineTo(cx - 22, cy + dy + 20); ctx.closePath(); ctx.stroke(); ctx.fill(); }
      const who = world.actors.find((a) => a.id === hb.id)?.race, words = who && !who.done && hs.race?.now?.id === hb.id ? `${who.name.toUpperCase()} IS COMING` : hs.climb ? `${(climbBehind(world)?.name ?? "Fast car").toUpperCase()} BEHIND` : "FAST CAR BEHIND";   // a challenger (race.js) by name, a climb's racer by theirs
      ctx.font = `700 11px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.lineWidth = 3;
      if (sixOn) skin.text(ctx, words, cx, cy + 38, { px: 1.5, colour: SH.red, align: "center" }); else { ctx.strokeText(words, cx, cy + 38); ctx.fillText(words, cx, cy + 38); }
      ctx.globalAlpha = 1;
    }
    /* THE RIVAL RACE (race.js). On: a bar under the score, who leads and by how much, and the metres left. "A CHALLENGER APPEARS" as they come past, then the result, in the middle of the screen. */
    const chased = hs.police && watchAt == null && !hs.end ? policeView(hs.police, world) : null, radar = hs.police && !chased && watchAt == null && !hs.end ? radarView(hs.police, world) : null;   // the police have the row while they are after the player: they can end the run, and a second row would stand under the side roads' card
    if (endless && hs.race && watchAt == null) drawRace(ctx, size, hs.race, chased || radar ? null : raceView(hs.race, world, hs.dist), world.t, sixOn ? skin : null);
    if (endless && hs.climb && watchAt == null) drawRace(ctx, size, { show: climbShow(hs.climb) }, hs.climb.show || chased || radar ? null : climbView(hs.climb, world, hs.dist), world.t, sixOn ? skin : null);   // THE CLIMB (climb.js), the same places and boxes
    /* THE POLICE (police.js): once it is plain that the player is the one they are after, how far behind they are, in place of the race's line; and that they have lost them. */
    if (hs.police && watchAt == null && !hs.end) drawPolice(ctx, size, chased, radar, hs.police.show, world.t, sixOn ? skin : null);
    /* THE SIDE ROADS' CARD (sideroads.js): not over a challenger's banner, which stands in the same place for three seconds. */
    const sCard = endless && watchAt == null && !hs.race?.show && !hs.climb?.show && !hs.police?.show ? sideCard(hs) : null;
    /* THE ROAD'S ICONS (roadicons.js): what the road under the car is doing to it. */
    if (endless && watchAt == null && !hs.end) { icons = settleIcons(icons, roadUnder(hs), world.t); drawRoadIcons(ctx, size, shownIcons(icons), nrOn, SH); }
    if (sCard) { const r = cardRect(size, sCard.rows.length); if (nrOn) drawRasterCard(ctx, r, sCard, skin); else drawSideCard(ctx, r, sCard); }
    if (taught && watchAt == null && !hs.end && !paused) {
      const at = world.t - hs.t0; taught = coachStep(taught, at, { steer: Math.abs(ctl.state.steer) > 0.2, gas: ctl.state.slider > 0.5, link: (hs.chain?.links ?? 0) > 0 }); const say = coachLine(taught, at); if (say) drawCoach(ctx, coachSpot(size, cardRect(size, 2)), say);
    }
    const lim = limitAt(world.course, me) ?? 27.8, kmh = Math.round(me.v * 3.6), left = toExit(me, world, hs.ex), lane = laneState(me, world);
    if (!nrOn && watchAt == null) { const sp = speedSpot(size), say = endless ? `${kmh} km/h` : `${kmh} km/h · limit ${Math.round(lim * 3.6)}${left > 0 && hs.n >= 3 ? ` · exit ${left > 950 ? (left / 1000).toFixed(1) + " km" : Math.round(left / 10) * 10 + " m"}` : ""}`; if (sp.panel) { ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect(sp.x - 6, sp.y - 5, ctx.measureText(say).width + 12, 24, 8); ctx.fill(); } drawReadout(ctx, say, sp.x, sp.y, { maxW: size.w - 80 }); }   // layout.js: upright over the look row, sideways under the LOOK toggle
    const ahead = aheadOf(me, world.course, world), follow = followFor(me, world, ahead);
    if (watchAt == null) {
    drawSlider(ctx, size, ctl.state.slider, car ? hudSpeed(car, me.v) : me.v, me.grade ?? 0, ahead.stop, follow, throttleTrack(size), sixOn ? sayAt(skin, size) : null);   // the maintain band is drawn against the old car's T_MAX: a car's own speed is shown as the one that costs the same share
    const sg = steerGaugeRect(size);
    if (sg) drawSteerGauge(ctx, sg, ctl.state.steer, nrOn ? skin : null); else drawWheelBar(ctx, size, ctl.state.steer, sixOn ? sayAt(skin, size) : null);   // upright the gauge stands where the signals stood (signalbuttons.js); sideways the wheel bar at the foot
    }
    const blink = Math.floor(now / 400) % 2 === 0;
    /* THE WATCH (watch.js): AGAIN and SCORE in the signals' row, faint until they take a tap; the signals, the horn, the pedal and the wheel are not drawn. */
    if (watchAt != null) {
      drawCrashed(ctx, size, { buttons: watchRects(size), title: hs.end?.why === "pit" ? "Caught." : "Crashed.", line: lowOn ? "Drag to look around, or go again." : "Watch the traffic, or go again.", paint: car?.colour ?? AMBER, armed: now - watchAt >= WATCH.armMs });
    }
    if (watchAt == null) for (const r of signalRects(size)) {
      const on = ctl.state.signal === r.kind, lit = on && blink;
      if (nrOn) { drawRasterButton(ctx, r, r.label, lit ? "lit" : on ? "armed" : "off", { skin }); continue; }
      ctx.fillStyle = lit ? AMBER : on ? "rgba(242,184,75,0.4)" : "rgba(20,22,26,0.72)"; ctx.strokeStyle = on ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lit ? "#1a1c20" : "#ffffff"; ctx.font = `700 ${r.label.length === 1 ? 24 : 15}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);   // upright the arrow alone, larger
    }
    /* LOOK LEFT AND RIGHT (glance.js): two buttons, the low camera only, lit while that way is being looked; shown only while the toggle in the top left is on (shownLooks; BACK left the screen 23 December for the
       rear-view mirror, mirror.js), and never in the watch, where a finger turns the camera (freelook.js). */
    if (lowOn && watchAt == null) {
      const r = lookToggleRect();
      if (nrOn) drawRasterButton(ctx, r, r.label, looksOn ? "armed" : "off", { skin });
      else {
        ctx.fillStyle = looksOn ? "rgba(242,184,75,0.4)" : "rgba(20,22,26,0.72)"; ctx.strokeStyle = looksOn ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }
    if (lowOn && watchAt == null) {
      for (const r of shownLooks(size, looksOn)) {
        const on = gl8?.kind === r.kind;
        if (nrOn) { drawRasterButton(ctx, r, r.label, on ? "lit" : "off", { skin }); continue; }
        ctx.fillStyle = on ? AMBER : "rgba(20,22,26,0.72)"; ctx.strokeStyle = on ? AMBER : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = on ? "#1a1c20" : "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }
    /* THE HORN (slice 27, Endless): its button with the charges as pips, lit for the length of a honk (the sim's HONK_FOR is the badge's; the button follows the same stamp). */
    if (endless && watchAt == null) {
      const r = hornRect(size), n = hs.horn?.n ?? 0, honking = me.honkAt != null && world.t - me.honkAt < 0.35;
      if (nrOn) { drawRasterButton(ctx, r, r.label, honking ? "lit" : "off", { labelY: r.y + 11, skin }); drawRasterPips(ctx, r, n, HORN_MAX, skin); }
      else {
      ctx.fillStyle = honking ? AMBER : "rgba(20,22,26,0.72)"; ctx.strokeStyle = honking ? AMBER : n ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.22)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = honking ? "#1a1c20" : n ? "#ffffff" : "rgba(255,255,255,0.45)"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + 18);
      for (let i = 0; i < HORN_MAX; i++) { ctx.fillStyle = i < n ? AMBER : "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.arc(r.x + r.w / 2 + (i - (HORN_MAX - 1) / 2) * 14, r.y + r.h - 14, 4.5, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    /* THE TEST DRIVE (unlocks.js): the time left and the chain to reach, under the score; gone once the run has ended. */
    if (endless && hs.limit != null && !hs.end) {
      const left = Math.max(0, Math.ceil(hs.limit - (world.t - hs.t0))), got = (hs.chain?.best ?? 1) >= TEST_MULT - 1e-9, side = hudSides(size);
      if (sixOn) skin.text(ctx, `TEST DRIVE ${left} S · ${got ? `${multText(TEST_MULT)} REACHED` : `REACH ${multText(TEST_MULT)}`}`, side ? side.right : size.w / 2, hudRows(size).test, { px: 1.5, colour: got ? SH.green : SH.amber, align: side ? "right" : "center" }); else {
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = `700 15px ${FONT}`; ctx.fillStyle = got ? "#8fd694" : AMBER;
      if (hudSides(size)) { ctx.textAlign = "right"; ctx.fillText(`TEST DRIVE ${left} s · ${got ? `${multText(TEST_MULT)} reached` : `reach ${multText(TEST_MULT)}`}`, hudSides(size).right, hudRows(size).test); } else
      ctx.fillText(`TEST DRIVE ${left} s · ${got ? `${multText(TEST_MULT)} reached` : `reach ${multText(TEST_MULT)}`}`, size.w / 2, hudRows(size).test);
      }
    }
    /* THE GHOST'S READOUT (runghost.js gapOf): under the score and below the chain's word (which pops at 118 to 140 left of centre), ahead in green, behind in amber. */
    const gap = best && ghostShown && !hs.end && !paused ? gapOf(best, world.t - hs.t0, hs.dist) : null;   // not while paused: the frame counter takes its place upright (layout.js counterShown)
    if (gap) {
      const GAP_Y = hudRows(size).gap, gside = hudSides(size), gx = hudRows(size).gapX, col = gap.kind === "ahead" ? "#8fd694" : gap.kind === "behind" ? AMBER : "rgba(230,232,236,0.9)";   // gx: upright, left-aligned there (layout.js); null, centred
      if (nrOn) { const gw = pixelWidth(gap.text, 2) + 12, bx = gside ? gside.right - gw : gx ?? (size.w - gw) / 2; if (sixOn) skin.box(ctx, bx, GAP_Y, gw, 22, SH.panel, SH.border); else { ctx.fillStyle = SH.panel; ctx.fillRect(Math.round(bx), GAP_Y, Math.round(gw), 22); } skin.text(ctx, gap.text, bx + gw / 2, GAP_Y + 4, { px: 2, colour: gap.kind === "ahead" ? SH.green : gap.kind === "behind" ? SH.amber : SH.ink, align: "center" }); }
      else {
        ctx.font = `600 13px ${FONT}`; const gw = ctx.measureText(gap.text).width + 20;
        const bx = gside ? gside.right - gw : gx ?? (size.w - gw) / 2;
        ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect(bx, GAP_Y, gw, 22, 11); ctx.fill();
        ctx.fillStyle = col; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(gap.text, bx + gw / 2, GAP_Y + 11); ctx.textBaseline = "top";
      }
    }
    if (lane.accel && hs.n === 0) { ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.font = `13px ${FONT}`; ctx.textBaseline = "top"; ctx.fillText("Signal, and move over when there is room.", size.w / 2, 120); }
    /* PAUSE (pause.js): the button in the top right while the run can be paused; paused, the picture is dimmed under the menu. */
    if (!paused && canPause(endless, hs.end, watchAt != null)) {
      const r = pauseRect(size);
      if (nrOn) drawRasterButton(ctx, r, r.label, "off", { skin });
      else {
        ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.font = `700 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }
    if (paused) {
      /* in the menu's look in every look (menu/onroad.js); the switches at the right: the sound where PAUSE stood, the ghost's (runghost.js) and the stats' (stats.js) under it */
      const menu = pauseMenuRects(size), toggles = [...(lowOn && onLook ? [[lookPickRect(size), lookPickLabel(lookNow)]] : []), ...(sound ? [[soundRect(size), soundLabel(sound.muted)]] : []), ...(taping ? [[ghostRect(size), ghostLabel(ghostShown)]] : []), ...(lowOn ? [[statsButton(size), statsLabel(statsShown)]] : [])];
      drawPaused(ctx, size, { menu, head: pauseHead(size), title: PAUSE_TITLE, line: `${pointsText(hs.score ?? 0)} points, ${kmOf(hs.dist).toFixed(1)} km, wave ${hs.wave}`, paint: car?.colour ?? AMBER, toggles });
      if (statsShown) drawSheet(ctx, sheetRect(size, menu), sheet(size), FONT);
    }
    if (lowOn && !paused) noteFrame(stats, raw, performance.now() - w0);
    handle = schedule(tick);
  };
  handle = schedule(tick);
  return stop;
}

/* The arrival's title, from ARRIVE.TITLE[0] to [1] m along, and how to skip it. */
function drawArrival(ctx, size, d, skin) {
  const [a, b] = ARRIVE.TITLE, k = Math.max(0, Math.min(1, (d - a) / 22, (b - d) / 22)), y = size.h * (size.h > size.w ? 0.15 : 0.14);
  if (k > 0) {
    ctx.save(); ctx.globalAlpha = k; const w = Math.min(size.w * 0.86, 520);
    if (skin) { const px = Math.max(3, Math.floor(w / pixelWidth("MONTE'S", 1))); skin.text(ctx, "MONTE'S", size.w / 2, y, { px, colour: "#ffc23a", align: "center" }); skin.text(ctx, "72 PUMPS. OPEN ALL NIGHT.", size.w / 2, y + px * 9 + 8, { px: 1.5, colour: "#ffffff", align: "center" }); }
    else { let px = 92; ctx.textAlign = "center"; ctx.textBaseline = "top"; do ctx.font = `800 ${px -= 4}px Archivo, ${FONT}`; while (px > 30 && ctx.measureText("MONTE'S").width > w); ctx.fillStyle = "#ffc23a"; ctx.fillText("MONTE'S", size.w / 2, y); ctx.font = `600 17px Archivo, ${FONT}`; ctx.fillStyle = "#ffffff"; ctx.fillText("72 pumps. Open all night.", size.w / 2, y + px + 4); }
    ctx.restore();
  }
  ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.font = `600 15px Archivo, ${FONT}`; ctx.fillStyle = "rgba(255,255,255,0.72)"; ctx.fillText("Tap to skip", size.w / 2, size.h - 26);
}

/* THE SIDE ROADS' CARD as a green highway sign, its edge amber once you are taking the exit; the pay large on the right. */
function drawSideCard(ctx, r, card) {
  ctx.fillStyle = "rgba(8,92,52,0.92)"; ctx.strokeStyle = card.lit ? AMBER : "#ffffff"; ctx.lineWidth = card.lit ? 3 : 2;
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 9); ctx.fill(); ctx.stroke();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const two = card.rows.length > 1, z = r.h < CARD.h2;   // z: held sideways, two rows in one's room
  ctx.font = `700 ${two ? (z ? 9 : 11) : 12}px ${FONT}`; ctx.fillStyle = card.lit && !two ? AMBER : "rgba(255,255,255,0.85)"; ctx.fillText(card.head, r.x + 14, r.y + (two ? (z ? 7 : 11) : 14), r.w - 28 - (!two && card.rows[0]?.pay ? 84 : 0));   // one road's pay stands beside it
  card.rows.forEach((q, i) => {
    const y = r.y + (two ? (z ? 19 + i * 25 : 27 + i * 36) : 32), pw = q.pay ? (two ? 68 : 80) : 0;   // the pay's room at the right
    if (two && q.lit) { ctx.fillStyle = "rgba(242,184,75,0.28)"; ctx.fillRect(r.x + 4, y - (z ? 6 : 9), r.w - 8, z ? 24 : 33); }
    ctx.textAlign = "left"; ctx.font = `800 ${two ? (z ? 12 : 15) : 19}px ${FONT}`; ctx.fillStyle = q.lit ? AMBER : "#ffffff"; ctx.fillText(q.name, r.x + 14, y, r.w - 28 - pw);
    ctx.font = `600 ${two ? (z ? 9 : 11) : 12}px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillText(q.say, r.x + 14, y + (two ? (z ? 11 : 15) : 19), r.w - 28);
    if (q.pay) { ctx.font = `800 ${two ? (z ? 14 : 19) : 26}px ${FONT}`; ctx.textAlign = "right"; ctx.fillStyle = AMBER; ctx.fillText(payText(q.pay), r.x + r.w - 14, two ? y : r.y + 25, pw - 6); }
  });
  ctx.textAlign = "left"; ctx.textBaseline = "top";
}

/* THE THROTTLE'S WORDS in the 16-bit look (iso/hud.js drawSlider `say`): in its letters, solid, standing just under their mark and never up among the score and the wave's sign, which are as bright. */
const sayAt = (skin, size) => Object.assign((ctx, words, x, y, colour, align, base) => {
  const on = align === "center" && base === "middle", said = words.toUpperCase(), px = on ? 1.25 : 1.5, low = wordsFrom(size);
  if (on) { skin.text(ctx, said, x, y - 4, { px, colour: skin.H.ink, align }); return; }
  const ty = align === "right" ? Math.max(low, y + 5) : base === "bottom" ? y - 9 : y;
  skin.text(ctx, said, align === "right" ? x - 1 : align === "center" ? Math.min(x, size.w - 4 - pixelWidth(said, px) / 2) : x, ty, { px, colour: /190,140,255/.test(colour) ? "#ffd0ff" : /111,182,255/.test(colour) ? "#d4f2ff" : colour[0] === "#" ? colour : "#ffb27a", align, rim: true });
}, { track: skin.track });

/* THE RIVAL RACE ON SCREEN (race.js): `rs` the race state, `view` raceView's answer (null when no race is on), `t` the world clock. The moment a challenger comes past and the result are a
   banner in the middle of the screen; the race itself a line under the score at layout.js hudRows' race, with a dot in the challenger's own colour. */
/* THE STEERING GAUGE (signalbuttons.js steerGaugeRect; Jay, 21 December: "a visual steer indicator ... (how far left-right)"): a panel the buttons' size with a track across it, a tick at the centre and a fill from
   the centre to the wheel's deflection, -1 full left to +1 full right (iso/controls.js), ending in a knob. Night Raster's square panel and colours with the raster look, the rounded one without. */
function drawSteerGauge(ctx, r, steer, skin) {   // `skin`: a raster look's, null for the smooth one
  const s = Math.max(-1, Math.min(1, steer || 0)), pad = 18, cx = r.x + r.w / 2, half = r.w / 2 - pad, cy = r.y + r.h / 2 + 6, fill = skin ? skin.H.amber : AMBER;
  if (skin) skin.box(ctx, r.x, r.y, r.w, r.h, skin.H.panel, skin.H.border);
  else { ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke(); }
  if (skin) skin.text(ctx, "STEER", cx, r.y + 7, { px: 1.5, colour: skin.H.ink, align: "center" });
  else { ctx.fillStyle = "rgba(230,232,236,0.75)"; ctx.font = `600 10px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText("STEER", cx, r.y + 6); }
  ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(cx - half, cy - 3, 2 * half, 6);
  ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(cx - 1, cy - 10, 2, 20);
  ctx.fillStyle = fill; ctx.fillRect(Math.min(cx, cx + s * half), cy - 3, Math.abs(s) * half, 6);
  ctx.beginPath(); ctx.arc(cx + s * half, cy, 7, 0, Math.PI * 2); ctx.fill();
}

/* THE POLICE ON SCREEN: `view` police.js policeView's answer, `radar` radarView's, `show` that they are lost. In the race's row (layout.js hudRows), upright 10 px lower and 4 px less tall, clear of the pace word's box in the pixel looks and still above the side roads' card (sideroads.js CARD.top). After the player: red and blue in turn, as their lights, and a bar that fills under
   the words as they line up. On the approach to a trap, the speed its radar reads: quiet under the line; over it a bar fills to the lock, and slowing down empties it. */
const POLICE_RED = "#ff4a4a", POLICE_BLUE = "#5a86ff";
function policeSays(view, radar) {
  if (view) return { say: view.side ? ((say) => (view.side < 0 ? `◀ ${say}` : `${say} ▶`))(view.hold > 0 ? "PIT MANEUVER" : "POLICE CLOSING IN") : view.ahead ? "POLICE PULLING OUT" : view.losing ? `LOSING THEM · ${Math.round(view.d)} m` : `POLICE · ${Math.round(view.d / 5) * 5} m`, hot: view.side !== 0 || view.d < 40, fill: view.hold, lamps: [POLICE_RED, POLICE_BLUE], hz: 5 };
  const over = radar.locked || radar.read > 0;
  return { say: `${radar.locked ? "RADAR LOCKED" : "RADAR"} · ${Math.round(radar.v)}`, hot: radar.locked, amber: over, fill: radar.locked ? 1 : radar.read, lamps: [radar.locked ? POLICE_RED : over ? AMBER : "#9aa3ad", null], hz: radar.locked ? 8 : over ? 4 : 1 };
}
function drawPolice(ctx, size, view, radar, show, t, skin = null) {
  if (view || radar) {
    const { say, hot, amber = false, fill, lamps, hz } = policeSays(view, radar), which = Math.floor(t * hz) % 2, side = hudSides(size), y = hudRows(size).race + (side ? 0 : 10), h = side ? 26 : 22, n = lamps[1] ? 2 : 1;
    if (skin) {
      const words = say.replace(/[◀▶]/g, "").trim().toUpperCase(), px = Math.min(1.5, (size.w - 60) / pixelWidth(words, 1)), w = pixelWidth(words, px) + 22 + 12 * n, x = side ? side.right - w : (size.w - w) / 2;
      skin.box(ctx, x, y, w, h, skin.H.panel, skin.H.border);
      lamps.slice(0, n).forEach((c, i) => { ctx.globalAlpha = which === i ? 1 : 0.3; ctx.fillStyle = c; ctx.fillRect(Math.round(x) + 8 + i * 12, y + h / 2 - 5, 10, 10); }); ctx.globalAlpha = 1;
      skin.text(ctx, words, x + 13 + 12 * n, y + h / 2 - 5, { px, colour: hot ? skin.H.red : skin.H.amber });
      if (fill > 0) { ctx.fillStyle = hot || view ? skin.H.red : skin.H.amber; ctx.fillRect(x + 4, y + h - 5, (w - 8) * fill, 2); }
    } else {
      ctx.font = `700 15px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const w = ctx.measureText(say).width + 32 + 13 * n, x = side ? side.right - w : (size.w - w) / 2;
      ctx.fillStyle = "rgba(20,22,26,0.78)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
      lamps.slice(0, n).forEach((c, i) => { ctx.globalAlpha = which === i ? 1 : 0.3; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 15 + i * 13, y + h / 2, 5, 0, Math.PI * 2); ctx.fill(); }); ctx.globalAlpha = 1;
      ctx.fillStyle = hot ? "#ff8a7a" : amber ? AMBER : "#ffffff"; ctx.fillText(say, x + 16 + 13 * n, y + h / 2);
      if (fill > 0) { ctx.fillStyle = hot || view ? POLICE_RED : AMBER; ctx.fillRect(x + 13, y + h - 3, (w - 26) * fill, 2); }
    }
    ctx.textBaseline = "top";
  }
  if (show) drawBanner(ctx, size, { top: "YOU LOST THE POLICE", sub: show.bonus ? `+${pointsText(show.bonus)}` : "", good: true, colour: POLICE_BLUE }, t - show.t, POLICE.SAY_S, skin);
}

function drawRace(ctx, size, rs, view, t, skin = null) {   // `skin`: the 16-bit look's, null as it was
  const colourOf = (x) => x.colour ?? RIVALS.find((r) => r.name === x.name)?.colour ?? "#ff3b3b";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const row = hudRows(size).race + (view?.g && !hudSides(size) ? 7 : 0);   // the climb's, upright: clear of the pace word above it and of the side roads' card under it
  if (view?.hold != null) {   // THE CLIMB (climb.js): one being kept up with, and how much of the ten seconds is done
    const say = view.catch != null ? `CATCH ${view.name.toUpperCase()} ${view.catch} M` : hudSides(size) ? view.name.toUpperCase() : `STAY WITH ${view.name.toUpperCase()}`, side = hudSides(size), y0 = row, px = 1.5;
    ctx.font = `700 13px ${FONT}`;
    const w = Math.min(size.w - 24, Math.max(170, (skin ? pixelWidth(say, px) : ctx.measureText(say).width) + 44)), x0 = side ? side.right - w : (size.w - w) / 2, bar = w - 20;
    if (skin) { skin.box(ctx, x0, y0, w, 27, skin.H.panel, skin.H.border); ctx.fillStyle = colourOf(view); ctx.fillRect(Math.round(x0) + 9, y0 + 5, 10, 10); skin.text(ctx, say, x0 + 25, y0 + 5, { px, colour: skin.H.ink }); }
    else { ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect(x0, y0, w, 27, 10); ctx.fill(); ctx.fillStyle = colourOf(view); ctx.beginPath(); ctx.arc(x0 + 15, y0 + 10, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#ffffff"; ctx.fillText(say, x0 + w / 2 + 8, y0 + 11); }
    ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(x0 + 10, y0 + 20, bar, 3); ctx.fillStyle = skin ? skin.H.amber : AMBER; ctx.fillRect(x0 + 10, y0 + 20, bar * view.hold, 3);
  } else if (view) {
    const ahead = view.gap > 0, m = Math.round(Math.abs(view.gap));
    const say = view.of ? climbLine(view) : hudSides(size) || view.g ? `${ahead ? view.name.toUpperCase() : "YOU"} +${m} m · ${(view.left / 1000).toFixed(1)} km left` : `${ahead ? `${view.name.toUpperCase()} LEADS` : "YOU LEAD"} BY ${m} m · ${(view.left / 1000).toFixed(1)} km to go`;   // at the side, shorter, so it stays out of the road's middle
    if (skin) {
      const words = say.toUpperCase(), side = hudSides(size), px = Math.min(1.5, (size.w - 60) / pixelWidth(words, 1)), w = pixelWidth(words, px) + 34, x0 = side ? side.right - w : (size.w - w) / 2, y0 = row;
      skin.box(ctx, x0, y0, w, 26, skin.H.panel, skin.H.border); ctx.fillStyle = "#0a0c28"; ctx.fillRect(Math.round(x0) + 7, y0 + 7, 12, 12); ctx.fillStyle = colourOf(view); ctx.fillRect(Math.round(x0) + 8, y0 + 8, 10, 10);
      skin.text(ctx, words, x0 + 25, y0 + 8, { px, colour: ahead ? skin.H.amber : skin.H.green });
    } else {
    ctx.font = `700 15px ${FONT}`;
    const wide = ctx.measureText(say).width; if (view.of && wide > size.w - 68) ctx.font = `700 ${Math.floor(15 * (size.w - 68) / wide)}px ${FONT}`;   // never off a narrow phone's edges
    const bw = ctx.measureText(say).width + 44, x = hudSides(size) ? hudSides(size).right - bw : (size.w - bw) / 2;   // sideways with the mirror, right-aligned beside the throttle (layout.js)
    ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect(x, row, bw, 26, 13); ctx.fill();
    ctx.fillStyle = colourOf(view); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + 16, row + 13, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ahead ? AMBER : "#8fd694"; ctx.fillText(say, x + bw / 2 + 10, row + 13);
    }
  }
  const show = rs.show;
  if (!show) { ctx.textBaseline = "top"; return; }
  const top = show.top ?? (show.kind === "appear" ? (show.names ? `${show.names.length} CHALLENGERS` : "A CHALLENGER APPEARS") : show.kind === "won" ? `YOU BEAT ${show.name.toUpperCase()}` : `${show.name.toUpperCase()} WINS`);
  const sub = show.sub ?? (show.kind === "appear" ? `${(show.names ?? [show.name]).join(", ").toUpperCase()} · RACE ${(RACE.RACE_M / 1000).toFixed(0)} km` : show.kind === "won" ? (show.bonus ? `+${pointsText(show.bonus)}` : "") : "No points lost");
  drawBanner(ctx, size, { top, sub, good: show.kind === "won", flat: show.kind === "lost", grows: show.kind === "appear", colour: show.kind === "lost" ? null : colourOf(show) }, t - show.t, show.kind === "appear" ? RACE.APPEAR_S : RACE.END_S, skin);
}
/* A BANNER in the middle of the screen for `hold` s, `age` s into it: `top` and `sub` its words, `colour` its line; `good` news in green, `flat` with no colour of its own, else in red; `grows`: it comes in large. */
function drawBanner(ctx, size, { top, sub, good = false, flat = false, grows = false, colour = null }, age, hold, skin) {
  const a = Math.max(0, Math.min(1, age / 0.25, (hold - age) / 0.5));   // in quickly, out over the last half second
  const cy = Math.round(size.h * 0.3), scale = grows ? 1 + 0.25 * Math.max(0, 1 - age / 0.3) : 1;
  ctx.globalAlpha = a; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (skin) {
    const w = Math.min(size.w - 24, 340), fit = (s, px) => Math.min(px, (w - 24) / pixelWidth(s, 1)), H = skin.H, under = sub.toUpperCase();
    skin.box(ctx, size.w / 2 - w / 2, cy - 38, w, 76, H.panel, colour ?? H.border);
    skin.text(ctx, top, size.w / 2, cy - 22, { px: fit(top, 2.5), colour: good ? H.green : flat ? H.ink : H.red, align: "center" });
    if (sub) skin.text(ctx, under, size.w / 2, cy + 10, { px: fit(under, 1.5), colour: good ? H.amber : H.ink, align: "center" });
    ctx.globalAlpha = 1; ctx.textBaseline = "top"; return;
  }
  ctx.fillStyle = "rgba(20,22,26,0.78)"; ctx.beginPath(); ctx.roundRect(size.w / 2 - Math.min(size.w - 24, 340) / 2, cy - 38, Math.min(size.w - 24, 340), 76, 14); ctx.fill();
  ctx.fillStyle = colour ?? "rgba(255,255,255,0.35)"; ctx.fillRect(size.w / 2 - 60, cy + 34, 120, 4);
  ctx.save(); ctx.translate(size.w / 2, cy - 12); ctx.scale(scale, scale);
  ctx.font = `800 ${size.w < 400 ? 20 : 24}px ${FONT}`; const wide = ctx.measureText(top).width, most = Math.min(size.w - 24, 340) - 24; if (wide > most) ctx.scale(most / wide, most / wide);   // long words fit the box
  ctx.lineWidth = 4; ctx.strokeStyle = "#1a1c20"; ctx.fillStyle = good ? "#8fd694" : flat ? "#ffffff" : "#ff5a4a";
  ctx.strokeText(top, 0, 0); ctx.fillText(top, 0, 0); ctx.restore();
  if (sub) { ctx.font = `700 15px ${FONT}`; ctx.fillStyle = good ? AMBER : "rgba(230,232,236,0.9)"; ctx.fillText(sub, size.w / 2, cy + 18); }
  ctx.globalAlpha = 1; ctx.textBaseline = "top";
}
