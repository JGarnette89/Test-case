# Night Raster (Endless, low camera)

Jay picked this look on 12 December 2026 from three Mode 7 ideas on the design canvas ("Night Raster"). It is the SNES way of drawing F-Zero, at night, on Endless with the low chase camera.

## What it does

- **The picture:** the 3D stage's own scene is drawn into a small target, about 130 px on the short side at a whole scale (a 412 x 915 phone draws 138 x 305 at scale 3), then blown up with hard pixels.
- **The colour:** every channel is cut to 32 levels, as 15-bit colour was, with a 4 x 4 Bayer dither.
- **The haze:** from the depth, in 6 hard steps with the dither between them, using the low camera's own haze distances (lowcam.js), so it still never hides a car you must brake for.
- **The sky:** a backdrop strip painted once in code (raster-bar bands, stars, a moon, a skyline with lit windows and red tower lights), fixed to the horizon and slid sideways as the car turns, three times round a full turn.
- **The road and land:** dark blue asphalt, dim lines, cat's eyes every 12 m on the lane lines, amber reflectors on the left edge and red on the right every 6 m, dark fields with farm lights and small towns as grids of sodium street lights.
- **The cars:** the code-built 3D cars, drawn at the picture's size so they read as sprites, with red light trails behind their tail lamps.
- **The HUD:** the same places and taps, redrawn in a 5 x 7 pixel font drawn in code and the palette's colours. The throttle slider and steering bar are unchanged.
- **Always night** while the look is on.

## Where it lives

- `src/game/nightraster/palette.js`: every colour and number of the look, in one place.
- `post.js` (the picture pass), `backdrop.js` (the sky), `dress.js` and `sites.js` (the road and land), `trails.js`, `hud.js`, `pixelfont.js`, `dither.js` (the pure arithmetic).
- `src/game/three/stage.js`: draws the look when a low frame asks for it (`low.raster`). If the pass will not compile on a device, the frame is drawn as before.
- `src/game/Game.jsx`: a switch on the car choice, "Look: Night Raster / smooth 3D", shown with the low cam on, on by default and remembered.
- `tools/verify-nightraster.mjs`: the check (no GPU: the dither, the colour cut, the haze, the sizes, the type, the sky, the roadside on the real loop, the HUD's words, the wiring).

## Not yet

- Not yet seen on a GPU: the check cannot say how it looks. Try it on the phone first.
- The cars are not a pre-rendered sprite sheet: at this size the 3D cars already read as sprites and keep their correct angle on the bends.
