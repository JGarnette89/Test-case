# WORK: game slice 13, scoring by reaction, and the reasoning drawn (spec, 1 December 2026)

**Read [GAME.md](GAME.md) first,** especially "Scoring a gap, and showing the game's reasoning". This slice starts after slice 12 is merged. Be frugal: run each check once, alone, and keep the report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. Everything here is the game's.
- If the sim lacks a call you need, stop and report it.

## 1. FAILURE TO YIELD IS A REACTION (Jay's ruling)

1. **Replace the rule in `src/game/round.js`.** `failedToYield` no longer fires because `openFor` was shut at the pull-away or the entry. It fires when an ENTITLED driver reacts to the player between GO and the player clearing its conflict.
   - **Entitled:** the player owed them the way at that moment, by the sim's own reading. That is `blockedBy` or `openTo` asked of the player, as now.
   - **Reacts:** that driver slows because of the player. The sim's own reason for its slowing must name the player (crossing.js `blockedBy` or `whatStops` asked of THAT driver; drive.js `aheadOf` for a car behind in the same lane), never nearness alone.
   - **The threshold:** a deceleration above `REACT_AT` = 1.5 m/s^2 `[invented, for Jay]` held for at least 0.3 s `[invented]`, OR a loss of at least 5 km/h `[invented]`.
   - The sim's cars do not swerve, so "swerve" is not modelled. Say so.
2. **`forcedBrake`** (harder than `HARSH_AT`) stays the severe version, and it implies `failedToYield` for the same driver. Never count one driver twice.
3. **`openFor` still drives** the openings, the timing stars and the overlay. Only the fault changes.
4. **"Threaded"** is praised when GO came while `openFor` was shut and nobody reacted.
5. **Re-measure the pools.** The oracle's criteria now use the new fault. List every pooled seed whose oracle, eager or creep verdict changed `[M]`.

6. **WAITING THROUGH THE ARROW (found in slice 12).** A player who holds through a whole protected arrow, then goes in a later gap, scored 3 stars in 26 of 30 arterial-arrow seeds `[M, slice 12's report]`. That is because undue delay is measured only against the opening in force at the GO.
   - **The rule:** an opening of at least `MISSED_GAP` that the player let pass is a missed gap, and the protected arrow counts as one. Mark the existing `undueDelay` or the missed-gap reading, whichever round.js already has, and say which.
   - **The check:** holding through the whole arrow is marked in every arterial-arrow wait seed where the arrow lasted at least MISSED_GAP, with its case-arose line. The oracle, going on the arrow, is never marked.
   - Find out and say why seeds 56 and 76 are not marked at a 6 s delay.

## 2. THE REASONING, DRAWN

Canvas only, no React state from the frame loop. One drawing function, `drawReasoning(ctx, view, rs, world)`, in `src/game/reason.js`, used by both modes below.
- **Each relevant car's CLAIM:** its own path ahead, shaded from its nose for the distance it covers before it reaches the conflict with the player. Red while it holds the way, grey when not.
  - Use the sim's own conflict geometry (`conflictOf`) and the car's speed.
  - A car at rest at its line claims nothing until it goes, which is the sim's rule.
- **The CONFLICT POINT** on the player's path: a small ring where each relevant path crosses it.
- **THE WAY:** a bar at the bottom of the screen, green while `openFor` is open and red while it is shut, scrolling with time, with a marker at GO.
- **Words:** one line naming WHY the way is shut right now, e.g. "Oncoming car 2.1 s away" or "Car to your right stopped first". It is built from the same calls (the blocking car, and its time to the conflict).
- **Mode 1, the replay after every round:** a button on the result card, "See why". It replays the decision from the freeze to the end at 1x, with the reasoning drawn over it.
  - Use the recorded worlds (the round's REPLAY machinery, or record the ticks of the decision).
  - It is drawn in the game's look.
- **Mode 2, the live toggle:** a small "Learn" switch on the title screen, stored through `src/storage.js`. When on, the reasoning is drawn live during the freeze, the hold and the go.

## 3. CHECKS: verify-rounds section 25

Each negative line has its case-arose line.
1. **Clean threads.** At least 10 GOs while `openFor` was shut that no entitled driver reacted to. None gets `failedToYield`, and they are praised "threaded" `[M]`. Use a policy that goes at a fixed early offset, over the pooled seeds.
2. **Reactions.** At least 10 GOs where an entitled driver did react. Each gets `failedToYield`, attributed to that driver (and `forcedBrake` when harsh).
3. **Attribution.** A car that slowed for something other than the player (its own red, a car ahead of it) is never counted, with the case-arose line.
4. **The oracle** still passes every pooled seed with 3 stars and no fault.
5. **The way bar equals `openFor`** on every tick of a sampled round. The claim drawn equals the sim's conflict geometry. Source text: one `drawReasoning`, used by the replay and the live toggle.

**Sabotage, two, each restored byte-identical with the SHA-1:**
- (a) the reaction threshold set to 0;
- (b) the attribution by nearness instead of the sim's reason.

Report which lines fired.

## 4. Done

- `npx vite build`, `node tools/verify-rounds.mjs` alone, and `node tools/verify-screens.mjs`.
- Two screenshots: the replay with the reasoning, and the live toggle at the freeze. Look at them.
- Commit in your worktree, runner records reverted. Do not push.
- Report under 40 lines: what changed in the verdicts, what the overlay looks like, the sabotages, and departures, plainly.

## REVIEW OUTCOME (planner, 1 December)

- **Accepted as built.** It is on the same base (84781d5), so no rebase was needed. The reviewer's own runs on the final tree all passed:
  - verify-rounds run alone: ALL PASSED, 593 ok `[M]`;
  - verify-core: OK;
  - verify-screens: OK;
  - `npx vite build`: OK.
  - The derived set is exactly those three checks (`affected.mjs`). round.js is at SHA-1 58fa0306…, the same as the executor's restore.
- **Both departures are accepted.**
  - Entitlement is fixed at GO. Asking it every tick faulted the oracle on clean gaps, which is Jay's complaint itself.
  - forcedBrake needs entitlement and the sim's reason. A hard stop for a red or for the car ahead is not the player's fault.
- **The sabotages were run on a derived copy (sections 2, 14 and 25), not on a full run.** Both fired on the lines the spec named. This is accepted for cost, and recorded.
- **OPEN, FOR JAY (a traffic-law question): going out of turn at a stop sign is no longer a fault.** A driver already at rest at their line cannot "react" by slowing.
  - The reading that keeps his ruling: an entitled driver at rest who is HELD at their line by the player counts as reacting (they had to wait for someone who should have waited for them).
  - Not built until he rules.
- **Unmeasured:** the replay tape's heap on a phone (one world reference per tick, capped at 70 s).

## FOLLOW-UP: TURN ORDER AT A STOP (Jay, 1 December; built by the planner)

- **Jay:** "Without any obstruction though, the first to arrive should always go first." With the nuance: "if another driver arrived first but they are blocked by crossers, and your way is clear it doesn't harm anyone if you go ahead of them."
- **Why it is its own reading.** A reaction cannot see it: a driver who stopped first and is just pulling away has almost no speed to lose. In four-way-straight wait#56 the driver slowed from 1.07 to 0.21 m/s for the player, under both thresholds `[M]`.
- **Built** in round.js as `outOfTurn` and `freeButForPlayer`. At GO, the player commits a failedToYield when the driver it was owed to:
  - stands at a stop sign's line (stopped, not past it by more than 0.5 m `[invented]`); and
  - is free to go with the player removed (the sim's `openTo`).
- **Second reading:** `turnAtGo` in tools/lib/reaction-read.mjs.
- **verify-rounds 25.7 (all ok, 598 ok overall, run by the planner)** `[M]`:
  - 73 turns taken, each attributed;
  - the pools give 0 cases of a blocked first-arriver, so the nuance is read on a constructed case: the same world at GO with a car committed across the driver's path.
- **Sabotages** (on two runs, restored byte-identical):
  - (a) `freeButForPlayer` always true: the nuance line fires.
  - (b) the turn rule removed: the attribution line fires on wait#12.
- **Gap:** no round has pedestrians at a four-way stop, so Jay's own example (crossers) arises only in the constructed case.
