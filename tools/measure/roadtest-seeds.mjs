/* THE ROAD TEST'S SEEDS (roadtest.js testSeeds): every test (tiers 1 to 4 and the truck) driven on every seed of its pool by the oracle of tools/lib/highway-drive.mjs, with its looks on
   and a 2.4 s headway (the instrument's, above the test's FOLLOW_MIN), to show that each seed can be driven to a pass. A seed the oracle cannot pass is listed with its marks.
   Usage: node tools/measure/roadtest-seeds.mjs [from=1] [to=40] */
import { testOf, roadTestDef, newRoadTest, rtTick, rtVerdict, testSeeds } from "../../src/game/roadtest.js";
import { oracle } from "../lib/highway-drive.mjs";
import { DT } from "../../src/sim/crossing.js";
const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 40);
for (const which of [1, 2, 3, 4, "truck"]) {
  const test = testOf(which), pool = testSeeds(test).filter((s) => s >= from && s <= to);
  let pass = 0, clean = 0; const secs = [], bad = [];
  for (const seed of pool) {
    let hs = newRoadTest(roadTestDef(test, seed)); const pol = oracle({ looks: true, headway: 2.4 });
    for (let i = 0; i < 360 / DT && !hs.end; i++) hs = rtTick(hs, pol(hs));
    const v = rtVerdict(hs);
    if (v.passed) pass++; if (v.passed && !v.marks.length) clean++; secs.push(v.secs);
    if (!v.passed || v.marks.length) bad.push(`${seed}:${v.passed ? "pass" : "FAIL"}:${v.marks.map((m) => m.id).join("+") || v.why}`);
  }
  console.log(`${test.name} (${test.car}, ${test.level}): ${pass}/${pool.length} passed, ${clean} with nothing marked, ${Math.min(...secs).toFixed(0)} to ${Math.max(...secs).toFixed(0)} s. ${bad.join(" ")}`);
}
