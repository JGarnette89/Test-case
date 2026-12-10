/* SLICE 33 AMENDMENT 2 PROBE (10 December): part 4's measurements. Where the boxes are on Endless's road, how long a car is in one at 60% and 100% of top, and why a held finger leaves the road there.
   Run: node tools/lib/slice33b-probe.mjs [boxes|hold] */
import { newEndless, enTick, onPaved } from "../../src/game/endless.js";
import { CARS, CAR_IDS } from "../../src/game/cars.js";
import { DT } from "../../src/sim/crossing.js";
const live = (a) => a.kind !== "parked" && !a.parked;
const emptied = (es) => ({ ...es, world: { ...es.world, target: 0, actors: es.world.actors.filter((a) => !live(a)) } });
const pathOf = (es) => es.world.course.at[es.me.k ?? 0]?.layout?.paths?.[es.me.route];
const mode = process.argv[2] ?? "boxes";
if (mode === "boxes") {
  const agg = { 0.6: [], 1: [] };
  for (const id of CAR_IDS) for (const f of [0.6, 1.0]) {
    let es = emptied(newEndless(2, { car: id })); const V = f * CARS[id].top; es = { ...es, me: { ...es.me, v: V } };
    let inb = false, t0 = 0, dist0 = 0; const boxes = [];
    for (let i = 0; i < Math.round(120 / DT); i++) {
      es = enTick({ ...es, end: null }, { steer: 0, slider: 0 }); es = { ...es, me: { ...es.me, v: V } };
      const p = pathOf(es), b = p && es.me.s >= p.stopAt && es.me.s <= p.clearAt;
      if (b && !inb) { t0 = i * DT; inb = { k: es.me.k, route: es.me.route, from: p.from, to: p.to, intent: p.intent, len: +(p.clearAt - p.stopAt).toFixed(1), at: +es.me.s.toFixed(0) }; }
      if (!b && inb) { boxes.push({ ...inb, t0: +t0.toFixed(1), dur: +(i * DT - t0).toFixed(2) }); inb = false; }
    }
    agg[f].push(...boxes.map((b) => ({ ...b, id })));
    if (id === "hatch" || id === "aero") console.log(id, f, "boxes in 120 s:", boxes.length, JSON.stringify(boxes.slice(0, 3)));
  }
  for (const f of [0.6, 1]) { const b = agg[f], d = b.map((x) => x.dur); console.log(`at ${f * 100}% of top: ${b.length} box crossings over 15 cars x 120 s; seconds in a box ${Math.min(...d)} to ${Math.max(...d)}; box lengths ${[...new Set(b.map((x) => x.len))].join(", ")} m; all intents: ${[...new Set(b.map((x) => x.intent))].join(",")}; from-lane == to-lane in ${b.filter((x) => x.from.split("#")[1] === x.to.split("#")[1]).length} of ${b.length}`); }
}
if (mode === "hold") {
  for (const id of CAR_IDS) for (const f of [0.6, 1.0]) for (const dir of [-1, 1]) {
    let es = emptied(newEndless(2, { car: id })); const V = f * CARS[id].top; es = { ...es, me: { ...es.me, v: V, ...(dir > 0 ? { off: -7.2 } : {}) } };
    let first = null, boxT = null, offT = null, maxOff = 0, lanesAtBox = null;
    for (let i = 0; i < Math.round(6 / DT); i++) {
      es = enTick({ ...es, end: null }, { steer: dir, slider: 0 }); es = { ...es, me: { ...es.me, v: V } };
      const p = pathOf(es), b = p && es.me.s >= p.stopAt && es.me.s <= p.clearAt;
      if (b && boxT == null) { boxT = +(i * DT).toFixed(2); const L = es.world.course.at[es.me.k ?? 0].layout; lanesAtBox = { intent: p.intent, from: [L.legs[p.from].pos ?? L.legs[p.from].lane, L.legs[p.from].across ?? L.legs[p.from].lanes], to: [L.legs[p.to].pos ?? L.legs[p.to].lane, L.legs[p.to].across ?? L.legs[p.to].lanes], offIn: +es.me.off.toFixed(2), vyIn: +(es.me.v * Math.sin(es.me.psi)).toFixed(2) }; }
      if (b) maxOff = Math.max(maxOff, Math.abs(es.me.off));
      if (!onPaved(es.world, es.me) && offT == null) { offT = +(i * DT).toFixed(2); first = { off: +es.me.off.toFixed(2), s: +es.me.s.toFixed(1), inBox: !!b, past: pathOf(es) ? +(es.me.s - pathOf(es).clearAt).toFixed(1) : null }; }
    }
    console.log(JSON.stringify({ id, f, dir, boxT, offT, first, maxOffInBox: +maxOff.toFixed(2), lanesAtBox }));
  }
}
