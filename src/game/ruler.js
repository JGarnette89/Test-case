/* =====================================================================
   THE TIME RULER (slice 17; Jay, 2 December: "I'd like something done to clarify how far the approaching vehicles are so a player turning can decide right away if they can make the gap
   or they'll need to wait for cross traffic").

   In front of each approaching car the decision frame marks relevant (stage.js relevantIds), on that car's own lane: a strip from its nose, with a tick at 1, 2 and 3 seconds of travel at the
   speed it has NOW. It is INFORMATION, NOT THE ANSWER: it shows where the car will be if it holds its speed, it never says go or wait, and it does not change with the player's choice (GAME.md
   rule 1). A car at rest gets none. It is drawn on every level and under both looks (Game.jsx, the 2D overlay). TICKS_S [invented, for Jay].

   The geometry is the sim's own: a position along the car's route (`s`) turned into a place by graph.js poseOnGraph, so a bend is followed; nothing here is a second reading of where a car
   will be. `rulersOf` is pure (the check reads it); `drawRulers` paints it.
   ===================================================================== */
import { AT_REST } from "../sim/crossing.js";
import { poseOnGraph } from "../sim/graph.js";
import { lenOf } from "../sim/traffic.js";
import { relevantIds } from "./stage.js";

export const TICKS_S = [1, 2, 3];   // seconds of travel at the car's current speed [invented, for Jay]
const STEP_M = 0.5;                  // metres between samples of the strip [instrument]

/* One ruler per relevant car moving faster than AT_REST: { id, k, route, from, v, end, ticks: [{ secs, s }] }. `from` is the car's nose along its route; a tick is `from + v * secs`, kept only
   while it is still on the route (the sim's path ends at its own end, and past it the car is another node's). */
export function rulersOf(world, me) {
  const k = me.k ?? 0, L = world.course?.at[k]?.layout;
  if (!L) return [];
  const out = [];
  for (const id of relevantIds(world, me)) {
    const a = world.actors.find((c) => c.id === id), q = a && L.paths[a.route];
    if (!q || !(a.v > AT_REST)) continue;
    const from = a.s + lenOf(a) / 2;
    out.push({ id, k: a.k ?? 0, route: a.route, from, v: a.v, end: Math.min(q.length, from + a.v * TICKS_S[TICKS_S.length - 1]), ticks: TICKS_S.map((secs) => ({ secs, s: from + a.v * secs })).filter((t) => t.s <= q.length) });
  }
  return out;
}

/* The strip fades with distance: alpha from FADE_NEAR at the nose to FADE_FAR at the 3 s tick [invented]. */
const FADE_NEAR = 0.85, FADE_FAR = 0.2;

export function drawRulers(ctx, view, world, me) {
  const size = view.size, k = view.k;
  ctx.save();
  ctx.lineCap = "round";
  for (const r of rulersOf(world, me)) {
    if (!(r.end > r.from)) continue;
    const n = Math.max(1, Math.ceil((r.end - r.from) / STEP_M)), pts = [];
    for (let i = 0; i <= n; i++) { const q = poseOnGraph(world.course, r.k, r.route, r.from + ((r.end - r.from) * i) / n); pts.push(view.P(q.x, q.y, q.z ?? 0)); }
    if (pts.every(([x, y]) => x < -50 || x > size.w + 50 || y < -50 || y > size.h + 50)) continue;
    ctx.lineWidth = Math.max(3, 0.7 * k);
    for (let i = 1; i < pts.length; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${(FADE_NEAR + (FADE_FAR - FADE_NEAR) * (i / n)).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
    }
    for (const t of r.ticks) {
      const i = Math.min(n, Math.max(1, Math.round(((t.s - r.from) / (r.end - r.from)) * n))), [px, py] = pts[i], [qx, qy] = pts[i - 1];
      const dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, h = Math.max(6, 1.6 * k);
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(px - nx * h, py - ny * h); ctx.lineTo(px + nx * h, py + ny * h); ctx.stroke();
      ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#14161a"; ctx.fillText(String(t.secs), px + nx * (h + 8), py + ny * (h + 8));
      ctx.fillStyle = "#ffffff"; ctx.fillText(String(t.secs), px + nx * (h + 8) - 0.5, py + ny * (h + 8) - 0.5);
    }
  }
  ctx.restore();
}
