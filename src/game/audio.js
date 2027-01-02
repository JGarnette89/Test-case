/* =====================================================================
   THE SOUND ON THE SPEAKER (Web Audio): plays sound.js's voices for the car of an Endless run. HighwayRun.js makes one `carSound` a run and calls its `frame` once a drawn frame; nothing here touches the sim.

   ONE AUDIO CONTEXT FOR THE PAGE, made and resumed only inside a tap or a key press (phones and browsers keep sound off until the person acts): this module listens for the first press anywhere, so the tap that
   starts a run is the one that lets it sound. Where there is no Web Audio (Node, the checks) everything here is a quiet no-op.
   THE MUTE is kept through src/storage.js and holds across runs and reloads.
   ===================================================================== */
import { voiceOf, gearSpeeds, newEngine, engineStep, engineCycle, underAt, ceiling, REF_RPM, MUTE_KEY, SIREN, BEEP } from "./sound.js";
import { readJSON, writeJSON } from "../storage.js";

const AC = typeof globalThis !== "undefined" ? globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null : null;
let ac = null, muted = false;
const live = new Set();   // the runs sounding now, so a mute reaches them at once

/* The context, made on a press. `make` false only reads it. */
export function audioContext(make = false) {
  if (!ac && make && AC) { try { ac = new AC({ latencyHint: "interactive" }); } catch { ac = null; } }
  return ac;
}
const unlock = () => { const c = audioContext(true); if (c && c.state !== "running") c.resume?.().catch?.(() => {}); };
if (AC && typeof window !== "undefined") for (const ev of ["pointerdown", "touchend", "click", "keydown"]) window.addEventListener(ev, unlock, { capture: true, passive: true });
readJSON(MUTE_KEY, false).then((m) => { muted = !!m; for (const r of live) r.level(); }).catch(() => {});

export const isMuted = () => muted;
export function setMuted(m) { muted = !!m; writeJSON(MUTE_KEY, muted).catch(() => {}); for (const r of live) r.level(); return muted; }

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
/* A soft clipper: tanh, normalised so a full-scale input stays full scale. */
function clipCurve(k) {
  const n = 1024, c = new Float32Array(n), m = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / m; }
  return c;
}
/* Off the end of the engine (sound.js ceiling), over 4 either way: its input is a quarter of the sound. */
const softCurve = () => { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = ceiling(((i / (n - 1)) * 2 - 1) * 4); return c; };
let noiseBuf = null;
function noise(c) {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  return noiseBuf;
}
const cycles = new Map();   // a voice's cycle, drawn once a sample rate
function cycleBuffer(c, voice) {
  const key = `${voice.loop}@${c.sampleRate}${voice.pipe ?? ""}`;   // one loop per engine (sound.js ENGINES), and one more for each exhaust on it
  if (!cycles.has(key)) { const d = engineCycle(voice, c.sampleRate), b = c.createBuffer(1, d.length, c.sampleRate); b.getChannelData(0).set(d); cycles.set(key, b); }
  return cycles.get(key);
}

/* A region's horn, sounded once into `dest`: its tones together through its filter, for each toot. */
export function playHorn(c, dest, horn, at = c.currentTime) {
  const out = c.createGain(), lp = c.createBiquadFilter(), bite = c.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = horn.lp; lp.Q.value = 0.8;
  bite.type = "peaking"; bite.frequency.value = horn.lp * 0.7; bite.Q.value = 1.4; bite.gain.value = 5;
  out.gain.value = horn.gain;
  lp.connect(bite); bite.connect(out); out.connect(dest);
  let end = at;
  for (const [t0, len] of horn.toots) {
    const g = c.createGain(), s = at + t0, e = s + len;
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(1, s + 0.012); g.gain.setValueAtTime(1, e - 0.04); g.gain.linearRampToValueAtTime(0, e);
    g.connect(lp);
    for (const hz of horn.tones) { const o = c.createOscillator(); o.type = horn.wave; o.frequency.value = hz; o.detune.setValueAtTime(-30, s); o.detune.linearRampToValueAtTime(0, s + 0.05); o.connect(g); o.start(s); o.stop(e + 0.02); }
    end = Math.max(end, e);
  }
  setTimeout(() => { try { out.disconnect(); } catch { /* gone already */ } }, (end - c.currentTime + 0.3) * 1000);
}

/* How loud: the wind off a truck, its rumble, and the rush of a car and of a truck gone by: its length in s, its pitch and how narrow [invented, for Jay] */
const NEAR = { wind: 0.55, rumble: 0.11 }, PASS = { car: { s: 0.42, hz: 620, q: 0.8, gain: 0.34 }, big: { s: 0.95, hz: 300, q: 0.6, gain: 0.75 } };
/* A run's sound for `car` (cars.js). `frame(state)` once a drawn frame: { v (m/s), throttle (0 to 1), honkAt (the player's last honk, sim time, or null), paused, ended, dt (s, the frame's), inside (0 to 1, a tunnel), siren (sirenOf's answer, or null) }. */
export function carSound(car, { neutral = false, loud = 1 } = {}) {   // `neutral`: one gear, for the garage's revving (benchsound.js)
  const own = voiceOf(car), voice = own && neutral ? { ...own, gears: 1 } : own;
  const speeds = voice ? gearSpeeds(voice, car.top) : null;
  let eng = newEngine(), g = null, lastHonk, lastBump, dead = false, gone = false, pausedNow = false;
  /* INSIDE A TUNNEL (game/places.js tunnelsFor; `inside` 0 to 1 in frame's state): the car's sound comes back off the walls, by two short echoes fed round and dulled, and a low boom under it [invented, for Jay]. Built the first time
     one is met. */
  const tunnel = (c, k) => {
    if (!g.wet) {
      if (!(k > 0)) return;
      const wet = c.createGain(), low = c.createBiquadFilter(), boom = c.createGain(); wet.gain.value = 0; wet.connect(c.destination);
      for (const [s, fb, hz] of [[0.043, 0.5, 2600], [0.071, 0.56, 1700]]) { const d = c.createDelay(0.2), lp = c.createBiquadFilter(), f = c.createGain(); d.delayTime.value = s; lp.type = "lowpass"; lp.frequency.value = hz; f.gain.value = fb; g.master.connect(d); d.connect(lp); lp.connect(f); f.connect(d); lp.connect(wet); }
      low.type = "lowpass"; low.frequency.value = 170; low.Q.value = 2.2; boom.gain.value = 0.7; g.master.connect(low); low.connect(boom); boom.connect(wet);
      g.wet = wet;
    }
    g.wet.gain.setTargetAtTime(0.55 * k, c.currentTime, 0.06);
  };
  /* A SIREN (game/police.js; [invented, for Jay]): a wail up and down, a quick yelp once it is close, louder and brighter the nearer it is; two tones a little apart through one band. Built the first time one is heard, and stopped a
     while after the last. */
  const siren = (c, s) => {
    let q = g.siren; if (!q) {
      if (!s) return;
      const a = c.createOscillator(), b = c.createOscillator(), bp = c.createBiquadFilter(), lp = c.createBiquadFilter(), gain = c.createGain();
      a.type = "square"; b.type = "sawtooth"; b.detune.value = 9; bp.type = "bandpass"; bp.frequency.value = 1150; bp.Q.value = 0.8; lp.type = "lowpass"; lp.frequency.value = 900; gain.gain.value = 0;
      a.connect(bp); b.connect(bp); bp.connect(lp); lp.connect(gain); gain.connect(g.master); a.start(); b.start(); g.loops.push(a, b); q = g.siren = { a, b, lp, gain, p: 0, quiet: 0 };
    }
    const now = c.currentTime; q.quiet = s ? 0 : q.quiet + 1;
    if (!s) { q.gain.gain.setTargetAtTime(0, now, 0.25); if (q.quiet > 240) { for (const o of [q.a, q.b]) { try { o.stop(); } catch { /* gone already */ } g.loops = g.loops.filter((n) => n !== o); } q.gain.disconnect(); g.siren = null; } return; }
    q.p = (q.p + s.dt * s.rate) % 1;
    const hz = SIREN.LO + (SIREN.HI - SIREN.LO) * (q.p < 0.5 ? Math.sin(Math.PI * q.p) : 1 - Math.sin(Math.PI * (q.p - 0.5)));
    q.a.frequency.setTargetAtTime(hz, now, 0.015); q.b.frequency.setTargetAtTime(hz, now, 0.015);
    q.lp.frequency.setTargetAtTime(s.lp, now, 0.1); q.gain.gain.setTargetAtTime(s.gain, now, 0.1);
  };
  /* THE TRAFFIC ROUND THE PLAYER (three/heft.js `heard`, the deep look's; [invented, for Jay]): the wind that buffets the car behind and beside a truck, the truck's own engine and tires, and a rush of air for each vehicle passed: a car's
     is short and light, a truck's long and low with a knock at its nose. Each on its own side. Built the first time one is heard. */
  let passN = -1;
  const pass = (c, p) => {
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), v = c.createGain(), pan = c.createStereoPanner?.() ?? null, now = c.currentTime, go = clamp((p.fast - 2) / 26), S = PASS[p.big ? "big" : "car"], len = S.s * (1.5 - 0.7 * go), top = S.gain * go * p.near;
    if (top < 0.004) return;
    src.buffer = noise(c); src.loop = true; bp.type = "bandpass"; bp.Q.value = S.q; bp.frequency.setValueAtTime(S.hz * 1.35, now); bp.frequency.exponentialRampToValueAtTime(S.hz * 0.6, now + len);
    v.gain.setValueAtTime(0.0001, now); v.gain.exponentialRampToValueAtTime(top, now + len * 0.22); v.gain.exponentialRampToValueAtTime(0.0008, now + len);
    src.connect(bp); bp.connect(v); let out = v; if (pan) { pan.pan.setValueAtTime(p.side * 0.5, now); pan.pan.linearRampToValueAtTime(p.side * 0.85, now + len); v.connect(pan); out = pan; } out.connect(g.master);
    src.start(now, Math.random() * 0.5); src.stop(now + len + 0.02); src.onended = () => out.disconnect();
    if (p.big) { const o = c.createOscillator(), k = c.createGain(); o.frequency.setValueAtTime(118, now); o.frequency.exponentialRampToValueAtTime(52, now + 0.16); k.gain.setValueAtTime(0.0001, now); k.gain.exponentialRampToValueAtTime(Math.max(0.001, top * 1.3), now + 0.02); k.gain.exponentialRampToValueAtTime(0.0005, now + 0.24); o.connect(k); k.connect(g.master); o.start(now); o.stop(now + 0.26); o.onended = () => k.disconnect(); }
  };
  const traffic = (c, h) => {
    let q = g.near; if (!q) {
      if (!h || (h.buffet < 0.02 && h.rumble < 0.03 && !h.passes.length)) return;
      const src = c.createBufferSource(), wind = c.createBiquadFilter(), windG = c.createGain(), tires = c.createBiquadFilter(), sum = c.createGain(), beat = c.createOscillator(), low = c.createBiquadFilter(), beatG = c.createGain(), pan = c.createStereoPanner?.() ?? c.createGain();
      src.buffer = noise(c); src.loop = true; wind.type = "bandpass"; wind.frequency.value = 260; wind.Q.value = 0.7; windG.gain.value = 0; tires.type = "bandpass"; tires.frequency.value = 480; tires.Q.value = 0.6; sum.gain.value = 0;
      beat.type = "sawtooth"; beat.frequency.value = 43; low.type = "lowpass"; low.frequency.value = 230; low.Q.value = 1.4; beatG.gain.value = 1.1;
      src.connect(wind); wind.connect(windG); windG.connect(g.master); src.connect(tires); tires.connect(sum); beat.connect(low); low.connect(beatG); beatG.connect(sum); sum.connect(pan); pan.connect(g.master); src.start(); beat.start(); g.loops.push(src, beat);
      q = g.near = { wind, windG, sum, beat, pan, at: 0 };
    }
    const now = c.currentTime, b = h?.buffet ?? 0; q.at += 1;
    q.windG.gain.setTargetAtTime(NEAR.wind * b * (0.6 + 0.4 * Math.sin(now * 21) * Math.sin(now * 6.7)), now, 0.03); q.wind.frequency.setTargetAtTime(190 + 200 * b, now, 0.1);
    q.sum.gain.setTargetAtTime(NEAR.rumble * (h?.rumble ?? 0), now, 0.12); q.beat.frequency.setTargetAtTime(41 + 5 * (h?.rumble ?? 0), now, 0.3); q.pan.pan?.setTargetAtTime(0.75 * (h?.pan ?? 0), now, 0.1);
    if (h && h.n !== passN) { passN = h.n; for (const p of h.passes.slice(0, 3)) pass(c, p); }
  };
  /* THE RADAR (game/police.js), one short beep at a time (sound.js radarBeep); a lock is told for a second, and then the siren has the word. */
  const beep = (c, b, dt) => {
    const q = (g.beep ??= { wait: 0, locked: 0 }); q.locked = b?.every === BEEP.LOCKED ? q.locked + dt : 0; q.wait -= dt;
    if (!b || q.locked > 1 || q.wait > 0) { if (!b) q.wait = 0; return; }
    q.wait = b.every; const o = c.createOscillator(), v = c.createGain(), now = c.currentTime;
    o.type = "square"; o.frequency.value = b.hz; v.gain.setValueAtTime(b.gain, now); v.gain.setTargetAtTime(0, now + BEEP.S * 0.6, BEEP.S * 0.25); o.connect(v); v.connect(g.master); o.start(now); o.stop(now + BEEP.S * 3); o.onended = () => v.disconnect();
  };
  const r = {
    level() { if (g) g.master.gain.setTargetAtTime(muted || pausedNow ? 0 : loud, g.c.currentTime, 0.04); },
    set loud(k) { if (Math.abs(k - loud) < 0.01) return; loud = k; r.level(); },   // how loud it is from here: another car's, some way off (lotsound.js)
    toggleMute() { return setMuted(!muted); },
    get muted() { return muted; },
    /* What the engine is doing, for a gauge (sixteen/gauges.js): the very revs that are heard, and the gear, so the needle and the sound are one engine's. Null for a vehicle with no voice, the truck. */
    get engine() { return voice ? { rpm: eng.aud ?? voice.idle, gear: eng.box.gear + 1, idle: voice.idle, redline: voice.redline } : null; },
    frame(s) {
      if (gone) return;
      const honked = lastHonk !== undefined && s.honkAt != null && s.honkAt !== lastHonk;   // the first frame only learns the honk the run started with
      lastHonk = s.honkAt ?? null;
      const bumped = lastBump !== undefined && s.bumpAt != null && s.bumpAt !== lastBump;   // a wheel into a pothole (potholes.js)
      lastBump = s.bumpAt ?? null;
      /* the engine runs whether it can be heard or not */
      const dt = clamp(s.dt ?? 0, 0, 0.1), st = voice && !dead && !s.paused && !s.ended ? engineStep(eng, voice, speeds, Math.max(0, s.v ?? 0), s.throttle ?? 0, dt) : null;
      if (s.ended && !s.paused && eng.aud != null) eng.aud *= Math.exp(-dt / 0.25);   // and dies with the car
      const c = audioContext(false);
      if (!c || c.state !== "running") return;
      if (!g) build(c);
      tunnel(c, clamp(s.inside ?? 0));
      const now = c.currentTime;
      if (!!s.paused !== pausedNow) { pausedNow = !!s.paused; r.level(); }
      if (honked && !s.paused && !s.ended && voice) playHorn(c, g.master, voice.horn);
      if (bumped && !s.paused && !s.ended) thump(c);
      traffic(c, s.paused || s.ended ? null : s.traffic ?? null);
      if (!s.paused) beep(c, s.ended ? null : s.radar ?? null, dt);
      if (!s.paused) siren(c, s.siren && !s.ended ? { ...s.siren, dt } : null);
      if (!voice || dead || s.paused) return;
      if (s.ended) {   // the crash: the engine winds down and dies
        dead = true;
        g.src.playbackRate.setTargetAtTime(g.src.playbackRate.value * 0.35, now, 0.25);
        g.engine.gain.setTargetAtTime(0, now, 0.22);
        for (const k of ["whistleGain", "whooshGain", "whineGain"]) g[k]?.gain.setTargetAtTime(0, now, 0.1);
        return;
      }
      const load = st.load, u = st.u;
      g.src.playbackRate.setTargetAtTime(st.rpm / REF_RPM, now, 0.012);
      g.pre.gain.setTargetAtTime(voice.drive[0] + (voice.drive[1] - voice.drive[0]) * load, now, 0.02);
      const cam = voice.cam && st.cam ? voice.cam : null;
      g.lp.frequency.setTargetAtTime(voice.lp[0] + voice.lp[1] * load + voice.lp[2] * u + (cam ? cam.lp : 0), now, 0.02);
      g.engine.gain.setTargetAtTime(voice.level[0] + voice.level[1] * load + voice.level[2] * u, now, 0.02);
      g.under.frequency.setTargetAtTime(((st.rpm / 120) * voice.cyl) / voice.chest.under.by, now, 0.012);
      g.underGain.gain.setTargetAtTime(underAt(voice.chest, u, load), now, 0.03);
      if (voice.roar) g.extra.gain.setTargetAtTime(voice.roar.gain * load * Math.pow(clamp((u - 0.4) / 0.55), 1.5), now, 0.03);
      if (voice.scream) g.extra.gain.setTargetAtTime(voice.scream.gain * (0.35 + 0.65 * load) * Math.pow(clamp((u - voice.scream.from) / (1 - voice.scream.from)), 2) + (cam ? cam.gain * (0.4 + 0.6 * load) : 0), now, 0.02);
      if (voice.supercharger) {
        g.whine.frequency.setTargetAtTime(st.rpm * voice.supercharger.ratio, now, 0.012);
        g.whineGain.gain.setTargetAtTime(voice.supercharger.gain * Math.pow(load, 1.2) * (0.3 + 0.7 * u), now, 0.03);
      }
      if (voice.turbo) {
        const T = voice.turbo;
        const hz = T.whistleLo + (T.whistleHi - T.whistleLo) * st.boost;
        g.whistle.frequency.setTargetAtTime(hz, now, 0.05);
        g.whistle2?.frequency.setTargetAtTime(hz * 0.94, now, 0.06);   // the twin's second turbo, a little lower
        g.whistleGain.gain.setTargetAtTime(T.whistle * Math.pow(st.boost, 1.4), now, 0.05);
        g.whooshF.frequency.setTargetAtTime(700 + 2600 * st.boost, now, 0.05);
        g.whooshGain.gain.setTargetAtTime(T.whoosh * st.boost * (0.3 + 0.7 * load), now, 0.05);
      }
      for (const e of st.events) {
        if (e.kind === "pop") pop(c, e.size);
        else if (e.kind === "hiss") hiss(c, e.size, e.flutter);
      }
      return st.events.reduce((n, e) => (e.kind === "pop" ? Math.max(n, e.size) : n), 0);   // the loudest pop of the frame, for the garage's flame
    },
    dispose() {
      if (gone) return;
      gone = true; live.delete(r);
      if (!g) return;
      const { c, master } = g;
      master.gain.setTargetAtTime(0, c.currentTime, 0.05);
      setTimeout(() => { for (const n of g.loops) { try { n.stop(); } catch { /* gone already */ } } for (const n of [master, g.wet]) { try { n?.disconnect(); } catch { /* gone already */ } } }, 400);
    },
  };
  /* A POTHOLE'S THUMP (potholes.js): a short low knock, a burst of noise through a low pass with a falling tone under it [invented, for Jay]. */
  function thump(c) {
    const t = c.currentTime, src = c.createBufferSource(), lp = c.createBiquadFilter(), env = c.createGain(), o = c.createOscillator(), og = c.createGain();
    src.buffer = noise(c); lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 1.2;
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.9, t + 0.008); env.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.type = "sine"; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.7, t + 0.006); og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(lp); lp.connect(env); env.connect(g.master); o.connect(og); og.connect(g.master);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.25); o.start(t); o.stop(t + 0.22);
  }
  /* The blow-off valve's hiss; with `flutter` (Tuner up) it chatters as it lets go. */
  function hiss(c, amount, flutter) {
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), env = c.createGain(), t = c.currentTime;
    src.buffer = noise(c); bp.type = "bandpass"; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(1300, t + 0.4);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(amount, t + 0.02); env.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
    if (flutter) for (let k = 0; k < 6; k++) { const at = t + 0.03 + k / 16, a = amount * Math.pow(0.8, k); env.gain.setValueAtTime(a, at); env.gain.setValueAtTime(a * 0.12, at + 0.03); }
    src.connect(bp); bp.connect(env); env.connect(g.master); src.start(t, Math.random() * 0.5); src.stop(t + 0.5);
  }
  /* A pop or crackle in the exhaust: a burst of noise in the engine's own band (a V8's low bang, a four's sharp crack). */
  function pop(c, size) {
    const P = voice.pops, src = c.createBufferSource(), bp = c.createBiquadFilter(), env = c.createGain(), t = c.currentTime + Math.random() * 0.012;
    src.buffer = noise(c); bp.type = "bandpass"; bp.Q.value = P.q; bp.frequency.value = P.hz * (0.8 + 0.45 * Math.random());
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(P.gain * size, t + 0.002); env.gain.exponentialRampToValueAtTime(0.0005, t + P.dur * (0.7 + 0.6 * size));
    src.connect(bp); bp.connect(env); env.connect(g.mouth); src.start(t, Math.random() * 0.8); src.stop(t + P.dur * 1.5 + 0.02);
    const T = voice.chest.thump, o = c.createOscillator(), og = c.createGain(), long = T.dur * (0.6 + 0.4 * size);   // the knock under it, falling from a pitch a phone plays into the bass
    o.type = "triangle"; o.frequency.setValueAtTime(T.hz, t); o.frequency.exponentialRampToValueAtTime(T.hz * 0.28, t + long);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(Math.min(0.6, T.gain * P.gain * size * size), t + 0.004); og.gain.exponentialRampToValueAtTime(0.0005, t + long);
    o.connect(og); og.connect(g.mouth); o.start(t); o.stop(t + long + 0.02);
  }
  function build(c) {
    const master = c.createGain();
    master.gain.value = muted ? 0 : loud;
    master.connect(c.destination);
    g = { c, master, loops: [] };
    live.add(r);
    if (!voice) return;
    const src = c.createBufferSource(), pre = c.createGain(), shaper = c.createWaveShaper(), lp = c.createBiquadFilter(), engine = c.createGain();
    src.buffer = cycleBuffer(c, voice); src.loop = true; src.playbackRate.value = voice.idle / REF_RPM;
    shaper.curve = clipCurve(1.2); shaper.oversample = "2x";
    lp.type = "lowpass"; lp.Q.value = 0.7; lp.frequency.value = voice.lp[0];
    pre.gain.value = voice.drive[0]; engine.gain.value = 0;
    const can = voice.boom ? c.createBiquadFilter() : null;   // a big can's own low note (exhaust.js)
    if (can) { can.type = "peaking"; can.frequency.value = voice.boom.hz; can.Q.value = 0.9; can.gain.value = voice.boom.db; can.connect(engine); }
    /* THE BOOM (sound.js chestOf): the pipe's low note and the one over it, the bass clipped into overtones a phone can play, and the growl under the revs */
    const C = voice.chest, low = c.createBiquadFilter(), mid = c.createBiquadFilter(), sub = c.createBiquadFilter(), hard = c.createGain(), subClip = c.createWaveShaper(), subTop = c.createBiquadFilter(), subGain = c.createGain(), under = c.createOscillator(), underTop = c.createBiquadFilter(), underGain = c.createGain();
    for (const [f, b] of [[low, C.low], [mid, C.mid]]) { f.type = "peaking"; f.frequency.value = b.hz; f.Q.value = b.q; f.gain.value = b.db; }
    for (const [f, hz] of [[sub, C.sub.hz], [subTop, C.sub.top], [underTop, C.under.top]]) { f.type = "lowpass"; f.frequency.value = hz; f.Q.value = 0.7; }
    hard.gain.value = C.sub.drive; subClip.curve = clipCurve(1.2); subGain.gain.value = C.sub.gain; under.type = "sawtooth"; under.frequency.value = 30; underGain.gain.value = 0;
    lp.connect(low); low.connect(mid); mid.connect(can ?? engine);
    shaper.connect(sub); sub.connect(hard); hard.connect(subClip); subClip.connect(subTop); subTop.connect(subGain); subGain.connect(can ?? engine);
    under.connect(underTop); underTop.connect(underGain); underGain.connect(can ?? engine); under.start();
    src.connect(pre); pre.connect(shaper); shaper.connect(lp);
    let out = engine; for (const b of voice.body ?? []) { const f = c.createBiquadFilter(); f.type = "peaking"; f.frequency.value = b.hz; f.Q.value = b.q; f.gain.value = b.db; out.connect(f); out = f; }   // what each pipe rings at (exhaust.js)
    { const quarter = c.createGain(), soft = c.createWaveShaper(); quarter.gain.value = 0.25; soft.curve = softCurve(); out.connect(quarter); quarter.connect(soft); out = soft; g.mouth = quarter; }   // the bangs come out here too, so one on top of a loud engine is rounded off with it
    out.connect(master);
    Object.assign(g, { src, pre, lp, engine, under, underGain });
    g.loops.push(src, under);
    if (voice.roar || voice.scream) {   // the engine's signature band, on the clipped engine
      const f = c.createBiquadFilter(), extra = c.createGain();
      if (voice.roar) { f.type = "bandpass"; f.frequency.value = voice.roar.hz; f.Q.value = voice.roar.q; } else { f.type = "highpass"; f.frequency.value = voice.scream.hz; f.Q.value = 0.8; }
      extra.gain.value = 0;
      shaper.connect(f); f.connect(extra); extra.connect(engine);
      g.extra = extra;
    }
    if (voice.supercharger) {   // the blower's whine: two tones a few cents apart, pitch with the revs (no octave above: 17 December, too shrill)
      const whine = c.createOscillator(), whine2 = c.createOscillator(), bp = c.createBiquadFilter(), whineGain = c.createGain();
      whine.type = "triangle"; whine2.type = "sine"; whine2.detune.value = 8;
      bp.type = "bandpass"; bp.frequency.value = 1200; bp.Q.value = 0.7; whineGain.gain.value = 0;
      whine.connect(bp); whine2.connect(bp); bp.connect(whineGain); whineGain.connect(master);
      whine.start(); whine2.start();
      g.whine = { frequency: { setTargetAtTime: (v, t, k) => { whine.frequency.setTargetAtTime(v, t, k); whine2.frequency.setTargetAtTime(v, t, k); } } };
      g.whineGain = whineGain; g.loops.push(whine, whine2);
    }
    if (voice.turbo) {   // the turbo: its whistle, and the rush of air as it spools
      const whistle = c.createOscillator(), whistleGain = c.createGain(), air = c.createBufferSource(), whooshF = c.createBiquadFilter(), whooshGain = c.createGain();
      whistle.type = "sine"; whistle.frequency.value = voice.turbo.whistleLo; whistleGain.gain.value = 0;
      whistle.connect(whistleGain); whistleGain.connect(master); whistle.start();
      if (voice.turbo.twin) { const w2 = c.createOscillator(); w2.type = "sine"; w2.frequency.value = voice.turbo.whistleLo * 0.94; w2.connect(whistleGain); w2.start(); g.whistle2 = w2; g.loops.push(w2); }
      air.buffer = noise(c); air.loop = true; whooshF.type = "bandpass"; whooshF.Q.value = 1.2; whooshF.frequency.value = 700; whooshGain.gain.value = 0;
      air.connect(whooshF); whooshF.connect(whooshGain); whooshGain.connect(master); air.start();
      Object.assign(g, { whistle, whistleGain, whooshF, whooshGain });
      g.loops.push(whistle, air);
    }
    src.start();
  }
  return r;
}
