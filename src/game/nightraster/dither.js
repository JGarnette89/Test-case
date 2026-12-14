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
/* A light cuts through the haze (Jay, 14 December: far traffic was muddled, and seeing far ahead is the game): a pixel whose brightest channel `lum` (the screen's, 0 to 1) is a lamp keeps most of its own colour.
   The haze's share `f` is cut by up to RASTER.lightCut between RASTER.lightFrom and RASTER.lightTo of brightness; a dull pixel is hazed as before. */
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
export const throughHaze = (f, lum) => f * (1 - RASTER.lightCut * smooth(RASTER.lightFrom, RASTER.lightTo, lum));

/* AN EDGE (Jay, 14 December: bunched traffic ahead was hard to tell apart): the depth buffer's value is linear across the screen on any flat surface, so on a road or a car's flank the average of a
   pixel's four neighbours equals its own; where a car stands in front of the road or of the next car, the neighbours behind it pull the average further. The pixel is an edge when that pull exceeds
   RASTER.edgeK of its own (1 - depth), which is near/distance: about a 5% jump in distance. Sky (depth 1) is never an edge. Pure, the shader's own sum. */
export const edgeOf = (dl, dr, du, dd, d, k = RASTER.edgeK) => (dl + dr + du + dd) * 0.25 - d > k * (1 - d);

/* The internal picture for a canvas of w by h CSS px drawn at `dpr` device px a CSS px: a whole scale `sc` in DEVICE px (at least 2) that brings the short side nearest `shortSide`, and the internal width
   and height. In device px, not CSS px, so a phone's sharper screen gets a sharper picture and every internal pixel is still the same whole block of device pixels. */
export function internalSize(w, h, dpr = 1, shortSide = RASTER.shortSide) {
  const dw = w * dpr, dh = h * dpr, sc = Math.max(2, Math.round(Math.min(dw, dh) / shortSide));
  return { sc, nw: Math.max(1, Math.ceil(dw / sc)), nh: Math.max(1, Math.ceil(dh / sc)) };
}

/* The backdrop's width in internal px, so that `repeat` copies of it go exactly once round the horizon for a camera of vertical field `fovDeg` on a picture nw by nh. */
export function skyWidth(nw, nh, fovDeg, repeat = RASTER.skyRepeat) {
  const tanH = Math.tan(((fovDeg * Math.PI) / 180) / 2) * (nw / nh);   // tan of half the horizontal field
  const pxPerRad = nw / 2 / tanH;
  return Math.max(16, Math.round((2 * Math.PI * pxPerRad) / repeat));
}
