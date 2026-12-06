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
- **The values per tier are `[invented, for Jay]`,** set from real-car orders of magnitude and stated in `cars.js`:
  - braking: a stop from 100 km/h of about 40 m (Economy) to about 30 m (Hyper);
  - grip: about 0.8 g to about 1.2 g.
- **Measured per car in its check `[M]`:** the stopping distance from 100 km/h, and the steady cornering limit.
