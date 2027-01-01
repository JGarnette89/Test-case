/* =====================================================================
   THE WOODS (three/places.js): every tree of a lap, some thousands, drawn in a handful of calls. A tree is a line in a list until it is near: as the camera moves the ones it can see are packed into four instanced
   meshes, two kinds of tree (a spruce, a maple) each drawn in full close by and as a few faces farther off, where the haze has them. Only the near ones throw a shadow.
   Built in code; nothing here is read by the sim.
   ===================================================================== */
import * as THREE from "three";
import { RASTER } from "../nightraster/palette.js";
import { WEAR, WEAR_GLSL, wearSheet } from "./wear.js";
import { RICH } from "./rich.js";
import { LEAF, leafMaterial, leafShadow, spruceNear, mapleNear, bareNear, treeCards } from "./leaves.js";

export const NEAR = 85, STEP = 14, TURN = 0.12;   // m drawn in full; m the camera moves, and radians it turns, before the lists are packed again [instrument]
const C = new THREE.Color();
const lin = (hex) => { C.set(hex); return [C.r, C.g, C.b]; };

/* triangles with a colour (a shade of the instance's own) each vertex */
function shape(tris) {
  const g = new THREE.BufferGeometry(), pos = [], col = [];
  for (const [a, b, c, ka, kb, kc] of tris) { pos.push(...a, ...b, ...c); for (const k of [ka, kb ?? ka, kc ?? ka]) col.push(...(Array.isArray(k) ? k : [k, k, k])); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
const noise = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/* The bark is brown whatever the leaves' colour: marked by a red below nothing, which the vertex shader reads (times the instance's colour it was scarlet under a tree in fall). */
const BARK = [-1, 0, 0], BARK_GL = "vec3(0.105, 0.078, 0.058)";
const trunk = (r, h, n = 5, top = 0.6) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, p = (t, rr, y) => [Math.cos(t) * rr, y, Math.sin(t) * rr]; return [[p(a, r, -0.06), p(b, r, -0.06), p(b, r * top, h), BARK], [p(a, r, -0.06), p(b, r * top, h), p(a, r * top, h), BARK]]; }).flat();

/* A SPRUCE, 1 tall: tiers of drooping boughs, each tier's edge a ragged star, dark in under the tier above and lighter at the tips. */
function spruce(tiers, points) {
  const t = tiers > 3 ? trunk(0.018, 0.2, 4) : [];
  for (let k = 0; k < tiers; k++) {
    const f = k / tiers, y0 = 0.1 + 0.78 * f, y1 = Math.min(1, y0 + 0.36 - 0.14 * f), r = 0.19 * (1 - f) ** 0.85 + 0.028, n = points * 2, ring = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + k * 0.7, q = r * (i % 2 ? 0.62 : 0.92 + 0.3 * noise(i * 3.1 + k * 17)); ring.push([Math.cos(a) * q, y0 - (i % 2 ? -0.02 : 0.035), Math.sin(a) * q]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([ring[i], ring[j], [0, y1, 0], i % 2 ? 0.55 : 1.15, i % 2 ? 1.15 : 0.55, 0.62]); }
  }
  return shape(t);
}
/* A MAPLE, 1 tall: a trunk, boughs of leaves in rough lumps, and loose clumps round its edge, each a ragged triangle leaning its own way (one dented ball read as a toy's tree, and clumps alone as scraps in the air). */
function crown(n, size, seed, out0 = 0.33) {
  const out = [], G = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, yy = 1 - 1.75 * t, rr = Math.sqrt(Math.max(0, 1 - Math.min(1, yy * yy))), a = i * G, q = noise(i * 1.7 + seed), dent = 0.8 + 0.3 * Math.sin(3 * a + seed) * Math.sin(5 * yy + seed) + 0.16 * q;
    const c = [Math.cos(a) * rr * out0 * dent, 0.63 + yy * out0 * dent, Math.sin(a) * rr * out0 * dent], s = size * (0.75 + 0.5 * noise(i * 5.3 + seed)), spin = q * 6.28;
    /* two ways across the clump, near the crown's own skin but tilted */
    const nx = Math.cos(a) * rr + (noise(i * 2.1) - 0.5) * 0.9, ny = yy + (noise(i * 3.3) - 0.35) * 0.9, nz = Math.sin(a) * rr + (noise(i * 4.7) - 0.5) * 0.9, l = Math.hypot(nx, ny, nz) || 1, N = [nx / l, ny / l, nz / l];
    const T = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [-N[2], 0, N[0]], tl = Math.hypot(...T), U = T.map((v) => v / tl), W = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]];
    const at = (ang, k) => c.map((v, j) => v + (U[j] * Math.cos(ang) + W[j] * Math.sin(ang)) * s * k), lit = 0.62 + 0.42 * (yy * 0.5 + 0.5) + 0.2 * (q - 0.5);
    out.push([at(spin, 1), at(spin + 2.2, 0.85), at(spin + 4.1, 1.05), lit, lit * 0.86, lit * 1.08]);
  }
  return out;
}
/* The crown's bulk: boughs of leaves, each a rough many-sided lump (no two the same), dark in under the next and lit on top, so the tree is full from every side and the loose clumps only roughen its edge. */
function boughs(list, seed, Shape = THREE.IcosahedronGeometry) {
  const out = [], g = new Shape(1, 0), G = g.index ? g.toNonIndexed() : g, p = G.attributes.position;
  list.forEach(([a, d, y, r], k) => {
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, pt = (i) => { const v = [p.getX(i), p.getY(i), p.getZ(i)], q = 0.8 + 0.42 * noise(Math.round(v[0] * 9) * 1.3 + Math.round(v[1] * 9) * 2.7 + Math.round(v[2] * 9) * 4.1 + seed + k * 11); return [cx + v[0] * r * q, y + v[1] * r * 0.82 * q, cz + v[2] * r * q]; };
    for (let i = 0; i < p.count; i += 3) { const t = [pt(i), pt(i + 1), pt(i + 2)], lit = t.map((v) => 0.5 + 0.62 * Math.max(0, Math.min(1, (v[1] - 0.34) / 0.6)) * (0.8 + 0.2 * noise(i + k * 5))); out.push([...t, ...lit]); }
  });
  return out;
}
const LOBES = [[0, 0, 0.8, 0.2], [0.4, 0.17, 0.62, 0.21], [2.5, 0.18, 0.6, 0.2], [4.6, 0.16, 0.65, 0.2], [1.5, 0.13, 0.46, 0.18], [3.9, 0.12, 0.45, 0.17]];
const maple = () => shape([...trunk(0.028, 0.45), ...boughs(LOBES, 3), ...crown(16, 0.07, 2, 0.26)]);
const mapleFar = () => shape([...trunk(0.03, 0.35, 3).filter((_, i) => i % 2 === 0), ...boughs(LOBES.slice(0, 3).map(([a, d, y, r]) => [a, d * 0.7, y - 0.02, r * 1.55]), 6, THREE.OctahedronGeometry)]);
/* and in winter: the bare limbs */
function bare(limbs) {
  const BARK = 1, t = trunk(0.026, 0.42, 4).map(([a, b, c]) => [a, b, c, 1]), up = (a, len, tilt, y) => [Math.cos(a) * len * Math.sin(tilt), y + len * Math.cos(tilt), Math.sin(a) * len * Math.sin(tilt)];
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.4, y = 0.22 + 0.32 * (i / limbs), len = 0.52 - 0.24 * (i / limbs), tip = up(a, len, 0.62 - 0.3 * (i / limbs), y), s = 0.014, px = -Math.sin(a) * s, pz = Math.cos(a) * s;
    t.push([[px, y, pz], [-px, y, -pz], tip, BARK], [[0, y - s, 0], [0, y + s * 1.6, 0], tip, BARK]);
    for (const q of [-1, 1]) { const m = tip.map((v, k) => v * 0.55 + [0, y, 0][k] * 0.45), e = up(a + q * 0.8, len * 0.5, 0.7, m[1]); t.push([[m[0] + px * 0.6, m[1], m[2] + pz * 0.6], [m[0] - px * 0.6, m[1], m[2] - pz * 0.6], [m[0] + e[0], e[1], m[2] + e[2]], BARK]); }
  }
  return shape(t);
}

/* The leaves' colours by season; a tree keeps its place in the list (`tint` 0 to 1). */
const LEAVES = {
  spruce: { summer: [0x2b4a30, 0x34563a, 0x3d6038, 0x264433], winter: [0x5c7568, 0x708779, 0x4d6759, 0x839790], deep: 1 },
  maple: { spring: [0x7ea34a, 0x8fb457, 0x6f9545], summer: [0x4a7034, 0x587d3a, 0x3f642f, 0x68893f], fall: [0xb5532a, 0xc9822e, 0x8f3b26, 0xd2a53c, 0x7d7a35], winter: [0x6a645c, 0x5d5750, 0x77706a] },
};
export const palette = (kind, season) => (LEAVES[kind][season] ?? LEAVES[kind].summer).map(lin);

/* `trees`: [{ x, y, z, h (m tall), kind "spruce" | "maple", tint, turn }]. */
export function newWoods(trees) {
  const group = new THREE.Group(); group.userData.kind = "woods";
  const kinds = ["spruce", "maple"], CELL = 60, cells = new Map(), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    /* LEAVES AND BARK, not painted card (Jay, 26 December): every face is a mass of leaves, light on the ones that stand out and dark between, with gaps the light and the next bough show through; close by, the boughs' edges are leaves too.
       Its picture is the wear sheet's (wear.js), laid on each face by the way it looks; far off it is one color, as it was. */
    WEAR.tWear.value ??= wearSheet(); Object.assign(s.uniforms, WEAR, RICH);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLeaf; varying float vBark;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLeaf = (instanceMatrix * vec4(position, 1.0)).xyz;").replace("#include <color_vertex>", `#include <color_vertex>\nvBark = 0.0; if (color.r < 0.0) { vColor.rgb = ${BARK_GL}; vBark = 1.0; }`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vLeaf; varying float vBark; float lHigh;\n${WEAR_GLSL}`).replace("#include <color_fragment>", `#include <color_fragment>
lHigh = 0.0;
if (uWear > 0.0) {
  wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); vec3 n = faceOf(vViewPosition); vec2 q = n.y > 0.6 ? vLeaf.xz : n.x > n.z ? vLeaf.zy : vLeaf.xy; float near = 1.0 - smoothstep(30.0, 95.0, vViewPosition.z);
  if (vBark > 0.5) { float b = wearAt(vec2((vLeaf.x + vLeaf.z) / 1.1, vLeaf.y / 5.0), 2.0, 0.14).b, g = wearAt(q / 1.6, 0.0, 0.68).r; diffuseColor.rgb *= mix(1.0, (0.55 + 0.9 * b) * (0.8 + 0.4 * g), uWear); lHigh = near * b * 0.05; }
  else {
    float a = wearAt(q / 3.6, 1.0, 1.85).a, c = wearAt(q / 1.9 + 0.3, 3.0, 0.93).g, d = wearAt(q / 11.0, 0.0, 3.46).b, m = 0.6 * a + 0.4 * c;
    if (near > 0.0 && m < 0.375 * near * uWear) discard;
    diffuseColor.rgb *= mix(1.0, mix(1.0, clamp((m - 0.28) * 3.4, 0.12, 1.9), 0.35 + 0.6 * near) * (0.72 + 0.56 * d), uWear); lHigh = near * m * 0.35;
  }
}`).replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (lHigh != 0.0) normal = bumped(normal, -vViewPosition, lHigh * uWear);");
    s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = ${RASTER.leafAlpha.toFixed(2)};`);
  };
  for (const t of trees) { const k = `${Math.floor(t.x / CELL)},${Math.floor(t.y / CELL)}`; let c = cells.get(k); if (!c) cells.set(k, c = { x: (Math.floor(t.x / CELL) + 0.5) * CELL, y: (Math.floor(t.y / CELL) + 0.5) * CELL, list: [] }); c.list.push(t); }
  const G = { spruce: [spruce(6, 4), spruce(2, 3)], maple: [maple(), mapleFar()], bare: [bare(9), bare(4)] }, all = [...cells.values()];
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });   // its own, as the fleet has (fleet.js SHADE_DEPTH)
  const mk = (geo, shadow) => { const m = new THREE.InstancedMesh(geo, mat, 256); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; if (shadow) m.customDepthMaterial = depth; m.receiveShadow = shadow; m.userData.kind = "trees"; group.add(m); return m; };
  const sets = kinds.map((k) => [mk(G[k][0], true), mk(G[k][1], false)]);
  /* THE DEEP LOOK's trees (leaves.js), made the first time it is drawn: the same lists, drawn with its own shapes; `first` and `all` are the plain ones' */
  let deep = null;
  const deepen = () => {
    const near = leafMaterial(false), far = leafMaterial(true), shade = leafShadow(), g = { spruce: [spruceNear(), treeCards("spruce", 3)], maple: [mapleNear(), treeCards("maple", 3)], bare: [bareNear(), treeCards("bare", 3)] };
    const mk = (geo, m, shadow) => { const o = new THREE.InstancedMesh(geo, m, 1); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = o.receiveShadow = shadow; if (shadow) o.customDepthMaterial = shade; o.userData.kind = "trees"; group.add(o); return o; };
    return { near, far, shade, g, sets: kinds.map((k) => [mk(g[k][0], near, true), mk(g[k][1], far, false)]) };
  };
  let season = "summer", pals = kinds.map((k) => palette(k, season)), last = null;
  const grow = (m, n) => { if (m.instanceMatrix.count >= n) return; const c = Math.ceil(n * 1.4); m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(c * 16), 16).setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c * 3), 3).setUsage(THREE.DynamicDrawUsage); };
  /* Pack what the eyes see: [{ x, y, dx, dy (the way it looks on the ground), reach, spread (cos of half its view, with room) }]. */
  function pack(eyes) {
    const pick = [[[], []], [[], []]], more = [[[], []], [[], []]];   // `more`: what the first eye does not see, after what it does, so a picture without the mirror's draws no more than it would
    for (const c of all) {
      let near = false, seen = false;
      for (const e of eyes) {
        const vx = c.x - e.x, vy = c.y - e.y, d = Math.hypot(vx, vy);
        if (d > e.reach + CELL) continue;
        if (d < CELL * 1.6 || (vx * e.dx + vy * e.dy) / d > e.spread - CELL / d) { seen = true; if (d < NEAR + CELL) near = true; }
      }
      if (!seen) continue;
      for (const t of c.list) {
        let full = false, any = false, first = false;
        for (let i = 0; i < eyes.length; i++) { const e = eyes[i], vx = t.x - e.x, vy = t.y - e.y, d = Math.sqrt(vx * vx + vy * vy); if (d > e.reach) continue; if (d > 40 && (vx * e.dx + vy * e.dy) / d < e.spread - 6 / d) continue; any = true; if (i === 0) first = true; if (near && d < NEAR) full = true; }
        if (any) (first ? pick : more)[t.kind === "maple" ? 1 : 0][full ? 0 : 1].push(t);
      }
    }
    pick.forEach((two, k) => two.forEach((mine, f) => {
      const m = sets[k][f], pal = pals[k], list = more[k][f].length ? mine.concat(more[k][f]) : mine; m.userData.first = mine.length; m.userData.all = list.length; grow(m, list.length);
      const M = m.instanceMatrix.array, K = m.instanceColor.array;
      list.forEach((t, i) => {
        const s = t.h, w = s * (t.wide ?? 1), c = Math.cos(t.turn) * w, n = Math.sin(t.turn) * w, o = i * 16, p = pal[Math.floor(t.tint * pal.length) % pal.length], b = 0.86 + 0.28 * ((t.tint * 7.3) % 1), sn = t.snow ? 0.42 : 0;   // `snow`: on a side road that has it, whatever the season
        M[o] = c; M[o + 1] = 0; M[o + 2] = -n; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = s; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = n; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0; M[o + 12] = t.x; M[o + 13] = t.z; M[o + 14] = t.y; M[o + 15] = 1;
        K[i * 3] = p[0] * b * (1 - sn) + 0.80 * sn; K[i * 3 + 1] = p[1] * b * (1 - sn) + 0.85 * sn; K[i * 3 + 2] = p[2] * b * (1 - sn) + 0.90 * sn;
      });
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    }));
  }
  return {
    group, count: trees.length, sets,
    setSeason(s) { if (s === season) return; season = s; pals = kinds.map((k) => palette(k, s)); const g = s === "winter" ? G.bare : G.maple; sets[1].forEach((m, i) => { m.geometry = g[i]; }); last = null; },
    show(eyes) {
      if (!trees.length) return;
      const e = eyes[0], a = Math.atan2(e.dy, e.dx);
      /* the mirror's picture is drawn every other frame (three/mirror.js), so its eye comes and goes: a list packed for both serves the frames without it, or the whole wood was packed again and sent to the graphics chip with every picture */
      if (!(last && last.n >= eyes.length && Math.hypot(e.x - last.x, e.y - last.y) < STEP && Math.abs(Math.atan2(Math.sin(a - last.a), Math.cos(a - last.a))) < TURN && Math.abs(e.reach - last.reach) < 20)) { last = { x: e.x, y: e.y, a, n: eyes.length, reach: e.reach }; pack(eyes); }
      const rich = RICH.uRich.value > 0 && !!LEAF.tSpray.value; if (rich) deep ??= deepen();
      for (const m of sets.flat()) { m.count = eyes.length < last.n ? m.userData.first ?? 0 : m.userData.all ?? 0; m.visible = m.count > 0 && !rich; }
      if (deep) sets.forEach((two, k) => two.forEach((m, f) => { const o = deep.sets[k][f]; o.visible = rich && m.count > 0; if (!o.visible) return; o.geometry = deep.g[k && season === "winter" ? "bare" : kinds[k]][f]; o.count = m.count; o.instanceMatrix = m.instanceMatrix; o.instanceColor = m.instanceColor; }));
    },
    dispose() { for (const g of Object.values(G).flat()) g.dispose(); mat.dispose(); depth.dispose(); if (deep) { for (const g of Object.values(deep.g).flat()) g.dispose(); deep.near.dispose(); deep.far.dispose(); deep.shade.dispose(); } },
  };
}
