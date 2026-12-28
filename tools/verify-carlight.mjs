/* =====================================================================
   HEADLIGHTS LIGHT THE OTHER VEHICLES (src/game/three/carlight.js; Jay, 27 December: "can we have headlights affect other cars? Right now they don't illuminate anything"). Headless: how much light lands where, off the beams the road
   is drawn with; how it looks is for Jay's phone.
     1. The car straight ahead is lit, more the nearer it is, and not at all past the beam's reach; so is one in the next lane, less; one behind the lamps, beside them or by day is not.
     2. A car in the way takes the light: what stands behind it is dark, and it comes back a step at a time as that one moves aside, never at once.
     3. Every vehicle is lit by the same rule: the same places swapped round give the same light, whoever is the player.
     4. The lamp stands where the light comes from, and two behind a car light it more than one.
     5. It reaches the picture: the shapes of the smooth looks (fleet.js), and the flat and the near ones of the 16-bit look.
   SABOTAGE (27 December), each put back after: the polygon not asked: section 2 failed twice. The spill's growth out: section 1 failed. The player's lamp doubled: section 3 failed. The fleet not told: section 5 failed.
   Usage: node tools/verify-carlight.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { footprints, litPolygon } from "../src/game/beam.js";
import { lightOnCars, landsAt } from "../src/game/three/carlight.js";

let failed = 0; const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const LANE = 3.7, REACH = 56;   // m; and 2 s at 100 km/h
const car = (id, x, y, more = {}) => ({ id, x, y, z: 0, heading: 0, length: 4.5, width: 1.8, ...more });
/* a beam straight ahead along x, as beam.js beamsOf gives one */
const beam = (p) => { const h = (p.heading * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), at = (d) => ({ x: p.x + c * (p.length / 2 + d), y: p.y + s * (p.length / 2 + d), z: 0, h }); return { id: p.id, reach: REACH, run: REACH, nose: at(0), pts: Array.from({ length: REACH / 2 + 1 }, (_, i) => at(i * 2)) }; };
const light = (poses, from = [poses[0]], strength = 1) => { const fps = footprints(poses); return lightOnCars(new Map(), from.map((p) => { const b = beam(p); return { beam: b, poly: litPolygon(b, fps) }; }), poses, strength); };
const k = (m, id) => m.get(id)?.k ?? 0, me = car("me", 0, 0, { player: true });

console.log("1. what is lit");
{ const near = [8, 12, 20, 30, 45].map((x) => k(light([me, car("a", x, 0)]), "a")); check(near[0] > 0.7 && near.every((v, i) => !i || v < near[i - 1] - 0.02) && near.at(-1) > 0.02, `the car ahead, from 8 m to 45 m: ${near.map((v) => v.toFixed(2)).join(", ")}`);
  check(k(light([me, car("a", REACH + 6, 0)]), "a") === 0, "nothing past the beam's reach");
  const side = [10, 16, 24].map((x) => [k(light([me, car("a", x, LANE)]), "a"), k(light([me, car("a", x, -LANE)]), "a"), k(light([me, car("a", x, 0)]), "a")]); check(side.every(([l, r, on]) => Math.abs(l - r) < 1e-9 && l > 0.2 && l < on), `the next lane is lit too, and less: ${side.map((v) => v[0].toFixed(2)).join(", ")}`);
  const lit = light([me, car("behind", -9, 0), car("beside", -1, LANE), car("far", 15, LANE * 3)]); check(k(lit, "behind") === 0 && k(lit, "beside") === 0 && k(lit, "far") < 0.06 && k(lit, "me") === 0, "not one behind the lamps, beside them, or three lanes over, nor your own by your own");
  check(light([me, car("a", 10, 0)], [me], 0).size === 0 && Math.abs(k(light([me, car("a", 10, 0)], [me], 0.5), "a") * 2 - k(light([me, car("a", 10, 0)]), "a")) < 1e-9, "none by day, half at dusk"); }
console.log("2. what is in the way");
{ const hid = (y) => k(light([me, car("mid", 9, y), car("back", 18, 0)]), "back"), open = k(light([me, car("back", 18, 0)]), "back"), run = Array.from({ length: 61 }, (_, i) => hid(i * 0.06)); check(hid(0) === 0 && open > 0.3, `the car behind the one ahead is dark; without that one it is at ${open.toFixed(2)}`);
  check(Math.abs(run.at(-1) - open) < 1e-9 && run.every((v, i) => !i || v >= run[i - 1] - 1e-9) && new Set(run.map((v) => v.toFixed(3))).size >= 4, "and it comes back in steps as that one moves aside"); }
console.log("3. all alike");
{ const a = light([car("x", 0, 0, { player: true }), car("y", 12, 0)]), b = light([car("x", 0, 0), car("y", 12, 0, { player: true })]); check(k(a, "y") === k(b, "y") && k(a, "y") > 0, "the player's car is lit, and lights, as any other does"); }
console.log("4. where from");
{ const one = light([me, car("a", 12, 0)]), two = light([me, car("b", 0, LANE), car("a", 12, 0)], [me, car("b", 0, LANE)]), L = two.get("a"); check(Math.abs(one.get("a").x - 2.25) < 1e-9 && one.get("a").y === 0 && one.get("a").z > 0.4, "the lamp is at the nose of the car that shines"); check(L.k > one.get("a").k && L.k <= 1 && L.y > 0 && L.y < LANE / 2, "two cars behind light it more, from between them and nearer the brighter"); check(landsAt(0, 0, 50) === 0 && landsAt(50, 0, 50) === 0, "no light at the lamps themselves nor at the beam's end"); }
console.log("5. the picture");
{ const src = (p) => readFileSync(new URL(`../src/game/${p}`, import.meta.url), "utf8"), stage = src("three/stage.js"), fleet = src("three/fleet.js"), sprites = src("sixteen/sprites.js"), photo = src("sixteen/photo.js");
  check(stage.indexOf("updateBeams(beams, p.beams.world") > 0 && stage.indexOf("updateBeams(beams, p.beams.world") < stage.indexOf("actors.lit = lean ? lightOnCars(") && stage.indexOf("actors.lit = lean ? lightOnCars(") < stage.indexOf("updateActors(actors, p.ghost"), "a frame's beams come first, then the light on the cars, then the cars");
  check(/A\.fleet\.add\(e, e\.show, A\.lit\?\.get\(id\) \?\? null\)/.test(src("three/actors.js")) && /totalEmissiveRadiance \+= diffuseColor\.rgb/.test(fleet) && (fleet.match(/api\.mirrored\(f\.(body|base), [BR]\), by\)/g) ?? []).length === 2 && /s\.beam\.array\.copyWithin/.test(fleet), "the smooth looks and Night Raster: every vehicle's body and wheels are told");
  check(/lit: actors\.lit/.test(stage) && /lit\?\.get\(a\.id\) \?\? null\);/.test(sprites) && /lamp \? lamp\.k \* Math\.max\(0, seenBy\(lamp, e\)\) : 0, [^;]*\); return true/.test(sprites) && /^ {4}const v = \(stood[^/]*v\.of\.lampK = lamp\?\.k \?\? 0;/m.test(sprites) && /o\.rgb \*= mix\(vec3\(1\.0\), lift, stepped\(/.test(photo), "the 16-bit look: its flat pictures and its near models"); }
console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED"); process.exit(failed ? 1 : 0);
