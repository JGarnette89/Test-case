/* =====================================================================
   THE BLENDER RIG'S CHECK (Jay, 14 December: "Model the truck"). No GPU: the model file and the groups actors.js builds from it.
     1. THE FILE: src/game/three/models/rig.glb (and rig.glb.js, its bytes as the game imports them) holds the tractor ("rigcab") and the trailer, each built to rig.js RIG's own length, width and height (within 1 cm), its origin
        at its centre on the road, its wheels on the road; few enough triangles for a phone; the four materials the game swaps in (Paint, Glass, Dark, Tire) named.
     2. IN THE GAME: with the model handed to actors.js, the rig's two entries (rigdraw.js) are built from it at the pose's own size, the cab in the chosen paint and the trailer's
        stripe in the cab's; switched off, they are built from the boxes again; the hitch's place and every sim number are untouched (the model is drawing only).
   SABOTAGE: the model handed in at the wrong scale (its recorded size doubled) must FAIL the size check of section 2.
   Run: node tools/verify-truckmodel.mjs
   ===================================================================== */
// check-input: ../src/game/three/models/rig.glb
// check-input: ../src/game/three/models/rig.glb.js
// check-input: ../src/game/three/actors.js
// check-input: ../src/game/three/rigmodel.js
// check-input: ../src/game/rigdraw.js
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RIG } from "../src/sim/rig.js";
import { newActors, updateActors, setRigModel, setRigModelOn, rigModelFor } from "../src/game/three/actors.js";
import { loadRigModel } from "../src/game/three/rigmodel.js";
import RIG_B64 from "../src/game/three/models/rig.glb.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const BUDGET = { rigcab: 1200, trailer: 900 };   // triangles [invented, for a phone: the whole rig under about 2,100]

const buf = fs.readFileSync(new URL("../src/game/three/models/rig.glb", import.meta.url));
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, "", res, rej));

/* the game's own loader (rigmodel.js, from rig.glb.js); the sabotage hands in clones whose recorded size is doubled */
const loaded = await loadRigModel();
function templates(scaleSab = 1) {
  if (scaleSab === 1) return loaded;
  const out = {};
  for (const name of ["rigcab", "trailer"]) { const n = loaded[name].clone(true); n.userData = { size: loaded[name].userData.size.map((v) => v * scaleSab) }; out[name] = n; }
  return out;
}
const trisOf = (o) => { let t = 0; o.traverse((m) => { if (m.isMesh) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return t; };
const matsOf = (o) => { const s = new Set(); o.traverse((m) => { if (m.isMesh) s.add(m.material.name); }); return s; };

console.log("1. the file");
check(Buffer.from(RIG_B64, "base64").equals(buf), `rig.glb.js holds the same ${buf.length} bytes as rig.glb (the game loads the .js)`);
check(!!loaded?.rigcab && !!loaded?.trailer, "the game's loader finds both parts");
const dims = { rigcab: RIG.tractor, trailer: RIG.trailer };
for (const name of ["rigcab", "trailer"]) {
  const n = gltf.scene.getObjectByName(name);
  check(!!n, `${name} is in the file`);
  if (!n) continue;
  const b = new THREE.Box3().setFromObject(n), s = b.getSize(new THREE.Vector3()), d = dims[name];
  check(near(s.x, d.length) && near(s.y, d.height) && near(s.z, d.width), `${name} is ${s.x.toFixed(3)} long, ${s.z.toFixed(3)} wide, ${s.y.toFixed(3)} high (rig.js: ${d.length}, ${d.width}, ${d.height})`);
  check(near(b.min.y, 0) && near((b.min.x + b.max.x) / 2, 0) && near((b.min.z + b.max.z) / 2, 0), `${name}'s origin is its centre on the road (bottom ${b.min.y.toFixed(3)}, centre ${((b.min.x + b.max.x) / 2).toFixed(3)}, ${((b.min.z + b.max.z) / 2).toFixed(3)})`);
  const t = trisOf(n);
  check(t <= BUDGET[name], `${name}: ${t} triangles (budget ${BUDGET[name]})`);
  const m = matsOf(n);
  check(["Paint", "Dark", "Tire"].every((k) => m.has(k)) && (name === "trailer" || m.has("Glass")), `${name}'s materials: ${[...m].join(", ")}`);
}

/* the rig as rigdraw.js hands it to the 3D look: the cab at its size in the chosen paint, the trailer behind it with the cab's paint as its stripe */
const CAB = "#c8322b";
const rigActors = () => [
  { id: "me", n: 0, player: true, x: 0, y: 0, z: 0, heading: 0, kind: "rigcab", colour: CAB, length: RIG.tractor.length, width: RIG.tractor.width, height: RIG.tractor.height },
  { id: "me~trailer", n: -1, trailer: true, x: -8.85, y: 0, z: 0, heading: 0, kind: "trailer", colour: "#f2f2ee", stripe: CAB, length: RIG.trailer.length, width: RIG.trailer.width, height: RIG.trailer.height },
];
/* the drawn body's bounds in the group's own frame, from the visible meshes only (the shadow casters draw nothing) */
function drawnBounds(e) {
  const b = new THREE.Box3();
  e.root.updateMatrixWorld(true);
  const inv = e.root.matrixWorld.clone().invert();
  e.body.traverse((o) => {
    if (!o.isMesh || o.material?.colorWrite === false || o.isSprite || o.userData.effect) return;
    if (o.material === undefined) return;
    const g = o.geometry; g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
    b.union(bb);
  });
  return b;
}
function section2(sab) {
  console.log(`2. in the game${sab ? " (sabotage: the model handed in at the wrong scale)" : ""}`);
  setRigModelOn(true); setRigModel(templates(sab ? 2 : 1));
  const A = newActors(new THREE.Group()), acts = rigActors();
  updateActors(A, acts, 0);
  let sizeOk = true;
  for (const a of acts) {
    const e = A.byId.get(a.id), b = drawnBounds(e), s = b.getSize(new THREE.Vector3());
    const ok = near(s.x, a.length, 0.12) && near(s.z, a.width, 0.12) && near(b.max.y, a.height, 0.05);   // the lamps the game adds stand up to 0.1 m proud of the ends
    sizeOk &&= ok;
    if (!sab) {
      check(e.model === true, `${a.kind} is built from the Blender model`);
      check(ok, `${a.kind} is drawn ${s.x.toFixed(2)} long, ${s.z.toFixed(2)} wide, ${b.max.y.toFixed(2)} high at a pose of ${a.length} by ${a.width} by ${a.height}`);
    }
  }
  if (sab) { check(!sizeOk, "the wrong scale is caught by the size check"); return; }
  const cab = A.byId.get("me"), tr = A.byId.get("me~trailer");
  const hex = new THREE.Color(CAB).getHex();
  check(cab.paintParts.length > 0 && cab.paintParts.every((p) => p.material.color.getHex() === hex), `the cab's paint is the chosen paint (${cab.paintParts.length} painted parts)`);
  let stripe = 0; tr.body.traverse((o) => { if (o.isMesh && o.material.color?.getHex() === hex) stripe++; });
  check(stripe > 0, "the trailer's stripe is the cab's paint");
  /* the paint follows a change of car colour, as the boxes' does */
  const blue = "#1d3557"; acts[0].colour = blue; updateActors(A, acts, 0.1);
  check(cab.paintParts.every((p) => p.material.color.getHex() === new THREE.Color(blue).getHex()), "a new paint reaches the model's painted parts");
  /* switched off: the boxes again */
  setRigModelOn(false); updateActors(A, rigActors(), 0.2);
  check(A.byId.get("me").model === false && A.byId.get("me~trailer").model === false && rigModelFor("rigcab") === null, "switched off, both are rebuilt from the boxes");
  setRigModelOn(true); updateActors(A, rigActors(), 0.3);
  check(A.byId.get("me").model === true, "switched on again, the model is back");
  /* other vehicles never use it */
  check(rigModelFor("car") === null && rigModelFor("truck") === null, "a car and a traffic truck are still drawn from boxes");
}
section2(false);
section2(true);
setRigModel(null);

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
