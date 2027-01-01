/* =====================================================================
   THE POLICE CAR, DRESSED (game/police.js; Jay, 29 December 2026: "add police/speed traps"). DRAWING ONLY. Built from the sport sedan's own model (police.js POLICE_BODY), so nothing is loaded: its paint cut along straight lines into a
   force's markings, and a light bar on its roof. An invented force's, on purpose: no real one's colours, badge or words.
     - WHITE all over (police.js POLICE_PAINT), its hood and its rear deck and tail NAVY, so it reads as police from behind as well as from ahead; a navy band along each side, a thin GOLD line over it.
     - THE BAR: a dark base across the roof, a red lens on the left and a blue one on the right, dull while it stands at its trap.
     - LIT, the two flash in turn: sprites on the car, as the horn's answer is (actors.js cueOf), which grow a little with distance so they are seen a long way off and in the mirror; after dark their colour falls on the road as well.
   Every number is [invented, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { ADD_LIGHT } from "./kit.js";
import * as TX from "./textures.js";

export const PATROL = Object.freeze({ NAVY: 0x16244a, GOLD: 0xd9a92c, RED: 0xe0202a, BLUE: 0x2350ff, BAR: Object.freeze({ L: 0.3, H: 0.13, W: 1.16 }), HZ: 2.6, GLOW: 1.5, FAR: 0.016, MOST: 7, POOL: 7, BULB: 0.34, BULB_FAR: 0.016, BULB_MOST: 3.4 });

/* Triangles cut by a plane across axis `k` at `at`: every triangle on one side or the other. `tris`: arrays of three [x, y, z, nx, ny, nz]. */
const mix = (p, q, f) => p.map((v, i) => v + (q[i] - v) * f);
function cut(tris, k, at) {
  const out = [];
  for (const t of tris) {
    const d = t.map((p) => p[k] - at), up = d.filter((x) => x > 1e-5).length, dn = d.filter((x) => x < -1e-5).length;
    if (!up || !dn) { out.push(t); continue; }
    for (const s of [1, -1]) {
      const poly = [];
      for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = d[i] * s, b = d[j] * s; if (a >= 0) poly.push(t[i]); if (a * b < 0) poly.push(mix(t[i], t[j], a / (a - b))); }
      for (let i = 1; i + 1 < poly.length; i++) out.push([poly[0], poly[i], poly[i + 1]]);
    }
  }
  return out;
}
const soupOf = (geo, m) => {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), out = [];
  for (let i = 0; i < P.count; i += 3) out.push([0, 1, 2].map((j) => { const p = v.fromBufferAttribute(P, i + j).applyMatrix4(m).toArray(), n = v.fromBufferAttribute(N, i + j).applyMatrix3(nm).normalize().toArray(); return [...p, ...n]; }));
  return out;
};
const geoOf = (tris) => { const g = new THREE.BufferGeometry(), F = (o) => new THREE.Float32BufferAttribute(tris.flatMap((t) => t.flatMap((p) => p.slice(o, o + 3))), 3); g.setAttribute("position", F(0)); g.setAttribute("normal", F(3)); return g; };
const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide, ...more });
let MATS = null;
const mats = () => (MATS ??= { navy: mat(PATROL.NAVY), gold: mat(PATROL.GOLD), base: mat(0x15171c), post: mat(0x2a2d33),
  red: [mat(0x6e1118, { roughness: 0.3 }), mat(PATROL.RED, { roughness: 0.3, emissive: PATROL.RED, emissiveIntensity: 0.9 })], blue: [mat(0x14246e, { roughness: 0.3 }), mat(PATROL.BLUE, { roughness: 0.3, emissive: PATROL.BLUE, emissiveIntensity: 0.9 })] });

const box = new THREE.BoxGeometry(1, 1, 1);
const piece = (m, sx, sy, sz, x, y, z) => { const q = new THREE.Mesh(box, m); q.scale.set(sx, sy, sz); q.position.set(x, y, z); return q; };
/* The light bar, its feet on a roof `y` high at `x`: 0 dull, 1 lit. */
export function lightBar(x, y, on = 0) {
  const { L, H, W } = PATROL.BAR, M = mats(), g = new THREE.Group();
  g.add(piece(M.post, L * 0.5, 0.06, W * 0.7, x, y + 0.02, 0), piece(M.base, L, H * 0.45, W, x, y + 0.05 + H * 0.2, 0), piece(M.base, L * 0.9, H, 0.12, x, y + 0.06 + H * 0.55, 0));
  for (const s of [-1, 1]) g.add(piece((s < 0 ? M.red : M.blue)[on], L * 0.88, H * 0.85, W / 2 - 0.1, x, y + 0.08 + H * 0.6, s * (W / 4 + 0.03)));
  return g;
}

const made = new WeakMap();
/* The police car's own template from the plain one (a Blender body, carmodels.js): [its bar dull, its bar lit]. Made once. */
export function patrolOf(tpl) {
  let pair = made.get(tpl); if (pair) return pair;
  const M = mats(), root = tpl.clone(true), painted = [];
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  root.traverse((o) => { if (o.isMesh && o.material?.name === "Paint") painted.push(o); });
  const [L] = tpl.userData.size ?? [4.5], [c0, c1, waist, top] = tpl.userData.cabin ?? [-1.35, 0.9, 0.9, 1.4], band = [waist - 0.3, waist - 0.13], line = [waist - 0.115, waist - 0.09], nose = L * 0.2, tail = -L * 0.34;
  for (const o of painted) {
    let tris = soupOf(o.geometry, inv.clone().multiply(o.matrixWorld));
    for (const [k, at] of [[0, nose], [0, tail], [1, band[0]], [1, band[1]], [1, line[0]], [1, line[1]]]) tris = cut(tris, k, at);
    const sets = { white: [], navy: [], gold: [] };
    for (const t of tris) {
      const c = [0, 1, 2, 3, 4, 5].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3), side = Math.abs(c[5]) > 0.55, flat = c[4] > 0.45, back = c[0] < tail && c[1] > band[0];
      const which = back || (flat && c[0] > nose && c[1] < waist + 0.25) ? "navy" : side && c[1] > band[0] && c[1] < band[1] ? "navy" : side && c[1] > line[0] && c[1] < line[1] ? "gold" : "white";
      sets[which].push(t);
    }
    o.removeFromParent();
    for (const [k, list] of Object.entries(sets)) if (list.length) root.add(new THREE.Mesh(geoOf(list), k === "white" ? o.material : M[k]));
  }
  const x = c0 + (c1 - c0) * 0.52;
  pair = [0, 1].map((on) => { const r = root.clone(true); r.userData = { ...tpl.userData, patrol: [x, top] }; r.add(lightBar(x, top - 0.01, on)); return r; });
  made.set(tpl, pair);
  return pair;
}

let SPR = null;
const OVER = Object.freeze({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // laid over what is behind it, the picture's own alpha left as it was (kit.js ADD_LIGHT)
const sprites = () => (SPR ??= [PATROL.RED, PATROL.BLUE].map((color) => ({
  glow: new THREE.SpriteMaterial({ color, map: TX.glow?.() ?? null, transparent: true, opacity: 1, ...ADD_LIGHT, depthWrite: false, fog: false }),
  bulb: new THREE.SpriteMaterial({ color, map: TX.bulb?.() ?? null, transparent: true, ...OVER, depthWrite: false, fog: false }),
  pool: new THREE.MeshBasicMaterial({ color, map: TX.glow?.() ?? null, transparent: true, opacity: 0.35, ...ADD_LIGHT, depthWrite: false, fog: false }),
})));
const FLAT = new THREE.PlaneGeometry(1, 1); FLAT.rotateX(-Math.PI / 2);
/* Which of the two is lit at `t` (0 red, 1 blue), each flashing twice in its turn; null between flashes. */
export const flashAt = (t, n = 0) => { const p = (((t + n * 0.13) * PATROL.HZ) % 2 + 2) % 2, half = p < 1 ? 0 : 1, f = p - half; return f < 0.34 || (f > 0.44 && f < 0.82) ? half : null; };
/* The lights over a police car `a`, drawn as `e` (actors.js): on while they are, `eye` the camera's place, `lit` night or dusk. */
export function patrolLights(e, a, t, eye, lit) {
  const on = a.police === 2 && !a.crashed; let P = e.lamps.patrol;
  if (!on) { if (P) P.visible = false; return; }
  if (!P) {
    P = new THREE.Group(); const [x, y] = e.tpl?.userData.patrol ?? [0, e.H];
    [-1, 1].forEach((s, i) => {
      const sp = new THREE.Sprite(sprites()[i].glow); sp.position.set(x, y + 0.12, s * PATROL.BAR.W * 0.27); sp.renderOrder = 4; P.add(sp);
      const q = new THREE.Mesh(FLAT, sprites()[i].pool); q.position.set(0, 0.04, s * 1.7); q.scale.set(PATROL.POOL, 1, PATROL.POOL * 0.8); q.renderOrder = 1; q.userData.effect = true; P.add(q);
      const b = new THREE.Sprite(sprites()[i].bulb); b.position.set(x, y + 0.06, s * PATROL.BAR.W * 0.27); b.renderOrder = 3; b.userData.bulb = true; P.add(b);   // the lamp itself: by day the glow is lost against a pale sky, in the mirror above all
    });
    e.root.add(P); e.lamps.patrol = P;
  }
  P.visible = true;
  const which = flashAt(t, a.n ?? 0), r = e.root.position, d = eye ? Math.hypot(r.x - eye.x, r.z - eye.z) : 0, size = Math.min(PATROL.MOST, Math.max(PATROL.GLOW, d * PATROL.FAR));
  const bulb = Math.min(PATROL.BULB_MOST, Math.max(PATROL.BULB, d * PATROL.BULB_FAR));
  P.children.forEach((o, i) => { o.visible = which === Math.floor(i / 3) && (o.isSprite || lit); if (o.isSprite) { const w = o.userData.bulb ? bulb : size; o.scale.set(w, w, 1); } });
}
