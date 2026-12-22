/* =====================================================================
   THE SHARED PARTS' CHECK (parts.js; Jay, 22 December: "players can instead buy parts that fit specific slots shared on some cars. For example, a turbo could fit on a few different cars";
   "I'd like to see some parts passed down ... if you unlock a higher tier car sometimes you can fit that part to a lower tier car, when it makes sense"). What is held:
     1. EVERY CAR CAN BE FULLY FITTED: in each of its slots a part of every grade fits it, the race grade from its own tier.
     2. THE FAMILIES (the garage, 22 December: no tiers): street parts fit every car; the turbo kit fits the fours and sixes, the supercharger the V8s and up (cars.js `engine`); suspension follows
        where the engine sits; every car's slot takes one sport and one race part, the race part in the sport part's family.
     3. THE SHOP: a separate screen lists each part and the cars it fits; the garage fits parts and sells none.
     4. THE PRICES: a part costs more as its grade rises.
     5. OWNING: the shop puts a bought part on the shelf (or on a car it was bought for, if it fits); it is refused when the purse is short or the part unknown or does not fit that car; a part sits
        on one car at a time, fitting moves it and puts the slot's old part back on the shelf; taking off keeps it owned; stored junk is cleaned.
     6. OLD SAVES: bought levels become parts, one of every grade up to the level, the highest fitted, so every car drives as it did; Game.jsx turns them over once and keeps the credits.
   SABOTAGE (run 22 December, the garage): the supercharger's family set to "small" in parts.js FAILED the every-grade line (the V8 cars had no sport engine part), the supercharger line and the one-of-each line; put back, all ok.
   Run: node tools/verify-parts.mjs
   ===================================================================== */
// check-input: ../src/game/parts.js
// check-input: ../src/game/upgrades.js
// check-input: ../src/game/cars.js
// check-input: ../src/game/Game.jsx
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS } from "../src/game/cars.js";
import * as U from "../src/game/upgrades.js";
import * as P from "../src/game/parts.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };

console.log("1. every car can be fully fitted");
const short = [];
for (const id of CAR_IDS) for (const slot of U.SLOTS) for (let g = 1; g <= U.LEVELS; g++) if (!P.partForLevel(id, slot, g)) short.push(`${id} ${slot} ${g}`);
check(short.length === 0, `each of the ${CAR_IDS.length} cars has a part of every grade in every slot${short.length ? `: missing ${short.slice(0, 6).join(", ")}` : ""}`);

console.log("2. the families");
const street = P.PARTS.filter((p) => p.grade === 1);
check(street.length === 3 && street.every((p) => p.fits.length === CAR_IDS.length), "a street part for each slot, each fitting every car");
const big = (id) => CARS[id].engine === "big";
check(P.PART.turbo.fits.length > 1 && P.PART.turbo.fits.every((id) => !big(id)) && CAR_IDS.filter((id) => !big(id)).every((id) => P.fits("turbo", id)), `the turbo kit fits the ${P.PART.turbo.fits.length} cars with a four or a six, and no V8`);
check(P.PART.supercharger.fits.length > 1 && P.PART.supercharger.fits.every(big) && !P.fits("supercharger", "wagon"), `the supercharger fits the ${P.PART.supercharger.fits.length} cars with a V8 or bigger, and nothing else`);
const family = P.PARTS.filter((p) => p.grade >= 2);
check(family.every((p) => p.fits.length >= 2 && p.fits.length < CAR_IDS.length) && CAR_IDS.every((id) => U.SLOTS.every((slot) => [2, 3].every((g) => family.filter((p) => p.slot === slot && p.grade === g && p.fits.includes(id)).length === 1))), "each sport and race part is shared by two or more cars but not all, and every car's slot takes exactly one of each");
check(P.PART["track-susp"].fits.every((id) => CARS[id].layout !== "front") && P.PART.coilovers.fits.every((id) => CARS[id].layout === "front") && P.fits("track-susp", "midengine"), "suspension follows where the engine sits: coilovers on front-engine cars, track suspension on mid and rear-engine ones (the rear-engine coupe too)");
const pairs = family.filter((p) => p.grade === 2).every((p) => { const r = family.find((q) => q.grade === 3 && q.slot === p.slot && q.family === p.family); return r && r.fits.join() === p.fits.join(); });
check(pairs, "a race part fits the same family as the sport part below it");

console.log("3. the shop");
const shopSrc = readFileSync("src/game/Game.jsx", "utf8");
check(/export function PartsShop/.test(shopSrc) && /Fits \{p\.fits\.length === CAR_IDS\.length \? "every car"/.test(shopSrc), "the parts shop lists every part with the cars it fits");
check(!/onBuy/.test(shopSrc.slice(shopSrc.indexOf("export function Showcase"), shopSrc.indexOf("export function PartsShop"))), "the garage fits parts but sells none: buying is in the shop");

console.log("4. the prices");
check(CAR_IDS.every((id) => U.SLOTS.every((slot) => { const pr = [1, 2, 3].map((g) => P.partForLevel(id, slot, g).price); return pr[0] < pr[1] && pr[1] < pr[2]; })), `every part's price rises with its grade (${P.GRADE_PRICE.slice(1).join(", ")} credits)`);

console.log("5. owning");
let s = P.emptyParts();
const r0 = P.buyPart(s, 5000, "turbo");
check(!!r0 && r0.credits === 5000 - P.PART.turbo.price && r0.parts.owned.length === 1 && P.whereIs(r0.parts, r0.parts.owned[0].uid) === null, `the shop sells the turbo kit for ${P.PART.turbo.price} onto the shelf, fitted nowhere`);
const r1 = P.buyPart(s, 5000, "turbo", "wagon");
check(!!r1 && P.upgradesOf(r1.parts).wagon?.engine === 2, `bought for a car it fits, it goes on that car (engine level ${P.upgradesOf(r1?.parts).wagon?.engine})`);
check(P.buyPart(s, 100, "turbo") === null && P.buyPart(s, 99999, "supercharger", "wagon") === null && P.buyPart(s, 99999, "nonsense") === null, "refused: a short purse, a part bought for a car it does not fit, an unknown part");
const uid = r1.parts.owned[0].uid, moved = P.fit(r1.parts, uid, "citycar");
check(P.upgradesOf(moved).citycar?.engine === 2 && !P.upgradesOf(moved).wagon && P.whereIs(moved, uid)?.car === "citycar", "fitting the turbo kit to the Kestrel moves it: the Grimsel goes back to stock");
const r2 = P.buyPart(moved, 5000, "street-engine", "citycar");
const shelf = r2.parts.owned.find((o) => o.part === "turbo").uid;
check(P.upgradesOf(r2.parts).citycar.engine === 1 && P.whereIs(r2.parts, shelf) === null && P.ownedOf(r2.parts, "turbo").length === 1, "a new part in the slot puts the old one back on the shelf, still owned");
check(P.fit(r2.parts, shelf, "wingedhatch") === null, "an owned part will not go on a car it does not fit (the turbo kit on the V8 Gale)");
const off = P.takeOff(r2.parts, "citycar", "engine");
check(!P.upgradesOf(off).citycar && off.owned.length === 2, "taking a part off leaves the car stock and the part owned");
const junk = P.cleanParts({ owned: [{ uid: 1, part: "turbo" }, { uid: 1, part: "turbo" }, { uid: 2, part: "nonsense" }, { uid: 3, part: "supercharger" }], fitted: { wagon: { engine: 3 }, citycar: { engine: 1 }, estate: { engine: 1 }, nocar: { engine: 1 } } });
check(junk.owned.length === 2 && !junk.fitted.wagon && junk.fitted.estate?.engine === 1 && !junk.fitted.citycar && !junk.fitted.nocar && junk.next === 4, "stored junk is cleaned: a repeated uid, an unknown part, a part fitted where it does not fit or twice, an unknown car");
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
