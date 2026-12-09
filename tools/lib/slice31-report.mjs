/* SLICE 31 REPORT (measured, nothing asserted): `node tools/lib/slice31-report.mjs`
   1. NEAR MISSES: a minute and the share of passes at each gap, for the reference swimmer (no car, the usual ten seeds) and the Fastback pinned at 90% of its top.
   2. THE CHAIN OF A SIGNALLING SWIMMER against the same swimmer with the signal stripped: Fastback pinned at 90%, 4 seeds x 120 s, links a minute and the time-average multiplier.
   [M] when run; [instrument] the pinned run is runPinned's, with chainObserve called each tick and no contact judged. */
import { newEndless, enTick } from "../../src/game/endless.js";
import { CARS, inputsOf } from "../../src/game/cars.js";
import { chainObserve } from "../../src/game/chain.js";
import { swimmer } from "./endless-drive.mjs";
import { ASSIST_LOW } from "../../src/game/highway.js";
import { DT, step } from "../../src/sim/crossing.js";
import { stepDriver, withDriver } from "../../src/sim/drive.js";

globalThis.window = globalThis.window ?? { location: { hash: "", href: "http://localhost/", search: "" }, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
const store = new Map();
globalThis.window.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.localStorage = globalThis.window.localStorage;

const FAST = CARS.fastback;
const pct = (n, d) => (d ? `${((100 * n) / d).toFixed(0)}%` : "n/a");

function pinnedRun(seed, secs, { strip = false } = {}) {
  let es = newEndless(seed, { car: "fastback" });
  const pol = swimmer({ car: FAST, aimOfTop: 0.9, follow: false });
  let multSum = 0, n = 0;
  for (let i = 0; i < secs / DT; i++) {
    let inp = pol(es);
    if (strip) inp = { ...inp, signal: null };
    let me = stepDriver({ ...es.me, signal: inp.signal ?? null }, { steer: inp.steer, slider: inp.slider, assist: ASSIST_LOW, ...inputsOf(FAST, es.me.v ?? 0) }, es.world, DT);
    me = { ...me, v: 0.9 * FAST.top };
    const world = step(withDriver(es.world, me));
    const ch = chainObserve(es, { me, world, inp, t0: es.world.t, end: false, dm: me.v * DT });
    es = { ...es, me, world, ...ch };
    multSum += es.chain.mult; n++;
  }
  return { es, avgMult: multSum / n, secs };
}

function swimRun(seed, maxS) {
  let es = newEndless(seed);
  const pol = swimmer();
  for (let i = 0; i < maxS / DT && !es.end; i++) es = enTick(es, pol(es));
  return { es, secs: es.world.t - es.t0 };
}

const passesOf = (es) => es.chainLog.filter((e) => e.kind === "pass");
function nearReport(label, runs) {
  const passes = runs.flatMap((r) => passesOf(r.es)), secs = runs.reduce((s, r) => s + r.secs, 0);
  const clear = passes.filter((p) => p.gap > 0);
  const near = passes.filter((p) => p.near);
  const at = (g) => clear.filter((p) => p.gap <= g).length;
  console.log(`  ${label}: ${runs.length} runs, ${(secs / 60).toFixed(1)} min, ${passes.length} passes (${clear.length} clear of overlap), near misses ${near.length} = ${(near.length / (secs / 60)).toFixed(2)} a minute`);
  console.log(`      share of clear passes at gap <= 0.6 m ${pct(at(0.6), clear.length)}, <= 1.0 m ${pct(at(1.0), clear.length)}, <= 1.4 m ${pct(at(1.4), clear.length)}; of the near misses, gap in (0, 1.0] m and closing >= 15 km/h by definition; passes at gap <= 1.0 m with any closing: ${at(1.0)}`);
  console.log(`      FLAG: ${at(1.0) / Math.max(1, clear.length) > 1 / 3 ? "1.0 m counts MORE than a third of passes" : "1.0 m counts under a third of passes"}  [M, this run]`);
}

console.log("1. NEAR MISSES");
const seeds10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
nearReport("the reference swimmer (car null), 10 seeds, up to 300 s", seeds10.map((s) => swimRun(s, 300)));
nearReport("the Fastback pinned at 90%, 4 seeds x 120 s", [1, 2, 3, 4].map((s) => pinnedRun(s, 120)));

console.log("\n2. A SIGNALLING SWIMMER AGAINST THE SAME WITH THE SIGNAL STRIPPED (Fastback pinned at 90%, 4 seeds x 120 s)");
for (const [label, strip] of [["signalling", false], ["signal stripped", true]]) {
  const runs = [1, 2, 3, 4].map((s) => pinnedRun(s, 120, { strip }));
  const laneEv = runs.flatMap((r) => r.es.chainLog.filter((e) => e.kind === "lane"));
  const fromLanes = laneEv.reduce((n, e) => n + e.links, 0), fromPass = passesOf({ chainLog: runs.flatMap((r) => r.es.chainLog) }).filter((p) => p.near).length * 1;
  const mins = runs.reduce((s, r) => s + r.secs, 0) / 60;
  console.log(`  ${label}: lane changes ${laneEv.length}, links from lane changes ${fromLanes} (${(fromLanes / mins).toFixed(1)} a minute), near-miss links ${fromPass}, total ${(fromLanes + fromPass)} = ${((fromLanes + fromPass) / mins).toFixed(1)} a minute, average multiplier ${(runs.reduce((s, r) => s + r.avgMult, 0) / runs.length).toFixed(2)}, best multiplier ${Math.max(...runs.map((r) => r.es.chain.best)).toFixed(1)}  [M, this run]`);
}
