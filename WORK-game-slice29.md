# WORK: game slice 29, braking you can always use, and a horn every driver answers (spec, 8 December 2026)

**Read first:**
- [GAME.md](GAME.md).
- WORK-game-slice26.md, WORK-game-slice27.md and WORK-game-slice28.md, with their review outcomes.
- `src/game/cars.js` (`inputsOf`), `src/game/endless.js` (`endlessZoom`, `viewAhead`, `sightAt`, the horn) and `src/sim/courtesy.js` (`hornWanted`).
- **Build on the branch tip after slice 28 is merged.**

**Jay, 8 December, after playing slice 27:**
- "From playing, braking needs to be stronger in general, I want players more or less constantly adjusting their speed and I've had a few times where fully braking will still hit a car that is at the very top of the screen, basically unavoidable. ... it's a clear priority right now."
- "Make all drivers respond [to the horn], not just the polite ones. This works as a game mechanic first above being totally realistic."

**Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- Nothing under `src/core/`, `src/iso/` or `src/map/` changes.
- Under `src/sim/`, only `hornWanted` in `courtesy.js` changes.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No line is loosened to pass.

## 1. Braking: a car at the top of the screen is always avoidable

**The bar** `[invented, for Jay, from his "basically unavoidable"]`, which must hold for every one of the 15 cars, at every speed up to its top:
- a STOPPED car (the worst case, a crash ahead) first appears at the top-centre of the screen;
- the player reacts after `T_REACT` = 0.75 s `[invented, for Jay]`, holding speed until then;
- the player then holds the slider at full brake;
- the player stops short of it.

**The screen** is the narrowest one `verify-shaping` lists, at the zoom `endlessZoom` gives at that speed. Measure from the top edge of the screen, unless an HUD element covers the top centre. If one does, measure from its lower edge and say which element it is.

**The deceleration** is the sim's own:
- the player's car stepped by `stepPlayerOn` with the car's inputs;
- not v²/2a by hand. Slice 26 showed hand arithmetic drifting from the sim.

**How:**
- In the game only, `brake` becomes speed-dependent: `brakeAt(car, v) = car.brake × max(1, v / V_REF)`.
- `inputsOf` already receives `v`. The sim's `input.brake` is unchanged.
- `V_REF` is ONE constant for all cars: the largest that meets the bar for every car `[D: bisection over the 15 cars, the stepped sim]`. One constant keeps the braking cars the best brakes at every speed.
- Below `V_REF` nothing changes.
- **Report:**
  - `V_REF`;
  - each tier's braking-lead car's full-brake deceleration at 100 km/h, 200 km/h and its top `[D]`;
  - for the bar, the margin left for each car at its top `[M]`.

**Checks:**
1. **The bar, by simulation.** For all 15 cars, at their top speed and at 60% of it, the stepped stop with the reaction ends short of the stopped car, on the narrowest screen.
   - CASE AROSE: with slice 28's constant `car.brake`, the same test hits for at least one car. This proves the bar bites and that Jay's complaint was real. Name the cars that fail.
2. **Order kept.** Within each tier, the braking-lead car's deceleration is the highest of the three at every speed tested.
3. **Low speed unchanged.** At or below `V_REF`, the inputs are exactly slice 28's.
4. **Behind you** `[M, report]`. Stronger braking must not turn into being struck from behind. Over the verify-endless swimmer seeds, report the count of runs ended by a car striking the player from behind, before and after. Not a pass line unless it rises; if it rises, stop and report.

## 2. The horn: every driver who hears it answers

- In `hornWanted`, the `courteous(me)` gate is removed under `world.hornYield`. Every honked driver who has noticed (registration delay as now) wants out of the player's lane for `COURTESY_FOR`.
- They still change only through `attempt`, so gapFor judges every change. A bold driver accepts a tighter gap by their own caution, as in any change they make.
- **The horn moves nobody by force.**

**Lines in slice27-check / verify-endless:**
- RETIRED, `[Jay, 8 December]`:
  - "discourteous drivers: the same with and without a honk";
  - the source line "hornWanted calls `courteous`".
- NEW:
  - over all honked forks, the share who leave the lane within 4 s is clearly higher with the honk (the paired 2-SE test slice 27 uses), and separately so for the discourteous drivers. Case arose: at least 20 forks of each kind;
  - no horn-caused change makes contact;
  - every horn-caused change is begun with gapFor's verdict;
  - hornWanted's body does not call `courteous` (source text);
  - **report** the shares with and without, for courteous, for discourteous and for all `[M]`.
- **Sabotage:** put the `courteous(me)` gate back. The discourteous paired line must fire. Restore byte-identically and check by SHA-1.

**Sabotage for section 1:** make `brakeAt` return `car.brake`. Check 1 must fire. Restore, and check by SHA-1.

## 3. Gates

- `node tools/check.mjs` (the derived set), with `--jobs 2` at most;
- verify-endless alone, detached;
- verify-rounds alone, detached, only if the derived set holds it;
- vite build.

Run long checks detached (`nohup setsid bash -c "...; echo EXIT \$? >> LOG" &`) and wait with an until-loop.

## 4. Report

Under 40 lines:
- the numbers above, marked;
- the cars that failed the bar before;
- each line retired or added;
- the sabotages and the line each fired;
- any post-hoc change to your own lines, disclosed.

No renders needed. Commit in the worktree. Do not push.

---

## REVIEW OUTCOME (9 December)

Accepted with one change, merged from c9b24ff plus a review fix.

- **The bar as specified gave V_REF 6.3 m/s,** bound by the LANDSCAPE screens, where the distance pill takes a third of the height and the view is 1.4 s at 300 km/h. That meant 160 m/s² (16 g) at the Air-brake's top, and 4.4 times the brake already at 100 km/h. Asked "does this result make sense": no. It is a landscape camera defect, and brakes must not paper over it.
- **The review fix:** the bar is held on upright screens only. That gives V_REF 11.8 m/s, 42.5 km/h [D: bisection, 11.893].
  - Braking-lead decelerations at 100 km/h are 17 to 27 m/s², about 2.3 to 2.7 times the car's own [D].
  - At the top, the Longtail is about 89 m/s² and the Hatch about 25 [D: the review's script, scratchpad vref.mjs].
  - The worst margin is 0.56 m (Fastback) [M, review run].
  - With the constant brake, 13 of 15 cars hit at their top [M].
- **Still to come:** landscape is unmet at top speed. The low cam (slice 30) and the landscape camera are where that belongs.
- **Reruns at the fix, alone and detached:** verify-endless all passed, 158 ok; verify-highway, verify-screens and verify-core OK [M, review run]. Horn lines as the executor's: courteous 3% to 15%, discourteous 9% to 25%, 39 horn changes, none with contact.
- **verify-rounds is not rerun at the fix.** It reads no car inputs, and the executor ran it alone at 6.3 and it passed. verify-preroll is red at baseline, with the same line.
- **Struck from behind** [M, executor, at 6.3]: 0 before, 0 after, over 150 runs. That is thin: it cannot tell "safe" from "never arose".
