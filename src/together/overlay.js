/* WHAT THE SHARED HIGHWAY ADDS TO THE SCREEN (the two-phone proof): the other person's name over their car, or which way they are when it is out of the picture; their horn and their headlights; how late the line is. Drawn on the
   HUD's canvas after the HUD (HighwayRun.js `together.draw`). `placeOf`, the words and the button places are pure, so a check reads them in Node. */
import { signalRowY, hornRect } from "../game/signalbuttons.js";
import { sideways } from "../game/layout.js";
import { mirrorRect } from "../game/mirror.js";
import { STALE_S } from "./client.js";

export const FLASH_S = 0.7, HONK_S = 1.2;   // s a flash and a horn are shown [invented]
export const LATE = { fair: 100, poor: 200 };   // ms there and back: the proof's own mark is 100 (the plan)
/* The headlight button: beside the horn, clear of the speed and of the signals. The switch for solid cars: at the left, under the score's lines. Each over the 44 px floor (GAME.md rule 7). */
export const flashRect = (size) => (sideways(size) ? { x: hornRect(size).x - 8 - 84, y: hornRect(size).y, w: 84, h: 56 } : { x: 100, y: signalRowY(size), w: 84, h: 56 });
export const solidRect = (size) => ({ x: 12, y: sideways(size) ? 164 : 190, w: 116, h: 44 });
/* Where the delay stands, and the first line about somebody who is out of the picture, clear of the score and the speed: sideways in the sky between LOOK and the mirror, upright under LOOK and under the switch. */
export const lineSpots = (size) => (sideways(size) ? { delay: { x: 96, y: 10 }, who: { x: 96, y: 34 }, w: mirrorRect(size).x - 96 - 8 } : { delay: { x: 12, y: 58 }, who: { x: 12, y: 240 }, w: size.w - 90 });
/* How late the line is, in words. */
export function lineWords(link, t) {
  if (link.at != null && t - link.at > STALE_S) return { text: "Line lost, traffic is a guess", tone: "bad" };
  if (link.rtt == null) return { text: "Delay ...", tone: "ok" };
  const ms = Math.round(link.rtt * 1000);
  return { text: `Delay ${ms} ms`, tone: ms <= LATE.fair ? "ok" : ms <= LATE.poor ? "fair" : "bad" };
}
/* Where somebody is from me, for when their car is not in the picture: "Sam 120 m behind". `me`, `them`: poses { x, y, heading }. */
export function placeOf(me, them) {
  const h = (me.heading * Math.PI) / 180, dx = them.x - me.x, dy = them.y - me.y, along = dx * Math.cos(h) + dy * Math.sin(h), d = Math.hypot(dx, dy);
  return { d, along, text: d < 12 ? "beside you" : `${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`} ${along >= 0 ? "ahead" : "behind"}` };
}

const TONE = { ok: "#8fd694", fair: "#F2B84B", bad: "#ff6b5e" }, FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
function pill(ctx, text, x, y, { colour = "#ffffff", align = "center", size = 14, back = "rgba(20,22,26,0.78)", w: room = Infinity } = {}) {
  ctx.font = `700 ${size}px ${FONT}`;
  const tw = Math.min(room - 18, ctx.measureText(text).width), w = tw + 18, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.fillStyle = back; ctx.beginPath(); ctx.roundRect(x0, y, w, size + 10, (size + 10) / 2); ctx.fill();
  ctx.fillStyle = colour; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x0 + w / 2, y + (size + 10) / 2 + 0.5, tw);
  return { x: x0, y, w, h: size + 10 };
}
const star = (ctx, x, y, r, a) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = "#fffbe0"; ctx.beginPath(); for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, k = i % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.cos(q) * k, y + Math.sin(q) * k); } ctx.closePath(); ctx.fill(); ctx.restore(); };

/* `view.project(x, y, z)` -> { x, y, ahead } on the screen (HighwayRun hands the stage's camera). */
export function drawTogether(ctx, link, { size, all, t, project, paused }) {
  if (paused) return;
  const mine = all.find((a) => a.player), words = lineWords(link, t);
  const at0 = lineSpots(size), line = pill(ctx, words.text, at0.delay.x, at0.delay.y, { align: "left", size: 12, colour: TONE[words.tone], w: at0.w });
  if (t < link.soft) pill(ctx, "Just joined, nothing can hit you yet", size.w / 2, size.h * 0.34, { size: 13 });
  let row = 0;
  for (const p of link.people.values()) {
    if (p.id === link.you || !p.here) continue;
    const a = all.find((x) => x.id === `person-${p.id}`), honk = p.honkAt != null && t - p.honkAt >= -0.2 && t - p.honkAt < HONK_S, flash = p.flashAt != null && t - p.flashAt >= -0.2 && t - p.flashAt < FLASH_S;
    if (!a || !mine) continue;
    const s = project?.(a.x, a.y, (a.z ?? 0) + 2.1), seen = s && s.ahead && s.x > 0 && s.x < size.w && s.y > 0 && s.y < size.h, on = Math.floor(t * 9) % 2 === 0, say = `${p.name}${p.slide ? " crashed" : honk ? " HONK" : ""}`;
    if (seen) {
      const at = pill(ctx, say, Math.max(60, Math.min(size.w - 60, s.x)), Math.max(130, s.y - 26), { colour: honk ? "#1a1c20" : a.solidNow === false ? "rgba(255,255,255,0.65)" : "#ffffff", back: honk ? "#F2B84B" : undefined });
      if (flash && on) for (const k of [-1, 1]) star(ctx, at.x + at.w / 2 + k * (at.w / 2 + 12), at.y + at.h / 2, 13, 1);
    } else {
      const where = placeOf(mine, a), y = at0.who.y + (line.h + 4) * row++;
      pill(ctx, `${say} ${flash ? "flashing lights" : where.text}`, at0.who.x, y, { align: "left", size: 12, w: at0.w, colour: flash && on ? "#1a1c20" : "#ffffff", back: honk ? "#a8720f" : flash && on ? "#fffbe0" : undefined });
    }
  }
}
