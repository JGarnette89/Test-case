# Slice 34: the 53-foot truck to drive in Endless (C1) (9 December 2026)

## 1. Why, and what Jay asked

- **Jay, 4 December** (SCOPE-endless-vehicles.md, rulings 4): "For now I'd just like to see how the trucks are to drive, if it's fun we could expand to a delivery mode complete with backing."
- **Jay, 9 December:** "go ahead with the Sport sedan steering overshoot, then the truck."

So this slice is the 53-foot tractor-trailer as one more choice in Endless, and NOTHING MORE. It has no delivery, no backing, no oversized load and no new score. The run, the waves, the chain, the horn and the end are all as for a car.

It builds on slice 33, where Endless's wheel sets a sideways speed and letting go settles the car into a lane. The truck uses that law with its own grip.

## 2. What the truck is [invented, for Jay, every number]

- **Body:**
  - tractor 6.5 m long, 2.6 m wide, 3.6 m tall;
  - trailer 16.2 m (53 ft), 2.6 m wide, 4.1 m tall;
  - the hitch (fifth wheel) 1.5 m ahead of the tractor's rear;
  - the trailer's kingpin 1.0 m behind its front;
  - overall about 21.7 m [D: 6.5 + 16.2 - 1.5 + 0.5].
- **Speed and pull:** top 120 km/h, 0-100 in 28 s, drag of the Economy tier's order or more. Derive P and A0 with `deriveCar`, as the cars' are, and say what `exact` came out.
- **Brakes and grip:**
  - brake 4.5 m/s^2;
  - grip 3.5 m/s^2 (0.36 g: a loaded trailer's rollover margin, not a car's tyre limit).
  - Through slice 33's law that gives a sideways speed of `VY_MAX x 3.5/6`, about 2.3 m/s, so a lane change takes about twice as long as in the Sedan.
  - `brakeAt`'s speed-growing brake (slice 29) applies as to the cars. Say what the stopping distance at the top then is.
- **In the choice screen:** its own row under the cars' tiers, "Truck: 53-ft rig". Use bars on the same scales, its own key `scoreKeyOf("rig")`, and a paint of its own (a cab colour, a white trailer).

## 3. The sim change (the reason this is its own slice): the player's body as data

**FIRST, before changing any code: inventory every reader of the player's size.** That means every place the sim assumes the player is today's car (CAR.length / CAR.width, HALF_W, DISC_AT / DISC_R, `vehicleOf(me)` falling back to car, START_NEAR, FOLLOWS_CLOSE, and so on). Search src/sim and src/game. Write the inventory into this file under "Inventory" as a table:

| file:line | what it reads | does a 22 m rig need it changed? | how |
|---|---|---|---|

Known readers, from SCOPE section C:
- contact (`contact.js playerContact`, through `driverPose` and player.js `touching`/`separation`/`discs`; discs already chain for a body longer than 4.5 m);
- lane location (`locate.js`, `RELOCATE_BEYOND`);
- the grass (`onPaved`, `HALF_W` in player.js);
- the traffic's view of the player (the player is an actor in `world.actors`; the traffic reads `vehicleOf(a)` by `a.kind`, so a player with no kind is a car to them);
- `struckFromBehind` and the cut-in rule (`HALF_W`);
- the stand-ins of `withDriver`/`shadowsOf`;
- `placePlayer`'s clear start;
- the camera and the 3D draw.

**The route I recommend.** Prove or refute it against the inventory before building:

1. **`me.body`, absent meaning today's car.** For the rig, set it to `{ kind: "rig", tractor: {length, width, height}, trailer: {length, width, height, hitch, kingpin} }`.
   - Every reader in the inventory that needs it reads `me.body` with today's constants as the fallback.
   - A run with no body must be bit-for-bit today's: the `car: null` fingerprint (`tools/lib/slice31-fp.mjs`) and a car run's fingerprint must equal 7e8fcef's.
   - A NEW ROW IN `VEHICLES` (traffic.js) is acceptable only if the traffic never draws it as one of its own arrivals.
2. **The trailer is articulated, by the standard kinematic trailer model:**
   - the hitch point is on the tractor's axis;
   - the trailer's heading `theta` obeys `dtheta/dt = (v / Lt) x sin(psi_world - theta)`, with Lt the kingpin-to-rear-axle distance (say what you take; about 12.5 m for a 53 ft trailer [D: tandem axles near the rear]);
   - the trailer's centre is from the hitch along `theta`.
   - Carry `theta` on `me`, step it in the same tick as the tractor (drive.js `stepDriver` or player.js, the one place the player is stepped), and give a pure `trailerPose(me, course)` beside `driverPose`.
   - Where the road bends (the loop is a stadium), the trailer off-tracks inside. That is real and it is the point.
3. **Contact:** the player's solid is BOTH bodies. `playerContact` tests the trailer's pose too.
   - A touch by the trailer is the player's contact like any other, and ends the run in Endless.
   - `afterContact`'s push-out may treat the rig as the tractor alone for now. If you do, say so in the report.
4. **The traffic sees the trailer:** add it to the world as a stand-in actor in `withDriver`, as `shadowsOf`'s stand-ins already are (`player: true`, `shadow: true`, `noRight: true`). Place it on the lane its centre is in, at its own along-route position.
   - So a car behind the rig follows the trailer's tail, and a car changing lane sees it.
   - Check that the traffic's following and lane-change code treat a `player`+`shadow` actor as solid, and that `playerContact` skips it as the player's own (it skips `a.player`).
5. **The traffic's view of the tractor:** with a body, the player actor carries `kind` or the dimensions so `vehicleOf` gives the tractor's size, not a car's.
6. **The clear start (`placePlayer`):** clear of the whole rig, using its length.
7. **Grass and edge:** the run ends when the TRACTOR's centre leaves the paved road, as for a car. The trailer is not judged for it in this slice. Say so.

## 4. The game layer

- **`cars.js`:** the rig as a vehicle with its numbers, kept out of the fifteen's tier arithmetic and bars span (or say why including it is right). It needs `inputsOf` and `sightFor` (placement beyond sight at its top).
- **`endless.js`:** a run with `car: "rig"` gives `me.body`. Slice 33's law runs with the rig's grip.
- **Drawing:**
  - **3D (three/actors.js and the player's draw):** a cab and a separate trailer, each at its own pose.
  - **Top-down** (the canvas, iso/draw.js through the game's own draw path): the same two boxes. Do it in src/game if it can be, and say if it cannot.
  - **Every part is drawn inside the body the sim touches with.**
- **The low cam:** a camera 9 m behind the cab looks straight into the trailer. For the rig, put the camera where it sees over the trailer:
  - derive the height and distance so the road 20 m ahead of the cab is visible over the trailer's 4.1 m roof from behind it [D, and the numbers you chose, invented, for Jay];
  - or put it at the cab, if that reads better. Render both and say which you picked.
  - Renders: the rig in the low cam and in the usual camera, at 412x915 at 2x, in the scratchpad you are given (`tools/scratch/s34-*.png` in your worktree).

## 5. Checks (`tools/lib/slice34-check.mjs` and `slice34-run.mjs`, run as a verify-endless section; plus whatever sim checks your inventory says are reached)

Expectations are stated literally and every number marked. Each negative line has its case-arose line directly above it.

1. **Untouched:**
   - a run with no body is bit-for-bit today's (fingerprints for `car: null` and for `car: "fastback"`, against 7e8fcef + slice 33);
   - verify-contact, verify-locate, verify-start, verify-drive and verify-crashes still pass (run them).
2. **The trailer follows:**
   - **Straight road:** after 10 s the trailer's heading is within 0.5 degree of the tractor's, and its centre lies on the tractor's axis behind the hitch at the stated distance within 5 cm.
   - **Lane change:** the trailer's peak heading lags the tractor's, and its sideways step ends within 0.3 m of the tractor's lane.
   - **The loop's bend:** the trailer's centre is inside the tractor's track (off-tracking), and by a number you print [M].
3. **Contact sees the trailer.** Place a stopped car where only the trailer will meet it. Contact fires, with the actor named.
   - **Case arose:** the tractor's discs never touch that car.
4. **The traffic sees the trailer:**
   - a car placed behind the rig follows the trailer's tail, never inside it, with its gap measured from the trailer's rear;
   - over a run, no traffic car's body overlaps the trailer's except at a recorded contact;
   - **Case arose:** a car was behind the rig within 40 m for at least 10 s.
5. **The rig in Endless:**
   - a 3 minute run driven by the swimmer with `car: "rig"` on seeds 1 to 3, with its distance and how it ended printed [M];
   - the rig's top and 0-100 measured against the stated 120 km/h and 28 s.
6. **The choice:** the rig is offered, its score key is its own, and a stored score for it survives a reload (as the cars' are held).

**Sabotage each new line**, restore by SHA-1, and record in a table which lines fired:
- the trailer removed from contact;
- the trailer's stand-in removed;
- `theta` frozen to the tractor's heading (a rigid rig);
- the body ignored (a car's discs for the rig).

## 6. Gates

This changes src/sim, so before it ships run `node tools/check.mjs --all` in the worktree, detached and alone:

`nohup setsid bash -c "node tools/check.mjs --all > LOG 2>&1; echo EXIT \$? >> LOG" &`

It takes a long time; wait with a background until-loop, and never use foreground sleep. Also run verify-rounds ALONE and detached (`node tools/verify-rounds.mjs`, about 35 minutes), because `--all` caps it, if Game.jsx changes (it will: the choice screen). Run it before or after `--all`, never during it. Also run `npx vite build`.

## 7. Report (under 40 lines)

- The inventory's count, and what you changed against what you left.
- Every check line's number.
- The sabotage table.
- The gates, with their EXIT lines.
- The renders' paths.
- Anything the spec did not foresee: especially anywhere the recommended route was wrong.

Commit in the worktree. Do not push.

---

## AMENDMENT 1 (10 December, before the build): what slice 33 shipped changes

Slice 33 shipped with two of Jay's rulings that the truck must keep:
- **The soft wall** (amendment 1): holding the finger toward the edge stops the car on the outermost lane centre, through intersection boxes too.
- **Carry on to the next lane** (amendment 2): letting go mid-slide never turns back. If the car cannot stop on the lane it is passing, it settles in the next lane over.

Both are in `src/game/sideways.js`, and their lines are in `tools/verify-sideways.mjs`.

1. **Checks go in their own file, `tools/verify-truck.mjs`, not in a verify-endless section.** verify-endless passed alone in 1187 s against its 1200 s cap [M, slice 33 review], so any section added to it will time out. Confirm `node tools/affected.mjs --why verify-truck` selects the file for a change to your truck files, and paste the output.
2. **The truck goes through the same controller, with its own grip.** Add to the truck's checks:
   - Hold the finger toward each edge for 6 s. Measured bar: neither the tractor nor the trailer is ever off the paved road. The trailer's worst point past the outermost lane centre is printed [M] and has no bar yet [for Jay]. Case-arose: the tractor reaches within 0.3 m of the outermost centre.
   - Let go at full slide. The truck never travels back more than 0.1 m [invented, for Jay, slice 33's bar], and settles within one lane of the stop point. Case-arose: at least one release has a lane centre inside the stopping distance.
   - If the trailer swings off the road where the tractor would not, report it with the numbers. Do not change the wall's law for the truck without asking.
3. **verify-sideways must still pass unchanged.** It is in the gates below, through `--all`.

---

## AMENDMENT 2 (10 December): slice 33 is reverted, so amendment 1's steering items are void

- Jay rejected slice 33 in play ("feels like the car is driving itself") and ruled "Leave it as it was". Slice 33 was reverted in f9310e5.
- **The truck steers with the OLD steering:** the lane assist and the side-step, as before slice 33, with the truck's own grip. Where section 1 or 3 of this spec quotes slice 33's law (`VY_MAX`, the settle), read it as the old steering at the truck's grip, and state the truck's lane-change time [M].
- **Amendment 1 item 2 (the wall and the carry-on lines) is void.** Replace it with:
  - Hold the finger toward an edge. Print where the tractor and the trailer each leave the paved road, and how long after the hold began [M]. There is no bar [for Jay]; the old steering lets any car leave the road.
  - In a lane change, the trailer stays within 0.3 m of the tractor's lane once the change ends. Unchanged from section 5.
- **Amendment 1 items 1 and 3 still stand:** the checks go in `tools/verify-truck.mjs`, and verify-endless is at its cap. verify-sideways no longer exists.

---

## Inventory (the build, 14 December): every reader of the player's size

Searched src/sim and src/game for CAR.length / CAR.width, HALF_W, DISC_AT / DISC_R, vehicleOf / lenOf, START_NEAR, FOLLOWS_CLOSE, HALF_LEN, WHEELBASE. Readers that only ever see traffic actors (buses.js, corner.js, courtesy.js, intersection.js, most of crossing.js and lanechange.js) read `vehicleOf(a)` of the car in front of them; they now get the rig's size wherever the rig is that car, through the one change in row 1, and are not listed one by one. 21 readers; 12 changed, 9 left.

| file:line | what it reads | does a 20 m rig need it changed? | how |
|---|---|---|---|
| sim/traffic.js vehicleOf | `VEHICLES[a.kind]`, car when absent | yes: the traffic must see a 6.5 m cab, not a 4.5 m car | `a.dims` first, then the kind's row (no new VEHICLES row, so verify-body needs no BODY row and the traffic never spawns one) |
| sim/crossing.js:3231 poseOf | the player's pose and `vehicleOf(actor)` | no: reads the dims; the trailer stand-in's `noLane` + `at` gives its own pose | none |
| sim/drive.js stepDriver | steps the player | yes: the trailer's heading is stepped in the same tick | `stepTrailer` after the tractor, rig.js (tractrix) |
| sim/drive.js withDriver | appends the player | yes: the traffic must see the trailer | appends `trailerStandIn` (player, shadow, noRight, on the lane its centre is in) |
| sim/drive.js:528-544 placePlayer, START_NEAR | clear start around the player's centre | yes: clear of the whole rig | nearest distance to the body's axis segment, and the reach test from the trailer's rear |
| sim/contact.js:90 playerContact | `driverPose`, `touching` | yes: both bodies are solid | every part (cab, trailer) tested; the contact says which part; parked cars and people too |
| sim/contact.js:42,106 rearStruck, cut-in | HALF_W | yes: a 2.6 m cab | the body's half-width passed in |
| sim/contact.js afterContact | push-out of the player | not for this slice | the cab alone is pushed out; a trailer touch still ends the run (it is a contact) |
| sim/player.js:417 discs | the pose's length | no: a pose longer than 4.5 m already chains discs | none (the cab and trailer poses carry their lengths) |
| sim/player.js:353 | HALF_W, the lane line crossing | no for this slice: only marks when the body is across a line | left: the cab is across 0.4 m sooner than it says |
| game/endless.js onPaved | the cab's route offset | no: the run ends when the TRACTOR leaves the road; the trailer is not judged in this slice | left; verify-truck section 8 prints both |
| game/endless.js:105 aheadOf, drive.js:674 headwayOf | `lenOf(me)` | no: reads the dims (6.5 m) | none |
| game/merge.js:68,75 | `lenOf(me)` about the cab's centre | yes in principle (a car behind should be judged from the trailer's rear) | left: Endless's slip road is the only merge, and the swimmer passes; said in the report |
| game/highway.js gapOpen (lanechange.js gapFor) | the player as a car-sized twin | yes in principle (the trailer needs a longer gap behind) | left: the player judges their own gap; the stand-in moves lanes with the trailer's centre |
| game/chain.js:135 near misses | `poseOf` | no: the cab's size; a trailer near miss does not score | left |
| game/lowcam.js HALF_LEN, LOW_CAM | the car's half-length and the camera | yes: the camera sat inside the trailer | RIG_CAM (10 m up, 24 m back), the haze from the cab's 3.25 m nose |
| game/HighwayRun.js the player's draw entry | `actorsOf`'s one entry | yes | game/rigdraw.js: the cab ("rigcab") at its size, the trailer its own entry |
| game/three/actors.js buildVehicle | kind, length, width | yes | "rigcab" and "trailer" kinds; a trailer has no head lamps |
| iso/draw.js (2D look) | kind, a car's fixed box | yes | "rigcab" and "trailer" drawn as boxes of their own sizes |
| game/beam.js beamsOf | every vehicle pose | yes: a trailer has no head lamps | the trailer is skipped |
| game/Game.jsx CarChoice, cars.js barsOf | the fifteen | yes: the rig is offered on its own row | CHOICE_IDS, its own score key, bars floored at 0.04 |
