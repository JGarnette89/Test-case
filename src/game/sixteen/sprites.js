/* =====================================================================
   THE 16-BIT LOOK's SPRITES (Jay, 26 December 2026: "All three changes"): every vehicle, tree and exit sign is a flat picture that faces the camera, laid on the small picture pixel for pixel at the spot where the thing stands. The
   pictures are made in code: the vehicles' from their own 3D models (photo.js), the trees' and the signs' painted (art.js). Three draws in all.

   A VEHICLE turns in steps, comes nearer in steps of a pixel or a few, and tips over a hill in steps, as such games' did. Where it stands, how wide it is and what its lamps say are the sim's own, to the pixel: nothing a player judges
   a gap by is different. THE PLAYER'S OWN CAR answers the thumb (Jay, 27 December: "I feel out of control. There's a dead zone that just doesn't work with trying to steer"):
   it had five poses, the same one for any drag under about 15 px and the last for any over about 30 of the 110 [M]. Now it is drawn in fine steps all the way to full lock: turned by more than it has really turned, most where that is
   least (`poseOf`), a little ahead of the turn by the wheel itself, so the first movement of a thumb is seen in the same frame, and leaning out of the bend.
   A PICTURE NOT YET TAKEN waits its turn (BUDGET a frame) and the vehicle's last one stands in for it, sized to fit, so a crowd coming into view costs no long frame.
   THE TREES are chosen and sized by the GPU: the list of those in view is made again only as the camera moves.
   The mirror keeps the 3D models: these are the main picture's alone. Drawing only; nothing here is read by the sim. Every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import * as THREE from "three";
import { RASTER } from "../nightraster/palette.js";
import { thinned, carShown } from "../three/farland.js";
import { PICTURE, sixteenLook } from "./palette.js";
import { TREE, TREE_KINDS, treeKind, treeSize, paintTree, paintSign, SIGN_SIZES } from "./art.js";
import { some } from "./layers.js";
import { newPhotos, redness, tallOf, PHOTO, STEPPED } from "./photo.js";

export const POSE = Object.freeze({ az: 2, show: 7, soft: 1.2, lead: 5, most: 12, lean: 0.14, el: 2 });   // the player's car: degrees to a step; degrees added to a real turn, and over how many of those; degrees at full lock from the wheel alone; steps to a side; degrees of lean to one of turn; degrees of height to a step. No more than this: turned further it looked wider than the gap it fits
/* degrees the player's car is drawn turned by, for `dev` degrees that it is and `steer`, -1 to 1, that the wheel is, both the same way round */
export const poseOf = (dev, steer) => dev + Math.sign(dev) * POSE.show * (1 - Math.exp(-Math.abs(dev) / POSE.soft)) + Math.sign(steer) * POSE.lead * Math.abs(steer) ** 0.8;
export const TURN = Object.freeze({ az: 15, near: 5, el: 3, hold: 0.62 });              // the others': degrees to a step, and once they are NEAR px a metre big; a step is left once it is this far wrong (0.5 would flicker between two)
export const NEAR_BY = Object.freeze({ of: 5, and: -8, keep: 2 });                      // m from the eye at which a vehicle is close by: so many of its lengths and so many more; and how much farther before it is a picture again
export const BUDGET = 3, NEAR = 13;                                                      // pictures taken a frame at most, but for a vehicle that has none yet; px a metre
const SIGN = Object.freeze({ at: [78, 135, 230, 420] }), TREES_TO = 2300, MOST = 5200, STEP = 18, SWING = 0.1;   // m out to which a sign is drawn at each of its sizes; m out to which trees stand; the most of them; m and radians moved before the list is made again

/* the width of a vehicle, px, that its real one is drawn at: a pixel at a time while it is small, then in twos and threes */
export const stepOf = (w) => (w < 12 ? Math.max(1, Math.round(w)) : w < 30 ? 2 * Math.round(w / 2) : 3 * Math.round(w / 3));
/* `to` degrees kept at the step it was at, `was`, until it is well past it */
const held = (v, step, was) => { const n = Math.round(v / step); if (was == null) return n; const d = v / step - was; return Math.abs(d) <= TURN.hold ? was : n; };

const LAY = `uniform vec2 res; varying vec2 vAt; varying vec4 vLean; varying float vMark, vLit;
void lay(vec3 at, float pull, vec4 rect, vec2 foot, float scale, float flip, float lean) {   // a picture's rect on its sheet, its foot on the spot \`at\`, whole pixels to whole pixels
  vec4 c = projectionMatrix * viewMatrix * vec4(at, 1.0), q = projectionMatrix * (viewMatrix * vec4(at, 1.0) + vec4(0.0, 0.0, pull, 0.0));
  float room = lean == 0.0 ? 0.0 : ceil(abs(lean) * rect.z) + 1.0;   // over and under it, for its columns to move up and down in
  vec2 o = floor((c.xy / c.w * 0.5 + 0.5) * res + 0.5) - floor((foot + vec2(0.0, room)) * scale + 0.5) + position.xy * floor((rect.zw + vec2(0.0, 2.0 * room)) * scale + 0.5);
  vLit = 0.0; vLean = lean == 0.0 ? vec4(0.0) : vec4(lean, rect.x + foot.x, rect.y, rect.y + rect.w); vAt = rect.xy + vec2(0.0, -room) + vec2(flip > 0.5 ? 1.0 - position.x : position.x, position.y) * (rect.zw + vec2(0.0, 2.0 * room));
  gl_Position = c.w > 0.5 && rect.z > 0.0 ? vec4(o / res * 2.0 - 1.0, q.z / max(q.w, 0.01), 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
/* the sheets hold the screen's own colours; the pass takes a scene's (pass.js plain), so they are given back to it that way */
const FRAG = `uniform sampler2D map; uniform vec3 by, lift; varying vec2 vAt; varying vec4 vLean; varying float vMark, vLit; ${STEPPED} void main() { ivec2 at = ivec2(floor(vAt)); if (vLean.x != 0.0) { at.y -= int(floor(vLean.x * (float(at.x) + 0.5 - vLean.y) + 0.5)); if (at.y < int(vLean.z + 0.5) || at.y >= int(vLean.w + 0.5)) discard; } vec4 t = texelFetch(map, at, 0); if (t.a < 0.5) discard; vec3 c = min(t.rgb * by * (t.a < 0.95 ? vec3(1.0) : mix(vec3(1.0), lift, stepped(vLit))), vec3(1.0)); gl_FragColor = vec4(mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)), t.a < 0.95 ? ${RASTER.spriteAlpha.toFixed(2)} : vMark); }`;
const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };

/* Pictures packed on one sheet: { tex, at: [[x, y, w, h, ax, ay]] in the order given } */
function packed(pics, W) {
  const order = pics.map((_, i) => i).sort((a, b) => pics[b].h - pics[a].h), at = []; let x = 0, y = 0, row = 0;
  for (const i of order) { const p = pics[i]; if (x + p.w > W) { x = 0; y += row; row = 0; } at[i] = [x, y, p.w, p.h, p.ax, p.ay]; x += p.w; row = Math.max(row, p.h); }
  const H = 2 ** Math.ceil(Math.log2(Math.max(1, y + row))), all = new Uint32Array(W * H);
  pics.forEach((p, i) => { const [u, v] = at[i]; for (let j = 0; j < p.h; j++) all.set(p.px.subarray(j * p.w, (j + 1) * p.w), (v + j) * W + u); });
  const tex = new THREE.DataTexture(new Uint8Array(all.buffer), W, H, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { tex, at };
}

export function newSprites(renderer, scene) {
  const group = new THREE.Group(); group.visible = false; group.userData.kind = "sprites"; scene.add(group);
  const photos = newPhotos(renderer), res = { value: new THREE.Vector2(1, 1) }, white = new THREE.Color(1, 1, 1), by = { value: white.clone() };
  const material = (vertexShader, uniforms) => new THREE.ShaderMaterial({ uniforms: { res, by: { value: white }, lift: photos.lift, ...uniforms }, vertexShader, fragmentShader: FRAG, blending: THREE.NoBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; group.add(o); return o; };
  const fill = (g, name, n, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }, sent = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
  const flatMat = (tex, dim) => material(`attribute vec4 aAt, aRect, aFoot; attribute float aLean; ${LAY} void main() { vMark = ${(dim ? PICTURE.flatMark : PICTURE.treeMark).toFixed(2)}; lay(aAt.xyz, aAt.w, aRect, aFoot.xy, aFoot.z, 0.0, aLean); vLit = aFoot.w; }`, { map: { value: tex }, ...(dim ? { by } : {}) });
  /* ---- a list of pictures laid one by one: the vehicles', and the signs' ---- */
  const pile = (most, tex, dim) => {
    const g = QUAD(), A = [...["aAt", "aRect", "aFoot"].map((k) => fill(g, k, most, 4)), fill(g, "aLean", most, 1)], m = flatMat(tex, dim), o = mesh(g, m); let n = 0;
    return { mat: m, clear() { n = 0; }, add(x, y, z, pull, u, v, w, h, ax, ay, scale, lit = 0, lean = 0) { if (n >= most) return; const i = n * 4; A[0].array[i] = x; A[0].array[i + 1] = y; A[0].array[i + 2] = z; A[0].array[i + 3] = pull; A[1].array[i] = u; A[1].array[i + 1] = v; A[1].array[i + 2] = w; A[1].array[i + 3] = h; A[2].array[i] = ax; A[2].array[i + 1] = ay; A[2].array[i + 2] = scale; A[2].array[i + 3] = lit; A[3].array[n] = lean; n++; }, done() { g.instanceCount = n; o.visible = n > 0; if (n) for (const a of A) sent(a, n); return n; }, dispose() { g.dispose(); m.dispose(); } };
  };
  const cars = pile(420, photos.texture, true), boards = pile(64, null, false);

  /* ---- the vehicles ---- */
  const Ri = new THREE.Matrix4(), C = new THREE.Vector3(), Q = new THREE.Vector3(), I = new THREE.Matrix4(), I2 = new THREE.Matrix4(), I3 = new THREE.Matrix4(), leant = new THREE.Matrix4(), partsOf = new WeakMap(), kept = new WeakMap(), M = new THREE.Matrix4(), tint = new THREE.Color();
  let taken = 0, missing = 0, camera = null, tipped = false, focal = 1, far = 1e9, close = 1e9;
  /* a fused kind's shapes in the vehicle's own frame, at rest: its wheels as they are, its body where it sits on them, whatever way it leans now */
  const shapesOf = (f, B, R) => { let p = partsOf.get(f); if (!p) { const m = Ri.copy(R).invert().multiply(B).elements; p = [{ geo: f.body.geo, matrix: new THREE.Matrix4().makeTranslation(m[12], m[13], m[14]) }, ...(f.base ? [{ geo: f.base.geo, matrix: I }] : [])]; partsOf.set(f, p); } return p; };
  const albumOf = (f, hex) => { let a = kept.get(f); if (!a) kept.set(f, a = new Map()); let b = a.get(hex); if (!b) a.set(hex, b = new Map()); return b; };
  /* a flat picture shows the side that faces the eye, so it is lit as far as its lamps shine from there too */
  const seenBy = (lamp, e) => { const ax = lamp.x - e[12], az = lamp.y - e[14], bx = camera.position.x - e[12], bz = camera.position.z - e[14]; return (ax * bx + az * bz) / Math.max(0.01, Math.hypot(ax, az) * Math.hypot(bx, bz)); };
  /* How a vehicle lies across the picture on a banked bend, px up for each px to the right: the road's own fall under it along the picture, less the camera's lean. Under half a pixel over its width it is none (the shader's floor). */
  const leanOn = (e, roll) => { const c = camera.matrixWorld.elements, l = Math.hypot(c[0], c[2]) || 1, w = Math.hypot(e[8], e[10]) || 1; return -Math.tan(roll) * ((c[0] * e[8] + c[2] * e[10]) / (l * w)) - c[1] / l; };
  /* one vehicle: `R` its root's matrix; `was` what it was drawn as last, kept by the caller */
  const vehicle = (R, f, parts, paint, tail, blink, L, W, H, was, mine, steer = 0, lamp = null) => {   // `lamp`: the headlights on it (three/carlight.js)
    const e = R.elements; C.copy(camera.position).applyMatrix4(Ri.copy(R).invert()); const roll = Math.atan2(-e[9], e[5]);
    if (roll) { const c = Math.cos(roll), s = Math.sin(roll), y = C.y; C.y = y * c - C.z * s; C.z = y * s + C.z * c; }   // where the eye is, but for the vehicle's lean on a banked bend (game/bank.js): leaning turns nobody, and drawn turned a car seems to come across (Jay, 27 December); the lean itself is the picture's columns, below
    const flat = Math.hypot(C.x, C.z) || 1, d = -Q.set(e[12], e[13], e[14]).applyMatrix4(camera.matrixWorldInverse).z;
    if (d < -L || d > far) return false;
    if (!mine && flat < NEAR_BY.of * L + NEAR_BY.and + (was.near ? NEAR_BY.keep : 0)) { was.near = true; was.q = null; return standing(R, parts, paint, tail, blink, L, W, H, lamp); } was.near = false; const cx = C.x / flat, cz = C.z / flat, off = Math.min(0.34 * (Math.abs(cx) * L + Math.abs(cz) * W), flat * 0.4);
    Q.set(cx * off, 0, cz * off).applyMatrix4(R); const fx = Q.x, fy = Q.y, fz = Q.z, depth = -Q.applyMatrix4(camera.matrixWorldInverse).z; if (depth < 1.5) return false;
    if (Math.abs(Q.x) > depth * camera.userData.wide + L) return false;   // out of the picture, to a side
    const real = (focal / depth) * (close < far ? 0.3 + 0.7 * carShown(depth, close, far) : 1), raw = (Math.atan2(C.z, C.x) * 180) / Math.PI, up = (Math.atan2(C.y - 0.5, flat) * 180) / Math.PI; let az, el, s;
    if (mine) { const dev = (((raw % 360) + 360) % 360) - 180, k = Math.abs(dev) > POSE.az * POSE.most ? null : Math.max(-POSE.most, Math.min(POSE.most, held(poseOf(dev, -steer) / POSE.az, 1, was.pose))); was.pose = k; az = k == null ? Math.round(raw / TURN.near) * TURN.near : 180 + k * POSE.az; was.el = held(up / POSE.el, 1, was.el); el = was.el * POSE.el; s = Math.max(1, Math.round(real * W)) / W; }
    else { const step = real > NEAR ? TURN.near : TURN.az; if (was.step !== step) { was.step = step; was.az = null; } was.az = held(raw / step, 1, was.az != null && Math.abs(raw / step - was.az) > 180 / step ? null : was.az); az = was.az * step; was.el = held(up / TURN.el, 1, was.el); el = was.el * TURN.el; s = stepOf(real * W) / W; }
    az = ((az % 360) + 360) % 360; el = Math.max(1, Math.min(60, el));
    if (mine && Math.abs(az - 180) <= POSE.az * POSE.most) { const r = ((az - 180) * POSE.lean * Math.PI) / 180; leant.makeTranslation(0, 0.3, 0).multiply(I2.makeRotationX(r)).multiply(I3.makeTranslation(0, -0.3, 0)).multiply(parts[0].matrix); parts = [{ geo: parts[0].geo, matrix: leant }, ...parts.slice(1)]; }   // it leans out of the bend; a part of `az`, so of the picture's key
    const most = (PHOTO.most - 8) / ((Math.abs(cz) * L + Math.abs(cx) * W) * 1.25 + H * 0.5); let scale = 1; if (s > most) { scale = s / most; s = most; }   // too big for a square: blown up from the biggest that fits
    const album = albumOf(f, paint.getHex()), k = ((Math.round(az * 2) * 64 + Math.round(el)) * 4096 + Math.round(s * 24)) * 9 + tail * 3 + blink + 1; let q = photos.get(album, k);
    if (!q) {
      const old = was.q && was.q.map === was.album && was.q.key === was.k ? was.q : null;
      if (taken < BUDGET || (!old && taken < BUDGET * 5) || (mine && taken < BUDGET * 2)) { q = photos.take(album, k, parts, { paint, tail, blink, az, el, s, off, dist: focal / s, size: [L, W, H] }); if (q) taken++; }
      if (!q) { if (!old) { missing++; return false; } q = old; q.used = photos.frame; scale *= s / q.s; }
    }
    was.q = q; was.album = q.map; was.k = q.key;
    cars.add(fx, fy, fz, Math.min(1.2, depth * 0.1), q.u, q.v, q.w, q.h, q.ax, q.ay, scale, lamp ? lamp.k * Math.max(0, seenBy(lamp, e)) : 0, roll || tipped ? leanOn(e, roll) : 0); return true;
  };
  /* CLOSE BY, the model itself (photo.js near): its shapes, and its shadow flat on the road */
  const nearMat = photos.near(by), shadeMat = photos.shade(by), disc = new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2), stood = []; let up = 0;
  nearMat.uniforms.own = { value: new THREE.Matrix4() };
  const place = () => { const set = { shapes: [0, 1].map(() => { const o = mesh(disc, nearMat); o.matrixAutoUpdate = false; o.onBeforeRender = () => { const v = o.userData, u = nearMat.uniforms; if (!v.own) return; u.own.value.copy(v.own); u.paint.value.copy(v.of.paint); u.eyeDir.value.copy(v.of.eyeDir); u.eyeAt.value.copy(v.of.eyeAt); u.lit.value.copy(v.of.lit); u.H.value = v.of.H; u.lampAt.value.copy(v.of.lampAt); u.lampK.value = v.of.lampK; u.tall.value = tallOf(v.of.H); u.red.value = redness(v.of.paint); nearMat.uniformsNeedUpdate = true; }; return o; }), floor: mesh(disc, shadeMat), of: { paint: new THREE.Color(), eyeDir: new THREE.Vector3(), eyeAt: new THREE.Vector3(), lit: new THREE.Vector2(), H: 1, lampAt: new THREE.Vector3(), lampK: 0 } }; set.floor.matrixAutoUpdate = false; return set; };
  /* lit from where you look, not from where you are: its faces keep their tones the whole pass */
  const standing = (R, parts, paint, tail, blink, L, W, H, lamp) => {
    const v = (stood[up] ??= place()); up++; v.of.paint.copy(paint); v.of.eyeAt.copy(C); v.of.eyeDir.setFromMatrixColumn(camera.matrixWorld, 2).transformDirection(Ri); v.of.lit.set(tail, blink); v.of.H = H; v.of.lampK = lamp?.k ?? 0; if (lamp) v.of.lampAt.set(lamp.x, lamp.z, lamp.y).applyMatrix4(Ri);
    v.shapes.forEach((o, i) => { const p = parts[i]; o.visible = !!p; if (!p) return; o.geometry = p.geo; o.userData = { own: p.matrix, of: v.of }; o.matrix.multiplyMatrices(R, p.matrix); o.matrixWorld.copy(o.matrix); });
    v.floor.visible = true; v.floor.matrix.multiplyMatrices(R, I2.makeScale(L * 0.5, 1, W * 0.58)).multiply(I3.makeTranslation(0, 0.05, 0)); v.floor.matrixWorld.copy(v.floor.matrix); return true;
  };
  /* the other carriageway's cars (three/placelife.js), poured as one shape a kind with their colours in it: what is painted is what is near white there */
  const asParts = (g) => {
    if (!g.attributes.fCol) { const v = g.attributes.color, n = v.count, K = new Float32Array(n * 3); for (let i = 0; i < n; i++) K.set([0.5, 0, Math.min(v.getX(i), v.getY(i), v.getZ(i)) > 0.6 ? 1 : 0], i * 3); if (!g.attributes.normal) g.computeVertexNormals(); g.setAttribute("fCol", new THREE.BufferAttribute(Float32Array.from(v.array), 3)); g.setAttribute("fEmi", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("fKind", new THREE.BufferAttribute(K, 3)); g.computeBoundingBox(); }
    let p = partsOf.get(g); if (!p) partsOf.set(g, p = [{ geo: g, matrix: I }]); return p;
  };
  const passing = new Map();

  /* ---- the trees ---- */
  const tg = QUAD(), tAt = fill(tg, "aAt", MOST, 4), tAs = fill(tg, "aAs", MOST, 2), tMap = { value: null }, tTab = { value: null };
  const trees = mesh(tg, material(`attribute vec4 aAt; attribute vec2 aAs; uniform highp sampler2D tab; ${LAY}
void main() {   // aAt: where it stands and how tall, m; aAs: which kind, and whether it is drawn the other way round
  float d = -(viewMatrix * vec4(aAt.xyz, 1.0)).z, px = aAt.w * projectionMatrix[1][1] * res.y * 0.5 / max(d, 0.1), k = clamp(floor(log(px / ${TREE.tall.toFixed(1)}) / log(${TREE.shrink}) + 0.5), 0.0, ${(TREE.steps - 1).toFixed(1)});
  vec4 q = d < 1.5 || px < 1.2 ? vec4(0.0) : texelFetch(tab, ivec2(int(k), int(aAs.x + 0.5)), 0);
  vMark = ${PICTURE.treeMark.toFixed(2)}; lay(aAt.xyz, 0.0, q, vec2(q.z * 0.5, 1.0), px > ${(TREE.tall * 1.45).toFixed(1)} ? 2.0 : 1.0, aAs.y, 0.0);
}`, { map: tMap, tab: tTab }));
  const CELL = 120; let cells = [], list = null, lastPack = null, drawn = 0;
  const sort = (all) => { const by = new Map(); for (const t of all) { const i = Math.floor(t.x / CELL), j = Math.floor(t.y / CELL), k = i * 10007 + j; let c = by.get(k); if (!c) by.set(k, c = { x: (i + 0.5) * CELL, y: (j + 0.5) * CELL, list: [] }); c.list.push(t); } cells = [...by.values()]; };
  const pack = (x, y, dx, dy, spread, to) => {
    let n = 0; const A = tAt.array, B = tAs.array;
    for (const c of cells) {
      const vx = c.x - x, vy = c.y - y, d = Math.hypot(vx, vy); if (d > to + CELL || (d > CELL * 1.2 && (vx * dx + vy * dy) / d < spread - CELL / d)) continue; const { keep, wide } = thinned(d);
      for (const t of c.list) { if ((t.tint * 13.7) % 1 > keep || n >= MOST) continue; const px = t.x - x, py = t.y - y, l = px * dx + py * dy; if (l < -STEP) continue; const i = n * 4; A[i] = t.x; A[i + 1] = t.z; A[i + 2] = t.y; A[i + 3] = t.h * (1 + (wide - 1) * 0.5) * (t.wide > 1.4 ? 1.12 : 1); B[n * 2] = t.six ??= treeKind(t); B[n * 2 + 1] = (t.tint * 31) % 1 > 0.5 ? 1 : 0; n++; void px; void py; }
    }
    tg.instanceCount = n; trees.visible = n > 0; if (n) { sent(tAt, n); sent(tAs, n); } drawn = n;
  };

  /* ---- the signs ---- */
  let signs = [], meshes = [], signKey = null, world0 = null, artKey = "", job = null;
  const readSigns = (world) => {
    signs = []; meshes = []; const all = new Map(), pics = [];
    world.group.traverse((o) => { const q = o.userData?.panel; if (q || o.userData?.kind === "big-sign-back") meshes.push(o); if (!q) return; const id = JSON.stringify([q.lines, q.pay ?? null]); if (!all.has(id)) { all.set(id, pics.length); for (let k = 0; k < SIGN_SIZES; k++) pics.push(paintSign(q, k)); } signs.push({ ...q, first: all.get(id) }); });
    for (const s of signs) if (s.over) s.beside = signs.find((q) => q.side && !q.over && q.at[0] === s.at[0] && q.at[2] === s.at[2]); boards.mat.uniforms.map.value?.dispose(); boards.mat.uniforms.map.value = null; if (!pics.length) return; const p = packed(pics, 512); boards.mat.uniforms.map.value = p.tex; signKey = p.at;
  };

  /* every tree at every size, for a look, one at a time (layers.js some) */
  function* planted(key) {
    const season = String(key).split("|")[1] ?? "summer", pics = []; for (let v = 0; v < TREE_KINDS.length; v++) for (let k = 0; k < TREE.steps; k++) { pics.push(paintTree(v, treeSize(k), season, key)); yield; }
    const p = packed(pics, 1024), T = new Float32Array(TREE.steps * TREE_KINDS.length * 4); p.at.forEach(([u, v, w, h], i) => T.set([u, v, w, h], i * 4));
    const t = new THREE.DataTexture(T, TREE.steps, TREE_KINDS.length, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return { p, t };
  }

  const FWD = new THREE.Vector3();
  const api = {
    group, photos, counts: { cars: 0, near: 0, trees: 0, signs: 0, taken: 0, missing: 0 },
    /* The look's colours for `key` (sixteenLook's): the trees are painted again for another hour, season or weather, and the vehicles' pictures start afresh. */
    dress(key) {
      photos.begin(key, sixteenLook(key)); if (key === artKey) { job = null; return; }
      if (job?.key !== key) job = { key, work: planted(key) };
      const q = some(job.work, tMap.value ? PICTURE.paintMs : 1e9); if (!q.done) return; artKey = key; job = null; const { p, t } = q.value; tMap.value?.dispose(); tTab.value?.dispose(); tMap.value = p.tex; tTab.value = t;
    },
    /* One frame: through `cam` onto a picture nw by nh px; `actors` = [{ id, player }] and their built entries `byId` (three/actors.js), the other carriageway's `oncoming` meshes, `all` the trees of the lap, `air` m to where the haze hides
       the land, `carFar` m to where it hides a vehicle (from `carNear` on; as it comes out of it, it grows to its size, as nightraster/far.js has it), `dim` what a tunnel makes of a vehicle's colours, `steer` the player's wheel, -1 to 1. */
    update({ cam, nw, nh, world, key, actors, byId, lit = null, oncoming, all, air, carNear = 1e6, carFar, dim = 1, steer = 0 }) {
      camera = cam; tipped = Math.abs(cam.matrixWorld.elements[1]) > 1e-6; focal = (cam.projectionMatrix.elements[5] * nh) / 2; cam.userData.wide = 1.15 / cam.projectionMatrix.elements[0]; far = carFar; close = carNear; res.value.set(nw, nh); by.value.setScalar(dim); taken = missing = 0;
      if (world !== world0) { world0 = world; readSigns(world); }
      api.dress(key); cars.clear(); up = 0;
      for (const a of actors) { const e = byId.get(a.id); if (e?.fleet && e.show) vehicle(e.root.matrixWorld, e.fleet, shapesOf(e.fleet, e.body.matrixWorld, e.root.matrixWorld), e.show.colour, e.show.tail, e.show.blink, e.L ?? 4.5, e.W ?? 1.85, e.H ?? 1.4, e.six ??= {}, !!a.player, a.wrecked ? 0 : steer, lit?.get(a.id) ?? null); }
      for (const o of oncoming) { const p = asParts(o.geometry), b = o.geometry.boundingBox; let mine = passing.get(o); if (!mine) passing.set(o, mine = []); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); o.getColorAt(i, tint); vehicle(M, o.geometry, p, tint, 0, 0, b.max.x - b.min.x, b.max.z - b.min.z, b.max.y, mine[i] ??= {}, false); } }
      for (let i = up; i < stood.length; i++) { stood[i].floor.visible = false; for (const o of stood[i].shapes) o.visible = false; }
      api.counts.near = up; api.counts.cars = cars.done(); api.counts.taken = taken; api.counts.missing = missing;
      /* the trees in view, made again as the camera moves */
      if (all !== list) { list = all; sort(all ?? []); lastPack = null; }
      cam.getWorldDirection(FWD); const l = Math.hypot(FWD.x, FWD.z) || 1, dx = FWD.x / l, dy = FWD.z / l, x = cam.position.x, y = cam.position.z, a = Math.atan2(dy, dx), to = Math.min(TREES_TO, air * 0.85);
      if (!lastPack || Math.hypot(lastPack.x - x, lastPack.y - y) > STEP || Math.abs(Math.atan2(Math.sin(a - lastPack.a), Math.cos(a - lastPack.a))) > SWING || Math.abs(lastPack.to - to) > 100) { lastPack = { x, y, a, to }; pack(x, y, dx, dy, Math.cos(Math.min(1.5, Math.atan(1 / cam.projectionMatrix.elements[0]) + SWING + 0.05)), to); }
      api.counts.trees = drawn;
      /* the signs, each at the size its distance gives it: near, every word, and the letters stay the same height however the board shrinks behind them */
      boards.clear(); const reach = Math.sqrt(focal / 244);
      if (signKey) for (const s of signs) {
        Q.set(...s.at).applyMatrix4(cam.matrixWorldInverse); const d = -Q.z, k = SIGN.at.findIndex((m) => d < m * reach); if (d < 2 || k < 0 || Math.abs(Q.x) > d * cam.userData.wide + 14) continue;
        const [u, v, w, h, ax, ay] = signKey[s.first + k], B = s.over ? signKey[(s.beside ?? s).first + k] : null; /* B: the board it stands beside, or over */ boards.add(s.at[0], s.at[1], s.at[2], Math.min(1.5, d * 0.1), u, v, w, h, s.side ? w - 3 + (B && nw > nh ? B[2] - 2 : 0) : ax, ay - (B && nw <= nh ? B[3] - 1 : 0), 1);
      }
      api.counts.signs = boards.done();
      return api.counts;
    },
    signMeshes: () => meshes,
    dispose() { scene.remove(group); photos.dispose(); nearMat.dispose(); shadeMat.dispose(); disc.dispose(); cars.dispose(); boards.mat.uniforms.map.value?.dispose(); boards.dispose(); tg.dispose(); trees.material.dispose(); tMap.value?.dispose(); tTab.value?.dispose(); },
  };
  return api;
}
