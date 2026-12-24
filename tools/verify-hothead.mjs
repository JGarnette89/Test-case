/* =====================================================================
   RECKLESS DRIVERS (game/hothead.js; Jay, 16 December: rival cars that "just drive like assholes amongst regular traffic (high speed)
   and can occasionally create a wreck you need to avoid", and, of the plan, "Both, reckless first"). What is held:
     1. NONE UNASKED: with `reckless` off no car is ever a hothead and the run's state carries none of their keys; with it on, none while
        the run is at wave 1, and none made in a narrow section (hotTick told `narrow`).
     2. THEY COME, AND NO MORE THAN ALLOWED: over seeds 1-6 at wave 6 hotheads are made on every run that lasts past HOT.FIRST s (seed 6
        ends in contact at 7 s with reckless drivers off too), never more alive at once than
        hotMax(wave), each painted HOT_PAINT and wanting its own hot.v, at least the fastest traffic's speed (the road's x HIGHWAY_TOP) plus OVER.
     3. NEVER THE PLAYER: a lunge never takes the player's car as the car it ignores, and none starts within the fair zone ahead of the
        player (closer than max(ZONE_S x the player's speed, ZONE_MIN), and not behind them).
     4. WRECKS AT MID WAVES: over the same runs, the swimmer bot driving, a hothead is in a crash between two other cars on most runs.
        Measured 16 December: 5 of 5 runs that lasted, 1 of 6 at wave 3 [M]. Held at 3 of 6. 20 December, with the joins fixed and LUNGE_SPAN 300: 4 of 6 [M].
     5. THE LINKS, on the chain's own code (the swimmer queues behind a wreck and is seldom faster than a hothead, so a run seldom
        shows them): a real pass from a run, the car passed made a hothead, is logged smoked, adds LINK_SMOKED and pops SMOKED; the same
        pass of a crashed hothead, or with `reckless` off, does not. A wreck going from ahead to behind beside the player's line within
        DODGE_S s of its crash is DODGED; an older one, one farther across than DODGE_SIDE, or one never ahead is not.
     6. THE CHASE AND THE WARNING (Jay, having played it, 16 December: the warning shows "but it has yet to pass me and tends to just disappear
        after a few seconds"): a hothead behind the player wants at least the player's speed plus CHASE, and its own speed once level or
        ahead; over seeds 1-6 at wave 3, the swimmer driving at FAST of its car's top, most cars warned of come past the player (measured
        4 of 5, the fifth run ending in a crash first [M]; held at 4);
        the warning is held HOLD s for the car last warned of while it is still behind, and not after.
   Sabotaged once each (16 December): hotTick letting the lunge start anywhere from BEHIND m back failed 3 (a lunge in the fair zone);
   hotTick making hotheads in a narrow section failed 1; chainObserve never marking a pass smoked failed 5. lanechange.js lungeAt letting
   the player be the car ignored failed nothing: the fair zone keeps a lunging hothead from ever being level with the player, so the
   player's car is never in reach; 3 holds the count all the same, for the day the zone changes. hotTick without the chase failed 6
   (4 ticks behind the player wanting less). warnRect put back 200 px up, where it was drawn before, failed 7 (on BACK, and on the
   sides' buttons with the toggle on).
     7. THE WARNING CAN BE SEEN, AND COMES IN WAVE 2 (Jay, 16 December: "Drove at 120kmh into wave 3 and never got the warning": the BACK
        button, on the default screen since that day, was drawn over it): the warning's box (glance.js warnRect) is on screen and clear of
        every button and the slider's track at phone sizes, the car anywhere across; HighwayRun draws it there; and from wave 1, the Hatch
        held at 120 km/h, a warning comes on before wave 3 on most runs (measured 4 of 4 [M]; held at 3).
     8. WIDE MOVES (Jay, 17 December: reckless drivers should look "beyond changing lanes just once (or even multiple lanes in one move)"):
        over seeds 1-6 at wave 3, hotheads change two lanes in one move (measured 11 of 40 changes [M]; held at 6), and no other car ever does.
     9. THE SHOULDER (the same message: "They should even be willing to skirt the shoulder if they get really stuck"): a hothead is stuck,
        and the shoulder open to it, only after STUCK_S slow and not changing lane; in a jam made beside a shoulder patch it pulls out, gets
        past the car holding it up and back in without a crash (measured 4 of 5 [M]; held at 4), never under the player's nose; a lane
        car behind it lets it in when it waits at the end, the player never has to, and the player behind gets PLAYER_S at their speed.
   Sabotaged 20 December: hotBehind holding a warning past HOLD failed 6 ("gone after").
   Sabotaged once each (17 December): WIDE off failed 8 (0 of 42); stuck counted mid lane change failed 9's first; planSkirt never
   planning and skirtYields never yielding failed 9's jams and its yield check; the player's PLAYER_S dropped failed 9's last.
   On runs without the drivers who swim (swim.js, 23 December), which are weaving cars too: they have verify-swim.mjs.
   Usage: node tools/verify-hothead.mjs
   ===================================================================== */
import { HOT, HOT_PAINT, hotMax, hotTick, hotBehind, relOf, asHot, hotSpeed } from "../src/game/hothead.js";
import { SKIRT, shoulderSide, skirtOut, skirtYields, skirtStep } from "../src/sim/skirt.js";
import { whatStops } from "../src/sim/crossing.js";
import { clearBetween, lenOf } from "../src/sim/traffic.js";
import { LANE } from "../src/map/format.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { CHAIN, chainObserve, dodgeTrackStep, newDodgeTrack } from "../src/game/chain.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { DT } from "../src/sim/crossing.js";
import { CARS } from "../src/game/cars.js";
import { HIGHWAY_TOP } from "../src/sim/traffic.js";
import { limitAt } from "../src/sim/graph.js";
import { readFileSync } from "node:fs";
import { warnRect, lookRects, lookToggleRect } from "../src/game/glance.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";
import { pauseRect } from "../src/game/pause.js";
import { SLIDER_W } from "../src/iso/controls.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const SEEDS = [1, 2, 3, 4, 5, 6];

/* One 90 s run with the swimmer, watching every tick. */
function run(seed, wave, reckless) {
  const es0 = newEndless(seed, { wave, sections: true, reckless, swim: false });
  const r = { early: 0, last: 0, hot: new Set(), maxLive: 0, badPaint: 0, badWant: 0, keys: 0, lunges: 0, onPlayer: 0, inZone: 0, hotWrecks: 0, smoked: 0, smokedLinks: 0, dodged: 0, slow: 0 };
  const seen = new Set(), lunging = new Set();
  let lastLog = 0;
  const hook = (es) => {
    const w = es.world, pl = w.actors.find((a) => a.player);
    if (!reckless && ("hotAt" in es || "hotN" in es || "reckless" in es)) r.keys++;
    let live = 0;
    r.last = w.t - es0.t0;
    for (const a of w.actors) {
      if (!a.hot) continue;
      if (!a.crash) live++;
      if (!r.hot.has(a.id)) { r.hot.add(a.id); if (es.wave < HOT.FROM_WAVE) r.early++; if (!(a.hot.v >= (limitAt(w.course, a) ?? 27.8) * HIGHWAY_TOP + HOT.OVER - 1e-9)) r.slow++; }
      if (a.colour !== HOT_PAINT) r.badPaint++;
      if (a.v0 !== a.hot.v) r.badWant++;
      if (a.lc?.lunge && !lunging.has(a.id)) {
        lunging.add(a.id); r.lunges++;
        if (a.lc.unseen === pl.id || a.lc.unseen === "player") r.onPlayer++;
        const along = relOf(w, pl, a).along, near = Math.max(HOT.ZONE_S * pl.v, HOT.ZONE_MIN);
        if (along < near && along > -HOT.BEHIND) r.inZone++;
      } else if (!a.lc?.lunge) lunging.delete(a.id);
    }
    r.maxLive = Math.max(r.maxLive, live);
    for (const c of w.crashes ?? []) {
      const k = `${c.t}|${c.a}|${c.b}`; if (seen.has(k)) continue; seen.add(k);
      if (c.a === "player" || c.b === "player" || c.a === pl.id || c.b === pl.id) continue;
      if (r.hot.has(c.a) || r.hot.has(c.b)) r.hotWrecks++;
    }
    const log = es.chainLog ?? [];
    for (const e of log.slice(lastLog)) {
      if (e.kind === "pass" && e.smoked) r.smoked++;
      if (e.kind === "dodge") r.dodged++;
    }
    lastLog = log.length;
  };
  r.end = runEndless(es0, swimmer({}), { maxS: 90, hook })?.end?.why ?? "-";
  return r;
}

console.log("1. NONE UNASKED");
{
  let hot = 0, keys = 0;
  for (const seed of [1, 2]) { const r = run(seed, 6, false); hot += r.hot.size; keys += r.keys; }
  check(hot === 0 && keys === 0, `reckless off, wave 6, seeds 1-2: ${hot} hotheads, ${keys} ticks with their keys in the state`);
  let w1 = 0, later = 0;
  for (const seed of [1, 2]) { const r = run(seed, 1, true); w1 += r.early; later += r.hot.size - r.early; }
  check(hotMax(1) === 0 && w1 === 0, `reckless on, from wave 1, seeds 1-2: hotMax(1) ${hotMax(1)}, ${w1} made at wave 1 (${later} later, once the run reached wave ${HOT.FROM_WAVE})`);
  const es = newEndless(3, { wave: 6, sections: true, reckless: true, swim: false });
  let world = es.world, hotAt = 0, hotN = 0, made = 0;
  for (let i = 0; i < 400; i++) { ({ world, hotAt, hotN } = hotTick({ ...es, hotAt, hotN }, { ...world, t: world.t + i * 0.1 }, 6, true)); made += world.actors.filter((a) => a.hot).length; }
  check(made === 0, `hotTick told the section is narrow makes none (${made} over 40 s of asking)`);
}

console.log("2. THEY COME, 3. NEVER THE PLAYER, 4. WRECKS");
{
  const runs = SEEDS.map((seed) => ({ seed, ...run(seed, 6, true) }));
  console.log("   " + runs.map((r) => `${r.seed}: ${r.hot.size} made, ${r.maxLive} at once, ${r.lunges} lunges, ${r.hotWrecks} hothead wrecks, ${r.smoked} smoked, ${r.dodged} dodged, end ${r.end}`).join("\n   "));
  const sum = (k) => runs.reduce((s, r) => s + r[k], 0);
  const lasted = runs.filter((r) => r.last > HOT.FIRST + 5);
  check(lasted.length >= 5 && lasted.every((r) => r.hot.size > 0), `hotheads made on ${lasted.filter((r) => r.hot.size > 0).length} of the ${lasted.length} runs that lasted past ${HOT.FIRST + 5} s`);
  check(runs.every((r) => r.maxLive <= hotMax(6)), `never more than hotMax(6) = ${hotMax(6)} alive at once (most ${Math.max(...runs.map((r) => r.maxLive))})`);
  check(sum("badPaint") === 0 && sum("badWant") === 0 && sum("slow") === 0, `every hothead painted, wanting its own speed, and wanting at least the fastest traffic's speed plus OVER (${sum("badPaint")}, ${sum("badWant")}, ${sum("slow")} not)`);
  check(sum("lunges") > 0 && sum("onPlayer") === 0, `${sum("lunges")} lunges, ${sum("onPlayer")} ignoring the player's car`);
  check(sum("inZone") === 0, `no lunge starts inside the fair zone around the player (${sum("inZone")} did)`);
  const wrecked = runs.filter((r) => r.hotWrecks > 0).length;
  check(wrecked >= 3, `a hothead wrecks with another car on ${wrecked} of 6 runs (${sum("hotWrecks")} crashes)`);
}

console.log("5. THE LINKS");
{
  /* a real pass, from seed 2 at wave 6 with reckless drivers */
  const pol = swimmer({});
  let es = newEndless(2, { wave: 6, sections: true, reckless: true, swim: false }), got = null;
  for (let i = 0; i < 90 / DT && !es.end && !got; i++) {
    const inp = pol(es), next = enTick(es, inp);
    const pass = (next.chainLog ?? []).slice((es.chainLog ?? []).length).find((e) => e.kind === "pass" && !e.smoked);
    if (pass) got = { es, next, inp, pass }; else es = next;
  }
  check(!!got, `a run has a pass to work from${got ? ` (${got.pass.id})` : ""}`);
  if (got) {
    const { es: e0, next, inp, pass } = got;
    const obs = (state, actors) => chainObserve(state, { me: next.me, world: { ...next.world, actors }, inp, t0: e0.world.t, end: false, dm: next.me.v * DT });
    const as = (f) => next.world.actors.map((a) => (a.id === pass.id ? f(a) : a));
    const plain = obs(e0, next.world.actors), hot = obs(e0, as((a) => ({ ...a, hot: { v: a.v } })));
    const wreck = obs(e0, as((a) => ({ ...a, hot: { v: a.v }, crash: { t: next.world.t - 1 } }))), off = obs({ ...e0, reckless: undefined }, as((a) => ({ ...a, hot: { v: a.v } })));
    const last = (r) => r.chainLog.filter((x) => x.kind === "pass" && x.id === pass.id).at(-1);
    check(plain.chain.links === next.chain.links && !last(plain)?.smoked, "the chain read again reproduces the run's own tick");
    check(!!last(hot)?.smoked && hot.chain.links - plain.chain.links === CHAIN.LINK_SMOKED && hot.pop?.word === "SMOKED", `the car made a hothead: logged smoked, ${hot.chain.links - plain.chain.links} more link, pop ${hot.pop?.word}`);
    check(!last(wreck)?.smoked && !last(off)?.smoked && off.chain.links === plain.chain.links, "a crashed hothead, or the run without reckless drivers: no SMOKED");
  }
  const me = { id: "me", x: 0, y: 0, rot: 0, length: 4.5 }, at = (x, y, t = 10) => ({ id: "w", x, y, rot: 90, length: 4.5, crashT: t });
  const past = (w, t) => { let d = newDodgeTrack(), out = []; for (const x of [20, 5, -6]) { const r = dodgeTrackStep(d, me, [{ ...w, x }], t); d = r.dt; out = r.dodged; } return out; };
  check(past(at(0, 3), 12).join() === "w", "a wreck 2 s old passed 3 m across: DODGED");
  check(!past(at(0, 3), 10 + CHAIN.DODGE_S + 1).length, `one older than DODGE_S (${CHAIN.DODGE_S} s): not`);
  check(!past(at(0, CHAIN.DODGE_SIDE + 1), 12).length, `one farther across than DODGE_SIDE (${CHAIN.DODGE_SIDE} m): not`);
  check(!dodgeTrackStep(newDodgeTrack(), me, [at(-6, 3)], 12).dodged.length, "one never seen ahead: not");
}

console.log("6. THE CHASE AND THE WARNING");
const FAST = 0.95;   // of the car's top: a player near flat out, as Jay drives [instrument]
{
  let behindBad = 0, aheadBad = 0, behindN = 0, aheadN = 0, warned = 0, passed = 0, held = null;
  const notes = [];
  for (const seed of SEEDS) {
    const es0 = newEndless(seed, { wave: 3, sections: true, reckless: true, swim: false });
    const H = {};
    let prev = null;
    runEndless(es0, swimmer({ car: CARS[es0.car], aimOfTop: FAST }), { maxS: 90, hook: (es) => {
      const w = es.world, pl = w.actors.find((a) => a.player);
      for (const a of w.actors) {
        if (!a.hot || a.crash) continue;
        const along = relOf(w, pl, a).along;
        if (along < 0) { behindN++; if (a.hot.v < pl.v + HOT.CHASE - 1e-9) behindBad++; }
        else { aheadN++; if (a.hot.v !== a.hot.base) aheadBad++; }
        if (H[a.id] && !H[a.id].past && along > 0) H[a.id].past = true;
      }
      const b = hotBehind(w, prev);
      if (b) H[b.id] ??= { past: false };
      /* REVISED 20 December 2026: the case is one where the car does not qualify at HOLD on either. The check moves the clock and not the cars, and the clock alone moves a car part way through a
         lane change (sim/crossing.js poseOf), so a car out of the warning for a moment there could qualify again at the later time, and "gone after" then read the car's own warning as the held one. */
      if (!held && prev && !hotBehind(w) && b && !hotBehind({ ...w, t: prev.at + HOT.HOLD + 0.1 })) held = { w, prev };
      prev = b;
    } });
    for (const [id, h] of Object.entries(H)) { warned++; if (h.past) passed++; notes.push(`${seed}:${id} ${h.past ? "past" : "not past"}`); }
  }
  console.log("   " + notes.join(" | "));
  check(behindN > 0 && behindBad === 0, `behind the player, a hothead wants at least the player's speed plus CHASE (${behindBad} of ${behindN} ticks not)`);
  check(aheadN > 0 && aheadBad === 0, `level or ahead, its own speed (${aheadBad} of ${aheadN} ticks not)`);
  check(warned >= 4 && passed >= 4, `${passed} of ${warned} cars warned of came past the player`);
  check(!!held, "the case arose: a warning held while its car no longer qualifies");
  if (held) {
    const { w, prev } = held, later = { ...w, t: prev.at + HOT.HOLD + 0.1 };
    check(hotBehind(w, prev)?.id === prev.id && !hotBehind(later, prev), `held for the same car within HOLD (${HOT.HOLD} s), gone after`);
  }
}

console.log("7. THE WARNING CAN BE SEEN, AND COMES IN WAVE 2");
{
  /* The box: on screen, clear of every button and the slider's track, at phone sizes from 360 to 430 px wide, the car anywhere across. */
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let bad = [], n = 0, badN = 0;
  for (const size of [{ w: 360, h: 640 }, { w: 360, h: 780 }, { w: 390, h: 844 }, { w: 412, h: 915 }, { w: 430, h: 932 }]) for (let across = -12; across <= 12; across += 0.5) {
    const r = warnRect(size, across), slider = { x: size.w - SLIDER_W, y: 0, w: SLIDER_W, h: size.h };
    n++;
    const was = bad.length;
    for (const o of [...lookRects(size), lookToggleRect(), ...signalRects(size), hornRect(size), pauseRect(size), slider]) if (overlap(r, o)) bad.push(`${size.w}x${size.h} across ${across}: on ${o.kind ?? "slider"}`);
    if (r.x < 0 || r.x + r.w > size.w || r.y < 0) bad.push(`${size.w}x${size.h} across ${across}: off screen`);
    if (bad.length > was) badN++;
  }
  check(bad.length === 0, `the warning's box is clear of the look row, the toggle, the signals, the horn, pause and the slider (${badN} of ${n} placements not${bad.length ? ": " + bad.slice(0, 3).join("; ") : ""})`);
  /* ...and the screen draws it there. */
  const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  check(/wr = warnRect\(size, hb\.across\), cx = wr\.cx, cy = wr\.y;/.test(src), "HighwayRun draws the warning at warnRect");
  /* Jay's drive (16 December: "Drove at 120kmh into wave 3 and never got the warning"): from wave 1, the Hatch held at 120 km/h, a warning comes on before wave 3. Measured 4 of 4 [M]; held at 3. */
  let warnedBy3 = 0;
  const notes = [];
  for (const seed of [1, 2, 3, 4]) {
    const es0 = newEndless(seed, { car: "hatch", sections: true, reckless: true, swim: false });
    let prev = null, at = null, w3 = false;
    runEndless(es0, swimmer({ car: CARS.hatch, aimOfTop: 120 / 3.6 / CARS.hatch.top }), { maxS: 150, hook: (es) => {
      if (es.wave >= 3) w3 = true;
      prev = hotBehind(es.world, prev);
      if (prev && at == null && !w3) at = es.world.t - es0.t0;
    } });
    if (at != null) warnedBy3++;
    notes.push(`${seed}: ${at != null ? `warned at ${at.toFixed(0)} s` : "none before wave 3"}`);
  }
  console.log("   " + notes.join(" | "));
  check(warnedBy3 >= 3, `at 120 km/h from wave 1, a warning before wave 3 on ${warnedBy3} of 4 runs`);
}

console.log("8. WIDE MOVES, PLAIN CARS NEVER");
{
  /* Jay, 17 December: "looking beyond changing lanes just once (or even multiple lanes in one move)". A change is wide when the old lane's
     offset is more than one and a half lanes. Over seeds 1-6 at wave 3, the swimmer driving, 90 s: measured 18 wide changes by hotheads [M]
     (17 December, 2 to 7 a run over 240 s at waves 3 and 5); held at 6. No other car ever makes one. */
  let hotWide = 0, plainWide = 0, hotLc = 0;
  const seen = new Set();
  for (const seed of SEEDS) {
    runEndless(newEndless(seed, { wave: 3, sections: true, reckless: true, swim: false }), swimmer({}), { maxS: 90, hook: (es) => {
      for (const a of es.world.actors) {
        if (!a.lc || a.player) continue;
        const k = `${seed}|${a.id}|${a.lc.t0}`; if (seen.has(k)) continue; seen.add(k);
        const wide = Math.abs(a.lc.L0 ?? 0) > 1.5 * LANE;
        if (a.hot) { hotLc++; if (wide) hotWide++; } else if (wide) plainWide++;
      }
    } });
  }
  check(hotWide >= 6, `hotheads change two lanes in one move ${hotWide} times of ${hotLc} changes`);
  check(plainWide === 0, `no other car ever does (${plainWide})`);
}

console.log("9. THE SHOULDER");
{
  /* Jay, 17 December: they "should even be willing to skirt the shoulder if they get really stuck".
     The rule, on hotTick's own code: stuck counts only while slow and not changing lane, and the shoulder is open to them only after STUCK_S. */
  const es = newEndless(3, { wave: 6, sections: true, reckless: true, swim: false });
  const pl = es.world.actors.find((a) => a.player);
  const lane = es.world.actors.find((a) => !a.player && a.route && relOf(es.world, pl, a).along > 60);
  const hot0 = asHot(es.world, lane, 40);
  const tick = (a, t) => hotTick({ ...es, hotAt: 1e9, hotN: 0 }, { ...es.world, t, actors: es.world.actors.map((x) => (x.id === a.id ? a : x)) }, 6, false).world.actors.find((x) => x.id === a.id);
  let slow = { ...hot0, v: 5 }, quick = { ...hot0, v: 38 }, mid = { ...hot0, v: 5, lc: { t0: 0, T: 3, L0: 3.6 } };
  for (let i = 0; i * DT < HOT.STUCK_S + 0.2; i++) { slow = tick(slow, es.world.t + i * DT); quick = tick(quick, es.world.t + i * DT); mid = tick({ ...mid, lc: { t0: 0, T: 3, L0: 3.6 } }, es.world.t + i * DT); }
  check(slow.hot.skirt && !quick.hot.skirt && !mid.hot.skirt, `stuck after STUCK_S (${HOT.STUCK_S} s) below STUCK_SHARE of their speed: slow ${slow.hot.skirt}, at speed ${quick.hot.skirt}, changing lane ${mid.hot.skirt}`);

  /* A jam, made: a hothead ready to skirt in the lane beside a shoulder patch, held behind its lane slowed to a crawl for 250 m.
     Seeds where the case arises with the swimmer driving; measured 5 of 5 planned, out, past at least one car and back in, no contact [M]. */
  const posOf = (w, a) => { const L = w.course.at[a.k ?? 0].layout, p = L.paths[a.route]; if (!p) return -1; const leg = L.legs[a.s > p.clearAt ? p.to : p.from]; return leg?.pos ?? leg?.lane; };
  const jam = (seed) => {
    const r = { made: false, planned: false, out: false, back: false, passed: new Set(), hit: false, underPlayer: 0 };
    let id = null, startS = null;
    const look = (es, set) => {
      const w = es.world, pl = w.actors.find((a) => a.player);
      if (!id && w.t > 3) {
        for (const a of w.actors) {
          if (a.player || a.hot || a.crash || a.lc || (a.kind ?? "car") !== "car" || a.route == null || posOf(w, a) !== 0) continue;
          const L = w.course.at[a.k ?? 0].layout, p = L.paths[a.route], along = relOf(w, pl, a).along;
          if (along < 80 || along > 300 || shoulderSide(L, p, a, 10) !== -1 || shoulderSide(L, p, a, 100) !== -1) continue;
          const v = whatStops(a, w); if (!(v.gap < 40) || !v.leader || v.leader.id === "line") continue;
          id = a.id; r.made = true;
          set({ ...es, world: { ...w, actors: w.actors.map((x) => {
            if (x.id === id) { const h = asHot(w, x, hotSpeed("hatch", limitAt(w.course, x) ?? 27.8)); return { ...h, hot: { ...h.hot, stuck: HOT.STUCK_S, skirt: true } }; }
            const d = x.player || x.route == null ? -1 : relOf(w, pl, x).along - along;
            return d > 5 && d < 250 && posOf(w, x) === 0 ? { ...x, v0: 4 } : x;
          }) } });
          return;
        }
        return;
      }
      const h = w.actors.find((a) => a.id === id); if (!h) return;
      /* passed: a car of its lane in front of it when it pulled out, behind it since */
      const ahead = (a) => relOf(w, pl, a).along - relOf(w, pl, h).along;
      if (h.skirt) { r.planned = true; if (!startS) startS = new Set(w.actors.filter((a) => a.id !== h.id && !a.player && a.route != null && posOf(w, a) === 0 && ahead(a) > 0 && ahead(a) < 80).map((a) => a.id)); if (skirtOut(h)) r.out = true; }
      if (startS) for (const a of w.actors) if (startS.has(a.id) && ahead(a) < -lenOf(a)) r.passed.add(a.id);
      else if (r.planned && !r.back) r.back = true;
      if (h.crash && (r.planned && !r.back)) r.hit = true;
      /* coming back in: never under the player's nose */
      if (h.skirt?.s2 != null && h.skirt.s2 === h.s) { const b = w.actors.find((a) => a.player && posOf(w, a) === 0 && a.s < h.s && h.s - a.s < 60); if (b && clearBetween(h.s - b.s, b, h) < SKIRT.PLAYER_S * b.v) r.underPlayer++; }
    };
    /* runEndless's loop, with the jam made in it once */
    const pol = swimmer({ car: CARS.hatch, aimOfTop: 0.8 });
    let es = newEndless(seed, { car: "hatch", sections: true, reckless: true, pace: true }), put = null;
    for (let i = 0; i < 40 / DT && !es.end; i++) { look(es, (x) => { put = x; }); if (put) { es = put; put = null; } es = enTick(es, pol(es)); }
    return r;
  };
  const runs = [4, 8, 26, 28, 29].map((seed) => ({ seed, ...jam(seed) }));
  console.log("   " + runs.map((r) => `${r.seed}: ${r.made ? `${r.planned ? "skirted" : "never skirted"}, ${r.out ? "out" : "never out"}, ${r.passed.size} passed, ${r.back ? "back in" : "still out"}${r.hit ? ", CRASHED" : ""}` : "no case"}`).join(" | "));
  const good = runs.filter((r) => r.planned && r.out && r.back && r.passed.size > 0 && !r.hit).length;
  check(good >= 4, `out on the shoulder, past the crawling lane and back in, without a crash, on ${good} of ${runs.length} jams`);
  check(runs.every((r) => r.underPlayer === 0), `never back in under the player's nose (${runs.reduce((s, r) => s + r.underPlayer, 0)} times)`);
  /* ...and its rules for getting back in, on skirt.js's own code: the player behind is given PLAYER_S at their speed; a lane car
     right behind a skirter waiting at the end lets it in; the player, or a car already beside it, does not. */
  const L = es.world.course.at[lane.k ?? 0].layout, me = { ...lane, v: 0, skirt: { side: -1, off: 4, s0: lane.s - 40, s1: lane.s - 30, end: lane.s + 14, s2: null, s3: null, wait: true } };
  const behind = (d, extra) => ({ ...lane, id: "b", s: lane.s - d, v: 0, ...extra });
  check(skirtYields(behind(10), me, L) && !skirtYields(behind(10, { player: true }), me, L) && !skirtYields(behind(2), me, L) && !skirtYields(behind(10), { ...me, skirt: { ...me.skirt, wait: false } }, L), "a lane car 10 m back lets a waiting skirter in; the player, a car beside it, or a skirter not waiting: no");
  const stepWith = (b, m = me) => skirtStep({ ...es.world, actors: [m, b] }, m, L);
  const rolling = { ...me, v: 10, skirt: { ...me.skirt, wait: false } };
  check(stepWith(behind(9))?.s2 != null && stepWith(behind(9, { player: true, v: 25 }))?.s2 == null, "with a stopped lane car 9 m back it goes in; with the player there at 25 m/s it does not");
  check(stepWith(behind(9, { v: 10 }), rolling)?.s2 != null && stepWith(behind(9, { player: true, v: 10 }), rolling)?.s2 == null, "rolling at 10 m/s, a lane car 9 m back at the same speed: in; the player there: not (PLAYER_S at their speed)");
}

console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
