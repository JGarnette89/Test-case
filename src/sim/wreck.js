/* WRECKS THAT SLIDE AND SPIN (Endless only; Jay, 15 December: "see how crazy the crash ends up being (we can exaggerate this)").

   Everywhere else a crashed car stops where it hit (DECISIONS 5.12; verify-crashes), and the rounds keep that. Endless alone calls
   `slideWrecks` after each tick, so a car that has just crashed keeps the momentum of the collision: it leaves its lane, slides,
   turns, and is something the cars behind can run into. Its pose is its own from then on (`slide`, read by crossing.js poseOf and
   carriedPose through slidepose.js); its `v` stays 0, as every wreck's does, so nothing that reads a wreck's speed changes.

   The model, all of it invented and pushed past real on purpose (it is a show, not a reconstruction):
   - THE HIT: the two cars leave together at the average of their velocities (equal masses, perfectly inelastic) [invented], plus a
     shove of KICK times the closing speed straight away from the other car [invented], and a spin of SPIN degrees a second for each
     metre a second of closing speed, signed by which side was hit, at most SPIN_MAX [invented].
   - A WRECK HIT BY ANOTHER CAR shares the same averaged velocity with it, so a pileup pushes the first wreck on.
   - THE SLIDE: it slows at MU m/s^2 [invented; a car sliding on dry tarmac slows at about 7, this is two thirds of that so a wreck travels. At 3 the car the player hit slid 110 to 270 m, out of sight of the watch camera; at 4.5, 80 to 165 m (tools/verify-slide.mjs prints it) [M]]
     and its spin dies away with time constant SPIN_TAU [invented]; below SETTLE m/s it stops for good.
   - WRECK ON WRECK: two wrecks that touch move on together, at the average of their velocities, while they touch. The sim logs a
     contact between two old wrecks every tick they overlap; those are not new crashes, and are taken out of the log. */
import { DT, poseOf } from "./crossing.js";

export const WRECK = Object.freeze({ KICK: 0.25, SPIN: 14, SPIN_MAX: 260, MU: 4.5, SPIN_TAU: 1.4, SETTLE: 0.4 });   // [invented] all

const RAD = Math.PI / 180;
/* A moving car's velocity: its speed along the way its pose points. A sliding wreck's is its own. */
const velOf = (world, a) => {
  if (!a) return { vx: 0, vy: 0 };
  if (a.slide) return { vx: a.slide.vx, vy: a.slide.vy };
  const p = poseOf(world, a), v = a.v ?? 0;
  return { vx: v * Math.cos(p.rot * RAD), vy: v * Math.sin(p.rot * RAD) };
};

/* How a wreck starts to slide: `self` and `other` are where each was and how it moved the tick before the hit. */
export function startSlide(pose, self, other) {
  const vx = (self.vx + other.vx) / 2, vy = (self.vy + other.vy) / 2;
  const closing = Math.hypot(self.vx - other.vx, self.vy - other.vy);
  let dx = pose.x - other.x, dy = pose.y - other.y;
  const d = Math.hypot(dx, dy);
  if (d > 1e-6) { dx /= d; dy /= d; } else { dx = 0; dy = 0; }
  /* Hit on the left of where it points, it turns right, and the other way: the sign of the cross product of heading and the push. */
  const h = pose.rot * RAD, side = Math.cos(h) * dy - Math.sin(h) * dx;
  const w = (side >= 0 ? -1 : 1) * Math.min(WRECK.SPIN_MAX, WRECK.SPIN * closing);
  return { x: pose.x, y: pose.y, z: pose.z ?? 0, rot: pose.rot, length: pose.length, width: pose.width, height: pose.height,
    vx: vx + dx * WRECK.KICK * closing, vy: vy + dy * WRECK.KICK * closing, w, h0: pose.rot, closing };
}

/* One tick of a slide. */
export function slideStep(sl, dt = DT) {
  const sp = Math.hypot(sl.vx, sl.vy);
  if (sp < WRECK.SETTLE && Math.abs(sl.w) < 1) return sl.vx || sl.vy || sl.w ? { ...sl, vx: 0, vy: 0, w: 0 } : sl;
  const k = sp > 0 ? Math.max(0, sp - WRECK.MU * dt) / sp : 0;
  return { ...sl, x: sl.x + sl.vx * dt, y: sl.y + sl.vy * dt, rot: sl.rot + sl.w * dt, vx: sl.vx * k, vy: sl.vy * k, w: sl.w * Math.exp(-dt / WRECK.SPIN_TAU) };
}

/* AFTER A TICK: `prev` is the world before it, `world` after it (crashes found, the player's included). A wreck already sliding is
   moved on; a car that crashed this tick starts to slide; the player's own car is the player's, and is left alone. */
export function slideWrecks(prev, world) {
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
    if (a.player || !a.crash || a.parked) return a;
    if (a.slide) { changed = true; return { ...a, slide: slideStep(a.slide) }; }
    const was = before.get(a.id);
    if (!was) return a;
    /* It starts where the tick left it, at the touch, and moves from the next tick: the tick of the crash is the sim's own, so
       the end tick still shows the two footprints touching (verify-endless 3). */
    const pose = poseOf(world, a), self = { ...pose, ...velOf(prev, was) };
    const other = posOf(a.crash.with) ?? { x: pose.x - Math.cos(pose.rot * RAD), y: pose.y - Math.sin(pose.rot * RAD), vx: 0, vy: 0 };
    const sl = startSlide(pose, self, other);
    const o = before.get(a.crash.with);
    if (o?.slide) shared.set(o.id, { vx: (self.vx + o.slide.vx) / 2, vy: (self.vy + o.slide.vy) / 2 });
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
  if (!changed) return world;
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
  return { ...world, actors, ...(crashes ? { crashes } : {}) };
}
