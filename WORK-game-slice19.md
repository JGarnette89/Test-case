# WORK: game slice 19, the highway drive (spec, 2 December 2026)

**Read [GAME.md](GAME.md) first**, and WORK-game-slice14.md (merges), WORK-game-slice17.md (a reaction counts only if you entered their path) and WORK-game-slice18.md (the 3D world).

**Jay:** "Would it be possible to still use the endless/generated highway? A good way to brake up the gameplay and give players actual control of the car. I could see the full control returning to the highway merge scenario, maybe give the user a task to safely change to a certain lane and back safely (like a road test) and merge off at a certain exit. This would be a short section and have a merge, change lanes (around traffic) and getting into the correct exit."

**His answers (2 December):**
- **Placement:** the last round of each set.
- **Checks:** "Could we make it so the player actually can't see traffic unless they check mirrors/blind spots? I'm thinking a fog of war type haze. When you make an observation check the fog is temporarily lifted."
- **Steering:** full control, pedal and wheel, "but very minor lane assist to help users snap into a stable position".

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, STOP at phase 0 and report the smallest change; it is the planner's to make.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No swerving or pileups (their own slice).

## 0. Phase 0: trace before building

Answer in the report:
1. **The map.** Which existing map gives a short section (60-90 s at the limit `[invented, for Jay]`): an on-ramp with an acceleration lane, at least two lanes each way after it, and an exit after that? Candidates: `map/highway.js`, the loop in `map/samples.js` (verify-loop). Say its lane count, the limit, and the distance from the entrance to the exit.
2. **Full control.** Does the player's car run under `sim/player.js` (pedal, wheel, `input.assist`) inside the game's round loop exactly as on `#/map`? Name the calls.
3. **The route.** Does `sim/route.js` or `drive.js` say which exit the player took, and whether they left by the right one?

## 1. The drive

- **The round** is `highway`: the LAST round of every set, so `SET_SIZE` is 7 (revise only the old lines that state six, and name them).
- It starts on the on-ramp, moving, with full control: the pedal slider and the wheel as `#/map` draws them (`iso/controls.js`), plus the signal taps.
- **The lane assist** is `input.assist` set low `[invented, for Jay: "very minor ... to snap into a stable position"]`:
  - hands off, the car settles to the centre of the lane it is in;
  - it never carries the car across a lane line by itself (checked).
- **The camera** is the chase camera (`iso/chase.js`), drawn in 3D as the rounds are.
- **The task is said as an examiner says it**, each step given as soon as it is clear and in time to be followed (CLAUDE.md, the established rule on instructions):
  1. "Merge onto the highway."
  2. "Move into the left lane" (or the lane two over), given once the player is settled in the right lane.
  3. "Return to the right lane," once they have held the left lane for 5 s `[invented]`.
  4. "Take exit N," given at least 1 km before the exit `[invented]`, with the exit's sign in the world.
- **It ends** on the exit ramp past its gore, on a missed exit, on a crash, or at a time cap.

## 2. The fog of war (Jay's design)

**What the player sees:**
- **Clear at all times:** the road AHEAD, a cone through the windshield.
- **Behind and beside are in haze:** traffic there is not drawn, and the ground under it is hazed.
- **A CHECK lifts the haze for 2 s `[invented, for Jay]`, over that check's zone only:**
  - MIRROR: the rear-view mirror, behind;
  - LEFT or RIGHT: the side mirror and the shoulder check of that side, i.e. the rear quarter and the blind spot.
  - Use the zones and directions of `sim/checks.js` (mirror, mirror-left|right, shoulder-left|right), so the player's checks and the traffic's checks are the same idea.
- **What a check showed fades:** a car seen in a check stays as a fading ghost at the place it was seen, for 2 s.

**Fairness:** the haze hides traffic from the player only. Every car still drives, and still reacts, exactly as in the sim. Drawing only.

The CHECK taps sit by the thumb (44 px or more): LEFT, MIRROR and RIGHT.

## 3. Faults (derived, never authored; severity `[invented, for Jay]` unless marked)

- **`noCheck`:** a lane change (or the merge) begun with no check of that side in the previous 3 s `[invented]`. The requirement itself is `[Jay]`: "like a road test".
- **`noSignal` / `lateSignal`:** the indicator not on 2 s before the move begins `[Jay]`, as in slice 14b.
- **`forcedBrake` / `failedToYield`:** a driver whose lane the player entered reacts, by slice 17's rule.
- **`missedExit`:** the exit not taken (severe).
- **`wrongLane`:** the instructed lane not reached before the next instruction.
- **`speeding`:** more than 10 km/h over the limit for more than 3 s `[invented]`.
- **Contact** ends the drive, as in the rounds.

## 4. Checks: `tools/verify-highway.mjs`

Each negative line has its case-arose line.
1. **The map:** it loads; the drive starts clear (verify-start's rule); the instructions fire in order, each in time to be followed.
2. **An oracle completes the task with no fault on at least 5 seeds per level.** The oracle signals, checks, changes lanes when the sim's own gap test (`gapFor`, as 14b) says a sound driver would, and takes the exit.
3. **The fog:**
   - a car in a hazed zone is not drawn;
   - the same car is drawn within 2 s after the check of its zone, and not after;
   - the cone ahead is never hazed.
4. **`noCheck`:** a constructed lane change without a check is marked; the same one with a check 1 s before is not.
5. **The assist:**
   - hands off from 1 m off centre, the car settles to its lane within 3 s;
   - hands off near a line, it never crosses it.
6. **`missedExit`** arises in a constructed run that holds the right lane past the exit, and is marked.
7. **The set:** 7 rounds, the last the highway, over 80 sets at each level.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the haze off: 4.3 must fire;
- (b) the check window at 0 s: 4.4 must fire.

Name the lines that fired.

Run verify-rounds once on the final tree (the set changed), plus verify-three, verify-screens and verify-core.

## 5. Report

Under 40 lines:
- the phase 0 answers;
- what was built;
- the oracle's results `[M]`;
- the sabotages;
- the lines revised;
- one render of the drive at a check, and what it shows.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 3 December)

**Accepted.** Merged onto 17fd7f4 (slices 17-18 live) without conflict. On the merged tree the reviewer ran:
- verify-rounds ALL PASSED, 746 ok `[M]`. Run once after a container restart killed the first attempt.
- verify-highway, all 76 passed.
- verify-three all passed; verify-core OK; verify-screens OK; build OK (play chunk 166.3 kB gzipped).

**For Jay:**
- **Drives run 85-146 s, past the 60-90 s target.** The stretch can be shortened.
- **The oracle is clean in 32/40 Easy, 21/40 Medium and 9/80 Hard drives `[M]`.** On Hard, 40 of 80 ended in contact.
  - Only clean seeds are pooled, so every drawn drive is completable.
  - Medium and Hard traffic were softened to make a Hard pool `[invented]`.
- **The assist is 0.4 `[invented]`:** 0.3 took 3.05 s to settle from 1 m off.
- **The exit signs were not seen in a render.**
