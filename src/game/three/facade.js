/* =====================================================================
   WALLS WITH A THICKNESS (Jay, 26 December 2026: "I can tell the buildings along the road are paper thin", "Everything is missing a certain bulk and presence"). The building kit (kit.js) pours every wall flat, its windows painted on.
   What a wall is made of, and how deep it is, is worked out here for each pixel of it, over the same triangles:

   THE OPENINGS. Every skin's windows stand on a grid the kit already knows (kit.js `open`), so where the eye's line meets the wall inside an opening it is carried on to the glass, `deep` m behind the face: it lands on the glass, or
   on the side of the opening before it gets there. So a jamb shows on one side and not the other, the head is dark and the sill is light, the sun throws the head's shadow on the glass, and all of it moves as the car goes by, as it does
   on a real building. The glass sends back the sky and what stands across the street, each pane hung a hair out of true with the next; there are blinds, half down, a few; and by night a lit window is a room, with a ceiling, a back wall
   and sides, not a yellow square. A condo's balconies are a metre and more deep, with a glass guard.
   This is depth inside the outline. The outline's own (cornices, ledges, balconies' slabs, what stands on a roof) is built, in places.js.

   THE WEAR on it: darker where it meets the ground and in under a ledge (`rub`: m from its foot and from its top, a corner each), run down by the rain, courses of brick and blocks of stone, rust under a rail, rubber along a barrier.
   Far off (a window under a few pixels) the painted skin shows, as before, so nothing crawls. Drawing only. Every number [invented, for Jay].
   ===================================================================== */
const f1 = (x) => Number(x).toFixed(3);
const list = (type, name, rows) => `const ${type} ${name}[${rows.length}] = ${type}[${rows.length}](${rows.join(", ")});\n`;

/* What a skin is made of, for the wear: its number here. */
export const STUFF = { none: 0, masonry: 1, concrete: 2, metal: 3, rock: 4, wood: 5, gravel: 6, apron: 7, barrier: 8, rail: 9, brick: 10, glass: 11, crop: 12, turf: 13, roof: 14 };

/* `skins`: kit.js SKINS in the order of their layers */
export const facadeGLSL = (skins) => `
${list("vec2", "S_SIZE", skins.map((s) => `vec2(${f1(s.w)}, ${f1(s.h)})`))}${list("vec4", "S_BAY", skins.map((s) => (s.open ? `vec4(${f1(s.open.n)}, ${f1(s.open.m)}, ${f1(s.open.deep)}, ${f1(s.open.kind)})` : "vec4(0.0)")))}${list("vec4", "S_BOX", skins.map((s) => (s.open ? `vec4(${s.open.box.map(f1).join(", ")})` : "vec4(0.0)")))}${list("int", "S_STUFF", skins.map((s) => String(STUFF[s.stuff ?? "none"])))}
varying vec2 vRub; varying vec3 vSpot;
vec3 kAdd, kGlow, kCol; float kHigh, kRough, kOpen;   // light to add, light of its own, how high it stands (m), roughness to add, how much of the pixel is an opening
/* the sky and the street in a pane: r in the world */
vec3 paneSees(vec3 r, vec3 sky, float seed) {
  float el = r.y, az = atan(r.z, r.x); float roof = 0.10 + 0.30 * hash1(vec2(floor(az * 7.0), 3.0 + floor(seed * 3.0))), over = smoothstep(roof - 0.02, roof + 0.02, el);
  vec3 up = mix(sky, sky * vec3(0.62, 0.76, 1.0), clamp(el * 1.3, 0.0, 1.0)); return mix(sky * vec3(0.20, 0.21, 0.23), up, over) * step(-0.2, el);
}
void openings(int K, vec2 M, vec2 pw, vec3 wall, vec3 sky, vec3 vCol, float depth) {
  vec4 bay = S_BAY[K]; if (bay.x < 0.5) return;
  float px = max(pw.x, pw.y), near = 1.0 - smoothstep(0.10, 0.34, px); if (near <= 0.0) return;
  vec2 size = S_SIZE[K] / bay.xy, q = vSkin.xy * bay.xy, id = floor(q), f = (q - id) * size; vec4 b = S_BOX[K]; vec2 lo = vec2(b.x, 1.0 - b.y - b.w) * size, hi = lo + b.zw * size, c = 0.5 * (lo + hi), hf = 0.5 * (hi - lo);
  vec3 P = -vViewPosition, d1 = dFdx(P), d2 = dFdy(P); vec2 u1 = dFdx(M), u2 = dFdy(M); float det = u1.x * u2.y - u1.y * u2.x; if (abs(det) < 1e-12) return;
  float sg = sign(det); vec3 T = normalize((d1 * u2.y - d2 * u1.y) * sg), B = normalize((d2 * u1.x - d1 * u2.x) * sg), V = normalize(vViewPosition), N = normalize(cross(d1, d2)); if (dot(N, V) < 0.0) N = -N;
  vec3 e = vec3(dot(V, T), dot(V, B), max(dot(V, N), 0.05)), l = vec3(0.0);
#if NUM_DIR_LIGHTS > 0
  { vec3 S = directionalLights[0].direction; l = vec3(dot(S, T), dot(S, B), dot(S, N)); }
#endif
  float D = bay.z, kind = bay.w, shop = floor(vCol.r * 977.0 + vCol.b * 331.0), wd = pw.x + pw.y; vec4 h = hash4(id + vec2(shop, float(K) * 17.0));
  vec2 sd = abs(f - c) - hf; float a = inside(max(sd.x, sd.y), wd);
  /* the face round it: a sill standing out under a punched window, and what has run off it */
  if (kind < 1.5) {
    float sill = inside(max(abs(f.x - c.x) - hf.x - 0.10, abs(f.y - lo.y + 0.09) - 0.09), wd), under = inside(max(abs(f.x - c.x) - hf.x - 0.06, abs(f.y - lo.y + 0.36) - 0.18), wd * 3.0), head = inside(max(abs(f.x - c.x) - hf.x - 0.05, abs(f.y - hi.y - 0.13) - 0.13), wd);
    float run = wearAt(vec2(M.x / 5.3, M.y / 13.0), 2.0, 2.41).b * smoothstep(-2.2, 0.0, f.y - lo.y) * inside(abs(f.x - c.x) - hf.x, wd * 2.0) * step(f.y, lo.y);
    kCol = mix(kCol, kCol * 0.62, under * near * 0.8); kCol *= 1.0 - 0.32 * run * near; kCol = mix(kCol, wall * 1.12 + 0.02, max(sill, head * 0.6) * near);
    kHigh += near * (sill * 0.05 + head * 0.02);
  }
  if (a <= 0.0) return;
  vec2 g = f - e.xy / e.z * D; vec3 col; float add = 0.0, own = 0.0; vec3 glow = vec3(0.0), seen = vec3(0.0);
  bool on = max(max(lo.x - g.x, g.x - hi.x), max(lo.y - g.y, g.y - hi.y)) < 0.0;
  if (!on) {   // the side of the opening
    float tx = (e.x > 0.0 ? f.x - lo.x : hi.x - f.x) * e.z / max(abs(e.x), 1e-4), ty = (e.y > 0.0 ? f.y - lo.y : hi.y - f.y) * e.z / max(abs(e.y), 1e-4);   // how deep the eye's line is when it meets each
    float in01 = clamp(min(tx, ty) / D, 0.0, 1.0); bool side = tx < ty; float lit = side ? step(0.0, -e.x * l.x) : (e.y > 0.0 ? step(0.0, l.y) : 0.0);
    col = wall * (side ? mix(0.42, 0.82, lit) : e.y > 0.0 ? mix(0.7, 1.05, lit) : 0.26) * (1.0 - 0.35 * in01);
  } else {
    vec2 s = l.z > 0.02 ? g + l.xy / l.z * D : vec2(1e3); float sun = l.z > 0.02 && all(greaterThan(s, lo)) && all(lessThan(s, hi)) ? 1.0 : 0.38;
    vec2 at = kind > 3.5 && kind < 4.5 ? (id * size + g) / S_SIZE[K] : (id + (c / size)) / bay.xy; vec4 t = textureLod(tSkins, vec3(at, float(K)), 0.0); vec3 tint = pow(t.rgb, vec3(2.2));
    float litOn = smoothstep(0.02, 0.10, uLit * t.a * t.a); vec2 e2 = min(g - lo, hi - g); float fr = 0.0, blind = 0.0;
    if (kind < 1.5) { fr = max(inside(min(e2.x, e2.y) - 0.07, wd), max(seam(g.x - c.x, 0.035, wd), seam(g.y - c.y - hf.y * 0.1, 0.04, wd))); blind = h.x < 0.42 ? step(hi.y - (hi.y - lo.y) * (0.15 + 0.7 * h.y), g.y) : 0.0; }
    else if (kind < 2.5) { fr = inside(min(e2.x, e2.y) - 0.035, wd); }
    else if (kind < 3.5) { fr = inside(min(e2.x, e2.y) - 0.05, wd); blind = h.x < 0.3 ? step(hi.y - (hi.y - lo.y) * (0.1 + 0.5 * h.y), g.y) : 0.0; }
    else if (kind > 4.5) { fr = max(inside(min(e2.x, e2.y) - 0.06, wd), seam(g.x - c.x, 0.04, wd)); blind = h.x < 0.5 ? step(hi.y - (hi.y - lo.y) * (0.2 + 0.8 * h.y), g.y) : 0.0; }
    vec3 shade = vec3(0.50, 0.46, 0.38) * (0.75 + 0.5 * h.z) * (0.9 + 0.1 * cos(g.y * 60.0) * (1.0 - smoothstep(0.02, 0.06, wd)));
    col = tint * (kind < 1.5 ? 0.30 : 0.42); col = mix(col, shade * sun, blind * 0.92); own = blind;
    if (kind > 3.5 && kind < 4.5) { float wal = smoothstep(0.30, 0.55, t.r); col = mix(col, wall * 0.52 * mix(0.6, 1.0, sun), wal); own = max(own, wal); }
    /* the room behind it, by night */
    if (litOn > 0.0) {
      vec3 r = -e / e.z; float room = 4.2, tx = (r.x > 0.0 ? size.x - g.x : g.x) / max(abs(r.x), 1e-3), ty = (r.y > 0.0 ? size.y - g.y : g.y) / max(abs(r.y), 1e-3), tz = room; vec3 w; vec2 bk = g + r.xy * tz;
      if (tz < tx && tz < ty) w = vec3(0.62, 0.50, 0.36) * (0.75 + 0.35 * step(0.55, hash1(floor(bk * vec2(1.6, 0.9)) + id))) * (bk.y < 1.0 + h.w * 0.6 ? 0.45 : 1.0);
      else if (ty < tx) w = r.y > 0.0 ? vec3(1.05, 0.92, 0.72) * (0.85 + 0.9 * step(abs(fract((g.x + r.x * ty) / 1.5) - 0.5), 0.16)) : vec3(0.26, 0.20, 0.15); else w = vec3(0.66, 0.56, 0.42) * (0.7 + 0.3 * h.y);
      vec3 warm = mix(vec3(1.0, 0.74, 0.44), vec3(0.82, 0.92, 1.0), step(0.78, h.z) * (kind > 1.5 ? 1.0 : 0.3)); glow = mix(w, vec3(0.95, 0.72, 0.42) * 0.8, blind) * warm * litOn * (0.45 + 0.75 * h.w) * 0.85;
    }
    col = mix(col, mix(vec3(0.05), vec3(0.42), step(0.6, hash1(vec2(shop, 5.0)))) * sun, fr); glow *= 1.0 - fr * 0.9; own = max(own, fr);
    vec3 n = normalize(N + T * (h.y - 0.5) * 0.05 + B * (h.w - 0.5) * 0.04); float nv = clamp(dot(n, V), 0.0, 1.0), F = (kind > 1.5 && kind < 3.5 ? 0.22 : 0.10) + 0.72 * pow(1.0 - nv, 4.0);
    seen = paneSees(normalize(reflect(-V, n) * mat3(viewMatrix)), sky, shop) * F * (1.0 - own); add = 1.0;
    if (kind > 3.5 && kind < 4.5) {   // the balcony's guard, in the wall's own face
      float gd = inside(f.y - lo.y - 1.05, wd), rail = seam(f.y - lo.y - 1.05, 0.035, wd), post = seam((fract(f.x / 1.5) - 0.5) * 1.5, 0.02, wd) * gd; col = mix(col, wall * 0.35 + sky * 0.10, gd * 0.38); seen = mix(seen, sky * 0.16, gd * 0.6); col = mix(col, vec3(0.30), max(rail, post)); glow *= 1.0 - gd * 0.35; add = 1.0;
    }
  }
  float k = a * near * uWear; kCol = mix(kCol, col, k); kAdd = mix(kAdd, seen, k * add); kGlow = mix(kGlow, glow, k); kOpen = k; kHigh *= 1.0 - k; kRough = mix(kRough, -0.3, k * add);
}
void wearWall(int K, vec3 plainCol, vec3 sky, vec3 vCol, float up) {
  kAdd = kGlow = vec3(0.0); kHigh = kRough = kOpen = 0.0; if (uWear <= 0.0) return;
  int S = S_STUFF[K]; float depth = vViewPosition.z, near = 1.0 - smoothstep(16.0, 60.0, depth); vec2 M = vSkin.xy * S_SIZE[K], pw = fwidth(M); bool flat_ = up > 0.7;
  if (S == ${STUFF.none}) { float a = wearAt(vSpot.xz / 9.0 + vSpot.y * 0.07, 0.0, 3.17).b, f = wearAt((flat_ ? vSpot.xz : vec2(vSpot.x + vSpot.z, vSpot.y)) / 1.9, 0.0, 0.93).r; kCol *= mix(1.0, (0.86 + 0.26 * a) * (1.0 + near * (f - 0.47) * 0.3) * (1.0 - 0.35 * exp(-vRub.x / 0.8)), uWear); return; }
  if (S == ${STUFF.crop} && uRich > 0.5) {   // the deep look's: leaves over the rows, the dark between them, a tractor's tracks; and from its side the stalks
    float a = wearAt(vSpot.xz / 47.0, 0.0, 5.55).b, near2 = 1.0 - smoothstep(50.0, 190.0, depth);
    if (flat_) {
      vec4 l = texture2D(tLand, vSpot.xz / 2.1), l2 = texture2D(tLand, vSpot.zx / 8.3 + 0.2); float q = M.y / 0.75, row = mix(0.5, 0.5 + 0.5 * cos(6.2832 * q), 1.0 - smoothstep(0.25, 0.6, pw.y / 0.75)), full = mix(0.62, row * 0.62 + l.a * 0.55, 0.35 + 0.65 * near2);
      float track = seam((fract(M.y / 24.0) - 0.5) * 24.0 - 0.9, 0.24, pw.y) + seam((fract(M.y / 24.0) - 0.5) * 24.0 + 0.9, 0.24, pw.y);
      vec3 c = vCol * mix(vec3(0.92, 0.98, 0.8), vec3(1.12, 1.06, 0.95), a) * (0.64 + 0.62 * a) * mix(0.30, 1.28, smoothstep(0.15, 0.95, full)) * (0.55 + 1.25 * l2.b) * mix(1.0, 0.5 + 1.15 * l.b, near2); c = mix(c, vCol * vec3(0.55, 0.42, 0.34), clamp(track, 0.0, 1.0) * 0.6);
      kCol = mix(kCol, c, 1.0 - 0.94 * uSnow); gLean = mix(vec2(0.5), l.rg, near2);
    } else { vec4 l = texture2D(tLand, vec2(M.x / 0.9, M.y / 3.1)), l2 = texture2D(tLand, M / 2.7); kCol *= (0.32 + 0.8 * smoothstep(0.0, 1.0, vRub.x / (vRub.x + vRub.y + 0.05))) * (0.35 + 1.5 * l.b) * (0.5 + 1.3 * l2.b); kHigh = near * l.a * 0.05; }
    return;
  }
  if (S == ${STUFF.crop}) { float a = wearAt(vSpot.xz / 47.0, 0.0, 5.55).b; kCol *= mix(1.0, 0.72 + 0.56 * a, uWear); return; }
  if (S == ${STUFF.turf}) return;
  if (S == ${STUFF.gravel}) {
    if (uRich > 0.5) {   // the deep look's: loose stones, sand blown in between, and what has seeded in them where nobody drives
      float a = wearAt(vSpot.xz / 31.0, 0.0, 4.95).b, m = wearAt(vSpot.xz / 5.3, 1.0, 2.41).a; vec4 g = texture2D(tGrit, vSpot.xz / 1.7), g2 = texture2D(tGrit, vSpot.zx / 6.1 + 0.3), b = texture2D(tLand, vSpot.xz / 3.4); float sand = smoothstep(0.46, 0.66, a * 0.5 + m * 0.5), grown = smoothstep(0.54, 0.66, m * 0.6 + a * 0.4 - 0.06 * g.a);
      vec3 c = kCol * (0.30 + 1.45 * g.b) * (0.55 + 0.95 * g2.b); c = mix(c, kCol * vec3(1.32, 1.14, 0.84) * (0.8 + 0.3 * g.b), sand * (1.0 - 0.7 * g.a)); vec3 w = mix(uGround, vec3(dot(uGround, vec3(0.34))) * vec3(1.15, 1.0, 0.5), 0.5) * (0.25 + 2.2 * b.b); c = mix(c, w, grown * 0.85);
      kCol = mix(kCol, c, 1.0 - 0.94 * uSnow); gLean = mix(mix(vec2(0.5), g.rg, 1.0 - 0.6 * sand), b.rg, grown); kRough = -0.06; return;
    }
    float a = wearAt(vSpot.xz / 31.0, 0.0, 4.95).b, m = wearAt(vSpot.xz / 5.3, 1.0, 2.41).a; vec4 g = wearAt(vSpot.xz / 1.5, 0.0, 0.58), g2 = wearAt(vSpot.zx / 4.1, 0.0, 2.04);
    float t = (0.74 + 0.52 * (0.5 * a + 0.5 * m)) * (1.0 + near * ((g.r - 0.45) * 1.5 + (g2.r - 0.45) * 0.7)); vec3 c = kCol * t; c = mix(c, c * vec3(1.18, 1.0, 0.76), smoothstep(0.45, 0.7, a) * 0.6);
    c = mix(c, mix(uGround, vec3(dot(uGround, vec3(0.34))) * vec3(1.05, 1.0, 0.6), 0.45) * (0.45 + 0.7 * g.r), smoothstep(0.56, 0.70, m * 0.55 + a * 0.45) * 0.7); kCol = mix(kCol, c, uWear * (1.0 - 0.94 * uSnow)); kHigh = near * (g.g * 0.02 + m * 0.05); return;
  }
  if (S == ${STUFF.apron}) {
    float a = wearAt(vSpot.xz / 27.0, 0.0, 4.75).b, m = wearAt(vSpot.xz / 6.3, 1.0, 2.66).a; vec4 g = wearAt(vSpot.xz / 2.6, 0.0, 1.38), c = wearAt(vSpot.xz / 9.7, 1.0, 3.28); float w = pw.x, j = seam((fract(vSkin.x * 1.0) - 0.5) * 5.0, 0.03, w);
    vec3 q = vCol * 0.62 * (0.66 + 0.60 * a) * (0.80 + 0.40 * m) * (1.0 + near * (g.r - 0.47) * 0.5); q *= 1.0 - 0.5 * j; q *= 1.0 - 0.45 * c.r * smoothstep(0.4, 0.6, a); q *= 1.0 - 0.16 * g.a; q = mix(q, vec3(0.13, 0.115, 0.095), smoothstep(0.55, 1.0, vSkin.y + (m - 0.5) * 0.5) * 0.62);
    kCol = mix(kCol, q, uWear); kHigh = near * (g.g * 0.004 - j * 0.012 - c.r * 0.008); return;
  }
  /* everything that stands: the slow stains, and the foot and the top */
  float slow = wearAt(M / vec2(37.0, 29.0) + vCol.rg, 0.0, 4.86).b, mid = wearAt(M / 7.3, 1.0, 2.87).a, run = flat_ ? 0.0 : wearAt(vec2(M.x / 6.1, M.y / 15.0), 2.0, 2.61).b; vec4 g = wearAt(M / 1.9, 0.0, 0.93); float foot = exp(-vRub.x / 1.3), top = exp(-vRub.y / 0.5), t = (0.82 + 0.36 * slow) * (1.0 + near * (g.r - 0.47) * 0.34);
  t *= 1.0 - 0.42 * foot; t *= 1.0 - 0.30 * top; t *= 1.0 - 0.30 * run * smoothstep(0.35, 0.65, slow) - 0.22 * run * exp(-vRub.y / 5.0); vec3 tint = mix(vec3(1.0), vec3(0.98, 0.94, 0.86), slow);
  if (S == ${STUFF.brick}) {   // courses, and the odd dark brick
    float px = max(pw.x, pw.y), y = M.y / 0.085, r0 = floor(y), x = M.x / 0.24 + 0.5 * mod(r0, 2.0), fine = 1.0 - smoothstep(0.02, 0.05, px); vec2 j = abs(fract(vec2(x, y)) - 0.5) * vec2(0.24, 0.085); float mor = max(smoothstep(0.108, 0.116, j.x), smoothstep(0.032, 0.038, j.y)); float b = hash1(vec2(floor(x), r0));
    t *= mix(1.0, 0.82 + 0.36 * b, fine); kCol = mix(kCol, vec3(0.42, 0.38, 0.33), mor * fine * 0.55); kHigh -= mor * fine * near * 0.008;
  } else if (S == ${STUFF.masonry}) {   // blocks of stone
    float px = max(pw.x, pw.y), y = M.y / 0.6, r0 = floor(y), x = M.x / 1.25 + 0.5 * mod(r0, 2.0), fine = 1.0 - smoothstep(0.05, 0.14, px); float j = max(seam((fract(x) - 0.5) * 1.25 - 0.625 * sign(fract(x) - 0.5), 0.012, px), seam((fract(y) - 0.5) * 0.6 - 0.3 * sign(fract(y) - 0.5), 0.012, px)); t *= mix(1.0, 0.9 + 0.2 * hash1(vec2(floor(x), r0)), fine) * (1.0 - 0.4 * j * fine); kHigh -= j * fine * near * 0.012;
  } else if (S == ${STUFF.concrete} || S == ${STUFF.barrier}) {
    vec4 s = wearAt(vec2(M.x / 5.7, M.y / 2.3), 2.0, 1.20), c = wearAt(M / 8.3, 1.0, 3.05); t *= 1.0 - 0.45 * c.r * smoothstep(0.42, 0.6, slow); float chip = s.a * smoothstep(0.5, 0.66, mid * 0.6 + slow * 0.4); t *= mix(1.0, 0.62, chip); kHigh -= near * (chip * 0.006 + c.r * 0.002);
    if (S == ${STUFF.barrier}) {   // what has rubbed along it, at the height of a tire and of a door
      vec4 r1 = wearAt(vec2(M.x / 9.1, vRub.x / 1.5), 2.0, 0.58), r2 = wearAt(vec2(M.x / 5.3 + 0.4, vRub.x / 1.1 + 0.3), 2.0, 0.14); float where = smoothstep(0.40, 0.56, wearAt(vec2(M.x / 83.0, 0.31), 0.0, 6.38).b), band = smoothstep(0.06, 0.2, vRub.x) * (1.0 - smoothstep(0.55, 0.95, vRub.x)), rub = max(r1.r, r2.r * 0.8) * band * (0.25 + 0.75 * where);
      kCol = mix(kCol * t, vec3(0.035), clamp(rub * 0.9, 0.0, 0.85) * uWear); kCol = mix(kCol, vec3(0.56, 0.54, 0.50), r2.g * band * where * near * 0.7); t = 1.0; kRough = -0.25 * rub; tint = mix(vec3(1.0), vec3(0.80, 0.72, 0.60), exp(-vRub.x / 0.16) * 0.8);
      float jt = seam((fract(M.x / 6.0) - 0.5) * 6.0, 0.025, pw.x); t *= 1.0 - 0.75 * jt; kHigh -= near * (jt * 0.02 + r2.g * where * 0.002);
    }
  } else if (S == ${STUFF.metal}) { float seamy = wearAt(vec2(M.x / 7.7, M.y / 19.0), 2.0, 2.94).b, rust = smoothstep(0.58, 0.85, seamy) * smoothstep(0.48, 0.66, slow); tint = mix(tint, vec3(0.86, 0.52, 0.30), rust * 0.6); t *= 1.0 - 0.2 * rust; kHigh += near * mid * 0.02; }
  else if (S == ${STUFF.rail}) {   // galvanized steel, gone dull, rubbed bright where it was hit and rusted where that was long ago
    vec4 s = wearAt(vec2(M.x / 4.7, vRub.x / 0.9), 2.0, -0.15); float hit = smoothstep(0.50, 0.62, wearAt(vec2(M.x / 71.0, 0.17), 0.0, 6.15).b), rust = clamp(s.b * 1.3 - 0.35, 0.0, 1.0) * smoothstep(0.40, 0.62, slow) + s.a * hit * 0.8; tint = mix(vec3(1.0), vec3(0.62, 0.34, 0.18), clamp(rust, 0.0, 1.0) * 0.85); t *= 0.86 * (1.0 - 0.6 * s.r * hit); kCol = mix(kCol, vec3(0.75), s.g * (0.25 + 0.75 * hit) * near * 0.7); kRough = -0.35 + 0.4 * rust; kHigh += near * (mid * 0.03 * hit);
  } else if (S == ${STUFF.wood}) { vec4 s = wearAt(vec2(M.y / 6.0, M.x / 1.5), 2.0, 0.58); t *= 0.86 + 0.24 * s.r; tint = mix(tint, vec3(1.05, 1.0, 0.92), s.g); }
  else if (S == ${STUFF.roof}) { vec4 c = wearAt(vSpot.xz / 7.0, 1.0, 2.81); t *= (0.8 + 0.4 * mid) * (1.0 - 0.4 * c.g); }
  else if (S == ${STUFF.rock}) {   // beds, joints, moss where the wet runs, by where it is on the face
    vec2 q = flat_ ? vSpot.xz : vec2(M.x, vSpot.y + 0.05 * M.x + 1.8 * (slow - 0.5)); vec4 k = wearAt(q / vec2(11.0, 9.0), 3.0, 3.17), k2 = wearAt(q / 3.7 + 0.3, 3.0, 1.89), far = wearAt(q / vec2(31.0, 27.0), 3.0, 4.75);   // the beds dip and swell; and one crack's own drawing is not to be met again a car's length on, so each of the two shows only where the slow one lets it
    float jag = smoothstep(0.36, 0.56, far.g); t = (0.90 + 0.62 * mix(far.r, k.r, 0.6)) * (1.0 - 0.45 * k.b * jag) * (1.0 + near * ((k2.r - 0.5) * 0.55 - k2.b * 0.28 * (1.0 - jag))) * (1.0 - 0.26 * run * smoothstep(0.35, 0.6, slow)) * (1.0 - 0.38 * exp(-vRub.x / 0.8)); t = mix(t, 1.0 + 1.25 * uSoft, min(1.0, 1.3 * uSoft)); tint = mix(vec3(1.05, 0.99, 0.93), vec3(0.92, 0.97, 1.04), far.g);   // drawn in a few tones (the small-picture looks), grain is only noise, and the shape has to be read from the light alone
    kCol = mix(kCol, vec3(0.115, 0.14, 0.055), k.a * smoothstep(0.42, 0.62, slow) * (flat_ ? 0.85 : 0.5)); kHigh = (1.0 - smoothstep(40.0, 110.0, depth)) * (k.g * 0.42 + near * k2.g * 0.10) * (1.0 - min(1.0, 1.7 * uSoft));
  }
  if (uRich > 0.5 && depth < 90.0) {   // the deep look: the stuff itself close by, sand and pits in concrete and stone, a broken face on rock
    float by = 1.0 - smoothstep(30.0, 90.0, depth);
    if (S == ${STUFF.rock}) { vec4 r = texture2D(tGrit, M / 2.3), r2 = texture2D(tGrit, M.yx / 7.7 + 0.3); t *= mix(1.0, (0.62 + 0.78 * r.b) * (0.66 + 0.70 * r2.b), by); kHigh += by * (r.a * 0.03 + r2.a * 0.07); }
    else if (S == ${STUFF.concrete} || S == ${STUFF.barrier} || S == ${STUFF.masonry} || S == ${STUFF.brick}) { vec4 r = texture2D(tAsph, M / 1.45), r2 = texture2D(tAsph, M.yx / 5.9 + 0.2); t *= mix(1.0, (0.62 + 0.86 * r.b) * (0.72 + 0.64 * r2.b), by); kHigh += by * (r.a * 0.0035 + r2.a * 0.006); }
  }
  kCol *= mix(vec3(1.0), t * tint, uWear); kHigh += near * g.g * 0.003;
  openings(K, M, pw, kCol, sky, vCol, depth);
}
`;
