# WORK: game slice 22, Endless: swimming in traffic (spec, 3 December 2026), and the police pursuit SCOPED, NOT BUILT

**Read [GAME.md](GAME.md) first**, then WORK-game-slice19.md, WORK-game-slice20.md and WORK-game-slice21.md, with their review outcomes.

**Jay (3 December):** "This is making me want to reintroduce the endless highway, as a game mode about 'swimming' in traffic rather than necessarily legal driving. Players drive and traffic gets more and more difficult to swim through until they crash. Police pursuit (that can be escaped through leading the police into gaps they can't get through) would be interesting too, but that's for you to scope."

**Standing instruction (CLAUDE.md, DECISIONS 10.38):** "I want to avoid adding 50 half-cooked features." This slice builds Endless only, and only what it needs. The pursuit is scoped in section 6 and is not built.

**JAY IS LOW ON USAGE. Be frugal:**
- no exploratory probes beyond what the spec needs;
- each check run once, alone;
- a report under 40 lines.

**What not to do:**
- No change under `src/sim/`, `src/core/`, `src/iso/` or `src/map/`. If one is needed, stop at phase 0 and report the smallest change.
- Do not touch `sceneFor`, `actorsOf` or `tools/lib/good-driver.mjs`.
- No legal faults in Endless: it is not graded as driving, and says so in one line on its title card.

## 0. Phase 0: trace before building

Answer in the report:
1. **The road.** Which existing endless road keeps traffic around the player for as long as they drive?
   - Candidates: the loop `test-loop` (`map/samples.js`, verify-loop) and the open highway (`map/highway.js`, `map/roadgen.js`), each with density shaping (`sim/shaping.js`, verify-shaping).
   - Say which, why, and how many cars it holds around the player.
2. **The levers.** Can the game raise difficulty while driving, without a sim change, through:
   - the shaped car count `n`;
   - the live skill dial (`world.skill`, `sim/skill.js`);
   - the trucks share?
   - Name the calls.
3. **Placement.** Does shaping place cars only out of sight of the camera? With slice 21's view cone, are any placed inside the player's view polygon?

## 1. The mode

- **The title screen** gets **Endless** beside the sets (44 px or more). It is the slice 19 drive on the road from phase 0:
  - full control, the assist at `ASSIST_LOW`;
  - the LEFT/RIGHT buttons;
  - the follow mark;
  - slice 21's view cone and ghosts;
  - 3D and Classic.
- **No faults, no instructions, no speed limit grading.** The signal still works, and still makes the traffic's courtesy possible.
- **The run ends on the first contact** with anything. Leaving the paved road ends it too `[invented, for Jay]`.
- **The score** is the distance driven, in km to one decimal, drawn on the canvas.
  - The best is kept through `src/storage.js`.
  - The end card shows the distance, the best, and Again.

## 2. Escalation: harder to swim through, until you crash

Every 30 s of driving is a **wave** `[invented, for Jay]`. Each wave raises:
1. **The cars shaped around the player.** Start at the Easy highway density and rise by a step each wave, up to a cap.
   - The cap is the count at which this machine's 3D frame time at the busiest frame is no worse than slice 21's Hard drive `[M]`.
   - Say the cap.
2. **The traffic skill dial,** a step lower each wave, down to slice 19's Hard skill and then one step past it `[invented]`. Worse drivers sit closer, change lanes tighter and brake later: the sim's own axes, never a script.
3. **The trucks share,** to at most 0.3 `[invented]`.

Then:
- **Nothing is placed inside the view polygon**, and nothing is placed within sight of the camera, by shaping's own rule.
- **The wave is drawn** as a small "wave N" beside the distance. No other HUD.

## 3. Checks: `tools/verify-endless.mjs`

Each negative line has its case-arose line.
1. **The road holds traffic:** over a 10-minute oracle run, the cars within 300 m of the player never fall below the wave's target by more than 20% for more than 5 s `[invented]`.
2. **Escalation:**
   - the shaped count and the skill dial step each wave, as specified;
   - a "swimmer" oracle has more close calls per minute in wave 6 than in wave 1 `[M]`, over 10 seeds;
   - the oracle overtakes when the sim's own `gapFor` gives a sound driver a gap, and holds 20 km/h over the traffic around it;
   - a close call is a gap under 1 s to a car in the lane entered.
3. **The end:**
   - a constructed contact ends the run on that tick;
   - leaving the paved road ends it;
   - with no contact, the run goes on (case arose: the oracle survives at least wave 2 on at least 8 of 10 seeds).
4. **The swimmer's survival `[M]`:** waves reached, per seed. Report them; assert nothing about them.
5. **Placement:** nothing is placed inside the view polygon or the camera's sight, at every shaping step of the 10 runs.
6. **The best:** a distance is written through storage, survives a reload of the adapter, and is replaced only by a longer one.
7. **The title:** Endless is reachable and mounts (verify-screens).

**Two sabotages, each restored byte-identical by SHA-1:**
- (a) escalation off: line 2 must fire;
- (b) shaping allowed inside the view polygon: line 5 must fire.

Name the lines that fired.

Run verify-endless, verify-highway, verify-three, verify-screens, verify-core and the build. Run verify-rounds once, detached, if `tools/affected.mjs --why verify-rounds` names any changed file.

## 4. Report

Under 40 lines:
- the phase 0 answers;
- what was built;
- the cap and its frame time `[M]`;
- the swimmer's waves reached `[M]`;
- the sabotages.

**Renders:** save one render in 3D at wave 1 and one at the cap, `s22-wave1.png` and `s22-cap.png`, in the scratchpad (`/tmp/claude-0/-home-user-Test-case/0c31354e-3276-580e-9da1-0114f9a98405/scratchpad/`). Say what they show. If 3D will not capture headless, render Classic and say so.

Commit in the worktree. Do not push.

## 6. THE POLICE PURSUIT: SCOPE, NOT BUILT (planner, for Jay)

**The idea that makes it cheap and true:** escape is the gap the police will not take.
- A cruiser is a driver of the sim's own model, rated sound: high confidence, no bold tail. It refuses a gap a sound driver refuses (`gapFor`).
- The player loses them by swimming through gaps tighter than a sound driver accepts. No escape gap is authored.
- **Losing sight:** the cruiser's eye gets slice 21's view polygon. Out of its sight for N s `[invented]`, and it gives up.

**Trigger: heat.** Every reaction the player forces (slice 17's `forcedBrake` / `failedToYield`, already derived) adds heat. At a threshold, a cruiser joins out of sight behind.

**Caught:** the cruiser within a car length behind for M s `[invented]`, or contact with it. Either ends the run.

**What it costs:**
1. **A sim change (the planner's): a pursuer.**
   - Its target lane is the player's lane.
   - Its speed cap is the road's limit plus a margin.
   - It drives under the sim's following and gap rules.
   - It is about one driver mode in `traffic.js`/`lanechange.js`, with its own check that it never touches anybody.
2. **The game layer:** heat, the light bar, caught and escaped, and the end card.
3. **Three checks:**
   - a cruiser never takes a gap `gapFor` refuses;
   - a constructed tight-gap escape loses it;
   - a sound player is caught.

**Jay's calls before it is built:**
1. **Do the traffic pull right for the siren?** It is Ontario law, and the sim has the emergency-vehicle priority but no pulling over. It opens the road for the cruiser and so works against escape.
2. **Is caught the end of the run, or a cost?**
3. **Endless only, or the city later?**

**Order:** after Jay has played Endless.

### Jay's rulings on the pursuit (3 December)

1. **Pulling over `[Jay]`:** "traffic should only pull to the right if the cruiser is following close directly [behind] them for a second or two, this will balance allowing the user to escape with the realism of the road opening up for law enforcement to remain."
   - A driver pulls right only with the cruiser directly behind it, close, for 1-2 s.
   - "Close" is to be set `[invented]` (proposed: under 2 s of headway).
   - Pulling right is one lane right if the sim's own gap test allows it, else onto the shoulder from the right lane.
2. **Caught `[Jay]`:** "Getting caught (the cruiser touches the back of your vehicle) ends the run."
   - The end is presented by the car pulling to the shoulder automatically (planner's recommendation).
   - A PIT manoeuvre needs swerving and spin physics, which is the swerving and pileups slice Jay has already asked for. It comes with that slice, not before.
3. **Where `[Jay]`:** "Police can exist anywhere the user does."
   - Pursuit needs free driving, so it fits Endless, the highway drive and later the town.
   - The intersection rounds give a go-or-wait choice, so a pursuit cannot start there.
   - In free driving in the city, heat can come from what is already detected: a red run, speeding, contact, and a reaction forced.

## REVIEW OUTCOME (planner, 3 December)

**Accepted after two planner passes.** Merged onto 14a2433. On the merged tree, each run alone:
- verify-rounds ALL PASSED, 749 ok `[M]`;
- verify-endless, verify-highway (93), verify-three (43), verify-core, verify-screens: all passed;
- the build: play chunk 168.2 kB gzipped.

**The rulings:**
1. **The cap.** 50 cars in a 2.1 km window never crowded the player. 160 could not be held at 700 m, and neither could 70 (11 s under 80%) `[M]`. The cap is 60, reached at wave 11.
2. **The close-call line is retired as an instrument error.** A swimmer that takes only sound gaps cannot show more close calls. "Harder to swim through" is now asserted as the share of seconds with a sound gap into a neighbouring lane `[M]`:

   | | Wave 1 | Wave 6 | Cap |
   |---|---|---|---|
   | Sound gap open | 100% | 77.6% | 33.6% |
   | Cars within 300 m | 4.8 | 15.2 | 24.8 |

**Survival `[M]`:** the swimmer ended in contact on 4 of 10 seeds within 10 minutes (waves 6, 14, 14 and 18).

**Thin spots:**
- **The escalation-off sabotage** fired 9 lines on 200 s runs. The gap-share ordering line itself was not reached: its case-arose line fired first, which reads "cannot tell", not a pass.
- **A check-runner blind spot:** `tools/affected.mjs` said verify-rounds was unaffected, but verify-rounds reads `Game.jsx` as text. The reviewer ran it anyway.
- **The cap of 60** is what this machine's sim holds. Jay's phone frame time is unread.
