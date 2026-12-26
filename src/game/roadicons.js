/* =====================================================================
   THE ROAD'S ICONS (Jay, 23 December 2026, having driven the combined build: "Another thing we need are small indicator icons that show the road conditions. So the player always knows what's affecting their driving.
   Not looking for a full readout, just little icons near the top of the screen, not obscuring vision").

   WHAT EARNS ONE: only what changes how the car holds the road under it, so nothing is shown on a dry road on the right tires. At most three:
     THE ROAD       rain, heavy rain, snow or deep snow; the two that change it a lot in amber, the two that change it some in white;
     TRACKS         green: the wheels are in packed tracks in the snow, or in lines the cars in front have just cleared of water, and hold better there;
     WRONG TIRES    red: the set on the car holds worse on this road than the all-seasons every car comes on (tires.js fitOf, as the exits' card says it).
   Not fog, the night or a tunnel, which change what can be seen and can be seen themselves; nor a hill, which the throttle's own hold mark shows.

   WHERE THEY ARE READ: endless.js roadUnder, the road under the car this tick, so they change as an exit is taken. Each settles (settleIcons) before it changes, so none flickers as the car crosses a track.
   WHERE THEY STAND: in a row from the right, the road's always at its end. Upright just under the wave, left of the throttle's column (between the mirror and the score there is no room for them); sideways in the top row, left of PAUSE. Clear of the mirror, the score, the chain, the
   ghost's readout and the throttle (tools/verify-roadicons.mjs).

   No picture files: a few strokes each, or in Night Raster a pattern of the look's own pixels. Pure but for the two that draw, which only ask for a 2D canvas. Every number [invented, for Jay].
   ===================================================================== */
import { sideways } from "./layout.js";
import { pauseRect } from "./pause.js";
import { SLIDER_W } from "../iso/controls.js";
import { NR } from "./nightraster/palette.js";

export const ICON = Object.freeze({ size: 24, gap: 4, y: 113, edge: 24, pause: 12, new: 1.5 });   // px: a chip, between two, the row's top upright, from the throttle's column (whose "hold" and "follow" reach 20 px out of it), from PAUSE sideways; s a new one is ringed for
/* The colours by what it does to you: `some` and `lot` take grip, `help` gives some back, `bad` is yours to change. */
const INK = Object.freeze({ some: "#ffffff", lot: "#f2b84b", help: "#8fd694", bad: "#ff6b5e" });
export const ICONS = Object.freeze({
  rain: { ink: "some", dots: ["....#....", "....#....", "...###...", "..#####..", ".#######.", ".#######.", ".#######.", "..#####..", "...###..."] },
  heavy: { ink: "lot", dots: [".#.....#.", ".#.....#.", "###...###", "###.#.###", ".#..#..#.", "...###...", "..#####..", "..#####..", "...###..."] },
  snow: { ink: "some", dots: ["....#....", ".#..#..#.", "..#.#.#..", "...###...", "#########", "...###...", "..#.#.#..", ".#..#..#.", "....#...."] },
  deep: { ink: "lot", dots: ["..#.#.#..", "...###...", "..#####..", "...###...", "..#.#.#..", ".........", "...####..", ".#######.", "#########"] },
  tracks: { ink: "help", dots: ["...#.#...", "...#.#...", ".........", "..##.##..", "..##.##..", ".........", ".##...##.", ".##...##.", ".##...##."] },
  tires: { ink: "bad", dots: ["..#####..", ".#.....#.", "#...#...#", "#...#...#", "#...#...#", "#.......#", "#...#...#", ".#.....#.", "..#####.."] },
});
export const SLOTS = Object.freeze(["road", "tracks", "tires"]);   // from the right

/* WHAT IS WANTED THIS MOMENT, from endless.js roadUnder's { road, help, wrong }. A track counts once it is well packed, and until it is plainly left (`on`: it is shown now). */
export const HELP = Object.freeze([0.4, 0.5]);   // of a hard-packed track, or a line just cleared: gone under the first, shown from the second
export const wantIcons = (u, on = false) => ({ road: u?.road ?? null, tracks: (u?.help ?? 0) >= HELP[on ? 0 : 1] ? "tracks" : null, tires: u?.wrong ? "tires" : null });

/* EACH SETTLES: a slot changes once the same new answer has held for WAIT s ([to show one, to drop it]). `was` is the last answer here, or null at a run's start, when what is wanted is shown at once. `t`: the run's own clock, so a pause waits. */
export const WAIT = Object.freeze({ road: [0.3, 0.3], tracks: [0.35, 0.8], tires: [0.3, 0.3] });
export function settleIcons(was, under, t) {
  const want = wantIcons(under, was?.tracks?.id != null), out = {};
  for (const s of SLOTS) {
    const q = was?.[s] ?? null;
    if (!q || t < q.seen) out[s] = { id: want[s], at: -Infinity, next: want[s], since: t, seen: t };   // a new run, or its clock begun again
    else if (want[s] === q.id) out[s] = { ...q, next: q.id, since: t, seen: t };
    else {
      const since = want[s] === q.next ? q.since : t;
      out[s] = t - since >= WAIT[s][want[s] ? 0 : 1] ? { id: want[s], at: t, next: want[s], since: t, seen: t } : { ...q, next: want[s], since, seen: t };
    }
  }
  return out;
}
/* The ones shown, from the right: [{ id, fresh }]. `fresh`: just come on, so it is ringed. */
export const shownIcons = (st) => SLOTS.map((s) => st?.[s]).filter((q) => q?.id).map((q) => ({ id: q.id, fresh: q.seen - q.at < ICON.new }));

/* The places of `n` of them, from the right. */
export function iconRects(size, n = SLOTS.length) {
  const p = pauseRect(size), side = sideways(size), right = side ? p.x - ICON.pause : size.w - SLIDER_W - ICON.edge, y = side ? p.y + (p.h - ICON.size) / 2 : ICON.y;
  return Array.from({ length: n }, (_, i) => ({ x: right - ICON.size - i * (ICON.size + ICON.gap), y, w: ICON.size, h: ICON.size }));
}

/* THE SHAPES, in a 24 px box, stroked and filled in the ink. */
const drop = (c, x, y, r) => { c.beginPath(); c.moveTo(x, y - 2.1 * r); c.bezierCurveTo(x + 0.35 * r, y - 1.25 * r, x + r, y - 0.7 * r, x + r, y); c.arc(x, y, r, 0, Math.PI); c.bezierCurveTo(x - r, y - 0.7 * r, x - 0.35 * r, y - 1.25 * r, x, y - 2.1 * r); c.fill(); };
const flake = (c, x, y, r) => {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6, u = Math.cos(a), v = Math.sin(a), b = 0.55 * r, f = 0.4 * r;
    c.moveTo(x, y); c.lineTo(x + u * r, y + v * r);
    for (const s of [-1, 1]) { c.moveTo(x + u * b, y + v * b); c.lineTo(x + u * b + Math.cos(a + s * 0.95) * f, y + v * b + Math.sin(a + s * 0.95) * f); }
  }
  c.stroke();
};
const SHAPES = {
  rain: (c) => drop(c, 12, 14.5, 5),
  heavy: (c) => { drop(c, 7, 10.2, 2.9); drop(c, 17, 10.2, 2.9); drop(c, 12, 17.4, 3.2); },
  snow: (c) => { c.lineWidth = 1.7; flake(c, 12, 12, 8.4); },
  deep: (c) => { c.lineWidth = 1.5; flake(c, 12, 8.4, 5.6); c.beginPath(); c.moveTo(3.5, 20.5); c.quadraticCurveTo(7, 15.4, 11, 17); c.quadraticCurveTo(16, 13.6, 20.5, 20.5); c.closePath(); c.fill(); },
  tracks: (c) => { c.lineWidth = 2.8; c.lineCap = "butt"; c.setLineDash([3.6, 1.8]); c.beginPath(); c.moveTo(6, 20.5); c.lineTo(9.6, 3.5); c.moveTo(18, 20.5); c.lineTo(14.4, 3.5); c.stroke(); c.setLineDash([]); },
  tires: (c) => { c.lineWidth = 2.6; c.beginPath(); c.arc(12, 12, 7.8, 0, 2 * Math.PI); c.stroke(); c.lineWidth = 2.4; c.beginPath(); c.moveTo(12, 7.6); c.lineTo(12, 12.8); c.stroke(); c.beginPath(); c.arc(12, 16, 1.4, 0, 2 * Math.PI); c.fill(); },
};

/* Drawn over the picture: each on a small dark chip, ringed in its own colour for a moment when it comes on. `raster`: Night Raster's. */
/* How high the throttle's own words may stand in the 16-bit look (HighwayRun.js sayAt), px: upright, clear of the icons under them. */
export const wordsFrom = (size) => (sideways(size) ? 0 : ICON.y + ICON.size + 3);
export function drawRoadIcons(ctx, size, icons, raster = false, H = NR.hud) {   // `H`: the raster look's colours, the 16-bit look's own where it is that (sixteen/skin.js)
  if (!icons.length) return;
  const at = iconRects(size, icons.length);
  ctx.save();
  icons.forEach(({ id, fresh }, i) => {
    const r = at[i], ink = raster ? { some: H.ink, lot: H.warn ?? H.amber, help: H.green, bad: "#ff6b5e" }[ICONS[id].ink] : INK[ICONS[id].ink];
    if (raster) {
      ctx.fillStyle = fresh ? ink : H.border; ctx.fillRect(Math.round(r.x), Math.round(r.y), r.w, r.h);
      ctx.fillStyle = H.dark; ctx.fillRect(Math.round(r.x) + 1, Math.round(r.y) + 1, r.w - 2, r.h - 2);
      ctx.fillStyle = ink;
      ICONS[id].dots.forEach((row, y) => { for (const m of row.matchAll(/#+/g)) ctx.fillRect(Math.round(r.x) + 3 + 2 * m.index, Math.round(r.y) + 3 + 2 * y, 2 * m[0].length, 2); });
      return;
    }
    ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 7); ctx.fill();
    if (fresh) { ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.save(); ctx.translate(r.x, r.y); ctx.fillStyle = ctx.strokeStyle = ink; ctx.lineCap = "round"; SHAPES[id](ctx); ctx.restore();
  });
  ctx.restore();
}
