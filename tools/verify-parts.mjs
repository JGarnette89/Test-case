/* =====================================================================
   THE SHARED PARTS' CHECK (parts.js; Jay, 22 December: "players can instead buy parts that fit specific slots shared on some cars. For example, a turbo could fit on a few different cars";
   "I'd like to see some parts passed down ... if you unlock a higher tier car sometimes you can fit that part to a lower tier car, when it makes sense"). What is held:
     1. EVERY CAR CAN BE FULLY FITTED: in each of its slots a part of every grade fits it, the race grade from its own tier.
     2. THE FAMILIES: street parts fit every car; the turbo kit only four and six cylinder engines, the supercharger only V8s (the engine the car sounds); each sport part fits only its family.
     3. PASSED DOWN: a race part fits its own tier and the tier just below, never higher or lower, and only cars of its family; every car below Hyper can take a part passed down in every slot;
        a race part is on sale only once its tier is open.
     4. THE PRICES: on every car its own grades cost more as they rise; a race part costs what a slot's three levels cost before (upgrades.js PRICE summed times the tier's factor).
     5. OWNING: buying takes the price and fits the part; it is refused when the purse is short, the part does not fit, or its tier is shut; a part sits on one car at a time, fitting moves it
        and puts the slot's old part back on the shelf; taking off keeps it owned; stored junk is cleaned.
     6. OLD SAVES: bought levels become parts, one of every grade up to the level, the highest fitted, so every car drives as it did; Game.jsx turns them over once and keeps the credits.
   SABOTAGE (run 22 December): race parts made to fit the tier ABOVE instead of below (parts.js `ti - 1` to `ti + 1`) FAILED all three passed-down lines of section 3 (fifteen race parts named); put back, all ok.
   Run: node tools/verify-parts.mjs
   ===================================================================== */
// check-input: ../src/game/parts.js
// check-input: ../src/game/upgrades.js
// check-input: ../src/game/cars.js
// check-input: ../src/game/Game.jsx
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS, TIERS } from "../src/game/cars.js";
import { engineAt } from "../src/game/sound.js";
import * as U from "../src/game/upgrades.js";
import * as P from "../src/game/parts.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };

console.log("1. every car can be fully fitted");
const short = [];
for (const id of CAR_IDS) for (const slot of U.SLOTS) for (let g = 1; g <= U.LEVELS; g++) if (!P.partForLevel(id, slot, g)) short.push(`${id} ${slot} ${g}`);
check(short.length === 0, `each of the 15 cars has a part of every grade in every slot, the race one from its own tier${short.length ? `: missing ${short.slice(0, 6).join(", ")}` : ""}`);

console.log("2. the families");
const street = P.PARTS.filter((p) => p.grade === 1);
check(street.length === 3 && street.every((p) => p.fits.length === CAR_IDS.length), "a street part for each slot, each fitting all fifteen cars");
const cyl = (id) => engineAt(CARS[id].lead, CARS[id].tier).cyl;
check(P.PART.turbo.fits.length > 1 && P.PART.turbo.fits.every((id) => cyl(id) <= 6) && CAR_IDS.filter((id) => cyl(id) <= 6).every((id) => P.fits("turbo", id)), `the turbo kit fits the ${P.PART.turbo.fits.length} four and six cylinder cars and no V8`);
check(P.PART.supercharger.fits.length > 1 && P.PART.supercharger.fits.every((id) => cyl(id) === 8) && !P.fits("supercharger", "hatch"), `the supercharger fits the ${P.PART.supercharger.fits.length} V8s and nothing else`);
const sport = P.PARTS.filter((p) => p.grade === 2);
check(sport.every((p) => p.fits.length >= 2 && p.fits.length < CAR_IDS.length) && CAR_IDS.every((id) => U.SLOTS.every((slot) => sport.filter((p) => p.slot === slot && p.fits.includes(id)).length === 1)), "each sport part is shared by two or more cars but not all, and every car's slot takes exactly one");
check(P.PART["track-susp"].fits.every((id) => CARS[id].layout !== "front") && P.PART.coilovers.fits.every((id) => CARS[id].layout === "front"), "suspension follows where the engine sits: coilovers on front-engine cars, track suspension on mid and rear-engine ones");

console.log("3. passed down");
const race = P.PARTS.filter((p) => p.grade === 3);
const famOf = { engine: P.engineFamily, brakes: () => null, handling: P.layoutFamily };
const badFit = race.filter((p) => p.fits.some((id) => (CARS[id].tier !== p.tier && CARS[id].tier !== p.tier - 1) || (p.family != null && famOf[p.slot](CARS[id]) !== p.family)));
check(race.length > 0 && badFit.length === 0, `all ${race.length} race parts fit only their own tier and the one below, and only their family${badFit.length ? `: ${badFit.map((p) => p.id).join(", ")}` : ""}`);
const down = [];
for (const id of CAR_IDS) if (CARS[id].tier < TIERS.length - 1) for (const slot of U.SLOTS) if (!P.partsFor(id, slot).some((p) => P.passedDown(p.id, id))) down.push(`${id} ${slot}`);
check(down.length === 0, `every car below Hyper can take a part passed down from the tier above in every slot${down.length ? `: not ${down.slice(0, 6).join(", ")}` : ""}`);
check(race.some((p) => p.fits.some((id) => CARS[id].tier === p.tier - 1)), "some race parts reach a lower tier's car (the Golf GTI's race brakes fit the Economy cars)");
const shutAbove = (id) => CARS[id].tier <= 1;
const hyperPart = race.find((p) => p.tier === 4), econPart = race.find((p) => p.tier === 0);
check(!P.onSale(hyperPart.id, shutAbove) && P.onSale(econPart.id, shutAbove) && P.onSale(hyperPart.id, () => true) && P.onSale("turbo", shutAbove), "a race part is on sale only once its tier is open; street and sport parts always are");

console.log("4. the prices");
const climb = CAR_IDS.filter((id) => U.SLOTS.some((slot) => { const pr = [1, 2, 3].map((g) => P.partForLevel(id, slot, g).price); return !(pr[0] < pr[1] && pr[1] < pr[2]); }));
check(climb.length === 0, `on every car, its own street, sport and race parts cost more as they rise${climb.length ? `: not ${climb.join(", ")}` : ""}`);
check(race.every((p) => p.price === Math.round(((U.PRICE[0] + U.PRICE[1] + U.PRICE[2]) * U.TIER_PRICE[p.tier]) / 50) * 50), `a race part costs what a slot's three levels cost in its tier before (Economy ${econPart.price}, Hyper ${hyperPart.price})`);

console.log("5. owning");
let s = P.emptyParts();
const r1 = P.buyPart(s, 1000, "turbo", "hatch");
check(!!r1 && r1.credits === 1000 - P.PART.turbo.price && P.upgradesOf(r1.parts).hatch?.engine === 2, `buying the turbo kit on the Gust takes ${P.PART.turbo.price} and fits it (engine level ${P.upgradesOf(r1?.parts).hatch?.engine})`);
check(P.buyPart(s, 100, "turbo", "hatch") === null && P.buyPart(s, 99999, "supercharger", "hatch") === null && P.buyPart(s, 99999, hyperPart.id, hyperPart.fits[0], shutAbove) === null, "refused: a short purse, a part that does not fit, a race part whose tier is shut");
const uid = r1.parts.owned[0].uid, moved = P.fit(r1.parts, uid, "wagon");
check(P.upgradesOf(moved).wagon?.engine === 2 && !P.upgradesOf(moved).hatch && P.whereIs(moved, uid)?.car === "wagon", "fitting the turbo kit to the Grimsel moves it: the Gust goes back to stock");
const r2 = P.buyPart(moved, 1000, "street-engine", "wagon");
const shelf = r2.parts.owned.find((o) => o.part === "turbo").uid;
check(P.upgradesOf(r2.parts).wagon.engine === 1 && P.whereIs(r2.parts, shelf) === null && P.ownedOf(r2.parts, "turbo").length === 1, "a new part in the slot puts the old one back on the shelf, still owned");
check(P.fit(r2.parts, shelf, "wingedhatch") === null, "an owned part will not go on a car it does not fit (the turbo kit on the V8 Gale)");
const off = P.takeOff(r2.parts, "wagon", "engine");
check(!P.upgradesOf(off).wagon && off.owned.length === 2, "taking a part off leaves the car stock and the part owned");
const junk = P.cleanParts({ owned: [{ uid: 1, part: "turbo" }, { uid: 1, part: "turbo" }, { uid: 2, part: "nonsense" }, { uid: 3, part: "supercharger" }], fitted: { hatch: { engine: 3 }, wagon: { engine: 1 }, estate: { engine: 1 }, nocar: { engine: 1 } } });
check(junk.owned.length === 2 && !junk.fitted.hatch && junk.fitted.wagon?.engine === 1 && !junk.fitted.estate && !junk.fitted.nocar && junk.next === 4, "stored junk is cleaned: a repeated uid, an unknown part, a part fitted where it does not fit or twice, an unknown car");
check(JSON.stringify(P.cleanParts(null)) === JSON.stringify(P.emptyParts()) && JSON.stringify(P.cleanParts("x")) === JSON.stringify(P.emptyParts()), "nothing stored is no parts");

console.log("6. old saves");
const old = { hatch: { engine: 3, brakes: 1, handling: 0 }, gt: { engine: 2, brakes: 0, handling: 3 }, aero: { engine: 1, brakes: 2, handling: 1 } };
const m = P.migrate(old);
check(JSON.stringify(P.upgradesOf(m)) === JSON.stringify(U.cleanUpgrades(old)), "every car keeps exactly the levels it had, so it drives as it did");
check(m.owned.length === 3 + 1 + 2 + 3 + 1 + 2 + 1, `one part of every grade up to each level bought (${m.owned.length} parts), the spare ones on the shelf`);
const src = readFileSync("src/game/Game.jsx", "utf8");
check(/readJSON\(PARTS_KEY, null\)/.test(src) && /readJSON\(UPGRADES_KEY, null\)\.then\(\(old\) => \{ const m = migrate\(old\)/.test(src) && /writeJSON\(PARTS_KEY, m\)/.test(src), "Game.jsx reads the parts, and with none stored turns the old levels into parts once");
check(!/writeJSON\(CREDITS_KEY, 0\)/.test(src), "the credits are left as they were");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
