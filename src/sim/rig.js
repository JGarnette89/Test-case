/* =====================================================================
   THE PLAYER'S BODY AS DATA, AND THE 53-FOOT RIG (slice 34; Jay, 4 December: "For now I'd just like to see how the trucks are to drive"; 9 December: "then the truck").

   `me.body` ABSENT IS TODAY'S CAR, BIT FOR BIT: every reader here returns what it returned before when the player carries no body. With a body the player is a tractor of the body's own size
   (`me.dims`, read by traffic.js vehicleOf, so the traffic and the contact test see a 6.5 m cab and not a 4.5 m car) pulling an articulated trailer whose heading `me.theta` is stepped here.

   THE TRAILER, by the standard kinematic trailer model: the hitch (fifth wheel) is on the tractor's axis, HITCH_BACK m behind the tractor's centre; the trailer's rear axle is LT m behind the
   kingpin; the trailer's heading obeys dtheta/dt = (v_hitch / LT) x sin(hitch direction - theta), which for a hitch moving along the tractor's heading is the spec's (v / Lt) sin(psi_world - theta).
   STEPPED AS THE TRACTRIX IT IS: the rear axle is dragged toward the hitch's new place, so the hitch's sideways motion (the side-step at speed, slice 28) and the road's bend under the cab are
   both in it, and nothing reads the road. Where the road bends the trailer runs inside the tractor's track (off-tracking): that is real and it is the point.

   The player's `s`, `off` and `psi` are the TRACTOR'S centre, as they are a car's. Every number in RIG is [invented, for Jay] (WORK-game-slice34.md section 2), save the derived ones marked [D].
   ===================================================================== */
import { playerPoseOn } from "./pose.js";
import { locate, lanesAt } from "./locate.js";

export const RIG = Object.freeze({
  kind: "rig",
  tractor: Object.freeze({ length: 6.5, width: 2.6, height: 3.6 }),
  /* hitch: the fifth wheel, m ahead of the tractor's rear; kingpin: m behind the trailer's front; axle: the kingpin to the trailer's rear (tandem) axle, Lt [D: tandem axles near the rear of a 53 ft trailer]. */
  trailer: Object.freeze({ length: 16.2, width: 2.6, height: 4.1, hitch: 1.5, kingpin: 1.0, axle: 12.5 }),
});
/* The hitch, m behind the tractor's centre [D: 6.5 / 2 - 1.5 = 1.75]; the trailer's centre, m behind the kingpin [D: 16.2 / 2 - 1.0 = 7.1]. */
export const hitchBack = (b = RIG) => b.tractor.length / 2 - b.trailer.hitch;
export const centreBack = (b = RIG) => b.trailer.length / 2 - b.trailer.kingpin;
/* Overall, the tractor's front to the trailer's rear [D: 3.25 + 1.75 - 1.0 + 16.2 = 20.2 m; the spec's 21.7 counted the kingpin's overlap as 0.5 m of length added, not 1.0 m taken away]. */
export const overallOf = (b = RIG) => b.tractor.length / 2 + hitchBack(b) - b.trailer.kingpin + b.trailer.length;
/* What a vehicle row needs for the traffic's arithmetic (traffic.js VEHICLES.truck's dynamics: nobody drives the player by them, but `vehicleOf(me).brake` is read for a courtesy guess). */
const TRUCKISH = Object.freeze({ accel: 1.0, brake: 2.0, most: 6.0, cap: 1.0, lateral: 0.6 });
export const tractorDims = (b = RIG) => Object.freeze({ ...TRUCKISH, length: b.tractor.length, width: b.tractor.width, height: b.tractor.height });
export const trailerDims = (b = RIG) => Object.freeze({ ...TRUCKISH, length: b.trailer.length, width: b.trailer.width, height: b.trailer.height });

const rad = (deg) => (deg * Math.PI) / 180;
/* The player with a rig's body: the body, the tractor's dims for the traffic, the trailer straight behind. Pure. */
export function withRig(me, course, body = RIG) {
  const p = playerPoseOn(course, me);
  return { ...me, body, dims: tractorDims(body), theta: rad(p.heading) };
}

/* THE TRACTOR'S POSE with its size, or the car's pose untouched (no length: the car's two discs, player.js). */
export function tractorPose(me, course) {
  const p = playerPoseOn(course, me);
  return me.body ? { ...p, length: me.body.tractor.length, width: me.body.tractor.width, height: me.body.tractor.height } : p;
}
/* The hitch in the world, from a tractor pose. */
export function hitchOf(p, body = RIG) {
  const h = rad(p.heading), d = hitchBack(body);
  return { x: p.x - Math.cos(h) * d, y: p.y - Math.sin(h) * d, z: p.z ?? 0 };
}
/* THE TRAILER'S POSE (beside driverPose): its centre, centreBack m behind the hitch along theta, facing theta, with its size. Null with no body. */
export function trailerPose(me, course) {
  if (!me.body) return null;
  const tp = playerPoseOn(course, me), H = hitchOf(tp, me.body), th = me.theta ?? rad(tp.heading), d = centreBack(me.body);
  return { x: H.x - Math.cos(th) * d, y: H.y - Math.sin(th) * d, z: H.z, heading: (th * 180) / Math.PI, length: me.body.trailer.length, width: me.body.trailer.width, height: me.body.trailer.height };
}
/* Every solid part of the player, tractor first. */
export const bodyParts = (me, course) => (me.body ? [tractorPose(me, course), trailerPose(me, course)] : [playerPoseOn(course, me)]);

/* ONE TICK OF THE TRAILER: from the player before the tick (`prev`) and after it (`next`). The rear axle stays on the trailer's axis behind the old hitch, and the trailer turns to point from it to the new hitch. */
export function stepTrailer(prev, next, course) {
  if (!next.body) return next;
  const b = next.body, H1 = hitchOf(playerPoseOn(course, next), b);
  const H0 = hitchOf(playerPoseOn(course, prev), b), th = prev.theta ?? rad(playerPoseOn(course, prev).heading), Lt = b.trailer.axle;
  const rx = H0.x - Math.cos(th) * Lt, ry = H0.y - Math.sin(th) * Lt;
  return { ...next, theta: Math.atan2(H1.y - ry, H1.x - rx) };
}

/* THE TRAILER FOR THE TRAFFIC: a stand-in actor where the trailer's centre is, on the lane that centre is in, at its own place along it -- as drive.js shadowsOf's stand-ins are (`player`, `shadow`, `noRight`),
   so a car behind the rig follows the trailer's tail and a car changing lane sees it. Its pose is the trailer's own (`noLane` and `at`, crossing.js poseOf's player case) and its size the trailer's (`dims`).
   Null with no body, or with the centre on no lane (inside an intersection's box: LANES ONLY, as the stand-ins are, DECISIONS 10.69). */
export function trailerStandIn(me, course) {
  const tp = trailerPose(me, course);
  if (!tp) return null;
  const lane = locate(course, tp) ?? lanesAt(course, tp, { reach: 3.6 / 2 + tp.width / 2, aligned: false })[0] ?? null;
  const c = lane?.names?.[0];
  if (!c) return null;
  const v = Math.max(0, (me.v ?? 0) * Math.cos(c.psi ?? 0));
  return { id: `${me.id}~trailer`, player: true, shadow: true, shadowOf: me.id, trailer: true, noRight: true, n: -1, k: c.k, route: c.route, s: c.s, v, a: me.a ?? 0, off: 0, psi: 0, yaw: 0,
    noLane: true, at: tp, dims: trailerDims(me.body), stoppedAt: null, going: v > 1.5, accepted: v > 1.5, signal: null, honkAt: null, brakeLamp: (me.a ?? 0) < -0.6 };
}
