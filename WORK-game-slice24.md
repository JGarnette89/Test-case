# WORK: game slice 24, day and night, headlights on every vehicle with real shadows, and the 3D car shadows (spec, 4 December 2026)

**Read [GAME.md](GAME.md) first**, then WORK-game-slice20.md (the beam), WORK-game-slice21.md (the view cone) and WORK-game-slice22.md (Endless), with their review outcomes.

**BUILD ON THE BRANCH TIP:** Endless's traffic fix (f834464, 7f312f9) is there.

**Jay (4 December):** "add a chance for a day or night map, and give all vehicles headlights that actually cast shadows. Right now only vehicles predicted you have to wait for have headlamps, and it makes it too obvious who you need to wait for. Keep the speed/direction having an affect on the projection of the beams. Also, I noticed the shadow of the cars on the 3d look were floating out of place, offset to the left generally not attached to the vehicle."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, stop and report the smallest change.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.
- **Drawing only:** the sim is identical by day and by night, and with beams on and off.
- **No per-car Three.js lights or shadow maps.** The phone cannot afford them. The beams stay in the 2D overlay, additively, as slice 20 draws them, under both looks.

## 0. Phase 0: trace the shadow bug before fixing it

Jay sees each car's shadow in the 3D look "floating out of place, offset to the left generally not attached to the vehicle."

Find the cause and say it in the report, with a number `[M]`. The candidates:
- a car body raised off the ground;
- the shadow bias (`sun.shadow.bias -0.0004`, `normalBias 0.05`, `stage.js`) detaching it;
- the shadow camera following the view point and not the scene;
- a blob shadow drawn at a different place from the car;
- the low sun (`SUN_AT`) alone.

Fix the cause. Do not hide it with a blob. A soft contact shadow under each car is allowed only in addition, and only if the real shadow still touches the car.

**Prove it with renders:** before and after, 3D, a car close up from above. The shadow must touch the car's footprint on the side away from the sun.

## 1. Day or night

- **Each round, each highway drive, each merge round and each Endless run is drawn as day or night**, from its own seed, so the same seed always gives the same time.
  - The chance of night is `P_NIGHT = 0.35` `[invented, for Jay]`.
  - One place decides it, a pure `timeOf(seed)` in `src/game/`, and every screen reads it.
- **Day:**
  - the 3D look has a higher, whiter sun with shorter shadows, and a brighter sky;
  - Classic is drawn as it is today;
  - no beams are drawn: headlights do not show on a road in daylight.
- **Night:**
  - the 3D look has a low cool moonlight, the sky dark, street lamps and windows lit (`setLights` already does lamps and windows);
  - Classic is darkened by one multiply layer under the beams;
  - every vehicle's beams are drawn (section 2).
- **The view cone's fog** (highway and Endless) still reads at night: darker than the night ground, as it is darker than the day ground.
- **Today's dusk is retired.** Say in GAME.md that the time of day is now a draw.

## 2. Headlights on every vehicle, cast and shadowed

**Every vehicle with its lights on gets a beam:** cars, trucks and buses, the player's car included. That means every vehicle by night and none by day. The slice 20 rule that only relevant cars throw a long beam goes: **no beam depends on `relevantIds`, the verdict, or anything about who must wait.**

**Speed and direction shape it (Jay: "keep the speed/direction having an affect"):**
- **Reach** is the road covered in `BEAM_S` (2 s) at the vehicle's speed now, as today. A vehicle at rest or slow keeps a short pool, `BEAM_MIN = 8 m` `[invented]`, so a parked or waiting car is still lit and does not mark itself out by being dark.
- **Direction:** the beam follows the vehicle's own route through bends (`poseOnGraph`, as today).
  - A vehicle changing lanes, or off its route, throws its beam along its body's heading.

**It casts shadows (Jay: "headlights that actually cast shadows"):**
- The light is cut by the other vehicles in front of it.
- Each beam is clipped by a visibility polygon cast in plan view from the vehicle's nose against the other vehicles' footprints. Reuse `src/game/highway.js`'s ray-cast (`viewPolygon` or its core); do not write a second one.
- Light does not pass through a vehicle: the road behind a car, as seen from the lamp, stays dark.
- Use full footprints for the light, not slice 21's relaxed cores: a car's body stops light even though you can see through its windows `[invented, for Jay]`.
- Only occluders within the beam's reach are considered, so the cost stays bounded.

**One colour, no text, nothing read from the verdict:** the slice 20 rules stand.

**Cost:** measure the frame time of the overlay at night at Endless's cap (60 cars) on this machine, and say it `[M]`. If it passes 4 ms, cut the ray count or the sample step and say so.

## 3. Checks

Revise `tools/lib/slice17-check.mjs`'s beam lines, the ones that hold "a beam only on relevant cars". Name each line retired or revised. Each negative line has its case-arose line.

1. **Day and night:**
   - `timeOf` is deterministic per seed;
   - over 1000 seeds its night share is within 0.30 to 0.40;
   - by day no beam is drawn and by night every vehicle has one;
   - the sim is identical by day and by night at 20 sampled ticks.
2. **No tell:**
   - over the rounds' pools, by night, a car the round marks relevant and one it does not, at the same speed, have beams of the same reach and brightness;
   - case arose: both kinds were present at least 50 times.
3. **Speed and direction:**
   - the reach is `max(BEAM_MIN, v * BEAM_S)`, stated in the check;
   - the beam follows a bend (the slice 20 line);
   - a lane-changing car's beam points along its heading.
4. **Shadows:**
   - a car placed 10 m ahead in a lit car's beam leaves the road behind it dark: a point 5 m behind it, on the beam's axis, is outside the clipped beam;
   - the same point with that car removed is inside;
   - the clip agrees with an independent segment-versus-footprint test on every sampled point.
5. **The 3D shadow:** in a headless render or by the geometry, the sun's shadow of a car touches the car's footprint `[M]`.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) beams on relevant cars only: line 2 must fire;
- (b) the occluders dropped from the clip: line 4 must fire.

Name the lines that fired.

Run verify-rounds once, detached and alone, plus verify-highway, verify-endless, verify-three, verify-screens, verify-core and the build.

## 4. Report

Under 40 lines:
- the shadow bug's cause and the fix, with the number;
- what was built;
- the overlay's cost at night `[M]`;
- the lines retired and revised;
- the sabotages.

**Renders** in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what each shows.
- `s24-shadow-before.png` and `s24-shadow-after.png`: 3D, a car close up.
- `s24-night-3d.png` and `s24-night-classic.png`: an intersection round at night with several cars, one beam cut by a car in front of it.
- `s24-day-3d.png`.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 4 December)

**Accepted.** Merged as bba7588. Checks:
- verify-rounds ALL PASSED, 740 ok `[M]`. It ran detached and alone on the worktree at 582620d, which differs from the merged tree only by d4a3b81 (the indicator buttons, `signalbuttons.js` and verify-highway), which verify-rounds does not depend on.
- On the merged tree, each run alone: verify-highway, verify-three, verify-screens and verify-core passed, and the build passed.
- verify-endless passed in the worktree.

**The shadow bug** was the body's own lean and lift carrying its shadow off the car. An unleaned, invisible copy now casts it: within 0.02 m of at rest, on 18 of 18 measured `[M]`.

**Seen in the renders:**
- `s24-night-3d.png`: every vehicle lit, with lamps and windows lit.
- `s24-shadow-after.png`: the shadow under the car, on the side away from the sun.

**For Jay:**
- The night chance (0.35), the 8 m pool, and light stopped by a car's full body are `[invented]`.
- The overlay's cost at night was 0.4 to 0.6 ms median and 2.1 ms at p90 `[M]`, on a desktop software canvas, not the phone.

**Thin spots:**
- **Sabotage (a) used a stand-in** (beams only on moving cars), not the old relevance rule. It fired the every-vehicle line, which the old rule would also break. Line 29.2's pair comparison was not itself exercised by the sabotage.
- **The day render was not retaken** after the brightness change.
