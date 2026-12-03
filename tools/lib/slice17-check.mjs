/* =====================================================================
   SLICE 17 (WORK-game-slice17; Jay, 2 December): verify-rounds section 28.
   A REACTION COUNTS ONLY IF THE PLAYER ENTERED THE REACTING DRIVER'S PATH, and (slice 20, replacing the time ruler) the HEADLIGHT BEAM on each approaching car.
   Every negative line carries its case-arose line. The path rule is read by round.js (enteredTheirPath, through reactionsOf) and by the check's own statement
   (tools/lib/reaction-read.mjs enteredPath, from the raw conflict table); the beam by src/game/beam.js and by the car's own speed and place in the world.
   Runnable alone: `node tools/lib/slice17-run.mjs` (the same function, its own reads).
   ===================================================================== */
import { readFileSync } from "node:fs";
import { TYPES, SIGNAL_TYPES } from "../../src/game/rounds.js";
import { reactionsOf, REACT_AT, REACT_HOLD } from "../../src/game/round.js";
import { relevantIds } from "../../src/game/stage.js";
import { beamsOf } from "../../src/game/beam.js";
import { toDecision, press, setTarget, roundTick, LIMIT } from "../../src/game/round.js";
import { conflictOf, AT_REST, atNode, DT } from "../../src/sim/crossing.js";
import { poseOnGraph } from "../../src/sim/graph.js";
import { readReactions } from "./reaction-read.mjs";
import { oracle, eager } from "./round-drive.mjs";

const tag = (x) => `${x.type.id}/${x.pool ?? "-"}#${x.seed}`;

export async function slice17Checks(check, { eagerRead = null } = {}) {
  const POOLED = TYPES.flatMap((type) => ["now", "wait"].flatMap((pool) => type.pools[pool].map((seed) => ({ type, pool, seed }))));
  const reads = eagerRead ?? POOLED.map((x) => ({ x, R: readReactions(x.type, x.seed, x.type.cars, eager) }));
  const oracleReads = POOLED.map((x) => ({ x, R: readReactions(x.type, x.seed, x.type.cars, oracle) }));

  console.log("  28.1 A REACTION COUNTS ONLY WHERE THE PLAYER ENTERED THE REACTING DRIVER'S PATH (Jay, 2 December)");
  {
    /* On the pools: the reactions the slice 13 reading counted and this one does not (the sim's reason named the player, the thresholds were passed, the player's car was not yet in the driver's path). */
    const tally = (rows, who) => {
      const dropped = rows.filter((e) => e.R && [...e.R.looseReacted].some((id) => !e.R.reacted.has(id)));
      const byType = dropped.reduce((m, e) => ({ ...m, [e.x.type.id]: (m[e.x.type.id] ?? 0) + 1 }), {});
      console.log(`        ${who}: ${rows.filter((e) => e.R).length} runs read, ${dropped.length} with a reaction that no longer counts [M, this run]${dropped.length ? ` by type ${JSON.stringify(byType)}; ${dropped.slice(0, 6).map((e) => tag(e.x)).join(" ")}` : ""}`);
      return dropped;
    };
    const dE = tally(reads, "eager"), dO = tally(oracleReads, "oracle");
    console.log(`        reactions that still count: eager ${reads.filter((e) => e.R && e.R.reacted.size).length} runs, oracle ${oracleReads.filter((e) => e.R && e.R.reacted.size).length} runs [M, this run]`);
    for (const [who, d] of [["eager", dE], ["oracle", dO]]) {
      if (!d.length) { console.log(`        CANNOT TELL (${who}): no pooled ${who} run had a reaction that the path rule drops, so the pools do not test it; the constructed case below carries 28.1`); continue; }
      const wrong = d.filter((e) => [...e.R.looseReacted].filter((id) => !e.R.reacted.has(id)).some((id) => e.R.r.rs.events.some((q) => (q.id === "failedToYield" || q.id === "forcedBrake") && q.by === id)));
      check(wrong.length === 0, `${who}: none of the ${d.length} dropped reactions is a failedToYield or forcedBrake in round.js's verdict${wrong.length ? ` -- in ${wrong.slice(0, 5).map((e) => tag(e.x)).join(" ")}` : ""}`);
    }

    /* THE CONSTRUCTED CASES. One real world at GO (a run where an entitled driver exists), one driver of it given a hard brake for 0.4 s with the sim's reason forced to name the player, so that ONLY
       the path rule decides: the player's centre at a place before the shared region (not entered), at it (entered), and Jay's own case. */
    const src = reads.find((e) => e.R?.atGo && e.R.entitled.length > 0 && !e.x.type.accel);
    check(!!src, "EXPOSURE: a pooled run with an entitled driver at GO to build the cases on");
    if (!src) return;
    const g = src.R.atGo, L = g.world.course.at[g.targetK].layout, p = L.paths[g.me.route], k = g.targetK;
    const aId = src.R.entitled.find((id) => { const a = g.world.actors.find((c) => c.id === id); return a && conflictOf(L, a.route, g.me.route) && conflictOf(L, g.me.route, a.route); });
    check(aId != null, `EXPOSURE: in ${tag(src.x)} the entitled driver ${aId} has a conflict with the player's route both ways`);
    if (aId == null) return;
    const a0 = g.world.actors.find((c) => c.id === aId), meet = conflictOf(L, a0.route, g.me.route), back = conflictOf(L, g.me.route, a0.route);
    const BRAKE_TICKS = Math.ceil((REACT_HOLD + 0.1) / DT), V0 = 9;
    /* Brake `car` (an actor, placed at s0, going) for BRAKE_TICKS ticks at 2.0 m/s^2 (past REACT_AT) with the player's centre at meS; the sim's reason forced to name the player. */
    const brake = (car, meS) => {
      const me = { ...g.me, s: meS, v: 5 };
      let react = { entitled: [car.id], cars: {} }, found = [];
      let cur = { ...car, v: V0, going: true };
      for (let i = 0; i < BRAKE_TICKS; i++) {
        const nxt = { ...cur, v: cur.v - 2.0 * DT };
        const prev = { me, world: { ...g.world, actors: [...g.world.actors.filter((c) => c.id !== car.id), cur] } };
        const world = { ...g.world, actors: [...g.world.actors.filter((c) => c.id !== car.id), nxt] };
        const r = reactionsOf(prev, world, me, g.def ?? src.x.type, react, { reasonOf: () => true });
        react = r.react; found = found.concat(r.found.filter((f) => f.id === car.id)); cur = nxt;
      }
      return found;
    };
    const car = { ...a0, s: Math.max(0, Math.min(meet.a - 6, back.clearOf - 1)) };
    check(2.0 > REACT_AT && BRAKE_TICKS * DT >= REACT_HOLD, `the synthetic brake (2.0 m/s^2 for ${BRAKE_TICKS * DT} s) is past the thresholds the slice 13 reading used (REACT_AT ${REACT_AT}, hold ${REACT_HOLD})`);
    const entered = brake(car, meet.b + 0.5), before = brake(car, Math.max(0, meet.b - 3));
    check(entered.length > 0 && entered.some((f) => f.fty), `CASE AROSE: the same driver, braking the same, with the player's centre in the shared region (at ${(meet.b + 0.5).toFixed(1)} m, it begins at ${meet.b.toFixed(1)}) is marked failedToYield`);
    check(before.length === 0, `NEGATIVE: the same driver braking the same, the player still ${(3).toFixed(0)} m short of the shared region (not entered), is NOT marked${before.length ? ` -- marked ${JSON.stringify(before)}` : ""}`);
    /* Jay's case: a car on a route that does not conflict with the player's, into a different lane than the player's exit, braking while the player has turned cleanly into its own lane. */
    let lane2 = null;
    for (const e of reads) {
      const LL = e.R?.atGo?.world.course.at[e.R.atGo.targetK].layout, pm = e.R?.atGo && LL.paths[e.R.atGo.me.route];
      if (!pm) continue;
      const r2 = Object.keys(LL.paths).find((r) => r !== e.R.atGo.me.route && LL.paths[r].to !== pm.to && !conflictOf(LL, r, e.R.atGo.me.route) && !conflictOf(LL, e.R.atGo.me.route, r) && e.R.atGo.world.actors.some((c) => c.route === r && c.k === e.R.atGo.targetK));
      if (r2) { lane2 = { e, r2 }; break; }
    }
    check(!!lane2, "EXPOSURE: a pooled world with a driver on a route that neither conflicts with the player's nor shares its exit (Jay's second lane)");
    if (lane2) {
      const g2 = lane2.e.R.atGo, L2 = g2.world.course.at[g2.targetK].layout, p2 = L2.paths[g2.me.route], c2 = g2.world.actors.find((c) => c.route === lane2.r2 && c.k === g2.targetK);
      const run2 = (carX, meS) => {
        const me = { ...g2.me, s: meS, v: 5 };
        let react = { entitled: [carX.id], cars: {} }, found = [], cur = { ...carX, v: V0, going: true };
        for (let i = 0; i < BRAKE_TICKS; i++) {
          const nxt = { ...cur, v: cur.v - 2.0 * DT };
          const prev = { me, world: { ...g2.world, actors: [...g2.world.actors.filter((c) => c.id !== carX.id), cur] } };
          const world = { ...g2.world, actors: [...g2.world.actors.filter((c) => c.id !== carX.id), nxt] };
          const r = reactionsOf(prev, world, me, g2.def ?? lane2.e.x.type, react, { reasonOf: () => true });
          react = r.react; found = found.concat(r.found.filter((f) => f.id === carX.id)); cur = nxt;
        }
        return found;
      };
      const into = p2.clearAt + 2;
      const braked = run2({ ...c2, s: Math.max(0, c2.s) }, into);
      check(braked.length === 0, `JAY'S CASE: the player has turned cleanly into its lane (${into.toFixed(1)} m along, past the box) and a driver on ${lane2.r2}, another lane, brakes hard: NOT marked${braked.length ? ` -- marked ${JSON.stringify(braked)}` : ""}`);
      check(p2.to !== L2.paths[lane2.r2].to && !conflictOf(L2, lane2.r2, g2.me.route), `CASE AROSE: that driver's route ends in another lane (${L2.paths[lane2.r2].to} against ${p2.to}) and has no conflict with the player's`);
      /* the slice 13 reading (the sim's reason naming the player, thresholds passed) WOULD have counted it: the reaction is real, only the path is missing */
      check(BRAKE_TICKS * DT * 2.0 > 0 && REACT_AT < 2.0, "CASE AROSE: the brake in that case passes the slice 13 thresholds, so before this slice it would have been marked");
    }
    /* A driver the player's exit lane is shared with: the player is in the lane ahead of it, braking behind, counts. */
    const sameTo = Object.keys(L.paths).find((r) => r !== g.me.route && L.paths[r].to === p.to && !conflictOf(L, r, g.me.route) && g.world.actors.some((c) => c.route === r && c.k === k));
    if (sameTo) {
      const c3 = g.world.actors.find((c) => c.route === sameTo && c.k === k);
      const m = { ...g.me, s: p.clearAt + 1, v: 5 }, prev = { me: m, world: g.world };
      let react = { entitled: [c3.id], cars: {} }, found = [], cur = { ...c3, v: V0, going: true };
      for (let i = 0; i < BRAKE_TICKS; i++) {
        const nxt = { ...cur, v: cur.v - 2.0 * DT };
        const r = reactionsOf({ me: m, world: { ...g.world, actors: [...g.world.actors.filter((c) => c.id !== c3.id), cur] } }, { ...g.world, actors: [...g.world.actors.filter((c) => c.id !== c3.id), nxt] }, m, g.def ?? src.x.type, react, { reasonOf: () => true });
        react = r.react; found = found.concat(r.found.filter((f) => f.id === c3.id)); cur = nxt;
      }
      void prev;
      check(found.length > 0, `a driver whose route shares the player's exit lane (${sameTo}), with the player out of the box into it, braking behind it IS marked`);
    } else console.log("        no route shares the player's exit without conflicting in this world: the shared-lane branch is not exercised here [M, this run]");
  }

  console.log("  28.3 THE HEADLIGHT BEAM (slice 20; replaces the time ruler)");
  {
    /* Sample frames: the freeze, and every 10th tick of the wait, of the wait seeds of every type (plain and signalled), through press and roundTick as the screen does. */
    const SAMPLE = [...TYPES, ...SIGNAL_TYPES].filter((t) => !t.accel).flatMap((t) => t.pools.wait.slice(0, 3).map((seed) => ({ type: t, seed })));
    let frames = 0, relMoving = 0, atRest = 0, otherMoving = 0, bends = 0, clipped = 0, fullReach = 0;
    const bad = { count: [], reach: [], origin: [], extra: [], follows: [] };
    for (const { type, seed } of SAMPLE) {
      let rs = toDecision(type, seed, type.cars);
      if (!rs) continue;
      for (let i = 0; i < 120 && !rs.end; i++) {
        if (i % 10 === 0) {
          frames++;
          const w = rs.world, me = rs.me, k = me.k ?? 0, rel = new Set(relevantIds(w, me)), beams = beamsOf(w, me), tg = `${type.id}#${seed}@${i}`;
          for (const a of atNode(w, w.actors, k)) {
            if (a.id === me.id || a.shadow || a.player || a.route == null) continue;
            const b1 = beams.filter((r) => r.id === a.id);
            if (rel.has(a.id) && a.v > AT_REST) {
              relMoving++;
              if (b1.length !== 1) { bad.count.push(`${tg} ${a.id} ${b1.length}`); continue; }
              const b = b1[0], Lq = w.course.at[b.k].layout.paths[b.route];
              /* THE REACH, stated here: the speed times 2 s along the route from the nose, or to the route's end where that is nearer */
              const want = Math.min(a.v * 2, Lq.length - b.from);
              if (Math.abs(b.end - b.from - want) > 0.2) bad.reach.push(`${tg} ${a.id} ${(b.end - b.from).toFixed(2)} vs ${want.toFixed(2)}`);
              if (a.v * 2 <= Lq.length - b.from) fullReach++; else clipped++;
              if (!(b.from >= a.s && b.from - a.s <= 8)) bad.origin.push(`${tg} ${a.id} origin ${(b.from - a.s).toFixed(2)} m ahead of the centre`);
              const P0 = poseOnGraph(w.course, b.k, b.route, b.from), P2 = poseOnGraph(w.course, b.k, b.route, b.end), straight = Math.hypot(P2.x - P0.x, P2.y - P0.y);
              if (straight > b.end - b.from + 0.2) bad.follows.push(`${tg} ${a.id}`);
              if (b.end - b.from - straight > 0.5) bends++;
            } else if (b1.length) bad.extra.push(`${tg} ${a.id} rest/irrelevant`);
            if (rel.has(a.id) && !(a.v > AT_REST)) atRest++;
            if (!rel.has(a.id) && a.v > AT_REST) otherMoving++;
          }
          for (const r of beams) if (!rel.has(r.id)) bad.extra.push(`${tg} ${r.id} not relevant`);
        }
        if (rs.phase === "frozen") rs = press(rs);
        rs = roundTick(rs);
      }
    }
    check(frames >= 40 && relMoving >= 30, `EXPOSURE: ${frames} frames (the freeze and the wait, every 10th tick) over ${SAMPLE.length} rounds, ${relMoving} relevant moving cars read (at least 40 and 30) [M, this run]`);
    check(bad.count.length === 0, `each relevant moving car has exactly one beam${bad.count.length ? ` -- not ${bad.count.slice(0, 4).join("; ")}` : ""}`);
    check(fullReach >= 20, `EXPOSURE: ${fullReach} beams ran their full reach on the route and ${clipped} were cut short by the route's end (at least 20 full) [M, this run]`);
    check(bad.reach.length === 0, `its reach is speed x 2 s along the car's route from its nose, within 0.2 m (or to the route's end), on every one${bad.reach.length ? ` -- not ${bad.reach.slice(0, 4).join("; ")}` : ""}`);
    check(bad.origin.length === 0, `the beam starts at the car's nose (between its centre and 8 m ahead of it)${bad.origin.length ? ` -- not ${bad.origin.slice(0, 4).join("; ")}` : ""}`);
    check(bends >= 1 && bad.follows.length === 0, `EXPOSURE: ${bends} beams round a bend (the route's length is more than 0.5 m longer than the straight line); and no beam is further from the nose, in the plane, than along the route${bad.follows.length ? ` -- not ${bad.follows.slice(0, 4).join("; ")}` : ""}`);
    check(atRest >= 5 && otherMoving >= 5, `EXPOSURE: ${atRest} relevant cars at rest and ${otherMoving} moving cars that are not relevant were in the sampled frames (at least 5 each) [M, this run]`);
    check(bad.extra.length === 0, `no beam on a car at rest, on a car that is not relevant, or on anything else: those keep only the plain headlights${bad.extra.length ? ` -- not ${bad.extra.slice(0, 4).join("; ")}` : ""}`);
    const rsrc = readFileSync(new URL("../../src/game/beam.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), gsrc = readFileSync(new URL("../../src/game/Game.jsx", import.meta.url), "utf8");
    check(!/fillText|strokeText|measureText|String\(/.test(rsrc), "no text is drawn by the beam's module: no fillText, strokeText, measureText or number-to-string (source text, comments removed)");
    check(!/openFor|owesWay|openTo|blockedBy|round\.js|reason\.js|verdict/.test(rsrc), "the beam reads no verdict and no opening (beam.js imports neither round.js nor reason.js, and calls neither openFor nor owesWay), and its colour is one fixed fill: it is information, never the answer (source text, comments removed)");
    check((rsrc.match(/rgba\(/g) ?? []).length === 1, "the beam has exactly one colour (a single rgba in its source), so none changes by verdict");
    check((gsrc.match(/drawBeams\(ctx/g) ?? []).length === 1 && /import \{ drawBeams \} from "\.\/beam\.js"/.test(gsrc) && gsrc.indexOf("drawBeams(ctx") > gsrc.indexOf("for (const id of relevantIds(world, drawMe))") && gsrc.indexOf("drawBeams(ctx") < gsrc.indexOf("THE GHOSTS"), "Game.jsx draws the beams once, in the 2D overlay after the world and the relevant rings, with the view's own projector (source text)");
    void setTarget; void LIMIT;
  }
}
