/* =====================================================================
   THE CHECK'S OWN READING OF A REACTION (slice 13): a second statement of the rule round.js reactionsOf applies, written from the sim's calls and the spec's numbers
   and sharing nothing with round.js but the round it reads. "Entitled" is whom the player owed the way at GO (blockedBy of the player put back at its line, or the box's
   own question for a car frozen in the intersection); "reacts" is the speed of that driver falling past the spec's thresholds over ticks in which the sim's own reason
   (whatStops: the player is what constrains it; or it is held at its line by blockedBy of the player) names the player. The numbers are restated HERE, not imported:
   a check that read the code's constants could not see them wrong.
   ===================================================================== */
import { blockedBy, atNode, whatStops, openTo, DT } from "../../src/sim/crossing.js";
import { HARSH_AT } from "../../src/sim/traffic.js";
import { movementLight } from "../../src/sim/signal.js";
import { driveDecision } from "./round-drive.mjs";

export const SPEC = { accel: 1.5, hold: 0.3, loss: 5 / 3.6 };   // the spec's REACT_AT m/s^2, 0.3 s, 5 km/h [invented, for Jay]
const EPS = 1e-6;

/* Whom the player owed the way, in this world: a line round asks the player put back at its line at rest, a box round the player as it stands once the light has left
   green and at its line on the green (the box's own two branches; the amber clause of box.js holdsBox is not restated here, so an amber is read as a red). */
export function owedTo(rs, a) {
  /* A MERGE ROUND (slice 14b), the check's own statement: the player owes the way to a car of the lane one to the LEFT of its acceleration lane (the through lane beside it) that is level with it or behind --
     its distance still to run to the seam at least the player's less the two cars' half-lengths (the car's nose not clear of the player's tail), the coordinate the sim's neighbours use. */
  if (rs.def?.accel) {
    const w = rs.world, L = w.course.at[rs.me.k ?? 0].layout, p = L.paths[rs.me.route], leg = L.legs[p.to], q = a.route != null && L.paths[a.route];
    if (!leg?.accel || !q) return false;
    const want = L.legAt(leg.base, leg.pos - 1);
    return q.to === want && (q.length - a.s) - (p.length - rs.me.s) >= -(4.5 + 4.5) / 2;
  }
  const w = rs.world, k = rs.me.k ?? 0, L = w.course.at[k].layout, p = L.paths[rs.me.route], live = w.lights?.[k]?.live ?? null, t = w.t ?? 0;
  const line = { ...rs.me, caution: 1, s: p.stopAt - 2.25, v: 0, going: false, waitingLeft: false, accepted: false, stoppedAt: rs.me.stoppedAt ?? t };
  if (rs.def?.waitIn === "box" && movementLight(L.signal, L.legs[p.from].base, p.intent, t, live) !== "green") return blockedBy({ ...rs.me, caution: 1 }, a, L, 1, t, live);
  return blockedBy(line, a, L, 1, t, live);
}
/* THE PLAYER ENTERED THEIR PATH (slice 17; Jay, 2 December), the check's own statement from the raw conflict table (layout.conflicts["them|me"] = { a, b, clearOf }: `b` the player's metre where
   the shared region begins, `clearOf` the driver's metre where it is out of it) and the paths' own fields, and not from round.js's function: the player's centre is at or past `b` while the driver
   is not yet out of the region; or the same route with the player ahead; or the same exit with the player out of the box into it. A merge round keeps its own rule. `me` is the player after the
   tick, `x` the driver before it. */
export function enteredPath(rs, me, x) {
  if (rs.def?.accel) return true;
  const L = rs.world.course.at[rs.me.k ?? 0].layout, p = L.paths[me.route], q = L.paths[x.route];
  if (x.route === me.route) return me.s > x.s;
  const meet = L.conflicts[x.route + "|" + me.route];
  if (meet && me.s >= meet.b && x.s < L.conflicts[me.route + "|" + x.route].clearOf) return true;
  return p.to === q.to && me.s >= p.clearAt;
}
/* Does the sim's reason for this driver's speed name the player. */
export function reasonNames(rs, a) {
  const w = rs.world, k = rs.me.k ?? 0, L = w.course.at[k].layout, ws = whatStops(a, w);
  return (ws.leader && ws.leader.id === rs.me.id) || (!!ws.held && blockedBy(a, rs.me, L, a.caution, w.t ?? 0, w.lights?.[k]?.live ?? null));
}

/* TURN ORDER AT A STOP (Jay, 1 December: "Without any obstruction though, the first to arrive should always go first"): at GO, a driver owed the way, stopped at a stop
   sign's line and not past it by more than 0.5 m, that the sim would let go (openTo) in the world with the player removed. Blocked by anything else, it is not counted.
   Returns { taken: [ids], blocked: [ids] } -- `blocked` the stopped, owed drivers at a stop who were NOT free: the nuance's own cases. */
export function turnAtGo(rs, entitled) {
  const w = rs.world, k = rs.me.k ?? 0, L = w.course.at[k].layout, taken = [], blocked = [];
  const without = { ...w, actors: w.actors.filter((x) => x.id !== rs.me.id) };
  for (const x of w.actors) {
    if (!entitled.includes(x.id)) continue;
    const q = L.paths[x.route];
    if (x.stoppedAt == null || x.s - q.stopAt > 0.5 || (L.place.control?.[q.from] ?? L.legs[q.from]?.control) !== "stop") continue;
    (openTo(x, without, x.caution) ? taken : blocked).push(x.id);
  }
  return { taken, blocked };
}

/* Drive a round with `make` and read every tick. Returns { r, entitled: [ids], reacted: Set, harsh: Set, slowedElse: Set, ticks }.
   `slowedElse`: entitled drivers that slowed past the thresholds on ticks where the reason did NOT name the player (their own red, a car ahead of them): never counted. */
export function readReactions(type, seed, cars, make, { driven = null, from = null } = {}) {
  let entitled = null, turn = { taken: [], blocked: [] }, atGo = null; const st = new Map(), reacted = new Set(), harsh = new Set(), slowedElse = new Set(), looseReacted = new Set(), noPath = new Set(); let window = 0;
  const r = driveDecision(type, seed, cars, make, { from, onTick: (b, a) => {
    if (b.phase !== "gone" || b.decision.goAt == null || b.me.k !== b.targetK) return;
    const L = b.world.course.at[b.targetK].layout, q = L.paths[a.me.route];
    if (!type.accel && !(a.me.s < q.clearAt)) return;   // a merge round's window is the rest of the round (it ends MERGE_WATCH s after the car has left the lane)
    if (entitled == null) entitled = atNode(b.world, b.world.actors, b.targetK).filter((x) => x.id !== b.me.id && !x.shadow && !x.player && x.route != null && owedTo(b, x)).map((x) => x.id);
    if (window === 0) { atGo = b; turn = turnAtGo(b, entitled); for (const id of turn.taken) reacted.add(id); }
    window++;
    const next = new Map(a.world.actors.map((x) => [x.id, x]));
    for (const x of atNode(b.world, b.world.actors, b.targetK)) {
      if (!entitled.includes(x.id)) continue;
      const y = next.get(x.id);
      if (!y) continue;
      const s = st.get(x.id) ?? { run: 0, top: null, runE: 0, topE: null, runL: 0, topL: null }, decel = (x.v - y.v) / DT, namedAny = decel > 0 && reasonNames(b, x);
      /* LOOSE: the slice 13 reading, the sim's reason naming the player and nothing about the path (what the count of reactions that no longer count is taken against). */
      if (namedAny) {
        s.runL = decel > SPEC.accel ? s.runL + 1 : 0; s.topL = s.topL == null ? x.v : Math.max(s.topL, x.v);
        if (s.runL * DT >= SPEC.hold - EPS || s.topL - y.v >= SPEC.loss - EPS || decel > HARSH_AT) looseReacted.add(x.id);
      } else { s.runL = 0; s.topL = null; }
      const named = namedAny && enteredPath(b, a.me, x);
      if (namedAny && !named) noPath.add(x.id);
      if (named) {
        s.run = decel > SPEC.accel ? s.run + 1 : 0; s.top = s.top == null ? x.v : Math.max(s.top, x.v);
        if (s.run * DT >= SPEC.hold - EPS || s.top - y.v >= SPEC.loss - EPS) reacted.add(x.id);
        if (decel > HARSH_AT) { harsh.add(x.id); reacted.add(x.id); }
      } else { s.run = 0; s.top = null; }
      if (decel > 0 && !named) {
        s.runE = decel > SPEC.accel ? s.runE + 1 : 0; s.topE = s.topE == null ? x.v : Math.max(s.topE, x.v);
        if (s.runE * DT >= SPEC.hold - EPS || s.topE - y.v >= SPEC.loss - EPS) slowedElse.add(x.id);
      } else { s.runE = 0; s.topE = null; }
      st.set(x.id, s);
    }
  } });
  void driven;
  return r && { r, entitled: entitled ?? [], reacted, looseReacted, noPath, harsh, slowedElse, window, turn, atGo };
}
