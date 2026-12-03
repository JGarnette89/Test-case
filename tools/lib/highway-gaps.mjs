/* THE GAP SHARE (slice 21; tools/measure/highway-gaps.mjs prints it, verify-highway holds it): over a level's seeds at a car count, the seconds, from each lane-change instruction to its deadline, in which highway.js gapOpen
   (the sim's gapFor, asked of a sound driver, caution 1) gives a gap in the instructed lane. The player HOLDS its lane through the window so the window is the whole of it: window 1 is "move into the left lane" (n=1) to the exit
   call (EXIT_CALL_M out), held in the right lane, the gap asked on the left; window 2 is "return to the right lane" (n=2, reached by the oracle) to EXIT_LANE_M out, held in the left lane, the gap asked on the right.
   Returns { w1: [ticks with a gap, ticks in the window], w2: [...] }; a tick is DT s. */
import { highwayType, hwTick, newHighway, laneState, toExit, gapOpen, EXIT_CALL_M, EXIT_LANE_M } from "../../src/game/highway.js";
import { oracle } from "./highway-drive.mjs";
import { DT } from "../../src/sim/crossing.js";

export function gapShare(level, cars, seeds) {
  const r = { w1: [0, 0], w2: [0, 0] };
  for (const seed of seeds) {
    const def = { ...highwayType(level), seed, cars };
    for (const win of [1, 2]) {
      const o = oracle();
      let hs = newHighway(def);
      for (let i = 0; i < 200 / DT && !hs.end; i++) {
        const lane = laneState(hs.me, hs.world), dist = toExit(hs.me, hs.world, hs.ex);
        if ((win === 1 && hs.n >= 2) || (win === 2 && hs.n >= 2 && dist <= EXIT_LANE_M)) break;
        const inWin = win === 1 ? hs.n === 1 && dist > EXIT_CALL_M : hs.n >= 2 && dist > EXIT_LANE_M && lane.pos === 0;
        if (inWin && !lane.accel) { r["w" + win][1]++; if (gapOpen(hs.world, hs.me, win === 1 ? -1 : 1)) r["w" + win][0]++; }
        const holding = (win === 1 && hs.n === 1) || (win === 2 && hs.n >= 2);
        hs = hwTick(hs, holding ? o({ ...hs, n: win === 1 ? -1 : 1 }) : o(hs));
      }
    }
  }
  return r;
}
export const shareOf = (a) => (a[1] ? a[0] / a[1] : null);
export { DT };
