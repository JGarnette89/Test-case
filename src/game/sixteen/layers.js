/* =====================================================================
   THE 16-BIT LOOK's BACKDROP, in sheets one behind the other, each sliding at its own rate as the road turns (Jay, 26 December 2026, of pictures of it: "All three changes"), as a console laid its backgrounds: the clouds, the far
   peaks, the hills, and what stands nearest: a wood, or a town's roofs and towers. The bare sky behind them is sky.js's.
   THE PLACE decides what stands: `standing` says how much of each sheet's height is up for a place (game/places.js, by the name three/placelife.js gives the pass), and between two places one sinks as the other rises. A downtown has no
   mountains behind it. fillRect only, on whole pixels, so a check paints them on a stand-in in Node. Every number [invented, for Jay].
   ===================================================================== */
import { stream } from "../nightraster/backdrop.js";
import { baseTime, mix } from "../nightraster/palette.js";
import { grade } from "./palette.js";

/* `rate`: how far a sheet slides, of the turn; `tall`: how high it reaches, of the sky's strip, and so how far it has to sink to be gone. The hills are the land's own, one to one, so what stands on them stays there. */
export const SHEETS = Object.freeze([{ id: "clouds", rate: 0.4 }, { id: "peaks", rate: 0.65, tall: 0.5 }, { id: "hills", rate: 1, tall: 0.24 }, { id: "wood", rate: 1.45, tall: 0.12 }, { id: "town", rate: 1.45, tall: 0.56 }]);
const UP = { forest: [1, 1, 1, 0], plain: [0.62, 0.8, 0.7, 0], metro: [0, 0.6, 0, 0.5], city: [0, 0.3, 0, 1] };   // the peaks, the hills, the wood, the town
export const standing = (kind) => UP[kind] ?? UP.plain;
const between = ({ a, b, f }) => { const p = standing(a), q = standing(b); return p.map((v, i) => v + (q[i] - v) * f); };
/* As three/placelife.js answers: { a, b, f } the places ahead, f of the way from the one to the other, and `here` the ones the road is in. A town ahead rises over the fields, but no mountain or wood stands behind the towers of the one it is in. */
export function risen(place) { if (!place) return standing("plain"); const u = between(place), h = place.here ? between(place.here) : u; return [Math.min(u[0], h[0]), u[1], Math.min(u[2], h[2]), Math.max(u[3], h[3])]; }

const HILLS = {   // [far lit, far shade, near lit, near shade], the wood's [spruce, maple]
  spring: ["#8edca8", "#4cb084", "#6cc84c", "#2c9850", "#187068", "#48b838"], summer: ["#74d4a0", "#30a07c", "#48b838", "#209048", "#14603c", "#209048"],
  fall: ["#d8b070", "#a87c5c", "#d88030", "#a04c2c", "#305c4c", "#c0582c"], winter: ["#e4ecf8", "#a8b8dc", "#ffffff", "#c0c8e4", "#4c7c80", "#a8b8d8"],
};
export const nearLand = (key) => grade((HILLS[String(key).split("|")[1]] ?? HILLS.summer)[3], key);   // what is seen under the horizon from a crest
export function paintSheet(g, W, H, id, L, key) {
  const r = stream(id.length * 131 + id.charCodeAt(0)), t = baseTime(key), S = String(key).split("|")[1], c = (h) => grade(h, key), z = Math.max(0.6, Math.min(1.1, H / 150));
  const px = (x, y, col, w = 1, h = 1) => { x = ((Math.round(x) % W) + W) % W; y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (y < 0) { h += y; y = 0; } if (y + h > H) h = H - y; if (h <= 0) return; g.fillStyle = col; g.fillRect(x, y, Math.min(w, W - x), h); if (x + w > W) g.fillRect(0, y, x + w - W, h); };
  const disc = (cx, cy, R, col, foot = H) => { for (let y = -R; y <= R; y++) { if (cy + y >= foot) break; const w = Math.floor(Math.sqrt(Math.max(0, R * R + R - y * y))); px(cx - w, cy + y, col, 2 * w + 1); } };
  if (id === "clouds") {   // heaps in three tones on a flat foot, and long thin ones under them
    const heap = (cx, foot, w, h) => {
      const n = Math.max(4, Math.round(w / (h * 0.36))), P = []; for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, up = Math.sin(f * Math.PI) ** 0.8; P.push([cx - w / 2 + f * w + (r() - 0.5) * 4, foot - h * (0.1 + 0.55 * up * (0.55 + r() * 0.6)), h * (0.13 + 0.17 * up + r() * 0.05)]); }
      for (const [k, dx, dy, s, up] of [[2, 0, 0, 1, 0], [1, 0.1, 0.18, 0.88, 1], [0, 0.2, 0.34, 0.68, 3]]) for (const [x, y, R] of P) disc(Math.round(x - R * dx), Math.round(y - R * dy), Math.round(R * s), L.cloud[k], Math.round(foot - up));
    };
    const n = Math.max(3, Math.round(W / (105 * z))); for (let i = 0; i < n; i++) heap(Math.round((i + 0.2 + r() * 0.5) * (W / n)), Math.round(H * (0.34 + r() * 0.24)), Math.round((62 + r() * 46) * z), Math.round((26 + r() * 15) * z));
    for (let i = 0; i < n * 2; i++) { const x = r() * W, y = H * (0.6 + r() * 0.12), w = (16 + r() * 26) * z; px(x, y, L.cloud[1], w); px(x + w * 0.2, y - 1, L.cloud[0], w * 0.5); }
  } else if (id === "peaks") {   // each side steps out by its own rough stairs, the ridge between the light and the shade wanders, and the snow ends in teeth
    const [lit, dark, snow, snowDark] = t === "day" ? ["#7c94dc", "#5468b4", "#ffffff", "#b0c4f4"].map((q) => mix(q, L.haze, S === "winter" ? 0.1 : 0)) : [L.far[0], L.far[1], L.far[2], mix(L.far[2], L.far[1], 0.45)], n = Math.max(3, Math.round(W / (50 * z))), at = [];
    for (let i = 0; i < n; i++) at.push({ x: (i + 0.5 + (r() - 0.5) * 0.5) * (W / n), h: Math.round(H * (0.27 + r() * 0.2)), k: 0.85 + r() * 0.35, s: r() * 9 });
    for (const p of at.sort((a, b) => a.h - b.h)) {
      let wl = 0, wr = 0, mid = 0; const j = stream(Math.floor(p.s * 1000) + 3), bare = S === "winter" ? 0.62 : S === "summer" ? 0.34 : 0.44;
      for (let d = 0; d < p.h; d++) {
        wl += p.k * (j() < 0.7 ? 1.25 : 0.2); wr += p.k * (j() < 0.7 ? 1.25 : 0.2); mid += (j() - 0.42) * 1.2; const y = H - p.h + d, a = Math.round(p.x - wl), b = Math.round(p.x + wr), m = Math.max(a, Math.min(b, Math.round(p.x + mid))), f = d / p.h;
        px(a, y, lit, m - a + 1); px(m, y, dark, b - m + 1);
        if (f < bare + 0.16) for (let x = a; x <= b; x++) if (f < bare + 0.1 * Math.sin((x - p.x) * 0.55 + p.s) + 0.05 * Math.sin((x - p.x) * 1.7)) px(x, y, x <= m ? snow : snowDark);
      }
    }
  } else if (id === "hills") {   // round hills, their lit sides with rows of trees on them
    const K = (HILLS[S] ?? HILLS.summer).map(c), haze = (q, k) => mix(q, L.haze, k);
    for (const [tall, base, lit, dark, len] of [[0.13, 0.07, haze(K[0], 0.22), haze(K[1], 0.22), 60 * z], [0.1, 0.015, K[2], K[3], 42 * z]]) {
      const n = Math.max(3, Math.round(W / len));
      for (let i = 0; i < n; i++) { const cx = Math.round((i + 0.5 + (r() - 0.5) * 0.5) * (W / n)), h = H * (base + tall * (0.45 + r() * 0.55)), w = Math.round(len * (0.7 + r() * 0.3)); for (let x = -w; x <= w; x++) { const y = Math.round(h * Math.max(0, 1 - (x / w) ** 2) ** 0.8 + (Math.abs(x) % 5 < 2 ? 1 : 0)); if (y < 1) continue; const sun = x < w * 0.12; px(cx + x, H - y, sun ? lit : dark, 1, y); if (sun && (x + 300) % 9 < 3) px(cx + x, H - Math.round(y * 0.62), dark, 1, 2); if (Math.abs(x) < w * 0.12) for (let k = 1; k < y; k += 2) if ((x + 400 + k) % 4 < 2) px(cx + x, H - k, dark); } }
    }
  } else if (id === "wood") {
    const K = (HILLS[S] ?? HILLS.summer).map(c);
    for (let x = 0; x < W; x += 3) { const k = r(), h = H * (0.022 + 0.045 * k + 0.02 * Math.sin((x / W) * 2 * Math.PI * 9)); if (h < 2) continue; if (k < 0.55) for (let y = 0; y < h; y++) { const w = Math.round(3 * (1 - y / h)); px(x - w, H - 1 - y, K[4], 2 * w + 1); } else disc(x, Math.round(H - h * 0.5), Math.max(2, Math.round(h * 0.5)), K[5]); }
  } else {   // a town: towers bunched twice round the horizon and low roofs between, some windows lit
    const wall = t === "day" ? [["#94a8d8", "#7488c0"], ["#7c90c8", "#5c70a8"], ["#a8b4d8", "#8494c0"]] : [[L.skyline, mix(L.skyline, "#000000", 0.25)], [mix(L.skyline, L.skylineFar, 0.4), L.skyline]];
    for (const [near, share] of [[0, 1], [1, 0.62]]) for (let x = 0; x < W;) {
      const q = Math.min(1, Math.abs((((x / W) * 2 + 0.25) % 1) - 0.5) * 2.4), w = Math.round((5 + r() * 8) * z), h = Math.round(H * (0.07 + 0.42 * (1 - q) ** 1.4) * (0.4 + 0.6 * r()) * share) + 3, [a, b] = wall[Math.floor(r() * wall.length)].map((v) => (near ? v : mix(v, L.haze, 0.4)));
      px(x, H - h, a, w, h); px(x + Math.round(w * 0.6), H - h, b, Math.max(1, w - Math.round(w * 0.6)), h); if (h > H * 0.16 && r() < 0.4) px(x + (w >> 1), H - h - Math.round(5 * z), b, 1, Math.round(5 * z));
      if (near) for (let y = H - h + 2; y < H - 2; y += 3) for (let i = 1; i < w - 1; i += 2) if (r() < (t === "day" ? 0.3 : 0.42)) px(x + i, y, t === "day" ? "#d0f4fc" : L.window);
      if (near && L.towerLight && h > H * 0.24) px(x + (w >> 1), H - h - 1, L.towerLight);
      x += w + (r() < 0.25 ? Math.round(r() * 7) : 0);
    }
  }
}

/* THE NEAREST OF A SET OF COLOURS to every 32-level one, as a sheet the pass reads: `n` levels a channel, blue by columns of `n`. The distance weighs green most and red against blue by how red the two are ("redmean", CompuPhase). */
export function lookup(colours, n = 32) { const w = lookupBy(colours, n); let q; do q = w.next(); while (!q.done); return q.value; }
/* the same, a slice at a time, and `some`, which goes on with such work for `ms` a frame: { done, value }. The weather can turn part way through a run, and painting everything again at once was a frame a phone would drop. */
export const some = (work, ms) => { const t = performance.now(); let q; do q = work.next(); while (!q.done && performance.now() - t < ms); return q; };
export function* lookupBy(colours, n = 32) {
  const P = colours.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))), d = new Uint8Array(n * n * n * 4), s = 255 / (n - 1), m = P.length;
  for (let b = 0; b < n; b++, yield) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const R = r * s, G = g * s, B = b * s; let best = 0, at = Infinity;
    for (let i = 0; i < m; i++) { const p = P[i], k = (p[0] + R) / 512, x = p[0] - R, y = p[1] - G, w = p[2] - B, q = (2 + k) * x * x + 4 * y * y + (3 - k) * w * w; if (q < at) { at = q; best = i; } }
    const o = (g * n * n + b * n + r) * 4; d[o] = P[best][0]; d[o + 1] = P[best][1]; d[o + 2] = P[best][2]; d[o + 3] = 255;
  }
  return d;
}
