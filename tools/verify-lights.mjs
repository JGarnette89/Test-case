/* =====================================================================
   LIGHT ON THINGS (Jay, 26 December 2026: "Build the first three"): lamps on a wet road (three/wetlights.js), the glow round bright lights (three/bloom.js), the sky in paint and glass (three/gloss.js). No GPU: how it looks was judged
   from drawn pictures, main's beside the branch's, and is not held here. What is held:
     1. THE STRIPS: a tail lamp ahead of the eye has one and a head lamp turned away has none, behind the eye the other way round; none on a dry road, none past REACH, never more than MOST; each lies on the road, up a hill too; a street
        lamp's is told where the pavement ends, on either side of the road, and one that never reaches it is left out.
     2. THE SKY: brighter overhead by day than by night, greyed by the weather, put out in a tunnel; the lamps in the paint are the nearest ones, and none by day.
     3. THE SHADERS: every piece written into three's own shaders finds its place in the pinned three's (a replace that misses is silent): the fleet's, a garage material's, the pavement's, the far pavement's.
     4. THE GLOW: none by day, most at night; the two alphas it goes by are no other mark of Night Raster's, and a car's own panels write theirs in the fleet's shader; what is added onto the picture leaves the alpha alone.
     5. A check's stand-in renderer, and the camera overhead, have none of it.
   SABOTAGE (26 December): a lamp's facing left out of wetlights.js add: section 1's two facing lines failed. gloss.js's anchor misspelt: section 3's fleet and garage lines failed. ADD_LIGHT's alpha source set to one: section 4's failed.
   Run: node tools/verify-lights.mjs
   ===================================================================== */
// check-input: ../src/game/three/stage.js
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { newWetLights, REACH, MOST } from "../src/game/three/wetlights.js";
import { U, SKIES, setSky, setLamps, shine, wetPavement, LAMPS_NEAR } from "../src/game/three/gloss.js";
import { BLOOM, MATTE, GROUND } from "../src/game/three/bloom.js";
import { newFleet } from "../src/game/three/fleet.js";
import { quiet, ADD_LIGHT } from "../src/game/three/kit.js";
import { RASTER } from "../src/game/nightraster/palette.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };

console.log("1. the strips on a wet road");
{
  const scene = new THREE.Scene(), W = newWetLights(scene), eye = new THREE.Vector3(0, 3, 0), flat = () => 0, fade = { near: 100, far: 300 }, one = (...a) => { W.begin(1, eye, flat, fade, 0); const r = W.add(...a); W.end(); return r; };
  /* travel is along +x: a car ahead at x 30, its tail lamp faces back (-1, 0), its head lamp forward (1, 0) */
  check(one("tail", 30, 0.7, 1, -1, 0), "a tail lamp 30 m ahead shines on the road toward the eye");
  check(!one("head", 34, 0.7, 1, 1, 0), "that car's head lamp, turned away, does not");
  check(one("head", -30, 0.7, 1, 1, 0) && !one("tail", -34, 0.7, 1, -1, 0), "a car behind: its head lamp does, its tail lamp does not");
  check(!one("tail", REACH + 5, 0.7, 0, -1, 0) && one("tail", REACH - 5, 0.7, 0, -1, 0), `none past ${REACH} m`);
  W.begin(0, eye, flat, fade, 0); const dry = W.add("tail", 30, 0.7, 1, -1, 0); W.end();
  check(!dry && !W.open && !W.mesh.visible, "none on a dry road");
  W.begin(1, eye, flat, fade, 0); for (let i = 0; i < MOST + 40; i++) W.add("tail", 20 + (i % 90), 0.7, 0, -1, 0); W.end();
  check(W.count === MOST && W.mesh.geometry.instanceCount === MOST, `never more than ${MOST}`);
  const hill = (x) => x * 0.05 + x * x * 0.0002; W.begin(1, new THREE.Vector3(0, 3, 0), hill, fade, 0); W.add("tail", 60, hill(60) + 0.7, 0, -1, 0); W.end();
  const G = [...W.mesh.geometry.attributes.aG.array.slice(0, 4)], B = W.mesh.geometry.attributes.aE.array[2], T = G[3] + B, at = (t) => G[0] + (4 * G[1] - 3 * G[0] - G[2]) * t + 2 * (G[0] + G[2] - 2 * G[1]) * t * t;
  let off = 0; for (let t = 0; t <= 1; t += 0.05) off = Math.max(off, Math.abs(at(t) - hill(60 + B - t * T))); check(T > 30 && off < 0.01, `on a hill it lies on the road, ${T.toFixed(0)} m of it (off by at most ${(off * 1000).toFixed(1)} mm)`);
  const side = (x, z) => 0.06 * z; W.begin(1, eye, side, fade, 0); W.add("tail", 40, 0.7, 0, -1, 0); W.end(); check(Math.abs(Math.abs(W.mesh.geometry.attributes.aE.array[3]) - 0.06) < 1e-6, "and tilts with the road where it runs across the climb");
  const right = (x, z) => z - 8;   // the pavement ends 8 m to the right
  W.begin(1, eye, flat, fade, 0); const beside = W.add("lamp", 30, 9, 10, 0, 0, 0.4, 1, right), never = W.add("lamp", 30, 9, 60, 0, 0, 0.4, 1, (x, z) => z - 8 + 30); W.end();
  const C = W.mesh.geometry.attributes.aC.array, E = W.mesh.geometry.attributes.aE.array;
  check(beside && C[3] === 2 && E[0] < 0, "a street lamp's strip knows it starts 2 m past the pavement and ends on it"); check(!never, "one that never reaches the pavement is left out");
  W.begin(1, eye, flat, fade, 0); W.add("head", 40, 0.7, -14, -1, 0, 0.7, 1, null, 0.3); W.end(); check(Math.abs(W.mesh.geometry.attributes.aG.array[3] - 0.3 * Math.hypot(40, 14)) < 0.01, "one across the median stops at its wall");
}

console.log("2. the sky and the lamps in the paint");
{
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, sky = (t, o) => { setSky(t, o); return { z: lum(U.uZen.value), h: lum(U.uHor.value) }; };
  const d = sky("day"), k = sky("dusk"), n = sky("night"), g = sky("day", { o: 1, grey: 0x9aa3ae }), i = sky("day", { inside: 1 });
  check(d.h > k.h && k.h > n.h && n.h > 0, "the horizon brightest by day, then dusk, then night"); setSky("day", { o: 1, grey: 0x808080 }); check(Math.abs(U.uZen.value.r - U.uZen.value.b) < 1e-6 && Math.abs(g.z - d.z) > 0.01, "rain takes its color to the weather's grey"); check(i.h < d.h * 0.2, "a tunnel puts it out");
  setSky("day", { on: 0 }); check(U.uGloss.value === 0, "and it can be turned off"); setSky("day");
  const lamps = Array.from({ length: 40 }, (_, j) => ({ x: j * 30, y: 9, z: 0, h: 9 })); setLamps(lamps, 300, 0, SKIES.night.lamp);
  const got = U.uLampAt.value.map((v) => v.x).sort((a, b) => a - b); check(got.length === LAMPS_NEAR && got.every((x) => Math.abs(x - 300) <= 60), `the ${LAMPS_NEAR} nearest lamps (at ${got.join(", ")} m, the car at 300)`);
  setLamps(null, 300, 0, SKIES.day.lamp); check(SKIES.day.lamp === 0 && U.uLampAt.value.every((v) => v.w === 0), "none by day");
}

console.log("3. written into three's own shaders");
{
  const src = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });
  const compiled = (m) => { const s = src(); m.onBeforeCompile(s, null); return s; };
  const M = () => new THREE.MeshStandardMaterial(), use = { box: new THREE.BoxGeometry(), tail: [M(), M(), M()], blink: [M(), M()], shadowOnly: new THREE.MeshBasicMaterial(), pool: { geo: new THREE.PlaneGeometry(), mat: new THREE.MeshBasicMaterial() }, glow: () => new THREE.SpriteMaterial() };
  const scene = new THREE.Scene(), F = newFleet(scene, use), glow = F.group.children.find((o) => o.isMesh && !o.isInstancedMesh);
  const body = F.materials[0], f = compiled(body);
  check(/glossOf\(normal/.test(f.fragmentShader) && /vec3 glossOf/.test(f.fragmentShader) && f.fragmentShader.indexOf("vec3 glossOf") > f.fragmentShader.indexOf("#include <lights_physical_pars_fragment>") && /vFCoat = slot/.test(f.vertexShader) && f.uniforms.uZen === U.uZen, "the fleet's paint and glass: the sky, after three's own lights, with the shared numbers");
  check(f.fragmentShader.includes(MATTE.toFixed(5)), "and its panels write the alpha that never glows");
  const g = compiled(shine(M(), true)); check(/glossOf\(normal/.test(g.fragmentShader) && /vec3 glossOf/.test(g.fragmentShader), "a garage car's own materials");
  const w = compiled(wetPavement(quiet(M()))); check(/sheen\(clamp/.test(w.fragmentShader) && /vec3 sheen/.test(w.fragmentShader) && /tunLight/.test(w.fragmentShader), "the pavement: the sheen, and the tunnel's light still there"); check(wetPavement(M()).customProgramCacheKey() !== quiet(M()).customProgramCacheKey(), "under a name of its own");
  const far = readFileSync(new URL("../src/game/three/farland.js", import.meta.url), "utf8"); check(/vPave > 0\.0\) \{ vec3 ve[^}]*sheen\(/.test(far), "the far pavement: the same sheen, or the road would change where it is handed over");
  check(glow?.material.blendDstAlpha === THREE.OneFactor && glow.material.blendSrcAlpha === THREE.ZeroFactor, "the lamps' painted glows leave the alpha alone"); F.dispose();
}

console.log("4. the glow");
{
  const s = BLOOM.strength; check(s.day === 0 && s.dusk > 0 && s.night > s.dusk, `none by day, ${s.dusk} at dusk, ${s.night} at night`);
  const kept = (a) => Math.round(a * 255) / 255, R = RASTER, ground = [R.roadAlpha, R.lineAlpha, R.landAlpha, R.leafAlpha].map(kept);   // as the picture's eight bits hold it
  check([R.markAlpha, R.spriteAlpha, R.tunnelAlpha, R.laidAlpha, 1, ...ground].every((m) => Math.abs(kept(m) - MATTE) > 0.0032), "the alpha that never glows is no other mark's"); check(Math.abs(kept(MATTE) - MATTE) < 1e-6 && Math.abs(kept(R.laidAlpha) - GROUND.laid) < 0.004, "and it and the laid ground's come through eight bits");
  check(ground.every((m) => m > GROUND.from && m < GROUND.to) && [R.markAlpha, R.spriteAlpha, R.tunnelAlpha].every((m) => kept(m) < GROUND.from || kept(m) > GROUND.to), "the road, its lines, the land and the trees glow by the ground's share, and a lamp, a far car and a tunnel do not");
  check(MATTE > (R.tunnelAlpha + 1) / 2 && MATTE > (R.laidAlpha + 1) / 2, "and both small-picture looks take a car's panel for a solid thing (their marks end below)");
  check(ADD_LIGHT.blendSrcAlpha === THREE.ZeroFactor && ADD_LIGHT.blendDstAlpha === THREE.OneFactor && ADD_LIGHT.blendDst === THREE.OneFactor, "light laid on the picture leaves the alpha as it was");
}

console.log("5. where it is");
{
  const st = readFileSync(new URL("../src/game/three/stage.js", import.meta.url), "utf8");
  check(/if \(lean && world\.places && world\.materials\.asphalt\) \{ wetPavement/.test(st), "the wet road: a real WebGL2 renderer and a lap with places"); check(/const glowK = lean && low && !low\.dash && fx\.glow/.test(st), "the glow: the low camera, and not the dashcam, which has its own"); check(/on: lean && low && fx\.gloss \? 1 : 0/.test(st), "the sky in the paint: the low camera");
}
console.log(failed ? `\n${failed} FAILED` : "\nverify-lights: all passed");
process.exit(failed ? 1 : 0);
