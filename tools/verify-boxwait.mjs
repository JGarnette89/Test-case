/* =====================================================================
   A LEFT-TURNER WAITING IN THE BOX (slice 11b; the maintainer: on a plain green the left-turner waits IN the intersection and yields to the oncoming -- it does
   not own the intersection by standing in it; sitting there after the light has ended and holding up the cross traffic is the violation).

   The sim's three changes (drive.js `waitingLeft`, crossing.js blockedBy, events.js blockingBox) are held here with a SCRIPTED PLAYER, no game code but the round
   map's data: a player brought to rest in the box on a left at a signal (one metre short of where its body first touches the oncoming, crossing.js
   firstOncomingTouch minus the sim's own metre), through stepDriver and step as the screen calls them.

   (i)   oncoming traffic on its green passes it: no oncoming straight or right car is held by it, and none stops short of its line;
   (ii)  when the light has ended and the oncoming traffic has stopped, a cross driver on its green WAITS for it (the car in the box finishes);
   (iii) `blockingBox` is not said during the wait, and IS said for a player standing in the box going straight;
   (iv)  with no player, the traffic on a signal map is tick for tick what it was: three worlds hashed on the code BEFORE the change, the hashes stated below.

   Every negative line carries its own line asserting the case arose.
   ===================================================================== */
import { worldFor, playerContact, PREROLL } from "../src/sim/scene.js";
import { step, DT, AT_REST, atNode, blockedBy, conflictOf, firstOncomingTouch } from "../src/sim/crossing.js";
import { stepDriver, withDriver } from "../src/sim/drive.js";
import { afterContact } from "../src/sim/contact.js";
import { detect, newEventState } from "../src/sim/events.js";
import { DEFAULT_MERGE_TOLERANCE } from "../src/sim/lanechange.js";
import { sliderFor } from "../src/sim/player.js";
import { movementLight } from "../src/sim/signal.js";
import { signalCrossroads } from "../src/game/rounds.js";
import { worldHash, HASHED } from "./lib/box-hash.mjs";

let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };

/* One tick, as roundTick makes it: the player's step, the world's, contact, what was noticed. Returns the new { me, world, state, events }. */
function tick(st, input) {
  const prev = { me: st.me, world: st.world };
  let me = stepDriver({ ...st.me, signal: input.signal }, { steer: input.steer, slider: input.slider, assist: 0, power: 1 }, st.world, DT);
  const w = step(withDriver(st.world, me));
  const c = playerContact(w, me);
  let world = c.world;
  const { events, state } = detect(prev, { me, world, hit: c.hit, contact: c }, st.state);
  me = afterContact(me, c, world).me;
  world = withDriver(world, me);
  return { me, world, state, events: [...st.events, ...events], contact: st.contact || !!c.fresh?.length || !!c.hit };
}
const steerOf = (me) => -(me.off ?? 0) * 0.25 - (me.psi ?? 0) * 2.5;
/* To rest at centre `P` (creeping the last metres), then held. */
function toward(me, P) {
  const d = P - me.s, vt = d > 0.1 ? Math.max(0.4, Math.min(8, Math.sqrt(2 * 1.5 * d))) : 0;   // a profile that brakes at 1.5 m/s^2 [instrument]
  const a = Math.max(-5, Math.min(1.0, (vt - me.v) * 3));
  return { steer: steerOf(me), slider: d < 0.05 && me.v < 0.3 ? -0.3 : sliderFor(a, me.v, me.grade ?? 0, 1) };
}
const worldOf = (seed, cars) => worldFor(seed, 50, 2.0, true, cars, signalCrossroads(), { road: "S", end: "end" }, false, false, { checks: false, mergeTolerance: DEFAULT_MERGE_TOLERANCE, preroll: PREROLL });
const lightOf = (L, route, w) => movementLight(L.signal, L.legs[L.paths[route].from].base, L.paths[route].intent, w.t, w.lights?.[0]?.live ?? null);
/* The route out of the south leg for a movement. */
const routeOf = (L, intent) => L.routesFrom("S|end#0").find((r) => L.paths[r].intent === intent);

console.log("\n0. THE SCRIPTED PLAYER ARRIVES");
const arrivals = [];   // { seed, st, L, route, P, light }
{
  for (const [seed, cars] of [...Array(500)].map((_, i) => [i + 1, [4, 8, 12, 20][i % 4]])) {
    if (arrivals.length >= 200) break;
    const r = worldOf(seed, cars); let st = { me: r.me, world: r.world, state: newEventState(), events: [], contact: false };
    const L = st.world.course.at[0].layout, route = routeOf(L, "left"), touch = firstOncomingTouch(L, route), P = touch - 1;
    let ok = false;
    for (let i = 0; i < 60 * 20 && !st.contact; i++) {
      st = tick(st, { ...toward(st.me, P), signal: "left" });
      if (i > 20 && st.me.v < AT_REST && Math.abs(st.me.s - P) < 0.5) { ok = true; break; }
    }
    if (ok && !st.contact && lightOf(L, st.me.route, st.world) === "green") arrivals.push({ seed: `${seed}/${cars}`, st, L, route, P });
  }
  const L0 = arrivals[0]?.L;
  check(arrivals.length >= 20, `EXPOSURE: ${arrivals.length} scripted players came to rest in the box on a left, on a green, untouched (at least 20) [M, this run]`);
  check(arrivals.every((a) => a.st.me.route === a.route && a.st.me.s < firstOncomingTouch(a.L, a.route) && a.st.me.s > a.L.paths[a.route].stopAt), "each is past its stop line and short of where its body first touches the oncoming (crossing.js firstOncomingTouch)");
  check(arrivals.every((a) => a.st.me.waitingLeft === true), "the sim marks each of them waitingLeft (drive.js)");
  void L0;
}

console.log("\n1. (i) THE ONCOMING TRAFFIC PASSES");
const held = [];    // the states after a hold, for (ii)
{
  let passed = 0, heldTicks = 0, stoppedShort = 0, ticks = 0, seeds = 0, leftsHeld = 0;
  for (const A of arrivals) {
    let st = A.st; const L = A.L, seen = new Map(); seeds++;
    for (let i = 0; i < 12 * 20 && !st.contact; i++) {
      if (lightOf(L, st.me.route, st.world) !== "green") break;
      st = tick(st, { ...toward(st.me, A.P), signal: "left" }); ticks++;
      for (const a of atNode(st.world, st.world.actors, 0)) {
        if (a.player || a.shadow || !a.route || !L.paths[a.route].from.startsWith("N|") || L.paths[a.route].intent === "left") continue;
        const q = L.paths[a.route], r = seen.get(a.id) ?? { rolling: a.s < q.stopAt, crossed: false, stopped: false };
        if (conflictOf(L, st.me.route, a.route) && blockedBy(a, st.me, L, 1, st.world.t)) heldTicks++;
        if (a.s > q.stopAt) r.crossed = true;
        if (a.v > 1) r.moved = true;
        /* a car that was MOVING and came to rest short of its line with NOBODY AHEAD of it (a car standing at its line from the red, waiting to start on the green, did not stop for anybody; and a car queued behind another on its own approach behind another -- an oncoming left-turner waiting for its own gap -- is a queue, not a yielding) */
        if (r.moved && a.v < AT_REST && a.s < q.stopAt - 1 && !st.world.actors.some((b) => b.id !== a.id && !b.player && !b.shadow && b.route && L.paths[b.route].from === q.from && b.s > a.s && b.s - a.s < 25)) r.stopped = true;
        seen.set(a.id, r);
      }
    }
    for (const r of seen.values()) if (r.rolling) { if (r.crossed) passed++; if (r.stopped) stoppedShort++; }
    held.push({ ...A, st, heldFor: ticks });
  }
  check(seeds >= 20 && st0(arrivals), `EXPOSURE: the oncoming was read over ${ticks} ticks in ${seeds} holds`);
  check(passed >= 30, `EXPOSURE: ${passed} oncoming straight or right cars, short of their line when first seen, crossed it during a hold on their green, first seen short of it (at least 30) [M, this run]`);
  check(heldTicks === 0, `no oncoming straight or right car is held by the waiting player: blockedBy(oncoming, player) is false on every one of the ${ticks} ticks (${heldTicks} true)`);
  check(stoppedShort === 0, `...and none stopped short of its line (${stoppedShort} of the ${passed + stoppedShort > 0 ? "rolling ones" : "none"})`);
  void leftsHeld;
}
function st0(a) { return a.length > 0; }

console.log("\n2. (ii) THE LIGHT ENDS, THE ONCOMING STOPS: A CROSS DRIVER ON ITS GREEN WAITS FOR THE CAR IN THE BOX");
{
  let cases = 0, entered = 0, finished = 0, cleanAfter = 0, goes = 0; const detail = [];
  for (const H of held.slice(0, 50)) {   // the first 50 holds: each runs up to 45 s of sim [cap, to keep the check short]
    let st = H.st; const L = H.L;
    /* Hold until a cross driver with a green is short of its line, at rest, held by the player (blockedBy), for 1.5 s -- or 45 s. */
    let waitFor = 0, cross = null, ready = false;
    for (let i = 0; i < 45 * 20 && !st.contact; i++) {
      st = tick(st, { ...toward(st.me, H.P), signal: "left" });
      if (st.me.v >= AT_REST) break;
      const c = atNode(st.world, st.world.actors, 0).find((a) => !a.player && !a.shadow && a.route && !L.paths[a.route].from.startsWith("N|") && !L.paths[a.route].from.startsWith("S|") && !a.going && a.s < L.paths[a.route].stopAt && a.v < AT_REST && lightOf(L, a.route, st.world) === "green" && conflictOf(L, st.me.route, a.route) && blockedBy(a, st.me, L, 1, st.world.t));
      /* ...and the way is open for the player to GO: no car at the node holds it (blockedBy, as the sim asks of every driver) -- a human does not turn into a car that is already crossing. */
      if (c) { cross = c; waitFor += DT; if (waitFor >= 1.5 && !atNode(st.world, st.world.actors, 0).some((a) => a.id !== st.me.id && blockedBy({ ...st.me, caution: 1 }, a, L, 1, st.world.t))) { ready = true; break; } } else waitFor = 0;
    }
    if (!cross || !ready) continue;
    cases++; goes++;
    /* It waited: it did not cross its line while the player stood. Now the player finishes the turn. */
    const q = L.paths[cross.route];
    const crossNow = () => st.world.actors.find((a) => a.id === cross.id);
    entered += crossNow().s > q.stopAt ? 1 : 0;
    const clear = L.paths[st.me.route].clearAt, out = clear + 5;   // the tail is clear of the whole region 5 m past the box [instrument]
    let t = 0;
    while (!st.contact && st.me.s < out && t < 20 * 20) { t++; const v = st.me.v, a = Math.max(-1, Math.min(2.5, (5 - v) * 0.8)); st = tick(st, { steer: steerOf(st.me), slider: sliderFor(a, v, st.me.grade ?? 0, 1), signal: "left" }); if (crossNow() && crossNow().s > q.stopAt && st.me.s < clear - 6) { entered += 1; break; } }
    if (st.me.s >= out && !st.contact) finished++;
    detail.push(`#${H.seed}`);
    /* and once the car is out of the box the cross driver is no longer held by it. */
    if (st.me.s >= out && crossNow() && !blockedBy(crossNow(), st.me, L, 1, st.world.t)) cleanAfter++;
  }
  console.log(`        ${cases} holds had a cross driver with its own green standing held by the player's car for 1.5 s: ${detail.join(" ")} [M, this run]`);
  check(cases >= 3, `EXPOSURE: ${cases} holds in which a cross driver on its green waited for the car in the box (at least 3)`);
  check(cases > 0 && entered === 0, `none of them crossed its line while the player stood in the box or was finishing the turn (${entered} did)`);
  check(cases > 0 && finished === cases, `the car in the box finished its turn clear of the box in every one, with no contact (${finished} of ${cases})`);
  check(cases > 0 && cleanAfter === cases, `and once it is out of the box the cross driver is no longer held by it (${cleanAfter} of ${cases})`);
}

console.log("\n3. (iii) blockingBox");
{
  let leftSeeds = 0, said = 0, heldSecs = 0;
  for (const A of arrivals.slice(0, 50)) {
    let st = A.st; st = { ...st, events: [], state: st.state };
    let n = 0;
    for (let i = 0; i < 6 * 20 && !st.contact; i++) { st = tick(st, { ...toward(st.me, A.P), signal: "left" }); if (st.me.v < AT_REST && st.me.waitingLeft) n++; }
    if (n * DT >= 4) { leftSeeds++; heldSecs += n * DT; }
    if (st.events.some((e) => e.id === "blockingBox")) said++;
  }
  check(leftSeeds >= 10, `EXPOSURE: ${leftSeeds} players waited at rest in the box on a left for at least 4 s of a 6 s hold (${heldSecs.toFixed(0)} s in all; at least 10 seeds), long past BLOCK's 2 s`);
  check(leftSeeds > 0 && said === 0, `blockingBox is not said during the wait (${said} of ${arrivals.length} holds said it)`);
  /* The same box, a straight car standing in it. */
  let straight = 0, straightSaid = 0, straightMarked = 0;
  for (let seed = 1; seed <= 30 && straight < 8; seed++) {
    const r = worldOf(seed, 4); let st = { me: r.me, world: r.world, state: newEventState(), events: [], contact: false };
    const L = st.world.course.at[0].layout, route = routeOf(L, "straight"), P = L.paths[route].stopAt + 3;
    let rest = false;
    for (let i = 0; i < 40 * 20 && !st.contact; i++) { st = tick(st, { ...toward(st.me, P), signal: null }); if (st.me.v < AT_REST && Math.abs(st.me.s - P) < 0.5 && i > 20) { rest = true; break; } }
    if (!rest || st.contact) continue;
    st = { ...st, events: [] };
    for (let i = 0; i < 4 * 20 && !st.contact; i++) { st = tick(st, { ...toward(st.me, P), signal: null }); if (st.me.waitingLeft) straightMarked++; }
    straight++; if (st.events.some((e) => e.id === "blockingBox")) straightSaid++;
  }
  check(straight >= 5, `EXPOSURE: ${straight} straight players came to rest 3 m past the line, in the box (at least 5)`);
  check(straightMarked === 0, `a straight car is never waitingLeft (${straightMarked} ticks)`);
  check(straight > 0 && straightSaid === straight, `blockingBox IS said for a player standing in the box going straight (${straightSaid} of ${straight})`);
}

console.log("\n4. (iv) NO PLAYER: THE TRAFFIC ON A SIGNAL MAP IS TICK FOR TICK WHAT IT WAS");
{
  /* Made on the code BEFORE the change (blockedBy, drive.js and events.js untouched), by tools/lib/box-hash.mjs: sha1 over every actor's (tick, id, node, route, s, v, going, stoppedAt) each tick. */
  const BEFORE = ["8e72b266d4fb3ab275b62e256ca9adbed9830b22", "ffa624e85f0bced72e48feacfece9613ef69994c", "83dc42ce46e036b9957372a9049518c2e811bc6c"];
  HASHED.forEach((h, i) => {
    const r = worldHash(h.map(), h.seed, h.cars, h.secs);
    check(r.sha === BEFORE[i], `${h.name}: ${r.actors} actors, hash ${r.sha.slice(0, 12)} ${r.sha === BEFORE[i] ? "equals" : "DIFFERS FROM"} the pre-change ${BEFORE[i].slice(0, 12)} [M, this run]`);
    check(r.lefts >= 5 && r.signalled, `EXPOSURE: ${r.lefts} left turns by the traffic at a signal were in that run (at least 5)`);
  });
}

console.log(`\n${failed === 0 ? "ALL PASSED" : `${failed} FAILED`}`);
process.exit(failed ? 1 : 0);
