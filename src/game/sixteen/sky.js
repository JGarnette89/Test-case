/* =====================================================================
   THE 16-BIT LOOK's SKY: one strip, W by H px of the small picture, its foot on the horizon, wrapped round it by pass.js: bands of blue with a checkered row where two meet, stars by night, the sun or the moon, clouds
   heaped in three tones on a flat foot, and two ranges of hills with the sun on one face. fillRect only, so a check paints it on a stand-in in Node; the same on every device and every run.
   What stands on the horizon of a place (a city's towers, a forest's ridges: three/horizon.js) is drawn over it by the pass.
   ===================================================================== */
import { stream } from "../nightraster/backdrop.js";
import { mix } from "../nightraster/palette.js";

const BANDS = 18;
export function paintSky(g, W, H, L, seed = 7) {
  const r = stream(seed), z = Math.max(0.55, Math.min(1.1, H / 230));   // z: the size of things, smaller on a phone held sideways, whose strip is lower
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); if (x + w > W) g.fillRect(x - W, y, w, h); if (x < 0) g.fillRect(x + W, y, w, h); };   // what runs off one end comes on at the other
  const at = (f) => { const q = f * (L.sky.length - 1), i = Math.min(L.sky.length - 2, Math.floor(q)); return mix(L.sky[i], L.sky[i + 1], q - i); };
  for (let i = 0; i < BANDS; i++) {
    const y0 = Math.round((i * H) / BANDS), y1 = Math.round(((i + 1) * H) / BANDS), c = at(i / (BANDS - 1));
    px(0, y0, c, W, y1 - y0);
    if (i) for (let x = 0; x < W; x += 2) { px(x + (y0 % 2), y0 - 1, c); if (H > 8 * BANDS) px(x + 1 - (y0 % 2), y0 - 3, c); }
  }
  if (L.star) for (let i = 0; i < (W * H) / 260; i++) {
    const x = Math.floor(r() * W), y = 3 + Math.floor(r() * H * 0.72), big = r() < 0.07;   // none in the top rows, which are stretched up the rest of the picture
    px(x, y, r() < 0.6 ? L.star : L.sky[5]);
    if (big) { px(x - 1, y, L.sky[4]); px(x + 1, y, L.sky[4]); px(x, y - 1, L.sky[4]); px(x, y + 1, L.sky[4]); }
  }
  const disc = (cx, cy, R, c, foot = H) => { for (let y = -R; y <= R; y++) { if (cy + y >= foot) break; const w = Math.floor(Math.sqrt(Math.max(0, R * R + R - y * y))); px(Math.round(cx - w), Math.round(cy + y), c, 2 * w + 1); } };
  if (L.disc) { const [dx, dy, ds] = L.discAt, R = Math.round(H * ds); disc(W * dx, H * dy, R + 2, mix(L.disc, at(dy), 0.6)); disc(W * dx, H * dy, R, L.disc); }
  const heap = (cx, foot, w, h) => {
    const puffs = [], m = Math.max(4, Math.round(w / (h * 0.42)));
    for (let i = 0; i < m; i++) {
      const f = (i + 0.5) / m, up = Math.sin(f * Math.PI) ** 0.7, R = h * (0.2 + 0.2 * up + r() * 0.1);
      puffs.push([cx - w / 2 + f * w + (r() - 0.5) * 3, foot - R * 0.55 - up * h * 0.45 * (0.65 + r() * 0.5), R], [cx - w / 2 + f * w, foot - R * 0.3, R * 0.95]);
    }
    for (const [k, dx, dy, s, up] of [[2, 0, 0, 1, 0], [1, 0.14, 0.2, 0.86, 1], [0, 0.26, 0.36, 0.62, 3]]) for (const [x, y, R] of puffs) disc(x - R * dx, y - R * dy, Math.round(R * s), L.cloud[k], foot - up);
  };
  for (let i = 0; i < 9; i++) heap((i + r() * 0.8) * (W / 9), H * (0.72 + r() * 0.08), (50 + r() * 70) * z, (12 + r() * 9) * z);
  for (let i = 0; i < 5; i++) heap((i + 0.15 + r() * 0.6) * (W / 5), H * (0.34 + r() * 0.26), (80 + r() * 90) * z, (34 + r() * 26) * z);
  const range = ([lit, dark, snow], foot, tall, step) => {
    const hs = []; for (let i = 0; i <= Math.ceil(W / step); i++) hs.push(foot + tall * (i % 2 ? 0.55 + 0.45 * r() : 0.12 + 0.3 * r()));
    hs[hs.length - 1] = hs[0];
    for (let x = 0; x < W; x++) {
      const q = (x / W) * (hs.length - 1), i = Math.floor(q), h = Math.round(H * (hs[i] + (hs[i + 1] - hs[i]) * (q - i)) + (x % 3 ? 0 : 1)), up = hs[i + 1] > hs[i];
      px(x, H - h, up ? lit : dark, 1, h);
      if (snow) { const line = H * (foot + tall * 0.56) + (((x * 7919) % 5) / 5) * 5; if (h > line) px(x, H - h, up ? snow : mix(snow, dark, 0.35), 1, Math.max(1, Math.round(h - line))); }
    }
  };
  range(L.far, 0.04, 0.2, 34 * z); range(L.near, 0, 0.09, 22 * z);
  for (let x = 0; x < W; x += 2) px(x, H - 2, L.haze);
  px(0, H - 1, L.haze, W, 1);   // its foot is the haze, so it meets the far land with no line
}
