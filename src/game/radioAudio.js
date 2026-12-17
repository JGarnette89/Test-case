/* =====================================================================
   THE HIGHWAY RADIO ON THE SPEAKER (radio.js decides the lines; this plays them). Every sound is built in code, as the engines are (audio.js): no audio files, nothing added to the download.
   - THE JINGLE: three soft bell tones before each report.
   - THE BED: a slow loop of four chords on soft pads, low under the engine, drawn down further (DUCK) while a report is on.
   - THE VOICE: the device's own text-to-speech (the Web Speech API), where there is one. Android's WebView has none, so the Play build shows the text alone until a text-to-speech
     plugin is added (Jay's plan: "a small add-on that uses the phone's voice", not authorized yet). The line is always on screen (`line(now)`), voice or not.
   The page's one audio context (audio.js), made on the first press. THE SOUND switch (audio.js isMuted) silences the radio too; the radio's own switch and volume are kept through src/storage.js.
   Where there is no Web Audio or no speech (Node, the checks) the matching part is a quiet no-op. All levels and times [invented, for Jay].
   ===================================================================== */
import { audioContext, isMuted } from "./audio.js";
import { readJSON, writeJSON } from "../storage.js";
import { RADIO_KEY, RADIO_DEFAULT } from "./radio.js";

let prefs = { ...RADIO_DEFAULT };
const live = new Set();
readJSON(RADIO_KEY, RADIO_DEFAULT).then((p) => { prefs = { on: p?.on !== false, vol: Number.isFinite(p?.vol) ? Math.max(0, Math.min(1, p.vol)) : RADIO_DEFAULT.vol }; for (const r of live) r.level(); }).catch(() => {});
const save = () => writeJSON(RADIO_KEY, prefs).catch(() => {});

export const radioPrefs = () => ({ ...prefs });
export function setRadioOn(on) { prefs = { ...prefs, on: !!on }; save(); for (const r of live) r.prefsChanged(); return prefs.on; }
export function setRadioVolume(vol) { prefs = { ...prefs, vol: Math.max(0, Math.min(1, vol)) }; save(); for (const r of live) r.level(); return prefs.vol; }

export const MIX = Object.freeze({
  BED: 0.055,      // the bed's level at full radio volume, under the engines (audio.js voices run about 0.2 to 0.6)
  DUCK: 0.35,      // the bed's share while a report is on
  CHIME: 0.09,     // each jingle tone's peak
  SPEAK_AFTER: 0.55, // s from the jingle's start to the voice
  HOLD: 3.5,       // s a line stays on screen at least
  PER_CHAR: 0.06,  // s more for each character, where no voice says when it ended
  AFTER: 0.8,      // s the line stays after the voice ends
  GAP: 0.6,        // s between one line leaving and the next one's jingle
  CHORD_S: 3.2,    // s each chord of the bed lasts
});

/* THE BED'S FOUR CHORDS (Hz), an ordinary I-vi-IV-V in C, voiced low and open [invented, for Jay]: a progression is common property, the voicing and the sound are made here. */
const CHORDS = [
  [130.81, 196.0, 246.94, 329.63],   // C: C3 G3 B3 E4 (Cmaj7)
  [110.0, 164.81, 261.63, 329.63],   // Am: A2 E3 C4 E4 (Am7 shade)
  [87.31, 174.61, 220.0, 329.63],    // F: F2 F3 A3 E4 (Fmaj7)
  [98.0, 146.83, 246.94, 293.66],    // G: G2 D3 B3 D4
];
const JINGLE = [[987.77, 0], [783.99, 0.16], [1174.66, 0.32]];   // B5, G5, D6: a falling third and a rising fifth

const SPEECH = typeof globalThis !== "undefined" && globalThis.speechSynthesis && globalThis.SpeechSynthesisUtterance ? globalThis.speechSynthesis : null;
export const canSpeak = () => !!SPEECH;
/* An English voice, the page's own language first (an Ontario phone's en-CA), else any English one, else the device's default. */
function pickVoice() {
  try {
    const vs = SPEECH?.getVoices?.() ?? [], want = (typeof navigator !== "undefined" && navigator.language) || "en-CA";
    return vs.find((v) => v.lang === want) ?? vs.find((v) => /^en[-_]CA/i.test(v.lang)) ?? vs.find((v) => /^en[-_]US/i.test(v.lang) && v.localService) ?? vs.find((v) => /^en/i.test(v.lang)) ?? null;
  } catch { return null; }
}

/* A run's radio on the speaker. `say(text, { cut })` queues a line; `frame({ paused, now })` once a drawn frame (now: the frame clock, ms); `line(now)` the text to draw, or null. */
export function radioSound() {
  let g = null, gone = false, pausedNow = false, nextAt = 0, chord = 0, ducked = false, quietUntil = 0;
  const queue = [];
  let cur = null;   // { text, from, until (ms, the frame clock), spoken }
  const r = {
    get on() { return prefs.on; },
    get volume() { return prefs.vol; },
    level() {
      if (!g) return;
      const v = !prefs.on || isMuted() || pausedNow ? 0 : prefs.vol;
      g.master.gain.setTargetAtTime(v, g.c.currentTime, 0.08);
      g.bed.gain.setTargetAtTime(MIX.BED * (ducked ? MIX.DUCK : 1), g.c.currentTime, 0.25);
    },
    prefsChanged() { if (!prefs.on) { queue.length = 0; cur = null; hush(); } r.level(); },
    /* `cut`: a line that will not wait (the crash report): the line on air and any waiting are dropped for it. */
    say(text, { cut = false } = {}) { if (gone || !prefs.on || !text) return; if (cut) { queue.length = 0; if (cur) { cur = null; hush(); quietUntil = 0; } } queue.push(text); },
    line(now) { return cur && now >= cur.from && now < cur.until ? cur.text : null; },
    frame({ paused = false, now = 0 } = {}) {
      if (gone) return;
      if (!!paused !== pausedNow) { pausedNow = !!paused; if (pausedNow) { hush(); if (cur) cur.until = now; } r.level(); }
      if (pausedNow || !prefs.on) return;
      const c = audioContext(false), running = c && c.state === "running";
      if (running && !g) build(c);
      if (running) bedStep(c);
      if (cur && now >= cur.until) { cur = null; ducked = false; quietUntil = now + MIX.GAP * 1000; r.level(); }
      if (!cur && queue.length && now >= quietUntil) start(queue.shift(), now, running ? c : null);
      if (g && (isMuted() ? 0 : 1) !== g.wasOn) { g.wasOn = isMuted() ? 0 : 1; r.level(); if (isMuted()) hush(); }
    },
    dispose() {
      if (gone) return;
      gone = true; live.delete(r); hush(); queue.length = 0; cur = null;
      if (!g) return;
      const { c, master } = g;
      master.gain.setTargetAtTime(0, c.currentTime, 0.1);
      setTimeout(() => { try { master.disconnect(); } catch { /* gone already */ } }, 600);
    },
  };
  live.add(r);
  function hush() { try { SPEECH?.cancel(); } catch { /* none */ } }
  function build(c) {
    const master = c.createGain(), bed = c.createGain(), lp = c.createBiquadFilter();
    master.gain.value = 0; bed.gain.value = MIX.BED;
    lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 0.5;
    bed.connect(lp); lp.connect(master); master.connect(c.destination);
    g = { c, master, bed, wasOn: isMuted() ? 0 : 1 };
    nextAt = c.currentTime + 0.1;
    r.level();
  }
  /* THE BED: each chord scheduled just before it is due, its pads swelling in and out so the joins are soft. */
  function bedStep(c) {
    if (c.currentTime < nextAt - 0.4) return;
    if (nextAt < c.currentTime) nextAt = c.currentTime + 0.05;   // back from a pause: start again from now
    const at = nextAt, len = MIX.CHORD_S, end = at + len + 0.6;
    CHORDS[chord % CHORDS.length].forEach((hz, i) => {
      const o = c.createOscillator(), o2 = c.createOscillator(), env = c.createGain();
      o.type = i === 0 ? "sine" : "triangle"; o2.type = "sine"; o.frequency.value = hz; o2.frequency.value = hz; o2.detune.value = 7;
      const peak = i === 0 ? 0.5 : 0.28;
      env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(peak, at + 0.9); env.gain.setValueAtTime(peak, at + len - 0.3); env.gain.linearRampToValueAtTime(0, end);
      o.connect(env); o2.connect(env); env.connect(g.bed);
      o.start(at); o2.start(at); o.stop(end + 0.05); o2.stop(end + 0.05);
    });
    chord++; nextAt = at + len;
  }
  function jingle(c) {
    const t = c.currentTime + 0.02;
    for (const [hz, dt] of JINGLE) {
      const o = c.createOscillator(), h = c.createOscillator(), env = c.createGain(), s = t + dt;
      o.type = "sine"; h.type = "sine"; o.frequency.value = hz; h.frequency.value = hz * 2.76;   // a bell's inharmonic partial
      const hg = c.createGain(); hg.gain.value = 0.18;
      env.gain.setValueAtTime(0, s); env.gain.linearRampToValueAtTime(MIX.CHIME, s + 0.008); env.gain.exponentialRampToValueAtTime(0.0005, s + 0.9);
      o.connect(env); h.connect(hg); hg.connect(env); env.connect(g.master);
      o.start(s); h.start(s); o.stop(s + 1); h.stop(s + 1);
    }
  }
  function start(text, now, c) {
    cur = { text, from: now, until: now + (MIX.HOLD + text.length * MIX.PER_CHAR) * 1000, spoken: false };
    ducked = true; r.level();
    if (c && g && !isMuted()) jingle(c);
    if (!SPEECH || isMuted() || !c) return;   // no voice here, or the sound is off: the line is on screen alone
    const me = cur;
    setTimeout(() => {
      if (gone || cur !== me || pausedNow || !prefs.on || isMuted()) return;
      try {
        const u = new globalThis.SpeechSynthesisUtterance(text), v = pickVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-CA";
        u.rate = 1.04; u.pitch = 0.92; u.volume = prefs.vol;
        u.onend = () => { if (cur === me) me.until = Math.min(me.until, performance.now() + MIX.AFTER * 1000); };
        me.spoken = true;
        me.until = Math.max(me.until, performance.now() + 12000);   // the voice decides when the line ends (onend); this is only the longest it can stay
        SPEECH.speak(u);
      } catch { /* the line stays on screen */ }
    }, MIX.SPEAK_AFTER * 1000);
  }
  return r;
}
