/* =====================================================================
   TONIGHT'S THREE (Jay, 31 December 2026: "I'd still like for them to want to continue just driving from time to time. We could have new cars, events, traffic, road types ... How do we plug this into the gameplay loop in a way that makes
   sense"; 1 January 2027, asked whether to build a nightly rival, road and job at the pumps: "Build them"). A board at the pumps of every travel center (station.js), with one of each:
     A RIVAL (nightly.js), somebody of the player's own size who wants a race: they wait up the road as one called out from the show row does (climb.js CALL).
     A ROAD WITH A TWIST: everything as far as the next center is changed, and getting there is the job.
     A JOB: something or somebody to take to the next center, which changes what good driving is.
   ONE AT A TIME, and it is played out before the next center, WHERE IT PAYS, into what is banked; a crash on the way loses it. Then the board has moved on. The rival stays on it until they are beaten.
   WHAT NIGHT IT IS says who and what is up first (`night`, the page's: a whole number, one more every day), so tomorrow's first three are others; the seed of the road has no say in it.
   What is taken is `es.perks.take`, the offer itself with `st`, how it is going; it goes with the rest of the stretch's things (stopplay.js perks). `es.tonight` { night, beaten }; a run without it has no board.
   NOTHING HERE MAKES THE CAR FASTER (Jay, 1 January: "the user won't grow in power on a night road not designed for them").
   Pure: no React, no three, no canvas. Every number [invented, for Jay].
   ===================================================================== */
import { CARS } from "./cars.js";
import { rng } from "../core/rng.js";
import { DT } from "../sim/crossing.js";
import { driverPose } from "../sim/drive.js";
import { roadSky } from "./conditions.js";
import { NIGHTLY, tierOf } from "./nightly.js";

export const NIGHT = Object.freeze({
  RIVAL: 2000,
  /* THE GEARBOX: what is left of it pays. Braking or cornering harder than the first of each pair, as a share of what the car has, costs it, up to COST of it a second from the second on; both as felt over FELT s, so a twitch of the
     thumb is nothing; a wheel in a pothole costs HOLE. */
  BRAKE: Object.freeze([0.62, 1.1]), BEND: Object.freeze([1.3, 2.6]), COST: 0.1, FELT: 0.4, HOLE: 0.02,
  /* THE ONE WHO IS LATE: the time there is, at this share of the car's top speed but no faster than MOST m/s; what is still paid after it. */
  PACE: 0.64, MOST: 38, LATE: 300,
  /* THE TWO RIDES: what each close pass takes off, or adds, and how many count. */
  CLOSE: 150, SHOW: 10,
  /* SUPERCAR NIGHT: what they all drive */
  SUPERS: Object.freeze(["countach", "airbrake", "aero", "gt", "supra", "hellcat", "midengine", "mclarenf1"]), PAINTS: Object.freeze(["#e8432e", "#f2f2f0", "#ffc21a", "#1d4ed8", "#14161a", "#ff7a1a", "#2fbf71", "#8a1538"]),
});
/* `tag`: the word on the driving screen. `cars`: times the traffic; `trucks`: their share of it; `tempo`: times its speed; `wx`: its weather; `police`: the speed traps are manned. */
const road = (id, say, line, pays, tag, x) => Object.freeze({ kind: "road", id, say, line, pays, tag, perk: say.toLowerCase(), ...x });
export const ROADS = Object.freeze([
  road("double", "Double traffic", "Twice the cars, all the way", 1500, "×2 CARS", { cars: 2 }),
  road("fog", "Fog bank", "You see a third as far", 1500, "FOG", { wx: "fog" }),
  road("trucks", "Truck night", "More than half of them are trucks", 1200, "TRUCKS", { trucks: 0.6 }),
  road("super", "Supercar night", "Everybody is in one, and in a hurry", 1500, "SUPERS", { trucks: 0, tempo: 1.2, supers: true }),
  road("police", "Police night", "Somebody at every speed trap", 1800, "POLICE", { police: true }),
  road("rain", "Downpour", "Heavy rain. Check your tires", 1500, "RAIN", { wx: "heavy" }),
]);
const job = (id, say, line, pays, perk) => Object.freeze({ kind: "job", id, say, line, pays, perk });
export const JOBS = Object.freeze([
  job("gearbox", "Gearbox delivery", "Hard braking and cornering break it", 1500, "gearbox aboard"),
  job("late", "Ride for Noor", "Late for a shift", 1800, "Noor aboard"),
  job("nervous", "Ride for Walt", `Each close pass takes ${NIGHT.CLOSE} off`, 1500, "Walt aboard"),
  job("show", "Ride for Bo", `${NIGHT.CLOSE} for each close pass, up to ${NIGHT.SHOW}`, NIGHT.CLOSE * NIGHT.SHOW, "Bo aboard"),
]);

/* A night's own order of `list`: the first is another every night, and the rest are shuffled. */
export function deckOf(list, night) {
  const at = ((night % list.length) + list.length) % list.length, rest = list.filter((_, i) => i !== at), r = rng(Math.abs(night) * 97 + 13);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [list[at], ...rest];
}
const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const carNow = (es) => es.spec ?? CARS[es.car];
/* The three on the board at this stop: [rival, road, job]. `far`: m to the next center. */
export function boardOf(es, far) {
  const T = es.tonight; if (!T || !es.stop) return [];
  const k = Math.max(0, es.stop.n - 1), car = carNow(es), tier = tierOf(car.topKmh), who = deckOf(NIGHTLY.filter((x) => x.tier === tier), T.night), v = who[T.beaten.length % who.length];
  const J = deckOf(JOBS, T.night), j = J[k % J.length], R = deckOf(ROADS, T.night), r = R[k % R.length], secs = Math.ceil(far / Math.min(NIGHT.MOST, NIGHT.PACE * car.top) / 5) * 5;
  return [
    { kind: "rival", id: v.id, say: v.name, line: `${v.line}. ${v.m / 1000} km at ${v.kmh}`, pays: NIGHT.RIVAL, perk: `racing ${v.name}`, paint: v.paint, call: { g: "rival", name: v.name, drives: CARS[v.car]?.body ?? v.car, kmh: v.kmh, m: v.m } },
    r, j.id === "late" ? { ...j, line: `${j.line}. ${(far / 1000).toFixed(1)} km in ${minutes(secs)}`, secs } : j];
}
/* Taken, or put back with null: at the pumps only. One who was called out from the show row is let off for a rival, and a rival's race goes with the rival. */
export function took(es, kind, board) {
  if (es.stop?.phase !== "at" || es.end) return es;
  const x = kind == null ? null : board.find((q) => q.kind === kind); if (kind != null && !x) return es;
  const was = es.perks?.take, { take: _, ...rest } = es.perks ?? {}, call = x?.call ?? (was?.kind === "rival" ? null : rest.call ?? null);
  return { ...es, perks: { ...rest, call, ...(x ? { take: { ...x, st: {} } } : {}) } };
}

/* ------------------------------------------------------------------ on the road */
/* The stretch begun: what the road taken makes of the world. Returns what to lay over the run. */
export function begun(es, world) {
  const x = es.perks?.take; if (!x) return { world };
  return { world: dressed({ ...world, ...(x.trucks != null ? { trucks: x.trucks } : {}) }, x), ...(x.wx && es.cond ? { sky: roadSky(es.cond.weather, x.wx, world.t - es.t0) } : {}), perks: { ...es.perks, take: { ...x, st: x.id === "gearbox" ? { load: 1 } : x.id === "late" ? { left: x.secs } : x.kind === "job" ? { n: 0 } : {} } } };
}
/* SUPERCAR NIGHT: everybody who is not in one yet, which on the road is whoever has just been put there, out of sight. */
function dressed(world, x) {
  const plain = (a) => !a.player && !a.drives && !a.police && !a.shadow && !a.crash && (a.kind ?? "car") === "car";
  if (!x?.supers || !world.actors.some(plain)) return world;
  const pick = (L, a, m) => L[Math.abs(Math.imul((a.n ?? 0) + m, 2654435761) >>> 8) % L.length];
  return { ...world, actors: world.actors.map((a) => (plain(a) ? { ...a, drives: pick(NIGHT.SUPERS, a, 3), colour: pick(NIGHT.PAINTS, a, 11) } : a)) };
}
/* ONE TICK of it, after the run's own: `was` the run the tick before, `raced` a race of the climb's that has just ended, `dropped` wheels in potholes this tick. */
export function tonightTick(es, was, { raced = null, dropped = 0 } = {}) {
  const x = es.perks?.take; if (!x || es.end || es.stop?.phase) return es;
  const set = (st) => ({ ...es, perks: { ...es.perks, take: { ...x, st: { ...x.st, ...st } } } });
  if (x.kind === "rival") return raced?.g === "rival" ? set({ how: raced.won ? "won" : "lost" }) : es;
  if (x.supers) { const w = dressed(es.world, x); return w === es.world ? es : { ...es, world: w }; }
  if (x.kind !== "job") return es;
  if (x.id === "late") return set({ left: x.st.left - DT });
  if (x.id === "gearbox") {
    const car = carNow(es), v = es.me.v ?? 0, a = Math.max(0, ((was.me.v ?? 0) - v) / DT - 0.6) / car.brake, turn = ((((driverPose(es.me, es.world.course).heading - driverPose(was.me, was.world.course).heading + 540) % 360) + 360) % 360 - 180) * (Math.PI / 180) / DT, b = Math.abs(turn) * v / car.grip;
    const felt = (had, q) => (had ?? 0) + (Math.min(q, 3) - (had ?? 0)) * (DT / NIGHT.FELT), A = felt(x.st.a, a), B = felt(x.st.b, b), over = (q, [lo, hi]) => Math.min(1, Math.max(0, q - lo) / (hi - lo));
    return set({ a: A, b: B, load: Math.max(0, x.st.load - (over(A, NIGHT.BRAKE) + over(B, NIGHT.BEND)) * NIGHT.COST * DT - dropped * NIGHT.HOLE) });
  }
  const n = (es.chainLog ?? []).slice((was.chainLog ?? []).length).filter((e) => e.kind === "pass" && e.near).length;
  return n ? set({ n: x.st.n + n }) : es;
}
/* What it would pay now. */
export function worth(x) {
  const st = x?.st ?? {}, ten = (q) => Math.round(q / 10) * 10; if (!x) return 0;
  if (x.kind === "rival") return st.how === "won" ? x.pays : 0;
  if (x.kind === "road") return x.pays;
  return x.id === "gearbox" ? ten(x.pays * st.load) : x.id === "late" ? (st.left > 0 ? x.pays : NIGHT.LATE) : x.id === "nervous" ? Math.max(0, x.pays - NIGHT.CLOSE * st.n) : NIGHT.CLOSE * Math.min(NIGHT.SHOW, st.n);
}
/* How it went, for the board at the next center: { kind, id, points, say }, or null with nothing taken; and the night's record after it. */
export function settledTonight(es) {
  const x = es.perks?.take; if (!x) return { paid: null, tonight: es.tonight };
  const points = worth(x), st = x.st, won = st.how === "won";
  const say = x.kind === "rival" ? (won ? `You beat ${x.say}.` : st.how === "lost" ? `${x.say} beat you, and wants another go.` : `You never raced ${x.say}.`) : x.kind === "road" ? `${x.say}, and you made it.`
    : x.id === "gearbox" ? (st.load > 0.995 ? "The gearbox is perfect." : points ? `The gearbox got here ${Math.round(st.load * 100)}% in one piece.` : "The gearbox is scrap.") : x.id === "late" ? (st.left > 0 ? `Noor is on time, with ${minutes(st.left)} to spare.` : "Noor is late, and took it well.")
      : x.id === "nervous" ? (st.n ? `Walt counted ${st.n} close ${st.n === 1 ? "pass" : "passes"}.` : "Walt slept the whole way.") : st.n >= NIGHT.SHOW ? "Bo got the full show." : st.n ? `Bo counted ${st.n} close ${st.n === 1 ? "pass" : "passes"}.` : "Bo was bored.";
  return { paid: { kind: x.kind, id: x.id, points, say }, tonight: won ? { ...es.tonight, beaten: [...es.tonight.beaten, x.id] } : es.tonight };
}
/* The weather laid over the stretch goes as the car pulls in. */
export const skyAfter = (es) => (es.perks?.take?.wx && es.cond && !es.snowed ? roadSky(es.cond.weather, es.tonight?.still ?? "clear", es.world.t - es.t0) : null);
/* The word or the count on the driving screen, in the wave's place, eight letters at most: that is what fits beside the slider on a phone held upright. Null with nothing taken. */
export function tonightTag(es) {
  const x = es.perks?.take; if (!x || es.stop?.phase) return null;
  const st = x.st ?? {}, N = x.say.toUpperCase();
  return x.kind === "rival" ? (st.how === "won" ? "BEATEN" : st.how === "lost" ? "LOST" : N.length < 6 ? `VS ${N}` : N) : x.kind === "road" ? x.tag : x.id === "gearbox" ? `BOX ${Math.round(st.load * 100)}%` : x.id === "late" ? (st.left > 0 ? minutes(st.left) : "LATE") : `${x.id === "show" ? "BO" : "WALT"} ×${st.n ?? 0}`;
}
/* What night it is, by the clock where the phone is: it turns over at six in the morning. */
export const nightOf = (date) => Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()) - 6 * 3600e3) / 864e5);
