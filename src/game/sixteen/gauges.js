/* =====================================================================
   THE WORKING GAUGES of the 16-bit look's dashboards (skin.js; Jay, 25 December 2026, of three ways to bring the car's inside to the player's view: "Working gauges"): the speed and the revs, moving as the car does, in the place of the
   km/h readout (layout.js gaugesRect). One set for each region's dashboard, all original drawing [invented, for Jay]:
     round     America: two cream dials in chrome on walnut, red needles, the figures in little black windows;
     sport     Europe: two black dials, fine white ticks, the needles and figures lit red-orange, the last of the revs marked red;
     digital   Asia: a ramp of lit bars for the revs, the speed in big figures under it, the gear beside.
   The speed is the car's; the revs and the gear are the engine's that is heard (audio.js `engine`). A vehicle with no engine of its own there, the truck, has the speed alone.
   Drawn in squares of U px, as the consoles' dials were.
   ===================================================================== */
import { mix } from "../nightraster/palette.js";

const U = 2;
export const SWEEP = Object.freeze({ from: 135, over: 270 });   // degrees, clockwise from the right as the screen has them: from the lower left round over the top to the lower right
export const RED_FROM = 0.9;        // share of the redline where the red begins: under full throttle the box shifts up there (sound.js upAt)
/* The end of a speed dial, km/h, for a car whose top is `top`: past it by a tenth, on a round twenty. */
export const dialEnd = (top) => Math.ceil((top * 1.1) / 20 - 1e-9) * 20;
/* Where a needle stands, 0 to 1: the speed's, and the revs' (its dial ends a little past the redline). */
export const speedAt = (kmh, top) => Math.max(0, Math.min(1, kmh / dialEnd(top)));
export const REV_END = 1.08;
export const revsAt = ({ rpm, redline }) => Math.max(0, Math.min(1, rpm / (redline * REV_END)));
/* The point at `f` of the sweep, `r` from the middle. */
export const onDial = (f, r) => { const a = ((SWEEP.from + SWEEP.over * f) * Math.PI) / 180; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; };
/* How many of `n` bars are lit at `f`: none only at nothing, all only at the end. */
export const barsLit = (f, n) => (f <= 0 ? 0 : Math.min(n, Math.max(1, Math.floor(f * n + 0.5))));

const snap = (x) => Math.round(x / U) * U;
const at = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
function disc(ctx, c, cx, cy, r) { ctx.fillStyle = c; for (let y = -r; y < r; y += U) { const m = y + U / 2, w = snap(Math.sqrt(Math.max(0, r * r - m * m))); if (w > 0) ctx.fillRect(cx - w, cy + y, 2 * w, U); } }
function needle(ctx, c, cx, cy, f, r0, r1) { ctx.fillStyle = c; let px = null, py = null; for (let r = r0; r <= r1; r += U / 2) { const p = onDial(f, r), x = cx + snap(p.x) - U / 2, y = cy + snap(p.y) - U / 2; if (x !== px || y !== py) ctx.fillRect(x, y, U, U); px = x; py = y; } }

/* `kind`'s gauges in a skin: (ctx, r, { kmh, top (km/h), engine (audio.js) or null }). */
export function gaugesOf(kind, { H, ink, box, text }) {
  const figures = (n) => String(Math.max(0, Math.round(n)));
  if (kind === "digital") return (ctx, r, { kmh, top, engine }) => {
    box(ctx, r.x, r.y, r.w, r.h, H.panel, H.border);
    const x = r.x + 8, w = r.w - 16, n = Math.floor((w + 2) / 8), f = engine ? revsAt(engine) : speedAt(kmh, top), lit = barsLit(f, n), hot = engine ? RED_FROM / REV_END : 2, foot = r.y + Math.round(r.h * 0.5), low = 6, high = foot - r.y - 7;
    for (let i = 0; i < n; i++) { const q = (i + 1) / n, h = snap(low + (high - low) * Math.min(1, q * 1.35) ** 1.4), c = q > hot ? "#ff4c74" : H.amber; at(ctx, i < lit ? c : mix(H.panel, c, 0.2), x + i * 8, foot - h, 6, h); }
    const y = foot + 6, px = r.h >= 70 ? 3 : 2, say = figures(kmh), fw = 17 * px;
    text(ctx, say, x + fw, y, { px, colour: H.amber, align: "right" });
    text(ctx, "KM/H", x + fw + 7, y + 7 * px - 10, { px: 1.5, colour: H.ink });
    if (engine) { const gx = r.x + r.w - 8 - 7 * px; at(ctx, mix(H.panel, H.amber, 0.2), gx, y - 1, 7 * px, 7 * px + 2); text(ctx, String(engine.gear), gx + px, y, { px, colour: H.ink }); }
  };
  const S = kind === "round"
    ? { face: "#f2e6c8", low: "#d8c8a0", ring: ["#f4f2ea", "#8a8882"], tick: "#3a2a1c", hot: "#c02a1c", needle: "#c8281c", hub: "#3a2a1c", window: "#1b130e", figure: H.ink }
    : { face: "#0b0c0e", low: "#17191d", ring: ["#a4aab2", "#4a4e55"], tick: "#e8eaee", hot: "#ff2a1c", needle: H.amber, hub: "#3a3d43", window: "#0b0c0e", figure: H.amber };
  const dial = (ctx, cx, cy, r, f, steps, hot, say) => {
    disc(ctx, ink, cx, cy, r + U); disc(ctx, S.ring[1], cx, cy, r); disc(ctx, S.ring[0], cx, cy - U / 2, r - U / 2); disc(ctx, S.low, cx, cy, r - 2 * U); disc(ctx, S.face, cx, cy + U, r - 2 * U - U);
    for (let i = 0; i <= steps * 2; i++) { const q = i / (steps * 2), big = i % 2 === 0, c = q >= hot ? S.hot : S.tick; if (!big && q < hot && steps > 9) continue; needle(ctx, c, cx, cy, q, r - (big ? 5 : 3.5) * U, r - 3 * U); }
    needle(ctx, S.needle, cx, cy, f, 0, r - 4 * U); { const a = ((SWEEP.from + SWEEP.over * f) * Math.PI) / 180, up = Math.abs(Math.sin(a)) > 0.7; needle(ctx, S.needle, cx + (up ? U : 0), cy + (up ? 0 : U), f, 0, (r - 4 * U) * 0.7); }   // two squares thick, one at the tip
    disc(ctx, S.hub, cx, cy, 2 * U);
    const w = 6 * say.length * 2 - 2 + 6, y = cy + Math.round(r * 0.3); at(ctx, S.window, cx - w / 2, y, w, 18); text(ctx, say, cx, y + 2, { px: 2, colour: S.figure, align: "center" });
  };
  return (ctx, r, { kmh, top, engine }) => {
    box(ctx, r.x, r.y, r.w, r.h, kind === "round" ? "#5a3018" : H.panel, H.border);
    const R = Math.floor(Math.min(r.h - 8, r.w / 2 - 8) / 2 / U) * U, cy = snap(r.y + r.h / 2), end = dialEnd(top);
    const cx = engine ? [snap(r.x + r.w * 0.27), snap(r.x + r.w * 0.73)] : [snap(r.x + r.w / 2)];
    dial(ctx, cx[0], cy, R, speedAt(kmh, top), end / (end > 260 ? 40 : 20), 2, figures(kmh));
    if (engine) dial(ctx, cx[1], cy, R, revsAt(engine), Math.round((engine.redline * REV_END) / 1000), RED_FROM / REV_END, String(engine.gear));
  };
}
