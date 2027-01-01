/* FLAT OUT, AS JAY DRIVES (31 December 2026: "Still pretty easy to lose them, especially if I just go flat out downhill"). The other fast hands here (endless-drive.mjs, threader.mjs) go from lane to lane, and the police caught them in
   36 of 57 chases while Jay lost them every time. This one steers with the police's own eyes (game/flow.js): foot down, anywhere across the road, off the gas only where nothing is open. `dodge`: 1 swerves away once it has been told of
   a push for 0.35 s, 2 stands on the brakes as well, every other time. */
import { flowStep, placeOn, FLOW } from "../../src/game/flow.js";
import { DT } from "../../src/sim/crossing.js";
import { V_REF } from "../../src/game/cars.js";
const EYES = Object.freeze({ ...FLOW, BESIDE: 0.35, REACH: 11 });
/* ...and BOLD: later on the brakes, which bite five times as hard at 200 as in town (cars.js brakeAt), quicker across and closer by. Jay, 1 January 2027, of how he gets away: "They fall behind". This one left them 43 m back half a minute in, and 65 in an
   upgraded Gale, before they had the same brakes (flow.js HURRY) [M]. */
const BOLD = Object.freeze({ ...EYES, BESIDE: 0.2, CROSS: 0.4, NOSE: 1, TIME: 0.03, SIDE: 7, SIDE_A: 10, PULL: 2.2, GRIP: 9, PLAN: 14, BRAKE: 20, H: 3 });
export function flatOut(car, { care = 6, dodge = 0, bold = false } = {}) {
  let mem = null, told = 0;
  return (es) => {
    const w = es.world, me = w.actors.find((a) => a.player); let line = null, stand = false;
    if (dodge) {
      const u = Object.entries(es.police?.units ?? {}).find(([, q]) => q.state === "chase" && q.after === me.id), cop = u && w.actors.find((a) => a.id === u[0]), r = cop && placeOn(w, me, cop);
      told = r && cop.police?.side && cop.police.hold > 0 ? told + DT : 0;
      if (told > 0.35) { line = { x: r.across > 0 ? -3.6 : 3.6, pull: 6 }; stand = dodge > 1 && Math.floor(w.t / 4) % 2 === 1; }
    }
    const next = flowStep(w, { ...me, flow: mem }, { want: stand ? me.v * 0.7 : 1.3 * (car.down ?? car.top), care: bold ? 60 : care, line }, bold ? BOLD : EYES); mem = next.flow;
    return { steer: Math.max(-1, Math.min(1, next.steer)), slider: mem.a >= 0 ? 1 : -Math.min(1, 0.12 + (0.88 * (bold ? 1 : 0.9) * -mem.a) / (bold ? car.brake * Math.max(1, me.v / V_REF) : FLOW.BRAKE)) };
  };
}
