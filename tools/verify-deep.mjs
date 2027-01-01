/* THE DEEP LOOK (src/game/three/rich.js and its files; Jay, 1 January 2027: "Can you redo the a 'smooth 3d' option to be... not smooth? Add texture, depth and detail"): what can be held without a graphics chip.
   1. only the smooth look has it: the stage's one switch names the other looks; 2. the shade in a car's folds; 3. the picture is made smaller only where a phone is slow, and given back. */
import { readFileSync } from "node:fs";
import { PACE, newPace } from "../src/game/three/pace.js";
import { paintAll, RICH } from "../src/game/three/rich.js";
import { paintLeaves, LEAF } from "../src/game/three/leaves.js";
import { shadeBox, freshShades, NX, NY, NZ, SHADE, pack } from "../src/game/three/carshade.js";
let bad = 0; const ok = (c, t) => { console.log(`  ${c ? "ok  " : "FAIL"} ${t}`); if (!c) bad++; }, text = (f) => readFileSync(new URL(`../src/game/three/${f}`, import.meta.url), "utf8");

console.log("1. the smooth look's alone");
{ const s = text("stage.js");
  ok(/now = lean && !!low && !nr && !dc && fx\.deep/.test(s), "the stage switches it on for the smooth look only: not Night Raster, 16-bit or the dashcam");
  ok(/RICH\.uRich\.value = now \? 1 : 0/.test(s), "and off again for the rest: every shader it adds to asks uRich first");
  for (const f of ["wear.js", "facade.js", "fleet.js", "beams.js"]) ok(/uRich (>|<) 0\.5/.test(text(f)), `${f} asks`); }

console.log("2. the shade in a car's folds");
{ /* a slab 4 m by 2 m, 0.3 m over the road */
  const q = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], y = 0.3, z = 1.3, tris = [...q([-2, y, -1], [2, y, -1], [2, y, 1], [-2, y, 1]), ...q([-2, z, -1], [2, z, -1], [2, z, 1], [-2, z, 1]), ...q([-2, y, -1], [2, y, -1], [2, z, -1], [-2, z, -1]), ...q([-2, y, 1], [2, y, 1], [2, z, 1], [-2, z, 1])];
  const b = shadeBox(tris), D = SHADE.tShade.value.image.data, at = (x, yy, zz) => { const i = Math.floor((x - b.min[0]) * b.inv[0] * NX), j = Math.floor((yy - b.min[1]) * b.inv[1] * NY), k = Math.floor((zz - b.min[2]) * b.inv[2] * NZ); return D[((b.slot * NZ + k) * NY + j) * NX * 2 + i * 2 + 1]; };
  ok(b.slot === 0 && b.inv.every((v) => v > 0), "a kind gets a box of its own"); ok(at(0, 0.15, 0) > 2 * at(0, 1.6, 0), `it is closer under the car than over it (${at(0, 0.15, 0)} and ${at(0, 1.6, 0)})`);
  ok(shadeBox(tris).slot === 1 && shadeBox(tris, true).slot >= 42, "the next kind the next box, and a wreck one of those that take turns"); ok(pack(1, 1, 1) === 0xffffff && pack(0, 0, 0) === 0, "where the glass is fits one number"); }

console.log("3. as quick as the phone allows");
{ const run = (ms, secs, at = 2) => { let r = at, sets = 0; const R = { getPixelRatio: () => r, setPixelRatio: (v) => { r = v; sets++; } }, P = newPace(R); let t = 0; for (; t < secs * 1000; t += ms) P.step(true, t); const on = r; P.step(false, t); return { on, off: r, sets, back: (P.step(true, t + 5), r) }; };
  const fast = run(10, 30), fair = run(1000 / 60, 30), slow = run(40, 30), low = run(40, 30, 1);
  ok(fast.on === 2 && fair.on === 2 && fair.sets === 0, "a phone that keeps up (100 or 60 pictures a second) keeps every pixel");
  ok(Math.abs(slow.on - PACE.LEAST) < 1e-9, `one that does not (25 a second) comes down to ${PACE.LEAST} a point and no lower`); ok(slow.off === 2, "another look has them all back"); ok(slow.back === slow.on, "and coming back to this one goes on from there"); ok(low.on === 1, "a screen with fewer than that is left alone"); }

{ const keep = {}, go = () => { let r = 2; const P = newPace({ getPixelRatio: () => r, setPixelRatio: (v) => { r = v; } }, keep); for (let t = 0; t < 4500; t += 40) P.step(true, t); return r; }, one = go(), two = go(); ok(one < 2 && two <= one, `the next run starts from what the last one came down to (${one.toFixed(2)}, then ${two.toFixed(2)})`); }

console.log("4. the next run");
{ let n = 0; const fake = () => ({ getRenderTarget: () => null, setRenderTarget() {}, render() { n++; }, clear() {}, getClearAlpha: () => 1, getClearColor() {}, setClearColor() {}, shadowMap: {}, autoClear: true }), A = fake(), B = fake(), all = (r) => { paintAll(r); paintLeaves(r); return [RICH.tAsph.value, RICH.tLand.value, RICH.tGrit.value, LEAF.tSpray.value, LEAF.tTree.value]; };
  const a = all(A), drawn = n, again = all(A); ok(a.every(Boolean) && again.every((t, i) => t === a[i]) && n === drawn, "its pictures are painted once a run"); const b = all(B); ok(b.every((t, i) => t && t !== a[i]), "and all of them again for the next, whose renderer knows nothing of the last one's");
  const tri = [-1, 0.3, -1, 1, 0.3, -1, 1, 1, 1]; for (let i = 0; i < 60; i++) shadeBox(tri); ok(shadeBox(tri) === null, "the boxes for cars' shade can run out"); freshShades(); ok(shadeBox(tri).slot === 0, "and the next run has them all again"); }

{ const src = readFileSync(new URL("../src/game/three/stage.js", import.meta.url), "utf8"); ok(/if \(!now\) RICH\.uRich\.value = RICH\.uCloud\.value = 0/.test(src) && /dispose\(\) \{ RICH\.uRich\.value = RICH\.uCloud\.value = 0/.test(src), "a run in another look turns the deep look's switch off, whatever the last run left it at"); }

console.log(bad ? `${bad} FAILED` : "ALL PASSED"); process.exit(bad ? 1 : 0);
