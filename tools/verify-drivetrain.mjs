/* =====================================================================
   THE DRIVETRAINS' CHECK (game/drivetrain.js; Jay, 22 December: "Can our game make the car handle differently depending on its drivetrain? A big rwd V8 should handle different to a inline 4 fwd for example").
   Every line drives the game's own arithmetic: endless.js driven and the side-step, through the sim's stepPlayerOn on a flat straight, and section 5 the game's own tick on its own road. What is held:
     1. THE CARS: every car has a drivetrain, taken from the car that inspired it (restated here), the truck has none, and the garage says it.
     2. THE THREE DIFFER, for the same finger and the same full throttle: against the same car with no drivetrain, front-wheel drive turns less, the rear-drive V8 turns more and its tail steps out, all-wheel drive stays within
        a tenth and keeps the most of its pull. A big V8's tail steps out further than a small four's.
     3. EACH RECOVERS: the throttle let go mid-turn, the V8's tail is in within half a second and the front-drive nose tucks in and then settles; the wheel let go under power, every tail comes in; off the throttle every
        car turns exactly as it did before, bit for bit; no slip passes SLIP_MAX, in any weather, fully fitted.
     4. IT CAN STILL BE STEERED INTO A GAP: a driver 0.2 s late, going by the road and partly by the nose, changes lane at full throttle in every car in dry, rain and snow without running into the lane beyond.
     5. THE GAME: the tail is on the pose the traffic, contact and the picture read; the camera's way is the car's travel; after the run it is gone; the rounds' cars have none.
   SABOTAGE (run 22 December 2026, each put back after): front-wheel drive given its grip back under power FAILED 3 lines; the all-wheel drive given a rear-drive car's tail, "stays planted"; a tail ten times slower to come back,
     "in half a second" and 2 more; the slip's limit off, "no car can spin" and 3 more; the nose's carry at 9, both lines of section 4; a turn gained off the throttle, "bit for bit"; the pose without the slip, "the pose turns".
   Run: node tools/verify-drivetrain.mjs
   ===================================================================== */
// check-input: ../src/game/Game.jsx
// check-input: ../src/game/HighwayRun.js
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS, RIG_ID, carIn, inputsOf } from "../src/game/cars.js";
import { driven, shapeSteer, strafeTarget, strafeEase, newEndless, enTick } from "../src/game/endless.js";
import { driveOf, driveLabel, driveFeel, SLIP_MAX, COMPARE, comparing } from "../src/game/drivetrain.js";
import { tunedCar, LEVELS } from "../src/game/upgrades.js";
import { newPlayer, stepPlayerOn, yawRateFor } from "../src/sim/player.js";
import { driverPose, carriedPlayer } from "../src/sim/drive.js";
import { poseOf, DT } from "../src/sim/crossing.js";
import { ASSIST_LOW } from "../src/game/highway.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const DEG = 180 / Math.PI, FLAT = { length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6 };
const ROAD = ["clear", "rain", "snow"];

/* One car from `kmh` with `hands(t)` = { steer, slider } for `secs`; `plain` drives it with no drivetrain, exactly as before. `turn`: the turn it makes, as a share of its full steer's. */
function drive(car, kmh, hands, { secs = 2, plain = false, pin = false, assist = 0 } = {}) {
  let me = { ...newPlayer(0, 0, 0), v: kmh / 3.6 }, hand = null, st = 0;
  const out = [];
  for (let i = 0; i < Math.round(secs / DT); i++) {
    const inp = hands(i * DT, me), shaped = shapeSteer(inp.steer);
    st = strafeEase(st, strafeTarget(car, me.v, shaped), DT);
    const sent = { steer: shaped, slider: inp.slider, assist, ...inputsOf(car, me.v), strafe: st }, d = plain ? null : driven(car, hand, me.v, inp, sent);
    hand = d?.h ?? null;
    me = { ...stepPlayerOn(me, d ? d.input : sent, FLAT, DT), slip: d?.h.slip ?? 0 };
    if (pin) me = { ...me, v: kmh / 3.6 };
    out.push({ t: (i + 1) * DT, off: me.off, psi: me.psi, v: me.v, slip: me.slip * DEG, turn: (me.psiDot * me.v) / car.grip });
  }
  return out;
}
const at = (r, t) => r[Math.round(t / DT) - 1];

console.log("1. the cars");
const FWD = ["wagon"], AWD = ["quattro", "sportsedan", "widebody", "roadster"];   // restated: the Golf GTI Mk2; the Audi Quattro, the Lancer Evo, the Impreza 22B, the Skyline GT-R
check(CAR_IDS.length === 24 && CAR_IDS.every((id) => CARS[id].drive === (FWD.includes(id) ? "fwd" : AWD.includes(id) ? "awd" : "rwd") && CARS[id].drive === driveOf(id)), `24 cars: ${["fwd", "rwd", "awd"].map((d) => `${CAR_IDS.filter((id) => CARS[id].drive === d).length} ${d}`).join(", ")}, each as the car that inspired it`);
check(CARS[RIG_ID].drive === undefined && driveLabel(CARS[RIG_ID]) === null, "the truck has none, so it drives as it did");
check(CAR_IDS.every((id) => /-wheel drive, (front|mid|rear) engine$/.test(driveLabel(CARS[id])) && driveFeel(CARS[id]).length <= 72), "the garage has a label and a short line for every car");
check(COMPARE.map((c) => CARS[c.id].drive).join() === "fwd,rwd,awd" && comparing("?compare=drives") && !comparing("?cars=all") && !comparing(""), "the comparison offers one car of each kind, and only at its own address");

console.log("2. the three differ, for the same finger and throttle");
const F = CARS.wagon, R = CARS.hellcat, A = CARS.roadster, KMH = 110, FLOOR = { steer: 1, slider: 1 };
const res = Object.fromEntries([F, R, A].map((c) => { const on = drive(c, KMH, () => FLOOR, { secs: 1.5 }), off = drive(c, KMH, () => FLOOR, { secs: 1.5, plain: true }), straight = drive(c, KMH, () => ({ steer: 0, slider: 1 }), { secs: 1.5 }); return [c.drive, { turn: at(on, 1.5).turn, was: at(off, 1.5).turn, slip: at(on, 1.5).slip, kept: (at(on, 1.5).v - KMH / 3.6) / (at(straight, 1.5).v - KMH / 3.6) }]; }));
for (const [d, x] of Object.entries(res)) console.log(`      ${d}: full steer and throttle at ${KMH} km/h for 1.5 s: turns ${(100 * x.turn).toFixed(0)}% of its grip (was ${(100 * x.was).toFixed(0)}%), tail out ${x.slip.toFixed(1)} degrees, keeps ${(100 * x.kept).toFixed(0)}% of its pull  [M, this run]`);
check(Object.values(res).every((x) => Math.abs(x.was - 1) < 0.02), "the case arose: with no drivetrain all three turn at exactly their grip");
check(res.fwd.turn < 0.88 && Math.abs(res.fwd.slip) < 0.5, "front-wheel drive runs wide under power: at least 12% less turn, and no tail");
check(res.rwd.turn > 1.1 && res.rwd.slip > 7, "the rear-drive V8 turns tighter and its tail steps out more than 7 degrees");
check(res.awd.turn > 0.9 && res.awd.turn < 1.0 && res.awd.slip < 2, "all-wheel drive stays planted: within 10% of its grip, under 2 degrees of tail");
check(res.awd.kept > 0.9 && res.awd.kept > res.rwd.kept + 0.05 && res.awd.kept > res.fwd.kept + 0.05, "and keeps more of its pull through the turn than either");
const small = at(drive(CARS.citycar, KMH, () => FLOOR, { secs: 1.5 }), 1.5).slip;
check(small > 0.5 && small < 0.6 * res.rwd.slip, `a small rear-drive four's tail moves too, but far less than the V8's (${small.toFixed(1)} against ${res.rwd.slip.toFixed(1)} degrees)`);
const wet = (c, w) => at(drive(carIn(c, w), KMH, () => FLOOR, { secs: 1.5 }), 1.5);
check(wet(R, "snow").slip > wet(R, "clear").slip && wet(CARS.citycar, "snow").slip > 1.5 * small && wet(F, "snow").turn < wet(F, "clear").turn && wet(A, "snow").turn > wet(F, "snow").turn + 0.1, "snow brings out more of each: more tail in rear-drive cars, wider still in the front-drive, the all-wheel drive barely changed");
const up = (id, u) => at(drive(tunedCar(id, { engine: 0, brakes: 0, handling: 0, ...u }), KMH, () => FLOOR, { secs: 1.5 }), 1.5).slip;
check(up("citycar", { engine: LEVELS }) > small + 0.1 && up("citycar", { handling: LEVELS }) < small - 0.1, "parts: a race engine lets the tail out further, race suspension holds it in");

console.log("3. each recovers");
const lift = (c) => drive(c, KMH, (t) => ({ steer: 1, slider: t < 1 - 1e-9 ? 1 : 0 }), { secs: 3 });
const lr = lift(R), lf = lift(F), la = lift(A), l911 = lift(CARS.midengine);
check(at(lr, 1).slip > 5 && at(lr, 1.5).slip < 1 && at(lr, 3).slip < 0.05, `the V8 mid-turn, throttle let go at 1 s: the tail goes from ${at(lr, 1).slip.toFixed(1)} degrees to ${at(lr, 1.5).slip.toFixed(2)} in half a second`);
check(at(lf, 1).turn < 0.88 && at(lf, 1.05).turn > 1.2 && Math.abs(at(lf, 3).turn - 1) < 0.02, `the front-drive car tucks in as the throttle is let go (${(100 * at(lf, 1).turn).toFixed(0)}% to ${(100 * at(lf, 1.05).turn).toFixed(0)}% of its grip), then settles at 100%`);
check(Math.max(...la.slice(20).map((x) => Math.abs(x.turn - 1))) < 0.05, "the all-wheel-drive car hardly notices");
check(Math.max(...l911.slice(20).map((x) => x.slip)) > 2 && at(l911, 3).slip < 1, "the rear-engine car swings its tail on a lift, and it comes back");
const settled = CAR_IDS.every((id) => ROAD.every((w) => { const r = drive(carIn(CARS[id], w), KMH, (t) => ({ steer: t < 1 ? 1 : 0, slider: 1 }), { secs: 3 }); return Math.abs(at(r, 2).slip) < 0.6 && r.every((x) => Math.abs(x.slip) <= SLIP_MAX * DEG + 1e-9) && Math.abs(at(r, 3).psi - at(r, 2.5).psi) < 1e-3; }));
check(settled, "the wheel let go under full power: every car in every weather has its tail in within a second and stops turning");
const full = { engine: LEVELS, brakes: LEVELS, handling: LEVELS };
const worst = Math.max(...CAR_IDS.map((id) => Math.max(...drive(carIn(tunedCar(id, { ...full, handling: 0 }), "snow"), KMH, (t) => ({ steer: Math.floor(t / 0.6) % 2 ? -1 : 1, slider: 1 }), { secs: 5 }).map((x) => Math.abs(x.slip)))));
check(worst > 8 && worst <= SLIP_MAX * DEG + 1e-9, `the worst hands, a race engine and snow: no tail passes ${(SLIP_MAX * DEG).toFixed(0)} degrees (furthest ${worst.toFixed(1)}), so no car can spin`);
const same = CAR_IDS.every((id) => { const h = (t) => ({ steer: Math.sin(3 * t), slider: t < 1.5 ? 0 : -0.5 }), a = drive(CARS[id], 100, h), b = drive(CARS[id], 100, h, { plain: true }); return a.every((x, i) => x.off === b[i].off && x.psi === b[i].psi && x.v === b[i].v && x.slip === 0); });
check(same, "off the throttle, coasting and braking, every car's path is bit for bit what it was before");

console.log("4. it can still be steered into a gap");
/* THE LATE DRIVER [instrument]: 0.2 s behind what is on the screen, aiming one lane over at full throttle, going by the car's place, the way it travels and SEEN of the way its nose points beyond that. */
const LATE = Math.round(0.2 / DT), SEEN = 0.4, WN = 1.6;
const unshape = (s) => { let lo = 0, hi = 1; const a = Math.min(1, Math.abs(s)); for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (shapeSteer(m) < a) lo = m; else hi = m; } return Math.sign(s) * lo; };
function laneOver(id, w, plain = false) {
  const car = carIn(CARS[id], w), kmh = Math.min(160, 0.75 * car.topKmh), seen = [];
  const r = drive(car, kmh, (t, me) => { seen.push({ off: me.off, psi: me.psi + SEEN * (me.slip ?? 0) }); const q = seen[Math.max(0, seen.length - 1 - LATE)], v = kmh / 3.6; return { steer: unshape((-(WN * WN) * (q.off - 3.6) / v - 2 * WN * q.psi) / yawRateFor(1, v, car.grip)), slider: 1 }; }, { secs: 8, plain, pin: true, assist: ASSIST_LOW });
  return { over: Math.max(0, ...r.map((x) => x.off - 3.6)), end: Math.max(...r.slice(-20).map((x) => Math.abs(x.off - 3.6))), slip: Math.max(...r.map((x) => Math.abs(x.slip))), there: r.find((x) => x.off > 3.3)?.t ?? Infinity };
}
const ROOM = 0.9;   // m from the lane's middle at which a 1.8 m car's side meets the line of a 3.6 m lane [D]
const lanes = CAR_IDS.flatMap((id) => ROAD.map((w) => ({ id, w, ...laneOver(id, w), was: laneOver(id, w, true) })));
for (const w of ROAD) { const l = lanes.filter((x) => x.w === w), far = l.reduce((a, b) => (b.over > a.over ? b : a)); console.log(`      ${w}: furthest past the middle ${far.over.toFixed(2)} m (${CARS[far.id].name}); before, ${Math.max(...l.map((x) => x.was.over)).toFixed(2)} m  [M, this run]`); }
check(lanes.every((x) => x.was.over < 0.1) && Math.max(...lanes.map((x) => x.slip)) > 6, "the case arose: the driver changes lane cleanly without drivetrains, and with them the tail did step out");
check(lanes.every((x) => x.over < ROOM && x.end < ROOM / 2), "every car, in every weather, stays inside the lane it moved to and settles there");
check(lanes.filter((x) => x.w === "clear").every((x) => x.over < 0.35), "and in the dry within 0.35 m of its middle");
check(lanes.every((x) => x.there < x.was.there + 0.35), "none takes over 0.35 s longer to get there than before");

console.log("5. the game");
{
  const run = (id, hands, n, es = newEndless(3, { car: id })) => { for (let i = 0; i < n; i++) es = enTick({ ...es, end: null }, hands(i)); return es; };
  const es0 = newEndless(3, { car: "hellcat" }), es = run("hellcat", () => ({ steer: 1, slider: 1 }), 16, es0), me = es.me, deg = (me.slip * 180) / Math.PI;
  check(deg > 3, `the case arose: 0.8 s of full steer and throttle in the ${CARS.hellcat.name} on the game's own road has the tail out ${deg.toFixed(1)} degrees`);
  const p = driverPose(me, es.world.course), q = driverPose({ ...me, slip: 0 }, es.world.course), mine = es.world.actors.find((a) => a.player);
  check(Math.abs(((p.heading - q.heading + 540) % 360) - 180 - deg) < 1e-6 && p.x === q.x && p.y === q.y, "the pose turns by the tail's angle about the car's middle");
  check(Math.abs(poseOf(es.world, mine).rot - p.heading) < 1e-9, "and the traffic and contact read the same pose");
  const next = enTick({ ...es, end: null }, { steer: 1, slider: 1 }), drawn = carriedPlayer(me, DT);
  check(Math.abs(drawn.slip - next.me.slip) < 0.004, `the picture between ticks moves the tail the way the next tick does (${(drawn.slip * DEG).toFixed(2)} against ${(next.me.slip * DEG).toFixed(2)} degrees)`);
  check(carriedPlayer({ ...me, slip: undefined, slipDot: undefined }, 0.02).slip === undefined && driverPose({ ...me, slip: undefined }, es.world.course).heading === q.heading, "a car with no drivetrain is posed as it always was");
  const cal = run("hellcat", (i) => ({ steer: i < 16 ? 1 : 0, slider: i < 16 ? 1 : 0 }), 40, es0);
  check(Math.abs(cal.me.slip * DEG) < 0.05, "hands off, the tail is in");
  const rig = run(RIG_ID, () => ({ steer: 0.3, slider: 1 }), 10, newEndless(3, { car: RIG_ID })), none = run(null, () => ({ steer: 0.3, slider: 1 }), 10, { ...newEndless(3), car: null });
  check(rig.me.v > 5 && rig.me.slip === undefined && none.me.v > 5 && none.me.slip === undefined, "the truck's run and a run with no car carry none of it");
  const hw = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), g = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(/shown0\.slip \? \{ heading: p\.heading - \(shown0\.slip \* 180\) \/ Math\.PI \}/.test(hw), "the chase camera follows the way the car travels, so the tail is seen to step out");
  check(/driveLabel\(base\)/.test(g) && /driveFeel\(base\)/.test(g), "the garage shows the car's drivetrain and how it feels");
}
console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
