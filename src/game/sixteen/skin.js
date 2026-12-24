/* =====================================================================
   THE 16-BIT LOOK's DISPLAY: the raster HUD (nightraster/hud.js: its places, words and taps) in the windows of a role-playing game of the time, a ramp of blue inside a pale rim, with letters in two tones over a hard
   shadow. A skin is { H: the colours, box, text }; hud.js has Night Raster's own. `all`: this look also puts the words that Night Raster leaves in the smooth font (the throttle's, the warnings') in pixels.
   ===================================================================== */
import { drawPixelText } from "../nightraster/pixelfont.js";
import { mix } from "../nightraster/palette.js";

const INK = "#0a0c28", H = Object.freeze({ panel: "#2c46c0", border: "#e8f0ff", ink: "#ffffff", dim: "#a8b8e8", amber: "#ffd83c", glow: null, green: "#58f088", red: "#f83850", dark: "#1c2c90", armed: "#5068d8" });
const RAMP = { [H.panel]: ["#3a58d8", "#101c70"], [H.dark]: ["#3a58d8", "#101c70"], [H.amber]: ["#ffe878", "#f09018"], [H.red]: ["#ff6878", "#b01038"], [H.green]: ["#58f088", "#109848"], [H.armed]: ["#7c98ff", "#3048b0"] };
const at = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
function box(ctx, x, y, w, h, fill, edge) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const [a, b] = RAMP[fill] ?? [mix(fill, "#ffffff", 0.3), fill], n = Math.max(2, Math.min(8, Math.floor(h / 6))), rim = edge === H.dark ? H.border : edge, low = mix(rim, "#5868a8", 0.55);
  at(ctx, INK, x + 2, y - 2, w - 4, h + 4); at(ctx, INK, x - 2, y + 2, w + 4, h - 4); at(ctx, INK, x, y, w, h);
  at(ctx, rim, x + 2, y, w - 4, h); at(ctx, rim, x, y + 2, w, h - 4); at(ctx, low, x + 2, y + h - 2, w - 4, 2); at(ctx, low, x + w - 2, y + 2, 2, h - 4);
  for (let i = 0; i < n; i++) { const y0 = Math.round(y + 2 + ((h - 4) * i) / n), y1 = Math.round(y + 2 + ((h - 4) * (i + 1)) / n); at(ctx, mix(a, b, i / (n - 1)), x + 2, y0, w - 4, y1 - y0); }
}
function text(ctx, s, x, y, { px = 2, colour = "#ffffff", align = "left", rim = false } = {}) {   // `rim`: words with no window behind them, ringed so they read on snow and on a bright sky
  const dark = colour === H.dark, q = { px, align };
  if (rim) { const d = Math.max(1, px / 2); for (const [i, j] of [[-d, 0], [d, 0], [0, -d]]) drawPixelText(ctx, s, x + i, y + j, { ...q, colour: INK }); }
  if (!dark) { const d = Math.max(1, Math.round(px / 1.5)); drawPixelText(ctx, s, x + d, y + d, { ...q, colour: INK }); }
  const w = drawPixelText(ctx, s, x, y, { ...q, colour: dark ? "#301808" : colour });
  if (!dark && px >= 2 && colour !== H.ink && colour[0] === "#") { ctx.save(); ctx.beginPath(); ctx.rect(x - w - px, y, 2 * (w + px), Math.round(3 * px)); ctx.clip(); drawPixelText(ctx, s, x, y, { ...q, colour: mix(colour, "#ffffff", 0.6) }); ctx.restore(); }   // the upper half lighter
  return w;
}
export const SIXTEEN_SKIN = Object.freeze({ H, box, text, all: true });
