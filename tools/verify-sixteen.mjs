/* =====================================================================
   THE 16-BIT LOOK (src/game/sixteen/; Jay, 24 December: "something the evokes 1990s Japanese games, something out of the SNES era", and of three pictures, "16-bit sprites"). Headless, no WebGL: what can be held without a
   GPU is held here; the GitHub drives compile and draw it (browser-play.mjs), and how it LOOKS is for Jay's phone.
     1. READABLE at every hour, in every season and weather: the lane lines stand out from the road, the road from the land and from the ink line round a car.
     2. WHAT A PIXEL IS: each kind of ground writes an alpha of its own, far enough from the next to be told apart in eight bits, and in the order the shader cuts them; to Night Raster they are what they were. Light laid
        over the ground (beams, pools, glows) leaves that alpha alone.
     3. THE LIGHT of the hour is divided out: level ground comes out at the palette's own brightness whatever the hour, and white paint on it is not cut off at the small picture's eight bits.
     4. THE SKY covers its strip, on a tall phone's and a wide one's, stays inside it, and is the same each time.
     5. THE DISPLAY: the skin has every colour the HUD asks for; its windows stay in their place; the throttle's words stand clear of the road's icons.
     7. THE GAUGES (gauges.js): clear of every button on twelve screens; each region's drawn in its place, moving with the speed, the revs and the gear; the revs are the engine's that is heard.
     8. THE SPRITES, THE COLOURS AND THE BACKDROP (Jay, 26 December: "All three changes"): every set of colours is small, keeps the lines, the road, the land and the lamps apart, and gives each its own; the sheets are painted
        whole, slide at rising rates, and no mountain stands behind the towers of a downtown; a tree is as tall as it is asked to be; a sign's words are all there, in letters that stand out; a vehicle is drawn within a pixel
        or two of its real width, never smaller as it comes nearer.
     6. THE WIRING (source text): one of the two small-picture looks at a time, no light trails, the mirror drawn by the look, the choice remembered.
   SABOTAGE (24 December), each put back after: the night's asphalt made #a8b4d8: section 1 failed 20 times. laidAlpha 0.99: section 2 failed once. lit.dusk 0.7, as it first was (white paint cut off, green in a low sun):
     section 3 failed once. The sky's first band left out: section 4 failed. wordsFrom without the icons' height: section 5 failed twice.
     27 December, section 8, each put back: peaks behind the city; a sign's small letters left small; the lamps' red out of the set; flatMark at spriteAlpha; a vehicle's width in sixes: each failed it.
     And NEAR_BY as 1 length and 2 m: failed for all three; nearMark at flatMark: once; the line that sets the lamps behind a //: once.
   Usage: node tools/verify-sixteen.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { SIXTEEN, PICTURE, sixteenLook } from "../src/game/sixteen/palette.js";
import { paintSky } from "../src/game/sixteen/sky.js";
import { lightOn, lumOf } from "../src/game/sixteen/pass.js";
import { coloursOf } from "../src/game/sixteen/palette.js";
import { SHEETS, lookup, paintSheet, risen, standing } from "../src/game/sixteen/layers.js";
import { TREE_KINDS, paintSign, paintTree, treeSize } from "../src/game/sixteen/art.js";
import { redness } from "../src/game/sixteen/photo.js";
import { NEAR_BY, POSE, poseOf, stepOf } from "../src/game/sixteen/sprites.js";
import { GLYPHS } from "../src/game/nightraster/pixelfont.js";
import { DASHBOARDS, sixteenSkin } from "../src/game/sixteen/skin.js";
import { NIGHT_SKIN } from "../src/game/nightraster/hud.js";
import { RASTER } from "../src/game/nightraster/palette.js";
import { internalSize, skyWidth } from "../src/game/nightraster/dither.js";
import { LIT, COL } from "../src/game/three/stage.js";
import { ADD_LIGHT } from "../src/game/three/kit.js";
import { iconRects, wordsFrom } from "../src/game/roadicons.js";
import { CARS, CAR_IDS, REGIONS } from "../src/game/cars.js";
import { gaugesRect, throttleTrack } from "../src/game/layout.js";
import { speedEnd, speedAt, revsAt, barsLit, speedFigure, revsFigure, METERS, RED_FROM, REV_END } from "../src/game/sixteen/gauges.js";
import { signalRects, hornRect, steerGaugeRect } from "../src/game/signalbuttons.js";
import { shownLooks, lookToggleRect, warnRect } from "../src/game/glance.js";
import { watchRects } from "../src/game/watch.js";
import * as THREE from "three";

let fails = 0, passes = 0;
const check = (ok, what) => { if (ok) passes++; else { fails++; console.log("  FAIL", what); } };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lin = (c) => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const Y = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, contrast = (a, b) => { const [x, y] = [Y(a), Y(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

console.log("1. readable");
const KEYS = Object.keys(SIXTEEN).flatMap((t) => ["spring", "summer", "fall", "winter"].flatMap((s) => ["clear", "rain", "heavy", "snow", "fog"].map((w) => `${t}|${s}|${w}`)));
for (const k of KEYS) {
  const L = sixteenLook(k);
  check(contrast(L.line, L.asphalt) >= 3.5 && contrast(L.yellow, L.asphalt) >= 2.8, `${k}: lane lines on the road, white ${contrast(L.line, L.asphalt).toFixed(1)} to 1 (3.5), yellow ${contrast(L.yellow, L.asphalt).toFixed(1)} (2.8)`);
  check(apart(L.land, L.asphalt) >= 40 && contrast(L.outline, L.asphalt) >= 1.6, `${k}: the road from the land (${apart(L.land, L.asphalt).toFixed(0)} of 255) and from a car's ink line`);
}

console.log("2. what a pixel is");
{
  const marks = ["markAlpha", "spriteAlpha", "roadAlpha", "lineAlpha", "landAlpha", "leafAlpha", "tunnelAlpha", "laidAlpha"].map((k) => RASTER[k]).concat(1), step = Math.min(...marks.slice(1).map((v, i) => Math.round(v * 255) - Math.round(marks[i] * 255)));
  check(marks.every((v, i) => !i || v > marks[i - 1]) && step >= 4, `the marks rise and are ${step} of 255 apart at the least (4)`);
  const nrLeaf = (a) => a >= (RASTER.spriteAlpha + RASTER.leafAlpha) / 2 && a < (RASTER.leafAlpha + RASTER.tunnelAlpha) / 2;
  check([RASTER.roadAlpha, RASTER.lineAlpha, RASTER.landAlpha].every(nrLeaf), "to Night Raster the road, its lines and the land are the ground they were");
  check(Math.round(RASTER.laidAlpha * 255) / 255 >= (RASTER.tunnelAlpha + 1) / 2, "and what is laid on them a thing like any other");
  check(ADD_LIGHT.blending === THREE.CustomBlending && ADD_LIGHT.blendSrc === THREE.SrcAlphaFactor && ADD_LIGHT.blendDst === THREE.OneFactor && ADD_LIGHT.blendSrcAlpha === THREE.ZeroFactor && ADD_LIGHT.blendDstAlpha === THREE.OneFactor, "light laid over the ground is added to its colour and leaves its alpha");
  for (const f of ["actors", "beams", "lamps", "fleet"]) check(!src(`../src/game/three/${f}.js`).includes("AdditiveBlending") && src(`../src/game/three/${f}.js`).includes("...ADD_LIGHT"), `${f}.js lays its light that way`);
}

console.log("3. the light");
for (const t of ["day", "dusk", "night"]) {
  const E = lightOn(COL[t]).map((e) => e * LIT[t]), l = lumOf(E), day = lumOf(lightOn(COL.day)), k = PICTURE.outOf.ground, out = E.map((e) => e / (e ** k * l ** (1 - k)));
  check(Math.abs(l / day - PICTURE.lit[t]) < 1e-9, `${t}: level ground is lit ${PICTURE.lit[t]} of the day`);
  check(out.every((v) => v > 0.8 && v < 1.25), `${t}: with the light divided out a grey road is ${out.map((v) => v.toFixed(2)).join(", ")} of its own colour (0.8 to 1.25)`);
  check(Math.max(...E) <= 1.35, `${t}: the strongest channel of the light on level ground is ${Math.max(...E).toFixed(2)} (1.35, so paint of 0.74 and under keeps its colour in eight bits)`);
}

console.log("4. the sky");
for (const [w, h, n] of [[412, 915, "upright"], [915, 412, "sideways"]]) for (const t of ["day", "dusk", "night"]) {
  const { nw, nh } = internalSize(w, h, 2, PICTURE.shortSide), W = skyWidth(nw, nh, 60), H = Math.max(8, Math.round(nh * RASTER.skyShare)), paint = () => {
    const at = new Array(W * H).fill(null); let out = 0, calls = 0;
    const g = { fillStyle: "", fillRect(x, y, a, b) { calls++; if (![x, y, a, b].every(Number.isInteger)) out++; for (let j = Math.max(0, y); j < Math.min(H, y + b); j++) for (let i = Math.max(0, x); i < Math.min(W, x + a); i++) at[j * W + i] = this.fillStyle; } };
    paintSky(g, W, H, sixteenLook(t)); return { at, out, calls };
  }, a = paint(), b = paint();
  check(a.at.every((c) => /^#[0-9a-f]{6}$/i.test(c ?? "")), `${n}, ${t}: every one of ${W} by ${H} pixels is painted a colour`);
  check(a.out === 0, `${n}, ${t}: on whole pixels (${a.out} off them)`);
  check(a.at.every((c, i) => c === b.at[i]), `${n}, ${t}: the same twice`);
  check(new Set(a.at).size >= 12, `${n}, ${t}: ${new Set(a.at).size} colours`);
}

console.log("5. the display");
{
  for (const [region, skin] of Object.entries(DASHBOARDS)) {   // a dashboard for each region's cars (sixteen/skin.js)
    const H = skin.H, need = Object.keys(NIGHT_SKIN.H).filter((q) => !(q in H));
    check(!need.length, `${region}: the skin has every colour Night Raster's has (${need.join(", ") || "all"})`);
    const draw = (fn) => { const rects = [], g = { fillStyle: "", fillRect: (x, y, w, h) => rects.push([x, y, w, h, g.fillStyle]) }; fn(g); return rects; };
    const inside = (rs, m) => rs.length > 6 && rs.every(([x, y, w, h]) => x >= 10 - m && y >= 20 - m && x + w <= 100 + m && y + h <= 60 + m && w > 0 && h > 0);
    check(inside(draw((g) => skin.box(g, 10, 20, 90, 40, H.panel, H.border)), 2), `${region}: a gauge stays within 2 px of its place`);
    const keys = ["off", "armed", "lit"].map((state) => draw((g) => skin.button(g, { x: 10, y: 20, w: 90, h: 40 }, "GO", state)));
    check(keys.every((q) => inside(q, 3)), `${region}: a key stays within 3 px of its place`);
    check(new Set(keys.map((q) => JSON.stringify(q))).size === 3, `${region}: a key that is off, on or lit is drawn three ways`);
    for (const [what, a, b] of [["a key", skin.letters, H.key], ["a key that is on", skin.letters, H.armed], ["a lit key", H.deep, H.amber], ["a gauge", H.ink, H.panel], ["a gauge's number", H.amber, H.panel], ["a red sign", "#ffffff", H.red]]) check(contrast(a, b) >= 4.5, `${region}: the letters on ${what} stand out ${contrast(a, b).toFixed(1)} to 1 (at least 4.5)`);
  }
  check(REGIONS.every((r) => DASHBOARDS[r.id]) && CAR_IDS.every((id) => sixteenSkin(CARS[id]) === (DASHBOARDS[CARS[id].region] ?? DASHBOARDS.america)) && new Set(CAR_IDS.map((id) => sixteenSkin(CARS[id]))).size === 3, "every car has its region's dashboard, and the three are in use");
  for (const size of [{ w: 412, h: 915 }, { w: 360, h: 640 }]) { const foot = Math.max(...iconRects(size).map((r) => r.y + r.h)); check(wordsFrom(size) >= foot + 2, `on ${size.w} by ${size.h} the throttle's words start at ${wordsFrom(size)}, under the road's icons, which end at ${foot}`); }
}

console.log("6. the wiring");
{
  const stage = src("../src/game/three/stage.js"), run = src("../src/game/HighwayRun.js"), game = src("../src/game/Game.jsx"), pass = src("../src/game/sixteen/pass.js"), mirror = src("../src/game/three/mirror.js");
  check(/if \(nr && raster && \(six !== sixteen \|\| pap !== paperOn\)\) \{ raster\.dispose\(\); raster = null; sprites\?\.dispose\(\); sprites = null;/.test(stage) && /raster = pap \? newPaper\(renderer\) : six \? newSixteen\(renderer\) : newRaster\(renderer\)/.test(stage), "the stage holds one of the three small-picture looks and lets the others go");
  check(/trails\.mesh\.visible = nr && raster\.ok && !six/.test(stage), "with no light trails");
  check(/if \((sixteen \|\| paper|paper \|\| sixteen|sixteen)\) raster = true;/.test(run) && /sixteen: sixOn/.test(run), "the run draws it as a small-picture look and tells the stage which");
  check(/\(six \|\| pap\) && raster\.ok \? \{ glass: raster\.glass \}/.test(stage) && /m\.glass/.test(mirror), "the rear-view mirror is drawn by the look");
  check(/const SIXTEEN_KEY = "yourturn\.sixteen"/.test(game) && /sixteen: useLow && sixteen && !raster/.test(game) && /writeJSON\(SIXTEEN_KEY, v\)/.test(game), "the choice is remembered, and Night Raster wins over it");
  check(/onShaderError = \(gl, program, vs, fs\) => \{ ok = false;/.test(pass) && /get ok\(\) \{ return ok; \}/.test(pass), "a device that cannot compile the pass draws the smooth look");
  check(!/ACES|dither\(/.test(pass), "no film curve and no dither in the pass");
}

console.log("7. the gauges");
{
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, seen = [];
  for (const [w, h] of [[360, 640], [375, 667], [393, 852], [412, 915], [480, 1040], [568, 320], [640, 360], [667, 375], [740, 360], [852, 393], [915, 412], [1040, 480]]) {
    const size = { w, h, mirror: true }, r = gaugesRect(size), flat = w > h; if (!r) { seen.push(`${w}x${h}`); continue; }
    const st = steerGaugeRect(size), th = throttleTrack(size), wheel = flat ? [{ kind: "the wheel bar", x: 22, y: h - 44, w: Math.min(180, w * 0.4) + 4, h: 34 }] : [];
    const others = [...signalRects(size), hornRect(size), ...shownLooks(size, true), lookToggleRect(), ...watchRects(size), ...[-7, 0, 7].map((a) => warnRect(size, a)), ...(st ? [st] : []), { kind: "the throttle", x: w - 64, y: th.top, w: 64, h: th.bottom - th.top }, ...wheel];
    const on = others.filter((o) => hit(r, o)).map((o) => o.kind);
    check(!on.length && r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, `${w} by ${h}: the gauges, ${r.w} by ${r.h} at ${r.x}, ${r.y}, are on the screen and clear of every button (${on.join(", ") || "all"})`);
    if (flat) check(r.y > h * 0.7, `  and at the foot, under the car (its wheels are at about ${Math.round(h * 0.73)}, the gauges from ${r.y})`);
  }
  check(seen.every((q) => +q.split("x")[0] < 660) && seen.length < 3, `only the smallest phones sideways have no room and keep the readout (${seen.join(", ") || "none"})`);
  check(CAR_IDS.every((id) => { const top = CARS[id].topKmh, e = speedEnd(top); return e % 20 === 0 && e > top && e < top * 1.1 + 20; }), "every car's speed ramp ends past its top, within a tenth and one mark");
  let up = true, last = -1; for (let v = 0; v <= 400; v += 5) { const f = speedAt(v, 200); if (f < last || f > 1) up = false; last = f; }
  check(up && speedAt(0, 200) === 0 && speedAt(999, 200) === 1, "the ramp rises with the speed and stops at its end");
  check(revsAt({ rpm: 6200, redline: 6200 }) < 1 && revsAt({ rpm: 6200, redline: 6200 }) > RED_FROM / REV_END, "the redline is inside the red, short of the ramp's end");
  check(speedFigure(101.6) === "102" && revsFigure(4149) === "4100" && revsFigure(-3) === "0", "the speed is read to the km/h, the revs to the hundred");
  check(barsLit(0, 18) === 0 && barsLit(0.001, 18) === 1 && barsLit(0.5, 18) === 9 && barsLit(1, 18) === 18, "the bars light from none to all");
  for (const [region, skin] of Object.entries(DASHBOARDS)) {
    const draw = (kmh, engine, r = { x: 16, y: 20, w: 168, h: 74 }) => { const q = []; skin.gauges({ fillStyle: "", fillRect(x, y, w, h) { q.push([x, y, w, h, this.fillStyle]); } }, r, { kmh, top: 200, engine }); return q; }, eng = (rpm, gear) => ({ rpm, gear, idle: 800, redline: 6200 });
    const all = [draw(0, eng(800, 1)), draw(200, eng(6200, 5)), draw(100, eng(3000, 3)), draw(100, null), draw(320, eng(6200, 6), { x: 16, y: 20, w: 120, h: 54 })], out = all.map((q, i) => q.filter(([x, y, w, h]) => !(x >= 14 && y >= 18 && x + w <= 16 + (i === 4 ? 120 : 168) + 2 && y + h <= 20 + (i === 4 ? 54 : 74) + 2 && w > 0 && h > 0)).length);
    check(out.every((n) => n === 0), `${region}: the gauges stay within 2 px of their place at rest, flat out, for the truck and at their smallest (${out.join(", ")} squares outside)`);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    check(!same(draw(100, eng(3000, 3)), draw(120, eng(3000, 3))) && !same(draw(100, eng(3000, 3)), draw(100, eng(4000, 3))) && !same(draw(100, eng(3000, 3)), draw(100, eng(3000, 4))), `${region}: the speed, the revs and the gear each change the picture`);
    /* the two halves: the revs' bars in the left one, the speed's in the right; and nothing drawn as a meter that measures nothing */
    const S = METERS[region], lit = (q, c) => q.filter((b) => b[4] === c && b[2] === S.wide), slow = draw(20, eng(5800, 3)), fast = draw(200, eng(1000, 3)), mid = 16 + 84;
    check(lit(slow, S.hot).length > 0 && [...lit(slow, S.hot)].every((b) => b[0] + b[2] <= mid) && lit(fast, S.hot).length === 0, `${region}: near the redline the left half's last bars light red (${lit(slow, S.hot).length})`);
    const left = (q) => lit(q, S.bar).filter((b) => b[0] < mid).length, right = (q) => lit(q, S.bar).filter((b) => b[0] >= mid).length;
    check(left(slow) > left(fast) && right(fast) > right(slow) && right(slow) > 0, `${region}: the left half follows the revs (${left(slow)} bars, then ${left(fast)}), the right one the speed (${right(slow)}, then ${right(fast)})`);
    check(contrast(S.figure, skin.H.panel) >= 4.5 && contrast(S.bar, skin.H.panel) >= 4.5 && contrast(S.hot, skin.H.panel) >= 3, `${region}: the figures, the bars and the red bars stand out from the glass`);
    { const q = draw(200, null); check(left(q) > 5 && right(q) > 5, `${region}: with no engine to show, the speed takes the whole width`); }
    check(Math.max(...all.map((q) => q.length)) < 700, `${region}: at most ${Math.max(...all.map((q) => q.length))} squares a frame (700)`);
  }
  const run = src("../src/game/HighwayRun.js"), audio = src("../src/game/audio.js");
  check(/engine: sound\?\.engine \?\? null, popS: CHAIN\.POP_S, \.\.\.heldNow/.test(run) && (audio.match(/engineStep\(/g) ?? []).length === 1, "the gauges read the engine that is heard: one gearbox, stepped once a frame");
  check(!/trim/.test(src("../src/game/sixteen/skin.js")) && /skin\.box\(ctx, r\.x, r\.y, r\.w, r\.h, skin\.H\.panel, skin\.H\.border\);/.test(run), "the steering gauge has nothing on it but the steering (Jay, 26 December: a strip under it would \"trick players into thinking there's something being measured there\")");
}

console.log("8. the sprites, the colours and the backdrop");
{
  const hex = (d, i) => `#${[0, 1, 2].map((j) => d[i + j].toString(16).padStart(2, "0")).join("")}`, at = (c, d) => { const [r, g, b] = rgb(c).map((v) => Math.round((v * 31) / 255)); return hex(d, (g * 1024 + b * 32 + r) * 4); };
  for (const k of ["day|summer|clear", "day|winter|snow", "dusk|fall|clear", "dusk|summer|rain", "night|summer|clear", "night|winter|clear", "night|summer|heavy"]) {
    const set = coloursOf(k), L = sixteenLook(k), d = lookup(set), used = new Set(); for (let i = 0; i < d.length; i += 4) used.add(hex(d, i)); const o = [L.asphalt, L.line, L.yellow, L.land, L.snow, "#ff4a4a"].map((c) => at(c, d));
    check(set.length <= 128 && used.size <= set.length, `${k}: a picture is made of ${set.length} colours (128)`);
    check(contrast(o[1], o[0]) >= 3.4 && contrast(o[2], o[0]) >= 2.7 && apart(o[0], o[3]) >= 38, `${k}: and in them the lane lines still stand out from the road (${contrast(o[1], o[0]).toFixed(1)}, ${contrast(o[2], o[0]).toFixed(1)}), and the road from the land (${apart(o[0], o[3]).toFixed(0)})`);
    check([L.asphalt, L.line, L.yellow, L.land].every((c, i) => apart(c, o[i]) <= 12) && apart(o[5], "#ff4a4a") <= 12, `${k}: each of them, and a lamp's red, comes out as it was`);
  }
  const { nw, nh } = internalSize(412, 915, 2, PICTURE.shortSide), W = skyWidth(nw, nh, 60), H = Math.max(8, Math.round(nh * RASTER.skyShare));
  for (const t of ["day|summer|clear", "dusk|winter|clear", "night|fall|rain"]) for (const q of SHEETS) {
    let out = 0, top = H, n = 0; const on = new Uint8Array(W), g = { fillStyle: "", fillRect(x, y, a, b) { n++; if (![x, y, a, b].every(Number.isInteger) || x < 0 || y < 0 || x + a > W || y + b > H || !/^#[0-9a-f]{6}$/i.test(this.fillStyle)) out++; top = Math.min(top, y); for (let i = x; i < x + a; i++) on[i] = 1; } };
    paintSheet(g, W, H, q.id, sixteenLook(t), t); const wide = on.reduce((a, b) => a + b, 0) / W;
    check(out === 0 && n > 40, `${t}, ${q.id}: painted in whole pixels, inside the sheet, in colours (${out} of ${n} not)`);
    check(!q.tall || (H - top) / H <= q.tall + 0.02, `${t}, ${q.id}: no taller than it sinks (${((H - top) / H).toFixed(2)} of ${q.tall})`); check(q.id === "clouds" || wide > 0.9, `${t}, ${q.id}: all the way round (${(100 * wide).toFixed(0)}%)`);
  }
  check(SHEETS.every((q, i) => !i || q.rate >= SHEETS[i - 1].rate) && SHEETS.find((q) => q.id === "hills").rate === 1, "the nearer a sheet, the faster it slides; the hills as the land does");
  { const c = standing("city"), p = risen({ a: "city", b: "forest", f: 1, here: { a: "city", b: "city", f: 0 } }), into = risen({ a: "city", b: "city", f: 1, here: { a: "forest", b: "forest", f: 0 } }); check(c[0] === 0 && c[2] === 0 && c[3] === 1 && p[0] === 0 && into[3] === 1 && into[2] === 0, "no mountain or wood behind the towers of a downtown, and one ahead has risen before the road is in it"); }
  for (const season of ["summer", "winter"]) TREE_KINDS.forEach((_, v) => { for (const k of [0, 12, 30]) {
    const h = treeSize(k), q = paintTree(v, h, season, `day|${season}|clear`), rows = []; for (let y = 0; y < q.h; y++) if (q.px.subarray(y * q.w, (y + 1) * q.w).some((c) => c)) rows.push(y); const n = q.px.reduce((a, c) => a + (c ? 1 : 0), 0);
    check(Math.abs(rows.length - h) <= Math.max(3, h * 0.13) && rows[0] <= 1 && n > 0.2 * q.w * q.h, `${season}, tree ${v}: asked for ${h} px, ${rows.length} tall, its foot on the ground, ${n} px of it`);
  } });
  const count = (q, c) => q.px.reduce((a, v) => a + (v === c ? 1 : 0), 0), WHITE = 0xffffffff;
  for (const words of ["SNOWDRIFT PEAK DRIVE", "HILLY FREIGHT CRUISE"]) {
    const a = paintSign({ lines: ["RIGHT 2 LANES", words], pay: 2.75 }, 0), ink = count(a, WHITE) - 2 * (a.w - 2 + a.h - 4), want = [...words.replaceAll(" ", "")].reduce((n, ch) => n + (GLYPHS[ch] ?? []).length, 0);
    check(ink > want * 0.95, `"${words}": every letter is on the board (${ink} white pixels, ${want} in its words)`);
  }
  check([0, 1, 2].every((k) => count(paintSign({ lines: ["RIGHT 2 LANES", "A B"], pay: 2.75 }, k), 0xff3cd2ff) >= 20), "what a road pays is on its board at three of its four sizes");
  check(JSON.stringify([...paintSign({ lines: ["DOWNTOWN   3.5 km"] }, 0).px]) === JSON.stringify([...paintSign({ lines: ["DOWNTOWN   3.5 KM"] }, 0).px]), "a distance keeps its unit: small letters are drawn as capitals");
  check(contrast("#ffffff", "#0b7a44") >= 4.5 && contrast("#ffd23c", "#0b7a44") >= 3.5, "white and amber stand out from the green");
  { let bad = 0, back = 0; for (let w = 2; w < 200; w += 0.25) { if (Math.abs(stepOf(w) - w) > Math.min(1.5, Math.max(0.5, w * 0.08)) + 1e-9) bad++; if (stepOf(w + 0.25) < stepOf(w)) back++; } check(bad === 0 && back === 0, `a vehicle is drawn within a pixel and a half of its width (${bad} not), never smaller as it comes nearer (${back})`); }
  { /* THE CAR ANSWERS THE THUMB (Jay, 27 December: "There's a dead zone"): `turns`, how far the car had really turned 0.3 s into a drag of so many px of the 110, at 130 km/h [M, the picture rig] */
    const turns = [[10, 0.11], [15, 0.17], [30, 0.69], [50, 2.18], [80, 4.65], [110, 7.59]], drawn = turns.map(([px, dev]) => poseOf(dev, px / 110)), steps = drawn.map((d) => Math.min(POSE.most, Math.round(d / POSE.az)));
    check(steps[0] >= 1 && steps.every((s, i) => i < 2 || s > steps[i - 1]), `a drag of 10 px shows, and every longer one shows more (steps ${steps})`);
    check(poseOf(0, 10 / 110) > 0.3 * POSE.az && poseOf(0, 0) === 0, "the wheel shows ahead of the turn, and a car that goes straight is drawn straight"); check([0.3, 1, 3, 8].every((d) => poseOf(-d, -0.4) === -poseOf(d, 0.4)), "left as right");
    check(turns.every(([, dev], i) => drawn[i] - dev < 13) && POSE.az * POSE.most <= 25, `and it is never drawn so far round that it looks wider than its gap (${(drawn.at(-1) - 7.59).toFixed(1)} degrees over at full lock)`);
    check(/steer: Math\.max\(-1, Math\.min\(1, ctl\.state\.steer/.test(src("../src/game/HighwayRun.js")) && /steer: low\.steer \?\? 0/.test(src("../src/game/three/stage.js")) && /poseOf\(dev, -steer\)/.test(src("../src/game/sixteen/sprites.js")), "the wheel reaches the picture"); }
  { const c = (h) => redness(new THREE.Color(h)), reds = ["#e01f1f", "#c8322b", "#ff2020"].map(c), rest = ["#ff8010", "#ffffff", "#7a30e0", "#ff8080", "#2060d0", "#78d89c", "#202020"].map(c); check(reds.every((v) => v === 1) && rest.every((v) => v === 0) && /D\.red\.value = redness\(paint\)/.test(src("../src/game/sixteen/photo.js")), `the tail lamps of a red car are drawn darker than its paint (${reds}), no other's are (${rest})`); }
  const stage = src("../src/game/three/stage.js"), sprites = src("../src/game/sixteen/sprites.js"), photo = src("../src/game/sixteen/photo.js"), pass = src("../src/game/sixteen/pass.js");
  check(/const flat = !!sprites && six && raster\.ok/.test(stage) && /const back = flat \? layFlat\(/.test(stage) && /back\?\.\(\);/.test(stage), "the 3D cars, trees and signs step aside for the main picture and come back for the mirror");
  check(PICTURE.flatMark > PICTURE.dull[0] && PICTURE.flatMark < PICTURE.dull[1] && PICTURE.treeMark > PICTURE.dull[0] && RASTER.spriteAlpha > PICTURE.dull[1] && /dull: PICTURE\.dull/.test(pass) && /tone > 0\.5\) \? 0\.9 : 1\.0/.test(photo) && /t\.a < 0\.95/.test(sprites), "only a lamp that is on glows, not white paint or a white board");
  { /* A VEHICLE BESIDE YOU KEEPS TO ITS LANE (Jay, 27 December: "the model appears to veer into you"): a flat picture is right at its middle only, so where it is still one, how far out can its near corner be? Its half length seen from
       `d` m off, a lane (3.7 m) to the side: the corner stands at 3.7 / (d - L / 2) of the picture, and the flat one puts it at 3.7 / d */
    const off = (L, d) => 3.7 / (d - L / 2) - 3.7 / d, from = (L) => NEAR_BY.of * L + NEAR_BY.and;
    for (const [what, L, W] of [["car", 4.5, 1.8], ["truck", 9, 2.55], ["bus", 12.2, 2.6]]) check(off(L, from(L)) * 160 < 0.5 * (W / from(L)) * 160 && from(L) > 7 + L / 2 + 3, `a ${what} is its own model from ${from(L).toFixed(0)} m in: before that its flat picture's near corner is out by less than half its width`);
    const bits = (a) => Math.round(a * 255); check(bits(PICTURE.flatMark) - bits(PICTURE.nearMark) >= 2 && PICTURE.nearMark > (PICTURE.treeMark + RASTER.spriteAlpha) / 2 && PICTURE.nearMark > PICTURE.dull[0] && PICTURE.nearMark < PICTURE.dull[1], "its paint is told apart from the flat ones' in eight bits, takes the traffic's haze and does not glow");
    check(/if \(!mine && flat < NEAR_BY\.of \* L \+ NEAR_BY\.and/.test(sprites) && /if \(near \|\| \(!lamp && !sprite && !ground\)\)/.test(pass), "the model stands in there for all but your own car, with its line round it");
    check([...sprites.matchAll(/^ {4}const v = \(stood\[up\].*$/gm)].length === 1 && /^ {4}const v = \(stood\[up\][^/]*v\.of\.lit\.set\(tail, blink\); v\.of\.H = H;/m.test(sprites), "it has its lamps and its height"); }
  check(!/Math\.random|readPixels/.test(sprites + photo), "nothing is left to chance or read back from the GPU");
}

console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
