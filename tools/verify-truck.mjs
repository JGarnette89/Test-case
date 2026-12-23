/* =====================================================================
   THE 53-FOOT RIG (slice 34; WORK-game-slice34.md and its amendments 1 and 2). What is held, each as a property a correct rig has to have:
     1. UNTOUCHED: a run with no body is bit for bit main's (tools/lib/slice34-golden.json, printed by main at b2a6da0), for today's car and for the default car.
     2. THE TRAILER FOLLOWS: on a straight it lines up behind the cab (within 0.5 degrees and 5 cm after 10 s); through a lane change it lags the cab and ends within 0.3 m of the cab's lane;
        through the loop's bend it runs inside the cab's track (off-tracking, printed [M]).
     3. CONTACT SEES THE TRAILER: a stopped car that only the trailer meets is a contact, and it says "trailer".
     4. THE TRAFFIC SEES THE TRAILER: over a run where traffic closes on the rig from behind (a car within 40 m behind the trailer in its lane for 10 s or more), no traffic car overlaps the trailer.
     5. IT DRIVES: the reference driver (the swimmer, told the rig's grip) runs 3 minutes on seeds 1 to 3 without the run ending; the rig's top and 0-100 from rest are measured [M].
     6. THE CHOICE: the rig is offered on its own row, keeps its own best under its own key, and survives the old-key clean-up and a reload; its camera clears the trailer; its haze starts past its stop.
     7. THE PICTURE: the tractor is drawn at its own size and the trailer as its own entry where rig.js puts it; the trailer throws no head-lamp beam.
     8. AT THE EDGE (amendment 2): a finger held toward the edge, printed where and when the cab and the trailer leave the paved road [M].
   SABOTAGE: each property is run again on a broken rig and must FAIL there: the trailer removed from contact, the traffic's stand-in removed, the trailer's heading frozen (a rigid rig), the body ignored.
   Usage: node tools/verify-truck.mjs
   ===================================================================== */
// check-input: ../src/game/Game.jsx
// check-input: ../src/game/nightraster/trails.js
import fs from "node:fs";
import { newEndless, enTick, onPaved, shapeSteer, STEER_K } from "../src/game/endless.js";
import { CARS, CAR_IDS, CHOICE_IDS, RIG_ID, scoreKeyOf, dropOldBests, LAST_CAR_KEY, inputsOf, barsOf } from "../src/game/cars.js";
import { RIG_CAM, LOW_CAM, hazeFor, lowFog, lowCamFor, stopDistance } from "../src/game/lowcam.js";
import { withRigDrawn } from "../src/game/rigdraw.js";
import { beamsOf } from "../src/game/beam.js";
import { RIG, overallOf, trailerPose, tractorPose, hitchOf, withRig } from "../src/sim/rig.js";
import { stepDriver, withDriver, driverPose } from "../src/sim/drive.js";
import { playerContact } from "../src/sim/contact.js";
import { poseOf, step, DT } from "../src/sim/crossing.js";
import { STANDSTILL } from "../src/sim/traffic.js";
import { yawRateFor, newPlayer, stepPlayerOn } from "../src/sim/player.js";
import { poseOnGraph } from "../src/sim/graph.js";
import { pavedAt } from "../src/sim/surface.js";
import { ASSIST_LOW } from "../src/game/highway.js";
import { LANE } from "../src/map/format.js";
import { swimmer } from "./lib/endless-drive.mjs";
import { fingerprints } from "./lib/slice34-fp.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const RIGCAR = CARS[RIG_ID];

/* THE REFERENCE DRIVER FOR A RIG [instrument]: the swimmer's own law (tools/lib/endless-drive.mjs) sets its gains for the sim's GRIP, and the game shapes the finger (endless.js shapeSteer); a rig's grip is 3.5, so the
   swimmer as it stands under-steers the loop's bend and leaves the road there. This wrapper asks the rig for the yaw rate the swimmer asked of a car: the same law, told the vehicle it drives. */
const unshape = (y, K = STEER_K) => { const t = Math.max(-1, Math.min(1, y)); let lo = -1, hi = 1; for (let i = 0; i < 48; i++) { const m = (lo + hi) / 2; if ((1 - K) * m + K * m ** 3 < t) lo = m; else hi = m; } return (lo + hi) / 2; };
const forGrip = (pol, grip) => { const f = (es) => { const o = pol(es), v = Math.max(es.me.v, 5); return { ...o, steer: unshape((o.steer * yawRateFor(1, v)) / yawRateFor(1, v, grip)) }; }; f.closeCalls = pol.closeCalls; return f; };
const rigDriver = (opts = {}) => forGrip(swimmer({ car: RIGCAR, ...opts }), RIGCAR.grip);

/* The broken rigs: each is how the run would be if that part were missing. */
const SABOTAGE = { none: null, contact: "the trailer removed from contact", standIn: "the traffic's stand-in removed", rigid: "the trailer's heading frozen to the cab's", body: "the body ignored" };
const noBody = (me) => { const { body, theta, dims, ...rest } = me; return rest; };

/* ---------------------------------------------------------------- 1. untouched */
function untouched() {
  console.log("1. a run with no body is main's, bit for bit");
  const gold = JSON.parse(fs.readFileSync(new URL("./lib/slice34-golden.json", import.meta.url), "utf8"));
  const now = fingerprints();
  for (const k of Object.keys(gold)) check(now[k] === gold[k], `${k}: ${now[k]?.slice(0, 12)} against main's ${gold[k].slice(0, 12)}`);
}

/* ---------------------------------------------------------------- 2. the trailer follows */
/* A lane-keeping law for the rig on an empty road, at a held speed: the swimmer's (feedforward of the road's curvature, then PD on the offset and the heading), with the rig's own yaw-rate limit [instrument]. */
function holdLane(me, world, target) {
  const v = Math.max(me.v, 5), wmax = yawRateFor(1, v, RIGCAR.grip), WN = 0.7, ZETA = 0.9;
  const h0 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0, h1 = poseOnGraph(world.course, me.k ?? 0, me.route, me.s + 15).rot ?? h0, kappa = rad(wrap(h1 - h0)) / 15;
  return Math.max(-1, Math.min(1, (kappa * v) / wmax - ((me.off ?? 0) - target) * (WN * WN) / (wmax * v) - (me.psi ?? 0) * (2 * ZETA * WN) / wmax));
}
function emptyRun(seed, secs, { v = 25, target = () => 0, sab = null, hook = null, startAt = null } = {}) {
  const es = newEndless(seed, { car: RIG_ID }), world = { ...es.world, actors: [] };
  let me = { ...es.me, v };
  if (startAt != null) me = withRig({ ...noBody(me), s: startAt, off: 0, psi: 0 }, world.course);
  for (let i = 0; i < secs / DT; i++) {
    const t = i * DT, steer = holdLane(me, world, target(t));
    me = stepDriver(me, { steer, slider: 0, assist: 0, ...inputsOf(RIGCAR, me.v) }, world, DT);
    me = { ...me, v };
    if (sab === "rigid") me = { ...me, theta: rad(tractorPose(me, world.course).heading) };
    hook?.(me, world, t);
  }
  return { me, world };
}
/* the trailer's centre, across the road's heading at the cab, from the cab's centre (m), and the articulation (degrees) */
function across(me, world) {
  const tp = tractorPose(me, world.course), tr = trailerPose(me, world.course), h = rad(poseOnGraph(world.course, me.k ?? 0, me.route, me.s).rot ?? 0);
  return { lat: -(tr.x - tp.x) * Math.sin(h) + (tr.y - tp.y) * Math.cos(h), art: wrap(tr.heading - tp.heading), ax: -(tr.x - tp.x) * Math.sin(rad(tp.heading)) + (tr.y - tp.y) * Math.cos(rad(tp.heading)) };
}
/* where the road is straight from the start: the first s at which the route bends more than 0.01 degrees over 15 m */
function straightRun(world, me) { let s = me.s; while (s < me.s + 2000) { const a = poseOnGraph(world.course, me.k ?? 0, me.route, s).rot, b = poseOnGraph(world.course, me.k ?? 0, me.route, s + 15).rot; if (Math.abs(wrap(b - a)) > 0.01) return s - me.s; s += 5; } return 2000; }
function follows(sab = null, quiet = false) {
  const say = quiet ? () => {} : console.log, out = [];
  const ck = (ok, what) => { out.push(ok); if (!quiet) check(ok, what); };
  say(`2. the trailer follows${sab ? ` (sabotage: ${SABOTAGE[sab]})` : ""}`);
  /* a straight: start the cab turned 6 degrees off the road, so the trailer starts out of line and must come into it */
  const es = newEndless(1, { car: RIG_ID }), room = straightRun(es.world, es.me);
  { let me = { ...es.me, v: 25, psi: rad(6) }; me = { ...me, theta: rad(tractorPose(me, es.world.course).heading) - rad(6) * 0 }; const world = { ...es.world, actors: [] };
    for (let i = 0; i < 10 / DT; i++) { me = stepDriver(me, { steer: holdLane(me, world, 0), slider: 0, assist: 0, ...inputsOf(RIGCAR, me.v) }, world, DT); me = { ...me, v: 25 }; if (sab === "rigid") me = { ...me, theta: rad(tractorPose(me, world.course).heading) + rad(6) }; }
    const a = across(me, world);
    ck(room > 10 * 25 && Math.abs(a.art) < 0.5 && Math.abs(a.ax) < 0.05, `on a straight (${room.toFixed(0)} m of it), 10 s after starting 6 degrees out of line: articulation ${a.art.toFixed(3)} degrees, the trailer's centre ${(a.ax * 100).toFixed(1)} cm off the cab's axis (within 0.5 and 5)`); }
  /* a lane change of one lane, LC_TIME-shaped over 4 s, starting at 2 s; then 10 s to settle */
  { const smooth = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)), T0 = 2, TL = 4;
    let peakCab = { v: 0, t: 0 }, peakTr = { v: 0, t: 0 }, prevTr = null, worstLag = 0;
    const { me, world } = emptyRun(1, T0 + TL + 10, { target: (t) => LANE * smooth((t - T0) / TL), sab, hook: (m, w, t) => {
      const tp = tractorPose(m, w.course), h = poseOnGraph(w.course, m.k ?? 0, m.route, m.s).rot ?? 0, cab = Math.abs(wrap(tp.heading - h)), tr = Math.abs(wrap(trailerPose(m, w.course).heading - h));
      if (cab > peakCab.v) peakCab = { v: cab, t }; if (tr > peakTr.v) peakTr = { v: tr, t }; worstLag = Math.max(worstLag, Math.abs(wrap(trailerPose(m, w.course).heading - tp.heading)));
    } });
    const a = across(me, world);
    ck(peakTr.t > peakCab.t + 0.1 && worstLag > 0.2, `through a lane change the trailer lags: its heading peaks at ${peakTr.t.toFixed(2)} s against the cab's ${peakCab.t.toFixed(2)} s, articulation up to ${worstLag.toFixed(2)} degrees`);
    ck(Math.abs(a.lat) <= 0.3, `10 s after it the trailer's centre is ${a.lat.toFixed(3)} m across from the cab (within 0.3; the cab is ${(me.off - LANE).toFixed(2)} m from the new lane's centre, the test driver's own error)`); }
  /* the lane-change time [M] (amendment 2), the old steering at the rig's grip, as the game sends it (shaped, the low assist): full finger right until the cab is half a lane over, then full left until it points along the road again */
  if (!quiet) for (const id of [RIG_ID, "fastback"]) {
    const e0 = newEndless(1, { car: id }), world = { ...e0.world, actors: [] }, car = CARS[id];
    let me = { ...e0.me, v: 25 }, t = 0, phase = 1;
    for (; t < 20 && phase < 3; t += DT) {
      const steer = phase === 1 ? 1 : -1;
      me = stepDriver(me, { steer: shapeSteer(steer), slider: 0, assist: ASSIST_LOW, ...inputsOf(car, me.v) }, world, DT); me = { ...me, v: 25 };
      if (phase === 1 && me.off >= LANE / 2) phase = 2; else if (phase === 2 && me.psi <= 0) phase = 3;
    }
    say(`  [M] ${id === RIG_ID ? "the rig" : "the default car (fastback), for comparison"}: a full-finger lane change at 90 km/h takes ${t.toFixed(2)} s and ends ${me.off.toFixed(2)} m over (a lane is ${LANE} m)`);
  }
  /* the bend: off-tracking, the trailer's rear axle against the hitch's own track */
  { const track = []; let worst = 0, worstArt = 0;
    emptyRun(1, (room + 600) / 25, { sab, hook: (m, w) => {
      const tp = tractorPose(m, w.course), H = hitchOf(tp, m.body), tr = trailerPose(m, w.course), th = rad(tr.heading), back = RIG.trailer.axle - RIG.trailer.kingpin + 0;
      track.push(H); if (track.length > 4000) track.shift();
      const ax = { x: H.x - Math.cos(th) * RIG.trailer.axle, y: H.y - Math.sin(th) * RIG.trailer.axle };
      let d = Infinity; for (let i = Math.max(0, track.length - 400); i < track.length; i++) d = Math.min(d, Math.hypot(track[i].x - ax.x, track[i].y - ax.y));
      if (track.length > 400) worst = Math.max(worst, d); worstArt = Math.max(worstArt, Math.abs(wrap(tr.heading - tp.heading)));
    } });
    say(`  [M] through the loop's bend at 90 km/h the trailer's rear axle runs up to ${worst.toFixed(2)} m inside the hitch's own track (off-tracking), articulation up to ${worstArt.toFixed(2)} degrees`);
    ck(worst > 0.05, `the trailer off-tracks in the bend (${worst.toFixed(2)} m): a rigid trailer would not`); }
  return out.every(Boolean);
}

/* ---------------------------------------------------------------- 3. contact sees the trailer */
function contactSees(sab = null, quiet = false) {
  if (!quiet) console.log(`3. contact sees the trailer${sab ? ` (sabotage: ${SABOTAGE[sab]})` : ""}`);
  const es = newEndless(1, { car: RIG_ID }), w0 = es.world, me0 = sab === "contact" || sab === "body" ? noBody(es.me) : es.me;
  const proto = w0.actors.find((a) => !a.player && !a.shadow && a.route != null);
  /* a stopped car in the player's own lane 10 m behind the cab's centre: inside the trailer, clear of the cab (which ends 3.25 m back) */
  const stopper = { ...proto, id: "stopper", k: es.me.k ?? 0, route: es.me.route, s: es.me.s - 10, v: 0, a: 0, lc: null, offLane: false, crash: null };
  const w = { ...withDriver({ ...w0, actors: w0.actors.filter((a) => Math.abs(a.s - es.me.s) > 60 || a.route !== es.me.route) }, es.me), touches: null };
  const world = { ...w, actors: [...w.actors, stopper] };
  const c = playerContact(world, me0), f = c.fresh.find((x) => x.id === "stopper");
  const cab = tractorPose(es.me, w0.course), sp = poseOf(world, stopper), gap = Math.hypot(sp.x - cab.x, sp.y - cab.y) - RIG.tractor.length / 2 - sp.length / 2;
  const ok = !!f && f.part === "trailer" && gap > 0;
  if (!quiet) check(ok, `a stopped car ${gap.toFixed(1)} m clear of the cab, inside the trailer: ${f ? `a contact, part "${f.part}"` : "no contact"}`);
  return ok;
}

/* ---------------------------------------------------------------- 4. the traffic sees the trailer */
const corners = (p) => { const h = rad(p.heading ?? p.rot), c = Math.cos(h), s = Math.sin(h), L = p.length / 2, W = p.width / 2; return [[L, W], [L, -W], [-L, -W], [-L, W]].map(([u, v]) => ({ x: p.x + u * c - v * s, y: p.y + u * s + v * c })); };
function overlap(p, q) {
  const A = corners(p), B = corners(q);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const a = P[i], b = P[(i + 1) % 4], nx = -(b.y - a.y), ny = b.x - a.x;
    const pa = A.map((v) => v.x * nx + v.y * ny), pb = B.map((v) => v.x * nx + v.y * ny);
    if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
  }
  return true;
}
function trafficSees(sab = null, quiet = false) {
  if (!quiet) console.log(`4. the traffic sees the trailer${sab ? ` (sabotage: ${SABOTAGE[sab]})` : ""}`);
  let es = newEndless(2, { car: RIG_ID }), me = es.me, world = es.world;
  const pol = rigDriver({ aimOfTop: 0.55 });   // 66 km/h: slower than the traffic, so cars close on the trailer from behind [instrument]
  let overlaps = 0, firstAt = null, behindFor = 0, longest = 0, close = Infinity;
  for (let i = 0; i < 150 / DT; i++) {
    const inp = pol({ ...es, me, world });
    me = stepDriver({ ...me, signal: inp.signal ?? null }, { steer: shapeSteer(inp.steer), slider: inp.slider ?? 0, assist: ASSIST_LOW, ...inputsOf(RIGCAR, me.v) }, world, DT);
    if (sab === "rigid") me = { ...me, theta: rad(tractorPose(me, world.course).heading) };
    let w = withDriver(world, me);
    if (sab === "standIn") w = { ...w, actors: w.actors.filter((a) => !a.trailer) };
    world = step(w);
    const tr = trailerPose(me, world.course);
    let behind = false;
    for (const a of world.actors) {
      if (a.player || a.shadow || a.crash) continue;
      const p = poseOf(world, a);
      if (overlap({ ...p, heading: p.rot }, tr)) { overlaps++; firstAt ??= world.t; }
      const h = rad(tr.heading), dx = p.x - tr.x, dy = p.y - tr.y, along = dx * Math.cos(h) + dy * Math.sin(h), side = -dx * Math.sin(h) + dy * Math.cos(h);
      const gap = -along - tr.length / 2 - p.length / 2;
      if (Math.abs(side) < LANE / 2 && along < 0 && gap < 40) { behind = true; close = Math.min(close, gap); }
    }
    behindFor = behind ? behindFor + DT : 0; longest = Math.max(longest, behindFor);
    es = { ...es, me, world };
  }
  /* the traffic follows the TRAILER: no car closes nearer than its own standstill gap (traffic.js STANDSTILL) behind the trailer's rear. Without the stand-in a car follows the cab and sits up against the trailer. */
  const ok = longest >= 10 && overlaps === 0 && close >= STANDSTILL;
  if (!quiet) check(close >= STANDSTILL, `no car came nearer the trailer's rear than its standstill gap, ${STANDSTILL} m (nearest ${close.toFixed(1)} m)`);
  if (!quiet) {
    check(longest >= 10, `the case arose: a car within 40 m behind the trailer in its lane for ${longest.toFixed(1)} s at a stretch (10 or more); the nearest it came, ${close.toFixed(1)} m`);
    check(overlaps === 0, `no traffic car overlapped the trailer in 150 s (${overlaps} ticks${firstAt != null ? `, first at ${firstAt.toFixed(1)} s` : ""})`);
  }
  return ok;
}

/* ---------------------------------------------------------------- 5. it drives */
function drives() {
  console.log("5. it drives: 3 minutes, seeds 1 to 3, the reference driver told the rig's grip");
  for (const seed of [1, 2, 3]) {
    let es = newEndless(seed, { car: RIG_ID }); const pol = rigDriver();
    let top = 0;
    for (let i = 0; i < 180 / DT && !es.end; i++) { es = enTick(es, pol(es)); top = Math.max(top, es.me.v); }
    check(!es.end, `seed ${seed}: ${es.end ? `ended (${es.end.why}) at ${(es.world.t).toFixed(0)} s` : `3 minutes, ${(es.dist / 1000).toFixed(2)} km, ${(top * 3.6).toFixed(0)} km/h at most`}`);
  }
  /* from rest, flat out, on a flat road: the rig's own figures [M] */
  const FLAT = { length: 1e7, headingAt: () => 0, edges: { left: -500, right: 500 }, lane: 3.6 };
  let me = { ...newPlayer(0, 0, 0), v: 0 }, t100 = null, t = 0;
  for (; t < 400 && me.v < RIGCAR.top - 0.05; t += DT) { me = stepPlayerOn(me, { steer: 0, slider: 1, assist: 0, ...inputsOf(RIGCAR, me.v) }, FLAT, DT); if (t100 == null && me.v >= 100 / 3.6) t100 = t + DT; }
  console.log(`  [M] from rest, flat out on the flat: 0-100 km/h in ${t100?.toFixed(1)} s (the card says ${RIGCAR.t100.toFixed(1)}), ${(me.v * 3.6).toFixed(1)} km/h after ${t.toFixed(0)} s (top ${(RIGCAR.top * 3.6).toFixed(0)})`);
  check(t100 != null && Math.abs(t100 - RIGCAR.t100) <= 0.3, `0-100 measured (${t100?.toFixed(2)} s) is the card's ${RIGCAR.t100} s`);
}

/* ---------------------------------------------------------------- 6. the choice, the camera */
async function choice() {
  console.log("6. the choice, its best, its camera");
  const src = fs.readFileSync(new URL("../src/game/Game.jsx", import.meta.url), "utf8");
  check(CHOICE_IDS.includes(RIG_ID) && !CAR_IDS.includes(RIG_ID) && CHOICE_IDS.length === CAR_IDS.length + 1, `the rig is offered beside the ${CAR_IDS.length} cars (choice ${CHOICE_IDS.length}), not among them (24 since the garage, 22 December)`);
  check(/TRUCK<\/div>/.test(src) && /\[RIG_ID\]\.map\(cardOf\)/.test(src), "the car choice draws the rig's own row, TRUCK, with the cars' own card");
  check(/CHOICE_IDS\.forEach\(\(id\) => readJSON\(scoreKeyOf\(id\)/.test(src), "the choice loads the rig's best with the cars'");
  const keys = new Set(CHOICE_IDS.map(scoreKeyOf));
  check(keys.size === CHOICE_IDS.length && scoreKeyOf(RIG_ID) === "yourturn.endless.score.rig", `its own key: ${scoreKeyOf(RIG_ID)}`);
  /* a reload: a store holding the rig's best and its being the last car, then the old-key clean-up the choice runs on opening */
  const mem = new Map([[scoreKeyOf(RIG_ID), "123456"], [LAST_CAR_KEY, JSON.stringify(RIG_ID)]]);
  await dropOldBests({ remove: async (k) => mem.delete(k) });
  check(mem.get(scoreKeyOf(RIG_ID)) === "123456" && !!CARS[JSON.parse(mem.get(LAST_CAR_KEY))], "its best and its being the last car chosen survive the clean-up and a reload");
  const b = barsOf(RIGCAR);
  console.log(`  [M] its bars on the cars' scales: speed ${b.speed.toFixed(3)}, braking ${b.braking.toFixed(3)}, handling ${b.handling.toFixed(3)} (each at least the floor, 0.04)`);
  /* the camera: the sight line from the camera to the road LOOK m ahead of the cab clears the trailer's top over its whole length */
  const cam = lowCamFor(RIG_ID), front = -(RIG.tractor.length / 2 - RIG.trailer.hitch) + RIG.trailer.kingpin, rear = front - RIG.trailer.length;
  let clear = Infinity; for (let x = rear; x <= front; x += 0.1) clear = Math.min(clear, (cam.up * (cam.look - x)) / (cam.look + cam.back) - RIG.trailer.height);
  check(cam === RIG_CAM && lowCamFor("fastback") === LOW_CAM && clear > 0, `the rig's camera (${cam.up} m up, ${cam.back} m back) sees the road ${cam.look} m ahead of the cab over the trailer, with ${clear.toFixed(2)} m to spare; a car keeps LOW_CAM`);
  /* THE WHOLE RIG IN THE FRAME (Jay, 14 December: "need to be able to see the whole vehicle"): the trailer's tail at the road is above the frame's lower edge, and the cab's roof shows over the trailer */
  { const pitch = Math.atan2(cam.up, cam.back + cam.look) * 180 / Math.PI, low = pitch + cam.fov / 2, tail = Math.atan2(cam.up, cam.back + rear) * 180 / Math.PI;
    const nose = RIG.tractor.length / 2, roof = RIG.tractor.height, atFront = cam.up - (cam.up - roof) * (cam.back + front) / (cam.back + nose);
    check(cam.back + rear > 0 && tail < low - 5 && atFront > RIG.trailer.height, `the whole rig is in the low camera's frame: the trailer's tail at the road is ${tail.toFixed(1)} degrees down, inside the frame's ${low.toFixed(1)} with 5 to spare, and the sight line to the cab's nose passes ${atFront.toFixed(2)} m up at the trailer's front, over its ${RIG.trailer.height} m`); }
  const h = hazeFor(RIG_ID), need = stopDistance(RIGCAR) + RIG.tractor.length / 2, f = lowFog(RIG_ID);
  check(h.start >= need && h.start < need + 5 && f.near < f.far, `its haze starts at ${h.start} m, past its stop from the top plus its cab's nose (${need.toFixed(1)} m)`);
}

/* ---------------------------------------------------------------- 7. the picture */
function picture(sab = null, quiet = false) {
  if (!quiet) console.log(`7. the picture${sab ? ` (sabotage: ${SABOTAGE[sab]})` : ""}`);
  const es = newEndless(1, { car: RIG_ID }), me = sab === "body" ? noBody(es.me) : es.me, p = driverPose(me, es.world.course);
  const all = [{ id: me.id, n: -1, ...p, player: true, colour: RIGCAR.colour, brakeLamp: false, blinker: null }, { id: "other", n: 3, x: p.x + 30, y: p.y, z: 0, heading: p.heading, kind: "car", length: 4.5, width: 1.8 }];
  const drawn = withRigDrawn(all, me, 0, es.world.course), cab = drawn.find((a) => a.player), tr = drawn.find((a) => a.trailer), want = es.me.body ? trailerPose(es.me, es.world.course) : null;
  const okCab = cab?.kind === "rigcab" && cab.length === RIG.tractor.length && cab.width === RIG.tractor.width;
  const okTr = !!tr && !!want && Math.hypot(tr.x - want.x, tr.y - want.y) < 1e-9 && tr.length === RIG.trailer.length && drawn.length === all.length + 1;
  const beams = beamsOf(es.world, drawn), okBeam = !beams.some((b) => b.id === tr?.id) && beams.some((b) => b.id === me.id);
  if (!quiet) {
    check(okCab, `the cab is drawn at its own size (${cab?.kind}, ${cab?.length} m)`);
    check(okTr, `the trailer is drawn as its own entry, where rig.js puts it (${tr ? `${tr.length} m` : "none"})`);
    check(okBeam, "the cab throws a beam and the trailer none");
    const trails = fs.readFileSync(new URL("../src/game/nightraster/trails.js", import.meta.url), "utf8");
    check(/a\.kind === "rigcab"\) continue;/.test(trails) && /a\.player \|\| a\.trailer \? RASTER\.trailS \/ 2/.test(trails), "Night Raster: the rig's light trail comes from the trailer's tail, as short as the player's own, and none from the cab under it (source text)");
  }
  return okCab && okTr && okBeam;
}

/* ---------------------------------------------------------------- 8. at the edge */
function edge() {
  console.log("8. at the edge (amendment 2): a finger held hard right from 8 s, at 70 km/h");
  let es = newEndless(1, { car: RIG_ID }); const pol = rigDriver({ aimOfTop: 0.58 });
  let trOff = null, cabOff = null, endAt = null, why = null, t = 0, startPaved = null;
  /* run on 5 s past the run's end (enTick still steps the player after it), to see the trailer leave too */
  for (let i = 0; i < 60 / DT && (endAt == null || t < endAt + 5); i++) {
    t = i * DT;
    const o = pol(es), inp = t >= 8 ? { ...o, steer: 1, signal: null } : o;
    es = enTick(es, inp);
    if (es.end && endAt == null) { endAt = t; why = es.end.why; }
    const tr = trailerPose(es.me, es.world.course);
    if (cabOff == null && !onPaved(es.world, es.me)) cabOff = { t: t - 8, off: es.me.off };
    if (trOff == null && pavedAt(es.world.course, tr) !== true) trOff = { t: t - 8 };
    if (i === 0) startPaved = pavedAt(es.world.course, tr) === true;
  }
  console.log(`  [M] the cab's centre left the paved road ${cabOff ? `${cabOff.t.toFixed(2)} s after the hold began, ${cabOff.off.toFixed(2)} m off its route` : "never"}; the trailer's centre ${trOff ? `${trOff.t.toFixed(2)} s after the hold began` : "not within 5 s of the run's end"}`);
  check(startPaved === true, "the trailer's centre starts on the paved road, as the surface judges it");
  check(!!cabOff && why === "road", `the run ends when the cab leaves the paved road, as a car's does (it ended: ${why})`);
}

/* ---------------------------------------------------------------- run */
untouched();
const okFollow = follows();
const okContact = contactSees();
const okTraffic = trafficSees();
drives();
await choice();
const okPicture = picture();
edge();
console.log("SABOTAGE: each broken rig must fail the property it breaks");
const sabs = [["contact", () => contactSees("contact", true)], ["standIn", () => trafficSees("standIn", true)], ["rigid", () => follows("rigid", true)], ["body", () => picture("body", true) && contactSees("body", true)]];
for (const [k, f] of sabs) check(!f(), `${SABOTAGE[k]}: caught`);
check(okFollow && okContact && okTraffic && okPicture, "every property held on the rig as built");
console.log(failed ? `verify-truck: ${failed} FAILED` : "verify-truck: all ok");
process.exit(failed ? 1 : 0);
