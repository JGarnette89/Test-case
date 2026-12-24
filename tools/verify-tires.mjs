/* =====================================================================
   THE TIRES (src/game/tires.js; Jay, 23 December 2026: "We could add tire options that would let a player specialize towards a certain road type. Summers grip better out of snow, but snow offers a large multiplier, all
   weather/seasons can split the difference", and of the car as it already drove in snow: "I'm using this as a benchmark for all-season tires").
     1. THE GRIP: all-seasons are the car as it was; summers hold more on a clear road and less in snow, winters the other way about and by more; never more in snow than on a clear road.
     2. ONE PLACE: it is the same for every car and with any parts, and what the run, the haze and the garage's numbers read.
     3. ON THE ROAD: the same thumb on each set, in snow and in deep snow; and deep snow driven gently on the wrong set.
     4. THE SHOP AND THE GARAGE: two sets for sale, for every car; the all-seasons come back when a set is taken off; one set is on one car.
     5. THE EXITS: the card says which roads suit the tires.
   Usage: node tools/verify-tires.mjs [sections]
   ===================================================================== */
// check-input: ../src/game/Game.jsx
import { readFileSync } from "node:fs";
import { TIRES, TIRE_IDS, onTires, tireOn, onRoad, slideOf, fitOf, tiresOf } from "../src/game/tires.js";
import { WEATHER, WEATHERS, weatherOf, mixWeather } from "../src/game/conditions.js";
import { CARS, CAR_IDS, DEFAULT_CAR, RIG_ID, carIn } from "../src/game/cars.js";
import * as P from "../src/game/parts.js";
import * as U from "../src/game/upgrades.js";
import { hazeFor, stopDistance } from "../src/game/lowcam.js";
import { layoutOf, LAP } from "../src/game/sections.js";
import { cardOf } from "../src/game/sideroads.js";
import { newEndless, enTick, onTracks } from "../src/game/endless.js";
import { thumbOn, roadLike } from "./lib/snow-thumb.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number), on = (n) => !want.length || want.includes(n);
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1), car = CARS[DEFAULT_CAR], of = (t, w, c = car) => carIn(onTires(c, t), w);

if (on(1)) {
  console.log("1. the grip");
  check(WEATHERS.every((w) => JSON.stringify(of("all", w)) === JSON.stringify(carIn(car, w))) && of("all", "clear") === car, "the all-seasons are what a car is on when nothing else is fitted, and on a dry road that is the car itself");
  const g = (t, w) => of(t, w).grip / car.grip, b = (t, w) => of(t, w).brake / car.brake, row = (w) => TIRE_IDS.map((t) => `${TIRES[t].short} ${g(t, w).toFixed(2)}`).join(", ");
  console.log(`     case arose: of a dry road's grip on all-seasons: ${WEATHERS.map((w) => `${w}: ${row(w)}`).join("; ")}`);
  check(["clear", "rain", "fog"].every((w) => g("summer", w) > g("all", w) && g("all", w) > g("winter", w) && b("summer", w) > b("all", w) && b("all", w) > b("winter", w)), "summers turn and stop hardest on dry roads and in rain, winters least");
  check(g("winter", "snow") > 1.3 * g("all", "snow") && g("summer", "snow") < g("all", "snow") && b("winter", "snow") > b("all", "snow") && b("summer", "snow") < b("all", "snow"), "in snow it is the other way about, and the winters' lead there is a large one");
  /* REVISED 23 December (Jay: "For summer I want more like +25% to dry grip and -30% on very poor roads. All season should benefit slightly from bad weather and provide no benefit to good weather."): the all-seasons were the car as it was in every weather, and summers had 1.15 and 0.85 */
  const of1 = (t, w) => tireOn(t, w), poor = ["rain", "heavy", "snow"], good = ["clear", "fog"];
  check(good.every((w) => of1("summer", w) === 1.25 && of1("all", w) === 1) && of1("summer", "snow") === 0.7 && ["rain", "heavy"].every((w) => of1("summer", w) < 1.25 && of1("summer", w) > 0.7) && of1("summer", "heavy") < of1("summer", "rain"), "Jay's numbers: summers 25% up on a dry road, 30% down in snow, rain and then heavy rain in between");
  check(poor.every((w) => of1("all", w) > 1 && of1("all", w) <= 1.08) && slideOf("all") > 0.88 && slideOf("all") < 1, `all-seasons gain a little in bad weather only (${poor.map((w) => `${w} ${of1("all", w)}`).join(", ")}), so the snow Jay drove slides ${slideOf("all").toFixed(2)} of what it did`);
  const gain = g("winter", "snow") / g("all", "snow"), give = g("all", "clear") / g("winter", "clear");
  check(gain - 1 > 2 * (give - 1), `winters gain ${(100 * (gain - 1)).toFixed(0)}% in snow for ${(100 * (1 - 1 / give)).toFixed(0)}% on a clear road`);
  let over = 0, n = 0; for (const t of TIRE_IDS) for (let h = 0.3; h <= 1.0001; h += 0.05) for (let f = 0; f <= 1.0001; f += 0.1) { const W = mixWeather("clear", "snow", f), T = onTracks(W, { hold: h, share: f }), c = of(t, T); n++; if (c.grip > of(t, "clear").grip + 1e-9 || c.brake > of(t, "clear").brake + 1e-9) over++; }
  check(n > 300 && over === 0, `no snow, track or weather coming in ever holds more than a clear road does on the same tires (${n} tried)`);
  check(slideOf("winter") < 0.7 && slideOf("summer") > 1.15, `winters take the slide down to ${slideOf("winter").toFixed(2)} of the all-seasons', summers take it up to ${slideOf("summer").toFixed(2)}`);
}
if (on(2)) {
  console.log("2. one place");
  const ups = { engine: 3, brakes: 2, handling: 3 };
  check(CAR_IDS.every((id) => [null, ups].every((u) => { const c = U.tunedCar(id, u), w = U.tunedCar(id, { ...(u ?? {}), tires: "winter" }); return Math.abs(carIn(w, "snow").grip / carIn(c, "snow").grip - WEATHER.snow.winter / WEATHER.snow.all) < 1e-9 && Math.abs(carIn(w, "clear").brake / c.brake - WEATHER.clear.winter) < 1e-9 && w.topKmh === c.topKmh && w.A0 === c.A0; })), `every one of the ${CAR_IDS.length} cars, stock and fully built, gets the same share, and only its grip and brakes change`);
  check(U.tunedCar(DEFAULT_CAR, null) === car && U.tunedCar(DEFAULT_CAR, { tires: "all" }) === car && tiresOf(U.tunedCar(RIG_ID, { tires: "winter" })) === "all", "a stock car on its own tires is still the car itself, and the truck has no sets");
  const src = CAR_IDS.concat(RIG_ID).every((id) => CARS[id].summer == null && CARS[id].winter == null) && !/WEATHER|summer|winter/.test(readFileSync("src/game/cars.js", "utf8").slice(0, 9000).split("const SPEC")[1] ?? "");
  check(src, "no car has numbers of its own for it");
  const far = (t) => hazeFor(DEFAULT_CAR, "snow", onTires(car, t)).start, stop = (t) => stopDistance(of(t, "snow"));
  check(far("summer") > far("all") && far("all") > far("winter") && TIRE_IDS.every((t) => far(t) >= stop(t)), `the haze always starts past where the car can stop on its tires: ${TIRE_IDS.map((t) => `${TIRES[t].short} ${far(t)} m`).join(", ")}`);
}
if (on(3)) {
  console.log("3. on the road");
  const drive = thumbOn(roadLike(SEEDS, (q) => q.extra === "snow" && q.kind === "express")), say = (r) => `${r.past.toFixed(1)} m past, then within ${r.rms.toFixed(2)}`;
  const R = Object.fromEntries(["clear", "loose", "deep"].map((k) => [k, Object.fromEntries(TIRE_IDS.map((t) => [t, drive(k, 90, true, t)]))]));
  for (const [k, r] of Object.entries(R)) console.log(`     case arose: ${k}, 90 km/h, one move across by the same thumb: ${TIRE_IDS.map((t) => `${TIRES[t].short} ${say(r[t])}`).join("; ")}`);
  check(Object.values(R.clear).every((r) => !r.end && r.past < 0.6 && r.rms < 0.2) && R.clear.summer.past < R.clear.winter.past, "on a clear road all three hold, summers the closest");
  check(["loose", "deep"].every((k) => R[k].winter.past < R[k].all.past - 0.2 && R[k].all.past < R[k].summer.past - 0.1 && R[k].winter.rms < 0.7 * R[k].all.rms), "in snow and in deep snow winters go least far past the mark, then all-seasons, then summers");
  check(R.deep.summer.slip > R.loose.summer.slip && R.deep.all.slip > R.loose.all.slip && R.deep.winter.past < R.loose.all.past, "deep snow slides more on every set, and on winters it is easier than ordinary snow on all-seasons");
  /* through a whole deep snow road by a late thumb: gently at 60 km/h on summers, and at 90 on winters */
  const deep = SEEDS.flatMap((sd) => layoutOf(sd, { sides: true }).sides.map((q, i) => ({ sd, i, ...q }))).filter((q) => q.extra === "deep"), roads = ["ridge", "express", "trucks"].map((k) => deep.find((q) => q.kind === k));
  const gentle = roads.map((q) => thumbOn(q).through("summer", 60, 0.6)), winter = roads.map((q) => thumbOn(q).through("winter", 90, 1)), hard = roads.map((q) => thumbOn(q).through("summer", 110, 1));
  console.log(`     case arose: three deep snow roads each: summers driven gently at 60 km/h ${gentle.filter((r) => r.done).length} of 3 through, winters at 90 ${winter.filter((r) => r.done).length} of 3, summers pushed at 110 ${hard.filter((r) => r.done).length} of 3`);
  check(gentle.every((r) => r.done) && winter.every((r) => r.done) && hard.filter((r) => r.done).length <= 1, "deep snow can be got through on the wrong tires, gently; pushed on them, it can't");
}
if (on(4)) {
  console.log("4. the shop and the garage");
  const sets = P.PARTS.filter((p) => p.tires);
  check(sets.length === 2 && sets.map((p) => p.tires).join() === "summer,winter" && sets.every((p) => p.fits.length === CAR_IDS.length && p.price === P.TIRE_PRICE && p.slot === "tires"), `summer and winter sets, ${P.TIRE_PRICE} credits each, for every car`);
  let s = P.buyPart(P.emptyParts(), 5000, "winter-tires", "wagon").parts; const uid = s.owned[0].uid;
  check(P.upgradesOf(s).wagon?.tires === "winter" && U.tunedCar("wagon", U.upsOf(P.upgradesOf(s), "wagon")).tires === "winter", "a set fitted in the garage is what the car runs on");
  const moved = P.fit(s, uid, "citycar"), off = P.takeOff(moved, "citycar", "tires");
  check(!P.upgradesOf(moved).wagon && P.upgradesOf(moved).citycar?.tires === "winter" && !P.upgradesOf(off).citycar && off.owned.length === 1, "it moves from car to car, and taken off, the all-seasons are back and the set is still owned");
  const two = P.fit(P.buyPart(moved, 5000, "summer-tires", "citycar").parts, uid, "citycar");
  check(P.upgradesOf(two).citycar.tires === "winter" && P.whereIs(two, 2) === null, "one set at a time on a car");
  const kept = P.cleanParts(JSON.parse(JSON.stringify(moved))), bad = P.cleanParts({ owned: [{ uid: 1, part: "turbo" }], fitted: { wagon: { tires: 1 } }, next: 2 });
  check(JSON.stringify(kept) === JSON.stringify(moved) && !bad.fitted.wagon, "a saved set is read back as it was, and nothing else can sit where the tires go");
  const src = readFileSync("src/game/Game.jsx", "utf8");
  const roads = [...src.matchAll(/\["(Snow|Rain)", roadOf\(\{ seed: (\d+)/g)].filter((m) => src.lastIndexOf("TIRE_ROADS", m.index) > src.lastIndexOf("COMPARE_ROADS", m.index)).map((m) => [m[1], layoutOf(+m[2], { sides: true }).sides.slice(0, 2).map((q) => q.extra).sort().join()]);
  check(roads.length === 2 && roads[0][1] === "deep,snow" && roads[1][1] === "heavy,rain", `the comparison's roads have the exits it says (${roads.map((r) => r.join(": ")).join("; ")})`);
  check(/<TireRack id=\{id\}/.test(src) && /PART_SLOTS\.map\(\(slot\)/.test(src), "the garage shows the three sets, and the shop sells the two");
}
if (on(5)) {
  console.log("5. the exits");
  let right = 0, wrong = 0, none = 0, bad = "";
  for (const sd of SEEDS.slice(0, 12)) { const lay = layoutOf(sd, { sides: true });
    for (const wx of [null, "clear", "rain", "heavy", "snow"]) for (const t of TIRE_IDS) lay.sides.forEach((s, i) => { if (!s.exits) return; const c = cardOf({ lay, sec: 0, u: (s.fork - 300 + LAP) % LAP, lap: LAP, tires: t, wx });
      const roads = s.exits === 2 ? [lay.sides[i + 1], s] : [s]; c.rows.forEach((q, n) => { const x = roads[n].extra, w = x === "deep" ? "snow" : ["rain", "heavy", "snow"].includes(x) ? x : wx ?? "clear", want = t === "all" ? null : (t === "winter" ? w === "snow" : w === "clear" || w === "rain") ? "Right tires: " : "Wrong tires: ", has = /^(Right|Wrong) tires: /.exec(q.say)?.[0] ?? null; if (has !== want || q.say.length > 56) bad ||= `${t}: ${q.say}`; if (!has) none++; else if (/Right/.test(has)) right++; else wrong++; }); }); }
  console.log(`     case arose: ${right} roads right for the tires, ${wrong} wrong, ${none} told on all-seasons, which are never the wrong ones`);
  check(right > 50 && wrong > 50 && none > 50 && !bad, `each exit's card says whether the road suits the tires, and says nothing on all-seasons${bad ? ` (${bad})` : ""}`);
  check(fitOf("winter", "snow") === 1 && fitOf("summer", "snow") === -1 && fitOf("summer") === 1 && fitOf("winter") === -1 && fitOf("summer", "heavy") === -1 && fitOf("winter", "heavy") === -1 && TIRE_IDS.length === 3 && WEATHERS.every((w) => fitOf("all", w) === 0) && Math.abs(onRoad("all", 0.6, "snow") - 0.63) < 1e-9 && tireOn("nonsense", "snow") === tireOn("all", "snow") && weatherOf("snow").winter > 1, "winters suit snow, summers dry roads and rain, and in heavy rain neither beats the all-seasons");
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
