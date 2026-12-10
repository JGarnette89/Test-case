/* SLICE 28: THE SIDE-STEP AT SPEED (Endless). Lines 1-5 of the spec's section 3, and the measurements of section 2. Run through verify-endless section 16.
   REVISED AT SLICE 33 (Jay, 9 December: "Release stops the slide"): a car's run in Endless no longer sends the side-step, because its sideways motion is now the controller's command itself (src/game/sideways.js). The side-step's
   functions (strafeTarget, strafeEase) and the sim's `strafe` input are kept, so lines 1 to 4 now measure them through a local copy of the OLD input line (the shaped steer, the lane assist and the eased side-step through stepDriver, the world
   frozen) and say so; line 5 and a new line 6 state that Endless's own tick sends none. Nothing here was deleted silently.
   Expectations are restated here: the side-step is the shaped steer x 2.5 m/s x a ramp (0 at 100 km/h, 1 at 300 km/h) x (the car's grip / 6.0), eased with a 0.25 s time constant [invented, for Jay].
   Every negative assertion has its case-arose line directly above it. */
import { readFileSync } from "node:fs";
import { newEndless, enTick, strafeEase, strafeTarget } from "../../src/game/endless.js";
import { CARS, inputsOf } from "../../src/game/cars.js";
import { newPlayer, stepPlayerOn } from "../../src/sim/player.js";
import { stepDriver, driverPose } from "../../src/sim/drive.js";
import { DT } from "../../src/sim/crossing.js";
import { ASSIST_LOW } from "../../src/game/highway.js";

const GRIP_REF = 6.0, SMAX = 2.5, TAU = 0.25;   // restated, [invented, for Jay] (GRIP_REF is the sim's GRIP)
const ramp = (v) => Math.max(0, Math.min(1, (v - 100 / 3.6) / (300 / 3.6 - 100 / 3.6)));   // [invented, for Jay]
const shape = (s) => 0.5 * s + 0.5 * s ** 3;
const kmh = (x) => x / 3.6;

/* The player's car held at `v` m/s with the wheel at `steer` for n ticks, two ways from the same start: through Endless's own tick (the side-step in), and through the sim's stepDriver with the inputs Endless
   would send MINUS the side-step (the world frozen: the traffic does not move the player's offset). Returns both traces and the drawn poses. */
export function pair(id, v, steer, n) {
  const car = CARS[id];
  let es = newEndless(1, { car: id });
  es = { ...es, me: { ...es.me, v } };
  let a = es.me, st = 0, b = es.me;
  const world = es.world, A = [a], B = [b], PA = [driverPose(a, world.course)], PB = [driverPose(b, world.course)], S = [0];
  for (let i = 0; i < n; i++) {
    /* A: the OLD input line, copied from 7e8fcef (what Endless sent before slice 33): the shaped steer, the lane assist, and the eased side-step */
    st = strafeEase(st, strafeTarget(car, v, shape(steer)), DT);
    a = stepDriver({ ...a, signal: null }, { steer: shape(steer), slider: 0, assist: ASSIST_LOW, ...inputsOf(car, v), strafe: st }, world, DT);
    a = { ...a, v };
    b = stepDriver({ ...b, signal: null }, { steer: shape(steer), slider: 0, assist: ASSIST_LOW, ...inputsOf(car, v) }, world, DT);
    b = { ...b, v };
    A.push(a); B.push(b); S.push(st); PA.push(driverPose(a, world.course)); PB.push(driverPose(b, world.course));
  }
  return { A, B, PA, PB, S };
}
const hyp = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
/* what the eased side-step adds to the offset over n ticks, stated from the spec: sum of strafe_k x dt, strafe_k the first-order approach to the target (a discrete exponential, per tick) */
const expectAdded = (id, v, steer, n) => { let s = 0, add = 0; const tgt = shape(steer) * SMAX * ramp(v) * (CARS[id].grip / GRIP_REF); for (let i = 0; i < n; i++) { s += (tgt - s) * (1 - Math.exp(-DT / TAU)); add += s * DT; } return add; };

export function measure() {
  /* the lane change by slice 26's bang-bang instrument [instrument], at 90% of top, with and without the side-step; and the sideways distance in the first 0.5 s of full steer */
  const out = {};
  const DT2 = 0.005, FLAT = { length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6 };
  for (const id of ["longtail", "aero", "fastback"]) {
    const car = CARS[id], v = 0.9 * car.top, tgt = (steer) => shape(steer) * SMAX * ramp(v) * (car.grip / GRIP_REF);
    const lane = (withStrafe) => {
      const run = (n1) => {
        let me = { ...newPlayer(0, 0, 0), v }, n = 0, st = 0;
        const step = (steer) => { if (withStrafe) st += (tgt(steer) - st) * (1 - Math.exp(-DT2 / TAU)); me = stepPlayerOn(me, { steer: shape(steer), slider: 0, assist: 0, ...inputsOf(car, v), ...(withStrafe ? { strafe: st } : {}) }, FLAT, DT2); me = { ...me, v }; n++; };
        for (let i = 0; i < n1; i++) step(1);
        while (me.psi > 0 && n < 4000) step(-1);
        return { y: Math.abs(me.off), psi: Math.abs(me.psi), t: n * DT2 };
      };
      let lo = 1, hi = 1000;
      if (run(hi).y < 3.6) return NaN;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (run(mid).y >= 3.6) hi = mid; else lo = mid + 1; }
      const r = run(lo);
      return r.psi < Math.PI / 180 ? r.t : NaN;
    };
    const half = (withStrafe) => { let me = { ...newPlayer(0, 0, 0), v }, st = 0; for (let i = 0; i < 0.5 / DT2; i++) { if (withStrafe) st += (tgt(1) - st) * (1 - Math.exp(-DT2 / TAU)); me = stepPlayerOn(me, { steer: 1, slider: 0, assist: 0, ...inputsOf(car, v), ...(withStrafe ? { strafe: st } : {}) }, FLAT, DT2); me = { ...me, v }; } return me.off; };
    out[id] = { kmh: v * 3.6, laneWithout: lane(false), laneWith: lane(true), halfWithout: half(false), halfWith: half(true) };
  }
  return out;
}

export function strafeChecks(check) {
  const V80 = kmh(80);
  /* 1. NOTHING BELOW 100 KM/H */
  {
    const r = pair("longtail", V80, 1, 40);
    const psi = Math.max(...r.A.map((m) => Math.abs(m.psi))), vmin = Math.min(...r.A.slice(1).map((m) => m.v));
    check(vmin >= V80 - 1e-6 && Math.abs(r.A[40].steer) === 1 && psi > 0.005, `the case arose: the Longtail held at ${(vmin * 3.6).toFixed(1)} km/h with full steer held for 2 s turned its nose ${psi.toFixed(4)} rad  [M, this run]`);
    check(r.S.every((x) => x === 0), "LINE 1: at 80 km/h the side-step is exactly 0 on every tick");
    check(r.A.every((m, i) => m.off === r.B[i].off && m.psi === r.B[i].psi && m.s === r.B[i].s) && r.PA.every((p, i) => p.x === r.PB[i].x && p.y === r.PB[i].y), "...and the car's offset, heading, place and drawn pose equal a run with no side-step, tick for tick (40 ticks)");
  }
  /* 2. THE LONGTAIL AT 90% OF TOP, FULL STEER, 0.5 s */
  const V90 = 0.9 * CARS.longtail.top, n10 = Math.round(0.5 / DT);
  const L = pair("longtail", V90, 1, n10);
  const dWith = L.A[n10].off - L.A[0].off, dWithout = L.B[n10].off - L.B[0].off, want = expectAdded("longtail", V90, 1, n10);
  check(CARS.longtail.top > 0 && Math.abs(L.A[n10].steer) === 1 && L.S[n10] > 0, `the case arose: the Longtail at ${(V90 * 3.6).toFixed(0)} km/h with full steer for 0.5 s has a side-step of ${L.S[n10].toFixed(3)} m/s by the end  [M, this run]`);
  console.log(`      Longtail, 0.5 s of full steer at 90% of top: sideways ${dWithout.toFixed(3)} m without the side-step, ${dWith.toFixed(3)} m with  [M, this run]; the side-step adds ${(dWith - dWithout).toFixed(4)} m against ${want.toFixed(4)} m from its target and the 0.25 s ease [D: from 2.5 m/s x ramp 1 x ${(CARS.longtail.grip / GRIP_REF).toFixed(4)}]`);
  check(dWith > dWithout + 0.1, `LINE 2: the sideways distance in 0.5 s is greater with the side-step (${dWith.toFixed(3)} m) than without (${dWithout.toFixed(3)} m) by at least 0.1 m  [M, this run; the 0.1 m is the bar's own, invented]`);
  check(Math.abs(dWith - dWithout - want) < 1e-6, `...and by what the spec's arithmetic gives for the eased target (${want.toFixed(4)} m) to 1 micrometre`);
  /* 3. THE AERO STEPS MORE THAN THE LONGTAIL, same speed and steer */
  const VA = 0.9 * CARS.aero.top, LT = pair("longtail", VA, 1, n10), AE = pair("aero", VA, 1, n10);
  const addL = LT.A[n10].off - LT.B[n10].off, addA = AE.A[n10].off - AE.B[n10].off;
  check(addL > 0.1 && addA > 0.1, `the case arose: at ${(VA * 3.6).toFixed(0)} km/h both cars side-step (Longtail ${addL.toFixed(3)} m, Aero ${addA.toFixed(3)} m added in 0.5 s)  [M, this run]`);
  check(addA > addL && CARS.aero.grip > CARS.longtail.grip, `LINE 3: the Aero (grip ${CARS.aero.grip}) side-steps more than the Longtail (grip ${CARS.longtail.grip}) at the same speed and steer: ${addA.toFixed(3)} m against ${addL.toFixed(3)} m, ratio ${(addA / addL).toFixed(3)} against grip ratio ${(CARS.aero.grip / CARS.longtail.grip).toFixed(3)}  [M, this run]`);
  /* 4. THE REAL POSITION MOVES */
  const poseMove = hyp(L.PA[n10], L.PB[n10]);
  check(dWith - dWithout > 0.1, `the case arose: the offset differs by ${(dWith - dWithout).toFixed(4)} m after 0.5 s  [M, this run]`);
  check(Math.abs(poseMove - (dWith - dWithout)) < 1e-6, `LINE 4a: the drawn pose (driverPose) is ${poseMove.toFixed(6)} m from the pose of the run with no side-step, equal to the offset's ${(dWith - dWithout).toFixed(6)} m  [M, this run]`);
  return { L, AE, LT };
}

/* LINE 4b: contact with a car placed beside the player, on the contact scene (tools/lib/contact-scene.mjs): the player stands at an offset where it just clears a car in its lane; a tick with a side-step carries it into it, the same tick without does not. */
export async function strafeContact(check) {
  const S = await import("./contact-scene.mjs");
  const other = { ...S.carAt(S.base, "beside", 400, 0), }, at = (off) => ({ ...S.playerHere(400, 0, { off }) });
  const touch = (strafe) => { const me = stepDriver(at(2.0), { steer: 0, slider: 0, assist: 0, ...(strafe ? { strafe } : {}) }, S.base, DT); return { me, hit: S.strike(me, other).fresh?.length > 0 || (S.strike(me, other).world?.crashes?.length ?? 0) > 0, pose: driverPose(me, S.base.course) }; };
  const none = touch(0), clear = S.strike(at(2.0), other), carried = touch(-8);
  const clearHit = clear.fresh?.length > 0 || (clear.world?.crashes?.length ?? 0) > 0;
  check(!clearHit && !none.hit && Math.abs(none.me.off - 2.0) < 1e-9, `the case arose: with no side-step the player at offset 2.0 m beside a car in the lane touches nothing (${none.hit ? "touched" : "clear"}), offset ${none.me.off.toFixed(3)}  [M, this run]`);
  check(Math.abs(carried.me.off - (2.0 - 8 * DT)) < 1e-9 && carried.hit, `LINE 4b: a tick with a side-step of -8 m/s carries the player ${(2.0 - carried.me.off).toFixed(3)} m sideways to offset ${carried.me.off.toFixed(3)} and the contact fires (${carried.hit ? "touched" : "clear"})  [M, this run]`);
  return { carried, none };
}

/* 5. TODAY'S CAR IS UNTOUCHED */
export function untouched(check) {
  const dir = new URL("../../src/game/", import.meta.url);
  const files = ["round.js", "rounds.js", "highway.js", "autopilot.js", "merge.js", "HighwayRun.js", "boost.js"];
  const hits = files.filter((f) => /strafe/i.test(readFileSync(new URL(f, dir), "utf8")));
  check(files.every((f) => readFileSync(new URL(f, dir), "utf8").length > 500), `the case arose: ${files.length} files were read, each over 500 characters`);
  check(hits.length === 0, `LINE 5: none of ${files.join(", ")} mentions strafe (found in: ${hits.join(", ") || "none"})`);
  const ends = readFileSync(new URL("endless.js", dir), "utf8");
  const tick = ends.slice(ends.indexOf("export function enTick"), ends.indexOf("/* THE HORN: the target"));
  check(tick.length > 300 && !/strafe\s*[,}]/.test(tick.replace(/\/\*[\s\S]*?\*\//g, "")), `LINE 6 (slice 33): Endless's tick sends the sim no side-step, for a car or for none: the input to stepDriver has no strafe key (${tick.length} characters of enTick read, comments removed)  [source text]`);
  let cs = newEndless(1, { car: "aero" }); cs = { ...cs, me: { ...cs.me, v: 0.9 * CARS.aero.top } };
  /* REVISED AT AMENDMENT 1 (the soft wall): the run starts in the outermost right lane, where a held push RIGHT is capped to nothing, so the full steer here is LEFT (the nose turns by the same amount the other way; 1 s covers 3.4 m of the 4.6 m before the wall) */
  let sMax = 0; for (let i = 0; i < 20; i++) { cs = enTick({ ...cs, end: null }, { steer: -1, slider: 0 }); cs = { ...cs, me: { ...cs.me, v: 0.9 * CARS.aero.top } }; sMax = Math.max(sMax, Math.abs(cs.strafe)); }
  check(Math.abs(cs.me.psi) > 0.01 && cs.me.v > 50, `the case arose: the Aero at ${(cs.me.v * 3.6).toFixed(0)} km/h held full steer for 1 s and turned its nose ${cs.me.psi.toFixed(3)} rad  [M, this run]`);
  check(sMax === 0, "LINE 6 (slice 33): and a car's run reports a side-step of exactly 0 on every tick of it (it sent none)");
  let es = { ...newEndless(1), car: null }; for (let i = 0; i < 10; i++) es = enTick(es, { steer: 1, slider: 1 });   // 0.5 s: two seconds of full steer left the road and slowed the car to 8 m/s on the first try (an instrument fault of this line, revised before any other run)
  check(es.me.v > 20 && Math.abs(es.me.steer) === 1, `the case arose: a run with no car (today's car) held full steer for 0.5 s at ${es.me.v.toFixed(1)} m/s  [M, this run]`);
  check(es.strafe === 0, "and its side-step is exactly 0 (a run)");
}
export { strafeEase };
