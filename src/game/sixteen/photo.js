/* =====================================================================
   THE 16-BIT LOOK's VEHICLES, AS SPRITES THE GAME MAKES FROM ITS OWN 3D MODELS (Jay, 26 December 2026: sprites had "sounded like too much work"; hand-drawn ones still are). A vehicle's shape, as three/fleet.js fused it, is
   photographed from one of a few set angles at a set size: three samples a side to each pixel, in a few flat tones by the way each face looks, then DEVELOPED: a pixel is what most of its samples are, with an ink line round the whole and
   a flat patch of shadow under it. The picture is kept on a sheet and laid on the screen pixel for pixel (sprites.js). So a new car, its paint, its parts and its dents need no art.

   THE SHEET is cut into squares of a few sizes; when one size is full, the picture longest unused gives up its square. Everything stays on the GPU: nothing is read back. A picture is made once, a few a frame at most (sprites.js BUDGET).
   Every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import * as THREE from "three";
import { RASTER, baseTime } from "../nightraster/palette.js";
import { PICTURE, grade } from "./palette.js";

export const PHOTO = Object.freeze({ over: 3, sheet: 2048, squares: [[256, 2], [128, 3], [64, 8], [32, 12], [16, 12]], most: 250, eye: [7, 42] });   // samples a side; px; [a square's side, rows of them]; px a picture's longest side; the photographer's distance, m, from and to
const O = PHOTO.over, SHOT = (PHOTO.most + 6) * O;

/* what a point is: 0 paint, 1 glass, 2 a tail lamp, 3 an indicator, 4 a lamp that shines ahead, 5 anything else; and its tone, 0 dark to 4 bright */
const SHOT_VERT = `attribute vec3 fCol, fEmi, fKind; varying vec3 vN, vC, vK, vE, vP; varying float vUp; uniform float H; void main() { vN = mat3(modelMatrix) * normal; vC = fCol; vE = fEmi; vK = fKind; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vUp = w.y / H; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SIGHT = `varying vec3 vN, vC, vK, vE, vP; varying float vUp; uniform vec3 paint, eyeDir; uniform vec2 lit; uniform float tall;   // lit: the tail lamps (0 off, 1 running, 2 braking) and the indicators (-1, 0, 1)
vec3 facing(vec3 toEye) { vec3 n = tall > 0.0 ? normalize(vN) : normalize(cross(dFdx(vP), dFdy(vP))); return dot(n, toEye) < 0.0 ? -n : n; }   // a truck is a box: its own flat faces, not the soft corners
void sight(vec3 toEye, out float kind, out float tone, out vec3 c) {   // toEye: from the point to the eye, for which way its face looks; the light is by eyeDir, one for the whole vehicle
  vec3 n = facing(toEye);
  float slot = floor(vK.z + 0.5), lum = dot(vC, vec3(0.3, 0.55, 0.15));
  vec3 e = normalize(vec3(eyeDir.x, 0.0, eyeDir.z));
  float t = dot(n, normalize(e * 0.62 + vec3(0.0, 0.8, 0.0) + vec3(e.z, 0.0, -e.x) * -0.34)) + tall * (vUp - 0.45) + (tall > 0.0 ? 0.0 : 0.09 * n.y);   // tall: darker toward the ground, but on the flat sides of a truck that was a line half way up
  tone = t > 0.97 ? 4.0 : t > 0.8 ? 3.0 : t > 0.5 ? 2.0 : t > 0.2 ? 1.0 : 0.0;
  kind = slot == 1.0 ? 0.0 : slot == 2.0 ? 2.0 : slot >= 3.0 ? 3.0 : dot(vE, vec3(1.0)) > 0.4 ? 4.0 : (lum < 0.05 && vK.x < 0.35 && vUp > 0.42) ? 1.0 : 5.0;
  c = kind == 0.0 ? paint : vC;
  if (kind == 1.0) tone = floor(clamp(vUp, 0.0, 0.99) * 5.0);
  if (kind == 2.0) tone = lit.x;
  if (kind == 3.0) tone = (slot == 3.0 ? lit.y < -0.5 : lit.y > 0.5) ? 1.0 : 0.0;
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}`;
const SHOT_FRAG = `${SIGHT}
void main() { float kind, tone; vec3 c; sight(eyeDir, kind, tone, c); gl_FragColor = vec4((kind * 8.0 + tone + 1.0) / 64.0, c); }`;
/* the screen's colour for a point; `k`, where a streak of sky lies on the glass (0 to 26); a = 0.9: a lamp that is on, which alone may glow (sprites.js) */
const INKS = `uniform float small, red; uniform vec3 hour, beam;
vec4 inked(float kind, float tone, vec3 c, float k) {
  if (kind == 1.0) {   // glass: dark, lighter to its top, with two streaks of sky across it
    vec3 g = tone < 1.0 ? vec3(0.07, 0.08, 0.2) : tone < 2.0 ? vec3(0.08, 0.1, 0.25) : tone < 3.0 ? vec3(0.1, 0.13, 0.32) : tone < 4.0 ? vec3(0.14, 0.19, 0.43) : vec3(0.24, 0.34, 0.64);
    if (small < 0.5 && tone > 1.0 && (k < 4.0 || floor(k) == 6.0)) g += 0.28; c = g * hour;
  } else if (kind == 2.0) c = tone > 1.5 ? vec3(1.0, 0.2, 0.16) : tone > 0.5 ? vec3(0.86, 0.1, 0.12) : mix(vec3(0.74, 0.08, 0.1), vec3(0.36, 0.0, 0.1), red) * mix(vec3(1.0), hour, 0.5);
  else if (kind == 3.0) c = tone > 0.5 ? vec3(1.0, 0.76, 0.2) : vec3(0.72, 0.36, 0.12) * hour;
  else if (kind == 4.0) c = beam;
  else {
    float m = tone < 1.0 ? 0.38 : tone < 2.0 ? 0.58 : tone < 3.0 ? 0.84 : tone < 4.0 ? 1.03 : 1.1, l = dot(c, vec3(0.3, 0.55, 0.15));
    if (max(c.r, max(c.g, c.b)) < 0.16) c += 0.05 + 0.03 * tone;
    if (small > 0.5) m = 0.18 + 0.86 * m;   // far off, no tone so dark that a car sinks into the road
    if (tone < 2.0) m += (tone < 1.0 ? 0.24 : 0.18) * smoothstep(0.6, 0.85, l);   // white in the shade is still light: a trailer's side was the road's own grey
    c = (c + (c - l) * 0.22) * m; c *= tone < 2.0 ? vec3(0.92, 0.94, 1.16) : vec3(1.0); if (tone > 3.5) c = mix(c, vec3(1.0), 0.28); c *= hour;
  }
  return vec4(floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5) / 31.0, kind == 4.0 || (kind > 1.5 && kind < 3.5 && tone > 0.5) ? 0.9 : 1.0);
}`;
const DEVELOP = `uniform sampler2D tShot; uniform vec2 at, size, foot, oval; uniform float ink; uniform vec3 under, outline; varying vec2 vUv;
${INKS}
vec4 take(ivec2 p) { if (p.x < 0 || p.y < 0 || p.x >= int(size.x) * ${O} || p.y >= int(size.y) * ${O}) return vec4(0.0); return texelFetch(tShot, p, 0); }
float full(ivec2 q) { float n = 0.0; for (int i = 0; i < ${O * O}; i++) if (take(q * ${O} + ivec2(i % ${O}, i / ${O})).r > 0.0) n += 1.0; return n; }
void main() {
  ivec2 q = ivec2(floor(gl_FragCoord.xy - at)) - 1;   // the pixel of the picture; a ring of one is left round it for the ink
  vec4 s[${O * O}]; float n = 0.0;
  for (int i = 0; i < ${O * O}; i++) { s[i] = take(q * ${O} + ivec2(i % ${O}, i / ${O})); if (s[i].r > 0.0) n += 1.0; }
  if (n * 2.0 <= ${(O * O).toFixed(1)}) {
    bool edge = ink > 0.5 && (full(q + ivec2(1, 0)) > 4.5 || full(q - ivec2(1, 0)) > 4.5 || full(q + ivec2(0, 1)) > 4.5 || full(q - ivec2(0, 1)) > 4.5);
    vec2 d = (vec2(q) + 0.5 - foot) / oval;
    if (edge) gl_FragColor = vec4(outline, 1.0); else if (dot(d, d) < 1.0) gl_FragColor = vec4(under, 1.0); else gl_FragColor = vec4(0.0);
    return;
  }
  vec4 best = vec4(0.0); float most = 0.0;
  for (int i = 0; i < ${O * O}; i++) {
    if (s[i].r <= 0.0) continue; float v = 0.0, k = floor((s[i].r * 64.0 - 0.5) / 8.0);
    for (int j = 0; j < ${O * O}; j++) if (abs(s[i].r - s[j].r) < 0.004 && distance(s[i].gba, s[j].gba) < 0.03) v += 1.0;
    if (k > 1.5 && k < 4.5) v *= small > 0.5 ? 4.0 : 1.7;   // a lamp is seen however small it is
    if (v > most) { most = v; best = s[i]; }
  }
  float code = floor(best.r * 64.0 - 0.5), kind = floor(code / 8.0);
  gl_FragColor = inked(kind, code - kind * 8.0, best.gba, mod(float(q.x - q.y), 26.0));
}`;
const HOURS = { day: [1, 1, 1], dusk: [0.96, 0.8, 0.84], night: [0.5, 0.58, 0.82] };   // what the hour makes of paint
/* how near a paint is to a tail lamp that is off, 0 to 1: on a red car the lamps are drawn darker, or they are not seen until it brakes */
/* paint in another car's headlights (three/carlight.js), and in how many steps it comes up to that */
export const HEADLIT = [1.08, 1, 0.84], STEPPED = "float stepped(float k) { return floor(clamp(k, 0.0, 1.0) * 4.0 + 0.5) / 4.0; }";
export const tallOf = (H) => (H > 2.3 ? 0 : 0.16);
export const redness = ({ r, g, b }) => (r > 0.3 && Math.max(g, b) < r * 0.12 ? 1 : 0);   // the paint as three keeps it, linear
const of255 = (h) => new THREE.Color().setRGB(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), THREE.LinearSRGBColorSpace);

export function newPhotos(renderer) {
  const LIFT = { value: new THREE.Vector3(1, 1, 1) };
  const N = THREE.NearestFilter, rt = new THREE.WebGLRenderTarget(PHOTO.sheet, PHOTO.sheet, { minFilter: N, magFilter: N, depthBuffer: false, generateMipmaps: false }), film = new THREE.WebGLRenderTarget(SHOT, SHOT, { minFilter: N, magFilter: N, generateMipmaps: false });
  const U = { paint: { value: new THREE.Color() }, eyeDir: { value: new THREE.Vector3() }, lit: { value: new THREE.Vector2() }, H: { value: 1.4 }, tall: { value: 0.16 } }, shot = new THREE.ShaderMaterial({ uniforms: U, vertexShader: SHOT_VERT, fragmentShader: SHOT_FRAG, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, fog: false });
  const V = (x) => ({ value: x }), D = { tShot: V(film.texture), at: V(new THREE.Vector2()), size: V(new THREE.Vector2()), foot: V(new THREE.Vector2()), oval: V(new THREE.Vector2()), ink: V(1), small: V(0), red: V(0), hour: V(new THREE.Color()), under: V(new THREE.Color()), outline: V(new THREE.Color()), beam: V(new THREE.Color()) };
  const dev = new THREE.ShaderMaterial({ uniforms: D, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: DEVELOP, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dev), room = new THREE.Scene(), stage = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), P = new THREE.Vector3(), clear = new THREE.Color();
  quad.frustumCulled = false; room.add(quad); stage.matrixWorldAutoUpdate = false; cam.matrixWorldAutoUpdate = false;
  const models = [0, 1].map(() => { const m = new THREE.Mesh(undefined, shot); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.frustumCulled = false; stage.add(m); return m; });
  /* the squares */
  const shelves = []; { let y = 0; for (const [side, rows] of PHOTO.squares) { const list = []; for (let r = 0; r < rows; r++, y += side) for (let x = 0; x + side <= PHOTO.sheet; x += side) list.push({ x, y, key: null, map: null, used: -1 }); shelves.push({ side, list }); } if (y > PHOTO.sheet) throw new Error(`the sprites' sheet is ${y} px tall`); }
  let frame = 0, key = "", made = 0;
  const square = (side) => { const s = shelves.filter((q) => q.side >= side).pop(); if (!s) return null; let best = null; for (const q of s.list) { if (!q.map) return q; if (q.used < frame && (!best || q.used < best.used)) best = q; } return best; };
  /* THE POINTS THAT MAKE A SHAPE'S OUTLINE from any side: the farthest vertex each of 60 ways, found once a shape, so that a picture's size is known without asking every vertex. */
  const hulls = new WeakMap(), WAYS = Array.from({ length: 60 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 60, a = i * 2.39996, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
  const hullOf = (geo) => { let h = hulls.get(geo); if (h) return h; const p = geo.attributes.position, best = WAYS.map(() => -Infinity), at = WAYS.map(() => 0); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); for (let k = 0; k < 60; k++) { const d = x * WAYS[k][0] + y * WAYS[k][1] + z * WAYS[k][2]; if (d > best[k]) { best[k] = d; at[k] = i; } } } h = [...new Set(at)].map((i) => [p.getX(i), p.getY(i), p.getZ(i)]); hulls.set(geo, h); return h; };
  /* CLOSE BY, NO PICTURE (Jay, 27 December: "When passing a car, especially trucks, the model appears to veer into you"): one taken from a single point shows a truck as long as the camera is far off at a wrong angle, and laid flat it
     hung over the next lane. So the model itself is drawn there, in the same tones and colours, and pass.js puts the line round it (`near`, sprites.js NEAR_BY). `by` as the sheets' own. */
  const nearU = (by) => ({ paint: V(new THREE.Color()), eyeDir: V(new THREE.Vector3()), lit: V(new THREE.Vector2()), H: V(1.4), tall: V(0.16), eyeAt: V(new THREE.Vector3()), small: V(0), red: V(0), lampAt: V(new THREE.Vector3()), lampK: V(0), lift: LIFT, hour: D.hour, beam: D.beam, by });
  const LINEAR = "vec4 out1(vec3 c, float a) { return vec4(mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)), a); }\n";
  const near = (by) => new THREE.ShaderMaterial({ uniforms: nearU(by), side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, fog: false,
    vertexShader: `attribute vec3 fCol, fEmi, fKind; uniform mat4 own; uniform float H; varying vec3 vN, vC, vK, vE, vP; varying float vUp; void main() { vN = mat3(own) * normal; vC = fCol; vE = fEmi; vK = fKind; vP = (own * vec4(position, 1.0)).xyz; vUp = vP.y / H; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${SIGHT}\n${INKS}\n${LINEAR}${STEPPED}\nuniform vec3 eyeAt, by, lift, lampAt; uniform float lampK; void main() { float kind, tone; vec3 c; sight(eyeAt - vP, kind, tone, c); vec4 o = inked(kind, tone, c, mod((vP.y - vP.x * 0.4 + vP.z) * 30.0, 26.0)); if (lampK > 0.0 && o.a > 0.95) o.rgb *= mix(vec3(1.0), lift, stepped(lampK * max(dot(facing(eyeAt - vP), normalize(lampAt - vP)), 0.0) * mix(1.0, 0.5, smoothstep(0.5, 2.2, vP.y - lampAt.y)))); gl_FragColor = out1(min(o.rgb * by, vec3(1.0)), o.a < 0.95 ? ${RASTER.spriteAlpha.toFixed(2)} : ${PICTURE.nearMark.toFixed(2)}); }` });
  const shade = (by) => new THREE.ShaderMaterial({ uniforms: { under: D.under, by }, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: `${LINEAR}uniform vec3 under, by; void main() { gl_FragColor = out1(min(under * by, vec3(1.0)), ${PICTURE.flatMark.toFixed(2)}); }` });
  return {
    texture: rt.texture, near, shade, lift: LIFT, get made() { return made; }, get frame() { return frame; },
    /* A new frame, for the look's `k` (sixteenLook's key) and its colours: another hour's pictures are other pictures. */
    begin(k, L) {
      frame++; const t = baseTime(k); if (k === key) return; const fresh = !key || baseTime(key) !== t; key = k;
      if (fresh)   // the weather alone changes only the shade under a car and its lamps by day: what is taken from now on has them
        for (const s of shelves) for (const q of s.list) { q.map?.delete(q.key); q.map = null; q.key = null; q.used = -1; }
      D.hour.value.setRGB(...HOURS[t], THREE.LinearSRGBColorSpace); LIFT.value.set(...HEADLIT.map((v, i) => Math.max(1, v / HOURS[t][i]))); D.outline.value.copy(of255(L.outline)); D.under.value.copy(of255(L.asphalt)).multiplyScalar(0.62); D.beam.value.copy(of255(t === "day" ? grade("#e4ecf8", k) : "#fff6d0"));
    },
    get(map, k) { const q = map.get(k); if (q) q.used = frame; return q ?? null; },
    /* THE PICTURE of `parts` = [{ geo, matrix (in the vehicle's own frame) }], seen from `az` and `el` degrees (0 is its nose, 180 its tail) at `s` px a metre at the point `off` m from its middle toward the eye (`dist` m off), where it will stand on the
       screen; kept in `map` under `k`. `size` its length, width and height, m. Null when no square is free. */
    take(map, k, parts, { paint, tail, blink, az, el, s, off, dist, size: [L, W, H] }) {
      const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, dx = Math.cos(a), dz = Math.sin(a), eye = Math.max(PHOTO.eye[0], Math.min(PHOTO.eye[1], dist), L * 0.62 + 3), s0 = (s * (eye - off * Math.cos(e))) / eye;
      cam.position.set(dx * Math.cos(e), Math.sin(e), dz * Math.cos(e)); U.eyeDir.value.copy(cam.position); if (!tallOf(H)) U.eyeDir.value.set(Math.sign(dx) || 1, 0, 0);   // a box is lit from straight behind it, or before, as it is close by: no face changes its tone as it comes
      cam.position.multiplyScalar(eye); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const seen = (x, y, z) => { P.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const q = eye / Math.max(1, -P.z); return [P.x * q * s0, P.y * q * s0]; };
      for (const p of parts) for (const [x, y, z] of hullOf(p.geo)) { P.set(x, y, z).applyMatrix4(p.matrix); const [u, v] = seen(P.x, P.y, P.z); if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
      /* its shadow: an oval on the ground, flat as the eye's height has it */
      const hw = (Math.abs(dz) * L * 0.8 + Math.abs(dx) * W) * 0.5 * s + 0.6, hh = Math.max(0.9, (Math.abs(dx) * L + Math.abs(dz) * W) * 0.46 * Math.sin(e) * s);
      const l = Math.floor(Math.min(x0, -hw)) - 1, r = Math.ceil(Math.max(x1, hw)) + 1, b = Math.floor(Math.min(y0, -hh)) - 1, t = Math.ceil(y1) + 1, w = r - l, h = t - b; if (!(w > 0 && h > 0) || Math.max(w, h) > PHOTO.most + 4) return null;
      const q = square(Math.max(w, h) + 2); if (!q) return null; q.map?.delete(q.key);
      const [, fy] = seen(dx * off, 0, dz * off);
      const was = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, ca = renderer.getClearAlpha(); renderer.getClearColor(clear); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
      cam.projectionMatrix.makePerspective(l / s0 / eye, r / s0 / eye, t / s0 / eye, b / s0 / eye, 1, eye + 40); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      U.paint.value.copy(paint); U.lit.value.set(tail, blink); U.H.value = H; U.tall.value = tallOf(H);
      models.forEach((m, i) => { const p = parts[i]; m.visible = !!p; if (p) { m.geometry = p.geo; m.matrixWorld.copy(p.matrix); } });
      film.viewport.set(0, 0, w * O, h * O); film.scissor.set(0, 0, w * O, h * O); film.scissorTest = true;
      renderer.setRenderTarget(film); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(stage, cam);
      D.at.value.set(q.x, q.y); D.size.value.set(w, h); D.foot.value.set(-l, -b); D.oval.value.set(hw, hh); D.ink.value = s > 2.2 ? 1 : 0; D.small.value = s < 7 ? 1 : 0; D.red.value = redness(paint);
      rt.viewport.set(q.x, q.y, w + 2, h + 2); rt.scissor.copy(rt.viewport); rt.scissorTest = true;
      renderer.setRenderTarget(rt); renderer.render(room, flat);
      renderer.setRenderTarget(was); renderer.setClearColor(clear, ca); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh; made++;
      Object.assign(q, { key: k, map, used: frame, u: q.x, v: q.y, w: w + 2, h: h + 2, ax: -l + 1, ay: Math.round(-b + 1 + fy), s }); map.set(k, q); return q;
    },
    dispose() { rt.dispose(); film.dispose(); shot.dispose(); dev.dispose(); quad.geometry.dispose(); },
  };
}
