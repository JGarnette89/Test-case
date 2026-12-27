/* =====================================================================
   THE UPGRADES' CHECK (Jay, 17 December: the chosen car "expand and show stats before the game itself starts ... where the user spends points/currency to upgrade their car at the
   current tier and can see the change in appearance clearly"; the plan he approved: Engine, Brakes and Handling, three levels each, every level a part you can see).
     (Revised 22 December for the garage: no tiers; the ceiling is a set gain over the car's own stock; the garage fits parts and the parts shop sells them.)
     1. THE NUMBERS (upgrades.js): every level makes its slot better; a fully upgraded car stays under the next tier's base in every slot (Jay, 6 December), and its specialist
        keeps its lead in its own tier; the Hypercars' top speed never passes the 370 km/h the camera is measured to; a stock car is cars.js's own.
     2. THE PURSE: the prices rise by level and by tier; a run's credits; buying takes the price, refuses what the purse cannot pay, a full slot, the truck; stored junk is cleaned.
     3. THE RUN (endless.js): a stock car's run is exactly what it was; an upgraded one is driven as upgraded (a faster engine is faster, the sight and haze follow its stop).
     4. ON THE CAR (three/actors.js, the Blender models): each level adds parts; brakes put four upgraded wheels where the stock ones were; handling lowers the body; every car,
        fully upgraded, stays inside the sim's 4.5 by 1.8 m car.
     5. THE SCREENS: the showcase renders its numbers and three slots with Buy buttons of 44 px or more, disabled when the purse is short; the car choice shows a car as upgraded.
   SABOTAGE (run 17 December): GAIN at 0.4 in upgrades.js FAILED the ceiling check of section 1 on ten cars; at 0.15, all ok.
   REVISED 18 December (Jay: upgrades too small): the ceiling is the car's own make in the tier above, and a new line holds a maxed car at least 80% of the way there.
   SABOTAGE (run 18 December): TOP_GAP at 30 km/h (the Hatch to 180) FAILED the 80% line on twelve cars; at 5, all ok.
   Run: node tools/verify-upgrades.mjs
   ===================================================================== */
// check-input: ../src/game/upgrades.js
// check-input: ../src/game/cars.js
// check-input: ../src/game/endless.js
// check-input: ../src/game/lowcam.js
// check-input: ../src/game/three/actors.js
// check-input: ../src/game/three/carmodels.js
// check-input: ../src/game/three/models/cars.glb.js
// check-input: ../src/game/Game.jsx
import { readFileSync } from "node:fs";
import { SOLD } from "../src/game/exhaust.js";
import * as THREE from "three";
import path from "node:path";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CARS, CAR_IDS, RIG_ID, inputsOf } from "../src/game/cars.js";
import * as U from "../src/game/upgrades.js";
import { newEndless, enTick, sightFor } from "../src/game/endless.js";
import { lowSightFor } from "../src/game/lowcam.js";
import { loadCarModels } from "../src/game/three/carmodels.js";
import { setCarModels, newActors, updateActors, UP_DROP, carModelIdOf } from "../src/game/three/actors.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const MAX = { engine: U.LEVELS, brakes: U.LEVELS, handling: U.LEVELS };
/* THE CEILING (the garage, Jay, 22 December: no tiers): a fully fitted car is its stock self plus upgrades.js ENGINE_GAIN on the top (held to the camera's 370 km/h) and off the 0-100, and BRAKE_GAIN
   and GRIP_GAIN on its brakes and grip. (Before, it stopped just under its make's car in the tier above.) */
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const asSet = (c) => { const s = CARS[c.id]; return near(c.topKmh, Math.min(U.MAX_TOP, s.topKmh * (1 + U.ENGINE_GAIN))) && near(c.stated, s.stated * (1 - U.ENGINE_GAIN)) && c.t100 < s.t100 && near(c.brake, s.brake + U.BRAKE_GAIN) && near(c.grip, s.grip + U.GRIP_GAIN); };

console.log("1. the numbers");
check(CAR_IDS.every((id) => U.tunedCar(id, U.noUps()) === CARS[id] && U.tunedCar(id, null) === CARS[id]), "a stock car is cars.js's own object");
let better = true;
for (const id of CAR_IDS) for (const slot of U.SLOTS) for (let n = 0; n < U.LEVELS; n++) {
  const a = U.tunedCar(id, { ...U.noUps(), [slot]: n }), b = U.tunedCar(id, { ...U.noUps(), [slot]: n + 1 });
  const ok = slot === "engine" ? b.t100 < a.t100 && b.topKmh >= a.topKmh : slot === "brakes" ? b.brake > a.brake : b.grip > a.grip;
  if (!ok) { better = false; console.log(`     ${id} ${slot} ${n} -> ${n + 1} is not better`); }
}
check(better, "every level of every slot makes the car better in that slot (an engine level: a quicker 0-100, and a faster top below the Hyper tier)");
const maxed = CAR_IDS.map((id) => U.tunedCar(id, MAX));
check(maxed.every(asSet), `fully fitted, every car gains the set share in every slot (the Gust: ${CARS.hatch.topKmh} to ${Math.round(maxed[0].topKmh)} km/h; off: ${maxed.filter((c) => !asSet(c)).map((c) => c.id).join(", ") || "none"})`);
check(maxed.every((c) => c.topKmh <= U.MAX_TOP) && maxed.some((c) => CARS[c.id].topKmh * (1 + U.ENGINE_GAIN) > U.MAX_TOP), `no car fully fitted passes the ${U.MAX_TOP} km/h the camera is measured to, though some would without the hold`);
check(U.tunedCar("longtail", MAX).topKmh === U.MAX_TOP && U.tunedCar("longtail", MAX).t100 < CARS.longtail.t100, `the Supercell, already at ${U.MAX_TOP} km/h, keeps its top and quickens its launch`);
check(maxed.every((c) => c.exact !== undefined && Number.isFinite(c.A0) && Number.isFinite(c.P)), "an upgraded engine is derived again (cars.js deriveCar)");

console.log("2. the purse");
const p = (id, slot, n) => U.priceOf(id, { ...U.noUps(), [slot]: n }, slot);
check(CAR_IDS.every((id) => p(id, "engine", 0) < p(id, "engine", 1) && p(id, "engine", 1) < p(id, "engine", 2) && p(id, "engine", 3) === null), "prices rise by level, and a full slot has none");
check(p("longtail", "brakes", 0) > p("hatch", "brakes", 0), `and by the car's hidden class (${p("hatch", "brakes", 0)} to ${p("longtail", "brakes", 0)} credits for a first level; the game sells parts now, parts.js)`);
check(U.creditsFromSearch("?cars=all&credits=5000") === 5000 && U.creditsFromSearch("?credits=999999") === 100000 && U.creditsFromSearch("?credits=-5") === null && U.creditsFromSearch("") === null, "?credits=N tops the purse up for testing, at most 100,000");
check(U.creditsFor(5432) === 543 && U.creditsFor(0) === 0 && U.creditsFor(NaN) === 0 && U.creditsFor(-3) === 0, "a run's credits: 1 for every 10 points");
const b1 = U.buy({}, 1000, "hatch", "engine");
check(b1 && b1.credits === 850 && b1.upgrades.hatch.engine === 1 && b1.upgrades.hatch.brakes === 0, "buying takes the price and adds the level");
check(U.buy({}, 100, "hatch", "engine") === null, "a purse short of the price buys nothing");
check(U.buy({ hatch: { engine: 3, brakes: 0, handling: 0 } }, 99999, "hatch", "engine") === null, "a full slot buys nothing");
check(U.buy({}, 99999, RIG_ID, "engine") === null && U.buy({}, 99999, "hatch", "nitro") === null, "nor the truck, nor a slot that is not one");
const junk = U.cleanUpgrades({ hatch: { engine: 9, brakes: -1, handling: "2" }, nope: { engine: 1 }, wagon: null, gt: { engine: 2.5 } });
check(JSON.stringify(junk) === JSON.stringify({ hatch: { engine: 3, brakes: 0, handling: 0 } }) && U.cleanCredits("x") === 0 && U.cleanCredits(12.7) === 12, "stored junk is cleaned: levels held to 0..3, unknown cars and bad numbers dropped");

console.log("3. the run");
const seed = 7, drive = (es, s) => { let e = es; for (let i = 0; i < s / 0.05 && !e.end; i++) e = enTick(e, { steer: 0, slider: 1 }); return e; };
const plain = newEndless(seed, { car: "hatch" }), stock = newEndless(seed, { car: "hatch", spec: CARS.hatch });
check(stock.spec === undefined && JSON.stringify(drive(plain, 10).me) === JSON.stringify(drive(stock, 10).me), "a stock car's run carries no upgrade and drives exactly as it did");
const tuned = U.tunedCar("hatch", { engine: 3, brakes: 0, handling: 0 }), up = newEndless(seed, { car: "hatch", spec: tuned });
const dp = drive(plain, 5), du = drive(up, 5), vs = dp.me.v, vu = du.me.v;
check(up.spec === tuned && !dp.end && !du.end && vu > vs + 0.5, `an upgraded engine is driven: after 5 s flat out, ${(vu * 3.6).toFixed(0)} km/h against ${(vs * 3.6).toFixed(0)}`);
check(inputsOf(U.tunedCar("hatch", { engine: 0, brakes: 3, handling: 0 }), 20).brake > inputsOf(CARS.hatch, 20).brake, "upgraded brakes reach the sim");
check(lowSightFor("longtail", null, U.tunedCar("longtail", MAX)) < lowSightFor("longtail") && sightFor("gt", U.tunedCar("gt", MAX)) > sightFor("gt"), `the sight follows the upgraded car: the Longtail's low camera haze comes in with its shorter stop (${lowSightFor("longtail")} to ${lowSightFor("longtail", null, U.tunedCar("longtail", MAX))} m), the GT's run looks further at its higher top`);

console.log("4. on the car");
const models = await loadCarModels();
setCarModels(models);
const pose = (id, ups) => ({ id: "me", n: 0, player: true, x: 0, y: 0, z: 0, heading: 0, kind: "car", carId: id, colour: "#c8322b", length: 4.5, width: 1.8, ...(ups ? { ups } : {}) });
function built(id, ups) {
  const A = newActors(new THREE.Scene());
  updateActors(A, [pose(id, ups)], 0);
  const e = A.byId.get("me");
  e.root.updateMatrixWorld(true);
  let meshes = 0, look = e.paintParts[0];
  while (look && look.parent !== e.body) look = look.parent;
  const b = new THREE.Box3(), names = new Set();
  (look ?? e.body).traverse((o) => { if (o.name) names.add(o.name); if (!o.isMesh || o.isSprite || o.userData.effect) return; meshes++; b.expandByObject(o); });
  return { e, look, meshes, b, names };
}
/* Two cars: the Gust (hatch), drawn with its garage model (heroes.glb, 23 December), and the Grimsel (wagon), still drawn with its body's model. Both must behave the same way. */
for (const id of ["hatch", "wagon"]) {
  const name = CARS[id].name, model = carModelIdOf(pose(id, null)), tpl = models[model], drop = tpl.userData.drop ?? UP_DROP;
  const s0 = built(id, null);
  let adds = true;
  for (const slot of U.SLOTS) for (let n = 1; n <= U.LEVELS; n++) {
    const a = built(id, { ...U.noUps(), [slot]: n - 1 }), b = built(id, { ...U.noUps(), [slot]: n });
    const ok = slot === "handling" && n === 1 ? true : b.meshes > a.meshes || [...b.names].some((x) => !a.names.has(x));
    if (!ok) { adds = false; console.log(`     ${id} ${slot} ${n} adds nothing`); }
  }
  check(adds, `on the ${name} (${model}), every engine, brakes and handling level adds a part you can see (handling 1 is the lower stance)`);
  const br = built(id, { engine: 0, brakes: 1, handling: 0 });
  const wheels = []; br.look.traverse((o) => { if (o.name === `${model}+brakes1`) wheels.push(o); });
  const stockWheels = [...s0.names].filter((n) => /~wheel_/.test(n));
  check(wheels.length === 4 && ![...br.names].some((n) => /~wheel_/.test(n)) && new Set(wheels.map((w) => Math.sign(w.scale.z))).size === 2, `${name}: brakes 1 puts four upgraded wheels where the stock ones were, two of them mirrored (${wheels.length} wheels; stock ${stockWheels.length || "whole model"})`);
  const hd = built(id, { engine: 0, brakes: 0, handling: 1 });
  const bodyY = []; hd.look.traverse((o) => { if (o.isGroup && o.position.y < 0) bodyY.push(o.position.y); });
  check(bodyY.some((y) => Math.abs(y + drop) < 1e-9), `${name}: handling 1 lowers the body ${(drop * 100).toFixed(1)} cm on its wheels`);
  check(built(id, null).meshes === s0.meshes && s0.names.has(model), `${name}: a stock car is drawn from its whole model, as before`);
}
/* a garage car's mirrors (and a roadster's side pipes) stand out of the sim's 1.8 m, up to 1.96 m in all, as verify-carmodels allows */
const fits = CAR_IDS.map((id) => { const m = built(id, MAX), s = m.b.getSize(new THREE.Vector3()), hero = carModelIdOf(pose(id, null)).startsWith("hero_"); return { id, ok: s.x <= 4.5 + 0.1 && s.z <= (hero ? 1.96 : 1.8 + 0.01) && m.b.min.y >= -0.001, s }; });
check(fits.every((f) => f.ok), `fully upgraded, every car is drawn inside 4.5 m by 1.8 m (garage cars with their mirrors 1.96 m; widest ${Math.max(...fits.map((f) => f.s.z)).toFixed(3)} m)${fits.filter((f) => !f.ok).map((f) => ` ${f.id}`).join("")}`);

console.log("5. the screens");
const { build } = await import("vite");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "upgrades-"));
globalThis.navigator ??= { userAgent: "node" };
await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/Game.jsx"), output: { format: "es", entryFileNames: "screen.mjs" } } } });
const mod = await import(pathToFileURL(path.join(tmp, "screen.mjs")).href);
const btns = (html) => [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map((x) => ({ attrs: x[1], h: Number(/min-height:(\d+)px/.exec(x[1])?.[1] ?? 0), text: x[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(), off: /disabled/.test(x[1]) }));
/* Since 22 December the showcase sells parts (parts.js): the Hatch with engine 1 and handling 3 as an old save turns into parts. */
const P = await import("../src/game/parts.js");
const hatchParts = P.migrate({ hatch: { engine: 1, brakes: 0, handling: 3 } });
/* THE GARAGE (Jay, 22 December): the car's own parts, fitted or on the shelf, and no selling: parts are bought in the shop (PartsShop). */
const poor = renderToStaticMarkup(createElement(mod.Showcase, { id: "hatch", parts: hatchParts, credits: 100, onFit() {}, onTakeOff() {}, onShop() {}, onDrive() {}, onBack() {} }));
const t1 = U.tunedCar("hatch", { engine: 1, brakes: 0, handling: 3 });
check(poor.includes(`${Math.round(t1.topKmh)} km/h`) && poor.includes(`${t1.t100.toFixed(1)} s`) && /Stop from 100/.test(poor) && /Grip/.test(poor), "the garage shows the car's numbers as fitted");
const gb = btns(poor), offs = gb.filter((b) => b.text === "Take off"), fitB = gb.filter((b) => b.text === "Fit");
check(offs.length === 2 && fitB.length === 2 && gb.every((b) => !/^Buy/.test(b.text)) && /Fitted: Intake and exhaust/.test(poor) && /Fitted: Splitter and wing/.test(poor) && /no brakes parts for this car yet/.test(poor), `the garage shows the Gust's own parts: two fitted (Take off), two on the shelf (Fit), none sold here, and a slot with none says so`);
check([...offs, ...fitB].every((b) => b.h >= 44) && gb.some((b) => b.text === "Drive" && b.h >= 44) && gb.some((b) => /Parts shop/.test(b.text)), "its buttons are 44 px or more, beside Drive and the way to the parts shop");
/* THE EQUIPPED CAR (Jay, 27 December: "Car now sits in the garage (upgradable) and the user continually works on it"): Endless opens on it, with the player's other cars beside it and the way to buy one. */
const home = renderToStaticMarkup(createElement(mod.Showcase, { id: "citycar", mine: ["hatch", "wagon", "citycar"], credits: 1200, settings: createElement("i", null, "SETTINGS"), onEquip() {}, onCars() {}, onFit() {}, onTakeOff() {}, onShop() {}, onDrive() {}, onBack() {} })), hb = btns(home);
check(/Your garage/.test(home) && hb.filter((b) => b.text === "Drive" && b.h >= 44).length === 1 && hb.some((b) => /^Buy a car/.test(b.text) && b.h >= 44) && (home.match(/data-equip="/g) ?? []).length === 3 && (home.match(/data-equip="citycar" aria-pressed="true"/g) ?? []).length === 1 && (home.match(/aria-pressed="true"/g) ?? []).length === 1 && !home.includes("SETTINGS") && hb.some((b) => /^Drive settings/.test(b.text)), "the garage at home: one Drive, the player's three cars with the one in the garage marked, a way to buy another, and the drive's settings folded away");
const gameSrc = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
check(/if \(equipped && !isRig\(car\) && hasCar\(car\)\) showcase\(car\); else setPhase\("carchoice"\);/.test(gameSrc) && /setCar\(v\); setEquipped\(!isRig\(v\)\);/.test(gameSrc) && /setEquipped\(true\); setCar\(id\); writeJSON\(LAST_CAR_KEY, id\)/.test(gameSrc), "Endless opens the garage on the car last equipped, kept on the device; with none yet, or the truck, the choice");
const shopPoor = renderToStaticMarkup(createElement(mod.PartsShop, { parts: hatchParts, credits: 100, owned: ["hatch", "wagon", "citycar"], onBuy() {}, onBack() {} }));
const shopRich = renderToStaticMarkup(createElement(mod.PartsShop, { parts: hatchParts, credits: 5000, owned: ["hatch", "wagon", "citycar"], onBuy() {}, onBack() {} }));
const sp = btns(shopPoor).filter((b) => /^Buy/.test(b.text)), sr = btns(shopRich).filter((b) => /^Buy/.test(b.text));
check(sp.length === P.PARTS.length + SOLD.length && sr.length === sp.length && sp.every((b) => b.off) && sr.every((b) => !b.off && b.h >= 44), `the parts shop sells all ${P.PARTS.length} parts and the exhaust's ${SOLD.length}: with 100 credits every Buy is off, with 5,000 every one is on, 44 px or more`);
check(/Fits every car/.test(shopRich) && shopRich.includes(`${CARS.hatch.name} (yours)`) && /1 owned/.test(shopRich), "each part lists the cars it fits, the player's own marked, and how many the player owns");
const shopPipes = renderToStaticMarkup(createElement(mod.PartsShop, { parts: hatchParts, credits: 5000, owned: ["citycar"], pipes: { citycar: ["muffler-can"] }, exhaustCar: "citycar", exhaustFirst: true, onBuy() {}, onBack() {} }));
check(btns(shopPipes).filter((b) => /^Buy/.test(b.text)).length === sp.length - 1 && (shopPipes.match(/>Owned</g) ?? []).length === 1 && shopPipes.includes("EXHAUST FOR YOUR") && shopPipes.indexOf("EXHAUST FOR YOUR") < shopPipes.indexOf(">ENGINE<") && shopRich.indexOf("EXHAUST FOR YOUR") > shopRich.indexOf(">TIRES<"), "an exhaust part is sold once: owned, it says so and has no Buy; opened from the lift, the exhaust stands first");
const choice = renderToStaticMarkup(createElement(mod.CarChoice, { bests: {}, last: "hatch", region: "america", upgrades: { hatch: { engine: 3, brakes: 0, handling: 0 } }, credits: 1234, onPick() {}, onBack() {} }));
const card = btns(choice).find((b) => b.text.startsWith(`${CARS.hatch.name} `));
check(!!card && card.text.includes(`${Math.round(U.tunedCar("hatch", { engine: 3, brakes: 0, handling: 0 }).topKmh)} km/h`) && /Upgraded 3 of 9/.test(card.text) && /Credits: 1,234/.test(choice), "the car choice shows a car as upgraded, and the purse");
/* 18 December (Jay: the bar should "show how much it improves relatively to its stock self as the bar fills, with a visable indicator showing where the next tier starts", in "three visable chunks"). */
const gains = CAR_IDS.flatMap((id) => U.SLOTS.map((slot) => ({ id, slot, g: U.gainOf(id, slot) })));
check(gains.length === CAR_IDS.length * 3 && gains.every(({ g }) => g.steps.length === U.LEVELS && g.steps.every((x, k) => x - (k ? g.steps[k - 1] : 0) >= 0.2)), `every slot's bar starts at the car's stock number and fills in three chunks of a fifth of the bar or more (smallest ${Math.min(...gains.flatMap(({ g }) => g.steps.map((x, k) => x - (k ? g.steps[k - 1] : 0)))).toFixed(2)}, ${gains.length} bars)`);
check(gains.every(({ g }) => g.next == null && Math.abs(g.steps[2] - 1) < 1e-9), "with no tiers, every bar runs from the car as it came to fully fitted, which fills it");
const chunks = (html) => [...html.matchAll(/data-chunk="(\w+)"/g)].map((x) => x[1]);
const ch = chunks(poor);
check(ch.length === 9 && ch.filter((x) => x === "bought").length === 4 && !/data-next=""/.test(poor) && /fully fitted/.test(poor), `the garage draws three chunks a slot, ${ch.filter((x) => x === "bought").length} of them filled for engine 1 and handling 3, with no next tier's line`);
rmSync(tmp, { recursive: true, force: true });

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
