/* =====================================================================
   WHAT THE TRAVEL CENTER SOUNDS LIKE (lot.js): the V8 doing donuts, held near its limit and let go as they turn round, and a car in the show row being revved, each louder the nearer the ear is. The game's own engines (audio.js carSound), run in
   neutral as the garage does (benchsound.js). Silent past HEAR m, and when the game is muted. Every number [invented, for Jay].
   ===================================================================== */
import { carSound } from "./audio.js";
import { voiceOf, gearSpeeds } from "./sound.js";
import { CARS } from "./cars.js";
import { donutsOf, revAt, SHOW, lotCars } from "./lot.js";

export const HEAR = 150, MOST = { pit: 0.5, row: 0.42, mine: 0.75 };
export const loudAt = (d, most) => most * Math.max(0, 1 - d / HEAR) ** 2;
export function newLotSound() {
  const make = (id) => { const car = CARS[id], voice = voiceOf(car); return { voice, first: gearSpeeds({ ...voice, gears: 1 }, car.top)[0], s: carSound(car, { neutral: true, loud: 0 }), revs: 0 }; };
  let pit = null, row = null, own = null, ownId = null;
  const run = (e, throttle, dt, loud) => { e.revs += (throttle * 0.97 - e.revs) * (1 - Math.exp(-dt * (throttle * 0.97 > e.revs ? 6 : 2.6))); if (throttle > 0.9 && e.revs > 0.93) e.revs = 0.85; const rpm = e.voice.idle + (e.voice.redline - e.voice.idle) * e.revs; e.s.loud = loud; e.s.frame({ v: (rpm / e.voice.redline) * e.first, throttle, dt, honkAt: null, paused: loud <= 0.002, ended: false, inside: 0 }); };
  return {
    /* `lot`: the one near, or null; `t`: its clock; `ear`: where it is heard from; `dt`: s; `act`: what the player is doing there (stopplay.js), { id: the car heard, k: how hard, pit: true while they have the pit } or null */
    frame(lot, t, ear, dt, quiet, act = null) {
      if (!lot && !pit) return; pit ??= make("hellcat"); row ??= make("supra");
      let a = 0, b = 0, k = 0; const q = donutsOf(null, t);
      if (lot && !quiet) { const p = lot.spot(q.d, q.e); a = loudAt(Math.hypot(p.x - ear.x, p.y - ear.y), MOST.pit); for (const c of lotCars) if (c.kind === "show") { const r = revAt(c.i, t); if (r > k) { k = r; const s = lot.spot(c.d, SHOW.E); b = loudAt(Math.hypot(s.x - ear.x, s.y - ear.y), MOST.row); } } if (!b) { const s = lot.spot(SHOW.FROM + 40, SHOW.E); b = loudAt(Math.hypot(s.x - ear.x, s.y - ear.y), MOST.row); } }
      if (act?.pit) a = 0; else if (act) b = 0;
      run(pit, 0.25 + 0.75 * q.go, dt, a); run(row, k, dt, b);
      if (act && ownId !== act.id && CARS[act.id] && voiceOf(CARS[act.id])) { own?.s.dispose(); own = make(act.id); ownId = act.id; }
      if (own) run(own, act?.k ?? 0, dt, act && !quiet ? MOST.mine : 0);
    },
    dispose() { pit?.s.dispose(); row?.s.dispose(); own?.s.dispose(); },
  };
}
