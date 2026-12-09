# WORK: game slice 28, no "2s" badge, and side-step at speed (spec, 8 December 2026)

**Read first:**
- [GAME.md](GAME.md);
- WORK-game-slice26.md and WORK-game-slice27.md, with their review outcomes. **Build on the branch tip after slice 27 is merged.**
- WORK-game-slice5.md, for the badge.

**Jay (8 December):**
- "remove the 2s bubble too."
- "The handling of the hypercar is extremely stiff, I'm guessing due to the speed. Can we make the car strafe slightly at higher speeds so the user is moving side to side a bit instead of pointing just the nose?"

**Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- **The sim change allowed is section 2's,** and it is opt-in on an input. With the input absent, every expression is the old one, bit for bit.
- Nothing else under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.
- **Only Endless side-steps.** The rounds, the highway drive and the merge round keep today's car.

## 1. The "2s" badge goes

- **Slice 5's badge,** a relevant arriving car's seconds to the conflict on an uncontrolled approach (WORK-game-slice5.md, the "2s" text), is no longer drawn, in either look.
- **Why, for GAME.md:** it marks out who to wait for. That is the same tell Jay had removed from the headlights (slice 24).
- **Delete the drawing.** Retire or revise its lines in verify-rounds, and name each one.
- **Keep any derived quantity that something else still reads.**
- **Check:**
  - no "Ns" badge text is drawn in any round, by source and by a render of an uncontrolled round;
  - case arose: that round has a relevant arriving car.

## 2. Side-step at speed (Endless) `[invented, for Jay]`

**Why it feels stiff:**
- the wheel sets the turn rate, capped at grip / v;
- at 100 m/s the Hyper's full lock turns the nose about 0.095 rad/s, so the car points slowly;
- even so, it already crosses a lane in about 1.24 s `[M, slice 26]`.

Jay wants the car to move sideways a little as well as turn.

**The sim side:** an opt-in `input.strafe` (m/s, signed, positive right) in `src/sim/player.js` `stepPlayerOn`.
- It adds `strafe x dt` to `off` each tick, alongside `v sin(psi) dt`.
- With the input absent, the expressions are the old ones, bit for bit.
- It moves the car's real position (`off`), so contact, `locate` and the traffic's view of the player all see it. The car is never drawn anywhere it is not.

**The game side, in `src/game/endless.js`:**
- **The side-step speed** is `shaped steer x STRAFE_MAX x ramp(v) x (car grip / GRIP)`.
  - `ramp` is 0 at or below 100 km/h and 1 at or above 300 km/h, linear between.
  - `STRAFE_MAX` = 2.5 m/s.
  - A handling car side-steps more, so the handling category earns it.
- **It is eased,** first-order with a 0.25 s time constant, so a flick does not jump the car sideways.
- **The car's heading still turns as today.** The side-step is added to that, not put in its place.

**Measure `[M]`, at 90% of top, for the Longtail, the Aero and the Fastback, with and without the side-step:**
- the lane change, by slice 26's bang-bang instrument;
- the sideways distance covered in the first 0.5 s of full steer.

Print them. These are the numbers that say whether it is less stiff.

## 3. Checks

**verify-wheel:**
- with `strafe` absent the world is identical, tick for tick, to `strafe: 0`;
- case arose: `strafe: 1` moves `off` by 1 m a second more than 0.

**verify-endless:**
1. **No side-step below 100 km/h:** at 80 km/h the side-step adds nothing, and the car's motion equals a run with no side-step.
   - Case arose: the run reached 80 km/h with the wheel held.
2. **At the Longtail's 90% top, full steer:** the sideways distance in 0.5 s is greater than without the side-step `[M]`.
3. **The Aero side-steps more than the Longtail** at the same speed and steer.
4. **The side-step moves the real position:**
   - the pose (`driverPose`) moves sideways by the side-step;
   - contact with a car placed beside the player fires when the side-step carries the player into it.
5. **Today's car is untouched:** the rounds' and the highway drive's steps pass no `strafe` (source text and a run).

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the ramp's lower end moved to 0 km/h: line 1 must fire;
- (b) `input.strafe` ignored in `player.js`: lines 2 and 4 must fire.

Name the lines that fired.

**Run:** verify-wheel, verify-endless, verify-highway, verify-three, verify-screens, verify-core and the build.
- Also verify-rounds once, detached and alone (the badge lives in the rounds):
  `nohup setsid bash -c "node tools/verify-rounds.mjs > LOG 2>&1; echo EXIT \$? >> LOG" &`
- Wait for it yourself before handing back.

## 4. Report

Under 40 lines:
- the badge's lines retired;
- the side-step measurements, with and without `[M]`;
- the lines added and revised;
- the sabotages.

Commit in the worktree. Do not push.

---

## REVIEW OUTCOME (9 December)

Accepted, merged from ad1d878.

- **Diff read.** `input.strafe` in `stepPlayerOn` is opt-in, applies outside a box only, and is old-expression when absent or 0. Endless sends it only where the run has a car. The badge and `arrivalSeconds` are gone, with nothing else reading them.
- **Reran alone, detached:** verify-wheel OK; verify-endless all passed, 147 ok, 0 FAILED [M, review run]. Section 16's measurements reproduce the executor's to the millisecond (Longtail 1.290 s to 1.150 s lane change; 1.104 m to 2.147 m in the first 0.5 s of full steer).
- **The executor's derived set** ran in three parts across two container restarts (7, 30, then 42 by name). Everything ran and passed except verify-preroll, which is red at baseline 948e1b0 with the same line and is still open.
- **Not done:** a render of an uncontrolled round (both rounds drawn were four-way stops), and a render of Endless side-stepping. The badge's exposure is verify-rounds' line: 70 relevant arriving cars over 128 observations [M].
- **One choice made by the executor, not the spec:** no side-step inside an intersection box. That is harmless in Endless, which has no boxes on the highway.
