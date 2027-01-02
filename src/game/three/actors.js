/* =====================================================================
   THE ROAD USERS IN 3D (WORK-game-slice16 section 1): one group of code-built meshes for every vehicle and person the 2D path already draws, placed from the
   poses `actorsOf` (apps/MapRoad.jsx) hands drawFrame -- the same array, so a car is where the 2D look puts it, at the same heading, with the same body motion
   (a.body = { roll, pitch, pivot }), the same colours, brake lamps and indicators. Sized from `VEHICLES` (sim/traffic.js) through the pose's own length,
   width and height. One group per actor, kept and reused by id; one that is not in the list is hidden, and DROPPED once it has been missing for DROP_AFTER
   updates in a row (code review, 13 December: Endless spawns cars ahead and retires them behind for as long as a run lasts, and a hidden group is still walked
   by three every frame and kept in `byId`, so memory and frame time grew through a run). The parts are shared geometries and materials, so dropping a group
   frees nothing that another car uses; a car that comes back after it was dropped is simply built again.
   ===================================================================== */
import { PLOW_PAINT } from "../sideroads.js";
import { newFleet } from "./fleet.js";
import { HOT_PAINT } from "../hothead.js";
import * as THREE from "three";
import { buildTail } from "./exhaustparts.js";
import { ADD_LIGHT } from "./kit.js";
import { VEHICLES } from "../../sim/traffic.js";
import { PERSON_COLOURS } from "../../iso/gamelook.js";
import * as TX from "./textures.js";
import { shine } from "./gloss.js";
import { patrolOf, patrolLights, lightBar } from "./patrol.js";
import { CARS, CAR_IDS, BODY_IDS, DEFAULT_CAR } from "../cars.js";

/* The reference cars the sizes fall back to when a pose carries none (a car is 4.5 by 1.8). */
const CAR = VEHICLES.car;
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  wheel: new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 12, 9),
};
GEO.wheel.rotateX(Math.PI / 2);
const MATS = new Map();
const matOf = (hex, extra = {}) => { const k = hex + JSON.stringify(extra); let m = MATS.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, metalness: 0.25, flatShading: false, ...extra }); MATS.set(k, m); } return m; };
const GLASS = new THREE.MeshStandardMaterial({ color: 0x1b2632, metalness: 0.5, roughness: 0.15 });
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });   // casts the sun's shadow and draws nothing (slice 24)
const DARK = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.6, metalness: 0.2 });
const TIRE =new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 });
const HEAD = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffd9a0, emissiveIntensity: 1.1 });
const TAIL_OFF = new THREE.MeshStandardMaterial({ color: 0x4a0c0c, emissive: 0xff2a1a, emissiveIntensity: 0.25 });
const TAIL_ON = new THREE.MeshStandardMaterial({ color: 0xff2a1e, emissive: 0xff2a1a, emissiveIntensity: 2.6 });
const AMBER_OFF = new THREE.MeshStandardMaterial({ color: 0x3a2a08, emissive: 0xffb020, emissiveIntensity: 0.0 });
const AMBER_ON = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xffb020, emissiveIntensity: 3.2 });

/* SLICE 35 (Jay, 9 December: "taillights appearing brighter instead of looking like DRLs. Turn signals should be more obvious"). All of these numbers are [invented, for Jay].
   BY NIGHT AND DUSK a running tail is LIT: a clearly red lamp (TAIL_RUN, emissive 1.6 against the daytime's unlit 0.25 and the brake's 2.6) with a small glow sprite; braking is brighter and bigger (the emissive 2.6, a glow 2.1 times the
   width). By day a running tail stays unlit and braking stays as it was, with no glow. The head lamps carry a glow at night and dusk. An indicator is a larger lamp, and an amber glow sprite that pulses while it is lit, day and night.
   A faint red pool lies on the road behind a braking vehicle at night and dusk. All of it is drawing: nothing here is read by the sim. */
const TAIL_RUN = new THREE.MeshStandardMaterial({ color: 0x8a1210, emissive: 0xff2a1a, emissiveIntensity: 1.6 });
export const LAMP = { head: 1.0, tailRun: 0.7, tailBrake: 1.5, blink: 1.2, pulse: 0.15, poolLen: 4.2, poolWid: 3.0, opacity: { head: 0.85, tailRun: 0.7, tailBrake: 1.0, blink: 1.0, pool: 0.4 } };
const BLINK_BOX = [0.14, 0.2, 0.34];   // m: the indicator lamp, from the old 0.07 by 0.12 by 0.2
export const CUE_SIZE = 1.6, CUE_LIFT = 0.9;   // m: the horn cue's sprite, and its height over the roof
const spriteMat = (color, opacity) => new THREE.SpriteMaterial({ color, map: TX.glow?.() ?? null, transparent: true, opacity, ...ADD_LIGHT, depthWrite: false, fog: false });
const cueMat = (name, map, flat, rotation = 0) => { const m = new THREE.SpriteMaterial({ map, color: map ? 0xffffff : flat, transparent: true, depthWrite: false, depthTest: false, fog: false, rotation }); m.userData.cue = name; return m; };
let SPR = null;
const sprites = () => (SPR ??= {
  head: spriteMat(0xfff1cf, LAMP.opacity.head), tailRun: spriteMat(0xff2a1a, LAMP.opacity.tailRun), tailBrake: spriteMat(0xff3a2a, LAMP.opacity.tailBrake), blink: spriteMat(0xffb020, LAMP.opacity.blink),
  pool: new THREE.MeshBasicMaterial({ color: 0xff2a1a, map: TX.glow?.() ?? null, transparent: true, opacity: LAMP.opacity.pool, ...ADD_LIGHT, depthWrite: false, fog: false }),
  notice: cueMat("notice", TX.cueBadge?.() ?? null, 0xf4f4f4), arrow: cueMat("arrow", TX.cueArrow?.() ?? null, 0xffb020), arrowBack: cueMat("arrowBack", TX.cueArrow?.() ?? null, 0xffb020, Math.PI),
});
const POOL_GEO = new THREE.PlaneGeometry(LAMP.poolLen, LAMP.poolWid); POOL_GEO.rotateX(-Math.PI / 2);
/* HOW STRONG the glows and the brake pools are drawn, 1 as made: the 16-bit look asks for less (three/stage.js), since on its flat colours a full one is a blot. The materials are shared by every stage, so each frame says. */
let glowK = 1;
export function setGlow(k) { if (k === glowK) return; const S = sprites(); for (const n of ["head", "tailRun", "tailBrake", "pool"]) S[n].opacity = LAMP.opacity[n] * k; glowK = k; }
const glowAt = (mat, size, x, y, z) => { const sp = new THREE.Sprite(mat); sp.scale.set(size, size, 1); sp.position.set(x, y, z); sp.visible = false; sp.renderOrder = 3; return sp; };
const SKIN = matOf(0xf1c8a0, { roughness: 0.8, metalness: 0 }), TROUSER = matOf(0x262a36, { roughness: 0.9, metalness: 0 });
const WRECK = ["#ff8a1e", "#5a2a08"];

/* THE TRAFFIC'S PAINT (slice 18). The sim gives traffic cars no colour at all (`actorsOf` passes `a.colour`, which only a rival, a crash or the player sets), so the
   first 3D look painted every one #cccccc, and under the dusk's bright light that read as near-white. The 2D look names a car by its number from CAR_COLOURS (iso/draw.js,
   five hues); the 3D look does the same with the sketch's range, chosen by the car's id so a car keeps its colour for the whole round. The player's car is #f4f4f2 and
   nothing here is within reach of it: the lightest paint is the cream, at a lightness well under the player's. */
export const TRAFFIC_PALETTE = ["#8e1b22", "#1d3557", "#2d5a3d", "#c9b98a", "#8d939a", "#c99a2e", "#6b4428", "#5f9bd0", "#1a1c20"];   // deep red, navy, forest, cream, silver, mustard, brown, sky blue, black
export const PLAYER_PAINT = "#f4f4f2";
const idHash = (a) => { const s = String(a.id ?? a.n ?? 0); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
/* The player keeps theirs and a wreck keeps its hazard flash (both carry meaning); every other car is painted from the palette. A rival's own colour (sim/rivals.js; Brenda's is a pale pink) is not used: the game strips rivals' names, so the colour would be an anonymous pale car beside the player. */
/* A reckless driver (game/hothead.js) is painted HOT_PAINT, so it can be told from the traffic it weaves through, and a challenger (game/race.js) their own colour (sim/rivals.js); a wreck still flashes first. One of the traffic the police are about to be after (game/police.js; `a.plain`) looks like anybody else. */
export const paintOf = (a) => (a.kind === "plow" && !a.crashed ? PLOW_PAINT : a.player || a.crashed ? a.colour ?? PLAYER_PAINT : a.hot && !a.plain ? a.colour ?? HOT_PAINT : TRAFFIC_PALETTE[idHash(a) % TRAFFIC_PALETTE.length]);

/* THE BLENDER RIG (Jay, 14 December: "Model the truck"). The rig's tractor ("rigcab") and trailer can be drawn from a model made in Blender (tools/blender/build_rig.py ->
   src/game/three/models/rig.glb, loaded in the browser by rigmodel.js) in place of the boxes below. The model is built to rig.js RIG's own sizes, its origin at the centre on the
   road and its axles where the boxes put theirs, so nothing the sim reads changes: only the drawing. `setRigModel` hands the loaded templates in ({ rigcab, trailer }, each with
   userData.size = [length, height, width]); `setRigModelOn` is the car choice's switch. Without a model (not loaded yet, a check in node, or the switch off) the boxes are drawn,
   and a group built one way is rebuilt the other way when either changes (updateActors). */
let RIG_MODEL = null, RIG_MODEL_ON = true;
export function setRigModel(m) { RIG_MODEL = m ?? null; }
export function setRigModelOn(on) { RIG_MODEL_ON = !!on; }
export const rigModelFor = (kind) => (RIG_MODEL_ON && RIG_MODEL && (kind === "rigcab" || kind === "trailer") ? RIG_MODEL[kind] ?? null : null);
/* The model's materials by name: the four the boxes share take the game's own (Paint is the chosen paint, and on the trailer the stripe takes the cab's paint, `a.stripe`); the rest keep the model's. */
function dressModel(tpl, a, paint, L, W, H, root, body, paintParts) {
  const [l0, h0, w0] = tpl.userData.size ?? [L, H, W];
  const look = tpl.clone(true), shade = tpl.clone(true);
  for (const g of [look, shade]) g.scale.set(L / l0, H / h0, W / w0);
  const stripe = a.kind === "trailer" ? matOf(new THREE.Color(a.stripe ?? PLAYER_PAINT).getHex()) : paint;
  look.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.material?.name ?? "";
    if (n === "Paint") { o.material = stripe; if (a.kind !== "trailer") paintParts.push(o); }
    else if (n === "Glass") o.material = GLASS;
    else if (n === "Dark") o.material = DARK;
    else if (n === "Tire") o.material = TIRE;
    o.castShadow = false; o.receiveShadow = true;
  });
  /* the shadow is cast by the body at rest, as the boxes' `bp` casters are (slice 24) */
  shade.traverse((o) => { if (o.isMesh) { o.material = SHADOW_ONLY; o.castShadow = true; o.receiveShadow = false; } });
  body.add(look); root.add(shade);
}

/* THE BLENDER CARS (Jay, 14 December: the fifteen cars and the traffic "with updated models", in a few made-up brands; 15 December: "Truck's good, start cars"). Every car can be drawn
   from a model made in Blender (tools/blender/build_cars.py -> models/cars.glb, loaded in the browser by carmodels.js): the player's from its own id in cars.js (`a.carId`, which
   HighwayRun.js sets; the rounds' car, which has none, is DEFAULT_CAR's), and a traffic car from TRAFFIC_MODEL_IDS by its id, so it keeps its body for as long as it is on the road.
   Every model is built to the sim's 4.5 by 1.8 m car and is drawn at the pose's own length and width; its HEIGHT is the model's own, since the brands' cars differ in height
   and the sim reads none of it. The models carry their own lamps (materials Head and Tail), which light as the boxes' do; the glows and indicators sit at the lamp places the
   model names (userData.head / tail: [x, height, half-spread], three's axes). Without models (not loaded, a check in node, or the switch off) the boxes below are drawn. */
export const TRAFFIC_MODEL_IDS = ["hatch", "wagon", "citycar", "fastback", "estate", "sportsedan", "pickup", "van", "crossover"];   // the Economy and Sedan cars and three everyday bodies [invented, for Jay: the brand plan, 14 December]
export const CAR_MODEL_IDS = [...BODY_IDS, "pickup", "van", "crossover"];   // the fifteen bodies (cars.js BODY_IDS: each car is drawn with its `body`) and three traffic ones
let CAR_MODELS = null, CAR_MODELS_ON = true;
export function setCarModels(m) { CAR_MODELS = m ?? null; }
export function setCarModelsOn(on) { CAR_MODELS_ON = !!on; }
/* A street racer or a driver who swims (game/race.js, game/swim.js) is in a sports car, the body it says it drives (`a.drives`, one of BODY_IDS): drawn from the traffic's nine, Victor could come past in a van. */
/* THE GARAGE'S CARS (Jay, 22 December: "Test build first"): a player's car that has its own model built to CAR-DESIGN.md (tools/blender/export_heroes.py -> models/heroes.glb,
   named hero_<car id>) is drawn with it once it has loaded; any other car, and every car before then, with its body as before. */
const playerModelId = (a) => { const id = CAR_IDS.includes(a.carId) ? a.carId : DEFAULT_CAR; return CAR_MODELS && CAR_MODELS[`hero_${id}`] ? `hero_${id}` : CARS[id].body; };
export const carModelIdOf = (a) => ((a.kind ?? "car") !== "car" || a.ped ? null : a.player || a.runGhost ? playerModelId(a) : a.drives ? a.drives : TRAFFIC_MODEL_IDS[(idHash(a) >>> 8) % TRAFFIC_MODEL_IDS.length]);   // the hash shifted, so a body and its paint (TRAFFIC_PALETTE, also nine) do not always come together
export const carModelFor = (a) => { if (!CAR_MODELS_ON || !CAR_MODELS) return null; const id = carModelIdOf(a), tpl = id ? CAR_MODELS[id] ?? null : null; return tpl && a.police ? patrolOf(tpl)[a.police === 2 ? 1 : 0] : tpl; };   // the police car's markings and light bar (patrol.js)
/* THE PARTS THAT COME OFF (Jay, 16 December: "some body damage/lost parts on impact"; he picked the parts built in Blender, a test on the Economy hatch first). A damage car's
   model (tools/blender/build_cars.py DAMAGE) comes with its core and its parts (bumpers, hood, boot, roof, doors, mirrors, wing, wheels) as well as the whole car, handed in by carmodels.js. A car is drawn
   whole until it crashes; then it is drawn as its core and the parts it keeps, and the parts on the side that was hit are thrown as debris. All of it is drawing: the sim's
   car, its footprint, its slide and the score never see it. The debris flies, bounces and slides on the road by its own few lines of motion here, and nothing runs into it. */
const CAR_PARTS = new WeakMap();
export function setCarParts(tpl, parts) { if (tpl) CAR_PARTS.set(tpl, parts); }
/* THE UPGRADES ON THE CAR (Jay, 17 December: the player upgrades the car "and can see the change in appearance clearly"; upgrades.js). Each car's model carries one object per slot and
   level (tools/blender/build_cars.py upgrades(), NAME+engine1 and so on), handed in by carmodels.js. A car with upgrades (`a.ups`, HighwayRun.js and the showcase set it) is drawn as:
   - ENGINE: its levels' parts, each kept as the next is added (a hood part, then the exhausts, then an air scoop);
   - BRAKES 1 and 2: an upgraded wheel (an open rim, a disc and yellow calipers; bigger at level 2) in the place of each stock wheel; BRAKES 3 keeps level 2's and adds cooling ducts;
   - HANDLING 1: the body DROP lower on its wheels; 2 adds a splitter and skirts; 3 a tall rear wing in the place of any stock wing.
   Where the wheels change or the body drops, the car is drawn from its core and its parts (as a broken car is) in place of the whole model. A crash breaks it back to the stock parts
   (breakCar), so the upgrades go with the crash. Drawing only: the sim never sees any of it. */
const CAR_UPS = new WeakMap();
export function setCarUps(tpl, ups) { if (tpl) CAR_UPS.set(tpl, ups); }
export const UP_DROP = 0.045;   // m the body sits lower at Handling 1 and up [invented, for Jay: seen from the chase camera, within the tyres' sidewalls]
const WHEELS = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
const centreOf = (node) => { const c = new THREE.Vector3(); new THREE.Box3().setFromObject(node).getCenter(c); return c; };
/* The upgraded look of a car model, or null when the car is stock or its model carries no upgrade parts. */
/* An engine part's shapes without its tailpipes: whatever is chrome or dark at the car's tail (made once a part). */
const BARE = new WeakMap();
function withoutTips(node) {
  if (!node || BARE.has(node)) return node && BARE.get(node);
  const out = node.clone(true), v = new THREE.Vector3(); out.updateMatrixWorld(true);
  out.traverse((o) => {
    if (!o.isMesh || !/^(Chrome|Gap)/.test(o.material?.name ?? "") || !o.geometry.index) return;
    const g = o.geometry, ix = g.index, p = g.attributes.position, keep = [];
    for (let k = 0; k < ix.count; k += 3) { let x = 0, y = 0; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(p, ix.getX(k + j)).applyMatrix4(o.matrixWorld); x += v.x / 3; y += v.y / 3; } if (!(x < -1.9 && y < 0.55)) keep.push(ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)); }
    if (keep.length !== ix.count) { o.geometry = g.clone(); o.geometry.setIndex(keep); }
  });
  BARE.set(node, out); return out;
}
function upgradedLook(tpl, ups, ownTips = false) {   // `ownTips`: a muffler fitted by hand brings its own tips, so the engine parts' are left off
  const U = CAR_UPS.get(tpl), P = CAR_PARTS.get(tpl);
  if (!U || !ups || !(ups.engine || ups.brakes || ups.handling)) return null;
  const look = new THREE.Group(), body = new THREE.Group();
  look.add(body);
  const add = (node, to = body) => { if (node) to.add(node.clone(true)); };
  const apart = (ups.brakes > 0 || ups.handling > 0) && P;
  if (apart) {
    add(P.core);
    for (const [name, node] of Object.entries(P.parts)) {
      if (WHEELS.includes(name)) { if (!(ups.brakes > 0)) add(node, look); continue; }
      if (name === "wing" && ups.handling >= 3) continue;
      add(node);
    }
  } else add(tpl);
  for (let n = 1; n <= Math.min(3, ups.engine ?? 0); n++) add(ownTips && n !== 2 ? withoutTips(U[`engine${n}`]) : U[`engine${n}`]);
  if (ups.brakes >= 3) add(U.brakes3);
  if (ups.handling >= 2) add(U.handling2);
  if (ups.handling >= 3) add(U.handling3);
  if (ups.brakes > 0 && P) {
    const w = U[ups.brakes >= 2 ? "brakes2" : "brakes1"];
    if (w) {
      w.userData.side ??= Math.sign(centreOf(w).z) || -1;
      for (const name of WHEELS) {
        const at = P.parts[name] && (P.parts[name].userData.at ??= centreOf(P.parts[name]));
        if (!at) continue;
        const c = w.clone(true);
        c.position.x = at.x;
        if (Math.sign(at.z) !== w.userData.side) c.scale.z = -1;
        look.add(c);
      }
    }
  }
  if (ups.handling > 0) body.position.y = -(tpl.userData.drop ?? UP_DROP);   // a garage car says how far its own suspension parts lower it
  return look;
}
export const DAMAGE = Object.freeze({
  /* Jay, 16 December, after the hatch test: "More parts, thrown farther" and "I'm looking for over the top". */
  full: 10,        // m/s of closing speed that sheds the most [invented, for Jay: over the top]
  least: 0.5,      // the share of "the most" every crash gets at least, so plenty always comes off [invented, for Jay: over the top]
  carry: 0.7,      // of the car's own velocity a part keeps as it comes off [invented: more than the wreck keeps (sim/wreck.js KEEP 0.3), so the parts fly on ahead of it]
  launch: 16,      // m/s a part is thrown away from the hit, at the most [invented, for Jay: over the top]
  up: 10,          // m/s upward, at the most [invented, for Jay: over the top]
  spin: 24,        // rad/s of tumble, at the most [invented]
  gravity: 9.8,    // m/s^2 [physics]
  bounce: 0.5,     // of the speed into the road a part keeps as it bounces [invented]
  scrub: 6,        // m/s^2 a part slows as it slides and tumbles on the road [invented: about 0.6 g]
  max: 150,        // pieces on the road at once; the oldest go first [invented, for the phone]
  keep: 120,       // s a piece stays on the road [invented]
});
const rand = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/* Which parts come off: by where the other car was (`fwd` ahead of the middle, `side` to its right, in metres) and how hard (`k`, 0 to 1). The thresholds are [invented, for Jay:
   over the top]: an end hit always takes that bumper and the hood or boot, a side hit that door, mirror and wheel; a hard hit takes nearly everything. */
export function shedOf(fwd, side, k) {
  const out = [], s = side > 0 ? "r" : "l", o = s === "r" ? "l" : "r";
  if (Math.abs(fwd) >= Math.abs(side) * 0.8) {
    const end = fwd > 0 ? "f" : "r", back = end === "f" ? "r" : "f";
    out.push(`bumper_${end}`, end === "f" ? "hood" : "boot");
    if (end === "r" || k > 0.6) out.push("wing");
    if (k > 0.45) out.push("mirror_l", "mirror_r");
    if (k > 0.5) out.push(`wheel_${end}${s}`);
    if (k > 0.7) out.push(`wheel_${end}${o}`);
    if (k > 0.8) out.push("roof", end === "f" ? "boot" : "hood");
    if (k > 0.9) out.push("door_l", "door_r", `bumper_${back}`);
  } else {
    const end = fwd >= 0 ? "f" : "r";
    out.push(`door_${s}`, `mirror_${s}`, `wheel_${end}${s}`);
    if (k > 0.5) out.push(`wheel_${end === "f" ? "r" : "f"}${s}`);
    if (k > 0.6) out.push(`bumper_${end}`, end === "f" ? "hood" : "boot");
    if (k > 0.8) out.push("roof", "wing");
    if (k > 0.9) out.push(`door_${o}`, `mirror_${o}`);
  }
  return [...new Set(out)];
}
const VEL = new THREE.Vector3(), AX = new THREE.Vector3(), QQ = new THREE.Quaternion(), BOX = new THREE.Box3(), B1 = new THREE.Box3(), M1 = new THREE.Matrix4();
/* A crashed damage car: drawn from here on as its core and the parts it keeps; the ones on the hit side thrown. `other` is the nearest vehicle at the crash. */
function breakCar(A, e, a, other) {
  const P = CAR_PARTS.get(e.tpl);
  e.broken = true;
  if (P && e.fleet) unfuse(A, e, a);   // drawn by the fleet until now: built whole again, to come apart
  if (!P || !e.look) return;
  const steady = matOf(new THREE.Color(a.player ? a.colour ?? PLAYER_PAINT : TRAFFIC_PALETTE[idHash(a) % TRAFFIC_PALETTE.length]).getHex());
  const now = e.paintParts[0]?.material ?? steady;
  e.body.remove(e.look);
  e.paintParts = []; e.lamps.tail = [];
  const look = new THREE.Group();
  look.scale.copy(e.look.scale);
  const core = P.core.clone(true);
  dressLook(core, now, e.paintParts, e.lamps); look.add(core);
  const pieces = {};
  for (const [name, node] of Object.entries(P.parts)) { const c = node.clone(true); dressLook(c, now, e.paintParts, e.lamps); look.add(c); pieces[name] = c; }
  e.body.add(look); e.look = look;
  /* where the hit came from, in the car's own frame, and how hard */
  const h = (a.heading * Math.PI) / 180, dx = (other?.x ?? a.x + Math.cos(h)) - a.x, dy = (other?.y ?? a.y + Math.sin(h)) - a.y;
  const fwd = dx * Math.cos(h) + dy * Math.sin(h), side = -dx * Math.sin(h) + dy * Math.cos(h);
  const v = e.vel ?? { x: 0, y: 0 }, ov = (other && A.byId.get(other.id)?.vel) ?? { x: 0, y: 0 };
  const closing = Math.hypot(v.x - ov.x, v.y - ov.y), k = Math.min(1, Math.max(DAMAGE.least, closing / DAMAGE.full));
  const d = Math.hypot(dx, dy) || 1, ux = -dx / d, uy = -dy / d;   // away from the other car
  const rnd = rand(idHash(a) ^ Math.round((a.x + a.y) * 10));
  e.root.updateWorldMatrix(true, true);
  const mid = e.root.getWorldPosition(new THREE.Vector3()), at = new THREE.Vector3();
  for (const name of shedOf(fwd, side, k)) {
    const piece = pieces[name];
    if (!piece) continue;
    piece.traverse((o) => { if (o.isMesh && o.material === now) { o.material = steady; const i = e.paintParts.indexOf(o); if (i >= 0) e.paintParts.splice(i, 1); } });
    /* thrown outward from the car's middle, the way it sits on the car (a front bumper forward, a mirror sideways), pushed a little away from the hit and fanned out [invented, for Jay:
       over the top]; three's x and z are the sim's x and y here, as everywhere in this file */
    piece.getWorldPosition(at);
    const ox = at.x - mid.x, oz = at.z - mid.z, ol = Math.hypot(ox, oz) || 1;
    const f = 0.5 + 0.5 * rnd(), spread = (rnd() - 0.5) * 2;
    let dx_ = (ox / ol) * 0.7 + ux * 0.3, dy_ = (oz / ol) * 0.7 + uy * 0.3;
    const dl = Math.hypot(dx_, dy_) || 1; dx_ /= dl; dy_ /= dl;
    const vx = v.x * DAMAGE.carry + (dx_ - dy_ * spread * 0.6) * DAMAGE.launch * k * f, vy = v.y * DAMAGE.carry + (dy_ + dx_ * spread * 0.6) * DAMAGE.launch * k * f;
    A.group.attach(piece);
    const obj = A.fleet?.piece(piece, e.tpl, name, steady) ?? piece;
    if (obj !== piece) { A.group.remove(piece); A.group.add(obj); obj.userData.from = e; }   // its lamps go on as its car's do
    const w = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(DAMAGE.spin * k * (0.4 + 0.6 * rnd()));
    A.debris.push({ obj, v: new THREE.Vector3(vx, DAMAGE.up * k * (0.4 + 0.6 * rnd()), vy), w, floor: a.z ?? 0, born: A.debrisT ?? 0, rest: false });
  }
  while (A.debris.length > DAMAGE.max) dropPiece(A, 0);
  A.fleet?.wreck(e);
}
/* A vehicle the fleet draws (fleet.js), as its own meshes again, where it stands. */
function unfuse(A, e, a) {
  const { vel, last, unseen, broken, colour } = e, root = e.root, whole = buildVehicle(a);
  A.fleet.drop(e);
  Object.assign(e, whole, { vel, last, unseen, broken, fleet: null, own: false });
  e.colour = null;   // so the pose paints the parts as they were
  e.root.userData = root.userData; e.root.position.copy(root.position); e.root.rotation.copy(root.rotation);
  A.group.remove(root); A.group.add(e.root);
  poseOfVehicle(e, a, A.debrisT ?? 0, A);
}
/* The box round a piece, as three's setFromObject finds it from its meshes; a fleet piece keeps its meshes' own boxes for it. */
function boundsOf(o, box) {
  const bs = o.userData.boxes;
  if (!bs) return box.setFromObject(o);
  box.makeEmpty();
  for (const b of bs) box.union(B1.copy(b.box).applyMatrix4(M1.multiplyMatrices(o.matrixWorld, b.matrix)));
  return box;
}
function dropPiece(A, i) { const p = A.debris[i]; A.group.remove(p.obj); A.debris.splice(i, 1); }
export function clearDebris(A) { while (A.debris.length) dropPiece(A, 0); }
/* One step of the debris: fall, tumble, bounce on the road, slide to a stop. `t` is the sim's clock carried: paused, nothing moves. */
function stepDebris(A, t) {
  const dt = Math.min(0.1, t - (A.debrisT ?? t));
  A.debrisT = t;
  if (!(dt > 0)) return;
  for (let i = A.debris.length - 1; i >= 0; i--) {
    const p = A.debris[i], o = p.obj;
    if (t - p.born > DAMAGE.keep) { dropPiece(A, i); continue; }
    if (p.rest) continue;
    p.v.y -= DAMAGE.gravity * dt;
    o.position.addScaledVector(p.v, dt);
    const wl = p.w.length();
    if (wl > 1e-3) { QQ.setFromAxisAngle(AX.copy(p.w).divideScalar(wl), wl * dt); o.quaternion.premultiply(QQ); }
    o.updateMatrixWorld(true);
    boundsOf(o, BOX);
    const G = A.groundAt, floor = G ? G(o.position.x, o.position.z, false) : p.floor, low = BOX.min.y - A.group.matrixWorld.elements[13] - floor;   // on a hill the road under it is not where it was thrown from
    if (low < 0) {
      o.position.y -= low;
      const fall = G ? Math.min(0, (G(o.position.x + p.v.x * dt, o.position.z + p.v.z * dt, false) - floor) / dt) : 0;   // how fast the road falls away ahead of it: it bounces off the road and slides down it, not off a level floor (which had it skip down a hill)
      if (p.v.y - fall < -1.5) { p.v.y = fall - (p.v.y - fall) * DAMAGE.bounce; p.w.multiplyScalar(0.6); }
      else p.v.y = Math.max(fall, p.v.y);
      const sp = Math.hypot(p.v.x, p.v.z), slow = Math.max(0, sp - DAMAGE.scrub * dt);
      if (sp > 0) { p.v.x *= slow / sp; p.v.z *= slow / sp; }
      p.w.multiplyScalar(Math.exp(-4 * dt));
      if (slow < 0.05 && Math.abs(p.v.y) < 0.05 && p.w.length() < 0.2) p.rest = true;
    }
  }
}

const modelFor = (a) => (a.ped ? null : rigModelFor(a.kind ?? "car") ?? carModelFor(a));
/* A car model, dressed: Paint takes the car's paint, Glass, Dark and Tire the game's, Head the game's head lamp and Tail the switching tail lamp (pushed into lamps.tail, so braking and
   night light it); Trim, Stripe and Caliper keep the model's colours. Its shadow is cast by two boxes at rest (the body to the waist and the cabin, from the model's `sill` and `cabin`),
   as the box cars' are (slice 24), at a fraction of the model's triangles. */
function dressLook(look, paint, paintParts, lamps) {
  look.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.material?.name ?? "";
    if (n === "Paint") { o.material = paint; paintParts.push(o); }
    else if (n === "Glass") o.material = GLASS;
    else if (n === "Dark") o.material = DARK;
    else if (n === "Tire") o.material = TIRE;
    else if (n === "Head") o.material = HEAD;
    else if (n === "Tail") { o.material = TAIL_OFF; lamps.tail.push(o); }
    o.castShadow = false; o.receiveShadow = true;
  });
}
const TAILS = new Map(), tailOf = (id, carId) => { const k = `${carId}:${id}`; if (!TAILS.has(k)) TAILS.set(k, buildTail(id, carId)); return TAILS.get(k); };
function dressCar(tpl, a, paint, L, W, root, body, paintParts, lamps) {
  const [l0, , w0] = tpl.userData.size ?? [L, 1.5, W];
  const tail = a.exhaust && a.kind !== "plow" && carModelIdOf(a) === `hero_${a.carId}` ? tailOf(a.exhaust.muffler, a.carId) : null;   // the muffler the player fitted (game/exhaust.js), where the road sees it
  const look = upgradedLook(tpl, a.ups, !!tail) ?? tpl.clone(true);
  if (tail) look.add(tail.clone(true));
  look.scale.set(L / l0, 1, W / w0);
  dressLook(look, paint, paintParts, lamps);
  body.add(look);
  const sill = tpl.userData.sill ?? 0.3, [c0, c1, zb, top] = tpl.userData.cabin ?? [-L * 0.3, L * 0.2, 0.9, 1.4];
  root.add(part(GEO.box, SHADOW_ONLY, L, zb - sill, W, 0, sill + (zb - sill) / 2, 0, true));
  if (top > zb) root.add(part(GEO.box, SHADOW_ONLY, (c1 - c0) * (L / l0), top - zb, W * 0.8, ((c0 + c1) / 2) * (L / l0), zb + (top - zb) / 2, 0, true));
  return look;
}

const part = (geo, mat, sx, sy, sz, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; };

/* A vehicle's meshes, built to its own length, width and height. Local axes: +x forward, +y up, +z the right of travel. Returns { root, body, lamps }. */
function buildVehicle(a) {
  const L = a.length ?? CAR.length, W = a.width ?? CAR.width, H = a.height ?? CAR.height, kind = a.kind ?? "car";
  const root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), paintParts = [];
  tilt.add(body); root.add(tilt);
  const paint = matOf(new THREE.Color(paintOf(a)).getHex());
  const lamps = { tail: [], blink: [], headGlow: [], tailGlow: [], blinkGlow: [], pool: null, cue: null };
  const wheelsAt = (xs) => { for (const x of xs) for (const s of [-1, 1]) root.add(part(GEO.wheel, TIRE, 1, 1, 1, x, 0.34, (s * (W - 0.22)) / 2)); };
  /* THE SHADOW IS CAST BY THE BODY AT REST, NOT BY THE BODY AS IT LEANS (slice 24, phase 0; Jay, 4 December: the cars' shadows "floating out of place, offset ... not attached to the
     vehicle"). The game leans and lifts the body for effect (look.js gain 2, `drop` in poseOfVehicle) while the wheels stay on the road, and the sun's shadow of a body hovering up to
     about a metre is displaced along the sun by lift / tan(elevation), so it hung away from the car. A car's mass is on the road whatever the animation does: each visible body part casts
     nothing itself, and `bp` adds the same box, un-lifted and un-tilted, to the root as a caster that draws nothing (colorWrite off; a material with `visible` false casts nothing). */
  const bp = (geo, mat, sx, sy, sz, x, y, z) => { const m = part(geo, mat, sx, sy, sz, x, y, z, false); body.add(m); root.add(part(geo, SHADOW_ONLY, sx, sy, sz, x, y, z, true)); return m; };
  const model = rigModelFor(kind), carTpl = model ? null : carModelFor(a);
  let look = null;
  if (model) {
    dressModel(model, a, paint, L, W, H, root, body, paintParts);
  } else if (carTpl) {
    look = dressCar(carTpl, a, paint, L, W, root, body, paintParts, lamps);
  } else if (kind === "rigcab") {
    /* SLICE 34, THE RIG'S TRACTOR [invented, for Jay]: a tall cab at the front in the chosen paint, a dark chassis behind it under the trailer's nose, a front axle and two rear ones. */
    const cabL = 3.0;
    paintParts.push(bp(GEO.box, paint, cabL, H - 0.5, W - 0.1, L / 2 - cabL / 2, 0.5 + (H - 0.5) / 2, 0));
    bp(GEO.box, GLASS, 0.1, H * 0.25, W - 0.35, L / 2 - 0.05, H * 0.7, 0);
    bp(GEO.box, DARK, L - cabL, 0.5, W - 0.5, -cabL / 2, 0.85, 0);
    wheelsAt([L / 2 - 1.0, -L / 2 + 0.7, -L / 2 + 2.0]);
  } else if (kind === "trailer") {
    /* SLICE 34, THE RIG'S TRAILER [invented, for Jay]: a long white box on a 1.2 m deck, its tandem axle at the back. */
    bp(GEO.box, matOf(0xf2f2ee, { metalness: 0.05 }), L, H - 1.2, W, 0, 1.2 + (H - 1.2) / 2, 0);
    wheelsAt([-L / 2 + 1.2, -L / 2 + 2.5]);
  } else if (kind === "truck") {
    const cabL = 2.2, boxL = L - cabL - 0.2;
    bp(GEO.box, matOf(0xe9e6df, { metalness: 0.05 }), boxL, H - 0.5, W, -L / 2 + boxL / 2, 0.5 + (H - 0.5) / 2, 0);
    paintParts.push(bp(GEO.box, paint, cabL, H * 0.8 - 0.4, W - 0.1, L / 2 - cabL / 2, 0.4 + (H * 0.8 - 0.4) / 2, 0));
    bp(GEO.box, GLASS, 0.1, H * 0.28, W - 0.35, L / 2 - 0.05, H * 0.55, 0);
    wheelsAt([L / 2 - 0.9, -L / 2 + 1.2, -L / 2 + 2.6]);
  } else if (kind === "plow") {
    /* THE SNOW PLOW (game/plow.js; Jay, 24 December: "Add plows") [invented, for Jay]: a tandem-axle dump truck in highway orange, narrower than its blade. The blade stands across the front, turned to throw to the right and leaning back,
       with the snow it is rolling in front of it; the box behind is full of salt, over a spreader; and what a driver behind sees is its striped tailgate and the amber lamps on the box and the cab, flashing in turn (updateVehicle). */
    const w = 2.45, front = L / 2 - 1.5, back = -L / 2, turned = (m, y, z = 0) => { m.rotation.set(0, y, z); return m; };
    const both = (mat, sx, sy, sz, x, y, z, ry, rz) => { const m = part(GEO.box, mat, sx, sy, sz, x, y, z, false); body.add(turned(m, ry, rz)); root.add(turned(part(GEO.box, SHADOW_ONLY, sx, sy, sz, x, y, z, true), ry, rz)); };
    const steel = matOf(0x7d848c, { metalness: 0.45, roughness: 0.5 }), blade = matOf(0xe2b51c, { metalness: 0.15, roughness: 0.55 }), salt = matOf(0xb9b3a6, { metalness: 0, roughness: 1 }), snow = matOf(0xf1f5f9, { metalness: 0, roughness: 0.95 }), white = matOf(0xf4f4f0, { metalness: 0 }), red = matOf(0xc8281e, { metalness: 0 });
    bp(GEO.box, DARK, front - back - 0.3, 0.35, 1.1, (front + back) / 2, 0.75, 0);
    /* the hood, the cab and its glass */
    paintParts.push(bp(GEO.box, paint, 1.25, 1.05, 1.9, front - 0.65, 1.42, 0), bp(GEO.box, paint, 1.75, 1.85, w - 0.1, front - 2.1, 1.85, 0));
    bp(GEO.box, DARK, 0.06, 0.7, 1.35, front - 0.01, 1.4, 0);
    bp(GEO.box, GLASS, 0.08, 0.75, w - 0.4, front - 1.24, 2.3, 0);
    bp(GEO.box, GLASS, 1.1, 0.65, w - 0.06, front - 2.0, 2.35, 0);
    /* the box: steel ribs on painted sides, salt heaped over the top, the tailgate */
    const b0 = back + 0.35, b1 = front - 3.1, bl = b1 - b0, bx = (b0 + b1) / 2;
    paintParts.push(bp(GEO.box, paint, bl, 1.25, w, bx, 1.75, 0));
    for (let i = 0; i <= 4; i++) bp(GEO.box, steel, 0.12, 1.3, w + 0.08, b0 + 0.1 + (i * (bl - 0.2)) / 4, 1.75, 0);
    bp(GEO.box, steel, bl + 0.1, 0.12, w + 0.12, bx, 2.42, 0);
    bp(GEO.box, salt, bl - 0.5, 0.3, w - 0.5, bx, 2.55, 0); bp(GEO.box, salt, bl - 1.6, 0.3, w - 1.2, bx, 2.8, 0);
    for (let i = 0; i < 6; i++) bp(GEO.box, i % 2 ? white : red, 0.05, 0.34, w / 6, b0 - 0.04, 1.32, -w / 2 + (i + 0.5) * (w / 6));
    bp(GEO.box, steel, 0.5, 0.3, 0.8, back + 0.25, 0.62, 0);
    bp(GEO.box, DARK, 0.06, 0.5, 0.6, b0 + 0.3, 0.55, -w / 2 + 0.35); bp(GEO.box, DARK, 0.06, 0.5, 0.6, b0 + 0.3, 0.55, w / 2 - 0.35);
    /* the blade, its edge and its arms; its left end leads, so the snow goes off to the right */
    const ang = -0.42, wide = (W - 0.1) / Math.cos(ang), x0 = L / 2 - 0.95;
    both(DARK, 1.3, 0.18, 0.9, x0 - 0.6, 0.55, 0, 0, 0);
    both(blade, 0.1, 0.55, wide, x0, 0.4, 0, ang, -0.12); both(blade, 0.1, 0.5, wide, x0 + 0.03, 0.88, 0, ang, 0.2); both(DARK, 0.14, 0.14, wide, x0 + 0.02, 0.12, 0, ang, 0);
    for (let i = 0; i < 6; i++) { const f = (i + 0.5) / 6, z = (f - 0.5) * (W - 0.55), r = 0.34 + 0.55 * f; both(snow, r, r * 0.75, 0.62, x0 + 0.3 + Math.tan(ang) * z * 1.0, 0.1 + r * 0.32, z, ang + i * 0.4, 0.5 * i); }
    /* the wheels, inside the body's own width */
    for (const x of [front - 0.75, b0 + 0.85, b0 + 2.1]) for (const s of [-1, 1]) root.add(part(GEO.wheel, TIRE, 1.45, 1.45, 1.4, x, 0.49, (s * (w - 0.3)) / 2));
    /* the beacons: one each side on the cab's roof and on the box's back corners */
    for (const s of [-1, 1]) for (const [x, y] of [[front - 2.3, 2.86], [b0 + 0.05, 2.62]]) {
      const b = part(GEO.box, AMBER_OFF, 0.24, 0.2, 0.34, x, y, s * (w / 2 - 0.25), false); b.userData.side = s; body.add(b); lamps.blink.push(b);
      const g = glowAt(sprites().blink, LAMP.blink, x + (x > 0 ? 0 : -0.15), y, s * (w / 2 - 0.25)); g.userData.side = s; body.add(g); lamps.blinkGlow.push(g);
    }
  } else if (kind === "bus") {
    bp(GEO.box, matOf(new THREE.Color(a.colour && a.crashed ? a.colour : "#e8b32a").getHex(), { metalness: 0.05 }), L, H - 0.35, W, 0, 0.35 + (H - 0.35) / 2, 0);
    bp(GEO.box, GLASS, L - 0.6, 0.9, W + 0.04, 0, H - 0.75, 0);
    wheelsAt([L / 2 - 1.5, -L / 2 + 2.4]);
  } else {
    const h0 = 0.3, bodyH = 0.58, shape = a.shape ?? null;
    let cabH = H - h0 - bodyH;
    paintParts.push(bp(GEO.box, paint, L, bodyH, W, 0, h0 + bodyH / 2, 0));
    /* THE FIFTEEN CARS' SHAPE CUES (slice 26, carlook.js is the Classic look's half), all inside today's footprint: speed, a lower roof and a rear wing; braking, a taller, boxier cabin; handling, an open top (a low windscreen, a roll hoop, the seats) [invented, for Jay]. */
    if (shape === "speed") {
      cabH *= 0.78;
      bp(GEO.box, GLASS, L * 0.46, cabH, W * 0.86, -L * 0.06, h0 + bodyH + cabH / 2, 0);
      paintParts.push(bp(GEO.box, paint, L * 0.42, 0.05, W * 0.78, -L * 0.06, h0 + bodyH + cabH + 0.02, 0));
      const wy = h0 + bodyH + 0.34, wx = -L / 2 + 0.3;
      bp(GEO.box, DARK, 0.4, 0.05, W * 0.9, wx, wy, 0);
      for (const s2 of [-1, 1]) bp(GEO.box, DARK, 0.08, 0.3, 0.08, wx, wy - 0.17, s2 * W * 0.3);
    } else if (shape === "braking") {
      cabH *= 1.18;
      bp(GEO.box, GLASS, L * 0.56, cabH, W * 0.94, -L * 0.04, h0 + bodyH + cabH / 2, 0);
      paintParts.push(bp(GEO.box, paint, L * 0.58, 0.07, W * 0.92, -L * 0.04, h0 + bodyH + cabH + 0.03, 0));
    } else if (shape === "handling") {
      const wh = cabH * 0.5;
      bp(GEO.box, GLASS, 0.07, wh, W * 0.84, L * 0.1, h0 + bodyH + wh / 2, 0);
      bp(GEO.box, DARK, 0.1, cabH * 0.7, W * 0.7, -L * 0.14, h0 + bodyH + cabH * 0.35, 0);
      for (const s2 of [-1, 1]) bp(GEO.box, DARK, 0.5, 0.2, 0.34, -L * 0.02, h0 + bodyH + 0.1, s2 * W * 0.2);
    } else {
      bp(GEO.box, GLASS, L * 0.5, cabH, W * 0.88, -L * 0.04, h0 + bodyH + cabH / 2, 0);
      paintParts.push(bp(GEO.box, paint, L * 0.46, 0.05, W * 0.8, -L * 0.04, h0 + bodyH + cabH + 0.02, 0));
    }
    if (a.police) body.add(lightBar(-L * 0.04, H + 0.02, a.police === 2 ? 1 : 0));
    wheelsAt([L / 2 - 0.95, -L / 2 + 0.95]);
  }
  /* The lamps: white at the front, red at the back (bright when braking), amber at the four corners (lit while an indicator blinks). Low, as the 2D look sets them. */
  const ly = kind === "car" ? 0.62 : 1.0;
  /* a Blender car's lamps are its own; the glows and indicators go where it says they are */
  const lyH = carTpl?.userData.head?.[1] ?? ly, lyT = carTpl?.userData.tail?.[1] ?? ly;
  const xH = kind === "plow" ? L / 2 - 1.48 : L / 2, xT = kind === "plow" ? -L / 2 + 0.3 : -L / 2, yB = kind === "plow" ? 1.8 : null;   // a plow's stand on its hood, over the blade, and on its box
  const zH = carTpl?.userData.head?.[2] ?? (W - 0.7) / 2, zT = carTpl?.userData.tail?.[2] ?? (W - 0.7) / 2;
  for (const s of [-1, 1]) {
    if (kind !== "trailer" && !carTpl) body.add(part(GEO.box, HEAD, 0.08, 0.16, 0.34, xH - 0.02, yB ?? ly, (s * (yB ? 1.5 : W - 0.7)) / 2, false));   // a trailer has no head lamps (slice 34)
    if (!carTpl) { const tail = part(GEO.box, TAIL_OFF, 0.08, 0.16, 0.38, xT + 0.02, ly, (s * (W - 0.7)) / 2, false); body.add(tail); lamps.tail.push(tail); }
    const hg = glowAt(sprites().head, LAMP.head, xH + 0.08, yB ?? lyH, s * (yB ? 0.75 : zH)), tg = glowAt(sprites().tailRun, LAMP.tailRun, xT - 0.08, lyT, s * zT);
    if (kind !== "trailer") { body.add(hg); lamps.headGlow.push(hg); }
    body.add(tg); lamps.tailGlow.push(tg);
    if (kind !== "plow") for (const x of [L / 2 - 0.03, -L / 2 + 0.03]) {   // a plow's are its beacons
      const by = (x > 0 ? lyH : lyT) - 0.02;
      /* a Blender car has its own amber lamps in its corners, so its blinker box sits inside the body, out of sight (at the bounding box's corner it stood out of the
         rounded corners as a dark block); the glow still shows the blink. The boxes have none of their own, so theirs stays on the corner, flush with the end. */
      const b = carTpl
        ? part(GEO.box, AMBER_OFF, 0.06, 0.1, 0.12, x - Math.sign(x) * 0.3, by, s * Math.min(zH, (W - 0.5) / 2), false)
        : part(GEO.box, AMBER_OFF, BLINK_BOX[0], BLINK_BOX[1], BLINK_BOX[2], x - Math.sign(x) * (BLINK_BOX[0] / 2 - 0.03), by, (s * (W - BLINK_BOX[2])) / 2, false);
      b.userData.side = s; body.add(b); lamps.blink.push(b);
      const g = glowAt(sprites().blink, LAMP.blink, x + (x > 0 ? 0.1 : -0.1), by, (s * (W - BLINK_BOX[2])) / 2); g.userData.side = s; body.add(g); lamps.blinkGlow.push(g);
    }
  }
  const pool = new THREE.Mesh(POOL_GEO, sprites().pool); pool.position.set(-L / 2 - LAMP.poolLen * 0.4, 0.03, 0); pool.visible = false; pool.userData.effect = true; pool.renderOrder = 1; root.add(pool); lamps.pool = pool;
  return { root, tilt, body, lamps, L, W, H: carTpl?.userData.size?.[1] ?? H, kind, paintParts, colour: paintOf(a), shape: a.shape ?? null, tier: a.tier ?? 0, model: !!(model ?? carTpl), tpl: model ?? carTpl ?? null, look, broken: false };
}

/* THE SHOWCASE'S CAR (three/showroom.js): the player's car as the run draws it, with its upgrades (the Blender model's; the boxes, with the models off, show none), alone, with no glows. */
export function showcaseCar(id, ups, colour, exhaust = null) {   // `exhaust`: the system fitted by hand, for its tips (game/exhaust.js); the lift builds its own
  const c = CARS[id];
  const a = { id: "showcase", player: true, kind: "car", carId: id, colour, ups, exhaust, shape: c?.lead ?? null, tier: c?.tier ?? 0, length: CAR.length, width: CAR.width };
  const e = buildVehicle(a);
  const painted = new Set(e.paintParts);
  e.root.traverse((o) => { if (o.isSprite || o.userData.effect || o.material === SHADOW_ONLY) o.visible = false; else if (o.isMesh) shine(o.material, painted.has(o)); });   // the garage's light in its paint and glass (gloss.js)
  return e.root;
}

/* A person: legs that swing, a hi-vis torso, a head; life size times a lift for the phone [invented, as the 2D look's minimum]. */
const PERSON_LIFT = 1.3;
function buildPerson(a) {
  const root = new THREE.Group(), body = new THREE.Group(), s = PERSON_LIFT;
  root.add(body);
  const col = new THREE.Color(PERSON_COLOURS[(a.n ?? 0) % PERSON_COLOURS.length]).getHex();
  const legs = [-1, 1].map((side) => { const l = part(GEO.box, TROUSER, 0.28 * s, 0.8 * s, 0.26 * s, 0, 0.4 * s, 0.17 * s * side); l.geometry = GEO.box; body.add(l); return l; });
  const torso = part(GEO.box, matOf(col, { roughness: 0.7, metalness: 0, emissive: col, emissiveIntensity: 0.18 }), 0.5 * s, 0.9 * s, 0.62 * s, 0, 0.8 * s + 0.45 * s, 0); body.add(torso);
  const head = part(GEO.sphere, SKIN, 0.17 * s, 0.17 * s, 0.17 * s, 0, 1.8 * s + 0.1 * s, 0); body.add(head);
  return { root, body, legs, torso, s, kind: "ped" };
}

/* Updates in a row an actor may be missing from the list before its group is dropped (about two seconds at 60 frames a second). Long enough that a car that
   blinks out of the list for a frame or two (a hand-over between nodes, a culling edge) is not rebuilt; short against an Endless run. [invented] */
export const DROP_AFTER = 120;

export function newActors(parent) {
  const group = new THREE.Group();
  group.userData.kind = "actors";
  parent.add(group);
  return { group, byId: new Map(), shown: 0, ids: [], time: "day", right: null, eye: null, debris: [], debrisT: null };   // `time` (the stage's time of day) and `right` (the camera's right, in three's frame) are set by the stage each frame
}

/* THE FLEET (fleet.js): hand it to an actors' group and its vehicles are drawn fused, kind by kind, in a few calls; without it (the checks, the showroom) each is its own meshes. */
export function useFleet(A) {
  A.fleet = newFleet(A.group.parent, { box: GEO.box, tail: [TAIL_OFF, TAIL_RUN, TAIL_ON], blink: [AMBER_OFF, AMBER_ON], shadowOnly: SHADOW_ONLY, pool: { geo: POOL_GEO, mat: sprites().pool }, glow: (k) => sprites()[k] });
  return A.fleet;
}
const WHITE = new THREE.Color(1, 1, 1);

/* Place every actor of one frame. `t` is the sim's clock carried (the stride, the indicators). Returns the number placed. `limit` is for the check's sabotage (the update skipping the last actor is a defect it must see; it is not a setting). */
export function updateActors(A, actors, t, limit = actors.length) {
  const seen = new Set();
  A.ids.length = 0;
  A.debris ??= [];
  stepDebris(A, t);
  const broke = [];
  for (let i = 0; i < limit; i++) {
    const a = actors[i], id = a.id ?? `n${i}`;
    let e = A.byId.get(id);
    const kind = a.ped ? "ped" : a.kind ?? "car";
    const wrecked = !!(a.crashed || a.wrecked);
    /* a broken car that is whole again (a fresh run, a revive) is built again from the whole model, and the debris goes */
    if (e?.broken && !wrecked) { if (a.player) clearDebris(A); e.broken = false; e.tpl = undefined; }
    if (!e || e.kind !== kind || (kind !== "ped" && (e.shape !== (a.shape ?? null) || e.tier !== (a.tier ?? 0)) ) || (kind !== "ped" && (e.L !== (a.length ?? CAR.length) || e.W !== (a.width ?? CAR.width))) || (kind !== "ped" && e.tpl !== (modelFor(a) ?? null))) {
      if (e) { A.group.remove(e.root); A.fleet?.drop(e); }
      e = a.ped ? buildPerson(a) : A.fleet && !a.runGhost ? A.fleet.vehicle(a, modelFor(a), buildVehicle) : A.fleet ? A.fleet.ghost(buildVehicle(a)) : buildVehicle(a);
      e.root.userData = { kind: "actor", id };
      A.group.add(e.root); A.byId.set(id, e);
    }
    seen.add(id); A.ids.push(id);
    e.unseen = 0;
    const r = e.root;
    r.visible = true;
    /* ON THE HILLS (Jay, 18 December; A.groundAt is three/world.js world.standAt where the land is not flat): a car pitches with the road under it, nose to tail, and a wreck sliding
       off its lane rides the road, and past its edge the land (sim/wreck.js keeps the height it crashed at). Where the land is flat, exactly as before. */
    const G = A.groundAt, hd = (a.heading * Math.PI) / 180;
    const at = wrecked && A.held ? A.held(a.x, a.y, hd, a.length ?? CAR.length, a.width ?? CAR.width) ?? a : a;   // a wreck sliding off stops at the wall along the road, where there is one (three/site.js held)
    r.position.set(at.x, G && wrecked ? G(at.x, at.y) : (a.z ?? 0), at.y);
    r.rotation.order = "YZX";
    r.rotation.y = -hd;
    if (G && !a.ped) { const half = (a.length ?? CAR.length) / 2, cx = Math.cos(hd) * half, cy = Math.sin(hd) * half; r.rotation.z = Math.atan2(G(at.x + cx, at.y + cy) - G(at.x - cx, at.y - cy), 2 * half); } else r.rotation.z = 0;
    r.rotation.x = A.slopeAt && !a.ped ? Math.atan(A.slopeAt(at.x, at.y, hd)) : 0;   // and on a banked bend it leans with the road (game/bank.js), a wreck lying across it too
    if (a.ped) poseOfPerson(e, a, t);
    else {
      /* the car's velocity on the road, from frame to frame, kept from before a crash (the debris carries it) */
      if (!wrecked && e.last && t > e.last.t) e.vel = { x: (a.x - e.last.x) / (t - e.last.t), y: (a.y - e.last.y) / (t - e.last.t) };
      e.last = { x: a.x, y: a.y, t };
      if (wrecked && !e.broken) broke.push([e, a]);
      poseOfVehicle(e, a, t, A);
      if (a.runGhost) ghostLook(e, a.runGhost.alpha);
    }
  }
  for (const [e, a] of broke) {
    let other = null, best = Infinity;
    for (let j = 0; j < limit; j++) { const b = actors[j]; if (b === a || b.ped) continue; const dd = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; if (dd < best) { best = dd; other = b; } }
    breakCar(A, e, a, other && best < 100 ? other : null);
  }
  if (A.fleet) {
    for (const id of A.ids) { const e = A.byId.get(id); if (e?.fleet) A.fleet.add(e, e.show, A.lit?.get(id) ?? null); }   // `lit`: the headlights on each (carlight.js)
    for (const p of A.debris) if (p.obj.userData.fleet) { const u = p.obj.userData; if (u.from?.show) u.tail = u.from.show.tail; A.fleet.addPiece(p.obj); }
  }
  for (const [id, e] of A.byId) {
    if (seen.has(id)) continue;
    e.root.visible = false;
    e.unseen = (e.unseen ?? 0) + 1;
    if (e.unseen >= DROP_AFTER) { A.group.remove(e.root); A.fleet?.drop(e); A.byId.delete(id); }
  }
  A.shown = seen.size;
  return seen.size;
}

/* THE BEST RUN'S GHOST (game/runghost.js): the player's own car model, every part one pale see-through tint, its lamps and glows off. Set every frame after the pose, which puts the lamps' own materials back. One material per
   twentieth of opacity, made once. */
export const GHOST_TINT = 0xbfe4ff;
const GHOST_MATS = new Map();
export const ghostMat = (alpha) => {
  const k = Math.max(1, Math.min(20, Math.round(alpha * 20)));
  let m = GHOST_MATS.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: GHOST_TINT, transparent: true, opacity: k / 20, depthWrite: false }); m.userData.ghost = true; GHOST_MATS.set(k, m); }
  return m;
};
export function ghostLook(e, alpha) {
  const m = ghostMat(alpha);
  e.root.traverse((o) => { if (o.isSprite) o.visible = false; else if (o.isMesh) o.material = m; });
  if (e.lamps?.pool) e.lamps.pool.visible = false;
}

function poseOfVehicle(e, a, t, A) {
  const colour = paintOf(a);
  if (e.colour !== colour && e.kind !== "bus") { e.colour = colour; const m = matOf(new THREE.Color(colour).getHex()); for (const p of e.paintParts) p.material = m; e.paint = m.color; }
  /* the body leans about its roll centre: roll (right side down positive) about the forward axis, pitch (nose up positive) about the lateral axis, and lifted so its low point rests on the road (iso/draw.js dropFor) */
  const bm = a.body, sp = !bm && e.fleet && !a.runGhost ? A.heft?.of(a.id) ?? null : null;
  if (sp) {   // on its springs (heft.js), in the deep look: about its own middle, the wheels left where they are
    e.tilt.position.set(0, sp.pivot + sp.rise, 0); e.tilt.rotation.set(sp.roll, 0, sp.pitch, "XYZ"); e.body.position.y = -sp.pivot;
  } else if (bm) {
    const drop = Math.abs(Math.sin(bm.pitch)) * e.L * 0.5 + Math.abs(Math.sin(bm.roll)) * e.W * 0.5 - (1 - Math.cos(bm.pitch)) * 0.2;
    const pv = bm.pivot ?? 0.35;
    e.tilt.position.set(0, pv + Math.max(0, drop), 0);
    e.tilt.rotation.set(bm.roll, 0, bm.pitch, "XYZ");
    e.body.position.y = -pv;
  } else { e.tilt.position.set(0, 0, 0); e.tilt.rotation.set(0, 0, 0); e.body.position.y = 0; }
  /* lamps (slice 35): the tails lit as running lamps at night and dusk, braking brighter and bigger; the indicators a larger lamp and a pulsing glow, day and night */
  const L = e.lamps, lit = A.time !== "day" && !a.dark, braking = !!a.brakeLamp;
  const tm = braking ? TAIL_ON : lit ? TAIL_RUN : TAIL_OFF, tg = braking ? sprites().tailBrake : sprites().tailRun, ts = braking ? LAMP.tailBrake : LAMP.tailRun;
  for (const l of L.tail) l.material = tm;
  for (const g of L.tailGlow) { g.visible = lit; g.material = tg; g.scale.set(ts, ts, 1); }
  for (const g of L.headGlow) g.visible = lit;
  if (L.pool) L.pool.visible = lit && braking;
  const x = (t + ((a.n ?? 0) % 7) * 0.09) * 3, plow = e.kind === "plow", on = plow || (!!a.blinker && Math.floor(x) % 2 === 0), side = (plow ? Math.floor(x) % 2 === 0 : a.blinker === "right") ? 1 : -1;   // a plow's beacons flash left and right in turn, all the time
  for (const b of L.blink) b.material = on && b.userData.side === side ? AMBER_ON : AMBER_OFF;
  const pulse = LAMP.blink * (1 - LAMP.pulse + 2 * LAMP.pulse * Math.sin(Math.PI * (x - Math.floor(x))));
  for (const g of L.blinkGlow) { const lit1 = on && g.userData.side === side; g.visible = lit1; if (lit1) g.scale.set(pulse, pulse, 1); }
  if (e.fleet) e.show = { colour: e.paint ?? WHITE, tail: braking ? 2 : lit ? 1 : 0, blink: on ? side : 0, lit, braking, tailSize: ts, headSize: LAMP.head, pulse };
  cueOf(e, a, A);
  if (a.police) patrolLights(e, a, t, A.eye, lit);
  e.root.userData.struck = false;
}

/* THE HORN'S ANSWER over a car (hornCue.js; the pose's `hornCue` is the sim's own hornWanted and lc.horn, read there): a "!" badge while the driver has noticed, an arrow in the direction they move over while they do. The arrow points along the
   car's own right of travel (`dir`), turned on the screen by which way that lies against the camera's right (A.right, three's frame); the sprite is made the first time one is wanted. */
function cueOf(e, a, A) {
  const c = a.hornCue ?? null;
  if (!c) { if (e.lamps.cue) e.lamps.cue.visible = false; return; }
  let sp = e.lamps.cue;
  if (!sp) { sp = new THREE.Sprite(sprites().notice); sp.scale.set(CUE_SIZE, CUE_SIZE, 1); sp.renderOrder = 5; e.root.add(sp); e.lamps.cue = sp; }
  sp.position.set(0, e.H + CUE_LIFT, 0);
  sp.visible = true;
  if (c.kind === "notice") { sp.material = sprites().notice; return; }
  const h = (a.heading * Math.PI) / 180, R = A.right ?? [1, 0, 0], toRight = (-Math.sin(h) * R[0] + Math.cos(h) * R[2]) * c.dir;   // the car's right of travel is (-sin h, cos h) in the sim's x, y, which is three's (x, z)
  sp.material = toRight >= 0 ? sprites().arrow : sprites().arrowBack;
}

function poseOfPerson(e, a, t) {
  const s = e.s;
  if (a.struck) {
    /* lying on the road, flashing like a wreck's hazards */
    e.body.rotation.set(0, 0, Math.PI / 2); e.body.position.set(-0.4 * s, 0.35 * s, 0);
    const hex = new THREE.Color(WRECK[Math.floor(t * 2) % 2]).getHex();
    if (e.flash !== hex) { e.flash = hex; e.torso.material = matOf(hex, { roughness: 0.7, metalness: 0, emissive: hex, emissiveIntensity: 0.5 }); }
    return;
  }
  e.body.rotation.set(0, 0, 0);
  const phase = t * 8 + (a.n ?? 0) * 1.7, swing = Math.sin(phase) * 0.28 * s, bob = Math.abs(Math.sin(phase)) * 0.07 * s;
  e.body.position.set(0, bob, 0);
  e.legs[0].position.x = swing; e.legs[1].position.x = -swing;
  if (e.flash) { e.flash = null; const col = new THREE.Color(PERSON_COLOURS[(a.n ?? 0) % PERSON_COLOURS.length]).getHex(); e.torso.material = matOf(col, { roughness: 0.7, metalness: 0, emissive: col, emissiveIntensity: 0.18 }); }
}
