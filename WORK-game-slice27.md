# WORK: game slice 27, the horn that clears the road, traffic held up at speed, and dusk (spec, 8 December 2026)

**Read first:**
- [GAME.md](GAME.md);
- WORK-game-slice26.md, WORK-game-slice25.md and WORK-game-slice24.md, with their review outcomes;
- "JAY'S ANSWERS (8 December)" in SCOPE-endless-vehicles.md.

**Jay (8 December):**
- "traffic gets thicker and thicker. We need to find a way to allow the user to clear up the road (power up? Horn working a few times a minute?)"
- "Add a Dusk light level, so users get one of 3 each time."
- "go ahead with the horn, traffic and dusk".

**Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- **The sim change allowed is section 1's,** and it is opt-in on a world flag. With the flag absent the world is identical, tick for tick.
- Nothing else under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.
- **The rounds, the highway drive and the merge round are unchanged in behaviour.** They get dusk as a draw, like everything else.
- **The horn never deletes, teleports or forces a car.** A honk is a request that the driver ahead decides on, by rules the sim already has.

## 1. The horn that clears the road (Endless)

**The game side `[invented, for Jay]`:**
- **A HORN button in Endless,** 44 px or more, placed where it covers neither the signal buttons, the steering hint nor the slider. It shows its charges.
- **3 charges, one back every 20 s,** to a maximum of 3.
- **A honk spends a charge** and is aimed at the car directly ahead in the player's lane, within 80 m.
  - With no such car the honk still sounds and is drawn, but no charge is spent.
- **The honk is drawn** with the horn badge the sim's horns already have (verify-greens), aimed at its target.

**The sim side, opt-in on `world.hornYield` (absent means today's world exactly):**
- **The honked driver notices the horn** after their own registration delay, the observation axis as everywhere else.
- **Whether they respond is the courtesy rule** (`src/sim/courtesy.js` `courteous(d)`): the same drivers who offer a signalling player a gap. There is one rule for who makes way; do not write a second. A driver who is not courteous ignores the horn.
- **A courteous driver who has noticed wants out of the player's lane** for `COURTESY_FOR` (4 s): to the right if there is a lane there, else to the left.
- **They change only by `laneStep`'s own gap acceptance** (`gapFor`, their own caution and checks). If no gap they accept comes in those 4 s, the want lapses and they stay.
- **A driver mid-change, or in the last lane with nowhere to go, ignores it.**
- **Find how the player's horn reaches the traffic today** (`src/sim/drive.js`, verify-greens) and build on that path. Do not add a second horn.

## 2. Traffic held up at speed (Endless)

Slice 26 measured cars met within 30 m a minute, at 90% of top `[M]`: the Hatch and the Fastback 16.3, the Longtail at 333 km/h 10.8.
- **The cause to confirm first `[M]`:** new cars are placed between the game camera's sight (335 m) and the end of the window (`WINDOW_AHEAD`, 500 m). At 100 m/s that band is crossed in under two seconds.
- **Hold the meets up at speed, within `src/game/` only,** using the levers that are already the world's own: `shapeAhead`, `target` and `spawnSide`.
  - For example, a window ahead that grows with the player's speed, and a target that grows with the window.
  - Stay under the cap (60): it is the phone's budget.
- **The goal `[invented, for Jay]`:** at wave 1, at 90% of each speed car's top, the meets a minute are no lower than the Fastback's at its own 90%. They also still rise from wave 1 to wave 5 for the Fastback ("thicker and thicker").
- **If the cap cannot meet the goal** for the Longtail, report the numbers. Do not raise the cap.
- **Placement stays out of sight** at every car's top: the existing placement lines, run with the Longtail.

## 3. Dusk

- **`timeOf(seed)` returns "day", "dusk" or "night",** a third each `[invented, for Jay]`, from the same unit draw.
  - Rename `P_NIGHT` to two thresholds, 1/3 and 2/3.
  - Every screen that reads `timeOf` handles all three: rounds, highway, merge and Endless, in both looks.
- **Dusk in the 3D look:** a low, warm, orange-pink sun with long shadows; a sky between day's and night's; street lamps on and windows lit.
  - The shadow must still touch the car: slice 24's unleaned copy, and its line.
- **Dusk in Classic:** a lighter warm multiply layer than night's.
- **Beams at dusk:** every vehicle's, as at night, at a lower strength `[invented, for Jay: 0.5 of night's]`. They are still clipped by the footprints, with nothing read from the verdict or relevance (slice 24's rules).
- **The view cone's fog** still reads at dusk: darker than the dusk ground.

## 4. Checks

Each negative line has its case-arose line.

**The horn, in a new section of verify-endless, or in verify-greens where the horn's path lives:**
1. **A world with `hornYield` absent is identical,** tick for tick, to today's world on the same seed.
2. **Controlled comparison over seeds:** the same moment, honk versus no honk, at a courteous driver ahead in the player's lane.
   - The share who have left the lane within 4 s is clearly higher with the honk `[M]`.
   - Case arose: at least 20 honks at courteous drivers.
3. **Discourteous drivers:** the share who leave within 4 s is the same with and without a honk.
   - Case arose: at least 20 honks at discourteous drivers.
4. **Nothing forced:**
   - no horn-caused change makes contact over the runs (case arose: at least 20 horn-caused changes);
   - every horn-caused change passed `gapFor` (source and a run).
5. **The charges:**
   - 3 to start;
   - one spent per honk at a target, none with no target;
   - one back each 20 s, never above 3.

**The traffic:**
- **6. Meets a minute** at 90% of each speed car's top, wave 1, against the Fastback's `[M]`, printed for all five. Also wave 1 against wave 5 for the Fastback.
- **7. Placement stays out of sight** with the Longtail at its top.

**Dusk, revising slice 24's lines in `tools/lib/slice24-check.mjs` (name each):**
- **8. The draw:** over 1000 seeds each of day, dusk and night is within 0.30 to 0.37, and the draw is deterministic.
- **9. Beams:**
  - no beams by day, every vehicle's at dusk and at night;
  - dusk's strength is half of night's;
  - no tell: relevant and irrelevant cars match at dusk, as at night.
- **10. The sim is identical** by day, dusk and night at 20 sampled ticks.
- **11. The 3D shadow** touches the car at dusk `[M]`.

**Three sabotages, each restored byte-identical by SHA-1:**
- (a) the horn's response ignores `courteous`, so everybody yields: line 3 must fire;
- (b) a horn-caused change skips `gapFor`: line 4 must fire;
- (c) dusk's beams drawn only on moving cars: line 9 must fire.

Name the lines that fired.

**Run:**
- `node tools/check.mjs` (the derived set for the change);
- verify-endless, verify-greens, verify-highway, verify-three, verify-screens, verify-core and the build;
- verify-rounds once, detached and alone (the rounds draw the light):
  `nohup setsid bash -c "node tools/verify-rounds.mjs > LOG 2>&1; echo EXIT \$? >> LOG" &`
- **If `traffic.js`, `crossing.js` or `lanechange.js` changes,** also run `node tools/check.mjs --all`, detached, and say which checks ran.

## 5. Report

Under 40 lines:
- the horn's comparison: honked versus not, courteous and not `[M]`;
- the meets a minute per car before and after, and the mechanism;
- dusk;
- the lines added and revised;
- the sabotages.

**Renders** in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what each shows.
- `s27-horn.png`: Endless with the horn button and its charges, and a honk drawn at the car ahead.
- `s27-dusk-3d.png` and `s27-dusk-classic.png`: an intersection round at dusk.
- `s27-endless-dusk.png`: Endless at dusk.

Commit in the worktree. Do not push.

---

## REVIEW OUTCOME (8 December): ACCEPTED, merged as a327e36

**Gates.**
- The executor ran `check.mjs` over the other 80 checks: 77 ok. verify-spawnsort and verify-shaping hit the 1200 s cap under a three-way load, then passed when run alone. verify-rounds passed when run alone, and so did vite build.
- I reran these myself, each run alone:
  - verify-endless: all passed, 129 ok.
  - verify-greens: all passed.
  - verify-preroll: fails, and that failure is not this slice's. See below.

**verify-preroll is red, and that predates this slice.** "test-highway-gen: 8 seeds with a 15 s pre-roll, 1 with a crash, the player hit in 0". I reran it at 948e1b0, whose src is the same as 3136540. It fails with exactly the same line, so it is not slice 27's. It is a traffic crash in the pre-roll of one generated highway seed. I have not chased it, and it is open.

**The sim change is opt-in and goes only through `attempt`.**
- `world.hornYield` is absent everywhere except Endless. With it absent, the world matches the pre-change hashes on 3 seeds.
- `hornWanted` reuses `courteous` and the observation axis's registration delay. Both horn branches call `attempt`, so gapFor judges every change. Sabotages (a) and (b) fired on the intended lines.
- One choice to note: if the right lane exists but `attempt` refuses it, the driver does not try the left. The spec said "right if possible, else left", and "possible" was read as "a lane exists". I accept that reading.

**The finding for Jay: the horn is honest, and weak.**
- Within 4 s of a honk, 17% of courteous drivers leave the lane, against 4% without one. [M]
- Discourteous drivers are unmoved: 10% either way. [M]
- So on a given honk the car ahead usually stays put.
- If Jay finds it does too little, the levers are his to choose, and none is built:
  - who responds (anyone who noticed, not only the courteous);
  - how long the want lasts (4 s now);
  - letting a honked driver accept a tighter gap.

**The traffic-at-speed fix was in the instrument.** `endless-drive.mjs` clamped ground speed to 33 m/s, so slice 26's meets-a-minute figures were wrong and are marked as such. With the clamp removed, meets a minute at 90% of top speed:

| Car | Meets a minute [M] |
|---|---|
| Hatch | 35.5 |
| Fastback | 57.3 |
| Winged Hatch | 75.0 |
| GT | 88.3 |
| Longtail | 91.3 |

The Fastback rises from 57.3 at wave 1 to 71.5 at wave 5. No src change was needed.

**Process.**
- The executor disclosed seven post-hoc changes to its own new lines. I read each one, and none loosens a bar in the claim's favour: two swap the instrument for gapFor's own verdict, and one swaps a raw bar for a paired 2-standard-error test.
- The executor's sabotage (c) was cruder than intended: it skipped every vehicle, not only the parked ones. It still fired on line 9, for the intended reason.
- I amended the commit's attribution trailer before merging.
