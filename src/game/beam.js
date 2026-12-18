/* =====================================================================
   THE HEADLIGHT BEAMS, BY NIGHT (slice 20 made them; slice 24, Jay 4 December: "give all vehicles headlights that actually cast shadows. Right now only vehicles predicted you have to wait
   for have headlamps, and it makes it too obvious who you need to wait for. Keep the speed/direction having an affect on the projection of the beams").

   EVERY VEHICLE has a beam, at night, at dusk at half the strength, and never by day (daynight.js BEAM_STRENGTH): cars, trucks, buses, parked cars, the player's own. Nothing in here reads who is relevant, a verdict or an opening, so a
   beam can never single anybody out (GAME.md rule 1): it is information about the vehicle, not about the player's decision.

   SPEED AND DIRECTION shape it. The REACH is the road covered in BEAM_S seconds at the vehicle's speed now [invented, for Jay], and never less than BEAM_MIN [invented], so a car at rest or
   creeping keeps a short pool and does not mark itself out by being dark. The DIRECTION is the vehicle's own route through a bend (graph.js poseOnGraph, the sim's geometry); a vehicle off
   its route, changing lanes, throws it straight along its body's heading.

   THE LIGHT IS CUT by the other vehicles (Jay: "actually cast shadows"): the beam is clipped by a visibility polygon cast in plan view from the vehicle's nose against the other vehicles' FULL
   footprints, by highway.js's own ray-cast (`viewPolygon`, the one the view cone uses; a second one would be two implementations of one quantity). A car's body stops light though its windows let
   you see through it, so the light uses full footprints where the view cone uses cores [invented, for Jay]. Light does not pass through a vehicle: the road behind a car, seen from the lamp, is dark.

   `beamsOf` and `litPolygon` are pure (the check reads them); `drawBeams` paints in the 2D overlay with the view's own projector, additively, so it lies on the road under both looks.
   ===================================================================== */
import { poseOnGraph } from "../sim/graph.js";
import { lenOf } from "../sim/traffic.js";
import { wantFor } from "../sim/crossing.js";
import { routeForSignal } from "../sim/drive.js";
import { viewPolygon, footprintOf } from "./highway.js";

export const BEAM_S = 2;     // seconds of travel at the vehicle's current speed [invented, for Jay]
export const BEAM_MIN = 8;   // m: the shortest pool, for a vehicle at rest or slow [invented, for Jay]
const STEP_M = 2;            // metres between samples of the beam [instrument]
export const reachOf = (v) => Math.max(BEAM_MIN, (v ?? 0) * BEAM_S);
/* A vehicle is OFF ITS ROUTE (changing lanes, or driven off its line) when its nose is further than this to the side of the route's, or its heading differs by more than this [invented]. Along the route
   is not tested: the drawn pose is carried up to a tick past the sim's, which moves it along the route and nowhere else. */
export const OFF_ROUTE_M = 0.6, OFF_ROUTE_DEG = 8;
const RAYS_LIT = 36;         // uniform rays of the lit polygon; its corner rays are exact whatever this is [instrument]
const AROUND = 6;            // m beyond the reach within which another vehicle's footprint can still cast on the beam [instrument]

const isVehicle = (p) => !p.ped && !p.trailer;   // the rig's trailer (slice 34) has no head lamps

/* One beam per vehicle pose: { id, mode ("route" | "heading"), v, reach, nose, k, route, from, end, run, legs, pts }; `end` is where it leaves its own route (that route's length when it carries on past it), `run` the metres it covers, `legs` the routes it lies on (legsAhead). `poses` are the drawn poses ({ id, x, y, z, heading (degrees), length, width, ped }); `world` supplies each one's
   speed and place on its route (a parked car has none: it is at rest on its heading). `pts` are the beam's centre line from the nose, { x, y, z, h } with h in radians, STEP_M apart. */
export function beamsOf(world, poses) {
  const byId = new Map((world.actors ?? []).map((a) => [a.id, a]));
  const out = [];
  for (const p of poses) {
    if (!isVehicle(p)) continue;
    const a = byId.get(p.id), v = a && a.v > 0 ? a.v : 0, reach = reachOf(v);
    const hd = ((p.heading ?? 0) * Math.PI) / 180, nose = { x: p.x + (Math.cos(hd) * (p.length ?? 4.5)) / 2, y: p.y + (Math.sin(hd) * (p.length ?? 4.5)) / 2, z: p.z ?? 0 };
    const q = a && a.route != null ? world.course?.at[a.k ?? 0]?.layout.paths[a.route] : null;
    let beam = null, along = null;   // along: the road's height ahead along the route, for a beam that leaves its line
    if (q) {
      const from = Math.min(q.length, a.s + lenOf(a) / 2), P0 = poseOnGraph(world.course, a.k ?? 0, a.route, from), h0 = ((P0.heading ?? 0) * Math.PI) / 180;
      const side = Math.abs(-(nose.x - P0.x) * Math.sin(h0) + (nose.y - P0.y) * Math.cos(h0)), dh = Math.abs((((p.heading ?? 0) - (P0.heading ?? 0) + 540) % 360) - 180);
      along = { from, cos: Math.cos((dh * Math.PI) / 180) };
      if (side <= OFF_ROUTE_M && dh <= OFF_ROUTE_DEG) {
        const legs = legsAhead(world, a, from, reach), run = legs.reduce((t, L) => t + L.s1 - L.s0, 0), n = Math.max(1, Math.ceil(run / STEP_M)), pts = [];
        for (let i = 0; i <= n; i++) { const r = alongLegs(world.course, legs, (run * i) / n); pts.push({ x: r.x, y: r.y, z: r.z ?? 0, h: ((r.heading ?? 0) * Math.PI) / 180 }); }
        beam = { mode: "route", k: a.k ?? 0, route: a.route, from, end: legs[0].s1, run, legs, nose: { x: P0.x, y: P0.y, z: P0.z ?? 0 }, pts };
      }
    }
    if (!beam) {
      /* ON THE HILLS (Jay, 18 December: "The headlights seem to be cutting out when between lanes"): a beam off its route's line (changing lanes) ran straight on at the nose's own height, so where the road climbed
         ahead it went under the road and the light vanished. It now takes the road's height from the route it is leaving, at the same distance on, and the nose's height only where there is no route. */
      const legs = along ? legsAhead(world, a, along.from, reach) : null, run = legs ? legs.reduce((t, L) => t + L.s1 - L.s0, 0) : 0;
      const zAt = (d) => (legs && run > 0 ? alongLegs(world.course, legs, Math.min(run, d * along.cos)).z ?? nose.z : nose.z);
      const n = Math.max(1, Math.ceil(reach / STEP_M)), pts = [];
      for (let i = 0; i <= n; i++) pts.push({ x: nose.x + Math.cos(hd) * ((reach * i) / n), y: nose.y + Math.sin(hd) * ((reach * i) / n), z: zAt((reach * i) / n), h: hd });
      beam = { mode: "heading", k: a?.k ?? null, route: a?.route ?? null, from: null, end: null, nose, pts };
    }
    out.push({ id: p.id, v, reach, ...beam });
  }
  return out;
}

/* THE ROAD THE BEAM LIES ON (Jay, 16 December: the light would "hit an invisible barrier in the road and don't project past it until the car passes that spot"). A route is one piece of the course, and the beam used to stop
   at the piece's end, so at every seam (where one piece of road meets the next) the light ended in a straight line across the road until the car crossed it [M: about 3 in 100 Endless beams, seeds 1, 8 and 17,
   tools/verify-beamseam.mjs]. Past the end it now carries on along the piece the vehicle will be on, chosen as the sim chooses it at the seam: the player's by its signal (drive.js routeForSignal, as stepOnRoute does), anyone
   else's by crossing.js wantFor (the traffic step's own choice). It stops only where the road does (the edge of the world: no join). Legs are { k, route, s0, s1 } in order from the nose, at most MAX_LEGS [instrument]. */
const MAX_LEGS = 4;
export function legsAhead(world, a, from, reach) {
  const course = world.course, legs = [];
  let k = a.k ?? 0, route = a.route, s0 = from, left = reach;
  for (let i = 0; i < MAX_LEGS; i++) {
    const path = course.at[k].layout.paths[route], s1 = Math.min(path.length, s0 + left);
    legs.push({ k, route, s0, s1 });
    left -= s1 - s0;
    if (left <= 1e-9) break;
    const j = course.joins?.[`${k}|${path.to}`];
    if (!j) break;
    const there = course.at[j.k].layout, next = a.player ? routeForSignal(there, j.side, a.signal) : wantFor(world, a, j.k, j.side).route;
    if (!next || !there.paths[next]) break;
    k = j.k; route = next; s0 = 0;
  }
  return legs;
}
/* The pose `d` metres along the legs from the first one's start. */
function alongLegs(course, legs, d) {
  for (let i = 0; i < legs.length; i++) {
    const L = legs[i], len = L.s1 - L.s0;
    if (d <= len + 1e-9 || i === legs.length - 1) return poseOnGraph(course, L.k, L.route, L.s0 + Math.min(d, len));
    d -= len;
  }
}

/* The footprints that can stop light: every vehicle's full footprint, with a bounding circle for the quick test. */
export function footprints(poses) {
  return poses.filter(isVehicle).map((p) => ({ id: p.id, poly: footprintOf(p), x: p.x, y: p.y, r: Math.hypot(p.length ?? 4.5, p.width ?? 1.8) / 2 }));
}

/* THE LIT POLYGON of a beam, in plan: what its lamp can see, out as far as the beam reaches (and a little over, so the wedge is not cut by the polygon's own chords). Null where no other vehicle is
   near enough to cast on it: the whole wedge is lit. */
export function litPolygon(beam, fps, rays = RAYS_LIT) {
  const range = beam.reach + 2, near = fps.filter((f) => f.id !== beam.id && Math.hypot(f.x - beam.nose.x, f.y - beam.nose.y) <= range + AROUND + f.r);
  if (!near.length) return null;
  return viewPolygon(beam.nose, near.map((f) => f.poly), range, rays);
}

/* The wedge: from a car's width at the nose to about a lane at the tip, half-widths in metres [invented]; alpha from ALPHA_NEAR at the car to nothing at the tip [invented]. */
const HALF_NEAR = 1.0, HALF_FAR = 2.4, ALPHA_NEAR = 0.95;

/* `strength` (daynight.js BEAM_STRENGTH): night's is 1, dusk's half of it (slice 27); every vehicle's beam is scaled by the same number, so none is singled out. `poses` are the drawn poses of the frame; `fps` their footprints (given once a frame by the caller, who also draws the road users). `only` limits it to the vehicles drawn (a hidden one throws no light). */
export function drawBeams(ctx, view, world, poses, only = null, strength = 1) {
  const size = view.size, fps = footprints(poses);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const b of beamsOf(world, only ? poses.filter((p) => only.has(p.id)) : poses)) {
    const pts = b.pts, n = pts.length - 1;
    if (n < 1) continue;
    const L = [], R = [];
    for (let i = 0; i <= n; i++) {
      const q = pts[i], half = HALF_NEAR + (HALF_FAR - HALF_NEAR) * (i / n);
      L.push(view.P(q.x - Math.sin(q.h) * half, q.y + Math.cos(q.h) * half, q.z)); R.push(view.P(q.x + Math.sin(q.h) * half, q.y - Math.cos(q.h) * half, q.z));
    }
    if (L.every(([x, y]) => x < -50 || x > size.w + 50 || y < -50 || y > size.h + 50)) continue;
    const poly = litPolygon(b, fps);
    if (poly) {
      ctx.save();
      ctx.beginPath();
      poly.forEach((q, i) => { const [x, y] = view.P(q.x, q.y, b.nose.z); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath(); ctx.clip();
    }
    for (let i = 1; i <= n; i++) {
      const a = strength * ALPHA_NEAR * (1 - (i - 0.5) / n) ** 1.1;
      ctx.fillStyle = `rgba(255,236,176,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(L[i - 1][0], L[i - 1][1]); ctx.lineTo(L[i][0], L[i][1]); ctx.lineTo(R[i][0], R[i][1]); ctx.lineTo(R[i - 1][0], R[i - 1][1]); ctx.closePath(); ctx.fill();
    }
    if (poly) ctx.restore();
  }
  ctx.restore();
}

/* THE NIGHT IN CLASSIC, one multiply layer under the beams (the 3D look lights its own night): the whole frame times a cool dusk blue [invented, for Jay]. */
export const LAYER = { night: "#4b5c8e", dusk: "#d9ae92" };   // dusk's is a lighter, warm one [invented, for Jay]
export function nightLayer(ctx, size, time = "night") {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = LAYER[time] ?? LAYER.night;
  ctx.fillRect(-4, -4, size.w + 8, size.h + 8);
  ctx.restore();
}
