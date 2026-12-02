/* =====================================================================
   HOW HARD A ROUND IS (slice 15; GAME.md rule 1: difficulty is MEASURED, never labelled). One function, `difficultyOf(rs)`, reads a FINISHED round (the oracle's drive:
   `rs.decision` carries the frozen world, the openings the sim's own question found, and the closing speed at GO) and returns a number from five counts. Nothing is typed in per
   round, and a round's LEVEL is the band that number falls in, whatever knobs (levels.js) made the round.

     streams  how many road users are relevant at the freeze (stage.js relevantIds, the decision frame's own set);
     hidden   how many of those a truck hides from the player's eye (sim/sight.js hiddenFrom, the sim's own test, against the world's `tall` boxes);
     window   how short the first opening is: the oracle's opening, from the freeze or the first stretch that ran REACTION_FLOOR, capped at WINDOW_REF (a shorter one is harder);
     closing  the speed, m/s, of the fastest moving car the player goes ahead of or past at GO (round.js `closeAtGo`: the relevant cars, and for a merge the target lane's cars over the
              player's own speed): how fast the gap shrinks;
     people   pedestrians on a crosswalk of the player's path at the freeze (sim/peds.js bandsAhead, as round.js reads them).

   EVERY WEIGHT, THE REFERENCE AND THE BANDS' EDGES ARE [invented, for Jay]. The sum is monotone in each input by construction: every term is a non-negative weight times a
   quantity that never falls when its count rises, its opening shortens or its closing speed rises (verify-rounds 27.1 holds that on stated inputs).
   ===================================================================== */
import { poseOf } from "../sim/crossing.js";
import { hiddenFrom, eyeOf } from "../sim/sight.js";
import { bandsAhead } from "../sim/peds.js";
import { driverPose } from "../sim/drive.js";
import { REACTION_FLOOR } from "../core/perception.js";
import { relevantIds } from "./stage.js";
import { laneOf, shownCars } from "./merge.js";

export const W_STREAMS = 1;        // per relevant road user [invented, for Jay]
export const W_HIDDEN = 1.5;       // per relevant road user a truck hides [invented, for Jay]
export const W_WINDOW = 3;         // at an opening of no length at all; 0 at WINDOW_REF and over [invented, for Jay]
export const WINDOW_REF = 6;       // s: an opening this long or longer adds nothing [invented, for Jay]
export const W_CLOSING = 0.25;     // per m/s of closing speed (a 50 km/h car is 13.9 m/s, 3.5) [invented, for Jay]
export const W_PEOPLE = 1;         // per person on a crosswalk of the player's path [invented, for Jay]
const EPS = 1e-6;

/* The score, from the five inputs. Pure and monotone: the part checks 27.1 probes. */
export const scoreOf = ({ streams, hidden, window, closing, people }) =>
  W_STREAMS * streams + W_HIDDEN * hidden + W_WINDOW * Math.max(0, Math.min(1, (WINDOW_REF - window) / WINDOW_REF)) + W_CLOSING * closing + W_PEOPLE * people;

/* The five inputs of a finished round. `window` is in seconds, from the first opening in the round's own record (round.js trackOpenings), up to the last tick it was watched. */
export function inputsOf(rs) {
  const d = rs.decision, frozen = d.replay?.[d.replay.length - 1]?.world;
  if (!frozen) return null;
  const me = frozen.actors.find((a) => a.id === rs.me.id) ?? null;
  if (!me) return null;
  const ids = laneOf(me, frozen) ? shownCars(me, frozen).map((c) => c.id) : relevantIds(frozen, me);   // a car in an acceleration lane: the target lane's cars the screen shows (merge.js), as whyRelevant reads them
  const pose = driverPose(me, frozen.course), eye = eyeOf({ x: pose.x, y: pose.y, heading: pose.heading }, me);
  const hidden = (frozen.tall ?? []).length === 0 ? 0 : ids.filter((id) => {
    const a = frozen.actors.find((c) => c.id === id), po = poseOf(frozen, a);
    const between = frozen.tall.filter((b) => b.id !== id);
    return between.length > 0 && hiddenFrom(eye, po, a, between, null);
  }).length;
  const first = d.openings.find((o) => o.from === d.decideAt || (o.to ?? rs.world.t) - o.from >= REACTION_FLOOR - EPS) ?? null;
  const window = first ? Math.min(WINDOW_REF, (first.to ?? rs.world.t) - first.from) : 0;
  const k = me.k ?? 0, path = frozen.course.at[k]?.layout.paths[me.route];
  const bands = path ? bandsAhead(frozen, k, path) : [];
  const people = (frozen.peds ?? []).filter((q) => q.state !== "struck" && bands.some((b) => b.cw.i === q.cw)).length;
  return { streams: ids.length, hidden, window, closing: d.closeAtGo ?? 0, people };
}

export const difficultyOf = (rs) => { const i = inputsOf(rs); return i ? scoreOf(i) : null; };

/* THE LEVELS: a BAND of the number each. A round is Easy below EDGES[0], Medium from EDGES[0] below EDGES[1], Hard from EDGES[1]. The edges are [invented, for Jay]: they were set
   from the first search's spread (tools/measure/round-seeds-levels.mjs, the line BANDS in its report) at about the thirds of what it measured, and are kept here so that a round's level
   is a function of its number and of nothing else. */
export const LEVELS = ["easy", "medium", "hard"];
export const EDGES = [1.5, 2.5];
export const levelOf = (d) => (d < EDGES[0] ? "easy" : d < EDGES[1] ? "medium" : "hard");
