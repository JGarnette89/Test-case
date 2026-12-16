/* =====================================================================
   THE PARTS THAT COME OFF, CHECKED (Jay, 16 December: "some body damage/lost parts on impact"; he picked the parts built in Blender, a test on the Economy hatch first).
   No GPU: the model file and what three/actors.js does with it.
     1. THE FILE: the hatch carries its core and its parts (two bumpers, the hood, the wing, four wheels) beside the whole car; core and parts add up to the whole, each part
        sits inside the car, and a car with no parts (the gt) carries none.
     2. A CRASH: a traffic hatch drawn whole until it crashes; struck in front at speed it sheds its front bumper, its hood and a front wheel, which leave the car, fly forward
        with its momentum, land on the road and come to rest; the car keeps its other parts. Struck in the side, it sheds a wheel on that side.
     3. THE PLAYER'S CAR: `wrecked` breaks it; a fresh run (no `wrecked`) builds it whole again and clears the road.
     4. NO MODELS (a check in node, or the Car look off): a crash draws the boxes as before, and nothing is thrown.
   SABOTAGE: the hit read from the wrong side (the other car placed behind) must FAIL section 2's front-bumper line.
   Run: node tools/verify-damage.mjs
   ===================================================================== */
// check-input: ../src/game/three/models/cars.glb.js
// check-input: ../src/game/three/actors.js
// check-input: ../src/game/three/carmodels.js
import * as THREE from "three";
import { newActors, updateActors, setCarModels, setCarModelsOn, carModelIdOf, shedOf } from "../src/game/three/actors.js";
import { loadCarModels } from "../src/game/three/carmodels.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const loaded = await loadCarModels();
const tris = (o) => { let t = 0; o.traverse((m) => { if (m.isMesh) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return t; };

console.log("1. the file");
const PARTS = ["bumper_f", "bumper_r", "hood", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr", "wing"];
const hatch = loaded.hatch, names = hatch.userData.parts ?? [];
check(PARTS.every((p) => names.includes(p)) && names.length === PARTS.length, `the hatch names its parts: ${names.join(", ")}`);
const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
const B64 = (await import("../src/game/three/models/cars.glb.js")).default;
const bin = Buffer.from(B64, "base64"), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, "", res, rej));
const core = gltf.scene.getObjectByName("hatch~core"), parts = names.map((p) => gltf.scene.getObjectByName(`hatch~${p}`));
check(!!core && parts.every(Boolean), "the core and every part are in the file");
const sum = tris(core) + parts.reduce((t, p) => t + tris(p), 0);
check(sum === tris(hatch), `core and parts add up to the whole car (${sum} and ${tris(hatch)} triangles)`);
const whole = new THREE.Box3().setFromObject(hatch);
const inside = parts.every((p) => { const b = new THREE.Box3().setFromObject(p); return b.min.x >= whole.min.x - 0.01 && b.max.x <= whole.max.x + 0.01 && b.min.y >= -0.01 && b.max.y <= whole.max.y + 0.01 && b.min.z >= whole.min.z - 0.01 && b.max.z <= whole.max.z + 0.01; });
check(inside, "every part sits inside the car, at its place on it");
check(!gltf.scene.getObjectByName("gt~core") && !loaded.gt.userData.parts, "a car not yet built with parts (the gt) carries none");

/* a traffic car whose body is the hatch */
let n = 0; while (carModelIdOf({ id: `t${n}`, kind: "car" }) !== "hatch") n++;
const id = `t${n}`;
const car = (x, extra = {}) => ({ id, n: 1, x, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8, ...extra });
const looks = (e) => { let c = 0; e.look.traverse((o) => { if (o.isMesh) c++; }); return c; };

function crash(otherAt, label) {
  setCarModelsOn(true); setCarModels(loaded);
  const A = newActors(new THREE.Group()), other = { id: "o", n: 2, x: otherAt[0], y: otherAt[1], z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8 };
  updateActors(A, [car(0), { ...other }], 0);
  const e = A.byId.get(id), meshes0 = looks(e);
  updateActors(A, [car(3), { ...other }], 0.1);   // 30 m/s, the other car standing
  const whole0 = !e.broken && A.debris.length === 0;
  updateActors(A, [car(3, { crashed: true, colour: "#ff8a1e" }), { ...other, crashed: true }], 0.1);
  const shed = A.debris.map((p) => p.obj.name.replace("hatch~", ""));
  const kept = looks(A.byId.get(id));
  for (let i = 1; i <= 60; i++) updateActors(A, [car(3, { crashed: true, colour: "#ff8a1e" }), { ...other, crashed: true }], 0.1 + i * 0.05);
  return { A, e, whole0, shed, meshes0, kept, label };
}

console.log("2. a crash");
for (const sab of [false, true]) {
  const r = crash(sab ? [-4.6, 0] : [4.6, 0], sab ? "sabotage: the hit read from behind" : "struck in front at 30 m/s");
  if (sab) { check(!r.shed.includes("bumper_f"), `(${r.label}) the front bumper line must fail: shed ${r.shed.join(", ")}`); continue; }
  check(r.whole0, "the hatch is drawn whole before the crash");
  check(["bumper_f", "hood"].every((p) => r.shed.includes(p)) && r.shed.some((p) => p.startsWith("wheel_f")) && !r.shed.includes("bumper_r"), `${r.label}: it sheds ${r.shed.join(", ")}`);
  check(r.kept < r.meshes0, `the car keeps the rest (${r.kept} meshes on it, ${r.meshes0} whole)`);
  const ps = r.A.debris.map((p) => p.obj.position);
  check(ps.every((p) => p.x > 3 + 2), `the parts carry forward with the car (${ps.map((p) => p.x.toFixed(1)).join(", ")} m, the car at 3 m)`);
  check(r.A.debris.every((p) => { const b = new THREE.Box3().setFromObject(p.obj); return b.min.y > -0.02 && b.min.y < 0.6; }), "they lie on the road, not in it");
  check(r.A.debris.every((p) => p.rest), "they have come to rest after 3 s");
  check(r.A.debris.every((p) => r.A.group.children.includes(p.obj)), "they are in the scene, apart from the car");
}
check(shedOf(0.5, -1.8, 0.6).includes("wheel_fl") && shedOf(-0.5, 1.8, 0.3).join() === "wheel_rr", "struck in the side, a wheel on that side comes off (harder, more)");

console.log("3. the player's car");
{
  setCarModelsOn(true); setCarModels(loaded);
  const A = newActors(new THREE.Group()), me = (x, extra = {}) => ({ id: "me", n: -1, player: true, carId: "hatch", colour: "#f2d45c", x, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8, ...extra });
  const o = { id: "o", n: 2, x: 6, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8 };
  updateActors(A, [me(0), o], 0); updateActors(A, [me(2.5), o], 0.1);
  updateActors(A, [me(2.5, { wrecked: true }), { ...o, crashed: true }], 0.15);
  const broke = A.byId.get("me").broken && A.debris.length > 0;
  check(broke, `wrecked, the player's hatch sheds ${A.debris.length} parts`);
  const painted = A.debris.filter((p) => { let ok = false; p.obj.traverse((m) => { if (m.isMesh && m.material.color?.getHexString() === "f2d45c") ok = true; }); return ok; });
  check(painted.some((p) => /bumper|hood/.test(p.obj.name)), `the body parts keep the car's paint (${painted.map((p) => p.obj.name.replace("hatch~", "")).join(", ")})`);
  updateActors(A, [me(0)], 5);
  const e = A.byId.get("me");
  check(!e.broken && A.debris.length === 0 && e.model === true, "a fresh run: the car is whole again and the road is clear");
}

console.log("4. no models");
{
  setCarModelsOn(false);
  const A = newActors(new THREE.Group());
  updateActors(A, [car(0), { id: "o", x: 4.6, y: 0, heading: 0, kind: "car" }], 0);
  updateActors(A, [car(3, { crashed: true }), { id: "o", x: 4.6, y: 0, heading: 0, kind: "car", crashed: true }], 0.1);
  check(A.byId.get(id).model === false && A.debris.length === 0, "the boxes: a crash throws nothing");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
