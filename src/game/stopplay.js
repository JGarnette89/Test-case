/* =====================================================================
   THINGS TO DO AT THE TRAVEL CENTER (Jay, 31 December 2026: "Right now what I feel is missing is something at each screen (the pump, the circle, the shop etc) to do or interact with"). One thing at each of its sights (lot.js SIGHTS), each
   a few seconds long, with one thumb, and each about the stretch of road that comes next. REVISED 1 January 2027, Jay having played it:
     THE PUMP ("okay", so as it was): hold to fill, let go on the line. A full tank starts the next stretch with a multiplier.
     THE PIT ("too hard ... so the player can realistically continually keep it inside (or rework the whole idea with this principle in mind)"): a turn at the donuts in the player's own car. A thin needle, a wide band that drifts slowly and
       narrows as the crowd warms; slow enough that a thumb a quarter of a second behind never has to leave it. Staying in from start to end pays a bonus.
     THE SHOW ROW: the cars one at a time, revved, and whoever races can be called out for the next stretch.
     THE STORE ("Add some more options to the store that rotate or the player can reroll for a cost"): three of ten things for the next stretch, others at every stop, and a fresh three for points, dearer each time.
     THE BAY ("maybe an area to make tire changes and certain night mods (aesthetic only, hardware changes should have to happen during the day). this will help us keep the traffic competitve as well, as the user won't grow in power on a
       night road not designed for them"): tires, paint and the light under the car. Nothing here or in the store makes the car faster.
     THE INFO DESK ("the moose is wasted as a photo op, let's make this into an information desk where the player can see what is up ahead along the highway"): every exit up to the next travel center, and one can be marked, to be counted down to.
   What is had for the next stretch is `es.perks` { links: the chain it starts with, a key for each thing bought, call }; bankIt (station.js) ends it at the next stop. `es.looks` { paint, glow, had } lasts the night. `es.deal`: how many times the
   store has been stocked. `es.mark` { i, from }: the exit marked. A run without a stop has none of them and is what it was.
   Pure: no React, no three, no canvas. Every number [invented, for Jay].
   ===================================================================== */
import { CARS } from "./cars.js";
import { CHAIN, multOf } from "./chain.js";
import { GROUPS } from "./climb.js";
import { ROW, SHOW, PIT, bodyOf } from "./lot.js";
import { rng } from "../core/rng.js";
import { driverPose } from "../sim/drive.js";
import { KINDS, DRIVERS, EXTRAS, PLOWED, isSide, sideOf, sidePay, nameOf, weatherOn } from "./sideroads.js";
import { LAP, uOf } from "./sections.js";
import { onTires, cleanTires, fitOf } from "./tires.js";

export const PLAY = Object.freeze({
  /* s from empty to full; the line is the last bit of the tank, GOOD is near enough; litres in a full one; links for each */
  FILL_S: 3.2, FULL: 0.94, GOOD: 0.75, LITRES: 60, FULL_LINKS: 5, GOOD_LINKS: 2,
  /* s of a turn; how fast the needle climbs and falls, a second; the band's middle, how far it wanders and how fast (rad/s); how wide it is each way, as the turn starts and once the crowd is won; s in it to win them, and to lose them out of it;
     s out of it that nobody minds, and s on the limiter before the car spins round; the most it pays, and what never leaving the band adds */
  PIT_S: 14, UP: 0.25, DOWN: 0.25, BAND: 0.5, WANDER: 0.19, PACE: 0.6, WIDE: Object.freeze([0.22, 0.16]), WARM: 9, COOL: 14, GRACE: 0.4, LIMIT: 1.2, PAYS: 800, CLEAN: 400,
  COFFEE: 1.5,   // times as long before the chain is lost
  COVER: 0.5,    // the share of the points not banked that a crash leaves
  TWICE: 2,      // times what a close pass, a signalled change or a race won is worth, with the thing for it
  FLOOR: 5,      // links the chain never falls under, with the thermos
  TOLL: 0.5,     // added to what every exit road pays
  RUSH: Object.freeze([1.35, 1.25]), EASY: 0.75,   // times the cars, and times the points; times the cars on a quiet night
  ROLL: 150,     // points for the first restock at a stop, twice as many for each one after
  PAINT: 300, GLOW: 500,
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
/* A turn: `t` s of it so far, `rev` the needle, 0 to 1, `warm` the crowd, 0 to 1, `out` s since it was last in the band, `hot` s on the limiter, `clean` whether it has never been out longer than GRACE, `done` why it ended ("won", "time" or "spun"), or null. */
export const newTurn = () => ({ t: 0, rev: PLAY.BAND, warm: 0, out: 0, hot: 0, clean: true, done: null });
export const bandAt = (t) => PLAY.BAND + PLAY.WANDER * Math.sin(t * PLAY.PACE) * Math.min(1, t / 2);
export const wideAt = (warm) => PLAY.WIDE[0] + (PLAY.WIDE[1] - PLAY.WIDE[0]) * warm;
export const inBand = (T) => Math.abs(T.rev - bandAt(T.t)) <= wideAt(T.warm);
export function turnStep(T, hold, dt) {
  if (T.done) return T;
  const t = T.t + dt, rev = Math.max(0, Math.min(1, T.rev + (hold ? PLAY.UP : -PLAY.DOWN) * dt)), good = Math.abs(rev - bandAt(t)) <= wideAt(T.warm), out = good ? 0 : T.out + dt, hot = rev >= 1 ? T.hot + dt : 0;
  const warm = Math.max(0, Math.min(1, T.warm + (good ? dt / PLAY.WARM : out > PLAY.GRACE ? -dt / PLAY.COOL : 0)));
  return { t, rev, warm, out, hot, clean: T.clean && out <= PLAY.GRACE, done: hot >= PLAY.LIMIT ? "spun" : warm >= 1 ? "won" : t >= PLAY.PIT_S ? "time" : null };
}
/* What a turn is worth, to the nearest ten. */
export const pitPays = (T) => Math.round((T.warm * PLAY.PAYS + (T.done === "won" && T.clean ? PLAY.CLEAN : 0)) / 10) * 10;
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

/* ------------------------------------------------------------------ the store */
const X = (id, say, line, costs) => Object.freeze({ id, say, line, costs });
export const GOODS = Object.freeze([
  X("coffee", "Coffee", "Your multiplier lasts longer", 500), X("cover", "Crash cover", "Keep half if you crash", 1500), X("horn", "Air horn", "Honks don't run out", 400),
  X("energy", "Energy drink", "Close passes count double", 600), X("bulbs", "Signal bulbs", "Signaled lane changes count double", 450), X("thermos", "Thermos of soup", "Never drop under x1.5", 900),
  X("toll", "Toll pass", "Every exit road pays 0.5 more", 800), X("rush", "Rush hour", "A third more cars, points x1.25", 300), X("easy", "Night off", "A quarter fewer cars", 700), X("bounty", "Bounty sheet", "Race wins pay double", 500),
]);
export const SLOTS = 3;
/* The `n`th stocking of the store on road code `seed`, from 1: three from a shuffled pile, the pile shuffled again only when it has gone round, so nothing comes back at once. */
export function stockOf(seed, n) {
  const per = Math.floor(GOODS.length / SLOTS), pile = Math.floor((n - 1) / per), at = ((n - 1) % per) * SLOTS, deal = (k) => { const r = rng(((seed >>> 0) % 1e6) * 131 + k * 17 + 5), a = [...GOODS]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const a = deal(pile); if (pile) { const last = stockOf(seed, pile * per).map((x) => x.id); a.sort((p, q) => last.includes(p.id) - last.includes(q.id)); } return a.slice(at, at + SLOTS);
}
export const shelfOf = (es) => stockOf(es.lay?.seed ?? 1, Math.max(1, es.deal ?? 1));
export const rollCosts = (es) => PLAY.ROLL * 2 ** (es.stop?.did?.rolls ?? 0);

/* ------------------------------------------------------------------ the bay */
export const BAY_CAR = Object.freeze({ d: 722, e: 71.5, turn: -Math.PI / 2 - 0.5, fill: 2.2 });
const C = (id, say, hex) => Object.freeze({ id, say, hex });
export const PAINTS = Object.freeze([C(null, "Your own paint", null), C("midnight", "Midnight blue", "#22318f"), C("bone", "Bone", "#ece6d6"), C("cherry", "Cherry", "#b3122a"), C("copper", "Copper", "#c06a2c"), C("graphite", "Graphite", "#33383f")]);
export const GLOWS = Object.freeze([C(null, "No light", null), C("ice", "Ice", "#38e1ff"), C("violet", "Violet", "#8a4dff"), C("gold", "Gold", "#ffc83a"), C("red", "Red", "#ff3b2a"), C("white", "White", "#f2f6ff")]);
const LOOKS = { paint: [PAINTS, PLAY.PAINT], glow: [GLOWS, PLAY.GLOW] };
/* What a look costs this run: nothing for the car's own, or for one already paid for tonight. */
export const lookCosts = (es, kind, id) => (id == null || es.looks?.had?.includes(`${kind}-${id}`) ? 0 : LOOKS[kind][1]);
export const hexOf = (kind, id) => LOOKS[kind][0].find((x) => x.id === id)?.hex ?? null;

/* ------------------------------------------------------------------ the info desk */
/* Every exit road from where the run is to the next travel center, and that center last: [{ i: its place in lay.sides, d: m to it, name, say, pay, side: "L", "R" or null, wx: its own weather or null, fits: 1, 0 or -1 for the tires on, station }] */
export function roadAhead(es) {
  const S = es.lay?.sides; if (!S || es.sec == null) return [];
  const p = driverPose(es.me, es.world.course), u = uOf(p.x, p.y), here = sideOf(es.sec, es.lay), mod = (x) => ((x % LAP) + LAP) % LAP, past = here ? mod(here.join - u) : 0, out = [];
  const rows = S.map((s, i) => ({ s, i, d: mod(s.fork - u) })).filter((x) => x.d > past && x.s !== here).sort((a, b) => a.d - b.d);
  for (const { s, i, d } of rows) {
    const K = KINDS[s.kind], two = s.exits === 2 ? "R" : !s.exits ? "L" : null, wx = weatherOn(s);
    out.push(s.station ? { i, d, name: nameOf(s), say: "Bank your score", pay: null, side: null, wx: null, fits: 0, station: true }
      : { i, d, name: nameOf(s), say: [K.say, DRIVERS[s.drivers].say, s.extra && EXTRAS[s.extra].say, s.plow && PLOWED.say].filter(Boolean).join(", "), pay: sidePay(s, es.taken) + (es.perks?.toll ? PLAY.TOLL : 0), side: two, wx, fits: fitOf(es.spec?.tires, wx ?? es.perks?.take?.wx ?? es.cond?.weather ?? null), station: false });
    if (s.station) break;
  }
  return out;
}
/* m to the exit marked, or null with none, or once it is behind. */
export function toMark(es) {
  const s = es.mark && es.lay?.sides?.[es.mark.i]; if (!s || es.end || es.stop?.phase || isSide(es.sec) && sideOf(es.sec, es.lay) === s) return null;
  const p = driverPose(es.me, es.world.course), d = (((s.fork - uOf(p.x, p.y)) % LAP) + LAP) % LAP; return d <= es.mark.from + 50 ? d : null;
}

/* ------------------------------------------------------------------ what each does to the run, at the pumps only */
const at = (es) => es.stop?.phase === "at" && !es.end;
const used = (es, k) => !!es.stop?.did?.[k];
const did = (es, k, how, perks = {}, points = 0) => ({ ...es, perks: { ...es.perks, ...perks }, stop: { ...es.stop, banked: es.stop.banked + points, did: { ...es.stop.did, [k]: how } } });
export function filled(es, level) { return !at(es) || used(es, "fill") ? es : did(es, "fill", { kind: fillOf(level).kind, level }, { links: fillOf(level).links }); }
export function turned(es, T) { return !at(es) || used(es, "pit") || !T.done ? es : did(es, "pit", { how: T.done, points: pitPays(T) }, {}, pitPays(T)); }
export function bought(es, id) { const x = shelfOf(es).find((q) => q.id === id); return !x || !at(es) || es.perks?.[id] || es.stop.banked < x.costs ? es : did(es, id, true, { [id]: true }, -x.costs); }
/* A fresh three on the shelf. */
export function rolled(es) { const c = rollCosts(es); return !at(es) || es.stop.banked < c ? es : { ...did(es, "rolls", (es.stop.did?.rolls ?? 0) + 1, {}, -c), deal: (es.deal ?? 1) + 1 }; }
/* A look put on: `kind` "paint" or "glow", `id` null for none. */
export function dressed(es, kind, id) {
  const c = lookCosts(es, kind, id); if (!at(es) || !LOOKS[kind] || !LOOKS[kind][0].some((x) => x.id === id) || es.stop.banked < c) return es;
  return { ...es, looks: { ...es.looks, [kind]: id, had: c ? [...(es.looks?.had ?? []), `${kind}-${id}`] : es.looks?.had ?? [] }, stop: { ...es.stop, banked: es.stop.banked - c } };
}
/* A set of tires put on (tires.js): the one thing at the bay that the road feels, and a trade in every weather, not a gain. */
export function shod(es, tires) {
  if (!at(es) || !es.car) return es; const on = es.spec ?? CARS[es.car]; let base = on; if (on.tires) { base = { ...on }; delete base.tires; }
  return { ...es, spec: onTires(base, cleanTires(tires)) };
}
export function marked(es, i) { const r = i == null ? null : roadAhead(es).find((x) => x.i === i && !x.station); return !at(es) || (i != null && !r) ? es : { ...es, mark: r ? { i, from: r.d } : null }; }
/* Called out, or let off again with null. */
export function called(es, i) { const race = i == null ? null : SHOWN[i]?.race; return !at(es) || race === undefined || (i != null && !race) ? es : { ...es, perks: { ...es.perks, call: race, ...(es.perks?.take?.kind === "rival" ? { take: undefined } : {}) } }; }   // instead of tonight's rival (tonight.js)

/* ------------------------------------------------------------------ and on the road */
/* The chain's numbers on this stretch (chain.js CHAIN): the very ones, with nothing bought that changes them. */
const mixes = new Map();
export function chainOf(es) {
  const p = es?.perks; if (!p || !(p.coffee || p.energy || p.bulbs || p.thermos)) return CHAIN;
  const k = ["coffee", "energy", "bulbs", "thermos"].map((q) => (p[q] ? 1 : 0)).join(""); let c = mixes.get(k);
  if (!c) mixes.set(k, (c = Object.freeze({ ...CHAIN, ...(p.coffee ? { QUIET: CHAIN.QUIET * PLAY.COFFEE } : {}), ...(p.energy ? { LINK_NEAR: CHAIN.LINK_NEAR * PLAY.TWICE } : {}), ...(p.bulbs ? { LINK_OK: CHAIN.LINK_OK * PLAY.TWICE, LINK_GOOD: CHAIN.LINK_GOOD * PLAY.TWICE } : {}), ...(p.thermos ? { FLOOR: PLAY.FLOOR } : {}) })));
  return c;
}
/* Times the cars on the road, and the points a metre makes: `side`, on an exit road that pays `pay`. */
export const carsOf = (es) => (es.perks?.rush ? PLAY.RUSH[0] : 1) * (es.perks?.easy ? PLAY.EASY : 1) * (es.perks?.take?.cars ?? 1);   // `take`: tonight's road (tonight.js)
export const metresOf = (es, pay, side) => (pay + (side && es.perks?.toll ? PLAY.TOLL : 0)) * (es.perks?.rush ? PLAY.RUSH[1] : 1);
export const winsOf = (es) => (es.perks?.bounty ? PLAY.TWICE : 1);
/* What a crash leaves of `lost` points. */
export const coverOf = (es, lost) => (es.perks?.cover ? Math.round(lost * PLAY.COVER) : 0);
/* What the next stretch has, in a few words, for the button that starts it. */
export function perkWords(p) {
  const out = []; if (p?.links) out.push(`x${startsAt(p.links).toFixed(1)}`); if (p?.take && !p.take.call) out.push(p.take.perk); const got = GOODS.filter((x) => p?.[x.id]); if (got.length > 2) out.push(`${got.length} things from the store`); else for (const x of got) out.push(x.say.toLowerCase());
  if (p?.call) out.push(`racing ${p.call.name ?? `a ${GROUPS[p.call.g].say.toLowerCase()}`}`); const s = out.join(", "); return s && !p.links ? s[0].toUpperCase() + s.slice(1) : s;
}
