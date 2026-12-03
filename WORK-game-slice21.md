# WORK: game slice 21, a view cone on the highway, lighter traffic, and the follow mark (spec, 3 December 2026)

**Read [GAME.md](GAME.md) first**, then WORK-game-slice19.md and WORK-game-slice20.md, with their review outcomes.

**Jay, after driving slice 20 (3 December):**
- "The fog while driving isn't quite there. I'm looking for more like a 2D projection, similar to how a view cone would work in a game like Commandos."
- "Some persistence of objects behind the fog is necessary. Since cars have transparent windows and can be seen around, we can relax how obscured the vision actually is."
- "The traffic is actually a little too dense (I tried mostly on medium and hard) to change lanes freely."
- "Bring back the 'follow' indicator on the throttle as well."

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, stop and report it.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No revised line is loosened to pass. Name every revised line and why.
- Everything in sections 1 and 2 is DRAWING ONLY: the sim is identical with it on and off.

## 1. The view cone: a visibility polygon, drawn as Commandos draws it

Replace slice 20's shadow wedges, which read as light cones rather than fog.
- **The polygon:** each frame, cast rays in plan view from the eye (`eyeOf`) against the occluders (section 2), and build the region the eye can see out to the screen's edge.
- **The drawing:** inside the polygon the world is drawn as it is. Outside it, the ground is darkened and desaturated with a soft edge (a fog of war), so the shape of what you can see is the thing on screen.
- **Both looks:**
  - Classic and 3D;
  - in 3D, a car outside the view is hidden or ghosted as it is in Classic, not only covered by the overlay.

## 2. Relaxed sight, and memory

- **Cars are seen through and around:**
  - a car occludes only its core: its footprint at 50% of its width and 70% of its length `[invented, for Jay: "transparent windows"]`;
  - a truck or a bus occludes its full footprint;
  - say this in GAME.md, beside slice 20's note.
- **Partly seen is seen:** a road user is drawn live if its centre or any corner of its footprint is inside the polygon.
- **Persistence:** a road user that leaves the view stays as a ghost, carried forward in its lane at its last-seen speed (the belief rule: "they carry on driving properly"), and fades out over 3 s `[invented, for Jay]`.
  - It snaps back to live the moment it is seen again.
  - The ghost is drawn translucent and is never mistaken for a live car.

## 3. Lighter traffic on Medium and Hard

`HIGHWAY_LEVELS` is easy 30, medium 40, hard 55 cars today.
- **Set medium to 32 and hard to 40 `[invented, for Jay: "a little too dense ... to change lanes freely"]`.** Easy is unchanged, and the order Easy < Medium < Hard still holds by cars, trucks and skill.
- **Measure, before and after, at each level `[M]`:** the share of seconds, from each lane-change instruction to its deadline, in which `gapFor` gives a sound driver a gap in the instructed lane.
- **Re-derive `HIGHWAY_POOLS`** with `tools/measure/highway-seeds.mjs`, and report the oracle's clean count per level, before and after `[M]`.

## 4. The follow mark on the throttle

Pass the follow target to `drawSlider`, as `MapRoad.jsx` line 613 does: `ahead.stop ? null : followTarget(me, hw)`, from `sim/drive.js`. Draw it in HighwayRun.js only.

## 5. Checks: verify-highway

Each negative line has its case-arose line.
1. **The view:**
   - a car directly behind a truck, as seen from the eye, is not drawn live;
   - a car directly behind a car's core is not drawn live, while one only behind a car's full footprint and outside its core IS drawn (the relaxed rule arose);
   - the polygon agrees with an independent segment-versus-occluder test on every sampled point.
2. **Persistence:**
   - a car that leaves the view is drawn as a ghost at its last-seen speed along its lane (within 0.5 m at 1 s);
   - it is gone by 3 s;
   - it is live again on the tick it is seen again.
3. **Density:** the gap-share numbers from section 3, and the oracle's clean counts on the new pools (at least 5 per level, as slice 19).
4. **Follow:** with a car ahead in the lane, the follow target passed to `drawSlider` is the one `followTarget` returns; with none, it is null.
5. **Drawing only:** the sim is identical with the view on and off at 20 sampled ticks.

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) persistence off: line 2 must fire;
- (b) cars occlude their full footprint: line 1's relaxed rule must fire.

Name the lines that fired.

Run verify-highway, verify-three, verify-screens and verify-core, and the build. Run verify-rounds only if a file outside `src/game/highway.js`, `src/game/HighwayRun.js`, `src/game/three/` and the highway tools changed.

## 6. Report

Under 40 lines:
- what was built;
- the gap shares and clean counts, before and after `[M]`;
- the lines removed and revised;
- the sabotages.

**Renders:** save two highway frames mid-drive, `s21-cone-3d.png` and `s21-cone-classic.png`, in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Each should show a ghost and the follow mark. Say what they show.

Commit in the worktree. Do not push.

## REVIEW OUTCOME (planner, 3 December)

**Accepted.** Fast-forwarded onto 994b1e1. On the merged tree, each run alone:
- verify-highway 93 ok; verify-three 43 ok; verify-core OK; verify-screens OK; build OK (play chunk 166.6 kB gzipped);
- verify-rounds ALL PASSED, 749 ok `[M]`.

**The spec was wrong to exempt verify-rounds:** it imports `src/game/highway.js` (`tools/affected.mjs --why verify-rounds`). The reviewer ran it.

**Seen in `s21-cone-classic.png`:** a dark fog wedge behind the truck, a dashed ghost, and the follow mark on the throttle. The 3D render was not captured: the file is a copy of the Classic frame.

**For Jay:**
- **The view reaches 300 m in every direction `[instrument]`.** So on an open road the fog is only what vehicles hide, and it reads lightly.
- **Hard's gap share did not rise on 20 seeds:** 73.6% -> 69.4% `[M]`. It rose on verify-highway's 4-seed sample, and Hard's oracle-clean seeds went from 14 to 40 of 80 `[M]`.
- The 3D path is checked by verify-three and verify-screens, but not seen by eye.
