/* =====================================================================
   THE BLENDER CARS' CHECK (Jay, 14 December: "We have 15 cars right now and each one needs a look ... a few brands ... that carry a distinctive look and personality through the tiers";
   15 December: "Truck's good, start cars"). No GPU: the model file and the cars actors.js builds from it.
     1. THE FILE: src/game/three/models/cars.glb (and cars.glb.js, its bytes as the game imports them) holds all fifteen cars of cars.js and the three traffic bodies, each built to the
        sim's car (4.5 by 1.8 m, within 1 cm), its origin at its centre on the road, few enough triangles for a phone, the materials the game swaps in named, its lamp places written,
        and each car carrying its make (cars.js BRANDS by its lead).
     2. IN THE GAME: with the models handed to actors.js, the player's car is built from its own model at the pose's size and in its paint, with tail lamps that light; a traffic car is
        built from one of the everyday bodies and keeps it; switched off, or with no models loaded, every car is the boxes again; trucks, buses and walkers never use them.
   SABOTAGE: the models handed in at the wrong scale (their recorded size doubled) must FAIL the size check of section 2.
   Run: node tools/verify-carmodels.mjs
   ===================================================================== */
// check-input: ../src/game/three/models/cars.glb
// check-input: ../src/game/three/models/cars.glb.js
// check-input: ../src/game/three/actors.js
// check-input: ../src/game/three/carmodels.js
// check-input: ../src/game/cars.js
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CARS, CAR_IDS, BRANDS } from "../src/game/cars.js";
import { newActors, updateActors, setCarModels, setCarModelsOn, carModelFor, carModelIdOf, TRAFFIC_MODEL_IDS, CAR_MODEL_IDS } from "../src/game/three/actors.js";
import { loadCarModels } from "../src/game/three/carmodels.js";
import CARS_B64 from "../src/game/three/models/cars.glb.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const BUDGET = 900;               // triangles a car [invented, for a phone: twenty cars on the road under about 18,000]
const HEIGHTS = [1.0, 2.0];       // a car's height, metres [invented: a low supercar to a tall van]

const buf = fs.readFileSync(new URL("../src/game/three/models/cars.glb", import.meta.url));
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, "", res, rej));
const loaded = await loadCarModels();
function templates(scaleSab = 1) {
  if (scaleSab === 1) return loaded;
  const out = {};
  for (const id of CAR_MODEL_IDS) { const n = loaded[id].clone(true); n.userData = { ...loaded[id].userData, size: loaded[id].userData.size.map((v) => v * scaleSab) }; out[id] = n; }
  return out;
}
const trisOf = (o) => { let t = 0; o.traverse((m) => { if (m.isMesh) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return t; };
const matsOf = (o) => { const s = new Set(); o.traverse((m) => { if (m.isMesh) s.add(m.material.name); }); return s; };

console.log("1. the file");
check(Buffer.from(CARS_B64, "base64").equals(buf), `cars.glb.js holds the same ${buf.length} bytes as cars.glb (the game loads the .js)`);
check(!!loaded && CAR_MODEL_IDS.every((id) => !!loaded[id]), `the game's loader finds all ${CAR_MODEL_IDS.length} models`);
check(CAR_IDS.length === 15 && CAR_MODEL_IDS.length === 18, "fifteen cars and three traffic bodies");
let total = 0;
for (const id of CAR_MODEL_IDS) {
  const n = gltf.scene.getObjectByName(id);
  if (!n) { check(false, `${id} is in the file`); continue; }
  const b = new THREE.Box3().setFromObject(n), s = b.getSize(new THREE.Vector3()), t = trisOf(n), m = matsOf(n);
  total += t;
  const ud = n.userData ?? {}, car = CARS[id];
  const okSize = near(s.x, 4.5) && near(s.z, 1.8) && s.y >= HEIGHTS[0] && s.y <= HEIGHTS[1];
  const okOrigin = near(b.min.y, 0, 0.02) && near((b.min.x + b.max.x) / 2, 0, 0.02) && near((b.min.z + b.max.z) / 2, 0, 0.02);
  const okMats = ["Paint", "Glass", "Tire", "Head", "Tail"].every((k) => m.has(k));
  const okLamps = Array.isArray(ud.head) && Array.isArray(ud.tail) && ud.head[0] > 1.8 && ud.tail[0] < -1.8 && Array.isArray(ud.size) && near(ud.size[1], s.y, 0.03);
  const okBrand = car ? ud.brand === BRANDS[car.lead] : Object.values(BRANDS).includes(ud.brand);
  check(okSize && okOrigin && okMats && okLamps && okBrand && t <= BUDGET,
    `${id}: ${s.x.toFixed(2)} by ${s.z.toFixed(2)}, ${s.y.toFixed(2)} high, bottom ${b.min.y.toFixed(3)}; ${t} triangles; ${ud.brand}${okMats ? "" : `; materials ${[...m].join(", ")}`}${okLamps ? "" : "; lamp places missing"}`);
}
check(total <= BUDGET * CAR_MODEL_IDS.length, `all eighteen: ${total} triangles`);
for (const lead of Object.keys(BRANDS)) {
  const tiers = Object.values(CARS).filter((c) => c.lead === lead).map((c) => c.tier).sort();
  check(tiers.join() === "0,1,2,3,4", `${BRANDS[lead]} has a car in every tier`);
}

/* a pose as HighwayRun.js hands it to the 3D look */
const me = (carId) => ({ id: "me", n: 0, player: true, x: 0, y: 0, z: 0, heading: 0, kind: "car", carId, colour: "#c8322b", length: 4.5, width: 1.8 });
const traffic = (i) => ({ id: `t${i}`, n: i + 1, x: 20 + i * 10, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8 });
/* the model's own meshes, as drawn, in the group's frame (the lamps and indicators the game adds stand proud of the ends and are left out) */
function drawnBounds(e) {
  const b = new THREE.Box3();
  e.root.updateMatrixWorld(true);
  const inv = e.root.matrixWorld.clone().invert();
  let look = e.paintParts[0];
  while (look && look.parent !== e.body) look = look.parent;
  (look ?? e.body).traverse((o) => {
    if (!o.isMesh || o.material?.colorWrite === false || o.isSprite || o.userData.effect) return;
    const g = o.geometry; g.computeBoundingBox();
    b.union(g.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));
  });
  return b;
}
function section2(sab) {
  console.log(`2. in the game${sab ? " (sabotage: the models handed in at the wrong scale)" : ""}`);
  setCarModelsOn(true); setCarModels(templates(sab ? 2 : 1));
  let sizeOk = true;
  for (const id of CAR_IDS) {
    const A = newActors(new THREE.Group()), a = me(id);
    updateActors(A, [a], 0);
    const e = A.byId.get("me"), b = drawnBounds(e), s = b.getSize(new THREE.Vector3());
    const ok = near(s.x, 4.5, 0.02) && near(s.z, 1.8, 0.02) && near(b.max.y, loaded[id].userData.size[1], 0.05);
    sizeOk &&= ok;
    if (sab) continue;
    check(e.model === true && e.tpl === loaded[id] && ok, `${CARS[id].brand} ${CARS[id].name} is built from its own model, drawn ${s.x.toFixed(2)} by ${s.z.toFixed(2)}, ${b.max.y.toFixed(2)} high`);
  }
  if (sab) { check(!sizeOk, "the wrong scale is caught by the size check"); return; }
  const A = newActors(new THREE.Group());
  updateActors(A, [me("gt")], 0);
  const e = A.byId.get("me"), red = new THREE.Color("#c8322b").getHex();
  check(e.paintParts.length > 0 && e.paintParts.every((p) => p.material.color.getHex() === red), `the player's paint is on the model (${e.paintParts.length} painted parts)`);
  check(e.lamps.tail.length > 0, `the model's tail lamps are the ones that light (${e.lamps.tail.length})`);
  check(carModelIdOf({ kind: "car", player: true }) === "fastback" && carModelIdOf({ kind: "car", player: true, carId: "nope" }) === "fastback", "a player's car with no id (the rounds) is the default car");
  /* traffic: the everyday bodies, each car keeping its own, and the body not tied to the paint */
  const ids = Array.from({ length: 300 }, (_, i) => carModelIdOf(traffic(i)));
  check(ids.every((id) => TRAFFIC_MODEL_IDS.includes(id)) && new Set(ids).size === TRAFFIC_MODEL_IDS.length, `traffic is drawn from the ${TRAFFIC_MODEL_IDS.length} everyday bodies, all of them in use`);
  const T = newActors(new THREE.Group()), cars = Array.from({ length: 12 }, (_, i) => traffic(i));
  updateActors(T, cars, 0); const first = cars.map((a) => T.byId.get(a.id));
  for (const a of cars) a.x += 5;
  updateActors(T, cars, 0.1);
  check(cars.every((a, i) => T.byId.get(a.id) === first[i] && first[i].model === true), "a traffic car keeps its body as it drives (not rebuilt)");
  const pairs = new Set(Array.from({ length: 300 }, (_, i) => { const a = traffic(i), e2 = newActors(new THREE.Group()); updateActors(e2, [a], 0); return `${carModelIdOf(a)}|${e2.byId.get(a.id).colour}`; }));
  check(pairs.size > 30, `a body comes in many paints (${pairs.size} body and paint pairs in 300 cars)`);
  /* switched off, or nothing loaded: the boxes */
  setCarModelsOn(false); updateActors(A, [me("gt")], 0.2);
  check(A.byId.get("me").model === false && carModelFor(me("gt")) === null, "switched off, the car is rebuilt from the boxes");
  setCarModelsOn(true); updateActors(A, [me("gt")], 0.3);
  check(A.byId.get("me").model === true, "switched on again, the model is back");
  setCarModels(null); updateActors(A, [me("gt")], 0.4);
  check(A.byId.get("me").model === false, "with no models loaded (as in node), the boxes");
  setCarModels(loaded);
  check(["truck", "bus", "rigcab", "trailer"].every((kind) => carModelFor({ id: "v", kind }) === null) && carModelFor({ id: "p", kind: "car", ped: true }) === null, "trucks, buses, the rig and walkers never use a car model");
}
section2(false);
section2(true);
setCarModels(null);

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
