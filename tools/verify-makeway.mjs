/* =====================================================================
   THE HORN CLEARS THE LANE (sim/makeway.js, sim/lanechange.js makeWay; Jay, 26 December 2026: "I want this to function as a way to clear that lane ahead quickly, let's try having the other drive react quickly, accelerating and
   finding their way onto the other lane aggressively. Bad drivers might have a chance to even just overreact and crash or force traffic around them to react (potentially causing crashes)"). What is held, over honks played twice, with
   and without (lib/horn-play.mjs), in light traffic (wave 1) and heavy (wave 9):
     1. IT CLEARS THE LANE, FAST: at least four in five honked drivers are out of it within 5 s, half of those who go within 3 s, against fewer than one in five without the honk; and they speed up.
     2. THE TRAFFIC AROUND THEM REACTS: some others brake hard only because of the honk.
     3. ONLY A POOR DRIVER OVERREACTS: never one whose nerves are at NERVES_FROM or better, a truck, or anybody on a road of two lanes; some who do spin or hit somebody, and nobody else honked at does.
     4. NOBODY ELSE IS MOVED: a driver with no horn behind them is decided as before; the push starts when it is heard and wears off.
     5. A CHANGE CARRIED OVER A SEAM does not jump: the honked car's place across the road moves less than a lane change can in a tick, on every tick.
   Usage: node tools/verify-makeway.mjs
   ===================================================================== */
import { hornForks } from "./lib/horn-play.mjs";
import { MAKE_WAY, heardAt, pushOf, pushed, panicChance, panicOf, nervesOf, loses, giveWay, nosing } from "../src/sim/makeway.js";
import { newEndless, enTick, withLowCam, hornTargetOf } from "../src/game/endless.js";
import { OPTS } from "./lib/side-start.mjs";
import { swimmer } from "./lib/endless-drive.mjs";
import { poseOf, DT } from "../src/sim/crossing.js";
import { CARS } from "../src/game/cars.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const share = (xs, f) => xs.filter(f).length / Math.max(1, xs.length), pc = (x) => `${Math.round(100 * x)}%`, med = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const by = (k, s) => (f) => f[k].clear != null && f[k].clear <= s;

/* REVISED 26 December 2026: more seeds, for on the wide highway (sections.js WIDE_LANES) the bot is less often behind somebody, and 12 honks came of the five that gave 20 and more */
const light = hornForks({ seeds: [31, 32, 35, 36], wave: 1, run: 60, watch: 6 }), heavy = hornForks({ seeds: [1, 33, 34, 37, 38, 39], wave: 9, run: 60, watch: 6 }), all = [...light, ...heavy];
console.log("1. IT CLEARS THE LANE, FAST");
for (const [name, xs] of [["light", light], ["heavy", heavy]]) {
  check(xs.length >= 10, `the case arose: ${xs.length} honks in ${name} traffic [M]`);
  const went = xs.filter((f) => f.B.clear != null).map((f) => f.B.clear);
  check(share(xs, by("B", 5)) >= 0.8 && share(xs, by("A", 5)) < 0.2, `${name}: ${pc(share(xs, by("B", 5)))} are out of the lane within 5 s, ${pc(share(xs, by("A", 5)))} with no honk [M; the bars are "quickly", invented]`);
  check(med(went) <= 3, `${name}: half of those who go are out within ${med(went).toFixed(1)} s [M]`);
  check(med(xs.map((f) => f.B.vUp)) > med(xs.map((f) => f.A.vUp)) + 0.5, `${name}: they speed up, by ${(3.6 * med(xs.map((f) => f.B.vUp))).toFixed(1)} km/h in 3 s against ${(3.6 * med(xs.map((f) => f.A.vUp))).toFixed(1)} [M]`);
}
console.log("2. THE TRAFFIC AROUND THEM REACTS");
const made = all.filter((f) => f.B.hard.some((h) => !f.A.hard.includes(h)));
check(made.length >= 5, `on ${made.length} of ${all.length} honks somebody else brakes hard who does not without it [M]`);

console.log("3. ONLY A POOR DRIVER OVERREACTS");
const wild = all.filter((f) => f.B.panic), sound = { observation: 0.95, confidence: 0.5, steering: 0.95, braking: 0.95 }, poor = { observation: 0.1, confidence: 1, steering: 0.2, braking: 0.2 };
check(wild.length >= 1, `the case arose: ${wild.length} of ${all.length} honked drivers overreacted [M]`);
check(wild.every((f) => f.s > MAKE_WAY.NERVES_FROM && f.kind === "car" && f.B.panicLanes >= 3) && all.every((f) => !f.A.panic), `each a poor driver (nerves ${wild.map((f) => f.s.toFixed(2)).join(", ")}), in a car, with three lanes or more [M]`);
check(all.filter((f) => !f.B.panic).every((f) => !f.B.spun && (!f.B.own || f.A.own)), "and nobody honked at who did not overreact crashed for it");
const w0 = { seed: 3, t: 100, hornYield: true };
const draws = (ratings, kind = "car") => { let n = 0, lost = 0; for (let i = 0; i < 1000; i++) { const p = panicOf(w0, { n: i, kind, ratings, hornAt: 50 }); if (p) { n++; lost += loses(w0, { ratings }, 3.6, p.T); } } return { n, lost }; };
const P = draws(poor), S = draws(sound);
check(P.n > 100 && Math.abs(P.n / 1000 - panicChance(poor)) < 0.05 && P.lost > 0.3 * P.n && P.lost < P.n, `the case arose: 1000 honks at a poor driver (nerves ${nervesOf(poor).toFixed(2)}): ${P.n} overreactions, the chance said ${pc(panicChance(poor))}, and ${P.lost} of them, not all, ask more of the car than that driver can hold`);
check(S.n === 0 && draws(poor, "truck").n === 0, `a sound driver (nerves ${nervesOf(sound).toFixed(2)}) and a truck: none`);

console.log("4. NOBODY ELSE IS MOVED");
const me0 = { id: "a", n: 4, v: 25, v0: 28, headway: 0.6, ratings: poor }, honkedAt = { ...me0, hornAt: 90, hornV: 35 };
check(pushed(w0, me0) === me0 && pushed({ ...w0, hornYield: undefined }, honkedAt) === honkedAt, "a driver with no horn behind them, or a world without the horn, is the same driver, unchanged");
const at = (t) => pushOf({ ...w0, t }, honkedAt), heard = heardAt(honkedAt);
check(at(heard - DT) === 0 && at(heard) === 1 && at(heard + MAKE_WAY.FOR + MAKE_WAY.FADE + DT) === 0 && at(heard + MAKE_WAY.FOR + MAKE_WAY.FADE / 2) === 0.5 && heard - 90 <= 0.65 + 1e-9, `the push starts when the horn is heard (${(heard - 90).toFixed(2)} s, a poor observer), holds ${MAKE_WAY.FOR} s and wears off over ${MAKE_WAY.FADE}`);
const now = pushed({ ...w0, t: heard }, honkedAt);
check(now.v0 === 39 && now.headway === 0.3 && now.dims.accel === 4.8, `while it holds they want ${(3.6 * now.v0).toFixed(0)} km/h (the player's 126 and 14 more), pull twice as hard and follow half as far`);
check(!nosing(w0, me0) && giveWay(w0, { v: 25, notices: 0.4 }, { v: 25 }, 99.9) === Infinity && giveWay(w0, { v: 25, notices: 0.4 }, { v: 25 }, 99) === -MAKE_WAY.GIVE && giveWay(w0, { v: 16, notices: 0.4 }, { v: 25 }, 99) === Infinity, "a car pushed in on brakes once it has noticed, and not below the pusher's speed less GIVE_UNDER");

console.log("5. A CHANGE CARRIED OVER A SEAM DOES NOT JUMP");
{
  let seams = 0, worst = 0, n = 0;
  for (const seed of [2, 5, 7]) {
    let es = withLowCam(newEndless(seed, { ...OPTS, car: "wingedhatch", race: false, wave: 4 })); const pol = swimmer({ car: { ...CARS.wingedhatch, top: 36 }, aimOfTop: 1 }), was = new Map();
    for (let i = 0; i < 80 / DT && !es.end; i++) {
      es = enTick({ ...es, horn: { n: 3, acc: 0 } }, { ...pol(es), horn: i % 60 === 0 && !!hornTargetOf(es.world, es.me) });
      for (const a of es.world.actors) {
        if (!a.lc?.horn || a.crash) { was.delete(a.id); continue; }
        const p = poseOf(es.world, a), q = was.get(a.id), h = (p.rot * Math.PI) / 180;
        if (q) { const dx = p.x - q.x, dy = p.y - q.y, across = Math.abs(-Math.sin(h) * dx + Math.cos(h) * dy); n++; if (q.k !== (a.k ?? 0)) seams++; worst = Math.max(worst, across); }
        was.set(a.id, { x: p.x, y: p.y, k: a.k ?? 0 });
      }
    }
  }
  check(seams >= 1 && n > 200, `the case arose: ${seams} seams crossed in the middle of a horn's lane change, ${n} ticks read [M]`);
  check(worst < 0.6, `the most any of them moved across the road in one tick is ${worst.toFixed(2)} m (a jump would be a lane, 3.6 m) [M]`);
}
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
