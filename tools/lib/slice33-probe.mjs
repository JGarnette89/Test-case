/* SLICE 33 PROBE (9 December): the measurement behind the slice. A two-lane move left at 60% and 100% of each car's top, on Endless's own tick (road emptied, speed pinned), three ways. Run: node tools/lib/slice33-probe.mjs [car,car] */
import { newEndless, enTick, onPaved } from "../../src/game/endless.js";
import { CARS, CAR_IDS } from "../../src/game/cars.js";
import { DT } from "../../src/sim/crossing.js";
import { LANE } from "../../src/map/format.js";
const live = (a) => a.kind !== "parked" && !a.parked;
const emptied = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => !live(a)) } });
const legOf = (es) => { const me = es.me, L = es.world.course.at[me.k ?? 0]?.layout, p = L?.paths?.[me.route]; if (!p) return null; return L.legs[me.s > p.clearAt ? p.to : p.from]; };
/* off relative to the leftmost lane's centre, negative = further left */
const fromLeftLane = (es) => { const leg = legOf(es); const mine = leg?.pos ?? leg?.lane ?? 0; return (es.me.off ?? 0) + mine * LANE; };
function run(id, frac, policy, seed = 2) {
  let es = emptied(newEndless(seed, { car: id }));
  const v = frac * CARS[id].top;
  // settle in the right lane: find it
  es = { ...es, me: { ...es.me, v } };
  const y0 = fromLeftLane(es);
  let peak = Infinity, left = false, t = 0, phase = 0, st = {};
  for (let i = 0; i < Math.round(14 / DT); i++) {
    const steer = policy(es, t, y0, st);
    es = enTick({ ...es, end: null }, { steer, slider: 0 });
    es = { ...es, me: { ...es.me, v } }; t += DT;
    const y = fromLeftLane(es); peak = Math.min(peak, y);
    if (!onPaved(es.world, es.me)) left = true;
  }
  return { y0, peak, left, end: fromLeftLane(es) };
}
/* P1: full left; counter-steer full right once the car is half way (plus a 0.25 s late reaction), until the sideways motion stops; then hands off. */
const lateCounter = (lag) => (es, t, y0, st) => {
  const y = fromLeftLane(es), vy = (st.py ?? y) - y; st.py = y;
  if (st.ph == null) st.ph = 0;
  if (st.ph === 0) { if (y <= y0 / 2 && st.at == null) st.at = t; if (st.at != null && t >= st.at + lag) st.ph = 1; return -1; }
  if (st.ph === 1) { if (vy <= 0 && t > st.at + lag + 0.1) { st.ph = 2; return 0; } return 1; }
  return 0;
};
/* P3: full left until the car's centre reaches the far lane's centre, then let go. */
const letGo = (es, t, y0, st) => { if (st.done) return 0; if (fromLeftLane(es) <= 0) { st.done = 1; return 0; } return -1; };
/* P4: full left until the nose has turned `deg`, then let go. */
const noseCue = (deg) => (es, t, y0, st) => { if (st.done) return 0; if (Math.abs(es.me.psi) >= deg * Math.PI / 180) { st.done = 1; return 0; } return -1; };
const pick = process.argv[2] ? process.argv[2].split(",") : CAR_IDS;
console.log("car frac | y0 | lateCounter0.25 peak/off | letGo peak/off | nose6 peak/off  (peak: metres past the far-left lane centre, + = beyond it)");
for (const id of pick) for (const f of [0.6, 1.0]) {
  const a = run(id, f, lateCounter(0.25)), b = run(id, f, letGo), c = run(id, f, noseCue(6));
  const P = (r) => `${(-r.peak).toFixed(2)}${r.left ? " OFF" : ""}`;
  console.log(`${id.padEnd(12)} ${(f * CARS[id].topKmh).toFixed(0).padStart(4)} km/h | ${a.y0.toFixed(1)} | ${P(a)} | ${P(b)} | ${P(c)}`);
}
