/* =====================================================================
   THE VEHICLE UNLOCKS (src/game/unlocks.js; Jay, 16 December: "Score gates").
   Expectations are restated here, not read from the module's constants.

     1. THE MARKS: Economy is open from the start; each later tier's mark is the restated number, and a run's best with any car of the tier below opens it.
     2. THE LADDER: tiers open in order, the next goal names the tier, its mark and the best so far, and every vehicle is open once the ladder is climbed.
     3. THE TEST DRIVE: Endless with a time limit ends with "time" when the time is up, and a run with no limit is the same run, tick for tick, as before; a pass needs the whole time and a chain of x3.0 (Jay, 17 December: "Mix, option 3"; it was x2.0).
     4. THE TRUCK: a finished Hard set with 18 or more of 21 stars opens it, nothing else does.
     5. WHAT IS STORED: an unreadable stored value counts as nothing earned; ?cars=all and ?cars=locked on the address.
     6. THE SCREEN (since the garage, Jay, 22 December): the choice asks for a region, then shows all its cars, locked ones blacked out with their price and a Buy the purse can pay for; the truck
        keeps its stars; the test drive keeps no best.
   Usage: node tools/verify-unlocks.mjs
   ===================================================================== */
import { MARKS, TEST_S, TEST_MULT, emptyUnlocks, cleanUnlocks, openTierOf, isOpen, nextGoal, fallbackCar, testPassed, withTestTier, truckEarned, newlyOpen, allFromSearch, testWaveOf } from "../src/game/unlocks.js";
import { newEndless, enTick, END_WORDS } from "../src/game/endless.js";
import { CARS, CAR_IDS, RIG_ID } from "../src/game/cars.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { DT } from "../src/sim/crossing.js";
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const store = new Map();
globalThis.window = { location: { hash: "", href: "http://localhost/", search: "" }, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame() {}, cancelAnimationFrame() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 780,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
globalThis.localStorage = globalThis.window.localStorage;
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };

const TIER_CARS = [0, 1, 2, 3, 4].map((t) => CAR_IDS.filter((id) => CARS[id].tier === t));
const WANT_MARKS = [0, 11000, 20500, 33500, 50500];   // restated: the plan's 2, 3, 4 and 5 minutes at 1,850 a minute [M], scaled by the tier below's top speed, times three (Jay, 17 December: "Mix, option 3"), to 500
const none = emptyUnlocks();

/* ---------------------------------------------------------------- 1 */
console.log("1. THE MARKS");
check(WANT_MARKS.every((m, i) => MARKS[i] === m), `the marks are ${WANT_MARKS.join(", ")} (${MARKS.join(", ")})`);
check(TIER_CARS[0].every((id) => isOpen(id, {}, none)) && CAR_IDS.filter((id) => CARS[id].tier > 0).every((id) => !isOpen(id, {}, none)), "a new player has the three Economy cars and nothing else");
/* the case arose: one point short of the Sedan mark keeps the Sedans locked, the mark itself opens them, with any Economy car */
for (const id of TIER_CARS[0]) {
  check(!isOpen(TIER_CARS[1][0], { [id]: 10999 }, none) && TIER_CARS[1].every((s) => isOpen(s, { [id]: 11000 }, none)), `10,999 with the ${CARS[id].name} keeps the Sedans locked; 11,000 opens all three`);
}
check(!isOpen(TIER_CARS[2][0], { [TIER_CARS[0][0]]: 99999 }, none), "a huge Economy best opens the Sedans only, not the tier above them");

/* ---------------------------------------------------------------- 2 */
console.log("\n2. THE LADDER");
const climbed = { [TIER_CARS[0][1]]: 11000, [TIER_CARS[1][2]]: 20500, [TIER_CARS[2][0]]: 33500, [TIER_CARS[3][1]]: 50500 };
check(openTierOf(climbed, none) === 4 && CAR_IDS.filter((id) => id !== RIG_ID).every((id) => isOpen(id, climbed, none)) && nextGoal(climbed, none) === null, "a best at each mark in turn opens every car, and leaves no goal");
const g = nextGoal({ [TIER_CARS[0][2]]: 2100 }, none);
check(g && g.tier === 1 && g.mark === 11000 && g.best === 2100 && g.from === "Economy" && g.name === "GT", `a new player's goal is the GTs: 2,100 of 11,000 with an Economy car (${JSON.stringify(g)})`);
check(fallbackCar({}, none) === TIER_CARS[0][0] && !isOpen("fastback", {}, none), "the old default car (the Sedan fastback) is locked for a new player, and the first Economy car stands in");
check(newlyOpen(0, 2).join() === "GT,Tuner" && newlyOpen(1, 1).length === 0, "a run that jumps two tiers names both");
check(isOpen(TIER_CARS[4][0], {}, { ...none, all: true }) && isOpen(RIG_ID, {}, { ...none, all: true }), "the test switch opens everything, the truck too");

/* ---------------------------------------------------------------- 3 */
console.log("\n3. THE TEST DRIVE");
check(TEST_S === 90 && TEST_MULT === 3, `90 seconds, a chain of x3.0 (${TEST_S}, ${TEST_MULT})`);
check([1, 2, 3, 4].map(testWaveOf).join() === "5,7,9,11", `each test drive is held at its mark's wave: ${[1, 2, 3, 4].map(testWaveOf).join(", ")}`);
/* a 3-second limit, so the swimmer is sure to last: the end comes on the tick the time is up, and says so */
let timed = 0;
for (const seed of [1, 2, 3]) {
  const es = runEndless(newEndless(seed, { car: "hatch", wave: 5, limit: 3 }), swimmer({ car: CARS.hatch }), { maxS: 10 });
  const t = es.world.t - es.t0;
  if (es.end?.why === "time" && Math.abs(t - 3) < DT + 1e-9) timed++;
  else console.log(`   seed ${seed}: ended ${es.end?.why ?? "no"} at ${t.toFixed(2)} s`);
}
check(timed === 3, `a limited run ends with "time" when its 3 s are up (${timed} of 3 seeds)`);
check(typeof END_WORDS.time === "string" && END_WORDS.time.length > 0, `the end has words: "${END_WORDS.time}"`);
/* no limit: the same run, tick for tick, as the code before the limit (the limit only adds an end) */
{
  const pa = swimmer({ car: CARS.hatch }), pb = swimmer({ car: CARS.hatch });
  let a = newEndless(4, { car: "hatch", wave: 5 }), b = newEndless(4, { car: "hatch", wave: 5, limit: 1e9 }), same = true;
  check(!("limit" in a), "a run made with no limit carries no limit field");
  for (let i = 0; i < 20 / DT && !a.end && !b.end; i++) { a = enTick(a, pa(a)); b = enTick(b, pb(b)); if (a.me.x !== b.me.x || a.me.y !== b.me.y || a.dist !== b.dist) { same = false; break; } }
  check(same && (a.end?.why ?? null) === (b.end?.why ?? null), "with no limit, and with one never reached, the run is the same tick for tick");
}
check(testPassed({ why: "time", bestMult: 3.0 }) && testPassed({ why: "time", bestMult: 3.4 }), "the whole time and a chain of x3.0 or more passes");
/* the case arose: lasting the time with a short chain, and a chain of x5 ended early by contact, both fail */
check(!testPassed({ why: "time", bestMult: 2.9 }) && !testPassed({ why: "contact", bestMult: 5 }) && !testPassed({ why: "road", bestMult: 5 }) && !testPassed({ why: "quit", bestMult: 5 }), "x2.9 over the whole time fails (x2.0 passed before 17 December), and so does any run that ended early");
check(withTestTier(none, 2).tier === 2 && withTestTier({ ...none, tier: 3 }, 1).tier === 3, "a passed test drive opens its tier and never closes a higher one");
check(TIER_CARS[2].every((id) => isOpen(id, {}, { ...none, tier: 2 })) && TIER_CARS[1].every((id) => isOpen(id, {}, { ...none, tier: 2 })) && !isOpen(TIER_CARS[3][0], {}, { ...none, tier: 2 }), "a test drive's tier opens it and everything below it, nothing above");

/* ---------------------------------------------------------------- 4 */
console.log("\n4. THE TRUCK");
check(!isOpen(RIG_ID, climbed, none), "every car's mark does not open the truck");
check(truckEarned("hard", 18) && truckEarned("hard", 21), "a Hard set with 18 or 21 stars earns it");
check(!truckEarned("hard", 17) && !truckEarned("medium", 21) && !truckEarned("easy", 21), "17 stars on Hard, or 21 on Medium or Easy, does not");
check(isOpen(RIG_ID, {}, { ...none, truck: true }), "once earned, the truck is open");

/* ---------------------------------------------------------------- 5 */
console.log("\n5. WHAT IS STORED");
check([null, undefined, 7, "x", [], { tier: -1 }, { tier: 99 }, { tier: 1.5 }, { truck: "yes" }].every((v) => { const c = cleanUnlocks(v); return c.tier === 0 && c.truck === false && c.all === false; }), "an unreadable value counts as nothing earned");
check(JSON.stringify(cleanUnlocks({ tier: 3, truck: true, all: true, extra: 1 })) === JSON.stringify({ tier: 3, truck: true, all: true }), "a good value is kept, and nothing else");
check(allFromSearch("?cars=all") === true && allFromSearch("?x=1&cars=locked") === false && allFromSearch("") === null && allFromSearch("?cars=allx") === null && allFromSearch(undefined) === null, "?cars=all opens, ?cars=locked closes, anything else says nothing");

/* ---------------------------------------------------------------- 6 */
console.log("\n6. THE SCREEN");
const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
const testBranch = /const test = testRef\.current;[\s\S]*?return;\s*\}/.exec(src)?.[0] ?? "";
check(testBranch.length > 0 && !/betterBest|scoreKeyOf/.test(testBranch) && src.indexOf(testBranch) < src.indexOf("const nb = betterBest(best, v.score);"), "a test drive returns before the best is touched: it keeps no best");
check(/UNLOCKS_KEY/.test(src) && /writeJSON\(UNLOCKS_KEY/.test(src) && !/localStorage/.test(src), "what is earned is written through storage.js");
const { build } = await import("vite");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "unlocks-"));
globalThis.navigator ??= { userAgent: "node" };
await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/Game.jsx"), output: { format: "es", entryFileNames: "screen.mjs" } } }, esbuild: { jsx: "automatic" } });
const mod = await import(pathToFileURL(path.join(tmp, "screen.mjs")).href);
const bests = { [TIER_CARS[0][0]]: 2100 };
const buttonsOf = (html) => [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map((x) => ({ attrs: x[1], text: x[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() }));
/* SINCE THE GARAGE (Jay, 22 December: no tiers, cars bought with credits, a region first, locked cars blacked out): the ladder above now only reads old saves and opens the truck. */
const plain = (s) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const pick = renderToStaticMarkup(createElement(mod.CarChoice, { bests, open: (id) => isOpen(id, bests, none), owned: ["hatch", "wagon", "citycar", "fastback"], credits: 3200, last: "hatch", onPick() {}, onBack() {} }));
check(["America", "Europe", "Asia"].every((r) => new RegExp(`${r} [0-9] of 8 owned`).test(plain(pick))) && /America 2 of 8 owned/.test(plain(pick)), "with no region chosen, the choice asks for one: America, Europe and Asia, each with how many of its eight cars are owned");
const tb = buttonsOf(pick).find((b) => b.text.startsWith(CARS[RIG_ID].name + " "));
check(!!tb && /disabled/.test(tb.attrs) && /LOCKED: 18 stars on a Hard Learn to drive set/.test(plain(pick)), "the truck stays under the regions, locked until its Hard Learn to drive stars");
const us = renderToStaticMarkup(createElement(mod.CarChoice, { bests, region: "america", owned: ["hatch", "wagon", "citycar"], credits: 3200, last: "hatch", onBuyCar() {}, onPick() {}, onBack() {} }));
const ub = buttonsOf(us), cardOf = (id) => ub.find((b) => b.text.startsWith(CARS[id].name + " "));
const lockedIds = [...us.matchAll(/data-locked="(\w+)"/g)].map((m) => m[1]);
check(!!cardOf("hatch") && !/disabled/.test(cardOf("hatch").attrs) && lockedIds.length === 7 && lockedIds.every((id) => CARS[id].region === "america" && !cardOf(id)), `America shows all eight cars: the owned Gust to press, the other ${lockedIds.length} locked`);
const lockedHtml = (id) => /data-locked="(\w+)"[\s\S]*?(?=data-locked="|$)/.exec(us.slice(us.indexOf(`data-locked="${id}"`)))?.[0] ?? "";
check(lockedIds.every((id) => !plain(lockedHtml(id)).includes(CARS[id].name) && /Locked/.test(plain(lockedHtml(id))) && plain(lockedHtml(id)).includes(`${CARS[id].price.toLocaleString("en-US")} credits`) && /<svg/.test(lockedHtml(id))), "a locked car hides its name and shows its blacked-out shape and its price in credits");
const buys = ub.filter((b) => b.text === "Buy");
check(buys.length === 7 && buys.filter((b) => !/disabled/.test(b.attrs)).length === lockedIds.filter((id) => CARS[id].price <= 3200).length && lockedIds.some((id) => CARS[id].price <= 3200), `with 3,200 credits, Buy is on only for the cars the purse can pay for (${lockedIds.filter((id) => CARS[id].price <= 3200).map((id) => CARS[id].name).join(", ")})`);
/* THE NAMES (Jay, 17 December: each car its own name): every name different, none a tier's, and every owned card shows its region and its kind under the name. */
const names = CAR_IDS.map((id) => CARS[id].name);
check(names.length === 24 && new Set(names).size === 24, `twenty-four different car names (${names.join(", ")})`);
const tierNames = new Set(CAR_IDS.map((id) => CARS[id].tierName.toLowerCase()));
check(names.every((n) => !n.toLowerCase().split(/\s+/).some((w) => tierNames.has(w))), "no car name holds a tier's name");
const allHtml = ["america", "europe", "asia"].map((r) => renderToStaticMarkup(createElement(mod.CarChoice, { bests, region: r, all: true, onPick() {}, onBack() {} }))).join("");
const ab = buttonsOf(allHtml), cardAll = (id) => ab.find((b) => b.text.startsWith(CARS[id].name + " "));
check(CAR_IDS.every((id) => CARS[id].regionName && CARS[id].kind && cardAll(id)?.text.includes(`${CARS[id].regionName} ${CARS[id].kind}`)) && !/data-locked|disabled/.test(allHtml), "with every car open (?cars=all), each region shows all its cars, each card with its region and its kind, nothing locked");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
