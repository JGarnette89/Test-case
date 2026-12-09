/* =====================================================================
   THE PLAYER AT THE WHEEL: the car, the two controls, and contact.

   What "feels right to drive" is the maintainer's to judge on a phone.
   What can be checked here is that the model underneath is honest: the
   slider is monotone with a coasting band in the middle and a real
   emergency stop at the bottom; the wheel is limited by lock at walking
   pace and by grip at speed, and does nothing at rest; a road that bends
   under a straight wheel really does drift the car, and a driver who
   steers can really hold a lane through the stage-0 bends; contact says
   yes for a car you hit and never for one a lane away; and the pointer
   arithmetic puts the thumb where it says.
   ===================================================================== */
import { accelFor, yawRateFor, curvatureAt, stepPlayer, playerPose, touching, newPlayer, stepPlayerOn, ASSIST, ACCEL_MAX, BRAKE_MAX, NEUTRAL, HOLD_W, holdAt, holdBand, resistance, DRAG, T_MAX, V_MAX, GRIP } from "../src/sim/player.js";
import { readFileSync } from "node:fs";
import { controls, sliderValue, STEER_TRAVEL, SLIDER_W, SLIDER_TOP, SIGNAL_ZONE } from "../src/iso/controls.js";
import { valleyRoad, poseAt, LANE } from "../src/iso/road.js";
import { seedScene, stepWithPlayer, carsOf, DT } from "../src/iso/world.js";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };

/* 1. The slider. */
{
  const v = 15;
  const us = Array.from({ length: 401 }, (_, i) => -1 + i / 200);
  let mono = true, jump = 0;
  for (const g of [0, 0.08, 0.23, -0.08, -0.23]) for (const vv of [0, 5, 15, 25, 33]) {
    let prev = null;
    for (const u of us) { const a = accelFor(u, vv, g); if (prev != null) { if (a < prev - 1e-9) mono = false; jump = Math.max(jump, Math.abs(a - prev)); } prev = a; }
  }
  /* The steepest legitimate piece is the short ramp between the neutral band and a hold point that sits just above it at rest (0.14 per half-percent); a discontinuity would be the coast's whole 0.25 or more. */
  check(mono && jump < 0.2, `acceleration never falls as the slider rises, on the flat, uphill and down, and never jumps (largest step ${jump.toFixed(3)} m/s^2 per half-percent of travel)`);
  check(accelFor(0, v) < 0 && accelFor(NEUTRAL, v) === accelFor(-NEUTRAL, v) && accelFor(0, v) === accelFor(NEUTRAL, v), `the neutral band coasts, and coasts the same across its width (${accelFor(0, v).toFixed(2)} m/s^2 at 54 km/h)`);
  check(accelFor(0, 0) < 0 && accelFor(0, 30) < accelFor(0, 10), "coasting slows harder the faster you go");
  check(accelFor(-1, v) <= -BRAKE_MAX && Math.abs(accelFor(1, 0) - ACCEL_MAX) < 1e-9 && accelFor(1, v) < ACCEL_MAX, `full brake is at least ${BRAKE_MAX} m/s^2 (${(-accelFor(-1, v)).toFixed(2)} at 54 km/h, the road's share on top), full throttle ${ACCEL_MAX.toFixed(2)} from rest and less at speed (${accelFor(1, v).toFixed(2)})`);
  check(accelFor(-0.5, v) > accelFor(-1, v) && accelFor(-0.5, v) < -1.5, `half brake is partial (${accelFor(-0.5, v).toFixed(2)} m/s^2)`);
  check(Math.abs(accelFor(1, V_MAX)) < 1e-9 && accelFor(1, V_MAX - 1) > 0, `full throttle runs out exactly at V_MAX: the top speed is where the road takes all the engine has (${T_MAX.toFixed(2)} m/s^2), not a clamp`);
}

/* 1b. THE MAINTAIN BAND: where the throttle pays for the speed, and it moves.
   The maintainer's ask -- "a clear section that will maintain steady
   speed, dependant on the speed of the car itself" -- and the physics
   it comes from: the point rises with speed because air does, and with
   the road because a hill does. Inside the band the speed is held
   EXACTLY; just outside it, the car goes the way the thumb went. */
{
  const holds = [0, 5, 10, 15, 20, 25].map((vv) => holdAt(vv));
  check(holds.every((h, i) => i === 0 || h > holds[i - 1]), `the hold point climbs with speed: ${holds.map((h) => h.toFixed(2)).join(" -> ")} from 0 to 90 km/h`);
  check(holdAt(15, 0.05) > holdAt(15) && holdAt(15, -0.05) < holdAt(15), `and with the road: ${holdAt(15).toFixed(2)} on the flat at 54 km/h, ${holdAt(15, 0.05).toFixed(2)} up a 5% grade, ${holdAt(15, -0.05).toFixed(2)} down one`);
  let exact = true, sided = true;
  for (const g of [0, 0.05, 0.12, -0.03]) for (const vv of [2, 8, 15, 22, 28]) {
    const b = holdBand(vv, g);
    for (const u of [b.lo, b.at, b.hi]) if (Math.abs(accelFor(u, vv, g)) > 1e-9) exact = false;
    if (b.hi < 1 && !(accelFor(b.hi + 0.02, vv, g) > 0)) sided = false;
    if (!(accelFor(b.lo - 0.02, vv, g) < 0)) sided = false;
  }
  check(exact, "across the band, from its lower edge to its upper, the car neither gains nor loses speed");
  check(sided, "a thumb's width above it the car gains speed, a thumb's width below it loses");
  /* The loop closes: hold the slider still and the speed settles where that position IS the hold point. */
  for (const u of [0.3, 0.5, 0.7]) {
    let vv = 0;
    for (let i = 0; i < 20 * 240; i++) vv = Math.max(0, vv + accelFor(u, vv) * 0.05);
    const b = holdBand(vv);
    check(u >= b.lo - 1e-3 && u <= b.hi + 1e-3, `slider held at ${u}: the car settles at ${(vv * 3.6).toFixed(0)} km/h, and ${u} is inside that speed's band [${b.lo.toFixed(2)}, ${b.hi.toFixed(2)}]`);
  }
  const steep = holdBand(19.4, 0.23);
  check(steep.lo > 1 && accelFor(1, 19.4, 0.23) < 0, `up stage 0's 23% hill at 70 km/h the band is off the top of the slider (${steep.at.toFixed(2)}) and full throttle loses speed (${accelFor(1, 19.4, 0.23).toFixed(2)} m/s^2): the screen says "can't hold"`);
  check(holdBand(16.7, 0.23).lo < 1 && accelFor(1, 16.7, 0.23) === 0, "at 60 it just holds, at full throttle, inside the band's forgiveness");
  const down = holdBand(11.1, -0.23);
  check(down.at < -NEUTRAL && Math.abs(accelFor(down.at, 11.1, -0.23)) < 1e-9 && accelFor(0, 11.1, -0.23) > 0, `down it at 40 km/h the hold point is on the brake (${down.at.toFixed(2)}) and coasting gains speed (${accelFor(0, 11.1, -0.23).toFixed(2)} m/s^2)`);
  check(HOLD_W * 2 >= 0.1, `the band is ${(HOLD_W * 2 * 100).toFixed(0)}% of the slider's travel: findable with a thumb (drawSlider draws it where holdBand puts it)`);
}

/* 2. The wheel. */
{
  check(yawRateFor(1, 0) === 0, "a stationary car does not turn");
  const r = (v) => v / yawRateFor(1, v);
  check(r(2) < 5 && r(2) > 3, `at walking pace the turn is at the lock, about four metres (${r(2).toFixed(1)} m)`);
  check(r(17) > 40 && r(17) < 60, `at 60 km/h the turn is limited by grip, about fifty metres (${r(17).toFixed(1)} m)`);
  check(yawRateFor(-0.5, 10) === -yawRateFor(0.5, 10), "left is the mirror of right");
  check(Math.abs(yawRateFor(1, 17) * 17 - 6.0) < 1e-6, "full deflection at speed is exactly the grip limit's sideways acceleration");
}

/* 3. The road under the car. */
{
  const road = valleyRoad();
  const ks = []; for (let s = 10; s < road.length - 10; s += 5) ks.push(curvatureAt(road, poseAt, s));
  check(ks.some((k) => k > 1e-3) && ks.some((k) => k < -1e-3), "the valley road bends both ways");
  const R = 1 / Math.max(...ks.map(Math.abs));
  check(R > 80 && R < 400, `its tightest bend is a road bend, not a corner (radius ${R.toFixed(0)} m)`);

  /* A straight wheel on a bending road: the car leaves the lane. */
  let me = newPlayer(0, LANE / 2, 16.7);
  let left = null;
  for (let i = 0; i < 20 * 40; i++) {
    me = stepPlayer(me, { steer: 0, slider: 0.55 }, road, poseAt, DT);
    if (left == null && Math.abs(me.off - LANE / 2) > LANE / 2) left = me.s;
  }
  check(left != null && left < road.length, `a wheel held straight leaves the lane on the first bend (at ${left?.toFixed(0)} m)`);

  /* A driver who steers holds it: a plain proportional controller, the
     kind a thumb is. */
  me = newPlayer(0, LANE / 2, 16.7);
  let worst = 0, peak = 0;
  while (me.s < road.length - 5) {
    const steer = Math.max(-1, Math.min(1, -(me.off - LANE / 2) * 0.3 - me.psi * 3));
    /* The hill pushes now: coasting down the 23% descent gains speed, so a thumb that wants 60 has to brake there, which is the point of modelling it. */
    me = stepPlayer(me, { steer, slider: me.v < 16.7 ? 0.6 : me.v > 17.0 ? -0.4 : 0 }, road, poseAt, DT);
    worst = Math.max(worst, Math.abs(me.off - LANE / 2));
    peak = Math.max(peak, me.v);
  }
  check(worst < 0.8, `a steering driver holds the lane the whole road at 60 km/h (worst ${worst.toFixed(2)} m off centre)`);
  check(peak < 17.5, `and the slider holds the speed (peak ${(peak * 3.6).toFixed(0)} km/h)`);

  /* Off the road the car crawls and can come back. */
  me = { ...newPlayer(100, road.width / 2 + 3, 20), psi: 0 };
  for (let i = 0; i < 20 * 5; i++) me = stepPlayer(me, { steer: 0, slider: 1 }, road, poseAt, DT);
  check(me.v < 9, `on the grass, full throttle crawls (${(me.v * 3.6).toFixed(0)} km/h after 5 s)`);
  let back = null;
  for (let i = 0; i < 20 * 12 && back == null; i++) {
    const steer = Math.max(-1, Math.min(1, -(me.off - LANE / 2) * 0.3 - me.psi * 3));
    me = stepPlayer(me, { steer, slider: 0.6 }, road, poseAt, DT);
    if (Math.abs(me.off - LANE / 2) < 0.5 && Math.abs(me.psi) < 0.1) back = i * DT;
  }
  check(back != null, `and a driver steering for the lane is back in it, straight, within ${back?.toFixed(1)} s`);
}

/* 4. Contact. */
{
  const a = { x: 0, y: 0, z: 0, heading: 0 };
  const at = (x, y, heading = 0, z = 0) => ({ x, y, z, heading });
  check(touching(a, at(4.3, 0)) && !touching(a, at(4.7, 0)), "nose to tail: touching at 4.3 m between centres, clear at 4.7 (a car is 4.5 m long)");
  check(touching(a, at(0, 1.7)) && !touching(a, at(0, 2.1)), "abeam: touching at 1.7 m, clear at 2.1 (a car is 1.8 m wide)");
  check(!touching(a, at(0, LANE)), "a car a lane over never touches");
  check(!touching(a, at(0, 0, 0, 6.5)), "a car on the overpass never touches one beneath it");
  check(touching(at(3, 1, 45), a) === touching(a, at(3, 1, 45)), "contact is symmetric");
}

/* 5. The player in the traffic: followed, never driven through by the step. */
{
  let scene = seedScene(3, 60);
  let me = newPlayer(120, LANE / 2, 0);   // stopped in the lane
  for (let i = 0; i < 20 * 20; i++) {
    me = stepPlayer(me, { steer: 0, slider: 0 }, scene.valley, poseAt, DT);
    scene = stepWithPlayer(scene, me);
  }
  const fwd = scene.worlds[0].world.actors;
  const player = fwd.find((a) => a.player);
  const behind = fwd.filter((a) => !a.player && a.s < player.s).sort((p, q) => q.s - p.s)[0];
  check(player && Math.abs(player.s - me.s) < 1e-9, "the player is an actor in the traffic's world, where the screen put them");
  check(behind && player.s - behind.s > 4.5 && behind.v < 1, `the car behind a stopped player stops behind them (${(player.s - behind.s).toFixed(1)} m back, ${(behind.v * 3.6).toFixed(0)} km/h)`);
  const drawn = carsOf(scene, 0).flatMap((r) => r.cars).find((c) => c.player);
  check(drawn && drawn.colour && Math.abs(drawn.weave - (me.off - LANE / 2)) < 1e-9, "the renderer gets the player in their own colour at their own offset");
  const pose = playerPose(me, scene.valley, poseAt);
  check(Number.isFinite(pose.x) && Number.isFinite(pose.heading), "and a finite pose");
}

/* 6. The pointer arithmetic. */
{
  const box = { w: 400, h: 600 };
  const c = controls();
  c.pointer("down", 1, box.w - SLIDER_W / 2, SLIDER_TOP, box);
  check(c.state.slider === 1, "a thumb at the top of the track is full throttle");
  const mid = (SLIDER_TOP + box.h - 24) / 2;
  c.pointer("move", 1, box.w - SLIDER_W / 2, mid, box);
  check(c.state.slider === 0, "at the middle it is neutral");
  c.pointer("up", 1, box.w - SLIDER_W / 2, mid, box);
  c.pointer("down", 2, 100, 300, box);
  c.pointer("move", 2, 100 + STEER_TRAVEL / 2, 300, box);
  check(c.state.steer === 0.5, "half a thumb-sweep right is half lock");
  c.pointer("move", 2, 100 - 3 * STEER_TRAVEL, 300, box);
  check(c.state.steer === -1, "and it clamps at full lock");
  c.pointer("up", 2, 0, 0, box);
  check(c.state.steer === 0, "the wheel centres when the thumb lifts");
  const hold = controls(), spring = controls({ spring: true });
  hold.pointer("down", 1, box.w - 1, SLIDER_TOP, box); hold.pointer("up", 1, box.w - 1, SLIDER_TOP, box);
  spring.pointer("down", 1, box.w - 1, SLIDER_TOP, box); spring.pointer("up", 1, box.w - 1, SLIDER_TOP, box);
  check(hold.state.slider === 1 && spring.state.slider === 0, "the slider holds where it is left, or springs back, as configured");
  check(sliderValue(0, box) === 1 && sliderValue(box.h, box) === -1, "above and below the track clamp to the ends");
  /* The indicators: a tap in a top corner toggles that signal; a drag
     from there steers and signals nothing; the other side switches. */
  const s = controls();
  s.pointer("down", 3, 20, 20, box, 1000); s.pointer("up", 3, 20, 20, box, 1100);
  check(s.state.signal === "left", "a tap in the top-left corner signals left");
  s.pointer("down", 4, box.w - 20, 20, box, 2000); s.pointer("up", 4, box.w - 20, 20, box, 2100);
  check(s.state.signal === "right", "a tap top-right switches it to right");
  s.pointer("down", 5, box.w - 20, 20, box, 3000); s.pointer("up", 5, box.w - 20, 20, box, 3100);
  check(s.state.signal === null, "and tapping the same side again cancels it");
  s.pointer("down", 6, 20, 20, box, 4000); s.pointer("move", 6, 20 + STEER_TRAVEL, 20, box, 4050);
  check(s.state.steer === 1 && s.state.signal === null, "a drag that starts in the corner is steering, not a signal");
  s.pointer("up", 6, 20 + STEER_TRAVEL, 20, box, 4100);
  check(s.state.signal === null && s.state.steer === 0, "and lifting it signals nothing");
  s.pointer("down", 7, 20, 20, box, 5000); s.pointer("up", 7, 20, 20, box, 5600);
  check(s.state.signal === null, "a press held longer than a tap is not a tap");
  check(s.signal("left") === "left" && s.signal("left") === null, "the keyboard's q and e toggle the same signal");
  check(SIGNAL_ZONE.h < SLIDER_TOP, "the slider's track starts below the right-hand signal zone, so a thumb on it is never a signal");
}


console.log("\nLANE ASSIST: it removes drift with the hands off, and never touches a car the player is steering");
{
  /* Synthetic roads in the player's own frame: a straight, a gentle bend, a sharp one. */
  const road = (R, box = null) => ({ length: 2000, headingAt: (s) => (R ? (s / R) * 180 / Math.PI : 0), edges: { left: -5.4, right: 1.8 }, lane: 3.6, ...(box ? { box, arcAt: () => 0 } : {}) });
  const drive = (geom, strength, steerFn, secs, start = { off: 1.2, psi: 0.06 }) => {
    let me = { ...newPlayer(0, start.off, 13.9), psi: start.psi };
    const tr = [];
    for (let i = 0; i < secs * 20; i++) { me = stepPlayerOn(me, { steer: steerFn(i * 0.05), slider: 0.25, assist: strength }, geom, 0.05); tr.push(me); }
    return tr;
  };
  const worstAfter = (t, from) => Math.max(...t.slice(from).map((m) => Math.abs(m.off)));
  for (const [name, R] of [["a straight", 0], ["a gentle bend (R 400 m)", 400]]) {
    const none = drive(road(R), ASSIST.off, () => 0, 12), gentle = drive(road(R), ASSIST.gentle, () => 0, 12);
    check(worstAfter(gentle, 80) < 0.5 && Math.abs(gentle.at(-1).psi) < 0.01 && worstAfter(none, 80) > 3,
      `on ${name}, hands off from 1.2 m out and 3.4 degrees off: gentle assist holds the lane centre within ${worstAfter(gentle, 80).toFixed(2)} m after 4 s; with none the car drifts ${worstAfter(none, 80).toFixed(1)} m`);
  }
  const sharp = drive(road(80), ASSIST.gentle, () => 0, 12);
  check(worstAfter(sharp, 60) > 3, `and its authority is limited: on a sharp bend (R 80 m) gentle does not drive the corner for you (${worstAfter(sharp, 60).toFixed(1)} m off) -- a bend is still driven`);
  for (const [label, fn] of [["a steady steer", () => 0.1], ["a weave", (t) => 0.2 * Math.cos(t * 2)], ["a slow weave, long near centre", (t) => 0.12 * Math.cos(t * 0.8)]]) {
    const a = drive(road(0), ASSIST.firm, fn, 8), b = drive(road(0), ASSIST.off, fn, 8);
    check(a.every((m, i) => m.off === b[i].off && m.psi === b[i].psi), `hands on (${label}): the firmest assist leaves the car exactly where no assist does -- it never fights the wheel`);
  }
  const inBox = drive(road(0, [0, 2000]), ASSIST.firm, () => 0, 4), inBoxOff = drive(road(0, [0, 2000]), ASSIST.off, () => 0, 4);
  check(inBox.every((m, i) => m.off === inBoxOff[i].off && m.psi === inBoxOff[i].psi), "and inside an intersection it does nothing: the turn there is committed");
}

/* SLICE 25: THE OPT-IN TOP SPEED. `input.vmax` replaces V_MAX in the speed clamp and its off-road quarter; absent, the world is the old one bit for bit. */
console.log("\nOPT-IN TOP SPEED (input.vmax, slice 25): absent it is V_MAX, tick for tick");
{
  const road = { length: 20000, headingAt: () => 0, edges: { left: -5.4, right: 1.8 }, lane: 3.6 };
  /* a slider that accelerates, holds, brakes to a stop and goes again, so the clamp, the coast band and the stop are all in the run; off the road for the second half of it (the quarter clamp) */
  const sliderAt = (i) => (i < 600 ? 1 : i < 800 ? 0 : i < 1000 ? -1 : 1);
  const run = (extra, offFrom) => { let me = newPlayer(0, 0.9, 0); const tr = [me]; for (let i = 0; i < 1600; i++) { const geom = i >= offFrom ? { ...road, edges: { left: -20, right: -15 } } : road; me = stepPlayerOn(me, { steer: 0, slider: sliderAt(i), assist: 0, ...extra }, geom, 0.05); tr.push(me); } return tr; };
  for (const [name, off] of [["on the road", 1e9], ["with the second half off it (the quarter clamp)", 800]]) {
    const a = run({}, off), b = run({ vmax: V_MAX }, off);
    check(Math.max(...a.map((m) => m.v)) >= V_MAX - 0.5 && a.some((m, i) => i > 1000 && m.v < 0.01 && a[i - 1].v > 0.01 || i > 900 && m.v < 1), `the case arose ${name}: the run reaches ${Math.max(...a.map((m) => m.v)).toFixed(1)} m/s (V_MAX ${V_MAX}) and brakes to a crawl or a stop  [M, this run]`);
    check(a.every((m, i) => JSON.stringify(m) === JSON.stringify(b[i])), `${name}: a world driven with vmax absent is identical, tick for tick (${a.length} ticks), to one driven with vmax: V_MAX`);
  }
  const fast = run({ vmax: 55, power: 3, drag: DRAG / 10 }, 1e9), offFast = run({ vmax: 55, power: 3, drag: DRAG / 10 }, 400);   // a tenth of the drag so the pull is enough for 55 m/s (REVISED this slice, the line is this slice's own: it relied on the removed `tref`)
  check(Math.max(...run({}, 1e9).map((m) => m.v)) <= V_MAX + 1e-9, `the case arose: the old car never passes V_MAX (${Math.max(...run({}, 1e9).map((m) => m.v)).toFixed(2)} m/s)  [M, this run]`);
  check(Math.max(...fast.map((m) => m.v)) > V_MAX + 5 && Math.max(...fast.map((m) => m.v)) <= 55 + 1e-9, `and with vmax 55 (and the pull for it) the car goes past it, to ${Math.max(...fast.map((m) => m.v)).toFixed(1)} m/s, and no farther than 55  [M, this run]`);
  check(Math.max(...offFast.slice(500).map((m) => m.v)) <= 55 / 4 + 1e-9 && offFast.slice(500).some((m) => Math.abs(m.v - 55 / 4) < 1e-9), `the case arose: off the road with vmax 55 the clamp binds, at exactly its quarter, ${55 / 4} m/s (never V_MAX/4 = ${V_MAX / 4})  [M, this run]`);
  /* THE OPT-IN DRAG (slice 25): `input.drag` replaces DRAG in the resistance the throttle and its hold band pay; absent it is DRAG, the old expressions bit for bit. */
  const dragOf = (extra) => { let me = newPlayer(0, 0.9, 0); const tr = [me]; for (let i = 0; i < 1600; i++) { me = stepPlayerOn(me, { steer: 0, slider: sliderAt(i), assist: 0, ...extra }, road, 0.05); tr.push(me); } return tr; };
  const d0 = dragOf({}), d1 = dragOf({ drag: DRAG }), dLow = dragOf({ drag: DRAG / 10, vmax: 55, power: 3 });
  check(Math.max(...d0.map((m) => m.v)) >= V_MAX - 0.5 && d0.some((m, i) => i > 900 && m.v < 1), `the case arose: the drag run reaches ${Math.max(...d0.map((m) => m.v)).toFixed(1)} m/s and brakes to a crawl  [M, this run]`);
  check(d0.every((m, i) => JSON.stringify(m) === JSON.stringify(d1[i])), `a world driven with drag absent is identical, tick for tick (${d0.length} ticks), to one driven with drag: DRAG`);
  check(holdBand(20).hi === holdBand(20, 0, DRAG).hi && accelFor(0.9, 20, 0, 1) === accelFor(0.9, 20, 0, 1, DRAG) && resistance(20) === resistance(20, 0, DRAG), "holdBand, accelFor and resistance with drag absent are the old expressions");
  check(Math.max(...dLow.map((m) => m.v)) > Math.max(...d0.map((m) => m.v)) + 5 && resistance(30, 0, DRAG / 10) < resistance(30), `and a tenth of the drag lets the same pedal go farther: ${Math.max(...dLow.map((m) => m.v)).toFixed(1)} against ${Math.max(...d0.map((m) => m.v)).toFixed(1)} m/s  [M, this run]`);
}

/* SLICE 26: THE OPT-IN GRIP AND BRAKES. `input.grip` replaces GRIP for the player's own car (the yaw limit, the yaw cap in a box, and the scrub band at CLEAN x grip / GRIP); `input.brake` replaces BRAKE_MAX (accelFor's braking, holdAt, holdBand). Absent, the old expressions bit for bit. */
console.log("\nOPT-IN GRIP AND BRAKES (input.grip, input.brake, slice 26): absent they are GRIP and BRAKE_MAX, tick for tick");
{
  const road = { length: 20000, headingAt: () => 0, edges: { left: -5.4, right: 1.8 }, lane: 3.6, box: [250, 420], arcAt: () => 0 };
  /* accelerates hard, steers a weave (nearly full lock inside a box, so the yaw cap and the scrub are exercised), brakes to a crawl, goes again; off the road for the last quarter */
  const sliderAt = (i) => (i < 500 ? 1 : i < 700 ? 0 : i < 900 ? -1 : 1), steerAt = (i, s) => (s >= 250 && s <= 420 ? 0.9 * Math.cos(i * 1.5) : 0.015 * Math.cos(i * 0.05))   // a quick weave of nearly full lock inside the box, where the yaw cap and the scrub band are the grip's;
  const run = (extra) => { let me = newPlayer(0, -1.8, 0); const tr = [me]; for (let i = 0; i < 1600; i++) { const geom = i >= 1200 ? { ...road, edges: { left: -20, right: -15 } } : road; me = stepPlayerOn(me, { steer: steerAt(i, me.s), slider: sliderAt(i), assist: 0, ...extra }, geom, 0.05); tr.push(me); } return tr; };
  const a = run({}), b = run({ grip: GRIP, brake: BRAKE_MAX });
  const inBoxTicks = a.filter((m) => m.s >= 250 && m.s <= 420).length;
  check(Math.max(...a.map((m) => m.v)) >= 20 && inBoxTicks >= 20 && a.some((m, i) => i > 800 && m.v < 1), `the case arose: the run reaches ${Math.max(...a.map((m) => m.v)).toFixed(1)} m/s, spends ${inBoxTicks} ticks inside the box's arc and brakes to a crawl  [M, this run]`);
  check(a.every((m, i) => JSON.stringify(m) === JSON.stringify(b[i])), `a world driven with grip and brake absent is identical, tick for tick (${a.length} ticks), to one driven with grip: GRIP, brake: BRAKE_MAX`);
  check(accelFor(-1, 20) === accelFor(-1, 20, 0, 1, DRAG, BRAKE_MAX) && holdAt(20, -0.1) === holdAt(20, -0.1, DRAG, BRAKE_MAX) && holdBand(20, -0.1).at === holdBand(20, -0.1, DRAG, BRAKE_MAX).at && yawRateFor(0.7, 20) === yawRateFor(0.7, 20, GRIP), "accelFor, holdAt, holdBand and yawRateFor with the new argument absent are the old expressions");
  const g = run({ grip: GRIP * 1.6 }), br = run({ brake: BRAKE_MAX * 1.5 });
  check(g.some((m, i) => m.psi !== a[i].psi) && br.some((m, i) => m.v !== a[i].v), `the case arose: a car with grip x1.6 steers differently from today's (yaw differs) and one braking x1.5 slows differently (speed differs)  [M, this run]`);
  /* the scrub band, one tick on a tight arc (kappa 0.012 at 25 m/s asks 7.5 m/s^2 of the tyres: past today's GRIP, inside the band of a car with grip 9.6), the same state both ways */
  const arc = { ...road, box: [0, 1000], arcAt: () => 0.012 }, at = { ...newPlayer(100, -1.8, 0), v: 25 };
  const dv = (extra) => stepPlayerOn(at, { steer: 0, slider: 0, assist: 0, ...extra }, arc, 0.05).v - stepPlayerOn(at, { steer: 0, slider: 0, assist: 0, ...extra }, { ...arc, arcAt: () => 0 }, 0.05).v;
  check(dv({}) < -0.05 && dv({ grip: 9.6 }) > dv({}) + 0.05 && dv({ grip: GRIP }) === dv({}), `the case arose: on an arc that asks 7.5 m/s^2 at 90 km/h a tick scrubs ${(-dv({})).toFixed(3)} m/s from today's car and ${(-dv({ grip: 9.6 })).toFixed(3)} from a car with grip 9.6 (its band is scaled with its grip), and grip: GRIP is today's exactly  [M, this run]`);
  check(yawRateFor(1, 40, 9) > yawRateFor(1, 40) && accelFor(-1, 30, 0, 1, DRAG, 11) < accelFor(-1, 30), `and more grip turns harder at speed (${yawRateFor(1, 40, 9).toFixed(3)} against ${yawRateFor(1, 40).toFixed(3)} rad/s at 144 km/h) and more brake stops harder (${accelFor(-1, 30, 0, 1, DRAG, 11).toFixed(2)} against ${accelFor(-1, 30).toFixed(2)} m/s^2)  [M, this run]`);
  /* THE TRAFFIC'S CORNERS ARE NOT THE PLAYER'S CAR'S: sim/corner.js takes the traffic's corner speeds from GRIP and no input may reach it. */
  const corner = readFileSync(new URL("../src/sim/corner.js", import.meta.url), "utf8");
  check(corner.length > 2000 && /import \{ CLEAN, GRIP \} from "\.\/player\.js"/.test(corner), "the case arose: corner.js was read and imports CLEAN and GRIP from player.js");
  check(/Math\.sqrt\(GRIP \/ kMax\)/.test(corner) && !/\b(input|inp|driven)\.(grip|brake)\b/.test(corner), "corner.js still reads GRIP for the traffic's corner speeds and never an input (no input.grip or input.brake read)");
}
/* SLICE 28: THE OPT-IN SIDE-STEP. `input.strafe` (m/s, signed) adds strafe x dt to the offset beside the heading's own, outside a box; absent or 0 the expression is the old one bit for bit. */
console.log("\nOPT-IN SIDE-STEP (input.strafe, slice 28): absent it is the old offset, tick for tick; 1 m/s moves the car 1 m a second more");
{
  const road = { length: 20000, headingAt: () => 0, edges: { left: -5.4, right: 1.8 }, lane: 3.6, box: [250, 420], arcAt: () => 0 };
  const sliderAt = (i) => (i < 500 ? 1 : i < 700 ? 0 : i < 900 ? -1 : 1), steerAt = (i, s) => (s >= 250 && s <= 420 ? 0.9 * Math.cos(i * 1.5) : 0.015 * Math.cos(i * 0.05));
  const run = (extra, n = 1600) => { let me = newPlayer(0, -1.8, 0); const tr = [me]; for (let i = 0; i < n; i++) { me = stepPlayerOn(me, { steer: steerAt(i, me.s), slider: sliderAt(i), assist: 0, ...extra }, road, 0.05); tr.push(me); } return tr; };
  const a = run({}), z = run({ strafe: 0 }), p = run({ strafe: 1 }, 40);
  const inBoxTicks = a.filter((m) => m.s >= 250 && m.s <= 420).length;
  check(Math.max(...a.map((m) => m.v)) >= 20 && inBoxTicks >= 20, `the case arose: the run reaches ${Math.max(...a.map((m) => m.v)).toFixed(1)} m/s and spends ${inBoxTicks} ticks inside the box's arc  [M, this run]`);
  check(a.every((m, i) => JSON.stringify(m) === JSON.stringify(z[i])), `a world driven with strafe absent is identical, tick for tick (${a.length} ticks), to one driven with strafe: 0`);
  /* in a straight, no-box stretch with the speed pinned and the wheel centred, 1 m/s is exactly 1 m a second of offset beyond 0 (stated here: 20 ticks of 0.05 s = 1 s) */
  const straight = { length: 20000, headingAt: () => 0, edges: { left: -50, right: 50 }, lane: 3.6 };
  const off = (strafe) => { let me = { ...newPlayer(0, 0, 0), v: 20 }; for (let i = 0; i < 20; i++) { me = stepPlayerOn(me, { steer: 0, slider: 0, assist: 0, strafe }, straight, 0.05); me = { ...me, v: 20 }; } return me.off; };
  check(Math.abs((off(1) - off(0)) - 1) < 1e-9 && Math.abs((off(-2.5) - off(0)) + 2.5) < 1e-9 && off(0) === 0, `the case arose: strafe: 1 moves off by ${(off(1) - off(0)).toFixed(6)} m in a second more than 0 (the wheel centred, 20 m/s), -2.5 by ${(off(-2.5) - off(0)).toFixed(6)}, and 0 by ${off(0)}  [M, this run]`);
  const inB = (st) => { let me = { ...newPlayer(300, 0, 0), v: 20 }; for (let i = 0; i < 10; i++) { me = stepPlayerOn(me, { steer: 0, slider: 0, assist: 0, strafe: st }, road, 0.05); me = { ...me, v: 20, s: 300 }; } return me.off; };
  check(inB(1) === inB(0), "inside a box the side-step adds nothing (the offset there is the arc's own record)");
}
if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log("\nOK: the car, the two controls and contact hold up; whether it feels right to drive is the phone's question.");
