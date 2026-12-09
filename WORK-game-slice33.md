# Slice 33: in Endless, letting go of the wheel stops the slide (9 December 2026)

## 1. Why

**Jay, from play (WORK-game-slice31.md section 7):** in the Sport sedan, moving from the right lane to the far left at very high speed, he could not keep the car on the road.

**Measured before changing anything** (`node tools/lib/slice33-probe.mjs`, all 15 cars, 53 s). The test is a two-lane move left (7.2 m) on Endless's own `enTick`, with the road emptied and the speed pinned at 60% and at 100% of the car's top. The edge of the paved road is about 2.3 to 2.8 m past the far-left lane's centre.

| how the move is driven | metres past the far-left lane centre, worst / best over the 30 runs | left the road |
|---|---|---|
| full left, full counter-steer 0.25 s late (after half way), then let go | 2.30 to 4.29 | 30 of 30 |
| full left until the car's centre is on the far lane's centre, then let go | 15.8 to 57.5 | 30 of 30 |
| full left until the nose has turned 6 degrees, then let go | 0.21 to 43.1 | 25 of 30 (all 15 at the top) |

[M, slice33-probe on 7e8fcef, seed 2]. The Sport sedan's numbers are 2.79 and 3.25; 50.1 and 21.2; 2.29 and 3.42.

**The cause.**
- Above about 18 km/h, full steer asks for the car's whole grip sideways (`yawRateFor`: grip / v), which is 0.5 to 1 g at any speed.
- The heading the car built up stays when the thumb lets go, so the car keeps sliding across the road.
- Only the lane assist catches it: after 0.6 s hands-off, with at most 0.35 x 0.4 of the wheel, which is under 1 m/s^2.
- So a let-go two-lane move overshoots by tens of metres at any speed, and a counter-steer late by one reaction time leaves the road.
- What changes with speed is what the player SEES. The same sideways speed is a much smaller nose angle at 300 km/h than at 100, so the slide is hard to see coming. The nose-cue row is the one that gets worse with speed.

**Jay's ruling, 9 December** (answering a question with four options): **"Release stops the slide."**
- Endless only: the finger sets how fast the car moves sideways.
- Letting go settles the car into a lane within about half a second.
- The nose still turns to match.
- Real physics stays for the rounds and the map.

## 2. What to build

**All of it is in `src/game/` (endless.js, plus a new pure module if that is cleaner, e.g. `src/game/sideways.js`).** Nothing in src/sim, core, iso or map changes. It applies only where the run has a car (`es.car`), exactly as `shapeSteer` and the side-step do now. A run with `car: null` (the reference car the full runs of verify-endless sections 1 to 6 drive) must be bit-for-bit unchanged: `node tools/lib/slice31-fp.mjs` must print the same fingerprint as on 7e8fcef.

**The law.** Each tick the game works out a WHEEL for the sim from a SIDEWAYS SPEED it wants, and sends that wheel as `steer` to `stepDriver`, as today. The sim still integrates the heading and still limits it by grip, so the physics is unchanged; only the input is a controller's.

**1. Finger held.**
- The wanted sideways speed is `vyWant = shaped steer x VY_MAX x (car.grip / 6.0)`.
- `VY_MAX = 4.0` m/s [invented, for Jay]: a one-lane change at full drag in about 1.1 s. A handling car moves sideways faster, as it turns faster now.
- Positive steer is the way a positive wheel turns now (right).

**2. Finger off (the shaped steer within the sim's ASSIST_DEAD, 0.05).** The car settles into a lane:
- **Which lane:** the nearest lane centre to where the car would stop at the settle deceleration, `off + vy|vy| / (2 aSet)`. Clamp it to the lanes the road has here: the same leg `onPaved` reads, with lane centres at `(i - mine) x LANE` for i in 0 .. across-1. Recompute it each tick, because `off` is re-based when the car changes lane.
- **How fast:** `vyWant = sign(d) x min(VY_MAX', sqrt(2 x aSet x |d|), |d| / SETTLE_TAU)`. Here d is the target centre minus `off`, VY_MAX' is item 1's for this car, `aSet = 0.8 x car.grip`, and `SETTLE_TAU = 0.3` s [invented, for Jay].

**3. Getting there.**
- The sideways speed the controller COMMANDS moves toward `vyWant` at most `0.8 x car.grip` m/s^2. That is always within what the tyres give, with room for the loop's bends.
- The commanded heading is `asin(vyCmd / v)`, relative to the path, as `me.psi` is. Clamp vyCmd to 0.5 v below about 10 m/s, so the asin stays sane at the start.
- The wheel is the yaw rate needed to reach that heading, over a short time constant (one to three ticks; choose and say which), plus the road's curvature feed-forward where the sim exposes it (look at how player.js `curvatureOf` / drive.js build `kappa`). Divide by `yawRateFor(1, v, car.grip)` and clamp to [-1, 1].
- If there is no curvature feed-forward, measure the sideways drift on the loop's bends with the finger held steady, and report it.

**4. Interactions.**
- **The lane assist:** send `assist: 0` where the run has a car. The settle IS the assist now; the sim's assist would fight it.
- **The side-step (slice 28's strafe):** retired where the run has a car. Send no `strafe`, because sideways motion is now the command itself. Keep its constants and functions if other code or checks import them. Revise slice 28's lines in verify-endless section 16 to state that a car's run sends no side-step, with the reason (this slice). Do not delete them silently.
- **Inside an intersection's box** (`me.s` between the path's `stopAt` and `clearAt`): first measure what share of a swimmer's driving on the loop is inside a box.
  - If it is under 5%, send the shaped steer as today inside a box, and resume the controller on leaving.
  - If it is 5% or more, report it and make the controller work there (kappa from `arcAt`).
- **The chain (slice 31), the stalk-cancel, the horn and contact:** all read the sim's state, so they need no change. Check that a lane change is still detected (chain.js `laneTrackStep`). That is one line in the new check.

## 3. The check (`tools/lib/slice33-check.mjs`, run as a new section of verify-endless, plus `tools/lib/slice33-run.mjs` to run it alone)

State every expectation literally in the check: never read VY_MAX, SETTLE_TAU or the grip factor from the module. Mark every number. Put each negative line's case-arose line directly above it.

**1. Jay's move, all 15 cars at 60% and 100% of top, three ways** (the probe's policies, on the real `enTick`, road emptied, speed pinned):
- (a) full left, full counter-steer 0.25 s late after half way, then let go;
- (b) full left until the car's centre is on the far lane's centre, then let go;
- (c) full left held for 1.5 s, then let go.

The lines:
- **Case arose:** each run reaches within 0.5 m of the far-left lane's centre.
- **Never off the paved road:** `onPaved` holds on every tick of every run.
- **Worst overshoot:** at most 1.0 m past the far-left lane's centre [invented, for Jay]. Print the worst per policy [M].

**2. The settle.** For 15 cars x 2 speeds, release from full sideways speed at 5 places across the road:
- **Case arose:** the car was moving sideways at least 0.9 x its VY_MAX at the release (stated literally).
- **Settled:** within 1.2 s, `off` is within 0.3 m of a lane centre and the sideways speed is under 0.2 m/s; it stays so for the next 2 s.
- **Within one lane:** it never settles more than one lane beyond where it was released.

**3. The finger sets the sideways speed.** Held at steer 0.5 and 1.0 for 2 s on the straight, the sideways speed `v sin(psi)` is the stated value within 5%. The nose matches: the heading is `asin(vy/v)` within 0.5 degree.

**4. The control.** The same move driven with the old law (no controller: a run with the slice turned off, e.g. through a test-only option or a copy of the old input line in the check) leaves the road in at least 25 of 30 runs of policy (b).
- That line shows the instrument sees the defect.
- Read which line fires, not the count.

**5. Untouched.**
- `car: null` fingerprint unchanged (slice31-fp).
- `hwTick` (the highway round) sends the sim the same input as before: source text, comments removed.
- The chain still sees a lane change made under the new law.

**Sabotage each new line**, restore by SHA-1, and record in a table which lines fired:
- VY_MAX doubled;
- the settle replaced by `vyWant = 0` on release (no lane target);
- the command's acceleration limit removed;
- the old law back (as line 4's control).

## 4. Gates

Run `node tools/check.mjs` on the final tree (the derived set). Run long checks detached:

`nohup setsid bash -c "... > LOG 2>&1; echo EXIT \$? >> LOG" &`

Never use foreground sleep; wait with an until-loop in a background command. If Game.jsx or HighwayRun.js changes, also run verify-rounds ALONE and detached (`node tools/verify-rounds.mjs`, about 35 min). It should not need to change.

Also run `npx vite build`.

## 5. Report (under 40 lines)

- What was built, with file:line.
- The controller's time constant and why.
- The box share measured.
- Every check line's number.
- The sabotage table.
- The gates, with their EXIT lines.
- Anything the spec did not foresee.

Commit in the worktree. Do not push.
