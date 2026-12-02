/* =====================================================================
   THE GAME'S REASONING, DRAWN (slice 13; Jay, 1 December: "the game's reasoning is drawn over the scene, BOTH as a replay after every round AND as a live
   learn toggle"). It is a learning aid: drawn live it gives the answer away, which is the player's choice. ONE DRAWING FUNCTION, `drawReasoning`, used by the
   replay (Game.jsx runReplay) and by the live toggle (Game.jsx runRound); no React, no state, and nothing here changes a verdict.

   Every number it draws is a call the sim or the round already makes, never a second reading (GAME.md rule 4):
   - THE CLAIM of a relevant car (stage.js relevantIds): its own path from its nose to where its footprint first touches the player's path
     (crossing.js conflictOf), red while the sim says the player owes it the way (round.js owesWay), grey when not. A car at rest at its line claims nothing
     until it goes, which is the sim's rule (a stopped vehicle claims nothing, CLAUDE.md), so it has a ring and no band;
   - THE CONFLICT POINT: a ring on the PLAYER's path at the player's `s` where the two first touch (conflictOf's `b`);
   - THE WAY: a bar, green while round.js openFor is open and red while shut, one cell per recorded tick, scrolling with time, a marker at GO;
   - THE WORDS: one line saying why the way is shut now, from the same calls (the car that holds it and its seconds to the conflict, or the light).
   ===================================================================== */
import { conflictOf, AT_REST } from "../sim/crossing.js";
import { poseOnGraph } from "../sim/graph.js";
import { lenOf } from "../sim/traffic.js";
import { relevantIds } from "./stage.js";
import { openFor, owesWay } from "./round.js";
import { playerLight } from "./box.js";
import { mergeWords } from "./merge.js";

/* The bar's span in seconds of the round: how much of the past is drawn and how much room is left for what is to come [invented]. */
export const BAR_PAST = 10, BAR_NEXT = 3;
export const BAR_FROM_BOTTOM = 150;   // px from the bottom of the screen to the bar, clear of the button above which it sits (Game.jsx BUTTON_H + margins) [invented]
export const CLAIM_RED = "rgba(255,72,60,0.55)", CLAIM_GREY = "rgba(190,196,206,0.40)";
const WAY_GREEN = "#34d27b", WAY_RED = "#ff3b30", STEP_M = 0.5;

const playerOf = (rs, world) => world.actors.find((a) => a.player && !a.shadow) ?? rs.me;
const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/* Where a car stands on the player's approach, said as the player would: "oncoming", "from your right" or "from your left", from the two paths' own stop poses. */
function relation(world, me, a) {
  const L = world.course.at[me.k ?? 0].layout, pm = L.paths[me.route], pa = L.paths[a.route];
  const m = poseOnGraph(world.course, me.k ?? 0, me.route, pm.stopAt), q = poseOnGraph(world.course, me.k ?? 0, a.route, pa.stopAt);
  if (Math.abs(norm(q.rot - m.rot)) > 135) return "oncoming";
  const th = (m.rot * Math.PI) / 180, side = (q.x - m.x) * -Math.sin(th) + (q.y - m.y) * Math.cos(th);   // y is down: (-sin, cos) is the right of a heading
  return side > 0 ? "right" : "left";
}

/* THE CLAIMS: one per relevant car. `from`/`to` are the car's own centre `s` (to = where its footprint first touches the player's path, or, once it is inside
   the conflict, the last `s` of it); `nose` is the same two shifted half a car forward, which is what is drawn. `secs` is the seconds the car takes to reach the
   conflict at its speed. `ring` is the player's `s` at the first touch. Pure; the sim's calls only. */
export function claimsOf(def, me, world) {
  const k = me.k ?? 0, L = world.course?.at[k]?.layout;
  if (!L || me.route == null) return [];
  const out = [];
  for (const id of relevantIds(world, me)) {
    const a = world.actors.find((c) => c.id === id);
    const meet = a && conflictOf(L, a.route, me.route), back = a && conflictOf(L, me.route, a.route);
    if (!meet || !back) continue;
    const moving = (a.v ?? 0) > AT_REST || !!a.going, inside = a.s >= meet.a;
    const to = inside ? back.clearOf : meet.a, half = lenOf(a) / 2;
    const claims = moving && to > a.s;
    out.push({
      id, route: a.route, k: a.k ?? 0, claims, inside, moving, holds: owesWay(def, me, world, a),
      from: a.s, to: claims ? to : a.s, nose: [a.s + half, (claims ? to : a.s) + half],
      secs: moving && !inside && a.v > AT_REST ? Math.max(0, (meet.a - a.s) / a.v) : null,
      ring: meet.b, rel: relation(world, me, a), stoppedAt: a.stoppedAt ?? null,
    });
  }
  return out;
}

/* WHY THE WAY IS SHUT, in a line, or null when it is open. Built from the claims (the car that holds it and its seconds) and the light. */
export function whyWords(def, me, world, claims = claimsOf(def, me, world)) {
  if (openFor(def, me, world)) return null;
  if (def.accel) return mergeWords(me, world);   // slice 14b: the sim's own two halves of the gap, named
  const rel = { oncoming: "Oncoming car", right: "Car from your right", left: "Car from your left" };
  const holders = claims.filter((c) => c.holds).sort((p, q) => (p.inside === q.inside ? (p.secs ?? Infinity) - (q.secs ?? Infinity) : p.inside ? -1 : 1));
  const h = holders[0];
  if (h) {
    if (h.inside) return `${rel[h.rel]} is already in the intersection`;
    if (h.secs != null && h.moving) return `${rel[h.rel]} ${h.secs.toFixed(1)} s away`;
    if (h.stoppedAt != null && me.stoppedAt != null && h.stoppedAt < me.stoppedAt) return `Car ${h.rel === "oncoming" ? "opposite" : `to your ${h.rel}`} stopped first`;
    return `Car ${h.rel === "oncoming" ? "opposite" : `to your ${h.rel}`} has the way`;
  }
  if (playerLight(null, me, world) === "red") return "Your light is red";
  return "Somebody is crossing";
}

/* THE WAY, tick by tick: [{ t, open }] for the recorded ticks inside the bar's span ending at `now`, `open` being round.js openFor of that tick's own world and
   car, kept on the entry so a frame does not ask twice. `tape` is [{ t, world, me }]. */
export function wayBar(def, tape, now) {
  const out = [];
  for (let i = tape.length - 1; i >= 0 && tape[i].t >= now - BAR_PAST - 1e-9; i--) {
    const e = tape[i];
    if (e.t > now + 1e-9) continue;
    if (e.open === undefined) e.open = !!openFor(def, e.me, e.world);
    out.push({ t: e.t, open: e.open });
  }
  return out.reverse();
}

/* THE DRAWING. `view` is iso/project.js viewOf with `size` added ({ w, h } of the canvas), `rs` the round as { def, me, decision, tape }, `world` the world drawn. */
export function drawReasoning(ctx, view, rs, world) {
  const def = rs.def, me = playerOf(rs, world), size = view.size, k = view.k;
  const claims = claimsOf(def, me, world);
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const c of claims) {
    if (c.claims) {
      ctx.strokeStyle = c.holds ? CLAIM_RED : CLAIM_GREY; ctx.lineWidth = Math.max(6, 1.7 * k);
      ctx.beginPath();
      const n = Math.max(1, Math.ceil((c.nose[1] - c.nose[0]) / STEP_M));
      for (let i = 0; i <= n; i++) {
        const q = poseOnGraph(world.course, c.k, c.route, c.nose[0] + ((c.nose[1] - c.nose[0]) * i) / n), [px, py] = view.P(q.x, q.y, q.z ?? 0);
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
  }
  for (const c of claims) {
    const q = poseOnGraph(world.course, me.k ?? 0, me.route, c.ring), [px, py] = view.P(q.x, q.y, q.z ?? 0);
    ctx.strokeStyle = c.holds ? "#ff6a5e" : "#cfd5df"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px, py, Math.max(7, 1.5 * k), 0, Math.PI * 2); ctx.stroke();
  }
  /* THE WAY, and the words over it. */
  const now = world.t ?? 0, tape = rs.tape ?? [], x0 = 16, w = size.w - 32, h = 12, y = size.h - BAR_FROM_BOTTOM, span = BAR_PAST + BAR_NEXT;
  const xAt = (t) => x0 + ((t - (now - BAR_PAST)) / span) * w;
  ctx.fillStyle = "rgba(20,22,26,0.75)"; ctx.fillRect(x0 - 3, y - 3, w + 6, h + 6);
  const cells = wayBar(def, tape, now);
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], tEnd = i + 1 < cells.length ? cells[i + 1].t : now, a = Math.max(x0, xAt(c.t)), b = Math.min(x0 + w, xAt(tEnd));
    if (b <= a) continue;
    ctx.fillStyle = c.open ? WAY_GREEN : WAY_RED; ctx.fillRect(a, y, b - a, h);
  }
  /* THE NOW CELL: the way as it is this instant (round.js openFor, through whyWords), five pixels wide, so the bar has its present even at the freeze, where nothing has been recorded yet. */
  const why = whyWords(def, me, world, claims), words = why ?? "The way is open";
  ctx.fillStyle = why ? WAY_RED : WAY_GREEN; ctx.fillRect(Math.max(x0, xAt(now) - 5), y, 5, h);
  const goAt = rs.decision?.goAt;
  if (goAt != null && goAt >= now - BAR_PAST) {
    const gx = xAt(goAt);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(gx - 1.5, y - 7, 3, h + 14);
    ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText("GO", gx, y - 8);
  }
  ctx.fillStyle = "#ffffff"; ctx.fillRect(xAt(now) - 1, y - 3, 2, h + 6);   // now
  ctx.font = "700 15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = ctx.measureText(words).width + 20;
  ctx.fillStyle = "rgba(20,22,26,0.8)"; ctx.fillRect(size.w / 2 - tw / 2, y - 34, tw, 22);
  ctx.fillStyle = why ? "#ffb3ab" : WAY_GREEN; ctx.fillText(words, size.w / 2, y - 23);
  ctx.restore();
  return { claims, words };
}
