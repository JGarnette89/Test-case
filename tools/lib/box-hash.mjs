/* THE NO-PLAYER HASH (slice 11b, verify-boxwait (iv)): a signal map with NO player, stepped for a fixed time, hashed over every actor's state. Made on the code BEFORE
   the waitingLeft change (blockedBy, drive.js and events.js untouched) and stored in verify-boxwait; after the change, the same call must give the same hash. */
import { createHash } from "node:crypto";
import { worldFor } from "../../src/sim/scene.js";
import { step, DT } from "../../src/sim/crossing.js";
import { signalCrossroads } from "../../src/game/rounds.js";
import * as MAPS from "../../src/map/samples.js";

const r6 = (x) => (typeof x === "number" ? Math.round(x * 1e6) / 1e6 : x);
export function worldHash(rawMap, seed, cars, secs) {
  let { world } = worldFor(seed, 50, 2.0, false, cars, rawMap, null, false, false, { checks: false, brakeReaction: true, preroll: 0 });
  const h = createHash("sha1"), lefts = new Set();
  let signalled = false;
  for (let i = 0; i < Math.round(secs / DT); i++) {
    world = step(world);
    for (const a of world.actors) { const L = world.course.at[a.k ?? 0]?.layout, p = L?.paths[a.route]; if (L?.signal) signalled = true; if (L?.signal && p?.intent === "left") lefts.add(a.id); }
    for (const a of world.actors) h.update(`${i}|${a.id}|${a.k ?? 0}|${a.route}|${r6(a.s)}|${r6(a.v)}|${a.going ? 1 : 0}|${a.stoppedAt == null ? "n" : r6(a.stoppedAt)}\n`);
  }
  return { sha: h.digest("hex"), actors: world.actors.length, lefts: lefts.size, signalled };
}
/* The maps: the round map (four signals, no arrow) at 12 cars, and every sample map with a signal that the file carries by name, if any. */
export const HASHED = [
  { name: "signalCrossroads seed 3, 12 cars, 120 s", map: () => signalCrossroads(), seed: 3, cars: 12, secs: 120 },
  { name: "signalCrossroads seed 8, 20 cars, 90 s", map: () => signalCrossroads(), seed: 8, cars: 20, secs: 90 },
  { name: "test map 1 (signals, arrows, bays) seed 1, 60 cars, 90 s", map: () => MAPS.testMap1(), seed: 1, cars: 60, secs: 90 },
];
