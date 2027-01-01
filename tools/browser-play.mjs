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
import { PARTS_KEY } from "../src/game/parts.js";
import { CAR_IDS } from "../src/game/cars.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv[i + 1]; };
const DIST = resolve(ROOT, opt("dist", "dist")), OUT = resolve(ROOT, opt("out", "tools/scratch/browser")), BASE = opt("base", null), only = opt("only", null)?.split(",");
mkdirSync(OUT, { recursive: true });

const FPS = 30;                 // frames a second of the page's own clock [instrument: half a phone's, for half the drawing]
const EVERY = 600;                // [instrument]
const S = (s) => Math.round(s * FPS);
const LESS = 0.85;              // of the base's triangles [instrument: with every building left out on purpose, the five drives had 0.79 to 0.84 of them; the same build twice has exactly 1]
const UPRIGHT = { width: 412, height: 915 }, SIDEWAYS = { width: 915, height: 412 };

/* THE DRIVES. Each look has its own shaders and its own light, so each is driven; `keys` are the player's stored choices (Game.jsx's storage keys). */
const NIGHT = { "yourturn.raster": true, "yourturn.dashcam": false }, SMOOTH = { "yourturn.raster": false, "yourturn.dashcam": false }, DASH = { "yourturn.raster": false, "yourturn.dashcam": true }, SIXTEEN = { ...SMOOTH, "yourturn.sixteen": true };
/* whichever car it is, on summer tires, so the road's icons (game/roadicons.js) show the wrong tires too */
const SUMMERS = { [PARTS_KEY]: { owned: CAR_IDS.map((_, i) => ({ uid: i + 1, part: "summer-tires" })), fitted: Object.fromEntries(CAR_IDS.map((id, i) => [id, { tires: i + 1 }])), next: CAR_IDS.length + 1 } };
const keysOf = (t) => t.split(" ").map((w) => { const [, at, k, n] = /^(\d+)([ULRD])(\d+)$/.exec(w); return [+at, { U: "ArrowUp", L: "ArrowLeft", R: "ArrowRight", D: "ArrowDown" }[k], +n]; });
const DRIVES = [
  { name: "night-raster-upright", size: UPRIGHT, keys: NIGHT, road: { seed: 7, time: "night", season: "summer", weather: "clear" }, menus: true },
  { name: "night-raster-sideways", size: SIDEWAYS, keys: NIGHT, road: { seed: 21, time: "dusk", season: "fall", weather: "rain" } },
  { name: "smooth-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 7, time: "day", season: "summer", weather: "clear" } },
  { name: "smooth-sideways", size: SIDEWAYS, keys: { ...SMOOTH, ...SUMMERS }, road: { seed: 33, time: "day", season: "winter", weather: "snow" } },
  { name: "dashcam-sideways", size: SIDEWAYS, keys: DASH, road: { seed: 7, time: "day", season: "summer", weather: "clear" } },
  /* AN EXIT TAKEN (game/sideroads.js), so a side road is seen too, `press`, the keys as frame, arrow (U, L, R) and frames held, from driving the same seed in Node with a hand that keeps the lane (a key turns the wheel, both arrows together let it come back); and
     `see`, the pictures' frames. Where the road the seed draws or the traffic on it changes, the car may end up elsewhere: it is still a drive, and the pictures say so. */
  { name: "side-road-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 22, time: "day", season: "summer", weather: "clear" },
    press: keysOf("12U6 18U6 24U6 126R1 132L2 132R2 162R1 168L1 168R1 192L1 192R1 210L1 210R1 216L1 216R1 222L1 222R1 228L3 228R3 234L3 234R3 240L4 240R4 264L1 270L2 270R2 312L1 312R1 342L1 342R1 372L2 372R2 390D3 396D3 402D6 438D3 450U4 474R1 474D3 480L2 480R2 492U3 516D3 534R1 534U6 546D4 636D3 648U3 654U3 660D3 696D3 714U6 738D4 780D6 786U4 804D6 828R1 834L1 834R1 852R1 864R1 864U6 870R3 870U6 876R2 876U6 882R2 882U3 894R1 900R1 900D3 906R1 936R2 936D3 960L1 966R1 996L1 1014R1 1014D3 1038L1 1038R1 1050L1 1050R1 1062U3 1074R1 1074D4 1086L1 1086R1 1092L2 1092R2 1098L1 1098R1 1104L3 1104R3 1110L3 1110R3 1188D4 1194U3 1218D3 1272L1 1278L1 1278R1 1290L1 1302L1 1320L1 1326L2 1326D6 1332L3 1332U5 1338L1 1344L1"),
    see: [[15, "1-start", "the start"], [95, "2-tunnel", "a tunnel's way in"], [600, "3-before", "before the exits"], [738, "4-exit", "where the roads part"], [920, "5-on", "on the side road"], [1080, "6-along", "farther along it"], [1240, "7-far", "farther still"]] },
  /* DEEP SNOW (sim/tracks.js DEEP), taken gently: the left one of this road's first two exits */
  { name: "deep-snow-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 134, time: "day", season: "winter", weather: "clear" },
    press: keysOf("15U5 66R2 84L1 102L1 144R1 150L1 186R1 198L1 234R1 246L1 252R2 258L1 276L1 318L1 324R1 330L1 336R1 342L1 348R1 360L1 366R1 378L1 384R1 408L1 414R1 948R2 966L1 984L1 1002L2 1026R1 1050R1 1116R1 1122L1 1134R1 1140L1 1158R1 1164L1 1518R1 1524L1 1530R1 1614L1 1644L1 1650R1 1674R1 1686R1 1710L1 1734L1 1812R1"),
    see: [[15, "1-start", "the start"], [400, "2-card", "the two exits told of"], [1290, "3-exit", "where the roads part"], [1430, "4-on", "on the deep snow"], [1620, "5-along", "farther along it"], [1800, "6-far", "farther still"]] },
  /* HEAVY RAIN, and the lines the cars ahead clear in it (three/snowtracks.js), by day and in the Night Raster. The first is record-drive.mjs 89 1 1700 130 on the banked road */
  { name: "heavy-rain-exit", size: UPRIGHT, keys: SMOOTH, road: { seed: 89, time: "day", season: "summer", weather: "clear" },
    press: keysOf("12U6 18U6 24U6 126R1 132L2 132R2 162R1 168L1 168R1 192L1 192R1 210L1 210R1 216L1 216R1 222L1 222R1 228L3 228R3 234L3 234R3 240L4 240R4 264L1 270L2 270R2 312L1 312R1 342L1 342R1 366L1 366R1 390L1 390R1 408L1 408R1 432L2 432R2 456L3 456R3 552R1 552D6 558D6 564R1 564D6 570D3 588U6 606U3 666D3 678U6 696D3 720R1 720D3 744R1 774R1 780R2 780D6 786R1 804R1 834R2 834U6 840R4 840U6 846R3 846U6 852R2 852U3 858R1 882L1 912R1 918L1 960L1 960R1 978L1 978R1 984L1 984R1 996L1 996R1 1002R1 1002D6 1008R1 1008D6 1014D6 1020D4 1050L1 1050U6 1062L1 1068L1 1068R1 1080L1 1080D5 1092L1 1092U5 1098L1 1098D5 1104L1 1110L1 1110R1 1116L1 1116U6 1122L1 1122D6 1128L1 1134L1 1134R1 1140L1 1140U5 1146L1 1146D5 1152L1 1158L1 1158R1 1170L1 1170U6 1176L2 1176D6 1182L1 1188L1 1188R1 1200L1 1200U5 1206L2 1206D5 1236L2 1236U5 1242L1 1242D5 1248L1 1272L1 1272R1 1284L1 1284U6 1290L2 1290D6 1296L1 1302L1 1302R1 1320L1 1320R1 1380L1 1380R1 1398L1 1398R1 1404L5 1404R5 1410L1 1416L2 1416R2"),
    see: [[15, "1-start", "the start"], [400, "2-card", "the two exits told of"], [1000, "3-on", "the rain coming in"], [1200, "4-along", "in heavy rain"], [1400, "5-far", "farther along it"], [1600, "6-farther", "farther still"]] },
  /* A SNOW PLOW (game/plow.js, three/plowstrip.js): an exit on to a snow road, up the strip it has scraped to the plow itself; the green tracks icon (game/roadicons.js) comes on in it. And a line just cleared of heavy rain */
  { name: "snow-plow-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 80, time: "day", season: "winter", weather: "clear" },
    press: keysOf("15U9 66R2 84L1 108L1 156R1 162L1 198R1 210L1 234R1 264L1 300L1 306R1 312L1 318R1 324L1 330R1 336L1 342R1 354L1 360R1 375U6 378L1 381U5 417D3 447D3 513D3 654R2 672L1 684L3 696R1 732R1 759D3 846R1 852R1 858L1 888L1 900R1 954R1 966R1 972L1 990L1 996R1 1044R1 1056L1 1080L1 1086L1 1092R1 1110L1 1116R1 1128L1 1140R1 1155D3 1206L1 1212R1 1215U3 1302L1 1308R1 1338L1 1344R1 1374L1 1380R1 1389D3 1410L1 1434R1 1440L1 1443D3 1458L2 1476R1 1512L1 1524R1 1536L1 1548R1 1566L1 1572R1 1584L1 1590R1 1605D3 1608L1 1614R1 1638L1 1644L1 1650L1 1656R1 1680R1 1692L1 1698R1 1710L1 1728R1 1749D3 1752L1 1755U6 1758L1 1761U6 1764L2 1767U6 1770L1 1773U6 1776L1 1782L1 1815D3 1818L1 1830R1 1833D4 1836L1 1848R1 1857D3 1860L1 1866R1 1869D3 1872L1 1875D5 1878L1 1881D4 1884L1 1887D4 1962L1 1968R1 1977U3 1995D3 2019U4 2022L1 2028R1 2037D3 2058L1 2070R1 2079U3 2106L1 2115D3 2139U3 2184L1 2190R1 2193U6 2199U6 2205U6 2211U4"),
    see: [[15, "1-start", "the start"], [600, "2-card", "the exits told of"], [1200, "3-strip", "in the strip a plow has scraped"], [2000, "4-near", "nearer the plow"], [2180, "5-behind", "behind it"], [2238, "6-close", "close to it"]] },
  { name: "rain-tracks-raster", size: SIDEWAYS, keys: NIGHT, road: { seed: 5, time: "night", season: "fall", weather: "heavy" }, press: keysOf("15U12 66R2 96L1 120L1 144L1 180R2 186L1 234L1 294R1"),
    see: [[15, "1-start", "the start"], [545, "2-tracks", "in a cleared line"], [610, "3-along", "farther along it"]] },
  { name: "heavy-rain-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 7, time: "day", season: "fall", weather: "heavy" } },
  { name: "heavy-rain-raster", size: UPRIGHT, keys: { ...NIGHT, ...SUMMERS }, road: { seed: 7, time: "night", season: "fall", weather: "heavy" } },
  { name: "dashcam-upright", size: UPRIGHT, keys: { ...DASH, ...SUMMERS }, road: { seed: 7, time: "day", season: "fall", weather: "heavy" }, press: keysOf("15U12"), see: [[15, "1-start", "the start"], [150, "2-driving", "in heavy rain"], [480, "3-later", "farther along it"]] },
  /* A STREET RACER AND DRIVERS WHO SWIM (game/race.js raceWait, game/swim.js): the left one of this road's first two exits, recorded by tools/measure/record-drive.mjs 47 1 1500 135, and again on 28 December 2026 when the bends were banked: the keys of a level road ran off it */
  { name: "racer-upright", size: UPRIGHT, keys: SMOOTH, road: { seed: 47, time: "day", season: "summer", weather: "clear" },
    press: keysOf("12U6 18U6 24U6 126R1 132L2 132R2 162R1 168L1 168R1 198L1 198R1 210L1 210R1 216L1 216R1 222L2 222R2 228L2 228R2 234L3 234R3 240L4 240R4 264L1 270L2 270R2 312L1 312R1 342L1 342R1 366L1 366R1 390L1 390R1 408L1 408R1 432L2 432R2 456L3 456R3 564R1 564D6 570R1 570D6 576D3 588U3 630D3 648U4 666D3 708U6 714U6 720U4 738D6 744D6 750D6 756D6 774R1 780L1 780R1 792R1 792U6 798R1 822R1 828R2 828U6 834R2 834U6 840R3 840U5 864R1 882L1 882R1 888R1 894L1 894R1 900R1 918R2 918D5 924R3 924D6 930R3 930D6 936R2 936D6 942R2 948R2 948U6 954R3 954U6 960R2 960U6 966R3 966U6 972R2 972D3 978R1 978D3 1008L1 1008R1 1014R1 1014U4 1032L1 1032R1 1044L1 1044R1 1056L1 1056R1 1062L1 1062R1 1068L1 1068R1 1074L1 1074R1 1080L3 1080R3 1086L3 1086R3 1170L1 1176L1 1176R1 1188L1 1194L1 1194R1 1206L1 1230L2 1230D4 1248L1 1254L1 1254D3 1260L1 1278L1 1278D3 1284L1 1326L2 1326D4 1332L1 1344R4 1344D6 1350R1 1350D3 1356L3 1374L1 1374R1 1386L1"),
    see: [[15, "1-start", "the start"], [560, "2-card", "the exits told of"], [960, "3-swimmer", "a driver who swims ahead, on the side road"], [1080, "4-near", "nearer"], [1140, "5-race", "the race is on"], [1200, "6-level", "the swimmer level"], [1290, "7-mirror", "the swimmer in the mirror"], [1395, "8-along", "farther along"]] },
  /* A TUNNEL (game/places.js), by night, a few seconds into this seed's run */
  /* THE 16-BIT LOOK (game/sixteen/): short drives, for the look and not for the road. A branch without it draws the smooth look in them. */
  { name: "sixteen-sideways", size: SIDEWAYS, keys: SIXTEEN, road: { seed: 22, time: "night", season: "summer", weather: "clear" },
    press: keysOf("15U12"), see: [[15, "1-start", "the start"], [95, "2-mouth", "the way into the tunnel"], [250, "3-inside", "farther along"], [370, "4-out", "farther still"]] },
  { name: "sixteen-upright", size: UPRIGHT, keys: { ...SIXTEEN, ...SUMMERS, "yourturn.stats": true }, road: { seed: 7, time: "day", season: "winter", weather: "snow" }, press: keysOf("15U12"), see: [[15, "1-start", "the start"], [150, "2-driving", "in snow"], [480, "3-later", "farther along it"]] },
  { name: "tunnel-sideways", size: SIDEWAYS, keys: NIGHT, road: { seed: 22, time: "night", season: "summer", weather: "clear" },
    press: keysOf("15U12"), see: [[15, "1-start", "the start"], [95, "2-mouth", "the way in"], [250, "3-inside", "inside"], [370, "4-out", "the way out"], [560, "5-after", "after it"]] },
];

/* Put in the page before its own code: the clock, the frames, and what is drawn in each. */
function probe({ FPS, EVERY }) {
  const P = window.__play = { frames: 0, until: Infinity, arm: false, start: null, drawn: [], unlinked: [], lost: 0, quick: false };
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
    const now = queue; queue = []; P.frames++; t += 1000 / FPS; calls = tris = 0; fill = P.all || (P.start == null && !P.quick) || P.frames % EVERY === 0 || P.until - P.frames < 1;
    for (const c of now) { if (c.off) continue; c.off = true; try { c.cb(t); } catch (e) { window.reportError(e); } }
    if (calls) P.drawn.push([P.frames, calls, Math.round(tris)]);
    if (P.arm && calls && !document.querySelector("button, [data-menu]")) { P.arm = false; P.start = P.until = P.frames; }   // the run's first picture: hold there, so every run is counted from the same frame
    kick();
  }
  window.requestAnimationFrame = (cb) => { const c = { id: ++id, cb, off: false }; queue.push(c); kick(); return c.id; };
  window.cancelAnimationFrame = (i) => { for (const c of queue) if (c.id === i) c.off = true; queue = queue.filter((c) => !c.off); };
  P.go = (n) => { P.until = n; kick(); };
  P.asked = () => queue.length;   // frames the page is waiting for: none means it has stopped drawing
  const G = window.WebGL2RenderingContext?.prototype;
  if (!G) return;
  const count = (name, n, copies) => { const was = G[name]; G[name] = function (...a) { calls++; if (a[0] === 4) tris += (a[n] / 3) * (copies ? a[copies] : 1); if (fill || this.isEnabled(3089)) was.apply(this, a); }; };   // 3089, the scissor test: what is drawn into a corner of a sheet to be kept (sixteen/photo.js) is drawn whatever the frame, or it is kept blank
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
const turned = async (page) => { await page.waitForFunction((n) => window.__play.frames > n, await page.evaluate(() => window.__play.frames + 20), { polling: 100, timeout: 180000 }); };   // the turntable, twenty frames round

/* THE MENU (menu/Menu.jsx, 28 December): the garage the game opens in. True where this build has it; a build from before it opens on a title with Endless, and is played as it was, so the two can be compared. */
const hasMenu = async (page) => { await page.locator("[data-menu], button").first().waitFor({ state: "attached" }); await page.waitForFunction(() => document.querySelector("[data-menu]") || [...document.querySelectorAll("button")].some((b) => /Endless/.test(b.textContent) && b.checkVisibility({ visibilityProperty: true })), null, { polling: 100 }); return page.evaluate(() => !!document.querySelector("[data-menu]")); };
const roomDrawn = async (page, bad) => { await page.locator("[data-menu][data-ready]").waitFor({ timeout: 120000 }).catch(() => bad.push("the garage was never drawn")); await turned(page); };
/* The garage, by way of the main menu where the game opens on it. */
const garageDrawn = async (page, bad) => { await roomDrawn(page, bad); if (await page.locator('[data-menu="title"]').count()) { await page.locator('[data-go="play"]').click(); await page.locator('[data-menu="home"]').waitFor(); await turned(page); } };
/* Drive, and past How to play, where a new player's first drive stops. */
const setOff = async (page, press) => { await press.click(); if (await page.locator('[data-menu="how"]').count()) await page.locator('[data-go="drive"]').click(); };
/* A car put in the garage from its region's row, whatever is in it now. */
async function putIn(page, region, name) {
  await page.locator('[data-go="cars"]').click(); await page.locator(`[data-region="${region}"]`).click();
  for (let i = 0; i < 12 && (await page.locator("h1").innerText()).trim() !== name; i++) await page.getByRole("button", { name: "Next car" }).click();
  await page.locator('[data-act="equip"], [data-act="home"]').click(); await page.locator('[data-menu="home"]').waitFor();
}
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
  const go = page.getByRole("button", { name: /^Drive\b/ });
  if (await hasMenu(page)) {
    await garageDrawn(page, bad); await putIn(page, "america", "Gust");
    if (d.menus) {
      await turned(page); await turned(page); await shoot("menu-1-garage", "the garage");
      await page.locator('[data-go="build"]').click();
      for (const job of ["exhaust", "engine", "brakes", "handling", "tires"]) { await page.locator(`[data-job="${job}"]`).click(); await page.locator("[data-part]").last().click(); await turned(page); await turned(page); await shoot(`menu-2-${job}`, `Build, ${job}`); }
      await page.locator("header .back").click(); await page.locator('[data-go="cars"]').click();
      for (const r of ["america", "europe", "asia"]) { await page.locator(`[data-region="${r}"]`).click(); for (const n of ["", "-later"]) { for (let i = 0; n && i < 3; i++) await page.getByRole("button", { name: "Next car" }).click(); await turned(page); await turned(page); await shoot(`menu-3-${r}${n}`, `Cars, ${await page.locator("h1").innerText()}`); } }
      await page.locator("header .back").click(); await page.locator('[data-go="road"]').click(); await turned(page); await shoot("menu-4-road", "Road"); await page.locator("header .back").click();
    }
  } else {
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
        await card.first().click(); await turned(page); await shoot(`menu-${2 + i}-${name.toLowerCase()}`, name, true); await button(page, /Buy a car/).click(); await page.locator(`[data-region="${r}"]`).click();
      }
      await button(page, /Regions/).click();
    } else await pictures("menu-2-garage", "the garage");
  }
  if (regions.length) await page.locator("[data-region]").first().click();
  await cards(page).first().click();
  await go.waitFor();
  if (d.menus) { await turned(page); await shoot("menu-9-car", "the chosen car", true); }
  }

  /* The drive: up to speed, along with the traffic, then flat out until it crashes. */
  await page.evaluate(() => { window.__play.arm = true; });
  await setOff(page, go);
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
  /* A drive that crashes on its last frames has its buttons still coming up when the first Escape is pressed, which then does nothing: pressed again, it is SCORE [seen 26 December 2026, three drives into the wide highway's traffic] */
  if (!(await card.waitFor({ timeout: 10000 }).then(() => true, () => false))) await page.keyboard.press("Escape");
  await card.waitFor({ timeout: 60000 }).catch(() => { throw new Error("the run never came to its end card"); });
  const said = await card.innerText(), why = page.locator("[data-why]");
  res.km = Number(/([\d.]+) km/.exec(said)?.[1]); res.why = await ((await why.count()) ? why : card.locator("xpath=following-sibling::*[1]")).innerText();
  if (!(res.km > 0.1)) bad.push(`the car went nowhere (${said})`);
  if (await page.locator("[data-menu]").count()) await garageDrawn(page, bad);   // the room is made again after a run
  if (d.menus) await shoot("6-end", "the end card", true);
}

/* THE EXHAUST SWAP (game/exhaust.js): a car on the lift (the Kestrel; the Gust, a V8 with two pipes, on the sideways visit), its muffler taken off and another fitted by touch, revved, and driven off. */
async function swap({ page, bad, shoot }, size, car) {
  const side = size.width > size.height, midX = size.width * (side ? 0.34 : 0.5);   // held sideways the car stands to the left of the words
  await page.goto(`${HOST}/play.html?cars=all&credits=1000&road=${roadOf({ sky: false, seed: 7, time: "day", season: "summer", weather: "clear" }).code}`);
  const menu = await hasMenu(page), wait = (n) => frames(page, n);   // the page is held between waits, and only its last frames are filled in
  if (menu) {   // the part is bought in Build, and the car goes straight up (a purse of 1,000: 900 buys the race muffler, and nothing buys the header)
    await garageDrawn(page, bad); await putIn(page, car.region, car.name); await page.locator('[data-go="build"]').click(); await page.locator('[data-section="header"]').click(); await page.locator('[data-part="header-41"]').click();
    if (await page.locator('[data-act="buy"]').count()) bad.push("Build sells a part the purse is too short for");
    await page.locator('[data-section="muffler"]').click(); await page.locator('[data-part="muffler-can"]').click(); await turned(page); await turned(page); await shoot("menu-1-build", "the part on the car before it is bought");
    await page.locator('[data-act="buy"]').click(); await page.locator("[data-begin]").waitFor({ timeout: 120000 }); await page.evaluate(() => { window.__play.quick = true; }); await wait(90); await shoot("menu-4-lifted", "on the lift", true);
  } else {
  await button(page, /^\s*Endless/).click(); await page.locator('[data-region="' + car.region + '"]').click(); await cards(page).filter({ hasText: car.name }).first().click();
  await turned(page); await page.locator("[data-exhaust]").scrollIntoViewIfNeeded(); await shoot("menu-1-garage", "the garage", true);
  await page.locator("[data-exhaust] button").click(); await page.locator("[data-start]").waitFor({ timeout: 120000 });
  await page.evaluate(() => { window.__play.quick = true; });
  await wait(20); await shoot("menu-2-shop", "on its wheels", true); await page.locator("[data-start]").click(); await wait(15); await shoot("menu-3-running", "the engine running", true);
  await page.locator("[data-up]").click(); await wait(90); await shoot("menu-4-lifted", "on the lift", true);
  }
  await page.locator("[data-begin]").click(); await wait(50); if (!(await page.locator('[data-next="undo"]').count())) bad.push("at the bolts, nothing says how to work them"); await shoot("menu-5-bolts", "at the bolts", true);
  const spot = (f) => page.evaluate((k) => { const p = document.querySelector("[data-lift]").lift.pressAt(k); return [p.x, p.y]; }, f), state = (f) => page.evaluate((k) => document.querySelector("[data-lift]").lift.job.done[k], f);
  const work = async (f, pic = null) => { const [x, y] = await spot(f), was = await state(f); await page.mouse.move(x, y); await page.mouse.down(); await wait(10); if (pic) await shoot(...pic, true); for (let k = 0; k < 40 && (await state(f)) === was; k++) await wait(5); await page.mouse.up(); if ((await state(f)) === was) bad.push(`${f} could not be worked by touch`); await wait(45); };
  await work("rear:0", ["menu-6-ratchet", "the ratchet on a bolt"]); await work("rear:1"); await work("hangrear:0"); await work("hangrear:1"); await wait(30); await shoot("menu-7-free", "nothing holds it", true);
  const grab = await page.evaluate(() => { const p = document.querySelector("[data-lift]").lift.partSpot("muffler"); return [p.x, p.y]; }); await page.mouse.move(...grab); await page.mouse.down(); await page.mouse.up(); await page.locator("[data-shelf]").waitFor({ timeout: 30000 }).catch(() => bad.push("the muffler did not come down")); await wait(40); await shoot("menu-8-shelf", "the shelf", true);
  const seen = await page.evaluate(() => [...document.querySelectorAll("[data-shelf] img")].filter((i) => i.naturalWidth > 0).length); if (seen !== 3) bad.push(`the shelf shows ${seen} pictures for 3 parts`);
  /* the race muffler is not owned yet: its card goes to the shop, over the lift, where 1,000 credits buy it (900) and not the header (1,500); back on the shelf it can be carried */
  const can = page.locator('[data-pipe="muffler-can"]'), buy = (id) => page.locator(`[data-benchshop] [data-shop="${id}"] button`);
  if (menu) { if ((await can.getAttribute("data-mine")) !== "true") bad.push("the part bought in Build is not on the shelf"); } else {
  if ((await can.getAttribute("data-mine")) !== "false") bad.push("the shelf gives away a part that was not bought");
  await can.click(); await buy("muffler-can").waitFor({ timeout: 30000 }); if (await buy("header-41").isEnabled()) bad.push("the shop sells a part the purse is too short for");
  await shoot("menu-8b-shop", "the exhaust in the parts shop", true); await buy("muffler-can").click(); await page.locator('[data-benchshop] [data-shop="muffler-can"]').getByText("Owned").waitFor({ timeout: 30000 });
  if (!/Credits: 100\b/.test(await page.locator("[data-benchshop]").innerText())) bad.push("the purse is not 900 lighter");
  await shoot("menu-8c-bought", "bought", true); await page.locator("[data-benchshop]").getByRole("button", { name: /Back/ }).click(); await wait(5);
  }
  const box = await page.locator('[data-pipe="muffler-can"]').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + 30); await page.mouse.down(); await page.mouse.move(midX, size.height * 0.6, { steps: 8 }); await wait(4); await shoot("menu-9-carried", "carried up", true); await page.mouse.move(midX, size.height / 2 + 40, { steps: 6 }); await wait(3); await page.mouse.up(); await wait(60);
  for (const f of ["hangrear:0", "hangrear:1", "rear:0", "rear:1"]) await work(f); await shoot("menu-a-fitted", "the new one on", true);
  await page.getByRole("button", { name: /Start it up/ }).click(); await wait(80); await page.locator("[data-start]").click(); await wait(12);
  const rev = await page.locator("[data-rev]").boundingBox(); await page.mouse.move(rev.x + rev.width / 2, rev.y + rev.height / 2); await page.mouse.down(); await wait(25); await shoot("menu-b-revving", "revved", true); await page.mouse.up();
  await page.evaluate(() => { window.__play.arm = true; }); await page.evaluate(() => { window.__play.go(Infinity); }); await page.locator("[data-drive]").click(); await page.waitForFunction(() => window.__play.start != null, null, { polling: 100, timeout: 180000 });
  await frames(page, S(4)); await shoot("1-driving", "driving off with it");
  /* the next visit: Endless opens on the car as it was left, in the garage, and another car can be put in */
  await page.goto(`${HOST}/play.html?cars=all`);
  if (menu) {
    await garageDrawn(page, bad); if ((await page.locator("h1").innerText()).trim() !== car.name) bad.push("the game does not open on the car as it was left"); if ((await page.locator(".purse").getAttribute("data-credits")) > 900) bad.push("the purse is not 900 lighter");
    await page.locator('[data-go="build"]').click(); if (!/On the car/.test(await page.locator('[data-part="muffler-can"]').innerText())) bad.push("the garage forgot the muffler that was fitted"); await turned(page); await shoot("menu-c-home", "the garage, on the next visit"); return;
  }
  await button(page, /^\s*Endless/).click(); await page.locator("[data-cars]").waitFor({ timeout: 30000 }).catch(() => bad.push("Endless does not open on the car in the garage"));
  if (!(car.can).test(await page.locator("[data-exhaust]").innerText())) bad.push("the garage forgot the muffler that was fitted");
  await page.waitForFunction(() => document.querySelectorAll("[data-equip] img").length > 20, null, { polling: 200, timeout: 120000 }).catch(() => bad.push("the player's cars have no pictures")); await turned(page); await shoot("menu-c-home", "the garage, on the next visit", true);
  await page.locator(`[data-equip="${car.other}"]`).click(); await turned(page); if ((await page.locator(`[data-equip="${car.other}"]`).getAttribute("aria-pressed")) !== "true") bad.push("another car cannot be put in the garage"); await shoot("menu-d-other", "another car in the garage");
}
const KESTREL = { name: "Kestrel", region: "asia", can: /Titanium big can/, other: "hatch" }, GUST = { name: "Gust", region: "america", can: /Titanium big cans/, other: "quattro" };
/* BUYING A CAR (menu/scene.js): let go too soon and nothing is spent; held, it is the player's, and it drives out of the door. */
async function purchase({ page, bad, shoot }) {
  await page.goto(`${HOST}/play.html?credits=5000&road=${roadOf({ sky: false, seed: 7, time: "day", season: "summer", weather: "clear" }).code}`); if (!(await hasMenu(page))) return;
  await garageDrawn(page, bad); await page.locator('[data-go="cars"]').click(); await page.locator('[data-region="asia"]').click(); await turned(page); await turned(page); if ((await page.locator("h1").innerText()).trim() !== "Hobby") bad.push("Asia does not start with the Hobby"); await shoot("menu-1-locked", "a car not owned yet");
  const purse = async () => Number(await page.locator(".purse").getAttribute("data-credits")), b = await page.locator('[data-hold="buy"]').boundingBox(), down = async () => { await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); };
  await down(); await frames(page, 20); await shoot("menu-2-held", "Buy held"); await page.mouse.up(); await frames(page, 20); if ((await purse()) !== 5000 || !(await page.locator('[data-hold="buy"]').count())) bad.push("letting go early still bought the car");
  await down(); await frames(page, 56); await page.mouse.up(); await pause(500); await frames(page, 24); await shoot("menu-3-dark", "the engine catches"); await frames(page, 20); await shoot("menu-4-light", "the light goes over it"); await page.evaluate(() => window.__play.go(Infinity));
  await page.locator('[data-menu="bought"]').waitFor({ timeout: 120000 }).catch(() => bad.push("the car never came into the light")); await turned(page); await shoot("menu-5-yours", "it's yours"); const left = await page.evaluate(() => JSON.parse(localStorage.getItem("yourturn.credits")));
  if (left !== 3500) bad.push(`the Hobby costs 1,500 and the purse went from 5,000 to ${left}`);
  await page.evaluate(() => { window.__play.arm = true; }); await page.locator('[data-go="drive"]').click(); await page.waitForFunction(() => window.__play.start != null, null, { polling: 100, timeout: 180000 }).catch(() => bad.push("the car never got on the road")); await frames(page, 30); await shoot("1-driving", "driving it out");
}
/* UNDER THE HOOD (three/enginebay.js), from Build: the car's own engine with the place for a kit marked, the kit tried on it, bought, and the race build tried. */
async function underTheHood({ page, bad, shoot }) {
  await page.goto(`${HOST}/play.html?credits=9000`); if (!(await hasMenu(page))) return;
  await garageDrawn(page, bad); await page.locator('[data-go="build"]').click(); await page.locator('[data-job="engine"]').click(); await turned(page); await turned(page);
  const says = async (want) => { const m = page.locator(".mount"), t = (await m.innerText().catch(() => "")).trim(), seen = await m.evaluate((e) => getComputedStyle(e).visibility === "visible").catch(() => false); if (!seen || t !== want) bad.push(`the line under the hood says "${t}"${seen ? "" : " and is hidden"}, not "${want}"`); };
  const big = (await page.evaluate(() => document.querySelector("canvas")?.scene?.mine?.id)) === "hatch";
  await says(big ? "Supercharger bolts on here" : "Turbo bolts on here"); await shoot("menu-1-stock", "the engine it came with, and where a kit goes");
  await page.locator(`[data-part="${big ? "supercharger" : "turbo"}"]`).click(); await turned(page); await says(big ? "Supercharger" : "Turbo"); await shoot("menu-2-kit", "the kit tried on");
  await page.locator('[data-act="buy"]').click(); await turned(page); if (!/On the car/.test(await page.locator(`[data-part="${big ? "supercharger" : "turbo"}"]`).innerText())) bad.push("the kit was bought and is not on the car"); await says(big ? "Supercharger" : "Turbo");
  await page.locator('[data-part$="race-engine-small"], [data-part$="race-engine-big"]').first().click(); await turned(page); await shoot("menu-3-race", "the race build tried on");
}
const visits = [["exhaust-swap", UPRIGHT, KESTREL], ["exhaust-swap-sideways", SIDEWAYS, GUST]].map(([n, size, car]) => [n, size, (v) => swap(v, size, car)]);
/* LEARN TO DRIVE, from the garage: its screen, a round, and the round's verdict back in the room. */
async function lesson({ page, bad, shoot }) {
  await page.goto(`${HOST}/play.html`); if (!(await hasMenu(page))) return;
  await roomDrawn(page, bad); if (!(await page.locator('[data-menu="title"]').count())) bad.push("the game does not open on its main menu"); await shoot("menu-0-main", "the main menu");
  await page.locator('[data-go="how"]').click(); await turned(page); await shoot("menu-0-how", "How to play"); await page.locator("header .back").click(); await page.locator('[data-menu="title"]').waitFor();
  await page.locator('[data-go="learn"]').click(); if (!(await page.locator('[data-menu="learn"]').count())) return bad.push("the main menu does not lead to Learn to drive"); await turned(page); await turned(page); await shoot("menu-1-learn", "Learn to drive");
  await page.locator('[data-go="lessons"]').click(); await page.locator("[data-menu]").waitFor({ state: "detached", timeout: 120000 }); await page.evaluate(() => window.__play.go(Infinity)); await page.waitForTimeout(9000);
  const s = page.viewportSize(), x = s.width / 2; await page.mouse.move(x, s.height - 75); await page.mouse.down(); await page.mouse.move(x, s.height - 330, { steps: 6 }); await page.mouse.up(); await pause(500); await frames(page, 2); await shoot("menu-2-round", "a round, after GO"); await page.evaluate(() => window.__play.go(Infinity));
  await page.locator('[data-menu="verdict"]').waitFor({ timeout: 240000 }).catch(() => bad.push("the round never came to its verdict")); await garageDrawn(page, bad); await shoot("menu-3-verdict", "the round's verdict");
}
visits.push(["learn-to-drive", UPRIGHT, lesson]);
visits.push(["buy-a-car", UPRIGHT, purchase]);
visits.push(["under-the-hood", UPRIGHT, underTheHood]);
visits.push(...DRIVES.map((d) => [d.name, d.size, (v) => drive(d, v)]));
visits.push(["developer-app", SIDEWAYS, async ({ page, bad, shoot }) => {   // index.html, built beside the game
  await page.goto(`${HOST}/index.html`);
  await page.waitForFunction(() => document.getElementById("root")?.innerText.trim().length > 20, null, { polling: 100, timeout: 30000 }).catch(() => bad.push("the developer app is empty"));
  await shoot("1-menu", "the developer app");
}]);

visits.length = 0;
const SHORT = true;
const climb = (carId, secs, pick) => async ({ page, bad, res, shoot }, keys) => {
  await page.addInitScript((k) => { for (const [a, b] of Object.entries(k)) localStorage.setItem(a, JSON.stringify(b)); }, keys);
  await page.goto(`${HOST}/play.html?climb`); await page.locator('[data-go="drive"]').waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".rungs img").length === 3, null, { polling: 200, timeout: 120000 }).catch(() => bad.push("the three cars have no pictures"));
  await shoot("1-pick", "the pick"); await page.locator(`[data-car="${carId}"]`).click(); await shoot("2-picked", "picked");
  if (pick) for (const k of [...["sixteen", "dashcam", "smooth"].filter((q) => q !== pick), pick]) { await page.locator(`[data-looks="${k}"]`).click(); const on = await page.evaluate(() => [...document.querySelectorAll('[data-looks][aria-pressed="true"]')].map((b) => b.dataset.looks).join(" ")); if (on !== k) bad.push(`the look ${k} did not take: ${on}`); if (k === pick) await shoot("2-look", "the look picked"); }
  await page.evaluate(() => { window.__play.arm = true; }); await page.locator('[data-go="drive"]').click();
  await page.waitForFunction(() => window.__play.start != null, null, { polling: 100, timeout: 180000 });
  let s = null; const see = async (f, ok, name) => { for (let k = 0; k < f; k += 6) { await frames(page, 6); s = await page.evaluate(() => window.__see); if (s?.end) break; if (s && ok(s)) { await shoot(name, `${name} at ${s.t.toFixed(1)} s, ${s.v} km/h, gas ${s.gas}, d ${s.d}`); return true; } if (s?.stop === "at") break; } return false; };
  const skip = true, z0 = page.viewportSize();
  await see(60, (q) => q.gas != null, "3-start"); await see(9000, (q) => q.gas != null && q.gas < 420, "3-sign"); await see(900, (q) => q.gas != null && q.gas < 60, "3-exit"); const inn = await see(600, (q) => q.stop === "in", "4-in"); if (!inn) bad.push(`never pulled in: ${JSON.stringify(s)}`);
  for (const d of skip ? [300, 410, 480, 540] : [180, 300, 340, 375, 410, 440, 465, 490, 520, 555, 590]) await see(900, (q) => q.d >= d, `4-in-${d}`);
  if (skip) { await page.touchscreen.tap(z0.width / 2, z0.height * 0.5); await frames(page, 12); s = await page.evaluate(() => window.__see); if (s?.stop !== "at") bad.push(`a tap did not go to the pumps: ${s?.stop}`); }
  else for (let k = 0; k < 900 && s?.stop === "in"; k += 6) { await frames(page, 6); s = await page.evaluate(() => window.__see); if (s?.end) break; }
  await page.locator("[data-pumps]").waitFor({ timeout: 90000 }).catch(() => bad.push("no station screen")); await frames(page, 90); await pause(600); await shoot("5-pumps-0", "the station's screen");
  const drag = async (x0, y0, x1, y1) => { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6); await page.mouse.up(); };
  await drag(z0.width * 0.8, z0.height * 0.3, z0.width * 0.1, z0.height * 0.34); await frames(page, 90); await shoot("5-pumps-turned", "turned by a finger");
  const on = async (sel) => { const q = await page.locator(sel).boundingBox(); if (!q) { bad.push(`no ${sel}`); return; } await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2); }, text = (sel) => page.locator(sel).first().innerText({ timeout: 8000 }).catch(() => (bad.push(`no words at ${sel}`), "")), next = async () => { await page.locator('[data-look="next"]').click(); await frames(page, 100); };
  const wide = async (what) => { const o = await page.evaluate(() => [...document.querySelectorAll(".pumps button, .pumps p, .pumps .gauge, .pumps .roads")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || (!e.closest(".roads") && (r.bottom > innerHeight + 1 || r.top < 0)) || e.scrollWidth > e.clientWidth + 2 || (e.tagName === "BUTTON" && r.height < 44)); }).map((e) => e.innerText.slice(0, 30))); if (o.length) bad.push(`${what}: ${o.join(" | ")}`); };
  const needle = () => page.evaluate(() => { const p = document.querySelector(".needle .pin")?.getBoundingClientRect(), b = document.querySelector(".needle .band")?.getBoundingClientRect(); return p && b ? { p: p.left + p.width / 2, b: b.left + b.width / 2, pin: p.width, band: b.width } : null; });
  const turn = async (tag) => { await page.locator('[data-do="pit"]').click(); await frames(page, 4); await on('[data-do="hold"]'); let down = false, n = 0, inn = 0; for (let k = 0; k < 420; k++) { const q = await needle(); if (!q) break; n++; if (Math.abs(q.p - q.b) < q.band / 2) inn++; const want = q.p < q.b - 8 ? true : q.p > q.b + 8 ? false : down; if (want !== down) { if (want) await page.mouse.down(); else await page.mouse.up(); down = want; } await frames(page, 2); if (k === 50 || k === 150) { await shoot(`5-${tag}-${k}`, `needle ${q.pin.toFixed(0)} px, band ${q.band.toFixed(0)} px`); await wide("the turn"); } } if (down) await page.mouse.up(); await frames(page, 20); await shoot(`5-${tag}-done`, `${await text("[data-did]")} in the band ${inn} of ${n} looks`); };
  const bay = async () => { await shoot("5-bay", "the bay"); for (const [t, el] of [["tires", '[data-tires="winter"]'], ["paint", '[data-look-at="cherry"]'], ["glow", '[data-look-at="ice"]']]) { await page.locator(`[data-tab="${t}"]`).click(); await frames(page, 5); if (await page.locator(el).isEnabled()) await page.locator(el).click(); else bad.push(`can't afford ${el}`); await frames(page, 40); await wide(t); await shoot(`5-bay-${t}`, await text("[data-told]")); } }, desk = async () => { await wide("desk"); await shoot("5-desk", `${await page.locator("[data-road]").count()} exits`); await page.locator("[data-road]").nth(1).click(); await frames(page, 6); await wide("desk marked"); await shoot("5-desk-marked", "marked"); };
  const board = async (kind) => { await wide("board"); await shoot("5-board", await text(".board")); for (const k of ["rival", "road", "job"]) { await page.locator(`[data-take="${k}"]`).click(); await frames(page, 4); const on = await page.evaluate(() => [...document.querySelectorAll('[data-take][aria-pressed="true"]')].map((b) => b.dataset.take).join(" ")); if (on !== k) bad.push(`took ${k}: ${on}`); } await page.locator(`[data-take="${kind}"]`).click(); await frames(page, 6); await wide("board taken"); await shoot("5-board-taken", `${await text(".board")} / ${await text("[data-perks]")}`); };
  if (pick) { await board("road"); await next(); await wide("pump"); await next(); await wide("pit"); await turn("pit"); await next(); await wide("row"); await next(); await wide("store"); await shoot("5-store", "store"); await next(); await bay(); await next(); await desk(); await page.locator('[data-go="on"]').click(); await frames(page, 90); await shoot("6-on", "back on the road"); await frames(page, 500); await shoot("6-road", "further on"); res.why = "seen"; return; }
  await board("rival"); if (SHORT) { await page.locator('[data-go="on"]').click(); await frames(page, 90); await shoot("6-on", "back on the road"); for (let k = 0; k < 2600; k += 20) { await frames(page, 20); s = await page.evaluate(() => window.__see); if (s?.race || s?.end) break; } await frames(page, 40); await shoot("6-race", `the race, ${JSON.stringify(s)}`); await frames(page, 300); await shoot("6-race-2", "further on"); res.why = `${s?.race ? "raced" : "no race"}`; if (!s?.race) bad.push(`no race: ${JSON.stringify(s)}`); return; }
  await next();
  /* the pump */
  await wide("pump"); await on('[data-do="fill"]'); await page.mouse.down(); let l = 0; for (let k = 0; k < 400 && l < 58; k++) { await frames(page, l > 50 ? 1 : 4); l = await page.evaluate(() => parseInt(document.querySelector(".gauge b")?.textContent)); if (l > 28 && l < 32) await shoot("5-fill", `filling, ${l}`); } await page.mouse.up(); await frames(page, 10); await shoot("5-filled", await text("[data-did]"));
  /* the pit */
  await next(); await wide("pit"); await shoot("5-pit-0", "the pit"); await turn("pit");
  /* the row */
  await next(); await wide("row"); await shoot("5-row-0", await text("[data-shown]")); for (let i = 0; i < 8; i++) { await page.locator('[data-do="next"]').click(); await frames(page, 20); } await frames(page, 80); await page.locator('[data-do="rev"]').click(); await frames(page, 100); await page.locator('[data-do="call"]').click(); await frames(page, 5); await wide("called"); await shoot("5-row-8", await text("[data-shown]"));
  /* the store */
  await next(); await wide("store"); await shoot("5-store", "the shelf"); const had = await text("[data-banked]"); await page.locator("[data-buy]:enabled").last().click(); await frames(page, 6); await shoot("5-store-had", `${had} banked, then ${await text("[data-banked]")}; ${await text("[data-perks]")}`); await page.locator('[data-do="roll"]').click(); await frames(page, 6); await wide("store again"); await shoot("5-store-rolled", `then ${await text("[data-banked]")}`);
  /* the bay and the desk */
  await next(); await bay(); await next(); await desk();
  await page.locator('[data-look="next"]').click(); await frames(page, 60); await shoot("5-pumps-back", "your car again");
  await frames(page, 60); await page.locator('[data-go="on"]').click(); s = null; await frames(page, 90); s = await page.evaluate(() => window.__see); await shoot("6-on", `back on the road, ${JSON.stringify(s)}`); if (s?.stop) bad.push("still at the pumps");
  for (let k = 0; k < 3000; k += 20) { await frames(page, 20); const q = await page.evaluate(() => window.__see); if (k === 280) await shoot("6-called", `they wait, ${JSON.stringify(q)}`); if (q?.race || q?.end) { s = q; break; } } await frames(page, 30); await shoot("6-race", `the race, ${JSON.stringify(s)}`); await page.evaluate(() => { window.__wild = true; }); for (let k = 0; k < 900; k += 15) { await frames(page, 15); s = await page.evaluate(() => window.__see); if (s?.end) break; } await shoot("7-crash", `${s?.end}`);
  res.why = `${s?.t.toFixed(0)} s; ${s?.end ?? "on"}; banked ${s?.banks}`; const done = page.locator("[data-score]"); await page.evaluate(() => window.__play.go(Infinity)); await pause(1500);
  for (let i = 0; i < 4 && !(await done.count()); i++) { await page.keyboard.press("Escape"); await done.waitFor({ timeout: 15000 }).catch(() => {}); }
  await done.waitFor({ timeout: 60000 }); await pause(1500); await shoot("8-end", "the end card");
  const kept = await page.evaluate(() => Object.keys(localStorage)); if (kept.length !== (pick ? 3 : Object.keys(keys).length)) bad.push(`something was kept: ${kept.join(" ")}`);
};
if (!OUT.endsWith("main-shots")) for (const [n, size, car, secs, keys] of [["climb-sixteen-gale", { width: 740, height: 360 }, "wingedhatch", 55, NIGHT]]) visits.push([n, size, (v) => climb(car, secs, n.split("-")[1].replace("raster", ""))(v, keys)]);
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
