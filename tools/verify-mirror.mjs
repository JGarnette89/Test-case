/* =====================================================================
   THE REAR-VIEW MIRROR (src/game/mirror.js, src/game/three/mirror.js; Jay, 23 December: "a persistent rear view mirror at the top of the screen mimicking how it would be in reality"). What is held:
     1. THE STRIP: on four upright phones and seven sideways screens it is on the screen, centred, at least 44 px tall and 120 px wide, clear of the LOOK toggle and PAUSE; upright the score's lines are clear of
        it as they stand, centred; sideways (Jay, 23 December: "Road totally blocked in landscape") the score's lines stand at the two sides, each at its widest clear of the mirror, the speed, every button and
        each other, and on phones 800 px wide or more none stands in the road's middle under the mirror.
     2. THE VIEW: it looks back along the car's own heading, from behind the car's tail (past the truck's trailer for the truck) and above the road, at a point further back; with hills it stands over the land.
     3. THE RIGHT WAY ROUND, through a real three PerspectiveCamera aimed by three/mirror.js aimMirror and the flip of its texture: the main low camera sees a car in the lane to the left on the left of the screen (the
        frames agree); through the mirror's camera alone that car behind would show on the right, and after the flip it shows on the left of the glass, as in a car's mirror; the lane to the right the other way.
     4. THE SCREEN (source text): HighwayRun sets size.mirror from mirrorShown, hands the stage the strip and the view, and draws the frame; the stage aims it before the scenery and the fleet pick what to draw
        and counts its camera among their eyes, so what only the mirror sees is drawn; it draws it last, only where the renderer can; hudRows moves the
        sideways lines down with the mirror.
   SABOTAGE (23 December): the texture's flip taken out (repeat 1, offset 0): section 3's two mirror lines failed.
   The score's block put back in the middle (hudSides scoreX at the centre): section 1's side lines failed on every sideways screen (on the mirror and in the road's middle).
   The smooth pill drawn at the centre again ((size.w - bw) / 2): section 4's panel line failed.
   The mirror's haze taken off the frame (no fog: hazeNow): section 4's frame line failed.
   Usage: node tools/verify-mirror.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/three/stage.js
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Vector3 } from "three";
import { MIRROR, RIG_MIRROR, mirrorShown, mirrorRect, mirrorView } from "../src/game/mirror.js";
import { newMirror, aimMirror, canMirror } from "../src/game/three/mirror.js";
import { newLowCamera, applyLowView } from "../src/game/three/view.js";
import { LOW_CAM } from "../src/game/lowcam.js";
import { lookToggleRect } from "../src/game/glance.js";
import { pauseRect } from "../src/game/pause.js";
import { hudRows, hudSides, sideways } from "../src/game/layout.js";
import { pixelWidth } from "../src/game/nightraster/pixelfont.js";
import { signalRects, hornRect } from "../src/game/signalbuttons.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE STRIP");
const UP = [{ w: 360, h: 640 }, { w: 390, h: 844 }, { w: 412, h: 915 }, { w: 430, h: 932 }];
const SIDE = [{ w: 667, h: 320 }, { w: 740, h: 340 }, { w: 800, h: 360 }, { w: 844, h: 390 }, { w: 850, h: 295 }, { w: 915, h: 412 }, { w: 1024, h: 768 }];
for (const size of [...UP, ...SIDE]) {
  const r = mirrorRect(size);
  check(r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && Math.abs(r.x + r.w / 2 - size.w / 2) <= 1 && r.h >= 44 && r.w >= 120 && !overlap(r, lookToggleRect()) && !overlap(r, pauseRect(size)),
    `${size.w} x ${size.h}: the strip (${r.x}, ${r.y}, ${r.w} by ${r.h}) is on the screen, centred, clear of the LOOK toggle and PAUSE`);
  const ms = { ...size, mirror: true }, R = hudRows(ms), S = hudSides(ms);
  if (sideways(size)) {
    /* THE LINES AT THE SIDES (Jay, 23 December: "Road totally blocked in landscape"), each at its widest, stated from nightraster/hud.js and HighwayRun with the pixel font's own widths: at the left the panel for
       "123,456", the wave sign "WAVE 12" under it, the multiplier "x3.5" to its right and the chain's word (130 px) under that; at the right the pace word "FLAT OUT x1.5", the ghost's readout "120 M BEHIND BEST"
       and the race line (230 px: "RAVEN +120 m · 3.2 km left" in 15 px bold and its 44 px), right-aligned. */
    const sw = Math.max(pixelWidth("123,456", 3), pixelWidth("99.9 KM", 1.5)) + 24, mw = pixelWidth("x3.5", 3) + 12, ww = pixelWidth("WAVE 12", 2) + 12, xr = S.scoreX + sw + 8 + mw;
    const lines = [
      { kind: "score", x: S.scoreX, y: R.top, w: sw, h: 44 }, { kind: "wave", x: S.scoreX, y: R.top + 48, w: ww, h: 22 }, { kind: "mult", x: xr - mw, y: R.top + 4, w: mw, h: 36 }, { kind: "pop", x: xr - 130, y: R.pop, w: 130, h: 22 },
      { kind: "pace", x: S.right - (pixelWidth("FLAT OUT x1.5", 2) + 12), y: R.pace, w: pixelWidth("FLAT OUT x1.5", 2) + 12, h: 22 }, { kind: "gap", x: S.right - (pixelWidth("120 M BEHIND BEST", 2) + 12), y: R.gap, w: pixelWidth("120 M BEHIND BEST", 2) + 12, h: 22 },
      { kind: "race", x: S.right - 230, y: R.race, w: 230, h: 26 },
    ];
    const buttons = [lookToggleRect(), pauseRect(size), r, { kind: "speed", x: 4, y: 53, w: 120, h: 24 }, ...signalRects(size), hornRect(size), { kind: "throttle", x: size.w - 64, y: 0, w: 64, h: size.h }];
    const hits = lines.flatMap((l) => buttons.filter((b) => overlap(l, b)).map((b) => `${l.kind} on ${b.kind}`)), apart = lines.filter((a, i) => lines.some((b, j) => j > i && overlap(a, b)));
    check(S && hits.length === 0 && apart.length === 0 && R.pop >= R.top + 40, `  sideways the score's lines stand at the two sides, clear of the mirror, the speed, every button and each other${hits.length ? `: ${hits.join(", ")}` : ""}`);
    const road = { x: size.w / 2 - 90, y: r.y + r.h, w: 180, h: size.h - r.y - r.h };   // the road's middle: 180 px across under the mirror, to the foot
    const onRoad = lines.filter((l) => overlap(l, road)).map((l) => l.kind);
    if (size.w >= 800) check(onRoad.length === 0, `  on a phone 800 px wide or more, no line stands in the road's middle under the mirror${onRoad.length ? `: ${onRoad.join(", ")}` : ""}`);
    else console.log(`        ${size.w} px wide: lines in the road's middle: ${onRoad.join(", ") || "none"} (not held below 800 px)`);
  } else {
    const gb = { x: R.gapX, y: R.gap, w: 216, h: 22 }, panel = { x: size.w / 2 - 150, y: R.top, w: 300, h: 44 };
    check(S === null && !overlap(r, gb) && !overlap(r, panel) && R.top === hudRows(size).top, "  upright the ghost's readout and the score stand as they are, centred, clear of it");
  }
}
check(mirrorShown(true, false) && !mirrorShown(true, true) && !mirrorShown(false, false), "shown with the low camera, before the watch only");

console.log("2. THE VIEW");
{
  const pose = { x: 100, y: 50, z: 2, heading: 30 }, v = mirrorView(pose), a = (30 * Math.PI) / 180, f = { x: Math.cos(a), y: Math.sin(a) };
  const along = (q) => (q.x - pose.x) * f.x + (q.y - pose.y) * f.y, across = (q) => -(q.x - pose.x) * f.y + (q.y - pose.y) * f.x;
  check(Math.abs(along(v.from) + MIRROR.back) < 1e-9 && Math.abs(across(v.from)) < 1e-9 && Math.abs(v.from.z - (2 + MIRROR.up)) < 1e-9, `the camera stands ${MIRROR.back} m behind the car's middle on its line, ${MIRROR.up} m up`);
  check(Math.abs(along(v.to) + MIRROR.back + MIRROR.look) < 1e-9 && Math.abs(across(v.to)) < 1e-9, `and looks back along the car's own heading, ${MIRROR.look} m further`);
  const t = mirrorView(pose, null, true);
  check(Math.abs(along(t.from) + RIG_MIRROR.back) < 1e-9 && RIG_MIRROR.back > 1.75 + 16.2 - 1.0, `the truck's stands ${RIG_MIRROR.back} m back, past its trailer's tail (16.95 m)`);
  const hill = mirrorView(pose, () => 9);
  check(hill.from.z === 9 + MIRROR.up && hill.to.z === 9 + MIRROR.aim, "with hills it stands over the land and looks at the land's height");
}

console.log("3. THE RIGHT WAY ROUND");
{
  const rect = { w: 240, h: 44 }, pose = { x: 0, y: 0, z: 0, heading: 0 }, a = 0, f = { x: Math.cos(a), y: Math.sin(a) }, left = { x: Math.sin(a), y: -Math.cos(a) };   // left: the heading turned 90 degrees anticlockwise in plan (headings run clockwise, sim/player.js)
  const at = (along, side) => ({ x: pose.x + f.x * along + left.x * side, y: pose.y + f.y * along + left.y * side, z: 1 });
  const ndcX = (cam, q) => new Vector3(q.x, q.z, q.y).project(cam).x;
  const front = applyLowView(newLowCamera(), { car: pose, heading: pose.heading, size: { w: 390, h: 844 }, lens: LOW_CAM });
  check(ndcX(front, at(30, 3.7)) < 0 && ndcX(front, at(30, -3.7)) > 0, "the low camera ahead sees a car in the lane to the left on the left of the screen (the frames agree)");
  const cam = aimMirror(new PerspectiveCamera(), mirrorView(pose), rect), tex = newMirror({}).texture;
  const shown = (q) => { const u = (ndcX(cam, q) + 1) / 2; return u * tex.repeat.x + tex.offset.x; };   // where on the glass, 0 left to 1 right, after the flip
  const lb = at(-30, 3.7), rb = at(-30, -3.7);
  check((ndcX(cam, lb) + 1) / 2 > 0.5, "through the mirror's camera alone a car behind in the lane to the left would show on the right");
  check(shown(lb) < 0.5 && shown(lb) > 0, `after the flip it shows on the left of the glass (${shown(lb).toFixed(2)}), as in a car's mirror`);
  check(shown(rb) > 0.5 && shown(rb) < 1, `and a car behind in the lane to the right on the right (${shown(rb).toFixed(2)})`);
}

console.log("4. THE SCREEN (source text)");
{
  const run = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), st = readFileSync(new URL("../src/game/three/stage.js", import.meta.url), "utf8"), lay = readFileSync(new URL("../src/game/layout.js", import.meta.url), "utf8");
  check(/size\.mirror = mirrorShown\(lowOn, watchAt != null\)/.test(run) && /mirror: size\.mirror \? \{ rect: mirrorRect\(size\), fog: \{ near: hazeNow\.near, far: hazeNow\.far \}, \.\.\.mirrorView\(/.test(run) && /mirror\.render\(scene, \{ \.\.\.p\.mirror, \.\.\.\(\(six \|\| pap\) && raster\.ok \? \{ glass: raster\.glass \} : \{\}\), fog: p\.mirror\.fog \?\? /.test(st) && /if \(size\.mirror\) \{ const mr = mirrorRect\(size\);[^}]*roundRect\(mr\.x - 2, mr\.y - 2/.test(run), "HighwayRun sets size.mirror, hands the stage the strip and the view, and draws the frame round it");
  const aimAt = st.indexOf("if (mirrorOn) (mirror ??= newMirror(renderer)).aim(p.mirror); else mirror?.stale();"), eyesAt = st.indexOf("...(redraw ? [mirror.camera] : [])"), fleetAt = st.indexOf("actors.fleet?.begin(eyes"), sceneryAt = st.indexOf("scenery?.show(low ? eyes"), drawAt = st.indexOf("mirror.render(scene,"), mainAt = st.indexOf("else renderer.render(scene, low ? lowCamera : camera);");
  check(/const mirrorOn = !!\(low && p\.mirror && canMirror\(renderer\)\);/.test(st) && aimAt > 0 && aimAt < eyesAt && eyesAt < sceneryAt && eyesAt < fleetAt && drawAt > mainAt, "the stage aims the mirror before the scenery and the fleet choose what to draw, counts its camera among their eyes (phone speed, 23 December), and draws it after the main picture, where the renderer can");
  {   /* EVERY OTHER FRAME (MIRROR.every): its own picture is drawn again every second frame, and at once where the strip changes or the mirror was away; laid on the screen every frame */
    const drawn = [], size = { w: 390, h: 844 }, rect = mirrorRect(size), R = { shadowMap: {}, autoClear: true, getPixelRatio: () => 2, getRenderTarget: () => null, setRenderTarget(t) { this.t = t; }, setScissor() {}, setScissorTest() {}, setViewport() {}, render(sc, c) { drawn.push(this.t ? `glass ${sc.fog.far.toFixed(0)}` : "strip"); } };
    const m = newMirror(R), scene = { fog: { near: 200, far: 900 } }, view = { rect, ...mirrorView({ x: 0, y: 0, z: 0, heading: 0 }) }, frame = (r = rect) => { const v = { ...view, rect: r }; m.aim(v); m.render(scene, v, size, m.due(v)); };
    for (let i = 0; i < 6; i++) frame();
    const six = drawn.splice(0).join(" "); frame(); frame({ ...rect, w: rect.w - 10 }); const turned = drawn.splice(0).filter((d) => d !== "strip").length; m.stale(); frame(); const back = drawn.filter((d) => d !== "strip").length;
    check(MIRROR.every === 2 && six === Array(3).fill(`glass ${(MIRROR.far * 0.96).toFixed(0)} strip strip`).join(" ") && turned === 2 && back === 1 && scene.fog.near === 200 && scene.fog.far === 900 && R.autoClear === true, `its picture is drawn every other frame and laid on the screen every one, in a haze that closes in before its far plane (${MIRROR.far} m), and the main picture's haze is put back`);
  }
  check(!canMirror({ render() {} }) && /size\.mirror \? MIRROR_ROWS/.test(lay), "a stand-in renderer is passed over; hudRows takes the mirror's rows sideways");
  /* GitHub's sideways picture, 23 December: the smooth look's score text moved to the left but its dark pill stayed in the middle under the mirror. Each look's panel is drawn where its own text is. */
  const hudNR = readFileSync(new URL("../src/game/nightraster/hud.js", import.meta.url), "utf8");
  check(/ctx\.roundRect\(left, T \+ 4, bw, 34, 17\)/.test(run) && /fillText\(pts, pcx, T \+ 17\)/.test(run) && /pcx = left \+ bw \/ 2/.test(run) && /box\(ctx, sx, top, sw, 44/.test(hudNR) && /cx = sx \+ sw \/ 2/.test(hudNR),
    "the score's panel is drawn where its text is, in both looks (sideways with the mirror, both at the left)");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
