/* =====================================================================
   SIDE ROADS: CHOOSE YOUR ROAD (Jay, 9 December 2026: "We could make the endless highway include some interchanges as well, and perhaps make the connecting highways different difficulty levels. This will allow the
   driver to choose their path and take a more difficult stretch of road for greater rewards. Almost like making it to a room choice in a roguelike/lite"; 23 December, from a list of ideas: "Choose your road").

   A SIDE ROAD leaves the lane sections' loop (sections.js), runs 1.3 to 2 km through the land inside it, and comes back on to the loop farther round the same straight. Each lap has six points where roads leave, two at
   once at most of them (sections.js SIDES; Jay, 23 December: "Bring them closer"). It is one map and one run: the wave, the score, the chain, the clock and the ghost all carry on.

   HOW IT IS TAKEN: BY LANE, NOT BY A BUTTON [invented, for Jay]. The highway's right lanes, as many as the side road has, ARE its lanes: be in one where the road forks and you are on the side road; be left of them and
   you stay on the highway. Signs say which lanes are whose from SIGNS[0] m before. The fork is a gentle one, driven at full speed: the old exits are a 35 degree corner that throws a car off the road above about 90 km/h
   [M, 23 December, tools/verify-sideroads.mjs section 3 restates it].

   HOW IT ENDS: its lanes, all of them, come alongside the loop and are its right lanes again (sections.js `join`). Nobody merges, so nothing backs up [Jay, 23 December, of the first build, where it narrowed to one lane and an
   acceleration lane: "the merge lane to go back into the highway can get backed up and the game punishes you for going too slow, but you're stuck in a jam or single lane"].

   WHAT IT PAYS: every point scored on it is worth `pay` times (endless.js enTick). Driving into it is a new wave and driving out of it is another, as every new section is.

   The path is drawn in the straight's own frame: X m along the way the loop drives from where the side road leaves, Y m to the right of the loop's line. Pure: no React, no three, no canvas.
   Every number [invented, for Jay] unless marked.
   ===================================================================== */
import { road, LANE } from "../map/format.js";
import { fitOf } from "./tires.js";
import { YARD, yardPatch, padShare } from "./yard.js";

export const KINDS = Object.freeze({
  /* two lanes, one bend after another, over hills: nowhere to hide from a slow car */
  ridge: Object.freeze({ id: "ridge", name: "RIDGE ROAD", say: "2 lanes, bends", lanes: 2, kmh: 80, pay: 2, trucks: 0.05, busy: 1.15, bend: 385, swing: [170, 480], turns: 4, climb: { grade: [0.055, 0.08], steady: [30, 160] } }),
  /* three lanes, nearly straight, half of it trucks, and more of everything */
  /* two lanes, wide bends, and the fastest limit in the game: points need the pace of it (pace.js) */
  express: Object.freeze({ id: "express", name: "EXPRESS ROAD", say: "2 lanes, fast", lanes: 2, kmh: 120, pay: 1.5, trucks: 0.05, busy: 1, bend: 860, swing: [230, 360], turns: 2, climb: { grade: [0.025, 0.045], steady: [200, 420] } }),
  trucks: Object.freeze({ id: "trucks", name: "TRUCK ROUTE", say: "3 lanes, trucks", lanes: 3, kmh: 100, pay: 1.5, trucks: 0.5, busy: 1.3, bend: 620, swing: [230, 360], turns: 2, climb: { grade: [0.02, 0.035], steady: [260, 520] } }),
  /* WIDE: four lanes and the fastest limit there is (Jay, 23 December: "Can the off ramp ever lead to a 4+ lane option? We could have a high speed drivers modifier added here, among others that make sense in a wider highway"). It takes four of the
     highway's lanes, so it is always an exit of its own, never one of a pair, and at least one a lap (sections.js draftSides) */
  wide: Object.freeze({ id: "wide", name: "SPEEDWAY", say: "4 lanes, very fast", lanes: 4, kmh: 130, pay: 1.5, trucks: 0.08, busy: 1.1, bend: 1020, swing: [230, 360], turns: 2, climb: { grade: [0.025, 0.045], steady: [200, 420] } }),
});
export const PAIR_KINDS = Object.freeze(["ridge", "express", "trucks"]);   // the kinds an exit of a pair can be
/* WHO DRIVES THERE (Jay, 23 December: "I'm interested to see how modifying [the drivers' skill ratings] could change the player experience dynamically ... This is in line with the player making destination choices at the
   interchanges, maybe it can be one factor that adds or takes away from accumulation of points"). Each side road also draws its drivers: `skill` is the sim's own dial (sim/skill.js, -1 to 1) while the player is on it, in
   place of the wave's, and `pay` is added to what the road pays. */
export const DRIVERS = Object.freeze({
  good: Object.freeze({ id: "good", say: "good drivers", skill: 0.8, pay: -0.25 }),
  bad: Object.freeze({ id: "bad", say: "bad drivers", skill: -0.8, pay: 0.5 }),
});
/* THE EXTRAS (Jay, 23 December, having driven the first build: "We should have a lot more exits, combining more variables to let players take control of their run ... Maybe a chance for rivals/street racers for example, or
   bad weather"): some side roads have one more thing, for more pay. `snow`: it snows there, whatever the weather on the highway (endless.js roadSky). `racers`: that many street racers wait for you
   there (race.js raceWait; up to three, raced together).
   `deep`: deep snow (sim/tracks.js DEEP; Jay, the same day, having driven the snow: "I think an extra deep snow road type is needed"), which pays more than snow and has words of its own in the names, so it is known before the exit. */
export const EXTRAS = Object.freeze({
  snow: Object.freeze({ id: "snow", say: "lanes under snow", pay: 0.5 }),
  racers: Object.freeze({ id: "racers", say: "street racer", racers: 1, pay: 0.5, not: Object.freeze(["ridge"]) }),
  deep: Object.freeze({ id: "deep", say: "deep snow", pay: 1 }),
  /* `fast`: on the wide road, drivers in a hurry (Jay: "a high speed drivers modifier"): the traffic there wants TEMPO.pace times its speed and keeps TEMPO.gap of its room */
  fast: Object.freeze({ id: "fast", say: "fast drivers", pay: 0.5, only: Object.freeze(["wide"]) }),
  rain: Object.freeze({ id: "rain", say: "rain", pay: 0.25 }),
  heavy: Object.freeze({ id: "heavy", say: "heavy rain", pay: 0.5 }),
});
/* The weather a side road has of its own (conditions.js), whatever the highway's: the two snows, or the two rains (Jay, 23 December: "Same idea, we should have rain and heavy rain"); null where it has the highway's. */
export const weatherOn = (s) => (isSnowy(s) ? "snow" : s?.extra === "rain" || s?.extra === "heavy" ? s.extra : null);
/* Under snow, deep or not. */
export const TEMPO = Object.freeze({ pace: 1.2, gap: 0.8 });   // [invented, for Jay]
export const isSnowy = (s) => s?.extra === "snow" || s?.extra === "deep";
/* AND A PLOW (plow.js; Jay, 23 and 24 December: "Snow plows making the road better is good", "Add plows"): on some of the snow roads, deep or not, one clears the right lane ahead of the player. It holds better there, so the road
   pays a little less. At least one a lap where there is snow, and never both of a pair. Drawn from a stream of its own, so a road code has the roads it always had. */
export const PLOWED = Object.freeze({ chance: 0.5, pay: -0.25, say: "plowed" });   // [invented, for Jay]
export const PLOW_PAINT = "#e8641b";   // highway orange [invented, for Jay]
export function plowSides(sides, rand) {
  const can = sides.map((s, i) => (isSnowy(s) ? i : -1)).filter((i) => i >= 0), draws = can.map(() => rand()), sure = can.length ? can[draws.indexOf(Math.min(...draws))] : -1, on = new Set();
  can.forEach((i, k) => { if ((i === sure || draws[k] < PLOWED.chance) && !(sides[i - 1]?.exits === 2 && on.has(i - 1)) && !(sides[i].exits === 2 && i + 1 === sure)) on.add(i); });
  return sides.map((s, i) => (on.has(i) ? { ...s, plow: true } : s));
}
/* AND A SPEED TRAP (police.js; Jay, 29 December: "police/speed traps, who would chase both the player and NPC cars ... This could be a modifier on an exit or along the main highway"): on some of the side roads a police car waits half
   way along. At least one a lap, never both of a pair, and none under snow, where nobody goes that fast. Drawn from a stream of its own, so a road code has the roads it always had. */
export const TRAPPED = Object.freeze({ chance: 0.4, pay: 0.5, say: "police" });   // [invented, for Jay]
export function trapSides(sides, rand) {
  const can = sides.map((s, i) => (isSnowy(s) ? -1 : i)).filter((i) => i >= 0), draws = can.map(() => rand()), sure = can.length ? can[draws.indexOf(Math.min(...draws))] : -1, on = new Set();
  can.forEach((i, k) => { if ((i === sure || draws[k] < TRAPPED.chance) && !(sides[i - 1]?.exits === 2 && on.has(i - 1)) && !(sides[i].exits === 2 && i + 1 === sure)) on.add(i); });
  return sides.map((s, i) => (on.has(i) ? { ...s, trap: true } : s));
}
export const EXTRA_CHANCE = 0.7;   // of a side road having one
/* TAKING THE SAME KIND AGAIN (Jay, the same message: "pushing the user to specialize even?"): each time in a run you take a kind of road you have taken before, it pays AGAIN more than the last time, up to AGAIN_MOST more. */
export const AGAIN = 0.25, AGAIN_MOST = 1;
export const againOf = (kind, taken) => Math.min(AGAIN_MOST, AGAIN * (taken?.[kind] ?? 0));
export const DRIVER_IDS = Object.freeze(Object.keys(DRIVERS));
export const KIND_IDS = Object.freeze(Object.keys(KINDS));

/* The side roads' sections are numbered from SIDE_BASE, apart from the loop's own (sections.js SECTIONS): side road i is section SIDE_BASE + i, so whatever reads a section reads these too. */
export const SIDE_BASE = 100;
export const isSide = (sec) => sec != null && sec >= SIDE_BASE;
export const sideOf = (sec, lay) => (isSide(sec) ? lay?.sides?.[sec - SIDE_BASE] ?? null : null);
export const kindOf = (sec, lay) => { const s = sideOf(sec, lay); return s ? KINDS[s.kind] : null; };
/* What a metre is worth on a side road, its own pay, its drivers', its extra's and for having taken its kind before (`taken`: how often, { kind: n }, not counting this time); and in section `sec`: that, or 1. */
export const sidePay = (s, taken = null) => s.station ? 1 : KINDS[s.kind].pay + (DRIVERS[s.drivers]?.pay ?? 0) + (EXTRAS[s.extra]?.pay ?? 0) + (s.plow ? PLOWED.pay : 0) + (s.trap ? TRAPPED.pay : 0) + againOf(s.kind, taken);
export const payOf = (sec, lay, taken = null) => { const s = sideOf(sec, lay); return s ? sidePay(s, taken) : 1; };
/* What the signs say of it: "2 lanes, bends, bad drivers". */
/* ITS OWN NAME, MADE FROM WHAT IS ON IT (Jay, 23 December, having driven it: "the signs should just match the exits the player is going to take. The names should be generated and descriptive of the parameters you'll face on
   that route"). Three words, each a fact: what stands out there (its snow, its street racer, or the lie of the road: steep where a climb reaches STEEP, rolling where a truck route's or an express road's reaches ROLLING), the kind of road, and
   who drives it (bad drivers a Chaos or a Gamble, good ones a Drive or a Cruise). Drawn with the lap, so a road code always has the same names, and no two roads of a lap share a word but the kind's or the drivers' own.
   Short enough to read at speed: NAME_MOST letters. [invented, for Jay: the words] */
export const NAME_MOST = 21, STEEP = 0.075, ROLLING = 0.055;
export const WORDS = Object.freeze({
  snow: ["Blizzard", "Whiteout", "Frozen", "Icy"], deep: ["Deep Snow", "Snowdrift", "Buried", "Snowed In"], rain: ["Rainy", "Wet", "Drizzle"], plowed: ["Plowed", "Cleared", "Snowplow"], dug: ["Dug Out", "Carved Out"], heavy: ["Downpour", "Stormy", "Flooded"], racers: ["Racer", "Rival", "Outlaw", "Showdown"],
  steep: ["Steep", "Sheer", "Towering"], winding: ["Winding", "Twisty", "Crooked"], rolling: ["Rolling", "Hilly"], laden: ["Heavy", "Loaded", "Big Rig"], fast: ["Fast", "Open", "Full Speed"],
  ridge: ["Ridge", "Summit", "Peak"], trucks: ["Truck", "Freight", "Cargo"], express: ["Express", "Freeway"], wide: ["Speedway", "Strip"], hurried: ["Rushing", "Flying", "Hurried"], trap: ["Radar", "Patrolled", "Speed Trap"],
  bad: ["Chaos", "Gamble", "Mayhem", "Scramble"], good: ["Drive", "Cruise", "Stroll"],
});
export const standsOut = (s) => { const g = s.steep ?? 0; return s.extra === "fast" ? "hurried" : s.plow ? (s.extra === "deep" ? "dug" : "plowed") : s.extra ?? (s.kind === "ridge" ? (g >= STEEP ? "steep" : "winding") : g >= ROLLING ? "rolling" : s.kind === "trucks" ? "laden" : "fast"); };
export function nameSides(sides, rand) {
  const used = new Set();
  return sides.map((s) => {
    let best = null;
    for (let t = 0; t < 60; t++) {
      const w = [standsOut(s), s.kind, s.drivers].map((k) => WORDS[k][Math.floor(rand() * WORDS[k].length)]), name = w.join(" "), again = w.filter((q) => used.has(q)).length + (name.length > NAME_MOST ? 10 : 0) + (used.has(name) ? 5 : 0);
      if (!best || again < best.again) best = { w, name, again };
      if (!again) break;
    }
    for (const q of [...best.w, best.name]) used.add(q);
    return { ...s, name: best.name };
  });
}
/* A side road with a speed trap says that first, in place of what else stands out, and keeps the rest of its name where that fits the sign. Done after the names are made, so every other road keeps the one its road code always gave it. */
export function nameTraps(sides, rand) {
  const all = new Set(sides.map((s) => s.name)), firsts = [];
  return sides.map((s) => {
    if (!s.trap) return s;
    const at = Math.floor(rand() * WORDS.trap.length), ends = s.name.split(" ").slice(-2), first = WORDS.trap.map((_, i) => WORDS.trap[(at + i) % WORDS.trap.length]);
    const can = first.flatMap((f, i) => WORDS[s.kind].flatMap((k) => WORDS[s.drivers].map((d) => ({ f, name: `${f} ${k} ${d}`, off: (k !== ends[0]) + (d !== ends[1]) + 0.1 * i + 1.5 * firsts.filter((x) => x === f).length })))).filter((c) => c.name.length <= NAME_MOST && !all.has(c.name)).sort((a, b) => a.off - b.off);
    firsts.push(can[0].f); all.add(can[0].name);
    return { ...s, name: can[0].name };
  });
}
export const nameOf = (s) => (s.name ?? KINDS[s.kind].name).toUpperCase();
/* THE EXITS AHEAD of `u` m round the loop, nearest first, for any sign along the way: [{ d: m to it, roads: [{ name, say, pay, side: "left" | "right" | null }] }], the left lane's first as on the card. The one place a sign
   anywhere gets an exit's name from. */
export function exitsAhead(lay, u, lap) {
  const S = lay?.sides ?? [], one = (s, side) => ({ name: nameOf(s), say: saysOf(s), pay: s.station ? null : sidePay(s), side });
  return S.flatMap((s, i) => (s.exits ? [{ d: (((s.fork - u) % lap) + lap) % lap, roads: s.exits === 2 ? [one(S[i + 1], "left"), one(s, "right")] : [one(s, null)] }] : [])).sort((a, b) => a.d - b.d);
}
export const saysOf = (s, tires = null) => s.station ? "Bank your score" : `${tires && fitOf(tires) ? KINDS[s.kind].say.replace(/^\d lanes, /, "") : KINDS[s.kind].say}, ${DRIVERS[s.drivers].say}${s.extra ? `, ${s.plow && s.extra === "snow" ? "snow" : s.trap && s.extra === "racers" ? "racer" : EXTRAS[s.extra].say}` : ""}${s.plow ? `, ${PLOWED.say}` : ""}${s.trap ? `, ${TRAPPED.say}` : ""}`;

export const SIGNS = Object.freeze([1000, 450]);   // m before the fork the big signs stand; a third is at the fork
/* How far before side road `i`'s fork it may be told of: SIGNS[0] m, or from the last join before it, for the right lanes are not the exit's until the road before has given them back. For the inner of a pair, from the outer's fork. */
export const CLEAR_OF_JOIN = 60;    // m past that join [invented]
export function toldFrom(lay, i, lap) {
  const s = lay.sides[i];
  if (!s.exits) return TWIN;
  return Math.min(SIGNS[0], ...lay.sides.map((q) => ((((s.fork - q.join) % lap) + lap) % lap) - CLEAR_OF_JOIN));
}
const STEP = 4;                     // m between the road's points, as the loop's
const EASE = 60;                    // m a bend takes to come on and go off, so it is steered into and not met all at once
export const MARGIN = 1.2;         // m of paved edge beside the lanes, both sides, all the way: too narrow to drive in (a car is 1.8 m wide), wide enough that a wheel over the line in a bend is not the end of a run
const GORE = 40;                    // m past the fork before the left margin begins: before that the loop's own curb lane is there, as it is again over the last GORE m
const FORK_RUN = 180;               // m the side road runs beside the loop before it turns away, and after it comes back
const GORE_WIDE = 4.5;               // m [invented]
const r2 = (v) => Math.round(v * 10000) / 10000;
const slopeAt = (plan, j) => { const a = plan[Math.max(0, j - 1)], b = plan[Math.min(plan.length - 1, j + 1)]; return (b.Y - a.Y) / (b.X - a.X || 1); };

/* THE PATH IN PLAN: a line through corners, each rounded at the kind's bend radius, then eased. `D` m along the loop from the fork to the entrance, `y0` and `y1` m right of the loop's line at the two ends.
   `ys`: how far the road swings out at each of its turns. Returns points STEP m apart: { X, Y, s }. */
export function planOf(kind, D, y0, y1, ys) {
  const R = KINDS[kind].bend, n = ys.length;
  const xs = ys.map((_, i) => FORK_RUN + ((D - 2 * FORK_RUN) * (i + 1)) / (n + 1));
  const V = [{ X: 0, Y: y0 }, { X: FORK_RUN, Y: y0 }, ...xs.map((X, i) => ({ X, Y: ys[i] })), { X: D - FORK_RUN, Y: y1 }, { X: D, Y: y1 }];
  const raw = [V[0]];
  const put = (p) => { const a = raw[raw.length - 1], d = Math.hypot(p.X - a.X, p.Y - a.Y), k = Math.max(1, Math.ceil(d)); for (let i = 1; i <= k; i++) raw.push({ X: a.X + ((p.X - a.X) * i) / k, Y: a.Y + ((p.Y - a.Y) * i) / k }); };
  let used = 0;
  for (let i = 1; i + 1 < V.length; i++) {
    const a = V[i - 1], b = V[i], c = V[i + 1], h0 = Math.atan2(b.Y - a.Y, b.X - a.X), h1 = Math.atan2(c.Y - b.Y, c.X - b.X), th = h1 - h0, t = R * Math.tan(Math.abs(th) / 2);
    const inL = Math.hypot(b.X - a.X, b.Y - a.Y), outL = Math.hypot(c.X - b.X, c.Y - b.Y);
    if (used + t + EASE / 2 > inL || t + EASE / 2 > outL) return null;   // the bend does not fit between its neighbours
    used = t;
    const p = { X: b.X - Math.cos(h0) * t, Y: b.Y - Math.sin(h0) * t }, sg = Math.sign(th) || 1, m = Math.max(2, Math.ceil((R * Math.abs(th)) / 1));
    put(p);
    const cx = p.X - Math.sin(h0) * R * sg, cy = p.Y + Math.cos(h0) * R * sg;
    for (let k = 1; k <= m; k++) { const h = h0 + (th * k) / m; raw.push({ X: cx + Math.sin(h) * R * sg, Y: cy - Math.cos(h) * R * sg }); }
  }
  put(V[V.length - 1]);
  /* every metre, then eased: each point the mean of the EASE m round it, which turns a bend's sudden start into a steady one */
  const dense = every(raw, 1), half = EASE / 2;
  const sx = [0], sy = [0];
  for (const p of dense) { sx.push(sx[sx.length - 1] + p.X); sy.push(sy[sy.length - 1] + p.Y); }
  const eased = dense.map((p, i) => { const w = Math.min(half, i, dense.length - 1 - i); const lo = i - w, hi = i + w + 1; return { X: (sx[hi] - sx[lo]) / (hi - lo), Y: (sy[hi] - sy[lo]) / (hi - lo) }; });
  return every(eased, STEP);
}
/* Points `d` m apart along a line, its last point kept. */
function every(pts, d) {
  const out = [{ ...pts[0], s: 0 }];
  let s = 0, next = d;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b.X - a.X, b.Y - a.Y);
    while (L > 0 && next <= s + L) { const f = (next - s) / L; out.push({ X: a.X + (b.X - a.X) * f, Y: a.Y + (b.Y - a.Y) * f, s: next }); next += d; }
    s += L;
  }
  const last = pts[pts.length - 1];
  if (s - out[out.length - 1].s < d * 0.5 && out.length > 1) out.pop();
  out.push({ X: last.X, Y: last.Y, s });
  return out;
}

/* A DRAW OF ONE SIDE ROAD, or null where it does not fit: its kind, where on the loop it leaves (`fork`) and comes back (`join`), who drives there and how it swings. */
/* TWO EXITS AT ONE POINT (Jay, the same message: "Maybe even multiple exits at a single point"): the outer road's lane is the right one of the two and leaves first, the inner one's leaves TWIN m on; the outer road stays outside
   the inner one all the way (PLACE swings; twinsApart holds it), and joins again after it. */
export const TWIN = 160;
export const PLACE = Object.freeze({ single: Object.freeze({ swing: [110, 300] }), inner: Object.freeze({ swing: [85, 135] }), outer: Object.freeze({ swing: [185, 290] }) });
const TURN = 620;   // m along the highway for each turn of a side road, about: a short one swings out and back, a long one winds
export function drawSide(rand, kind, fork, join, place = "single") {
  const K = KINDS[kind], [lo, hi] = PLACE[place].swing, turns = Math.max(1, Math.min(K.turns, Math.round((join - fork) / TURN) - 1));
  const out = rand() < 0.5, ys = Array.from({ length: turns }, (_, i) => { const far = (i % 2 === 0) === out, mid = (lo + hi) / 2; return Math.round(far ? mid + (0.55 + 0.45 * rand()) * (hi - mid) : lo + 0.45 * rand() * (mid - lo)); });
  const drivers = DRIVER_IDS[Math.floor(rand() * DRIVER_IDS.length)], can = Object.values(EXTRAS).filter((e) => !e.not?.includes(kind) && (!e.only || e.only.includes(kind))), x = rand(), y = rand();
  return { kind, drivers, ...(x < EXTRA_CHANCE ? { extra: can[Math.floor(y * can.length)].id } : {}), fork, join, ys };
}
/* Whether the outer road, plan `b` from `fb` m along the loop, keeps clear of the inner one, plan `a` from `fa`: APART m between their left edges and more than the inner one's width, wherever both have left the loop. */
const APART = 26;
export function twinsApart(a, fa, b, fb, S = 260) {
  let k = 0;
  for (const p of a) { if (p.s < S) continue; const X = fa + p.X - fb; while (k < b.length - 1 && b[k].X < X) k++; if (b[k].Y - p.Y < APART) return false; }
  return true;
}

/* THE CLIMBS OF A SIDE ROAD `S` m long: the loop's own kind of line (sections.js climbZ: grades joined by vertical curves), drawn by the kind's numbers in `climb`. Over its first FOLLOW m or more (followOf), beside the
   loop and through its own first junctions, and over its last, it is at the loop's height; between, it rises and falls by turns, leaving the one at the loop's grade there and meeting the other at the loop's. `ends` = { z0, g0, z1, g1 }: the
   loop's height and grade where it stops and starts following. Returns the grades [{ at, g }], `at` counted from LEAD m before the side road so the line never closes on itself; null where none fits. */
export const FOLLOW = 240;          // m: past the add and the split (piecesOf), with room for their joins
export const BESIDE = 65;           // m from the loop's line: nearer than this the side road keeps the loop's height, so there is room for the land between them to rise or fall [invented: the loop's far edge is up to 20 m out, each road's bed 8 m more, and 25 m of slope are left]
/* How far in from each end side road plan `plan` keeps the loop's height: FOLLOW m, and on until it is BESIDE m out. */
export const followOf = (plan) => { const S = plan[plan.length - 1].s, a = plan.find((p) => p.s >= FOLLOW && p.Y >= BESIDE), b = [...plan].reverse().find((p) => S - p.s >= FOLLOW && p.Y >= BESIDE); return a && b && a.s < b.s ? [a.s, S - b.s] : null; };
const LEAD = 1000, HOLLOW = 40;     // m; and a hollow's room from a join (sections.js JOIN_BOX)
export function climbsAlong(rand, kind, S, ends, [f0, f1], { SAG_R, CREST_R }) {
  const { grade, steady } = KINDS[kind].climb, a = f0, b = S - f1, most = 0.085;
  const T = (x, y) => (Math.abs(y - x) * (y > x ? SAG_R : CREST_R)) / 2;
  for (let t = 0; t < 400; t++) {
    const g = []; let dir = rand() < 0.5 ? 1 : -1, room = b - a;
    for (;;) { const next = dir * (grade[0] + rand() * (grade[1] - grade[0])), use = 2 * T(g[g.length - 1] ?? ends.g0, next) + steady[0] + rand() * (steady[1] - steady[0]); if (use > room - 2 * T(next, ends.g1)) break; g.push(next); room -= use; dir = -dir; }
    if (g.length < 2) continue;
    /* where they meet, the steady lengths shared out unevenly; then every grade tipped by the same little to end at the right height */
    const w = Array.from({ length: g.length + 2 }, () => 0.4 + rand()), W = w.reduce((x, y) => x + y, 0);
    let at = null, off = 0;
    for (let k = 0; k < 20; k++) {
      const all = [ends.g0, ...g, ends.g1], R = all.slice(1).map((y, i) => T(all[i], y)), slack = b - a - 2 * R.reduce((x, y) => x + y, 0);
      if (slack < 0) { at = null; break; }
      let x = a; at = R.map((r, i) => { x += (slack * w[i]) / W + r; const u = x; x += r; return u; });
      const have = all.reduce((z, y, i) => z + y * ((at[i] ?? b) - (at[i - 1] ?? a)), 0);
      off = ends.z1 - ends.z0 - have;
      if (Math.abs(off) < 1e-4) break;
      const d = off / (at[at.length - 1] - at[0]);
      for (let i = 0; i < g.length; i++) g[i] += d;
    }
    if (!at || Math.abs(off) > 0.002 || g.some((y, i) => Math.abs(y) > most || Math.sign(y) !== Math.sign(g[0]) * (i % 2 ? -1 : 1) || Math.abs(y) < grade[0] * 0.6)) continue;
    const all = [ends.g0, ...g, ends.g1];
    return Object.freeze([{ at: 0, g: ends.g0 }, ...at.map((u, i) => ({ at: LEAD + u, g: all[i + 1] }))].map(Object.freeze));
  }
  return null;
}
/* The height at point `p` ({ X, s }) of side road `side`'s plan, `S` m long; `loop(u)` the loop's height at u. Beside the loop it is the loop's height straight across from it, so the ground between the two is level. */
export function sideZ(side, p, S, loop, climbZ) {
  const [f0, f1] = side.follow ?? [];
  if (side.level != null) { const w = padShare(p.s, S), own = side.climbs && p.s > f0 && p.s < S - f1 ? loop(side.fork + side.leaves) + climbZ(LEAD + p.s, side.climbs) - climbZ(LEAD + f0, side.climbs) : loop(side.fork + p.X); return own + (side.level - own) * w; }   // THE TRAVEL CENTER stands on level ground (yard.js)
  if (!side.climbs || p.s <= f0 || p.s >= S - f1) return loop(side.fork + p.X);
  return loop(side.fork + side.leaves) + climbZ(LEAD + p.s, side.climbs) - climbZ(LEAD + f0, side.climbs);
}
/* Where a plan is `s` m along: { X, slope: metres along the loop for each metre of it }. */
export function planAt(plan, s) {
  let i = 1; while (i < plan.length - 1 && plan[i].s < s) i++;
  const a = plan[i - 1], b = plan[i], f = (s - a.s) / (b.s - a.s || 1);
  return { X: a.X + (b.X - a.X) * f, slope: (b.X - a.X) / (b.s - a.s || 1) };
}

/* BUILD side road `i` of a layout onto the map `m`: its roads and its joins. `ends` = { fork: { x, y, h, y0 }, join: { y1 }, before, after, from, to } where x, y, h are the loop's line where it leaves, y0 and y1 the
   side road's distance right of it at each end, before / after the loop roads either side of the fork, from / to those either side of the join. `zAt(p, S)`: the height at point p of its plan (sideZ). */
export function buildSide(m, i, side, ends, zAt) {
  const plan = planOf(side.kind, side.join - side.fork, ends.y0, ends.y1, side.ys);
  if (!plan) throw new Error(`side road ${i}: its bends do not fit`);
  const S = plan[plan.length - 1].s, c = Math.cos(ends.h), sn = Math.sin(ends.h);
  const at = (k, off) => {   // point k of the plan, `off` m to its right
    const p = plan[k], a = plan[Math.max(0, k - 1)], b = plan[Math.min(plan.length - 1, k + 1)], h = Math.atan2(b.Y - a.Y, b.X - a.X);
    const X = p.X - Math.sin(h) * off, Y = p.Y + Math.cos(h) * off;
    return { x: r2(ends.x + X * c - Y * sn), y: r2(ends.y + X * sn + Y * c), z: r2(zAt(p, S)) };
  };
  const K = KINDS[side.kind], id = `lanes-${SIDE_BASE + i}-0`, ids = [id], off = ((K.lanes - 1) / 2) * LANE;
  m.roads.push(road({ id, kind: "highway", lanes: K.lanes, oneWay: true, speed: K.kmh, points: plan.map((_, j) => at(j, off)), fork: true, beside: true }));
  const R = m.roads[m.roads.length - 1];
  R.shoulder = [{ side: "left", from: GORE, to: S - GORE, width: MARGIN, taper: 20 }, { side: "right", from: -1, to: S + 1, width: MARGIN, taper: 0 }];
  if (side.station) R.shoulder.push(yardPatch);   // THE GAS STATION'S FORECOURT (station.js), only on a lap that has them
  /* THE GORE IS PAVED (as a real one is): where the side road has just left the loop, or is about to join it, the wedge between the two is road until it is GORE_WIDE m across, so a car that changes its mind there is not on grass */
  plan.forEach((q, j) => { const w = q.s < S / 2 ? q.Y - ends.y0 : q.Y - ends.y1, dir = Math.hypot(1, slopeAt(plan, j)); if (w > 0.02 && w * dir < GORE_WIDE) R.shoulder.push({ side: "left", from: q.s - STEP / 2 - 0.1, to: q.s + STEP / 2 + 0.1, width: r2(w * dir + 0.1), taper: 0 }); });
  return { ids, first: ids[0], last: ids[ids.length - 1], S, plan };
}

/* ------------------------------------------------------------------ what the player is told */

/* THE CARD: from SIGNS[0] m before an exit (toldFrom), or a pair of them, what each road is, what it pays and which lane is its; then, for CARD_S s, that you are on it or back on the highway; and from JOIN_CARD m before it joins again, that
   there is nothing to do. Read from the run, never written to it. `u`: m round the loop (sections.js uOf), `lap` the loop's length, `lane`: the side road whose exit lane the car is in, or null, `taken`: the kinds taken before
   (againOf), `since`: s since the player drove on to a side road or off one, or null.
   { head, lit, rows: [{ name, say, pay, lit }] } (rows: one or two), or null. */
export const CARD_S = 3.5, JOIN_CARD = 350;
/* HOW YOUR TIRES SUIT IT (tires.js fitOf; Jay, 23 December: "tire options that would let a player specialize towards a certain road type"), said first on the card, in place of how many lanes there are; nothing on all-seasons, which are never the
   wrong ones. `wx`: the highway's weather (conditions.js weatherOf), and so that of every road off it with none of its own. */
const suits = (s, tires, wx) => { const f = fitOf(tires, weatherOn(s) ?? wx); return f > 0 ? "Right tires: " : f < 0 ? "Wrong tires: " : ""; };
const nth = (n) => (n === 1 ? "2nd" : n === 2 ? "3rd" : `${n + 1}th`);
export function cardOf({ lay, sec, u, lap, lane = null, taken = null, since = null, tires = null, wx = null, risk = null }) {   // `risk`: the points a station would bank (station.js), in words
  if (!lay?.sides) return null;
  const on = sideOf(sec, lay);
  if (on?.station) return (((on.join - u) % lap) + lap) % lap < JOIN_CARD ? { head: "HIGHWAY AHEAD", lit: false, rows: [{ name: "KEEP YOUR LANE", say: "Your lanes join it", pay: null }] } : null;
  if (on) {
    if ((((on.join - u) % lap) + lap) % lap < JOIN_CARD) return { head: "HIGHWAY AHEAD", lit: false, rows: [{ name: "KEEP YOUR LANE", say: "Your lanes join it", pay: null }] };
    const n = taken?.[on.kind] ?? 0;
    return since != null && since < CARD_S ? { head: "YOU ARE ON", lit: true, rows: [{ name: nameOf(on), say: n ? `Your ${nth(n)} ${KINDS[on.kind].name.toLowerCase()}: +${againOf(on.kind, taken)}` : "Every point is multiplied", pay: sidePay(on, taken) }] } : null;
  }
  if (since != null && since < CARD_S) return { head: "BACK ON", lit: false, rows: [{ name: "THE HIGHWAY", say: "Normal points", pay: null }] };
  const to = (s) => (((s.fork - u) % lap) + lap) % lap, i = lay.sides.findIndex((s, k) => s.exits && to(s) <= toldFrom(lay, k, lap)), last = lay.sides.findIndex((s) => !s.exits && to(s) <= TWIN);   // past the outer one of a pair, the inner one is still to come
  if (i < 0 && last < 0) return null;
  const at = i < 0 ? last : i, two = i >= 0 && lay.sides[i].exits === 2, d = Math.max(0, Math.round(to(lay.sides[at]) / 50) * 50), n = (k) => KINDS[lay.sides[k].kind].lanes;
  const row = (k, side) => { const s = lay.sides[k]; if (s.station) return { name: (side ? `${side}: ` : "") + nameOf(s), say: risk ? `Bank ${risk} points` : saysOf(s), pay: null, lit: lane === k }; return { name: (side ? `${side}: ` : "") + nameOf(s), say: suits(s, tires, wx) + saysOf(s, tires), pay: sidePay(s, taken), lit: lane === k }; };
  return { head: `RIGHT ${n(at) + (two ? n(at + 1) : 0)} LANES EXIT ${d < 50 ? "HERE" : `IN ${d} m`}`, lit: lane != null, rows: two ? [row(at + 1, "L"), row(at, "R")] : [row(at)] };
}
/* The side road whose exit lanes hold a car `back` lanes in from the highway's right edge at `u`, or null: from SIGNS[0] m before the next fork on (toldFrom), the right lanes are the outer road's (or a single one's), the next ones in the inner's. */
export function exitOf(lay, u, lap, back) {
  const S = lay?.sides ?? [], n = (k) => KINDS[S[k].kind].lanes, i = S.findIndex((s, k) => (((s.fork - u) % lap) + lap) % lap <= toldFrom(lay, k, lap));
  if (i < 0) return null;
  return back < n(i) ? i : S[i].exits === 2 && back < n(i) + n(i + 1) ? i + 1 : null;
}
/* HOW EACH ROAD LOOKS (three/surroundings.js `roadLooks`), by its section. */
export const roadLooks = (lay) => (lay?.sides ? Object.fromEntries(lay.sides.map((s, i) => [SIDE_BASE + i, { kind: s.kind, snow: isSnowy(s), deep: s.extra === "deep", ...(s.station ? { clear: [YARD.FROM - 40, YARD.TO + 40] } : {}) }])) : null);   // `clear`: m along its right side kept for the station
export const payText = (pay) => `×${pay}`;
/* WHERE THE CARD STANDS: held upright, under the score, the pace word and the rival's line (layout.js hudRows), in the middle of what the throttle's track leaves; held sideways, at the left under the score's block (layout.js hudSides), over
   the thumb that steers, which needs no button there: the middle is the road's (Jay, 23 December, of the first sideways mirror: "Road totally blocked in landscape") and the right is the pace word's, the ghost's and the rival's, with the
   buttons under them. Never on a button. */
export const CARD = Object.freeze({ w: 236, h: 64, h2: 92, top: 214, track: 64, left: 12, side: 162, foot: 12, road: 94, small: 700, low: 140 });
export const cardRect = (size, rows = 1) => {
  const h = rows > 1 ? CARD.h2 : CARD.h;
  if (size.w <= size.h) return { x: Math.round((size.w - CARD.track - CARD.w) / 2), y: CARD.top, w: CARD.w, h };
  /* where a phone held sideways has no room for two full rows: the same rows, set small (HighwayRun drawSideCard) */
  const w = Math.min(CARD.w, Math.floor(size.w / 2 - CARD.road - CARD.left));   // clear of the middle on a small phone too
  if (size.w < CARD.small) return { x: CARD.left, y: size.h - CARD.low, w, h: CARD.h };   // and under the warning a sideways look puts beside its buttons (glance.js warnRect), which reaches the card there
  return { x: CARD.left, y: CARD.side, w, h: CARD.side + h + CARD.foot <= size.h ? h : CARD.h };
};

/* THE BIG SIGNS OVER THE ROAD (drawn by three/world.js): where each stands and what it says. `at(u, right)`: the point of the loop's line u m round, `right` m to its right, with its heading (sections.js). */
export function bigSigns(lay, at, lanesAt, lap) {
  const out = [], S = lay?.sides ?? [];
  S.forEach((s, i) => {
    const of = s.exits ? s : S[i - 1], pair = of.exits === 2, outer = !!s.exits;
    for (const d of [...SIGNS, 0]) {
      if (d > toldFrom(lay, s.exits ? i : i - 1, lap)) continue;   // not beside the road before
      const u = d ? of.fork - d : s.fork, n = lanesAt(u - 1), edge = (n - 1.5) * LANE + LANE;   // the road's right edge, right of the loop's line (sections.js: the left edge is 1.5 lanes left of it)
      out.push({ ...at(u, edge), kind: s.kind, d, pay: s.station ? null : sidePay(s), lines: [d ? `${pair && !outer ? "NEXT" : "RIGHT"} ${KINDS[s.kind].lanes} LANES` : "EXIT", nameOf(s), saysOf(s)], ...(pair && d && !outer ? { left: 1 } : {}) });
    }
  });
  return out;
}
/* THE LINES UNDER THE SNOW (sim/bare.js; Jay, 23 December: "a snow covered road they couldn't see the lanes clearly on"): the scene's road ribbons with the lane lines of the snow roads gone, but for the last BURIED m at
   each end, where the lanes come back into sight as the drivers find them again. The sim's own lanes are untouched. */
export const BURIED = 70;   // m [invented: inside the stretch where the drivers' own lines fade out, BARE.FULL]
export function buryLines(rows, lay) {
  const roads = new Set((lay?.sides ?? []).flatMap((s, i) => (isSnowy(s) ? [`lanes-${SIDE_BASE + i}-0`] : [])));
  if (!roads.size) return rows;
  return rows.map((row) => {
    const road = row.road ?? row;
    if (!roads.has(String(road.id)) || !road.laneLines) return row;
    let d = 0;
    const at = road.pts.map((p, i) => (d += i ? Math.hypot(p.x - road.pts[i - 1].x, p.y - road.pts[i - 1].y) : 0));
    const out = { ...road, laneLines: road.laneLines.map((line) => line.map((q, i) => (at[i] > BURIED && d - at[i] > BURIED ? null : q))) };
    return row.road ? { ...row, road: out } : out;
  });
}
