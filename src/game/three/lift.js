/* =====================================================================
   THE LIFT (Jay, 26 December 2026: "Really let people change the exhaust themselves"): the car up on a two-post lift, seen from below, and the player's hands on its exhaust. Browser only; Workbench.jsx imports it on demand.
   What may be done is game/exhaust.js's (a section comes down when nothing holds it); this file is the picture and the touch:
   - a BOLT or a nut turns under a ratchet for as long as its ring is held (Jay, 27 December: "just have the user hold the ring with their finger rather than ratchet around"); the finger may wander, and nothing it does but let go changes the pace;
   - a RUBBER HANGER stretches off its pin, or on to it, by the same hold;
   - a SECTION with nothing left holding it hangs loose, and is dragged down; a new one is dragged up from the shelf (or tapped) and seats itself when it is near.
   The camera goes to the joint that comes next, so the work is always in front of the player; a tap on another joint's ring goes there. Its frame loop is its own and touches no React state (CLAUDE.md).
   ===================================================================== */
import * as THREE from "three";
import { showcaseCar } from "./actors.js";
import { loadCarModels, pickCarModels } from "./carmodels.js";
import { buildPipe, fastenersOf, buildBolt, buildRatchet, cutout } from "./exhaustparts.js";
import { sheetOf } from "./sheets.js";
import { buildUnderbody, openBelly } from "./underbody.js";
import { Forge, v3, rgb, bend, facing } from "./forge.js";
import { SECTIONS, JOINTS, FASTENERS, FASTENER, newJob, work, canWork, isFree, lower, raise, heldBy, loose, finished, PIPE } from "../exhaust.js";

const HIGH = 1.75;             // m the lift raises the car [invented: head height under it]
const TURNS = 2.2;             // turns a bolt is seen to make, on or off [invented]
const HOLD_S = 1.0;            // s a held press takes to run a bolt right out or in [invented, for the thumb: eleven of them make a whole system]
const SEIZED = 0.2;             // share of an old bolt's way it is stuck for, at a third of the pace, until it cracks loose [invented]
const REACH_PX = 48;           // px round a fastener a press still takes it: a thumb's
const OUT = 0.017;             // m a bolt backs out before it drops
const HOME_M = 0.17;           // m from its place at which a part seats itself, or lets go [invented]

/* WHERE THE CAMERA STANDS for a joint, a section, the whole system or the tail: what it looks at, the way back to the camera, and how much of the car (m) must fit across the screen's narrow side; `tall` how much along its long side. */
function viewsOf(S, places) {
  const { C } = S, two = S.two, mid = (joint) => { const p = Object.entries(places).filter(([k]) => k.startsWith(`${joint}:`)).map(([, q]) => q.at), lo = p[0].clone(), hi = p[0].clone(); for (const q of p) { lo.min(q); hi.max(q); } return { c: lo.clone().add(hi).multiplyScalar(0.5), d: hi.sub(lo) }; };
  const at = (joint, off, from, wide, tall) => { const { c, d } = mid(joint); return { look: [c.x + off[0], c.y + off[1], c.z + off[2]], from, wide: Math.max(wide, d.z + (d.z > 1 ? 0.55 : 0.26)), tall: Math.max(tall, d.x + 0.42) }; };
  const F = S.front[0].at, R = S.rear[0].at, H = mid("head").c, z = two ? 0 : 1, sw = two ? 0.05 : 0.16, spread = (a) => (two ? 2 * Math.abs(a) + 0.34 : 0);   // two lines are looked at from straight below, one a little from its own side
  const long = Math.abs(F[0] - R[0]), xs = [C.tail, Math.max(H.x, F[0]) + 0.3], tipZ = C.out === "side" ? 1.1 : 0.06;
  return {
    all: { look: [(xs[0] + xs[1]) / 2, 0.25, 0.16 * z], from: [-0.2, -1, 0.1], wide: C.out === "side" ? 2.1 : 1.75, tall: Math.max(3.2, xs[1] - xs[0] + 0.7) },
    header: { look: [(H.x + F[0]) / 2 + (S.C.sits === "front" ? 0.12 : 0), 0.42 + C.ride - 0.135, z ? (H.z + F[2]) / 2 + 0.03 : 0], from: [-0.1, -0.93, two ? 0.02 : 0.34], wide: Math.max(0.72, spread(C.out === "side" ? F[2] : Math.max(Math.abs(H.z), Math.abs(F[2]))) + 0.12), tall: Math.max(1.1, Math.abs(H.x - F[0]) + 0.8) },
    mid: { look: [(F[0] + R[0]) / 2 - 0.03, 0.22, z * R[2] * 0.94], from: [-0.34, -0.9, sw], wide: Math.max(0.62, spread(Math.max(Math.abs(F[2]), Math.abs(R[2])))), tall: Math.max(0.9, long + 0.38) },
    muffler: { look: [(R[0] + C.tail) / 2 - 0.05, 0.32, C.out === "cross" || two ? 0 : 0.3], from: [-0.62, -0.78, two ? 0 : 0.12], wide: C.out === "cross" ? Math.max(1.05, 2 * S.cans[0].half + 0.3) : two ? spread(S.cans[0].z) + 0.24 : 0.78, tall: Math.max(0.9, R[0] - C.tail + 0.2) },
    head: at("head", [0.0, -0.04, z * 0.02], [-0.03, -0.94, two || S.M.kind === "flat" ? 0.0 : 0.3], 0.4, 0.6),
    front: at("front", [-0.015, 0, 0], S.C.sits === "rear" ? [0.5, -0.8, 0] : [-0.72, -0.68, z * 0.2], 0.3, 0.5),
    hangmid: at("hangmid", [0, -0.007, -0.012], [-0.7, -0.68, two && C.out !== "side" ? 0.05 : 0.3], 0.3, 0.5),
    rear: at("rear", [-0.015, 0, 0], [-0.72, -0.68, z * 0.2], 0.32, 0.5),
    hangrear: at("hangrear", [0, -0.03, 0], [-0.7, -0.72, 0.02], 0.56, 0.6),
    tail: { look: [C.tail + 0.15, 0.3, tipZ], from: [-0.9, 0.3, C.out === "side" ? 0.75 : 0.42], wide: 2.15, tall: 1.9 },
    whole: { look: [-0.3, 0.55, 0], from: [-0.8, 0.28, 0.62], wide: 2.9, tall: 3.4 },
  };
}
const FOV = 34, SIDE = 0.16;   // held sideways, the picture stands this share of the width to the left, clear of the words at the right

const LIGHTS = { strip: new THREE.Color(9, 9.4, 10), warm: new THREE.Color(5, 3.6, 2.2), dark: new THREE.Color(0.035, 0.037, 0.042), wall: new THREE.Color(0.11, 0.115, 0.125) };
/* What the metal reflects: a dark shop with strip lights, drawn once into an environment map. */
export function shopLight(r) {
  const sc = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1), mats = [], put = (c, x, y, z, sx, sy, sz, side = THREE.FrontSide) => { const mt = new THREE.MeshBasicMaterial({ color: c, side }); mats.push(mt); const m = new THREE.Mesh(box, mt); m.position.set(x, y, z); m.scale.set(sx, sy, sz); sc.add(m); };
  put(LIGHTS.wall, 0, 0, 0, 14, 7, 11, THREE.BackSide);
  for (const z of [-2.6, 0, 2.6]) put(LIGHTS.strip, 0, 3.2, z, 9, 0.05, 0.22);
  for (const [x, z] of [[-3.4, -1.5], [2.6, 1.7], [-1.2, 2.6]]) put(LIGHTS.strip, x, -3.1, z, 1.5, 0.05, 0.4);   // lamps on the floor, shining up under the car
  put(LIGHTS.warm, -6.8, 0.4, 0, 0.05, 1.8, 3.4); put(LIGHTS.dark, 0, -3.35, 0, 13, 0.1, 10); put(LIGHTS.dark, 6.8, -0.5, 0, 0.05, 4, 8);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(sc, 0.02);
  p.dispose(); box.dispose(); mats.forEach((m) => m.dispose());
  return t;
}
/* The concrete: troweled, saw-cut in squares, stained where cars have dripped. */
function slabTexture() {
  const n = 1024, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); g.fillStyle = "#45474a"; g.fillRect(0, 0, n, n);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) { const x = rnd() * n, y = rnd() * n, r = 30 + rnd() * 120, q = g.createRadialGradient(x, y, 0, x, y, r), d = rnd() < 0.5; q.addColorStop(0, d ? "rgba(30,31,33,0.10)" : "rgba(150,150,146,0.07)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 16000; i++) { g.fillStyle = rnd() < 0.5 ? "rgba(20,20,20,0.12)" : "rgba(200,200,196,0.10)"; g.fillRect(rnd() * n, rnd() * n, 1.5, 1.5); }
  for (let i = 0; i < 40; i++) { const x = n * (0.3 + 0.4 * rnd()), y = n * (0.42 + 0.16 * rnd()), r = 2 + rnd() * rnd() * 11, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(12,10,8,0.6)"); q.addColorStop(0.7, "rgba(12,10,8,0.35)"); q.addColorStop(1, "rgba(12,10,8,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  g.strokeStyle = "rgba(18,18,19,0.8)"; g.lineWidth = 2; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo((n * k) / 4, 0); g.lineTo((n * k) / 4, n); g.moveTo(0, (n * k) / 4); g.lineTo(n, (n * k) / 4); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/* The shop round the car, in the ground's own frame: the slab, the lift's posts, the roof with its lights. */
export function buildShop({ posts = true } = {}) {   // `posts`: the lift's own, left out where the car only stands (showroom.js)
  const g = new THREE.Group(), F = new Forge(), F2 = new Forge(), yellow = rgb("#c79a1e"), grey = rgb("#3a3f45");
  if (posts) for (const s of [-1, 1]) {
    F.box("paint", [0.15, 1.75, s * 1.62], [0.32, 3.5, 0.2], yellow, null, 0.01); F.box("coat", [0.15, 1.7, s * 1.52], [0.1, 3.3, 0.03], rgb("#17181a"));
    F.box("coat", [0.15, 0.03, s * 1.62], [0.6, 0.06, 0.5], grey);
  }
  if (posts) F.box("paint", [0.15, 3.52, 0], [0.24, 0.14, 3.4], yellow, null, 0.01);
  for (let x = -5; x <= 5; x += 1.7) F.box("coat", [x, 4.3, 0], [0.12, 0.26, 10], rgb("#202327"));
  g.add(F.pour({ cast: false }));
  const strip = new THREE.MeshBasicMaterial({ color: 0xf2f6ff }), roof = new THREE.MeshBasicMaterial({ color: 0x33383e, side: THREE.DoubleSide });
  for (const z of [-2.6, 2.6]) { const m = new THREE.Mesh(new THREE.BoxGeometry(8, 0.05, 0.16), strip); m.position.set(0, 4.05, z); g.add(m); }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), roof); top.rotation.x = Math.PI / 2; top.position.y = 4.6; g.add(top);
  /* the walls: block painted two colors, a roller door ahead */
  F2.surface("coat", 1, 1, (u, v) => v3(-7 + 14 * u, 4.6 * v, -4.6), rgb("#3d434a")); F2.surface("coat", 1, 1, (u, v) => v3(-7 + 14 * u, 4.6 * v, 4.6), rgb("#3d434a"), true); F2.surface("coat", 1, 1, (u, v) => v3(6, 4.6 * v, -4.6 + 9.2 * u), rgb("#3d434a"));
  for (const s of [-1, 1]) { F2.box("paint", [0, 0.6, s * 4.57], [14, 1.2, 0.04], rgb("#27405c")); F2.box("coat", [0, 1.22, s * 4.56], [14, 0.05, 0.05], rgb("#c9ccce")); }
  for (let k = 0; k < 24; k++) F2.box("dull", [5.96, 0.07 + k * 0.135, 0], [0.05, 0.125, 3.6], rgb(k % 2 ? "#83888c" : "#7a7f83"));
  /* the bench along the left wall, its drawers and the pegboard over it */
  F2.box("paint", [2.2, 0.45, -4.2], [2.6, 0.9, 0.7], rgb("#8e1f1c"), null, 0.02); F2.box("coat", [2.2, 0.94, -4.2], [2.8, 0.06, 0.8], rgb("#6b5134")); F2.box("coat", [2.2, 1.75, -4.55], [2.6, 1.1, 0.03], rgb("#8a7a5c"));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) F2.box("dull", [1.25 + i * 0.63, 0.18 + k * 0.2, -3.84], [0.5, 0.02, 0.02], rgb("#c9ccce"));
  for (let i = 0; i < 9; i++) F2.box("dull", [1.15 + i * 0.26, 1.85 - 0.06 * (i % 3), -4.5], [0.045, 0.34 - 0.05 * (i % 3), 0.03], rgb("#b9bdc0"));
  g.add(F2.pour({ cast: false }));
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: slabTexture(), roughness: 0.5, metalness: 0.02 })); slab.rotation.x = -Math.PI / 2; slab.receiveShadow = true; g.add(slab);
  return g;
}
/* The lift's four arms and their pads, which go up and down with the car. */
function buildArms(side = false) {   // `side`: a car with pipes along its sills has its pads further in and back, so the arms pass between the joints
  const F = new Forge(), yellow = rgb("#c79a1e");
  for (const s of [-1, 1]) for (const x of side ? [0.25, -0.62] : [0.62, -0.62]) {
    const a = v3(0.15 + Math.sign(x) * 0.1, 0.075, s * 1.52), b = v3(x, 0.075, s * (side ? 0.62 : 0.72)), d = b.clone().sub(a), L = d.length();
    F.add("paint", new THREE.BoxGeometry(0.085, 0.065, L * 0.62), facing(a.clone().addScaledVector(d, 0.31), d), yellow); F.add("dull", new THREE.BoxGeometry(0.062, 0.046, L * 0.6), facing(a.clone().addScaledVector(d, 0.72), d), rgb("#8f9396"));
    F.turn("rubber", [[[0, 0], [0, 0.05], [0.026, 0.05], [0.03, 0.046], [0.03, 0]]], [x, 0.107, s * (side ? 0.6 : 0.7)], [0, 1, 0], rgb("#1b1b1c"), { seg: 22 });
  }
  return F.pour();
}
const ringTexture = () => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.lineWidth = 9; g.strokeStyle = "#fff"; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke(); return new THREE.CanvasTexture(c); };
const puffTexture = () => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.4, "rgba(255,255,255,0.45)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
const ease = (dt, k) => 1 - Math.exp(-dt * k);

/* The dark under a car on its wheels. */
export function groundShade() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 64; const g = c.getContext("2d"); g.filter = "blur(7px)"; g.fillStyle = "#000"; g.fillRect(14, 13, 100, 38); g.fillRect(16, 15, 96, 34);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.006; return m;
}
/* `opts`: carId, system (exhaust.js), colour, ups; `hear` the shop's sounds (benchsound.js), `onChange(state)` whenever the job, the place or the lift changes: { job, going, focus, up }. `renderer` is a check's own. */
export function newLift(canvas, { carId = "citycar", system, colour, ups = null, hear = {}, onChange = () => {}, renderer = null, dpr = null } = {}) {
  let r;
  try { r = renderer ?? new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); } catch { return null; }
  const ratio = dpr ?? Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  r.setPixelRatio(ratio); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x23262a);
  const env = shopLight(r); sc.environment = env.texture;
  const cam = new THREE.PerspectiveCamera(FOV, 0.5, 0.05, 40);
  const lamp = new THREE.DirectionalLight(0xfff3e2, 3.0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.006; lamp.shadow.radius = 3;
  Object.assign(lamp.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 0.1, far: 6 }); sc.add(lamp, lamp.target);
  sc.add(new THREE.HemisphereLight(0xdfe8f5, 0xb8b0a4, 1.7));

  /* the car stands still at the origin; the shop goes down as it goes up */
  const S = sheetOf(carId), car = new THREE.Group(), shop = buildShop(), arms = buildArms(S.C.out === "side"), under = buildUnderbody(carId), hang = new THREE.Group(), marks = new THREE.Group();
  car.add(under, hang); sc.add(car, shop, arms, marks);
  { const F = new Forge(); cutout(F, S, "muffler-stock"); car.add(F.pour({ cast: false })); }
  const places = fastenersOf(carId), VIEWS = viewsOf(S, places), home = new THREE.Vector3();
  let alive = true, raf = 0, last = null, job = newJob(system), going = Object.fromEntries(SECTIONS.map((s) => [s, "off"])), focus = "muffler", up = false, h = 0, zoom = 1, yaw = 0, pitch = 0, rpmShake = 0;
  const parts = {};        // by section: { group, off (from its place), vel, state: "up" | "held" | "leaving" | "coming" }
  const leaving = [], drops = [], puffs = [];
  const say = () => onChange({ job, going: { ...going }, focus, up });

  /* THE PARTS UP ON THE CAR */
  const cache = new Map(), pipe = (id) => { let g = cache.get(id); if (!g) { g = buildPipe(id, carId); g.userData.mid = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()); cache.set(id, g); } return g; };
  const seat = (section, id, off = null) => { const g = pipe(id); hang.add(g); parts[section] = { id, group: g, off: off ?? new THREE.Vector3(), vel: new THREE.Vector3(), held: false, tilt: 0 }; return parts[section]; };
  for (const s of SECTIONS) seat(s, job.on[s]);

  /* THE FASTENERS: each a thing in the scene, turned and backed out by how far it is done (`p`: 1 tight, 0 out) */
  const bolts = {}, ringT = ringTexture(), puffT = puffTexture();
  for (const f of FASTENERS) {
    const at = places[f.id], g = new THREE.Group(), body = buildBolt(f.kind); g.add(body); g.matrixAutoUpdate = true;
    if (f.kind !== "rubber") { const m = facing(at.at, at.dir); m.decompose(g.position, g.quaternion, g.scale); } else g.position.copy(at.at);
    car.add(g);
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringT, color: 0xffb020, transparent: true, depthTest: false, depthWrite: false })); ring.position.copy(at.at); ring.renderOrder = 9; ring.visible = false; marks.add(ring);
    bolts[f.id] = { f, at, g, body, ring, p: 1, base: g.position.clone(), quat: g.quaternion.clone(), flash: 0, spin: 0 };
  }
  const ratchet = buildRatchet(), hand = new THREE.Group(); hand.add(ratchet); hand.visible = false; car.add(hand);
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.2, depthWrite: false }); let ghost = null;
  const showGhost = (id) => { if (ghost?.userData.id === id) return; if (ghost) { hang.remove(ghost); ghost = null; } if (id) { ghost = pipe(id).clone(true); ghost.userData = { id }; ghost.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } }); hang.add(ghost); } };

  /* the dark under it when it stands on its wheels */
  const shade = groundShade(); sc.add(shade);

  /* THE HERO, once its model has loaded */
  let hero = null;
  const ready = (async () => {
    pickCarModels(true); await loadCarModels().catch(() => null);
    if (!alive) return;
    hero = showcaseCar(carId, ups, colour); hero.updateMatrixWorld(true); openBelly(hero, carId); hero.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); car.add(hero);
  })();

  /* WHERE TO GO NEXT at a section: the joint with something still to do, in the order a hand would take them */
  const ORDER = { off: ["rear", "front", "head", "hangmid", "hangrear"], on: ["hangrear", "hangmid", "front", "rear", "head"] };
  const jointsOf = (section) => JOINTS.filter((j) => j.joins.includes(section)).map((j) => j.id);
  const section0 = () => (SECTIONS.includes(focus) ? focus : focusSection);
  let focusSection = "muffler";
  function nextFocus() {
    const s = focusSection, on = going[s] === "on", ids = jointsOf(s), todo = FASTENERS.filter((f) => ids.includes(f.joint) && canWork(job, f.id) && job.done[f.id] !== on);
    const best = ORDER[on ? "on" : "off"].find((j) => todo.some((f) => f.joint === j));
    return best ?? s;
  }
  const wants = (f) => canWork(job, f.id) && (f.joins.some((s) => going[s] === "on") ? !job.done[f.id] : true);

  /* THE HANDS */
  let press = null;   // { kind: "turn" | "part" | "look" | "carry", ... }
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), ray = new THREE.Raycaster(), pt = new THREE.Vector2(), plane = new THREE.Plane();
  const rect = () => canvas.getBoundingClientRect();
  const toScreen = (p) => { const b = rect(), q = P.copy(p).project(cam); return { x: b.left + ((q.x + 1) / 2) * (b.width || canvas.clientWidth), y: b.top + ((1 - q.y) / 2) * (b.height || canvas.clientHeight), ahead: q.z < 1 }; };
  const rayAt = (x, y) => { const b = rect(); pt.set(((x - b.left) / (b.width || canvas.clientWidth)) * 2 - 1, 1 - ((y - b.top) / (b.height || canvas.clientHeight)) * 2); ray.setFromCamera(pt, cam); return ray.ray; };
  const nearestBolt = (x, y) => { let best = null, d0 = REACH_PX; for (const f of FASTENERS) { if (!up || !bolts[f.id].live) continue; const s = toScreen(places[f.id].at), d = Math.hypot(s.x - x, s.y - y); if (s.ahead && d < d0) { d0 = d; best = f; } } return best; };
  const partAt = (x, y) => { rayAt(x, y); for (const s of SECTIONS) { const p = parts[s]; if (!p || !isFree(job, s)) continue; const hit = ray.intersectObject(p.group, true).length; if (hit) return s; const c = toScreen(Q.copy(p.group.userData.mid).add(p.off)); if (focusSection === s && Math.hypot(c.x - x, c.y - y) < 90) return s; } return null; };
  const onPlane = (x, y, through) => { plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(Q).negate(), through); return rayAt(x, y).intersectPlane(plane, new THREE.Vector3()); };

  function finish(id) {   // a fastener has gone all the way
    const was = job.done[id], b = bolts[id];
    job = work(job, id);
    if (was) { if (b.f.kind !== "rubber") { drops.push({ obj: b.body.clone(true), pos: b.g.position.clone(), quat: b.g.quaternion.clone(), vel: b.at.dir.clone().multiplyScalar(0.25).add(v3(0, -0.1, 0)), t: 0 }); car.add(drops[drops.length - 1].obj); hear.drop?.(); } else hear.rubber?.(); } else { b.flash = 1; b.f.kind === "rubber" ? hear.rubber?.() : hear.click?.(); }
    b.p = was ? 0 : 1;
    for (const s of SECTIONS) if (job.on[s] != null && was && isFree(job, s)) { hear.sag?.(); if (parts[s]) parts[s].vel.y -= 0.12; }
    if (finished(job)) going = Object.fromEntries(SECTIONS.map((s) => [s, "off"]));
    const joint = b.f.joint, more = FASTENERS.some((f) => f.joint === joint && canWork(job, f.id) && job.done[f.id] === was);
    if (!more) focus = finished(job) && !was ? focusSection : nextFocus();
    press = null; say();
  }
  function takeDown(s) {
    const p = parts[s]; if (!p || !isFree(job, s)) return false;
    job = lower(job, s); parts[s] = null; leaving.push({ ...p, t: 0 }); going[s] = "off"; focusSection = s; focus = s; hear.down?.(); say(); return true;
  }
  function putUp(id, off) {
    const s = PIPE[id]?.section; if (!s || job.on[s] != null) return false;
    job = raise(job, id); const p = seat(s, id, off?.clone() ?? v3(-0.25, -0.75, 0.1)); p.vel.set(0, 0, 0); p.seating = true; going[s] = "on"; focusSection = s; focus = s;
    for (const f of FASTENERS) if (f.joins.includes(s) && !job.done[f.id]) bolts[f.id].p = 0;
    showGhost(null); say(); return true;
  }

  const down = (e) => {
    if (press) { if (press.kind === "look" && e.pointerId !== press.id) press.two = { id: e.pointerId, x: e.clientX, y: e.clientY, d: Math.hypot(e.clientX - press.x, e.clientY - press.y), z: zoom }; return; }
    canvas.setPointerCapture?.(e.pointerId);
    const x = e.clientX, y = e.clientY, f = nearestBolt(x, y);
    if (f) {
      if (focus !== f.joint) { press = { kind: "look", id: e.pointerId, x, y, tap: f.joint }; return; }
      const b = bolts[f.id], off = job.done[f.id];
      press = { kind: "turn", id: e.pointerId, f, off, x, y, p: 0, saw: 0, cracked: !off || f.kind === "rubber" || !/stock/.test(job.on[f.joins[f.joins.length - 1]] ?? "") };
      b.busy = true; hear.seat?.(f.kind); return;
    }
    const s = up ? partAt(x, y) : null;
    if (s) { const at = Q.copy(parts[s].group.userData.mid).add(parts[s].off).clone(), g = onPlane(x, y, at); press = { kind: "part", id: e.pointerId, s, x, y, grip: g ? g.sub(parts[s].off) : at, far: 0 }; parts[s].held = true; focusSection = s; focus = s; say(); return; }
    press = { kind: "look", id: e.pointerId, x, y, moved: 0, yaw, pitch };
  };
  const move = (e) => {
    if (!press) return;
    if (press.two && e.pointerId === press.two.id) { const d = Math.hypot(e.clientX - press.x, e.clientY - press.y); zoom = Math.max(0.55, Math.min(1.5, (press.two.z * press.two.d) / Math.max(20, d))); return; }
    if (e.pointerId !== press.id) return;
    const x = e.clientX, y = e.clientY;
    if (press.kind === "part") {
      const p = parts[press.s]; if (!p) { press = null; return; }
      const g = onPlane(x, y, Q.copy(p.group.userData.mid).add(p.off).clone()); if (g) { p.off.copy(g.sub(press.grip)); p.off.y = Math.min(0.01, p.off.y); p.off.clampLength(0, 0.6); }
      press.far = Math.max(press.far, Math.hypot(x - press.x, y - press.y));
      if (p.off.length() > HOME_M) { p.held = false; const s = press.s; press = null; takeDown(s); }
    } else if (press.kind === "look") {
      const dx = x - press.x, dy = y - press.y; press.moved = Math.max(press.moved ?? 0, Math.hypot(dx, dy));
      if (press.moved > 8 && press.yaw != null) { yaw = Math.max(-0.7, Math.min(0.7, press.yaw - dx * 0.005)); pitch = Math.max(-0.45, Math.min(0.45, press.pitch - dy * 0.004)); }
    }
  };
  const release = (e) => {
    if (!press) return;
    if (press.two && e.pointerId === press.two.id) { press.two = null; return; }
    if (e.pointerId !== press.id) return;
    if (press.kind === "turn") { const b = bolts[press.f.id]; b.busy = false; b.p = job.done[press.f.id] ? 1 : 0; }
    else if (press.kind === "part") { const s = press.s, p = parts[s]; if (p) p.held = false; if (press.far < 8) { press = null; takeDown(s); return; } }
    else if (press.kind === "look" && press.tap && !(press.moved > 12)) { const j = JOINTS.find((q) => q.id === press.tap); focus = j.id; if (!j.joins.includes(focusSection)) focusSection = j.joins[j.joins.length - 1]; yaw = pitch = 0; say(); }
    press = null;
  };
  const noMenu = (e) => e.preventDefault?.();   // a long press is the work itself, not a phone's menu
  for (const [t, fn] of [["pointerdown", down], ["pointermove", move], ["pointerup", release], ["pointercancel", release], ["contextmenu", noMenu]]) canvas.addEventListener(t, fn);

  /* THE CAMERA */
  const eye = { look: v3(...VIEWS.whole.look), pos: null, up: v3(0, 1, 0) }, want = { look: v3(), pos: v3(), up: v3() };
  function aim(dt, snap = false) {
    const w = canvas.clientWidth || 360, hh = canvas.clientHeight || 640, tall = hh >= w, view = up ? VIEWS[focus] ?? VIEWS.all : VIEWS[focus === "whole" ? "whole" : "tail"], a = w / hh, tv = Math.tan((FOV * Math.PI) / 360), th = tv * a;
    want.look.set(...view.look); const dir = v3(...view.from).normalize(), upw = up ? (tall ? v3(1, 0, 0) : v3(0, 1, 0)) : v3(0, 1, 0);
    const right = upw.clone().cross(dir).normalize(), top = dir.clone().cross(right).normalize();
    dir.applyAxisAngle(top, yaw).applyAxisAngle(right, pitch).normalize();
    if (!up) dir.y = Math.max(0.04, dir.y);
    const [across, along] = tall || !up ? [view.wide, view.tall] : [view.tall * 0.8, view.wide];
    const inset = 0.8;   // the shelf and the words cover the ends of the screen
    const dist = zoom * Math.max(across / 2 / th, along / 2 / (tv * inset));
    want.pos.copy(want.look).addScaledVector(dir, dist); want.up.copy(top);
    if (!eye.pos || snap) { eye.pos = want.pos.clone(); eye.look.copy(want.look); eye.up.copy(want.up); }
    const k = ease(dt, 4.2); eye.pos.lerp(want.pos, k); eye.look.lerp(want.look, k); eye.up.lerp(want.up, k).normalize();
    cam.position.copy(eye.pos); cam.up.copy(eye.up); cam.lookAt(eye.look);
    const under_ = up || h > 0.5; if (!under_) { cam.position.y = Math.max(0.12, cam.position.y); }
    cam.updateMatrixWorld();
    /* the lamp goes with the hands: from the camera's side and a little off it */
    lamp.target.position.copy(eye.look); Q.copy(eye.pos).sub(eye.look).normalize(); lamp.position.copy(eye.look).addScaledVector(Q, 2.2).addScaledVector(right, 1.1).addScaledVector(top, 0.7);
  }

  /* ONE FRAME of `dt` s. */
  let clock = 0;
  function step(dt) {
    clock += dt;
    h += ((up ? 1 : 0) - h) * ease(dt, 2.6); if (Math.abs((up ? 1 : 0) - h) < 0.002) h = up ? 1 : 0;
    shop.position.y = -HIGH * h; arms.visible = h > 0.01; shade.material.opacity = 0.85 * (1 - h); shade.visible = h < 0.98; shade.position.y = 0.006 - HIGH * h;
    /* the fastener in hand */
    if (press?.kind === "turn") {
      const q = press, b = bolts[q.f.id];
      let d = dt / 0.55;   // a rubber, stretched
      if (q.f.kind !== "rubber") { d = (dt / HOLD_S) * (q.cracked ? 1 : 0.34); q.saw += dt * 5.2; const c = Math.floor(q.saw / Math.PI); if (c !== q.sawN) { q.sawN = c; hear.tick?.(); } }
      q.p = Math.min(1, q.p + d);
      if (!q.cracked && q.p > SEIZED) { q.cracked = true; q.jolt = 1; hear.crack?.(); }
      q.jolt = Math.max(0, (q.jolt ?? 0) - dt * 5);
      if (!q.off && q.p > 0.72 && q.f.kind !== "rubber") hear.strain?.(q.p);
      b.p = q.off ? 1 - q.p : q.p;
      if (q.p >= 1) { b.busy = false; finish(q.f.id); }
    }
    /* every fastener where its part of the work leaves it */
    for (const f of FASTENERS) {
      const b = bolts[f.id], both = canWork(job, f.id), on = job.done[f.id], started = f.joins.some((s) => going[s] === "on"), seating = f.joins.some((s) => parts[s]?.seating);
      b.live = both && !seating && wants(f);
      if (f.kind === "rubber") {
        const p = b.busy ? b.p : on ? 1 : 0, s = Math.sin(p * Math.PI); b.g.visible = true;
        b.g.position.copy(b.base); b.g.position.x -= 0.03 * (1 - p) + 0.012 * s; b.g.position.y += 0.004 * (1 - p); b.g.rotation.set(0, 0, -0.55 * (1 - p)); b.g.scale.set(1, 1 + 0.22 * s, 1 - 0.12 * s);
      } else {
        b.g.visible = both && !seating && (on || b.busy || started);
        const p = b.busy ? b.p : on ? 1 : 0; b.g.position.copy(b.base).addScaledVector(b.at.dir, OUT * (1 - p)); b.g.quaternion.copy(b.quat).multiply(TQ.setFromAxisAngle(ZED, -(p - 1) * TURNS * -2 * Math.PI));
      }
      b.flash = Math.max(0, b.flash - dt * 1.6);
      const near = up && h > 0.9 && b.live && (f.joint === focus || f.joins.includes(focusSection)) && !b.busy, pulse = 0.5 + 0.5 * Math.sin(clock * 4 - f.i * 0.7), todo = near && (f.joint === focus);
      b.ring.visible = (near && focus !== "all") || b.flash > 0;
      const dist = cam.position.distanceTo(b.at.at), px = dist * Math.tan((FOV * Math.PI) / 360) * 2 / (canvas.clientHeight || 640);
      b.ring.scale.setScalar(px * (b.flash > 0 ? 44 + 40 * (1 - b.flash) : todo ? 46 + 5 * pulse : 26)); b.ring.material.color.setHex(b.flash > 0 ? 0x62d98b : 0xffb020); b.ring.material.opacity = b.flash > 0 ? b.flash : todo ? 0.55 + 0.4 * pulse : 0.4;
    }
    /* the ratchet on the one being turned */
    if (press?.kind === "turn" && press.f.kind !== "rubber") {
      const q = press, b = bolts[q.f.id], saw = Math.abs(((q.saw / Math.PI) % 1) - 0.0), stroke = saw < 0.7 ? saw / 0.7 : 1 - (saw - 0.7) / 0.3, auto = (q.off ? 1 : -1) * 0.75 * (stroke - 0.5);
      hand.visible = true; hand.position.copy(b.g.position); hand.quaternion.copy(b.quat).multiply(TQ.setFromAxisAngle(ZED, Math.PI - 0.25 + auto + 0.05 * (q.jolt ?? 0) * Math.sin(clock * 90)));
    } else hand.visible = false;
    /* the parts: seated, sagging free, in the hand, on their way up or away */
    for (const s of SECTIONS) {
      const p = parts[s]; if (!p) continue;
      if (!p.held) {
        const free = isFree(job, s), aimY = free && !p.seating ? -0.022 : 0, k = p.seating ? 60 : 150, c = p.seating ? 13 : 9;
        p.vel.x += (-k * p.off.x - c * p.vel.x) * dt; p.vel.y += (-k * (p.off.y - aimY) - c * p.vel.y) * dt; p.vel.z += (-k * p.off.z - c * p.vel.z) * dt; p.off.addScaledVector(p.vel, dt);
        if (p.seating && p.off.length() < 0.012 && p.vel.length() < 0.35) { p.seating = false; p.off.set(0, 0, 0); p.vel.set(0, 0, 0); hear.clunk?.(); focus = nextFocus(); say(); }
      }
      p.group.position.copy(p.off); if (rpmShake > 0) p.group.position.y += 0.0009 * rpmShake * Math.sin(clock * 97);
    }
    for (let i = leaving.length - 1; i >= 0; i--) { const p = leaving[i]; p.t += dt; p.off.y -= dt * (0.7 + 2.2 * p.t); p.off.x -= dt * 0.35; p.group.position.copy(p.off); if (p.t > 0.7) { if (!SECTIONS.some((s) => parts[s]?.group === p.group)) hang.remove(p.group); leaving.splice(i, 1); } }
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.t += dt; d.vel.y -= 6 * dt; d.pos.addScaledVector(d.vel, dt); d.obj.position.copy(d.pos); d.obj.quaternion.copy(d.quat).multiply(TQ.setFromAxisAngle(ZED, d.t * 9)); if (d.t > 0.8) { car.remove(d.obj); drops.splice(i, 1); } }
    if (carry) { const p = carry; p.group.position.copy(p.off); ghostMat.opacity = 0.16 + 0.1 * Math.sin(clock * 6) + (p.off.length() < HOME_M ? 0.2 : 0); }
    for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.t += dt; const u = q.t / q.life; if (u >= 1) { sc.remove(q.s); q.s.material.dispose(); puffs.splice(i, 1); continue; } q.s.position.addScaledVector(q.v, dt); q.v.multiplyScalar(1 - 1.6 * dt); q.v.y += q.rise * dt; q.s.scale.setScalar(q.r0 + (q.r1 - q.r0) * u); q.s.material.opacity = q.a * (1 - u) * Math.min(1, u * 8); }
    rpmShake = Math.max(0, rpmShake - dt * 2);
    aim(dt);
  }
  let puffN = 0;
  const ZED = v3(0, 0, 1), TQ = new THREE.Quaternion();
  let carry = null;   // a new part in the hand: { id, group, off }

  const size = () => { const w = canvas.clientWidth, hh = canvas.clientHeight; if (w && hh && (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(hh * ratio))) { r.setSize(w, hh, false); cam.aspect = w / hh; if (w > hh * 1.15) cam.setViewOffset(w, hh, w * SIDE, 0, w, hh); else cam.clearViewOffset(); cam.updateProjectionMatrix(); } };
  const draw = () => r.render(sc, cam);
  const frame = (now) => { if (!alive) return; const dt = last == null ? 0.016 : Math.min(0.05, (now - last) / 1000); last = now; size(); step(dt); onFrame?.(dt); draw(); raf = requestAnimationFrame(frame); };
  let onFrame = null;
  size(); aim(0, true);

  const api = {
    ready, step, draw, scene: sc, camera: cam, get job() { return job; }, get focus() { return focus; }, get up() { return up; },
    run(each = null) { onFrame = each; raf = requestAnimationFrame(frame); },
    /* Up on the lift, or down on its wheels. */
    raise(on) { up = !!on; yaw = pitch = 0; zoom = 1; focus = up ? (finished(job) ? focusSection : nextFocus()) : "tail"; hear.lift?.(on); say(); },
    look(section) { focusSection = section; focus = job.on[section] == null || isFree(job, section) ? section : going[section] === "on" || heldBy(job, section).length < jointsOf(section).reduce((n, j) => n + JOINTS.find((q) => q.id === j).n, 0) ? nextFocus() : section; yaw = pitch = 0; zoom = 1; say(); },
    /* Begin the work at a section that is whole: go to its first joint. */
    begin(section) { focusSection = section; focus = nextFocus(); yaw = pitch = 0; say(); },
    /* A PART FROM THE SHELF: tapped (`fetch`), or carried by the finger: carryTo at each move, letGo at the end (true when it seated). */
    fetch: (id) => putUp(id),
    carryTo(id, x, y) {
      const s = PIPE[id]?.section; if (!s || job.on[s] != null || !up) return false;
      if (!carry || carry.id !== id) { api.dropCarry(); const g = pipe(id); hang.add(g); carry = { id, group: g, off: new THREE.Vector3() }; showGhost(id); focusSection = s; focus = s; }
      const mid = carry.group.userData.mid, g = onPlane(x, y, mid); if (g) carry.off.copy(g.sub(mid)); return true;
    },
    letGo() { if (!carry) return false; const { id, off } = carry, c = toScreen(Q.copy(carry.group.userData.mid)), n = toScreen(Q.copy(carry.group.userData.mid).add(off)), near = off.length() < HOME_M * 1.6 || Math.hypot(c.x - n.x, c.y - n.y) < 90; hang.remove(carry.group); carry = null; showGhost(null); return near ? putUp(id, off) : false; },
    dropCarry() { if (carry) { hang.remove(carry.group); carry = null; } showGhost(null); },
    /* Put everything back as `system`, tight. */
    reset(sys) { for (const s of SECTIONS) { if (parts[s]) hang.remove(parts[s].group); } job = newJob(sys); going = Object.fromEntries(SECTIONS.map((s) => [s, "off"])); for (const s of SECTIONS) seat(s, job.on[s]); for (const f of FASTENERS) bolts[f.id].p = 1; focus = up ? focusSection : "tail"; say(); },
    /* The engine running: `k` 0 to 1 how hard it shakes; a breath at the tip, and a flame on a pop when the pipe is open enough for one. */
    shake(k) { rpmShake = k; },
    puff(kind, size_ = 1) {
      const m = parts.muffler, k = (puffN++) % (m ? S.C.tips.length : S.sides.length), at = m ? (S.C.out === "side" ? v3(S.cans[k].x1 - 0.11, S.C.tipY, S.C.tips[k] + S.sides[S.C.tips[k] > 0 ? 0 : 1] * 0.06) : v3(S.C.tail - 0.04, S.C.tipY - 0.013, S.C.tips[k])) : v3(...(parts.mid ? S.rear : S.front)[k].at), fire = kind === "flame";
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, color: fire ? (size_ > 0.7 ? 0x9fc4ff : 0xffa040) : 0xaab0b6, transparent: true, opacity: 0, depthWrite: false, depthTest: fire, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending })); s.position.copy(at); sc.add(s);
      puffs.push(fire ? { s, v: v3(-1.6 - size_, 0, 0), rise: 0, r0: 0.07, r1: 0.2 + 0.14 * size_, a: 0.95, life: 0.12, t: 0 } : { s, v: v3(-0.5 - 0.6 * Math.random(), 0.02, 0.1 * (Math.random() - 0.5)), rise: 0.12, r0: 0.05, r1: 0.3, a: 0.2 * size_, life: 1.3, t: 0 });
    },
    stop() { alive = false; cancelAnimationFrame(raf); for (const [t, fn] of [["pointerdown", down], ["pointermove", move], ["pointerup", release], ["pointercancel", release], ["contextmenu", noMenu]]) canvas.removeEventListener(t, fn); sc.traverse((o) => { if (o.isMesh && !hero?.getObjectById(o.id)) o.geometry?.dispose?.(); }); env.dispose(); ringT.dispose(); puffT.dispose(); if (!renderer) r.dispose(); },
    /* For a check or a picture: jump the camera and the lift to where they are going. */
    settle() { h = up ? 1 : 0; for (let k = 0; k < 90; k++) step(1 / 30); aim(0, true); },
    go(joint) { focus = joint; },
    pressAt(f) { const s = toScreen(places[f].at); return s; }, partSpot(s) { const p = parts[s]; return toScreen(Q.copy(p.group.userData.mid).add(p.off)); },
  };
  void home; void bend; void section0; void loose; void FASTENER;
  return api;
}
