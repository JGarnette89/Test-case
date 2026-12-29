/* WRECKS THAT SLIDE AND SPIN (Endless only; Jay, 15 December: "see how crazy the crash ends up being (we can exaggerate this)").

   Everywhere else a crashed car stops where it hit (DECISIONS 5.12; verify-crashes), and the rounds keep that. Endless alone calls
   `slideWrecks` after each tick, so a car that has just crashed keeps the momentum of the collision: it leaves its lane, slides,
   turns, and is something the cars behind can run into. Its pose is its own from then on (`slide`, read by crossing.js poseOf and
   carriedPose through slidepose.js); its `v` stays 0, as every wreck's does, so nothing that reads a wreck's speed changes.

   THE MODEL (Jay, 15 December, on the first one: "any impact sends the other vehicle absolutely flying away as if it has lost all
   friction ... the car should still appear subject to friction, and the driver is most likely braking (if not immediately, when they
   gather their wits)"). All numbers [invented] unless marked.
   - THE HIT: the car keeps KEEP of its own velocity (Jay, after playing the first try: "the NPC car flies off into the distance,
     never really causing an interaction with other traffic. The car needs to cause a blockage on the road, the player car too"; the
     rest goes into crumpled metal, a locked or broken wheel, a driver standing on the brake), takes PUSH of the other car's velocity relative to it (0.5 would be two equal masses
     locked together; less, because the rest goes into crumpling metal), plus a sideways shove of KICK times the closing speed away
     from the other car, and a spin of SPIN degrees a second for each metre a second of closing speed, signed by which side was hit,
     at most SPIN_MAX.
   - A CAR THAT SPUN (makeway.js: an overreaction to the player's horn) hit nothing: it keeps SPUN of its own velocity and OUT m/s more the way it was swerving, turning at SPUN_W degrees a second [invented, for Jay].
   - THE TYRES: velocity across the way the car points is scrubbed off at GRIP m/s^2 (a sliding tyre on dry tarmac, about 0.75 g,
     near the usual textbook figure for dry roads); velocity along it rolls on, slowing at ROLL, until the driver has their wits back (WITS s
     after the hit), then brakes at BRAKE. The two together never ask the tyres for more than GRIP. A spinning car turns its speed
     across itself and scrubs it off, so a spin slows a wreck; a car knocked straight rolls on until its driver brakes. The spin dies
     away with time constant SPIN_TAU. Below SETTLE m/s it stops for good.
   - A WRECK HIT BY ANOTHER CAR takes PUSH of the newcomer's velocity relative to it, the same rule, so a pileup shoves the first
     wreck on. Two old wrecks that touch move on at the average of their velocities while they touch; the sim logs a contact between
     two old wrecks every tick they overlap, and those are not new crashes, so they are taken out of the log.
   - SEEN LATE: the cars behind take LATE s longer than their own reaction to see that a car has crashed, the player's included;
     until then they read it as still going at its speed before the hit. A driver who comes up on a wreck later takes it for traffic
     at their own speed until it is SEE s off at that speed, less their reaction and LATE, then sees it for what it is (crossing.js
     asNoticed reads the slide's `t0`, `v0`, `s0`, the world's `playerLate` for the player's car, and `lateAfterCrash`, set on the tick
     that ends the run and only then). With SEE 3 a driver starts to brake about 2 s short of the wreck: some stop, some do not. Jay: "we could even slightly delay the reaction of traffic behind us after a crash to increase
     the chances of secondary+ impacts".
   Measured 15 December over seeds 1-8, waves 1 and 5, 20 s hands off (verify-slide): the hit car stops 10 to 18 m from where it was
   hit (82 to 168 m before any of this) and the player's car 4 to 14 m, both turned 70 to 123 degrees, across the lanes; the traffic
   crashes within 60 m of the player's car on 7 and 8 of 8 runs, 38 and 50 crashes (5 and 3 of 8, 5 and 3 crashes before) [M]. */
import { DT, poseOf } from "./crossing.js";

export const WRECK = Object.freeze({ PUSH: 0.25, KICK: 0.05, SPIN: 9, SPIN_MAX: 150, SPIN_TAU: 0.8, GRIP: 7.5, ROLL: 0.8, WITS: 0.5, BRAKE: 7, SETTLE: 0.4, LATE: 0.6, SEE: 3, KEEP: 0.3, SPUN: 0.85, OUT: 1.5, SPUN_W: 170 });

const RAD = Math.PI / 180;
/* A moving car's velocity: its speed along the way its pose points. A sliding wreck's is its own. */
const velOf = (world, a) => {
  if (!a) return { vx: 0, vy: 0 };
  if (a.slide) return { vx: a.slide.vx, vy: a.slide.vy };
  const p = poseOf(world, a), v = a.v ?? 0, way = p.rot * RAD - (a.slip ?? 0);   // `slip` (game/drivetrain.js): the player's car with its tail out travels where its pose does not point
  return { vx: v * Math.cos(way), vy: v * Math.sin(way) };
};

/* How a wreck starts to slide: `self` and `other` are where each was and how it moved the tick before the hit; `at` is { t, s } of the
   crash, kept for the cars behind (SEEN LATE). */
export function startSlide(pose, self, other, at = { t: 0, s: 0 }) {
  const rx = other.vx - self.vx, ry = other.vy - self.vy, closing = Math.hypot(rx, ry);
  let dx = pose.x - other.x, dy = pose.y - other.y;
  const d = Math.hypot(dx, dy);
  if (d > 1e-6) { dx /= d; dy /= d; } else { dx = 0; dy = 0; }
  /* Hit on the left of where it points, it turns right, and the other way: the sign of the cross product of heading and the push. */
  const h = pose.rot * RAD, side = Math.cos(h) * dy - Math.sin(h) * dx;
  const w = (side >= 0 ? -1 : 1) * Math.min(WRECK.SPIN_MAX, WRECK.SPIN * closing);
  return { x: pose.x, y: pose.y, z: pose.z ?? 0, rot: pose.rot, length: pose.length, width: pose.width, height: pose.height,
    vx: WRECK.KEEP * self.vx + WRECK.PUSH * rx + dx * WRECK.KICK * closing, vy: WRECK.KEEP * self.vy + WRECK.PUSH * ry + dy * WRECK.KICK * closing, w,
    age: 0, h0: pose.rot, closing, t0: at.t, s0: at.s, k0: at.k, route0: at.route, v0: Math.hypot(self.vx, self.vy) };
}

/* One tick of a slide. */
export function slideStep(sl, dt = DT) {
  const sp = Math.hypot(sl.vx, sl.vy), age = (sl.age ?? 0) + dt;
  if (sp < WRECK.SETTLE && Math.abs(sl.w) < 1) return sl.vx || sl.vy || sl.w ? { ...sl, vx: 0, vy: 0, w: 0, age } : sl;
  const h = sl.rot * RAD, cx = Math.cos(h), cy = Math.sin(h);
  const u = sl.vx * cx + sl.vy * cy, q = -sl.vx * cy + sl.vy * cx;   // along the way it points, and across
  /* What the tyres are asked for this tick: all of the sideways speed, at most GRIP; along, ROLL, or BRAKE once the driver acts. */
  let aq = Math.min(Math.abs(q) / dt, WRECK.GRIP), au = Math.min(Math.abs(u) / dt, age > WRECK.WITS ? WRECK.BRAKE : WRECK.ROLL);
  const k = Math.hypot(aq, au) > WRECK.GRIP ? WRECK.GRIP / Math.hypot(aq, au) : 1;
  aq *= k; au *= k;
  const u1 = u - Math.sign(u) * au * dt, q1 = q - Math.sign(q) * aq * dt;
  return { ...sl, x: sl.x + sl.vx * dt, y: sl.y + sl.vy * dt, rot: sl.rot + sl.w * dt, vx: u1 * cx - q1 * cy, vy: u1 * cy + q1 * cx, w: sl.w * Math.exp(-dt / WRECK.SPIN_TAU), age };
}

/* AFTER A TICK: `prev` is the world before it, `world` after it (crashes found, the player's included). A wreck already sliding is
   moved on; a car that crashed this tick starts to slide. The player's car starts to slide on the tick that ends the run by a crash
   (`ended`), by the same rule, against the car it hit, so it too is left across the road; endless.js keeps the slide on the driver. */
/* `spun`: the player was turned round by a police car leaning on them (game/police.js), the way they are pushed, 1 or -1, or less for a lighter push: they slide as a car that spun does, the nose coming round toward the police car, whose bumper has pushed the tail away (a crash record's `nose` is that way round for one of the traffic). */
export function slideWrecks(prev, world, { ended = false, spun = 0 } = {}) {
  const spinning = (a, pose, self, dir, t, nose = dir) => { const h = pose.rot * RAD, d = dir * WRECK.OUT; return { ...startSlide(pose, self, { ...self, x: pose.x, y: pose.y }, { t, s: a.s, k: a.k, route: a.route }), vx: WRECK.SPUN * self.vx - Math.sin(h) * d, vy: WRECK.SPUN * self.vy + Math.cos(h) * d, w: nose * WRECK.SPUN_W }; };
  const before = new Map(prev.actors.map((a) => [a.id, a]));
  const player = prev.actors.find((a) => a.player);
  const posOf = (who, me) => {
    if (who === "player") return player ? { ...poseOf(prev, player), ...velOf(prev, player) } : null;
    if (who === "road" || who == null) return null;
    const o = before.get(who) ?? world.actors.find((a) => a.id === who);
    return o ? { ...poseOf(prev, o), ...velOf(prev, o) } : null;
  };
  let changed = false;
  const shared = new Map();   // a wreck hit again this tick: its velocity becomes the shared one
  let actors = world.actors.map((a) => {
    if (a.player) {
      if (a.slide) { changed = true; return { ...a, slide: slideStep(a.slide) }; }
      if (!ended) return a;
      const hit = (world.crashes ?? []).filter((c) => c.t === world.t && (c.a === "player" || c.b === "player")).at(-1);
      const pose = poseOf(world, a), self = { ...pose, ...velOf(prev, player) }, other = hit ? posOf(hit.a === "player" ? hit.b : hit.a) : null;
      if (spun && player) { changed = true; return { ...a, slide: spinning(a, pose, self, spun, world.t, -Math.sign(spun)) }; }
      if (!other || !player) return a;
      changed = true;
      return { ...a, slide: startSlide(pose, self, other, { t: world.t, s: a.s, k: a.k, route: a.route }) };
    }
    if (!a.crash || a.parked) return a;
    if (a.slide) { changed = true; return { ...a, slide: slideStep(a.slide) }; }
    const was = before.get(a.id);
    if (!was) return a;
    /* It starts where the tick left it, at the touch, and moves from the next tick: the tick of the crash is the sim's own, so
       the end tick still shows the two footprints touching (verify-endless 3). */
    const pose = poseOf(world, a), self = { ...pose, ...velOf(prev, was) };
    if (a.crash.spun) {
      changed = true;
      return { ...a, slide: spinning(a, pose, self, a.crash.spun, a.crash.t ?? world.t, a.crash.nose) };
    }
    const other = posOf(a.crash.with) ?? { x: pose.x - Math.cos(pose.rot * RAD), y: pose.y - Math.sin(pose.rot * RAD), vx: 0, vy: 0 };
    const sl = startSlide(pose, self, other, { t: a.crash.t ?? world.t, s: a.s, k: a.k, route: a.route });
    const o = before.get(a.crash.with);
    if (o?.slide) shared.set(o.id, { vx: o.slide.vx + WRECK.PUSH * (self.vx - o.slide.vx), vy: o.slide.vy + WRECK.PUSH * (self.vy - o.slide.vy) });
    changed = true;
    return { ...a, slide: sl };
  });
  /* Two wrecks that were wrecks before this tick and touch now (the sim's log of this tick): pushed together, and not logged. */
  const old = (id) => before.get(id)?.crash;
  const fresh = (world.crashes ?? []).filter((c) => c.t === world.t && old(c.a) && old(c.b));
  for (const c of fresh) {
    const A = actors.find((a) => a.id === c.a)?.slide, B = actors.find((a) => a.id === c.b)?.slide;
    if (A && B) { const v = { vx: (A.vx + B.vx) / 2, vy: (A.vy + B.vy) / 2 }; shared.set(c.a, v); shared.set(c.b, v); }
  }
  if (shared.size) actors = actors.map((a) => (shared.has(a.id) && a.slide ? { ...a, slide: { ...a.slide, ...shared.get(a.id) } } : a));
  /* THE TICK THAT ENDS THE RUN: the cars behind are slow to see it (SEEN LATE), the player's car too, read as going on at its speed
     before the hit from where it hit. */
  const me = ended ? world.actors.find((a) => a.player) : null;
  const late = ended ? { lateAfterCrash: { late: WRECK.LATE, see: WRECK.SEE }, ...(me && player ? { playerLate: { t0: world.t, s0: me.s, k0: me.k, route0: me.route, v0: player.v ?? 0 } } : {}) } : {};
  if (!changed) return ended ? { ...world, ...late } : world;
  const crashes = fresh.length ? world.crashes.filter((c) => !fresh.includes(c)) : world.crashes;
  /* Where it is along its lane, for the cars behind that read the road by lane: the slide's travel along the way it pointed when it
     hit, kept on its path. */
  actors = actors.map((a) => {
    if (!a.slide) return a;
    const was = before.get(a.id), len = world.course.at?.[a.k]?.layout?.paths?.[a.route]?.length;
    if (!was || !(len > 0)) return a;
    const p0 = was.slide ?? null, h = a.slide.h0 * RAD;
    const along = p0 ? (a.slide.x - p0.x) * Math.cos(h) + (a.slide.y - p0.y) * Math.sin(h) : 0;
    return along ? { ...a, s: Math.max(0, Math.min(len, a.s + along)) } : a;
  });
  return { ...world, ...late, actors, ...(crashes ? { crashes } : {}) };
}
