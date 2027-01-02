/* =====================================================================
   THE WEIGHT OF THE TRAFFIC, for the deep look (rich.js; Jay, 1 January 2027: "The updated 3d look is great but it needs to go further. Make me really feel the weight of the traffic").
   SPRINGS: a car's body is a mass on springs over its wheels, and is left behind when they slow, speed up or move over: it dives under braking, squats as it pulls away, rolls out of a lane change and rocks once before it settles, and
   the road's own joints and patches shake it where they lie, each car at the same ones. A truck is slower about all of it and leans farther. The wheels stay on the road (fleet.js draws them apart from the body).
   AIR: a big vehicle pushes air ahead of it, drags it along its side and leaves it torn behind: coming past one the player's car is pushed away from its nose, drawn towards its side and shaken in its wake. The eye rides in that car, so it
   sways, leans and shakes with it, and surges forward under braking.
   WHAT IS HEARD of it (`heard`): the wind's buffeting, the rumble of the trucks near by, and a rush of air for each vehicle passed.
   DRAWING AND SOUND ONLY: it reads where the sim put everybody and moves nobody; what the player hits, and when, is the sim's. A vehicle whose body the sim leans itself (the rig, chassis.js) keeps that lean. Every number [invented, for Jay].
   ===================================================================== */
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), soft = (x, most) => most * Math.tanh(x / most), bell = (x, w) => Math.exp(-(x / w) * (x / w));

/* hz and damp of its springs; rad of pitch and roll for each m/s2 felt, and the most of each; how much of the road it feels; how high the body leans about, m */
export const SPRINGS = Object.freeze({
  car: Object.freeze({ hz: 1.35, damp: 0.3, pitch: 0.014, roll: 0.0125, pitchMost: 0.066, rollMost: 0.075, road: 1, pivot: 0.42 }),
  big: Object.freeze({ hz: 0.62, damp: 0.2, pitch: 0.013, roll: 0.03, pitchMost: 0.05, rollMost: 0.085, road: 0.8, pivot: 0.75 }),
});
export const BIG_M = 7;      // m long from which a vehicle is a big one
export const ROAD = Object.freeze({ patch: 7, high: 0.03, full: 24 });   // the road's unevenness: m between its high and low places, how high, and the speed (m/s) at which all of it is felt
/* The air off a big vehicle: how near beside it it is felt (m), its wake's length, and what the player's car and the eye do in it at FULL speed (m/s): m aside, rad of lean, m and rad of shake */
export const AIR = Object.freeze({ full: 30, from: 9, beside: 2.4, wake: 20, aside: 0.4, lean: 0.04, carLean: 0.07, shake: 0.028, turn: 0.0032, hz: 1.25, damp: 0.28 });   // the shake nearly halved on 1 January: "Screen shake slightly too hard" (Jay)
export const EYE = Object.freeze({ surge: 0.085, surgeMost: 0.75, dip: 0.0019, lean: 0.34 });   // m forward and rad down for each m/s2 of braking felt; the share of the car's own roll the eye takes
export const SMOKE_AT = 5.2;  // m/s2 of braking felt from which the tires smoke

/* The road's height where a wheel is, m: fixed in place, so every car rocks over the same spots. */
const at2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
export function unevenAt(x, y) {
  const u = x / ROAD.patch, v = y / ROAD.patch, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
  return ((at2(i, j) * (1 - p) + at2(i + 1, j) * p) * (1 - q) + (at2(i, j + 1) * (1 - p) + at2(i + 1, j + 1) * p) * q - 0.5) * 2 * ROAD.high;
}

/* What the air off `b` (its length, L) does at a place `x` m behind its middle (ahead, negative) and `y` m to its side: { push (away from it positive), shake, by (0 to 1, how near beside it) }, before the speed is counted */
export function airOff(L, x, y) {
  const beside = clamp(Math.exp(-(Math.abs(y) - AIR.beside) / 2.1), 0, 1), nose = x + L / 2, tail = x - L / 2;   // m behind its nose, behind its tail
  const torn = tail > -2 ? bell(y, 3.1) * (1 - Math.exp(-(tail + 2) / 3)) * Math.exp(-Math.max(0, tail) / AIR.wake) : 0;
  return { push: beside * (1.25 * bell(nose, 4.5) - 0.9 * bell(x - 0.5, L * 0.42) + 0.5 * bell(tail - 3, 4)), shake: clamp(0.85 * torn + beside * (0.5 * bell(x, L * 0.6) + 0.55 * bell(tail - 2, 5)), 0, 1.2), by: beside * bell(x, L * 0.7) };
}

export function newHeft() {
  const by = new Map(), eye = { surge: 0, aside: 0, rise: 0, pitch: 0, roll: 0, yaw: 0 }, heard = { buffet: 0, rumble: 0, pan: 0, passes: [], n: 0 };
  let last = null, sway = 0, swayV = 0, shake = 0, age = 0;
  const fresh = (a) => ({ x: a.x, y: a.y, vx: null, vy: 0, ux: 0, uy: 0, h: 0, hv: 0, p: 0, pv: 0, q: 0, qv: 0, pitch: 0, roll: 0, rise: 0, felt: 0, side: 0, seen: 0, rel: null, pivot: 0.4 });
  const api = {
    by, eye, heard,
    of: (id) => by.get(id) ?? null,
    clear() { by.clear(); last = null; sway = swayV = shake = 0; for (const k in eye) eye[k] = 0; heard.passes.length = 0; heard.buffet = heard.rumble = 0; },
    /* One frame: every pose of it (the player's among them), at the run's clock `t`. */
    step(actors, t) {
      const dt = last == null ? 0 : t - last; last = t; age++;
      if (dt < 0 || dt > 0.3) { api.clear(); last = t; }
      heard.passes.length = 0;
      const me = actors.find((a) => a.player) ?? null, go = dt > 0 && dt <= 0.3, n = Math.max(1, Math.ceil(dt / 0.012)), d = dt / n;
      for (const a of actors) {
        if (a.ped || a.id == null) continue;
        let s = by.get(a.id); if (!s) by.set(a.id, (s = fresh(a)));
        s.seen = age; if (!go) continue;
        const vx = (a.x - s.x) / dt, vy = (a.y - s.y) / dt, K = (a.length ?? 4.5) >= BIG_M ? SPRINGS.big : SPRINGS.car, c = Math.cos((a.heading * Math.PI) / 180), q = Math.sin((a.heading * Math.PI) / 180);
        s.x = a.x; s.y = a.y; s.pivot = K.pivot;
        if (s.vx == null || Math.hypot(vx - s.cx, vy - s.cy) > 12 || Math.hypot(vx, vy) > 130) { s.vx = s.cx = vx; s.vy = s.cy = vy; s.ux = s.uy = 0; continue; }   // new here, or put somewhere else
        const w = TAU * K.hz, w2 = w * w, z = 2 * K.damp * w, v = Math.hypot(vx, vy), L = (a.length ?? 4.5) * 0.3, W = (a.width ?? 1.8) * 0.4, k = K.road * clamp(v / ROAD.full, 0, 1.3);
        const f = unevenAt(a.x + c * L, a.y + q * L), r = unevenAt(a.x - c * L, a.y - q * L), e = unevenAt(a.x - q * W * 3, a.y + c * W * 3), rh = ((f + r) / 2) * k, rp = ((f - r) / (2 * L)) * 0.45 * k, rq = ((f + r) / 2 - e) * 0.22 * k, bw = TAU * (K.hz * 1.25), b2 = bw * bw, bz = 2 * (K.damp + 0.04) * bw;
        for (let i = 0; i < n; i++) {   // the body, left behind by the wheels and drawn after them
          const g = (i + 1) / n, wx = s.cx + (vx - s.cx) * g, wy = s.cy + (vy - s.cy) * g;
          s.vx += (-w2 * s.ux - z * (s.vx - wx)) * d; s.vy += (-w2 * s.uy - z * (s.vy - wy)) * d; s.ux += (s.vx - wx) * d; s.uy += (s.vy - wy) * d;
          s.hv += (b2 * (rh - s.h) - bz * s.hv) * d; s.h += s.hv * d; s.pv += (b2 * (rp - s.p) - bz * s.pv) * d; s.p += s.pv * d; s.qv += (b2 * (rq - s.q) - bz * s.qv) * d; s.q += s.qv * d;
        }
        s.cx = vx; s.cy = vy; s.v = v;
        s.felt = w2 * (s.ux * c + s.uy * q); s.side = w2 * (-s.ux * q + s.uy * c);
        s.pitch = soft(-K.pitch * s.felt, K.pitchMost) + s.p; s.roll = soft(K.roll * s.side, K.rollMost) + s.q; s.rise = s.h;
      }
      for (const [id, s] of by) if (age - s.seen > 90) by.delete(id);
      const m = me && by.get(me.id);
      if (!m || !go) { for (const k in eye) eye[k] *= 0.9; return api; }
      /* the air, and what goes by */
      const c = Math.cos((me.heading * Math.PI) / 180), q = Math.sin((me.heading * Math.PI) / 180), v = m.v ?? 0, whole = !(me.crashed || me.wrecked); let push = 0, torn = 0, rumble = 0, pan = 0;
      for (const a of actors) {
        if (a === me || a.ped || a.id == null) continue;
        const o = by.get(a.id); if (!o) continue; const dx = a.x - me.x, dy = a.y - me.y, x = dx * c + dy * q, y = -dx * q + dy * c, big = (a.length ?? 4.5) >= BIG_M, was = o.rel; o.rel = x;
        if (Math.abs(x) > 60 || Math.abs(y) > 14) { o.rel = null; continue; }
        if (was != null && was > 0 !== x > 0 && Math.abs(y) < 9) heard.passes.push({ big, side: Math.sign(y) || 1, fast: Math.abs(x - was) / dt, near: clamp(1.25 - Math.abs(y) / 9, 0, 1), id: a.id });
        if (big) {
          const k = clamp((Math.max(v, o.v ?? 0) - AIR.from) / (AIR.full - AIR.from), 0, 1.5), air = airOff(a.length, x, y); push -= Math.sign(y || 1) * air.push * k; torn += air.shake * k;
          const near = Math.exp(-Math.hypot(Math.max(0, Math.abs(x) - a.length / 2), y) / 11) * (0.45 + 0.55 * clamp((o.v ?? 0) / 25, 0, 1)); rumble += near; pan += near * clamp(y / 5, -1, 1);
        }
      }
      if (!whole) push = torn = 0;
      const w = TAU * AIR.hz; for (let i = 0; i < n; i++) { swayV += (w * w * (push - sway) - 2 * AIR.damp * w * swayV) * d; sway += swayV * d; }
      shake += (Math.min(1.3, torn) - shake) * (1 - Math.exp(-dt / 0.09));
      m.roll += AIR.carLean * sway; m.air = sway;
      const j = shake * (0.75 + 0.25 * Math.sin(t * 3.1)), s = (hz, o) => Math.sin(t * TAU * hz + o);
      if (shake > 0.01) { m.roll += j * 0.012 * s(3.7, 1) ; m.rise += j * 0.012 * (s(5.3, 0) + s(8.1, 2)) * 0.5; }
      /* the eye: on the car, so what the car does it does, later and less */
      const on = whole ? 1 : 0;
      eye.surge = on * clamp(EYE.surge * m.felt, -EYE.surgeMost, EYE.surgeMost); eye.pitch = -on * EYE.dip * clamp(m.felt, -10, 10) + m.p * 0.11 + j * AIR.turn * (s(6.1, 0.4) + 0.6 * s(9.7, 2.2));
      eye.aside = on * AIR.aside * sway + j * AIR.shake * (s(4.3, 0) + 0.6 * s(7.9, 1.3)); eye.rise = m.h * 0.3 + j * AIR.shake * (s(5.7, 2.1) + 0.6 * s(10.3, 0.7));
      eye.roll = on * (EYE.lean * soft(0.0125 * m.side, 0.07) + AIR.lean * sway) + j * AIR.turn * 1.4 * s(3.3, 0.9); eye.yaw = on * 0.010 * sway + j * AIR.turn * 0.6 * s(4.9, 1.9);
      heard.buffet = clamp(shake, 0, 1); heard.rumble = clamp(rumble, 0, 1.4); heard.pan = rumble > 0.01 ? clamp(pan / rumble, -1, 1) : 0; heard.n++;
      return api;
    },
    /* The eye moved as the car is: after the low camera has been placed (view.js). */
    ride(camera) {
      if (!Object.values(eye).some((x) => Math.abs(x) > 1e-5)) return;
      camera.translateZ(-eye.surge); camera.translateX(eye.aside); camera.position.y += eye.rise; camera.rotateY(-eye.yaw); camera.rotateX(eye.pitch); camera.rotateZ(-eye.roll);
      camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    },
  };
  return api;
}
