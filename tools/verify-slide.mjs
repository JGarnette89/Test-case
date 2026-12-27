/* =====================================================================
   WRECKS THAT SLIDE AND SPIN (sim/wreck.js; Jay, 15 December: "see how crazy the crash ends up being (we can exaggerate this)"; and
   later that day: the hit car flies off "as if it has lost all friction", the driver should brake, the pileups are "almost 0", traffic
   behind could react a little late). What is held:
     1. THE MODEL: a hit car keeps KEEP of its own velocity, plus PUSH of the other car's closing speed and a shove away from it, and turns; its
        tyres take the sideways speed at GRIP; along the way it points it slows at ROLL, then at BRAKE once the driver has gathered their
        wits (WITS s); it never speeds up after the hit, stops within what those allow, its spin dies away and a still wreck stays still.
     2. THE POSE: crossing.js poseOf and carriedPose read a sliding wreck from its slide, carried along its own velocity and spin.
     3. ONLY AFTER THE END: no car slides and nobody sees late while an Endless run is on, the sim's own step never starts a slide, and
        nothing but endless.js calls slideWrecks, so the rounds and verify-crashes (a wreck stops where it hit, DECISIONS 5.12) are as
        they were.
     4. AT THE END, A BLOCKAGE (Jay, having played it: "The car needs to cause a blockage on the road, the player car too"): the car the
        player hit slides off from where it was hit and turns, on every seed, and stops within 25 m of there; the player's car slides
        too, turns more than 45 degrees and stops within 20 m. Measured 15 December over waves 1 and 5: the hit car 10 to 18 m, the
        player's 5 to 12 m [M]; the hit car 82 to 168 m before any of this, 49 to 78 m with grip alone [M].
     5. PILEUPS IN VIEW: over seeds 1-8 at waves 1 and 5, watching hands off for 20 s, the traffic adds a crash of its own within 60 m of
        the player's car (what the watch camera shows) on most runs. Measured 15 December with the blockage: 7 of 8 at wave 1 and 8 of 8
        at wave 5, 38 and 50 crashes in view [M]; before any of this 5 of 8 and 3 of 8, 5 and 3 crashes [M]. Held at 6 of 8 each.
     6. THE LOG: every crash logged during the watch has a car that crashed at that moment; two old wrecks touching are not logged.
     7. SEEN LATE: the same 20 s with the late sighting taken away (world.lateAfterCrash cleared each tick) gives fewer crashes in view.
        Measured at wave 1: 38 with it, 6 without [M].
   Sabotaged once each (15 December): slideStep braking at ROLL throughout failed 1 and 4; asNoticed ignoring lateAfterCrash failed 5
   and 7; endless.js not handing the player's slide to the driver failed 4 (the player's car) at both waves.
   Usage: node tools/verify-slide.mjs
   ===================================================================== */
import fs from "node:fs";
import { WRECK, startSlide, slideStep } from "../src/sim/wreck.js";
import { slidePose } from "../src/sim/slidepose.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { HANDS_OFF } from "../src/game/watch.js";
import { DT, step, poseOf, carriedPose, carriedWorld } from "../src/sim/crossing.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const f1 = (x) => x.toFixed(1);

console.log("1. THE MODEL");
{
  const car = { x: 0, y: 0, z: 0, rot: 0, length: 4.6, width: 1.8, height: 1.5 };
  const sl = startSlide(car, { ...car, vx: 25, vy: 0 }, { x: -4, y: 0.6, vx: 40, vy: 0 });
  const d = Math.hypot(4, 0.6), kick = WRECK.KICK * 15;
  check(Math.abs(sl.vx - (WRECK.KEEP * 25 + WRECK.PUSH * 15 + kick * 4 / d)) < 1e-9 && Math.abs(sl.vy - kick * -0.6 / d) < 1e-9, `hit at 15 m/s closing, a car going 25 m/s leaves at (${f1(sl.vx)}, ${f1(sl.vy)}) m/s: KEEP of its own speed, PUSH of the closing speed and the shove`);
  check(Math.abs(Math.abs(sl.w) - Math.min(WRECK.SPIN_MAX, WRECK.SPIN * 15)) < 1e-9, `it turns at ${f1(Math.abs(sl.w))} deg/s`);
  const bare = { ...car, vx: 20, vy: 0, w: 0, age: 0 };
  check(Math.abs(slideStep(bare).vx - (20 - WRECK.ROLL * DT)) < 1e-9, "going straight, the first tick slows it by ROLL (the driver has not acted yet)");
  check(Math.abs(slideStep({ ...bare, age: WRECK.WITS }).vx - (20 - WRECK.BRAKE * DT)) < 1e-9, "after WITS s it slows by BRAKE (the driver brakes)");
  const across = slideStep({ ...bare, vx: 0, vy: 10 });
  check(Math.abs(across.vy - (10 - WRECK.GRIP * DT)) < 1e-9, "going sideways, the tyres take GRIP of it a tick");
  const both = slideStep({ ...bare, vx: 20, vy: 10, age: WRECK.WITS }), took = Math.hypot(20 - both.vx, 10 - both.vy) / DT;
  check(took <= WRECK.GRIP + 1e-9, `never more than GRIP in all: ${f1(took)} m/s2`);
  const sp0 = Math.hypot(sl.vx, sl.vy);
  let s = sl, n = 0, rose = 0;
  while ((s.vx || s.vy || s.w) && n++ < 60 / DT) { const t = slideStep(s); if (Math.hypot(t.vx, t.vy) > Math.hypot(s.vx, s.vy) + 1e-9) rose++; s = t; }
  const travel = Math.hypot(s.x, s.y), most = sp0 * (WRECK.WITS + DT) + (sp0 * sp0) / (2 * Math.min(WRECK.BRAKE, WRECK.GRIP));
  check(rose === 0, "it never speeds up after the hit");
  check(!s.vx && !s.vy && !s.w, `it stops, after ${f1(n * DT)} s`);
  check(travel > 3 && travel <= most, `it slides ${f1(travel)} m, within what its speed, WITS and the brakes allow (${f1(most)} m)`);
  check(Math.abs(s.rot) > 45, `it has turned ${f1(Math.abs(s.rot))} degrees`);
  check(slideStep(s) === s, "a wreck at rest stays as it is");
  const zero = startSlide(car, { ...car, vx: 0, vy: 0 }, { x: -4, y: 0, vx: 0, vy: 0 });
  check(!zero.vx && !zero.vy && !zero.w, "two cars at rest give no slide");
}

console.log("2. THE POSE");
const crashed = (seed, wave = 1) => { let es = newEndless(seed, { wave }); for (let n = 0; !es.end && n < 120 / DT; n++) es = enTick(es, { steer: 0, slider: 1, signal: null }); return es; };
{
  let es = crashed(3);
  for (let i = 0; i < 10; i++) es = enTick(es, HANDS_OFF);
  const a = es.world.actors.find((x) => x.slide);
  check(!!a, "a car slides after the crash");
  if (a) {
    const p = poseOf(es.world, a), q = slidePose(a.slide);
    check(p.x === q.x && p.y === q.y && p.rot === q.rot && p.length === a.slide.length, "poseOf reads the slide");
    const c = carriedPose(carriedWorld(es.world, 0.03), a, 0.03);
    check(Math.abs(c.x - (q.x + a.slide.vx * 0.03)) < 1e-9 && Math.abs(c.rot - (q.rot + a.slide.w * 0.03)) < 1e-9, "carriedPose carries it along its own velocity and spin");
  }
}

console.log("3. ONLY AFTER THE END");
{
  let slidOn = 0, ticks = 0;
  for (const seed of [1, 2, 3, 4]) {
    let es = newEndless(seed, { wave: 5 });
    for (let n = 0; !es.end && n < 120 / DT; n++) { es = enTick(es, { steer: 0, slider: 1, signal: null }); ticks++; if (!es.end && (es.world.actors.some((a) => a.slide) || es.world.lateAfterCrash)) slidOn++; }
  }
  check(slidOn === 0, `no car slides and nobody sees late while the run is on (${ticks} ticks over 4 runs)`);
  let w = crashed(2).world;
  const wrecks = w.actors.filter((a) => a.crash).length, had = new Set(w.actors.filter((a) => a.slide).map((a) => a.id));
  for (let i = 0; i < 100; i++) w = step(w);
  check(wrecks > 0 && !w.actors.some((a) => a.slide && !had.has(a.id)), "the sim's own step starts no slide");
  const callers = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.(js|jsx)$/.test(e.name) && /\bslideWrecks\s*\(/.test(fs.readFileSync(p, "utf8"))) callers.push(p); } };
  walk(new URL("../src", import.meta.url).pathname);
  const names = callers.map((p) => p.replace(/.*\/src\//, "src/")).sort();
  /* REVISED 26 December 2026, on the two-phone proof's own branch: the shared road (src/together/room.js) steps Endless's traffic for several people, and its wrecks slide as Endless's do */
  check(names.join() === "src/game/endless.js,src/sim/wreck.js,src/together/room.js", `slideWrecks is called for Endless only, its own run and the shared road (${names.join(", ")})`);
}

console.log("4. AT THE END, 5. PILEUPS IN VIEW, 6. THE LOG, 7. SEEN LATE");
const VIEW = 60;
/* Hands off for 20 s after the crash: the hit car's travel and turn, the traffic's new crashes and those within VIEW of the player's car. */
function watch(es, { late = true } = {}) {
  const hit = (es.world.crashes ?? []).filter((c) => c.a === "player" || c.b === "player").at(-1);
  const id = hit && (hit.a === "player" ? hit.b : hit.a);
  const at = id != null ? es.world.actors.find((a) => a.id === id) : null;
  const p0 = at?.slide ? { x: at.slide.x, y: at.slide.y, rot: at.slide.rot } : null;
  const t0 = es.world.t, pm0 = es.me.slide ? { ...es.me.slide } : null;
  let wrecks = new Set(es.world.actors.filter((a) => a.crash).map((a) => a.id)), badLog = 0, inView = 0;
  for (let i = 0; i < 20 / DT; i++) {
    if (!late) es = { ...es, world: { ...es.world, lateAfterCrash: undefined } };
    es = enTick(es, HANDS_OFF);
    const me = poseOf(es.world, es.world.actors.find((a) => a.player));
    for (const c of (es.world.crashes ?? []).filter((x) => x.t === es.world.t)) {
      const newly = [c.a, c.b].some((x) => x === "player" ? false : !wrecks.has(x) && es.world.actors.find((a) => a.id === x)?.crash?.t === es.world.t);
      if (!newly && c.a !== "player" && c.b !== "player") badLog++;
      if (Math.hypot(c.at.x - me.x, c.at.y - me.y) <= VIEW) inView++;
    }
    wrecks = new Set(es.world.actors.filter((a) => a.crash).map((a) => a.id));
  }
  const now = id != null ? es.world.actors.find((a) => a.id === id)?.slide : null;
  const m0 = pm0, m1 = es.me.slide;
  return { meMoved: m0 && m1 ? Math.hypot(m1.x - m0.x, m1.y - m0.y) : Infinity, meTurned: m0 && m1 ? Math.abs(m1.rot - m0.rot) : 0, moved: p0 && now ? Math.hypot(now.x - p0.x, now.y - p0.y) : 0, turned: p0 && now ? Math.abs(now.rot - p0.rot) : 0, added: (es.world.crashes ?? []).filter((c) => c.t > t0).length, inView, badLog };
}
for (const wave of [1, 5]) {
  let slid = 0, near = 0, mine = 0, seen = 0, badLog = 0, runs = 0, withLate = 0, without = 0;
  const notes = [];
  for (let seed = 1; seed <= 8; seed++) {
    const es = crashed(seed, wave);
    if (es.end?.why !== "contact") { notes.push(`${seed}: no crash`); continue; }
    runs++;
    const r = watch(es);
    if (r.moved > 3 && r.turned > 20) slid++;
    if (r.moved <= 25) near++;
    if (r.meMoved <= 20 && r.meTurned > 45) mine++;
    if (r.inView) seen++;
    badLog += r.badLog;
    if (wave === 1) { withLate += r.inView; without += watch(es, { late: false }).inView; }
    notes.push(`${seed}: hit car ${f1(r.moved)} m, ${f1(r.turned)} deg; mine ${f1(r.meMoved)} m, ${f1(r.meTurned)} deg; ${r.added} more, ${r.inView} in view`);
  }
  console.log(`   wave ${wave}: ${notes.join(" | ")}`);
  check(runs === 8 && slid === runs, `wave ${wave}: the car the player hit slid more than 3 m and turned more than 20 degrees on ${slid} of ${runs} runs`);
  check(near === runs, `wave ${wave}: it stopped within 25 m of where it was hit on ${near} of ${runs} runs`);
  check(mine === runs, `wave ${wave}: the player's car slid, turned more than 45 degrees and stopped within 20 m on ${mine} of ${runs} runs`);
  check(seen >= 6, `wave ${wave}: the traffic added a crash of its own within ${VIEW} m of the player's car on ${seen} of ${runs} runs (at least 6)`);
  check(badLog === 0, `wave ${wave}: no crash logged between two old wrecks (${badLog})`);
  if (wave === 1) check(withLate > without, `wave 1: crashes in view with the late sighting ${withLate}, without it ${without}`);
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
