/* =====================================================================
   THE MAKES' OWN SOUND (sound.js, audio.js; Jay, 16 December: "each car brand to have a signature sound", the Economy cars first). What is held:
     1. THE VOICES: the three Economy cars carry their make's voice (since 17 December the Gust an inline four and the Grimsel a turbo four, sound.js ENGINE_LADDER; the Kestrel Rhenwerk's four); the rig none;
        the three differ in cylinders, redline (Rhenwerk's the highest, Hartwell's the lowest) and horn.
     2. THE CYCLE: the V8's is lumpy and the six's even, MEASURED: the share of the cycle's energy at the orders that are not the firing rate's (a DFT over the drawn loop) is several times the six's;
        the loop has no seam.
     3. THE GEARBOX: at full throttle from rest to the car's top the revs stay between idle and redline, the gear only climbs, every gear is used once, and at the top the revs are near the redline;
        cruising at a steady speed it does not hunt between gears.
     3b. THE ENGINE AS HEARD (17 December, Jay: "gear shifts ... would make changing speeds sound alive, instead of the car staying in one gear the whole time"): each upshift under load is heard (the throttle
        cut to nothing, then the revs falling at least 15%), flooring it at a cruise kicks down with a blip that raises the revs, Hartwell and Rhenwerk pop on a lift (Rhenwerk's crackles quicker and higher,
        Hartwell's lower and bigger) and Aurenheim hisses instead, and only Hartwell has the supercharger, only Aurenheim the turbo, only Rhenwerk the cam, which comes on with the revs.
     4. THE SOUND BUTTON on the pause screen: on the 44 px floor, on the screen and clear of RESUME, RESTART and QUIT on a 360 and a 412 px phone.
     5. THE SPEAKER (audio.js, against a stand-in AudioContext that records what is asked of it): nothing before the context runs (a press); the engine follows the revs; a honk sounds the make's horn once,
        never twice for one honk and never while paused; pause and mute silence it and the mute is stored; the crash winds the engine down; the turbo whistles under boost and hisses when let go; a car with no voice
        makes no engine.
     6. THE HOOKS (source text): HighwayRun.js feeds a frame, disposes at the stop, and takes the button and M.
   Sabotaged when written (16 December): the V8's pulses made even (section 2's lumpy line caught it), and the honk check made to forget the last honk (section 5's "once" line caught it).
   Sabotaged again (17 December): the pops' rate set to nothing (the lift lines in 3b and the crackle line in 5 caught it), and the kickdown as first written never fired for the six or the four (3b's kickdown line caught it).
   And (17 December, later): the old shrill pitches put back (whine 0.6 Hz per rpm, whistle to 6.4 kHz); both pitch lines caught it.
   And (17 December, the tiers): the twin turbo and the upshift bang taken from Sports and Hyper, and the hybrid motor made silent; the twin, bang and motor lines caught each.
   1b. THE TIERS (17 December, Jay: "Use the plan"): all fifteen cars carry their make's voice at their tier, the Economy's unchanged; up the tiers each make gets louder, brighter, revs higher and shifts
        quicker, keeps its engine and horn, stays under its loudness ceiling; bangs on upshifts from Sports, the twin turbo from Sports, the flutter from Tuner, the hybrid motor at Hyper; the whine and whistle
        keep their pitch ceilings at every tier. Sections 3 and 3b run on every car; section 5 hears the hybrid motor, the twin turbo and the flutter.
   Usage: node tools/verify-sound.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS, CHOICE_IDS, RIG_ID } from "../src/game/cars.js";
import { VOICES, TIER_SOUND, ENGINE_LADDER, engineAt, voiceOf, engineCycle, gearSpeeds, newBox, boxStep, newEngine, engineStep, rpmIn, throttleOf, soundRect, REF_RPM, MUTE_KEY } from "../src/game/sound.js";
import { pauseMenuRects } from "../src/game/pause.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE VOICES");
/* Since the garage (Jay, 22 December) a car's voice is its region's (cars.js `voice`), at its hidden class; the rows below take each region's car of each class. */
const want = { hatch: "America", wagon: "Europe", citycar: "Asia" };
for (const [id, brand] of Object.entries(want)) check(voiceOf(CARS[id])?.region === brand && CARS[id].regionName === brand, `the ${CARS[id].name} (${CARS[id].regionName}) sounds as ${voiceOf(CARS[id])?.region} (${voiceOf(CARS[id])?.engine})`);
const voiced = CHOICE_IDS.filter((id) => voiceOf(CARS[id]));
check(voiced.length === CAR_IDS.length && voiced.every((id) => voiceOf(CARS[id]).region === CARS[id].regionName && voiceOf(CARS[id]).tier === CARS[id].tierId) && voiceOf(CARS[RIG_ID]) === null, `all ${voiced.length} cars carry their make's voice at their own tier; the rig has none`);
for (const id of Object.keys(want)) check(["redline", "gears", "firstKmh", "cyl", "engine"].every((k) => voiceOf(CARS[id])[k] === engineAt(CARS[id].voice, 0)[k]) && voiceOf(CARS[id]).level.every((x, i) => x === VOICES[CARS[id].voice].level[i]), `the ${CARS[id].name} is its make's Economy engine (${voiceOf(CARS[id]).engine}) with no tier layer`);
console.log("1b. THE TIERS (17 December, Jay: \"Use the plan\")");
for (const lead of ["speed", "braking", "handling"]) {
  const row = TIER_SOUND.map((_, t) => voiceOf(Object.values(CARS).find((c) => c.voice === lead && c.tier === t)));
  const up = (f) => row.every((v, t) => t === 0 || f(v) > f(row[t - 1])), down = (f) => row.every((v, t) => t === 0 || f(v) < f(row[t - 1]));
  check(up((v) => v.level[0]) && up((v) => v.lp[0]) && up((v) => v.redline) && down((v) => v.shift.cut), `${row[0].region}: each tier louder, brighter, revving higher and shifting quicker (redline ${row.map((v) => v.redline).join(", ")}; lift ${row.map((v) => Math.round(v.shift.cut * 1000)).join(", ")} ms)`);
  check(row.every((v, t) => v.horn === row[0].horn && v.engine === engineAt(lead, t).engine && v.cyl === engineAt(lead, t).cyl), `${row[0].region}: the same horn at every tier, and the engine of its ladder (${row.map((v) => v.engine).join(", ")})`);
  check(row.every((v) => v.level.reduce((a, b) => a + b, 0) < 0.45), `${row[0].region}: the engine's loudest stays under 0.45 at every tier (Hyper ${row[4].level.reduce((a, b) => a + b, 0).toFixed(2)})`);
  check(row.every((v, t) => t < 3 || v.pops?.bark >= 1), `${row[0].region}: a bang on a hard upshift from Sports up`);
  check(row.every((v, t) => !!v.hybrid === (t === 4)), `${row[0].region}: the hybrid's motor only at Hyper`);
  if (lead === "speed") check(up((v) => v.supercharger.gain) && row.every((v) => v.supercharger.ratio * v.redline < 2000), `the whine grows each tier and never passes 2 kHz (Hyper ${Math.round(row[4].supercharger.ratio * row[4].redline)} Hz at its redline)`);
  if (lead === "braking") check(up((v) => v.turbo.whistle) && row.every((v, t) => v.turbo.whistleHi < 3000 && v.turbo.flutter === (t >= 2) && v.turbo.twin === (t >= 3)), "the turbo grows each tier, flutters from Tuner, goes twin from Sports, its whistle always under 3 kHz");
}
/* THE ENGINE LADDER (Jay, 17 December: "I hesitate to label the first as a V8 hatch with a top speed of 170kmh ... maybe an inline 4 and 6 for the first two tiers until the V8 unlocks later"). */
const cylsOf = (lead) => TIER_SOUND.map((_, t) => voiceOf(Object.values(CARS).find((c) => c.voice === lead && c.tier === t)).cyl).join(",");
check(cylsOf("speed") === "4,6,8,8,8", `Hartwell: an inline four, an inline six, then the V8 from Tuner (${cylsOf("speed")} cylinders)`);
check(cylsOf("braking") === "4,6,6,6,6" && cylsOf("handling") === "4,4,4,4,4", `Aurenheim a turbo four, then its six from GT (${cylsOf("braking")}); Rhenwerk a four throughout (${cylsOf("handling")})`);
const ENGINE_WORDS = [["v8", 8], ["four", 4], ["six", 6]];
const named = CHOICE_IDS.filter((id) => ENGINE_WORDS.some(([w]) => (CARS[id].kind ?? "").toLowerCase().includes(w)));
check(named.length >= 3 && named.every((id) => ENGINE_WORDS.filter(([w]) => (CARS[id].kind ?? "").toLowerCase().includes(w)).every(([, n]) => n === voiceOf(CARS[id]).cyl)), `every card that names an engine names the one it sounds (${named.length} cards: ${named.map((id) => `${CARS[id].name} "${CARS[id].kind}"`).slice(0, 4).join(", ")}, ...)`);
check(/const key = `\$\{voice\.region\} \$\{voice\.engine\}@/.test(readFileSync("src/game/audio.js", "utf8")), "audio.js draws one loop per engine, not one per make");
const V = Object.values(VOICES);
check(new Set(V.map((v) => v.cyl)).size === 3, `three engines: ${V.map((v) => `${v.region} ${v.cyl} cyl`).join(", ")}`);
check(VOICES.handling.redline > VOICES.braking.redline && VOICES.braking.redline > VOICES.speed.redline, `redlines: Rhenwerk ${VOICES.handling.redline}, Aurenheim ${VOICES.braking.redline}, Hartwell ${VOICES.speed.redline}`);
check(new Set(V.map((v) => v.horn.tones.join("+") + v.horn.wave + v.horn.toots.length)).size === 3, `three horns: ${V.map((v) => `${v.region} ${v.horn.tones.join("+")} Hz ${v.horn.wave} x${v.horn.toots.length}`).join("; ")}`);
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
const L = Object.fromEntries(V.map((v) => [v.region, lumpiness(v)]));
for (const [b, l] of Object.entries(L)) console.log(`     ${b}: ${(l.share * 100).toFixed(1)}% of the cycle's energy off the firing orders [M, DFT], seam ${l.seam.toFixed(4)}`);
check(L.America.share > 4 * L.Europe.share && L.America.share > 0.15, "the V8 is lumpy: its off-firing share is over four times the six's and over 15%");
check(L.Europe.share < 0.08, "the six is even: under 8% off its firing orders");
const LS = Object.fromEntries(["i4", "i6", "t4"].map((k, i) => [k, lumpiness(engineAt(["speed", "speed", "braking"][i], k === "i6" ? 1 : 0))]));
for (const [k, l] of Object.entries(LS)) console.log(`     ${k}: ${(l.share * 100).toFixed(1)}% off the firing orders [M, DFT]`);
check(Object.values(LS).every((l) => l.share * 4 < L.America.share && l.finite && l.seam < 0.05), "the inline four and six and the turbo four are even beside the V8 (each under a quarter of its off-firing share)");
check(Object.values(L).every((l) => l.finite && Math.abs(l.peak - 0.9) < 1e-6 && l.seam < 0.05), "every loop is finite, normalised and has no seam");

console.log("3. THE GEARBOX (every car)");
const DT = 0.05;
for (const id of voiced) {
  const car = CARS[id], voice = voiceOf(car), sp = gearSpeeds(voice, car.top);
  let box = newBox(), lo = Infinity, hi = 0, gearDown = false, last = 0, rpm = 0;
  for (let v = 0; v <= car.top; v += 0.05) { const s = boxStep(box, voice, sp, v, 1, DT); if (s.box.gear < last) gearDown = true; last = s.box.gear; box = s.box; rpm = s.rpm; lo = Math.min(lo, s.rpm); hi = Math.max(hi, s.rpm); }
  check(lo >= voice.idle && hi <= voice.redline && !gearDown && box.shifts === voice.gears - 1 && box.gear === voice.gears - 1, `${voice.region}: full throttle to ${car.topKmh} km/h, revs ${Math.round(lo)} to ${Math.round(hi)} (idle ${voice.idle}, redline ${voice.redline}), up through all ${voice.gears} gears once`);
  check(rpm / voice.redline > 0.85 && rpm / voice.redline < 0.95, `at the top, ${Math.round(rpm)} rpm, ${Math.round((100 * rpm) / voice.redline)}% of the redline`);
  for (const kmh of [60, 100, 130]) {
    let b = newBox(), before = 0;
    for (let n = 0; n < 200; n++) { const s = boxStep(b, voice, sp, kmh / 3.6, 0.35, DT); b = s.box; if (n === 40) before = b.shifts; }
    check(b.shifts === before, `cruising at ${kmh} km/h it settles in a gear and does not hunt (gear ${b.gear + 1})`);
  }
}
console.log("3b. THE ENGINE AS HEARD (every car)");
for (const id of voiced) {
  const car = CARS[id], voice = voiceOf(car), sp = gearSpeeds(voice, car.top);
  /* a run at full throttle from 30 km/h: the speed rises by the car's own launch, a little under its A0 */
  let e = newEngine(), v = 30 / 3.6, ups = [], open = null, prev = null;
  for (let n = 0; n < 2400 && v < car.top * 0.97; n++) {
    const s = engineStep(e, voice, sp, v, 1, 1 / 60);
    if (s.events.some((x) => x.kind === "up")) open = { from: prev.rpm, minLoad: 1, minRpm: Infinity, t: 0 };
    if (open) { open.minLoad = Math.min(open.minLoad, s.load); open.minRpm = Math.min(open.minRpm, s.rpm); open.t += 1 / 60; if (open.t > voice.shift.cut + 6 * voice.shift.drop) { ups.push(open); open = null; } }
    prev = s; v += Math.min(car.A0, car.P / Math.max(v, 1)) * 0.55 / 60;
  }
  check(ups.length >= voice.gears - 2 && ups.every((u) => u.minLoad < 0.1 && u.minRpm < 0.85 * u.from), `${voice.region} ${voice.tier}: ${ups.length} upshifts heard on the way up, each with the throttle cut (lowest ${ups.map((u) => u.minLoad.toFixed(2)).join(", ")}) and the revs falling ${ups.map((u) => Math.round(100 * (1 - u.minRpm / u.from)) + "%").join(", ")}`);
  /* cruise at 100 km/h, then floor it */
  e = newEngine(); let s0 = null;
  for (let n = 0; n < 300; n++) s0 = engineStep(e, voice, sp, 100 / 3.6, 0.3, 1 / 60);
  let down = false, peak = 0;
  for (let n = 0; n < 30; n++) { const s = engineStep(e, voice, sp, 100 / 3.6, 1, 1 / 60); down ||= s.events.some((x) => x.kind === "down"); peak = Math.max(peak, s.rpm); }
  check(down && peak > 1.15 * s0.rpm, `${voice.region} ${voice.tier} floored at a 100 km/h cruise kicks down: ${Math.round(s0.rpm)} rpm in gear ${s0.gear + 1} to a peak of ${Math.round(peak)}`);
  /* a lift at high revs */
  e = newEngine(); let pops = 0, hiss = 0, sizes = [];
  for (let n = 0; n < 120; n++) engineStep(e, voice, sp, 120 / 3.6, 1, 1 / 60);
  for (let n = 0; n < 120; n++) { const s = engineStep(e, voice, sp, 120 / 3.6, 0, 1 / 60); for (const x of s.events) { if (x.kind === "pop") { pops++; sizes.push(x.size); } if (x.kind === "hiss") hiss++; } }
  if (voice.turbo) check(hiss >= 1 && (voice.pops || pops === 0), `${voice.region} ${voice.tier}: a lift under boost hisses (${hiss})${voice.pops ? `, with ${pops} bangs` : " and does not pop"}`);
  else check(pops >= 4 && hiss === 0, `${voice.region} ${voice.tier}: a lift at speed pops ${pops} times in two seconds`);
  e = newEngine(); let quiet = 0;
  for (let n = 0; n < 240; n++) quiet += engineStep(e, voice, sp, 100 / 3.6, 0.3, 1 / 60).events.filter((x) => x.kind === "pop" || x.kind === "hiss").length;
  check(quiet === 0, `${voice.region} ${voice.tier}: a steady cruise makes no pops or hisses`);
}
check(VOICES.handling.pops.rate > VOICES.speed.pops.rate && VOICES.handling.pops.hz > 4 * VOICES.speed.pops.hz && VOICES.speed.pops.dur > 2 * VOICES.handling.pops.dur, "Rhenwerk crackles quicker and higher, Hartwell bangs lower and longer");
check(!!VOICES.speed.supercharger && !VOICES.braking.supercharger && !VOICES.handling.supercharger && !!VOICES.braking.turbo && !VOICES.speed.turbo && !VOICES.handling.turbo && !!VOICES.handling.cam && !VOICES.speed.cam && !VOICES.braking.cam, "the supercharger is Hartwell's, the turbo Aurenheim's, the cam Rhenwerk's");
{
  const voice = VOICES.handling, sp = gearSpeeds(voice, CARS.citycar.top), e = newEngine(); let lo = null, hi = null;
  for (let n = 0; n < 200; n++) lo = engineStep(e, voice, sp, 40 / 3.6, 0.2, 1 / 60);
  for (let n = 0; n < 200; n++) hi = engineStep(e, voice, sp, rpmIn(voice, sp, 2, 0) && 0.97 * sp[2], 1, 1 / 60);
  check(!lo.cam && hi.cam, `Rhenwerk's cam is off at ${Math.round(lo.rpm)} rpm and on at ${Math.round(hi.rpm)} rpm`);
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
class Param { constructor(v = 0) { this.value = v; this.target = v; this.sets = 0; } setTargetAtTime(v) { this.target = v; } setValueAtTime(v) { this.target = v; this.sets++; } linearRampToValueAtTime(v) { this.target = v; } exponentialRampToValueAtTime(v) { this.target = v; } }
class Node { constructor(kind) { this.kind = kind; this.to = []; made.push(this); } connect(n) { this.to.push(n); } disconnect() {} start() { this.started = true; } stop() { this.stopped = true; } }
class FakeAC {
  constructor() { this.state = "suspended"; this.currentTime = 0; this.sampleRate = SR; this.destination = new Node("destination"); }
  resume() { this.state = "running"; return Promise.resolve(); }
  createGain() { const n = new Node("gain"); n.gain = new Param(1); return n; }
  createDelay() { const n = new Node("delay"); n.delayTime = new Param(0); return n; }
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
  { const q = run("hatch"), e0 = q.engine; for (let n = 0; n < 60; n++) q.frame(st({ v: 30, throttle: 1 })); const e1 = q.engine; for (let n = 0; n < 5; n++) q.frame(st({ v: 45, throttle: 1, paused: true })); const e2 = q.engine; for (let n = 0; n < 60; n++) q.frame(st({ v: 0, ended: true })); const e3 = q.engine;
    check(made.length === 0 && e0.rpm === e0.idle && e1.rpm > e0.rpm && e1.rpm <= e1.redline && e1.gear > 1, `unheard, the engine still runs, for the gauges: ${Math.round(e0.rpm)} rpm, then ${Math.round(e1.rpm)} in gear ${e1.gear} at 108 km/h`);
    check(e2.rpm === e1.rpm && e2.gear === e1.gear && e3.rpm < 0.1 * e1.rpm, `it stands still in a pause and dies in a crash (${Math.round(e3.rpm)} rpm a second on)`); q.dispose(); check(carSound(CARS.rig).engine === null, "the truck, which has no voice, has no engine to show"); }
  const c = audioContext(true);
  s.frame(st({}));
  check(made.length <= 1 && count("source") === 0, "a context that is not yet running (no press) makes no engine");
  await c.resume();
  s.frame(st({ v: 30, throttle: 1 }));
  const src = made.find((n) => n.kind === "source" && n.loop);
  check(!!src && src.started, "with the context running the Hartwell's engine loop starts");
  for (let n = 0; n < 30; n++) s.frame(st({ v: 30, throttle: 1 }));
  const rpm = src.playbackRate.target * REF_RPM;
  check(Math.abs(s.engine.rpm - rpm) < 1, `the gauge's revs are the ones heard (${Math.round(s.engine.rpm)} and ${Math.round(rpm)})`);
  check(rpm > VOICES.speed.idle && rpm < VOICES.speed.redline, `its pitch follows the revs: ${Math.round(rpm)} rpm at 108 km/h, full throttle`);
  for (let n = 0; n < 30; n++) s.frame(st({ v: 10, throttle: 1 }));
  const rpmSlow = src.playbackRate.target * REF_RPM;
  check(Math.abs(rpmSlow - rpm) > 200, `and changes with the speed (${Math.round(rpmSlow)} rpm at 36 km/h)`);
  const master = made.find((n) => n.kind === "gain" && n.to.includes(c.destination)), lp = made.find((n) => n.kind === "filter" && n.type === "lowpass" && n.to.some((m) => m.kind === "gain"));
  const engine = lp.to.find((m) => m.kind === "gain");
  check(engine.gain.target > VOICES.speed.level[0] + 0.05, `under load the engine is louder than at idle (${engine.gain.target.toFixed(3)} against ${VOICES.speed.level[0]})`);

  let o = count("osc");
  const whine = made.find((n) => n.kind === "osc" && n.type === "triangle");
  check(!!whine && whine.frequency.target > 500 && VOICES.speed.supercharger.ratio * VOICES.speed.redline < 2000, `the supercharger whines with the revs, never shrill (${whine ? Math.round(whine.frequency.target) : "no"} Hz now, ${Math.round(VOICES.speed.supercharger.ratio * VOICES.speed.redline)} Hz at the redline; Jay 17 December: "too high pitched at full throttle")`);
  check(VOICES.braking.turbo.whistleHi < 3000, `the Aurenheim's turbo whistle tops out at ${VOICES.braking.turbo.whistleHi} Hz, under 3 kHz`);
  o = count("osc");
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
  check(count("source", q0) === 2, "with no boost built, letting go makes no hiss (only the engine's loop and the turbo's air)");
  s.dispose(); quiet.dispose();
}
{
  const from = made.length, s = run("citycar");
  for (let n = 0; n < 60; n++) s.frame(st({ v: 14, throttle: 1 }));
  const hp = made.slice(from).find((n) => n.kind === "filter" && n.type === "highpass");
  check(!!hp, "the Rhenwerk has its scream band");
  const p0 = count("source", from);
  for (let n = 0; n < 120; n++) s.frame(st({ v: 33, throttle: 0 }));
  check(count("source", from) - p0 >= 4, `a lift at speed crackles on the speaker (${count("source", from) - p0} bursts)`);
  s.frame(st({ honkAt: 3 }));
  check(count("osc", from) === VOICES.handling.horn.toots.length, `its horn is a double toot (${VOICES.handling.horn.toots.length} toots)`);
  s.dispose();
}
{
  const from = made.length, s = run(RIG_ID);
  for (let n = 0; n < 30; n++) s.frame(st({ v: 30, throttle: 1, honkAt: n > 10 ? 4 : null }));
  check(count("source", from) === 0 && count("osc", from) === 0, "the rig, with no voice, makes no engine and no horn");
  s.dispose();
}
{
  const from = made.length, s = run("longtail");
  for (let n = 0; n < 60; n++) s.frame(st({ v: 5, throttle: 1 }));
  const sine = made.slice(from).find((o) => o.kind === "osc" && o.type === "sine" && o.detune.value === 0), motor = sine?.to[0];
  check(!!motor && motor.gain.target > 0.015, `the Hyper Hartwell's hybrid motor whines at 18 km/h (gain ${motor ? motor.gain.target.toFixed(3) : "none"}, ${sine ? Math.round(sine.frequency.target) : "no"} Hz)`);
  for (let n = 0; n < 60; n++) s.frame(st({ v: 30, throttle: 1 }));
  check(!!motor && motor.gain.target === 0, "and has faded under the engine by 108 km/h");
  s.dispose();
}
{
  const from = made.length, s = run("midengine");
  for (let n = 0; n < 240; n++) s.frame(st({ v: 40, throttle: 1 }));
  const sines = made.slice(from).filter((n) => n.kind === "osc" && n.type === "sine");
  check(sines.length === 2 && Math.abs(sines[1].frequency.target / sines[0].frequency.target - 0.94) < 0.01, `the Sports Aurenheim's turbo is twin: two whistles (${sines.map((o) => Math.round(o.frequency.target)).join(" and ")} Hz)`);
  s.dispose();
  const t = run("bigbrake"), e = run("wagon");
  for (let n = 0; n < 240; n++) { t.frame(st({ v: 30, throttle: 1 })); e.frame(st({ v: 22, throttle: 1 })); }
  const k = made.length;
  t.frame(st({ v: 30, throttle: 0 }));
  const kt = made.length;
  e.frame(st({ v: 22, throttle: 0 }));
  const steps = (a, b) => made.slice(a, b).filter((n) => n.kind === "gain" && n.gain.sets > 0).reduce((m, n) => Math.max(m, n.gain.sets), 0);
  const ft = steps(k, kt), fe = steps(kt);
  check(ft > 8 && fe > 0 && fe < 4, `the Tuner Aurenheim's blow-off flutters on a lift and the Economy's does not (${ft} against ${fe} steps in the hiss)`);
  t.dispose(); e.dispose();
}

{   // A TUNNEL (Jay, 23 December 2026: "Add a tunnel first"): the car's sound comes back off its walls, and not outside one
  const from = made.length, s = run("wagon"), delays = () => made.slice(from).filter((n) => n.kind === "delay");
  for (let n = 0; n < 60; n++) s.frame(st({ v: 30, throttle: 1 }));
  const open = delays().length;
  for (let n = 0; n < 60; n++) s.frame(st({ v: 30, throttle: 1, inside: 1 }));
  const D = delays(), wet = D[0]?.to[0]?.to.find((n) => n.kind === "gain" && n.gain.value === 0), loop = D[0]?.to[0]?.to.find((n) => n.to.includes(D[0]));
  const loud = wet?.gain.target ?? 0; for (let n = 0; n < 60; n++) s.frame(st({ v: 30, throttle: 1, inside: 0 }));
  check(open === 0 && D.length === 2 && loud > 0.2 && loop?.gain.value < 0.8, `inside a tunnel two echoes start (${D.map((d) => Math.round(d.delayTime.value * 1000)).join(" and ")} ms), each dying away, and none is built before one`);
  check(wet?.gain.target === 0 && delays().length === 2, "and they fall silent outside it");
  s.dispose();
}

console.log("6. THE HOOKS");
const hw = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
check(/sound\?\.frame\(\{ v: hs\.me\.v[^\n]*throttle: hs\.end \? 0 : throttleOf\(ctl\.state\.slider\)[^\n]*honkAt: hs\.me\.honkAt[^\n]*paused[^\n]*ended: !!hs\.end/.test(hw), "HighwayRun.js feeds the speed, the throttle, the honk, the pause and the end each frame");
check(/stopped = true;[^\n]*sound\?\.dispose\(\)/.test(hw), "and disposes the sound when the run stops");
check(/inRect\(soundRect\(size\), q\.x, q\.y\)\) \{ sound\.toggleMute\(\)/.test(hw) && /e\.key === "m"[^\n]*sound\.toggleMute\(\)/.test(hw), "the button on the pause screen and M toggle the mute");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
