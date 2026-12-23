/* =====================================================================
   SEED RACES (src/game/seedrace.js; Jay, 20 December 2026: "Seed races").

   1. A road's code carries its seed and conditions both ways, for every time, season, weather and changing sky; what a person types is read the way they meant it; what is not a code is refused.
   2. The daily road is one road per date, the same all day, a new one the next day.
   3. A link carries the road: this page on the live site, the live page anywhere else; a page without one has none.
   4. The same road driven the same way is the same run, through the weather's changes (the sim draws nothing but from the seed); another road is another run. And the road a run was built
      on reads back to its own code.
   5. Game.jsx builds a pinned road's run from the road's own conditions, not the clock, and races its road ghost first; SHARE THIS ROAD copies the code alone.
   6. The road ghosts' index keeps the newest ROAD_GHOSTS and drops the oldest.
   ===================================================================== */
import { readFileSync } from "node:fs";
import { roadOf, roadFromCode, roadFromSearch, roadOfRun, condOfRoad, dailyRoad, isDaily, shareUrl, keepRoadGhost, LIVE_URL, MAX_SEED, ROAD_GHOSTS } from "../src/game/seedrace.js";
import { TIMES_OF_DAY, SEASONS, WEATHERS, skyPlan } from "../src/game/conditions.js";
import { newEndless, withLowCam } from "../src/game/endless.js";
import { DEFAULT_CAR, CARS } from "../src/game/cars.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";

let fails = 0;
const ok = (c, msg) => { console.log(`${c ? "PASS" : "FAIL"}  ${msg}`); if (!c) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log("\n1. codes");
{
  let n = 0, bad = 0;
  for (const seed of [0, 1, 7, 4242, 123456789, MAX_SEED]) for (const time of TIMES_OF_DAY) for (const season of SEASONS) for (const weather of WEATHERS) for (const sky of [false, true]) {
    const r = roadOf({ seed, time, season, weather, sky }), back = roadFromCode(r.code);
    n++; if (!back || back.seed !== seed || back.time !== time || back.season !== season || back.weather !== weather || back.sky !== sky || back.code !== r.code) bad++;
  }
  ok(bad === 0 && n === 6 * 3 * 4 * 5 * 2, `every seed, time, season, weather and sky reads back from its code (${n - bad} of ${n})`);
  const r = roadOf({ seed: 123456789, time: "night", season: "winter", weather: "snow", sky: false });
  ok(/^[0-9A-Z]{7}-[0-9A-Z]{2}$/.test(r.code), `a code is seven characters, a dash and two (${r.code})`);
  const typed = [r.code.toLowerCase(), r.code.replace("-", " "), ` ${r.code.slice(0, 3)} ${r.code.slice(3)} `, r.code.replace(/0/g, "O").replace(/1/g, "l")];
  ok(typed.every((t) => roadFromCode(t)?.code === r.code), `lower case, spaces, no dash and O/l for 0/1 all read as ${r.code}`);
  const junk = ["", "garbage", r.code.slice(0, -1), r.code + "0", "ZZZZZZZ-00", "0000000-C0", "0000000-0A"];
  const refused = junk.filter((t) => roadFromCode(t) === null);
  ok(refused.length === junk.length, `${refused.length} of ${junk.length} strings that are not roads are refused (wrong length, seed past ${MAX_SEED}, conditions out of range)`);
  ok(roadOf({ seed: -1, time: "day", season: "winter", weather: "clear" }) === null && roadOf({ seed: 1, time: "noon", season: "winter", weather: "clear" }) === null, "a road with a seed or a condition out of range is not made");
}

console.log("\n2. the daily road");
{
  const day = (d, h, m) => dailyRoad(new Date(2026, 11, d, h, m));
  ok(day(20, 0, 1).code === day(20, 23, 59).code, `the same road all day (${day(20, 0, 1).code})`);
  const codes = Array.from({ length: 60 }, (_, i) => dailyRoad(new Date(2026, 11, 1 + i, 12)).code);
  ok(new Set(codes).size === codes.length, `60 days, 60 different roads`);
  const d = day(20, 12, 0);
  ok(d.sky === true && TIMES_OF_DAY.includes(d.time) && d.season === "winter" && WEATHERS.includes(d.weather), `its conditions: ${d.time}, ${d.season}, ${d.weather}, weather changing`);
  ok(isDaily(d, new Date(2026, 11, 20, 8)) && !isDaily(d, new Date(2026, 11, 21, 8)), "it is the daily road on its own date only");
  const times = new Set(codes.map((c) => roadFromCode(c).time));
  ok(times.size === TIMES_OF_DAY.length, `over 60 days every time of day comes up (${[...times].join(", ")})`);
}

console.log("\n3. links");
{
  const r = dailyRoad(new Date(2026, 11, 20, 12));
  const live = { protocol: "https:", hostname: "jgarnette89.github.io", origin: "https://jgarnette89.github.io", pathname: "/Test-case/play.html" };
  const lan = { protocol: "http:", hostname: "192.168.2.17", origin: "http://192.168.2.17:4173", pathname: "/play.html" };
  const app = { protocol: "capacitor:", hostname: "localhost", origin: "capacitor://localhost", pathname: "/play.html" };
  ok(shareUrl(r, live) === `https://jgarnette89.github.io/Test-case/play.html?road=${r.code}`, `on the live site the link is this page: ${shareUrl(r, live)}`);
  ok(shareUrl(r, lan).startsWith(LIVE_URL) && shareUrl(r, app).startsWith(LIVE_URL) && shareUrl(r, null).startsWith(LIVE_URL), "from the LAN, the app or nowhere the link is the live page");
  ok(roadFromSearch(new URL(shareUrl(r, live)).search)?.code === r.code, "the link's own address reads back as the road");
  ok(roadFromSearch("") === null && roadFromSearch("?road=nope") === null && roadFromSearch("?x=1") === null, "an address without a road, or with a broken one, has none");
}

console.log("\n4. the same road is the same run");
{
  const buildOn = (r) => { const cond = condOfRoad(r), sky = r.sky ? skyPlan(r.seed, cond.season, cond.weather) : null; return withLowCam(newEndless(r.seed, { car: DEFAULT_CAR, sections: true, vary: true, cond, sky, reckless: true, race: true, pace: true })); };
  const snap = (es) => ({ t: es.world.t, dist: es.dist, end: es.end, me: [es.me.s, es.me.v, es.me.off, es.me.route], cars: (es.world.actors ?? []).map((a) => [a.id, a.s, a.v, a.route]), cond: es.cond });
  const drive = (r) => { const marks = []; const end = runEndless(buildOn(r), swimmer({ car: CARS[DEFAULT_CAR] }), { maxS: 150, hook: (e) => { if (Math.round((e.world.t - e.t0) / 0.05) % 200 === 0) marks.push(snap(e)); } }); marks.push(snap(end)); return { marks, end }; };
  /* The first road from 90210 on whose run the swimmer outlasts a change of weather [instrument: the lap varies by seed, so how long the swimmer lasts does too; the assertions are the same for any road]. */
  const changesIn = (r, run) => skyPlan(r.seed, r.season, r.weather).spells.filter((s) => s.at <= (run.end.world.t - run.end.t0)).length - 1;
  let r = null, a = null;
  for (let seed = 90210; seed < 90230 && !(a && changesIn(r, a) >= 1); seed++) { r = roadOf({ seed, time: "dusk", season: "fall", weather: "rain", sky: true }); a = drive(r); }
  const b = drive(roadFromCode(r.code)), c = drive(roadOf({ ...r, seed: r.seed + 1000 }));
  const changes = changesIn(r, a);
  ok(a.marks.length >= 3 && same(a.marks, b.marks), `the road's code driven the same way is the same run, every 10 s to its end (${a.marks.length} marks, ${(a.end.world.t - a.end.t0).toFixed(1)} s, ${Math.round(a.end.dist)} m, ${a.end.end?.why ?? "still going"})`);
  ok(changes >= 1, `the weather changed during it (${changes} change${changes === 1 ? "" : "s"} on road ${r.code}), so the changes replay too`);
  ok(!same(a.marks[0].cars, c.marks[0].cars), "another seed starts with other traffic");
  const es = buildOn(r);
  ok(roadOfRun(r.seed, es.cond, es.sky)?.code === r.code, `the run built on a road reads back as its code (${roadOfRun(r.seed, es.cond, es.sky)?.code})`);
  const still = roadOf({ ...r, sky: false }), es2 = newEndless(still.seed, { car: DEFAULT_CAR, sections: true, vary: true, cond: condOfRoad(still) });
  ok(roadOfRun(still.seed, es2.cond, null)?.code === still.code && still.code !== r.code, "a road whose weather holds keeps its own code");
}

console.log("\n5. Game.jsx");
{
  const src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  ok(/const cond = endless \? \(pinned \? condOfRoad\(pinned\) : conditionsFor\(endSeed, condLock\)\)/.test(src), "a pinned road's run takes the road's conditions, not the clock's");
  ok(/const sky = pinned \? \(pinned\.sky \? skyPlan\(endSeed, cond\.season, cond\.weather\) : null\)/.test(src), "and its weather changes only where the road says so");
  ok(/ghost: roadGhostOf\(car, lastRoadRef\.current\) \?\? ghostsRef\.current\[car\]/.test(src), "the run races the car's ghost on this road first, its best run's ghost where it has none");
  ok(/setEndSeed\(r \? r\.seed : /.test(src), "a pinned road's seed is the run's seed");
  const share = src.slice(src.indexOf("const shareRoad = (r) =>"), src.indexOf("};", src.indexOf("const shareRoad = (r) =>")));
  ok(share.length > 40 && /copyText\(r\.code\)/.test(share) && !/shareUrl|shareText|navigator\.share|score|https?:/.test(share), "SHARE THIS ROAD copies the road's code alone: no link, no score (Jay, 20 December)");
}

console.log("\n6. the road ghosts' index");
{
  let idx = [], dropped = [];
  for (let i = 0; i < ROAD_GHOSTS + 5; i++) { const k = keepRoadGhost(idx, `k${i}`); idx = k.index; dropped.push(...k.drop); }
  ok(idx.length === ROAD_GHOSTS && idx[0] === "k5" && idx.at(-1) === `k${ROAD_GHOSTS + 4}`, `${ROAD_GHOSTS + 5} kept, the newest ${ROAD_GHOSTS} stay`);
  ok(same(dropped, ["k0", "k1", "k2", "k3", "k4"]), `the five oldest are dropped (${dropped.join(", ")})`);
  const again = keepRoadGhost(idx, "k10");
  ok(again.drop.length === 0 && again.index.at(-1) === "k10" && again.index.filter((k) => k === "k10").length === 1, "keeping one already kept moves it to the newest, once");
  ok(same(keepRoadGhost("junk", "a").index, ["a"]) && same(keepRoadGhost([1, null, "b"], "a").index, ["b", "a"]), "a broken index is read as what it holds that is a key");
}

console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
