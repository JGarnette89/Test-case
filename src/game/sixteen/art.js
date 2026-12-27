/* =====================================================================
   THE 16-BIT LOOK's DRAWINGS: the trees and the road signs, painted in code, a pixel at a time, once at each size they are met at (Jay, 26 December 2026, of the look as it first was beside Night Raster: "Could you tell which is
   which just by looking?"; and of pictures of a bolder one: "All three changes"). The vehicles' are not painted: photo.js photographs them from their own models.
   Pure: no GPU and no document, so a check paints them in Node. A picture is { w, h, px (a Uint32Array, ABGR, 0 where clear, its first row the lowest), ax, ay (its anchor, px from its left and its foot) }.
   Every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import { stream } from "../nightraster/backdrop.js";
import { grade } from "./palette.js";
import { GLYPHS, pixelWidth } from "../nightraster/pixelfont.js";

const pack = (h) => (0xff000000 | (parseInt(h.slice(5, 7), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(1, 3), 16)) >>> 0;
function sheet(w, h) {
  const px = new Uint32Array(w * h);
  const row = (y, x0, x1, c) => { y = Math.round(y); if (y < 0 || y >= h) return; x0 = Math.max(0, Math.round(x0)); x1 = Math.min(w - 1, Math.round(x1)); if (x1 >= x0) px.fill(c, y * w + x0, y * w + x1 + 1); };
  const disc = (x, y, r, c, from = -r) => { for (let j = Math.ceil(from); j <= r; j++) { const q = Math.sqrt(Math.max(0, r * r - j * j)); row(y + j, x - q, x + q, c); } };
  /* a line round whatever is painted, on the clear pixels beside it */
  const ink = (c) => { const o = px.slice(), on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && o[y * w + x]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!o[y * w + x] && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) px[y * w + x] = c; };
  return { w, h, px, row, disc, ink };
}

/* ---- the trees ---- */
/* The colours of a maple's and a spruce's five variants, by season: [top, light, middle, dark, ink]. */
const SPRUCE = [["#7ee0a0", "#38b078", "#148060", "#0c5450", "#082c34"], ["#98e48c", "#44b45c", "#1c8848", "#105c44", "#0a3430"]], SNOWY = [["#ffffff", "#d8e8fc", "#4c9080", "#1c5c5c", "#103440"], ["#ffffff", "#c8dcf8", "#3c8478", "#185454", "#103440"]];
const LEAVES = {
  spring: [["#e4fc90", "#a8e858", "#60c040", "#2c8440", "#144034"], ["#fce0ec", "#f8b0d0", "#d87cac", "#94508c", "#48285c"], ["#d4f87c", "#90dc4c", "#4cb03c", "#207840", "#103c30"]],
  summer: [["#d8f86a", "#8ede3a", "#46b02c", "#1c7434", "#0c3a2c"], ["#c0f05c", "#6cc838", "#30983a", "#14603c", "#0a322c"], ["#e8fc84", "#a4e044", "#5cb42c", "#287c34", "#103c2c"]],
  fall: [["#ffe070", "#fcac30", "#e4701c", "#a03c20", "#4c1c20"], ["#ffb060", "#f0602c", "#c03028", "#7c1c30", "#401428"], ["#fff080", "#f4cc3c", "#cc9424", "#886024", "#443020"]],
  winter: [["#ffffff", "#d8e8fc", "#8c7c80", "#584c5c", "#302838"], ["#ffffff", "#d0e0f8", "#94847c", "#605058", "#302838"], ["#ffffff", "#e0ecfc", "#847478", "#504458", "#302838"]],
};
const BARK = ["#8a5a34", "#5a3828"];
export const TREE = { tall: 150, shrink: 0.9, steps: 44 };   // px the largest is painted at (nearer, it is that one blown up); each size as a share of the last; how many
export const treeSize = (k) => Math.max(2, Math.round(TREE.tall * TREE.shrink ** k));
/* The kinds drawn, by the number a tree is given (sprites.js): maples of three colours, spruces of two, and the same under snow on a road that has it whatever the season. */
export const TREE_KINDS = [["maple", 0], ["maple", 1], ["maple", 2], ["spruce", 0], ["spruce", 1], ["bare", 0], ["snowy", 0]];
export const treeKind = (t) => (t.snow ? (t.kind === "maple" ? 5 : 6) : t.kind === "maple" ? Math.floor(((t.tint * 7.7) % 1) * 3) : 3 + Math.floor(((t.tint * 5.3) % 1) * 2));

export function paintTree(kind, h, season, key) {
  let [what, v] = TREE_KINDS[kind];
  if (season === "winter") { if (what === "maple") what = "bare"; else if (what === "spruce") what = "snowy"; }
  const spruce = what === "spruce" || what === "snowy", pal = (spruce ? (what === "snowy" ? SNOWY : SPRUCE)[v % 2] : LEAVES[what === "bare" ? "winter" : season in LEAVES ? season : "summer"][v]).map((c) => pack(grade(c, key))), [top, light, mid, dark, line] = pal, [bark, barkDark] = BARK.map((c) => pack(grade(c, key)));
  const r = stream(kind * 97 + 11), w = Math.max(3, Math.round(h * (spruce ? 0.58 : 0.92))) | 1, S = sheet(w + 2, h + 2), m = (w - 1) / 2 + 1;
  const tw = Math.max(1, Math.round(h * 0.07)), foot = Math.round(h * (spruce ? 0.14 : 0.42)); for (let y = 1; y <= foot; y++) { S.row(y, m - tw / 2 + 0.5, m + tw / 2 - 0.5, barkDark); if (tw > 1) S.row(y, m - tw / 2 + 0.5, m - 0.5, bark); }
  if (what === "bare") {   // limbs, with snow along them
    const limb = (x, y, a, len, thick, deep) => { for (let q = 0; q < len; q++) { const X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q; S.row(Y, X - thick / 2, X + thick / 2, q < len * 0.6 ? mid : dark); if (h > 14 && q % 2 === 0) S.row(Y + thick / 2 + 0.6, X, X, light); } if (deep > 0) for (const s of [-1, 1]) limb(x + Math.cos(a) * len * 0.72, y + Math.sin(a) * len * 0.72, a + s * (0.5 + r() * 0.3), len * 0.58, Math.max(1, thick * 0.6), deep - 1); };
    const t = Math.max(1, h * 0.03); for (let i = 0; i < 5; i++) limb(m, h * (0.3 + i * 0.07), Math.PI / 2 + (i - 2) * 0.42 + (r() - 0.5) * 0.2, h * (0.44 - Math.abs(i - 2) * 0.05), t, h > 40 ? 3 : h > 12 ? 2 : 1);
  } else if (!spruce) {   // round heaps of leaves, lit from the upper left
    const puffs = []; for (const [fy, fw, n] of [[0.4, 0.7, 5], [0.56, 0.86, 5], [0.71, 0.68, 4], [0.83, 0.38, 2]]) for (let i = 0; i < n; i++) puffs.push([m + ((i + 0.5) / n - 0.5) * w * fw + (r() - 0.5) * w * 0.06, h * fy + (r() - 0.5) * h * 0.05, h * (0.13 + r() * 0.035)]);
    for (const [x, y, R] of puffs) S.disc(x, y, R, dark);
    for (const [x, y, R] of puffs) S.disc(x - R * 0.08, y + R * 0.2, R * 0.82, mid);
    if (h > 9) for (const [x, y, R] of puffs) S.disc(x - R * 0.24, y + R * 0.4, R * 0.56, light, -R * 0.25);
    if (h > 24) for (const [x, y, R] of puffs) S.disc(x - R * 0.36, y + R * 0.66, R * 0.24, top, 0);
    if (h > 40) for (const [x, y, R] of puffs) for (let k = 0; k < R * 1.1; k++) { const a = 3.5 + r() * 2.6, q = R * (0.35 + 0.5 * r()); S.row(y + Math.sin(a) * q, x + Math.cos(a) * q, x + Math.cos(a) * q + 1, r() < 0.7 ? dark : mid); }   // the leaves' own marks in the shade
  } else {   // tiers of boughs
    const n = h > 26 ? 6 : h > 12 ? 4 : 3, y0 = h * 0.1;
    for (let t = 0; t < n; t++) {
      const a = y0 + ((h - y0) * t) / (n + 0.35), b = Math.min(h, a + ((h - y0) / n) * 1.55), wide = (w / 2) * (1 - (t / n) * 0.82);
      for (let y = Math.floor(a) + 1; y < b + 1; y++) {
        const f = Math.max(0, Math.min(1, (b + 1 - y) / (b - a))), hw = wide * f ** 0.85 + (y % 2 ? 0 : h * 0.02);
        if (f > 0.86) S.row(y, m - hw, m + hw, dark); else { S.row(y, m - hw, m + hw, mid); S.row(y, m + hw * 0.35, m + hw, dark); if (f < (what === "snowy" ? 0.55 : 0.7)) S.row(y, m - hw, m - hw * 0.25, light); if (what === "snowy" && f < 0.34) S.row(y, m - hw * 0.7, m + hw * 0.5, top); }
        if (h > 22 && f < 0.6 && f > 0.25) S.row(y, m - hw * 0.62, m - hw * 0.62, top);
      }
    }
  }
  if (h > 7) S.ink(line);
  return { w: S.w, h: S.h, px: S.px, ax: m, ay: 1 };
}

/* ---- the road signs ---- */
/* A LETTER 3 by 5 for the small lines, where the look's own (nightraster/pixelfont.js) is too wide: five rows of three bits, top first. */
const SMALL = { A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "75555", O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557", V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247", 0: "75557", 1: "26227", 2: "61247", 3: "61216", 4: "55711", 5: "74616", 6: "34757", 7: "71222", 8: "75757", 9: "75716", "\u00d7": "05250", ".": "00002", "+": "02720", "-": "00700", ":": "02020", ",": "00024", "'": "22000", "/": "11244" };
export const smallWide = (t) => t.length * 4 - 1, bigWide = (t) => pixelWidth(t, 1);
function letters(S, x, yTop, text, c, large) {
  for (const ch of text) {
    if (large) { for (const [i, j] of GLYPHS[ch] ?? []) S.row(yTop - j, x + i, x + i, c); x += 6; }
    else { const g = SMALL[ch]; if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (+g[j] & (4 >> i)) S.row(yTop - j, x + i, x + i, c); x += 4; }
  }
}
export const SIGN_SIZES = 4;
/* A sign at one of SIGN_SIZES sizes, the nearest first: every word; what it pays and which lanes; what it pays; a green board. `sign` = { lines: what it says, pay (null: a plain board of the road's), kind }. */
export function paintSign(sign, size, key) {
  const lit = (c) => pack(c), green = lit("#0b7a44"), deep = lit("#085a38"), white = lit("#ffffff"), amber = lit("#ffd23c"), line = pack("#101028");   // lit by itself, at any hour
  const { pay } = sign, lines = sign.lines.map((q) => String(q).toUpperCase()), words = (lines[1] ?? "").split(" "), P = pay != null ? `\u00d7${pay}` : "", head = pay != null ? lines[0].replace(" LANES", "") : "";
  void key;
  const make = (w, h) => { const S = sheet(w + 2, h + 2); for (let y = 1; y <= h; y++) S.row(y, 1, w, white); for (let y = 2; y < h; y++) S.row(y, 2, w - 1, y < h * 0.28 ? deep : green); S.ink(line); return S; }, done = (S) => ({ w: S.w, h: S.h, px: S.px, ax: Math.round(S.w / 2), ay: 1 });
  if (pay != null) {
    if (size === 0) { const w = Math.max(6 + smallWide(head) + 4 + bigWide(P), 8 + Math.max(...words.map(bigWide))), S = make(w, 14 + words.length * 9), t = S.h - 5; letters(S, 4, t - 1, head, white, false); letters(S, w - 1 - bigWide(P), t, P, amber, true); words.forEach((q, i) => letters(S, 4, t - 11 - i * 9, q, white, true)); return done(S); }
    if (size === 1) { const w = Math.max(bigWide(P), smallWide(head)) + 8, S = make(w, 21), t = S.h - 5; letters(S, Math.round((S.w - bigWide(P)) / 2), t, P, amber, true); letters(S, Math.round((S.w - smallWide(head)) / 2), t - 9, head, white, false); return done(S); }
    if (size === 2) { const S = make(smallWide(P) + 6, 11); letters(S, 4, S.h - 4, P, amber, false); return done(S); }
    const S = make(12, 7); S.row(5, 4, 9, amber); S.row(4, 4, 9, amber); return done(S);
  }
  const wide = Math.max(...lines.map(smallWide));
  if (size === 0) { const S = make(wide + 8, 6 + lines.length * 7), t = S.h - 5; lines.forEach((q, i) => letters(S, i === lines.length - 1 && lines.length > 1 && /M$/.test(q) ? S.w - 4 - smallWide(q) : 4, t - i * 7, q, white, false)); return done(S); }
  const [w, h] = [[34, 13], [22, 9], [11, 5]][size - 1], S = make(w, h); if (size < 3) for (let i = 0; i < 3 - size; i++) S.row(h - 3 - i * 4, 5, w - 4 - i * 6, white); return done(S);
}
