/* =====================================================================
   NIGHT RASTER's SKY: one strip painted once in code, W by H internal px, its foot on the horizon. Raster-bar bands from the dark top to the violet horizon with a dithered row between bands,
   stars, a moon, a far skyline and a near one with lit windows and red lights on the tallest towers; by day a blue sky with a sun and flat clouds, at dusk an orange horizon with a low sun (palette.js TIMES). post.js wraps it round the horizon RASTER.skyRepeat times and slides it as the car turns.
   `paintBackdrop` uses only fillStyle and fillRect, so a check paints it on a stand-in context in Node; post.js puts it on a canvas for three.
   ===================================================================== */
import { timeLook, baseTime } from "./palette.js";

/* A seeded stream, so the sky is the same on every device and every run [instrument; textures.js's own]. */
export const stream = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function paintBackdrop(g, W, H, seed = 7, time = "night", { town = true } = {}) {   // `town`: false where the skyline is drawn over it, place by place (three/horizon.js)
  const L = timeLook(time), base = baseTime(time), r = stream(seed), px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  /* THE BANDS: the sky's colours top to bottom, each band a whole number of rows, a checker row where two meet */
  const bands = L.sky, bh = Math.max(2, Math.floor(H / bands.length));
  bands.forEach((c, i) => px(0, i * bh, c, W, i === bands.length - 1 ? H - i * bh : bh));
  for (let i = 1; i < bands.length; i++) for (let x = i % 2; x < W; x += 2) px(x, i * bh - 1, bands[i]);
  /* THE STARS, in the upper two thirds by night, the top third at dusk; a few brighter ones as a small cross */
  if (L.star) {
    const top = base === "dusk" ? 0.3 : 0.62, nStars = Math.round((W * H * top) / 56);
    for (let i = 0; i < nStars; i++) {
      const x = Math.floor(r() * W), y = Math.floor(r() * H * top);
      if (y < 2) { r(); continue; }   // none in the top rows, which are stretched up the rest of the picture on a way down: a star there was a line down the sky
      if (r() < 0.08) { px(x, y, L.star); px(x - 1, y, bands[2]); px(x + 1, y, bands[2]); px(x, y - 1, bands[2]); px(x, y + 1, bands[2]); }
      else px(x, y, r() < 0.5 ? L.star : bands[4]);
    }
  }
  /* THE MOON (a disc with a shaded crescent) or THE SUN (a plain disc; at dusk large and low, half behind the town) */
  const mx = Math.round(W * L.discAt[0]), my = Math.round(H * L.discAt[1]), mr = Math.max(3, Math.round(H * L.discAt[2]));
  if (L.disc) for (let y = -mr; y <= mr; y++) for (let x = -mr; x <= mr; x++) if (x * x + y * y <= mr * mr) px(mx + x, my + y, (x + mr * 0.9) ** 2 + y * y < mr * mr * 0.55 ? L.discShade : L.disc);
  /* THE CLOUDS: flat strips a row or two deep, stacked a little, as the SNES drew them */
  if (L.clouds) {
    const n = Math.max(3, Math.round(W / 70));
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(r() * W), cy = Math.floor(H * (0.12 + r() * 0.4)), cw = 10 + Math.floor(r() * 28);
      px(cx, cy, L.clouds, cw, 2); px(cx + 3, cy - 1, L.clouds, Math.max(4, cw - 8), 1); px(cx - 4, cy + 2, L.clouds, cw + 6, 1);
    }
  }
  /* THE FAR SKYLINE: tall thin towers, flat, a step lighter than the near one */
  const skyline = (colour, hMax, hMin, wMin, wMax, lit) => {
    let x = 0;
    while (x < W) {
      const w = wMin + Math.floor(r() * (wMax - wMin + 1)), h = Math.round(hMin + r() * (hMax - hMin)), top = H - h;
      px(x, top, colour, w, h);
      if (lit && L.window) for (let wy = top + 2; wy < H - 1; wy += 2) for (let wx = x + 1; wx < x + w - 1; wx += 2) if (r() < (base === "dusk" ? 0.12 : 0.22)) px(wx, wy, r() < 0.8 ? L.window : "#c9812a");
      if (lit && L.towerLight && h > hMax * 0.8) px(x + Math.floor(w / 2), top - 1, L.towerLight);
      x += w + (r() < 0.3 ? 1 + Math.floor(r() * 3) : 0);
    }
  };
  if (town) { skyline(L.skylineFar, H * 0.38, H * 0.12, 3, 7, false);
  skyline(L.skyline, H * 0.24, H * 0.05, 4, 11, true); }
  /* THE FOOT: the last row is the haze, so the backdrop meets the far road with no line */
  for (let x = 0; x < W; x++) if (x % 2 === 0) px(x, H - 2, L.haze);
  px(0, H - 1, L.haze, W, 1);
}
