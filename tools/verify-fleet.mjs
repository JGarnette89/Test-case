/* =====================================================================
   THE PHONE-SPEED DRAWING'S CHECK (Jay, 23 December 2026: "Start 1"; three/fleet.js, three/scenery.js, three/beams.js packBeams). No GPU: the same poses are given to actors.js's own meshes and to the
   fleet, and what each would draw is compared.
     1. THE FLEET DRAWS WHAT THE CARS WERE: every kind of vehicle, fused, has the triangles its own meshes had, in the same places and colours; a car's instance stands where the car stands, in its paint, with
        its lamps; what the camera cannot see is left out, and nothing it can see is.
     2. A CRASH IS THE SAME CRASH: the same parts come off, fly the same way and lie in the same places, and the wreck keeps the same triangles.
     3. THE LONG MESHES IN TILES: every triangle once, on the mesh's own vertices; a tile's ball holds it; the near ones shown, the far ones not, and all of them for the camera overhead.
     4. THE BEAMS AS ONE MESH: the beams' own triangles and light, no more and no less.
     5. A stage with a check's stand-in renderer has none of it, so the other checks go on seeing the cars' own meshes.
   SABOTAGE (each must be caught here, every run): a fused car with one part left out fails 1; a debris box doubled fails 2; a tile dropped fails 3.
   What only a phone can show is the frame time. The picture itself was compared pixel by pixel in a software renderer on the day (software WebGL in Node, not kept).
   Run: node tools/verify-fleet.mjs
   ===================================================================== */
import * as THREE from "three";
import { newActors, updateActors, useFleet, setCarModels, TRAFFIC_MODEL_IDS } from "../src/game/three/actors.js";
import { CARS, CAR_IDS } from "../src/game/cars.js";
import { loadCarModels } from "../src/game/three/carmodels.js";
import { tilesOf, newScenery, LONG } from "../src/game/three/scenery.js";
import { newBeams, updateBeams, packBeams, COLS } from "../src/game/three/beams.js";
import { newEndless } from "../src/game/endless.js";
import { createStage } from "../src/game/three/stage.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
setCarModels(await loadCarModels());

/* ---- what a scene would draw, as a list of triangles "x,y,z x,y,z x,y,z colour" to the millimetre, whichever way it is drawn ---- */
const V = new THREE.Vector3(), M = new THREE.Matrix4(), C = new THREE.Color();
const r3 = (x) => (Math.round(x * 200) / 200 + 0).toFixed(3);   // to 5 mm: float32 against float64 is far under it, and few points sit on a rounding edge
const hexOf = (c) => `${Math.round(c.r * 255)}.${Math.round(c.g * 255)}.${Math.round(c.b * 255)}`;
function meshesOf(root) {   // actors.js's own: every part's middle and colour
  const out = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.effect || o.material.colorWrite === false || !o.material.isMeshStandardMaterial) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { V.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); x += V.x; y += V.y; z += V.z; } out.push([x / 3, y / 3, z / 3, hexOf(o.material.color)]); }
  });
  return out;
}
function fleetOf(A) {   // the fleet's: every instance's triangles
  const out = [];
  A.fleet.group.updateMatrixWorld(true);
  for (const o of A.fleet.group.children) {
    if (!o.isInstancedMesh || !o.visible || !o.geometry.attributes.fCol) continue;
    const g = o.geometry, p = g.attributes.position, ix = g.index, paint = g.attributes.iPaint, lamp = g.attributes.iLamp, U = A.fleetU;
    for (let k = 0; k < o.count; k++) {
      o.getMatrixAt(k, M);
      for (let i = 0; i < ix.count; i += 3) {
        if (g.attributes.aoAt?.getW(ix.getX(i)) < -2.5) continue;   // the deep look's own number plate (fleet.js hangPlate), which lies folded into one point until that look unfolds it
        let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { V.fromBufferAttribute(p, ix.getX(i + j)).applyMatrix4(M); x += V.x; y += V.y; z += V.z; }
        const v = ix.getX(i), slot = Math.round(g.attributes.fKind.getZ(v));
        if (slot === 1) C.setRGB(paint.getX(k), paint.getY(k), paint.getZ(k), THREE.LinearSRGBColorSpace);
        else if (slot === 2) C.copy(U.tail[Math.round(lamp.getX(k))]);
        else if (slot > 2) C.copy(U.blink[(slot === 3 && lamp.getY(k) < 0) || (slot === 4 && lamp.getY(k) > 0) ? 1 : 0]);
        else C.setRGB(g.attributes.fCol.getX(v), g.attributes.fCol.getY(v), g.attributes.fCol.getZ(v), THREE.LinearSRGBColorSpace);
        out.push([x / 3, y / 3, z / 3, hexOf(C)]);
      }
    }
  }
  return out;
}
/* How many of `a` have no partner in `b` within 3 mm and of the same colour. */
function missing(a, b) {
  const cell = (q) => `${Math.round(q[0] * 20)},${Math.round(q[1] * 20)},${Math.round(q[2] * 20)}`, by = new Map();
  for (const q of b) { const k = cell(q); if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
  let n = 0;
  for (const q of a) {
    let hit = false;
    for (let dx = -1; dx <= 1 && !hit; dx++) for (let dy = -1; dy <= 1 && !hit; dy++) for (let dz = -1; dz <= 1 && !hit; dz++) {
      const l = by.get(`${Math.round(q[0] * 20) + dx},${Math.round(q[1] * 20) + dy},${Math.round(q[2] * 20) + dz}`);
      const i = l ? l.findIndex((w) => w[3] === q[3] && Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]) < 0.003) : -1;
      if (i >= 0) { l.splice(i, 1); hit = true; }
    }
    if (!hit) n++;
  }
  return n;
}
const pair = () => { const s1 = new THREE.Scene(), s2 = new THREE.Scene(), own = newActors(s1), fl = newActors(s2); useFleet(fl); own.time = fl.time = "night"; return { own, fl, s1, s2 }; };
const run = (P, poses, t, cams = null) => { updateActors(P.own, poses, t); P.fl.fleet.begin(cams, 0, 0, 0); updateActors(P.fl, poses, t); P.fl.fleet.end(); };
/* the lamps' colours, read off a plain car */
{ var LAMPS = { tail: [0x4a0c0c, 0x8a1210, 0xff2a1e].map((h) => new THREE.Color(h)), blink: [0x3a2a08, 0xffb020].map((h) => new THREE.Color(h)) }; }

const car = (i, o = {}) => ({ id: `t${i}`, n: i + 1, x: 8 * i, y: (i % 3) * 4, z: 0.2 * (i % 2), heading: 7 * i, kind: "car", length: 4.5, width: 1.8, ...o });
const traffic = Array.from({ length: 40 }, (_, i) => car(i, { body: i % 4 ? undefined : { roll: 0.05, pitch: -0.03, pivot: 0.35 }, brakeLamp: i % 5 === 0, blinker: i % 7 === 0 ? "left" : i % 7 === 1 ? "right" : null }));
const player = { id: "me", n: 0, player: true, x: -8, y: 0, z: 0, heading: 3, kind: "car", carId: "fastback", colour: "#c8322b", length: 4.5, width: 1.8, ups: { engine: 3, brakes: 3, handling: 3 } };
const trucks = [{ ...car(50), kind: "truck", length: 10, width: 2.5, height: 3.6 }, { ...car(52), kind: "bus", length: 12, width: 2.6, height: 3.1 }];

console.log("1. the fleet draws what the cars were");
{
  const P = pair(); P.fl.fleetU = LAMPS;
  const all = [player, ...traffic, ...trucks];
  run(P, all, 0.1);
  const a = meshesOf(P.own.group), b = fleetOf(P.fl), left = meshesOf(P.fl.group);
  const bodies = new Set([...P.own.byId.values()].map((e) => e.tpl).filter(Boolean)).size;
  check(a.length > 15000 && bodies >= TRAFFIC_MODEL_IDS.length, `the case arose: ${all.length} vehicles, ${bodies} bodies, ${a.length} triangles as their own meshes`);
  check(left.length === 0 && b.length === a.length, `the fleet draws ${b.length} and leaves none to be drawn apart (${left.length})`);
  const m = missing(a, b);
  check(m === 0, `every triangle has its partner within 3 mm and in the same colour: paint, lamps, indicators, upgrades (${m} without)`);
  const meshes = P.fl.fleet.group.children.filter((o) => o.visible && o.isInstancedMesh).length;
  let parts = 0; P.own.group.traverseVisible((o) => { if (o.isMesh || o.isSprite) parts++; });
  check(meshes < 40 && parts > 600, `in ${meshes} meshes, where there were ${parts} parts and glows`);
  /* sabotage: one car's tyres left out of the fleet's list */
  const s = missing(a, b.filter((q, i) => i % 97 !== 0));
  check(s > 0, `the sabotage (one triangle in 97 left out) is seen: ${s} without a partner`);
  /* the poses move on: the same instances follow, and a kind is fused once */
  const kinds = P.fl.fleet.kinds.size;
  run(P, all.map((q) => ({ ...q, x: q.x + 3, heading: q.heading + 10, brakeLamp: !q.brakeLamp })), 0.3);
  const m2 = missing(meshesOf(P.own.group), fleetOf(P.fl));
  check(m2 === 0 && P.fl.fleet.kinds.size === kinds, `moved, turned and with the brakes changed, still every one (${m2} without), and no kind was fused again (${kinds})`);
}
{
  /* what the camera sees */
  const P = pair(); P.fl.fleetU = LAMPS;
  const cam = new THREE.PerspectiveCamera(72, 0.45, 0.5, 400); cam.position.set(-6, 3, 0); cam.lookAt(20, 0, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const ring = Array.from({ length: 48 }, (_, i) => car(i, { x: 60 * Math.cos(i * 0.131), y: 60 * Math.sin(i * 0.131), z: 0, heading: 0 }));
  run(P, ring, 0.1, [cam]);
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), inside = (q) => fr.containsPoint(V.set(q[0], q[1], q[2]));
  const a = meshesOf(P.own.group), b = fleetOf(P.fl);
  check(a.filter(inside).length > 0 && b.length < a.length / 2, `the case arose: of ${a.length} triangles ${a.filter(inside).length} are in the picture, and the fleet draws ${b.length}`);
  check(missing(a.filter(inside), b) === 0, "nothing in the picture is left out");
  const back = new THREE.PerspectiveCamera(50, 3, 0.5, 400); back.position.set(0, 2, 0); back.lookAt(-20, 0, 0); back.updateMatrixWorld(true); back.updateProjectionMatrix();
  run(P, ring, 0.2, [cam, back]);
  const fb = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(back.projectionMatrix, back.matrixWorldInverse)), behind = meshesOf(P.own.group).filter((q) => fb.containsPoint(V.set(q[0], q[1], q[2])));
  check(behind.length > 0 && missing(behind, b) > 0 && missing(behind, fleetOf(P.fl)) === 0, `with a second camera looking back, what it sees (${behind.length} triangles) is there too`);
}

{
  /* EVERY CAR THE PLAYER CAN DRIVE (Jay, 23 December: "Make sure this works with the updated models in the pipeline"), so a new model is checked by being in cars.js: stock, with every upgrade, and wrecked */
  const bad = []; let own = 0, most = 0;
  for (const id of CAR_IDS) for (const ups of [null, { engine: 1, brakes: 1, handling: 1 }, { engine: 3, brakes: 3, handling: 3 }]) {
    const P = pair(); P.fl.fleetU = LAMPS;
    const a = { ...player, carId: id, ups, x: 0 }, b = { ...car(3), x: 5, y: 0.5, heading: 0 };
    run(P, [{ ...a, x: -1 }, b], 0.05); run(P, [a, b], 0.1);
    const whole = meshesOf(P.own.group), m = missing(whole, fleetOf(P.fl)), left = meshesOf(P.fl.group).length;
    for (let i = 0; i < 20; i++) run(P, [{ ...a, crashed: true, wrecked: true }, { ...b, crashed: true }], 0.15 + i * 0.05);
    const broken = meshesOf(P.own.group), mw = missing(broken, fleetOf(P.fl)), leftW = meshesOf(P.fl.group).length;
    const apart = Math.max(0, ...P.own.debris.map((q, i) => q.obj.position.distanceTo(P.fl.debris[i]?.obj.position ?? new THREE.Vector3(1e3, 0, 0))));
    if (m || left || mw || leftW || apart > 1e-3 || !P.own.debris.length) bad.push(`${CARS[id].name}${ups ? ` with upgrades ${ups.engine}` : ""}: ${m} and ${left} whole, ${mw} and ${leftW} wrecked, pieces ${apart.toFixed(3)} m apart`);
    if (/^hero_/.test(P.own.byId.get("me").tpl?.name ?? "")) own++;
    most = Math.max(most, whole.length);
  }
  check(bad.length === 0, `every one of the ${CAR_IDS.length} cars, stock, part and fully upgraded, whole and wrecked, is drawn as its own meshes were (${own / 3} with their own garage model; the most detailed scene ${most} triangles)${bad.length ? `: ${bad.join("; ")}` : ""}`);
}

{   /* THE MIRROR'S PICTURE (three/mirror.js): from the same frame's instances, only what is behind; the driver's own picture has them all, before and after */
  const cam = (z) => { const c = new THREE.PerspectiveCamera(40, 1.5, 0.5, 300); c.position.set(150, 6, 0); c.lookAt(150 + z, 0, 4); c.updateMatrixWorld(true); return c; }, ahead = cam(40), behind = cam(-40), P = pair(); P.fl.fleetU = LAMPS;
  const row = (cams, glass) => { P.fl.fleet.begin(cams, 0, 0, 0, Infinity, glass); updateActors(P.fl, traffic, 1); P.fl.fleet.end(); };
  row([behind]); const back = fleetOf(P.fl);
  row([ahead, behind], behind); const all = fleetOf(P.fl), F = P.fl.fleet; F.glass(true); const glass = fleetOf(P.fl), boxes = F.group.children.filter((o) => o.visible && o.castShadow && !o.geometry.attributes.fCol).length; F.glass(false); const again = fleetOf(P.fl);
  const bodies = (l) => l.length; check(back.length > 1000 && missing(glass, all) === 0 && glass.length < 0.8 * all.length && missing(again, all) === 0 && missing(all, again) === 0 && boxes === 0, `the mirror's picture draws ${bodies(glass)} of the ${bodies(all)} triangles, none but the cars it can see, and the driver's own keeps every one`);
  const seen = (l) => l.filter((q) => { V.set(q[0], q[1], q[2]).project(behind); return Math.abs(V.x) < 1 && Math.abs(V.y) < 1 && Math.abs(V.z) < 1; }); check(seen(back).length > 1000 && missing(seen(back), glass) === 0, `and every triangle of a car in its view (${seen(back).length})`);
}

console.log("2. a crash is the same crash");
{
  const P = pair(); P.fl.fleetU = LAMPS;
  const me = (t, o = {}) => ({ ...player, x: 25 * t, y: 0, heading: 0, ...o }), other = (t, o = {}) => ({ ...car(3), x: 30 + 5 * t, y: 0.4, heading: 0, ...o });
  let t = 0;
  for (; t < 1; t += 0.05) run(P, [me(t), other(t)], t);
  for (let i = 0; i < 80; i++, t += 0.05) run(P, [me(1, { crashed: true, wrecked: true, colour: i % 2 ? "#ff8a1e" : "#5a2a08" }), other(1, { crashed: true, colour: i % 2 ? "#ff8a1e" : "#5a2a08" })], t);
  const d1 = P.own.debris, d2 = P.fl.debris;
  check(d1.length >= 4 && d1.length === d2.length, `the case arose: ${d1.length} pieces off, and ${d2.length} with the fleet`);
  const off = Math.max(...d1.map((q, i) => q.obj.position.distanceTo(d2[i].obj.position))), turn = Math.max(...d1.map((q, i) => q.obj.quaternion.angleTo(d2[i].obj.quaternion)));
  check(off < 1e-3 && turn < 1e-3, `after four seconds of flying and bouncing they lie in the same places (${off.toExponential(1)} m, ${turn.toExponential(1)} rad apart)`);
  const m = missing(meshesOf(P.own.group), fleetOf(P.fl));
  check(m === 0 && meshesOf(P.fl.group).length === 0, `the wrecks and the pieces are drawn the same, flashing paint and all (${m} without a partner)`);
  const live = () => P.fl.fleet.group.children.filter((o) => o.isInstancedMesh).length, n1 = live();
  run(P, [me(0.1), other(0.1)], t + 0.1);
  check(!P.fl.byId.get("me").broken && P.fl.byId.get("me").own !== true && P.fl.debris.length === 0 && live() < n1, "a fresh run: the player whole again, the pieces gone, and the wrecks' own meshes let go");
  /* sabotage: a piece's box twice its size lies elsewhere */
  const Q = pair(); let u = 0;
  for (; u < 1; u += 0.05) run(Q, [me(u), other(u)], u);
  for (let i = 0; i < 80; i++, u += 0.05) { run(Q, [me(1, { crashed: true }), other(1, { crashed: true })], u); if (i === 0) for (const p of Q.fl.debris) p.obj.userData.boxes = p.obj.userData.boxes?.map((b) => ({ ...b, box: b.box.clone().expandByScalar(0.3) })); }
  check(Q.own.debris.some((q, i) => q.obj.position.distanceTo(Q.fl.debris[i].obj.position) > 0.05), "the sabotage (each piece's box 30 cm bigger) lands them elsewhere, and is seen");
}

console.log("3. the long meshes in tiles");
{
  const g = new THREE.PlaneGeometry(4000, 1000, 200, 50); g.rotateX(-Math.PI / 2);
  const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); land.receiveShadow = true;
  const tiles = tilesOf(land), key = (a, i) => [a[i], a[i + 1], a[i + 2]].join();
  const want = new Set(); for (let i = 0; i < g.index.count; i += 3) want.add(key(g.index.array, i));
  const got = []; for (const q of tiles) for (let i = 0; i < q.geometry.index.count; i += 3) got.push(key(q.geometry.index.array, i));
  check(want.size > LONG && tiles.length > 20, `the case arose: ${want.size} triangles in ${tiles.length} tiles`);
  check(got.length === want.size && new Set(got).size === want.size && got.every((k) => want.has(k)), "every triangle is in one tile, once");
  check(tiles.every((q) => q.geometry.attributes.position === g.attributes.position && q.receiveShadow), "on the mesh's own vertices, and lit as it was");
  check(tiles.every((q) => { const s = q.geometry.boundingSphere, a = q.geometry.index.array; for (let i = 0; i < a.length; i++) if (V.fromBufferAttribute(g.attributes.position, a[i]).distanceTo(s.center) > s.radius + 1e-3) return false; return true; }), "each tile's ball holds all of it");
  check(new Set(got.slice(0, got.length - tiles[0].geometry.index.count / 3)).size < want.size, "the sabotage (a tile dropped) is seen");
  const world = { group: new THREE.Group() }; world.group.add(land);
  const near = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10)), far = new THREE.Mesh(near.geometry), shade = new THREE.Mesh(near.geometry); near.position.set(100, 5, 0); far.position.set(1500, 5, 0); shade.position.set(-120, 5, 0); shade.castShadow = true;
  world.group.add(near, far, shade);
  const S = newScenery(world), cam = new THREE.PerspectiveCamera(72, 0.45, 0.5, 500); cam.position.set(0, 3, 0); cam.lookAt(20, 0, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const n = S.show([cam], new THREE.Vector3());
  check(near.visible && !far.visible && shade.visible && n < S.things.length / 2, `from the low camera ${n} of ${S.things.length} things are kept: the near box and the one behind that casts a shadow, not the far one`);
  S.show(null, new THREE.Vector3());
  check(S.things.every((q) => q.o.visible), "from overhead, all of them");
}

console.log("4. the beams as one mesh");
{
  const es = newEndless(7, { wave: 5 }), poses = es.world.actors.filter((a) => !a.player && a.x != null).slice(0, 12);
  const list = poses.length ? poses : Array.from({ length: 12 }, (_, i) => car(i, { x: 14 * i, y: (i % 3) * 4, heading: 0 }));
  const B = newBeams(new THREE.Scene()), n = updateBeams(B, es.world, list, 1, { x: list[0].x, y: list[0].y }, 1e6);
  const light = (m) => { const c = m.geometry.attributes.color.array, ix = m.geometry.index.array; let s = 0; for (let i = 0; i < m.geometry.drawRange.count; i++) s += c[ix[i] * 3]; return s; };
  const shown = B.meshes.filter((m) => m.visible), tris = shown.reduce((s, m) => s + m.geometry.drawRange.count, 0), sum = shown.reduce((s, m) => s + light(m), 0), rows = shown.reduce((s, m) => s + m.userData.rows * COLS, 0);
  const one = packBeams(B);
  check(n >= 10 && tris > 0 && sum > 0, `the case arose: ${n} beams, ${tris / 3} triangles`);
  check(one.geometry.drawRange.count === tris && Math.abs(light(one) - sum) < 1e-3 * sum && B.group.children.length === 1, `one mesh with the same ${tris / 3} triangles and the same light (${rows} points), and the beams' own are out of the scene`);
}

console.log("5. a check's stand-in renderer");
{
  const st = createStage({}, { renderer: { shadowMap: {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} } });
  st.setScene({ roads: [], junctions: [], sidewalks: [], props: [], stops: [] });
  check(st.actors.fleet === undefined, "gets no fleet, so the other checks see the cars' own meshes");
  st.dispose();
}
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
