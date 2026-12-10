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

---

## AMENDMENT 1 (10 December): the soft wall at the edge, Jay's ruling

**What the first build found** (8b8ecef, on worktree-agent-adade9fc6867d1ac9, not merged). The held finger works: sideways speed is within 0.62% of what was asked, the nose within 0.057 degrees, and verify-rounds passed [M, executor's run]. Six lines of verify-endless section 20 are red, and the reason is the spec's own arithmetic, not the build:
- Let go at the far lane at full slide and the car has to shed VY_MAX'^2 / (2 x 0.8 grip) = 0.278 x grip metres, 1.7 to 2.6 m across the 15 cars [D: from VY_MAX 4.0 x grip/6 and A_SET 0.8]. The 1.0 m bar cannot hold, and the Aero and GT reach the road edge: policy (b) left the road 12 of 30 [M].
- Stopping 4 m/s of sideways speed at 0.8 grip takes 0.83 s on its own [D], so the 1.2 s settle bar, and the "about half a second" in the ruling's wording, cannot hold at this sideways speed. Measured: 0 of 150 within 1.2 s, slowest 3.65 s [M].

**Jay's ruling (10 December): "Soft wall at the edge".** He kept the quick slide (a lane in about 1.3 s). Near the outermost lane, the held finger's sideways speed toward the edge is capped so that the car can always stop on the outermost lane centre. Holding the finger cannot take the car off the road in Endless. Letting go in the middle of the road is unchanged: the car stops in the nearest lane to where it would come to rest.

**THE CHANGE, in `vyWantOf`, finger held only.**
- Let `dEdge` be the distance from `off` to the outermost lane centre in the direction the finger asks (`lanes.hi - off` for a push to the higher side, `off - lanes.lo` for the lower).
- Toward that edge, the wanted speed is `sign x min(|shaped x vmax|, sqrt(2 x aSet x max(0, dEdge)))`.
- Past the outermost centre (dEdge < 0, which can only happen when the car comes in from outside the law, such as leaving a box), the held finger outward wants the settle's speed back toward that centre, never further out.
- Away from the edge, or with the finger moving the car inward, nothing changes.
- The command's acceleration limit is aSet, the same rate the cap's profile asks for. If the one-tick lag makes the car pass the outer centre, report by how much [M]. Do not raise the limit to hide it.

**CHECK CHANGES (section 20; `slice33-check.mjs`):**
1. **Policies (a), (b) and (c) stay as they are.** Their bars stay: never off the road, and the worst point at most 1.0 m past the far-left centre.
2. **New policy (d), the hold-on.** Full left from the near lane, held for 6 s, never let go. Bars:
   - never off the road;
   - never more than 0.3 m past the outermost centre [invented, for Jay];
   - case-arose: the car reaches within 0.3 m of that centre.
   - Run the mirror push to the right too.
3. **Line 2, settle, restated.** The 1.2 s bar is replaced. The new bar is the stopping time `vy0 / aSet` plus 0.7 s for the approach [D: SETTLE_TAU 0.3 x ln(2 m / 0.3 m) = 0.57 s, rounded up], per run, against that run's own vy0.
   - Before writing the line, find out why the slowest run took 3.65 s, which is far over that bound.
   - Print, per car, the time to stop sideways and then the time from there to within 0.3 m and under 0.2 m/s [M].
   - Name the cause: the target lane switching, the nose loop, the curvature feed-forward, or something else.
   - If the cause is a defect in the controller, fix the defect, not the bar. If it is the law working as written, leave the line red and report it with the numbers.
4. **Policy (c) did not reach the far lane in 4 runs.** If the reason is that 1.5 s of full left covers less than two lanes for the low-grip cars, lengthen that policy's hold. This is an instrument parameter: mark it `[instrument]` and give the reason.
5. **A control for the wall.** Rerun policy (d) with the cap removed (restore by SHA-1). It must leave the road for at least the Aero and the GT, or the wall line cannot be trusted. Print which cars left.
6. **Sabotages:** add "cap removed" (policy d fires) and "cap applied only on the left" (the mirror fires). Restore by SHA-1 each time and read which line fired.

**HOW TO WORK.** Your worktree starts on ccr-081f10dc-z03vzj, which now holds slice 35 (lights). First run `git merge --no-edit worktree-agent-adade9fc6867d1ac9` to bring in the slice 33 build. Resolve any conflicts, most likely in `tools/verify-endless.mjs`, keeping both slices' sections. Then make the change above.

**GATES, all on the merged tree:**
- `node tools/check.mjs verify-endless verify-three verify-screens verify-core` (one at a time if they time out together);
- `node tools/verify-rounds.mjs` alone and directly, because Game.jsx changed on this base;
- `npx vite build`.

---

## AMENDMENT 2 (10 December): letting go carries on to the next lane, Jay's ruling; section 20 into its own check; the wall through a box

**What amendment 1's build found** (dd011f3, on worktree-agent-aee64b9d4f25b4c69, not merged):
- The wall works. Policy (d) worst past the outermost centre is 0.002 m on both sides, and with the cap removed all 15 cars left the road [M, executor's section 20 run].
- **Lead compensation is accepted as built.** `vyWantOf` reads distances from `off + vyNow x HEAD_TAU`. Its sabotage put the wall 0.446 m over [M].
- **The settle line is red, 22 of 150 runs** [M]:
  - 16 runs released with the nearest lane centre inside the stopping distance. Those cars passed the lane, stopped, and came back from rest.
  - 6 straight runs were over by one tick or less.
- **verify-endless no longer finishes under the runner's 1200 s cap.** It ran 1470 s directly; section 20 is 332 s of that [M].
- **Holding through an intersection box can still leave the road.** 16 of 30 left-hold runs reached a box within 6 s, and 7 of those left the road in it or after it; the mirror was the same [M]. Policy (c)'s 0.35 m overshoot also came after a box exit.

**Jay's ruling (10 December): "Carry on to next lane".** When the finger lets go, the car never turns back. If it cannot stop on the lane centre it is passing, it carries on in the same direction and settles in the next lane over. It may land up to one lane further than the player meant, but it never wobbles back.

**PART 1, THE SETTLE LAW, finger off.**
- Take the stop point as now: `off + vy|vy| / (2 aSet)`, with lead compensation.
- While the car is moving sideways (|vy| above a small threshold, which you mark `[instrument]`), the target is the first lane centre at or beyond the stop point in the direction of travel, clamped to the outermost lane. The wall already guarantees that the outermost lane can always be reached. Near standstill, the nearest centre, as now.
- **Lock the target on the first tick after release**, and keep it until the finger is held again. The car must never flip lanes mid-settle because of tick rounding.
- Keep the approach shape that exists (`min(vmax, sqrt(2 aSet d), d / SETTLE_TAU)`).

**PART 2, THE CHECK CHANGES (section 20, now in its own file; see part 3):**
1. **Line 2, settle, restated again.** Per run, the bar is the minimum time to cover the run's own distance to its target lane:
   - start at vy0;
   - accelerate and brake at aSet;
   - speed capped at vmax;
   - end at rest;
   - plus 0.7 s for the approach tail [D: as amendment 1].
   Print the formula's inputs in the check's output for the worst run.
2. **New line: the car never travels back.** After release, the furthest point reached minus the settled point is at most 0.1 m [invented, for Jay].
   - Case-arose line above it: count the runs where the nearest lane centre lay inside the stopping distance at release. It must be at least 1. Shift the release places if needed, as `[instrument]`.
   - Print that count and the count of runs that went one lane further than the nearest.
3. **New line: never more than one lane further.** The settled lane is the first centre at or beyond the stop point at release, never the one after it.
4. Lines 1a-1d, 3, 4 and 5 are unchanged, and their bars are not touched.

**PART 3, SECTION 20 INTO ITS OWN CHECK.**
- Move section 20 out of `tools/verify-endless.mjs` into `tools/verify-sideways.mjs` and leave a one-line pointer where it was.
- Confirm `node tools/affected.mjs --why verify-sideways` selects it for a change to `src/game/sideways.js` and to `src/game/endless.js`, and paste the output.
- Time both files [M] and say whether verify-endless now fits under its cap. If it still does not, report it; do not raise the cap.

**PART 4, THE WALL THROUGH A BOX.** Jay's ruling stands: holding the finger cannot take the car off the road in Endless, and that includes a box.
- First measure, and paste [M]:
  - where the boxes are on the Endless road;
  - how long a car is in one at 60% and 100% of top speed;
  - why the shaped steer leaves the road there: which side, and how far.
- Then make the held finger inside a box obey the same cap. Use the lanes of the leg the car's path exits onto, measured as an offset from the path, so that the outermost exit lane is the wall. Keep the shaped steer for a car with no path, or below 1 m/s, as now.
- Remove the policy (d) cut at the first box tick, so that its three lines read the whole 6 s through boxes.
- **Sabotage:** the box branch put back to the shaped steer must make (d) leave the road again.
- If a box cannot be handled this way, for example because its exit lanes are not readable at the tick, stop. Leave the (d)-through-box line red and report why, with the numbers. Do not build a second road model for it.

**HOW TO WORK.**
- Your worktree branch starts from ccr-081f10dc-z03vzj. Run `git merge --no-edit worktree-agent-aee64b9d4f25b4c69` first: it carries the first build and amendment 1.
- That branch was built on a base without slice 35 (lights), so this merge is the first time the two meet. Resolve any conflicts, most likely in `tools/verify-endless.mjs` and `src/game/endless.js`, keeping both slices.
- Commit in the worktree. Do not push.
- Number marks as before. Sabotage every new line, restore by SHA-1, and read which line fired.

**GATES, all on the merged tree:**
- `node tools/check.mjs verify-sideways verify-endless verify-three verify-screens verify-core`, one at a time if they time out together;
- `node tools/verify-rounds.mjs` alone and directly;
- `npx vite build`.

---

## REVIEW OUTCOME (10 December)

- **Merged:** amendment 2 (d627989), on top of amendment 1 (dd011f3) and the first build (8b8ecef).
- **Reruns on the merged worktree:**
  - verify-sideways 455 s, verify-three, verify-screens and verify-core all passed together through check.mjs.
  - verify-endless timed out at the 1200 s cap when it ran three at once. It had reached section 19 with no failure in its log.
  - Rerun alone and directly, verify-endless passed in 1187 s, EXIT 0 [M]. **That is 13 s under the cap.** The next section added to verify-endless must move something out, or the check will start timing out.
  - verify-rounds, alone: ALL PASSED, EXIT 0.
- **Sabotage spot-check:** the settle back to the nearest lane (`targetOf` as `Math.round(x)`), run with verify-sideways --quick. Exactly three lines fired:
  - never travels back: worst 1.176 m, 8 over;
  - never more than one lane further: 14 of 32;
  - stays settled 2 s: 6.
  Restored by SHA-1 821fb4f0.
- **Accepted, with the executor's reasons:**
  - Lead compensation, as amendment 2 already said.
  - The controller now runs inside a box, on the exit leg's lanes.
  - Slice 35's Fastback golden rebaked. The `car: null` hashes did not move, so the change stayed in a car's run.
  - The horn-arrow direction line now reads the road, not the start heading.
  - Section 3's road-edge line now puts the car 2.0 m past the edge, because holding the finger can no longer take it there.
- **Weak spots, written down rather than hidden:**
  - The settle-target lock cannot be seen by any check (S8, cannot tell).
  - The 0.1 m travel-back bar is blind under about 0.4 m. The wrong-lane line covers it (S11).
  - Endless boxes are all straight with equal legs, so exit-leg versus approach-leg lanes and the arc feed-forward cannot be told apart there (S12, S13).
- **For Jay:**
  - letting go mid-slide may land one lane further than meant;
  - the edge wall;
  - holding through an intersection now stays on the road.

---

## REVERTED (10 December)

Jay played the shipped build and said: "The steering fix does not feel great at all, feels like the car is driving itself and you're just making it change lanes automatically. Big regression in gameplay."

- Reverted in f9310e5. The code is byte-identical to a7cd4c5, and the deploy succeeded.
- Asked how to fix the overshoot instead, Jay chose **"Leave it as it was"**. The old steering stays, overshoot and all.
- **The lesson for the record:** every check passed on a law that took the placing of the car away from the player. A settle and a wall are control taken from the player, and no check can feel that. A change to how the player controls the car goes to Jay as a playable build before it is polished, not after.

**Jay, 10 December, on the overshoot:** "I think the real solution to steering is to just encourage the players to slow down when they are going too fast to stay in control." The overshoot at speed is the player's to manage. Any future work on it is about encouraging the player to slow down, not about steering for them. Nothing is built for it yet.
