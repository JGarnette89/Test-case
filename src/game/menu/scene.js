/* =====================================================================
   WHAT THE MENU'S WORDS DO TO THE ROOM (Menu.jsx says what was pressed; room.js draws). One room and one camera: a screen is a place the camera stands, never another picture. Browser only, imported on demand.
   LIGHT MEANS IT'S YOURS: the player's cars stand in the light; one not owned is a black shape, its outline lit from the nose back as far as the credits reach (`saving`).
   BUYING IS AN EVENT (Jay, 27 December 2026: "making buying a new vehicle an exciting moment"): the button is held while the room goes dark; then the engine catches, the lamps come on and light goes over the car for the first time.
   No React here and none of it touches React's state: Menu.jsx awaits what it needs to know. Every time and place [invented, for Jay]: the prototype he said to build (28 December).
   ===================================================================== */
import { Stage, Car, carData, clamp, ease } from "./room.js";
import { CHASSIS } from "../chassis.js";
import { benchEngine, shopSounds as sfx } from "../benchsound.js";
import { HOLD_MS, OUTSIDE, ctx, thud } from "./light.js";

/* the hum under a held Buy, till it is let go */
function hum() {
  const c = ctx(); if (!c) return () => {};
  const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = "sawtooth"; o.frequency.value = 74; l.frequency.value = 9.5; lg.gain.value = 0.05; l.connect(lg); lg.connect(g.gain); f.type = "lowpass"; f.frequency.value = 620;
  g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.11, c.currentTime + 0.1); o.connect(f); f.connect(g); g.connect(c.destination); o.start(); l.start();
  return () => { g.gain.setTargetAtTime(0, c.currentTime, 0.06); o.stop(c.currentTime + 0.4); l.stop(c.currentTime + 0.4); };
}

const LESSON = ["learn", "verdict", "set", "how"], DARK = [0, 0, 0, 0.1, 0.35, 0.6];   // DARK: the light frames on the main menu, the far ones only [invented, for Jay]
export class Scene {
  constructor(canvas, { calm = false, land, onTag = null, onMount = null }) {
    this.st = new Stage(canvas); this.calm = calm; this.land = land; this.onTag = onTag; this.onMount = onMount; this.mine = null; this.other = null; this.rev = null; this.throttle = 0; this.view = "home"; this.job = "engine"; this.busy = false; this.level = 1; this.lidK = 0; this.held = null; this.token = 0; this.want = { x: 0, y: 0, w: 1, h: 1 };
    this.st.onFrame = (dt) => this.frame(dt);
  }
  stop() { this.engineOff(); this.held?.off(); this.held = null; this.st.stop(); }
  ms(n) { return this.calm ? 1 : n; }

  /* ---- where the camera stands */
  shots() {
    const L = this.land(), m = this.mine, side = m && CHASSIS[m.id]?.out === "side";
    return {
      title: () => (L ? { az: 0.42, el: 0.03, w: 4.6, h: 1.8, x: 0.1, y: 0.62, z: 0, fov: 26 } : { az: 0.34, el: 0.03, w: 3.5, h: 1.8, x: 0.3, y: 0.62, z: 0, fov: 28 }),
      home: () => (L ? { az: 0.62, el: 0.1, w: 5.3, h: 2.6, x: -0.2, y: 0.72, z: -0.3, fov: 24 } : { az: 0.5, el: 0.13, w: 4.5, h: 2.6, x: -0.1, y: 0.72, z: -0.25, fov: 26 }),
      exhaust: () => (side ? { az: 2.05, el: 0.03, w: 2.6, h: 1.2, x: m.hub("wheel_rr")[0] + 0.7, y: 0.4, z: 0.9, fov: 26 } : { az: Math.PI - 0.5, el: 0, w: 2.2, h: 1.2, x: m.data.x.tail[0] + 0.25, y: 0.42, z: 0.1, fov: 26 }),
      engine: () => { const h = m.lidAt, f = m.lid === "hood"; const e = m.engineAt; return { az: f ? 0.6 : Math.PI - 0.62, el: 0.82, w: L ? 1.7 : 1.4, h: L ? 1.35 : 1.1, x: e[0], y: h[1] - 0.18, z: 0.04, fov: 28 }; },
      brakes: () => { const w = m.hub("wheel_fr"); return { az: 1.25, el: 0.04, w: 1.7, h: 1.0, x: w[0], y: w[1] + 0.1, z: w[2], fov: 26 }; },
      handling: () => ({ az: 2.32, el: 0.17, w: 4.7, h: 1.9, x: 0, y: 0.6, z: 0, fov: 24 }),
      tires: () => { const w = m.hub("wheel_rr"); return { az: 2.1, el: 0.02, w: 1.9, h: 1.1, x: w[0], y: w[1] + 0.12, z: w[2], fov: 26 }; },
      cars: () => (this.other?.data.x.rig ? { az: 0.78, el: 0.06, w: 8.6, h: 4.2, x: -0.6, y: 1.9, z: 0, fov: 26 } : { az: 0.72, el: 0.1, w: 5.0, h: 2.0, x: 0, y: 0.62, z: 0, fov: 24 }),
      road: () => ({ az: Math.PI + 0.2, el: 0.09, w: 6.6, h: 3.2, x: 3.6, y: 1.2, z: 0, fov: 30 }),
    };
  }
  shot(name, k = 5.5) { this.st.shot(this.shots()[name](), k); }
  /* the part of the screen the words leave to the car */
  frameIn(view = this.view) {
    this.view = view;
    const P = { title: [0, 0.18, 1, 0.37], how: [0, 0.03, 1, 0.16], home: [0, 0.1, 1, 0.46], build: [0, 0.07, 1, 0.42], cars: [0, 0.15, 1, 0.42], road: [0, 0.07, 1, 0.2], learn: [0, 0.07, 1, 0.24], verdict: [0, 0.04, 1, 0.34], set: [0, 0.03, 1, 0.26], result: [0, 0.08, 1, 0.4], big: [0, 0.12, 1, 0.55] }, W = { title: [0, 0.34, 0.56, 0.6], how: [0, 0.1, 0.42, 0.8], home: [0, 0.1, 0.62, 0.86], build: [0, 0.1, 0.56, 0.86], cars: [0, 0.14, 0.6, 0.8], road: [0, 0.1, 0.5, 0.8], learn: [0, 0.1, 0.5, 0.8], verdict: [0, 0.1, 0.5, 0.8], set: [0, 0.1, 0.5, 0.8], result: [0, 0.1, 0.58, 0.84], big: [0.04, 0.06, 0.92, 0.66] };
    const [x, y, w, h] = (this.land() ? W : P)[view === "bought" || view === "buying" || view === "out" ? "big" : view] ?? P.home; this.want = { x, y, w, h };
  }
  refit(view) { if (this.busy) return; this.frameIn(view); if (!this.mine) return; if (view === "build") this.shot(this.job); else if (view === "result") this.shot("cars"); else if (LESSON.includes(view)) this.shot("road"); else if (view !== "bought") this.shot(view); }

  /* ---- the cars */
  async make(id, fit) { const c = new Car(this.st.gl, await carData(id)); this.dress(c, fit); return c; }
  dress(c, { ups, exhaust }) { c.look(ups); c.engineLook(ups.engine, exhaust?.header); c.tips(exhaust?.muffler ?? "muffler-stock"); }
  /* the car in the garage; `fit` { ups, exhaust } what is on it */
  async setMine(id, fit) {
    if (this.mine?.id === id) { this.dress(this.mine, fit); return; }
    const tok = (this.mineTok = {}), c = this.other?.id === id && this.other.lit_ ? this.other : await this.make(id, fit); if (tok !== this.mineTok || !this.st.alive) { if (c !== this.other) c.dispose(); return; }
    if (c === this.other) { this.other = null; this.dress(c, fit); } else this.st.addCar(c);
    this.st.dropCar(this.mine); this.mine = c; this.lidK = 0; c.lit(true); c.lit_ = true; c.lamps(0.25, 0.25);
  }
  /* the car beside it: `share` of its price saved, 1 for one the player owns */
  async setOther(id, fit, { share = 1, own = false, x = -3.1, z = -4.3, from = null } = {}) {
    const tok = (this.otherTok = {});
    if (id == null) { this.st.dropCar(this.other); this.other = null; return false; }
    let c = this.other; if (c?.id !== id) { c = await this.make(id, fit); if (tok !== this.otherTok || !this.st.alive) { c.dispose(); return false; } const old = this.other; this.other = c; this.st.addCar(c); if (from == null || !old) this.st.dropCar(old); else { const oz = old.root.p[2], ox = old.root.p[0]; this.st.tween(this.ms(520), (k) => { old.place(from ? -from * k : ox, from ? 0 : oz); if (k >= 1) this.st.dropCar(old); }, ease.out); } }
    c.lit(own); c.lit_ = own; c.lamps(own ? 0.25 : 0, own ? 0.25 : 0); c.place(from || x, z); this.saving(share);
    if (from) this.st.tween(this.ms(620), (k) => c.place(from + (x - from) * k, z), ease.out);
    return true;
  }
  saving(share) { if (!this.other) return; this.other.U.save = 2.5 - 5 * clamp(share); this.other.U.rim = 0.55; this.st.wake(); }
  alone(on) { if (this.mine) this.mine.root.visible = !on; }
  /* the room goes dark round a car that isn't yours */
  dim(k) { const a = this.level; if (a === k) return; this.level = k; this.st.tween(this.ms(420), (t) => { if (!this.busy && !this.held) this.st.bankAll(a + (k - a) * t); }); }

  /* ---- the screens */
  /* THE MAIN MENU: the garage in the dark, the car awake in it. `cut` for the game's first picture. */
  title(cut) {
    this.shut(); this.alone(false); if (this.other) this.setOther(null); this.frameIn("title"); this.st.doorTo(0); this.mine.place(0, 0); this.mine.lamps(0.95, 0.7); this.level = 0; DARK.forEach((k, i) => this.st.bank(i, k));
    if (cut) { Object.assign(this.st.region, this.want); this.st.cut({ ...this.shots().title(), az: 0.05, w: 3.6 }); } this.shot("title", 1.6);
  }
  /* Play: the lights come on down the room, and the camera steps back to show it */
  async enter() {
    this.level = 1; this.frameIn("home"); this.shot("home", 2.4); this.mine.lamps(0.25, 0.25); if (this.calm) { this.st.bankAll(1); return; }
    this.busy = true; for (let i = 5; i >= 0; i--) { thud(66 + 4 * i, 0.3, 0.2); sfx.click(); this.st.bank(i, 1); await this.st.wait(130); } this.busy = false;
  }
  /* the first look: the lights come on from the back of the room to the front, once a visit; `quick` for a return to it */
  async open(quick) {
    this.frameIn("home"); Object.assign(this.st.region, this.want); this.st.cut({ ...this.shots().home(), az: 1.25, w: 6.5 }); this.shot("home", 2.2);
    if (quick || this.calm) { this.st.bankAll(1); return; }
    this.busy = true; this.st.bankAll(0); this.mine.lamps(0, 0); await this.st.wait(150);
    for (let i = 5; i >= 0; i--) { thud(66 + 4 * i, 0.3, 0.2); sfx.click(); this.st.bank(i, 1); if (i === 3) this.mine.lamps(0.25, 0.25); await this.st.wait(170); }
    this.busy = false;
  }
  /* the menu opened somewhere else than the garage: the camera is there already */
  at(view, job) { this.st.bankAll(1); this.frameIn(view); Object.assign(this.st.region, this.want); const n = view === "build" ? job : view === "result" ? "cars" : LESSON.includes(view) ? "road" : view; this.st.cut((this.shots()[n] ?? this.shots().home)()); }
  shut() { if (this.lidK) this.lid(0); this.engineOff(); }
  home() { this.shut(); this.alone(false); this.dim(1); this.st.doorTo(0); this.mine.place(0, 0); this.mine.lamps(0.25, 0.25); this.frameIn("home"); this.shot("home", 4.6); }
  build(job) { this.job = job; this.alone(false); this.dim(1); this.frameIn("build"); this.st.doorTo(0); this.shot(job, 4.2); this.lid(job === "engine" ? 1 : 0); if (this.other && this.other.root.p[2] === 0) this.other.place(-3.1, -4.3); if (job !== "engine") this.st.wait(900).then(() => { if (this.view === "build" && !this.busy && this.st.alive) this.mine?.engineNow(); }); }   // the bay is built while the player reads, so the hood never waits for it
  cars(own) { this.shut(); this.alone(true); this.frameIn("cars"); this.shot("cars", 5); this.dim(own ? 1 : 0.4); }
  road() { this.shut(); this.alone(false); this.dim(1); if (this.other && this.other.root.p[2] === 0) this.setOther(null); this.frameIn("road"); this.shot("road", 3.4); this.st.doorTo(0.42); }
  /* Learn to drive, a round's verdict and the set: the car at the open door, with two of the room's lights for each star */
  lesson(view, stars) {
    this.shut(); this.alone(false); if (this.other) this.setOther(null); this.frameIn(view); this.shot("road", 3.4); this.st.doorTo(0.42);
    if (view !== "verdict") { this.dim(1); return; }
    this.level = 1; this.st.bankAll(0.04); const my = (this.lit = {}); for (let i = 0; i < 2 * stars; i++) this.st.wait(this.calm ? 0 : 240 + 170 * i).then(() => { if (my !== this.lit || this.view !== "verdict") return; this.st.bank(i, 1); if (i % 2 === 0) { thud(70 + 10 * i, 0.3, 0.2); sfx.click(); } });
  }
  result() { this.frameIn("result"); Object.assign(this.st.region, this.want); this.alone(!!this.other); this.level = this.other && !this.other.lit_ ? 0.4 : 1; this.st.bankAll(this.level); this.st.cut({ ...this.shots().cars(), az: 1.0 }); this.shot("cars", 1.6); }
  sky(time) { const o = OUTSIDE[time] ?? OUTSIDE.day; this.st.sky = o.sky; this.st.doorTo(this.st.door ?? 0); }
  lid(k) { if (!this.mine || this.lidK === k) return; const a = this.lidK, c = this.mine; this.lidK = k; if (k) sfx.clunk(); this.st.tween(this.ms(650), (t) => c.open(a + (k - a) * t)); }
  /* a part just fitted: the car settles on it */
  async fitted(job) { sfx.crack(); const b = this.mine.body, y = b.p[1], t = job === "brakes" || job === "tires"; await this.st.tween(this.ms(420), (k) => { b.p[1] = y - 0.035 * Math.sin(k * Math.PI * 2) * (1 - k); if (t) this.mine.roll(0.05 * (1 - k)); }, ease.lin); sfx.click(); }

  /* ---- the engine */
  engine(car, pipes) { this.engineOff(); if (!ctx()) return; try { this.rev = benchEngine(car, pipes, 0); } catch { this.rev = null; } }
  engineOff() { this.rev?.stop(); this.rev = null; this.throttle = 0; }

  /* ---- buying */
  /* Buy held down: `onShare(k)` as it fills, `onDone()` when it is full. */
  hold(share0, onShare, onDone) {
    if (this.busy || this.held || !this.other) return; const off = hum(), my = (this.held = { off }), base = this.shots().cars(); let tick = 0;
    this.st.tween(this.calm ? 700 : HOLD_MS, (k) => {
      if (my !== this.held) return; onShare(k); const c = this.other; c.U.rim = 0.55 + 1.1 * k; c.U.save = 2.5 - 5 * Math.max(k, clamp(share0)); this.st.bankAll(this.level * (1 - 0.92 * k)); Object.assign(this.st.want, { az: base.az - 0.42 * k, el: base.el - 0.07 * k, w: base.w - 1.7 * k, x: 0.7 * k });
      if (k - tick > 0.06) { tick = k; sfx.tick(); }
      if (k >= 1) { this.held = null; off(); onDone(); }
    }, ease.lin);
  }
  letGo(share) { if (!this.held) return false; this.held.off(); this.held = null; this.st.bankAll(this.level); this.shot("cars", 5); this.saving(share); return true; }
  /* The moment itself: `car` and `pipes` for its engine. Resolves with the car in the light, and in the garage's place. */
  async reveal(car, pipes) {
    this.busy = true; this.level = 1; const st = this.st, c = this.other, H = c.data.x.head, p = this.calm ? 0.35 : 1; this.frameIn("buying");
    /* black, and a breath */
    st.bankAll(0); c.U.rim = 0; c.lamps(0, 0); st.cut({ az: 0.2, el: -0.02, w: 2.5, h: 1.3, x: H[0] - 0.4, y: H[1] + 0.02, z: 0.1, fov: 28 }); st.shot({ az: 0.32, w: 2.9 }, 1.1); await st.wait(520 * p);
    /* it catches: the lamps, the engine */
    this.engine(car, pipes); thud(48, 0.6, 0.5); this.throttle = 0.75; st.shake = 0.03; c.U.rim = 0.13; await st.tween(130, (k) => c.lamps(1.15 * k, k)); st.wait(330).then(() => (this.throttle = 0)); await st.wait(620 * p);
    /* the lights, from the door back, and the light goes over the car */
    c.U.edge = 1.5; const wide = this.land() ? { az: 0.85, el: 0.08, w: 6.0, h: 2.2, x: 0, y: 0.62, z: 0, fov: 23 } : { az: 0.95, el: 0.09, w: 4.9, h: 2.4, x: 0, y: 0.6, z: 0, fov: 23 }; st.shot(wide, 1.5); st.want.az = 1.1; const sweep = st.tween(1500 * p, (k) => (c.U.sweep = 3.1 - 6.4 * k));
    for (let i = 0; i < 6; i++) { thud(70 + 6 * i, 0.42, 0.22); sfx.click(); st.bank(i, 1.25); st.tween(260, (k) => st.bank(i, 1.25 - 0.25 * k)); await st.wait(190 * p); }
    await sweep; c.U.edge = 0; c.lit(true); c.lit_ = true; this.throttle = 1; st.wait(520).then(() => (this.throttle = 0)); c.lamps(0.75, 0.6);
    st.dropCar(this.mine); this.mine = c; this.other = null; this.lidK = 0; this.frameIn("bought"); st.shot({ ...wide, az: 0.66 }, 0.9); this.busy = false;
    st.wait(3200).then(() => { if (this.view === "bought" && this.mine === c) st.tween(1500, (k) => c.lamps(0.75 - 0.5 * k, 0.6 - 0.35 * k)); });
  }

  /* ---- out of the door: `onVeil(k)` as the light outside fills the screen */
  async driveOut(car, pipes, onVeil) {
    if (this.busy) return; this.busy = true; const st = this.st, c = this.mine; if (this.lidK) this.lid(0); this.alone(false); st.dropCar(this.other); this.other = null; this.dimNow(1); this.frameIn("out"); c.place(0, 0); st.shot({ az: Math.PI + 0.12, el: 0.1, w: 3.6, h: 2.2, x: 0.4, y: 0.8, z: 0, fov: 30 }, 2.6);
    if (!this.rev) this.engine(car, pipes); thud(54, 0.4); const p = this.calm ? 0.2 : 1; st.tween(200, (k) => c.lamps(0.25 + 0.95 * k, 0.6)); const d0 = st.door ?? 0; st.tween(900 * p, (k) => st.doorTo(d0 + (1 - d0) * k)); await st.wait(620 * p); this.throttle = 1; let x = 0;
    await st.tween(1250 * p, (k) => { const t = 1.25 * k, nx = 5.4 * t * t; c.roll(nx - x); x = nx; c.place(x, 0); st.want.x = 0.4 + x * 0.86; c.body.r[2] = 0.018 * Math.min(1, t * 4); onVeil(clamp((k - 0.68) / 0.3)); }, ease.lin);
    this.engineOff(); st.paused = true;
  }
  dimNow(k) { this.level = k; this.st.bankAll(k); }

  /* ---- a finger on the room: it turns the camera; let go it drifts back */
  grab() { this.st.held = true; this.st.spinV = 0; }
  turn(dx, dy) { this.st.spin -= dx * 0.007; this.st.spinV = -dx * 0.25; this.st.tilt = clamp((this.st.tilt || 0) + dy * 0.002, -0.08, 0.5); }
  drop() { this.st.held = false; }

  frame(dt) {
    const st = this.st, R = st.region; for (const k of ["x", "y", "w", "h"]) { const d = this.want[k] - R[k]; R[k] += d * (1 - Math.exp(-5 * dt)); if (Math.abs(d) > 0.002) st.wake(); }
    if (this.rev) { st.wake(); const o = this.rev.frame(this.throttle, dt), c = this.view === "cars" ? this.other : this.mine; if (c && this.view !== "buying") { c.lamps(c.headK, 0.25 + 0.9 * o.u); if (c.engine?.visible) c.engine.r[0] = 0.006 * Math.sin(performance.now() / (28 - 14 * o.u)); } if (o.u > 0.6) st.shake = Math.max(st.shake, 0.006); }
    if (st.tilt && !st.held) st.tilt *= Math.exp(-1.2 * dt);
    if (this.onMount) { const m = this.mine, on = this.view === "build" && this.job === "engine" && this.lidK && m?.mount && m.lidG.r[2] * m.lidWay > 0.8 && !this.busy; if (!on) this.onMount(null); else { const p = m.mount.at, [x, y] = st.project([p.x + m.root.p[0], p.y + m.body.p[1], p.z + m.root.p[2]]); this.onMount([clamp(x, 0.22, 0.78) * st.W, y * st.H], m.mount); } }
    if (this.onTag) { const o = this.other, on = this.view === "home" && o && !this.busy; if (!on) this.onTag(null); else { const [x, y] = st.project([o.root.p[0], 1.6, o.root.p[2]]); this.onTag([clamp(x, 0.2, this.land() ? 0.54 : 0.72) * st.W, y * st.H]); } }
  }
}
