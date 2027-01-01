/* =====================================================================
   THE MAKES' OWN SOUND (Jay, 16 December: "one thing that I want is for each car brand to have a signature sound", and "Start the test build" on the plan: each make's engine and horn built in code, the Economy cars first).
   Pure data and arithmetic, no Web Audio and no React: audio.js plays what this file describes, and a check reads it here where Node has no AudioContext.

   (Jay, 22 December: the three makes became three regions, cars.js REGIONS.)
   EACH CAR ITS OWN ENGINE (Jay, 27 December: "Match engine sounds next"): once the garage could be seen into, a region's one voice was the wrong engine on eighteen of the twenty-four cars (a four in the Gust's V8, a turbo
   six in the Gavia's V12). Now a car sounds as the engine it has: ENGINES below, by the engine chassis.js gives it, with a turbo or a blower only where it has one. A region keeps its horn, its gearbox and the feel of its
   shifts (VOICES), a class its layers (TIER_SOUND). The two voices the right cars already had, America's V8 and Asia's four, are kept as Jay passed them on 17 December. The history of the makes' voices:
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
import { CHASSIS, MOTORS, PAIR } from "./chassis.js";

/* The tiers that make a sound (17 December, Jay: "Use the plan" on the sound plan by tier: every tier now, each make's engine growing one layer a tier; the rig stays silent). */
export const VOICED_TIERS = Object.freeze(["economy", "sedan", "tuner", "sports", "hyper"]);
/* The reference revs the engine's cycle is drawn at (audio.js plays it faster or slower by revs / REF_RPM). */
export const REF_RPM = 1200;

/* THE THREE REGIONS: what a car's region gives its sound whatever its engine. `gears` and `firstKmh` the virtual gearbox: the speed at the redline in first, for a car whose top is `topKmh` (it grows with the car's own top);
   `shift` how it changes; `horn` its horn: the tones sounded together, the wave, the filter and the toots (start and length, s). */
export const VOICES = Object.freeze({
  speed: Object.freeze({
    region: "America", gears: 5, firstKmh: 58, topKmh: 170,
    shift: { cut: 0.2, drop: 0.07, blip: 0.14 },   // a lazy manual: a long lift, the revs sag slowly
    horn: { tones: [262, 330], wave: "sawtooth", lp: 1900, gain: 0.16, toots: [[0, 0.55]] },
  }),
  braking: Object.freeze({
    region: "Europe", gears: 6, firstKmh: 50, topKmh: 140,
    shift: { cut: 0.07, drop: 0.03, blip: 0.1 },   // quick and smooth
    horn: { tones: [435, 548], wave: "square", lp: 2600, gain: 0.11, toots: [[0, 0.45]] },
  }),
  handling: Object.freeze({
    region: "Asia", gears: 5, firstKmh: 52, topKmh: 140,
    shift: { cut: 0.11, drop: 0.035, blip: 0.1 },   // snappy
    horn: { tones: [588], wave: "square", lp: 3200, gain: 0.12, toots: [[0, 0.11], [0.17, 0.2]] },
  }),
});

/* THE ENGINES. `motor` the type it is (chassis.js MOTORS); `cyl` cylinders firing once each two turns; `amps`, `offsets` and `tints` the strength, the timing (a share of the firing interval) and the pitch of each firing in a
   cycle, in firing order: this is what tells one engine from another. A bank of a V or a flat engine is heard through its own pipe, one nearer than the other, so an order that fires a bank twice running gives a burble and
   one that takes turns gives a hum [D: each type's own firing order; how far apart the banks are is invented]. `jitter` how much one firing differs from the next. `ring` the pitch of a pulse as a multiple of the firing rate
   and `decay` its length as a share of the firing interval; `grit` the noise in a pulse; `drive` the distortion before the filter, at no load and at full; `lp` the filter's opening (Hz) at rest, and what load and revs
   add; `boom` how much it booms (0 to 1) and at what pitch, Hz (THE BOOM below); `level` the loudness at no load and what load and revs add; `roar`, `scream` and `cam` a signature band; `pops` its bangs on a lift. [invented, for Jay: his ear rules], the levels trimmed so that no engine is louder on a phone
   than another of its class by more than its class is (tools/lib/phone-ear.mjs). */
/* THE BOOM (Jay, 28 December, on the first test build of the engines: "Sounds need to be more \"boom\"-y"). What is felt under an exhaust: `low` the pipe's own low note, a hump at the engine's `boom` pitch; `mid` its next note up,
   the lowest a phone's speaker gives; `sub` the engine's bass alone, clipped hard, so that its overtones are heard where the bass itself cannot be (the ear hears the missing low note in them); `under` a growl an octave or two
   under the firing (`under` times slower) that comes in with the revs and the throttle, where the firing itself has climbed out of the bass; `soft` how much of the top is taken off, and `level` what the rest is turned down by to
   make room; and `thump` the low knock under each bang on a lift or an upshift. The bigger and lumpier the engine the more it has. [invented, for Jay's ear] */
export const chestOf = ([much, hz], cyl) => Object.freeze({ low: { hz, q: 0.8, db: 3 + 7 * much }, mid: { hz: Math.round(hz * 2.7), q: 1, db: 2 + 6 * much }, sub: { hz: Math.round(hz * 1.7), drive: 6, top: Math.round(hz * 5), gain: 0.55 * much },
  under: { by: cyl > 8 ? 4 : 2, top: Math.round(hz * 5), gain: 0.3 + 0.75 * much }, soft: 1 - 0.25 * much, level: 0.75, thump: { hz: Math.round(hz * 2.4), dur: 0.12 + 0.1 * much, gain: 1.6 * much } });
/* Off the end of the engine, before the speaker: untouched to KNEE, then rounded off, so nothing leaves it over full scale and a loud exhaust or a deep engine is not squashed on the way up. */
const KNEE = 0.6;
export const ceiling = (x) => { const a = Math.abs(x); return a <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE))); };
/* How much of the growl is heard at `u` of the rev range and `load`. */
export const underAt = (chest, u, load) => chest.under.gain * (0.25 + 0.75 * load) * Math.max(0, Math.min(1, (u - 0.12) / 0.5));
const alt = (n, near, far, at = 0) => ({ amps: Array.from({ length: n }, (_, i) => (i % 2 ? far : near)), offsets: Array.from({ length: n }, (_, i) => (i % 2 ? at : 0)) });   // banks that take turns
const even = (n) => alt(n, 1, 1);
const crackle = { hz: 1100, q: 0.9, dur: 0.05, rate: 9, len: 0.9, gain: 0.1, bark: 0.25 };
export const ENGINES = Object.freeze(Object.fromEntries(Object.entries({
  /* a cross-plane V8: deep and lumpy at low revs, a roar at the top (17 December's, Jay: "Brand sounds are good") */
  v8: { motor: "v8", engine: "V8", cyl: 8, idle: 720, redline: 6200,
    amps: [1.0, 0.42, 0.86, 0.55, 0.97, 0.38, 0.8, 0.6], offsets: [0, 0.09, -0.05, 0.11, 0, -0.08, 0.06, -0.1],
    boom: [1, 92], ring: 1.6, decay: 0.42, grit: 0.28, drive: [1.6, 3.4], lp: [420, 900, 1700], level: [0.102, 0.093, 0.065],
    roar: { hz: 620, q: 1.1, gain: 0.4 },
    pops: { hz: 240, q: 1.4, dur: 0.11, rate: 5, len: 1.2, gain: 0.2, bark: 1 } },   // low bangs on the overrun, one on a hard upshift
  /* a flat-plane V8: its banks take turns, so it has none of the burble; two fours an octave up, hard and high */
  v8flat: { motor: "v8", engine: "flat-plane V8", cyl: 8, idle: 950, redline: 6700, ...alt(8, 1, 0.8, 0.03),
    boom: [0.8, 125], ring: 2.1, decay: 0.3, grit: 0.3, drive: [1.8, 3.8], lp: [700, 1100, 2600], level: [0.08, 0.064, 0.056],
    scream: { hz: 1700, from: 0.55, gain: 0.35 } },
  /* a V10 that fires unevenly (its crank is a V8's angle, short of a V10's: 54 and 90 degrees by turns): two fives out of step, a flat hard-edged bark */
  v10: { motor: "v10", engine: "V10", cyl: 10, idle: 740, redline: 5600, ...alt(10, 1, 0.62, -0.25),
    boom: [1, 98], ring: 1.7, decay: 0.4, grit: 0.34, drive: [1.7, 3.6], lp: [480, 1000, 1900], level: [0.09, 0.081, 0.063],
    roar: { hz: 760, q: 1.0, gain: 0.45 },
    pops: { hz: 280, q: 1.3, dur: 0.1, rate: 6, len: 1.2, gain: 0.19, bark: 1 } },
  /* a V12: twelve even pulses a cycle, so smooth that it sings, an octave over a six */
  v12: { motor: "v12", engine: "V12", cyl: 12, idle: 900, redline: 7000, ...alt(12, 1, 0.94), jitter: 0.06,
    boom: [0.7, 135], ring: 2.0, decay: 0.34, grit: 0.2, drive: [1.3, 3.0], lp: [800, 1300, 3400], level: [0.059, 0.053, 0.053],
    scream: { hz: 1900, from: 0.5, gain: 0.5 },
    pops: { hz: 950, q: 0.9, dur: 0.045, rate: 12, len: 1.0, gain: 0.12, bark: 0.4 } },
  /* a turbo V6: a bank at a time, low revs and a throaty growl under the whistle */
  v6t: { motor: "v6", engine: "turbo V6", cyl: 6, idle: 760, redline: 5600, ...alt(6, 1, 0.6, 0.06),
    boom: [0.85, 108], ring: 1.8, decay: 0.4, grit: 0.26, drive: [1.5, 3.0], lp: [520, 1000, 2000], level: [0.1, 0.082, 0.064],
    roar: { hz: 520, q: 1.1, gain: 0.3 } },
  /* a high-revving V6 with a second cam: a hoarse, hollow howl */
  v6: { motor: "v6", engine: "V6", cyl: 6, idle: 850, redline: 7000, ...alt(6, 1, 0.78, 0.03),
    boom: [0.65, 140], ring: 2.9, decay: 0.3, grit: 0.32, drive: [1.7, 3.8], lp: [750, 1100, 2900], level: [0.085, 0.076, 0.076],
    scream: { hz: 1800, from: 0.58, gain: 0.45 }, cam: { at: 0.6, lp: 1200, gain: 0.16 },
    pops: { ...crackle, hz: 1000, gain: 0.12 } },
  /* a turbo straight six, even and deep (17 December's, a little rougher: it is a tuner's engine here) */
  i6t: { motor: "i6", engine: "turbo six", cyl: 6, idle: 780, redline: 6800, ...even(6),
    boom: [0.85, 110], ring: 2.4, decay: 0.3, grit: 0.12, drive: [1.2, 2.4], lp: [520, 750, 1500], level: [0.099, 0.079, 0.07] },
  /* a flat six, cooled by air: even, dry and metallic, a rasp that hardens as it climbs */
  f6: { motor: "f6", engine: "flat six", cyl: 6, idle: 880, redline: 6600, ...alt(6, 1, 0.72, 0.05), jitter: 0.2,
    boom: [0.7, 130], ring: 3.4, decay: 0.26, grit: 0.55, drive: [2.0, 4.2], lp: [800, 1100, 2700], level: [0.085, 0.076, 0.076],
    scream: { hz: 1500, from: 0.45, gain: 0.35 },
    pops: { ...crackle, hz: 800, dur: 0.06, gain: 0.13, bark: 0.4 } },
  /* a turbo five: five cannot pair off, and the end cylinders' runners are longer, so the note warbles */
  i5t: { motor: "i5", engine: "turbo five", cyl: 5, idle: 820, redline: 6800, amps: [1, 0.72, 0.9, 0.98, 0.5], offsets: [0, 0.07, 0, -0.06, 0.12], tints: [1, 1.12, 1.04, 0.96, 1.18],
    boom: [0.8, 115], ring: 2.7, decay: 0.34, grit: 0.24, drive: [1.6, 3.2], lp: [600, 900, 2000], level: [0.099, 0.079, 0.069] },
  /* a high-revving four with a second cam, raspy, that screams near its redline (17 December's) */
  i4: { motor: "i4", engine: "four", cyl: 4, idle: 950, redline: 8800, amps: [1, 0.94, 1, 0.94], offsets: [0, 0.02, 0, -0.02],
    boom: [0.6, 150], ring: 3.6, decay: 0.24, grit: 0.45, drive: [2.2, 4.5], lp: [900, 1200, 3200], level: [0.085, 0.08, 0.08],
    scream: { hz: 2100, from: 0.62, gain: 0.5 },
    cam: { at: 0.6, lp: 1400, gain: 0.18 },   // the second cam profile: above this share of the rev range the note hardens at once
    pops: { hz: 1500, q: 0.9, dur: 0.04, rate: 11, len: 0.9, gain: 0.12, bark: 0.25 } },   // sharp, fast crackles on the overrun
  /* an everyday eight-valve four: gruff and willing */
  i4eight: { motor: "i4", engine: "eight-valve four", cyl: 4, idle: 850, redline: 6500, amps: [1, 0.9, 0.97, 0.88], offsets: [0, 0.03, 0, -0.02],
    boom: [0.7, 125], ring: 2.4, decay: 0.34, grit: 0.26, drive: [1.6, 3.2], lp: [640, 1000, 2000], level: [0.099, 0.089, 0.069],
    pops: { ...crackle, hz: 700, gain: 0.09 } },
  /* a racing sixteen-valve four on a throttle each: a hard, honking induction note */
  i4race: { motor: "i4", engine: "sixteen-valve four", cyl: 4, idle: 940, redline: 7100, amps: [1, 0.84, 0.98, 0.82], offsets: [0, 0.03, 0, -0.03],
    boom: [0.65, 135], ring: 3.0, decay: 0.36, grit: 0.3, drive: [2.0, 4.2], lp: [760, 1100, 2500], level: [0.09, 0.08, 0.08],
    roar: { hz: 980, q: 1.2, gain: 0.5 },
    pops: { ...crackle, gain: 0.12 } },
  /* a turbo four for rallying: blunt and hard, the turbo over it */
  i4t: { motor: "i4", engine: "turbo four", cyl: 4, idle: 860, redline: 7200, amps: [1, 0.92, 1, 0.92], offsets: [0, 0.01, 0, -0.01],
    boom: [0.85, 115], ring: 2.5, decay: 0.32, grit: 0.26, drive: [1.8, 3.6], lp: [560, 900, 1900], level: [0.097, 0.078, 0.068] },
  /* a turbo flat four with headers of unequal length: each bank fires twice running and the far one comes late, the off-beat rumble. An equal-length header evens it out (`evens`, exhaust.js) */
  f4t: { motor: "f4", engine: "turbo flat four", cyl: 4, idle: 800, redline: 7200, amps: [1, 0.92, 0.5, 0.58], offsets: [0, 0.02, 0.24, 0.2], tints: [1, 1, 0.84, 0.84],
    boom: [1, 100], ring: 2.8, decay: 0.42, grit: 0.28, drive: [1.8, 3.6], lp: [540, 950, 2100], level: [0.099, 0.084, 0.065], evens: "header-41" },
  /* a turbo rotary of two rotors: one firing a rotor each turn of the shaft, so it beats as a four does, but each is a short buzz with no thump, and no two are alike: brap at idle, a chainsaw at the top */
  r2t: { motor: "r2", engine: "turbo rotary", cyl: 4, idle: 900, redline: 7800, amps: [1, 0.86, 0.96, 0.9], offsets: [0, 0.02, 0, -0.03], jitter: 0.7,
    boom: [0.6, 140], ring: 5.6, decay: 0.3, grit: 0.5, drive: [2.6, 5.2], lp: [950, 1300, 3300], level: [0.066, 0.057, 0.057],
    scream: { hz: 2000, from: 0.4, gain: 0.35 },
    pops: { hz: 520, q: 1.0, dur: 0.08, rate: 8, len: 1.3, gain: 0.17, bark: 1 } },   // flames and bangs
}).map(([k, E]) => [k, Object.freeze({ id: k, ...E })])));
/* WHICH A CAR HAS: its type is chassis.js's; where a type has several characters, this says which. */
export const CAR_ENGINE = Object.freeze({
  hatch: "v8", fastback: "v6t", stingray: "v8", wingedhatch: "v8", cobra: "v8", hellcat: "v8", gt: "v10", longtail: "v8",
  wagon: "i4eight", estate: "i4race", quattro: "i5t", bigbrake: "i4race", midengine: "f6", countach: "v12", airbrake: "v8flat", mclarenf1: "v12",
  citycar: "i4", miata: "i4", sportsedan: "i4t", widebody: "f4t", rx7: "r2t", roadster: "i6t", supra: "i6t", aero: "v6",
});
/* WHAT FEEDS IT. The turbo's whistle, its rush of air, how fast it spools and the hiss as it lets go; the blower's whine, Hz per rpm: about 1.4 kHz at the redline (17 December, Jay: "too high pitched at full throttle"). */
export const TURBO = Object.freeze({ whistleLo: 1100, whistleHi: 2400, whistle: 0.035, whoosh: 0.04, spool: 0.7, unspool: 0.35, hiss: 0.13, shiftHiss: 0.07 });
export const BLOWER = Object.freeze({ ratio: 0.22, gain: 0.02 });
/* A car's air: what chassis.js gives it from the factory, and else the Turbo kit or Supercharger fitted to it (parts.js, the engine's second grade and up; the same rule as the model's, tools/blender/hero_cars.py bay): null, "single", "twin" or "blower".
   A turbo kit on two banks is two turbos (hero_engines.py); under the hood they are drawn by this rule (three/enginebay.js). The Peregrine's two hang on one side (chassis.js PAIR). */
export function airOf(car) {
  const c = CHASSIS[car?.id]; if (!c) return null;
  if (c.air) return PAIR.includes(car.id) ? "twin" : c.air;
  if (!((car.ups?.engine ?? 0) >= 2)) return null;
  return car.engine === "big" ? "blower" : MOTORS[c.motor].kind === "inline" ? "single" : "twin";
}

/* THE TIERS (17 December, Jay: "Use the plan"), now a car's hidden class: its engine keeps its own character, and each class adds one layer over the one below it [invented, for Jay]:
   - ECONOMY: a stock car, the voices above as they are: a soft exhaust, a faint whine, relaxed shifts.
   - GT (the tier id "sedan"): a fuller, louder exhaust, the induction clearly heard, quicker shifts.
   - TUNER: the aftermarket: the turbo flutters on a lift (a chatter of the blow-off), bigger pops, short sharp shifts.
   - SPORTS: higher revs and a sharper note, one more gear, a bang on every hard upshift.
   - HYPER: the loudest and highest-revving, near-instant shifts. (Until 27 December it also had an electric motor's whine, and Sports up a second turbo; no car here has that motor, and now a car has the turbos it has.)
   `loud` scales the engine's level, `bright` its filter, `rev` the redline, `gears` adds gears, `shift` scales the shift's lift (the drop and the blip less), `induct` the whine, whistle and air, `pops` the pops' loudness
   (their rate by its square root); the signature band (roar, scream, cam) grows 12% a tier. The whine and whistle keep their pitch ceilings at every tier (Jay: "too high pitched at full throttle"). */
export const TIER_SOUND = Object.freeze([
  Object.freeze({ id: "economy", loud: 1, bright: 1, rev: 1, gears: 0, shift: 1, induct: 1, pops: 1 }),
  Object.freeze({ id: "sedan", loud: 1.1, bright: 1.12, rev: 1.03, gears: 0, shift: 0.8, induct: 1.7, pops: 1.25 }),
  Object.freeze({ id: "tuner", loud: 1.18, bright: 1.25, rev: 1.07, gears: 0, shift: 0.6, induct: 2.1, pops: 1.7, flutter: true }),
  Object.freeze({ id: "sports", loud: 1.26, bright: 1.4, rev: 1.12, gears: 1, shift: 0.45, induct: 2.4, pops: 2, flutter: true, upBang: true }),
  Object.freeze({ id: "hyper", loud: 1.34, bright: 1.55, rev: 1.18, gears: 1, shift: 0.3, induct: 2.6, pops: 2.2, flutter: true, upBang: true }),
]);
/* The bang from Sports up of an engine that has no pops of its own (a turbo's): a short, mid-pitched thud on a hard upshift and a few on a lift. */
const SIX_BANG = Object.freeze({ hz: 420, q: 1.2, dur: 0.07, rate: 3, len: 0.6, gain: 0.1, bark: 1 });
/* An engine's voice in a region, at a class, for a car whose top is `topKmh`, fed by `air` (airOf); `kit` true when that air was fitted by the player: an aftermarket turbo flutters on any car. */
export function carVoice(region, engine, tier, topKmh, air = null, kit = false) {
  const R = VOICES[region], E = ENGINES[engine], L = TIER_SOUND[tier];
  if (!R || !E || !L) return null;
  const C = chestOf(E.boom, E.cyl);
  const grow = 1 + 0.12 * tier, band = (b) => b && Object.freeze({ ...b, gain: b.gain * grow }), T = air === "single" || air === "twin" ? TURBO : null;
  const pops = E.pops ? { ...E.pops, gain: Math.min(0.4, E.pops.gain * L.pops), rate: E.pops.rate * Math.sqrt(L.pops), bark: L.upBang ? 1 : E.pops.bark } : L.upBang ? { ...SIX_BANG, gain: SIX_BANG.gain * L.pops / 2 } : null;
  const { topKmh: its, ...own } = R;
  return Object.freeze({
    ...own, ...E, tier: L.id, loop: engine, air, boom: null, chest: C,
    redline: Math.round(E.redline * L.rev), gears: R.gears + L.gears,
    firstKmh: R.firstKmh * ((topKmh ?? its) / its) * (L.gears ? 0.9 : 1),
    lp: E.lp.map((x, i) => Math.round(x * L.bright * C.soft * (i === 2 ? C.soft : 1))), level: E.level.map((x) => x * L.loud * C.level),
    shift: Object.freeze({ cut: R.shift.cut * L.shift, drop: R.shift.drop * Math.max(L.shift, 0.5), blip: R.shift.blip * Math.max(L.shift, 0.6) }),
    roar: band(E.roar), scream: band(E.scream), cam: band(E.cam),
    pops: pops && Object.freeze(pops),
    supercharger: air === "blower" ? Object.freeze({ ...BLOWER, gain: BLOWER.gain * L.induct }) : null,
    turbo: T && Object.freeze({ ...T, whistle: T.whistle * L.induct, whoosh: T.whoosh * L.induct, hiss: Math.min(0.3, T.hiss * Math.sqrt(L.induct)), shiftHiss: Math.min(0.2, T.shiftHiss * Math.sqrt(L.induct)),
      spool: T.spool * (air === "twin" ? 0.7 : 1), flutter: !!L.flutter || kit, twin: air === "twin" }),
  });
}
/* The voice of a car of cars.js, or null where it has none (the rig). One per car and what is fitted to it, made once. */
const voices = new Map();
export function voiceOf(car) {
  if (!car || car.rig || !VOICED_TIERS.includes(car.tierId) || !CAR_ENGINE[car.id]) return null;
  const air = airOf(car), kit = !!air && !CHASSIS[car.id].air, own = `${car.id}${kit ? `+${air}` : ""}`;
  if (!voices.has(own)) voices.set(own, carVoice(car.voice, CAR_ENGINE[car.id], VOICED_TIERS.indexOf(car.tierId), car.topKmh, air, kit));
  /* through the exhaust it has (exhaust.js): `car.exhaust` the system it drives on, `car.pipes` what is up on it in the garage, which may be missing a section */
  const on = car.pipes ?? car.exhaust, note = noteOf(on, car.id);
  if (!note) return voices.get(own);
  const key = `${own}:${note.key}`;
  if (!voices.has(key)) voices.set(key, throughPipe(evened(voices.get(own), on), note));
  return voices.get(key);
}
/* An engine whose beat is its header's (the flat four's), on the header that evens it. */
function evened(voice, on) {
  if (!voice.evens || on?.header !== voice.evens) return voice;
  const flat = (x) => voice.amps.map(() => x);
  return Object.freeze({ ...voice, amps: flat(1), offsets: flat(0), tints: flat(1), loop: `${voice.loop} even` });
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
      const t0 = c * Lc + (i + voice.offsets[i] + (rnd() - 0.5) * 0.03) * Ti, amp = voice.amps[i] * (1 + (rnd() - 0.5) * (voice.jitter ?? 0.12)), ring = fRing * (voice.tints?.[i] ?? 1);
      const start = Math.floor(t0), frac = t0 - start;
      for (let k = 0; k < span; k++) {
        const n = k - frac, env = Math.exp(-n / tau), x = n / sampleRate;
        const s = Math.sin(2 * Math.PI * ring * x) * 0.7 + Math.sin(Math.PI * Math.min(1, n / (tau * 1.5))) * 0.55 * Math.exp(-n / (tau * 1.5)) + voice.grit * (rnd() * 2 - 1);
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
   `load` the throttle heard (nothing through the lift, a stab on the blip), `boost` the turbo's, `cam` a second cam, and `events` the one-shots this step: { kind: "up" | "down" | "pop" | "hiss", size, flutter }. */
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
  return { rpm: e.aud, load: e.load, gear: e.box.gear, boost: e.boost, cam: e.cam, u, events: ev };
}

/* A POLICE CAR'S SIREN (game/police.js sirens; audio.js plays it): from its lights coming on until it stops. `d` m off: GAIN close by, falling with distance from NEAR and gone by FAR; dulled from CLEAR Hz to DULL the farther it is; a wail
   of WAIL s, and a YELP of so many a second within YELP_M m. Null where none can be heard. [invented, for Jay] */
export const SIREN = Object.freeze({ LO: 620, HI: 1480, GAIN: 0.085, NEAR: 40, FAR: 420, CLEAR: 3800, DULL: 700, WAIL: 4.2, YELP: 2.9, YELP_M: 45 });
export function sirenOf(d) {
  if (d == null || !(d < SIREN.FAR)) return null;
  const k = 1 - d / SIREN.FAR;
  return { gain: SIREN.GAIN * Math.min(1, SIREN.NEAR / Math.max(SIREN.NEAR, d)) * Math.min(1, k * 4), lp: SIREN.DULL + (SIREN.CLEAR - SIREN.DULL) * k * k, rate: d < SIREN.YELP_M ? SIREN.YELP : 1 / SIREN.WAIL };
}
/* THE RADAR'S BEEP [invented, for Jay]: `view` police.js radarView's answer; { every: s between beeps, hz, gain } while it has something on the player, quicker the nearer it is to a lock, and higher and quicker still once it has one. */
export const BEEP = Object.freeze({ SLOW: 0.42, QUICK: 0.16, LOCKED: 0.1, HZ: 1240, LOCK_HZ: 1760, GAIN: 0.05, S: 0.05 });
export const radarBeep = (view) => (!view || !(view.locked || view.read > 0) ? null : view.locked ? { every: BEEP.LOCKED, hz: BEEP.LOCK_HZ, gain: BEEP.GAIN } : { every: BEEP.SLOW + (BEEP.QUICK - BEEP.SLOW) * view.read, hz: BEEP.HZ, gain: BEEP.GAIN });
