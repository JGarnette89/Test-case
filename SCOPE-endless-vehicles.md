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
