/* A FAST HAND (measure/climb-met.mjs, verify-climb): threads the traffic as hard as its car allows, where endless-drive.mjs's swimmer drives like a sound driver and does about 120 km/h in any car. It picks the lane with the most
   road ahead, crosses to it in T s, brakes for what it can not get round, and holds `aim` of its car's top. It reads only where the cars are now and how fast they go. Not how a player thinks; about how fast a good one gets through. */
import { laneState, ASSIST_LOW } from "../../src/game/highway.js";
import { yawRateFor, sliderFor } from "../../src/sim/player.js";
import { inputsOf } from "../../src/game/cars.js";
import { poseOnGraph } from "../../src/sim/graph.js";
import { relOf } from "../../src/game/hothead.js";
import { DT } from "../../src/sim/crossing.js";
import { LANE } from "../../src/map/format.js";
const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
const turnAt = (es, a, b) => { const h = (d) => poseOnGraph(es.world.course, es.me.k ?? 0, es.me.route, es.me.s + d).rot ?? 0; return ((((h(b) - h(a) + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / (b - a); };
export function threader(car, { aim = 1, T = 1.3, brake = 0.55, nerve = 1, pace = null, wake = false, goal = null } = {}) {
  let plan = null, ei = 0, quiet = 0;
  return (es) => {
    const { me, world } = es, v = me.v ?? 0, most = Math.min(aim * car.top, pace?.(es) ?? Infinity), lane = laneState(me, world), t = world.t, k = turnAt(es, 0, 60), pl = world.actors.find((a) => a.player);
    const cars = []; for (const a of world.actors) { if (a.player || a.shadow) continue; const r = relOf(world, pl, a); if (r.along > -60 && r.along < 400) cars.push({ x: r.across - (k * r.along * r.along) / 2 + (me.off ?? 0), y: r.along, v: a.crash ? 0 : a.v ?? 0, l: a.kind === "truck" ? 10 : 5, a }); }
    const inLane = (d) => cars.filter((c) => Math.abs(c.x - d * LANE) < 2.3);
    const room = (d) => { let best = { y: 400, v: car.top }; for (const c of inLane(d)) if (c.y > 0 && c.y < best.y) best = { y: c.y - c.l, v: c.v }; return best; };
    /* how fast this lane lets the car go: the speed from which it can still slow to the one ahead, at `brake` of the car's own */
    const b = brake * car.brake, okV = (g) => Math.sqrt(Math.max(0, g.v * g.v + 2 * b * Math.max(0, g.y - (6 + 0.25 * v) / nerve)));
    if (plan && (lane.pos !== plan.pos0)) plan.crossed = true;
    if (plan && t - plan.t0 > T) { plan = null; quiet = t + 0.25; }
    const tow = wake ? cars.filter((c) => c.a.climb && !c.a.crash && c.y > 8 && c.y < 160).sort((p, q) => p.y - q.y)[0] : null, toward = tow ? Math.round(tow.x / LANE) : 0;   // `wake`: goes where the racer ahead goes, down the lane the traffic has just cleared for them
    /* `goal` (es) -> lanes to move, or null to drive as usual: somebody who means to be in a lane whatever it is worth (blocker). They leave a car beside them room, and no more. */
    const go = goal?.(es, lane); if (go != null) { if (!plan && t > quiet && go !== 0 && lane.pos + Math.sign(go) >= 0 && lane.pos + Math.sign(go) < lane.lanes && inLane(Math.sign(go)).every((c) => Math.abs(c.y) > c.l + 1.5)) plan = { dir: Math.sign(go), t0: t, pos0: lane.pos }; }
    else if (!plan && t > quiet) {
      const score = (d) => { const g = room(d); return Math.min(aim * car.top, okV(g)) + 0.02 * Math.min(g.y, 400) + (tow && Math.sign(d) === Math.sign(toward) && d !== 0 ? 6 : 0); };
      const here = score(0), clear = (d) => inLane(d).every((c) => (c.y > 0 ? c.y - c.l > 4 + Math.max(0, v - c.v) * T * 0.8 : -c.y - c.l > 3 + Math.max(0, c.v - v) * T));
      let best = null;
      for (const d of [-1, 1]) { if (lane.pos + d < 0 || lane.pos + d >= lane.lanes || !clear(d)) continue; let s = score(d); const e = d * 2; if (lane.pos + e >= 0 && lane.pos + e < lane.lanes) s = Math.max(s, score(e) - 4); if (s > here + 1.5 && (!best || s > best.s)) best = { d, s }; }
      if (best) plan = { dir: best.d, t0: t, pos0: lane.pos };
    }
    let lat = 0; if (plan) lat = plan.dir * LANE * (smooth((t - plan.t0) / T) - (plan.crossed ? 1 : 0));
    const g0 = room(0), g1 = plan ? room(plan.crossed ? 0 : plan.dir) : g0, late = plan && t - plan.t0 > 0.45 * T, want = Math.min(most, late ? okV(g1) : Math.min(okV(g0), okV(g1)));
    const a = Math.max(-0.9 * car.brake, (want - v) * 2);
    const wmax = Math.max(0.02, yawRateFor(1, Math.max(v, 5), car.grip)), WN = 1.7, Z = 0.95, kd = (2 * Z * WN) / wmax, kp = (WN * WN) / (wmax * Math.max(v, 5)), kappa = turnAt(es, 0, 15), err = (me.off ?? 0) - lat;
    ei = Math.max(-2, Math.min(2, ei + err * DT));
    const st = Math.max(-1, Math.min(1, (kappa * Math.max(v, 5)) / wmax - err * kp - ei * kp * 0.3 - ((me.psi ?? 0) - (es.slip ?? 0)) * kd));
    let s = st; for (let i = 0; i < 6; i++) s -= (0.5 * s + 0.5 * s * s * s - st) / (0.5 + 1.5 * s * s);   // undo the game's own steering curve (endless.js shapeSteer)
    const slider = a < 0 && v > want + 1 ? Math.max(-1, a / car.brake) : sliderFor(a, v, me.grade ?? 0, inputsOf(car, v).power, car.drag);
    return { steer: Math.max(-1, Math.min(1, s)), slider, signal: null };
  };
}
/* `pace` for one who wants company (game/climb.js): eases off to stay by the nearest racer until the race is on, then holds nothing back. */
export const withRacers = (groups = null) => (es) => {
  if (!es.climb || es.climb.now) return Infinity;
  const pl = es.world.actors.find((a) => a.player); let best = null;
  for (const a of es.world.actors) if (a.climb && !a.crash && !a.climb.raced && (!groups || groups.includes(a.climb.g))) { const r = relOf(es.world, pl, a); if (Math.abs(r.along) < 150 && r.turn < 60 && (!best || Math.abs(r.along) < Math.abs(best.along))) best = { along: r.along, v: a.v ?? 0 }; }
  return best ? Math.max(15, best.v + 0.35 * (best.along - 10)) : Infinity;
};
/* A BLOCKER (Jay, 29 December: "I was able to keep a green car behind me by just blocking it"): with a race on and the racer behind, goes to whichever lane they are in or making for, `react` s after they do, and holds them there. */
export const blocking = ({ react = 0.35 } = {}) => {
  const seen = [];
  return (es) => {
    const now = es.climb?.now, pl = es.world.actors.find((a) => a.player), a = now && es.world.actors.find((x) => x.id === now.id);
    if (!a || a.crash) { seen.length = 0; return null; }
    const r = relOf(es.world, pl, a);
    if (r.along > -4 || r.along < -90 || r.turn > 40) { seen.length = 0; return null; }
    const was = seen.length ? seen[seen.length - 1] : null, vx = was ? (r.across + (es.me.off ?? 0) - was.x) / Math.max(DT, es.world.t - was.t) : 0;
    seen.push({ t: es.world.t, x: r.across + (es.me.off ?? 0), vx }); while (seen.length > 1 && seen[1].t <= es.world.t - react) seen.shift();
    return Math.round((seen[0].x + 0.5 * Math.max(-4, Math.min(4, seen[0].vx))) / LANE);
  };
};
