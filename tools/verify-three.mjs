/* =====================================================================
   THE 3D LOOK'S CHECK (WORK-game-slice16 section 3). Headless, no WebGL: the scene graph is built without a renderer, and what a GPU would draw is read off
   the graph. It cannot say how anything LOOKS; it says that the 3D world is the 2D one's world.

   1. THE CAMERA is today's camera: across every round map, at the rotations the game uses, a grid of world points at z 0 and z 6 lands within 1 px of
      iso/project.js `viewOf` [M, the worst error is printed].
   2. THE WORLD: the signal heads are the count and the positions the 2D look's own check states (restated here from the sign, as tools/lib/game-look-check.mjs
      does), within 5 cm; every road ribbon and every junction of the map has its mesh.
   3. THE ACTORS: every vehicle and person of the world has exactly one mesh, at its pose within 1 cm and its heading within 0.5 degrees, a leaning body
      included; nothing else is shown.
   4. THE LIGHTS: at 20 sampled ticks the lit lens of each head is the one lightAt returns (the call the 2D look lights it by), the arrow lens likewise, and a
      signal's stop line is in movementLight's colour.

   Every negative assertion carries its own line asserting the case arose.
   ===================================================================== */
import * as THREE from "three";
import { TYPES, SIGNAL_TYPES, MERGE_TYPES } from "../src/game/rounds.js";
import { toDecision } from "../src/game/round.js";
import { frameCamera, decisionFrame } from "../src/game/stage.js";
import { viewOf } from "../src/iso/project.js";
import { newChase, UP_HEADING } from "../src/iso/chase.js";
import { newCamera, applyView, screenOf } from "../src/game/three/view.js";
import { buildWorld, setLights, LENS_OFF, SIGNAL_LINE } from "../src/game/three/world.js";
import { newActors, updateActors } from "../src/game/three/actors.js";
import { loadMap } from "../src/map/load.js";
import { sidewalksOf } from "../src/map/sidewalks.js";
import { junctionsOf } from "../src/sim/graph.js";
import { poseOf, step } from "../src/sim/crossing.js";
import { pedPose } from "../src/sim/peds.js";
import { walkerPose } from "../src/sim/walkers.js";
import { driverPose, carriedPlayer } from "../src/sim/drive.js";
import { lightAt, arrowAt, movementLight } from "../src/sim/signal.js";

let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
const SIZE = { w: 412, h: 915 };   // a phone [instrument, the game-look check's own]
const ALL = [...TYPES, ...SIGNAL_TYPES, ...MERGE_TYPES];
const SEEDS = 3;

/* ---- the scenes: every round type's freeze, three seeds each ---- */
const rounds = [];
for (const type of ALL) {
  const seeds = [...type.pools.now, ...type.pools.wait].slice(0, SEEDS);
  for (const seed of seeds) {
    const rs = toDecision(type, seed, type.cars);
    if (!rs) continue;
    const loaded = loadMap(type.map());
    /* the static parts as apps/MapRoad.jsx sceneFor makes them (that file is JSX, which Node cannot load) */
    const scene = { roads: loaded.roads.map((road) => ({ road, cars: [] })), junctions: junctionsOf(rs.world.course), sidewalks: sidewalksOf(loaded), stops: loaded.stops ?? [],
      props: (loaded.props ?? []).map((p) => ({ x: p.at.x, y: p.at.y, heading: p.heading, l: p.l, w: p.w, h: p.h })) };
    rounds.push({ type, seed, rs, loaded, scene, id: `${type.id}#${seed}` });
  }
}
console.log(`\n  scenes: ${rounds.length} round freezes from ${new Set(rounds.map((r) => r.type.id)).size} types`);
check(rounds.length >= 3 * 4, `EXPOSURE: rounds built to check against (${rounds.length}, at least 12)`);
const types = new Set(rounds.map((r) => r.type.id));
check(types.size === ALL.length, `EXPOSURE: every round type is among them (${types.size} of ${ALL.length})`);

/* ---- 1. THE CAMERA ---- */
console.log("\n1. THE CAMERA IS TODAY'S CAMERA");
{
  const camera = newCamera();
  let worst = 0, points = 0, views = 0;
  const rotsSeen = new Set();
  for (const r of rounds) {
    const p = driverPose(carriedPlayer(r.rs.me, 0), r.rs.world.course), fr = frameCamera(decisionFrame(r.rs), p, SIZE);
    /* the decision camera's rotation, the chase camera's at the player's heading, and the four compass ones */
    const rots = [fr.rot, newChase({ x: p.x, y: p.y, z: 0 }, p.heading).rot, ...[0, 90, 180, 270].map((h) => UP_HEADING - h)];
    for (const rot of rots) for (const k of [fr.k, fr.k * 0.5, fr.k * 2]) {
      const cam = { x: fr.cam.x, y: fr.cam.y, z: 0 }, v = viewOf(k, cam, rot, SIZE);
      applyView(camera, { k, cam, rot, size: SIZE });
      views++; rotsSeen.add(Math.round(rot));
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (const z of [0, 6]) {
        const x = cam.x + i * 8, y = cam.y + j * 8, a = v.P(x, y, z), b = screenOf(camera, SIZE, x, y, z);
        worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1])); points++;
      }
    }
  }
  console.log(`        [M, this run] ${points} points over ${views} views, ${rotsSeen.size} distinct rotations: worst error ${worst.toExponential(2)} px`);
  check(points > 5000 && rotsSeen.size >= 4, `EXPOSURE: the grid is large and the rotations differ (${points} points, ${rotsSeen.size} rotations)`);
  check(worst <= 1, `every world point, at z 0 and z 6, lands within 1 px of projector's (worst ${worst.toExponential(2)} px)`);
  /* the depth axis: a point nearer the eye is in front (a mirror would put it behind) */
  const cam = { x: 0, y: 0, z: 0 };
  applyView(camera, { k: 10, cam, rot: 0, size: SIZE });
  const eye = new THREE.Vector3(1, 1 / Math.cos(Math.PI / 6), 1).normalize();   // iso/project.js TOWARD_EYE in Three's axes (x, z, y)
  check(camera.userData.view.B.dot(eye) > 0.999, `the camera looks along the line of sight, from the eye's side (${camera.userData.view.B.dot(eye).toFixed(4)})`);
}

/* ---- 2. THE WORLD ---- */
console.log("\n2. THE WORLD: HEADS WHERE THE 2D LOOK PUTS THEM, A MESH FOR EVERY ROAD AND JUNCTION");
const worlds = new Map();
{
  let heads = 0, found = 0, arrows = 0, worstPos = 0, roads = 0, roadsMeshed = 0, juncs = 0, juncMeshed = 0, signals = 0, shortOf = 0, signs = 0, counted = 0;
  for (const r of rounds) {
    const w = buildWorld(r.scene);
    worlds.set(r.id, w);
    /* restated from the sign: its heading, the far side across the centre, the lane lines' lateral offsets, the stated heights 3.4 m (pole) and 6.0 m (arm) */
    const want = [];
    for (const j of r.scene.junctions) for (const s of j.signs.filter((q) => q.kind === "signal")) {
      const h = (s.heading * Math.PI) / 180, ux = Math.cos(h), uy = Math.sin(h), lx = Math.sin(h), ly = -Math.cos(h);
      const d = (j.at.x - s.at.x) * ux + (j.at.y - s.at.y) * uy, fx = s.at.x + 2 * d * ux, fy = s.at.y + 2 * d * uy, z = s.at.z ?? 0;
      shortOf += d > 0 ? 1 : 0; signs++;
      const hasArrow = !!j.signal?.arrows?.[s.base];
      const lanes = j.lines.filter((q) => q.kind === "signal" && q.base === s.base).map((l) => ({ l, e: ((l.a.x + l.b.x) / 2 - s.at.x) * lx + ((l.a.y + l.b.y) / 2 - s.at.y) * ly })).filter((q) => q.e > 0);
      if (!lanes.length) continue;
      signals++;
      want.push({ x: fx, y: fy, z: z + 3.4, pole: true, arrow: hasArrow });
      for (const { l, e } of lanes) want.push({ x: fx + lx * e, y: fy + ly * e, z: z + 6.0, pole: false, arrow: l.intent === "left" && hasArrow });
    }
    const got = w.heads.map((q) => q.group.position);   // Three's (x, z, y)
    heads += want.length;
    if (w.heads.length !== want.length) check(false, `${r.id}: a head for the pole and one over each lane of each signalled approach (${w.heads.length} of ${want.length}), and no other`);
    counted += w.heads.length === want.length ? 1 : 0;
    const used = new Set();
    for (const q of want) {
      let best = -1, bd = Infinity;
      got.forEach((p, i) => { if (used.has(i)) return; const d = Math.hypot(p.x - q.x, p.z - q.y, p.y - q.z); if (d < bd) { bd = d; best = i; } });
      if (best >= 0 && bd <= 0.05 && w.heads[best].hd.arrow === q.arrow && w.heads[best].hd.pole === q.pole) { used.add(best); found++; }
      if (best >= 0) worstPos = Math.max(worstPos, bd);
      if (q.arrow) arrows++;
    }
    /* every road ribbon and junction surface has its mesh, with a triangle for each of its segments */
    for (const { road } of r.scene.roads) { roads++; const m = w.roads.find((q) => q.userData.id === road.id && q.userData.segments === road.pts.length - 1 && q.userData.triangles >= 2 * (road.pts.length - 1)); if (m) roadsMeshed++; }
    for (const j of r.scene.junctions) if (j.surface?.length) { juncs++; if (w.junctions.some((q) => q.userData.node === j.node && q.geometry.attributes.position.count >= j.surface.length)) juncMeshed++; }
  }
  console.log(`        [M, this run] ${heads} heads wanted over ${signals} signalled approaches, ${found} found, worst position error ${(worstPos * 100).toFixed(2)} cm; ${roads} roads, ${juncs} junctions`);
  check(signs >= 12 && shortOf === signs, `a signal's own sign is short of the intersection's centre along its travel, so the far side is across it (${shortOf} of ${signs})`);
  check(counted === rounds.length, `every round has a head for the pole and one over each lane of each signalled approach, and no other (${counted} of ${rounds.length} rounds, ${rounds.length - rounds.filter((r) => r.scene.junctions.some((j) => j.signs.some((s) => s.kind === "signal"))).length} with no signal at all)`);
  check(heads >= 12 && signals >= 4, `EXPOSURE: signalled approaches arose in the rounds (${signals} approaches, ${heads} heads)`);
  check(arrows >= 1, `EXPOSURE: a protected-left head arose (${arrows}); its arrow lens is then the fourth on the head`);
  check(found === heads, `every head is where it should be, on its pole at the far right corner or hanging over its lane, with its pole and arrow flags (${found} of ${heads})`);
  check(worstPos <= 0.05, `and within 5 cm (worst ${(worstPos * 100).toFixed(2)} cm)`);
  check(roads >= 10 && juncs >= 10, `EXPOSURE: roads and junctions arose (${roads} roads, ${juncs} junctions)`);
  check(roadsMeshed === roads && juncMeshed === juncs, `every road ribbon (${roadsMeshed} of ${roads}) and every junction (${juncMeshed} of ${juncs}) has its mesh`);
}

/* ---- 3. THE ACTORS ---- */
console.log("\n3. THE ACTORS: ONE MESH EACH, AT ITS POSE");
{
  /* the actors list as actorsOf (apps/MapRoad.jsx) hands drawFrame, restated from the sim's own poses; every third one leans, to prove a lean does not move its place */
  const listOf = (world) => {
    const out = [];
    let i = 0;
    for (const a of world.actors) {
      if (a.shadow) continue;
      const p = poseOf(world, a), lean = i++ % 3 === 0 ? { roll: 0.12, pitch: -0.08, pivot: 0.35 } : null;
      out.push({ id: a.id, n: a.n ?? 0, x: p.x, y: p.y, z: p.z ?? 0, heading: p.rot, colour: a.player ? "#f4f4f2" : a.colour, kind: a.kind, length: p.length, width: p.width, height: p.height, brakeLamp: i % 4 === 0, blinker: i % 5 === 0 ? "left" : null, ...(lean ? { body: lean } : {}) });
    }
    for (const q of world.peds ?? []) out.push({ id: q.id, n: q.look ?? q.n ?? 0, ...pedPose(world, q), ped: true, struck: q.state === "struck" });
    for (const q of world.walkers ?? []) out.push({ id: q.id, n: q.look ?? q.n ?? 0, ...walkerPose(world, q), ped: true });
    return out;
  };
  /* a world with people in it: the freeze, then the sim stepped until somebody is on foot */
  const peopleWorld = (world) => { let w = world; for (let i = 0; i < 40 * 20 && !((w.peds ?? []).length + (w.walkers ?? []).length); i++) w = step(w); return w; };
  let vehicles = 0, people = 0, okOne = 0, total = 0, worstPos = 0, worstHead = 0, extra = 0, leaning = 0, trucks = 0;
  const run = (world, label) => {
    const grp = new THREE.Group(), A = newActors(grp), list = listOf(world);
    updateActors(A, list, world.t);
    const meshes = A.group.children.filter((c) => c.visible && c.userData.kind === "actor");
    for (const a of list) {
      total++; a.ped ? people++ : vehicles++;
      if (a.kind === "truck") trucks++;
      if (a.body) leaning++;
      const mine = meshes.filter((m) => m.userData.id === a.id);
      if (mine.length !== 1) continue;
      const m = mine[0], dx = m.position.x - a.x, dy = m.position.z - a.y, dz = m.position.y - (a.z ?? 0);
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(m.quaternion);
      let dh = (Math.atan2(fwd.z, fwd.x) * 180) / Math.PI - a.heading; dh = ((((dh + 180) % 360) + 360) % 360) - 180;
      const pos = Math.hypot(dx, dy, dz);
      worstPos = Math.max(worstPos, pos); worstHead = Math.max(worstHead, Math.abs(dh));
      if (pos <= 0.01 && Math.abs(dh) <= 0.5) okOne++;
    }
    extra += meshes.filter((m) => !list.some((a) => a.id === m.userData.id)).length + Math.max(0, meshes.length - list.length);
    void label;
  };
  for (const r of rounds) { run(r.rs.world, r.id); }
  const withPeople = rounds.filter((r) => r.type.pools).map((r) => peopleWorld(r.rs.world)).filter((w) => (w.peds ?? []).length + (w.walkers ?? []).length);
  for (const w of withPeople) run(w, "people");
  console.log(`        [M, this run] ${total} road users (${vehicles} vehicles, ${people} people, ${trucks} trucks, ${leaning} leaning): worst place error ${(worstPos * 100).toFixed(3)} cm, worst heading error ${worstHead.toFixed(4)} degrees`);
  check(vehicles >= 40, `EXPOSURE: vehicles arose (${vehicles})`);
  check(people >= 1, `EXPOSURE: people on foot arose (${people}, in ${withPeople.length} worlds stepped until somebody walked)`);
  check(leaning >= 10, `EXPOSURE: leaning bodies arose (${leaning}), so a lean that moved a car would show`);
  check(okOne === total, `every vehicle and person has exactly one mesh, at its pose within 1 cm and its heading within 0.5 degrees (${okOne} of ${total})`);
  check(extra === 0, `and no mesh is shown that is not a road user of the world (${extra} extra)`);
}

/* ---- 4. THE LIGHTS ---- */
console.log("\n4. THE LIGHTS: THE LENS LIT IS THE ONE THE 2D LOOK WOULD LIGHT");
{
  const seen = new Set(), lines = new Set();
  let samples = 0, heads = 0, ok = 0, arrowSamples = 0, arrowOk = 0, lineOk = 0, lineTotal = 0;
  const litOf = (h) => ["red", "amber", "green"].filter((n) => h.lenses[n].emissiveIntensity > 1);
  for (const r of rounds.filter((q) => SIGNAL_TYPES.includes(q.type)).filter((q, i, a) => a.findIndex((z) => z.type.id === q.type.id) === i)) {
    const w = worlds.get(r.id);
    let world = r.rs.world;
    for (let n = 0; n < 20; n++) {
      for (let i = 0; i < 100; i++) world = step(world);   // 5 s a sample: 100 s, past a cycle
      setLights(w, world.t, world.lights);
      samples++;
      for (const h of w.heads) {
        heads++;
        const live = world.lights?.[h.j.k]?.live, want = lightAt(h.j.signal, h.s.base, world.t, live), lit = litOf(h);
        seen.add(want);
        if (lit.length === 1 && lit[0] === want) ok++;
        if (h.arrowMat) { arrowSamples++; const a = arrowAt(h.j.signal, h.s.base, world.t, live); lines.add(!!a); if ((h.arrowMat.emissiveIntensity > 1) === !!a) arrowOk++; }
      }
      for (const q of w.sigLines) { lineTotal++; const want = movementLight(q.j.signal, q.l.base, q.l.intent ?? "straight", world.t, world.lights?.[q.j.k]?.live) ?? "red"; if (q.mesh.material.color.getHex() === SIGNAL_LINE[want]) lineOk++; }
    }
  }
  console.log(`        [M, this run] ${samples} sampled ticks, ${heads} head readings, lit colours seen ${[...seen].join(", ")}`);
  check(samples >= 20 && heads >= 80, `EXPOSURE: ticks and head readings arose (${samples} ticks, ${heads} readings)`);
  check(seen.size >= 2, `EXPOSURE: the light changed over the samples (${[...seen].join(", ")}), so a lens stuck on one colour would show`);
  check(ok === heads, `on every head exactly the lens lightAt returns is lit (${ok} of ${heads}); the others are at the dim level ${LENS_OFF}`);
  check(arrowSamples > 0 && arrowOk === arrowSamples, `the arrow lens is lit exactly when arrowAt gives an arrow (${arrowOk} of ${arrowSamples})`);
  check(lines.size === 2, `EXPOSURE: the arrow was both on and off over the samples (${[...lines].join(", ")}), so a lens stuck either way would show`);
  check(lineTotal > 0 && lineOk === lineTotal, `every signal's stop line is in movementLight's colour (${lineOk} of ${lineTotal})`);
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
