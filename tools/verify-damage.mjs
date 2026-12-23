/* =====================================================================
   THE PARTS THAT COME OFF, CHECKED (Jay, 16 December: "some body damage/lost parts on impact"; he picked the parts built in Blender, a test on the Economy hatch first;
   after trying it, "More parts, thrown farther" and "I'm looking for over the top", on every car).
   No GPU: the model file and what three/actors.js does with it.
     1. THE FILE: every one of the eighteen cars carries its core and its parts (bumpers, hood, boot, doors, mirrors, four wheels, and its roof and wing where it has them)
        beside the whole car; core and parts add up to the whole, and each part sits inside the car.
     2. A CRASH: a traffic hatch drawn whole until it crashes; struck in front at 6.5 m/s it sheds its front bumper, hood, wing, mirrors and a front wheel, and keeps its rear bumper;
        they leave the car, the front ones flying on ahead with its momentum, all thrown outward, land on the road and come to rest; the car keeps its other parts. Struck at 30 m/s it sheds nearly everything.
        Struck in the side, its door, mirror and wheel on that side.
     3. THE PLAYER'S CAR: `wrecked` breaks it; a fresh run (no `wrecked`) builds it whole again and clears the road.
     4. NO MODELS (a check in node, or the Car look off): a crash draws the boxes as before, and nothing is thrown.
   SABOTAGE: the hit read from the wrong side (the other car placed behind) must FAIL section 2's front-bumper line.
   Run: node tools/verify-damage.mjs
   ===================================================================== */
// check-input: ../src/game/three/models/cars.glb.js
// check-input: ../src/game/three/models/heroes.glb.js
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
const PARTS = ["boot", "bumper_f", "bumper_r", "door_l", "door_r", "hood", "mirror_l", "mirror_r", "roof", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr", "wing"];
const hatch = loaded.hatch, names = hatch.userData.parts ?? [];
check(PARTS.every((p) => names.includes(p)) && names.length === PARTS.length, `the hatch names its parts: ${names.join(", ")}`);
const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
const B64 = (await import("../src/game/three/models/cars.glb.js")).default;
const bin = Buffer.from(B64, "base64"), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, "", res, rej));
/* The garage's cars (22 December) are in a file of their own, heroes.glb.js, and their mirrors stay on the car (tools/blender/export_heroes.py). */
const HB = Buffer.from((await import("../src/game/three/models/heroes.glb.js")).default, "base64");
const heroes = await new Promise((res, rej) => new GLTFLoader().parse(HB.buffer.slice(HB.byteOffset, HB.byteOffset + HB.byteLength), "", res, rej));
const core = gltf.scene.getObjectByName("hatch~core"), parts = names.map((p) => gltf.scene.getObjectByName(`hatch~${p}`));
check(!!core && parts.every(Boolean), "the core and every part are in the file");
const sum = tris(core) + parts.reduce((t, p) => t + tris(p), 0);
check(sum === tris(hatch), `core and parts add up to the whole car (${sum} and ${tris(hatch)} triangles)`);
const whole = new THREE.Box3().setFromObject(hatch);
const inside = parts.every((p) => { const b = new THREE.Box3().setFromObject(p); return b.min.x >= whole.min.x - 0.01 && b.max.x <= whole.max.x + 0.01 && b.min.y >= -0.01 && b.max.y <= whole.max.y + 0.01 && b.min.z >= whole.min.z - 0.01 && b.max.z <= whole.max.z + 0.01; });
check(inside, "every part sits inside the car, at its place on it");
const MUST = ["boot", "bumper_f", "bumper_r", "door_l", "door_r", "hood", "mirror_l", "mirror_r", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
const bad = [];
for (const [cid, m] of Object.entries(loaded)) {
  const hero = cid.startsWith("hero_"), file = hero ? heroes : gltf, ps = m.userData.parts ?? [], c = file.scene.getObjectByName(`${cid}~core`), objs = ps.map((p) => file.scene.getObjectByName(`${cid}~${p}`));
  const t = c && objs.every(Boolean) ? tris(c) + objs.reduce((a, o) => a + tris(o), 0) : -1;
  if (!MUST.every((p) => ps.includes(p) || (hero && p.startsWith("mirror_"))) || t !== tris(m)) bad.push(`${cid} (${ps.length} parts, ${t} of ${tris(m)} triangles)`);
}
check(Object.keys(loaded).filter((k) => !k.startsWith("hero_")).length === 18 && Object.keys(loaded).length === 42 && bad.length === 0, `the eighteen cars and the garage's twenty-four carry their core and parts, adding up to the whole${bad.length ? `: not ${bad.join(", ")}` : ""}`);

/* a traffic car whose body is the hatch */
let n = 0; while (carModelIdOf({ id: `t${n}`, kind: "car" }) !== "hatch") n++;
const id = `t${n}`;
const car = (x, extra = {}) => ({ id, n: 1, x, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8, ...extra });
const looks = (e) => tris(e.look);

function crash(otherAt, label, step = 0.65) {
  setCarModelsOn(true); setCarModels(loaded);
  const A = newActors(new THREE.Group()), other = { id: "o", n: 2, x: otherAt[0], y: otherAt[1], z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8 };
  updateActors(A, [car(0), { ...other }], 0);
  const e = A.byId.get(id), meshes0 = looks(e);
  updateActors(A, [car(step), { ...other }], 0.1);   // step / 0.1 s, the other car standing
  const whole0 = !e.broken && A.debris.length === 0;
  updateActors(A, [car(step, { crashed: true, colour: "#ff8a1e" }), { ...other, crashed: true }], 0.1);
  const own = A.debris.filter((p) => p.obj.name.startsWith("hatch~"));   // the other car, crashed too, sheds its own
  const shed = own.map((p) => p.obj.name.replace("hatch~", ""));
  const kept = looks(A.byId.get(id));
  for (let i = 1; i <= 200; i++) updateActors(A, [car(step, { crashed: true, colour: "#ff8a1e" }), { ...other, crashed: true }], 0.1 + i * 0.05);
  return { A, own, e, whole0, shed, meshes0, kept, label };
}

console.log("2. a crash");
for (const sab of [false, true]) {
  const r = crash(sab ? [-4.6, 0] : [4.6, 0], sab ? "sabotage: the hit read from behind" : "struck in front at 6.5 m/s");
  if (sab) { check(!r.shed.includes("bumper_f"), `(${r.label}) the front bumper line must fail: shed ${r.shed.join(", ")}`); continue; }
  check(r.whole0, "the hatch is drawn whole before the crash");
  check(["bumper_f", "hood", "wing", "mirror_l", "mirror_r"].every((p) => r.shed.includes(p)) && r.shed.some((p) => p.startsWith("wheel_f")) && !r.shed.includes("bumper_r") && !r.shed.includes("roof"), `${r.label}: it sheds ${r.shed.join(", ")}`);
  check(r.kept < r.meshes0 && r.kept > r.meshes0 * 0.6, `the car keeps the rest (${r.kept} triangles on it, ${r.meshes0} whole)`);
  const front = r.own.filter((p) => /bumper_f|hood|wheel_f/.test(p.obj.name)), ps = front.map((p) => p.obj.position);
  check(ps.length >= 3 && ps.every((p) => p.x > 0.65 + 2), `the front parts fly on ahead of the car (${ps.map((p) => p.x.toFixed(1)).join(", ")} m, the car at 0.65 m)`);
  const far = Math.max(...r.own.map((p) => Math.hypot(p.obj.position.x - 0.65, p.obj.position.z)));
  check(far > 8, `thrown well clear, the farthest ${far.toFixed(1)} m from the car`);
  check(r.A.debris.every((p) => { const b = new THREE.Box3().setFromObject(p.obj); return b.min.y > -0.02 && b.min.y < 0.6; }), "they lie on the road, not in it");
  check(r.A.debris.every((p) => p.rest), "they have come to rest after 10 s");
  check(r.A.debris.every((p) => r.A.group.children.includes(p.obj)), "they are in the scene, apart from the car");
}
{
  const hard = crash([4.6, 0], "struck in front at 30 m/s", 3);
  check(hard.shed.length >= 11 && hard.shed.includes("roof"), `struck in front at 30 m/s, it sheds nearly everything: ${hard.shed.length} parts (${hard.shed.join(", ")})`);
}
check(["door_r", "mirror_r", "wheel_rr"].every((p) => shedOf(-0.5, 1.8, 0.3).includes(p)) && !shedOf(-0.5, 1.8, 0.3).some((p) => /_l$|bumper/.test(p)) && shedOf(0.5, -1.8, 0.95).length > shedOf(0.5, -1.8, 0.3).length,
  "struck in the side, the door, mirror and wheel on that side come off (harder, more)");

console.log("3. the player's car");
{
  setCarModelsOn(true); setCarModels(loaded);
  const A = newActors(new THREE.Group()), me = (x, extra = {}) => ({ id: "me", n: -1, player: true, carId: "hatch", colour: "#f2d45c", x, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8, ...extra });
  const o = { id: "o", n: 2, x: 6, y: 0, z: 0, heading: 0, kind: "car", length: 4.5, width: 1.8 };
  updateActors(A, [me(0), o], 0); updateActors(A, [me(2.5), o], 0.1);
  updateActors(A, [me(2.5, { wrecked: true }), { ...o, crashed: true }], 0.15);
  const broke = A.byId.get("me").broken && A.debris.length > 0;
  check(broke, `wrecked, the player's hatch sheds ${A.debris.filter((p) => p.obj.name.startsWith("hatch~")).length} parts`);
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
