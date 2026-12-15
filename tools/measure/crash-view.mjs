/* A probe (wreck.js; Jay, 15 December: "any impact sends the other vehicle absolutely flying away ... the chances of a pileup are almost 0").
   Real Endless play, two ways to crash: `flat` (pedal down, no lane change: a rear-end) and `weave` (the swimmer, not following, at its
   aim speed: rear-ends and side-swipes while changing lanes). Then hands off for WATCH_S. Reported per run: the hit car's speed right
   after the hit and its peak, how far it went, how far it ended from the player's car, and the traffic's new crashes within VIEW m of the
   player's car (what the watch camera shows) in the first 5 and 10 s. Reports; asserts nothing.
   Usage: node tools/measure/crash-view.mjs [seeds] [wave] */
import { newEndless, enTick } from "../../src/game/endless.js";
import { HANDS_OFF } from "../../src/game/watch.js";
import { DT, poseOf } from "../../src/sim/crossing.js";
import { swimmer } from "../lib/endless-drive.mjs";
const seeds = Number(process.argv[2] ?? 8), wave = Number(process.argv[3] ?? 1), WATCH_S = Number(process.env.WATCH ?? 20), VIEW = 60;
const rows = [];
const tot = { runs: 0, in5: 0, inAll: 0, any5: 0, anyAll: 0 };
for (const how of ["flat", "weave"]) for (let seed = 1; seed <= seeds; seed++) {
  let es = newEndless(seed, { wave });
  const pol = how === "flat" ? swimmer({ flatOut: true }) : swimmer({ follow: false, aimOfTop: 1 });
  for (let n = 0; !es.end && n < 180 / DT; n++) es = enTick(es, pol(es));
  if (es.end?.why !== "contact") { rows.push({ how, seed, end: es.end?.why ?? "none" }); continue; }
  tot.runs++;
  const t0 = es.world.t, hit = (es.world.crashes ?? []).filter((c) => c.a === "player" || c.b === "player").at(-1);
  const id = hit && (hit.a === "player" ? hit.b : hit.a);
  const pAt = (es) => poseOf(es.world, es.world.actors.find((a) => a.player));
  const hAt = (es) => { const a = es.world.actors.find((x) => x.id === id); return a ? poseOf(es.world, a) : null; };
  const h0 = hAt(es), vMe = es.me.v;
  let peak = 0, v1 = null, in5 = 0, inAll = 0;
  const seen = new Set((es.world.crashes ?? []).map((c) => `${c.t}|${c.a}|${c.b}`));
  for (let i = 0; i < WATCH_S / DT; i++) {
    es = enTick(es, HANDS_OFF);
    const a = es.world.actors.find((x) => x.id === id), sp = a?.slide ? Math.hypot(a.slide.vx, a.slide.vy) : 0;
    if (v1 == null && a?.slide) v1 = sp;
    peak = Math.max(peak, sp);
    const me = pAt(es);
    for (const c of es.world.crashes ?? []) {
      const k = `${c.t}|${c.a}|${c.b}`; if (seen.has(k)) continue; seen.add(k);
      if (Math.hypot(c.at.x - me.x, c.at.y - me.y) <= VIEW) { inAll++; if (es.world.t - t0 <= 5) in5++; }
    }
  }
  const h1 = hAt(es), me = pAt(es);
  tot.in5 += in5; tot.inAll += inAll; if (in5) tot.any5++; if (inAll) tot.anyAll++;
  rows.push({ how, seed, at: Math.round(t0), meKmh: Math.round(vMe * 3.6), hitKmh: v1 == null ? "-" : Math.round(v1 * 3.6), peakKmh: Math.round(peak * 3.6), wentM: h0 && h1 ? Math.round(Math.hypot(h1.x - h0.x, h1.y - h0.y)) : "-", fromMeM: h1 ? Math.round(Math.hypot(h1.x - me.x, h1.y - me.y)) : "-", turned: h0 && h1 ? Math.round(Math.abs(h1.rot - h0.rot)) : "-", inView5: in5, inViewAll: inAll });
}
console.table(rows);
console.log(`runs ${tot.runs}: a new crash in view within 5 s on ${tot.any5}, within ${WATCH_S} s on ${tot.anyAll}; ${tot.in5} and ${tot.inAll} crashes in all`);
