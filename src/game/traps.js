/* =====================================================================
   WHERE THE SPEED TRAPS ARE (Jay, 29 December 2026: "we might be at the point where we add police/speed traps ... This could be a modifier on an exit or along the main highway"). Endless only, on a lap with side roads.

   A TRAP is a stretch of wide shoulder on the right, BAY.wide m of it, where a police car (police.js) stands well off the lanes, with room ahead of it to get up to speed before it has to be in one. Along the highway they stand from
   GAP m apart, drawn with the lap; on a side road that has one (sideroads.js `trap`), past its middle. The shoulder is there whether or not a car is.

   A CAR'S PATH ENDS HALF WAY ALONG EVERY ROAD (sim/graph.js), and one on the shoulder must be back in its lane by then (sim/skirt.js), so a trap has all of its run in one half.
   Pure: no React, no three, no canvas. Every number [invented, for Jay].
   ===================================================================== */
import { SIDE_BASE } from "./sideroads.js";

export const BAY = Object.freeze({ wide: 3.4, taper: 25, before: 22, run: 270, most: 400 });   // m: the shoulder's width there, how it opens and closes, and how far it reaches behind the police car and ahead of it: `run` at least, and up to `most` where the road has the room, which is what lets it be up to speed as they pass
export const TRAPS = Object.freeze({ MOST: 5, GAP: 2400, TRIES: 60, PAST: 20, END: 130 });    // on the highway: how many a lap at most, and m between them; m past a road's middle that one stands at least; m its shoulder stops short of a side road's end
/* m clear of the junction before and after, by what it is: where an exit's lanes begin and where they come back, the road's right edge moves and a side road runs beside it */
const AFTER = { fork: 520, join: 300, drop: 750, entrance: 500 }, BEFORE = { fork: 700, join: 330, exit: 500 };

/* The traps of the highway: [{ u, sec, k, at, run }], `at` m along road lanes-<sec>-<k>, `run` how far its shoulder goes on; `signs`: where the big signs stand, u. */
export function trapSpots(rand, J, lay, signs, LAP) {
  const halves = [];
  J.forEach((j, i) => {
    const a = j.u, n = J[(i + 1) % J.length], b = i + 1 < J.length ? n.u : J[0].u + LAP, mid = (a + b) / 2, k = J.slice(0, i).filter((q) => q.section === j.section).length;
    for (const [lo, hi] of [[a + (AFTER[j.kind] ?? 120), Math.min(mid - 5, b - (BEFORE[n.kind] ?? 120))], [Math.max(mid + TRAPS.PAST, a + (AFTER[j.kind] ?? 120)), b - (BEFORE[n.kind] ?? 120)]])
      if (hi - BAY.run > lo) halves.push({ lo, hi: hi - BAY.run, last: hi, a, sec: j.section, k });
  });
  if (!halves.length) return [];
  const wrap = (u) => ((u % LAP) + LAP) % LAP, apart = (x, y) => { const d = Math.abs(wrap(x) - wrap(y)); return Math.min(d, LAP - d); };
  /* not across a tunnel, whose walls stand where the shoulder would, nor through the posts of a big sign, nor over a patch of shoulder that is there already */
  const clear = (u, run) => { const hits = (from, to, room) => { const d = wrap(u - BAY.before - to - room), span = run + BAY.before + (to - from) + 2 * room; return LAP - d < span; };
    return !(lay.tunnels ?? []).some((t) => hits(t.at, t.at + t.length, 60)) && !signs.some((s) => hits(s, s, 12)) && !lay.shoulders.some(([side, from, to]) => side === "right" && hits(from, to, 10)); };
  const out = [], room = halves.reduce((s, h) => s + h.hi - h.lo, 0);
  for (let t = 0; t < TRAPS.TRIES && out.length < TRAPS.MOST; t++) {
    let x = rand() * room, h = halves[0]; for (h of halves) { if (x < h.hi - h.lo) break; x -= h.hi - h.lo; }
    const u = Math.round(h.lo + Math.min(x, h.hi - h.lo));
    const run = [Math.min(BAY.most, Math.floor(h.last - u)), BAY.run].find((m) => clear(u, m));
    if (run && out.every((q) => apart(q.u, u) >= TRAPS.GAP)) out.push(Object.freeze({ u, sec: h.sec, k: h.k, at: u - h.a, run }));
  }
  return Object.freeze(out.sort((p, q) => wrap(p.u) - wrap(q.u)));
}
const lengthOf = (pts) => pts.reduce((s, p, i) => s + (i ? Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
/* Every trap on the map `m` of layout `lay`: [{ road, at, side, u, run }]; `side` the side road it is on, or null; `at` m along the road. */
export function trapsOn(m, lay) {
  const roads = new Map(m.roads.map((r) => [r.id, r]));
  return [
    ...(lay.traps ?? []).map((t) => ({ road: `lanes-${t.sec}-${t.k}`, at: t.at, side: null, u: t.u, run: t.run })),
    ...(lay.sides ?? []).flatMap((s, i) => { const road = `lanes-${SIDE_BASE + i}-0`; if (!s.trap || !roads.has(road)) return [];
      const L = lengthOf(roads.get(road).points), at = Math.round(L / 2 + TRAPS.PAST); return [{ road, at, side: i, u: null, run: Math.round(Math.max(BAY.run, Math.min(BAY.most, L - at - TRAPS.END))) }]; }),
  ].filter((t) => roads.has(t.road));
}
/* ...and the shoulder each stands on, as a patch of its road (map/shoulder.js). */
export const bayOf = (t) => ({ side: "right", from: t.at - BAY.before, to: t.at + t.run, width: BAY.wide, taper: BAY.taper });
