/* =====================================================================
   SLICE 35 (WORK-game-slice35; Jay, 9 December 2026): LIGHTS, SIGNALS AND THE HORN'S ANSWER, A TEST. Run from verify-three's last section; alone: `node tools/lib/slice35-run.mjs`.
   Every negative line has its case-arose line directly above it (CLAUDE.md item 3). Every number is marked [M] (a run printed it), [D], [invented, for Jay], [Jay] or [instrument].

   The loop under test is the game's own (src/game/HighwayRun.js, bundled by vite's SSR build as slice 30's check does), run in Node with a stand-in canvas and a stand-in renderer under the real three/stage.js; the scene graph the stage builds
   is READ here frame by frame (meshes, sprites, materials). Nothing here can say how it LOOKS; the renders (scratchpad s35-*.png) and the browser's frame times are the measured side.
   The expectations are restated here and read nothing from the code that draws, but the sim's own state (the world's actors, their `lc`, their `hornAt`) and the geometry of beam.js (the beam is ONE implementation, by the spec).
   ===================================================================== */
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import { CARS, CAR_IDS } from "../../src/game/cars.js";
import { newEndless, withLowCam, enTick, hornTargetOf } from "../../src/game/endless.js";
import { timeOf, BEAM_STRENGTH } from "../../src/game/daynight.js";
import { createStage } from "../../src/game/three/stage.js";
import { newCamera, applyView, newLowCamera, applyLowView } from "../../src/game/three/view.js";
import { newBeams, updateBeams } from "../../src/game/three/beams.js";
import { newActors, updateActors } from "../../src/game/three/actors.js";
import { beamsOf, footprints, litPolygon } from "../../src/game/beam.js";
import { withCues } from "../../src/game/hornCue.js";
import { hornWanted } from "../../src/sim/courtesy.js";
import { endlessZoom } from "../../src/game/endless.js";
import { zoomFor } from "../../src/iso/chase.js";
import { poseOf, DT } from "../../src/sim/crossing.js";
import { swimmer } from "./endless-drive.mjs";

const W = 412, H = 915;   // a phone, in CSS pixels [instrument: the game-look check's own]
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const seedOf = (time) => { for (let s = 1; s < 200; s++) if (timeOf(s) === time) return s; return null; };
/* the even-odd test, restated (the builder uses highway.js inPolygon) [instrument] */
const inside = (poly, x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) r = !r; } return r; };
const inTri = (px, py, a, b, c) => { const d = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3), d1 = d(px, py, a[0], a[1], b[0], b[1]), d2 = d(px, py, b[0], b[1], c[0], c[1]), d3 = d(px, py, c[0], c[1], a[0], a[1]); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };

/* ------------------------------------------------------------------ the stand-ins (as slice 30's) */
function fakeCtx(log = null) {
  const store = {}, stub = () => new Proxy(function () {}, { get: (_, p) => (p === "width" ? 0 : stub()), apply: () => stub() });
  return new Proxy(store, {
    get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s) => ({ width: 7 * String(s).length }); if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop() {} }); return () => stub(); },
    set(t, p, v) { t[p] = v; if (log && p === "fillStyle") log.fills.push(String(v)); return true; },
  });
}
const standIn = (onRender) => ({ shadowMap: {}, outputColorSpace: "", toneMapping: 0, toneMappingExposure: 1, setPixelRatio() {}, setSize() {}, dispose() {}, forceContextLoss() {}, render(scene, camera) { onRender(camera); } });

let HW = null;
async function loop() {
  if (HW) return HW;
  const { build } = await import("vite");
  mkdirSync(path.resolve("node_modules/.cache"), { recursive: true });
  const tmp = mkdtempSync(path.join(path.resolve("node_modules/.cache"), "slice35-"));
  globalThis.navigator ??= { userAgent: "node" };
  await build({ logLevel: "silent", configFile: false, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rollupOptions: { input: path.resolve("src/game/HighwayRun.js"), output: { format: "es", entryFileNames: "run.mjs" } } }, esbuild: { jsx: "automatic" } });
  HW = await import(pathToFileURL(path.join(tmp, "run.mjs")).href);
  return HW;
}
/* Frames of the loop at 50 ms each (one sim tick a frame). `hook(stage, p, camera, n)` runs inside every render, with the scene graph as it stands for that frame and `p` the parameters the stage was given; `keyAt` is { frame: key } pressed. */
export async function drive35(hs0, { low = true, frames = 100, hook = null, keyAt = {}, onScene = null, gl = {}, log = null } = {}) {
  const { runHighwayDrive } = await loop();
  const mk = () => ({ clientWidth: W, clientHeight: H, width: 0, height: 0, addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  const canvas = mk(), ctx = fakeCtx(log), hz = { ...mk(), getContext: () => fakeCtx() };
  canvas.getContext = () => ctx;
  const keys = [], win = { devicePixelRatio: 1, addEventListener: (t, fn) => keys.push([t, fn]), removeEventListener() {}, document: { createElement: () => hz } };
  let pending = null, st = null, p = null, n = 0, scene = null;
  const makeStage = () => { st = createStage({}, { renderer: standIn((camera) => hook?.(st, p, camera, n)) }); const f = st.frame, ss = st.setScene; st.frame = (q) => { p = q; return f(q); }; st.setScene = (sc) => { scene = sc; onScene?.(sc); return ss(sc); }; return st; };
  const stop = runHighwayDrive({ canvas, gl, hs0, low, makeStage, win, raf: (fn) => { pending = fn; return 1; }, cancel: () => { pending = null; }, onEnd: () => {} });
  let now = 1000;
  for (; n < frames && pending; n++) {
    if (keyAt[n]) for (const [t, fn] of keys) if (t === "keydown") fn({ type: "keydown", key: keyAt[n], repeat: false, preventDefault() {} });
    const fn = pending; pending = null; fn(now); now += 50;
  }
  stop();
  return { frames: n, stage: st, scene };
}
const esOf = (seed, id = "fastback") => withLowCam(newEndless(seed, { car: id }));

/* The triangles a beam mesh draws, as their vertices' (x, y) in the sim's frame and height. */
function trianglesOf(m) {
  const g = m.geometry, P = g.attributes.position.array, ix = g.index.array, k = g.drawRange.count, out = [];
  for (let i = 0; i + 2 < k; i += 3) out.push([ix[i], ix[i + 1], ix[i + 2]].map((v) => [P[v * 3], P[v * 3 + 2], P[v * 3 + 1]]));
  return out;
}
const coveredBy = (tris, x, y) => tris.some((t) => inTri(x, y, t[0], t[1], t[2]));
const isVeh = (a) => !a.ped;


/* ------------------------------------------------------------------ one pass over one run, read off the scene graph frame by frame */
async function collect(time, seed, { frames = 100, keyAt = {} } = {}) {
  const R = { time, frames: 0, expected: 0, missing: 0, playerMissing: 0, shown: 0, beamsVisible: 0, roadDev: 0, roadN: 0, vtxN: 0, vtxOut: 0, polyBeams: 0, droppedCells: 0, noPoly: 0, maxR: 0, shape: null, snap: null,
    runG: [], brkG: [], runE: [], brkE: [], tailOff: 0, tailOn: 0, headOn: 0, headOff: 0, poolBrake: 0, poolBrakeOff: 0, poolRunOn: 0, nonBlinkLit: 0, nonBlinkN: 0, blinkN: 0, blinkLit: 0, blinkWrong: 0, blinkBoundary: 0,
    playerBlinkN: 0, playerBlinkLit: 0, trafficBlinkN: 0, wrongSide: 0, lampOn: 0, lampOff: 0, scn: null, vehInReach: 0, minGlow: Infinity, cues: [] };
  const hook = (stage, p, camera, n) => {
    if (!p) return;
    R.frames++;
    const poses = p.actors.filter(isVeh), cam = p.cam, B = stage.beams, A = stage.actors, scn = R.scn;
    const reach = poses.filter((a) => Math.hypot(a.x - cam.x, a.y - cam.y) <= 160);   // DRAW_M, restated: 160 m [invented, for Jay]
    R.vehInReach += reach.length;
    if (time !== "day") { R.expected += reach.length; for (const a of reach) if (!B.byId.has(a.id)) { R.missing++; if (a.player) R.playerMissing++; } }
    R.shown += B.shown;
    for (const m of B.meshes) if (m.visible) R.beamsVisible++;
    if (n === 40 && p.beams) R.snap = { world: p.beams.world, poses: p.beams.poses, cam: { x: cam.x, y: cam.y } };
    if (time !== "day" && n % 8 === 3) {
      const fps = footprints(poses);
      for (const m of B.meshes) {
        if (!m.visible) continue;
        const beam = m.userData.beam, poly = litPolygon(beam, fps), tris = trianglesOf(m), vs = new Map();
        for (const t of tris) for (const v of t) vs.set(`${v[0]},${v[1]}`, v);
        if (poly) { R.polyBeams++; R.droppedCells += Math.max(0, (m.userData.rows - 1) * 6 - tris.length / 2); } else R.noPoly++;
        const near = (R.allPts ??= scn.roads.flatMap((r) => (r.road ?? r).pts)).filter((q) => Math.hypot(q.x - beam.nose.x, q.y - beam.nose.y) < beam.reach + 60);
        for (const v of vs.values()) {
          R.vtxN++;
          if (poly && !inside(poly, v[0], v[1])) R.vtxOut++;
          let best = Infinity, bz = 0;
          for (const q of near) { const d = Math.hypot(q.x - v[0], q.y - v[1]); if (d < best) { best = d; bz = q.z ?? 0; } }
          if (best < 12) { R.roadN++; R.roadDev = Math.max(R.roadDev, Math.abs(v[2] - bz)); }
        }
        const c = m.geometry.attributes.color.array; for (let i = 0; i < c.length; i += 3) R.maxR = Math.max(R.maxR, c[i]);
        if (!poly && !R.shape && tris.length === (m.userData.rows - 1) * 12 && m.userData.rows >= 8) {
          const col = (row, c7) => c[(row * 7 + c7) * 3];
          R.shape = { rows: m.userData.rows, centre: Array.from({ length: m.userData.rows }, (_, r) => col(r, 3)), edge1: col(1, 0), centre1: col(1, 3) };
        }
      }
    }
    const byPose = new Map(poses.map((a) => [a.id, a]));
    for (const [id, e] of A.byId) {
      if (!e.root.visible || e.kind === "ped") continue;
      const a = byPose.get(id); if (!a) continue;
      const L = e.lamps, braking = !!a.brakeLamp, t = p.t;
      const tailVis = L.tailGlow.every((g) => g.visible), headVis = L.headGlow.every((g) => g.visible);
      if (tailVis) R.tailOn++; else R.tailOff++;
      if (headVis) R.headOn++; else R.headOff++;
      const gs = L.tailGlow[0].material.opacity * L.tailGlow[0].scale.x ** 2, em = L.tail[0].material.emissiveIntensity;
      if (tailVis) (braking ? R.brkG : R.runG).push(gs);
      (braking ? R.brkE : R.runE).push(em);
      if (L.pool.visible && braking) R.poolBrake++; else if (!L.pool.visible && braking && time !== "day") R.poolBrakeOff++; else if (L.pool.visible && !braking) R.poolRunOn++;
      /* the indicator: lit for the first third of each 2/3 s (1.5 Hz), its phase staggered by the car's number mod 7 times 0.09 s [Jay's spec: "the same 1.5 Hz phase it has now, the stagger by a.n kept"] */
      const phase = (t + ((a.n ?? 0) % 7) * 0.09) % (2 / 3), lit = !!a.blinker && phase < 1 / 3, edge = Math.min(Math.abs(phase - 1 / 3), phase, 2 / 3 - phase) < 1e-6;
      const lampLit = L.blink.some((b) => b.material.emissiveIntensity > 1), glowLit = L.blinkGlow.filter((g) => g.visible);
      for (const g of glowLit) R.minGlow = Math.min(R.minGlow, g.scale.x);
      if (!a.blinker) { R.nonBlinkN++; if (lampLit || glowLit.length) R.nonBlinkLit++; continue; }
      R.blinkN++; if (a.player) R.playerBlinkN++; else R.trafficBlinkN++;
      if (edge) { R.blinkBoundary++; continue; }
      const side = a.blinker === "right" ? 1 : -1;
      if (glowLit.some((g) => g.userData.side !== side)) R.wrongSide++;
      if (lit) { R.blinkLit++; if (a.player) R.playerBlinkLit++; }
      if ((glowLit.length > 0) !== lit || lampLit !== lit) R.blinkWrong++;
      if (lampLit) R.lampOn++; else R.lampOff++;
    }
  };
  const r = await drive35(esOf(seed), { low: true, frames, hook, keyAt, onScene: (sc) => { R.scn = sc; } });
  R.frames = r.frames;
  return R;
}
const sum = (a) => a.reduce((x, y) => x + y, 0), mn = (a) => Math.min(...a), mx = (a) => Math.max(...a);
const sumColour = (B) => sum(B.meshes.filter((m) => m.visible).map((m) => { const c = m.geometry.attributes.color.array; let s = 0; for (let i = 0; i < c.length; i++) s += c[i]; return s; }));

/* The pixel span of a world length `len` (m) at the world point (x, y, z), across the camera's right, in CSS px on the W-wide screen. */
function spanPx(camera, [x, y, z], len) {
  const e = camera.matrixWorld.elements, right = new THREE.Vector3(e[0], e[1], e[2]), V = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const a = new THREE.Vector3(x, z, y).applyMatrix4(V), b = new THREE.Vector3(x, z, y).addScaledVector(right, len).applyMatrix4(V);
  return (Math.hypot(b.x - a.x, b.y - a.y) / 2) * W;
}

export async function lightChecks(check) {
  const day = seedOf("day"), dusk = seedOf("dusk"), night = seedOf("night");
  console.log("  35.0 THE RUNS: the game's own loop at night, at dusk and by day, the low camera, the Fastback, traffic around, the player signalling right from frame 12 at night and by day");
  check(day && dusk && night, `the case arose: a seed for each time of day (day ${day}, dusk ${dusk}, night ${night})`);
  check(BEAM_STRENGTH.night === 1 && BEAM_STRENGTH.dusk === 0.5 && BEAM_STRENGTH.day === 0, "the strengths are the spec's: night 1, dusk 0.5, day none  [Jay's spec, restated]");
  const N = await collect("night", night, { keyAt: { 12: "e" } }), D = await collect("dusk", dusk), Y = await collect("day", day, { keyAt: { 12: "e" } });
  console.log(`        frames drawn: night ${N.frames}, dusk ${D.frames}, day ${Y.frames}; vehicle-frames within 160 m of the camera: ${N.vehInReach}, ${D.vehInReach}, ${Y.vehInReach}  [M, this run]`);

  /* ---- 35.1 beams ---- */
  console.log("  35.1 THE BEAMS ON THE ROAD, IN 3D: a mesh a vehicle, from beam.js's own beamsOf and litPolygon, on the road, cut by the other vehicles, by night and half by dusk and none by day");
  check(N.frames >= 90 && N.expected >= 300, `the case arose: ${N.frames} night frames, ${N.expected} vehicle-frames in reach (at least 300)  [M, this run]`);
  check(N.missing === 0 && N.playerMissing === 0, `NIGHT, LOW CAM: the scene holds a beam mesh for the player's car and for every vehicle within 160 m on every frame (${N.expected} vehicle-frames, ${N.missing} without one, the player's ${N.playerMissing})  [M, this run]`);
  const roadZ = N.scn.roads.flatMap((r) => (r.road ?? r).pts).map((q) => q.z ?? 0);
  console.log(`        the road under the beams has z from ${mn(roadZ).toFixed(2)} to ${mx(roadZ).toFixed(2)} m over ${roadZ.length} centre points [M, this run]; ${N.vtxN} beam vertices sampled, ${N.roadN} within 12 m of a road point, the worst height above that road ${N.roadDev.toFixed(3)} m`);
  check(N.roadN >= 500 && mx(roadZ) - mn(roadZ) >= 0, `the case arose: ${N.roadN} beam vertices were compared with the road under them (at least 500)  [M, this run]`);
  check(N.roadDev <= 0.1, `every sampled beam vertex lies within 0.1 m of the road surface (worst ${N.roadDev.toFixed(3)} m over ${N.roadN} vertices)  [M, this run; the bar is the spec's]`);
  check(N.polyBeams >= 5 && N.droppedCells > 0 && N.noPoly > 0, `the case arose: ${N.polyBeams} sampled beams had another vehicle in reach (a lit polygon) and ${N.noPoly} had none; ${N.droppedCells} cells were left out for shadow  [M, this run]`);
  check(N.vtxOut === 0, `every vertex of every sampled beam that has a lit polygon lies inside it (${N.vtxN} vertices of ${N.polyBeams + N.noPoly} beams, ${N.vtxOut} outside)  [M, this run]`);
  check(Y.vehInReach >= 300 && Y.frames >= 90, `the case arose: ${Y.vehInReach} vehicle-frames in reach by day over ${Y.frames} frames  [M, this run]`);
  check(Y.shown === 0 && Y.beamsVisible === 0, `BY DAY no beam is built or drawn (${Y.shown} built, ${Y.beamsVisible} visible, over ${Y.frames} frames)`);
  check(D.frames >= 90 && D.beamsVisible > 100 && N.maxR > 0 && D.maxR > 0, `the case arose: beams at dusk (${D.beamsVisible} beam-frames) and at night (${N.beamsVisible}), with light in them (peak ${D.maxR.toFixed(3)} and ${N.maxR.toFixed(3)})  [M, this run]`);
  check(Math.abs(D.maxR / N.maxR - 0.5) < 1e-6, `DUSK'S IS HALF OF NIGHT'S: the brightest vertex of a dusk beam is ${D.maxR.toFixed(4)} and of a night beam ${N.maxR.toFixed(4)}, a ratio of ${(D.maxR / N.maxR).toFixed(6)}  [M, this run]`);
  const sn = N.snap;
  const B1 = newBeams(new THREE.Group()), B2 = newBeams(new THREE.Group());
  updateBeams(B1, sn.world, sn.poses, 1, sn.cam, 400); updateBeams(B2, sn.world, sn.poses, 0.5, sn.cam, 400);
  check(sumColour(B1) > 0 && B1.shown >= 10, `the case arose: one frame's beams, ${B1.shown} of them, carry light (${sumColour(B1).toFixed(1)})  [M, this run]`);
  check(Math.abs(sumColour(B2) / sumColour(B1) - 0.5) < 1e-6, `the same frame at strength 0.5 carries exactly half the light of strength 1 (${sumColour(B2).toFixed(2)} against ${sumColour(B1).toFixed(2)})  [M, this run]`);
  /* the brightness shape */
  const S = N.shape;
  check(S && S.rows >= 8, `the case arose: an unshadowed beam of ${S?.rows ?? 0} rows was found on a night frame`);
  const cen = S.centre;
  check(cen[0] === mx(cen) && cen.every((v, i) => i === 0 || v < cen[i - 1] + 1e-9) && cen[0] > cen[Math.floor(cen.length / 2)] && cen[cen.length - 1] === 0, `the beam is brightest just ahead of the lamps and falls to nothing at the reach (centre line ${cen[0].toFixed(3)} at the nose, ${cen[Math.floor(cen.length / 2)].toFixed(3)} half way, ${cen[cen.length - 1].toFixed(3)} at the tip, never rising)  [M, this run]`);
  check(S.centre1 > S.edge1 * 2, `and brighter on the centre line than at the edges, so it reads as two lamps' throw (centre ${S.centre1.toFixed(3)}, edge ${S.edge1.toFixed(3)} one row out)  [M, this run]`);
  /* the shadow: a car placed in another's beam leaves the road behind it unlit */
  const me = sn.poses.find((a) => a.player), mine = beamsOf(sn.world, [me])[0], at = (i) => mine.pts[i], lone = [me];
  const extra = { id: "synthetic-in-the-beam", x: at(7).x, y: at(7).y, z: at(7).z, heading: (at(7).h * 180) / Math.PI, length: 4.5, width: 1.8, height: 1.5, n: 0 };
  const alone = newBeams(new THREE.Group()), shaded = newBeams(new THREE.Group());
  updateBeams(alone, sn.world, lone, 1, sn.cam, 400); updateBeams(shaded, sn.world, [...lone, extra], 1, sn.cam, 400);
  const pm = (B) => B.meshes[0], triA = trianglesOf(pm(alone)), triS = trianglesOf(pm(shaded));
  console.log(`        the player's beam is ${mine.reach.toFixed(0)} m (${mine.pts.length} points, ${mine.mode}); a car stands ${Math.hypot(extra.x - mine.nose.x, extra.y - mine.nose.y).toFixed(1)} m ahead of its nose [M, this run]`);
  check(mine.reach >= 34 && Math.hypot(extra.x - mine.nose.x, extra.y - mine.nose.y) < mine.reach - 20, `the case arose: that car is inside the beam's reach, with the road behind it in reach too (the beam ${mine.reach.toFixed(0)} m, the car ${Math.hypot(extra.x - mine.nose.x, extra.y - mine.nose.y).toFixed(0)} m ahead)  [M, this run]`);
  check([11, 15].every((i) => coveredBy(triA, at(i).x, at(i).y)) && coveredBy(triS, at(3).x, at(3).y), `the case arose: with nobody in it the beam covers the road 22 and 30 m ahead of the nose; with the car 14 m ahead the road 6 m ahead, before it, is still covered  [M, this run]`);
  check([11, 15].every((i) => !coveredBy(triS, at(i).x, at(i).y)), `THE ROAD BEHIND A CAR IN THE BEAM IS UNLIT: the points 22 and 30 m along the centre line are covered by no drawn triangle with the car in the beam  [M, this run]`);

  /* ---- 35.2 lamps ---- */
  console.log("  35.2 LAMPS THAT READ AS LAMPS: head and tail glows at night and dusk, a running tail lit, braking brighter and bigger, nothing new by day");
  check(N.tailOn >= 500 && D.tailOn >= 500 && N.runG.length > 0 && N.brkG.length > 0, `the case arose: ${N.tailOn} vehicle-frames at night and ${D.tailOn} at dusk with tail glows; at night ${N.runG.length} running and ${N.brkG.length} braking  [M, this run]`);
  check(N.tailOff === 0 && D.tailOff === 0, `AT NIGHT AND DUSK every vehicle drawn has both tail glows visible (night ${N.tailOff} without, dusk ${D.tailOff})  [M, this run]`);
  check(mn(N.brkG) > mx(N.runG) && mn(N.brkE) > mx(N.runE), `BRAKING IS BRIGHTER AND BIGGER: the weakest braking glow (opacity times area) is ${mn(N.brkG).toFixed(3)} against the strongest running one ${mx(N.runG).toFixed(3)}, and the weakest braking lamp's emissive ${mn(N.brkE)} against the strongest running lamp's ${mx(N.runE)}  [M, this run]`);
  check(mn(N.runE) >= 1 && mn(D.runE) >= 1, `A RUNNING TAIL IS LIT, NOT A DAYTIME LAMP: its emissive at night is at least ${mn(N.runE)} and at dusk ${mn(D.runE)} (the bar 1.0, a lamp well clear of the old 0.25) [invented, for Jay]; the numbers chosen: running ${mn(N.runE)}, braking ${mn(N.brkE)}, glow ${mn(N.runG).toFixed(2)} against ${mn(N.brkG).toFixed(2)}  [M, this run]`);
  check(Y.tailOff >= 500 && Y.runE.length > 0, `the case arose: ${Y.tailOff} vehicle-frames by day, ${Y.runE.length} of them running`);
  check(Y.tailOn === 0 && Y.headOn === 0, `BY DAY no tail or head glow is visible (${Y.tailOn} and ${Y.headOn} vehicle-frames over ${Y.tailOff})`);
  check(Y.runE.every((v) => v === 0.25) && Y.brkE.every((v) => v === 2.6), `and by day a running tail stays unlit as it was (emissive 0.25, ${Y.runE.length} frames) and braking stays as it was (2.6, ${Y.brkE.length} frames)  [the old values restated]`);
  check(N.headOn >= 500 && D.headOn >= 500 && N.headOff === 0 && D.headOff === 0, `HEAD GLOWS show at night and at dusk on every vehicle (night ${N.headOn}, dusk ${D.headOn} vehicle-frames, ${N.headOff + D.headOff} without)  [M, this run]`);
  check(N.poolBrake > 0 && D.poolBrake >= 0 && N.poolBrakeOff === 0 && N.poolRunOn === 0 && D.poolRunOn === 0 && Y.poolBrake === 0 && Y.poolRunOn === 0, `THE RED POOL lies behind a braking vehicle at night (${N.poolBrake} vehicle-frames, ${N.poolBrakeOff} braking ones without), behind none that is running (${N.poolRunOn} night, ${D.poolRunOn} dusk) and by day on none (${Y.poolBrake + Y.poolRunOn})  [M, this run]`);

  /* ---- 35.3 indicators ---- */
  console.log("  35.3 INDICATORS THAT CANNOT BE MISSED: a larger lamp and a pulsing glow at the same 1.5 Hz, day and night, the player's own the same, and big enough on the screen");
  for (const [R, name] of [[N, "night"], [Y, "day"]]) {
    check(R.blinkLit > 10 && R.blinkN - R.blinkLit > 10 && R.playerBlinkN > 20 && R.playerBlinkLit > 5, `the case arose, ${name}: ${R.blinkN} vehicle-frames blinking (the player's ${R.playerBlinkN}), ${R.blinkLit} of them in the lit phase and ${R.blinkN - R.blinkLit - R.blinkBoundary} in the dark one; ${R.trafficBlinkN} were the traffic's  [M, this run]`);
    check(R.blinkWrong === 0 && R.wrongSide === 0, `${name.toUpperCase()}: a blinking car's amber lamp and glow are on exactly when 1.5 Hz at its own phase says (the first third of each 2/3 s, the stagger the car's number mod 7 times 0.09 s), on its own side only, the player's included (${R.blinkWrong} wrong of ${R.blinkN - R.blinkBoundary}; ${R.wrongSide} on the wrong side)  [M, this run]`);
    check(R.nonBlinkN > 500, `the case arose, ${name}: ${R.nonBlinkN} vehicle-frames with no indicator on`);
    check(R.nonBlinkLit === 0, `${name.toUpperCase()}: a car that is not blinking has no amber lamp or glow lit (${R.nonBlinkLit} of ${R.nonBlinkN} vehicle-frames)  [M, this run]`);
  }
  /* the rate, stated apart from the frames: a fabricated car sampled every 10 ms for 4 s */
  const scene0 = new THREE.Scene(), A0 = newActors(scene0);
  const pose = (n, blinker, extra2 = {}) => ({ id: `c${n}`, n, x: 0, y: 0, z: 0, heading: 0, length: 4.5, width: 1.8, height: 1.5, kind: "car", blinker, brakeLamp: false, ...extra2 });
  const trace = (n) => { const out = []; for (let i = 0; i < 400; i++) { const t = 10 + i * 0.01; updateActors(A0, [pose(n, "left")], t); const e = A0.byId.get(`c${n}`); out.push(e.lamps.blinkGlow.some((g) => g.visible) && e.lamps.blink.some((b) => b.material.emissiveIntensity > 1)); } return out; };
  const t3 = trace(3), t4 = trace(4), rises = (a) => a.filter((v, i) => v && i > 0 && !a[i - 1]).length, on3 = t3.filter(Boolean).length / t3.length;
  check(rises(t3) >= 5 && rises(t3) <= 7 && Math.abs(on3 - 0.5) < 0.02, `1.5 HZ: a car blinking for 4 s is lit in ${rises(t3)} separate bursts (1.5 Hz is 6 in 4 s), for ${(on3 * 100).toFixed(0)}% of the time  [M, this run]`);
  check(t3.some((v, i) => v !== t4[i]) && t3.filter((v, i) => v !== t4[i]).length > 5, `and the stagger by the car's number is kept: cars 3 and 4 differ in ${t3.filter((v, i) => v !== t4[i]).length} of ${t3.length} samples (about 0.09 s of each 2/3 s)  [M, this run]`);
  /* the glow's pulse, measured on the real run: its size changes while it is lit */
  const sizes = []; for (let i = 0; i < 70; i++) { updateActors(A0, [pose(3, "left")], 10 + i * 0.01); const g = A0.byId.get("c3").lamps.blinkGlow.find((q) => q.visible); if (g) sizes.push(g.scale.x); }
  check(sizes.length > 10 && mx(sizes) - mn(sizes) > 0.1, `THE GLOW PULSES with the blink: while lit its size runs from ${mn(sizes).toFixed(2)} to ${mx(sizes).toFixed(2)} m  [M, this run]`);
  /* the size on the screen */
  const lead = (await import("../../src/iso/chase.js")).LEAD_MAX;
  const ks = CAR_IDS.map((id) => ({ id, k: endlessZoom(W, H, lead, zoomFor(W, H, lead, 0.55, 30), CARS[id].top) })), widest = ks.reduce((a, b) => (b.k < a.k ? b : a));
  const cam1 = newCamera(); applyView(cam1, { k: widest.k, cam: { x: 0, y: 0, z: 0 }, rot: 0, size: { w: W, h: H } });
  const smallest = mn(sizes), p1 = spanPx(cam1, [0, 0, 0.6], smallest), box1 = spanPx(cam1, [0, 0, 0.6], 0.34);
  console.log(`        THE USUAL CAMERA AT ITS WIDEST (the ${CARS[widest.id].name} at its top, k ${widest.k.toFixed(3)} px per metre per axis): the smallest lit glow, ${smallest.toFixed(2)} m, spans ${p1.toFixed(1)} CSS px (${(p1 * 2).toFixed(1)} device px at 2x); the lamp box alone, 0.34 m, ${box1.toFixed(1)} (${(box1 * 2).toFixed(1)})  [M, this run]`);
  check(p1 * 2 >= 6, `ON THE SCREEN, USUAL CAMERA: the lit indicator (glow) spans at least 6 px on a 412 x 915 phone at 2x at Endless's widest zoom: ${(p1 * 2).toFixed(1)} device px (${p1.toFixed(1)} CSS px)  [M, this run; the bar the spec's, "invented, for Jay"; read in device pixels, which is what "at 2x" says]`);
  const cam2 = newLowCamera(); applyLowView(cam2, { car: { x: 0, y: 0, z: 0 }, heading: 0, size: { w: W, h: H } });
  const lowPx = spanPx(cam2, [30, 0, 0.6], smallest), lowBox = spanPx(cam2, [30, 0, 0.6], 0.34);
  console.log(`        THE LOW CAMERA, a lamp 30 m ahead of the car and 0.6 m up: the smallest lit glow spans ${lowPx.toFixed(1)} CSS px (${(lowPx * 2).toFixed(1)} device px); the lamp box alone ${lowBox.toFixed(1)} (${(lowBox * 2).toFixed(1)})  [M, this run]`);
  check(lowPx * 2 >= 10, `ON THE SCREEN, LOW CAM: the lit indicator spans at least 10 px at 30 m on a 412 x 915 phone at 2x: ${(lowPx * 2).toFixed(1)} device px (${lowPx.toFixed(1)} CSS px)  [M, this run; the bar the spec's, "invented, for Jay"]`);

  /* ---- 35.4 the horn's answer ---- */
  console.log("  35.4 THE HORN'S ANSWER: a \"!\" over a honked driver who has noticed, an arrow while their change for the horn is under way, nothing over anybody else on any tick");
  const H4 = await hornRuns(check);
  /* the scene graph: a cue on a pose is a sprite over the car, of the right material, the right way round on the screen, and gone with the cue */
  const sceneC = new THREE.Scene(), AC = newActors(sceneC);
  const cp = (cue, extra2 = {}) => ({ ...pose(9, null), heading: 90, hornCue: cue, ...extra2 });
  const seenMat = (cue) => { updateActors(AC, [cp(cue)], 10); const sp = AC.byId.get("c9").lamps.cue; return sp && sp.visible ? sp.material.userData.cue : null; };
  AC.right = [1, 0, 0];   // the camera's right is east (three's +x); the car faces south (+y), so its right of travel is west
  const m1 = seenMat({ kind: "notice" }), m2 = seenMat({ kind: "over", dir: 1 }), m3 = seenMat({ kind: "over", dir: -1 }), m4 = seenMat(null);
  check(m1 === "notice" && m2 === "arrowBack" && m3 === "arrow" && m4 === null, `THE SPRITE over a car: a notice is the "!" (${m1}); a change to the car's right, when the car faces south and the camera's right is east, is an arrow pointing left on the screen (${m2}) and to its left one pointing right (${m3}); no cue and the sprite is gone (${m4})  [M, this run]`);
  const spy = AC.byId.get("c9").lamps.cue.position.y;
  check(spy > 1.5 && spy < 3, `the sprite is above the car's roof (${spy.toFixed(2)} m up, a 1.5 m car)  [M, this run]`);
  /* the game's own loop with real honks (the H key, as the keyboard sends it): what the stage is given and what it shows, in the low camera */
  const W2 = { vis: 0, notice: 0, over: 0, noPose: 0, posesCued: 0, posesShown: 0, badMat: 0, wrongWay: 0, strays: 0 };
  for (const seed of [1, 2, 3]) {
    const hook = (stage, p, camera) => {
      if (!p) return;
      const cued = new Map(p.actors.filter((a) => a.hornCue).map((a) => [a.id, a.hornCue]));
      W2.posesCued += cued.size;
      for (const [id, e] of stage.actors.byId) {
        const sp = e.lamps?.cue, shown = !!(sp && sp.visible && e.root.visible), c = cued.get(id);
        if (shown) { W2.vis++; if (!c) W2.strays++; }
        if (c && !shown) W2.noPose++;
        if (!c || !shown) continue;
        W2.posesShown++;
        const m = sp.material.userData.cue;
        if (c.kind === "notice") { W2.notice++; if (m !== "notice") W2.badMat++; continue; }
        W2.over++;
        const a = p.actors.find((q) => q.id === id), h = (a.heading * Math.PI) / 180, V = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const o = new THREE.Vector3(a.x, a.z ?? 0, a.y).applyMatrix4(V), q2 = new THREE.Vector3(a.x - Math.sin(h) * 3 * c.dir, a.z ?? 0, a.y + Math.cos(h) * 3 * c.dir).applyMatrix4(V);
        const wantRight = q2.x > o.x;   // the car's move over, projected through the real camera
        if ((m === "arrow") !== wantRight || (m !== "arrow" && m !== "arrowBack")) W2.wrongWay++;
      }
    };
    await drive35(esOf(seed), { low: true, frames: 260, hook, keyAt: { 3: "h", 40: "h", 80: "h", 120: "h", 160: "h", 200: "h" } });
  }
  console.log(`        THE LOOP, 3 seeds x 260 frames, the H key six times each: ${W2.posesCued} cue-frames handed to the stage, ${W2.posesShown} shown as sprites ("!" ${W2.notice}, arrows ${W2.over}), ${W2.strays} sprites over a car with no cue  [M, this run]`);
  check(W2.notice >= 10, `CASE AROSE: in the game's own loop a honked driver's "!" was drawn (${W2.notice} frames; arrows ${W2.over})  [M, this run]`);
  check(W2.noPose === 0 && W2.strays === 0 && W2.badMat === 0, `EVERY cue handed to the stage is a sprite over that car and every sprite over a car has a cue (${W2.noPose} missing, ${W2.strays} strays, ${W2.badMat} of the wrong picture)  [M, this run]`);
  check(W2.over === 0 || W2.wrongWay === 0, `and an arrow points the way the car moves on the real camera's screen (${W2.wrongWay} of ${W2.over} frames wrong; ${W2.over === 0 ? "no change under way in this run, so the line is carried by the horn runs above" : "the case arose"})  [M, this run]`);

  /* ---- 35.5 the looks, and the sim untouched ---- */
  console.log("  35.5 THE LOOKS AND THE SIM: the top-down 3D look has the mesh and no overlay beams, the plain 2D look keeps its overlay, and the sim is the base's tick for tick");
  const fillsOf = (log) => log.fills.filter((f) => f.startsWith("rgba(255,236,176,")).length;
  const seenIn = async (time, { low, gl }) => { const log = { fills: [] }; let shown = 0, frames = 0; await drive35(esOf(seedOf(time)), { low, gl, log, frames: 60, hook: (stage, p) => { if (p) { shown += stage.beams.shown; frames++; } } }); return { fills: fillsOf(log), shown, frames }; };
  const td = await seenIn("night", { low: false, gl: {} }), lw = await seenIn("night", { low: true, gl: {} }), pl = await seenIn("night", { low: false, gl: null }), tdDay = await seenIn("day", { low: false, gl: {} }), plDay = await seenIn("day", { low: false, gl: null });
  console.log(`        night, 60 frames: top-down 3D ${td.shown} beam meshes and ${td.fills} overlay fills; low cam ${lw.shown} and ${lw.fills}; plain 2D ${pl.fills} overlay fills; by day: top-down 3D ${tdDay.shown} meshes, plain 2D ${plDay.fills} fills  [M, this run]`);
  check(td.frames >= 50 && td.shown > 100 && lw.shown > 100, `the case arose: the top-down 3D look builds beam meshes at night (${td.shown} beam-frames) as the low camera does (${lw.shown})  [M, this run]`);
  check(td.fills === 0 && lw.fills === 0, `THE TWO 3D CAMERAS show the same light and the 2D overlay no longer paints beams over either (${td.fills} and ${lw.fills} overlay beam fills)  [M, this run]`);
  check(pl.fills > 100 && plDay.fills === 0 && tdDay.shown === 0, `THE PLAIN 2D LOOK keeps the overlay (${pl.fills} beam fills at night, ${plDay.fills} by day), and the 3D look builds none by day (${tdDay.shown})  [M, this run]`);
  const { fingerprints } = await import("./slice35-fp.mjs");
  const gold = JSON.parse(read("tools/lib/slice35-golden.json")), now = fingerprints();
  check(Object.keys(gold).length === 6 && Object.keys(gold).every((k) => k.startsWith("null-") || k.startsWith("fastback-")), `the case arose: the baseline holds ${Object.keys(gold).length} fingerprints, three seeds of \`car: null\` and three of the Fastback  [tools/lib/slice35-golden.json]`);
  const nulls = Object.keys(gold).filter((k) => k.startsWith("null-")), backs = Object.keys(gold).filter((k) => k.startsWith("fastback-"));
  check(nulls.length === 3 && nulls.every((k) => now[k] === gold[k]), `UNTOUCHED: Endless seeds 1 to 3 with \`car: null\`, 600 ticks of the swimmer, the hash of every car's place, speed, route, lane change, horn and placement and the player's equals the one the base commit 7e8fcef printed, on all ${nulls.length}  [M, this run and the baseline's]`);
  /* REBAKED AT SLICE 33 AMENDMENT 2 (the merge, 10 December): the Fastback's three hashes are the ones printed on the merged tree. Slice 33 changed what a car's run sends the sim (the controller's wheel, no lane assist, no side-step), so a Fastback run is a different run by intent; the
     three `car: null` hashes above did not move, and that partition is the evidence the change was confined to a car's run. Before the rebake the Fastback's were 8be79d82, 84eff540 and 7c6739c5 [M, tools/lib/slice35-fp.mjs on a7cd4c5]. */
  check(backs.length === 3 && backs.every((k) => now[k] === gold[k]), `and the Fastback's runs are the merged tree's (rebaked at slice 33, the controller): the hash equals the one held in tools/lib/slice35-golden.json on all ${backs.length}  [M, this run and the rebake]`);
  return { N, D, Y, H4, widest, p1, lowPx, W2, td, lw, pl };
}

/* ------------------------------------------------------------------ the horn, over real runs with honks */
export async function hornRuns(check) {
  const out = { honks: 0, noticed: 0, arrows: 0, strayNotice: 0, strayArrow: 0, unhonkedTicks: 0, earlyNotice: 0, arrowNoLc: 0, arrowMissing: 0, wrongDir: 0, dirN: 0, afterArrow: 0, openAfter: 0, longest: 0, late: 0, tooLong: 0, sawBefore: 0, perSeed: [] };
  for (const seed of [1, 2, 3]) {
    let es = withLowCam(newEndless(seed, { car: "fastback" })); const pol = swimmer({ car: CARS.fastback }), honked = new Map(), done = new Map(), runs = new Map(), noticeTicks = new Map(), arrowOf = new Map();
    let lastPress = -99, prevHonk = null;
    for (let i = 0; i < 2400 && !es.end; i++) {   // 120 s
      const tgt = hornTargetOf(es.world, es.me), press = !!tgt && es.horn.n > 0 && es.world.t - lastPress >= 2.5;
      if (press) lastPress = es.world.t;
      es = enTick(es, { ...pol(es), horn: press });
      if (es.me.honkAt != null && es.me.honkAt !== prevHonk) { prevHonk = es.me.honkAt; if (es.me.honkTo) { honked.set(es.me.honkTo, [...(honked.get(es.me.honkTo) ?? []), es.me.honkAt]); out.honks++; } }
      const w = es.world, byId = new Map(w.actors.map((a) => [a.id, a])), poses = w.actors.filter((a) => !a.player && !a.shadow).map((a) => ({ id: a.id, x: 0, y: 0 }));
      const cued = withCues(poses, w, byId, done), cueOfId = new Map(cued.filter((q) => q.hornCue).map((q) => [q.id, q.hornCue]));
      for (const a of w.actors) {
        if (a.player || a.shadow) continue;
        const c = cueOfId.get(a.id) ?? null, hs = honked.get(a.id) ?? [], last = hs.filter((t) => t <= w.t).at(-1);
        if (last === undefined) { out.unhonkedTicks++; if (c) { if (c.kind === "notice") out.strayNotice++; else out.strayArrow++; } continue; }
        const since = w.t - last;
        if (since < 0.35 - 1e-9) { out.sawBefore++; if (c?.kind === "notice") { out.earlyNotice++; (out.early ??= []).push({ seed, id: a.id, t: +w.t.toFixed(3), since: +since.toFixed(3), hs, hornAt: a.hornAt, c }); } }
        if (c?.kind === "notice") { out.noticed++; noticeTicks.set(`${a.id}@${last}`, (noticeTicks.get(`${a.id}@${last}`) ?? 0) + 1); if (done.get(a.id) === a.hornAt && arrowOf.has(`${a.id}@${last}`)) out.afterArrow++; }
        if (c?.kind === "over") { out.arrows++; arrowOf.set(`${a.id}@${last}`, true); if (!a.lc?.horn) out.arrowNoLc++; }
        const under = a.lc?.horn && w.t < a.lc.t0 + a.lc.T;
        if (arrowOf.has(`${a.id}@${last}`) && !under && hornWanted(w, a)) out.openAfter++;
        if (under && c?.kind !== "over") out.arrowMissing++;
        if (under) {
          const key = `${a.id}@${a.lc.t0}`, p = poseOf(w, a), q = poseOf(w, { ...a, lc: null }), r = runs.get(key) ?? { id: a.id, dir: c?.dir, p0: p, q0: q, h: p.rot ?? 0 };
          r.p1 = p; r.q1 = q; r.dir = r.dir ?? c?.dir; runs.set(key, r);
        }
      }
    }
    for (const r of runs.values()) { /* REVISED AT SLICE 33 AMENDMENT 2 (the merge with slice 33, 10 December): the displacement is read AGAINST THE ROAD, the same car's pose with the change taken off (q: on its own route's line) over the same ticks subtracted, because on a bend the road itself moves a car sideways of its
           starting heading (car-124, seed 2: 3.96 m the wrong way for a change 3.6 m to the left, on a road that bends 7.5 m over the 95 m it takes) [M, tools/scratch/hdbg.mjs]; the pose-minus-line is 3.61, -3.60 and -3.60 on the three changes the run holds. The sign test is the same. */
      const h = (r.h * Math.PI) / 180, d = (r.p1.x - r.p0.x - (r.q1.x - r.q0.x)) * -Math.sin(h) + (r.p1.y - r.p0.y - (r.q1.y - r.q0.y)) * Math.cos(h); if (Math.abs(d) > 1) { out.dirN++; if (Math.sign(d) !== r.dir) out.wrongDir++; } }
    for (const v of noticeTicks.values()) { out.longest = Math.max(out.longest, v * DT); if (v * DT > 4 + 2 * DT) out.tooLong++; }
    out.perSeed.push({ seed, honks: [...honked.values()].reduce((s, a) => s + a.length, 0), changes: runs.size });
  }
  console.log(`        3 seeds x 120 s with the swimmer honking at the car ahead whenever it has a charge (2.5 s apart at most): ${out.honks} honks, ${out.noticed} tick-cues of "!" and ${out.arrows} of an arrow, ${out.dirN} horn lane changes measured; the longest "!" ${out.longest.toFixed(2)} s; per seed ${JSON.stringify(out.perSeed)}  [M, this run]`);
  check(out.honks >= 6 && out.noticed >= 20 && out.arrows >= 5 && out.dirN >= 1, `CASE AROSE: a honked driver noticed (${out.noticed} cue-ticks of "!" over ${out.honks} honks) and one moved over (${out.arrows} cue-ticks of an arrow, ${out.dirN} changes measured)  [M, this run]`);
  check(out.unhonkedTicks > 5000 && out.sawBefore >= 10, `CASE AROSE for the negatives: ${out.unhonkedTicks} actor-ticks of cars that were never honked, ${out.sawBefore} of honked cars in the 0.35 s before they could have noticed  [M, this run]`);
  check(out.strayNotice === 0 && out.strayArrow === 0, `NEITHER cue is over a car that was never honked on any tick (${out.strayNotice} "!" and ${out.strayArrow} arrows over ${out.unhonkedTicks} actor-ticks)  [M, this run]`);
  if (out.early) console.log(`        first early cues: ${JSON.stringify(out.early.slice(0, 3))}`);
  check(out.earlyNotice === 0, `NO \"!\" is shown over a honked car before it can have noticed (REACTION_FLOOR, 0.35 s, restated; an arrow in those ticks is a change for an EARLIER honk still under way, car-108 seed 2 was honked twice 2.5 s apart, and is tested by the line below): ${out.earlyNotice} of ${out.sawBefore} actor-ticks  [M, this run]`);
  check(out.arrowNoLc === 0 && out.arrowMissing === 0, `THE ARROW appears exactly while the driver's own change for the horn (\`lc.horn\`) is under way: ${out.arrowNoLc} arrows without it, ${out.arrowMissing} change-ticks without an arrow  [M, this run]`);
  check(out.wrongDir === 0, `and points the way the car goes: of ${out.dirN} horn changes, ${out.wrongDir} moved the car the other way along its right of travel than the arrow said (the displacement of the pose over the change, more than 1 m)  [M, this run]`);
  check(out.tooLong === 0 && out.longest > 0.2, `the "!" shows for the noticed window only: no run of it is longer than the 4 s of the want (the longest ${out.longest.toFixed(2)} s)  [M, this run]`);
  check(out.openAfter > 0, `the case arose: with the arrow over, the sim's own want was still open for ${out.openAfter} actor-ticks (hornWanted true, the change done)  [M, this run]`);
  check(out.afterArrow === 0, `and when the change completes the "!" does not come back for the same honk (${out.afterArrow} "!" ticks after an arrow, for the same honk)  [M, this run]`);
  return out;
}
