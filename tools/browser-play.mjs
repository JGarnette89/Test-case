/* =====================================================================
   THE GAME PLAYED IN A REAL BROWSER (Jay, 23 December 2026: "Set up the first", GitHub playing the game on every change).

   Until this existed nobody but Jay had seen a build run: the checks read the code and the sim, not the screen. This opens the BUILT game (dist/) in Chromium
   the way a phone does (a touch screen, twice the pixels, upright and sideways), goes through the menus, drives, crashes, and comes back to the end card. It
   keeps pictures and fails when something a player would notice is wrong.

   IT FAILS ON
     - a script error, a failed request, or anything the page logs as an error (a shader that does not compile is one);
     - a WebGL call the browser refuses, a program that does not link, or a lost picture during the run;
     - a run that never starts, stops drawing, or never comes to its end card, or a car that went nowhere;
     - a blank picture (the part of the screen ahead of the car is all one shade), or one that does not change as the car drives;
     - cars with no pictures in the garage;
     - with --base, most drives drawn from clearly fewer triangles than the base's (LESS): scenery, cars or road that stopped being drawn. One drive alone is only
       noted, since a run that crashes earlier looks at other things. Putting more in one draw keeps the triangles, so it does not count.
   IT DOES NOT SAY how fast a phone is. There is no graphics chip here, so the frame time in the corner means nothing; what is comparable is the number of draws and triangles.

   THE CLOCK IS THE FRAME COUNT. The page's clock moves STEP a frame however long the frame took, and Math.random is seeded, so a slow computer plays the same run as a
   fast one and two builds can be compared picture by picture. The script holds the page between frames (`until`) while it presses a key or takes a picture.
   Drawing without a graphics chip is nearly all of the time (the smooth look: under 4 frames a second), so during a drive only every EVERY-th frame, and the frames just before a picture, are
   really drawn; the others are counted and run in full but their triangles are not filled in.

     node tools/browser-play.mjs [--dist dist] [--out tools/scratch/browser] [--base DIR] [--only name,name]
       --base DIR   the --out of an earlier run (main's), to compare with
   Needs `playwright` (not in package.json: only GitHub's computers run this; .github/workflows/play.yml installs it).
   ===================================================================== */
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { roadOf } from "../src/game/seedrace.js";
import { pauseMenuRects } from "../src/game/pause.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv[i + 1]; };
const DIST = resolve(ROOT, opt("dist", "dist")), OUT = resolve(ROOT, opt("out", "tools/scratch/browser")), BASE = opt("base", null), only = opt("only", null)?.split(",");
mkdirSync(OUT, { recursive: true });

const FPS = 30;                 // frames a second of the page's own clock [instrument: half a phone's, for half the drawing]
const EVERY = 6;                // [instrument]
const S = (s) => Math.round(s * FPS);
const LESS = 0.85;              // of the base's triangles [instrument: with every building left out on purpose, the five drives had 0.79 to 0.84 of them; the same build twice has exactly 1]
const UPRIGHT = { width: 412, height: 915 }, SIDEWAYS = { width: 915, height: 412 };

/* THE DRIVES. Each look has its own shaders and its own light, so each is driven; `keys` are the player's stored choices (Game.jsx's storage keys). */
const NIGHT = { "yourturn.raster": true, "yourturn.dashcam": false }, SMOOTH = { "yourturn.raster": false, "yourturn.dashcam": false }, DASH = { "yourturn.raster": false, "yourturn.dashcam": true };
const keysOf = (t) => t.split(" ").map((w) => { const [, at, k, n] = /^(\d+)([ULR])(\d+)$/.exec(w); return [+at, { U: "ArrowUp", L: "ArrowLeft", R: "ArrowRight" }[k], +n]; });
const DRIVES = [
  { name: "night-raster-upright", size: UPRIGHT, keys: NIGHT, road: { seed: 7, time: "night", season: "summer", weather: "clear" }, menus: true },
  { name: "night-raster-sideways", size: SIDEWAYS, keys: NIGHT, road: { seed: 21, time: "dusk", season: "fall", weather: "rain" } },
  { name: "smooth-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 7, time: "day", season: "summer", weather: "clear" } },
  { name: "smooth-sideways", size: SIDEWAYS, keys: SMOOTH, road: { seed: 33, time: "day", season: "winter", weather: "snow" } },
  { name: "dashcam-sideways", size: SIDEWAYS, keys: DASH, road: { seed: 7, time: "day", season: "summer", weather: "clear" } },
  /* AN EXIT TAKEN (game/sideroads.js), so a side road is seen too, here one with its lanes under snow: `press`, the keys as frame, arrow (U, L, R) and frames held, from driving the same seed in Node with a hand that keeps the lane (a key turns the wheel, both arrows together let it come back); and
     `see`, the pictures' frames. Where the road the seed draws or the traffic on it changes, the car may end up elsewhere: it is still a drive, and the pictures say so. */
  { name: "side-road-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 22, time: "day", season: "summer", weather: "clear" },
    press: keysOf("15U12 60R4 63L1 72R1 72L1 84R1 84L1 96R1 96L1 102R1 102L1 114R2 114L2 120R1 120L1 126R2 126L2 132R6 132L6 150L4 151R3 216R1 216L1 252R2 252L2 264R4 267L1 270R3 271L2 282R1 282L1 294R1 294L1 300R1 300L1 312R2 312L2 318R1 318L1 324R2 324L2 330R6 330L6 342L5 343R4 366L4 367R3 414R1 414L1 444R1 444L1 468R1 468L1 492R1 492L1 516R1 516L1 534R2 534L2 558R5 558L5 816R4 817L3 828R3 829L2 834R3 835L2 840R2 841L1 846R2 847L1 852R4 854L2 858R4 860L2 864R1 870R3 872L1 888R3 890L1 912R1 912L1 930R3 932L1 942R3 944L1 960R2 961L1 966R2 967L1 972R1 972L1 990R3 991L2 996R2 997L1 1002R1 1002L1 1014R1 1014L1 1032R1 1032L1 1044R1 1044L1 1050R1 1050L1 1056R1 1056L1 1062R3 1062L3 1068R6 1068L6 1080L5 1081R4 1134R2 1134L2 1170R1 1170L1 1200R3 1200L3 1224L5 1225R4 1236L3 1237R2 1242L2 1243R1 1248L2 1249R1 1254L2 1255R1 1260L4 1262R2 1266L1 1284L4 1286R2 1290L1 1296L3 1298R1"),
    see: [[15, "1-start", "the start"], [95, "2-tunnel", "a tunnel's way in"], [600, "3-before", "before the exits"], [762, "4-exit", "where the roads part"], [880, "5-on", "on the side road"], [1080, "6-along", "farther along it"], [1280, "7-far", "farther still"]] },
  /* DEEP SNOW (sim/tracks.js DEEP), taken gently: the left one of this road's first two exits */
  { name: "deep-snow-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 50, time: "day", season: "winter", weather: "clear" },
    press: keysOf("15U5 66R2 84L1 102L1 144R1 156L1 198R1 210L1 240R1 246L1 258R2 264L1 288L1 324L1 330R1 336L1 342R1 348L1 354R1 366L1 372R1 378L1 384R1 402L1 408R1 834R2 852L1 870L1 876L2 894R1 930R1 1164R1 1224L1 1236R1 1266R1 1314L1 1320R1 1326L1 1368R1 1380L1 1392R1 1404L1 1428L1 1440R1 1470R1 1482L1 1494R1 1500L1 1512L1 1560R1 1572L1"),
    see: [[15, "1-start", "the start"], [400, "2-card", "the two exits told of"], [1130, "3-exit", "where the roads part"], [1290, "4-on", "on the deep snow"], [1500, "5-along", "farther along it"], [1700, "6-far", "farther still"]] },
  /* A TUNNEL (game/places.js), by night, a few seconds into this seed's run */
  { name: "tunnel-sideways", size: SIDEWAYS, keys: NIGHT, road: { seed: 22, time: "night", season: "summer", weather: "clear" },
    press: keysOf("15U12"), see: [[15, "1-start", "the start"], [95, "2-mouth", "the way in"], [250, "3-inside", "inside"], [370, "4-out", "the way out"], [560, "5-after", "after it"]] },
];

/* Put in the page before its own code: the clock, the frames, and what is drawn in each. */
function probe({ FPS, EVERY }) {
  const P = window.__play = { frames: 0, until: Infinity, arm: false, start: null, drawn: [], unlinked: [], lost: 0 };
  let t = 0, calls = 0, tris = 0, seed = 12345, fill = true;
  const base = Date.UTC(2026, 5, 15, 17, 0, 0), RealDate = Date;
  performance.now = () => t;
  window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(base + t); } static now() { return base + t; } };
  Math.random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
  const native = window.requestAnimationFrame.bind(window);
  let queue = [], id = 0, waiting = false;
  const kick = () => { if (!waiting && queue.length && P.frames < P.until) { waiting = true; native(pump); } };
  function pump() {
    waiting = false;
    if (P.frames >= P.until) return;
    const now = queue; queue = []; P.frames++; t += 1000 / FPS; calls = tris = 0; fill = P.start == null || P.frames % EVERY === 0 || P.until - P.frames < 3;
    for (const c of now) { if (c.off) continue; c.off = true; try { c.cb(t); } catch (e) { window.reportError(e); } }
    if (calls) P.drawn.push([P.frames, calls, Math.round(tris)]);
    if (P.arm && calls && !document.querySelector("button")) { P.arm = false; P.start = P.until = P.frames; }   // the run's first picture: hold there, so every run is counted from the same frame
    kick();
  }
  window.requestAnimationFrame = (cb) => { const c = { id: ++id, cb, off: false }; queue.push(c); kick(); return c.id; };
  window.cancelAnimationFrame = (i) => { for (const c of queue) if (c.id === i) c.off = true; queue = queue.filter((c) => !c.off); };
  P.go = (n) => { P.until = n; kick(); };
  P.asked = () => queue.length;   // frames the page is waiting for: none means it has stopped drawing
  const G = window.WebGL2RenderingContext?.prototype;
  if (!G) return;
  const count = (name, n, copies) => { const was = G[name]; G[name] = function (...a) { calls++; if (a[0] === 4) tris += (a[n] / 3) * (copies ? a[copies] : 1); if (fill) was.apply(this, a); }; };
  count("drawElements", 1); count("drawArrays", 2); count("drawElementsInstanced", 1, 4); count("drawArraysInstanced", 2, 3);
  const param = G.getProgramParameter;
  G.getProgramParameter = function (p, k) { const v = param.call(this, p, k); if (k === 0x8b82 && v === false) P.unlinked.push(String(this.getProgramInfoLog(p)).slice(0, 400)); return v; };
  window.addEventListener("webglcontextlost", () => { P.lost++; }, true);
}

/* ---- the built game, served as GitHub Pages would */
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".glb": "model/gltf-binary", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "play.html"))) { console.error(`no built game in ${DIST}: run npm run build first`); process.exit(2); }
const server = http.createServer((q, r) => {
  const f = resolve(DIST, `.${decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")}`);
  if (f === "/favicon.ico" || q.url === "/favicon.ico") { r.statusCode = 204; r.end(); return; }
  if (!f.startsWith(DIST + sep) || !existsSync(f) || !statSync(f).isFile()) { r.statusCode = 404; r.end("not found"); return; }
  r.setHeader("content-type", TYPES[extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const HOST = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/* ---- reading a picture: how many shades there are ahead of the car, away from the buttons and the score, and a small grey copy to compare two pictures by */
const desk = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const look = (png) => desk.evaluate(async (b64) => {
  const bm = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  const w = 140, h = 100, c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  c.drawImage(bm, bm.width * 0.12, bm.height * 0.27, bm.width * 0.66, bm.height * 0.4, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data, grey = [], shades = new Set();
  for (let i = 0; i < d.length; i += 4) { grey.push(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]); shades.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); }
  const mean = grey.reduce((s, x) => s + x, 0) / grey.length, spread = Math.sqrt(grey.reduce((s, x) => s + (x - mean) ** 2, 0) / grey.length);
  const full = new OffscreenCanvas(bm.width, bm.height); full.getContext("2d").drawImage(bm, 0, 0);
  const u = new Uint8Array(await (await full.convertToBlob({ type: "image/jpeg", quality: 0.85 })).arrayBuffer());
  let jpg = ""; for (let i = 0; i < u.length; i += 8192) jpg += String.fromCharCode(...u.subarray(i, i + 8192));
  return { shades: shades.size, spread: +spread.toFixed(1), grey: grey.map(Math.round), jpg: btoa(jpg) };
}, png.toString("base64"));
const apart = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;   // mean difference, of 255
const MIN_SHADES = 8, MIN_SPREAD = 3, MIN_APART = 1;   // [instrument] a cleared screen is 1 shade and 0 spread; a drive's own numbers are in the report

const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
const results = [], shots = [];

async function visit(name, size, run) {
  const bad = [], t0 = Date.now(), res = { name, bad };
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-CA", timezoneId: "America/Toronto" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => bad.push(`script error: ${String(e.stack ?? e).slice(0, 500)}`));
  page.on("requestfailed", (r) => bad.push(`request failed: ${r.url()}`));
  page.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} for ${r.url()}`); });
  page.on("console", (m) => { const s = m.text(); if (m.type() === "error" || (m.type() === "warning" && /INVALID_|GL error|too many errors|not compile/i.test(s))) bad.push(`the page logged: ${s.slice(0, 500)}`); });
  await page.addInitScript(probe, { FPS, EVERY });
  const shoot = async (label, words, full = false) => {
    const file = `${name}-${label}.jpg`, p = await look(await page.screenshot({ fullPage: full, animations: "allow", timeout: 120000 }));
    writeFileSync(join(OUT, file), Buffer.from(p.jpg, "base64"));
    shots.push({ file, name, label, words });
    return p;
  };
  try { await run({ page, bad, res, shoot }); }
  catch (e) { bad.push(`stopped: ${String(e.message ?? e).split("\n").slice(0, 3).join(" ")}`); await shoot("stopped", "where it stopped").catch(() => {}); }
  res.unlinked = await page.evaluate(() => window.__play.unlinked).catch(() => []);
  for (const u of res.unlinked) bad.push(`a program did not link: ${u}`);
  res.seconds = Math.round((Date.now() - t0) / 1000);
  if (bad.length > 12) bad.splice(12, bad.length, `and ${bad.length - 12} more`);
  results.push(res); await ctx.close();
  console.log(`${bad.length ? "FAIL" : " ok "} ${name}: ${res.km != null ? `${res.km} km, "${res.why}", ${res.draws} draws and ${res.tris} triangles a frame, ` : ""}${res.seconds} s`);
  for (const b of bad) console.log(`       ${b}`);
}

const button = (page, name) => page.getByRole("button", { name });
const cards = (page) => page.locator("button:not([disabled])").filter({ hasText: /km\/h/ });

/* The cars also pictured from the front, by region (the garage's own pictures are from behind). */
const FRONTS = { europe: ["Albula"], asia: ["Merlin", "Peregrine"] };
const turned = async (page) => { await page.waitForFunction((n) => window.__play.frames > n, await page.evaluate(() => window.__play.frames + 20), { polling: 100 }); };   // the turntable, twenty frames round

/* Let the page draw n frames, then hold it. A page that stops asking for frames never gets there, and says so within a few seconds. */
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const frames = async (page, n) => {
  await page.evaluate((k) => window.__play.go(window.__play.frames + k), n);
  for (let idle = 0; ; await pause(50)) {
    const [at, to, asked] = await page.evaluate(() => [window.__play.frames, window.__play.until, window.__play.asked()]);
    if (at >= to) return;
    idle = asked ? 0 : idle + 1;
    if (idle > 60) throw new Error(`the game stopped drawing ${to - at} frames short of the ${n} asked for`);
  }
};

async function drive(d, { page, bad, res, shoot }) {
  await page.addInitScript((k) => { for (const [a, b] of Object.entries(k)) localStorage.setItem(a, JSON.stringify(b)); }, d.keys);
  await page.goto(`${HOST}/play.html?cars=all&road=${roadOf({ sky: false, ...d.road }).code}`);
  await button(page, /^\s*Endless/).waitFor();
  if (d.menus) await shoot("menu-1-title", "the title");
  await button(page, /^\s*Endless/).click();

  /* The garage: every car's picture. Regions, where the garage has them, are each opened. */
  const regions = await page.locator("[data-region]").evaluateAll((l) => l.map((e) => e.dataset.region));
  const pictures = async (label, words) => {
    await page.waitForFunction(() => document.querySelectorAll("img[src^='data:']").length > 0, null, { polling: 200, timeout: 120000 }).catch(() => {});
    const seen = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth > 0).length), of = await cards(page).count();
    if (seen < of - 1) bad.push(`the garage (${words}) shows ${seen} pictures for ${of} vehicles`);   // the truck has none
    await shoot(label, words, true);
  };
  if (d.menus) {
    if (regions.length) for (const [i, r] of regions.entries()) {
      await page.locator(`[data-region="${r}"]`).click(); await pictures(`menu-${2 + i}-garage-${r}`, `the garage, ${r}`);
      for (const name of FRONTS[r] ?? []) {   // and a few from the front, on the turntable
        const card = cards(page).filter({ hasText: name }); if (!(await card.count())) continue;
        await card.first().click(); await turned(page); await shoot(`menu-${2 + i}-${name.toLowerCase()}`, name, true); await button(page, /Cars$/).click();
      }
      await button(page, /Regions/).click();
    } else await pictures("menu-2-garage", "the garage");
  }
  if (regions.length) await page.locator("[data-region]").first().click();
  await cards(page).first().click();
  const go = page.getByRole("button", { name: "Drive", exact: true });
  await go.waitFor();
  if (d.menus) { await turned(page); await shoot("menu-9-car", "the chosen car", true); }

  /* The drive: up to speed, along with the traffic, then flat out until it crashes. */
  await page.evaluate(() => { window.__play.arm = true; });
  await go.click();
  await page.waitForFunction(() => window.__play.start != null, null, { polling: 100, timeout: 180000 }).catch(() => { throw new Error("the run never drew a picture"); });
  const pics = [], see = async (label, words) => {
    const p = await shoot(label, words); pics.push(p);
    if (p.shades < MIN_SHADES || p.spread < MIN_SPREAD) bad.push(`${label}: the road ahead is blank (${p.shades} shades, spread ${p.spread})`);
    return p;
  };
  if (d.press) {   // a drive by a list of keys and pictures
    const list = [...d.press.flatMap(([at, k, n]) => [[at, () => page.keyboard.down(k)], [at + n, () => page.keyboard.up(k)]]), ...d.see.map(([at, l, w]) => [at, () => see(l, w)])].sort((a, b) => a[0] - b[0]); let now = 0;
    for (const [at, act] of list) { if (at > now) await frames(page, at - now); now = Math.max(now, at); await act(); }
  } else {
  await frames(page, S(0.5)); await see("1-start", "the start");
  await page.keyboard.down("ArrowUp"); await frames(page, S(0.4)); await page.keyboard.up("ArrowUp");
  await frames(page, S(5)); await see("2-driving", "5 seconds in");
  await frames(page, S(6)); await see("3-driving", "11 seconds in");
  const lost = await page.evaluate(() => window.__play.lost);
  if (lost) bad.push("the 3D picture was lost during the drive");
  if (d.menus) { await page.keyboard.press("p"); await frames(page, 3); await see("4-paused", "paused"); await page.keyboard.press("p"); }
  await page.keyboard.down("ArrowUp"); await frames(page, S(14)); await page.keyboard.up("ArrowUp"); await see("5-later", "flat out for 14 seconds");
  }
  const [from, drawn] = await page.evaluate(() => [window.__play.start, window.__play.drawn]), run = drawn.filter(([f]) => f > from + 5);
  const pairs2 = run.map((x, i) => (i ? [(x[1] + run[i - 1][1]) / 2, (x[2] + run[i - 1][2]) / 2] : x.slice(1)));   // two frames together: the mirror is drawn every other one
  res.draws = Math.round(median(pairs2.map((x) => x[0]))); res.tris = Math.round(median(pairs2.map((x) => x[1]))); res.frames = run.length;
  if (apart(pics[0].grey, pics[1].grey) < MIN_APART && apart(pics[1].grey, pics[2].grey) < MIN_APART) bad.push("the picture does not change as the car drives");
  res.pictures = pics.map((p) => ({ shades: p.shades, spread: p.spread })); res.moved = pics.slice(1).map((p, i) => +apart(p.grey, pics[i].grey).toFixed(1));

  /* To the end card: Escape is SCORE after a crash (watch.js) and PAUSE while still driving, where QUIT ends the run (pause.js). */
  const card = page.getByText(/best multiplier/);
  await page.keyboard.press("Escape"); await page.evaluate(() => window.__play.go(Infinity));
  if (!(await card.waitFor({ timeout: 3000 }).then(() => true, () => false))) { const q = pauseMenuRects({ w: d.size.width, h: d.size.height }).find((r) => r.kind === "quit"); await page.touchscreen.tap(q.x + q.w / 2, q.y + q.h / 2); }
  await card.waitFor({ timeout: 60000 }).catch(() => { throw new Error("the run never came to its end card"); });
  const said = await card.innerText();
  res.km = Number(/([\d.]+) km/.exec(said)?.[1]); res.why = await card.locator("xpath=following-sibling::*[1]").innerText();
  if (!(res.km > 0.1)) bad.push(`the car went nowhere (${said})`);
  if (d.menus) await shoot("6-end", "the end card", true);
}

const visits = DRIVES.map((d) => [d.name, d.size, (v) => drive(d, v)]);
visits.push(["developer-app", SIDEWAYS, async ({ page, bad, shoot }) => {   // index.html, built beside the game
  await page.goto(`${HOST}/index.html`);
  await page.waitForFunction(() => document.getElementById("root")?.innerText.trim().length > 20, null, { polling: 100, timeout: 30000 }).catch(() => bad.push("the developer app is empty"));
  await shoot("1-menu", "the developer app");
}]);
const wanted = visits.filter(([n]) => !only || only.includes(n)), queue = wanted.slice(), ORDER = wanted.map(([n]) => n);
await Promise.all(Array.from({ length: 2 }, async () => { while (queue.length) await visit(...queue.shift()); }));   // two at once: the clock is the frame count, so neither changes the other's run
results.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));

/* ---- against the base */
const before = BASE && existsSync(join(resolve(ROOT, BASE), "report.json")) ? new Map(JSON.parse(readFileSync(join(resolve(ROOT, BASE), "report.json"), "utf8")).results.map((r) => [r.name, r])) : new Map();
const pairs = results.filter((r) => r.draws && before.get(r.name)?.draws);
for (const r of pairs) r.was = { draws: before.get(r.name).draws, tris: before.get(r.name).tris };
const fewer = pairs.filter((r) => r.tris < LESS * r.was.tris), notes = [];
for (const r of fewer) {
  const words = `${r.tris} triangles a frame where main has ${r.was.tris}`;
  if (fewer.length > pairs.length / 2) { r.bad.push(`${words}, and most drives are like it: something is no longer drawn (if that is on purpose, look at the pictures and say so in the pull request)`); console.log(`FAIL ${r.name}: ${r.bad.at(-1)}`); }
  else { notes.push(`${r.name}: ${words}. Look at its pictures.`); console.log(`note ${notes.at(-1)}`); }
}

/* ---- one sheet of every driving picture, for a quick look */
const uri = (f) => `data:image/jpeg;base64,${readFileSync(join(OUT, f)).toString("base64")}`, esc = (s) => String(s).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const rows = results.map((r) => ({ r, l: shots.filter((s) => s.name === r.name && !s.label.startsWith("menu")) })).filter((x) => x.l.length);
await desk.setContent(`<style>body{margin:16px;background:#1a1c20;color:#e6e8ec;font:600 15px system-ui,sans-serif}div{display:flex;gap:10px;margin:6px 0 18px}img{height:300px;display:block;border-radius:4px}figcaption{font-weight:400;font-size:13px;margin-top:4px}figure{margin:0}</style>${rows.map(({ r, l }) => `<h4 style="margin:0">${esc(r.name)}${r.bad.length ? " (FAILED)" : ""}</h4><div>${l.map((s) => `<figure><img src="${uri(s.file)}"><figcaption>${esc(s.words)}</figcaption></figure>`).join("")}</div>`).join("")}`);
await desk.waitForFunction(() => [...document.images].every((i) => i.complete));
const wide = await desk.evaluate(() => Math.max(...[...document.querySelectorAll("div")].map((d) => d.scrollWidth)) + 32);
await desk.setViewportSize({ width: Math.min(3200, wide), height: 900 });
await desk.screenshot({ path: join(OUT, "overview.jpg"), type: "jpeg", quality: 85, fullPage: true });
await browser.close(); server.close();

writeFileSync(join(OUT, "report.json"), JSON.stringify({ results, shots }, null, 1) + "\n");
const num = (n, was) => (n == null ? "" : `${n.toLocaleString("en-US")}${was != null ? ` (${was.toLocaleString("en-US")})` : ""}`);
const failed = results.filter((r) => r.bad.length);
const md = [`### ${failed.length ? `${failed.length} of ${results.length} visits found a problem` : `The game played through: ${results.length} of ${results.length} visits`}`, "",
  `| Visit | Result | Drove | How it ended | Draws a frame${before.size ? " (main)" : ""} | Triangles a frame${before.size ? " (main)" : ""} |`, "|---|---|---|---|---|---|",
  ...results.map((r) => `| ${r.name} | ${r.bad.length ? "FAILED" : "ok"} | ${r.km != null ? `${r.km} km` : ""} | ${r.why ?? ""} | ${num(r.draws, r.was?.draws)} | ${num(r.tris, r.was?.tris)} |`), "",
  ...failed.flatMap((r) => [`**${r.name}**`, "", ...r.bad.map((b) => `- \`${b.replace(/[`\n]/g, " ")}\``), ""]),
  ...notes.map((n) => `- ${n}`), ...(notes.length ? [""] : []),
  "The pictures are in this run's artifacts; `overview.jpg` has every drive on one sheet. There is no graphics chip here, so frame times say nothing about a phone.", ""].join("\n");
writeFileSync(join(OUT, "summary.md"), md);
writeFileSync(join(OUT, "README.md"), [md, "![Every drive](overview.jpg)", "", ...results.flatMap((r) => [`#### ${r.name}`, "", ...shots.filter((s) => s.name === r.name).flatMap((s) => [`${s.words}`, "", `![${s.words}](${s.file})`, ""])])].join("\n"));
console.log(`\n${results.length - failed.length} of ${results.length} visits ok; pictures in ${OUT}`);
process.exit(failed.length ? 1 : 0);
