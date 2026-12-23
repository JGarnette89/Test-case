/* =====================================================================
   THE REAR-VIEW MIRROR (src/game/mirror.js, src/game/three/mirror.js; Jay, 23 December: "a persistent rear view mirror at the top of the screen mimicking how it would be in reality"). What is held:
     1. THE STRIP: on four upright phones and seven sideways screens it is on the screen, centred, at least 44 px tall and 150 px wide, clear of the LOOK toggle and PAUSE; upright the score's lines are clear of
        it as they stand; sideways, with the mirror on, the score panel (at its widest) starts under it and the score's lines stack under that in the order they always do.
     2. THE VIEW: it looks back along the car's own heading, from behind the car's tail (past the truck's trailer for the truck) and above the road, at a point further back; with hills it stands over the land.
     3. THE RIGHT WAY ROUND, through a real three PerspectiveCamera aimed by three/mirror.js aimMirror and the flip of its texture: the main low camera sees a car in the lane to the left on the left of the screen (the
        frames agree); through the mirror's camera alone that car behind would show on the right, and after the flip it shows on the left of the glass, as in a car's mirror; the lane to the right the other way.
     4. THE SCREEN (source text): HighwayRun sets size.mirror from mirrorShown, hands the stage the strip and the view, and draws the frame; the stage aims it before the scenery and the fleet pick what to draw
        and counts its camera among their eyes, so what only the mirror sees is drawn; it draws it last, only where the renderer can; hudRows moves the
        sideways lines down with the mirror.
   SABOTAGE (23 December): the texture's flip taken out (repeat 1, offset 0): section 3's two mirror lines failed.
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
import { hudRows, sideways } from "../src/game/layout.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

console.log("1. THE STRIP");
const UP = [{ w: 360, h: 640 }, { w: 390, h: 844 }, { w: 412, h: 915 }, { w: 430, h: 932 }];
const SIDE = [{ w: 667, h: 320 }, { w: 740, h: 340 }, { w: 800, h: 360 }, { w: 844, h: 390 }, { w: 850, h: 295 }, { w: 915, h: 412 }, { w: 1024, h: 768 }];
for (const size of [...UP, ...SIDE]) {
  const r = mirrorRect(size);
  check(r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && Math.abs(r.x + r.w / 2 - size.w / 2) <= 1 && r.h >= 44 && r.w >= 150 && !overlap(r, lookToggleRect()) && !overlap(r, pauseRect(size)),
    `${size.w} x ${size.h}: the strip (${r.x}, ${r.y}, ${r.w} by ${r.h}) is on the screen, centred, clear of the LOOK toggle and PAUSE`);
  const R = hudRows({ ...size, mirror: true });
  if (sideways(size)) {
    const panel = { x: size.w / 2 - 150, y: R.top, w: 300, h: 44 };   // the score with its multiplier and wave sign [instrument: wider than any the game draws]
    check(!overlap(r, panel) && R.top >= r.y + r.h && R.top + 44 <= R.pop + 22 && R.pace >= R.top + 44 && R.gap >= R.pace + 22 && R.race >= R.gap + 24 && R.test === R.gap, `  sideways the score starts at ${R.top} px, under the mirror, and its lines stack under it`);
  } else {
    const gb = { x: R.gapX, y: R.gap, w: 216, h: 22 }, panel = { x: size.w / 2 - 150, y: R.top, w: 300, h: 44 };
    check(!overlap(r, gb) && !overlap(r, panel) && R.top === hudRows(size).top, "  upright the ghost's readout and the score stand as they are, clear of it");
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
  check(/size\.mirror = mirrorShown\(lowOn, watchAt != null\)/.test(run) && /mirror: size\.mirror \? \{ rect: mirrorRect\(size\), \.\.\.mirrorView\(/.test(run) && /if \(size\.mirror\) \{ const mr = mirrorRect\(size\);[^}]*roundRect\(mr\.x - 2, mr\.y - 2/.test(run), "HighwayRun sets size.mirror, hands the stage the strip and the view, and draws the frame round it");
  const aimAt = st.indexOf("if (mirrorOn) (mirror ??= newMirror(renderer)).aim(p.mirror);"), eyesAt = st.indexOf("...(mirrorOn ? [mirror.camera] : [])"), fleetAt = st.indexOf("actors.fleet?.begin(eyes"), sceneryAt = st.indexOf("scenery?.show(low ? eyes"), drawAt = st.indexOf("if (mirrorOn) mirror.render(scene,"), mainAt = st.indexOf("else renderer.render(scene, low ? lowCamera : camera);");
  check(/const mirrorOn = !!\(low && p\.mirror && canMirror\(renderer\)\);/.test(st) && aimAt > 0 && aimAt < eyesAt && eyesAt < sceneryAt && eyesAt < fleetAt && drawAt > mainAt, "the stage aims the mirror before the scenery and the fleet choose what to draw, counts its camera among their eyes (phone speed, 23 December), and draws it after the main picture, where the renderer can");
  check(!canMirror({ render() {} }) && /size\.mirror \? MIRROR_ROWS/.test(lay), "a stand-in renderer is passed over; hudRows takes the mirror's rows sideways");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
