/* =====================================================================
   THROUGH THE TRAFFIC AS THE PLAYER GOES (Jay, 30 December 2026, of the police: "still able to outrun the police fairly easily ... Can you make them drive like the player? Less lane hunting and more free to move and flow between
   traffic"). The sim's drivers are each in a lane: they wait for the next one to open, cross to it on a blend, and settle. This one has the player's own car model (sim/player.js, through sim/drive.js stepDriver): a wheel, tyres and a
   place anywhere across the road, over a line or between two cars if it fits.

   HOW IT DECIDES. Every LOOK_EVERY ticks it tries going to each place across the road, STEP m apart, within REACH m: H s of it driving there, foot down where the way it is sweeping is clear and off it where it is not, with everybody
   else going on as they are and finishing the lane changes they have begun. It takes the one that gets it furthest, what lies beyond counted too, near enough to where it is wanted, and steers for it, and thinks again. So it goes round
   somebody without ever having been "in" the lane it used.

   WHO IT WOULD HURT. A way that touches anybody is no way, and neither is one that puts it in front of somebody who would then have to brake harder than `care`. With none left it brakes in the one that is clear longest.

   Pure: no React, no three, no canvas. Every number is in FLOW, [invented, for Jay].
   ===================================================================== */
import { DT, poseOf } from "../sim/crossing.js";
import { stepDriver, roadEdges, shoulderOn, routeForSignal } from "../sim/drive.js";
import { yawRateFor, resistance, T_MAX } from "../sim/player.js";
import { poseOnGraph } from "../sim/graph.js";
import { lateralOf } from "../sim/lanechange.js";
import { lenOf, widthOf } from "../sim/traffic.js";
import { LANE } from "../map/format.js";

export const FLOW = Object.freeze({
  /* Looking: s ahead it drives each way in its head, in steps of DS s; m apart the places it tries and how far to each side; ticks between two looks; how far off, m, anybody counts, ahead and behind. */
  H: 3.2, DS: 0.16, STEP: 0.9, REACH: 9, LOOK_EVERY: 4, AHEAD: 400, BEHIND: 120,
  /* The car: m/s it goes sideways at most and m/s^2 it gets there with, tyres' grip, m/s^2, its brakes and how hard it plans on using them, and what its engine gives from speed (POWER / v). TURN: radians it points across the road at most, and TAIL m from its middle to a corner, which that swings out. */
  TAIL: 2.2, TURN: 0.25, SIDE: 4.2, SIDE_A: 6, GRIP: 8.5, BRAKE: 7.5, PLAN: 6, POWER: 330, PULL: 1.5,
  /* WRECK: m more for one lying in the road, FOOT: m/s^3 it puts its foot down at. THEIRS: m/s^2 that somebody behind in its lane can be left to brake with. SPARE: m/s^2 it always has left in a bend to go sideways with, up to BEND_TOP in all. CROSS: m it leaves to the bumper it cuts in behind, PAST: and to that of somebody it has just gone by, SLACK: and s of what it gains on them more to both, SLOWS: s that somebody braking now is taken to go on braking for. m kept beside anybody and ahead of the bumper in front, and s of its own speed more. */
  PAST: 0.3, SLACK: 0, SPARE: 2.5, BEND_TOP: 12, CROSS: 1.2, SLOWS: 1.2, WRECK: 0.6, FOOT: 14, THEIRS: 4, BESIDE: 0.5, NOSE: 2, TIME: 0.12,
  /* What a m to the side of where it is wanted costs, in m of road gained, a m from the way it has already chosen, and a m of shoulder. */
  OFF_LINE: 0.35, CHANGE: 0.5, SHOULDER: 4,
  /* How many times its BRAKE and PLAN are worth at speed: V_REF and up, as the player's own brakes are (cars.js brakeAt), to STOPS at most. 1: no more than at a crawl. */
  STOPS: 1,
});
/* THE SAME DRIVER IN A HURRY, as a good player is in one [Jay, 1 January 2027, of why the police never pressed him: "They fall behind"]: the player's brakes, so it can leave them as late; across the road as quick as the player's car goes
   there; and closer to everybody, though never touching. */
export const HURRY = Object.freeze({ ...FLOW, STOPS: 3, SIDE: 7, SIDE_A: 10, PULL: 1.9, GRIP: 9, NOSE: 1.2, TIME: 0.05, BESIDE: 0.5, CROSS: 1, PAST: 1.2, SLACK: 0.08, REACH: 10.8 });
const V_REF = 11.8, stops = (v, cfg) => Math.max(1, Math.min(cfg.STOPS, v / V_REF));

/* THE ROAD IT IS ON, from BEHIND m back to AHEAD m on, along the way it goes, over the seams from one path to the next: points EVERY m apart, { x, y, h: heading, d: m ahead }, down the middle of its lane. Everybody is placed by
   it, so a bend moves nobody. */
const EVERY = 10;
const joinsInto = new WeakMap();
function cameFrom(course, k, side) {
  let m = joinsInto.get(course);
  if (!m) { joinsInto.set(course, (m = new Map())); for (const [key, j] of Object.entries(course.joins)) m.set(`${j.k}|${j.side}`, key); }
  const key = m.get(`${k}|${side}`); if (!key) return null;
  const c = key.indexOf("|"), kb = Number(key.slice(0, c)), to = key.slice(c + 1), L = course.at[kb].layout, r = Object.keys(L.paths).filter((q) => L.paths[q].to === to);
  const route = r.find((q) => L.paths[q].intent === "straight") ?? r[0]; return route ? { k: kb, route, length: L.paths[route].length } : null;
}
function spineOf(course, me, cfg) {
  const out = [], put = (k, route, s, d) => { const q = poseOnGraph(course, k, route, s); out.push({ x: q.x, y: q.y, z: q.z ?? 0, h: ((q.rot ?? 0) * Math.PI) / 180, d }); };
  let k = me.k ?? 0, route = me.route, s = me.s, len = course.at[k].layout.paths[route].length;
  const back = s < cfg.BEHIND ? cameFrom(course, k, course.at[k].layout.paths[route].from) : null;
  for (let d = -cfg.BEHIND; d < 0; d += EVERY) { if (s + d >= 0) put(k, route, s + d, d); else if (back && back.length + s + d >= 0) put(back.k, back.route, back.length + s + d, d); }
  for (let d = 0, base = 0; d <= cfg.AHEAD; d += EVERY) {
    while (s + d - base > len) { const j = course.joins[`${k}|${course.at[k].layout.paths[route].to}`]; if (!j) return out; base += len - s; s = 0; k = j.k; route = routeForSignal(course.at[k].layout, j.side, null); len = course.at[k].layout.paths[route].length; }
    put(k, route, s + d - base, d);
  }
  return out;
}
const onSpine = (spine, q) => {
  let best = 0, bd = Infinity; for (let i = 0; i < spine.length; i++) { const dx = q.x - spine[i].x, dy = q.y - spine[i].y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
  const c = spine[best], dx = q.x - c.x, dy = q.y - c.y, al = dx * Math.cos(c.h) + dy * Math.sin(c.h), n = spine[al >= 0 ? Math.min(spine.length - 1, best + 1) : Math.max(0, best - 1)], bend = n === c ? 0 : ((((n.h - c.h) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) / (n.d - c.d);
  return { up: Math.abs((q.z ?? 0) - (c.z + (n === c ? 0 : ((n.z - c.z) * al) / (n.d - c.d)))), along: c.d + al, across: -dx * Math.sin(c.h) + dy * Math.cos(c.h) - (bend * al * al) / 2, h: c.h + bend * al };
};

/* Where somebody is from it, along the road they are both on, over its seams and round its bends: { along, across, turn }, as hothead.js relOf's, or null where they are on another. */
export function placeOn(world, me, o, cfg = FLOW) {
  const Q = poseOf(world, o), q = onSpine(spineOf(world.course, me, cfg), Q), turn = (Math.acos(Math.max(-1, Math.min(1, Math.cos((Q.rot * Math.PI) / 180 - q.h)))) * 180) / Math.PI;
  return Math.abs(q.across) > 45 || q.along < -cfg.BEHIND - 5 || q.along > cfg.AHEAD + 5 || q.up > 4 ? null : { along: q.along, across: q.across - (me.off ?? 0), turn };
}

/* Everybody it has to think of, from its own place: { x: m to the right, y: m ahead, v, lc, ... }. */
function around(world, me, cfg, skip = null) {
  const seen = me.flow?.seen ?? null, since = world.t - (seen?.t ?? 0);
  const spine = spineOf(world.course, me, cfg), mine = poseOf(world, me), list = [];
  for (const o of world.actors) {
    if (o.id === me.id || o.id === skip || o.shadow || o.shadowOf || o.route == null) continue;
    const Q = poseOf(world, o); if (Math.abs(Q.x - mine.x) > cfg.AHEAD || Math.abs(Q.y - mine.y) > cfg.AHEAD) continue;
    const q = onSpine(spine, Q); if (q.along > cfg.AHEAD || q.along < -cfg.BEHIND || Math.abs(q.across) > 40 || q.up > 4) continue;   // `up`: on a road over or under this one
    const turn = Math.cos((Q.rot * Math.PI) / 180 - q.h); if (turn < 0.5 && !o.crash) continue;
    const e = o.crash ? (Q.rot * Math.PI) / 180 - q.h : 0, L = lenOf(o) / 2, W = widthOf(o) / 2, long = L * Math.abs(Math.cos(e)) + W * Math.abs(Math.sin(e)), wide = L * Math.abs(Math.sin(e)) + W * Math.abs(Math.cos(e));   // a wreck lies any way round
    list.push({ id: o.id, x: q.across - (me.off ?? 0), y: q.along, v: o.crash ? 0 : o.v ?? 0, a: !o.crash && seen && since < 0.5 && since > 0 && seen.v.has(o.id) ? Math.max(-8, Math.min(0, ((o.v ?? 0) - seen.v.get(o.id)) / since)) : 0, lc: o.lc ?? null, lat: o.lc ? lateralOf(o.lc, world.t) : 0, half: long + lenOf(me) / 2, wide: wide + widthOf(me) / 2 + (o.crash ? cfg.WRECK : 0),
      sx: o.player || o.steered ? (o.v ?? 0) * Math.sin(o.psi ?? 0) : 0 });
  }
  return list;
}
/* How the road bends from `a` to `b` m ahead, radians a metre, positive to the right. */
function bendAt(course, me, a, b) {
  const r = (d) => poseOnGraph(course, me.k ?? 0, me.route, me.s + d).rot ?? 0;
  return ((((((r(b) - r(a)) + 180) % 360) + 360) % 360 - 180) * Math.PI) / 180 / (b - a);
}
/* Where the road is, from the middle of its lane: the lanes' edges, and by how far ahead the shoulder on each side reaches. */
function roadOf(world, me) {
  const L = world.course.at[me.k ?? 0].layout, p = L.paths[me.route], leg = L.legs[me.s > p.clearAt ? p.to : p.from], e = roadEdges(leg), half = 0.95, off = me.off ?? 0, sh = [];
  for (let d = 0; d <= 160; d += 20) sh.push(me.s + d <= p.length ? shoulderOn(L, p, me.s + d) : { left: 0, right: 0 });
  const oneWay = leg?.oneWay !== false, left = oneWay ? -(0.5 + (leg?.pos ?? leg?.lane ?? 0)) * LANE : e.laneLeft;
  return { bend: bendAt(world.course, me, 0, 30), left: left + half - off, right: e.laneRight - half - off, at: (y) => sh[Math.max(0, Math.min(sh.length - 1, Math.ceil(y / 20)))] };
}
/* The most it can pull at `v`. */
export const pullAt = (v, cfg = FLOW) => Math.min(8, cfg.POWER / Math.max(1, v));

/* How far somebody gets in `t` s: whoever is braking brakes on for a while. */
const went = (c, t) => { if (!c.a) return c.v * t; const s = Math.min(t, FLOW.SLOWS, c.v / -c.a); return c.v * t + c.a * s * (t - s / 2); };

/* `hit` is by whoever it would come within BESIDE of; somebody it is that near to already, only if it would go nearer still, so there is always a way apart. `how`: 1 where they are in front of it, who braking would keep it off. */
/* ONE WAY THERE, driven in its head: to `to` m to the right, wanting `want` m/s. { gain: m, hit: s until it touches somebody or runs out of road, or null, a: what it does with its foot now }. */
function tryWay(me, list, road, to, want, care, now, cfg) {
  const v0 = me.v ?? 0, hard = stops(v0, cfg); let x = 0, y = 0, v = v0, sx = v0 * Math.sin(me.psi ?? 0) + (me.strafe ?? 0), a0 = null, hit = null, how = 0, shoulder = 0; const pushTo = (d) => Math.max(cfg.SPARE, Math.min(cfg.SIDE_A, cfg.GRIP - d * road.bend * v0 * v0 - 1)), right = pushTo(1) * cfg.DS, left = pushTo(-1) * cfg.DS;   // what the bend leaves of its tyres to go sideways with
  const n = Math.round(cfg.H / cfg.DS), dt = cfg.DS, cut = new Set();
  const theirs = new Set(); for (const c of list) if (Math.abs(c.x) < c.wide + 0.2) { cut.add(c.id); const dv = c.v - v0, g = -c.y - c.half; if (g > 0.5 && (dv <= 0 || (dv * dv) / (2 * g) < cfg.THEIRS)) theirs.add(c.id); }   // whoever is behind in the lane it is in already has it in front of them, and to keep off is up to them
  for (let i = 0; i < n; i++) {
    const t = i * dt, yaw = cfg.TAIL * Math.min(0.3, Math.abs(sx) / Math.max(4, v)); let most = want;   // `yaw`: how far its corners stick out as it points across the road
    for (const c of list) {
      if (theirs.has(c.id)) continue;
      const cy = c.y + went(c, t) - y, cx = c.x + (c.lc ? lateralOf(c.lc, now + t) - c.lat : c.sx * Math.min(t, 0.5)) - x, over = Math.abs(cx) - c.wide - yaw;
      if (Math.abs(cy) < c.half + (cy > 0 ? Math.max(0.3, Math.min(cfg.CROSS + cfg.SLACK * Math.abs(v0 - c.v), c.y - c.half - 0.1)) : c.y > 0 ? cfg.PAST + cfg.SLACK * Math.abs(v0 - c.v) : 0.3) && over < (Math.abs(c.y) < c.half + 0.5 ? Math.min(cfg.BESIDE, Math.abs(c.x) - c.wide - 0.03) : cfg.BESIDE)) { hit = t; how = c.y > c.half ? 1 : 0; break; }
      /* in the way ahead, or in the place it is going to */
      if (cy > 0 && (over < cfg.BESIDE || Math.abs(cx + x - to) < c.wide + cfg.BESIDE)) { const g = Math.max(0, cy - c.half - cfg.NOSE - cfg.TIME * v), s = Math.sqrt(c.v * c.v + 2 * cfg.PLAN * hard * g); if (s < most) most = s; }
      else if (cy <= 0 && over < cfg.BESIDE && !cut.has(c.id)) { const g = -cy - c.half - 1, dv = c.v - v; cut.add(c.id); if (g < 0.5 || dv > 0 && (dv * dv) / (2 * g) > care) { hit = t; break; } }
    }
    if (hit != null) break;
    const a = Math.max(-cfg.BRAKE * hard, Math.min(pullAt(v, cfg), (most - v) * (most < v ? 3.5 : 2.5))); if (a0 == null) a0 = a;
    let vx = Math.max(-cfg.SIDE, Math.min(cfg.SIDE, (to - x) * cfg.PULL)); { const m = Math.max(2, v) * cfg.TURN; vx = Math.max(-m, Math.min(m, vx)); } sx += Math.max(-left, Math.min(right, vx - sx));
    v = Math.max(0, v + a * dt); y += v * dt; x += sx * dt;
    if (x > road.right || x < road.left) { const s = road.at(y + 8), out = x > road.right ? x - road.right - s.right : road.left - x - s.left; if (out > 0.1 && (x > road.right ? to >= x - 0.2 : to <= x + 0.2 || i > 8)) { hit = t; break; } shoulder += dt; }
  }
  /* and what lies beyond, in the place it has got to */
  let more = v * cfg.H * 0.8;
  if (hit == null) for (const c of list) { const cy = c.y + c.v * cfg.H - y, cx = c.x + (c.lc ? -c.lat : 0) - x; if (cy > 0 && Math.abs(cx) < c.wide + cfg.BESIDE) more = Math.min(more, Math.max(0, cy - c.half - cfg.NOSE) + c.v * cfg.H * 0.8); }
  return { gain: y + (hit == null ? more : 0), y, hit, how, a: a0 ?? 0, shoulder };
}

/* ONE TICK of it. `want` m/s; `line`: { x: m to the right it is wanted at, pull: how much that matters (OFF_LINE where left out) } or null; `hold`: straight for `line.x`, whatever is there; `care`: what it may ask of whoever is behind;
   `not`: (x) => m of cost of a place, or null; `enough`: m of road past which getting further is worth nothing; `skip`: the id of one it may touch; `stop`: m/s^2 it may brake with at once to come down to `want`, over its own BRAKE. Returns the car, moved. */
export function flowStep(world, me, { want, line = null, care = 2.5, hold = false, not = null, enough = Infinity, skip = null, stop = 0 }, cfg = FLOW) {
  const v = me.v ?? 0, tick = (me.flow?.n ?? 0) + 1; let aim = me.flow?.aim ?? null, a = me.flow?.a ?? 0, seen = me.flow?.seen;   // `aim`: m from the middle of its lane
  const wasRoute = me.route, off = me.off ?? 0;
  if (hold && line) { aim = off + line.x; a = (want - v) * 3; }
  else if (aim == null || tick % cfg.LOOK_EVERY === 0) {
    const list = around(world, me, cfg, skip); seen = { t: world.t, v: new Map(list.map((c) => [c.id, c.v])) }; const road = roadOf(world, me), was = aim == null ? null : aim - off; let best = null, clear = null;
    const tries = new Set([0]); for (let x = cfg.STEP; x <= cfg.REACH; x += cfg.STEP) { tries.add(x); tries.add(-x); } if (was != null) tries.add(was); if (line) tries.add(Math.max(-cfg.REACH, Math.min(cfg.REACH, line.x)));
    for (const to of tries) {
      const s = road.at(20); if (to > road.right + Math.max(0, s.right) || to < road.left - Math.max(0, s.left)) { if (Math.abs(to) > 0.01 || tries.size < 2) continue; }
      const w = tryWay(me, list, road, to, want, care, world.t, cfg);
      const score = Math.min(w.gain, enough) - (line ? (line.pull ?? cfg.OFF_LINE) * Math.abs(to - line.x) : 0) - (was != null ? cfg.CHANGE * Math.min(3, Math.abs(to - was)) : 0) - cfg.SHOULDER * w.shoulder - (not ? not(to) : 0);
      if (w.hit == null) { if (!best || score > best.score) best = { to, score, a: w.a }; }
      else if (!clear || w.hit > clear.hit || w.hit === clear.hit && score > clear.score) clear = { to, score, hit: w.hit, how: w.how, a: w.a };
    }
    const pick = best ?? { ...clear, a: Math.min(clear?.a ?? 0, clear?.how ? (clear.hit < 1.6 ? -cfg.BRAKE * stops(v, cfg) : -3) : 0), to: clear?.hit > 0.5 ? clear.to : 0 };
    aim = off + (pick.to ?? 0); a = Math.min(pick.a, Math.max(a, 0) + cfg.FOOT * cfg.LOOK_EVERY * DT);   // off the pedal at once, on to it by and by
  }
  /* the hands: toward the place, by the way the car points, as the bend asks */
  const L = world.course.at[me.k ?? 0].layout, p = L.paths[me.route], inBox = me.s >= p.stopAt && me.s <= p.clearAt, bend = inBox ? 0 : bendAt(world.course, me, 0, Math.max(4, v * 0.1));
  const grip = Math.max(cfg.GRIP, Math.min(cfg.BEND_TOP, Math.abs(bend) * v * v + cfg.SPARE)), w = Math.max(0.02, yawRateFor(1, Math.max(v, 4), grip));   // something is always left to go sideways with, as the player's own sidestep at speed leaves them (endless.js strafeTarget)
  const side = Math.max(-cfg.SIDE, Math.min(cfg.SIDE, (aim - off) * cfg.PULL)), psi = Math.asin(Math.max(-cfg.TURN, Math.min(cfg.TURN, side / Math.max(v, 6))));
  const steer = Math.max(-1, Math.min(1, (bend * v + 7 * (psi - (me.psi ?? 0))) / w));
  const B = Math.max(cfg.BRAKE * stops(v, cfg), stop); if (stop > cfg.BRAKE && want < v) a = Math.min(a, (want - v) * 6);
  const grade = me.grade ?? 0, drag = 1e-6, go = Math.max(-B, Math.min(pullAt(v, cfg), a)), input = go >= 0
    ? { slider: 1, power: Math.max(0.01, (go + resistance(v, grade, drag)) / T_MAX), brake: B } : { slider: -(0.12 + 0.88 * Math.max(0, Math.min(1, (-go - resistance(v, grade, drag)) / B))), power: 1, brake: B };
  const next = stepDriver({ ...me, signal: null }, { ...input, steer, assist: 0, grip, drag, vmax: 150, over: 0 }, world, DT);
  /* its lane's middle moved under it: where it was going has not */
  const moved = next.route !== wasRoute ? (next.off ?? 0) - (off + v * Math.sin(next.psi ?? 0) * DT) : 0;
  return { ...next, flow: { n: tick, aim: Math.abs(moved) > 1 ? aim + moved : aim, a, seen } };
}
