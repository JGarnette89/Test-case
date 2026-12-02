/* =====================================================================
   WHERE A SIGNAL'S HEADS STAND, in 3D: the same places the 2D game look puts them (iso/gamelook.js `armItems`, iso/draw.js `farSideOf`), as data.

   The pole stands on the approach's far right corner: the sim's own sign reflected across the line through the intersection's centre square that is square to
   the approach's travel. A head is mounted on the pole at POLE_HEAD_Z (its centre) and one hangs from the arm, at ARM_Z (its top), over each lane of the
   approach, at the lane line's lateral offset from the sign; the head over the lane that follows a protected arrow carries the arrow lens. Heights are the
   2D look's [invented, Jay to rule]; the 2D look is not changed and this file does not import its arithmetic (it cannot: it is painted, not computed).
   ===================================================================== */
export const ARM_Z = 6.0, POLE_HEAD_Z = 3.4;

/* `s` is a junction's sign of kind "signal", `j` the junction (graph.js junctionsOf). Null where the approach has no lane to hang a head over. */
export function signalMast(j, s) {
  const h = (s.heading * Math.PI) / 180, ux = Math.cos(h), uy = Math.sin(h);
  const d = (s.at.x - j.at.x) * ux + (s.at.y - j.at.y) * uy;
  const pole = { x: s.at.x - 2 * d * ux, y: s.at.y - 2 * d * uy, z: s.at.z ?? 0 };
  const lx = Math.sin(h), ly = -Math.cos(h);   // to the LEFT of travel
  const hasArrow = !!j.signal?.arrows?.[s.base];
  const over = (j.lines ?? []).filter((l) => l.kind === "signal" && l.base === s.base)
    .map((l) => ({ e: ((l.a.x + l.b.x) / 2 - s.at.x) * lx + ((l.a.y + l.b.y) / 2 - s.at.y) * ly, arrow: l.intent === "left" && hasArrow }))
    .filter((q) => q.e > 0).sort((a, b) => a.e - b.e);
  if (!over.length) return null;
  const reach = over[over.length - 1].e + 0.9;
  const heads = [{ pole: true, arrow: hasArrow, x: pole.x, y: pole.y, z: pole.z + POLE_HEAD_Z }];
  for (const q of over) heads.push({ pole: false, arrow: q.arrow, x: pole.x + lx * q.e, y: pole.y + ly * q.e, z: pole.z + ARM_Z });
  return { pole, left: { x: lx, y: ly }, reach, heading: s.heading, base: s.base, heads };
}
