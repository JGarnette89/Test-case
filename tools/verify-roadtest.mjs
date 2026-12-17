/* =====================================================================
   THE ROAD TEST (src/game/roadtest.js; Jay, 17 December: "Build it"). Expectations are restated here, not read from the module's constants.

     1. A SOUND DRIVE PASSES: the oracle of tools/lib/highway-drive.mjs, looking before every move and keeping 2.4 s back, passes every test (the four tiers and the truck), and the truck is given
        no signal or look mark where the ramp bends into the acceleration lane or at the exit gore, where its body swings off the line (the case arose while building).
     2. OBSERVATION: the same drive with no looks is marked at the merge, at each lane change and at the exit, and the six minors fail it.
     3. FOLLOWING DISTANCE, SPEED: the drive with no headway of its own is marked for following too closely; one held far under the limit is marked too slow; one held far over, a major.
     4. THE SHEET: any major fails; four minors pass with 80, five fail; a test that did not reach the exit fails; each mark carries its time and the instruction it came under.
     5. WHAT A PASS OPENS: a new player is offered the Sedan test and the truck's; a pass opens that tier (and only it) or the truck; once all is open nothing is offered.
     6. THE SCREEN: the title offers the road test; the look buttons work in it without the low camera; its sheet and its unlock are written through storage.js.
   The marking is the game's own, not an examiner's (GAME.md rule 2): every threshold restated here is [invented, for Jay].
   Usage: node tools/verify-roadtest.mjs
   ===================================================================== */
import { testOf, roadTestDef, newRoadTest, rtTick, rtVerdict, testsOn, withPassed, clock, testSeeds, drawTestSeed } from "../src/game/roadtest.js";
import { emptyUnlocks, isOpen } from "../src/game/unlocks.js";
import { oracle } from "./lib/highway-drive.mjs";
import { CARS, CAR_IDS, RIG_ID, TIERS } from "../src/game/cars.js";
import { DT } from "../src/sim/crossing.js";
import { readFileSync } from "node:fs";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const drive = (which, seed, opts, wrap = (x) => x) => {
  let hs = newRoadTest(roadTestDef(testOf(which), seed)); const pol = wrap(oracle(opts));
  for (let i = 0; i < 360 / DT && !hs.end; i++) hs = rtTick(hs, pol(hs));
  return rtVerdict(hs);
};
const ids = (v) => v.marks.map((m) => m.id);
const said = (v) => `${v.passed ? "pass" : "fail"} ${v.score ?? "-"}, ${v.why}, ${ids(v).join(" ") || "nothing marked"}`;
const SOUND = { looks: true, headway: 2.4 };

/* ---------------------------------------------------------------- 1 */
console.log("1. A SOUND DRIVE PASSES");
for (const which of [1, 2, 3, 4, "truck"]) {
  const v = drive(which, 1, SOUND);
  check(v.passed && v.why === "through", `${testOf(which).name} in the ${CARS[testOf(which).car].name}, seed 1: ${said(v)}`);
}
/* the case arose: the rig swings more than 0.2 m off the line where the ramp bends into the acceleration lane, and re-bases onto the exit ramp; neither is a lane change */
for (const seed of [6, 7, 8]) {
  const v = drive("truck", seed, SOUND);
  check(v.passed && !ids(v).some((id) => /noSignal|noLook/.test(id)), `the truck, seed ${seed}: no signal or look mark at the ramp's bend or the gore (${said(v)})`);
}

/* the case arose: the oracle crashed on the Sedan's seed 19 and missed the Hyper's exit on 13 (tools/measure/roadtest-seeds.mjs); a test never draws a seed it could not pass */
const POOL_SIZES = { 1: 39, 2: 40, 3: 37, 4: 35, truck: 40 };   // restated from the measurement of 17 December
check(Object.entries(POOL_SIZES).every(([w, n]) => testSeeds(testOf(w === "truck" ? w : Number(w))).length === n), `each test draws from the seeds measured passable (${Object.keys(POOL_SIZES).map((w) => testSeeds(testOf(w === "truck" ? w : Number(w))).length).join(", ")})`);
check(!testSeeds(testOf(1)).includes(19) && [13, 20, 29, 30, 31].every((s) => !testSeeds(testOf(4)).includes(s)) && [0, 0.5, 0.999].every((r) => testSeeds(testOf(4)).includes(drawTestSeed(testOf(4), r))), "the Sedan's seed 19 and the Hyper's five are never drawn");
const v19 = drive(1, 19, SOUND);
check(!v19.passed, `the Sedan's seed 19 is still one the oracle does not pass (${said(v19)}): the drop is still needed`);

/* ---------------------------------------------------------------- 2 */
console.log("\n2. OBSERVATION");
const blind = drive(1, 1, { looks: false, headway: 2.4 });
const count = (v, id) => ids(v).filter((x) => x === id).length;
check(count(blind, "noLookMerge") === 1, `no look at the merge is marked once (${count(blind, "noLookMerge")})`);
check(count(blind, "noLook") === 4, `no look at each of the four lane changes, out and back, is marked (${count(blind, "noLook")})`);
check(count(blind, "noLookExit") === 1, `no look before the exit is marked once (${count(blind, "noLookExit")})`);
check(!blind.passed && blind.majors === 0 && blind.minors >= 5, `six minors and no major fail the test (${said(blind)})`);
check(blind.marks.find((m) => m.id === "noLookMerge")?.step === 0 && blind.marks.find((m) => m.id === "noLookExit")?.step === 3, "the merge's mark came under the first instruction, the exit's under the last");

/* ---------------------------------------------------------------- 3 */
console.log("\n3. FOLLOWING DISTANCE AND SPEED");
const close = drive(1, 1, { looks: true, headway: 0 });
check(ids(close).includes("tooClose"), `keeping only the sim's own following room, under 2 s, is marked (${said(close)})`);
check(!ids(drive(1, 1, SOUND)).includes("tooClose"), "2.4 s back is not");
const slow = drive(1, 1, { ...SOUND, pace: 0.45 });
check(ids(slow).includes("tooSlow") && !slow.marks.find((m) => m.id === "tooSlow").major, `held at 45% of the limit on a clear road is a minor for too slow (${said(slow)})`);
const fast = drive(4, 1, { ...SOUND, pace: 1.35 });
check(ids(fast).includes("speedingMajor") && !fast.passed, `held 35% over the limit (about 35 km/h over) is a major, and fails (${said(fast)})`);
check(!ids(drive(4, 1, SOUND)).includes("speedingMajor"), "at the limit it is not");

/* ---------------------------------------------------------------- 4 */
console.log("\n4. THE SHEET");
const sheet = (marks, why = "through") => rtVerdict({ rt: { marks }, end: { why }, def: { roadTest: testOf(1) }, world: { t: 120 }, t0: 10 });
const minor = (id = "noLook") => ({ id, t: 30, major: false, step: 1, stepText: "" });
check(sheet([]).passed && sheet([]).score === 100, "nothing marked passes with 100");
check(sheet([1, 2, 3, 4].map(() => minor())).passed && sheet([1, 2, 3, 4].map(() => minor())).score === 80, "four minors pass with 80");
/* the case arose: one more minor, or one major alone, fails */
check(!sheet([1, 2, 3, 4, 5].map(() => minor())).passed, "five minors fail");
check(!sheet([{ id: "forcedBrake", t: 50, major: true, step: 1 }]).passed, "one major fails");
check(!sheet([], "time").passed && !sheet([], "edge").passed, "a test that ran out of time or left the road fails, with nothing else marked");
check(sheet([]).secs === 110 && clock(75) === "1:15" && clock(9) === "0:09", "the sheet gives the test's own time, and says it as minutes and seconds");
check(sheet([minor("tooClose")]).marks[0].words.length > 10 && !/tooClose/.test(sheet([minor("tooClose")]).marks[0].words), "each mark comes with its words");

/* ---------------------------------------------------------------- 5 */
console.log("\n5. WHAT A PASS OPENS");
const none = emptyUnlocks(), sedanName = TIERS[1].name;
const offered = testsOn({}, none);
check(offered.length === 2 && offered[0].tier === 1 && offered[1].truck, `a new player is offered the ${sedanName} test and the truck's (${offered.map((t) => t.name).join(", ")})`);
check(offered[0].car === CAR_IDS.find((id) => CARS[id].tier === 1 && CARS[id].lead === "speed") && offered[1].car === RIG_ID, "each is driven in its own vehicle: the tier's speed car, the truck");
const p1 = withPassed(none, offered[0], {});
check(p1.unlocks.tier === 1 && p1.opened.join() === sedanName && CAR_IDS.filter((id) => CARS[id].tier === 1).every((id) => isOpen(id, {}, p1.unlocks)) && !isOpen(CAR_IDS.find((id) => CARS[id].tier === 2), {}, p1.unlocks) && !isOpen(RIG_ID, {}, p1.unlocks), `passing it opens the ${sedanName}s, and nothing above them or the truck`);
const pt = withPassed(none, offered[1], {});
check(pt.unlocks.truck === true && pt.unlocks.tier === 0 && isOpen(RIG_ID, {}, pt.unlocks), "passing the truck's opens the truck, and no tier");
check(testsOn({}, p1.unlocks)[0].tier === 2, "after it, the next tier's test is offered");
check(testsOn({}, { tier: 4, truck: true, all: false }).length === 0 && testsOn({}, { ...none, all: true }).length === 0, "once every car and the truck are open, nothing is offered");

/* ---------------------------------------------------------------- 6 */
console.log("\n6. THE SCREEN");
const game = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), run = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
check(/setPhase\("roadmenu"\)/.test(game) && /phase === "roadmenu"/.test(game) && /phase === "rtresult"/.test(game), "the title opens the road test menu, and the sheet has its own card");
check(/const looksHere = lowOn \|\| rt;/.test(run) && /looksHere && LOOK_KEYS\[e\.key\]/.test(run) && /rt \? \{ look: lookWanted\(glance/.test(run), "in the road test the look buttons and Z, X, C work with or without the low camera, and the tick is told where the driver looks");
check(/rt \? rtVerdict\(hs\)/.test(run), "the road test ends with its own sheet");
check(/saveUnlocks\(got\.unlocks\)/.test(game) && !/localStorage/.test(game + run), "a pass is written through storage.js");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
