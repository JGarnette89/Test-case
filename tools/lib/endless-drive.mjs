/* =====================================================================
   DRIVING ENDLESS FOR CHECKS (verify-endless; slice 22): the SWIMMER, a policy that does what the mode asks of a player. It signals, changes lane when the sim's own gap test (highway.js gapOpen: lanechange.js gapFor,
   asked of the player as a sound twin at caution 1) says a sound driver would, and holds SWIM_OVER over the traffic around it, overtaking what is slower. It reads the sim's own state and nothing about what is coming.
   Same lane-keeping law and lane-change shape as tools/lib/highway-drive.mjs (imported where exported, restated where not).
   ===================================================================== */
import { enTick, STEER_K } from "../../src/game/endless.js";
import { laneState, adjacent, gapOpen, ASSIST_LOW } from "../../src/game/highway.js";
import { mergeOpen } from "../../src/game/merge.js";
import { LC_TIME } from "../../src/sim/lanechange.js";
import { yawRateFor, sliderFor, V_MAX } from "../../src/sim/player.js";
import { inputsOf, CARS } from "../../src/game/cars.js";
import { limitAt, poseOnGraph } from "../../src/sim/graph.js";
import { DT, step } from "../../src/sim/crossing.js";
import { stepDriver, withDriver } from "../../src/sim/drive.js";
import { LANE } from "../../src/map/format.js";
import { speedSlider } from "./highway-drive.mjs";

export const SWIM_OVER = 20 / 3.6;   // m/s: the spec's "20 km/h over the traffic around it" [Jay's spec: WORK-game-slice22 section 3]
export const AROUND = [-100, 200];   // m behind and ahead of the player, along its road, that count as "the traffic around it" [instrument]
export const MAX_AIM = 1.3;          // of the posted limit: where the swimmer stops wanting more [instrument]
const SIGNAL_FOR = 2.1, CHECK_BEFORE = 0.6;   // as highway-drive.mjs [instrument]
const TAU_LATERAL = 1.0, SWAY_MAX = 4.0;   // the sideways-speed plant's lane-keeping time constant (s) and the finger's full sideways speed for a car of the sim's grip (m/s) [instrument; SWAY_MAX restates slice 33's 4.0, invented, for Jay]
const WN = 0.7, ZETA = 0.9;                    // the lane-keeping law's natural frequency and damping [instrument]
const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));

/* The mean speed of the other vehicles around the player on its node, or null. */
export function trafficSpeed(world, me) {
  const xs = world.actors.filter((a) => !a.player && !a.shadow && !a.offLane && !a.crash && (a.k ?? 0) === (me.k ?? 0) && a.s - me.s >= AROUND[0] && a.s - me.s <= AROUND[1]);
  return xs.length ? xs.reduce((s, a) => s + (a.v ?? 0), 0) / xs.length : null;
}

/* `flatOut`: the pedal held down and no lane changed (a player who never lifts: the constructed contact); `bias`: a steady push on the wheel after BIAS_AT s (the constructed leaving of the road). */
export const BIAS_AT = 8;
export function swimmer({ flatOut = false, bias = 0, car = null, aimOfTop = 0.9, follow = true } = {}) {   // `car` (slice 25): the swimmer drives that car, aiming at `aimOfTop` of its top; `follow` false holds that speed whatever is ahead (the speed-held measurement: lane changes still by the sim's own gap test, contact ends the run)
  let plan = null, ei = 0;
  const closeCalls = [];   // { t, gap } of every lane change completed: the smaller headway, in s, to a car in the lane entered
  const policy = (es) => {
    const { me, world } = es, drives = car ?? (es.car ? CARS[es.car] : null), t = world.t, lane = laneState(me, world), posted = limitAt(world.course, me) ?? 27.8;
    const around = trafficSpeed(world, me), aim = car ? car.top * aimOfTop : Math.min(posted * MAX_AIM, (around ?? posted) + SWIM_OVER, V_MAX);
    /* THE ORACLE IS A FIXED REFERENCE DRIVER (planner's ruling, 4 December): its pace is capped at V_MAX, 33 m/s, whatever car it is in, because today's car clamped it there and every bar on it was set against that pace. Uncapped in the Sedan (vmax 190) the
       "holds over the traffic" line read 9.1 km/h against 10.9 in today's car; with the Sedan's vmax omitted, 10.1 [M, same ten seeds, 4 December]. Section 11's runs (`car` passed) keep their own pacing. */
    let want = 0;
    if (flatOut) want = 0;
    else if (lane.accel) want = -1;
    else {
      const own = adjacent(world, me, 0);
      const slow = own?.ahead && own.da / Math.max(me.v, 1) < 6 && (own.ahead.v ?? 0) < aim - 0.5;
      if (slow) {
        const options = [-1, 1].filter((d) => lane.pos + d >= 0 && lane.pos + d < lane.lanes).map((d) => ({ d, nb: adjacent(world, me, d) })).filter((o) => o.nb && gapOpen(world, me, o.d));   // only within the carriageway: never into the slip road beside it
        options.sort((a, b) => (b.nb.ahead?.v ?? 99) - (a.nb.ahead?.v ?? 99));
        want = options.length ? options[0].d : 0;
      }
    }
    if (plan && !plan.moving && want !== plan.dir) plan = null;
    if (plan && plan.moving && (lane.pos !== plan.pos0 || lane.accel !== plan.accel0)) plan.done = true;
    if (plan?.done) {
      /* the lane entered, as the sim has it now: the closer headway (s) to the car ahead and to the car behind */
      const nb = adjacent(world, me, 0);
      const gaps = [];
      if (nb?.ahead) gaps.push(nb.da / Math.max(me.v, 1));
      if (nb?.behind) gaps.push(nb.db / Math.max(nb.behind.v ?? 1, 1));
      closeCalls.push({ t, gap: gaps.length ? Math.min(...gaps) : Infinity });
      plan = null;
    }
    if (!plan && want !== 0) plan = { dir: want, sigAt: t, looked: null, moving: false, pos0: lane.pos, accel0: lane.accel };
    let signal = null, lateral = 0;
    if (plan) {
      signal = plan.dir < 0 ? "left" : "right";
      if (!plan.moving) {
        if (t - plan.sigAt >= 1 && (plan.looked == null || t - plan.looked > 0.9)) plan.looked = t;
        if (t - plan.sigAt >= SIGNAL_FOR && plan.looked != null) {
          const open = lane.accel ? mergeOpen(me, world) : gapOpen(world, me, plan.dir);
          if (open && t - plan.looked >= CHECK_BEFORE) { plan.moving = true; plan.t0 = t; }
        }
      }
      if (plan.moving) {
        const sm = smooth((t - plan.t0) / LC_TIME), rebased = lane.pos !== plan.pos0 || lane.accel !== plan.accel0;
        lateral = plan.dir * LANE * (sm - (rebased ? 1 : 0));
      }
    }
    const wmax = Math.max(0.02, yawRateFor(1, Math.max(me.v, 5))), kd = (2 * ZETA * WN) / wmax, kp = (WN * WN) / (wmax * Math.max(me.v, 5));
    /* THE BEND: the loop's stadium curves (600 m), which the highway's straight never asked of the law. Its feedforward is the curvature of the road ahead (the heading 15 m on against the heading here), the yaw rate that holds the line. */
    const h0 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0, h1 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s + 15).rot ?? h0;
    const kappa = ((((h1 - h0 + 180) % 360) + 360) % 360 - 180) * Math.PI / 180 / 15;
    const err = (me.off ?? 0) - lateral;
    ei = Math.max(-2, Math.min(2, ei + err * DT));   // an integral term, for what the feedforward does not know of the lane's own arc [instrument]
    let steer = Math.max(-1, Math.min(1, (kappa * Math.max(me.v, 5)) / wmax - err * kp - ei * kp * WN * 0.3 - (me.psi ?? 0) * kd));
    /* SLICE 33: where the run has a car the finger sets the car's SIDEWAYS SPEED (src/game/sideways.js), not its turn rate, so the swimmer there steers as a player of that plant would: the sideways speed that closes the error over TAU_LATERAL plus the lane change's own
       rate, as the fraction of the finger that makes it once the drag's curve (slice 26) has been undone. The road's curvature is the controller's own. The reference car's run (es.car null) keeps the law above, bit for bit. */
    if (es.car) {
      const x = plan?.moving ? (t - plan.t0) / LC_TIME : 2, rate = plan?.moving && x > 0 && x < 1 ? (plan.dir * LANE * 6 * x * (1 - x)) / LC_TIME : 0;
      const u = Math.max(-1, Math.min(1, (rate - err / TAU_LATERAL) / (SWAY_MAX * (drives.grip / 6.0))));
      steer = u; for (let i = 0; i < 8; i++) steer -= ((1 - STEER_K) * steer + STEER_K * steer ** 3 - u) / ((1 - STEER_K) + 3 * STEER_K * steer * steer);   // the inverse of shapeSteer, by Newton (monotone)
      steer = Math.max(-1, Math.min(1, steer));
    }
    return { steer: bias && t - (policy.t0 ??= t) > BIAS_AT ? Math.max(-1, Math.min(1, steer + bias)) : steer, slider: flatOut ? 1 : car && !follow ? sliderFor(Math.max(-1.5, Math.min(1.2, (aim - me.v) * 0.6)), me.v, me.grade ?? 0, inputsOf(car, me.v).power, car.drag) : speedSlider(me, world, aim / posted, null, drives), signal };
  };
  policy.closeCalls = closeCalls;
  return policy;
}

/* Drive `es` with `policy` until it ends or `maxS` seconds of driving; `hook(es)` before every tick. */
export function runEndless(es0, policy, { maxS = 600, hook = null } = {}) {
  let es = es0;
  for (let i = 0; i < maxS / DT && !es.end; i++) { hook?.(es); es = enTick(es, policy(es)); }
  return es;
}

/* THE SPEED-HELD RUN (slice 25, verify-endless section 11 and tools/scratch/s25-met.mjs): the player held at `frac` of the car's top speed (pinned each tick after the sim's own step), steered, signalled and lane-changed by the swimmer, with NO
   contact judged: the question is what the road offers a car at that speed, not whether the swimmer survives it (it does not: the swimmer does not brake for what it is closing on). `hook(es)` after every tick. [instrument] */
export function runPinned(es0, car, { frac = 0.9, secs = 60, hook = null } = {}) {
  let es = es0;
  const pol = swimmer({ car, aimOfTop: frac, follow: false });
  for (let i = 0; i < secs / DT; i++) {
    const inp = pol(es);
    let me = stepDriver({ ...es.me, signal: inp.signal ?? null }, { steer: inp.steer, slider: inp.slider, assist: ASSIST_LOW, ...inputsOf(car, es.me.v ?? 0) }, es.world, DT);
    me = { ...me, v: frac * car.top };
    es = { ...es, me, world: step(withDriver(es.world, me)) };
    hook?.(es);
  }
  return es;
}
