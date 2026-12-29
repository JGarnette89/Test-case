/* =====================================================================
   THE MAKES' OWN SOUND (sound.js, audio.js; Jay, 16 December: "each car brand to have a signature sound", the Economy cars first). What is held:
     1. THE VOICES (27 December, Jay: "Match engine sounds next"): every car sounds as the engine chassis.js gives it, its type and its cylinders; a turbo is heard on a car that has one and a blower on one that has that, and on
        no other, until the player fits a Turbo kit or a Supercharger; a region keeps its horn; the rig has none.
     2. THE CYCLE: what tells the engines apart, MEASURED (a DFT over the drawn loop): the share of a cycle's energy at the orders that are not the firing rate's is high where a real engine of the type is lumpy (a cross-plane V8, a
        flat four on unequal headers, a five, a V10 that fires unevenly) and low where it is even (a straight six, a V12); no two engines sound alike on a phone; none is far louder than another of its class; the loops have no seam.
     3. THE GEARBOX: at full throttle from rest to the car's top the revs stay between idle and redline, the gear only climbs, every gear is used once, and at the top the revs are near the redline;
        cruising at a steady speed it does not hunt between gears.
     3b. THE ENGINE AS HEARD (17 December, Jay: "gear shifts ... would make changing speeds sound alive, instead of the car staying in one gear the whole time"): each upshift under load is heard (the throttle
        cut to nothing, then the revs falling at least 15%), flooring it at a cruise kicks down with a blip that raises the revs, an engine with no turbo pops on a lift (a four's crackles quicker and higher,
        a V8's lower and bigger) and one with a turbo hisses, and a second cam comes on with the revs.
     4. THE SOUND BUTTON on the pause screen: on the 44 px floor, on the screen and clear of RESUME, RESTART and QUIT on a 360 and a 412 px phone.
     5. THE SPEAKER (audio.js, against a stand-in AudioContext that records what is asked of it): nothing before the context runs (a press); the engine follows the revs; a honk sounds the make's horn once,
        never twice for one honk and never while paused; pause and mute silence it and the mute is stored; the crash winds the engine down; the turbo whistles under boost and hisses when let go; a car with no voice
        makes no engine.
     6. THE HOOKS (source text): HighwayRun.js feeds a frame, disposes at the stop, and takes the button and M.
   Sabotaged when written (16 December): the V8's pulses made even (section 2's lumpy line caught it), and the honk check made to forget the last honk (section 5's "once" line caught it).
   Sabotaged again (17 December): the pops' rate set to nothing (the lift lines in 3b and the crackle line in 5 caught it), and the kickdown as first written never fired for the six or the four (3b's kickdown line caught it).
   And (17 December, later): the old shrill pitches put back (whine 0.6 Hz per rpm, whistle to 6.4 kHz); both pitch lines caught it.
   And (17 December, the tiers): the twin turbo and the upshift bang taken from Sports and Hyper, and the hybrid motor made silent; the twin, bang and motor lines caught each.
   1b. THE CLASSES (17 December, Jay: "Use the plan"): up the classes a car gets louder and brighter and shifts quicker, and one engine revs higher; under its loudness ceiling; bangs on upshifts from Sports, the flutter from Tuner;
        the whine and whistle keep their pitch ceilings at every class. Sections 3 and 3b run on every car; section 5 hears the twin turbo and the flutter.
   Until 27 December the ladder of engines by class was held here, the hybrid motor at Hyper and the twin turbo from Sports; a car now has the engine, and the turbos, that can be seen in it.
   Sabotaged (27 December): the Gust given a four (section 1's engine line caught it), the flat four's beat made even (two lines of section 2), a blower on every American car (section 1's air lines and section 5's silent ones).
   THE BOOM (28 December, Jay: "Sounds need to be more \"boom\"-y"): section 2 holds that every engine's low end is lifted against its top, and that the V8, the V10 and the flat four have the most.
   Sabotaged (28 December): the growl and the overtones made silent and the two humps flat (the boom line caught it).
   Usage: node tools/verify-sound.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS, CHOICE_IDS, RIG_ID } from "../src/game/cars.js";
import { VOICES, ENGINES, CAR_ENGINE, chestOf, TURBO, BLOWER, TIER_SOUND, carVoice, airOf, voiceOf, engineCycle, gearSpeeds, newBox, boxStep, newEngine, engineStep, rpmIn, throttleOf, soundRect, REF_RPM, MUTE_KEY } from "../src/game/sound.js";
import { pauseMenuRects } from "../src/game/pause.js";
import { CHASSIS, MOTORS } from "../src/game/chassis.js";
import { tunedCar } from "../src/game/upgrades.js";
import { compare, render, spectrum } from "./lib/phone-ear.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE VOICES");
const voiced = CHOICE_IDS.filter((id) => voiceOf(CARS[id]));
check(voiced.length === CAR_IDS.length && voiced.every((id) => voiceOf(CARS[id]).region === CARS[id].regionName && voiceOf(CARS[id]).horn === VOICES[CARS[id].voice].horn && voiceOf(CARS[id]).tier === CARS[id].tierId) && voiceOf(CARS[RIG_ID]) === null, `all ${voiced.length} cars have a voice, with their region's horn, at their own class; the rig has none`);
/* cylinders of a type, by its own drawing: rows times cylinders a row; a rotor fires once a turn of the shaft, so two count as four */
const cylsOf = (motor) => { const m = MOTORS[motor]; return m.kind === "rotary" ? 2 * m.n : m.kind === "inline" ? m.n : 2 * m.n; };
{ const wrong = voiced.filter((id) => ENGINES[CAR_ENGINE[id]].motor !== CHASSIS[id].motor || voiceOf(CARS[id]).cyl !== cylsOf(CHASSIS[id].motor) || voiceOf(CARS[id]).engine !== ENGINES[CAR_ENGINE[id]].engine);
  check(wrong.length === 0 && new Set(voiced.map((id) => CHASSIS[id].motor)).size === 10, `each sounds as the engine under its hood (chassis.js), all ten types: ${voiced.map((id) => `${CARS[id].name} ${voiceOf(CARS[id]).engine}`).join(", ")}${wrong.length ? `; WRONG: ${wrong.join(", ")}` : ""}`); }
{ const V0 = (id) => voiceOf(CARS[id]), boosted = voiced.filter((id) => CHASSIS[id].air), heard = voiced.filter((id) => V0(id).turbo || V0(id).supercharger);
  check(boosted.join() === heard.join() && boosted.length === 9 && voiced.every((id) => !!V0(id).supercharger === (CHASSIS[id].air === "blower") && !(V0(id).supercharger && V0(id).turbo)), `a turbo or a blower is heard on the ${boosted.length} cars that have one and on no other (${boosted.map((id) => `${CARS[id].name} ${airOf(CARS[id])}`).join(", ")})`);
  check(voiced.every((id) => /turbo/i.test(CARS[id].kind) ? !!V0(id).turbo && /twin-turbo/i.test(CARS[id].kind) === (V0(id).turbo.twin && id !== "fastback") : !/supercharged/i.test(CARS[id].kind) || !!V0(id).supercharger) && voiced.every((id) => !/\bV8\b/.test(CARS[id].kind) || V0(id).cyl === 8) && voiced.every((id) => !/rotary/.test(CARS[id].kind) || CHASSIS[id].motor === "r2"), "and a card that names a turbo, two, a blower, a V8 or a rotary names what is heard");
  /* fitted by the player (parts.js Turbo kit, Supercharger: the engine's second grade) */
  const fit = (id, engine) => voiceOf(tunedCar(id, { engine, brakes: 0, handling: 0 })), na = voiced.filter((id) => !CHASSIS[id].air);
  check(na.every((id) => { const one = fit(id, 1), two = fit(id, 2), three = fit(id, 3), big = CARS[id].engine === "big"; return !one.turbo && !one.supercharger && [two, three].every((v) => !!v.supercharger === big && !!v.turbo === !big && (big || v.turbo.flutter)) && two.engine === V0(id).engine; }) && na.some((id) => CARS[id].engine === "big") && na.some((id) => CARS[id].engine !== "big"), `a Turbo kit or a Supercharger is heard once it is fitted, on each of the ${na.length} cars without one, over the engine it has`);
  check(boosted.every((id) => fit(id, 3) === V0(id)), "and a car boosted from the factory keeps its own");
  check(!!voiceOf({ ...tunedCar("citycar", { engine: 2, brakes: 0, handling: 0 }), pipes: { header: "header-41", mid: "mid-stock", muffler: "muffler-stock" } }).turbo && voiceOf({ ...tunedCar("citycar", { engine: 2, brakes: 0, handling: 0 }), pipes: { header: "header-41" } }) !== voiceOf({ ...CARS.citycar, pipes: { header: "header-41" } }), "with an exhaust on as well, both are heard"); }
console.log("1b. THE CLASSES (17 December, Jay: \"Use the plan\")");
for (const id of Object.keys(ENGINES)) {
  const row = TIER_SOUND.map((_, t) => carVoice("speed", id, t, 170, "twin"));
  const up = (f) => row.every((v, t) => t === 0 || f(v) > f(row[t - 1])), down = (f) => row.every((v, t) => t === 0 || f(v) < f(row[t - 1]));
  check(up((v) => v.level[0]) && up((v) => v.lp[0]) && up((v) => v.redline) && down((v) => v.shift.cut) && up((v) => v.turbo.whistle) && row.every((v, t) => (t < 3 || v.pops?.bark >= 1) && v.turbo.whistleHi < 3000 && v.turbo.flutter === (t >= 2)),
    `${ENGINES[id].engine}: each class louder, brighter, revving higher and shifting quicker (redline ${row.map((v) => v.redline).join(", ")}), a bang on the upshift from Sports, a flutter from Tuner`);
}
{ const top = voiced.map((id) => [voiceOf(CARS[id]).level.reduce((a, b) => a + b, 0), CARS[id].name]).sort((a, b) => b[0] - a[0])[0]; check(top[0] < 0.45, `every car's engine at its loudest stays under 0.45 (the most, the ${top[1]}'s ${top[0].toFixed(2)})`); }
{ const row = TIER_SOUND.map((_, t) => carVoice("speed", "v8", t, 170, "blower")); check(row.every((v, t) => t === 0 || v.supercharger.gain > row[t - 1].supercharger.gain) && row.every((v) => v.supercharger.ratio * v.redline < 2000), `the blower's whine grows each class and never passes 2 kHz (Hyper ${Math.round(row[4].supercharger.ratio * row[4].redline)} Hz at its redline)`); }
check(voiced.filter((id) => (CARS[id].engine === "big")).every((id) => BLOWER.ratio * voiceOf(tunedCar(id, { engine: 3, brakes: 0, handling: 0 })).redline < 2000 || CHASSIS[id].air === "twin"), "nor does a fitted one, on any car it fits");
{ const cars = Object.values(ENGINES), R = Object.values(VOICES);
  check(cars.every((v) => v.amps.length === v.cyl && v.offsets.length === v.cyl && (!v.tints || v.tints.length === v.cyl)), "each engine has a strength and a timing for every cylinder");
  check(new Set(R.map((v) => v.horn.tones.join("+") + v.horn.wave + v.horn.toots.length)).size === 3, `three horns: ${R.map((v) => `${v.region} ${v.horn.tones.join("+")} Hz ${v.horn.wave} x${v.horn.toots.length}`).join("; ")}`); }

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
const one = (id) => carVoice("speed", id, 1, 200), L = Object.fromEntries(Object.keys(ENGINES).map((id) => [id, lumpiness(one(id))])), pct = (id) => `${ENGINES[id].engine} ${(L[id].share * 100).toFixed(1)}%`;
console.log(`     energy off the firing orders [M, DFT]: ${Object.keys(L).map(pct).join(", ")}`);
check(["v8", "f4t", "i5t", "v10"].every((id) => L[id].share > 0.1), `the uneven ones are uneven: ${["v8", "f4t", "i5t", "v10"].map(pct).join(", ")}, each over 10%`);
check(["i6t", "v12"].every((id) => L[id].share < 0.02), `the straight six and the V12 are even: ${["i6t", "v12"].map(pct).join(", ")}, each under 2%`);
check(L.v8.share > 4 * L.v8flat.share, "a cross-plane V8 burbles and a flat-plane one does not");
{ const c = CARS.widebody, on = (h) => voiceOf({ ...c, pipes: { header: h, mid: "mid-stock", muffler: "muffler-stock" } }), a = lumpiness(on("header-421")).share, b = lumpiness(on("header-41")).share;
  check(a > 0.1 && b < 0.02 && on("header-421").loop !== on("header-41").loop, `the flat four rumbles on the unequal header (${(a * 100).toFixed(0)}%) and the equal-length one takes the rumble away (${(b * 100).toFixed(1)}%), as the shop says`); }
/* no two alike: another tone on a phone, or another beat (the profile of the cycle's orders, half order by half order) */
{ const beat = (id) => { const v = one(id), y = render(v, 3000, 0.8), o = []; for (let h = 1; h <= 24; h++) { const w = 2 * Math.PI * h * 25 / 32000; let re = 0, im = 0; for (let n = 0; n < y.length; n++) { const a = w * n, k = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / y.length); re += y[n] * k * Math.cos(a); im += y[n] * k * Math.sin(a); } o.push(re * re + im * im); } const all = o.reduce((p, q) => p + q, 0); return o.map((x) => Math.max(-30, 10 * Math.log10(x / all + 1e-9))); };
  const ids = Object.keys(ENGINES), B = Object.fromEntries(ids.map((id) => [id, beat(id)])), pairs = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = B[ids[i]], b = B[ids[j]]; pairs.push({ who: `${ENGINES[ids[i]].engine} and ${ENGINES[ids[j]].engine}`, tone: compare(one(ids[i]), one(ids[j])).tone, beat: Math.sqrt(a.reduce((n, x, k) => n + (x - b[k]) ** 2, 0) / a.length) }); }
  const near = pairs.sort((p, q) => p.tone + p.beat - q.tone - q.beat)[0], same = pairs.filter((p) => p.tone < 3 && p.beat < 3);
  check(same.length === 0 && pairs.length === (ids.length * (ids.length - 1)) / 2, `no two of the ${ids.length} engines sound alike on a phone: the nearest pair, ${near.who}, are ${near.tone.toFixed(1)} dB apart in tone and ${near.beat.toFixed(1)} in beat`); }
{ const loud = (id) => { const v = voiceOf(CARS[id]); return [[0.1, 0], [0.45, 1], [0.9, 1]].reduce((n, [u, k]) => n + spectrum(render(v, v.idle + u * (v.redline - v.idle), k)).dB / 3, 0); }, byClass = TIER_SOUND.map((_, t) => voiced.filter((id) => CARS[id].tier === t).map(loud)), wide = byClass.map((x) => Math.max(...x) - Math.min(...x));
  check(byClass.every((x) => x.length >= 3) && wide.every((x) => x < 4), `on a phone the cars of a class are within 4 dB of one another (${wide.map((x) => x.toFixed(1)).join(", ")} dB, Economy to Hyper)`); }
/* THE BOOM (Jay, 28 December: "Sounds need to be more \"boom\"-y"): against the same engine without it (sound.js chestOf taken away), at a cruise and pulling: the bass, and the notes just over it, the lowest a phone plays */
{ const at = (y, lo, hi) => { const N = 8192; let e = 0; for (let k = Math.ceil((lo * N) / 32000); k < (hi * N) / 32000; k++) { const c = 2 * Math.cos((2 * Math.PI * k) / N); let a = 0, b = 0; for (let n = 0; n < N; n++) { const x = y[n] * (0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N)) + c * a - b; b = a; a = x; } e += a * a + b * b - c * a * b; } return 10 * Math.log10(e); };
  const rows = Object.keys(ENGINES).map((id) => { const v = one(id), flat = { ...v, chest: null }, f = [[0.35, 0.8], [0.6, 1]].map(([u, load]) => { const rpm = v.idle + u * (v.redline - v.idle), a = render(v, rpm, load), b = render(flat, rpm, load), all = at(a, 40, 6000) - at(b, 40, 6000); return [at(a, 40, 200) - at(b, 40, 200) - all, at(a, 40, 500) - at(a, 500, 6000) - at(b, 40, 500) + at(b, 500, 6000)]; }); return { id, deep: (f[0][0] + f[1][0]) / 2, tilt: (f[0][1] + f[1][1]) / 2 }; });
  check(rows.every((r) => r.tilt > 3), `every engine booms: the balance of its low end to its top is ${rows.map((r) => `${ENGINES[r.id].engine} +${r.tilt.toFixed(0)}`).join(", ")} dB deeper than without the boom`);
  check(["v8", "v10", "f4t"].every((id) => chestOf(ENGINES[id].boom, ENGINES[id].cyl).low.db > chestOf(ENGINES.i4.boom, 4).low.db + 2 && ENGINES[id].boom[1] < ENGINES.i4.boom[1]), "the V8, the V10 and the flat four boom deepest"); }
check(Object.values(L).every((l) => l.finite && Math.abs(l.peak - 0.9) < 1e-6 && l.seam < 0.05), "every loop is finite, normalised and has no seam");
check(/const key = `\$\{voice\.loop\}@/.test(readFileSync("src/game/audio.js", "utf8")), "audio.js draws one loop per engine");

console.log("3. THE GEARBOX (every car)");
const DT = 0.05;
for (const id of voiced) {
  const car = CARS[id], voice = voiceOf(car), sp = gearSpeeds(voice, car.top);
  let box = newBox(), lo = Infinity, hi = 0, gearDown = false, last = 0, rpm = 0;
  for (let v = 0; v <= car.top; v += 0.05) { const s = boxStep(box, voice, sp, v, 1, DT); if (s.box.gear < last) gearDown = true; last = s.box.gear; box = s.box; rpm = s.rpm; lo = Math.min(lo, s.rpm); hi = Math.max(hi, s.rpm); }
  check(lo >= voice.idle && hi <= voice.redline && !gearDown && box.shifts === voice.gears - 1 && box.gear === voice.gears - 1, `${car.name}: full throttle to ${car.topKmh} km/h, revs ${Math.round(lo)} to ${Math.round(hi)} (idle ${voice.idle}, redline ${voice.redline}), up through all ${voice.gears} gears once`);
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
  check(ups.length >= voice.gears - 2 && ups.every((u) => u.minLoad < 0.1 && u.minRpm < 0.85 * u.from), `${CARS[id].name}: ${ups.length} upshifts heard on the way up, each with the throttle cut (lowest ${ups.map((u) => u.minLoad.toFixed(2)).join(", ")}) and the revs falling ${ups.map((u) => Math.round(100 * (1 - u.minRpm / u.from)) + "%").join(", ")}`);
  /* cruise at 100 km/h, then floor it */
  e = newEngine(); let s0 = null;
  for (let n = 0; n < 300; n++) s0 = engineStep(e, voice, sp, 100 / 3.6, 0.3, 1 / 60);
  let down = false, peak = 0;
  for (let n = 0; n < 30; n++) { const s = engineStep(e, voice, sp, 100 / 3.6, 1, 1 / 60); down ||= s.events.some((x) => x.kind === "down"); peak = Math.max(peak, s.rpm); }
  check(down && peak > 1.15 * s0.rpm, `${CARS[id].name} floored at a 100 km/h cruise kicks down: ${Math.round(s0.rpm)} rpm in gear ${s0.gear + 1} to a peak of ${Math.round(peak)}`);
  /* a lift at high revs */
  e = newEngine(); let pops = 0, hiss = 0, sizes = [];
  for (let n = 0; n < 120; n++) engineStep(e, voice, sp, 120 / 3.6, 1, 1 / 60);
  for (let n = 0; n < 120; n++) { const s = engineStep(e, voice, sp, 120 / 3.6, 0, 1 / 60); for (const x of s.events) { if (x.kind === "pop") { pops++; sizes.push(x.size); } if (x.kind === "hiss") hiss++; } }
  if (voice.turbo) check(hiss >= 1 && (voice.pops || pops === 0), `${CARS[id].name}: a lift under boost hisses (${hiss})${voice.pops ? `, with ${pops} bangs` : " and does not pop"}`);
  else check(pops >= 4 && hiss === 0, `${CARS[id].name}: a lift at speed pops ${pops} times in two seconds`);
  e = newEngine(); let quiet = 0;
  for (let n = 0; n < 240; n++) quiet += engineStep(e, voice, sp, 100 / 3.6, 0.3, 1 / 60).events.filter((x) => x.kind === "pop" || x.kind === "hiss").length;
  check(quiet === 0, `${CARS[id].name}: a steady cruise makes no pops or hisses`);
}
check(ENGINES.i4.pops.rate > ENGINES.v8.pops.rate && ENGINES.i4.pops.hz > 4 * ENGINES.v8.pops.hz && ENGINES.v8.pops.dur > 2 * ENGINES.i4.pops.dur, "the high-revving four crackles quicker and higher, the V8 bangs lower and longer");
{
  const voice = voiceOf(CARS.citycar), sp = gearSpeeds(voice, CARS.citycar.top), e = newEngine(); let lo = null, hi = null;
  for (let n = 0; n < 200; n++) lo = engineStep(e, voice, sp, 40 / 3.6, 0.2, 1 / 60);
  for (let n = 0; n < 200; n++) hi = engineStep(e, voice, sp, rpmIn(voice, sp, 2, 0) && 0.97 * sp[2], 1, 1 / 60);
  check(!lo.cam && hi.cam, `the Kestrel's cam is off at ${Math.round(lo.rpm)} rpm and on at ${Math.round(hi.rpm)} rpm`);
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
const real = (...x) => { for (const v of x) if (!Number.isFinite(v)) throw new TypeError(`a param was given ${v}`); };   // as a browser does
class Param { #v; constructor(v = 0) { this.value = v; this.target = v; this.sets = 0; } get value() { return this.#v; } set value(v) { real(v); this.#v = v; } setTargetAtTime(v, t, k) { real(v, t, k); this.target = v; } setValueAtTime(v, t) { real(v, t); this.target = v; this.sets++; } linearRampToValueAtTime(v, t) { real(v, t); this.target = v; } exponentialRampToValueAtTime(v, t) { real(v, t); if (v === 0) throw new RangeError("a ramp to nothing"); this.target = v; } }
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
  const G = voiceOf(CARS.hellcat), s = run("hellcat");
  s.frame(st({}));
  check(made.length === 0, "before any press there is no context and nothing is made");
  { const q = run("hellcat"), e0 = q.engine; for (let n = 0; n < 60; n++) q.frame(st({ v: 30, throttle: 1 })); const e1 = q.engine; for (let n = 0; n < 5; n++) q.frame(st({ v: 45, throttle: 1, paused: true })); const e2 = q.engine; for (let n = 0; n < 60; n++) q.frame(st({ v: 0, ended: true })); const e3 = q.engine;
    check(made.length === 0 && e0.rpm === e0.idle && e1.rpm > e0.rpm && e1.rpm <= e1.redline && e1.gear > 1, `unheard, the engine still runs, for the gauges: ${Math.round(e0.rpm)} rpm, then ${Math.round(e1.rpm)} in gear ${e1.gear} at 108 km/h`);
    check(e2.rpm === e1.rpm && e2.gear === e1.gear && e3.rpm < 0.1 * e1.rpm, `it stands still in a pause and dies in a crash (${Math.round(e3.rpm)} rpm a second on)`); q.dispose(); check(carSound(CARS.rig).engine === null, "the truck, which has no voice, has no engine to show"); }
  const c = audioContext(true);
  s.frame(st({}));
  check(made.length <= 1 && count("source") === 0, "a context that is not yet running (no press) makes no engine");
  await c.resume();
  s.frame(st({ v: 30, throttle: 1 }));
  const src = made.find((n) => n.kind === "source" && n.loop);
  check(!!src && src.started, "with the context running the Hailstone's engine loop starts");
  for (let n = 0; n < 30; n++) s.frame(st({ v: 30, throttle: 1 }));
  const rpm = src.playbackRate.target * REF_RPM;
  check(Math.abs(s.engine.rpm - rpm) < 1, `the gauge's revs are the ones heard (${Math.round(s.engine.rpm)} and ${Math.round(rpm)})`);
  check(rpm > G.idle && rpm < G.redline, `its pitch follows the revs: ${Math.round(rpm)} rpm at 108 km/h, full throttle`);
  for (let n = 0; n < 30; n++) s.frame(st({ v: 10, throttle: 1 }));
  const rpmSlow = src.playbackRate.target * REF_RPM;
  check(Math.abs(rpmSlow - rpm) > 200, `and changes with the speed (${Math.round(rpmSlow)} rpm at 36 km/h)`);
  const master = made.find((n) => n.kind === "gain" && n.to.includes(c.destination)), lp = made.find((n) => n.kind === "filter" && n.type === "lowpass" && n.to.some((m) => m.kind === "gain"));
  const reaches = (n, to, seen = new Set()) => n === to || (!seen.has(n) && (seen.add(n), n.to.some((m) => reaches(m, to, seen)))), engine = made.find((n) => n.kind === "gain" && Math.abs(n.gain.target - (G.level[0] + G.level[1] * 1 + G.level[2] * ((s.engine.rpm - G.idle) / (G.redline - G.idle)))) < 0.01 && reaches(n, master));
  check(engine.gain.target > G.level[0] + 0.05, `under load the engine is louder than at idle (${engine.gain.target.toFixed(3)} against ${G.level[0].toFixed(3)})`);

  let o = count("osc");
  const whine = made.find((n) => n.kind === "osc" && n.type === "triangle");
  check(!!whine && whine.frequency.target > 500 && G.supercharger.ratio * G.redline < 2000, `the supercharger whines with the revs, never shrill (${whine ? Math.round(whine.frequency.target) : "no"} Hz now, ${Math.round(G.supercharger.ratio * G.redline)} Hz at the redline; Jay 17 December: "too high pitched at full throttle")`);
  check(TURBO.whistleHi < 3000, `a turbo's whistle tops out at ${TURBO.whistleHi} Hz, under 3 kHz`);
  o = count("osc");
  s.frame(st({ honkAt: 5 }));
  check(count("osc", 0) - o === VOICES.speed.horn.tones.length * VOICES.speed.horn.toots.length, `a honk sounds America's horn (${VOICES.speed.horn.tones.join(" and ")} Hz)`);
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
  const from = made.length, s = run("quattro");
  for (let n = 0; n < 240; n++) s.frame(st({ v: 22, throttle: 1 }));
  const wg = made.slice(from).find((n) => n.kind === "osc" && n.type === "sine")?.to[0];
  check(wg?.gain.target > 0.01, `the Spluga's turbo whistles under boost (whistle gain ${wg ? wg.gain.target.toFixed(4) : "none"})`);
  const before = count("source", from);
  s.frame(st({ v: 22, throttle: 0 }));
  check(count("source", from) === before + 1, "let go under boost, the blow-off valve hisses");
  const quiet = run("quattro"), q0 = made.length;
  for (let n = 0; n < 120; n++) quiet.frame(st({ v: 22, throttle: 0.05 }));
  quiet.frame(st({ v: 22, throttle: 0 }));
  check(count("source", q0) === 2, "with no boost built, letting go makes no hiss (only the engine's loop and the turbo's air)");
  s.dispose(); quiet.dispose();
}
{
  const from = made.length, s = run("citycar");
  for (let n = 0; n < 60; n++) s.frame(st({ v: 14, throttle: 1 }));
  const hp = made.slice(from).find((n) => n.kind === "filter" && n.type === "highpass");
  check(!!hp, "the Kestrel has its scream band");
  const p0 = count("source", from);
  for (let n = 0; n < 120; n++) s.frame(st({ v: 33, throttle: 0 }));
  check(count("source", from) - p0 >= 4, `a lift at speed crackles on the speaker (${count("source", from) - p0} bursts)`);
  const o0 = count("osc", from); s.frame(st({ throttle: 0.3, honkAt: 3 }));
  check(count("osc", from) - o0 === VOICES.handling.horn.toots.length, `its horn is a double toot (${VOICES.handling.horn.toots.length} toots)`);
  s.dispose();
}
{
  const from = made.length, s = run(RIG_ID);
  for (let n = 0; n < 30; n++) s.frame(st({ v: 30, throttle: 1, honkAt: n > 10 ? 4 : null }));
  check(count("source", from) === 0 && count("osc", from) === 0, "the rig, with no voice, makes no engine and no horn");
  s.dispose();
}
{   // the engines without one: no whine, no whistle and no rush of air
  for (const id of ["hatch", "countach"]) { const from = made.length, s = run(id); for (let n = 0; n < 120; n++) s.frame(st({ v: 30, throttle: 1 })); check(count("source", from) >= 1 && made.slice(from).filter((n) => n.kind === "osc").every((n) => n.type === "sawtooth" || n.stopped), `the ${CARS[id].name}, with neither turbo nor blower, makes no whistle or whine`); s.dispose(); }
}
{
  const from = made.length, s = run("airbrake");
  for (let n = 0; n < 240; n++) s.frame(st({ v: 40, throttle: 1 }));
  const sines = made.slice(from).filter((n) => n.kind === "osc" && n.type === "sine");
  check(sines.length === 2 && Math.abs(sines[1].frequency.target / sines[0].frequency.target - 0.94) < 0.01, `the Iseran's turbo is twin: two whistles (${sines.map((o) => Math.round(o.frequency.target)).join(" and ")} Hz)`);
  s.dispose();
  const t = run("widebody"), e = run("quattro");
  for (let n = 0; n < 240; n++) { t.frame(st({ v: 30, throttle: 1 })); e.frame(st({ v: 22, throttle: 1 })); }
  const k = made.length;
  t.frame(st({ v: 30, throttle: 0 }));
  const kt = made.length;
  e.frame(st({ v: 22, throttle: 0 }));
  const steps = (a, b) => made.slice(a, b).filter((n) => n.kind === "gain" && n.gain.sets > 0).reduce((m, n) => Math.max(m, n.gain.sets), 0);
  const ft = steps(k, kt), fe = steps(kt);
  check(ft > 8 && fe > 0 && fe < 4, `the Lanner's blow-off flutters on a lift and the Spluga's, a class down, does not (${ft} against ${fe} steps in the hiss)`);
  t.dispose(); e.dispose();
}

{   // every car on the speaker: as it comes, with the engine's parts on, and with a race exhaust, in the garage and on the road, a browser taking every number it is given
  const { benchEngine } = await import("../src/game/benchsound.js"), race = { header: "header-41", mid: "mid-straight", muffler: "muffler-can" }, bad = []; let ran = 0;
  for (const id of voiced) for (const engine of [0, 3]) for (const exhaust of [null, race]) {
    try { const car = tunedCar(id, { engine, brakes: 0, handling: 0, exhaust }), s = carSound(car); for (const [v, throttle, n] of [[0, 0, 5], [15, 1, 60], [car.top, 1, 60], [car.top, 0, 60], [12, 1, 20]]) for (let k = 0; k < n; k++) s.frame(st({ v, throttle })); s.dispose();
      const b = benchEngine(car, exhaust ?? undefined); let top = 0; for (let k = 0; k < 150; k++) top = Math.max(top, b.frame(1, 1 / 60).rpm); b.stop(); if (!(top > 0.8 * voiceOf(car).redline)) bad.push(`${id} revs to ${Math.round(top)}`); ran++; } catch (e) { bad.push(`${id} ${engine} ${exhaust ? "race" : "stock"}: ${e.message}`); } }
  check(bad.length === 0 && ran === 4 * voiced.length, `all ${voiced.length} cars, stock and tuned, on the road and revved in the garage, give the browser nothing it refuses (${ran} runs)${bad.length ? `: ${bad.slice(0, 4).join("; ")}` : ""}`);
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
