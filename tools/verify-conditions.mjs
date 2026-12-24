/* =====================================================================
   THE ROAD'S CONDITIONS FROM THE REAL DATE AND CLOCK (src/game/conditions.js; Jay, 17 December 2026: the road follows the real date and time). What is held:
     1. THE SUN: Windsor's sunset on 17 December within 20 min of the almanac's 16:58, and on 21 June (summer time on) within 30 min of 21:13 [the almanac's, timeanddate.com for Windsor ON].
     2. THE TIME OF DAY: 17 December at 12:00 day, 16:50 dusk, 18:00 night, 07:45 dusk (the morning's twilight), 03:00 night.
     3. THE SEASON: December winter in Toronto, summer in Sydney; July the other way round; the hemisphere read from the zone's name.
     4. THE WEATHER: each season's share of each weather over 20 000 seeds within 1.5 points of ODDS; summer never snows; one seed gives one weather.
     5. THE LOCK: a locked time, season and weather are the run's; a locked season sets the real weather's odds.
     6. THE CAR (cars.js carIn): clear weather is the car itself; snow is ODDS' share of its grip and braking, and the brake the sim is sent is smaller.
     7. THE HAZE (lowcam.js hazeFor): clear is exactly what it was (start from the car's own stop, length HAZE_LEN); in snow it starts no nearer (the car stops later) and is shorter; fog's is a third as long.
     8. THE TRAFFIC (sim/traffic.js inWeather through crossing.js): with no weather a driver is the same object; over four seeds and 40 s of the same run, snow's traffic is at least 8% slower than clear's,
        and keeps a time gap at least 30% longer than clear's.
     9. THE LOOK (nightraster/palette.js timeLook): a plain time is TIMES's own; "night|winter|snow" has no moon or stars, winter's land, and a greyer sky.
    10. THE FALLING WEATHER (weatherfx.js): none in clear weather or fog; snow streams toward the camera at the car's speed and draws squares, rain draws streaks.
   Sabotaged when written (17 December): the traffic's pace left at 1 in snow (section 8's speed line caught it), and the haze's start taken from the car's dry braking (section 7's three snow lines caught it).
   Usage: node tools/verify-conditions.mjs
   ===================================================================== */
import { sunTimes, timeAt, seasonOf, isSouth, weatherDraw, conditionsFor, ODDS, WEATHER, SEASONS, WEATHERS, SOLAR_NOON, LAT_NORTH, LOCK0 } from "../src/game/conditions.js";
import { CARS, DEFAULT_CAR, carIn, inputsOf } from "../src/game/cars.js";
import { hazeFor, stopDistance, HAZE_LEN } from "../src/game/lowcam.js";
import { inWeather } from "../src/sim/traffic.js";
import { newEndless, enTick } from "../src/game/endless.js";
import { TIMES, timeLook, LAND } from "../src/game/nightraster/palette.js";
import { newWeatherFx, stepWeatherFx, drawWeatherFx } from "../src/game/weatherfx.js";

let fails = 0;
const ok = (c, what) => { console.log(`${c ? "ok  " : "FAIL"} ${what}`); if (!c) fails++; };
const hm = (m) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const doy = (y, m, d) => Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 86400000);

console.log("1. the sun");
const dec = sunTimes(doy(2026, 11, 17), LAT_NORTH), jun = sunTimes(doy(2026, 5, 21), LAT_NORTH, SOLAR_NOON + 60);
ok(Math.abs(dec.set - (16 * 60 + 58)) <= 20, `Windsor 17 Dec sunset ${hm(dec.set)} (almanac 16:58), sunrise ${hm(dec.rise)} (7:51)`);
ok(Math.abs(jun.set - (21 * 60 + 13)) <= 30, `Windsor 21 Jun sunset ${hm(jun.set)} (almanac 21:13 with summer time)`);

console.log("2. the time of day");
for (const [at, want] of [[12 * 60, "day"], [16 * 60 + 50, "dusk"], [18 * 60, "night"], [7 * 60 + 45, "dusk"], [3 * 60, "night"]]) ok(timeAt(at, dec) === want, `17 Dec ${hm(at)}: ${timeAt(at, dec)} (want ${want})`);

console.log("3. the season");
ok(!isSouth("America/Toronto") && isSouth("Australia/Sydney") && isSouth("America/Argentina/Buenos_Aires") && !isSouth("Europe/London") && !isSouth(null), "hemisphere from the zone's name");
ok(seasonOf(11, false) === "winter" && seasonOf(11, true) === "summer" && seasonOf(6, false) === "summer" && seasonOf(6, true) === "winter" && seasonOf(9, false) === "fall" && seasonOf(3, false) === "spring", "December winter north, summer south; July the reverse; October fall, April spring");

console.log("4. the weather");
const N = 20000;
for (const se of SEASONS) {
  const n = Object.fromEntries(WEATHERS.map((w) => [w, 0]));
  for (let s = 1; s <= N; s++) n[weatherDraw(s, se)]++;
  const off = WEATHERS.filter((w) => w !== "clear").map((w) => Math.abs(n[w] / N - (ODDS[se][w] ?? 0)));
  ok(Math.max(...off) <= 0.015, `${se}: ${WEATHERS.map((w) => `${w} ${(100 * n[w] / N).toFixed(1)}%`).join(", ")}`);
  if (se === "summer") ok(n.snow === 0 && n.rain > 0, "summer never snows (and it does rain)");
}
ok([1, 77, 9001].every((s) => weatherDraw(s, "winter") === weatherDraw(s, "winter")), "one seed, one weather");

console.log("5. the lock");
const when = new Date(2026, 11, 17, 12, 0);
const c1 = conditionsFor(5, { time: "night", season: "summer", weather: "fog" }, when, "America/Toronto");
ok(c1.time === "night" && c1.season === "summer" && c1.weather === "fog", `all locked: ${JSON.stringify(c1)}`);
const c2 = conditionsFor(5, LOCK0, when, "America/Toronto");
ok(c2.time === "day" && c2.season === "winter" && c2.weather === weatherDraw(5, "winter"), `all real at noon on 17 Dec in Toronto: ${JSON.stringify(c2)}`);
let summerSnow = 0;
for (let s = 1; s <= 2000; s++) if (conditionsFor(s, { time: "real", season: "summer", weather: "real" }, when, "America/Toronto").weather === "snow") summerSnow++;
ok(summerSnow === 0, "a locked summer in December draws summer's weather (no snow in 2000 seeds)");

console.log("6. the car");
const car = CARS[DEFAULT_CAR], snowCar = carIn(car, "snow");
ok(carIn(car, "clear") === car && carIn(car, null) === car && carIn(car, "fog") === car, "clear, none and fog: the car itself");
ok(Math.abs(snowCar.grip - car.grip * WEATHER.snow.grip * WEATHER.snow.all) < 1e-9 && Math.abs(snowCar.brake - car.brake * WEATHER.snow.brake * WEATHER.snow.all) < 1e-9, `snow, on the all-seasons it comes on: grip ${car.grip} -> ${snowCar.grip.toFixed(2)}, brake ${car.brake} -> ${snowCar.brake.toFixed(2)}`);
ok(inputsOf(snowCar, 30).brake < inputsOf(car, 30).brake && inputsOf(snowCar, 30).grip < inputsOf(car, 30).grip, "the sim is sent less brake and less grip in snow");

console.log("7. the haze");
for (const id of [DEFAULT_CAR, "rig", Object.keys(CARS).find((k) => CARS[k].tier === 4)].filter((k) => CARS[k])) {
  const h0 = hazeFor(id), hc = hazeFor(id, "clear"), hs = hazeFor(id, "snow"), hf = hazeFor(id, "fog");
  ok(h0 === hc && h0.end - h0.start === HAZE_LEN, `${id} clear: ${h0.start} to ${h0.end} m, as before`);
  ok(hs.start >= h0.start && hs.start >= stopDistance(carIn(CARS[id], "snow")) && hs.end - hs.start === Math.round(HAZE_LEN * WEATHER.snow.haze), `${id} snow: ${hs.start} to ${hs.end} m (the car stops in ${stopDistance(carIn(CARS[id], "snow")).toFixed(0)} m in snow)`);
  ok(hf.start === h0.start && hf.end - hf.start === Math.round(HAZE_LEN * WEATHER.fog.haze), `${id} fog: ${hf.start} to ${hf.end} m`);
}

console.log("8. the traffic");
const me0 = { v0: 30, headway: 1.2, id: 3 };
ok(inWeather(me0, null) === me0 && inWeather(me0, { pace: 1, gap: 1 }) === me0, "no weather: the driver as they are, the same object");
const drive = (cond) => {
  let v = 0, n = 0, gaps = 0, gn = 0;
  for (const seed of [1, 2, 3, 4]) {
    let es = newEndless(seed, { car: DEFAULT_CAR, sections: true, cond });
    for (let i = 0; i < 40 * 60 && !es.end; i++) {
      es = enTick(es, { steer: 0, slider: 0 });
      if (i % 30) continue;
      for (const a of es.world.actors) if (!a.player && !a.crash && a.v != null) { v += a.v; n++; }
    }
    for (const a of es.world.actors) if (!a.player && !a.crash) { const w = inWeather(a, es.world.weather); gaps += w.headway ?? 0; gn++; }
  }
  return { v: v / n, gap: gaps / gn, n };
};
const clear = drive({ time: "day", season: "winter", weather: "clear" }), snow = drive({ time: "day", season: "winter", weather: "snow" });
ok(snow.v <= clear.v * 0.92, `mean traffic speed: clear ${(clear.v * 3.6).toFixed(1)} km/h, snow ${(snow.v * 3.6).toFixed(1)} km/h (${(100 * (1 - snow.v / clear.v)).toFixed(1)}% slower; ${clear.n} and ${snow.n} samples)`);
ok(snow.gap >= clear.gap * 1.3, `time gap kept: clear ${clear.gap.toFixed(2)} s, snow ${snow.gap.toFixed(2)} s`);

console.log("9. the look");
ok(timeLook("night") === TIMES.night && timeLook("day") === TIMES.day && timeLook("dusk") === TIMES.dusk, "a plain time is TIMES's own look");
const ws = timeLook("night|winter|snow"), sc = timeLook("day|summer|clear");
ok(ws.disc == null && ws.star == null && ws.land === LAND.winter.night && ws.sky[0] !== TIMES.night.sky[0], `night, winter, snow: no moon or stars, land ${ws.land}, sky ${ws.sky[0]}`);
ok(sc.land === TIMES.day.land && sc.disc === TIMES.day.disc && sc.sky.join() === TIMES.day.sky.join(), "day, summer, clear: the day look's colours");
ok(timeLook("dusk|fall|rain").asphalt !== TIMES.dusk.asphalt && timeLook("dusk|fall|rain").time === "dusk", "rain wets the road; the look keeps its time");

console.log("10. the falling weather");
ok(newWeatherFx("clear") === null && newWeatherFx("fog") === null, "no particles in clear weather or fog");
const fx = newWeatherFx("snow", 3), z0 = fx.p[2];
stepWeatherFx(fx, 0.1, 30);
ok(Math.abs(fx.p[2] - (z0 - 3)) < 1e-4 || fx.p[2] > z0, `a flake comes 3 m nearer in 0.1 s at 30 m/s (${z0.toFixed(2)} -> ${fx.p[2].toFixed(2)}, or round again)`);
const calls = { rect: 0, line: 0 }, ctx = { save() {}, restore() {}, beginPath() {}, stroke() {}, moveTo() {}, lineTo() { calls.line++; }, fillRect() { calls.rect++; } };
drawWeatherFx(ctx, fx, { w: 412, h: 915 }, { low: true, px: 4, v: 30 });
drawWeatherFx(ctx, newWeatherFx("rain", 3), { w: 412, h: 915 }, { low: true, px: 0, v: 30 });
ok(calls.rect > 50 && calls.line > 50, `snow drew ${calls.rect} squares, rain ${calls.line} streaks`);

console.log(fails ? `\n${fails} FAILED` : "\nALL OK");
process.exit(fails ? 1 : 0);
