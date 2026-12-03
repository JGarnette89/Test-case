# WORK: game slice 18, the 3D world around the road (spec, 2 December 2026)

**Read [GAME.md](GAME.md) first**, and WORK-game-slice16.md with its review outcome. The visual target is still the "Red City Streets" sketch: `/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/redcity/index.html`.

**Jay, after playing the 3D look:** "Feels smooth, no hitches, 16 tabs" `[M, Jay's Pixel 7 Pro, 2 December]`. "I'd say the empty surroundings is most distracting, followed by the user car heading towards a ending road after turning followed by every car appearing pale whitish."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf`, `round.js`'s scoring, or `tools/lib/good-driver.mjs`. A parallel slice (17) owns scoring and the 2D overlay.
- No model or image files.
- **Everything here is DRAWING ONLY: the sim's world is identical tick for tick with and without it.** Check that once.

Work in Jay's order.

## 1. The surroundings, filled

Every round map, base or level variant, gets deterministic scenery seeded by the map, drawn in 3D only:
- **frontage:** houses along residential and collector roads, larger lots and shops along arterials, set back from the sidewalk;
- **green:** lawns with trees, hedges and fences, driveways where a house fronts the road;
- **corners:** a shop or a parking lot at some corners of a crossroads;
- **the sketch's quality:** gabled roofs, lit windows, awnings, signs.

**The rule it must keep: scenery never hides a road user the player needs.**
- Height near the road is capped.
- **Checked:** at every round freeze, and every 0.5 s of the oracle's run, no relevant road user (`relevantIds`) or player is more than 20% covered on screen by scenery `[invented, for Jay]`. Measure it by casting along the view direction through points of each body.
- Report the worst `[M]`.

## 2. No road ends in view

After a turn the player's car drives toward where the map's road stops. Every road end at the map's edge continues as drawn road, with its scenery, far enough that no camera the round reaches can see an end. Fog or distance closes the far horizon.
- **Checked:** at every frame of the oracle's run (0.1 s steps) on every round type, no map-edge road end lands inside the view without its continuation covering it `[M, count]`.

## 3. Cars with their own colours

Find why most cars come out near-white:
- the sim's palette;
- `actorsOf`'s colours (the player is `#f4f4f2`);
- or the 3D materials.

Give traffic a varied palette in 3D, in the sketch's range: deep red, navy, forest, cream, silver, mustard, brown, sky blue, black.
- If the 2D look mutes cars on purpose (the decision framing), say so. Keep that meaning in 3D by a means other than whiteness.
- **The player's car must stay the most distinct car on screen.** Say how.

## 4. Checks: verify-three grows section 5

Each negative line has its case-arose line.
1. The scenery is deterministic per map. The sim is identical with it on and off: same actors, same poses at 20 sampled ticks.
2. The occlusion line from section 1, with its worst case.
3. The road-end line from section 2.
4. **The palette:** at least 6 distinct colours among traffic at a busy freeze. The player's colour is not in the traffic palette.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the height cap removed, with a tall building at a corner: 5.2 must fire;
- (b) the continuation dropped: 5.3 must fire.

Name the lines that fired.

## 5. Report

Under 40 lines:
- what scenery is placed, and the rule it follows;
- the worst occlusion `[M]`;
- the road ends `[M]`;
- why the cars were pale;
- bundle size `[M]`;
- frame time at the busiest freeze on this machine, before and after `[M]`;
- the sabotages.

Render four round freezes (a four-way stop, a two-way left, a signalled arterial, and the yield merge) at the game's camera, and look at them. Say what they show.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 3 December)

**Accepted, merged with slice 17.**
- The reviewer's runs: verify-three all passed, verify-core OK, verify-screens OK, build OK.
- In the four renders: houses, lawns, driveways and lots line the roads, traffic is multi-coloured, and the roads run on.

**For Jay:**
- **Rivals' own colours are not used in 3D.** Brenda's pale pink is replaced by the palette.
- **The player is the only near-white car.**
- **Software-GL frame time rose 67 -> 87 ms on this machine `[M]`.** The phone's reading is Jay's.
