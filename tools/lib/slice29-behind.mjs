/* SLICE 29, "behind you" [M, report]: stronger braking must not turn into being struck from behind. Over the verify-endless swimmer seeds, each of the fifteen cars driven by the swimmer for SECS s, the runs that
   end in contact, told by who struck: a car other than the player, from behind it (the crash record's `striker` is another car, and that car is further back along the player's own road). [instrument] */
import { newEndless, enTick } from "../../src/game/endless.js";
import { CARS, CAR_IDS } from "../../src/game/cars.js";
import { swimmer } from "./endless-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export const BEHIND_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], BEHIND_SECS = 90;   // the swimmer seeds verify-endless uses; the run length [instrument]
export function behindCounts(ids = CAR_IDS, seeds = BEHIND_SEEDS, secs = BEHIND_SECS) {
  const out = { runs: 0, ended: 0, behind: 0, own: 0, other: 0, perCar: {} };
  for (const id of ids) {
    const row = out.perCar[id] = { runs: 0, behind: 0, own: 0 };
    for (const seed of seeds) {
      let es = newEndless(seed, { car: id });
      const pol = swimmer({ car: CARS[id] });
      for (let i = 0; i < secs / DT && !es.end; i++) es = enTick(es, pol(es));
      out.runs++; row.runs++;
      if (es.end?.why !== "contact") continue;
      out.ended++;
      const c = (es.world.crashes ?? []).slice(-1)[0], who = c?.striker && c.striker !== "player" ? es.world.actors.find((a) => a.id === c.striker) : null;
      if (who && (who.k ?? 0) === (es.me.k ?? 0) && who.s < es.me.s) { out.behind++; row.behind++; } else if (who) out.other++; else { out.own++; row.own++; }
    }
  }
  return out;
}
