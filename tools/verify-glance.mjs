/* =====================================================================
   LOOK LEFT, RIGHT AND BACK (glance.js; Jay, 14 December: "a button/way to actually look beside you or backwards"). What is held:
     1. THE BUTTONS: three, ◀ LOOK, BACK and LOOK ▶, each over the 44 px floor, in one row that touches none of the signal buttons, the horn, the speed line or the throttle slider's track, on a 360 and a 412 px phone.
     2. HOLD AND TAP: held, the press's way is wanted; let go after a hold, ahead again at once; a tap keeps its way for TAP_HOLD_S and no longer; the newest of two held presses wins.
     3. THE TURN: from ahead the camera reaches each way within 0.5 degrees in 0.6 s, and comes back; to the side it comes in to SIDE_BACK m at most (the truck's 36 m camera to 10), back keeps the lens's own distance.
     4. THE RIGHT WAY ROUND, through the 3D camera itself (three/view.js applyLowView, a real PerspectiveCamera, a 412 x 915 phone): steering left turns the car's heading the way "left" turns the camera (sim/player.js);
        a car level with you in the lane to your left is out of the frame looking ahead and in it looking left, and the same to the right; a car 25 m behind in your lane is out of the frame looking ahead and in it looking back;
        the truck looking back shows its own cab and its trailer's tail.
     5. THE SCREEN (source text): the glance turns the low camera only (the heading and the lens it is given), a look button's press never reaches the steering, and the buttons are drawn and taken only with the low camera (and, since 16 December, only while the LOOK toggle is on and outside the watch, which verify-freelook holds).
   SABOTAGE: section 4 is run again with the left and right turned the wrong way round and must FAIL there.
   Usage: node tools/verify-glance.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
import fs from "node:fs";
import { Vector3 } from "three";
import { YAW, turn, TAP_MS, TAP_HOLD_S, SIDE_BACK, LOOK_BUTTON, lookRects, newGlance, press, release, wanted, stepGlance, glanceLens } from "../src/game/glance.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";
import { LOW_CAM, RIG_CAM } from "../src/game/lowcam.js";
import { newLowCamera, applyLowView } from "../src/game/three/view.js";
import { yawRateFor } from "../src/sim/player.js";
import { RIG } from "../src/sim/rig.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE BUTTONS");
for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }]) {
  const L = lookRects(size), others = [...signalRects(size), hornRect(size)], speed = { x: 0, y: size.h - 132, w: 200, h: 16 }, slider = { x: size.w - 64, y: 0, w: 64, h: size.h };
  check(L.length === 3 && L.map((r) => r.kind).join() === "left,back,right" && L.every((r) => r.h >= 44 && r.w >= 44), `${size.w} x ${size.h}: three buttons, left, back, right, each at least 44 px (${L[0].w} by ${L[0].h})`);
  check(L.every((r) => others.every((o) => !overlap(r, o)) && !overlap(r, speed) && !overlap(r, slider) && r.x >= 0 && r.y >= 0) && L.every((r, i) => L.every((q, j) => i === j || !overlap(r, q))),
    `${size.w} x ${size.h}: the row (${L[0].x} to ${L[2].x + L[2].w} px, ${L[0].y} to ${L[0].y + L[0].h}) touches none of the signal buttons, the horn, the speed line or the slider's track`);
}

console.log("2. HOLD AND TAP");
{
  const g = newGlance();
  press(g, 1, "back", 1000);
  check(wanted(g, 1200) === "back", "held, the press's way is wanted (back)");
  release(g, 1, 1000 + TAP_MS + 200);
  check(wanted(g, 1000 + TAP_MS + 201) === null, "let go after a hold, the camera is wanted ahead at once");
  press(g, 2, "left", 5000); release(g, 2, 5100);
  check(wanted(g, 5100 + TAP_HOLD_S * 1000 - 10) === "left" && wanted(g, 5100 + TAP_HOLD_S * 1000 + 10) === null, `a tap (100 ms) keeps its way for ${TAP_HOLD_S} s and no longer`);
  press(g, 3, "left", 9000); press(g, "key:c", "right", 9100);
  check(wanted(g, 9200) === "right", "two held: the newer (right) wins");
  release(g, "key:c", 9900);
  check(wanted(g, 9901) === "left", "let the newer go, the one still held (left) is wanted again");
}

console.log("3. THE TURN");
{
  const run = (kind, lens, secs) => { const g = newGlance(); if (kind) press(g, 1, kind, 0); let o; for (let i = 1; i <= Math.round(secs * 60); i++) o = stepGlance(g, 1 / 60, (i / 60) * 1000, lens); return { g, o }; };
  for (const kind of ["left", "right", "back"]) {
    const { o } = run(kind, LOW_CAM, 0.6);
    check(Math.abs(turn(o.yaw, YAW[kind])) < 1, `${kind}: ${o.yaw.toFixed(1)} degrees after 0.6 s, within 1 of ${YAW[kind]}`);
  }
  { const { g } = run("back", LOW_CAM, 1); release(g, 1, 1000 + TAP_MS); let o; for (let i = 1; i <= 36; i++) o = stepGlance(g, 1 / 60, 1000 + TAP_MS + (i / 60) * 1000, LOW_CAM);
    check(Math.abs(turn(o.yaw, 0)) < 1, `let go, it comes back ahead within 1 degree in 0.6 s (${turn(0, o.yaw).toFixed(1)})`); }
  const side = run("left", RIG_CAM, 1).o.back, back = run("back", RIG_CAM, 1).o.back, carSide = run("right", LOW_CAM, 1).o.back;
  check(Math.abs(side - Math.min(RIG_CAM.back, SIDE_BACK)) < 0.05 && Math.abs(back - RIG_CAM.back) < 0.05 && Math.abs(carSide - Math.min(LOW_CAM.back, SIDE_BACK)) < 0.05,
    `the truck's camera comes in to ${side.toFixed(1)} m looking to the side and keeps ${back.toFixed(1)} m looking back; a car's keeps ${carSide.toFixed(1)} m`);
  check(glanceLens(LOW_CAM, LOW_CAM.back) === LOW_CAM && glanceLens(RIG_CAM, 10).back === 10 && glanceLens(RIG_CAM, 10).up === RIG_CAM.up, "the lens given the camera is the car's own, at the glance's distance");
}

console.log("4. THE RIGHT WAY ROUND (through the 3D camera)");
const size = { w: 412, h: 915 };
const inFrame = (cam, x, y, z = 0.7) => { const v = new Vector3(x, z, y).project(cam); return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; };
function rightWayRound(yaw, label) {
  let bad = 0;
  const say = (ok, what) => { if (label) check(ok, what); else if (!ok) bad++; };
  const heading = 30, a = (heading * Math.PI) / 180, fx = Math.cos(a), fy = Math.sin(a), rx = -fy, ry = fx;   // headings clockwise in plan: the car's right is (−sin, cos)
  say(yawRateFor(-1, 20) < 0 && yawRateFor(1, 20) > 0 && yaw.left < 0 && yaw.right > 0, "steering left turns the heading down, as the camera's left does (sim/player.js yawRateFor)");
  const look = (kind, lens = LOW_CAM) => { const g = newGlance(); if (kind) press(g, 1, kind, 0); g.yaw = kind ? yaw[kind] : 0; g.back = kind === "left" || kind === "right" ? Math.min(lens.back, SIDE_BACK) : lens.back;
    return applyLowView(newLowCamera(), { car: { x: 0, y: 0, z: 0 }, heading: heading + g.yaw, size, lens: glanceLens(lens, g.back) }); };
  const leftCar = [-rx * 3.6, -ry * 3.6], rightCar = [rx * 3.6, ry * 3.6], behind = [-fx * 25, -fy * 25];
  const ahead = look(null), L = look("left"), R = look("right"), B = look("back");
  const nearMid = (cam, p) => Math.abs(new Vector3(p[0], 0.7, p[1]).project(cam).x);
  say(!inFrame(ahead, ...leftCar) && inFrame(L, ...leftCar) && nearMid(L, leftCar) < 0.4, "a car level with you in the lane to your left: out of the frame looking ahead, in the frame's middle looking left (within 40% of the centre)");
  say(!inFrame(ahead, ...rightCar) && inFrame(R, ...rightCar) && nearMid(R, rightCar) < 0.4, "the same to the right");
  say(!inFrame(ahead, ...behind) && inFrame(B, ...behind), "a car 25 m behind in your lane: out of the frame looking ahead, in it looking back");
  const RB = look("back", RIG_CAM), nose = RIG.tractor.length / 2, tail = -(RIG.tractor.length / 2 - RIG.trailer.hitch) + RIG.trailer.kingpin - RIG.trailer.length;
  say(inFrame(RB, fx * nose, fy * nose, 1.5) && inFrame(RB, fx * tail, fy * tail, 0.5), "the truck looking back shows its own cab's nose and its trailer's tail");
  const RA = look(null, RIG_CAM);
  say(inFrame(RA, fx * tail, fy * tail, 0) && inFrame(RA, fx * nose, fy * nose, RIG.tractor.height), "the truck looking ahead shows the whole rig: its trailer's tail at the road and its cab's roof");
  return bad;
}
rightWayRound(YAW, true);
console.log("SABOTAGE");
{ const bad = rightWayRound({ ...YAW, left: YAW.right, right: YAW.left }, false); check(bad > 0, `left and right turned the wrong way round: caught (${bad} properties fail)`); }

console.log("5. THE SCREEN (source text)");
{
  const src = fs.readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  check(/heading: UP_HEADING - chase\.rot \+ gl8\.yaw/.test(src) && /lens: glanceLens\(lens0, gl8\.back\)/.test(src), "the glance turns the low camera only: the heading and the lens the low frame is given");
  /* REVISED 16 December (reckless drivers; Jay: back on the default screen, the sides behind the toggle): the buttons shown are shownLooks's.
     REVISED 17 December (the road test, roadtest.js; Jay: "Build it"): in the road test the examiner marks the looks, so all three buttons and the keys work there with or without the low camera;
     everywhere else they are the low camera's only, as before. */
  check(/const looksHere = lowOn \|\| rt;/.test(src) && /const looksShown = \(size\) => \(rt \? lookRects\(size\) : shownLooks\(size, looksOn\)\);/.test(src) && /const lk = looksHere \? looksShown\(size\)/.test(src) && /if \(lk\) \{ btnIds\.add\(q\.id\); lookPress\(glance, q\.id, lk\.kind, performance\.now\(\)\); return; \}/.test(src), "a look button's press is taken before the steering, and only with the low camera or in the road test");
  check(/if \(looksHere && LOOK_KEYS\[e\.key\]\)/.test(src) && /if \(looksHere && watchAt == null\) \{[^]*?for \(const r of looksShown\(size\)\)/.test(src) && /if \(lowOn && !rt && inRect\(lookToggleRect\(\)/.test(src), "the keys Z, X and C and the drawn buttons are the low camera's only, or the road test's (the sides also only while their toggle is on outside the road test, and none in the watch: verify-freelook)");
  /* the road test's tick is told where the driver looks (glance.js wanted), and nothing of the camera's turn */
  check(/rt \? \{ look: lookWanted\(glance, performance\.now\(\)\) \}/.test(src) && !/Tick[^\n]*gl8/.test(src), "the road test's tick hears where the driver looks, never the camera's turn");
  check(!/enTick\([^)]*glance/.test(src) && !/hwTick\([^)]*glance/.test(src), "nothing of the glance goes into the sim's tick");
}

console.log(failed ? `verify-glance: ${failed} FAILED` : "verify-glance: all ok");
process.exit(failed ? 1 : 0);
