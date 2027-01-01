/* =====================================================================
   THE MENU ON THE ROAD (Jay, 28 December 2026: "This looks great, just bring it into the whole experience"): what the menu's look is on the run's own canvas, for the two moments a run stops: paused (pause.js) and
   watching a crash (watch.js). The same type, hard edges and one solid block in the car's paint as Menu.jsx, in every look: the pictures of the drive keep their own dashboards while the car is moving.
   Pure drawing on a 2D context, no React and no DOM; the places are pause.js's and watch.js's.
   ===================================================================== */
export const MENU_FONT = "Archivo, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
/* The ink that reads on a paint. */
export const inkOn = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.3 * r + 0.59 * g + 0.11 * b > 0.42 ? "#0b0c0e" : "#fff"; };
/* The type is one file the menu's stylesheet names; asked for once, so the first pause already has it. */
export const wantFont = (doc) => { try { doc?.fonts?.load?.("700 20px Archivo")?.catch?.(() => {}); } catch { /* the system's own type is drawn */ } };

function words(ctx, s, x, y, { size, weight = 600, colour = "#fff", align = "left", wide = false, max } = {}) {
  ctx.font = `${weight} ${size}px ${MENU_FONT}`; if ("fontStretch" in ctx) ctx.fontStretch = wide ? "semi-expanded" : "normal";
  ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillStyle = colour; if (max) ctx.fillText(s, x, y, max); else ctx.fillText(s, x, y);
  if ("fontStretch" in ctx) ctx.fontStretch = "normal";
}
/* The solid block: what comes next. */
export function drawSlab(ctx, r, label, paint) {
  const ink = inkOn(paint), y = r.y + r.h / 2 + 1, wide = r.w > 150, px = r.h >= 60 ? 23 : 20;
  ctx.fillStyle = paint; ctx.fillRect(r.x, r.y, r.w, r.h);
  words(ctx, label, wide ? r.x + 20 : r.x + r.w / 2, y, { size: px, weight: 750, colour: ink, wide: true, align: wide ? "left" : "center", max: r.w - (wide ? 60 : 16) });
  if (wide) words(ctx, "\u2192", r.x + r.w - 20, y, { size: px + 5, weight: 500, colour: ink, align: "right" });
}
/* A way on beside it: an edge and no more. */
export function drawLine(ctx, r, label, px = 16) {
  ctx.fillStyle = "rgba(8,9,11,0.62)"; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1.5; ctx.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
  words(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, { size: px, align: "center", max: r.w - 10 });
}
/* "SOUND ON" as the menu says it. */
export const calmly = (s) => s.charAt(0) + s.slice(1).toLowerCase();
const shade = (ctx, y0, y1, w, top, foot) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(8,9,11,${top})`); g.addColorStop(0.62, `rgba(8,9,11,${foot})`); g.addColorStop(1, `rgba(8,9,11,${foot})`); ctx.fillStyle = g; ctx.fillRect(0, y0, w, y1 - y0); };

/* PAUSED. `menu`: pause.js pauseMenuRects; `head` { x, y }: where its title stands; `line`: the run so far; `toggles`: [rect, label]. */
export function drawPaused(ctx, size, { menu, head, title, line, paint, toggles = [] }) {
  ctx.fillStyle = "rgba(8,9,11,0.66)"; ctx.fillRect(0, 0, size.w, size.h);
  const y = Math.min(head.y - 70, menu[0].y - 150); if (size.h > size.w) shade(ctx, y, size.h, size.w, 0, 0.97);   // the drive's own buttons lie under the menu's: gone into the dark
  else { ctx.fillStyle = "rgba(8,9,11,0.7)"; ctx.fillRect(0, 0, size.w, size.h); }
  words(ctx, title, head.x, head.y, { size: 46, weight: 800, wide: true });
  words(ctx, line, head.x + 1, head.y + 38, { size: 17, weight: 500, colour: "rgba(255,255,255,0.78)", max: size.w - 2 * head.x });
  for (const r of menu) if (r.kind === "resume") drawSlab(ctx, r, r.label, paint); else drawLine(ctx, r, r.label);
  for (const [r, label] of toggles) drawLine(ctx, r, r.kind === "look" ? label : calmly(label), 14);
}

/* A NEW PLAYER'S FIRST RUN (Game.jsx `newcomer`) says its controls one at a time, each until it has been done, or COACH.most s: a line in the sky, clear of the car and of every button. `coachStep` keeps it: pure.
   `did` { steer, gas, link }: what the player is doing now. */
export const COACH = Object.freeze({ wait: 1.2, least: 1.6, most: 9 });   // s [invented, for Jay]
export const COACH_LINES = Object.freeze([["steer", "Drag left or right to steer"], ["gas", "Slide the bar on the right up to go faster"], ["link", "Pass close to cars to score more"]]);
export const newCoach = () => ({ i: 0, at: null, done: false });
export function coachStep(c, t, did) {
  if (!c || c.i >= COACH_LINES.length) return null;
  if (c.at == null) return { ...c, at: t + COACH.wait };
  const on = t - c.at, done = c.done || (on >= 0 && !!did[COACH_LINES[c.i][0]]);
  return (done && on >= COACH.least) || on >= COACH.most ? { i: c.i + 1, at: t + 0.4, done: false } : { ...c, done };
}
export const coachLine = (c, t) => (c && c.at != null && t >= c.at && c.i < COACH_LINES.length ? COACH_LINES[c.i][1] : null);
export const coachSpot = (size, card) => (size.w > size.h ? { x: size.w / 2, y: 92, max: size.w * 0.42 } : { x: (size.w - 64) / 2, y: card.y + 92 + 28, max: size.w - 88 });
export function drawCoach(ctx, spot, text) {
  ctx.font = `700 17px ${MENU_FONT}`; const w = Math.min(spot.max, ctx.measureText(text).width + 28);
  ctx.fillStyle = "rgba(8,9,11,0.8)"; ctx.fillRect(spot.x - w / 2, spot.y - 19, w, 38); words(ctx, text, spot.x, spot.y + 1, { size: 17, weight: 700, align: "center", max: w - 16 });
}

/* A CRASH, WATCHED: the picture is the point, so only its foot is dark. `armed`: the buttons take a tap. */
export function drawCrashed(ctx, size, { buttons, title, line, paint, armed }) {
  const a = buttons[0], wide = size.w > size.h, x = wide ? a.x : a.x + 1, y = a.y - 58;
  shade(ctx, y - 90, size.h, size.w, 0, 0.8);
  words(ctx, title, x, y, { size: 34, weight: 800, wide: true });
  words(ctx, line, x, y + 30, { size: 16, weight: 500, colour: "rgba(255,255,255,0.82)", max: size.w - x - 16 });
  ctx.globalAlpha = armed ? 1 : 0.45;
  for (const r of buttons) if (r.kind === "again") drawSlab(ctx, r, r.label, paint); else drawLine(ctx, r, r.label, 18);
  ctx.globalAlpha = 1;
}
