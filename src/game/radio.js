/* =====================================================================
   THE HIGHWAY RADIO (Jay, 17 December, yes to "a made-up station whose traffic reports call out your own pileups"; the plan he approved: Overpass 98.4, reports on screen and read aloud,
   a jingle and a soft loop built in code, a radio switch and a volume on the pause screen). Original throughout: an invented station, invented lines, no recorded voice, no music file.

   WHAT IT SAYS, and when (Endless only), every time [invented, for Jay]:
   - THE STATION, once, RADIO.firstAt s into the run.
   - THE TRAFFIC BUILDING, at every RADIO.waveEvery-th wave.
   - YOUR CRASH, RADIO.crashAfter s into the watch (watch.js): your car by make and model, read from cars.js so a renamed model is called by its new name, and the lane it closed.
   - THE PILEUP, as it grows in the watch: the cars in the sim's own crash log (world.crashes, sim/wreck.js keeps out the repeat contacts of old wrecks) since your crash, counted once each, told
     once no new car has joined for RADIO.settle s, at most RADIO.maxUpdates times. Nothing here makes a car crash; the radio only reads what the sim did.
   Pure, no Web Audio, no React: radioAudio.js speaks and plays the lines, HighwayRun.js draws them and passes the run in, and a check can read it here.
   ===================================================================== */
import { isRig } from "./cars.js";

export const STATION = Object.freeze({ name: "Overpass 98.4", tag: "98.4" });

export const RADIO = Object.freeze({
  firstAt: 3,       // s into the run before the station's first line
  crashAfter: 2,    // s into the watch before the crash report
  settle: 1.5,      // s with no new car in the pileup before an update is told
  gap: 5,           // s at least between two lines the radio decides to say
  waveEvery: 3,     // the traffic report every third wave
  maxUpdates: 4,    // pileup updates after the crash report, at most
});

/* THE PAUSE SCREEN'S RADIO: a switch and a volume track, under the pause menu (pause.js pauseMenuRects), each on the 44 px floor. */
export const RADIO_UI = Object.freeze({ w: 200, h: 44, gap: 12, below: 24 });
export const radioRects = (size, menu) => {
  const last = menu[menu.length - 1], x = Math.round((size.w - RADIO_UI.w) / 2), y = last.y + last.h + RADIO_UI.below;
  return { toggle: { kind: "radio", x, y, w: RADIO_UI.w, h: RADIO_UI.h }, volume: { kind: "radiovol", x, y: y + RADIO_UI.h + RADIO_UI.gap, w: RADIO_UI.w, h: RADIO_UI.h } };
};
export const radioLabel = (on) => (on ? "RADIO ON" : "RADIO OFF");
/* The volume a finger at `x` sets on the track: 0 to 1, in steps of a tenth, so a tap lands on a level that can be found again. */
export const volumeAt = (track, x) => Math.round(Math.max(0, Math.min(1, (x - track.x) / track.w)) * 10) / 10;
export const RADIO_KEY = "yourturn.radio";
export const RADIO_DEFAULT = Object.freeze({ on: true, vol: 0.7 });

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const numberWord = (n) => WORDS[n] ?? String(n);
const article = (name) => (/^[aeiou]/i.test(name) ? "an" : "a");

/* The car as the reporter says it: its make and model from cars.js, with "a" or "an". The rig has no make. */
export function carCall(car) {
  if (!car) return "a car";
  if (isRig(car.id)) return "a tractor-trailer";
  const name = [car.brand, car.name].filter(Boolean).join(" ");
  return `${article(name)} ${name}`;
}

/* The place, from the player's lane at the crash ({ pos, lanes, accel }, highway.js laneState): lanes counted from the left, pos 0 the left lane (sim/courtesy.js: a signal left is pos - 1). */
export function placeCall(lane) {
  if (!lane) return "the highway";
  if (lane.accel) return "the on-ramp merge";
  const n = (lane.pos ?? 0) + 1;
  return `lane ${numberWord(n)}`;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pick = (list, k) => list[((k % list.length) + list.length) % list.length];

export const LINES = Object.freeze({
  open: [
    () => `You're on ${STATION.name}, with traffic whenever it matters. Things are moving out there for now.`,
    () => `${STATION.name}, traffic on the highway. Volume is light, so enjoy it while it lasts.`,
    () => `This is ${STATION.name}. No trouble to report yet, and we'd like to keep it that way.`,
  ],
  wave: [
    (w) => `${STATION.name} traffic: it's getting busier out there. That's wave ${numberWord(w)}, so expect slowdowns ahead.`,
    (w) => `Traffic is building. Wave ${numberWord(w)} has arrived, and nobody is leaving much room.`,
    (w) => `An update from the ${STATION.tag} traffic desk: wave ${numberWord(w)}, heavy and getting heavier. Watch the brake lights.`,
  ],
  crash: [
    (car, place) => `${STATION.name} traffic: ${car} has closed ${place}. Give it a wide berth.`,
    (car, place) => `Breaking traffic on ${STATION.tag}: ${car} has come to a stop across ${place}, and not gently.`,
    (car, place) => `Trouble on the highway: ${car} has just closed ${place}. Slow down as you come up on it.`,
  ],
  pileup: [
    (n, place) => `An update on that crash in ${place}: it's ${numberWord(n)} cars now. Leave extra room.`,
    (n, place) => `It keeps growing. ${cap(numberWord(n))} cars are tangled up in ${place}.`,
    (n, place) => `${STATION.tag} traffic: we're counting ${numberWord(n)} cars in that pileup in ${place} now.`,
  ],
});

/* A run's radio. `observe(run)` once a drawn frame, after the steps: { t (world.t), t0, wave, crashAt (world.t on the tick the run ended on a crash, else null), crashes (world.crashes), lane (laneState at the crash, or null) };
   it returns the lines to say now (usually none), each { kind, text }. `seed` spreads the choice of wording across runs. */
export function newRadio(seed, car) {
  const k = (seed >>> 0) % 997;
  const state = { said: 0, lastAt: -Infinity, opened: false, waveTold: 1, crashT: null, told: false, place: null, ids: new Set(), count: 0, toldCount: 0, newAt: null, updates: 0 };
  const say = (t, kind, text) => { state.said++; state.lastAt = t; return [{ kind, text }]; };
  return {
    state,
    observe({ t, t0 = 0, wave = 1, crashAt = null, crashes = [], lane = null }) {
      if (crashAt != null && state.crashT == null) { state.crashT = crashAt; state.place = placeCall(lane); }
      if (state.crashT != null) {
        for (const c of crashes ?? []) {
          if (c.t + 1e-6 < state.crashT) continue;   // the crash log's own stamp: the tick's world.t after the step, so the player's own crash carries crashAt
          for (const id of [c.a, c.b]) if (id != null && !state.ids.has(id)) { state.ids.add(id); state.newAt = t; }
        }
        state.count = state.ids.size;
        if (!state.told) {
          if (t - state.crashT < RADIO.crashAfter) return [];
          state.told = true; state.toldCount = Math.max(2, state.count);
          return say(t, "crash", pick(LINES.crash, k)(carCall(car), state.place));
        }
        if (state.updates < RADIO.maxUpdates && state.count > state.toldCount && state.count >= 3 && t - (state.newAt ?? t) >= RADIO.settle && t - state.lastAt >= RADIO.gap) {
          state.updates++; state.toldCount = state.count;
          return say(t, "pileup", pick(LINES.pileup, k + state.updates)(state.count, state.place));
        }
        return [];
      }
      if (!state.opened) {
        if (t - t0 < RADIO.firstAt) return [];
        state.opened = true;
        return say(t, "open", pick(LINES.open, k)());
      }
      if (wave > state.waveTold) {
        const due = wave % RADIO.waveEvery === 0 && t - state.lastAt >= RADIO.gap;
        if (due) { state.waveTold = wave; return say(t, "wave", pick(LINES.wave, k + wave)(wave)); }
        if (wave % RADIO.waveEvery !== 0) state.waveTold = wave;
      }
      return [];
    },
  };
}
