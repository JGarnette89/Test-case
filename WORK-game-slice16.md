# WORK: game slice 16, the 3D look (spec, 2 December 2026)

**Read [GAME.md](GAME.md) first**, especially "Rules that hold for every change", and CLAUDE.md's Conventions (no React state from a frame loop; phone over plain HTTP).

**Jay**, on the 3D sketch (scratchpad `redcity/index.html`, published as "Red City Streets"): "That live preview looks great, let's start there and improve from there." He was offered route 1 (a real-time 3D renderer beside today's 2D one) and route 2 (bundled model files) and told both needed his OK. **His words approve route 1, so adding `three` is approved. Model files are NOT yet approved: build every mesh in code, as the sketch does.**

The sketch is the visual target, and its code is yours to reuse: `/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/redcity/index.html`. It covers the asphalt, concrete and grass textures, curbs as extruded slabs, the paint, the cars, the truck, the mast arms with blades, the trees, the dusk light and the shadows.

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/` or `src/map/`.
- `src/iso/` is read, never edited: the 2D renderer stays as it is, and it is the fallback.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No model or image files. No network call at runtime: `three` is bundled by vite from npm, at an exact pinned version.

## 0. Phase 0: the camera must be today's camera (do this first)

`src/iso/project.js` is a pure orthographic projection: `px = (x - y) k`, `py = ((x + y) g - z h) k`, with the view rotated by `rot`. So an orthographic Three camera can reproduce it exactly.
- Derive the camera from `projector` and the rotation, without fitting it.
- **If any world point lands more than 1 px from where `projector` puts it,** stop and report. Everything that is still drawn in 2D over the 3D canvas depends on this: the ghosts, the reasoning overlay, the skid marks, the ball and arrow, the edge badges.
- Mind the axes: the sim uses x east, y south, z up, so Three's (x, y, z) is the sim's (x, z, y).

## 1. The renderer: `src/game/three/`

- **One module builds the static world from the scene `gameScene` returns:**
  - road ribbons and junction surfaces from the scene's own geometry;
  - lane lines, stop lines and crosswalks where the 2D game look draws them;
  - sidewalks raised 0.15 m with a curb face;
  - lawns, buildings (`props`), trees;
  - signals on mast arms where `gamelook.js armItems` puts them (same heads, positions and heights), and the other signs.
  - Read what the 2D look draws, and draw the same things in the same places. **Nothing is invented that the map does not hold**, except grass and trees on ground the map leaves empty.
- **One update per frame** places every actor from the poses the 2D path already uses:
  - cars, trucks and buses as code-built meshes, sized from `VEHICLES` in sim/traffic.js;
  - people;
  - signal lenses lit from `world.lights`, the way the 2D look reads them.
- **The light** is the sketch's dusk: low warm sun, shadows on, lit windows, headlights. Time of day is not a control this slice.
- **The player's car** keeps the game's marking (ball and arrow, or the 2D overlay); the sketch's ring may replace a badge only if GAME.md's player-marking rule allows it. Say which.

## 2. In the game

- **`Game.jsx` stacks a WebGL canvas under the existing 2D canvas.** In 3D mode `drawFrame` is skipped and every overlay Game.jsx draws after it is drawn as now, on the transparent 2D canvas, with the same projector.
- **The title screen gets `Look: 3D / Classic`** (44 px or more), stored through `src/storage.js`, default 3D.
- If WebGL is unavailable, the game uses Classic and says so in one line on the title screen.
- No React state is written from the frame loop.
- The replay and "See why" draw in 3D too.

## 3. Checks: `tools/verify-three.mjs`, headless, no WebGL needed

Build the scene graph without a renderer. Each negative line has its case-arose line.
1. **The camera:** across every round map, at every `rot` the game uses, a grid of world points at z 0 and z 6 projects within 1 px of `projector` `[M, the worst error]`.
2. **The world:** the signal heads are the count and positions the 2D look's own check states (tools/lib/game-look-check.mjs), within 5 cm. Every road ribbon and junction of the map has its mesh.
3. **The actors:** for 3 rounds of each type, run to the freeze. Every vehicle and person in the world has exactly one mesh, at its pose within 1 cm and its heading within 0.5 degrees.
4. **Lights:** at 20 sampled ticks, the lit lens of each head is the light the 2D look would light.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) the camera turned 1 degree: line 1 must fire;
- (b) the update skips the last actor: line 3 must fire.

Name the lines that fired. verify-screens and verify-core must still pass (`three` must not throw on import under SSR). Run verify-rounds only if a `src/game/` file other than Game.jsx and `three/` changed.

## 4. Report

Under 40 lines:
- the phase 0 answer, with the worst projection error;
- what is drawn in 3D and what stays 2D;
- bundle size before and after, gzipped `[M]`;
- frame time on this machine at a round's busiest frame, if a WebGL context can be had headless, and say if it cannot;
- the sabotages;
- anything the 2D look draws that 3D does not yet.

Render each round type once in 3D at its freeze if a headless WebGL context is available, and say what it shows. If one is not available, say so and do not work around it.

Commit in the worktree. Do not push.
