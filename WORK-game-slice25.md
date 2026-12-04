# WORK: game slice 25, a choice of car in Endless (spec, 4 December 2026)

**Read [GAME.md](GAME.md) first**, then WORK-game-slice22.md (Endless) and WORK-game-slice24.md, with their review outcomes, and the Endless section of `src/game/endless.js`, rewritten on 4 December (the tight window and SIGHT_GAME).

**Jay (4 December):** "a good point earlier on rate of speed affecting how much traffic you pass. We should offer the player a few different options for vehicles in the endless scenario, emulating different levels of vehicles from a underpowered economy car all the way up to a car that will reach 200kmh or more."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- **The one sim change allowed is section 1's.** Nothing else under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.
- **The rounds, the highway drive and the merge round keep today's car,** bit for bit.

## 1. The sim change: an opt-in top speed

`src/sim/player.js` clamps the player's speed at `V_MAX` (33 m/s, 120 km/h) in `stepPlayerOn`, so no car can pass 120.
- Add an opt-in `input.vmax`, read exactly as `input.power` already is. With it absent, the expression is the old one, bit for bit; with it present, it replaces `V_MAX` in that clamp, and in the off-road quarter.
- `damagedTop` stays on `V_MAX`. A damaged car is limped to the same speed whatever it is.
- **Check: verify-wheel** stays green, and a new line in it holds that a world driven with `vmax` absent is identical, tick for tick, to one driven with `vmax: V_MAX`.

## 2. Three cars `[invented, for Jay]`

Pure data in a new `src/game/cars.js`:

| Car | 0-100 km/h | Top speed | Colour in both looks |
|---|---|---|---|
| Economy | 14 s | 150 km/h | its own |
| Sedan | 9 s | 190 km/h | its own |
| Sports | 5 s | 250 km/h | its own |

**How a car pulls:** by power, not a constant force. Its drive per unit mass is `min(A0, P / v)`, a grip-limited launch `A0` and then power over speed.
- `A0` and `P` are DERIVED per car, so that against the sim's own `resistance(v)` the car does 0-100 in the stated time and its drive meets the resistance at the stated top. Solve them numerically, and state the derivation in the file.
- The game passes it to the sim each tick as `input.power = drive(v) / T_MAX` and `input.vmax = top`. That is the boost's own channel (`src/game/boost.js`), so no new sim input.
- **Grip, brakes, steering and size are today's car's for all three `[invented, for Jay]`.** Say this in GAME.md as the first thing to ask Jay about.

## 3. The choice

- **Endless on the title opens a car choice:** three buttons of 44 px or more, each with the car's name, its top speed in km/h and its 0-100 time, and the last car chosen kept through `src/storage.js`.
- **Each car keeps its own best distance**, under its own storage key. **Today's single best is kept as the Sedan's** `[invented]`, the nearest to the car it was driven in, and say so.
- **The end card** shows the car, the distance, that car's best, Again (same car) and Change car.
- **The score** is still the distance. A faster car covers more ground and meets more traffic; that is the trade Jay names.

## 4. Speed and the screen: measure first

At 250 km/h a car covers 69 m a second.
- **Measure `[M]`, at each car's top speed:**
  - how many seconds of road ahead the Endless camera shows (it has no speed zoom);
  - whether shaping holds the wave's target in its window (500 m ahead, placed beyond SIGHT_GAME);
  - cars met within 30 m a minute (`tools/scratch/endless-met.mjs` is the probe, with the swimmer's pace raised to each car's top, or held at 90% of it).
- **If the view ahead at the top speed is under 2.5 s `[invented, for Jay]`,** widen the Endless camera with speed, within `src/game/` only. Then SIGHT_GAME must still exceed the camera's widest:
  - re-derive it, and re-derive verify-endless's own `SIGHT_M` from the game's zoom rule at its widest, not from LEAD_MAX alone;
  - say the new numbers.
- **If shaping cannot hold the target at the Sports car's top,** report it with the numbers, and widen `WINDOW_AHEAD` with speed only if that holds it. Placement still stays out of sight.

## 5. Checks: verify-endless

Each negative line has its case-arose line.
1. **The cars:**
   - each car, driven flat out from rest on a flat straight with no traffic, reaches 100 km/h within 10% of its stated time and settles within 3% of its stated top `[M]`;
   - the order Economy < Sedan < Sports holds in both.
2. **Today's car is untouched:** the rounds' and the highway drive's player steps pass no `vmax`, source text and a run.
3. **The choice:** each car's best is written, survives a reload of the storage adapter, and is replaced only by a longer one of the same car; the last choice is remembered.
4. **The screen:** the measurements of section 4, and placement still out of sight at the Sports car's top (the existing placement lines, run with the Sports car).
5. **The title:** Endless and the car choice mount (verify-screens).

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the Sports car's `P` halved: line 1 must fire;
- (b) `vmax` ignored in player.js: line 1 must fire for the Sedan and the Sports car.

Name the lines that fired.

Run verify-wheel, verify-endless, verify-highway, verify-three, verify-screens, verify-core and the build. `node tools/affected.mjs --why verify-rounds` decides whether verify-rounds runs (it reads Game.jsx as text, so run it if Game.jsx changed): once, detached and alone.

## 6. Report

Under 40 lines:
- the derived `A0` and `P` per car, and the measured 0-100 and top `[M]`;
- the view ahead and the meets a minute at each top `[M]`, and any camera or window change;
- the lines added and revised;
- the sabotages.

**Renders** in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what each shows.
- `s25-choice.png`: the car choice.
- `s25-sports.png`: the Sports car at its top speed in Endless.

Commit in the worktree. Do not push.

## Addendum, 4 December 2026 (planner): FIVE cars

Five cars [invented, for Jay], replacing the three: Economy 14 s / 150 km/h, Sedan 9 / 190, Tuner 6.5 / 230, Sports 4.5 / 280, Hyper 2.8 / 340. The drive model and the sim change are unchanged; today best is still the Sedan. Section 4 is judged at the Hyper top (340 km/h, 94 m/s). The order line is Economy < Sedan < Tuner < Sports < Hyper in 0-100 and top; sabotage (a) halves the Hyper P. The choice shows five buttons of 44 px or more in a column that fits a 360 px phone. Grip, brakes, steering and size stay as today for all five; handling differences are the next slice.

## REVIEW OUTCOME (planner, 4 December)

**Accepted after three review rounds.** Merged as 6115e66.
- **Checks on the merged tree, each run alone:**
  - verify-wheel, verify-highway, verify-three, verify-screens, verify-core: all passed;
  - verify-rounds ALL PASSED, 740 ok `[M]`;
  - the build passed;
  - verify-endless passed in the worktree at 6eb5d30 (74 ok).
- **Round 1 was refused:** the stated 0-100 times were unreachable under the sim's drag, about 9x a real car's.
  - Fixed with an opt-in `input.drag`. Each car now meets its stated 0-100 and top `[M]`.
  - `tref` is gone.
- **The swimmer line:** ruled in GAME.md. The full runs drive the reference car, and section 11 covers the five.

**For Jay:**
- **A faster car does not meet more traffic** `[M, 90% of top, wave 1]`: met within 30 m per minute is Economy 15.8, Sedan 16.3, Tuner 16.3, Sports 13.5, Hyper 11.0. The cars a wave holds are the limit.
- **The Endless camera widens with speed** to at least 2.5 s of road ahead, and new cars are placed beyond that wider sight.
- **The five cars, their grip, brakes and size** are `[invented]`: grip, brakes and size are today's car's for all five.

**Thin spots:**
- The stop and follow marks on the throttle are in today's car's slider coordinates, so they are approximate for fast cars.
- `s25-choice.png` shows the round-1 times. The code shows the stated ones.
- There is no render of the Hyper at speed.
