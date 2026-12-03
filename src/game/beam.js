/* =====================================================================
   THE HEADLIGHT BEAM (slice 20; Jay, 3 December: "The indicator needs to show both distance and speed of the approaching vehicle, but without relying on the player interpreting numbers in
   their head to judge the gap. The long line with the number indicating seconds ... takes the player completely out of the game"). It replaces slice 17's ruler.

   In front of each approaching car the decision frame marks relevant (stage.js relevantIds): a pool of light on the road ahead of it, on that car's own lane, soft and bright at the car and
   fading to its tip. Its REACH is the road the car covers in BEAM_S seconds at the speed it has NOW [invented, for Jay]: a fast car throws a long beam, a slow one a short beam, a car at rest
   none. Distance is the car's own place in the world; speed is how far its light reaches toward the player's path. No ticks, no text, no number.

   IT IS INFORMATION, NOT THE ANSWER (GAME.md rule 1): it never changes colour by verdict and nothing in it depends on the player's choice. A car that is not relevant, or is at rest, has only the
   plain short headlights every car has, so the relevant ones stand out by reach and brightness alone.

   The geometry is the sim's own: a position along the car's route (`s`) turned into a place by graph.js poseOnGraph, so a bend is followed. `beamsOf` is pure (the check reads it); `drawBeams`
   paints it in the 2D overlay with the view's own projector, additively, so it lies on the road under both looks.
   ===================================================================== */
import { AT_REST } from "../sim/crossing.js";
import { poseOnGraph } from "../sim/graph.js";
import { lenOf } from "../sim/traffic.js";
import { relevantIds } from "./stage.js";

export const BEAM_S = 2;   // seconds of travel at the car's current speed [invented, for Jay]
const STEP_M = 1;          // metres between samples of the beam [instrument]

/* One beam per relevant car moving faster than AT_REST: { id, k, route, from, v, reach, end }. `from` is the car's nose along its route, `reach` is v * BEAM_S, and `end` is where the light
   stops: `from + reach`, or the route's end where that is nearer (past it the car is another node's). */
export function beamsOf(world, me) {
  const k = me.k ?? 0, L = world.course?.at[k]?.layout;
  if (!L) return [];
  const out = [];
  for (const id of relevantIds(world, me)) {
    const a = world.actors.find((c) => c.id === id), q = a && L.paths[a.route];
    if (!q || !(a.v > AT_REST)) continue;
    const from = a.s + lenOf(a) / 2, reach = a.v * BEAM_S;
    out.push({ id, k: a.k ?? 0, route: a.route, from, v: a.v, reach, end: Math.min(q.length, from + reach) });
  }
  return out;
}

/* The wedge: from a car's width at the nose to about a lane at the tip, half-widths in metres [invented]; alpha from ALPHA_NEAR at the car to nothing at the tip [invented]. */
const HALF_NEAR = 1.0, HALF_FAR = 2.4, ALPHA_NEAR = 0.95;

export function drawBeams(ctx, view, world, me) {
  const size = view.size;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const b of beamsOf(world, me)) {
    if (!(b.end > b.from)) continue;
    const n = Math.max(2, Math.ceil((b.end - b.from) / STEP_M)), L = [], R = [];
    for (let i = 0; i <= n; i++) {
      const q = poseOnGraph(world.course, b.k, b.route, b.from + ((b.end - b.from) * i) / n), h = ((q.heading ?? 0) * Math.PI) / 180, half = HALF_NEAR + (HALF_FAR - HALF_NEAR) * (i / n);
      L.push(view.P(q.x - Math.sin(h) * half, q.y + Math.cos(h) * half, q.z ?? 0)); R.push(view.P(q.x + Math.sin(h) * half, q.y - Math.cos(h) * half, q.z ?? 0));
    }
    if (L.every(([x, y]) => x < -50 || x > size.w + 50 || y < -50 || y > size.h + 50)) continue;
    for (let i = 1; i <= n; i++) {
      const a = ALPHA_NEAR * (1 - (i - 0.5) / n) ** 1.1;
      ctx.fillStyle = `rgba(255,236,176,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(L[i - 1][0], L[i - 1][1]); ctx.lineTo(L[i][0], L[i][1]); ctx.lineTo(R[i][0], R[i][1]); ctx.lineTo(R[i - 1][0], R[i - 1][1]); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}
