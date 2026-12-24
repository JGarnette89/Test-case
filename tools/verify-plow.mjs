/* =====================================================================
   THE SNOW PLOW, CHECKED (game/plow.js, sim/tracks.js scrape, three/plowstrip.js; Jay, 24 December 2026: "Add plows").
     1. WHERE: some of the snow roads, deep or not, and no others; at least one a lap that has snow; never both of a pair; the signs say it, it pays less, and the road is otherwise the one its code always had.
     2. THE STRIP: a lane scraped to the road, holding better than any track, in deep snow too, for a car with both sides in it, and filling again slowly.
     3. HOW IT DRIVES: the same thumb moves across a strip as steadily as across worn tracks, in deep snow too, on every set of tires; and the icons say the ground helps.
     4. ON THE ROAD: put there out of sight, every time; it keeps its lane and its pace; the drivers who read the road take the strip more than the ones who don't; cars get past it; and nobody is wrecked for it.
     5. DRAWN: the strip is where the sim has it, with no gap; and the plow is no longer or wider than the sim says, with its beacons flashing in turn.
   Usage: node tools/verify-plow.mjs [sections]
   ===================================================================== */
import * as THREE from "three";
import { layoutOf } from "../src/game/sections.js";
import { saysOf, sidePay, isSnowy, PLOWED, WORDS } from "../src/game/sideroads.js";
import { PLOW, stripAt } from "../src/game/plow.js";
import { enTick, roadUnder, snowHold } from "../src/game/endless.js";
import { TIRE_IDS, onTires } from "../src/game/tires.js";
import { CARS, DEFAULT_CAR } from "../src/game/cars.js";
import { TRACKS, holdOf, packedUnder, packedAt, scrape, scrapedOf } from "../src/sim/tracks.js";
import { placeOn, middleOf } from "../src/sim/bare.js";
import { lateralOf } from "../src/sim/lanechange.js";
import { VEHICLES } from "../src/sim/traffic.js";
import { DT, poseOf } from "../src/sim/crossing.js";
import { deficitOf } from "../src/core/driver.js";
import { LANE } from "../src/map/format.js";
import { relOf } from "../src/game/hothead.js";
import { newPlowStrip } from "../src/game/three/plowstrip.js";
import { newActors, updateActors } from "../src/game/three/actors.js";
import { thumbOn, roadLike } from "./lib/snow-thumb.mjs";
import { atFork, toSide } from "./lib/side-start.mjs";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };
const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number), on = (n) => !want.length || want.includes(n);
const SEEDS = Array.from({ length: 80 }, (_, i) => i + 1), WINTER = { time: "day", season: "winter", weather: "clear" };

if (on(1)) {
  console.log("1. where");
  let snowy = 0, plowed = 0, deep = 0, bare = 0, pair = 0, stray = 0, name = "", pay = 0;
  for (const sd of SEEDS) {
    const S = layoutOf(sd, { sides: true }).sides, w = S.filter(isSnowy), p = S.filter((s) => s.plow);
    snowy += w.length; plowed += p.length; deep += p.filter((s) => s.extra === "deep").length; if (w.length && !p.length) bare++;
    S.forEach((s, i) => { if (s.plow && !isSnowy(s)) stray++; if (s.exits === 2 && s.plow && S[i + 1].plow) pair++;
      const said = [...WORDS.plowed, ...WORDS.dug].some((q) => s.name.startsWith(`${q} `)); if (said !== !!s.plow || /plowed/.test(saysOf(s)) !== !!s.plow) name ||= s.name;
      if (s.plow && sidePay(s) !== sidePay({ ...s, plow: false }) + PLOWED.pay) pay++; });
  }
  console.log(`     case arose: ${snowy} snow roads on ${SEEDS.length} laps, ${plowed} with a plow, ${deep} of those deep`);
  check(plowed > 0.4 * snowy && plowed < 0.8 * snowy && deep > 10 && !stray && !bare && !pair, `about half the snow roads have one, one at least a lap, never both of a pair, and no other road (${stray} others, ${bare} laps with snow and none, ${pair} pairs)`);
  check(!name && !pay, `its name and its words say so, and it pays ${-PLOWED.pay} less${name ? ` (${name})` : ""}`);
}

if (on(2)) {
  console.log("2. the strip");
  const at = { road: "r", across: 2, end: 1000 }, car = { kind: "car" }, x = 1.5 * LANE, w0 = { t: 100, bare: ["r"] }, w = scrape(w0, at, x, 100, 500, () => 100);
  const hold = (world, y, deep, u = 300) => holdOf(packedUnder(world, car, at, u, y), deep), later = (s) => ({ ...w, t: 100 + s });
  const mid = [false, true].map((d) => hold(w, x, d)), half = [false, true].map((d) => hold(w, x - TRACKS.BLADE / 2, d)), off = [false, true].map((d) => hold(w, 0.5 * LANE, d));
  console.log(`     case arose: of a dry road's grip, in snow and in deep snow: in the strip ${mid.map((q) => q.toFixed(2)).join(" and ")}, half in it ${half.map((q) => q.toFixed(2)).join(" and ")}, beside it ${off.map((q) => q.toFixed(2)).join(" and ")}; in the strip a minute later ${hold(later(60), x, true).toFixed(2)}, 5 minutes ${hold(later(300), x, true).toFixed(2)}, 20 minutes ${hold(later(1200), x, true).toFixed(2)}`);
  check(mid.every((q) => Math.abs(q - TRACKS.PLOWED) < 1e-9) && mid[0] > holdOf(1) + 0.05 && mid[1] > holdOf(1, true) + 0.3, "it holds better than the hardest track, and in deep snow by far");
  check(half.every((q, i) => q <= holdOf(1, !!i) + 1e-9) && off.every((q, i) => q < holdOf(0.5, !!i)), "a car half in it has no more than a track, and one beside it has the snow");
  check(hold(later(60), x, true) > 0.75 && hold(later(300), x, true) < 0.55 && hold(later(1200), x, true) < hold(later(300), x, true), "a minute on it is still good, and the snow fills it again");
  check(packedAt(w, at, 300, x) === 2 && packedAt(w, at, 90, x) < 1 && packedAt(w, at, 510, x) < 1, "it is as long as the plow has driven");
}

if (on(3)) {
  console.log("3. how it drives");
  const snow = roadLike(SEEDS, (s) => s.extra === "snow" && s.kind === "express"), drive = thumbOn(snow), row = (q) => `${q.past.toFixed(2)} m past, then within ${q.rms.toFixed(2)}`;
  for (const kmh of [90, 110]) {
    const R = Object.fromEntries(["worn", "loose", "plowed", "deep", "deep-plowed"].map((k) => [k, drive(k, kmh)]));
    console.log(`     case arose: one move across at ${kmh} km/h by the same thumb: ${Object.entries(R).map(([k, q]) => `${k} ${row(q)}`).join("; ")}`);
    check(["plowed", "deep-plowed"].every((k) => !R[k].end && R[k].past <= R.worn.past + 0.1 && R[k].rms <= R.worn.rms + 0.05 && R[k].past < R.loose.past - 0.3), `the strip holds like worn tracks or better, in deep snow too (${kmh} km/h)`);
  }
  const T = TIRE_IDS.map((t) => [t, drive("deep", 100, true, t), drive("deep-plowed", 100, true, t)]);
  console.log(`     case arose: at 100 km/h in deep snow, ${T.map(([t, a, b]) => `${t} ${a.past.toFixed(2)} m past, in the strip ${b.past.toFixed(2)}`).join("; ")}`);
  check(T.every(([, a, b]) => !b.end && b.past < a.past - 0.25), "and on every set of tires it is far easier than the snow beside it");
}

/* The drives of 4 and 5: `n` plowed roads of a kind of driver each, by the swimmer in its exit lane, to the road's end. */
function* drives(list) { for (const [sd, i] of list) { let es = atFork(sd, i, { cond: WINTER, race: false, reckless: false, swim: false }); const to = swimmer({ dir: toSide(i) }), along = swimmer(); yield { sd, i, es, go: (e) => enTick(e, (e.sec === 100 + i ? along : to)(e)) }; } }
const roads = (n, t = () => true) => { const out = []; for (const sd of SEEDS) { const S = layoutOf(sd, { sides: true }).sides; S.forEach((s, i) => { if (s.plow && t(s) && out.length < n) out.push([sd, i]); }); } return out; };

if (on(4)) {
  console.log("4. on the road");
  let met = 0, put = 0, near = Infinity, slow = [], strayed = 0, past = 0, wrecked = 0, both = 0; const seen = { sound: [0, 0], poor: [0, 0] };
  for (const { es: es0, i, go } of drives([...roads(4, (s) => s.kind === "ridge" && s.drivers === "good"), ...roads(4, (s) => s.kind === "ridge" && s.drivers === "bad")])) {
    let es = es0, id = null, was = null, pos = null, here = false, came = null; const before = new Map();
    for (let n = 0; n < 75 / DT && !es.end; n++) {
      es = go(es); const w = es.world;
      if (es.sec === 100 + i) here = true; else if (here) break;
      const pw = w.actors.find((a) => a.plow), pl = w.actors.find((a) => a.player);
      if (here && came == null) came = w.t;
      if (pw && id == null) { id = pw.id; put++; near = Math.min(near, relOf(w, pl, pw).along - w.shapeSight); }
      for (const a of w.actors) if (a.crash && !a.player && !es.end && !before.get(a.id)?.crash) wrecked++;
      before.clear(); for (const a of w.actors) before.set(a.id, a);
      const at = pw && placeOn(w, pw);
      if (!at || at.end - at.u < 150 || n % 20) continue;
      if (pos != null && at.pos !== pos) strayed++; pos = at.pos; if (at.pos !== at.across - 1) strayed++;
      slow.push(pw.v * 3.6);
      for (const a of w.actors) {
        if (a.player || a.plow || a.crash) continue; const q = placeOn(w, a); if (q?.road !== at.road || q.u < 150) continue;
        if (q.u < at.u - 15) { const d = deficitOf(a.ratings, "observation").deficit, s = d < 0.25 ? seen.sound : d > 0.6 ? seen.poor : null; if (s) { s[0]++; if (scrapedOf(packedUnder(w, a, q, q.u, middleOf(a, q, lateralOf(a.lc, w.t)))) > 0.1) s[1]++; } }
        if (was?.has(a.id) && was.get(a.id) < 0 && q.u - at.u >= 0) past++;
      }
      was = new Map(w.actors.map((a) => { const q = placeOn(w, a); return [a.id, q?.road === at.road ? q.u - at.u : NaN]; }));
    }
    if (came != null && es.world.t - came > 4) met++;
  }
  const share = (s) => s[1] / Math.max(1, s[0]); slow.sort((a, b) => a - b);
  console.log(`     case arose: ${met} of 8 roads driven, a plow on ${put}, put ${near.toFixed(0)} m or more past the sight; its pace ${slow[0]?.toFixed(0)} to ${slow.at(-1)?.toFixed(0)} km/h, ${slow[slow.length >> 1]?.toFixed(0)} in the middle; ${past} cars got past it; in the strip behind it ${(100 * share(seen.sound)).toFixed(0)}% of those who read the road (${seen.sound[0]} looks), ${(100 * share(seen.poor)).toFixed(0)}% of those who don't (${seen.poor[0]})`);
  check(met >= 6 && put >= met && near >= 0, "every plowed road has its plow, put there out of the player's sight");
  check(strayed === 0 && slow.length > 50 && slow.at(-1) < PLOW.KMH + 5 && slow[slow.length >> 1] > PLOW.KMH - 10, `it keeps to the right lane at about ${PLOW.KMH} km/h (${strayed} looks out of it)`);
  check(seen.sound[0] > 200 && seen.poor[0] > 100 && share(seen.sound) > 0.3 && share(seen.sound) > share(seen.poor) + 0.08, "the drivers who read the road take the strip, more than the ones who don't");
  check(past >= 5 && wrecked <= 1, `cars get past it, and nobody is wrecked for it (${wrecked})`);
}

if (on(5)) {
  console.log("5. drawn");
  const [{ es: es0, i, go }] = [...drives(roads(1, (s) => s.kind === "ridge" && s.drivers === "good"))], scene = new THREE.Scene(), strip = newPlowStrip(scene); let es = es0, most = 0; const tips = [];
  for (let n = 0; n < 45 / DT && !es.end; n++) { es = go(es); const pw = es.world.actors.find((a) => a.plow), q0 = pw && placeOn(es.world, pw) ? poseOf(es.world, pw) : null, lag = 0.4 * ((n % 3) / 2), h0 = q0 ? ((q0.rot ?? q0.heading ?? 0) * Math.PI) / 180 : 0, pose = q0 && { id: pw.id, x: q0.x - lag * Math.cos(h0), y: q0.y - lag * Math.sin(h0) };
    strip.update(es.world, es.world.t, pose ? [pose] : []);
    if (pose && strip.spent.tip) { const A5 = strip.mesh.geometry.attributes.position.array, k = strip.laid % 1024, v = A5.length / 3 / 1024, R5 = v / 2, m = [0, 1].map((j) => (A5[(k * v + R5 + 1) * 3 + (j ? 2 : 0)] + A5[(k * v + R5 + 2) * 3 + (j ? 2 : 0)]) / 2), ahead = (m[0] - pose.x) * Math.cos(h0) + (m[1] - pose.y) * Math.sin(h0); tips.push(ahead); } if (n > 60 / DT) break; most = Math.max(most, strip.spent.pieces); }
  const [road, s] = Object.entries(es.world.strips)[0], P = strip.mesh.geometry.attributes.position.array, V = P.length / 3 / 1024, R = V / 2, q = (k, j) => new THREE.Vector3(...P.subarray((k * V + j) * 3, (k * V + j) * 3 + 3));
  let gap = 0, off = 0, wide = [Infinity, 0]; for (let k = 0; k < strip.laid; k++) { if (k) for (let j = 0; j < R; j++) gap = Math.max(gap, q(k - 1, R + j).distanceTo(q(k, j))); wide = [Math.min(wide[0], q(k, 1).distanceTo(q(k, 2))), Math.max(wide[1], q(k, 1).distanceTo(q(k, 2)))]; const m = q(k, 1).add(q(k, 2)).multiplyScalar(0.5), at = stripAt(es.world.course, road, s.from + k * 4); off = Math.max(off, Math.hypot(m.x - at.x, m.z - at.y)); }
  console.log(`     case arose: a strip from ${s.from} to ${s.to} m drawn in ${strip.laid} pieces, ${most} at most in a frame; ${wide.map((x) => x.toFixed(2)).join(" to ")} m of road across`);
  console.log(`     case arose: it ends ${Math.min(...tips).toFixed(2)} to ${Math.max(...tips).toFixed(2)} m ahead of the plow's middle in ${tips.length} frames; its blade is ${PLOW.REACH} m ahead, its tail ${VEHICLES.plow.length / 2} m behind`);
  check(tips.length > 200 && Math.min(...tips) > PLOW.REACH - 0.15 && Math.max(...tips) < PLOW.REACH + 0.15, "the snow is gone from the blade back, in every frame, and not ahead of it");
  check(strip.laid > 100 && Math.abs(strip.laid * 4 - (s.to - s.from)) < 12 && gap < 1e-3 && off < 0.25, `it lies where the sim has it, with no gap (${gap.toFixed(3)} m, ${off.toFixed(2)} m off its middle)`);
  check(wide[0] > TRACKS.BLADE - 0.7 && wide[1] < TRACKS.BLADE + 0.4, "and it is as wide as the blade");
  const K = VEHICLES.plow, A = newActors(new THREE.Scene()), pose = { id: 1, n: 0, ups: null, kind: "plow", x: 0, y: 0, z: 0, heading: 0, length: K.length, width: K.width, height: K.height }, lit = new Set(); let box = null;
  for (let t = 0; t < 2; t += 0.1) { updateActors(A, [pose], t); const e = A.byId.get(1); e.root.updateMatrixWorld(true); if (!box) { box = new THREE.Box3(); e.body.traverse((o) => { if (o.isMesh) box.expandByObject(o); }); } lit.add(e.lamps.blinkGlow.filter((g) => g.visible).map((g) => g.userData.side).join()); }
  const sz = box.getSize(new THREE.Vector3());
  console.log(`     case arose: the plow is ${sz.x.toFixed(2)} by ${sz.z.toFixed(2)} m and ${sz.y.toFixed(2)} high, in the sim ${K.length} by ${K.width} and ${K.height}; its beacons ${[...lit].join(" then ")}`);
  check(sz.x < K.length + 0.25 && sz.x > K.length - 0.5 && sz.z < K.width + 0.25 && sz.z > K.width - 0.25 && sz.y < K.height + 0.05, "the plow is the size the sim has it");
  check(lit.size === 2 && [...lit].every((q) => q === "1,1" || q === "-1,-1"), "and its beacons flash left and right in turn");
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
