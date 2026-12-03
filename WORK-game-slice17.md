# WORK: game slice 17, reading the gap and a reaction that is not yours (spec, 2 December 2026)

**Read [GAME.md](GAME.md) first**: "Rules that hold for every change", "Scoring a gap" and its turn-order ruling. Read WORK-game-slice13.md's review sections, since this slice changes `reactionsOf`.

**Jay, after playing the 3D look:**
- "I'd like something done to clarify how far the approaching vehicles are so a player turning can decide right away if they can make the gap or they'll need to wait for cross traffic."
- "I also had a occasion where a car in the second lane stomped on its brakes while I turned into the first lane cleanly. This driver is taking a precautionary move (rightfully perhaps) but at no time did my car actually enter their path and force the defensive action."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- Do not touch `src/game/three/`; a parallel slice (18) owns it.

## 1. A reaction is a fault only if you entered their path (Jay's ruling, 2 December)

**The rule as it stands** (slice 13): only a reaction makes a gap a fault, and the sim's reason must name the player. **Jay adds:** the player's car must actually have entered the reacting driver's path. A driver who brakes as a precaution, when the player never entered their path, did not have the defensive action forced on them. This is `[Jay]`, in his words above.

- **"Their path"** is the sim's own geometry, never a second implementation. Find the conflict test the sim uses between two movements at a node (graph.js's conflict table, the one `whyRelevant` and `stage.js` read) and the player's occupancy of the shared stretch.
- **A reaction counts** only when:
  1. the reacting driver's movement conflicts with the player's movement, or shares its exit lane; and
  2. the player's car body reached the conflict zone (or the shared lane) while the reacting driver was still approaching it.
- Say which sim calls decide each part. Out of turn at a stop (`outOfTurn`) and the merge's target lane (slice 14b) keep their own rules. Say whether each already meets this one.
- **Count `[M]` over the pools:** how many oracle and eager runs had a reaction that now no longer counts, and which round types they came from.

## 2. Reading how far away they are

**The cue: a time ruler** in front of each approaching car the decision frame marks relevant (`relevantIds`, at the freeze and while waiting). It is painted on that car's own lane, ahead of it:
- ticks at 1, 2 and 3 seconds of travel at the car's current speed `[invented, for Jay]`;
- the strip fades with distance;
- nothing for a car at rest.

**It is information, not the answer.** It shows where the car will be if it holds its speed. It never says go or wait, and it never changes with the player's choice. GAME.md's "never author the answer" holds.
- Draw it in the 2D overlay (Game.jsx, after the world), with the view's own projector, so it works under both looks.
- It follows the lane's path through a bend, from the sim's own route geometry.
- It is on at every level. Say if a level should drop it; that is Jay's call.

## 3. Checks: verify-rounds section 28

Each negative line has its case-arose line.
1. **Jay's case, built:** the player turns cleanly into lane 1 while a lane-2 car brakes. It is NOT marked. A car whose path the player did enter, and which brakes, IS marked.
2. **The existing reaction lines (25.x, 26.x) still pass unchanged**, or the report names any line revised and why.
3. **The ruler:**
   - each relevant moving car has one ruler;
   - its 1 s tick lies at speed × 1 s along the car's route, within 0.2 m;
   - no ruler on a car at rest or not relevant.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the path condition dropped: 28.1 must fire;
- (b) the ruler at 2× speed: 28.3 must fire.

Name the lines that fired.

## 4. Report

Under 40 lines:
- the sim calls that decide "their path";
- the count of reactions that no longer count, by type `[M]`;
- the sabotages;
- any line revised;
- one look at a turning round's freeze with the rulers, and what it shows.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 3 December)

**Accepted, merged with slice 18.**

**One old line held by finding exposure, not by lowering it.** Section 14's hard-brake floor (at least 3) fell to 2 under the path rule.
- The floor is kept.
- The signal rounds' wait pools are added to the HARD-BRAKE lines only. They bring 3 more: `signal-right/wait#124`, `arterial-arrow/wait#71`, `arterial-right/wait#124` `[M]`.
- **The planner's first version also fed them into the calm lines.** There an eager run ran a red, and the line failed. That was fixed: a separate `sigRows`.

**Evidence on the merged tree:**
- **Run 1 (before the fix):** 745 ok and 1 FAIL, the planner's calm-line mistake. Sections 27 and 28 passed.
- **Run 2 (after the fix):** sections 1-26, section 14 included, 0 FAIL. It was then SIGKILLed by memory at section 27, because the slice 19 executor's verify-rounds ran beside it at 6.7 GB. The fix touches only section 14.
- **The rest:** verify-three all passed; verify-core OK; verify-screens OK; build OK (play chunk 161.3 kB gzipped).

**Thin spots, for Jay:**
- The oracle never met the path rule in the pools, so 28.1 says CANNOT TELL for the oracle. The rule is held on constructed cases.
- The shared-exit branch is not exercised.
- The ruler is readable but thin.
