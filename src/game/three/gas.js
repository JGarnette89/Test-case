/* =====================================================================
   THE GAS STATION, DRAWN (game/station.js; Jay, 30 December 2026: "Build the gas station"): beside a side road that has one, a canopy with its lights over two rows of pumps, a shop with its window lit, and a tall sign at the way in. Built in
   the places' own material (kit.js), so every look, hour and season treats it as they treat a building. The forecourt under it is the road's own pavement (game/yard.js).
   Every size in it [invented, for the look].
   ===================================================================== */
import { YARD } from "../yard.js";
import { box, drum, frame, pointIn, LAYER } from "./kit.js";

const WHITE = 0xe9ecee, RED = 0xd8342c, STEEL = 0x8f979d, WARM = 0xffe9bf, COOL = 0xf4f8ff;
export const GAS = Object.freeze({ under: 5.3, long: 30, deep: 13, mid: 9.4, shop: 27, sign: 10.5 });   // m: the canopy's height, length, depth and middle past the lane's edge; the shop's middle; the sign's height

/* A panel of light looking down, sx by sz, at height y. */
const downlight = (P, f, x, y, z, sx, sz) => { const a = sx / 2, b = sz / 2; P.quad(pointIn(f, x - a, y, z - b), pointIn(f, x + a, y, z - b), pointIn(f, x + a, y, z + b), pointIn(f, x - a, y, z + b), COOL, LAYER.lamp); };

/* `roads`: the scene's; `ids`: the side roads with a station (station.js stationRoads); `of(x, y)`: the pour for there; `ground(x, y)`; `board`: places.js's own. Returns its lamps, for the pools they throw (lamps.js). */
export function buildGas({ roads, ids, of, ground, board }) {
  const lamps = [], at = [];
  for (const id of ids) {
    const r = roads.find((q) => String(q.id) === id), edge = r?.edgeR ?? r?.right; if (!edge) continue;
    const cum = [0]; for (let i = 1; i < r.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y));
    const spot = (d) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = r.pts[i - 1], b = r.pts[i], e = edge[i - 1], g = edge[i], m = (p, q) => p + (q - p) * t; return { x: m(e.x, g.x), y: m(e.y, g.y), z: m(a.z ?? 0, b.z ?? 0), h: Math.atan2(b.y - a.y, b.x - a.x) }; };
    const S = spot(YARD.STOP), f = frame(S.x, S.y, S.z, S.h), P = of(S.x, S.y), up = (x) => spot(YARD.STOP + x).z - S.z;   // `up`: how far the pavement has climbed or dropped `x` m on
    /* the canopy: a white slab with a lit red band round it, on four posts between the pumps */
    const G = GAS, y = G.under + Math.max(0, up(G.long / 2), up(-G.long / 2));
    box(P, f, 0, y, G.mid, G.long, 0.9, G.deep, WHITE); box(P, f, 0, y + 0.22, G.mid, G.long + 0.14, 0.42, G.deep + 0.14, RED, { skin: "lamp", roof: null });
    P.quad(pointIn(f, -G.long / 2, y, G.mid - G.deep / 2), pointIn(f, G.long / 2, y, G.mid - G.deep / 2), pointIn(f, G.long / 2, y, G.mid + G.deep / 2), pointIn(f, -G.long / 2, y, G.mid + G.deep / 2), 0xcfd4d6);
    for (const x of [-10, 0, 10]) for (const z of [G.mid - 3.6, G.mid + 3.6]) { downlight(P, f, x, y - 0.03, z, 2.4, 1); const p = pointIn(f, x, 0, z); if (z < G.mid) lamps.push({ x: p[0], y: p[2], z: S.z + up(x), h: y - up(x), r: 8, px: { x: p[0], y: p[2] }, pz: S.z + up(x), gx: 0, gy: 0 }); }
    for (const x of [-10.5, 10.5]) for (const z of [G.mid]) box(P, f, x, up(x) - 1, z, 0.5, y + 1 - up(x), 0.5, STEEL, { roof: null });
    /* the pumps: two islands in a row, two pumps on each, a lit face to either side */
    for (const x of [-5.5, 5.5]) { const u = up(x); box(P, f, x, u - 0.5, G.mid, 6.4, 0.68, 1.3, 0xb9b6ae); for (const dx of [-1.7, 1.7]) { box(P, f, x + dx, u + 0.18, G.mid, 1.05, 1.75, 0.7, RED); box(P, f, x + dx, u + 1.05, G.mid, 0.8, 0.55, 0.74, COOL, { skin: "lamp", roof: null }); box(P, f, x + dx, u + 1.93, G.mid, 1.15, 0.2, 0.8, WHITE); } }
    /* the shop: its window and its door lit, a red band over them */
    const Z = G.shop, back = pointIn(f, 0, 0, Z), low = Math.min(ground(back[0], back[2]), S.z) - S.z, foot = Math.max(low, -0.4);
    box(P, f, 2, low - 2, Z, 22, 6.4 + foot - low, 9, 0xd9d3c6, { roof: 0x6d6a66 }); const T = foot + 4.4;
    box(P, f, 2, T - 1.15, Z - 4.55, 22.1, 0.8, 0.2, RED, { skin: "lamp" }); box(P, f, 0, foot + 0.5, Z - 4.53, 15, 2.2, 0.12, WARM, { skin: "lamp", roof: null }); box(P, f, 10, foot + 0.05, Z - 4.53, 2.2, 2.65, 0.12, WARM, { skin: "lamp", roof: null });
    for (let x = -7.5; x <= 7.5; x += 2.5) box(P, f, x, foot + 0.4, Z - 4.62, 0.12, 2.4, 0.08, 0x3b4046, { roof: null });
    box(P, f, 0, foot + 0.5, Z - 4.64, 15, 0.7, 0.06, 0x9c3a2e, { roof: null });
    /* the sign at the way in, tall enough to see over the traffic */
    const E = spot(YARD.FROM - 16), e = frame(E.x, E.y, E.z, E.h), Q = of(E.x, E.y);
    drum(Q, e, 0.75, -2, 5.2, 0.26, 0.2, G.sign + 2, STEEL, { n: 8, cap: null }); box(Q, e, 0.2, G.sign - 3.4, 5.2, 0.3, 3.9, 5.6, RED, { skin: "lamp" });
    const b = pointIn(e, -0.05, G.sign - 1.45, 5.2); board(b[0], b[2], b[1], E.h, 5.1, 3.4, ["GAS", "OPEN 24 H"], "blue");
    at.push({ id, x: S.x, y: S.y, z: S.z, h: S.h });
  }
  return { lamps, at };
}
