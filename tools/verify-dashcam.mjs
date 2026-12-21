/* =====================================================================
   THE DASHCAM (src/game/dashcam.js, three/dashpost.js; Jay, 20 December: "a render mode where it looks like a dashcam footage"). Headless, no WebGL: what can be held without a GPU is held here; how it LOOKS is for Jay's phone.
     1. THE CAMERA: on the windshield, inside the car's body (and the truck's cab), so the player's own car is not drawn; the rear view is still inside; the watch's camera rising out is not.
     2. THE LENS: a phone held upright gets the widest picture the height allows, wider across than the low camera's; a wide screen gets DASH.hFov across.
     3. THE HAZE: through the dashcam's lens it starts and ends at the same places on the road as through the low camera's, for every car and the truck, in every weather.
     4. THE BULGE: the middle stays put, the corners stay at the corners, every point is drawn from inside the scene, farther out is drawn from farther out, and the middle is magnified; the shader does the same sum.
     5. THE DASHBOARD: its edge is highest in the middle, the same sum in the shader.
     6. THE STAMP: the date and the time from the device's clock, the speed in three digits, the REC dot blinking.
     7. THE LOOK BUTTON: three presses walk Night Raster, smooth 3D, Dashcam and back; Night Raster wins over a stored dashcam.
     8. THE WIRING (source text): the run asks for the dashcam only with the low camera and not Night Raster; the stage draws its pass only where it compiled; the camera takes the car's own heading until the watch; the player's car is left out only while the camera is inside it.
   Usage: node tools/verify-dashcam.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { DASH, DASH_CAM, DASH_RIG, dashFov, dashBand, dashLensFor, insideBody, shakeAt, bend, dashEdge, stampLines, recOn, lookOf, nextLook, LOOK_LABEL } from "../src/game/dashcam.js";
import { LOW_CAM, lowCamFor, fogFor, lowPitch, hazeFor } from "../src/game/lowcam.js";
import { watchLens } from "../src/game/watch.js";
import { glanceLens, YAW } from "../src/game/glance.js";
import { CHOICE_IDS, RIG_ID } from "../src/game/cars.js";

let fails = 0, passes = 0;
const check = (ok, what) => { if (ok) passes++; else { fails++; console.log("  FAIL", what); } };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const across = (vFov, w, h) => (2 * Math.atan(Math.tan((vFov * Math.PI) / 360) * (w / h)) * 180) / Math.PI;

console.log("1. the camera");
{
  const car = CHOICE_IDS.find((id) => id !== RIG_ID), lens = dashLensFor(car, 412, 915), rig = dashLensFor(RIG_ID, 412, 915);
  check(insideBody(car, lens), "the car's dashcam stands inside the car, so the car is not drawn");
  check(insideBody(RIG_ID, rig), "the truck's stands inside its cab");
  check(!insideBody(car, LOW_CAM) && !insideBody(RIG_ID, lowCamFor(RIG_ID)), "the low camera's place behind the car is outside it (the case the rule tells apart)");
  check(insideBody(car, glanceLens(lens, lens.back)) && YAW.back === 180, "looking back, the camera stands where it did, turned round: still inside");
  const out = watchLens(lens, 5);
  check(!insideBody(car, out) && out.up > lens.up && out.back > lens.back, `five seconds into the watch the camera has risen out (up ${out.up.toFixed(1)} m, back ${out.back.toFixed(1)} m), so the wreck is drawn`);
  check(lens.back < 0 && lens.back > -2.25 && lens.up > 0.9 && lens.up < 1.5, "the car's camera is ahead of the car's centre and at about a driver's eye");
  check(DASH_RIG.back < 0 && DASH_RIG.back > -3.25, "the truck's is ahead of the cab's centre and behind its nose");
  let worst = 0; for (let t = 0; t < 10; t += 0.013) worst = Math.max(worst, Math.abs(shakeAt(t, 40)), Math.abs(shakeAt(t, 400)));
  check(worst <= DASH.shake * 2 + 1e-12 && shakeAt(1.3, 0) === 0, `the shake is at most ${(DASH.shake * 2 * 100).toFixed(1)} cm, and none standing still (worst ${(worst * 100).toFixed(2)} cm)`);
}

console.log("2. the lens");
{
  const phone = dashFov(412, 915), wide = dashFov(1920, 1080);
  console.log(`  412 x 915: ${phone.toFixed(1)} deg up and down, ${across(phone, 412, 915).toFixed(1)} across (low camera: ${across(LOW_CAM.fov, 412, 915).toFixed(1)}); 1920 x 1080: ${wide.toFixed(1)} up and down, ${across(wide, 1920, 1080).toFixed(1)} across`);
  check(phone === DASH.vFovMax, "a phone held upright gets the most the height allows");
  check(across(phone, 412, 915) >= 1.8 * across(LOW_CAM.fov, 412, 915), "and at least 1.8 times the low camera's view across");
  check(Math.abs(across(wide, 1920, 1080) - DASH.hFov) < 1e-9, `a wide screen gets ${DASH.hFov} degrees across`);
  check(dashLensFor(RIG_ID, 400, 800).fov === dashFov(400, 800), "the truck's lens is as wide");
}

console.log("2b. upright, a band");
{
  const b = dashBand(412, 915), lens = dashLensFor(CHOICE_IDS[0], 412, b.h);
  console.log(`  412 x 915: a band ${b.h} px high from ${b.y} px, ${across(lens.fov, 412, b.h).toFixed(1)} deg across`);
  check(Math.abs(412 / b.h - DASH.band) < 0.01 && Math.abs(b.y + b.h / 2 - 915 / 2) <= 1, "upright the picture is a 16:9 band across the middle");
  check(Math.abs(across(lens.fov, 412, b.h) - DASH.hFov) < 1e-9, `and in it the lens covers the full ${DASH.hFov} degrees across, as in landscape`);
  check(dashBand(1920, 1080) === null && dashBand(800, 800) === null, "landscape and square screens have no band: the picture fills them");
  check(dashBand(400, 401).h === 225 && dashBand(400, 401).y === 88, "a screen just taller than wide gets the same band, centred");
  const run = src("../src/game/HighwayRun.js"), stage = src("../src/game/three/stage.js"), post = src("../src/game/three/dashpost.js");
  check(/const lensOf = \(size\) => \(dashOn \? dashLensFor\(hs0\.car, size\.w, bandOf\(size\)\?\.h \?\? size\.h\)/.test(run), "the run's lens takes the band's shape");
  check(/size: dc && low\.band \? \{ w, h: low\.band\.h \} : size/.test(stage) && /band: low\.band \?\? null/.test(stage), "the stage's camera takes the band's shape and the pass is told the band");
  check(post.includes("U.bandLo.value = band ? 1 - (band.y + band.h) / h : 0; U.bandHi.value = band ? 1 - band.y / h : 1;") && post.includes("if (vUv.y < bandLo || vUv.y > bandHi)") && post.includes("U.aspect.value = w / ph;"), "the pass draws black outside the band and its sums in the band's own shape (source text)");
}

console.log("3. the haze");
{
  const road = (depth, cam) => { const p = lowPitch(cam); return (depth - cam.up * Math.sin(p)) / Math.cos(p) - cam.back; };   // the ground's distance ahead of the car at this depth (lowcam.js fogDepth, turned round)
  let worst = 0, n = 0;
  for (const id of CHOICE_IDS) for (const wx of [null, "rain", "snow", "fog"]) {
    const h = hazeFor(id, wx), d = fogFor(id, dashLensFor(id, 412, 915), wx), l = fogFor(id, lowCamFor(id), wx);
    worst = Math.max(worst, Math.abs(road(d.near, dashLensFor(id, 1, 1)) - h.start), Math.abs(road(d.far, dashLensFor(id, 1, 1)) - h.end), Math.abs(road(l.near, lowCamFor(id)) - h.start));
    n++;
  }
  check(n > 40 && worst < 1e-9, `through either lens the haze starts and ends where hazeFor puts it on the road (${n} cars and weathers, worst ${worst.toExponential(1)} m)`);
  const g = fogFor(CHOICE_IDS[0], dashLensFor(CHOICE_IDS[0], 1, 1)), w = fogFor(CHOICE_IDS[0], LOW_CAM);
  check(g.near < w.near, "the dashcam stands nearer the haze than the low camera does, so the same haze is nearer to it (the case arose)");
}

console.log("4. the bulge");
{
  const near = (a, b) => Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(a[1] - b[1]) < 1e-12;
  let ok = true, inside = true, mono = true;
  for (const aspect of [412 / 915, 1, 16 / 9]) {
    if (!near(bend(0.5, 0.5, aspect), [0.5, 0.5])) ok = false;
    for (const c of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!near(bend(c[0], c[1], aspect), c)) ok = false;
    for (let x = 0; x <= 1; x += 0.05) for (let y = 0; y <= 1; y += 0.05) { const [u, v] = bend(x, y, aspect); if (u < -1e-12 || u > 1 + 1e-12 || v < -1e-12 || v > 1 + 1e-12) inside = false; }
    let last = -1; for (let s = 0; s <= 1.0001; s += 0.01) { const [u, v] = bend(0.5 + 0.5 * s, 0.5 + 0.5 * s, aspect), r = Math.hypot(u - 0.5, v - 0.5); if (r < last) mono = false; last = r; }
  }
  check(ok, "the middle and the four corners stay where they are, on every screen's shape");
  check(inside, "every point is drawn from inside the scene");
  check(mono, "farther out is drawn from farther out");
  const step = bend(0.51, 0.5, 412 / 915)[0] - 0.5;
  check(step < 0.01 * 0.95, `the middle is magnified (a step of 1% is drawn from ${(step * 100).toFixed(2)}%)`);
  const post = src("../src/game/three/dashpost.js");
  check(post.includes("c *= (1.0 + k * dot(c, c)) / (1.0 + k * rm2);") && post.includes("float rm2 = 0.25 * (aspect * aspect + 1.0);") && post.includes("vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);"), "the shader does the same sum (source text)");
  check(/import \{ TONE, VERT \} from "\.\.\/nightraster\/post\.js";/.test(post) && /\$\{TONE\}/.test(post) && !/vec3 aces\(/.test(post), "the shader turns the scene's colour into the screen's with Night Raster's own functions, not a copy");
}

console.log("5. the dashboard");
{
  check(dashEdge(0.5) === DASH.dash + DASH.dashRise && dashEdge(0) === DASH.dash && dashEdge(1) === DASH.dash && dashEdge(0.25) > DASH.dash && dashEdge(0.25) < dashEdge(0.5), "its edge is highest in the middle and lowest at the sides");
  check(dashEdge(0.5) < 0.15, "it takes less than 15% of the screen's height");
  check(src("../src/game/three/dashpost.js").includes("float ex = 2.0 * b.x - 1.0;") && src("../src/game/three/dashpost.js").includes("float edge = dash + dashRise * (1.0 - ex * ex);"), "the shader does the same sum (source text)");
}

console.log("6. the stamp");
{
  const [a, b] = stampLines(new Date(2026, 11, 20, 18, 4, 7), 87.4);
  check(a === "2026/12/20 18:04:07" && b === "087 KM/H", `the date and time, two digits a part, and the speed in three digits ("${a}", "${b}")`);
  check(stampLines(new Date(2026, 0, 2, 3, 4, 5), 0)[1] === "000 KM/H" && stampLines(new Date(), -5)[1] === "000 KM/H" && stampLines(new Date(), 1234)[1] === "999 KM/H", "a stop reads 000, and the speed never runs past three digits");
  check(recOn(100) && !recOn(700) && recOn(1100), "the REC dot blinks once a second");
}

console.log("7. the look button");
{
  let s = { raster: true, dash: false }; const seen = [];
  for (let i = 0; i < 3; i++) { s = nextLook(lookOf(s.raster, s.dash)); seen.push(lookOf(s.raster, s.dash)); }
  check(seen.join(",") === "smooth,dashcam,raster", `three presses walk smooth 3D, Dashcam and back to Night Raster (${seen.join(", ")})`);
  check(lookOf(true, true) === "raster", "Night Raster wins over a stored dashcam");
  check(Object.keys(LOOK_LABEL).length === 3 && LOOK_LABEL.dashcam === "Dashcam", "each look has its label");
}

console.log("8. the wiring");
{
  const run = src("../src/game/HighwayRun.js"), stage = src("../src/game/three/stage.js"), game = src("../src/game/Game.jsx");
  check(/const dashOn = lowOn && !!dash && !nrOn;/.test(run), "the run draws it only with the low camera, and never with Night Raster");
  check(/dash: useLow && dash && !raster, looks:/.test(game), "the game asks for it only with the low camera and without Night Raster");
  check(/raster: nrOn, dash: dashOn, band: bandOf\(size\), lens: glanceLens\(lens0, gl8\.back\)/.test(run), "the stage is told, with the band");
  check(/const nr = !!\(low && low\.raster\), dc = !!\(low && low\.dash && !nr\);/.test(stage) && /else if \(dc && dash\.ok\) dash\.render\(scene, lowCamera,/.test(stage) && /else renderer\.render\(scene, low \? lowCamera : camera\)/.test(stage), "the stage draws the pass only for a low frame that asks, and as before where it did not compile");
  check(/mount = dashOn && watchAt == null \? \(\(\(\(p\.heading - \(UP_HEADING - chase\.rot\)\) % 360\) \+ 540\) % 360\) - 180 : 0;/.test(run) && /heading: UP_HEADING - chase\.rot \+ gl8\.yaw \+ free\.yaw \+ mount/.test(run), "the camera takes the car's own heading until the watch");
  check(/const allJ = dashOn && insideBody\(hs0\.car, lensNow\) \? allJ0\.filter\(\(a\) => !a\.player\) : allJ0;/.test(run) && /actors: allJ, t,/.test(run), "the player's car is left out only while the camera stands inside it");
  check(/const haze = lowOn \? \(dashOn \? fogFor\(hs0\.car, lensOf\(\{ w: 1, h: 1 \}\), wx, car\) : lowFog\(hs0\.car, wx, car\)\) : null;/.test(run), "the haze is measured through the lens that sees it");
  check(/readJSON\(DASHCAM_KEY, false\)/.test(game) && /writeJSON\(DASHCAM_KEY, v\)/.test(game) && /const DASHCAM_KEY = "yourturn\.dashcam";/.test(game), "the choice is kept through src/storage.js, off by default");
}

console.log(`\n${passes} ok, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
