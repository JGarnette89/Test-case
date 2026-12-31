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
  "'": "00100 00100 01000 00000 00000 00000 00000", "’": "00100 00100 01000 00000 00000 00000 00000",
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
   cell is a whole number of the screen's pixels, so a stamp lands exactly where its squares would; anywhere else, and in the checks (no document), the squares are drawn. */
const painted = (chars, m, colour, glow, q) => {   // `m`: a cell, in the screen's pixels; `q`: half a cell of room all round, for the glow
  const c = document.createElement("canvas"); c.width = Math.ceil(((chars.length * (GLYPH_W + GAP)) - GAP) * m) + 2 * q; c.height = Math.ceil(GLYPH_H * m) + 2 * q;
  const g = c.getContext("2d");
  for (const pass of glow ? [glow, colour] : [colour]) { const grow = pass === glow && glow ? m : 0; g.fillStyle = pass; chars.forEach((ch, i) => { for (const [x, y] of glyphOf(ch)) g.fillRect(q + (i * (GLYPH_W + GAP) + x) * m - grow / 2, q + y * m - grow / 2, m + grow, m + grow); }); }
  return c;
};
/* Each way of drawing (size, colours, the screen's scale) has its own letters, and its own WORDS: a word drawn the same WORD_AFTER times is painted whole and stamped in one go, at any size of cell, the ones that are no whole
   number of the screen's pixels with it (a road sign's card fitted to its room was hundreds of squares a picture; Jay, 29 December: "Improve performance where you can"). The score, which changes with every picture, stays letters. */
const WAYS = new Map(), WORD_AFTER = 6, MOST = 400; let kept = 0;
const wayOf = (px, colour, glow, k) => { const key = `${px}|${colour}|${glow}|${k}`; let w = WAYS.get(key); if (!w) WAYS.set(key, (w = { letters: new Map(), words: new Map() })); return w; };
const keep = (map, key, c) => { if (++kept > MOST) { WAYS.clear(); kept = 0; } else map.set(key, c); return c; };
/* The canvas's own scale where it is a whole number and its corner on a whole pixel; else 0. */
const scaleFor = (ctx) => {
  if (typeof document === "undefined" || typeof ctx.getTransform !== "function" || typeof ctx.drawImage !== "function") return 0;
  const T = ctx.getTransform(), k = T?.a;
  return k >= 1 && T.d === k && !T.b && !T.c && Number.isInteger(k) && Number.isInteger(T.e) && Number.isInteger(T.f) ? k : 0;
};

/* Draw `text` with its top at y; `align` "left", "center" or "right" about x; `px` px a cell (a whole number keeps the cells square on the screen). `glow`, a colour: each lit cell drawn
   first one cell bigger all round in it, the way the mock-up's score glows, in one hard step. Answers the width drawn. */
export function drawPixelText(ctx, text, x, y, { px = 2, colour = "#ffffff", align = "left", glow = null } = {}) {
  text = String(text);
  const w = pixelWidth(text, px);
  let x0 = Math.round(align === "center" ? x - w / 2 : align === "right" ? x - w : x);
  const y0 = Math.round(y), k = scaleFor(ctx);
  if (k) {
    const m = px * k, Q = Math.ceil(m / 2), q = Q / k, way = wayOf(px, colour, glow, k), W = ctx.globalAlpha === 1 && text ? way.words.get(text) ?? 0 : null;
    if (W != null) {
      if (typeof W !== "number") { ctx.drawImage(W, x0 - q, y0 - q, W.width / k, W.height / k); return w; }
      if (W >= WORD_AFTER) { const c = keep(way.words, text, painted([...text], m, colour, glow, Q)); ctx.drawImage(c, x0 - q, y0 - q, c.width / k, c.height / k); return w; }
      if (way.words.size > MOST) way.words.clear();   // figures that never came again
      way.words.set(text, W + 1);
    }
    if (Number.isInteger(m)) {
      let i = 0;
      for (const ch of text) { if (ch !== " ") { const c = way.letters.get(ch) ?? keep(way.letters, ch, painted([ch], m, colour, glow, Q)); ctx.drawImage(c, x0 + i * (GLYPH_W + GAP) * px - q, y0 - q, c.width / k, c.height / k); } i++; }
      return w;
    }
  }
  const s = [...text];
  for (const pass of glow ? [glow, colour] : [colour]) {
    ctx.fillStyle = pass;
    const grow = pass === glow && glow ? px : 0;
    s.forEach((ch, i) => { const gx = x0 + i * (GLYPH_W + GAP) * px; for (const [cx, cy] of glyphOf(ch)) ctx.fillRect(gx + cx * px - grow / 2, y0 + cy * px - grow / 2, px + grow, px + grow); });
  }
  return w;
}
