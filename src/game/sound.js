/* =====================================================================
   THE MAKES' OWN SOUND (Jay, 16 December: "one thing that I want is for each car brand to have a signature sound", and "Start the test build" on the plan: each make's engine and horn built in code, the Economy cars first).
   Pure data and arithmetic, no Web Audio and no React: audio.js plays what this file describes, and a check reads it here where Node has no AudioContext.

   (Jay, 22 December: the three makes became three regions, cars.js REGIONS; each voice is now its region's, America's the speed cars', Europe's the braking cars', Asia's the handling cars'.)
   ONE VOICE A MAKE (now a region, cars.js REGIONS), carried by the make's cars so that it can grow from Economy to Hyper later; every tier is voiced, each adding a layer (TIER_SOUND below); the voices here are the Economy's:
   - HARTWELL (speed): a cross-plane V8, deep and lumpy at low revs (its eight pulses uneven in strength and spacing, so the engine's cycle itself is heard), opening into a roar at the top.
   - AURENHEIM (braking): a turbo straight six, even and muffled, with the turbo's whistle building as boost rises and a hiss of the blow-off valve when the throttle is let go under boost.
   - RHENWERK (handling): a high-revving four, raspy, that screams near its redline.
   Art is built in code (GAME.md): no recordings. Every number here is [invented, for Jay] unless marked otherwise; they are tuned by ear and Jay's ear rules.

   SECOND PASS (Jay, 17 December: "we are missing a lot of sound that bring character to each vehicle. Exhaust sounds, turbo spool/supercharger whine and gear shifts for example would make changing speeds sound alive,
   instead of the car staying in one gear the whole time and droning on"): each shift is heard (the throttle cut and the revs falling on an upshift, a blip on a downshift, a kickdown when the throttle is floored),
   the exhaust pops and crackles on a lift and a hard upshift, Hartwell's supercharger whines with the revs, Aurenheim's turbo spools louder and hisses on the shift, and Rhenwerk's cam comes on near the top.
   engineStep below is that behaviour as arithmetic: what the speaker hears and when (audio.js turns its events into sound).

   THE ENGINE'S PITCH comes from a gearbox that exists only for the sound: the sim has no gears (sim/player.js), so the revs are DERIVED from the car's own speed and a virtual set of ratios spanning
   the car's own top speed (cars.js `top`), and the load from the throttle the player holds (the slider's throttle half). Nothing here feeds back into the drive.
   ===================================================================== */
import { NEUTRAL } from "../sim/player.js";
import { PAUSE_BUTTON } from "./pause.js";
import { noteOf, throughPipe } from "./exhaust.js";

/* The tiers that make a sound (17 December, Jay: "Use the plan" on the sound plan by tier: every tier now, each make's engine growing one layer a tier; the rig stays silent). */
export const VOICED_TIERS = Object.freeze(["economy", "sedan", "tuner", "sports", "hyper"]);
/* The reference revs the engine's cycle is drawn at (audio.js plays it faster or slower by revs / REF_RPM). */
export const REF_RPM = 1200;

/* THE THREE VOICES. `cyl` cylinders firing once each two turns; `amps` and `offsets` the strength and the timing (a share of the firing interval) of each firing in a cycle, the V8's uneven for the lumpy idle;
   `ring` the pitch of a pulse as a multiple of the firing rate and `decay` its length as a share of the firing interval; `grit` the noise in a pulse; `drive` the distortion before the filter, at no load and at full;
   `lp` the filter's opening (Hz) at rest, and what load and revs add; `level` the loudness at no load and what load and revs add. `gears` and `firstKmh` the virtual gearbox: the speed at the redline in first.
   `roar`, `turbo`, `scream` are each make's signature extra. `horn` its horn: the tones sounded together, the wave, the filter and the toots (start and length, s). */
export const VOICES = Object.freeze({
  speed: Object.freeze({
    region: "America", engine: "V8", cyl: 8, idle: 720, redline: 6200, gears: 5, firstKmh: 58,
    amps: [1.0, 0.42, 0.86, 0.55, 0.97, 0.38, 0.8, 0.6], offsets: [0, 0.09, -0.05, 0.11, 0, -0.08, 0.06, -0.1],
    ring: 1.6, decay: 0.42, grit: 0.28, drive: [1.6, 3.4], lp: [420, 900, 1700], level: [0.11, 0.1, 0.07],
    roar: { hz: 620, q: 1.1, gain: 0.4 },
    shift: { cut: 0.2, drop: 0.07, blip: 0.14 },   // a lazy manual: a long lift, the revs sag slowly
    pops: { hz: 240, q: 1.4, dur: 0.11, rate: 5, len: 1.2, gain: 0.2, bark: 1 },   // low bangs on the overrun, one on a hard upshift (toned down for the Economy, 17 December)
    supercharger: { ratio: 0.22, gain: 0.02 },   // the blower's whine, Hz per rpm: about 1.4 kHz at the redline (17 December, Jay: "too high pitched at full throttle")
    horn: { tones: [262, 330], wave: "sawtooth", lp: 1900, gain: 0.16, toots: [[0, 0.55]] },
  }),
  braking: Object.freeze({
    region: "Europe", engine: "turbo six", cyl: 6, idle: 780, redline: 6800, gears: 6, firstKmh: 50,
    amps: [1, 1, 1, 1, 1, 1], offsets: [0, 0, 0, 0, 0, 0],
    ring: 2.4, decay: 0.3, grit: 0.06, drive: [1.1, 1.8], lp: [520, 700, 1300], level: [0.1, 0.08, 0.07],
    turbo: { whistleLo: 1100, whistleHi: 2400, whistle: 0.035, whoosh: 0.04, spool: 0.7, unspool: 0.35, hiss: 0.13, shiftHiss: 0.07 },
    shift: { cut: 0.07, drop: 0.03, blip: 0.1 },   // quick and smooth, a hiss of the blow-off valve on each shift under boost
    horn: { tones: [435, 548], wave: "square", lp: 2600, gain: 0.11, toots: [[0, 0.45]] },
  }),
  handling: Object.freeze({
    region: "Asia", engine: "four", cyl: 4, idle: 950, redline: 8800, gears: 5, firstKmh: 52,
    amps: [1, 0.94, 1, 0.94], offsets: [0, 0.02, 0, -0.02],
    ring: 3.6, decay: 0.24, grit: 0.45, drive: [2.2, 4.5], lp: [900, 1200, 3200], level: [0.085, 0.08, 0.08],
    scream: { hz: 2100, from: 0.62, gain: 0.5 },
    cam: { at: 0.6, lp: 1400, gain: 0.18 },   // the second cam profile: above this share of the rev range the note hardens at once
    shift: { cut: 0.11, drop: 0.035, blip: 0.1 },   // snappy, with a crackle on a hard upshift
    pops: { hz: 1500, q: 0.9, dur: 0.04, rate: 11, len: 0.9, gain: 0.12, bark: 0.25 },   // sharp, fast crackles on the overrun (toned down for the Economy)
    horn: { tones: [588], wave: "square", lp: 3200, gain: 0.12, toots: [[0, 0.11], [0.17, 0.2]] },
  }),
});

/* THE TIERS (17 December, Jay: "Use the plan"): each make keeps its own character (its engine as ENGINE_LADDER below sets it by tier), and each tier adds one layer over the one below it [invented, for Jay]:
   - ECONOMY: a stock car, the voices above as they are: a soft exhaust, a faint whine, relaxed shifts.
   - GT (the tier id "sedan"): a fuller, louder exhaust, the induction clearly heard, quicker shifts.
   - TUNER: the aftermarket: the turbo flutters on a lift (a chatter of the blow-off), bigger pops, short sharp shifts.
   - SPORTS: higher revs and a sharper note, one more gear, a bang on every hard upshift (Aurenheim's too), and Aurenheim's turbo goes twin.
   - HYPER: the loudest and highest-revving, near-instant shifts, and a hybrid's electric motor whining under the engine at low speed.
   `loud` scales the engine's level, `bright` its filter, `rev` the redline, `gears` adds gears, `shift` scales the shift's lift (the drop and the blip less), `induct` the whine, whistle and air, `pops` the pops' loudness
   (their rate by its square root); the signature band (roar, scream, cam) grows 12% a tier. The whine and whistle keep their pitch ceilings at every tier (Jay: "too high pitched at full throttle"). */
export const TIER_SOUND = Object.freeze([
  Object.freeze({ id: "economy", loud: 1, bright: 1, rev: 1, gears: 0, shift: 1, induct: 1, pops: 1 }),
  Object.freeze({ id: "sedan", loud: 1.1, bright: 1.12, rev: 1.03, gears: 0, shift: 0.8, induct: 1.7, pops: 1.25 }),
  Object.freeze({ id: "tuner", loud: 1.18, bright: 1.25, rev: 1.07, gears: 0, shift: 0.6, induct: 2.1, pops: 1.7, flutter: true }),
  Object.freeze({ id: "sports", loud: 1.26, bright: 1.4, rev: 1.12, gears: 1, shift: 0.45, induct: 2.4, pops: 2, flutter: true, upBang: true, twin: true }),
  Object.freeze({ id: "hyper", loud: 1.34, bright: 1.55, rev: 1.18, gears: 1, shift: 0.3, induct: 2.6, pops: 2.2, flutter: true, upBang: true, twin: true, hybrid: true }),
]);
/* THE ENGINE LADDER (Jay, 17 December, on the car names test: "I hesitate to label the first as a V8 hatch with a top speed of 170kmh ... maybe an inline 4 and 6 for the first two tiers
   until the V8 unlocks later. This would change the sound signature too"): Hartwell starts on an inline four, the GT an inline six, and the V8 arrives at Tuner; Aurenheim's Economy wagon is a turbo four
   for the same reason (a turbo six at 140 km/h), its six from GT up; Rhenwerk is a four throughout. Each make keeps its horn and its signature (the supercharger, the turbo, the cam) on every engine.
   An entry replaces only the engine's own character (cylinders, firing, revs, ring and grit); the tier's layers (TIER_SOUND) go on top as before. `null` is the make's own voice above [invented, for Jay]. */
export const SMALL_ENGINES = Object.freeze({
  i4: Object.freeze({ engine: "inline four", cyl: 4, idle: 800, redline: 6000, amps: [1, 0.96, 1, 0.96], offsets: [0, 0.01, 0, -0.01], ring: 2.0, decay: 0.34, grit: 0.24, drive: [1.4, 2.8], roarScale: 0.35 }),
  i6: Object.freeze({ engine: "inline six", cyl: 6, idle: 760, redline: 6200, amps: [1, 1, 1, 1, 1, 1], offsets: [0, 0, 0, 0, 0, 0], ring: 1.9, decay: 0.34, grit: 0.2, drive: [1.4, 3.0], roarScale: 0.6 }),
  t4: Object.freeze({ engine: "turbo four", cyl: 4, idle: 820, redline: 6500, amps: [1, 0.97, 1, 0.97], offsets: [0, 0.01, 0, -0.01], ring: 2.6, decay: 0.28, grit: 0.08, drive: [1.15, 1.9] }),
});
export const ENGINE_LADDER = Object.freeze({ speed: Object.freeze(["i4", "i6", null, null, null]), braking: Object.freeze(["t4", null, null, null, null]), handling: Object.freeze([null, null, null, null, null]) });
/* A make's engine at a tier, before the tier's layers: its own voice, or the voice with a smaller engine's character in place. */
export function engineAt(lead, tier) {
  const base = VOICES[lead], key = ENGINE_LADDER[lead]?.[tier], E = key && SMALL_ENGINES[key];
  if (!base || !E) return base ?? null;
  const { roarScale, ...own } = E;
  return Object.freeze({ ...base, ...own, roar: base.roar && Object.freeze({ ...base.roar, gain: base.roar.gain * (roarScale ?? 1) }) });
}
/* The Economy car's top (km/h) for each make, so the first gear grows with the car (cars.js ROWS: Hatch 170, Wagon 140, City car 140). */
const ECONOMY_TOP = Object.freeze({ speed: 170, braking: 140, handling: 140 });
/* Aurenheim's bang from Sports up: a short, mid-pitched thud on a hard upshift and a few on a lift (it has no pops below). */
const SIX_BANG = Object.freeze({ hz: 420, q: 1.2, dur: 0.07, rate: 3, len: 0.6, gain: 0.1, bark: 1 });
/* The hybrid's motor: its whine's pitch (Hz at rest, Hz per m/s), its loudness, and the speed (km/h) by which it has faded under the engine. */
const MOTOR = Object.freeze({ hz: 140, perMs: 50, gain: 0.03, fadeKmh: 70 });

/* A make's voice at a tier, for a car whose top is `topKmh`. */
export function tierVoice(lead, tier, topKmh) {
  const base = engineAt(lead, tier), L = TIER_SOUND[tier];
  if (!base || !L) return null;
  const grow = 1 + 0.12 * tier, band = (b) => b && Object.freeze({ ...b, gain: b.gain * grow });
  const pops = base.pops ? { ...base.pops, gain: Math.min(0.4, base.pops.gain * L.pops), rate: base.pops.rate * Math.sqrt(L.pops), bark: L.upBang ? 1 : base.pops.bark } : L.upBang ? { ...SIX_BANG, gain: SIX_BANG.gain * L.pops / 2 } : null;
  const T = base.turbo;
  return Object.freeze({
    ...base, tier: L.id,
    redline: Math.round(base.redline * L.rev), gears: base.gears + L.gears,
    firstKmh: base.firstKmh * ((topKmh ?? ECONOMY_TOP[lead]) / ECONOMY_TOP[lead]) * (L.gears ? 0.9 : 1),
    lp: base.lp.map((x) => Math.round(x * L.bright)), level: base.level.map((x) => x * L.loud),
    shift: Object.freeze({ cut: base.shift.cut * L.shift, drop: base.shift.drop * Math.max(L.shift, 0.5), blip: base.shift.blip * Math.max(L.shift, 0.6) }),
    roar: band(base.roar), scream: band(base.scream), cam: band(base.cam),
    pops: pops && Object.freeze(pops),
    supercharger: base.supercharger && Object.freeze({ ...base.supercharger, gain: base.supercharger.gain * L.induct }),
    turbo: T && Object.freeze({ ...T, whistle: T.whistle * L.induct, whoosh: T.whoosh * L.induct, hiss: Math.min(0.3, T.hiss * Math.sqrt(L.induct)), shiftHiss: Math.min(0.2, T.shiftHiss * Math.sqrt(L.induct)),
      spool: T.spool * (L.twin ? 0.7 : 1), flutter: !!L.flutter, twin: !!L.twin }),
    hybrid: L.hybrid ? MOTOR : null,
  });
}
/* The voice of a car of cars.js, or null where it has none (the rig). One per car, made once. */
const voices = new Map();
export function voiceOf(car) {
  const key = car?.voice ?? car?.lead;   // the region's voice (cars.js REGIONS), at the car's hidden class
  if (!car || car.rig || !VOICED_TIERS.includes(car.tierId) || !VOICES[key]) return null;
  if (!voices.has(car.id)) voices.set(car.id, tierVoice(key, VOICED_TIERS.indexOf(car.tierId), car.topKmh));
  /* through the exhaust it has (exhaust.js): `car.exhaust` the system it drives on, `car.pipes` what is up on it in the garage, which may be missing a section */
  const note = noteOf(car.pipes ?? car.exhaust, car.id);
  if (!note) return voices.get(car.id);
  const key2 = `${car.id}:${note.key}`;
  if (!voices.has(key2)) voices.set(key2, throughPipe(voices.get(car.id), note));
  return voices.get(key2);
}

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
export const downAt = (throttle) => lerp(0.3, 0.7, throttle);   // floored, it kicks down a gear or two (17 December: "instead of the car staying in one gear")
export const SHIFT_CUT = 0.16;   // s the throttle is lifted for an upshift under load
export const newBox = () => ({ gear: 0, cut: 0, shifts: 0 });
/* One step of the gearbox: { box, rpm, cut } where `cut` is true while an upshift lifts the throttle. In first, at a crawl, the clutch slips and the revs rise with the throttle. */
export function boxStep(box, voice, speeds, v, throttle, dt) {
  let { gear, cut, shifts } = box;
  const n = speeds.length;
  if (gear < n - 1 && rpmIn(voice, speeds, gear, v) > upAt(throttle) * voice.redline) { gear++; shifts++; if (throttle > 0.3) cut = SHIFT_CUT; }
  else {
    while (gear > 0 && rpmIn(voice, speeds, gear, v) < downAt(throttle) * voice.redline && rpmIn(voice, speeds, gear - 1, v) < 0.97 * upAt(throttle) * voice.redline) { gear--; shifts++; }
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

/* THE ENGINE AS HEARD (17 December). One step: the gearbox, then what a listener hears of it. `rpm` is the revs heard (they hang through an upshift's lift and then fall to the new gear, flare on a downshift's blip),
   `load` the throttle heard (nothing through the lift, a stab on the blip), `boost` the turbo's, `cam` Rhenwerk's second cam, and `motor` the hybrid's whine ({ hz, level }, or null), and `events` the one-shots this step: { kind: "up" | "down" | "pop" | "hiss", size, flutter }. */
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function newEngine(seed = 11) { return { box: newBox(), aud: null, load: 0, shift: null, boost: 0, highAt: -1e9, clock: 0, over: 0, burst: 0, cam: false, rnd: mulberry(seed) }; }
export function engineStep(e, voice, speeds, v, throttle, dt) {
  const ev = [], S = voice.shift, P = voice.pops, T = voice.turbo, span = voice.redline - voice.idle;
  e.clock += dt;
  const was = e.box.gear, st = boxStep(e.box, voice, speeds, v, throttle, dt), R = st.rpm;
  e.box = st.box;
  if (e.aud == null) e.aud = R;
  if (st.box.gear > was) { const loaded = throttle > 0.3; e.shift = { kind: "up", t: 0, from: e.aud, loaded }; ev.push({ kind: "up", size: loaded ? 1 : 0.3 }); }
  else if (st.box.gear < was) { e.shift = { kind: "down", t: 0 }; ev.push({ kind: "down", size: 1 }); }
  let want = throttle, aim = R, tau = 0.05;
  if (e.shift?.kind === "up") {
    const t = (e.shift.t += dt);
    if (t < S.cut) { want = 0; aim = e.shift.from * (1 - (0.06 * t) / S.cut); tau = 0.02; }   // the lift: the revs hang and begin to sag
    else { tau = S.drop; if (t > S.cut + 5 * S.drop) e.shift = null; }   // the clutch bites: the revs fall to the new gear
    if (t >= S.cut && t - dt < S.cut && e.shift?.loaded) {   // the bark as the throttle comes back
      if (P) { ev.push({ kind: "pop", size: P.bark >= 1 ? 1 : 0.6 }); if (P.bark < 1) e.burst = P.bark; }
      if (T && e.boost > 0.3) { ev.push({ kind: "hiss", size: T.shiftHiss * e.boost, flutter: T.flutter }); e.boost *= 0.6; }
    }
  } else if (e.shift?.kind === "down") {
    const t = (e.shift.t += dt);
    if (t < S.blip) { want = Math.max(want, 0.75); aim = R * 1.08; tau = 0.03; } else e.shift = null;   // the blip that matches the revs
  }
  e.aud += (aim - e.aud) * clamp01(dt / tau);
  if (e.shift?.kind === "up" && want === 0) e.load = 0;   // the ignition cut is instant
  else e.load += (want - e.load) * clamp01(dt / 0.05);
  const u = clamp01((e.aud - voice.idle) / span);
  /* THE LIFT: the throttle shut from a stab at speed */
  const lift = throttle < 0.15 && e.clock - e.highAt < 0.5;
  if (throttle > 0.5) e.highAt = e.clock;
  if (lift) e.highAt = -1e9;
  if (P) {
    if (lift && u > 0.25) e.over = P.len;
    if (throttle > 0.3) e.over = 0;   // back on the throttle, the overrun is over
    const on = e.over > 0 || e.burst > 0;
    e.over = Math.max(0, e.over - dt); e.burst = Math.max(0, e.burst - dt);
    if (on && e.rnd() < P.rate * dt * (0.4 + u)) ev.push({ kind: "pop", size: 0.45 + 0.55 * e.rnd() });
  }
  if (T) {
    const aimB = throttle * clamp01((u - 0.12) / 0.45);
    e.boost += (aimB - e.boost) * clamp01(dt / (aimB > e.boost ? T.spool : T.unspool));
    if (lift && e.boost > 0.35) { ev.push({ kind: "hiss", size: T.hiss * e.boost, flutter: T.flutter }); e.boost *= 0.3; }
  }
  if (voice.cam) e.cam = e.cam ? u > voice.cam.at - 0.05 : u > voice.cam.at;
  /* the hybrid's motor: its whine rises with the road speed and fades under the engine by MOTOR.fadeKmh */
  const H = voice.hybrid, motor = H ? { hz: H.hz + H.perMs * v, level: H.gain * (0.3 + 0.7 * throttle) * clamp01(1 - (v * 3.6) / H.fadeKmh) } : null;
  return { rpm: e.aud, load: e.load, gear: e.box.gear, boost: e.boost, cam: e.cam, u, motor, events: ev };
}
