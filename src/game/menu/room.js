/* =====================================================================
   THE GARAGE ROOM: the room, the cars standing in it and the camera (Menu.jsx, scene.js). Browser only, imported on demand.
   The cars are the game's own models (three/carmodels.js), taken apart into body, hood or trunk lid, wing and wheels, and drawn by gl.js; the parts on them and the tail pipes are the run's own (models' "+" pieces, three/exhaustparts.js).
   Axes: a car's nose is +x, up is y, its right side +z. Two bays: z 0 is the car in the garage, z -4.3 the one behind it.
   Lengths in metres. Every number here is [invented, for Jay]: the look he approved in the prototype of 28 December.
   ===================================================================== */
import * as THREE from "three";
import { loadHero, heroPieces } from "../three/carmodels.js";
import { loadRigModel } from "../three/rigmodel.js";
import { buildTail } from "../three/exhaustparts.js";
import { CARS, isRig } from "../cars.js";
import { CHASSIS, MOTORS } from "../chassis.js";
import { buildEngineBay } from "../three/enginebay.js";
import { sheetOf } from "../three/sheets.js";
import { airOf } from "../sound.js";
import { UP_DROP } from "../three/actors.js";
import { GL, Node, lin } from "./gl.js";

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = { out: (t) => 1 - (1 - t) ** 3, inout: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), in: (t) => t ** 3, lin: (t) => t };

/* A CAR'S PIECES as plain arrays, one entry a piece: { t: where it stands, p: [[material, positions, normals, index, colors]] }. Read once a car from the loaded models; the renderer never sees three. */
const taken = new Map();
function pieceOf(node, mats, seen) {
  const p = []; node.updateMatrixWorld(true); const inv = node.matrixWorld.clone().invert();
  node.traverse((o) => {
    if (!o.isMesh) return; const m = o.material, g = o.geometry, M = inv.clone().multiply(o.matrixWorld), NM = new THREE.Matrix3().getNormalMatrix(M), P = g.attributes.position, N = g.attributes.normal, C = m.vertexColors ? g.attributes.color : null, v = new THREE.Vector3();
    if (!seen.has(m)) { seen.set(m, mats.length); mats.push([(m.name ?? "").split(".")[0], C ? [1, 1, 1] : m.color.toArray(), m.metalness ?? 0, m.roughness ?? 1, m.emissive ? m.emissive.toArray().map((e) => e * (m.emissiveIntensity ?? 1)) : [0, 0, 0]]); }
    const pos = new Float32Array(P.count * 3), nor = new Int8Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.set([v.x, v.y, v.z], i * 3); v.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); nor.set([v.x * 127, v.y * 127, v.z * 127], i * 3); }
    p.push([seen.get(m), pos, nor, g.index ? g.index.array : Uint32Array.from({ length: P.count }, (_, i) => i), C ? Float32Array.from(C.array) : null]);
  });
  return p;
}
/* WHAT SITS ON THE LID GOES UP WITH IT: a power bulge is in the body's own piece and a scoop in the engine parts', so their triangles over the hood (the trunk lid, on a car with its engine behind) are cut off into "…@lid". The lid
   is a plane, near enough: its height at x is read from its own points. */
export const lidOf = (id, pieces) => (CARS[id].layout !== "front" && pieces["~boot"] ? "~boot" : "~hood");
function splitLid(id, pieces) {
  const L = pieces[lidOf(id, pieces)]; if (!L) return; let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, x0 = 1e9, x1 = -1e9, z1 = 0;
  for (const [, P] of L.p) for (let i = 0; i < P.length; i += 3) { const x = P[i] + L.t[0], y = P[i + 1] + L.t[1], z = Math.abs(P[i + 2] + L.t[2]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z1 = Math.max(z1, z); if (z < 0.5) { n++; sx += x; sy += y; sxx += x * x; sxy += x * y; } }
  if (n < 3) return; const d = n * sxx - sx * sx, k = Math.abs(d) < 1e-9 ? 0 : (n * sxy - sx * sy) / d, b = (sy - k * sx) / n;
  for (const key of Object.keys(pieces)) {
    if (key !== "~core" && !key.startsWith("+engine")) continue; const q = pieces[key], up = [], stay = [];
    for (const [m, P, N, I, C] of q.p) {
      const a = [], c = [];
      for (let i = 0; i < I.length; i += 3) { const at = (j) => (P[I[i] * 3 + j] + P[I[i + 1] * 3 + j] + P[I[i + 2] * 3 + j]) / 3 + q.t[j], x = at(0), y = at(1), z = Math.abs(at(2)); (x > x0 + 0.015 && x < x1 - 0.015 && z < z1 - 0.06 && y > k * x + b - 0.03 ? a : c).push(I[i], I[i + 1], I[i + 2]); }
      if (a.length) up.push([m, P, N, Uint32Array.from(a), C]); if (c.length) stay.push([m, P, N, Uint32Array.from(c), C]);
    }
    if (up.length) { pieces[key] = { ...q, p: stay }; pieces[`${key}@lid`] = { t: q.t, p: up }; }
  }
}
/* THE WHEELS' TUBS inside the opening are plain drums in the body's own piece: cut off into "~tubs", so the bay's inner fenders can stand in their place while the lid is up. */
function splitTubs(id, pieces, mats) {
  const L = pieces[lidOf(id, pieces)], core = pieces["~core"]; if (!L || !core) return; let x0 = 1e9, x1 = -1e9; for (const [, P] of L.p) for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i] + L.t[0]); x1 = Math.max(x1, P[i] + L.t[0]); }
  const half = CHASSIS[id].half, stay = [], tubs = [];
  for (const [m, P, N, I, C] of core.p) {
    if (mats[m][0] !== "Under") { stay.push([m, P, N, I, C]); continue; } const a = [], c = [];
    for (let i = 0; i < I.length; i += 3) { let zz = 9, x = 0; for (let j = 0; j < 3; j++) { zz = Math.min(zz, Math.abs(P[I[i + j] * 3 + 2] + core.t[2])); x += (P[I[i + j] * 3] + core.t[0]) / 3; } (x > x0 - 0.1 && x < x1 + 0.1 && zz < half * 0.76 ? a : c).push(I[i], I[i + 1], I[i + 2]); }
    if (a.length) tubs.push([m, P, N, Uint32Array.from(a), C]); if (c.length) stay.push([m, P, N, Uint32Array.from(c), C]);
  }
  if (tubs.length) { pieces["~core"] = { ...core, p: stay }; pieces["~tubs"] = { t: core.t, p: tubs }; }
}
/* THE OPENING, read off the lid's own points: `edge(x)` its side there { y, z }, `mid(x)` its height down the middle, `x0` and `x1` its ends. */
export function lidEdges(data, lid) {
  if (data.edges) return data.edges; const L = data.pieces["~" + lid], by = new Map();
  for (const [, P] of L.p) for (let i = 0; i < P.length; i += 3) { const x = P[i] + L.t[0], y = P[i + 1] + L.t[1], z = Math.abs(P[i + 2] + L.t[2]), k = Math.round(x / 0.03); if (!by.has(k)) by.set(k, { x: k * 0.03, z: -1, y: 0, z0: 9, m: 0 }); const b = by.get(k); if (z > b.z) { b.z = z; b.y = y; } if (z < b.z0) { b.z0 = z; b.m = y; } }
  const S = [...by.values()].sort((a, b) => a.x - b.x), top = Math.max(...S.map((b) => b.z)), E = S.filter((b) => b.z > top * 0.8), M = S.filter((b) => b.z0 < 0.12), at = (l, x, f) => { if (x <= l[0].x) return f(l[0]); for (let i = 1; i < l.length; i++) if (x <= l[i].x) { const k = (x - l[i - 1].x) / (l[i].x - l[i - 1].x); return f(l[i - 1]) + (f(l[i]) - f(l[i - 1])) * k; } return f(l[l.length - 1]); };
  return (data.edges = { x0: E[0].x, x1: E[E.length - 1].x, edge: (x) => ({ y: at(E, x, (b) => b.y), z: at(E, x, (b) => b.z) }), mid: (x) => at(M.length > 1 ? M : E, x, (b) => (M.length > 1 ? b.m : b.y)) });
}
export async function carData(id) {
  if (taken.has(id)) return taken.get(id);
  const mats = [], seen = new Map(), pieces = {}; let x = null;
  if (isRig(id)) {   // the truck: its cab and its trailer, one piece each, standing where the road has them (sim/rig.js)
    const m = await loadRigModel(); if (!m) throw Error("no truck model");
    pieces["~core"] = { t: [0, 0, 0], p: pieceOf(m.rigcab, mats, seen) }; const L = m.rigcab.userData.size[0], T = m.trailer.userData.size[0]; pieces["~trailer"] = { t: [-(L + T) / 2 + 1.6, 0, 0], p: pieceOf(m.trailer, mats, seen) };
    const u = m.rigcab.userData; x = { head: u.head ?? [L / 2, 1.0, 0.95], tail: [pieces["~trailer"].t[0] - T / 2, 1.0, 1.0], rig: true, long: L + T };
  } else {
    await loadHero(id);
    for (const [k, node] of heroPieces(id)) { if (k === "") { x = node.userData; continue; } pieces[k] = { t: node.position.toArray(), p: pieceOf(node, mats, seen) }; }
  }
  if (!isRig(id)) { splitLid(id, pieces); splitTubs(id, pieces, mats); }
  if (!x || !pieces["~core"] && !Object.keys(pieces).length) throw Error(`no model for ${id}`);
  const d = { id, mats, pieces, x }; taken.set(id, d); return d;
}
const motorOf = (id) => { const c = CHASSIS[id]; return c ? { ...MOTORS[c.motor], layout: CARS[id].layout } : null; };

/* one geometry from several pieces' shares of one material */
function geometry(gl, list) {
  let nv = 0, ni = 0; for (const [, P, , I] of list) { nv += P.length / 3; ni += I.length; }
  const p = new Float32Array(nv * 3), n = new Int8Array(nv * 3), ix = new Uint32Array(ni), c = list.some((l) => l[4]) ? new Float32Array(nv * 3).fill(1) : null; let a = 0, b = 0;
  for (const [t, P, N, I, C] of list) { for (let i = 0; i < P.length; i++) p[a * 3 + i] = P[i] + t[i % 3]; n.set(N, a * 3); if (C) c.set(C, a * 3); for (let i = 0; i < I.length; i++) ix[b + i] = I[i] + a; a += P.length / 3; b += I.length; }
  return gl.geo(p, n, ix, c);
}
const WHEELS = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"], LAMPS = /^(Lens|LampGlass|Head|Reflector)$/;
const glowOf = (c, k, size, bill = true) => new Node(null, { glow: true, c, k, size: [size, size], bill });

/* A car in the room. `colour` its paint; look({ engine, brakes, handling }) fits the game's own upgrade parts to it.
   U: light crosses it from nose to tail (lit where x > sweep); before that only its outline shows, lit from the nose back to `save`. */
export class Car {
  constructor(gl, data) {
    const colour = CARS[data.id].colour, motor = motorOf(data.id);
    this.gl = gl; this.data = data; this.id = data.id; this.root = new Node(); this.body = new Node(); this.root.add(this.body); this.wheels = []; this.fitted = []; this.motor = motor;
    const U = (this.U = { sweep: 9, rim: 0.55, edge: 0, x: 0, save: -9 });
    this.mats = data.mats.map(([name, c, metal, rough, em]) => { const m = { name, c: c.slice(), metal, rough, em: em.slice(), em0: em, coat: 0, U }; if (name === "Paint") { m.c = lin(colour); m.rough = 0.4; m.coat = 0.9; } if (name === "Glass") { m.rough = 0.1; m.coat = 1; } if (name === "Tire") m.rough = 0.95; if (name === "Satin" || name === "Clad") m.c = c.map((v) => v * 1.7); if (name === "Lens") { m.c = c.map((v) => v * 0.4); m.rough = 0.15; m.coat = 0.8; } return m; });
    const get = (this.get = (k) => data.pieces[k].p);
    if (!motor) { this.addTo(this.body, ["~core", "~trailer"]); this.wing = new Node(); this.lidG = new Node(); this.lampNodes(); this.shadowOf(data.x.long * 0.62, 1.7, -data.x.long * 0.32); return; }
    this.lid = lidOf(data.id, data.pieces).slice(1); const lift = new Set(["~" + this.lid, "~core@lid", "~wing", "~tubs", ...WHEELS.map((w) => "~" + w)]);
    this.addTo(this.body, Object.keys(data.pieces).filter((k) => k[0] === "~" && !lift.has(k)));
    this.tubs = data.pieces["~tubs"] ? this.addTo(this.body, ["~tubs"]) : [];
    this.wing = new Node(); this.body.add(this.wing); if (data.pieces["~wing"]) this.addTo(this.wing, ["~wing"]);
    const L = data.pieces["~" + this.lid], hinge = (this.lidG = new Node()); this.body.add(hinge); const sg = (this.lidWay = this.lid === "hood" ? 1 : -1); let lo = 1e9 * sg, y = 0, end = lo * -1; for (const [, P] of get("~" + this.lid)) for (let i = 0; i < P.length; i += 3) { if (sg * P[i] < sg * lo) { lo = P[i]; y = P[i + 1]; } if (sg * P[i] > sg * end) end = P[i]; }   // hinged at the cabin: a hood opens at the nose, an engine lid at the tail
    hinge.p = [L.t[0] + lo, L.t[1] + y, 0]; this.addTo(hinge, ["~" + this.lid, "~core@lid"].filter((k) => data.pieces[k]), hinge.p.map((v) => -v)); this.lidAt = L.t; { const S = sheetOf(data.id), q = (S.E.elements[12] + S.E.elements[0] * S.M.len * 0.5); this.engineAt = [q + (L.t[0] - q) * 0.35, S.yc, 0]; }
    const W = data.pieces["~wing"], at = W && (() => { let a = 0, n = 0; for (const [, P] of W.p) for (let i = 0; i < P.length; i += 3) { a += P[i]; n++; } return a / n + W.t[0]; })();
    if (W && this.lid === "boot" && at > L.t[0] + end - 0.06) { this.body.drop(this.wing); this.wing.p = hinge.p.map((v) => -v); hinge.add(this.wing); }   // a wing that stands on the engine's lid goes up with it
    this.stockWheels(); this.lampNodes(); this.shadowOf(2.75, 1.35);
  }
  shadowOf(w, d, x = 0) {
    this.shadow = new Node(null, { glow: true, soft: 1.5, c: [0, 0, 0], k: 0.97, size: [w, d] }); this.shadow.r[0] = -Math.PI / 2; this.shadow.p = [x, 0.004, 0]; this.root.add(this.shadow);
  }
  addTo(to, keys, off = [0, 0, 0], local = false) {
    const by = new Map(); for (const k of keys) { const t = local ? [0, 0, 0] : this.data.pieces[k].t; for (const [m, P, N, I, C] of this.get(k)) { if (!by.has(m)) by.set(m, []); by.get(m).push([[t[0] + off[0], t[1] + off[1], t[2] + off[2]], P, N, I, C]); } }
    const out = []; for (const [m, l] of by) { const o = new Node(geometry(this.gl, l), this.mats[m]); to.add(o); out.push(o); } return out;
  }
  hub(k) { return this.data.pieces["~" + k].t; }
  clearWheels() { for (const w of this.wheels) { this.root.drop(w); w.walk((n) => n.geo?.free()); } this.wheels = []; }
  stockWheels() { this.clearWheels(); this.wheels = WHEELS.map((k) => { const g = new Node(); g.p = this.hub(k).slice(); this.addTo(g, ["~" + k], [0, 0, 0], true); this.root.add(g); return g; }); }
  look(ups) {
    if (!this.motor) return;
    const key = `${ups.engine}${ups.brakes}${ups.handling}`; if (key === this.lookKey) return; this.lookKey = key; const D = this.data.pieces;
    for (const o of this.fitted) { this.body.drop(o); this.lidG.drop(o); o.geo.free(); } this.fitted = []; const put = (k) => { if (D[k]) this.fitted.push(...this.addTo(this.body, [k])); if (D[`${k}@lid`]) this.fitted.push(...this.addTo(this.lidG, [`${k}@lid`], this.lidG.p.map((v) => -v))); };
    for (let n = 1; n <= ups.engine; n++) put("+engine" + n); if (ups.brakes >= 3) put("+brakes3"); if (ups.handling >= 2) put("+handling2"); if (ups.handling >= 3) put("+handling3");
    this.wing.visible = !(ups.handling >= 3); this.body.p[1] = ups.handling > 0 ? -UP_DROP : 0;
    const w = ups.brakes >= 2 ? "+brakes2" : ups.brakes === 1 ? "+brakes1" : null; if (!w || !D[w]) { if (this.wheelKey) { this.wheelKey = null; this.stockWheels(); } return; }
    if (this.wheelKey === w) return; this.wheelKey = w; this.clearWheels(); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [, P] of this.get(w)) for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
    const c = lo.map((v, i) => ((v + hi[i]) / 2)), side = Math.sign(c[2] + D[w].t[2]) || -1;
    this.wheels = WHEELS.map((k) => { const g = new Node(), at = this.hub(k), inner = new Node(); this.addTo(inner, [w], c.map((v) => -v), true); inner.s[2] = Math.sign(at[2]) === side ? 1 : -1; g.add(inner); g.p = at.slice(); this.root.add(g); return g; });
  }
  lampNodes() { const X = this.data.x, put = (at, z, c, size) => { const o = glowOf(c, 0, size); o.p = [at[0], at[1], at[2] * z]; this.root.add(o); return o; }; this.head = [1, -1].map((z) => put([X.head[0] + 0.12, X.head[1], X.head[2]], z, [1, 0.94, 0.82], 1.5)); this.tail = [1, -1].map((z) => put([X.tail[0] - 0.1, X.tail[1], X.tail[2]], z, [1, 0.1, 0.05], 0.8)); this.lamps(0, 0); }
  lamps(h, t = h) { this.headK = h; this.tailK = t; for (const s of this.head) s.mat.k = 1.5 * h; for (const s of this.tail) s.mat.k = 1.1 * t; for (const m of this.mats) { if (LAMPS.test(m.name)) m.em = [2.6 * h, 2.4 * h, 2.0 * h]; if (m.name === "Tail") m.em = m.em0.map((v) => v * (0.4 + 3.6 * t)); } }
  lit(on) { this.U.sweep = on ? -9 : 9; }
  open(k) {
    if (!this.motor) return; this.lidG.r[2] = k * 0.95 * this.lidWay; const up = k > 0.01; if (up) this.engineNow(); for (const n of [this.engine, this.bay]) if (n) n.visible = up; for (const n of [...this.tubs, ...(this.lid === "hood" ? this.head : this.tail)]) n.visible = !up; }
  /* the car's own engine under its lid (three/enginebay.js), built the first time the lid goes up and again when a part or the header changes under an open one */
  engineNow() {
    const w = this.worn ?? { engine: 0, header: "header-stock" }, key = `${w.engine}|${w.header}`; if (key === this.engineKey) return; this.engineKey = key; this.dropEngine(); const car = CARS[this.id];
    const E = buildEngineBay(this.id, { air: airOf({ ...car, ups: { engine: w.engine } }), up: w.engine, header: w.header, paint: car.colour, kit: car.engine === "big" ? "blower" : "turbo", lid: lidEdges(this.data, this.lid) }); if (!E) return;
    /* bright metal down in a bay sees mostly dark, so here it keeps some color of its own; and none of it is in the floor's reflection, where it could not be seen */
    const stand = (forge) => { const n = new Node(); n.inside = true; for (const [name, f, P, N, I, C] of forge.arrays()) { const shiny = name === "polish"; n.add(new Node(this.gl.geo(P, N, I, C), { c: [1, 1, 1], metal: Math.min(0.62, f.metalness), rough: shiny ? 0.24 : f.roughness, coat: shiny ? 0.6 : name === "paint" ? 0.35 : 0, U: this.U })); } this.body.add(n); return n; };
    this.engine = stand(E.engine); this.bay = stand(E.bay); this.mount = E.mount; this.engineTris = E.triangles;
  }
  dropEngine() { for (const k of ["engine", "bay"]) { if (this[k]) { this.body.drop(this[k]); this[k].walk((n) => n.geo?.free()); } this[k] = null; } }
  /* the tail pipes the player fitted (three/exhaustparts.js buildTail, the run's own); none for the stock muffler, whose tip is the model's */
  tips(muffler) {
    if (!this.motor || this.tipKind === muffler) return; this.tipKind = muffler; if (this.tipG) { this.body.drop(this.tipG); this.tipG.walk((n) => n.geo?.free()); this.tipG = null; }
    const tail = buildTail(muffler, this.id); if (!tail) return; const mats = [], g = (this.tipG = new Node());
    for (const [m, P, N, I, C] of pieceOf(tail, mats, new Map())) g.add(new Node(geometry(this.gl, [[[0, 0, 0], P, N, I, C]]), { c: mats[m][1], metal: mats[m][2], rough: mats[m][3], U: this.U }));
    tail.traverse((o) => o.geometry?.dispose()); this.body.add(g);
  }
  /* what the engine wears: the engine part's grade and the header (exhaust.js) */
  engineLook(engine, header = "header-stock") { if (!this.motor) return; this.worn = { engine, header }; if (this.engine?.visible) this.engineNow(); }
  place(x, z) { this.root.p[0] = x; this.root.p[2] = z; this.U.x = x; }
  roll(d) { for (const w of this.wheels) w.r[2] -= d / 0.31; }
  dispose() { this.root.walk((n) => n.geo?.free()); }
}

const REST = 48;   // ms between pictures while nothing moves
export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.alive = true; this.gl = new GL(canvas); this.tweens = new Set(); this.cars = new Set(); this.region = { x: 0, y: 0, w: 1, h: 1 };
    this.now = { az: 0.7, el: 0.14, w: 5.4, h: 2.2, x: 0, y: 0.62, z: 0, fov: 24 }; this.want = { ...this.now }; this.v = Object.fromEntries(Object.keys(this.now).map((k) => [k, 0])); this.spin = 0; this.spinV = 0; this.shake = 0; this.stiff = 5.5; this.on = 1;
    this.makeRoom(); this.last = 0; this.tick = this.tick.bind(this); this.onFrame = null; this.raf = requestAnimationFrame(this.tick);
  }
  makeRoom() {
    const gl = this.gl, R = (this.room = new Node()), put = (geo, mat, p, r = [0, 0, 0], to = R) => { const o = new Node(geo, mat); o.p = p; o.r = r; to.add(o); return o; };
    put(gl.box(60, 0.02, 40), { c: lin(0x6f7378), rough: 0.5, kind: 1, over: true }, [0, -0.01, -2]); put(gl.box(60, 6, 0.1), { c: lin(0x63676d), rough: 0.9, kind: 2 }, [0, 3, -8]);
    /* the light frames, one to a bank, from the door back */
    this.banks = []; for (let i = 0; i < 6; i++) { const x = 8.4 - i * 3.6, m = { c: [0, 0, 0], em: [0, 0, 0], kind: 4 }; put(gl.box(0.07, 0.05, 11), m, [x, 4.6, -2.45]); put(gl.box(0.07, 4.6, 0.05), m, [x, 2.3, -7.92]); const h = glowOf([0.75, 0.86, 1], 0, 1, false); h.mat.size = [1.5, 4.4]; h.p = [x, 2.4, -7.85]; R.add(h); this.banks.push({ m, h, k: 0 }); }
    /* the door to the road */
    this.skyM = { c: [0, 0, 0], em: [0, 0, 0], kind: 5 }; put(gl.box(0.05, 5, 11), this.skyM, [22.4, 2.5, 0]); this.leaf = put(gl.box(0.12, 4.7, 11), { c: lin(0x4b4f55), rough: 0.6, kind: 3 }, [22, 2.35, 0]); this.bankAll(1);
  }
  bank(i, k) { this.wake(); const b = this.banks[i]; b.k = k; b.m.em = [2.6 * k, 2.8 * k, 3.1 * k]; b.h.mat.k = 0.5 * k; this.gl.banks[i] = k; this.on = this.gl.on = this.banks.reduce((s, q) => s + q.k, 0) / 6; }
  bankAll(k) { this.banks.forEach((_, i) => this.bank(i, k)); }
  doorTo(k) { this.door = k; const s = (this.sky ?? [0.75, 0.86, 1.05]).map((v) => v * k); this.leaf.p[1] = 2.35 + 4.7 * k; this.skyM.em = s.map((v) => v * 1.6); this.gl.sky = s; }
  addCar(c) { this.cars.add(c); }
  dropCar(c) { if (!c) return; this.cars.delete(c); c.dispose(); }
  shot(o, k = 5.5) { Object.assign(this.want, o); this.stiff = k; this.spinV = 0; const t = Math.round(this.spin / (2 * Math.PI)) * 2 * Math.PI; this.spin -= t; this.home = true; }
  cut(o) { Object.assign(this.want, o); Object.assign(this.now, this.want); for (const k in this.v) this.v[k] = 0; this.spin = 0; }
  /* the garage closed: nothing drawn again, and the phone gets its picture memory back before the run asks for its own */
  stop() { this.alive = false; cancelAnimationFrame(this.raf); this.tweens.clear(); this.gl.g.getExtension("WEBGL_lose_context")?.loseContext(); }
  tween(ms, f, e = ease.inout) { return new Promise((done) => { const t = { t0: null, ms, f, e, done }; this.tweens.add(t); }); }
  wait(ms) { return this.tween(ms, () => {}, ease.lin); }
  stopTweens() { this.tweens.clear(); }
  size() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight, d = Math.min(this.q ?? 2, devicePixelRatio || 1); if (w && (this.W !== w || this.H !== h || this.D !== d)) { this.W = w; this.H = h; this.D = d; this.wake(); this.gl.size(Math.round(w * d), Math.round(h * d)); } }
  tick(t) {
    if (!this.alive) return; this.raf = requestAnimationFrame(this.tick); this.size(); if (!this.W || this.paused) { this.last = t; return; }
    const ms = t - this.last, dt = Math.min(0.05, ms / 1000 || 0.016); this.last = t;
    if (ms > 0 && ms < 400) { this.avg = (this.avg ?? 16) * 0.95 + ms * 0.05; if (this.avg > 24 && (this.q ?? 2) > 1 && t - (this.qt ?? 0) > 1200) { this.q = Math.max(1, Math.min(this.q ?? 2, devicePixelRatio || 1) - 0.25); this.qt = t; this.avg = 18; } }   // a slower phone gets fewer pixels, not a slower picture
    for (const q of [...this.tweens]) { q.t0 ??= t; const k = clamp((t - q.t0) / q.ms); q.f(q.e(k), k); if (k >= 1) { this.tweens.delete(q); q.done(); } }
    this.onFrame?.(dt, t / 1000);
    const S = this.stiff; for (const k in this.now) { const a = S * S * (this.want[k] - this.now[k]) - 2 * S * this.v[k]; this.v[k] += a * dt; this.now[k] += this.v[k] * dt; }
    if (!this.held) { this.spin += this.spinV * dt; this.spinV *= Math.exp(-3 * dt); if (this.home && Math.abs(this.spinV) < 0.05) this.spin *= Math.exp(-(this.free ? 0 : 1.6) * dt); }
    if (this.still(t) && t - this.drawn < REST) return; this.drawn = t;
    this.draw(t / 1000);
  }
  /* A GARAGE WHERE NOTHING MOVES IS DRAWN 20 TIMES A SECOND (29 December 2026): then only the camera's slow sway is left, under a quarter of a pixel between two such pictures on a phone, and drawing it at the screen's full
     60 or 120 kept the graphics chip busy, and the phone warm, for as long as the menu was open. Any finger, camera move, light, tween or running engine brings the full rate back at once, and it stays for half a second after. */
  wake() { this.awake = this.last; }   // the time of the picture being made, or the last one's
  still(t) {
    if (this.tweens.size || this.held || this.shake > 0.001 || Math.abs(this.spinV) > 0.01 || (this.home && !this.free && Math.abs(this.spin) > 0.003) || Math.abs(this.tilt || 0) > 0.002) this.wake();
    else for (const k in this.now) if (Math.abs(this.want[k] - this.now[k]) + Math.abs(this.v[k]) > 0.004) { this.wake(); break; }
    return t - (this.awake ??= t) > 500;
  }
  /* the camera: `w` by `h` metres round the point it looks at fill the part of the screen the words leave free (region, in shares of the screen) */
  draw(t = 0) {
    const n = this.now, R = this.region, asp = this.W / this.H, fov = n.fov * (asp < 1 ? 1.5 : 1), tv = Math.tan((fov * Math.PI) / 360), th = tv * asp, d = Math.max(n.w / 2 / (th * R.w), n.h / 2 / (tv * R.h)), az = n.az + this.spin + 0.02 * Math.sin(t * 0.32), el = clamp(n.el + 0.006 * Math.sin(t * 0.47) + (this.tilt || 0), -0.9, 1.35), j = () => (this.shake > 0.001 ? (Math.random() - 0.5) * this.shake : 0);
    this.gl.fog = d; const eye = [n.x + d * Math.cos(el) * Math.cos(az) + j(), Math.max(0.12, n.y + d * Math.sin(el)) + j(), n.z + d * Math.cos(el) * Math.sin(az)]; this.shake *= 0.9;
    let head = [0, 0, 0, 0]; for (const c of this.cars) if (c.root.visible && c.headK > 0.3) head = [c.root.p[0] + c.data.x.head[0], 0.6, c.root.p[2], c.headK]; this.gl.head = head;
    this.gl.render(this.room, [...this.cars].map((c) => c.root), eye, [n.x, n.y, n.z], fov, -(2 * (R.x + R.w / 2) - 1), 2 * (R.y + R.h / 2) - 1);
  }
  /* where a point of the room is on the screen, in shares of it */
  project(p) { const q = this.gl.project(p); return [(q[0] + 1) / 2, (1 - q[1]) / 2]; }
}
