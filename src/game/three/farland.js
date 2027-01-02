/* =====================================================================
   WHAT IS COMING, FAR OFF (Jay, 24 December 2026: "The horizon doesn't look great, I like how the cars turn from blobs to shapes but the horizon itself looks incomplete, can we show what's coming up next?"; and "The distant horizon could
   even be an approximation of what's coming, rather than just increasing draw distance").

   Until then everything faded into the sky's own colour by 265 to 365 m, so the road ran up to a gap of bare sky with a painted strip hung over it (horizon.js). The whole lap is settled before a run starts, so the far view can be true:
   the climbs, the bends, the next town, forest and mountain where they really are. The near world is drawn as near as it always was; past it stand
     - the big things (towers, slabs, barns, overpasses, the hill over a tunnel), the same meshes as near by, which places.js pours apart from the small ones: a lap of them is some 20,000 triangles;
     - THE LAND AND THE ROADS, rough: the lap unrolled into a strip (u along it, columns out from the road), at the land's own heights to its edge and an invented country beyond it, out to where the air hides it; and the pavement of
       every road on it, the highway's, the other carriageway's and the side roads', a piece every ROW m. All of it one draw;
     - THE TREES, rough: a spruce of four faces, a maple of twelve, fewer and wider the farther they are;
     - THE LAMPS by dusk and night, a dot each, so the road ahead is drawn in lights.
   The rough things sink away (or are not packed) where the near world stands, so nothing is drawn twice and nothing pokes through it.

   THE AIR AND THE TRAFFIC'S HAZE ARE TWO THINGS NOW. The land fades over SIGHT m of air (weather shortens it: rain, snow, and in fog there is no far view at all and everything is as it was). The traffic keeps lowcam.js's haze,
   which its rules stand on (no car is hidden that the player must brake for; new traffic is placed where it cannot be seen): a car comes out of nothing as a pale blob and turns into a shape over the same metres as before
   (`hazed`). Drawing only: nothing here is read by the sim. Every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import * as THREE from "three";
import { LAP, BEND_R } from "../sections.js";
import { smooth, wave } from "./site.js";
import { TINT } from "./places.js";
import { palette } from "./woods.js";
import { RASTER } from "../nightraster/palette.js";
import { PAPER, laidOver } from "../paper/switch.js";
import { PICTURE as PAPER_PICTURE } from "../paper/palette.js";
import { U as GLOSS, WET_GLSL } from "./gloss.js";
import { RICH } from "./rich.js";
import { LEAF, leafMaterial, treeCards } from "./leaves.js";

/* m of air until the far land is wholly the sky's colour, by weather. 0: no far view, the traffic's haze hides everything as it always did. */
export const SIGHT = Object.freeze({ clear: 5200, rain: 1500, heavy: 850, snow: 1100, fog: 0 });
/* The air in a weather, or part way from one to another (conditions.js skyAt's { from, to, f }). */
export const sightIn = (w) => (w && typeof w === "object" ? (SIGHT[w.from] ?? SIGHT.clear) + ((SIGHT[w.to] ?? SIGHT.clear) - (SIGHT[w.from] ?? SIGHT.clear)) * w.f : SIGHT[w ?? "clear"] ?? SIGHT.clear);
export const HAND = 60;           // m before the near world's edge that the rough land has risen to its own height
export const ROW = 40;            // m between the strip's rows
const SINK = 90, BED = 0.7;       // m the rough land lies down under the near world; m under the pavement
const TREES = 2300, TREE_STEP = 30, TREE_TURN = 0.12, MOST = 5200;   // m out to which trees are drawn; m, and radians, moved before they are packed again; the most of them
const OUTER = 700;                // m a row reaches to the sides, near enough, for whether it is in view
const WILD = 3;                  // trees in a piece of the strip past the land's edge

/* THE AIR'S CURVE: a haze that begins within AIR_NEAR m and ends past AIR_FAR is the land's, and grows evenly with the distance, as the air does; any other keeps three's own curve (the traffic's haze where there is no far view, the
   camera overhead). Written into three's own piece of every material, so that one road and one tower, near or far, are in one air. */
const AIR_NEAR = 600, AIR_FAR = 700;
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace(/#endif\s*$/, `float airOf(float d) { return fogNear < ${AIR_NEAR}.0 && fogFar > ${AIR_FAR}.0 ? clamp((d - fogNear) / (fogFar - fogNear), 0.0, 1.0) : smoothstep(fogNear, fogFar, d); }\n#endif\n`);
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace("smoothstep( fogNear, fogFar, vFogDepth )", "airOf(vFogDepth)");

/* ---- the traffic's own haze ---- */
export const CAR_HAZE = { uCar: { value: new THREE.Vector2(1e6, 1e6 + 1) }, uSolid: { value: 0 } };   // where it starts and is total, as depths from the camera; far off: none (three's own fog does it). `uSolid` 1: Night Raster, whose pixels are never mixed and whose far cars are stand-ins (far.js)
const CAR_MARK = PAPER_PICTURE.carMark.toFixed(2);
export const BLOB = 0.8, GONE = 0.62;   // how much of a car's own colour the haze takes; and where on its way (0 to 1) it begins to be seen through
/* `m` (a material with three's fog) in the traffic's haze: toward the sky's colour, and past GONE seen through more and more, so that what is behind a far car is the road. */
export function hazed(m, key, dull = "1.0") {
  laidOver(m);   // `dull`: the alpha it writes, near (bloom.js MATTE where it is no light)
  const was = m.onBeforeCompile;
  /* blended over what is behind it, but among the solid things (three takes `transparent` as another list): drawn last of them (AFTER), or a far car would be laid on the sky and the land behind it left out */
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor });
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r);
    Object.assign(s.uniforms, CAR_HAZE); s.uniforms.uPaperH = PAPER.uPaper;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 uCar; uniform float uSolid, uPaperH;").replace("#include <fog_fragment>", `#include <fog_fragment>
#ifdef USE_FOG
{ float q = clamp((vFogDepth - uCar.x) / (uCar.y - uCar.x), 0.0, 1.0), k = 1.0 - smoothstep(${GONE.toFixed(2)}, 1.0, q);
  if (uSolid > 0.5) k = q > 0.8 ? 0.0 : 1.0;
  if (uPaperH > 0.5) { gl_FragColor = vec4(min(diffuseColor.rgb * 1.15 + 0.01, vec3(1.0)), ${CAR_MARK}); return; }   // the paper look: a card in its own flat colour
  if (k < 0.03) discard;
  gl_FragColor = vec4(mix(gl_FragColor.rgb, fogColor, ${BLOB.toFixed(2)} * smoothstep(0.0, 1.0, q)), min(k, float(${dull}))); }
#endif`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
/* How much of a car shows `d` m deep in the haze from `near` to `far`, 0 to 1: the shader's sum above, for the check. Pure. */
export const carShown = (d, near, far) => { const q = Math.min(1, Math.max(0, (d - near) / (far - near))); return 1 - smooth((q - GONE) / (1 - GONE)); };
export const AFTER = 0.5;   // the renderOrder of whatever is `hazed`

/* ---- the land ---- */
/* m past the road's edge of the strip's columns: inside the lap (to its middle), and outside it to the edge of the land's own grid (world.js MARGIN), then the country beyond */
const IN = [0, 4, 12, 26, 50, 90, 150, 240, 370], OUT = [0, 4, 12, 26, 50, 90, 150, 240, 370], BEYOND = [560, 900, 1500, 2500, 4200];
const CROPS = [[1, 1, 1], [1.5, 1.22, 0.75], [0.82, 0.95, 0.75], [1.22, 1.15, 0.85], [1.05, 0.95, 0.7]];   // the fields' colours, as shares of the grass's
const rnd = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

/* The strip's own numbers, pure but for `ground` (x, y) -> the drawn land's height: { pos, col, snow, rows, cols }, a point every ROW m round the lap at each column. */
export function stripOf(site, ground) {
  const N = Math.round(LAP / ROW), du = LAP / N, share = site.share, C = IN.length + 1, L = OUT.length + BEYOND.length, cols = C + L, V = N * cols;
  const pos = new Float32Array(V * 3), col = new Float32Array(V * 3), snow = new Float32Array(V * 3);
  /* the country's level: the road's own, evened out over a couple of kilometres; and how much forest there is about */
  const Z = Array.from({ length: N }, (_, i) => site.roadZ(i * du)), F0 = Array.from({ length: N }, (_, i) => share("forest", i * du)), even = (a, k) => a.map((_, i) => { let s = 0; for (let j = -k; j <= k; j++) s += a[(i + j + N) % N]; return s / (2 * k + 1); }), base = even(even(Z, 18), 12), woody = even(F0, 9);
  for (let i = 0; i < N; i++) {
    const u = i * du, e = site.edge(u) + 0.6, l = (site.beside(u) > 0.04 ? site.otherOut(u) : 5.4) + 0.8;
    const deep = BEND_R - 1 - e, offs = [...IN.map((d) => e + Math.min(d, deep * (d / 420))), BEND_R - 1, ...OUT.map((d) => -(l + d)), ...BEYOND.map((d) => -(l + d))];
    offs.forEach((off, j) => {
      const p = site.spot(u, off), v = (i * cols + j) * 3, road = j === 0 || j === C, out = j >= C + OUT.length;
      let z = road ? Z[i] - BED : ground(p.x, p.y);
      if (out) {   // past the land's own edge: from its height there to the country's, which in forest rises in ridges
        const q = site.spot(u, offs[C + OUT.length - 1]), d = -off, t = smooth((d - 380) / 900), a = u + d * 0.6, hill = 26 + 62 * Math.max(0, wave(a * 0.7, site.seed + d * 0.002) + 0.45) * smooth(d / 1800);
        z = ground(q.x, q.y) * (1 - t) + (base[i] + woody[i] * hill * 1.5 + 9 * wave(a, site.seed + 4 + d * 0.001)) * t;
      }
      pos[v] = p.x; pos[v + 1] = z; pos[v + 2] = p.y;
      const g = [0, 0, 0], s = [0, 0, 0]; let W = 0;
      for (const k in TINT) { const w = share(k, u); W += w; for (let c = 0; c < 3; c++) { g[c] += TINT[k][0][c] * w; s[c] += TINT[k][1][c] * w; } }
      const farm = Math.min(1, share("country", u) + share("rural", u)) * smooth((Math.abs(off) - 60) / 60), P = CROPS[Math.floor(rnd(Math.floor(i / 4), j) * CROPS.length)], n = 0.92 + 0.16 * rnd(i, j + 40);
      /* downtown's grey streets end where its towers do: past them, and past the suburbs, green */
      const green = Math.min(1, share("city", u) + share("metro", u)) * smooth((Math.abs(off) - 190) / 160);
      for (let c = 0; c < 3; c++) { col[v + c] = (g[c] / Math.max(W, 0.01) * (1 - green) + green * 0.95) * (1 + (P[c] - 1) * farm) * n; snow[v + c] = (s[c] / Math.max(W, 0.01) * (1 - green) + green * 0.97) * (1 - 0.1 * farm * (1 - P[c])); }
    });
  }
  return { pos, col, snow, N, cols, C, base, woody };
}

/* The pavement: pieces of road, each two edges at one end and two at the other: { pos, dim } four corners a piece, and which row of the strip it goes with. `dim`: how light, less inside a tunnel. */
export function pavingOf(site, S, roads) {
  const du = LAP / S.N, pos = [], dim = [], row = [];
  const piece = (a, b, c, d, k, i) => { for (const p of [a, b, c, d]) { pos.push(p.x, p.z - 0.12, p.y); dim.push(k); } row.push(i); };
  const at = (u, off) => { const p = site.spot(u, off); return { x: p.x, y: p.y, z: site.roadZ(u) }; };
  for (let i = 0; i < S.N; i++) {
    const u = i * du, v = u + du, k = Math.max(site.bore(u).m, site.bore(v).m) > 0 ? 0.35 : 1;
    piece(at(u, -5.4), at(v, -5.4), at(v, site.edge(v)), at(u, site.edge(u)), k, i);
    if (Math.min(site.beside(u), site.beside(v)) > 0.03) piece(at(u, -site.otherOut(u)), at(v, -site.otherOut(v)), at(v, 1.9 - site.otherIn(v)), at(u, 1.9 - site.otherIn(u)), k, i);
  }
  for (const r of roads) {   // the side roads and the ramps, on their own lines
    if (/^lanes-\d\d?-/.test(String(r.id)) || !r.left || !r.right) continue;
    let a = 0; const z = (q, p) => ({ x: q.x, y: q.y, z: q.z ?? p.z ?? 0 });
    for (let b = 1; b < r.pts.length; b++) {
      const p = r.pts[a], q = r.pts[b]; if (b < r.pts.length - 1 && Math.hypot(q.x - p.x, q.y - p.y) < ROW * 0.6) continue;
      if (r.left[a] && r.right[a] && r.left[b] && r.right[b]) piece(z(r.left[a], p), z(r.left[b], q), z(r.right[b], q), z(r.right[a], p), 1, Math.floor(site.unroll(p.x, p.y).u / du) % S.N);
      a = b;
    }
  }
  return { pos, dim, row };
}

/* The strip and the pavement in one geometry; `rows`: each row's own triangles, so that only those the camera can see are handed over (newFarLand). */
function newLand(site, ground, roads) {
  const S = stripOf(site, ground), R = pavingOf(site, S, roads), g = new THREE.BufferGeometry(), nv = S.N * S.cols, nr = R.dim.length, n = nv + nr;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3).fill(1), pave = new Float32Array(n), rows = Array.from({ length: S.N }, () => []);
  pos.set(S.pos); pos.set(R.pos, nv * 3); col.set(S.col); R.dim.forEach((k, i) => { pave[nv + i] = k; });
  const at = (i, j) => (i % S.N) * S.cols + j;
  for (let i = 0; i < S.N; i++) {
    const q = rows[i];
    for (let j = 0; j + 1 < S.cols; j++) {
      if (j === S.C - 1) continue;   // between the last of the inside and the first of the outside is the road
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (j < S.C) q.push(a, c, b, a, d, c); else q.push(a, b, c, a, c, d);
    }
    const a = at(i, S.C), b = at(i + 1, S.C), c = at(i + 1, 0), d = at(i, 0); q.push(a, c, b, a, d, c);   // and under the pavement
  }
  R.row.forEach((i, k) => { const a = nv + k * 4; rows[i].push(a, a + 2, a + 1, a, a + 3, a + 2); });
  const all = rows.flat();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("pave", new THREE.BufferAttribute(pave, 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(all), 1).setUsage(THREE.DynamicDrawUsage)); g.computeVertexNormals();
  /* how far each row reaches from its middle, for the rows in view */
  const mid = rows.map((_, i) => { const a = at(i, 0) * 3; return { x: pos[a], y: pos[a + 2] }; });
  return { S, g, rows: rows.map((q) => new Uint32Array(q)), mid };
}
/* A texture's own colour, evened out, linear: what it comes to far off. */
let LINEAR = null;   // a texture's 0..255 as three has it, linear: once, not once a dot
const evened = new WeakMap(), PAVED = new THREE.Color(0x67676b);
function colourOf(tex) {
  let c = evened.get(tex); if (c) return c;
  c = PAVED.clone(); const im = tex.image, d = im?.getContext?.("2d")?.getImageData?.(0, 0, im.width, im.height)?.data;
  if (d) { const s = [0, 0, 0], q = new THREE.Color(), T = (LINEAR ??= Float64Array.from({ length: 256 }, (_, i) => q.setRGB(i / 255, i / 255, i / 255, THREE.SRGBColorSpace).r)); let n = 0; for (let i = 0; i < d.length; i += 52) { s[0] += T[d[i]]; s[1] += T[d[i + 1]]; s[2] += T[d[i + 2]]; n++; } c.setRGB(s[0] / n, s[1] / n, s[2] / n, THREE.LinearSRGBColorSpace); }
  evened.set(tex, c); return c;
}

/* ---- the far trees: a spruce, and a maple (1 tall, as woods.js has them) ---- */
function treeShape(tris) {
  const g = new THREE.BufferGeometry(), pos = [], col = [];
  for (const [a, b, c, k0, k1] of tris) { pos.push(...a, ...b, ...c); for (const k of [k0, k0, k1]) col.push(k, k, k); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const ringOf = (n, r, y) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.283) * r, y, Math.sin((i / n) * 6.283) * r]);
const spruceFar = () => { const a = ringOf(4, 0.19, 0.06); return treeShape(a.map((p, i) => [p, a[(i + 1) % 4], [0, 1, 0], 0.72, 0.95])); };
const mapleFar = () => { const a = ringOf(4, 0.3, 0.3), b = ringOf(4, 0.27, 0.68).map(([x, y, z]) => [x * 0.8 - z * 0.6, y, x * 0.6 + z * 0.8]); return treeShape([...a.flatMap((p, i) => { const n = (i + 1) % 4; return [[p, a[n], b[i], 0.5, 0.78], [b[n], b[i], a[n], 0.86, 0.5]]; }), ...b.map((p, i) => [p, b[(i + 1) % 4], [0, 0.98, 0], 0.86, 1.08])]); };
/* The share of the trees kept `d` m off, and how much wider each then stands. */
export const thinned = (d) => { const k = Math.max(0.14, Math.min(1, 1.15 - (d - 350) / 1100)); return { keep: k, wide: Math.min(2.1, 1 / Math.sqrt(k)) }; };

const LAMP_VERT = /* glsl */ `
attribute float tall;
uniform float px, from, air, resY;
varying float vK;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z;
  gl_Position = projectionMatrix * mv;
  float s = tall * projectionMatrix[1][1] * resY / max(d, 1.0);
  vK = smoothstep(from - 80.0, from, d) * (1.0 - smoothstep(0.25, 1.0, d / air)) * (px > 0.0 ? 1.0 : min(1.0, 0.35 + s * 0.3));
  gl_PointSize = px > 0.0 ? px : clamp(s, 1.5, 4.0);
  if (vK <= 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const LAMP_FRAG = /* glsl */ `
uniform vec3 col; uniform float mark; varying float vK;
void main() {
  gl_FragColor = vec4(col * vK, mark);
  #include <colorspace_fragment>
}`;

/* The far view of `world` (world.js buildWorld's answer, on a lap with places), in `scene`. */
export function newFarLand(scene, world) {
  const { site, trees: near, lamps, ground: groundMat } = world.places, group = new THREE.Group(); group.userData.kind = "far-land"; scene.add(group);
  const MARK = RASTER.leafAlpha.toFixed(2);   // what a pixel is, for the small-picture looks: Night Raster takes the road and the land as it takes a tree, the 16-bit look gives each its own colours
  const { g, S, rows, mid } = newLand(site, world.landAt, world.places.roads), asphalt = world.materials.asphalt, U = { uHide: { value: new THREE.Vector2(0, 1) }, uRoad: { value: new THREE.Color() } }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {   // lying down under the near world, by how far from the eye each corner is; the pavement brought a little nearer along the line of sight, so that no coarse piece of land stands through it
    Object.assign(s.uniforms, U); for (const k of ["uWet", "tPuddle", "uZen", "uHor"]) s.uniforms[k] = GLOSS[k];
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 uHide;\nattribute float pave;\nvarying float vPave;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvPave = pave; transformed.y -= ${SINK.toFixed(1)} * (1.0 - smoothstep(uHide.x, uHide.y, distance(cameraPosition.xz, transformed.xz)));`)
      .replace("#include <project_vertex>", "#include <project_vertex>\nif (pave > 0.0) gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.2, 9.0 / max(1.0, length(mvPosition.xyz)) + 0.008)), 1.0);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec3 uRoad;\nvarying float vPave;\n${WET_GLSL}`).replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nif (uWet > 0.0 && vPave > 0.0) { vec3 ve = normalize(vViewPosition); reflectedLight.indirectSpecular += sheen(clamp(dot(normal, ve), 0.0, 1.0), normalize(reflect(-ve, normal) * mat3(viewMatrix)), 0.4) * uWet; }").replace("#include <color_fragment>", "#include <color_fragment>\nif (vPave > 0.0) diffuseColor.rgb = uRoad * vPave;").replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = vPave > 0.0 ? ${RASTER.roadAlpha.toFixed(2)} : ${RASTER.landAlpha.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => "far-land";
  const land = new THREE.Mesh(g, mat); land.frustumCulled = false; land.userData.kind = "far-ground"; group.add(land);

  /* the trees, in cells, packed as the camera moves: the near world's own, and in forest country more of them past the edge of its land, where no near view reaches */
  const trees = [...near]; {
    const P = S.pos; let n = 0;
    for (let i = 0; i < S.N; i++) for (let j = S.C + OUT.length - 1; j + 1 < S.C + OUT.length + 3; j++) {
      const f = S.woody[i]; for (let k = 0; k < WILD; k++) {
        const a = rnd(i * 31 + k, j * 7), b = rnd(i * 17 + k, j * 13), c = rnd(i + 5 * k, j + 90); if (c > f * 1.3) continue;
        const A = (i * S.cols + j) * 3, B = (((i + 1) % S.N) * S.cols + j) * 3, at = (q) => (P[A + q] * (1 - a) + P[B + q] * a) * (1 - b) + (P[A + 3 + q] * (1 - a) + P[B + 3 + q] * a) * b;
        trees.push({ x: at(0), z: at(1) - 1, y: at(2), h: 17 + 10 * rnd(k, i + j), kind: c < f * 0.95 ? "spruce" : "maple", wide: 1.7, tint: rnd(i + k * 3, j * 5), turn: a * 6.28 }); n++;
      }
    }
    void n;
  }
  const CELL = 120, cells = new Map(), tm = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  tm.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = ${MARK};`); }; tm.customProgramCacheKey = () => "far-tree";
  for (const t of trees) { const i = Math.floor(t.x / CELL), j = Math.floor(t.y / CELL), k = i * 10007 + j; let c = cells.get(k); if (!c) cells.set(k, c = { x: (i + 0.5) * CELL, y: (j + 0.5) * CELL, list: [] }); c.list.push(t); }
  const all = [...cells.values()], shapes = [spruceFar(), mapleFar()], sets = shapes.map((q) => { const m = new THREE.InstancedMesh(q, tm, MOST); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.userData.kind = "far-trees"; group.add(m); return m; });
  let deep = null;   // the deep look's far trees (leaves.js): the same lists on two cards each
  const deepen = () => { const m = leafMaterial(true), g = { spruce: treeCards("spruce", 2), maple: treeCards("maple", 2), bare: treeCards("bare", 2) }; return { m, g, sets: sets.map((q, k) => { const o = new THREE.InstancedMesh(k ? g.maple : g.spruce, m, 1); o.instanceMatrix = q.instanceMatrix; o.instanceColor = q.instanceColor; o.count = 0; o.frustumCulled = false; o.userData.kind = "far-trees"; group.add(o); return o; }) }; };
  let pals = [palette("spruce", "summer"), palette("maple", "summer")], packed = null, dark = false, bare = false;
  /* only the rows of the strip that the camera can see */
  function layRows(e, from) {
    const ix = g.index, A = ix.array; let k = 0; const far = e.air + 300;
    for (let i = 0; i < rows.length; i++) {
      const vx = mid[i].x - e.x, vy = mid[i].y - e.y, d = Math.hypot(vx, vy), along = vx * e.dx + vy * e.dy;
      if (d > far || (along < -OUTER && d > OUTER) ) continue;
      A.set(rows[i], k); k += rows[i].length;
    }
    void from; ix.clearUpdateRanges(); ix.addUpdateRange(0, k); ix.needsUpdate = true; g.setDrawRange(0, k); api.triangles = k / 3;
  }
  function pack(e, from, to) {
    const n = [0, 0], put = (t, wide) => {
      const k = t.kind === "maple" ? 1 : 0, m = sets[k], i = n[k]; if (i >= MOST) return; n[k]++;
      const M = m.instanceMatrix.array, K = m.instanceColor.array, o = i * 16, s = t.h * (1 + (wide - 1) * 0.15), w = t.h * (t.wide ?? 1) * wide * (k && bare ? 0.55 : 1), c = Math.cos(t.turn) * w, q = Math.sin(t.turn) * w, p = pals[k][Math.floor(t.tint * pals[k].length) % pals[k].length], b = 0.86 + 0.28 * ((t.tint * 7.3) % 1);
      M[o] = c; M[o + 1] = 0; M[o + 2] = -q; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = s; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = q; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0; M[o + 12] = t.x; M[o + 13] = t.z; M[o + 14] = t.y; M[o + 15] = 1;
      const w0 = k && bare ? 0.35 : 0, q0 = 0.62 * w0;   // a bare tree is mostly what is behind it, snow or sky
      K[i * 3] = p[0] * b * (1 - w0) + q0; K[i * 3 + 1] = p[1] * b * (1 - w0) + q0 * 1.05; K[i * 3 + 2] = p[2] * b * (1 - w0) + q0 * 1.15;
    };
    for (const c of all) {
      const vx = c.x - e.x, vy = c.y - e.y, d = Math.hypot(vx, vy); if (d > to + CELL || d < from - CELL || (vx * e.dx + vy * e.dy) / d < e.spread - CELL / d) continue;
      const { keep, wide } = thinned(d);
      for (const t of c.list) if ((t.tint * 13.7) % 1 <= keep && (d > from + CELL || Math.hypot(t.x - e.x, t.y - e.y) > from)) put(t, wide);
    }
    sets.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * w); a.needsUpdate = true; } });
    api.trees = n;
    layRows(e, from, to);
  }

  /* the lamps: a dot each past the ones lamps.js lights */
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.x, l.z + l.h, l.y]), 3)); lg.setAttribute("tall", new THREE.Float32BufferAttribute(lamps.map((l) => (l.mast ? 3 : 1.1)), 1));
  const lu = { px: { value: 0 }, from: { value: 400 }, air: { value: 3800 }, resY: { value: 900 }, col: { value: new THREE.Color(0xffd79a) }, mark: { value: 1 } }, lm = new THREE.ShaderMaterial({ uniforms: lu, vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const dots = new THREE.Points(lg, lm); dots.frustumCulled = false; dots.renderOrder = 2; dots.visible = false; dots.userData.kind = "far-lamps"; if (lamps.length) group.add(dots);

  const FWD = new THREE.Vector3(), api = {
    group, land, sets, dots, strip: S, trees: [0, 0], all: trees,   // `all`: every tree, near and far (sixteen/sprites.js draws its own)
    setLook({ time, season }) {
      const winter = season === "winter"; dark = time !== "day"; bare = winter;
      pals = [palette("spruce", season), palette("maple", season)]; g.attributes.color.array.set(winter ? S.snow : S.col); g.attributes.color.needsUpdate = true; packed = null;
    },
    /* Before a frame: the eye, the near world's reach (m), the air (m to where it hides everything) and the picture's height in px; `raster`: Night Raster's small picture, where a lamp is one px. */
    update(camera, reach, air, resY, raster) {
      group.visible = air > reach + 40; if (!group.visible) return;
      const c = groundMat.color; mat.color.copy(c); if (groundMat.map) mat.color.multiply(GRASS);
      U.uRoad.value.copy(asphalt.color); if (asphalt.map) U.uRoad.value.multiply(colourOf(asphalt.map));
      U.uHide.value.set(reach - HAND - 110, reach - HAND);
      const e = camera.matrixWorld.elements, x = e[12], y = e[14]; FWD.set(-e[8], 0, -e[10]).normalize();
      const p = camera.projectionMatrix.elements, a = Math.atan2(FWD.z, FWD.x), from = reach - 90, to = Math.min(TREES, air * 0.8);
      if (!packed || Math.hypot(packed.x - x, packed.y - y) > TREE_STEP || Math.abs(Math.atan2(Math.sin(a - packed.a), Math.cos(a - packed.a))) > TREE_TURN || Math.abs(packed.from - from) > 15 || Math.abs(packed.to - to) > 100) { packed = { x, y, a, from, to }; pack({ x, y, dx: FWD.x, dy: FWD.z, air, spread: Math.cos(Math.min(1.5, Math.atan(1 / p[0]) + TREE_TURN + 0.05)) }, from - TREE_STEP, to); }
      { const rich = RICH.uRich.value > 0 && !!LEAF.tTree.value; if (rich) deep ??= deepen(); sets.forEach((m, k) => { m.visible = m.count > 0 && !rich; if (!deep) return; const o = deep.sets[k]; o.visible = m.count > 0 && rich; o.count = m.count; if (k) o.geometry = bare ? deep.g.bare : deep.g.maple; }); }
      dots.visible = dark; lu.from.value = reach; lu.air.value = air; lu.resY.value = resY; lu.px.value = raster ? 1 : 0; lu.mark.value = raster ? RASTER.markAlpha : 1; lm.blending = raster ? THREE.NoBlending : THREE.AdditiveBlending;
    },
    dispose() { scene.remove(group); g.dispose(); mat.dispose(); tm.dispose(); if (deep) { deep.m.dispose(); for (const q of Object.values(deep.g)) q.dispose(); } shapes.forEach((q) => q.dispose()); sets.forEach((m) => m.dispose()); lg.dispose(); lm.dispose(); },
  };
  return api;
}
const GRASS = new THREE.Color(0.1, 0.17, 0.045);   // the grass texture's own colour, linear (placelife.js has it too) [D]
