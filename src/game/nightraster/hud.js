/* =====================================================================
   NIGHT RASTER's HUD: Endless's own HUD (HighwayRun.js, slices 27 and 31) at the same places and with the same taps, redrawn in the look: the pixel font (pixelfont.js), square panels on a dark
   blue ground with a grey-blue edge, amber for the score and the multiplier, a green-edged wave sign, the near-miss word on red and the signal word on green.
   `hudOf` is pure (the words and numbers drawn, from the run), so a check reads it; `drawRasterHud` paints it on the 2D canvas over the picture.
   The throttle slider and the steering bar stay iso/hud.js's own: they are instruments, drawn by HighwayRun.js after this.
   ===================================================================== */
import { NR } from "./palette.js";
import { drawPixelText, pixelWidth } from "./pixelfont.js";
import { speedSpot, gaugesRect, hudRows, hudSides } from "../layout.js";
import { isHotWord, KEPT, POP_WORDS } from "../chain.js";
import { CARD, payText } from "../sideroads.js";

/* A SKIN is how a look draws the display: { H: its colours, box(ctx, x, y, w, h, fill, edge), text: pixelfont.js drawPixelText or the like }. Night Raster's own is the one meant where none is given; the 16-bit look has another (sixteen/skin.js). */

/* What the HUD says. `run` = { score, km, wave, kmh, mult, links, quiet (0..1 of the chain's quiet stretch left), held (a close follow keeps the chain), pays (false: kept, waiting for a link), pop: { word, age } or null, popS, signal ("left", "right" or null), blink, horn: { n, max, honking } }. */
export function hudOf(run) {
  const pts = String(Math.round(run.score ?? 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const pop = run.pop && run.pop.age >= 0 && run.pop.age < (run.popS ?? 1) ? { word: run.pop.word, near: isHotWord(run.pop.word), kept: run.pop.word === POP_WORDS.held, alpha: Math.min(1, ((run.popS ?? 1) - run.pop.age) / 0.3) } : null;
  return {
    score: pts, km: `${run.gas != null ? run.exit ? `EXIT ${(run.gas / 1000).toFixed(1)}` : `GAS ${(run.gas / 1000).toFixed(1)}` : (run.km ?? 0).toFixed(1)} KM${run.road ? ` ${run.road}` : ""}`, wave: run.tag ? run.tag.toUpperCase() : `WAVE ${run.wave ?? 1}`, speed: `${Math.round(run.kmh ?? 0)} KM/H`,
    mult: (run.links ?? 0) > 0 ? `×${(run.mult ?? 1).toFixed(1)}` : null, quiet: Math.max(0, Math.min(1, run.quiet ?? 0)), pop, held: !!run.held, pays: run.pays !== false,
    pace: run.pace ? { word: run.pace, flat: !!run.paceFlat } : null,
  };
}

const box = (ctx, x, y, w, h, fill, edge) => { ctx.fillStyle = edge; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); ctx.fillStyle = fill; ctx.fillRect(Math.round(x) + 2, Math.round(y) + 2, Math.round(w) - 4, Math.round(h) - 4); };

export const NIGHT_SKIN = Object.freeze({ H: Object.freeze({ ...NR.hud, armed: "rgba(255,204,51,0.35)" }), box, text: drawPixelText });

/* The top of the HUD: the score panel, the wave sign at its right, the multiplier and the word at its left. */
export function drawRasterHud(ctx, size, run, { H, box, text, gauges = null } = NIGHT_SKIN) {   // `gauges`: a look with dials (sixteen/gauges.js), which take the speed's place
  const s = hudOf(run);
  ctx.save();
  ctx.globalAlpha = 1;
  const side = hudSides(size);   // layout.js: sideways with the mirror, the lines stand at the two sides; else centred
  const sw = Math.max(pixelWidth(s.score, 3), pixelWidth(s.km, 1.5)) + 24, sx = side ? side.scoreX : (size.w - sw) / 2, cx = sx + sw / 2, top = hudRows(size).top;   // layout.js: 74 upright, the top row sideways
  box(ctx, sx, top, sw, 44, H.panel, H.border);
  text(ctx, s.score, cx, top + 5, { px: 3, colour: H.amber, align: "center", glow: H.glow });
  text(ctx, s.km, cx, top + 30, { px: 1.5, colour: H.ink, align: "center" });
  /* the wave sign */
  const ww = pixelWidth(s.wave, 2) + 12, wx = side ? sx : sx + sw + 8, wy = side ? top + 48 : top + 11;   // at the sides, under the panel
  if (wx + ww <= size.w - 4) { box(ctx, wx, wy, ww, 22, H.dark, H.green); text(ctx, s.wave, wx + 6, wy + 4, { px: 2, colour: H.green }); }
  /* the multiplier, its quiet bar draining, and the last link's word */
  if (s.mult) {
    const mw = pixelWidth(s.mult, 3) + 12, xr = side ? sx + sw + 8 + mw : sx - 8;   // its right edge: left of the score, or at the sides to its right
    box(ctx, xr - mw, top + 4, mw, 30, H.panel, H.border);
    text(ctx, s.mult, xr - 6, top + 9, { px: 3, colour: s.pays ? H.amber : KEPT, align: "right", glow: s.pays ? H.glow : null });
    if (s.held) { ctx.fillStyle = KEPT; ctx.fillRect(Math.round(xr - mw) - 2, top + 34, Math.round(mw) + 4, 8); }
    ctx.fillStyle = H.dark; ctx.fillRect(Math.round(xr - mw), top + 36, Math.round(mw), 4);
    ctx.fillStyle = s.held ? KEPT : H.amber; ctx.fillRect(Math.round(xr - mw * s.quiet), top + 36, Math.round(mw * s.quiet), 4);
    if (s.pop) {
      ctx.globalAlpha = s.pop.alpha;
      const pw = pixelWidth(s.pop.word, 2) + 10;
      box(ctx, xr - pw, top + 44, pw, 22, s.pop.near ? H.red : s.pop.kept ? KEPT : H.green, H.dark);
      text(ctx, s.pop.word, xr - pw + 5, top + 48, { px: 2, colour: s.pop.near ? "#ffffff" : H.dark });
      ctx.globalAlpha = 1;
    }
  }
  /* POINTS NEED PACE (game/pace.js): under the score, FLAT OUT in amber, or SPEED UP / TOO SLOW in red. */
  if (s.pace) {
    const pw = pixelWidth(s.pace.word, 2) + 12, py = hudRows(size).pace;   // below the last link's word (top + 44 to 66) and the test drive's line (HighwayRun, 140 to 155)
    const px0 = side ? side.right - pw : (size.w - pw) / 2;
    box(ctx, px0, py, pw, 22, s.pace.flat ? H.panel : H.red, s.pace.flat ? H.amber : H.dark);
    text(ctx, s.pace.word, px0 + pw / 2, py + 4, { px: 2, colour: s.pace.flat ? H.amber : "#ffffff", align: "center", glow: s.pace.flat ? H.glow : null });
  }
  /* the speed, where the readout was */
  const dials = gauges && gaugesRect(size);
  if (run.kmh === null) { /* a crash being watched: its words stand here (menu/onroad.js) */ }
  else if (dials) gauges(ctx, dials, { kmh: run.kmh ?? 0, top: run.top ?? 200, engine: run.engine ?? null });
  else { const sp = speedSpot(size); if (sp.panel) box(ctx, sp.x - 4, sp.y - 5, pixelWidth(s.speed, 2) + 12, 24, H.panel, H.border); text(ctx, s.speed, sp.x + 2, sp.y, { px: 2, colour: H.ink, rim: !sp.panel }); }   // layout.js: upright over the look row, sideways under the LOOK toggle
  ctx.restore();
}

/* THE SIDE ROADS' CARD (sideroads.js cardOf) in the look: a dark panel edged green, or amber once you are taking it; the pay on the right. `r`: its place (cardRect). */
export function drawRasterCard(ctx, r, card, { H, box, text } = NIGHT_SKIN) {
  box(ctx, r.x, r.y, r.w, r.h, H.dark, card.lit ? H.amber : H.green);
  const x = r.x + 10, two = card.rows.length > 1, z = r.h < CARD.h2, room = r.w - 20;   // z: held sideways, two rows in one's room
  const fit = (words, px, w) => Math.min(px, w / pixelWidth(words, 1));   // smaller where it would run out of its room
  ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
  const head = card.head.toUpperCase();
  text(ctx, head, x, r.y + (two ? (z ? 3 : 5) : 8), { px: fit(head, two ? (z ? 1 : 1.25) : 1.5, room), colour: card.lit && !two ? H.amber : H.green });
  card.rows.forEach((q, i) => {
    const y = r.y + (two ? (z ? 14 + i * 25 : 19 + i * 36) : 24), say = q.say.toUpperCase(), pay = q.pay ? payText(q.pay) : "", pp = two && z ? 1.5 : 2, pw = pay ? pixelWidth(pay, pp) + 8 : 0;
    if (two && q.lit) { ctx.fillStyle = H.wash ?? "rgba(255,204,51,0.22)"; ctx.fillRect(r.x + 4, y - 2, r.w - 8, z ? 24 : 34); }
    text(ctx, q.name, x, y, { px: fit(q.name, two ? (z ? 1.25 : 1.5) : 2, room - pw), colour: q.lit ? H.amber : H.ink });
    text(ctx, say, x, y + (two ? (z ? 12 : 16) : 21), { px: fit(say, two ? 1 : 1.25, room), colour: H.ink });
    if (pay) text(ctx, pay, r.x + r.w - 10, y, { px: pp, colour: H.amber, align: "right", glow: H.glow });
  });
  ctx.restore();
}

/* A button in the look: square, its edge grey-blue, amber while lit; its label in the pixel font. `state` "off", "armed" (on, between blinks) or "lit". */
export function drawRasterButton(ctx, r, label, state, { labelY = null, skin: { H, box, text, button } = NIGHT_SKIN } = {}) {
  if (button) { button(ctx, r, label, state, { labelY }); return; }   // a look with keys of its own (sixteen/skin.js)
  const fill = state === "lit" ? H.amber : state === "armed" ? H.armed : H.panel, edge = state === "off" ? H.border : H.amber;
  box(ctx, r.x, r.y, r.w, r.h, fill, edge);
  text(ctx, label, r.x + r.w / 2, labelY ?? r.y + r.h / 2 - 7, { px: 2, colour: state === "lit" ? H.dark : H.ink, align: "center" });
}
/* The horn's charges, square pips under its label. */
export function drawRasterPips(ctx, r, n, max, { H, pip } = NIGHT_SKIN) {
  for (let i = 0; i < max; i++) { const x = Math.round(r.x + r.w / 2 + (i - (max - 1) / 2) * 14 - 3), y = Math.round(r.y + r.h - 17); ctx.fillStyle = i < n ? pip?.[0] ?? H.amber : pip?.[1] ?? H.border; ctx.fillRect(x, y, 6, 6); }
}
