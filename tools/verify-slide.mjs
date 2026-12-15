/* =====================================================================
   WRECKS THAT SLIDE AND SPIN (sim/wreck.js; Jay, 15 December: "see how crazy the crash ends up being (we can exaggerate this)"). What is held:
     1. THE MODEL: a car at rest hit from behind leaves at the average of the two velocities plus the shove, turns, slows at WRECK.MU and
        stops; its spin dies away; a slow wreck settles and stays settled.
     2. THE POSE: crossing.js poseOf and carriedPose read a sliding wreck from its slide, carried along its own velocity and spin.
     3. ONLY AFTER THE END: no car slides while an Endless run is on, the sim's own step never starts a slide, and nothing but
        endless.js calls slideWrecks, so the rounds and verify-crashes (a wreck stops where it hit, DECISIONS 5.12) are as they were.
     4. AT THE END: the car the player hit slides off from where it was hit and turns, on every seed.
     5. BIGGER PILEUPS: over seeds 1-8 at waves 1 and 5, watching hands off for 20 s, the traffic adds at least one crash of its own on
        most runs. Measured 15 December, WRECK.MU 4.5: 8 of 8 and 7 of 8 [M]; with slideWrecks doing nothing, 3 of 8 and 0 of 8 [M].
        Held at 5 of 8 each.
   Sabotaged once (15 December): slideWrecks returning the world unchanged failed 2, 4 and 5.
     6. THE LOG: every crash logged during the watch has a car that crashed at that moment; two old wrecks touching are not logged.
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
  const sl = startSlide(car, { ...car, vx: 0, vy: 0 }, { x: -4, y: 0.6, vx: 30, vy: 0 });
  const push = Math.hypot(4, 0.6), kick = WRECK.KICK * 30;
  check(Math.abs(sl.vx - (15 + kick * 4 / push)) < 1e-9 && Math.abs(sl.vy - kick * -0.6 / push) < 1e-9, `it leaves at the average, 15 m/s, plus the shove away from the other car: (${f1(sl.vx)}, ${f1(sl.vy)}) m/s`);
  check(Math.abs(Math.abs(sl.w) - Math.min(WRECK.SPIN_MAX, WRECK.SPIN * 30)) < 1e-9, `it turns at ${f1(Math.abs(sl.w))} deg/s`);
  const sp0 = Math.hypot(sl.vx, sl.vy), s1 = slideStep(sl);
  check(Math.abs(Math.hypot(s1.vx, s1.vy) - (sp0 - WRECK.MU * DT)) < 1e-9, `one tick slows it by WRECK.MU x DT`);
  let s = sl, n = 0;
  while ((s.vx || s.vy || s.w) && n++ < 60 / DT) s = slideStep(s);
  const travel = Math.hypot(s.x, s.y), most = (sp0 * sp0) / (2 * WRECK.MU) + sp0 * DT;
  check(!s.vx && !s.vy && !s.w, `it stops, after ${f1(n * DT)} s`);
  check(travel > 0.8 * most && travel <= most, `it slides ${f1(travel)} m, as far as its speed and WRECK.MU allow (${f1(most)} m at most)`);
  check(Math.abs(s.rot) > 90, `it has turned ${f1(Math.abs(s.rot))} degrees`);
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
    for (let n = 0; !es.end && n < 120 / DT; n++) { es = enTick(es, { steer: 0, slider: 1, signal: null }); ticks++; if (!es.end && es.world.actors.some((a) => a.slide)) slidOn++; }
  }
  check(slidOn === 0, `no car slides while the run is on (${ticks} ticks over 4 runs)`);
  let w = crashed(2).world;
  const wrecks = w.actors.filter((a) => a.crash).length;
  for (let i = 0; i < 100; i++) w = step(w);
  check(wrecks > 0 && !w.actors.some((a) => a.slide && !a.crash), "the sim's own step starts no slide");
  const callers = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.(js|jsx)$/.test(e.name) && /\bslideWrecks\s*\(/.test(fs.readFileSync(p, "utf8"))) callers.push(p); } };
  walk(new URL("../src", import.meta.url).pathname);
  const names = callers.map((p) => p.replace(/.*\/src\//, "src/")).sort();
  check(names.join() === "src/game/endless.js,src/sim/wreck.js", `slideWrecks is called from endless.js only (${names.join(", ")})`);
}

console.log("4. AT THE END, 5. BIGGER PILEUPS, 6. THE LOG");
for (const wave of [1, 5]) {
  let slid = 0, more = 0, badLog = 0, runs = 0;
  const notes = [];
  for (let seed = 1; seed <= 8; seed++) {
    let es = crashed(seed, wave);
    if (es.end?.why !== "contact") { notes.push(`${seed}: no crash`); continue; }
    runs++;
    const hit = (es.world.crashes ?? []).filter((c) => c.a === "player" || c.b === "player").at(-1);
    const id = hit && (hit.a === "player" ? hit.b : hit.a);
    const at = id != null ? es.world.actors.find((a) => a.id === id) : null;
    const p0 = at?.slide ? { x: at.slide.x, y: at.slide.y, rot: at.slide.rot } : null;
    const t0 = es.world.t;
    let wrecks = new Set(es.world.actors.filter((a) => a.crash).map((a) => a.id));
    for (let i = 0; i < 20 / DT; i++) {
      es = enTick(es, HANDS_OFF);
      for (const c of (es.world.crashes ?? []).filter((x) => x.t === es.world.t)) {
        const newly = [c.a, c.b].some((x) => x === "player" ? false : !wrecks.has(x) && es.world.actors.find((a) => a.id === x)?.crash?.t === es.world.t);
        if (!newly && c.a !== "player" && c.b !== "player") badLog++;
      }
      wrecks = new Set(es.world.actors.filter((a) => a.crash).map((a) => a.id));
    }
    const now = id != null ? es.world.actors.find((a) => a.id === id)?.slide : null;
    const moved = p0 && now ? Math.hypot(now.x - p0.x, now.y - p0.y) : 0, turned = p0 && now ? Math.abs(now.rot - p0.rot) : 0;
    if (moved > 3 && turned > 20) slid++;
    const added = (es.world.crashes ?? []).filter((c) => c.t > t0).length;
    if (added) more++;
    notes.push(`${seed}: hit car ${f1(moved)} m, ${f1(turned)} deg; ${added} more`);
  }
  console.log(`   wave ${wave}: ${notes.join(" | ")}`);
  check(runs === 8 && slid === runs, `wave ${wave}: the car the player hit slid more than 3 m and turned more than 20 degrees on ${slid} of ${runs} runs`);
  check(more >= 5, `wave ${wave}: the traffic added a crash of its own on ${more} of ${runs} runs (at least 5)`);
  check(badLog === 0, `wave ${wave}: no crash logged between two old wrecks (${badLog})`);
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
