/* =====================================================================
   THE STRIP BEHIND A SNOW PLOW, DRAWN (Jay, 24 December 2026: "Add plows"; game/plow.js). The road itself, dark and wet, BLADE m wide down the plow's lane, with ragged edges where the snow has crumbled back and a low bank thrown up along its right.
   It starts at the plow's blade (Jay, 24 December, having driven it: "the snow disappears right at the back of the plow though which is very visible"): its last piece is laid afresh every frame, up to the blade of the plow as drawn.
   It is read from the sim's own strip (sim/tracks.js `world.strips`, laidAt), so it is where the grip is, and it goes back to snow as the sim fills it (PLOW_FILL).

   ONE STRIP OF PIECES, ONE SIZE, as the tracks are (snowtracks.js): PIECES pieces of STEP m, laid as the plow drives, the oldest used again; one draw a frame, and only what was laid since the last frame is sent. It lies over the tracks, for
   the blade has taken those with the snow; and it leaves the picture's own alpha as it was, which the Night Raster's pass reads.
   ===================================================================== */
import * as THREE from "three";
import { TRACKS, SNOW_ROAD, DEEP_ROAD, SCRAPED, laidAt } from "../../sim/tracks.js";
import { stripAt } from "../plow.js";
import { placeOn } from "../../sim/bare.js";

export const PIECES = 1024, STEP = 4;   // about three roads of it; m
const BACK = 2;   // m the pieces that stay end short of the blade in the sim, which can be a tick ahead of the picture [instrument]
const UP = 0.06, H = TRACKS.BLADE / 2;   // m above the road: over the tracks (snowtracks.js UP)
/* Across it, m from its middle: how high, m, how much of it is road (1) or snow (0), and the way it faces. */
const ROW = [[-H - 0.12, 0, 0, 0], [-H + 0.12, 0, 1, 0], [H - 0.12, 0, 1, 0], [H + 0.02, 0.02, 0, -0.5], [H + 0.28, 0.3, 0, 0], [H + 0.75, 0, 0, 0.6]].map(([x, up, road, tilt]) => ({ x, up, road, tilt }));
const V = ROW.length * 2, QUADS = ROW.length - 1;
const rag = (u, k) => 0.09 * Math.sin(u * 0.83 + k * 2.1) + 0.06 * Math.sin(u * 2.17 + k);

const rowOf = (p, u, t) => { const h = ((p.rot ?? 0) * Math.PI) / 180; return { x: p.x, y: p.y, z: p.z ?? 0, cs: Math.cos(h), sn: Math.sin(h), u, t }; };

export function newPlowStrip(scene) {
  const pos = new Float32Array(PIECES * V * 3), col = new Float32Array(PIECES * V * 3), nor = new Float32Array(PIECES * V * 3), born = new Float32Array(PIECES * V), idx = new Uint16Array(PIECES * QUADS * 6);
  for (let i = 0; i < PIECES; i++) for (let q = 0; q < QUADS; q++) { const o = i * V + q, n = ROW.length; idx.set([o, o + 1, o + n, o + n, o + 1, o + n + 1], (i * QUADS + q) * 6); }
  const geo = new THREE.BufferGeometry(), A = { position: new THREE.BufferAttribute(pos, 3), color: new THREE.BufferAttribute(col, 3), normal: new THREE.BufferAttribute(nor, 3), born: new THREE.BufferAttribute(born, 1) };
  for (const [name, a] of Object.entries(A)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); }
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
  const now = { value: 0 }, snow = new THREE.Color(), road = new THREE.Color(SCRAPED), bank = new THREE.Color(0xeef3f8), C = new THREE.Color();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, depthWrite: false,
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.onBeforeCompile = (s) => {
    s.uniforms.tNow = now;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float born;\nuniform float tNow;\nvarying float vA;").replace("#include <color_vertex>", `#include <color_vertex>\nvA = exp(-max(0.0, tNow - born) / ${TRACKS.PLOW_FILL.toFixed(1)});`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vA;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vA;");
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -0.5;   // after the tracks, before the lamps' glows and beams
  mesh.userData.kind = "plow-strip";
  scene.add(mesh);   // there from the start with nothing in it, so its shader is ready before the first plow
  const at = new Map(), spent = { pieces: 0, tip: 0 };   // each road's strip as drawn: { n, u, from: the last row }
  let next = 0, laid = 0;

  const put = (a, b) => {
    const o = next * V; let k = 0;
    for (const q of [a, b]) for (const [j, r] of ROW.entries()) {
      const i = (o + k) * 3, x = r.x + rag(q.u, j) * (j === 5 ? 2 : 1), up = r.up * (1 + 2 * rag(q.u * 1.7, 9));
      pos[i] = q.x - q.sn * x; pos[i + 2] = q.y + q.cs * x; pos[i + 1] = q.z + UP + up + (api.lift ? api.lift(pos[i], pos[i + 2]) : 0);
      const nx = r.tilt, m = Math.hypot(nx, 1); nor[i] = (-q.sn * nx) / m; nor[i + 1] = 1 / m; nor[i + 2] = (q.cs * nx) / m;
      C.copy(r.road ? road : j >= 3 ? bank : snow); col[i] = C.r; col[i + 1] = C.g; col[i + 2] = C.b;
      born[o + k] = q.t; k++;
    }
    next = (next + 1) % PIECES; laid = Math.min(PIECES, laid + 1);
  };
  const api = {
    mesh, spent, lift: null,   // `lift` (x, y): what a banked bend adds to the road's height (game/bank.js)
    get laid() { return laid; },
    /* One frame: `world` the sim's, or null off the snow; `poses`, every vehicle as drawn. */
    update(world, t, poses = []) {
      now.value = t;
      const from = next, plow = world?.actors.find((a) => a.plow && !a.crash), on = plow && placeOn(world, plow), pose = on && poses.find((q) => q.id === plow.id); let n = 0, tip = 0;
      for (const [id, s] of Object.entries(world?.strips ?? {})) {
        let d = at.get(id);
        if (!d || d.n !== s.n) at.set(id, (d = { n: s.n, u: s.from, row: null }));
        const work = pose && on.road === id, end = work ? s.to - BACK : s.to;
        snow.setHex(world.deep?.includes(id) ? DEEP_ROAD : SNOW_ROAD);
        for (; d.u <= end && n < PIECES - 1; d.u += STEP) {
          const p = stripAt(world.course, id, d.u);
          if (!p) continue;
          const row = rowOf(p, d.u, laidAt(world, id, d.u, s.x) || t);
          if (d.row) { put(d.row, row); n++; }
          d.row = row;
        }
        /* the last few metres, up to the blade where the plow is drawn: written over the next piece's place, which is not used up */
        const mid = work && d.row ? stripAt(world.course, id, on.u) : null;
        if (mid) {
          const h = ((mid.rot ?? 0) * Math.PI) / 180, u = on.u + plow.plow.reach + (pose.x - mid.x) * Math.cos(h) + (pose.y - mid.y) * Math.sin(h), p = u > d.row.u + 0.05 ? stripAt(world.course, id, u) : null;
          if (p) { const was = [next, laid]; put(d.row, rowOf(p, u, t)); [next, laid] = was; tip = 1; }
        }
      }
      if (!n && !tip) { if (spent.tip) geo.setDrawRange(0, laid * QUADS * 6); spent.pieces = spent.tip = 0; return; }
      spent.pieces = n; spent.tip = tip; const all = n + tip;
      for (const a of Object.values(A)) {
        const size = a.itemSize * V;
        a.clearUpdateRanges();
        if (from + all <= PIECES) a.addUpdateRange(from * size, all * size); else { a.addUpdateRange(from * size, (PIECES - from) * size); a.addUpdateRange(0, (from + all - PIECES) * size); }
        a.needsUpdate = true;
      }
      geo.setDrawRange(0, Math.min(PIECES, laid + tip) * QUADS * 6);
    },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
  return api;
}
