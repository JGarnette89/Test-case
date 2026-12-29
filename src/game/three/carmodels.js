/* =====================================================================
   THE BLENDER CARS, LOADED (Jay, 14 December: "I'd love to see some traffic/cars with updated models too ... model each car after a real life counterpart, without copying directly.
   We could have a few brands ... that carry a distinctive look and personality through the tiers"; 15 December: "Truck's good, start cars"). Browser only, as rigmodel.js: Game.jsx
   imports this file on demand, so the checks that run actors.js in node never load it, and there every car is drawn from boxes as before. The models (models/cars.glb, made by
   tools/blender/build_cars.py, which also writes its bytes as models/cars.glb.js) are parsed from memory. One load per page; `pickCarModels(on)` is the car choice's "Car look" switch.
   ===================================================================== */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import CARS_B64 from "./models/cars.glb.js";
import { setCarModels, setCarModelsOn, setCarParts, setCarUps, CAR_MODEL_IDS } from "./actors.js";

let loading = null;

function bytesOf(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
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
function loadHeroes(out) {
  return import("./models/heroes.glb.js")
    .then((m) => new Promise((resolve) => new GLTFLoader().parse(bytesOf(m.default), "", (gltf) => {
      for (const node of [...gltf.scene.children]) { if (node.name.startsWith("hero_")) heroes.set(node.name, node); if (/^hero_[a-z0-9]+$/.test(node.name)) templateOf(gltf, node.name, out); }
      resolve(out);
    }, () => resolve(out))))
    .catch(() => out);
}

/* One template per model, by its name (a car's id in cars.js, or a traffic body). The Blender script writes each one's size and lamp places as extras, which the loader puts in userData. */
export function loadCarModels() {
  loading ??= new Promise((resolve, reject) => {
    new GLTFLoader().parse(bytesOf(CARS_B64), "", (gltf) => {
      const out = {};
      for (const name of CAR_MODEL_IDS) templateOf(gltf, name, out);   // a damage car's crash pieces and a player's car's upgrade parts come with it (build_cars.py DAMAGE, upgrades())
      if (CAR_MODEL_IDS.some((n) => !out[n])) { resolve(null); return; }
      loadHeroes(out).then(resolve);
    }, reject);
  });
  return loading;
}

/* The switch: on draws the Blender cars once they have loaded (the boxes until then), off draws the boxes. */
export function pickCarModels(on) {
  setCarModelsOn(on);
  if (on) loadCarModels().then(setCarModels).catch(() => setCarModels(null));
}
