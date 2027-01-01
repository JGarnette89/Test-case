/* =====================================================================
   THE HEADLIGHT BEAMS ON THE ROAD, IN 3D (slice 35; Jay, 9 December: "projected beams lighting up the road ahead"). Drawing only. A mesh lying on the road surface, additive, as the lamp pools are (lamps.js): NO three.js light, the
   phone cannot afford one. The shape is beam.js's own: `beamsOf` (the reach from the speed, the route's bend, the heading off the route) and `litPolygon` (the other vehicles' full footprints cast the beam's shadows), so there is ONE
   implementation of the beam and the 2D overlay and this mesh cannot disagree (CLAUDE.md item 2); the 2D look keeps the overlay and the 3D looks use this.
   BRIGHTNESS [invented, for Jay]: SOFT, since Jay's play of 16 December ("they need to be softer, they are very segmented looking"). It used to start at full strength in a hard line at the nose, keep a third of it at the edges
   and then stop dead, and the shadows were cut out of it cell by cell, so a beam read as a flat slab with stepped edges. Now it rises over the first IN_M metres from the lamps, falls smoothly to nothing at the reach (no slope
   left at the tip, so the end draws no line), and fades to nothing at both sides across a wider wedge; brighter on the centre line than at the edges, scaled by daynight.js BEAM_STRENGTH (night 1, dusk 0.5, day none).
   Every beam is scaled by the same number, so none singles anybody out (GAME.md rule 1).
   THE MESH is a grid, a row every beam.js STEP_M along the centre line and COLS across. A vertex in another vehicle's shadow (outside beam.js litPolygon) carries no light, and the light between a lit and an unlit vertex is
   blended across the cell, so a shadow's edge is a soft ramp one cell wide rather than a step; a cell with no lit corner is left out. One mesh per vehicle within DRAW_M of the camera, kept and reused; the buffers are
   allocated once, at their largest.
   ===================================================================== */
import * as THREE from "three";
import { ADD_LIGHT } from "./kit.js";
import { RICH, TILE } from "./rich.js";
import { beamsOf, footprints, litPolygon } from "../beam.js";
import { inPolygon, insideOf } from "../highway.js";

export const COLS = 13;            // vertices across the beam: enough that the fade to the sides draws no creases (7 drew six flat facets) [instrument]
export const MAX_ROWS = 101;       // rows: 2 m apart, so 200 m of reach, past the fastest car's 2 s [instrument: beam.js BEAM_S x the Hyper's 94 m/s is 189 m]
export const HALF_NEAR = 1.3, HALF_FAR = 3.2;   // m: the wedge's half widths at the nose and at the tip, out to where the light has faded to nothing; wider than beam.js drawBeams' (1.0, 2.4) because the edge is now dark [invented, for Jay]
export const PEAK = 0.32;          // additive intensity of the centre line at its brightest, at night's strength; was 0.5, which washed the road out to near white in the Night Raster look [invented, for Jay]
export const IN_M = 10;            // m: the light rises from nothing at the lamps to its brightest over this, or over a third of a shorter beam; mostly under the car's own nose in the chase camera [invented, for Jay]
/* The brightness at `d` metres along a beam of `run` metres and `s` across it (-1 one edge, 0 the centre line, 1 the other), as a share of PEAK. Rises smoothly over IN_M, falls smoothly to 0 at the tip (1 - smoothstep), and
   across, (1 - s^2)^2: 1 on the centre line, 0 at the edge with no slope there. */
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const glowAt = (d, run, s) => ease(d / Math.min(IN_M, run / 3)) * (1 - ease(run > 0 ? d / run : 1)) * (1 - s * s) ** 2;
export const DRAW_M = 160;         // m: beams are built for vehicles this near the camera only [invented, for Jay: the haze hides what is beyond]
export const LIFT = 0.05;          // m above the road surface, against z-fighting (world.js lays its own layers 0.012 and 0.024 above the road) [instrument]
const WARM = [1, 0.925, 0.69];     // the 2D beam's own rgb (255, 236, 176)

const MAT = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, ...ADD_LIGHT, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
/* in the deep look (rich.js) the light falls on the pavement's own stones, so they show in it */
MAT.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, { uRich: RICH.uRich, tAsph: RICH.tAsph });
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xz;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt; uniform float uRich; uniform sampler2D tAsph;").replace("#include <color_fragment>", `#include <color_fragment>\nif (uRich > 0.5) { float a = texture2D(tAsph, vAt / ${TILE.asph.toFixed(2)}).b, b = texture2D(tAsph, vAt.yx / ${(TILE.asph * 5.3).toFixed(2)} + 0.3).b; diffuseColor.rgb *= (0.15 + 1.65 * a) * (0.5 + 1.05 * b); }`);
};
/* The light's own colour, times `c` (per channel; null for as it is): the 16-bit look divides the hour's colour out of the ground, and so out of what lies on it. */
export const tintBeams = (c) => { if (c) MAT.color.setRGB(...c); else MAT.color.setRGB(1, 1, 1); };

function newMesh() {
  const g = new THREE.BufferGeometry(), n = MAX_ROWS * COLS;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array((MAX_ROWS - 1) * (COLS - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage));
  g.setDrawRange(0, 0);
  const m = new THREE.Mesh(g, MAT);
  m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2; m.visible = false;
  m.userData.lit = new Uint8Array(n);
  return m;
}

export function newBeams(parent) {
  const group = new THREE.Group();
  group.userData.kind = "beams";
  parent.add(group);
  return { group, meshes: [], byId: new Map(), shown: 0, list: [], lift: null };   // `lift` (x, y): what a banked bend adds to the road's height (game/bank.js), or null where the lap is level; `list`: this frame's beams and what cuts them, for the vehicles they land on (carlight.js)
}

/* One frame's beams. `world` is the sim's, `poses` the drawn poses of EVERY vehicle (they all cast shadows), `strength` BEAM_STRENGTH's, `cam` { x, y } the camera's place on the ground, `reach` the distance within which a beam is
   built, `only` the ids drawn (a hidden vehicle throws no light but still casts a shadow). Returns the number of beams shown. */
/* `eyes` (the stage, on a phone): the cameras; a beam whose road is outside all their pictures is not filled. */
export function updateBeams(B, world, poses, strength, cam, reach = DRAW_M, only = null, eyes = null) {
  B.byId.clear(); B.list.length = 0;
  if (eyes) FR = eyes.map((c) => new THREE.Frustum().setFromProjectionMatrix(PV.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)));
  let used = 0;
  if (strength > 0) {
    const near = poses.filter((p) => !p.ped && (!only || only.has(p.id)) && Math.hypot(p.x - cam.x, p.y - cam.y) <= reach), fps = footprints(poses);
    for (const b of beamsOf(world, near)) {
      if (eyes && !inPicture(b, B.lift)) continue;
      const poly = litPolygon(b, fps); B.list.push({ beam: b, poly });
      let m = B.meshes[used];
      if (!m) { m = newMesh(); B.group.add(m); B.meshes.push(m); }
      fill(m, b, poly, strength, B.lift);
      B.byId.set(b.id, m); used++;
    }
  }
  for (let i = 0; i < B.meshes.length; i++) B.meshes[i].visible = i < used && B.meshes[i].geometry.drawRange.count > 0;
  B.shown = used;
  return used;
}

let FR = [];
const PV = new THREE.Matrix4(), BALL = new THREE.Sphere();
/* Could any of the beam show? A ball round its centre line, HALF_FAR and a little to spare. */
function inPicture(b, lift) {
  const pts = b.pts, m = pts[pts.length >> 1];
  let r = 0;
  for (const q of pts) r = Math.max(r, (q.x - m.x) ** 2 + (q.y - m.y) ** 2 + (q.z - m.z) ** 2);
  BALL.center.set(m.x, m.z + (lift ? lift(m.x, m.y) : 0), m.y); BALL.radius = Math.sqrt(r) + HALF_FAR + 1;
  return FR.some((f) => f.intersectsSphere(BALL));
}

/* ALL THE BEAMS AS ONE MESH (phone speed): each beam's own vertices and triangles, as `fill` left them, one after another in one buffer, so the lot is one draw and only what is used is sent to the GPU. They are added onto the
   picture, so the order they are drawn in is nothing. The beams' own meshes come out of the scene (they stay in B.meshes, filled as ever). */
export function packBeams(B) {
  let nv = 0, ni = 0;
  for (const m of B.meshes) { if (m.parent) B.group.remove(m); if (m.visible) { nv += m.userData.rows * COLS; ni += m.geometry.drawRange.count; } }
  let P = B.pack;
  if (!P || P.nv < nv || P.ni < ni) {
    if (P) { B.group.remove(P.mesh); P.mesh.geometry.dispose(); }
    const cv = Math.max(4096, Math.ceil(nv * 1.5)), ci = Math.max(24576, Math.ceil(ni * 1.5)), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(cv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(ci), 1).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(g, MAT); mesh.frustumCulled = false; mesh.renderOrder = 2;
    P = B.pack = { mesh, nv: cv, ni: ci }; B.group.add(mesh);
  }
  const g = P.mesh.geometry, pos = g.attributes.position, col = g.attributes.color, ix = g.index;
  let v = 0, k = 0;
  for (const m of B.meshes) {
    if (!m.visible) continue;
    const q = m.geometry, n = m.userData.rows * COLS, c = q.drawRange.count, from = q.index.array;
    pos.array.set(q.attributes.position.array.subarray(0, n * 3), v * 3); col.array.set(q.attributes.color.array.subarray(0, n * 3), v * 3);
    for (let i = 0; i < c; i++) ix.array[k + i] = from[i] + v;
    v += n; k += c;
  }
  P.mesh.visible = k > 0; g.setDrawRange(0, k);
  if (k) { for (const [a, n] of [[pos, v * 3], [col, v * 3], [ix, k]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } }
  return P.mesh;
}

/* A row's share of glowAt and a column's: glowAt is their product, so it is worked out once a row and not once a vertex. */
const along = (d, run) => ease(d / Math.min(IN_M, run / 3)) * (1 - ease(run > 0 ? d / run : 1));
/* How far round the lamp (squared) the lit polygon runs clear: nearer than its nearest side every point is lit, so only what is beyond is asked of inPolygon. 0 where the lamp itself is not inside. */
function clearOf(poly, o) {
  if (!inPolygon(poly, o)) return 0;
  let r = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], dx = poly[i].x - a.x, dy = poly[i].y - a.y, l = dx * dx + dy * dy, t = l > 0 ? Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / l)) : 0;
    r = Math.min(r, (a.x + dx * t - o.x) ** 2 + (a.y + dy * t - o.y) ** 2);
  }
  return r * 0.999;
}
const ACROSS = Array.from({ length: COLS }, (_, c) => (1 - ((c / (COLS - 1)) * 2 - 1) ** 2) ** 2);
function fill(m, beam, poly, strength, lift = null) {
  const g = m.geometry, P = g.attributes.position.array, C = g.attributes.color.array, ix = g.index.array, lit = m.userData.lit, pts = beam.pts, rows = Math.min(pts.length, MAX_ROWS), n = Math.max(1, rows - 1);
  const clear = poly ? clearOf(poly, beam.nose) : 0, nx = beam.nose.x, ny = beam.nose.y; let inside = null;
  const run = beam.run ?? Math.hypot(pts[rows - 1].x - pts[0].x, pts[rows - 1].y - pts[0].y);
  for (let i = 0; i < rows; i++) {
    const q = pts[i], u = i / n, half = HALF_NEAR + (HALF_FAR - HALF_NEAR) * u, sn = Math.sin(q.h), cs = Math.cos(q.h), row = along(u * run, run);
    const zl = lift ? lift(q.x + sn * half, q.y - cs * half) : 0, zr = lift ? lift(q.x - sn * half, q.y + cs * half) : 0;   // the road's tilt under the row's two ends, and straight across between them
    for (let c = 0; c < COLS; c++) {
      const s = (c / (COLS - 1)) * 2 - 1, v = i * COLS + c, x = q.x - sn * half * s, y = q.y + cs * half * s;
      P[v * 3] = x; P[v * 3 + 1] = q.z + LIFT + (zl + zr) / 2 + ((zr - zl) / 2) * s; P[v * 3 + 2] = y;   // the sim's (x, y, z) is Three's (x, z, y)
      lit[v] = !poly || (x - nx) * (x - nx) + (y - ny) * (y - ny) < clear || (inside ??= insideOf(poly))(x, y) ? 1 : 0;
      const a = lit[v] ? strength * PEAK * (row * ACROSS[c]) : 0;
      C[v * 3] = WARM[0] * a; C[v * 3 + 1] = WARM[1] * a; C[v * 3 + 2] = WARM[2] * a;
    }
  }
  let k = 0;
  for (let i = 0; i + 1 < rows; i++) for (let c = 0; c + 1 < COLS; c++) {
    const a = i * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
    if (!(lit[a] || lit[b] || lit[d] || lit[e])) continue;
    ix[k++] = a; ix[k++] = d; ix[k++] = b; ix[k++] = b; ix[k++] = d; ix[k++] = e;
  }
  g.setDrawRange(0, k);
  g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.index.needsUpdate = true;
  m.userData.rows = rows; m.userData.beam = beam;
}
