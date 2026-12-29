/* =====================================================================
   BANKED CURVES (src/game/bank.js, src/game/three/bankworld.js; Jay, 28 December 2026: "Build banked curves"). Expectations are restated here, not read from the modules' constants. Every negative assertion has its case-arose line.

     1. HOW MUCH: the highway designers' figures at the radii this road has, eased on over the length they use and mostly before the bend; straights and ramps' joins level; the classic lap and the rounds have none.
     2. THE WORLD LIES ON IT: the land is no nearer the top of the road than it was, the paint is still over the pavement, and all of it really moved.
     3. WHAT STANDS ON THE ROAD IS ON IT: a car, a wreck and the other carriageway's cars lean as the road does, the right way, and their wheels are on it.
     4. THE CAMERA leans the same way, by half; the dashcam wholly; the mirror with it; and in the two small-picture looks the horizon goes with the picture.
     5. A BIT MORE GRIP: the road carries part of a bend, the same for every car, never pushes, never turns a slow car down the slope, and is nothing on a straight; without it the sim is what it was, bit for bit.
     6. NOBODY SEEMS TO COME ACROSS in the 16-bit look (Jay, 27 December): a car on a banked bend is drawn turned as it would be on a level one.
   Usage: node tools/verify-bank.mjs [sections, e.g. 1 5]
   ===================================================================== */
import * as THREE from "three";
import { layoutOf, sideSigns, sectionsLoop, sectionOfRoad, junctions, uOf, LAP, lapAt, CLASSIC } from "../src/game/sections.js";
import { isSide, roadLooks } from "../src/game/sideroads.js";
import { bankOf, tiltFor } from "../src/game/bank.js";
import { endlessMap, newEndless, withLowCam, enTick } from "../src/game/endless.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { graphOf, junctionsOf } from "../src/sim/graph.js";
import { driverPose } from "../src/sim/drive.js";
import { stepPlayerOn } from "../src/sim/player.js";
import { CARS, inputsOf } from "../src/game/cars.js";
import { createStage, CAM_LEAN } from "../src/game/three/stage.js";
import { buildWorld } from "../src/game/three/world.js";
import { newFarLand } from "../src/game/three/farland.js";
import { bankWorld } from "../src/game/three/bankworld.js";
import { newLowCamera, applyLowView } from "../src/game/three/view.js";
import { aimMirror } from "../src/game/three/mirror.js";
import { mirrorView } from "../src/game/mirror.js";
import { leanOf } from "../src/game/nightraster/post.js";
import { newPlaceLife } from "../src/game/three/placelife.js";
import { readFileSync } from "node:fs";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).map(Number).filter(Boolean), on = (n) => !want.length || want.includes(n);
const pc = (x) => `${(x * 100).toFixed(1)}%`, deg = (h) => (h * 180) / Math.PI, off = (p, o) => ({ x: p.x - Math.sin(p.h) * o, y: p.y + Math.cos(p.h) * o });
const layOf = (s) => layoutOf(s, { sides: true }), SEEDS = [6, 7, 22, 33, 134];
const MID = 7900, IN = 7000, OUT = 8885;   // m round the lap: the middle of the first bend, where it begins and ends [restated: sections.js STRAIGHT and BEND_R]

if (on(1)) {
  console.log("1. HOW MUCH");
  for (const [r, e] of [[600, 0.0745], [750, 0.067], [1000, 0.057], [2000, 0.036]]) check(Math.abs(tiltFor(1 / r) - e) < 1e-9 && tiltFor(-1 / r) === -tiltFor(1 / r), `a ${r} m bend is given ${pc(e)}, the same either way round`);
  check(tiltFor(0) === 0 && tiltFor(1 / 200) === 0.08 && tiltFor(1 / 20000) < 0.005, "a straight none, the tightest 8% and no more, and a bend nobody would see next to none");
  let steep = 0, rate = 0, before = 1, join = 0, n = 0;
  for (const s of SEEDS) {
    const lay = layOf(s), B = bankOf(lay);
    for (let u = 0; u < LAP; u += 5) { steep = Math.max(steep, Math.abs(B.at(u))); rate = Math.max(rate, Math.abs(B.at(u + 5) - B.at(u)) / 5); }
    before = Math.min(before, B.at(IN) / B.at(MID));
    for (const j of junctions(lay)) for (let d = -40; d <= 40; d += 10) { const p = lapAt(j.u + d, lay); n++; for (const o of [0, 12, 24]) { const q = off(p, o); join = Math.max(join, Math.abs(B.lift(q.x, q.y))); } }
    check(Math.abs(B.at(MID) - 0.0745) < 0.002 && B.lift(...Object.values(off(lapAt(MID, lay), 15))) < -1 && B.lift(...Object.values(off(lapAt(MID, lay), -15))) > 1, `seed ${s}: the first bend, to the right, is down on its right by ${pc(B.at(MID))}`);
    check(Math.abs(B.at(IN - 400)) < 1e-6 && Math.abs(B.at(OUT + 400)) < 1e-6 || lay.winds.length > 0, `seed ${s}: level 400 m either side of it`);
  }
  check(steep <= 0.08 + 1e-9 && steep > 0.07, `the steepest anywhere is ${pc(steep)}`);
  check(rate * 5 < 0.006 && rate * 5 > 0.001, `it comes on by ${(rate * 500).toFixed(2)}% in 5 m at the most, so over 80 m and more`);
  check(before > 0.5 && before < 0.85, `by where the bend begins ${Math.round(before * 100)}% of it is there already`);
  check(n > 100 && join < 0.02, `where a ramp or a side road joins (${n} places) the road is within ${(join * 100).toFixed(1)} cm of level across`);
  check(bankOf(CLASSIC) === null && bankOf(null) === null && bankOf(undefined) === null, "the classic lap and the rounds have no bank at all");
}

/* every triangle under a spot, by a grid: the highest there */
function topOf(meshes) {
  const C = 10, map = new Map(), T = [];
  for (const o of meshes) { const p = o.geometry.attributes.position.array, ix = o.geometry.index?.array, m = o.matrixWorld.elements, n = ix ? ix.length : p.length / 3;
    for (let i = 0; i < n; i += 3) { const v = [0, 1, 2].map((k) => (ix ? ix[i + k] : i + k) * 3).map((a) => [p[a] + m[12], p[a + 2] + m[14], p[a + 1] + m[13]]), id = T.push(v) - 1, xs = v.map((q) => q[0]), ys = v.map((q) => q[1]);
      for (let a = Math.floor(Math.min(...xs) / C); a <= Math.max(...xs) / C; a++) for (let b = Math.floor(Math.min(...ys) / C); b <= Math.max(...ys) / C; b++) { const k = a * 100003 + b; let l = map.get(k); if (!l) map.set(k, l = []); l.push(id); } } }
  return (x, y) => { let best = -Infinity; for (const id of map.get(Math.floor(x / C) * 100003 + Math.floor(y / C)) ?? []) { const [a, b, c] = T[id], d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue; const p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, r = 1 - p - q; if (p > -1e-6 && q > -1e-6 && r > -1e-6) best = Math.max(best, p * a[2] + q * b[2] + r * c[2]); } return best; };
}
const sceneOf = (s) => { const lay = layOf(s), ld = loadMap(endlessMap(0.12, { sections: true, lay })); return { lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: junctionsOf(graphOf(ld)), sidewalks: [], stops: [], props: [], sideSigns: sideSigns(lay), roadLooks: roadLooks(lay) }; };

if (on(2)) {
  console.log("2. THE WORLD LIES ON IT");
  for (const s of [7, 22]) {
    const sc = sceneOf(s), W = buildWorld(sc), scene = new THREE.Scene(); scene.add(W.group); const F = newFarLand(scene, W), all = []; W.group.updateMatrixWorld(true); W.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) all.push(o); });
    const by = (...k) => all.filter((o) => k.includes(o.userData.kind)), spots = [];
    for (const r of sc.loaded.roads) for (let i = 1; i + 1 < r.pts.length; i++) for (const f of [-0.98, -0.5, 0, 0.5, 0.98]) { const e = f < 0 ? r.left[i] : r.right[i], q = r.pts[i]; spots.push([q.x + (e.x - q.x) * Math.abs(f), q.y + (e.y - q.y) * Math.abs(f)]); }
    const read = () => { const road = topOf(by("road", "junction")), land = topOf(by("ground")); return { road: spots.map(([x, y]) => road(x, y)), land: spots.map(([x, y]) => land(x, y)), paint: paint(road) }; };
    const paint = (road) => { const out = []; for (const o of by("paint-white", "paint-yellow")) { const p = o.geometry.attributes.position.array, ix = o.geometry.index.array; for (let i = 0; i < ix.length; i += 9) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const a = ix[i + k] * 3; x += p[a] / 3; z += p[a + 1] / 3; y += p[a + 2] / 3; } if (Math.abs(bank.lift(x, y)) > 0.005) out.push(z - road(x, y)); } } return out; };
    const bank = bankOf(sc.lay), pools = () => { let n = 0, sunk = 0, high = 0; for (const l of W.places.lamps) if (l.px && Math.abs(bank.at(l.u)) > 0.05) { n++; const o = W.places.site.unroll(l.px.x, l.px.y).off; for (let d = -l.r; d <= l.r; d += 3) { const q = off(lapAt(l.u + d, sc.lay), o), g = l.pz + l.gx * (q.x - l.px.x) + l.gy * (q.y - l.px.y) - W.places.site.roadBy(q.x, q.y); sunk = Math.max(sunk, -g); high = Math.max(high, g); } } return { n, sunk, high }; }, pooled = pools(), treesWere = F.all.map((t) => t.z), was = read(), t0 = performance.now(); bankWorld(W, F, bank); const ms = performance.now() - t0, is = read();
    let moved = 0, wrong = 0, over = 0, worst = -Infinity, hid = 0, seen = 0;
    spots.forEach(([x, y], i) => { if (!isFinite(is.road[i])) return; const d = is.road[i] - was.road[i], l = bank.lift(x, y); if (Math.abs(l) > 0.5) moved++; wrong = Math.max(wrong, Math.abs(d - l)); worst = Math.max(worst, is.land[i] - is.road[i]); if (is.land[i] > is.road[i] - 0.1 && was.land[i] <= was.road[i] - 0.1) over++; });
    const under = (l) => l.filter((g) => g < 0.002 && g > -0.1).length; seen = was.paint.length; hid = under(is.paint) - under(was.paint);
    check(moved > 500 && wrong < 0.03, `seed ${s}: the pavement stands where the bank puts it, to ${(wrong * 1000).toFixed(0)} mm, ${moved} of ${spots.length} places more than half a metre from level (raised in ${ms.toFixed(0)} ms)`);
    check(over === 0, `seed ${s}: the land comes no nearer: at its highest it is ${(-worst).toFixed(2)} m under the road`);
    check(seen > 2000 && hid <= 0, `seed ${s}: no paint has gone under the pavement (${seen} bits of it, ${under(was.paint)} under before and ${under(is.paint)} now)`);
    check(F.all.filter((t, i) => Math.abs(t.z - treesWere[i] - bank.lift(t.x, t.y)) > 1e-6).length === 0 && F.all.some((t, i) => Math.abs(t.z - treesWere[i]) > 0.5), `seed ${s}: every tree is raised with the land under it, once`);
    { const now = pools(); check(now.n > 20 && now.sunk < pooled.sunk + 0.02 && now.high < pooled.high + 0.3, `seed ${s}: the pools of light of ${now.n} lamps on the bends lie on the road as they did: ${(now.sunk * 100).toFixed(0)} cm under it at the most, where a hill curves, and ${(pooled.sunk * 100).toFixed(0)} before`); }
    check(W.groundAt(...Object.values(off(lapAt(MID, sc.lay), 15))) < W.groundAt(...Object.values(off(lapAt(MID, sc.lay), -5))) - 1, `seed ${s}: and whatever asks how high the ground is there is told so`);
  }
}

const standIn = () => ({ shadowMap: {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} });
if (on(3) || on(4)) {
  const sc = sceneOf(7), st = createStage({}, { renderer: standIn() }); st.setScene(sc); st.setTime("night");
  const bank = bankOf(sc.lay), meshes = []; st.world.group.updateMatrixWorld(true); st.world.group.traverse((o) => { if (o.isMesh && ["road", "junction"].includes(o.userData.kind)) meshes.push(o); }); const road = topOf(meshes);
  const P = lapAt(MID, sc.lay), z0 = (o) => { const q = off(P, o); return road(q.x, q.y) - bank.lift(q.x, q.y); };
  const car = (id, o, h, more = {}) => { const q = off(P, o); return { id, kind: "car", x: q.x, y: q.y, z: z0(o), heading: deg(h), length: 4.5, width: 1.85, v: 30, ...more }; };
  const actors = [car("me", 9, P.h, { player: true }), car("side", 16, P.h + 0.3), car("wreck", 5, P.h + 2.1, { wrecked: true })], me = actors[0];
  const frame = (low) => st.frame({ size: { w: 390, h: 844 }, k: 10, cam: { x: me.x, y: me.y, z: me.z }, rot: 0, offset: null, actors, t: 1, lights: [], low: { heading: deg(P.h), fogNear: 100, fogFar: 300, ...low } });
  frame({});
  if (on(3)) {
    console.log("3. WHAT STANDS ON THE ROAD IS ON IT");
    for (const a of actors) {
      const r = st.actors.byId.get(a.id).root; r.updateMatrixWorld(true); let worst = 0; const v = new THREE.Vector3();
      for (const [x, z] of [[1.4, 0.8], [1.4, -0.8], [-1.4, 0.8], [-1.4, -0.8]]) { v.set(x, 0, z).applyMatrix4(r.matrixWorld); worst = Math.max(worst, Math.abs(v.y - road(v.x, v.z))); }
      check(worst < 0.03, `${a.id}: its four wheels are on the pavement, to ${(worst * 1000).toFixed(0)} mm`);
    }
    const roll = st.actors.byId.get("me").root.rotation.x; check(Math.abs(Math.tan(roll) - 0.0745) < 0.002, `yours leans right side down by ${pc(Math.tan(roll))}, into the bend`);
    st.frame({ size: { w: 390, h: 844 }, k: 10, cam: { ...lapAt(3000, sc.lay), z: 0 }, rot: 0, offset: null, actors: [{ ...me, ...lapAt(3000, sc.lay), z: 0 }], t: 2, lights: [], low: { heading: deg(lapAt(3000, sc.lay).h), fogNear: 100, fogFar: 300 } });
    if (!sc.lay.winds.some((w) => w.at < 3200 && w.at + w.length > 2800)) check(st.actors.byId.get("me").root.rotation.x === 0, "and on a straight it is as level as it ever was");
    /* the other carriageway */
    const cam = applyLowView(newLowCamera(), { car: { x: P.x, y: P.y, z: z0(0) }, heading: deg(P.h), size: { w: 390, h: 844 } }), life = newPlaceLife(new THREE.Scene(), st.world.places), M = new THREE.Matrix4(), v = new THREE.Vector3(); let n = 0, most = 0, tilted = 0;
    life.setLook({ time: "day", season: "summer", windows: 0, key: "day", horizon: null }); for (let t = 0; t < 40; t += 4) { life.update([cam], 300, t, new THREE.Color(1, 1, 1), 0, false);
      for (const o of life.group.children.filter((q) => q.userData.kind === "oncoming")) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const at = v.setFromMatrixPosition(M).clone(), side = (z) => { v.set(0, 0, z).applyMatrix4(M); return v.y - bank.lift(v.x, v.z); }, d = Math.abs(side(0.9) - side(-0.9)); n++; most = Math.max(most, d); if (Math.abs(bank.lift(at.x, at.z)) > 0.3) tilted++; } }
    check(n > 20 && tilted > 20 && most < 0.02, `the ${n} cars met on the other carriageway lean with theirs, to ${(most * 1000).toFixed(0)} mm from one side to the other`);
  }
  if (on(4)) {
    console.log("4. THE CAMERA");
    const camOf = () => { const eye = []; const f = st.renderer.render; st.renderer.render = (s, c) => eye.push(c); return { eye, done: () => { st.renderer.render = f; } }; };
    const leans = (low) => { const g = camOf(); frame(low); g.done(); const c = g.eye[g.eye.length - 1]; return leanOf(c); };
    const chase = leans({}); check(CAM_LEAN === 0.5 && Math.abs(chase - 0.0745 / 2) < 0.002, `behind the car the picture's level things rise to the right by ${pc(chase)}: half the road's own lean, the car's lean seen against it`);
    const e = 0.0745, d = applyLowView(newLowCamera(), { car: { x: 0, y: 0, z: 0 }, heading: 70, size: { w: 800, h: 400 }, lean: e }), l = applyLowView(newLowCamera(), { car: { x: 0, y: 0, z: 0 }, heading: 70, size: { w: 800, h: 400 } });
    check(Math.abs(leanOf(d) - e) < 0.002 && Math.abs(leanOf(l)) < 1e-12, "the dashcam's lean is the road's whole, and with no bank the camera is level");
    check(/low\.dash \? 1 : CAM_LEAN/.test(readFileSync("src/game/three/stage.js", "utf8")), "(as the stage asks for)");
    /* a level line far off, through each camera: does it run where the pass thinks */
    const a = new THREE.Vector3(), h = (70 * Math.PI) / 180, at = (s) => { a.set(d.position.x + Math.cos(h + s) * 1e6, d.position.y, d.position.z + Math.sin(h + s) * 1e6).project(d); return [a.x * 400, a.y * 200]; }, [p, q] = [at(-0.2), at(0.2)]; d.far = 1e7;
    check(Math.abs((q[1] - p[1]) / (q[0] - p[0]) - leanOf(d)) < 1e-4, `the horizon's own line across the picture climbs by ${((q[1] - p[1]) / (q[0] - p[0])).toFixed(4)}, as the passes lay the sky`);
    const m = mirrorView({ x: 0, y: 0, z: 0, heading: 70 }), g = aimMirror(new THREE.PerspectiveCamera(16, 4, 0.5, 300), { ...m, lean: e / 2 }, { w: 200, h: 44 }); check(Math.abs(leanOf(g) + e / 2) < 0.002, "the mirror looks the other way, so its picture leans the other way, and is flipped back on the glass");
    for (const f of ["nightraster/post.js", "sixteen/pass.js"]) check(/floor\(lean \* \(/.test(readFileSync(`src/game/${f}`, "utf8")), `${f}: the sky is laid on that line, in whole pixels`);
  }
  st.dispose();
}

if (on(5)) {
  console.log("5. A BIT MORE GRIP");
  const DT = 1 / 60, k = 1 / 600, G = { edges: { left: -20, right: 20 }, length: 1e6, headingAt: (s) => deg(s * k) };
  {
    const one = (v, input, g = G) => stepPlayerOn({ s: 100, off: 0, psi: 0, v, steer: 0 }, { steer: 0, slider: 0.5, ...input }, g, DT), pull = 9.81 * 0.0745;
    check(Math.abs(-one(40, {}).psiDot / one(40, {}).v - k) < 1e-6, "the case arose: a 600 m bend");
    const plain = one(40, {}), banked = one(40, { bank: pull });
    check(Math.abs(banked.psiDot - plain.psiDot - pull / banked.v) < 1e-9, `at 144 km/h, hands off, the road carries ${Math.round((100 * (banked.psiDot - plain.psiDot)) / -plain.psiDot)}% of the bend`);
    check(Math.abs(one(15, { bank: pull }).psiDot) < 1e-9 && one(15, {}).psiDot < -0.02, "at 54 km/h it would carry more than all of it, and carries it all and no more: no car is pulled down the slope");
    check(one(40, { bank: -pull }).psiDot === plain.psiDot, "a tilt the wrong way for the bend does nothing");
    const flat = { ...G, headingAt: () => 0 }; check(JSON.stringify(one(40, { bank: pull }, flat)) === JSON.stringify(one(40, {}, flat)), "nor does any on a straight");
    check(JSON.stringify(one(40, { bank: 0 })) === JSON.stringify(plain), "with none, the step is the old one bit for bit");
    /* how fast the bend can be held at full lock */
    const fastest = (grip, bank) => { let lo = 20, hi = 120; for (let i = 0; i < 40; i++) { const v = (lo + hi) / 2; if (one(v, { steer: 1, grip, vmax: 200, ...(bank ? { bank } : {}) }).psiDot > 0) lo = v; else hi = v; } return lo * 3.6; };
    for (const id of ["hatch", "hellcat"].filter((c) => CARS[c])) { const grip = inputsOf(CARS[id], 60).grip, a = fastest(grip, 0), b = fastest(grip, pull); check(b > a * 1.02 && b < a * 1.12, `${id}: the bend holds at ${Math.round(b)} km/h where it held at ${Math.round(a)}`); }
  }
  /* the run itself: the tilt reaches the car, the same whatever drives its wheels, in the low camera's run alone */
  const drive = (car, low) => { let es = newEndless(7, { sections: true, vary: true, sides: true, car }); if (low) es = withLowCam(es); es = { ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => a.player) }, potholes: null }; let sum = 0, n = 0, wide = 0, end = null;
    for (let i = 0; i < 60 * 150 && !end; i++) { const me = es.me, p = driverPose(me, es.world.course), u = uOf(p.x, p.y, es.lay), v = me.v ?? 0, steer = Math.max(-1, Math.min(1, -0.5 * (me.off ?? 0) - 40 * (me.psi ?? 0)));
      es = enTick({ ...es, world: { ...es.world, actors: es.world.actors.filter((a) => a.player) } }, { steer, slider: v < 38 ? 1 : 0.5 }); end = es.end; if (u > 7300 && u < 8500 && sectionOfRoad(p.road ?? "") !== -1) { sum += steer; n++; wide = Math.max(wide, Math.abs(es.me.off)); } if (u > 8500 && u < 9000) break; }
    return { steer: sum / n, n, wide, end }; };
  const A = drive("hatch", true), B = drive("hatch", false); check(A.n > 300 && B.n > 300 && !A.end && !B.end, `the case arose: the same car driven round the first bend with the tilt and without (${A.n} and ${B.n} ticks, ${JSON.stringify([A.end, B.end])})`);
  check(A.steer > 0 && A.steer < B.steer * 0.9, `with it the wheel is held ${A.steer.toFixed(3)} over, without it ${B.steer.toFixed(3)}`);
}

if (on(6)) {
  console.log("6. NOBODY SEEMS TO COME ACROSS");
  const src = readFileSync("src/game/sixteen/sprites.js", "utf8"); check(/const roll = Math\.atan2\(-e\[9\], e\[5\]\);/.test(src), "the sprites take the lean off before they ask which way a vehicle faces");
  const face = (roll, on) => { const r = new THREE.Object3D(); r.rotation.order = "YZX"; r.rotation.set(Math.atan(roll), -0.4, 0.02); r.position.set(50, 0, 20); r.updateMatrixWorld(true); const e = r.matrixWorld.elements, C = new THREE.Vector3(38, 4, 14).applyMatrix4(r.matrixWorld.clone().invert()), k = on ? Math.atan2(-e[9], e[5]) : 0, y = C.y, c = Math.cos(k), s = Math.sin(k); C.y = y * c - C.z * s; C.z = y * s + C.z * c; return deg(Math.atan2(C.z, C.x)); };
  check(Math.abs(face(0.0745, true) - face(0, true)) < 1e-6, "so on a banked bend it is drawn turned exactly as on a level one");
  check(Math.abs(face(0.0745, false) - face(0, true)) > 1, `(without that it would be drawn ${Math.abs(face(0.0745, false) - face(0, true)).toFixed(1)} degrees round: the case arose)`);
}
void isSide; void sectionsLoop;
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
