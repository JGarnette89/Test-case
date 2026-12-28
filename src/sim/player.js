/* =====================================================================
   THE PLAYER AT THE WHEEL.

   SIMULATOR.md 1.1: two controls. Steering, left and right; and one
   vertical slider from throttle at the top through a neutral coasting
   band to partial and then full braking at the bottom. On the open road
   the player steers for real -- a bend is driven, not followed -- which
   is why this is a car with a heading and not a dot with a lane offset.

   The car lives in the ROAD'S frame: `s` metres along the road, `off`
   metres right of the centreline, `psi` radians of heading relative to
   the road's tangent. A road that bends under a car holding its wheel
   straight therefore drifts the car toward the outside of the bend,
   which is what makes the bend matter and what the wide line is
   measured in. Pure functions; the screen owns the state and the sim
   owns everybody else.
   ===================================================================== */
const WHEELBASE = 2.7;                     // m, a passenger car
const LOCK = (35 * Math.PI) / 180;         // full steering lock, at walking pace
export const GRIP = 6.0;                          // m/s^2 of sideways acceleration at full deflection: a road tyre's comfortable limit, not its edge
export const BRAKE_MAX = 7.5;              // m/s^2 the brakes add at full brake, on top of what the road already takes: an emergency stop
export const V_MAX = 33;                   // m/s, about 120 km/h: the car's, not the road's
export const NEUTRAL = 0.12;               // the slider's coasting band either side of centre
export const HOLD_W = 0.06;                // half-width of the maintain band, in slider travel: a thumb can find it, and has to

/* WHAT THE ROAD TAKES: rolling resistance, air rising with the square
   of speed, and the hill -- g times the grade, negative downhill. The
   throttle has to pay all of it to hold a speed, which is why the
   point on the slider that holds a speed climbs with the speed and
   with the road (the maintainer's "to maintain higher speeds will
   require more fuel input from the throttle"). The first two are the
   old coasting deceleration unchanged. */
const ROLL = 0.25, G = 9.81;
export const DRAG = 0.0025;
/* `drag`, OPT-IN (slice 25, a car of the game's choice): a per-car drag coefficient replacing DRAG. Absent it is DRAG, the old expression bit for bit. */
export const resistance = (v, grade = 0, drag = DRAG) => ROLL + drag * v * v + G * grade;
/* Full throttle supplies exactly what V_MAX costs on the flat, so the
   top speed is where the throttle runs out rather than a clamp, and
   full-throttle acceleration fades with speed the way a car's does. */
export const T_MAX = resistance(V_MAX);
export const ACCEL_MAX = T_MAX - ROLL;     // full throttle from rest on the flat: 2.72 m/s^2, a family car's pull-away

/* THE MAINTAIN POINT: where on the slider the throttle exactly pays
   for this speed on this grade. On the throttle when the road costs
   something (always, on the flat); on the brake going downhill, when
   the hill pays more than the road takes; past the top of the slider
   when the hill costs more than the engine has -- the car cannot hold
   this speed here, and the screen says so. The throttle's supply is
   linear in the slider, so this is the linear map inverted. */
export function holdAt(v, grade = 0, drag = DRAG, brake = BRAKE_MAX) {   // `brake`: OPT-IN (slice 26), a car's own braking; absent is BRAKE_MAX, the old expression
  const R = resistance(v, grade, drag);
  if (R >= 0) return NEUTRAL + (1 - HOLD_W - NEUTRAL) * (R / T_MAX);   // the band's top reaches 1 exactly at V_MAX on the flat
  return -NEUTRAL - (1 - NEUTRAL) * (-R / brake);
}

/* The band the screen draws: HOLD_W either side of the maintain point
   on the throttle side, where the car holds its speed exactly; a line
   on the brake side (downhill) where it is one point. `lo`/`hi` may
   run past 1, which the screen draws as "can't hold this here". */
export function holdBand(v, grade = 0, drag = DRAG, brake = BRAKE_MAX) {
  const at = holdAt(v, grade, drag, brake);
  if (at > NEUTRAL + HOLD_W) return { at, lo: at - HOLD_W, hi: at + HOLD_W };
  return { at, lo: at, hi: at };
}

/* THE SLIDER, from -1 (full brake) through the neutral band to +1
   (full throttle), to an acceleration.

   Coasting is what the road takes, so easing off IS slowing -- the
   maintainer's "slowing without braking". Braking is graduated below
   the band, from the coast (the first touch of the brake slows you a
   little more than lifting off did, never less) to BRAKE_MAX more than
   the coast at the bottom.

   THE THROTTLE HAS A MAINTAIN BAND, and it moves. From the coast at the
   neutral band's edge the throttle climbs to zero net acceleration at
   the band's lower edge, holds the speed exactly across the band, and
   climbs from its upper edge to full throttle at the top. The band
   sits at holdAt(v, grade), so holding a steady speed is finding the
   band and staying in it as it climbs with the speed and the hill:
   something the player DOES, which is what makes smoothness a skill
   the sheet can read. Continuous and monotone in the slider. */
export function accelFor(slider, v, grade = 0, power = 1, drag = DRAG, brake = BRAKE_MAX) {   // `drag`: OPT-IN like `power` (slice 25); absent is DRAG, the old expressions bit for bit. `brake`: OPT-IN the same way (slice 26), replacing BRAKE_MAX
  const R = resistance(v, grade, drag), coast = -R;
  if (slider < -NEUTRAL) {
    const frac = (-slider - NEUTRAL) / (1 - NEUTRAL);
    return coast - frac * brake;
  }
  if (slider <= NEUTRAL) return coast;
  /* full throttle's net: negative on a hill steeper than the engine. */
  const top = (power === 1 ? T_MAX : power * T_MAX) - R;       // OPT-IN `power`: the game's boost after GO; absent or 1 is the old expression, bit for bit
  const { lo, hi } = holdBand(v, grade, drag, brake);
  if (lo <= NEUTRAL) return coast + ((slider - NEUTRAL) / (1 - NEUTRAL)) * (top - coast);   // no room for a band (downhill): one ramp
  if (slider < lo) return coast * ((lo - slider) / (lo - NEUTRAL));
  if (slider <= hi || hi >= 1) return 0;
  return top * ((slider - hi) / (1 - hi));
}

/* THE SLIDER POSITION FOR AN ACCELERATION: `accelFor` inverted. It is
   monotone and continuous in the slider (checked), so a bisection finds
   the one position that gives `a` at this speed and grade -- on the
   brake, in the coast band, or even on the throttle when the road takes
   more than the stop needs. Clamped to the slider's ends. */
export function sliderFor(a, v, grade = 0, power = 1, drag = DRAG) {
  let lo = -1, hi = 1;
  if (a <= accelFor(-1, v, grade)) return -1;
  if (a >= accelFor(1, v, grade, power, drag)) return 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (accelFor(mid, v, grade, power, drag) < a) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* THE PRESSURE THAT STOPS YOU AT THE LINE -- the brake's answer to the
   throttle's hold band, and the same shape (the maintainer liked the
   hold band; SIMULATOR.md 1.1.11).

   A car at speed v with d metres to where it must be at rest needs a
   constant deceleration of v^2 / 2d. `at` is the slider position that
   gives it. The property that makes it a mechanic rather than a gauge:
   HOLD THE SLIDER EXACTLY THERE AND THE MARKER STAYS STILL, because a
   constant deceleration keeps v^2 / 2d constant all the way in. Brake
   less and the stop you need grows -- the marker slides down the
   slider, more pressure the later you leave it; brake more and it rises
   toward you. Tracking it smoothly is the skill.

   The band `[lo, at]` is every position that stops you between the
   target and `tol` short of it -- "at the line" by the sim's own reach
   (crossing.js AT_LINE). `can` is false when even full brake cannot
   stop the car in time: the screen says so, the way the throttle says
   it cannot hold a hill. */
export function stopBand(v, d, grade = 0, tol = 2.0) {
  if (v < 0.3 || d <= 0.05) return null;
  const need = (dd) => -(v * v) / (2 * Math.max(0.05, dd));
  const at = sliderFor(need(d), v, grade);
  const lo = sliderFor(need(Math.max(0.05, d - tol)), v, grade);
  return { at, lo, hi: at, can: accelFor(-1, v, grade) <= need(d) + 1e-9, need: -need(d) };
}

/* THE SAME MARKER FOR A CORNER: the pressure that brings the car down
   to the corner's clean speed by the time it reaches the arc. A stop is
   the special case where that speed is zero, so the brake has ONE
   mechanic -- get to the speed you need where you need it -- and the
   turn's speed advice is on the slider with it, where the thumb is,
   rather than only in words at the top of the screen. The band is every
   pressure that arrives between 80% of the clean speed and the clean
   speed itself: slower than that is the crawl the turn verdict calls
   slow. Null when the car is already at the bottom of the band -- there
   is nothing more to brake for, and the hold band is the right advice.

   THE BAR AIMS AT THE MIDDLE OF THE BAND, 90% of the clean speed, not
   at its edge. The clean speed is the boundary of "clean" -- a hair over
   it is a rough turn -- so a bar on the boundary rewarded a driver who
   tracked it perfectly with a rough turn one time in two (measured:
   15 km/h into a 14 km/h corner). A stop's bar can sit on the line
   because the line has room past it before "over"; a corner's edge has
   none. */
export function slowBand(v, d, vEnd, grade = 0) {
  /* Shown until the car is at the bottom of the band, not merely under
     the clean speed: a marker that vanished at the clean speed left a
     driver who had tracked it holding exactly that speed into the arc,
     on the knife edge the bar was moved off. */
  if (v <= 0.8 * vEnd || d <= 0.5) return null;
  const need = (ve) => -(v * v - ve * ve) / (2 * d);
  const at = sliderFor(need(0.9 * vEnd), v, grade);
  const lo = sliderFor(need(0.8 * vEnd), v, grade);
  const hi = sliderFor(need(vEnd), v, grade);
  return { at, lo, hi, can: accelFor(-1, v, grade) <= need(vEnd) + 1e-9, need: -need(0.9 * vEnd) };
}

/* Yaw rate for a steering deflection in [-1, 1] at speed v. Two limits,
   the tighter wins: at walking pace the wheels' lock (a bicycle model),
   at speed the tyres' grip -- a car at 60 km/h cannot turn a 14 m
   circle whatever the wheel says. Zero at rest: a stationary car does
   not turn. Positive is right, because headings are clockwise in plan
   with y down (road.js). */
export function yawRateFor(steer, v, grip = GRIP) {   // `grip`: OPT-IN (slice 26), the player's own car's limit; absent is GRIP
  if (v <= 0) return 0;
  const byLock = (v / WHEELBASE) * Math.tan(LOCK);
  const byGrip = grip / v;
  return steer * Math.min(byLock, byGrip);
}

/* The road's curvature at s, radians per metre, positive bending right,
   from the headings a little either side. */
export function curvatureAt(road, poseAt, s, h = 2) {
  const a = poseAt(road, Math.max(0, s - h)).heading, b = poseAt(road, Math.min(road.length, s + h)).heading;
  let d = b - a;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return (d * Math.PI) / 180 / (2 * h);
}

/* One tick of the player's car. `input` is { steer, slider } in [-1, 1]
   each. The heading integrates the yaw rate less the road's own turning
   under the car; the position integrates speed along the heading. */
export function stepPlayer(me, input, road, poseAt, dt) {
  const zAt = (s) => poseAt(road, Math.max(0, Math.min(road.length, s))).z ?? 0;
  return stepPlayerOn(me, input, {
    length: road.length,
    headingAt: (s) => poseAt(road, s).heading,
    gradeAt: (s) => (zAt(s + 2) - zAt(s - 2)) / 4,
    edges: { left: -road.width / 2, right: road.width / 2 },
    box: null,
  }, dt);
}

/* THE CORNER: how hard the tyres may be asked to turn the car before
   the turn stops being clean, and where they let go.

   CLEAN is derived from the maintainer's own number rather than
   chosen: he takes a left at 26 km/h, and this map's left-turn arc is
   12.7 m, which is 7.2^2 / 12.7 = 4.1 m/s^2 sideways -- 0.4 g, a brisk
   urban corner; and his 22 km/h for a right is what the same number
   gives on the 9.3 m curb-lane right at the crossroads, unasked
   (tools/measure/turn.mjs). Below it the arc is followed and the speed is carried
   out; between it and GRIP the tyres scrub speed off, harder the
   closer to the limit; past GRIP they cannot turn the car as hard as
   the arc asks and it runs wide. The tighter right-turn arc (4.2 m on
   this map) therefore wants 15 km/h, which is DECISIONS.md 5.15.12's
   open question made drivable. SCRUB is a design constant: how much
   speed a scrubbing tyre sheds at the limit. */
export const CLEAN = 4.1;
const SCRUB = 3.0;
export const HALF_W = 0.9;                        // the car's half-width: over the line by this and the body is across it

/* LANE-KEEPING ASSIST (7 October, the maintainer: "the user will need some
   slight assist to stay in the lane and pointing straight so they aren't
   constantly adjusting"). The lighter cousin of the auto-steer ruling
   (SIMULATOR.md 1.1.19), and one principle decides whether it feels good:

     IT REMOVES UNINTENTIONAL DRIFT AND NEVER RESISTS INTENTIONAL STEERING.

   So it acts only with the HANDS OFF: no input past ASSIST_DEAD (where a
   thumb resting on the control sits) for ASSIST_WAIT seconds, and then it
   fades in over ASSIST_FADE. The moment the player steers it is gone
   entirely: it never adds to an input and never pushes against one. Not
   the wheel's position this instant -- a first version read that, and a
   player weaving through centre had the assist grab the wheel at every
   crossing, which is fighting them.
   Hands off, it aims the car back at the lane's centre a little way ahead
   (further at speed, so it eases rather than darts) and points it along
   the road, with the road's own bend fed forward. Its AUTHORITY is
   limited: at most ASSIST_AUTH of the wheel at full strength, so a gentle
   bend is held and a sharp one still has to be driven -- a bend is driven,
   not followed, and the assist does not take that away. Never inside an
   intersection: there the turn is committed (stepPlayerOn).

   `strength` is the player's setting: 0 off, 0.5 gentle, 1 firm. */
export const ASSIST = { off: 0, gentle: 0.5, firm: 1 };
export const ASSIST_DEAD = 0.05;    // wheel deflection below which the hands are off it
export const ASSIST_WAIT = 0.6;     // s with no input before it acts
const ASSIST_STILL = 0.001;         // wheel travel in a tick below which the thumb is at rest
const ASSIST_FADE = 0.5;            // s over which it comes in once it does
export const ASSIST_AUTH = 0.35;    // the most of the wheel the assist may use, at full strength
const ASSIST_TAU = 0.8;             // s: how soon it aims to have the heading where it wants it
export function assistSteer(me, input, kappa, strength, handsOff = Infinity, aim = 0) {
  if (!strength || Math.abs(input.steer ?? 0) > ASSIST_DEAD || me.v < 1 || handsOff < ASSIST_WAIT) return 0;
  const fade = Math.min(1, (handsOff - ASSIST_WAIT) / ASSIST_FADE);
  const v = me.v, look = Math.max(8, 1.5 * v);
  /* Positive `off` is right of the line, and a positive heading drifts the car right. */
  /* `aim`: the offset it holds, the lane's centre (0) -- or, for a car on a road's shoulder, the shoulder's middle (stepPlayerOn). */
  const psiWant = -Math.atan2(me.off - aim, look);
  const rate = kappa * v + (psiWant - me.psi) / ASSIST_TAU;
  const full = yawRateFor(1, v);
  const cap = ASSIST_AUTH * strength;
  return full > 0 ? fade * Math.max(-cap, Math.min(cap, rate / full)) : 0;
}

/* THE SAME TICK ALONG ANY PATH, given as its heading at a distance
   along, the road's edges either side of the line the car is measured
   from, and -- on a path through an intersection -- the BOX, between
   the stop line and the way out, with the committed arc's curvature
   (`arcAt`) and whether the path turns at all.

   A BEND IS DRIVEN; THE CORNER IS COMMITTED TO -- AND HAS TO BE EARNED.
   On the road the path's own turning drifts a car whose wheel is
   straight, which is what makes a bend matter. Inside the box the
   commit turns the wheel for the arc the model built (SIMULATOR.md
   1.1: turns at intersections are committed to, not steered), the
   player's wheel adds to that, and THE TYRES DECIDE WHETHER THE CAR
   CAN DO IT: the arc at this speed asks for a sideways acceleration,
   and past GRIP the car gets only GRIP's worth and runs wide, while
   past CLEAN it scrubs speed. So the speed the car arrives at decides
   how the turn goes, which is where the approach earns its keep and
   the brake half of the slider gets a job. The turn's record is kept
   on the car while it is in the box and judged as it leaves. */
export function stepPlayerOn(me, input, geom, dt) {
  /* LOST: further than a lane beyond the route's own road, the route no
     longer says where the car is (DECISIONS 10.64: the car has no position
     except against its route, and a run-wide past the exit's lanes is never
     re-based). So the lane assist does not steer for a lane the car is
     not in. THE NARROW GUARD, not the fix: the car is on no known lane,
     steered by the player alone. LOST_BEYOND is a flagged design constant.
     THE GRASS IS STILL JUDGED AGAINST THE ROUTE, deliberately: lifting it
     too took the drag off cars genuinely off the road -- nosed past a
     parked row, a car pushed into it at full throttle (verify-contact 9
     and 10, 10 November) -- so pavement far off the route still drags
     until the car has a real position (DECISIONS 10.64 (b)). */
  const lost = me.off < geom.edges.left - LOST_BEYOND || me.off > geom.edges.right + LOST_BEYOND;
  /* Off the road the grass drags hard and the car crawls: it can always
     come back, and nothing else about being there is modelled yet. */
  /* `geom.paved`, where the caller knows what is under the car (drive.js, the real position:
     DECISIONS 10.67), is the answer; otherwise distance from the route, as it always was. */
  const onRoad = geom.paved ?? (me.off >= geom.edges.left - 0.5 && me.off <= geom.edges.right + 0.5);
  const grade = geom.gradeAt ? geom.gradeAt(me.s) : 0;
  const inBox = !!geom.box && me.s >= geom.box[0] && me.s <= geom.box[1];
  /* OPT-IN `vmax` (slice 25, the game's choice of car), read as `power` is: absent, the top is V_MAX, the old expressions bit for bit. Present, it replaces V_MAX in the clamp below and in its off-road quarter
     (`damagedTop` stays on V_MAX: a damaged car is limped to the same speed whatever it is), and `input.drag` replaces DRAG in the resistance the throttle and its hold band pay. */
  /* SLICE 26: `input.grip` replaces GRIP and `input.brake` replaces BRAKE_MAX for the player's own car only (the traffic's corner speeds, sim/corner.js, stay on GRIP); the scrub band keeps its share of the limit. */
  const vmax = input.vmax ?? V_MAX, drag = input.drag ?? DRAG, grip = input.grip ?? GRIP, brake = input.brake ?? BRAKE_MAX, clean = input.grip == null ? CLEAN : CLEAN * (grip / GRIP);
  let a = accelFor(input.slider, me.v, grade, input.power ?? 1, drag, brake) - (onRoad ? 0 : 1.5);
  /* OPT-IN `over` (m/s; the game's cars, cars.js `down`): how far past `vmax` the road may carry the car, so a descent's momentum is kept and the next level or climb takes it back. Absent, nothing below changes.
     WITH IT, NO THROTTLE BEATS FULL THROTTLE: the maintain band answers "hold this speed" with no acceleration at all, even where the engine has not the drive to hold it (up a steep hill, and now past the top on the flat), so half
     throttle would keep a speed that full throttle loses. The band may hold what the engine can pay for and no more. */
  const over = input.over ?? 0;
  if (input.over != null && input.slider > NEUTRAL) a = Math.min(a, (input.power ?? 1) * T_MAX - resistance(me.v, grade, drag) - (onRoad ? 0 : 1.5));
  let kappa = 0, lat = 0, scrub = 0;
  if (inBox) {
    kappa = geom.arcAt ? geom.arcAt(me.s) : 0;
    lat = Math.abs(kappa * me.v + yawRateFor(input.steer, me.v, grip)) * me.v;
    scrub = SCRUB * Math.max(0, Math.min(1, (lat - clean) / (grip - clean)));
    a -= scrub;
  } else kappa = curvatureOf(geom, me.s, geom.box);
  const v = Math.max(0, Math.min(onRoad ? vmax + over : vmax / 4, me.v + a * dt));
  /* The wheel the car actually gets: the player's, plus the lane assist where it may act (assistSteer). */
  /* How long the hands have been off the wheel: reset by any input past the
     dead band, AND by the wheel MOVING -- a thumb easing through centre is
     steering, and a slow weave through centre had the assist wake mid-way. */
  const moving = Math.abs(input.steer - (me.steer ?? input.steer)) > ASSIST_STILL;
  const handsOff = Math.abs(input.steer) > ASSIST_DEAD || moving ? 0 : (me.handsOff ?? Infinity) + dt;
  /* ON A SHOULDER (drive.js roadEdges: paved road past where the lanes end, either side), with the car's centre past the lanes' edge, the assist holds the shoulder's middle, not the lane's: a hand
     off the wheel there does not walk the car back into the traffic it is passing. Where the shoulder narrows the middle comes in with it, and where it ends it is the lane's edge. With no shoulder
     `aim` is 0 and the assist is as it was. OPT-IN `input.aim`, m: what it holds instead (a track in the snow, endless.js snowSteer). */
  const e = geom.edges;
  const aim = input.aim != null ? input.aim : e?.laneRight != null && e.right > e.laneRight && me.off > e.laneRight ? (e.laneRight + e.right) / 2
    : e?.laneLeft != null && e.left < e.laneLeft && me.off < e.laneLeft ? (e.laneLeft + e.left) / 2 : 0;
  /* A BANKED ROAD (game/bank.js; Jay, 28 December). OPT-IN `input.bank`, m/s2, signed as a steer is: what the road's own tilt pulls the car to the side with. It carries that much of the bend and no more: never past what the bend
     needs at this speed, never the other way, and nothing on a straight, so a slow car is not pulled down the slope and a hand off the wheel goes where it went. Outside a box alone. Absent, every expression here is the old one
     bit for bit. */
  const banked = input.bank && !inBox && v > 1 && input.bank * kappa > 0 ? (Math.sign(kappa) * Math.min(Math.abs(input.bank), Math.abs(kappa) * v * v)) / v : 0;
  const assist = inBox || lost ? 0 : assistSteer(me, input, banked ? kappa - banked / me.v : kappa, input.assist ?? 0, handsOff, aim);
  const wheel = input.steer + assist + (input.pull ?? 0);   // a damaged car pulls to one side (DAMAGE)
  let psiDot;
  if (inBox) {
    const want = kappa * v + yawRateFor(input.steer, v, grip);
    const cap = v > 0 ? grip / v : 0;
    const omega = Math.max(-cap, Math.min(cap, want));
    psiDot = omega - kappa * v * Math.cos(me.psi);
  } else { psiDot = yawRateFor(wheel, v, grip) - kappa * v * Math.cos(me.psi); if (banked) psiDot += banked; }
  const psi = me.psi + psiDot * dt;
  const s = me.s + v * Math.cos(psi) * dt;
  /* SLICE 28: `input.strafe` (m/s, signed, positive the way a positive steer turns) is a sideways velocity added to the offset beside the heading's own, outside a box and only where
     it is given: absent or 0, the expression is the old one bit for bit. It moves the real position (`off`), so contact, locate and the traffic see it. */
  const off = input.strafe && !inBox ? me.off + v * Math.sin(psi) * dt + input.strafe * dt : me.off + v * Math.sin(psi) * dt;

  /* The turn's record: kept while the car is in the box of a path that
     turns, judged when it leaves. */
  let turn = me.turn ?? null, lastTurn = me.lastTurn ?? null, turns = me.turns ?? null;
  if (inBox && geom.turn) {
    turn = turn ? { ...turn } : { peak: 0, vPeak: 0, scrubbed: 0, rMin: Infinity, wide: false, cut: false, seconds: 0 };
    turn.peak = Math.max(turn.peak, lat);
    turn.vPeak = Math.max(turn.vPeak, v);
    turn.scrubbed += scrub * dt;
    turn.seconds += dt;
    if (kappa) turn.rMin = Math.min(turn.rMin, 1 / Math.abs(kappa));
    const lane = geom.lane ?? 3.6;
    if (Math.abs(off) > lane / 2 - HALF_W) {
      if (Math.sign(off) === -Math.sign(kappa)) turn.wide = true; else turn.cut = true;
    }
  } else if (turn) ({ turn, lastTurn, turns } = judgeTurn({ turn, lastTurn, turns }));
  /* `psiDot` is kept so the screen can carry the car between ticks the way the tick itself moves it (drive.js carriedPlayer). */
  return { ...me, v, a, s, psi, psiDot, off, grade, lat, steer: input.steer, slider: input.slider, assist, handsOff, turn, lastTurn, turns, lost };
}
/* A turn's record, judged and closed: as the car leaves the box, or leaves its route altogether (drive.js). */
export function judgeTurn(me) {
  const turn = me.turn;
  if (!turn) return { turn: null, lastTurn: me.lastTurn ?? null, turns: me.turns ?? null };
  const vClean = Math.sqrt(CLEAN * (turn.rMin === Infinity ? 10 : turn.rMin));
  const verdict = turn.wide ? "wide" : turn.cut ? "cut" : turn.peak > CLEAN ? "rough" : turn.vPeak < 0.4 * vClean ? "slow" : "clean";
  return { turn: null, lastTurn: { ...turn, verdict, vClean }, turns: { ...(me.turns ?? {}), [verdict]: (me.turns?.[verdict] ?? 0) + 1 } };
}
export const LOST_BEYOND = 3.6;   // m past the route's road edge: a lane's width of verge still belongs to it

/* The speed a corner wants: the arc's tightest radius at CLEAN. From a
   path with a box and `arcAt`; null for a path that does not turn. */
export function cornerSpeedFor(geom) {
  if (!geom.box || !geom.arcAt || !geom.turn) return null;
  let kMax = 0;
  for (let s = geom.box[0]; s <= geom.box[1]; s += 0.5) kMax = Math.max(kMax, Math.abs(geom.arcAt(s)));
  return kMax > 1e-4 ? Math.sqrt(CLEAN / kMax) : null;
}

/* A path's curvature at s from its heading a little either side --
   never sampled across the box, whose arc is the committed turn and
   not the road: read across the stop line it drifted the car nearly a
   metre before it got there. */
function curvatureOf(geom, s, box = null, h = 2) {
  let s0 = Math.max(0, s - h), s1 = Math.min(geom.length, s + h);
  if (box) {
    if (s < box[0]) s1 = Math.min(s1, box[0] - 0.01);
    if (s > box[1]) s0 = Math.max(s0, box[1] + 0.01);
  }
  if (s1 - s0 < 0.5) return 0;
  const a = geom.headingAt(s0), b = geom.headingAt(s1);
  let d = b - a;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return (d * Math.PI) / 180 / (s1 - s0);
}

/* Where the car is in the world, for the renderer and the contact test. */
export function playerPose(me, road, poseAt) {
  const p = poseAt(road, me.s);
  const h = (p.heading * Math.PI) / 180;
  return {
    x: p.x - Math.sin(h) * me.off, y: p.y + Math.cos(h) * me.off, z: p.z,
    heading: p.heading + (me.psi * 180) / Math.PI,
  };
}

/* CONTACT, cheaply: each car is two discs a little fore and aft of its
   centre, and two cars touch when any pair of discs overlaps. Coarser
   than the old engine's box test, and a scene this simple does not
   need finer; it says "you hit that car" and it never says it for a
   car a lane away. */
const DISC_R = 0.95, DISC_AT = 1.3;   // the discs reach the car's half-length fore and aft, and its half-width abeam
/* A car is two discs; a LONGER VEHICLE (a truck, sim/traffic.js VEHICLES)
   is a row of discs of its own half-width, spaced no further apart than
   their radius, so its whole footprint is solid. A pose without a length
   is a car, exactly as before. */
function discs(pose) {
  const h = (pose.heading * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h);
  if (!(pose.length > 4.5)) {
    const dx = c * DISC_AT, dy = s * DISC_AT;
    return [{ x: pose.x + dx, y: pose.y + dy, r: DISC_R }, { x: pose.x - dx, y: pose.y - dy, r: DISC_R }];
  }
  const r = (pose.width ?? 1.8) / 2 + 0.05, reach = pose.length / 2 - r, n = Math.ceil((2 * reach) / r) + 1;
  return Array.from({ length: n }, (_, i) => { const d = -reach + (2 * reach * i) / (n - 1); return { x: pose.x + c * d, y: pose.y + s * d, r }; });
}
/* The shortest way out of contact for `a`: the deepest overlapping pair of
   discs, a unit vector away from `b` and how far. Null when not touching. */
export function separation(a, b) {
  if (Math.abs(a.z - b.z) > 2) return null;
  let best = null;
  for (const p of discs(a)) for (const q of discs(b)) {
    const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy), depth = p.r + q.r - d;
    if (depth > 0 && (!best || depth > best.depth)) best = { depth, nx: d > 1e-6 ? dx / d : 1, ny: d > 1e-6 ? dy / d : 0 };
  }
  return best;
}

export function touching(a, b) {
  if (Math.abs(a.z - b.z) > 2) return false;   // one is on the overpass
  const A = discs(a), B = discs(b);
  for (const p of A) for (const q of B) if (Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r) return true;
  return false;
}

/* DAMAGE (DECISIONS 10.52), one number: 1 is a car that will not go. A closing
   speed of DAMAGE_AT does all of it at once; a parking knock barely registers,
   by the square. It costs top speed and adds a pull to one side, and a new
   drive resets it, there being no body shop yet. Flagged design constants. */
export const DAMAGE_AT = 16.7;     // m/s, 60 km/h
export const INOPERABLE = 1;
export const LIMP = 0.5;           // where a towed car restarts
export const PULL = 0.08;          // of the wheel, at full damage: 0.25 took a half-damaged car 173 m off line in 30 s with the hands still
export const LIMP_V = 8.3;         // m/s, 30 km/h: the slowest a damaged car is held to
export const damagedTop = (d) => Math.max(LIMP_V, V_MAX * (1 - 1.4 * d));

/* REVERSE, AN ORDINARY CONTROL (the maintainer, DECISIONS 10.57: "reversing should be something
   the player can always do"; three-point turns and reverse parking are marked on the real sheet).

   THE GESTURE, HIS TO JUDGE BY DRIVING: from a standstill, a FRESH pull of the slider to the bottom,
   held. Braking to a stop and staying down does not do it, or a car stopped at a red with the
   slider left where it was (the default, "hold") would roll back into whoever is behind it. Lift
   and pull again and it does. REV_DWELL keeps a tap from moving the car.

   `v` STAYS 0 AND THE CAR MOVES BY ITS POSITION: nobody reading the player has to know about going
   backwards. A stopgap of the model, not the control, until the full physics model. Flagged. */
export const BACK_V = 1.5;         // m/s
export const BACK_AT = -0.9;       // of the slider: the bottom of its travel
export const REV_DWELL = 0.4;      // s the fresh pull is held before the car moves
export const REV_FROM_V = 0.5;     // m/s: the pull counts as fresh at a crawl, not while braking from speed
/* When the pull began, or null: `from` is the last value, `t` the clock. */
export function reversePull(me, slider, t) {
  if (slider > BACK_AT) return null;
  if (me.revFrom != null) return me.revFrom;
  return (me.slider ?? 0) > BACK_AT && (me.v ?? 0) <= REV_FROM_V ? t : null;
}
/* One tick backwards along the same geometry forwards uses: the wheel swings the tail, the road's bend followed. */
export function stepReverse(me, input, geom, dt) {
  const inBox = !!geom.box && me.s >= geom.box[0] && me.s <= geom.box[1];
  const kappa = inBox ? (geom.arcAt ? geom.arcAt(me.s) : 0) : curvatureOf(geom, me.s, geom.box);
  const psi = me.psi + (kappa * BACK_V * Math.cos(me.psi) - yawRateFor(input.steer, BACK_V)) * dt;
  return { s: me.s - BACK_V * Math.cos(psi) * dt, off: me.off - BACK_V * Math.sin(psi) * dt, psi, v: 0, a: 0, backing: true };
}

export const newPlayer = (s = 0, off = 1.8, v = 0) => ({ s, off, psi: 0, v, a: 0, steer: 0, slider: 0 });
