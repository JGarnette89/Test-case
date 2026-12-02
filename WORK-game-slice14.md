# WORK: game slice 14, merges (spec, 2 December 2026)

**Read [GAME.md](GAME.md) first**: "The merge as the same test", and "Scoring a gap" with its turn-order ruling. Read WORK-game-slice13.md and both of its review sections, because this slice reuses `reactionsOf`.

**Jay:** "Intersections still visually unappealing, we need a clearer vision. I'll come back to that. Instead work on the merges." Earlier he said "I want to see this with complex intersections and merges", and gave YIELD AND MERGE as the next intersections after traffic lights.

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, STOP at phase 0 and report it (see 2.0).
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No swerving. It is its own slice, with sim work (GAME.md, "Wanted later").

## 1. Slice 14a: a yield-sign entry (build this first)

A slip road controlled by a YIELD sign (no acceleration lane) joins a road of two lanes in the player's direction. The `map/accel.js` header says the entry is the map's choice: this, or an acceleration lane.

- **The map:** `yieldEntry` in `src/game/rounds.js`, written in the map format. Use the format's own yield control on the slip road's end. The road's speed is the collector's or the arterial's; pick the one whose pools come out at least 5 each.
- **The round type:** `yield-merge`, a LINE round (no `waitIn`), with a right turn onto the road.
  - It freezes at the yield line: at rest if the sim's car stopped there, or rolling if it did not. Say which `[M]`.
  - `openFor`, the timing, `reactionsOf` and the reasoning overlay are reused unchanged.
  - Turn order at a stop (`outOfTurn`) is stop-only, and must stay so.
- **Pools:** measured by `tools/measure/round-seeds.mjs`, with the oracle's existing criteria and the first 30 of each kept. There is a `POOL_REPORTS` entry if a pool is short.

## 2. Slice 14b: an acceleration-lane merge

### 2.0 Phase 0: trace the mechanism before building

Find out how the PLAYER's car moves from an acceleration lane into the through lane: `sim/drive.js` (the signal, "lane changes by drifting"), `sim/lanechange.js` `mergePlan`/`mergeStep` for the traffic, and `map/accel.js`. Answer these three questions in the report:
1. Can `src/game/` make the player's car change lanes, at a moment the player chooses, with the sim's existing calls?
2. What does the sim do with a player who reaches the end of the taper without merging?
3. Is there a sim call that says whether a gap beside the player is one a sound driver would take: `gapFor` through `mergePlan`, for a twin at caution 1?

If any of 1-3 needs a sim change, do not build 14b. Report the smallest change, and finish 14a.

### 2.1 The round, if phase 0 is clear

- **The map:** `accelEntry`, a one-way road of two lanes (highway or arterial speed, whichever gives pools) with one entrance and its acceleration lane (`accel: { start: { from, length } }`, as `testLoop` does).
- **The freeze:** the player's car is in the acceleration lane where the lane begins running beside the through lane, MOVING at its ramp speed, frozen. The ghosts and arrival replay are as at an intersection.
- **The controls are the game's own, and nothing new beyond one button:**
  - the thumb sets the speed, as now (drag up faster, drag down slower, STOP tap);
  - a **SIGNAL** tap turns the indicator on;
  - a **MERGE** tap moves the car over.
  - The pressing is the decision, as GO is.
- **Faults.** Each is derived, never authored; numbers are `[invented, for Jay]` unless marked.
  - `failedToYield` and `forcedBrake`: a driver in the TARGET lane reacts to the player, read by `reactionsOf`. "Entitled" means the target-lane cars level with or behind the player when MERGE is pressed. The sim's reason must name the player. Jay's ruling as it stands: only a reaction makes a gap a fault.
  - `noSignal` / `lateSignal`: the indicator not on at least 2 s before the move begins. This is the established rule (CLAUDE.md: "Proper signalling is 2-3 seconds before a change of direction"), so the 2 s is `[Jay]`.
  - `ranOutOfLane`: the car reaches the end of the taper unmerged. Whatever the sim does there (phase 0, question 2) is the observable. Severity 5 if it stops the car, and say what it does.
  - `undueDelay` and `missedGap`: from openings read by phase 0's question 3, the timing as at a line.
- **Pools:** as in 1, with the oracle being the sound driver's own merge.

## 3. The set

**A set becomes SIX rounds** (`SET_SIZE` 6 `[invented, the planner's, so that Jay sees a merge in every set]`):
- the four plain rounds;
- the signal round;
- one MERGE round, drawn from `yield-merge` and (if built) `accel-merge` by its own stream (`setSeed ^ 0x3c6ef372`).

A type with a pool under 5 is not drawn. Revise only the old lines that state five, and say which.

## 4. Checks: verify-rounds section 26

Each negative line has its case-arose line.
1. The maps load: a yield sign on the slip road's end, and (14b) an acceleration lane fed by the entrance.
2. Pools of at least 5 each, unless the REPORT says why not.
3. The freezes are where the spec says, `[M]` counts.
4. The oracle is never marked on either type. Eager is marked by reaction only; reuse 25.1-25.3's readings over the new types' runs.
5. (14b) Signal timing:
   - a merge with the indicator on for 2 s or more is not `lateSignal`;
   - one under 2 s is, on stated inputs.
   - `ranOutOfLane` arises in a constructed run (never press MERGE) and is marked.
6. The set: six rounds, the last from a merge type, over 80 sets; each merge type drawn.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) entitlement in the merge read as every car at the node, not the target lane;
- (b) (14b) the signal rule's 2 s set to 0. Without 14b, sabotage `yield-merge`'s pool criteria instead.

Name the lines that fired.

## 5. Report

Under 40 lines:
- what was built;
- the phase 0 answers;
- the pools `[M]`;
- the sabotages;
- any line revised, with the reason.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 2 December)

**14a accepted; 14b not built.**
- Rebased onto 0ef059a (the mast arms) without conflict. On the combined tree the reviewer ran:
  - verify-rounds, ALL PASSED, 635 ok `[M]`;
  - `npx vite build` OK;
  - verify-screens OK.

**The freeze is always rolling** (55 of 55 seeds, 2.04 to 3.50 m/s `[M]`).
- The sim's car at a yield slows to a crawl and goes on if it can, so an at-rest freeze cannot arise at this line.
- This is accepted: a yield is the round where you need not stop.

**Fix in review: DO NOT ENTER at a node where every road is one-way.**
- graph.js posts DO NOT ENTER where a one-way road arrives at a node. At the yield entry one stood beside the player's own yield sign, turned to the camera by the game look, reading "don't go".
- At a node where every road is one-way, nobody can be heading against the arriving roads, so `Game.jsx` `gameScene` drops those faces from what the game draws. The sim's signs are untouched.
- Seen in a reviewer's render (scratchpad `yield.png`). Not held by a check line; it is drawing only.

**14b is blocked on one word in the sim:** `export` on `gapFor` in src/sim/lanechange.js, so the round reads the sim's own gap test instead of a second implementation. It is the planner's to make, with the checks that import lanechange.js rerun.

## ADDENDUM 14b (planner, 2 December): build the acceleration-lane merge now

**Unblocked.** `gapFor` in src/sim/lanechange.js is now exported by the planner, a one-word change.
- The function's body is unchanged, so no behaviour moves.
- verify-core ran OK. The checks that import lanechange.js were NOT rerun, because a keyword that exports an unchanged function cannot change what they measure.

**Build section 2.1 as written, on these terms:**
- **The opening** (the merge's `openFor`) is `gapFor` asked of a sound twin of the player (caution 1) with `merge: true`. `nb` and `squeeze` come from the sim's own `mergePlan` for that twin, exactly as `attempt` builds them; read `attempt` and do the same, never a second gap rule. The opening is open when both `leadOk` and `lagOk` are true.
- **The move** is the player's lane change by steering, as phase 0 found (drive.js `laneChange`). The steering profile is the game's; say what it is.
- **Past the taper** the sim forces the car in (drive.js:157). That moment IS `ranOutOfLane`: severity 5 `[invented, for Jay]`, and the verdict names it.
- **The controls:** a SIGNAL tap, then a MERGE tap. MERGE before SIGNAL signals and moves at once, which earns `noSignal` (the 2 s rule, `[Jay]`).
- **Pools:** the oracle is: SIGNAL at the freeze, hold the speed, MERGE at the first opening at least 2 s after the signal. Measure them with round-seeds.mjs as for 14a.
- **The set's merge round** draws from both merge types.
- **verify-rounds section 26 grows**, as spec section 4 says. Sabotage (b) is the 2 s set to 0.
- **Look at it once in a render**, as the reviewer did for 14a. Say what the freeze shows.

No other change under src/sim, src/core, src/iso or src/map. If one is needed, stop and report it.

## REVIEW OUTCOME 14b (planner, 2 December)

**Accepted as built**, on base 047b842 (no rebase needed).
- Reviewer's own run on the final tree: verify-rounds ALL PASSED, 685 ok `[M]`; `npx vite build` OK; verify-screens OK.

**The "pink car on the grass" the executor saw:** the reviewer drove the oracle through all 37 pooled seeds and sampled every 0.5 s. All 21,983 vehicle poses stood on drawn road (`sim/surface.js` `pavedAt`, 0 off) `[M]`.
- So it is not a sim car off the road. The likeliest reading is the ghost drawn at the screen's edge for off-screen traffic (Jay's design, slice 7).
- Not traced further. Jay is asked to say if he sees it.

**Known thin spots, accepted for Jay's first look:**
- **The wait pool is 7 seeds `[M]`, at 30 cars only.** A merge round from `wait` repeats one of seven, so a longer search (more seeds, other counts) is wanted.
- **No pooled run has a target-lane driver reacting to the player `[M, 0 of 111]`.** The reaction rule on this map is held only on a constructed cut-in.
- **Sabotage (a) fired one line:** entitlement and the sim's reason are redundant on every run here.

**Departures accepted:**
- The signal-ready clamp on the timing `[invented]`: without it the oracle is marked for obeying the 2 s rule.
- The merge-only following in the autopilot.
- `MERGE_POOL_REPORTS`.
