/* THE SAME THUMB ON ONE ROAD, for the checks that compare what is under the car (verify-sideroads.mjs 17 and 18, verify-tires.mjs): the player's car alone on side road `i` of lap `sd` at a held speed. The road can be `clear`, `worn` (tracks all over it),
   `loose` (none), `plowed` to the road, `deep-worn`, `deep` or `deep-plowed`, or with its lanes in sight under `rain`, `heavy` rain or the `slush` of snow on a highway, and the car on a set of `tires`. */
import { newEndless, enTick } from "../../src/game/endless.js";
import { CARS, DEFAULT_CAR } from "../../src/game/cars.js";
import { onTires } from "../../src/game/tires.js";
import { weatherOf } from "../../src/game/conditions.js";
import { layoutOf } from "../../src/game/sections.js";
import { poseOnGraph } from "../../src/sim/graph.js";
import { LANE } from "../../src/map/format.js";

const DT = 0.05, DRY = { clear: "clear", rain: "rain", heavy: "heavy", slush: "snow" };
/* A side road's way in: the node and route by which the loop's first lane for it gets there. */
const wayIn = (course, road) => { for (let k = 0; k < course.at.length; k++) for (const [route, p] of Object.entries(course.at[k]?.layout?.paths ?? {})) if (course.at[k].layout.legs[p.to].road === road) return { k, route, p }; return null; };
export const roadLike = (seeds, t) => { for (const sd of seeds) { const i = layoutOf(sd, { sides: true }).sides.findIndex(t); if (i >= 0) return { sd, i }; } return null; };
export function thumbOn({ sd, i }) {
  const road = `lanes-10${i}-0`;
  const rows = (p) => Array.from({ length: 40 }, () => Array.from({ length: 32 }, () => Float32Array.from({ length: 160 }, (_, c) => (c % 2 ? 1e9 : p))));
  /* a thumb that sees 0.2 s late and moves a quarter of the way a tick at most: from 1.6 m left of the lane's middle to 1.6 m right of it, and there; or off the screen. The same hand on every road and every set of tires */
  const drive = (kind, kmh, thumb = true, tires = null, { id = DEFAULT_CAR, slider = 0, hands = null } = {}) => {   // `id` another car, `hands(t)` a set steer in the thumb's place
    const car = CARS[id], V = kmh / 3.6, tracks = { [road]: rows(kind.endsWith("plowed") ? 2 : kind.endsWith("worn") ? 0.8 : 0) }, q = [];
    const only = (e) => ({ ...e, world: { ...e.world, target: 0, bare: DRY[kind] ? undefined : e.world.bare, deep: kind.startsWith("deep") ? [road] : undefined, tracks, actors: e.world.actors.filter((a) => a.player) }, ...(DRY[kind] ? { wx: weatherOf(DRY[kind]), sky: null } : {}) });
    let es = newEndless(sd, { sections: true, vary: true, sides: true, car: id, ...(tires ? { spec: onTires(car, tires) } : {}), cond: { time: "day", season: "winter", weather: "clear" } }); const f = wayIn(es.world.course, road), start = thumb ? -1.6 : 0;
    es = only({ ...es, me: { ...es.me, k: f.k, route: f.route, s: f.p.clearAt + 150 } });
    const lane = (e) => { const L = e.world.course.at[e.me.k].layout, p = L.paths[e.me.route], g = L.legs[e.me.s > p.clearAt ? p.to : p.from]; return (g.pos ?? g.lane) * LANE; };
    for (let t = 0; t < 6; t += DT) es = only(enTick({ ...es, slip: 0, me: { ...es.me, v: V, off: start, psi: 0 } }, { steer: 0, slider: 0, signal: null }));
    es = { ...es, slip: 0, me: { ...es.me, off: start, psi: 0 } }; const base = lane(es), out = []; let s = 0, slip = 0, tail = 0, nose = 0, pace = 0;
    for (let t = 0; t < 9 && !es.end; t += DT) {
      const me = es.me, C = es.world.course, h0 = poseOnGraph(C, me.k, me.route, me.s).rot ?? 0, h1 = poseOnGraph(C, me.k, me.route, me.s + 10).rot ?? h0, bend = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 10;
      q.push(me.off + lane(es) - base); const n = q.length, o = q[Math.max(0, n - 5)], vy = n > 6 ? (o - q[n - 7]) / (2 * DT) : 0, want = (bend * V * V + (Math.max(-1.6, Math.min(1.6, (1.6 - o) * 0.8)) - vy) * 1.1) / car.grip;
      s = Math.max(-0.7, Math.min(0.7, s + Math.max(-0.25, Math.min(0.25, want - s))));
      let lo = -1, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (0.5 * m + 0.5 * m * m * m < s) lo = m; else hi = m; }
      es = only(enTick({ ...es, me: { ...me, v: V } }, { steer: hands ? hands(t) : thumb ? lo : 0, slider, signal: null })); if (hands && t < 1 - DT) { tail = es.me.slip ?? 0; nose = es.me.psi; pace = es.me.v - V; } out.push(es.me.off + lane(es) - base); slip = Math.max(slip, Math.abs(es.slip ?? 0));
    }
    const late = out.slice(-60);
    return { end: es.end?.why, past: Math.max(0, ...out) - 1.6, rms: Math.sqrt(late.reduce((a, x) => a + (x - 1.6) ** 2, 0) / late.length), slip: slip * 57.3, tail: tail * 57.3, nose: nose * 57.3, pace: pace / DT, drift: Math.max(...out.slice(0, 100).map(Math.abs)) };
  };
  /* ...and through the whole road, from the exit to past its end, by the same late thumb held to `soft` of its quickness: { done, end } */
  drive.through = (tires, kmh, soft = 1) => {
    const car = CARS[DEFAULT_CAR], V = kmh / 3.6, only = (e) => ({ ...e, world: { ...e.world, target: 0, actors: e.world.actors.filter((a) => a.player) } }), q = [];
    let es = newEndless(sd, { sections: true, vary: true, sides: true, car: DEFAULT_CAR, ...(tires ? { spec: onTires(car, tires) } : {}), cond: { time: "day", season: "winter", weather: "clear" } }), s = 0, on = false, was = null; const f = wayIn(es.world.course, road), C = es.world.course;
    es = only({ ...es, me: { ...es.me, k: f.k, route: f.route, s: f.p.stopAt - 60, off: 0, v: V, psi: 0 } });
    for (let t = 0; t < 240 && !es.end; t += DT) {
      const me = es.me, L = C.at[me.k].layout, p = L.paths[me.route], g = L.legs[me.s > p.clearAt ? p.to : p.from], x = me.off + (g.road === road ? ((g.pos ?? g.lane ?? 0) - Math.round(((g.across ?? g.lanes) - 1) / 2)) * LANE : 0);
      if (g.road === road) on = true; else if (on) return { done: true };
      if (g.road !== was) q.length = 0; was = g.road; q.push(x);
      const n = q.length, o = q[Math.max(0, n - 5)], vy = n > 6 ? (o - q[n - 7]) / (2 * DT) : 0, h0 = poseOnGraph(C, me.k, me.route, me.s + V * 0.3).rot ?? 0, h1 = poseOnGraph(C, me.k, me.route, me.s + V * 0.3 + 10).rot ?? h0, bend = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 10;
      const want = (bend * V * V + (Math.max(-1.6 * soft, Math.min(1.6 * soft, -o * 0.8 * soft * soft)) - vy) * 1.1 * soft) / car.grip;
      s = Math.max(-0.8, Math.min(0.8, s + Math.max(-0.25, Math.min(0.25, want - s))));
      let lo = -1, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (0.5 * m + 0.5 * m * m * m < s) lo = m; else hi = m; }
      es = only(enTick({ ...es, me: { ...me, v: V } }, { steer: lo, slider: 0, signal: null }));
    }
    return { done: false, end: es.end?.why ?? "time" };
  };
  return drive;
}
