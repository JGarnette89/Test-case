/* WHAT A HONK DOES (Jay, 26 December: "The horn doesn't do much, and when it does it takes a long time"). The game's own run (side-start.mjs OPTS, the low camera), driven by the swimmer; every EVERY s with a car ahead in the lane
   within the horn's reach, the moment is played twice for WATCH s by a player who stays in the lane and follows: once with no honk, once with one. Read of the honked driver, against the same moment without the honk:
     clear:  their body is out of the player's lane (a lane change, all but its last 1.7 m), and when; or they are out of it as a wreck is, slid aside, never counted as clear;
     crash:  any contact in the traffic from the honk on that the unhonked moment has not (`own`: the honked driver in it), and the player's own;
     hard:   a car other than the honked one braking at more than 5 m/s^2, that does not in the unhonked moment.
   By how sound the driver is (mean deficit on observation, confidence, steering and braking) and by the wave. Usage: node tools/measure/horn-clear.mjs [wave] [seeds] [first seed]; JSON=file keeps the moments, and `sum file...` reads several together. */
import { readFileSync, writeFileSync } from "node:fs";
import { newEndless, enTick, withLowCam, hornTargetOf } from "../../src/game/endless.js";
import { OPTS } from "../lib/side-start.mjs";
import { swimmer } from "../lib/endless-drive.mjs";
import { CARS } from "../../src/game/cars.js";
import { deficitOf } from "../../src/core/driver.js";
import { lateralOf } from "../../src/sim/lanechange.js";
import { DT } from "../../src/sim/crossing.js";

const [wave = "1", nSeeds = "10", from = "1"] = process.argv.slice(2);
const EVERY = 5, WATCH = 10, RUN = 90, CAR = "wingedhatch", KMH = Number(process.env.KMH ?? 140), REACH = Number(process.env.REACH ?? 80);
export const shaky = (r) => ["observation", "confidence", "steering", "braking"].reduce((s, a) => s + deficitOf(r ?? {}, a).deficit, 0) / 4;
const bot = (dir) => swimmer({ car: { ...CARS[CAR], top: KMH / 3.6 }, aimOfTop: 1, ...(dir ? { dir } : {}) });
const play = (es0, id, honk) => {
  const t0 = es0.world.t, pol = bot(() => 0), seen = new Set((es0.world.crashes ?? []).map((c) => `${c.t}|${c.a}|${c.b}`)), hard = new Set(), out = { clear: null, own: false, other: 0, me: false, lcs: 0, open: 0, vUp: 0 };
  let es = es0, lc = null; const v0 = es0.world.actors.find((a) => a.id === id).v;
  for (let i = 0; i < WATCH / DT && !es.end; i++) {
    const inp = pol(es); es = enTick(es, i === 0 && honk ? { ...inp, horn: true } : inp);
    const T = es.world.t - t0, a = es.world.actors.find((x) => x.id === id);
    if (a && !a.crash) { if (T <= 3) out.vUp = Math.max(out.vUp, a.v - v0); if (a.lc && !a.lc.abort && a.lc.at >= t0 - 1e-6) { if (lc !== a.lc.at) { lc = a.lc.at; out.lcs++; if (a.lc.panic) out.panic = true; } if (out.clear == null && Math.abs(lateralOf(a.lc, es.world.t)) <= 1.7) out.clear = T; } }
    if (Math.abs(T - 5) < DT / 2) out.open = hornTargetOf(es.world, es.me)?.clear ?? 80;
    for (const c of es.world.actors) if (c.id !== id && !c.player && !c.crash && (c.a ?? 0) < -5) hard.add(c.id);
    for (const c of es.world.crashes ?? []) { const k = `${c.t}|${c.a}|${c.b}`; if (seen.has(k)) continue; seen.add(k); if (c.b === "road" && c.a === id) out.spun = true; if (c.a === "player" || c.b === "player") out.me = true; else if (c.a === id || c.b === id) out.own = true; else out.other++; }
  }
  if (es.end && !out.me) out.left = es.end.why;
  return { ...out, hard: [...hard], T: es.world.t - t0 };
};
const lanesHere = (es) => { const L = es.world.course.at[es.me.k ?? 0].layout, p = L.paths[es.me.route], leg = L.legs[es.me.s > p.clearAt ? p.to : p.from]; return leg.across ?? leg.lanes; };
const forks = [];
/* `node horn-clear.mjs sum A.json B.json ...`: the parts of a run split over several processes, read together. */
if (wave === "sum") for (const f of process.argv.slice(3)) forks.push(...JSON.parse(readFileSync(f, "utf8")));
else for (let seed = Number(from); seed < Number(from) + Number(nSeeds); seed++) {
  let es = withLowCam(newEndless(seed, { ...OPTS, car: CAR, race: false, wave: Number(wave) })); const pol = bot(); let next = 8;
  for (let i = 0; i < RUN / DT && !es.end; i++) {
    const t = es.world.t - es.t0, tg = t >= next ? hornTargetOf(es.world, es.me) : null, a = tg && tg.clear <= REACH ? es.world.actors.find((x) => x.id === tg.id) : null;
    if (a && !a.crash && !a.lc && !a.hot) { const A = play(es, a.id, false), B = play(es, a.id, true); forks.push({ seed, t: +t.toFixed(1), gap: tg.clear, kind: a.kind ?? "car", s: shaky(a.ratings), lanes: lanesHere(es), A, B }); next = t + EVERY; }
    es = enTick(es, pol(es));
  }
}
const pct = (xs, f) => `${xs.length ? Math.round((100 * xs.filter(f).length) / xs.length) : 0}%`, med = (xs) => (xs.length ? xs.sort((a, b) => a - b)[xs.length >> 1].toFixed(1) : "-");
const line = (name, xs) => console.log(`  ${name.padEnd(22)} ${String(xs.length).padStart(3)} honks | clear in 3 s ${pct(xs, (f) => f.B.clear <= 3 && f.B.clear != null)}, 5 s ${pct(xs, (f) => f.B.clear != null && f.B.clear <= 5)}, 10 s ${pct(xs, (f) => f.B.clear != null)} (no honk: 5 s ${pct(xs, (f) => f.A.clear != null && f.A.clear <= 5)}, 10 s ${pct(xs, (f) => f.A.clear != null)}) | median ${med(xs.filter((f) => f.B.clear != null).map((f) => f.B.clear))} s | speeds up ${med(xs.map((f) => 3.6 * f.B.vUp))} km/h (${med(xs.map((f) => 3.6 * f.A.vUp))}) | open at 5 s ${med(xs.map((f) => f.B.open))} m (${med(xs.map((f) => f.A.open))}) | crash theirs ${pct(xs, (f) => f.B.own && !f.A.own)} (at ${med(xs.filter((f) => f.B.own && !f.A.own).map((f) => f.gap))} m; spun ${pct(xs, (f) => f.B.spun)}), others' ${pct(xs, (f) => f.B.other > f.A.other)} | overreact ${pct(xs, (f) => f.B.panic)} | others brake hard ${pct(xs, (f) => f.B.hard.some((h) => !f.A.hard.includes(h)))} | player hit ${pct(xs, (f) => f.B.me)} (${pct(xs, (f) => f.A.me)})`);
if (wave !== "sum") console.log(`wave ${wave}, seeds ${from} on, ${nSeeds} runs of ${RUN} s at ${KMH} km/h, honks within ${REACH} m; in brackets the same moments with no honk`);
line("all", forks); line("good drivers (<0.2)", forks.filter((f) => f.s < 0.2)); line("middling", forks.filter((f) => f.s >= 0.2 && f.s < 0.35)); line("bad drivers (0.35 up)", forks.filter((f) => f.s >= 0.35)); line("on 2 lanes", forks.filter((f) => f.lanes <= 2)); line("bad, 3 lanes or more", forks.filter((f) => f.s >= 0.35 && f.lanes >= 3)); line("trucks", forks.filter((f) => f.kind !== "car")); line("overreacting", forks.filter((f) => f.B.panic)); line("within 25 m", forks.filter((f) => f.gap < 25));
if (process.env.JSON) writeFileSync(process.env.JSON, JSON.stringify(forks));
