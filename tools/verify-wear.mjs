/* =====================================================================
   THE WORLD USED (Jay, 26 December 2026: "Can we make the highway itself look real, used, fixed and used and fixed again?"): the wear on every surface (src/game/three/wear.js), walls with a thickness (facade.js), what is built out
   (bulk.js) and the mist (mist.js). Whether it looks right only an eye can say; what can go wrong without one seeing it is held here.

     1. THE SHEET the wear is read from is the same every time, comes round to itself with no edge, and has something in every one of its channels.
     2. THE ROAD KNOWS WHERE IT IS: every corner of the lap's pavement says how far along and across it stands, across agrees with the lanes, and along runs on without a step from one mesh into the next, or a crack would break off there.
     3. NOTHING DRAWN LOOKS LIKE A HOLE: a repair, however dark, is lighter than a pothole, which the player steers round.
     4. THE SHADERS ARE REALLY CHANGED: every piece of three's own text that is replaced is there to replace (a new three that renames one would leave the old look, and no error); what a pixel is, which the small-picture looks read in its
        alpha, is still written; and every read of the sheet comes after the size of a pixel is worked out.
     5. THE MIST never stands over the car or the road just ahead, hides little of what is on the pavement, and is one draw.
     6. IT STAYS CHEAP: the corners built along a lap, and only on a lap with places: any other map is as it was.
     7. DRAWING ONLY: nothing the simulation reads imports any of it.
   SABOTAGE (26 December), each once: the sheet's random numbers taken from Math.random: 1 failed. `way` stretched by a tenth along the road: 2 failed. PATCH_DARK at 0.05: 3 failed. "#include <map_fragment>" misspelt in
   wornRoad: 4 failed. OVER_ROAD at 1: 5 failed.
   Run: node tools/verify-wear.mjs
   ===================================================================== */
import { readFileSync, readdirSync, statSync } from "node:fs";
import * as THREE from "three";
import { sheetNumbers, wornRoad, wornPaint, wornLand, wornThing, wornSign, wornLining, wornCars, PATCH_DARK, PAVE, SHEET } from "../src/game/three/wear.js";
import { kitMaterial, quiet } from "../src/game/three/kit.js";
import { FROM, MOST, STRENGTH, OVER_ROAD, WEATHER, newMist } from "../src/game/three/mist.js";
import { layoutOf, LAP } from "../src/game/sections.js";
import { endlessMap } from "../src/game/endless.js";
import { loadMap, groundFor } from "../src/map/load.js";
import { buildWorld } from "../src/game/three/world.js";
import { RASTER } from "../src/game/nightraster/palette.js";

let failed = 0; const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failed++; };

console.log("1. the sheet");
{
  const N = SHEET, a = sheetNumbers(), b = sheetNumbers(); let same = true; for (let i = 0; i < a.length; i += 7) if (a[i] !== b[i]) { same = false; break; } check(same, "the same numbers every time");
  const at = (l, x, y, c) => a[(l * N * N + ((y + N) % N) * N + ((x + N) % N)) * 4 + c]; let worst = 0, flat = [];
  for (let l = 0; l < 4; l++) for (let c = 0; c < 4; c++) {
    let edge = 0, mid = 0, lo = 255, hi = 0; for (let y = 0; y < N; y++) { edge += Math.abs(at(l, N - 1, y, c) - at(l, 0, y, c)) + Math.abs(at(l, y, N - 1, c) - at(l, y, 0, c)); mid += Math.abs(at(l, 200, y, c) - at(l, 201, y, c)) + Math.abs(at(l, y, 300, c) - at(l, y, 301, c)); for (let x = 0; x < N; x += 3) { const v = at(l, x, y, c); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    worst = Math.max(worst, (edge - mid) / (2 * N)); if (hi - lo < 90) flat.push(`${l}${c}`);
  }
  check(worst < 6, `no edge where it comes round: at most ${worst.toFixed(1)} of 255 more of a step there than inside it`); check(!flat.length, `every channel has a picture in it${flat.length ? `: flat ${flat}` : ""}`);
}

const lay = layoutOf(5, { sides: true }), ld = loadMap(endlessMap(0.12, { sections: true, lay })), W = buildWorld({ lay, loaded: ld, ground: groundFor(ld, { cell: 20 }), roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] });
console.log("2. the road knows where it is");
{
  const S = W.places.site, bad = { none: 0, kind: 0, across: 0, along: 0 }, seen = new Map(); let n = 0, most = 0;
  W.roads.forEach((mesh, k) => {
    const id = String(ld.roads[k].id); if (!/^lanes-(\d|[1-9]\d)-/.test(id)) return;
    const g = mesh.geometry, w = g.attributes.way, p = g.attributes.position; if (!w) { bad.none++; return; }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getZ(i), q = S.unroll(x, y); n++; if (w.getW(i) < 2 || w.getW(i) > 3) bad.kind++;
      if (w.getZ(i) < 3.4 || w.getY(i) < -4.5 || w.getY(i) > w.getZ(i) + 4.5) bad.across++;
      const d = Math.abs(((((w.getX(i) - q.u) % LAP) + LAP * 1.5) % LAP) - LAP / 2); most = Math.max(most, d); if (d > 3) bad.along++;
      const key = `${Math.round(x * 4)},${Math.round(y * 4)}`, m = ((w.getX(i) % LAP) + LAP) % LAP; if (!seen.has(key)) seen.set(key, []); seen.get(key).push(m);
    }
  });
  check(n > 3000 && !bad.none, `${n} corners of the lap's lanes, and all say where they are`); check(!bad.kind && !bad.across, `what they are and how far across: ${bad.kind} and ${bad.across} wrong`); check(!bad.along, `how far along, within 3 m of the lap's own line (${most.toFixed(2)} at the most)`);
  let steps = 0, joints = 0; for (const l of seen.values()) if (l.length > 1) { joints++; const d = Math.max(...l) - Math.min(...l); if (Math.min(d, LAP - d) > 0.6) steps++; } check(joints > 500 && !steps, `${joints} places where two pieces meet, ${steps} with a step in the wear`);
}

console.log("3. nothing drawn looks like a hole");
{
  const lum = (hex) => { const c = new THREE.Color(hex); return 0.3 * c.r + 0.55 * c.g + 0.15 * c.b; }, src = readFileSync(new URL("../src/game/three/world.js", import.meta.url), "utf8"), hole = /\bhole = new THREE\.Color\((0x[0-9a-f]{6})\)/.exec(src)?.[1];
  check(!!hole, "a pothole's color, read from the world"); const dark = lum(Number(hole ?? 0xffffff)); check(PATCH_DARK * lum(PAVE) > dark * 1.8, `the darkest repair is ${(PATCH_DARK * lum(PAVE) / dark).toFixed(1)} times as light as a pothole's middle`);
}

console.log("4. the shaders are really changed");
{
  const compiled = (m, lib = "standard") => { const s = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader }; m.onBeforeCompile(s, null); return s; }, M = () => new THREE.MeshStandardMaterial();
  const all = {
    road: [compiled(wornRoad(quiet(M(), undefined, RASTER.roadAlpha))), ["wearRoad(vViewPosition.z)", "rRough * uWear", "rHigh * uWear", "discard", RASTER.roadAlpha.toFixed(2)], ["vWay = way"]],
    paint: [compiled(wornPaint(quiet(M(), undefined, RASTER.lineAlpha))), ["uPave * uPaveBy", RASTER.lineAlpha.toFixed(2)], ["vSpot ="]],
    land: [compiled(wornLand(quiet(M(), undefined, RASTER.landAlpha))), ["mix(diffuseColor.rgb, landWear(", "bumped(normal", RASTER.landAlpha.toFixed(2)], ["vSpot ="]],
    thing: [compiled(wornThing(M())), ["tHigh * uWear", "0.99608"], ["vSpot ="]], rock: [compiled(wornThing(M(), { rock: true })), ["k2.b", "tHigh * uWear"], ["vSpot ="]],
    sign: [compiled(wornSign(new THREE.MeshBasicMaterial(), 9, 4.5), "basic"), ["uSign.xy", "mix(diffuseColor.rgb, c, uWear)"], []],
    kit: [compiled(kitMaterial()), null, null],
  };
  for (const [k, [s, frag, vert]] of Object.entries(all)) { if (!frag) continue; const no = [...frag.filter((t) => !s.fragmentShader.includes(t)), ...vert.filter((t) => !s.vertexShader.includes(t))]; check(!no.length, `${k}${no.length ? `: missing ${no.join(", ")}` : ""}`); }
  const reads = (t) => { const main = t.slice(t.indexOf("void main()")); return main.search(/\bwear(At|Road|Wall)\(|landWear\(/) < 0 || (main.indexOf("wB =") >= 0 && main.indexOf("wB =") < main.search(/\bwear(At|Road|Wall)\(|landWear\(/)); };
  const late = Object.entries(all).filter(([, [s]]) => !reads(s.fragmentShader)).map(([k]) => k); check(!late.length, `every read of the sheet knows how big a pixel is${late.length ? `: not ${late}` : ""}`);
  /* those whose own shader is given a picture only a page can make, or is closed inside its file, by their text */
  const text = (f) => readFileSync(new URL(`../src/game/three/${f}`, import.meta.url), "utf8"), kit = text("kit.js"), std = THREE.ShaderLib.standard.fragmentShader;
  const asked = [...kit.matchAll(/\.replace\("(#include <[a-z_]+>)"/g), ...text("wear.js").matchAll(/\.replace\("(#include <[a-z_]+>)"/g), ...text("woods.js").matchAll(/\.replace\("(#include <[a-z_]+>)"/g)].map((m) => m[1]), gone = [...new Set(asked)].filter((t) => !std.includes(t) && !THREE.ShaderLib.standard.vertexShader.includes(t)); check(asked.length > 30 && !gone.length, `${asked.length} places three's text is taken by are all in it${gone.length ? `: not ${gone}` : ""}`);
  const line = '{ diffuseColor.rgb *= tunLight(vTun) * vTun.z; }'; check(text("tunnel.js").includes(line) && text("wear.js").includes(line), "a tunnel's lining is taken by a line that it has"); const rough = "float roughnessFactor = vFRM.x;"; check(text("fleet.js").includes(rough) && text("wear.js").includes(rough), "and a car's paint by one that it has"); void wornLining; void wornCars;
  const h = compiled(wornThing(wornThing(M()))).fragmentShader; check(h.split("float tHigh;").length === 2, "worn once, however often it is asked for");
}

console.log("5. the mist");
{
  const banks = W.places.mists, S = W.places.site, scene = new THREE.Scene(), mist = newMist(scene, banks), col = new THREE.Color(1, 1, 1);
  check(banks.length > 100, `${banks.length} banks of it on a lap`); const on = banks.filter((b) => { const q = S.unroll(b.x, b.y); return q.off - b.w / 2 < S.edge(q.u) && q.off + b.w / 2 > -S.left(q.u) && Math.abs(q.off) < 12; });
  const hides = Math.max(...on.map((b) => b.k)) * Math.max(...Object.values(STRENGTH)) * Math.max(...Object.values(WEATHER)); check(on.length > 5 && hides < 0.4, `${on.length} over the pavement, and the thickest hides ${(100 * hides).toFixed(0)}% of what is behind it, in the worst weather`); check(OVER_ROAD < 0.5 && on.every((b) => b.h < 4), "all of them low");
  let near = Infinity, count = 0; for (let i = 0; i < banks.length; i += 9) for (let a = 0; a < 6.2; a += 1.5) { const e = { x: banks[i].x + 5 * Math.cos(a), y: banks[i].y + 5 * Math.sin(a), dx: Math.cos(a), dy: Math.sin(a), spread: 0.4 }; mist.update(e, 1, col, 3); count = Math.max(count, mist.count); const at = mist.mesh.geometry.attributes.aAt.array; for (let j = 0; j < mist.count; j++) near = Math.min(near, Math.hypot(at[j * 4] - e.x, at[j * 4 + 2] - e.y)); }
  check(near >= FROM && FROM > 12, `none drawn nearer than ${near.toFixed(1)} m`); check(count <= MOST && scene.children.length === 1, `one draw, of ${count} cards at the most`); mist.update({ x: 0, y: 0, dx: 1, dy: 0, spread: 0 }, 0, col, 0); check(!mist.mesh.visible, "and none where there is none"); mist.dispose();
}

console.log("6. it stays cheap");
{
  const P = W.places, t = P.stats.triangles / (LAP / 1000); check(t < 60000, `${Math.round(t / 1000)}k triangles built along a kilometer`); const bad = P.chunks.filter((o) => o.geometry.attributes.rub?.count !== o.geometry.attributes.position.count).length; check(!bad, "every corner of the kit says how far it is from its foot and its top"); check(P.chunks.every((o) => o.material === P.kit), "all of it one material");
  const plain = buildWorld({ loaded: ld, roads: ld.roads.map((road) => ({ road, cars: [] })), junctions: [], sidewalks: [], stops: [], props: [] }); check(!plain.places && !plain.roads.some((m) => m.geometry.attributes.way) && !plain.materials.asphalt.userData.worn, "a map without places is left as it was");
}

console.log("7. drawing only");
{
  const files = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? files(`${d}/${f}`) : [`${d}/${f}`])), root = new URL("../src", import.meta.url).pathname, bad = files(root).filter((f) => /\.jsx?$/.test(f) && !/\/game\/three\/|\/nightraster\/dress\.js$/.test(f) && /from "[^"]*three\/(wear|facade|bulk|mist)\.js"/.test(readFileSync(f, "utf8"))); check(!bad.length, `nothing outside the drawing imports it${bad.length ? `: ${bad}` : ""}`);
}
console.log(failed ? `\n${failed} FAILED` : "\nverify-wear: all passed");
process.exit(failed ? 1 : 0);
