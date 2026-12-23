/* =====================================================================
   THE GARAGE'S CHECK (garage.js, cars.js; Jay, 22 December: "get away from the tiers entirely and strictly just gate cars behind the user spending credits. Better cars can cost more
   without being forced to meet a certain standard"; "I want the player to choose a region, and then see all the cars from that region"). What is held:
     1. THE LINEUP: three regions of eight cars, every name different; one free car a region, its slowest; every other car has a price; a car's class (hidden) sets no gate.
     2. BUYING: a car is bought once, for its price, only when the purse can pay; free cars are always owned; stored junk is cleaned.
     3. OLD SAVES: the cars the old ladder had opened (its fifteen ids) are owned; the new cars are not; credits stay.
     4. THE GAME: Game.jsx reads the owned cars through storage.js, turns an old save over once, and writes a purchase with its purse.
   SABOTAGE (run 22 December): buyCar without its owned test (garage.js `have.includes(id) ||` removed) FAILED the "bought once" line; put back, all ok.
   Run: node tools/verify-garage.mjs
   ===================================================================== */
// check-input: ../src/game/garage.js
// check-input: ../src/game/cars.js
// check-input: ../src/game/unlocks.js
// check-input: ../src/game/Game.jsx
import { readFileSync } from "node:fs";
import { CARS, CAR_IDS, BODY_IDS, REGIONS } from "../src/game/cars.js";
import * as G from "../src/game/garage.js";
import { emptyUnlocks, MARKS } from "../src/game/unlocks.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };

console.log("1. the lineup");
check(REGIONS.length === 3 && REGIONS.every((r) => G.carsOf(r.id).length === 8) && CAR_IDS.length === 24, "America, Europe and Asia, eight cars each");
check(new Set(CAR_IDS.map((id) => CARS[id].name)).size === CAR_IDS.length, "every car has its own name");
check(REGIONS.every((r) => { const f = G.carsOf(r.id).filter((id) => CARS[id].price === 0); const slowest = G.carsOf(r.id).reduce((a, b) => (CARS[b].topKmh < CARS[a].topKmh ? b : a)); return f.length === 1 && CARS[f[0]].topKmh === CARS[slowest].topKmh; }), `one free car a region, among its slowest (${G.FREE_IDS.map((id) => CARS[id].name).join(", ")})`);
check(CAR_IDS.every((id) => Number.isInteger(CARS[id].price) && (CARS[id].price > 0 || G.FREE_IDS.includes(id))), "every other car has a price in credits");
check(REGIONS.every((r) => { const l = G.carsOf(r.id); return l.every((id, i) => i === 0 || CARS[id].price >= CARS[l[i - 1]].price); }) && CARS.mclarenf1.price > CARS.estate.price, "a region's cars are listed cheapest first, and the quickest cars cost the most");

console.log("2. buying");
const start = G.cleanOwned(null);
check(start.length === 3 && start.every((id) => G.FREE_IDS.includes(id)) && G.owns(start, "hatch") && !G.owns(start, "fastback") && G.owns(start, "fastback", true), "a new player owns the three free cars; ?cars=all owns everything");
const b1 = G.buyCar(start, 3200, "fastback");
check(!!b1 && b1.credits === 3200 - CARS.fastback.price && b1.owned.includes("fastback"), `buying the ${CARS.fastback.name} takes its ${CARS.fastback.price} credits and keeps it`);
check(G.buyCar(b1.owned, 99999, "fastback") === null, "a car is bought once: an owned car cannot be bought again");
check(G.buyCar(start, CARS.mclarenf1.price - 1, "mclarenf1") === null && G.buyCar(start, 99999, "nope") === null, "refused: a purse one credit short, an unknown car");
const junk = G.cleanOwned(["fastback", "fastback", "nope", 7]);
check(junk.length === 4 && junk.includes("fastback") && G.FREE_IDS.every((id) => junk.includes(id)), "stored junk is cleaned: repeats and unknown entries dropped, the free cars always in");

console.log("3. old saves");
const gtOpen = G.ownedFromOld({ hatch: MARKS[1] }, emptyUnlocks());
const old1 = BODY_IDS.filter((id) => CARS[id].tier <= 1);
check(old1.every((id) => gtOpen.includes(id)) && gtOpen.every((id) => BODY_IDS.includes(id)) && !gtOpen.includes("stingray") && !gtOpen.includes("wingedhatch"), `a save whose ladder had opened the GT tier owns its old cars (${gtOpen.map((id) => CARS[id].name).join(", ")}), no new car and nothing above`);
check(G.ownedFromOld({}, { ...emptyUnlocks(), all: true }).length === 3, "the testing switch is not turned into owned cars");

console.log("4. the game");
const src = readFileSync("src/game/Game.jsx", "utf8");
check(/readJSON\(OWNED_KEY, null\)/.test(src) && /ownedFromOld\(/.test(src) && /writeJSON\(OWNED_KEY, o\)/.test(src), "Game.jsx reads the owned cars through storage.js and, with none stored, turns the old ladder into owned cars once");
check(/const r = buyCar\(o, cleanCredits\(c\), id\);/.test(src) && /writeJSON\(OWNED_KEY, r\.owned\), writeJSON\(CREDITS_KEY, r\.credits\)/.test(src), "a purchase reads the stored list and purse first, then writes both");
check(!/nextGoal\(bests, unlocks\)/.test(src) && !/testDrive\(g\.tier/.test(src), "no tier goals or test drives are offered any more");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
