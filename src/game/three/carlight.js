/* =====================================================================
   HEADLIGHTS ON THE OTHER VEHICLES (Jay, 27 December 2026: "can we have headlights affect other cars? Right now they don't illuminate anything"). Drawing only. The beams lay on the road alone (beams.js), so at night a car stood in
   one as dark as beside it.

   One light a vehicle, for a phone: every beam that is drawn (beam.js beamsOf) is asked how much of it lands on the vehicle, and those that do are put together into one lamp, at the place they come from on the whole, as strong as
   they are together. The vehicle's own surfaces do the rest: what faces that lamp is lit, what looks away is not (fleet.js; the 16-bit look, sixteen/sprites.js).
     - HOW FAR it reaches is the beam's own reach and fall (BEAM_S seconds at the car's speed), and nearer is brighter.
     - TO THE SIDE a real lamp spills wider than the bright strip on the road: SPILL.
     - WHAT STANDS IN THE WAY is beam.js litPolygon, the same that cuts the beam on the road: a car behind another gets what passes beside it.
   Every vehicle's lamps light every other by the same numbers, so none is singled out (GAME.md rule 1). Every number [invented, for Jay] unless it says otherwise.
   ===================================================================== */
import { inPolygon } from "../highway.js";

export const SPILL = { near: 1.5, by: 0.17 };   // m: how wide the light is at the lamps, and how much wider with each metre: about 10 degrees to a side
export const NEARLY = 26;                       // m at which it is down to half, before the beam's own fall
export const LAMP_UP = 0.65;                    // m over the road the lamps stand
const STEP = 2, OFF = 0.4;                      // m between a beam's points (beam.js STEP_M); and how far before a vehicle's skin it is asked whether the light gets there [instrument]

/* How much of a beam lands on a spot `d` m along it and `side` m off its middle, 0 to 1; `run` how far the beam goes. */
export const landsAt = (d, side, run) => { if (d <= 0 || d >= run) return 0; const t = d / run, w = SPILL.near + SPILL.by * d; return (1 - t * t * (3 - 2 * t)) * Math.exp(-((side / w) ** 2)) / (1 + (d / NEARLY) ** 2); };

/* The light on each of `poses`: Map id -> { x, y, z (the lamp, the sim's axes), k (0 to 1) }, from `beams` = [{ beam, poly }] at `strength` (daynight.js BEAM_STRENGTH). `out` is filled and given back. */
export function lightOnCars(out, beams, poses, strength) {
  out.clear(); if (!(strength > 0)) return out;
  for (const p of poses) {
    if (p.ped) continue;
    const L = (p.length ?? 4.5) / 2, W = (p.width ?? 1.8) / 2, h = (p.heading * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h); let all = 0, x = 0, y = 0, z = 0;
    for (const { beam: b, poly } of beams) {
      if (b.id === p.id) continue;
      const dx = b.nose.x - p.x, dy = b.nose.y - p.y, far = b.reach + L; if (dx * dx + dy * dy > far * far) continue;
      const u = Math.max(-L, Math.min(L, dx * c + dy * s)), v = Math.max(-W, Math.min(W, -dx * s + dy * c)), qx = p.x + u * c - v * s, qy = p.y + u * s + v * c, d = Math.hypot(qx - b.nose.x, qy - b.nose.y); if (d < 0.1) continue;   // its nearest point to the lamp
      const at = b.pts[Math.min(b.pts.length - 1, Math.round(d / STEP))], side = -(qx - at.x) * Math.sin(at.h) + (qy - at.y) * Math.cos(at.h), h0 = b.pts[0].h; if ((qx - b.nose.x) * Math.cos(h0) + (qy - b.nose.y) * Math.sin(h0) <= 0) continue;
      let k = landsAt(d, side, b.run ?? b.reach); if (k < 0.01) continue;
      if (poly) { let seen = 0; const e = Math.abs(u) > L - 0.01 ? [[u + Math.sign(u) * OFF, -W * 0.8], [u + Math.sign(u) * OFF, 0], [u + Math.sign(u) * OFF, W * 0.8]] : [[-L * 0.8, v + Math.sign(v) * OFF], [0, v + Math.sign(v) * OFF], [L * 0.8, v + Math.sign(v) * OFF]]; for (const [a, q] of e) if (inPolygon(poly, { x: p.x + a * c - q * s, y: p.y + a * s + q * c })) seen++; k *= seen / 3; }   // three spots along the side the light comes from, so it comes and goes as a car moves out of the way
      all += k; x += b.nose.x * k; y += b.nose.y * k; z += (b.nose.z ?? 0) * k;
    }
    if (all > 0.01) out.set(p.id, { x: x / all, y: y / all, z: z / all + LAMP_UP, k: Math.min(1, all) * strength });
  }
  return out;
}
