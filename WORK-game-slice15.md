# WORK: game slice 15, three levels and variety (spec, 2 December 2026)

**Read [GAME.md](GAME.md) first**, especially "Rules that hold for every change". Read WORK-game-slice14.md and its review sections; this slice draws on every round type built so far (TYPES, SIGNAL_TYPES, MERGE_TYPES).

**Jay:** "More variety, most of the intersections look exactly the same and play very simple. Maybe build out the 3 levels of difficulty for what we have, show we can keep things interesting."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. Every knob below already exists in the sim or the map format. If one does not, STOP, say which, and build the rest.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No new round TYPES: a level makes the existing decisions harder and different, it does not invent new ones.

## 1. Difficulty is MEASURED, never labelled (GAME.md rule 1)

A round is a map variant, a seed and a car count. Its difficulty is read from the run itself, at the freeze and during the wait, by one function, `difficultyOf(rs)` in `src/game/difficulty.js`. Every weight is `[invented, for Jay]`. It counts:
- **streams:** how many road users are RELEVANT at the freeze (the decision frame's own set, `decisionFrame`);
- **hidden:** how many of them a truck or parked car hides from the player's eye (`sim/sight.js`, the sim's own sight call);
- **window:** how short the opening the oracle takes is (a shorter opening is harder);
- **closing:** the closing speed of the entitled car the oracle goes ahead of, i.e. how fast the gap shrinks;
- **people:** pedestrians at or approaching a crosswalk on the player's path at the freeze.

A level is a BAND of that number: Easy, Medium and Hard, with the bands' edges `[invented]`. A round belongs to the level its measured difficulty falls in, whatever knobs made it.

## 2. The knobs that move a round between bands (all existing)

For each round type, a level draws its rounds from map variants and world settings that push the measured difficulty up. The knobs, all from the existing sim and format:
- **car count** (already per type);
- **road kind and posted speed** (residential, collector or arterial: faster closing);
- **lanes** (one or two each way: more streams);
- **trucks' share** (hide what is behind them);
- **parked cars** where the map has districts or curb parking;
- **a crosswalk with people** on the player's path (`sim/peds.js`, as the hazard rounds do);
- **the traffic's skill dial** (`world.skill`, `sim/skill.js`: worse drivers roll stops and take tight gaps).

The knob values per level are `[invented]`. The BAND decides membership: a Hard-knob round that measures Easy plays as Easy or is not kept.

## 3. Variety you can see

Each variant must LOOK different, from the map format alone:
- **the angle between the roads:** a crossroads at 70 to 110 degrees, never always 90 `[invented range]`;
- **road kind:** width, lane count and markings follow it;
- **buildings along the frontages** (`fillLots` or the format's buildings): a residential corner with houses, an arterial corner with larger lots;
- **crosswalks and sidewalks** where the variant has people;
- **a T** where the type allows it (the two-way stop types).

A set never shows the same variant twice in a row. Report how many distinct variants each type has `[M]`.

## 4. Pools per type per level

- `tools/measure/round-seeds.mjs` searches each type × level × variant with the oracle's existing criteria, then keeps a seed only if `difficultyOf` puts it in that level's band.
- First 30 kept per pool, the floor of 5 as everywhere.
- A pool short of 5 is not drawn, and a `POOL_REPORTS` entry says so.
- Report a table: type × level, with now and wait counts `[M]`.

## 5. The player picks the level

- The title screen offers **EASY, MEDIUM, HARD** (44 px or more). The choice is remembered through `src/storage.js`.
- A set at a level is the same six-slot shape (four plain, signal, merge), each drawn from that level's pools.
- The result card names the level.

## 6. Checks: verify-rounds section 27

Each negative line has its case-arose line.
1. **`difficultyOf` is monotone in each input on stated inputs.** One more hidden car, a shorter window or a faster closing never lowers it.
2. **The bands hold:** every pooled seed's measured difficulty lies in its level's band. The median rises Easy < Medium < Hard for every type with all three `[M]`.
3. **Harder is harder for a player, not only by label:**
   - over each level's pools, the EAGER policy (go at once) is faulted at least as often at Hard as at Easy, and more often overall `[M]`;
   - the oracle is never marked at any level.
4. **Variety:**
   - every type has at least 3 visibly different variants across the levels (angle, kind, lanes or buildings) `[M]`;
   - over 80 sets at each level, no variant appears twice in a row.
5. **The level choice:** drawn sets at each level take every round from that level's pools; the choice survives a reload through storage.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) `difficultyOf` returns a constant: 27.1 and 27.2 must fire;
- (b) Hard draws from Easy's pools: 27.3 must fire.

Name the lines that fired.

## 7. Report

Under 40 lines:
- the difficulty measure and its weights;
- the knob values per level;
- the type × level table `[M]`;
- the variants per type;
- the sabotages;
- any knob that did not exist;
- anything left unrun.

Look at each type once at Hard in a render, and say what it shows.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 2 December)

**Accepted as built**, on base 6f07558 (no rebase needed).
- Reviewer's own run on the final tree: verify-rounds ALL PASSED, 726 ok `[M]`; `npx vite build` OK; verify-screens OK.
- Nothing changed under src/sim, src/core, src/iso or src/map. `round.js` gains one record, `closeAtGo`, read by nothing in the round.
- The reviewer looked at six of the executor's Hard renders: tilted cross roads, corner buildings, arterials and the yield slip road draw without overlap.

**Known thin spots, for Jay's first look:**
- **Hidden cars and people barely enter the measure** (each above 0 in 2 of 150 sampled runs `[M]`). The levels are mostly streams, the opening's length and the closing speed.
- **Easy is mostly "go at once":** a one-car wait already measures 1.0.
- **Several cells are under the floor** and not drawn at that level: two-way-left at Medium and Hard `now`, yield-merge at Medium and Hard `now`, accel-merge at Hard `now`, and others in the executor's table.
- **The level buttons are checked by source text only;** Jay is asked to look on his phone.
