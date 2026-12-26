# GAME.md: the short game ("Your Turn", working title)

**Read this instead of CLAUDE.md when you work on the game.** CLAUDE.md is the project's long history, and much of it describes code that no longer exists. This page is what holds for the game. When the two disagree about the game, this page wins. Everything about the simulator itself still follows CLAUDE.md and DECISIONS.md.

The reasoning and Jay's rulings are in [PROPOSAL-SHORT-GAME-2026-11-24.md](PROPOSAL-SHORT-GAME-2026-11-24.md).

## What it is

- **A round is ONE DECISION (Jay, 25 November).** His words: "Boring. The gameplay needs to be even faster... just a cut to the car pulling up to the decision point and the scene freezes. The player press go immediately or they can hold 'wait' and the simulation continues so the player can wait for their correct timing."
  - The car is already stopped at the line, and the scene is frozen.
  - The player either goes now, or holds WAIT while the sim runs and lets go when it is their turn.
  - The car then drives itself through, and the traffic answers the decision.
  - This supersedes slice 1's driven round (24 November), which stays in git history.
- **A set:** five rounds.
- **Its own app:** `play.html` -> `src/game/`. It is not a route in `App.jsx`'s developer menu.
- **It sits on the simulator** (`src/sim/`, `src/iso/`, `src/core/`, `src/map/`) and changes nothing inside it unless a spec says so.

## What the player sees (Jay, 25 November)

Jay: "The wide shot still includes way too much information... cars shown at the extremes of the road are completely irrelevant but we are sacrificing what we need to actually see (the stopping order of cars at the intersection or decision point)... realism in speed and acceleration/stopping isn't a primary concern here, read the scene, thread the needle if need be and get into traffic... An extreme wide shot is hard to read at a glance on a phone unless the user can pan around."

- **Show only what decides the decision:**
  - who is at the lines and in what order they stopped;
  - who is in the box;
  - who arrives in the next few seconds.
  The rest of the road is scenery, not information.
- **Speed is arcade.** Fast in, fast out. The rules of the road are not arcade: right of way is what the round is about.
- **Panning is the player's choice,** never the default framing.
- **The arrival is the busiest moment, not a still one (Jay, 25 November, after slice 5).** His words: "The player is the only car moving when they arrive... a truck was frozen in the middle of the intersection the whole time... it should actually be the most visually busy moment with the user trying to keep track of everything." The traffic is seen moving into the freeze, and a car that was moving still reads as moving once frozen.
- **No clipping, ever (Jay, after slice 6):** "it's okay to be in a queue but clipping through traffic is a no-go." Nothing drawn, cinematic or not, may show two vehicles overlapping.
- **The thumb sets the speed (Jay, after slice 6):** "Hold to wait, drag up to move drag up further to move faster." Steering stays automatic. Letting go keeps the speed (asked and answered), and dragging back down brakes.
- **Off-screen traffic is a ghost at the edge (Jay):** "a ghost car at the edge of the screen that becomes real once the car enters the players actual view... simulate the driver simply looking left or right."

## The merge as the same test (BUILT, slice 14: a yield entry and an acceleration-lane merge)

The decision point is the end of an acceleration lane, or the point where a merge has to be judged.

- **Frozen,** as at an intersection, with the player's car in the acceleration lane.
- **Shown:** only the target lane's cars beside and behind the player within a few seconds, with the gaps between them, and a courtesy offer if a driver gives one (`sim/courtesy.js` exists).
- **Prompts, not driving:**
  - SIGNAL (tap). The traffic reads the signal, since courtesy gaps answer only a signalling player.
  - Then SPEED UP or EASE OFF (two zones) to line up with a gap.
  - Then MERGE (let go) when the gap is beside you.
- **The verdict comes from the same places as at an intersection:**
  - whether the signal came first;
  - whether a driver in the target lane had to brake harder than comfortable;
  - the time margin to the car behind;
  - whether the lane ran out (`sim/lanechange.js`, `map/accel.js`, `verify-merge` hold the sim's side).
- **Built (slice 14b; `src/game/merge.js`, `round.js` `def.accel`).** What differs from the design above:
  - **The opening is the sim's own merge gap** (`sim/lanechange.js` `mergePlan` + `gapFor`, asked of the player as a sound twin at caution 1), never a second rule. A car not up to the traffic's speed has the way shut, because the sim's driver does not move over below the pace.
  - **The freeze** is the car moving along the acceleration lane, 20 m past the box and up to speed by that same reading; no screech.
  - **The controls** are three, one row: SIGNAL, MERGE and a speed pad (drag up faster, drag down slower, a tap on it is STOP). MERGE moves the car over (a smoothstep of one lane over the traffic's own lane-change time, steered by the lane-keeping law); the lane change itself is `drive.js` re-basing the route at half a lane.
  - **The signal** must be on 2 s before MERGE (`events.js` SIGNAL_LEAD, the established rule `[Jay]`): none is `noSignal`, under is `lateSignal`. Because that makes a way open at the freeze untakeable for 2 s, an opening's clock starts at the later of its start and the moment the signal was ready (`round.js` `mergeTiming`, `[invented]`).
  - **The lane's end:** the sim does not stop the player there, it forces the car onto the road (`drive.js` laneChange). That tick is `ranOutOfLane` (severity 5, `[invented]`).
  - **Entitled** are the target lane's cars level with or behind the player at MERGE; only their reaction is a failure to yield (slice 13's rule, unchanged).
  - **The pool is `now` and a rare `wait`:** at 30 cars, 261 now and 7 wait of 700 seeds `[M, tools/measure/round-seeds.mjs, 1 and 2 December 2026]`. A merge round drawn from `wait` repeats one of seven seeds.

## Three levels and variety (slice 15; Jay, 2 December; BUILT)

- **Jay:** "More variety, most of the intersections look exactly the same and play very simple. Maybe build out the 3 levels of difficulty for what we have, show we can keep things interesting."
- **Difficulty is MEASURED, never labelled** (`src/game/difficulty.js`, `difficultyOf`): one number from the oracle's run, from the relevant streams at the freeze, how many a truck hides, how short the first opening is, the closing speed of the cars the player goes ahead of, and the people on a crosswalk of the player's path. Every weight and the bands' edges (Easy below 1.5, Medium below 2.5, Hard from there) are `[invented, for Jay]`. A round belongs to the band its number falls in, whatever knobs made it.
- **The knobs are the sim's and the map format's own** (`src/game/levels.js`): the angle between the roads (70 to 110 degrees), road kind and lanes, a T, a crosswalk, corner buildings, the truck share, the traffic's skill dial, the car count. No knob says "hard". A left type on a collector is a one-lane collector, because the curb lane of two is not a left lane.
- **Pools** (`src/game/level-pools.js`, generated by `tools/measure/round-seeds-levels.mjs`): per type per level, the first 30 seeds of each of now and wait whose measured difficulty is in the level's band, on the variant it was found on. A pool under the floor of 5 is not drawn (`LEVEL_POOL_REPORTS`). A set at a level (`levelset.js`) is the same six slots drawn from those pools, never the same variant twice running.
- **The player picks** EASY, MEDIUM or HARD on the title screen (remembered through storage); the result card names it. The slice 8 hazard rounds are not part of a level set.
- **What the measure does not yet see:** hidden cars and people are rare in the pools (2 and 3 of 150 sampled), so the bands are mostly streams, the opening and the closing speed. Parked cars are not a knob (they need a district).

## Scoring a gap, and showing the game's reasoning (Jay, 1 December)

- **Jay: "I feel like I'm being punished for gaps I can cleanly get through."** The cause: `failedToYield` fired whenever the sim's careful driver (`openTo`) would not have taken the gap, whether or not anybody had to answer it.
- **RULED: going into a gap is a failure to yield ONLY IF A DRIVER WITH THE RIGHT OF WAY REACTS** (brakes, slows noticeably or swerves because of the player). A clean gap that nobody has to answer is fine, and earns "threaded".
  - The sim's own reason for that driver's slowing must name the player; nearness alone does not.
- **RULED: TURN ORDER AT A STOP (Jay, 1 December).** "Without any obstruction though, the first to arrive should always go first." And: "It's possible to go out of turn and still be reasonably within your right of way, for example if another driver arrived first but they are blocked by crossers, and your way is clear it doesn't harm anyone if you go ahead of them."
  - Built (slice 13 follow-up) as its own reading, not a reaction. A driver who stopped first and is just pulling away has almost no speed to lose. In four-way-straight seed 56, such a driver slowed from 1.07 to 0.21 m/s for the player, which is under both reaction thresholds `[M]`.
  - It is a failure to yield when, at GO, the player owed the way to a driver standing at a stop sign's line who was free to go but for the player (the sim's `openTo` with the player removed: its sign, a crosswalk somebody holds, any other driver it must yield to).
  - A driver who was blocked by crossers or by anybody else at GO is not counted.
- **RULED: the game's reasoning is drawn over the scene, BOTH as a replay after every round AND as a live "learn" toggle.**
  - It shows each car's claim on the road ahead, where the player's path crosses theirs, and when the way opens and shuts.
  - It is a learning aid. Drawn live it gives the answer away, which is the player's choice.

## Signal heads stand across the intersection (Jay, 2 December; BUILT)

- **Jay:** "The Red/yellow/green stop line works great, but the positioning of the lights themselves should be on the other side of the intersection, not hanging above the heads of drivers."
- **Built** in `src/iso/draw.js`, under the game look only:
  - each signal head is drawn across the intersection from the approach it governs, at the far right corner, facing the approaching driver;
  - each corner still has exactly one head;
  - the sim's sign stays where `graph.js` puts it, because nothing in the sim reads a signal sign's position.
- **Checked** in `tools/lib/game-look-check.mjs` (verify-rounds 20.3): the check computes the far-side position itself. Putting the heads back on the near side fails the new line and three others.
- **MAST ARMS (Jay, 2 December, with a reference picture: "This is closer to how we need to arrange our lights").** BUILT (`src/iso/gamelook.js` `armItems`):
  - a pole at each far right corner, with a head mounted on the pole;
  - an arm reaching out over the approach's lanes, with a head hanging over each lane, facing the drivers in it;
  - the head over the left-turn lane, and the pole's head, carry the arrow lens where the approach has a protected left.
  - The heads hang over the road by design, so slice 10's "no face over the road" rule now excludes signals. Heights (pole head 3.4 m, arm 6.0 m) and head size are `[invented]`.
  - Checked in 20.3, with the positions restated in the check. Sabotage (the arm swung toward the curb) fired 5 lines.
  - **Exposed:** with the big pole faces gone, the dark asphalt squares at the corners beyond the curb show plainly. They are left for the intersection redesign Jay will lead.

## The headlight beam, the line-of-sight fog and the indicator (slice 20; Jay, 3 December; BUILT)

- **Jay on the gap cue:** the indicator "needs to show both distance and speed of the approaching vehicle, but without relying on the player interpreting numbers"; the ruler with seconds "takes the player completely out of the game". Slice 17's ruler is replaced by a **headlight beam** (`src/game/beam.js`): a pool of light on the road ahead of each relevant moving car, reaching the road it covers in 2 s at its speed now `[invented, for Jay]`. No ticks, text or number; it never changes with the verdict or the player's choice. Drawn once, in the 2D overlay, additively with the view's own projector, so it lies on the road under both looks.
- **Jay on the highway fog:** "just draw fog around whatever isn't in the line of sight of the vehicle". The CHECK buttons, zone lifts, ghosts and `noCheck` are gone. Every frame, from the driver's eye (`sim/sight.js` `eyeOf`), each other vehicle's footprint casts a shadow away from the eye; a car or person inside a shadow is not drawn and the ground in it is hazed. **This is a game reading of sight, deliberately stronger than `sim/sight.js`, where only a box over 2 m hides: here every footprint, a car's included, casts a shadow `[invented, for Jay]`.** Drawing only: the sim's drivers perceive exactly as before. Highway only.
- **Jay on the indicator:** "I was penalized for changing lanes but as far as I could tell I didn't have any way to indicate." The highway's indicator is now two visible buttons, LEFT and RIGHT (`src/game/signalbuttons.js`), lit and blinking while on, on until the change completes or it is tapped off.
- **RULED `[Jay, 3 December]` (highway lane changes, the merge included):** a change is a fault only if no indicator toward that side was on at any moment from 2 s before the move began to its end (`noSignal`), or a driver reacts to the player entering their path (slice 17). `lateSignal` is dropped on the highway; **the accel-merge round (slice 14b) keeps its 2 s rule for now, Jay's call to make.**

## The view cone, lighter traffic and the follow mark (slice 21; Jay, 3 December; BUILT)

- **Jay:** "more like a 2D projection, similar to how a view cone would work in a game like Commandos"; "Some persistence of objects behind the fog is necessary. Since cars have transparent windows and can be seen around, we can relax how obscured the vision actually is"; "a little too dense (I tried mostly on medium and hard) to change lanes freely"; "Bring back the 'follow' indicator on the throttle".
- **Replaces slice 20's shadow wedges.** Each frame a visibility polygon is cast in plan view from the driver's eye (`sim/sight.js` `eyeOf`) against the other vehicles (`src/game/highway.js` `viewCone`). Inside it the world is drawn as it is; outside, the ground is dark, cool and grey with a soft edge. Classic and 3D both: a car outside the view is not drawn in either look. Highway only, drawing only: the sim's drivers perceive exactly as before.
- **Relaxed sight, still stronger than `sim/sight.js` (where only a box over 2 m hides) `[invented, for Jay: "transparent windows"]`:** a car occludes only its core, its footprint at 50% of its width and 70% of its length. A truck or a bus occludes its full footprint. This replaces slice 20's note that every footprint, a car's included, casts a shadow. A road user is drawn live if its centre or any corner of its footprint is inside the polygon.
- **Persistence `[invented, for Jay]`:** a road user that leaves the view stays as a ghost, carried on in its lane at its last-seen speed (the belief rule, "they carry on driving properly"), fading over 3 s; translucent with a dashed outline, so never mistaken for a live car. It is live again the tick it is seen. A road user never seen has no ghost.
- **Lighter traffic `[invented, for Jay]`:** medium 40 to 32 cars, hard 55 to 40; easy stays 30. The gap shares and the re-derived pools are in WORK-game-slice21.md's review outcome.
- **The follow mark** is back on the throttle: the sim's `followTarget` for the car ahead in the player's lane, as the map screen draws it.

## Endless: swimming in traffic (slice 22; Jay, 3 December; BUILT)

- **Jay:** "a game mode about 'swimming' in traffic rather than necessarily legal driving. Players drive and traffic gets more and more difficult to swim through until they crash."
- **The road is the sim's own endless loop** (`map/samples.js` `testLoop`), shaped around the player, started on its first slip road. `src/game/endless.js`; the screen is `HighwayRun.js` with `def.endless`. No fault, no instruction, no limit grading. The run ends on the first contact with anything, or on leaving the paved road `[invented, for Jay]`; the score is the distance in km, the best kept through `src/storage.js` (`yourturn.endless.best`).
- **Every 30 s is a wave `[invented]`:** the shaped count (`world.target`) 30 to a cap of 60 in steps of 3 (reached at wave 11; 160, then 70, could not be held in a 700 m window `[M]`), the shaping window ahead (`world.shapeAhead`) 1500 m to 700 m, the skill dial (`world.skill`) 0 to -0.5 in steps of 0.05 (slice 19's Hard at wave 10), the trucks share (`world.trucks`) 0.1 to 0.3. All three are the world's own live fields.
- **Findings `[M, verify-endless at cap 60, 3 December]`:** a sound gap there for a neighbouring lane 100% of seconds in wave 1, 77.6% in wave 6, 33.6% at the cap; cars within 300 m of the player 4.8, 15.2, 24.8. A sound swimmer (tools/lib/endless-drive.mjs) ended in contact on 4 of 10 seeds within ten minutes (two at wave 14, 406 and 418 s). The close-call line was retired by the planner's ruling (3 December; `[M, instrument does not measure the named quantity]`: a swimmer that takes only sound gaps cannot have more close calls), and "harder to swim through" is asserted as that gap share falling from wave 1 to wave 6 to the cap. Whether it ends a human is for Jay's playtest.

## Side roads: choose your road (Jay, 9 and 23 December; a TEST BUILD, not on main)

Jay: "This will allow the driver to choose their path and take a more difficult stretch of road for greater rewards. Almost like making it to a room choice in a roguelike/lite"; and of the drivers' skill, that it can be "one factor that adds or takes away from accumulation of points".

Jay, having driven it: "We should have a lot more exits, combining more variables to let players take control of their run. Maybe even multiple exits at a single point, pushing the user to specialize even? ... Maybe a chance for rivals/street racers for example, or bad weather (deep snow with plows)."

Told that the exits came about every 9 km, he said: "Bring them closer". And having driven 15 km with exits only near the start: "They should be recurring throughout the run, whether the user takes the ramp or not". So each Endless lap has six points where roads leave (`src/game/sideroads.js`, `sections.js` SIDES), three on each straight and seven to nine roads in all: the first within a kilometre of the start, then one every 2 to 3 km, and just under 4 km round each bend, for as long as the run lasts. There is no room left between them for a work zone, so a lap with side roads has none. At most points two roads leave together. The highway's own right lanes lead off, as many as each road has, each under a green sign with its road's name: be in one where it forks and you are on that road, or keep left and stay on the highway, which is narrower there. About one and a half kilometres later the road's lanes come alongside and are the highway's right lanes again: nobody merges, so nothing backs up, and moving over early is fine (Jay, 23 December, of the first build, which narrowed to one lane: he was stopped for moving over too soon, and stuck in a jam the game marked down as too slow).

A road is a kind, who drives there, and sometimes an extra:

- **Ridge Road**: 2 lanes, tighter bends, 80 km/h, through pine forest and rock. Points ×2.
- **Truck Route**: 3 lanes, gentle hills, many trucks, between depots. Points ×1.5.
- **Express Road**: 2 lanes, few bends, 120 km/h, between concrete barriers. Points ×1.5.
- **Who drives there**: bad drivers add 0.5 to that, good ones take 0.25 away.
- **The wide road** (`KINDS.wide`; Jay, 23 December: "Can the off ramp ever lead to a 4+ lane option? We could have a high speed drivers modifier added here, among others that make sense in a wider highway"): four lanes at 130 km/h, 1.5 times the points, called a Speedway or a Strip in the names. It takes four of the highway's lanes, so it is always an exit of its own; every lap has at least one. Only there, **fast drivers** add 0.5 (`TEMPO`: the traffic wants 1.2 times its speed and keeps 0.8 of its room): it runs at about 137 km/h against 120. A street racer can be drawn there too.
- **Snow** adds 0.5: it snows on that road only, the grip falls to between 0.55 and 0.8 as you drive on, and the land lies deep in it with plowed banks. **And its lanes are under the snow** (`src/sim/bare.js`; Jay, 23 December: "How will our drivers manage a lane-free road? ... Can they only drive in a lane? ... affect how the drivers actually interact with the road for the first time (and their individual skill levels)"). They could: a car was its lane's line and at most 0.45 m of weave, and who was in front of whom went by the lane. On a snow road the painted lines are gone but for the last 70 m at each end (`buryLines`), and each driver has a place of their own across the road. A sound one knows where the lanes are; a poor one (`observation`) is up to half a lane out, for hundreds of metres at a time, wanders more (`steering`), follows the tracks of the car in front, and slows down unless bold. Who is in front is a matter of bodies: a car astride two lanes holds up both, and a bold driver goes past through any gap the car fits. Nobody moves into a car beside them, a sound driver leaves more room than a poor one, and before the road ends they fall back into lanes. So good drivers make two clean files of it, and bad ones use the whole road. **A street racer** adds 0.5: one comes for you at once, whatever the wave (never on the ridge).
- **Every car leaves tracks in that snow, and the tracks hold better** (`src/sim/tracks.js`; Jay, 23 December, having driven it: "The lane-free snow zones worked well, id like to see the cars make fresh tracks if possible, including the user car"; and "Yes for sure, better grip in the tracks"). Two dark lines run where each car's own wheels went, yours too (`three/snowtracks.js`), so a driver who wanders leaves a wandering pair. Each pass packs the snow more, and the darker a track is the better it holds: grip and braking go from 0.55 of a dry road's in fresh snow to 0.8 in a well worn track, each side of the car counting half. From 90 km/h that is a stop in 38 m against 51 m. They fill again over a couple of minutes, back to the old tracks. The traffic brakes on the same snow: a driver who reads the road well steers for the best track near their line, a poor one is out of them more, and everybody leaves more room and brakes sooner where it holds less. All the tracks are one strip of a fixed size, one draw a frame.
- **And the snow is in the steering** (`endless.js` snowSteer; Jay, 23 December, having driven the tracks: "didn't notice much difference driving on the tracks or not though. Maybe a major increase to how much snow affects your steering is needed"). Until then less grip only made the wheel turn the car a little less, the car always went exactly where it pointed, and the lane assist held it straight with the thumb off. Now the nose turns as on a dry road and the car slides after it: hardly in a worn track, over half a second behind in loose snow, which also tugs at the wheel. With the thumb off the car settles into a track near it, and in loose snow nothing holds it.
- **Deep snow** adds 1 instead (`src/sim/tracks.js` DEEP, `endless.js` SNOW.DEEP; Jay, 23 December, having driven the snow: "I think an extra deep snow road type is needed, where the tracks don't help much at all and the car slides even more if you push it without the right tire on"). Cars leave tracks there too, but they go down to more snow: grip goes from 0.44 of a dry road's to 0.5 in a well worn one. The car slides longer after its nose, and longer again the more of its grip the wheel asks for; under 50 km/h none of that is added, so driven gently any road can be got through on any tires. It has words of its own in the names (Deep Snow, Snowdrift, Buried, Snowed In), higher banks and whiter snow.
- **A snow plow** (`src/game/plow.js`, `src/sim/tracks.js` BLADE, PLOWED; Jay, 23 December: "Snow plows making the road better is good, but let's take it a step further and affect how the drivers actually interact with the road", and on the 24th "Add plows") works on about half of the snow roads, deep or not, at least one a lap where there is snow, and never on both of a pair; its road pays 0.25 less. It drives the right lane at 50 km/h and scrapes a strip 3 m wide down to the road, from its blade back (Jay, having driven it: "can it remove the snow closer to the front"), which holds 0.9 of a dry road's grip, in deep snow too, and fills in slowly: a minute behind the plow it is still good. When you turn on to the road the first 470 m of the lane are already clear, and the plow is at the end of them, so you have the strip until you catch it up. A car needs both its sides in it. There the tires are worth what they are in rain, so winters aren't needed. The drivers who read the road take the strip and queue in it, about half of them at a time, and poor drivers less; the bold go past in the loose snow, which is the only way by. The signs say it: Plowed, Cleared or Snowplow where the snow is ordinary, Dug Out or Carved Out where it is deep. `tools/verify-plow.mjs` holds it.
- **Your tires decide which roads suit you** (`src/game/tires.js`; Jay, 23 December: "We could add tire options that would let a player specialize towards a certain road type. Summers grip better out of snow, but snow offers a large multiplier, all weather/seasons can split the difference"). Every car comes on all-seasons, on a dry road the car exactly as it drives. Summer and winter sets are in the parts shop, 1,000 credits each, for every car, and fitted in the garage. Of the grip and braking a weather leaves (`conditions.js` WEATHER; Jay, the same day: "For summer I want more like +25% to dry grip and -30% on very poor roads. All season should benefit slightly from bad weather and provide no benefit to good weather"), on a dry road, in rain, in heavy rain and in snow: summers take 1.25, 1.12, 0.95 and 0.7; all-seasons 1, 1.05, 1.05 and 1.05; winters 0.88, 0.92, 0.92 and 1.45. So heavy rain is where the all-seasons hold best. The slide in snow follows from the same number. The card before an exit says "Right tires" or "Wrong tires" for each road; on all-seasons it says nothing. `?compare=tires` offers all three on one road, for testing. Checked by `tools/verify-tires.mjs`.
- **Rain** adds 0.25 and **heavy rain** 0.5 (Jay, 23 December: "we should have rain and heavy rain as well from time to time ... In heavy rain we could even have some quickly fading tire tracks, similar to snow that improve grip slightly"), on that road only, as snow does. Both also come to the highway by the season's odds (`conditions.js` ODDS), a little in winter too. Rain had the snow's old weakness, so the car now slides a little after its nose in any weather with a `trail` of its own (`endless.js` slideSteer): the same thumb goes 0.5 m past its mark in rain, 0.9 in heavy rain and 1.1 in loose snow, against 0.3 on a dry road. A highway in snow has a little of it too, so rain never holds worse than snow. Heavy rain also shuts the road off much nearer, and over 80 km/h the tires begin to ride up on the water. The cars in front clear it: their wheels leave two lines that fade in a couple of seconds and hold 0.07 of a dry road's grip more (clearedBy), read from where those cars are, so nothing is stored; drawn by the snow's own strip. Checked by `tools/verify-rain.mjs`.
- **The 16-bit look** (`src/game/sixteen/`; Jay, 24 December: "something the evokes 1990s Japanese games, something out of the SNES era", and of three pictures, "16-bit sprites"): a fourth choice on the Look button, between Night Raster and smooth 3D. The same small picture as Night Raster's with another pass over it: the palette's own bright colours with the hour's light divided out (`pass.js`, `three/stage.js` LIT), a painted sky of heaped clouds over far mountains (`sky.js`), ground in bands that run under the car, few tones and an ink line on each car, a clear blue night, and the display as the dashboard of the car being driven, one for each region (Jay, 25 December, of the blue windows it had: "basically just final fantasy buttons"; then "Dashboard, but let's change the dashboard with the car selected. We can just do it by region"): walnut and chrome for America, black rubber lit red-orange for Europe, blue-green digits for Asia (`skin.js`), with working gauges in the place of the km/h readout (Jay, 25 December: "Working gauges"): the speed, and the revs and gear of the engine that is heard, on cream dials, sport dials or lit bars (`gauges.js`, drawn by `nightraster/hud.js`). What a pixel is comes in the alpha the materials write (`nightraster/palette.js` RASTER). All of it original and built in code. `tools/verify-sixteen.mjs`.
- **The stats** (`src/game/stats.js`; Jay, 24 December: "Give me a show stats option in the menu, so I can give real feedback on performance"): "Show stats" on the car screen and STATS on the pause screen, off until turned on and remembered. While driving, one short line: the pictures a second now and the lowest full second of the run. On the pause screen and the end card, all of it, with the hitches, the game's own work, the look, the car, the screen and the build, and a button that copies it. `tools/verify-stats.mjs`.
- **The road's icons** (`src/game/roadicons.js`; Jay, 23 December, having driven the combined build: "small indicator icons that show the road conditions. So the player always knows what's affecting their driving. Not looking for a full readout, just little icons near the top of the screen, not obscuring vision"). At most three, 24 px each: the road (rain, heavy rain, snow, deep snow; the hard two in amber), green tracks while the wheels are in packed snow or a line just cleared of water, and a red wheel while the tires hold worse on this road than all-seasons would, as the exits' card says it. They follow the road under the car (`endless.js` roadUnder), and a dry road on the right tires shows none. Upright they stand under the wave, left of the throttle; sideways left of PAUSE. `tools/verify-roadicons.mjs`.
- **The same kind again** in one run pays 0.25 more each time, to 1 more at most. A pair never offers the same kind twice, so it is always a choice between keeping to your kind and the better pay.

**Each road has its own name, made from what is on it** (Jay, 23 December, having driven it: "the signs should just match the exits the player is going to take. The names should be generated and descriptive of the parameters you'll face on that route"): what stands out (its snow, its racer, or steep, winding, rolling, heavy or fast), the kind of road, and who drives there (bad drivers a Chaos or a Gamble, good ones a Cruise or a Drive), like Blizzard Ridge Cruise or Rival Truck Gamble. A road code always has the same names. `exitsAhead` in `sideroads.js` lists the exits to come with their names, for any sign on the way.

It is one run: the wave goes up by one on to the road and by one off it, and the score, the chain and the distance carry on. A rival race is called off, neither won nor lost. The heights are the highway's own climbs (`sections.js` `climbZ`), ; a side road keeps the highway's height until it is clear of it, and all the way where it is too short for hills of its own (under the sight rule's crests that takes about 2 km).

How they look is `three/surroundings.js` section 3, by `roadLooks` ({ kind, snow, deep } for a section of road): any lane section can be given a look, not only a side road.

[invented, for Jay]: the three roads and their names, every number above, taking a road by its lane and not by a button, that every road comes back, and that the highway's own right lanes lead off, so it is narrow beside them and wide between. NOT BUILT: plows on the snow roads. The old exits, which end the run, are not on a lap with side roads. A road code draws a different road than it did before side roads. Checked by `tools/verify-sideroads.mjs`.

## Street racers and drivers who swim (Jay, 23 December; a TEST BUILD, not on main)

"There's a street racer modifier but I'm not sure what it does, I never see anyone trying to swim with me. NPCs driving like you are and occasionally making accidents would add a good amount of spice to driving along."

- **A road that says "street racer"** has one waiting on it (`race.js` `raceWait`): put past the fork, out of sight, as the player comes to it in its lane, rolling slowly until the player is up with them; then "A CHALLENGER APPEARS" and the 2 km race. `EXTRAS.racers.racers` is how many, up to three raced together.
- **Drivers who swim** (`swim.js`): one to three cars of the traffic, by the wave, in lime green sports cars, want the player's speed and weave for it, trade places with the player for half a minute or so, then leave. Most of them overdo it as they go and hit somebody, far enough ahead to stop or steer, never on a road of two lanes. They judge the player's own car truly, and never slow down in front of the player in the player's lane. On every road, two lanes and snow included. A road can ask for more of them (`swimmers` on its extra).
- Checked by `tools/verify-swim.mjs` and `verify-race.mjs` section 6; `tools/measure/swim-met.mjs` says how often they are met. Every number is [invented, for Jay].

## Wanted later: drivers who swerve (Jay, 1 December; NOT BUILT)

- **Jay: "Noted that cars dont ever swerve... Look into adding this at an opportune time, would add some good visual flare and maybe even cause some pileups from a poor merge."**
- The sim's drivers only brake. A swerve is a car leaving its lane's line to avoid somebody, then returning or not. A swerve into the next lane can then cause a second conflict, and that is the pileup Jay means.
- **It depends on sim work already scoped and not built** (CLAUDE.md, DECISIONS 10.67-10.68): a car's real position off its lane (`world.realPos`, built behind a switch and off by default), and traffic that perceives by geometry rather than lane membership. Without those, a car that swerved would be seen by nobody.
- **The opportune time:** with the merge rounds, since a poor merge is the case Jay names. It is to be scoped then as its own slice, with its sim work named.

## The next intersections (Jay, 26 November)

- **"Adding roads more complex than a 2 or 4 way stop will bring this to the next level."** Jay's order: TRAFFIC LIGHTS first, then YIELD AND MERGE ("Id like to see 1 and 3 mostly"). A wide multi-lane road is not chosen yet.
- **A left turn on a plain green light (no arrow) freezes IN THE INTERSECTION** (Jay, asked and answered). The car pulls in and waits where a good driver waits, then the scene freezes there, and the player picks the gap in oncoming traffic. If the light turns, they finish the turn once it is safe.
- **Waiting in the intersection after your light has ended is a fault when it holds up cross traffic (Jay, 26 November):** "Sitting in the intersection after the light expires and impeding the cross traffic is a violation. Failure to take own right of way resulting in impeding of traffic."
  - It is derived, never authored. It arises when the player's light has ended, the way through is open (the oncoming traffic has stopped or cleared), and a cross-traffic driver with a green is held by the player's car.

## Your town (Jay, 26 November): RULED IN DIRECTION, NOT BUILT

- **The player builds a town from rewards, and it is in the first release.** Jay: "Yes the town is in the first release."
- **Rounds are played in the player's own town as it grows.** Jay: "you play your own town as it grows." The fixed test maps are a stand-in until then.
- **Building is picking a plot, not drawing roads.** Stars buy a plot in one of three sizes, small, medium or large ("3 is exactly my thoughts"). The generator (`src/map/generate.js`) fills it, joined to the existing roads, and a bigger plot is more intricate.
- **"Drive through it" is a chained, predetermined route of decisions,** with the car driving itself between them. Jay: "Chained, predetermined route." It is not free driving.
- **A plot is generated, not authored (Jay: "I agree. Fundamental change in what we are trying to deliver").** DECISIONS 10.63's "mission areas are authored" does not apply to plots.
- **A round's payout is measured from how hard the decision was,** never priced by the plot's label (rule 1 below). Jay: "Payout logic is sound, we'll adjust from there." The weights start `[invented]`.
- The reasoning, the open points and the order: [PROPOSAL-YOUR-TOWN-2026-11-26.md](PROPOSAL-YOUR-TOWN-2026-11-26.md).

## Rules that hold for every change

1. **NEVER AUTHOR THE ANSWER.** What happened in a round is what the sim's traffic did and what the player's detectors (`src/sim/events.js`) noticed. No round says "the player must wait 3 s". A round is a map plus a seed plus a car count, and when a round needs tension, the seed or the car count is chosen by a MEASURED property of the run, never typed in as a time.
2. **THE MARKING LOGIC EXAMINERS USE IS NOT PUBLIC AND STAYS OUT** (Jay). Faults come from the law and the sim. Anything that turns faults into a grade (stars, a pass) is marked `[invented]` in the code, beside the constant, until Jay rules on it.
3. **NO REACT STATE FROM THE FRAME LOOP.**
   - Measured on Jay's phone: a setState once a second inside `requestAnimationFrame` cost a 133-158 ms frame each time.
   - The world lives in refs, and readouts are drawn on the canvas.
   - React state changes only between rounds: stop the loop first, then set state.
4. **ONE IMPLEMENTATION OF ONE QUANTITY.** Do not copy a function from the sim or the map screen. Import it.
   - The scene and the drawn poses come from `sceneFor` and `actorsOf` in `src/apps/MapRoad.jsx`, as `ExamRide.jsx` already does.
   - Do NOT move those two functions: `verify-carry`, `verify-body` and `verify-preroll` read MapRoad.jsx's source text.
5. **A NUMBER IS MARKED.** Any number in a report or a comment is `[M]` (a run printed it, and say which), or `[D: from..., assuming...]` (derived).
   - Any threshold about what a driver does is `[Jay]` (with his words) or `[invented]`.
   - An instrument's own parameter is `[instrument]`.
6. **A CHECK MUST BE ABLE TO FAIL.**
   - Every negative assertion carries its own line asserting the case arose.
   - Every new check is sabotaged once, by breaking the real code, and the report says WHICH assertion fired.
   - Never loosen a check or a number to make it pass. Report the failure instead.
7. **PHONE FIRST.** 44 px touch targets, `100dvh`, safe-area insets, `touch-action: none` on the canvas.
   - Plain HTTP on the LAN has no clipboard and no wake lock; feature-test those.
   - Storage goes through `src/storage.js`, never `localStorage` directly.
8. **NO ADS, ANALYTICS OR NETWORK CALLS** until Jay asks for them.

## How to check a change

- `npx vite build` must succeed and emit both `index.html` and `play.html`.
- `node tools/verify-screens.mjs` must render the game's screen.
- `node tools/verify-rounds.mjs` is the game's own check.
- `node tools/check.mjs --direct` while iterating. Use `node tools/check.mjs` (the derived set) before saying done; it refuses with `NOTHING CHANGED` on a clean tree.
- You cannot watch the game run here: the preview delivers no animation frames. Verify by reading, by the checks, and by asking Jay to open it.

## Day or night, the headlight on every vehicle, and the shadow that stays on the road (slice 24; Jay, 4 December; BUILT)

- **Time of day is now a draw, and the dusk is retired.** `timeOf(seed)` (`src/game/daynight.js`, pure) gives day or night from the round's seed, the highway drive's and the merge round's and Endless's alike; P_NIGHT 0.35 `[invented, for Jay]`. The sim never reads it. Day: a higher, whiter sun with short shadows and a brighter sky; no beams. Night: low cool moonlight, a dark sky, lit windows, street lamps (3D); the classic look gets one multiply layer under the beams. The view-cone fog is darker than the night ground so it still reads.
- **At night every vehicle has a headlight beam, none read from the round.** Reach is max(8 m, 2 s at its speed now) `[invented, for Jay]`; it follows the route through a bend, or the body's heading for a car off its line (changing lanes). Each beam is clipped by a visibility polygon from the nose against the other vehicles' full footprints (`highway.js viewPolygon`), so a car in front throws a shadow. The beam does not know relevance, the verdict or the opening: a relevant and a not relevant car at the same speed have the same beam (verify-rounds 29.2).
- **The 3D shadow bug (Jay: "floating out of place, offset to the left, not attached").** The sun's shadow came from the visible body, which the game's body motion leans and lifts, so the shadow left the car. The body now casts nothing; an unleaned, unlifted copy of its parts (colour and depth writes off) casts the shadow instead (verify-rounds 29.5).

## A choice of car in Endless (slice 25; Jay, 4 December; BUILT)

**ASK JAY FIRST: grip, brakes, steering and size are today's car's for all five cars `[invented, for Jay]`.** A car here is only how it pulls and where it stops pulling. Handling differences are the next slice.

- **Five cars** (`src/game/cars.js`, pure data) `[invented, for Jay]`: Economy (top 150 km/h), Sedan (190), Tuner (230), Sports (280), Hyper (340), each its own paint in both looks (the Sedan keeps today's white). Endless on the title opens the choice: five buttons in a column (56 px each, fits a 360 x 640 phone), each the name, the top speed and the 0-100 time, and that car's best; the last car chosen is kept through `src/storage.js`.
- **How a car pulls:** drive per unit mass `min(A0, P / v)`, passed to the sim each tick as `input.power = drive / T_MAX` (the boost's own channel) with `input.vmax = top` and `input.drag`. **THE SIM'S DRAG (0.0025) IS ABOUT NINE TIMES A REAL CAR'S** `[D: 0.5 x 1.2 x CdA / mass, 0.0002 to 0.0004 with CdA 0.6 to 0.9 m^2 and 1100 to 1800 kg]`, which made the stated 0-100 times unreachable (the first build: 7.7 s for the Economy's stated 14 `[M]`). So each car carries its own `drag` of real-car order `[invented, for Jay: bigger for the humbler car]`, and the rest is derived: `P = top x resistance(top)` `[D]`, `A0` bisected on a fine integration of `dv/dt = drive - resistance` for the stated 0-100 `[D]`. Economy A0 3.87 / P 39 / drag 0.0004; Sedan 4.01 / 65 / 0.00035; Tuner 4.96 / 94 / 0.0003; Sports 6.86 / 137 / 0.00025; Hyper 11.69 / 192 / 0.0002. **Measured through the sim: 14.00, 9.00, 6.50, 4.50, 2.80 s to 100 and 149.9, 189.9, 229.9, 279.9, 339.8 km/h at the top `[M, verify-endless section 8]`**, held within 10% of the stated time and 3% of the stated top.
- **Three sim inputs, opt-in, absent is the old expression bit for bit** (`src/sim/player.js`; `verify-wheel` holds each tick for tick, with case-arose lines): `input.power` (the boost's), `input.vmax` replaces `V_MAX` in the clamp and its off-road quarter (`damagedTop` stays on `V_MAX`), and `input.drag` replaces `DRAG` in the resistance the throttle and its hold band pay. (The first build had a `tref` for the hold band; with per-car drag the resistance at every top is under `T_MAX`, so it is not needed and is removed.) The rounds, highway drive and merge round pass none (`verify-endless` section 9). The stop and follow marks on the slider (`aheadOf`, `followTarget`) are still in the old car's slider coordinates, so approximate for a fast car; the HUD maps a car's speed with `hudSpeed`.
- **Each car keeps its own best distance**, its own key. **Today's single best is the Sedan's** (`yourturn.endless.best`) `[invented: the nearest to the car it was driven in]`. The end card shows the car, the distance, that car's best, Again (same car) and Change car.
- **The camera widens with speed, in `src/game/` only** (`endlessZoom`, applied in `HighwayRun.js`): the road ahead at the old zoom was 119 m, 1.26 s at the Hyper car's top, 1.53 s at the Sports', 2.26 s at the Sedan's `[M, section 11]`, under 2.5 s `[invented, for Jay: the spec's]`; now at least 2.5 s at every car's top on every screen (236 m at 340 km/h). The camera then shows 303 m to a corner at the Hyper top, so each car places traffic beyond its OWN car's sight (`sightFor`: never under today's 200 m, so the slower cars 200 m, Hyper 305 m; `SIGHT_GAME` is the widest, 305). `WINDOW_AHEAD` is unchanged at 500 m; `WINDOW_BEHIND` (300 m) is now under the Hyper car's sight, so no car is placed behind it, which costs nothing as every car is slower.
- **Shaping holds at 340 km/h:** at 90% of each top the shaped count held 95, 95, 95, 95 and 93% of its target, and nothing was placed in view or within the camera's sight at the Hyper car's top (nearest 310 m) `[M, section 11]`.
- **FINDING FOR JAY: a faster car does NOT meet more traffic yet.** Cars met a minute (within 30 m), 90% of top, wave 1: Economy 15.8, Sedan 16.3, Tuner 16.3, Sports 13.5, Hyper 11.0 `[M, section 11]`. The cars met are limited by the count the wave holds, not by speed; widening the window to 1000 m met no more `[M, tools/scratch/s25-met.mjs]`. The trade he named is not in the game until the count scales with speed or speed counts toward the score. A design call, not changed.
- **THE SWIMMER LINE, RULED (planner, 4 December):** verify-endless section 2's "the swimmer holds well over the traffic around it when nothing is in its way" (bar 10 km/h `[invented]`) went red at 9.1 km/h with the swimmer in the Sedan; it read 10.9 in today's car `[M]`.
  - **One cause was real, and fixed:** the Sedan's placement sight (185 m) was under today's 200 m. `sightFor` now never goes under 200.
  - **The rest was the Sedan's `vmax` changing the oracle's own driving:** 10.1 with it omitted, and still 9.4 with the swimmer's aim capped at 33 m/s `[M]`.
  - **The ruling:** the oracle is a fixed reference driver, so verify-endless's full runs (sections 1 to 6) drive the reference car, today's car with no inputs (`newEndless(seed, { car: null })`, which the game never passes). The swimmer's aim is capped at `V_MAX`. The line reads 10.9, bar unchanged `[M]`.
  - Each of the five cars is tested at speed in section 11.

## A low chase camera, a test (slice 30; Jay, 8 December: "how low of a chase cam can we get? Low enough to show a horizon even?"; BUILT, a TEST)

**It answers two questions: is it fun, and can the phone draw it.** Behind a switch on the Endless car choice ("Low cam: on/off", kept through `src/storage.js`, `yourturn.lowcam`, **off by default**). Endless only and 3D only: with it on, Endless runs in the 3D look whatever the Look setting says (where the device can); the rounds, the highway drive and Endless without it are drawn exactly as before. All of it is in `src/game/`; nothing under `src/sim/`, `src/core/`, `src/iso/` or `src/map/` changed.

- **The camera** (`src/game/lowcam.js` `LOW_CAM`, one place `[invented, for Jay]`): a perspective camera, 60 degrees vertical, 2.5 m up and 7 m behind the car, looking at the ground 20 m ahead of the car, following the car's heading as eased as the chase camera eases it. The horizon shows (it lands 0.16 of the way up from the middle of the screen `[M, verify-endless 18.1]`). Change the four numbers in `LOW_CAM` to try another.
- **The haze** is three's linear `Fog` in the sky's colour, so day, dusk and night each get their own. **Per car, it starts no nearer than the distance the car needs to stop from its top** (slice 29's bar: 0.75 s holding speed, then the car's full brake through the stepped sim, plus half a car, up to 5 m) `[D: stepPlayerOn]`, and ends 180 m beyond `[invented, for Jay]`, so it never hides a car the player must brake for. The spec's "about 257 m" for the Longtail was `VIEW_S` 2.5 s x 103 m/s, the camera's view; the Longtail's stopping distance is 181.4 m `[D]`, so its haze is 185 to 365 m. All fifteen are in the check's output.
- **New traffic is placed beyond the haze's end plus 20 m** (`world.shapeSight`, `withLowCam(newEndless(seed, { car }))`), so no car appears where the haze is not total. The 500 m shaping window held its target (94% against 95% at the Fastback's 90% top), so `shapeAhead` was not widened; but the Fastback at 90% of its top meets 45.5 cars a minute (within 30 m) in the low camera against 53.9 in the usual one, 4 seeds x 120 s `[M, verify-endless 18.5]`: the placement band is farther out, and the cars a minute is the price.
- **Frame time, on this machine** `[M, desktop Chrome, software GL (SwiftShader), 412 x 915 at 2x, Endless at the cap of 60 cars, the Fastback, 300 frames, rAF to rAF; NOT the phone]`: the usual 3D camera 284.7 and 282.7 ms median, p90 356.4 and 331.4; the low camera 155.5 and 156.0 ms median, p90 177.4 and 188.2. The low camera was the cheaper to draw here, the ortho camera shading far more of the world. Read the counter on the phone for the real number.
- **Left out with the low camera, for this test:** the headlight beams, the view-cone fog and the horn badge (drawn in 2D over a top-down view, they do not fit a perspective one), and, because they are drawn the same way, the ghosts of cars that left the view, the name tags and route pin, and the exit signs. The cars' own lamps in 3D (`three/lamps.js`) stay and keep night readable; the HUD (slider, wheel bar, signal and horn buttons, readouts) stays. The sim still hides what the view cone hides.
- **A frame counter** is drawn on the canvas in the low camera only (top left: median and 90th percentile of the last 90 frames, in ms), so Jay can read his phone. The game had none; the usual camera still has none.
- **Checks:** verify-endless section 18 (`tools/lib/slice30-check.mjs`; alone: `node tools/lib/slice30-run.mjs`). The game's own loop is run in Node with a stand-in canvas and a stand-in renderer under the real stage (`createStage(canvas, { renderer })`, which the game never passes).

## Places along the highway (Jay, 23 December: "fill in the surrounding area with varying environment"; LIVE since 23 December, his "Put it live")

- A drawn lap passes through five places: **city** (a raised expressway), **metro** (the 401 through the suburbs), **country** (the 401 between Windsor and London), **rural** (a back road) and **forest** (hills, rock cuts, and the road winds).
- **Tunnels** (Jay, 23 December: "Add a tunnel first"): every lap has one or two, 300 to 520 m, through a forest's hill (`places.js` tunnelsFor, `three/tunnel.js`). Inside, the lamps light the road the same at noon and at midnight, daylight reaches in at the mouths, the car's sound echoes (`audio.js`) and no rain or snow falls. The truck has none: its camera stands higher than the roof. On a lap with side roads (Jay, the same day: "Tunnel was great, but rare") shorter ones, 220 to 300 m, fill the gaps, each with a hill and a short forest of its own (`places.js` FILL, `fillTunnels`): three to five a lap, the first within 4 km of the start, none beside a side road or over its signs.
- `src/game/places.js` says which place is where and how the forest winds. It is pure, and draws from its own random stream, so a road code's sections, exits and climbs stay what they were.
- `src/game/three/site.js` knows where the pavement is, `places.js` builds what stands there, `woods.js` draws the trees, `kit.js` holds the one material, `horizon.js` paints the far strip, `placelife.js` moves the oncoming cars.
- **Nothing solid stands within 2.2 m of the pavement, and the land never rises over it.** `tools/verify-highwayplaces.mjs` holds both.
- Only the low camera draws places: from overhead a tower would hide the road.
- To find how far round the lap a point is on a winding road, pass the lap: `uOf(x, y, lay)`.

## Language

North American road terms, American spelling: intersection, curb, crosswalk, yield, turn signal, color, center. Ontario's "licence" for the noun.
