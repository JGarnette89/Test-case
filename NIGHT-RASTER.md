# Night Raster (Endless, low camera)

Jay picked this look on 12 December 2026 from three Mode 7 ideas on the design canvas ("Night Raster"). It is the SNES way of drawing F-Zero, at night, on Endless with the low chase camera.

## What it does

- **The picture:** the 3D stage's own scene is drawn into a small target, about 240 px on the short side (a Super NES screen's width) at a whole scale in device pixels (a 412 x 915 phone at 2 device px draws 275 x 610 at scale 3), then blown up with hard pixels. It was 130 px until Jay played it on 14 December: far traffic and road details were muddled, and seeing far ahead to anticipate is the game.
- **The colour:** every channel is cut to 32 levels, as 15-bit colour was, with a 4 x 4 Bayer dither.
- **The haze:** from the depth, in 6 hard steps with the dither between them, using the low camera's own haze distances (lowcam.js), so it still never hides a car you must brake for. A lamp cuts through it: a pixel's brightness takes away up to 85% of its haze, and every other car's tail lamps are drawn as dots of at least 2 px however far, so a car far ahead is two red points even when its body is a speck.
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


## Day, dusk and night, and outlines (14 December, after Jay's second play)

- **Time of day:** each Endless run is day, dusk or night from its own seed again, as before Night Raster (daynight.js `timeOf`); the stage's own light for each is unchanged. The raster look has a colour set for each in `palette.js` `TIMES`: by day a pale grey road, white lines, green land, a blue banded sky with a sun and flat clouds and a grey-blue town; at dusk a violet road, an orange-to-violet sky with a low sun, a few stars and some lit windows; night as before. The red light trails show at dusk and night; land lights at night and partly at dusk.
- **Outlines:** the pass draws an edge on any pixel that stands in front of what is behind it (its depth well nearer than its four neighbours' average, about a 5% jump in distance: `dither.js` `edgeOf`). On a flat road or a car's flank the depth is linear, so nothing is drawn there; round a car against the road, the sky or the next car in a bunch, a 1 px edge is. Dark by day and dusk, a cool light blue by night when the cars are dark. The haze takes away at most 60% of it, so a bunch far ahead stays separate.
- **Lamps:** the tail-lamp and reflector dots write an alpha of 0.25 into the small picture, so the pass knows them: they never take an edge and cut the haze fully. The lamp dots show at all three times (a darker red by day).

## Far traffic (14 December, after Jay's horizon screenshot)

Jay: "My biggest issue is how things appear on the horizon. We quickly lose the ability to see separate cars clearly." Two causes: at 240 px across a car 250 m ahead is about 3 px wide, too few to read; and the red and amber reflector dots every 6 m along both edges, plus the red tail-lamp dots, packed into dotted red lines right where the far cars are.

- **Far cars as stand-ins** (`far.js`): a car narrower than 6 px on the small picture (past about 125 m on a phone held upright) is drawn as a little car of pixels, 5 to 7 px wide: a rounded roof, its own paint, two lamps at the outer corners and a dark bumper. Red tail lamps going away, pale head lamps coming towards you. The pass draws its outline round it like any car, and it cuts 55% of the haze, so a bunch far ahead is a row of separate little cars in their own colours. Nearer, the car's own body shows.
- **Road marks stop short:** the cat's eyes and reflectors show to 150 m at night and 100 m at dusk, and not at all by day (real ones catch no light by day).
- **Trails fade:** full to 80 m, gone by 160 m. The separate tail-lamp dots are gone; the stand-ins carry the lamps far off.
- **Edges hold up in haze:** the haze takes away at most 40% of an outline (was 60%).
- Still not seen on a GPU here: try it on the phone.

## Glow, wet roads and shiny cars (26 December)

Jay, from an article on graphics words: "Build the first three" (reflections, bloom, roughness). All three show in this look:

- **Glow** (`three/bloom.js`): made from the small picture, and laid over it before the colors are cut and dithered, so it comes out in the look's own big pixels. Dusk and night only.
- **Lamps on a wet road** (`three/wetlights.js`) and **the sky in paint and glass** (`three/gloss.js`) are drawn in the scene itself, so they pass through the same haze, cut and dither as the cars.
- A lamp's painted glow is smaller while the real one is on (`fleet.js` SOFT): at full size the two together washed out the back of the car.
- Only what gives light glows. Everything else says so by the alpha it writes (`bloom.js` MATTE, 254 of 255; the ground, the outlines and the leaves have marks of their own in `palette.js` RASTER). A new material that is not a lamp writes MATTE.

## A road that is used, and a world with some weight (26 December)

Jay: "Can we make the highway itself look real, used, fixed and used and fixed again? I am not looking for hyper photorealism, but perhaps just realism within the world we already have." It is in every look.

- **Wear** (`three/wear.js`): one sheet of noise, cracks and grain, made in code when the game starts. The road, its paint, the land, walls, rails, signs and cars read it, each by its own rule: patches and tar lines run along the lanes, scrapes run along a rail.
- **Bulk** (`three/facade.js`, `three/bulk.js`): windows set into their walls near the road, ledges, roof gear, fire escapes, a real section for barriers and rails, and rock cuts as beside a highway in Ontario: beds that run through the hill, ledges, corners, an uneven top, scree and weeds, all one skin so there is no gap in it. It is poured only where a driver can see it: a lap stays under 180,000 triangles (`verify-highwayplaces`).
- **Mist** (`three/mist.js`): low banks between the trees of the mountain, thicker in rain, thin over the road.
- In the small-picture looks the sheet is read a little softer (`stage.js` SOFTER), or it sparkles as the car moves; rock there loses its grain and is read from its light and shade.
- `verify-wear` watches it.
