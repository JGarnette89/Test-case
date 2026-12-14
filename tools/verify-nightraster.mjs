/* =====================================================================
   NIGHT RASTER (src/game/nightraster/; Jay's pick of 12 December 2026). Headless, no WebGL: what can be held without a GPU is held here; how it LOOKS is for Jay's phone.
     1. THE DITHER: the 4 by 4 Bayer matrix gives sixteen distinct thresholds a block and repeats every 4 px; the shader's sum is the same text as dither.js's.
     2. THE COLOUR CUT: RASTER.levels levels a channel, black and white exact, and a flat colour's average over a block within a sixteenth of a level of the colour.
     3. THE HAZE: none nearer than its start, total beyond its end, at most RASTER.hazeSteps + 1 values, and its block average rising with distance.
     4. THE PICTURE'S SIZE: a phone held upright is drawn about 240 px across (Super NES width; was 130 until Jay found far traffic muddled) at a whole scale in device px; the backdrop goes exactly
        RASTER.skyRepeat times round a turn.
     5. THE TYPE: every glyph is 5 by 7, every character the HUD writes has its own, and a word is drawn as its glyphs' cells.
     6. THE SKY: the backdrop covers its strip, its foot is the haze's colour, and it is the same on every run.
     7. THE ROADSIDE on the real Endless loop: cat's eyes 12 m apart on every lane line, reflectors 6 m apart inside both edges, and no land light near a road.
     8. THE HUD's words.
     9. THE WIRING (source text): the look is drawn only with the low camera and the switch; it is always night; three's fog stands aside only while the pass draws.
   Usage: node tools/verify-nightraster.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { bayer4, threshold, quantize, hazeStep, throughHaze, edgeOf, internalSize, skyWidth } from "../src/game/nightraster/dither.js";
import { NR, RASTER, TIMES, timeLook } from "../src/game/nightraster/palette.js";
import { GLYPHS, GLYPH_W, GLYPH_H, drawPixelText, pixelWidth } from "../src/game/nightraster/pixelfont.js";
import { paintBackdrop } from "../src/game/nightraster/backdrop.js";
import { roadMarks, landLights, alongLine } from "../src/game/nightraster/sites.js";
import { hudOf } from "../src/game/nightraster/hud.js";
import { loadMap } from "../src/map/load.js";
import { testLoop } from "../src/map/samples.js";

let fails = 0, passes = 0;
const check = (ok, what) => { if (ok) passes++; else { fails++; console.log("  FAIL", what); } };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

console.log("1. the dither");
{
  const block = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) block.push(bayer4(x, y));
  check(new Set(block.map((v) => Math.round(v * 16))).size === 16 && block.every((v) => v >= 0 && v < 1), "sixteen distinct thresholds in a 4 by 4 block, each in [0, 1)");
  let rep = true; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (Math.abs(bayer4(x, y) - bayer4(x + 4, y + 4)) > 1e-12 || Math.abs(bayer4(x, y) - bayer4(x + 4, y)) > 1e-12) rep = false;
  check(rep, "the matrix repeats every 4 px across and down");
  const post = src("../src/game/nightraster/post.js"), dth = src("../src/game/nightraster/dither.js");
  check(post.includes("fract(a.x * 0.5 + a.y * a.y * 0.75)") && dth.includes("fract(x * 0.5 + y * y * 0.75)"), "the shader and dither.js sum the same matrix (source text)");
  check(post.includes("bayer2(0.5 * a) * 0.25 + bayer2(a)") && dth.includes("bayer2(x * 0.5, y * 0.5) * 0.25 + bayer2(x, y)"), "the shader and dither.js nest it the same way (source text)");
}

console.log("2. the colour cut");
{
  const L = RASTER.levels, vals = new Set();
  for (let i = 0; i <= 1000; i++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) vals.add(quantize(i / 1000, threshold(x, y)));
  check(vals.size === L, `${L} levels a channel (got ${vals.size})`);
  check([...Array(16).keys()].every((i) => quantize(0, threshold(i % 4, i >> 2)) === 0 && quantize(1, threshold(i % 4, i >> 2)) === 1), "black and white come out exact on every pixel");
  let worst = 0;
  for (let i = 0; i <= 200; i++) { const v = i / 200; let sum = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) sum += quantize(v, threshold(x, y)); worst = Math.max(worst, Math.abs(sum / 16 - v)); }
  console.log(`  worst block-average error ${worst.toFixed(5)} (a level is ${(1 / (L - 1)).toFixed(5)})`);
  check(worst <= 1 / (L - 1) / 16 + 1e-9, "a flat colour's block average is within a sixteenth of a level");
}

console.log("3. the haze");
{
  const near = 100, far = 280, at = (d) => { let s = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) s += hazeStep(d, near, far, threshold(x, y)); return s / 16; };
  const vals = new Set(); for (let d = 0; d < 400; d += 0.5) for (let i = 0; i < 16; i++) vals.add(hazeStep(d, near, far, threshold(i % 4, i >> 2)));
  check([...Array(16).keys()].every((i) => hazeStep(near - 1, near, far, threshold(i % 4, i >> 2)) === 0), "no haze nearer than its start");
  check([...Array(16).keys()].every((i) => hazeStep(far + 1, near, far, threshold(i % 4, i >> 2)) === 1), "total haze beyond its end");
  check(vals.size <= RASTER.hazeSteps + 1, `at most ${RASTER.hazeSteps + 1} values (got ${vals.size})`);
  let mono = true; for (let d = near; d < far; d += 1) if (at(d + 1) < at(d) - 1e-12) mono = false;
  check(mono, "the block average rises with distance");
}

console.log("3b. lamps cut through the haze");
{
  check(throughHaze(1, 0.2) === 1 && throughHaze(0.5, 0.4) === 0.5, "a dull pixel is hazed exactly as before");
  check(Math.abs(throughHaze(1, 1) - (1 - RASTER.lightCut)) < 1e-12, `a lamp at full brightness keeps ${Math.round(RASTER.lightCut * 100)}% of its own colour at the haze's end`);
  let mono = true; for (let l = 0; l < 1; l += 0.01) if (throughHaze(1, l + 0.01) > throughHaze(1, l) + 1e-12) mono = false;
  check(mono, "brighter never hazes more");
  const src = readFileSync(new URL("../src/game/nightraster/post.js", import.meta.url), "utf8");
  check(/f \*= 1\.0 - lightCut \* \(lamp \? 1\.0 : smoothstep\(lightFrom, lightTo, max\(col\.r, max\(col\.g, col\.b\)\)\)\);/.test(src), "the shader does the same sum (brightest channel, smoothstep, lightCut), and a marked lamp cuts it fully");
  const tr = readFileSync(new URL("../src/game/nightraster/trails.js", import.meta.url), "utf8");
  check(/sizeAttenuation: false/.test(tr) && /rasterPx = RASTER\.lampPx/.test(tr) && RASTER.lampPx >= 2, `every other car's tail lamps are dots of ${RASTER.lampPx} px however far`);
  check(/o\.material\.size = px \/ pr/.test(src), "dots are divided back by the pixel ratio, so a pixel of the small picture is one pixel");
}

console.log("4. the picture's size");
{
  const phone = internalSize(412, 915, 2), phone3 = internalSize(412, 915, 3), old = internalSize(412, 915, 2, 130);
  console.log(`  412 x 915 at 2 device px a CSS px: scale ${phone.sc}, ${phone.nw} x ${phone.nh} (at 3: ${phone3.nw} x ${phone3.nh}; the first build: ${old.nw} x ${old.nh})`);
  check(phone.sc === 3 && phone.nw === 275 && phone.nh === 610, "a 412 by 915 phone at 2 device px is drawn 275 by 610 at scale 3 device px");
  check(phone3.sc === 5 && phone3.nw >= 240 && phone3.nw <= 256, "at 3 device px it is drawn 240 to 256 across, a Super NES's width");
  check(phone.nw * phone.nh >= 3.5 * old.nw * old.nh, `at least 3.5 times the first build's pixels (${phone.nw * phone.nh} to ${old.nw * old.nh})`);
  check(internalSize(360, 640, 2).sc === 3 && internalSize(1920, 1080, 1).sc === 5 && internalSize(200, 200, 1).sc === 2, "the scale is a whole number of device px nearest 240 on the short side, never under 2");
  check(internalSize(412, 915, 1).nw === internalSize(412, 915, 1, RASTER.shortSide).nw, "the pixel ratio defaults to 1");
  for (const [w, h] of [[138, 305], [275, 610], [248, 549], [384, 216]]) {
    const sw = skyWidth(w, h, 72), tanH = Math.tan((36 * Math.PI) / 180) * (w / h), turn = 2 * Math.PI * (w / 2 / tanH);
    check(Math.abs(sw * RASTER.skyRepeat - turn) <= RASTER.skyRepeat * 0.5 + 1e-9, `${w} x ${h}: ${RASTER.skyRepeat} backdrops of ${sw} px are one turn (${turn.toFixed(1)} px)`);
  }
}

console.log("5. the type");
{
  check(Object.values(GLYPHS).every((cells) => cells.every(([x, y]) => x >= 0 && x < GLYPH_W && y >= 0 && y < GLYPH_H)), "every glyph's cells are inside 5 by 7");
  const needed = new Set("0123456789,.×KM/H WAVECLOSESIGNAL◀ LEFTRIGHT ▶HORN");
  check([...needed].every((ch) => GLYPHS[ch]), "every character the HUD writes has a glyph");
  const rects = []; const ctx = { set fillStyle(v) {}, fillRect: (...a) => rects.push(a) };
  const w = drawPixelText(ctx, "WAVE 3", 10, 20, { px: 2 });
  const cells = [..."WAVE 3"].reduce((n, ch) => n + GLYPHS[ch].length, 0);
  check(rects.length === cells && w === pixelWidth("WAVE 3", 2) && w === (6 * 6 - 1) * 2, `"WAVE 3" is ${cells} cells, ${w} px wide`);
  rects.length = 0; drawPixelText(ctx, "x1", 0, 0, { px: 2, glow: "#ffcc33" });
  check(rects.length === 2 * (GLYPHS.X.length + GLYPHS["1"].length), "a glowing word draws each cell twice, glow first");
}

console.log("6. the sky");
{
  const paint = (W, H) => { const cov = new Uint8Array(W * H), log = []; let fill = ""; const ctx = { set fillStyle(v) { fill = v; }, fillRect(x, y, w, h) { log.push([fill, x, y, w, h]); for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) cov[j * W + i] = 1; } }; paintBackdrop(ctx, W, H); return { cov, log }; };
  const a = paint(260, 128), b = paint(260, 128);
  check(a.cov.every((v) => v === 1), "the backdrop covers its whole strip");
  check(a.log.some(([c, x, y, w, h]) => c === NR.haze && y === 127 && w === 260 && h === 1), "its foot row is the haze's colour, across the strip");
  check(JSON.stringify(a.log) === JSON.stringify(b.log), "it is the same on every run");
  check(a.log.some(([c]) => c === NR.window) && a.log.some(([c]) => c === NR.towerLight) && a.log.some(([c]) => c === NR.star) && a.log.some(([c]) => c === NR.moon), "it has lit windows, tower lights, stars and a moon");
}

console.log("6b. day, dusk and night");
{
  const keys = Object.keys(TIMES.night);
  check(["day", "dusk", "night"].every((t) => TIMES[t] && keys.every((k) => k in TIMES[t])), `all three times name every colour (${keys.length})`);
  check(timeLook("night") === TIMES.night && timeLook("dusk") === TIMES.dusk && timeLook("day") === TIMES.day && timeLook("noon") === TIMES.day, "a time the stage would read as day is day");
  const paintT = (t) => { const log = []; let fill = ""; paintBackdrop({ set fillStyle(v) { fill = v; }, fillRect(x, y, w, h) { log.push([fill, x, y, w, h]); } }, 260, 128, 7, t); return log; };
  const has = (log, c) => c != null && log.some(([f]) => f === c);
  const day = paintT("day"), dusk = paintT("dusk"), night = paintT("night");
  check(has(day, TIMES.day.disc) && has(day, TIMES.day.clouds) && !day.some(([f]) => f === TIMES.night.star || f === TIMES.dusk.star) && !has(day, TIMES.night.window), "by day: a sun and clouds, no stars, no lit windows");
  check(has(dusk, TIMES.dusk.disc) && has(dusk, TIMES.dusk.star) && has(dusk, TIMES.dusk.window) && has(dusk, TIMES.dusk.sky[6]), "at dusk: a low sun, a few stars, some lit windows, the orange horizon band");
  check(has(night, TIMES.night.disc) && has(night, TIMES.night.star) && has(night, TIMES.night.towerLight), "by night: the moon, stars and tower lights, as before");
  check(["day", "dusk", "night"].every((t) => paintT(t).some(([c, x, y, w, h]) => c === TIMES[t].haze && y === 127 && w === 260)), "each time's foot row is its own haze");
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
  check(lum(TIMES.day.asphalt) > lum(TIMES.dusk.asphalt) && lum(TIMES.dusk.asphalt) > lum(TIMES.night.asphalt) && lum(TIMES.day.haze) > lum(TIMES.dusk.haze) && lum(TIMES.dusk.haze) > lum(TIMES.night.haze), "the road and the haze are lightest by day, darkest by night");
  check(lum(TIMES.day.outline) < 40 && lum(TIMES.dusk.outline) < 40 && lum(TIMES.night.outline) > lum(TIMES.night.asphalt) + 60, "the outline is dark by day and dusk, light by night when the cars are dark");
  check(TIMES.day.landLights === 0 && !TIMES.day.trails && TIMES.night.trails && TIMES.dusk.trails, "no land lights or light trails by day; trails at dusk and night");
}

console.log("6c. the edges round cars");
{
  /* the depth buffer of a perspective camera: d = (f/(f-n)) (1 - n/z), linear across the screen on any flat surface */
  const n = 0.5, f = 400, D = (z) => (f / (f - n)) * (1 - n / z);
  const zRow = (r) => 1 / (0.002 + 0.0005 * r);   // a flat road: 1/z linear in screen rows
  const flat = [1, 2, 3, 40, 80].every((r) => !edgeOf(D(zRow(r)), D(zRow(r)), D(zRow(r - 1)), D(zRow(r + 1)), D(zRow(r))));
  check(flat, "a flat road is never an edge, near or far");
  check(edgeOf(D(110), D(100), D(100), D(100), D(100)), "a car at 100 m beside the next car of a bunch at 110 m is an edge (10%)");
  check(edgeOf(D(200), D(100), D(100), D(100), D(100)), "a car's roof against the road far behind it is an edge");
  check(!edgeOf(D(102), D(100), D(100), D(100), D(100)), "a 2% step (a kerb, a crease) is not");
  check(!edgeOf(D(100), D(100), D(100), D(100), D(110)), "the far side of a jump is not: the edge is drawn on the nearer thing");
  check(!edgeOf(1, 1, 1, 1, 1) && edgeOf(1, D(80), D(80), D(80), D(80)), "the sky never is; a car against the sky is");
  const post = src("../src/game/nightraster/post.js");
  check(/if \(!lamp && dn - d > edgeK \* \(1\.0 - d\)\) col = mix\(col, edgeCol, edgeMix \* \(1\.0 - edgeHaze \* f\)\);/.test(post), "the shader does the same sum, skips lamps, and lets the haze take at most edgeHaze of it");
  check(/bool lamp = src\.a < markCut;/.test(post) && /markCut: \{ value: \(1 \+ RASTER\.markAlpha\) \/ 2 \}/.test(post), "a lamp is known by the alpha its dot writes");
  const dress = src("../src/game/nightraster/dress.js"), tr = src("../src/game/nightraster/trails.js");
  check(/blending: THREE\.NoBlending, opacity: RASTER\.markAlpha/.test(dress) && /blending: THREE\.NoBlending, opacity: RASTER\.markAlpha/.test(tr), "every dot writes that alpha (no blending, so it lands as written)");
  check(RASTER.markAlpha < 0.5, "under any alpha a normally blended surface over the clear can leave");
}

console.log("7. the roadside on the Endless loop");
{
  const loaded = loadMap(testLoop()), roads = loaded.roads;
  const marks = roadMarks(roads), lights = landLights(roads);
  console.log(`  ${roads.length} roads: ${marks.eyes.length} cat's eyes, ${marks.amber.length} amber and ${marks.red.length} red reflectors, ${lights.streets.length} street and ${lights.farms.length} farm lights`);
  check(marks.eyes.length > 1000 && marks.amber.length > 1000 && marks.red.length > 1000, "the loop has cat's eyes and both colours of reflector");
  const line = alongLine([{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 40 }], 12);
  check(line.length === 6 && line.every((q, i) => i === 0 || Math.abs(Math.hypot(q.x - line[i - 1].x, q.y - line[i - 1].y) - 12) < 1e-9 || (q.x === 30 && line[i - 1].y === 0)), "points 12 m apart along a line, round a corner");
  /* a reflector stands 0.3 m inside its road's edge: its distance to the nearer edge line is 0.3 m, and it is nearer the centre line than that edge is */
  const seg = (q, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)); return Math.hypot(a.x + dx * u - q.x, a.y + dy * u - q.y); };
  const toLine = (q, line) => { let d = Infinity; for (let i = 0; i + 1 < line.length; i++) if (line[i] && line[i + 1]) d = Math.min(d, seg(q, line[i], line[i + 1])); return d; };
  let worst = 0, n = 0;
  for (const road of roads) {
    const own = roadMarks([road]);
    for (const q of [...own.amber, ...own.red]) { n++; worst = Math.max(worst, Math.abs(Math.min(toLine(q, road.left), toLine(q, road.right)) - 0.3)); }
  }
  console.log(`  ${n} reflectors; worst distance from 0.3 m inside the edge: ${worst.toFixed(3)} m`);
  check(n > 0 && worst <= 0.05, "every reflector stands 0.3 m inside its road's edge, within 5 cm");
  const pts = roads.flatMap((r) => [...r.left, ...r.right, ...r.pts].filter(Boolean));
  const nearest = Math.min(...[...lights.streets, ...lights.farms].map((q) => Math.min(...pts.map((p) => Math.hypot(p.x - q.x, p.y - q.y)))));
  console.log(`  nearest land light to a road point: ${nearest.toFixed(1)} m`);
  check(lights.streets.length + lights.farms.length > 0, "the land has lights (the case arose)");
  check(nearest >= 45, "no land light within 45 m of a road");
  check(JSON.stringify(landLights(roads)) === JSON.stringify(lights), "the lights are the same on every run");
}

console.log("8. the HUD's words");
{
  const s = hudOf({ score: 12345.4, km: 3.25, wave: 4, kmh: 131.6, mult: 3.2, links: 5, quiet: 0.5, pop: { word: "CLOSE", age: 0.2 }, popS: 1 });
  check(s.score === "12,345" && s.km === "3.3 KM" && s.wave === "WAVE 4" && s.speed === "132 KM/H" && s.mult === "×3.2", "score, km, wave, speed and multiplier read as the HUD writes them");
  check(s.pop && s.pop.near && s.pop.alpha === 1, "a near miss's word shows, red, at full strength");
  check(hudOf({ score: 0, links: 0, mult: 1 }).mult === null && hudOf({ pop: { word: "SIGNAL", age: 2 }, popS: 1 }).pop === null, "no multiplier without a chain, and a word goes after its second");
}

console.log("9. the wiring");
{
  const stage = src("../src/game/three/stage.js"), run = src("../src/game/HighwayRun.js"), game = src("../src/game/Game.jsx");
  check(/const nr = !!\(low && low\.raster\)/.test(stage), "the stage draws the look only for a low frame that asks for it");
  check(/if \(nr && raster\.ok\) \{[^}]*raster\.render\(/.test(stage) && /else renderer\.render\(scene, low \? lowCamera : camera\)/.test(stage), "where the pass is not ok the frame is drawn as before");
  check(/scene\.fog\.near = nr && raster\.ok \? 1e6 : low\.fogNear/.test(stage), "three's fog stands aside only while the pass draws");
  check(/const nrOn = lowOn && !!raster;/.test(run) && /const time = timeOf\(def\.seed\), strength/.test(run), "with the look the run is still day, dusk or night from its seed, as every screen (Jay, 14 December)");
  check(/dressGroup\?\.userData\.time !== time/.test(stage) && /undress\(world, dressGroup\)/.test(stage), "the stage dresses the world again when the time of day changes, taking the old dressing away");
  check(/trails\.update\(p\.actors, p\.t, lowCamera, time\)/.test(stage) && /raster\.render\([^)]*time \}\)/.test(stage), "the trails and the pass are told the time of day");
  check(/raster: useLow && raster/.test(game), "the game asks for it only with the low camera");
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
