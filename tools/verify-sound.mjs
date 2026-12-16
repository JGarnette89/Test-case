/* =====================================================================
   THE MAKES' OWN SOUND (sound.js, audio.js; Jay, 16 December: "each car brand to have a signature sound", the Economy cars first). What is held:
     1. THE VOICES: the three Economy cars carry their make's voice (the Hatch Hartwell's V8, the Wagon Aurenheim's turbo six, the City car Rhenwerk's four); every other car and the rig none yet;
        the three differ in cylinders, redline (Rhenwerk's the highest, Hartwell's the lowest) and horn.
     2. THE CYCLE: the V8's is lumpy and the six's even, MEASURED: the share of the cycle's energy at the orders that are not the firing rate's (a DFT over the drawn loop) is several times the six's;
        the loop has no seam.
     3. THE GEARBOX: at full throttle from rest to the car's top the revs stay between idle and redline, the gear only climbs, every gear is used once, and at the top the revs are near the redline;
        cruising at a steady speed it does not hunt between gears.
     4. THE SOUND BUTTON on the pause screen: on the 44 px floor, on the screen and clear of RESUME, RESTART and QUIT on a 360 and a 412 px phone.
     5. THE SPEAKER (audio.js, against a stand-in AudioContext that records what is asked of it): nothing before the context runs (a press); the engine follows the revs; a honk sounds the make's horn once,
        never twice for one honk and never while paused; pause and mute silence it and the mute is stored; the crash winds the engine down; the turbo whistles under boost and hisses when let go; a car with no voice
        makes no engine.
     6. THE HOOKS (source text): HighwayRun.js feeds a frame, disposes at the stop, and takes the button and M.
   Sabotaged when written (16 December): the V8's pulses made even (section 2's lumpy line caught it), and the honk check made to forget the last honk (section 5's "once" line caught it).
   Usage: node tools/verify-sound.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
import { readFileSync } from "node:fs";
import { CARS, CHOICE_IDS, RIG_ID } from "../src/game/cars.js";
import { VOICES, voiceOf, engineCycle, gearSpeeds, newBox, boxStep, throttleOf, soundRect, REF_RPM, MUTE_KEY } from "../src/game/sound.js";
import { pauseMenuRects } from "../src/game/pause.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE VOICES");
const want = { hatch: "Hartwell", wagon: "Aurenheim", citycar: "Rhenwerk" };
for (const [id, brand] of Object.entries(want)) check(voiceOf(CARS[id])?.brand === brand && CARS[id].brand === brand, `the ${CARS[id].name} (${CARS[id].brand}) sounds as ${voiceOf(CARS[id])?.brand} (${voiceOf(CARS[id])?.engine})`);
const silent = CHOICE_IDS.filter((id) => !want[id]);
check(silent.length === 13 && silent.includes(RIG_ID) && silent.every((id) => voiceOf(CARS[id]) === null), `the other ${silent.length} choices (rig included) have no voice yet`);
const V = Object.values(VOICES);
check(new Set(V.map((v) => v.cyl)).size === 3, `three engines: ${V.map((v) => `${v.brand} ${v.cyl} cyl`).join(", ")}`);
check(VOICES.handling.redline > VOICES.braking.redline && VOICES.braking.redline > VOICES.speed.redline, `redlines: Rhenwerk ${VOICES.handling.redline}, Aurenheim ${VOICES.braking.redline}, Hartwell ${VOICES.speed.redline}`);
check(new Set(V.map((v) => v.horn.tones.join("+") + v.horn.wave + v.horn.toots.length)).size === 3, `three horns: ${V.map((v) => `${v.brand} ${v.horn.tones.join("+")} Hz ${v.horn.wave} x${v.horn.toots.length}`).join("; ")}`);
check(V.every((v) => v.amps.length === v.cyl && v.offsets.length === v.cyl), "each voice has a strength and a timing for every cylinder");

console.log("2. THE CYCLE");
const SR = 48000;
function lumpiness(voice) {
  const d = engineCycle(voice, SR), cycles = 8, N = d.length;
  let off = 0, all = 0;
  for (let h = 1; h <= voice.cyl * 4; h++) {
    const bin = h * cycles;
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) { const a = (2 * Math.PI * bin * n) / N; re += d[n] * Math.cos(a); im -= d[n] * Math.sin(a); }
    const e = re * re + im * im;
    all += e; if (h % voice.cyl) off += e;
  }
  return { share: off / all, seam: Math.abs(d[0] - d[N - 1]), finite: d.every(Number.isFinite), peak: d.reduce((m, x) => Math.max(m, Math.abs(x)), 0) };
}
const L = Object.fromEntries(V.map((v) => [v.brand, lumpiness(v)]));
for (const [b, l] of Object.entries(L)) console.log(`     ${b}: ${(l.share * 100).toFixed(1)}% of the cycle's energy off the firing orders [M, DFT], seam ${l.seam.toFixed(4)}`);
check(L.Hartwell.share > 4 * L.Aurenheim.share && L.Hartwell.share > 0.15, "the V8 is lumpy: its off-firing share is over four times the six's and over 15%");
check(L.Aurenheim.share < 0.08, "the six is even: under 8% off its firing orders");
check(Object.values(L).every((l) => l.finite && Math.abs(l.peak - 0.9) < 1e-6 && l.seam < 0.05), "every loop is finite, normalised and has no seam");

console.log("3. THE GEARBOX");
const DT = 0.05;
for (const id of Object.keys(want)) {
  const car = CARS[id], voice = voiceOf(car), sp = gearSpeeds(voice, car.top);
  let box = newBox(), lo = Infinity, hi = 0, gearDown = false, last = 0, rpm = 0;
  for (let v = 0; v <= car.top; v += 0.05) { const s = boxStep(box, voice, sp, v, 1, DT); if (s.box.gear < last) gearDown = true; last = s.box.gear; box = s.box; rpm = s.rpm; lo = Math.min(lo, s.rpm); hi = Math.max(hi, s.rpm); }
  check(lo >= voice.idle && hi <= voice.redline && !gearDown && box.shifts === voice.gears - 1 && box.gear === voice.gears - 1, `${voice.brand}: full throttle to ${car.topKmh} km/h, revs ${Math.round(lo)} to ${Math.round(hi)} (idle ${voice.idle}, redline ${voice.redline}), up through all ${voice.gears} gears once`);
  check(rpm / voice.redline > 0.85 && rpm / voice.redline < 0.95, `at the top, ${Math.round(rpm)} rpm, ${Math.round((100 * rpm) / voice.redline)}% of the redline`);
  for (const kmh of [60, 100, 130]) {
    let b = newBox(), before = 0;
    for (let n = 0; n < 200; n++) { const s = boxStep(b, voice, sp, kmh / 3.6, 0.35, DT); b = s.box; if (n === 40) before = b.shifts; }
    check(b.shifts === before, `cruising at ${kmh} km/h it settles in a gear and does not hunt (gear ${b.gear + 1})`);
  }
}
check(throttleOf(1) === 1 && throttleOf(0) === 0 && throttleOf(-1) === 0 && throttleOf(0.56) > 0.45 && throttleOf(0.56) < 0.55, "the throttle is the slider's top half above the coasting band, none on the brake");

console.log("4. THE SOUND BUTTON");
for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }]) {
  const r = soundRect(size);
  check(r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && r.y + r.h <= size.h && pauseMenuRects(size).every((m) => !overlap(r, m)), `${size.w} x ${size.h}: ${r.w} by ${r.h} at (${r.x}, ${r.y}), clear of the menu`);
}

console.log("5. THE SPEAKER");
/* A stand-in AudioContext: every param remembers its last target, every node its kind. */
const made = [];
class Param { constructor(v = 0) { this.value = v; this.target = v; } setTargetAtTime(v) { this.target = v; } setValueAtTime(v) { this.target = v; } linearRampToValueAtTime(v) { this.target = v; } exponentialRampToValueAtTime(v) { this.target = v; } }
class Node { constructor(kind) { this.kind = kind; this.to = []; made.push(this); } connect(n) { this.to.push(n); } disconnect() {} start() { this.started = true; } stop() { this.stopped = true; } }
class FakeAC {
  constructor() { this.state = "suspended"; this.currentTime = 0; this.sampleRate = SR; this.destination = new Node("destination"); }
  resume() { this.state = "running"; return Promise.resolve(); }
  createGain() { const n = new Node("gain"); n.gain = new Param(1); return n; }
  createBiquadFilter() { const n = new Node("filter"); n.frequency = new Param(350); n.Q = new Param(1); n.gain = new Param(0); return n; }
  createWaveShaper() { return new Node("shaper"); }
  createOscillator() { const n = new Node("osc"); n.frequency = new Param(440); n.detune = new Param(0); return n; }
  createBufferSource() { const n = new Node("source"); n.playbackRate = new Param(1); return n; }
  createBuffer(ch, len, sr) { const d = new Float32Array(len); return { sampleRate: sr, length: len, getChannelData: () => d }; }
}
globalThis.AudioContext = FakeAC;
const { carSound, audioContext, isMuted, setMuted } = await import("../src/game/audio.js");
const { readJSON } = await import("../src/storage.js");
const count = (kind, from = 0) => made.slice(from).filter((n) => n.kind === kind).length;
const run = (car) => carSound(CARS[car]);
const st = (o) => ({ v: 25, throttle: 0.5, honkAt: null, paused: false, ended: false, dt: 1 / 60, ...o });

{
  const s = run("hatch");
  s.frame(st({}));
  check(made.length === 0, "before any press there is no context and nothing is made");
  const c = audioContext(true);
  s.frame(st({}));
  check(made.length <= 1 && count("source") === 0, "a context that is not yet running (no press) makes no engine");
  await c.resume();
  s.frame(st({ v: 30, throttle: 1 }));
  const src = made.find((n) => n.kind === "source" && n.loop);
  check(!!src && src.started, "with the context running the Hartwell's engine loop starts");
  for (let n = 0; n < 30; n++) s.frame(st({ v: 30, throttle: 1 }));
  const rpm = src.playbackRate.target * REF_RPM;
  check(rpm > VOICES.speed.idle && rpm < VOICES.speed.redline, `its pitch follows the revs: ${Math.round(rpm)} rpm at 108 km/h, full throttle`);
  for (let n = 0; n < 30; n++) s.frame(st({ v: 10, throttle: 1 }));
  const rpmSlow = src.playbackRate.target * REF_RPM;
  check(Math.abs(rpmSlow - rpm) > 200, `and changes with the speed (${Math.round(rpmSlow)} rpm at 36 km/h)`);
  const master = made.find((n) => n.kind === "gain" && n.to.includes(c.destination)), lp = made.find((n) => n.kind === "filter" && n.type === "lowpass" && n.to.some((m) => m.kind === "gain"));
  const engine = lp.to.find((m) => m.kind === "gain");
  check(engine.gain.target > VOICES.speed.level[0] + 0.05, `under load the engine is louder than at idle (${engine.gain.target.toFixed(3)} against ${VOICES.speed.level[0]})`);

  let o = count("osc");
  s.frame(st({ honkAt: 5 }));
  check(count("osc", 0) - o === VOICES.speed.horn.tones.length * VOICES.speed.horn.toots.length, `a honk sounds the Hartwell horn (${VOICES.speed.horn.tones.join(" and ")} Hz)`);
  o = count("osc");
  for (let n = 0; n < 5; n++) s.frame(st({ honkAt: 5 }));
  check(count("osc") === o, "once: the same honk on later frames sounds nothing more");
  s.frame(st({ honkAt: 9, paused: true }));
  check(count("osc") === o, "a honk while paused sounds nothing");

  check(master.gain.target === 0, "paused, the run's sound goes to nothing");
  s.frame(st({ honkAt: 9 }));
  check(master.gain.target === 1, "resumed, it comes back");
  s.toggleMute();
  check(isMuted() && master.gain.target === 0 && s.muted, "the mute silences it");
  await new Promise((r) => setTimeout(r, 10));
  check((await readJSON(MUTE_KEY, null)) === true, "and the mute is stored (src/storage.js)");
  setMuted(false);
  check(master.gain.target === 1, "unmuted, it comes back");

  s.frame(st({ ended: true }));
  check(engine.gain.target === 0 && src.playbackRate.target < rpmSlow / REF_RPM, "the crash winds the engine down to nothing");
  o = count("osc");
  s.frame(st({ ended: true, honkAt: 12 }));
  check(count("osc") === o, "after the crash no horn");
  s.dispose();
}
{
  const from = made.length, s = run("wagon");
  for (let n = 0; n < 240; n++) s.frame(st({ v: 22, throttle: 1 }));
  const wg = made.slice(from).filter((n) => n.kind === "gain").find((n) => n.gain.target > 0 && n.gain.target < 0.05);
  check(!!wg, `the Aurenheim's turbo whistles under boost (whistle gain ${wg ? wg.gain.target.toFixed(4) : "none"})`);
  const before = count("source", from);
  s.frame(st({ v: 22, throttle: 0 }));
  check(count("source", from) === before + 1, "let go under boost, the blow-off valve hisses");
  const quiet = run("wagon"), q0 = made.length;
  for (let n = 0; n < 120; n++) quiet.frame(st({ v: 22, throttle: 0.05 }));
  quiet.frame(st({ v: 22, throttle: 0 }));
  check(count("source", q0) === 1, "with no boost built, letting go makes no hiss (only the engine's loop)");
  s.dispose(); quiet.dispose();
}
{
  const from = made.length, s = run("citycar");
  for (let n = 0; n < 60; n++) s.frame(st({ v: 14, throttle: 1 }));
  const hp = made.slice(from).find((n) => n.kind === "filter" && n.type === "highpass");
  check(!!hp, "the Rhenwerk has its scream band");
  s.frame(st({ honkAt: 3 }));
  check(count("osc", from) === VOICES.handling.horn.toots.length, `its horn is a double toot (${VOICES.handling.horn.toots.length} toots)`);
  s.dispose();
}
{
  const from = made.length, s = run("fastback");
  for (let n = 0; n < 30; n++) s.frame(st({ v: 30, throttle: 1, honkAt: n > 10 ? 4 : null }));
  check(count("source", from) === 0 && count("osc", from) === 0, "a car with no voice yet (the Fastback) makes no engine and no horn");
  s.dispose();
}

console.log("6. THE HOOKS");
const hw = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
check(/sound\?\.frame\(\{ v: hs\.me\.v[^\n]*throttle: hs\.end \? 0 : throttleOf\(ctl\.state\.slider\)[^\n]*honkAt: hs\.me\.honkAt[^\n]*paused[^\n]*ended: !!hs\.end/.test(hw), "HighwayRun.js feeds the speed, the throttle, the honk, the pause and the end each frame");
check(/stopped = true;[^\n]*sound\?\.dispose\(\)/.test(hw), "and disposes the sound when the run stops");
check(/inRect\(soundRect\(size\), q\.x, q\.y\)\) \{ sound\.toggleMute\(\)/.test(hw) && /e\.key === "m"[^\n]*sound\.toggleMute\(\)/.test(hw), "the button on the pause screen and M toggle the mute");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
