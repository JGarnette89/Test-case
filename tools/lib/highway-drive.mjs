/* =====================================================================
   DRIVING THE HIGHWAY FOR CHECKS (verify-highway, measure/highway-seeds; slice 19): a POLICY decides, tick by tick, the player's two controls, the stalk
   -- through hwTick, the calls the screen makes. A policy is `policy(hs) -> { steer, slider, signal }`.

   THE ORACLE is a sound driver at the wheel: it signals (slice 20: the checks went with the fog of war), changes lane when the sim's own gap test (lanechange.js gapFor, asked of the player as
   a sound twin at caution 1: highway.js gapOpen; the acceleration lane's own is merge.js mergeOpen, as slice 14b) says a sound driver would, and takes the
   exit. It reads the instruction the game has said (hs.n) and nothing about the answer. The lane change's steering is the traffic's own blend shape over
   the traffic's own time (lanechange.js LC_TIME), tracked by the lane-keeping law the autopilot uses (autopilot.js).
   ===================================================================== */
import { newHighway, hwTick, laneState, gapOpen, toExit } from "../../src/game/highway.js";
import { mergeOpen } from "../../src/game/merge.js";
import { LC_TIME } from "../../src/sim/lanechange.js";
import { sliderFor, yawRateFor } from "../../src/sim/player.js";
import { inputsOf, CARS } from "../../src/game/cars.js";
import { aheadOf } from "../../src/sim/drive.js";
import { limitAt } from "../../src/sim/graph.js";
import { whatStops, DT } from "../../src/sim/crossing.js";
import { wantedGap } from "../../src/sim/traffic.js";
import { LANE } from "../../src/map/format.js";

const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
const CHECK_BEFORE = 0.6;    // s between the oracle's last look and the move [instrument: its own pacing, kept as slice 19 found the pools with it; the look is no longer an input to the game]
const SIGNAL_FOR = 2.1;      // s the stalk is on before the move: over SIGNAL_LEAD [instrument]
const PACE = 0.97;           // of the posted limit [instrument]
const WN = 0.7, ZETA = 0.9;   // the lane-keeping law's natural frequency (rad/s) and damping [instrument]
const EXIT_SIGNAL_M = 400;   // m before the gore the exit's signal goes on [instrument]

/* The speed slider of a sound driver: toward PACE of the limit, following a leader at the room the sim's own following model wants, stopping for what is ahead (autopilot.js's own law). */
export function speedSlider(me, world, pace = PACE, fixed = null, car = null, headway = 0) {   // `headway` (s, the road test): keep at least this far behind the leader, over the sim's own wanted gap   // `car` (slice 25, a game/cars.js car): the slider for the acceleration WITH that car's power and its own hold band; absent, the old call
  const posted = limitAt(world.course, me) ?? 27.8;
  let aim = fixed ?? posted * pace;   // `fixed` (m/s): a constructed run that holds one speed (slice 23)
  const w = whatStops(me, world), lead = w.leader;
  if (lead && typeof lead.v === "number" && lead.id !== "ped" && Number.isFinite(w.gap)) aim = Math.min(aim, Math.max(0, lead.v + 0.6 * (w.gap - Math.max(wantedGap(me, lead), headway * me.v))));
  let slider = sliderFor(Math.max(-1.5, Math.min(1.2, (aim - me.v) * 0.6)), me.v, me.grade ?? 0, car ? inputsOf(car, me.v).power : 1, car ? car.drag : undefined);
  const stop = aheadOf(me, world.course, world).stop;
  if (stop) slider = Math.min(slider, stop.at);
  return slider;
}

/* `takeGap(hs, dir, lane)` (slice 23, for a constructed run): true or false in place of the sim's own gap test, undefined to ask it as always. `fixed`: hold this speed (m/s) instead of PACE of the limit. */
/* `looks` (the road test, roadtest.js): the oracle's look before a move, and before the exit, is sent as the input `look` toward that side, held LOOK_HOLD s. Absent, nothing is sent and the drive is as it was. */
const LOOK_HOLD = 0.4;   // s [instrument]
const EXIT_LOOK_M = 100;   // m before the gore the oracle looks for the exit [instrument]
export function oracle({ pace = PACE, takeGap = null, fixed = null, looks = false, headway = 0 } = {}) {
  let exitLook = null;
  let plan = null;        // { dir, t0, sigAt, looked, pos0, moving }
  return (hs) => {
    const { me, world } = hs, t = world.t, lane = laneState(me, world);
    const target = hs.n === 1 ? 0 : lane.lanes - 1;
    const want = lane.accel ? -1 : lane.pos < target ? 1 : lane.pos > target ? -1 : 0;
    const exitSoon = hs.n === 3 && lane.pos === lane.lanes - 1 && toExit(me, world, hs.ex) < EXIT_SIGNAL_M;
    if (plan && !plan.moving && want !== plan.dir) plan = null;
    if (plan && plan.moving && (lane.pos !== plan.pos0 || lane.accel !== plan.accel0)) plan.done = true;
    if (plan?.done) plan = null;
    if (!plan && want !== 0 && hs.n >= 0) plan = { dir: want, sigAt: t, looked: null, moving: false, pos0: lane.pos, accel0: lane.accel };
    let signal = null, lateral = 0;
    if (plan) {
      signal = plan.done ? null : plan.dir < 0 ? "left" : "right";
      if (!plan.moving) {
        if (t - plan.sigAt >= 1 && (plan.looked == null || t - plan.looked > 0.9)) plan.looked = t;
        if (t - plan.sigAt >= SIGNAL_FOR && plan.looked != null) {
          const open = takeGap?.(hs, plan.dir, lane) ?? (lane.accel ? mergeOpen(me, world) : gapOpen(world, me, plan.dir));
          if (open && t - plan.looked >= CHECK_BEFORE) { plan.moving = true; plan.t0 = t; }
        }
      }
      if (plan.moving) {
        const sm = smooth((t - plan.t0) / LC_TIME), rebased = lane.pos !== plan.pos0 || lane.accel !== plan.accel0;
        lateral = plan.dir * LANE * (sm - (rebased ? 1 : 0));
      }
    } else if (exitSoon) { signal = "right"; if (exitLook == null && toExit(me, world, hs.ex) < EXIT_LOOK_M) exitLook = t; }
    /* THE LANE-KEEPING LAW at highway speed: the autopilot's gains (0.25, 2.5) are for a city street and weave at 27 m/s (an underdamped 1 m); here the gains are derived from the car's own
       yaw authority at this speed (player.js yawRateFor) for a natural frequency of WN rad/s and a damping of ZETA [instrument]. */
    const wmax = Math.max(0.02, yawRateFor(1, Math.max(me.v, 5))), kd = (2 * ZETA * WN) / wmax, kp = (WN * WN) / (wmax * Math.max(me.v, 5));
    const steer = Math.max(-1, Math.min(1, -((me.off ?? 0) - lateral) * kp - (me.psi ?? 0) * kd));
    const look = !looks ? undefined : plan && plan.looked != null && t - plan.looked < LOOK_HOLD ? (plan.dir < 0 ? "left" : "right") : exitLook != null && t - exitLook < LOOK_HOLD ? "right" : null;
    return { steer, slider: speedSlider(me, world, pace, fixed, hs.car ? CARS[hs.car] : null, headway), signal, ...(looks ? { look } : {}) };   // a car of its own (the road test) is driven with its own power
  };
}

/* Drive `def` with `policy` until the drive ends or `maxS` seconds; returns the final state and a trace of the player. `hook(hs)` is called every tick before the policy (for a check that watches). */
export function runHighway(def, policy, { maxS = 200, hook = null, hs: start = null } = {}) {
  let hs = start ?? newHighway(def);
  const trace = [];
  for (let i = 0; i < maxS / DT && !hs.end; i++) {
    hook?.(hs);
    const inp = policy(hs);
    hs = hwTick(hs, inp);
    trace.push({ t: hs.world.t, s: hs.me.s, k: hs.me.k, v: hs.me.v, off: hs.me.off, pos: laneState(hs.me, hs.world).pos, n: hs.n });
  }
  return { hs, trace };
}
export { DT };
