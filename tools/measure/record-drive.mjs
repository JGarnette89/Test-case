/* A DRIVE FOR THE BROWSER, RECORDED IN NODE (tools/browser-play.mjs DRIVES `press`): the same road, driven by a hand that keeps its lane, takes one exit and goes round a snow plow, through the page's own keys at the page's own frame rate.
   Usage: node tools/measure/record-drive.mjs SEED SIDE FRAMES [km/h] [time season weather]   prints the keys, and who is near at each 60th frame. */
import { newEndless, enTick, withLowCam } from "../../src/game/endless.js";
import { controls as ctlOf } from "../../src/iso/controls.js";
import { pageMore, pageLeft } from "../../src/sim/pace.js";
import { DT } from "../../src/sim/crossing.js";
import { relOf } from "../../src/game/hothead.js";
import { CARS } from "../../src/game/cars.js";
import { swimmer } from "../lib/endless-drive.mjs";
import { OPTS, toSide } from "../lib/side-start.mjs";

const [seed, side, frames, kmh = 130, time = "day", season = "summer", weather = "clear"] = process.argv.slice(2).map((x, i) => (i < 4 ? Number(x) : x));
const HZ = 30, BLOCK = 6;
/* Out to the left of a plow (game/plow.js) from 110 m behind it, and only then. */
const pastPlow = (e) => { const pl = e.world.actors.find((a) => a.player), a = pl && e.world.actors.find((x) => x.plow); if (!a) return 0; const r = relOf(e.world, pl, a); return r.along > 0 && r.along < 110 && Math.abs(r.across) < 1.8 ? -1 : 0; };
let es = withLowCam(newEndless(seed, { ...OPTS, car: "hatch", cond: { time, season, weather } }));
const pol = swimmer({ car: { ...CARS.hatch, top: kmh / 3.6 }, aimOfTop: 1, dir: (e) => (e.sec >= 100 ? pastPlow(e) : toSide(side)(e)) }), ctl = ctlOf({}), press = [];
/* The wheel over one block with these keys held for so many frames: as the page has it, it stays where it is with no key down, and comes back with any but one arrow. */
const roll = (s0, k, n, p) => { let s = s0, sum = 0; for (let i = 0; i < BLOCK; i++) { const on = i < n, d = on && k !== "LR" ? (k === "R" ? 1 : -1) : 0; if (on || i < p) s = d ? Math.max(-1, Math.min(1, s + (d * 4) / HZ)) : s * (1 - 8 / HZ); sum += i === BLOCK - 1 ? 2 * s : s; } return sum / (BLOCK + 1); };
let owed = 0, held = new Map(), out = 0;
for (let f = 0; f < frames && !es.end; f++) {
  if (f % BLOCK === 0 && f >= 12) {
    const t = pol(es), s0 = ctl.state.steer, ds = t.slider - ctl.state.slider, p = Math.min(BLOCK, Math.round((Math.abs(ds) * HZ) / 1.5)), P = p >= 3 ? p : 0; let best = { e: Infinity };
    for (const k of ["R", "L", "LR"]) for (let n = 0; n <= BLOCK; n++) { const e = Math.abs(roll(s0, k, n, P) - t.steer); if (e < best.e - 0.004) best = { e, n, k }; }
    if (best.n) for (const c of best.k) { held.set(c === "R" ? "ArrowRight" : "ArrowLeft", f + best.n); press.push([f, c, best.n]); }
    if (P) { held.set(ds > 0 ? "ArrowUp" : "ArrowDown", f + P); press.push([f, ds > 0 ? "U" : "D", P]); }
  }
  for (const [k, to] of held) if (f >= to) held.delete(k);
  if (held.size) ctl.keys(new Set(held.keys()), 1 / HZ);
  owed += 1 / HZ;
  for (let n = 0; !es.end && pageMore(owed, n, 0); n++) { owed -= DT; es = enTick(es, { steer: ctl.state.steer, slider: ctl.state.slider, signal: null }); }
  owed = pageLeft(owed);
  if (f % 60 === 0) { const pl = es.world.actors.find((a) => a.player); console.log(f, "sec", es.sec, Math.round(es.me.v * 3.6), "km/h off", (es.me.off ?? 0).toFixed(2), es.race.now?.phase ?? (es.race.wait ? "waiting" : ""), es.world.actors.filter((a) => a.race || a.swim || a.hot || a.plow).map((a) => { const r = relOf(es.world, pl, a); return `${a.race ? a.race.name : a.plow ? "plow" : a.swim ? `swim-${a.swim.phase}` : "reckless"} ${Math.round(r.along)}/${r.across.toFixed(0)}${a.crash ? "X" : ""}`; }).join("; ")); }
}
console.log(es.end ? `ended: ${es.end.why}` : "still driving");
console.log(press.map(([f, k, n]) => `${f}${k}${n}`).join(" "));
