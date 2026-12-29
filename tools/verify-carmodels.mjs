/* =====================================================================
   THE BLENDER CARS' CHECK (Jay, 14 December: "We have 15 cars right now and each one needs a look ... a few brands ... that carry a distinctive look and personality through the tiers";
   15 December: "Truck's good, start cars"). No GPU: the model file and the cars actors.js builds from it.
     1. THE FILE: src/game/three/models/cars.glb (and cars.glb.js, its bytes as the game imports them) holds all fifteen cars of cars.js and the three traffic bodies, each built to the
        sim's car (4.5 by 1.8 m, within 1 cm), its origin at its centre on the road, few enough triangles for a phone, the materials the game swaps in named, its lamp places written,
        and each car carrying its region (cars.js REGIONS; Jay, 22 December, the makes became America, Europe and Asia).
     2. IN THE GAME: with the models handed to actors.js, the player's car is built from its own model at the pose's size and in its paint, with tail lamps that light; a traffic car is
        built from one of the everyday bodies and keeps it; switched off, or with no models loaded, every car is the boxes again; trucks, buses and walkers never use them.
     3. THE WHEELS SHOW (Jay, 18 December, after the showcase's close view: "you can see the wheels through the rest of the car"): every wheel of every body sits in an arch, so
        a look at it straight from the side meets the tyre or the rim first, and a look just above the tyre's top half passes into the arch, never meeting the body's side (the old
        bodies, which ran down to the sill over the wheels, FAIL this: run 18 December on the 17 December file, every body failed it).
   SABOTAGE: the models handed in at the wrong scale (their recorded size doubled) must FAIL the size check of section 2. A painted plate laid over the Hatch's left front wheel
   must FAIL section 3 (run 18 December: it fired, "the sabotaged Hatch: 9 of 9 looks at its left front wheel meet the plate").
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
import { CARS, CAR_IDS, BODY_IDS, REGIONS } from "../src/game/cars.js";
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
check(BODY_IDS.length === 15 && CAR_MODEL_IDS.length === 18 && CAR_IDS.every((id) => BODY_IDS.includes(CARS[id].body)), `fifteen car bodies and three traffic bodies, and each of the ${CAR_IDS.length} cars drawn with one of the fifteen (cars.js body; the garage, 22 December)`);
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
  const okBrand = car ? ud.region === car.regionName : REGIONS.some((r) => r.name === ud.region);
  check(okSize && okOrigin && okMats && okLamps && okBrand && t <= BUDGET,
    `${id}: ${s.x.toFixed(2)} by ${s.z.toFixed(2)}, ${s.y.toFixed(2)} high, bottom ${b.min.y.toFixed(3)}; ${t} triangles; ${ud.region}${okMats ? "" : `; materials ${[...m].join(", ")}`}${okLamps ? "" : "; lamp places missing"}`);
}
check(total <= BUDGET * CAR_MODEL_IDS.length, `all eighteen: ${total} triangles`);
for (const r of REGIONS) {
  const n = Object.values(CARS).filter((c) => c.region === r.id).length;
  check(n === 8, `${r.name} has eight cars (${n})`);
}

/* 3. Nine looks at each wheel straight from its side (its hub and eight points round 0.85 of its radius), from outside the car: the first thing each meets must be the tyre or the rim. */
function wheelLooks(node, id, only = null) {
  node.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), out = {};
  for (const w of ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]) {
    if (only && w !== only) continue;
    const part = gltf.scene.getObjectByName(`${id}~${w}`);
    if (!part) { out[w] = null; continue; }
    const b = new THREE.Box3().setFromObject(part), c = b.getCenter(new THREE.Vector3()), r = (b.max.y - b.min.y) / 2, side = Math.sign(c.z);
    let seen = 0, n = 0;
    for (let k = -1; k < 8; k++) {
      const a = (k * Math.PI) / 4, d = k < 0 ? 0 : 0.85 * r;
      ray.set(new THREE.Vector3(c.x + d * Math.cos(a), c.y + d * Math.sin(a), side * 3), new THREE.Vector3(0, 0, -side));
      const hit = ray.intersectObject(node, true)[0];
      n++;
      if (hit && ["Tire", "Trim"].includes(hit.object.material.name)) seen++;
    }
    /* and five looks just above the tyre, round its top half, 1.2 cm out from it: they pass into the arch (to the dark well behind it), never meet the body's side */
    let open = 0, m = 0;
    for (let k = 1; k <= 5; k++) {
      const a = (k * Math.PI) / 6, d = r + 0.012;
      ray.set(new THREE.Vector3(c.x + d * Math.cos(a), c.y + d * Math.sin(a), side * 3), new THREE.Vector3(0, 0, -side));
      const hit = ray.intersectObject(node, true)[0];
      m++;
      if (hit && hit.object.material.name !== "Paint") open++;
    }
    out[w] = { seen, n, open, m };
  }
  return out;
}
console.log("3. the wheels show");
for (const id of CAR_MODEL_IDS) {
  const n = gltf.scene.getObjectByName(id), looks = wheelLooks(n, id), ws = Object.values(looks);
  const all = ws.length === 4 && ws.every((v) => v && v.n === 9 && v.seen === v.n && v.m === 5 && v.open === v.m);
  check(all, `${id}: ${ws.map((v) => (v ? `${v.seen}/${v.n}` : "no wheel")).join(", ")} looks at its four wheels meet the tyre or rim; ${ws.map((v) => (v ? `${v.open}/${v.m}` : "-")).join(", ")} just above the tyre find the arch`);
}
{
  /* the sabotage: a painted plate over the Hatch's left front wheel, 1 cm outside it */
  const n = gltf.scene.getObjectByName("hatch").clone(true), part = gltf.scene.getObjectByName("hatch~wheel_fl");
  const b = new THREE.Box3().setFromObject(part), c = b.getCenter(new THREE.Vector3()), side = Math.sign(c.z);
  const paint = new THREE.MeshBasicMaterial(); paint.name = "Paint";
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paint);
  plate.position.set(c.x, c.y, side > 0 ? b.max.z + 0.01 : b.min.z - 0.01); if (side < 0) plate.rotation.y = Math.PI; n.add(plate);
  const v = wheelLooks(n, "hatch", "wheel_fl").wheel_fl;
  check(v && v.n === 9 && v.seen === 0, `the sabotaged Hatch: ${v ? v.n - v.seen : "?"} of ${v ? v.n : "?"} looks at its left front wheel meet the plate`);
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
    const body = CARS[id].body, hero = sab ? null : loaded[`hero_${id}`], tpl = hero ?? loaded[body];
    /* a garage car (heroes.glb) is the sim's 4.5 by 1.8 m body with its mirrors (and a roadster's side pipes) standing out of it, so it may be up to 1.96 m across */
    const ok = hero ? near(s.x, hero.userData.length ?? 4.5, 0.06) && s.x <= 4.56 && s.z >= 1.79 && s.z <= 1.96 && near(b.max.y, hero.userData.size[1], 0.05) : near(s.x, 4.5, 0.02) && near(s.z, 1.8, 0.02) && near(b.max.y, loaded[body].userData.size[1], 0.05);
    sizeOk &&= ok;
    if (sab) continue;
    check(e.model === true && e.tpl === tpl && ok, `${CARS[id].regionName} ${CARS[id].name} is built from ${hero ? `its garage model (hero_${id})` : `its body's model (${body})`}, drawn ${s.x.toFixed(2)} by ${s.z.toFixed(2)}, ${b.max.y.toFixed(2)} high`);
  }
  if (sab) { check(!sizeOk, "the wrong scale is caught by the size check"); return; }
  const A = newActors(new THREE.Group());
  updateActors(A, [me("gt")], 0);
  const e = A.byId.get("me"), red = new THREE.Color("#c8322b").getHex();
  check(e.paintParts.length > 0 && e.paintParts.every((p) => p.material.color.getHex() === red), `the player's paint is on the model (${e.paintParts.length} painted parts)`);
  check(e.lamps.tail.length > 0, `the model's tail lamps are the ones that light (${e.lamps.tail.length})`);
  const drawnAs = (id) => (loaded[`hero_${id}`] ? `hero_${id}` : CARS[id].body);
  check(carModelIdOf({ kind: "car", player: true }) === drawnAs("fastback") && carModelIdOf({ kind: "car", player: true, carId: "nope" }) === drawnAs("fastback") && carModelIdOf({ kind: "car", player: true, carId: "supra" }) === drawnAs("supra"), "a player's car with no id (the rounds) is the default car; any car is drawn with its own garage model, or its body where it has none");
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

/* 4. THE GARAGE'S CARS (Jay, 22 December: "Test build first"; 23 December, Europe after "Look good ... we can move on"; tools/blender/export_heroes.py -> models/heroes.glb):
   the American and European cars built to CAR-DESIGN.md, in their own file, each
   within the phone's budget (9,000 triangles, CAR-DESIGN.md section 11), on the road at its centre, the materials the game swaps named, its crash pieces and its upgrade parts there;
   in the game, drawn as the player's car, an upgrade adds its parts on their mounts and Handling 1 and up lowers the body by the car's own drop.
   SABOTAGE (run 23 December): HERO_BUDGET set to 7,000 FAILED the budget line for all eight cars; put back, all ok. */
console.log("4. the garage's cars");
const HERO_BUDGET = 9000;
const hbuf = fs.readFileSync(new URL("../src/game/three/models/heroes.glb", import.meta.url));
const HERO_B64 = (await import("../src/game/three/models/heroes.glb.js")).default;
check(Buffer.from(HERO_B64, "base64").equals(hbuf), `heroes.glb.js holds the same ${hbuf.length} bytes as heroes.glb`);
const hab = hbuf.buffer.slice(hbuf.byteOffset, hbuf.byteOffset + hbuf.byteLength);
const hg = await new Promise((res, rej) => new GLTFLoader().parse(hab, "", res, rej));
const BUILT = CAR_IDS.filter((id) => ["america", "europe", "asia"].includes(CARS[id].region));
check(BUILT.length === 24 && BUILT.every((id) => !!loaded[`hero_${id}`]), `the game's loader adds a garage model for each of the ${BUILT.length} cars, America, Europe and Asia`);
for (const id of BUILT) {
  const n = hg.scene.getObjectByName(`hero_${id}`);
  if (!n) { check(false, `hero_${id} is in heroes.glb`); continue; }
  const b = new THREE.Box3().setFromObject(n), s = b.getSize(new THREE.Vector3()), t = trisOf(n), m = matsOf(n), ud = n.userData ?? {};
  const pieces = (ud.parts ?? []).filter((p) => hg.scene.getObjectByName(`hero_${id}~${p}`)), ups = (ud.ups ?? []).filter((u) => hg.scene.getObjectByName(`hero_${id}+${u}`));
  check(t <= HERO_BUDGET && ud.region === CARS[id].regionName, `${CARS[id].name}: ${t} triangles (budget ${HERO_BUDGET}), region ${ud.region}`);
  check(near(b.min.y, 0, 0.02) && near((b.min.x + b.max.x) / 2, 0, 0.03) && near((b.min.z + b.max.z) / 2, 0, 0.02) && near(s.x, ud.length ?? 4.5, 0.06) && s.x <= 4.56, `${CARS[id].name}: on the road at its centre, ${s.x.toFixed(2)} m long (drawn ${ud.length ?? 4.5} m, inside the sim's 4.5 m)`);
  const popups = ["stingray", "countach", "citycar", "miata", "rx7", "aero"].includes(id);   // pop-up lamps (Downburst, Gavia, Kestrel, Hobby, Laggar, Gyrfalcon) are closed: no Head showing
  check(["Paint", "Glass", "Tire", "Tail"].every((k) => m.has(k)) && (popups || m.has("Head")), `${CARS[id].name}: Paint, Glass, Tire${popups ? "" : ", Head"} and Tail named, so the game's paint and lamps take`);
  check(!!hg.scene.getObjectByName(`hero_${id}~core`) && ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr", "hood", "bumper_f", "bumper_r"].every((p) => pieces.includes(p)), `${CARS[id].name}: crash pieces ${pieces.join(", ")}`);
  check(["brakes1", "brakes2", "engine2", "engine3", "handling2", "handling3"].every((u) => ups.includes(u)), `${CARS[id].name}: upgrade parts ${ups.join(", ")}`);
}
{
  setCarModelsOn(true); setCarModels(loaded);
  const A = newActors(new THREE.Group());
  const plain = { ...me("wingedhatch") }, fitted = { ...me("wingedhatch"), id: "me2", ups: { engine: 3, brakes: 2, handling: 3 } };
  updateActors(A, [plain, fitted], 0);
  const e0 = A.byId.get("me"), e1 = A.byId.get("me2");
  const count = (e) => { let k = 0; e.look.traverse((o) => { if (o.isMesh) k++; }); return k; };
  let dropped = null; e1.look.traverse((o) => { if (dropped === null && o !== e1.look && o.isGroup && o.position.y < 0) dropped = o.position.y; });
  check(e0.tpl === loaded.hero_wingedhatch && count(e1) > count(e0), `Gale with every upgrade draws more parts than stock (${count(e1)} meshes, stock ${count(e0)})`);
  check(dropped !== null && near(-dropped, loaded.hero_wingedhatch.userData.drop, 1e-6), `and its body sits lower by the car's own drop (${(-(dropped ?? 0) * 100).toFixed(1)} cm, not the old cars' ${(0.045 * 100).toFixed(1)})`);
}
setCarModels(null);

/* 6. THE PACKS (29 December; src/game/three/modelpack.js, tools/pack-models.mjs): a build sends each file as packs in place of its 17 MB of text. Every car in both files comes back from its pack with the same pieces, names,
   materials, lamp places and triangles, each point within half a grid step of the file's own and each normal within a 16-bit step, and the garage's cars together come to under a sixth of the .glb.js.
   SABOTAGE (run 29 December): STEP doubled in unpack alone FAILED every "points" line; a normal's sign lost in pack FAILED the normals. */
console.log("6. the packs a build sends");
{
  const { pack, unpack, readGlb, STEP } = await import("../src/game/three/modelpack.js"), { carsIn, ofCar } = await import("./pack-models.mjs"), { gzipSync } = await import("node:zlib");
  const lists = (bytes) => { const { json, bin } = readGlb(bytes), read = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = a.count * { SCALAR: 1, VEC3: 3 }[a.type], from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), raw = bin.slice(from, from + n * (a.componentType === 5126 ? 4 : 2)); return a.componentType === 5126 ? new Float32Array(raw.buffer) : new Uint16Array(raw.buffer); };
    return new Map(json.nodes.map((n) => [n.name, { n, prims: n.mesh == null ? [] : json.meshes[n.mesh].primitives.map((p) => ({ m: JSON.stringify(json.materials?.[p.material] ?? null), pos: read(p.attributes.POSITION), nor: read(p.attributes.NORMAL), idx: read(p.indices), keys: Object.keys(p.attributes).sort().join() })) }])); };
  const plainNode = ({ mesh, children, ...n }) => JSON.stringify(n), off = (a, b) => { let d = a.length === b.length ? 0 : Infinity; for (let i = 0; i < a.length && d < 1; i++) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
  for (const [name, bytes, cars] of [["cars.glb", new Uint8Array(buf), null], ["heroes.glb", new Uint8Array(hbuf), carsIn(new Uint8Array(hbuf), "hero_")]]) {
    const was = lists(bytes); let size = 0, same = true, points = 0, normals = 0, nodes = 0, tris = 0;
    for (const car of cars ?? [null]) {
      const p = pack(bytes, car ? ofCar(car) : undefined); size += gzipSync(p, { level: 9 }).length;
      for (const [n, now] of lists(unpack(p))) {
        const old = was.get(n); nodes++; if (!old || plainNode(old.n) !== plainNode(now.n) || old.prims.length !== now.prims.length) { same = false; continue; }
        now.prims.forEach((q, i) => { const o = old.prims[i]; if (o.m !== q.m || o.keys !== q.keys || off(o.idx, q.idx) !== 0) same = false; points = Math.max(points, off(o.pos, q.pos)); normals = Math.max(normals, off(o.nor, q.nor)); tris += q.idx.length / 3; });
      }
    }
    check(same && nodes === was.size, `${name}: ${nodes} of ${was.size} pieces, the same names, materials, places and ${Math.round(tris)} triangles`);
    check(points <= STEP / 2 + 1e-6, `${name}: points within ${(points * 1000).toFixed(3)} mm of the file's`);
    check(normals <= 0.5 / 32767 + 1e-6, `${name}: normals within ${normals.toExponential(1)}`);
    if (cars) check(cars.length === 24 && size < 17149021 / 6, `${name}: ${cars.length} packs, ${(size / 1e6).toFixed(2)} MB on the way`);
  }
}

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
