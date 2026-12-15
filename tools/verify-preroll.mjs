/* =====================================================================
   THE WINDOW IS FILLED BEFORE THE PLAYER HAS THE WHEEL (DECISIONS 10.93; Jay, 14 November: "it took about a minute of driving before the road was filled"). Shaping places one car a tick and starts only once a player is on the map, so the world opened with a handful of cars within 1.5 km of him.
   `worldFor`'s `preroll` option runs seconds of the shaped world with the player standing; only the screen asks for it (`sceneFor`). Expectations are literals:

     1. IT FILLS THE WINDOW: on the five-lane road at its own 100 cars, the cars within 1.5 km of the player go from under 15 to at least 70 (measured 5-8 to 81-95, eight seeds).
     2. IT COSTS NOBODY A CRASH, ON THE STARTS PLAYERS GET (retargeted 15 Dec 2026, Jay: "Make sure you're looking at the right thing"): no crash in the pre-roll of Endless (game/endless.js newEndless, 8 seeds) or of the highway round
        (game/highway.js newHighway, its drive mode, 8 seeds at each level), and the player is never hit. Both begin MERGED, on the main line. It used to be asked of the developer map's on-ramp start (test-highway-gen and kin,
        `sceneFor`), which no player sees and where it was red from 19 November: the pacer (sim/scene.js pacerStep) has no car following, so on the slip road it drives THROUGH a slower car, which then finds the player 0 m
        ahead, brakes at 6 m/s^2 and is rear-ended (seed 3, t 33 s; DECISIONS 10.144 put it down to the stopped-joiner family, wrongly). That start is not held to this any more; the pacer is unchanged, because a pacer
        that follows its leader there leaves the developer start behind the slip road's queue (72 to 87% of the median on 3 of 18 starts), and nobody plays that start.
     3. IT CHANGES NOTHING ELSEWHERE: on a map that does not ask for shaping, and with `preroll` 0, the world is the world it was, car for car -- so every check that builds one through `worldFor` is unmoved.
     4. THE SCREEN ASKS FOR IT, and the worker builds the same world: `sceneFor` passes `preroll: PREROLL` in the args the worker is given (read from the source, because the screen is JSX and cannot be loaded here), and PREROLL is between 10 and 20 seconds.
     5. THE START IS A MOVING ONE, ON THE SAME STARTS AS 2: after the pre-roll the player is moving at at least 90% of the stream's median speed, and at least 10% of the moving cars are slower than him (the standing start had none).
        (Measured on main 92c15f3, 15 Dec: 0.95 to 1.12 of the median, 34 to 83% of the cars slower.)
   Sabotage: the pre-roll made a no-op fails 1; the screen's `preroll` removed fails 4; the player left standing (ROLL 0, 15 Dec: all eight lines of 5 fired) fails 5. Section 2's count is the one that fired on the developer start (test-highway-gen seed 3, one crash); on the game's starts neither a standing player (ROLL 0) nor a pacer at 1.6 times the limit made one, so it has no sabotage of its own there. Usage: node tools/verify-preroll.mjs
   ===================================================================== */
// THE FILES THIS CHECK READS AS TEXT, which the import graph cannot see (18 Nov 2026: the Sharpness chip rewrote a line of MapRoad.jsx that verify-framemeter greps, and the derived set missed it, so the change shipped with this check red; see DECISIONS 10.129):
// check-input: ../src/apps/MapRoad.jsx
import { readFileSync } from "node:fs";
import { TEST_MAPS } from "../src/map/samples.js";
import { worldFor, PREROLL } from "../src/sim/scene.js";
import { poseOf } from "../src/sim/crossing.js";
import { newEndless } from "../src/game/endless.js";
import { newHighway, highwayType } from "../src/game/highway.js";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const raw = (id) => TEST_MAPS.find((m) => m.id === id).build();
const near = (w, me) => { const p = poseOf(w, me); return w.actors.filter((a) => !a.player && !a.parked && Math.hypot(poseOf(w, a).x - p.x, poseOf(w, a).y - p.y) < 1500).length; };
const make = (id, seed, preroll) => worldFor(seed, 50, 2.0, true, null, raw(id), raw(id).sections?.[0]?.start ?? null, false, false, preroll == null ? {} : { preroll });

console.log("1. IT FILLS THE WINDOW");
{
  const a = make("test-highway-gen-wide", 1, null), b = make("test-highway-gen-wide", 1, 15);
  const n0 = near(a.world, a.me), n1 = near(b.world, b.me);
  check(n0 < 15 && n1 >= 70, `five lanes at 100 cars: ${n0} cars within 1.5 km without it, ${n1} with 15 s (under 15, and at least 70)`);
}
/* THE STARTS PLAYERS GET (section 2 and 5): Endless, and the highway round in its drive mode at each level, 8 seeds each, as the game builds them. */
const STARTS = [
  ["Endless", (seed) => newEndless(seed)],
  ...["easy", "medium", "hard"].map((level) => [`the highway round (${level})`, (seed) => newHighway({ ...highwayType(level), seed })]),
].map(([name, build]) => [name, Array.from({ length: 8 }, (_, i) => build(i + 1))]);
const moving = (world) => world.actors.filter((a) => !a.player && !a.parked && (a.v ?? 0) > 1);
console.log("\n2. IT COSTS NOBODY A CRASH, ON THE STARTS PLAYERS GET");
for (const [name, runs] of STARTS) {
  const any = runs.filter((r) => (r.world.crashes ?? []).length).length, hit = runs.filter((r) => (r.world.crashes ?? []).some((c) => c.a === "player" || c.b === "player")).length;
  const ran = Math.min(...runs.map((r) => r.world.t)), fewest = Math.min(...runs.map((r) => moving(r.world).length));
  check(ran >= 5 && fewest >= 10, `${name}: the case arose -- every start ran a pre-roll (at least ${ran.toFixed(1)} s) among moving traffic (at least ${fewest} cars)`);
  check(any === 0 && hit === 0, `${name}: 8 seeds, ${any} with a crash in the pre-roll, the player hit in ${hit}`);
}
console.log("\n3. IT CHANGES NOTHING ELSEWHERE");
{
  const fp = (w) => JSON.stringify(w.actors.map((x) => [x.id, x.route, Math.round(x.s * 1e3), Math.round(x.v * 1e3)]));
  const a = make("test-1", 3, null), b = make("test-1", 3, 15), c = make("test-highway-gen", 3, 0), d = make("test-highway-gen", 3, null);
  check(!a.world.shape && fp(a.world) === fp(b.world), "test map 1 (it does not ask for shaping): with a pre-roll asked for, the same world, car for car");
  check(fp(c.world) === fp(d.world), "a shaped map with preroll 0: the same world as with none asked for");
}
console.log("\n4. THE SCREEN ASKS FOR IT");
{
  const src = readFileSync(new URL("../src/apps/MapRoad.jsx", import.meta.url), "utf8");
  check(/preroll:\s*PREROLL/.test(src), "sceneFor passes `preroll: PREROLL` in the args (the same args the worker is given)");
  check(PREROLL >= 10 && PREROLL <= 20, `PREROLL is ${PREROLL} s (between 10 and 20: 70-80% of the fill at 10; it is the MINIMUM now -- a start on a ramp runs on to the stream, to at most three times this)`);
}
console.log("\n5. THE MOVING START (Jay, 17 Nov 2026: the player plays as intended at once, not after a game of catch up; a car faster than him for good effectively does not exist), ON THE STARTS PLAYERS GET");
for (const [name, runs] of STARTS) {
  let slowest = Infinity, share = Infinity, minV = Infinity;
  for (const { world, me } of runs) {
    const others = moving(world), vs = others.map((a) => a.v).sort((x, y) => x - y);
    slowest = Math.min(slowest, me.v / vs[vs.length >> 1]); share = Math.min(share, others.filter((a) => a.v < me.v).length / others.length); minV = Math.min(minV, me.v);
  }
  check(minV > 15 && slowest >= 0.9, `${name}: after the pre-roll the player is MOVING (at least ${minV.toFixed(1)} m/s over 8 seeds) at no less than ${(100 * slowest).toFixed(0)}% of the traffic's median speed (at least 90%)`);
  check(share >= 0.1, `${name}: at least ${(100 * share).toFixed(0)}% of the moving cars are slower than him at the handover (at least 10%; a standing start has none)`);
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
