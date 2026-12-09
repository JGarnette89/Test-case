# WORK: game slice 31 -- THE CHAIN: near misses and signalled lane changes, one multiplier on the score

Built on slice 30 (main 11767c0). Read CLAUDE.md's cold-start items 1 to 8, GAME.md, and `src/game/endless.js` before starting.

## 1. What Jay asked for (9 December 2026)

> "I'd like to add one more way for the player to chain, using their signals correctly when changing lanes/passing. It shows another level of prediction and quick hands to signal in advance at 140kmh and I think if we have the ability we should use it to reward the player."

His rulings, given as answers to four questions:

- **What the chain pays:** a MULTIPLIER on the score.
- **How far ahead the signal must be:** TIERED. A signal 1 s ahead counts, and 2 s or more counts for more.
- **What breaks the chain:** a QUIET STRETCH. Jay: "I see it working with the existing chain idea, signalling would augment that chain instead of existing as a separate one."
- **Near misses:** both near misses and signalled changes go into THE SAME chain. The near-miss chain was planned in HANDOFF-2026-12-05 and never built, so this slice builds it with signalling in it.

So there is ONE chain. Two things add links to it: a near-miss pass and a correctly signalled lane change. A quiet stretch with no new link ends it. Contact already ends the run.

**What does NOT break the chain:** an unsignalled or late-signalled lane change. Jay did not pick that option, so such a change only fails to add a link. Do not make it a break.

## 2. Definitions

Every number below is `[invented, for Jay]` unless marked otherwise. Put all of them in ONE exported object in a new pure module, `src/game/chain.js`: no React, no three. Jay tunes them by feel.

### 2.1 A signalled lane change, and its lead

- **A lane change** is the player's car going from one lane of the carriageway into the next. Find the sim's own statement of which lane the player is in (`laneState` in highway.js, `sim/locate.js`, or whatever enTick already reads). Do not write a second one. Count a change once, at the moment the lane changes.
- **The move starts** at the LAST tick before the change at which the car's centre was within `MOVE_OFF` (0.4 m) of its old lane's centre. That is when the car leaves the middle of its lane toward the new one.
- **The lead** is the time from when the signal came on in the direction of the change to that move start. The signal must still be on at that moment. A signal in the wrong direction, or none, gives no lead.
- **The link:**
  - a lead of `LEAD_GOOD` (2.0 s) or more is a **good** signal, worth `LINK_GOOD` (2) links;
  - a lead from `LEAD_OK` (1.0 s) up to 2.0 s is an **ok** signal, worth `LINK_OK` (1) link;
  - a lead under 1.0 s, or no lead at all, adds nothing and breaks nothing.
  - 2-3 s is the real-world rule in CLAUDE.md, so 2.0 s is that rule's lower end `[Jay: the tiering; the 2.0 s is the rule in CLAUDE.md]`.
- **Only in traffic:** a signalled change counts only if another vehicle is within `NEAR_TRAFFIC` (60 m) of the player, in any lane, at the moment of the change. Without this, weaving on an empty road farms the multiplier. Jay said "when changing lanes/passing".

### 2.2 A near miss

- **A pass:** the player overtakes a vehicle, going from behind its rear to past its front along the road, without contact.
- **A near miss:** during that pass, the closest clear distance between the two bodies (footprint to footprint, as contact measures it) was `NEAR_GAP` (1.0 m) or less, and the player was going at least `NEAR_CLOSING` (15 km/h) faster than the other car when it drew level.
- **The link:** `LINK_NEAR` (1) link. It counts at most once per vehicle per pass.
- **Measure before fixing `NEAR_GAP`.** Run the reference swimmer, and the Fastback at 90% of its top, over the usual seeds. Report near misses a minute at NEAR_GAP 0.6, 1.0 and 1.4 m `[M]`. Cars centred in adjacent lanes have 1.8 m of clear distance between them. A near miss must be a deliberate act, not something that happens on every pass. If 1.0 m counts more than a third of all passes, say so in the report. Do not move the number to fit a rate; Jay rules.

### 2.3 The chain and the multiplier

- `links` starts at 0. Each link adds to it.
- **The multiplier** is `1 + MULT_PER × links` (MULT_PER 0.1), capped at `MULT_MAX` (5).
- **The quiet stretch:** if no link is added for `QUIET` (12 s), links go back to 0 and the multiplier to x1. The clock restarts at every link.
- **The score** is the integral of the metres driven times the multiplier at that moment. Distance stays as it is (`es.dist`); add `es.score` and `es.chain = { links, mult, lastAt, best }` beside it, where `best` is the best multiplier this run.
- **Pure functions** in chain.js, for example `chainStep(chain, events, t)` and `scoreStep(score, dm, mult)`, so the check drives them with stated inputs. enTick calls them each tick. Lane changes and near misses are detected in chain.js, or in endless.js using chain.js's numbers. Either is fine, as long as the detection runs on the sim's own state each tick, not on what is drawn.

## 3. On the screen (both cameras, the Classic look and the 3D look)

- **The distance pill** shows the SCORE as points with a thousands separator, for example `12,480`, and keeps the km beneath it, smaller.
- **Next to the score:** the multiplier (`x1.4`) and a thin bar under it that drains over the quiet stretch. With no chain, show nothing there.
- **A link pops a short word** near the multiplier for 1 s: `SIGNAL` for an ok signal, `GREAT SIGNAL` for a good one, `CLOSE` for a near miss. Canvas-drawn, as the HUD is. No React state from the frame loop (CLAUDE.md Conventions).
- **The end screen** shows the score, the km, and the best multiplier of the run. The best kept per car is the SCORE, under new storage keys. Drop the old km bests with the existing `dropOldBests` pattern. Jay has said earlier that bests need not be preserved.
- **The car choice card** shows each car's best score.

## 4. What must not change

- The sim. This slice is game-side only: nothing under `src/sim/` changes.
- How the car drives, the traffic, braking, the horn, side-step, and the low cam.
- The rounds and the highway round. The chain is Endless only.
- `verify-endless`'s full runs drive the reference car (the swimmer ruling). The chain must not change a single tick of the world; it only reads it.

## 5. Checks

Add them as verify-endless section 19 in `tools/lib/slice31-check.mjs`, with a `tools/lib/slice31-run.mjs` to run alone. Every line is marked, and every negative line has its own case-arose line before it.

1. **Lead tiers:** for scripted signal-then-steer sequences on a straight stretch, chain.js gives the stated link.
   - Cover leads of 0.5, 0.99, 1.0, 1.5, 1.99, 2.0 and 3 s, the wrong-direction signal, no signal, and a signal cancelled before the move.
   - Expected links are written in the check, not read from chain.js.
2. **Move start:** the move start found matches an independent restatement from the car's logged lateral offsets.
3. **Lane changes counted:** over real runs, every lane change the poses show is counted once, and nothing else is.
   - Count against an independent count from the player's lateral position against the lane edges.
   - Case arose: at least 10 changes.
4. **Only in traffic:** with no vehicle within 60 m, a good signal adds nothing.
   - Case arose: the player made such a change.
5. **Near misses:** scripted passes at clear gaps 0.5, 0.9, 1.1 and 1.6 m, at closing speeds of 10 and 20 km/h, give the stated links.
   - A real-run near miss's minimum gap matches an independent footprint measurement.
6. **Quiet stretch:** no link for 12 s resets the chain to x1; a link at 11.9 s keeps it.
   - The cap holds at x5.
   - An unsignalled change does not break the chain (case arose: one happened while a chain was live).
7. **Score:** the score equals the sum of metres times the multiplier, restated independently, within 1e-6 relative.
   - With no links in a run, the score equals the distance in metres.
8. **The world is untouched:** the same seed and inputs give the same world tick for tick with the chain code in and out.
9. **Storage:** the new best keys are written and the old ones dropped; Game.jsx is checked as source text and through the existing car-choice render path.
10. **HUD:** a render through the existing stand-in canvas shows the score pill, and shows the multiplier and bar only when links > 0.

**Sabotage each line once.** Restore by SHA-1. Read WHICH assertion fired and why, and list it in the report. Sabotage at least these:

- the 2.0 s boundary moved to 1.5 s;
- the traffic guard removed;
- QUIET set to 1e9;
- the score not multiplied;
- a near miss counted twice per pass.

**Gates:** `node tools/check.mjs` on the final tree. Run verify-rounds ALONE and detached, because Game.jsx changes (affected.mjs misses it, and alongside other checks it hits its 1200 s cap). Also `vite build`. Run long checks detached: `nohup setsid bash -c "... > LOG 2>&1; echo EXIT \$? >> LOG" &`. Never use foreground sleep.

## 6. Report

- The near-miss rates at 0.6, 1.0 and 1.4 m `[M]`, and the share of passes each counts.
- For the Fastback at 90% of its top, over 4 seeds × 120 s, with a scripted "signals 2 s ahead" driver against one that never signals: links a minute and the average multiplier `[M]`. This shows Jay how big the reward is.
- Each sabotage and the line that fired.
- Renders in the scratchpad (`s31-chain-*.png`): the HUD with a live chain, a pop word, and the end screen. Use the low cam and the usual camera, both at 412x915 at 2x.
- Anything the spec did not foresee.

Commit in the worktree. Do not push.

## 7. Also from Jay, for the record (not this slice)

- **Low cam:** "DOPE. Feels like a genuinely different experience. Runs great." No frame numbers were given.
- **Steering at very high speed:** in the Sport sedan, moving from the right lane to the far left at very high speed, he could not keep the car on the road. He called this a first impression. Measure it before changing anything: for each car at its top, a full-steer two-lane move and how far it overshoots the far lane, against the road edge.

## REVIEW OUTCOME (9 December 2026)

**Accepted, with one defect fixed in review.** Built as specified in 1eea45d; review commits a92deba and b967cde.

**The defect: Endless never turned the signal off after a lane change.** `hwTick` cancels the stalk on a change and `enTick` did not, so the button stayed lit until the player tapped it off. Against the chain this was a farm:
- One tap paid GREAT SIGNAL on every later change the same way.
- Sabotage S1 below printed it: the third change of a there-back-there run, with no new tap, read a 24.05 s lead [M, slice31-run --stalk].
- The traffic's courtesy also kept answering a signal already spent.

**The fix** (endless.js, chain.js):
- `laneTrackStep` reports the side the car just moved to (`moved`, a lane of the carriageway or an acceleration lane's edge).
- `enTick` cancels the car's signal only when it points that way. HighwayRun's existing rule (`if (sent && !hs.me.signal) ctl.state.signal = null`) then turns the button off.
- A signal already put on the other way, for the next move, is left on.
- The world is unchanged: the sim reads the stalk from each tick's input, so the cancel reaches the world only through the button. The golden fingerprint of seeds 1 to 4 still equals ee93b16's [M, `node tools/lib/slice31-fp.mjs`, this tree].

**Section 19.11, THE STALK** (`stalkChecks`; `node tools/lib/slice31-run.mjs --stalk` runs it alone in 7 s). It runs on the real `enTick` with the button modelled as HighwayRun keeps it, on seeds 1 to 3 with the road emptied, so no contact ends the runs:
- **The runs:** three changes each, there, back and there again. In every run the first change was signalled with a 5.6 s lead.
- **The button goes off:** the button and the car's signal are both off for every tick of the second after the first change.
- **No new tap, no lead:** the third change, the same way as the first, has no lead.
- **The control, re-tapped at 20 s:** the third change has a 6.0 s lead.
- **Tapped at 17 s, during the change back (which landed at 18.8 s):** the signal survives the change back, and the third change has a 9.0 s lead.
- Every line above is [M, this run]. A source-text line holds HighwayRun's button rule.

**Sabotages of the fix**, restored and confirmed by SHA-1 (ca69be45):
- **S1, the cancel removed (`if (false)`):** 2 lines fired, "after the first change the stalk is off" and "the third change ... has no lead" (24.05 s on all three seeds).
- **S2, the cancel made direction-blind** (the first review version, `if (moved && me.signal)`): 1 line fired, "the change back did not cancel it", with no lead on any seed. This line found that version's fault before it shipped: it switched off a signal the player had put on for the next move.

**The executor's sabotages** (report, not rerun here), each read by its assertion:
- 2.0 s boundary moved to 1.5 s: 3 lines fired.
- Traffic guard removed: 2.
- QUIET set to 1e9: 6.
- Score not multiplied: 2.
- Near miss counted twice: it passed at first. The check was fixed (the pinned runs go through the score restatement, and a case-arose line now needs at least one near-miss link), and after that 1 line fired.

**Measured** (executor's report, `tools/lib/slice31-report.mjs`):
- **Near misses for the swimmer at speed, 10 seeds, 39 min:** 148 passes, 2 near misses, 0.05 a minute. 3% of clear passes are within 0.6 m, 4% within 1.0 m and 9% within 1.4 m [M].
- **The Fastback pinned at 90%:** 1% of passes within 1.0 m and 6% within 1.4 m [M].
- So 1.0 m is deliberate, as asked: a centred pass in the next lane clears by about 1.9 m [D: from a 3.7 m lane and a 1.8 m car].
- **The size of the reward could not be measured:** the pinned swimmer made 1 lane change in 8 minutes, so the "signals 2 s ahead against never" comparison holds almost nothing [M].
- What can be said is derived: the chain never decays except by a full reset. A player who signals 2 s ahead every 10 s in traffic adds 0.2 a change and 1.2 a minute, reaching x5 in about 3.3 minutes; the score then grows 5 times as fast as the distance [D: from LINK_GOOD 2, MULT_PER 0.1, MULT_MAX 5, assuming a link at least every 12 s]. Jay's play will say whether that is too generous.

**Gates on b967cde:** the derived set, 6 of 6 passed (verify-endless 1193 s).

**Gates on 342d460** (the shipped tree, slices 31 and 32 together):
- verify-rounds, run alone and directly: ALL PASSED, exit 0.
- `node tools/check.mjs verify-check-runner verify-core verify-endless verify-highway verify-screens verify-three`: 6 of 6 passed, wall 1133 s, exit 0.

**Left for later, recorded:**
- locate.js names the next intersection one tick before the sim re-bases. One change falls on that tick in the quick runs and is set aside by name.
- A car riding the lane edge after a change has no move start for the next change, so that change has no lead and pays nothing.
- The acceleration lane's taper flips between "A0" and lane 2 in locate.js.
