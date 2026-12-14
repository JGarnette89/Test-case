/* =====================================================================
   NIGHT RASTER's arithmetic, pure (no three, no canvas), so a check reads it in Node. post.js's shader does the same sums in GLSL; the check holds them to each other.
   ===================================================================== */
import { RASTER } from "./palette.js";

/* The ordered dither: a 4 by 4 Bayer matrix as the shader computes it (two nested 2 by 2 steps), a threshold in [0, 1) in sixteenths, then moved to the middle of its step. */
const fract = (v) => v - Math.floor(v);
const bayer2 = (x, y) => { x = Math.floor(x); y = Math.floor(y); return fract(x * 0.5 + y * y * 0.75); };
export const bayer4 = (x, y) => bayer2(x * 0.5, y * 0.5) * 0.25 + bayer2(x, y);
export const threshold = (x, y) => bayer4(x, y) + 1 / 32;

/* A channel in [0, 1] cut to `levels` levels with the threshold `t` (a value just under a level rounds up on some pixels and down on others, in the matrix's pattern). */
export const quantize = (v, t, levels = RASTER.levels) => Math.min(1, Math.max(0, Math.floor(v * (levels - 1) + t) / (levels - 1)));
/* The haze's share at a distance, in hard steps: 0 nearer than `near`, 1 beyond `far`, `steps` steps between, dithered. */
export const hazeStep = (dist, near, far, t, steps = RASTER.hazeSteps) => {
  const f = Math.min(1, Math.max(0, (dist - near) / (far - near)));
  return Math.min(1, Math.max(0, Math.floor(f * steps + t) / steps));
};

/* The internal picture for a canvas of w by h CSS px: a whole scale `sc` (at least 2) that brings the short side nearest `shortSide`, and the internal width and height. */
export function internalSize(w, h, shortSide = RASTER.shortSide) {
  const sc = Math.max(2, Math.round(Math.min(w, h) / shortSide));
  return { sc, nw: Math.max(1, Math.ceil(w / sc)), nh: Math.max(1, Math.ceil(h / sc)) };
}

/* The backdrop's width in internal px, so that `repeat` copies of it go exactly once round the horizon for a camera of vertical field `fovDeg` on a picture nw by nh. */
export function skyWidth(nw, nh, fovDeg, repeat = RASTER.skyRepeat) {
  const tanH = Math.tan(((fovDeg * Math.PI) / 180) / 2) * (nw / nh);   // tan of half the horizontal field
  const pxPerRad = nw / 2 / tanH;
  return Math.max(16, Math.round((2 * Math.PI * pxPerRad) / repeat));
}
