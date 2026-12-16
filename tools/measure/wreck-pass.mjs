/* A probe (Jay, 16 December: "upon a crash can we have traffic try to navigate around the wreck? Currently they will try braking but
   not changing lanes even when traffic has slowed and they easily could"). Real Endless play, crashed the two ways crash-view.mjs
   crashes (`flat` and `weave`), then hands off for WATCH_S. Each traffic car that comes within NEAR m behind the crash (along the road
   at the crash, any lane) is followed to the end: PASSED (got PAST m beyond it without crashing), CRASHED (a new crash of its own),
   STOPPED (still behind it at the end, under 1 m/s), or on its way. Also: lane changes begun by those cars while within NEAR, and the
   traffic's new crashes within VIEW m of the player's car (crash-view's pileup count). Reports; asserts nothing.
   Usage: node tools/measure/wreck-pass.mjs [seeds] [wave] */
import { newEndless, enTick } from "../../src/game/endless.js";
import { HANDS_OFF } from "../../src/game/watch.js";
import { DT, poseOf } from "../../src/sim/crossing.js";
import { swimmer } from "../lib/endless-drive.mjs";
const seeds = Number(process.argv[2] ?? 8), wave = Number(process.argv[3] ?? 1), WATCH_S = Number(process.env.WATCH ?? 20), VIEW = 60, NEAR = 80, PAST = 15;
const sections = process.env.SECTIONS === "1";
const rows = [];
const tot = { runs: 0, near: 0, passed: 0, crashed: 0, stopped: 0, moving: 0, lcs: 0, pile: 0, pileRuns: 0 };
for (const how of ["flat", "weave"]) for (let seed = 1; seed <= seeds; seed++) {
  let es = newEndless(seed, { wave, ...(sections ? { sections: true } : {}) });
  const pol = how === "flat" ? swimmer({ flatOut: true }) : swimmer({ follow: false, aimOfTop: 1 });
  for (let n = 0; !es.end && n < 180 / DT; n++) es = enTick(es, pol(es));
  if (es.end?.why !== "contact") { rows.push({ how, seed, end: es.end?.why ?? "none" }); continue; }
  tot.runs++;
  const pl = es.world.actors.find((a) => a.player), at = poseOf(es.world, pl), h = (pl.slide?.h0 ?? at.rot) * Math.PI / 180;
  const along = (p) => (p.x - at.x) * Math.cos(h) + (p.y - at.y) * Math.sin(h);
  const across = (p) => -(p.x - at.x) * Math.sin(h) + (p.y - at.y) * Math.cos(h);
  /* the crash's far end: the furthest wreck along, now and as they slide */
  const front = (w) => Math.max(0, ...w.actors.filter((a) => a.crash || a.player).map((a) => along(poseOf(w, a))).filter((d) => Math.abs(d) < 120));
  const seen = new Set((es.world.crashes ?? []).map((c) => `${c.t}|${c.a}|${c.b}`));
  const watch = new Map();   // id -> { passed, crashed, lcs }
  let pile = 0;
  const t0 = es.world.t;
  for (let i = 0; i < WATCH_S / DT; i++) {
    es = enTick(es, HANDS_OFF);
    const w = es.world, f = front(w);
    for (const a of w.actors) {
      if (a.player || a.parked || a.shadow || a.offLane) continue;
      const p = poseOf(w, a), d = along(p);
      if (Math.abs(across(p)) > 15) continue;   // the other carriageway or a ramp far off
      let r = watch.get(a.id);
      if (!r && !a.crash && d < 0 && d > -NEAR) { r = { passed: false, crashed: false, lcs: 0, lc: a.lc }; watch.set(a.id, r); }
      if (!r) continue;
      if (a.crash && !r.passed) r.crashed = true;
      if (!r.crashed && d > f + PAST) r.passed = true;
      if (a.lc && a.lc !== r.lc && !r.passed && !r.crashed) r.lcs++;
      r.lc = a.lc; r.v = a.v ?? 0; r.d = d; r.gone = false;
    }
    const me = poseOf(w, w.actors.find((a) => a.player));
    for (const c of w.crashes ?? []) {
      const k = `${c.t}|${c.a}|${c.b}`; if (seen.has(k)) continue; seen.add(k);
      if (Math.hypot(c.at.x - me.x, c.at.y - me.y) <= VIEW) pile++;
    }
  }
  const ids = new Set(es.world.actors.map((a) => a.id));
  let passed = 0, crashed = 0, stopped = 0, moving = 0, lcs = 0;
  for (const [id, r] of watch) {
    lcs += r.lcs;
    if (r.passed) passed++; else if (r.crashed) crashed++; else if (ids.has(id) && r.v < 1) stopped++; else moving++;
  }
  Object.assign(tot, { near: tot.near + watch.size, passed: tot.passed + passed, crashed: tot.crashed + crashed, stopped: tot.stopped + stopped, moving: tot.moving + moving, lcs: tot.lcs + lcs, pile: tot.pile + pile, pileRuns: tot.pileRuns + (pile ? 1 : 0) });
  rows.push({ how, seed, at: Math.round(t0), near: watch.size, passed, crashed, stopped, moving, lcs, pile });
}
console.table(rows);
console.log(`runs ${tot.runs}: cars that came up behind ${tot.near}: passed ${tot.passed}, crashed ${tot.crashed}, stopped ${tot.stopped}, still moving ${tot.moving}; lane changes begun near it ${tot.lcs}; new crashes in view ${tot.pile} (on ${tot.pileRuns} runs)`);
