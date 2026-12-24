/* =====================================================================
   THE STATS (Jay, 24 December: "Give me a show stats option in the menu, so I can give real feedback on performance"): how smoothly the game runs on this device, in two short lines while driving and in full on the pause
   screen and the end card, where they can be read out or copied. Off until the player turns it on, on the car screen or the pause screen, and remembered (STATS_KEY).

     FPS       pictures drawn in the last second [Jay's phone is what it is for: 60 is as smooth as most screens go]
     LOW       the worst full second of this run
     hitches   pictures that took longer than HITCH_MS, the ones that are felt as a stutter, and the longest
     game work what the game's own code took of each picture's time. Slow with little of it: the graphics chip is what is slow

   IT MUST NOT COST WHAT IT MEASURES: a few sums a picture, the words made again once a second, two short lines of text drawn. No React state from the frame loop, nothing stored. Pure but for the two that draw.
   The first SETTLE_MS of a run are left out of LOW and of the hitches: the shaders of the run are being made then.
   ===================================================================== */
import { sideways } from "./layout.js";
import { drawPixelText } from "./nightraster/pixelfont.js";
import { NR } from "./nightraster/palette.js";
import { ghostRect } from "./runghost.js";

export const STATS_KEY = "yourturn.stats";
export const HITCH_MS = 50, SETTLE_MS = 1500;   // [invented]: three pictures of a 60 a second screen missed in a row
export const GOOD = 50, POOR = 30;              // fps from which it reads green, and under which red [invented]

export const newStats = () => ({ all: { n: 0, ms: 0, work: 0 }, sec: { n: 0, ms: 0, work: 0 }, fps: null, low: null, work: null, hitches: 0, longest: 0, lines: null });
/* One picture: `ms` since the one before, `work` ms of the game's own. */
export function noteFrame(st, ms, work = 0) {
  if (!(ms > 0)) return st;
  const { all, sec } = st;
  if (all.ms >= SETTLE_MS) { if (ms > HITCH_MS) st.hitches++; if (ms > st.longest) st.longest = ms; }
  all.n++; all.ms += ms; all.work += work; sec.n++; sec.ms += ms; sec.work += work;
  if (sec.ms >= 1000) {
    st.fps = Math.round((1000 * sec.n) / sec.ms); st.work = sec.work / sec.n;
    if (all.ms - sec.ms >= SETTLE_MS && (st.low == null || st.fps < st.low)) st.low = st.fps;
    sec.n = 0; sec.ms = 0; sec.work = 0; st.lines = null;
  }
  return st;
}
/* The two lines shown while driving. */
export const driveLines = (st) => (st.lines ??= [`${st.fps ?? "--"} FPS`, `LOW ${st.low ?? "--"}`]);
/* The whole of it, a line each. `what`: { look, time, weather, car, w, h, scale, build }. */
export function fullLines(st, what = {}) {
  const avg = st.all.ms > 0 ? Math.round((1000 * st.all.n) / st.all.ms) : null, one = (x) => (Math.round(x * 10) / 10).toFixed(1), S = Math.round(st.all.ms / 1000);
  return [
    `${avg ?? "--"} FPS average, lowest ${st.low ?? "--"}, over ${S} s`,
    `${st.hitches} ${st.hitches === 1 ? "hitch" : "hitches"}, longest ${Math.round(st.longest)} ms`,
    `Game work ${st.all.n ? one(st.all.work / st.all.n) : "--"} of ${st.all.n ? one(st.all.ms / st.all.n) : "--"} ms`,
    [what.look, what.time, what.weather, what.car].filter(Boolean).join(", "),
    `Screen ${what.w} x ${what.h}, drawn at ${what.scale}x`,
    `Build ${what.build ?? "?"}`,
  ];
}

/* WHERE: upright on one line at the left, between the chain's word (which ends at 140 px) and the pace word (from 164), in the sky; sideways one over the other beside the LOOK toggle, left of the mirror. */
export const statsRect = (size) => (sideways(size) ? { x: 96, y: 8, w: 78, h: 34 } : { x: 12, y: 143, w: 146, h: 18 });
/* The switch on the pause screen, under the ghost's (runghost.js). */
export const statsButton = (size) => { const g = ghostRect(size); return { kind: "stats", x: g.x, y: g.y + g.h + 8, w: g.w, h: g.h }; };
export const statsLabel = (on) => (on ? "STATS ON" : "STATS OFF");
/* The full sheet on the pause screen: under the menu upright, at its left held sideways. */
export const sheetRect = (size, menu) => { const h = 6 * 16 + 14, last = menu[menu.length - 1]; if (!sideways(size)) { const w = Math.min(320, size.w - 24); return { x: Math.round((size.w - w) / 2), y: last.y + last.h + 16, w, h }; } return { x: 12, y: Math.round((size.h - h) / 2), w: menu[0].x - 24, h }; };

const toneOf = (fps) => (fps == null ? 0 : fps >= GOOD ? 1 : fps >= POOR ? 2 : 3);
const SMOOTH = ["#ffffff", "#8fd694", "#ffcc33", "#ff8a7a"];
<<<<<<< HEAD
export function drawStats(ctx, size, st, { raster = false, font = "sans-serif", H = NR.hud, text = drawPixelText, box = null } = {}) {   // `H`, `text`, `box`: a small-picture look's own (nightraster/hud.js skins)
  const r = statsRect(size), [a, b] = driveLines(st), one = r.h < 30, bx = one ? 68 : 6, by = one ? 5 : 20, tones = raster ? [H.ink, H.green, H.amber, "#ff8a7a"] : SMOOTH;
  if (box) box(ctx, r.x, r.y, r.w, r.h, H.panel, H.border); else { ctx.fillStyle = raster ? H.panel : "rgba(20,22,26,0.72)"; ctx.fillRect(r.x, r.y, r.w, r.h); }
=======
export function drawStats(ctx, size, st, { raster = false, font = "sans-serif", H = NR.hud, text = drawPixelText } = {}) {
  const r = statsRect(size), [a, b] = driveLines(st), one = r.h < 30, bx = one ? 76 : 6, by = one ? 5 : 20, tones = raster ? [H.ink, H.green, H.amber, "#ff8a7a"] : SMOOTH;
  ctx.fillStyle = raster ? H.panel : "rgba(20,22,26,0.72)"; ctx.fillRect(r.x, r.y, r.w, r.h);
>>>>>>> show-stats
  if (raster) { text(ctx, a, r.x + 6, r.y + 5, { px: 1.5, colour: tones[toneOf(st.fps)] }); text(ctx, b, r.x + bx, r.y + by, { px: 1.5, colour: tones[toneOf(st.low)] }); return; }
  ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.font = `700 12px ${font}`;
  ctx.fillStyle = tones[toneOf(st.fps)]; ctx.fillText(a, r.x + 8, r.y + (one ? 3 : 4)); ctx.fillStyle = tones[toneOf(st.low)]; ctx.fillText(b, r.x + bx + 2, r.y + by - 1 - (one ? 1 : 0));
}
/* In the smooth font in every look: it is to be read and copied, and it is only there while the game stands still. */
export function drawSheet(ctx, r, lines, font = "sans-serif") {
  ctx.fillStyle = "rgba(10,12,16,0.9)"; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  lines.forEach((s, i) => { ctx.font = `${i < 3 ? 700 : 500} 12px ${font}`; ctx.fillStyle = i < 3 ? "#ffffff" : "rgba(230,232,236,0.8)"; ctx.fillText(s, r.x + 10, r.y + 8 + i * 16, r.w - 20); });
}
