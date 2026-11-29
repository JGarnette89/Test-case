# WORK: game slice 12, a complex intersection (spec, 29 November 2026)

**Read [GAME.md](GAME.md) first.** Read WORK-game-slice11.md and its REVIEW OUTCOME: this slice reuses that machinery. **JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**Jay:** "I want to see this with complex intersections and merges." This slice is the complex intersection; the merge is the next slice.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, stop and report it.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.

## 1. The map

`arterialSignal` in `src/game/rounds.js`:
- a signalised crossroads of two ARTERIALS, two lanes each way;
- a LEFT-TURN BAY on every approach (`src/map/bays.js`);
- a PROTECTED-LEFT ARROW on the player's approach. Use the format's own way to ask for one; slice 10 draws its lens.

## 2. Three round types, in `SIGNAL_TYPES`

1. **`arterial-left`.** Left from the bay on a plain green, across TWO oncoming lanes, frozen in the box at the waiting point (slice 11's `waitIn: "box"`, `boxPointOf`, `wayOpenInBox`). The `wait` pool's seeds are where a car in the near oncoming lane hides the far lane; record how many `[M]`.
2. **`arterial-arrow`.** Left from the bay, arriving on a red with the arrow to come, frozen at the line.
   - While the arrow is lit, the right answer is GO at once, and waiting is undue delay. After the arrow, it becomes a plain green (yield).
   - Use the pool criteria as they are: whatever the oracle (the sim's own `openTo`) does on an arrow.
3. **`arterial-right`.** Right on red from the curb lane across two lanes of cross traffic, frozen at the line (as slice 11's `signal-right`).

Write the briefs and say-lines in the existing style. The HUD light shows the ARROW when it is lit: a green arrow lens beside the three lenses, from `movementLight`'s own reading.

## 3. The set

A set's signal round (round 5) draws from all five signal types, by its existing stream. A type with a pool under 5 is not drawn.

## 4. Checks: verify-rounds section 24

Each negative line has its case-arose line.
1. The map loads with bays and an arrow on the player's approach.
2. Each type's pools are at least 5 each, unless its REPORT says otherwise. Do not lower a floor.
3. The freezes:
   - `arterial-left`: in the box, at rest, on a plain green;
   - `arterial-arrow`: at the line, the light red or the arrow;
   - `arterial-right`: at the line, the stop counted, on a red.
4. The oracle passes every pooled seed with 3 stars and no fault. The no-clipping footprint check (23.7) passes over these types too.
5. On `arterial-arrow`, at least one seed where the arrow lights during the hold. A player who holds through the whole arrow is marked undue delay, or the report says what the sim's detectors do instead.
6. The HUD shows the arrow exactly when `movementLight` gives it.

**One sabotage:** the HUD never showing the arrow. Restore it byte-identical, with the SHA-1, and say which line fired.

## 5. Done

- `npx vite build`, `node tools/verify-rounds.mjs` alone, and `node tools/verify-screens.mjs`.
- One screenshot of each type at the freeze, in `tools/scratch/slice12/`, looked at.
- Commit in your worktree, runner records reverted. Do not push.
- Report: the pools, the freezes, what the arrow round does, the sabotage, and departures, plainly.
