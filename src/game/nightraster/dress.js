/* =====================================================================
   NIGHT RASTER's WORLD: the 3D stage's own world (three/world.js), dressed for the look once a run. Its materials take the palette's colours (palette.js): a dark blue asphalt painted in code,
   dim lane lines, a dark land; and two sets of points are added: the cat's eyes and edge reflectors on the road and the lights on the land (sites.js says where). Each is one unlit pixel of the
   small picture at any distance (a flat square on the road vanished past about 15 m from the low camera). Nothing here is read by the sim; the world it dresses belongs to one stage, one run.
   ===================================================================== */
import * as THREE from "three";
import { NR, RASTER, timeLook } from "./palette.js";
import { roadMarks, landLights } from "./sites.js";
import { stream } from "./backdrop.js";
import { WEAR } from "../three/wear.js";

const MARK_PX = 1, LIGHT_PX = 1, LIFT = 0.05;   // px of the small picture a mark and a land light are; m above the paint [invented; instrument]

function rasterAsphalt(L) {
  if (typeof document === "undefined") return null;
  const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }), g = c.getContext("2d"), r = stream(21);
  g.fillStyle = L.asphalt; g.fillRect(0, 0, 128, 128);
  if (L.specks) for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? L.specks[0] : L.specks[1]; g.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* Points that stay `size` px of the small picture at any distance, so a light 300 m away is still one pixel, as a lamp on the SNES was; the depth still hides them behind a car. Past `reach` m from the
   camera they are not drawn at all (the time's markReach for the road's marks: far off they ran into the far traffic, Jay, 14 December). Each writes RASTER.markAlpha, so post.js knows a light. */
const DOT_VERT = /* glsl */ `
attribute vec3 aCol;
uniform float px, reach;
varying vec3 vCol;
void main() {
  vCol = aCol;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = px;
  gl_Position = length(mv.xyz) > reach ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const DOT_FRAG = /* glsl */ `
uniform float mark;
varying vec3 vCol;
void main() { gl_FragColor = vec4(vCol, mark); }`;

function dots(points, colours, size, y, reach = 1e9) {
  const pos = new Float32Array(points.length * 3), col = new Float32Array(points.length * 3), c = new THREE.Color();
  points.forEach((q, i) => { pos.set([q.x, y(q), q.y], i * 3); c.set(colours(q, i)); col.set([c.r, c.g, c.b], i * 3); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { px: { value: size }, reach: { value: reach }, mark: { value: RASTER.markAlpha } },
    vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, blending: THREE.NoBlending, toneMapped: false, fog: false,
  });   // a shader of its own sets the size in px of the small picture itself, whatever the screen's pixel ratio
  const o = new THREE.Points(geo, mat);
  o.frustumCulled = false;
  return o;
}

/* Dress `world` (three/world.js buildWorld's answer, its group already in the scene) from the scene `sc` it was built from, for `time` (day, dusk or night: palette.js TIMES). Answers the group
   added; `undress(world, group)` takes it away again, so the stage can dress the same world for another time. The cat's eyes and reflectors show out to the time's markReach (none by day, when they catch no
   light; Jay, 14 December: far off they ran into the cars); the land's lights show by their share (none by day). */
export function dressWorld(world, sc, time = "night", lookOf = timeLook) {   // `lookOf`: whose colours, the 16-bit look's when it asks (sixteen/palette.js sixteenLook)
  const M = world.materials ?? {}, L = lookOf(time);
  const asph = rasterAsphalt(L);
  if (M.asphalt) { M.asphalt.map?.dispose?.(); M.asphalt.map = asph; M.asphalt.color.set(asph ? 0xffffff : L.asphalt); M.asphalt.needsUpdate = true; }
  WEAR.uPave.value.set(L.asphalt);   // what worn paint shows (three/wear.js)
  if (M.white) M.white.color.set(L.line);
  if (M.yellow) M.yellow.color.set(L.yellow);
  if (M.ground) { M.ground.map = null; M.ground.color.set(L.land); M.ground.needsUpdate = true; }
  if (M.walk) M.walk.color.set(L.line);
  const roads = (sc.roads ?? []).map((r) => r.road ?? r);
  let zLow = 0;
  for (const r of roads) for (const q of [...(r.left ?? []), ...(r.right ?? [])]) if (q) zLow = Math.min(zLow, q.z ?? 0);
  const marks = roadMarks(roads), lights = landLights(roads), group = new THREE.Group();
  group.userData.kind = "night-raster";
  const all = [...marks.eyes.map((q) => [q, NR.catEye]), ...marks.amber.map((q) => [q, NR.reflAmber]), ...marks.red.map((q) => [q, NR.reflRed])];
  if (L.markReach > 0) group.add(dots(all.map((e) => e[0]), (q, i) => all[i][1], MARK_PX, (q) => (q.z ?? 0) + LIFT + (world.bank?.lift(q.x, q.y) ?? 0), L.markReach));   // and on a banked bend, on its tilt (game/bank.js)
  const keep = stream(5), land = [...lights.streets.map((q) => [q, NR.sodium]), ...lights.farms.map((q) => [q, NR.farm])].filter(() => keep() < L.landLights);
  if (land.length) group.add(dots(land.map((e) => e[0]), (q, i) => land[i][1], LIGHT_PX, world.land ? (q) => world.groundAt(q.x, q.y) + LIFT : () => zLow - 0.05 + LIFT));   // on the land where it rises and dips (world.js landOf)
  group.userData.counts = { eyes: marks.eyes.length, amber: marks.amber.length, red: marks.red.length, streets: lights.streets.length, farms: lights.farms.length };
  group.userData.time = time; group.userData.markReach = L.markReach;
  world.group.add(group);
  return group;
}

export function undress(world, group) {
  if (!group) return;
  world.group.remove(group);
  group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
}
