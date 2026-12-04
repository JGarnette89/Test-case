# WORK: game slice 23, the merge driven by hand, and the highway begun merged (spec, 3 December 2026)

**Read [GAME.md](GAME.md) first**, then WORK-game-slice14.md (merges), WORK-game-slice19.md to WORK-game-slice22.md, with their review outcomes.

**BUILD ON SLICE 22.** Start from the branch tip after slice 22's review has landed. It touches the same files.

**Jay (3 December):** "The merge scene is the weakest, doesn't feel like there's any real acceleration arc and the highway isn't zooming past. It might flow better if you merge here using the manual controls, and the next section begins with you already merged on the highway."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, stop and report it.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.

## 1. The merge round is driven by hand

The set's merge slot (round 6) becomes **the merge onto the highway the set's last round drives**:
- `highwayMap`, starting on the on-ramp;
- full control, as in slice 19, with the pedal, the wheel and `ASSIST_LOW`;
- the LEFT/RIGHT buttons;
- the follow mark, slice 21's view cone and ghosts;
- the chase camera.

**The acceleration arc is the player's own.** Start at the top of the on-ramp at 40 km/h `[invented, for Jay]`, so the pedal has to bring the car up to the traffic's speed along the ramp and the lane.

**It ends:**
- when the player is in the highway's right lane and settled for `SETTLE_S`;
- or on running out of the acceleration lane;
- or on contact;
- or at a time cap.

**It is judged by the rules that hold today:**
- `noSignal` by Jay's forgiving rule (slice 20): any indicator toward that side from 2 s before the move to its end. The highway drive already judges its own merge this way. This slice therefore applies it to the merge round too, which settles the question slice 20 left open. Say so in the report, as Jay's to overturn.
- `forcedBrake` / `failedToYield` by slice 17's path rule. A slow merge that makes the lane's car brake is marked through this. There is no separate "too slow" fault.
- `ranOutOfLane`, as slice 14b.
- Contact.

Fit its result into the set's round result as the highway round does.

**The yield-entry merge** (`yield-merge`, a frozen go-or-wait round) is not a highway merge. It leaves the merge slot and joins the plain rounds' draw at the levels its pools allow. Say how many plain slots can now draw it.

**The old accel-merge round** (`accel-merge`, frozen decision on `accelEntry`) leaves the set. Its sections in verify-rounds (26.x) are retired with their reasoning kept in place, as CLAUDE.md asks. Name every line retired.

## 2. The highway round begins merged

The last round starts on the highway's main line:
- in the right lane, at the limit;
- with its traffic already running and the player clear by verify-start's rule;
- far enough before the first instruction that the player can settle `[invented]`.

Its instructions begin with "Move into the left lane". The merge instruction and the ramp start go.
- Re-derive `HIGHWAY_POOLS` with the oracle. Report clean counts per level and drive lengths `[M]`, against slice 21's (85 to 144 s).

## 3. Speed you can feel

Jay: "the highway isn't zooming past."
- **Measure first `[M]`:** in the hand-driven merge and the highway round, at 100 km/h, how many lane dashes cross the screen per second, and the camera's ground span ahead.
- **If the chase camera's lead and zoom make the road read slow,** tighten the view at speed within `src/game/` only (the camera is read through the game's own call), and state the before and after.
- Do not add effects (streaks, shake) without asking.

## 4. Checks

Each negative line has its case-arose line.
1. **The merge round:**
   - the oracle completes it clean on at least 5 seeds per level;
   - a constructed no-signal merge is marked `noSignal`;
   - one with the indicator on only 0.3 s before the move is NOT marked;
   - a constructed merge at 50 km/h in front of a car is marked by that car's reaction.
2. **The highway round:**
   - it starts in the right lane at the limit, clear;
   - no instruction is a merge;
   - the pools are clean as section 2 says.
3. **The set:** 7 rounds over 80 sets at each level:
   - the merge slot is the hand-driven merge, and the last is the highway;
   - `yield-merge` is drawn only in plain slots.
4. **The retired lines are listed in the report.**

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the highway round starting on the ramp again: line 2 must fire;
- (b) the merge round's signal test removed: line 1 must fire.

Name the lines that fired.

Run verify-rounds once, detached and alone, plus verify-highway, verify-endless, verify-three, verify-screens, verify-core and the build.

## 5. Report

Under 40 lines:
- what was built;
- the lines retired and revised;
- the speed measurement before and after `[M]`;
- the pools `[M]`;
- the sabotages.

**Renders:** save one render of the merge round mid-ramp and one of the highway round's first frame, `s23-merge.png` and `s23-start.png`, in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what they show.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 4 December)

**Accepted.** Merged onto b1ac0e8 as 5b1d379. On the merged tree, run one after another and each alone:
- verify-highway and verify-endless passed;
- verify-three, verify-core and verify-screens passed;
- verify-rounds ALL PASSED, 701 ok `[M]`. The count dropped from 749 because sections 26.6 to 26.13 are retired behind `RETIRED_ACCEL`, with their reasoning kept;
- the build passed (play chunk 168.7 kB gzipped).

**Seen in the renders:**
- `s23-merge.png`: the player on the on-ramp at 66 km/h, under "Merge onto the highway."
- `s23-start.png`: the highway round's first frame, in the right lane at 94 km/h of 100.

**For Jay:**
- **The merge is judged by the forgiving noSignal rule (slice 20).** It is Jay's to overturn.
- **The view tightens 1.3x from 50 to 100 km/h `[invented, for Jay]`.** Ground speed on screen goes from 99 to 129 px/s `[M]`, and the road ahead from 165 m to 138 m. Endless is unchanged.
- **The highway pools `[M]`:** easy 56, medium 51 and hard 39 clean of 60, with drives of 98 to 113 s.

**Thin spots:**
- **Sabotage (a)** fired verify-highway's "at the limit" lines, not a line numbered 2.
- **verify-rounds prints one CANNOT TELL line** (the autopilot's line-marker rule). It is a report, not a pass.
- **The executor's commits** carry its own attribution trailer.
