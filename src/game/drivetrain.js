/* =====================================================================
   THE DRIVETRAINS (Jay, 22 December: "Can our game make the car handle differently depending on its drivetrain? A big rwd V8 should handle different to a inline 4 fwd for example").
   Endless's own car only. Pure arithmetic, no React, so the checks run it (tools/verify-drivetrain.mjs).

   THE IDEA, a character and not a tyre model: a tyre has one amount of grip to spend, and the wheels that drive the car spend some of it pulling. `load` is that share: the pull the throttle asks for,
   over the grip the car has now. Both numbers are the car's own (cars.js power and grip, as its parts and the weather leave them), so nothing is typed in per car or per weather:
   a big V8 loads its rear tyres more than a small four, rain and snow raise every load, a turbo raises it and stickier suspension lowers it.
   What the load DOES depends on which wheels drive:
     FRONT  the tyres that steer are the ones pulling: under power the car runs wide (UNDER), and for a moment after the throttle is let go the nose tucks in (TUCK).
     REAR   under power in a turn the tail steps out: the body turns further than the car travels (`slip`, drawn, and solid: the tail can touch) and the car turns tighter (OVER), at the cost of some
            pull. Ease off and it comes straight back (OFF_TAU). Let go of the wheel with the power still on and the nose carries on a little as the tail comes in (CARRY): the thing to catch.
     ALL    the pull is shared by four tyres: next to no slip, next to no run wide, and the pull kept in the turn.
   WHERE THE ENGINE SITS shifts the rear-drive ones (LAYOUT): weight over the driven wheels takes more load before they slip; a middle engine then steps out quicker, and a rear engine swings its tail
   when the throttle is let go mid-turn.

   KEPT EASY TO DRIVE (Jay, 8 December: "Right now it can be hard to steer well enough to hit some gaps"): off the throttle, and not just off it, every car turns exactly as it did before; the slip is held
   under SLIP_MAX and always comes back, so no car can spin; and everything here is in proportion to the wheel, so a straight car stays straight.
   Every constant is [invented, for Jay], set against the measurements in tools/verify-drivetrain.mjs.
   ===================================================================== */
export const DRIVE_NAMES = Object.freeze({ fwd: "Front-wheel drive", rwd: "Rear-wheel drive", awd: "All-wheel drive" });
/* Each car's, from the car that inspired it (cars.js ROWS names them). The rest are rear-wheel drive. */
const FWD = ["wagon"], AWD = ["quattro", "sportsedan", "widebody", "roadster"];   // the Golf GTI Mk2; the Audi Quattro, the Lancer Evo, the Impreza 22B and the Skyline GT-R
export const driveOf = (id) => (FWD.includes(id) ? "fwd" : AWD.includes(id) ? "awd" : "rwd");

const DEG = Math.PI / 180;
export const SLIP_MAX = 12 * DEG;                              // the furthest a tail steps out
export const UNDER = { base: 0.12, load: 0.35, most: 0.34 };   // front: the share of the turn lost under full throttle, plus this much per unit of load
export const TUCK = 0.45, TUCK_TAU = 0.45;                     // front: the turn gained the moment the throttle is let go, and how long it lasts (s)
export const OVER = 0.25;                                      // rear: the turn gained at SLIP_MAX
export const CARRY = 0.7;                                      // rear: 1/s, how fast the nose carries on per radian of slip still coming in
export const PULL_LOST = { fwd: 0.25, rwd: 0.35, awd: 0.05 };  // the share of the pull lost at full wheel (front, all) or at SLIP_MAX (rear)
export const ALL = { slip: 0.2, under: 0.06 };                 // all: its slip as a share of a rear-drive car's, and the turn lost under full throttle
export const OFF_TAU = 0.12, IN_TAU = 0.22;                    // s: the tail coming back with the throttle let go, and with it on
/* `from`, `to`: the loads at which the tail starts to step out and is all the way out; `out`: how quickly it goes (s); `swing`: the slip, as a share of SLIP_MAX, a lift mid-turn gives. */
export const LAYOUT = {
  front: { from: 0.08, to: 0.8, out: 0.3, swing: 0 },
  mid: { from: 0.2, to: 0.85, out: 0.18, swing: 0 },
  rear: { from: 0.32, to: 1.0, out: 0.25, swing: 0.6 },
};
/* THE TAIL LEAVES SMALL CORRECTIONS ALONE: it answers only the wheel past STILL of its travel. Without this a driver holding a lane kept chasing the nose about [M, tools/verify-drivetrain.mjs section 4]. */
export const STILL = 0.22;
const past = (s) => Math.sign(s) * Math.max(0, (Math.abs(s) - STILL) / (1 - STILL));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/* At rest: nothing slipping, the throttle taken as wherever it is on the first tick. */
export const newHandling = () => ({ slip: 0, eased: null });

/* ONE TICK. `h` the last state; `car` its grip (as the weather leaves it), drive and layout; `pull` the drive the throttle asks for at this speed, m/s^2; `throttle` 0 to 1; `steer` the finger, `shaped` the same through the
   steering curve; `dt` s. Gives the new state and what to send the sim: `steer`, `power` (a share of the car's) `carry`, a turn of the nose in rad/s that is not the player's hand, and `rate`. */
export function stepHandling(h, { car, pull, throttle, steer, shaped, dt }) {
  const eased0 = h.eased ?? throttle, load = pull / Math.max(car.grip, 1e-6), L = LAYOUT[car.layout] ?? LAYOUT.front;
  const eased = throttle + (eased0 - throttle) * Math.exp(-dt / TUCK_TAU), lift = Math.max(0, eased0 - throttle);   // 1 the moment a full throttle is let go, gone in about a second
  let gain = 1, want = 0, lost = 0;
  if (car.drive === "fwd") {
    gain = 1 - Math.min(UNDER.most, UNDER.base * throttle + UNDER.load * load) + TUCK * lift;
    want = 0.25 * lift * past(steer) * SLIP_MAX;   // the tail just light as it tucks in
    lost = Math.abs(steer);
  } else {
    const out = clamp((load - L.from) / (L.to - L.from), 0, 1), all = car.drive === "awd";
    want = past(steer) * SLIP_MAX * clamp(all ? ALL.slip * out : out + L.swing * lift, 0, 1);
    if (all) { gain = 1 - ALL.under * throttle; lost = Math.abs(steer); }
  }
  /* out with the layout's own quickness, back faster, and fastest with the throttle let go */
  const back = want * h.slip < 0 || Math.abs(want) < Math.abs(h.slip), tau = back ? (throttle > 0 ? IN_TAU : OFF_TAU) : L.out;
  let slip = clamp(want + (h.slip - want) * Math.exp(-dt / tau), -SLIP_MAX, SLIP_MAX);
  if (Math.abs(slip) < 1e-4 && want === 0) slip = 0;
  let carry = 0;
  if (car.drive === "rwd") {
    const share = Math.abs(slip) / SLIP_MAX;
    gain = 1 + OVER * (slip * steer > 0 ? share : 0);
    lost = share;
    if (back && slip * h.slip > 0) carry = CARRY * throttle * (slip - (want * slip > 0 ? want : 0));
  }
  const rate = ((want - slip) * (1 - Math.exp(-dt / tau))) / dt;   // rad/s: how the tail moves over the next tick with the hands as they are, for the frames drawn between ticks
  return { h: { slip, eased }, steer: shaped * gain, power: 1 - PULL_LOST[car.drive] * lost * throttle, carry, rate };
}

/* THE DASHCAM is fixed to the car, so the whole picture would swing with the tail and hide which way the car is going; it turns with this share of the slip [invented, for Jay]. */
export const DASH_SEES = 0.4;

/* THE COMPARISON (for testing, as ?cars=all is): the page opened with ?compare=drives offers one car of each kind on the same road, back to back, in dry weather or snow (Game.jsx DriveCompare). */
export const COMPARE = Object.freeze([
  Object.freeze({ id: "wagon", words: "Front-wheel drive, inline 4" }),
  Object.freeze({ id: "hellcat", words: "Rear-wheel drive, big V8" }),
  Object.freeze({ id: "roadster", words: "All-wheel drive, turbo six" }),
]);
export const comparing = (search) => /[?&]compare=drives\b/.test(search ?? "");

/* THE GARAGE'S WORDS: the drivetrain and where the engine sits, and what it feels like. */
const SEAT = { front: "front engine", mid: "mid engine", rear: "rear engine" };
export const driveLabel = (car) => (DRIVE_NAMES[car?.drive] ? `${DRIVE_NAMES[car.drive]}, ${SEAT[car.layout] ?? SEAT.front}` : null);
export const driveFeel = (car) => (car?.drive === "fwd" ? "Runs wide on the throttle. Lift and the nose tucks in."
  : car?.drive === "awd" ? "Stays planted and keeps pulling through a turn."
    : car?.layout === "rear" ? "Planted on the throttle. Lift mid-turn and the tail swings."
      : car?.layout === "mid" ? "Grips well, then the tail steps out quickly. Ease off to catch it."
        : car?.engine === "big" ? "Floor it in a turn and the tail steps out. Ease off to catch it."
          : "The tail moves a little on the throttle. Ease off to settle it.");
