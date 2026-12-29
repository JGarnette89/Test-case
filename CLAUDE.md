# CLAUDE.md

A short guide to this repository as it is now. The long history that used to live here is in [CLAUDE-HISTORY.md](CLAUDE-HISTORY.md): search it when you need the reasoning behind an old ruling, and do not read it end to end. Code comments that cite "CLAUDE.md item N" or a CLAUDE.md section mean that file.

## What this is

Jay (the maintainer) is building a phone-first driving game on top of a stepped traffic simulator. There are two apps in one Vite build:

- **The game, "Your Turn"** (working title): `play.html` -> `src/game/main.jsx`. This is what matters.
  - **Endless** is the product (Jay, 7 December 2026): a quick highway run in traffic that ends on a crash, offers a revive, and restarts at once. Cars to choose from, waves, the near-miss chain, the horn, day and night, the low chase camera.
  - **The rounds** (intersections, the merge, the highway drive) are kept working for a later, educational game. They are not the focus.
  - **The menu** (`src/game/menu/`; Jay, 27 December 2026: "I want an overhaul from the very main menu"; 28 December, "Build and install"): a main menu, then the player's garage. Garage, Build, Cars, Road and the end of a run are one room with the camera somewhere else in it. 28 December ("just bring it into the whole experience"): Learn to drive, its verdicts and its set are in it too, the exhaust lift (Workbench.jsx) wears its stylesheet, and pause and the watch after a crash are drawn in its look on the run's canvas (`menu/onroad.js`). The driving controls keep each look's own dashboard. Later that day ("I want to begin from the very main menu, and arrive here after that. A new player will have no idea what to do"): the game opens on a main menu, Play leads to the garage, and a new player (`newcomer` in Game.jsx; `?start=new` shows it) gets How to play before the first drive and the controls said during it. The title, the car choice, the garage page and the parts shop in Game.jsx are what a device with no WebGL still gets (one with WebGL 1 alone gets the menu with no room behind it), and `?compare=`.
  - **The title** (Jay, 14 December 2026: "Your Turn should be retired, or put behind a tutorial/learning menu") opens on Endless. The rounds sit behind **Learn to drive** (`learnmenu` in Game.jsx) with their level and the Reasoning switch. The title reads "Drive", a placeholder until Jay names the game.
- **The developer app**: `index.html` -> `src/main.jsx` -> `src/App.jsx`, a menu of hash-routed screens (`#/map`, the editor, benches, sim views). It is a tool for Jay and for checks, not the game.

Pushing to `main` deploys both to GitHub Pages (https://jgarnette89.github.io/Test-case/, the game at `play.html`). Only push to `main` when Jay says so; work on a branch and open a pull request.

## Read first

1. [GAME.md](GAME.md): the game's design, Jay's rulings, and the rules that hold for every change. When it disagrees with older documents about the game, it wins.
2. The newest handoff, [HANDOFF-2026-12-05.md](HANDOFF-2026-12-05.md), and Jay's latest notes, [NOTES-jay-2026-12-09.md](NOTES-jay-2026-12-09.md).
3. The newest slice specs, `WORK-game-sliceN.md` (highest N). Slice 33 was reverted at Jay's word; slice 34 (the truck) and slice 35 (lights, signals, the horn's answer) are the latest plans. [SCOPE-endless-vehicles.md](SCOPE-endless-vehicles.md) holds the cars, garage and upgrade rulings.
4. [DECISIONS.md](DECISIONS.md) is the full record of rulings (over 1 MB). Search it by section number or keyword.

## Where things live

- `src/game/`: the game. `Game.jsx` (screens and rounds), `HighwayRun.js` (the highway and Endless run), `endless.js`, `round.js`, `cars.js`, `chain.js`, `beam.js`, `daynight.js`, `lowcam.js`.
- `src/game/three/`: the 3D renderer (three.js): `stage.js`, `actors.js`, `lamps.js`, `beams.js`, `signals.js`, `textures.js`, `surroundings.js`, `view.js`; and what keeps a phone's frame cheap without changing the picture: `fleet.js` (every vehicle of a kind in one draw), `scenery.js` (only the near part of the lap). `gloss.js` (the sky in paint, glass and a wet road), `wetlights.js` (lamps on a wet road) and `bloom.js` (the glow round bright lights) are light on what is drawn; `stage.fx` turns each off. A second camera over the same scene (a mirror) is handed to `stage.frame` as `eyes`, or what only it sees is left out.
- `src/game/menu/`: the menu. `Menu.jsx` (the screens; Game.jsx hands it the car, the purse and the parts as `g`), `scene.js` (what each press does to the room, and buying a car), `room.js` (the room and the cars, from the run's own models), `gl.js` (its own small renderer; the engine under an open hood is `three/enginebay.js`, what stands round it `three/baydress.js`), `onroad.js` (its look on the run's canvas: paused, crashed), `menu.css`. Its font and the four pictures of the looks are files, served with the game.
- `src/sim/`: the stepped simulation (drivers, lanes, shaping, waves, the player's car in `player.js`, the horn, contact).
- `src/core/`: the driver model (the axes, perception, motion). It stands alone; `verify-core` holds that.
- `src/map/`: maps, edges, car lists. `src/iso/`: the 2D drawing, projection, HUD and chase camera.
- `src/apps/`: the developer app's screens. `MapRoad.jsx` also exports `sceneFor` and `actorsOf`, which the game imports. Do not move them: `verify-carry`, `verify-body` and `verify-preroll` read MapRoad.jsx's source text.
- `src/storage.js` (all storage), `src/copy.js` (clipboard with a fallback), `src/settings.js`.
- `tools/`: the checks (`verify-*.mjs`), the runner (`check.mjs`, `affected.mjs`), `tools/lib/` (check helpers and runners), `tools/measure/` (one-off probes). `tools/scratch/` is git-ignored.

## Running it

- `npm install`, then `npm run dev` (it binds to the LAN so a phone on the same wifi can open it). Open `/play.html` for the game.
- `npm run build` must emit both `index.html` and `play.html`. `npm run preview` serves the real build.
- The preview pane here delivers no animation frames, so you cannot watch the game run in it. Push the branch and look at GitHub's own playthrough (Checks, below); do not try scripted playthroughs in the pane.

## Checks

- `node tools/check.mjs`: the checks your changes can break, derived from the import graph. Use `--direct` while iterating, `--all` before shipping a change to `src/sim/`, or name checks (`node tools/check.mjs verify-endless`). It refuses with `NOTHING CHANGED` on a clean tree.
- `node tools/verify-screens.mjs`: renders every screen under SSR. A passing build does not mean the app renders.
- `node tools/verify-rounds.mjs` is the game's own check. It takes about 35 minutes and about 7 GB, so run it detached and alone: `nohup setsid bash -c "node tools/verify-rounds.mjs > LOG 2>&1; echo EXIT \$? >> LOG" &`, then watch the log for the EXIT line. Run it whenever `Game.jsx` changes, because `affected.mjs` misses that case.
- Checks that load `react` or `three` need `npm install` first.
- **GitHub runs them too.** Every push to any branch builds the game, plays it in a real browser (`tools/browser-play.mjs`: upright and sideways, each look, garage to end card) and runs the quick checks (`.github/workflows/play.yml`); a pull request also runs the long ones, `verify-rounds` and `verify-endless` included (`long-checks.yml`). Look at the run's pictures before asking Jay to try a build: the newest of each branch are in the `pictures` branch, a folder a branch, `overview.jpg` first (`git fetch --depth 1 origin pictures`). The browser draws without a graphics chip, so its frame times say nothing about a phone; compare draws and triangles.
- More on the suite: [TESTING.md](TESTING.md) and [REPORT-CHECKS.md](REPORT-CHECKS.md).

## Rules that still hold

- **The standing instruction:** "I want to avoid adding 50 half-cooked features." Build only what Jay asked for.
- **Never author the answer or the fault.** What happens comes from the sim and the law, never from a typed-in time. Faults are derived.
- **One implementation of one quantity.** Import, never copy. The recurring bug here is two implementations of one quantity, or a proxy standing in for it; the tell is a measurement that comes out exactly zero, saturated or suspiciously clean.
- **A check must be able to fail.** Each negative assertion has a line proving the case arose; sabotage a new check once and say which assertion fired; never loosen a check or a number to make it pass.
- **A number is marked:** `[M]` measured (say by what), `[D: ...]` derived, `[Jay]` his ruling, `[invented]` our guess, `[instrument]` a tool's own setting.
- **Art is built in code.** No model or image files; textures are painted in code (`three/textures.js`). `three` is bundled from npm at the pinned version (0.160.0). No new UI or animation libraries without asking.
- **No React state from the frame loop.** The world lives in refs; readouts are drawn on the canvas; state changes only between rounds.
- **Phone first.** 44 px touch targets, `100dvh`, safe-area insets, `touch-action: none` on the canvas, 16 px inputs. Plain HTTP on the LAN has no clipboard, wake lock or `crypto.subtle`: feature-test and fall back.
- **Storage through `src/storage.js`,** never `localStorage` directly.
- **No ads, analytics, accounts or network calls** until Jay asks. Ads are the direction for revives, but not authorized; a stand-in revive is fine.
- **The marking logic examiners use stays out.** Anything that turns faults into a grade is marked `[invented]` until Jay rules.
- **Shipped means served.** After a push to `main`, fetch the served page, find its `assets/*.js`, and grep the build stamp (`__BUILD__`). A UI change is verified only on the page a user loads, in the default settings.
- **A phone performance reading carries the phone's state** (open tabs, uptime, what else is running).
- **Plain React with hooks, inline styles (the menu has a stylesheet, `menu/menu.css`), `lucide-react` icons.** Comments explain why, not what.
- **Language:** North American road terms and American spelling (intersection, curb, yield, color), Ontario's "licence" for the noun.
- **Commits:** no model names in repository files.
