/* =====================================================================
   PLACES (Jay, 23 December 2026: "fill in the surrounding area with varying environment. Sometimes the user should feel like they're driving over a major city, or a rural road, something like the 401 in
   Ontario or even a winding mountain road with thick forest on each side of the road"). A drawn lap (sections.js layoutOf) runs through PLACES, one after another, and each turns into the next over BLEND m:

     city     a raised expressway through downtown, as Toronto's Gardiner: concrete parapets, towers standing in the streets below, the other carriageway across a wall, tall arm lamps;
     metro    the 401 through the suburbs: a tall concrete median wall with the other carriageway beyond it, noise walls, high-mast lights, sign gantries, apartment slabs and warehouses;
     country  the 401 between Windsor and London: the same wall and the other carriageway, dead straight through flat fields, county road overpasses, wind turbines;
     rural    a back road's country: crops to the edge of the road, barns and silos, poles and wires, lines of trees, no lamps at night;
     forest   the mountain: thick woods up the slopes on both sides, rock cuts, guardrail, and the road itself WINDS (WIND, below).

   Pure: which place is where, and the winding. three/places.js draws them. A place belongs to a lane section (the road narrows into the country and widens into the city), a long section is shared by two, and which it is
   depends on the section's lanes (FIT) and on its neighbours (NEXT: no forest beside downtown). Every number [invented, for Jay].
   THE ROAD CODES KEEP THEIR ROADS: places and winding are drawn from a stream of their own after the lap is settled, so a seed's sections, exits, work zone, shoulders and climbs are what they were.
   ===================================================================== */
export const KINDS = Object.freeze(["city", "metro", "country", "rural", "forest"]);
export const BLEND = 320;            // m over which one place turns into the next, centred on the boundary
export const UNIT = [1000, 2700];    // m: a shorter section is joined to its neighbour's place, a longer one has two or more places
/* How well a place suits a road of so many lanes, 0 (never) to 3. */
export const FIT = Object.freeze({
  city: { 2: 0, 3: 0.6, 4: 2, 5: 3, 6: 3, 7: 2.4 },
  metro: { 2: 0, 3: 0.6, 4: 1.6, 5: 2.6, 6: 3, 7: 3 },
  country: { 2: 1, 3: 3, 4: 2.6, 5: 1.6, 6: 0.8, 7: 0.4 },
  rural: { 2: 3, 3: 2.6, 4: 1.4, 5: 0.5, 6: 0, 7: 0 },
  forest: { 2: 3, 3: 2.8, 4: 2.2, 5: 0.9, 6: 0.2, 7: 0 },
});
/* How believably one place turns into another, 0 (never) to 1. The same one twice running is no change of place. */
const PAIR = { "city|metro": 1, "city|country": 0.5, "city|rural": 0.1, "city|forest": 0, "country|metro": 0.9, "metro|rural": 0.6, "forest|metro": 0.45, "country|rural": 0.75, "country|forest": 0.9, "forest|rural": 1 };
export const nextTo = (a, b) => (a === b ? 0.05 : PAIR[[a, b].sort().join("|")]);

/* The stretches of a lap that can each be one place: [{ at, length, lanes }], u m round, from the lap's first section on. */
export function unitsOf(lay, LAP) {
  const S = lay.sections, n = S.length, raw = S.map((s, i) => ({ at: s.at, length: (i + 1 < n ? S[i + 1].at : S[0].at + LAP) - s.at, lanes: s.lanes }));
  const out = [];
  for (const r of raw) { const last = out[out.length - 1]; if (last && (r.length < UNIT[0] || last.length < UNIT[0])) { if (r.length > last.length) last.lanes = r.lanes; last.length += r.length; } else out.push({ ...r }); }
  return out.flatMap((r) => { const k = Math.max(1, Math.ceil(r.length / UNIT[1])); return Array.from({ length: k }, (_, i) => ({ at: r.at + (r.length * i) / k, length: r.length / k, lanes: r.lanes })); });
}

/* THE PLACES OF A LAP: [{ at, length, kind, lanes }] in order round it. Of many draws the one that suits best: each place its lanes, each change believable, every kind of place on the lap, and the three the run comes to first
   all different, so a short run too passes through more than one; and a forest where the road has room to wind. */
export function placesFor(rand, lay, LAP, room = () => 0, bores = null, spots = null) {   // `room(unit)`: 0 to 1, how much of it could wind, were it forest; `bores(unit)`: whether a tunnel would fit it, on a lap with little room for one (side roads); `spots`: where a filling one could stand (fillSpots)
  const units = unitsOf(lay, LAP), n = units.length, winding = units.map(room), hill = bores && units.map(bores);
  let best = null, top = -Infinity;
  for (let t = 0; t < 500; t++) {
    const ks = [];
    for (const u of units) {   // each drawn by its fit, and by the one before it
      const w = KINDS.map((k) => (FIT[k][u.lanes] ?? 1) * (ks.length ? nextTo(ks[ks.length - 1], k) : 1)), W = w.reduce((a, b) => a + b, 0);
      let x = rand() * W, i = 0; while (i < w.length - 1 && (x -= w[i]) > 0) i++;
      ks.push(KINDS[i]);
    }
    let score = 0;
    ks.forEach((k, i) => { score += (FIT[k][units[i].lanes] ?? 1) / 3 + 1.2 * nextTo(k, ks[(i + 1) % n]); if (FIT[k][units[i].lanes] === 0) score -= 6; });
    const many = KINDS.reduce((a, k) => { const c = ks.filter((q) => q === k).length; return a + Math.max(0, c - n / KINDS.length) ** 2; }, 0);   // no lap mostly city
    score = score / n + 1.6 * new Set(ks).size + 0.5 * new Set(ks.slice(0, 3)).size - 0.3 * many + 0.8 * Math.max(0, ...ks.map((k, i) => (k === "forest" ? winding[i] : 0))) + (hill ? (hill.some((h, i) => h && ks[i] === "forest") ? 1.5 : 0) - 9 * ks.filter((k, i) => nextTo(k, ks[(i + 1) % n]) === 0).length : 0) + rand() * 0.25;
    if (spots && score > top) score -= 4 * shortOf(spots, units.map((u, i) => ({ at: u.at, length: u.length, kind: ks[i] })), LAP, lay.startAt + 330);
    if (score > top) { top = score; best = ks; }
  }
  return Object.freeze(units.map((u, i) => Object.freeze({ at: Math.round(u.at) % LAP, length: Math.round(u.length), lanes: u.lanes, kind: best[i] })));
}

const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/* What the place is at u: { a, b, f }: f of the way from a to b (f 1 and a = b away from the boundaries). */
export function placeAt(places, u, LAP) {
  const n = places.length, w = (x) => ((x % LAP) + LAP) % LAP;
  let i = 0, d = Infinity;
  for (let k = 0; k < n; k++) { const q = w(u - places[k].at); if (q < d) { d = q; i = k; } }
  const here = places[i], len = w(places[(i + 1) % n].at - here.at) || LAP;
  if (d < BLEND / 2) return { a: places[(i + n - 1) % n].kind, b: here.kind, f: smooth(0.5 + d / BLEND) };
  if (len - d < BLEND / 2) return { a: here.kind, b: places[(i + 1) % n].kind, f: smooth(0.5 - (len - d) / BLEND) };
  return { a: here.kind, b: here.kind, f: 1 };
}
/* How much of `kind` there is at u, 0 to 1. */
export const shareOf = (p, kind) => (p.a === kind ? (p.b === kind ? 1 : 1 - p.f) : p.b === kind ? p.f : 0);

/* THE ROAD WINDS THROUGH THE FOREST ("a winding mountain road"): on each stretch of a forest clear of the junctions, the loop's straight swings side to side, `wave` m from one swing to the next, never tighter than WIND.radius m (the loop's own
   bends are 600, and a 100 km/h road needs 524), easing in and out of the straight at the stretch's ends. `winds` = [{ at, length, k (swings), amp (m), sign }]. */
export const WIND = Object.freeze({
  radius: 640,          // m, the tightest
  wave: [860, 1180],    // m from swing to swing the same way
  least: 620,           // m a stretch must have
  clear: 70,            // m kept straight beside a join; a ramp's own box is longer (`box`)
});
/* A swing's sideways place (m to the right) at x of 0..1 along it: k half waves under an ease at each end. */
const swing = (w, x) => { const L = w.length, e = Math.min(1, (x * L) / w.ease, ((1 - x) * L) / w.ease); return w.amp * w.sign * smooth(e) * Math.sin(Math.PI * w.k * x); };
export function windAt(winds, u, LAP) {
  if (winds) for (const w of winds) { const d = (((u - w.at) % LAP) + LAP) % LAP; if (d < w.length) return swing(w, d / w.length); }
  return 0;
}
const EPS = 2;
export const windSlope = (winds, u, LAP) => (winds?.length ? (windAt(winds, u + EPS, LAP) - windAt(winds, u - EPS, LAP)) / (2 * EPS) : 0);
/* The tightest radius of a swing. */
export function tightest(w) {
  let c = 0;
  for (let d = EPS; d < w.length - EPS; d += 4) { const f = (x) => swing(w, Math.max(0, Math.min(1, x / w.length))); c = Math.max(c, Math.abs(f(d + EPS) - 2 * f(d) + f(d - EPS)) / (EPS * EPS)); }
  return 1 / Math.max(1e-9, c);
}
/* `J`: the lap's junctions ({ u, kind }); `straights`: the loop's [from, to]; `box(j)`: m a junction keeps either side. */
/* `room(u)`: how far to the right the road may swing at u, m, or null: any (sections.js besideOf, where a side road runs beside it). Under ROOM_LEAST it stays straight. */
const ROOM_LEAST = 12;
export function windsFor(rand, places, J, straights, box, LAP, room = null) {
  const out = [];
  for (const p of places) {
    if (p.kind !== "forest") continue;
    const a = p.at + 60, b = p.at + p.length - 60;
    for (const [s0, s1] of straights) for (const turn of [0, LAP]) {
      const lo = Math.max(a, s0 + turn + 30), hi = Math.min(b, s1 + turn - 30);
      if (hi - lo < WIND.least) continue;
      const cuts = J.flatMap((j) => [0, LAP].map((q) => ({ u: (((j.u % LAP) + LAP) % LAP) + q, r: Math.max(WIND.clear, box(j) + 30) }))).filter((c) => c.u + c.r > lo && c.u - c.r < hi);
      if (room) for (let u = lo; u < hi; u += 10) if (room(u) < ROOM_LEAST) cuts.push({ u, r: 10 });
      cuts.sort(room ? (x, y) => x.u - x.r - y.u + y.r : (x, y) => x.u - y.u);   // by where each begins, now that a small one can lie inside a join's
      let from = lo;
      for (const c of [...cuts, { u: hi, r: 0 }]) {
        const to = Math.min(hi, c.u - c.r), length = Math.floor(to - from);
        if (length >= WIND.least) {
          const half = (WIND.wave[0] + rand() * (WIND.wave[1] - WIND.wave[0])) / 2, k = Math.max(2, Math.round(length / half));
          const w = { at: Math.ceil(from) % LAP, length, k, amp: 10, sign: rand() < 0.5 ? 1 : -1, ease: Math.min(length / 2, (length / k) * 0.9) };
          w.amp = Math.floor(100 * Math.min(70, (10 * tightest(w)) / WIND.radius)) / 100;   // as wide as the radius lets it
          if (room) { let most = Infinity; for (let d = 0; d <= length; d += 10) most = Math.min(most, room(from + d)); w.amp = Math.min(w.amp, Math.floor(100 * most) / 100); }   // and as a side road beside it leaves room for
          out.push(Object.freeze(w));
        }
        from = Math.max(from, c.u + c.r);
      }
    }
  }
  return Object.freeze(out);
}

/* A TUNNEL THROUGH THE MOUNTAIN (Jay, 23 December, picking from three ideas: "Add a tunnel first"): in each forest that has the room, one bore through a hill, clear of every join and ramp, its mouths well inside the woods; on a
   winding stretch where there is one, so the far mouth comes round a bend. `tunnels` = [{ at, length }]. Drawing and sound only: the road through it is the same road. */
export const TUNNEL = Object.freeze({
  length: [300, 520],   // m
  inside: 230,          // m from the forest's ends to a mouth
  clear: 170,           // m from a join's or a ramp's own box to a mouth
});
/* `shut`: stretches [from, to] with no tunnel in them (a side road's length, sections.js besideOf, and its big signs). */
export function tunnelsFor(rand, places, winds, J, box, LAP, shut = []) {
  const out = [], gap = (a, b) => { const d = (((a - b) % LAP) + LAP) % LAP; return Math.min(d, LAP - d); };
  for (const p of places) {
    if (p.kind !== "forest") continue;
    let best = null;
    for (let t = 0; t < 60; t++) {
      const length = Math.round(TUNNEL.length[0] + rand() * (TUNNEL.length[1] - TUNNEL.length[0])), room = p.length - 2 * TUNNEL.inside - length; if (room < 0) continue;
      const at = p.at + TUNNEL.inside + rand() * room; let near = Infinity;
      for (const j of J) for (let d = 0; d <= length; d += 20) near = Math.min(near, gap(j.u, at + d) - box(j));
      if (near < TUNNEL.clear) continue;
      const lap = (x) => ((x % LAP) + LAP) % LAP;
      if (shut.some(([a, b]) => lap(at - a) < b - a || lap(a - at) < length)) continue;
      const bend = Math.abs(windSlope(winds, at + length, LAP) - windSlope(winds, at, LAP)) + Math.abs(windSlope(winds, at + length / 2, LAP) - windSlope(winds, at, LAP)), score = 6 * bend + length / 2000;
      if (!best || score > best.score) best = { at: Math.round(at) % LAP, length, score };
    }
    if (best) out.push(Object.freeze({ at: best.at, length: best.length }));
  }
  return Object.freeze(out);
}
/* TUNNELS ALL ROUND A LAP WITH SIDE ROADS (Jay, 23 December: "Tunnel was great, but rare"): its side roads leave few forests with room for a long one, so shorter ones fill the gaps, each bringing a hill and a short forest of its own to
   whatever place it stands in but downtown. From where a run starts the first is met within FILL.first m, and none is more than FILL.gap m after the one before it, wherever the road has the room. */
export const FILL = Object.freeze({
  length: [300, 260, 220],      // m, the longest that fits
  inside: 220,                  // m from its own forest's ends to a mouth
  clear: 100,                   // m from a join's or a ramp's own box to a mouth
  sight: 110,                   // m before a big sign with no tunnel, so it is read in the open
  first: 4000, gap: 6000,       // m, between a mouth and the next tunnel's mouth
  least: 1800,                  // m, no nearer one another than this
  rest: 500,                    // m: a shorter piece left of the place it stands in goes to its forest
});
/* Where one could stand: [{ at, length }]; `base`: where the lap's first place begins. */
export function fillSpots(J, box, LAP, shut, base) {
  const w = (x) => ((x % LAP) + LAP) % LAP, gap = (a, b) => { const d = w(a - b); return Math.min(d, LAP - d); }, out = [];
  for (let at = 0; at < LAP; at += 30) for (const length of FILL.length) {
    const lo = w(at - base); if (lo < FILL.inside || lo + length + FILL.inside > LAP) continue;
    if (shut.some(([a, b]) => w(at - a) < b - a || w(a - at) < length)) continue;
    let ok = true; for (let d = 0; d <= length && ok; d += 20) for (const j of J) if (gap(j.u, at + d) - box(j) < FILL.clear) { ok = false; break; }
    if (ok) { out.push({ at, length }); break; }
  }
  return out;
}
/* The stretch of the lap its forest takes, from the lap's first place on: { lo, hi }, or null where downtown would be in it or beside it. */
function woodsOf(t, places, LAP) {
  const base = places[0].at, w = (x) => (((x - base) % LAP) + LAP) % LAP;
  let lo = w(t.at) - FILL.inside, hi = w(t.at) + t.length + FILL.inside;
  for (const p of places) { const a = w(p.at), b = a + p.length; if (a <= lo && lo < b && lo - a < FILL.rest) lo = a; if (a < hi && hi <= b && b - hi < FILL.rest) hi = b; }
  for (const p of places) { const a = w(p.at), b = a + p.length; if (p.kind === "city" && a <= hi + 3 && b >= lo - 3) return null; }
  if (lo <= 3 && places[places.length - 1].kind === "city" || hi >= LAP - 3 && places[0].kind === "city") return null;
  return { lo, hi };
}
/* How well a draw of places could be filled: 0 where the tunnels it allows keep FILL.first and FILL.gap, else how many m too far, in km. */
function shortOf(spots, places, LAP, start) {
  const at = spots.filter((t) => woodsOf(t, places, LAP)).map((t) => (((t.at - start) % LAP) + LAP) % LAP).sort((a, b) => a - b);
  if (!at.length) return LAP / 1000;
  let over = Math.max(0, at[0] - FILL.first); at.forEach((a, i) => { over = Math.max(over, (i ? a - at[i - 1] : a + LAP - at[at.length - 1]) - FILL.gap); });
  return over / 1000;
}
/* The tunnels of the lap, out of `main` (tunnelsFor's, the long ones in its forests, kept where they can be) and as few more as keep to FILL, the best placed: least far off the even, and in the open country before the suburbs. */
export function fillTunnels(main, spots, places, LAP, start) {   // `start`: where a run's first frame is
  const from = (t) => (((t.at - start) % LAP) + LAP) % LAP, cost = (t) => (t.main ? 0.1 : 1 + shareOf(placeAt(places, t.at + t.length / 2, LAP), "metro") * 0.6 + (t.length < 260 ? 0.2 : 0));
  const all = [...main.map((t) => ({ ...t, main: true })), ...spots.filter((t) => woodsOf(t, places, LAP)).map((t) => ({ ...t }))].sort((a, b) => from(a) - from(b)), n = all.length;
  const late = (d, most) => (d > most ? 40 + (d - most) / 50 : (d / most) ** 2 * 0.5);
  let best = null;
  for (let f = 0; f < n; f++) {   // the first one met; then the cheapest way on round to it again
    const sum = Array(n).fill(Infinity), prev = Array(n).fill(-1); sum[f] = cost(all[f]) + late(from(all[f]), FILL.first); if (best && sum[f] >= best.v) continue;
    for (let i = f; i < n; i++) {
      if (!isFinite(sum[i])) continue;
      for (let j = i + 1; j < n; j++) { const d = from(all[j]) - from(all[i]); if (d < FILL.least) continue; const v = sum[i] + cost(all[j]) + late(d, FILL.gap); if (v < sum[j]) { sum[j] = v; prev[j] = i; } }
      const round = from(all[f]) + LAP - from(all[i]); if (i !== f && round < FILL.least) continue;
      const v = sum[i] + late(round, FILL.gap); if (!best || v < best.v) { const list = []; for (let k = i; k >= 0; k = prev[k]) list.push(all[k]); best = { v, list }; }
    }
  }
  return Object.freeze((best?.list ?? []).reverse().map((t) => Object.freeze({ at: t.at, length: t.length, ...(t.main ? {} : { own: true }) })));
}
/* The places with each filling tunnel's forest cut into them. */
export function woodsIn(places, tunnels, LAP) {
  const base = places[0].at; let list = places.map((p) => ({ ...p, lo: (((p.at - base) % LAP) + LAP) % LAP }));
  for (const t of tunnels) {
    if (!t.own) continue;
    const w = woodsOf(t, places, LAP); if (!w) continue;
    const mid = (w.lo + w.hi) / 2, lanes = list.find((p) => p.lo <= mid && mid < p.lo + p.length)?.lanes ?? list[0].lanes, out = [];
    for (const p of list) { const a = p.lo, b = p.lo + p.length; if (b <= w.lo || a >= w.hi) { out.push(p); continue; } if (a < w.lo) out.push({ ...p, length: w.lo - a }); if (b > w.hi) out.push({ ...p, lo: w.hi, length: b - w.hi }); }
    out.push({ kind: "forest", lanes, lo: w.lo, length: w.hi - w.lo }); list = out.sort((a, b) => a.lo - b.lo);
  }
  const joined = []; for (const p of list) { const q = joined[joined.length - 1]; if (q?.kind === "forest" && p.kind === "forest" && tunnels.some((t) => t.own)) q.length += p.length; else joined.push({ ...p }); }
  for (const kind of new Set(places.map((p) => p.kind))) {   // a kind of place the woods have taken the last of has another's: the one that suits it best, of a kind there are more of
    if (joined.some((p) => p.kind === kind)) continue;
    const n = joined.length, fit = (p, i) => (p.kind === "forest" || joined.filter((q) => q.kind === p.kind).length < 2 ? 0 : (FIT[kind][p.lanes] ?? 1) * nextTo(joined[(i + n - 1) % n].kind, kind) * nextTo(kind, joined[(i + 1) % n].kind)), k = joined.reduce((b, p, i) => (fit(p, i) > fit(joined[b], b) ? i : b), 0);
    if (fit(joined[k], k) > 0) joined[k].kind = kind;
  }
  return Object.freeze(joined.map((p) => Object.freeze({ at: Math.round(base + p.lo) % LAP, length: Math.round(p.length), lanes: p.lanes, kind: p.kind })));
}
/* How far inside a tunnel u is, m (negative: how far to the nearest mouth), and which tunnel. */
export function boreAt(tunnels, u, LAP) {
  let best = { m: -Infinity, t: null };
  for (const t of tunnels ?? []) { let d = (((u - t.at) % LAP) + LAP) % LAP; if (d > (LAP + t.length) / 2) d -= LAP; const m = Math.min(d, t.length - d); if (m > best.m) best = { m, t, d }; }
  return best;
}
