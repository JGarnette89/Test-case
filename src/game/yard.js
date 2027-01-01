/* THE TRAVEL CENTER'S GROUND (station.js has the rules; Jay, 30 December 2026: "Think much grander, your first arrival should feel like a big deal"), m along the side road it is on and m to the right of the road's last lane: a level pad from FROM to
   TO and DEEP m out. The pavement a car may drive on is the road's own shoulder, WIDE m out, opening over TAPER; past it the pad is only drawn, by three/gas.js. The car stops at STOP, IN m out, beside the pumps. The road comes to the pad's height
   from LEAD m along it, and goes back to its own by BACK m before its end. On its own because the road's builder (sideroads.js), the rules, the lot's life (lot.js) and the picture (three/gas.js) all read it. It is on its line in by ROLLS. Every number [invented, for Jay]. */
export const YARD = Object.freeze({ FROM: 380, TO: 760, WIDE: 24, TAPER: 60, STOP: 608, IN: 17, DEEP: 128, LEAD: 100, BACK: 100, ROLLS: 470 });
/* Its pavement, as a road's shoulder has it (map/shoulder.js). */
export const yardPatch = Object.freeze({ side: "right", from: YARD.FROM, to: YARD.TO, width: YARD.WIDE, taper: YARD.TAPER });

const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/* How much of the road's height `s` m along it is the pad's, on a road `S` m long: 0 its own, 1 the pad's. */
export const padShare = (s, S) => (s < YARD.FROM ? smooth((s - YARD.LEAD) / (YARD.FROM - YARD.LEAD)) : s <= YARD.TO ? 1 : 1 - smooth((s - YARD.TO) / Math.max(1, S - YARD.BACK - YARD.TO)));
/* The pad's height that asks the least climbing of the road, whose own height is `z(s)`: { z, steep } (m, and the steepest it then is, m a m). */
export function padFor(z, S) {
  const own = []; for (let s = 0; s <= S; s += 10) own.push(z(s));
  const mid = own.slice(YARD.FROM / 10, YARD.TO / 10); let best = { z: own[0], steep: Infinity };
  for (let q = Math.min(...mid) - 6; q <= Math.max(...mid) + 6; q += 0.5) {
    let steep = 0, was = null; for (let i = 0; i < own.length; i++) { const w = padShare(i * 10, S), y = own[i] * (1 - w) + q * w; if (was != null) steep = Math.max(steep, Math.abs(y - was) / 10); was = y; }
    if (steep < best.steep) best = { z: q, steep };
  }
  return best;
}
