/* =====================================================================
   THE FLEET: every vehicle's parts drawn in a few calls (phone speed; Jay, 23 December 2026: "Start 1", cut the drawing work per car). DRAWING ONLY, and the picture is the one actors.js always made.

   A car built by actors.js is 13 to 20 separate things to draw (its paint, glass, tyres, trim, lamps, indicators and shadow boxes) and up to nine glows, so twenty cars in view were some 300 of a
   frame's 400 draw calls [M: a run at wave 11, seed 7, 23 December], and a phone pays for calls more than for triangles. Here each KIND of vehicle is fused once: actors.js builds it as it always has, its
   parts are poured into one geometry in which every vertex carries its own part's colour, roughness, metalness and glow, and every vehicle of that kind is then one instance of it. The light is three's own
   standard material, given those numbers per vertex in place of per material, so a pixel comes out as it did.
     - What changes from car to car is per instance: where it is, its paint, its tail lamps (off, running, braking) and its indicators.
     - Its glows are one mesh of camera-facing squares (as three's sprites are), its brake pools one of quads, the shadow boxes one of boxes.
     - A wreck is fused again as it broke, for itself alone; each piece thrown off it is an instance too.
   Kept as actors.js builds them: people, the ghost of the best run, and any vehicle with a part this cannot carry (a picture on it, a see-through part, a shadow that is not a box).
   Only the stage asks for a fleet, and only with a real WebGL2 renderer; the checks in Node, and the showroom, see actors.js's own meshes as before.
   ===================================================================== */
import * as THREE from "three";
import { bigRig, LIVERIES } from "./bigrig.js";
import { ADD_LIGHT } from "./kit.js";
import { hazed, CAR_HAZE, AFTER } from "./farland.js";
import { U as GLOSS, COAT, glossed } from "./gloss.js";
import { MATTE } from "./bloom.js";
import { wornCars } from "./wear.js";
import { RICH } from "./rich.js";
import { PAPER, CARD } from "../paper/switch.js";
import { PICTURE as PAPER_PICTURE } from "../paper/palette.js";
import { SHADE, SHADE_VERT, SHADE_GLSL, shadeBox, freshShades, patchMaterial, pack, CABIN_GLSL } from "./carshade.js";

const FIXED = 0, PAINT = 1, TAIL = 2, LEFT = 3, RIGHT = 4;   // what a vertex takes from its instance
const M = new THREE.Matrix4(), INV = new THREE.Matrix4(), N3 = new THREE.Matrix3(), P = new THREE.Vector3(), S = new THREE.Sphere();

/* The light of other cars' headlights on a vehicle: its colour, its most, and what is left of it so high over the lamps (from, to, m): a dipped beam is cut off above [invented, for Jay] */
export const LIT_BY = { colour: "1.0, 0.93, 0.76", most: 0.62, high: 0.4, up: "0.5, 2.2, vBeam.w" };

/* three's standard material, its colour, roughness, metalness and glow read from the vertex (flat: a part's number is one number, never blended into the next part's). */
function fusedMaterial(side, lamps) {
  const m = new THREE.MeshStandardMaterial({ side });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lamps, GLOSS, RICH, SHADE, PAPER);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec4 fSpan; uniform float uPaper, uBeat; varying float vUpP; varying vec2 vAt;
attribute vec3 fCol; attribute vec3 fEmi; attribute vec3 fKind; attribute vec3 iPaint; attribute vec2 iLamp; attribute vec4 iBeam;
uniform float uRich; uniform vec3 tailCol[3]; uniform vec3 tailEmi[3]; uniform vec3 blinkCol[2]; uniform vec3 blinkEmi[2];
flat varying vec3 vFCol; flat varying vec3 vFEmi; flat varying vec2 vFRM; flat varying float vFCoat; varying vec4 vBeam; flat varying float vBeamK, vLens; ${SHADE_VERT.head}`)
      .replace("#include <project_vertex>", `#include <project_vertex>
vBeam = vec4((viewMatrix * vec4(iBeam.xyz, 1.0)).xyz - mvPosition.xyz, (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y - iBeam.y); vBeamK = iBeam.w;   // to the headlights that shine on it (carlight.js), and how far over them
`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
${SHADE_VERT.body}
if (aoAt.w < -2.5 && uRich + uPaper > 0.5) transformed = aoIn.xyz;
vUpP = normal.y; vAt = transformed.zy;
if (uPaper > 0.5 && fSpan.y > fSpan.x) {   // THE PAPER LOOK: a card standing at the end that is nearer the eye, that hops and leans to the beat
  vec3 off = cameraPosition - instanceMatrix[3].xyz; vec2 eye = vec2(dot(off, instanceMatrix[0].xyz), dot(off, instanceMatrix[2].xyz)); bool longOne = fSpan.y - fSpan.x > ${CARD.LONG.toFixed(1)};
  float by = atan(max(0.0, max(fSpan.z - eye.y, eye.y - fSpan.w)), max(0.0, max(fSpan.x - eye.x, eye.x - fSpan.y)) + 0.01) / 1.5708, out1 = smoothstep(longOne ? ${CARD.long[0].toFixed(2)} : ${CARD.side[0].toFixed(2)}, longOne ? ${CARD.long[1].toFixed(2)} : ${CARD.side[1].toFixed(2)}, by);
  float atX = eye.x < 0.5 * (fSpan.x + fSpan.y) ? fSpan.x : fSpan.y, atZ = eye.y < 0.5 * (fSpan.z + fSpan.w) ? fSpan.z : fSpan.w, b = 3.14159 * uBeat + fract(iPaint.r * 7.0 + iPaint.b * 3.0) * 3.14159, hop = abs(sin(b));
  transformed.x = atX + (transformed.x - atX) * mix(${CARD.thin.toFixed(3)}, 1.0, out1); if (!longOne) transformed.z = atZ + (transformed.z - atZ) * mix(1.0, ${CARD.thin.toFixed(3)}, smoothstep(0.5, 1.0, out1)); transformed.y *= 1.0 + ${CARD.hop.toFixed(3)} * hop; transformed.z += transformed.y * ${CARD.sway.toFixed(3)} * sin(b);
}
vFCol = fCol; vFEmi = fEmi; vFRM = fKind.xy;
int slot = int(fKind.z + 0.5);
vFCoat = slot == ${PAINT} ? ${COAT.paint.toFixed(2)} : fKind.x <= 0.2 ? ${COAT.glass.toFixed(2)} : 0.0;   // the clear coat (gloss.js coatOf): paint and glass
vLens = slot == ${TAIL} || slot == ${LEFT} || slot == ${RIGHT} ? 1.0 : 0.0;
if (slot == ${PAINT}) vFCol = iPaint;
else if (slot == ${TAIL}) { int k = int(iLamp.x + 0.5); vFCol = tailCol[k]; vFEmi = tailEmi[k]; }
else if (slot == ${LEFT}) { int k = iLamp.y < -0.5 ? 1 : 0; vFCol = blinkCol[k]; vFEmi = blinkEmi[k]; }
else if (slot == ${RIGHT}) { int k = iLamp.y > 0.5 ? 1 : 0; vFCol = blinkCol[k]; vFEmi = blinkEmi[k]; }`);
    s.fragmentShader = glossed(s.fragmentShader, "vFCoat")
      .replace("#include <common>", "#include <common>\nuniform float uPaper; varying float vUpP; varying vec2 vAt;\nflat varying vec3 vFCol; flat varying vec3 vFEmi; flat varying vec2 vFRM; flat varying float vFCoat; varying vec4 vBeam; flat varying float vBeamK, vLens;\n#define DEEP_SKY\nuniform float uSkyOver; uniform vec3 uSkyA, uSkyB; uniform sampler2D tSky;\n" + SHADE_GLSL + CABIN_GLSL)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
if (vBeamK > 0.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(${LIT_BY.colour}) * (vBeamK * ${LIT_BY.most.toFixed(2)} * max(dot(normal, normalize(vBeam.xyz)), 0.0) * mix(1.0, ${LIT_BY.high.toFixed(2)}, smoothstep(${LIT_BY.up})));`)
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = vFEmi;")
      .replace("#include <color_fragment>", `diffuseColor.rgb = vFCol;
if (uPaper > 0.5) {   // the paper look: flat, its own colour made louder, lit by no light but another car's lamps
  vec3 c = vFCol + vFEmi * 0.9; float l = dot(c, vec3(0.3, 0.55, 0.15)); if (vFRM.x <= 0.2 && vLens < 0.5 && abs(vFCoat - ${COAT.paint.toFixed(2)}) > 0.01) { float g = fract((vAt.x + vAt.y) * 0.9 + 0.2); c = g < 0.20 || (g > 0.27 && g < 0.33) ? vec3(0.42, 0.78, 0.95) : vec3(0.05, 0.11, 0.34); }
  else { if (abs(vFCoat - ${COAT.paint.toFixed(2)}) < 0.01) { float m = max(c.r, max(c.g, c.b)); if (m > 0.035) c *= mix(1.0, max(1.0, 0.85 / m), 0.72); l = dot(c, vec3(0.3, 0.55, 0.15)); } c = max(vec3(0.0), mix(vec3(l), c, 1.45)) * (vUpP > 0.55 ? 1.25 : vUpP < -0.35 ? 0.5 : 1.0) + vec3(0.015, 0.004, 0.03); }
  if (vAoIn.w < -1.5) { vec2 q = abs(fract(vAo.xy * vec2(5.0, 1.0)) - 0.5); c = q.x < 0.30 && q.y < 0.24 && vAo.x > 0.04 && vAo.x < 0.96 ? vec3(0.03, 0.01, 0.10) : vec3(1.0); }
  if (vBeamK > 0.0) c *= 1.0 + 0.6 * vBeamK;
  gl_FragColor = vec4(min(c, vec3(1.0)), ${PAPER_PICTURE.carMark.toFixed(2)}); return;
}
if (uRich > 0.5) {   // the deep look: a plate's number, and a lamp made of ribs and cells
  if (vAoIn.w < -1.5) { float fw = length(fwidth(vAo.xy)), id = floor(vOwn * 9973.0), rim = step(0.03, vAo.x) * step(vAo.x, 0.97) * step(0.06, vAo.y) * step(vAo.y, 0.94); diffuseColor.rgb = mix(vec3(0.10, 0.16, 0.30), mix(vec3(0.74, 0.76, 0.77), vec3(0.05, 0.11, 0.33), mix(figures(vAo.xy, id), 0.22, smoothstep(0.04, 0.12, fw))), rim); }
  if (vLens > 0.5) { vec2 q = vBody.zy / vec2(0.034, 0.021), c = abs(fract(q) - 0.5); float f = 1.0 - smoothstep(0.2, 0.7, max(fwidth(q.x), fwidth(q.y))), k = mix(0.78, 0.50 + 0.75 * (1.0 - smoothstep(0.08, 0.46, length(c))), f); diffuseColor.rgb *= k; totalEmissiveRadiance *= 0.35 + 0.85 * k; }
}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vFRM.x;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vFRM.y;");
  };
  return hazed(m, "fleet", `(dot(vFEmi, vec3(1.0)) > 0.4 ? 1.0 : ${MATTE.toFixed(5)})`);   // in the traffic's own haze (farland.js)
}

/* The glows: three's sprite, instanced. A square facing the camera, `aSize` m across, at a point; its texture, its colour and its strength as the sprite's; added onto the picture. */
const GLOW_VERT = /* glsl */ `
attribute vec4 aAt; attribute vec4 aCol;
uniform vec2 uCar;
varying vec2 vUv; varying vec4 vCol;
void main() { vUv = uv; vCol = aCol; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); vCol.a *= 1.0 - smoothstep(mix(uCar.x, uCar.y, 0.6), uCar.y, -mv.z); mv.xy += position.xy * aAt.w; gl_Position = projectionMatrix * mv; }`;
const GLOW_FRAG = /* glsl */ `
#include <common>
uniform sampler2D map;
varying vec2 vUv; varying vec4 vCol;
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* Parts poured into one geometry: `parts` = [{ geo, matrix, col, emi, rough, metal, slot, side }]; the one-sided parts first, then the two-sided, each its own group (a side is a state of the draw, so it is
   the one thing that cannot be a vertex's). */
function pour(parts, box = null, to = null, span = null) {   // `box`: the shade in its folds (carshade.js), and `to`, from these parts' frame to the box's
  parts = [...parts.filter((p) => p.side === THREE.FrontSide), ...parts.filter((p) => p.side !== THREE.FrontSide)];
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.geo.attributes.position.count; ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), emi = new Float32Array(nv * 3), kind = new Float32Array(nv * 3), ao = new Float32Array(nv * 4), aoIn = new Float32Array(nv * 4), idx = new Uint32Array(ni);
  let v = 0, k = 0, twoSidedAt = -1;
  for (const p of parts) {
    if (p.side !== THREE.FrontSide && twoSidedAt < 0) twoSidedAt = k;
    const A = p.geo.attributes, n = A.position.count, flip = p.matrix.determinant() < 0;
    N3.getNormalMatrix(p.matrix);
    for (let i = 0; i < n; i++) {
      P.fromBufferAttribute(A.position, i).applyMatrix4(p.matrix).toArray(pos, (v + i) * 3);
      P.fromBufferAttribute(A.normal, i).applyMatrix3(N3).normalize().toArray(nor, (v + i) * 3);
      if (p.points) { col[(v + i) * 3] = p.col[0] * A.color.getX(i); col[(v + i) * 3 + 1] = p.col[1] * A.color.getY(i); col[(v + i) * 3 + 2] = p.col[2] * A.color.getZ(i); } else col.set(p.col, (v + i) * 3); emi.set(p.emi, (v + i) * 3); kind[(v + i) * 3] = p.rough; kind[(v + i) * 3 + 1] = p.metal; kind[(v + i) * 3 + 2] = p.slot;
    }
    const m = p.geo.index ? p.geo.index.count : n, at = (i) => v + (p.geo.index ? p.geo.index.getX(i) : i);
    for (let i = 0; i < m; i += 3) { idx[k++] = at(i); idx[k++] = at(flip ? i + 2 : i + 1); idx[k++] = at(flip ? i + 1 : i + 2); }   // a mirrored part's triangles turned back, as three turns the winding for a mirrored mesh
    v += n;
  }
  for (let i = 0; i < nv; i++) { if (!box) { ao[i * 4 + 3] = -1; continue; } P.fromArray(pos, i * 3); if (to) P.applyMatrix4(to); ao[i * 4] = (P.x - box.min[0]) * box.inv[0]; ao[i * 4 + 1] = (P.y - box.min[1]) * box.inv[1]; ao[i * 4 + 2] = (P.z - box.min[2]) * box.inv[2]; ao[i * 4 + 3] = box.slot; aoIn.set(box.inv, i * 4); aoIn[i * 4 + 3] = box.cabin ?? 0; }
  if (box && parts[0].hung) for (let j = 0; j < 4; j++) { ao[j * 4] = j === 1 || j === 2 ? 1 : 0; ao[j * 4 + 1] = j > 1 ? 1 : 0; ao[j * 4 + 3] = -3; for (let q = 0; q < 3; q++) { aoIn[j * 4 + q] = pos[j * 3 + q]; pos[j * 3 + q] = aoIn[q]; } }   // folded into one corner, so nothing else that reads these shapes (the small-picture looks' sprites) can see it; the vertex shader unfolds it
  if (box?.plate) { let i = 0; for (const p of parts) { const n = p.geo.attributes.position.count; if (p.slot === FIXED && p.rough > 0.2) for (let j = i; j < i + n; j++) { P.fromArray(pos, j * 3); if (to) P.applyMatrix4(to); const q = box.plate, u = (P.z - q[0]) / (q[1] - q[0]), w = (P.y - q[2]) / (q[3] - q[2]); if (nor[j * 3] < -0.7 && P.x < q[4] && u > -0.02 && u < 1.02 && w > -0.02 && w < 1.02) { ao[j * 4] = u; ao[j * 4 + 1] = w; ao[j * 4 + 3] = -2; } } i += n; } }
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(a, n);
  { const q = new Float32Array(nv * 4); if (span) for (let i = 0; i < nv; i++) q.set(span, i * 4); g.setAttribute("fSpan", F(q, 4)); }   // `span`: how far the whole vehicle reaches along it, in this geometry's own frame; none, it is no card (paper/switch.js)
  g.setAttribute("aoAt", F(ao, 4)); g.setAttribute("aoIn", F(aoIn, 4));
  g.setAttribute("position", F(pos, 3)); g.setAttribute("normal", F(nor, 3)); g.setAttribute("fCol", F(col, 3)); g.setAttribute("fEmi", F(emi, 3)); g.setAttribute("fKind", F(kind, 3));
  g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(idx) : idx, 1));
  const one = twoSidedAt < 0 ? ni : twoSidedAt;
  if (one > 0) g.addGroup(0, one, 0);
  if (ni > one) g.addGroup(one, ni - one, 1);
  g.computeBoundingSphere();
  return g;
}

/* What a swarm is drawn into the shadow map with. three has one such material for everything, instanced or not, and works its shader out again each time it goes from the one to the other: several times a picture. */
export const SHADE_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

/* Shapes alone, with no colours: what only casts a shadow, and the ghost, which is one tint all over. */
function plain(parts) {
  const pos = [];
  for (const { geo, matrix } of parts) {
    const A = geo.attributes.position, n = geo.index ? geo.index.count : A.count, flip = matrix.determinant() < 0;
    for (let i = 0; i < n; i += 3) for (const j of flip ? [0, 2, 1] : [0, 1, 2]) { P.fromBufferAttribute(A, geo.index ? geo.index.getX(i + j) : i + j).applyMatrix4(matrix); pos.push(P.x, P.y, P.z); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeBoundingSphere();
  return g;
}

export const SOFT = { size: 0.8, light: 0.7 };   // a lamp's painted glow where the bloom does the rest [invented, for Jay]
/* `use` is actors.js's own: { box, tail: [off, run, on], blink: [off, on], shadowOnly, pool: { geo, mat }, glow(kind) -> its sprite material }: the materials and shapes a part is recognised by. */
export function newFleet(parent, use) {
  const group = new THREE.Group(); group.userData.kind = "fleet"; parent.add(group); freshShades();
  const linear = (m) => m.color.clone(), lit = (m) => m.emissive.clone().multiplyScalar(m.emissiveIntensity);
  const lampU = { tailCol: { value: use.tail.map(linear) }, tailEmi: { value: use.tail.map(lit) }, blinkCol: { value: use.blink.map(linear) }, blinkEmi: { value: use.blink.map(lit) } };
  const mats = [fusedMaterial(THREE.FrontSide, lampU), fusedMaterial(THREE.DoubleSide, lampU)].map(wornCars);   // with the road's dirt on them (wear.js)
  const kinds = new Map(), live = new Set(), ids = new WeakMap();
  let nextId = 1;
  const idOf = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, nextId++); return ids.get(o); };
  const PV = new THREE.Matrix4(), at = new THREE.Vector3();
  let frusta = [], everywhere = true, reach = Infinity, glassAt = -1;

  /* ---- a mesh of instances that grows ---- */
  const swarm = (geo, mat, { cast = false, own = true } = {}) => {
    const s = { geo, n: 0, g: 0, cap: 0, mesh: null, paint: null, lamp: null, beam: null };   // `g`: how many of the `n` the mirror sees, which stand first
    s.grow = () => {
      const cap = Math.max(1, s.cap * 2), old = s.mesh, mesh = new THREE.InstancedMesh(geo, mat, cap);
      mesh.frustumCulled = false; mesh.castShadow = cast; if (cast) mesh.customDepthMaterial = SHADE_DEPTH; mesh.receiveShadow = own; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); mesh.renderOrder = old.renderOrder; group.remove(old); old.dispose(); }
      if (own) mesh.renderOrder = AFTER;
      if (own) for (const [k, name, w] of [["paint", "iPaint", 3], ["lamp", "iLamp", 2], ["beam", "iBeam", 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * w), w).setUsage(THREE.DynamicDrawUsage); if (s[k]) a.array.set(s[k].array); s[k] = a; geo.setAttribute(name, a); }
      s.mesh = mesh; s.cap = cap; group.add(mesh);
    };
    s.add = (m, colour, tail, blink, glass = false, by = null) => {
      if (s.n >= s.cap) s.grow();
      let k = s.n;
      if (glass) {   // what the mirror sees stands first, so its picture draws the first `g` alone: the one that stood there moves to the end
        if (s.g < s.n) { const M4 = s.mesh.instanceMatrix.array; M4.copyWithin(s.n * 16, s.g * 16, s.g * 16 + 16); if (own) { s.paint.array.copyWithin(s.n * 3, s.g * 3, s.g * 3 + 3); s.lamp.array.copyWithin(s.n * 2, s.g * 2, s.g * 2 + 2); s.beam.array.copyWithin(s.n * 4, s.g * 4, s.g * 4 + 4); } }
        k = s.g++;
      }
      m.toArray(s.mesh.instanceMatrix.array, k * 16);
      if (own) { const p = s.paint.array, l = s.lamp.array, i = k * 3; p[i] = colour.r; p[i + 1] = colour.g; p[i + 2] = colour.b; l[k * 2] = tail; l[k * 2 + 1] = blink; const b = s.beam.array, j = k * 4; if (by) { b[j] = by.x; b[j + 1] = by.z; b[j + 2] = by.y; b[j + 3] = by.k; } else b[j + 3] = 0; }
      s.n++;
    };
    s.done = () => {
      if (!s.mesh) return;
      s.mesh.count = s.n; s.mesh.visible = s.n > 0;
      if (s.n) { s.mesh.instanceMatrix.needsUpdate = true; if (own) s.paint.needsUpdate = s.lamp.needsUpdate = s.beam.needsUpdate = true; }
    };
    s.dispose = () => { if (s.mesh) { group.remove(s.mesh); s.mesh.dispose(); } if (geo !== use.box && geo !== use.pool.geo) geo.dispose(); };
    return s;
  };
  const shadows = swarm(use.box, use.shadowOnly, { cast: true, own: false }), pools = swarm(use.pool.geo, use.pool.mat, { own: false }), patches = swarm(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patchMaterial(), { own: false });   // `patches`: the dark under each car (carshade.js), in the deep look alone

  /* ---- the glows ---- */
  const GLOWS = 1024, glowGeo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  glowGeo.index = quad.index; glowGeo.setAttribute("position", quad.attributes.position); glowGeo.setAttribute("uv", quad.attributes.uv);
  const gAt = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(THREE.DynamicDrawUsage), gCol = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  glowGeo.setAttribute("aAt", gAt); glowGeo.setAttribute("aCol", gCol);
  const glowMesh = new THREE.Mesh(glowGeo, new THREE.ShaderMaterial({ uniforms: { map: { value: use.glow("head").map }, uCar: CAR_HAZE.uCar }, vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, ...ADD_LIGHT, depthWrite: false, fog: false }));
  glowMesh.frustumCulled = false; glowMesh.renderOrder = 3; group.add(glowMesh);
  let nGlow = 0;
  /* `api.lights` (a wet road's, wetlights.js): told of every lamp that is lit, where it is and which way it faces */
  const shines = (m, q, kind, way) => { const e = m.elements; at.set(q[0], q[1], q[2]).applyMatrix4(m); api.lights.add(kind, at.x, at.y, at.z, e[0] * way, e[2] * way); };
  /* `api.soft`: the picture's bright lights glow of themselves (bloom.js), so a lamp's painted glow shrinks to its core; at its full size over that, a tail lamp washed the whole back of the car out */
  const glow = (m, q, kind, size0) => {
    if (nGlow >= GLOWS || PAPER.uPaper.value > 0) return;   // no light spills off paper
    const soft = api.soft && kind !== "blink", size = soft ? size0 * SOFT.size : size0;
    const c = use.glow(kind), a = gAt.array, b = gCol.array, i = nGlow * 4;
    at.set(q[0], q[1], q[2]).applyMatrix4(m);
    a[i] = at.x; a[i + 1] = at.y; a[i + 2] = at.z; a[i + 3] = size;
    b[i] = c.color.r; b[i + 1] = c.color.g; b[i + 2] = c.color.b; b[i + 3] = c.opacity * (soft ? SOFT.light : 1);
    nGlow++;
  };

  /* ---- fusing ---- */
  /* A mesh as a part, or null where the fused material cannot carry it. */
  const partOf = (o, matrix, paint) => {
    const m = o.material;
    if (Array.isArray(m) || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.transparent || m.map || m.emissiveMap || m.normalMap || (m.vertexColors && !o.geometry.attributes.color) || m.flatShading || !o.geometry.attributes.normal) return null;
    const slot = use.tail.includes(m) ? TAIL : use.blink.includes(m) ? (o.userData.side > 0 ? RIGHT : LEFT) : paint.has(o) ? PAINT : FIXED, e = lit(m);
    return { geo: o.geometry, matrix, col: [m.color.r, m.color.g, m.color.b], emi: [e.r, e.g, e.b], rough: m.roughness, metal: m.metalness, slot, side: m.side, points: !!m.vertexColors };
  };
  const gather = (node, paint, skip = null) => {
    const parts = []; let ok = true;
    node.updateWorldMatrix(true, true);
    INV.copy(node.matrixWorld).invert();
    const base = INV.clone();
    const walk = (o) => {
      if (o === skip || !ok) return;
      if (o.isMesh && o.material !== use.shadowOnly && !o.userData.effect) { const p = partOf(o, new THREE.Matrix4().multiplyMatrices(base, o.matrixWorld), paint); if (p) parts.push(p); else ok = false; }
      for (const c of o.children) walk(c);
    };
    walk(node);
    return ok ? parts : null;
  };
  /* A vehicle as actors.js built it (`e`), fused: { body, base (its wheels, which do not lean with it), boxes (its shadow's), glows, pool }, or null. */
  const cornersOf = (parts, to) => { const out = []; for (const p of parts) { const A = p.geo.attributes.position, n = p.geo.index ? p.geo.index.count : A.count; for (let i = 0; i < n; i++) { P.fromBufferAttribute(A, p.geo.index ? p.geo.index.getX(i) : i).applyMatrix4(p.matrix); if (to) P.applyMatrix4(to); out.push(P.x, P.y, P.z); } } return out; };
  /* where the glass is, for what is seen through it; and where a plate hangs on the back: light, square to the road, a plate's size (carshade.js) */
  const cabinOf = (parts, to, box) => { const q = cornersOf(parts.filter((p) => p.rough <= 0.2 && p.slot === FIXED), to); if (!q.length) return 0; let a = Infinity, b = -Infinity, h = -Infinity; for (let i = 0; i < q.length; i += 3) { a = Math.min(a, q[i]); b = Math.max(b, q[i]); h = Math.max(h, q[i + 1]); } return b - a > 5 || b - a < 1 ? 0 : pack((a - box.min[0]) * box.inv[0], (b - box.min[0]) * box.inv[0], (h - box.min[1]) * box.inv[1]); };
  const plateOf = (parts, to, box) => {
    let best = null; const back = box.min[0] + 0.85;
    for (const p of parts) {
      if (p.slot !== FIXED || p.rough <= 0.2 || !p.geo.index) continue; const A = p.geo.attributes, I = p.geo.index;
      for (let i = 0; i < I.count; i += 3) { let a = Infinity, b = -Infinity, l = Infinity, h = -Infinity, x = -Infinity, n = Infinity; for (let j = 0; j < 3; j++) { P.fromBufferAttribute(A.position, I.getX(i + j)).applyMatrix4(p.matrix).applyMatrix4(to); a = Math.min(a, P.z); b = Math.max(b, P.z); l = Math.min(l, P.y); h = Math.max(h, P.y); x = Math.max(x, P.x); n = Math.min(n, P.x); } if (x < back && x - n < 0.1 && Math.abs(a + b) < 0.06 && l > 0.25 && h < 1.3 && b - a > 0.26 && b - a < 0.62 && h - l > 0.08 && h - l < 0.26 && (!best || (b - a) * (h - l) > (best[1] - best[0]) * (best[3] - best[2]))) best = [a, b, l, h, x + 0.02]; }
    }
    return best;
  };
  /* a vehicle with no plate of its own gets one where its back is flattest: two triangles, seen in the deep look alone (`aoAt` -3) */
  const hangPlate = (parts, to, box) => {
    const q = cornersOf(parts, to), W = 0.26, H = 0.075, xAt = (y, z) => { let m = Infinity; for (let i = 0; i < q.length; i += 9) { const ay = q[i + 1], az = q[i + 2], by = q[i + 4] - ay, bz = q[i + 5] - az, cy = q[i + 7] - ay, cz = q[i + 8] - az, D = by * cz - bz * cy; if (Math.abs(D) < 1e-7) continue; const u = ((y - ay) * cz - (z - az) * cy) / D, v = (by * (z - az) - bz * (y - ay)) / D; if (u < 0 || v < 0 || u + v > 1) continue; m = Math.min(m, q[i] + (q[i + 3] - q[i]) * u + (q[i + 6] - q[i]) * v); } return m; };
    let best = null; for (let y = 0.48; y < 0.96; y += 0.04) { const x = [[-H, -W], [-H, W], [H, W], [H, -W], [0, 0]].map(([dy, dz]) => xAt(y + dy, dz)), lo = Math.min(...x), cost = Math.max(...x) - lo + Math.max(0, lo - box.min[0] - 0.45) + 0.05 * Math.abs(y - 0.68); if (cost < 0.16 && (!best || cost < best.cost)) best = { cost, y, low: Math.min(x[0], x[1]), high: Math.min(x[2], x[3]) }; }
    if (!best) return null;
    const g = new THREE.BufferGeometry(), lo = best.low - 0.014, hi = best.high - 0.014, n = new THREE.Vector3(-2 * H, hi - lo, 0).normalize(); g.setAttribute("position", new THREE.Float32BufferAttribute([lo, best.y - H, -W, lo, best.y - H, W, hi, best.y + H, W, hi, best.y + H, -W], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    return { geo: g, matrix: new THREE.Matrix4().copy(to).invert(), col: [0.7, 0.72, 0.74], emi: [0, 0, 0], rough: 0.5, metal: 0, slot: FIXED, side: THREE.FrontSide, points: false, hung: true };
  };
  const fuse = (e, once = false) => {
    const paint = new Set(e.paintParts), boxes = [];
    const body = gather(e.body, paint), base = gather(e.root, paint, e.tilt);
    if (!body || !base || !body.length) return null;
    const shapes = [], toRoot = (e.root.updateWorldMatrix(true, true), new THREE.Matrix4().copy(e.root.matrixWorld).invert().multiply(e.body.matrixWorld)), box = shadeBox([...cornersOf(body, toRoot), ...cornersOf(base, null)], once); if (box) { box.cabin = cabinOf(body, toRoot, box); box.plate = plateOf(body, toRoot, box); if (!box.plate && (e.L ?? 4) < 9) { const q = hangPlate(body, toRoot, box); if (q) body.unshift(q); } }
    e.root.updateWorldMatrix(true, true); INV.copy(e.root.matrixWorld).invert();
    e.root.traverse((o) => { if (o.isMesh && o.material === use.shadowOnly) { const matrix = new THREE.Matrix4().multiplyMatrices(INV, o.matrixWorld); if (o.geometry === use.box) boxes.push(matrix); else shapes.push({ geo: o.geometry, matrix }); } });
    const ends = (() => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of [cornersOf(body, toRoot), cornersOf(base, null)]) for (let i = 0; i < q.length; i += 3) { a = Math.min(a, q[i]); b = Math.max(b, q[i]); c = Math.min(c, q[i + 2]); d = Math.max(d, q[i + 2]); } return [a, b, c, d]; })(), spanOf = (m) => ends.map((x, i) => x - (m ? m.elements[i < 2 ? 12 : 14] : 0));
    const spot = (g) => [...g.position.toArray(), g.userData.side ?? 0], L = e.lamps;
    return { body: swarm(pour(body, box, toRoot, spanOf(toRoot)), mats), base: base.length ? swarm(pour(base, box, null, spanOf(null)), mats, { cast: true }) : null, foot: box ? [(box.min[0] + 0.5 / box.inv[0]), (box.min[2] + 0.5 / box.inv[2]), 1 / box.inv[0] - 0.05, 1 / box.inv[2] - 0.05] : null, shade: shapes.length ? swarm(plain(shapes), use.shadowOnly, { cast: true, own: false }) : null, boxes, head: L.headGlow.map(spot), tail: L.tailGlow.map(spot), blink: L.blinkGlow.map(spot), pool: L.pool ? L.pool.position.toArray() : null };
  };
  const track = (f, piece = false) => { for (const s of [f.body, f.base, f.shade]) if (s) { s.whole = !piece; live.add(s); } return f; };
  const hullOf = ({ k, which }) => { const H = (k.hulls ??= []); if (H[which] === undefined) { const f = fuse(bigRig(k.proto, use, which)); H[which] = f ? track(f) : null; } return H[which]; };   // made the first time one is seen
  const forget = (f) => { for (const s of [f.body, f.base, f.shade]) if (s) { live.delete(s); s.dispose(); } };
  /* The three empties a fleet vehicle needs in the scene: actors.js poses them as it poses a whole car's, and the horn's answer hangs on the root. */
  const lightOf = (e, fused, own) => {
    const root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group();
    tilt.add(body); root.add(tilt); root.matrixWorldAutoUpdate = false;   // `add` below works its places out, once
    return { ...e, root, tilt, body, paintParts: [], look: null, lamps: { tail: [], blink: [], headGlow: [], tailGlow: [], blinkGlow: [], pool: null, cue: null }, fleet: fused, own };
  };

  const api = {
    group, kinds, lights: null, soft: false, materials: mats,
    /* The vehicle `a`, from its kind's fused parts: built by `build` (actors.js buildVehicle) the first time a kind is seen, and never again. Its own `build` where it cannot be fused. */
    vehicle(a, tpl, build) {
      const u = a.ups, key = `${a.kind ?? "car"}|${idOf(tpl)}|${a.length}|${a.width}|${a.height}|${a.shape}|${u ? `${u.engine}.${u.brakes}.${u.handling}` : ""}|${a.kind === "bus" && a.crashed ? a.colour : ""}|${a.stripe ?? ""}|${a.exhaust?.muffler ?? ""}|${a.police ?? ""}`;
      let k = kinds.get(key);
      if (!k) { const e = build(a), f = fuse(e); kinds.set(key, k = f ? { fused: track(f), L: e.L, W: e.W, H: e.H } : { fused: null }); if (!f) return e; else k.proto = { L: e.L, W: e.W, H: e.H, kind: e.kind, model: e.model, tpl: e.tpl }; }
      if (!k.fused) return build(a);
      const hull = k.proto.kind === "truck" && !k.proto.model ? { k, which: [...String(a.id ?? 0)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % LIVERIES.length } : null;   // the deep look has a truck of its own (bigrig.js)
      return lightOf({ ...k.proto, hull, shape: a.shape ?? null, tier: a.tier ?? 0, broken: false, colour: null }, k.fused, false);
    },
    /* The ghost of the best run, just built: every part of it is the same see-through tint (actors.js ghostLook), so the order they are drawn in is nothing and they are one shape, and its shadow's boxes, which show
       in the tint too, another. It never leans. */
    ghost(e) {
      const look = [], shade = [];
      e.root.updateMatrixWorld(true); INV.copy(e.root.matrixWorld).invert();
      e.root.traverse((o) => { if (o.isMesh && !o.userData.effect) (o.castShadow ? shade : look).push({ geo: o.geometry, matrix: new THREE.Matrix4().multiplyMatrices(INV, o.matrixWorld) }); });
      e.root.remove(...e.root.children);
      for (const [parts, cast] of [[look, false], [shade, true]]) if (parts.length) { const m = new THREE.Mesh(plain(parts)); m.castShadow = cast; e.root.add(m); }
      Object.assign(e, { paintParts: [], look: null, lamps: { tail: [], blink: [], headGlow: [], tailGlow: [], blinkGlow: [], pool: null, cue: null } });
      return e;
    },
    /* A wreck, as it stands after its parts came off: fused for itself alone. Answers false where it cannot be, and it is drawn as it was built. */
    wreck(e) {
      const f = fuse(e, true);
      if (!f) return false;
      const old = e.root, tilt = e.tilt, body = e.body;
      Object.assign(e, lightOf(e, track(f), true));
      for (const [to, from] of [[e.root, old], [e.tilt, tilt], [e.body, body]]) { to.position.copy(from.position); to.rotation.copy(from.rotation); }
      old.parent?.add(e.root); e.root.userData = old.userData; old.removeFromParent();
      return true;
    },
    /* A piece thrown off a car (`name` of the model `tpl`): its meshes give way to an instance of the piece. `paint` is its colour. Its own boxes are kept, so it bounces where it did (actors.js boundsOf). */
    piece(node, tpl, name, paint) {
      const key = `${idOf(tpl)}|${name}`; let k = kinds.get(key);
      const painted = new Set(); node.traverse((o) => { if (o.isMesh && o.material === paint) painted.add(o); });
      if (!k) { const parts = gather(node, painted); kinds.set(key, k = { fused: parts?.length ? track({ body: swarm(pour(parts), mats) }, true) : null }); }
      if (!k.fused) return node;
      const boxes = [];
      node.updateWorldMatrix(true, true); INV.copy(node.matrixWorld).invert();
      node.traverse((o) => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); boxes.push({ box: o.geometry.boundingBox, matrix: new THREE.Matrix4().multiplyMatrices(INV, o.matrixWorld) }); } });
      const bare = new THREE.Object3D();
      bare.position.copy(node.position); bare.quaternion.copy(node.quaternion); bare.scale.copy(node.scale);
      bare.userData = { boxes, fleet: k.fused, paint: paint.color, tail: 0 };
      return bare;
    },
    drop(e) { if (e?.own && e.fleet) { forget(e.fleet); e.fleet = null; } },
    /* One frame: the `cameras` it is drawn through (a mirror's as well as the driver's; none, everything is drawn) and the point the shadows are round. */
    begin(cameras, x = 0, y = 0, z = 0, shadowReach = Infinity, glass = null) {   // `glass`: the one of `cameras` that is the rear-view mirror's
      for (const s of live) s.n = s.g = 0;
      shadows.n = pools.n = patches.n = nGlow = 0; glassAt = glass ? cameras.indexOf(glass) : -1;
      everywhere = !cameras?.length; reach = shadowReach; api.at = [x, y, z];
      frusta = (cameras ?? []).map((c, i) => (frusta[i] ?? new THREE.Frustum()).setFromProjectionMatrix(PV.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)));
    },
    /* THE VEHICLES LEFT OUT of a picture that draws them its own way (sixteen/sprites.js), and put back after: the thrown pieces, the lamps' glows and the pools of their light stay. */
    without(on) {
      for (const k of live) if (k.whole && k.mesh) k.mesh.visible = !on && k.n > 0;
      if (shadows.mesh) shadows.mesh.visible = !on && shadows.n > 0;
    },
    /* THE MIRROR'S PICTURE draws only what is behind the car: `on` before it, off after (three/stage.js). */
    glass(on) {
      for (const s of live) if (s.mesh && s.n) { const n = !on ? s.n : s.mesh.castShadow && !s.paint ? 0 : s.g; s.mesh.count = n; s.mesh.visible = n > 0; }
      if (shadows.mesh) shadows.mesh.visible = !on && shadows.n > 0;   // boxes that only cast a shadow, and the shadows are the main picture's
    },
    mirrored(s, m) { return glassAt >= 0 && frusta[glassAt].intersectsSphere(S.copy(s.geo.boundingSphere).applyMatrix4(m)); },
    sees(s, m) { if (everywhere) return true; S.copy(s.geo.boundingSphere).applyMatrix4(m); return frusta.some((f) => f.intersectsSphere(S)); },
    /* A posed vehicle: `tail` 0 off, 1 running, 2 braking; `blink` -1 left, 0 none, 1 right; `sizes` its glows' (m); `lit` night or dusk. */
    add(e, { colour, tail, blink, lit: dark, tailSize, headSize, pulse, braking }, by = null) {   // `by`: the headlights on it (carlight.js)
      const plainOne = e.fleet, f = e.hull && RICH.uRich.value + PAPER.uPaper.value > 0 ? hullOf(e.hull) ?? plainOne : plainOne;
      e.root.updateMatrixWorld(true);
      const B = e.body.matrixWorld, R = e.root.matrixWorld, r = R.elements;
      if (api.sees(f.body, B)) f.body.add(B, colour, tail, blink, api.mirrored(f.body, B), by);
      const near = Math.abs(r[12] - api.at[0]) <= reach && Math.abs(r[14] - api.at[2]) <= reach;
      if (f.base && (near || api.sees(f.base, R))) f.base.add(R, colour, tail, blink, api.mirrored(f.base, R), by);
      if (RICH.uRich.value + PAPER.uPaper.value > 0 && f.foot && api.sees(f.body, B)) patches.add(M.makeScale(f.foot[2], 1, f.foot[3]).setPosition(f.foot[0], 0.035, f.foot[1]).premultiply(R));
      if (near && f.shade) f.shade.add(R);
      if (near) for (const b of f.boxes) shadows.add(M.multiplyMatrices(R, b));
      if (dark) {
        for (const q of plainOne.tail) glow(B, q, braking ? "tailBrake" : "tailRun", tailSize);
        for (const q of plainOne.head) glow(B, q, "head", headSize);
        if (braking && plainOne.pool && !(PAPER.uPaper.value > 0)) pools.add(M.makeTranslation(plainOne.pool[0], plainOne.pool[1], plainOne.pool[2]).premultiply(R));
      }
      if (blink) for (const q of plainOne.blink) if (q[3] === blink) glow(B, q, "blink", pulse);
      if (api.lights?.open) {
        if (dark || braking) for (const q of plainOne.tail) shines(B, q, braking ? "brake" : "tail", -1);
        if (dark) for (const q of plainOne.head) shines(B, q, "head", 1);
        if (blink) for (const q of plainOne.blink) if (q[3] === blink) shines(B, q, "blink", Math.sign(q[0]) || -1);
      }
    },
    /* A thrown piece where it lies. */
    addPiece(o) { const u = o.userData; if (!u.fleet) return; o.updateMatrixWorld(); if (api.sees(u.fleet.body, o.matrixWorld)) u.fleet.body.add(o.matrixWorld, u.paint, u.tail, 0, api.mirrored(u.fleet.body, o.matrixWorld)); },
    end() {
      for (const s of live) s.done();
      shadows.done(); pools.done(); patches.done(); if (patches.mesh) patches.mesh.renderOrder = -1;
      if (pools.mesh) pools.mesh.renderOrder = 1;
      glowGeo.instanceCount = nGlow; glowMesh.visible = nGlow > 0;
      if (nGlow) for (const a of [gAt, gCol]) { a.clearUpdateRanges(); a.addUpdateRange(0, nGlow * 4); a.needsUpdate = true; }
    },
    dispose() { for (const s of [...live, shadows, pools, patches]) s.dispose(); live.clear(); kinds.clear(); glowGeo.dispose(); glowMesh.material.dispose(); parent.remove(group); },
  };
  return api;
}
