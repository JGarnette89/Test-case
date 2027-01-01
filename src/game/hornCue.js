/* =====================================================================
   THE HORN'S ANSWER, SHOWN (slice 35; Jay, 9 December: "feedback when you've honked at a driver and they've noticed you and are beginning to move over").
   DRAWING ONLY. The sim already decides both facts and this file reads them and recomputes neither (DECISIONS 10.52: a tell must be true):
   NOTICED is courtesy.js `hornWanted` (true from when they have heard the horn, for MAKE_WAY.FOR: sim/makeway.js); MOVING OVER is the driver's own lane change made for the horn, `lc.horn`, from
   lanechange.js, while it is under way (`changing`). Making way for a siren (game/police.js) is no answer to the player, and shows none. A car that was not honked has no `hornAt`, so `hornWanted` is false for it; a car that has not yet noticed is false too.
   The cue is a "!" while the driver has noticed, an arrow in the direction of the change while they move over (it takes the "!"'s place), and nothing otherwise.
   `dir` is the lane change's own (+1 to the right of travel, -1 to the left: lanechange.js `L0 = -dir * sep`).
   ===================================================================== */
import { hornWanted } from "../sim/courtesy.js";
import { bySiren } from "../sim/makeway.js";
import { changing } from "../sim/lanechange.js";

/* The cue of one vehicle of the sim's world: null, { kind: "notice" } or { kind: "over", dir }. */
export function hornCueOf(world, a) {
  if (!world.hornYield || a.player || bySiren(a)) return null;
  if (a.lc?.horn && changing(a.lc, world.t)) return { kind: "over", dir: a.lc.L0 < 0 ? 1 : -1 };
  if (hornWanted(world, a)) return { kind: "notice" };
  return null;
}

/* The drawn poses with their cue on them (`hornCue`), for the vehicles that have one; the rest are passed through as they are. `byId` maps an id to the sim's actor. `done` is the draw's own memory (a Map the caller keeps): the honk
   (`hornAt`) an arrow was shown for, so that when that lane change completes the "!" does not come back while the sim's want is still open ("it disappears when the change completes"). Nothing in it is the sim's. */
export function withCues(list, world, byId, done = null) {
  if (!world.hornYield) return list;
  let out = null;
  for (let i = 0; i < list.length; i++) {
    const p = list[i], a = p.player || p.ped ? null : byId.get(p.id);
    let c = a ? hornCueOf(world, a) : null;
    if (c && done) { if (c.kind === "over") done.set(p.id, a.hornAt); else if (done.get(p.id) === a.hornAt) c = null; }
    if (c) { out ??= list.slice(); out[i] = { ...p, hornCue: c }; }
  }
  return out ?? list;
}

/* THE 2D LOOK'S OVERLAY (no WebGL): a white disc with a "!" over the car, or an amber disc with an arrow in the direction it moves, on the screen. `view.P` is the projector, so "to the right of travel" lands on
   the right way up the screen at any camera turn; `k` is pixels per metre. */
export function drawHornCues(ctx, view, poses, k = 8) {
  for (const p of poses) {
    const c = p.hornCue;
    if (!c) continue;
    const [x, y] = view.P(p.x, p.y, (p.z ?? 0) + (p.height ?? 1.5) + 1.1), R = Math.max(10, 0.8 * k);
    ctx.strokeStyle = "#111114"; ctx.lineWidth = 2.5;
    ctx.fillStyle = c.kind === "notice" ? "#ffffff" : "#ffb020";
    ctx.beginPath(); ctx.arc(x, y, R, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#111114";
    if (c.kind === "notice") { ctx.font = `800 ${Math.round(R * 1.5)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", x, y + R * 0.06); continue; }
    const h = (p.heading * Math.PI) / 180, [rx, ry] = view.P(p.x - Math.sin(h), p.y + Math.cos(h), p.z ?? 0), [ox, oy] = view.P(p.x, p.y, p.z ?? 0);
    const a = Math.atan2(ry - oy, rx - ox) + (c.dir < 0 ? Math.PI : 0);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(R * 0.62, 0); ctx.lineTo(-R * 0.05, -R * 0.52); ctx.lineTo(-R * 0.05, -R * 0.2); ctx.lineTo(-R * 0.6, -R * 0.2); ctx.lineTo(-R * 0.6, R * 0.2); ctx.lineTo(-R * 0.05, R * 0.2); ctx.lineTo(-R * 0.05, R * 0.52); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
