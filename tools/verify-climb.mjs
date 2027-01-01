/* =====================================================================
   THE NIGHT CLIMB (game/climb.js, ClimbTest.jsx; Jay, 28 December 2026: "They will see other road users, such as the pink and green racers, initially dominate them in traffic"; 29 December: "Build it"). A test build. What is held:
     1. NONE UNASKED: a run that doesn't ask has no climb in its state and no racer of one; a run that does has none of the three it replaces (the pink hotheads that follow the player's car, the swimmers, the challengers).
     2. A PACE OF THEIR OWN: a group's speed is the same whatever the player drives, and no racer goes over it; the groups are in order.
     3. LEFT BEHIND: over seeds 1 to 4 the Gust, driven hard, is gone past by racers in every run of a minute and a half, and your old car comes by in most and never before OLD_AT. None runs into the player.
     4. KEEPING UP: HOLD_S s within CLOSE m starts a race with that racer, a moment short doesn't, and time spent away takes it back.
     5. THE RACE: first to RACE_M m, or DROP m clear, or the other one crashed; and a racer raced isn't raced twice.
     6. A WIN PAYS, on enTick itself: LINKS links, then the group's bonus at the multiplier they make. A loss costs nothing.
     7. THE LIGHTS: a car a racer has flashed makes way and never panics, where the player's horn from the same place can frighten it.
     8. ON SCREEN: HighwayRun draws it; the test page keeps nothing; the game's own screens never ask for it.
     9. THE HUNT (Jay, 29 December: "keep looking for gaps even after I take the one they first wanted, instead of just queuing up politely behind me"): with somebody going to whichever lane they make for, a racer moves again and again, gets by
        in most of the tries and within 12 s in at least half, and never runs into the player. Before the hunt the same six took 29, 13, 14, 7, 24+ and 23 s in green [M].
    10. THE CREW (Jay, 29 December: "the named racers followed by a few loyal cars, making the race 4/5 cars total"): each named racer brings CREW cars in their paint, put on the road out of sight, who stay with them; the race is with all of
        them, only first wins, a wrecked one is out of it, and the player is left behind only by the last.
   Sabotaged once each (29 December): a pace that followed the player's car failed 2 (162 ticks over); a racer free to be raced again failed 5's last; the bonus paid flat, not at the multiplier, failed 6; makeWay without `flashed` failed 7; no hunt failed 9 (1 of 6 within 12 s, 13 lane changes); a crew that didn't keep to its leader failed 10 (a middle one 119 m away), and a race judged by the leader alone failed two of 10's.
   Usage: node tools/verify-climb.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { newEndless, enTick, withLowCam } from "../src/game/endless.js";
import { GROUPS, CLIMB, newClimb, climbTick, climbView, climbShow, asClimber, PICKS, metWords, colourOf, nth, climbLine } from "../src/game/climb.js";
import { chainStep } from "../src/game/chain.js";
import { relOf, usable } from "../src/game/hothead.js";
import { panicOf } from "../src/sim/makeway.js";
import { DT } from "../src/sim/crossing.js";
import { CARS } from "../src/game/cars.js";
import { threader, withRacers } from "./lib/threader.mjs";
import { OPTS } from "./lib/side-start.mjs";
import { blocked } from "./measure/climb-block.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const cond = { time: "night", season: "summer", weather: "clear" };
const start = (seed, car, climb = true) => withLowCam(newEndless(seed, { ...OPTS, race: !climb, climb, car, cond }));
const me = (w) => w.actors.find((a) => a.player);

console.log("1. NONE UNASKED");
{
  let es = start(1, "hatch", false), bot = threader(CARS.hatch), n = 0; const has = "climb" in es;
  for (let i = 0; i < 20 / DT && !es.end; i++) { es = enTick(es, bot(es)); n += es.world.actors.filter((a) => a.climb).length; }
  check(!has && !("climb" in es) && n === 0, `not asked for: no climb in the state, ${n} sightings of a racer`);
  const on = start(1, "hatch");
  check("climb" in on && !("race" in on) && !("swim" in on), "asked for: the climb, and neither the challengers nor the swimmers");
}

console.log("2 and 3. THEIR OWN PACE, AND LEFT BEHIND");
{
  const order = ["green", "pink", "named", "old"].map((g) => GROUPS[g].kmh);
  check(order.every((v, i) => !i || v > order[i - 1]) && order[0] > CARS.hatch.topKmh, `slowest to fastest ${order.join(", ")} km/h, all over the Gust's ${CARS.hatch.topKmh}`);
  let over = 0, other = 0, ran = 0, oldRuns = 0, early = 0; const by = [], pace = {};
  for (const [car, seeds, secs] of [["hatch", [1, 2, 3, 4], 90], [PICKS[2][0], [5], 40]]) for (const seed of seeds) {
    let es = start(seed, car); const t0 = es.world.t, bot = threader(CARS[car], { brake: 0.75, nerve: 1.8, T: 1 }); let old = false;
    while (es.world.t - t0 < secs && !es.end) {
      es = enTick(es, bot(es));
      for (const a of es.world.actors) { if (a.hot && !a.climb && !a.police) other++; if (!a.climb || a.crash) continue; const G = GROUPS[a.climb.g]; if ((a.v ?? 0) * 3.6 > G.kmh * (a.climb.raced ? CLIMB.BURST : a.climb.crew ? CLIMB.CREW_CATCH : 1) + 1) over++; if (!a.climb.crew) (pace[a.climb.g] ??= new Set()).add(Math.round(a.hot.base * 3.6)); if (a.climb.g === "old") { old = true; if (es.world.t - t0 < CLIMB.OLD_AT) early++; } }
    }
    if (es.end?.why === "contact") { const c = es.world.crashes.at(-1); if (es.world.actors.some((a) => a.climb && (a.id === c.a || a.id === c.b) && relOf(es.world, me(es.world), a).along < 0)) ran++; }
    if (car === "hatch") { by.push(Object.values(es.climb.met).reduce((s, m) => s + m.by, 0)); if (old) oldRuns++; }
  }
  check(over === 0 && Object.entries(pace).every(([g, s]) => s.size === 1 && s.has(GROUPS[g].kmh)), `wants its group's speed in the Gust's runs and the ${CARS[PICKS[2][0]].name}'s, and never goes over it but in the burst to get past in a race, or a crew catching up its leader (${over} ticks over)`);
  check(other === 0, `no other reckless driver on the road (${other} sightings)`);
  check(by.every((n) => n >= 1), `the Gust was gone past ${by.join(", ")} times in four runs`);
  check(oldRuns >= 3 && early === 0, `your old car came by in ${oldRuns} of 4, never before ${CLIMB.OLD_AT} s`);
  check(ran === 0, `racers that ran into the back of the player: ${ran}`);
}

/* A world with one racer put `d` m up the road, for the rules. */
let es0 = start(3, "wingedhatch"), near = null; const quiet = { ...CLIMB, FIRST: 999, OLD_AT: 999 };
{ const bot = threader(CARS.wingedhatch, { aim: 0.4 }); for (let i = 0; i < 40 / DT && !near && !es0.end; i++) { es0 = enTick(es0, bot(es0)); if (i > 3 / DT) near = es0.world.actors.filter((a) => usable(a) && !a.climb).map((a) => ({ a, r: relOf(es0.world, me(es0.world), a) })).filter((x) => x.r.turn < 30 && x.r.along > 25 && x.r.along < CLIMB.CLOSE - 10)[0] ?? null; } }
const W = near && { ...es0.world, actors: es0.world.actors.map((a) => (a.id === near.a.id ? asClimber(es0.world, a, "pink", 1) : a)) };
const id = near?.a.id, st0 = newClimb(es0.world.t, quiet), at = { sec: es0.sec, meDist: es0.dist }, go = (st, w = W, m = at) => climbTick(st, w, m);
console.log("4. KEEPING UP");
{
  check(!!near, `a car ${near?.r.along.toFixed(0)} m ahead to make a racer of`);
  const short = go({ ...st0, near: { [id]: CLIMB.HOLD_S - 3 * DT } }).st, full = go({ ...st0, near: { [id]: CLIMB.HOLD_S - DT } }).st;
  check(!short.now && climbView(short, W, 0)?.hold > 0.95, "a moment short of ten seconds: no race, and the bar nearly full");
  check(full.now?.id === id && full.show?.kind === "race" && climbShow(full).top === "RACE THE PINK RACER", `ten seconds: ${climbShow(full)?.top}`);
  const far = { ...W, actors: W.actors.map((a) => (a.player ? { ...a } : a)) }, away = climbTick({ ...st0, cfg: { ...quiet, CLOSE: 1 }, near: { [id]: 5 } }, far, at).st;
  check(away.near[id] < 5, "away from them the time runs back down");
}
console.log("5. THE RACE");
{
  const base = go({ ...st0, near: { [id]: CLIMB.HOLD_S } }), now = base.st.now, w = base.world, run = (o, world = w, m = at) => climbTick({ ...base.st, now: { ...now, ...o } }, world, m).result, gap = near.r.along;
  check(run({}) === null, "just begun: on");
  check(run({}, w, { ...at, meDist: at.meDist + CLIMB.RACE_M - gap - 20 }) === null && run({}, w, { ...at, meDist: at.meDist + CLIMB.RACE_M - gap + 20 })?.won === false, "they reach 2 km first: lost, and not 20 m sooner");
  const behind = { ...w, actors: w.actors.map((a) => a) }, near2 = { ...quiet, DROP: 5 };
  check(climbTick({ ...base.st, cfg: near2 }, behind, at).result?.why === "dropped" && climbTick({ ...base.st, cfg: near2 }, behind, at).result.won === false, "left too far behind: lost");
  check(run({}, { ...w, actors: w.actors.map((a) => (a.id === id ? { ...a, crash: { t: w.t } } : a)) })?.won === true, "they crash: won");
  const after = climbTick({ ...base.st, now: null, near: { [id]: CLIMB.HOLD_S } }, w, at).st;
  check(!after.now, "raced once, not twice");
}
console.log("6. A WIN PAYS");
{
  const base = go({ ...st0, near: { [id]: CLIMB.HOLD_S } }), es = { ...es0, world: base.world, climb: base.st };
  const lost = enTick({ ...es, climb: { ...es.climb, cfg: { ...quiet, DROP: 5 } } }, { steer: 0, slider: 0.5, signal: null }), plain = enTick({ ...es }, { steer: 0, slider: 0.5, signal: null });
  const won = enTick({ ...es, world: { ...es.world, actors: es.world.actors.map((a) => (a.id === id ? { ...a, crash: { t: es.world.t, v: 0 }, v: 0 } : a)) } }, { steer: 0, slider: 0.5, signal: null });
  const ch = chainStep(plain.chain, CLIMB.LINKS, won.world.t), want = Math.round(GROUPS.pink.bonus * ch.mult);
  check(won.climb.show?.kind === "won" && won.climb.show.bonus === want && Math.abs(won.score - plain.score - want) < 60, `beating a pink racer: +${Math.round(won.score - plain.score)}, ${want} at x${ch.mult}`);
  check(lost.climb.show?.kind === "lost" && Math.abs(lost.score - plain.score) < 1, "losing: the score as it was");
}
console.log("7. THE LIGHTS");
{
  const w = { seed: 3 }, a = { hornAt: 10, ratings: { stability: 0, courtesy: 0, observation: 0, braking: 0, steering: 0, signaling: 0 } }, src = readFileSync(new URL("../src/sim/makeway.js", import.meta.url), "utf8");
  check(Array.from({ length: 400 }, (_, n) => panicOf(w, { ...a, n, flashed: 10 })).every((p) => p === null), "flashed: no panic");
  let scared = 0; for (let n = 0; n < 400; n++) if (panicOf(w, { ...a, n })) scared++;
  check(/me\.flashed === me\.hornAt/.test(src) && scared > 0, `the player's horn: ${scared} of 400 panic`);
}
console.log("8. ON SCREEN");
{
  const read = (p) => readFileSync(new URL(`../src/game/${p}`, import.meta.url), "utf8"), run = read("HighwayRun.js"), page = read("ClimbTest.jsx"), game = read("Game.jsx") + read("menu/Menu.jsx");
  check(/drawRace\(ctx, size, \{ show: climbShow\(hs\.climb\) \}, hs\.climb\.show \|\| chased \|\| radar \? null : climbView\(/.test(run) && /climbBehind\(world\)\?\.name/.test(run), "the bar, the race line, the banner and the name of who is coming are drawn");
  check(!/Storage|localStorage|bank\(/.test(page) && (page.match(/writeJSON\(/g) ?? []).length === 1 && /writeJSON\(LOOK_KEYS\[q\], n\[q\]\)/.test(page) && /LOOK_KEYS = \{ raster: "yourturn\.raster", sixteen: "yourturn\.sixteen", dash: "yourturn\.dashcam" \}/.test(page), "the test page writes down the look and nothing else");
  check(!/climb: true|ClimbTest/.test(game), "the game's own screens never ask for it");
  check(PICKS.length === 3 && CARS[PICKS[0][0]].price === 0 && PICKS.every(([c], i) => !i || (CARS[c].price > CARS[PICKS[i - 1][0]].price && CARS[c].topKmh > CARS[PICKS[i - 1][0]].topKmh)) && !PICKS.some(([c]) => GROUPS.old.cars.includes(c)), `three cars: ${PICKS.map(([c]) => `${CARS[c].name} ${CARS[c].topKmh}`).join(", ")}, none of them your old one`);
  check(metWords({ by: 2, passed: 0, won: 1, lost: 1 }) === "went past you twice, you won 1 of 2" && metWords({ by: 0, passed: 0, won: 0, lost: 0 }) === null, "the end card's words");
}
console.log("9. THE HUNT");
{
  const runs = [4, 10, 11, 12, 13, 16].map((n) => blocked("green", n, { kmh: 140 })), past = runs.filter((r) => r.why === "past"), quick = past.filter((r) => r.s <= 12), moves = runs.reduce((n, r) => n + r.changes, 0);
  check(past.length >= 5 && quick.length >= 3, `a green racer blocked at 140 km/h got past in ${past.length} of 6, ${quick.length} of them within 12 s (${runs.map((r) => `${r.why} ${r.s}`).join(", ")})`);
  check(moves >= 15, `${moves} lane changes to do it`);
  check(!runs.some((r) => r.why === "touched"), "none ran into the player");
}
console.log("10. THE CREW");
{
  let short = 0, seen = 0, wrong = 0, spread = [], ran = 0, over = 0, stray = 0;
  for (const seed of [1, 2, 3, 4]) {
    let es = start(seed, PICKS[2][0], { TURN: ["named"], FIRST: 6, EVERY: [90, 90], OLD_AT: 999 }), most = 0; const t0 = es.world.t, bot = threader(CARS[PICKS[2][0]], { pace: withRacers(), wake: true }), known = new Set();
    while (es.world.t - t0 < 45 && !es.end) {
      es = enTick(es, bot(es)); const all = es.world.actors.filter((a) => a.climb), crew = all.filter((a) => a.climb.crew), lead = all.find((a) => !a.climb.crew), pl = me(es.world); most = Math.max(most, crew.length);
      for (const a of crew) { if (!known.has(a.id)) { known.add(a.id); if (Math.abs(relOf(es.world, pl, a).along) < CLIMB.CREW_SIGHT - 5) seen++; if (a.colour !== colourOf("named", lead?.climb.name)) wrong++; } if (!a.crash && a.v * 3.6 > GROUPS.named.kmh * Math.max(CLIMB.BURST, CLIMB.CREW_CATCH) + 1) over++; }
      if (all.some((a) => a.climb.crew && !all.some((b) => b.id === a.climb.crew)) && es.world.t - t0 < 15) stray++;
      if (lead && crew.length === CLIMB.CREW && !es.climb.now && !lead.climb.raced && Math.abs(es.world.t - t0 - 18) < DT / 2) spread.push(...crew.map((a) => Math.abs(relOf(es.world, lead, a).along)));
    }
    if (most !== CLIMB.CREW) short++; if (es.end?.why === "contact") { const c = es.world.crashes.at(-1); if (es.world.actors.some((a) => a.climb && (a.id === c.a || a.id === c.b) && relOf(es.world, me(es.world), a).along < 0)) ran++; }
  }
  spread.sort((a, b) => a - b);
  check(short === 0 && seen === 0 && wrong === 0, `Victor comes with ${CLIMB.CREW} cars in his paint in four runs of four, all put on the road out of sight`);
  check(spread.length >= 6 && spread[spread.length >> 1] < 60, `twelve seconds on, in the traffic, they are still with him: ${spread.map((x) => x.toFixed(0)).join(", ")} m away`);
  check(ran === 0 && over === 0 && stray === 0, "none ran into the player, went over its pace, or came without him");
  /* the rules, on the world of 4 and 5: one leader and two of a crew */
  const two = W.actors.filter((a) => usable(a) && !a.climb).map((a) => ({ a, r: relOf(W, me(W), a) })).filter((x) => x.r.turn < 60 && Math.abs(x.r.along) < 280 && x.a.id !== id).slice(0, 2), ids = two.map((x) => x.a.id);
  const w = { ...W, actors: W.actors.map((a) => (a.id === id ? asClimber(W, near.a, "named", 1, "Victor") : ids.includes(a.id) ? (() => { const c = asClimber(W, a, "named", 2, "Victor's crew"); return { ...c, climb: { ...c.climb, crew: id, i: ids.indexOf(a.id) } }; })() : a)) };
  const on = climbTick({ ...st0, near: { [id]: CLIMB.HOLD_S } }, w, at), now = on.st.now, alone = climbTick({ ...st0, near: { [ids[0]]: CLIMB.HOLD_S } }, w, at).st.now;
  check(two.length === 2 && now?.more?.length === 2 && climbShow(on.st).top === "RACE VICTOR'S CREW" && climbShow(on.st).sub === "4 cars, first to 2 km" && !alone, `company starts a race with all of them: ${climbShow(on.st)?.top}, ${climbShow(on.st)?.sub}`);
  const rel = [near.r.along, ...two.map((x) => x.r.along)], front = Math.max(...rel), ahead = rel.filter((x) => x > 0).length, run = (m, wd = on.world, o = {}) => climbTick({ ...on.st, now: { ...now, ...o } }, wd, { ...at, meDist: at.meDist + m });
  const lost = run(CLIMB.RACE_M - front + 20).result;
  check(run(CLIMB.RACE_M - front - 20).result === null && lost?.won === false && lost.of === 4 && lost.place === 1 + ahead, `the first of any of them over the line wins it, and the player came ${lost?.place} of ${lost?.of}`);
  const wreck = (who) => ({ ...on.world, actors: on.world.actors.map((a) => (who.includes(a.id) ? { ...a, crash: { t: W.t }, v: 0 } : a)) });
  check(run(0, wreck([id])).result === null && run(0, wreck([id, ...ids])).result?.won === true, "the leader wrecked: the race goes on; all of them: won");
  const gone = { gap: 500, id: "x", more: [{ id: "y", gap: CLIMB.DROP + 60, pace: 1 }, { id: "z", gap: 100, pace: 1 }] }, all = { ...gone, more: gone.more.map((m) => ({ ...m, gap: CLIMB.DROP + 60 })) };
  check(run(0, w, gone).result === null && run(0, w, all).result?.why === "dropped", "left behind only when the last of them is out of reach");
  const v = climbView(run(0).st, w, at.meDist);
  check(v.of === 4 && v.place === 1 + ahead && Math.abs(v.gap - front) < 5 && nth(1) === "1st" && nth(2) === "2nd" && nth(3) === "3rd" && nth(5) === "5th", `on screen: ${climbLine(v)}`);
  check(climbLine({ place: 5, of: 5, gap: 388, left: 2000 }).length <= 32 && climbLine({ place: 1, of: 5, gap: -9, left: 400 }) === "1ST OF 5 · 9 m clear · 0.4 km", "and short enough for a narrow phone");
}
console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
