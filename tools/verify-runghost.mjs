/* =====================================================================
   THE GHOST OF YOUR BEST RUN (src/game/runghost.js). Pure Node: no three, no React.

     1. THE SAME START: every Endless run starts in the same place whatever its seed, so the distance since the start is the race between a run and its ghost.
     2. THE PATH KEPT: a real run (the swimmer, three seeds) recorded as HighwayRun.js records it, stored as JSON and read back, replays the car's own pose: at each sample within rounding,
        and between samples within GHOST_TOL m of where the car really was. Its stored size is reported.
     3. THE READOUT: a run racing its own path is level; ahead and behind read the right way round; after the ghost's run ended, past or short of where it ended.
     4. THE LOOK: see-through, fading as it overlaps the player's car.
     5. WHAT IS NOT A GHOST: another car's, another version's, a broken store; a test drive and the truck record nothing.
     6. THE HEADING the short way round (359 to 1 degree passes 0, not 180).
     7. THE SWITCH: on the pause screen, under the sound button, on the 44 px floor, clear of the sound button and the menu, on every screen.
     8. NEVER IN THE WORLD: the ghost is drawn only (HighwayRun.js passes it to the stage and the 2D drawing, never to the world or the beams).
   Usage: node tools/verify-runghost.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { newEndless } from "../src/game/endless.js";
import { driverPose } from "../src/sim/drive.js";
import { swimmer, runEndless } from "./lib/endless-drive.mjs";
import { GHOST, GHOST_LOOK, GAP_LEVEL, racesGhost, newTape, dueAt, recordAt, packTape, unpackGhost, ghostAt, ghostAlpha, gapOf, ghostRect, ghostKeyOf } from "../src/game/runghost.js";
import { soundRect } from "../src/game/sound.js";
import { pauseMenuRects, pauseRect } from "../src/game/pause.js";
import { RIG_ID, DEFAULT_CAR, scoreKeyOf } from "../src/game/cars.js";

let fails = 0;
const ok = (c, msg) => { console.log(`${c ? "PASS" : "FAIL"}  ${msg}`); if (!c) fails++; };
const CAR_ID = DEFAULT_CAR, SEEDS = [1, 7, 4242];
/* Between two samples the car is at most this far from the straight line the ghost takes [instrument: the module's own figure is 0.2 m on the loop's bends at 300 km/h; a lane change bends harder, so twice that]. */
const GHOST_TOL = 0.4;

/* ---- 1. THE SAME START */
{
  const poses = SEEDS.map((seed) => { const es = newEndless(seed, { car: CAR_ID, sections: true }); return driverPose(es.me, es.world.course); });
  const spread = Math.max(...poses.map((p) => Math.hypot(p.x - poses[0].x, p.y - poses[0].y)));
  console.log(`  start of seeds ${SEEDS.join(", ")}: (${poses[0].x.toFixed(2)}, ${poses[0].y.toFixed(2)}), spread ${spread.toFixed(3)} m`);
  ok(spread < 0.01, "1. every Endless run starts in the same place whatever its seed");
}

/* ---- 2. THE PATH KEPT: recorded tick by tick exactly as HighwayRun.js does (dueAt, then recordAt with the sim's pose and the run's metres) */
const runs = [];
{
  let worstSample = 0, worstBetween = 0, betweenN = 0, bytesPerMin = 0;
  for (const seed of SEEDS) {
    const es0 = newEndless(seed, { car: CAR_ID, sections: true }), tape = newTape(), truth = [];
    recordAt(tape, 0, driverPose(es0.me, es0.world.course), 0);
    const es = runEndless(es0, swimmer(), { maxS: 60, hook: (e) => {
      const rt = e.world.t - e.t0, pose = driverPose(e.me, e.world.course);
      truth.push({ rt, pose, m: e.dist });
      if (dueAt(tape, rt)) recordAt(tape, rt, pose, e.dist);
    } });
    const stored = JSON.stringify(packTape(tape, CAR_ID, es.score ?? 0)), g = unpackGhost(JSON.parse(stored), CAR_ID);
    const secs = es.world.t - es.t0;
    bytesPerMin = Math.max(bytesPerMin, stored.length / (secs / 60));
    console.log(`  seed ${seed}: ${secs.toFixed(1)} s, ${(es.dist / 1000).toFixed(2)} km, ${g?.n} samples, ${stored.length} bytes stored`);
    ok(g && g.n === tape.x.length && g.n >= Math.floor(secs / GHOST.every), `2. seed ${seed}: the stored path reads back with every sample`);
    if (!g) continue;
    runs.push({ seed, g, truth, dist: es.dist });
    for (const s of truth) {
      const at = ghostAt(g, s.rt);
      if (!at) continue;
      const d = Math.hypot(at.x - s.pose.x, at.y - s.pose.y), onSample = Math.abs(s.rt / GHOST.every - Math.round(s.rt / GHOST.every)) < 1e-6;
      if (onSample) worstSample = Math.max(worstSample, d); else { worstBetween = Math.max(worstBetween, d); betweenN++; }
    }
  }
  console.log(`  worst at a sample ${worstSample.toFixed(3)} m, worst between samples ${worstBetween.toFixed(3)} m over ${betweenN} ticks; at most ${Math.round(bytesPerMin)} bytes a minute stored`);
  ok(betweenN > 100, "2. (the case arose: ticks between samples were compared)");
  ok(worstSample <= 0.08, "2. at each sample the ghost is where the car was, within the stored rounding");
  ok(worstBetween <= GHOST_TOL, `2. between samples the ghost is within ${GHOST_TOL} m of where the car was`);
  ok(bytesPerMin < 12000, "2. the stored path stays small (under 12 KB a minute)");
}

/* ---- 3. THE READOUT */
{
  const { g, truth } = runs[0];
  const mid = truth[Math.floor(truth.length / 2)];
  const self = gapOf(g, mid.rt, mid.m), ahead = gapOf(g, mid.rt, mid.m + 50), behind = gapOf(g, mid.rt, mid.m - 80);
  console.log(`  "${self?.text}", "${ahead?.text}", "${behind?.text}"`);
  ok(self?.kind === "level", "3. a run racing its own path reads level");
  ok(ahead?.kind === "ahead" && /^50 m ahead/.test(ahead.text), "3. 50 m further than the ghost reads 50 m ahead");
  ok(behind?.kind === "behind" && /^80 m behind/.test(behind.text), "3. 80 m short of the ghost reads 80 m behind");
  ok(gapOf(g, mid.rt, mid.m + GAP_LEVEL - 1)?.kind === "level" && gapOf(g, mid.rt, mid.m + GAP_LEVEL + 1)?.kind === "ahead", `3. level within ${GAP_LEVEL} m and not beyond`);
  const after = g.endS + 1;
  ok(ghostAt(g, after) === null, "3. the ghost is gone once its run has ended");
  ok(gapOf(g, after, g.endM + 10)?.kind === "past" && gapOf(g, after, g.endM - 10)?.kind === "ended", "3. after it ended: past where it ended, or short of it");
  ok(gapOf(null, mid.rt, mid.m) === null, "3. no ghost, no readout");
  const longest = Math.max(...[gapOf(g, mid.rt, mid.m + 9999), gapOf(g, mid.rt, mid.m - 9999), gapOf(g, after, 99999), gapOf(g, after, 0), self].map((x) => x.text.length));
  console.log(`  longest readout ${longest} characters`);
  ok(longest <= 21, "3. the longest readout fits a 360 px phone beside the throttle slider (21 characters)");
}

/* ---- 4. THE LOOK */
{
  const a0 = ghostAlpha(0), aFar = ghostAlpha(50), aMid = ghostAlpha((GHOST_LOOK.fadeFrom + GHOST_LOOK.fadeTo) / 2);
  console.log(`  alpha on top of the car ${a0.toFixed(2)}, half way ${aMid.toFixed(2)}, clear ${aFar.toFixed(2)}`);
  ok(aFar < 0.5 && aFar > 0.2, "4. clear of the player it is faint, never solid");
  ok(a0 < aMid && aMid < aFar, "4. it fades as it overlaps the player's car");
}

/* ---- 5. WHAT IS NOT A GHOST */
{
  const { g, truth } = runs[0];
  const tape = newTape();
  for (let i = 0; i < 8; i++) recordAt(tape, i * GHOST.every, { x: i, y: 0, z: 0, heading: 0 }, i);
  const good = packTape(tape, CAR_ID, 10);
  ok(unpackGhost(good, CAR_ID) !== null, "5. (the case arose: a good store reads)");
  ok(unpackGhost(good, "hatch") === null, "5. another car's ghost is not this car's");
  ok(unpackGhost({ ...good, v: 0 }, CAR_ID) === null, "5. another version's is not read");
  ok(good.v === 2 && unpackGhost({ ...good, v: 1 }, CAR_ID) === null && scoreKeyOf(CAR_ID) !== ghostKeyOf(CAR_ID), "5. a ghost from the laps before side roads is not read, and the best score, stored apart, is not touched");
  ok(unpackGhost({ ...good, x: good.x.slice(1) }, CAR_ID) === null && unpackGhost({ ...good, y: good.y.map((v, i) => (i === 3 ? "a" : v)) }, CAR_ID) === null && unpackGhost(null, CAR_ID) === null, "5. a broken or empty store is not read");
  const reg = newEndless(1, { car: CAR_ID, sections: true }), test = newEndless(1, { car: CAR_ID, sections: true, limit: 90 }), rig = newEndless(1, { car: RIG_ID, sections: true });
  ok(racesGhost(reg), "5. (the case arose: a regular run races its ghost)");
  ok(!racesGhost(test) && !racesGhost(rig), "5. a test drive and the truck record nothing");
  ok(ghostKeyOf(CAR_ID) !== ghostKeyOf("hatch"), "5. each car its own store");
  void g; void truth;
}

/* ---- 6. THE HEADING the short way round */
{
  const tape = newTape();
  recordAt(tape, 0, { x: 0, y: 0, z: 0, heading: 359 }, 0); recordAt(tape, GHOST.every, { x: 1, y: 0, z: 0, heading: 1 }, 1);
  const h = ghostAt(unpackGhost(packTape(tape, CAR_ID, 0), CAR_ID), GHOST.every / 2).heading;
  console.log(`  half way from 359 to 1: ${h.toFixed(1)}`);
  ok(Math.abs(((h % 360) + 360) % 360 - 0) < 1e-6 || Math.abs(((h % 360) + 360) % 360 - 360) < 1e-6, "6. half way from 359 to 1 degree is 0, not 180");
}

/* ---- 7. THE SWITCH */
{
  const inter = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let clear = true, n = 0;
  for (const [w, h] of [[360, 780], [393, 851], [412, 915], [780, 360], [851, 393], [1024, 1366]]) {
    const size = { w, h }, r = ghostRect(size); n++;
    if (r.w < 44 || r.h < 44 || inter(r, soundRect(size)) || pauseMenuRects(size).some((m) => inter(r, m)) || r.x < 0 || r.x + r.w > w || r.y + r.h > h) { clear = false; console.log(`  ${w}x${h}: ${JSON.stringify(r)}`); }
  }
  ok(n === 6 && clear, "7. the ghost's switch is 44 px or more, on screen, clear of the sound button and the pause menu");
  void pauseRect;
}

/* ---- 8. NEVER IN THE WORLD */
{
  const src = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8");
  const uses = src.split("\n").filter((l) => /ghostA\b/.test(l));
  ok(uses.length > 0, "8. (the case arose: HighwayRun.js draws the ghost)");
  ok(uses.every((l) => !/world\s*=|withDriver|enTick|hwTick|poses:\s*\[[^\]]*ghostA/.test(l)), "8. the ghost never enters the world, the sim's step or the beams");
}

console.log(fails ? `\n${fails} FAILED` : "\nALL PASS");
process.exit(fails ? 1 : 0);
