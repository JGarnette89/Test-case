/* THE MENU (src/game/menu/, 28 December 2026): the garage the game opens in. What it offers and what it says, without a browser: tools/browser-play.mjs presses it and looks at it.
     1. BUILD shows, for every car and every job, the car's own part and only parts that fit it, one of them on the car; buying what a card offers puts that part on, for that price.
     2. A part on another car says whose, and moving it takes it from there.
     3. THE CAR BEING SAVED FOR is the player's pick while it is not theirs, else the cheapest they don't have; with every car owned there is none.
     4. EVERY SCREEN renders, for every car, with one solid block and no more, and the ink on it reads (4.5 to 1 or more, WCAG AA).
     5. A CAR NOT OWNED is named, priced and held to buy, or says how far off it is; it is never sold by a tap.
     6. Every button is 44 px or more, by the sheet's own numbers.
     7. LEARN TO DRIVE in the menu: the level and its switches, a round's verdict with everything the round found and its stars, and the set; one solid block on each.
     8. THE MAIN MENU comes first, says what the game is, and leads to How to play, Learn to drive, Settings and the garage; a new player's garage says what each way on is for, a returning one's says how it stands; and a first run
        says its controls one at a time, each until it is done.
   node tools/verify-menu.mjs */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "vite";
import { CARS, CAR_IDS, RIG_ID } from "../src/game/cars.js";
import * as P from "../src/game/parts.js";
import * as X from "../src/game/exhaust.js";
import { FREE_IDS, buyCar } from "../src/game/garage.js";
import { LOCK0 } from "../src/game/conditions.js";
import { cardRect } from "../src/game/sideroads.js";
import { lookToggleRect } from "../src/game/glance.js";
import { pauseRect } from "../src/game/pause.js";
import { hornRect, signalRects } from "../src/game/signalbuttons.js";
import { mirrorRect } from "../src/game/mirror.js";

let failed = 0;
const check = (ok, words) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${words}`); if (!ok) failed++; };
mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "menu-"));
globalThis.navigator ??= { userAgent: "node" };
await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/menu/Menu.jsx"), output: { format: "es", entryFileNames: "screen.mjs" } } } });
const M = await import(pathToFileURL(path.join(tmp, "screen.mjs")).href);

const nop = () => {};
/* What Game.jsx hands the menu, from a state of parts and pipes. */
const game = ({ parts = P.emptyParts(), pipes = {}, exhausts = {}, credits = 5000, owned = FREE_IDS, garage = FREE_IDS[0], ...more } = {}) => ({ garage, car: garage, has: (id) => owned.includes(id), credits, parts, upgrades: P.upgradesOf(parts), exhausts, pipes, bests: {}, saving: null, saveFor: nop, truck: false, road: null, setRoad: nop, cond: LOCK0, setCond: nop, raster: true, dash: false, sixteen: false, lowCam: true, setLook: nop, setLowCam: nop, stats: false, setStats: nop, models: true, setModels: nop, end: null, learn: nop, toLift: nop, drive: nop, equip: nop, ...more });
const JOBS = M.JOBS.map(([k]) => k), RICH = 1e6;

console.log("1. Build: every car, every job");
let one = 0, fits = 0, bought = 0, all = 0; const wrong = [];
for (const id of CAR_IDS) for (const job of JOBS) for (const sec of job === "exhaust" ? X.SECTIONS : [null]) {
  const g = game({ garage: id }), list = M.partsOfJob(g, id, job, sec), on = list.filter((o) => o.on);
  if (on.length === 1 && on[0].price === 0 && list[0] === on[0]) one++; else wrong.push(`${id} ${job}: ${on.length} on`);
  for (const o of list.slice(1)) {
    all++;
    if (job === "exhaust" ? X.PIPE[o.id].section === sec : P.PART[o.id].slot === job && P.fits(o.id, id)) fits++; else wrong.push(`${id} ${o.id} does not fit`);
    if (o.act.kind === "buy") { const r = P.buyPart(g.parts, RICH, o.act.part, id), after = r && M.partsOfJob(game({ garage: id, parts: r.parts }), id, job, sec).find((q) => q.id === o.id); if (after?.on && RICH - r.credits === o.price && after.own) bought++; else wrong.push(`${id} ${o.id} bought, not on`); }
    else if (o.act.kind === "buypipe") { const r = X.buyPipe(g.pipes, RICH, o.act.part, id), after = r && M.partsOfJob(game({ garage: id, pipes: r.owned }), id, job, sec).find((q) => q.id === o.id); if (after && !after.on && after.own && after.act.kind === "lift" && RICH - r.credits === o.price) bought++; else wrong.push(`${id} ${o.id} bought, not ready for the lift`); }
    else wrong.push(`${id} ${o.id} is not for sale`);
  }
}
check(one === CAR_IDS.length * (JOBS.length - 1 + X.SECTIONS.length), `the car's own part stands first and is the one on it (${one} rows)`);
check(all > 300 && fits === all, `every part shown fits the car it is shown for (${fits} of ${all})`);
check(bought === all, `buying a card's part puts it on the car, or an exhaust part ready for the lift, for the price it shows (${bought} of ${all})${wrong.length ? `: ${wrong.slice(0, 4).join("; ")}` : ""}`);

console.log("2. a part on another car");
{ const r = P.buyPart(P.emptyParts(), RICH, "street-brakes", "hatch"), g = game({ parts: r.parts, garage: "wagon" }), o = M.partsOfJob(g, "wagon", "brakes").find((q) => q.id === "street-brakes");
  check(o.own && !o.on && o.away === "hatch" && o.note.includes(CARS.hatch.name) && o.act.kind === "fit", `it says it is on the ${CARS.hatch.name}`);
  const p = P.fit(r.parts, o.act.uid, "wagon"); check(M.partsOfJob(game({ parts: p }), "wagon", "brakes").find((q) => q.id === "street-brakes").on && M.partsOfJob(game({ parts: p }), "hatch", "brakes")[0].on, "moved, it is on this one, and the other is back to its own"); }

console.log("3. the car being saved for");
{ const cheap = CAR_IDS.filter((id) => !FREE_IDS.includes(id)).sort((a, b) => CARS[a].price - CARS[b].price)[0];
  check(M.savingFor(game()) === cheap && M.savingFor(game({ saving: "gt" })) === "gt" && M.savingFor(game({ saving: "gt", owned: [...FREE_IDS, "gt"] })) === cheap && M.savingFor(game({ owned: CAR_IDS })) === null, `the ${CARS[cheap].name}, the cheapest, till the player picks one; back to it once that one is bought; none with all of them`); }

console.log("4. every screen");
const end = { score: 8421, m: 3100, why: "contact", bestMult: 2.4, wave: 3, credits: 842, road: null }, html = (g, start) => renderToStaticMarkup(createElement(M.default, { g, start }));
const blocks = (h) => (h.match(/class="slab[ "]/g) ?? []).length, words = (h) => h.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const lum = (hex) => { const f = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }, long = (h) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join("")}` : h);
let ok4 = 0, n4 = 0, worst = [99, ""]; const odd = [];
for (const id of CAR_IDS) for (const start of [{ view: "home" }, { view: "road" }, { view: "result" }, ...JOBS.map((job) => ({ view: "build", job, section: "muffler" }))]) {
  const h = html(game({ garage: id, end }), start); n4++; if (blocks(h) === 1 && words(h).includes(CARS[id].name) | (start.view === "result")) ok4++; else odd.push(`${id} ${start.view} ${start.job ?? ""}: ${blocks(h)}`);
  const [, paint, on] = /--paint:(#[0-9a-f]+);--on:(#[0-9a-f]+)/i.exec(h), a = lum(paint), b = lum(long(on)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < worst[0]) worst = [k, id];
}
check(ok4 === n4, `one solid block on each of ${n4} screens${odd.length ? `: ${odd.slice(0, 3).join("; ")}` : ""}`);
check(worst[0] >= 4.5, `the ink on every paint reads: ${worst[0].toFixed(1)} to 1 at the least, the ${CARS[worst[1]].name}`);
const res = words(html(game({ end, credits: 5842 }), { view: "result" }));
check(/You hit something\./.test(res) && /8,421/.test(res) && /3\.1 km, best multiplier x2\.4/.test(res) && /\+842 credits/.test(res) && /You can buy the /.test(res), "the end of a run says why, the score, how far, the credits and the next car");

console.log("5. a car not owned (the row of cars, as the way in shows it)");
const cars = (g, at) => renderToStaticMarkup(createElement(M.default, { g, start: { view: "cars", at } }));
{ const can = cars(game({ credits: 1500 }), "miata"), short = cars(game({ credits: 1499 }), "miata"), own = cars(game({ credits: 1500, owned: buyCar(FREE_IDS, 1500, "miata").owned }), "miata"), rig = cars(game(), RIG_ID);
  check(/data-hold="buy"/.test(can) && /Hold to buy/.test(can) && words(can).includes("Hobby") && !/Locked/.test(can) && blocks(can) === 1, "named, and held to buy when the purse can pay");
  check(!/data-hold="buy"/.test(short) && /1 to go/.test(words(short)), "one credit short, it says so and cannot be bought");
  check(!/data-hold="buy"/.test(own) && /Bring it in/.test(own), "owned, it can be brought in");
  check(/stars to drive it/.test(words(rig)) && !/data-hold="buy"/.test(rig), "the truck is earned, not sold"); }

console.log("6. the sheet's own numbers");
const css = readFileSync(new URL("../src/game/menu/menu.css", import.meta.url), "utf8"), small = [...css.matchAll(/^(\.mn[^{\n]*)\{([^}]*)\}/gm)].filter(([, sel]) => /button|\.slab(?! )|\.line(?! )|\.back(?! )|\.gear(?! )|\.plain|\.tag|input/.test(sel) && !/[>:]|slab [bieu]|::/.test(sel)).map(([, sel, body]) => [sel.trim(), Number(/min-height:\s*(\d+)px/.exec(body)?.[1] ?? NaN)]).filter(([, h]) => Number.isFinite(h));
check(small.length >= 10 && small.every(([, h]) => h >= 44), `${small.length} kinds of button, the smallest ${Math.min(...small.map((x) => x[1]))} px${small.filter(([, h]) => h < 44).map(([s]) => ` ${s}`).join("")}`);

console.log("7. Learn to drive");
{ const type = { title: "Four-way stop, straight" }, plan = Array.from({ length: 7 }, () => ({ type, level: "medium" }));
  const lessons = (more = {}) => ({ size: 7, level: "medium", levels: [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]], levelName: () => "Medium", pickLevel: nop, reasoning: false, flipReasoning: nop, look: "3d", pickLook: nop, play: nop, plan, ix: 2, stars: [3, 2, 1, 0, 3, 3, 2], title: type.title, last: false, replay: nop, again: nop, next: nop, toLearn: nop, toGarage: nop, ...more });
  const bad = { stars: 1, why: "through", delay: 4.2, openAtFreeze: false, faults: [{ id: "a", words: "Cut in front of a car.", count: 2 }], notes: [{ id: "n", words: "A note." }], praise: [{ id: "p", words: "Signalled." }], hazard: null };
  const L = html(game({ lessons: lessons() }), { view: "learn" }), v = html(game({ lessons: lessons({ verdict: bad }) }), { view: "verdict", now: true }), good = html(game({ lessons: lessons({ last: true, verdict: { stars: 3, why: "through", delay: null, faults: [], notes: [], praise: [] } }) }), { view: "verdict", now: true }), set = html(game({ lessons: lessons() }), { view: "set", now: true });
  const lit = (h) => (h.match(/<svg class="on"/g) ?? []).length;
  check([L, v, good, set].every((h) => blocks(h) === 1), "one solid block on each of its four screens");
  check(/Learn to drive/.test(L) && ["Easy", "Medium", "Hard", "3D", "Classic", "Reasoning"].every((w) => words(L).includes(w)), "the level, the look and the reasoning");
  check(["Cut in front of a car. (2 times)", "A note.", "Signalled.", "You went 4.2 s after", "Round 3 of 7, medium", "Try again", "See why", "Next round"].every((w) => words(v).includes(w)) && lit(v) === 1, "a round's faults, praise, notes and wait are all there, and one star of three is lit");
  check(words(good).includes("A clean round.") && words(good).includes("See your set") && lit(good) === 3, "a clean round says so, and the last one leads to the set");
  check(words(set).includes("14 of 21 stars") && lit(set) === 14, "the set adds up its stars"); }

console.log("8. The main menu, and a new player");
{ const C = await import("../src/game/menu/onroad.js"), src = readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8"), g = (more) => game({ name: "Drive", sawHow: nop, newcomer: true, ...more });
  const T = html(g(), { view: "title" }), back = html(g({ newcomer: false, bests: { hatch: 1200, wagon: 8421 } }), { view: "title" }), how = html(g(), { view: "how" }), home = html(g(), { view: "home" }), old = html(g({ newcomer: false }), { view: "home" });
  check(/useRef\(\{ view: "title" \}\)/.test(src), "the game opens on it");
  check(blocks(T) === 1 && ["play", "how", "learn", "settings"].every((k) => T.includes(`data-go="${k}"`)) && /highway traffic, earn credits, and build your cars/.test(words(T)), "it says what the game is, and leads four ways");
  check(words(back).includes(`8,421, in the ${CARS.wagon.name}`), "a returning player reads their best, and in which car");
  check(blocks(how) === 1 && ["Steer", "Speed", "Signal", "Score", "One hit ends the run"].every((w) => words(how).includes(w)), "How to play: the three controls, what scores and what ends it");
  check(/Your first car/.test(words(home)) && /Buy the next one/.test(words(home)) && !/jobs done/.test(words(home)) && /jobs done/.test(words(old)) && !/Your first car/.test(words(old)) && [home, old].every((h) => /Main menu/.test(h)), "a new player's garage says what it is for, a returning one's how it stands, and both lead back");
  const run = (did, s = 60) => { let c = C.newCoach(), seen = [], last = null; for (let t = 0; t < s; t += 0.05) { c = C.coachStep(c, t, did(t)); const l = C.coachLine(c, t); if (l && l !== last) seen.push([l, t]); last = l; } return { seen, over: c == null || c.i >= C.COACH_LINES.length }; };
  const quick = run((t) => ({ steer: t > 3, gas: t > 5, link: t > 9 }), 14), never = run(() => ({}));
  check(quick.over && quick.seen.length === 3 && quick.seen[1][1] > 3 && quick.seen[1][1] < 4 && never.over && never.seen.length === 3 && never.seen[2][1] < 25, `each control is said until it is done (the next at ${quick.seen.slice(1).map((q) => q[1].toFixed(1)).join(" and ")} s), and none stays for ever`);
  for (const size of [{ w: 360, h: 640 }, { w: 412, h: 915 }, { w: 667, h: 320 }, { w: 915, h: 412 }]) { const p = C.coachSpot(size, cardRect(size, 2)), r = { x: p.x - p.max / 2, y: p.y - 19, w: p.max, h: 38 }, hit = [lookToggleRect(), pauseRect(size), hornRect(size), ...signalRects(size), cardRect(size, 2), mirrorRect(size)].filter((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h); check(!hit.length && r.x >= 0 && r.x + r.w <= size.w && r.y + r.h < size.h * 0.6, `${size.w} x ${size.h}: its line is on the screen, in the upper part, clear of the buttons, the mirror and the exits' card`); } }

rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
