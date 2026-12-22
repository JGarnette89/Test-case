# SCOPE: Endless vehicles: handling, unlocks and upgrades, the truck (planner, 4 December 2026). NOT BUILT

**Jay (4 December):**
- "I'd like to see 5 different levels of car, one beyond sports (super/hyper) and a tuner category between sedan and sports."
- "I see this expanding into letting players unlock the cars as they go, and upgrade them as they see fit."
- "Also a 53 foot truck, or a super oversized load would be interesting as options as well."

Slice 25 builds the five cars, which differ by power and top speed only. This file is the order after it. Each step is its own slice and spec.

## A. Handling per car (next)

- **The sim change:** two more opt-in inputs in `src/sim/player.js`, read exactly as `power` and `vmax` are, and absent meaning bit-for-bit today's car:
  - `input.grip`, replacing `GRIP` (and the scrub band scaled with it);
  - `input.brake`, replacing `BRAKE_MAX`.
- **Per car `[invented, for Jay]`:** the Economy car corners and stops worst, the Hyper car best. Steering lock and size stay today's.
- **Check:** each car's stopping distance from 100 km/h and its steady-state cornering limit, measured against its stated values, with the order holding.
- **Cost:** small. It is the same pattern as `vmax`.

## B. Unlocks and upgrades (after A; needs Jay's rulings first)

- **The idea:** the cars are earned in order, and each car can be upgraded in engine (power), tyres (grip) and brakes, within a ceiling below the next car's, so a new car is always worth unlocking.
- **What already exists:**
  - a wallet through `src/storage.js` (`src/sim/money.js`);
  - each car's best distance (slice 25).
- **Jay's calls before it is built:**
  1. **What unlocks a car:** a best distance with the car before it, total distance driven, or money?
  2. **What upgrades cost, and what earns it:** distance in Endless, or the set's results too?
  3. **Can an upgrade be undone or sold?**
- **Cost:** moderate. It is all game layer (a garage screen, a save format, prices), plus a check that no saved state can unlock out of order.

## C. The 53-foot truck and the oversized load (largest; after A)

- **What it needs that a car does not:** the player's BODY is today's car in the sim. Its half-width (`HALF_W`), length and wheelbase are constants in `src/sim/player.js`, and contact, lane location (`sim/locate.js`), the grass and the traffic's perception of the player all read them.
  - **A 53-foot trailer** is a tractor-trailer about 22 m long and 2.6 m wide `[D: a 53 ft (16.2 m) trailer plus a tractor of about 6 m]`.
  - **An oversized load** is wider than a lane `[invented: about 4.3 m]`.
- **The sim change:**
  - the player's dimensions as data on the player (`me.body`), read everywhere the constants are now, with absent meaning today's car;
  - an articulated trailer: a second body hitched behind, following the tractor's path, as the traffic's trucks already span their path as a rigid body.
  - This touches contact, locate and the traffic's view of the player: it is a sim slice of its own, with its own checks, and `--all` before it ships.
- **What makes it a game:**
  - the truck cannot swim through gaps a car can;
  - the oversized load takes more than its lane, so the traffic has to give it room (the sim's drivers already avoid what they see by geometry, DECISIONS 10.68);
  - a different score may fit better (distance without contact, or a delivery).
- **Jay's calls before it is built:**
  1. Is the truck an Endless option like the cars, or its own mode with its own goal?
  2. For the oversized load: escort vehicles, a pilot car, or none?

## JAY'S RULINGS (4 December)

1. **Currency `[Jay]`:** "We could use the stars gained from playing as currency for upgrading."
   - Stars are already earned per round (the set's results), so B needs no new currency.
2. **Unlocks `[Jay]`:** "reaching a certain distance will unlock the next tier of car, as the higher tiers will travel further distances faster so the unlock rate will stay consistent."
   - A tier is unlocked by a best distance in the tier below it.
   - The thresholds are to be set so the TIME to unlock stays about the same at each tier `[invented, for Jay]`. They are measured, not guessed: the swimmer's distance a minute at each car's top.
3. **More ways to score in Endless `[Jay]`:** "like a near miss adds to your score chain that gives currency."
   - A near miss is a pass within a small clearance of another vehicle, without contact `[invented, for Jay: the clearance]`.
   - Near misses build a chain; the chain pays stars.
   - Open question: what breaks a chain (contact, time, or a quiet stretch)?
4. **The truck first, as a drive to try `[Jay]`:** "For now I'd just like to see how the trucks are to drive, if it's fun we could expand to a delivery mode complete with backing."
   - C's first step is the 53-foot tractor-trailer as an Endless vehicle and nothing more.
   - The delivery mode with backing waits on Jay saying it is fun.
5. **The oversized load `[Jay]`:** "Oversized loads with an escort would be great, I'd like to see this go from highway to off-highway (the police/escort directing you) though to challenge the skills of the drivers in both scenarios."
   - An escorted load that leaves the highway onto local roads, with the escort or police directing the player's moves.
   - That fits the exam mode's direction machinery: an instruction given in time to be followed.
   - It comes after the plain truck.

**Order after slice 25:**
1. A (handling per car).
2. C1 (the truck to drive in Endless).
3. B (unlocks by distance, upgrades for stars, and the near-miss chain).
4. Then, on Jay's word: the delivery mode with backing, and the escorted oversized load.

## JAY'S RULING (6 December): handling per car

"Higher car tiers definitely need better braking and steering, I see breaking it down into 3 categories per level even."

- **Every car is rated in three categories:**
  - power (acceleration and top speed, built in slice 25);
  - braking (`input.brake`);
  - handling (`input.grip`, plus steering response).
- **Each category rises with the tier,** Economy worst and Hyper best.
- **The same three categories are the upgrade slots in B:** engine, brakes and tyres/steering. A car upgraded in one category stays below the next tier's rating in that category.
- **The car choice shows the three categories per car,** as bars or levels. Speed and 0-100 stay as they are shown now.
- **The values per tier are `[invented, for Jay]`.** SUPERSEDED: the 40-30 m and 0.8-1.2 g first written here are replaced by the table in the next section, which is anchored to today's car.
- **Measured per car in its check `[M]`:** the stopping distance from 100 km/h, and the steady cornering limit.

## JAY'S RULING (6 December, clarified): three cars per tier, each strongest in one category

"Write out a few different vehicles per level, this is what I meant by splitting into three. For example, 3 different choices in the sedan category that each look different and offer different top stats (for example one will be able to max out speed, the other braking and the other handling as an example) for players to cater to how they end up playing the game."

**So there are 15 cars: five tiers, three cars in each.** Every car in a tier is a specialist in one of the three categories: speed, braking or handling. There is no balanced car in the choice.

### The rule that makes the numbers `[invented, for Jay]`

- **Each tier has a base in each category.** The Sedan's base is today's car exactly: brakes `BRAKE_MAX` 7.5 m/s², grip `GRIP` 6.0 m/s² (0.61 g), 190 km/h. The rounds keep today's car, so the game's feel is anchored to it. Each tier steps up 1.0 m/s² in braking and in grip.
- **A specialist is half a tier step above base in its lead category, and a quarter step below base in the other two.**
- **So a specialist never reaches the next tier's base** in its lead category. A higher tier is always better overall, and choosing within a tier is a trade-off, not an upgrade.
- **Stop** is the distance from 100 km/h, braking alone, as v²/2a `[D: from the brake decel, assuming no reaction time and no road drag]`. The check measures it `[M]`.
- **Grip** is the steady cornering limit. The check measures it too `[M]`.

| Tier | Car | Lead | Top km/h | 0-100 s | Brake m/s² (stop) | Grip m/s² (g) |
|---|---|---|---|---|---|---|
| Economy | Hatch | speed | 170 | 11.5 | 6.25 (62 m) | 4.75 (0.48) |
| Economy | Wagon | braking | 140 | 15.0 | 7.0 (55 m) | 4.75 (0.48) |
| Economy | City car | handling | 140 | 15.0 | 6.25 (62 m) | 5.5 (0.56) |
| Sedan | Fastback | speed | 210 | 7.8 | 7.25 (53 m) | 5.75 (0.59) |
| Sedan | Estate | braking | 180 | 9.6 | 8.0 (48 m) | 5.75 (0.59) |
| Sedan | Sport sedan | handling | 180 | 9.6 | 7.25 (53 m) | 6.5 (0.66) |
| Tuner | Winged hatch | speed | 255 | 5.5 | 8.25 (47 m) | 6.75 (0.69) |
| Tuner | Big-brake coupe | braking | 220 | 7.0 | 9.0 (43 m) | 6.75 (0.69) |
| Tuner | Widebody | handling | 220 | 7.0 | 8.25 (47 m) | 7.5 (0.76) |
| Sports | GT | speed | 310 | 3.7 | 9.25 (42 m) | 7.75 (0.79) |
| Sports | Mid-engine | braking | 265 | 4.9 | 10.0 (39 m) | 7.75 (0.79) |
| Sports | Roadster | handling | 265 | 4.9 | 9.25 (42 m) | 8.5 (0.87) |
| Hyper | Longtail | speed | 370 | 2.4 | 10.25 (38 m) | 8.75 (0.89) |
| Hyper | Air-brake | braking | 325 | 3.0 | 11.0 (35 m) | 8.75 (0.89) |
| Hyper | Aero | handling | 325 | 3.0 | 10.25 (38 m) | 9.5 (0.97) |

- **Power** (`A0`, `P`, drag) is derived per car from its 0-100 and top, as slice 25 did.
- **The names are placeholders,** descriptive on purpose: no real model names. Jay names them.
- **Real cars stop shorter** (35-40 m from 100 is ordinary) and corner harder. The table follows today's car so the rounds and Endless feel alike. Moving every number up is one change to the tier bases, and it is Jay's call.

### How they look

- **Each car is drawn differently in both looks:** its roof line and height, a wing or none, an open top, wheel size, and its own colour.
- **Every car is drawn inside today's car's footprint** (4.5 by 1.8 m), because that is the body the sim uses for contact. A car drawn longer than it touches would lie about what hit what (CLAUDE.md item 6). Different sizes wait on the player's body as data (C1).
- **Style by lead:**
  - speed cars are low and long-looking, with a spoiler or wing;
  - braking cars are upright or wide, with big wheels;
  - handling cars are short-looking, wide-tracked, or open-topped.

### The choice and the bests

- **The car choice on a 360 px phone:** five tier rows, each with three cards of 44 px or more. Each card shows the name, top speed, 0-100, and three bars (speed, braking, handling).
- **Each of the 15 cars keeps its own best.** A tier's unlock reads the best of any car in the tier below (Jay's unlock ruling).

### Questions for Jay

1. **Within a tier, are all three cars unlocked together,** or one first and the other two for stars?
2. **Today's best was driven in today's car,** which is none of the three Sedans. Should it become the Sedan tier's best, so it still counts toward unlocking the Tuner?
3. **The Hyper Longtail at 370 km/h is 103 m/s.** The Endless camera and the placement of new cars were measured to 340. The build re-measures them at 370, and widens them if needed.

### What this changes in A

- **The sim change is the same:** opt-in `input.grip` and `input.brake`.
- **`cars.js` becomes 15 rows,** and the car choice is redrawn.
- **The check holds:**
  - each car's measured stop, grip, 0-100 and top against its row;
  - the tier order on every category's base;
  - no specialist reaching the next tier's base in its lead.
- **The upgrade ceiling in B** becomes: no category is upgraded past the next tier's base.

## JAY'S RULINGS (7 December): unlocks, visible upgrades, and the cross-tier bonus

1. **A tier's three cars unlock together `[Jay]`:** "They unlock together."
   - This answers the first question above.
   - The second (where today's best goes) is still open.

2. **Upgrades show on the car `[Jay]`:** "they upgrade visually (or the player is given visual upgrade options) as the upgrade tree is filled out so the player can see their progress. Having one fully upgraded car sitting beside a base looking one will encourage them to play both."
   - **Each upgrade level in a slot adds a visible part:**
     - engine: an intake or a hood scoop, then exhausts;
     - brakes: bigger wheels and calipers;
     - handling: a lower stance, then a splitter or wing.
   - The player can choose among a few looks per level `[invented, for Jay: two or three]`. The look never changes the stats.
   - **Planner's conditions:**
     - **A part only shows when it is true.** A big-brake look means the brakes are upgraded. This is the rule that a tell must be true, applied to the garage.
     - **Every part is drawn inside today's car's footprint,** for the same reason as the body styles: the sim's contact body.
     - **The car choice shows each car as upgraded.** That is where the fully upgraded car sits beside a base one.

3. **A fully upgraded car gives a bonus to one car in the next tier, across archetypes `[Jay]`:** "having a fully upgraded car provides a bonus to one car in the next tier, and these bonuses would be cross-archetype to encourage players to max out all the cars."
   - **The mapping is a rotation, so every car in the next tier gets exactly one bonus `[invented, for Jay]`:**
     - speed car → the next tier's braking car;
     - braking car → the next tier's handling car;
     - handling car → the next tier's speed car.
   - **The bonus carries the giver's identity:** it is one free upgrade level in the giver's category, given to the receiver.
     - Example: a maxed Economy Hatch (speed) gives the Sedan Estate one free engine level.
     - It always lands in one of the receiver's two weaker categories.
   - **Planner's conditions:**
     - **The bonus IS an upgrade level,** not a separate stat modifier. It counts toward the receiver's tree, shows its part, and is held under the same ceiling (the next tier's base). There is one mechanism for "this category is better", not two that can disagree.
     - **It takes effect when the giver is maxed,** including on a receiver already partly upgraded.
     - **The Hyper tier has no next tier.** A fully upgraded Hyper gives no bonus. Its reward is how it looks, and a star mark on its card `[invented, for Jay]`.
     - **"Fully upgraded" needs a tree size.** Three levels per slot `[invented, for Jay]`, so nine per car and 135 across all 15.
       - Within a level, the steps are sized to each category's room: half a tier step in the lead category, a tier and a quarter in the other two.
       - The star prices must make the whole tree reachable in a stated number of hours of play. That is measured when B is built, never guessed, and the hours are Jay's call.

**Assessment (planner):** no objection to either.
- Both are part of B (unlocks and upgrades), not new features. They give the upgrade tree a reason to be filled across all 15 cars, which is what Jay is asking for.
- **The one risk is the grind.** It is held by the prices being measured against hours of play, and by every upgrade staying under the next tier's base, so a maxed car never makes the next tier pointless.

**Today's best `[Jay, 7 December]`:** "Don't worry about preserving the best score from the past build."
- When the 15 cars land, every car starts with no best.
- The old single best and slice 25's five per-tier bests are not migrated, and the build may delete their storage keys.
- This answers the last open question above.

## JAY'S ANSWERS (8 December)

1. **Traffic thickens `[Jay]`:** "Yes, traffic gets thicker and thicker. We need to find a way to allow the user to clear up the road (power up? Horn working a few times a minute?)"
   - **Two parts:**
     - the traffic thickens with the run, as the waves do now;
     - it is also held up with the player's speed, so a fast car does not meet less (slice 25 measured the Hyper meeting about a third fewer a minute than the Sedan).
   - The 60-car cap stays: it is the phone's budget.
   - **Clearing the road, planner's recommendation: THE HORN, with charges `[invented, for Jay: 3 charges, one back every 20 s]`.** The sim already has a player horn that reaches the driver ahead (verify-greens). In Endless a honk asks the car ahead in the player's lane to move over. It moves only by the sim's own lane-change rules: a gap it judges, keep-right if it knows it, its own steering.
     - So a honk is a request, not a magic clear. A sound driver pulls over quickly, and a poor or stubborn one may not.
     - That is the road "visibly full of people making decisions" (DECISIONS 10.41), not a power-up that deletes cars.
     - It is a driving act, so it needs no new kind of object on the road.
2. **What breaks a near-miss chain `[Jay]`:** "All 3 would break a chain": contact, a time limit, and a quiet stretch.
   - Contact ends the run anyway, unless revived.
   - The time limit: the chain must be added to within a window `[invented, for Jay: 5 s]` of its last near miss.
   - The quiet stretch: no car within the near-miss clearance for that time.
   - Built with B.
3. **Three light levels `[Jay]`:** "Add a Dusk light level, so users get one of 3 each time."
   - Day, dusk and night, a third each `[invented, for Jay]`, drawn per seed as `timeOf` does now.
   - Dusk is the light between: a low warm sun, long shadows, beams on and fainter than at night.
4. **The "2s" bubble, explained to Jay (8 December):** slice 5's badge in the intersection rounds. On an uncontrolled through road, a car you must wait for shows its seconds to the conflict ("2s").
   - It marks out who to wait for, the same tell Jay had removed from the headlights. It belongs to Your Turn, not Endless.
   - Waiting on his call.
5. **The merge round's forgiving noSignal rule:** "Leave this for now."

**Next slice after 26 (slice 27):** the horn that clears the road, traffic held up with speed, and dusk.

## 22 December 2026: regions and shared parts

- **Regions replace the makes** (Jay: "Instead of three brands, let's do regions. America, Europe and Asia ... we just put the cars we like, rather than create brands"; "Your picks" on the plan). One car per region per tier; America keeps speed, Europe braking, Asia handling, so every stat is unchanged. Each car is drawn from a real one (looks only; no real make or model name in the game): America Fiesta ST, Mustang EcoBoost, Mustang GT, Corvette C8, Ford GT; Europe Golf, Golf GTI, M2, 911, McLaren P1; Asia Civic hatch, WRX, Civic Type R, GT-R, Lexus LFA. Model names (Gust, Grimsel ...) and ids kept. cars.js REGIONS, build_cars.py.
- **Shared parts replace bought levels** (Jay: "players can instead buy parts that fit specific slots shared on some cars. For example, a turbo could fit on a few different cars"; "I'd like to see some parts passed down ... when it makes sense"). parts.js: street parts fit all, sport parts fit a family (engine, wheel size, engine position), race parts are made for a tier and also fit the tier below, on sale once their tier is open. Owned once, one car at a time, moved free. A part's grade is the slot's level, so the ceiling holds. Old levels become parts. All prices [invented, for Jay].

## 22 December 2026, later: the garage (no tiers)

- Jay: "get away from the tiers entirely and strictly just gate cars behind the user spending credits. Better cars can cost more without being forced to meet a certain standard ... offer as many as possible and let them grind directly towards them"; "choose a region, and then see all the cars from that region ... blacked out like a locked character"; parts "bought from a parts screen (that will show compatible vehicles) separate from the car selection screen"; the car screen "more like a garage". He picked "Garage first" (models rebuilt after).
- 24 cars, 8 a region, each with its own stats and price (cars.js ROWS; garage.js). Free: Gust (America), Grimsel (Europe), Kestrel (Asia). Prices 1,500 to 35,000 credits [invented]. Old ids kept for 15 of them; a car the old ladder opened stays owned. Each car is drawn with one of the 15 old Blender bodies (`body`) until its own model is built.
- Lineup (inspiration only, no real names): America Fox-body Mustang, Grand National, Corvette C2, '69 Camaro, Cobra, Hellcat, Viper, Ford GT; Europe Golf GTI Mk2, E30 M3, Quattro, 190E Evo, 911, Countach, F40, McLaren F1; Asia AE86, Miata, Lancer Evo, Impreza 22B, RX-7, Skyline GT-R, Supra, NSX.
- Tiers are hidden: `tier` is a class that sets drag, the sound's layers and the rival's car only. Score gates and test drives are gone; the truck still opens with Hard stars.
- Parts (parts.js): street fits all; sport and race fit a family (engine big/small, wheels by class, engine position); bought in the parts shop, fitted in the garage. Fully fitted = stock plus 18% engine, +0.9 m/s^2 brakes and grip [invented] (upgrades.js).
