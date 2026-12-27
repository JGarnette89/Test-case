/* =====================================================================
   THE 16-BIT LOOK's SKY: one strip, W by H px of the small picture, its foot on the horizon, wrapped round it by pass.js: bands of blue with a checkered row where two meet, stars by night, the sun or the moon.
   The clouds and all that stands on the horizon are laid over it in sheets of their own (layers.js). fillRect only, so a check paints it on a stand-in in Node; the same on every device and every run.
   ===================================================================== */
import { stream } from "../nightraster/backdrop.js";
import { mix } from "../nightraster/palette.js";

const BANDS = 18;
export function paintSky(g, W, H, L, seed = 7) {
  const r = stream(seed);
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
  for (let x = 0; x < W; x += 2) px(x, H - 2, L.haze);
  px(0, H - 1, L.haze, W, 1);   // its foot is the haze, so it meets the far land with no line
}
