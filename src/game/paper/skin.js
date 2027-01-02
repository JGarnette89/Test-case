/* =====================================================================
   THE PAPER LOOK's DISPLAY: the raster HUD's places, words and taps (nightraster/hud.js), cut out of paper: fat round letters with an ink line, white stickers on a tilt, loud keys. A skin as nightraster/hud.js and sixteen/skin.js have them.
   ===================================================================== */
import { pixelWidth } from "../nightraster/pixelfont.js";
const INK = "#2b1452", FACE = "'Archivo', 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif";
const H = Object.freeze({ panel: "#ffffff", border: "#2b1452", ink: "#2b1452", dim: "#7a68a8", amber: "#ff5f2e", warn: "#ffb400", glow: null, green: "#18b06a", red: "#ff3d6e", dark: "#ffffff", deep: "#2b1452", armed: "#ffd21f", key: "#2fc4f0", rail: "#2b1452", wash: "rgba(255,210,31,0.35)" });
const shape = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
const dark = (c) => { const m = /^#(..)(..)(..)$/.exec(c); return !m || 0.3 * parseInt(m[1], 16) + 0.55 * parseInt(m[2], 16) + 0.15 * parseInt(m[3], 16) < 150; };
/* a word, as wide as the pixel letters it stands in for at most */
const text = (ctx, s, x, y, { px = 2, colour = INK, align = "left", rim = false } = {}) => {
  const word = String(s), size = px * 8.6, room = Math.max(8, pixelWidth(word, px) * 1.02); ctx.save(); ctx.font = `900 ${size.toFixed(1)}px ${FACE}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = align; ctx.lineJoin = "round"; const by = y + px * 7;
  if (rim || colour !== INK && colour !== H.dim) { ctx.strokeStyle = rim && dark(colour) ? "#ffffff" : INK; ctx.lineWidth = Math.max(2.5, size * 0.24); if (rim || size > 13) ctx.strokeText(word, x, by, room); }
  ctx.fillStyle = colour; ctx.fillText(word, x, by, room); ctx.restore();
};
const box = (ctx, x0, y0, w0, h0, fill, edge) => {
  const x = Math.round(x0), y = Math.round(y0), w = Math.round(w0), h = Math.round(h0), own = edge === H.border || edge === H.dark; ctx.save(); ctx.fillStyle = INK; shape(ctx, x - 3, y - 2, w + 6, h + 8, 12); ctx.fill(); ctx.fillStyle = "#ffffff"; shape(ctx, x - 1, y, w + 2, h + 2, 10); ctx.fill();
  const c = fill === H.panel || fill === H.dark ? (own ? "#fff6d8" : edge) : fill; ctx.fillStyle = c; shape(ctx, x + 2, y + 3, w - 4, h - 4, 8); ctx.fill(); if (!own && (fill === H.panel || fill === H.dark)) { ctx.fillStyle = "#ffffff"; shape(ctx, x + 5, y + 6, w - 10, h - 10, 6); ctx.fill(); } ctx.restore();
};
const KEYS = { off: "#2fc4f0", armed: "#ffd21f", lit: "#ff5f9a" };
const button = (ctx, r, label, state, { labelY = null } = {}) => {
  const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h), down = state === "lit" ? 3 : 0; ctx.save(); ctx.fillStyle = INK; shape(ctx, x - 2, y - 1, w + 4, h + 5, 16); ctx.fill(); ctx.fillStyle = "#ffffff"; shape(ctx, x, y + 1 + down, w, h - 1 - down, 14); ctx.fill(); ctx.fillStyle = KEYS[state] ?? KEYS.off; shape(ctx, x + 4, y + 5 + down, w - 8, h - 9 - down, 11); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)"; shape(ctx, x + 10, y + 9 + down, w - 20, 5, 3); ctx.fill(); ctx.restore();
  text(ctx, label, x + w / 2, (labelY == null ? y + h / 2 - 7 : labelY + 3) + down, { px: 2, colour: state === "armed" ? INK : "#ffffff", align: "center" });
};
export const PAPER_SKIN = Object.freeze({ H, box, text, button, track: [INK, "#ffffff"], pip: ["#ff5f9a", "#e6dcff"], letters: INK, gauges: null, all: true });
