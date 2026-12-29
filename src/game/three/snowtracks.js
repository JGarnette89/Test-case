/* =====================================================================
   THE FRESH TRACKS IN THE SNOW, DRAWN (Jay, 23 December 2026: "id like to see the cars make fresh tracks if possible, including the user car"). Two dark lines behind every vehicle on a road under
   snow, where its own wheels went: a driver who wanders leaves a wandering pair, one who holds a line leaves a straight one, and yours are in front of the camera, behind the car, and in any mirror.
   How dark is how packed the snow is there (sim/tracks.js darkOf): the darker, the better it holds, the player's car and the traffic alike. They fade back to snow as the sim fills them.

   ONE STRIP, ONE SIZE, for the whole run: PIECES pieces of STEP m, both wheels in one, laid one after another, and when it is full the oldest is used again. One draw a frame, and only the pieces laid
   since the last frame are sent to the GPU, so what it costs doesn't grow with the run: `spent` says what the last frame sent.
   IN HEAVY RAIN (Jay, the same day: "In heavy rain we could even have some quickly fading tire tracks, similar to snow") the same strip draws the lines the wheels clear of water: see-through, so the lane lines show, and gone in seconds
   (endless.js WATER.FADE, the time the sim gives them).
   Later tracks lie over earlier ones, always, and never fight them for the same pixel. Snow's are opaque; and whatever is drawn, the picture's own alpha is left as it was, which the Night Raster's pass reads (nightraster/post.js). Lit like the road, so it is the same in every look. Drawing only: the sim's own tracks are not read back from it.
   ===================================================================== */
import * as THREE from "three";
import { TRACKS, SNOW_ROAD, DEEP_ROAD, darkOf } from "../../sim/tracks.js";

export const PIECES = 4096, STEP = 2;   // about 15 s of the busiest road, 350 m behind a car at 85 km/h [M: tools/verify-sideroads.mjs 16]; m, under half a car, so a piece appears under it
const HALF_W = 0.17, UP = 0.055;        // m: half a wheel's mark; above the road, over the packed snow and the old tracks (surroundings.js snowOn, 0.034 and up to 0.046) [invented; instrument]
const LOST = 8;                         // m: a vehicle that has moved farther than this between frames was put there, not driven [instrument]
const WATER_FADE = 2, WET_A = 0.5;       // s, and how much of a freshly cleared line covers the wet road [restated: endless.js WATER.FADE; invented]
export const WET_TONE = Object.freeze({ day: 0x23272c, dusk: 0x1f2126, night: 0x59616e });   // a cleared line: the dark road through the sheen by day, and by night less black than the water beside it [invented]
export const DEEP_T = 1e5;                     // s added to when a piece in deep snow was laid, so the shader knows which snow it fades back to [instrument: no run is that long, and a float still holds it to 0.01 s]
const V = 8;                            // corners a piece

export function newSnowTracks(scene) {
  const pos = new Float32Array(PIECES * V * 3), col = new Float32Array(PIECES * V * 3), born = new Float32Array(PIECES * V), idx = new Uint16Array(PIECES * 12 * 2), up = new Int8Array(PIECES * V * 3);
  for (let i = 0; i < PIECES; i++) for (let w = 0; w < 2; w++) { const o = i * V + w * 4; idx.set([o, o + 1, o + 2, o + 2, o + 1, o + 3], i * 12 + w * 6); }
  idx.copyWithin(PIECES * 12, 0, PIECES * 12);   // the strip's corners twice over, so that from any piece on it can be drawn oldest to newest in one go
  for (let i = 0; i < PIECES * V; i++) up[i * 3 + 1] = 127;
  const geo = new THREE.BufferGeometry(), A = { position: new THREE.BufferAttribute(pos, 3), color: new THREE.BufferAttribute(col, 3), born: new THREE.BufferAttribute(born, 1) };
  for (const [name, a] of Object.entries(A)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); }
  geo.setAttribute("normal", new THREE.BufferAttribute(up, 3, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
  const now = { value: 0 }, snow = { value: new THREE.Color(SNOW_ROAD) }, deep = { value: new THREE.Color(DEEP_ROAD) };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, depthWrite: false,
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // tracks over tracks lie in one plane: drawn in the order they were laid, the newest last, and none hides another by its depth, so none flickers
  mat.onBeforeCompile = (s) => {
    s.uniforms.tNow = now; s.uniforms.snowC = snow; s.uniforms.deepC = deep;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float born;\nuniform float tNow;\nuniform vec3 snowC;\nuniform vec3 deepC;\nvarying float vA;").replace("#include <color_vertex>", `#include <color_vertex>\nfloat inWet = step(${(DEEP_T * 1.5).toFixed(1)}, born), inDeep = step(${(DEEP_T / 2).toFixed(1)}, born) - inWet, age = max(0.0, tNow - born + (inDeep + 2.0 * inWet) * ${DEEP_T.toFixed(1)});\nvColor.rgb = mix(mix(snowC, deepC, inDeep), vColor.rgb, max(inWet, exp(-age / ${TRACKS.FILL.toFixed(1)})));\nvA = mix(1.0, ${WET_A.toFixed(2)} * exp(-age / ${WATER_FADE.toFixed(1)}), inWet);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vA;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vA;");
  };
  /* `forceSinglePass`: three draws a see-through thing with two sides twice, its far side first, and marks its material changed both times, so its whole shader was looked up again four times a picture with nothing on the road; a flat strip has one side to see */
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -1;   // see-through things are drawn after all the solid ones, the road among them; and of those, first, so a beam or a lamp's glow lies over a track
  mesh.userData.kind = "snow-tracks";
  scene.add(mesh);   // there from the start with nothing in it, so its shader is ready before the first snow
  const last = new Map(), C = new THREE.Color(), spent = { pieces: 0, bytes: 0 };
  let next = 0, laid = 0, frame = 0, tone = WET_TONE.day;

  /* one piece from `a` to `b`, each { x, y, z, nx, ny, g, p }: the middle, the way to the right, the wheels' half gauge, how packed */
  const put = (a, b, t) => {
    const o = next * V;
    let k = 0;
    for (const w of [-1, 1]) for (const q of [a, b]) for (const s of [-HALF_W, HALF_W]) {
      const off = w * q.g + s, i = (o + k) * 3;
      pos[i] = q.x + q.nx * off; pos[i + 2] = q.y + q.ny * off; pos[i + 1] = q.z + UP + (api.lift ? api.lift(pos[i], pos[i + 2]) : 0);
      C.setHex(q.wet ? tone : darkOf(q.p, q.deep)); col[i] = C.r; col[i + 1] = C.g; col[i + 2] = C.b;
      born[o + k] = t + (b.wet ? 2 * DEEP_T : b.deep ? DEEP_T : 0); k++;
    }
    next = (next + 1) % PIECES; laid = Math.min(PIECES, laid + 1);
  };
  const api = {
    mesh, last, spent, lift: null,   // `lift` (x, y): what a banked bend adds to the road's height (game/bank.js)
    get laid() { return laid; },
    /* One frame: `poses` of every vehicle (the player's too), `t` the world's time, s, `under(pose)`: null off the snow, or { g, p }: half its gauge, m, and how packed the snow under it is. */
    update(poses, t, under) {
      const from = next; let n = 0; frame++;
      now.value = t;
      if (under) for (const a of poses) {
        if (a.ped || a.x == null) continue;
        const s = under(a), was = last.get(a.id);
        if (!s) { if (was) last.delete(a.id); continue; }
        const h = ((a.heading ?? 0) * Math.PI) / 180, q = { x: a.x, y: a.y, z: a.z ?? 0, nx: -Math.sin(h), ny: Math.cos(h), g: s.g, p: s.p, deep: !!s.deep, wet: !!s.wet, frame }, d = was ? Math.hypot(q.x - was.x, q.y - was.y) : Infinity;
        if (d < STEP) { was.frame = frame; continue; }
        if (d < LOST && n < PIECES) { put(was, q, t); n++; }
        last.set(a.id, q);
      }
      for (const [id, q] of last) if (q.frame !== frame) last.delete(id);   // gone from the road
      spent.pieces = n; spent.bytes = n * V * 28;
      if (n) {
        for (const a of Object.values(A)) {
          const size = a.itemSize * V;
          a.clearUpdateRanges();
          if (from + n <= PIECES) a.addUpdateRange(from * size, n * size); else { a.addUpdateRange(from * size, (PIECES - from) * size); a.addUpdateRange(0, (from + n - PIECES) * size); }
          a.needsUpdate = true;
        }
        geo.setDrawRange((laid < PIECES ? 0 : next) * 12, laid * 12);
      }
    },
    /* The time of day, for the lines cleared of water. */
    setTime(time) { tone = WET_TONE[time] ?? WET_TONE.day; },
    /* A new road: none of the last one's tracks. */
    clear() { last.clear(); next = laid = 0; geo.setDrawRange(0, 0); },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
  return api;
}
