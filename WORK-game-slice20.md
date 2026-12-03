# WORK: game slice 20, gap reading without numbers, sight fog, and a signal you can find (spec, 3 December 2026)

**Read [GAME.md](GAME.md) first**, then WORK-game-slice17.md (the ruler and the path rule) and WORK-game-slice19.md (the highway drive), with their review outcomes.

**Jay, after playing (3 December):**
- "The predictive indicator for the cars needs to change. The indicator needs to show both distance and speed of the approaching vehicle, but without relying on the player interpreting numbers in their head to judge the gap. The long line with the number indicating seconds makes sense, but takes the player completely out of the game."
- "The fog on the highway isn't as fun as I expected, especially since there isn't much danger of traffic passing the player from behind. Let's remove the user needing to observe manually at all, and instead just draw fog around whatever isn't in the line of sight of the vehicle. So the user needs to look between gaps as their vehicle moves and try to predict the next opening."
- "I was penalized for changing lanes but as far as I could tell I didn't have any way to indicate. Once that's in, we should be forgiving about the player changing lanes as long as they indicate at all and don't cause anyone to take defensive action."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, stop and report it.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.

## 1. The gap cue, in the world, with no numbers

Replace slice 17's ruler (its strip, its ticks and its labels) with a **headlight beam**: a pool of light on the road ahead of each approaching car that the decision frame marks relevant.
- **Its reach is the road the car covers in 2 s at its current speed `[invented, for Jay]`.** So a fast car throws a long beam and a slow one a short beam, and a car at rest throws none.
  - **Distance** is the car's own place in the world.
  - **Speed** is how far its light reaches toward your path.
- It is soft and bright at the car, fading to its tip. It has no ticks, no text and no number.
- **It is drawn in the world:**
  - in 3D, as light on the road surface (additive, like the sketch's headlight pools);
  - in Classic, as a translucent wedge.
- It follows the lane through a bend, from the route geometry, as the ruler did.
- **It never says go or wait:** no colour change by verdict, and nothing that depends on the player's choice. GAME.md's "never author the answer" holds.
- Cars that are not relevant keep plain short headlights, the same for every car, so the relevant ones stand out by reach and brightness only.

## 2. The highway fog is line of sight, not checks

Remove the CHECK buttons, the zone lifts, the ghosts and the `noCheck` fault.

**The fog is now what the player's car cannot see**, computed every frame in plan view:
- **From the driver's eye** (the sim's `eyeOf`), every other vehicle's footprint casts a shadow away from the eye. A car or a person inside a shadow is not drawn, and the ground in the shadow is hazed.
- **Everything not shadowed is clear, in every direction.** As the player's car moves, gaps open and close between the vehicles around it.
- **Vehicles cast shadows by footprint, cars included `[invented, for Jay]`.** This is a game reading of sight, deliberately stronger than `sim/sight.js` (where only boxes over 2 m hide). Say so in GAME.md.
- **Drawing only:** the sim's drivers perceive exactly as before.
- Highway only. The intersection rounds keep their view.

## 3. A signal you can find, and the forgiving rule

**Phase 0:** find why Jay had "no way to indicate". Candidates:
- the signal is an invisible tap zone of `iso/controls.js`;
- `HighwayRun.js` line 110 clears the stalk at once;
- the sim treats a signal as a turn commit (`drive.js`).

Say which.

**The fix:**
- Two visible indicator buttons, LEFT and RIGHT, each 44 px or more, lit and blinking while on. The indicator stays on until the lane change it was for is complete, or it is tapped off.
- **The rule, `[Jay, 3 December]`:** a lane change (the merge included) is a fault only if:
  - (a) **`noSignal`:** no indicator toward that side was on at any moment between 2 s before the move began and the move's end; or
  - (b) a driver reacts to the player entering their path (slice 17's rule: `forcedBrake` / `failedToYield`).
- **`lateSignal` is dropped on the highway.** The accel-merge round (slice 14b) keeps its 2 s rule for now: say so in the report, as Jay's call to make.

## 4. Checks

Each negative line has its case-arose line.
- **verify-rounds section 28.3, revised for the beam:**
  - each relevant moving car has one beam;
  - its reach is speed × 2 s along the route, within 0.2 m;
  - no beam beyond the plain headlight on a car at rest or not relevant;
  - no text is drawn by the beam's module (source text).
- **verify-highway, revised:**
  1. **The fog:**
     - a car directly behind another, as seen from the eye, is not drawn;
     - the same car is drawn once the line clears;
     - an unshadowed car in any direction is drawn;
     - the sim is identical with the fog on and off (20 sampled ticks).
  2. **The signal:**
     - the buttons are drawn;
     - a tap sets the indicator and it stays on until the change completes.
  3. **The rule:**
     - a change with the indicator on only 0.3 s before the move is NOT marked;
     - a change with no indicator IS marked `noSignal`;
     - the old `noCheck` and `lateSignal` lines are removed, and the report names them.
  4. The oracle still completes the task clean on the pools.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the beam at 2× speed: 28.3 must fire;
- (b) the shadows off: the fog line must fire.

Name the lines that fired.

Run verify-rounds once on the final tree, plus verify-highway, verify-three, verify-screens and verify-core, and the build.

## 5. Report

Under 40 lines:
- the phase 0 answer;
- what was built;
- the lines removed and revised;
- the sabotages;
- one render of an intersection freeze with beams and one of the highway fog, and what they show.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 3 December)

**Accepted.** Fast-forwarded onto 3a6ccff. On the merged tree the reviewer ran, each alone:
- verify-rounds ALL PASSED, 749 ok `[M]`;
- verify-highway 70 ok; verify-three 43 ok; verify-core OK; verify-screens OK;
- the build (play chunk 165.9 kB gzipped).

**Phase 0:** the indicator was only two faint tap zones in the top corners (`iso/controls.js` SIGNAL_ZONE). The sim never cleared it.

**Seen in the renders:**
- `s20-beams.png`: the relevant car's beam reaches toward the player's path.
- `s20-fog.png`: haze wedges behind the traffic, and the LEFT/RIGHT buttons.
- The buttons take their taps before the wheel. Steering is a relative drag from anywhere else, so they block nothing.

**One instrument retuned, not loosened:** the constructed late-indicator case's trigger moved to 0.12 m off centre, so its lead is 0.25 s `[M]`. Its bound was tightened to 0.1-0.5 s.

**Thin spots, for Jay:**
- The beam is a 2D glow over the 3D picture, not light on the road surface.
- Slice 7's "2s" badge is still drawn on arriving cars.
- The old faint top-corner signal zones still show on the highway beside the new buttons.
- The fog was rendered in Classic only.
- The accel-merge round keeps its 2 s signal rule. That is Jay's call.
