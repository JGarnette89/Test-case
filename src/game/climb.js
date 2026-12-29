/* =====================================================================
   THE CLIMB (Jay, 28 December 2026: "At the beginning, the user is simply trying to push through regular traffic, albeit at a very high speed. They will see other road users, such as the pink and green racers, initially
   dominate them in traffic. as they level up, they begin to be able to challenge these road users organically as a result of their driving style and upgrade paths. We can show the user supercars whizzing past them, and
   later they're able to keep up and swim with this traffic as well"; 29 December, asked whether to build the night climb as a test build: "Build it"). A TEST BUILD: a run asks for it with `climb` (endless.js newEndless), and
   nothing in the game does but a page opened with ?climb (Game.jsx). Absent, every run is exactly as before.

   WHAT WAS IN THE WAY: everybody who passes the player goes by the player's own car. The green ones (swim.js) want the player's speed, the named ones (race.js) drive the fastest car of the player's class, and the pink ones
   (hothead.js) go faster the faster the player's car is. So nobody but a pink one in front of a slow car can leave the player behind, and none is ever outgrown.

   WHAT ONE IS HERE: a driver of one of four GROUPS, each with a pace of its own, the same whatever the player drives. They are reckless drivers to the sim (hothead.js asHot: the weave, two lanes in one move, the shoulder when
   stuck). WHERE THEY COME FROM is what the pace says: one who is faster than the player has been driving comes up from behind and goes past, one who is slower is come up on ahead.

   KEEPING UP IS THE CHALLENGE: stay within CLOSE m of one for HOLD_S s and the race is on, with nothing to press. First to RACE_M m wins; so does whoever leaves the other DROP m behind. Nobody waits for anybody.

   YOUR OLD CAR: one supercar, in a paint nothing else on the road has, comes by from OLD_AT s on.
   Pure: no React, no three, no canvas. Every number is in CLIMB or GROUPS, [invented, for Jay] unless marked.
   ===================================================================== */
import { DT } from "../sim/crossing.js";
import { limitAt } from "../sim/graph.js";
import { rng } from "../core/rng.js";
import { RIVALS } from "../sim/rivals.js";
import { lenOf } from "../sim/traffic.js";
import { asHot, relOf, usable, stuckOf, HOT, HOT_PAINT } from "./hothead.js";
import { SWIM, SWIM_PAINT, SWIM_CARS } from "./swim.js";
import { sectionOfRoad } from "./sections.js";
import { isSide } from "./sideroads.js";
import { pointsText } from "./chain.js";

export const OLD_PAINT = "#ffd21a";
/* The groups, slowest first. `kmh` their pace; `accel` their pull, m/s^2; `bonus` points for beating one; `cars` the bodies they drive (cars.js BODY_IDS); `from` the earliest s into the run. */
export const GROUPS = Object.freeze({
  green: Object.freeze({ id: "green", say: "Green racer", kmh: 180, accel: 4.5, bonus: 1500, paint: SWIM_PAINT, cars: SWIM_CARS, ratings: SWIM.RATINGS }),
  pink: Object.freeze({ id: "pink", say: "Pink racer", kmh: 215, accel: 5.5, bonus: 2500, paint: HOT_PAINT, cars: Object.freeze(["wingedhatch", "fastback", "sportsedan"]), ratings: Object.freeze({ ...SWIM.RATINGS, observation: 0.7, braking: 0.6 }) }),
  named: Object.freeze({ id: "named", say: null, kmh: 260, accel: 7, bonus: 4000, paint: null, cars: Object.freeze(["bigbrake", "roadster", "gt"]), ratings: SWIM.RATINGS }),
  old: Object.freeze({ id: "old", say: "Your old car", kmh: 320, accel: 10, bonus: 8000, paint: OLD_PAINT, cars: Object.freeze(["longtail"]), ratings: Object.freeze({ ...SWIM.RATINGS, observation: 1, steering: 1, braking: 1 }) }),
});
export const CLIMB = Object.freeze({
  /* Who comes, in turn; the first FIRST s in, the next EVERY s after, at most MOST on the road at once (your old car is not counted). */
  TURN: Object.freeze(["green", "pink", "green", "named", "pink", "green", "named"]), FIRST: 5, EVERY: Object.freeze([9, 14]), MOST: 3,
  OLD_AT: 50, OLD_AGAIN: 100,
  WHO: Object.freeze(["Victor", "Mason", "Hannah"]),
  BEHIND: Object.freeze([150, 400]), EASE: 4, COME_S: 35, AHEAD: 90,
  FASTER: 0.92,       // they come from behind where their pace is over this share... of what the player has been doing
  CLOSE: 80, HOLD_S: 10, RACE_M: 2000, DROP: 300, LINKS: 5,
  LOOK: 3, EDGE: 6,
  BRAKE: 9, GAP: 4,
  FLASH_S: 3, FLASH_MIN: 50, FLASH_REST: 8,
  TRAFFIC: 0.5,
  /* THE HUNT (Jay, 29 December, having driven it: "I was able to keep a green car behind me by just blocking it. Can we make the racers be even more aggressive once activated? I'd like them to keep looking for gaps even after I take
     the one they first wanted, instead of just queuing up politely behind me"). From the moment a race is on, a racer behind the player and nearer than HUNT m: looks for a lane ten times a second and not twice (sim/lanechange.js),
     goes for one with EDGE_H m more road in it, goes again SETTLE_H s after the last, swings across in half the time (LATERAL_H), comes up fast and brakes late (FIRM, m/s^2) and sits CLOSER to the bumper in front, pulls PUSH times as hard, goes back to the lane the player left if
     they shut the one it was going into, and after SHUT_S s held by the player takes the shoulder where there is one. To get by it goes up to BURST times its pace, and drops back to it once it is ahead. */
  HUNT: 120, EDGE_H: 2, SETTLE_H: 0.15, LATERAL_H: 6, CLOSER: 0.45, FIRM: 8, PUSH: 1.6, BURST: 1.15, SHUT_S: 4,
});

/* The colour a racer is known by, on the road and on the screen. */
export const colourOf = (g, name) => GROUPS[g].paint ?? RIVALS.find((x) => x.name === name)?.colour ?? HOT_PAINT;
const between = (r, [a, b]) => a + (b - a) * r();
const sideAt = (world, a) => { const L = world.course.at[a.k ?? 0]?.layout, p = L?.paths?.[a.route], s = p ? sectionOfRoad(L.legs[a.s > p.clearAt ? p.to : p.from]?.road) : null; return s; };
/* On the player's own way: the same side road, or the highway with them. */
const withMe = (mine, his) => his != null && (isSide(mine) || isSide(his) ? mine === his : true);
const straightOn = (world, a) => world.course.at[a.k ?? 0]?.layout?.paths?.[a.route]?.intent === "straight";

/* Make `a` one of group `g`: `name` where the group has none of its own. Their speed is the group's, and nothing the player does changes it. */
export function asClimber(world, a, g, seed, name = null) {
  const r = rng(seed), G = GROUPS[g], v = G.kmh / 3.6, who = name ?? G.say;
  const h = asHot(world, a, v, { ...HOT, RATINGS: G.ratings, LOOK: CLIMB.LOOK, EDGE: CLIMB.EDGE });
  return { ...h, plan: [], want: null, hornAt: null, nose: null, flashed: null, colour: colourOf(g, who), drives: G.cars[Math.floor(r() * G.cars.length)], dims: { ...h.dims, accel: G.accel },
    hot: { ...h.hot, v, base: v, reads: 1, lunge: false }, climb: { g, name: who, at: world.t } };
}

/* The run's own state: `next` when the next one is due, `n` how many there have been, `pace` the player's speed over the last while, `near` { id: s in company }, `now` the race, `show` the words on the screen, `old` your old car's,
   `met` { group: { by: went past the player, passed: were passed by them, won, lost } }. */
export const newClimb = (t0, over = null, cfg = { ...CLIMB, ...over }) => ({ ...(over ? { cfg } : {}), next: t0 + cfg.FIRST, n: 0, pace: null, near: {}, ahead: {}, now: null, show: null, old: { next: t0 + cfg.OLD_AT, id: null }, met: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, { by: 0, passed: 0, won: 0, lost: 0 }])), log: [] });

/* Which side of the player the way by is on, -1 left or 1 right: the one they are moving away from, else the one they leave more room on, else as it was. `r` where the racer is from them, `dx` how far across that was a tick ago. */
const awayFrom = (r, dx, was) => { const drift = dx == null ? 0 : (r.across - dx) / DT; return Math.abs(drift) > 0.6 ? Math.sign(drift) : Math.abs(r.across) > 0.5 ? Math.sign(r.across) : was || 1; };

/* ONE TICK, after the sim's: `st` as above, `sec` the section the player is in, `meDist` the metres they have driven. Returns { world, st, result }: `result` { name, g, won } on the tick a race ends. */
export function climbTick(st, world, { sec, meDist }, cfg = st.cfg ?? CLIMB) {
  const pl = world.actors.find((a) => a.player), t = world.t, quick = Math.max(1, world.weather?.pace ?? 1);   // `quick`: a road whose traffic is in a hurry (sideroads.js TEMPO) hurries everybody but these
  if (!pl) return { world, st, result: null };
  const vMe = pl.v ?? 0, pace = st.pace == null ? vMe : st.pace + (vMe - st.pace) * Math.min(1, DT / 6), rest = rng((world.seed ?? 1) * 2707 + st.n * 19 + 7);
  let { next, n, now, show, old, log } = st, result = null, changed = false, live = 0;
  const near = {}, ahead = {}, met = { ...st.met }, count = (g, k) => { met[g] = { ...met[g], [k]: met[g][k] + 1 }; };
  if (show && t - show.t > (show.kind === "lost" || show.kind === "won" ? 3.5 : 3)) show = null;
  const seen = [], climbers = [], flashed = new Map(), slowed = new Map();
  let actors = world.actors.map((a) => {
    if (!a.climb || a.crash) return a;
    changed = true;
    const G = GROUPS[a.climb.g], v = G.kmh / 3.6, stuck = stuckOf(a, v), r = relOf(world, pl, a), here = withMe(sec, sideAt(world, a)) && r.turn < 60;
    if (a.climb.g !== "old" && (t - a.climb.at < cfg.COME_S || Math.abs(r.along) < 80)) live++;   // one held up out of reach keeps nobody else away
    climbers.push({ a, r });
    if (here) {
      seen.push({ a, r });
      /* gone past, and been passed: counted once they are a length clear of level */
      const was = st.ahead[a.id], is = r.along > 8 ? 1 : r.along < -8 ? -1 : was ?? 0;
      if (was === -1 && is === 1) count(a.climb.g, "by"); if (was === 1 && is === -1) count(a.climb.g, "passed");
      ahead[a.id] = is;
      if (!a.climb.raced) { const c = (st.near[a.id] ?? 0) + (Math.abs(r.along) < cfg.CLOSE ? DT : -DT); if (c > 0) near[a.id] = Math.min(cfg.HOLD_S, c); }
    }
    const c = a.climb, hunt = here && now?.id === a.id && r.along < 2 && r.along > -cfg.HUNT, was = c.calm ?? { headway: a.headway, caution: a.caution, brake: a.brake };
    const shut = hunt ? ((a.v ?? 0) < 0.95 * v && r.along > -45 && !a.skirt ? (c.shut ?? 0) + DT : c.shut ?? 0) : 0;
    const go = hunt ? v * cfg.BURST : v, hot = { ...a.hot, v: go, base: v, stuck, skirt: stuck >= HOT.STUCK_S || shut >= cfg.SHUT_S, hunt, away: hunt ? awayFrom(r, c.dx, a.hot.away) : 0, settle: hunt ? cfg.SETTLE_H : HOT.SETTLE, edge: hunt ? cfg.EDGE_H : cfg.EDGE };
    return { ...a, v0: go / quick, hot, headway: hunt ? was.headway * cfg.CLOSER : was.headway, caution: hunt ? was.caution * cfg.CLOSER : was.caution, brake: hunt ? cfg.FIRM : was.brake, dims: { ...a.dims, accel: G.accel * (hunt ? cfg.PUSH : 1), lateral: hunt ? cfg.LATERAL_H : HOT.LATERAL }, climb: { ...c, calm: was, shut, dx: r.across } };
  });
  /* THE LIGHTS: whoever they are coming up on is flashed, and makes way as for the player's horn (sim/makeway.js), without the fright. */
  for (const { a } of climbers) {
    const v = a.v ?? 0, reach = Math.max(cfg.FLASH_MIN, cfg.FLASH_S * v); let lead = null, far = Infinity, held = v;
    for (const o of world.actors) {
      if (o.id === a.id || o.shadow) continue;
      const q = relOf(world, a, o); if (q.turn > 60 || q.along <= 0 || q.along > reach || Math.abs(q.across) > (o.player ? 2.9 : 2)) continue;
      const y = q.along - (lenOf(a) + lenOf(o)) / 2, vo = o.crash ? 0 : o.v ?? 0;
      held = Math.min(held, Math.sqrt(vo * vo + 2 * cfg.BRAKE * Math.max(0, y - cfg.GAP)));
      if (!o.player && !o.crash && !o.climb && q.along < far) { far = q.along; lead = o; }
    }
    if (lead && !(t - (lead.hornAt ?? -99) < cfg.FLASH_REST)) flashed.set(lead.id, v);
    if (held < v) slowed.set(a.id, Math.max(held, v - 2 * cfg.BRAKE * DT));
  }
  if (slowed.size) actors = actors.map((a) => (slowed.has(a.id) ? { ...a, v: slowed.get(a.id) } : a));
  if (flashed.size) { changed = true; actors = actors.map((a) => (flashed.has(a.id) ? { ...a, hornAt: t, hornV: flashed.get(a.id), flashed: t } : a)); }
  /* THE RACE ON */
  if (now) {
    const a = actors.find((x) => x.id === now.id), end = (won, why) => { result = { name: now.name, g: now.g, won, why }; log = [...log, { t, ...result }]; count(now.g, won ? "won" : "lost"); show = { kind: won ? "won" : "lost", name: now.name, g: now.g, why, t }; now = null; };
    const s = a && seen.find((x) => x.a.id === a.id);
    if (!a) end(now.gap <= 0, "gone"); else if (a.crash) end(true, "crash"); else if (!s) now = { ...now, off: (now.off ?? 0) + DT };
    else {
      now = { ...now, them: now.them + (a.v ?? 0) * DT, gap: s.r.along, off: 0 };
      const mine = meDist - now.me0;
      if (now.gap < -cfg.DROP) end(true, "dropped"); else if (now.gap > cfg.DROP) end(false, "dropped"); else if (mine >= cfg.RACE_M && now.gap <= 0) end(true, "line"); else if (mine + now.gap >= cfg.RACE_M) end(false, "line");
    }
    if (now?.off > 6) now = null;   // the two are on different roads: neither won nor lost
  }
  /* A RACE BEGUN: the one who has been kept up with the longest, once it is HOLD_S s */
  if (!now) {
    const s = seen.find((x) => (near[x.a.id] ?? 0) >= cfg.HOLD_S - 1e-9);
    if (s) {
      now = { id: s.a.id, name: s.a.climb.name, g: s.a.climb.g, at: t, me0: meDist, them: s.r.along, gap: s.r.along };
      show = { kind: "race", name: now.name, g: now.g, t }; delete near[s.a.id];
      actors = actors.map((a) => (a.id === s.a.id ? { ...a, climb: { ...a.climb, raced: true } } : a));
    }
  }
  /* A NEW ONE: from behind where they are faster than the player has been going, from ahead where they are not */
  const make = (g, name) => {
    const v = GROUPS[g].kmh / 3.6, sight = world.shapeSight ?? 200, pick = (lo, hi) => actors.filter((a) => { if (!usable(a) || a.climb || !straightOn(world, a) || !withMe(sec, sideAt(world, a))) return false; const r = relOf(world, pl, a); return r.turn < 60 && r.along >= lo && r.along <= hi; });
    const list = v > pace * cfg.FASTER ? pick(-cfg.BEHIND[1], -cfg.BEHIND[0]) : pick(sight + 5, sight + cfg.AHEAD);
    if (!list.length) return null;
    /* The one with the most road in front of it, already going as fast as that road lets it (up to its pace): it is far enough back, or out of sight ahead, for nobody to see it pick up. */
    const goes = (c) => { let y = 200, vl = v; for (const o of actors) { if (o.id === c.id || o.shadow) continue; const q = relOf(world, c, o); if (q.turn < 60 && Math.abs(q.across) < 2.2 && q.along > 0 && q.along < y) { y = q.along; vl = Math.min(v, o.crash ? 0 : o.v ?? 0); } } return Math.min(v, Math.sqrt(vl * vl + 2 * cfg.EASE * Math.max(0, y - 25))); };
    const c = list.map((a) => ({ a, v: Math.max(a.v ?? 0, goes(a)) })).sort((p, q) => q.v - p.v)[0];
    actors = actors.map((a) => (a.id === c.a.id ? { ...asClimber(world, a, g, (world.seed ?? 1) * 7177 + n * 131 + 3, name), v: c.v } : a));
    n += 1; changed = true;
    return c.a.id;
  };
  if (t >= old.next && !now) { const id = make("old", null); if (id != null) old = { id, next: t + cfg.OLD_AGAIN }; }
  else if (t >= next && live < cfg.MOST) {
    const g = cfg.TURN[n % cfg.TURN.length];
    if (g && make(g, g === "named" ? cfg.WHO[Math.floor(n / 3) % cfg.WHO.length] : null) != null) next = t + between(rest, cfg.EVERY);
  }
  return { world: changed ? { ...world, actors } : world, st: { ...(st.cfg ? { cfg } : {}), next, n, pace, near, ahead, now, show, old, met, log }, result };
}

/* What the screen shows: the race on, { name, g, gap, left }; else the one being kept up with, { name, g, hold: 0 to 1 }; else null. */
export function climbView(st, world, meDist, cfg = st?.cfg ?? CLIMB) {
  if (!st) return null;
  if (st.now) return { name: st.now.name, g: st.now.g, colour: colourOf(st.now.g, st.now.name), gap: st.now.gap, left: Math.max(0, cfg.RACE_M - (meDist - st.now.me0)) };
  let best = null;
  for (const [id, s] of Object.entries(st.near)) if (s > 1 && (!best || s > best.s)) best = { id, s };
  const a = best && world.actors.find((x) => String(x.id) === best.id);
  return a?.climb ? { name: a.climb.name, g: a.climb.g, colour: colourOf(a.climb.g, a.climb.name), hold: best.s / cfg.HOLD_S } : null;
}
/* The words in the middle of the screen, for HighwayRun.js drawRace: { kind, t, colour, top, sub }, or null. */
export function climbShow(st, cfg = st?.cfg ?? CLIMB) {
  const w = st?.show; if (!w) return null;
  const NAME = w.name.toUpperCase(), who = w.g === "named" || w.g === "old" ? NAME : `THE ${NAME}`, d = `${(cfg.RACE_M / 1000).toFixed(0)} km`;
  return { kind: w.kind, t: w.t, colour: colourOf(w.g, w.name),
    top: w.kind === "race" ? `RACE ${who}` : w.kind === "won" ? `YOU BEAT ${who}` : w.why === "dropped" ? "LEFT BEHIND" : `${NAME} WINS`,
    sub: w.kind === "race" ? `First to ${d}` : w.kind === "won" ? (w.bonus ? `+${pointsText(w.bonus)}` : "") : w.why === "dropped" ? `${w.name} is too far ahead` : "No points lost" };
}
/* One coming up from behind, for the warning at the foot of the screen: { d, across, name, g }. */
export function climbBehind(world, cfg = CLIMB) {
  const pl = world.actors.find((a) => a.player); let best = null;
  if (pl) for (const a of world.actors) {
    if (!a.climb || a.crash) continue;
    const c = (a.v ?? 0) - (pl.v ?? 0), r = relOf(world, pl, a);
    if (c > 0 && r.along < 0 && -r.along <= HOT.WARN && -r.along <= c * HOT.WARN_S && r.turn < 60 && (!best || -r.along < best.d)) best = { d: -r.along, across: r.across, name: a.climb.name, g: a.climb.g };
  }
  return best;
}
/* THE TEST PAGE'S (ClimbTest.jsx). */
/* The three rungs [invented, for Jay]: free, the middle of the price list, and the top. Not the Supercell: that body is the old car. */
export const PICKS = Object.freeze([["hatch", "Free car"], ["wingedhatch", "Middle car"], ["mclarenf1", "Supercar"]]);
/* What a run came to against one group, in words; null for a group never met. */
export function metWords(m) {
  if (!m || !(m.by || m.passed || m.won || m.lost)) return null;
  const races = m.won + m.lost, times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
  return [m.by ? `went past you ${times(m.by)}` : m.passed ? `you passed ${times(m.passed)}` : null, races ? (m.won ? `you won ${m.won} of ${races}` : `won ${races === 1 ? "the race" : `all ${races} races`}`) : null].filter(Boolean).join(", ") || "met";
}
