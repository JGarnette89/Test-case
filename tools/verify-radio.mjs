/* =====================================================================
   THE HIGHWAY RADIO (radio.js, radioAudio.js; Jay, 17 December: yes to Overpass 98.4, "a made-up station whose traffic reports call out your own pileups"). What is held:
     1. THE NAMES: every car is called by its own make and model as cars.js has them (so a renamed model is called by its new name), with "a" or "an"; the rig is a tractor-trailer.
     2. THE PLACE: lanes counted from the left, the on-ramp's merge by name.
     3. A REAL RUN (seeds 1 to 4, full throttle in the lane to a crash, then 20 s watched with hands off): the station's line before the crash; the crash report RADIO.crashAfter s into the watch, naming
        the car and the lane laneState gives; each pileup update tells a count that grows, is at least three, equals the cars in the sim's own crash log since the crash (counted here apart from radio.js),
        and comes after RADIO.settle s with no new car; never more than RADIO.maxUpdates. The case must arise: an update in at least one seed.
     4. THE WAVES: told at every RADIO.waveEvery-th wave and no other.
     5. THE PAUSE SCREEN: the radio's switch and volume on the 44 px floor, on the screen and clear of the menu and the sound button on a 360 and a 412 px phone; the volume track reads 0 to 1.
     6. THE SPEAKER (radioAudio.js, against a stand-in AudioContext and speech engine): a line is on screen at once, the jingle sounds, the voice follows; the crash report cuts in; the sound switch keeps the voice quiet but not the line;
        the radio's switch drops the lines; pause stops the voice; the switch and volume are stored.
     7. THE HOOKS (source text): HighwayRun.js feeds the radio a frame, disposes it at the stop, takes the pause screen's taps and draws the line.
   3b. THE COUNT on a made-up crash log: a repeat contact counted once, a crash from before the player's not at all.
   Sabotaged when written (17 December): the pileup's count made to include crashes before the player's (section 3b's count line caught it; the real runs of section 3 had none before), and the article made always "a" (section 1's "an" line caught it).
   Usage: node tools/verify-radio.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
import { readFileSync } from "node:fs";
import { CARS, CHOICE_IDS, RIG_ID } from "../src/game/cars.js";
import { newRadio, carCall, placeCall, numberWord, RADIO, RADIO_KEY, radioRects, volumeAt, STATION } from "../src/game/radio.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { laneState } from "../src/game/highway.js";
import { HANDS_OFF, watched } from "../src/game/watch.js";
import { DT } from "../src/sim/crossing.js";
import { pauseMenuRects } from "../src/game/pause.js";
import { soundRect } from "../src/game/sound.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE NAMES");
const cars = CHOICE_IDS.filter((id) => id !== RIG_ID).map((id) => CARS[id]);
check(cars.length === 15 && cars.every((c) => carCall(c).endsWith(`${c.brand} ${c.name}`)), `all ${cars.length} cars are called by their make and model from cars.js (e.g. "${carCall(CARS.hatch)}")`);
const aur = cars.find((c) => c.brand === "Aurenheim");
check(carCall(aur).startsWith("an "), `"${carCall(aur)}": "an" before a vowel`);
check(carCall(CARS.hatch).startsWith("a Hartwell"), `"${carCall(CARS.hatch)}": "a" before a consonant`);
check(carCall(CARS[RIG_ID]) === "a tractor-trailer" && carCall(null) === "a car", "the rig is a tractor-trailer, and no car is a car");

console.log("2. THE PLACE");
check(placeCall({ pos: 0, lanes: 3 }) === "lane one" && placeCall({ pos: 2, lanes: 3 }) === "lane three", "lane one is the left lane, pos 0; lane three is pos 2");
check(placeCall({ pos: 0, lanes: 1, accel: true }) === "the on-ramp merge" && placeCall(null) === "the highway", "the on-ramp merge by name; no lane is the highway");

console.log("3. A REAL RUN (seeds 1 to 4, 20 s watched)");
let updatesSeen = 0;
for (const seed of [1, 2, 3, 4]) {
  let es = newEndless(seed);
  const car = CARS[es.car], radio = newRadio(seed, car), said = [];
  let crashAt = null, lane = null, n = 0;
  const feed = () => { for (const l of radio.observe({ t: es.world.t, t0: es.t0, wave: es.wave, crashAt, crashes: es.world.crashes, lane })) said.push({ ...l, t: es.world.t }); };
  for (; !es.end && n < 120 / DT; n++) { es = enTick(es, { steer: 0, slider: 1, signal: null }); if (n % 3 === 0) feed(); }
  if (!watched(es.end)) { console.log(`     seed ${seed}: no crash to watch (${es.end?.why ?? "none"})`); continue; }
  crashAt = es.world.t; lane = laneState(es.me, es.world);
  const log = new Map();   // the crash log as it passes, kept here apart from radio.js, since the sim keeps only its last 50
  const keep = () => { for (const c of es.world.crashes ?? []) log.set(`${c.t}|${c.a}|${c.b}`, c); };
  keep();
  const counts = [];
  feed();
  for (let i = 0; i < 20 / DT; i++) {
    es = enTick(es, HANDS_OFF); keep();
    if (i % 3 === 0) {
      const before = said.length; feed();
      for (const l of said.slice(before)) if (l.kind === "pileup") {
        const ids = new Set(); for (const c of log.values()) if (c.t >= crashAt - 1e-6) { ids.add(c.a); ids.add(c.b); }
        counts.push({ told: radio.state.toldCount, truth: ids.size, quiet: es.world.t - radio.state.newAt });
      }
    }
  }
  const open = said.find((l) => l.kind === "open"), crash = said.find((l) => l.kind === "crash");
  if (crashAt - es.t0 >= RADIO.firstAt) check(!!open && open.t < crashAt && open.text.includes(STATION.tag), `seed ${seed}: the station's line came ${open ? (open.t - es.t0).toFixed(1) : "?"} s into the run, before the crash at ${(crashAt - es.t0).toFixed(1)} s`);
  else check(!open, `seed ${seed}: the crash came ${(crashAt - es.t0).toFixed(1)} s in, before the station's line was due, and the station's line never came`);
  check(!!crash && crash.t - crashAt >= RADIO.crashAfter - 1e-6 && crash.t - crashAt < RADIO.crashAfter + 0.5 && crash.text.includes(carCall(car)) && crash.text.includes(placeCall(lane)), `seed ${seed}: the crash report ${crash ? (crash.t - crashAt).toFixed(2) : "?"} s into the watch: "${crash?.text}"`);
  const grow = counts.every((c, i) => c.told >= 3 && (i === 0 || c.told > counts[i - 1].told));
  check(grow && counts.every((c) => c.told === c.truth) && counts.every((c) => c.quiet >= RADIO.settle - 1e-6) && counts.length <= RADIO.maxUpdates,
    `seed ${seed}: ${counts.length} pileup update(s), told ${counts.map((c) => c.told).join(", ") || "none"}; the crash log since the crash holds ${counts.map((c) => c.truth).join(", ") || "-"} cars; each after a quiet ${RADIO.settle} s`);
  for (const l of said.filter((x) => x.kind === "pileup")) console.log(`     "${l.text}"`);
  updatesSeen += counts.length;
}
check(updatesSeen > 0, `the case arose: ${updatesSeen} pileup update(s) told over the four seeds`);

console.log("3b. THE COUNT (a made-up crash log)");
{
  const r = newRadio(1, CARS.hatch), log = [{ t: 10, a: "x", b: "y" }, { t: 20, a: "player", b: "c1" }, { t: 20.2, a: "player", b: "c1" }, { t: 23, a: "c2", b: "c1" }, { t: 23.5, a: "c3", b: "c2" }];
  const told = [];
  for (let t = 20; t < 40; t += 0.05) for (const l of r.observe({ t, t0: 0, crashAt: 20, crashes: log.filter((c) => c.t <= t), lane: { pos: 1, lanes: 3 } })) told.push(l);
  check(told[0]?.kind === "crash" && told[0].text.includes("lane two"), `the crash report first: "${told[0]?.text}"`);
  check(told.length === 2 && told[1].kind === "pileup" && r.state.count === 4, `one update, four cars: the player's and c1 counted once each, c2 and c3, and not the two from the crash before (told: ${told.slice(1).map((l) => l.text).join(" | ")})`);
}

console.log("4. THE WAVES");
{
  const r = newRadio(5, CARS.hatch), told = [];
  for (let t = 0; t < 400; t += 0.5) { const wave = 1 + Math.floor(t / 30); for (const l of r.observe({ t, t0: 0, wave })) if (l.kind === "wave") told.push(wave); }
  check(told.join(",") === "3,6,9,12", `told at waves ${told.join(", ")} of 1 to 14 (every ${RADIO.waveEvery}rd)`);
  check(numberWord(6) === "six" && numberWord(14) === "14", "numbers to twelve as words, then figures");
}

console.log("5. THE PAUSE SCREEN");
for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }]) {
  const menu = pauseMenuRects(size), rr = radioRects(size, menu), all = [rr.toggle, rr.volume];
  check(all.every((r) => r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && r.y + r.h <= size.h), `${size.w}x${size.h}: the switch and the volume are on the 44 px floor and on the screen (bottom at ${rr.volume.y + rr.volume.h})`);
  check(!all.some((r) => menu.some((m) => overlap(r, m)) || overlap(r, soundRect(size))) && !overlap(rr.toggle, rr.volume), `${size.w}x${size.h}: clear of RESUME, RESTART, QUIT, the sound button and each other`);
  check(volumeAt(rr.volume, rr.volume.x - 20) === 0 && volumeAt(rr.volume, rr.volume.x + rr.volume.w + 20) === 1 && volumeAt(rr.volume, rr.volume.x + rr.volume.w / 2) === 0.5, `${size.w}x${size.h}: the track reads 0 at its left, 0.5 in the middle, 1 at its right`);
}

console.log("6. THE SPEAKER");
{
  const made = [];
  class Param { constructor(v = 0) { this.value = v; this.target = v; } setTargetAtTime(v) { this.target = v; } setValueAtTime(v) { this.target = v; } linearRampToValueAtTime(v) { this.target = v; } exponentialRampToValueAtTime(v) { this.target = v; } }
  class Node { constructor(kind) { this.kind = kind; made.push(this); } connect() {} disconnect() {} start() { this.started = true; } stop() {} }
  class FakeAC {
    constructor() { this.state = "suspended"; this.currentTime = 0; this.sampleRate = 48000; this.destination = new Node("destination"); }
    resume() { this.state = "running"; return Promise.resolve(); }
    createGain() { const n = new Node("gain"); n.gain = new Param(1); return n; }
    createBiquadFilter() { const n = new Node("filter"); n.frequency = new Param(350); n.Q = new Param(1); n.gain = new Param(0); return n; }
    createWaveShaper() { return new Node("shaper"); }
    createOscillator() { const n = new Node("osc"); n.frequency = new Param(440); n.detune = new Param(0); return n; }
    createBufferSource() { const n = new Node("source"); n.playbackRate = new Param(1); return n; }
    createBuffer(ch, len, sr) { const d = new Float32Array(len); return { sampleRate: sr, length: len, getChannelData: () => d }; }
  }
  const spoken = []; let cancels = 0;
  globalThis.AudioContext = FakeAC;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = { speak(u) { spoken.push(u); }, cancel() { cancels++; }, getVoices: () => [{ lang: "en-CA", name: "stand-in" }] };
  const { audioContext, setMuted } = await import("../src/game/audio.js");
  const { radioSound, setRadioOn, setRadioVolume, canSpeak, MIX } = await import("../src/game/radioAudio.js");
  const { readJSON } = await import("../src/storage.js");
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  check(canSpeak(), "the stand-in speech engine is found");
  const c = audioContext(true); await c.resume();
  const r = radioSound();
  let now = 1000;
  r.frame({ now });
  check(made.some((n) => n.kind === "osc" && n.started), "with the context running the bed's pads start");
  const before = made.filter((n) => n.kind === "osc").length;
  r.say("Overpass 98.4 traffic: a Hartwell Hatch has closed lane two.");
  now += 16; r.frame({ now });
  check(r.line(now)?.includes("Hartwell Hatch"), "the line is on screen at once");
  check(made.filter((n) => n.kind === "osc").length - before >= 6, "the jingle sounds: three bell tones, each with its partial");
  await wait(MIX.SPEAK_AFTER * 1000 + 150);
  check(spoken.length === 1 && spoken[0].text.includes("lane two") && spoken[0].voice?.lang === "en-CA", "the voice follows, in an English voice of the page's language");
  r.frame({ paused: true, now: now + 50 });
  check(cancels > 0 && r.line(now + 60) == null, "pause stops the voice and takes the line down");
  r.frame({ paused: false, now: now + 100 });
  setMuted(true);
  r.say("A second line, with the sound off.");
  now += 5000; r.frame({ now });
  await wait(MIX.SPEAK_AFTER * 1000 + 150);
  check(r.line(now)?.startsWith("A second line") && spoken.length === 1, "with the sound off the line is on screen and nothing is spoken");
  setMuted(false);
  setRadioOn(false);
  r.say("A third line, with the radio off.");
  now += 20000; r.frame({ now }); now += 16; r.frame({ now });
  check(r.line(now) == null, "with the radio off the line is dropped");
  setRadioOn(true);
  r.say("A long station line that is still on air."); now += 30000; r.frame({ now }); now += 16; r.frame({ now });
  const cancelsBefore = cancels;
  r.say("The crash report.", { cut: true }); now += 16; r.frame({ now });
  check(r.line(now) === "The crash report." && cancels > cancelsBefore, "the crash report cuts in: the line on air is stopped and the report is on screen at once");
  setRadioVolume(0.3);
  await wait(20);
  const stored = await readJSON(RADIO_KEY, null);
  check(stored?.on === true && stored?.vol === 0.3, `the switch and the volume are stored (src/storage.js): ${JSON.stringify(stored)}`);
  r.dispose();
}

console.log("7. THE HOOKS (HighwayRun.js)");
{
  const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  check(/radioOut\.say\(l\.text, \{ cut: l\.kind === "crash" \}\)/.test(src) && /radio\.observe\(\{[^}]*crashAt[^}]*crashes: hs\.world\.crashes/.test(src) && /radioOut\?\.frame\(\{ paused, now \}\)/.test(src), "the radio is fed the run each frame, and the speaker a frame");
  check(/crashAt = hs\.world\.t; try \{ crashLane = laneState\(hs\.me, hs\.world\)/.test(src), "the crash's tick and lane are taken when the run ends on a crash");
  check(/radioOut\?\.dispose\(\)/.test(src) && /setRadioOn\(!radioOut\.on\)/.test(src) && /setRadioVolume\(volumeAt\(/.test(src) && /drawTicker\(ctx, size, said\)/.test(src), "it is disposed at the stop, the pause screen's taps reach it, and its line is drawn");
}

console.log(failed ? `\nFAILED: ${failed}` : "\nALL OK");
process.exit(failed ? 1 : 0);
