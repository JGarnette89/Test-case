/* =====================================================================
   DRIVERS WHO SWIM AS YOU DO (game/swim.js; Jay, 23 December 2026: "I never see anyone trying to swim with me. NPCs driving like you are and occasionally making accidents would add a good amount of spice to
   driving along"). What is held:
     1. NONE UNASKED: with `reckless` off nobody is ever one of them, and the run's state carries no `swim`.
     2. COMPANY: over seeds 1-6, the swimmer bot at 130 km/h for 90 s, they are met on every run, somebody of them is near the player a quarter of the time or more, never more keep company at once than swimMax(wave);
        each is made out of sight, painted SWIM_PAINT, in one of SWIM_CARS, wanting its own hot.v; and they and the player trade places.
     3. FAIR: a lunge is only ever begun by one who is leaving, past the fair zone ahead of the player, never on a road of two lanes, never into the player; and one just ahead in the player's own lane never wants
        less than the player's speed (no brake check).
     4. EVERY ROAD: they keep company on roads of two lanes, and on a road under snow (sim/bare.js), where a reckless driver never is.
     5. THE CAR IS DRAWN AS SAID: three/actors.js draws `drives`, and MapRoad.jsx's actorsOf hands it on.
     6. THE CHAIN HOLDS BEHIND THEM (chain.js followStep), a driver who swims or a challenger alike: close and steady behind one in the player's lane, as behind anybody.
   Sabotaged once each (23 December): swimSpeed without its lane rule failed 3's last; swimTick ignoring `narrow` for the lunge failed 3's constructed one; swimTick told a two-lane road has room for none failed 4.
   Usage: node tools/verify-swim.mjs
   ===================================================================== */
// check-input: ../src/apps/MapRoad.jsx
import { readFileSync } from "node:fs";
import { SWIM, SWIM_PAINT, SWIM_CARS, swimMax, swimSpeed, swimTick, asSwimmer } from "../src/game/swim.js";
import { HOT, relOf } from "../src/game/hothead.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { layoutOf, sectionOfRoad } from "../src/game/sections.js";
import { DT } from "../src/sim/crossing.js";
import { CARS, DEFAULT_CAR, BODY_IDS } from "../src/game/cars.js";
import { frontOf, followStep, newFollow, soundGap, CHAIN } from "../src/game/chain.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { OPTS, atFork } from "./lib/side-start.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const bot = (kmh) => swimmer({ car: { ...CARS[DEFAULT_CAR], top: kmh / 3.6 }, aimOfTop: 1 });
const mine = (es) => es.world.actors.filter((a) => a.swim), me = (es) => es.world.actors.find((a) => a.player);

console.log("1. NONE UNASKED");
{
  let n = 0;
  runEndless(newEndless(1, { ...OPTS, reckless: false }), bot(130), { maxS: 40, hook: (es) => { n += mine(es).length + ("swim" in es ? 1 : 0); } });
  check(n === 0, `reckless off, 40 s: ${n} sightings`);
}

console.log("2. COMPANY, 3. FAIR");
let keep = null;
/* the road `d` m on from the player along their route */
const roadAhead = (es, d) => { const L = es.world.course.at[es.me.k ?? 0].layout, p = L.paths[es.me.route]; return L.legs[es.me.s + d > p.clearAt ? p.to : p.from]?.road; };
{
  const T = { time: 0, near: 0, over: 0, bad: 0, lunges: 0, unfair: 0, front: 0, slow: 0 }, met = [], swaps = [], cut = [];
  /* REVISED 26 December 2026 (the wide highway, sections.js WIDE_LANES, gave every seed other traffic): six drives of a minute or more; one the bot crashes out of before that has had no time for company and the next seed is driven */
  for (let seed = 1; seed <= 12 && met.length < 6; seed++) {
    const seen = new Map(), lunging = new Set(); let m = 0, sw = 0;
    const t0 = T.time; runEndless(newEndless(seed, OPTS), bot(130), { maxS: 90, hook: (es) => {
      const pl = me(es), vMe = pl.v ?? 0; let near = false;
      T.time += DT;
      T.over += mine(es).filter((a) => !a.crash && a.swim.phase !== "go").length > swimMax(es.wave, false);
      for (const a of mine(es)) {
        const r = relOf(es.world, pl, a);
        if (!seen.has(a.id)) { seen.set(a.id, { met: false, side: null }); if (Math.abs(r.along) < (r.along > 0 ? es.world.shapeSight - 5 : SWIM.BEHIND[0] - 5)) T.bad++; }
        if (a.colour !== SWIM_PAINT || !SWIM_CARS.includes(a.drives) || a.v0 !== a.hot.v) T.bad++;
        const st = seen.get(a.id);
        if (a.crash) continue;
        if (r.along < 80 && r.along > -40 && Math.abs(r.across) < 26) near = true;
        if (a.swim.phase === "swim") {
          if (!st.met) { st.met = true; m++; }
          if (!keep && [60, 130].every((d) => sectionOfRoad(roadAhead(es, d)) === es.sec) && relOf(es.world, pl, { ...pl, s: pl.s + 130 }).along > 110) keep = es;   // with 130 m of the player's own path left, in the section they are in: the one put there below must be on it
          const side = r.along > 5 ? 1 : r.along < -5 ? -1 : st.side;
          if (st.side != null && side !== st.side) sw++;
          st.side = side;
          if (r.along > 0 && r.along < 60 && Math.abs(r.across) < 2.6) { T.front++; if (a.hot.v < Math.min(vMe, 30) - 0.6) T.slow++; }   // the tick before's speed, so the player's own braking is allowed for
        }
        if (a.lc?.lunge && !lunging.has(a.id)) { lunging.add(a.id); T.lunges++; if (a.swim.phase !== "go" || r.along < Math.max(HOT.ZONE_S * vMe, HOT.ZONE_MIN) - 2 || a.lc.unseen === pl.id) T.unfair++; } else if (!a.lc?.lunge) lunging.delete(a.id);
      }
      if (near) T.near += DT;
    } });
    if (T.time - t0 < 60) { cut.push(seed); continue; }
    met.push(m); swaps.push(sw);
  }
  console.log(`    met ${met.join(", ")}; places traded ${swaps.join(", ")}; near ${Math.round((100 * T.near) / T.time)}% of ${Math.round(T.time)} s; ${T.lunges} lunges${cut.length ? `; seeds ${cut.join(", ")} crashed first` : ""}`);
  check(met.length === 6 && met.every((m) => m > 0), "they are met on every run");
  check(T.near / T.time >= 0.25, "one is near the player a quarter of the time or more");
  check(T.over === 0 && T.bad === 0, `never more at once than the wave allows, each made out of sight, in its paint and its car (${T.over}, ${T.bad} not)`);
  check(swaps.reduce((a, b) => a + b, 0) >= 6, "they and the player trade places");
  check(T.unfair === 0, `no lunge near the player, into them, or by one still keeping company (${T.unfair})`);
  check(T.front > 0 && T.slow === 0, `just ahead in the player's lane, never wanting less than the player's speed (${T.front} ticks of it, ${T.slow} slower)`);
  const sp = (over) => swimSpeed({ phase: "swim", at: 0, round: 30, turn: Math.PI, ...over }, 40, 0.5, 35, 28, 60, 0), aside = swimSpeed({ phase: "swim", at: 0, round: 30, turn: Math.PI }, 40, 3.7, 35, 28, 60, 0);
  check(sp() >= 35 && aside < 35 && swimSpeed({ phase: "come", at: 0 }, 50, 0, 35, 28, 60, 0) >= 35, "asked outright: in the lane beside they drop back, in the player's own they do not");
  /* one leaving, wild, in the zone: it lunges on a wide road and not on one of two lanes */
  const pl = me(keep), a0 = keep.world.actors.find((a) => a.swim), L = (narrow) => { const a = { ...asSwimmer(keep.world, a0, 40, 3), k: pl.k, route: pl.route, s: pl.s + 130, swim: { ...a0.swim, phase: "go", at: keep.world.t, wild: true, zoneT: 9, wait: 0 } }; return swimTick(keep.swim, { ...keep.world, actors: [pl, a] }, { wave: 3, narrow, sec: keep.sec, car: DEFAULT_CAR, t0: 0 }).world.actors[1].hot.lunge; };
  check(L(false) === true && L(true) === false, "one who overdoes it does so on a wide road, never on one of two lanes");
}

console.log("4. EVERY ROAD");
for (const [what, is] of [["roads of two lanes", (s) => !s.extra && s.kind !== "trucks"], ["roads under snow", (s) => s.extra === "snow"]]) {
  let len = 0, near = 0, roads = 0;   // REVISED 26 December 2026: 12 seeds to find the five in, for with the wide highway's traffic the bot is carried past the exit on one more of the first 8's
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) for (const [i, s] of layoutOf(seed, { sides: true }).sides.entries()) {
    if (!is(s) || roads === 5) continue;
    let es = atFork(seed, i), n = 0; const pol = bot(120);
    for (let t = 0; t < 100 && !es.end; t += DT) { es = enTick(es, pol(es)); if (es.sec !== 100 + i) { if (n) break; continue; } n += DT; const pl = me(es); if (mine(es).some((a) => { const r = relOf(es.world, pl, a); return !a.crash && r.along < 80 && r.along > -40 && Math.abs(r.across) < 14; })) near += DT; }
    if (n) roads++;
    len += n;
  }
  check(roads === 5 && near / len >= 0.12, `${what}: near the player ${Math.round((100 * near) / len)}% of ${Math.round(len)} s on ${roads}`);
}

console.log("5. THE CAR IS DRAWN AS SAID");
{
  const { carModelIdOf } = await import("../src/game/three/actors.js"), mr = readFileSync(new URL("../src/apps/MapRoad.jsx", import.meta.url), "utf8");
  check(SWIM_CARS.every((id) => BODY_IDS.includes(id) && carModelIdOf({ id: "car-5", hot: true, drives: id }) === id) && /a\.drives \? \{ drives: a\.drives \}/.test(mr), "in the body it says it drives");
}

console.log("6. THE CHAIN HOLDS BEHIND THEM");
{
  const pl = me(keep), a0 = keep.world.actors.find((a) => a.swim), v = keep.me.v ?? 0, gap = soundGap(v, 1);
  for (const [who, over] of [["a driver who swims", {}], ["a challenger", { swim: undefined, race: true }]]) {
    const at = (m, dv) => ({ ...a0, ...over, lc: null, k: keep.me.k, route: keep.me.route, s: keep.me.s + m, v: v + dv }), ahead = (m, dv = 0) => frontOf({ ...keep.world, bare: undefined, actors: [pl, at(m, dv)] }, { ...keep.me, off: 0 });
    let f = newFollow(), g = newFollow(); const near = ahead(gap + 4.5), fast = ahead(gap + 4.5, 12);
    for (let t = 0; t < CHAIN.AFTER + 0.2; t += DT) { f = followStep(f, near, v, 1, DT); g = followStep(g, fast, v, 1, DT); }
    check(!!near && f.held && !g.held, `${who}, ${near?.clear.toFixed(0)} m ahead: held; one pulling away at 12 m/s: not`);
  }
}

console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
