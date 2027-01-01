/* =====================================================================
   THE TEXTURES, painted once in code (no image files: Jay approved the library, not assets; WORK-game-slice16). With no document to paint on (a check in
   Node, a server render) every function answers null and the material keeps its flat colour, so the scene graph builds the same either way.
   ===================================================================== */
import * as THREE from "three";
import { drawFace } from "../../iso/gamelook.js";

const canvasOf = (w, h) => (typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : null);
/* A seeded stream, so a texture is the same on every device [instrument]. */
const stream = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function make(w, h, paint, { repeat = true, seed = 1, colour = true } = {}) {
  const c = canvasOf(w, h);
  if (!c) return null;
  paint(c.getContext("2d"), w, h, stream(seed));
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function speckle(g, w, h, r, n, lo, hi, a) {
  for (let i = 0; i < n; i++) { const v = (lo + r() * (hi - lo)) | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 1.4, 1 + r() * 1.4); }
}

/* Each is tiled by world metres (the geometry's own uv is x and y over a tile's side). */
export const asphalt = () => make(512, 512, (g, w, h, r) => {
  g.fillStyle = "#3c3f45"; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 14000, 30, 95, 0.55);
  g.strokeStyle = "rgba(15,15,18,0.4)"; g.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 9; q++) { x += (r() - 0.5) * 44; y += (r() - 0.5) * 44; g.lineTo(x, y); } g.stroke(); }
}, { seed: 11 });
export const concrete = () => make(256, 256, (g, w, h, r) => {
  g.fillStyle = "#b8b4ab"; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 3500, 120, 200, 0.35);
  g.fillStyle = "rgba(60,58,54,0.55)"; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(0, h / 2, w, 1); g.fillRect(w / 2, 0, 1, h);
}, { seed: 12 });
export const grass = () => make(256, 256, (g, w, h, r) => {
  g.fillStyle = "#56743a"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const s = 0.75 + r() * 0.45; g.fillStyle = `rgba(${(70 * s) | 0},${(110 * s) | 0},${(48 * s) | 0},0.5)`; g.fillRect(r() * w, r() * h, 1.5, 1.5 + r() * 2.5); }
}, { seed: 13 });
/* A facade: a grid of windows, some lit; one cell is 3 m by 3.2 m. The emissive map is the lit ones only. */
export function facade(seed) {
  const lit = canvasOf(128, 128);
  if (!lit) return { map: null, emissive: null };
  const r = stream(seed), a = lit.getContext("2d"), e = canvasOf(128, 128), b = e.getContext("2d");
  a.fillStyle = "#8d8a84"; a.fillRect(0, 0, 128, 128); b.fillStyle = "#000"; b.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const on = r() < 0.55, X = 14 + x * 64, Y = 16 + y * 64;
    a.fillStyle = on ? "#ffe2a8" : "#2a3341"; a.fillRect(X, Y, 36, 36);
    if (on) { b.fillStyle = "#ffb860"; b.fillRect(X, Y, 36, 36); }
  }
  const t1 = new THREE.CanvasTexture(lit), t2 = new THREE.CanvasTexture(e);
  t1.colorSpace = THREE.SRGBColorSpace; t2.colorSpace = THREE.SRGBColorSpace;
  for (const t of [t1, t2]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { map: t1, emissive: t2 };
}
/* The pool of light under a lamp and the soft shadow blob [a map symbol]. */
export const glow = () => make(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, { repeat: false });
/* A lamp seen lit: solid to half way out, then gone; for one that must show against a pale sky, where an added glow is lost. */
export const bulb = () => make(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.55, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, { repeat: false });

/* THE HORN'S ANSWER (slice 35, hornCue.js): a white disc with a black "!" for a driver who has noticed, an amber disc with a black arrow pointing to the right of the screen for one who is moving over (the sprite's own rotation turns it to the left). */
const CUE = new Map();
function cue(key, paint) {
  if (CUE.has(key)) return CUE.get(key);
  const t = make(128, 128, (g, w) => { g.lineWidth = 8; g.strokeStyle = "#111114"; paint(g, w, w / 2 - 6); }, { repeat: false });
  CUE.set(key, t);
  return t;
}
export const cueBadge = () => cue("badge", (g, w, R) => {
  g.fillStyle = "#ffffff"; g.beginPath(); g.arc(w / 2, w / 2, R, 0, 2 * Math.PI); g.fill(); g.stroke();
  g.fillStyle = "#111114"; g.font = "800 92px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("!", w / 2, w / 2 + 6);
});
export const cueArrow = () => cue("arrow", (g, w, R) => {
  g.fillStyle = "#ffb020"; g.beginPath(); g.arc(w / 2, w / 2, R, 0, 2 * Math.PI); g.fill(); g.stroke();
  g.fillStyle = "#111114"; g.beginPath(); g.moveTo(w / 2 + 40, w / 2); g.lineTo(w / 2 - 4, w / 2 - 34); g.lineTo(w / 2 - 4, w / 2 - 13); g.lineTo(w / 2 - 38, w / 2 - 13); g.lineTo(w / 2 - 38, w / 2 + 13); g.lineTo(w / 2 - 4, w / 2 + 13); g.lineTo(w / 2 - 4, w / 2 + 34); g.closePath(); g.fill();
});

/* A sign's face: the game look's own drawFace (iso/gamelook.js) on a canvas, so a face reads exactly as it does in 2D. Cached per kind and variant. */
const FACES = new Map();
export const FACE_S = 200, FACE_W = 256, FACE_H = 330;
export function faceTexture(kind, o = {}) {
  const key = `${kind}|${o.allWay ? 1 : 0}|${o.kmh ?? ""}`;
  if (FACES.has(key)) return FACES.get(key);
  const t = make(FACE_W, FACE_H, (g) => drawFace(g, kind, FACE_W / 2, 6, FACE_S, o), { repeat: false });
  FACES.set(key, t);
  return t;
}

/* A SIDE ROAD'S BIG SIGN (game/sideroads.js bigSigns): a green board, white words, what it pays in amber; null with no document, and the board keeps a flat green. */
export const BIG_SIGN = Object.freeze({ w: 768, h: 384 });
export function bigSign(lines, pay) {
  return make(BIG_SIGN.w, BIG_SIGN.h, (g, w, h) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); g.fillStyle = "#0b6b3a"; g.fillRect(10, 10, w - 20, h - 20);
    g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = "#ffffff";
    g.font = "bold 92px sans-serif"; const pw = pay == null ? 0 : g.measureText?.(`\u00d7${pay}`)?.width ?? 0;   // what it pays keeps its own room
    g.font = "bold 62px sans-serif"; g.fillText(lines[0], 40, 74, w - 104 - pw);
    g.font = "bold 88px sans-serif"; g.fillText(lines[1], 40, 186, w - 80);
    g.font = "bold 46px sans-serif"; g.fillText(lines[2], 40, 306, w - 80);
    if (pay == null) return; g.textAlign = "right"; g.fillStyle = "#ffcf3f"; g.font = "bold 92px sans-serif"; g.fillText(`\u00d7${pay}`, w - 40, 76);
  }, { repeat: false });
}

/* A WORK ZONE'S SIGN (game/sections.js ZONES): an orange diamond with black words, `lines` of them, centred; null with no document (a check in Node), and the board keeps a flat orange. */
export const WORK_SIGN = 256;
export function workSign(lines) {
  return make(WORK_SIGN, WORK_SIGN, (g, w, h) => {
    g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4);
    const s = w / Math.SQRT2 - 6;
    g.fillStyle = "#111"; g.fillRect(-s / 2 - 3, -s / 2 - 3, s + 6, s + 6);
    g.fillStyle = "#ff7a12"; g.fillRect(-s / 2 + 4, -s / 2 + 4, s - 8, s - 8);
    g.restore();
    g.fillStyle = "#111"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "bold 34px sans-serif";
    lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 38));
  }, { repeat: false });
}

/* A HIGHWAY'S BOARD (three/places.js): white words on Ontario's green (the express lanes' and the towns'), or its blue (the collectors'), a white line round it; `kind` "chevron" is a bend's yellow one, its arrow pointing the way the road turns. `ratio` its width over its height. */
export function roadBoard(lines, ratio = 3, kind = "green") {
  const H = kind === "chevron" ? 128 : lines.length > 2 ? 226 : 160, W = Math.round(H * ratio);
  return make(W, H, (g, w, h) => {
    if (kind === "chevron") {
      const s = lines[0] === "<" ? -1 : 1, x = w / 2 + s * w * 0.3, b = w / 2 - s * w * 0.12, e = w / 2 - s * w * 0.42;
      g.fillStyle = "#ffd200"; g.fillRect(0, 0, w, h); g.fillStyle = "#111"; g.beginPath(); g.moveTo(b, h * 0.06); g.lineTo(x, h / 2); g.lineTo(b, h * 0.94); g.lineTo(e, h * 0.94); g.lineTo(x - s * w * 0.3, h / 2); g.lineTo(e, h * 0.06); g.closePath(); g.fill();
      return;
    }
    g.fillStyle = kind === "blue" ? "#1d4f91" : "#0b6b3a"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#fff"; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#fff"; g.textBaseline = "middle"; g.textAlign = "center";
    lines.forEach((t, i) => { let px = lines.length > 1 && i === 0 && /401/.test(t) ? 40 : 54; do { g.font = `bold ${px}px 'Helvetica Neue', Arial, sans-serif`; px -= 2; } while (px > 16 && (g.measureText?.(t)?.width ?? 0) > w - 48); g.fillText(t, w / 2, (h * (i + 1)) / (lines.length + 1) + (i - (lines.length - 1) / 2) * 14); });
  }, { repeat: false });
}
