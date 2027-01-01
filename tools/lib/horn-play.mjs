/* A HONK PLAYED TWICE (measure/horn-clear.mjs, verify-makeway.mjs): the game's own run (side-start.mjs OPTS, the low camera), driven by the swimmer; every EVERY s with a car ahead in the lane within `reach`, the moment is
   played twice for `watch` s by a player who stays in the lane and follows: once with no honk (A), once with one (B). Each reads the honked driver: `clear`, when all but the last 1.7 m of a lane change is done (s), or null;
   `vUp`, the most they gained in 3 s (m/s); `own`, `spun`, `other`, `me`: a crash of theirs, one of those with nobody, others', the player's; `hard`, the others who braked over 5 m/s^2; `panic` and the lanes there were for it;
   `open`, the clear road ahead of the player at 5 s. */
import { newEndless, enTick, withLowCam, hornTargetOf } from "../../src/game/endless.js";
import { OPTS } from "./side-start.mjs";
import { swimmer } from "./endless-drive.mjs";
import { CARS } from "../../src/game/cars.js";
import { nervesOf } from "../../src/sim/makeway.js";
import { lateralOf } from "../../src/sim/lanechange.js";
import { DT } from "../../src/sim/crossing.js";

export const EVERY = 5, WATCH = 10, CAR = "wingedhatch";
const lanesOf = (es, a) => { const L = es.world.course.at[a.k ?? 0].layout, p = L.paths[a.route], leg = L.legs[a.s > p.clearAt ? p.to : p.from]; return leg.across ?? leg.lanes; };
const play = (es0, id, honk, bot, watch) => {
  const t0 = es0.world.t, pol = bot(() => 0), seen = new Set((es0.world.crashes ?? []).map((c) => `${c.t}|${c.a}|${c.b}`)), hard = new Set(), out = { clear: null, own: false, other: 0, me: false, lcs: 0, open: 0, vUp: 0 };
  let es = es0, lc = null; const v0 = es0.world.actors.find((a) => a.id === id).v;
  for (let i = 0; i < watch / DT && !es.end; i++) {
    const inp = pol(es); es = enTick(es, i === 0 && honk ? { ...inp, horn: true } : inp);
    const T = es.world.t - t0, a = es.world.actors.find((x) => x.id === id);
    if (a && !a.crash) { if (T <= 3) out.vUp = Math.max(out.vUp, a.v - v0); if (a.lc && !a.lc.abort && a.lc.at >= t0 - 1e-6) { if (lc !== a.lc.at) { lc = a.lc.at; out.lcs++; if (a.lc.panic) { out.panic = true; out.panicLanes = lanesOf(es, a); } } if (out.clear == null && Math.abs(lateralOf(a.lc, es.world.t)) <= 1.7) out.clear = T; } }
    if (Math.abs(T - 5) < DT / 2) out.open = hornTargetOf(es.world, es.me)?.clear ?? 80;
    for (const c of es.world.actors) if (c.id !== id && !c.player && !c.crash && (c.a ?? 0) < -5) hard.add(c.id);
    for (const c of es.world.crashes ?? []) { const k = `${c.t}|${c.a}|${c.b}`; if (seen.has(k)) continue; seen.add(k); if (c.b === "road" && c.a === id) out.spun = true; if (c.a === "player" || c.b === "player") out.me = true; else if (c.a === id || c.b === id) out.own = true; else out.other++; }
  }
  if (es.end && !out.me) out.left = es.end.why;
  return { ...out, hard: [...hard], T: es.world.t - t0 };
};
export function hornForks({ seeds, wave = 1, kmh = 140, reach = 80, run = 90, watch = WATCH, opts = {} }) {
  const bot = (dir) => swimmer({ car: { ...CARS[CAR], top: kmh / 3.6 }, aimOfTop: 1, ...(dir ? { dir } : {}) }), forks = [];
  for (const seed of seeds) {
    let es = withLowCam(newEndless(seed, { ...OPTS, car: CAR, race: false, police: false, wave, ...opts })), next = 8;
    const pol = bot();
    for (let i = 0; i < run / DT && !es.end; i++) {
      const t = es.world.t - es.t0, tg = t >= next ? hornTargetOf(es.world, es.me) : null, a = tg && tg.clear <= reach ? es.world.actors.find((x) => x.id === tg.id) : null;
      if (a && !a.crash && !a.lc && !a.hot) { forks.push({ seed, t: +t.toFixed(1), gap: tg.clear, kind: a.kind ?? "car", s: nervesOf(a.ratings), lanes: lanesOf(es, es.me), A: play(es, a.id, false, bot, watch), B: play(es, a.id, true, bot, watch) }); next = t + EVERY; }
      es = enTick(es, pol(es));
    }
  }
  return forks;
}
