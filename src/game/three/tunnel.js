/* =====================================================================
   THE TUNNEL THROUGH THE MOUNTAIN (game/places.js tunnelsFor says where; Jay, 23 December 2026: "Add a tunnel first"): a bore with tiled walls and a concrete vault over the whole road, a stone front at each mouth in a cliff, the hill
   carried over the top with its woods, and lamps along the crown.

   ITS LIGHT IS ITS OWN. Inside it is as bright at noon as at midnight, which no light of the scene's can give, so the lining and the road through it are painted with the lamps' light in their shaders (`tunLight`: a pool a lamp, and
   the daylight that comes in at the mouths, which is the time of day's). Outside, nothing changes. The haze reaches a tunnel's inside only as far as its mouth (TUN.gate). Sizes [invented, from Ontario's and Quebec's road tunnels: walls
   tiled to about 3.5 m, the crown about 7.5].
   ===================================================================== */
import * as THREE from "three";
import { uOf } from "../sections.js";
import { LEFT } from "./site.js";
import { LAYER, TUN, TUN_GLSL, tunFog, mixHex } from "./kit.js";
import { RASTER } from "../nightraster/palette.js";
import { wornLining } from "./wear.js";

export const WALL = 3.4, LAMP_EVERY = 10, FRONT = 1.6, HEAD = 9.6;   // m: the tiled walls' height, between lamps, the stone front's thickness, its height over the road
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/* The bore's shape at u, from the foot of the left wall over to the foot of the right one: [off, height over the road]. */
export function profile(site, u, n = 10) {
  const l = -site.left(u), r = site.solid(u), c = (l + r) / 2, h = (r - l) / 2, rise = 4.2, out = [[l, -0.1], [l, 0.9], [l, WALL]];
  for (let k = 1; k < n; k++) { const a = Math.PI * (1 - k / n); out.push([c + h * Math.cos(a), WALL + rise * Math.sin(a) ** 0.8]); }
  out.push([r, WALL], [r, 0.9], [r, -0.1]);
  return out;
}

export function buildTunnels({ site, of, ground, plantTop, seed = 1 }) {
  const meshes = [], R = rnd(seed), lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, Z = site.roadZ;
  const BASE = lin(0x55534e), TILE = lin(0xd9d2bf), BAND = lin(0x2f5f78), VAULT = lin(0x8b857a), FLOOR = lin(0x6f6b63), GLOW = [1, 1, 1];
  for (const t of site.lay.tunnels ?? []) {
    const a = t.at, b = t.at + t.length, inn = (u) => Math.max(a, Math.min(b, u)), V = (u, off, z) => { const p = site.spot(u, off); return [p.x, Z(inn(u)) + z, p.y]; }, pos = [], col = [], tun = [];
    const quad = (A, B, C, D, c, e) => { for (const [p, q] of [[A, 0], [B, 1], [C, 1], [A, 0], [C, 1], [D, 0]]) { pos.push(...p); col.push(...c); tun.push(...e[q]); } };
    const end = (d) => Math.exp(-Math.max(0, Math.min(d, t.length - d)) / 16);
    const from = -FRONT, to = t.length + FRONT, n = Math.round((to - from) / 4);
    for (let i = 0; i < n; i++) {
      const d0 = from + ((to - from) * i) / n, d1 = from + ((to - from) * (i + 1)) / n, P = profile(site, inn(a + d0)), Q = profile(site, inn(a + d1)), m = P.length - 1;
      const e = (k) => [[d0, end(d0), k], [d1, end(d1), k]];
      for (let j = 0; j < m; j++) {
        const low = j === 0 || j === m - 1, wall = j === 1 || j === m - 2, mid = 1 - Math.abs((j + 0.5) / m - 0.5) * 2;   // mid: 1 at the crown
        const p = (u, W, k) => V(u, W[k][0], W[k][1]);
        if (wall) {   // the tiles, with a blue band along them
          const cut = (W, k, z) => [W[k][0], z], lo = j === 1 ? 1 : m - 1, hi = j === 1 ? 2 : m - 2, rows = [[0.9, 2.5, TILE], [2.5, 2.8, BAND], [2.8, WALL, TILE]];
          for (const [z0, z1, c] of rows) quad(V(a + d0, ...cut(P, lo, z0)), V(a + d1, ...cut(Q, lo, z0)), V(a + d1, ...cut(Q, hi, z1)), V(a + d0, ...cut(P, hi, z1)), c, e(0.95));
        } else quad(p(a + d0, P, j), p(a + d1, Q, j), p(a + d1, Q, j + 1), p(a + d0, P, j + 1), low ? BASE : VAULT, e(low ? 0.8 : 0.45 + 0.75 * mid));
      }
      /* the floor between the pavement and the walls */
      const er = [site.edge(a + d0) - 4, site.edge(a + d1) - 4];
      quad(V(a + d0, er[0], -0.05), V(a + d1, er[1], -0.05), V(a + d1, Q[m][0], -0.03), V(a + d0, P[m][0], -0.03), FLOOR, e(0.9));
      quad(V(a + d0, -LEFT + 0.6, -0.05), V(a + d1, -LEFT + 0.6, -0.05), V(a + d1, Q[0][0], -0.03), V(a + d0, P[0][0], -0.03), FLOOR, e(0.9));
    }
    /* the lamps: two rows along the crown */
    for (let d = LAMP_EVERY / 2; d < t.length; d += LAMP_EVERY) for (const s of [-1, 1]) {
      const P = profile(site, a + d), c = (P[0][0] + P[P.length - 1][0]) / 2, h = (P[P.length - 1][0] - P[0][0]) / 2, o = c + s * h * 0.36, z = WALL + 4.2 * Math.sqrt(1 - 0.36 ** 2) ** 0.8 - 0.12, e = [[d, 0, -1], [d, 0, -1]];
      quad(V(a + d - 0.9, o - 0.32, z), V(a + d + 0.9, o - 0.32, z), V(a + d + 0.9, o + 0.32, z), V(a + d - 0.9, o + 0.32, z), GLOW, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("tun", new THREE.Float32BufferAttribute(tun, 3));
    const o = new THREE.Mesh(g, wornLining(liningMaterial())); o.userData = { kind: "tunnel" }; o.castShadow = o.receiveShadow = false; meshes.push(o);

    /* THE HILL OVER IT, and the cliff at each mouth: poured with the rest of the roadside, so they take the season and the sun */
    const outs = [75, 56, 40, 27, 15, 6, 1], rows = Math.round(t.length / 9), cols = (u) => [...outs.map((d) => -site.left(u) - d), (site.solid(u) - site.left(u)) / 2, ...outs.map((d) => site.solid(u) + d).reverse()];
    const grid = Array.from({ length: rows + 1 }, (_, i) => { const u = a + (t.length * i) / rows, C = cols(u); return C.map((off, k) => { const p = site.spot(u, off), z = k === 0 || k === C.length - 1 ? ground(p.x, p.y) - 3 : site.top(u, off) + (R() - 0.5) * 1.6; return [p.x, z, p.y]; }); });
    for (let i = 0; i < rows; i++) { const P = of(a + (t.length * (i + 0.5)) / rows); for (let k = 0; k + 1 < grid[i].length; k++) P.quad(grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k + 1], mixHex(0xbababf, 0x8f8f94, R() * 0.5), LAYER.turf, i * 0.6, k, (i + 1) * 0.6, k + 1); }
    for (const [s, u0, row] of [[-1, a, grid[0]], [1, b, grid[rows]]]) {
      const P = of(s < 0 ? u0 + 1 : u0 - 1), l = -site.left(u0) - 2.8, r = site.solid(u0) + 2.8, U = u0 + s * FRONT, C = cols(u0);
      const land = (off, u) => { const p = site.spot(u, off); return ground(p.x, p.y) - Z(u0); }, W = (u, off, z) => { const p = site.spot(u, off); return [p.x, Z(u0) + z, p.y]; };
      /* the cliff: from the land (or the top of the stone front) to the hill's edge, in broken faces */
      const xs = []; for (let k = 0; k + 1 < C.length; k++) { const m = Math.max(1, Math.round((C[k + 1] - C[k]) / 5)); for (let q = 0; q < m; q++) xs.push([k, q / m]); } xs.push([C.length - 2, 1]);
      const offs = [...xs.map(([k, f]) => C[k] + (C[k + 1] - C[k]) * f).filter((o) => Math.min(Math.abs(o - l), Math.abs(o - r)) > 1.2), l - 0.02, l + 0.02, r - 0.02, r + 0.02].sort((p, q) => p - q);   // straight down beside the stone front, with no gap
      const face = offs.map((off) => {
        let k = 0; while (k + 2 < C.length && C[k + 1] < off) k++;
        const f = (off - C[k]) / (C[k + 1] - C[k]), by = Math.min(Math.abs(off - l), Math.abs(off - r)) < 0.1, topY = row[k][1] + (row[k + 1][1] - row[k][1]) * f, over = off > l && off < r, tp = site.spot(u0, off), base = over ? HEAD - 0.4 : Math.min(land(off, u0 + s * 6), land(off, u0)) - 1, hi = topY - Z(u0);
        return [0, 0.34, 0.7, 1].map((v, j) => (j === 3 ? [tp.x, topY, tp.y] : W(u0 + s * (by ? 1 - v : (over ? 0.6 : 4.2) * (1 - v) + (j ? R() * 1.8 : 0)), off + (j && !by ? (R() - 0.5) * 1.6 : 0), base + (hi - base) * v)));
      });
      for (let i = 0; i + 1 < face.length; i++) for (let j = 0; j < 3; j++) { const c = () => mixHex(0x9a8f88, [0x5f5a56, 0xc9bcb0, 0x7f7670][Math.floor(R() * 3)], R() * 0.5), r0 = i * 0.33, v0 = j * 0.3; P.tri(face[i][j], face[i + 1][j], face[i + 1][j + 1], c(), LAYER.rock, [r0, v0, r0 + 0.33, v0, r0 + 0.33, v0 + 0.3]); P.tri(face[i][j], face[i + 1][j + 1], face[i][j + 1], c(), LAYER.rock, [r0, v0, r0 + 0.33, v0 + 0.3, r0, v0 + 0.3]); }
      /* the stone front: a slab with the bore cut out of it, a lighter ring round the opening, a coping along its top */
      const A = profile(site, u0), cx = (A[0][0] + A[A.length - 1][0]) / 2, out = ([x, z]) => { if (z <= WALL + 1e-6) return [x < cx ? l : r, z]; const dx = x - cx, dz = z - WALL, k = Math.min(Math.abs(dx) > 1e-6 ? ((dx < 0 ? cx - l : r - cx) / Math.abs(dx)) : Infinity, dz > 1e-6 ? (HEAD - WALL) / dz : Infinity); return [cx + dx * k, WALL + dz * k]; };
      const grow = ([x, z], k) => [cx + (x - cx) * (1 + k / (r - cx)), z > WALL ? z + k * Math.min(1, (z - WALL) / 2) : z];
      for (let i = 0; i + 1 < A.length; i++) {
        const o0 = out(A[i]), o1 = out(A[i + 1]), g0 = grow(A[i], 0.8), g1 = grow(A[i + 1], 0.8), q = [g0, g1, o1, o0], uv = (...k) => k.flatMap((m) => [q[m][0] / 5, q[m][1] / HEAD]);
        P.tri(W(U, ...q[0]), W(U, ...q[1]), W(U, ...q[2]), 0xc3bbae, LAYER.portal, uv(0, 1, 2)); P.tri(W(U, ...q[0]), W(U, ...q[2]), W(U, ...q[3]), 0xc3bbae, LAYER.portal, uv(0, 2, 3));
        if (o0[1] < HEAD - 0.01 !== o1[1] < HEAD - 0.01) P.tri(W(U, ...o0), W(U, ...o1), W(U, o0[0] < cx ? l : r, HEAD), 0xc3bbae, LAYER.portal, [o0[0] / 5, o0[1] / HEAD, o1[0] / 5, o1[1] / HEAD, (o0[0] < cx ? l : r) / 5, 1]);   // the corner between two of the fan's
        P.quad(W(U, ...A[i]), W(U, ...A[i + 1]), W(U, ...g1), W(U, ...g0), i % 2 ? 0xf2ebdc : 0xddd5c6, LAYER.ring);   // the ring lies flush: standing proud, Night Raster drew a dot at every joint of it
      }
      for (const [p, q] of [[l, A[0][0]], [A[A.length - 1][0], r]]) P.quad(W(U, p, -2), W(U, q, -2), W(U, q, 0), W(U, p, 0), 0xc3bbae, LAYER.portal, p / 5, 0, q / 5, 0.01);   // its feet, down into the bank
      /* the top and the sides */
      P.quad(W(U, l, HEAD), W(U, r, HEAD), W(u0 - s * 1, r, HEAD), W(u0 - s * 1, l, HEAD), 0xb5ad9f, LAYER.concrete);
      for (const x of [l, r]) P.quad(W(U, x, -2), W(u0 - s * 1, x, -2), W(u0 - s * 1, x, HEAD), W(U, x, HEAD), 0xa89f92, LAYER.concrete);
      P.quad(W(U + s * 0.35, l - 0.4, HEAD - 0.55), W(U + s * 0.35, r + 0.4, HEAD - 0.55), W(U + s * 0.35, r + 0.4, HEAD + 0.15), W(U + s * 0.35, l - 0.4, HEAD + 0.15), 0xd3ccbe, LAYER.concrete, 0, 0, 5, 0.3);
      P.quad(W(U + s * 0.35, l - 0.4, HEAD + 0.15), W(U + s * 0.35, r + 0.4, HEAD + 0.15), W(U, r + 0.4, HEAD + 0.15), W(U, l - 0.4, HEAD + 0.15), 0xe0dacd);
    }
    /* the woods on top */
    for (let u = a + 4; u < b - 3; u += 5) for (let k = 0; k < 3; k++) { const off = -site.left(u) - 3 + R() * (site.solid(u) + site.left(u) + 6); if (R() < 0.8) plantTop(u + R() * 4, off, 8 + R() * 9, R() < 0.74 ? "spruce" : "maple"); }
  }
  return meshes;
}

function liningMaterial() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTunSky = TUN.sky; s.uniforms.uTunGate = TUN.gate;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 tun;\nvarying vec3 vTun;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTun = tun;");
    s.fragmentShader = tunFog(s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vTun;\n${TUN_GLSL}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nif (vTun.z < -0.5) diffuseColor.rgb = vec3(2.6, 2.1, 1.35); else { diffuseColor.rgb *= tunLight(vTun) * vTun.z; }")
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = ${RASTER.tunnelAlpha.toFixed(2)};`), "true");
  };
  return m;
}

/* The road's own meshes by a tunnel: how far along it each corner is, and 1000 more than the metres it is inside (less, outside), so a mesh without this reads as far from any (`tun`, read by kit.js quiet). */
export function shadeRoads(site, root, mats) {
  if (!site.lay.tunnels?.length) return 0;
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !mats.includes(o.material)) return;
    const p = o.geometry.attributes.position, tun = new Float32Array(p.count * 3); let near = 0;
    /* the place along the road's own line, as the lining is laid: where it winds, the straight's own u is a few metres off */
    for (let i = 0; i < p.count; i++) {
      const q = site.unroll(p.getX(i), p.getZ(i)); if (Math.abs(q.off) > 40) continue;
      const b = site.bore(uOf(p.getX(i), p.getZ(i), site.lay)); tun[i * 3] = b.d; tun[i * 3 + 1] = Math.max(0, 1000 + b.m); if (b.m > -3) near++;
    }
    if (near) { o.geometry.setAttribute("tun", new THREE.BufferAttribute(tun, 3)); n += near; }
  });
  return n;
}
