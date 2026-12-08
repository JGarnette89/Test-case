# WORK: game slice 26, fifteen cars, each with its own braking and handling (spec, 8 December 2026)

**Read first:**
- [GAME.md](GAME.md);
- WORK-game-slice25.md and its review outcome (the five cars, `input.vmax` and `input.drag`);
- the rulings in SCOPE-endless-vehicles.md from "JAY'S RULING (6 December)" to the end. The 15-car table there is this slice's data.

**Jay (8 December):**
- "I want to see how the improved/upgraded cars feel."
- "Right now it can be hard to steer well enough to hit some gaps."

**Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- **The sim changes allowed are section 1's.** Nothing else under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.
- **The rounds, the highway drive and the merge round keep today's car,** bit for bit. Only Endless sends the new inputs and uses the steering curve.
- **No unlocks, upgrades or stars.** That is a later slice. All 15 cars are open.
- **Lane width is not changed.**

## 1. The sim change: opt-in grip and brakes for the player

`src/sim/player.js`: add two opt-in inputs, read exactly as `input.vmax` and `input.drag` are. With an input absent, every expression is the old one, bit for bit.
- **`input.grip` replaces `GRIP` for the player's own car only:**
  - in `yawRateFor`'s grip limit (add an optional third argument, absent meaning `GRIP`);
  - in the yaw cap in `stepPlayerOn`;
  - in the scrub band (`CLEAN` scaled by grip / `GRIP`, so the band keeps its share of the limit).
- **`src/sim/corner.js` imports `GRIP` for the TRAFFIC's corner speeds. It must not change.** The traffic drives as it does today whatever car the player picks.
- **`input.brake` replaces `BRAKE_MAX`** in `accelFor`'s braking (pass it through as `drag` is passed), and in `holdAt` and `holdBand` (an optional argument).
- **`exam.js`'s dual brake stays on `BRAKE_MAX`.**

**Check, in verify-wheel:**
- a world driven with both inputs absent is identical, tick for tick, to one driven with `grip: GRIP, brake: BRAKE_MAX`;
- a line on the source of `corner.js`: it still reads `GRIP` and never an input.

## 2. Fifteen cars `[invented, for Jay]`

- **`src/game/cars.js` becomes the 15 rows** of the table in SCOPE-endless-vehicles.md, keeping the placeholder names.
  - Each row has: id, tier, lead (speed, braking or handling), name, 0-100, top, drag, brake, grip.
  - Use the same drag per tier as slice 25.
  - `A0` and `P` are derived per car, as slice 25 did.
- **`inputsOf`** adds `brake` and `grip` to what it sends.
- **`DEFAULT_CAR`** is the Sedan Fastback.

**The fresh start, Jay 7 December ("Don't worry about preserving the best score"):**
- every car has its own best key, `yourturn.endless.best.<id>`;
- the old keys (`yourturn.endless.best` and slice 25's five) are deleted through `src/storage.js` the first time the choice opens;
- the last car chosen is kept, as today.

## 3. Steering that can hit a gap (Endless only) `[invented, for Jay]`

Jay's report is that it is hard to steer well enough to hit some gaps. Two causes, and this slice moves both:
1. **Authority:** how fast the car can move over a lane. At speed this is the grip limit. Section 1 gives the handling cars more of it.
2. **Precision:** the finger's drag sets the turn rate in direct proportion, so a small correction on a phone is easily too much.

**For precision, Endless shapes the steering before sending it:** `s' = (1 - K) s + K s^3`, with `K = 0.5` `[invented, for Jay]`.
- A full drag still gives the full turn.
- Near centre the response is half as sharp.
- It goes in `src/game/endless.js`, applied to `inp.steer` before `stepDriver`.
- The car's own `me.steer` records what was sent.

**Measure `[M]`, at 100 km/h and on the flat, for each of the 15 cars:**
- **The lane change:** the shortest time to move one lane (3.6 m) over and straighten, with full steer one way and then full the other, the switch timed to end straight.
  - The instrument is the bang-bang input: say so `[instrument]`.
  - Report it per car. It is a number a driver recognises.
- **The stop:** the distance to stop from 100 km/h at full brake, against v²/2a.
- **The grip:** the steady cornering limit, measured as the yaw rate held at full steer, times v.

## 4. How the cars look

The 15 cars are told apart in both looks (3D and Classic) by:
- **a colour family per tier,** three shades per family;
- **a shape cue per lead:**
  - speed: a rear wing or spoiler, and a lower roof;
  - braking: a taller, boxier cabin;
  - handling: an open top or a short cabin set back.

**Every cue is drawn INSIDE today's car's footprint** (4.5 by 1.8 m). The sim's contact body is that size, so a part drawn outside it would show a hit that did not happen, or hide one that did (CLAUDE.md item 6). Find where the player's car is drawn in each look and add the cue there; the traffic is unchanged.

## 5. The choice

- **Endless on the title opens a choice that fits a 360 px phone:** five tier rows of three cards, each card 44 px or more.
- **Each card shows:**
  - the name, top speed and 0-100;
  - three short bars for speed, braking and handling, each scaled across all 15 cars;
  - the car's best.
- **The end card** shows the car, the distance and that car's best, with Again (same car) and Change car, as today.

## 6. Speed and the screen

The Hyper Longtail tops out at 370 km/h, which is 103 m/s.
- **Re-run slice 25's section 4 measurements at 370 `[M]`:**
  - the seconds of road ahead in view;
  - whether shaping holds its target;
  - placement out of sight.
- **If the view ahead is under 2.5 s, or placement is not out of sight,** widen within `src/game/`, as slice 25 did, and say the new numbers.

## 7. Checks: verify-endless

Each negative line has its case-arose line.
1. **Each car, measured against its row `[M]`:**
   - its 0-100 is within 10%;
   - its top is within 3%;
   - its stop from 100 is within 5% of v²/2a;
   - its grip, as measured in section 3, is within 5%.
2. **The order:**
   - every lead car beats its tier's other two in its lead category;
   - no car reaches the next tier's base in its lead (the bases are stated in the check, not read from `cars.js`);
   - each tier's base rises in all three categories.
3. **The lane change:** it is shorter for every handling car than for its tier's braking car `[M]`. Print all 15 times.
4. **The steering curve:**
   - a full drag sends full steer;
   - a quarter drag sends `0.25 x (1 - K) + K x 0.25^3`, with K stated in the check;
   - the rounds' and highway's steps send unshaped steer (source text and a run).
5. **The fresh start and the choice:**
   - the old keys are gone after the choice opens;
   - each car's best is written, survives a reload of the storage adapter, and is replaced only by a longer run in the same car;
   - the last choice is remembered.
6. **Today's car is untouched:** the rounds' and the highway drive's player steps pass no `grip` or `brake` (source text and a run).

**Three sabotages, each restored byte-identical by SHA-1:**
- (a) the Hyper Aero's grip set to the Hyper Longtail's: lines 2 and 3 must fire;
- (b) `input.brake` ignored in `player.js`: line 1 must fire;
- (c) `input.grip` passed through to `corner.js`, so the traffic corners on the player's grip: section 1's corner line must fire.

Name the lines that fired.

**Run:** verify-wheel, verify-endless, verify-highway, verify-three, verify-screens, verify-core and the build.
- If `Game.jsx` changes, also run verify-rounds, once, detached and alone:
  `nohup setsid bash -c "node tools/verify-rounds.mjs > LOG 2>&1; echo EXIT \$? >> LOG" &`
- If any file under `src/sim/` other than `player.js` changes, also run `node tools/check.mjs --all`.

## 8. Report

Under 40 lines:
- the 15 cars' measured 0-100, top, stop, grip and lane change `[M]`;
- the view ahead at 370 km/h, and any widening;
- the lines added and revised;
- the sabotages.

**Renders** in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what each shows.
- `s26-choice.png`: the choice at 360 px wide.
- `s26-lineup-3d.png` and `s26-lineup-classic.png`: the 15 cars side by side.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 8 December)

**Accepted.** Built as 13cb8fc and merged onto the branch.

**Checks:**
- verify-rounds ALL PASSED, 740 ok `[M]`, on the worktree at 13cb8fc.
- verify-wheel and verify-endless (106 ok) passed, rerun by the planner, each detached.
- The executor ran verify-highway, verify-three, verify-screens, verify-core and the build: all passed.

**Three sabotages fired the lines they should:**
- (a) the Aero's grip made equal to the Longtail's;
- (b) `input.brake` ignored;
- (c) the player's grip reaching `corner.js`.

**Revised lines, accepted:**
- **The stop line** now uses the closed form with the road's own resistance acting on top of the brakes. v²/2a was the spec's error: it ignores the road. Measured stops are 5-7% shorter than v²/2a.
- **The Wagon and City car reach 100 km/h in 16.2 s, against a stated 15.0.** At their 140 km/h top the power floor is 15.7 s. They stay inside the 10% line.

**For Jay:**
- **The lane change at 100 km/h `[M, bang-bang instrument]`:** from 1.76 s (the Economy cars) down to 1.24 s (the Aero).
  - Within a tier, the handling car is only about 0.05 to 0.13 s quicker than its tier-mates.
  - **The difference within a tier is small,** because the grip steps in the table are small `[invented]`. If he cannot feel it, widen the grip steps.
- **The steering curve (K = 0.5) is on every Endless car** `[invented, for Jay]`.
- **The Longtail meets 10.8 cars a minute at 333 km/h,** against 16.3 for the Hatch. Slice 27 is to hold this up with speed.

**Thin spot:** in Classic, the speed cars' lower roof is not drawn. Classic shows the cue as an overlay; the 3D look has it.
