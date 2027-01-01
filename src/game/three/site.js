/* =====================================================================
   WHERE THINGS ARE BESIDE A LAP THAT HAS PLACES (game/places.js): the lap unrolled. A spot is (u, off): u m round, `off` m to the right of the loop's line; here are the road's paved edges there, the other carriageway's,
   how much of each place there is, how far the ramps are, and THE LAND'S OWN SHAPE: the city's streets lie STREET m under the expressway, and in the forest the ground climbs into hills or falls away beside the road.
   Read by three/places.js (what stands there) and three/world.js landOf (the ground). Drawing only.
   ===================================================================== */
import { lapAt, uOf, heightAt, LAP, BEND_R, STRAIGHT } from "../sections.js";
import { placeAt, shareOf, KINDS, windAt, boreAt } from "../places.js";
import { isSide, sideOf } from "../sideroads.js";
import { padBeds } from "../lot.js";   // the travel center's pad (gas.js) is a road to the land and to whatever stands on it: they keep off
import { danglingEnds, CONT_LEN } from "./surroundings.js";

export const DU = 8;                 // m between the tables' entries [instrument]
export const LEFT = 5.4;             // m from the loop's line to the road's left (median) edge: it never moves (sections.js) [D: a lane and a half]
export const CLEAR = 2.3;            // m from the pavement's edge to anything solid: a car whose middle is half a metre off the road, where the run ends, does not touch it [D: half a car's width and that, with room]
/* THE OTHER CARRIAGEWAY, where there is one (city, metro, country): m to the left of the road's left edge [invented; the wall is CLEAR of the widest shoulder, SHOULDER] */
export const SHOULDER = 2.8;
export const OTHER = Object.freeze({ wall: 4.4, lanes0: 7.3, lanes: 4, lane: 3.6, edge: 24.7 });
export const APART = 58;             // m farther off it swings as the wall ends and it goes its own way
export const STREET = 11;            // m the city's streets lie under the road [invented: the Gardiner's deck stands well clear of the street and the trucks on it]

/* A SIDE ROAD (game/sideroads.js) crosses the land beside the highway. It is one of the roads the land and everything built keep off, as a ramp is (`ramp` below), and it brings its own surroundings (surroundings.js section 3): how far out from
   its edge they stand, by kind, m, which nothing large of the places may enter (`away`). [D: surroundings.js's own rows: the pines to 26 m close-set, the depots to 5 + 46] */
export const OWN = Object.freeze({ ridge: 26, trucks: 54, express: 12 });
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const wrap = (u) => ((u % LAP) + LAP) % LAP;
const wave = (u, seed) => { const t = (u / LAP) * 2 * Math.PI; return 0.5 * Math.sin(9 * t + seed) + 0.3 * Math.sin(17 * t + seed * 2.3) + 0.2 * Math.sin(31 * t + seed * 4.1); };   // -1..1, the same after a lap

export function newSite(lay, roads, junctions) {
  const N = Math.ceil(LAP / DU), idx = (u) => Math.floor(wrap(u) / DU) % N, share = {}, seed = ((lay.seed ?? 0) % 997) * 0.37;
  for (const k of KINDS) share[k] = new Float32Array(N);
  for (let i = 0; i < N; i++) { const p = placeAt(lay.places, (i + 0.5) * DU, LAP); for (const k of KINDS) share[k][i] = shareOf(p, k); }
  const at = (k, u) => { const x = wrap(u) / DU - 0.5, i = Math.floor(x), f = x - i, a = share[k]; return a[(i + N) % N] * (1 - f) + a[(i + 1) % N] * f; };

  /* (x, y) as (u, off) */
  const unroll = (x, y) => {
    const u = uOf(x, y), L = STRAIGHT / 2;
    const off = x >= -L && x <= L ? (y < 0 ? y + BEND_R : BEND_R - y) - windAt(lay.winds, u, LAP) : BEND_R - Math.hypot(Math.abs(x) - L, y);
    return { u, off };
  };
  /* THE ROAD'S RIGHT EDGE, as built: the farthest paved point in each DU m, and never less than the section's own lanes (a work zone's closed lane is still pavement) */
  const paved = new Float32Array(N).fill(-Infinity), full = lay.sections, others = [];
  for (const r of roads) {
    const sec = Number(/^lanes-(\d+)-/.exec(String(r.id))?.[1] ?? -1);
    if (sec < 0 || isSide(sec)) { if (r.pts?.length > 1) others.push({ r, own: isSide(sec) ? OWN[sideOf(sec, lay)?.kind] ?? 0 : 0 }); if (isSide(sec) && sideOf(sec, lay)?.station) for (const b of padBeds(r)) others.push({ r: b, own: 14 }); continue; }
    r.right.forEach((q) => { if (!q) return; const p = unroll(q.x, q.y), i = idx(p.u); if (p.off < 60) paved[i] = Math.max(paved[i], p.off); });
  }
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) * DU; let s = full[full.length - 1]; for (const q of full) if (q.at <= u) s = q;
    if (!isFinite(paved[i])) paved[i] = i ? paved[i - 1] : 5.4;
    paved[i] = Math.max(paved[i], -LEFT + 3.6 * s.lanes);
  }
  const reach = 5, line = new Float32Array(N);   // the line solid things keep to: the widest the road is within 40 m either way, drawn smooth
  const wide = Float32Array.from(paved, (_, i) => { let m = -Infinity; for (let k = -reach; k <= reach; k++) m = Math.max(m, paved[(i + k + N) % N]); return m; });
  for (let i = 0; i < N; i++) { let a = 0; for (let k = -reach; k <= reach; k++) a += wide[(i + k + N) % N]; line[i] = Math.max(wide[i] - 0.4, a / (2 * reach + 1)); }
  const table = (t) => (u) => { const x = wrap(u) / DU - 0.5, i = Math.floor(x), f = x - i; return t[(i + N) % N] * (1 - f) + t[(i + 1) % N] * f; };
  const edge = table(paved), solid0 = table(line), solid = (u) => solid0(u) + CLEAR;

  /* the other carriageway: how much it is there (1: beside the wall), and how far its nearer and outer edges stand left of the loop's line */
  const beside = (u) => Math.min(1, at("city", u) + at("metro", u) + at("country", u));
  const otherIn = (u) => LEFT + OTHER.lanes0 + APART * (1 - smooth(beside(u) * 1.15)), otherOut = (u) => otherIn(u) - OTHER.lanes0 + OTHER.edge;
  /* the road's height abreast of (x, y), however far off it */
  const roadBy = (x, y) => roadZ(unroll(x, y).u);
  /* the share of the way from a point `off` m from the loop's line, over on the other carriageway, to one `to` m from it on this side, that is still on that side of the median's wall */
  const acrossTo = (off, to) => { const w = -(LEFT + OTHER.wall); return off >= w ? 1 : to <= w ? 1 : (off - w) / (off - to); };
  /* the left side's own edge for whatever stands beyond the road there */
  const left = (u) => (beside(u) > 0.04 ? otherOut(u) + CLEAR * 0.5 : LEFT + SHOULDER + CLEAR);

  /* THE RAMPS and the roads they go on as: how far (x, y) is from the nearest one's edge, up to FAR */
  const FAR = lay.sides ? 130 : 80, BIN = 80, bins = new Map(), segs = [];
  const seg = (a, b, hw, own = 0) => segs.push({ a, b, hw, own });
  for (const { r, own } of others) for (let i = 0; i + 1 < r.pts.length; i++) { const l = r.left?.[i], q = r.right?.[i]; seg(r.pts[i], r.pts[i + 1], l && q ? Math.hypot(l.x - q.x, l.y - q.y) / 2 : 3.6, own); }
  for (const e of danglingEnds(roads, junctions)) for (let d = 0; d < CONT_LEN; d += 50) seg({ x: e.x + e.dx * d, y: e.y + e.dy * d }, { x: e.x + e.dx * (d + 50), y: e.y + e.dy * (d + 50) }, 3.6);
  for (const g of segs) for (let i = Math.floor((Math.min(g.a.x, g.b.x) - FAR) / BIN); i <= Math.floor((Math.max(g.a.x, g.b.x) + FAR) / BIN); i++) for (let j = Math.floor((Math.min(g.a.y, g.b.y) - FAR) / BIN); j <= Math.floor((Math.max(g.a.y, g.b.y) + FAR) / BIN); j++) { const k = i * 1e5 + j; let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(g); }
  const near = (x, y, own) => { let d = FAR; const cell = bins.get(Math.floor(x / BIN) * 1e5 + Math.floor(y / BIN)); if (cell) for (const g of cell) { const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - g.a.x) * dx + (y - g.a.y) * dy) / l)); d = Math.min(d, Math.hypot(x - g.a.x - dx * t, y - g.a.y - dy * t) - g.hw - (own ? g.own : 0)); } return d; };
  const ramp = (x, y) => near(x, y, false), away = (x, y) => near(x, y, true);   // `away`: from what a side road has beside it, too

  const spot = (u, off) => { const p = lapAt(u, lay); return { x: p.x - Math.sin(p.h) * off, y: p.y + Math.cos(p.h) * off, h: p.h }; };
  const roadZ = (u) => heightAt(u, lay);

  /* THE HILLS OF THE FOREST beside the road: how far the ground climbs (or falls, negative) by the time it is well away, m; `side` 1 the right, -1 the left. Mostly up on one side and down or level on the other, by turns */
  const hill0 = (u, side) => { const a = wave(u, seed), b = wave(u, seed + 2.6); return side > 0 ? 24 + 44 * a + 14 * b : 24 - 44 * a + 14 * b; };
  /* THE MOUNTAIN A TUNNEL GOES THROUGH: high on both sides for 200 m about it; and its top over the bore, m over the sea, from the stone front's height at a mouth up to CREST in the middle, falling away to the sides */
  const CREST = 27, bore = (u) => boreAt(lay.tunnels, u, LAP), hill = (u, side) => { const H = hill0(u, side), m = bore(u).m, k = smooth((m + 200) / 150); return k > 0 ? H + (Math.max(H, 52) - H) * k : H; };
  const top = (u, off) => { const b = bore(u), d = Math.max(0, off > 0 ? off - solid(u) : -off - left(u)); return roadZ(u) + (12.5 + (CREST - 12.5) * smooth(b.m / 80)) * (1 - 0.25 * smooth(d / 75)); };
  /* how high the land stands over the road (m) d m past the road's edge, or null where it is left as it was */
  function rise(u, side, d) {
    const f = at("forest", u), c = at("city", u), out = 1 - smooth((d - 330) / 130);
    if (f <= 0.001 && c <= 0.001) return null;
    const H = hill(u, side), up = H >= 0 ? H * (0.72 * smooth((d - 7) / 95) + 0.5 * smooth((d - 80) / 220)) + 3.5 * smooth((d - 6) / 16) : H * smooth((d - 9) / 60) + 40 * smooth((d - 110) / 200);
    const down = -STREET * smooth((d + 1) / 15);
    return { up: f * up * out, street: down, city: c * smooth((d + 3) / 4) * (1 - smooth((d - 260) / 130)) };
  }
  /* The land's grid (three/world.js landOf), after the roads' own beds are laid: h over the nodes, `at` (i, j) their places. */
  function shape(h, nx, ny, X, Y) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = X(i), y = Y(j), p = unroll(x, y), v = j * nx + i;
      if (Math.abs(p.off) > 480) continue;
      const R = edge(p.u) + 1, L = beside(p.u) > 0.02 ? otherOut(p.u) + 1 : LEFT + 1, side = p.off > 0 ? 1 : -1, d = side > 0 ? p.off - R : -p.off - L, z = roadZ(p.u);
      /* between the two carriageways, and under them, the land is the road's own height */
      if (beside(p.u) > 0.02 && p.off < 0 && d < 24) h[v] += (z - h[v]) * (1 - smooth((d - 6) / 18));
      const sunk = smooth((bore(p.u).m + 22) / 8) * (1 - smooth((d - 20) / 16)), sink = () => { if (sunk > 0) h[v] += (Math.min(h[v], z - 1.2) - h[v]) * sunk; };   // out of the way under a tunnel's floor, a square of the grid past its mouths too (tunnel.js lays the floor)
      if (d <= 0) { sink(); continue; }
      const r = rise(p.u, side, d); if (!r) continue;
      /* ground that climbs starts only past the last of the grid's squares the pavement touches, or that square's far corner would lift the grass over the lane */
      const w = lapAt(p.u, lay).h, wide = side > 0 ? p.off - solid0(p.u) : -p.off - L - 1.8, room = wide - (X(1) - X(0)) * (Math.abs(Math.sin(w)) + Math.abs(Math.cos(w)));
      if (r.up > 0) r.up *= smooth(room / 14);
      const off = ramp(x, y), free = smooth((off - 7) / 60);
      if (r.city > 0) h[v] += (z + r.street - h[v]) * r.city * free;
      h[v] += r.up * (r.up > 0 ? smooth((off - 28) / 42) : free);
      sink();
    }
  }
  /* THE GROUND A CAR STANDS ON at (x, y): the pavement's own height as far as whatever runs along its edge, a ramp's on a ramp, and past that the land, given as `land` (x, y). A wreck was set on the land's grid, which in the city goes down
     to the streets STREET m under the road, so one near the edge sank through it (Jay, 23 December: "one wreck disappear under the road, on a hill in the city biome"). */
  function surface(x, y, land) {
    const p = unroll(x, y); if (Math.abs(p.off) > 60) return land(x, y);
    const past = p.off > 0 ? p.off - solid(p.u) : -p.off - LEFT - SHOULDER - CLEAR, z = roadZ(p.u);
    if (past <= 0) return z;
    if (ramp(x, y) < 2) return land(x, y);
    const f = smooth(past / 4); return z + (land(x, y) - z) * f;
  }
  /* A WRECK STOPS AT A WALL: (x, y) moved back to where a car L by W pointing along `hd` just touches the parapet, the noise wall or the median wall, where there is one. Drawing only. */
  function held(x, y, hd, L, W) {
    const p = unroll(x, y), t = hd - lapAt(p.u, lay).h, half = (Math.abs(Math.sin(t)) * L + Math.abs(Math.cos(t)) * W) / 2; if (Math.abs(p.off) > 60 || ramp(x, y) < 6) return null;
    const inside = bore(p.u).m > 0, right = inside || at("city", p.u) > 0.5 ? solid(p.u) - half : Infinity, lft = inside ? left(p.u) - half : beside(p.u) > 0.5 ? LEFT + OTHER.wall - half : Infinity, to = p.off > right ? right : -p.off > lft ? -lft : null;
    return to == null ? null : spot(p.u, to);
  }
  return { lay, surface, held, bore, top, share: at, unroll, spot, roadZ, edge, solid, left, beside, otherIn, otherOut, acrossTo, roadBy, ramp, away, shape, hill, seed, ends: danglingEnds };
}
export { smooth, wrap, wave };
