/* =====================================================================
   NIGHT RASTER's HUD TYPE: a 5 by 7 pixel font drawn in code with fillRect, so the HUD's words are hard pixels like the picture under them and no font file is loaded (the repo holds
   no model or image files, and a web font would need the network). Upper case, digits and the few signs the HUD uses; a lower-case letter is drawn as its capital; anything else as a gap.
   Pure but for the 2D context it is handed, so a check counts its pixels in Node.
   ===================================================================== */
const ROWS = {
  "0": "01110 10001 10011 10101 11001 10001 01110", "1": "00100 01100 00100 00100 00100 00100 01110", "2": "01110 10001 00001 00110 01000 10000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110", "4": "00010 00110 01010 10010 11111 00010 00010", "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110", "7": "11111 00001 00010 00100 01000 01000 01000", "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110", C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11100 10010 10001 10001 10001 10010 11100", E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001", I: "01110 00100 00100 00100 00100 00100 01110",
  J: "00111 00010 00010 00010 00010 10010 01100", K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 10001 11001 10101 10011 10001 10001", O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000", Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100", W: "10001 10001 10001 10101 10101 10101 01010", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  ".": "00000 00000 00000 00000 00000 01100 01100", ",": "00000 00000 00000 00000 01100 00100 01000", ":": "00000 01100 01100 00000 01100 01100 00000",
  "-": "00000 00000 00000 11111 00000 00000 00000", "/": "00001 00010 00010 00100 01000 01000 10000", "!": "00100 00100 00100 00100 00100 00000 00100",
  "×": "00000 10001 01010 00100 01010 10001 00000", "+": "00000 00100 00100 11111 00100 00100 00000", "%": "11001 11010 00010 00100 01000 01011 10011",
  "◀": "00010 00110 01110 11110 01110 00110 00010", "▶": "01000 01100 01110 01111 01110 01100 01000", "·": "00000 00000 00000 01100 01100 00000 00000",
  " ": "00000 00000 00000 00000 00000 00000 00000",
};
/* Each glyph as its lit cells [col, row]. */
export const GLYPHS = Object.freeze(Object.fromEntries(Object.entries(ROWS).map(([ch, s]) => {
  const cells = [];
  s.split(" ").forEach((row, y) => [...row].forEach((b, x) => { if (b === "1") cells.push([x, y]); }));
  return [ch, Object.freeze(cells)];
})));
export const GLYPH_W = 5, GLYPH_H = 7, GAP = 1;

const glyphOf = (ch) => GLYPHS[ch] ?? GLYPHS[ch.toUpperCase()] ?? GLYPHS[" "];
/* The width in CSS px of `text` at `px` px a cell. */
export const pixelWidth = (text, px = 2) => { const n = [...String(text)].length; return n ? (n * (GLYPH_W + GAP) - GAP) * px : 0; };

/* A GLYPH AS A PICTURE (phone speed): the HUD's words are some thousand little squares a frame, and most are the same letters again, so each letter is painted once, at the screen's own pixels, and stamped after that. Only where a
   cell is a whole number of the screen's pixels, so a stamp lands exactly where its squares would; anywhere else, and in the checks (no document), null, and the squares are drawn. */
const STAMPS = new Map();
function stampOf(ch, px, colour, glow, k) {
  const key = `${ch}|${px}|${colour}|${glow}|${k}`;
  let s = STAMPS.get(key);
  if (!s) {
    const c = document.createElement("canvas"), m = px * k, q = Math.ceil(m / 2);   // q: half a cell of room all round, for the glow
    c.width = GLYPH_W * m + 2 * q; c.height = GLYPH_H * m + 2 * q;
    const g = c.getContext("2d");
    for (const pass of glow ? [glow, colour] : [colour]) { const grow = pass === glow && glow ? m : 0; g.fillStyle = pass; for (const [x, y] of glyphOf(ch)) g.fillRect(q + x * m - grow / 2, q + y * m - grow / 2, m + grow, m + grow); }
    if (STAMPS.size > 600) STAMPS.clear();
    STAMPS.set(key, s = c);
  }
  return s;
}
const scaleFor = (ctx, px) => {
  if (typeof document === "undefined" || typeof ctx.getTransform !== "function" || typeof ctx.drawImage !== "function") return 0;
  const T = ctx.getTransform(), k = T?.a;
  return k >= 1 && T.d === k && !T.b && !T.c && [k, T.e, T.f, px * k].every(Number.isInteger) ? k : 0;
};

/* Draw `text` with its top at y; `align` "left", "center" or "right" about x; `px` px a cell (a whole number keeps the cells square on the screen). `glow`, a colour: each lit cell drawn
   first one cell bigger all round in it, the way the mock-up's score glows, in one hard step. Answers the width drawn. */
export function drawPixelText(ctx, text, x, y, { px = 2, colour = "#ffffff", align = "left", glow = null } = {}) {
  const s = [...String(text)], w = pixelWidth(text, px);
  let x0 = Math.round(align === "center" ? x - w / 2 : align === "right" ? x - w : x);
  const y0 = Math.round(y), k = scaleFor(ctx, px);
  if (k) {
    const q = Math.ceil((px * k) / 2) / k;
    s.forEach((ch, i) => { if (ch === " ") return; const c = stampOf(ch, px, colour, glow, k); ctx.drawImage(c, x0 + i * (GLYPH_W + GAP) * px - q, y0 - q, c.width / k, c.height / k); });
    return w;
  }
  for (const pass of glow ? [glow, colour] : [colour]) {
    ctx.fillStyle = pass;
    const grow = pass === glow && glow ? px : 0;
    s.forEach((ch, i) => { const gx = x0 + i * (GLYPH_W + GAP) * px; for (const [cx, cy] of glyphOf(ch)) ctx.fillRect(gx + cx * px - grow / 2, y0 + cy * px - grow / 2, px + grow, px + grow); });
  }
  return w;
}
