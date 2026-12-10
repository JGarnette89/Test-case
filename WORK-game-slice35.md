# Slice 35: lights, signals and the horn's answer (9 December 2026)

## 1. Why

**Jay, 9 December (NOTES-jay-2026-12-09.md):** "I'd like to see the nighttime lighting done, with projected beams lighting up the road ahead and taillights appearing brighter instead of looking like DRLs. Turn signals should be more obvious as well, and feedback when you've honked at a driver and they've noticed you and are beginning to move over."

**Ordered by Jay, 9 December:** this slice comes after slice 33 and before the truck (slice 34).

**What is true today:**
- **Beams in the low cam:** the headlight beams are painted by the 2D overlay (`beam.js drawBeams`). In the low cam (slice 30, now the default) the overlay is skipped (`HighwayRun.js`, the comment above `runHighwayDrive`), so a low-cam night has NO beams on the road at all.
- **Tail lamps:** they sit at emissive 0.25 when not braking (`three/actors.js TAIL_OFF`), which reads as a dim daytime-running lamp, and 2.6 when braking.
- **Indicators:** small amber boxes (0.07 x 0.12 x 0.2 m) at the corners, with no glow.
- **The horn:** the sim already decides who noticed and who is moving over:
  - noticed: `courtesy.js hornWanted`, true once `world.t >= hornAt + their registration delay`;
  - moving over: the driver's `lc` with `horn: true`, from lanechange.js.
  - Nothing on screen shows either.

## 2. What to build (drawing only: nothing in src/sim, core or map changes; the sim is identical)

**1. Beams on the road, in 3D, in both cameras.**
- **Where:** a beam mesh lying on the road surface in the three.js scene (in src/game/three/), additive, as the lamp pools are (three/lamps.js: NO three.js light, the phone cannot afford one).
- **Shape:** keep the beam's shape and its shadows by building the mesh from `beam.js`'s own `beamsOf` and `litPolygon`. That keeps one implementation of the beam; a second shape would be two implementations of one quantity (CLAUDE.md item 2).
- **Brightness [invented, for Jay]:**
  - brightest just ahead of the lamps, falling off with distance to nothing at the reach;
  - brighter on the centre line than at the edges, so it reads as two lamps' throw and not a flat wedge;
  - scaled by `BEAM_STRENGTH` (night 1, dusk 0.5, day none).
- **In the top-down 3D look:** replace the 2D overlay's beams with the 3D mesh, so the two cameras show the same light. The plain 2D look keeps the overlay.
- **Cost on the phone:** build only for vehicles within the camera's reach, and reuse buffers. Report the median and 90th percentile frame time at 60 cars, night, low cam, on the desk, with and without the beams [M].

**2. Lamps that read as lamps.**
- **Head lamps:** a glow sprite (textures.js `glow`) at each, facing the camera, at night and dusk; none by day.
- **Tail lamps at night and dusk:** lit as running lamps, clearly red, with a small glow sprite each. Braking is clearly brighter and bigger than running.
  - By day, running tails stay unlit as now, and braking stays as now.
  - The emissive and sprite sizes are [invented, for Jay]. Say what you chose.
- **A faint red pool on the road behind a braking vehicle** at night [invented, for Jay]; drop it if the cost is not small.

**3. Indicators that cannot be missed,** day and night, both cameras:
- a larger amber lamp;
- an amber glow sprite that pulses with the blink;
- the blink at the same 1.5 Hz phase it has now (the stagger by `a.n` is kept, so the traffic does not blink in unison).
- **On screen:** the lit indicator spans at least 6 px on a 412 x 915 phone at 2x in the usual camera at Endless's widest zoom, and at least 10 px at 30 m in the low cam [invented, for Jay]. Measure both [M].
- The player's own car's indicators are drawn the same way.

**4. The horn's answer** (Endless):
- **Noticed:** over each honked car that has noticed (`hornWanted` true), a small white "!" badge.
- **Moving over:** while that driver's lane change made for the horn is under way (`lc.horn`), an amber arrow in the direction they are moving, in place of the "!".
- **When it shows:** for the noticed window only. It disappears when the change completes, or when the want lapses with no change.
- **Never over a car that was not honked,** or that has not noticed yet. The cue must be TRUE (DECISIONS 10.52): read the sim's own `hornWanted` and `lc.horn`, and never recompute them.
- **Both cameras:** a sprite above the car in 3D (the low cam and the 3D top-down); the badge in the 2D look's overlay.

## 3. Checks (`tools/lib/slice35-check.mjs` + `slice35-run.mjs`, as a verify-three section, or verify-endless's where it reads a run)

Expectations are stated literally and every number marked. Each negative line has its case-arose line directly above it.

1. **Beams in the low cam at night:**
   - the scene holds a beam mesh for the player's car and for each vehicle in reach;
   - its vertices lie on the road (within 0.1 m of the surface) and inside that vehicle's `litPolygon`;
   - no beam is drawn by day; dusk's is half of night's.
   - **Shadows:** a car placed in another's beam leaves the road behind it unlit. The case arose: that car is inside the beam's reach.
2. **Lamps:**
   - at night every vehicle's tail glow is visible, and a braking one's is brighter than a running one's;
   - by day a running tail has no glow.
   - Head glows show at night and dusk, never by day.
3. **Indicators:**
   - a blinking car's amber sprite is on and off at the stated phase;
   - on-screen size measured against the stated pixel floors, in both cameras [M];
   - a non-blinking car's are off.
4. **Horn cue,** over a real Endless run with honks (seeds 1 to 3):
   - **Case arose:** a honked driver noticed, and one moved over.
   - The "!" appears only on actors with `hornWanted` true.
   - The arrow appears only with `lc.horn`, pointing the way `lc` goes.
   - Neither appears on any other actor on any tick.
5. **Untouched:** the sim's fingerprint for `car: null` and a car run unchanged (slice31-fp); verify-three's existing sections pass.

**Sabotage each new line**, restore by SHA-1, and record in a table which lines fired:
- beams drawn by day;
- the beam clipped by nothing (litPolygon skipped);
- the cue shown at the honk, not at noticing;
- the arrow on any `lc`, not only `lc.horn`;
- tails at the old 0.25.

**Renders** (scratchpad of your worktree, `tools/scratch/s35-*.png`, 412x915 at 2x): night low cam with traffic braking and signalling; night top-down 3D; dusk low cam; a honk with a "!" and then an arrow. These go to Jay.

## 4. Gates

- `node tools/check.mjs` on the final tree (the derived set), long checks detached: `nohup setsid bash -c "... > LOG 2>&1; echo EXIT \$? >> LOG" &`
- Never use foreground sleep.
- If Game.jsx, HighwayRun.js or the shared three files change (they will), run verify-rounds ALONE and detached afterwards (`node tools/verify-rounds.mjs`, about 35 minutes). The rounds use the 3D look too.
- `npx vite build`.

## 5. Report (under 40 lines)

- What was built, with file:line.
- The numbers chosen.
- The frame times.
- Every check line's number.
- The sabotage table.
- The gates, with their EXIT lines.
- The renders' paths.
- Anything unforeseen.

Commit in the worktree. Do not push.

---

## REVIEW OUTCOME (10 December)

Built at 8dbe27a and merged into ccr-081f10dc-z03vzj as 16012a1.

**Reruns on the merged tree**, which also holds the specs written after the build's base:
- `node tools/check.mjs verify-endless verify-three verify-screens verify-core`: 4 of 4 passed, wall 1027 s, EXIT 0 [M].
- `node tools/verify-rounds.mjs`, run alone: ALL PASSED, EXIT 0 [M].

**Sabotage spot-check:** the arrow allowed on any lane change (`a.lc && changing`, without `.horn`).
- The same three lines fired as in the executor's table: a never-honked car had 11273 arrows; there were 862 arrows without `lc.horn`; the arrow pointed the wrong way on 622 of 1902 frames [M, slice35-run, 50 s].
- The file was restored by SHA-1.

**Renders read:**
- At night in the low cam, the beams lie on the road, other cars' tails are lit, and the turn signal glows.
- The honk arrow sits over the car moving left and points left.

**For Jay** (numbers marked [invented, for Jay]):
- The player's own beam is a nearly solid pale band at PEAK 0.5, and may want dimming.
- The indicator glow is large, possibly larger than he wants.
- Frame time on a phone is not measured. On the desk's software renderer it was the same with and without the beams (133 ms, within noise).
