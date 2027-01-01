/* =====================================================================
   MONTE'S, DRAWN (game/lot.js says where everything is; station.js, the rules; Jay, 30 December 2026: "I'm thinking of a huge Buc-ees type deal ... Think much grander"): the lot, 72 pumps under one canopy, a store as long as a city block with
   its front all lit, a bronze moose at the door, lights strung over the show row, and a sign 44 m tall that is seen from the highway. Built in the places' own material (kit.js), so every look, hour and season treats it as they treat a building.
   What moves on it is three/lotlife.js's. The name, the moose and every size are made up [mine, for Jay].
   ===================================================================== */
import * as THREE from "three";
import { YARD } from "../yard.js";
import { BAY, DESK, BOARD, lotOf, PUMPS, STORE, SHOW, PIT, PARKED } from "../lot.js";
import { bronzeMoose, pumpGear } from "./folk.js";
import { hazed } from "./farland.js";
import { MATTE } from "./bloom.js";
import { Pour, box, drum, gable, frame, pointIn, LAYER } from "./kit.js";

const WHITE = 0xeef0f0, RED = 0xe0322a, GOLD = 0xffc23a, STEEL = 0x8f979d, WARM = 0xffe2ae, COOL = 0xf4f8ff, DARK = 0x23262b, STONE = 0xb7a58c, BRONZE = 0x8a5a2c, GREEN = 0x2f5d3a;
export const SIGN = Object.freeze({ d: YARD.FROM - 8, e: 11, high: 44, r: 7.2 });

/* THE LETTERS, as strokes on a grid 4 wide and 6 tall, each drawn as a tube of light. */
const FONT = {
  B: [[0, 0, 0, 6, 3, 6, 4, 5, 3, 3.2, 0, 3.2], [3, 3.2, 4, 1.6, 3, 0, 0, 0]], F: [[0, 0, 0, 6, 4, 6], [0, 3, 3, 3]], K: [[0, 0, 0, 6], [4, 6, 0, 2.6], [1.2, 3.4, 4, 0]], W: [[0, 6, 1, 0, 2.2, 3.6, 3.4, 0, 4.4, 6]], "0": [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], "3": [[0, 5, 1, 6, 3, 6, 4, 5, 3, 3.2, 1.4, 3.2], [3, 3.2, 4, 1.4, 3, 0, 1, 0, 0, 1]],
  A: [[0, 0, 2, 6, 4, 0], [0.8, 2.2, 3.2, 2.2]], C: [[4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5]], D: [[0, 0, 0, 6, 2.5, 6, 4, 4.5, 4, 1.5, 2.5, 0, 0, 0]], E: [[4, 0, 0, 0, 0, 6, 4, 6], [0, 3, 3, 3]], G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2.4, 3]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 3.6, 0]], M: [[0, 0, 0, 6, 2.2, 2.6, 4.4, 6, 4.4, 0]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 3.7, 3, 2.8, 0, 2.8]],
  R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 3.8, 3, 3, 0, 3], [2, 3, 4, 0]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3.2, 3, 2.8, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]], T: [[2, 0, 2, 6], [0, 6, 4, 6]], U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]], V: [[0, 6, 2, 0, 4, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]], "2": [[0, 5, 1, 6, 3, 6, 4, 5, 4, 3.8, 0, 0, 4, 0]], "4": [[3, 0, 3, 6, 0, 2, 4, 2]], "7": [[0, 6, 4, 6, 1.6, 0]], "'": [[0.5, 6, 0.2, 4.6]], " ": [], "&": [[4, 0, 1, 4.2, 1.2, 5.6, 2, 6, 2.8, 5.4, 2.6, 4.4, 0.4, 2.2, 0.2, 1, 1.2, 0, 2.6, 0, 4, 2]],
};
const wide = (c) => (c === "M" || c === "W" ? 4.4 : c === "'" ? 0.7 : c === "I" ? 4 : c === " " ? 2.4 : 4), GAP = 1.35;
export const lettersWide = (text, tall) => ([...text].reduce((w, c) => w + wide(c) + GAP, -GAP) * tall) / 6;
/* A tube of light from a to b, two points of a plane given by `at(x, y)` (three's own [x, up, y]), `t` m thick. */
function tube(P, at, x0, y0, x1, y1, t, hex) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, ux = (dx / l) * t * 0.42, uy = (dy / l) * t * 0.42, nx = (-dy / l) * t * 0.5, ny = (dx / l) * t * 0.5;
  P.quad(at(x0 - ux + nx, y0 - uy + ny), at(x0 - ux - nx, y0 - uy - ny), at(x1 + ux - nx, y1 + uy - ny), at(x1 + ux + nx, y1 + uy + ny), hex, LAYER.lamp);
}
const strokes = (P, at, list, sx, sy, x, y, t, hex) => { for (const l of list) for (let i = 0; i + 3 < l.length; i += 2) tube(P, at, x + l[i] * sx, y + l[i + 1] * sy, x + l[i + 2] * sx, y + l[i + 3] * sy, t, hex); };
/* `text`, `tall` m high, its middle at x = 0 and its foot at y */
export function letters(P, at, text, tall, y, t, hex) { const k = tall / 6; let x = -lettersWide(text, tall) / 2; for (const c of text) { strokes(P, at, FONT[c] ?? [], k, k, x, y, t, hex); x += (wide(c) + GAP) * k; } }
/* THE MOOSE, from in front, in a circle of 1: two broad antlers, a long nose, ears. */
const HEAD = [[-0.2, 0.18, -0.26, -0.1, -0.2, -0.52, -0.1, -0.72, 0.1, -0.72, 0.2, -0.52, 0.26, -0.1, 0.2, 0.18, 0, 0.24, -0.2, 0.18], [-0.24, 0.06, -0.44, 0.1, -0.24, -0.06], [0.24, 0.06, 0.44, 0.1, 0.24, -0.06]];
const ANTLER = [[0.14, 0.24, 0.3, 0.32, 0.42, 0.24, 0.78, 0.2, 0.9, 0.34, 0.8, 0.42, 0.86, 0.62, 0.7, 0.56, 0.66, 0.76, 0.54, 0.6, 0.44, 0.72, 0.38, 0.5, 0.24, 0.42, 0.14, 0.24]], EYES = [[-0.12, 0.0, -0.09, -0.03], [0.12, 0.0, 0.09, -0.03]], NOSE = [[-0.08, -0.56, -0.05, -0.58], [0.08, -0.56, 0.05, -0.58]];
export function moose(P, at, r, y, t, bone = GOLD, face = WARM) { strokes(P, at, HEAD, r, r, 0, y, t, face); strokes(P, at, ANTLER, r, r, 0, y, t, bone); strokes(P, at, ANTLER, -r, r, 0, y, t, bone); strokes(P, at, [...EYES, ...NOSE], r, r, 0, y, t * 1.2, RED); }

/* A panel of light looking down, sx by sz, at height y. */
const downlight = (P, f, x, y, z, sx, sz) => { const a = sx / 2, b = sz / 2; P.quad(pointIn(f, x - a, y, z - b), pointIn(f, x + a, y, z - b), pointIn(f, x + a, y, z + b), pointIn(f, x - a, y, z + b), COOL, LAYER.lamp); };

/* `roads`: the scene's; `ids`: the side roads with one (station.js stationRoads); the rest as three/places.js has them. `group`: where its meshes go; `kit`: the places' material. Returns its lamps, for the pools they throw (lamps.js), and the lots. */
export function buildGas({ roads, ids, group, kit, mat, Buf, add, S_ASPH, before }) {
  const lamps = [], lots = [], kids = [];
  for (const id of ids) {
    const road = roads.find((q) => String(q.id) === id); if (!road) continue;
    const lot = lotOf(road), swap = [], N = new Pour(), B = new Pour(), F = (d, e = 0) => { const p = lot.spot(d, e); return frame(p.x, p.y, p.z, p.h); };   // N: what is near by; B: what is big, seen from far off
    const lamp = (d, e, h, r) => { const p = lot.spot(d, e); lamps.push({ x: p.x, y: p.y, z: p.z, h, r, px: { x: p.x, y: p.y }, pz: p.z, gx: 0, gy: 0 }); };

    /* ---- the pavement, its curb and its paint ---- */
    { const b = new Buf(S_ASPH), w = new Buf(), y = new Buf(), q = (d, e, up = 0) => { const p = lot.spot(d, e); return { x: p.x, y: p.y, z: p.z + up }; }, D = 10, R = 5;
      for (let d = YARD.FROM; d < YARD.TO; d += D) for (let k = 0; k < R; k++) { const e0 = -0.4 + (k * (YARD.DEEP + 0.4)) / R, e1 = -0.4 + ((k + 1) * (YARD.DEEP + 0.4)) / R; b.poly([q(d, e0, -0.035), q(d + D, e0, -0.035), q(d + D, e1, -0.035), q(d, e1, -0.035)]); }
      const line = (B1, d0, e0, d1, e1, t = 0.13) => B1.line(q(d0, e0), q(d1, e1), t, 0.012);
      for (let i = 0; i <= SHOW.N; i++) { const d = SHOW.FROM + (i - 0.5) * SHOW.STEP; line(w, d - 0.75, SHOW.E - 3, d + 1.05, SHOW.E + 3); }
      for (let d = PARKED.FROM - PARKED.STEP / 2; d < 698; d += PARKED.STEP) if (Math.abs(d - DESK.d) > DESK.WIDE / 2 + 1) line(w, d, PARKED.E - 2.7, d, PARKED.E + 2.7);
      for (let d = 400; d < 526; d += PARKED.STEP * 1.02) { line(w, d, 112, d, 117.5); }
      for (let d = YARD.FROM + 26; d < 528; d += 9) line(y, d, 9.2, d + 4, 9.2);   // the way in
      for (let d = 530; d < 700; d += 9) line(y, d, 48 + 4.4, d + 4, 52.4);
      add(new THREE.Mesh(b.geometry(), mat.asphalt)).userData = { kind: "road", data: { id: `lot-${id}` } }; for (const [m, g] of [[mat.white, w], [mat.yellow, y]]) add(new THREE.Mesh(g.geometry(), m)).userData = { kind: "paint" };
      const rim = (d0, e0, d1, e1) => { const a = q(d0, e0), c = q(d1, e1), z = 0.16; N.quad([a.x, a.z + z, a.y], [c.x, c.z + z, c.y], [c.x, c.z - 2.4, c.y], [a.x, a.z - 2.4, a.y], 0xbdb9b0, LAYER.concrete, 0, 0, 1.6, 0.8); };
      for (let d = YARD.FROM; d < YARD.TO; d += D) rim(d, YARD.DEEP, d + D, YARD.DEEP); for (const d of [YARD.FROM, YARD.TO]) for (let e = 4; e < YARD.DEEP; e += 12) rim(d, e, d, Math.min(YARD.DEEP, e + 12)); }

    /* ---- THE CANOPY: in lengths of a pump's step, so it bends with the road; a red band of light along both sides and gold under it, a light over every car ---- */
    { const { FROM, STEP, COLS, ROWS, CANOPY: [e0, e1], UNDER } = PUMPS, em = (e0 + e1) / 2, deep = e1 - e0, long = STEP + 0.8;
      const gear = [];
      for (let c = 0; c < COLS; c++) {
        const d = FROM + (c + 0.5) * STEP, f = F(d, 0), u = UNDER, ends = (c === 0 ? 8 : 0) + (c === COLS - 1 ? 2 : 0);
        box(B, f, 0, u, em, long, 1.5, deep, WHITE, { sides: 5 + ends, roof: 0xd4d7d8 });
        for (const s of [e0, e1]) { box(B, f, 0, u + 0.42, s, long, 0.62, 0.2, RED, { skin: "lamp", roof: null, sides: s === e0 ? 1 : 4 }); box(B, f, 0, u + 0.12, s, long, 0.14, 0.24, GOLD, { skin: "lamp", roof: null, sides: s === e0 ? 1 : 4 }); }
        for (const [on, x] of [[c === 0, -long / 2], [c === COLS - 1, long / 2]]) if (on) { box(B, f, x, u + 0.42, em, 0.2, 0.62, deep, RED, { skin: "lamp", roof: null }); box(B, f, x, u + 0.12, em, 0.24, 0.14, deep, GOLD, { skin: "lamp", roof: null }); }
        N.quad(pointIn(f, -long / 2, u - 0.02, e0), pointIn(f, long / 2, u - 0.02, e0), pointIn(f, long / 2, u - 0.02, e1), pointIn(f, -long / 2, u - 0.02, e1), 0xdfe3e4);
        for (const e of ROWS) {
          for (const z of [-PUMPS.SIDE, PUMPS.SIDE]) for (const x of [-3.2, 3.2]) downlight(N, f, x, u - 0.05, e + z, 1.9, 0.95);
          box(N, f, 0, 0, e, 6.6, 0.18, 1.3, 0xc9c5bb); box(N, f, 0, 0, e, 0.55, u, 0.55, WHITE, { roof: null });
          for (const x of [-2, 2]) { gear.push([pointIn(f, x, 0, e), pointIn(f, x + 1, 0, e), pointIn(f, x, 0, e + 1)]); box(N, f, x, 0.18, e, 1.05, 1.9, 0.62, x < 0 ? RED : DARK); box(N, f, x, 1.22, e, 0.84, 0.56, 0.68, COOL, { skin: "lamp", roof: null, sides: 5 }); box(N, f, x, 2.08, e, 1.2, 0.34, 0.74, GOLD, { skin: "lamp", roof: WHITE }); for (const s of [-1, 1]) box(N, f, x + 0.3, 0.62, e + s * 0.36, 0.1, 0.62, 0.1, DARK, { roof: null }); }
          for (const x of [-3.1, 3.1]) drum(N, f, x, 0, e, 0.11, 0.11, 1, GOLD, { n: 6 });
        }
        if (c % 2 === 0) for (const e of [ROWS[0], ROWS[2]]) lamp(d + STEP / 2, e, u, 13);
      }
      {   /* the pumps' own gear (folk.js), for the deep look alone: one shape, set out at every pump */
        const g = pumpGear(), m = new THREE.InstancedMesh(g, GEAR, 14), V = (p, o) => new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2]); lot.gear = { mesh: m, at: gear.map(([o, x, z]) => new THREE.Matrix4().makeBasis(V(x, o), new THREE.Vector3(0, 1, 0), V(z, o)).setPosition(...o)) }; m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.userData = { kind: "lot-gear", k: `lot-${id}-gear` }; group.add(m); }
      const at = (d0, e, out) => { const f = F(d0, 0); return (x, y) => pointIn(f, -x, y, e + out); };   // on its long side, read from the road
      for (const d of [FROM + 2.5 * STEP, FROM + (COLS - 2.5) * STEP]) { const w = lettersWide("MONTE'S", 2.6); box(B, F(d, 0), 0, UNDER + 1.5, e0 + 0.2, w + 2.4, 3.8, 0.3, DARK); letters(B, at(d, e0, -0.05), "MONTE'S", 2.6, UNDER + 2.1, 0.42, GOLD); }
      { const f = F(FROM, 0), on = (x, y) => pointIn(f, -0.4, y, em + x); box(B, f, -0.1, UNDER + 1.5, em, 0.3, 4.4, 24, DARK); letters(B, on, "MONTE'S", 3, UNDER + 2.2, 0.5, GOLD); }   // and over the way in
    }

    /* ---- THE BOARD of tonight's three, under the canopy and facing the player's pump (lot.js BOARD): a lit head and a panel for each, in the colours of the screen's three ---- */
    { const { d, e, WIDE: w, LOW, TOP } = BOARD, f = F(d, 0), on = (x, y) => pointIn(f, -0.2, y, e + x); for (const z of [-w / 2 + 0.5, w / 2 - 0.5]) box(N, f, 0, TOP, e + z, 0.12, PUMPS.UNDER - TOP, 0.12, STEEL, { roof: null });
      box(N, f, 0, LOW, e, 0.3, TOP - LOW, w, DARK); for (const y of [LOW - 0.06, TOP]) box(N, f, -0.1, y, e, 0.3, 0.1, w + 0.1, GOLD, { skin: "lamp", roof: null }); letters(N, on, "TONIGHT", 0.62, TOP - 0.82, 0.12, GOLD);
      [0xff5a4a, 0x38c6ff, 0xa6ff1f].forEach((c, k) => box(N, f, -0.17, LOW + 0.14, e + (k - 1) * (w / 3 - 0.06), 0.06, 0.74, w / 3 - 0.35, c, { skin: "lamp", roof: null })); }

    /* ---- THE STORE ---- */
    { const { FROM: a, TO: b, FRONT, BACK, HIGH, DOOR, TOWER } = STORE, f = F(DOOR, 0), L = b - a, em = (FRONT + BACK) / 2, deep = BACK - FRONT, mid = (a + b) / 2 - DOOR, on = (out) => (x, y) => pointIn(f, -x, y, FRONT + out);
      box(B, f, mid, -1, em, L, HIGH + 1, deep, 0xe6dfd0, { roof: 0x6d6a66 }); box(B, f, mid, HIGH, em, L + 0.6, 0.9, deep + 0.6, RED, { roof: 0x6d6a66 }); box(B, f, mid, HIGH + 0.2, FRONT - 0.34, L + 0.7, 0.5, 0.1, GOLD, { skin: "lamp", roof: null, sides: 1 });
      box(N, f, mid, 0, FRONT - 0.2, L + 0.2, 1.1, 0.4, STONE, { skin: "brick", roof: 0x8f8472, sides: 1 });
      for (let x = a - DOOR + 5; x < b - DOOR; x += 9.6) { if (Math.abs(x) < 13) continue; const w = 7.6;   // the windows: the shelves behind them, and what is on them
        box(B, f, x, 1.3, FRONT - 0.12, w, 4.9, 0.14, WARM, { skin: "lamp", roof: null, sides: 1 }); for (const y of [2.5, 3.7]) for (let k = 0; k < 6; k++) box(N, f, x - w / 2 + 0.75 + k * 1.22, y - 0.66, FRONT - 0.24, 0.8, 0.5 + ((k * 7 + x * 3) & 3) * 0.08, 0.06, [0xc9362c, 0x2f6fb0, 0xe0a030, 0x3c8a4a, 0x8a4aa0][(k + Math.floor(x + 99)) % 5], { roof: null, sides: 1 });
        for (const y of [2.42, 3.62, 4.82]) box(N, f, x, y - 0.62, FRONT - 0.23, w, 0.07, 0.08, 0x6b5a45, { roof: null, sides: 1 }); for (const s of [-w / 2, 0, w / 2]) box(N, f, x + s, 1.3, FRONT - 0.26, 0.16, 4.9, 0.1, DARK, { roof: null, sides: 1 });
        for (let k = 0; k < 6; k++) box(N, f, x - w / 2 + (k + 0.5) * (w / 6), 6.3, FRONT - 0.9, w / 6, 0.55, 1.7, k % 2 ? WHITE : RED, { roof: k % 2 ? WHITE : RED }); }   // a striped awning over each
      /* the way in: a hall of timber and stone, its gable all glass and light, the name across it and the moose in the gable */
      const W = 25; for (const s of [-1, 1]) box(B, f, s * (W / 2 - 1.3), 0, FRONT - 2.2, 2.6, 11.5, 5.4, STONE, { skin: "brick" }); box(B, f, 0, 7.4, FRONT - 2, W - 4, 4.1, 5, 0xdccfb6); box(N, f, 0, 0.1, FRONT - 0.3, W - 5.4, 7.3, 0.3, 0x7d6034, { skin: "lamp", roof: null, sides: 1 });
      for (let k = 0; k < 14; k++) { const x = -8.6 + k * 1.32, c = [0xc9362c, 0x2f6fb0, 0xe0a030, 0x3c8a4a, 0x8a4aa0][(k * 3) % 5]; box(N, f, x, 0.9, FRONT - 0.48, 1.05, 0.5, 0.05, c, { roof: null, sides: 1 }); box(N, f, x, 1.7, FRONT - 0.48, 1.05, 0.5, 0.05, DARK, { roof: null, sides: 1 }); } for (const x of [-6.4, 0, 6.4]) box(N, f, x, 5.6, FRONT - 0.48, 4.6, 0.5, 0.05, WARM, { skin: "lamp", roof: null, sides: 1 });   // through the doors: shelves, and the lights over them
      for (let k = 0; k <= 6; k++) box(N, f, -9.6 + k * 3.2, 0, FRONT - 0.5, 0.18, 7.3, 0.14, DARK, { roof: null, sides: 1 }); box(N, f, 0, 3, FRONT - 0.5, W - 5.4, 0.2, 0.16, DARK, { roof: null, sides: 1 });
      const gf = { ...f, ...frame(...((p) => [p[0], p[2], p[1]])(pointIn(f, 0, 0, FRONT - 2.4)), lot.spot(DOOR, 0).h + Math.PI / 2) }; gable(B, gf, 0, 11.5, 0, 6.6, W + 3, TOWER - 11.5, 0x4a4037, { end: 0x2a2119, endSkin: "plain" });
      letters(B, on(-5.8 + 0.7), "MONTE'S", 3.1, 7.95, 0.5, GOLD); moose(B, on(-5.75), 3.5, 14.6, 0.24); lamp(DOOR, FRONT - 7, 9, 17);
      for (const [text, x] of [["GRILL", 42], ["TRAVEL CENTER", -48]]) letters(B, (a1, y) => pointIn(f, x - a1, y, FRONT - 0.5), text, 1.5, HIGH - 1.75, 0.24, RED);
      box(N, f, mid, -0.02, FRONT - 3.2, L, 0.17, 6, 0xc4c0b6, { skin: "apron", roofSkin: "apron" }); for (let x = a - DOOR + 3; x < b - DOOR; x += 19.2) { lamp(DOOR + x, FRONT - 3.4, 6, 9); if (Math.abs(x) > 14) { box(N, f, x + 4.6, 0.1, FRONT - 1.5, 2.6, 0.9, 1, 0xb23a2e); box(N, f, x + 4.6, 1, FRONT - 1.4, 2.4, 0.5, 0.7, GREEN); } }   // planters along the walk
      for (const x of [-38, -8, 24, 44]) { box(N, f, x, HIGH + 0.9, em + 4, 6, 2.2, 4.4, STEEL, { skin: "steel" }); }
      /* the moose: the crates for the small-picture looks, and in the round for the deep one (folk.js); lotlife.js shows the one or the other */
      { const crates = new Pour(), stone = new Pour(), z = FRONT - 13.5; statue(crates, f, 0, z); box(stone, f, 0, 0, z, 6.8, 0.35, 3.8, 0xa79c8a, { skin: "concrete", roof: 0xa79c8a }); box(stone, f, 0, 0.35, z, 6.2, 0.95, 3.2, 0x8f867a, { skin: "concrete", roof: 0xb0a694 });
        const bronze = new THREE.Mesh(bronzeMoose(), BRONZED), o = pointIn(f, 0, 1.3, z), x = pointIn(f, 1, 1.3, z), zz = pointIn(f, 0, 1.3, z + 1), V = (p) => new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2]); bronze.matrixAutoUpdate = false; bronze.matrix.makeBasis(V(x), new THREE.Vector3(0, 1, 0), V(zz)).setPosition(...o); bronze.matrixWorldNeedsUpdate = true;
        const A = new THREE.Mesh(crates.geometry(), kit), S = new THREE.Mesh(stone.geometry(), kit); for (const [m, deep] of [[A, false], [S, true], [bronze, true]]) { m.castShadow = m.receiveShadow = true; m.userData = { kind: "lot-statue", k: `lot-${id}-moose` }; group.add(m); swap.push([m, deep]); } }
      lamp(DOOR, FRONT - 13.5, 5, 8); }

    /* ---- THE BAY: a workshop open to the road, its lights on, tires stacked and hung, a lift and a bench (lot.js BAY) ---- */
    { const { d, FRONT, WIDE: w, DEEP, HIGH } = BAY, f = F(d, 0), e1 = FRONT + DEEP, on = (x, y) => pointIn(f, -x, y, FRONT - 0.42), W2 = w / 2;
      for (const x of [-W2, W2]) box(N, f, x, -1, FRONT + DEEP / 2, 0.5, HIGH + 1, DEEP, 0xd9d2c2, { roof: null }); box(N, f, 0, -1, e1, w + 0.5, HIGH + 1, 0.5, 0xe9e2d0, { roof: null }); box(N, f, 0, HIGH, FRONT + DEEP / 2, w + 1.2, 0.8, DEEP + 1.2, RED, { roof: 0x6d6a66 });
      box(N, f, 0, 0, FRONT, 0.7, HIGH, 0.7, 0xd9d2c2, { roof: null }); box(N, f, 0, HIGH - 1.9, FRONT, w + 0.5, 1.9, 0.5, DARK, { roof: null }); box(N, f, 0, HIGH + 0.2, FRONT - 0.66, w + 1.3, 0.4, 0.1, GOLD, { skin: "lamp", roof: null, sides: 1 });
      letters(N, (x, y) => on(x - 5.6, y), "TIRES", 1.25, HIGH - 1.55, 0.22, GOLD); letters(N, (x, y) => on(x + 5.6, y), "LOOKS", 1.25, HIGH - 1.55, 0.22, 0xff5ab0);
      box(N, f, 0, -0.03, FRONT + DEEP / 2 - 3, w, 0.1, DEEP + 6, 0xa9a69c, { skin: "apron", roofSkin: "apron" });
      for (const x of [-W2 / 2, W2 / 2]) { for (const z of [3.5, 9]) { box(N, f, x, HIGH - 0.35, FRONT + z, 7.5, 0.16, 0.5, COOL, { skin: "lamp", roof: null }); } for (const s of [-1.9, 1.9]) { box(N, f, x + s, 0, FRONT + 7, 0.35, 3.4, 0.45, 0x2f6fb0); box(N, f, x + s * 0.6, 0.35, FRONT + 7, 1, 0.14, 0.3, 0xe0a030); } }   // the lifts
      for (let i = 0; i < 9; i++) { const x = -W2 + 1.5 + i * 1.28; for (const y of [2.6, 4]) drum(N, { ...f }, x, y, e1 - 0.7, 0.55, 0.55, 0.32, DARK, { n: 10 }); box(N, f, x, 2.45, e1 - 0.6, 1.2, 0.1, 0.9, STEEL); box(N, f, x, 3.85, e1 - 0.6, 1.2, 0.1, 0.9, STEEL); }
      for (const [x, z, n] of [[W2 - 1.2, 1, 4], [W2 - 2.5, 0.7, 3], [-W2 + 1.1, 0.8, 4]]) for (let k = 0; k < n; k++) drum(N, f, x, k * 0.34, FRONT + z, 0.52, 0.52, 0.3, k % 2 ? 0x24262b : DARK, { n: 10 });
      box(N, f, W2 / 2 + 1.5, 0, e1 - 1.1, 6.5, 1, 1.3, 0xb23a2e); for (let k = 0; k < 5; k++) box(N, f, W2 / 2 - 1 + k * 1.2, 1, e1 - 1, 0.5, 0.45 + (k % 3) * 0.16, 0.4, [0x38e1ff, 0xff2e88, 0xffc83a, 0x8a4dff, 0xff3b2a][k], { skin: "lamp", roof: null });   // paint and lights to choose from
      for (const x of [-6, 6]) lamp(d + x, FRONT - 5, 6, 10); lamp(d, FRONT + 5, 5, 11); }

    /* ---- THE INFO DESK: a lit board of the road ahead beside the moose, and a counter under it (lot.js DESK) ---- */
    { const { d, e, WIDE: w, HIGH } = DESK, f = F(d, 0), at = (x, y) => pointIn(f, -x, y, e - 0.34); for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) box(N, f, x, 0, e, 0.4, HIGH + 0.4, 0.4, STEEL);
      box(N, f, 0, 1.25, e, w, HIGH - 0.9, 0.5, 0x0d5a3a); box(N, f, 0, HIGH + 0.35, e, w + 0.5, 0.95, 0.7, 0x7e1712); letters(N, (x, y) => pointIn(f, -x, y, e - 0.42), "ROAD AHEAD", 0.62, HIGH + 0.52, 0.12, GOLD); for (const y of [1.2, HIGH + 0.28]) box(N, f, 0, y, e - 0.3, w + 0.1, 0.1, 0.12, COOL, { skin: "lamp", roof: null, sides: 1 });
      strokes(N, at, [[-3.4, 1.9, -1.8, 2.1, -0.3, 2.9, 1.3, 3, 3.4, 3.9], [-1.8, 2.1, -1.1, 3.1, -0.2, 3.9], [-0.3, 2.9, 0.9, 2.2, 2, 1.9], [1.3, 3, 1.6, 3.8]], 1, 1, 0, 0, 0.13, 0xf4f1e4); for (const [x, y, c] of [[-3.4, 1.9, RED], [-0.2, 3.9, 0x9fe0ff], [2, 1.9, 0xffc83a], [1.6, 3.8, 0xff7a4a], [3.4, 3.9, RED]]) box(N, f, -x, y - 0.17, e - 0.38, 0.34, 0.34, 0.12, c, { skin: "lamp", roof: null, sides: 1 });
      box(N, f, 0, 0, e - 1.5, w - 1.6, 1.05, 0.8, STONE, { skin: "brick", roof: 0xe7ddc6 }); lamp(d, e - 3.5, 5, 7); }

    /* ---- THE SHOW ROW: lights strung over it between poles, a banner at each end ---- */
    { const e0 = SHOW.E - 6, e1 = SHOW.E + 5.5, span = 21.6, sag = 1.5, top = 7.4;
      for (let k = 0, d = SHOW.FROM - 5; k <= 4; k++, d += span) { const f = F(d, 0); for (const e of [e0, e1]) { drum(N, f, 0, 0, e, 0.12, 0.09, top + 0.2, DARK, { n: 6 }); box(N, f, 0, 0, e, 0.8, 0.6, 0.8, 0x9c988e); }
        const run = (d0, ea, d1, eb) => { const n = 13; for (let i = 0; i <= n; i++) { const t = i / n, p = lot.spot(d0 + (d1 - d0) * t, ea + (eb - ea) * t), y = top - sag * 4 * t * (1 - t), g = frame(p.x, p.y, p.z, p.h); box(N, g, 0, y - 0.3, 0, 0.2, 0.26, 0.2, i % 4 === 1 ? 0xff7a4a : WARM, { skin: "lamp" }); } };
        run(d, e0, d, e1); if (k < 4) { run(d, e0, d + span, e0); run(d, e1, d + span, e1); run(d, e0, d + span, e1); lamp(d + span / 2, SHOW.E, 6, 10); } }
      /* a food truck behind it, its hatch open */
      const f = F(SHOW.FROM + 72, 0), z = SHOW.E + 17; box(N, f, 0, 0.55, z, 7.4, 2.7, 2.5, 0x1f9d8f); box(N, f, 4.6, 0.55, z, 1.9, 1.9, 2.4, 0x1f9d8f); for (const x of [-2.4, 3.9]) for (const s of [-1.1, 1.1]) drum(N, f, x, 0, z + s, 0.45, 0.45, 0.9, DARK, { n: 8 });
      box(N, f, -0.8, 1.5, z - 1.28, 4, 1.15, 0.1, WARM, { skin: "lamp", roof: null, sides: 1 }); box(N, f, -0.8, 2.75, z - 2, 4.4, 0.1, 1.6, RED); letters(N, (x, y) => pointIn(f, -x - 0.8, y, z - 1.35), "TACOS", 0.8, 3.45, 0.14, 0xff5ab0); box(N, f, -0.8, 3.3, z - 1.2, 4.6, 1.1, 0.1, DARK); lamp(SHOW.FROM + 71, z - 3.5, 4, 6); }

    /* ---- THE LOT'S LIGHT: masts with four heads; and tires round the pit ---- */
    for (const [d, e] of [[404, 46], [404, 104], [PIT.d - 30, PIT.e + 27], [PIT.d + 28, PIT.e + 27], [520, 62], [716, 48], [750, 92], [716, 20]]) { const f = F(d, 0); drum(N, f, 0, 0, e, 0.2, 0.13, 13, STEEL, { n: 6 }); box(N, f, 0, 0, e, 1.1, 0.8, 1.1, 0xb9b6ae); for (const [x, z] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) box(N, f, x, 12.8, e + z, 0.9, 0.16, 0.9, COOL, { skin: "lamp", roof: STEEL }); lamp(d, e, 13, 20); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 2 * Math.PI; if (Math.abs(Math.atan2(Math.sin(a + 2.2), Math.cos(a + 2.2))) < 0.3) continue; const f = F(PIT.d + Math.cos(a) * 15.2, 0), z = PIT.e + Math.sin(a) * 15.2; drum(N, f, 0, 0, z, 0.36, 0.36, 0.5, DARK, { n: 8 }); drum(N, f, 0, 0.5, z, 0.33, 0.33, 0.24, i % 3 ? DARK : WHITE, { n: 8 }); }

    /* ---- THE SIGN: a round moose over the name, on two legs, both ways ---- */
    { const { d, e, high, r } = SIGN, f = F(d, 0), w = lettersWide("MONTE'S", 3.6) + 3;
      for (const s of [-3.6, 3.6]) drum(B, f, 0, -3, e + s, 0.75, 0.5, high - r + 3, STEEL, { n: 8, cap: null }); for (let y = 6; y < high - 22; y += 7) box(B, f, 0, y, e, 0.4, 0.4, 7.2, STEEL);
      const disc = (x, s) => { const n = 28, c = pointIn(f, x, high, e); for (let i = 0; i < n; i++) { const p = (k, q) => pointIn(f, x, high + Math.sin((k / n) * 6.28318) * q, e + s * Math.cos((k / n) * 6.28318) * q); B.tri(c, p(i, r), p(i + 1, r), 0x7e1712, LAYER.plain); B.quad(p(i, r), p(i + 1, r), p(i + 1, r + 0.55), p(i, r + 0.55), GOLD, LAYER.lamp); } };
      const y1 = high - r - 6.4;
      for (const s of [-1, 1]) { const at = (x, y) => pointIn(f, s * 0.75, y, e - s * x); disc(s * 0.62, s); moose(B, at, r * 0.92, high + 0.2, 0.55); box(B, f, s * 0.3, y1, e, 0.6, 5.8, w, 0x7e1712); letters(B, at, "MONTE'S", 3.6, y1 + 1.1, 0.62, GOLD);
        for (const q of [y1 - 0.1, y1 + 5.6]) box(B, f, s * 0.6, q, e, 0.12, 0.28, w, COOL, { skin: "lamp", roof: null, sides: 10 }); box(B, f, s * 0.3, y1 - 4.6, e, 0.6, 3.9, 16.5, DARK); letters(B, at, "72 PUMPS", 2.1, y1 - 3.7, 0.34, COOL); } }

    /* ---- THE BILLBOARDS on the highway before its exit ---- */
    for (const [back, lines] of BOARDS) { const f = before?.(id, back); if (!f) continue;
      for (const z of [-4.2, 4.2]) box(N, f, 0, -4, z, 0.5, 9.4, 0.5, STEEL, { roof: null }); box(N, f, 0.2, 4.8, 0, 0.5, 6.6, 14, 0x7e1712); for (const y of [4.7, 11.3]) box(N, f, -0.1, y, 0, 0.14, 0.2, 14, GOLD, { skin: "lamp", roof: null, sides: 8 });
      lines.forEach((t, i) => letters(N, (x, y) => pointIn(f, -0.12, y, x), t, i ? 1.7 : 2.3, i ? 5.6 : 8.1, i ? 0.27 : 0.36, i ? COOL : GOLD)); }

    for (const [P, far] of [[N, 0], [B, Infinity]]) { const o = new THREE.Mesh(P.geometry(), kit); o.castShadow = true; o.receiveShadow = true; o.userData = { kind: "place-chunk", k: `lot-${id}-${far ? "far" : "near"}`, ...(far ? { far } : {}) }; group.add(o); kids.push(o); }
    lot.swap = swap; lots.push(lot);
  }
  return { lamps, lots, kids };
}
const GEAR = hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 }), "lot-gear", MATTE.toFixed(5));
const BRONZED = hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 }), "lot-bronze", MATTE.toFixed(5));
/* What the billboards say, and how far before the exit each stands, m. */
export const BOARDS = Object.freeze([[2000, ["MONTE'S", "2 KM"]], [1450, ["72 PUMPS", "NO WAITING"]], [950, ["TACOS", "AND A MOOSE"]]].map(Object.freeze));

/* The bronze moose at the door, on its stone, looking down the lot: 5 m at the antlers. */
function statue(N, f, x, z) {
  box(N, f, x, 0, z, 6.4, 1.3, 3.4, STONE, { skin: "brick", roof: 0x9c9080 }); const g = { ...f }, y = 1.3, b = (dx, y0, dz, sx, sy, sz, c = BRONZE, o) => box(N, g, x + dx, y + y0, z + dz, sx, sy, sz, c, o), ANT = 0xa87424, LIT = { skin: "lamp" };
  for (const [dx, dz] of [[-1.35, -0.45], [-1.35, 0.45], [1.1, -0.45], [1.1, 0.45]]) b(dx, 0, dz, 0.34, 1.9, 0.34); b(-0.1, 1.7, 0, 3.4, 1.35, 1.25); b(-1.5, 2.3, 0, 1.2, 1.2, 1.1); b(-2.2, 2.9, 0, 0.9, 0.9, 0.7); b(-2.95, 2.75, 0, 1.3, 0.62, 0.56); b(-2.6, 2.15, 0, 0.24, 0.6, 0.16);
  for (const s of [-1, 1]) { b(-2.15, 3.75, s * 0.75, 0.3, 0.22, 1.2, ANT, LIT); b(-2.15, 3.85, s * 1.75, 0.95, 0.2, 1.1, ANT, LIT); for (const k of [-0.36, 0, 0.36]) b(-2.15 + k, 4, s * (2.15 - Math.abs(k) * 0.6), 0.16, 0.7, 0.16, ANT, LIT); }
}
