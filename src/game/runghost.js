/* =====================================================================
   THE GHOST OF YOUR BEST RUN (Jay, 17 December 2026, picking from a list of ideas: "Ghost of your best run: a faint copy of your best drive races alongside you").

   Each car keeps the path of its best-scoring Endless run: the car's place every GHOST.every s of driving, and how far it had gone. The next run of that car draws that path as a faint,
   see-through copy of the car, driving where the best run drove at the same moment, and a small readout says how far ahead of it or behind it the player is. The copy is a drawing only:
   it is never in the world, so nothing touches it and the traffic does not see it. The traffic is not the same either (every run draws its own seed), which is why it is a ghost.

   Per car, because the best is per car (cars.js scoreKeyOf): racing a Hyper's best in an Economy car tells the player nothing. Every Endless run starts in the same place on the same
   road whatever its seed [M, tools/verify-runghost.mjs section 1], so the distance driven since the start is the race between the two. The truck has none: its picture is two
   bodies (rigdraw.js) and a one-body copy of it would be wrong. A test drive (unlocks.js) records nothing and shows nothing: it runs at a held wave and keeps no best.

   Pure, no three, no React: HighwayRun.js records and draws, Game.jsx keeps it through src/storage.js, and the check reads it here.
   ===================================================================== */
import { soundRect } from "./sound.js";
import { isRig } from "./cars.js";

/* A sample every `every` s of driving [invented: a lane change takes about 2 s, so 8 samples; on the loop's bends a straight line between samples is within 0.2 m of the arc at 300 km/h,
   D: chord sagitta (v*every)^2 / 8R, R about 300 m]. `maxS`: a run longer than this keeps its first maxS s [invented: 15 minutes, about 30 KB stored].
   `version` 2 (24 December): driven on a lap with side roads, which starts some 400 m farther round and winds elsewhere. A ghost from before (1) would drive where there is no road now, so it is not read; its best score is stored apart (cars.js scoreKeyOf) and stays. */
export const GHOST = Object.freeze({ every: 0.25, maxS: 900, version: 2 });
/* Each car's ghost, and whether the ghost is shown at all (on unless the player turned it off), through src/storage.js. */
export const ghostKeyOf = (id) => `yourturn.endless.ghost.${id}`;
export const GHOST_ON_KEY = "yourturn.endless.ghostOn";
/* How see-through the copy is [invented, for Jay]: `alpha` when it is clear of the player's car, fading to `near` when the two overlap (both start in the same place), over `fadeFrom` to `fadeTo` m apart. */
export const GHOST_LOOK = Object.freeze({ alpha: 0.38, near: 0.08, fadeFrom: 4, fadeTo: 14 });
/* Within `level` m the readout says level [invented]. */
export const GAP_LEVEL = 5;

/* THE SWITCH, on the pause screen under the sound button (sound.js soundRect, where PAUSE stood), the same size; and the G key. Kept on the 44 px floor (GAME.md rule 7) [invented, for Jay]. */
export const GHOST_BUTTON = Object.freeze({ w: 128, h: 44, gap: 8 });
export const ghostRect = (size) => { const s = soundRect(size); return { kind: "ghost", x: s.x + s.w - GHOST_BUTTON.w, y: s.y + s.h + GHOST_BUTTON.gap, w: GHOST_BUTTON.w, h: GHOST_BUTTON.h }; };
export const ghostLabel = (on) => (on ? "GHOST ON" : "GHOST OFF");
export const GHOST_KEYS = Object.freeze(["g", "G"]);

const MAX_N = Math.floor(GHOST.maxS / GHOST.every) + 1;

/* Whether a run records its path and races a ghost: a regular Endless run in a car, not the truck and not a test drive. `es` is the run (endless.js newEndless). */
export const racesGhost = (es) => !!(es?.def?.endless && es.car && !isRig(es.car) && es.limit == null);

/* A tape being recorded: whole numbers, so what is stored is small. x, y, z in decimetres, the heading in whole degrees, the distance in metres. */
export const newTape = () => ({ x: [], y: [], z: [], h: [], m: [] });

/* Whether a sample is due at run time `rt`, so the pose is worked out only then. */
export const dueAt = (tape, rt) => tape.x.length < MAX_N && rt >= tape.x.length * GHOST.every - 1e-6;
/* Record the car at run time `rt` (s since the start) if its next sample is due. `pose` is the car's pose ({ x, y, z, heading }), `dist` the metres driven. Returns the tape. */
export function recordAt(tape, rt, pose, dist) {
  if (!dueAt(tape, rt) || !pose) return tape;
  tape.x.push(Math.round(pose.x * 10)); tape.y.push(Math.round(pose.y * 10)); tape.z.push(Math.round((pose.z ?? 0) * 10));
  tape.h.push(Math.round(pose.heading ?? 0)); tape.m.push(Math.round(dist ?? 0));
  return tape;
}

/* What is stored: each series as its first value and the steps after it, so a stretch at a steady speed is a run of small numbers. */
const deltas = (a) => a.map((v, i) => (i ? v - a[i - 1] : v));
const sums = (a) => { const out = new Array(a.length); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; out[i] = s; } return out; };
/* `road`: the seed of the road it was driven on (sections.js layoutOf; Jay, 20 December: a different road every run), kept so a later run knows whether it is on the same road; none on the classic lap. `winds`: that road wound through its forests (places.js), as a road drawn before 23 December did not. `wide`: its highway was kept wide past the exits and its
   side roads stood that much farther out (26 December, sections.js WIDE_LANES); a ghost without it is true on the highway, but its side roads are not where this lap's are. */
export function packTape(tape, car, score, road = null, winds = false, wide = false) {
  return { v: GHOST.version, car, every: GHOST.every, score, ...(road != null ? { road } : {}), ...(winds ? { winds: 1 } : {}), ...(wide ? { wide: 1 } : {}), x: deltas(tape.x), y: deltas(tape.y), z: deltas(tape.z), h: deltas(tape.h), m: deltas(tape.m) };
}
/* A stored ghost back as a path in metres and degrees, or null for anything that is not one of this car's (another version, a broken or empty store). */
export function unpackGhost(stored, car) {
  if (!stored || stored.v !== GHOST.version || stored.car !== car || stored.every !== GHOST.every) return null;
  const keys = ["x", "y", "z", "h", "m"], n = stored.x?.length ?? 0;
  if (n < 2 || n > MAX_N || !keys.every((k) => Array.isArray(stored[k]) && stored[k].length === n && stored[k].every(Number.isFinite))) return null;
  const [x, y, z, h, m] = keys.map((k) => sums(stored[k]));
  return { car, score: stored.score ?? 0, road: Number.isFinite(stored.road) ? stored.road : null, winds: !!stored.winds, wide: !!stored.wide, n, x: x.map((v) => v / 10), y: y.map((v) => v / 10), z: z.map((v) => v / 10), h, m, endS: (n - 1) * GHOST.every, endM: m[n - 1] };
}

/* Where the ghost is at run time `rt`: between the two samples either side, the heading the short way round. Null before the start and after its run ended. */
export function ghostAt(g, rt) {
  if (!g || !(rt >= 0) || rt > g.endS) return null;
  const f = rt / GHOST.every, i = Math.min(g.n - 2, Math.floor(f)), u = f - i, lerp = (a) => a[i] + (a[i + 1] - a[i]) * u;
  const dh = ((((g.h[i + 1] - g.h[i]) % 360) + 540) % 360) - 180;
  return { x: lerp(g.x), y: lerp(g.y), z: lerp(g.z), heading: g.h[i] + dh * u, m: lerp(g.m) };
}

/* How see-through to draw it, `apart` m from the player's car. */
export function ghostAlpha(apart) {
  const L = GHOST_LOOK, u = Math.max(0, Math.min(1, (apart - L.fadeFrom) / (L.fadeTo - L.fadeFrom)));
  return L.near + (L.alpha - L.near) * u;
}

/* The readout: short, so the longest fits between the screen's left edge and the throttle slider on a 360 px phone in the night look's pixel font (21 characters at most) [D: pixelfont.js at px 2]. The player's metres against the ghost's at the same run time. `ahead` true, false, or null when level; null altogether with no ghost.
   Once the ghost's run has ended (it crashed there), the player is either past where it ended or still short of it. */
export function gapOf(g, rt, dist) {
  if (!g) return null;
  const at = ghostAt(g, rt);
  if (!at) {
    if (rt < 0) return null;
    return dist >= g.endM ? { kind: "past", text: "Past where best ended" } : { kind: "ended", text: `Best ended at ${(g.endM / 1000).toFixed(1)} km` };
  }
  const gap = dist - at.m, d = Math.round(Math.abs(gap));
  if (d < GAP_LEVEL) return { kind: "level", gap, text: "Level with best" };
  return gap > 0 ? { kind: "ahead", gap, text: `${d} m ahead of best` } : { kind: "behind", gap, text: `${d} m behind best` };
}
