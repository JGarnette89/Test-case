/* =====================================================================
   THE PAPER LOOK's DRAWINGS (palette.js), on canvases, once a look: the stickers that stand by the road (STICKERS), the clouds, the crayon and the doodles on the land. Every one an original, made of wobbly rings and fat strokes: an ink line, a white paper
   edge inside it, then the colour. `r` is a stream of its own numbers, so a picture is the same every time.
   ===================================================================== */
import { stream } from "../nightraster/backdrop.js";

const TAU = Math.PI * 2;
/* a closed line through points, rounded at every one */
const round = (g, P) => { g.beginPath(); const n = P.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let p = m(P[n - 1], P[0]); g.moveTo(...p); for (let i = 0; i < n; i++) { const q = m(P[i], P[(i + 1) % n]); g.quadraticCurveTo(...P[i], ...q); } g.closePath(); };
const ring = (r, x, y, rx, ry = rx, n = 9, amp = 0.07) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = 1.06 + (r() - 0.5) * 2 * amp; return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
/* shapes drawn as one sticker: the ink round all of them, then the paper, then each in its colour */
function sticker(g, L, shapes, k = 1) {
  g.lineJoin = g.lineCap = "round";
  for (const [w, c] of [[34 * k, L.ink], [20 * k, L.paper]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; for (const s of shapes) { s.path(); if (!s.open) g.fill(); g.lineWidth = w + (s.open ?? 0); g.stroke(); } }
  for (const s of shapes) { s.path(); if (s.open) { g.strokeStyle = s.fill; g.lineWidth = s.open; g.stroke(); } else { g.fillStyle = s.fill; g.fill(); g.save(); g.clip(); s.inside?.(); g.restore(); s.path(); g.strokeStyle = L.ink; g.lineWidth = 5 * k; g.stroke(); } }
}
const line = (g, pts, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const spiral = (g, x, y, R, c, w, turns = 2.6, way = 1) => line(g, Array.from({ length: 60 }, (_, i) => { const k = i / 59, a = way * k * turns * TAU; return [x + Math.cos(a) * R * k, y + Math.sin(a) * R * k]; }), c, w);
const dots = (g, r, x, y, R, c, n, s) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s * (0.7 + r() * 0.6), 0, TAU); g.fill(); } };
/* a face of its own for a flower: two eyes, a smile */
const face = (g, x, y, R, ink) => { g.fillStyle = ink; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * R * 0.34, y - R * 0.16, R * 0.1, R * 0.19, 0, 0, TAU); g.fill(); } g.strokeStyle = ink; g.lineWidth = R * 0.11; g.lineCap = "round"; g.beginPath(); g.arc(x, y + R * 0.02, R * 0.46, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); };

/* THE STICKERS, each drawn in a cell W by H with its foot at the middle of the bottom: `c` the season's colours */
const stem = (g, x, y0, y1, w, fill, bend = 0) => ({ open: w, fill, path() { g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + bend, (y0 + y1) / 2, x + bend * 0.3, y1); } });
const KINDS = {
  swirl: (g, r, L, W, H, c) => { const x = W / 2, R = W * 0.36, y = R + 30, P = ring(r, x, y, R, R * 1.04); sticker(g, L, [stem(g, x, H + 30, y, 26, "#8a4a2a", 10), { fill: c[0], path: () => round(g, P), inside: () => spiral(g, x, y, R * 0.92, c[1], 17) }]); },
  dotty: (g, r, L, W, H, c) => { const x = W / 2, R = W * 0.35, y = R * 1.2 + 26, P = ring(r, x, y, R, R * 1.22, 8); sticker(g, L, [stem(g, x, H + 30, y, 24, "#a0522d", -12), { fill: c[1], path: () => round(g, P), inside: () => dots(g, r, x, y, R * 1.05, c[2], 16, 13) }]); },
  puffs: (g, r, L, W, H, c) => { const x = W / 2, R = W * 0.24, B = [[x - R * 0.72, R * 2.45 + 22], [x + R * 0.76, R * 2.3 + 22], [x, R + 30]].map(([a, b]) => ring(r, a, b, R)); sticker(g, L, [stem(g, x, H + 30, R * 2, 28, "#7a3f2a", 6), ...B.map((P, i) => ({ fill: c[i === 2 ? 0 : 1 + (i % 2)], path: () => round(g, P), inside: () => line(g, [[P[3][0], P[3][1] + 26], [P[2][0], P[2][1] - 16], [P[1][0], P[1][1] - 18]], "rgba(255,255,255,0.55)", 9) }))]); },
  zigzag: (g, r, L, W, H, c) => { const x = W / 2, n = 4, top = 26, foot = H - 74, P = [[x, top]]; for (let i = 1; i <= n; i++) { const y = top + ((foot - top) * i) / n, w = W * (0.12 + 0.27 * (i / n)); P.push([x + w, y]); if (i < n) P.push([x + w * 0.52, y - 6]); } const Q = P.slice(1).map(([a, b]) => [2 * x - a, b + 4]).reverse(), all = [...P, ...Q]; sticker(g, L, [stem(g, x, H + 30, foot, 28, "#7a3f2a"), { fill: c[0], path() { g.beginPath(); all.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); }, inside() { for (let i = 0; i < 9; i++) { const y = top + 40 + i * 52; line(g, [0, 1, 2, 3, 4, 5, 6].map((j) => [x + (j - 3) * W * 0.16, y + (j % 2 ? 13 : -13)]), c[1], 12); } } }]); },
  daisy: (g, r, L, W, H, c) => { const x = W / 2, R = W * 0.17, y = W * 0.42, P = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU + 0.2; return ring(r, x + Math.cos(a) * R * 1.52, y + Math.sin(a) * R * 1.52, R * 0.62, R * 0.62, 7); }); sticker(g, L, [stem(g, x, H + 30, y, 22, "#2fa84f", 34), ...P.map((q, i) => ({ fill: c[i % 2 ? 3 : 4], path: () => round(g, q) })), { fill: "#ffd21f", path: () => round(g, ring(stream(5), x, y, R * 1.05)), inside: () => face(g, x, y, R, L.ink) }]); },
  tulip: (g, r, L, W, H, c) => { const x = W / 2, w = W * 0.25, y = H * 0.30, P = [[x - w, y - 86], [x - w * 0.45, y - 24], [x, y - 110], [x + w * 0.45, y - 24], [x + w, y - 86], [x + w * 0.9, y + 60], [x, y + 92], [x - w * 0.9, y + 60]], leaf = (s) => [[x, H - 30], [x + s * W * 0.3, H - 160], [x + s * W * 0.27, H - 210], [x + s * W * 0.06, H - 120]]; sticker(g, L, [stem(g, x, H + 30, y + 60, 22, "#2fa84f", -14), ...[-1, 1].map((s) => ({ fill: "#4fd06a", path: () => round(g, leaf(s)) })), { fill: c[3], path: () => round(g, P), inside: () => { g.fillStyle = c[4]; for (let i = -3; i < 4; i++) g.fillRect(x + i * 40 - 7, 0, 14, H); } }]); },
  twist: (g, r, L, W, H) => { const x = W / 2, c = "#8a5a9a", arm = (s, y, l, k) => ({ open: 17, fill: c, path() { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * l, y - 20, x + s * l, y - k); g.arc(x + s * (l - 22), y - k, 22, s > 0 ? 0 : Math.PI, s > 0 ? -Math.PI * 1.1 : Math.PI * 2.1, s > 0); } }); sticker(g, L, [stem(g, x, H + 30, 90, 30, c, 14), arm(1, H * 0.62, 84, 90), arm(-1, H * 0.5, 92, 96), arm(1, H * 0.36, 66, 84), arm(-1, H * 0.28, 54, 56)], 0.8); },
  snowy: (g, r, L, W, H) => KINDS.zigzag(g, r, L, W, H, ["#4fb8d8", "#ffffff"]),
};
const COL = {   // four greens (or what the season makes of them), then two petals
  summer: [["#3fc35a", "#a6ee4a", "#168f6c"], ["#18b8a6", "#8ff0d0", "#ffe14a"], ["#7ad83a", "#35b04e", "#b8f05a"], ["#149a7a", "#4fd0a0"], ["#5a6fe0", "#9ab0ff"], ["", "", "", "#ff5fa2", "#ffffff"], ["", "", "", "#ff5a4a", "#ffc53d"]],
  fall: [["#ff8a2a", "#ffd23a", "#e0452a"], ["#ff5f6a", "#ffb0a0", "#ffe14a"], ["#ffb82a", "#ff7a3a", "#ffe05a"], ["#149a7a", "#4fd0a0"], ["#a04fc0", "#ffb03a"], ["", "", "", "#ff8a2a", "#fff0c0"], ["", "", "", "#c03aa0", "#ffc53d"]],
};
export const STICKERS = ["swirl", "dotty", "puffs", "zigzag", "zigzag2", "daisy", "tulip", "twist", "snowy"], CELL = Object.freeze({ w: 340, h: 512, across: 6, sheet: [2048, 1024] });
/* which sticker stands for a tree of the lap ({ kind, tint, snow }) */
export const stickerOf = (t) => { const q = (t.tint * 91.7) % 1; if (t.snow) return t.kind === "maple" ? 7 : 8; if (q > 0.93) return 5; if (q > 0.88) return 6; return t.kind === "maple" ? Math.floor(((t.tint * 7.7) % 1) * 3) : 3 + Math.floor(((t.tint * 5.3) % 1) * 1.4); };
export function paintStickers(g, L) {
  const C = COL[L.season] ?? COL.summer;
  STICKERS.forEach((k, i) => { const x = (i % CELL.across) * CELL.w, y = Math.floor(i / CELL.across) * CELL.h; g.save(); g.beginPath(); g.rect(x, y, CELL.w, CELL.h); g.clip(); g.translate(x, y); KINDS[k.replace("2", "")](g, stream(40 + i), L, CELL.w, CELL.h, C[i] ?? C[0]); g.restore(); });
}
/* THE CLOUDS: torn paper, round the horizon four times */
export function paintClouds(g, W, H, L) {
  const r = stream(77);
  for (let i = 0; i < 9; i++) { const x = ((i + 0.5) / 9) * W + (r() - 0.5) * 90, y = H * (0.16 + ((i * 0.37) % 1) * 0.58), s = 0.7 + r() * 0.75, n = 3 + Math.floor(r() * 2), B = Array.from({ length: n }, (_, j) => ring(r, (j - (n - 1) / 2) * 62 * s, -Math.sin(((j + 0.5) / n) * Math.PI) * 34 * s, (38 + r() * 24) * s, (34 + r() * 20) * s, 8));
    for (const dx of [-W, 0, W]) { g.save(); g.translate(x + dx, y); g.lineJoin = "round"; for (const [w, c] of [[30, L.ink], [19, L.paper], [1, i % 3 === 1 ? L.cloud[1] : L.cloud[0]]]) { g.fillStyle = g.strokeStyle = c; g.lineWidth = w; for (const P of B) { round(g, P); g.fill(); g.stroke(); } } spiral(g, 0, -8 * s, 26 * s, i % 3 === 1 ? L.cloud[0] : L.cloud[1], 9 * s, 1.7, i % 2 ? 1 : -1); g.restore(); } }
}
/* CRAYON: strokes every way over each other, mid grey where it changes nothing */
export function paintCrayon(g, N) {
  const r = stream(9); g.fillStyle = "#808080"; g.fillRect(0, 0, N, N); g.lineCap = "round";
  for (let i = 0; i < 520; i++) { const x = r() * N, y = r() * N, l = 40 + r() * 90, a = 0.5 + (r() - 0.5) * 0.7, v = Math.round(128 + (r() - 0.5) * 120); g.strokeStyle = `rgba(${v},${v},${v},0.35)`; g.lineWidth = 3 + r() * 7; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.5 + 8, y + dy + Math.sin(a) * l * 0.5 - 8, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke(); } }
}
/* DOODLES on the land: swirls, flowers and crosses in chalk, seen from above */
export function paintDoodles(g, N, L) {
  const r = stream(31), C = L.season === "winter" ? ["#9ec4ff", "#ffb0d8", "#c8b0ff"] : ["#ffffff", "#ff7fb4", "#ffe14a", "#3fbf62"];
  for (let i = 0; i < 30; i++) { const x = 70 + r() * (N - 140), y = 70 + r() * (N - 140), c = C[i % C.length], s = 20 + r() * 26; if (i % 3 === 0) spiral(g, x, y, s * 1.3, c, 8, 2.2, i % 2 ? 1 : -1); else if (i % 3 === 1) { g.fillStyle = c; for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; g.beginPath(); g.arc(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.36, 0, TAU); g.fill(); } g.fillStyle = L.ink; g.beginPath(); g.arc(x, y, s * 0.26, 0, TAU); g.fill(); } else for (const a of [0.3, 1.9]) line(g, [[x - Math.cos(a) * s * 0.7, y - Math.sin(a) * s * 0.7], [x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7]], c, 9); }
}
