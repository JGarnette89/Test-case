/* =====================================================================
   THE 16-BIT LOOK's DISPLAY: the raster HUD (nightraster/hud.js: its places, words and taps) as THE DASHBOARD OF THE CAR BEING DRIVEN (Jay, 25 December 2026, of the blue windows it had: "a little too on the nose, basically just final fantasy
   buttons"; then "Dashboard, but let's change the dashboard with the car selected. We can just do it by region, one for America, Europe and Asia"). Each region's (cars.js REGIONS), all original drawing [invented, for Jay]:
     America   a big cruiser's: walnut keys in chrome, cream letters, amber lamps;
     Europe    a sober one: matt black rubber, a thin alloy edge, everything lit in red-orange, ticks along the gauges;
     Asia      a digital one: smoked glass, blue-grey keys, blue-green numbers and a bar of segments.
   A skin is { H: the colours, box, text, button, pip, track, gauges (gauges.js) }; hud.js has Night Raster's own, which has only the first three. `all`: this look also puts the words that Night Raster leaves in the smooth font (the throttle's, the warnings') in pixels.
   `H.dark` as a letter's colour means letters on a lit key or a lit sign, drawn in `H.deep`; `H.warn` is the road icons' amber, apart from `H.amber`, the colour of what is lit; `H.key` is the key's face, for the check; `H.wash` the light behind the side road being taken.
   ===================================================================== */
import { drawPixelText } from "../nightraster/pixelfont.js";
import { mix } from "../nightraster/palette.js";
import { gaugesOf } from "./gauges.js";

const at = (ctx, c, x, y, w, h) => { if (w > 0 && h > 0) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); } };
/* a plate with its corners cut by `n` px */
const plate = (ctx, c, x, y, w, h, n = 2) => { for (let i = 0; i < n; i++) at(ctx, c, x + n - i, y + i, w - 2 * (n - i), h - 2 * i); at(ctx, c, x, y + n, w, h - 2 * n); };
const light = (c, k) => mix(c, "#ffffff", k), shade = (c, k) => mix(c, "#000000", k);

/* A region's skin from its colours and its own drawing: `face(ctx, x, y, w, h, colour, trim)` what a gauge has behind its numbers (`trim`: with the region's own strip along its foot), `key(ctx, x, y, w, h, state)` a key's face inside its rim. */
function skinOf({ H, ink, rim, corner, track, pip, face, key, letters, dials }) {
  const text = (ctx, s, x, y, { px = 2, colour = "#ffffff", align = "left", rim: ring = false } = {}) => {   // `ring`: words with no gauge behind them, ringed so they read on snow and on a bright sky
    const dark = colour === H.dark || colour === H.deep, q = { px, align };
    if (ring) { const d = Math.max(1, px / 2); for (const [i, j] of [[-d, 0], [d, 0], [0, -d]]) drawPixelText(ctx, s, x + i, y + j, { ...q, colour: ink }); }
    if (!dark) { const d = Math.max(1, Math.round(px / 1.5)); drawPixelText(ctx, s, x + d, y + d, { ...q, colour: ink }); }
    return drawPixelText(ctx, s, x, y, { ...q, colour: dark ? H.deep : colour });
  };
  /* a gauge, a sign or a panel: its rim, the glass sunk in it */
  const box = (ctx, x0, y0, w0, h0, fill, edge, trim = false) => {   // `trim`: where nothing is written at its foot, the steering gauge
    const x = Math.round(x0), y = Math.round(y0), w = Math.round(w0), h = Math.round(h0), own = edge === H.border || edge === H.dark, plain = fill === H.panel || fill === H.dark, [hi, lo] = own ? rim : [light(edge, 0.25), shade(edge, 0.3)];
    plate(ctx, ink, x - 2, y - 2, w + 4, h + 4, corner); plate(ctx, lo, x, y, w, h, corner); plate(ctx, hi, x, y, w, h - 2, corner);
    at(ctx, ink, x + 2, y + 2, w - 4, h - 4); face(ctx, x + 3, y + 3, w - 6, h - 6, plain ? H.panel : fill, trim);
  };
  /* a key to press: it stands up from the road, the rim of a lit one lit too */
  const button = (ctx, r, label, state, { labelY = null } = {}) => {
    const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h), on = state !== "off", [hi, lo] = state === "lit" ? [light(H.amber, 0.55), shade(H.amber, 0.45)] : rim;
    plate(ctx, ink, x - 2, y - 1, w + 4, h + 4, corner + 1); plate(ctx, lo, x, y, w, h, corner); plate(ctx, hi, x, y, w, h - 3, corner);
    key(ctx, x + 2, y + 2, w - 4, h - 6, state);
    if (state !== "lit") { const lw = Math.min(18, w - 16), lx = Math.round(x + w / 2 - lw / 2); at(ctx, ink, lx, y + 5, lw, 4); at(ctx, on ? H.amber : shade(H.amber, 0.68), lx + 1, y + 6, lw - 2, 2); }   // its lamp: lit where what it switches is on
    text(ctx, label, x + w / 2, labelY == null ? y + h / 2 - 6 : labelY + 3, { px: 2, colour: state === "lit" ? H.deep : letters, align: "center" });
  };
  return Object.freeze({ H: Object.freeze(H), box, text, button, track, pip, letters, gauges: gaugesOf(dials, { H, ink, box, text }), all: true });
}

const AMERICA = (() => {
  const H = { panel: "#1b130e", border: "#e4e2da", ink: "#fff3d6", dim: "#c4ab86", amber: "#ffb42e", warn: "#ffb42e", glow: null, green: "#a4dc58", red: "#bf2a1e", dark: "#1b120d", deep: "#2a1406", armed: "#7c4a26", key: "#6a3a1c" };
  const wood = (ctx, x, y, w, h, c) => { at(ctx, c, x, y, w, h); [0.18, 0.34, 0.47, 0.66, 0.84].forEach((f, i) => { const yy = Math.round(y + h * f), a = Math.round(w * [0, 0.22, 0.05, 0.38, 0.1][i]), b = Math.round(w * [0.62, 0.7, 0.9, 0.55, 0.6][i]); at(ctx, shade(c, 0.24), x + a, yy, Math.min(b, w - a), 1); }); };
  return skinOf({ H, ink: "#0c0604", rim: ["#f0eee6", "#83817c"], corner: 3, track: ["#0c0604", "#8a8780"], pip: ["#ffb42e", "#3a1c0a"], letters: "#fff0cc", dials: "round",
    face(ctx, x, y, w, h, c, trim) { at(ctx, c, x, y, w, h); at(ctx, shade(c, 0.4), x, y, w, 2); if (trim) { wood(ctx, x, y + h - 5, w, 5, "#6a3a1c"); at(ctx, "#b8b4a8", x, y + h - 6, w, 1); } },
    key(ctx, x, y, w, h, state) { if (state === "lit") { at(ctx, H.amber, x, y, w, h); at(ctx, light(H.amber, 0.45), x, y, w, 2); at(ctx, shade(H.amber, 0.14), x, y + h * 0.6, w, h * 0.4); return; } wood(ctx, x, y, w, h, state === "armed" ? H.armed : H.key); at(ctx, light(H.key, 0.25), x, y, w, 1); at(ctx, shade(H.key, 0.35), x, y + h - 2, w, 2); } });
})();

const EUROPE = (() => {
  const H = { panel: "#111214", border: "#9aa0a8", ink: "#f2f3f5", dim: "#a6abb3", amber: "#ff6e3c", warn: "#ffb636", glow: null, green: "#7ee08c", red: "#c4161c", dark: "#101113", deep: "#1a0602", armed: "#3a2620", key: "#26282c", wash: "rgba(255,110,60,0.2)" };
  return skinOf({ H, ink: "#040405", rim: ["#a4aab2", "#4a4e55"], corner: 2, track: ["#040405", "#4a4e55"], pip: ["#ff6e3c", "#4c2214"], letters: "#ff7e50", dials: "sport",
    face(ctx, x, y, w, h, c, trim) { at(ctx, c, x, y, w, h); if (trim) for (let i = 0, n = Math.max(4, Math.round(w / 7)); i <= n; i++) at(ctx, i > n * 0.8 ? "#ff3a22" : "#d8dade", x + Math.round(((w - 2) * i) / n), y + h - (i % 4 ? 2 : 4), 1, i % 4 ? 2 : 4); },
    key(ctx, x, y, w, h, state) { const c = state === "lit" ? H.amber : state === "armed" ? H.armed : H.key; at(ctx, c, x, y, w, h); at(ctx, light(c, 0.16), x, y, w, 2); at(ctx, shade(c, 0.28), x, y + h - 3, w, 3); } });
})();

const ASIA = (() => {
  const H = { panel: "#08191f", border: "#86a4b4", ink: "#e4fffa", dim: "#8cb8b8", amber: "#4cf4d4", warn: "#ffc83a", glow: null, green: "#b6f04c", red: "#d0224c", dark: "#07171c", deep: "#04221e", armed: "#2c5c66", key: "#2e4454", wash: "rgba(76,244,212,0.18)" };
  return skinOf({ H, ink: "#02090c", rim: ["#9ab8c6", "#45606e"], corner: 4, track: ["#02090c", "#45606e"], pip: ["#4cf4d4", "#123c40"], letters: "#7cf8e0", dials: "digital",
    face(ctx, x, y, w, h, c, trim) { at(ctx, c, x, y, w, h); for (let i = 3; i < h; i += 4) at(ctx, light(c, 0.05), x, y + i, w, 1); if (trim) { const n = Math.max(4, Math.floor(w / 6)); for (let i = 0; i < n; i++) at(ctx, i > n * 0.8 ? "#ff4c74" : i < n * 0.6 ? "#2cb8a4" : "#164a4c", x + 1 + i * 6, y + h - 4, 4, 3); } },
    key(ctx, x, y, w, h, state) { const c = state === "lit" ? H.amber : state === "armed" ? H.armed : H.key; at(ctx, c, x, y, w, h); at(ctx, light(c, 0.2), x, y, w, 2); at(ctx, shade(c, 0.22), x, y + h * 0.55, w, h * 0.45); } });
})();

/* The dashboards by region (cars.js REGIONS), and the one for a car: a vehicle of no region, the truck, has America's. */
export const DASHBOARDS = Object.freeze({ america: AMERICA, europe: EUROPE, asia: ASIA });
export const sixteenSkin = (car) => DASHBOARDS[car?.region] ?? AMERICA;
