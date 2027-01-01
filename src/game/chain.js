/* =====================================================================
   THE CHAIN (slice 31; Jay, 9 December 2026: "using their signals correctly when changing lanes/passing. It shows another level of prediction and quick hands to signal in advance at 140kmh and I think if we have
   the ability we should use it to reward the player"). ONE chain, a multiplier on the score. Two things add links to it: a near-miss pass and a correctly signalled lane change. A quiet stretch with no new link ends it;
   an unsignalled or late-signalled lane change only fails to add a link (it does not break the chain); contact already ends the run.
   With reckless drivers (game/hothead.js) two more do: getting past a fresh wreck (DODGED) and passing a reckless driver (SMOKED).

   Pure, no React and no three: endless.js's enTick calls `chainObserve` once a tick with the state the sim has just produced, and this module only READS it -- no field of the world or the car is written, so the chain cannot
   change a tick of the drive (verify-endless section 19 holds that). Every number is in ONE object, CHAIN, for Jay to tune by feel; each is [invented, for Jay] unless marked.
   ===================================================================== */
import { poseOf } from "../sim/crossing.js";
import { cornersOf, boxesOverlap } from "../sim/intersection.js";
import { laneState } from "./highway.js";
import { headwayOf } from "../sim/drive.js";
import { placeOn, aheadOn } from "../sim/bare.js";
import { lateralOf } from "../sim/lanechange.js";
import { wantedGap, lenOf, STANDSTILL } from "../sim/traffic.js";

export const CHAIN = Object.freeze({
  /* THE MOVE STARTS at the last tick at which the car's centre was within MOVE_OFF m of its old lane's centre [invented, for Jay: the spec's]. */
  MOVE_OFF: 0.4,
  /* THE LEAD (s): from the signal coming on in the direction of the change to the move's start, the signal still on then. 2 s or more is a good signal, 1 s up to 2 s an ok one
     [Jay: the tiering; the 2.0 s is the rule in CLAUDE.md: 2-3 s before a change of direction]. */
  LEAD_OK: 1.0, LEAD_GOOD: 2.0,
  /* what each tier pays, in links [invented, for Jay: the spec's] */
  LINK_OK: 1, LINK_GOOD: 2,
  /* A signalled change counts only with another vehicle within NEAR_TRAFFIC m of the player, in any lane, at the moment of the change (no farming the multiplier on an empty road) [invented, for Jay: the spec's]. */
  NEAR_TRAFFIC: 60,
  /* A NEAR MISS: a pass whose closest clear distance between the two bodies was NEAR_GAP m or less, the player going at least NEAR_CLOSING m/s (15 km/h) faster than the other car when it drew level; one link a vehicle a pass.
     NEAR_GAP is NOT fixed by a measured rate: the report gives near misses a minute at 0.6, 1.0 and 1.4 m and Jay rules [invented, for Jay]. */
  NEAR_GAP: 1.0, NEAR_CLOSING: 15 / 3.6, LINK_NEAR: 1,
  /* THE MULTIPLIER is 1 + MULT_PER x links, capped at MULT_MAX; QUIET s with no new link and the links go back to 0 [invented, for Jay: the spec's]. */
  MULT_PER: 0.1, MULT_MAX: 5, QUIET: 12,
  /* A link's word stays on the screen this long (s) [invented, for Jay: the spec's]. */
  POP_S: 1,
  /* How near (m, centre to centre) a car is followed for a pass [instrument: a pass starts well inside it at any closing speed the game reaches, 75 m/s relative is 4 m a tick]. */
  WATCH: 40,
  /* WITH RECKLESS DRIVERS (game/hothead.js; Jay picked the plan's two links, 16 December). SMOKED: a pass of a reckless driver, LINK_SMOKED links. DODGED: getting past a wreck within DODGE_S s of
     its crash, beside the player's line (its centre within DODGE_SIDE m across), LINK_DODGED links, once a tick however many are passed. The plan said 5 s; the wrecks reckless drivers make start
     150 to 300 m ahead [M, 16 December, the swimmer, wave 6], 6 s or more at 180 km/h, so 5 s would pay only a wreck the player was already on top of [invented, for Jay]. */
  LINK_SMOKED: 1, LINK_DODGED: 2, DODGE_S: 12, DODGE_SIDE: 8,
  /* A CLOSE, STEADY FOLLOW KEEPS THE CHAIN (below, `followStep`). CLOSE: within this many of the gaps a sound driver keeps at the speed (traffic.js wantedGap: 21 m at 100 km/h; half as much again on snow, as the
     traffic keeps), which is where the throttle bar's own follow marker settles; STEADY: within this of the speed of the car in front, m/s. Both for AFTER s, and it holds. Once it does the bar is lower, [1], so a
     thumb need not be perfect, and it is let go only after GRACE s outside it [invented, for Jay]. */
  CLOSE: Object.freeze([1.5, 2]), STEADY: Object.freeze([3, 6]), AFTER: 0.5, GRACE: 1,
});
const EPS = 1e-6;   // s [instrument]: the sim's clock adds 0.05 each tick in floating point, so 2.0 s of lead can read 1.9999999

export const POP_WORDS = Object.freeze({ ok: "SIGNAL", good: "GREAT SIGNAL", near: "CLOSE", smoked: "SMOKED", dodged: "DODGED", held: "HELD" });
/* The words for a brush with danger, drawn in the warning colour; the rest in the calm one. */
export const HOT_WORDS = Object.freeze(["CLOSE", "SMOKED", "DODGED"]);
export const isHotWord = (w) => HOT_WORDS.includes(w);
/* WHAT IS KEPT AND NOT PAYING IS ICE BLUE on both HUDs: the bar while a follow holds it, its whole track edged so a nearly spent one still shows, and the multiplier once it only waits for the next link. */
export const KEPT = "#7fd4ff";

/* ------------------------------------------------------------------ a signalled lane change */

/* The link a lead (s, or null for none) is worth: { links, tier }. */
export function linkFor(lead, cfg = CHAIN) {
  if (lead == null || !Number.isFinite(lead)) return { links: 0, tier: null };
  if (lead >= cfg.LEAD_GOOD - EPS) return { links: cfg.LINK_GOOD, tier: "good" };
  if (lead >= cfg.LEAD_OK - EPS) return { links: cfg.LINK_OK, tier: "ok" };
  return { links: 0, tier: null };
}

export const newLaneTrack = () => ({ since: { left: null, right: null }, centre: null, lane: null });

/* ONE TICK of the lane tracker. `s` = { t0 (the clock the tick's input was applied at), t (the clock after the tick), signal (the stalk as sent this tick), off (the car's offset from its lane's centre after the tick, m,
   negative to the left), lane { k, base, exit, pos, accel } (the sim's own statement, highway.js laneState), near() (is any other vehicle within NEAR_TRAFFIC m: asked only when a change happens) }.
   A CHANGE is the sim re-basing the car onto the next lane of the carriageway (same node, same side of the box, same road, a different position, neither of them an acceleration lane, which is not a lane of the carriageway): counted once, on that tick. Returns { tr, change } where change is
   { t, dir, moveT, lead, tier, links, traffic } or null; `links` is what it adds (0 without traffic or without a lead of 1 s). */
export function laneTrackStep(tr, s, cfg = CHAIN) {
  const since = { left: s.signal === "left" ? (tr.since.left ?? s.t0) : null, right: s.signal === "right" ? (tr.since.right ?? s.t0) : null };
  const prev = tr.lane, lane = s.lane;
  const same = !!prev && prev.k === lane.k && prev.exit === lane.exit && prev.base === lane.base;
  let change = null, centre = tr.centre, moved = null;
  const side = (s.off ?? 0) > 0 ? "left" : "right";   // after a re-base the offset is on the side the car came FROM (drive.js laneChange: off - d x lane)   // kept across a seam: the car is in the same lane of the road, whatever the node calls it
  if (same && (prev.accel || lane.accel) && (prev.pos !== lane.pos || prev.accel !== lane.accel)) { centre = null; moved = side; }   // into or out of an acceleration lane: not a lane of the carriageway, so no change; the car has not been centred in the lane it is now in
  else if (same && prev.pos !== lane.pos) {
    const dir = side;
    const lead = centre && centre.since[dir] != null ? centre.t - centre.since[dir] : null;
    const tier = linkFor(lead, cfg), traffic = !!s.near();
    change = { t: s.t, dir, moveT: centre?.t ?? null, lead, tier: tier.tier, links: traffic ? tier.links : 0, traffic };
    centre = null; moved = dir;
  } else if (Math.abs(s.off ?? 0) <= cfg.MOVE_OFF) centre = { t: s.t, since: { ...since } };
  return { tr: { since, centre, lane }, change, moved };   // moved: "left" or "right" when the car went into another lane this tick, an acceleration lane's edge included (enTick cancels a stalk pointing that way), else null
}

/* ------------------------------------------------------------------ a near miss */

/* The shortest distance between two convex boxes given as corner lists (0 if they overlap): every corner against every edge of the other. */
export function gapBetween(A, B) {
  if (boxesOverlap(A, B)) return 0;
  const seg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy); };
  let d = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) for (let i = 0; i < 4; i++) d = Math.min(d, seg(p, Q[i], Q[(i + 1) % 4]));
  return d;
}

export const newPassTrack = () => ({ cars: {} });

/* ONE TICK of the pass tracker. `me` and each of `others` are { id, x, y, rot (degrees), length, width, v }. THE PASS: the player goes from behind another car's rear (along the player's own heading, centres more than half the two
   lengths apart) to past its front, without contact (contact ends the run). The gap is measured on every tick from the last one behind through the first one past, footprint to footprint (corners and edges, as contact's own
   corners and separating test), and the closing speed is read on the first tick the bodies are level. A car heading across the player's (more than 60 degrees off) is no pass. Returns { pt, passes } with every pass
   completed this tick: { id, gap, closing, near }; `near` is the near miss (gap and closing both within the bar). */
export function passTrackStep(pt, me, others, cfg = CHAIN) {
  const h = (me.rot * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h), mine = cornersOf(me);
  const cars = {}, passes = [];
  for (const o of others) {
    const dx = o.x - me.x, dy = o.y - me.y;
    if (Math.hypot(dx, dy) > cfg.WATCH) continue;
    const turn = Math.abs((((o.rot - me.rot) % 360) + 540) % 360 - 180);
    if (turn > 60) continue;
    const a = dx * fx + dy * fy, H = (me.length + o.length) / 2, g = gapBetween(mine, cornersOf(o));
    let st = pt.cars[o.id] ?? null;
    if (a > H) st = { behind: true, min: g, closing: null };
    else if (st?.behind) {
      st = { ...st, min: Math.min(st.min, g), closing: st.closing ?? (me.v ?? 0) - (o.v ?? 0) };
      if (a < -H) {
        passes.push({ id: o.id, gap: st.min, closing: st.closing, near: st.min > 0 && st.min <= cfg.NEAR_GAP + EPS && st.closing >= cfg.NEAR_CLOSING - EPS });   // a gap of 0 is the bodies overlapping: contact, never a near miss (in the game contact ends the run first)
        st = null;
      }
    }
    if (st) cars[o.id] = st;
  }
  return { pt: { cars }, passes };
}

/* ------------------------------------------------------------------ a wreck got past */
export const newDodgeTrack = () => ({ cars: {} });
/* ONE TICK of the dodge tracker. `me` as passTrackStep's; `wrecks` the same bodies for cars that have crashed, each with `crashT` (the clock at its crash); `t` the clock now. A DODGE: a wreck
   younger than DODGE_S s goes from ahead of the player (along the player's heading, centres more than half the two lengths apart) to behind, its centre within DODGE_SIDE m across, without contact
   (contact ends the run). Returns { dt, dodged } with every wreck got past this tick (ids). */
export function dodgeTrackStep(dt, me, wrecks, t, cfg = CHAIN) {
  const h = (me.rot * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h);
  const cars = {}, dodged = [];
  for (const w of wrecks) {
    if (w.crashT == null || t - w.crashT > cfg.DODGE_S + EPS) continue;
    const dx = w.x - me.x, dy = w.y - me.y, along = dx * fx + dy * fy, across = -dx * fy + dy * fx, H = (me.length + w.length) / 2;
    if (Math.abs(across) > cfg.DODGE_SIDE) continue;
    if (along > H) cars[w.id] = true;
    else if (dt.cars[w.id] && along < -H) dodged.push(w.id);
    else if (dt.cars[w.id]) cars[w.id] = true;
  }
  return { dt: { cars }, dodged };
}

/* ------------------------------------------------------------------ stuck behind traffic: a close, steady follow */
/* KEEPING THE CHAIN BEHIND A WALL OF TRAFFIC (Jay, 23 December: "Let's also give players a way to preserve their chain when stuck behind a wall of traffic. I'm thinking we slow or freeze the drain on the counter
   when the player is in a steady and close follow"). While it holds, the quiet stretch stands still; drop back and it runs on from where it was. A follow adds no link.
   AND IT IS NO WAY TO A SCORE: held past the QUIET s its last link was good for, the chain is kept but its multiplier pays nothing (`payingMult`) until the next link, so sitting behind a car at the limit for ten
   minutes scores what it did before there was a hold. Only a run made with `keep` (endless.js newEndless) has it. */

/* WHO IS IN FRONT: the nearest vehicle in the player's own lane, { clear, closing } (m bumper to bumper; m/s, + catching it), as the throttle bar's follow marker reads it (drive.js headwayOf); on a road with no lanes
   to see, the nearest whose body is in the player's way (bare.js aheadOn). A wreck is nobody to follow. */
export function frontOf(world, me) {
  const mine = world.bare ? world.actors.find((a) => a.player) : null, at = mine && placeOn(world, mine);
  let front = null;
  if (at) {
    const x = (me.v ?? 0) >= 2 ? aheadOn(world, mine, at, (a) => lateralOf(a.lc, world.t)).find((q) => q.met) : null;
    if (x) front = { car: x.car, clear: x.d - (lenOf(mine) + lenOf(x.car)) / 2, closing: (me.v ?? 0) - (x.car.v ?? 0) };
  } else {
    const hw = headwayOf(me, world);
    if (hw) front = { car: world.actors.find((a) => a.id === hw.id), clear: hw.clear, closing: hw.closing };
  }
  return front && front.clear >= 0 && front.car && !front.car.crash ? { clear: front.clear, closing: front.closing } : null;
}
/* The gap a sound driver keeps at `v` m/s, in weather that has the traffic keep `gap` times its own. */
export const soundGap = (v, gap = 1) => STANDSTILL + (wantedGap({ v }, { v }) - STANDSTILL) * gap;

export const newFollow = () => ({ held: false, on: 0, off: 0 });
/* ONE TICK of the follow, `dt` s long: `front` from frontOf (null: nobody), `v` the player's speed, `gap` the weather's. `on` the seconds it has been close and steady, `off` the seconds it has not since it held. */
export function followStep(f, front, v, gap, dt, cfg = CHAIN) {
  const i = f.held ? 1 : 0, ok = !!front && front.clear <= cfg.CLOSE[i] * soundGap(v, gap) && Math.abs(front.closing) <= cfg.STEADY[i];
  if (ok) { const on = f.on + dt; return { held: f.held || on >= cfg.AFTER - EPS, on, off: 0 }; }
  const off = f.off + dt;
  return f.held && off <= cfg.GRACE + EPS ? { ...f, off } : newFollow();
}

/* ------------------------------------------------------------------ the chain and the score */

export const newChain = () => ({ links: 0, mult: 1, lastAt: null, best: 1 });
export const multOf = (links, cfg = CHAIN) => Math.min(cfg.MULT_MAX, 1 + cfg.MULT_PER * links);
/* The chain a tick later: a quiet stretch (QUIET s since the last link) sends the links back to 0 first, then `links` new ones are added, the clock restarting at them. `hold`: s of this tick spent in a
   close, steady follow, which the quiet stretch does not count; `kept`, on the chain once there have been any, is their sum since the last link. */
export function chainStep(chain, links, t, cfg = CHAIN, hold = 0) {
  let { links: L, lastAt, best } = chain, kept = L > 0 ? (chain.kept ?? 0) + hold : 0;
  if (L > 0 && lastAt != null && t - lastAt - kept >= cfg.QUIET - EPS) { L = cfg.FLOOR ?? 0; lastAt = L ? t : null; kept = 0; }   // `FLOOR`: links it never falls under (stopplay.js, the thermos)
  if (links > 0) { L += links; lastAt = t; kept = 0; }
  const mult = multOf(L, cfg);
  return { links: L, mult, lastAt, best: Math.max(best, mult), ...(kept > 0 ? { kept } : {}) };
}
/* Whether the multiplier pays: for QUIET s from the last link, held or not. Kept longer than that by a follow, it waits for the next link; `payingMult` is what a metre counts for meanwhile. */
export const paysNow = (chain, t, cfg = CHAIN) => !(chain.kept > 0) || t - chain.lastAt < cfg.QUIET - EPS;
export const payingMult = (chain, t, cfg = CHAIN) => (paysNow(chain, t, cfg) ? chain.mult : 1);
/* The score after dm metres at multiplier mult. */
export const scoreStep = (score, dm, mult) => score + dm * mult;
/* The share of the quiet stretch left, 1 at a link down to 0 (the bar under the multiplier); 0 with no chain. */
export const quietLeft = (chain, t, cfg = CHAIN) => (chain.links > 0 && chain.lastAt != null ? Math.max(0, Math.min(1, 1 - (t - chain.lastAt - (chain.kept ?? 0)) / cfg.QUIET)) : 0);
/* What the HUDs draw of the follow: { held: the bar stands still, pays: the multiplier counts }. */
export const heldNow = (es, t, cfg = CHAIN) => ({ held: !!es.follow?.held && (es.chain?.links ?? 0) > 0, pays: es.chain ? paysNow(es.chain, t, cfg) : true });
/* The score as the pill shows it: points with a thousands separator. */
export const pointsText = (score) => String(Math.round(score)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const multText = (mult) => `x${mult.toFixed(1)}`;

/* ------------------------------------------------------------------ what enTick holds */

export const newChainState = () => ({ chain: newChain(), score: 0, track: { lane: newLaneTrack(), pass: newPassTrack(), dodge: newDodgeTrack() }, pop: null, chainLog: [] });

const live = (a) => !a.player && !a.shadow && !a.shadowOf && !a.parked && !a.offLane;
const bodyOf = (world, a) => { const p = poseOf(world, a); return { id: a.id, x: p.x, y: p.y, rot: p.rot, length: p.length, width: p.width, v: a.v ?? 0, crashT: a.crash?.t ?? null, hot: !!a.hot && !a.swim && !a.police && !a.flees }; };   // one who swims with the player (swim.js) lets them by: a pass, not a reckless driver SMOKED

/* ONE TICK of the chain, from the state the sim has just produced: `me` and `world` after the step, `inp` what was sent, `t0` the clock before it, `end` whether this tick ended the run (a tick of contact adds no link), `dm` the metres to score (the metres driven, or with pace, pace.js, those scaled). Reads
   and writes nothing but what it returns: { chain, score, track, pop, chainLog, moved } and, in a run made with `keep`, { follow }; `moved` is not state, enTick reads it and drops it. */
export function chainObserve(es, { me, world, inp, t0, end, dm }, cfg = CHAIN) {
  const base = newChainState(), st = { chain: es.chain ?? base.chain, score: es.score ?? 0, track: es.track ?? base.track, pop: es.pop ?? null, chainLog: es.chainLog ?? base.chainLog };
  const t = world.t;
  let links = 0, pop = st.pop, track = st.track, log = st.chainLog, moved = null;
  if (!end) {
    const ls = laneState(me, world), mine = bodyOf(world, me);
    const others = world.actors.filter(live).map((a) => bodyOf(world, a));
    const lane = { k: me.k ?? 0, base: ls.leg?.base ?? ls.id, exit: me.s > ls.path.clearAt, pos: ls.pos, accel: !!ls.accel };
    const lr = laneTrackStep(track.lane, { t0, t, signal: inp.signal ?? null, off: me.off ?? 0, lane, near: () => others.some((o) => Math.hypot(o.x - mine.x, o.y - mine.y) <= cfg.NEAR_TRAFFIC) }, cfg);
    const pr = passTrackStep(track.pass, mine, others, cfg);
    /* With reckless drivers (es.reckless, game/hothead.js) only: the wrecks got past. */
    const dr = es.reckless ? dodgeTrackStep(track.dodge ?? newDodgeTrack(), mine, others.filter((o) => o.crashT != null), t, cfg) : null;
    track = { lane: lr.tr, pass: pr.pt, ...(dr ? { dodge: dr.dt } : {}) }; moved = lr.moved;
    let word = null;
    const rank = { SIGNAL: 1, CLOSE: 2, "GREAT SIGNAL": 3, SMOKED: 4, DODGED: 5 };
    const add = (w) => { if (!word || rank[w] > rank[word]) word = w; };
    if (lr.change) {
      log = [...log, { t, kind: "lane", ...lr.change }];
      if (lr.change.links > 0) { links += lr.change.links; add(POP_WORDS[lr.change.tier]); }
    }
    for (const p of pr.passes) {
      const smoked = !!es.reckless && others.some((o) => o.id === p.id && o.hot && o.crashT == null);
      log = [...log, { t, kind: "pass", id: p.id, gap: p.gap, closing: p.closing, near: p.near, ...(smoked ? { smoked } : {}) }];
      if (p.near) { links += cfg.LINK_NEAR; add(POP_WORDS.near); }
      if (smoked) { links += cfg.LINK_SMOKED; add(POP_WORDS.smoked); }
    }
    if (dr?.dodged.length) { log = [...log, { t, kind: "dodge", ids: dr.dodged }]; links += cfg.LINK_DODGED; add(POP_WORDS.dodged); }
    if (word) pop = { word, t };
  }
  /* THE FOLLOW, only with a chain to keep. */
  const was = es.follow ?? newFollow(), dt = t - t0, follow = !es.keep ? null : st.chain.links > 0 && !end ? followStep(was, frontOf(world, me), me.v ?? 0, world.weather?.gap ?? 1, dt, cfg) : newFollow();
  if (follow?.held && !was.held && !links && !(pop && t - pop.t < cfg.POP_S)) pop = { word: POP_WORDS.held, t };
  const chain = chainStep(st.chain, links, t, cfg, follow?.held ? dt : 0);
  return { chain, score: scoreStep(st.score, dm, payingMult(chain, t, cfg)), track, pop, chainLog: log, moved, ...(follow ? { follow } : {}) };
}
