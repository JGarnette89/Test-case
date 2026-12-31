/* =====================================================================
   THINGS TO DO AT THE TRAVEL CENTER (Jay, 31 December 2026: "Right now what I feel is missing is something at each screen (the pump, the circle, the shop etc) to do or interact with"). One thing at each of the five sights (lot.js SIGHTS), each
   a few seconds long, with one thumb, and each of them about the stretch of road that comes next:
     THE PUMP: hold to fill, let go on the line. A full tank starts the next stretch with a multiplier; a spill, or half a tank, does not.
     THE PIT: a turn at the donuts in the player's own car. Hold for revs, let go before the limiter; the crowd warms while the needle is in the moving band. What they think of it is banked.
     THE SHOW ROW: the cars one at a time, revved, and whoever races for a living can be called out: they come for the player on the next stretch, and the race is on as they arrive.
     THE STORE: three things for the next stretch, paid for with banked points.
     THE MOOSE: a photo of the car under the sign (HighwayRun.js takes it).
   Each once a stop. What is had for the next stretch is `es.perks`: { links: the chain it starts with, coffee, cover, horn, call: { g, name } }; bankIt (station.js) ends it at the next stop. A run without a stop has no perks and is what it was.
   Pure: no React, no three, no canvas. Every number [invented, for Jay].
   ===================================================================== */
import { CARS } from "./cars.js";
import { CHAIN, multOf } from "./chain.js";
import { GROUPS } from "./climb.js";
import { ROW, SHOW, PIT, bodyOf } from "./lot.js";

export const PLAY = Object.freeze({
  /* s from empty to full; the line is the last bit of the tank, GOOD is near enough; litres in a full one; links for each */
  FILL_S: 3.2, FULL: 0.94, GOOD: 0.75, LITRES: 60, FULL_LINKS: 5, GOOD_LINKS: 2,
  /* s of a turn; how fast the needle climbs and falls, a second; the band's middle, how far it wanders, how fast and how wide it is each way; s in the band to win them over, and to lose them out of it; the most it pays */
  PIT_S: 14, UP: 0.85, DOWN: 0.7, BAND: 0.6, WANDER: 0.17, PACE: 0.85, WIDE: 0.13, WARM: 7, COOL: 18, PAYS: 1000,
  COFFEE: 1.5,   // times as long before the chain is lost
  COVER: 0.5,    // the share of the points not banked that a crash leaves
});

/* ------------------------------------------------------------------ the pump */
/* How full after `s` seconds of holding: over 1 it runs over. */
export const fillAt = (s) => Math.max(0, s) / PLAY.FILL_S;
export function fillOf(level) {
  if (level > 1) return { links: 0, kind: "spill" };
  if (level >= PLAY.FULL) return { links: PLAY.FULL_LINKS, kind: "full" };
  return level >= PLAY.GOOD ? { links: PLAY.GOOD_LINKS, kind: "good" } : { links: 0, kind: "half" };
}
export const startsAt = (links) => multOf(links);

/* ------------------------------------------------------------------ the pit */
/* A turn: `t` s of it so far, `rev` the needle, 0 to 1, `warm` the crowd, 0 to 1, `done` why it ended ("won", "time" or "spun"), or null. */
export const newTurn = () => ({ t: 0, rev: 0.25, warm: 0, done: null });
export const bandAt = (t) => PLAY.BAND + PLAY.WANDER * Math.sin(t * PLAY.PACE * 1.7) * Math.cos(t * PLAY.PACE * 0.6);
export const inBand = (T) => Math.abs(T.rev - bandAt(T.t)) <= PLAY.WIDE;
export function turnStep(T, hold, dt) {
  if (T.done) return T;
  const t = T.t + dt, rev = Math.max(0, T.rev + (hold ? PLAY.UP : -PLAY.DOWN) * dt), warm = Math.max(0, Math.min(1, T.warm + (Math.abs(rev - bandAt(t)) <= PLAY.WIDE ? dt / PLAY.WARM : -dt / PLAY.COOL)));
  return { t, rev: Math.min(1, rev), warm, done: rev >= 1 ? "spun" : warm >= 1 ? "won" : t >= PLAY.PIT_S ? "time" : null };
}
/* What a turn is worth, to the nearest ten. */
export const pitPays = (T) => Math.round((T.warm * PLAY.PAYS) / 10) * 10;
/* Where the camera stands for it: nearer than the pit is looked at from, turned a little after the car at (d, e). */
export const turnShot = (d, e) => ({ at: [PIT.d + (d - PIT.d) * 0.5, PIT.e + (e - PIT.e) * 0.5, 1], back: 19, up: 5.5, from: -2.2 });
/* The donuts' own clock (lot.js donutAt) while the player has the pit: as fast as the needle is high, and what it read at any moment of the last few seconds, so the smoke stays where it was made. */
export const newPitClock = () => ({ seen: [] });
export function clockStep(C, T, dt, rate) { const last = C.seen[C.seen.length - 1], p = last ? last.p + dt * rate : 0; C.seen.push({ T, p }); if (C.seen.length > 400) C.seen.splice(0, 100); return p; }
export function clockAt(C, T) { const s = C.seen; for (let i = s.length - 1; i > 0; i--) if (s[i - 1].T <= T) { const a = s[i - 1], b = s[i]; return a.p + (b.p - a.p) * Math.min(1, (T - a.T) / (b.T - a.T || 1)); } return s[0] ? s[0].p - Math.max(0, s[0].T - T) : T; }

/* ------------------------------------------------------------------ the show row */
/* Whose each car is: { i, id, car: its name, who, race: { g, name, drives: the car they come in } or null }. A crew's is its racer's to call. */
const OF = { "#a6ff1f": ["green", null], "#ff2e88": ["pink", null] };
export const SHOWN = Object.freeze(ROW.map(([id, colour, , who], i) => {
  const [g, name] = who ? ["named", who] : OF[colour] ?? [null, null];
  return Object.freeze({ i, id, car: CARS[id].name, who: who ? (ROW.findIndex((r) => r[3] === who) === i ? who : `${who}'s crew`) : g ? GROUPS[g].say : null, race: g ? Object.freeze({ g, name, drives: bodyOf(who ? ROW.find((r) => r[3] === who)[0] : id) }) : null, kmh: g ? GROUPS[g].kmh : null });
}));
export const REV_S = 2.6;
/* A rev asked for, `s` seconds ago: two blips and a long one, 0 to 1. */
export const blipAt = (s) => { if (!(s >= 0) || s > REV_S) return 0; const k = (a, w) => Math.max(0, 1 - Math.abs(s - a) / w); return Math.min(1, k(0.3, 0.28) + k(0.95, 0.3) + 1.25 * k(1.85, 0.62)); };
export const showAt = (i) => ({ at: [SHOW.FROM + i * SHOW.STEP, SHOW.E, 0.7], back: 9.2, up: 2.1, from: -0.95 });

/* ------------------------------------------------------------------ the photo */
/* The car on the way in, with the sign up behind it, and where the camera stands: a finger goes round the car. `wide`: with the phone held sideways, looking further up; `fill`: how many times the night's own light is on it. */
export const PHOTO = Object.freeze({ car: Object.freeze({ d: 432, e: 12, turn: 0.55 }), shot: Object.freeze({ at: Object.freeze([432, 12, 4.6]), back: 9.5, up: -3.3, from: 0.05 }), wide: Object.freeze({ at: Object.freeze([432, 12, 6.2]), back: 10.5, up: -4.9, from: 0.05 }), fill: 2.4 });
/* The part of the screen the picture is made of: over the page's panel, or beside it with the phone held sideways. */
export const cropOf = (w, h) => (h > w ? { x: 0, y: 0, w, h: Math.round(h * 0.7) } : { x: 0, y: 0, w: Math.max(Math.round(w * 0.5), w - 360), h });

/* ------------------------------------------------------------------ the store */
export const SHELF = Object.freeze([
  Object.freeze({ id: "coffee", say: "Coffee", line: "Your multiplier lasts longer", costs: 500 }),
  Object.freeze({ id: "cover", say: "Crash cover", line: "Keep half if you crash", costs: 1500 }),
  Object.freeze({ id: "horn", say: "Air horn", line: "Honks don't run out", costs: 400 }),
]);

/* ------------------------------------------------------------------ what each does to the run, at the pumps only */
const at = (es) => es.stop?.phase === "at" && !es.end;
const used = (es, k) => !!es.stop?.did?.[k];
const did = (es, k, how, perks = {}, points = 0) => ({ ...es, perks: { ...es.perks, ...perks }, stop: { ...es.stop, banked: es.stop.banked + points, did: { ...es.stop.did, [k]: how } } });
export function filled(es, level) { return !at(es) || used(es, "fill") ? es : did(es, "fill", { kind: fillOf(level).kind, level }, { links: fillOf(level).links }); }
export function turned(es, T) { return !at(es) || used(es, "pit") || !T.done ? es : did(es, "pit", { how: T.done, points: pitPays(T) }, {}, pitPays(T)); }
export function bought(es, id) { const x = SHELF.find((q) => q.id === id); return !x || !at(es) || used(es, id) || es.stop.banked < x.costs ? es : did(es, id, true, { [id]: true }, -x.costs); }
/* Called out, or let off again with null. */
export function called(es, i) { const race = i == null ? null : SHOWN[i]?.race; return !at(es) || race === undefined || (i != null && !race) ? es : { ...es, perks: { ...es.perks, call: race } }; }

/* ------------------------------------------------------------------ and on the road */
const STRONG = Object.freeze({ ...CHAIN, QUIET: CHAIN.QUIET * PLAY.COFFEE });
/* The chain's numbers on this stretch. */
export const chainOf = (es) => (es?.perks?.coffee ? STRONG : CHAIN);
/* What a crash leaves of `lost` points. */
export const coverOf = (es, lost) => (es.perks?.cover ? Math.round(lost * PLAY.COVER) : 0);
/* What the next stretch has, in a few words, for the button that starts it. */
export function perkWords(p) {
  const out = []; if (p?.links) out.push(`x${startsAt(p.links).toFixed(1)}`); for (const x of SHELF) if (p?.[x.id]) out.push(x.say.toLowerCase());
  if (p?.call) out.push(`racing ${p.call.name ?? `a ${GROUPS[p.call.g].say.toLowerCase()}`}`); const s = out.join(", "); return s && !p.links ? s[0].toUpperCase() + s.slice(1) : s;
}
