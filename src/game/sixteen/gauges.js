/* =====================================================================
   THE WORKING GAUGES of the 16-bit look's dashboards (skin.js; Jay, 25 December 2026, of three ways to bring the car's inside to the player's view: "Working gauges"), in the place of the km/h readout (layout.js gaugesRect). The first
   build had round dials for America and Europe and one ramp of bars for Asia; Jay, 26 December: "The Asia meters stand out as the best, split the meter in half and show RPM and speed together, like on a real dashboard", and "Redo
   America and Europe in the same style as Asias meters". So every region has the same instrument in its own colours [invented, for Jay]: two halves, the revs at the left and the speed at the right, each a ramp of lit bars with its
   figure under it, the gear beside the revs.
     America   amber bars in two dark windows set in walnut;
     Europe    fine white bars and red-orange figures on black;
     Asia      blue-green bars and figures on smoked glass.
   The speed is the car's; the revs and the gear are the engine's that is heard (audio.js `engine`). A vehicle with no engine of its own there, the truck, has the speed alone, across the whole width.
   ===================================================================== */
import { mix } from "../nightraster/palette.js";
import { pixelWidth } from "../nightraster/pixelfont.js";

export const RED_FROM = 0.9;        // share of the redline where the red bars begin: under full throttle the box shifts up there (sound.js upAt)
export const REV_END = 1.08;        // the revs' ramp ends a little past the redline
/* The end of a speed ramp, km/h, for a car whose top is `top`: past it by a tenth, on a round twenty. */
export const speedEnd = (top) => Math.ceil((top * 1.1) / 20 - 1e-9) * 20;
/* How far up its ramp each stands, 0 to 1. */
export const speedAt = (kmh, top) => Math.max(0, Math.min(1, kmh / speedEnd(top)));
export const revsAt = ({ rpm, redline }) => Math.max(0, Math.min(1, rpm / (redline * REV_END)));
/* How many of `n` bars are lit at `f`: none only at nothing, all only at the end. */
export const barsLit = (f, n) => (f <= 0 ? 0 : Math.min(n, Math.max(1, Math.floor(f * n + 0.5))));
/* The figures: the speed to the km/h, the revs to the hundred, so the last ones do not flicker. */
export const speedFigure = (kmh) => String(Math.max(0, Math.round(kmh)));
export const revsFigure = (rpm) => String(Math.max(0, Math.round(rpm / 100) * 100));

const at = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
/* A region's meters: `bar`, the lit bars' colour; `hot`, the red ones'; `figure`; `step` px from bar to bar and `wide` px a bar; `frame`, what the windows are set in (null: one glass, a line between the halves). */
export const METERS = Object.freeze({
  america: Object.freeze({ bar: "#ffb42e", hot: "#ff4420", figure: "#ffd98a", step: 6, wide: 4, frame: "#6a3a1c" }),
  europe: Object.freeze({ bar: "#eef0f3", hot: "#ff2a1c", figure: "#ff7e50", step: 4, wide: 2, frame: null }),
  asia: Object.freeze({ bar: "#4cf4d4", hot: "#ff4c74", figure: "#4cf4d4", step: 6, wide: 4, frame: null }),
});

/* The meters of `region` in its skin: (ctx, r, { kmh, top (km/h), engine (audio.js) or null }). */
export function gaugesOf(region, { H, ink, box, text }) {
  const S = METERS[region];
  /* one half in `x`, `w`: its name over the low end of the ramp, the ramp, the figure under it */
  const half = (ctx, x, w, y, h, f, hot, name, say, px, gear) => {
    const n = Math.floor((w + S.step - S.wide) / S.step), lit = barsLit(f, n), foot = y + Math.round(h * 0.5), high = foot - y, low = 6;
    for (let i = 0; i < n; i++) { const q = (i + 1) / n, b = Math.round((low + (high - low) * Math.min(1, q * 1.12) ** 1.55) / 2) * 2, c = q > hot ? S.hot : S.bar; at(ctx, i < lit ? c : mix(H.panel, c, 0.2), x + i * S.step, foot - b, S.wide, b); }
    text(ctx, name, x, y, { px: w < 62 ? 1 : 1.25, colour: H.ink });
    const fy = foot + Math.round((y + h - foot - 7 * px) / 2) + 1; text(ctx, say, x, fy, { px, colour: S.figure });
    if (gear != null && w >= 62) {   // the smallest phones held sideways have no room for it
      const g = 2, gw = 7 * g, gx = x + w - gw; at(ctx, mix(H.panel, S.bar, 0.22), gx, foot + 4, gw, y + h - foot - 3); text(ctx, String(gear), gx + g, foot + 4 + Math.round((y + h - foot - 3 - 7 * g) / 2), { px: g, colour: H.ink }); }
  };
  return (ctx, r, { kmh, top, engine }) => {
    box(ctx, r.x, r.y, r.w, r.h, S.frame ?? H.panel, H.border);
    const edge = S.frame ? 6 : 3, inX = S.frame ? 5 : 6, x0 = r.x + edge, w0 = r.w - 2 * edge, y0 = r.y + edge, h0 = r.h - 2 * edge, mid = S.frame ? 5 : 2, ws = engine ? Math.floor((w0 - mid) / 2) : w0, x1 = x0 + w0 - ws, y = y0 + 4, h = h0 - 7;
    if (S.frame) for (const x of engine ? [x0, x1] : [x0]) { at(ctx, ink, x - 1, y0 - 1, ws + 2, h0 + 2); at(ctx, H.panel, x, y0, ws, h0); }
    else if (engine) at(ctx, mix(H.panel, H.border, 0.45), x0 + ws, y0 + 2, mid, h0 - 4);
    const big = pixelWidth("888", 3) <= ws - 2 * inX && h >= 54 ? 3 : 2;
    if (engine) half(ctx, x0 + inX, ws - 2 * inX, y, h, revsAt(engine), RED_FROM / REV_END, "RPM", revsFigure(engine.rpm), pixelWidth("8888", 2) + 16 <= ws - 2 * inX ? 2 : 1.25, engine.gear);
    half(ctx, x1 + inX, ws - 2 * inX, y, h, speedAt(kmh, top), 2, "KM/H", speedFigure(kmh), big, null);
  };
}
