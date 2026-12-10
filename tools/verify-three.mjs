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

   5. THE SURROUNDINGS (slice 18): the scenery is deterministic per map and the sim is identical with it built and without; scenery never hides a road user the
      player needs (no relevant road user nor the player more than 20% covered on screen, at every round freeze at four rotations and every 0.5 s of the oracle's
      run); no map-edge road end is in view without its continuation covering it (every 0.1 s of the oracle's run, and at a zoomed-out stress view where ends do
      arise); and the traffic has its own paint, with the player's not among it.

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
import { driveDecision, oracle } from "./lib/round-drive.mjs";
import { relevantIds } from "../src/game/stage.js";
import { VEHICLES } from "../src/sim/traffic.js";
import { TRAFFIC_PALETTE, PLAYER_PAINT } from "../src/game/three/actors.js";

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

/* ---- 5. THE SURROUNDINGS ---- */
console.log("\n5. THE SURROUNDINGS: DETERMINISTIC, DRAWING ONLY, NEVER IN THE WAY, THE ROAD NEVER ENDS, THE TRAFFIC IN ITS OWN PAINT");
{
  const COVER_MAX = 0.2;   // [invented, for Jay: "no relevant road user or the player more than 20% covered on screen by scenery"]
  const caster = new THREE.Raycaster(), cam3 = newCamera();

  /* 5.1 DETERMINISTIC PER MAP, AND DRAWING ONLY */
  {
    let same = 0, builds = 0, lots = 0, untouched = 0, simSame = 0, simRuns = 0, tickSamples = 0;
    const ids = new Set(), sigs = new Set(), seenType = new Set();
    const roadsOf = (scene) => JSON.stringify(scene.roads.map((q) => q.road.pts)) + JSON.stringify(scene.junctions.map((j) => j.at));
    for (const r of rounds) {
      if (seenType.has(r.type.id)) continue;
      seenType.add(r.type.id);
      const before = roadsOf(r.scene);
      const a = buildWorld(r.scene), b = buildWorld(r.scene), sig = (w) => JSON.stringify(w.surroundings.lots.map((l) => [l.kind, +l.x.toFixed(3), +l.y.toFixed(3), +l.h.toFixed(3)]));
      builds++; lots += a.surroundings.lots.length;
      if (sig(a) === sig(b)) same++;
      sigs.add(`${r.type.map().id}|${sig(a)}`); ids.add(r.type.map().id);
      if (roadsOf(r.scene) === before) untouched++;
      /* the sim with the world built and drawn every sampled tick, and without: the same actors at the same poses */
      let w0 = r.rs.world, w1 = r.rs.world;
      const built = buildWorld(r.scene), A = newActors(new THREE.Group());
      let same20 = true;
      const pose = (w) => JSON.stringify(w.actors.map((x) => { const p = poseOf(w, x); return [x.id, p.x, p.y, x.v, x.s]; }));
      for (let n = 0; n < 20; n++) {
        for (let i = 0; i < 5; i++) { w0 = step(w0); w1 = step(w1); }
        updateActors(A, w1.actors.filter((x) => !x.shadow).map((x) => { const p = poseOf(w1, x); return { id: x.id, x: p.x, y: p.y, z: p.z ?? 0, heading: p.rot, kind: x.kind, length: p.length, width: p.width, height: p.height }; }), w1.t);
        setLights(built, w1.t, w1.lights);
        tickSamples++;
        if (pose(w0) !== pose(w1)) same20 = false;
      }
      simRuns++; if (same20) simSame++;
    }
    console.log(`        [M, this run] ${builds} maps built twice, ${lots} lots, ${ids.size} distinct map ids, ${sigs.size} distinct scenery layouts; sim compared at ${tickSamples} sampled ticks`);
    check(builds === types.size && builds >= 8 && lots >= builds * 20, `EXPOSURE: scenery arose on every map built (${builds} maps, ${lots} lots)`);
    check(same === builds, `a map's scenery is the same on every build (${same} of ${builds})`);
    check(sigs.size >= 3, `EXPOSURE: different maps get different scenery (${sigs.size} layouts), so a scenery that ignored the map would show`);
    check(untouched === builds, `building the world writes nothing into the roads and junctions the sim's own scene holds (${untouched} of ${builds})`);
    check(simRuns === types.size && simSame === simRuns, `the sim is identical, same actors at the same poses over 20 sampled ticks, with the 3D world built and drawn each tick and without (${simSame} of ${simRuns} rounds)`);
  }

  /* the bodies and the rays */
  const BODY = [[-0.4, -0.4], [0, -0.4], [0.4, -0.4], [-0.4, 0.4], [0, 0.4], [0.4, 0.4]];
  const bodiesOf = (rs) => {
    const w = rs.world, ids = new Set(relevantIds(w, rs.me)), out = [];
    for (const a of w.actors) {
      if (a.shadow || a.player || !ids.has(a.id)) continue;
      const p = poseOf(w, a); out.push({ x: p.x, y: p.y, h: p.rot, L: p.length ?? VEHICLES.car.length, W: p.width ?? VEHICLES.car.width, H: p.height ?? VEHICLES.car.height });
    }
    const m = driverPose(carriedPlayer(rs.me, 0), w.course);
    out.push({ x: m.x, y: m.y, h: m.heading, L: VEHICLES.car.length, W: VEHICLES.car.width, H: VEHICLES.car.height, player: true });
    return { out, relevant: ids.size };
  };
  const dirOf = (rot, k, cam) => { applyView(cam3, { k, cam: { x: cam.x, y: cam.y, z: 0 }, rot, size: SIZE }); return cam3.userData.view.B.clone(); };
  const covered = (world, B, bodies) => {
    let worst = 0, who = null;
    const occ = world.surroundings.meshes;
    for (const b of bodies) {
      const c = Math.cos((b.h * Math.PI) / 180), s = Math.sin((b.h * Math.PI) / 180);
      let hit = 0, n = 0;
      for (const [u, v] of BODY) for (const zz of [0.25, 0.75]) {
        const lu = u * b.L, lv = v * b.W;
        caster.set(new THREE.Vector3(b.x + c * lu - s * lv, zz * b.H, b.y + s * lu + c * lv), B); caster.far = 800;
        n++; if (caster.intersectObjects(occ, false).length) hit++;
      }
      if (hit / n > worst) { worst = hit / n; who = b.player ? "player" : "relevant"; }
    }
    return { worst, who };
  };
  /* the dangling ends from the map's own strokes: an endpoint no other stroke's line comes within 3 m of (the check's own statement, not surroundings.js's) */
  const endsOf = (type) => {
    const strokes = type.map().roads.map((q) => q.points), out = [];
    const segD = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); };
    strokes.forEach((pts, i) => { for (const e of [pts[0], pts[pts.length - 1]]) if (!strokes.some((o, j) => j !== i && o.some((_, k) => k + 1 < o.length && segD(e, o[k], o[k + 1]) < 3))) out.push(e); });
    return out;
  };

  /* 5.2 NOTHING THE PLAYER NEEDS IS HIDDEN, and 5.3 NO ROAD END IN VIEW WITHOUT ITS CONTINUATION, over the oracle's runs */
  let towers = 0, towersWanted = 0, towerWish = 0, towerHeight = 0, towersCapped = 0, worstTow = 0, worstTowWhere = "";
  let freezes = 0, frames05 = 0, framesRun = 0, worstOcc = 0, worstWho = "", worstWhere = "", relSeen = 0, playerSeen = 0, runs = 0;
  let endsTotal = 0, endsWithCont = 0, inViewDefault = 0, inViewStress = 0, badDefault = 0, badStress = 0, endCountOk = 0, rounds5 = 0;
  const rotsUsed = new Set(), done = new Set();
  for (const r of rounds) {
    if (done.has(r.type.id)) continue;
    done.add(r.type.id);
    rounds5++;
    /* THE TOWERS: the same map with a tall wish (16 m) at each corner of every junction, which the cap must clamp: a positive control for 5.2, since the natural scenery
       keeps clear of the road by where it is placed and a cap removed from it changes little (the sabotage, below) */
    const centres = r.scene.junctions.map((j) => j.at), TW = 16;
    const towersAt = centres.flatMap((c) => [[14, 14], [-14, 14], [14, -14], [-14, -14]].map(([a, b]) => ({ x: c.x + a, y: c.y + b, wish: TW })));
    const w3 = buildWorld(r.scene), w3T = buildWorld(r.scene, { towers: towersAt }), indep = endsOf(r.type), mine = w3.surroundings.continuations;
    if (indep.length === w3.surroundings.ends.length) endCountOk++;
    endsTotal += indep.length;
    towers += w3T.surroundings.towers.length; towersWanted += towersAt.length;
    for (const t of w3T.surroundings.towers) { towerWish += t.wish; towerHeight += t.h; if (t.h < t.wish - 1) towersCapped++; }
    for (const e of indep) if (mine.find((q) => Math.hypot(q.x - e.x, q.y - e.y) < 0.5)) endsWithCont++;
    const p0 = driverPose(carriedPlayer(r.rs.me, 0), r.rs.world.course), fr0 = frameCamera(decisionFrame(r.rs), p0, SIZE);
    /* the stress zoom: out until the map's ends are in the picture, the one view where the case arises */
    const inside = (q) => q[0] >= 0 && q[0] <= SIZE.w && q[1] >= 0 && q[1] <= SIZE.h;
    let kS = fr0.k;
    for (let n = 0; n < 60; n++) { applyView(cam3, { k: kS, cam: { x: fr0.cam.x, y: fr0.cam.y, z: 0 }, rot: fr0.rot, size: SIZE }); if (indep.some((e) => inside(screenOf(cam3, SIZE, e.x, e.y, 0)))) break; kS *= 0.9; }
    kS *= 0.8;   // [instrument] one step wider than the first view that shows an end, so the ends are inside the picture and not on its edge
    const roadEnds = (rot, cam, k, stress) => {
      applyView(cam3, { k, cam: { x: cam.x, y: cam.y, z: 0 }, rot, size: SIZE });
      for (const e of indep) {
        if (!inside(screenOf(cam3, SIZE, e.x, e.y, 0))) continue;
        stress ? inViewStress++ : inViewDefault++;
        const c = mine.find((z) => Math.hypot(z.x - e.x, z.y - e.y) < 0.5), f = c && screenOf(cam3, SIZE, c.far.x, c.far.y, 0);
        if (!(c && !inside(f))) stress ? badStress++ : badDefault++;
      }
    };
    /* the freeze, at four rotations and the game's own */
    const B0 = bodiesOf(r.rs); relSeen += B0.relevant; playerSeen++;
    for (const rot of [fr0.rot, ...[0, 90, 180, 270].map((h) => UP_HEADING - h)]) {
      const c = covered(w3, dirOf(rot, fr0.k, fr0.cam), B0.out); freezes++; rotsUsed.add(Math.round(rot));
      const cT = covered(w3T, dirOf(rot, fr0.k, fr0.cam), B0.out);
      if (cT.worst > worstTow) { worstTow = cT.worst; worstTowWhere = `${r.id} freeze, rot ${Math.round(rot)}`; }
      if (c.worst > worstOcc) { worstOcc = c.worst; worstWho = c.who; worstWhere = `${r.id} freeze, rot ${Math.round(rot)}`; }
      roadEnds(rot, fr0.cam, fr0.k, false); roadEnds(rot, fr0.cam, kS, true);
    }
    /* the oracle's run: 0.1 s for the road ends, 0.5 s for the occlusion */
    let i = 0;
    const res = driveDecision(r.type, r.seed, r.type.cars, oracle, { onTick: (before, rs) => {
      i++; framesRun++;
      if (i % 2 && i % 10) return;
      const pose = driverPose(carriedPlayer(rs.me, 0), rs.world.course), ch = newChase({ x: pose.x, y: pose.y, z: 0 }, pose.heading);
      if (i % 2 === 0) { roadEnds(ch.rot, pose, fr0.k, false); roadEnds(ch.rot, pose, kS, true); }
      if (i % 10 === 0) {
        const B = bodiesOf(rs); relSeen += B.relevant; frames05++; rotsUsed.add(Math.round(ch.rot));
        const c = covered(w3, dirOf(ch.rot, fr0.k, pose), B.out);
        const cT = covered(w3T, dirOf(ch.rot, fr0.k, pose), B.out);
        if (cT.worst > worstTow) { worstTow = cT.worst; worstTowWhere = `${r.id} t+${(rs.world.t - r.rs.world.t).toFixed(1)}s`; }
        if (c.worst > worstOcc) { worstOcc = c.worst; worstWho = c.who; worstWhere = `${r.id} t+${(rs.world.t - r.rs.world.t).toFixed(1)}s`; }
      }
    } });
    if (res) runs++;
  }
  console.log(`        [M, this run] ${freezes} freeze views and ${frames05} run frames (every 0.5 s) over ${runs} oracle runs: the worst share of a body covered by scenery is ${(worstOcc * 100).toFixed(0)}% (${worstWho}, ${worstWhere}); ${relSeen} relevant road users cast`);
  check(freezes >= 4 * types.size && frames05 >= 100 && rotsUsed.size >= 6, `EXPOSURE: views arose (${freezes} freezes at four rotations and the game's, ${frames05} run frames, ${rotsUsed.size} distinct rotations)`);
  check(relSeen >= 20 && playerSeen === types.size, `EXPOSURE: relevant road users arose in the frames (${relSeen}) with the player in every one (${playerSeen} rounds)`);
  check(worstOcc <= COVER_MAX, `5.2 no relevant road user or the player is more than ${COVER_MAX * 100}% covered by scenery at any freeze or run frame (worst ${(worstOcc * 100).toFixed(0)}%)`);
  console.log(`        [M, this run] with a ${16} m tower wished at each corner: ${towers} of ${towersWanted} placed, ${towersCapped} clamped by the cap (mean ${(towerWish / towers).toFixed(1)} m wished, ${(towerHeight / towers).toFixed(1)} m built); the worst share of a body covered is ${(worstTow * 100).toFixed(0)}% (${worstTowWhere})`);
  check(towers >= 8 && towersCapped >= towers * 0.9, `EXPOSURE: tall buildings arose at corners (${towers} placed) and the cap is what held them down (${towersCapped} clamped well under their 16 m wish)`);
  check(worstTow <= COVER_MAX, `5.2 and with a tall building wished at every corner, no relevant road user or the player is more than ${COVER_MAX * 100}% covered (worst ${(worstTow * 100).toFixed(0)}%)`);
  console.log(`        [M, this run] ${endsTotal} map-edge road ends over ${rounds5} maps, ${endsWithCont} with a continuation; in view: ${inViewDefault} at the game's zoom, ${inViewStress} at the stress zoom; ${framesRun} run ticks`);
  check(endsTotal >= 3 * 8 && endCountOk === rounds5, `EXPOSURE: road ends arose (${endsTotal}) and the world's own list has as many as the map's strokes leave (${endCountOk} of ${rounds5} maps)`);
  check(inViewStress >= 3 * 8 && framesRun >= 400, `EXPOSURE: road ends in view arose at the stress zoom (${inViewStress}), so a road that stopped would show; ${framesRun} run ticks scanned`);
  check(endsWithCont === endsTotal, `5.3 every map-edge road end has its continuation (${endsWithCont} of ${endsTotal})`);
  check(badDefault === 0 && badStress === 0, `5.3 no road end is in view without its continuation running out of the picture (${badDefault} at the game's zoom and the run frames, ${badStress} at the stress zoom)`);

  /* 5.4 THE PAINT */
  {
    const lum = (hex) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
    let busiest = null, most = 0;
    for (const r of rounds) { const n = r.rs.world.actors.filter((a) => !a.shadow && !a.player && a.kind !== "bus" && a.kind !== "truck").length; if (n > most) { most = n; busiest = r; } }
    const world = busiest.rs.world, list = [];
    for (const a of world.actors) { if (a.shadow) continue; const p = poseOf(world, a); list.push({ id: a.id, x: p.x, y: p.y, z: 0, heading: p.rot, colour: a.player ? PLAYER_PAINT : a.colour, kind: a.kind, length: p.length, width: p.width, height: p.height }); }
    const A = newActors(new THREE.Group()); updateActors(A, list, world.t);
    const hexOf = (id) => A.byId.get(id).paintParts[0]?.material.color.getHexString();
    const traffic = list.filter((a) => a.colour !== PLAYER_PAINT && a.kind !== "bus").map((a) => hexOf(a.id)).filter(Boolean);
    const distinct = new Set(traffic), mine = list.find((a) => a.colour === PLAYER_PAINT), lightest = Math.max(...TRAFFIC_PALETTE.map(lum));
    const pale = traffic.filter((h) => lum(`#${h}`) > 0.8).length;
    console.log(`        [M, this run] busiest freeze ${busiest.id}: ${traffic.length} traffic cars in ${distinct.size} colours; the lightest paint's luminance ${lightest.toFixed(3)} against the player's ${lum(PLAYER_PAINT).toFixed(3)}`);
    check(traffic.length >= 8 && !!mine, `EXPOSURE: a busy freeze arose (${traffic.length} traffic cars) with the player on it`);
    check(distinct.size >= 6, `5.4 at least 6 distinct colours among traffic at a busy freeze (${distinct.size})`);
    check(!TRAFFIC_PALETTE.some((c) => c.toLowerCase() === PLAYER_PAINT) && !traffic.includes(PLAYER_PAINT.slice(1)), `the player's colour is not in the traffic palette and no traffic car has it`);
    check(pale === 0 && lightest < lum(PLAYER_PAINT) - 0.25, `no traffic car is pale: the lightest paint is well under the player's (${pale} cars over luminance 0.8)`);
    check(traffic.every((h) => TRAFFIC_PALETTE.some((c) => c.slice(1).toLowerCase() === h)), `every traffic car's paint is one of the palette's (${traffic.length} cars)`);
  }
}

/* ---- 6. LIGHTS, SIGNALS AND THE HORN'S ANSWER (slice 35: tools/lib/slice35-check.mjs, which runs alone as tools/lib/slice35-run.mjs) ---- */
{
  console.log("\n6. LIGHTS, SIGNALS AND THE HORN'S ANSWER: beams on the road in 3D in both cameras, lamps that read as lamps, indicators that cannot be missed, the horn's answer shown, the sim untouched");
  const { lightChecks } = await import("./lib/slice35-check.mjs");
  await lightChecks(check);
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
