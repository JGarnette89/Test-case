/* =====================================================================
   FALLING SNOW AND RAIN ON THE SCREEN (conditions.js; Jay, 17 December: "December runs bring snow"). Drawn on the 2D canvas over the picture, under the HUD, in every look: the 3D stage's own Night Raster pass
   hazes by depth, and flakes drawn into it would take the haze of the road behind them, so the weather is laid over the finished frame instead.

   WITH THE LOW CAMERA the flakes and drops live in a box of air in front of the camera, in metres, and are drawn in perspective: the car drives into them at its own speed, so they stream out from the
   middle of the screen faster the faster it goes, and a drop is drawn as the streak it makes in FX.streak s. FROM ABOVE (the top-down camera) they drift down the screen.
   In the Night Raster look each flake is a square of the look's own pixels, on its grid. Picture only: nothing here is read by the sim. Every number [invented, for Jay].
   ===================================================================== */
import { isWet } from "./conditions.js";
export const FX = Object.freeze({
  snow: Object.freeze({ n: 260, fall: 1.3, drift: 0.8, size: 0.05, colour: "rgba(244,248,255,0.9)" }),
  rain: Object.freeze({ n: 240, fall: 11, drift: 0, size: 0.012, colour: "rgba(196,210,232,0.5)" }),
  heavy: Object.freeze({ n: 620, fall: 13, drift: 0, size: 0.014, colour: "rgba(196,210,232,0.55)" }),
  box: Object.freeze({ x: 14, top: -7, ground: 3, near: 0.8, far: 45 }),   // m: half the box's width, its top and the ground (below the camera's eye), and its depth ahead
  streak: 0.05,                                                              // s of a drop's travel its streak shows
  focal: 0.95,                                                               // of the screen's height: the perspective's focal length, near the low camera's own 72 degree field
  horizon: 0.42,                                                             // of the screen's height down: where the streaming starts from, about the low camera's horizon
});

/* A small repeatable stream of numbers in [0, 1). */
const stream = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

/* The weather's particles, or null where it has none (clear, fog: the haze is fog's own picture). */
export function newWeatherFx(weather, seed = 1) {
  const F = FX[weather];
  if (!F) return null;
  const r = stream(seed), B = FX.box, p = new Float32Array(F.n * 4);
  for (let i = 0; i < F.n; i++) { p[i * 4] = (r() * 2 - 1) * B.x; p[i * 4 + 1] = B.top + r() * (B.ground - B.top); p[i * 4 + 2] = B.near + r() * (B.far - B.near); p[i * 4 + 3] = r() * 6.283; }
  return { weather, F, p, r, t: 0 };
}

/* One frame: `v` the car's speed in m/s; `dt` s of picture time (0 while paused). Each particle is (x, y, z, phase); one that leaves the box comes back at its far side or its top. */
export function stepWeatherFx(fx, dt, v = 0) {
  if (!fx || !(dt > 0)) return fx;
  const { F, p, r } = fx, B = FX.box;
  fx.t += dt;
  for (let i = 0; i < p.length; i += 4) {
    p[i] += Math.sin(fx.t * 0.9 + p[i + 3]) * F.drift * dt;
    p[i + 1] += F.fall * dt;
    p[i + 2] -= v * dt;
    if (p[i + 2] < B.near) { p[i + 2] += B.far - B.near; p[i] = (r() * 2 - 1) * B.x; }
    if (p[i + 1] > B.ground) { p[i + 1] = B.top + r() * 1.5; p[i + 2] = B.near + r() * (B.far - B.near); }
    if (p[i] > B.x) p[i] -= 2 * B.x; else if (p[i] < -B.x) p[i] += 2 * B.x;
  }
  return fx;
}

/* Draw onto `ctx` (CSS px) over a frame `size` { w, h }. `low`: the perspective (the low camera); otherwise the top-down drift. `px`: the Night Raster look's pixel in CSS px (0: smooth). `v`: the car's speed, m/s.
   `amount` (0 to 1): the share of the flakes or drops drawn, so a weather coming in or going out during a run (conditions.js skyAt) thickens or thins; 1, all of them, as before. */
export function drawWeatherFx(ctx, fx, size, { low = true, px = 0, v = 0, amount = 1 } = {}) {
  if (!fx || !(amount > 0)) return;
  const { F, p } = fx, B = FX.box, rain = isWet(fx.weather), upTo = Math.round(Math.min(1, amount) * F.n) * 4;
  const f = size.h * FX.focal, cx = size.w / 2, cy = size.h * FX.horizon;
  const snap = (q) => (px ? Math.round(q / px) * px : q);
  ctx.save();
  ctx.fillStyle = F.colour; ctx.strokeStyle = F.colour; ctx.lineWidth = px || 1.2; ctx.lineCap = "butt";
  if (rain) ctx.beginPath();
  for (let i = 0; i < upTo; i += 4) {
    let x, y, s, x2, y2;
    if (low) {
      const z = p[i + 2];
      x = cx + (p[i] / z) * f; y = cy + (p[i + 1] / z) * f; s = Math.max(px || 1, (F.size / z) * f);
      if (rain) { const t = FX.streak, z0 = z + v * t; x2 = cx + (p[i] / z0) * f; y2 = cy + ((p[i + 1] - F.fall * t) / z0) * f; }
    } else {
      /* from above: the box's x across the screen, its depth down it, slow; a drop a short slanted dash */
      x = ((p[i] / B.x + 1) / 2) * size.w; y = (1 - (p[i + 2] - B.near) / (B.far - B.near)) * size.h; s = Math.max(px || 1, rain ? 1 : 2.2);
      if (rain) { x2 = x - 3; y2 = y - 9; }
    }
    if (x < -20 || x > size.w + 20 || y < -20 || y > size.h + 20) continue;
    if (rain) { ctx.moveTo(snap(x), snap(y)); ctx.lineTo(snap(x2), snap(y2)); }
    else { const q = px ? Math.max(px, Math.round(s / px) * px) : s; ctx.fillRect(snap(x - q / 2), snap(y - q / 2), q, q); }
  }
  if (rain) ctx.stroke();
  ctx.restore();
}
