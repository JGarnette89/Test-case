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
import { beamsOf, footprints, litPolygon } from "../beam.js";
import { inPolygon } from "../highway.js";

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

const MAT = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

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
  return { group, meshes: [], byId: new Map(), shown: 0 };
}

/* One frame's beams. `world` is the sim's, `poses` the drawn poses of EVERY vehicle (they all cast shadows), `strength` BEAM_STRENGTH's, `cam` { x, y } the camera's place on the ground, `reach` the distance within which a beam is
   built, `only` the ids drawn (a hidden vehicle throws no light but still casts a shadow). Returns the number of beams shown. */
export function updateBeams(B, world, poses, strength, cam, reach = DRAW_M, only = null) {
  B.byId.clear();
  let used = 0;
  if (strength > 0) {
    const near = poses.filter((p) => !p.ped && (!only || only.has(p.id)) && Math.hypot(p.x - cam.x, p.y - cam.y) <= reach), fps = footprints(poses);
    for (const b of beamsOf(world, near)) {
      let m = B.meshes[used];
      if (!m) { m = newMesh(); B.group.add(m); B.meshes.push(m); }
      fill(m, b, litPolygon(b, fps), strength);
      B.byId.set(b.id, m); used++;
    }
  }
  for (let i = 0; i < B.meshes.length; i++) B.meshes[i].visible = i < used && B.meshes[i].geometry.drawRange.count > 0;
  B.shown = used;
  return used;
}

function fill(m, beam, poly, strength) {
  const g = m.geometry, P = g.attributes.position.array, C = g.attributes.color.array, ix = g.index.array, lit = m.userData.lit, pts = beam.pts, rows = Math.min(pts.length, MAX_ROWS), n = Math.max(1, rows - 1);
  const run = beam.run ?? Math.hypot(pts[rows - 1].x - pts[0].x, pts[rows - 1].y - pts[0].y);
  for (let i = 0; i < rows; i++) {
    const q = pts[i], u = i / n, half = HALF_NEAR + (HALF_FAR - HALF_NEAR) * u, sn = Math.sin(q.h), cs = Math.cos(q.h);
    for (let c = 0; c < COLS; c++) {
      const s = (c / (COLS - 1)) * 2 - 1, v = i * COLS + c, x = q.x - sn * half * s, y = q.y + cs * half * s;
      P[v * 3] = x; P[v * 3 + 1] = q.z + LIFT; P[v * 3 + 2] = y;   // the sim's (x, y, z) is Three's (x, z, y)
      lit[v] = !poly || inPolygon(poly, { x, y }) ? 1 : 0;
      const a = lit[v] ? strength * PEAK * glowAt(u * run, run, s) : 0;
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
