# WORK: game slice 30, a low chase camera with a horizon, as a test (spec, 8 December 2026)

**Read first:**
- [GAME.md](GAME.md);
- WORK-game-slice16.md (the 3D look), WORK-game-slice22.md (Endless) and WORK-game-slices 25-29, with their review outcomes. **Build on the branch tip after slice 29 is merged.**
- `src/game/three/view.js` and `stage.js`.

**Jay (8 December):** "how low of a chase cam can we get? Low enough to show a horizon even?" He then asked for this test: "yes, queue the low cam test after side-stepping".

**It is a TEST, to find out whether it is fun and whether the phone can draw it.** Build the smallest thing that answers both.

**Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass.
- **The low camera is Endless only, and 3D only.** Every other screen, and Endless in its usual camera, is drawn exactly as today.

## 1. The camera `[invented, for Jay]`

- **A "Low cam" switch** on the Endless car choice, kept through `src/settings.js` or `src/storage.js`, off by default. With it on, Endless runs in the 3D look whatever the look setting says.
- **A perspective camera** (three's `PerspectiveCamera`), with a vertical field of view of 60 degrees.
  - It sits 2.5 m up and 7 m behind the car, follows the car's heading eased as the chase camera is now, and looks at a point 20 m ahead of it.
  - The horizon shows.
  - Keep it in one function, so the numbers are easy for Jay to change.
- **Distance haze:** three's linear `Fog` in the sky colour. The sky matches the time of day (day, dusk or night).
  - **AMENDED 8 December, after slice 29.** Jay: "A low cam that shows a further horizon could also alleviate this, by allowing the user to predict further ahead". "This" is braking into a car that appears at the top of the screen.
  - So the haze must never hide a car the player has to brake for. Per car, it starts no nearer than slice 29's stopping distance at that car's top (the bar in WORK-game-slice29.md section 1). It ends 180 m beyond that `[invented, for Jay]`.
  - The 120 m to 300 m first written here was too short for the fast cars. The Longtail at its top needs about 257 m clear `[D: VIEW_S 2.5 s x 103 m/s]`.

## 2. Where cars appear must stay hidden

- New traffic is placed beyond the game camera's sight (`world.shapeSight`).
- In the low camera, that sight is the haze's far end (section 1, per car), plus a margin `[invented: 20 m]`. Set `shapeSight` from it, so no car appears closer than where the haze is total.
- **If that leaves the shaping window too thin to hold the traffic,** widen `shapeAhead` as slice 27 did. Report the meets a minute at the Fastback's 90% top, low camera against the usual one `[M]`.

## 3. What the low camera leaves out, for this test

These are drawn in 2D over a top-down view, and they do not fit a perspective view:
- the headlight beams;
- the view-cone fog;
- the horn badge.

Leave them out, and say so in GAME.md. The cars' own lamps in 3D (`three/lamps.js`) stay, and keep night readable. The HUD (slider, wheel bar, signal and horn buttons, readouts) is screen-space and stays.

## 4. The cost

- **Measure the frame time on this machine `[M, desktop software canvas, not the phone]`** in Endless at the cap (60 cars), low camera against the usual 3D camera: median and p90.
- **The on-screen frame counter** must work in the low camera, so Jay can read his phone.

## 5. Checks

In verify-three or verify-endless.

Each negative line has its case-arose line.
1. **The switch:**
   - off, the Endless frame is the usual camera's (the projection is orthographic, as today);
   - on, the camera is a perspective camera with the stated numbers.
2. **Haze and placement:**
   - with the low camera on, no car is placed nearer than the haze's far end for that car over a 120 s run at the Fastback's 90% top, and the same for the Longtail;
   - case arose: at least 20 cars were placed.
3. **The overlays left out:** the beams and the view-cone fog are not drawn with the low camera, and are drawn without it (case arose: a night run).
4. **The other screens are unchanged:** the rounds and the highway drive never construct a perspective camera (source text and a run).

Run verify-three, verify-endless, verify-screens, verify-core and the build. Run verify-rounds only if `Game.jsx` changes: once, detached and alone, waited for before handing back.

## 6. Report

Under 40 lines:
- what was built;
- the frame times `[M]`;
- the meets a minute, low against usual `[M]`;
- the lines added.

**Renders** in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what each shows.
- `s30-lowcam-day.png`, `s30-lowcam-dusk.png` and `s30-lowcam-night.png`: Endless in the low camera, with traffic ahead and the horizon.

Commit in the worktree. Do not push.

---

## REVIEW OUTCOME (9 December 2026)

Accepted with one fix (e40c7c4).

- **Fixed: cars popped in through thin haze.** The low camera was given the view cone's cars (`vs.live`). The cone stops at `VIEW_RANGE` 300 m, nearer than the haze's end for 9 of the 15 cars (the Longtail's ends at 365 m), so a car the player was closing on appeared at 300 m, where the haze was only 64% to 94% of the way to total. With the low camera the stage is now given every actor. In perspective the depth buffer hides what is behind a truck and the fog hides what is far. New line in section 18: cars more than 10 m past 300 m reach the stage, 2191 car-frames over the run [M]. The +10 m is an instrument: the cone admits a car whose footprint reaches inside it, and a first version at +0 m passed with the old code (2 car-frames). Sabotaged with the old `shown`: the line fails at 0 car-frames, and the file is restored by SHA-1.
- **Gates on the final tree.** verify-three, verify-check-runner, verify-screens and verify-core passed; verify-endless passed (338 lines). verify-rounds hit its 1200 s cap when it ran alongside the others, and passed when run alone (exit 0, ALL PASSED). verify-preroll was not run; it is red at baseline.
- **Renders read (day, night):** a horizon about 42% down the screen and traffic ahead in the haze. At night the beams are off and the cars' lamps stay. The player's car fills much of the lower third and the sky is large. Both are Jay's call; `LOW_CAM` is one place.
- **Open for Jay:** a frame-counter reading on the phone, with the device's state. Desktop SwiftShader readings say nothing about the phone. He should also say whether the low camera reads better than the chase camera for braking in time.
