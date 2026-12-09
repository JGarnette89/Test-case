# Slice 32: the low cam as default, wider (9 December 2026)

Built directly, without an executor (a three-number change and a default).

**Jay, 9 December:** "Low cam as default, need a FoV change to let the user see slightly more to the left, right and behind." Then, on the planned numbers: "go with the planned numbers".

## What changed

**`src/game/lowcam.js`:** `LOW_CAM` goes from `{ fov: 60, up: 2.5, back: 7, look: 20 }` to `{ fov: 72, up: 3, back: 9, look: 20 }` [Jay]. The haze and the traffic's placement distance derive from the camera, so they moved with it.

What a 412 x 915 phone held upright sees, before and after [D: pinhole geometry, the screen's aspect; scratchpad lowview.mjs]:

| | before | after |
|---|---|---|
| field of view across the screen | 29 degrees | 36 degrees |
| ground seen either side, level with the car | 1.9 m | 3.0 m |
| ground seen either side, 20 m ahead | 7.0 m | 9.5 m |
| ground seen behind the car's centre | 3.5 m | 5.7 m |

**`src/game/Game.jsx`:**
- The low cam is on by default in Endless.
- A stored false, from a player who turned it off, is kept.
- Without WebGL the run is the usual top-down one, as before.
- The button reads "Low cam: on" or "Low cam: off (top-down)".

## Checks (`tools/lib/slice30-check.mjs`, verify-endless section 18)

**Revised to the new numbers.** The field of view line now states 72 degrees, and the camera's place line states 3 m up and 9 m back. Both numbers are written into the check, not read from `LOW_CAM`.

**New lines.** Each projects ground points through every frame's own view-projection [M, slice30-run on 876def5]:

| where | on the screen | off the screen |
|---|---|---|
| level with the car | 2.8 m either side | 3.2 m |
| 20 m ahead | 9.2 m either side | 9.8 m |
| behind the car's centre | 5.5 m | 5.9 m |

The default is held as source text.

**Sabotages,** each restored and checked by SHA-1:

| sabotage | lines that fired |
|---|---|
| the old camera, 60 / 2.5 / 7 | 5: the field of view, the place, the sides, 20 m ahead, behind |
| a camera too wide, fov 90 | 4: the field of view, the sides, 20 m ahead, behind (each on its "not on the screen" half) |
| the default back to off | 1: the default line |

The horizon still shows: NDC y is 0.142 on every frame [M].

**Gates on 342d460** (slices 31 and 32 together):
- verify-rounds, run alone and directly: ALL PASSED, exit 0.
- `node tools/check.mjs verify-check-runner verify-core verify-endless verify-highway verify-screens verify-three`: 6 of 6 passed, wall 1133 s, exit 0.
