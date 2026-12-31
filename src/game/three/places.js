/* =====================================================================
   WHAT STANDS BESIDE THE HIGHWAY, PLACE BY PLACE (game/places.js says which place is where; Jay, 23 December 2026). Only with the low camera: from overhead a tower would hide the road (surroundings.js THE RULE), so there the
   old frontage stays. Drawing only: nothing here is read by the sim, and nothing solid stands where a car can be while the run is on (site.js CLEAR).

   From how the real ones look (read 23 December: Wikipedia's Highway 401 and Gardiner Expressway, asphaltplanet.ca's photographs): the 401 from Windsor to London is straight, flat clay fields, six lanes with a tall concrete
   median wall, and overpasses carrying county roads; through Toronto it is noise walls, high-mast lights and sign gantries; the Gardiner is a deck on columns over the streets, a wall down its middle topped with green blades,
   arm lamps 30 ft tall, and towers close on both sides. Every size here [invented, from those].

   HOW IT IS CHEAP: everything built is poured into one mesh a CHUNK m of road (kit.js: one material for all of it), so three or four draws are in view; the trees are packed as the camera moves (woods.js); the oncoming cars and the
   turbines' blades are one draw each. WHAT IS SEEN FROM FAR OFF (Jay, 24 December: "can we show what's coming up next?") is poured apart, into bigger pieces of BIG m (`large`: towers, slabs, barns, overpasses, a tunnel's hill), which are drawn out to
   where the air hides them (farland.js SIGHT); everything smaller only near the camera, as before.
   ===================================================================== */
import { buildGas } from "./gas.js";
import { stationRoads } from "../station.js";
import * as THREE from "three";
import { RASTER } from "../nightraster/palette.js";
import { LAP } from "../sections.js";
import { placeAt } from "../places.js";
import { exitsAhead, SIDE_BASE } from "../sideroads.js";
import { DU, LEFT, OTHER, STREET, smooth, wrap, wave } from "./site.js";
import { Pour, kitMaterial, frame, box, gable, drum, bar, LAYER, SKINS, THIN, quiet, mixHex, pointIn } from "./kit.js";
import { newWoods } from "./woods.js";
import { OVER_ROAD } from "./mist.js";
import { ring, roofTop, dressBody, fireEscape, barrierFace, beamFace, boulder, tuft } from "./bulk.js";
import { buildTunnels } from "./tunnel.js";
import * as TX from "./textures.js";

export const CHUNK = 160, BIG = 800, BOARD_FAR = 900, BORE_FAR = 1400, WIRE_FAR = 130;   // BOARD_FAR: m a sign, and the inside of a tunnel, are drawn out to
const stream = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const CONC = 0xb9b5ab, CONC_D = 0x9c988e, STEEL = 0xaab0b5;

/* THE LAND'S COLOUR in each place, as shares of the grass's own (so the seasons and both looks keep theirs), and under snow [invented] */
export const TINT = { city: [[1.05, 0.56, 2.2], [0.5, 0.5, 0.52]], metro: [[1.02, 0.9, 1.05], [0.92, 0.92, 0.93]], country: [[1.15, 1, 0.9], [1, 1, 1]], rural: [[1.1, 1.02, 0.85], [1, 1, 1]], forest: [[0.5, 0.5, 0.62], [0.72, 0.76, 0.8]] };
export function tintLand(site, land, ground) {
  const { nx, ny, x0, y0, cell } = land, n = nx * ny, grass = new Float32Array(n * 3), snow = new Float32Array(n * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = site.unroll(x0 + i * cell, y0 + j * cell), v = (j * nx + i) * 3, d = Math.abs(p.off), q = 0.93 + 0.14 * (((i * 7919 + j * 104729) % 97) / 97), far = 1 - smooth((d - 420) / 120);
    let W = 0; const g = [0, 0, 0], s = [0, 0, 0];
    for (const k in TINT) { const w = site.share(k, p.u) * far; if (w <= 0) continue; W += w; for (let c = 0; c < 3; c++) { g[c] += TINT[k][0][c] * w; s[c] += TINT[k][1][c] * w; } }
    for (let c = 0; c < 3; c++) { grass[v + c] = (g[c] + (1 - W)) * q; snow[v + c] = s[c] + (1 - W); }
  }
  ground.geometry.setAttribute("color", new THREE.BufferAttribute(grass.slice(), 3));
  ground.material.vertexColors = true; ground.material.needsUpdate = true;
  return (winter) => { const a = ground.geometry.attributes.color; a.array.set(winter ? snow : grass); a.needsUpdate = true; };
}

export function buildPlaces(sc, ctx) {
  const { site, Buf, mat, add, ground, S_ASPH } = ctx, R = stream(((sc.lay.seed ?? 1) * 2654435761 + 17) >>> 0), range = (a, b) => a + R() * (b - a), pick = (a) => a[Math.floor(R() * a.length)];
  const chunks = new Map(), of = (u) => { const k = Math.floor(wrap(u) / CHUNK); let c = chunks.get(k); if (!c) chunks.set(k, c = new Pour()); return c; };
  const larges = new Map(), large = (u) => { const k = Math.floor(wrap(u) / BIG); let c = larges.get(k); if (!c) larges.set(k, c = new Pour()); return c; };   // the big things there, seen from far off
  const trees = [], lamps = [], turbines = [], stats = { towers: 0, barns: 0, fields: 0, overpasses: 0, gantries: 0, rocks: 0, trees: 0, walls: 0, turbines: 0, signs: 0 };
  const RB = stream(((sc.lay.seed ?? 1) * 7368787 + 5) >>> 0), rb = (a, b) => a + RB() * (b - a);   // the bulk and the wear (bulk.js) draw from a stream of their own, so everything stands where it always did
  const share = site.share, group = new THREE.Group(); group.userData.kind = "places";
  const Z = site.roadZ, spot = site.spot;
  /* a place beside the road: `d` m past the solid line on that side (1 right, -1 left) */
  const offOf = (u, side, d) => (side > 0 ? site.solid(u) + d : -(site.left(u) + d));
  const beside = (u, side, d) => { const off = offOf(u, side, d), p = spot(u, off); return { ...p, off, land: ground(p.x, p.y) }; };
  for (const [k, c, mark] of [["asphalt", 0x67676b, RASTER.roadAlpha], ["ground", 0x67676b, RASTER.landAlpha], ["white", 0xf2efe6, RASTER.lineAlpha], ["yellow", 0xe0a92c, RASTER.lineAlpha]]) quiet(mat[k], c, mark);   // the pavement and the land: no black line in Night Raster where one is a hand's breadth under the other
  const V = (p, z) => [p.x, z, p.y];   // three's own order
  /* a standing thing's frame there, its x along the road and its z away from it */
  const stand = (u, side, d, z, turn = 0) => { const q = beside(u, side, d); return { ...frame(q.x, q.y, z ?? q.land, q.h + (side > 0 ? 0 : Math.PI) + turn), q }; };
  const lowest = (f, w, l) => { let m = Infinity, M = -Infinity; for (const [a, b] of [[0, 0], [-w, -l], [w, -l], [-w, l], [w, l]]) { const p = pointIn(f, a, 0, b), g = ground(p[0], p[2]); m = Math.min(m, g); M = Math.max(M, g); } return [m, M]; };
  const clearOf = (u, side, d, r) => { const q = beside(u, side, d); return site.ramp(q.x, q.y) > r; };
  const plant = (x, y, h, kind, wide = 1) => {   // never on a road, nor its boughs over one (a farmhouse's trees, set round the house, came down on the lanes)
    if (site.ramp(x, y) < 3 + h * 0.2 || site.away(x, y) < 0) return;
    const q = site.unroll(x, y); if ((q.off > 0 ? q.off - site.solid(q.u) : -q.off - site.left(q.u)) < h * 0.2) return;
    const over = site.bore(q.u).m > 1 && Math.abs(q.off) < 95, z = over ? Math.max(ground(x, y), site.top(q.u, q.off) - 0.5) : ground(x, y);   // on the hill over a tunnel
    trees.push({ x, y, z, h, kind, wide, tint: R(), turn: R() * 6.28 });
  };
  const steps = (from, to, by) => Array.from({ length: Math.max(0, Math.floor((to - from) / by)) }, (_, i) => from + i * by);
  const N = Math.round(LAP / DU), grid = Array.from({ length: N }, (_, i) => (i * LAP) / N), du = LAP / N;

  /* ---- 1. THE VERGE: a strip along each edge of the pavement, concrete in town and gravel out of it, then a skirt down to the land, so the road never ends in a step ---- */
  const strip = (u, v, o0, o1, dz0, dz1, hex, layer = 0, rep = 0.2, zAbs = null) => {   // from offsets o0 to o1 at u and at v; heights over the road, or given
    const a = spot(u, o0[0]), b = spot(v, o0[1]), c = spot(v, o1[1]), d = spot(u, o1[0]), za = Z(u), zb = Z(v), z = zAbs ?? [za + dz1, zb + dz1];
    of(u).quad(V(a, za + dz0), V(b, zb + dz0), V(c, z[1]), V(d, z[0]), hex, layer, u * rep, 0, (u + du) * rep, 1);
  };
  const TC = new THREE.Color(), turf = (u) => { let W = 0; const c = [0, 0, 0]; for (const k in TINT) { const w = share(k, u); W += w; for (let i = 0; i < 3; i++) c[i] += TINT[k][0][i] * w; } return TC.setRGB(...c.map((v) => Math.min(1, v + (1 - W)))).getHex(); };   // the land's own cover, darker under trees
  const other = new Buf(S_ASPH), oWhite = new Buf(), oYellow = new Buf();
  for (const g of grid) {
    let u = g, v = g + du; const m0 = site.bore(u).m, m1 = site.bore(v).m;
    if (Math.min(m0, m1) > 0) continue;   // a tunnel lays its own floor (tunnel.js), and the ground beside the road ends at its mouth
    if (m0 > 0) u += m0; if (m1 > 0) v -= m1;
    const town = Math.min(1, share("city", u) + share("metro", u)), city = share("city", u), hex = mixHex(0x5f5b53, CONC_D, town), s0 = site.beside(u), s1 = site.beside(v);
    const er = [site.edge(u), site.edge(v)], q = spot(u, er[0] + 1.2);
    if (site.ramp(q.x, q.y) > 1.6) {
      const out = city > 0.5 ? [site.solid(u) + 0.2, site.solid(v) + 0.2] : [er[0] + 1.1, er[1] + 1.1];
      const under = Math.min(site.edge(u - du), er[0], er[1], site.edge(v + du)) - 0.6;   // from under the pavement, where a lane opens or ends too: its slanted edge left a wedge of grass bare
      strip(u, v, [under, under], out, -0.04, -0.05, hex, town > 0.5 ? LAYER.apron : LAYER.gravel);
      if (city <= 0.5) { const a = spot(u, out[0] + 3), b = spot(v, out[1] + 3); strip(u, v, out, [out[0] + 3, out[1] + 3], -0.05, 0, turf(u), LAYER.turf, 0.12, [ground(a.x, a.y) + 0.03, ground(b.x, b.y) + 0.03]); }
    }
    const wallIn = LEFT + OTHER.wall, has = s0 > 0.5 && s1 > 0.5, lo = has ? [-wallIn, -wallIn] : [-LEFT - 1.1, -LEFT - 1.1];
    strip(u, v, [-LEFT + 0.6, -LEFT + 0.6], lo, -0.04, -0.05, hex, town > 0.5 ? LAYER.apron : LAYER.gravel);
    if (!has) { const a = spot(u, lo[0] - 3), b = spot(v, lo[1] - 3); strip(u, v, lo, [lo[0] - 3, lo[1] - 3], -0.05, 0, turf(u), LAYER.turf, 0.12, [ground(a.x, a.y) + 0.03, ground(b.x, b.y) + 0.03]); }

    /* ---- 2. THE MEDIAN WALL AND THE OTHER CARRIAGEWAY ---- */
    if (has) {   // Ontario's tall wall: wide at its foot, a narrow top; the city's has green blades on it
      const P = of(u), za = Z(u), zb = Z(v), H = 1.1 * smooth((s0 - 0.5) / 0.1), H1 = 1.1 * smooth((s1 - 0.5) / 0.1), w = 0.34, t = 0.13, m = wallIn + w, rep = u / 6, R1 = (u + du) / 6;
      const at = (uu, o, z) => V(spot(uu, o), z);
      void rep; void R1; barrierFace(P, (e, o, y) => at(e ? v : u, -m + o, (e ? zb : za) + y), H, H1, u, u + du, CONC);   /* its other face is seen by nobody: the wall hides it from this side */   // its real section (bulk.js)
      P.quad(at(u, -m + t, za + H), at(v, -m + t, zb + H1), at(v, -m - t, zb + H1), at(u, -m - t, za + H), 0xcfcbc0);
      if (city > 0.5) for (let k = 0; k < 7; k++) { const p = spot(u + (k * du) / 7, -m), f = frame(p.x, p.y, Z(u + (k * du) / 7), p.h + 0.9); box(P, f, 0, H, 0, 0.46, 0.5, 0.03, 0x55806a, { roof: null, sides: 1 }); }
      stats.walls++;
    }
    if (s0 > 0.03 && s1 > 0.03) {
      const i0 = site.otherIn(u), i1 = site.otherIn(v), wd = OTHER.lanes * OTHER.lane, sh = 2.6, p = (uu, o, lift = 0) => { const q = spot(uu, -o); return { x: q.x, y: q.y, z: Z(uu) + lift }; };
      other.poly([p(u, i0 - 1.9, -0.02), p(v, i1 - 1.9, -0.02), p(v, i1 + wd + sh, -0.02), p(u, i0 + wd + sh, -0.02)]);
      oYellow.line(p(u, i0), p(v, i1), 0.15, 0.015); oWhite.line(p(u, i0 + wd), p(v, i1 + wd), 0.15, 0.015);
      if (Math.round(u / du) % 2 === 0) for (let k = 1; k < OTHER.lanes; k++) oWhite.line(p(u, i0 + k * OTHER.lane), p(u + 4, i0 + k * OTHER.lane), 0.12, 0.015);
    }
  }
  const mk = (b, m, kind) => { if (!b.count) return; const o = new THREE.Mesh(b.geometry(), m); o.receiveShadow = true; o.userData = { kind }; add(o); };
  mk(other, mat.asphalt, "other-road"); mk(oWhite, mat.white, "other-paint"); mk(oYellow, mat.yellow, "other-paint");

  /* ---- 3. WHAT RUNS ALONG THE EDGE: the city's parapets, the suburbs' noise walls, guardrail ---- */
  const wallRun = (u, v, off0, off1, z0, z1, h, hex, skin, thick = 0.3, foot = 0, front = true) => {
    const P = of(u), S = SKINS[skin], L = LAYER[skin], a = spot(u, off0), b = spot(v, off1), sd = Math.sign(off0), a2 = spot(u, off0 + sd * thick), b2 = spot(v, off1 + sd * thick), r0 = u / S.w, r1 = (u + du) / S.w, t = h / S.h;
    if (front) P.quad(V(a, z0), V(b, z1), V(b, z1 + h), V(a, z0 + h), hex, L, r0, 0, r1, t);
    P.quad(V(b2, z1 - foot), V(a2, z0 - foot), V(a2, z0 + h), V(b2, z1 + h), hex, L, r0, 0, r1, t + foot / S.h);
    P.quad(V(a, z0 + h), V(b, z1 + h), V(b2, z1 + h), V(a2, z0 + h), mixHex(hex, 0xffffff, 0.2));
  };
  /* a ribbed steel beam on posts, over the land there: bent in where something went into it, with a length or two that is newer than the rest */
  const railAt = (u, v, off0, off1) => {
    const P = of(u), sd = Math.sign(off0), hit = RB() < 0.16 ? [rb(0.2, 0.8), rb(0.12, 0.42), rb(0.1, 0.24)] : null, fresh = RB() < 0.12, hex = fresh ? 0xe2e6e8 : 0xb4babd, n = hit ? 4 : 1;   // hit: where along it, how far in (m), over how much
    const zAt = (k) => { const uu = u + (v - u) * k, p = spot(uu, off0 + (off1 - off0) * k); return Math.min(Z(uu), ground(p.x, p.y) + 0.5); }, za = zAt(0), zb = zAt(1), bend = (k) => (hit ? hit[1] * Math.exp(-(((k - hit[0]) / hit[2]) ** 2)) : 0);
    const at = (k, o, y) => { const b = bend(k), p = spot(u + (v - u) * k, off0 + (off1 - off0) * k + sd * (0.1 - o + b)); return V(p, za + (zb - za) * k + y - b * 0.25); };
    for (let i = 0; i < n; i++) { const k0 = i / n, k1 = (i + 1) / n; beamFace(P, (e, o, y) => at(e ? k1 : k0, o, y), u + du * k0, u + du * k1, hex); }
    for (const k of hit ? [0, 0.5] : [0]) { const b = bend(k), p = spot(u + (v - u) * k, off0 + (off1 - off0) * k + sd * (0.3 + b)), z = za + (zb - za) * k, wood = share("forest", u) > 0.5; box(P, frame(p.x, p.y, z, p.h), 0, -0.9, 0, wood ? 0.17 : 0.1, 1.62, 0.18, wood ? 0x6b5a48 : 0x8d9498, { skin: wood ? "boards" : "rail", roof: null, sides: sd > 0 ? 9 : 12, sunk: 0.9 }); }   // the two faces a driver comes up to
  };
  const noiseOn = (u, side) => wave(u * 1.7, site.seed + side * 3) > -0.12;
  const railOn = (u, side) => { const f = share("forest", u); return f > 0.45 && (site.hill(u, side) < 9 || Math.abs(site.spot(u + 60, 0).h - site.spot(u, 0).h) > 0.075); };
  for (const u of grid) {
    if (Math.max(site.bore(u).m, site.bore(u + du).m) > -2) continue;
    const v = u + du, city = share("city", u) > 0.5 && share("city", v) > 0.45, metro = share("metro", u) > 0.4;
    for (const side of [1, -1]) {
      const o0 = offOf(u, side, 0), o1 = offOf(v, side, 0), q = spot(u, o0), q2 = spot(v, o1); if (Math.min(site.ramp(q.x, q.y), site.ramp(q2.x, q2.y)) < (sc.lay.sides ? 3 : 1.8) || Math.abs(o1 - o0) > 4) continue;
      if (city) {
        wallRun(u, v, o0 + side * 0.2, o1 + side * 0.2, Z(u) - 0.06, Z(v) - 0.06, 0.92, CONC, "concrete", 0.26, 2.6, false);   // its front is the barrier's own, next
        barrierFace(of(u), (e, o, y) => V(spot(e ? v : u, (e ? o1 : o0) + side * (0.34 - o)), (e ? Z(v) : Z(u)) + y), 0.86, 0.86, u, u + du, CONC);
        const a = spot(u, o0 + side * 0.16), b = spot(v, o1 + side * 0.16); of(u).quad(V(a, Z(u) + 1.15), V(b, Z(v) + 1.15), V(b, Z(v) + 1.24), V(a, Z(u) + 1.24), STEEL);
        for (const k of [0.25]) { const p = spot(u + du * k, o0 + (o1 - o0) * k + side * 0.16); box(of(u), frame(p.x, p.y, Z(u + du * k), p.h), 0, 0.85, 0, 0.09, 0.35, 0.09, STEEL, { roof: null, sides: side > 0 ? 9 : 12 }); }
        if (Math.round(u / du) % 4 === 0) { const f = stand(u, side, -5, Z(u) - 1.1); const deep = f.z - ground(f.x, f.y); if (deep > 3) { box(of(u), f, 0, -1.3, -3, 1.6, 1.3, 13, CONC_D, { skin: "concrete", roof: null }); box(of(u), f, 0, -deep - 1, 1.5, 1.4, deep, 1.4, CONC_D, { skin: "concrete", roof: null }); } }   // the deck's columns
      } else if (metro && noiseOn(u, side) && noiseOn(v, side)) {
        const n0 = offOf(u, side, 3), n1 = offOf(v, side, 3), a = spot(u, n0), b = spot(v, n1); if (Math.min(site.ramp(a.x, a.y), site.ramp(b.x, b.y)) < 6) continue;
        const za = ground(a.x, a.y), zb = ground(b.x, b.y); wallRun(u, v, n0, n1, za - 0.2, zb - 0.2, 5.2, 0xd8cdb6, "noise", 0.3, 0.6);
      } else if (metro || railOn(u, side)) railAt(u, v, o0 - side * 0.5, o1 - side * 0.5);
    }
  }

  /* ---- 4. OVER THE ROAD: bridges and sign gantries ---- */
  const levelOver = (u, half) => { let z = -Infinity; for (let d = -half; d <= half; d += 4) z = Math.max(z, Z(u + d)); return z; };
  const overpass = (u, wide, town) => {
    const zb = levelOver(u, wide / 2 + 2) + 5.3, deck = 1.45, r = site.solid(u) + 9, l = -(site.left(u) + 9), P = large(u), hex = town ? CONC : 0xb0aca1;
    const f = frame(...(({ x, y, h }) => [x, y, zb, h])(spot(u, 0)));   // x along our road, z across it
    box(P, f, 0, 0.25, (r + l) / 2, wide, deck - 0.25, r - l, hex, { skin: "concrete", roof: 0x55585e });
    for (let k = 0; k < 5; k++) box(P, f, -wide / 2 + 1.2 + (k * (wide - 2.4)) / 4, -0.55, (r + l) / 2, 0.45, 0.82, r - l - 1, town ? 0x6f7f74 : 0x8b8f8c, { roof: null });   // its girders
    for (const s of [-1, 1]) { box(P, f, (s * wide) / 2, deck - 0.3, (r + l) / 2, 0.35, 1.25, r - l + 60, hex, { skin: "concrete", roof: 0xcfcbc0 }); }
    for (const [z, w] of [[-(LEFT + OTHER.wall + 0.34), 0.55], [r - 7.4, 1], [l + 7.4, 1]]) { const p = pointIn(f, 0, 0, z), g = Math.min(ground(p[0], p[2]), Z(u)) - 0.6; for (let k = 0; k < 3; k++) box(P, f, -wide / 2 + 1.6 + (k * (wide - 3.2)) / 2, g - zb, z, w, zb - g - 0.55, w, hex, { skin: "concrete", roof: null }); box(P, f, 0, -1.3, z, wide - 0.6, 0.8, w + 0.3, hex, { skin: "concrete" }); }   // piers and their caps
    for (const s of [1, -1]) {   // the road up to it on a bank each side
      const z0 = s > 0 ? r - 1 : l + 1, far = 70, top = (k) => pointIn(f, k, deck, z0), q = pointIn(f, 0, 0, z0 + s * far), zEnd = Math.min(zb + deck, ground(q[0], q[2]) + 0.4) - zb, w = wide / 2;
      const T = (x, z, y) => pointIn(f, x, y, z), foot = (x, z) => { const p = pointIn(f, x, 0, z); return [p[0], ground(p[0], p[2]) - 0.3, p[2]]; }, z1 = z0 + s * far, sl = 12, grass = 0xf2f2f2;
      P.quad(T(-w, z0, deck), T(w, z0, deck), T(w, z1, zEnd), T(-w, z1, zEnd), 0x55585e);
      for (const e of [-1, 1]) { P.quad(T(e * w, z0, deck), T(e * w, z1, zEnd), foot(e * (w + 2), z1), foot(e * (w + sl), z0), grass, LAYER.turf, 0, 0, 6, 1.4); P.tri(T(e * w, z0, deck), foot(e * (w + sl), z0), foot(0, z0 - s * 5.5), 0xa9a498); }
      P.tri(T(-w, z0, deck), T(w, z0, deck), foot(0, z0 - s * 5.5), 0xa9a498); void top;
    }
    stats.overpasses++;
  };
  const texts = new Map();
  const board = (x, y, z, h, w, t, lines, kind) => {   // a sign's face, facing the traffic
    const key = kind + lines.join("|"); let m = texts.get(key);
    if (!m) { const tx = TX.roadBoard(lines, w / t, kind); m = tx ? new THREE.MeshBasicMaterial({ map: tx }) : new THREE.MeshStandardMaterial({ color: kind === "blue" ? 0x1d4f91 : 0x0b6b3a }); m.userData.board = true; texts.set(key, m); }
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, t), m); o.position.set(x, z, y); o.rotation.y = Math.atan2(-Math.cos(h), -Math.sin(h)); o.userData = { kind: "board", far: BOARD_FAR, ...(kind === "chevron" ? {} : { panel: { lines, at: [x, z - t / 2, y], side: 0 } }) }; group.add(o); stats.signs++;
  };
  /* WHAT THE SIGNS SAY IS TRUE (Jay, 23 December: the real towns came in no real order, and "the names should be generated and descriptive of the parameters you'll face on that route"): the next two kinds of road ahead, the nearer
     first, each with how far it is to where it begins, to the half kilometre. The side roads' own names are the road choice's, and go here when the two are joined. */
  const CALLED = { city: "DOWNTOWN", metro: "SUBURBS", country: "OPEN HIGHWAY", rural: "COUNTRY ROAD", forest: "WINDING ROAD" }, told = [], PL = sc.lay.places;
  const kmText = (m) => (m < 1000 ? `${m} m` : `${m / 1000} km`);
  /* ON A LAP WITH SIDE ROADS THE SIGNS NAME THE REAL EXITS (Jay, the same message: "signs should just match the exits the player is going to take"): the next point where roads leave, each road's own name as its big signs and the card have it
     (sideroads.js exitsAhead), the left lanes' first, and how far. */
  const exits = (u) => {
    const x = exitsAhead(sc.lay, u, LAP).find((e) => e.d > 400), m = Math.round(x.d / 500) * 500;
    told.push({ u, exits: x.roads.map((r) => r.name), m });
    return [...x.roads.map((r) => r.name), kmText(m)];
  };
  const ahead = (u) => {
    if (sc.lay.sides) return exits(u);
    const out = [], i = PL.findIndex((p) => wrap(u - p.at) < p.length); let was = PL[i]?.kind;
    for (let k = 1; k <= PL.length && out.length < 2; k++) { const p = PL[(i + k) % PL.length], m = wrap(p.at - u); if (p.kind === was) continue; was = p.kind; if (m > 400 && !out.some((q) => q.kind === p.kind)) out.push({ kind: p.kind, m: Math.round(m / 500) * 500 }); }
    told.push({ u, says: out });
    return out.map((q) => `${CALLED[q.kind]}   ${kmText(q.m)}`);
  };
  const gantry = (u, town) => {
    const r = site.solid(u) + 1.6, l = -(LEFT + OTHER.wall + 0.34), p = spot(u, 0), f = frame(p.x, p.y, levelOver(u, 4), p.h), P = of(u), y = 6.1;
    for (const z of [r, l]) box(P, f, 0, -2, z, 0.42, y + 3.6, 0.42, STEEL, { roof: null });
    for (const [yy, x] of [[y, -0.55], [y + 1.5, -0.55], [y, 0.55], [y + 1.5, 0.55]]) { const a = pointIn(f, x, yy, l), b = pointIn(f, x, yy, r); bar(P, a, b, 0.16, STEEL); }
    for (let z = l, k = 0; z + 1.6 <= r; z += 1.6, k++) bar(P, pointIn(f, -0.55, y + (k % 2) * 1.5, z), pointIn(f, -0.55, y + ((k + 1) % 2) * 1.5, z + 1.6), 0.08, STEEL);
    const lanes = Math.round((site.edge(u) + LEFT) / 3.6), wide = town && lanes >= 5;
    const face = (z, w, lines, kind) => { const t = lines.length > 2 ? 4.1 : 2.9, q = pointIn(f, -0.75, y + 0.8 + (t - 2.9) / 2, z); board(q[0], q[2], q[1], p.h, w, t, lines, kind); };
    face(-LEFT + 1.8 * lanes, sc.lay.sides ? 12.5 : wide ? 11 : 9, ahead(u), "green");
    stats.gantries++;
  };
  /* the side roads' big signs (sideroads.js bigSigns) hang over the lanes: no bridge or gantry in the way of one, from SIGN_SEEN m before it to just past it */
  const SIGN_SEEN = 170, big = (sc.sideSigns ?? []).map((q) => site.unroll(q.x, q.y).u), signsClear = (u) => !big.some((s) => { const d = wrap(s - u + 30); return d < SIGN_SEEN + 30; });
  const roomFor = (u, need) => { if (!signsClear(u)) return false; for (const side of [1, -1]) for (const d of [-need, 0, need]) for (const k of sc.lay.sides ? [2, 30, 60, 90, 115] : [2, 30, 60]) if (!clearOf(u + d, side, k, 14)) return false; return Math.abs(site.solid(u + 20) - site.solid(u - 20)) < 3; };
  for (let u = 260 + R() * 200; u < LAP - 200;) {
    const c = share("country", u), m = share("metro", u), ci = share("city", u);
    if (!sc.tall && (c > 0.95 || m > 0.95) && roomFor(u, 24)) { overpass(u, m > 0.5 ? 21 : 11, m > 0.5); u += range(700, 1150) * (m > 0.5 ? 0.75 : 1); continue; }
    if ((m > 0.8 || ci > 0.8) && roomFor(u, 10) && R() < 0.5) { gantry(u, true); u += range(300, 520); continue; }
    u += 40;
  }
  for (let u = 520; u < LAP; u += range(900, 1500)) if (share("country", u) > 0.9 && roomFor(u, 10)) gantry(u, false);
  /* the distance board on its posts, once in each stretch of country */
  for (const p of sc.lay.places) if (p.kind === "country" || p.kind === "rural") {
    const u = p.at + p.length * 0.32, q = stand(u, 1, 4.5, Math.max(Z(u) - 0.4, beside(u, 1, 4.5).land)); if (site.ramp(q.x, q.y) < 20) continue;
    for (const x of [-2.2, 2.2]) box(of(u), { ...q, c: Math.cos(q.q.h + Math.PI / 2), s: Math.sin(q.q.h + Math.PI / 2) }, x, -1, 0, 0.16, 5, 0.16, 0x8a7a63, { roof: null });
    board(q.x - Math.cos(q.q.h) * 0.15, q.y - Math.sin(q.q.h) * 0.15, q.z + (sc.lay.sides ? 3.2 : 2.9), q.q.h, sc.lay.sides ? 7.5 : 6, sc.lay.sides ? 2.8 : 2.2, ahead(u), "green");
  }

  /* ---- 5. THE CITY: towers in the streets on both sides, close and tall ---- */
  const GLASS = [0xffffff, 0xdfeef2, 0xcfe0ea, 0xe8efe9, 0xbfd2da], STONE = [0xf3ead9, 0xd9cdb8, 0xe9e4da, 0xc9b9a3], taken = [];
  const free = (x, y, r) => { for (let i = taken.length - 1; i >= 0 && i > taken.length - 160; i--) { const t = taken[i]; if (Math.hypot(t[0] - x, t[1] - y) < (t[2] + r) * 0.8) return false; } return true; };
  const tower = (u, side, d, w, l, h, big) => {   // `d` its near face, w along the road, l deep, h over the road
    const q = beside(u, side, d + l / 2), rad = Math.hypot(w, l) / 2; if (site.away(q.x, q.y) < rad + 5 || !free(q.x, q.y, rad)) return;
    /* the inside of a bend, or a wind, can bring its corner back over the road */
    const f = { ...stand(u, side, d + l / 2) }, corners = [[-w / 2, -l / 2], [w / 2, -l / 2]].map(([a, b]) => { const p = pointIn(f, a, 0, b), k = site.unroll(p[0], p[2]); return k.off > 0 ? k.off - site.solid(k.u) : -k.off - site.left(k.u); }); if (Math.min(...corners) < 4) return;
    taken.push([q.x, q.y, rad]);
    const [g0] = lowest(f, w / 2, l / 2), P = large(u), base = g0 - 1.5 - f.z, top = Z(u) + h - f.z, kind = R(), shift = Math.floor(R() * 8) / 8, hexG = pick(GLASS), hexS = pick(STONE);
    const pod = Math.min(top, base + range(14, 24)), podSkin = kind < 0.5 ? "stone" : "office";
    const near = d < 20, NP = of(u), eye = Z(u) + 46 - f.z;   // `near`: the row beside the road; `eye`: how high a wall's ledges are worth building
    if (!big || top - pod < 18) { const bh = kind < 0.4 ? pick([0xc58d72, 0xb0735a, 0xd3b48f]) : hexS, sk = kind < 0.4 ? "brick" : "stone"; box(P, f, 0, base, 0, w, top - base, l, bh, { skin: sk, roof: 0x5d5f62, roofSkin: "roof", shift, sunk: 1.5 });
      if (near) { dressBody(NP, f, { w, l, y0: base, y1: top, skin: sk, hex: bh, R: RB, upTo: eye, toward: side > 0 ? -1 : 1, deck: eye - 46 }); if (sk === "brick" && top - base > 18) fireEscape(NP, f, w * rb(-0.3, 0.3), -l / 2 - 0.1, base + 3.5 * 3 + 0.2, Math.min(4, Math.floor((top - base - 12) / 3.5)), 3.5); }
      roofTop(NP, f, top, w, l, bh, RB, kind < 0.7, top < eye - 44, side > 0 ? -1 : 1); box(P, f, w * 0.15, top, 0, w * 0.3, 3, l * 0.35, 0x8b8d8f); stats.towers++; return; }
    const podHex = podSkin === "office" ? mixHex(hexS, 0xffffff, 0.3) : hexS; box(P, f, 0, base, 0, w, pod - base, l, podHex, { skin: podSkin, roof: 0x6a6c6e, roofSkin: "roof", shift, sunk: 1.5 });
    if (near) dressBody(NP, f, { w, l, y0: base, y1: pod, skin: podSkin, hex: podHex, R: RB, toward: side > 0 ? -1 : 1, deck: eye - 46 }); ring(NP, f, pod - 0.05, w, l, 0.05, 1, podHex, { skin: "concrete" });
    const skin = kind < 0.34 ? "condo" : kind < 0.66 ? "glass" : kind < 0.84 ? "office" : "stone", hex = skin === "condo" || skin === "glass" ? hexG : skin === "office" ? 0xf2f4f6 : hexS, tw = w * range(0.62, 0.86), tl = l * range(0.62, 0.86), step = R() < 0.4 ? pod + (top - pod) * range(0.6, 0.8) : top;
    box(P, f, 0, pod, 0, tw, step - pod, tl, hex, { skin, roof: 0x777a7d, roofSkin: "roof", shift });
    if (near) dressBody(NP, f, { w: tw, l: tl, y0: pod, y1: step, skin, hex, R: RB, upTo: eye, toward: side > 0 ? -1 : 1, deck: eye - 46 }); if (h < 110) { if (step === top) roofTop(NP, f, top, tw, tl, mixHex(hex, 0x8a8d90, 0.5), RB, false, top < eye - 44, side > 0 ? -1 : 1); else ring(NP, f, step - 0.05, tw, tl, 0.1, 1.1, hex, { skin: "concrete" }); }
    if (step < top) box(P, f, 0, step, 0, tw * 0.72, top - step, tl * 0.72, hex, { skin, roof: 0x777a7d, shift });
    if (skin === "condo") for (const s of [-1, 1]) box(P, f, (s * tw) / 2, pod, 0, 1.1, step - pod, tl * 0.5, 0xefece4, { skin: "concrete", roof: null });   // its end walls
    box(P, f, 0, top, 0, tw * 0.42, 5, tl * 0.42, 0x90949a, { skin: "steel" });   // the machines on its roof
    if (h > 110 && R() < 0.5) { drum(P, f, 0, top + 5, 0, 0.5, 0.12, range(14, 30), 0x9aa0a6, { n: 4, cap: null }); box(P, f, 0, top + 5, 0, 0.7, 0.7, 0.7, 0xff2a1a, { skin: "lamp" }); }
    else if (h > 60) for (const s of [-1, 1]) box(P, f, s * tw * 0.45, top, tl * 0.45, 0.6, 0.6, 0.6, 0xff2a1a, { skin: "lamp" });
    stats.towers++;
  };
  for (const side of [1, -1]) for (const [d0, d1, w0, w1, h0, h1, gap] of [[9, 15, 26, 44, 16, 88, 9], [52, 66, 30, 52, 40, 150, 14], [112, 132, 34, 60, 60, 210, 26]]) {
    let block = 0;
    for (let u = R() * 40; u < LAP;) {
      const c = share("city", u); if (c < 0.25) { u += 40; continue; }
      const w = range(w0, w1), k = R(), h = (h0 + (h1 - h0) * k * k) * (0.35 + 0.65 * c);
      if (R() < 0.35 + 0.6 * c) tower(u + w / 2, side, range(d0, d1), w, range(24, 38), h, c > 0.5 && h > 34);
      block += w; u += w + (block > 95 ? ((block = 0), 24) : range(2, gap));   // a street every hundred metres or so
    }
  }
  /* a billboard on its mast, high enough to be read over the parapet, lit at night */
  for (let u = 150; u < LAP; u += range(260, 460)) if (share("city", u) > 0.85 || share("metro", u) > 0.9) { const side = R() < 0.6 ? 1 : -1, f = stand(u, side, 5); if (site.away(f.x, f.y) < 12) continue; const y = Z(u) - f.z, k = share("city", u) > 0.5 ? 6.2 : 9.5, face = { ...f, c: Math.cos(f.q.h + Math.PI / 2 - side * 0.22), s: Math.sin(f.q.h + Math.PI / 2 - side * 0.22) }; drum(of(u), f, 0, -1, 0, 0.55, 0.55, y + k + 1, 0x6b7076, { n: 6, cap: null }); box(of(u), face, 0, y + k, 0, 11.5, 4.6, 0.7, 0xffffff, { skin: "poster", roof: 0x4a4d52, sides: 5, shift: Math.floor(R() * 4) / 4 }); stats.signs++; }

  /* ---- 6. THE SUBURBS: apartment slabs, houses' roofs over the noise wall, warehouses ---- */
  for (const side of [1, -1]) {
    for (let u = R() * 60; u < LAP; u += range(70, 190)) { const m = share("metro", u); if (m < 0.35 || R() > m) continue; const h = range(28, 62) * (0.6 + 0.4 * m), w = range(38, 66), d = range(34, 95), l = 17, q = beside(u, side, d + l / 2); if (site.away(q.x, q.y) < 42 || !free(q.x, q.y, 34)) continue; taken.push([q.x, q.y, 34]); const f = stand(u, side, d + l / 2, undefined, R() < 0.35 ? Math.PI / 2 : 0), [g0, g1] = lowest(f, w / 2, l / 2); box(large(u), f, 0, g0 - 1 - f.z, 0, w, h + g1 - g0, l, pick([0xffffff, 0xe8d8c4, 0xd9c2a8, 0xf0e8dc]), { skin: "slab", roof: 0x6b6d70, shift: Math.floor(R() * 8) / 8 }); box(large(u), f, 0, h + g1 - 1 - f.z, 0, 9, 4, 7, 0xa59f95); stats.towers++; }
    for (let u = R() * 30; u < LAP; u += range(15, 21)) {   // houses, a street of them behind the wall
      const m = Math.max(share("metro", u), 0.5 * smooth(share("rural", u) * 4) * smooth((1 - share("rural", u)) * 3)); if (m < 0.2 || R() > m * (wave(u, site.seed + side) > -0.35 ? 1 : 0.1)) continue;
      const f = stand(u, side, 17 + R() * 2), q = f.q; if (site.away(q.x, q.y) < 16 || !free(q.x, q.y, 7.5)) continue; taken.push([q.x, q.y, 7.5]);
      const [g0, g1] = lowest(f, 6, 5), y = g1 - f.z, hex = pick([0xb98a72, 0xd8cfc0, 0xa9806b, 0xc9c0b0, 0x9fa6a8]);
      box(large(u), f, 0, g0 - f.z - 0.6, 0, 11, y - (g0 - f.z) + 6, 9, hex, { skin: "brick", roof: null }); gable(large(u), f, 0, y + 5.4, 0, 11.8, 10, 2.8, pick([0x4a4744, 0x5b4a40, 0x3f444a]), { skin: "plain", end: hex, endSkin: "plain" });
    }
    for (let u = R() * 100; u < LAP; u += range(120, 260)) { const m = share("metro", u); if (m < 0.6 || noiseOn(u, side)) continue; const w = range(60, 100), l = range(30, 44), d = range(12, 20), f = stand(u, side, d + l / 2), q = f.q; if (site.away(q.x, q.y) < 60 || !free(q.x, q.y, 46)) continue; taken.push([q.x, q.y, 46]); const [g0, g1] = lowest(f, w / 2, l / 2), y0 = g0 - f.z - 0.6, h = g1 - g0 + range(9, 13); box(large(u), f, 0, y0, 0, w, h, l, pick([0xe9ebec, 0xb9c7d1, 0xd6d0c3, 0x9fb0bb]), { skin: "steel", roof: 0x8f9396 }); const trim = pick([0xb23a2e, 0x1f4a7a, 0x2f6b3c]); box(of(u), f, 0, y0 + h - 1.8, -l / 2 - 0.06, w, 1.2, 0.1, trim, { roof: null, sides: 1 }); for (let x = -w / 2 + 6; x < w / 2 - 4; x += 7) box(of(u), f, x, y0 + g1 - g0 + 0.8, -l / 2 - 0.08, 3.4, 3.9, 0.12, 0xdadcdc, { roof: null, sides: 1 }); }
    for (let u = R() * 12; u < LAP; u += range(8, 22)) { const m = share("metro", u); if (m < 0.2 || R() > m * 0.8) continue; const q = beside(u, side, range(7, 13)); plant(q.x, q.y, range(6, 11), "maple"); }
  }

  /* ---- 7. THE FIELDS: country and back road ---- */
  const CROPS = [{ h: 2.3, top: 0x7f9a4c, side: 0x7c9447, late: 0xb79a5a }, { h: 0.85, top: 0xd9bd6c, side: 0xc7a95a, late: 0xc9ad63 }, { h: 0.55, top: 0x5f8a45, side: 0x55793e, late: 0xa98a45 }, { h: 0.5, top: 0x86a857, side: 0x6f9147, late: 0x86a857 }];   // corn, wheat, soybeans, hay [invented colours]
  const farmy = (u) => share("country", u) + share("rural", u), yard = [];
  const barnyard = (u, side, d) => {
    const end = R() < 0.5, f = stand(u, side, d + 16, undefined, end ? Math.PI / 2 : 0), q = f.q;   // `end`: its end to the road, its silos away from it
     if (site.away(q.x, q.y) < 50) return false;
    const P = large(u), [g0, g1] = lowest(f, 14, 9), y = g1 - f.z + 0.2, red = pick([0x8f3228, 0x8f3228, 0x9a9890, 0x6f6a62, 0xe6e2d8]), w = range(20, 30), l = range(11, 14), h = range(5, 6.4), roof = pick([0x9aa0a4, 0x6f757a, 0x7a3b2e]);
    box(P, f, 0, g0 - f.z - 0.8, 0, w + 0.3, y - (g0 - f.z) + 1.5, l + 0.3, 0x9b968c, { skin: "concrete", roof: null }); box(P, f, 0, y, 0, w, h, l, red, { skin: "boards", roof: null }); gable(P, f, 0, y + h, 0, w + 1, l + 1, l * 0.52, roof, { gambrel: true, end: red });
    box(P, f, -w * 0.2, y, -l / 2 - 0.05, 4, 4.2, 0.1, 0xe9e5da, { roof: null, sides: 1 }); box(P, f, 0, y, l / 2 + 0.05, 4, 4.2, 0.1, 0xe9e5da, { roof: null, sides: 4 });
    const n = 1 + Math.floor(R() * 3); for (let i = 0; i < n; i++) { const x = w / 2 + 4 + i * 6.4, r = 2.6, sh = range(13, 20); drum(P, f, x, g0 - f.z - 0.8, 1, r, r, sh, i % 2 ? 0x4f6f92 : 0xc9c6bd, { n: 10, skin: "concrete", cap: null }); drum(P, f, x, g0 - f.z - 0.8 + sh, 1, r, r * 0.35, 1.8, 0xdadde0, { n: 10 }); }
    /* the house is beside it along the road, never between it and the road (one stood on the lanes, seed 9 at u 16610) */
    const hx = end ? 2 : -w / 2 - 22, hz = end ? l / 2 + 24 : -2, hf = { ...f }; { const p = pointIn(f, hx, 0, hz), gy = ground(p[0], p[2]) - f.z; box(P, hf, hx, gy - 1, hz, 10, 7, 8.5, pick([0xd9c7ae, 0xb0735a, 0xe8e4da]), { skin: "brick", roof: null }); gable(P, hf, hx, gy + 6, hz, 11, 9.6, 3, 0x4a4744, { skin: "plain", end: 0xd9c7ae, endSkin: "plain" }); }
    for (let i = 0; i < 7; i++) { const p = pointIn(f, hx + range(-14, 12), 0, hz + range(-12, 16)); if (Math.hypot(p[0] - pointIn(f, hx, 0, hz)[0], p[2] - pointIn(f, hx, 0, hz)[2]) > 8.5) plant(p[0], p[2], range(8, 14), R() < 0.6 ? "maple" : "spruce", 1); }
    stats.barns++; return true;
  };
  const field = (u0, u1, side, d0, d1, c) => {
    const nu = Math.max(1, Math.ceil((u1 - u0) / 20)), nd = Math.max(1, Math.ceil((d1 - d0) / 24)), pt = (i, j, up) => { const q = beside(u0 + ((u1 - u0) * i) / nu, side, d0 + ((d1 - d0) * j) / nd); return [q.x, q.land + up, q.y]; };
    for (let i = 0; i < nu; i++) { const q = beside(u0 + ((u1 - u0) * (i + 0.5)) / nu, side, d0 + 10), q2 = beside(u0 + ((u1 - u0) * (i + 0.5)) / nu, side, d1); if (Math.min(site.away(q.x, q.y), site.away(q2.x, q2.y)) < 24) return;
      if (sc.lay.sides) for (let d = d0 + 30; d < d1; d += 20) { const m = beside(u0 + ((u1 - u0) * (i + 0.5)) / nu, side, d); if (site.away(m.x, m.y) < 24) return; } }   // and a side road through its middle
    const T = LAYER.rows, S = LAYER.stalks, u = (i) => (u0 + ((u1 - u0) * i) / nu) / 6, w = (j) => (d0 + ((d1 - d0) * j) / nd) / 12;
    const G = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nd + 1 }, (_, j) => pt(i, j, 0))), up = ([x, z, y]) => [x, z + c.h, y], dn = ([x, z, y]) => [x, z - 0.4, y];
    for (let i = 0; i < nu; i++) { const P = large(u0 + ((u1 - u0) * (i + 0.5)) / nu); for (let j = 0; j < nd; j++) P.quad(up(G[i][j]), up(G[i + 1][j]), up(G[i + 1][j + 1]), up(G[i][j + 1]), c.top, T, u(i), w(j), u(i + 1), w(j + 1), null, c.h, c.h); P.quad(dn(G[i][0]), dn(G[i + 1][0]), up(G[i + 1][0]), up(G[i][0]), mixHex(c.side, 0x3f3a24, 0.35), S, u(i) * 1.2, 0, u(i + 1) * 1.2, c.h / 2.6, c.side, c.h); }
    for (const i of [0, nu]) { const P = large(i ? u1 - 1 : u0); for (let j = 0; j < nd; j++) P.quad(dn(G[i][j]), dn(G[i][j + 1]), up(G[i][j + 1]), up(G[i][j]), mixHex(c.side, 0x3f3a24, 0.35), S, w(j) * 2.4, 0, w(j + 1) * 2.4, c.h / 2.6, c.side, c.h); }
    stats.fields++;
  };
  for (const side of [1, -1]) for (let u = R() * 60; u < LAP - 260;) {
    const len = range(130, 270), a = u, b = u + len; u = b;
    if (Math.min(farmy(a), farmy(b), farmy((a + b) / 2)) < 0.55) { u = a + 40; continue; }
    const back = share("rural", a) > 0.5, d0 = back ? 5 : 11, d1 = d0 + range(60, 105), k = R();
    if (k < (back ? 0.36 : 0.15)) { if (barnyard((a + b) / 2, side, back ? 9 : 26)) { yard.push([a, b, side]); field(a + 4, b - 4, side, d1 - 15, d1 + 40, pick(CROPS)); } }
    else if (k < 0.86) { field(a + 4, b - 4, side, d0, d1, pick(CROPS)); if (R() < 0.7) field(a + 4, b - 4, side, d1 + 6, d1 + 80, pick(CROPS)); }
    else for (let i = 0; i < 9; i++) { const f = stand(range(a + 10, b - 10), side, range(d0 + 2, d1)); if (site.ramp(f.x, f.y) > 12) { const t = f.h ?? 0; void t; const P = of(f.q ? site.unroll(f.x, f.y).u : a), F = { ...f, c: Math.cos(R() * 6), s: Math.sin(R() * 6) }; P.count; const n = 8, r = 0.8; for (let q = 0; q < n; q++) { const A = (q / n) * 6.283, B = ((q + 1) / n) * 6.283, pA = (x, t0) => pointIn(F, x, r + Math.sin(t0) * r, Math.cos(t0) * r); P.quad(pA(-0.75, A), pA(0.75, A), pA(0.75, B), pA(-0.75, B), 0xcdb473, 0); for (const e of [-0.75, 0.75]) P.tri(pointIn(F, e, r, 0), pA(e, A), pA(e, B), 0xb99c5b); } } }   // a mown field and its bales
    /* the line of trees between two fields, and the wood lot at the back */
    if (R() < 0.6) for (let d = d0 + 2; d < d1 + 70; d += range(5, 10)) { const q = beside(b + range(-1.5, 1.5), side, d); plant(q.x, q.y, range(6, 13), R() < 0.85 ? "maple" : "spruce"); }
    if (R() < 0.5) for (let i = 0; i < 46; i++) { const q = beside(range(a, b), side, range(d1 + 84, d1 + 130)); plant(q.x, q.y, range(10, 17), "maple"); }
  }
  /* a back road's poles and wires, and its wire fence; the country's turbines */
  const wires = [], mids = [];
  for (const [side, d] of [[1, 8.8]]) {   // outside every sign beside the road, so that no pole stands across one as it is driven up to
    let last = null;
    for (let u = 20; u < LAP; u += 46) {
      const q = beside(u, side, d), ok = share("rural", u) > 0.5 && site.ramp(q.x, q.y) > 5; if (!ok) { last = null; continue; }
      const f = frame(q.x, q.y, q.land, q.h + Math.PI / 2), P = of(u); drum(P, f, 0, -1, 0, 0.17, 0.11, 11.2, 0x5f4d3c, { n: 5, cap: null }); box(P, f, 0, 9, 0, 2.6, 0.14, 0.14, 0x5f4d3c); box(P, f, 0, 7.9, 0.3, 0.45, 0.9, 0.45, 0x8d9498);
      const pts = [-1.2, 0, 1.2].map((x) => pointIn(f, x, 9.25, 0)); if (last) pts.forEach((p, i) => { const a = last[i]; for (let k = 0; k < 6; k++) { const w = (t) => [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t - 1.1 * 4 * t * (1 - t), a[2] + (p[2] - a[2]) * t]; wires.push(...w(k / 6), ...w((k + 1) / 6)); const m = [(a[0] + p[0]) / 2, (a[2] + p[2]) / 2]; mids.push(...m, ...m); } }); last = pts;
    }
  }
  for (let u = 100; u < LAP; u += 9) for (const side of [1, -1]) if (share("rural", u) > 0.6 && wave(u * 2.3, side) > 0) { const a = beside(u, side, 3.6), b = beside(u + 9, side, 3.6); if (site.ramp(a.x, a.y) < 4 || site.ramp(b.x, b.y) < 4) continue; const P = of(u); box(P, frame(a.x, a.y, a.land, a.h), 0, -0.3, 0, 0.12, 1.55, 0.12, 0x8a7a63, { roof: null, sides: 9 }); for (const y of [0.55, 1.05]) bar(P, V(a, a.land + y), V(b, b.land + y), 0.09, 0xa89f8c, true); }
  for (let u = 80; u < LAP; u += range(260, 420)) if (share("country", u) > 0.7) { const side = R() < 0.5 ? 1 : -1, d = range(75, 170), q = beside(u, side, d); if (site.away(q.x, q.y) < 60) continue; const P = large(u), f = frame(q.x, q.y, q.land, q.h), H = 84; drum(P, f, 0, -2, 0, 2.3, 1.35, H + 2, 0xeceeee, { n: 8, cap: null }); box(P, f, 1.2, H - 0.6, 0, 8, 3.2, 3.2, 0xeceeee); box(P, f, 3.6, H + 2.8, 0, 0.7, 0.7, 0.7, 0xff2a1a, { skin: "lamp" }); turbines.push({ x: q.x - Math.cos(q.h) * 3.4, y: q.y - Math.sin(q.h) * 3.4, z: q.land + H + 1, h: q.h, a: R() * 6.28, u }); stats.turbines++; }

  /* A CUT IN THE ROCK, as one sees beside a highway in Ontario: beds that run right through the hill, dipping a little, each breaking back its own way, some with a ledge on it; buttresses and corners between them where a joint let go;
     a top that no one levelled; and at its foot the scree that has come down since, with weeds on it and on the ledges. One skin from the foot to the turf, every corner shared, so there is no gap to see the back of. */
  const rockCut = (u0, len, side, tall, hex) => {
    const S = SKINS.rock, L = LAYER.rock, end = u0 + len, phase = RB() * 60, dip = rb(-0.035, 0.035), beds = [], st = []; let pile = 0;
    for (let y = rb(-4.2, -2.4), big = 0; y < tall * 1.5 + 4; big++) { const h = rb(1.7, 4.3); beds.push({ y, wide: big % 2 ? rb(0.7, 1.5) : RB() < 0.5 ? rb(0.2, 0.5) : 0, lean: rb(0.16, 0.55), hue: mixHex(mixHex(hex, [0x5f5a58, 0xd2c6b8, 0xb98f7c, 0x8e8a88][Math.floor(RB() * 4)], rb(0.2, 0.6)), 0xffffff, 0.06) }); y += h; }
    const tallAt = (uu) => { const f = (uu - u0) / len; return tall * smooth(f * 4.5) * smooth((1 - f) * 4.5) * (0.8 + 0.3 * wave(uu * 6 + phase, site.seed + side)); };
    const put = (uu, out, lift, s) => {   // a station: the rock's section there, from its foot to its top: [m out, m up, the bed over it]
      const H = Math.max(0, tallAt(uu) * lift), row = []; let d = out, y = -0.6;
      for (const [k, b] of beds.entries()) { const y0 = b.y + dip * (uu - u0 - len / 2) + rb(-0.22, 0.22), top = Math.max(-0.6, Math.min(H, (beds[k + 1]?.y ?? 99) + dip * (uu - u0 - len / 2) + rb(-0.22, 0.22)));
        if (y0 > 0.4 && y0 < H - 0.4 && y0 < 6.5) d += RB() < 0.25 ? 0 : b.wide * rb(0.5, 1.4); else if (y0 >= 6.5 && y0 < H) d += 0.25 * b.wide;
        const y1 = top - y < 0.05 ? y : top, foot = y, lean = b.lean * rb(0.2, 1.8), D0 = Math.min(9, d); d = Math.min(9, d + Math.max(0, (y1 - foot) * lean + (y1 - foot > 0.8 ? rb(-0.45, 0.45) : 0))); row.push([D0, foot, d, y1]); y = y1; }
      pile = RB() < (pile ? 0.72 : 0.36) ? 0.35 * pile + rb(0.25, 0.95) : 0.3 * pile; const scree = pile > 0.12 ? Math.min(H * 0.4, pile) : 0;   /* it lies in heaps some way long, not in cones */ st.push({ uu, s, H, row, out, scree, reach: Math.max(1.6, out - 0.3 - scree * 1.35) });
    };
    let out = rb(3.1, 4), lift = 1, s = 0, since = 0;
    for (let uu = u0; ;) {
      put(uu, out, lift, s); if (uu >= end) break; const step = Math.min(rb(3.6, 8.4), end - uu); let next = Math.max(3, Math.min(4.7, out + rb(-0.7, 0.7)));
      since++; if ((RB() < 0.4 || since > 2) && step > 3.3 && uu > u0 + 6 && uu < end - 14) { put(uu + step - 0.3, next, lift * rb(0.95, 1.05), s + step); const by = rb(0.7, 1.5) * (next > 3.9 ? -1 : 1); since = 0; next = Math.max(3, Math.min(4.8, next + by)); lift = rb(0.66, 1.26); s += Math.abs(by); }   // a corner: one side of the joint has gone
      else lift = 1 + (lift - 1) * 0.5 + (RB() < 0.1 ? -0.34 : rb(-0.17, 0.17));   // and now and then a gully
      out = next; s += step; uu += step; if (end - uu < 1.5) uu = end;
    }
    const at = (c, d, y) => { const q = beside(c.uu, side, d); return [q.x, y < -0.39 ? Math.min(q.land, Z(c.uu)) - 0.5 : Math.max(q.land - 0.5, Z(c.uu) + y), q.y]; };
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i], b = st[i + 1], P = of(a.uu), ua = a.s / S.w, ub = b.s / S.w;
      for (const [k, bed] of beds.entries()) {
        const [a0, ay, a1, aY] = a.row[k], [b0, by, b1, bY] = b.row[k]; const pa = k ? a.row[k - 1] : null, pb = k ? b.row[k - 1] : null;
        if (pa && Math.max(a0 - pa[2], b0 - pb[2]) > 0) {   // the ledge under it: bare, or with what has seeded there
          const green = Math.max(a0 - pa[2], b0 - pb[2]) > 0.75 && RB() < 0.36; P.quad(at(a, pa[2], pa[3]), at(b, pb[2], pb[3]), at(b, b0, by), at(a, a0, ay), green ? 0xb4b4aa : mixHex(bed.hue, 0xffffff, 0.14), green ? LAYER.turf : L, ua, 0, ub, 0.1);
          if (green) { const f = RB(), uu = a.uu + (b.uu - a.uu) * f, d = pa[2] + (pb[2] - pa[2]) * f + 0.35, p = beside(uu, side, d); tuft(P, p.x, p.y, Z(uu) + pa[3] + (pb[3] - pa[3]) * f, rb(0.4, 0.9), RB, "turf", 0xb9c49a); }
        }
        if (aY - ay < 0.03 && bY - by < 0.03) continue;
        const A = at(a, a0, ay), B = at(b, b0, by), C = at(b, b1, bY), D = at(a, a1, aY), tone = () => mixHex(bed.hue, RB() < 0.5 ? 0x5f5a56 : 0xd8cdc0, RB() * 0.3), low = (y, y0) => (y0 < 0.3 ? Math.max(0, y) : a0 - (pa?.[2] ?? a0) > 0.3 ? 0.7 + y - y0 : 9);
        const uv = { A: [ua, ay / S.h], B: [ub, by / S.h], C: [ub, bY / S.h], D: [ua, aY / S.h] }, ft = { A: low(ay, ay), B: low(by, by), C: low(bY, by), D: low(aY, ay) }, V3 = { A, B, C, D };
        for (const t of RB() < 0.5 ? ["ABC", "ACD"] : ["ABD", "BCD"]) { const q = [...t]; if ((t.includes("D") && t.includes("A") && aY - ay < 0.03) || (t.includes("B") && t.includes("C") && bY - by < 0.03)) continue; P.tri(...q.map((c) => V3[c]), tone(), L, q.flatMap((c) => uv[c]), q.map((c) => ft[c])); }
      }
      /* the scree at its foot, and the turf over it, up to the wood */
      const lipA = a.row[a.row.length - 1][2], lipB = b.row[b.row.length - 1][2], ya = a.row[a.row.length - 1][3], yb = b.row[b.row.length - 1][3], back = (c, d) => { const q = beside(c.uu, side, d); return [q.x, d > 13 ? q.land - 0.4 : Math.max(q.land - 0.4, Z(c.uu) + c.H * 0.96), q.y]; }, deep = Math.max(a.H - back(a, 17)[1] + Z(a.uu), b.H - back(b, 17)[1] + Z(b.uu)) > 1.2 ? 13 : 17;   // where the hill behind is lower, the top is carried back flat before it falls, or the cut is a fin
      if (a.scree + b.scree > 0.2) P.quad(at(a, a.reach, -0.4), at(b, b.reach, -0.4), at(b, b.out + b.scree * 0.3 + 0.2, b.scree), at(a, a.out + a.scree * 0.3 + 0.2, a.scree), mixHex(mixHex(hex, 0x6b5d4c, 0.5), 0x000000, 0.42), LAYER.gravel, ua, 0, ub, 0.15);
      const step = b.uu - a.uu < 0.5 && Math.abs(a.H - b.H) > 0.7;   // where the top itself drops at a joint, that is a wall of rock too
      P.quad(at(a, lipA, ya), at(b, lipB, yb), back(b, deep), back(a, deep), step ? mixHex(hex, 0x5f5a56, 0.4) : 0xb0b0b4, step ? L : LAYER.turf, a.uu / 8, 0, b.uu / 8, 1); if (deep < 17) P.quad(back(a, 13), back(b, 13), back(b, 19), back(a, 19), 0xbababf, LAYER.turf, a.uu / 8, 1, b.uu / 8, 2);
      /* the fallen, and weeds along the lip */
      for (let k = 0, n = Math.floor(rb(0, a.scree > 0 ? 1.9 : 1.05)); k < n; k++) { const f = RB(), uu = a.uu + (b.uu - a.uu) * f, d = rb(1.7, a.out), p = beside(uu, side, d); boulder(P, p.x, p.y, Math.max(p.land, Z(uu) - 0.5) + a.scree * 0.5 * (d - 1.6) / a.out, rb(0.2, 0.85) ** 1.2, mixHex(hex, 0x5f5a56, RB() * 0.5), RB, { flat: 0.95 }); }
      if (a.H > 1.5 && RB() < 0.3) { const p = beside(a.uu, side, lipA + 0.3); tuft(P, p.x, p.y, Z(a.uu) + a.H - 0.05, rb(0.4, 0.8), RB, "turf", 0xb9c49a); }
    }
  };

  /* ---- 8. THE FOREST: trees up both sides from the ditch to the skyline, rock cuts, bends signed ---- */
  const cuts = [];
  for (const side of [1, -1]) for (let u = 60 + R() * 200; u < LAP - 260; u += range(90, 260)) {
    const len = range(70, 190); if (share("forest", u) < 0.8 || share("forest", u + len) < 0.8 || site.hill(u + len / 2, side) < 16) continue;
    let ok = true; for (let d = -20; d <= len + 20; d += 20) if (!clearOf(u + d, side, 8, 26) || site.bore(u + d).m > -14) ok = false; if (!ok) continue;
    cuts.push([u, u + len, side]);
    const tall = range(5, 11), n = Math.round(len / 4.5), hex = pick([0x9a8f88, 0xa89486, 0x8d8a87, 0xb09a90]);
    for (let i = 0, k = (n + 1) * 9 + n * 10; i < k; i++) R();   // the places' own stream goes on as it did
    rockCut(u, len, side, tall * 1.25, hex);
    stats.rocks++;
  }
  const inCut = (u, side, d) => d < 9.5 && cuts.some(([a, b, s]) => s === side && u > a - 3 && u < b + 3);
  for (const side of [1, -1]) for (const [d0, d1, gap, h0, h1] of [[5, 9, 5.2, 6, 11], [9, 15, 5.4, 9, 16], [15, 23, 6, 11, 19], [23, 34, 6.6, 12, 21], [34, 48, 7.4, 13, 22], [48, 66, 8.4, 13, 22], [66, 90, 9.6, 14, 23], [90, 122, 12, 14, 24], [122, 160, 15, 15, 24]]) for (let u = R() * gap; u < LAP; u += gap * range(0.6, 1.4)) {
    const f = share("forest", u); if (f < 0.04 || R() > f * 1.1) continue;
    const d = range(d0, d1); if (inCut(u, side, d)) continue;
    const q = beside(u, side, d); if (Math.abs(q.off) > 420) continue;
    plant(q.x, q.y, range(h0, h1) * (0.7 + 0.3 * f), R() < 0.74 ? "spruce" : "maple", R() < 0.3 ? 1.25 : 0.95);
  }
  /* THE EDGE OF THE WOOD: boulders on the slope, a fallen trunk, long grass and scrub along the ditch; and weeds along every verge out of town */
  for (const side of [1, -1]) for (let u = RB() * 3; u < LAP; u += rb(5, 17)) {
    const fo = share("forest", u), op = share("country", u) + share("rural", u) + 0.6 * share("metro", u); if (RB() > 0.25 + 0.75 * fo) continue; if (fo + op < 0.4 || site.bore(u).m > -6) continue;
    const d = rb(1.3, fo > 0.5 ? 9 : 5), q = beside(u, side, d); if (site.ramp(q.x, q.y) < 3 || inCut(u, side, d)) continue;
    tuft(of(u), q.x, q.y, q.land, rb(0.28, 0.62) * (fo > 0.5 ? 1.25 : 1), RB, "turf", mixHex(0xe8e8d8, 0xb9c49a, RB()));
  }
  for (const side of [1, -1]) for (let u = RB() * 12; u < LAP; u += rb(13, 42)) {
    if (share("forest", u) < 0.6 || site.bore(u).m > -8) continue; const d = 3.2 + RB() ** 2 * 26, q = beside(u, side, d); if (site.away(q.x, q.y) < 4 || inCut(u, side, d)) continue;
    const P = of(u), k = RB(); if (k < 0.72) { const r = rb(0.35, 1.5) * (d > 7 ? 1.3 : 0.8), n = 1 + Math.floor(RB() * 3); for (let i = 0; i < n; i++) boulder(P, q.x + (i ? rb(-2, 2) : 0), q.y + (i ? rb(-2, 2) : 0), q.land, r / (1 + i * 0.7), mixHex(0x94897f, 0x6f6b68, RB()), RB, { up: 0x4d5836 }); }
    else if (d > 6 && k < 0.86) { const f = frame(q.x, q.y, q.land, RB() * 6.28), l = rb(4, 9), r = rb(0.18, 0.34), n = 6; for (let i = 0; i < n; i++) { const A = (i / n) * 6.283, B = ((i + 1) / n) * 6.283, p = (x, t) => pointIn(f, x, r * 0.7 + Math.sin(t) * r, Math.cos(t) * r); P.quad(p(-l / 2, A), p(l / 2, A), p(l / 2, B), p(-l / 2, B), mixHex(0x5b4a3b, 0x51603a, i === 1 || i === 2 ? 0.6 : 0), LAYER.boards, 0, i * 0.1, l / 6, i * 0.1 + 0.1); } }
  }
  /* and on up the hillsides, fewer and bigger, where the road is seen from far off (farland.js): a stream of their own, so that everything else stands where it did */
  { const R2 = stream(((sc.lay.seed ?? 1) * 40503 + 91) >>> 0), r2 = (a, b) => a + R2() * (b - a);
    for (const side of [1, -1]) for (const [d0, d1, gap] of [[160, 205, 15], [205, 265, 20], [265, 340, 26], [340, 440, 34]]) for (let u = R2() * gap; u < LAP; u += gap * r2(0.6, 1.4)) {
      const f = share("forest", u), k = R2(), q = beside(u, side, r2(d0, d1)), t = [r2(17, 25), R2() < 0.8 ? "spruce" : "maple", r2(1.2, 1.7), R2(), R2() * 6.28]; if (f < 0.3 || k > f || (side > 0 && q.off > 590) || site.ramp(q.x, q.y) < 12) continue;
      trees.push({ x: q.x, y: q.y, z: q.land - 0.5, h: t[0], kind: t[1], wide: t[2], tint: t[3], turn: t[4] }); stats.trees++;
    } }
  /* chevrons round the outside of each swing */
  for (const w of sc.lay.winds ?? []) for (let d = 60; d < w.length - 40; d += 26) {
    const u = w.at + d, bend = site.spot(u + 40, 0).h - site.spot(u - 40, 0).h, side = bend > 0 ? -1 : 1; if (Math.abs(bend) < 0.085 || site.bore(u).m > -8) continue;
    const q = stand(u, side, 1.1, Math.max(beside(u, side, 1.1).land, Z(u) - 0.6)), P = of(u), y = Z(u) - q.z; box(P, q, 0, -0.5, 0, 0.09, y + 2.2, 0.09, 0x9a9da3, { roof: null });
    board(q.x - Math.cos(q.q.h) * 0.12, q.y - Math.sin(q.q.h) * 0.12, q.z + y + 1.55, q.q.h, 0.75, 0.95, [bend > 0 ? ">" : "<"], "chevron");
  }

  /* the tunnels, and a sign half a kilometre before each */
  const bores = buildTunnels({ site, of: large, ground, seed: (sc.lay.seed ?? 1) * 31 + 7, plantTop: (u, off, h, kind) => { const p = spot(u, off); trees.push({ x: p.x, y: p.y, z: site.top(u, off) - 0.6, h, kind, wide: 1.1, tint: R(), turn: R() * 6.28 }); } });
  for (const o of bores) { o.userData.far = BORE_FAR; group.add(o); }
  for (const t of site.lay.tunnels ?? []) for (const back of [500, 460, 540, 420, 580, 380, 320, 280]) {
    const u = wrap(t.at - back), q = stand(u, 1, 3.2, Math.max(Z(u) - 0.4, beside(u, 1, 3.2).land)); if (site.ramp(q.x, q.y) < 14 || cuts.some(([a, b, s]) => s === 1 && u > a - 30 && u < b + 5) || [-60, -40, -20, 0, 15].some((d) => share("metro", wrap(u + d)) > 0.4 && noiseOn(u + d, 1))) continue;   // nor behind a noise wall
    for (const x of [-1.7, 1.7]) box(of(u), { ...q, c: Math.cos(q.q.h + Math.PI / 2), s: Math.sin(q.q.h + Math.PI / 2) }, x, -1, 0, 0.16, 4.6, 0.16, 0x8a7a63, { roof: null });
    board(q.x - Math.cos(q.q.h) * 0.15, q.y - Math.sin(q.q.h) * 0.15, q.z + 2.6, q.q.h, 4.6, 2, ["TUNNEL", `${Math.round(back / 100) * 100} m`], "green");
    break;
  }

  /* ---- 9. THE LAMPS (lamps.js draws their light): the city's arm lamps on the parapets, the suburbs' high masts, and a few at a country exit; none on the back road or in the forest ---- */
  for (let u = 15, k = 0; u < LAP; u += 21, k++) for (const side of k % 2 ? [1] : [-1]) {
    if (share("city", u) < 0.5) continue; const o = offOf(u, side, 0.16), p = spot(u, o), z = Z(u), i = spot(u, o - side * 2.9), P = of(u); if (site.ramp(p.x, p.y) < (sc.lay.sides ? 3 : 1.5)) continue;
    bar(P, V(p, z + 0.8), V(p, z + 8.4), 0.16, 0x8f959b); bar(P, V(p, z + 8.4), V(spot(u, o - side * 1.1), z + 9.05), 0.12, 0x8f959b); bar(P, V(spot(u, o - side * 1.1), z + 9.05), V(i, z + 9.15), 0.1, 0x8f959b);
    lamps.push({ x: i.x, y: i.y, z, h: 9.1, r: 10, u, px: spot(u, o - side * 4.4) });
  }
  const posted = group.children.filter((o) => o.userData.kind === "board").map((o) => site.unroll(o.position.x, o.position.z)).filter((q) => q.off > site.edge(q.u) && q.off < 60).map((q) => q.u);   // the signs beside the road: no mast in the last 70 m before one
  for (let u = 40, k = 0; u < LAP; u += 88, k++) {
    if (share("metro", u) < 0.5) continue; const side = k % 2 ? 1 : -1, q = beside(u, side, 1.4), P = of(u); if (site.ramp(q.x, q.y) < 3 || (side > 0 && posted.some((s) => wrap(s - u) < 70))) continue; const f = frame(q.x, q.y, q.land, q.h);
    drum(P, f, 0, -1, 0, 0.42, 0.2, 31, 0x9aa1a7, { n: 6, cap: null }); drum(P, f, 0, 29.6, 0, 1.5, 1.5, 0.3, 0x7d848a, { n: 6 });
    lamps.push({ x: q.x, y: q.y, z: q.land, h: 29.4, r: 27, u, px: spot(u, offOf(u, side, -11)), mast: true });
  }

  for (const l of lamps) { const g = (Z(l.u + 6) - Z(l.u - 6)) / 12, h = spot(l.u, 0).h; l.pz = Z(l.u); l.gx = g * Math.cos(h); l.gy = g * Math.sin(h); }
  const kitM = kitMaterial();
  /* THE TRAVEL CENTERS (gas.js), on a lap that has them, with lights of their own */
  const gas = buildGas({ roads: (sc.roads ?? []).map((r) => r.road ?? r), ids: stationRoads(sc.lay), group, kit: kitM, mat, Buf, add, S_ASPH, before: (id, back) => {   // its billboards stand beside the highway, off every other road
    const side = sc.lay.sides[Number(id.split("-")[1]) - SIDE_BASE]; for (let k = 0; k < 14; k++) { const u = wrap(side.fork - back + (k % 2 ? 1 : -1) * 18 * ((k + 1) >> 1)), q = stand(u, 1, 9); if (site.bore(u).m > -30 || !signsClear(u) || site.ramp(q.x, q.y) < 14 || Math.abs(q.z - Z(u)) > 9) continue; return { ...q, z: Math.max(q.z, Z(u) - 2) }; } return null; } });
  lamps.push(...gas.lamps.map((l) => ({ ...l, u: site.unroll(l.x, l.y).u }))); stats.gas = gas.lots.length;

  /* NOTHING IN FRONT OF A SIGN: the trees whose boughs cross the way to one from the lanes, over the last SEEN m before it, are taken out */
  const SEEN = 90, faces = [...group.children.filter((o) => o.userData.kind === "board").map((o) => ({ x: o.position.x, y: o.position.z, z: o.position.y, w: o.geometry.parameters.width / 2 })), ...(ctx.signs ?? []).map((o) => ({ x: o.position.x, y: o.position.z, z: o.position.y, w: /^big-sign/.test(o.userData.kind) ? 4.5 : 0.7 }))].map((b) => ({ ...b, ...site.unroll(b.x, b.y) })).filter((b) => b.off > 0 && b.off < 60);
  for (const b of faces) {
    const eyes = [SEEN, 45, 20].flatMap((d) => [-1.8, -5.4].map((o) => spot(wrap(b.u - d), site.edge(b.u) + o)));
    for (let i = trees.length - 1; i >= 0; i--) {
      const t = trees[i], dx = t.x - b.x, dy = t.y - b.y, r = t.h * 0.3 * (t.wide ?? 1) + b.w; if (dx * dx + dy * dy > (SEEN + 20) ** 2 || t.z > b.z + 2) continue;
      if (eyes.some((e) => { const ex = e.x - b.x, ey = e.y - b.y, l = ex * ex + ey * ey, k = (dx * ex + dy * ey) / l; return k > -0.02 && k < 1 && Math.hypot(dx - ex * k, dy - ey * k) < r * (1 - k * 0.5); })) trees.splice(i, 1);
    }
  }

  /* ---- pour each chunk, the wires, and the packed things ---- */
  const kit = kitM, kids = [...gas.kids];
  for (const [all, far] of [[chunks, 0], [larges, Infinity]]) for (const [k, P] of all) { if (!P.count) continue; const o = new THREE.Mesh(P.geometry(), kit); o.castShadow = true; o.receiveShadow = true; o.userData = { kind: "place-chunk", k, ...(far ? { far } : {}) }; group.add(o); kids.push(o); }   // `far`: m it is drawn out to (scenery.js), here as far as anything
  chunks.clear(); larges.clear();   // their lists are in the meshes now; kept, they held some 80 MB for the whole run
  if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3)); g.setAttribute("mid", new THREE.Float32BufferAttribute(mids, 2));
    const wm = new THREE.LineBasicMaterial({ color: 0x2c2d2f });   // a span goes whole past WIRE_FAR: farther off its wires run together into dots
    wm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 mid;").replace("#include <project_vertex>", `#include <project_vertex>\nif (distance(cameraPosition.xz, mid) > ${WIRE_FAR}.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`); s.fragmentShader = s.fragmentShader.replace("#include <fog_fragment>", `#include <fog_fragment>\ngl_FragColor.a = ${THIN};`); };
    const w = new THREE.LineSegments(g, wm); w.frustumCulled = false; w.userData = { kind: "wires" }; group.add(w); }
  /* where the mist hangs (mist.js): between the trees up both sides, lower and wider down the slope, and now and then a thin one across the road; a stream of its own */
  const mists = []; { const R3 = stream(((sc.lay.seed ?? 1) * 15731 + 3) >>> 0), r3 = (a, b) => a + R3() * (b - a);
    for (const side of [1, -1]) for (const [d0, d1, gap] of [[9, 20, 34], [24, 48, 42], [60, 110, 70]]) for (let u = R3() * gap; u < LAP; u += gap * r3(0.6, 1.4)) {
      const f = share("forest", u), d = r3(d0, d1), w = r3(34, 74), h = r3(4.5, 9.5), k = r3(0.55, 1), own = R3(); if (f < 0.35 || site.bore(u).m > -30) continue;
      const q = beside(u, side, d); mists.push({ x: q.x, y: q.y, z: q.land - 0.8, w, h: h * (d > 50 ? 1.5 : 1), k: k * f, own }); }
    for (let u = R3() * 90; u < LAP; u += r3(70, 190)) { const f = share("forest", u), w = r3(26, 46), h = r3(1.8, 3.4), k = r3(0.6, 1), own = R3(), off = r3(-6, 10); if (f < 0.6 || site.bore(u).m > -40) continue; const p = spot(u, off); mists.push({ x: p.x, y: p.y, z: Z(u) - 0.3, w, h, k: k * f * OVER_ROAD, own }); } }
  /* a side road's own pines (surroundings.js) are the woods' too, near by; the far land goes on with the places' own */
  const woods = newWoods(ctx.pines?.length ? [...trees, ...ctx.pines] : trees); stats.trees = trees.length; group.add(woods.group);
  stats.triangles = kids.reduce((a, o) => a + o.geometry.attributes.position.count / 3, 0);
  return { group, site, ground: mat.ground, roads: (sc.roads ?? []).map((r) => r.road ?? r), woods, trees, mists, told, lamps, lots: gas.lots, turbines, stats, kit, bores, chunks: kids, texts: [...texts.values()], cuts };
}
