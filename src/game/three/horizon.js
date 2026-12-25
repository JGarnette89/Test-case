/* =====================================================================
   THE FAR HORIZON OF A PLACE (game/places.js): what stands past the haze, a painted strip all the way round. A downtown's towers, a suburb's slabs, flat fields with a line of trees, silos and wind turbines, or
   ridge behind ridge of forest. As one place turns into the next its strip sinks away and the other's rises, so a city shows on the horizon before the road reaches it.
   Two looks draw the same strips (paintHorizon): the smooth one as a ring round the camera (newRing), and Night Raster in its own pass, over its sky (nightraster/post.js).
   `paintHorizon` uses fillStyle and fillRect only, as the raster's sky does (nightraster/backdrop.js), so a check can paint it on a stand-in. Every number [invented, for the look].
   ===================================================================== */
import * as THREE from "three";

const stream = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/* Paint `kind`'s strip on a clear W by H square of `g`: C = { far, near (its two depths' colours), window (null: unlit), red (a tower's light; null: none) }. `s`: the size of its smallest detail, px. */
export function paintHorizon(g, W, H, kind, C, seed = 7, s = 1) {
  const r = stream(seed * 131 + kind.length * 17 + kind.charCodeAt(0)), px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  /* towers from x to x: `up(f)` the tallest there, f of the way round */
  const towers = (c, up, w0, w1, lit, gap) => {
    for (let x = 0; x < W;) {
      const w = (w0 + r() * (w1 - w0)) * s, h = H * up(x / W) * (0.35 + 0.65 * r()), y = H - h;
      px(x, y, w, h, c);
      if (h > H * 0.3 && r() < 0.5) px(x + w * 0.25, y - 2 * s, w * 0.5, 2 * s, c);
      if (h > H * 0.45 && r() < 0.4) px(x + w * 0.5, y - H * 0.07, s, H * 0.07, c);
      if (lit && C.window) for (let wy = y + 2 * s; wy < H - 2 * s; wy += 2 * s) for (let wx = x + s; wx < x + w - s; wx += 2 * s) if (r() < 0.2) px(wx, wy, s, s, r() < 0.8 ? C.window : "#c9812a");
      if (lit && C.red && h > H * 0.42) px(x + w * 0.5, y - s, s, s, C.red);
      x += w + (r() < gap ? r() * 9 * s : 0);
    }
  };
  /* a ridge: waves of three lengths whose edge is ragged with trees */
  const ridge = (c, base, tall, k, trees) => {
    const a = r() * 6.28, b = r() * 6.28, d = r() * 6.28, w = trees ? 2 * s : s;
    for (let x = 0; x < W; x += w) { const t = (x / W) * 6.283, y = base + tall * (0.5 + 0.28 * Math.sin(k * t + a) + 0.16 * Math.sin(2 * k * t + b) + 0.1 * Math.sin(5 * k * t + d)) + (trees ? r() * Math.min(0.022, tall * 0.35) : 0); px(x, H - H * y, w, H * y, c); }
  };
  const downtown = (f) => { const q = Math.min(1, Math.abs(((f * 2 + 0.25) % 1) - 0.5) * 2.4); return 0.2 + 0.62 * (1 - q) ** 1.4; };   // two bunches of towers round the horizon, low town between
  if (kind === "city") { towers(C.far, (f) => downtown(f + 0.03) * 1.05, 3, 8, false, 0.2); towers(C.near, (f) => downtown(f) * 0.72, 5, 13, true, 0.15); }
  else if (kind === "metro") { towers(C.far, () => 0.24, 4, 12, false, 0.6); towers(C.near, () => 0.15, 7, 20, true, 0.5); for (let i = 0; i < 9; i++) { const x = ((i + 0.2 + r() * 0.6) / 9) * W, h = 0.16 + r() * 0.13, w = (6 + r() * 9) * s; px(x, H * (1 - h), w, H * h, C.near); if (C.window) for (let y = 1 - h + 0.02; y < 0.97; y += 0.03) for (let k = 1; k < w / s - 1; k += 2) if (r() < 0.3) px(x + k * s, H * y, s, s, C.window); } }
  else if (kind === "plain") { ridge(C.far, 0.03, 0.06, 5, true); ridge(C.near, 0.012, 0.04, 9, true); }   // fields and woods with nothing on them: where the real barns and turbines are drawn (farland.js)
  else if (kind === "forest") { ridge(C.far, 0.2, 0.36, 3, false); ridge(C.near, 0.1, 0.24, 5, true); }
  else {
    ridge(C.far, 0.025, 0.05, 5, true); ridge(C.near, 0.01, 0.045, 9, true);
    const n = kind === "country" ? 10 : 7;
    for (let i = 0; i < n; i++) { const x = r() * W; px(x, H * 0.935, 7 * s, H * 0.065, C.near); px(x + 9 * s, H * 0.915, 2 * s, H * 0.085, C.near); if (C.window) px(x + 3 * s, H * 0.95, s, s, C.window); }   // a barn and its silo
    if (kind === "country") for (let i = 0; i < 8; i++) {   // wind turbines, their blades at three different turns
      const x = r() * W, y = H * (0.66 + r() * 0.1), l = H * 0.11, a = r() * 2;
      px(x, y, s, H - y, C.far);
      for (let k = 0; k < 3; k++) { const t = a + k * 2.094; for (let q = 0; q < l; q += s) px(x + Math.cos(t) * q, y + Math.sin(t) * q, s, s, C.far); }
      if (C.red) px(x, y, s, s, C.red);
    }
  }
}

/* ---- the smooth look's ring ---- */
const FRAG = /* glsl */ `
uniform sampler2D tA, tB; uniform float wA, wB, veil, softA, softB, skirt; uniform vec3 sky; varying vec2 vUv;
vec4 strip(sampler2D t, float w) { float v = max(vUv.y, 0.0) / max(w, 0.001); return v < 1.0 ? texture2D(t, vec2(vUv.x, v)) : vec4(0.0); }
void main() {
  if (vUv.y < 0.0 && skirt < 0.5) discard;
  float y = max(vUv.y, 0.0);
  vec4 a = strip(tA, wA), b = strip(tB, wB);
  bool two = b.a > a.a; vec4 c = two ? b : a;
  if (c.a < 0.02) discard;
  gl_FragColor = vec4(mix(c.rgb / max(c.a, 0.001), sky, veil + (1.0 - veil) * max(0.55 * pow(1.0 - y, 6.0), (two ? softB : softA) * (1.0 - smoothstep(0.02, 0.12, y)))), c.a);
  #include <colorspace_fragment>
}`;
const SOFT = { country: 0.85, rural: 0.85 };   // how far a flat place's low line of trees melts into the haze at its foot: drawn hard over the fields' haze it read as a far shore
const SKIRT = 0.09;   // below its foot, the same share: the foot's colour goes on down behind the far land (farland.js), or on a way down a band of sky showed between the two
export const RING_UP = 0.27, RING_LOW = 0.004;   // its height and its foot's drop below the eye, as shares of its distance
export function newRing(parent) {
  const U = { tA: { value: null }, tB: { value: null }, wA: { value: 1 }, wB: { value: 0 }, veil: { value: 0 }, softA: { value: 0 }, softB: { value: 0 }, skirt: { value: 0 }, sky: { value: new THREE.Color() } };
  const tall = RING_UP + RING_LOW, geo = new THREE.CylinderGeometry(1, 1, tall + SKIRT, 48, 1, true); geo.translate(0, (tall + SKIRT) / 2 - RING_LOW - SKIRT, 0);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) > 0.5 ? 1 : -SKIRT / tall);
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.userData.kind = "horizon"; mesh.visible = false; parent.add(mesh);
  let tex = new Map(), key = "";
  const strip = (kind, C) => {
    let t = tex.get(kind); if (t) return t;
    if (typeof document === "undefined") return null;
    const c = Object.assign(document.createElement("canvas"), { width: 1024, height: 128 }); paintHorizon(c.getContext("2d"), 1024, 128, kind, C, 7, 1);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.premultiplyAlpha = true; tex.set(kind, t); return t;
  };
  return {
    mesh,
    /* p = { a, b, f } (places.js placeAt), the eye and how far the ring stands from it, the sky's colour now, `veil` 0 to 1 how much the weather hides it, the look's key and its colours */
    show(p, eye, far, sky, veil, k, C, dip = 0, skirt = false) {   // `dip`: how far under the eye's level the land is lost in the haze, as a share of the distance (a truck's camera stands high, and a strip at its eye's own level hung over a band of sky)
      if (k !== key) { for (const t of tex.values()) t.dispose(); tex = new Map(); key = k; }
      U.tA.value = strip(p.a, C); U.tB.value = strip(p.b, C); U.wB.value = p.a === p.b ? 0 : p.f * (p.upB ?? 1); U.wA.value = (p.a === p.b ? 1 : 1 - p.f) * (p.upA ?? 1);
      U.softA.value = SOFT[p.a] ?? 0; U.softB.value = SOFT[p.b] ?? 0;
      U.skirt.value = skirt ? 1 : 0; U.sky.value.copy(sky); U.veil.value = veil;
      mesh.visible = !!U.tA.value && veil < 0.97; mesh.position.copy(eye); mesh.position.y -= Math.max(0, dip - RING_LOW) * far; mesh.scale.setScalar(far); mesh.updateMatrixWorld();
    },
    hide() { mesh.visible = false; },
    dispose() { for (const t of tex.values()) t.dispose(); geo.dispose(); mat.dispose(); },
  };
}
