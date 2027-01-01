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

   A CREW (Jay, 29 December, having driven it: "I'd like to see the named racers followed by a few loyal cars, making the race 4/5 cars total instead of just 1 on 1"): Victor, Mason and Hannah each bring CREW cars in their own
   paint, put on the road behind them out of sight. Until the race they keep to their leader; then all of them race, each a little slower than the last, so there is always one to catch before the leader. Company with any of
   them starts it, and only first is a win.

   YOUR OLD CAR: one supercar, in a paint nothing else on the road has, comes by from OLD_AT s on, through a race too: with crews about the runs are seldom without one [M: kept out of races it came by 94 s or later in four of eight].
   Pure: no React, no three, no canvas. Every number is in CLIMB or GROUPS, [invented, for Jay] unless marked.
   ===================================================================== */
import { DT, carFor, poseOf } from "../sim/crossing.js";
import { limitAt } from "../sim/graph.js";
import { rng } from "../core/rng.js";
import { RIVALS } from "../sim/rivals.js";
import { lenOf } from "../sim/traffic.js";
import { asHot, relOf, usable, stuckOf, HOT, HOT_PAINT } from "./hothead.js";
import { SWIM, SWIM_PAINT, SWIM_CARS } from "./swim.js";
import { sectionOfRoad } from "./sections.js";
import { isSide } from "./sideroads.js";
import { pointsText } from "./chain.js";
import { NIGHTLY } from "./nightly.js";

export const OLD_PAINT = "#ffd21a";
/* The groups, slowest first. `kmh` their pace; `accel` their pull, m/s^2; `bonus` points for beating one; `cars` the bodies they drive (cars.js BODY_IDS); `from` the earliest s into the run. */
export const GROUPS = Object.freeze({
  green: Object.freeze({ id: "green", say: "Green racer", kmh: 180, accel: 4.5, bonus: 1500, paint: SWIM_PAINT, cars: SWIM_CARS, ratings: SWIM.RATINGS }),
  pink: Object.freeze({ id: "pink", say: "Pink racer", kmh: 215, accel: 5.5, bonus: 2500, paint: HOT_PAINT, cars: Object.freeze(["wingedhatch", "fastback", "sportsedan"]), ratings: Object.freeze({ ...SWIM.RATINGS, observation: 0.7, braking: 0.6 }) }),
  named: Object.freeze({ id: "named", say: null, kmh: 260, accel: 7, bonus: 4000, paint: null, cars: Object.freeze(["bigbrake", "roadster", "gt"]), ratings: SWIM.RATINGS }),
  old: Object.freeze({ id: "old", say: "Your old car", kmh: 320, accel: 10, bonus: 8000, paint: OLD_PAINT, cars: Object.freeze(["longtail"]), ratings: Object.freeze({ ...SWIM.RATINGS, observation: 1, steering: 1, braking: 1 }) }),
});
/* ...and the one who is out for a race tonight (nightly.js, tonight.js): never by chance, only where the run has taken them on, at their own pace and distance. Kept out of GROUPS, which is who comes by. */
const RIVAL = Object.freeze({ id: "rival", say: "Tonight's rival", kmh: 200, accel: 5.5, bonus: 1000, paint: null, cars: Object.freeze(["fastback"]), ratings: SWIM.RATINGS });
export const groupOf = (g) => (g === "rival" ? RIVAL : GROUPS[g]);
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
  /* CALLED OUT at a travel center (stopplay.js): CALL_S s after the car is back on the road they are up ahead, out of sight (or, with nobody there to be them, coming up from behind), going CALL_WAIT m/s until the player is CALL_NEAR m off; and the race is on, with no HOLD_S to wait. Nobody else comes meanwhile. Tonight's rival (tonight.js), whose pace is no more than the player's, comes up from behind CALL_COME m/s faster than they are going, until then. */
  CALL_S: 5, CALL_WAIT: 22, CALL_NEAR: 30, CALL_COME: 14,
  FLASH_S: 3, FLASH_MIN: 50, FLASH_REST: 8,
  TRAFFIC: 0.5,
  /* THE HUNT (Jay, 29 December, having driven it: "I was able to keep a green car behind me by just blocking it. Can we make the racers be even more aggressive once activated? I'd like them to keep looking for gaps even after I take
     the one they first wanted, instead of just queuing up politely behind me"). From the moment a race is on, a racer behind the player and nearer than HUNT m: looks for a lane ten times a second and not twice (sim/lanechange.js),
     goes for one with EDGE_H m more road in it, goes again SETTLE_H s after the last, swings across in half the time (LATERAL_H), comes up fast and brakes late (FIRM, m/s^2) and sits CLOSER to the bumper in front, pulls PUSH times as hard, goes back to the lane the player left if
     they shut the one it was going into, and after SHUT_S s held by the player takes the shoulder where there is one. To get by it goes up to BURST times its pace, and drops back to it once it is ahead. */
  /* THE CREW: how many, the bodies they drive, their pace as a share of the leader's once the race is on; before it they come up CREW_CATCH times as fast when over CREW_NEAR[1] m behind the leader and ease to CREW_EASE of it when
     nearer than CREW_NEAR[0]; one who has got through the traffic first goes no faster than the leader, and CREW_SLOW of that once CREW_NEAR[1] m ahead of them. Put on the road CREW_GAP m apart, as far as CREW_BACK m behind, within CREW_S s of the leader and never nearer the player than CREW_SIGHT m. */
  CREW: 3, CREW_CARS: Object.freeze(["sportsedan", "fastback", "wingedhatch"]), CREW_PACE: Object.freeze([0.97, 0.94, 0.91]), CREW_CATCH: 1.12, CREW_EASE: 0.9, CREW_SLOW: 0.8, CREW_NEAR: Object.freeze([14, 40]), CREW_GAP: 16, CREW_BACK: 200, CREW_S: 6, CREW_SIGHT: 130,
  HUNT: 120, EDGE_H: 2, SETTLE_H: 0.15, LATERAL_H: 6, CLOSER: 0.45, FIRM: 8, PUSH: 1.6, BURST: 1.15, SHUT_S: 4,
});

/* The colour a racer is known by, on the road and on the screen. */
export const colourOf = (g, name) => (g === "rival" ? NIGHTLY.find((x) => x.name === name)?.paint : null) ?? groupOf(g).paint ?? RIVALS.find((x) => x.name === name || crewOf(x.name) === name)?.colour ?? HOT_PAINT;
const crewOf = (name) => `${name}'s crew`;
const between = (r, [a, b]) => a + (b - a) * r();
const sideAt = (world, a) => { const L = world.course.at[a.k ?? 0]?.layout, p = L?.paths?.[a.route], s = p ? sectionOfRoad(L.legs[a.s > p.clearAt ? p.to : p.from]?.road) : null; return s; };
/* On the player's own way: the same side road, or the highway with them. */
const withMe = (mine, his) => his != null && (isSide(mine) || isSide(his) ? mine === his : true);
const straightOn = (world, a) => world.course.at[a.k ?? 0]?.layout?.paths?.[a.route]?.intent === "straight";

/* Make `a` one of group `g`: `name` where the group has none of its own. Their speed is the group's, and nothing the player does changes it. */
export function asClimber(world, a, g, seed, name = null, kmh = null) {   // `kmh`: a pace of their own
  const r = rng(seed), G = groupOf(g), v = (kmh ?? G.kmh) / 3.6, who = name ?? G.say;
  const h = asHot(world, a, v, { ...HOT, RATINGS: G.ratings, LOOK: CLIMB.LOOK, EDGE: CLIMB.EDGE });
  return { ...h, plan: [], want: null, hornAt: null, nose: null, flashed: null, colour: colourOf(g, who), drives: G.cars[Math.floor(r() * G.cars.length)], dims: { ...h.dims, accel: G.accel },
    hot: { ...h.hot, v, base: v, reads: 1, lunge: false }, climb: { g, name: who, at: world.t, ...(kmh ? { kmh } : {}) } };
}

/* One more of `lead`'s crew on the road behind it, the `i`th: a new car of the sim's own (crossing.js carFor) in whichever lane beside or behind them has room and lets it go nearly as fast as they do; null where none has this tick. */
export function crewCar(world, pl, lead, i, cfg = CLIMB) {
  const L = world.course.at[lead.k ?? 0]?.layout, mine = L?.paths?.[lead.route]; if (!mine) return null;
  const lanes = Object.entries(L.paths).filter(([, p]) => p.intent === "straight" && L.legs[p.from]?.road === L.legs[mine.from]?.road && L.legs[p.to]?.road === L.legs[mine.to]?.road).map(([route]) => route).sort((a, b) => (a === lead.route) - (b === lead.route));
  const v = GROUPS.named.kmh / 3.6, raw = carFor(world, world.spawned ?? 0, lead.k ?? 0, lead.route, null, "car"), others = world.actors.filter((o) => !o.shadow);
  for (let back = cfg.CREW_GAP; back <= cfg.CREW_BACK; back += 8) for (const route of lanes) {
    const s = lead.s - back; if (s < 5) return null;
    const car = { ...raw, route, s, v, v0: v }, r = relOf(world, pl, car); if (r.turn > 60 || Math.abs(r.along) < cfg.CREW_SIGHT) continue;
    let goes = v; const free = others.every((o) => { const q = relOf(world, car, o); if (q.turn > 60 || Math.abs(q.along) > 250) return true; if (Math.abs(q.across) > 2.4) return true; if (q.along > 0) goes = Math.min(goes, Math.sqrt((o.v ?? 0) ** 2 + 2 * cfg.EASE * Math.max(0, q.along - 12))); return Math.abs(q.along) > 12; });
    if (!free || goes < 0.8 * (lead.v ?? 0)) continue;
    const a = asClimber(world, car, "named", (world.seed ?? 1) * 9011 + (world.spawned ?? 0) * 17 + i, crewOf(lead.climb.name));
    return { ...a, v: goes, placed: world.t, drives: cfg.CREW_CARS[i % cfg.CREW_CARS.length], climb: { ...a.climb, crew: lead.id, i } };
  }
  return null;
}

/* The run's own state: `next` when the next one is due, `n` how many there have been, `pace` the player's speed over the last while, `near` { id: s in company }, `now` the race (`more` the crew in it: { id, gap, v }), `crew` the one whose crew is still to come, `show` the words on the screen, `old` your old car's,
   `met` { group: { by: went past the player, passed: were passed by them, won, lost } }. */
export const newClimb = (t0, over = null, cfg = { ...CLIMB, ...over }) => ({ ...(over ? { cfg } : {}), next: t0 + cfg.FIRST, n: 0, pace: null, near: {}, ahead: {}, now: null, show: null, old: { next: t0 + cfg.OLD_AT, id: null }, met: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, { by: 0, passed: 0, won: 0, lost: 0 }])), log: [] });

/* Which side of the player the way by is on, -1 left or 1 right: the one they are moving away from, else the one they leave more room on, else as it was. `r` where the racer is from them, `dx` how far across that was a tick ago. */
const awayFrom = (r, dx, was) => { const drift = dx == null ? 0 : (r.across - dx) / DT; return Math.abs(drift) > 0.6 ? Math.sign(drift) : Math.abs(r.across) > 0.5 ? Math.sign(r.across) : was || 1; };

/* ONE TICK, after the sim's: `st` as above, `sec` the section the player is in, `meDist` the metres they have driven. Returns { world, st, result }: `result` { name, g, won } on the tick a race ends. */
export function climbTick(st, world, { sec, meDist }, cfg = st.cfg ?? CLIMB) {
  const pl = world.actors.find((a) => a.player), t = world.t, quick = Math.max(1, world.weather?.pace ?? 1);   // `quick`: a road whose traffic is in a hurry (sideroads.js TEMPO) hurries everybody but these
  if (!pl) return { world, st, result: null };
  const vMe = pl.v ?? 0, pace = st.pace == null ? vMe : st.pace + (vMe - st.pace) * Math.min(1, DT / 6), rest = rng((world.seed ?? 1) * 2707 + st.n * 19 + 7);
  let { next, n, now, show, old, log, crew = null, call = null } = st, result = null, changed = false, live = 0;
  const near = {}, ahead = {}, met = { ...st.met }, count = (g, k) => { met[g] = { ...met[g], [k]: (met[g]?.[k] ?? 0) + 1 }; };
  if (show && t - show.t > (show.kind === "lost" || show.kind === "won" ? 3.5 : 3)) show = null;
  const seen = [], climbers = [], flashed = new Map(), slowed = new Map();
  const racing = now ? new Set([now.id, ...(now.more ?? []).map((m) => m.id)]) : null, close = new Set(), leads = new Map(world.actors.filter((a) => a.climb && !a.crash && !a.climb.crew).map((a) => [a.id, a])); let spawned = world.spawned;
  let actors = world.actors.map((a) => {
    if (!a.climb || a.crash) return a;
    changed = true;
    const G = groupOf(a.climb.g), r = relOf(world, pl, a), own = (a.climb.kmh ?? G.kmh) / 3.6, v = a.id !== call?.id ? own * crewPace(world, a, leads, racing, cfg) : r.along > cfg.CALL_NEAR ? cfg.CALL_WAIT : a.climb.g === "rival" && r.along < -cfg.CALL_NEAR ? Math.max(own, vMe + cfg.CALL_COME) : own, stuck = stuckOf(a, v), here = withMe(sec, sideAt(world, a)) && r.turn < 60;
    if (a.climb.g !== "old" && !a.climb.crew && (t - a.climb.at < cfg.COME_S || Math.abs(r.along) < 80)) live++;   // one held up out of reach keeps nobody else away
    climbers.push({ a, r });
    if (here) {
      seen.push({ a, r });
      /* gone past, and been passed: counted once they are a length clear of level */
      const was = st.ahead[a.id], is = r.along > 8 ? 1 : r.along < -8 ? -1 : was ?? 0;
      if (!a.climb.crew) { if (was === -1 && is === 1) count(a.climb.g, "by"); if (was === 1 && is === -1) count(a.climb.g, "passed"); }
      ahead[a.id] = is;
      if (Math.abs(r.along) < cfg.CLOSE) close.add(a.climb.crew ?? a.id);
    }
    const c = a.climb, hunt = here && racing?.has(a.id) && r.along < 2 && r.along > -cfg.HUNT, was = c.calm ?? { headway: a.headway, caution: a.caution, brake: a.brake };
    const shut = hunt ? ((a.v ?? 0) < 0.95 * v && r.along > -45 && !a.skirt ? (c.shut ?? 0) + DT : c.shut ?? 0) : 0;
    const go = hunt ? v * cfg.BURST : v, hot = { ...a.hot, v: go, base: v, stuck, skirt: stuck >= HOT.STUCK_S || shut >= cfg.SHUT_S, hunt, away: hunt ? awayFrom(r, c.dx, a.hot.away) : 0, settle: hunt ? cfg.SETTLE_H : HOT.SETTLE, edge: hunt ? cfg.EDGE_H : cfg.EDGE };
    return { ...a, v0: go / quick, hot, headway: hunt ? was.headway * cfg.CLOSER : was.headway, caution: hunt ? was.caution * cfg.CLOSER : was.caution, brake: hunt ? cfg.FIRM : was.brake, dims: { ...a.dims, accel: G.accel * (hunt ? cfg.PUSH : 1), lateral: hunt ? cfg.LATERAL_H : HOT.LATERAL }, climb: { ...c, calm: was, shut, dx: r.across } };
  });
  /* COMPANY: with the racer, or with anybody of their crew. */
  for (const { a } of seen) if (!a.climb.raced && !a.climb.crew) { const c = (st.near[a.id] ?? 0) + (close.has(a.id) ? DT : -DT); if (c > 0) near[a.id] = Math.min(cfg.HOLD_S, c); }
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
    const a = actors.find((x) => x.id === now.id), gaps = () => [now.gap, ...(now.more ?? []).map((m) => m.gap)], many = now.more?.length;
    const end = (won, why, by = now.name) => { result = { name: now.name, g: now.g, won, why, ...(many ? { by, place: won ? 1 : 1 + gaps().filter((x) => x > 0).length, of: many + 2 } : {}) }; log = [...log, { t, ...result }]; count(now.g, won ? "won" : "lost"); show = { kind: won ? "won" : "lost", name: many ? crewOf(now.name) : now.name, g: now.g, why, t, ...(many ? { by, place: result.place, of: result.of } : {}) }; now = null; };
    if (many) {
      /* FOUR OR FIVE CARS: where each of them is from the player, metres ahead. One out of sight up the road goes on at its pace; one behind and gone, or wrecked, is out of it. */
      let any = false; const v = GROUPS[now.g].kmh / 3.6, gapOf = (id, was, pace) => { const x = actors.find((o) => o.id === id), s = seen.find((o) => o.a.id === id); if (x?.crash) return -Infinity; if (s) { any = true; return s.r.along; } return x || was > 0 ? was + (was > 0 ? (v * pace - vMe) * DT : 0) : -Infinity; };
      now = { ...now, gap: gapOf(now.id, now.gap, 1), more: now.more.map((m) => ({ ...m, gap: gapOf(m.id, m.gap, m.pace) })) }; now.off = any ? 0 : (now.off ?? 0) + DT;
      const mine = meDist - now.me0, all = gaps(), front = Math.max(...all), last = Math.min(...all.filter((x) => x > -Infinity)), first = front === now.gap ? now.name : crewOf(now.name);
      if (front < -cfg.DROP) end(true, all.every((x) => x === -Infinity) ? "crash" : "dropped"); else if (last > cfg.DROP) end(false, "dropped"); else if (mine >= cfg.RACE_M && front <= 0) end(true, "line"); else if (mine + front >= cfg.RACE_M) end(false, "line", first);
    } else {
    const s = a && seen.find((x) => x.a.id === a.id);
    if (!a) end(now.gap <= 0, "gone"); else if (a.crash) end(true, "crash"); else if (!s) now = { ...now, off: (now.off ?? 0) + DT };
    else {
      now = { ...now, them: now.them + (a.v ?? 0) * DT, gap: s.r.along, off: 0 };
      const mine = meDist - now.me0;
      if (now.gap < -cfg.DROP) end(true, "dropped"); else if (now.gap > cfg.DROP) end(false, "dropped"); else if (mine >= (now.m ?? cfg.RACE_M) && now.gap <= 0) end(true, "line"); else if (mine + now.gap >= (now.m ?? cfg.RACE_M)) end(false, "line");
    }
    }
    if (now?.off > 6) { if (now.out) call = { ...now.out, at: t, id: null }; now = null; }   // the two are on different roads: neither won nor lost; and tonight's rival tries again
  }
  /* A RACE BEGUN: the one who has been kept up with the longest, once it is HOLD_S s */
  if (!now) {
    const m = call?.m, s = seen.find((x) => x.a.id === call?.id && Math.abs(x.r.along) < cfg.CALL_NEAR) ?? (call ? null : seen.find((x) => (near[x.a.id] ?? 0) >= cfg.HOLD_S - 1e-9));
    if (s) call = null;
    if (s) {
      const more = seen.filter((x) => x.a.climb.crew === s.a.id).map((x) => ({ id: x.a.id, gap: x.r.along, pace: cfg.CREW_PACE[x.a.climb.i % cfg.CREW_PACE.length] })), all = new Set([s.a.id, ...more.map((m) => m.id)]);
      now = { id: s.a.id, name: s.a.climb.name, g: s.a.climb.g, at: t, me0: meDist, them: s.r.along, gap: s.r.along, ...(m ? { m } : {}), ...(s.a.climb.g === "rival" ? { out: st.call } : {}), ...(more.length ? { more } : {}) };
      show = { kind: "race", name: more.length ? crewOf(now.name) : now.name, g: now.g, t, ...(m ? { m } : {}), ...(more.length ? { of: more.length + 2 } : {}) }; delete near[s.a.id];
      actors = actors.map((a) => (all.has(a.id) ? { ...a, climb: { ...a.climb, raced: true } } : a));
    }
  }
  /* A NEW ONE: from behind where they are faster than the player has been going, from ahead where they are not */
  const make = (g, name, out = null) => {   // `out`: called out (st.call), so ahead first
    const v = (out?.kmh ?? groupOf(g).kmh) / 3.6, sight = world.shapeSight ?? 200, pick = (lo, hi) => actors.filter((a) => { if (!usable(a) || a.climb || !straightOn(world, a) || !withMe(sec, sideAt(world, a))) return false; const r = relOf(world, pl, a); return r.turn < 60 && r.along >= lo && r.along <= hi; });
    const back = v > pace * cfg.FASTER, there = () => pick(sight + 5, sight + cfg.AHEAD); let list = out || !back ? there() : []; if (!list.length && back) list = pick(-cfg.BEHIND[1], -cfg.BEHIND[0]);
    if (!list.length) return null;
    /* The one with the most road in front of it, already going as fast as that road lets it (up to its pace): it is far enough back, or out of sight ahead, for nobody to see it pick up. */
    const goes = (c) => { let y = 200, vl = v; for (const o of actors) { if (o.id === c.id || o.shadow) continue; const q = relOf(world, c, o); if (q.turn < 60 && Math.abs(q.across) < 2.2 && q.along > 0 && q.along < y) { y = q.along; vl = Math.min(v, o.crash ? 0 : o.v ?? 0); } } return Math.min(v, Math.sqrt(vl * vl + 2 * cfg.EASE * Math.max(0, y - 25))); };
    const c = list.map((a) => ({ a, v: Math.max(a.v ?? 0, goes(a)) })).sort((p, q) => q.v - p.v)[0];
    actors = actors.map((a) => (a.id === c.a.id ? { ...asClimber(world, a, g, (world.seed ?? 1) * 7177 + n * 131 + 3, name, out?.kmh), v: out && relOf(world, pl, a).along > 0 ? a.v ?? 0 : c.v, ...(out ? { drives: out.drives } : {}) } : a));
    n += 1; changed = true;
    return c.a.id;
  };
  if (call && call.id != null && !actors.some((a) => a.id === call.id && !a.crash)) call = { ...call, id: null };   // they never got here: another try
  if (call && call.id == null && !now && t - call.at >= cfg.CALL_S) {
    const id = make(call.g, call.name, call);
    if (id != null) { call = { ...call, id }; next = Math.max(next, t + between(rest, cfg.EVERY)); show = { kind: "called", name: call.name ?? groupOf(call.g).say, g: call.g, t }; if (call.g === "named") crew = { id, n: 0, until: t + cfg.CREW_S }; }
  } else if (t >= old.next && !call) { const id = make("old", null); if (id != null) old = { id, next: t + cfg.OLD_AGAIN }; }
  else if (t >= next && live < cfg.MOST && !now?.more && !call) {
    const g = cfg.TURN[n % cfg.TURN.length];
    const id = g ? make(g, g === "named" ? cfg.WHO[Math.floor(n / 3) % cfg.WHO.length] : null) : null;
    if (id != null) { next = t + between(rest, cfg.EVERY); if (g === "named") crew = { id, n: 0, until: t + cfg.CREW_S }; }
  }
  /* THEIR CREW, one a tick as there is room, out of sight. */
  if (crew) {
    const lead = actors.find((a) => a.id === crew.id), c = lead && !lead.crash && t < crew.until && crew.n < cfg.CREW ? crewCar({ ...world, actors, spawned }, pl, lead, crew.n, cfg) : null;
    if (c) { actors = [...actors, c]; spawned = (spawned ?? 0) + 1; changed = true; crew = { ...crew, n: crew.n + 1 }; }
    if (!lead || lead.crash || t >= crew.until || crew.n >= cfg.CREW) crew = null;
  }
  return { world: changed ? { ...world, actors, ...(spawned !== world.spawned ? { spawned } : {}) } : world, st: { ...(st.cfg ? { cfg } : {}), ...(crew ? { crew } : {}), ...(call ? { call } : {}), next, n, pace, near, ahead, now, show, old, met, log }, result };
}

/* A crew car's pace, as a share of the leader's: its own in the race; before it, whatever keeps it just behind them. 1 for everybody else. */
function crewPace(world, a, leads, racing, cfg) {
  if (!a.climb.crew) return 1;
  if (racing?.has(a.id) || a.climb.raced) return cfg.CREW_PACE[a.climb.i % cfg.CREW_PACE.length];
  const lead = leads.get(a.climb.crew); if (!lead) return cfg.CREW_PACE[0];
  const d = -relOf(world, lead, a).along; return d > cfg.CREW_NEAR[1] ? cfg.CREW_CATCH : d < cfg.CREW_NEAR[0] ? Math.min(cfg.CREW_EASE, (d < -cfg.CREW_NEAR[1] ? cfg.CREW_SLOW : 1) * (lead.v ?? 0) / (GROUPS.named.kmh / 3.6)) : 1;
}

/* What the screen shows: the race on, { name, g, gap, left }, with a crew in it the one to beat, `place` and `of`; else the one being kept up with, { name, g, hold: 0 to 1 }; else null. */
export function climbView(st, world, meDist, cfg = st?.cfg ?? CLIMB) {
  if (!st) return null;
  if (st.now?.more) { const all = [st.now.gap, ...st.now.more.map((m) => m.gap)], gap = Math.max(...all); return { name: gap === st.now.gap ? st.now.name : crewOf(st.now.name), g: st.now.g, colour: colourOf(st.now.g, st.now.name), gap: Math.max(-999, gap), left: Math.max(0, cfg.RACE_M - (meDist - st.now.me0)), place: 1 + all.filter((x) => x > 0).length, of: all.length + 1 }; }
  if (st.now) return { name: st.now.name, g: st.now.g, colour: colourOf(st.now.g, st.now.name), gap: st.now.gap, left: Math.max(0, (st.now.m ?? cfg.RACE_M) - (meDist - st.now.me0)) };
  /* one called out, up ahead: how far */
  const out = st.call?.id != null ? world.actors.find((x) => x.id === st.call.id) : null, me = out && world.actors.find((x) => x.player);
  if (me) { const d = relOf(world, me, out).along; return d > 0 ? { name: out.climb.name, g: out.climb.g, colour: colourOf(out.climb.g, out.climb.name), hold: Math.max(0, Math.min(1, 1 - (d - cfg.CALL_NEAR) / 270)), catch: Math.round(d / 10) * 10 } : null; }
  let best = null;
  for (const [id, s] of Object.entries(st.near)) if (s > 1 && (!best || s > best.s)) best = { id, s };
  const a = best && world.actors.find((x) => String(x.id) === best.id);
  return a?.climb ? { name: a.climb.name, g: a.climb.g, colour: colourOf(a.climb.g, a.climb.name), hold: best.s / cfg.HOLD_S } : null;
}
export const nth = (n) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
/* The line under the score in a race with a crew: the player's place, how far off the nearest one that matters is, and how far there is to go. Short enough for a narrow phone (seen drawn at 360 px, 29 December: with the name in it, it ran off both edges). */
export const climbLine = (v) => `${nth(v.place).toUpperCase()} OF ${v.of} · ${Math.round(Math.abs(v.gap))} m ${v.gap > 0 ? "behind" : "clear"} · ${(v.left / 1000).toFixed(1)} km`;
/* The words in the middle of the screen, for HighwayRun.js drawRace: { kind, t, colour, top, sub }, or null. */
export function climbShow(st, cfg = st?.cfg ?? CLIMB) {
  const w = st?.show; if (!w) return null;
  const NAME = w.name.toUpperCase(), who = w.g === "named" || w.g === "old" || w.g === "rival" ? NAME : `THE ${NAME}`, d = `${((w.m ?? cfg.RACE_M) / 1000).toFixed(0)} km`;
  return { kind: w.kind, t: w.t, colour: colourOf(w.g, w.name),
    top: w.kind === "called" ? `${NAME} IS WAITING` : w.kind === "race" ? `RACE ${who}` : w.kind === "won" ? `YOU BEAT ${who}` : w.why === "dropped" ? "LEFT BEHIND" : `${(w.by ?? w.name).toUpperCase()} WINS`,
    sub: w.kind === "called" ? "Catch up and race" : w.kind === "race" ? (w.of ? `${w.of} cars, first to ${d}` : `First to ${d}`) : w.kind === "won" ? (w.bonus ? `+${pointsText(w.bonus)}` : "") : w.why === "dropped" ? `${w.name} is too far ahead` : w.of ? `You came ${nth(w.place)} of ${w.of}` : "No points lost" };
}
/* One coming up from behind, for the warning at the foot of the screen: { d, across, name, g }. */
export function climbBehind(world, cfg = CLIMB) {
  const pl = world.actors.find((a) => a.player); let best = null;
  if (pl) for (const a of world.actors) {
    if (!a.climb || a.crash) continue;
    const c = (a.v ?? 0) - (pl.v ?? 0), r = relOf(world, pl, a);
    if (c > 0 && r.along < 0 && -r.along <= HOT.WARN && -r.along <= c * HOT.WARN_S && r.turn < 60 && (!best || -r.along < best.d)) best = { d: -r.along, across: r.across, name: a.climb.name, g: a.climb.g, id: a.id };
  }
  if (best && world.actors.some((a) => a.climb?.crew === best.id && !a.crash)) best.name = crewOf(best.name);   // one name for the lot of them, whoever is nearest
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
