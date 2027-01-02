/* =====================================================================
   WHAT MOVES AT THE TRAVEL CENTER (game/lot.js says who, where and when; three/gas.js draws the place): the people, the light under the show cars, the smoke off the donuts, the searchlights on the roof and the dancers at the way in. The cars
   are not here: they are drawn as every other car is (three/actors.js). Drawing only: a few calls for all of it, and none while no lot is near.
   Every number [invented, for the look].
   ===================================================================== */
import * as THREE from "three";
import { YARD } from "../yard.js";
import { CROWD, personAt, lotCars, revAt, donutsOf, STORE } from "../lot.js";
import { ADD_LIGHT } from "./kit.js";
import { hazed, AFTER } from "./farland.js";
import { MATTE } from "./bloom.js";
import { RICH } from "./rich.js";
import { PAPER } from "../paper/switch.js";
import { person } from "./folk.js";
import * as TX from "./textures.js";

const CLOTHES = [0xb23a34, 0x2f5f9e, 0xe8e4d8, 0x2b2e34, 0x4b7a4a, 0xd9a02e, 0x7c4a9c, 0x5b636b], SKIN = [0xf0c8a0, 0xd9a176, 0xa8703f, 0x6d4526, 0x8a5a34];
/* A person's parts as boxes in one geometry: [x (forward), y (up), z (right), sx, sy, sz, lean about z, colour or null for the instance's own] */
function shape(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color(), M = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), E = new THREE.Euler();
  for (const [x, y, z, sx, sy, sz, lean = 0, hex = 0xffffff, side = 0] of parts) {
    const b = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed(); M.makeRotationFromEuler(E.set(side, 0, lean)).setPosition(x, y, z); c.set(hex);
    for (let i = 0; i < b.attributes.position.count; i++) { v.fromBufferAttribute(b.attributes.position, i).applyMatrix4(M); n.fromBufferAttribute(b.attributes.normal, i).transformDirection(M); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
    b.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
}
const JEANS = 0x2a3346, SHOE = 0x17181b, legs = (d = 0) => [[d, 0.43, -0.11, 0.17, 0.8, 0.16, d * 1.2, JEANS], [-d, 0.43, 0.11, 0.17, 0.8, 0.16, -d * 1.2, JEANS], [0.04 + d * 1.4, 0.05, -0.11, 0.28, 0.1, 0.16, 0, SHOE], [0.04 - d * 1.4, 0.05, 0.11, 0.28, 0.1, 0.16, 0, SHOE]];
const top = [[0, 1.12, 0, 0.27, 0.62, 0.46, 0]], arm = { down: (s) => [-0.01, 1.1, s * 0.29, 0.13, 0.6, 0.12, 0.05, undefined, s * 0.1], up: (s) => [0.03, 1.68, s * 0.3, 0.13, 0.62, 0.12, -0.1, undefined, s * 0.22], film: (s) => [0.24, 1.42, s * 0.2, 0.52, 0.12, 0.12, 0.3] };
const head = [[0.01, 1.62, 0, 0.21, 0.26, 0.19], [0, 1.47, 0, 0.12, 0.1, 0.12]], hair = [[-0.03, 1.74, 0, 0.24, 0.09, 0.22, 0, 0x2a1d14], [-0.1, 1.64, 0, 0.08, 0.22, 0.22, 0, 0x2a1d14]];
const POSES = { stand: [[...top, arm.down(-1), arm.down(1)], head], film: [[...top, arm.down(-1), arm.film(1)], [...head, [0.52, 1.52, 0.2, 0.09, 0.1, 0.1]]], cheer: [[...top, arm.up(-1), arm.up(1)], [...head, [0.03, 2.03, -0.37, 0.1, 0.12, 0.1], [0.03, 2.03, 0.37, 0.1, 0.12, 0.1]]] };

export function newLotLife(scene, lots, lift = null) {
  const group = new THREE.Group(); group.userData.kind = "lot-life"; scene.add(group);
  const inst = (geo, m, n, tint = true) => { const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; o.castShadow = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); group.add(o); return o; };
  const solid = hazed(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 }), "lot-people", MATTE.toFixed(5));
  const glow = TX.glow?.() ?? null, light = (o) => new THREE.MeshBasicMaterial({ transparent: true, ...ADD_LIGHT, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...o });
  const by = Object.fromEntries(Object.keys(POSES).map((k) => [k, CROWD.filter((p) => p.pose === k)])), people = Object.entries(POSES).map(([k, [cloth, skin]]) => ({ who: by[k], a: inst(shape(cloth), solid, by[k].length), b: inst(shape(skin), solid, by[k].length), c: inst(shape([...legs(), ...hair]), solid, by[k].length, false) }));
  for (const p of people) for (const o of [p.a, p.b, p.c]) { o.renderOrder = AFTER; o.userData.kind = "lot-people"; }
  /* THE DEEP LOOK's people (folk.js): those within NEAR m of the eye, at most ROUND of each pose, in the round */
  const NEAR = 70, ROUND = 22, smooth = hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), "lot-folk", MATTE.toFixed(5)); let folk = null;
  const newFolk = () => Object.keys(POSES).map((k) => { const g = person(k), r = { a: inst(g.cloth, smooth, ROUND), b: inst(g.skin, smooth, ROUND), c: inst(g.rest, smooth, ROUND, false) }; for (const o of [r.a, r.b, r.c]) { o.renderOrder = AFTER; o.userData.kind = "lot-people"; all.push(o); } return r; });
  const col = new THREE.Color();
  for (const p of people) p.who.forEach((q, i) => { p.a.setColorAt(i, col.set(CLOTHES[Math.floor(q.c * 797) % CLOTHES.length])); p.b.setColorAt(i, col.set(SKIN[Math.floor(q.c * 379) % SKIN.length])); });
  const phones = inst(new THREE.PlaneGeometry(0.1, 0.17), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, side: THREE.DoubleSide, toneMapped: false }), by.film.length, false);
  /* the light under a car: a soft square on the ground */
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  const shows = lotCars.filter((c) => c.glow), under = inst(flat, light({ map: glow, opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), shows.length); shows.forEach((c, i) => under.setColorAt(i, col.set(c.glow)));
  /* the smoke, and a flame at a show car's tail as its revs drop */
  const PUFFS = 84, smoke = inst(new THREE.PlaneGeometry(1, 1), light({ map: glow, opacity: 0.5 }), PUFFS), revs = lotCars.filter((c) => c.kind === "show"), flames = inst(new THREE.PlaneGeometry(1, 1), light({ map: glow, color: 0xffb060, opacity: 1 }), revs.length, false);
  /* two searchlights on the store's roof: a long thin cone, its light gone at its end */
  const beamG = new THREE.CylinderGeometry(9, 0.7, 190, 14, 1, true); beamG.translate(0, 95, 0); { const p = beamG.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = p.getY(i) < 1 ? 0.5 : 0; c.push(k, k * 0.97, k * 0.86); } beamG.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); }
  const beams = inst(beamG, light({ vertexColors: true, opacity: 0.55, fog: false }), 2, false);
  /* the dancers: tall tubes of cloth on a fan */
  const SEG = 11, tubeG = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, false), dancers = inst(tubeG, hazed(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, emissive: 0x552211, flatShading: true }), "lot-dancers", MATTE.toFixed(5)), 2 * (SEG + 4));
  dancers.renderOrder = AFTER; for (let k = 0; k < 2; k++) for (let i = 0; i < SEG + 4; i++) dancers.setColorAt(k * (SEG + 4) + i, col.set(k ? 0xffc23a : 0xe0322a));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, "YZX"), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), B = new THREE.Vector3(), TURN = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
  const all = [...people.flatMap((p) => [p.a, p.b, p.c]), phones, under, smoke, flames, beams, dancers];
  group.visible = false;
  return {
    group,
    /* how far under the lot's own lights (x, y) is: 1 among the pumps and before the store, 0 from the road */
    nearBy(x, y) { let k = 0; for (const l of lots) { const c = l.mid ??= l.spot(590, 45), d = Math.hypot(c.x - x, c.y - y); k = Math.max(k, 1 - Math.min(1, Math.max(0, (d - 110) / 110))); } return k; },
    /* `camera`: the frame's; (x, y): what it is near; `t`: the lot's own clock, s */
    update(camera, x, y, t, pit = null, deep = null) {   // `deep`: the hour where the deep look is drawn, or null
      for (const l of lots) if (l.gear) { const { mesh, at } = l.gear; let n = 0; if (deep) for (const M0 of at) { const e = M0.elements; if (n < 14 && Math.hypot(e[12] - camera.position.x, e[14] - camera.position.z) < 34) { if (lift && !l.gear.up) for (const Q0 of at) Q0.elements[13] += lift(Q0.elements[12], Q0.elements[14]); l.gear.up = true; mesh.setMatrixAt(n++, M0); } } mesh.count = n; mesh.instanceMatrix.needsUpdate = n > 0; }   // the pumps' gear, by those near the eye
      for (const l of lots) for (const [m, d] of l.swap ?? []) m.geometry.setDrawRange(0, d === !!deep ? Infinity : 0);
      let lot = null, best = 620; for (const l of lots) { const c = l.mid ??= l.spot(590, 45), d = Math.hypot(c.x - x, c.y - y); if (d < best) { best = d; lot = l; } }
      group.visible = !!lot; if (!lot) return;
      const at = (d, e, up = 0) => { const p = lot.spot(d, e); return P.set(p.x, p.z + up + (lift ? lift(p.x, p.y) : 0), p.y), p.h; };
      let np = 0; if (deep) folk ??= newFolk(); beams.material.opacity = !deep ? 0.55 : deep === "day" ? 0 : deep === "dusk" ? 0.04 : 0.075;
      people.forEach(({ who, a, b, c }, pose) => {
        const near = deep ? folk[pose] : null; let nn = 0, nf = 0; if (folk) for (const o of [folk[pose].a, folk[pose].b, folk[pose].c]) o.count = 0;
        who.forEach((q0) => {
          const q = personAt(q0, t), h = at(q.d, q.e), hop = q0.pose === "cheer" ? Math.max(0, Math.sin(t * 7 + q0.t * 5)) * 0.16 : q.going ? Math.abs(Math.sin(t * 6 + q0.t)) * 0.05 : 0;
          P.y += hop; Q.setFromEuler(E.set(0, -(h + q.face + (q.going ? 0 : Math.sin(t * 0.7 + q0.t * 3) * 0.18)), Math.sin(t * 1.3 + q0.t * 7) * 0.025)); if (PAPER.uPaper.value > 0) { Q.setFromEuler(E.set(0, Math.atan2(camera.position.x - P.x, camera.position.z - P.z) - Math.PI / 2, Math.sin(Math.PI * PAPER.uBeat.value + q0.t * 3) * 0.0, "YZX")); S.set(q.k * 0.05, q.k * (1 + 0.06 * Math.abs(Math.sin(Math.PI * (PAPER.uBeat.value + q0.t)))), q.k); } else S.setScalar(q.k);   // the paper look: flat, and turned to whoever looks
          M.compose(P, Q, S); const r = near && nn < ROUND && Math.hypot(P.x - camera.position.x, P.z - camera.position.z) < NEAR ? near : null, i = r ? nn++ : nf++, A = r?.a ?? a, B1 = r?.b ?? b, C = r?.c ?? c; A.setMatrixAt(i, M); B1.setMatrixAt(i, M); C.setMatrixAt(i, M);
          A.setColorAt(i, col.set(CLOTHES[Math.floor(q0.c * 797) % CLOTHES.length])); B1.setColorAt(i, col.set(SKIN[Math.floor(q0.c * 379) % SKIN.length]));
          if (q0.pose === "film") { D.set(0.6, 1.62, 0.2).multiplyScalar(q.k).applyQuaternion(Q).add(P); Q.multiply(TURN); M.compose(D, Q, S.setScalar(1)); phones.setMatrixAt(np++, M); }
        });
        a.count = b.count = c.count = nf; a.instanceColor.needsUpdate = b.instanceColor.needsUpdate = true; if (near) { near.a.count = near.b.count = near.c.count = nn; near.a.instanceColor.needsUpdate = near.b.instanceColor.needsUpdate = true; }
      });
      phones.count = by.film.length;
      shows.forEach((c, i) => { const h = at(c.d, c.e, 0.03), k = 0.86 + 0.14 * Math.sin(t * 2.2 + c.i) + 0.4 * revAt(c.i, t); Q.setFromEuler(E.set(0, -(h + c.turn), 0)); M.compose(P, Q, S.set(7.4, 1, 4.6)); under.setMatrixAt(i, M); under.setColorAt(i, col.set(c.glow).multiplyScalar(k)); }); under.count = shows.length; under.instanceColor.needsUpdate = true;
      camera.matrixWorld.extractBasis(R, U, B);
      const face = (o, i, size) => { M.makeBasis(D.copy(R).multiplyScalar(size), S.copy(U).multiplyScalar(size), B).setPosition(P); o.setMatrixAt(i, M); };   // turned to the camera
      const LIFE = 3.4; for (let i = 0; i < PUFFS; i++) {
        const born = (Math.floor((t * PUFFS) / LIFE) - i) * (LIFE / PUFFS) - (((i * 53) % 17) / 17) * 0.09, age = t - born, q = donutsOf(pit, born), rear = i % 2 ? 0.8 : -0.8, w = ((i * 37) % 11) / 11;
        at(q.d - Math.cos(q.turn) * 1.5 - Math.sin(q.turn) * rear + age * (0.4 + w * 1.3), q.e - Math.sin(q.turn) * 1.5 + Math.cos(q.turn) * rear - age * (0.9 - w * 1.4), 0.35 + age * (0.55 + 0.4 * w));
        smoke.setColorAt(i, col.setScalar((0.12 + 0.12 * w) * q.go * Math.min(1, age / 0.15) * (1 - age / LIFE) ** 1.4)); face(smoke, i, 1.2 + age * (1.3 + w * 1.8));
      } smoke.count = PUFFS; smoke.instanceColor.needsUpdate = true;
      let n = 0; for (const c of revs) { const k = revAt(c.i, t), was = revAt(c.i, t - 0.12); if (!(was > 0.75 && k < was)) continue; at(c.d - Math.cos(c.turn) * 2.45, c.e - Math.sin(c.turn) * 2.45, 0.42); face(flames, n++, 1.1 + 0.7 * Math.abs(Math.sin(t * 70 + c.i))); } flames.count = n;
      for (let k = 0; k < 2; k++) { at(k ? STORE.TO - 6 : STORE.FROM + 6, STORE.BACK - 12, STORE.HIGH + 1); const a = t * 0.27 * (k ? -1 : 1) + k * 2; Q.setFromUnitVectors(UP, D.set(Math.cos(a) * 0.42, 1, Math.sin(a) * 0.42).normalize()); M.compose(P, Q, S.setScalar(1)); beams.setMatrixAt(k, M); } beams.count = 2;
      for (let k = 0; k < 2; k++) {
        const h = at(YARD.FROM + 40 + k * 14, 29, 0), w = t * 3.1 + k * 1.9, c = Math.cos(h), s = Math.sin(h); let px = P.x, py = P.y, pz = P.z, la = 0, lb = 0; const step = 0.62, o0 = k * (SEG + 4);
        const put = (i, dx, dy, dz, r, len) => { Q.setFromUnitVectors(UP, D.set(dx, dy, dz).normalize()); M.compose(P.set(px + dx * len * 0.5, py + dy * len * 0.5, pz + dz * len * 0.5), Q, S.set(r, len * 1.12, r)); dancers.setMatrixAt(o0 + i, M); };
        for (let i = 0; i < SEG; i++) {
          la += 0.21 * Math.sin(w - i * 0.62) + 0.05 * Math.sin(w * 2.3 + i); lb += 0.13 * Math.sin(w * 0.8 - i * 0.5 + 1); const dy = Math.cos(la) * Math.cos(lb), u = Math.sin(lb), v = Math.sin(la), l = Math.hypot(dy, u, v) || 1, dx = (c * u - s * v) / l, dz = (s * u + c * v) / l, d1 = dy / l;
          put(i, dx, d1, dz, i === SEG - 1 ? 1.15 : 0.92 - i * 0.02, step); px += dx * step; py += d1 * step; pz += dz * step;
          if (i === SEG - 4) for (const q of [-1, 1]) for (let j = 0; j < 2; j++) { const a = la + q * (1.25 - 0.9 * Math.sin(w * 1.4 + q + j * 0.8)), ax = -s * Math.sin(a), az = c * Math.sin(a), ay = Math.cos(a), was = [px, py, pz]; if (j) { px += ax * 0.8; py += ay * 0.8; pz += az * 0.8; } put(SEG + (q > 0 ? 2 : 0) + j, ax, ay, az, 0.36, 0.85); [px, py, pz] = was; }
        }
      } dancers.count = 2 * (SEG + 4);
      for (const o of all) o.instanceMatrix.needsUpdate = true;
    },
    dispose() { scene.remove(group); for (const o of all) { o.geometry.dispose(); o.dispose(); } },
  };
}
