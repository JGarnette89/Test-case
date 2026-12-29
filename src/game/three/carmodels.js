/* =====================================================================
   THE BLENDER CARS, LOADED (Jay, 14 December: "I'd love to see some traffic/cars with updated models too ... model each car after a real life counterpart, without copying directly.
   We could have a few brands ... that carry a distinctive look and personality through the tiers"; 15 December: "Truck's good, start cars"). Browser only, as rigmodel.js: Game.jsx
   imports this file on demand, so the checks that run actors.js in node never load it, and there every car is drawn from boxes as before. The models (models/cars.glb, made by
   tools/blender/build_cars.py, which also writes its bytes as models/cars.glb.js) are parsed from memory. One load per page; `pickCarModels(on)` is the car choice's "Car look" switch.
   ===================================================================== */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CARS_PACK, HERO_PACKS } from "./models/packs.js";
import { unpack } from "./modelpack.js";
import { setCarModels, setCarModelsOn, setCarParts, setCarUps, CAR_MODEL_IDS } from "./actors.js";

let loading = null;

function bytesOf(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
const parse = (buffer) => new Promise((resolve, reject) => new GLTFLoader().parse(buffer, "", resolve, reject));

/* A built game's cars come as packs (modelpack.js, tools/pack-models.mjs): fetched as bytes, unzipped by the browser off to the side. A dev server has none, an old browser can't unzip and a page kept without its files can't fetch;
   then the same models come the long way, from the .glb.js beside them. */
const packed = CARS_PACK && HERO_PACKS && typeof DecompressionStream === "function";
async function fromPack(url) {
  const r = await fetch(url); if (!r.ok || !r.body) throw Error(`no pack: ${r.status}`);
  return parse(unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())).buffer);
}

/* One car's template from a parsed file: the whole car, and when the file has them its crash pieces (NAME~piece) and its upgrade parts (NAME+slot). */
function templateOf(gltf, name, out) {
  const node = gltf.scene.getObjectByName(name);
  if (!node) return;
  node.removeFromParent();
  node.position.set(0, 0, 0);
  if (!Array.isArray(node.userData.size)) { const s = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3()); node.userData.size = [s.x, s.y, s.z]; }
  out[name] = node;
  const core = gltf.scene.getObjectByName(`${name}~core`), names = Array.isArray(node.userData.parts) ? node.userData.parts : [];
  if (core && names.length) {
    const parts = {};
    for (const p of names) { const n = gltf.scene.getObjectByName(`${name}~${p}`); if (n) parts[p] = n; }
    setCarParts(node, { core, parts });
  }
  const ups = Array.isArray(node.userData.ups) ? node.userData.ups : [];
  if (ups.length) {
    const u = {};
    for (const g of ups) { const n = gltf.scene.getObjectByName(`${name}+${g}`); if (n) u[g] = n; }
    setCarUps(node, u);
  }
}

/* THE GARAGE'S CARS (Jay, 22 December: "Test build first"): the American cars built to CAR-DESIGN.md, in their own file (tools/blender/export_heroes.py), loaded after the others and
   added as hero_<car id>; actors.js draws a player's car with its hero model when there is one. If this file fails, the cars are drawn as before. */
const heroes = new Map();
/* A car's own pieces as the file has them ("~hood", "~wheel_fl", "+engine1" ... and "", the whole car, whose userData has the lamp places), for the garage (menu/room.js), which opens the hood and turns the wheels. */
export const heroPieces = (id) => [...heroes].filter(([n]) => n === `hero_${id}` || n.startsWith(`hero_${id}~`) || n.startsWith(`hero_${id}+`)).map(([n, node]) => [n.slice(5 + id.length), node]);
const templates = {};   // every template so far, by name; actors.js holds this same object, so a car added late is drawn from the next picture on
function takeHeroes(gltf) {
  for (const node of [...gltf.scene.children]) { if (node.name.startsWith("hero_")) heroes.set(node.name, node); if (/^hero_[a-z0-9]+$/.test(node.name)) templateOf(gltf, node.name, templates); }
}
let whole = null;   // the long way, once
const wholeFile = () => (whole ??= import("./models/heroes.glb.js").then((m) => parse(bytesOf(m.default))).then(takeHeroes).catch(() => {}));

/* ONE CAR AT A TIME, the one asked for first: the garage stands waiting for the car in it, and the other twenty-three can come after. */
const coming = new Map(), HANDS = 3;
let queue = packed ? Object.keys(HERO_PACKS) : [], busy = 0;
const comes = (id) => { if (!coming.has(id)) { let done; const p = new Promise((r) => { done = r; }); coming.set(id, { p, done }); } return coming.get(id); };
function next() {
  while (busy < HANDS && queue.length) {
    const id = queue.shift(); busy++;
    fromPack(HERO_PACKS[id]).then(takeHeroes).catch(wholeFile).finally(() => { busy--; comes(id).done(); next(); });
  }
}
/* The garage's model of one car, there when this resolves. */
export function loadHero(id) {
  if (!packed || !HERO_PACKS[id]) return wholeFile();
  if (queue.includes(id)) { queue = [id, ...queue.filter((q) => q !== id)]; next(); }
  return comes(id).p;
}
function loadHeroes() {
  if (!packed) return wholeFile();
  next(); return Promise.all(Object.keys(HERO_PACKS).map((id) => comes(id).p));
}

/* One template per model, by its name (a car's id in cars.js, or a traffic body). The Blender script writes each one's size and lamp places as extras, which the loader puts in userData. */
let bodies = null;
function loadBodies() {
  const long = () => import("./models/cars.glb.js").then((m) => parse(bytesOf(m.default)));
  return (bodies ??= (packed ? fromPack(CARS_PACK).catch(long) : long()).then((gltf) => {
    for (const name of CAR_MODEL_IDS) templateOf(gltf, name, templates);   // a damage car's crash pieces and a player's car's upgrade parts come with it (build_cars.py DAMAGE, upgrades())
    return CAR_MODEL_IDS.some((n) => !templates[n]) ? null : templates;
  }));
}
export function loadCarModels() {
  loading ??= loadBodies().then((t) => t && loadHeroes().then(() => t));
  return loading;
}

/* The switch: on draws the Blender cars once they have loaded (the boxes until then), off draws the boxes. */
export function pickCarModels(on) {
  setCarModelsOn(on);
  if (on) loadCarModels().then(setCarModels).catch(() => setCarModels(null));
}
