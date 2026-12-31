/* =====================================================================
   THE RIVAL RACE (game/race.js; Jay, 16 December: "rival cars that will race against you"; of the race, "I want it to feel like 'a challenger
   appears' type of moment when they go past the player and the chase begins"; 17 December: "Start it"). What is held:
     1. NONE UNASKED: with `race` off the run's state has no race and no car is a challenger; with it on, none before RACE.FROM_WAVE, none in a
        test drive (unlocks.js), none for the rig (no tier, no rival car), none made while the player is in a narrow section.
     2. THEY COME PAST: over seeds 1-6 at wave 3, the swimmer in the Hatch at 85 % of its top, a challenger is made from a traffic car between
        BAND_NEAR and BAND_FAR m behind, in the fastest car of the player's tier, named Victor, and comes past the player on most runs
        (measured 5 of 6, the sixth ending in a crash at 62 s first [M]; held at 4), never on a way to an exit ramp while racing.
     3. KEPT CLOSE: raceSpeed's rule (more than HOLD m ahead: the player's speed; nearer: SHARE of their top; behind: the player's speed plus
        CATCH; never over their car's top); over the same runs, a challenger racing is never more than HOLD + 70 m ahead (measured 81 m at most
        over 14 runs in 3 cars [M]).
     4. THE RESULT, on enTick itself: a race won at the line pays RACE.LINKS links on the chain, then RACE.BONUS points at the multiplier they
        make, logged and shown; one lost costs nothing; either way the next is due RACE.EVERY waves later. A challenger gone from the road while
        racing (behind the player, retired) or crashed is a win; one gone before coming past is no race, the next due a wave later; one who does
        not come past within COME_S s is let go, likewise.
     5. ON SCREEN: HighwayRun draws the race (raceView) and the banner, and names a challenger in the warning; Game.jsx asks for the race in
        Endless and not in the test drive.
     6. WAITING ON A SIDE ROAD (Jay, 23 December: "There's a street racer modifier but I'm not sure what it does, I never see anyone"): on roads that say "street racer", driven from half a kilometre before the fork,
        a racer is put on that road and out of sight, the race is on within 20 s of the fork, and it keeps the player company (at least a third of the time there within 80 m ahead and 40 behind); once a road, never
        twice; and driving past the fork lets it go. A PACK of three: raced together, the one farthest ahead the one to beat; one that crashes leaves the race to the others; with nobody left the player has won.
   Sabotaged once each (23 December): raceWait putting nobody failed 6 (0 of 4 roads); raceTick never looking at `wait` failed 6 (put there, the race never on); the pack's lead never changing failed 6's last.
   Sabotaged once each (18 December): raceTick making a challenger in a narrow section failed 1; raceSpeed without HOLD failed 3 (500 m ahead);
   the bonus paid flat, not at the multiplier, failed 4; asChallenger without `plan: []` failed 2 (499 ticks on a way to an exit). raceTick
   picking cars already on their way to an exit failed nothing on these seeds: `plan: []` turns them back at the next junction all the same;
   kept, as the plan's first line of defence.
   Usage: node tools/verify-race.mjs
   ===================================================================== */
import { atFork, toSide } from "./lib/side-start.mjs";
import { DT } from "../src/sim/crossing.js";
import { layoutOf } from "../src/game/sections.js";
import { DEFAULT_CAR, BODY_IDS } from "../src/game/cars.js";
import { RACE, raceSpeed, raceTick, newRaceState, rivalCarOf, asChallenger, raceWait, raceArrive } from "../src/game/race.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { chainStep } from "../src/game/chain.js";
import { relOf, usable } from "../src/game/hothead.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { CARS, CAR_IDS, RIG_ID } from "../src/game/cars.js";
import { RIVALS } from "../src/sim/rivals.js";
import { readFileSync } from "node:fs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const SEEDS = [1, 2, 3, 4, 5, 6];
const intentOf = (w, a) => w.course.at[a.k ?? 0]?.layout?.paths?.[a.route]?.intent;
const raceCars = (es) => es.world.actors.filter((a) => a.race);

console.log("1. NONE UNASKED");
{
  let off = 0, keys = 0;
  runEndless(newEndless(1, { wave: 3, sections: true, reckless: true }), swimmer({}), { maxS: 60, hook: (es) => { if ("race" in es) keys++; off += raceCars(es).length; } });
  check(keys === 0 && off === 0, `race off, wave 3, 60 s: ${keys} ticks with a race in the state, ${off} challenger sightings`);
  let early = 0;
  runEndless(newEndless(1, { wave: 1, sections: true, reckless: true, race: true }), swimmer({}), { maxS: 60, hook: (es) => { if (es.wave < RACE.FROM_WAVE) early += raceCars(es).length; } });
  check(early === 0, `race on from wave 1: no challenger before wave ${RACE.FROM_WAVE} (${early} sightings)`);
  let test = 0;
  runEndless(newEndless(1, { wave: 3, limit: 90, sections: true, reckless: true, race: true }), swimmer({}), { maxS: 60, hook: (es) => { test += raceCars(es).length; } });
  check(test === 0, `a test drive at wave 3: no challenger (${test} sightings)`);
  check(rivalCarOf(RIG_ID) === null, "the rig has no rival car");
  let rig = 0;
  runEndless(newEndless(1, { wave: 3, car: RIG_ID, sections: true, reckless: true, race: true }), swimmer({}), { maxS: 40, hook: (es) => { rig += raceCars(es).length; } });
  check(rig === 0, `the rig at wave 3: no challenger (${rig} sightings)`);
  /* narrow: the first world of a run (race off) where raceTick would make one, told narrow and not. */
  const opt = (narrow) => ({ wave: 3, vMe: 25, meDist: 0, car: "hatch", narrow });
  let w = null;
  runEndless(newEndless(1, { wave: 3, sections: true, reckless: true }), swimmer({}), { maxS: 60, hook: (es) => { if (!w && raceTick(newRaceState(), es.world, opt(false)).rs.now) w = es.world; } });
  const made = w ? 1 : 0;
  const narrow = w && raceTick(newRaceState(), w, opt(true));
  check(made === 1 && !!narrow && narrow.rs.now === null && !narrow.world.actors.some((a) => a.race), `in a narrow section none is made (where one is made otherwise: ${made ? "yes" : "no"})`);
}

console.log("2. THEY COME PAST");
const runs = [];
for (const seed of SEEDS) {
  const r = { seed, made: null, passed: false, offWay: 0, maxAhead: -Infinity, badPick: 0 };
  const hook = (es) => {
    const w = es.world, pl = w.actors.find((a) => a.player), now = es.race?.now;
    if (now && !r.made) {
      const a = w.actors.find((x) => x.id === now.id), rel = a && relOf(w, pl, a);   // the tick it is made: as it was picked, give or take a tick's driving
      r.made = { name: now.name, car: a?.race?.car, along: rel?.along ?? NaN };
      if (!rel || rel.along > -RACE.BAND_NEAR + 3 || rel.along < -RACE.BAND_FAR - 3) r.badPick++;
    }
    if (now?.phase === "on") {
      r.passed = true;
      const a = w.actors.find((x) => x.id === now.id);
      if (a && !a.crash) { if (intentOf(w, a) !== "straight") r.offWay++; r.maxAhead = Math.max(r.maxAhead, relOf(w, pl, a).along); }
    }
  };
  runEndless(newEndless(seed, { wave: 3, car: "hatch", sections: true, reckless: true, race: true }), swimmer({ car: CARS.hatch, aimOfTop: 0.85 }), { maxS: 120, hook });
  runs.push(r);
}
for (const r of runs) console.log(`    seed ${r.seed}: ${r.made ? `${r.made.name} in the ${r.made.car}, made ${Math.round(-r.made.along)} m behind` : "none made"}; ${r.passed ? `came past, at most ${Math.round(r.maxAhead)} m ahead` : "never came past"}`);
check(runs.every((r) => r.made && r.made.name === "Victor" && r.made.car === rivalCarOf("hatch") && r.badPick === 0), `on every run a challenger, Victor, in the ${rivalCarOf("hatch")}, made ${RACE.BAND_NEAR}-${RACE.BAND_FAR} m behind`);
check(rivalCarOf("hatch") === CAR_IDS.filter((id) => CARS[id].tier === CARS.hatch.tier).sort((a, b) => CARS[b].top - CARS[a].top)[0], "the rival car is the fastest of the player's tier");
check(runs.filter((r) => r.passed).length >= 4, `comes past the player on ${runs.filter((r) => r.passed).length} of ${runs.length} runs (held at 4)`);
check(runs.every((r) => r.offWay === 0), `never on a way to an exit while racing (${runs.reduce((s, r) => s + r.offWay, 0)} ticks)`);

console.log("3. KEPT CLOSE");
{
  const top = 50, ok = [
    raceSpeed("on", RACE.HOLD + 1, 30, top) === 30,
    raceSpeed("on", RACE.HOLD - 1, 30, top) === RACE.SHARE * top,
    raceSpeed("on", -10, 30, top) === 30 + RACE.CATCH,
    raceSpeed("on", -10, 49, top) === top,
    raceSpeed("coming", -100, 49, top) === top,
    raceSpeed("coming", -100, 10, top) === RACE.SHARE * top,
  ];
  check(ok.every(Boolean), `raceSpeed: ahead > HOLD holds the player's speed, near SHARE of top, behind +CATCH, never over top (${ok.map((x) => (x ? 1 : 0)).join("")})`);
  const far = Math.max(...runs.filter((r) => r.passed).map((r) => r.maxAhead));
  check(far <= RACE.HOLD + 70, `racing, never more than ${RACE.HOLD + 70} m ahead of the player (at most ${Math.round(far)} m)`);
}

console.log("4. THE RESULT");
{
  /* A run up to the race being on, then the next tick three ways: won at the line, lost at the line, neither. The run is the first of SEEDS on which the challenger comes past (section 2 holds
     how often that is): seed 1 was, until the hills (sections.js HILLS, 20 December), on which its challenger no longer gets by in 120 s; this section tests what the result does, not that. */
  let es = null, pol = null, seedUsed = null;
  for (const seed of SEEDS) {
    es = newEndless(seed, { wave: 3, car: "hatch", sections: true, reckless: true, race: true }); pol = swimmer({ car: CARS.hatch, aimOfTop: 0.85 });
    for (let i = 0; i < 120 / 0.05 && !es.end && es.race.now?.phase !== "on"; i++) es = enTick(es, pol(es));
    if (es.race.now?.phase === "on") { seedUsed = seed; break; }
  }
  check(es.race.now?.phase === "on" && es.race.show?.kind === "appear" && es.race.show.name === es.race.now.name, `seed ${seedUsed}: the race on, "a challenger appears" shown for ${es.race.show?.name}`);
  const t1 = (now) => enTick({ ...es, race: { ...es.race, now: { ...es.race.now, ...now } } }, pol(es));
  const base = t1({ me0: es.dist, them: 0 }), won = t1({ me0: es.dist - RACE.RACE_M, them: 0 }), lost = t1({ me0: es.dist, them: RACE.RACE_M });
  const expChain = chainStep(base.chain, RACE.LINKS, base.world.t), bonus = Math.round(RACE.BONUS * expChain.mult), last = won.race.log.at(-1);
  check(base.race.now?.phase === "on" && base.race.log.length === 0, "neither line reached: still racing");
  check(won.race.now === null && last?.won && last.why === "line" && last.bonus === bonus && won.race.show?.kind === "won" && won.race.show.bonus === bonus, `won at the line: logged and shown, bonus ${bonus}`);
  check(Math.abs(won.score - base.score - bonus) < 1e-6 && won.chain.links === expChain.links && won.chain.mult === expChain.mult, `the win pays ${RACE.LINKS} links and ${RACE.BONUS} x the multiplier (score +${Math.round(won.score - base.score)}, links ${base.chain.links} -> ${won.chain.links})`);
  check(lost.race.now === null && lost.race.log.at(-1)?.won === false && lost.race.show?.kind === "lost" && lost.score === base.score && lost.chain.links === base.chain.links && !lost.end, "lost at the line: logged and shown, no points or links lost, the run goes on");
  check(won.race.next === won.wave + RACE.EVERY && lost.race.next === lost.wave + RACE.EVERY, `the next due ${RACE.EVERY} waves later (${won.race.next}, ${lost.race.next})`);
  /* Gone or crashed, on and before. */
  const id = es.race.now.id, gone = (phase, how) => raceTick({ ...es.race, now: { ...es.race.now, phase } }, { ...es.world, actors: how === "gone" ? es.world.actors.filter((a) => a.id !== id) : es.world.actors.map((a) => (a.id === id ? { ...a, crash: { t: es.world.t } } : a)) }, { wave: 3, vMe: 25, meDist: es.dist + 1, car: "hatch" });
  const g1 = gone("on", "gone"), g2 = gone("on", "crash"), g3 = gone("coming", "gone"), g4 = gone("coming", "crash");
  check(g1.result?.won && g1.result.why === "behind" && g2.result?.won && g2.result.why === "crash", "racing, a challenger gone from the road or crashed: the player wins");
  check(!g3.result && !g4.result && g3.rs.now === null && g3.rs.next === 4 && g4.rs.next === 4 && g3.rs.log.length === 0, "before coming past, gone or crashed: no race, the next due a wave later");
  const late = raceTick({ ...es.race, now: { ...es.race.now, phase: "coming", made: es.world.t - RACE.COME_S - 1 } }, { ...es.world, actors: es.world.actors.map((a) => (a.id === id ? { ...a, s: a.s - 150 } : a)) }, { wave: 3, vMe: 25, meDist: es.dist, car: "hatch" });
  check(late.rs.now === null && late.rs.next === 4 && late.world.actors.find((a) => a.id === id)?.race?.done === true, `not past within ${RACE.COME_S} s: let go, the next due a wave later`);
}

console.log("5. ON SCREEN");
{
  const hr = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), gj = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/drawRace\(ctx, size, hs\.race, (chased \|\| radar \? null : )?raceView\(/.test(hr) && /A CHALLENGER APPEARS/.test(hr) && /IS COMING/.test(hr), "HighwayRun draws the race bar, the banner and the challenger's name in the warning");
  const calls = [...gj.matchAll(/newEndless\(endSeed, \{([^}]*)\}\)/g)].map((m) => m[1]);
  check(calls.length >= 2 && calls.filter((c) => /limit: TEST_S/.test(c)).every((c) => !/race: true/.test(c)) && calls.filter((c) => !/limit: TEST_S/.test(c)).every((c) => /race: true/.test(c)), `Game.jsx: the race asked for in Endless, not in the test drive (${calls.length} calls)`);
  check(RACE.WHO.every((n) => RIVALS.some((r) => r.name === n)) && usable && asChallenger, "every challenger is one of the rivals");
}

console.log("6. WAITING ON A SIDE ROAD");
{
  const roads = [3, 4, 5, 14, 17, 19, 20, 21].flatMap((seed) => layoutOf(seed, { sides: true }).sides.flatMap((s, i) => (s.extra === "racers" ? [[seed, i]] : []))), got = [];
  let start = null;
  for (const [seed, i] of roads) {
    if (got.length === 4) break;
    let es = atFork(seed, i, { car: DEFAULT_CAR, race: true, reckless: true }), r = { seed, i, put: 0, seen: 0, on: null, len: 0, near: 0, was: new Set() };
    const pol = swimmer({ car: { ...CARS[DEFAULT_CAR], top: 130 / 3.6 }, aimOfTop: 1, dir: toSide(i) });
    for (let t = 0; t < 110 && !es.end; t += DT) {
      const before = es;
      es = enTick(es, pol(es));
      const w = es.world, pl = w.actors.find((a) => a.player), ids = es.race.wait?.ids ?? [];
      for (const id of ids) if (!r.was.has(id)) { r.was.add(id); r.put++; const a = w.actors.find((x) => x.id === id); if (Math.abs(relOf(w, pl, a).along) < before.world.shapeSight - 5) r.seen++; if (!BODY_IDS.includes(a.drives)) r.seen++; }
      if (es.sec !== 100 + i) { if (r.len) break; continue; }
      r.len += DT;
      if (es.race.now?.phase === "on") { r.on ??= r.len; if (!start && r.on) start = es; }
      const a = w.actors.find((x) => r.was.has(x.id) && !x.crash);
      if (a) { const q = relOf(w, pl, a); if (q.along < 80 && q.along > -40) r.near += DT; }
    }
    if (r.len < 25) continue;   // the bot left the lane, or crashed on the way in: no reading
    got.push(r);
  }
  for (const r of got) console.log(`    seed ${r.seed}, road ${r.i}: ${r.put} put, the race on ${r.on == null ? "never" : `${r.on.toFixed(0)} s in`}, near ${r.near.toFixed(0)} of ${r.len.toFixed(0)} s`);
  check(got.length === 4 && got.every((r) => r.put === 1 && r.seen === 0), "on every racer road one racer is put, once, out of sight, in a sports car");
  check(got.every((r) => r.on != null && r.on < 20), "and the race is on within 20 s of driving on to it");
  check(got.every((r) => r.near > r.len / 3), "and the racer is near the player for a third of the road at least");
  /* past the fork, let go; and only once a road */
  const rs = { ...newRaceState(), met: 3, wait: { side: 3, at: 0, ids: ["x"] } };
  check(raceArrive(rs, { t: 5 }, null, false) === rs && raceArrive(rs, { t: 5 }, 3, false).wait.on === 5 && !raceArrive(rs, { t: 5 }, null, true).wait && !!start && raceWait({ ...newRaceState(), met: 3 }, start.world, { side: 3, road: "lanes-103-0", past: 300, car: "hatch", vMe: 30 }).world === start.world, "waiting until the player is on the road, let go once the fork is behind them, and never put there twice");
  /* a pack */
  const pl = start.world.actors.find((a) => a.player), three = start.world.actors.filter((a) => usable(a)).slice(0, 3).map((a, n) => ({ ...asChallenger(start.world, a, RIVALS.find((x) => x.name === RACE.WHO[n]), "hatch", 30), k: pl.k, route: pl.route, s: pl.s + 20 + 10 * n, v: 30, lc: null }));
  const w3 = { ...start.world, actors: [pl, ...three] }, o = { wave: 3, vMe: 30, meDist: 1000, car: DEFAULT_CAR }, q0 = { ...newRaceState(), met: 3, wait: { side: 3, at: w3.t, on: w3.t, ids: three.map((a) => a.id) } };
  const q1 = raceTick(q0, w3, o), lead = q1.rs.now;
  check(three.length === 3 && lead?.id === three[2].id && lead.more?.length === 2 && q1.rs.show.names?.length === 3, `a pack of three: one race, ${lead?.name} farthest ahead and the one to beat`);
  /* a named driver who was retired and comes back as an ordinary car under the same id: nobody in a race (28 December 2026: read as one, it stopped the game) */
  const plain = { ...w3, actors: w3.actors.map(({ race, ...a }) => a) }; let back = null; try { back = [raceTick(q0, plain, o).rs, raceTick(q1.rs, plain, o).rs]; } catch (e) { back = [String(e.message)]; }
  check(back.length === 2 && !back[0].now && !back[0].wait && !back[1].now, `the same three ids on ordinary cars: no race begins, and one that was on is over (${typeof back[0] === "string" ? back[0] : "no error"})`);
  const swap = raceTick({ ...q1.rs, now: { ...lead, more: lead.more.map((m, i) => (i ? m : { ...m, them: lead.them + 50 })) } }, q1.world, o).rs.now;
  const oneOut = raceTick(q1.rs, { ...q1.world, actors: q1.world.actors.map((a) => (a.id === lead.id ? { ...a, crash: { t: w3.t } } : a)) }, o);
  const allOut = raceTick(q1.rs, { ...q1.world, actors: q1.world.actors.map((a) => (a.race ? { ...a, crash: { t: w3.t } } : a)) }, o);
  check(swap.id === lead.more[0].id && !oneOut.result && oneOut.rs.now.id !== lead.id && allOut.result?.won, "the lead passes to whoever is farthest; one crashed is out of it, all crashed is a win");
}

console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
