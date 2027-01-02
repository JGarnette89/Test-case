/* =====================================================================
   THE 3D STAGE (WORK-game-slice16 section 1 and 2): a WebGL canvas that sits UNDER Game.jsx's 2D canvas. The 2D canvas stays the one that takes the
   touches and draws the overlays (rings, ghosts, skid marks, badges, the HUD) with the same projector, so the camera here is view.js's, derived from it.

   `createStage(canvas)` returns null where WebGL cannot be had (the caller falls back to the classic look). `stage.setScene(sc)` builds the static world once;
   `stage.frame(p)` is the whole of a frame: the camera, the light, every actor, every lens, one render. Nothing here is React state, and nothing is
   allocated per frame but what three.js itself does.
   The light is a DRAW (slice 24, daynight.js timeOf): by day a high white sun with short shadows and a bright sky, by night a low cool moon, a dark sky, lit windows and street lamps. `stage.setTime`
   sets it once a round. Dusk is the third draw (slice 27).
   ===================================================================== */
import { newPace } from "./pace.js";
import { WEAR } from "./wear.js";
import * as THREE from "three";
import { newCamera, applyView, newLowCamera, applyLowView, BACK } from "./view.js";
import { buildWorld, setLights } from "./world.js";
import { newActors, updateActors, useFleet, setGlow } from "./actors.js";
import { buildLamps } from "./lamps.js";
import { newLotLife } from "./lotlife.js";
import { newUnderglow } from "./underglow.js";
import { newSnowTracks } from "./snowtracks.js";
import { newPlowStrip } from "./plowstrip.js";
import { lightOnCars } from "./carlight.js";
import { tintBeams, newBeams, updateBeams, packBeams, DRAW_M } from "./beams.js";
import { newScenery } from "./scenery.js";
import { newRaster } from "../nightraster/post.js";
import { newSprites } from "../sixteen/sprites.js";
import { internalSize } from "../nightraster/dither.js";
import { newSixteen, lightOn, lumOf } from "../sixteen/pass.js";
import { PICTURE, sixteenLook } from "../sixteen/palette.js";
import { newDashcam } from "./dashpost.js";
import { newMirror, canMirror } from "./mirror.js";
import { newCockpit } from "./cockpit.js";
import { newTrails } from "../nightraster/trails.js";
import { dressWorld, undress } from "../nightraster/dress.js";
import { newFarCars } from "../nightraster/far.js";
import { OVERCAST, timeLook } from "../nightraster/palette.js";
import { newPlaceLife, AIRY_RASTER } from "./placelife.js";
import { newFarLand, sightIn, CAR_HAZE } from "./farland.js";
import { bankWorld } from "./bankworld.js";
import { bankOf } from "../bank.js";
import { lookKey, isWet } from "../conditions.js";
import { U as GLOSS, LAMPS_AHEAD, SKIES, setSky, setLamps, wetPavement } from "./gloss.js";
import { newWetLights } from "./wetlights.js";
import { newBloom, BLOOM } from "./bloom.js";
import { warm } from "./warm.js";
import { RICH, DEEP, paintAll } from "./rich.js";
import { PAPER, BPM, solid } from "../paper/switch.js";
import { newPaper } from "../paper/pass.js";
import { paperLook } from "../paper/palette.js";
import { newCards } from "../paper/trees.js";
import { newSky } from "./sky.js";
import { paintLeaves } from "./leaves.js";
import { newMeadow } from "./meadow.js";
import { newHeft } from "./heft.js";
import { newKickup } from "./kickup.js";

const LOTLIGHT = new THREE.Color(0xffe3b8);
const KEPT_PACE = {};
export function hasWebGL() {
  try {
    if (typeof document === "undefined") return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

/* THE THREE TIMES OF DAY [invented, for Jay; the night's moon is the first slices' dusk sun, cooled and dimmed]. Three r155 and later light physically (no legacy factor of pi), so the sketch's r128
   intensities are scaled up by about pi. `at` is the direction to the light in Three's frame: a low one throws long shadows, a high one short ones. `windows` is the share of the facades' own lit-window
   intensity shown (a facade's emissive map is the lit windows only). */
export const LOOKS = {
  day: { sky: 0xa9cdf0, hemiSky: 0xdfeaff, hemiGround: 0x6e6a55, hemi: 2.6, sun: 0xfff6e6, sunI: 6.4, at: new THREE.Vector3(-0.3, 0.92, -0.22).normalize(), exposure: 1.0, windows: 0 },
  /* DUSK (slice 27): a low, warm, orange-pink sun, long shadows, a sky between day's and night's, the lamps and the windows lit [invented, for Jay]. */
  dusk: { sky: 0x8a6a86, hemiSky: 0xa88aa0, hemiGround: 0x3a2f35, hemi: 2.0, sun: 0xff9a5c, sunI: 4.4, at: new THREE.Vector3(-0.75, 0.3, -0.5).normalize(), exposure: 1.0, windows: 1 },
  night: { sky: 0x080c18, hemiSky: 0x3a4a7e, hemiGround: 0x0b0d14, hemi: 1.3, sun: 0x9db6ff, sunI: 2.2, at: new THREE.Vector3(-0.55, 0.62, -0.42).normalize(), exposure: 1.0, windows: 1 },
};
/* THE SEASONS AND THE WEATHER in the smooth 3D look (conditions.js; Jay, 17 December) [invented, for Jay]: the grass texture is tinted by the season (winter is snow, no grass); under rain, snow or fog the sky goes toward the
   time's grey by palette.js OVERCAST and the sun dims and softens (DIM_SUN of it taken away at full overcast); rain makes the road darker and glossy. Summer and clear weather are the look as it was. */
export const GROUND_TINT = { spring: 0xe6ffd6, summer: 0xffffff, fall: 0xe0a060, winter: null };
export const SNOW_GROUND = 0xe6ecf3;
export const GREY_SKY = { day: 0x9aa3ae, dusk: 0x55485e, night: 0x0d1018 };
export const SHADE = { day: 0.34, dusk: 0.08, night: 0 };   // the share of the sky's light the woods keep off a mountain road [invented, for Jay]
export const SOFTER = 0.5;   // wear.js uSoft in the small-picture looks [instrument: how many pixels blink from one picture to the next as the car moves 0.7 m, against the same places before the wear]
export const DIM_SUN = 0.6, WET_ROAD = { color: 0x8a8d95, roughness: 0.35 };
/* THE FAR HORIZON'S COLOURS in the smooth look (horizon.js) at each time, and in winter, and how much of it rain, snow and fog hide [invented]. */
const FAR_COLOURS = { day: { far: "#8fafcf", near: "#6d8aa9", window: null, red: null }, dusk: { far: "#735a7c", near: "#4d3f60", window: "#ffcf7a", red: "#ff3b30" }, night: { far: "#111a30", near: "#0b1020", window: "#e9b45c", red: "#ff3b30" } };
const farColours = (time, season) => (season === "winter" && time === "day" ? { ...FAR_COLOURS.day, far: "#b4c8dc", near: "#93a9bf" } : FAR_COLOURS[time]);
const veilOf = (o) => Math.min(1, o * 1.25);
const SHADOW_REACH = 70;   // m about the point the camera looks at [instrument: the frame is a few tens of metres across at the game's zoom]

/* THE 16-BIT LOOK'S LIGHT (sixteen/palette.js PICTURE.lit): the hour's own colours and directions, but so strong that level ground is lit that share of the day. */
export const COL = Object.fromEntries(Object.entries(LOOKS).map(([k, L]) => [k, { sky: new THREE.Color(L.hemiSky), sun: new THREE.Color(L.sun), hemi: L.hemi, sunI: L.sunI, up: L.at.y }]));
export const LIT = Object.fromEntries(Object.keys(LOOKS).map((k) => [k, (PICTURE.lit[k] * lumOf(lightOn(COL.day))) / lumOf(lightOn(COL[k]))]));
const BEAM_TINT = Object.fromEntries(Object.keys(LOOKS).map((k) => { const E = lightOn(COL[k]), l = lumOf(E); return [k, E.map((e, i) => (e / l) ** PICTURE.outOf.ground * PICTURE.beamTint[i])]; }));
/* The road wet `wet` of the way (0 dry, as built; 1 WET_ROAD), its own colour and roughness kept the first time. */
const WET_C = new THREE.Color(WET_ROAD.color);
function wetRoad(A, wet) {
  A.userData.dry ??= { color: A.color.clone(), roughness: A.roughness };
  A.color.copy(A.userData.dry.color).lerp(WET_C, wet); A.roughness = A.userData.dry.roughness + (WET_ROAD.roughness - A.userData.dry.roughness) * wet;
}

/* BANKED CURVES (game/bank.js): the low camera leans with the car by this much of the road's tilt, all of it where the camera is fixed to the car (the dashcam) [invented, for Jay]: with none the car seems to fall over in front of a
   level picture, and with all of it the road looks level and the world on its side. */
export const CAM_LEAN = 0.5;
/* A frame's camera and vehicles raised onto the banked road: copies, and only of those where it is not level. `beams.poses` and `tracks.poses` stay the sim's: those modules raise each corner of what they lay. */
const onBank = (p, bank) => { const { lift } = bank, up = (q) => { const z = q ? lift(q.x, q.y) : 0; return z ? { ...q, z: (q.z ?? 0) + z } : q; }; return { ...p, cam: up(p.cam), actors: p.actors.map(up), ghost: up(p.ghost), ...(p.mirror ? { mirror: { ...p.mirror, lean: bank.slope(p.cam.x, p.cam.y, Math.atan2(p.mirror.from.y - p.mirror.to.y, p.mirror.from.x - p.mirror.to.x)) * CAM_LEAN } } : {}) }; };

const DEEP_AHEAD = 42;   // m ahead of the car the deep look's shadows are centred
/* A point moved to the nearest whole step of the shadow's own picture, so that a shadow's edge stands still on the road instead of crawling as the car moves. */
const SX = new THREE.Vector3(), SY = new THREE.Vector3(), UP3 = new THREE.Vector3(0, 1, 0), STEP_M = (2 * SHADOW_REACH) / 2048;
function snap(p, to) { SX.crossVectors(UP3, to).normalize(); SY.crossVectors(to, SX).normalize(); const a = p.dot(SX), b = p.dot(SY); p.addScaledVector(SX, Math.round(a / STEP_M) * STEP_M - a).addScaledVector(SY, Math.round(b / STEP_M) * STEP_M - b); }

/* The points in the scene (the road's reflectors, the land's lights, the far cars' stand-ins), found once and again after the world is dressed. */
const pointsIn = (scene) => { const out = []; scene.traverse((o) => { if (o.isPoints) out.push(o); }); return out; };

export function createStage(canvas, { dpr = 2, renderer: given = null, smooth = true } = {}) {   // `renderer`: a stand-in for a check in Node, which has no GPU (slice 30); the game never passes one
  let renderer;
  try { renderer = given ?? new THREE.WebGLRenderer({ canvas, antialias: smooth, alpha: false, powerPreference: "high-performance" }); } catch { return null; }
  renderer.setPixelRatio(Math.min(dpr, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  /* PHONE SPEED (Jay, 23 December 2026: "Start 1"): the traffic drawn by the fleet (fleet.js), the beams packed into one mesh (beams.js packBeams), and only the scenery near the camera handed to three
     (scenery.js). The picture is the same; only the work is less. With a real WebGL2 renderer alone: a check's stand-in has no `capabilities` and sees the stage's own meshes, as before. */
  const lean = !!renderer.capabilities?.isWebGL2;
  let scenery = null, points = null;
  const L0 = LOOKS.day;
  renderer.toneMappingExposure = L0.exposure;
  const scene = new THREE.Scene();
  scene.matrixAutoUpdate = false;   // it never moves; and three hands "work your place out again" down from a parent to everything under it, whatever that says of itself, so with this on the lap's 1,000 fixed things (scenery.js) were all worked out again two to four times a picture
  scene.background = new THREE.Color(L0.sky);
  /* The far horizon closes in fog: depth is measured from the camera, which stands BACK from the point it looks at, and the frame is a few tens of metres across [invented, slice 18]. */
  scene.fog = new THREE.Fog(L0.sky, BACK + 120, BACK + 320);   // the low camera sets its own near and far each frame, and the usual camera's are put back (slice 30)
  const camera = newCamera();
  let lowCamera = null;   // slice 30: made the first time a frame asks for it
  const FOG0 = { near: BACK + 120, far: BACK + 320 };
  const hemi = new THREE.HemisphereLight(L0.hemiSky, L0.hemiGround, L0.hemi);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(L0.sun, L0.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 400 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  let world = null, actors = null, beams = null, lamps = null, scn = null, lotLife = null, underglow = null, time = "day", key = "day", cond = null, w = 0, h = 0;
  let raster = null, trails = null, far = null, dressed = null, dressGroup = null, bright = 1;   // `bright`: LIT where the 16-bit look is drawn
  let sprites = null;   // THE 16-BIT LOOK's vehicles, trees and signs (sixteen/sprites.js)
  let paperOn = false, cards = null;   // THE PAPER LOOK (paper/palette.js) and its trees: `low.paper` as well as `low.raster`, and its pass stands where theirs do
  let sixteen = false;   // NIGHT RASTER (nightraster/): made the first time a low frame asks for it; `dressed` is the world it dressed
  let life = null;   // what moves in the places (placelife.js), where the lap has them
  let farland = null, sight = 0;   // WHAT IS COMING, FAR OFF (farland.js), where the lap has places; and the air it is seen through, m
  let mirror = null;   // THE REAR-VIEW MIRROR (three/mirror.js, game/mirror.js), made the first time a frame asks for it
  let dash = null, cockpit = null;   // THE DASHCAM's pass (dashpost.js, game/dashcam.js) and its cockpit (cockpit.js): each made the first time a low frame asks for it
  const litCars = new Map();   // the headlights on each vehicle this frame (carlight.js)
  let plowStrip = null;    // the strip behind a snow plow (plowstrip.js)
  let snowTracks = null;   // THE TRACKS IN THE SNOW, and through the water of heavy rain (snowtracks.js)
  /* LIGHT ON THINGS (Jay, 26 December 2026: "Build the first three"): lamps on a wet road (wetlights.js), the glow round bright lights (bloom.js), the sky in paint and glass (gloss.js); `fx` turns each off, and with all three off a
     frame is the one it was, to a shade no eye can tell. Endless's low camera alone, and with a real WebGL2 renderer. */
  const fx = { wet: true, glow: true, gloss: true, deep: true, heft: true };
  let heft = null, kickup = null;   // the weight of the traffic (heft.js) and what it throws up (kickup.js)
  let wetLights = null, bloom = null, wetNow = 0, grey = 0;
  let veil = 0;   // how much of the far horizon the weather hides
  const sunAt = L0.at.clone(), LAMPLIGHT = new THREE.Color(0xffd9a0);   // the light inside a tunnel (tunnel.js) on whatever drives through it [invented]
  let sunI = L0.sunI;
  /* THE DEEP LOOK (rich.js; Jay, 1 January 2027: the smooth look "to be... not smooth"): `deep` while this frame is drawn in it; its sky; `air0` the sky's colour as every other look has it, put back for them */
  let pace = null, sky = null, meadow = null, deep = false, lookNow = null; const air0 = new THREE.Color(L0.sky);
  const size = { w: 0, h: 0 };
  /* m past the highway's pavement (x, y) is, by its right edge and by its left, for the light of a street lamp beside that one on the wet road */
  const pastRight = (x, y) => { const s = world.places.site, q = s.unroll(x, y); return q.off - s.edge(q.u); }, pastLeft = (x, y) => { const s = world.places.site, q = s.unroll(x, y); return -q.off - s.left(q.u); };
  /* THE 16-BIT LOOK's sprites laid for this frame, and what they stand for left out of the main picture; answers what puts it back, for the mirror. */
  const layFlat = (p, low, air, place) => {
    scene.updateMatrixWorld(); const { nw, nh } = internalSize(w, h, renderer.getPixelRatio(), PICTURE.shortSide), k = place?.lit ?? 0, off = [];
    const oncoming = life ? life.group.children.filter((o) => o.userData.kind === "oncoming" && o.visible) : [], woods = world.places?.woods.group;
    sprites.update({ cam: lowCamera, nw, nh, world, key, actors: p.actors, byId: actors.byId, lit: actors.lit, oncoming, all: (world.everyTree ??= [...(farland?.all ?? world.places?.trees ?? []), ...(world.surroundings?.pines ?? [])]), air, carNear: low.fogNear, carFar: low.fogFar, dim: 1 - 0.45 * k * (1 - (place?.lamp ?? 0)) * (time === "day" ? 1 : 0.6), steer: low.steer ?? 0 });
    const hide = (o) => { if (o?.visible) { o.visible = false; off.push(o); } };
    for (const o of oncoming) hide(o); hide(woods); for (const m of farland?.sets ?? []) hide(m); for (const m of sprites.signMeshes()) hide(m);
    actors.fleet.without(true); sprites.group.visible = true;
    return () => { for (const o of off) o.visible = true; actors.fleet.without(false); sprites.group.visible = false; };
  };
  /* THE PAPER LOOK's trees stood up, and the woods they stand for left out of the main picture and the mirror's alike; answers what puts them back. */
  const layCards = (air, place) => {
    const off = [], hide = (o) => { if (o?.visible) { o.visible = false; off.push(o); } }; cards ??= newCards(scene); cards.dress(paperLook(key), key);
    cards.update(lowCamera, (world.everyTree ??= [...(farland?.all ?? world.places?.trees ?? []), ...(world.surroundings?.pines ?? [])]), air, (time === "night" ? 0.84 : 1) * (1 - 0.3 * (place?.inside ?? 0))); if (cards.mesh.visible) { hide(world.places?.woods.group); for (const m of farland?.sets ?? []) hide(m); }
    return () => { for (const o of off) o.visible = true; if (cards) cards.mesh.visible = false; };
  };
  /* THE FIRST PICTURE OF A RUN in a look: one of each kind of thing on the lap drawn before it, through each eye it is drawn with (the driver's and the mirror's), so none stops the drive the first time it comes (warm.js) */
  let warmed = null, warmedFor = "";
  const readyFor = (low) => {   // answers what ends it, once the frame is drawn; null where there is nothing to make ready
    const k = raster ? (paperOn ? "paper" : sixteen ? "sixteen" : "raster") : low?.dash ? "dash" : "smooth"; if (!lean || !low || (warmed === world && warmedFor === k)) return null;
    warmed = world; warmedFor = k; const plain = renderer.render, eyes = new Set();
    renderer.render = (s, c) => { if (s === scene && !eyes.has(c)) { eyes.add(c); warm(scene, () => plain.call(renderer, s, c)); } plain.call(renderer, s, c); };
    return () => { renderer.render = plain; };
  };
  const api = {
    renderer, scene, camera, fx, get sprites() { return sprites; },
    get world() { return world; },
    get actors() { return actors; },
    get beams() { return beams; },
    get snowTracks() { return snowTracks; },
    get heard() { return heft?.heard ?? null; },   // what the traffic round the player sounds like, in the deep look (heft.js, audio.js); null in the others
    get plowStrip() { return plowStrip; },
    get time() { return time; },
    get key() { return key; },
    /* THE TIME OF DAY, once a round: the sky and fog, the two lights, the exposure, the facades' lit windows and the lamps (built the first time it is night). */
    /* `t` is a time ("day", "dusk", "night"), or an Endless run's conditions { time, season, weather } (conditions.js), which also tint the land, the sky and the road. */
    setTime(t) {
      cond = t && typeof t === "object" ? t : null;
      const t0 = cond ? cond.time : t;
      time = t0 === "night" || t0 === "dusk" ? t0 : "day";
      key = cond ? lookKey({ ...cond, time }) : time;
      if (actors) actors.time = time;
      snowTracks?.setTime(time);
      const L = LOOKS[time], o = cond ? OVERCAST[cond.weather] ?? 0 : 0;
      air0.set(L.sky).lerp(new THREE.Color(GREY_SKY[time]), o); scene.background.copy(air0); scene.fog.color.copy(air0); veil = veilOf(o); grey = o; wetNow = cond && isWet(cond.weather) ? 1 : 0;
      hemi.color.set(L.hemiSky); hemi.groundColor.set(L.hemiGround); hemi.intensity = L.hemi;
      sun.color.set(L.sun); sunI = sun.intensity = L.sunI * (1 - DIM_SUN * o); sunAt.copy(L.at);
      renderer.toneMappingExposure = L.exposure;
      if (world && cond) {
        const M = world.materials ?? {};
        if (M.ground) { M.ground.userData.map0 ??= M.ground.map; const tint = GROUND_TINT[cond.season]; M.ground.map = tint == null ? null : M.ground.userData.map0; M.ground.color.set(tint == null ? SNOW_GROUND : M.ground.userData.map0 ? tint : 0x56743a); M.ground.needsUpdate = true; }
        if (M.asphalt) wetRoad(M.asphalt, isWet(cond.weather) ? 1 : 0);   // back to dry where the weather changes during a run (setWeather)
      }
      if (world) {
        world.group.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (m.emissiveMap) { m.userData.emi0 ??= m.emissiveIntensity; m.emissiveIntensity = L.windows ? m.userData.emi0 : 0; } });
        world.places && life?.setLook({ time, season: cond?.season ?? "summer", windows: L.windows, key, horizon: farColours(time, cond?.season) });
        farland?.setLook({ time, season: cond?.season ?? "summer" }); sight = sightIn(cond?.weather);
        if (time !== "day" && !lamps && scn) { lamps = buildLamps(scn, world.places?.lamps); world.group.add(lamps); }
        if (lamps) lamps.visible = time !== "day";
        scenery?.settle(lamps);
      }
    },
    setScene(sc) {
      lamps = null; scn = sc;
      if (world) scene.remove(world.group);
      if (actors) scene.remove(actors.group);
      if (beams) scene.remove(beams.group);
      world = buildWorld(sc);
      scene.add(world.group);
      wetLights?.dispose(); wetLights = null;
      if (lean && world.places && world.materials.asphalt) { wetPavement(world.materials.asphalt); wetLights = newWetLights(scene); }
      actors?.fleet?.dispose(); scenery = null; points = null;
      farland?.dispose(); farland = lean && world.places ? newFarLand(scene, world) : null;
      { const bank = sc.lay ? bankOf(sc.lay) : null; if (bank && world.places) bankWorld(world, farland, bank); }   // BANKED CURVES (game/bank.js): the finished world tilted into its bends, once the far land has been laid from it and before the scenery is cut up
      if (lean) scenery = newScenery(world);
      meadow?.dispose(); meadow = lean && world.places && world.land ? newMeadow(scene, world) : null;
      life?.dispose(); life = world.places ? newPlaceLife(scene, Object.assign(world.places, { tintLand: world.tintLand })) : null;
      lotLife?.dispose(); lotLife = world.places?.lots?.length ? newLotLife(scene, world.places.lots, world.bank?.lift ?? null) : null;   // THE TRAVEL CENTER'S people, smoke and lights (lotlife.js)
      actors = newActors(scene); actors.time = time;
      if (lean) useFleet(actors);
      beams = newBeams(scene);
      snowTracks?.dispose(); snowTracks = sc.roadLooks ? newSnowTracks(scene) : null; snowTracks?.setTime(time); plowStrip?.dispose(); plowStrip = sc.roadLooks ? newPlowStrip(scene) : null;   // on a lap with side roads: any run there can meet snow or heavy rain
    },
    /* WEATHER THAT CHANGES DURING A RUN (game/conditions.js skyAt; Jay, 20 December): part way through a change, `k` = { from, to, f }, the sky's grey, the sun's dimming and the wet road are mixed f of the way
       from the one weather to the other; between changes they are the weather's own, as setTime left them. Cheap: colours and two numbers, no walk of the world. setTime still sets the look's key (the
       Night Raster dresses by it) when the weather that is the more changes. */
    setWeather(k) {
      if (!k || !cond) return;
      const L = LOOKS[time], mix = (a, b) => a + (b - a) * k.f, o = mix(OVERCAST[k.from] ?? 0, OVERCAST[k.to] ?? 0), wet = mix(isWet(k.from) ? 1 : 0, isWet(k.to) ? 1 : 0);
      air0.set(L.sky).lerp(new THREE.Color(GREY_SKY[time]), o); scene.background.copy(air0); scene.fog.color.copy(air0); veil = veilOf(o); grey = o; wetNow = wet;
      sunI = sun.intensity = L.sunI * (1 - DIM_SUN * o);
      sight = sightIn(k);
      const A = world?.materials?.asphalt;
      if (A) wetRoad(A, wet);
    },
    /* p = { size: { w, h }, k, cam: { x, y, z }, rot, offset, actors, t, lights, beams, ghost }; with `low` = { heading, fogNear, fogFar } (slice 30) the frame is the low perspective camera at the car `cam`, and the haze is the car's own.
       With `low.raster` as well, the frame is NIGHT RASTER (nightraster/post.js): the world dressed once, the light trails, and the scene drawn small, hazed in steps and blown up; three's own fog is
       pushed out of the way because the pass does the haze. Where the pass cannot be compiled the frame is drawn as before.
       With `low.sixteen` as well as `low.raster`, it is THE 16-BIT LOOK (sixteen/pass.js), which stands where Night Raster's pass does and is dressed by the same code.
       With `low.dash` instead (game/dashcam.js), the frame is THE DASHCAM's: the scene drawn into a smaller target with three's own fog, and dashpost.js's pass over it. Never both: Night Raster wins. */
    frame(p) {
      if (!world) return;
      const bank = p.low ? world.bank ?? null : null; if (bank) p = onBank(p, bank);   // the sim's road is level from side to side: what stands on it is raised onto the drawn one
      beams.lift = bank?.lift ?? null; if (snowTracks) snowTracks.lift = beams.lift; if (plowStrip) plowStrip.lift = beams.lift;
      if (p.size.w !== w || p.size.h !== h) { w = p.size.w; h = p.size.h; renderer.setSize(w, h, false); }
      size.w = w; size.h = h;
      const low = p.low ?? null, c0 = p.cam;
      const nr = !!(low && low.raster), dc = !!(low && low.dash && !nr);
      if (dc && !dash) dash = newDashcam(renderer);
      const pap = nr && !!low.paper, six = nr && !!low.sixteen && !pap;
      if (nr && raster && (six !== sixteen || pap !== paperOn)) { raster.dispose(); raster = null; sprites?.dispose(); sprites = null; cards?.dispose(); cards = null; if (dressGroup) undress(world, dressGroup); dressGroup = dressed = null; }   // a stage that changes its look
      WEAR.uSoft.value = six ? 1.2 : nr ? SOFTER : 0; WEAR.uWear.value = pap ? 0.35 : six ? 0.6 : 1; paperOn = pap; PAPER.uPaper.value = pap && (!raster || raster.ok) ? 1 : 0; solid(PAPER.uPaper.value > 0, THREE.NoBlending, THREE.CustomBlending); PAPER.uBeat.value = ((p.t ?? 0) * BPM / 60) % 512;   // softer still, and less of it, where a pixel is bigger and everything is painted in a few tones
      sixteen = six; bright = six ? LIT[time] : 1; if (!six) setGlow(1); tintBeams(six ? BEAM_TINT[time] : null);
      if (nr && !raster) { raster = pap ? newPaper(renderer) : six ? newSixteen(renderer) : newRaster(renderer); trails ??= newTrails(scene); far ??= newFarCars(scene); }
      if (nr && (dressed !== world || dressGroup?.userData.time !== key)) { if (dressed === world) undress(world, dressGroup); dressGroup = dressWorld(world, scn ?? {}, key, pap ? paperLook : six ? sixteenLook : undefined); dressGroup.updateMatrixWorld(true); dressed = world; points = null; }   // dressed again for another time of day
      if (six && raster.ok) sprites ??= newSprites(renderer, scene);
      const flat = !!sprites && six && raster.ok && !!actors.fleet;   // the main picture's vehicles and trees are sprites
      if (trails) { far.points.visible = nr && raster.ok && !flat && !pap; trails.mesh.visible = nr && raster.ok && !six && !pap; }
      const air = low && farland ? Math.max(low.fogFar, sight) : low ? low.fogFar : 0, seen = !!(low && farland && air > low.fogFar);   // the land's haze and the traffic's (farland.js); one and the same where there is no far view
      CAR_HAZE.uCar.value.set(...(seen ? [low.fogNear, low.fogFar] : [1e6, 1e6 + 1])); CAR_HAZE.uSolid.value = nr && raster?.ok ? 1 : 0;
      if (low) {
        lowCamera ??= newLowCamera();
        applyLowView(lowCamera, { car: p.cam, heading: low.heading, size: dc && low.band ? { w, h: low.band.h } : size, far: air + 100, ...(low.lens ? { lens: low.lens } : {}), ...(world.land ? { ground: world.groundAt } : {}), ...(bank ? { lean: bank.slope(p.cam.x, p.cam.y, (low.heading * Math.PI) / 180) * (low.dash ? 1 : CAM_LEAN) } : {}), ...(low.eye ? { eye: bank ? { ...low.eye, up: bank.lift(low.eye.tx, low.eye.ty) } : low.eye } : {}) });
        if (lotLife) lotLife.update(lowCamera, c0.x, c0.y, p.lotT ?? p.t, p.pit, deep ? time : null);
        lowCamera.userData.reach = low.fogFar + 100;   // how far the near world is drawn
        if (low.cockpit || cockpit) (cockpit ??= newCockpit(scene)).update(lowCamera, dc ? low.cockpit ?? null : null, time === "night");   // the cockpit rides on the camera, shown only when asked
        scene.fog.near = nr && raster.ok ? 1e6 : low.fogNear; scene.fog.far = nr && raster.ok ? 1e6 + 1 : air;
      } else {
        applyView(camera, { k: p.k, cam: p.cam, rot: p.rot, size, offset: p.offset });
        scene.fog.near = FOG0.near; scene.fog.far = FOG0.far;
      }
      const c = p.cam;
      /* THE WEIGHT OF THE TRAFFIC (heft.js), in the deep look alone: the springs under every car, and the eye that rides on the player's */
      if (lean && low && !nr && !dc && fx.deep && fx.heft) { (heft ??= newHeft()).step(p.actors, p.t ?? 0); if (!low.eye && !low.still) heft.ride(lowCamera); } else if (heft) { heft.clear(); kickup?.clear(); heft = null; }
      /* THE DEEP LOOK: its own light and sky, in this look alone; what another look finds afterwards is as setTime left it */
      { const now = lean && !!low && !nr && !dc && fx.deep; if (!now) RICH.uRich.value = RICH.uCloud.value = 0;   // every stage reads the one switch, and the last run may have left it on
      if (now || deep) {
        if (now) { paintAll(renderer); paintLeaves(renderer); }
        if (typeof window !== "undefined" && renderer.setPixelRatio && (pace ??= newPace(renderer, KEPT_PACE)).step(now, performance.now())) renderer.setSize(w, h, false);   // fewer pixels where the phone cannot keep up (pace.js)
        const K = now ? DEEP[time] : LOOKS[time]; deep = now; RICH.uRich.value = now ? 1 : 0; RICH.uT.value = (p.t ?? 0) % 100000; RICH.uSun.value.copy(K.at); RICH.uCloud.value = now ? K.cloud * (1 - grey) : 0;
        hemi.color.set(K.hemiSky); hemi.groundColor.set(K.hemiGround); hemi.intensity = K.hemi * (now ? 1 + 0.3 * grey : 1); sun.color.set(K.sun); sunI = sun.intensity = K.sunI * (1 - DIM_SUN * (now ? 1.25 : 1) * grey); sunAt.copy(K.at); renderer.toneMappingExposure = K.exposure; lookNow = now ? { ...K, hemi: hemi.intensity } : null;
        scene.background.copy(now ? (sky ??= newSky(scene, renderer)).show(true, time, grey) : air0); scene.fog.color.copy(scene.background); if (!now) sky?.show(false);
      } }
      sun.target.position.set(c.x, c.z ?? 0, c.y);
      if (deep) { const a = (low.heading * Math.PI) / 180; sun.target.position.x += Math.cos(a) * DEEP_AHEAD; sun.target.position.z += Math.sin(a) * DEEP_AHEAD; snap(sun.target.position, sunAt); }   // the shadows are where the eye looks, most of them ahead of the car
      sun.position.copy(sun.target.position).addScaledVector(sunAt, 160);
      sun.target.updateMatrixWorld();
      /* SLICE 35: the cues turn with the camera (its right, in three's frame) and the lamps read the time of day */
      const e = (low ? lowCamera : camera).matrixWorld.elements;
      /* THE REAR-VIEW MIRROR (game/mirror.js) is one of the eyes: its camera is aimed now, before the fleet and the scenery choose what to draw, or what only the mirror sees would be missing from it. */
      const mirrorOn = !!(low && p.mirror && canMirror(renderer));
      if (mirrorOn) (mirror ??= newMirror(renderer)).aim(p.mirror); else mirror?.stale();
      const redraw = mirrorOn && mirror.due(p.mirror);   // its picture is drawn again every MIRROR.every-th frame, and laid on the screen every one
      const eyes = [low ? lowCamera : camera, ...(p.eyes ?? []), ...(redraw ? [mirror.camera] : [])];   // `p.eyes`: any other camera this frame's scene will be drawn through, so what only it sees is there too
      scenery?.show(low ? eyes : null, sun.target.position);
      if (wetLights) { wetLights.begin(low && fx.wet ? wetNow : 0, eyes[0].position, world.groundAt, { near: low?.fogNear ?? 100, far: low?.fogFar ?? 300, of: six ? PICTURE.shineOf : 1, most: six ? PICTURE.shine[time] : 0 }, p.t); if (actors.fleet) actors.fleet.lights = wetLights; }
      const glowK = lean && low && !low.dash && fx.glow ? BLOOM.strength[time] : 0; if (actors.fleet) actors.fleet.soft = glowK > 0;
      const place = low && life ? life.update(eyes, low.fogFar, p.t, scene.background, veil, !(nr && raster.ok), air, wetLights) : null;   // the woods, the other carriageway's cars, the turbines, the horizon
      meadow?.update(deep, eyes[0], cond?.season);
      if (farland) { if (low) farland.update(lowCamera, low.fogFar + 100, air, nr && raster.ok ? 240 : h * renderer.getPixelRatio(), nr && raster.ok); else farland.group.visible = false; }
      {   /* INSIDE A TUNNEL the cars are lit by its lamps, brighter under each: by day the hill's shadow has taken the sun already, and at dusk and by night, when nothing built casts one, the sun or the moon is put out */
        const L = lookNow ?? LOOKS[time], k = place?.lit ?? 0; if (hemi.userData.unfilled != null) { hemi.intensity = hemi.userData.unfilled; hemi.userData.unfilled = null; }
        if (k > 0 || hemi.userData.in) { hemi.intensity = L.hemi + (0.75 + 1.1 * (place?.lamp ?? 0) - L.hemi) * k; hemi.color.set(L.hemiSky).lerp(LAMPLIGHT, k); hemi.groundColor.set(L.hemiGround).lerp(LAMPLIGHT, k * 0.5); sun.intensity = time === "day" ? sunI : sunI * (1 - k); hemi.userData.in = k > 0; }
        if (bright !== 1 || hemi.userData.lit) { if (!(k > 0)) hemi.intensity = L.hemi; hemi.intensity *= 1 + (bright - 1) * (1 - k); sun.intensity = sunI * bright * (time === "day" ? 1 : 1 - k); hemi.userData.lit = bright !== 1; }
        const kept = SHADE[time] * (place?.shade ?? 0) * (1 - k);   // under the trees of a mountain road the sky is half hidden, and the light dimmer (Jay, 26 December: "a dim mountain trail")
        if (kept > 0 || hemi.userData.woods) { if (!(k > 0) && bright === 1) { hemi.intensity = L.hemi; sun.intensity = sunI; } hemi.intensity *= 1 - kept; sun.intensity *= 1 - 0.5 * kept; hemi.userData.woods = kept > 0; }
        if (six) setGlow(PICTURE.glow[time] * (1 + (PICTURE.glowIn - 1) * k));
        if (six && k > 0) hemi.intensity *= 1 + (PICTURE.inTunnel * PICTURE.lit[time] - 1) * k;   // its lamps light a car as far as the hour would, whatever the hour is: the pass divides the hour out
        if (deep && time !== "day" && lotLife) {   /* THE TRAVEL CENTER BY NIGHT, in the deep look: its lights reach what stands there and not only the ground, warm from the store and back off the pavement */
          const on = lotLife.nearBy(eyes[0].position.x, eyes[0].position.z); if (on > 0) { hemi.userData.unfilled = hemi.intensity; hemi.intensity *= 1 + 1.5 * on; hemi.color.set(L.hemiSky).lerp(LOTLIGHT, 0.6 * on); hemi.groundColor.set(L.hemiGround).lerp(LOTLIGHT, 0.45 * on); hemi.userData.in = true; } }
        if (p.fill && !six) { hemi.userData.unfilled = hemi.intensity; hemi.intensity *= p.fill; }   // `p.fill`: more light on everything, where a paint is being looked at (game/stopplay.js BAY_CAR)
      }
      {   /* what paint, glass and a wet road reflect now */
        const k = place?.inside ?? 0; setSky(time, { o: grey, grey: GREY_SKY[time], inside: k, on: lean && low && fx.gloss ? 1 : 0 }); GLOSS.uWet.value = low && fx.wet ? wetNow * (1 - k) : 0;
        const near = time === "day" ? null : world.places?.lamps; { const h = low ? (low.heading * Math.PI) / 180 : 0; setLamps(near, c.x + Math.cos(h) * LAMPS_AHEAD, c.y + Math.sin(h) * LAMPS_AHEAD, SKIES[time].lamp); };
        if (near && wetLights?.open) { const S = world.places.site, snowy = cond?.season === "winter", here = S.unroll(eyes[0].position.x, eyes[0].position.z).off;   // with snow on the median, a lamp across it shines on its own side alone
          for (const l of near) if (Math.abs(l.x - c.x) < 150 && Math.abs(l.y - c.y) < 150) { const off = S.unroll(l.x, l.y).off; wetLights.add(l.mast ? "mast" : "lamp", l.x, l.z + l.h, l.y, 0, 0, l.mast ? 1.4 : 0.4, 1, off > 0 ? pastRight : pastLeft, snowy ? S.acrossTo(off, here) : 1, S.roadBy); } }
      }
      actors.fleet?.begin(eyes, c.x, c.z ?? 0, c.y, SHADOW_REACH / Math.max(0.2, sunAt.y) + 10, redraw ? mirror.camera : null);
      /* The headlight beams on the road (slice 35, beams.js): `p.beams` = { world, poses (every vehicle), strength, only (the ids drawn, or null), reach }; absent, none is drawn (the plain 2D look draws its own, beam.js drawBeams). */
      if (p.beams) updateBeams(beams, p.beams.world, p.beams.poses, p.beams.strength * (six ? PICTURE.beam[time] : 1), p.cam, p.beams.reach ?? DRAW_M, p.beams.only ?? null, lean ? eyes : null); else updateBeams(beams, null, [], 0, p.cam);
      if (p.glow || underglow) (underglow ??= newUnderglow(scene)).update(p.glow ?? null, world.land ? world.standAt : null, bank);   // the light under the player's car (underglow.js)
      actors.lit = lean ? lightOnCars(litCars, beams.list, p.beams?.poses ?? [], p.beams ? p.beams.strength : 0) : null;   // and on the vehicles in them (carlight.js)
      if (bank && actors.lit) for (const l of actors.lit.values()) l.z += bank.lift(l.x, l.y);
      actors.time = time; actors.right = [e[0], e[1], e[2]]; actors.eye = camera.position; actors.groundAt = world.land ? world.standAt : null; actors.held = world.held ?? null; actors.slopeAt = bank?.slope ?? null;
      actors.heft = heft; if (heft) (kickup ??= newKickup(scene)).update(p.actors, p.t ?? 0, heft, { wet: wetNow, snow: p.tracks?.world?.bare ? 1 : cond?.weather === "snow" ? 0.7 : 0, night: time === "night" ? 1 : time === "dusk" ? 0.25 : 0, inside: place?.inside ?? 0, air: scene.fog.color, eye: lowCamera.position });
      updateActors(actors, p.ghost ? [...p.actors, p.ghost] : p.actors, p.t); actors.fleet?.end(); wetLights?.end();   // the best run's ghost (game/runghost.js), drawn with the cars but kept out of the beams, the trails and the far stand-ins
      plowStrip?.update(p.tracks?.world ?? null, p.t, p.tracks?.poses ?? []);
      snowTracks?.update(p.tracks?.poses ?? [], p.t, p.tracks?.under ?? null);   // `p.tracks` = { poses (every vehicle, drawn or not), under }: the marks their wheels leave in snow
      if (lean) packBeams(beams);
      if (lean) points ??= pointsIn(scene);
      setLights(world, p.t, p.lights);
      const isReady = readyFor(low);
      if (nr && raster.ok) {
        if (!six && !pap) { trails.update(p.actors, p.t, lowCamera, key); }  if (!flat && !pap) far.update(p.actors, lowCamera, key);
        const back = flat ? layFlat(p, low, air, place) : pap ? layCards(air, place) : null;
        raster.render(scene, lowCamera, { w, h, heading: low.heading, fogNear: low.fogNear, fogFar: air, cars: seen ? [low.fogNear, low.fogFar] : null, airy: AIRY_RASTER[time], points, time: key, place, veil, glow: pap ? 0 : glowK, t: p.t, ...(six || pap ? { light: { ...COL[time], hemi: LOOKS[time].hemi * bright, sunI: sunI * bright } } : {}) });
        back?.();
      }
      else if (dc && dash.ok) dash.render(scene, lowCamera, { w, h, time, band: low.band ?? null });   // upright, the picture is a band (game/dashcam.js dashBand) and the camera takes its shape, above
      else renderer.render(scene, low ? lowCamera : camera);
      if (glowK > 0 && !(nr && raster.ok)) { const pr = renderer.getPixelRatio(); (bloom ??= newBloom(renderer)).overScreen(Math.floor(w * pr), Math.floor(h * pr), glowK); }   // Night Raster lays its own, above
      /* THE REAR-VIEW MIRROR (game/mirror.js): `p.mirror` = { rect, from, to, fov, far }, drawn last, into its strip, in the main picture's haze (not with a check's stand-in renderer, which cannot draw into a target). */
      if (mirrorOn) {
        if (redraw) actors.fleet?.glass(true);
        const far0 = farland?.group.visible; if (farland) farland.group.visible = false;   // the mirror keeps its own short haze
        mirror.render(scene, { ...p.mirror, ...((six || pap) && raster.ok ? { glass: raster.glass } : {}), fog: p.mirror.fog ?? { near: low.fogNear, far: low.fogFar } }, size, redraw); if (redraw) actors.fleet?.glass(false); if (farland) farland.group.visible = far0;
      }   // the road's own haze this frame (HighwayRun hazeNow, from the car's speed)
      isReady?.();
    },
    dispose() { RICH.uRich.value = RICH.uCloud.value = PAPER.uPaper.value = 0; kickup?.dispose(); cards?.dispose(); sky?.dispose(); meadow?.dispose(); underglow?.dispose(); lotLife?.dispose(); mirror?.dispose(); wetLights?.dispose(); bloom?.dispose(); snowTracks?.dispose(); plowStrip?.dispose(); life?.dispose(); farland?.dispose(); actors?.fleet?.dispose(); cockpit?.dispose(); dash?.dispose(); raster?.dispose(); sprites?.dispose(); trails?.dispose(); far?.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
  return api;
}
