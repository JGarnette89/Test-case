/* =====================================================================
   A ROAD WITH NO LANES TO SEE (Jay, 23 December 2026: "How will our drivers manage a lane-free road? ... Look into how our drivers would
   fare on a snow covered road they couldn't see the lanes clearly on. Can they only drive in a lane? ... affect how the drivers actually
   interact with the road for the first time (and their individual skill levels)").

   THEY COULD ONLY DRIVE IN A LANE. A car was its lane's line plus a weave of at most 0.45 m, and who was in front of whom was decided by the
   lane's name. On a road whose lines are under snow (`world.bare`, a list of the map's road ids; opt-in, and with none every world is tick for
   tick the world it was) both change:

   WHERE A CAR IS. Each driver has a place across the road of their own, `bare.y` metres right of the lane they are filed under, up to half a
   lane either way, so every place across the road can be driven. It heads for where they THINK the lane is:
     - where the road is, they read with `observation`: a sound driver knows it, one at the bottom of the axis is up to LOST m out, over a few
       hundred metres one way and then the other;
     - holding a line on snow is `steering`: up to HOLD m of wandering, quicker;
     - and one who cannot see the road follows the car in front, its mistakes too: `FOLLOW` of the way to its track.
   One who is unsure and not bold slows down as well (paceOf).

   WHO IS IN FRONT is decided by bodies, not lanes: two cars on such a road are in each other's way when their places across it overlap
   (`inWay`). A car astride two lanes holds up both; two that have the room pass side by side in whatever part of the road they are.

   AND WHERE THEY GO PAST: a bold driver held up takes any gap wide enough for the car, between two others or along the edge, without a lane to put it in.

   NOBODY DRIVES INTO ANYBODY ON PURPOSE. A driver does not move across where a car beside them is, or into the path of one coming up that could
   not slow for them. The room they leave is their own: a sound driver keeps clear and gives way sideways, a poor one shaves it.

   AND BEHIND A PLOW (tracks.js; game/plow.js): the ones who read the road make for the strip it has scraped, from the next lane over too, and queue there; the ones who don't see it, and the bold once somebody slower is in it, go by in the
   loose snow. The plow itself keeps to the middle of its lane.

   At each end of the road, over EDGE to FULL m, all of it fades out, so a car joins and leaves in a lane.

   Pure. No React, no DOM.
   ===================================================================== */
import { widthOf, lenOf, vehicleOf, wantedGap, DT } from "./traffic.js";
import { exitAlong, approachAlong, exitSAt, approachSAt, exitRouteInto } from "./graph.js";
import { deficitOf } from "../core/driver.js";
import { LANE } from "../map/format.js";
import { TRACKS, bestLine, packedUnder, holdOf, easeHold, stripFor } from "./tracks.js";

export const BARE = Object.freeze({
  LOST: 3.4,      // m: how far out the worst reader of the road is about where the lane is, at most; held to half a lane, astride the line, so the worst are there a good part of the time [invented, for Jay]
  HOLD: 0.5,      // m: the wandering of the worst at holding a line on snow [invented]
  FOLLOW: 0.7,    // the share of the way the worst reader goes to the track of the car in front [invented]
  FOLLOW_S: 3,    // s behind a car within which its track is followed [invented]
  WAVES: Object.freeze([310, 170, 90]),   // m: the lengths of the two waves a mistaken place is made of, and of the wandering [invented: none a multiple of another]
  RATE: 0.9,      // m/s sideways at most, drifting; and ACC m/s^2 [invented: well under a lane change's, about 1.6 m/s]
  ACC: 1.0,
  SETTLE: 1.2,    // s: how soon they mean to be where they are heading [invented]
  MARGIN: Object.freeze([0.6, 0.3]),      // m of clear side a sound driver leaves a car beside them, and the worst [invented]
  WAY: 0.15,      // m: two cars one behind the other with less than this between their sides are in each other's way; side by side, only where they would touch [invented: under the least MARGIN]
  AHEAD: Object.freeze([0.6, 0.2]),      // s at their own speed they keep from a car in front when moving in behind it [invented]
  BEHIND: Object.freeze([1.2, 0.35]),      // s at the speed of the car coming up that a sound driver leaves it when moving into its path, and the worst [invented]
  EASE: 0.65,     // a car too close in front but not being caught is dropped back from gently: read as no nearer than this share of the gap they would like [invented: about 3 m/s^2 of braking]
  CAUGHT: Object.freeze([1, 4]),          // m/s^2: ...all of that while keeping off it takes no more braking than the first, none of it from the second [invented]
  SQUEEZE: 0.9,   // a driver no more careful than this (`caution`; 1 is the competent) goes past a slower car wherever the road has the room, lanes or no lanes [invented]
  SLOWER: 1.5,    // m/s: by how much the car in front must be holding them back [invented]
  LOOK: 45,       // m: how far ahead of them that car is at most [invented]
  SLOW: 0.3,      // the share of their speed the least sure lose, unless they are bold [invented]
  EASES: 0.06,    // of their speed a second: how fast they come down to that, or back up [invented]
  FILE: 300,      // m before the road ends from which two cars filed under one lane fall in one behind the other, as they will have to be, and nobody squeezes past any more [invented]
  FIRM: 1, SOONER: 4,     // m/s^2 a driver sheds without thinking of the grip; and how much sooner, for each whole dry road's grip they are short, they ask for the rest
  ROOM: 1.6,              // ...and how much more gap they keep for it [M, both, tools/scratch: of the cars made to brake at 4 m/s^2 for 7 s in the thick of a snow road's traffic 9 in 104 are run into, 4 in 107 with a dry road's braking and gaps, and twice as many with neither of these]
  PATIENT: 5,     // m/s: ...and by how much for a driver who isn't bold to pass up a scraped strip for it [invented]
  CLEAR: 4,       // s ahead of them a scraped strip must be free of anybody slower for a driver to make for it [invented]
  EDGE: 20, FULL: 120,   // m from either end of the road: none of it before the first, all of it from the second [invented]
});

/* Where on a bare road a car is: the road, metres along its middle, the lane's place from the left, how many lanes; or null. The two halves of
   the road (out of the node behind it, up to the node ahead) are measured on the one middle line, so a car is ahead of another across the seam too. */
const places = new WeakMap();   // once an actor object: it is asked for every pair of cars, and an actor is made anew when anything about it changes
export function placeOn(world, a) {
  if (!world.bare || a.route == null || a.parked) return null;
  if (world.carried) return findPlace(world, a);   // a car carried to the picture's time is a copy asked about once and thrown away: remembering some 70 of them a picture filled the memo until the phone stopped to tidy it, 20 ms at a time (Jay, 29 December: "Improve performance where you can")
  if (places.has(a)) return places.get(a);
  const at = findPlace(world, a);
  places.set(a, at);
  return at;
}
/* The same on any road, with its lanes in sight or not (the water cars clear in heavy rain: game/endless.js clearedBy). */
export function anyPlace(world, a) { return a.route == null || a.parked ? null : findPlace(world, a, true); }
function findPlace(world, a, any = false) {
  const layout = world.course.at[a.k ?? 0].layout, path = layout.paths[a.route];
  if (!path) return null;
  const out = a.s > path.clearAt, leg = out ? layout.legs[path.to] : a.s <= path.stopAt ? layout.legs[path.from] : null;
  if (!leg || !(any || world.bare.includes(leg.road))) return null;
  const u = out ? exitAlong(world.course, a.k ?? 0, a.route, a.s) : approachAlong(world.course, a.k ?? 0, a.route, a.s);
  if (u == null) return null;
  return { road: leg.road, u, pos: leg.pos ?? leg.lane ?? 0, across: leg.across ?? leg.lanes ?? 1, end: endOf(world.course, leg.road), ...(world.deep?.includes(leg.road) ? { deep: true } : {}) };
}
/* How long the road is, along its middle: once a course. */
const ends = new WeakMap();
function endOf(course, road) {
  let m = ends.get(course);
  if (!m) ends.set(course, (m = new Map()));
  if (!m.has(road)) {
    let end = 0;
    for (const n of course.at) for (const l of Object.values(n?.layout?.legs ?? {})) if (l.road === road) for (const lane of [l.outLane, l.inLane]) if (lane?.along) end = Math.max(end, lane.along[0], lane.along[lane.along.length - 1]);
    m.set(road, end);
  }
  return m.get(road);
}
const ease = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
export const shareAt = (u, end) => ease((Math.min(u, end - u) - BARE.EDGE) / (BARE.FULL - BARE.EDGE));

/* THE WEAVE IN A LANE (traffic.js weaveAt) fades out as this comes in: its wandering is HOLD's here. The share of it left, for the pose (crossing.js strayOf); and the most it can put on their place, either way. */
export const weaveShare = (world, a) => { const at = world.bare ? placeOn(world, a) : null; return at ? 1 - shareAt(at.u, at.end) : 1; };
const weaveOf = (a, at) => (a.player ? 0 : (a.weave ?? 0) * (1 - shareAt(at.u, at.end)));
/* What part of the road's width a body takes, from the left lane's line: where it is now, and where a lane change under way is taking it.
   `lat` is that change's own offset (lanechange.js lateralOf), passed in, since that module reads this one. */
export function spanOf(a, at, lat = 0) {
  const line = at.pos * LANE + (a.player ? a.off ?? 0 : a.bare?.y ?? 0), half = widthOf(a) / 2 + weaveOf(a, at);
  return { lo: line + Math.min(0, lat) - half, hi: line + Math.max(0, lat) + half };
}
export const inWay = (p, q, margin = BARE.WAY) => p.lo < q.hi + margin && q.lo < p.hi + margin;

/* EVERYBODY ON A BARE ROAD, this tick, in order along it: built once for an actors array. */
const lists = new WeakMap();
export function bareList(world, road, latOf) {
  let m = lists.get(world.actors);
  if (!m) {
    lists.set(world.actors, (m = new Map()));
    for (const a of world.actors) {
      if (a.offLane || a.shadow) continue;
      const at = placeOn(world, a);
      if (!at) continue;
      let xs = m.get(at.road);
      if (!xs) m.set(at.road, (xs = []));
      xs.push({ a, at, span: spanOf(a, at, latOf(a)) });
    }
    for (const xs of m.values()) xs.sort((p, q) => p.at.u - q.at.u);
  }
  return m.get(road) ?? [];
}

/* HOW SURE THIS DRIVER IS of where the road is, 0 the least, and how well they hold a line on it. */
const lostOf = (a) => deficitOf(a.ratings, "observation").deficit, looseOf = (a) => deficitOf(a.ratings, "steering").deficit;
const mix = ([sound, worst], d) => sound + (worst - sound) * d;

/* Where this driver thinks their lane is, m right of where it is, at `u` along the road: their own, the same at the same place. */
export function guessAt(a, u) {
  const n = a.n ?? 0, w = BARE.WAVES, wave = (i, c) => Math.sin(2 * Math.PI * (u / w[i] + ((n * c) % 1)));
  return BARE.LOST * lostOf(a) * (0.6 * wave(0, 0.618) + 0.4 * wave(1, 0.414)) + BARE.HOLD * looseOf(a) * wave(2, 0.732);
}
/* The share of their speed a driver keeps where the lane cannot be seen: the unsure slow down, unless they are bold (`caution` 0 the boldest, 1 the competent, 2 the most timid). */
const paceFor = (a) => 1 - BARE.SLOW * lostOf(a) * Math.min(1, a.caution ?? 1);
export const barePace = (a) => a.bare?.pace ?? 1;   // where it has got to: `bare.pace`
/* WHAT THE SNOW UNDER THEM HOLDS (tracks.js), 1 where the road is clear: `bare.hold`, the share of a dry road's braking a car has. The gap they keep is stretched as that is short of it, ROOM as much again. */
export const bareHold = (a) => a.bare?.hold ?? 1;
export const bareGap = (a) => { const h = bareHold(a); return 1 + BARE.ROOM * (1 / h - 1); };

/* WHAT BRAKING THEY GET for what they ask, m/s^2: never more than the snow under them holds, so anything firmer than FIRM is asked for sooner, by as much more as they are short of a dry road's. */
export const bareBrake = (a, asked) => { const h = bareHold(a); return h >= 1 || asked > -BARE.FIRM ? asked : Math.max(-vehicleOf(a).most * h, -BARE.FIRM + ((asked + BARE.FIRM) * (1 + BARE.SOONER * (1 - h)))); };

/* ONE TICK of a driver's place across a bare road: `out`, the car as the tick has moved it, with its `bare` { y, vy, pace }. Off such a road a place left over closes at RATE. */
export function bareStep(world, out, latOf) {
  if (!world.bare || out.player || out.crash) return out;
  const at = placeOn(world, out), was = out.bare;
  if (!at) {
    if (!was) return out;
    const y = Math.sign(was.y) * Math.max(0, Math.abs(was.y) - BARE.RATE * DT), pace = Math.min(1, was.pace + BARE.EASES * DT), hold = Math.min(1, was.hold + DT / 2);
    if (y || pace < 1 || hold < 1) return { ...out, bare: { y, vy: (y - was.y) / DT, pace, hold } };
    const { bare: _, ...rest } = out;
    return rest;
  }
  if (out.plow) return out;
  const share = shareAt(at.u, at.end), lost = lostOf(out), line = at.pos * LANE, half = widthOf(out) / 2 + weaveOf(out, at), y0 = was?.y ?? 0, lat = latOf(out);
  const list = bareList(world, at.road, latOf), mine = { lo: line + y0 + Math.min(0, lat) - half, hi: line + y0 + Math.max(0, lat) + half };
  /* THE ROOM THERE IS, for the middle of this car's place: the paved lanes, and nobody's part of them. */
  let lo = -LANE / 2 + half, hi = (at.across - 0.5) * LANE - half;
  let ahead = null;
  const margin = mix(BARE.MARGIN, lost), v = out.v ?? 0;
  for (const e of list) {
    if (e.a.id === out.id) continue;
    const du = e.at.u - at.u, body = (lenOf(out) + lenOf(e.a)) / 2;
    if (du < -150) continue;
    if (du > 150) break;
    const clear = Math.abs(du) - body, ve = e.a.v ?? 0, over = inWay(mine, e.span, 0);
    if (over && clear > 0) { if (du > 0 && !ahead) ahead = e; continue; }   // in line with them already: one follows the other
    const need = du >= 0
      ? 2 + mix(BARE.AHEAD, lost) * v + Math.max(0, (v * v - ve * ve) / (2 * vehicleOf(out).brake))
      : 2 + mix(BARE.BEHIND, e.a.player ? lost / 2 : lost) * ve + Math.max(0, (ve * ve - v * v) / (2 * vehicleOf(e.a).brake));
    if (clear >= need) continue;
    /* Beside, or too near to move in front of or behind: a side they may not cross. */
    if ((e.span.lo + e.span.hi) > (mine.lo + mine.hi)) hi = Math.min(hi, e.span.lo - margin - half - Math.max(0, lat));
    else lo = Math.max(lo, e.span.hi + margin + half - Math.min(0, lat));
  }
  /* WHERE THEY HEAD: their guess, drawn to the track of the car in front, the more the less they see. */
  let want = line + Math.max(-LANE / 2, Math.min(LANE / 2, guessAt(out, at.u)));
  /* AND TO THE BEST TRACK in the snow near there (tracks.js), the more the better they read the road: a car length or two on. */
  const edge = LANE / 2;
  const strip = share > 0 ? stripFor(world, at, at.u + 5 + v / 2, line + y0 + edge) : null, half0 = widthOf(out) / 2;
  const free = strip != null && !list.some((e) => e.a.id !== out.id && e.at.u > at.u && e.at.u - at.u < BARE.CLEAR * Math.max(v, 5) + 10 && e.span.lo + edge < strip + half0 && e.span.hi + edge > strip - half0 && (out.v0 ?? v) * (world.weather?.pace ?? 1) - (e.a.v ?? 0) > ((out.caution ?? 1) <= BARE.SQUEEZE ? BARE.SLOWER : BARE.PATIENT));
  if (free) want += TRACKS.PULL * (1 - lost) * (strip - edge - want);
  else if (share > 0) want += TRACKS.PULL * (1 - lost) * (bestLine(world, out, at, at.u + 5 + v / 2, want + edge, line + y0 + edge) - edge - want);
  if (ahead && ahead.at.u - at.u < BARE.FOLLOW_S * Math.max(v, 5) + 10) want += BARE.FOLLOW * lost * ((ahead.span.lo + ahead.span.hi) / 2 - want);
  /* THROUGH WHATEVER GAP THERE IS: a bold driver held up looks for room beside the car in front, on either side, for their body and the side they leave, and heads for the nearer. */
  if (ahead && !out.lc && share === 1 && at.end - at.u > BARE.FILE && (out.caution ?? 1) <= BARE.SQUEEZE && (out.v0 ?? v) - (ahead.a.v ?? 0) > BARE.SLOWER && ahead.at.u - at.u < BARE.LOOK) {
    const near = list.filter((e) => e.a.id !== out.id && e.at.u > at.u - 5 && e.at.u < ahead.at.u + 25).map((e) => e.span), room = half + margin;
    const gaps = [ahead.span.lo - room, ahead.span.hi + room].filter((y) => y >= lo && y <= hi && near.every((q) => q.hi + margin <= y - half + 1e-9 || q.lo - margin >= y + half - 1e-9));
    if (gaps.length) want = gaps.reduce((p, q) => (Math.abs(q - line - y0) < Math.abs(p - line - y0) ? q : p));
  }
  want = line + (want - line) * share;
  const here = line + y0;
  /* Squeezed from both sides: the middle of what is left. */
  if (lo > hi) lo = hi = Math.max(Math.min(here, Math.max(lo, hi)), Math.min(lo, hi));
  want = Math.max(lo, Math.min(hi, want));
  /* A car drifts only as it drives on. */
  const roll = Math.min(1, v / 5), aim = Math.max(-BARE.RATE, Math.min(BARE.RATE, (want - here) / BARE.SETTLE)) * roll;
  let vy = (was?.vy ?? 0) + Math.max(-BARE.ACC * DT, Math.min(BARE.ACC * DT, aim - (was?.vy ?? 0))), y = here + vy * DT;
  /* Never further into a side they may not cross. */
  if (vy > 0 && y > hi) { y = Math.max(here, Math.min(y, hi)); if (here > hi) y = here; vy = (y - here) / DT; }
  if (vy < 0 && y < lo) { y = Math.min(here, Math.max(y, lo)); if (here < lo) y = here; vy = (y - here) / DT; }
  y -= line;
  const p0 = was?.pace ?? 1, pace = p0 + Math.max(-BARE.EASES * DT, Math.min(BARE.EASES * DT, 1 - (1 - paceFor(out)) * share - p0));
  const under = 1 - (1 - holdOf(packedUnder(world, out, at, at.u + TRACKS.ROW, line + y + lat + edge), at.deep)) * share, hold = easeHold(was?.hold ?? under, under, DT);
  return refiled(world, { ...out, bare: { y, vy, pace, hold } }, at);
}
/* MORE THAN HALF A LANE OVER, a car is filed under the lane it is then in: the same place on the road, by another name. */
function refiled(world, a, at) {
  const y = a.bare.y, d = Math.abs(y) > REFILE * LANE && !a.lc ? Math.sign(y) : 0;
  if (!d) return a;
  const course = world.course, k = a.k ?? 0, layout = course.at[k].layout, path = layout.paths[a.route], out = a.s > path.clearAt;
  const legs = Object.entries(layout.legs).find(([, l]) => l.road === at.road && (l.pos ?? l.lane) === at.pos + d);
  if (!legs) return a;
  const route = out ? exitRouteInto(layout, layout.legs[legs[0]], path.intent, layout.legs[path.from]?.base) : layout.routesFrom(legs[0]).find((r) => layout.paths[r].intent === path.intent);
  const s = route == null ? null : out ? exitSAt(course, k, route, at.u) : approachSAt(course, k, route, at.u);
  if (s == null) return a;
  return { ...a, route, s, bare: { ...a.bare, y: y - d * LANE } };
}
const REFILE = 0.6;   // of a lane: past the half, so a car astride the line is not filed one way and the other in turn [invented]

/* THE CARS IN FRONT OF ME on this road, by bodies: each, and how far along it is ahead of me. */
export function aheadOn(world, me, at, latOf) {
  const list = bareList(world, at.road, latOf), mine = spanOf(me, at, latOf(me)), out = [], filing = at.end - at.u < BARE.FILE;
  for (const e of list) {
    if (e.at.u < at.u || (e.at.u === at.u && String(e.a.id) <= String(me.id)) || e.a.id === me.id || e.a.shadowOf === me.id) continue;
    const d = e.at.u - at.u, met = inWay(mine, e.span, d < (lenOf(me) + lenOf(e.a)) / 2 + 1 ? 0 : BARE.WAY);
    if (!met && !(filing && e.at.pos === at.pos)) continue;
    out.push({ car: e.a, d, met });
    if (out.length > 3) break;
  }
  return out;
}
/* ...and for a change into the lane at `pos` (lanechange.js neighbours): ahead of and behind that place, by bodies, everything from where I am to there counted as mine. */
export function besideOnBare(world, me, at, pos, latOf) {
  const list = bareList(world, at.road, latOf), to = spanOf(me, { ...at, pos }), out = [];
  for (const e of list) if (e.a.id !== me.id && inWay(to, e.span)) out.push({ car: e.a, d: e.at.u - at.u });
  return out;
}
/* HOW NEAR A CAR IN FRONT IS READ AS. On this road cars come into each other's way sideways, close, at about one speed; the following model takes a gap that is suddenly short as an emergency and stands on the brakes,
   and the car behind it, slow to notice, was into it. So one that is near but not being caught is dropped back from as a driver does. `clear` m of road between them. */
export function gapRead(me, them, clear, met = true) {
  if (!met && !me.player) return Math.max(clear, BARE.EASE * wantedGap(me, them));   // beside them, and to fall in behind before the road ends
  const dv = Math.max(0, (me.v ?? 0) - (them.v ?? 0));
  if (me.player || clear < 0.3 || (clear < 3 && dv > 0)) return clear;   // one that close and pulling away is no matter either
  const [a, b] = BARE.CAUGHT, calm = Math.max(0, Math.min(1, (b - (dv * dv) / (2 * (clear - 2))) / (b - a)));
  return clear + calm * Math.max(0, BARE.EASE * wantedGap(me, them) - clear);
}
/* How far right of the road's left edge a car's middle is, for the tracks it leaves (tracks.js trackStep). */
export const middleOf = (a, at, lat = 0) => at.pos * LANE + LANE / 2 + (a.player ? a.off ?? 0 : (a.bare?.y ?? 0) + lat);
