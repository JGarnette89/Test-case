/* =====================================================================
   THE SHOP'S SOUNDS (game/exhaust.js, three/lift.js): the ratchet, a stuck bolt letting go, the torque wrench's click, a rubber stretching, a pipe seating, the lift; and the car's own engine, run in neutral so the player
   hears what is bolted to it. Made in code on audio.js's one context and quiet when the game is muted. Every number [invented, for Jay].
   ===================================================================== */
import { audioContext, isMuted, carSound } from "./audio.js";
import { voiceOf, gearSpeeds } from "./sound.js";

let buf = null;
function hiss(c) { if (!buf || buf.sampleRate !== c.sampleRate) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = buf.getChannelData(0); let s = 99; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = (s / 2147483648) - 1; } } return buf; }
const on = () => { const c = audioContext(false); return c && c.state === "running" && !isMuted() ? c : null; };
/* A knock: `tones` rung together ([Hz, level, s]) over a burst of noise through a band. */
function knock({ tones = [], hz = 2000, q = 1, gain = 0.2, dur = 0.04, bend = 1 }) {
  const c = on(); if (!c) return; const t = c.currentTime;
  if (gain) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss(c); f.type = "bandpass"; f.frequency.value = hz; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); s.connect(f); f.connect(g); g.connect(c.destination); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02); }
  for (const [h, a, d] of tones) { const o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(h, t); o.frequency.exponentialRampToValueAtTime(h * bend, t + d); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02); }
}
let lastStrain = 0;
export const shopSounds = {
  tick: () => knock({ hz: 4200, q: 2.5, gain: 0.16, dur: 0.018, tones: [[2900, 0.02, 0.02]] }),
  seat: (kind) => (kind === "rubber" ? knock({ hz: 500, gain: 0.08, dur: 0.05 }) : knock({ hz: 2400, q: 3, gain: 0.14, dur: 0.03, tones: [[1500, 0.05, 0.05]] })),
  crack: () => { knock({ hz: 900, q: 0.8, gain: 0.55, dur: 0.07, tones: [[210, 0.25, 0.1], [1240, 0.08, 0.08]], bend: 0.7 }); },
  drop: () => { for (const [k, d] of [[0, 0], [1, 260], [2, 340], [3, 385]]) setTimeout(() => knock({ hz: 5200, q: 4, gain: 0.05 / (k + 1), dur: 0.02, tones: [[3300 + 420 * k, 0.05 / (k + 1), 0.12]] }), 120 + d); },
  click: () => { knock({ hz: 3000, q: 2, gain: 0.3, dur: 0.02, tones: [[1900, 0.12, 0.03]] }); setTimeout(() => knock({ hz: 2200, q: 2, gain: 0.22, dur: 0.02, tones: [[1300, 0.1, 0.04]] }), 45); },
  strain: () => { const c = on(); if (!c || c.currentTime - lastStrain < 0.09) return; lastStrain = c.currentTime; knock({ hz: 1500, q: 6, gain: 0.05, dur: 0.05 }); },
  rubber: () => knock({ hz: 700, q: 3, gain: 0.16, dur: 0.09, tones: [[330, 0.09, 0.12]], bend: 0.45 }),
  sag: () => knock({ hz: 380, q: 1.4, gain: 0.18, dur: 0.12, tones: [[172, 0.12, 0.3], [431, 0.05, 0.35]] }),
  down: () => knock({ hz: 600, q: 0.8, gain: 0.12, dur: 0.18, tones: [[240, 0.06, 0.4]] }),
  clunk: () => knock({ hz: 420, q: 1, gain: 0.4, dur: 0.08, tones: [[146, 0.24, 0.24], [392, 0.1, 0.4], [911, 0.04, 0.3]] }),
  lift: (up) => { const c = on(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), d = 1.5; o.type = "sawtooth"; o.frequency.setValueAtTime(up ? 88 : 74, t); o.frequency.linearRampToValueAtTime(up ? 96 : 60, t + d); f.type = "lowpass"; f.frequency.value = 340; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.12); g.gain.setValueAtTime(0.09, t + d - 0.2); g.gain.linearRampToValueAtTime(0, t + d); o.connect(f); f.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05); },
};

/* THE ENGINE IN NEUTRAL: the car's own sound (audio.js), its revs free, with what is up on the car in its note (`car.pipes`, exhaust.js noteOf). `frame(throttle, dt)` once a drawn frame; it answers { rpm, idle, redline, pops }. */
export function benchEngine(car, pipes, from = 0) {
  const spec = { ...car, exhaust: undefined, pipes }, voice = voiceOf(spec); if (!voice) return null;
  const first = gearSpeeds({ ...voice, gears: 1 }, spec.top)[0], s = carSound(spec, { neutral: true });
  let revs = from, t = from > 0 ? 9 : 0;   // 0 at idle, 1 at the redline; `from`: the revs it takes over at, when the player changes over from the stock sound to their own
  return {
    frame(throttle, dt) {
      t += dt;
      const start = Math.min(1, t / 0.5), aim = throttle > 0.05 ? throttle * 0.97 : 0.28 * Math.max(0, 1 - t / 0.9), k = aim > revs ? 5.2 : 2.3;   // it flares as it catches, then settles
      revs += (aim - revs) * (1 - Math.exp(-dt * k)); if (throttle > 0.9 && revs > 0.93) revs = 0.86;   // the limiter
      const rpm = voice.idle + (voice.redline - voice.idle) * revs;
      const pops = s.frame({ v: (rpm / voice.redline) * first, throttle: throttle * start, dt, honkAt: null, paused: false, ended: false, inside: 0.25 }) ?? 0;
      return { rpm, idle: voice.idle, redline: voice.redline, u: revs, pops };
    },
    get revs() { return revs; },
    stop() { s.dispose(); },
  };
}
