/* =====================================================================
   THE MAKES' OWN SOUND (Jay, 16 December: "one thing that I want is for each car brand to have a signature sound", and "Start the test build" on the plan: each make's engine and horn built in code, the Economy cars first).
   Pure data and arithmetic, no Web Audio and no React: audio.js plays what this file describes, and a check reads it here where Node has no AudioContext.

   ONE VOICE A MAKE (cars.js BRANDS), carried by the make's cars so that it can grow from Economy to Hyper later; for now only the Economy tier is voiced (VOICED_TIERS), so the three makes can be heard side by side first:
   - HARTWELL (speed): a cross-plane V8, deep and lumpy at low revs (its eight pulses uneven in strength and spacing, so the engine's cycle itself is heard), opening into a roar at the top.
   - AURENHEIM (braking): a turbo straight six, even and muffled, with the turbo's whistle building as boost rises and a hiss of the blow-off valve when the throttle is let go under boost.
   - RHENWERK (handling): a high-revving four, raspy, that screams near its redline.
   Art is built in code (GAME.md): no recordings. Every number here is [invented, for Jay] unless marked otherwise; they are tuned by ear and Jay's ear rules.

   THE ENGINE'S PITCH comes from a gearbox that exists only for the sound: the sim has no gears (sim/player.js), so the revs are DERIVED from the car's own speed and a virtual set of ratios spanning
   the car's own top speed (cars.js `top`), and the load from the throttle the player holds (the slider's throttle half). Nothing here feeds back into the drive.
   ===================================================================== */
import { NEUTRAL } from "../sim/player.js";
import { PAUSE_BUTTON } from "./pause.js";

/* The tiers that make a sound in this test build (the coordinator's plan Jay said to start: "the three engines and horns in the Economy cars"). The rest stay silent until Jay has heard these. */
export const VOICED_TIERS = Object.freeze(["economy"]);
/* The reference revs the engine's cycle is drawn at (audio.js plays it faster or slower by revs / REF_RPM). */
export const REF_RPM = 1200;

/* THE THREE VOICES. `cyl` cylinders firing once each two turns; `amps` and `offsets` the strength and the timing (a share of the firing interval) of each firing in a cycle, the V8's uneven for the lumpy idle;
   `ring` the pitch of a pulse as a multiple of the firing rate and `decay` its length as a share of the firing interval; `grit` the noise in a pulse; `drive` the distortion before the filter, at no load and at full;
   `lp` the filter's opening (Hz) at rest, and what load and revs add; `level` the loudness at no load and what load and revs add. `gears` and `firstKmh` the virtual gearbox: the speed at the redline in first.
   `roar`, `turbo`, `scream` are each make's signature extra. `horn` its horn: the tones sounded together, the wave, the filter and the toots (start and length, s). */
export const VOICES = Object.freeze({
  speed: Object.freeze({
    brand: "Hartwell", engine: "V8", cyl: 8, idle: 720, redline: 6200, gears: 5, firstKmh: 58,
    amps: [1.0, 0.42, 0.86, 0.55, 0.97, 0.38, 0.8, 0.6], offsets: [0, 0.09, -0.05, 0.11, 0, -0.08, 0.06, -0.1],
    ring: 1.6, decay: 0.42, grit: 0.28, drive: [1.6, 3.4], lp: [420, 900, 1700], level: [0.11, 0.1, 0.07],
    roar: { hz: 620, q: 1.1, gain: 0.55 },
    horn: { tones: [262, 330], wave: "sawtooth", lp: 1900, gain: 0.16, toots: [[0, 0.55]] },
  }),
  braking: Object.freeze({
    brand: "Aurenheim", engine: "turbo six", cyl: 6, idle: 780, redline: 6800, gears: 6, firstKmh: 50,
    amps: [1, 1, 1, 1, 1, 1], offsets: [0, 0, 0, 0, 0, 0],
    ring: 2.4, decay: 0.3, grit: 0.06, drive: [1.1, 1.8], lp: [520, 700, 1300], level: [0.1, 0.08, 0.07],
    turbo: { whistleLo: 2400, whistleHi: 6200, whistle: 0.03, spool: 0.75, unspool: 0.35, hiss: 0.16 },
    horn: { tones: [435, 548], wave: "square", lp: 2600, gain: 0.11, toots: [[0, 0.45]] },
  }),
  handling: Object.freeze({
    brand: "Rhenwerk", engine: "four", cyl: 4, idle: 950, redline: 8800, gears: 5, firstKmh: 52,
    amps: [1, 0.94, 1, 0.94], offsets: [0, 0.02, 0, -0.02],
    ring: 3.6, decay: 0.24, grit: 0.45, drive: [2.2, 4.5], lp: [900, 1200, 3200], level: [0.085, 0.08, 0.08],
    scream: { hz: 2100, from: 0.62, gain: 0.7 },
    horn: { tones: [588], wave: "square", lp: 3200, gain: 0.12, toots: [[0, 0.11], [0.17, 0.2]] },
  }),
});

/* The voice of a car of cars.js, or null where it has none yet (another tier, the rig). */
export const voiceOf = (car) => (car && !car.rig && VOICED_TIERS.includes(car.tierId) ? VOICES[car.lead] ?? null : null);

/* The throttle the player holds, 0 to 1, from the slider (sim/player.js: throttle above the coasting band, the brake below it). */
export const throttleOf = (slider) => Math.max(0, Math.min(1, ((slider ?? 0) - NEUTRAL) / (1 - NEUTRAL)));

/* THE VIRTUAL GEARBOX. The speed (m/s) at the redline in each gear: first at `firstKmh`, the top gear at the car's top over TOP_AT (so the car's top is TOP_AT of the redline in the top gear, an engine near its
   limit), the ones between spaced evenly in ratio. */
export const TOP_AT = 0.92;
export function gearSpeeds(voice, top) {
  const lo = voice.firstKmh / 3.6, hi = top / TOP_AT, n = voice.gears;
  return Array.from({ length: n }, (_, i) => lo * Math.pow(hi / lo, n > 1 ? i / (n - 1) : 0));
}
/* The revs in a gear at speed v (never under the idle). */
export const rpmIn = (voice, speeds, gear, v) => Math.max(voice.idle, (v / speeds[gear]) * voice.redline);
/* Where it shifts, as a share of the redline: up late under full throttle and early when cruising; down when the revs sag, sooner under throttle (a kickdown). */
const lerp = (a, b, u) => a + (b - a) * u;
export const upAt = (throttle) => lerp(0.5, 0.9, throttle);
export const downAt = (throttle) => lerp(0.3, 0.52, throttle);
export const SHIFT_CUT = 0.16;   // s the throttle is lifted for an upshift under load
export const newBox = () => ({ gear: 0, cut: 0, shifts: 0 });
/* One step of the gearbox: { box, rpm, cut } where `cut` is true while an upshift lifts the throttle. In first, at a crawl, the clutch slips and the revs rise with the throttle. */
export function boxStep(box, voice, speeds, v, throttle, dt) {
  let { gear, cut, shifts } = box;
  const n = speeds.length;
  if (gear < n - 1 && rpmIn(voice, speeds, gear, v) > upAt(throttle) * voice.redline) { gear++; shifts++; if (throttle > 0.3) cut = SHIFT_CUT; }
  else {
    while (gear > 0 && rpmIn(voice, speeds, gear, v) < downAt(throttle) * voice.redline && rpmIn(voice, speeds, gear - 1, v) < 0.92 * upAt(throttle) * voice.redline) { gear--; shifts++; }
  }
  let rpm = rpmIn(voice, speeds, gear, v);
  if (gear === 0) rpm = Math.max(rpm, voice.idle + throttle * 0.38 * (voice.redline - voice.idle));
  rpm = Math.min(rpm, voice.redline);
  cut = Math.max(0, cut - dt);
  return { box: { gear, cut, shifts }, rpm, cut: cut > 0 };
}

/* A small seeded random, so the engine's cycle is the same every time. */
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/* THE ENGINE'S CYCLE: `cycles` turns of the engine's two-revolution cycle at REF_RPM, as samples, a loop with no seam (each pulse that runs past the end wraps to the start). Each cylinder's firing is a short
   ringing pulse with a thump under it and grit in it; a little jitter cycle to cycle keeps it from buzzing. Softened twice by a one-pole filter so that played up to seven times faster it stays under the Nyquist limit. */
export function engineCycle(voice, sampleRate, cycles = 8, seed = 7) {
  const rnd = mulberry(seed), Lc = Math.round((sampleRate * 120) / REF_RPM), N = Lc * cycles, out = new Float32Array(N);
  const Ti = Lc / voice.cyl, fire = (REF_RPM / 120) * voice.cyl, fRing = fire * voice.ring, tau = Ti * voice.decay, span = Math.min(N, Math.round(tau * 6));
  for (let c = 0; c < cycles; c++) {
    for (let i = 0; i < voice.cyl; i++) {
      const t0 = c * Lc + (i + voice.offsets[i] + (rnd() - 0.5) * 0.03) * Ti, amp = voice.amps[i] * (1 + (rnd() - 0.5) * 0.12);
      const start = Math.floor(t0), frac = t0 - start;
      for (let k = 0; k < span; k++) {
        const n = k - frac, env = Math.exp(-n / tau), x = n / sampleRate;
        const s = Math.sin(2 * Math.PI * fRing * x) * 0.7 + Math.sin(Math.PI * Math.min(1, n / (tau * 1.5))) * 0.55 * Math.exp(-n / (tau * 1.5)) + voice.grit * (rnd() * 2 - 1);
        out[(start + k) % N] += amp * env * s;
      }
    }
  }
  /* soften (two one-pole passes, about 3 kHz) and take out the DC, then normalise */
  const a = Math.exp((-2 * Math.PI * 3000) / sampleRate);
  for (let pass = 0; pass < 2; pass++) { let y = out[N - 1]; for (let k = 0; k < N; k++) { y = (1 - a) * out[k] + a * y; out[k] = y; } }
  let mean = 0; for (let k = 0; k < N; k++) mean += out[k]; mean /= N;
  let peak = 1e-9; for (let k = 0; k < N; k++) { out[k] -= mean; peak = Math.max(peak, Math.abs(out[k])); }
  for (let k = 0; k < N; k++) out[k] *= 0.9 / peak;
  return out;
}

/* THE SOUND BUTTON (Jay's mute): on the pause screen, where the PAUSE button stands while the run goes on, so it is one tap from the run and never in the way of the controls; M on a keyboard at any time. */
export const SOUND_BUTTON = Object.freeze({ w: 128, h: 44 });
export const soundRect = (size) => ({ kind: "sound", x: size.w - PAUSE_BUTTON.margin - SOUND_BUTTON.w, y: PAUSE_BUTTON.y, w: SOUND_BUTTON.w, h: SOUND_BUTTON.h });
export const soundLabel = (muted) => (muted ? "SOUND OFF" : "SOUND ON");
export const MUTE_KEY = "yourturn.sound.muted";
