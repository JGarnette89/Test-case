/* A ROAD'S SHOULDER, PATCH BY PATCH (Jay, 14 December: "the road needs a wider shoulder, to allow the player an option to pass when the lanes are all occupied"; then, having driven it: "This ends up
   just feeling like a completely free lane to drive in, needs to be narrower and maybe less constant, or alternate which shoulder has space. The idea is that it will sometimes be there to bail out the
   player but they shouldn't rely on it").

   A road's `shoulder` is a list of PATCHES, each `{ side: "left" | "right", from, to, width, taper }`: paved road outside the lanes on that side of travel, from `from` to `to` metres along the road's
   centreline, `width` m wide at full width, opening and closing over `taper` m inside those ends. One implementation, read by the loader for the drawn surface (map/load.js) and by the sim for the
   road's edges under a car (sim/drive.js), so what is drawn and what is drivable are the same road. */

/* The patches from what a map gives: a list as above, or a bare number, the old form -- a full-length shoulder on the right with no taper. Anything malformed is dropped, with the reason. */
export function shoulderPatches(raw, warn = () => {}) {
  if (raw == null || raw === 0) return [];
  if (typeof raw === "number") return raw > 0 ? [{ side: "right", from: 0, to: Infinity, width: raw, taper: 0 }] : [];
  if (!Array.isArray(raw)) { warn("not a list or a width"); return []; }
  const out = [];
  for (const p of raw) {
    const side = p?.side === "left" ? "left" : p?.side === "right" ? "right" : null;
    const from = Number(p?.from ?? 0), to = Number(p?.to ?? Infinity), width = Number(p?.width), taper = Math.max(0, Number(p?.taper ?? 0));
    if (!side || !(width > 0) || !(to > from)) { warn(`patch ${JSON.stringify(p)} needs a side, a width above 0 and to > from`); continue; }
    out.push({ side, from, to, width, taper });
  }
  return out;
}

/* The shoulder's width on each side `along` m down the road's centreline: the widest patch there, each at full width between its tapers and narrowing linearly to nothing at its ends. */
export function shoulderAt(patches, along) {
  let left = 0, right = 0;
  for (const p of patches ?? []) {
    if (along <= p.from || along >= p.to) continue;
    const t = p.taper > 0 ? Math.min(1, (along - p.from) / p.taper, (p.to - along) / p.taper) : 1;
    const w = p.width * t;
    if (p.side === "left") left = Math.max(left, w); else right = Math.max(right, w);
  }
  return { left, right };
}

/* The widest the shoulder gets anywhere, either side: the reach a point must be within to stand on the road. */
export const shoulderMax = (patches) => (patches ?? []).reduce((m, p) => Math.max(m, p.width), 0);
