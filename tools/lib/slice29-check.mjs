/* =====================================================================
   SLICE 29 (WORK-game-slice29; Jay, 8 December: "fully braking will still hit a car that is at the very top of the screen, basically unavoidable"): BRAKING YOU CAN ALWAYS USE. Run from verify-endless section 17; alone: `node tools/lib/slice29-run.mjs`.
   THE BAR [invented, for Jay, from his "basically unavoidable"], for every one of the fifteen cars at every speed up to its top: a STOPPED car first appears at the top-centre of the screen (below the HUD's distance pill, see HUD_BOTTOM);
   the player reacts after T_REACT s holding speed; then holds full brake; and stops short of it. The deceleration is the sim's own (stepPlayerOn with the car's inputs, DT 0.05 s), not v^2/2a by hand.
   Every negative line has its case-arose line directly above it (CLAUDE.md item 3). Every number is marked [M] (a run printed it), [D], [invented, for Jay], [Jay] or [instrument].
   ===================================================================== */
import { hudRows, hudSides } from "../../src/game/layout.js";
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS, TIERS, inputsOf, driveAt, brakeAt, V_REF } from "../../src/game/cars.js";
import { endlessZoom } from "../../src/game/endless.js";
import { newPlayer, stepPlayerOn, T_MAX } from "../../src/sim/player.js";
import { DT } from "../../src/sim/crossing.js";
import { zoomFor, LEAD_MAX } from "../../src/iso/chase.js";
import { groundAt, CENTRE_Y } from "../../src/iso/freecam.js";
import { behindCounts } from "./slice29-behind.mjs";

export const T_REACT = 0.75;                 // s: the player holds speed this long before braking [invented, for Jay: the spec's]
const HALF_LEN = 2.25;                       // m: half the player's 4.5 m car; the stopped car's near end is what appears first [instrument]
const HUD_BOTTOM = 112;                      // px: the lower edge of the distance pill at the top centre of the game's canvas (HighwayRun.js: roundRect y 78, height 34) [D: 78 + 34]
const SCREENS = [[360, 780], [393, 851], [412, 915], [430, 932], [768, 1024], [820, 1180], [1024, 1366]];   // the screens verify-shaping lists, held UPRIGHT only (review, 9 December: landscape bound the bar at 16 g, a camera defect there, not a braking one)
const FLAT = { length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6 };
const KMH = 3.6;

/* The ground distance (m) from the car to the top centre of the screen below the pill, on the narrowest screen, at the zoom the game gives at speed v. */
export function topCentreAt(v, need) {   // `need`: the road ahead to show, m, for a car past its top (endless.js viewPast)
  let narrow = Infinity;
  for (const [a, b] of SCREENS) for (const [w, h] of [[a, b]]) {
    const k = endlessZoom(w, h, LEAD_MAX, zoomFor(w, h, LEAD_MAX), v, need), cam = { x: 0, y: 0, k, rot: 0 }, canvas = { w, h };
    const me = groundAt(cam, canvas, w / 2, h * CENTRE_Y + 0.707 * k * LEAD_MAX), top = groundAt(cam, canvas, w / 2, HUD_BOTTOM);
    narrow = Math.min(narrow, Math.hypot(top.x - me.x, top.y - me.y));
  }
  return narrow;
}
/* The stepped stop: speed held T_REACT s, then full brake with the car's inputs from `inputs(car, v)`, until at rest; the distance travelled (`s` accumulates through the reaction too). */
export function stopFrom(car, v0, inputs = inputsOf) {
  let me = { ...newPlayer(0, 0, 0), v: v0 };
  for (let i = 0; i < Math.round(T_REACT / DT); i++) { me = stepPlayerOn(me, { steer: 0, slider: 0, assist: 0, ...inputs(car, v0) }, FLAT, DT); me = { ...me, v: v0 }; }
  for (let n = 0; me.v > 0.01 && n < 4000; n++) me = stepPlayerOn(me, { steer: 0, slider: -1, assist: 0, ...inputs(car, me.v) }, FLAT, DT);
  return me.s;
}
/* Metres left between the player's nose and the stopped car's near end: positive is stopped short. */
export const marginAt = (car, v, inputs = inputsOf) => topCentreAt(v) - HALF_LEN - stopFrom(car, v, inputs);
const grid = (car) => [...new Set([...Array.from({ length: 10 }, (_, i) => (i + 1) / 10), 0.6])].sort((x, y) => x - y).map((f) => f * car.top);
const constInputs = (car, v) => ({ ...inputsOf(car, v), brake: car.brake });                       // slice 28's braking: the car's constant
const withRef = (vref) => (car, v) => ({ ...inputsOf(car, v), brake: car.brake * Math.max(1, v / vref) });
const meets = (inputs) => CAR_IDS.every((id) => grid(CARS[id]).every((v) => marginAt(CARS[id], v, inputs) > 0));
/* The largest V_REF that meets the bar for every car at every speed on the grid, by bisection [D: the stepped sim], to 0.001 m/s then rounded DOWN to 0.1 m/s. */
export function deriveVref() {
  let lo = 1, hi = 200;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (meets(withRef(mid))) lo = mid; else hi = mid; }
  return { exact: lo, rounded: Math.floor(lo * 10) / 10 };
}
/* One tick of full brake at pinned speed v: the deceleration the sim gives, m/s^2. */
const decelAt = (car, v) => (v - stepPlayerOn({ ...newPlayer(0, 0, 0), v }, { steer: 0, slider: -1, assist: 0, ...inputsOf(car, v) }, FLAT, DT).v) / DT;

export function brakingChecks(check) {
  console.log("  17.0 THE BAR: a stopped car at the top of the screen is always avoidable");
  const src = readFileSync(new URL("../../src/game/HighwayRun.js", import.meta.url), "utf8");
  /* REVISED 23 December: the pill's top is layout.js hudRows' `top` + 4, 74 + 4 upright (sideways it moved up, but the bar is a portrait one, cars.js V_REF). */
  check(/left = side \? side\.scoreX : \(size\.w - bw\) \/ 2[^\n]*\n[^\n]*roundRect\(left, T \+ 4, bw, 34, 17\)/.test(src) && hudSides({ w: 390, h: 844, mirror: true }) === null && /T = hudRows\(size\)\.top/.test(src) && hudRows({ w: 390, h: 844 }).top + 4 === 78 && HUD_BOTTOM === 78 + 34, `the element at the top centre is the distance pill (HighwayRun.js, upright y 78 to ${HUD_BOTTOM} px), so the top of the screen is measured from its lower edge, ${HUD_BOTTOM} px  [D: 78 + 34, source text and layout.js]`);
  const d = deriveVref();
  check(V_REF === d.rounded && meets(withRef(V_REF)) && !meets(withRef(V_REF + 0.1)), `V_REF is ${V_REF} m/s (${(V_REF * KMH).toFixed(1)} km/h): the largest, to 0.1 m/s, that meets the bar for all ${CAR_IDS.length} cars at every tenth of their tops and at 60%, and 0.1 m/s more does not (bisection gave ${d.exact.toFixed(3)} m/s)  [D: bisection over the 15 cars, the stepped sim, ${SCREENS.length} portrait screens]`);
  /* CASE AROSE: with slice 28's constant, the bar bites */
  const failedBefore = CAR_IDS.filter((id) => grid(CARS[id]).some((v) => marginAt(CARS[id], v, constInputs) <= 0));
  console.log(`        with the constant \`car.brake\` the bar is missed by ${failedBefore.length} of ${CAR_IDS.length}: ${failedBefore.map((id) => CARS[id].name).join(", ") || "none"}  [M, this run]`);
  check(failedBefore.length >= 1, `CASE AROSE: with slice 28's constant braking, at least one car hits the stopped car at some speed on the grid (${failedBefore.length}: ${failedBefore.join(", ")}) [M, this run]: Jay's complaint was real and the bar bites`);
  const rows = CAR_IDS.map((id) => { const c = CARS[id], at = (v) => marginAt(c, v); return { id, top: at(c.top), sixty: at(0.6 * c.top), worst: Math.min(...grid(c).map(at)) }; });
  console.log(`        margin left at the top [M, this run]: ${rows.map((r) => `${CARS[r.id].name} ${r.top.toFixed(1)} m`).join(", ")}`);
  console.log(`        margin left at 60% of the top [M, this run]: ${rows.map((r) => `${CARS[r.id].name} ${r.sixty.toFixed(1)} m`).join(", ")}`);
  const was = Object.fromEntries(CAR_IDS.map((id) => [id, [marginAt(CARS[id], CARS[id].top, constInputs), marginAt(CARS[id], 0.6 * CARS[id].top, constInputs)]]));
  console.log(`        the same margins with the constant (top / 60%) [M, this run]: ${CAR_IDS.map((id) => `${CARS[id].name} ${was[id][0].toFixed(1)}/${was[id][1].toFixed(1)}`).join(", ")}`);
  check(rows.every((r) => r.top > 0 && r.sixty > 0 && r.worst > 0), `with the game's braking all ${CAR_IDS.length} cars stop short of a stopped car first seen at the top of the screen, after ${T_REACT} s of reaction, at their top, at 60% of it and at every tenth between: worst margin ${Math.min(...rows.map((r) => r.worst)).toFixed(2)} m  [M, this run; T_REACT invented, for Jay]`);

  console.log("  17.1 ORDER KEPT: within a tier the braking-lead car brakes hardest at every speed");
  let compared = 0, ok = true, bad = "";
  for (const t of TIERS) {
    const cars = CAR_IDS.map((id) => CARS[id]).filter((c) => c.tierId === t.id), lead = cars.find((c) => c.lead === "braking"), others = cars.filter((c) => c !== lead), reach = Math.min(...cars.map((c) => c.top));
    for (let v = 10; v <= reach; v += 30 / KMH) for (const o of others) { compared++; if (!(decelAt(lead, v) > decelAt(o, v))) { ok = false; bad ||= `${lead.id} not above ${o.id} at ${(v * KMH).toFixed(0)} km/h`; } }
  }
  check(compared >= 50, `CASE AROSE: ${compared} comparisons of the braking-lead car against a tier-mate, from 10 m/s in 30 km/h steps to the slowest top in the tier [M, this run]`);
  check(ok, `in every tier the braking-lead car's full-brake deceleration (one stepped tick) is the highest of the three at every speed tested${bad ? ` -- not: ${bad}` : ""}`);
  const lines = TIERS.map((t) => { const c = CAR_IDS.map((id) => CARS[id]).find((x) => x.tierId === t.id && x.lead === "braking"); return `${c.name} ${[100 / KMH, 200 / KMH, c.top].filter((v, i) => i === 2 || v <= c.top).map((v) => `${decelAt(c, v).toFixed(1)} at ${(v * KMH).toFixed(0)}`).join(", ")}`; });
  console.log(`        braking-lead cars, full-brake deceleration m/s^2 at 100 km/h, 200 km/h (if it reaches it) and its top [D: one stepped tick]: ${lines.join("; ")}`);

  console.log("  17.2 LOW SPEED UNCHANGED: at or below V_REF the inputs are exactly slice 28's");
  let n = 0, same = true, above = 0, aboveOk = true;
  for (const id of CAR_IDS) {
    const c = CARS[id];
    for (let v = 0; v <= 1.5 * V_REF; v += V_REF / 8) {
      const was28 = { power: driveAt(c.A0, c.P, v) / T_MAX, vmax: c.top, drag: c.drag, brake: c.brake, grip: c.grip }, { over, ...now } = inputsOf(c, v);   // REVISED 23 December: `over`, how far past its top a hill may carry the car, is new and is verify-climbs.mjs 9's
      if (!(over > 0)) same = false;   // slice 28's expression, restated
      if (v <= V_REF) { n++; if (JSON.stringify(now) !== JSON.stringify(was28)) same = false; }
      else { above++; if (!(Math.abs(now.brake - c.brake * v / V_REF) < 1e-12 && now.brake > c.brake && JSON.stringify({ ...now, brake: 0 }) === JSON.stringify({ ...was28, brake: 0 }))) aboveOk = false; }
    }
  }
  check(n >= 60 && above >= 30, `CASE AROSE: ${n} speeds at or below V_REF and ${above} above it were tested, over the fifteen cars`);
  check(same, `at or below V_REF (${V_REF} m/s) \`inputsOf\` is byte for byte slice 28's (power, vmax, drag, brake = the car's own, grip), all ${n} samples`);
  check(aboveOk && CAR_IDS.every((id) => brakeAt(CARS[id], V_REF) === CARS[id].brake), `above V_REF only the brake changes, and it is the car's brake x v / V_REF, all ${above} samples; and at V_REF itself the brake is the car's own`);
}

/* "Behind you" [M, report]. */
export function behindReport(check) {
  console.log("  17.3 BEHIND YOU (report; not a pass line unless it rises)");
  const after = behindCounts();
  let before = null;
  try { before = JSON.parse(readFileSync(new URL("./slice29-behind-base.json", import.meta.url), "utf8")); } catch { /* no baseline file */ }
  console.log(`        ${after.runs} swimmer runs (15 cars x 10 seeds x 90 s) [M, this run]: ended by contact ${after.ended}, struck from behind ${after.behind} (other contacts ${after.own + after.other}); before this slice (the tree at e021911, the same runs): ${before ? `ended ${before.ended}, struck from behind ${before.behind}` : "baseline file absent"}`);
  check(before != null && after.runs === before.runs, "CASE AROSE: the baseline's runs are the same runs (same cars, seeds and length)");
  check(before != null && after.behind <= before.behind, `runs ended by a car striking the player from behind did not rise: ${before?.behind} before, ${after.behind} after  [M; the spec: if it rises, stop and report]`);
}
